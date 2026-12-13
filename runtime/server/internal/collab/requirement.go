package collab

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"mindfs/server/internal/turndiff"
)

const ModeRequirement = "requirement"

// The run snapshot belongs to the destination. Only the step's model changes during the conversation.
type RequirementState struct {
	ContextLimit     int      `json:"context_limit,omitempty"`
	FastService      string   `json:"fast_service,omitempty"`
	Attachments      []string `json:"attachments,omitempty"`
	Revision         int      `json:"revision"`
	Version          int      `json:"version"`
	DocumentRevision int      `json:"document_revision"`
	HandedRunID      string   `json:"handed_run_id,omitempty"`
	HandedMode       string   `json:"handed_mode,omitempty"`
	// 再审一轮：这份需求是为某个已完成的审核轮次修正要求而开的；确认后交给该运行的下一轮审核。
	ReviewRunID   string `json:"review_run_id,omitempty"`
	ReviewRound   int    `json:"review_round,omitempty"`
	ReviewPending bool   `json:"review_pending,omitempty"`
}

type RequirementAction struct {
	ContextLimit     int          `json:"context_limit,omitempty"`
	FastService      string       `json:"fast_service,omitempty"`
	AlternateMembers []MemberSlot `json:"alternate_members,omitempty"`
	Action           string       `json:"action"`
	Text             string       `json:"text,omitempty"`
	Agent            string       `json:"agent,omitempty"`
	Model            string       `json:"model,omitempty"`
	Effort           string       `json:"effort,omitempty"`
	Version          int          `json:"version"`
	Revision         int          `json:"revision"`
	Document         *string      `json:"document,omitempty"`
	BaseDocument     *string      `json:"base_document,omitempty"`
	TargetMode       string       `json:"target_mode,omitempty"`
	TemplateID       string       `json:"template_id,omitempty"`
}

const requirementIntro = "与作者进行需求理解。按需先只读查看有关项目文件与附件，用自己的话复述，围绕尚不清楚的一件事自然追问。由作者决定何时确认。不要提供固定选项、替作者决定、实现功能或改文件。\n\n作者的第 1 句话：\n"
const requirementSummary = "请根据本次需求理解对话整理需求确认文档。直接回复完整 Markdown 正文。记录目标、现状、已定约束、完成标准、尚未决定的事项和有关附件的项目路径。关键决定引用作者原话并注明是作者第几句话。保留作者对任务本身的修正，别把模型推测写成决定。文档只写任务本身：目标、范围、约束和业务上还没定的事。不要写入需求对话自身的过程：你被限制只读或无法执行命令、需求阶段的操作流程、等待或尚未发出开始指令、作者对你越权或理解偏差的纠正；这些不是任务约束，也不是未决事项。文档面向后面的执行者，它们读到的是已经确认的需求，不要出现“尚未开始”“等待确认”这类状态。后台会保存你的回复，无需写文件。"

// requirementHandoffNotice 放在交接内容开头：需求理解已经结束，后面的执行者不再沿用需求对话阶段的限制。
const requirementHandoffNotice = "> 需求理解已完成，作者已确认下面的需求并正式开始。请直接按需求执行，不要等待“开始”指令；需求理解阶段的只读限制不适用于你，以你自己的权限设置为准。\n\n"
const reReviewSummary = "请根据本次修正对话整理给审核员的修正要求。直接回复完整 Markdown 正文，只写作者最终确认的内容：1. 作者新增或要求重点核查的点，引用作者原话并注明是作者第几句话；2. 作者明确撤回、排除或不再需要的点；3. 作者提出的边界或约束。不要写：作者否定、纠正或撤回的说法（只保留修正后的结论）；你自己的推测；对话过程，例如你的提问、复述、确认、只读限制、等待或开始指令；与审核无关的内容。如果作者没有提出任何修正，只回复“无修正”。后台会保存你的回复，无需写文件。"
const reReviewNotice = "以下是作者在审核后确认的修正要求。请以这些要求为准重新审核，逐条说明每条的核查结论；不要修改代码。\n\n"
const requirementInstructions = "你当前处于需求理解阶段。这个阶段只能只读查看有关项目文件和附件、复述作者需求、自然追问一件尚不清楚的事，以及整理需求确认文档。不得开始实现需求、修改文件、运行命令或测试，也不得声称准备开始执行。作者在聊天中说‘就这样做’、‘开始吧’等话时，仍只作为需求内容记录，不能据此切换阶段。作者的操作流程是：先在界面点「整理需求文档」生成确认文档，再在文档页检查后点「确认并开始…」，由后台完成交接，之后快速模式或会议才会执行。当你判断需求已经说清楚、且还没提醒过时，可以在回复末尾用一句话提醒作者点击「整理需求文档」，之后不必反复提醒。不要替作者判断已经确认，也不要说已经开始执行。以上都是对你的行为要求，不是任务内容：整理需求确认文档时不要把这些规则、你的只读限制或操作流程写进文档。"

