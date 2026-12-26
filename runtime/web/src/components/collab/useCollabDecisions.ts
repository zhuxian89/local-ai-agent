import { useState, useMemo, useEffect } from "react";
import type { MeetingDecision } from "../../services/collabMeeting";
import { type QuickDecisionDraft } from "./QuickDecisions";
import { type CollabItemDecision, collabService } from "../../services/collab";
import { showToast } from "./collabFeedback";
import type { useCollabRuns } from "./useCollabRuns";
import type { useCollabConversation } from "./useCollabConversation";
import type { CollabShellProps } from "./collabShellTypes";

type Deps = {
  runsApi: ReturnType<typeof useCollabRuns>;
  conversationApi: ReturnType<typeof useCollabConversation>;
  props: Pick<CollabShellProps, "rootId">;
};

export function useCollabDecisions({ runsApi, conversationApi, props }: Deps) {
  const { applyActionDetail, currentRootIdRef, isViewedRun, refreshRuns, setAutoFollow } = runsApi;
  const { currentRun, detail } = conversationApi;
  const { rootId } = props;

  const [meetingDecisions, setMeetingDecisions] = useState<Record<string, Record<string, MeetingDecision>>>({});
  // Dispute decisions state (strictly scoped per runId so switching runs never leaks choices)
  const [decisionsDraftByRun, setDecisionsDraftByRun] = useState<Record<string, Record<string, QuickDecisionDraft>>>({});
  const [quickDecisionsModal, setQuickDecisionsModal] = useState<false | "edit" | "view">(false);
  const [submittingDecisions, setSubmittingDecisions] = useState(false);
  const draftKey = currentRun ? `${currentRun.id}:${currentRun.round ?? 0}` : "";
  const currentRunDraft = useMemo(() => decisionsDraftByRun[draftKey] || {}, [draftKey, decisionsDraftByRun]);
  useEffect(() => {
    setQuickDecisionsModal(false);
  }, [draftKey]);
  const disputedItems = useMemo(
    () =>
      detail?.run?.id === currentRun?.id
        ? (detail?.review_items || []).filter((it) => it.primary_status === "disputed")
        : [],
    [detail, currentRun?.id],
  );
  const allDisputesDecided = useMemo(() => {
    if (disputedItems.length === 0) return false;
    return disputedItems.every((it) => {
      const d = currentRunDraft[it.item_id];
      if (!d) return false;
      if (d.decision === "custom" && !d.note.trim()) return false;
      return true;
    });
  }, [disputedItems, currentRunDraft]);
  const decidedCount = useMemo(
    () =>
      disputedItems.filter((it) => {
        const d = currentRunDraft[it.item_id];
        return d && (d.decision !== "custom" || d.note.trim() !== "");
      }).length,
    [disputedItems, currentRunDraft],
  );
  const handleSubmitDecisions = async () => {
    const targetRootId = rootId;
    if (!targetRootId || !currentRun || !allDisputesDecided || submittingDecisions) return;
    const targetRunId = currentRun.id;
    const runDraft = currentRunDraft;
    setSubmittingDecisions(true);
    try {
      const list: CollabItemDecision[] = disputedItems.map((it) => ({
        item_id: it.item_id,
        decision: runDraft[it.item_id].decision,
        note: runDraft[it.item_id].note,
      }));
      const updated = await collabService.submitDecisions(targetRootId, targetRunId, list, currentRun.round);
      setDecisionsDraftByRun((prev) => {
        const next = { ...prev };
        delete next[draftKey];
        return next;
      });
      setQuickDecisionsModal(false);
      if (currentRootIdRef.current !== targetRootId) return;
      if (isViewedRun(targetRunId)) {
        applyActionDetail(updated);
        setAutoFollow(true);
      }
      await refreshRuns();
      if (currentRootIdRef.current === targetRootId) {
        showToast("已提交裁决，进入最终修改与测试", "info");
      }
    } catch (err) {
      if (currentRootIdRef.current === targetRootId) {
        showToast(err instanceof Error ? err.message : "提交裁决失败", "error");
      }
    } finally {
      setSubmittingDecisions(false);
    }
  };
  const verifiedCitationsCount = (detail?.review_items || []).filter((it) => it.citation_verified).length;
  const unverifiedCitationsCount = (detail?.review_items?.length || 0) - verifiedCitationsCount;

  return {
    currentRunDraft,
    decidedCount,
    disputedItems,
    draftKey,
    handleSubmitDecisions,
    meetingDecisions,
    quickDecisionsModal,
    setDecisionsDraftByRun,
    setMeetingDecisions,
    setQuickDecisionsModal,
    submittingDecisions,
    unverifiedCitationsCount,
    verifiedCitationsCount,
  };
}
