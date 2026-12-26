import React, { useCallback, useEffect, useRef, useState } from "react";
import { isIdeaChromeHost } from "../services/ideaBridge";
import { useIdeaComposerContext } from "../hooks/useIdeaComposerContext";

import { type SessionMode } from "./ModeSelector";
import { ModeSelector } from "./ModeSelector";
import { AgentSelector } from "./AgentSelector";
import { PermissionSelector } from "./PermissionSelector";
import { getAgentDefaults, modelForSubmission } from "../services/agentDefaults";
import { nativePermissionChoices } from "../services/nativePermissions";
import { fetchAgents, fetchShells, probeAgent, restartAgent, type AgentStatus, type ShellStatus } from "../services/agents";
import { refreshAgentModels } from "../services/agentModelRefresh";
import { fetchAgentCatalog } from "../services/agents";
import { agentsForPicker } from "../services/agentSetup";
import { AGENT_INSTALLATION_CHANGED } from "../services/agentInstallation";
import { fetchCandidates, type CandidateItem } from "../services/candidates";
import { reportError } from "../services/error";
import { isUploadAbortError, uploadFiles, type UploadProgress } from "../services/upload";
import {
  APPEARANCE_CHANGE_EVENT,
  getAppearanceMode,
  getEffectiveAppearanceMode,
} from "../services/appearance";
import TokenEditor, { type TokenEditorHandle } from "./editor/TokenEditor";
import { useI18n, type MessageKey } from "../i18n";
import { VoiceRecordingPopover } from "./VoiceRecordingPopover";
import { CompactUploadProgress } from "./CompactUploadProgress";
import { deletePrompt, savePrompt } from "../services/prompts";
import "./actionQueue.css";
import { PendingAttachment, QueuedMessageInfo, ActionBarProps } from "./actionBarTypes";
import { consultationFromText, consultationModels, modelCandidates } from "../services/chatConsult";
import { DevicePicker } from "./devices/DevicePicker";
import { deviceProject, listDevices, checkDeviceMention } from "../services/deviceCollaboration";
import { ShellSelector } from "./ShellSelector";
import {
  getSelectionPreview,
  modePlaceholderKeys,
  chatBlurPlaceholderKeys,
  MOBILE_BREAKPOINT,
  CANDIDATE_FETCH_DEBOUNCE_MS,
  buildPendingAttachment,
  candidateNameColor,
  replaceActiveTokenText,
  parsePlanCommand,
  stripPlanCommandPrefix,
} from "./actionBarUtils";

function useResponsive() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const checkSize = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    checkSize();
    window.addEventListener("resize", checkSize);
    return () => window.removeEventListener("resize", checkSize);
  }, []);
  return { isMobile };
}

