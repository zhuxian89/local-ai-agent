import React, { useState, useEffect } from "react";
import { formatGB, pushHistory, sparkPaths, type HistoryPoint } from "../../services/systemStats";
import { ordered, type ComputerRow, type Tool, type Report } from "./model";
import { loadComputers } from "./api";

type Reading = ComputerRow & { cpu: HistoryPoint[]; memory: HistoryPoint[] };
function update(old: Reading[], items: ComputerRow[], t: number): Reading[] {
  return items.map((r) => {
    const prev = old.find((x) => x.id === r.id);
    const sample = r.computer?.stats;
    return {
      ...r,
      cpu: sample ? pushHistory(prev?.cpu || [], { t, v: sample.cpu_percent }) : [],
      memory: sample ? pushHistory(prev?.memory || [], { t, v: sample.mem_percent }) : [],
    };
  });
}

function Metric({
  points,
  limit,
  extra,
  now,
}: {
  points: HistoryPoint[];
  limit: number;
  extra?: string;
  now: number;
}) {
  if (!points.length) return <span>—</span>;
  const value = points[points.length - 1].v;
  const series = sparkPaths(points, now, 96, 28);
  return (
    <span className="pt-metric" data-high={value >= limit}>
      <strong>{Math.round(value)}%</strong>
      {extra && <small>{extra}</small>}
      {points.length > 1 ? (
        <svg viewBox="0 0 96 28" preserveAspectRatio="none" aria-hidden="true">
          <path d={series.area} fill="currentColor" opacity=".12" />
          <path
            d={series.line}
            stroke="currentColor"
            fill="none"
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : (
        <progress value={value} max="100" />
      )}
    </span>
  );
}

export function Computers({ en, tool, feedback }: { en: boolean; tool: Tool; feedback: (r: Report) => void }) {
  const [rows, setRows] = useState<Reading[]>([]);
  const [at, setAt] = useState(0);
  const [refresh, bump] = useState(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [selected, select] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer = 0,
      fetching = false;
    async function load() {
      window.clearTimeout(timer);
      if (fetching || document.hidden) return;
      fetching = true;
      setReading(true);
      try {
        const response = await loadComputers(controller.signal);
        if (controller.signal.aborted) return;
        const stamp = Date.now();
        setRows((old) => update(old, response.items, stamp));
        setAt(stamp);
        setError(response.error || "");
      } catch (e) {
        if (controller.signal.aborted) return;
        setError((e as Error).message);
        setRows([]);
        setAt(0);
      } finally {
        fetching = false;
        if (!controller.signal.aborted) {
          setReading(false);
          timer = window.setTimeout(load, 5000);
        }
      }
    }
    void load();
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [refresh]);
  const different = rows.filter((r) => r.computer?.target && r.computer.target !== r.computer.version);
  return (
    <>
      <div className="pt-line">
        <small>
          {at ? new Date(at).toLocaleTimeString() : ""}{" "}
          {en ? "Read-only · every 5s while open" : "只读 · 打开时每 5 秒更新"}
        </small>
        <button disabled={reading} onClick={() => bump((v) => v + 1)}>
          {reading ? (en ? "Reading…" : "读取中…") : en ? "Refresh" : "刷新"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {tool.checkVersion &&
        different.map((r) => (
          <p key={r.id} className="pt-notice">
            {r.name} · {en ? "Last update target" : "上次自更新目标"} {r.computer!.target} ·{" "}
            {en ? "Running" : "实际运行"} {r.computer!.version}
          </p>
        ))}
      <div className="pt-readings">
        <div className="pt-device pt-column">
          <span>{en ? "Device / version" : "电脑 / 运行版本"}</span>
          <span>CPU</span>
          <span>{en ? "Memory" : "内存"}</span>
        </div>
        {ordered(rows, tool.sort).map((r) => {
          const { computer: c, online } = r;
          const stats = c?.stats;
          const match = tool.checkVersion && c?.target && c.version !== c.target;
          const version = online ? c?.version || (en ? "Unavailable" : "未读取") : en ? "Offline" : "离线";
          const err = r.error || c?.error;
          return (
            <div key={r.id}>
              <button
                className="pt-device"
                aria-expanded={selected === r.id}
                onClick={() => select(selected === r.id ? "" : r.id)}
              >
                <span>
                  <strong>
                    <i data-online={online} />
                    {r.name}
                  </strong>
                  <small className={match ? "pt-warn" : ""}>{version}</small>
                </span>
                <Metric points={r.cpu} now={at} limit={90} />
                <Metric
                  points={r.memory}
                  now={at}
                  limit={tool.threshold}
                  extra={tool.gigabytes && stats ? formatGB(stats.mem_used) + " GB" : undefined}
                />
              </button>
              {err && <p role="alert">{err}</p>}
              {selected === r.id && (
                <div className="pt-detail">
                  {stats && (
                    <p>
                      {c?.os} · {stats.cpu_cores} {en ? "cores" : "核"} · {formatGB(stats.mem_used)} /{" "}
                      {formatGB(stats.mem_total)} GB
                    </p>
                  )}
                  {c?.target && (
                    <p>
                      {en ? "Last self-update target" : "上次自更新目标"}　{c.target}
                    </p>
                  )}
                  {stats && (
                    <p>
                      {en ? "Peak since opening (up to 60s)" : "打开后峰值（最近 60 秒）"}　CPU{" "}
                      {Math.round(Math.max(...r.cpu.map((x) => x.v)))}% · {en ? "RAM" : "内存"}{" "}
                      {Math.round(Math.max(...r.memory.map((x) => x.v)))}%
                    </p>
                  )}
                  <button
                    className="pt-link"
                    onClick={() =>
                      feedback({
                        area: r.name,
                        events: [],
                        state: [
                          new Date(at).toLocaleTimeString(),
                          version,
                          stats &&
                            `CPU ${Math.round(stats.cpu_percent)}% · RAM ${Math.round(stats.mem_percent)}%`,
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      })
                    }
                  >
                    {en ? "Report a problem" : "刚才这里有问题"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <small>
        {en
          ? "Includes this computer and peers with collaboration enabled. Update peers to .5 to read their status."
          : "显示本机和已开启协作的同账号电脑。远端也要更新到 .5 或更新版本才能返回状态。"}
        {tool.checkVersion &&
          (en ? " Only recorded self-update targets are compared." : " 只核对有自更新目标记录的电脑。")}
      </small>
    </>
  );
}
