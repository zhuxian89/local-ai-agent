import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { build } from "vite";
import { chromium } from "@playwright/test";

const webDir = fileURLToPath(new URL("../", import.meta.url));

// 一份典型的会议正式计划：标题层级、表格、代码、清单、引用、长中文段落、链接。
const sample = `# 正式计划：缓存改造

本计划来自会议第 2 轮的共识，包含目标、步骤和验证方式。关键决定引用作者原话，别把模型推测写成决定。

## 目标

- 降低详情页首屏延迟到 300ms 以内
- 保持现有接口返回结构不变

## 方案对比

| 方案 | 优点 | 风险 |
| --- | --- | --- |
| 本地缓存 | 实现简单，命中快 | 多实例数据不一致 |
| Redis 缓存 | 多实例共享 | 新增依赖，运维成本 |

## 实施步骤

1. 在 \`internal/cache\` 增加读写封装
2. 详情接口接入缓存，TTL 设为 60 秒
   - 写操作主动失效
3. 补充单元测试与压测脚本

> 作者裁决：先做本地缓存，不引入 Redis。

\`\`\`go
func (c *Cache) Get(key string) (Value, bool) {
	return c.store.Load(key)
}
\`\`\`

联系（team@example.org）或访问 https://example.org/docs 。

参考 [缓存设计说明](docs/cache.md)，以及 README 中的部署章节。

---

## 验证

运行 \`go test ./...\` 全部通过，并记录首屏耗时的对比数据。
`;

test("文件预览用文档排版，聊天等场景保持原有样式", async (t) => {
  const workDir = await mkdtemp(path.join(webDir, ".markdown-doc-"));
  t.after(() => rm(workDir, { recursive: true, force: true }));
  const rel = path.relative(webDir, workDir);
  const outDir = path.join(workDir, "dist");

  await writeFile(path.join(workDir, "index.html"), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="./main.tsx"></script></body></html>');
  await writeFile(path.join(workDir, "main.tsx"), `
import React from "react";
import { createRoot } from "react-dom/client";
import "../src/index.css";
import { I18nProvider } from "../src/i18n";
import { MarkdownViewer } from "../src/components/MarkdownViewer";
const sample = ${JSON.stringify(sample)};
createRoot(document.getElementById("root")).render(
  <I18nProvider>
    <div id="doc" style={{ width: "100%", padding: "24px 16px", boxSizing: "border-box" }}><MarkdownViewer content={sample} variant="document" /></div>
    <div id="chat"><MarkdownViewer content={sample} /></div>
  </I18nProvider>,
);
`);
  await build({
    root: webDir,
    logLevel: "silent",
    build: { outDir, emptyOutDir: true, rollupOptions: { input: path.join(workDir, "index.html") } },
  });
  const htmlPath = path.join(outDir, rel, "index.html");
  const html = await readFile(htmlPath, "utf8");
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(html.replace(/(src|href)="\/?(assets\/)/g, '$1="/$2'));
      return;
    }
    try {
      const file = await readFile(path.join(outDir, decodeURIComponent(url.pathname)));
      response.setHeader("Content-Type", url.pathname.endsWith(".css") ? "text/css" : url.pathname.endsWith(".js") ? "text/javascript" : "application/octet-stream");
      response.end(file);
    } catch {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  t.after(() => browser.close());
  const shotDir = process.env.MARKDOWN_SHOT_DIR;
  const expanded = [];
  for (const [viewport, label] of [[{ width: 1280, height: 900 }, "desktop"], [{ width: 390, height: 844 }, "phone"]]) {
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({ viewport });
      // iOS 16.0–16.3 的 WebKit 不支持正则后行断言，Vite 会将它编译为 new RegExp。
      if (label === "phone") {
        await page.addInitScript(() => {
          window.RegExp = new Proxy(RegExp, {
            construct(target, args) {
              if (typeof args[0] === "string" && /\(\?<[=!]/.test(args[0])) {
                throw new SyntaxError("Invalid regular expression: invalid group specifier name");
              }
              return Reflect.construct(target, args);
            },
          });
        });
      }
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForSelector("#doc h1", { timeout: 5000 }).catch(error => {
        assert.deepEqual(errors, []);
        throw error;
      });
      for (const scope of ["#doc", "#chat"]) {
        assert.equal(await page.locator(scope + ' a[href="mailto:team@example.org"]').count(), 1);
        assert.equal(await page.locator(scope + ' a[href="https://example.org/docs"]').count(), 1);
        assert.ok((await page.locator(scope).innerText()).includes("联系（team@example.org）"));
      }

      const doc = page.locator("#doc .markdown-viewer");
      await assert.equal(await doc.getAttribute("class"), "markdown-viewer markdown-document prose");
      const h2 = page.locator("#doc h2").first();
      assert.ok(await h2.getAttribute("data-source-line"), "document headings keep the source line for file jumps");
      assert.equal(await h2.getAttribute("style"), null, "document headings must not carry inline styles");
      assert.equal(await page.locator("#doc table").getAttribute("style"), null);
      const tableWrap = await page.locator("#doc table").evaluate((el) => el.parentElement.className);
      assert.equal(tableWrap, "markdown-table-wrap");

      const sizes = await page.evaluate(() => ({
        h1: parseFloat(getComputedStyle(document.querySelector("#doc h1")).fontSize),
        h2: parseFloat(getComputedStyle(document.querySelector("#doc h2")).fontSize),
        p: parseFloat(getComputedStyle(document.querySelector("#doc p")).fontSize),
      }));
      assert.ok(sizes.h1 > sizes.h2 && sizes.h2 > sizes.p, `heading hierarchy must be visible: ${JSON.stringify(sizes)}`);

      const chatH1 = page.locator("#chat h1").first();
      assert.ok(await chatH1.getAttribute("style"), "chat messages keep their inline styles");
      assert.ok(!(await page.locator("#chat .markdown-viewer").getAttribute("class")).includes("prose"));

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 0, `no horizontal page scroll on ${label}: ${overflow}px`);

      if (shotDir) {
        await page.locator("#doc").screenshot({ path: path.join(shotDir, `document-${label}-${theme}.png`) });
      }
      expanded.push(`${label}-${theme}`);
      await page.close();
    }
  }
  assert.equal(expanded.length, 4);
});
