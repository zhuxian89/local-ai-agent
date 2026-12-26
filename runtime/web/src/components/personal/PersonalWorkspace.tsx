import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n";
import type { SessionItem } from "../../app/sessionModel";
import type { AgentStatus } from "../../services/agents";
import type { PhoneSessionFacts } from "../remoteui/phoneSessionFacts";
import { projectStorage, remoteStorageScope } from "../../services/remoteScope";
import { sessionService } from "../../services/session";
import { PersonalContext, type OpenPage } from "./entries";
import { Tools } from "./Tools";
import { Feedback } from "./Feedback";
import { Ideas, findIdea, week } from "./Ideas";
import type { SavedIdea } from "./model";
import "./personal.css";

export type WorkspaceProps = {
  root: string;
  projects: { id: string; name: string }[];
  sessions: SessionItem[];
  agents: AgentStatus[];
  facts: (session: SessionItem) => PhoneSessionFacts;
  jump: (session: SessionItem) => void;
  draft: (text: string) => void;
};
export type Panel = WorkspaceProps & {
  en: boolean;
  open: (p: OpenPage) => void;
  storage: string;
  screen: OpenPage;
};

export function readLocal<T>(key: string): T | undefined {
  const raw = projectStorage().getItem(key);
  return raw ? JSON.parse(raw) : undefined;
}

export function PersonalWorkspace(props: WorkspaceProps & { children: React.ReactNode; enabled: boolean }) {
  const { root, enabled, children } = props;
  const en = useI18n().locale === "en-US";
  const [shown, show] = useState<OpenPage & { root: string }>();
  const screen = shown?.root === root ? shown : undefined;
  const storage = `personal.v1:${remoteStorageScope()}:${root}:`;
  const [saved, setSaved] = useState<SavedIdea>();
  const [problem, setProblem] = useState("");
  const [since, setSince] = useState(0);
  const log = useRef<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    show(undefined);
    setSaved(undefined);
    setSince(0);
    setProblem("");
    log.current = [];
    if (!enabled || !root) return;
    const leave = () => {
      try {
        projectStorage().setItem(storage + "left", String(Date.now()));
      } catch (e) {
        setProblem(String(e));
      }
    };
    const resume = () => {
      try {
        setSince(Number(projectStorage().getItem(storage + "left")) || 0);
      } catch (e) {
        setProblem(String(e));
      }
    };
    const visibility = () => (document.hidden ? leave() : resume());
    resume();
    try {
      setSaved(readLocal<SavedIdea>(storage + "idea"));
    } catch (e) {
      setProblem(String(e));
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leave);
    const unsubscribe = sessionService.subscribeEvents(({ type, payload }) => {
      if (
        payload?.root_id !== root ||
        !["session.user_message", "session.done", "session.error", "session.device"].includes(type)
      )
        return;
      log.current = [...log.current.slice(-9), new Date().toLocaleTimeString() + "  " + type];
    });
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leave);
    };
  }, [enabled, storage, root]);
  useEffect(() => {
    if (!screen) return;
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, [!!screen, root]);
  if (!enabled || !root) return <PersonalContext.Provider value={null}>{children}</PersonalContext.Provider>;
  const open = (options: OpenPage) => {
    if (options.page === "ideas" && found && !current) {
      try {
        projectStorage().setItem(storage + "idea", JSON.stringify(found));
        setSaved(found);
      } catch (err) {
        setProblem(String(err));
      }
    }
    show({ ...options, root });
  };
  const close = () => show(undefined);
  const recent = props.sessions.filter(
    (v) =>
      (v.root_id || root) === root &&
      !v.parent_session_key &&
      v.type !== "command" &&
      !v.key.startsWith("pending-"),
  );
  const current = saved && (saved.draft || Date.now() - saved.created < week) ? saved : undefined;
  const found = current || findIdea(recent, en);
  const panel = screen && {
    ...props,
    screen,
    sessions: recent,
    storage,
    en,
    open,
    draft: (text: string) => {
      close();
      props.draft(text);
    },
    jump: (item: SessionItem) => {
      close();
      props.jump(item);
    },
  };
  const title = {
    ideas: en ? "Weekly suggestion" : "本周建议",
    feedback: en ? "Report a problem" : "刚才这里有问题",
    cases: en ? "Acceptance scenarios" : "验收场景",
    tools: en ? "My tools" : "我的工具",
    computers: en ? "Computer status" : "电脑状态",
    git: en ? "Project changes" : "多项目 Git 改动",
  };
  return (
    <PersonalContext.Provider value={{ root, en, open, newIdea: !!found?.idea && !current }}>
      {children}
      {panel &&
        createPortal(
          <dialog ref={dialog} aria-labelledby="pt-title" className="pt-dialog" onCancel={close}>
            <div className="pt-top">
              {panel.screen.page !== "tools" && (
                <button type="button" className="pt-link" onClick={() => open({ page: "tools" })}>
                  {title.tools}
                </button>
              )}
              <h2 id="pt-title">{title[panel.screen.page]}</h2>
              <button type="button" aria-label={en ? "Close" : "关闭"} className="pt-close" onClick={close}>
                <svg viewBox="0 0 20 20">
                  <path d="M5 5l10 10M5 15 15 5" />
                </svg>
              </button>
            </div>
            <div className="pt-content" key={panel.screen.page}>
              {problem && <p role="alert">{problem}</p>}
              {panel.screen.page === "ideas" ? (
                <Ideas
                  {...panel}
                  since={since}
                  entry={found}
                  save={(v) => {
                    try {
                      projectStorage().setItem(storage + "idea", JSON.stringify(v));
                      setSaved(v);
                      setProblem("");
                    } catch (e) {
                      setProblem(String(e));
                    }
                  }}
                />
              ) : panel.screen.page === "feedback" || panel.screen.page === "cases" ? (
                <Feedback {...panel} recent={log.current} />
              ) : (
                <Tools {...panel} />
              )}
            </div>
          </dialog>,
          document.body,
        )}
    </PersonalContext.Provider>
  );
}
