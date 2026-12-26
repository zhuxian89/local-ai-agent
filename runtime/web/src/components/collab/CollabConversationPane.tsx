import { PanelToggle } from "../remoteui/RemoteTopBar";
import { AgentIcon } from "../AgentIcon";
import { compactCollabModelLabel } from "./collabModelDisplay";
import { CollabIcon } from "./CollabIcon";
import { CollabFileChanges } from "./CollabFileChanges";
import { PhoneActivityHostContext } from "../remoteui/phoneSessionFacts";
import { isRemoteWebUi } from "../../services/remoteUi";
import type { useCollabActions } from "./useCollabActions";
import type { useCollabConversation } from "./useCollabConversation";
import type { useCollabDecisions } from "./useCollabDecisions";
import type { useCollabLayout } from "./useCollabLayout";
import type { useCollabRuns } from "./useCollabRuns";
import type { CollabShellProps } from "./collabShellTypes";

type Deps = {
  actionsApi: ReturnType<typeof useCollabActions>;
  conversationApi: ReturnType<typeof useCollabConversation>;
  decisionsApi: ReturnType<typeof useCollabDecisions>;
  layoutApi: ReturnType<typeof useCollabLayout>;
  runsApi: ReturnType<typeof useCollabRuns>;
  props: Pick<CollabShellProps, "composerView" | "conversationView" | "rootId">;
};

