package collab

import (
	"errors"
	"fmt"
	"strings"
	"time"
)

func reopenMeetingDiscussion(root string, run *Run, round *MeetingRound, prior []MeetingRound, input MeetingActionInput, active bool) (MeetingRound, error) {
	if run.Status == RunStatusCanceled {
		return MeetingRound{}, errors.New("会议已取消")
	}
	if run.Status == RunStatusCompleted || run.CompletedAt != "" {
		return MeetingRound{}, errors.New("会议已经结束，不能再回到讨论")
	}
	if active || run.CurrentStep != meetingReady || run.Status != RunStatusWaitingUser || hasPendingMeetingAnswer(*round) {
		return MeetingRound{}, errors.New("请等当前操作完成后再回到讨论")
	}
	plan := currentMeetingPlan(*round)
	if plan == nil || plan.Status != StepStatusDone {
		return MeetingRound{}, errors.New("请先生成正式计划，再回到讨论")
	}
	direction := strings.TrimSpace(input.Text)
	if direction == "" {
		return MeetingRound{}, errors.New("请写下你要纠正的方向，成员会据此再讨论")
	}

	if input.PlanID != plan.ID {
		return MeetingRound{}, errors.New("正式计划版本已改变，请刷新后再操作")
	}
	if _, err := ReadRunDoc(root, run.ID, plan.Doc); err != nil {
		return MeetingRound{}, err
	}

	// 作者的纠正记为补充条目，不点名任何成员，所以不会触发单独答复。
	noteID := fmt.Sprintf("m-%02d-%03d", round.Number, len(round.Turns)+1)
	round.Turns = append(round.Turns, MeetingTurn{ID: noteID, Kind: meetingAuthor, Status: StepStatusDone,
		Doc: round.doc(meetingNotesDoc), Body: direction, At: time.Now().UTC()})
	if err := writeMeetingNotes(root, *run, *round); err != nil {
		return MeetingRound{}, err
	}

	inputs := append([]string{MeetingTopicDoc}, meetingNoteInputs(prior...)...)
	inputs = append(inputs, meetingNoteInputs(*round)...)
	inputs = append(inputs, plan.Doc)
	if len(round.Decisions) > 0 || round.AuthorOverride != "" {
		inputs = append(inputs, round.doc(meetingDecisionDoc))
	}

	// 所有条目重新打开：已对齐的条目也要对照新的纠正方向再确认一遍。
	// 成员省略某一条表示沿用上一轮的有效立场，所以认同的成员不需要重写。
	items := make([]MeetingItem, len(round.Items))
	copy(items, round.Items)
	for i := range items {
		items[i].Aligned, items[i].Stalled = false, false
	}

	run.Round++
	run.CurrentStep, run.Status, run.ErrorMessage = meetingReview, RunStatusRunning, ""
	next := MeetingRound{RunID: run.ID, Number: run.Round, Inputs: dedupeStrings(inputs), Items: items,
		ReopenedNote: noteID, RejectedPlanDoc: plan.Doc}
	next.addMembers(*run, meetingReview)
	return next, nil
}
