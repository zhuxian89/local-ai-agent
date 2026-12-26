import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium, expect, webkit } from "@playwright/test";
import { webDist } from "./helpers/web-dist.mjs";

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite"))("esbuild");

test("personal tools, proposal evidence and feedback on the standalone entry", async (t) => {
  const dist = await webDist(t);
  const styles = readFileSync(join(dist, "index.html"), "utf8")
    .match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)
    .join("\n");
  const bundle = await build({
    stdin: {
      resolveDir: fileURLToPath(new URL("../", import.meta.url)),
      loader: "tsx",
      contents: `
    import React from "react";
    import {createRoot} from "react-dom/client";
    import {I18nProvider} from "./src/i18n";
    import {bootstrapService} from "./src/services/bootstrap";
    import {PersonalWorkspace} from "./src/components/personal/PersonalWorkspace";
    import {ProjectTools,ReplyTools} from "./src/components/personal/entries";
    window.ideaAgent={locale:"zh-CN"};
    bootstrapService.canUseProtectedAPI=()=>true;
    window.calls=[];window.answers=[];window.drafts=[];
    const saved={};
    window.fetch=async(input,init={})=>{
      const url=new URL(input,location.href);
      window.calls.push(url.pathname+url.search);
      if(url.pathname.endsWith("/analyze")){
        window.answers.push(JSON.parse(init.body));
        return Response.json({text:JSON.stringify(window.next)});
      }
      if(url.searchParams.has("overview"))return Response.json({items:[
        {id:"local",online:true,name:"MacBook",computer:{version:"0.1.89-standalone.5",stats:{cpu_percent:21,mem_percent:62,mem_used:8e9,mem_total:16e9,cpu_cores:8}}},
        {id:"linux",online:true,name:"Linux 221",computer:{version:"0.1.88",target:"0.1.89-standalone.5",stats:{cpu_percent:22,mem_percent:87,mem_used:14e9,mem_total:16e9,cpu_cores:8}}},
        {id:"win",online:false,name:"Windows"}
      ]});
      if(url.pathname.endsWith("git/status"))return Response.json({available:true,branch:"main",dirty_count:1,items:[{path:"changed.ts",status:"M"}]});
      if(init.method==="PUT"){const {tool,kind}=JSON.parse(init.body);saved[kind]=tool}
      return Response.json({items:saved});
    };
    const sessions=["第一次更新","核对更新版本","你好"].map((name,i)=>({key:"k"+i,name,root_id:"project",updated_at:new Date(Date.now()-i*1000).toISOString()}));
    const row={started:Date.now()-8000,updated:Date.now(),status:"completed",reply:"private reply",task:"secret task",name:"hidden hostname"};
    createRoot(document.querySelector("#viewer")).render(<I18nProvider><PersonalWorkspace enabled root="project" projects={[{id:"project",name:"Demo"}]}
     sessions={sessions} agents={[{name:"codex",installed:true}]} facts={()=>({state:"idle"})} draft={v=>window.drafts.push(v)} jump={s=>window.jumped=s.key}>
      <ProjectTools/><ReplyTools root="project" sessionKey="k1" seq={8} content="cpu" rows={[row]} busy={false}/>
    </PersonalWorkspace></I18nProvider>);
  `,
    },
    bundle: true,
    write: false,
    outdir: "/tmp/personal-tools",
    format: "iife",
    jsx: "automatic",
    loader: { ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.VITE_NATIVE_PLATFORM": '""' },
  });
  const browser = process.env.DEVICE_WEBKIT
    ? await webkit.launch()
    : await chromium.launch({ headless: true, channel: "chrome" });
  t.after(() => browser.close());
  for (const width of [320, 375, 1120]) {
    await t.test(String(width), async (t) => {
      const page = await browser.newPage({
        viewport: { width, height: 720 },
        hasTouch: width < 600,
        locale: "zh-CN",
      });
      t.after(() => page.close());
      page.setDefaultTimeout(4000);
      const errors = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.route("http://personal.test/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.startsWith("/assets/")) return route.fulfill({ path: join(dist, path) });
        return route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html data-theme="${width === 375 ? "dark" : "light"}"><head><meta name="local-ai-agent-mode" content="standalone">${styles}</head><body><div id="viewer"></div></body></html>`,
        });
      });
      await page.goto("http://personal.test/");
      await page.addScriptTag({ content: bundle.outputFiles.find((x) => x.path.endsWith(".js")).text });
      const dlg = page.getByRole("dialog"),
        button = (name) => dlg.getByRole("button", { name, exact: true });
      const open = (name) => page.locator("#viewer").getByRole("button", { name, exact: true }).click();
      const close = () => button("关闭").click();
      const check = async (name) => {
        await expect(dlg).toBeVisible();
        assert.equal(await dlg.evaluate((d) => d.scrollWidth > d.clientWidth + 1), false);
        if (process.env.PERSONAL_SCREENSHOTS)
          await page.screenshot({ path: process.env.PERSONAL_SCREENSHOTS + "/" + name + "-" + width + ".png" });
      };
      await open("保留为工具");
      await expect(dlg.locator(".pt-device button,button.pt-device")).toHaveCount(3);
      await expect(dlg).toContainText("离线");
      await check("computer");
      await button("修改工具").click();
      await dlg.locator("select").first().selectOption("memory");
      await expect(dlg.locator("button.pt-device").first()).toContainText("Linux 221");
      await dlg.getByText("核对运行版本和上次自更新目标").click();
      await expect(dlg.locator(".pt-notice")).toContainText("0.1.88");
      await button("保留为工具").click();
      await expect(dlg).toContainText("已保留");
      await close();
      await open("我的工具");
      await dlg.getByText("电脑状态", { exact: true }).click();
      await expect(dlg.locator("button.pt-device").first()).toContainText("Linux 221");
      await button("我的工具").click();
      await dlg.getByText("多项目 Git 改动", { exact: true }).click();
      await dlg.locator("summary").first().click();
      await expect(dlg).toContainText("changed.ts");
      await close();
      assert.deepEqual(await page.evaluate(() => window.answers), []);
      await open("刚才这里有问题");
      await expect(dlg).toContainText("已回信");
      await dlg.locator("textarea").first().fill("状态没有收起");
      await check("feedback");
      await dlg.getByText("附上最近事件").click();
      await button("放入新对话草稿").click();
      const [draft] = await page.evaluate(() => window.drafts);
      assert.match(draft, /状态没有收起/);
      assert.doesNotMatch(draft, /secret task|private reply|hidden hostname|已回信/);
      await open("本周建议");
      await expect(dlg).toContainText("直接看哪些电脑");
      await check("idea");
      await dlg.getByText("让 Agent 从历史里找新建议").click();
      await dlg.getByText("你好", { exact: true }).click();
      await page.evaluate(
        () => (window.next = { title: "test", reason: "test", change: "test", refs: [1, 99] }),
      );
      await button("分析所选标题").click();
      await expect(dlg.getByRole("alert")).toContainText("来源");
      assert.doesNotMatch(await page.evaluate(() => window.answers[0].message), /你好/);
      await page.evaluate(
        () => (window.next = { title: "新建议", reason: "重复查版本", change: "做一次自动核对", refs: [1, 2] }),
      );
      await button("分析所选标题").click();
      await expect(dlg).toContainText("新建议");
      await button("采纳为需求").click();
      await button("保存草稿").click();
      await close();
      await open("本周建议");
      await button("带入新对话").click();
      assert.match(await page.evaluate(() => window.drafts[1]), /新建议/);
      assert.deepEqual(errors, []);
    });
  }
});
