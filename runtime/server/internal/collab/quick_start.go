package collab

import (
	"context"
	"errors"
	"strings"
	"time"
)

type StartQuickRunInput struct {
	requirement  *Run
	RootID       string       `json:"root_id"`
	Title        string       `json:"title,omitempty"`
	TaskPrompt   string       `json:"task_prompt"`
	TemplateID   string       `json:"template_id,omitempty"`
	TemplateName string       `json:"template_name,omitempty"`
	Members      []MemberSlot `json:"members"`
	SkillPaths   []string     `json:"skill_paths,omitempty"`
}

func (s *Service) StartQuickRun(ctx context.Context, in StartQuickRunInput) (RunDetail, error) {
	detail, err := s.createQuickRun(ctx, in, newCollabID("run"), nil)
	if err == nil {
		s.launchQuickWorker(detail.Run.RootID, detail.Run.ID, false, false)
	}
	return detail, err
}

func (s *Service) createQuickRun(ctx context.Context, in StartQuickRunInput, runID string, meeting *MeetingRound) (RunDetail, error) {
	if s.runner == nil {
		return RunDetail{}, errors.New("collab runner not configured")
	}
	rootID := strings.TrimSpace(in.RootID)
	if rootID == "" {
		return RunDetail{}, errors.New("root_id required")
	}
	taskPrompt := strings.TrimSpace(in.TaskPrompt)
	if taskPrompt == "" {
		return RunDetail{}, errors.New("任务描述不能为空")
	}

	members := append([]MemberSlot(nil), in.Members...)
	skillPaths := append([]string(nil), in.SkillPaths...)
	tplID := strings.TrimSpace(in.TemplateID)
	tplName := strings.TrimSpace(in.TemplateName)
	if len(members) == 0 && tplID != "" && s.templates != nil {
		tpl, ok, err := s.templates.Get(tplID)
		if err != nil {
			return RunDetail{}, err
		}
		if !ok {
			return RunDetail{}, errors.New("所选模板不存在")
		}
		snap := SnapshotTemplate(tpl)
		members = snap.Members
		if len(skillPaths) == 0 {
			skillPaths = snap.SkillPaths
		}
		if tplName == "" {
			tplName = snap.TemplateName
		}
	}

	tempTpl, err := normalizeAndValidateTemplate(Template{
		ID:         tplID,
		Name:       firstNonEmpty(tplName, "本次快速协作"),
		Mode:       ModeQuick,
		Members:    members,
		SkillPaths: skillPaths,
	}, time.Now().UTC())
	if err != nil {
		return RunDetail{}, err
	}

	statuses := s.runner.AgentStatuses()
	if len(statuses) > 0 {
		for _, check := range ValidateMembers(tempTpl.Members, statuses) {
			if !check.Available {
				return RunDetail{}, errors.New(check.Reason)
			}
		}
	}

	primary, reviewer := extractQuickMembers(tempTpl.Members)
	title := strings.TrimSpace(in.Title)
	if title == "" {
		title = deriveRunTitle(taskPrompt)
	}
	snapshot := SnapshotTemplate(tempTpl)
	snapshot.TemplateID = tplID
	snapshot.TemplateName = tplName

	steps := []StepCard{
		{
			Key:         StepImpl,
			Title:       "子模型写代码",
			Role:        RoleImplementer,
			SlotID:      primary.SlotID,
			Agent:       primary.Agent,
			Model:       primary.Model,
			Effort:      primary.Effort,
			FastService: primary.FastService,
			DocPath:     DocRelPath(runID, (Run{Round: 1}).doc(DocImpl)),
			Status:      StepStatusPending,
		},
		{
			Key:         StepReview,
			Title:       "主模型检查结果",
			Role:        RoleReviewer,
			SlotID:      reviewer.SlotID,
			Agent:       reviewer.Agent,
			Model:       reviewer.Model,
			Effort:      reviewer.Effort,
			FastService: reviewer.FastService,
			ReadOnly:    true,
			DocPath:     DocRelPath(runID, (Run{Round: 1}).doc(DocReview)),
			Status:      StepStatusPending,
		},
		{
			Key:         StepResponse,
			Title:       "子模型回复审核意见",
			Role:        RoleImplementer,
			SlotID:      primary.SlotID,
			Agent:       primary.Agent,
			Model:       primary.Model,
			Effort:      primary.Effort,
			FastService: primary.FastService,
			DocPath:     DocRelPath(runID, (Run{Round: 1}).doc(DocResponse)),
			Status:      StepStatusPending,
		},
		{
			Key:     StepDecisions,
			Title:   "分歧裁决",
			Role:    "author",
			DocPath: DocRelPath(runID, (Run{Round: 1}).doc(DocDecisions)),
			Status:  StepStatusPending,
		},
		{
			Key:         StepFixTest,
			Title:       "最终修改与测试",
			Role:        RoleImplementer,
			SlotID:      primary.SlotID,
			Agent:       primary.Agent,
			Model:       primary.Model,
			Effort:      primary.Effort,
			FastService: primary.FastService,
			DocPath:     DocRelPath(runID, (Run{Round: 1}).doc(DocReport)),
			Status:      StepStatusPending,
		},
	}

	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return RunDetail{}, err
	}
	run := Run{
		ID: runID, Round: 1,
		RootID:       rootID,
		Mode:         ModeQuick,
		Title:        title,
		TaskPrompt:   taskPrompt,
		TemplateID:   tplID,
		TemplateName: tplName,
		Snapshot:     snapshot,
		Status:       RunStatusRunning,
		CurrentStep:  StepImpl,
		Steps:        steps,
	}
	var created Run
	if in.requirement != nil {
		root, rootErr := s.runner.RootPath(rootID)
		if rootErr != nil {
			return RunDetail{}, rootErr
		}
		if _, err = WriteRunDoc(root, run.ID, taskFile, implementationInstructions(run)); err != nil {
			return RunDetail{}, err
		}
		created, err = store.createWithHandoff(ctx, run, nil, in.requirement)
		if err != nil {
			return RunDetail{}, errors.Join(err, RemoveRunDir(root, run.ID))
		}
	} else if meeting == nil {
		created, err = store.CreateRun(ctx, run)
	} else {
		created, err = store.createMeetingQuickRun(ctx, run, *meeting)
	}
	if err != nil {
		return RunDetail{}, err
	}
	s.notifyRunUpdated(ctx, store, rootID, created)
	return RunDetail{Run: created, ReviewItems: []ReviewItem{}, Docs: []string{}}, nil
}

func extractQuickMembers(members []MemberSlot) (primary, reviewer MemberSlot) {
	for _, m := range members {
		switch m.Role {
		case RoleImplementer:
			primary = m
		case RoleReviewer:
			reviewer = m
		}
	}
	return primary, reviewer
}
