package collab

import (
	"context"
	"errors"
	"fmt"
	"log"
	"mindfs/server/internal/turndiff"
	"strings"
	"time"
)

type activeWorker struct {
	seq    uint64
	paused bool
	cancel context.CancelFunc
	done   chan struct{}
}

func (s *Service) launchQuickWorker(rootID, runID string, continuation, queueAfterCurrent bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.launchQuickWorkerLocked(rootID, runID, continuation, queueAfterCurrent)
}

func (s *Service) launchQuickWorkerLocked(rootID, runID string, continuation, queueAfterCurrent bool) {
	key := workerKey(rootID, runID)
	// A confirmed continuation can arrive while the previous worker is still returning.
	if cur := s.workers[key]; cur != nil && !cur.paused && !queueAfterCurrent {
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	s.nextSeq++
	mySeq := s.nextSeq
	prev := s.workers[key]
	if prev != nil {
		prev.cancel()
	}
	worker := &activeWorker{
		seq:    mySeq,
		cancel: cancel,
		done:   make(chan struct{}),
	}
	s.workers[key] = worker

	go func() {
		defer func() {
			cancel()
			s.mu.Lock()
			if s.workers[key] == worker {
				delete(s.workers, key)
			}
			close(worker.done)
			s.mu.Unlock()
		}()
		if prev != nil {
			select {
			case <-prev.done:
			case <-ctx.Done():
				return
			}
		}
		s.executeQuickRun(ctx, rootID, runID, mySeq, continuation)
	}()
}

func (s *Service) canMutateWorkerState(runKey string, seq uint64) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	w := s.workers[runKey]
	return w != nil && w.seq == seq && !w.paused
}

