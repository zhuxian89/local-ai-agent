package collab

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
)

func TestRequirementContextSelection(t *testing.T) {
	ctx := context.Background()
	store, _, _ := meetingTestStore(t)
	runner := &meetingTestRunner{fakeCollabRunner: &fakeCollabRunner{store: store, rootPath: newTestGitRepo(t)}}
	turns := make(chan StageTurnRequest, 4)
	runner.respond = func(_ context.Context, req StageTurnRequest) (string, error) {
		turns <- req
		return "ok", nil
	}
	svc := NewService(nil, runner)
	start, err := svc.StartRequirement(ctx, ModeQuick, StartMeetingInput{StartQuickRunInput: StartQuickRunInput{
		RootID: "demo", TaskPrompt: "start", Members: []MemberSlot{
			{SlotID: "primary", Role: RoleImplementer, Agent: "codex"},
			{SlotID: "reviewer", Role: RoleReviewer, Agent: "codex"},
		},
	}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	check := func(want int) {
		t.Helper()
		d := waitForRunCondition(t, svc, "demo", start.Run.ID, func(d RunDetail) bool { return d.Run.Status == RunStatusWaitingUser })
		req := <-turns
		if req.ContextLimit != want || d.Run.Steps[0].Requirement.ContextLimit != want {
			t.Fatalf("turn limit %d, stored %d, want %d", req.ContextLimit, d.Run.Steps[0].Requirement.ContextLimit, want)
		}
	}
	check(0)
	for _, a := range []RequirementAction{
		{Action: "message", Text: "continue", Revision: 1, Agent: "codex", Model: "extended", Effort: "persistent", ContextLimit: 872000},
		{Action: "generate", Revision: 2},
		{Action: "message", Text: "default", Revision: 2, Version: 1, Agent: "codex", Model: "regular", Effort: "high"},
	} {
		if _, err := svc.ActOnRequirement(ctx, "demo", start.Run.ID, a); err != nil {
			t.Fatal(err)
		}
		if a.Action == "generate" {
			check(872000)
		} else {
			check(a.ContextLimit)
		}
	}
}

func TestRequirementConfirmedFileHandoff(t *testing.T) {
	otherModel := &RequirementModel{Agent: "discussion", Model: "standalone", Effort: "low", FastService: "on"}
	for _, test := range []struct {
		name, mode string
		selected   *RequirementModel
	}{
		{"quick reviewer", ModeQuick, nil}, {"quick custom", ModeQuick, otherModel},
		{"meeting chair", ModeGroup, nil}, {"meeting custom", ModeGroup, otherModel},
	} {
		t.Run(test.name, func(t *testing.T) {
			mode := test.mode
			ctx := context.Background()
			root := newTestGitRepo(t)
			store, db, _ := meetingTestStore(t)
			members := []MemberSlot{{SlotID: "primary", Role: RoleImplementer, Agent: "codex", Model: "writer", Effort: "high", PermissionMode: "full-access"}, {SlotID: "reviewer", Role: RoleReviewer, Agent: "claude", Model: "reviewer-model", Effort: "medium"}}
			finalAuthor := ""
			entry := taskFile
			if mode == ModeGroup {
				members[0].Role, members[1].Role = RoleMember, RoleMember
				finalAuthor = "reviewer"
				entry = MeetingTopicDoc
			}
			runner := &meetingTestRunner{fakeCollabRunner: &fakeCollabRunner{store: store, rootPath: root}}
			const attachment = "[file: .mindfs/upload/输入样本.txt]"
			const summary = "## 目标\n作者第 1 句话：查看运行结果"
			const final = "    保留这行的 Markdown 缩进\n\n## 作者最终确认\n只展示本次运行。\n" + attachment + "\n\n"
			runner.respond = func(ctx context.Context, req StageTurnRequest) (string, error) {
				if strings.HasPrefix(req.SessionKey, "req-") {
					if !req.ReadOnly || req.PermissionMode != "" {
						t.Error("理解对话未使用只读会话")
					}
					if req.DeveloperInstructions != requirementInstructions {
						t.Errorf("需求理解阶段约束没有持续传给模型: %q", req.DeveloperInstructions)
					}
					if strings.HasPrefix(req.Prompt, requirementIntro) {
						want := RequirementModel{Agent: "claude", Model: "reviewer-model", Effort: "medium"}
						if test.selected != nil {
							want = *test.selected
						}
						if (RequirementModel{req.Agent, req.Model, req.Effort, req.FastService}) != want {
							t.Errorf("first requirement turn used %s/%s, want %+v", req.Agent, req.Model, want)
						}
					}
					if strings.HasPrefix(req.Prompt, requirementSummary) {
						return summary, nil
					}
					return "需要展示哪次运行？", nil
				}
				// The receiving agent opens its actual input file using the path in its first turn.
				for _, part := range strings.Split(req.Prompt, "`") {
					if !strings.HasSuffix(part, "/"+entry) {
						continue
					}
					b, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(part)))
					if err != nil || !strings.Contains(string(b), final) || !strings.Contains(string(b), "需求确认文档-v2.md") {
						t.Errorf("接收方未读到最终稿 %s: %s %v", part, b, err)
					}
					if strings.Contains(string(b), "过时的手工版") {
						t.Error("交接了旧版")
					}
					return "", errors.New("测试接收方已读取交接文件")
				}
				t.Errorf("接收方提示缺少入口文件 %s: %s", entry, req.Prompt)
				return "", errors.New("未收到文件")
			}
			svc := NewService(nil, runner)
			start, err := svc.StartRequirement(ctx, mode, StartMeetingInput{StartQuickRunInput: StartQuickRunInput{RootID: "demo", TaskPrompt: "查看运行结果\n" + attachment, Members: members, SkillPaths: []string{"skills/check.md"}}, FinalAuthorSlotID: finalAuthor, MaxRounds: 4, TopicMode: TopicMulti}, test.selected)
			if err != nil {
				t.Fatal(err)
			}
			id := start.Run.ID
			settled := func() RunDetail {
				return waitForRunCondition(t, svc, "demo", id, func(d RunDetail) bool { return d.Run.Status == RunStatusWaitingUser })
			}
			first := settled()
			created, _, _ := svc.ListRuns(ctx, "demo", "", 20)
			if len(created) != 1 || first.Run.Mode != ModeRequirement {
				t.Fatal("未确认就启动了下游")
			}
			act := func(a RequirementAction) RunDetail {
				t.Helper()
				r, err := svc.ActOnRequirement(ctx, "demo", id, a)
				if err != nil {
					t.Fatal(err)
				}
				return r
			}
			act(RequirementAction{Action: "generate", Revision: 1})
			v1 := settled()
			if !strings.Contains(v1.RequirementDocument, attachment) {
				t.Fatal("模型漏写的上传附件未交给作者预览")
			}
			old := "过时的手工版"
			act(RequirementAction{Action: "message", Agent: "different-agent", Model: "discussion-model", Effort: "low", Text: "只展示本次", Version: 1, Revision: 1, BaseDocument: &v1.RequirementDocument, Document: &old})
			after := settled()
			if after.Run.Steps[0].Model != "discussion-model" || !reflect.DeepEqual(after.Run.Snapshot, first.Run.Snapshot) {
				t.Fatal("更换对话模型改变了目标配置")
			}
			if _, err = svc.ActOnRequirement(ctx, "demo", id, RequirementAction{Action: "handoff", TargetMode: mode, Version: 1, Revision: 2, BaseDocument: &old, Document: &old}); err == nil {
				t.Fatal("过期需求可以启动下游")
			}
			act(RequirementAction{Action: "generate", Version: 1, Revision: 2})
			v2 := settled()
			if v2.Run.Steps[0].Requirement.Version != 2 {
				t.Fatal("未生成新版本")
			}
			b, err := readRequirementDoc(root, id, 1)
			if err != nil || b != old {
				t.Fatal("旧版手改丢失", err)
			}
			// A fresh service must use the persisted destination, transcript revision and file.
			svc = NewService(nil, runner)
			input := final
			handoff := RequirementAction{Action: "handoff", Version: 2, Revision: 2, TargetMode: mode, BaseDocument: &v2.RequirementDocument, Document: &input}
			if mode == ModeGroup {
				handoff.TargetMode = "" // Confirm using the destination saved at creation.
			}
			// A failed destination insert cannot close the requirement or launch a worker.
			if _, err := db.Exec(`CREATE TRIGGER fail_handoff BEFORE INSERT ON collab_runs WHEN NEW.mode != 'requirement' BEGIN SELECT RAISE(ABORT,'handoff fixture'); END`); err != nil {
				t.Fatal(err)
			}
			if _, err := svc.ActOnRequirement(ctx, "demo", id, handoff); err == nil {
				t.Fatal("失败的启动被记为交接成功")
			}
			unhanded := settled()
			if unhanded.Run.Steps[0].Requirement.HandedRunID != "" || unhanded.RequirementDocument != input {
				t.Fatal("失败后丢失确认稿或错误记录交接")
			}
			if _, err := db.Exec("DROP TRIGGER fail_handoff"); err != nil {
				t.Fatal(err)
			}
			var wg sync.WaitGroup
			var results [2]RunDetail
			for i := range results {
				wg.Add(1)
				go func() {
					defer wg.Done()
					var err error
					results[i], err = svc.ActOnRequirement(ctx, "demo", id, handoff)
					if err != nil {
						t.Error(err)
					}
				}()
			}
			wg.Wait()
			child := results[0].Run
			if child.Mode != mode || results[1].Run.ID != child.ID || !reflect.DeepEqual(child.Snapshot.Members, members) || !reflect.DeepEqual(child.Snapshot.SkillPaths, first.Run.Snapshot.SkillPaths) {
				t.Fatalf("交接没有复用原配置或重复启动: %+v", child)
			}
			if mode == ModeGroup && (child.Snapshot.FinalAuthorSlotID != finalAuthor || child.Snapshot.MaxRounds != 4) {
				t.Fatal("会议设置丢失")
			}
			doc, err := ReadRunDoc(root, child.ID, entry)
			if err != nil || !strings.Contains(doc, final) || !strings.Contains(doc, requirementDocPath(id, 2)) {
				t.Fatalf("入口文件缺失: %v %s", err, doc)
			}
			if !strings.Contains(doc, "不要等待“开始”指令") || strings.Index(doc, "需求理解已完成") > strings.Index(doc, final) {
				t.Fatalf("交接文件开头没有说明需求已确认、可以直接执行: %s", doc)
			}
			source, err := readRequirementDoc(root, id, 2)
			if err != nil || source != final {
				t.Fatal("交出的版本和作者看到的不同", err)
			}
			seen := waitForRunCondition(t, svc, "demo", child.ID, func(d RunDetail) bool { return d.Run.Status != RunStatusRunning })
			if seen.Run.ID == "" {
				t.Fatal("未进入原有流程")
			}
			runner.mu.Lock()
			count := 0
			for _, turn := range runner.turns {
				if strings.Contains(turn.Prompt, "/"+entry+"`") {
					count++
				}
			}
			runner.mu.Unlock()
			if count == 0 {
				t.Fatal("模型未收到入口文件")
			}
			parent, err := svc.GetRunDetail(ctx, "demo", id)
			if err != nil || parent.Run.Status != RunStatusCompleted || parent.Run.Steps[0].Requirement.HandedRunID != child.ID {
				t.Fatal("需求没有保留交接记录", err)
			}
		})
	}
}
