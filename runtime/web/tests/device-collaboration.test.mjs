import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

test('device collaboration keeps mentions as text and preserves draft on conflicts', async t => {
  const bundle = await build({
    stdin: { resolveDir: fileURLToPath(new URL('../', import.meta.url)), loader: 'tsx', contents: `
      import React, { useState } from 'react';
      import { createRoot } from 'react-dom/client';
      import { DeviceRows } from './src/components/devices/DeviceRows';
      import { ActionBar } from './src/components/ActionBar';
      import { I18nProvider } from './src/i18n';
      import { bootstrapService } from './src/services/bootstrap';
      bootstrapService.canUseProtectedAPI = () => true;
      window.ideaAgent = { locale: 'zh-CN' };
      window.sent = [];
      const agents = [{name:"codex", installed:true, available:true, protocol:"codex-sdk",
        models:[{id:"model-1",name:"Model One"}], modes:[{id:"default",name:"Default"}]}];
      const original = window.fetch;
      window.fetch = async (url, options) => String(url).endsWith('/device-collaboration/settings') ?
        (options?.method === "PUT" ? Response.json(window.saved = JSON.parse(options.body)) :
        Response.json({ settings:{enabled:false,agent:'codex',model:'',root:''},projects:[{id:'root',name:'MindFS'}] })) :
        String(url).endsWith('/device-collaboration/check') ? (options.body.includes('ambiguous') ? Response.json({error:'重名'}, {status:409}) : Response.json({})) :
        String(url).includes('/device-collaboration?root_id=root') ? Response.json([{id:'b',name:'Linux服务器',online:true,project:'MindFS'},{id:'m',name:'MacBook Pro',online:true,project:'App',match:'default'},{id:'d',name:'Linux2',online:true,match:'ambiguous'},{id:'c',name:'Windows',online:false,project:'Win'}]) :
        String(url).includes('/api/agents')
        ? Response.json({ agents, shells: [] }) : String(url).includes('/api/') ? Response.json([]) : original(url, options);
      function App() {
        const [session, setSession] = useState(null);
        window.setSession = setSession;
        return <I18nProvider><main className={location.search ? 'idea-workbench' : ''} style={{padding:16, paddingTop:420}}>
          <ActionBar compactWorkbench={!!location.search} status="connected" currentRootId="root" currentSession={session}
            onSendMessage={async (...args) => {window.sent.push(args)}} />
          <DeviceRows rows={[{key:"one",name:"普通聊天"},{key:"two",name:"来自 Mac",source:"device_collaboration"}]
            .map(session=>({type:"session",session,depth:0}))} render={row=><span key={row.session.key}>{row.session.name}</span>}/>
        </main></I18nProvider>;
      }
      createRoot(document.getElementById('root')).render(<App />);
    ` }, bundle: true, write: false, outdir: '/tmp/device-collaboration', format: 'iife', jsx: 'automatic',
    loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' },
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.VITE_NATIVE_PLATFORM': '""' },
  });
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  for (const [name, width, touch, compact] of [['remote-touch', 375, true, false], ['remote-desktop', 1280, false, false], ['plugin', 420, false, true]]) {
    await t.test(name, async t => {
      const context = await browser.newContext({ viewport: { width, height: 850 }, hasTouch: touch });
      t.after(() => context.close());
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('http://selector.test/**', route => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname.startsWith('/assets/agents/')) return route.fulfill({ contentType: pathname.endsWith('.png') ? 'image/png' : 'image/svg+xml', body: readFileSync(new URL('../public' + pathname, import.meta.url)) });
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html data-theme="light"><body><div id="root"></div></body></html>' });
      });
      await page.goto('http://selector.test/' + (compact ? '?plugin' : ''));
      await page.addStyleTag({ content: ['index.css', 'ide.css'].map(name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8').replace(/^@(?:import|source)\s[^\n]*$/gm, '')).join('\n') });
      for (const file of bundle.outputFiles.filter(file => file.path.endsWith('.css'))) await page.addStyleTag({ content: file.text });
      await page.addScriptTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.js')).text });
      const click = locator => touch ? locator.tap() : locator.click();
      const trigger = page.locator('[data-onboarding="agent-selector"] > button');
      await expect(trigger).toHaveAttribute('title', /codex/);
      const editor = page.locator('[contenteditable="true"]');
      const picker = page.locator('.device-trigger');
      await click(picker);
      await expect(page.locator('.devices-row').filter({hasText:'Windows'})).toBeDisabled();
      await expect(page.locator('.devices-row').filter({hasText:'MacBook Pro'})).toContainText('App（默认）');
      await expect(page.locator('.devices-row').filter({hasText:'Linux2'})).toContainText('发送后选择项目');
      await click(page.locator('.devices-row').filter({hasText:'Linux服务器'}));
      assert.equal(await editor.textContent(), '@Linux服务器 ');
      await page.keyboard.insertText('查看日志');
      await click(page.locator('[data-onboarding="send-action"]'));
      await expect(editor).toHaveText('');
      assert.equal(await page.evaluate(() => window.sent[0][0]), '@Linux服务器 查看日志');
      // The phone composer dismisses the keyboard on the animation frame after sending.
      if (width < 640) await expect(editor).not.toBeFocused();
      await editor.focus();
      await page.keyboard.insertText('帮我问');
      await click(picker);
      await click(page.locator('.devices-row').filter({hasText:'Linux服务器'}));
      await expect(editor).toHaveText('帮我问 @Linux服务器');
      await click(page.locator('[data-onboarding="send-action"]'));
      await expect(editor).toHaveText('');
      assert.equal(await page.evaluate(() => window.sent.at(-1)[0]), '帮我问 @Linux服务器');
      if (width < 640) await expect(editor).not.toBeFocused();
      await editor.focus();
      await page.keyboard.insertText('@MacBook P');
      await expect(editor).toHaveText('@MacBook P');
      const candidate = page.locator('[role="option"]').filter({hasText:'MacBook Pro'});
      await expect(candidate).toBeVisible();
      if (touch) await candidate.tap();
      else await editor.press('Tab');
      await expect(editor).toHaveText('@MacBook Pro');
      await page.keyboard.insertText('ambiguous');
      await click(page.locator('[data-onboarding="send-action"]'));
      await expect(page.getByRole('alert')).toHaveText('重名');
      assert.equal(await editor.textContent(),'@MacBook Pro ambiguous');
      await click(picker);
      await click(page.locator('.device-settings'));
      await expect(page.locator('.devices-panel input')).toBeVisible();
      await click(page.locator('.devices-panel input'));
      await expect(page.locator('.devices-panel select')).toHaveValue('root');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await click(page.locator('.device-settings'));
      await expect(page.locator('.devices-panel')).toHaveCount(0);
      assert.deepEqual(await page.evaluate(() => [window.saved.enabled,window.saved.root,window.saved.agent]), [true,"root","codex"]);
      const card = page.getByText("来自 Mac");
      await expect(card).toHaveCount(1);
      await expect(card).toBeHidden();
      await click(page.locator(".device-group summary"));
      await expect(card).toBeVisible();
      assert.deepEqual(errors, []);
    });
  }
});
