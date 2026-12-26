import type { Consultation } from "../services/chatConsult";
import { useEffect, useMemo, useState } from "react";
import {
  sessionService,
  type CompactNotice,
  type ExchangeAux,
  type PlanUpdate,
  type TodoUpdate,
  type ToolCall,
  type TurnDiffUpdate,
} from "../services/session";
import { translateNow } from "../i18n";
import { readActivityFacts } from "../services/activityFacts";

type ExchangeLike = {
  seq?: number;
  role?: string;
  agent?: string;
  model?: string;
  model_display_name?: string;
  consult?: Consultation;
  effort?: string;
  fast_service?: string;
  hidden?: boolean;
  content?: string;
  thought_id?: string;
  context_window?: {
    totalTokens: number;
    modelContextWindow: number;
  };
  timestamp?: string;
  toolCall?: ToolCall;
  todoUpdate?: TodoUpdate;
  planUpdate?: PlanUpdate;
  compactNotice?: CompactNotice;
  pending_ack?: boolean;
};

type ExchangeAuxMapLike = Record<string, ExchangeAux[]>;

export type TimelineItem =
  | {
      id: string;
      type: "user_text" | "assistant_text";
      content: string;
      timestamp?: string;
      agent?: string;
      model?: string;
      modelDisplayName?: string;
      consult?: Consultation;
      firstSegment?: boolean;
      effort?: string;
      fastService?: string;
      hidden?: boolean;
      pendingAck?: boolean;
      seq?: number;
      showContextWindow?: boolean;
      contextWindow?: {
        totalTokens: number;
        modelContextWindow: number;
      };
    }
  | { id: string; type: "thought"; content: string }
  | { id: string; type: "tool"; toolCall: ToolCall; agent?: string; sourceTurnKey?: string }
  | { id: string; type: "todo"; todoUpdate: TodoUpdate; timestamp?: string }
  | { id: string; type: "plan"; planUpdate: PlanUpdate; timestamp?: string }
  | { id: string; type: "compact"; compactNotice: CompactNotice; timestamp?: string }
  | { id: string; type: "turn_diff"; turnDiff: TurnDiffUpdate; timestamp?: string };

type UseSessionStreamResult = {
  timeline: TimelineItem[];
  isStreaming: boolean;
  streamVersion: number;
  streamStatusText: string;
  lastEventAt: number;
};

type ContextWindowLike = {
  totalTokens: number;
  modelContextWindow: number;
};

