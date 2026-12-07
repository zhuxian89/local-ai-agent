package collab

import (
	"context"
	"errors"
	"fmt"
	"log"
	"strings"
)

// StartReReviewRequirement 从一轮已完成的快速模式审核开始：作者和模型先把要修正的要求聊清楚，
// 确认后交给同一个运行的下一轮审核。它复用需求确认的对话、版本和只读限制。
func (s *Service) StartReReviewRequirement(ctx context.Context, rootID, reviewRunID string, round int) (RunDetail, error) {
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return RunDetail{}, err
	}
	review, err := store.GetRun(ctx, reviewRunID)
	if err != nil {
		return RunDetail{}, err
	}
	if review.Mode != ModeQuick || review.RootID != rootID {
		return RunDetail{}, errors.New("请选择快速模式运行")
	}
	if review.Round != round || review.CurrentStep != StepDone || review.Status != RunStatusCompleted {
		return RunDetail{}, errors.New("请刷新并从已完成的当前轮开始再审")
	}
	previousReview := findStep(&review, StepReview)
	if previousReview == nil {
		return RunDetail{}, errors.New("缺少上轮审核阶段记录")
	}
	var chat *RequirementModel
	for _, member := range review.Snapshot.Members {
		if member.Role == RoleReviewer {
			chat = &RequirementModel{Agent: member.Agent, Model: member.Model, Effort: member.Effort}
		}
	}
	task := fmt.Sprintf("作者想修正这次审核的要求。原任务：\n\n%s\n\n上一轮审核结论：`%s`\n\n请先读上一轮审核结论，和作者确认要修正、补充或排除哪些点。", review.TaskPrompt, previousReview.DocPath)
	return s.StartRequirement(ctx, ModeQuick, StartMeetingInput{
		StartQuickRunInput: StartQuickRunInput{
			RootID: rootID, Title: "修正审核要求 · " + review.Title, TaskPrompt: task,
			Members: review.Snapshot.Members, SkillPaths: review.Snapshot.SkillPaths,
		},
		ReviewRunID: reviewRunID, ReviewRound: round,
	}, chat)
}

// handoffReReview 在确认后的修正要求整理完成后调用：把确认的内容交给原运行开新一轮审核。
// 只交给已经整理好的文档；失败时保留文档，并把原因记在需求记录里，不会重复开轮。
func (s *Service) handoffReReview(store *Store, rootID, id string) {
	ctx := context.Background()
	s.requirementMu.Lock()
	run, err := store.GetRun(ctx, id)
	if err != nil {
		s.requirementMu.Unlock()
		log.Printf("[collab] re-review %s: %v", id, err)
		return
	}
	state := run.Steps[0].Requirement
	if state == nil || !state.ReviewPending || state.HandedRunID != "" {
		s.requirementMu.Unlock()
		return
	}
	root, err := s.runner.RootPath(rootID)
	var body string
	if err == nil {
		body, err = readRequirementDoc(root, id, state.Version)
	}
	reviewRunID, reviewRound := state.ReviewRunID, state.ReviewRound
	s.requirementMu.Unlock()

	if err == nil && strings.TrimSpace(body) == "" {
		err = errors.New("没有整理出修正要求，请重新确认")
	}
	if err == nil {
		_, err = s.NextReview(ctx, rootID, reviewRunID, reviewRound, reReviewNotice+body)
	}

	s.requirementMu.Lock()
	defer s.requirementMu.Unlock()
	run, loadErr := store.GetRun(ctx, id)
	if loadErr != nil {
		log.Printf("[collab] re-review %s: %v", id, loadErr)
		return
	}
	state = run.Steps[0].Requirement
	state.ReviewPending = false
	if err != nil {
		run.ErrorMessage = err.Error()
	} else {
		state.HandedRunID, state.HandedMode = reviewRunID, ModeQuick
	}
	if saveErr := s.saveRequirement(ctx, store, &run); saveErr != nil {
		log.Printf("[collab] re-review %s: %v", id, saveErr)
	}
}
