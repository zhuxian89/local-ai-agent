package collab

import (
	"context"
	"fmt"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestMemberFastServiceIsNormalizedAndKeptInTemplates(t *testing.T) {
	store, err := NewTemplateStoreAt(filepath.Join(t.TempDir(), "collab-templates.json"))
	if err != nil {
		t.Fatal(err)
	}
	saved, err := store.Save(Template{Name: "Fast", Mode: ModeQuick, Members: []MemberSlot{
		{Role: RoleImplementer, Agent: "codex", Model: "gpt-5.4", FastService: " ON "},
		{Role: RoleReviewer, Agent: "claude", Model: "claude-opus-4-6", FastService: "turbo"},
	}})
	if err != nil {
		t.Fatal(err)
	}
	if saved.Members[0].FastService != "on" || saved.Members[1].FastService != "" {
		t.Fatalf("fast service must keep only on/off: %#v", saved.Members)
	}
	loaded, err := store.List(ModeQuick)
	if err != nil || len(loaded) != 1 || loaded[0].Members[0].FastService != "on" {
		t.Fatalf("saved choice must survive a reload: %#v, %v", loaded, err)
	}
	legacy := MemberSlot{Role: RoleImplementer, Agent: "codex"}
	if legacy.FastService != "" {
		t.Fatalf("members saved before this field existed mean agent default: %#v", legacy)
	}
}

func TestQuickRunSendsMemberFastServiceOnEveryStage(t *testing.T) {
	repo := newTestGitRepo(t)
	runner := &fakeCollabRunner{rootPath: repo}
	runner.handler = func(callIndex int, req StageTurnRequest) (string, error) {
		if callIndex == 0 {
			return "# 实现说明\n\n已完成。", nil
		}
		return "", fmt.Errorf("test stopped at %s", req.SessionKey)
	}
	svc, _ := newNoWorkTestService(t, runner)
	run, err := svc.StartQuickRun(context.Background(), StartQuickRunInput{
		RootID: "r1", TaskPrompt: "验证 Fast 带到阶段请求",
		Members: []MemberSlot{
			{Role: RoleImplementer, Agent: "codex", Model: "gpt-5.4", PermissionMode: "full-access", FastService: "on"},
			{Role: RoleReviewer, Agent: "claude", Model: "claude-opus-4-6"},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	waitForRunCondition(t, svc, "r1", run.Run.ID, func(d RunDetail) bool { return d.Run.Status == RunStatusFailed })
	runner.mu.Lock()
	defer runner.mu.Unlock()
	if len(runner.turns) < 2 {
		t.Fatalf("expected implementation and review turns, got %d", len(runner.turns))
	}
	if runner.turns[0].FastService != "on" {
		t.Fatalf("implementation turn FastService = %q, want on", runner.turns[0].FastService)
	}
	if runner.turns[1].FastService != "" {
		t.Fatalf("a member without a choice must keep the agent default, got %q", runner.turns[1].FastService)
	}
}

func TestMeetingMembersSendTheirOwnFastService(t *testing.T) {
	root, ctx := newTestGitRepo(t), context.Background()
	store, _, _ := meetingTestStore(t)
	runner := &meetingTestRunner{fakeCollabRunner: &fakeCollabRunner{store: store, rootPath: root}}
	runner.respond = func(_ context.Context, _ StageTurnRequest) (string, error) {
		return "我的提案\n\n```mindfs-control\n{\"kind\":\"meeting-positions\",\"items\":[]}\n```", nil
	}
	svc := NewService(nil, runner)
	svc.SetHomeDir(t.TempDir())
	created, err := svc.StartMeeting(ctx, StartMeetingInput{StartQuickRunInput: StartQuickRunInput{
		RootID: "root", TaskPrompt: "验证成员 Fast",
		Members: []MemberSlot{
			{SlotID: "one", Agent: "codex", FastService: "on"},
			{SlotID: "two", Agent: "claude"},
		},
	}})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if _, err := svc.PauseRun(cleanupCtx, "root", created.Run.ID); err != nil {
			t.Errorf("stop meeting worker before removing test directories: %v", err)
		}
	})
	deadline := time.Now().Add(5 * time.Second)
	for {
		runner.mu.Lock()
		turns := append([]StageTurnRequest(nil), runner.turns...)
		runner.mu.Unlock()
		if len(turns) >= 2 {
			got := map[string]string{}
			for _, turn := range turns {
				got[turn.Agent] = turn.FastService
			}
			if got["codex"] != "on" || got["claude"] != "" {
				t.Fatalf("each member must send its own Fast choice: %v", got)
			}
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("meeting %s produced %d turns", created.Run.ID, len(turns))
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestChangingMemberFastServiceCountsAsAModelChange(t *testing.T) {
	existing := []MemberSlot{
		{SlotID: "primary", Role: RoleImplementer, Agent: "codex", Model: "gpt-5.4"},
		{SlotID: "reviewer", Role: RoleReviewer, Agent: "claude", Model: "claude-opus-4-6"},
	}
	next, changedSlots, changed, err := applyMemberSlotUpdates(existing, []MemberSlot{
		{SlotID: "primary", Role: RoleImplementer, Agent: "codex", Model: "gpt-5.4", FastService: "on"},
	}, ModeQuick)
	if err != nil {
		t.Fatal(err)
	}
	if next[0].FastService != "on" || !changedSlots["primary"] || len(changed) != 1 || strings.TrimSpace(next[1].FastService) != "" {
		t.Fatalf("Fast switch must be saved and mark only that slot changed: %#v %v %#v", next, changedSlots, changed)
	}
}
