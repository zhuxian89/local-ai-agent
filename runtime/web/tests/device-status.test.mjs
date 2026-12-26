import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { webDist } from "./helpers/web-dist.mjs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, expect, webkit } from "@playwright/test";

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite"))("esbuild");

test("device replies, questions, stop and clocks in the chat viewer", async t => {
  // Let the browser load only the styles linked by the shipped entry.
  const dist = await webDist(t);
  const html = readFileSync(join(dist, "index.html"), "utf8");
  const styles = html.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g).join("\n");
  const bundle = await build({
    stdin: { resolveDir: fileURLToPath(new URL("../", import.meta.url)), loader: "tsx", contents: `
      import React from "react";
      import { createRoot } from "react-dom/client";
      import { SessionViewer } from "./src/components/SessionViewer";
      import { useSessionViewModel } from "./src/app/workbench/useSessionViewModel";
      import { PhoneActivityHostContext } from "./src/components/remoteui/phoneSessionFacts";
      import { I18nProvider } from "./src/i18n";
      import { sessionService } from "./src/services/session";
      import { bootstrapService } from "./src/services/bootstrap";
      bootstrapService.canUseProtectedAPI = () => true;
      window.ideaAgent = {locale:"zh-CN"};
      const now = Date.now();
      const original = {role:"user", seq:1, timestamp:new Date(now-360000000).toISOString(), content:"@Linux 帮我检查服务器"};
      const local = {role:"user", seq:3, timestamp:new Date(now-113000).toISOString(), content:"本机继续回答"};
      const task = {status:"running", seq:1, task:"检查部署", project:"Demo", version:1};
      const rows = [
        {...task, request_id:"linux", target:"L", name:"Linux-Production-Shanghai-01", started:now-358822000, updated:now-3319000,
          progress:{operation:"read",subject:"/var/log/production/deploy-really-long-filename.log"}},
        {...task, request_id:"win", target:"W", name:"Windows 超长服务器 02", started:now-1122000, updated:now-6200,
          progress:{operation:"search",subject:"502"}}
      ];
      window.controls = [];
      window.fetch = async (url,options) => {
        const query = new URL(url,location.href).searchParams;
        if (options?.method === "POST") {
          window.controls.push(JSON.parse(options.body));
          return Response.json({});
        }
        const id = query.get("request_id");
        return Response.json({items: query.get("session_key")==="A" ? rows.filter(row => !id || row.request_id===id) : [], now:Date.now()});
      };
      window.update = (index,patch) => {
        const row = rows[index];
        Object.assign(row, {version:row.version + 1, updated:Date.now()},patch);
        sessionService.handleMessage({type:"session.device",payload:{root_id:"project",session_key:"A",request_id:row.request_id}});
      };
      const root = createRoot(document.getElementById("viewer"));
      function Summaries({session}) {
        const {ideaUserMessageSummaries} = useSessionViewModel({
          appFoundationApi:{}, currentRootApi:{}, sessionSelectionApi:{}, managedRootsApi:{managedRootIds:[]},
          sessionListApi:{}, sessionCacheStateApi:{}, sessionRestoreApi:{selectedSessionSnapshot:session},
        });
        return <output hidden data-summaries>{ideaUserMessageSummaries.map(item => item.summary).join("|")}</output>;
      }
      window.renderSession = (session) => {
        root.render(<I18nProvider><PhoneActivityHostContext.Provider value={document.querySelector("#host")}>
          <Summaries session={session} />
          <SessionViewer session={session} connected rootId="project" phone={innerWidth<640}/>
        </PhoneActivityHostContext.Provider></I18nProvider>);
      };
      window.render = (pending, key="A", more=false, long=false) => {
        const exchanges = [original, {role:"agent", seq:2, content:"正在后台处理。"}, local];
        if (pending && !more) exchanges.push({role:"tool",toolCall:{callId:"t",kind:"read",title:"read",status:"running",meta:{path:"/usr/src/example/ApiTest.java"}}});
        else exchanges.push({role:"agent",seq:4,content:"本机已经回答。"});
        if (long) {
          for (let i=5;i<55;i+=2) exchanges.push(
            {role:"user",seq:i,timestamp:local.timestamp,content:"中间问题 "+i},
            {role:"agent",seq:i+1,content:"中间回答 "+(i+1)}
          );
        }
        if (more) exchanges.push({role:"user",seq:5,content:"下一条问题",timestamp:new Date(Date.now()+100).toISOString()});
        const session = {type:"chat",key, agent:"codex",pending,exchanges};
        root.render(<I18nProvider><PhoneActivityHostContext.Provider value={document.querySelector("#host")}>
          <SessionViewer session={session} connected rootId="project" phone={innerWidth<640}/>
        </PhoneActivityHostContext.Provider></I18nProvider>);
      };
      window.sync = () => sessionService.handleMessage({type:"session.device",payload:{root_id:"project",session_key:"A"}});
      window.render(true);
    ` },
    bundle: true, write: false, outdir: "/tmp/device-status", format: "iife", jsx: "automatic",
    loader: { ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.VITE_NATIVE_PLATFORM": '""' },
  });
  const browser = process.env.DEVICE_WEBKIT ? await webkit.launch() : await chromium.launch({ headless: true, channel: "chrome" });
  t.after(() => browser.close());
  for (const width of [320,375,1120]) {
    await t.test(String(width), async t => {
      const context = await browser.newContext({viewport:{width,height:750},hasTouch:width<640,locale:"zh-CN"});
      t.after(() => context.close());
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
      const phone = width<640;
      await page.route("http://device.test/**", route => {
        const path = new URL(route.request().url()).pathname;
        if (path.startsWith("/assets/")) return route.fulfill({path:join(dist,path)});
        return route.fulfill({contentType:"text/html",body:`<!doctype html><html data-theme="light" data-device="${phone?"phone":"desktop"}"><head>${styles}</head><body style="margin:0">
          <div id="viewer" style="display:flex;height:590px"></div>
          <div class="${phone?"remote-phone-composer":""}"><div id="host" class="${phone?"remote-phone-activity":"remote-status-activity"} remote-glow-frame"></div>
          <input id="draft" aria-label="draft"></div></body></html>`});
      });
      await page.goto("http://device.test/");
      await page.addScriptTag({content:bundle.outputFiles.find(file => file.path.endsWith(".js")).text});
      const bar = page.locator("#host .dc-bar");
      const columns = bar.locator(".dc-column");
      await expect(columns).toHaveCount(3);
      await expect(bar).toHaveCSS("height","58px");
      await expect(bar.locator(".dc-time")).toHaveCount(6);
      await expect(bar.locator(".dc-time svg:visible")).toHaveCount(phone ? 6 : 0);
      await expect(bar.locator(".dc-action :is(.dc-short,.dc-wide):visible")).toHaveCount(3);
      await expect(columns.nth(1)).toHaveAccessibleName(/Linux.*01.*正在读取.*deploy-really-long-filename\.log.*99:.*上次更新/);
      await expect(columns.nth(2).locator(".dc-short")).toHaveText("查502");
      await expect(columns.nth(0).locator(".dc-short")).toHaveText("读ApiTest.java");
      await expect(columns.nth(1).locator(".dc-tail")).toHaveText("01");
      if (process.env.DEVICE_SCREENSHOTS) await bar.screenshot({path:process.env.DEVICE_SCREENSHOTS+"/status-"+width+".png"});
      assert.equal(await bar.locator(".dc-line,.dc-column,.dc-time").evaluateAll(nodes => nodes.some(node => node.scrollWidth>node.clientWidth+1)),false);
      await page.evaluate(() => window.update(0,{status:"needs_project",project:"",choices:[
        {id:"one",name:"branch-a/Lib"},{id:"two",name:"branch-b/Lib"}
      ]}));
      await expect(columns.nth(1)).toHaveAttribute("data-device-state","wait");
      await columns.nth(1).click();
      await page.getByRole("button",{name:"branch-b/Lib"}).click();
      await page.evaluate(() => window.update(0,{status:"running",project:"Lib",choices:null}));
      await page.evaluate(() => window.update(1,{status:"waiting_for_user",question:{
        callId:"q", kind:"ask_user",status:"running",meta:{questions:[{question:"需要查哪天？"}]},
      }}));
      await expect(columns.nth(2)).toHaveAttribute("data-device-state","wait");
      await columns.nth(2).click();
      const win = page.locator('[data-device-id="win"]');
      await expect(win).toBeFocused();
      await win.locator("textarea").fill("周五");
      await win.locator(".mindfs-ask-submit").click();
      await page.locator('[data-device-id="linux"] .dc-stop').click();
      assert.deepEqual(await page.evaluate(() => window.controls),[
        {request_id:"linux",op:"select",choice:"two"},
        {request_id:"win",op:"answer",tool_id:"q",answers:{q_0:"周五"}},{request_id:"linux",op:"cancel"},
      ]);
      await page.evaluate(() => window.render(true,"A",false,true));
      const anchor = page.locator('[data-session-seq="25"]');
      // Locating a question pauses auto-scroll. Start the reading check at the latest message.
      await page.locator('[data-session-seq="54"]').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-session-seq="54"]')).toBeInViewport();
      await anchor.evaluate(el => el.scrollIntoView({block:"center"}));
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      await expect(anchor).toBeInViewport();
      const y = (await anchor.boundingBox()).y;
      await page.locator("#draft").fill("还没发出去的草稿");
      await page.evaluate(() => {
        window.update(0,{status:"cancelled",finished:Date.now()});
        window.update(1,{status:"completed",reply:"**远端已查完**",question:null,finished:Date.now()});
      });
      await expect(win).toContainText("本机回答结束后显示");
      await expect(page.getByText("远端已查完")).toHaveCount(0);
      await page.evaluate(() => window.render(false,"A",false,true));
      await expect(win).toContainText("远端已查完");
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      assert.ok(Math.abs((await anchor.boundingBox()).y - y)<2, "visible message moved after a device reply");
      await expect(columns).toHaveCount(2);
      await expect(columns.nth(1)).toHaveAttribute("data-device-state","reply");
      await expect(win.locator("blockquote")).toHaveText("@Linux 帮我检查服务器");
      await expect(page.locator("#draft")).toBeFocused();
      await expect(page.locator("#draft")).toHaveValue("还没发出去的草稿");
      await page.evaluate(() => { window.render(true,"A",true); window.update(1,{version:1,status:"running"}); });
      await expect(win).toContainText("远端已查完");
      const text = await page.locator("#viewer").innerText();
      assert.ok(text.indexOf("本机已经回答") < text.indexOf("远端已查完") && text.indexOf("远端已查完") < text.indexOf("下一条问题"));
      await page.evaluate(() => window.sync());
      await expect(win).toContainText("远端已查完");
      await expect(page.locator("[data-device-id]")).toHaveCount(2);
      await page.evaluate(() => {
        document.documentElement.dataset.theme = "dark";
        window.render(false);
        window.update(0, {request_id:"followup", started:Date.now()+1, finished:null, status:"running",
          progress:{operation:"execute",subject:"git"}});
      });
      await expect(columns).toHaveCount(1);
      await expect(columns.first()).toHaveAccessibleName(/Linux.*01.*正在执行 git.*上次更新/);
      await expect(bar.locator(".dc-time")).toHaveCount(2);
      await expect(bar).toHaveCSS("height","58px");
      if (process.env.DEVICE_SCREENSHOTS) await bar.screenshot({path:process.env.DEVICE_SCREENSHOTS+"/single-dark-"+width+".png"});
      await page.evaluate(() => window.render(true));
      await expect(columns).toHaveCount(2);
      await expect(bar).toHaveCSS("height", "58px");
      await expect(bar.locator(".dc-time :is(.dc-full,.dc-brief):visible")).toHaveCount(4);
      if (process.env.DEVICE_SCREENSHOTS) await bar.screenshot({path:process.env.DEVICE_SCREENSHOTS+"/pair-dark-"+width+".png"});
      await page.evaluate(() => {
        const hiddenWakeup = { role:"user", seq:5, hidden:true, timestamp:new Date(Date.now()+200).toISOString(), content:"[设备协作回信] 远端完成" };
        const analysis = { role:"agent", seq:6, content:"已自动结合远端回信完成分析。" };
        const session = {
          type:"chat", key:"A", agent:"codex", pending:false,
          exchanges:[
            {role:"user", seq:1, timestamp:new Date(Date.now()-360000000).toISOString(), content:"@Linux 帮我检查服务器"},
            {role:"agent", seq:2, content:"正在后台处理。"},
            hiddenWakeup,
            analysis,
          ],
        };
        window.renderSession(session);
      });
      await expect(page.getByText("已自动结合远端回信完成分析。")).toBeVisible();
      await expect(page.getByText("[设备协作回信] 远端完成")).toHaveCount(0);
      await expect(page.locator("[data-summaries]")).toHaveText("@Linux 帮我检查服务器");
      const autoText = await page.locator("#viewer").innerText();
      assert.ok(autoText.indexOf("远端已查完") !== -1 && autoText.indexOf("远端已查完") < autoText.indexOf("已自动结合远端回信完成分析。"));
      // Once both remote replies and local analysis finish, the status bar must auto-dismiss
      // even if the original DeviceMessage card has scrolled out of view.
      await page.evaluate(() => window.update(0, { seq:5, task:"继续核对", status: "completed", reply: "git clean", finished: Date.now() + 300 }));
      await expect(page.locator('[data-device-id="followup"] blockquote')).toHaveText("继续核对");
      await expect(columns.first()).toHaveAttribute("data-device-state", "reply");
      await expect(bar).toHaveCount(0, { timeout: 5000 });
      await page.evaluate(() => window.render(false,"B"));
      await expect(page.locator(".dc-message,.dc-column")).toHaveCount(0);
      assert.deepEqual(errors,[]);
    });
  }
});