export function ActionBar({
  compactWorkbench = false,
  status = "disconnected",
  agentsVersion = 0,
  currentRootId,
  currentSession,
  pendingPlanMode = false,
  attachedFileContext,
  readOnly = false,
  onModelSelectionChange,
  canOpenSessionDrawer = false,
  sessionDrawerOpen = false,
  detachedBoundSession = false,
  editDraftRequest = null,
  queuedMessages = [],
  onSendMessage,
  onSetPlanMode,
  onCancelCurrentTurn,
  onRemoveQueuedMessage,
  onUpdateQueuedMessage,
  onSendQueuedMessageNow,
  onNewSession,
  onRequestFileContext,
  onClearFileContext,
  onSessionClick,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  sidebarsSwapped = false,
  remoteDevice,
}: ActionBarProps) {
  const { t, locale } = useI18n();
  const [mode, setMode] = useState<SessionMode>("chat");
  const [agent, setAgent] = useState("");
  const [model, setModel] = useState("");
  const [agentMode, setAgentMode] = useState("");
  const [contextLimit, setContextLimit] = useState(0);
  const [effort, setEffort] = useState("");
  const [fastService, setFastService] = useState<"" | "on" | "off">("");
  const [agents, setAgents] = useState<AgentStatus[]>([]);
  const [shells, setShells] = useState<ShellStatus[]>([]);
  const [shell, setShell] = useState("");
  const [serializedInput, setSerializedInput] = useState("");
  const [activeToken, setActiveToken] = useState<{ type: "file" | "slash" | "prompt" | "command"; query: string } | null>(null);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [sending, setSending] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null);
  const [editingQueueText, setEditingQueueText] = useState("");
  const [isMultiLine, setIsMultiLine] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isDark, setIsDark] = useState(() => getEffectiveAppearanceMode() === "dark");
  const [blurPlaceholderKey, setBlurPlaceholderKey] = useState<MessageKey>(
    () => chatBlurPlaceholderKeys[Math.floor(Math.random() * chatBlurPlaceholderKeys.length)] || "action.placeholder.chat",
  );
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const allowDevices = mode === "chat" && !readOnly && currentSession?.source !== "device_collaboration";
  const allowInvites = allowDevices && !currentSession?.source?.startsWith("collab_");
  const inviteModels = React.useMemo(() => allowInvites ? consultationModels(agents) : [], [agents, allowInvites]);
  const invite = React.useMemo(() => consultationFromText(allowInvites ? serializedInput : "", inviteModels, locale === "en-US"),
    [allowInvites, serializedInput, inviteModels, locale]);
  const [mentionError, setMentionError] = useState("");
  const [servers, setServers] = useState<CandidateItem[]>([]);
  const searchDevices = allowDevices && activeToken?.type === "file";
  const [activeCandidateIndex, setActiveCandidateIndex] = useState(0);
  const [addingPrompt, setAddingPrompt] = useState(false);
  const [newPromptText, setNewPromptText] = useState("");
  const [savingPrompt, setSavingPrompt] = useState(false);
  const [deletingPrompt, setDeletingPrompt] = useState("");
  const [promptSaveError, setPromptSaveError] = useState("");
  const [promptCandidateRefresh, setPromptCandidateRefresh] = useState(0);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const dragStartRef = useRef(0);
  const syncedSessionSignatureRef = useRef<string>("");
  const editorRef = useRef<TokenEditorHandle>(null);
  useIdeaComposerContext({
    rootId: currentRootId || "",
    sessionKey: currentSession?.key || currentSession?.session_key || "",
    busy: sending || voiceBusy,
    draft: { text: serializedInput, attachments: pendingAttachments },
    newSession: onNewSession,
    handoff: editDraftRequest?.handoffRoot ? editDraftRequest : undefined,
    write: (draft, { contextAdded, resetHistory }) => {
      editorRef.current?.setText(draft.text, resetHistory);
      setSerializedInput(draft.text);
      setPendingAttachments(draft.attachments);
      setActiveToken(null);
      setCandidates([]);
      setActiveCandidateIndex(0);
      if (contextAdded) setMode("chat");
    },
  });
  const candidateAbortRef = useRef<AbortController | null>(null);
  const candidateItemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const suppressedCommandCandidateTextRef = useRef("");
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const isComposingRef = useRef(false);
  const { isMobile: compactViewport } = useResponsive();
  const remotePhone = remoteDevice === "phone";
  const isMobile = remoteDevice ? remotePhone : compactViewport;
  const ideaChromeHost = isIdeaChromeHost();
  const isConnected = status === "connected";
  const DRAG_THRESHOLD = -40;
  const boundRingColor = detachedBoundSession ? "#f59e0b" : "#2563eb";
  const boundRingShadow = detachedBoundSession
    ? "0 0 0 1px rgba(245,158,11,0.18)"
    : "0 0 0 1px rgba(37,99,235,0.08)";
  const boundArrowColor = detachedBoundSession ? "#f59e0b" : "#2563eb";

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncAppearance = () => setIsDark(getEffectiveAppearanceMode() === "dark");
    const onSystemChange = () => {
      if (getAppearanceMode() === "system") {
        syncAppearance();
      }
    };
    window.addEventListener(APPEARANCE_CHANGE_EVENT, syncAppearance);
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onSystemChange);
      return () => {
        window.removeEventListener(APPEARANCE_CHANGE_EVENT, syncAppearance);
        media.removeEventListener("change", onSystemChange);
      };
    }
    media.addListener(onSystemChange);
    return () => {
      window.removeEventListener(APPEARANCE_CHANGE_EVENT, syncAppearance);
      media.removeListener(onSystemChange);
    };
  }, []);

  useEffect(() => {
    const sessionKey = currentSession?.key || currentSession?.session_key || null;
    if (!currentSession) {
      if (syncedSessionSignatureRef.current) setContextLimit(0);
      syncedSessionSignatureRef.current = "";
      return;
    }
    const nextMode = currentSession.type === "plugin" ? "plugin" : currentSession.type === "command" ? "command" : "chat";
    const nextAgent = currentSession.agent || "";
    const nextModel = currentSession.model || "";
    const nextShell = currentSession.shell || "";
    const nextAgentMode = currentSession.mode || "";
    const nextEffort = currentSession.effort || "";
    const nextFastService = (currentSession.fast_service || "") as "" | "on" | "off";
    const nextContextLimit = currentSession.context_limit || 0;
    const signature = `${sessionKey || ""}::${nextMode}::${nextAgent}::${nextModel}::${nextShell}::${nextAgentMode}::${nextEffort}::${nextFastService}::${nextContextLimit}`;
    if (syncedSessionSignatureRef.current === signature) {
      return;
    }
    syncedSessionSignatureRef.current = signature;
    setMode(nextMode);
    setAgent(nextAgent);
    setModel(nextModel);
    setShell(nextShell);
    setAgentMode(nextAgentMode);
    setEffort(nextEffort);
    setFastService(nextFastService);
    setContextLimit(nextContextLimit);
  }, [currentSession]);

  useEffect(() => {
    if (!currentSession?.pending) {
      setCancelling(false);
    }
  }, [currentSession?.key, currentSession?.session_key, currentSession?.pending]);

  useEffect(() => {
    const load = () => { Promise.all([compactWorkbench ? fetchAgentCatalog(true).then(agentsForPicker) : fetchAgents(true), fetchShells(true)])
      .then(([nextAgents, nextShells]) => {
        setAgents(nextAgents);
        setShells(nextShells);
      })
      .catch((err) => console.error("Failed to fetch agents:", err)); };
    load();
    window.addEventListener(AGENT_INSTALLATION_CHANGED, load);
    return () => window.removeEventListener(AGENT_INSTALLATION_CHANGED, load);
  }, [agentsVersion, compactWorkbench]);

  useEffect(() => {
    if (mode !== "command" || shells.length === 0) {
      return;
    }
    if (shells.some((item) => item.id === shell || item.command === shell || item.resolved_command === shell)) {
      return;
    }
    const preferred = shells.find((item) => item.default) || shells[0];
    setShell(preferred?.id || "");
  }, [mode, shell, shells]);

  useEffect(() => {
    if (currentSession || agents.length === 0) return;
    if (agents.some((a) => a.name === agent)) return;
    const preferred = agents.find((a) => a.available) ?? agents[0];
    if (!preferred) {
      return;
    }
    const defaults = getAgentDefaults(preferred);
    setAgent(preferred.name);
    setModel(defaults.model);
    setAgentMode(defaults.mode);
    setEffort(defaults.effort);
    setFastService(defaults.fastService);
  }, [agent, agents, currentSession]);

  // Discovery can omit custom or session-bound models. Refreshing a catalog
  // must never silently replace the user's current model with the default.

  const selectedAgent = agents.find((item) => item.name === agent);
  const selectedDefaults = getAgentDefaults(selectedAgent, model);
  const permissionChoices = compactWorkbench && !readOnly ? nativePermissionChoices(selectedAgent) : [];
  const effectiveAgentMode = agentMode || selectedDefaults.mode || permissionChoices[0]?.id || "";
  const selectedModelId = model || selectedAgent?.default_model_id || selectedAgent?.current_model_id;
  const selectedModelInfo = selectedAgent?.models?.find((item) => item.id === selectedModelId);
  const effectiveContextLimit = mode !== "command" && selectedModelInfo?.maxContext === contextLimit ? contextLimit : 0;
  const availableEfforts = selectedModelInfo?.efforts ?? selectedAgent?.efforts ?? [];
  const supportsEffort =
    availableEfforts.length > 0 && !!selectedModelInfo?.supportEffort;
  const supportsServiceTier = !!selectedAgent?.supports_fast_service;
  const effectiveEffort = availableEfforts.includes(effort) ? effort : selectedDefaults.effort;
  const effectiveFastService = fastService || selectedDefaults.fastService;
  const submissionModel = modelForSubmission(selectedAgent, model, supportsEffort ? effectiveEffort : undefined, effectiveContextLimit);
  useEffect(() => {
    if (agent) onModelSelectionChange?.({
      agent, model: submissionModel, effort: supportsEffort ? effectiveEffort : undefined,
      fast_service: supportsServiceTier ? effectiveFastService : undefined,
      context_limit: effectiveContextLimit,
    });
  }, [agent, submissionModel, supportsEffort, effectiveEffort, supportsServiceTier, effectiveFastService, effectiveContextLimit, onModelSelectionChange]);
  const planModeActive = (!!currentSession?.plan_mode || pendingPlanMode) && mode !== "command";
  const planSessionKey = currentSession?.key || currentSession?.session_key || "";
  const planRootId = currentSession?.root_id || currentRootId || "";
  const sessionHistoryKey = currentSession?.key || currentSession?.session_key || "";

  useEffect(() => {
    if (!selectedAgent || selectedAgent.probe_pending) return;
    if (!supportsEffort) {
      if (effort) {
        setEffort("");
      }
      return;
    }
    if (effort && !availableEfforts.includes(effort)) {
      setEffort(selectedDefaults.effort);
    }
  }, [selectedAgent, supportsEffort, effort, availableEfforts, selectedDefaults.effort]);

  useEffect(() => {
    if (!supportsServiceTier) {
      return;
    }
    if (fastService === "on" && !selectedAgent?.supports_fast_service) {
      setFastService(getAgentDefaults(selectedAgent).fastService);
    }
  }, [supportsServiceTier, fastService, selectedAgent]);

  useEffect(() => () => candidateAbortRef.current?.abort(), []);

  useEffect(() => {
    if (mode !== "command") {
      return;
    }
    if (!isFocused) {
      candidateAbortRef.current?.abort();
      setActiveToken(null);
      setCandidates([]);
      setActiveCandidateIndex(0);
    }
  }, [mode, isFocused]);

  useEffect(() => {
    if (!searchDevices) {
      setServers([]);
      return;
    }
    const controller = new AbortController();
    listDevices(planRootId, planSessionKey, controller.signal).then(items => {
      if (!controller.signal.aborted) {
        setServers(items.map(d => ({
          name: d.name, type: "device", disabled: !d.online || !!d.problem,
          description: deviceProject(d, locale === "en-US"),
        })));
      }
    }).catch(err => {
      if (!controller.signal.aborted) console.warn("Device suggestions unavailable", err.message);
    });
    return () => controller.abort();
  }, [searchDevices, planRootId, planSessionKey, locale]);

  useEffect(() => {
    if (!activeToken || !currentRootId || (activeToken.type === "slash" && mode !== "command" && !agent)) {
      candidateAbortRef.current?.abort();
      setCandidates([]);
      setActiveCandidateIndex(0);
      return;
    }
    const controller = new AbortController();
    candidateAbortRef.current?.abort();
    candidateAbortRef.current = controller;
    const models = searchDevices ? modelCandidates(inviteModels, activeToken.query, locale === "en-US") : [];
    if (searchDevices) {
      setCandidates(models);
      setActiveCandidateIndex(0);
    }
    const timer = window.setTimeout(() => {
      const files = searchDevices && activeToken.query.includes(" ") ? Promise.resolve([]) : fetchCandidates({
        rootId: currentRootId,
        type: activeToken.type === "file"
          ? "file"
          : activeToken.type === "prompt"
            ? "prompt"
            : activeToken.type === "command" || mode === "command"
              ? "command"
              : "skill",
        query: activeToken.query,
        agent: activeToken.type === "slash" && mode !== "command" ? agent : undefined,
        signal: controller.signal,
      });
      files.then((items) => {
          if (controller.signal.aborted) return;
          const supportsPlanCommand =
            activeToken.type !== "slash" ||
            mode === "command" ||
            ["codex", "claude"].includes(agent.trim().toLowerCase());
          const filteredItems = supportsPlanCommand
            ? items
            : items.filter(
                (item) =>
                  item.type !== "slash_command" ||
                  item.name.trim().toLowerCase() !== "plan",
              );
          const nextItems = activeToken.type === "command"
            ? filteredItems.filter((item) => item.name.trim() !== activeToken.query.trim())
            : filteredItems;
          const matching = searchDevices
            ? servers.filter(d => d.name.toLowerCase().startsWith(activeToken.query.toLowerCase()))
            : [];
          setCandidates([...models, ...matching, ...nextItems]);
          setActiveCandidateIndex(activeToken.type === "command" ? -1 : 0);
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          console.error("Failed to fetch candidates:", err);
          setCandidates(models);
          setActiveCandidateIndex(0);
        });
    }, CANDIDATE_FETCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeToken, currentRootId, agent, mode, promptCandidateRefresh, searchDevices, servers, inviteModels, locale]);

  useEffect(() => {
    if (activeToken?.type === "prompt") {
      return;
    }
    setAddingPrompt(false);
    setNewPromptText("");
    setPromptSaveError("");
  }, [activeToken?.type]);

  useEffect(() => {
    if (candidates.length === 0) {
      candidateItemRefs.current = [];
      return;
    }
    if (activeCandidateIndex < 0) {
      return;
    }
    const activeItem = candidateItemRefs.current[activeCandidateIndex];
    if (!activeItem) {
      return;
    }
    activeItem.scrollIntoView({ block: "nearest" });
  }, [candidates, activeCandidateIndex]);

  const syncEditorHeight = useCallback(() => {
    const height = editorRef.current?.getHeight() || 44;
    setIsMultiLine(height > 50);
  }, []);

  useEffect(() => {
    if (!editDraftRequest || editDraftRequest.handoffRoot) return;
    const nextText = editDraftRequest.content;
    editorRef.current?.setText(nextText);
    setSerializedInput(nextText);
    setActiveToken(null);
    setCandidates([]);
    setActiveCandidateIndex(0);
    requestAnimationFrame(syncEditorHeight);
  }, [editDraftRequest, syncEditorHeight]);

  const appendPendingAttachments = useCallback((files: File[]) => {
    if (files.length === 0) {
      return;
    }
    setPendingAttachments((prev) => [...prev, ...files.map(buildPendingAttachment)]);
  }, []);

  const handleEditorChange = useCallback((payload: {
    serializedText: string;
    displayText: string;
    activeToken: { type: "file" | "slash" | "prompt" | "command"; query: string } | null;
  }) => {
    setSerializedInput(payload.serializedText);
    setMentionError("");
    if (mode === "command") {
      const query = payload.displayText.trim();
      if (!query) {
        suppressedCommandCandidateTextRef.current = "";
        setActiveToken(null);
      } else if (payload.activeToken) {
        suppressedCommandCandidateTextRef.current = "";
        setActiveToken(payload.activeToken);
      } else if (query === suppressedCommandCandidateTextRef.current) {
        setActiveToken(null);
      } else {
        suppressedCommandCandidateTextRef.current = "";
        setActiveToken({ type: "command", query });
      }
    } else {
      suppressedCommandCandidateTextRef.current = "";
      setActiveToken(payload.activeToken);
    }
    if (payload.displayText.trim().length === 0) {
      setIsMultiLine(false);
      return;
    }
    requestAnimationFrame(syncEditorHeight);
  }, [mode, syncEditorHeight]);

  const applyCandidate = useCallback((candidate: CandidateItem) => {
    if (!activeToken || candidate.disabled) return;
    setCandidates([]);
    setActiveCandidateIndex(0);
    if (candidate.type === "command") {
      suppressedCommandCandidateTextRef.current = candidate.name.trim();
      editorRef.current?.setText(candidate.name);
    } else if (mode === "command" && candidate.type === "file") {
      suppressedCommandCandidateTextRef.current = "";
      const nextText = replaceActiveTokenText(serializedInput, activeToken, candidate.name);
      editorRef.current?.setText(nextText);
      setSerializedInput(nextText);
    } else {
      suppressedCommandCandidateTextRef.current = "";
      editorRef.current?.insertCandidate(candidate.type, candidate.name);
    }
    editorRef.current?.focus();
    syncEditorHeight();
  }, [activeToken, mode, serializedInput, syncEditorHeight]);

  const cancelAddPrompt = useCallback(() => {
    if (savingPrompt) return;
    setAddingPrompt(false);
    setNewPromptText("");
    setPromptSaveError("");
    requestAnimationFrame(() => editorRef.current?.focus());
  }, [savingPrompt]);

  const submitNewPrompt = useCallback(async () => {
    const text = newPromptText.trim();
    if (!text || savingPrompt) return;
    setSavingPrompt(true);
    setPromptSaveError("");
    try {
      await savePrompt(text);
      setAddingPrompt(false);
      setNewPromptText("");
      setPromptCandidateRefresh((value) => value + 1);
      requestAnimationFrame(() => editorRef.current?.focus());
    } catch (error) {
      setPromptSaveError(String((error as Error)?.message || t("action.addPromptFailed")));
    } finally {
      setSavingPrompt(false);
    }
  }, [newPromptText, savingPrompt, t]);

  const removePrompt = useCallback(async (text: string) => {
    if (deletingPrompt) return;
    setDeletingPrompt(text);
    setPromptSaveError("");
    try {
      await deletePrompt(text);
      setCandidates((items) => items.filter((item) => item.type !== "prompt" || item.name !== text));
      setActiveCandidateIndex(0);
      setPromptCandidateRefresh((value) => value + 1);
    } catch (error) {
      setPromptSaveError(String((error as Error)?.message || t("action.deletePromptFailed")));
    } finally {
      setDeletingPrompt("");
    }
  }, [deletingPrompt, t]);

  const checkMentions = useCallback(async (text: string, target: ReturnType<typeof consultationFromText>) => {
    if (target.error) {
      setMentionError(target.error);
      return false;
    }
    if (target.choice || !allowDevices || !/(?:^|[\s(（\[，。！？,!?;；、：:）)\]])@\S/u.test(text)) return true;
    try {
      const devices = await checkDeviceMention(text);
      if (target.unavailable && !devices.matched) {
        setMentionError(locale === "en-US" ? "Model unavailable. Choose an available model from @." : "未找到可用的模型，请从 @ 列表选择。");
        return false;
      }
      return true;
    } catch (error) {
      setMentionError((error as Error).message);
      return false;
    }
  }, [allowDevices, locale]);

  const handleSend = useCallback(async () => {
    if (voiceBusy) return;
    if (compactWorkbench && mode !== "command" && selectedAgent?.installed === false) return;
    const messageText = serializedInput.trim();
    if ((!messageText && pendingAttachments.length === 0) || !isConnected || sending || (mode !== "command" && !agent)) return;
    const planCommand = pendingAttachments.length === 0 ? parsePlanCommand(messageText) : null;
    if (planCommand !== null) {
      const planContent = stripPlanCommandPrefix(messageText);
      if (!planContent) {
        setSending(true);
        try {
          await onSetPlanMode?.(planCommand, planSessionKey, planRootId);
          editorRef.current?.clear();
          setSerializedInput("");
          setActiveToken(null);
          setCandidates([]);
          setActiveCandidateIndex(0);
        } finally {
          setSending(false);
          if (!isMobile) {
            requestAnimationFrame(() => editorRef.current?.focus());
          }
        }
        return;
      }
    }
    setSending(true);
    setMentionError("");
    if (!await checkMentions(messageText, invite)) {
      setSending(false);
      return;
    }
    setUploadProgress(null);
    setCandidates([]);
    setActiveCandidateIndex(0);
    try {
      let attachmentTokens = "";
      if (pendingAttachments.length > 0) {
        if (!currentRootId) {
          reportError("file.write_failed", t("action.uploadNoProject"));
          return;
        }
        const uploadAbort = new AbortController();
        uploadAbortRef.current = uploadAbort;
        const uploaded = await uploadFiles({
          rootId: currentRootId,
          files: pendingAttachments.map((attachment) => attachment.file),
          onProgress: setUploadProgress,
          signal: uploadAbort.signal,
        });
        attachmentTokens = uploaded
          .map((file) => `[file: ${file.agent_path || file.path}]`)
          .join("\n");
      }
      const payload = [messageText, attachmentTokens].filter(Boolean).join("\n");
      if (!payload) {
        return;
      }
      await onSendMessage?.(
        payload,
        mode,
        mode === "command" ? "" : agent,
        submissionModel || undefined,
        effectiveAgentMode || undefined,
        supportsEffort ? effectiveEffort || undefined : undefined,
        supportsServiceTier ? effectiveFastService : undefined,
        mode === "command" ? shell || undefined : undefined,
        effectiveContextLimit,
        invite.choice && { agent: invite.choice.agent, model: invite.choice.model },
      );
      editorRef.current?.clear();
      setSerializedInput("");
      setActiveToken(null);
      setCandidates([]);
      setActiveCandidateIndex(0);
      setPendingAttachments((prev) => {
        prev.forEach((attachment) => {
          if (attachment.previewUrl) {
            URL.revokeObjectURL(attachment.previewUrl);
          }
        });
        return [];
      });
      setIsMultiLine(false);
      if (isMobile) {
        requestAnimationFrame(() => editorRef.current?.blur());
      }
    } catch (err) {
      if (!isUploadAbortError(err)) {
        reportError("file.write_failed", String((err as Error)?.message || t("action.uploadFailed")));
      }
    } finally {
      uploadAbortRef.current = null;
      setSending(false);
      setUploadProgress(null);
      if (!isMobile) {
        requestAnimationFrame(() => editorRef.current?.focus());
      }
    }
  }, [checkMentions, invite, voiceBusy, serializedInput, pendingAttachments, isConnected, sending, mode, agent, currentRootId, planSessionKey, planRootId, onSetPlanMode, isMobile, submissionModel, effectiveContextLimit, effectiveAgentMode, onSendMessage, supportsEffort, effectiveEffort, supportsServiceTier, effectiveFastService, shell, t, compactWorkbench, selectedAgent?.installed]);

  const handleCancel = useCallback(async () => {
    const sessionKey = currentSession?.key;
    if (!sessionKey || cancelling) return;
    setCancelling(true);
    try {
      await onCancelCurrentTurn?.(sessionKey);
    } finally {
      setCancelling(false);
    }
  }, [currentSession?.key, cancelling, onCancelCurrentTurn]);

  const startEditQueuedMessage = useCallback((item: QueuedMessageInfo) => {
    setEditingQueueId(item.id);
    setEditingQueueText(item.content || "");
  }, []);

  const saveEditQueuedMessage = useCallback(async () => {
    const queueId = editingQueueId;
    const nextText = editingQueueText.trim();
    if (!queueId || !nextText) return;
    const target = consultationFromText(allowInvites ? nextText : "", inviteModels, locale === "en-US");
    if (!await checkMentions(nextText, target)) return;
    const { choice } = target;
    await onUpdateQueuedMessage?.(queueId, nextText, choice && { agent: choice.agent, model: choice.model });
    setEditingQueueId(null);
    setEditingQueueText("");
  }, [editingQueueId, editingQueueText, onUpdateQueuedMessage, inviteModels, allowInvites, locale, checkMentions]);

  const cancelEditQueuedMessage = useCallback(() => {
    setEditingQueueId(null);
    setEditingQueueText("");
  }, []);

  useEffect(() => {
    if (!editingQueueId) return;
    if (!queuedMessages.some((item) => item.id === editingQueueId)) {
      cancelEditQueuedMessage();
    }
  }, [cancelEditQueuedMessage, editingQueueId, queuedMessages]);

  const isCompositionActive = useCallback((event?: KeyboardEvent | null) => {
    const nativeEvent = event as (KeyboardEvent & { isComposing?: boolean; keyCode?: number }) | null | undefined;
    return isComposingRef.current
      || !!nativeEvent?.isComposing
      || nativeEvent?.keyCode === 229;
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isCompositionActive(e.nativeEvent)) {
      return;
    }
    if (candidates.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveCandidateIndex((prev) => (prev < 0 ? 0 : (prev + 1) % candidates.length));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveCandidateIndex((prev) => (prev < 0 ? candidates.length - 1 : (prev - 1 + candidates.length) % candidates.length));
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        if (activeCandidateIndex >= 0) {
          applyCandidate(candidates[activeCandidateIndex]);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setCandidates([]);
        setActiveCandidateIndex(0);
        return;
      }
    }
  }, [compactWorkbench, candidates, activeCandidateIndex, applyCandidate, isCompositionActive, activeToken]);

  const handleEditorEnter = useCallback((event: KeyboardEvent | null) => {
    if (isCompositionActive(event)) {
      // Stop Lexical's plain-text Enter handler without preventing the native
      // event, so an IME can finish committing its composition text.
      return true;
    }
    if (remotePhone || event?.shiftKey) {
      return false;
    }
    if (candidates.length > 0) {
      if (activeCandidateIndex >= 0) {
        event?.preventDefault();
        event?.stopPropagation();
        applyCandidate(candidates[activeCandidateIndex]);
        return true;
      }
      if (mode !== "command") {
        event?.preventDefault();
        event?.stopPropagation();
        applyCandidate(candidates[0]);
        return true;
      }
    }
    event?.preventDefault();
    event?.stopPropagation();
    void handleSend();
    return true;
  }, [candidates, activeCandidateIndex, applyCandidate, handleSend, isCompositionActive, mode, remotePhone]);

  const handleEditorPaste = useCallback((event: React.ClipboardEvent<HTMLDivElement>) => {
    if (sending || !currentRootId) {
      return;
    }
    const clipboardItems = Array.from(event.clipboardData?.items || []);
    const files = clipboardItems
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((file): file is File => !!file);
    const pastedFiles = files.length > 0 ? files : Array.from(event.clipboardData?.files || []);
    if (pastedFiles.length === 0) {
      return;
    }
    event.preventDefault();
    appendPendingAttachments(pastedFiles);
  }, [appendPendingAttachments, currentRootId, sending]);

  const resetForNewSession = useCallback(() => {
    const nextAgent = agents.find((item) => item.name === agent)
      || agents.find((item) => item.available)
      || agents[0];
    if (!nextAgent) {
      return;
    }
    const defaults = getAgentDefaults(nextAgent);
    setAgent(nextAgent.name);
    setModel(defaults.model);
    setAgentMode(defaults.mode);
    setEffort(defaults.effort);
    setFastService(defaults.fastService);
    setContextLimit(0);
    syncedSessionSignatureRef.current = "";
  }, [agent, agents]);

  const handleDragStart = (e: React.MouseEvent | React.TouchEvent) => {
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    dragStartRef.current = clientX;
    setIsDragging(true);
  };

  const handleDragEnd = useCallback(() => {
    if (!isDragging) return;
    if (dragX <= DRAG_THRESHOLD) {
      resetForNewSession();
      onNewSession?.();
    }
    setDragX(0);
    setIsDragging(false);
  }, [isDragging, dragX, onNewSession, resetForNewSession]);

  useEffect(() => {
    if (!isDragging) return;
    const move = (e: MouseEvent | TouchEvent) => {
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      setDragX(Math.min(0, clientX - dragStartRef.current));
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", handleDragEnd);
    window.addEventListener("touchmove", move);
    window.addEventListener("touchend", handleDragEnd);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", handleDragEnd);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", handleDragEnd);
    };
  }, [isDragging, handleDragEnd]);

  const isSelectedAgentUnavailable = agents.length > 0 ? agents.find((a) => a.name === agent)?.available === false : false;
  const canSend = (!!serializedInput.trim() || pendingAttachments.length > 0) && isConnected && !sending && !voiceBusy && (mode === "command" || (!!agent && !(compactWorkbench && selectedAgent?.installed === false)));
  const hasBoundSession = !!currentSession;
  const hasDraft = !!serializedInput.trim() || pendingAttachments.length > 0;
  const showCancel = !!currentSession?.pending && !!currentSession?.key && !hasDraft;
  const isModeLocked = !!currentSession;

  useEffect(() => {
    if (isMobile || !showCancel) {
      return;
    }
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "Escape" || isCompositionActive(event) || event.repeat) {
        return;
      }
      event.preventDefault();
      void handleCancel();
    };
    window.addEventListener("keydown", cancelOnEscape);
    return () => window.removeEventListener("keydown", cancelOnEscape);
  }, [handleCancel, isCompositionActive, isMobile, showCancel]);

  const inputPlaceholder = compactWorkbench ? t(modePlaceholderKeys[mode]) : currentSession && !currentSession.pending
    ? t("action.placeholder.newSessionSwipe")
    : mode === "chat" && !isFocused
      ? t(blurPlaceholderKey)
      : t(modePlaceholderKeys[mode]);
  const editorRightInset = compactWorkbench || isMultiLine ? 14 : mode === "command" ? (isMobile ? 92 : 116) : (isMobile ? 124 : 148) + (allowDevices ? 30 : 0);
  const editorBottomInset = compactWorkbench ? 76 : isMultiLine ? 44 : 12;
  const editorMinHeight = compactWorkbench ? 104 : 44;
  const mobileFileSidebarButton = isMobile && !compactWorkbench && !remotePhone ? (
    <button
      type="button"
      onClick={onToggleLeftSidebar}
      style={{ width: "30px", height: "44px", borderRadius: "0", border: "none", background: "transparent", color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", opacity: 0.86, outline: "none", boxShadow: "none", WebkitTapHighlightColor: "transparent" as any, overflow: "hidden" }}
      aria-label={t("sidebar.openFile")}
      title={t("sidebar.file")}
    >
      <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none">
        <path fill="currentColor" d="M3 3h6v4H3zm12 7h6v4h-6zm0 7h6v4h-6zm-2-4H7v5h6v2H5V9h2v2h6z" style={{ transform: "scale(1.28)", transformOrigin: "12px 12px" }} />
      </svg>
    </button>
  ) : null;
  const mobileSessionSidebarButton = isMobile && !compactWorkbench && !remotePhone ? (
    <button
      type="button"
      onClick={onToggleRightSidebar}
      style={{ width: "30px", height: "44px", borderRadius: "0", border: "none", background: "transparent", color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", opacity: 0.86, outline: "none", boxShadow: "none", WebkitTapHighlightColor: "transparent" as any, overflow: "hidden" }}
      aria-label={t("sidebar.openSession")}
      title={t("sidebar.session")}
    >
      <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.8" strokeLinecap="round">
        <line x1="6" y1="4" x2="18" y2="4" />
        <line x1="6" y1="12" x2="18" y2="12" />
        <line x1="6" y1="20" x2="18" y2="20" />
      </svg>
    </button>
  ) : null;

  return (
    <div data-onboarding="action-bar" style={{ width: "100%", minWidth: 0, padding: isMobile ? "0 0 var(--mindfs-actionbar-bottom-padding, calc(env(safe-area-inset-bottom, 0px) + 2px))" : "0 16px 12px", display: "flex", justifyContent: "center", boxSizing: "border-box", background: "var(--content-bg)" }}>
      <div style={{ position: "relative", width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 0 }}>
        {planModeActive ? (
          <div
            style={{
              position: "absolute",
              left: isMobile && !remotePhone ? "36px" : "2px",
              right: isMobile && !remotePhone ? "36px" : "8px",
              bottom: "100%",
              zIndex: 7,
              minWidth: 0,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: "8px",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                minWidth: 0,
                pointerEvents: "auto",
              }}
            >
              {planModeActive ? (
                <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", height: "20px", padding: "0 5px 0 8px", borderRadius: "999px", border: "1px solid rgba(37, 99, 235, 0.22)", background: "linear-gradient(rgba(37, 99, 235, 0.10), rgba(37, 99, 235, 0.10)), var(--mobile-overlay-bg)", color: "#2563eb", fontSize: "11px", fontWeight: 700, lineHeight: 1, flexShrink: 0 }}>
                  <span>Plan</span>
                  <button type="button" aria-label={t("action.closePlanMode")} title={t("action.closePlanMode")} onMouseDown={(event) => event.preventDefault()} onClick={() => void onSetPlanMode?.(false, planSessionKey, planRootId)} style={{ width: "14px", height: "14px", border: "none", borderRadius: "999px", background: "transparent", color: "currentColor", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "14px", lineHeight: 1, padding: 0 }}>
                    <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0h24v24H0z" fill="none" /><path fill="currentColor" fillRule="evenodd" d="M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0M7.293 16.707a1 1 0 0 1 0-1.414L10.586 12L7.293 8.707a1 1 0 0 1 1.414-1.414L12 10.586l3.293-3.293a1 1 0 1 1 1.414 1.414L13.414 12l3.293 3.293a1 1 0 0 1-1.414 1.414L12 13.414l-3.293 3.293a1 1 0 0 1-1.414 0" clipRule="evenodd" /></svg>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {invite.choice && <div data-consult-target style={{fontSize: 12, color: "var(--text-secondary)", padding: "0 8px 4px", overflowWrap: "anywhere"}}>
          {locale === "en-US" ? "Read only" : "只读提问"} · {invite.choice.name}
        </div>}
        {queuedMessages.length > 0 ? (
          <div
            className="action-queue"
            role="list"
            aria-label={t("action.queueLabel")}
            data-mobile={isMobile ? "1" : undefined}
            data-inset={isMobile && !compactWorkbench && !remotePhone ? "1" : undefined}
          >
            {queuedMessages.map((item, index) => (
              <div
                key={item.id}
                role="listitem"
                className="action-queue-item"
                data-editing={editingQueueId === item.id ? "1" : undefined}
              >
                <span className="action-queue-tag">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                  {queuedMessages.length > 1 ? `${t("action.queueLabel")} ${index + 1}` : t("action.queueLabel")}
                </span>
                {editingQueueId === item.id ? (
                  <input
                    className="action-queue-input"
                    value={editingQueueText}
                    onChange={(event) => setEditingQueueText(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void saveEditQueuedMessage();
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        cancelEditQueuedMessage();
                      }
                    }}
                    autoFocus
                  />
                ) : (
                  <div className="action-queue-text" title={item.content}>{item.content}</div>
                )}
                <div className="action-queue-actions">
                  {editingQueueId === item.id ? (
                    <>
                      <button
                        type="button"
                        className="action-queue-btn"
                        data-tone="primary"
                        aria-label={t("action.queueSave")}
                        title={t("common.save")}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => void saveEditQueuedMessage()}
                        disabled={!editingQueueText.trim()}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                      </button>
                      <button
                        type="button"
                        className="action-queue-btn"
                        aria-label={t("action.queueCancelEdit")}
                        title={t("common.cancel")}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={cancelEditQueuedMessage}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="action-queue-btn"
                        aria-label={t("action.queueEdit")}
                        title={t("common.edit")}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => startEditQueuedMessage(item)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                      </button>
                      <button
                        type="button"
                        className="action-queue-btn"
                        data-tone="danger"
                        aria-label={t("action.queueDelete")}
                        title={t("common.delete")}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => void onRemoveQueuedMessage?.(item.id)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v5M14 11v5" /></svg>
                      </button>
                      <button
                        type="button"
                        className="action-queue-btn"
                        data-tone="primary"
                        aria-label={t("action.queueSendNow")}
                        title={t("action.queueSendNow")}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => void onSendQueuedMessageNow?.(item.id)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></svg>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : null}
        <div style={{ display: "grid", gridTemplateColumns: isMobile && !compactWorkbench && !remotePhone ? "30px minmax(0, 1fr) 30px" : "1fr", alignItems: isMobile ? "end" : "center", gap: isMobile ? "1px" : 0, padding: isMobile ? "0 1px" : 0, minWidth: 0, maxWidth: "100%" }}>
          {sidebarsSwapped ? mobileSessionSidebarButton : mobileFileSidebarButton}

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 0,
              minWidth: 0,
            }}
          >
            <div
              data-mindfs-command-input-width="1"
              data-onboarding="message-input"
              style={{
                background: "var(--panel-bg)",
                border: isFocused
                  ? "1px solid var(--accent-color)"
                  : "1px solid var(--panel-border)",
                borderRadius: isMobile ? "10px" : "12px",
                boxShadow: isMobile
                  ? "none"
                  : (isFocused ? "var(--panel-focus-shadow)" : "var(--panel-shadow)"),
                display: "flex",
                alignItems: "center",
                position: "relative",
                transition: isDragging ? "none" : "border-color 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s cubic-bezier(0.4, 0, 0.2, 1), background-color 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                minHeight: `${editorMinHeight}px`,
                minWidth: 0,
                width: "100%",
                overflow: "visible",
              }}
            >
	            <TokenEditor
	              ref={editorRef}
	              placeholder={inputPlaceholder}
	              disabled={sending || voiceBusy}
	              isDark={isDark}
	              rightInset={editorRightInset}
	              topInset={compactWorkbench ? 4 : 0}
	              bottomInset={editorBottomInset}
              onChange={handleEditorChange}
              onFocusChange={(focused) => {
                setIsFocused(focused);
                if (!focused && mode === "chat") {
                  setBlurPlaceholderKey(
                    chatBlurPlaceholderKeys[Math.floor(Math.random() * chatBlurPlaceholderKeys.length)] || "action.placeholder.chat",
                  );
                }
                if (focused) {
                  if (mode === "command" && serializedInput.trim()) {
                    setActiveToken({ type: "command", query: serializedInput.trim() });
                  }
                  onRequestFileContext?.();
                }
              }}
              onPointerDown={onRequestFileContext}
              onKeyDown={handleKeyDown}
              onPaste={handleEditorPaste}
              onEnter={handleEditorEnter}
              enterKeyHint={remotePhone ? "enter" : "send"}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={() => {
                isComposingRef.current = false;
              }}
            />

            {mentionError && <div role="alert" style={{position:"absolute", bottom:"100%", padding:8, background:"var(--menu-bg)", color:"var(--text-primary)", zIndex:22}} onClick={() => setMentionError("")}>{mentionError}</div>}
            {activeToken && (candidates.length > 0 || activeToken.type === "prompt") ? (
              <div
                className="action-bar-candidates"
                style={{
                  position: "absolute",
                  left: "8px",
                  right: "8px",
                  bottom: "calc(100% + 8px)",
                  background: "var(--menu-bg)",
                  border: "1px solid var(--menu-border)",
                  borderRadius: "12px",
                  boxShadow: "0 12px 32px rgba(0,0,0,0.16)",
                  overflowX: "hidden",
                  overflowY: "auto",
                  maxHeight: isMobile ? "min(55vh, 416px)" : "320px",
                  WebkitOverflowScrolling: "touch",
                  scrollbarWidth: "thin",
                  zIndex: 20,
                }}
              >
                {candidates.length === 0 ? (
                  <div
                    style={{
                      padding: "11px 12px",
                      fontSize: "12px",
                      color: "var(--text-secondary)",
                      lineHeight: 1.5,
                    }}
                  >
                    {activeToken.type === "command" ? t("action.noCommandHistory") : t("action.noPromptFavorites")}
                  </div>
                ) : (
                  candidates.map((candidate, index) => (
                    <div
                      key={`${candidate.type}:${candidate.name}:${index}`}
                      ref={(element) => {
                        candidateItemRefs.current[index] = element;
                      }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyCandidate(candidate);
                      }}
                      role="option"
                      aria-disabled={candidate.disabled || undefined}
                      aria-selected={index === activeCandidateIndex}
                      style={{
                        display: "flex",
                        flexDirection: candidate.type === "command" ? "row" : "column",
                        alignItems: candidate.type === "command" ? "center" : "flex-start",
                        gap: candidate.type === "command" ? "0" : "2px",
                        width: "100%",
                        padding: candidate.type === "command" ? "8px 12px" : "10px 12px",
                        border: "none",
                        borderTop: index === 0 ? "none" : "1px solid var(--menu-divider)",
                        background: index === activeCandidateIndex ? "var(--menu-active-bg)" : "transparent",
                        color: "var(--text-primary)",
                        opacity: candidate.disabled ? 0.5 : 1,
                        cursor: candidate.disabled ? "default" : "pointer",
                        textAlign: "left",
                      }}
                    >
                      {(candidates[0]?.type === "device" || candidates[0]?.type === "model") && candidates[index - 1]?.type !== candidate.type &&
                        <small style={{ color: "var(--text-secondary)", marginBottom: 4 }}>
                          {candidate.type === "model" ? (locale === "en-US" ? "Models" : "模型") : candidate.type === "device" ? (locale === "en-US" ? "Servers" : "服务器") : (locale === "en-US" ? "Files" : "文件")}
                        </small>}
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", width: "100%", minWidth: 0 }}>
                        <span style={{
                          fontSize: "13px",
                          fontWeight: 500,
                          color: candidateNameColor(candidate.type, isDark),
                          minWidth: 0,
                          flex: 1,
                          overflow: candidate.type === "command" || candidate.type === "prompt" ? "hidden" : "visible",
                          textOverflow: candidate.type === "command" || candidate.type === "prompt" ? "ellipsis" : "clip",
                          whiteSpace: candidate.type === "command" || candidate.type === "prompt" ? "nowrap" : "normal",
                        }}>
                          {candidate.type === "device" || candidate.type === "model" ? "@" + candidate.name : candidate.type === "file" ? (mode === "command" ? candidate.name : `@${candidate.name}`) : candidate.type === "prompt" ? `#${candidate.name}` : candidate.type === "command" ? candidate.name : `/${candidate.name}`}
                        </span>
                        {candidate.type === "prompt" ? (
                          <button
                            type="button"
                            className="action-bar-prompt-delete"
                            onMouseDown={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                            }}
                            onClick={(event) => {
                              event.stopPropagation();
                              void removePrompt(candidate.name);
                            }}
                            disabled={!!deletingPrompt}
                            aria-label={t("action.deletePrompt", { name: candidate.name })}
                            title={t("common.delete")}
                            style={{ width: "28px", height: "28px", margin: "-5px -4px -5px 0", flexShrink: 0, border: "none", borderRadius: "7px", background: "transparent", color: "#dc2626", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: deletingPrompt ? "wait" : "pointer", opacity: deletingPrompt && deletingPrompt !== candidate.name ? 0.35 : 1 }}
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6l-1 14H6L5 6" />
                              <path d="M10 11v6" />
                              <path d="M14 11v6" />
                              <path d="M9 6V4h6v2" />
                            </svg>
                          </button>
                        ) : null}
                      </div>
                      {candidate.type !== "command" && candidate.description ? (
                        <span style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{candidate.description}</span>
                      ) : null}
                    </div>
                  ))
                )}
                {activeToken.type === "prompt" ? (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "5px",
                      padding: addingPrompt ? "8px" : 0,
                      borderTop: "1px solid var(--menu-divider)",
                      background: "var(--menu-bg)",
                    }}
                  >
                    {addingPrompt ? (
                      <>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <input
                            className="action-bar-prompt-input"
                            value={newPromptText}
                            onChange={(event) => {
                              setNewPromptText(event.currentTarget.value);
                              if (promptSaveError) setPromptSaveError("");
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                void submitNewPrompt();
                              } else if (event.key === "Escape") {
                                event.preventDefault();
                                cancelAddPrompt();
                              }
                            }}
                            placeholder={t("action.addPromptPlaceholder")}
                            aria-label={t("action.addPromptPlaceholder")}
                            disabled={savingPrompt}
                            autoFocus
                            style={{
                              minWidth: 0,
                              flex: 1,
                              height: "32px",
                              padding: "0 9px",
                              border: "1px solid var(--accent-color)",
                              borderRadius: "8px",
                              outline: "none",
                              background: "var(--panel-bg)",
                              color: "var(--text-primary)",
                              fontSize: "13px",
                            }}
                          />
                          <button
                            type="button"
                            className="action-bar-prompt-action"
                            onClick={() => void submitNewPrompt()}
                            disabled={!newPromptText.trim() || savingPrompt}
                            aria-label={t("common.save")}
                            title={t("common.save")}
                            style={{ width: "32px", height: "32px", border: "none", borderRadius: "8px", background: "transparent", color: newPromptText.trim() && !savingPrompt ? "var(--accent-color)" : "var(--text-secondary)", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: newPromptText.trim() && !savingPrompt ? "pointer" : "not-allowed", opacity: newPromptText.trim() && !savingPrompt ? 1 : 0.45 }}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M20 6 9 17l-5-5" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="action-bar-prompt-action"
                            onClick={cancelAddPrompt}
                            disabled={savingPrompt}
                            aria-label={t("common.cancel")}
                            title={t("common.cancel")}
                            style={{ width: "32px", height: "32px", border: "none", borderRadius: "8px", background: "transparent", color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: savingPrompt ? "not-allowed" : "pointer" }}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M18 6 6 18" />
                              <path d="m6 6 12 12" />
                            </svg>
                          </button>
                        </div>
                        {promptSaveError ? (
                          <div role="alert" style={{ padding: "0 2px", color: "#dc2626", fontSize: "11px", lineHeight: 1.4 }}>
                            {promptSaveError}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <>
                        {promptSaveError ? (
                          <div role="alert" style={{ padding: "7px 12px 0", color: "#dc2626", fontSize: "11px", lineHeight: 1.4 }}>
                            {promptSaveError}
                          </div>
                        ) : null}
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setPromptSaveError("");
                            setAddingPrompt(true);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "7px",
                            width: "100%",
                            padding: "9px 12px",
                            border: "none",
                            background: "transparent",
                            color: "var(--accent-color)",
                            fontSize: "13px",
                            fontWeight: 600,
                            textAlign: "left",
                            cursor: "pointer",
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                            <path d="M12 5v14" />
                            <path d="M5 12h14" />
                          </svg>
                          {t("action.addPrompt")}
                        </button>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className={compactWorkbench ? "idea-input-controls" : undefined} data-onboarding="input-controls" style={{ position: "absolute", right: isMobile ? "4px" : "8px", bottom: isMultiLine ? "6px" : "50%", transform: isMultiLine ? "none" : "translateY(50%)", display: "flex", alignItems: "center", gap: isMobile ? "0px" : "2px", zIndex: 5, transition: "bottom 0.2s cubic-bezier(0.4, 0, 0.2, 1), transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)" }}>
              <div
                data-onboarding="session-ring"
                onMouseDown={handleDragStart}
                onTouchStart={handleDragStart}
                onClick={() => {
                  if (Math.abs(dragX) < 5) {
                    onSessionClick?.();
                  }
                }}
                style={{
                  width: "32px",
                  height: "32px",
                  cursor: "pointer",
                  transform: `translateX(${dragX}px)`,
                  transition: isDragging ? "none" : "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                  position: "relative",
                  zIndex: 10,
                  opacity: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  touchAction: "none",
                }}
                title={t("action.swipeNewSession")}
              >
                {!hasBoundSession ? (
                  <div
                    style={{
                      width: "14px",
                      height: "14px",
                      borderRadius: "50%",
                      background: "transparent",
                      border: "2px solid #94a3b8",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: "14px",
                      height: "14px",
                      borderRadius: "50%",
                      background: "transparent",
                      border: `2px solid ${boundRingColor}`,
                      boxShadow: boundRingShadow,
                    }}
                  />
                )}
                {canOpenSessionDrawer ? (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    style={{
                      position: "absolute",
                      inset: 0,
                      margin: "auto",
                      color: boundArrowColor,
                      pointerEvents: "none",
                    }}
                    aria-hidden="true"
                  >
                    <path
                      d={sessionDrawerOpen ? "M3.25 4.75 6 7.5l2.75-2.75" : "M3.25 7.25 6 4.5l2.75 2.75"}
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : null}
                {isDragging && dragX < -10 ? (
                  <div style={{ position: "absolute", right: "100%", top: "50%", transform: "translateY(-50%)", marginRight: "8px", fontSize: "10px", fontWeight: 600, color: dragX <= DRAG_THRESHOLD ? "var(--accent-color)" : "#9ca3af", whiteSpace: "nowrap", opacity: Math.min(1, Math.abs(dragX) / 20), pointerEvents: "none" }}>
                    {dragX <= DRAG_THRESHOLD ? t("action.releaseNewSession") : t("action.swipeNewSession")}
                  </div>
                ) : null}
              </div>

              <div className="idea-input-primary-controls" style={{ display: compactWorkbench ? undefined : "contents" }}>
                <ModeSelector mode={mode} onModeChange={setMode} compact={true} disabled={isModeLocked} onboardingId="mode-selector" />
                {mode !== "command" ? (
                  <>
                    <AgentSelector
                    agent={agent}
                    model={model}
                    mode={effectiveAgentMode}
                    effort={effectiveEffort}
                    contextLimit={effectiveContextLimit}
                    onContextLimitChange={setContextLimit}
                    agents={agents}
                    onAgentChange={(nextAgent, nextModel) => {
                      const nextStatus = agents.find((item) => item.name === nextAgent);
                      const defaults = getAgentDefaults(nextStatus, nextModel);
                      setAgent(nextAgent);
                      setModel(nextModel || defaults.model);
                      const targetId = nextModel || nextStatus?.default_model_id || nextStatus?.current_model_id;
                      const target = nextStatus?.models?.find(item => item.id === targetId);
                      setContextLimit(nextAgent === agent && effectiveContextLimit ? target?.maxContext || 0 : 0);
                      if (nextAgent !== agent) {
                        setAgentMode(defaults.mode);
                        setEffort(defaults.effort);
                        setFastService(defaults.fastService);
                      }
                    }}
                    onModeChange={readOnly ? undefined : (nextAgentMode) => setAgentMode(nextAgentMode || "")}
                    onEffortChange={(nextEffort) => setEffort(nextEffort || "")}
                    fastService={effectiveFastService}
                    onFastServiceChange={(nextFastService) => setFastService(nextFastService || "")}
                    onAgentRestart={async (targetAgent) => {
                      await probeAgent(targetAgent);
                      const items = compactWorkbench
                        ? agentsForPicker(await fetchAgentCatalog(true, { throwOnError: true }))
                        : await fetchAgents(true, { throwOnError: true });
                      setAgents(items);
                    }}
                    onAgentProcessRestart={async (targetAgent) => {
                      await restartAgent(targetAgent);
                      const items = compactWorkbench
                        ? agentsForPicker(await fetchAgentCatalog(true, { throwOnError: true }))
                        : await fetchAgents(true, { throwOnError: true });
                      setAgents(items);
                    }}
                    onModelsRefresh={async (targetAgent) => {
                      await refreshAgentModels(targetAgent);
                      const items = compactWorkbench
                        ? agentsForPicker(await fetchAgentCatalog(true, { throwOnError: true }))
                        : await fetchAgents(true, { throwOnError: true });
                      setAgents(items);
                    }}
                    compact={true}
                    warnUnavailable={isSelectedAgentUnavailable}
                    showLabel={compactWorkbench}
                    showChevron={compactWorkbench}
                    stableLayout={compactWorkbench}
                    viewportMenu
                    allowDefaultModel={compactWorkbench}
                    closeOnSelect={false}
                    defaultExpandOptions
                    onboardingId="agent-selector"
                    />
                  </>
                ) : (
                  <ShellSelector
                    shell={shell}
                    shells={shells}
                    onShellChange={setShell}
                    compact={true}
                  />
                )}
              </div>

              <div className="idea-input-secondary-controls" style={{ display: compactWorkbench ? undefined : "contents" }}>
                {mode !== "command" && permissionChoices.length > 0 ? <PermissionSelector
                  value={effectiveAgentMode}
                  choices={permissionChoices}
                  label={t("permission.label")}
                  description={t("permission.description")}
                  disabled={sending}
                  onChange={setAgentMode}
                /> : null}
                <div className="idea-input-action-controls" style={{ display: compactWorkbench ? undefined : "contents" }}>
                {allowDevices && <DevicePicker key={planRootId + planSessionKey} root={planRootId} sessionKey={planSessionKey} agents={agents} prepare={() => editorRef.current?.prepareTextInsertion("device")} />}
                <button
                data-onboarding="attachment-action"
                type="button"
                onClick={() => attachmentInputRef.current?.click()}
                disabled={!currentRootId || sending}
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "8px",
                  border: "none",
                  background: pendingAttachments.length > 0
                    ? "rgba(59,130,246,0.14)"
                    : "transparent",
                  color: pendingAttachments.length > 0
                    ? "var(--accent-color)"
                    : "var(--text-secondary)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: !currentRootId || sending ? "not-allowed" : "pointer",
                  opacity: !currentRootId || sending ? 0.35 : 1,
                }}
                title={t("action.addAttachment")}
                aria-label={t("action.addAttachment")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M12 5v14" />
                  <path d="M5 12h14" />
                </svg>
                </button>
                {ideaChromeHost ? <VoiceRecordingPopover
                  scope={`${currentRootId || ""}:${sessionHistoryKey}:${mode}`}
                  disabled={sending || mode === "command"}
                  prepareInsertion={() => editorRef.current?.prepareTextInsertion("voice")}
                  onBusyChange={setVoiceBusy}
                /> : null}
                <button
                data-onboarding="send-action"
                type="button"
                onClick={showCancel ? handleCancel : handleSend}
                disabled={voiceBusy || (showCancel ? cancelling : !canSend)}
                style={{ width: "28px", height: "28px", borderRadius: "8px", border: "none", background: showCancel ? "rgba(239,68,68,0.14)" : (canSend ? "var(--accent-color)" : "transparent"), color: showCancel ? "#ef4444" : (canSend ? "#fff" : "var(--text-secondary)"), display: "flex", alignItems: "center", justifyContent: "center", cursor: showCancel ? (cancelling ? "wait" : "pointer") : (canSend ? "pointer" : "not-allowed"), transition: "background-color 0.2s, color 0.2s, opacity 0.2s", opacity: showCancel ? 1 : (canSend ? 1 : 0.3) }}
              >
                {sending || cancelling ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "spin 1s linear infinite" }}><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                ) : showCancel ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="2.5" /></svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>
                )}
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
                </div>
              </div>
            </div>
          </div>
          </div>

          {sidebarsSwapped ? mobileFileSidebarButton : mobileSessionSidebarButton}
        </div>
        {attachedFileContext ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", padding: isMobile ? "6px 4px 0" : "0 4px" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                minWidth: 0,
                maxWidth: "100%",
                padding: "4px 8px",
                borderRadius: "999px",
                background: isDark ? "rgba(59,130,246,0.14)" : "rgba(59,130,246,0.08)",
                color: "var(--text-primary)",
                fontSize: "12px",
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: isMobile ? "96px" : "140px" }}>
                {attachedFileContext.fileName}
              </span>
              {typeof attachedFileContext.startLine === "number" && typeof attachedFileContext.endLine === "number" ? (
                <span style={{ color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                  {attachedFileContext.startLine}-{attachedFileContext.endLine}
                </span>
              ) : attachedFileContext.text ? (
                <span style={{ color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                  {getSelectionPreview(attachedFileContext.text)}
                </span>
              ) : null}
              <button
                type="button"
                onClick={onClearFileContext}
                onMouseDown={(event) => event.preventDefault()}
                onTouchStart={(event) => event.preventDefault()}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "var(--text-secondary)",
                  cursor: "pointer",
                  padding: 0,
                  lineHeight: 1,
                  fontSize: "14px",
                }}
                aria-label={t("action.removeFileContext", { name: attachedFileContext.fileName })}
                title={t("action.removeItem", { name: attachedFileContext.fileName })}
              >
                ×
              </button>
            </span>
          </div>
        ) : null}
        {pendingAttachments.length > 0 || uploadProgress ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: isMobile ? "6px 4px 0" : "0 4px" }}>
            {pendingAttachments.some((attachment) => attachment.isImage) ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))", gap: "8px" }}>
                {pendingAttachments
                  .filter((attachment) => attachment.isImage && attachment.previewUrl)
                  .map((attachment) => (
                    <div
                      key={attachment.id}
                      style={{
                        position: "relative",
                        borderRadius: "12px",
                        overflow: "hidden",
                        background: isDark ? "rgba(15,23,42,0.55)" : "rgba(15,23,42,0.06)",
                        aspectRatio: "1 / 1",
                      }}
                    >
                      <img
                        src={attachment.previewUrl}
                        alt={attachment.file.name}
                        style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPendingAttachments((prev) => {
                            const target = prev.find((item) => item.id === attachment.id);
                            if (target?.previewUrl) {
                              URL.revokeObjectURL(target.previewUrl);
                            }
                            return prev.filter((item) => item.id !== attachment.id);
                          });
                        }}
                        style={{
                          position: "absolute",
                          top: "6px",
                          right: "6px",
                          width: "22px",
                          height: "22px",
                          borderRadius: "999px",
                          border: "none",
                          background: "rgba(15,23,42,0.72)",
                          color: "#fff",
                          cursor: "pointer",
                          lineHeight: 1,
                          fontSize: "14px",
                        }}
                        aria-label={t("action.removeAttachment", { name: attachment.file.name })}
                        title={t("action.removeItem", { name: attachment.file.name })}
                      >
                        ×
                      </button>
                    </div>
                  ))}
              </div>
            ) : null}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {pendingAttachments
                .filter((attachment) => !attachment.isImage)
                .map((attachment) => (
              <span
                key={attachment.id}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  maxWidth: "220px",
                  padding: "4px 8px",
                  borderRadius: "999px",
                  background: isDark ? "rgba(59,130,246,0.14)" : "rgba(59,130,246,0.08)",
                  color: "var(--text-primary)",
                  fontSize: "12px",
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{attachment.file.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPendingAttachments((prev) => {
                      const target = prev.find((item) => item.id === attachment.id);
                      if (target?.previewUrl) {
                        URL.revokeObjectURL(target.previewUrl);
                      }
                      return prev.filter((item) => item.id !== attachment.id);
                    });
                  }}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                    padding: 0,
                    lineHeight: 1,
                    fontSize: "14px",
                  }}
                  aria-label={t("action.removeAttachment", { name: attachment.file.name })}
                  title={t("action.removeItem", { name: attachment.file.name })}
                >
                  ×
                </button>
              </span>
              ))}
              <CompactUploadProgress
                progress={uploadProgress}
                label={t("upload.attachmentsProgress")}
                statusLabel={t("upload.inProgress")}
                cancelLabel={t("upload.cancel")}
                onCancel={() => uploadAbortRef.current?.abort()}
              />
            </div>
          </div>
        ) : null}
      </div>
      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
