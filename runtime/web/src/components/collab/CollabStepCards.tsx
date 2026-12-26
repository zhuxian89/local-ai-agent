import type { CollabStepCard } from "../../services/collab";
import { CollabRunModelBar } from "./CollabRunModelBar";
import { isRemoteWebUi } from "../../services/remoteUi";
import { TurnDuration } from "./TurnElapsed";
import { CollabIconButton, CollabIcon } from "./CollabIcon";
import { CollabActivityLine } from "./CollabActivityLine";
import { CollabReviewAgainForm } from "./CollabReviewAgainForm";
import type { useCollabActions } from "./useCollabActions";
import type { useCollabConversation } from "./useCollabConversation";
import type { useCollabDecisions } from "./useCollabDecisions";
import type { useCollabLayout } from "./useCollabLayout";
import type { useCollabRuns } from "./useCollabRuns";
import type { CollabShellProps } from "./collabShellTypes";

const FOLLOW_SCROLL_BUFFER_PX = 48;

function stepStatusLabel(status: CollabStepCard["status"]): string {
  switch (status) {
    case "running":
      return "进行中";
    case "waiting_user":
      return "等待你";
    case "done":
      return "已完成";
    case "skipped":
      return "已跳过";
    case "failed":
      return "失败";
    default:
      return "待开始";
  }
}

// 旧运行里保存的步骤标题仍是“主模型实现”等旧说法；只在显示时转换，不改动已保存的数据。
const stepTitleForDisplay: Record<string, string> = {
  子模型实现: "子模型写代码",
  主模型实现: "子模型写代码",
  子模型逐条回应: "子模型回复审核意见",
  主模型逐条回应: "子模型回复审核意见",
  只读审核: "主模型检查结果",
};
function displayStepTitle(title: string) {
  return stepTitleForDisplay[title] ?? title;
}

type Deps = {
  actionsApi: ReturnType<typeof useCollabActions>;
  conversationApi: ReturnType<typeof useCollabConversation>;
  decisionsApi: ReturnType<typeof useCollabDecisions>;
  layoutApi: ReturnType<typeof useCollabLayout>;
  runsApi: ReturnType<typeof useCollabRuns>;
  props: Pick<CollabShellProps, "agents">;
  groupView: React.ReactNode;
};

