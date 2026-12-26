import React, { useEffect, useState } from "react";
import { AgentRequest } from "./AgentRequest";
import { Computers } from "./Computers";
import { ProjectChanges } from "./ProjectChanges";
import { defaults, parseTool, type Kind, type Shelf, type Tool } from "./model";
import type { Panel } from "./PersonalWorkspace";
import { tools } from "./api";

export function Tools(p: Panel) {
  const { root, en, screen, open } = p;
  const [shelf, setShelf] = useState<Shelf>();
  const [error, setError] = useState("");
  const [attempt, again] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    tools(root).then(
      (value) => {
        if (active) setShelf(value);
      },
      (err) => {
        if (active) setError(err.message);
      },
    );
    return () => {
      active = false;
    };
  }, [root, attempt]);
  if (error)
    return (
      <>
        <p role="alert">{error}</p>
        <button onClick={() => again((x) => x + 1)}>{en ? "Retry" : "重试"}</button>
      </>
    );
  if (!shelf) return <p>{en ? "Loading…" : "正在读取工具…"}</p>;
  if (screen.page === "computers" || screen.page === "git") {
    return <ToolView {...p} kind={screen.page} initial={shelf[screen.page]} />;
  }
  return (
    <>
      <p>
        {screen.source
          ? en
            ? "Choose a read-only source for this reply."
            : "为这条回复选择一个可重复查询的数据源。"
          : en
            ? "Saved views are available to clients of this backend in the same project."
            : "保留后，从手机或电脑打开同一后台的这个项目就能使用。"}
      </p>
      {(["computers", "git"] as const).map((kind) => (
        <button key={kind} className="pt-list" onClick={() => open({ ...screen, page: kind })}>
          <span>
            <b>{shelf[kind]?.name || defaults(kind, en).name}</b>
            <small>
              {kind === "computers"
                ? en
                  ? "Versions, CPU and memory"
                  : "协作电脑的运行版本、CPU 和内存"
                : en
                  ? "Uncommitted changes by repository"
                  : "当前后台各项目未提交的文件"}
            </small>
          </span>
          <span className="pt-link">{shelf[kind] ? (en ? "Open" : "打开") : en ? "Try" : "试用"}</span>
        </button>
      ))}
      <div className="pt-actions">
        <button onClick={() => open({ page: "ideas" })}>{en ? "Suggestions" : "本周建议"}</button>
        <button onClick={() => open({ page: "cases" })}>{en ? "Acceptance scenarios" : "验收场景"}</button>
        <button onClick={() => open({ page: "feedback" })}>{en ? "Report a problem" : "反馈问题"}</button>
      </div>
    </>
  );
}

