package collab

import (
	"context"
	"slices"
	"strings"
	"testing"
)

const reopenDirection = "不要新建缓存层，直接在现有接口里加本地缓存，别引入新依赖。"

// 一个已经对齐、正式计划也生成好的会议，处在就绪阶段。
func readyMeetingFixture(t *testing.T, dispute bool) (*Service, *meetingTestRunner, Run, string) {
	t.Helper()
	root, ctx := newTestGitRepo(t), context.Background()
	store, _, _ := meetingTestStore(t)
	run := Run{ID: "reopen", RootID: "root", Mode: ModeGroup, Round: 1, CurrentStep: meetingAligned, Status: RunStatusWaitingUser,
		Snapshot: TemplateSnapshot{FinalAuthorSlotID: "one", Members: []MemberSlot{
			{SlotID: "one", Agent: "codex"}, {SlotID: "two", Agent: "claude"},
		}}}
	// 与真实会议一致：条目有提案（带版本号和提案人），两位成员都表态同意。
	proposal := MeetingPosition{ID: "C1", Title: "保留入口", SlotID: "one", Stance: "propose", Quote: "保留入口", VersionID: "C1-v1"}
	round := MeetingRound{RunID: run.ID, Number: 1, Items: []MeetingItem{{ID: "C1", Title: "保留入口", Aligned: true, Revision: 1, Proposal: &proposal,
		Positions: []MeetingPosition{
			{ID: "C1", SlotID: "one", Stance: "agree", Quote: "保留入口", VersionID: "C1-v1", Source: "author"},
			{ID: "C1", SlotID: "two", Stance: "agree", Quote: "保留入口", VersionID: "C1-v1"},
		}}}}
	round.SummaryDoc = round.doc(meetingSummaryDoc)
	if _, err := WriteRunDoc(root, run.ID, round.SummaryDoc, renderMeetingItems(run, round)); err != nil {
		t.Fatal(err)
	}
	if _, err := store.createMeeting(ctx, run, round); err != nil {
		t.Fatal(err)
	}
	runner := &meetingTestRunner{fakeCollabRunner: &fakeCollabRunner{store: store, rootPath: root},
		respond: func(_ context.Context, req StageTurnRequest) (string, error) {
			switch {
			case strings.Contains(req.Prompt, "作为主笔") && strings.Contains(req.Prompt, "作者的纠正方向"):
				return "第二版计划：只在现有接口加本地缓存。", nil
			case dispute && req.Agent == "claude" && strings.Contains(req.Prompt, "第02轮/02-互评/00-条目.md"):
				return "缓存应放在现有接口。\n\n```mindfs-control\n" +
					`{"kind":"meeting-positions","items":[{"id":"C1","version_id":"C1-v1","stance":"disagree","quote":"缓存应放在现有接口。","reason":"旧稿单独建层"}]}` + "\n```", nil
			case strings.Contains(req.Prompt, "作为主笔"):
				return "第一版计划：新建独立缓存层。", nil
			case strings.Contains(req.Prompt, "核对你的观点"):
				return "表述准确。\n\n```mindfs-control\n{\"kind\":\"meeting-confirmation\",\"confirmed\":true}\n```", nil
			default:
				// 成员互评：没有更新，提交空 items，沿用上一轮立场。
				return "维持原立场。\n\n```mindfs-control\n{\"kind\":\"meeting-positions\",\"items\":[]}\n```", nil
			}
		}}
	svc := NewService(nil, runner)
	svc.SetHomeDir(t.TempDir())
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "plan"}); err != nil {
		t.Fatal(err)
	}
	waitForRunCondition(t, svc, run.RootID, run.ID, func(d RunDetail) bool {
		return d.Run.CurrentStep == meetingReady && d.Run.Status == RunStatusWaitingUser
	})
	return svc, runner, run, root
}

func TestMeetingReopenRejectsUnsafeStates(t *testing.T) {
	svc, _, run, _ := readyMeetingFixture(t, false)
	ctx := context.Background()

	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "reopen", PlanID: "m-01-001", Text: "   "}); err == nil || !strings.Contains(err.Error(), "纠正的方向") {
		t.Fatalf("没有写纠正方向就能回到讨论: %v", err)
	}
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 9, Action: "reopen", PlanID: "m-01-001", Text: reopenDirection}); err == nil {
		t.Fatal("过期的轮次也能回到讨论")
	}
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "reopen", PlanID: "stale", Text: reopenDirection}); err == nil {
		t.Fatal("旧版本的纠正被用于当前正式计划")
	}
	detail, _ := svc.GetRunDetail(ctx, run.RootID, run.ID)
	if detail.Run.Round != 1 || detail.Run.CurrentStep != meetingReady {
		t.Fatalf("被拒绝的操作改变了会议状态: %+v", detail.Run)
	}

	// 已经结束的会议不能再回到讨论。
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "finish"}); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "reopen", PlanID: "m-01-001", Text: reopenDirection}); err == nil || !strings.Contains(err.Error(), "已经结束") {
		t.Fatalf("已结束的会议回到了讨论: %v", err)
	}
}

