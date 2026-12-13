import {
  cloneElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import type { AgentStatus } from "../../services/agents";
import {
  collabService,
  type CollabMode,
  type CollabRunDetail,
  type CollabTemplateWithAvailability,
  type RequirementAction,
} from "../../services/collab";
import type { ActionBarProps } from "../actionBarTypes";
import { defaultCollabMembers } from "./MeetingMemberSettings";
import { PhoneActivityHostContext } from "../remoteui/phoneSessionFacts";
import { isRemoteWebUi } from "../../services/remoteUi";
import "./RequirementPane.css";

interface Props {
  phone: boolean;
  detail: CollabRunDetail;
  agents: AgentStatus[];
  conversation: ReactNode;
  composer: ReactElement<ActionBarProps> | null;
  onOpenFile: (path: string) => void;
  onOpenRun: (id: string) => void;
  onUpdate: (detail: CollabRunDetail) => void;
}

const modeName = (mode: CollabMode) => (mode === "quick" ? "快速模式" : "开大会");

export function RequirementPane({
  phone,
  detail,
  agents,
  conversation,
  composer,
  onOpenFile,
  onOpenRun,
  onUpdate,
}: Props) {
  const [activityHost, setActivityHost] = useState<HTMLDivElement | null>(null);
  const run = detail.run;
  const step = run.steps[0];
  const state = step.requirement!;
  const [tab, setTab] = useState<"chat" | "doc">(state.version ? "doc" : "chat");
  const [draft, setDraft] = useState<{ version: number; base: string; text: string } | null>(null);
  const [target, setTarget] = useState(run.snapshot.mode);
  const [templates, setTemplates] = useState<CollabTemplateWithAvailability[] | null>(null);
  const [templateId, setTemplateId] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const modelSelection = useRef<
    Parameters<NonNullable<ActionBarProps["onModelSelectionChange"]>>[0] | undefined
  >(undefined);
  const rememberSelection = useCallback<NonNullable<ActionBarProps["onModelSelectionChange"]>>((value) => {
    modelSelection.current = value;
  }, []);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const previousVersion = useRef(state.version);
  useEffect(() => {
    if (previousVersion.current !== state.version) {
      previousVersion.current = state.version;
      setDraft(null);
      setTab("doc");
    }
  }, [state.version]);

  const saved = detail.requirement_document ?? "";
  const edit = draft?.version === state.version ? draft : null;
  const text = edit?.text ?? saved;
  const busy = sending || run.status === "running";
  const stale = state.document_revision !== state.revision;
  const handed = !!state.handed_run_id;
  const alternate = target !== run.snapshot.mode;

  // 返回原来的审核运行。还没有开始聊的空对话会先删掉，不留下没用的记录。
  async function backToReview() {
    if (!state.review_run_id) return;
    const untouched = state.revision <= 1 && !state.version && !state.review_pending;
    setError("");
    if (untouched) {
      setSending(true);
      try {
        await collabService.deleteRun(run.root_id, run.id);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "模型还在回复，稍后再返回");
        return;
      } finally {
        setSending(false);
      }
    }
    onOpenRun(state.review_run_id);
  }

  async function act(action: RequirementAction["action"], fields: Partial<RequirementAction> = {}) {
    setError("");
    setSending(true);
    try {
      const next = await collabService.requirementAction(run.root_id, run.id, {
        action,
        revision: state.revision,
        version: state.version,
        ...(state.version && (edit || action === "handoff" || action === "save")
          ? { document: text, base_document: edit?.base ?? saved }
          : {}),
        ...fields,
      });
      if (!mounted.current) return;
      if (action === "handoff") onOpenRun(next.run.id);
      else {
        if (edit && next.requirement_document === text) setDraft(null);
        onUpdate(next);
      }
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : "需求操作失败");
      if (action === "message") throw cause;
    } finally {
      if (mounted.current) setSending(false);
    }
  }

  async function toggleTarget() {
    if (alternate) {
      setTarget(run.snapshot.mode);
      return;
    }
    const mode = target === "quick" ? "group" : "quick";
    setSending(true);
    setError("");
    try {
      const { items } = await collabService.listTemplates(mode);
      setTemplates(items);
      setTemplateId((items.find((item) => item.is_default) || items[0])?.id || "");
      setTarget(mode);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "读取目标模板失败");
    } finally {
      setSending(false);
    }
  }

  const editor =
    composer &&
    cloneElement(composer, {
      readOnly: true,
      onModelSelectionChange: rememberSelection,
      onSendMessage: async (message, _mode, agent, model, _permission, effort, fastService, _shell, contextLimit) => {
        await act("message", { text: message, agent, model, effort, fast_service: fastService, context_limit: contextLimit });
      },
    });
  const reviewing = !!state.review_run_id;
  const confirmReview = (
    <button type="button" className="collab-btn-primary" disabled={busy} onClick={() => void act("confirm_review", modelSelection.current)}>
      确认并再审一轮
    </button>
  );
  const generate = (
    <button
      type="button"
      className="collab-btn-primary"
      disabled={busy}
      onClick={() => void act("generate", modelSelection.current)}
    >
      {state.version ? "重新整理" : "整理需求文档"}
    </button>
  );

  return (
    <section className="requirement-pane" aria-label="需求理解">
      <header className="requirement-head">
        <strong>需求理解</strong>
        <span>只读 · {modeName(run.snapshot.mode)}</span>
        {reviewing && (
          <button type="button" className="collab-btn-secondary" disabled={sending} onClick={() => void backToReview()}>
            返回审核结果
          </button>
        )}
        {state.version > 0 && (
          <nav aria-label="需求理解视图">
            <button
              type="button"
              className="collab-btn-secondary"
              aria-pressed={tab === "chat"}
              onClick={() => setTab("chat")}
            >
              对话
            </button>
            <button
              type="button"
              className="collab-btn-secondary"
              aria-pressed={tab === "doc"}
              onClick={() => setTab("doc")}
            >
              需求确认文档
            </button>
          </nav>
        )}
      </header>
      {(error || run.error_message) && <p role="alert">{error || run.error_message}</p>}
      <div className={phone ? "requirement-chat collab-detail-body" : "requirement-chat"}
        data-phone-chrome={phone ? "1" : undefined} hidden={tab !== "chat"}>
        <div className={phone ? "remote-phone-thread" : "collab-detail-thread"}>
          <PhoneActivityHostContext.Provider value={activityHost}>
            {conversation || <p role="status">正在打开需求对话…</p>}
          </PhoneActivityHostContext.Provider>
        </div>
        {!handed && (
          <footer className={phone ? "remote-phone-composer" : undefined}>
            <div className="requirement-actions">
              <span>
                {busy
                  ? "模型处理中…"
                  : reviewing ? "聊清楚后点「确认并再审一轮」"
                  : state.version && stale
                    ? "有新对话，文档还没更新"
                    : state.version
                      ? "文档已是最新，在文档页确认后才会开始执行"
                      : "聊清楚后点「整理需求文档」，生成确认文档（此时还不会开始执行）"}
              </span>
              {reviewing ? confirmReview : generate}
            </div>
            {phone && <div className={`remote-phone-activity${isRemoteWebUi ? " remote-glow-frame" : ""}`} ref={setActivityHost} />}
            {editor}
          </footer>
        )}
      </div>
      {tab === "doc" && state.version > 0 && (
        <div className="requirement-document">
          <div className="requirement-actions">
            <strong>需求确认文档 · 第 {state.version} 版</strong>
            {state.version > 1 && (
              <details>
                <summary>以前的版本</summary>
                {Array.from({ length: state.version - 1 }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    className="collab-quiet-link"
                    onClick={() => onOpenFile(`.mindfs/requirements/${run.id}/需求确认文档-v${i + 1}.md`)}
                  >
                    第 {i + 1} 版
                  </button>
                ))}
              </details>
            )}
          </div>
          {stale && <p role="status">有新对话，文档还没更新。请重新整理后交接。</p>}
          <textarea
            aria-label="需求确认文档正文"
            value={text}
            readOnly={handed || busy}
            onChange={(e) =>
              setDraft({ version: state.version, base: edit?.base ?? saved, text: e.target.value })
            }
          />
          {!handed && !reviewing && (
            <>
              <div className="requirement-actions">
                {edit && text !== saved && (
                  <button
                    type="button"
                    className="collab-btn-secondary"
                    disabled={busy || !text.trim()}
                    onClick={() => void act("save")}
                  >
                    保存修改
                  </button>
                )}
                <button type="button" className="collab-btn-secondary" onClick={() => setTab("chat")}>
                  继续聊
                </button>
                {stale && generate}
              </div>
              {alternate && templates && (
                <label>
                  目标模板{" "}
                  <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                    {templates.length === 0 && <option value="">默认配置</option>}
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="requirement-actions">
                <button
                  type="button"
                  className="collab-btn-primary"
                  disabled={busy || stale || !text.trim()}
                  onClick={() =>
                    void act("handoff", {
                      target_mode: target,
                      template_id: alternate ? templateId : undefined,
                      alternate_members:
                        alternate && !templateId
                          ? defaultCollabMembers(agents, target === "group")
                          : undefined,
                    })
                  }
                >
                  确认并开始{modeName(target)}
                </button>
                {!stale && <span>点击后开始执行，之后需求不再修改</span>}
                <button
                  type="button"
                  className="collab-quiet-link"
                  disabled={busy}
                  onClick={() => void toggleTarget()}
                >
                  改为{modeName(target === "quick" ? "group" : "quick")}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {state.handed_run_id && (
        <div className="requirement-actions">
          <span>已交给{reviewing ? "再审一轮" : modeName(state.handed_mode!)}</span>
          <button
            type="button"
            className="collab-btn-secondary"
            onClick={() => onOpenRun(state.handed_run_id!)}
          >
            查看运行
          </button>
        </div>
      )}
    </section>
  );
}