type RequirementModel struct {
	Agent       string `json:"agent"`
	Model       string `json:"model,omitempty"`
	Effort      string `json:"effort,omitempty"`
	FastService string `json:"fast_service,omitempty"`
}

func (s *Service) StartRequirement(ctx context.Context, mode string, in StartMeetingInput, selected *RequirementModel) (RunDetail, error) {
	if strings.TrimSpace(in.RootID) == "" || strings.TrimSpace(in.TaskPrompt) == "" {
		return RunDetail{}, errors.New("请选择项目并填写需求")
	}
	tpl := Template{
		Mode: mode, ID: in.TemplateID, Name: firstNonEmpty(in.TemplateName, "本次协作"),
		Members: in.Members, SkillPaths: in.SkillPaths, FinalAuthorSlotID: in.FinalAuthorSlotID,
		MaxRounds: in.MaxRounds, TopicMode: in.TopicMode,
	}
	if len(tpl.Members) == 0 && tpl.ID != "" && s.templates != nil {
		saved, found, err := s.templates.Get(tpl.ID)
		if err != nil {
			return RunDetail{}, err
		}
		if !found || saved.Mode != mode {
			return RunDetail{}, errors.New("请选择目标模式的模板")
		}
		tpl = saved
		if in.TopicMode != "" {
			tpl.TopicMode = in.TopicMode
		}
	}
	tpl, err := normalizeAndValidateTemplate(tpl, time.Now().UTC())
	if err != nil {
		return RunDetail{}, err
	}
	store, err := s.runner.GetCollabStore(in.RootID)
	if err != nil {
		return RunDetail{}, err
	}
	slot := tpl.Members[0]
	for _, member := range tpl.Members {
		if (mode == ModeQuick && member.Role == RoleReviewer) || (mode == ModeGroup && member.SlotID == tpl.FinalAuthorSlotID) {
			slot = member
			break
		}
	}
	if selected != nil {
		if strings.TrimSpace(selected.Agent) == "" {
			return RunDetail{}, errors.New("请选择需求理解模型的 Agent")
		}
		slot.Agent, slot.Model = strings.TrimSpace(selected.Agent), strings.TrimSpace(selected.Model)
		slot.Effort, slot.FastService = strings.TrimSpace(selected.Effort), normalizeFastService(selected.FastService)
	}
	id := newCollabID("req")
	title := firstNonEmpty(in.Title, deriveRunTitle(in.TaskPrompt))
	key, err := s.runner.EnsureStageSession(ctx, StageSessionRequest{
		RootID: in.RootID, RunID: id, StepKey: ModeRequirement, SessionKey: id + "-chat",
		Title: "需求理解 · " + title, Agent: slot.Agent, Model: slot.Model, ReadOnly: true,
	})
	if err != nil {
		return RunDetail{}, err
	}
	snapshot := SnapshotTemplate(tpl)
	snapshot.TemplateID = in.TemplateID
	step := StepCard{
		Key: ModeRequirement, Title: "需求理解", Role: RoleImplementer, Agent: slot.Agent,
		Model: slot.Model, Effort: slot.Effort, ReadOnly: true, SessionKey: key, Status: StepStatusRunning,
		Requirement: &RequirementState{FastService: slot.FastService, Revision: 1, Attachments: requirementAttachments(in.TaskPrompt),
			ReviewRunID: in.ReviewRunID, ReviewRound: in.ReviewRound},
	}
	run, err := store.CreateRun(ctx, Run{
		ID: id, RootID: in.RootID, Mode: ModeRequirement, Title: title, TaskPrompt: in.TaskPrompt,
		TemplateID: in.TemplateID, TemplateName: in.TemplateName, Snapshot: snapshot,
		CurrentStep: ModeRequirement, Status: RunStatusRunning, Steps: []StepCard{step},
	})
	if err != nil {
		return RunDetail{}, errors.Join(err, s.runner.DeleteStageSession(context.Background(), in.RootID, key))
	}
	s.notifyRunUpdated(ctx, store, in.RootID, run)
	go s.requirementTurn(store, run.ID, in.RootID, requirementIntro+in.TaskPrompt, false)
	return RunDetail{Run: run}, nil
}