func TestMeetingReopenStartsAnotherRoundFromTheAuthorsCorrection(t *testing.T) {
	svc, runner, run, root := readyMeetingFixture(t, false)
	ctx := context.Background()

	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "reopen", PlanID: "m-01-001", Text: reopenDirection}); err != nil {
		t.Fatal(err)
	}
	// 新一轮的互评跑完后，会议停在“对齐”，等作者继续。
	detail := waitForRunCondition(t, svc, run.RootID, run.ID, func(d RunDetail) bool {
		return d.Run.Round == 2 && d.Run.CurrentStep == meetingAligned && d.Run.Status == RunStatusWaitingUser
	})
	if len(detail.Meeting.Rounds) != 2 {
		t.Fatalf("应该有两轮: %d", len(detail.Meeting.Rounds))
	}
	old, next := detail.Meeting.Rounds[0], detail.Meeting.Rounds[1]

	// 作者的纠正被记在旧一轮的补充里，并且没有触发任何单独答复。
	var note MeetingTurn
	for _, turn := range old.Turns {
		if turn.Kind == meetingAuthor && turn.Body == reopenDirection {
			note = turn
		}
		if turn.Kind == meetingAnswer {
			t.Fatalf("回到讨论不应该触发单独答复: %+v", turn)
		}
	}
	if note.ID == "" || next.ReopenedNote != note.ID {
		t.Fatalf("新一轮没有指向作者的纠正: note=%q reopened=%q", note.ID, next.ReopenedNote)
	}
	notes, err := ReadRunDoc(root, run.ID, old.doc(meetingNotesDoc))
	if err != nil || !strings.Contains(notes, reopenDirection) {
		t.Fatalf("作者补充文件没有写入纠正方向: %v\n%s", err, notes)
	}

	// 被退回的上一稿存档了，并且成员能读到它和作者的补充。
	archived, err := ReadRunDoc(root, run.ID, next.RejectedPlanDoc)
	if err != nil || !strings.Contains(archived, "第一版计划") {
		t.Fatalf("上一稿没有存档: %v %q\n%s", err, next.RejectedPlanDoc, archived)
	}
	if !slices.Contains(next.Inputs, next.RejectedPlanDoc) || !slices.Contains(next.Inputs, old.doc(meetingNotesDoc)) {
		t.Fatalf("新一轮的输入缺少上一稿或作者补充: %v", next.Inputs)
	}

	// 条目全部重新打开过：每位成员都被要求对照纠正方向，提示词里写明了位置。
	found := 0
	for _, request := range runner.turns {
		prompt := request.Prompt
		if strings.Contains(prompt, "作者看过正式计划后不满意") {
			found++
			if !strings.Contains(prompt, note.ID) || !strings.Contains(prompt, next.RejectedPlanDoc) ||
				!strings.Contains(prompt, "逐条对照本轮清单") {
				t.Fatalf("成员提示缺少纠正方向的位置或要求:\n%s", prompt)
			}
		}
	}
	if found != 2 {
		t.Fatalf("两位成员都应该收到回到讨论的提示，实际 %d 位", found)
	}
	// 成员没有异议，沿用上一轮立场，所以条目重新对齐。
	if len(next.Items) != 1 || !next.Items[0].Aligned {
		t.Fatalf("没有异议的成员沿用上一轮立场后，条目应当重新对齐: %+v", next.Items)
	}

	// 继续走到第二份计划：主笔被要求按纠正方向写，并交代与上一稿的差异。
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 2, Action: "plan"}); err != nil {
		t.Fatal(err)
	}
	final := waitForRunCondition(t, svc, run.RootID, run.ID, func(d RunDetail) bool {
		return d.Run.Round == 2 && d.Run.CurrentStep == meetingReady && d.Run.Status == RunStatusWaitingUser
	})
	var newPlan MeetingTurn
	for _, turn := range final.Meeting.Rounds[1].Turns {
		if turn.Kind == meetingPlan {
			newPlan = turn
		}
	}
	if newPlan.Doc == "" || newPlan.Doc == MeetingPlanDoc {
		t.Fatalf("回到讨论后的计划不能复用上一稿的路径，否则会被当作已交付: %q", newPlan.Doc)
	}
	if body, err := ReadRunDoc(root, run.ID, MeetingPlanDoc); err != nil || !strings.Contains(body, "第一版计划") {
		t.Fatalf("上一稿被新计划覆盖: %v\n%s", err, body)
	}
	if body, err := ReadRunDoc(root, run.ID, newPlan.Doc); err != nil || !strings.Contains(body, "第二版计划") {
		t.Fatalf("新计划没有写入主笔的回复: %v\n%s", err, body)
	}
	planned := false
	for _, request := range runner.turns {
		prompt := request.Prompt
		if strings.Contains(prompt, "作为主笔") && strings.Contains(prompt, newPlan.Doc) {
			planned = true
			if !strings.Contains(prompt, "必须按作者的纠正方向调整") || !strings.Contains(prompt, "与上一稿的主要差异") || !strings.Contains(prompt, next.RejectedPlanDoc) {
				t.Fatalf("主笔提示没有要求按纠正方向重写:\n%s", prompt)
			}
		}
	}
	if !planned {
		t.Fatal("回到讨论后没有重新生成计划")
	}
}

