import { test } from "node:test";
import assert from "node:assert/strict";
import { expect } from "@playwright/test";
import { mount } from "./helpers/mount-app-fixture.mjs";

test("native compaction updates the first card in place, with optional status details", async t => {
  const page = await mount(t, `
    import { useSessionCache } from "./src/app/useSessionCache";
    import { buildBaseTimeline } from "./src/hooks/useSessionStream";
    import { CompactNoticeCard } from "./src/components/TimelineNoticeCards";
    function Fixture() {
      const refs = useRef({});
      const [, redraw] = useState(0);
      const cache = useSessionCache({
        currentRootIdRef: useRef("root"), sessions: [], sessionCacheRef: refs,
        rootSessionKey: (_, key) => key, bumpCacheVersion: () => redraw(v => v + 1),
      });
      window.notice = n => cache.appendCompactNoticeForSession("root", "session", n);
      window.reopen = (session) => { refs.current.session = session; redraw(v => v + 1); };
      window.setCardLocale = useI18n().setLocale;
      const session = refs.current.session;
      const timeline = buildBaseTimeline(session?.exchanges || [], session?.exchange_aux || {});
      return timeline.map(item => <section key={item.id} data-testid={item.id}>
        {item.type === "compact" ? <CompactNoticeCard notice={item.compactNotice} /> : item.content}
      </section>);
    }
  `, () => ({}));
  await page.waitForFunction(() => !!window.notice);
  const send = notice => page.evaluate(value => window.notice(value), notice);
  const a = page.getByTestId("a");
  await send({ id: "a", status: "in_progress" });
  await expect(a).toHaveText("Compacting context");
  await send({ id: "b", status: "completed" });
  await expect(page.getByTestId("b")).toHaveText("Context compacted");
  await send({ id: "a", summaryChunk: { type: "text", text: "native " } });
  await send({ id: "a", summaryChunk: { type: "text", text: "summary" } });
  await expect(a).toContainText("native summary");
  await send({ id: "a", status: "completed", blocks: [{ type: "text", text: "final summary" }] });
  await expect(a).toHaveText("Context compactedfinal summary");
  await expect(page.locator("section").first()).toHaveAttribute("data-testid", "a");
  await send({ id: "a", status: "failed", blocks: [], error: "model unavailable" });
  await expect(a).toHaveText("Context compaction failedmodel unavailable");
  await send({ id: "a", status: "cancelled", error: "" });
  await expect(a).toHaveText("Context compaction cancelled");
  await send({ id: "c", status: "_queued" });
  await expect(page.getByTestId("c")).toContainText("_queued");
  await expect(page.locator("section")).toHaveCount(3);
  await page.evaluate(() => window.reopen({
    exchanges: [{ role: "agent", seq: 1, content: "before\nafter" }],
    exchange_aux: { 1: [{ line: 1, compact: { id: "a", status: "completed", blocks: [{ type: "text", text: "kept" }] } }] },
  }));
  await send({ id: "a", summaryChunk: { type: "text", text: "!" } });
  await expect(page.locator("section")).toHaveText(["before", "Context compactedkept!", "after"]);
  await page.evaluate(() => window.setCardLocale("zh-CN"));
  await expect(a).toHaveText("上下文已压缩kept!");
});

test("opening an older AGY cache backfills checkpoints once", async t => {
  const page = await mount(t, `
    import { saveCachedSession } from "./src/services/sessionCache";
    import { sessionService, syncSession } from "./src/services/session";
    import { buildBaseTimeline } from "./src/hooks/useSessionStream";
    const base = {
      key: "agy-history", agent: "antigravity", activity_history_version: 1, reply_metadata_version: 1,
      exchanges: [{ seq: 1, role: "user", content: "go" }, { seq: 2, role: "agent", content: "前🌱后" }],
    };
    const card = { seq: 2, line: 1, column: 3, compact: { id: "agy:native:7", status: "completed" } };
    window.checkAGYCache = async () => {
      await saveCachedSession("root", base);
      const calls = [];
      sessionService.syncExternalSession = async () => {
        calls.push("full");
        return { ...base, activity_history_version: 2, exchange_aux: { 2: [card] } };
      };
      sessionService.getSession = async () => {
        calls.push("delta");
        return { key: base.key, agent: base.agent, exchanges: [], exchange_aux: { 2: [{ ...card, compact: { ...card.compact, summary: "native text" } }] } };
      };
      const first = (await syncSession("root", base.key)).session;
      const second = (await syncSession("root", base.key)).session;
      const timeline = buildBaseTimeline(second.exchanges, second.exchange_aux);
      return [calls, first.activity_history_version, second.activity_history_version, timeline.map(x => x.compactNotice?.summary || x.content)];
    };
    function Fixture() { return null; }
  `, () => ({}));
  const result = await page.evaluate(() => window.checkAGYCache());
  assert.deepEqual(result, [["full", "delta"], 2, 2, ["go", "前🌱", "native text", "后"]]);
});
