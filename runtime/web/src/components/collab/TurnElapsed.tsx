import { useEffect, useState } from "react";

function parseStamp(value: string) {
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`);
}

function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function TurnElapsed({ since, prefix = "" }: { since: string; prefix?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const start = parseStamp(since);
  if (!Number.isFinite(start)) return null;
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  return <>{prefix}{formatClock(seconds)}</>;
}

/** 已结束的用时：开始到完成的固定时长，没有完成时间或时间不合法时不显示。 */
export function TurnDuration({ from, to, prefix = "" }: { from: string; to?: string; prefix?: string }) {
  if (!to) return null;
  const start = parseStamp(from);
  const end = parseStamp(to);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return <>{prefix}{formatClock(Math.floor((end - start) / 1000))}</>;
}