// 回到讨论、重新生成计划之后，交给快速模式实现的必须是新计划，而不是被退回的上一稿。
func TestMeetingReopenHandsTheNewPlanToImplementation(t *testing.T) {
	svc, _, run, _ := readyMeetingFixture(t, true)
	ctx := context.Background()
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "reopen", PlanID: "m-01-001", Text: reopenDirection}); err != nil {
		t.Fatal(err)
	}
	waitForRunCondition(t, svc, run.RootID, run.ID, func(d RunDetail) bool {
		return d.Run.Round == 2 && d.Run.CurrentStep == meetingAligned && d.Run.Status == RunStatusWaitingUser
	})
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 2, Action: "next"}); err != nil {
		t.Fatal(err)
	}
	waitForRunCondition(t, svc, run.RootID, run.ID, func(d RunDetail) bool {
		return d.Run.Round == 3 && d.Run.CurrentStep == meetingAligned && d.Run.Status == RunStatusWaitingUser
	})
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 3, Action: "plan", OverrideAll: true, Text: reopenDirection}); err != nil {
		t.Fatal(err)
	}
	ready := waitForRunCondition(t, svc, run.RootID, run.ID, func(d RunDetail) bool {
		return d.Run.Round == 3 && d.Run.CurrentStep == meetingReady && d.Run.Status == RunStatusWaitingUser
	})
	plan := currentMeetingPlan(ready.Meeting.Rounds[2])
	if plan == nil || plan.Doc == MeetingPlanDoc {
		t.Fatalf("第三轮没有生成新的计划: %+v", plan)
	}
	handed, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 3, Action: "implement", PlanID: plan.ID})
	if err != nil {
		t.Fatal(err)
	}
	child := handed.Meeting.QuickRunID
	if child == "" {
		t.Fatal("没有交给快速模式")
	}
	task, err := svc.GetRunDetail(ctx, run.RootID, child)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(task.Run.TaskPrompt, "第二版计划") || strings.Contains(task.Run.TaskPrompt, "第一版计划") {
		t.Fatalf("交接带走的不是新计划:\n%s", task.Run.TaskPrompt)
	}
}

// 正式计划生成后若追问答复中途被取消/失败而停在 waiting_user，不应锁死“回到讨论”，
// 作者可以直接开启新一轮，且未完成的旧答复不会被带入新一轮材料。
func TestMeetingReopenAllowsInterruptedReadyAnswer(t *testing.T) {
	svc, runner, run, _ := readyMeetingFixture(t, false)
	ctx := context.Background()

	origRespond := runner.respond
	runner.respond = func(ctx context.Context, req StageTurnRequest) (string, error) {
		if strings.Contains(req.Prompt, "回答作者点名的补充问题") {
			return "", context.Canceled
		}
		return origRespond(ctx, req)
	}
	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "message", Text: "追问一下缓存细节"}); err != nil {
		t.Fatal(err)
	}
	interrupted := waitForRunCondition(t, svc, run.RootID, run.ID, func(d RunDetail) bool {
		return d.Run.Status == RunStatusWaitingUser && strings.Contains(d.Run.ErrorMessage, "context canceled")
	})
	if !hasPendingMeetingAnswer(interrupted.Meeting.Rounds[0]) {
		t.Fatalf("预期存在未完成的追问答复: %+v", interrupted.Meeting.Rounds[0].Turns)
	}

	if _, err := svc.MeetingAction(ctx, run.RootID, run.ID, MeetingActionInput{Round: 1, Action: "reopen", PlanID: "m-01-001", Text: reopenDirection}); err != nil {
		t.Fatalf("中断的追问答复阻塞了回到讨论: %v", err)
	}
	detail := waitForRunCondition(t, svc, run.RootID, run.ID, func(d RunDetail) bool {
		return d.Run.Round == 2 && d.Run.CurrentStep == meetingAligned && d.Run.Status == RunStatusWaitingUser
	})
	next := detail.Meeting.Rounds[1]
	for _, doc := range next.Inputs {
		if strings.Contains(doc, "04-补充答复") {
			t.Fatalf("未完成的旧追问答复不应进入新一轮输入: %v", next.Inputs)
		}
	}
}
