import React, { useState } from "react";
import type { SessionItem } from "../../app/sessionModel";
import { inferKind, proposalFrom, type SavedIdea, type Evidence } from "./model";
import type { Panel } from "./PersonalWorkspace";
import { AgentRequest } from "./AgentRequest";

export const week = 7 * 86400000;
export function evidence(items: SessionItem[], now = Date.now()): Evidence[] {
  return items
    .filter(
      (s) =>
        s.name?.trim() && Date.parse(s.updated_at || "") >= now - week && Date.parse(s.updated_at || "") <= now,
    )
    .sort((a, b) => Date.parse(b.updated_at!) - Date.parse(a.updated_at!))
    .slice(0, 12)
    .map((s) => ({ key: s.key, name: s.name!.trim().slice(0, 120), updated: s.updated_at! }));
}

// A local hint never sends session titles to a model.
export function findIdea(items: SessionItem[], en: boolean): SavedIdea | undefined {
  const list = evidence(items);
  const modes = ["updates", "git", "computers", "feedback"] as const;
  for (const mode of modes) {
    const matches = list.filter((x) =>
      mode === "updates"
        ? /更新|版本|升级|发布|release|update/i.test(x.name)
        : mode === "feedback"
          ? /排查|异常|报错|故障|失败|bug|failure|diagnos/i.test(x.name)
          : inferKind(x.name) === mode,
    );
    if (matches.length < 2) continue;
    const [title, change] = {
      updates: en
        ? [
            "Check which upgrades took effect",
            "Compare running versions with the last self-update target and highlight mismatches.",
          ]
        : [
            "更新后，直接看哪些电脑需要核对",
            "在电脑状态中开启更新核对，把运行版本与每台电脑上次自更新的目标对照。只标记有记录且版本不同的电脑。",
          ],
      git: en
        ? [
            "See unfinished work together",
            "Keep a view of projects with outstanding changes. Open any row for the files.",
          ]
        : [
            "一次看完还没提交的改动",
            "把多项目 Git 改动保留为工具，默认只显示有改动的项目。点项目查看文件清单。",
          ],
      computers: en
        ? ["Find the busiest computer first", "Keep a read-only device list ordered by CPU or memory."]
        : ["先看负载最高的电脑", "把协作设备的状态保留为工具。按内存占比排序，达到你设的阈值时标红。"],
      feedback: en
        ? [
            "Carry a problem into the next check",
            "Keep the events and expected result together so a later session can verify the fix.",
          ]
        : [
            "把故障现场留给下次验收",
            "在出现异常的回复下点反馈，保存当时的事件和期望结果。下次从验收场景直接生成复验草稿。",
          ],
    }[mode];
    return {
      created: Date.now(),
      evidence: matches,
      idea: {
        title,
        change,
        reason: en
          ? "Related sessions in the last seven days: " + matches.length
          : "近七天有 " + matches.length + " 条相关会话。",
        refs: matches.map((_, i) => i + 1),
      },
    };
  }
}

const ranks = { wait: 0, error: 1, work: 2, idle: 3 };
function SinceAway({ p }: { p: Panel & { since: number } }) {
  const [pending, only] = useState(false);
  const rows = p.sessions
    .filter((s) => p.since && Date.parse(s.updated_at || "") > p.since)
    .map((s) => ({ s, state: p.facts(s).state }))
    .sort((a, b) => ranks[a.state] - ranks[b.state]);
  if (!rows.length) return null;
  const labels = p.en
    ? { wait: "Waiting", error: "Error", work: "Running", idle: "Updated" }
    : { wait: "等你处理", error: "异常", work: "进行中", idle: "有更新" };
  return (
    <section className="pt-section">
      <div className="pt-line">
        <h3>{p.en ? "Since leaving" : "我离开后"}</h3>
        <small>{new Date(p.since).toLocaleString()}</small>
      </div>
      <label>
        <input type="checkbox" checked={pending} onChange={() => only(!pending)} />
        {p.en ? "Needs attention" : "只看待处理"}
      </label>
      {rows
        .filter(({ state }) => !pending || ranks[state] < 2)
        .map(({ s, state }) => (
          <button className="pt-list" key={s.key} onClick={() => p.jump(s)}>
            <span data-state={state}>{labels[state]}</span>
            <b>{s.name || s.key}</b>
          </button>
        ))}
      {pending && rows.every(({ state }) => ranks[state] >= 2) && (
        <small>{p.en ? "No outstanding items" : "没有待处理的消息"}</small>
      )}
    </section>
  );
}

