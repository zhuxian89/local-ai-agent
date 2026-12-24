package collab

import (
	"context"
	"strings"
	"testing"
	"time"
)

// 修正要求文档只保留作者确认的内容。讨论里被否定、纠正的说法，以及对话过程，都不能被写进去。
func TestReReviewSummaryKeepsOnlyConfirmedRequirements(t *testing.T) {
	for _, want := range []string{
		"只写作者最终确认的内容",
		"作者否定、纠正或撤回的说法",
		"你自己的推测",
		"对话过程",
		"只读限制",
		"无修正",
	} {
		if !strings.Contains(reReviewSummary, want) {
			t.Fatalf("修正要求提示词缺少 %q:\n%s", want, reReviewSummary)
		}
	}
}

func TestReReviewNoticeTellsReviewerToKeepCodeUnchanged(t *testing.T) {
	if !strings.Contains(reReviewNotice, "以这些要求为准") || !strings.Contains(reReviewNotice, "不要修改代码") {
		t.Fatalf("交给审核员的说明不完整: %q", reReviewNotice)
	}
}

// 只能从已完成的当前轮开始修正，并且要保留原任务和上一轮审核结论的位置，让模型能读到它们。
func TestStartReReviewRequirementLinksTheCompletedRound(t *testing.T) {
	ctx := context.Background()
	store, _, _ := meetingTestStore(t)
	root := newTestGitRepo(t)
	review := Run{
		ID: "review-run", RootID: "root", Mode: ModeQuick, Title: "缓存改造", TaskPrompt: "给详情接口加缓存",
		Round: 1, CurrentStep: StepDone, Status: RunStatusCompleted,
		Snapshot: TemplateSnapshot{Members: []MemberSlot{
			{SlotID: "one", Role: RoleImplementer, Agent: "codex"},
			{SlotID: "two", Role: RoleReviewer, Agent: "claude"},
		}},
		Steps: []StepCard{{Key: StepReview, DocPath: ".mindfs/runs/review-run/02-审核意见.md", Status: StepStatusDone}},
	}
	if _, err := store.CreateRun(ctx, review); err != nil {
		t.Fatal(err)
	}
	runner := &meetingTestRunner{fakeCollabRunner: &fakeCollabRunner{store: store, rootPath: root},
		respond: func(context.Context, StageTurnRequest) (string, error) {
			return "好的，请说明要修正的点。", nil
		}}
	svc := NewService(nil, runner)

	if _, err := svc.StartReReviewRequirement(ctx, "root", "review-run", 2); err == nil || !strings.Contains(err.Error(), "当前轮") {
		t.Fatalf("没有完成的轮次也能开始修正: %v", err)
	}
	detail, err := svc.StartReReviewRequirement(ctx, "root", "review-run", 1)
	if err != nil {
		t.Fatal(err)
	}
	state := detail.Run.Steps[0].Requirement
	if state == nil || state.ReviewRunID != "review-run" || state.ReviewRound != 1 {
		t.Fatalf("需求记录没有关联到审核运行: %+v", state)
	}
	if !strings.Contains(detail.Run.TaskPrompt, "给详情接口加缓存") || !strings.Contains(detail.Run.TaskPrompt, "02-审核意见.md") {
		t.Fatalf("修正对话缺少原任务或上一轮审核结论: %s", detail.Run.TaskPrompt)
	}
	if detail.Run.Mode != ModeRequirement {
		t.Fatalf("修正对话应该是需求理解记录: %s", detail.Run.Mode)
	}
}

// 确认后服务端自己整理出修正要求，并把它交给原运行开新一轮；需求记录标记为已交接。
func TestConfirmReReviewHandsTheConfirmedRequirementToTheReview(t *testing.T) {
	ctx := context.Background()
	store, _, _ := meetingTestStore(t)
	root := newTestGitRepo(t)
	review := Run{
		ID: "review-run", RootID: "root", Mode: ModeQuick, Title: "缓存改造", TaskPrompt: "给详情接口加缓存",
		Round: 1, CurrentStep: StepDone, Status: RunStatusCompleted,
		Snapshot: TemplateSnapshot{Members: []MemberSlot{
			{SlotID: "one", Role: RoleImplementer, Agent: "codex"},
			{SlotID: "two", Role: RoleReviewer, Agent: "claude"},
		}},
		Steps: []StepCard{{Key: StepReview, DocPath: ".mindfs/runs/review-run/02-审核意见.md", Status: StepStatusDone}},
	}
	if _, err := store.CreateRun(ctx, review); err != nil {
		t.Fatal(err)
	}
	if _, err := WriteRunDoc(root, "review-run", "02-审核意见.md", "# 审核意见\n\n- 缓存失效时数据可能丢失\n"); err != nil {
		t.Fatal(err)
	}
	const confirmed = "## 修正要求\n- 缓存失效时需要保留旧数据\n- 不再需要压测脚本"
	runner := &meetingTestRunner{fakeCollabRunner: &fakeCollabRunner{store: store, rootPath: root},
		respond: func(_ context.Context, req StageTurnRequest) (string, error) {
			if strings.Contains(req.Prompt, "整理给审核员的修正要求") {
				return confirmed, nil
			}
			return "好的，请说明要修正的点。", nil
		}}
	svc := NewService(nil, runner)

	start, err := svc.StartReReviewRequirement(ctx, "root", "review-run", 1)
	if err != nil {
		t.Fatal(err)
	}
	id := start.Run.ID
	waited := waitForRunCondition(t, svc, "root", id, func(d RunDetail) bool { return d.Run.Status == RunStatusWaitingUser })
	state := waited.Run.Steps[0].Requirement
	if _, err := svc.ActOnRequirement(ctx, "root", id, RequirementAction{Action: "confirm_review", Revision: state.Revision, Version: state.Version}); err != nil {
		t.Fatal(err)
	}
	done := waitForRunCondition(t, svc, "root", id, func(d RunDetail) bool {
		s := d.Run.Steps[0].Requirement
		return s != nil && (s.HandedRunID != "" || d.Run.ErrorMessage != "")
	})
	s := done.Run.Steps[0].Requirement
	if s.HandedRunID != "review-run" || s.ReviewPending {
		t.Fatalf("确认后没有交给再审: handed=%q pending=%t error=%q", s.HandedRunID, s.ReviewPending, done.Run.ErrorMessage)
	}
	doc, err := readRequirementDoc(root, id, s.Version)
	if err != nil || !strings.Contains(doc, "缓存失效时需要保留旧数据") {
		t.Fatalf("交给审核的应该是整理后的修正要求: %v\n%s", err, doc)
	}
	after, err := svc.GetRunDetail(ctx, "root", "review-run")
	if err != nil || after.Run.Round != 2 {
		t.Fatalf("原运行应该开出新一轮审核: round=%d err=%v", after.Run.Round, err)
	}
	// 第二轮启动后还会写入交接文件。等它退出再清理临时项目。
	svc.mu.Lock()
	worker := svc.workers[workerKey("root", "review-run")]
	svc.mu.Unlock()
	if worker != nil {
		select {
		case <-worker.done:
		case <-time.After(5 * time.Second):
			t.Fatal("第二轮审核未退出")
		}
	}
}