export function CollabConversationPane({ actionsApi, conversationApi, decisionsApi, layoutApi, runsApi, props }: Deps) {
  const { handleOpenDoc } = actionsApi;
  const {
    currentRun,
    detail,
    hasBoundConversation,
    linked,
    linkedRunId,
    selectedMode,
    selectedSessionModel,
    selectedSessionStep,
    viewedQuickStep,
  } = conversationApi;
  const { unverifiedCitationsCount, verifiedCitationsCount } = decisionsApi;
  const {
    desktopActivityHost,
    detailCollapsed,
    isNarrow,
    isStacked,
    phoneActivityHost,
    setDesktopActivityHost,
    setDetailCollapsed,
    setPhoneActivityHost,
    setSidebarOpen,
    setStackedLevel,
    usePhoneConversationChrome,
  } = layoutApi;
  const { selectedRun } = runsApi;
  const { composerView, conversationView, rootId } = props;
  return (
    <section className="collab-detail-pane">
      {detailCollapsed && !isStacked ? (
        <div className="collab-detail-rail">
          <PanelToggle side="right" open={false} label="展开对话细节" onClick={() => setDetailCollapsed(false)} />
          <span className="collab-rail-label">{selectedMode === "group" && !linkedRunId ? "成员过程" : "对话细节"}</span>
        </div>
      ) : (
        <>
          <header className="collab-detail-head">
            {isStacked ? (
              <button
                type="button"
                className="collab-mobile-back"
                onClick={() => setStackedLevel("cards")}
                aria-label={selectedRun?.mode === "group" && !linked ? "返回群聊" : "返回阶段卡片"}
              >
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
                <span>{selectedRun?.mode === "group" && !linked ? "群聊" : "卡片"}</span>
              </button>
            ) : null}
            <div className="collab-detail-title">
              {selectedSessionStep?.agent && selectedSessionModel && (
                <span
                  className="collab-detail-agent"
                  role="img"
                  aria-label={selectedSessionModel.agentLabel}
                  title={selectedSessionModel.agentLabel}
                >
                  <AgentIcon key={selectedSessionStep.agent} agentName={selectedSessionStep.agent} aria-hidden="true" />
                </span>
              )}
              <span className="t" title={selectedSessionStep?.title}>
                {selectedSessionStep?.title || "阶段对话细节"}
              </span>
              {selectedSessionModel && (
                <span className="m" title={selectedSessionModel.modelLabel}>
                  <span aria-hidden="true">· </span>
                  {compactCollabModelLabel(selectedSessionModel)}
                  {selectedSessionStep?.effort && ` · ${selectedSessionStep.effort}`}
                </span>
              )}
            </div>
            {isNarrow ? (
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
            ) : null}
            {!isStacked ? (
              <PanelToggle side="right" open label="收起对话细节" onClick={() => setDetailCollapsed(true)} />
            ) : null}
          </header>
          {currentRun && viewedQuickStep && viewedQuickStep.status !== "pending" && viewedQuickStep.status !== "skipped" ? (
            <details className="collab-step-details" key={`${currentRun.id}/${currentRun.round}/${viewedQuickStep.key}`}>
              <summary className="collab-step-details-summary">
                <span className="collab-step-details-label">阶段详情</span>
                <span className="collab-step-details-chevron" aria-hidden="true">
                  <CollabIcon name="chevron" />
                </span>
              </summary>
              <div className="collab-step-details-body">
                {viewedQuickStep.summary ? <p>{viewedQuickStep.summary}</p> : null}
                {viewedQuickStep.key === "fix_test" && currentRun.docs_cleaned ? <p>已清理 .mindfs/runs/ 过程文档</p> : null}
                {viewedQuickStep.key === "fix_test" && currentRun.test_status ? (
                  <p className="collab-step-test-row">
                    <span className="collab-mono">{currentRun.test_command || "项目测试/构建检查"}</span>
                    <span className="collab-step-test-badge" data-status={currentRun.test_status}>
                      {currentRun.test_status === "passed"
                        ? "✓ 通过"
                        : currentRun.test_status === "failed"
                          ? "✕ 失败（不自动返工）"
                          : "— 已跳过"}
                    </span>
                  </p>
                ) : null}
                <div className="collab-step-details-links">
                  {viewedQuickStep.doc_path ? (
                    <button
                      type="button"
                      className="collab-quiet-link collab-doc-chip"
                      onClick={(e) => void handleOpenDoc(e, viewedQuickStep.doc_path)}
                    >
                      <CollabIcon name="file" />
                      <span>{viewedQuickStep.doc_path.split("/").pop()}</span>
                    </button>
                  ) : null}
                  {viewedQuickStep.key === "review" && currentRun.round ? (
                    <>
                      {viewedQuickStep.author_note ? (
                        <button
                          type="button"
                          className="collab-quiet-link collab-doc-chip"
                          onClick={(e) =>
                            void handleOpenDoc(e, `第${String(currentRun.round).padStart(2, "0")}轮/00-作者补充意见.md`)
                          }
                        >
                          <CollabIcon name="file" />
                          <span>作者补充意见</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="collab-quiet-link collab-doc-chip"
                        onClick={(e) =>
                          void handleOpenDoc(e, `第${String(currentRun.round).padStart(2, "0")}轮/本轮改动清单.md`)
                        }
                      >
                        <CollabIcon name="file" />
                        <span>本轮改动清单</span>
                      </button>
                      {currentRun.round > 1 ? (
                        <details className="collab-prev-docs">
                          <summary>查看上轮交付</summary>
                          <div className="collab-prev-docs-list">
                            {detail?.docs
                              ?.filter(
                                (doc) =>
                                  /(?:作者补充意见|审核意见|逐条回应|作者裁决|改动结果|02-review|03-response|04-decisions|05-report)\.md$/.test(
                                    doc,
                                  ) && !currentRun.steps.some((step) => step.doc_path?.endsWith("/" + doc)),
                              )
                              .map((doc) => (
                                <button
                                  key={doc}
                                  type="button"
                                  className="collab-quiet-link collab-doc-chip"
                                  onClick={(e) => void handleOpenDoc(e, doc)}
                                >
                                  <CollabIcon name="file" />
                                  <span>{doc}</span>
                                </button>
                              ))}
                          </div>
                        </details>
                      ) : null}
                    </>
                  ) : null}
                  {viewedQuickStep.key === "review" && verifiedCitationsCount + unverifiedCitationsCount > 0 ? (
                    <span className="collab-step-cite-summary" data-warn={unverifiedCitationsCount > 0}>
                      ✓ {verifiedCitationsCount} 处已核实
                      {unverifiedCitationsCount > 0 ? ` · ⚠ ${unverifiedCitationsCount} 处查无此处` : ""}
                    </span>
                  ) : null}
                </div>
                {viewedQuickStep.key === "fix_test" && currentRun.status === "completed" && rootId ? (
                  <CollabFileChanges
                    key={`${rootId}/${currentRun.id}/${currentRun.round}`}
                    rootId={rootId}
                    runId={currentRun.id}
                  />
                ) : null}
              </div>
            </details>
          ) : null}
          <div className="collab-detail-body" data-phone-chrome={usePhoneConversationChrome ? "1" : "0"}>
            {selectedSessionStep?.session_key ? (
              usePhoneConversationChrome ? (
                <>
                  <div className="remote-phone-thread">
                    <PhoneActivityHostContext.Provider value={phoneActivityHost}>
                      {hasBoundConversation ? conversationView : null}
                    </PhoneActivityHostContext.Provider>
                  </div>
                  {hasBoundConversation ? (
                    <footer className="remote-phone-composer">
                      <div
                        className={`remote-phone-activity${isRemoteWebUi ? " remote-glow-frame" : ""}`}
                        ref={setPhoneActivityHost}
                      />
                      {composerView}
                    </footer>
                  ) : null}
                </>
              ) : (
                <>
                  <div className="collab-detail-thread">
                    {isRemoteWebUi ? (
                      <PhoneActivityHostContext.Provider value={desktopActivityHost}>
                        {hasBoundConversation ? conversationView : null}
                      </PhoneActivityHostContext.Provider>
                    ) : hasBoundConversation ? (
                      conversationView
                    ) : null}
                  </div>
                  {hasBoundConversation ? (
                    <div className="collab-detail-footer" data-has-status={isRemoteWebUi ? "1" : undefined}>
                      {isRemoteWebUi ? (
                        <div className="remote-status-activity remote-glow-frame" ref={setDesktopActivityHost} />
                      ) : null}
                      {composerView}
                    </div>
                  ) : null}
                </>
              )
            ) : (
              <div
                style={{
                  padding: 32,
                  textAlign: "center",
                  color: "var(--cb-text-ter)",
                  fontSize: 13,
                }}
              >
                {selectedMode === "group" && !linkedRunId
                  ? "点击成员头像或消息脚注中的「查看过程」。"
                  : "该阶段尚未创建对话，请等待执行开始或点击已完成卡片查看。"}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
