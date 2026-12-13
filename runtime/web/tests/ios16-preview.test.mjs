import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { chromium, webkit, expect } from "@playwright/test";

// One black square on a white page. Check pixels, since PDF.js creates a blank canvas before rendering.
function samplePDF() {
  const stream = "10 10 70 70 re f\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = String(pdf.length).padStart(10, "0");
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset + " 00000 n \n";
  });
  return pdf + "xref\n0 5\n0000000000 65535 f \n" + offsets.join("") +
    `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
}

test("PDF, linked Mermaid diagrams and status styles work without newer WebKit APIs", async t => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const outDir = await mkdtemp(path.join(tmpdir(), "ios16-preview-"));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  const entry = "tests/fixtures/ios16-preview.html";
  await build({ root, logLevel: "silent", build: { outDir, emptyOutDir: true,
    rollupOptions: { input: path.join(root, entry) } } });
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const match = url.pathname.match(/^\/n\/([^/]+)\/p\/project\/(.*)$/);
    if (!match) return response.writeHead(404).end();
    const [, version, file] = match;
    if (file === "api/file" && url.searchParams.get("raw") === "1") {
      return response.writeHead(200, { "Content-Type": "application/pdf" }).end(samplePDF());
    }
    const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css" };
    const type = types[path.extname(file)];
    if (!type) return response.writeHead(404).end();
    let body = await readFile(path.join(outDir, file), "utf8");
    if (version !== "modern" && file.endsWith(".css")) {
      body = body.replace(/@property\s+--[\w-]+\s*\{[^}]*\}/g, "");
      if (version === "16.0") body = body.replaceAll("color-mix(", "unsupported-mix(");
    }
    if (version !== "modern" && file.includes("/pdf.worker")) {
      assert.doesNotMatch(body, /\bstatic\s*\{/, "worker must parse before iOS 16.4");
      // Vite also emits a URL wrapper that runs on the main thread.
      body = "if (typeof document === 'undefined') delete Promise.withResolvers;\n" + body;
    }
    response.writeHead(200, { "Content-Type": type }).end(body);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const browser = process.env.IOS16_WEBKIT ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  for (const version of ["16.0", "16.3", "modern"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    if (version !== "modern") {
      await page.addInitScript(() => {
        delete Promise.withResolvers;
        delete URL.canParse;
        delete CSS.registerProperty;
        delete CSSStyleSheet.prototype.replaceSync;
        window.CSSStyleSheet = new Proxy(CSSStyleSheet, {
          construct() { throw new TypeError("CSSStyleSheet is not a constructor"); },
        });
      });
    }
    await page.goto(`http://127.0.0.1:${server.address().port}/n/${version}/p/project/${entry}`);
    await expect(page.locator('svg[id^="mindfs-mermaid-"]')).toHaveCount(2);
    await expect(page.locator('.markdown-viewer svg a')).toHaveCount(1);
    const canvas = page.locator(".document-preview-pdf-page");
    await expect(canvas).toBeVisible();
    await expect.poll(() => canvas.evaluate(c => {
      const red = (x, y) => c.getContext("2d").getImageData(c.width * x, c.height * y, 1, 1).data[0];
      return [red(0.2, 0.8), red(0.8, 0.2)];
    })).toEqual([0, 255]);

    for (const theme of ["light", "dark"]) {
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      for (const selector of [".markdown-document code", ".session-activity", ".remote-phone-new-btn"]) {
        await expect(page.locator(selector)).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      }
      await expect(page.locator(".remote-phone-new-btn")).toHaveCSS("border-top-width", "1px");
    }
    for (const fx of ["orbit", "dual", "sweep", "breathe"]) {
      const images = await page.locator(".remote-glow-frame").evaluate((frame, effect) => {
        document.documentElement.dataset.glowFx = effect;
        const animations = frame.getAnimations({ subtree: true });
        return [0, 3500].map(time => {
          for (const animation of animations) {
            animation.pause();
            animation.currentTime = time;
          }
          return getComputedStyle(frame, "::before").backgroundImage;
        });
      }, fx);
      assert.ok(images.every(image => image !== "none"), `${version} ${fx}`);
      if (fx === "orbit" || fx === "dual") assert.notEqual(images[0], images[1], `${version} ${fx}`);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
});