function hashText(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function stableTimelineID(
  prefix: string,
  index: number,
  content: string,
  timestamp?: string,
  agent?: string,
): string {
  return `${prefix}:${index}:${timestamp || ""}:${agent || ""}:${hashText(content)}`;
}

function normalizeRole(role?: string): string {
  return (role || "").toLowerCase();
}

function normalizeToolCallStatus(status?: string): string {
  const value = (status || "").toLowerCase();
  if (value === "completed") return "complete";
  if (value === "pending") return "running";
  return value || "running";
}

function normalizeToolCall(input: ToolCall): ToolCall {
  const raw = input as ToolCall & {
    toolCallId?: string;
    tool_call_id?: string;
  };
  const callId = raw.callId || raw.toolCallId || raw.tool_call_id || "";
  const facts = readActivityFacts(raw.activity);
  return {
    ...input,
    callId,
    status: normalizeToolCallStatus(facts?.outcome || raw.status),
  };
}

function settleRunningTools(items: TimelineItem[]): TimelineItem[] {
  return items.map((item) => {
    if (item.type !== "tool") return item;
    const kind = (item.toolCall.kind || "").toLowerCase();
    if (kind === "ask_user" || kind === "task") return item;
    const status = (item.toolCall.status || "").toLowerCase();
    if (
      status === "running" ||
      status === "in_progress" ||
      status === "pending"
    ) {
      return {
        ...item,
        toolCall: {
          ...item.toolCall,
          // Ending a turn is not proof that each outstanding tool succeeded.
          status: "unknown",
        },
      };
    }
    return item;
  });
}

function assistantSegmentItem(
  index: number,
  ex: ExchangeLike,
  content: string,
  segmentIndex: number,
  includeContextWindow: boolean,
): TimelineItem | null {
  if (!content) {
    return null;
  }
  return {
    id: stableTimelineID(
      "assistant",
      index * 1000 + segmentIndex,
      content,
      ex.timestamp,
      ex.agent,
    ),
    type: "assistant_text",
    content,
    timestamp: ex.timestamp,
    agent: ex.consult?.agent || ex.agent,
    model: ex.consult?.model || ex.model,
    consult: ex.consult,
    firstSegment: segmentIndex === 0,
    modelDisplayName: ex.consult ? undefined : ex.model_display_name,
    effort: ex.consult ? undefined : ex.effort,
    fastService: ex.consult ? undefined : ex.fast_service,
    seq: ex.seq,
    showContextWindow: includeContextWindow,
    contextWindow: includeContextWindow ? ex.context_window : undefined,
  };
}

function buildAssistantTimeline(
  ex: ExchangeLike,
  index: number,
  auxList: ExchangeAux[],
): TimelineItem[] {
  const content = ex.content || "";
  const turnDiff = [...auxList].reverse().find((aux) => !!aux.turn_diff?.diff.trim())?.turn_diff;
  const inlineAux = auxList.filter((aux) => !aux.turn_diff);
  if (!inlineAux.length) {
    const single = assistantSegmentItem(index, ex, content, 0, true);
    const out: TimelineItem[] = single ? [single] : [];
    if (turnDiff) {
      out.push({
        id: turnDiff.turnId || stableTimelineID("turn-diff", index, turnDiff.diff, ex.timestamp, ex.agent),
        type: "turn_diff",
        turnDiff,
        timestamp: ex.timestamp,
      });
    }
    return out;
  }

  const lineStarts: number[] = content ? [0] : [];
  for (let i = content.indexOf("\n"); i >= 0; i = content.indexOf("\n", i + 1)) {
    lineStarts.push(i + 1);
  }
  const out: TimelineItem[] = [];
  const normalizedAux = inlineAux.map((aux, auxIndex) => {
    const line = Math.max(0, Math.min(lineStarts.length, Number(aux.line || 0)));
    const nextLine = lineStarts[line] ?? content.length;
    const endOfLine = line > 0 && line < lineStarts.length ? nextLine - 1 : nextLine;
    if (line > 0 && aux.column && aux.column > 0) {
      const offset = Math.min(lineStarts[line - 1] + aux.column, endOfLine);
      return { ...aux, line, auxIndex, offset, resume: offset };
    }
    return { ...aux, line, auxIndex, offset: endOfLine, resume: nextLine };
  });
  normalizedAux.sort((a, b) => a.offset - b.offset || a.resume - b.resume || a.auxIndex - b.auxIndex);

  let emitted = 0;
  let segmentIndex = 0;
  for (const aux of normalizedAux) {
    if (aux.offset > emitted) {
      const segment = assistantSegmentItem(
        index,
        ex,
        content.slice(emitted, aux.offset),
        segmentIndex,
        false,
      );
      if (segment) {
        out.push(segment);
        segmentIndex += 1;
      }
    }
    emitted = Math.max(emitted, aux.resume);
    if (aux.thought) {
      out.push({
        id:
          aux.thought_id ||
          stableTimelineID(
            "thought",
            index * 1000 + segmentIndex,
            aux.thought,
            ex.timestamp,
            ex.agent,
          ),
        type: "thought",
        content: aux.thought,
      });
      segmentIndex += 1;
    } else if (aux.plan) {
      out.push({
        id:
          aux.plan.id ||
          stableTimelineID(
            "plan",
            index * 1000 + segmentIndex,
            aux.plan.content || "",
            ex.timestamp,
            ex.agent,
          ),
        type: "plan",
        planUpdate: aux.plan,
        timestamp: ex.timestamp,
      });
      segmentIndex += 1;
    } else if (aux.todo) {
      out.push({
        id: stableTimelineID(
          "todo",
          index * 1000 + segmentIndex,
          JSON.stringify(aux.todo),
          ex.timestamp,
          ex.agent,
        ),
        type: "todo",
        todoUpdate: aux.todo,
        timestamp: ex.timestamp,
      });
      segmentIndex += 1;
    } else if (aux.compact) {
      out.push({
        id:
          aux.compact.id ||
          stableTimelineID(
            "compact",
            index * 1000 + segmentIndex,
            JSON.stringify(aux.compact),
            ex.timestamp,
            ex.agent,
          ),
        type: "compact",
        compactNotice: aux.compact,
        timestamp: ex.timestamp,
      });
      segmentIndex += 1;
    } else if (aux.toolcall) {
      const normalizedTool = normalizeToolCall(aux.toolcall);
      out.push({
        id:
          normalizedTool.callId ||
          stableTimelineID(
            "tool",
            index * 1000 + segmentIndex,
            JSON.stringify(normalizedTool),
            ex.timestamp,
            ex.agent,
          ),
        type: "tool",
        toolCall: normalizedTool,
      });
      segmentIndex += 1;
    }
  }

  if (emitted < content.length) {
    const segment = assistantSegmentItem(
      index,
      ex,
      content.slice(emitted),
      segmentIndex,
      true,
    );
    if (segment) {
      out.push(segment);
      segmentIndex += 1;
    }
  } else if (normalizedAux[normalizedAux.length - 1].line === lineStarts.length) {
    for (let i = out.length - 1; i >= 0; i -= 1) {
      const item = out[i];
      if (item.type === "assistant_text") {
        out[i] = {
          ...item,
          showContextWindow: true,
          contextWindow: ex.context_window,
        };
        break;
      }
    }
  }

  if (turnDiff) {
    out.push({
      id: turnDiff.turnId || stableTimelineID("turn-diff", index, turnDiff.diff, ex.timestamp, ex.agent),
      type: "turn_diff",
      turnDiff,
      timestamp: ex.timestamp,
    });
  }

  return out;
}

function normalizeAgentName(agent?: string): string | undefined {
  const value = (agent || "").trim().toLowerCase();
  return value || undefined;
}

function toolContext(call: ToolCall, exchangeAgent?: string, userTurnKey?: string): { agent?: string; sourceTurnKey?: string } {
  const facts = readActivityFacts(call.activity);
  const agent = facts?.agent || normalizeAgentName(exchangeAgent);
  return {
    agent,
    sourceTurnKey: facts?.nativeTurnId ? JSON.stringify(["native", facts.agent, facts.nativeTurnId]) : userTurnKey,
  };
}

function withActivityContext(item: TimelineItem, agent?: string, sourceTurnKey?: string): TimelineItem {
  return item.type === "tool" ? { ...item, ...toolContext(item.toolCall, agent, sourceTurnKey) } : item;
}

export function buildBaseTimeline(
  exchanges: ExchangeLike[],
  exchangeAux: ExchangeAuxMapLike,
): TimelineItem[] {
  const out: TimelineItem[] = [];
  let inferredSeq = 0;
  let nextLiveSeq = 0;
  let sourceTurnKey: string | undefined;
  let turnAgent: string | undefined;
  for (let index = 0; index < exchanges.length; index += 1) {
    const ex = exchanges[index];
    const role = normalizeRole(ex.role);
    const content = ex.content || "";
    if (role === "user") {
      const persistedSeq = Number(ex.seq || 0);
      if (persistedSeq > nextLiveSeq) nextLiveSeq = persistedSeq;
      const userAgent = normalizeAgentName(ex.agent);
      turnAgent = userAgent;
      if (persistedSeq > 0) {
        sourceTurnKey = `user:${persistedSeq}`;
      } else if (ex.timestamp || userAgent) {
        nextLiveSeq += 1;
        sourceTurnKey = `user:${nextLiveSeq}`;
      } else {
        sourceTurnKey = undefined;
      }
      inferredSeq += 1;
      const seq = persistedSeq > 0 ? persistedSeq : inferredSeq;
      if (!content) continue;
      out.push({
        id: stableTimelineID("user", index, content, ex.timestamp, ex.agent),
        type: "user_text",
        content,
        timestamp: ex.timestamp,
        agent: ex.agent,
        model: ex.model,
        modelDisplayName: ex.model_display_name,
        effort: ex.effort,
        fastService: ex.fast_service,
        hidden: ex.hidden === true,
        pendingAck: ex.pending_ack === true,
        seq,
      });
      // Older imports can have a tools-only response attached after a known
      // user anchor; there is no fabricated assistant text or sequence.
      if (persistedSeq > 0) {
        out.push(...buildAssistantTimeline({ ...ex, content: "", seq }, index, exchangeAux[String(seq)] || [])
          .map(item => withActivityContext(item, userAgent, sourceTurnKey)));
      }
      continue;
    }
    if (role === "agent" || role === "assistant") {
      const persistedSeq = Number(ex.seq || 0);
      if (persistedSeq > nextLiveSeq) nextLiveSeq = persistedSeq;
      const resolvedAgent = normalizeAgentName(ex.agent) || turnAgent;
      if (resolvedAgent) turnAgent = resolvedAgent;
      inferredSeq += 1;
      const seq = persistedSeq > 0 ? persistedSeq : inferredSeq;
      // Streaming text has no persisted seq. Its display position can match
      // an older exchange when history has gaps, so it cannot identify aux.
      const auxList = persistedSeq > 0 ? exchangeAux[String(ex.seq)] || [] : [];
      out.push(...buildAssistantTimeline({ ...ex, seq }, index, auxList).map(item => withActivityContext(item, resolvedAgent, sourceTurnKey)));
      continue;
    }
    if (role === "thought") {
      if (!content) continue;
      out.push({
        id:
          ex.thought_id ||
          stableTimelineID("thought", index, content, ex.timestamp, ex.agent),
        type: "thought",
        content,
      });
      continue;
    }
    if (role === "tool") {
      if (!ex.toolCall) continue;
      const normalizedTool = normalizeToolCall(ex.toolCall);
      out.push({
        id:
          normalizedTool.callId ||
          stableTimelineID(
            "tool",
            index,
            JSON.stringify(normalizedTool),
            ex.timestamp,
            ex.agent,
          ),
        type: "tool",
        toolCall: normalizedTool,
        ...toolContext(normalizedTool, ex.agent, sourceTurnKey),
      });
      continue;
    }
    if (role === "todo") {
      if (!ex.todoUpdate) continue;
      out.push({
        id: stableTimelineID(
          "todo",
          index,
          JSON.stringify(ex.todoUpdate),
          ex.timestamp,
          ex.agent,
        ),
        type: "todo",
        todoUpdate: ex.todoUpdate,
        timestamp: ex.timestamp,
      });
      continue;
    }
    if (role === "plan") {
      if (!ex.planUpdate) continue;
      out.push({
        id: ex.planUpdate.id || stableTimelineID("plan", index, ex.planUpdate.content || "", ex.timestamp, ex.agent),
        type: "plan",
        planUpdate: ex.planUpdate,
        timestamp: ex.timestamp,
      });
      continue;
    }
    if (role === "compact") {
      if (!ex.compactNotice) continue;
      out.push({
        id: ex.compactNotice.id || stableTimelineID("compact", index, JSON.stringify(ex.compactNotice), ex.timestamp, ex.agent),
        type: "compact",
        compactNotice: ex.compactNotice,
        timestamp: ex.timestamp,
      });
    }
  }
  return out;
}

export function useSessionStream(
  sessionKey: string | null,
  exchanges: ExchangeLike[] = [],
  exchangeAux: ExchangeAuxMapLike = {},
  _sessionContextWindow?: ContextWindowLike,
  sessionPending = false,
): UseSessionStreamResult {
  const [streamState, setStreamState] = useState({ sessionKey, isStreaming: false });
  const [streamVersion, setStreamVersion] = useState(0);
  const isStreaming = streamState.sessionKey === sessionKey ? streamState.isStreaming
    : !!sessionKey && sessionPending && sessionService.isSessionStreaming(sessionKey);
  // Read the current session's snapshot during render. Effect-local state would
  // briefly show the previous session's activity before resubscription settles.
  const activity = sessionKey ? sessionService.getSessionActivity(sessionKey) : undefined;

  // Context snapshots belong to individual replies. Session-level totals may
  // belong to a newer pending turn and must never fill an older reply.
  const baseTimeline = useMemo(
    () => buildBaseTimeline(exchanges, exchangeAux),
    [exchanges, exchangeAux],
  );

  useEffect(() => {
    setStreamVersion(0);
    const setIsStreaming = (value: boolean) => setStreamState({ sessionKey, isStreaming: value });
    if (!sessionKey) {
      setIsStreaming(false);
      return;
    }
    setIsStreaming(
      sessionPending && sessionService.isSessionStreaming(sessionKey),
    );

    const unsubscribe = sessionService.subscribe(sessionKey, {
      onUserMessage: () => {
        setStreamVersion((value) => value + 1);
        setIsStreaming(sessionService.isSessionStreaming(sessionKey));
      },
      onStream: () => {
        // The service records arrival time even while this viewer is unmounted.
        // Replaying buffered events must not reset the silence timer or status.
        setStreamVersion((value) => value + 1);
        setIsStreaming(sessionService.isSessionStreaming(sessionKey));
      },
      onDone: () => {
        setIsStreaming(false);
      },
      onError: () => {
        setIsStreaming(false);
      },
    });

    return () => {
      unsubscribe();
    };
  }, [sessionKey, sessionPending]);

  return {
    timeline: sessionPending || isStreaming ? baseTimeline : settleRunningTools(baseTimeline),
    isStreaming,
    streamVersion,
    streamStatusText: activity?.recoveryMessage != null
      ? activity.recoveryMessage || translateNow("session.recovering") : "",
    lastEventAt: activity?.lastEventAt || 0,
  };
}
