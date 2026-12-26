import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n";
import { controlDevice, type DeviceActivity } from "../../services/deviceCollaboration";
import { AskUserQuestionCard } from "../AskUserQuestionCard";
import { MarkdownViewer } from "../MarkdownViewer";
import { deviceStatus } from "./deviceStatus";
import "./deviceActivity.css";

export function DeviceMessage({
  row,
  root,
  sessionKey,
  original,
  deferred,
  onSeen,
}: {
  row: DeviceActivity;
  root: string;
  sessionKey: string;
  original?: string;
  deferred?: boolean;
  onSeen?: (id: string) => void;
}) {
  const { locale } = useI18n();
  const en = locale === "en-US";
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const delivered = !!row.finished && !deferred;
  const quote = delivered && original ? original : row.task;
  const status = deviceStatus(row, en);
  useEffect(() => {
    if (!delivered || !onSeen || !end.current) return;
    let timer: number;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (entry.isIntersecting) timer = window.setTimeout(() => onSeen(row.request_id), 5000);
    });
    observer.observe(end.current);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [row.request_id, delivered, onSeen]);

  async function send(choice?: string) {
    setSending(true);
    setError("");
    try {
      await controlDevice(root, sessionKey, row.request_id, choice ? { op: "select", choice } : { op: "cancel" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <article
      className="dc-message"
      data-device-state={status.kind}
      tabIndex={-1}
      data-device-id={row.request_id}
    >
      <header className="dc-message-header">
        <span className="dc-message-dot" aria-hidden="true" />
        <strong className="dc-message-name">{row.name}</strong>
        {row.project && (
          <span className="dc-message-project">
            {row.project}
            {row.match === "default" && (en ? " (default)" : "（默认）")}
          </span>
        )}
        {row.status !== "running" && (
          <span className="dc-message-badge" data-device-state={status.kind}>
            {status.label}
          </span>
        )}
        {!row.finished && (
          <button type="button" className="dc-stop" onClick={() => void send()} disabled={sending}>
            {en ? "Stop" : "停止"}
          </button>
        )}
      </header>
      {row.status === "running" && <div className="dc-detail">{status.label}</div>}
      {quote && <blockquote className="dc-quote">{quote}</blockquote>}
      {delivered &&
        row.reply &&
        (row.status === "completed" ? (
          <div className="dc-reply-body">
            <MarkdownViewer content={row.reply} />
          </div>
        ) : (
          <div className="dc-detail">{row.reply}</div>
        ))}
      {deferred && (
        <div className="dc-detail">{en ? "Will appear after the current answer" : "本机回答结束后显示"}</div>
      )}
      {row.status === "needs_project" && (
        <div className="dc-choices">
          {row.choices?.map((choice) => (
            <button key={choice.id} type="button" disabled={sending} onClick={() => void send(choice.id)}>
              {choice.name}
            </button>
          ))}
        </div>
      )}
      {row.status === "waiting_for_user" &&
        (row.question ? (
          <AskUserQuestionCard
            key={row.question.callId}
            toolCall={row.question}
            active
            rootId={root}
            sessionKey={sessionKey}
            onAnswer={({ toolUseId, answers }) =>
              controlDevice(root, sessionKey, row.request_id, { op: "answer", tool_id: toolUseId, answers })
            }
          />
        ) : (
          <div className="dc-detail">{en ? "Review on " + row.name : "请在 " + row.name + " 上确认"}</div>
        ))}
      {row.status === "unknown" && <div className="dc-detail">{row.reply}</div>}
      {!row.finished && error && (
        <div className="dc-alert" role="alert">
          {error}
        </div>
      )}
      {delivered && <div ref={end} />}
    </article>
  );
}
