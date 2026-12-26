import { protectedJSON } from "./api";
import type { ToolCall } from "./session";
import { appPath, appURL } from "./base";

export type Device = {
  id: string;
  name: string;
  online: boolean;
  project: string;
  match?: string;
  problem?: string;
};
export type DeviceSettings = {
  enabled: boolean;
  root: string;
  agent: string;
  model: string;
  mode: string;
  effort: string;
  fast_service: "" | "on" | "off";
};
type Preferences = { settings: DeviceSettings; projects: { id: string; name: string }[] };
const path = "/api/device-collaboration";

export function listDevices(root: string, key: string, signal?: AbortSignal) {
  return protectedJSON<Device[]>(appURL(path, new URLSearchParams({ root_id: root, session_key: key })), {
    signal,
  });
}

export function deviceProject(d: Device, en: boolean) {
  if (!d.online) return en ? "Offline" : "离线";
  if (d.problem) return d.problem;
  if (d.match === "ambiguous") return en ? "Choose a project in chat" : "发送后选择项目";
  if (!d.project) return en ? "Match on send" : "发送时匹配";
  return d.project + (d.match === "default" ? (en ? " (default)" : "（默认）") : "");
}
export function deviceSettings() {
  return protectedJSON<Preferences>(appPath(path + "/settings"));
}
export function saveDeviceSettings(settings: DeviceSettings) {
  return protectedJSON<DeviceSettings>(appPath(path + "/settings"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
}
export function checkDeviceMention(text: string) {
  return protectedJSON<{ matched: boolean }>(appPath(path + "/check"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

export type DeviceActivity = {
  request_id: string;
  version: number;
  target: string;
  name: string;
  task: string;
  seq: number;
  status:
    | "submitted"
    | "running"
    | "waiting_for_user"
    | "needs_project"
    | "unknown"
    | "completed"
    | "cancelled"
    | "failed"
    | "target_busy"
    | "interrupted"
    | "deleted";
  project?: string;
  match?: string;
  started: number;
  updated: number;
  finished?: number;
  choices?: { id: string; name: string }[];
  progress?: { operation: string; subject?: string };
  question?: ToolCall;
  reply?: string;
};

export function deviceActivities(root: string, key: string, signal: AbortSignal, id = "") {
  const query = new URLSearchParams({ activity: "1", root_id: root, session_key: key, request_id: id });
  return protectedJSON<{ items: DeviceActivity[]; now: number }>(appURL(path, query), { signal });
}

export async function controlDevice(
  root: string,
  key: string,
  id: string,
  action:
    | { op: "cancel" }
    | { op: "select"; choice: string }
    | { op: "answer"; tool_id: string; answers: Record<string, string> },
) {
  const query = new URLSearchParams({ root_id: root, session_key: key });
  await protectedJSON(appURL(path, query), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ request_id: id, ...action }),
  });
}
