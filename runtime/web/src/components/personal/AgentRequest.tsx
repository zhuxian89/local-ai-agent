import React, { useEffect, useState, useRef } from "react";
import type { AgentStatus } from "../../services/agents";
import { analyze } from "./api";

export function AgentRequest({
  agents,
  en,
  label,
  prompt,
  receive,
}: {
  agents: AgentStatus[];
  en: boolean;
  label: string;
  prompt: string;
  receive: (data: unknown) => void;
}) {
  const available = agents.filter((a) => a.installed);
  const [pick, choose] = useState("");
  const agent = available.find((a) => a.name === pick) || available[0];
  const controller = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );
  async function run() {
    if (!agent || busy) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    try {
      const res = await analyze(agent.name, prompt, request.signal);
      if (!request.signal.aborted) receive(res);
    } catch (err) {
      if (!request.signal.aborted) setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="pt-actions">
        <select
          aria-label="Agent"
          value={agent?.name || ""}
          disabled={busy}
          onChange={(e) => choose(e.target.value)}
        >
          {available.map((a) => (
            <option key={a.name} value={a.name}>
              {a.name}
            </option>
          ))}
        </select>
        {busy ? (
          <button type="button" onClick={() => controller.current?.abort()}>
            {en ? "Stop analysis" : "停止分析"}
          </button>
        ) : (
          <button type="button" className="pt-main" disabled={!agent || !prompt.trim()} onClick={run}>
            {label}
          </button>
        )}
      </div>
      {!agent && <p role="alert">{en ? "No installed Agent" : "没有已安装的 Agent"}</p>}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
