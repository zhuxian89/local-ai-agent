package collab

import (
	"context"
	"database/sql"
	"fmt"
	"path/filepath"
	"strings"
	"testing"

	"mindfs/server/internal/agent"
	agenttypes "mindfs/server/internal/agent/types"
)

const agentNetworkNotice = "⚠ There was a network issue connecting to the server, please try again."

func newNoWorkTestService(t *testing.T, runner *fakeCollabRunner) (*Service, *Store) {
	t.Helper()
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "nowork.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	db.SetMaxOpenConns(1)
	store, err := NewStore(db)
	if err != nil {
		t.Fatal(err)
	}
	tplStore, err := NewTemplateStoreAt(filepath.Join(t.TempDir(), "collab-templates.json"))
	if err != nil {
		t.Fatal(err)
	}
	runner.store = store
	runner.statuses = []agent.Status{
		{Name: "claude", Installed: true, Available: true, Models: []agenttypes.ModelInfo{{ID: "claude-opus-4-6"}}},
		{Name: "codex", Installed: true, Available: true, Models: []agenttypes.ModelInfo{{ID: "gpt-5.4"}}, Modes: []agenttypes.ModeInfo{{ID: "full-access"}}},
	}
	svc := NewService(tplStore, runner)
	svc.SetHomeDir(t.TempDir())
	return svc, store
}

