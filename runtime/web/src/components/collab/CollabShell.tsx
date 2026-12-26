import { RequirementPane } from "./RequirementPane";
import { MeetingPane } from "./MeetingPane";
import React from "react";
import { ConfirmDialog } from "../ConfirmDialog";
import { FileViewer } from "../FileViewer";
import { CollabTemplateModal } from "./CollabTemplateModal";
import { CollabRunModelsModal } from "./CollabRunModelsModal";
import { QuickDecisions, type QuickDecisionDraft } from "./QuickDecisions";

import type { CollabShellProps } from "./collabShellTypes";
import { useCollabLayout } from "./useCollabLayout";
import { useCollabAttachments } from "./useCollabAttachments";
import { useCollabRuns } from "./useCollabRuns";
import { useCollabDraft } from "./useCollabDraft";
import { useCollabConversation } from "./useCollabConversation";
import { useCollabDecisions } from "./useCollabDecisions";
import { useCollabActions } from "./useCollabActions";
import { CollabConversationPane } from "./CollabConversationPane";
import { CollabStepCards } from "./CollabStepCards";
import { CollabSetup } from "./CollabSetup";
import { CollabSidebar } from "./CollabSidebar";

export type { CollabProjectOption } from "./collabShellTypes";

export function CollabShell(props: CollabShellProps) {
  const {
    agents,
    composerView,
    conversationView,
    filePreview,
    onExit,
    onOpenProjectFile,
    onSelectProject,
    projects,
    remotePhone,
    rootId,
  } = props;
  const layoutApi = useCollabLayout(props);
  const attachmentsApi = useCollabAttachments(props);
  const runsApi = useCollabRuns({ layoutApi, attachmentsApi, props });
  const conversationApi = useCollabConversation({ layoutApi, runsApi, props });
  const draftApi = useCollabDraft({ layoutApi, attachmentsApi, runsApi, props });
  const decisionsApi = useCollabDecisions({ runsApi, conversationApi, props });
  const actionsApi = useCollabActions({ layoutApi, runsApi, conversationApi, decisionsApi, props });
  const {
    cardsPercent,
    currentProjectPath,
    detailCollapsed,
    displayProjectName,
    isNarrow,
    isStacked,
    projectNameCounts,
    resetCardsPercent,
    setDetailCollapsed,
    setSidebarOpen,
    resetSidebarWidth,
    setStackedLevel,
    shellRef,
    sidebarOpen,
    sidebarWidth,
    stackedLevel,
    startCardsDrag,
    startSidebarDrag,
    usePhoneConversationChrome,
    workspaceRef,
  } = layoutApi;
  const { startingRun } = attachmentsApi;
  const {
    activeRunId,
    activeRunIdRef,
    autoFollow,
    closeDocPreview,
    currentRootIdRef,
    docPreview,
    loadDetail,
    meetingDetail,
    modelsModalMode,
    openRunFromList,
    refreshRuns,
    selectedDetail,
    selectedRun,
    setAutoFollow,
    setDetail,
    setMeetingTurn,
    setModelsModalMode,
    setSelectedStepKey,
    sourceRequirement,
  } = runsApi;
  const { activeStepKey, currentRun, focusedMeetingTurn, hasBoundConversation, linked, linkedRunId } = conversationApi;
  const { draftMode, templateModalProps, quickTemplates, setTemplateModalOpen, templateModalOpen } = draftApi;
  const {
    currentRunDraft,
    disputedItems,
    draftKey,
    handleSubmitDecisions,
    meetingDecisions,
    quickDecisionsModal,
    setDecisionsDraftByRun,
    setMeetingDecisions,
    setQuickDecisionsModal,
    submittingDecisions,
  } = decisionsApi;
  const {
    actionBusy,
    confirmDeleteRun,
    deletingRun,
    handleMeetingAction,
    handleMeetingCleanup,
    handleMeetingControl,
    handleOpenDoc,
    handlePause,
    handleUpdateRunMembers,
    meetingActionsHost,
    pendingDeleteRun,
    setMeetingActionsHost,
    setPendingDeleteRun,
  } = actionsApi;

  // 草稿按「弹窗实际展示并会提交的那一轮」归属，不用 run.round：详情接口分两次读取，并发时二者可能差一轮，
  // 用 run.round 会把上一轮的草稿套到新一轮的条目上。
  const meetingDraftRound = meetingDetail?.meeting?.rounds.at(-1)?.number ?? meetingDetail?.run.round;
  const meetingDraftKey = meetingDetail ? JSON.stringify([meetingDetail.run.root_id, meetingDetail.run.id, meetingDraftRound]) : "";
  const isRequirement = selectedRun?.mode === "requirement";
  const groupView = meetingDetail?.meeting && selectedRun && (
    <MeetingPane
      key={selectedRun.id}
      run={meetingDetail.run}
      meeting={meetingDetail.meeting}
      docs={meetingDetail.docs || []}
      agents={agents}
      quickTemplates={quickTemplates}
      busy={actionBusy}
      compact={!!linkedRunId}
      remotePhone={remotePhone}
      selectedTurnId={focusedMeetingTurn?.id}
      actionsHost={meetingActionsHost}
      choices={meetingDecisions[meetingDraftKey] || {}}
      onChoice={(choice) =>
        setMeetingDecisions((old) => ({
          ...old,
          [meetingDraftKey]: { ...old[meetingDraftKey], [choice.item_id]: choice },
        }))
      }
      onAction={handleMeetingAction}
      onPause={() => handleMeetingControl("pause")}
      onContinue={() => handleMeetingControl("continue")}
      onEditModels={() => setModelsModalMode("group")}
      onDoc={(doc) => void handleOpenDoc(null, doc, selectedRun.id)}
      onCleanup={handleMeetingCleanup}
      onProcess={(turn) => {
        setMeetingTurn({ runId: selectedRun.id, turnId: turn.id });
        setDetailCollapsed(false);
        if (isStacked) setStackedLevel("detail");
      }}
    />
  );
  return (
    <div
      ref={shellRef}
      className="collab-shell"
      data-narrow={isNarrow ? "1" : "0"}
      style={
        {
          "--cb-sb-w": `${sidebarWidth}px`,
          "--cb-cards-w": `${cardsPercent}%`,
        } as React.CSSProperties
      }
    >
      {isNarrow && sidebarOpen ? <div className="collab-scrim" onClick={() => setSidebarOpen(false)} /> : null}

      {/* Left Pane: Run List */}
      <CollabSidebar actionsApi={actionsApi} draftApi={draftApi} layoutApi={layoutApi} runsApi={runsApi} props={props} />

      {!isNarrow && sidebarOpen ? (
        <div
          className="collab-splitter"
          role="separator"
          tabIndex={0}
          onPointerDown={startSidebarDrag}
          onDoubleClick={resetSidebarWidth}
        />
      ) : null}

      {/* Main Workspace: [Cards Stream or Setup] | [Reused Conversation Detail] */}
      <div
        ref={workspaceRef}
        className="collab-workspace"
        data-mode={isStacked ? "stacked" : "split"}
        data-level={isRequirement ? "cards" : stackedLevel}
        data-single={activeRunId && !isRequirement ? "0" : "1"}
        data-detail={detailCollapsed ? "collapsed" : "open"}
      >
        <section className="collab-cards-pane">
          <header className="collab-pane-head">
            <div className="collab-pane-head-left">
              {isNarrow ? (
                <>
                  <button type="button" className="collab-mobile-back" onClick={onExit} aria-label="返回单聊">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m13 5-7 7 7 7m-7-7h14" />
                    </svg>
                    <span>单聊</span>
                  </button>
                  <button
                    type="button"
                    className="remote-phone-icon"
                    onClick={() => {
                      (document.activeElement as HTMLElement | null)?.blur?.();
                      setSidebarOpen(true);
                    }}
                    aria-label="运行列表"
                    title="运行列表"
                  >
                    <svg
                      width="21"
                      height="21"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                  </button>
                </>
              ) : null}
              <span className="collab-pane-title">
                {selectedRun?.mode === "group" && !linkedRunId
                  ? selectedRun.title || "开大会"
                  : currentRun
                    ? currentRun.round && currentRun.round > 1
                      ? `${currentRun.title} · 第 ${currentRun.round} 轮`
                      : currentRun.title
                    : isNarrow
                      ? "多Agent模式"
                      : draftMode === "group"
                        ? "多Agent模式 · 新建开大会"
                        : "多Agent模式 · 新建一写一审"}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              {sourceRequirement && (
                <button
                  type="button"
                  className="collab-btn-secondary"
                  title="打开来源的需求理解对话和确认文档"
                  onClick={() => openRunFromList(sourceRequirement.root_id, sourceRequirement.id)}
                >
                  查看需求理解
                </button>
              )}
              {selectedRun?.mode === "group" && !linkedRunId ? (
                <div className="collab-head-actions" ref={setMeetingActionsHost} />
              ) : null}
              {currentRun ? (
                <>
                  {currentRun.mode === "quick" && currentRun.status === "running" ? (
                    <button
                      type="button"
                      className="collab-btn-secondary"
                      onClick={(e) => void handlePause(e)}
                      disabled={actionBusy}
                    >
                      {isNarrow ? "暂停" : "暂停干预"}
                    </button>
                  ) : null}
                </>
              ) : (
                <button type="button" className="collab-btn-secondary" onClick={() => setTemplateModalOpen(true)}>
                  {isNarrow ? "全局模板" : "管理全局模板"}
                </button>
              )}
            </div>
          </header>

          <div className="collab-project-bar">
            <label className="collab-project-field">
              <span className="collab-project-label">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
                </svg>
                <span>当前项目</span>
              </span>
              <select
                className="collab-project-select"
                aria-label="选择项目"
                value={rootId || ""}
                disabled={startingRun || projects.length === 0}
                title={currentProjectPath || displayProjectName || "未选择项目"}
                onChange={(e) => {
                  const nextRootId = e.target.value;
                  if (nextRootId && nextRootId !== rootId) {
                    onSelectProject?.(nextRootId);
                  }
                }}
              >
                {projects.length === 0 ? <option value="">未选择项目</option> : null}
                {projects.map((project) => {
                  const optionLabel =
                    (projectNameCounts.get(project.name) || 0) > 1 && project.path
                      ? `${project.name} (${project.path})`
                      : project.name;
                  return (
                    <option key={project.id} value={project.id}>
                      {optionLabel}
                    </option>
                  );
                })}
              </select>
            </label>
            {currentProjectPath ? (
              <span className="collab-project-path collab-mono" title={currentProjectPath}>
                {currentProjectPath}
              </span>
            ) : null}
          </div>

          {activeRunId === undefined && rootId ? null : !activeRunId ? (
            /* Clean New Quick Run View */
            <CollabSetup attachmentsApi={attachmentsApi} draftApi={draftApi} props={props} />
          ) : isRequirement ? (
            selectedDetail && (
              <RequirementPane
                key={selectedRun.id}
                detail={selectedDetail}
                agents={agents}
                phone={usePhoneConversationChrome}
                conversation={hasBoundConversation ? conversationView : null}
                composer={hasBoundConversation ? composerView : null}
                onOpenFile={(path) => onOpenProjectFile(selectedRun.root_id, path)}
                onOpenRun={(id) => {
                  openRunFromList(selectedRun.root_id, id);
                  void refreshRuns();
                }}
                onUpdate={(next) => {
                  if (currentRootIdRef.current === next.run.root_id && activeRunIdRef.current === selectedRun.id) {
                    setDetail(next);
                    void loadDetail(selectedRun.id);
                  }
                }}
              />
            )
          ) : selectedRun?.mode === "group" && !linked ? (
            groupView
          ) : (
            /* Active Run Cards Stream */
            <CollabStepCards
              actionsApi={actionsApi}
              conversationApi={conversationApi}
              decisionsApi={decisionsApi}
              layoutApi={layoutApi}
              runsApi={runsApi}
              groupView={groupView}
              props={props}
            />
          )}

          {/* Auto-follow recovery pill */}
          {activeRunId &&
          currentRun?.mode === "quick" &&
          !autoFollow &&
          (currentRun?.status === "running" || currentRun?.status === "waiting_user") ? (
            <button
              type="button"
              className="collab-follow-chip"
              onClick={() => {
                setAutoFollow(true);
                setSelectedStepKey(activeStepKey);
              }}
            >
              <span>● 回到当前步骤 ↓</span>
            </button>
          ) : null}
        </section>

        {/* Center-Right Splitter */}
        {activeRunId && !isRequirement && !isStacked && !detailCollapsed ? (
          <div
            className="collab-splitter"
            role="separator"
            tabIndex={0}
            onPointerDown={startCardsDrag}
            onDoubleClick={resetCardsPercent}
          />
        ) : null}

        {/* Right Pane: 100% Reused Single-Chat Conversation & Composer */}
        {activeRunId && !isRequirement ? (
          <CollabConversationPane
            actionsApi={actionsApi}
            conversationApi={conversationApi}
            decisionsApi={decisionsApi}
            layoutApi={layoutApi}
            runsApi={runsApi}
            props={props}
          />
        ) : null}
      </div>

      {filePreview}

      {/* Handoff Document Markdown Preview Modal (Reusing FileViewer + MarkdownViewer) */}
      {docPreview && docPreview.rootId === rootId ? (
        <div className="collab-modal-backdrop" onClick={closeDocPreview}>
          <div className="collab-modal collab-modal--doc" onClick={(e) => e.stopPropagation()}>
            <div className="collab-modal-head">
              <span className="collab-mono">{docPreview.name}</span>
              <button type="button" className="collab-icon-btn" onClick={closeDocPreview}>
                ×
              </button>
            </div>
            <div className="collab-modal-body collab-modal-body--file">
              <FileViewer
                file={{
                  name: docPreview.name.split("/").at(-1) || docPreview.name,
                  path: `.mindfs/runs/${docPreview.runId}/${docPreview.name}`,
                  content: docPreview.content,
                  encoding: "utf-8",
                  size: new Blob([docPreview.content]).size,
                  truncated: false,
                  ext: ".md",
                  root: docPreview.rootId,
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Runtime Model Editor Modal */}
      {modelsModalMode === "quick" && currentRun ? (
        <CollabRunModelsModal
          open
          run={currentRun}
          agents={agents}
          onClose={() => setModelsModalMode(null)}
          onSave={(members, resume) => handleUpdateRunMembers(currentRun, members, resume)}
        />
      ) : modelsModalMode === "group" && meetingDetail ? (
        <CollabRunModelsModal
          open
          run={meetingDetail.run}
          meeting={meetingDetail.meeting}
          agents={agents}
          onClose={() => setModelsModalMode(null)}
          onSave={(members, resume) => handleUpdateRunMembers(meetingDetail.run, members, resume)}
        />
      ) : null}

      {/* Quick-Mode Step-by-Step Dispute Decisions Modal (Interactive & Read-Only) */}
      {quickDecisionsModal && currentRun && disputedItems.length > 0 ? (
        <QuickDecisions
          key={`${draftKey}-${quickDecisionsModal}`}
          items={disputedItems}
          choices={currentRunDraft}
          readOnly={
            quickDecisionsModal === "view" || currentRun.steps.find((step) => step.key === "decisions")?.status === "done"
          }
          busy={submittingDecisions}
          onChoice={(itemId, choice) => {
            if (!draftKey) return;
            setDecisionsDraftByRun((prev) => ({
              ...prev,
              [draftKey]: {
                ...(prev[draftKey] || {}),
                [itemId]: choice,
              },
            }));
          }}
          onBatchChoice={(decision) => {
            if (!draftKey) return;
            setDecisionsDraftByRun((prev) => {
              const prevRun = prev[draftKey] || {};
              const nextRun: Record<string, QuickDecisionDraft> = { ...prevRun };
              for (const item of disputedItems) {
                nextRun[item.item_id] = {
                  decision,
                  note: prevRun[item.item_id]?.note || "",
                };
              }
              return { ...prev, [draftKey]: nextRun };
            });
          }}
          onClose={() => setQuickDecisionsModal(false)}
          onSubmit={() => void handleSubmitDecisions()}
        />
      ) : null}

      {/* Global Template Manager Modal：快速模式 / 开大会两个标签放在同一个弹窗里 */}
      {templateModalOpen ? <CollabTemplateModal {...templateModalProps} /> : null}
      <ConfirmDialog
        open={!!pendingDeleteRun}
        title="删除协作记录"
        description={
          pendingDeleteRun?.mode === "requirement"
            ? `确定删除「${pendingDeleteRun.title}」吗？需求对话和 .mindfs/requirements/ 下的各版文档会一并删除。`
            : `确定删除「${pendingDeleteRun?.title || ""}」吗？将同时删除关联的阶段会话、交接文档（.mindfs/runs/...）与变更快照，删除后无法恢复。`
        }
        confirmLabel={deletingRun ? "删除中…" : "确认删除"}
        cancelLabel="取消"
        danger
        busy={deletingRun}
        onCancel={() => setPendingDeleteRun(null)}
        onConfirm={confirmDeleteRun}
      />
    </div>
  );
}
