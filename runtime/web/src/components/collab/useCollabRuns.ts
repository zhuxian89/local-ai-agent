import { useRef, useState, useCallback, useEffect, useMemo } from "react";
import { type CollabRunDetail, type CollabRun, collabService } from "../../services/collab";
import { type OtherProjectRuns, collabTaskRows, runMatchesFilter } from "./CollabRunList";
import { showToast } from "./collabFeedback";
import { sessionService } from "../../services/session";
import type { useCollabLayout } from "./useCollabLayout";
import type { useCollabAttachments } from "./useCollabAttachments";
import type { CollabShellProps } from "./collabShellTypes";

type Deps = {
  layoutApi: ReturnType<typeof useCollabLayout>;
  attachmentsApi: ReturnType<typeof useCollabAttachments>;
  props: Pick<
    CollabShellProps,
    "latestRunEvent" | "onBindStageSession" | "onSelectProject" | "onWaitingCountChange" | "projects" | "rootId"
  >;
};

export function useCollabRuns({ layoutApi, attachmentsApi, props }: Deps) {
  const { isNarrow, setSidebarOpen, setStackedLevel, sidebarOpen } = layoutApi;
  const { setUploadProgress, uploadAbortRef } = attachmentsApi;
  const { latestRunEvent, onBindStageSession, onSelectProject, onWaitingCountChange, projects, rootId } = props;

  const currentRootIdRef = useRef<string | null>(rootId);
  currentRootIdRef.current = rootId;
  const runsRequestSeqRef = useRef(0);
  const detailRequestSeqRef = useRef(0);
  const docRequestSeqRef = useRef(0);
  const activeRunRootRef = useRef<string | null>(null);
  const boundSessionKeyRef = useRef<string>("");
  const [meetingTurn, setMeetingTurn] = useState<{ runId: string; turnId: string } | null>(null);
  const [linkedDetail, setLinkedDetail] = useState<CollabRunDetail | null>(null);
  const linkedRunIdRef = useRef<string | undefined>(undefined);
  const [modelsModalMode, setModelsModalMode] = useState<"quick" | "group" | null>(null);
  const [runs, setRuns] = useState<CollabRun[]>([]);
  // 其他项目的记录：只用于侧栏列表展示，点开时先切到该项目再打开
  const [otherRuns, setOtherRuns] = useState<Record<string, OtherProjectRuns>>({});
  const pendingOpenRef = useRef<{ rootId: string; runId: string } | null>(null);
  // undefined 只用于刚进入时等待列表，null 表示停留在新建页。
  const [activeRunId, setActiveRunId] = useState<string | null>();
  const activeRunIdRef = useRef(activeRunId);
  activeRunIdRef.current = activeRunId;
  const [loadedDetail, setDetail] = useState<CollabRunDetail | null>(null);
  const [selectedStepKey, setSelectedStepKey] = useState<string>("impl");
  const [autoFollow, setAutoFollow] = useState<boolean>(true);
  // Doc preview & cleanup state
  const [docPreview, setDocPreview] = useState<{
    name: string;
    content: string;
    rootId: string;
    runId: string;
  } | null>(null);
  const closeDocPreview = useCallback(() => {
    docRequestSeqRef.current += 1;
    setDocPreview(null);
  }, []);
  // Load runs for current project
  const refreshRuns = useCallback(async () => {
    const targetRootId = rootId;
    if (currentRootIdRef.current !== targetRootId) return;
    const reqSeq = ++runsRequestSeqRef.current;
    if (!targetRootId) {
      setRuns([]);
      onWaitingCountChange(0);
      return;
    }
    try {
      const res = await collabService.listRuns(targetRootId);
      if (runsRequestSeqRef.current !== reqSeq || currentRootIdRef.current !== targetRootId) {
        return;
      }
      const list = res.items || [];
      setRuns(list);
      if (activeRunIdRef.current === undefined) {
        const running = collabTaskRows(list).filter(({ run }) => runMatchesFilter(run, "running"));
        const entryId = running.length === 1 ? running[0].run.id : null;
        activeRunRootRef.current = targetRootId;
        setActiveRunId((current) => (current === undefined ? entryId : current));
      }
      onWaitingCountChange(res.waiting_count || 0);
    } catch (err) {
      if (runsRequestSeqRef.current === reqSeq && currentRootIdRef.current === targetRootId) {
        showToast(err instanceof Error ? err.message : "读取协作列表失败", "error");
        setActiveRunId((current) => (current === undefined ? null : current));
      }
    }
  }, [rootId, onWaitingCountChange]);
  const prevRootIdRef = useRef<string | null>(rootId);
  useEffect(() => {
    if (prevRootIdRef.current !== rootId) {
      if (prevRootIdRef.current) {
        activeRunRootRef.current = null;
        boundSessionKeyRef.current = "";
        detailRequestSeqRef.current += 1;
        docRequestSeqRef.current += 1;
        setRuns([]);
        setActiveRunId(null);
        setDetail(null);
        setDocPreview(null);
        setStackedLevel("cards");
        setAutoFollow(true);
        setSelectedStepKey("impl");
        setLinkedDetail(null);
        setMeetingTurn(null);
        onWaitingCountChange(0);
        uploadAbortRef.current?.abort();
        setUploadProgress(null);
      }
      prevRootIdRef.current = rootId;
    }
    // 从其他项目的记录点进来：项目已经切换完成，打开当时点的那一条
    const pending = pendingOpenRef.current;
    if (pending && pending.rootId === rootId) {
      pendingOpenRef.current = null;
      activeRunRootRef.current = rootId;
      boundSessionKeyRef.current = "";
      setActiveRunId(pending.runId);
      setAutoFollow(true);
      setStackedLevel("cards");
    }
    void refreshRuns();
  }, [rootId, refreshRuns, onWaitingCountChange]);
  const projectIdsKey = projects.map((item) => item.id).join("\n");
  const loadOtherRuns = useCallback(async () => {
    const targets = projectIdsKey.split("\n").filter((id) => id && id !== rootId);
    setOtherRuns((previous) => {
      const next: Record<string, OtherProjectRuns> = {};
      for (const id of targets) next[id] = previous[id] ?? { state: "loading" };
      return next;
    });
    await Promise.all(
      targets.map(async (id) => {
        let entry: OtherProjectRuns;
        try {
          const res = await collabService.listRuns(id);
          entry = { state: "ready", items: res.items || [] };
        } catch (err) {
          entry = { state: "error", message: err instanceof Error ? err.message : "读取失败" };
        }
        if (currentRootIdRef.current === id) return;
        setOtherRuns((previous) => (id in previous ? { ...previous, [id]: entry } : previous));
      }),
    );
  }, [projectIdsKey, rootId]);
  // 侧栏展开、当前项目或项目列表变化、页面重新回到前台时刷新其他项目
  useEffect(() => {
    if (!sidebarOpen) return;
    void loadOtherRuns();
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadOtherRuns();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [sidebarOpen, loadOtherRuns]);
  // 其他项目有运行变化时，只更新那一项目的列表
  useEffect(() => {
    if (!latestRunEvent || latestRunEvent.rootId === rootId) return;
    const { rootId: eventRoot, run: incoming } = latestRunEvent;
    if (incoming.mode === "requirement" && incoming.steps[0]?.requirement?.handed_run_id) {
      void loadOtherRuns();
      return;
    }
    setOtherRuns((previous) => {
      const entry = previous[eventRoot];
      if (!entry || entry.state !== "ready") return previous;
      let items = entry.items;
      if (incoming.meeting_run_id) {
        items = items.map((run) =>
          run.id === incoming.meeting_run_id
            ? { ...run, quick_run_id: incoming.id, quick_run_status: incoming.status }
            : run,
        );
      } else if (incoming.status === "deleted") {
        items = items.filter((run) => run.id !== incoming.id);
      } else if (items.some((run) => run.id === incoming.id)) {
        items = items.map((run) => (run.id === incoming.id ? incoming : run));
      } else {
        items = [incoming, ...items];
      }
      return { ...previous, [eventRoot]: { state: "ready", items } };
    });
  }, [latestRunEvent, rootId, loadOtherRuns]);
  // Load selected run detail
  const loadDetail = useCallback(
    async (runId: string) => {
      const targetRootId = rootId;
      if (!targetRootId || currentRootIdRef.current !== targetRootId) return;
      const reqSeq = ++detailRequestSeqRef.current;
      try {
        const res = await collabService.getRunDetail(targetRootId, runId);
        if (detailRequestSeqRef.current !== reqSeq || currentRootIdRef.current !== targetRootId) {
          return;
        }
        setDetail(res);
      } catch (err) {
        if (detailRequestSeqRef.current !== reqSeq || currentRootIdRef.current !== targetRootId) {
          return;
        }
        showToast(err instanceof Error ? err.message : "读取协作详情失败", "error");
      }
    },
    [rootId],
  );
  useEffect(() => {
    setModelsModalMode(null);
  }, [rootId, activeRunId]);
  useEffect(() => {
    if (!activeRunId || activeRunRootRef.current !== rootId) {
      setDetail(null);
      onBindStageSession(null);
      return;
    }
    void loadDetail(activeRunId);
  }, [activeRunId, rootId, loadDetail, onBindStageSession]);
  useEffect(
    () =>
      sessionService.subscribeEvents((event) => {
        if (event.type !== "ws.reconnected" || currentRootIdRef.current !== rootId) return;
        void refreshRuns();
        const runId = activeRunIdRef.current;
        if (runId && activeRunRootRef.current === rootId) void loadDetail(runId);
      }),
    [rootId, loadDetail, refreshRuns],
  );
  // Apply list updates while keeping the linked implementation on the meeting's row.
  useEffect(() => {
    if (!latestRunEvent || latestRunEvent.rootId !== rootId) return;
    const incoming = latestRunEvent.run;
    if (incoming.mode === "requirement" && incoming.steps[0]?.requirement?.handed_run_id) {
      void refreshRuns();
    }
    if (incoming.meeting_run_id) {
      setRuns((previous) =>
        previous.map((run) =>
          run.id === incoming.meeting_run_id
            ? { ...run, quick_run_id: incoming.id, quick_run_status: incoming.status }
            : run,
        ),
      );
      return;
    }
    if (incoming.status === "deleted") {
      setRuns((previous) => previous.filter((run) => run.id !== incoming.id));
      if (activeRunIdRef.current === incoming.id) {
        activeRunRootRef.current = null;
        setActiveRunId(null);
      }
      return;
    }
    setRuns((previous) => {
      const index = previous.findIndex((run) => run.id === incoming.id);
      if (index === -1) return [incoming, ...previous];
      const next = [...previous];
      next[index] = incoming;
      return next;
    });
    if (activeRunIdRef.current === incoming.id) void loadDetail(incoming.id);
  }, [latestRunEvent, rootId, loadDetail, refreshRuns]);
  const selectedRun = useMemo(() => {
    if (!activeRunId || !rootId) return null;
    const eventRun = latestRunEvent?.rootId === rootId ? latestRunEvent.run : undefined;
    let latest: CollabRun | null = null;
    for (const run of [runs.find((item) => item.id === activeRunId), loadedDetail?.run, eventRun]) {
      if (run?.id !== activeRunId || (run.root_id && run.root_id !== rootId) || run.status === "deleted") continue;
      if (!latest || run.updated_at.replace(/Z$/, "") >= latest.updated_at.replace(/Z$/, "")) latest = run;
    }
    return latest;
  }, [activeRunId, loadedDetail, latestRunEvent, runs, rootId]);
  const taskRows = useMemo(() => collabTaskRows(runs), [runs]);
  const sourceRequirement = taskRows.find(({ run }) => run.id === activeRunId)?.requirement;
  const selectedDetail =
    loadedDetail?.run.id === selectedRun?.id && loadedDetail?.run.root_id === selectedRun?.root_id ? loadedDetail : null;
  const meetingDetail = selectedRun?.mode === "group" && selectedDetail?.meeting ? selectedDetail : null;
  const isViewedRun = (runId: string) => activeRunIdRef.current === runId || linkedRunIdRef.current === runId;
  const applyActionDetail = (next: CollabRunDetail) => {
    const apply = (previous: CollabRunDetail | null) =>
      previous?.run.id === next.run.id && previous.run.updated_at.replace(/Z$/, "") > next.run.updated_at.replace(/Z$/, "")
        ? previous
        : next;
    if (linkedRunIdRef.current === next.run.id) setLinkedDetail(apply);
    else if (activeRunIdRef.current === next.run.id) setDetail(apply);
  };
  const openRunFromList = (targetRoot: string, runId: string) => {
    if (targetRoot !== rootId) {
      // 其他项目：先切项目，切换完成后在根变化的副作用里打开这一条
      pendingOpenRef.current = { rootId: targetRoot, runId };
      onSelectProject?.(targetRoot);
      if (isNarrow) setSidebarOpen(false);
      return;
    }
    boundSessionKeyRef.current = "";
    activeRunRootRef.current = rootId;
    closeDocPreview();
    setMeetingTurn(null);
    setActiveRunId(runId);
    setAutoFollow(true);
    setStackedLevel("cards");
    if (isNarrow) setSidebarOpen(false);
  };

  return {
    activeRunId,
    activeRunIdRef,
    activeRunRootRef,
    applyActionDetail,
    autoFollow,
    boundSessionKeyRef,
    closeDocPreview,
    currentRootIdRef,
    docPreview,
    docRequestSeqRef,
    isViewedRun,
    linkedDetail,
    linkedRunIdRef,
    loadDetail,
    loadOtherRuns,
    meetingDetail,
    meetingTurn,
    modelsModalMode,
    openRunFromList,
    otherRuns,
    refreshRuns,
    runs,
    selectedDetail,
    selectedRun,
    selectedStepKey,
    setActiveRunId,
    setAutoFollow,
    setDetail,
    setDocPreview,
    setLinkedDetail,
    setMeetingTurn,
    setModelsModalMode,
    setOtherRuns,
    setRuns,
    setSelectedStepKey,
    sourceRequirement,
    taskRows,
  };
}
