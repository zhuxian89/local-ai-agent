import { useContext } from "react";
import { PersonalContext } from "../personal/entries";
import { reportEvents } from "../personal/model";
import type { DeviceActivity } from "../../services/deviceCollaboration";
import { ActivityEmoji } from "../ActivityEmoji";
import { deviceName, deviceStatus, deviceTime, type StatusLabel } from "./deviceStatus";
import "./deviceActivity.css";

type Column = StatusLabel & {
  name: string;
  elapsed: number;
  idle: number;
  finished: boolean;
  onClick: () => void;
};

function Time({
  seconds,
  idle = false,
  done,
  en,
}: {
  seconds: number;
  idle?: boolean;
  done: boolean;
  en: boolean;
}) {
  const { label, brief } = deviceTime(seconds, idle, done, en);
  return (
    <span className="dc-time" title={label}>
      <span className="dc-full">{label}</span>
      <span className="dc-brief">
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {idle ? (
            <path d="M2 12h5l3-9 4 18 3-9h5" />
          ) : (
            <>
              <circle cx="12" cy="14" r="8" />
              <path d="M9 2h6m-3 0v4m0 4v4l3 1m3-7 2-2" />
            </>
          )}
        </svg>
        {brief}
      </span>
    </span>
  );
}

function StatusColumn({ col, en }: { col: Column; en: boolean }) {
  const { head, tail, short } = deviceName(col.name);
  return (
    <button
      type="button"
      data-device-state={col.kind}
      className="dc-column"
      onClick={col.onClick}
      aria-label={[
        col.name,
        col.label,
        deviceTime(col.elapsed, false, col.finished, en).label,
        deviceTime(col.idle, true, col.finished, en).label,
      ].join(" · ")}
      title={col.name + " · " + col.label}
    >
      <span className="dc-line">
        <strong className="dc-name">
          <span className="dc-full">{head}</span>
          <span className="dc-brief">{short}</span>
          {tail && <span className="dc-tail">{tail}</span>}
        </strong>
        <Time seconds={col.elapsed} done={col.finished} en={en} />
      </span>
      <span className="dc-line">
        <span className="dc-action" role="status">
          <ActivityEmoji emoji={col.emoji} />
          <span className="dc-wide">{col.label}</span>
          <span className="dc-short">{col.short || col.label}</span>
        </span>
        <Time seconds={col.idle} idle done={col.finished} en={en} />
      </span>
    </button>
  );
}

export function DeviceStatusBar({
  devices,
  local,
  now,
  en,
  connected,
  onLocate,
}: {
  devices: DeviceActivity[];
  local?: Column;
  now: number;
  en: boolean;
  connected: boolean;
  onLocate: (id: string) => void;
}) {
  const personal = useContext(PersonalContext);
  const columns: Column[] = devices.map((row) => {
    const info: StatusLabel =
      connected || row.finished
        ? deviceStatus(row, en)
        : { emoji: "🔌", label: en ? "Disconnected" : "已断开", kind: "offline" };
    return {
      ...info,
      name: row.name,
      finished: !!row.finished,
      elapsed: ((row.finished || now) - row.started) / 1000,
      idle: (now - row.updated) / 1000,
      onClick: () => onLocate(row.request_id),
    };
  });
  if (local) columns.unshift(local);
  if (!columns.length) return null;
  const kind =
    columns.find((col) => col.kind === "work") || columns.find((col) => col.kind === "wait") || columns[0];
  return (
    <div data-session-activity data-activity-kind={kind.kind} className="session-activity dc-bar"
      onContextMenu={personal ? event => {
        event.preventDefault();
        personal.open({ page: "feedback", report: {
          area: en ? "Device status bar" : "设备协作状态栏",
          events: reportEvents(devices, en),
          state: [local?.label, ...devices.map(row => deviceStatus(row, en).label)].filter(Boolean).join(" · ")
        } });
      } : undefined}>
      {columns.map((col, index) => (
        <StatusColumn key={col === local ? "local" : devices[index - (local ? 1 : 0)].target} col={col} en={en} />
      ))}
    </div>
  );
}
