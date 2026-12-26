import type { ComponentProps } from "react";
import type { CollabTemplateModal } from "./CollabTemplateModal";
import { useState, useReducer, useRef, useEffect, useCallback, useMemo } from "react";
import {
  type CollabMode,
  type CollabMemberSlot,
  type CollabTemplateWithAvailability,
  type CollabSkillSummary,
  collabService,
} from "../../services/collab";
import type { AgentStatus } from "../../services/agents";
import { defaultCollabMembers } from "./MeetingMemberSettings";
import { showToast } from "./collabFeedback";
import { filterVisibleSkillPaths } from "./collabSkillGrouping";
import { checkLocalSlotAvailability, normalizeSlotAfterAgentChange, normalizeSlotForSubmission } from "./collabModelDisplay";
import { uploadFiles, isUploadAbortError } from "../../services/upload";
import { formatUploadAttachmentToken } from "../sessionViewerUtils";
import type { useCollabLayout } from "./useCollabLayout";
import type { useCollabAttachments } from "./useCollabAttachments";
import type { useCollabRuns } from "./useCollabRuns";
import type { CollabShellProps } from "./collabShellTypes";

type Deps = {
  layoutApi: ReturnType<typeof useCollabLayout>;
  attachmentsApi: ReturnType<typeof useCollabAttachments>;
  runsApi: ReturnType<typeof useCollabRuns>;
  props: Pick<CollabShellProps, "agents" | "remotePhone" | "rootId">;
};

