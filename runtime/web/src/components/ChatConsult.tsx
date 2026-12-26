import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n";
import { agentDisplayName } from "../services/agentSetup";
import { consultationModels, type ModelChoice } from "../services/chatConsult";
import { reportError } from "../services/error";
import { getStoredString, setStoredString } from "../services/storage";
import { sessionService } from "../services/session";
import { AgentIcon } from "./AgentIcon";
import type { MessageTimelineItem, SessionViewerProps } from "./sessionViewerTypes";
import "./chatConsult.css";

const preference = "mindfs.chat.reviewer";
const choiceId = (c: ModelChoice) => JSON.stringify([c.agent, c.model]);

function ReviewPicker({ choices, onPick, close }: {
  choices: ModelChoice[];
  onPick: (choice: ModelChoice) => void;
  close: () => void;
}) {
  const { locale, t } = useI18n();
  const en = locale === "en-US";
  const [search, setSearch] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const visible = choices.filter(c =>
    [c.agent, c.name, c.model].some(value => value.toLowerCase().includes(search.trim().toLowerCase())));
  const title = en ? "Choose a reviewer" : "选择审核模型";
  return createPortal(
    <dialog ref={dialog} aria-label={title} className="chat-review-picker" onCancel={close}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <section>
        <header><strong>{title}</strong><button type="button" aria-label={t("common.close")} onClick={close}>×</button></header>
        <p>{en ? "Select to start a read-only review. This device remembers your choice." : "选择后立即只读审核，并在此设备记住选择。"}</p>
        <input type="search" value={search} placeholder={en ? "Search models" : "搜索模型"}
          aria-label={en ? "Search models" : "搜索模型"} onChange={e => setSearch(e.target.value)} />
        <div className="chat-review-models">
          {visible.map(c => <button type="button" key={choiceId(c)} onClick={() => onPick(c)}>
            <AgentIcon agentName={c.agent} style={{width: 18, height: 18}}/>
            <span>{c.name}<small>{agentDisplayName(c.agent)} · {c.model}</small></span>
          </button>)}
          {!visible.length && <p>{en ? "No other available model matches." : "没有其他可用的匹配模型。"}</p>}
        </div>
      </section>
    </dialog>, document.body,
  );
}

export function useChatConsult({ session, agents, rootId }: Pick<SessionViewerProps, "session" | "agents" | "rootId">,
  disabled: boolean) {
  const en = useI18n().locale === "en-US";
  const key = session?.key || session?.session_key;
  const choices = useMemo(() => consultationModels(agents), [agents]);
  const [selected, setSelected] = useState(() => getStoredString(preference));
  const [target, setTarget] = useState<MessageTimelineItem>();
  const [sending, setSending] = useState(false);
  useEffect(() => setTarget(undefined), [rootId, key]);
  const enabled = !!rootId && !!key && session?.type === "chat" && !!session.agent &&
    !session.source?.startsWith("collab_") && session.source !== "device_collaboration";

  async function send(item: MessageTimelineItem, reviewer?: ModelChoice) {
    if (!enabled || disabled || sending || !item.seq) return;
    setSending(true);
    const seq = item.seq;
    const author = choices.find(c => c.agent === item.consult?.agent && c.model === item.consult?.model)?.name || item.consult?.model;
    const context = reviewer
      ? { consult: { agent: reviewer.agent, model: reviewer.model, review_seq: seq } }
      : { advice_seq: seq };
    let content: string;
    if (reviewer) {
      content = en ? `@${reviewer.mention} Review reply #${seq} and its changes.`
        : `@${reviewer.mention} 请审核回复 #${seq} 及相关改动。`;
    } else if (item.consult?.review_seq) {
      content = en ? `Check ${author}'s review #${seq}. Fix verified issues and test. Explain disagreements and leave them for me.`
        : `请逐条核实 ${author} 对回复 #${item.consult.review_seq} 的审核意见，修复确认的问题并测试。有分歧的说明理由，留给我决定。`;
    } else {
      content = en ? `Assess ${author}'s suggestions in #${seq}. Explain which ones you agree with, without making changes.`
        : `请评估 ${author} 在回复 #${seq} 中的建议，说明哪些值得采纳和理由，暂不修改。`;
    }
    try {
      const sent = await sessionService.sendMessage(rootId, key, content, "chat", session.agent!,
        session.model, session.mode, session.effort, session.fast_service, context, undefined, undefined, session.context_limit);
      if (!sent) {
        reportError("network.disconnected");
        return;
      }
      if (reviewer) {
        const value = choiceId(reviewer);
        setSelected(value);
        setStoredString(preference, value);
      }
    } catch (err) {
      reportError("session.sync_failed", (err as Error).message);
    } finally {
      setSending(false);
    }
  }

  const otherModel = (item: MessageTimelineItem, c: ModelChoice) =>
    c.agent !== item.agent || c.model !== item.model;
  function actions(item: MessageTimelineItem) {
    if (!enabled || !item.seq || item.consult?.incomplete) return null;
    if (item.consult) {
      return <button type="button" className="chat-advice-action" disabled={disabled || sending} onClick={() => void send(item)}>
        {item.consult.review_seq ? (en ? "Check and fix with main model" : "交给原模型核实并修复")
          : (en ? "Ask main model to assess" : "请原模型评估")}
      </button>;
    }
    const reviewer = choices.find(c => selected === choiceId(c) && otherModel(item, c));
    const pick = en ? "Choose a reviewer" : "选择审核模型";
    const label = reviewer ? (en ? "Review with " : "请 ") + reviewer.name + (en ? "" : " 只读审核") : pick;
    return <span className="chat-review-action">
      <button type="button" disabled={disabled || sending} title={label} aria-label={label}
        onClick={() => reviewer ? void send(item, reviewer) : setTarget(item)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3 4 6v5c0 5 3.5 8.2 8 10 4.5-1.8 8-5 8-10V6Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/>
        </svg>
        {en ? "Review" : "审核"}
        {reviewer && <span className="chat-review-name">{reviewer.name}</span>}
      </button>
      {reviewer && <button type="button" title={pick} aria-label={pick} disabled={disabled || sending}
        onClick={() => setTarget(item)}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5"/>
        </svg>
      </button>}
    </span>;
  }
  return {
    actions,
    picker: enabled && target && !disabled ? <ReviewPicker choices={choices.filter(c => otherModel(target, c))}
      onPick={choice => { setTarget(undefined); void send(target, choice); }} close={() => setTarget(undefined)} /> : null,
  };
}