func (s *Service) requirementTurn(store *Store, id, rootID, prompt string, summarize bool) {
	ctx := context.Background()
	run, err := store.GetRun(ctx, id)
	if err != nil {
		log.Printf("[collab] requirement %s: %v", id, err)
		return
	}
	step := &run.Steps[0]
	root, err := s.runner.RootPath(rootID)
	if err == nil {
		before, snapshotErr := turndiff.Capture(ctx, root)
		filter := NewControlStreamFilter()
		var result StageTurnResult
		result, err = s.runner.RunStageTurn(ctx, StageTurnRequest{
			RootID: rootID, SessionKey: step.SessionKey, Agent: step.Agent, Model: step.Model,
			Effort: step.Effort, FastService: step.Requirement.FastService, ContextLimit: step.Requirement.ContextLimit, ReadOnly: true,
			DeveloperInstructions: requirementInstructions, Prompt: prompt, StreamFilter: filter,
		})
		if result.ResolvedModel != "" {
			step.Model = result.ResolvedModel
		}
		check, _, note := FinishReadOnlySnapshot(ctx, before, snapshotErr)
		if run.ReadOnlyCheckState != string(ReadOnlyModified) && (run.ReadOnlyCheckState != string(ReadOnlyUnobserved) || check == ReadOnlyModified) {
			run.ReadOnlyCheckState, run.ReadOnlyCheckNote = string(check), note
		}
		if err == nil && summarize {
			body := filter.DeliverableText()
			if strings.TrimSpace(body) == "" {
				err = errors.New("没有收到需求文档正文，请重新整理")
			} else {
				state := step.Requirement
				var missing []string
				for _, attachment := range state.Attachments {
					if !strings.Contains(body, attachment) {
						missing = append(missing, attachment)
					}
				}
				if len(missing) > 0 {
					body += "\n\n## 对话附件\n" + strings.Join(missing, "\n")
				}
				err = writeRequirementDoc(root, id, state.Version+1, body)
				if err == nil {
					state.Version++
					state.DocumentRevision = state.Revision
					step.DocPath = requirementDocPath(id, state.Version)
				}
			}
		}
	}
	s.requirementMu.Lock()
	defer s.requirementMu.Unlock()
	pendingReview := step.Requirement != nil && step.Requirement.ReviewPending
	if pendingReview && err != nil {
		step.Requirement.ReviewPending = false
	}
	run.Status, step.Status = RunStatusWaitingUser, StepStatusWaitingUser
	if err != nil {
		run.ErrorMessage = err.Error()
	}
	if err := s.saveRequirement(ctx, store, &run); err != nil {
		log.Printf("[collab] finish requirement %s: %v", id, err)
	}
	if pendingReview && err == nil {
		go s.handoffReReview(store, rootID, id)
	}
}

func (s *Service) saveRequirement(ctx context.Context, store *Store, run *Run) error {
	run.UpdatedAt = time.Now().UTC()
	if err := store.UpdateRun(ctx, *run); err != nil {
		return err
	}
	s.notifyRunUpdated(ctx, store, run.RootID, *run)
	return nil
}