export function useCollabDraft({ layoutApi, attachmentsApi, runsApi, props }: Deps) {
  const { setStackedLevel } = layoutApi;
  const {
    clearPendingAttachments,
    pendingAttachments,
    setStartingRun,
    setTaskPrompt,
    setUploadProgress,
    startingRun,
    taskPrompt,
    uploadAbortRef,
  } = attachmentsApi;
  const {
    activeRunId,
    activeRunRootRef,
    currentRootIdRef,
    docRequestSeqRef,
    refreshRuns,
    selectedRun,
    setActiveRunId,
    setAutoFollow,
    setDetail,
    setDocPreview,
    setMeetingTurn,
  } = runsApi;
  const { agents, remotePhone, rootId } = props;

  const [draftMode, setDraftMode] = useState<CollabMode>("quick");
  const [requirementOverrides, setRequirementOverrides] = useState<Partial<Record<CollabMode, CollabMemberSlot>>>({});
  const [understand, setUnderstand] = useState({ quick: false, group: true });
  const [readyMode, setReadyMode] = useState<CollabMode | null>(null);
  const [templateError, setTemplateError] = useState("");
  const [templateAttempt, retryTemplates] = useReducer((n: number) => n + 1, 0);
  const draftModeRef = useRef(draftMode);
  draftModeRef.current = draftMode;
  const [quickTemplates, setQuickTemplates] = useState<CollabTemplateWithAvailability[]>([]);
  const [meetingAuthor, setMeetingAuthor] = useState("");
  const [templates, setTemplates] = useState<CollabTemplateWithAvailability[]>([]);
  const [skills, setSkills] = useState<CollabSkillSummary[]>([]);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  useEffect(() => {
    if (!activeRunId) {
      setUnderstand({ quick: false, group: true });
      setRequirementOverrides({});
    }
  }, [activeRunId, rootId]);
  // Setup composer state (when activeRunId === null)
  const [appliedTemplateId, setAppliedTemplateId] = useState<string>("");
  const [draftMembers, setDraftMembers] = useState<CollabMemberSlot[]>([]);
  const [draftSkills, setDraftSkills] = useState<string[]>([]);
  const [skillsExpanded, setSkillsExpanded] = useState(false);
  const [saveAsName, setSaveAsName] = useState("");
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const refreshTemplates = useCallback(async () => {
    const mode = draftMode;
    const res = await collabService.listTemplates(mode);
    const list = (res.items || []).filter((item) => item.mode === mode);
    if (draftModeRef.current !== mode) return list;
    setTemplates(list);
    if (mode === "quick") setQuickTemplates(list);
    setSkills(res.skills || []);
    return list;
  }, [draftMode]);
  const loadModeTemplates = useCallback(async (mode: CollabMode) => {
    const res = await collabService.listTemplates(mode);
    return (res.items || []).filter((item) => item.mode === mode);
  }, []);
  // 在模板弹窗里选了另一个模式的模板：模式切换后的首次载入里套用它，而不是默认模板。
  const pendingTemplateRef = useRef<{ mode: CollabMode; tpl: CollabTemplateWithAvailability } | null>(null);
  const applyTemplateToDraft = useCallback(
    (tpl: CollabTemplateWithAvailability | undefined, agentList: AgentStatus[]) => {
      const members =
        tpl?.members.map((member) => ({ ...member })) || defaultCollabMembers(agentList, draftMode === "group");
      setAppliedTemplateId(tpl?.id || "");
      setDraftMembers(members);
      setDraftSkills([...(tpl?.skill_paths || [])]);
      setMeetingAuthor(tpl?.final_author_slot_id || members[0]?.slot_id || "");
    },
    [draftMode],
  );
  useEffect(() => {
    let canceled = false;
    setTemplateError("");
    void refreshTemplates()
      .then((list) => {
        if (!canceled) {
          const pending = pendingTemplateRef.current;
          if (pending && pending.mode === draftMode) {
            pendingTemplateRef.current = null;
            applyTemplateToDraft(list.find((item) => item.id === pending.tpl.id) || pending.tpl, agents);
          } else {
            applyTemplateToDraft(list.find((item) => item.is_default) || list[0], agents);
          }
          setReadyMode(draftMode);
        }
      })
      .catch((error) => {
        if (!canceled) setTemplateError(error instanceof Error ? error.message : String(error));
      });
    return () => {
      canceled = true;
    };
  }, [refreshTemplates, applyTemplateToDraft, draftMode, templateAttempt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (draftMembers.length === 0 && agents.length > 0) {
      const def = templates.find((item) => item.is_default) || templates[0];
      applyTemplateToDraft(def, agents);
    }
  }, [agents, draftMembers.length, templates, applyTemplateToDraft]);
  const switchDraftMode = (mode: CollabMode) => {
    if (mode === draftMode) return;
    setDraftMode(mode);
    setReadyMode(null);
    setTemplates([]);
    setAppliedTemplateId("");
    setSaveAsOpen(false);
    const members = defaultCollabMembers(agents, mode === "group");
    setDraftMembers(members);
    setMeetingAuthor(members[0].slot_id);
    setDraftSkills([]);
  };
  useEffect(() => {
    if (selectedRun?.mode !== "group") return;
    if (quickTemplates.length === 0 && draftMode === "group") {
      void loadModeTemplates("quick")
        .then(setQuickTemplates)
        .catch((err) => {
          showToast(err instanceof Error ? err.message : "读取快速协作模板失败", "error");
        });
    }
  }, [selectedRun?.id, selectedRun?.mode, draftMode, quickTemplates.length, loadModeTemplates]);
  // Check if draft slots/skills differ from the applied template
  const appliedTemplate = useMemo(() => templates.find((t) => t.id === appliedTemplateId), [templates, appliedTemplateId]);
  const meetingRounds = appliedTemplate?.max_rounds || 3;
  const phoneMeetingDraft = remotePhone && draftMode === "group";
  const isTemplateModified = useMemo(() => {
    if (!appliedTemplate) return false;
    const normalizeSkills = (paths: string[]) =>
      (skills.length > 0 ? filterVisibleSkillPaths(paths, skills) : [...paths]).sort();
    const snapA = JSON.stringify({
      m: appliedTemplate.members.map((x) => ({
        role: x.role,
        agent: x.agent,
        model: x.model || "",
        effort: x.effort || "",
        fast_service: x.fast_service || "",
        permission_mode: x.permission_mode || "",
      })),
      s: normalizeSkills(appliedTemplate.skill_paths || []),
    });
    const snapB = JSON.stringify({
      m: draftMembers.map((x) => ({
        role: x.role,
        agent: x.agent,
        model: x.model || "",
        effort: x.effort || "",
        fast_service: x.fast_service || "",
        permission_mode: x.permission_mode || "",
      })),
      s: normalizeSkills(draftSkills),
    });
    return snapA !== snapB || (draftMode === "group" && meetingAuthor !== appliedTemplate.final_author_slot_id);
  }, [appliedTemplate, draftMembers, draftSkills, skills, draftMode, meetingAuthor]);
  const slotChecks = useMemo(
    () => draftMembers.map((m) => ({ slot: m, ...checkLocalSlotAvailability(m, agents) })),
    [draftMembers, agents],
  );
  const requirementSlot =
    requirementOverrides[draftMode] ??
    draftMembers.find((member) => (draftMode === "quick" ? member.role === "reviewer" : member.slot_id === meetingAuthor));
  const requirementUnavailable =
    understand[draftMode] && requirementSlot
      ? checkLocalSlotAvailability({ ...requirementSlot, permission_mode: undefined }, agents).reason
      : undefined;
  const anySlotUnavailable = slotChecks.some((c) => !c.available) || !!requirementUnavailable;
  const selectRequirementModel = (slot: CollabMemberSlot) =>
    setRequirementOverrides((previous) => ({ ...previous, [draftMode]: slot }));
  const handleUpdateDraftSlot = (role: "primary" | "reviewer", patch: Partial<CollabMemberSlot>) => {
    setDraftMembers((prev) => prev.map((m) => (m.role === role ? { ...m, ...patch } : m)));
  };
  const handleChangeDraftAgent = (role: "primary" | "reviewer", nextAgent: string, nextModel?: string) => {
    setDraftMembers((prev) =>
      prev.map((m) => (m.role === role ? normalizeSlotAfterAgentChange(m, nextAgent, nextModel, agents) : m)),
    );
  };
  const handleSaveTemplateAction = async (overwrite: boolean) => {
    try {
      const normalizedMembers = draftMembers.map((slot) => normalizeSlotForSubmission(slot, agents));
      const normalizedSkillPaths = skills.length > 0 ? filterVisibleSkillPaths(draftSkills, skills) : draftSkills;
      if (overwrite && appliedTemplate) {
        const saved = await collabService.saveTemplate({
          id: appliedTemplate.id,
          name: appliedTemplate.name,
          mode: draftMode,
          ...(draftMode === "group"
            ? { final_author_slot_id: meetingAuthor, max_rounds: meetingRounds, topic_mode: "multi" }
            : {}),
          is_default: appliedTemplate.is_default,
          members: normalizedMembers,
          skill_paths: normalizedSkillPaths,
        });
        await refreshTemplates();
        applyTemplateToDraft(saved, agents);
        showToast("已覆盖更新全局模板", "info");
        return;
      }
      if (!saveAsName.trim()) {
        showToast("请输入新模板名称", "error");
        return;
      }
      const saved = await collabService.saveTemplate({
        name: saveAsName.trim(),
        mode: draftMode,
        ...(draftMode === "group"
          ? { final_author_slot_id: meetingAuthor, max_rounds: meetingRounds, topic_mode: "multi" }
          : {}),
        is_default: templates.length === 0,
        members: normalizedMembers,
        skill_paths: normalizedSkillPaths,
      });
      await refreshTemplates();
      applyTemplateToDraft(saved, agents);
      setSaveAsOpen(false);
      setSaveAsName("");
      showToast("已保存为新全局模板", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存模板失败", "error");
    }
  };
  const canStartRun =
    readyMode === draftMode &&
    Boolean(rootId) &&
    (Boolean(taskPrompt.trim()) || pendingAttachments.length > 0) &&
    !anySlotUnavailable &&
    !startingRun;
  const handleStartRun = async () => {
    const targetRootId = rootId;
    if (!targetRootId) {
      showToast("请先选择项目目录", "error");
      return;
    }
    const trimmedPrompt = taskPrompt.trim();
    if (!canStartRun) {
      return;
    }
    setStartingRun(true);
    setUploadProgress(null);
    try {
      let attachmentTokens = "";
      if (pendingAttachments.length > 0) {
        const uploadAbort = new AbortController();
        uploadAbortRef.current = uploadAbort;
        const uploaded = await uploadFiles({
          rootId: targetRootId,
          files: pendingAttachments.map((attachment) => attachment.file),
          onProgress: setUploadProgress,
          signal: uploadAbort.signal,
        });
        uploadAbortRef.current = null;
        setUploadProgress(null);
        if (currentRootIdRef.current !== targetRootId) return;
        attachmentTokens = uploaded
          .map((file) => formatUploadAttachmentToken(file.agent_path || file.path))
          .filter(Boolean)
          .join("\n");
      }
      const finalTaskPrompt = [trimmedPrompt, attachmentTokens].filter(Boolean).join("\n");
      if (!finalTaskPrompt) return;
      const resolvedMembers = draftMembers.map((slot) => normalizeSlotForSubmission(slot, agents));
      const requirementModel = requirementSlot && normalizeSlotForSubmission(requirementSlot, agents);
      const created = await collabService.startQuickRun({
        ...(understand[draftMode]
          ? {
              understand_requirement: true,
              requirement_model: requirementModel && {
                agent: requirementModel.agent,
                model: requirementModel.model,
                effort: requirementModel.effort,
                fast_service: requirementModel.fast_service,
              },
            }
          : {}),
        ...(draftMode === "group"
          ? { mode: draftMode, final_author_slot_id: meetingAuthor, max_rounds: meetingRounds, topic_mode: "multi" }
          : {}),
        root_id: targetRootId,
        task_prompt: finalTaskPrompt,
        template_id: appliedTemplate?.id || "",
        template_name: appliedTemplate?.name || "",
        members: resolvedMembers,
        skill_paths: skills.length > 0 ? filterVisibleSkillPaths(draftSkills, skills) : draftSkills,
      });
      setTaskPrompt("");
      clearPendingAttachments();
      if (currentRootIdRef.current !== targetRootId) return;
      docRequestSeqRef.current += 1;
      setDocPreview(null);
      setAutoFollow(true);
      setMeetingTurn(null);
      setStackedLevel("cards");
      activeRunRootRef.current = targetRootId;
      setActiveRunId(created.run.id);
      setDetail(created);
      await refreshRuns();
    } catch (err) {
      if (!isUploadAbortError(err) && currentRootIdRef.current === targetRootId) {
        showToast(err instanceof Error ? err.message : "启动协作失败", "error");
      }
    } finally {
      uploadAbortRef.current = null;
      setUploadProgress(null);
      setStartingRun(false);
    }
  };

  const templateModalProps: ComponentProps<typeof CollabTemplateModal> = {
    compact: remotePhone,
    initialMode: draftMode,
    skills,
    agents,
    loadTemplates: loadModeTemplates,
    onClose: () => setTemplateModalOpen(false),
    onApply: (mode, tpl) => {
      if (mode === draftMode) {
        applyTemplateToDraft(tpl, agents);
        return;
      }
      // 发起页按模式分开：先切到该模式，等该模式的模板载入后再套用选中的这一份。
      pendingTemplateRef.current = { mode, tpl };
      switchDraftMode(mode);
    },
    onSave: async (mode, input) => {
      const saved = await collabService.saveTemplate({ ...input, mode });
      if (mode === draftMode) {
        await refreshTemplates();
        if (!appliedTemplateId || appliedTemplateId === saved.id) {
          applyTemplateToDraft(saved, agents);
        }
      } else if (mode === "quick") {
        setQuickTemplates(await loadModeTemplates("quick"));
      }
    },
    onDelete: async (mode, id) => {
      await collabService.deleteTemplate(id);
      if (mode === draftMode) {
        const list = await refreshTemplates();
        if (appliedTemplateId === id) {
          applyTemplateToDraft(list.find((t) => t.is_default) || list[0], agents);
        }
      } else if (mode === "quick") {
        setQuickTemplates(await loadModeTemplates("quick"));
      }
    },
  };

  return {
    templateModalProps,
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
    quickTemplates,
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
    setTemplateModalOpen,
    setUnderstand,
    skills,
    skillsExpanded,
    slotChecks,
    switchDraftMode,
    templateError,
    templateModalOpen,
    templates,
    understand,
  };
}
