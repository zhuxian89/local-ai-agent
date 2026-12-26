import React, { useState, useRef, useEffect } from "react";
import { type UploadProgress, uploadFiles, isUploadAbortError } from "../../services/upload";
import { type CollabRun, type CollabMemberSlot, collabService } from "../../services/collab";
import { showToast } from "./collabFeedback";
import type { MeetingAction } from "../../services/collabMeeting";
import { formatUploadAttachmentToken } from "../sessionViewerUtils";
import type { useCollabLayout } from "./useCollabLayout";
import type { useCollabRuns } from "./useCollabRuns";
import type { useCollabConversation } from "./useCollabConversation";
import type { useCollabDecisions } from "./useCollabDecisions";
import type { CollabShellProps } from "./collabShellTypes";

type Deps = {
  layoutApi: ReturnType<typeof useCollabLayout>;
  runsApi: ReturnType<typeof useCollabRuns>;
  conversationApi: ReturnType<typeof useCollabConversation>;
  decisionsApi: ReturnType<typeof useCollabDecisions>;
  props: Pick<CollabShellProps, "rootId">;
};

export function useCollabActions({ layoutApi, runsApi, conversationApi, decisionsApi, props }: Deps) {
  const { setStackedLevel } = layoutApi;
  const {
    activeRunIdRef,
    activeRunRootRef,
    applyActionDetail,
    boundSessionKeyRef,
    currentRootIdRef,
    docRequestSeqRef,
    isViewedRun,
    openRunFromList,
    otherRuns,
    refreshRuns,
    runs,
    selectedRun,
    setActiveRunId,
    setAutoFollow,
    setDocPreview,
    setMeetingTurn,
    setOtherRuns,
    setRuns,
  } = runsApi;
  const { currentRun } = conversationApi;
  const { draftKey, setDecisionsDraftByRun } = decisionsApi;
  const { rootId } = props;

  const [keepReportOnClean, setKeepReportOnClean] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [meetingActionsHost, setMeetingActionsHost] = useState<HTMLElement | null>(null);
  const [checkingProgress, setCheckingProgress] = useState(false);
  const [reviewAgainOpenKey, setReviewAgainOpenKey] = useState<string | null>(null);
  const [reviewRequirementOpenKey, setReviewRequirementOpenKey] = useState<string | null>(null);
  const [reviewAgainDrafts, setReviewAgainDrafts] = useState<Record<string, { note?: string; files?: File[] }>>({});
  const [reviewUploadProgress, setReviewUploadProgress] = useState<UploadProgress | null>(null);
  const reviewUploadAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => reviewUploadAbortRef.current?.abort(), [rootId]);
  const reviewDraftKey = `${rootId}/${draftKey}`;
  const reviewDraft = reviewAgainDrafts[reviewDraftKey];
  const reviewFiles = reviewDraft?.files ?? [];
  const updateReviewDraft = (patch: { note?: string; files?: File[] }) => {
    setReviewAgainDrafts((prev) => ({ ...prev, [reviewDraftKey]: { ...prev[reviewDraftKey], ...patch } }));
  };
  const handleUpdateRunMembers = async (targetRun: CollabRun, members: CollabMemberSlot[], resume: boolean) => {
    const targetRootId = targetRun.root_id || rootId;
    if (!targetRootId) return;
    const updated = await collabService.updateRunMembers(targetRootId, targetRun.id, members, resume);
    if (currentRootIdRef.current !== targetRootId) return;
    if (isViewedRun(targetRun.id)) {
      boundSessionKeyRef.current = "";
      applyActionDetail(updated);
    }
    await refreshRuns();
    if (currentRootIdRef.current === targetRootId) {
      showToast(resume ? "已更新模型并继续执行" : "已更新运行模型", "info");
    }
  };
  const handleMeetingAction = async (action: MeetingAction) => {
    if (!selectedRun || selectedRun.mode !== "group" || actionBusy) return;
    setActionBusy(true);
    try {
      const result = await collabService.meetingAction(selectedRun.root_id, selectedRun.id, action);
      if (currentRootIdRef.current !== selectedRun.root_id || activeRunIdRef.current !== selectedRun.id) return;
      applyActionDetail(result);
      if (action.action === "retry_turn") {
        const message =
          result.progress_action === "running"
            ? "该成员仍在执行"
            : result.progress_action === "resumed"
              ? "已继续该成员的发言"
              : result.progress_action === "unchanged"
                ? "该成员已交付"
                : "成员状态已更新";
        showToast(message, "info");
      }
      if (action.action === "implement") {
        setMeetingTurn(null);
        setAutoFollow(true);
        setStackedLevel("cards");
        await refreshRuns();
      }
    } finally {
      setActionBusy(false);
    }
  };
  const handleMeetingControl = async (action: "pause" | "continue") => {
    if (!selectedRun || actionBusy) return;
    setActionBusy(true);
    try {
      const method = action === "pause" ? collabService.pauseRun : collabService.continueRun;
      const next = await method(selectedRun.root_id, selectedRun.id);
      if (currentRootIdRef.current === selectedRun.root_id) applyActionDetail(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "更新会议进度失败", "error");
    } finally {
      setActionBusy(false);
    }
  };
  const handleMeetingCleanup = async (planDoc: string) => {
    if (!selectedRun || actionBusy) return;
    setActionBusy(true);
    try {
      const next = await collabService.cleanupDocs(selectedRun.root_id, selectedRun.id, [planDoc]);
      if (currentRootIdRef.current === selectedRun.root_id) applyActionDetail(next.detail);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "清理会议文档失败", "error");
    } finally {
      setActionBusy(false);
    }
  };
  const handleOpenDoc = async (e: React.MouseEvent | null, docRelPath?: string, runId = currentRun?.id) => {
    e?.stopPropagation();
    const targetRootId = rootId;
    if (!targetRootId || !runId || !docRelPath) return;
    const targetRunId = runId;
    const prefix = `.mindfs/runs/${targetRunId}/`;
    const docName = docRelPath.startsWith(prefix) ? docRelPath.slice(prefix.length) : docRelPath;
    const reqSeq = ++docRequestSeqRef.current;
    try {
      const res = await collabService.readRunDoc(targetRootId, targetRunId, docName);
      if (docRequestSeqRef.current !== reqSeq || currentRootIdRef.current !== targetRootId || !isViewedRun(targetRunId)) {
        return;
      }
      setDocPreview({
        ...res,
        rootId: targetRootId,
        runId: targetRunId,
      });
    } catch {
      if (docRequestSeqRef.current !== reqSeq || currentRootIdRef.current !== targetRootId || !isViewedRun(targetRunId)) {
        return;
      }
      showToast(`文档 ${docName} 尚未生成或已被清理`, "info");
    }
  };
  const handlePause = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const targetRootId = rootId;
    if (!targetRootId || !currentRun || actionBusy) return;
    const targetRunId = currentRun.id;
    setActionBusy(true);
    try {
      const res = await collabService.pauseRun(targetRootId, targetRunId);
      if (currentRootIdRef.current !== targetRootId) return;
      if (isViewedRun(targetRunId)) {
        applyActionDetail(res);
      }
      await refreshRuns();
    } catch (err) {
      if (currentRootIdRef.current === targetRootId) {
        showToast(err instanceof Error ? err.message : "暂停失败", "error");
      }
    } finally {
      setActionBusy(false);
    }
  };
  const handleCheckProgress = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const targetRootId = rootId;
    if (!targetRootId || !currentRun || actionBusy) return;
    const targetRunId = currentRun.id;
    setActionBusy(true);
    setCheckingProgress(true);
    try {
      const res = await collabService.continueRun(targetRootId, targetRunId);
      if (currentRootIdRef.current !== targetRootId) return;
      if (isViewedRun(targetRunId)) {
        applyActionDetail(res);
        setAutoFollow(true);
        const nextStep = res.run.steps.find((step) => step.key === res.run.current_step);
        const message =
          res.run.status === "completed"
            ? "本轮已完成"
            : res.progress_action === "waiting_for_decisions"
              ? "请先在当前卡片提交裁决"
              : res.progress_action === "running"
                ? `后台正在执行「${nextStep?.title || "当前步骤"}」`
                : res.progress_action === "resumed"
                  ? `已继续「${nextStep?.title || "当前步骤"}」`
                  : "已同步最新进度";
        showToast(message, "info");
      }
      await refreshRuns();
    } catch (err) {
      if (currentRootIdRef.current === targetRootId) {
        showToast(err instanceof Error ? err.message : "检查进度失败", "error");
      }
    } finally {
      setCheckingProgress(false);
      setActionBusy(false);
    }
  };
  const handleReviewRequirement = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!rootId || !currentRun || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await collabService.startReReviewRequirement(rootId, currentRun.id, currentRun.round || 0);
      openRunFromList(rootId, res.run.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "无法开始确认需求", "error");
    } finally {
      setActionBusy(false);
    }
  };
  const handleReviewAgain = async (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    const targetRootId = rootId;
    if (!targetRootId || !currentRun || actionBusy) return;
    const targetRunId = currentRun.id;
    const targetRound = currentRun.round || 0;
    const roundKey = reviewDraftKey;
    setActionBusy(true);
    try {
      let attachmentTokens: string[] = [];
      if (reviewFiles.length > 0) {
        const abort = new AbortController();
        reviewUploadAbortRef.current = abort;
        const uploaded = await uploadFiles({
          rootId: targetRootId,
          files: reviewFiles,
          onProgress: setReviewUploadProgress,
          signal: abort.signal,
        });
        setReviewUploadProgress(null);
        if (abort.signal.aborted || currentRootIdRef.current !== targetRootId) return;
        attachmentTokens = uploaded.map((file) => formatUploadAttachmentToken(file.agent_path || file.path));
      }
      const note = [reviewDraft?.note?.trim(), ...attachmentTokens].filter(Boolean).join("\n");
      const res = await collabService.reviewAgain(targetRootId, targetRunId, targetRound, note);
      setReviewAgainOpenKey((prev) => (prev === roundKey ? null : prev));
      setReviewAgainDrafts((prev) => {
        if (!(roundKey in prev)) return prev;
        const next = { ...prev };
        delete next[roundKey];
        return next;
      });
      if (currentRootIdRef.current !== targetRootId) return;
      if (isViewedRun(targetRunId)) {
        applyActionDetail(res);
        setAutoFollow(true);
      }
      await refreshRuns();
    } catch (err) {
      if (!isUploadAbortError(err) && currentRootIdRef.current === targetRootId) {
        showToast(err instanceof Error ? err.message : "发起再审失败", "error");
      }
    } finally {
      reviewUploadAbortRef.current = null;
      setReviewUploadProgress(null);
      setActionBusy(false);
    }
  };
  const handleCleanupDocs = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const targetRootId = rootId;
    if (!targetRootId || !currentRun || actionBusy) return;
    const targetRunId = currentRun.id;
    setActionBusy(true);
    try {
      const report = currentRun.steps.find((step) => step.key === "fix_test")?.doc_path;
      const keep = keepReportOnClean && report ? [report.slice(`.mindfs/runs/${targetRunId}/`.length)] : [];
      const res = await collabService.cleanupDocs(targetRootId, targetRunId, keep);
      if (currentRootIdRef.current !== targetRootId) return;
      if (isViewedRun(targetRunId)) {
        applyActionDetail(res.detail);
      }
      showToast(keepReportOnClean ? "已清理中间过程文档，保留最终报告" : "已清理本次全部过程文档", "info");
    } catch (err) {
      if (currentRootIdRef.current === targetRootId) {
        showToast(err instanceof Error ? err.message : "清理文档失败", "error");
      }
    } finally {
      setActionBusy(false);
    }
  };
  const handleDeleteRun = async (runId: string) => {
    const targetRootId = rootId;
    if (!targetRootId) return;
    try {
      await collabService.deleteRun(targetRootId, runId);
      setDecisionsDraftByRun((prev) => {
        if (!prev[runId]) return prev;
        const next = { ...prev };
        delete next[runId];
        return next;
      });
      setReviewAgainDrafts((prev) => {
        const prefix = `${targetRootId}/${runId}:`;
        if (!Object.keys(prev).some((k) => k.startsWith(prefix))) return prev;
        const next = { ...prev };
        for (const k of Object.keys(next)) {
          if (k.startsWith(prefix)) delete next[k];
        }
        return next;
      });
      if (currentRootIdRef.current !== targetRootId) return;
      setRuns((prev) => prev.filter((r) => r.id !== runId));
      if (activeRunIdRef.current === runId) {
        activeRunRootRef.current = null;
        docRequestSeqRef.current += 1;
        setDocPreview(null);
        setActiveRunId(null);
      }
      await refreshRuns();
    } catch (err) {
      if (currentRootIdRef.current === targetRootId) {
        showToast(err instanceof Error ? err.message : "删除失败", "error");
      }
      throw err;
    }
  };
  const [pendingDeleteRun, setPendingDeleteRun] = useState<{
    rootId: string;
    runId: string;
    title: string;
    mode?: CollabRun["mode"];
  } | null>(null);
  const [deletingRun, setDeletingRun] = useState(false);
  const requestDeleteRunFromList = (event: React.MouseEvent, targetRoot: string, runId: string) => {
    event.stopPropagation();
    const list = targetRoot === rootId ? runs : otherRuns[targetRoot]?.state === "ready" ? otherRuns[targetRoot].items : [];
    const target = list.find((run) => run.id === runId);
    setPendingDeleteRun({
      rootId: targetRoot,
      runId,
      title: target?.title || runId,
      mode: target?.mode,
    });
  };
  const confirmDeleteRun = async () => {
    if (!pendingDeleteRun || deletingRun) return;
    const { rootId: targetRoot, runId } = pendingDeleteRun;
    setDeletingRun(true);
    try {
      if (targetRoot === rootId) {
        await handleDeleteRun(runId);
      } else {
        await collabService.deleteRun(targetRoot, runId);
        setOtherRuns((previous) => {
          const entry = previous[targetRoot];
          if (!entry || entry.state !== "ready") return previous;
          return {
            ...previous,
            [targetRoot]: { state: "ready", items: entry.items.filter((run) => run.id !== runId) },
          };
        });
      }
      setPendingDeleteRun(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除记录失败", "error");
    } finally {
      setDeletingRun(false);
    }
  };

  return {
    actionBusy,
    checkingProgress,
    confirmDeleteRun,
    deletingRun,
    handleCheckProgress,
    handleCleanupDocs,
    handleMeetingAction,
    handleMeetingCleanup,
    handleMeetingControl,
    handleOpenDoc,
    handlePause,
    handleReviewAgain,
    handleReviewRequirement,
    handleUpdateRunMembers,
    keepReportOnClean,
    meetingActionsHost,
    pendingDeleteRun,
    requestDeleteRunFromList,
    reviewAgainOpenKey,
    reviewDraft,
    reviewDraftKey,
    reviewFiles,
    reviewRequirementOpenKey,
    reviewUploadAbortRef,
    reviewUploadProgress,
    setKeepReportOnClean,
    setMeetingActionsHost,
    setPendingDeleteRun,
    setReviewAgainOpenKey,
    setReviewRequirementOpenKey,
    updateReviewDraft,
  };
}
