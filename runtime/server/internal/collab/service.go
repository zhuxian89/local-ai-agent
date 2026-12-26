package collab

import (
	"context"
	"errors"
	"mindfs/server/internal/agent"
	agenttypes "mindfs/server/internal/agent/types"
	"strings"
	"sync"
	"time"
)

type StageSessionRequest struct {
	RootID     string
	RunID      string
	StepKey    string
	SessionKey string
	Title      string
	Agent      string
	Model      string
	ReadOnly   bool
}

type StageTurnRequest struct {
	ContextLimit          int
	FastService           string
	RootID                string
	SessionKey            string
	Agent                 string
	Model                 string
	Effort                string
	PermissionMode        string
	ReadOnly              bool
	DeveloperInstructions string
	Prompt                string
	StreamFilter          *ControlStreamFilter
	SkipSwitchHint        bool
	MemberSlotID          string
	OnRegistered          func() error
	OnToolCall            func(agenttypes.ToolCall)
	OnText                func(string)
}

type StageTurnResult struct {
	Blocks          []ControlBlock
	VisibleText     string
	DeliverableText string
	ResolvedModel   string
}

func (r StageTurnResult) deliverable() string {
	if strings.TrimSpace(r.DeliverableText) != "" {
		return r.DeliverableText
	}
	return r.VisibleText
}

type Runner interface {
	StageTurnActive(rootID, sessionKey string) bool
	CollabChangedFiles(ctx context.Context, rootID, runID string, since time.Time) (ChangeList, error)
	GetCollabStore(rootID string) (*Store, error)
	RootPath(rootID string) (string, error)
	AgentStatuses() []agent.Status
	EnsureStageSession(ctx context.Context, req StageSessionRequest) (string, error)
	RunStageTurn(ctx context.Context, req StageTurnRequest) (StageTurnResult, error)
	CancelStageTurn(ctx context.Context, rootID, sessionKey string) error
	DeleteStageSession(ctx context.Context, rootID, sessionKey string) error
	RunUpdated(rootID string, run Run, waitingCount int)
}

type TemplateWithAvailability struct {
	Template
	Availability []MemberAvailability `json:"availability"`
	AllAvailable bool                 `json:"all_available"`
}

type Service struct {
	templates *TemplateStore
	runner    Runner
	homeDir   string

	mu      sync.Mutex
	nextSeq uint64
	workers map[string]*activeWorker

	requirementMu sync.Mutex

	meetingMu   sync.Mutex
	meetings    map[string]*meetingWorker
	meetingLive sync.Map
}

func NewService(templates *TemplateStore, runner Runner) *Service {
	return &Service{
		templates: templates,
		runner:    runner,
		workers:   make(map[string]*activeWorker),
		meetings:  make(map[string]*meetingWorker),
	}
}

func (s *Service) SetHomeDir(homeDir string) {
	s.mu.Lock()
	s.homeDir = strings.TrimSpace(homeDir)
	s.mu.Unlock()
}

func (s *Service) ListTemplatesWithAvailability(mode string) ([]TemplateWithAvailability, []SkillSummary, error) {
	if s.templates == nil {
		return nil, nil, errors.New("template store not configured")
	}
	items, err := s.templates.List(mode)
	if err != nil {
		return nil, nil, err
	}
	var statuses []agent.Status
	if s.runner != nil {
		statuses = s.runner.AgentStatuses()
	}
	out := make([]TemplateWithAvailability, 0, len(items))
	for _, tpl := range items {
		checks := ValidateMembers(tpl.Members, statuses)
		allOK := len(checks) > 0
		for _, c := range checks {
			if !c.Available {
				allOK = false
				break
			}
		}
		out = append(out, TemplateWithAvailability{
			Template:     tpl,
			Availability: checks,
			AllAvailable: allOK,
		})
	}
	s.mu.Lock()
	home := s.homeDir
	s.mu.Unlock()
	return out, DiscoverUserSkills(home), nil
}

func (s *Service) SaveTemplate(tpl Template) (TemplateWithAvailability, error) {
	if s.templates == nil {
		return TemplateWithAvailability{}, errors.New("template store not configured")
	}
	saved, err := s.templates.Save(tpl)
	if err != nil {
		return TemplateWithAvailability{}, err
	}
	var statuses []agent.Status
	if s.runner != nil {
		statuses = s.runner.AgentStatuses()
	}
	checks := ValidateMembers(saved.Members, statuses)
	allOK := len(checks) > 0
	for _, c := range checks {
		if !c.Available {
			allOK = false
			break
		}
	}
	return TemplateWithAvailability{
		Template:     saved,
		Availability: checks,
		AllAvailable: allOK,
	}, nil
}