export function Ideas(p: Panel & { entry?: SavedIdea; since: number; save: (v: SavedIdea) => void }) {
  const { en, entry, save, sessions, agents } = p;
  const [editing, edit] = useState(false);
  const [body, setBody] = useState("");
  const [inputs] = useState(() => evidence(sessions));
  const [included, include] = useState(inputs);
  const proposal = entry?.idea;
  const title = en ? "Suggestion" : "建议";
  function source(x: Evidence) {
    const session = sessions.find((item) => item.key === x.key);
    return (
      <button
        key={x.key}
        type="button"
        className="pt-list"
        disabled={!session}
        onClick={() => session && p.jump(session)}
      >
        <small>{new Date(x.updated).toLocaleDateString()}</small>
        <span>{x.name}</span>
      </button>
    );
  }
  const message = `Suggest ONE useful improvement to this project's workflow based on repeated friction evident in at least two different session titles. Look for the underlying need, not just automating repeated queries. Avoid unsupported assumptions. If evidence is insufficient return null. Otherwise reply in ${en ? "English" : "简体中文"} using {"title":"short headline","reason":"what in the evidence suggests this","change":"specific behavior and how to check it","refs":[1,2]}. Use only the 1-based indices of these titles: ${JSON.stringify(included.map((x) => x.name))}`;
  if (editing && entry)
    return (
      <>
        <h3>{proposal?.title}</h3>
        <label className="pt-field">
          {en ? "Requirement draft" : "需求草稿"}
          <textarea rows={7} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <div className="pt-actions">
          <button
            className="pt-main"
            disabled={!body.trim()}
            onClick={() => {
              save({ ...entry, draft: body.trim() });
              edit(false);
            }}
          >
            {en ? "Save draft" : "保存草稿"}
          </button>
          <button onClick={() => edit(false)}>{en ? "Cancel" : "取消"}</button>
        </div>
        <small>{en ? "Drafts stay in this browser." : "保存到当前浏览器，不会自动开始开发。"}</small>
      </>
    );
  return (
    <>
      {entry?.ignored ? (
        <div className="pt-line">
          <p>{en ? "Dismissed for this week" : "本周建议已忽略"}</p>
          <button onClick={() => save({ ...entry, ignored: false })}>{en ? "Undo" : "撤销"}</button>
        </div>
      ) : proposal ? (
        <>
          <h3>{proposal.title}</h3>
          <p>{proposal.reason}</p>
          <p>{proposal.change}</p>
          <details>
            <summary>
              {en ? "Supporting sessions" : "查看依据"} · {proposal.refs.length}
            </summary>
            {proposal.refs.map((i) => source(entry.evidence[i - 1]))}
          </details>
          {entry.draft && <pre>{entry.draft}</pre>}
          <div className="pt-actions">
            {entry.draft && (
              <button className="pt-main" onClick={() => p.draft(entry.draft!)}>
                {en ? "Open draft in chat" : "带入新对话"}
              </button>
            )}
            <button
              className={entry.draft ? "" : "pt-main"}
              onClick={() => {
                setBody(entry.draft || proposal.title + "\n" + proposal.change);
                edit(true);
              }}
            >
              {entry.draft ? (en ? "Edit draft" : "编辑草稿") : en ? "Accept as requirement" : "采纳为需求"}
            </button>
            {entry.draft ? (
              <button onClick={() => save({ ...entry, draft: undefined })}>
                {en ? "Clear draft" : "清除草稿"}
              </button>
            ) : (
              <button onClick={() => save({ ...entry, ignored: true })}>{en ? "Dismiss" : "忽略这条"}</button>
            )}
          </div>
        </>
      ) : (
        <p>
          {en
            ? "No recurring pattern found in the recent titles."
            : "最近的会话标题还没有显示出明确的重复需求。"}
        </p>
      )}
      <SinceAway p={p} />
      {!entry?.ignored && !entry?.draft && inputs.length > 1 && (
        <details className="pt-section">
          <summary>{en ? "Ask an Agent to look for a better idea" : "让 Agent 从历史里找新建议"}</summary>
          <p>
            {en
              ? "Only the selected titles will be sent to the selected Agent. This uses model quota and replaces the current suggestion."
              : "只把你勾选的标题交给下方 Agent 分析，会消耗模型额度。生成的建议会替换当前建议。"}
          </p>
          {inputs.map((x) => (
            <label key={x.key}>
              <input
                type="checkbox"
                checked={included.includes(x)}
                onChange={(e) => include(e.target.checked ? [...included, x] : included.filter((y) => y !== x))}
              />
              {x.name}
            </label>
          ))}
          {included.length >= 2 ? (
            <AgentRequest
              agents={agents}
              en={en}
              label={en ? "Analyze titles" : "分析所选标题"}
              prompt={message}
              receive={(raw) => {
                const idea = proposalFrom(raw, included.length);
                save({ created: Date.now(), evidence: included, idea: idea || undefined });
              }}
            />
          ) : (
            <small>{en ? "Choose two or more titles" : "至少勾选两条标题"}</small>
          )}
        </details>
      )}
      <p className="pt-caption">
        {en
          ? "Local hints use titles from the past seven days. No background model calls."
          : "本地提示只看本项目近七天的会话标题。不会在后台调用模型。"}
      </p>
    </>
  );
}
