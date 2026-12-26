import React, { createContext, useContext } from "react";
import type { Kind, Report } from "./model";
import { inferKind, reportEvents } from "./model";
import type { DeviceActivity } from "../../services/deviceCollaboration";

export type Page = "ideas" | "tools" | "feedback" | "cases" | Kind;
export type OpenPage = { page: Page; source?: string; report?: Report; origin?: string };
export const PersonalContext = createContext<{
  en: boolean;
  root: string;
  newIdea: boolean;
  open: (options: OpenPage) => void;
} | null>(null);

export function ProjectTools() {
  const ctx = useContext(PersonalContext);
  if (!ctx) return null;
  return (
    <div className="pt-links">
      <button type="button" onClick={() => ctx.open({ page: "tools" })}>
        {ctx.en ? "My tools" : "我的工具"}
      </button>
      <button type="button" onClick={() => ctx.open({ page: "ideas" })}>
        {ctx.en ? "Suggestions" : "本周建议"}
        {ctx.newIdea && <i />}
      </button>
      <button type="button" onClick={() => ctx.open({ page: "feedback" })}>
        {ctx.en ? "Report" : "反馈"}
      </button>
    </div>
  );
}

export function ReplyTools({
  root,
  sessionKey,
  seq,
  content,
  question,
  rows,
  busy,
}: {
  root: string;
  sessionKey: string;
  seq: number;
  content: string;
  question?: () => string;
  rows: DeviceActivity[];
  busy: boolean;
}) {
  const ctx = useContext(PersonalContext);
  if (!ctx || root !== ctx.root || !sessionKey) return null;
  const { en, open } = ctx;
  const save = en ? "Keep as a tool" : "保留为工具",
    feedback = en ? "Report a problem here" : "刚才这里有问题";
  return (
    <>
      <button
        type="button"
        className="mindfs-msg-meta-btn pt-icon"
        title={save}
        aria-label={save}
        onClick={() => {
          const origin = question?.().trim().slice(0, 300);
          open({ page: inferKind(origin || "") || inferKind(content) || "tools", source: sessionKey, origin });
        }}
      >
        <svg viewBox="0 0 20 20">
          <path d="M5 17V4q0-1 1-1h8q1 0 1 1v13l-5-3z M8 8h4m-2-2v4" />
        </svg>
      </button>
      <button
        type="button"
        className="mindfs-msg-meta-btn pt-icon"
        title={feedback}
        aria-label={feedback}
        onClick={() =>
          open({
            page: "feedback",
            report: {
              area: (en ? "Reply #" : "回复 #") + seq,
              events: reportEvents(rows, en),
              state: busy
                ? en
                  ? "Local response in progress"
                  : "本机正在响应"
                : en
                  ? "Local response ended"
                  : "本机已结束",
            },
          })
        }
      >
        <svg viewBox="0 0 20 20">
          <path d="M3 3h14v11H8l-4 3v-3H3zM10 6v3m0 2v.2" />
        </svg>
      </button>
    </>
  );
}