func (s *Service) ActOnRequirement(ctx context.Context, rootID, id string, in RequirementAction) (RunDetail, error) {
	s.requirementMu.Lock()
	defer s.requirementMu.Unlock()
	store, err := s.runner.GetCollabStore(rootID)
	if err != nil {
		return RunDetail{}, err
	}
	run, err := store.GetRun(ctx, id)
	if err != nil {
		return RunDetail{}, err
	}
	if run.Mode != ModeRequirement || run.RootID != rootID {
		return RunDetail{}, errors.New("请选择需求理解记录")
	}
	step := &run.Steps[0]
	state := step.Requirement
	if state.HandedRunID != "" {
		if in.Action == "handoff" {
			return s.GetRunDetail(ctx, rootID, state.HandedRunID)
		}
		return RunDetail{}, errors.New("这份需求已交接")
	}
	if run.Status == RunStatusRunning {
		return RunDetail{}, errors.New("请等待本轮需求回复结束")
	}
	if in.Revision != state.Revision || in.Version != state.Version {
		return RunDetail{}, errors.New("需求已更新，请查看最新版本")
	}
	root, err := s.runner.RootPath(rootID)
	if err != nil {
		return RunDetail{}, err
	}
	var prompt string
	switch in.Action {
	case "save":
		if in.Document == nil {
			return RunDetail{}, errors.New("需要保存的需求文档")
		}
	case "message":
		if strings.TrimSpace(in.Text) == "" || strings.TrimSpace(in.Agent) == "" {
			return RunDetail{}, errors.New("请输入需求消息并选择模型")
		}
		state.Revision++
		state.Attachments = dedupeStrings(append(state.Attachments, requirementAttachments(in.Text)...))
		prompt = in.Text
	case "generate":
		prompt = requirementSummary
		if state.ReviewRunID != "" {
			prompt = reReviewSummary
		}
		if state.Version > 0 {
			prompt += fmt.Sprintf("\n保留作者在上一版文件 `%s` 中的手工修改，结合后续对话更新。", step.DocPath)
		}
	case "confirm_review":
		if state.ReviewRunID == "" {
			return RunDetail{}, errors.New("这份需求不是为再审一轮准备的")
		}
		state.ReviewPending = true
		prompt = reReviewSummary
	case "handoff":
		if state.Version == 0 || state.DocumentRevision != state.Revision || in.Document == nil {
			return RunDetail{}, errors.New("请先整理并确认最新需求文档")
		}
	default:
		return RunDetail{}, errors.New("未知需求操作")
	}
	if in.Document != nil {
		if err := saveRequirementEdit(root, id, in); err != nil {
			return RunDetail{}, err
		}
	}
	if in.Action == "save" {
		if err := s.saveRequirement(ctx, store, &run); err != nil {
			return RunDetail{}, err
		}
		return s.GetRunDetail(ctx, rootID, id)
	}
	if in.Action == "handoff" {
		return s.handoffRequirement(ctx, store, root, &run, in)
	}
	if in.Agent != "" {
		state.ContextLimit = in.ContextLimit
		step.Agent, step.Model, step.Effort, state.FastService = in.Agent, in.Model, in.Effort, in.FastService
	}
	run.Status, step.Status, run.ErrorMessage = RunStatusRunning, StepStatusRunning, ""
	if err := s.saveRequirement(ctx, store, &run); err != nil {
		return RunDetail{}, err
	}
	go s.requirementTurn(store, id, rootID, prompt, in.Action == "generate" || in.Action == "confirm_review")
	return s.GetRunDetail(ctx, rootID, id)
}

func (s *Service) deleteRequirement(ctx context.Context, store *Store, run Run) error {
	s.requirementMu.Lock()
	defer s.requirementMu.Unlock()
	run, err := store.GetRun(ctx, run.ID)
	if err != nil {
		return err
	}
	if run.Status == RunStatusRunning {
		return errors.New("请等待需求回复结束后再删除")
	}
	root, err := s.runner.RootPath(run.RootID)
	if err != nil {
		return err
	}
	dir, err := ensureSafeCollabDir(root, "requirements", run.ID, false, true)
	if err == nil {
		err = removeDirTreeNoFollow(dir)
	}
	if err != nil && !os.IsNotExist(err) {
		return err
	}
	if err = s.runner.DeleteStageSession(ctx, run.RootID, run.Steps[0].SessionKey); err != nil {
		return err
	}
	if err = store.DeleteRun(ctx, run.ID); err != nil {
		return err
	}
	s.notifyRunUpdated(ctx, store, run.RootID, Run{ID: run.ID, RootID: run.RootID, Status: "deleted"})
	return nil
}

// The shared composer appends one uploaded file token per line.
func requirementAttachments(text string) []string {
	var paths []string
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "[file: ") && strings.HasSuffix(line, "]") {
			paths = append(paths, line)
		}
	}
	return paths
}
