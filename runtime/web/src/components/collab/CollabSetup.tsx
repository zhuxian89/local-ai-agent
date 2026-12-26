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
    <button type="button" className="collab-btn-primary" disabled={!canStartRun} onClick={() => void handleStartRun()}>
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
  return (
    <div className="collab-cards-scroll">
      <div className="collab-setup-wrap" data-phone-meeting={phoneMeetingDraft || undefined}>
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
        {templateError ? (
          <div role="alert">
            读取全局模板失败，{templateError}{" "}
            <button className="collab-btn-secondary" type="button" onClick={retryTemplates}>
              重新读取模板
            </button>
          </div>
        ) : readyMode !== draftMode ? (
          <div role="status" className="meeting-muted">
            正在读取全局模板…
          </div>
        ) : (
          <>
            <div className="collab-understand-option">
              <label>
                <input
                  type="checkbox"
                  checked={understand[draftMode]}
                  onChange={(e) => setUnderstand({ ...understand, [draftMode]: e.target.checked })}
                />
                先做需求理解
              </label>
              <span>先聊清需求，确认文档后再开始。</span>
              <details>
                <summary>这是什么？</summary>
                你可以补充附件、修改文档。确认后，
                {draftMode === "quick" ? "快速模式会读取这份文件来执行任务" : "会议成员会读取这份文件来讨论议题"}。
              </details>
            </div>
            <div
              className="collab-template-row"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12.5, color: "var(--cb-text-sec)", fontWeight: 600 }}>模板</span>
                <select
                  value={appliedTemplateId}
                  onChange={(e) => {
                    const found = templates.find((t) => t.id === e.target.value);
                    applyTemplateToDraft(found, agents);
                  }}
                  style={{
                    padding: "5px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--cb-card-border)",
                    background: "var(--cb-surface)",
                    color: "var(--cb-text)",
                    fontSize: 12.5,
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
              {skills.length > 0 ? (
                <button type="button" className="collab-ghost-btn" onClick={() => setSkillsExpanded((v) => !v)}>
                  附加规范 Skill ({countSelectedSkills(draftSkills, skills)}) {skillsExpanded ? "▴" : "▾"}
                </button>
              ) : null}
            </div>

            {/* Member Slots Reusing Native AgentSelector */}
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
                        <div style={{ fontSize: 11.5, color: "var(--cb-red)" }}>{check.reason}</div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Optional Skill Picker */}
            {skillsExpanded && skills.length > 0 ? (
              <div className="collab-d-item">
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

            {/* Dirty Template Notice / Save Controls */}
            {isTemplateModified || !appliedTemplate ? (
              <div
                style={{
                  padding: "8px 12px",
                  borderRadius: 10,
                  background: "var(--cb-accent-soft)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                  fontSize: 12,
                }}
              >
                <span>
                  {appliedTemplate
                    ? `已相对模板「${appliedTemplate.name}」临时修改（仅对本次生效）`
                    : "可将当前成员配置保存为全局模板"}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  {appliedTemplate ? (
                    <>
                      <button
                        type="button"
                        className="collab-btn-secondary"
                        onClick={() => void handleSaveTemplateAction(true)}
                      >
                        覆盖原模板
                      </button>
                      <button
                        type="button"
                        className="collab-ghost-btn"
                        onClick={() => applyTemplateToDraft(appliedTemplate, agents)}
                      >
                        还原
                      </button>
                    </>
                  ) : null}
                  {saveAsOpen ? (
                    <span style={{ display: "inline-flex", gap: 4 }}>
                      <input
                        type="text"
                        value={saveAsName}
                        onChange={(e) => setSaveAsName(e.target.value)}
                        placeholder="新模板名称"
                        style={{
                          padding: "4px 8px",
                          borderRadius: 7,
                          border: "1px solid var(--cb-card-border)",
                          background: "var(--cb-surface)",
                          fontSize: 12,
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleSaveTemplateAction(false);
                        }}
                      />
                      <button
                        type="button"
                        className="collab-btn-primary"
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        onClick={() => void handleSaveTemplateAction(false)}
                      >
                        保存
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="collab-btn-secondary" onClick={() => setSaveAsOpen(true)}>
                      保存为新模板
                    </button>
                  )}
                </div>
              </div>
            ) : null}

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
                      ? "输入会议议题，可附加文件或图片"
                      : remotePhone
                        ? "输入任务，可附加文件或图片"
                        : "直接输入具体开发或重构任务，支持添加附件/图片或粘贴截图（Cmd/Ctrl + Enter 立即开始一写一审）..."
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
                  <span>需求理解模型</span>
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
                    <span className="collab-task-hint">
                      {!rootId
                        ? "请先在上方选择项目"
                        : anySlotUnavailable
                          ? requirementUnavailable || "请先为标红槽位选择当前可用的模型"
                          : "支持附件、图片与截图粘贴 · 阶段间以 .mindfs/runs/ 文档交接"}
                    </span>
                  )}
                </div>
                {!phoneMeetingDraft && startButton}
              </div>
            </div>
            {phoneMeetingDraft && startButton}
          </>
        )}
      </div>
    </div>
  );
}
