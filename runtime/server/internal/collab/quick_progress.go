package collab

import (
	"context"
	"errors"
	"fmt"
	"log"
	"strings"
	"time"
)

func (s *Service) beginStep(ctx context.Context, store *Store, rootID string, run *Run, step *StepCard, readOnly bool, runningSummary string) (string, error) {
	if step == nil {
		return "", errors.New("step card missing")
	}
	targetKey := strings.TrimSpace(step.SessionKey)
	if targetKey == "" {
		targetKey = roundSessionKey(run.ID, run.Round, step.Key)
	}
	sessKey, err := s.runner.EnsureStageSession(ctx, StageSessionRequest{
		RootID:     rootID,
		RunID:      run.ID,
		StepKey:    step.Key,
		SessionKey: targetKey,
		Title:      step.Title + " · " + run.Title,
		Agent:      step.Agent,
		Model:      step.Model,
		ReadOnly:   readOnly,
	})
	if err != nil {
		return "", err
	}
	step.SessionKey = sessKey
	step.Status = StepStatusRunning
	step.Summary = runningSummary
	if step.StartedAt == "" {
		step.StartedAt = time.Now().UTC().Format(time.RFC3339Nano)
	}
	run.Status = RunStatusRunning
	run.ErrorMessage = ""
	run.UpdatedAt = time.Now().UTC()
	if err := s.persistQuickRun(context.Background(), store, run, step.Key); err != nil {
		return "", err
	}
	s.notifyRunUpdated(context.Background(), store, rootID, *run)
	return sessKey, nil
}

var errWorkerSuperseded = errors.New("collab worker superseded")

func (s *Service) commitRunProgress(ctx context.Context, store *Store, rootID string, run *Run, step *StepCard) bool {
	stepKey := ""
	if step != nil {
		stepKey = step.Key
	}
	if err := s.persistQuickRun(ctx, store, run, stepKey); err != nil {
		if errors.Is(err, errWorkerSuperseded) {
			return false
		}
		log.Printf("[collab] update_run.error root=%s run=%s step=%s err=%v", rootID, run.ID, run.CurrentStep, err)
		s.failCurrentStep(ctx, store, rootID, run, step, fmt.Errorf("保存阶段状态失败: %w", err))
		return false
	}
	s.notifyRunUpdated(ctx, store, rootID, *run)
	return true
}

func (s *Service) handleTurnError(ctx context.Context, store *Store, rootID string, run *Run, step *StepCard, err error) {
	if isCanceledError(err) {
		if step != nil {
			step.Status = StepStatusWaitingUser
			step.Summary = "已暂停，可在右侧对话人工干预后点击继续"
		}
		run.Status = RunStatusWaitingUser
		run.UpdatedAt = time.Now().UTC()
		_ = s.commitRunProgress(ctx, store, rootID, run, step)
		return
	}
	s.failCurrentStep(ctx, store, rootID, run, step, err)
}

func (s *Service) pauseCurrentStep(ctx context.Context, store *Store, rootID, runID, summary string) error {
	s.mu.Lock()
	run, err := store.GetRun(ctx, runID)
	if err != nil || run.Status == RunStatusCompleted || run.Status == RunStatusCanceled || run.Status == RunStatusWaitingUser {
		s.mu.Unlock()
		return err
	}
	if step := findStep(&run, run.CurrentStep); step != nil {
		step.Status = StepStatusWaitingUser
		step.Summary = summary
	}
	run.Status = RunStatusWaitingUser
	run.UpdatedAt = time.Now().UTC()
	err = store.UpdateRun(ctx, run)
	s.mu.Unlock()
	if err != nil {
		return fmt.Errorf("保存暂停状态失败: %w", err)
	}
	s.notifyRunUpdated(ctx, store, rootID, run)
	return nil
}

func (s *Service) failCurrentStep(ctx context.Context, store *Store, rootID string, run *Run, step *StepCard, err error) {
	msg := "执行失败"
	if err != nil {
		msg = strings.TrimSpace(err.Error())
	}
	stepKey := ""
	if step != nil {
		stepKey = step.Key
		step.Status = StepStatusFailed
		step.Summary = msg
	}
	run.Status = RunStatusFailed
	run.ErrorMessage = msg
	run.UpdatedAt = time.Now().UTC()
	if persistErr := s.persistQuickRun(ctx, store, run, stepKey); persistErr != nil {
		if errors.Is(persistErr, errWorkerSuperseded) {
			return
		}
		log.Printf("[collab] save_failure.error root=%s run=%s err=%v", rootID, run.ID, persistErr)
		run.ErrorMessage += "（失败状态未保存）"
	}
	s.notifyRunUpdated(ctx, store, rootID, *run)
}

func (s *Service) persistQuickRun(ctx context.Context, store *Store, run *Run, activeStepKey string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if run.workerSeq != 0 {
		w := s.workers[workerKey(run.RootID, run.ID)]
		if w == nil || w.seq != run.workerSeq || w.paused {
			return errWorkerSuperseded
		}
	}
	if latest, err := store.GetRun(ctx, run.ID); err == nil {
		mergeLatestQuickMembers(run, latest, activeStepKey)
	}
	return store.UpdateRun(ctx, *run)
}

func recordStepResolvedModel(run *Run, step *StepCard, resolvedModel string) {
	resolved := strings.TrimSpace(resolvedModel)
	if resolved == "" || step == nil {
		return
	}
	if strings.TrimSpace(step.Model) == "" {
		step.Model = resolved
	}
	if run == nil {
		return
	}
	for i := range run.Snapshot.Members {
		member := &run.Snapshot.Members[i]
		sameSlot := strings.TrimSpace(step.SlotID) != "" && member.SlotID == step.SlotID
		sameRole := strings.TrimSpace(step.Role) != "" && member.Role == step.Role
		if (sameSlot || sameRole) && strings.TrimSpace(member.Model) == "" {
			member.Model = resolved
			run.resolvedMember = &resolvedMemberModel{
				SlotID: member.SlotID,
				Role:   member.Role,
				Agent:  member.Agent,
				Model:  resolved,
			}
		}
	}
}

func isCanceledError(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, context.Canceled) {
		return true
	}
	lower := strings.ToLower(strings.TrimSpace(err.Error()))
	return strings.Contains(lower, "context canceled") ||
		strings.Contains(lower, "context cancelled") ||
		strings.Contains(lower, "turn canceled") ||
		strings.Contains(lower, "turn cancelled") ||
		strings.Contains(lower, "cancelled")
}