func startNoWorkRun(t *testing.T, svc *Service) Run {
	t.Helper()
	run, err := svc.StartQuickRun(context.Background(), StartQuickRunInput{
		RootID: "r1", TaskPrompt: "验证代理失败后不进入下一步",
		Members: []MemberSlot{
			{Role: RoleImplementer, Agent: "codex", Model: "gpt-5.4", PermissionMode: "full-access"},
			{Role: RoleReviewer, Agent: "claude", Model: "claude-opus-4-6"},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	return run.Run
}

// A stage whose agent answered with an error notice and never opened a file must stop as
// failed: no handoff document, no review, and a manual retry runs the same stage again.
func TestStageWithoutToolCallsFailsInsteadOfDeliveringTheErrorText(t *testing.T) {
	ctx := context.Background()
	repo := newTestGitRepo(t)
	runner := &fakeCollabRunner{rootPath: repo, noToolCalls: true}
	runner.handler = func(callIndex int, req StageTurnRequest) (string, error) {
		if callIndex == 0 {
			return agentNetworkNotice, nil
		}
		if strings.HasSuffix(req.SessionKey, "-impl") {
			return "# 实现说明\n\n已完成。", nil
		}
		return "", fmt.Errorf("test stopped at %s", req.SessionKey)
	}
	svc, _ := newNoWorkTestService(t, runner)
	run := startNoWorkRun(t, svc)

	detail := waitForRunCondition(t, svc, "r1", run.ID, func(d RunDetail) bool { return d.Run.Status == RunStatusFailed })
	if detail.Run.CurrentStep != StepImpl {
		t.Fatalf("run moved on to %q after a failed implementation", detail.Run.CurrentStep)
	}
	if !strings.Contains(detail.Run.ErrorMessage, "network issue") || !strings.Contains(detail.Run.ErrorMessage, "没有读取任何文件") {
		t.Fatalf("failure should show the agent's own reply, got %q", detail.Run.ErrorMessage)
	}
	if body, err := ReadRunDoc(repo, run.ID, run.doc(DocImpl)); err == nil && strings.TrimSpace(body) != "" {
		t.Fatalf("error text was saved as the implementation document: %q", body)
	}
	if step := findStep(&detail.Run, StepImpl); step == nil || step.Status != StepStatusFailed {
		t.Fatalf("implementation step should be failed, got %+v", step)
	}
	runner.mu.Lock()
	turns := len(runner.turns)
	runner.mu.Unlock()
	if turns != 1 {
		t.Fatalf("no later stage may start after the failure, saw %d turns", turns)
	}

	// Manual retry: the agent now does real work (calls a tool), so the stage is delivered.
	runner.mu.Lock()
	runner.noToolCalls = false
	runner.mu.Unlock()
	if res, err := svc.ContinueRun(ctx, "r1", run.ID); err != nil || res.ProgressAction != "resumed" {
		t.Fatalf("retry = %s %v", res.ProgressAction, err)
	}
	waitForRunCondition(t, svc, "r1", run.ID, func(d RunDetail) bool {
		step := findStep(&d.Run, StepImpl)
		// The fake reviewer stops the run. Wait for it before removing its workspace.
		return step != nil && step.Status == StepStatusDone && d.Run.Status == RunStatusFailed && d.Run.CurrentStep == StepReview
	})
	body, err := ReadRunDoc(repo, run.ID, run.doc(DocImpl))
	if err != nil || !strings.Contains(body, "已完成") || strings.Contains(body, "network issue") {
		t.Fatalf("retry should deliver the real document, got %q %v", body, err)
	}
}

// A response stage that came back without any structured block must fail, not turn every
// review item into a dispute for the author to rule on.
func TestResponseStageWithoutStructuredReplyFailsInsteadOfInventingDisputes(t *testing.T) {
	repo := newTestGitRepo(t)
	runner := &fakeCollabRunner{rootPath: repo}
	runner.handler = func(callIndex int, req StageTurnRequest) (string, error) {
		switch callIndex {
		case 0:
			return "# 实现说明\n\n已完成。", nil
		case 1:
			return strings.Join([]string{"# 审核意见", "```mindfs-control", `{"kind":"review","summary":"一条意见","items":[{"item_id":"R1","dimension":"functional","severity":"high","file_path":"service.go","line_start":3,"title":"检查边界","description":"需要确认"}]}`, "```"}, "\n"), nil
		case 2:
			return "我这就处理，请稍候。", nil
		}
		return "", fmt.Errorf("test stopped at %s", req.SessionKey)
	}
	svc, store := newNoWorkTestService(t, runner)
	run := startNoWorkRun(t, svc)

	detail := waitForRunCondition(t, svc, "r1", run.ID, func(d RunDetail) bool { return d.Run.Status == RunStatusFailed })
	if detail.Run.CurrentStep != StepResponse || !strings.Contains(detail.Run.ErrorMessage, "没有可解析的结构化内容") {
		t.Fatalf("step=%q err=%q", detail.Run.CurrentStep, detail.Run.ErrorMessage)
	}
	items, err := store.ListReviewItems(context.Background(), run.ID)
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range items {
		if item.ImplementerStatus != "" {
			t.Fatalf("%s was given status %q although the agent never answered it", item.ItemID, item.ImplementerStatus)
		}
	}
	if body, err := ReadRunDoc(repo, run.ID, run.doc(DocResponse)); err == nil && strings.TrimSpace(body) != "" {
		t.Fatalf("response document should not exist, got %q", body)
	}
}

// A meeting member who answered with an error notice and never opened a file has not made a
// proposal: the turn waits for the author to continue and nothing is saved as their statement.
func TestMeetingMemberWithoutToolCallsIsNotDeliveredAsProposal(t *testing.T) {
	root, ctx := newTestGitRepo(t), context.Background()
	store, _, _ := meetingTestStore(t)
	runner := &meetingTestRunner{fakeCollabRunner: &fakeCollabRunner{store: store, rootPath: root}, noToolCalls: true}
	runner.respond = func(_ context.Context, req StageTurnRequest) (string, error) {
		return agentNetworkNotice, nil
	}
	svc := NewService(nil, runner)
	svc.SetHomeDir(t.TempDir())
	created, err := svc.StartMeeting(ctx, StartMeetingInput{StartQuickRunInput: StartQuickRunInput{
		RootID: "root", TaskPrompt: "验证成员没有干活不算发言",
		Members: []MemberSlot{{SlotID: "one", Agent: "codex"}, {SlotID: "two", Agent: "claude"}},
	}})
	if err != nil {
		t.Fatal(err)
	}
	detail := waitForRunCondition(t, svc, "root", created.Run.ID, func(d RunDetail) bool {
		if d.Meeting == nil || len(d.Meeting.Rounds) == 0 {
			return false
		}
		for _, turn := range d.Meeting.Rounds[0].Turns {
			if turn.Status == StepStatusWaitingUser {
				return true
			}
		}
		return false
	})
	for _, turn := range detail.Meeting.Rounds[0].Turns {
		if turn.Status == StepStatusDone {
			t.Fatalf("%s was delivered although the agent never opened a file: %#v", turn.SlotID, turn)
		}
		if turn.Doc != "" {
			if body, err := ReadRunDoc(root, created.Run.ID, turn.Doc); err == nil && strings.TrimSpace(body) != "" {
				t.Fatalf("error text saved as a proposal document %s: %q", turn.Doc, body)
			}
		}
	}
	if len(detail.Meeting.Rounds[0].Items) != 0 {
		t.Fatalf("no proposal should exist, got %#v", detail.Meeting.Rounds[0].Items)
	}
}
