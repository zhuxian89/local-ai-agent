import type { ComponentProps } from "react";
import type { ActivityEmoji } from "../ActivityEmoji";
import type { DeviceActivity } from "../../services/deviceCollaboration";
import type { ToolCall } from "../../services/session";
import { readActivityFacts, type ActivityOperation } from "../../services/activityFacts";
import { toolReaction } from "../../services/activityReaction";
import { activitySubject } from "../../services/toolActivitySummary";

export type StatusLabel = {
  emoji: ComponentProps<typeof ActivityEmoji>["emoji"];
  label: string;
  short?: string;
  kind: "work" | "done" | "wait" | "error" | "offline" | "reply";
};

const actions = {
  read: ["正在读取", "读", "Reading"],
  list: ["正在查看目录", "看", "Listing"],
  search: ["正在搜索", "查", "Searching"],
  web_search: ["正在搜索网页", "搜", "Searching web"],
  execute: ["正在执行", "跑", "Running"],
  file_change: ["正在修改", "改", "Editing"],
  fetch: ["正在获取网页", "获取", "Fetching"],
  mcp: ["正在调用工具", "调用", "Calling"],
  task: ["正在分派任务", "分派", "Delegating"],
};

function toolLabel(operation: string, value: string, en: boolean) {
  if (!Object.prototype.hasOwnProperty.call(actions, operation)) return;
  const op = operation as keyof typeof actions;
  const [full, short, english] = actions[op];
  const subject = value.replace(/\s+/g, " ").trim();
  const name = ["read", "list", "file_change"].includes(op)
    ? subject.split(/[/\\]/).filter(Boolean).pop()
    : subject;
  return {
    emoji: toolReaction(op).emoji,
    label: [en ? english : full, subject].filter(Boolean).join(" "),
    short: name ? (en ? name : short + name) : en ? english : full.slice(2),
  };
}

export function localAction(call: ToolCall, operation: ActivityOperation, en: boolean) {
  const facts = readActivityFacts(call.activity);
  if (facts?.actions && facts.actions.length > 1) return;
  const op = facts?.actions?.[0]?.type || operation;
  return toolLabel(op, activitySubject(call, op), en)?.short;
}

export function deviceStatus(row: DeviceActivity, en: boolean): StatusLabel {
  switch (row.status) {
    case "submitted":
      return {
        kind: "work",
        emoji: "🔄",
        label: en ? "Contacting device" : "正在联系",
        short: en ? "Calling" : "联系中",
      };
    case "needs_project":
      return {
        kind: "wait",
        emoji: "💬",
        label: en ? "Choose a project" : "请选择协作项目",
        short: en ? "Choose" : "选项目",
      };
    case "waiting_for_user":
      return {
        kind: "wait",
        emoji: "💬",
        label: en ? "Waiting for you" : "等你确认",
        short: en ? "Review" : "待确认",
      };
    case "unknown":
      return {
        kind: "offline",
        emoji: "🔌",
        label: en ? "Awaiting receipt" : "回执待确认",
        short: en ? "Offline" : "待回执",
      };
    case "completed":
      return { kind: "reply", emoji: "👍", label: en ? "Replied" : "已回信" };
    case "cancelled":
      return { kind: "done", emoji: "👍", label: en ? "Stopped" : "已停止" };
    case "running":
      break;
    default:
      return {
        kind: "error",
        emoji: "😱",
        label: en ? "Could not finish" : "未能完成",
        short: en ? "Failed" : "未完成",
      };
  }
  const op = row.progress?.operation || "";
  switch (op) {
    case "think":
      return { kind: "work", emoji: "🤔", label: en ? "Thinking" : "正在思考", short: en ? "Thinking" : "思考中" };
    case "reply":
      return {
        kind: "work",
        emoji: "✏️",
        label: en ? "Writing a reply" : "正在写回信",
        short: en ? "Writing" : "写回信",
      };
    case "plan":
      return { kind: "work", emoji: "✍️", label: en ? "Updating plan" : "更新计划" };
    case "compact":
      return {
        kind: "work",
        emoji: "✍️",
        label: en ? "Compacting" : "压缩上下文",
        short: en ? "Compact" : "压缩中",
      };
  }
  const action = toolLabel(op, row.progress?.subject || "", en);
  return action
    ? { kind: "work", ...action }
    : { kind: "work", emoji: "👀", label: en ? "Working" : "正在处理", short: en ? "Busy" : "处理中" };
}

export function deviceName(name: string) {
  const tail = name.match(/\d{1,4}[A-Za-z]?$/)?.[0] || "";
  const head = name.slice(0, name.length - tail.length);
  const first = head
    .split(/[-\s_·]/, 1)[0]
    .replace(/^windows$/i, "Win")
    .replace(/^macbook$/i, "Mac");
  const chars = Array.from(first || head);
  return { head, tail, short: chars.slice(0, /^[\x00-\x7F]*$/.test(first) ? 5 : 3).join("") };
}

const two = (n: number) => String(n).padStart(2, "0");
export function deviceTime(seconds: number, idle: boolean, done: boolean, en: boolean) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const full = s < 60 ? s + (en ? "s" : " 秒") : (h ? h + ":" + two(m % 60) : m) + ":" + two(s % 60);
  const brief =
    h >= 100 ? Math.floor(h / 24) + "d" : h >= 10 ? h + "h" : h ? h + "h" + two(m % 60) : m ? full : s + "s";
  const label = idle
    ? en
      ? "Updated " + full + " ago"
      : "上次更新 " + full + (s < 60 ? "前" : " 前")
    : (en ? (done ? "Took " : "Elapsed ") : done ? "用时 " : "已等待 ") + full;
  return { label, brief };
}
