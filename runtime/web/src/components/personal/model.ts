import type { DeviceActivity } from "../../services/deviceCollaboration";
import type { SystemStats } from "../../services/systemStats";

export type Kind = "computers" | "git";
export type Tool = {
  name: string;
  sort: "" | "cpu" | "memory";
  threshold: number;
  gigabytes: boolean;
  checkVersion: boolean;
  changedOnly: boolean;
  source?: string;
};
export type Shelf = Partial<Record<Kind, Tool>>;
export type ComputerRow = {
  id: string;
  name: string;
  online: boolean;
  error?: string;
  computer?: { version: string; target?: string; os: string; stats?: SystemStats; error?: string };
};
export type Report = { area: string; events: string[]; state: string };
export type Evidence = { key: string; name: string; updated: string };
export type Proposal = { title: string; reason: string; change: string; refs: number[] };
export type SavedIdea = {
  created: number;
  idea?: Proposal;
  evidence: Evidence[];
  draft?: string;
  ignored?: boolean;
};

export function inferKind(text: string): Kind | undefined {
  if (/(?:git\b|工作树|分支|未提交|暂存区)/i.test(text)) return "git";
  if (/(?:电脑|设备|服务器|节点|后台|运行版本|cpu|内存|负载|memory|server|host load)/i.test(text))
    return "computers";
}

export function defaults(kind: Kind, en: boolean, source?: string): Tool {
  return {
    name: kind === "git" ? (en ? "Project changes" : "多项目 Git 改动") : en ? "Computer status" : "电脑状态",
    sort: "",
    threshold: 90,
    gigabytes: false,
    checkVersion: false,
    changedOnly: true,
    source,
  };
}

export function parseTool(raw: unknown, base: Tool): Tool {
  if (!raw || typeof raw !== "object") throw new Error("工具设置无效 / Invalid settings");
  const { sort, threshold, gigabytes, checkVersion, changedOnly } = raw as Tool;
  if (
    !["", "memory", "cpu"].includes(sort) ||
    !Number.isInteger(threshold) ||
    threshold < 1 ||
    threshold > 100 ||
    [gigabytes, checkVersion, changedOnly].some((v) => typeof v !== "boolean")
  )
    throw new Error("工具设置无效 / Invalid settings");
  return { ...base, sort, threshold, gigabytes, checkVersion, changedOnly };
}

export function proposalFrom(raw: unknown, count: number): Proposal | null {
  if (raw === null) return null;
  const p = raw as Proposal;
  if (
    !p ||
    ![p.title, p.reason, p.change].every((v) => typeof v === "string" && v.trim() && v.length <= 1200) ||
    !Array.isArray(p.refs) ||
    new Set(p.refs).size < 2 ||
    !p.refs.every((i) => Number.isInteger(i) && i >= 1 && i <= count)
  ) {
    throw new Error("建议缺少可核对的来源 / Missing supporting sessions");
  }
  return { title: p.title, reason: p.reason, change: p.change, refs: [...new Set(p.refs)] };
}

export function ordered<T extends ComputerRow>(rows: T[], sort: Tool["sort"]) {
  if (!sort) return rows;
  const key = sort === "cpu" ? "cpu_percent" : "mem_percent";
  return [...rows].sort((a, b) => (b.computer?.stats?.[key] ?? -1) - (a.computer?.stats?.[key] ?? -1));
}

// Never include the remote task, reply, tool arguments or question text in a report.
export function reportEvents(rows: DeviceActivity[], en: boolean) {
  const names: Record<string, string> = {
    completed: "已回信",
    running: "处理中",
    failed: "失败",
    waiting_for_user: "等待确认",
    target_busy: "设备忙",
    submitted: "已派发",
    cancelled: "已取消",
    needs_project: "等待选择项目",
    interrupted: "已中断",
  };
  return rows
    .slice(-5)
    .flatMap((r, i) => {
      const device = (en ? "Peer " : "设备 ") + (i + 1);
      return [
        { at: r.started, text: device + (en ? " submitted" : " 已派发") },
        { at: r.finished || r.updated, text: device + " · " + (en ? r.status : names[r.status] || r.status) },
      ];
    })
    .filter((e) => e.at > 0)
    .sort((a, b) => a.at - b.at)
    .map((e) => new Date(e.at).toLocaleTimeString() + "  " + e.text);
}
