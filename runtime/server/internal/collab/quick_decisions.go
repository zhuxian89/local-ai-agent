package collab

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

type ItemDecision struct {
	ItemID   string `json:"item_id"`
	Decision string `json:"decision"`
	Note     string `json:"note,omitempty"`
}

type SubmitDecisionsInput struct {
	Round     *int           `json:"round,omitempty"`
	RootID    string         `json:"root_id"`
	RunID     string         `json:"run_id"`
	Decisions []ItemDecision `json:"decisions"`
}

func (s *Service) SubmitDecisions(ctx context.Context, in SubmitDecisionsInput) (RunDetail, error) {
	store, err := s.runner.GetCollabStore(in.RootID)
	if err != nil {
		return RunDetail{}, err
	}
	run, err := store.GetRun(ctx, in.RunID)
	if err != nil {
		return RunDetail{}, err
	}
	if (in.Round != nil && *in.Round != run.Round) || (in.Round == nil && run.Round > 1) {
		return RunDetail{}, errors.New("裁决轮次已变化，请刷新")
	}
	if run.CurrentStep != StepDecisions || run.Status != RunStatusWaitingUser {
		return RunDetail{}, errors.New("当前运行不在分歧裁决阶段")
	}
	items, err := store.ListReviewItems(ctx, run.ID)
	if err != nil {
		return RunDetail{}, err
	}
	byID := make(map[string]ItemDecision, len(in.Decisions))
	for _, d := range in.Decisions {
		byID[strings.ToUpper(strings.TrimSpace(d.ItemID))] = d
	}

	disputedCount := 0
	for i := range items {
		if items[i].ImplementerStatus != ImplementerStatusDisputed {
			continue
		}
		disputedCount++
		dec, ok := byID[strings.ToUpper(strings.TrimSpace(items[i].ItemID))]
		if !ok {
			return RunDetail{}, fmt.Errorf("请对分歧条目 %s 做出决定", items[i].ItemID)
		}
		choice := strings.TrimSpace(dec.Decision)
		note := strings.TrimSpace(dec.Note)
		switch choice {
		case DecisionAcceptReview, DecisionKeepImplementer:
		case DecisionCustom:
			if note == "" {
				return RunDetail{}, fmt.Errorf("条目 %s 选择了自定义指示，请填写说明", items[i].ItemID)
			}
		default:
			return RunDetail{}, fmt.Errorf("条目 %s 的裁决类型 %q 无效", items[i].ItemID, choice)
		}
		items[i].AuthorDecision = choice
		items[i].AuthorNote = note
		items[i].UpdatedAt = time.Now().UTC().Format(time.RFC3339Nano)
	}

	rootPath, err := s.runner.RootPath(in.RootID)
	if err != nil {
		return RunDetail{}, err
	}
	nowStr := time.Now().UTC().Format(time.RFC3339Nano)
	if step := findStep(&run, StepDecisions); step != nil {
		if step.StartedAt == "" {
			step.StartedAt = nowStr
		}
		step.FinishedAt = nowStr
		step.Status = StepStatusDone
		step.Summary = fmt.Sprintf("已裁决 %d 条分歧", disputedCount)
	}
	run.CurrentStep = StepFixTest
	run.Status = RunStatusRunning
	run.ErrorMessage = ""
	run.UpdatedAt = time.Now().UTC()
	steps, err := json.Marshal(run.Steps)
	if err != nil {
		return RunDetail{}, err
	}
	key := workerKey(in.RootID, run.ID)
	s.mu.Lock()
	responseWorker := s.workers[key]
	s.mu.Unlock()
	tx, err := store.db.BeginTx(ctx, nil)
	if err != nil {
		return RunDetail{}, err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, `UPDATE collab_runs
SET current_step=?, status=?, step_status_json=?, error_message='', updated_at=?
WHERE id=? AND review_round=? AND current_step=? AND status=?`,
		run.CurrentStep, run.Status, string(steps), run.UpdatedAt.Format(time.RFC3339Nano),
		run.ID, run.Round, StepDecisions, RunStatusWaitingUser)
	if err != nil {
		return RunDetail{}, err
	}
	if count, err := res.RowsAffected(); err != nil {
		return RunDetail{}, err
	} else if count != 1 {
		return RunDetail{}, errors.New("裁决状态已变化，请刷新")
	}
	for _, item := range items {
		if item.ImplementerStatus != ImplementerStatusDisputed {
			continue
		}
		if _, err := tx.ExecContext(ctx, `UPDATE collab_review_items
SET author_decision=?, author_note=?, updated_at=? WHERE run_id=? AND item_id=?`,
			item.AuthorDecision, item.AuthorNote, item.UpdatedAt, run.ID, item.ItemID); err != nil {
			return RunDetail{}, err
		}
	}
	if _, err := WriteRunDoc(rootPath, run.ID, run.doc(DocDecisions), renderDecisionsDoc(run, items)); err != nil {
		return RunDetail{}, err
	}
	if err := tx.Commit(); err != nil {
		return RunDetail{}, err
	}
	s.notifyRunUpdated(ctx, store, in.RootID, run)
	s.mu.Lock()
	// A progress check can start the final step after the commit. Only replace the response worker.
	if worker := s.workers[key]; worker == nil || worker == responseWorker {
		s.launchQuickWorkerLocked(in.RootID, run.ID, false, true)
	}
	s.mu.Unlock()
	return s.GetRunDetail(ctx, in.RootID, run.ID)
}
