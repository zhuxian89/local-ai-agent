import { useRef, useEffect, useCallback, useMemo } from "react";
import { collabService, type CollabStepCard, type CollabRun } from "../../services/collab";
import { showToast } from "./collabFeedback";
import { sessionService } from "../../services/session";
import { meetingMemberAlias } from "./meetingDisplay";
import { meetingTurnModel, resolveCollabModelInfo } from "./collabModelDisplay";
import type { useCollabLayout } from "./useCollabLayout";
import type { useCollabRuns } from "./useCollabRuns";
import type { CollabShellProps } from "./collabShellTypes";

type Deps = {
  layoutApi: ReturnType<typeof useCollabLayout>;
  runsApi: ReturnType<typeof useCollabRuns>;
  props: Pick<CollabShellProps, "agents" | "conversationSessionKey" | "latestRunEvent" | "onBindStageSession" | "rootId">;
};

export function useCollabConversation({ layoutApi, runsApi, props }: Deps) {
  const { setDetailCollapsed } = layoutApi;
  const {
    activeRunRootRef,
    autoFollow,
    boundSessionKeyRef,
    currentRootIdRef,
    linkedDetail,
    linkedRunIdRef,
    meetingDetail,
    meetingTurn,
    selectedDetail,
    selectedRun,
    selectedStepKey,
    setLinkedDetail,
    setSelectedStepKey,
  } = runsApi;
  const { agents, conversationSessionKey, latestRunEvent, onBindStageSession, rootId } = props;

  const cardsScrollRef = useRef<HTMLDivElement>(null);
  const cardsScrollTopRef = useRef(0);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const linkedRunId = selectedRun?.quick_run_id || meetingDetail?.meeting?.quick_run_id;
  linkedRunIdRef.current = linkedRunId;
  const selectedMode = selectedRun?.mode;
  useEffect(() => {
    if (selectedMode === "group") setDetailCollapsed(!linkedRunId);
  }, [selectedRun?.id, selectedMode, linkedRunId]);
  const loadLinkedDetail = useCallback(async () => {
    if (!rootId || !linkedRunId) return;
    try {
      const next = await collabService.getRunDetail(rootId, linkedRunId);
      if (linkedRunIdRef.current === linkedRunId && currentRootIdRef.current === rootId) {
        setLinkedDetail((previous) =>
          previous?.run.id === next.run.id &&
          previous.run.updated_at.replace(/Z$/, "") > next.run.updated_at.replace(/Z$/, "")
            ? previous
            : next,
        );
      }
    } catch (err) {
      if (linkedRunIdRef.current === linkedRunId)
        showToast(err instanceof Error ? err.message : "读取实现进度失败", "error");
    }
  }, [linkedRunId, rootId]);
  useEffect(() => {
    void loadLinkedDetail();
  }, [loadLinkedDetail]);
  useEffect(() => {
    if (linkedRunId && latestRunEvent?.rootId === rootId && latestRunEvent.run.id === linkedRunId) void loadLinkedDetail();
  }, [linkedRunId, latestRunEvent, loadLinkedDetail, rootId]);
  useEffect(
    () =>
      sessionService.subscribeEvents((event) => {
        if (event.type === "ws.reconnected") void loadLinkedDetail();
      }),
    [loadLinkedDetail],
  );
  const linked = linkedDetail?.run.id === linkedRunId && linkedDetail?.run.root_id === rootId ? linkedDetail : null;
  const linkedEvent =
    linkedRunId && latestRunEvent?.rootId === rootId && latestRunEvent.run.id === linkedRunId ? latestRunEvent.run : null;
  const currentRun = linked
    ? linkedEvent && linkedEvent.updated_at.replace(/Z$/, "") > linked.run.updated_at.replace(/Z$/, "")
      ? linkedEvent
      : linked.run
    : selectedRun;
  const baseDetail = linked || selectedDetail;
  const detail = baseDetail?.run.round === currentRun?.round ? baseDetail : null;
  const activeStepKey = currentRun?.current_step === "done" ? "fix_test" : currentRun?.current_step || "impl";
  const focusedMeetingTurn =
    meetingTurn?.runId === selectedRun?.id
      ? meetingDetail?.meeting?.rounds.flatMap((round) => round.turns).find((turn) => turn.id === meetingTurn?.turnId)
      : undefined;
  const focusedMemberIndex =
    selectedRun?.snapshot.members.findIndex((member) => member.slot_id === focusedMeetingTurn?.slot_id) ?? -1;
  const focusedMember = selectedRun?.snapshot.members[focusedMemberIndex];
  const meetingSessionStep = useMemo<CollabStepCard | null>(
    () =>
      focusedMeetingTurn && focusedMember
        ? {
            key: focusedMeetingTurn.id,
            title: meetingMemberAlias(focusedMemberIndex),
            role: "member",
            ...meetingTurnModel(focusedMeetingTurn, focusedMember),
            effort:
              focusedMeetingTurn.status === "running" || focusedMeetingTurn.status === "delivering"
                ? focusedMember.effort
                : undefined,
            read_only: !focusedMember.permission_mode,
            session_key: focusedMeetingTurn.session_key,
            status: focusedMeetingTurn.status === "delivering" ? "running" : focusedMeetingTurn.status,
          }
        : null,
    [focusedMeetingTurn, focusedMember, focusedMemberIndex],
  );
  // Resolve which step's session_key should drive the right-hand SessionViewer & ActionBar
  const resolveSessionStepForCard = useCallback((run: CollabRun | null, stepKey: string): CollabStepCard | null => {
    if (!run?.steps?.length) return null;
    const target = run.steps.find((s) => s.key === stepKey);
    if (target?.session_key) return target;
    // When paused on Card 4 (Author Dispute Decisions), show Step 3 (Primary Response) or Step 2 (Review) conversation!
    if (stepKey === "decisions") {
      return (
        run.steps.find((s) => s.key === "response" && s.session_key) ||
        run.steps.find((s) => s.key === "review" && s.session_key) ||
        null
      );
    }
    for (let i = run.steps.length - 1; i >= 0; i--) {
      if (run.steps[i].session_key) return run.steps[i];
    }
    return null;
  }, []);
  // Auto-follow active step & bind right-hand conversation
  useEffect(() => {
    if (
      !currentRun ||
      !rootId ||
      activeRunRootRef.current !== rootId ||
      (currentRun.root_id && currentRun.root_id !== rootId)
    ) {
      return;
    }
    const targetStep = autoFollow ? activeStepKey : selectedStepKey;
    if (currentRun.mode === "quick" && autoFollow && selectedStepKey !== activeStepKey) {
      setSelectedStepKey(activeStepKey);
    }
    if (autoFollow) {
      const el = cardRefs.current[activeStepKey];
      if (el) {
        cardsScrollTopRef.current = cardsScrollRef.current?.scrollTop ?? 0;
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
    const sessionStep = meetingSessionStep || resolveSessionStepForCard(currentRun, targetStep);
    if (sessionStep?.session_key && rootId) {
      const nextKey = `${rootId}::${sessionStep.session_key}`;
      if (boundSessionKeyRef.current !== nextKey) {
        boundSessionKeyRef.current = nextKey;
        onBindStageSession({
          key: sessionStep.session_key,
          session_key: sessionStep.session_key,
          root_id: rootId,
          type: "chat",
          name: `${sessionStep.title} · ${currentRun.title}`,
          agent: sessionStep.agent || "",
          model: sessionStep.model || "",
          effort: sessionStep.effort || "",
          fast_service: sessionStep.requirement?.fast_service,
          context_limit: sessionStep.requirement?.context_limit,
          source: sessionStep.read_only ? "collab_review" : "collab_stage",
        });
      }
    }
  }, [
    currentRun,
    meetingSessionStep,
    activeStepKey,
    selectedStepKey,
    autoFollow,
    rootId,
    resolveSessionStepForCard,
    onBindStageSession,
  ]);
  const viewedStepKey = autoFollow ? activeStepKey : selectedStepKey;
  const viewedQuickStep = meetingSessionStep ? undefined : currentRun?.steps.find((step) => step.key === viewedStepKey);
  const selectedSessionStep = meetingSessionStep || resolveSessionStepForCard(currentRun, viewedStepKey);
  const hasBoundConversation =
    !!selectedSessionStep?.session_key && conversationSessionKey === selectedSessionStep.session_key;
  const selectedSessionModel = selectedSessionStep?.agent
    ? resolveCollabModelInfo(selectedSessionStep.agent, selectedSessionStep.model, agents, undefined, {
        resolveDefaultFromAgent: false,
      })
    : null;

  return {
    activeStepKey,
    cardRefs,
    cardsScrollRef,
    cardsScrollTopRef,
    currentRun,
    detail,
    focusedMeetingTurn,
    hasBoundConversation,
    linked,
    linkedRunId,
    selectedMode,
    selectedSessionModel,
    selectedSessionStep,
    viewedQuickStep,
  };
}
