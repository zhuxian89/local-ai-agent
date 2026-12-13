import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { copyText } from "../services/clipboard";
import { sessionService } from "../services/session";
import type { SessionItem } from "./SessionList";

type Props = {
  session: SessionItem | null;
  onClose: () => void;
  onStart: (root: string, content: string) => void;
};

export function HandoffPackDialog({ session, onClose, onStart }: Props) {
  if (!session) return null;
  const root = session.root_id || "";
  const sessionKey = session.session_key || session.key;
  return <HandoffDialog key={JSON.stringify([root, sessionKey])} root={root} sessionKey={sessionKey}
    name={session.name || sessionKey} onClose={onClose} onStart={onStart} />;
}

function HandoffDialog({ root, sessionKey, name, onClose, onStart }: Omit<Props, "session"> & {
  root: string;
  sessionKey: string;
  name: string;
}) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!root) return;
    sessionService.getSessionLogPath(root, sessionKey).then(path => {
      if (!path) { setError(t("common.loadingFailed")); return; }
      setContent(`请先阅读以下历史会话，理解之前的需求和工作进度，等待我的下一步指示。\n\n会话文件路径：${path}`);
    }).catch(err => setError(err instanceof Error ? err.message : String(err)));
  }, [root, sessionKey]);

  async function copy() {
    setError("");
    setCopied(false);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(content);
      else await copyText(content);
      setCopied(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <dialog ref={dialog} className="mindfs-confirm-dialog" style={{ padding: 0 }} aria-labelledby="handoff-title"
      onKeyDown={event => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div style={{ padding: 18, display: "grid", gap: 10 }}>
        <h3 id="handoff-title" className="mindfs-confirm-title">{t("sessionList.handoffPack")}</h3>
        <div className="mindfs-confirm-desc" style={{ marginBottom: 4 }}>{name}</div>
        {(!root || error) ? <div role="alert" style={{ color: "var(--danger-color)", overflowWrap: "anywhere" }}>{error || t("common.loadingFailed")}</div>
          : !content && <div role="status">{t("session.handoff.loading")}</div>}
        <button type="button" className="mindfs-confirm-btn mindfs-confirm-btn--primary" disabled={!content}
          onClick={() => { onStart(root, content); onClose(); }}>{t("session.handoff.start")}</button>
        <button type="button" className="mindfs-confirm-btn mindfs-confirm-btn--cancel" disabled={!content}
          onClick={copy}>{t(copied ? "session.handoff.copied" : "session.handoff.copy")}</button>
        <button type="button" className="mindfs-confirm-btn mindfs-confirm-btn--cancel" style={{ border: 0 }}
          onClick={onClose}>{t("common.cancel")}</button>
      </div>
    </dialog>
  );
}