export function CollabStepCards({ actionsApi, conversationApi, decisionsApi, layoutApi, runsApi, props, groupView }: Deps) {
  const {
    actionBusy,
    checkingProgress,
    handleCheckProgress,
    handleCleanupDocs,
    handleReviewAgain,
    handleReviewRequirement,
    keepReportOnClean,
    reviewAgainOpenKey,
    reviewDraft,
    reviewDraftKey,
    reviewFiles,
    reviewRequirementOpenKey,
    reviewUploadAbortRef,
    reviewUploadProgress,
    setKeepReportOnClean,
    setReviewAgainOpenKey,
    setReviewRequirementOpenKey,
    updateReviewDraft,
  } = actionsApi;
  const { activeStepKey, cardRefs, cardsScrollRef, cardsScrollTopRef, currentRun, detail, linked } = conversationApi;
  const { decidedCount, disputedItems, setQuickDecisionsModal, submittingDecisions } = decisionsApi;
  const { isStacked, setDetailCollapsed, setStackedLevel } = layoutApi;
  const { autoFollow, selectedStepKey, setAutoFollow, setMeetingTurn, setModelsModalMode, setSelectedStepKey } = runsApi;
  const { agents } = props;
  return (
    <div
      ref={cardsScrollRef}
      className="collab-cards-scroll"
      onScroll={(event) => {
        const scroll = event.currentTarget;
        const previousTop = cardsScrollTopRef.current;
        const top = scroll.scrollTop;
        cardsScrollTopRef.current = top;
        if (!autoFollow || currentRun?.status !== "running" || top === previousTop) return;

        const activeCard = cardRefs.current[activeStepKey];
        if (!activeCard) return;
        const viewport = scroll.getBoundingClientRect();
        const card = activeCard.getBoundingClientRect();
        if (
          (top > previousTop && card.bottom < viewport.top - FOLLOW_SCROLL_BUFFER_PX) ||
          (top < previousTop && card.top > viewport.bottom + FOLLOW_SCROLL_BUFFER_PX)
        ) {
          setAutoFollow(false);
        }
      }}
    >
      {linked && groupView}
      {currentRun?.snapshot?.members?.length ? (
        <CollabRunModelBar
          agents={agents}
          busy={actionBusy}
          items={[...currentRun.snapshot.members]
            .sort((a, b) => Number(b.role === "reviewer") - Number(a.role === "reviewer"))
            .map((member) => ({
              member,
              label: member.role === "reviewer" ? "主模型" : "子模型",
              badge: member.role === "reviewer" ? "主" : "子",
            }))}
          onEdit={
            currentRun.status !== "canceled" && !(currentRun.status === "completed" && currentRun.docs_cleaned)
              ? () => setModelsModalMode("quick")
              : undefined
          }
        />
      ) : null}
      {currentRun?.steps.map((step, idx) => {
        const isSelected = selectedStepKey === step.key;
        const isClickable = step.status !== "pending" && step.status !== "skipped";
        const useSharedGlow = isRemoteWebUi && step.status === "running";
        const canCheckProgress =
          step.key === currentRun?.current_step && ["running", "waiting_user", "failed"].includes(currentRun.status);
        const StepHeader = isClickable ? "button" : "div";
        const failure =
          step.status === "failed"
            ? step.summary || currentRun?.error_message
            : step.key === "fix_test" && currentRun?.test_status === "failed"
              ? currentRun.test_summary || step.summary || "测试失败"
              : undefined;

        return (
          <div
            key={step.key}
            ref={(el) => {
              cardRefs.current[step.key] = el;
            }}
            className={`collab-card st-${step.status} ${isSelected ? "selected" : ""}${useSharedGlow ? " remote-glow-frame" : ""}`}
            data-glow-active={useSharedGlow ? "" : undefined}
            onClick={() => {
              if (!isClickable) return;
              setMeetingTurn(null);
              setSelectedStepKey(step.key);
              if (step.key !== activeStepKey) setAutoFollow(false);
              if (isStacked) setStackedLevel("detail");
              else setDetailCollapsed(false);
            }}
          >
            <div className="collab-tc-top">
              <StepHeader className="collab-tc-select" type={isClickable ? "button" : undefined}>
                <span className={`collab-step-dot ${step.status}`} aria-hidden="true">
                  {step.status === "done" ? "✓" : idx + 1}
                </span>
                <span className="collab-tc-title">{displayStepTitle(step.title)}</span>
                <span className="collab-tc-status">
                  {stepStatusLabel(step.status)}
                  {step.status === "done" && step.started_at && step.finished_at && (
                    <span className="collab-tc-duration">
                      <TurnDuration from={step.started_at} to={step.finished_at} prefix=" · " />
                    </span>
                  )}
                </span>
              </StepHeader>
              {canCheckProgress ? (
                <CollabIconButton
                  icon="refresh"
                  label="检查进度并继续"
                  className="collab-icon-btn collab-progress-check"
                  title={checkingProgress ? "检查中…" : "检查进度并继续"}
                  aria-busy={checkingProgress}
                  disabled={actionBusy}
                  onClick={(event) => void handleCheckProgress(event)}
                />
              ) : null}
            </div>

            {step.status === "running" && (
              <CollabActivityLine runId={currentRun.id} scope="step" cardKey={step.key} startedAt={step.started_at} />
            )}
            {failure ? <div className="collab-tc-warning">{failure}</div> : null}

            {step.key === "review" && currentRun.readonly_check_state === "modified" && currentRun.readonly_check_note ? (
              <div className="collab-tc-warning">{currentRun.readonly_check_note}</div>
            ) : null}

            {/* Card 4: Compact summary bar; detailed resolution lives in modal */}
            {step.key === "decisions" &&
            disputedItems.length > 0 &&
            step.status !== "pending" &&
            step.status !== "skipped" ? (
              <div className="collab-dispute-bar" onClick={(e) => e.stopPropagation()}>
                <span className="collab-dispute-bar-text">
                  {step.status === "waiting_user"
                    ? decidedCount > 0
                      ? `${disputedItems.length} 条分歧待裁决 · 已选 ${decidedCount} / ${disputedItems.length}`
                      : `${disputedItems.length} 条分歧待裁决`
                    : `已裁决 ${disputedItems.length} 条分歧`}
                </span>
                {step.status === "waiting_user" ? (
                  <button
                    type="button"
                    className="collab-btn-primary collab-dispute-action-btn"
                    disabled={submittingDecisions}
                    onClick={() => setQuickDecisionsModal("edit")}
                  >
                    <CollabIcon name="check" />
                    {decidedCount > 0 ? "继续人工裁决" : "去人工裁决"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="collab-btn-secondary collab-dispute-action-btn"
                    onClick={() => setQuickDecisionsModal("view")}
                  >
                    <CollabIcon name="file" />
                    查看裁决
                  </button>
                )}
              </div>
            ) : null}

            {/* Final-stage author actions */}
            {step.key === "fix_test" &&
            currentRun.status === "completed" &&
            currentRun.test_status &&
            !currentRun.docs_cleaned ? (
              <div
                style={{
                  paddingLeft: 29,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                {detail?.docs?.includes(
                  currentRun.steps
                    .find((s) => s.key === "review")
                    ?.doc_path?.slice(`.mindfs/runs/${currentRun.id}/`.length) || "",
                ) ? (
                  reviewAgainOpenKey === reviewDraftKey ? (
                    <CollabReviewAgainForm
                      note={reviewDraft?.note || ""}
                      files={reviewFiles}
                      busy={actionBusy}
                      progress={reviewUploadProgress}
                      onNoteChange={(note) => updateReviewDraft({ note })}
                      onFilesChange={(files) => updateReviewDraft({ files })}
                      onCancel={() => setReviewAgainOpenKey(null)}
                      onCancelUpload={() => reviewUploadAbortRef.current?.abort()}
                      onSubmit={(event) => void handleReviewAgain(event)}
                    />
                  ) : reviewRequirementOpenKey === reviewDraftKey ? (
                    <div className="collab-review-requirement-box" onClick={(e) => e.stopPropagation()}>
                      <p className="collab-review-requirement-text">
                        会新开一段对话，和模型聊清楚要改什么。不会改代码，也不会马上重新审核。
                      </p>
                      <div className="collab-review-requirement-actions">
                        <button
                          type="button"
                          className="collab-btn-secondary"
                          disabled={actionBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setReviewRequirementOpenKey(null);
                          }}
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          className="collab-btn-primary"
                          disabled={actionBusy}
                          onClick={(e) => {
                            setReviewRequirementOpenKey(null);
                            void handleReviewRequirement(e);
                          }}
                        >
                          开始对话
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="collab-review-actions">
                      <button
                        type="button"
                        className="collab-btn-secondary"
                        disabled={actionBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          setReviewAgainOpenKey(reviewDraftKey);
                        }}
                      >
                        再审一轮
                      </button>
                      <button
                        type="button"
                        className="collab-btn-secondary"
                        disabled={actionBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          setReviewRequirementOpenKey(reviewDraftKey);
                        }}
                      >
                        讨论后再审一轮
                      </button>
                    </div>
                  )
                ) : null}

                {(detail?.docs?.length || 0) > 0 ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      flexWrap: "wrap",
                      paddingTop: 4,
                      borderTop: "1px dashed var(--cb-border)",
                    }}
                  >
                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 12,
                        color: "var(--cb-text-ter)",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={keepReportOnClean}
                        onChange={(e) => setKeepReportOnClean(e.target.checked)}
                      />
                      <span>保留 {step.doc_path?.split("/").pop()}</span>
                    </label>
                    <button
                      type="button"
                      className="collab-btn-secondary"
                      disabled={actionBusy}
                      onClick={(e) => void handleCleanupDocs(e)}
                    >
                      清理过程文档 ({detail?.docs?.length || 0})
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
