import React, { useState } from "react";
import { standaloneVersion } from "../../services/ideaBridge";
import { projectStorage } from "../../services/remoteScope";
import { readLocal, type Panel } from "./PersonalWorkspace";

type Case = { text: string; expected: string; time: number };
export function Feedback({ en, screen, storage, draft, open, recent }: Panel & { recent: string[] }) {
  const key = storage + "cases";
  const [error, setError] = useState("");
  const [cases, setCases] = useState<Case[]>(() => {
    try {
      return readLocal<Case[]>(key) || [];
    } catch (e) {
      setError(String(e));
      return [];
    }
  });
  const [note, setNote] = useState(""),
    [expected, setExpected] = useState("");
  const [events, setEvents] = useState(true),
    [info, setInfo] = useState(true);
  const [snapshot] = useState(() => ({
    area: screen.report?.area || (en ? "Workspace" : "工作台"),
    events: screen.report?.events.length ? screen.report.events : [...recent],
    state: [
      screen.report?.state,
      standaloneVersion,
      innerWidth + " × " + innerHeight,
      document.documentElement.dataset.theme,
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  function store(next: Case[]) {
    try {
      projectStorage().setItem(key, JSON.stringify(next));
      setCases(next);
      setError("");
      return true;
    } catch (err) {
      setError(String(err));
      return false;
    }
  }
  const message = [
    snapshot.area,
    note.trim(),
    info ? snapshot.state : "",
    events ? snapshot.events.join("\n") : "",
  ]
    .filter(Boolean)
    .join("\n");
  if (screen.page === "cases")
    return (
      <>
        <p>{en ? "Saved in this browser for this project." : "仅保存在当前浏览器的这个项目中。"}</p>
        {!cases.length && (
          <p>{en ? "Save a scenario from a problem report." : "在反馈时写下期望结果，就可以保存验收场景。"}</p>
        )}
        {cases.map((c) => (
          <div className="pt-section" key={c.time}>
            <small>{new Date(c.time).toLocaleString()}</small>
            <pre>{c.text}</pre>
            <b>{en ? "Expected" : "期望结果"}</b>
            <p>{c.expected}</p>
            <div className="pt-actions">
              <button
                type="button"
                onClick={() =>
                  draft(
                    (en
                      ? "Verify in isolation and report actual results. Do not modify source.\n"
                      : "请在隔离环境复验这个场景，报告实际结果，不修改源码。\n") +
                      c.text +
                      "\n" +
                      (en ? "Expected: " : "期望结果　") +
                      c.expected,
                  )
                }
              >
                {en ? "Prepare verification" : "生成验收草稿"}
              </button>
              <button type="button" onClick={() => store(cases.filter((x) => x !== c))}>
                {en ? "Remove" : "移除"}
              </button>
            </div>
          </div>
        ))}
        {error && <p role="alert">{error}</p>}
      </>
    );
  return (
    <>
      <h3>{snapshot.area}</h3>
      <label className="pt-field">
        {en ? "What happened?" : "哪里不对？"}
        <textarea
          value={note}
          maxLength={1200}
          rows={3}
          placeholder={en ? "Describe what you saw" : "例如，回复已结束，但状态栏一直没有收起"}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {snapshot.events.length > 0 && (
        <>
          <label>
            <input type="checkbox" checked={events} onChange={() => setEvents(!events)} />
            {en ? "Include recent events" : "附上最近事件"}
          </label>
          {events && <pre>{snapshot.events.join("\n")}</pre>}
        </>
      )}
      <label>
        <input type="checkbox" checked={info} onChange={() => setInfo(!info)} />
        {en ? "Include current state" : "附上当前状态"}
      </label>
      {info && <pre>{snapshot.state}</pre>}
      <small>
        {en
          ? "Review the new draft before sending. No chat text, command output or screenshots are captured."
          : "只带入勾选的信息，不采集聊天正文、命令输出或截图。你检查草稿后再发送。"}
      </small>
      <div className="pt-actions">
        <button
          type="button"
          className="pt-main"
          disabled={!note.trim()}
          onClick={() =>
            draft(
              (en
                ? "Diagnose the following report. Check the evidence first. Do not change files yet.\n"
                : "请分析以下问题。先根据现场核实原因，给出复现与验证办法，暂不修改文件。\n") + message,
            )
          }
        >
          {en ? "Prepare draft" : "放入新对话草稿"}
        </button>
        <button type="button" onClick={() => open({ page: "cases" })}>
          {en ? "Saved scenarios" : "已存场景"} ({cases.length})
        </button>
      </div>
      <details className="pt-section">
        <summary>{en ? "Save as an acceptance scenario" : "记为验收场景"}</summary>
        <label className="pt-field">
          {en ? "Expected result" : "下次验收时应该看到什么？"}
          <textarea rows={2} value={expected} maxLength={800} onChange={(e) => setExpected(e.target.value)} />
        </label>
        <button
          type="button"
          disabled={!expected.trim() || !note.trim()}
          onClick={() => {
            if (store([{ text: message, expected: expected.trim(), time: Date.now() }, ...cases]))
              open({ page: "cases" });
          }}
        >
          {en ? "Save locally" : "保存到本机"}
        </button>
      </details>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
