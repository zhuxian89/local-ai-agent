import type { ReactNode } from "react";
import { useI18n, type I18nContextValue } from "../i18n";
import type { CompactNotice, TodoUpdate } from "../services/session";
import { MarkdownViewer } from "./MarkdownViewer";

export function PlanUpdateCard({ content, rootId }: { content: string; rootId?: string | null }) {
  return (
    <div
      style={{
        width: "100%",
        minWidth: 0,
        borderRadius: "10px",
        border: "1px solid rgba(59, 130, 246, 0.24)",
        background: "linear-gradient(180deg, rgba(59, 130, 246, 0.08), rgba(59, 130, 246, 0.03))",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "6px 8px",
          fontSize: "12px",
          fontWeight: 600,
          color: "var(--text-primary)",
          borderBottom: "1px solid var(--border-color)",
        }}
      >
        Plan
      </div>
      <div style={{ padding: "10px" }}>
        <MarkdownViewer content={content || ""} root={rootId || undefined} />
      </div>
    </div>
  );
}

function compactionLabel(notice: CompactNotice, t: I18nContextValue["t"]) {
  switch (notice.status) {
    case "running":
    case "in_progress": return t("session.compactionInProgress");
    case "error":
    case "failed": return t("session.compactionFailed");
    case "cancelled": return t("session.compactionCancelled");
    case undefined:
    case "":
    case "complete":
    case "completed":
    case "auto":
    case "manual": return t("session.compactionCompleted");
    default: return t("session.compactionStatus", { status: notice.status });
  }
}

export function CompactNoticeCard({ notice, rootId }: { notice: CompactNotice; rootId?: string | null }) {
  const { t } = useI18n();
  const content: ReactNode[] = [];
  let text: string[] = [];
  const flushText = () => {
    if (text.length) content.push(<MarkdownViewer key={content.length} content={text.join("")} root={rootId || undefined} />);
    text = [];
  };
  for (const block of notice.blocks || []) {
    if (block.type === "text") {
      text.push(block.text);
      continue;
    }
    flushText();
    const key = content.length;
    if (block.type === "image") {
      content.push(<img key={key} alt="" style={{ maxWidth: "100%" }} src={`data:${block.mimeType};base64,${block.data}`} />);
    } else if (block.type === "audio") {
      content.push(<audio key={key} controls preload="none" src={`data:${block.mimeType};base64,${block.data}`} />);
    } else if (block.type === "resource_link") {
      content.push(/^https?:\/\//i.test(block.uri)
        ? <a key={key} href={block.uri} target="_blank" rel="noreferrer">{block.title || block.name || block.uri}</a>
        : <span key={key}>{block.uri}</span>);
    } else if (block.type === "resource") {
      const resource = block.resource;
      content.push(<div key={key}>{resource.blob
        ? <a download={resource.uri.split("/").pop() || "resource"} href={`data:application/octet-stream;base64,${resource.blob}`}>{resource.uri}</a>
        : <>{resource.uri}<pre style={{ whiteSpace: "pre-wrap" }}>{resource.text}</pre></>}</div>);
    }
  }
  flushText();
  return (
    <div
      style={{
        width: "100%",
        minWidth: 0,
        borderRadius: "10px",
        border: "1px solid rgba(148, 163, 184, 0.28)",
        background: "rgba(148, 163, 184, 0.08)",
        padding: "10px",
        color: "var(--text-secondary)",
        fontSize: "13px",
      }}
    >
      <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{compactionLabel(notice, t)}</div>
      {notice.summary && <div style={{ marginTop: "6px", whiteSpace: "pre-wrap" }}>{notice.summary}</div>}
      {notice.error && <div style={{ marginTop: "6px", whiteSpace: "pre-wrap" }}>{notice.error}</div>}
      {content}
    </div>
  );
}

export function TodoUpdateCard({ todoUpdate }: { todoUpdate: TodoUpdate }) {
  const items = Array.isArray(todoUpdate?.items) ? todoUpdate.items : [];
  return (
    <div
      style={{
        width: "100%",
        minWidth: 0,
        borderRadius: "10px",
        border: "1px solid rgba(16, 185, 129, 0.22)",
        background:
          "linear-gradient(180deg, rgba(16, 185, 129, 0.08), rgba(16, 185, 129, 0.03))",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "6px 8px",
          fontSize: "12px",
          fontWeight: 600,
          color: "var(--text-primary)",
          borderBottom: "1px solid var(--border-color)",
        }}
      >
        ✅ todos
      </div>
      <div
        style={{
          padding: "10px",
          display: "flex",
          flexDirection: "column",
          gap: "6px",
        }}
      >
        {items.map((item, index) => {
          const status = `${item?.status || ""}`.trim().toLowerCase();
          const content = `${item?.content || ""}`.trim();
          const activeForm = `${item?.activeForm || ""}`.trim();
          const label =
            status === "in_progress" && activeForm
              ? activeForm
              : content || activeForm;
          const checked = status === "completed";
          return (
            <div
              key={`${index}-${label}`}
              style={{
                fontSize: "13px",
                color: "var(--text-primary)",
                opacity: checked ? 0.78 : 1,
                textDecoration: checked ? "line-through" : "none",
              }}
            >
              {checked ? "☑" : "☐"} {label}
              {status === "in_progress" ? " (in progress)" : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}
