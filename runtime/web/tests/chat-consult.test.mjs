import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { expect } from "@playwright/test";
import { mount } from "./helpers/mount-app-fixture.mjs";

const agents = [
  { name: "codex", installed: true, available: true, current_model_id: "main", models: [{id: "main", name: "GPT Writer"}] },
  { name: "antigravity", installed: true, available: true, models: [
    { id: "opus-55", name: "Claude Opus 5.5" },
    { id: "gemini-4", name: "Gemini 4" },
    { id: "id-only" },
    { id: "hidden", name:"Internal", hidden: true },
  ] },
];

const fixture = `
  import { ActionBar } from "./src/components/ActionBar";
  import { SessionViewer } from "./src/components/SessionViewer";
  import { consultationModels, consultationFromText } from "./src/services/chatConsult";
  import { sessionService } from "./src/services/session";
  const agents = ${JSON.stringify(agents)};
  window.parse = (s, a = agents) => consultationFromText(s, consultationModels(a), true);
  const owner = { key:"my-chat", name:"Review fixture", agent:"codex", model:"main", mode:"default", effort:"high", type:"chat" };
  window.sent = [];
  sessionService.sendMessage = async (...args) => {window.sent.push(args); return true};
  function Fixture() {
    const [guest, setGuest] = useState(false);
    window.deliver = () => setGuest(true);
    const exchanges = [
      { seq:1, role:"user", content:"Fix reconnect" },
      { seq:2, role:"agent", content:"Updated client" },
      ...(guest ? [{ seq:3, role:"user", content:"Review" },
        { seq:4, role:"agent", content:"R1 duplicate callback", consult:{agent:"antigravity", model:"opus-55", review_seq:2}}] : [])
    ].map(ex => ({...owner, ...ex, timestamp:new Date(1722000000000 + ex.seq * 1000).toISOString()}));
    return <main style={{display:"flex",flexDirection:"column",height:"90vh"}}>
      <SessionViewer rootId="root" session={{...owner,exchanges}} agents={agents}/>
      <ActionBar currentRootId="root" currentSession={owner} status="connected"
        onSendMessage={async (...args) => { window.composed = args; }}/>
    </main>
  }
`;

async function setup(t, width) {
  const page = await mount(t, fixture, req => {
    const url = new URL(req.url());
    if (url.pathname === "/api/agents") return {agents, shells:[]};
    if (url.pathname === "/api/device-collaboration") return url.searchParams.has("activity")
      ? {items:[],now:Date.now()} : [{id:"d",name:"Linux",online:true}];
    if (url.pathname === "/api/candidates") return [{name:"README.md",type:"file"}];
    return [];
  }, width);
  await page.addStyleTag({content:readFileSync(new URL("../src/components/chatConsult.css", import.meta.url),"utf8")});
  return page;
}

test("invite by name without changing the main model or claiming file and device mentions", async t => {
  const page = await setup(t, 1060);
  const editor = page.locator('[contenteditable=true]');
  await editor.fill("@Gem");
  await page.getByRole("option").filter({hasText:"Gemini 4"}).click();
  await page.keyboard.insertText(" any concerns?");
  await expect(page.locator("[data-consult-target]")).toContainText("Gemini 4");
  await page.locator('[data-onboarding=send-action]').click();
  const payload = await page.evaluate(() => window.composed);
  assert.equal(payload[2], "codex");
  assert.deepEqual(payload[9], {agent:"antigravity", model:"gemini-4"});
  const result = await page.evaluate(() => [
    window.parse("@Claude 你觉得呢").choice.model,
    window.parse("review @Gemini 4，why?").choice.model,
    window.parse("@Linux check").choice,
    window.parse("[file: @Gemini 4]").choice,
    window.parse("user@Claude.com").choice,
    window.parse("`@Claude`\n> @Gemini 4").choice,
    window.parse("@Internal review").choice,
    !!window.parse("@Claude @Gemini 4 review").error,
    window.parse("@Gemini please review", []).unavailable,
    window.parse("@id-only check").choice.model,
    window.parse("sample ```\n@Claude review\n```").choice,
  ]);
  assert.deepEqual(result, ["opus-55", "gemini-4", undefined, undefined, undefined, undefined, undefined, true, true, "id-only", undefined]);
});

test("narrow chat remembers the reviewer and returns only a selected reply to the primary model", async t => {
  const page = await setup(t, 375);
  await page.locator(".chat-review-action button").first().click();
  const picker = page.locator(".chat-review-picker");
  await expect(picker).toBeVisible();
  await expect(picker.getByText("GPT Writer")).toHaveCount(0);
  await picker.getByRole("searchbox").fill("opus");
  await picker.getByRole("button").filter({hasText:"Claude Opus"}).click();
  const request = await page.evaluate(() => window.sent[0]);
  assert.equal(request[1], "my-chat");
  assert.equal(request[4], "codex");
  assert.equal(request[5], "main");
  assert.deepEqual(request[9].consult, {agent:"antigravity",model:"opus-55",review_seq:2});
  await page.evaluate(() => window.deliver());
  await expect(page.locator(".chat-review-byline")).toContainText("Claude Opus 5.5");
  assert.equal(await page.evaluate(() => window.sent.length), 1);
  await page.locator(".chat-advice-action").click();
  assert.deepEqual(await page.evaluate(() => window.sent[1][9]), {advice_seq:4});
  await page.locator(".chat-review-action button").first().click();
  await expect(picker).toHaveCount(0);
  assert.deepEqual(await page.evaluate(() => window.sent[2][9]), request[9]);
});