func (s *Service) DeleteTemplate(id string) error {
	if s.templates == nil {
		return errors.New("template store not configured")
	}
	return s.templates.Delete(id)
}

func (s *Service) ListRuns(ctx context.Context, rootID, mode string, limit int) ([]Run, int, error) {
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return nil, 0, err
	}
	runs, err := store.ListRuns(ctx, mode, limit)
	if err != nil {
		return nil, 0, err
	}
	waiting, err := store.CountWaitingRuns(ctx)
	if err != nil {
		return nil, 0, err
	}
	return runs, waiting, nil
}

func (s *Service) GetRunDetail(ctx context.Context, rootID, runID string) (RunDetail, error) {
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return RunDetail{}, err
	}
	run, err := store.GetRun(ctx, runID)
	if err != nil {
		return RunDetail{}, err
	}
	items, err := store.ListReviewItems(ctx, runID)
	if err != nil {
		return RunDetail{}, err
	}
	rootPath, err := s.runner.RootPath(rootID)
	if err != nil {
		return RunDetail{}, err
	}
	docs, _ := ListRunDocs(rootPath, runID)
	var meeting *MeetingDetail
	if run.Mode == ModeGroup {
		meeting, err = store.readMeeting(ctx, runID)
		if err != nil {
			return RunDetail{}, err
		}
		if len(meeting.Rounds) > 0 {
			s.includeMeetingLive(run, &meeting.Rounds[len(meeting.Rounds)-1])
		}
	}
	var document string
	if run.Mode == ModeRequirement {
		state := run.Steps[0].Requirement
		if state.Version > 0 {
			document, err = readRequirementDoc(rootPath, run.ID, state.Version)
			if err != nil {
				return RunDetail{}, err
			}
		}
	}
	return RunDetail{
		RequirementDocument: document,
		Meeting:             meeting,
		Run:                 run,
		ReviewItems:         items,
		Docs:                docs,
	}, nil
}

func (s *Service) ReadDoc(rootID, runID, docName string) (string, error) {
	rootPath, err := s.runner.RootPath(rootID)
	if err != nil {
		return "", err
	}
	return ReadRunDoc(rootPath, runID, docName)
}

func (s *Service) PauseRun(ctx context.Context, rootID, runID string) (RunDetail, error) {
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return RunDetail{}, err
	}
	run, err := store.GetRun(ctx, runID)
	if err != nil {
		return RunDetail{}, err
	}
	if run.Mode == ModeGroup {
		return s.pauseMeeting(ctx, rootID, runID)
	}
	if run.Mode == ModeRequirement {
		return RunDetail{}, errors.New("请在需求理解对话中停止当前回复")
	}
	runKey := workerKey(rootID, runID)
	s.mu.Lock()
	w := s.workers[runKey]
	if w != nil {
		w.paused = true
		w.cancel()
	}
	s.mu.Unlock()
	if step := findStep(&run, run.CurrentStep); step != nil && step.SessionKey != "" {
		_ = s.runner.CancelStageTurn(ctx, rootID, step.SessionKey)
	}
	if err := s.pauseCurrentStep(ctx, store, rootID, runID, "已暂停，可在右侧对话人工干预后继续"); err != nil {
		return RunDetail{}, err
	}
	return s.GetRunDetail(ctx, rootID, runID)
}

func (s *Service) ContinueRun(ctx context.Context, rootID, runID string) (RunDetail, error) {
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return RunDetail{}, err
	}
	run, err := store.GetRun(ctx, runID)
	if err != nil {
		return RunDetail{}, err
	}
	if run.Mode == ModeGroup {
		return s.continueMeeting(ctx, rootID, runID)
	}
	action, err := s.checkQuickProgress(ctx, store, rootID, runID)
	if err != nil {
		return RunDetail{}, err
	}
	detail, err := s.GetRunDetail(ctx, rootID, runID)
	detail.ProgressAction = action
	return detail, err
}