func (s *Service) executeQuickRun(ctx context.Context, rootID, runID string, workerSeq uint64, initialContinuation bool) {
	runKey := workerKey(rootID, runID)
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		log.Printf("[collab] store.error root=%s run=%s err=%v", rootID, runID, err)
		return
	}
	rootPath, err := s.runner.RootPath(rootID)
	if err != nil {
		log.Printf("[collab] root_path.error root=%s run=%s err=%v", rootID, runID, err)
		return
	}

	continuation := initialContinuation

	for {
		if !s.canMutateWorkerState(runKey, workerSeq) {
			return
		}
		if ctx.Err() != nil {
			if err := s.pauseCurrentStep(context.Background(), store, rootID, runID, "已暂停，可在右侧对话人工干预后继续"); err != nil {
				log.Printf("[collab] pause.error root=%s run=%s err=%v", rootID, runID, err)
			}
			return
		}
		run, err := store.GetRun(context.Background(), runID)
		if err != nil {
			return
		}
		run.workerSeq = workerSeq
		if run.Status == RunStatusWaitingUser || run.Status == RunStatusCompleted || run.Status == RunStatusCanceled || run.Status == RunStatusFailed {
			return
		}

		isCont := continuation
		continuation = false

		switch run.CurrentStep {
		case StepImpl:
			step := findStep(&run, StepImpl)
			_, err = s.beginStep(ctx, store, rootID, &run, step, false, "正在实现并整理交付说明")
			if err != nil {
				if s.canMutateWorkerState(runKey, workerSeq) {
					s.failCurrentStep(context.Background(), store, rootID, &run, step, err)
				}
				return
			}
			res, turnErr := s.handoffTurn(ctx, rootPath, run, step, taskFile, implementationInstructions(run))
			recordStepResolvedModel(&run, step, res.ResolvedModel)
			if turnErr != nil {
				if s.canMutateWorkerState(runKey, workerSeq) {
					s.handleTurnError(context.Background(), store, rootID, &run, step, turnErr)
				}
				return
			}
			if !s.canMutateWorkerState(runKey, workerSeq) {
				return
			}
			if err := saveTurnDocument(rootPath, run, DocImpl, res.deliverable()); err != nil {
				s.failCurrentStep(ctx, store, rootID, &run, step, err)
				return
			}
			summary := "已交付 " + run.doc(DocImpl)
			step.Status = StepStatusDone
			step.Summary = summary
			step.FinishedAt = time.Now().UTC().Format(time.RFC3339Nano)
			run.CurrentStep = StepReview
			run.UpdatedAt = time.Now().UTC()
			if !s.commitRunProgress(context.Background(), store, rootID, &run, step) {
				return
			}

		case StepReview:
			step := findStep(&run, StepReview)
			previousROState, previousRONote := ReadOnlyCheckState(run.ReadOnlyCheckState), run.ReadOnlyCheckNote
			if previousROState == "" || previousROState == ReadOnlyClean {
				run.ReadOnlyCheckState = string(ReadOnlyUnobserved)
				run.ReadOnlyCheckNote = "审核回合尚未完成工作区对比"
			}
			_, err = s.beginStep(ctx, store, rootID, &run, step, true, "主模型正在对照任务检查改动")
			if err != nil {
				if s.canMutateWorkerState(runKey, workerSeq) {
					s.failCurrentStep(context.Background(), store, rootID, &run, step, err)
				}
				return
			}
			s.mu.Lock()
			home := s.homeDir
			s.mu.Unlock()
			standards := BuildReviewerStandardsSection(LoadStandards(StandardsOptions{
				RootPath:   rootPath,
				HomeDir:    home,
				SkillPaths: run.Snapshot.SkillPaths,
			}))
			// Old runs may first resume in review before the task file exists.
			if _, err := WriteRunDoc(rootPath, run.ID, taskFile, implementationInstructions(run)); err != nil {
				s.failCurrentStep(ctx, store, rootID, &run, step, err)
				return
			}
			if note := strings.TrimSpace(step.AuthorNote); note != "" {
				if _, err := WriteRunDoc(rootPath, run.ID, run.doc(authorReviewNoteFile), "# 作者补充审核意见\n\n"+note+"\n"); err != nil {
					s.failCurrentStep(ctx, store, rootID, &run, step, err)
					return
				}
			}
			changes, err := s.changedFiles(ctx, rootID, run, step.ChangesSince)
			if err == nil {
				_, err = WriteRunDoc(rootPath, run.ID, run.doc(changeListFile), changes.Markdown())
			}
			if err != nil {
				s.failCurrentStep(ctx, store, rootID, &run, step, err)
				return
			}
			prevReviewDisk, _ := ReadRunDoc(rootPath, run.ID, run.doc(DocReview))
			beforeRO, roSnapErr := turndiff.Capture(ctx, rootPath)
			res, turnErr := s.handoffTurn(ctx, rootPath, run, step, run.doc("02-审核依据.md"), reviewInstructions(run, standards))
			recordStepResolvedModel(&run, step, res.ResolvedModel)
			if !s.canMutateWorkerState(runKey, workerSeq) {
				return
			}
			roState, _, roNote := FinishReadOnlySnapshot(context.Background(), beforeRO, roSnapErr)
			if turnErr != nil && roState == ReadOnlyClean {
				roState, roNote = ReadOnlyUnobserved, "审核回合中断，无法确认全程无文件改动"
			}
			if previousROState == ReadOnlyModified || (previousROState == ReadOnlyUnobserved && roState != ReadOnlyModified) {
				roState, roNote = previousROState, previousRONote
			}
			run.ReadOnlyCheckState = string(roState)
			run.ReadOnlyCheckNote = roNote
			if !s.canMutateWorkerState(runKey, workerSeq) {
				return
			}
			if turnErr != nil {
				s.handleTurnError(context.Background(), store, rootID, &run, step, turnErr)
				return
			}

			reviewBody := strings.TrimSpace(res.deliverable())
			if prevClean := stripReviewVerificationFooter(prevReviewDisk); isCont && prevClean != "" && reviewBody == "" {
				reviewBody = prevClean
			}

			parsed, parseErr := parseRoundReviewControl(res.Blocks, run.Round, step)
			if parseErr != nil {
				if _, err := WriteRunDoc(rootPath, run.ID, run.doc(DocReview), reviewBody); err != nil {
					s.failCurrentStep(ctx, store, rootID, &run, step, err)
					return
				}
				step.Status = StepStatusWaitingUser
				step.Summary = parseErr.Error() + "，请继续补齐审核意见"
				run.Status = RunStatusWaitingUser
				run.UpdatedAt = time.Now().UTC()
				_ = s.commitRunProgress(context.Background(), store, rootID, &run, step)
				return
			}

			verified := VerifyCitations(rootPath, parsed.Items)
			reviewDoc := renderReviewDocWithCitations(reviewBody, verified, roState, roNote)
			if len(parsed.Resolved) > 0 {
				reviewDoc += "\n已解决的原意见：" + strings.Join(parsed.Resolved, "、") + "\n"
			}
			if _, wErr := WriteRunDoc(rootPath, run.ID, run.doc(DocReview), reviewDoc); wErr != nil {
				s.failCurrentStep(context.Background(), store, rootID, &run, step, wErr)
				return
			}
			if err := store.ReplaceReviewItems(context.Background(), run.ID, verified); err != nil {
				s.failCurrentStep(context.Background(), store, rootID, &run, step, err)
				return
			}

			nowStr := time.Now().UTC().Format(time.RFC3339Nano)
			step.Status = StepStatusDone
			step.FinishedAt = nowStr
			if len(verified) == 0 {
				step.Summary = firstNonEmpty(strings.TrimSpace(parsed.Summary), "未发现问题（0 条意见）")
				if s3 := findStep(&run, StepResponse); s3 != nil {
					s3.Status = StepStatusSkipped
					s3.Summary = "审核无修改意见"
				}
				if s4 := findStep(&run, StepDecisions); s4 != nil {
					s4.Status = StepStatusSkipped
					s4.Summary = "无分歧"
				}
				run.CurrentStep = StepFixTest
			} else {
				unverifiedCount := 0
				for _, it := range verified {
					if !it.CitationVerified {
						unverifiedCount++
					}
				}
				sum := firstNonEmpty(strings.TrimSpace(parsed.Summary), fmt.Sprintf("提出 %d 条审核意见", len(verified)))
				if unverifiedCount > 0 {
					sum += fmt.Sprintf("（%d 条出处待核实）", unverifiedCount)
				}
				step.Summary = sum
				run.CurrentStep = StepResponse
			}
			run.UpdatedAt = time.Now().UTC()
			if !s.commitRunProgress(context.Background(), store, rootID, &run, step) {
				return
			}

		case StepResponse:
			step := findStep(&run, StepResponse)
			items, err := store.ListReviewItems(context.Background(), run.ID)
			if err != nil {
				s.failCurrentStep(context.Background(), store, rootID, &run, step, err)
				return
			}
			respondedCount := 0
			var unresponded []string
			for _, it := range items {
				if strings.TrimSpace(it.ImplementerStatus) == "" {
					unresponded = append(unresponded, it.ItemID)
				} else {
					respondedCount++
				}
			}
			hasPartialResponses := isCont && respondedCount > 0
			var missingIDs []string
			if hasPartialResponses {
				missingIDs = unresponded
			}
			_, err = s.beginStep(ctx, store, rootID, &run, step, false, fmt.Sprintf("子模型正在回复 %d 条审核意见", len(items)))
			if err != nil {
				if s.canMutateWorkerState(runKey, workerSeq) {
					s.failCurrentStep(context.Background(), store, rootID, &run, step, err)
				}
				return
			}
			prevRespDisk, _ := ReadRunDoc(rootPath, run.ID, run.doc(DocResponse))
			res, turnErr := s.handoffTurn(ctx, rootPath, run, step, run.doc("03-回应要求.md"), responseInstructions(run, missingIDs))
			recordStepResolvedModel(&run, step, res.ResolvedModel)
			if turnErr != nil {
				if s.canMutateWorkerState(runKey, workerSeq) {
					s.handleTurnError(context.Background(), store, rootID, &run, step, turnErr)
				}
				return
			}
			if !s.canMutateWorkerState(runKey, workerSeq) {
				return
			}

			if parseResponseControl(res.Blocks) == nil {
				// No structured reply at all: do not invent a dispute for every item.
				s.failCurrentStep(context.Background(), store, rootID, &run, step,
					fmt.Errorf("子模型的回应没有可解析的结构化内容，未生成回应文档。它的回复：%s", replyExcerpt(res.VisibleText)))
				return
			}
			reconciled, respSummary, stillMissing := ReconcileImplementerResponses(items, res.Blocks)
			afterRespDisk, _ := ReadRunDoc(rootPath, run.ID, run.doc(DocResponse))
			mergedRespDoc := buildResponseDocContent(prevRespDisk, afterRespDisk, res.deliverable(), hasPartialResponses, reconciled, len(stillMissing) == 0)
			if _, wErr := WriteRunDoc(rootPath, run.ID, run.doc(DocResponse), mergedRespDoc); wErr != nil {
				s.failCurrentStep(context.Background(), store, rootID, &run, step, wErr)
				return
			}

			if len(stillMissing) > 0 {
				if err := store.ReplaceReviewItems(context.Background(), run.ID, reconciled); err != nil {
					s.failCurrentStep(context.Background(), store, rootID, &run, step, err)
					return
				}
				step.Status = StepStatusWaitingUser
				step.Summary = fmt.Sprintf("回应缺少条目 %s，未通过完整性校验，请点击继续补齐", strings.Join(stillMissing, ", "))
				run.Status = RunStatusWaitingUser
				run.UpdatedAt = time.Now().UTC()
				_ = s.commitRunProgress(context.Background(), store, rootID, &run, step)
				return
			}

			if err := store.ReplaceReviewItems(context.Background(), run.ID, reconciled); err != nil {
				s.failCurrentStep(context.Background(), store, rootID, &run, step, err)
				return
			}

			disputed := 0
			for _, it := range reconciled {
				if it.ImplementerStatus == ImplementerStatusDisputed {
					disputed++
				}
			}
			nowStr := time.Now().UTC().Format(time.RFC3339Nano)
			step.Status = StepStatusDone
			step.FinishedAt = nowStr
			step.Summary = respSummary

			if disputed > 0 {
				run.CurrentStep = StepDecisions
				run.Status = RunStatusWaitingUser
				if s4 := findStep(&run, StepDecisions); s4 != nil {
					s4.Status = StepStatusWaitingUser
					s4.StartedAt = nowStr
					s4.Summary = fmt.Sprintf("%d 条分歧等待作者拍板", disputed)
				}
				run.UpdatedAt = time.Now().UTC()
				_ = s.commitRunProgress(context.Background(), store, rootID, &run, step)
				return
			}

			if s4 := findStep(&run, StepDecisions); s4 != nil {
				s4.Status = StepStatusSkipped
				s4.Summary = "无分歧"
			}
			run.CurrentStep = StepFixTest
			run.UpdatedAt = time.Now().UTC()
			if !s.commitRunProgress(context.Background(), store, rootID, &run, step) {
				return
			}

		case StepFixTest:
			step := findStep(&run, StepFixTest)
			_, err = s.beginStep(ctx, store, rootID, &run, step, false, "执行裁决修改并运行项目测试/构建")
			if err != nil {
				if s.canMutateWorkerState(runKey, workerSeq) {
					s.failCurrentStep(context.Background(), store, rootID, &run, step, err)
				}
				return
			}
			res, turnErr := s.handoffTurn(ctx, rootPath, run, step, run.doc("05-交付要求.md"), reportInstructions(run))
			recordStepResolvedModel(&run, step, res.ResolvedModel)
			if turnErr != nil {
				if s.canMutateWorkerState(runKey, workerSeq) {
					s.handleTurnError(context.Background(), store, rootID, &run, step, turnErr)
				}
				return
			}
			if !s.canMutateWorkerState(runKey, workerSeq) {
				return
			}
			reportBody := res.deliverable()
			if strings.TrimSpace(reportBody) == "" {
				s.failCurrentStep(ctx, store, rootID, &run, step, errors.New("缺少最终改动结果正文"))
				return
			}
			testStatus, testCmd, testSum := parseReportControl(res.Blocks)
			changes, err := s.changedFiles(ctx, rootID, run, "")
			if err == nil {
				err = saveTurnDocument(rootPath, run, DocReport, renderReportDoc(reportBody, testCmd, changes))
			}
			if err != nil {
				s.failCurrentStep(ctx, store, rootID, &run, step, err)
				return
			}
			now := time.Now().UTC()
			nowStr := now.Format(time.RFC3339Nano)
			step.Status = StepStatusDone
			step.FinishedAt = nowStr
			step.Summary = testSum
			run.TestStatus = testStatus
			run.TestCommand = testCmd
			run.TestSummary = testSum
			run.CurrentStep = StepDone
			run.Status = RunStatusCompleted
			run.CompletedAt = nowStr
			run.UpdatedAt = now
			_ = s.commitRunProgress(context.Background(), store, rootID, &run, step)
			return

		default:
			return
		}
	}
}
