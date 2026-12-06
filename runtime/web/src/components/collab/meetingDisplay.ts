import type { AgentStatus } from "../../services/agents";
import type { CollabMemberSlot } from "../../services/collab";
import type { MeetingItem, MeetingPosition, MeetingTurn } from "../../services/collabMeeting";
import { collabPermissionLabel, compactCollabModelLabel, meetingTurnModel, resolveCollabModelInfo } from "./collabModelDisplay";

export const meetingTurnStatus = {
  pending: "待发言",
  running: "发言中",
  delivering: "交付中",
  waiting_user: "待继续",
  failed: "发言失败",
  done: "已交付",
} satisfies Record<MeetingTurn["status"], string>;

// 议题区底部三个动作的说明：只出现在悬停提示里（手机上没有悬停，靠按钮文字和状态行讲清楚）。
export const DISCUSS_HINT = "只让成员讨论还没谈拢的议题，再来一轮";
export const DECIDE_HINT = "你逐条选定每个议题的结论，不必等讨论轮次跑完";
export const REOPEN_HINT = "对计划不满意：写下纠正方向，成员重新讨论一轮后再生成新计划";
export const OVERRIDE_HINT = "不采用任何成员的结论，由你写下方向，直接生成正式计划";

export function meetingMemberAlias(index: number) {
  return `成员${index + 1}`;
}

export function meetingPermissionChoices(member: CollabMemberSlot, agents: AgentStatus[]) {
  const modes = agents.find((agent) => agent.name === member.agent)?.modes || [];
  return ["", "agent-default", ...modes.map((mode) => mode.id)].map((id) => ({
    id,
    label: collabPermissionLabel({ ...member, permission_mode: id }, true, agents),
  }));
}

export function describeMeetingMember(member: CollabMemberSlot, index: number, agents: AgentStatus[], turn?: MeetingTurn) {
  const { agent, model } = turn ? meetingTurnModel(turn, member) : member;
  const info = resolveCollabModelInfo(agent, model, agents, undefined, { resolveDefaultFromAgent: !turn?.agent });
  const alias = meetingMemberAlias(index);
  return {
    agent: agent || member.agent,
    agentLabel: info.agentLabel,
    alias,
    label: `${alias} · ${compactCollabModelLabel(info)}`,
    title: `${alias} · ${info.agentLabel} · ${info.modelLabel}`,
    modelLabel: info.modelLabel,
  };
}

export function meetingCandidateLabel(candidates: MeetingPosition[] | undefined, version?: string) {
  const index = candidates?.findIndex((candidate) => candidate.version_id === version) ?? -1;
  if (!candidates || index < 0) return "";
  return [`方案 ${index + 1}`, candidates[index].title].filter(Boolean).join(" · ");
}

export type MeetingItemState = "aligned" | "stalled" | "disputed" | "pending";

export const meetingItemStateLabels: Record<MeetingItemState, string> = {
  aligned: "共识",
  stalled: "僵持",
  disputed: "分歧",
  pending: "待表态",
};

/**
 * 议题状态。没有人反对、只是还有成员没有有效表态（未交付、漏答、引文或理由不合格）的议题叫「待表态」，
 * 它不是分歧：不需要作者裁决，再问没表态的成员即可。单议题选方案的条目沿用原有判定。
 */
export function meetingItemState(item: MeetingItem): MeetingItemState {
  if (item.aligned) return "aligned";
  if (item.stalled) return "stalled";
  if (item.candidates) return "disputed";
  const positions = item.positions || [];
  const pending = !positions.some((position) => position.stance === "disagree") &&
    positions.some((position) => position.stance === "unconfirmed");
  return pending ? "pending" : "disputed";
}
