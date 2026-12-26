import { countSelectedSkills } from "./collabSkillGrouping";
import { MeetingMemberSettings } from "./MeetingMemberSettings";
import { CollabRoleTitle } from "./CollabRoleTitle";
import { collabPermissionLabel, normalizeSlotAfterAgentChange } from "./collabModelDisplay";
import { AgentSelector } from "../AgentSelector";
import { CollabSkillPicker } from "./CollabSkillPicker";
import { CompactUploadProgress } from "../CompactUploadProgress";
import type { useCollabAttachments } from "./useCollabAttachments";
import type { useCollabDraft } from "./useCollabDraft";
import type { CollabShellProps } from "./collabShellTypes";

type Deps = {
  attachmentsApi: ReturnType<typeof useCollabAttachments>;
  draftApi: ReturnType<typeof useCollabDraft>;
  props: Pick<CollabShellProps, "agents" | "remotePhone" | "rootId">;
};

export function CollabSetup({ attachmentsApi, draftApi, props }: Deps) {
  const {
    appendPendingAttachments,
    attachmentInputRef,
    handleTaskDragLeave,
    handleTaskDragOver,
    handleTaskDrop,
    handleTaskPaste,
    isDragOverTask,
    pendingAttachments,
    removePendingAttachment,
    setTaskPrompt,
    startingRun,
    taskPrompt,
    uploadAbortRef,
    uploadProgress,
  } = attachmentsApi;
  const {
    anySlotUnavailable,
    appliedTemplate,
    appliedTemplateId,
    applyTemplateToDraft,
    canStartRun,
    draftMembers,
    draftMode,
    draftSkills,
    handleChangeDraftAgent,
    handleSaveTemplateAction,
    handleStartRun,
    handleUpdateDraftSlot,
    isTemplateModified,
    meetingAuthor,
    phoneMeetingDraft,
    readyMode,
    requirementSlot,
    requirementUnavailable,
    retryTemplates,
    saveAsName,
    saveAsOpen,
    selectRequirementModel,
    setDraftMembers,
    setDraftSkills,
    setMeetingAuthor,
    setSaveAsName,
    setSaveAsOpen,
    setSkillsExpanded,
    setUnderstand,
    skills,
    skillsExpanded,
    slotChecks,
    switchDraftMode,
    templateError,
    templates,
    understand,
  } = draftApi;
  const { agents, remotePhone, rootId } = props;
  const startButton = (
    <button type="button" className="collab-btn-primary collab-start-btn" disabled={!canStartRun} onClick={() => void handleStartRun()}>
      {startingRun
        ? uploadProgress
          ? "正在上传附件..."
          : "正在启动..."
        : understand[draftMode]
          ? "开始需求理解"
          : draftMode === "group"
            ? "开始会议"
            : "开始一写一审"}
    </button>
  );
  const selectedSkillCount = countSelectedSkills(draftSkills, skills);
  const modeSummary =
    draftMode === "group"
      ? "多位模型独立研判与交叉讨论，由主笔汇总共识方案"
      : "主模型统筹拆解与只读验收，子模型专注落地编码";
  const saveAsEditor = (
    <div className="collab-save-as-form">
      <input
        type="text"
        className="collab-inline-input"
        value={saveAsName}
        onChange={(e) => setSaveAsName(e.target.value)}
        placeholder="新模板名称"
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter") void handleSaveTemplateAction(false);
          if (e.key === "Escape") setSaveAsOpen(false);
        }}
      />
      <button
        type="button"
        className="collab-btn-primary collab-btn-compact"
        onClick={() => void handleSaveTemplateAction(false)}
      >
        保存
      </button>
      <button
        type="button"
        className="collab-ghost-btn collab-btn-compact"
        onClick={() => setSaveAsOpen(false)}
        aria-label="取消保存新模板"
      >
        取消
      </button>
    </div>
  );

  return (
    <div className="collab-cards-scroll collab-cards-scroll--setup">
      <div className="collab-setup-wrap" data-phone-meeting={phoneMeetingDraft || undefined}>
        <div className="collab-setup-topbar">
          <div className="meeting-mode-switch" aria-label="协作模式">
            <button
              type="button"
              className="collab-btn-secondary"
              aria-pressed={draftMode === "quick"}
              onClick={() => switchDraftMode("quick")}
            >
              快速模式
            </button>
            <button
              type="button"
              className="collab-btn-secondary"
              aria-pressed={draftMode === "group"}
              onClick={() => switchDraftMode("group")}
            >
              开大会
            </button>
          </div>
          <span className="collab-mode-summary">{modeSummary}</span>
        </div>

        {templateError ? (
          <div className="collab-setup-state collab-setup-state--error" role="alert">
            <span>读取全局模板失败，{templateError}</span>
            <button className="collab-btn-secondary" type="button" onClick={retryTemplates}>
              重新读取模板
            </button>
          </div>
        ) : readyMode !== draftMode ? (
          <div role="status" className="collab-setup-state meeting-muted">
            正在读取全局模板…
          </div>
        ) : (
          <div className="collab-setup-grid">
            {/* Primary Workspace Column: Task / Topic Composer */}
            <div className="collab-setup-main">
              {phoneMeetingDraft && (
                <label className="meeting-topic-label" htmlFor="collab-draft-topic">
                  会议议题
                </label>
              )}
              <div
                className={`collab-task-box ${isDragOverTask ? "drag-over" : ""}`}
                onDragOver={handleTaskDragOver}
                onDragLeave={handleTaskDragLeave}
                onDrop={handleTaskDrop}
              >
                {!phoneMeetingDraft && (
                  <div className="collab-task-head">
                    <label className="collab-task-label" htmlFor="collab-draft-topic">
                      {draftMode === "group" ? "会议议题" : "任务描述"}
                    </label>
                    <span className="collab-task-meta">
                      {understand[draftMode] ? "先对齐需求文档，确认后再执行" : "阶段间自动以文档交接"}
                    </span>
                  </div>
                )}
                <textarea
                  id="collab-draft-topic"
                  enterKeyHint={remotePhone ? "enter" : undefined}
                  className="collab-task-textarea"
                  value={taskPrompt}
                  readOnly={startingRun}
                  aria-busy={startingRun}
                  onChange={(e) => {
                    if (!startingRun) {
                      setTaskPrompt(e.target.value);
                    }
                  }}
                  onPaste={handleTaskPaste}
                  placeholder={
                    phoneMeetingDraft
                      ? "这次想讨论什么？"
                      : draftMode === "group"
                        ? "输入要讨论的技术方案、架构权衡或疑难问题，可粘贴截图或拖入相关文档…"
                        : remotePhone
                          ? "输入任务，可附加文件或图片"
                          : "描述具体的开发、修复或重构任务，可直接粘贴截图或拖入参考文件…"
                  }
                  onKeyDown={(e) => {
                    if (!remotePhone && (e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      void handleStartRun();
                    }
                  }}
                />
                {pendingAttachments.length > 0 || uploadProgress ? (
                  <div className="collab-attach-preview">
                    {pendingAttachments.some((attachment) => attachment.isImage && attachment.previewUrl) ? (
                      <div className="collab-attach-images">
                        {pendingAttachments
                          .filter((attachment) => attachment.isImage && attachment.previewUrl)
                          .map((attachment) => (
                            <div key={attachment.id} className="collab-attach-img-card">
                              <img src={attachment.previewUrl} alt={attachment.file.name} title={attachment.file.name} />
                              <button
                                type="button"
                                className="collab-attach-img-remove"
                                onClick={() => removePendingAttachment(attachment.id)}
                                disabled={startingRun}
                                aria-label={`移除附件 ${attachment.file.name}`}
                                title={`移除 ${attachment.file.name}`}
                              >
                                <span className="collab-attach-img-remove-glyph" aria-hidden="true">
                                  ×
                                </span>
                              </button>
                            </div>
                          ))}
                      </div>
                    ) : null}
                    {pendingAttachments.some((attachment) => !attachment.isImage) || uploadProgress ? (
                      <div className="collab-attach-files">
                        {pendingAttachments
                          .filter((attachment) => !attachment.isImage)
                          .map((attachment) => (
                            <span key={attachment.id} className="collab-attach-file-chip">
                              <span className="collab-attach-file-name" title={attachment.file.name}>
                                {attachment.file.name}
                              </span>
                              <button
                                type="button"
                                className="collab-attach-file-remove"
                                onClick={() => removePendingAttachment(attachment.id)}
                                disabled={startingRun}
                                aria-label={`移除附件 ${attachment.file.name}`}
                                title={`移除 ${attachment.file.name}`}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        <CompactUploadProgress
                          progress={uploadProgress}
                          label="正在上传附件"
                          statusLabel="上传中"
                          cancelLabel="取消上传"
                          onCancel={() => uploadAbortRef.current?.abort()}
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {understand[draftMode] && requirementSlot && (
                  <div className="collab-requirement-model" role="group" aria-label="需求理解模型">
                    <span className="collab-requirement-label">需求理解模型</span>
                    <div className="collab-requirement-selector">
                      <AgentSelector
                        agents={agents}
                        agent={requirementSlot.agent}
                        model={requirementSlot.model}
                        effort={requirementSlot.effort}
                        fastService={requirementSlot.fast_service}
                        showLabel
                        showChevron
                        viewportMenu
                        allowDefaultModel
                        defaultExpandOptions
                        warnUnavailable={!!requirementUnavailable}
                        onAgentChange={(agent, model) =>
                          selectRequirementModel(normalizeSlotAfterAgentChange(requirementSlot, agent, model, agents))
                        }
                        onEffortChange={(effort) => selectRequirementModel({ ...requirementSlot, effort })}
                        onFastServiceChange={(fast_service) => selectRequirementModel({ ...requirementSlot, fast_service })}
                      />
                    </div>
                  </div>
                )}
                <div className="collab-task-toolbar">
                  <div className="collab-task-toolbar-left">
                    <button
                      type="button"
                      className={`collab-attach-btn ${pendingAttachments.length > 0 ? "has-files" : ""}`}
                      onClick={() => attachmentInputRef.current?.click()}
                      disabled={!rootId || startingRun}
                      aria-label="添加附件或图片"
                      title="添加附件或图片（支持粘贴截图与拖拽）"
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                      </svg>
                      <span>{pendingAttachments.length > 0 ? `附件/图片 (${pendingAttachments.length})` : "附件/图片"}</span>
                    </button>
                    <input
                      ref={attachmentInputRef}
                      type="file"
                      multiple
                      style={{ display: "none" }}
                      onChange={(event) => {
                        const selectedFiles = Array.from(event.target.files || []);
                        if (selectedFiles.length > 0) {
                          appendPendingAttachments(selectedFiles);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                    {(!phoneMeetingDraft || !rootId || anySlotUnavailable) && (
                      <span className={`collab-task-hint ${!rootId || anySlotUnavailable ? "is-warn" : ""}`}>
                        {!rootId
                          ? "请先在上方选择项目"
                          : anySlotUnavailable
                            ? requirementUnavailable || "请先为标红槽位选择当前可用的模型"
                            : "支持拖拽文件或粘贴截图"}
                      </span>
                    )}
                  </div>
                  {!phoneMeetingDraft && (
                    <div className="collab-task-toolbar-right">
                      {!remotePhone && <span className="collab-kbd-hint">⌘/Ctrl + Enter</span>}
                      {startButton}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Configuration Rail: Template, Members, Workflow & Skills */}
            <aside className="collab-setup-config" aria-label="协作配置">
              {/* Template Section */}
              <div className="collab-config-section">
                <div className="collab-config-section-head">
                  <span className="collab-config-title">协作模板</span>
                  {!appliedTemplate && !saveAsOpen ? (
                    <button
                      type="button"
                      className="collab-quiet-action"
                      onClick={() => setSaveAsOpen(true)}
                    >
                      保存为新模板
                    </button>
                  ) : null}
                </div>
                <div className="collab-template-row">
                  <div className="collab-select-wrap">
                    <select
                      className="collab-template-select"
                      aria-label="选择协作模板"
                      value={appliedTemplateId}
                      onChange={(e) => {
                        const found = templates.find((t) => t.id === e.target.value);
                        applyTemplateToDraft(found, agents);
                      }}
                    >
                      <option value="">当前临时组合（未保存模板）</option>
                      {templates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.is_default ? `[默认] ${tpl.name}` : tpl.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {!appliedTemplate && saveAsOpen ? saveAsEditor : null}
                {appliedTemplate && isTemplateModified ? (
                  <div className="collab-template-dirty">
                    <span className="collab-template-dirty-text">
                      已相对模板「{appliedTemplate.name}」临时修改（仅对本次生效）
                    </span>
                    <div className="collab-template-dirty-actions">
                      <button
                        type="button"
                        className="collab-btn-secondary collab-btn-compact"
                        onClick={() => void handleSaveTemplateAction(true)}
                      >
                        覆盖原模板
                      </button>
                      <button
                        type="button"
                        className="collab-ghost-btn collab-btn-compact"
                        onClick={() => applyTemplateToDraft(appliedTemplate, agents)}
                      >
                        还原
                      </button>
                      {!saveAsOpen ? (
                        <button
                          type="button"
                          className="collab-btn-secondary collab-btn-compact"
                          onClick={() => setSaveAsOpen(true)}
                        >
                          保存为新模板
                        </button>
                      ) : null}
                    </div>
                    {saveAsOpen ? saveAsEditor : null}
                  </div>
                ) : null}
              </div>

              {/* Member Slots Reusing Native AgentSelector */}
              <div className="collab-config-section">
                <div className="collab-config-section-head">
                  <span className="collab-config-title">
                    {draftMode === "group" ? "参会成员" : "协作阵容"}
                  </span>
                </div>
                {draftMode === "group" ? (
                  <MeetingMemberSettings
                    agents={agents}
                    members={draftMembers}
                    author={meetingAuthor}
                    compact={remotePhone}
                    key={appliedTemplateId}
                    onMembers={setDraftMembers}
                    onAuthor={setMeetingAuthor}
                    unavailable={Object.fromEntries(slotChecks.map(({ slot, reason }) => [slot.slot_id, reason]))}
                  />
                ) : (
                  <div className="collab-slot-row">
                    {(["reviewer", "primary"] as const).map((role) => {
                      const check = slotChecks.find((c) => c.slot.role === role);
                      const slot = check?.slot;
                      if (!slot) return null;
                      return (
                        <div key={role} className={`collab-slot-card ${!check.available ? "invalid" : ""}`}>
                          <div className="collab-slot-heading">
                            <CollabRoleTitle role={role} />
                            <span className="collab-permission-tag">{collabPermissionLabel(slot)}</span>
                          </div>
                          <div className="collab-slot-selector">
                            <AgentSelector
                              agent={slot.agent}
                              model={slot.model || ""}
                              mode={slot.permission_mode || ""}
                              effort={slot.effort || ""}
                              fastService={slot.fast_service || ""}
                              agents={agents}
                              menuPlacement="bottom"
                              viewportMenu
                              showLabel
                              showChevron
                              defaultExpandOptions
                              allowDefaultModel
                              allowDefaultMode={role === "primary"}
                              onModeChange={
                                role === "primary"
                                  ? (permission_mode) => handleUpdateDraftSlot(role, { permission_mode })
                                  : undefined
                              }
                              warnUnavailable={!check.available}
                              onAgentChange={(nextAgent, nextModel) => handleChangeDraftAgent(role, nextAgent, nextModel)}
                              onEffortChange={(nextEffort) => handleUpdateDraftSlot(role, { effort: nextEffort || "" })}
                              onFastServiceChange={(nextFast) => handleUpdateDraftSlot(role, { fast_service: nextFast || "" })}
                            />
                          </div>
                          {!check.available && check.reason ? (
                            <div className="collab-slot-error">{check.reason}</div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Workflow Option: Requirement Understanding */}
              <div className="collab-config-section">
                <div className="collab-understand-option">
                  <label className="collab-switch-row">
                    <span className="collab-switch-copy">
                      <span className="collab-switch-title">先做需求理解</span>
                      <span className="collab-switch-desc">先聊清需求，确认文档后再开始</span>
                    </span>
                    <span className="collab-switch-control">
                      <input
                        type="checkbox"
                        checked={understand[draftMode]}
                        onChange={(e) => setUnderstand({ ...understand, [draftMode]: e.target.checked })}
                      />
                      <span className="collab-switch-track" aria-hidden="true" />
                    </span>
                  </label>
                  <details className="collab-understand-details">
                    <summary>了解运作方式</summary>
                    <p>
                      你可以补充附件、修改文档。确认后，
                      {draftMode === "quick"
                        ? "快速模式会读取这份文件来执行任务。"
                        : "会议成员会读取这份文件来讨论议题。"}
                    </p>
                  </details>
                </div>
              </div>

              {/* Optional Skill Picker */}
              {skills.length > 0 ? (
                <div className="collab-config-section">
                  <button
                    type="button"
                    className={`collab-skill-toggle-btn ${skillsExpanded ? "expanded" : ""}`}
                    onClick={() => setSkillsExpanded((v) => !v)}
                  >
                    <span>附加规范 Skill ({selectedSkillCount})</span>
                    <svg
                      className="collab-skill-chevron"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                  {skillsExpanded ? (
                    <div className="collab-d-item collab-setup-skills-panel">
                      <CollabSkillPicker
                        skills={skills}
                        selectedPaths={draftSkills}
                        onChange={setDraftSkills}
                        title="附加规范 Skill（可选）"
                        description="项目 AGENTS.md 已作为统一审核规范引用；可按需勾选与本次任务相关的 Skill（仅写入路径索引，审核时按需读取）："
                        maxHeight={260}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </aside>
          </div>
        )}
        {phoneMeetingDraft && !templateError && readyMode === draftMode && startButton}
      </div>
    </div>
  );
}
