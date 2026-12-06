package collab

import (
	"context"
	"errors"
	"time"
)

func (s *Service) handoffRequirement(ctx context.Context, store *Store, root string, run *Run, action RequirementAction) (RunDetail, error) {
	step := run.Steps[0]
	body, err := readRequirementDoc(root, run.ID, step.Requirement.Version)
	if err != nil {
		return RunDetail{}, err
	}
	if body != *action.Document {
		return RunDetail{}, errors.New("需求文档已被修改，请重新打开后确认")
	}
	tpl := run.Snapshot
	if action.TargetMode != "" && action.TargetMode != tpl.Mode {
		var other Template
		if action.TemplateID == "" {
			other, err = normalizeAndValidateTemplate(Template{Mode: action.TargetMode, Name: "本次协作", Members: action.AlternateMembers}, time.Now().UTC())
			if err != nil {
				return RunDetail{}, err
			}
			other.ID = ""
		} else {
			if s.templates == nil {
				return RunDetail{}, errors.New("模板不可用")
			}
			var found bool
			other, found, err = s.templates.Get(action.TemplateID)
			if err != nil {
				return RunDetail{}, err
			}
			if !found || other.Mode != action.TargetMode {
				return RunDetail{}, errors.New("所选模板与目标模式不符")
			}
		}
		tpl = SnapshotTemplate(other)
	}
	input := StartQuickRunInput{
		requirement: run, RootID: run.RootID, Title: run.Title,
		TaskPrompt: requirementHandoffNotice + "## 已确认需求\n\n" + body + "\n\n需求确认文档来源：`" + step.DocPath + "`",
		TemplateID: tpl.TemplateID, TemplateName: tpl.TemplateName, Members: tpl.Members, SkillPaths: tpl.SkillPaths,
	}
	var detail RunDetail
	switch tpl.Mode {
	case ModeQuick:
		detail, err = s.StartQuickRun(ctx, input)
	case ModeGroup:
		detail, err = s.StartMeeting(ctx, StartMeetingInput{StartQuickRunInput: input, FinalAuthorSlotID: tpl.FinalAuthorSlotID, MaxRounds: tpl.MaxRounds, TopicMode: tpl.TopicMode})
	default:
		return RunDetail{}, errors.New("未知交接目标")
	}
	if err != nil {
		return RunDetail{}, err
	}
	s.notifyRunUpdated(ctx, store, run.RootID, *run)
	return detail, nil
}
