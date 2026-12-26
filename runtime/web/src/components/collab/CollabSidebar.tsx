import { PanelToggle } from "../remoteui/RemoteTopBar";
import { CollabRunList } from "./CollabRunList";
import type { useCollabActions } from "./useCollabActions";
import type { useCollabDraft } from "./useCollabDraft";
import type { useCollabLayout } from "./useCollabLayout";
import type { useCollabRuns } from "./useCollabRuns";
import type { CollabShellProps } from "./collabShellTypes";

type Deps = {
  actionsApi: ReturnType<typeof useCollabActions>;
  draftApi: ReturnType<typeof useCollabDraft>;
  layoutApi: ReturnType<typeof useCollabLayout>;
  runsApi: ReturnType<typeof useCollabRuns>;
  props: Pick<CollabShellProps, "agents" | "onExit" | "projects" | "rootId" | "sidebarFooter">;
};

export function CollabSidebar({ actionsApi, draftApi, layoutApi, runsApi, props }: Deps) {
  const { requestDeleteRunFromList } = actionsApi;
  const { setTemplateModalOpen } = draftApi;
  const {
    currentProjectPath,
    displayProjectName,
    filterState,
    isNarrow,
    setFilterState,
    setSidebarOpen,
    setStackedLevel,
    sidebarOpen,
    sidebarSwipeRef,
  } = layoutApi;
  const {
    activeRunId,
    activeRunRootRef,
    boundSessionKeyRef,
    closeDocPreview,
    loadOtherRuns,
    openRunFromList,
    otherRuns,
    setActiveRunId,
    taskRows,
  } = runsApi;
  const { agents, onExit, projects, rootId, sidebarFooter } = props;
  return (
    <aside
      className={`collab-sidebar ${sidebarOpen ? "" : "collapsed"}`}
      onTouchStart={(event) => {
        if (!isNarrow || !sidebarOpen || event.touches.length !== 1) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest("input, textarea, select")) {
          sidebarSwipeRef.current = null;
          return;
        }
        sidebarSwipeRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      }}
      onTouchEnd={(event) => {
        if (!isNarrow || !sidebarOpen || !sidebarSwipeRef.current || event.changedTouches.length !== 1) return;
        const dx = event.changedTouches[0].clientX - sidebarSwipeRef.current.x;
        const dy = event.changedTouches[0].clientY - sidebarSwipeRef.current.y;
        sidebarSwipeRef.current = null;
        if (dx < -56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          setSidebarOpen(false);
        }
      }}
    >
      {sidebarOpen ? (
        <>
          <div className="collab-sb-top">
            <button
              type="button"
              className={isNarrow ? "collab-mobile-back" : "collab-ghost-btn"}
              onClick={onExit}
              aria-label="返回单聊"
            >
              <svg
                width="18"
                height="18"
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
              <span>返回单聊</span>
            </button>
            {isNarrow ? (
              <button
                type="button"
                className="remote-phone-icon"
                onClick={() => setSidebarOpen(false)}
                aria-label="收起运行列表"
                title="收起运行列表"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            ) : (
              <PanelToggle side="left" open label="收起运行列表" onClick={() => setSidebarOpen(false)} />
            )}
          </div>
          <div className="collab-sb-new">
            <button
              type="button"
              className="collab-new-btn"
              onClick={() => {
                activeRunRootRef.current = null;
                boundSessionKeyRef.current = "";
                closeDocPreview();
                setActiveRunId(null);
                setStackedLevel("cards");
                if (isNarrow) setSidebarOpen(false);
              }}
            >
              <span>＋ 新建快速协作</span>
            </button>
          </div>
          <div className="collab-filter-row">
            {(
              [
                { id: "all", label: "全部" },
                { id: "wait", label: "待处理" },
                { id: "running", label: "进行中" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                className={`collab-filter-pill ${filterState === f.id ? "active" : ""}`}
                onClick={() => setFilterState(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <CollabRunList
            projects={projects}
            currentRootId={rootId}
            currentRows={taskRows}
            others={otherRuns}
            filter={filterState}
            activeRunId={activeRunId ?? null}
            agents={agents}
            onOpen={openRunFromList}
            onDelete={requestDeleteRunFromList}
            onRetry={() => void loadOtherRuns()}
          />
          <div className="collab-sb-foot">
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
              title={currentProjectPath || displayProjectName || "当前项目"}
            >
              {displayProjectName || "当前项目"}
            </span>
            <button
              type="button"
              className="collab-ghost-btn"
              style={{ fontSize: 12, padding: "3px 7px" }}
              onClick={() => setTemplateModalOpen(true)}
            >
              全局模板
            </button>
          </div>
          {sidebarFooter}
        </>
      ) : (
        <div className="collab-sb-rail">
          <button type="button" className="collab-icon-btn" onClick={onExit} aria-label="返回单聊" title="返回单聊">
            <svg
              width="18"
              height="18"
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
          </button>
          <PanelToggle side="left" open={false} label="展开运行列表" onClick={() => setSidebarOpen(true)} />
          <button
            type="button"
            className="collab-icon-btn"
            onClick={() => {
              activeRunRootRef.current = null;
              boundSessionKeyRef.current = "";
              closeDocPreview();
              setActiveRunId(null);
            }}
            aria-label="新建快速协作"
            title="新建快速协作"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>
      )}
    </aside>
  );
}