function ToolView({
  en,
  kind,
  initial,
  root,
  screen,
  open,
  agents,
  projects,
  jump,
}: Panel & { kind: Kind; initial?: Tool }) {
  const [saved, remember] = useState(initial);
  const [view, setView] = useState(initial || defaults(kind, en, screen.source));
  const [editing, edit] = useState(!!screen.origin);
  const [ask, setAsk] = useState(screen.origin || "");
  const [busy, loading] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [changed, notify] = useState("");
  const computer = kind === "computers";
  const update = (patch: Partial<Tool>) => {
    setView((old) => ({ ...old, ...patch }));
    notify("");
  };
  async function save(remove = false) {
    setError("");
    loading(true);
    try {
      const res = await tools(root, { kind, tool: remove ? undefined : view });
      remember(res[kind]);
      setConfirm(false);
      notify(
        remove
          ? en
            ? "Removed from My tools"
            : "已从我的工具移除"
          : en
            ? "Saved to My tools"
            : "已保留到项目页的「我的工具」",
      );
      if (!remove) edit(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      loading(false);
    }
  }
  const prompt = `Interpret a display preference for a read-only ${kind} view. Return only the full settings JSON. sort is "" (default), "memory" or "cpu"; threshold is an integer from 1 to 100 for memory warnings. gigabytes shows used memory, checkVersion compares with the last self-update target. For git only changedOnly applies. Do not suggest commands, scripts or other data sources. Return null if this request is unsupported. Current settings ${JSON.stringify({ sort: view.sort, threshold: view.threshold, gigabytes: view.gigabytes, checkVersion: view.checkVersion, changedOnly: view.changedOnly })}. Request ${JSON.stringify(ask)}`;
  return (
    <>
      {screen.origin && (
        <small>
          {en
            ? "Edit the original question below. Only send display instructions you need."
            : "已把原问题填到下方修改框。可以先删去无关内容，点「让 AI 修改」时才会发送。"}
        </small>
      )}
      {computer ? (
        <Computers tool={view} en={en} feedback={(report) => open({ page: "feedback", report })} />
      ) : (
        <ProjectChanges projects={projects} en={en} only={view.changedOnly} />
      )}
      <div className="pt-actionRow">
        <button
          disabled={busy || !view.name.trim() || JSON.stringify(saved) === JSON.stringify(view)}
          className="pt-main"
          onClick={() => void save()}
        >
          {saved ? (en ? "Save changes" : "保存修改") : en ? "Keep as a tool" : "保留为工具"}
        </button>
        <button onClick={() => edit(!editing)} aria-expanded={editing}>
          {en ? "Customize" : "修改工具"}
        </button>
        {view.source && (
          <button
            className="pt-link"
            onClick={() => jump({ root_id: root, key: view.source!, session_key: view.source! })}
          >
            {en ? "Original chat" : "原对话"}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {changed && <p role="status">{changed}</p>}
      {editing && (
        <div className="pt-section">
          <label className="pt-field">
            {en ? "Name" : "工具名称"}
            <input value={view.name} maxLength={40} onChange={(e) => update({ name: e.target.value })} />
          </label>
          {computer ? (
            <>
              <div className="pt-line">
                <label>
                  {en ? "Sort by" : "排序"}
                  <select value={view.sort} onChange={(e) => update({ sort: e.target.value as Tool["sort"] })}>
                    <option value="">{en ? "Default" : "默认顺序"}</option>
                    <option value="memory">{en ? "Memory ↓" : "内存从高到低"}</option>
                    <option value="cpu">{en ? "CPU ↓" : "CPU 从高到低"}</option>
                  </select>
                </label>
              </div>
              <label>
                {en ? "Highlight memory at" : "内存标红阈值"}
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={view.threshold || ""}
                  onChange={(e) => update({ threshold: Number(e.target.value) })}
                />
                %
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={view.gigabytes}
                  onChange={() => update({ gigabytes: !view.gigabytes })}
                />
                {en ? "Show memory in GB" : "显示已用内存（GB）"}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={view.checkVersion}
                  onChange={() => update({ checkVersion: !view.checkVersion })}
                />
                {en ? "Check upgrade targets" : "核对运行版本和上次自更新目标"}
              </label>
            </>
          ) : (
            <label>
              <input
                type="checkbox"
                checked={view.changedOnly}
                onChange={() => update({ changedOnly: !view.changedOnly })}
              />
              {en ? "Show changed projects only" : "只看有改动的项目"}
            </label>
          )}
          <label className="pt-field">
            {en ? "Or describe a display change" : "也可以直接说想怎么改"}
            <input
              value={ask}
              maxLength={300}
              onChange={(e) => setAsk(e.target.value)}
              placeholder={
                computer
                  ? en
                    ? "Show GB, highlight memory at 80%"
                    : "内存到 80% 标红，显示 GB"
                  : en
                    ? "Show clean projects too"
                    : "把没有改动的项目也列出来"
              }
            />
          </label>
          <small>
            {en
              ? "Only your instruction and display settings go to the Agent. Check the result before saving."
              : "只把修改要求和显示设置发给 Agent。看过效果后再保存。"}
          </small>
          <AgentRequest
            en={en}
            agents={agents}
            label={en ? "Preview with AI" : "让 AI 修改"}
            prompt={ask.trim() ? prompt : ""}
            receive={(data) => {
              if (!data) throw new Error(en ? "That change is not supported." : "当前工具还不支持这种修改。");
              const spec = parseTool(data, view);
              update(
                computer
                  ? {
                      sort: spec.sort,
                      threshold: spec.threshold,
                      gigabytes: spec.gigabytes,
                      checkVersion: spec.checkVersion,
                    }
                  : { changedOnly: spec.changedOnly },
              );
              notify(en ? "Preview ready. Review before saving." : "已应用到上方预览，确认后点保存修改。");
            }}
          />
          {saved && (
            <div className="pt-actions">
              {confirm ? (
                <>
                  <button disabled={busy} onClick={() => void save(true)}>
                    {en ? "Confirm removal" : "确认移除"}
                  </button>
                  <button onClick={() => setConfirm(false)}>{en ? "Cancel" : "取消"}</button>
                </>
              ) : (
                <button onClick={() => setConfirm(true)}>
                  {en ? "Remove from My tools" : "从我的工具移除"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