func (s *Service) checkQuickProgress(ctx context.Context, store *Store, rootID, runID string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	run, err := store.GetRun(ctx, runID)
	if err != nil {
		return "", err
	}
	if run.Mode != ModeQuick || run.CurrentStep == StepDone || run.Status == RunStatusCompleted || run.Status == RunStatusCanceled {
		return "unchanged", nil
	}
	if run.CurrentStep == StepDecisions {
		return "waiting_for_decisions", nil
	}
	worker := s.workers[workerKey(rootID, runID)]
	if run.Status == RunStatusRunning && worker != nil {
		return "running", nil
	}
	if run.Status != RunStatusRunning && run.Status != RunStatusWaitingUser && run.Status != RunStatusFailed {
		return "unchanged", nil
	}
	// Claim exactly the saved stage. A concurrent transition must not be overwritten.
	res, err := store.db.ExecContext(ctx, `UPDATE collab_runs
SET status=?, error_message='', updated_at=?
WHERE id=? AND review_round=? AND current_step=? AND status=? AND updated_at=?`,
		RunStatusRunning, time.Now().UTC().Format(time.RFC3339Nano),
		run.ID, run.Round, run.CurrentStep, run.Status, run.UpdatedAt.UTC().Format(time.RFC3339Nano))
	if err != nil {
		return "", err
	}
	if n, err := res.RowsAffected(); err != nil {
		return "", err
	} else if n == 0 {
		return "changed", nil
	}
	s.launchQuickWorkerLocked(rootID, run.ID, true, worker != nil)
	return "resumed", nil
}

func (s *Service) CleanupDocs(ctx context.Context, rootID, runID string, keepDocs []string) (RunDetail, []string, error) {
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return RunDetail{}, nil, err
	}
	run, err := store.GetRun(ctx, runID)
	if err != nil {
		return RunDetail{}, nil, err
	}
	if run.Mode == ModeGroup && run.Status != RunStatusCompleted {
		return RunDetail{}, nil, errors.New("会议确认并开始实现后才能清理过程文件")
	}
	rootPath, err := s.runner.RootPath(rootID)
	if err != nil {
		return RunDetail{}, nil, err
	}
	removed, err := CleanupRunDocs(rootPath, runID, keepDocs)
	if err != nil {
		return RunDetail{}, nil, err
	}
	remaining, _ := ListRunDocs(rootPath, runID)
	run.DocsCleaned = len(remaining) == 0
	run.UpdatedAt = time.Now().UTC()
	if err := store.UpdateRun(ctx, run); err != nil {
		return RunDetail{}, removed, err
	}
	s.notifyRunUpdated(ctx, store, rootID, run)
	detail, err := s.GetRunDetail(ctx, rootID, runID)
	return detail, removed, err
}

func (s *Service) DeleteRun(ctx context.Context, rootID, runID string) error {
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return err
	}
	run, err := store.GetRun(ctx, runID)
	if err != nil {
		return err
	}
	if run.Mode == ModeGroup {
		return s.deleteMeeting(ctx, rootID, runID)
	}
	if run.Mode == ModeRequirement {
		return s.deleteRequirement(ctx, store, run)
	}
	runKey := workerKey(rootID, runID)
	s.mu.Lock()
	if w := s.workers[runKey]; w != nil {
		w.paused = true
		w.cancel()
		delete(s.workers, runKey)
	}
	s.mu.Unlock()
	sessionKeys := make(map[string]struct{})
	for n := 1; n <= run.Round; n++ {
		for _, key := range []string{StepImpl, StepReview, StepResponse, StepFixTest} {
			sessionKeys[roundSessionKey(run.ID, n, key)] = struct{}{}
		}
	}
	for _, step := range run.Steps {
		if key := strings.TrimSpace(step.SessionKey); key != "" {
			sessionKeys[key] = struct{}{}
		}
	}
	for key := range sessionKeys {
		_ = s.runner.DeleteStageSession(ctx, rootID, key)
	}
	if rootPath, rootErr := s.runner.RootPath(rootID); rootErr == nil {
		if err := RemoveRunDir(rootPath, runID); err != nil {
			return err
		}
	}
	if err := store.DeleteRun(ctx, runID); err != nil {
		return err
	}
	waiting, _ := store.CountWaitingRuns(ctx)
	s.runner.RunUpdated(rootID, Run{ID: runID, RootID: rootID, Status: "deleted"}, waiting)
	return nil
}

func (s *Service) notifyRunUpdated(ctx context.Context, store *Store, rootID string, run Run) {
	waiting, _ := store.CountWaitingRuns(ctx)
	if s.runner != nil {
		s.runner.RunUpdated(rootID, run, waiting)
	}
}

func findStep(run *Run, key string) *StepCard {
	if run == nil {
		return nil
	}
	for i := range run.Steps {
		if run.Steps[i].Key == key {
			return &run.Steps[i]
		}
	}
	return nil
}

func workerKey(rootID, runID string) string {
	return strings.TrimSpace(rootID) + "::" + strings.TrimSpace(runID)
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}
