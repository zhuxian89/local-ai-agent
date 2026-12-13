import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { build } from "vite";
import { chromium, expect } from "@playwright/test";

test("需求理解：手机快速模式与会议使用双行输入框，需求文档可交接", async (t) => {
  const dist = process.env.IDEA_COLLAB_DIST || (await mkdtemp(path.join(tmpdir(), "req-web-")));
  if (!process.env.IDEA_COLLAB_DIST) {
    t.after(() => rm(dist, { recursive: true, force: true }));
    await build({
      root: fileURLToPath(new URL("../", import.meta.url)),
      logLevel: "silent",
      build: { outDir: dist },
    });
  }
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  t.after(() => browser.close());
  for (const [mode, phone] of [["quick", true], ["group", true], ["quick", false]]) {
    const meeting = mode === "group";
    const page = await browser.newPage({
      locale: "zh-CN",
      viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.routeWebSocket(/\/ws(?:\?|$)/, () => {});
    const root = "project";
    const name = meeting ? "开大会" : "快速模式";
    const doc = "# 需求文档\n保留会话位置";
    const confirmed = doc + "\n验收时从原消息继续。";
    const reqId = "req-example",
      childId = "run-example",
      key = "req-example-chat";
    let requirement, child, start, unrelated;
    const agents = ["codex", "claude", "gemini"].map((agent) => ({
      name: agent,
      installed: true,
      available: true,
      default_model_id: agent + "-1",
      models: [{ id: agent + "-1" }],
    }));
    Object.assign(agents[0].models[0], {
      supportEffort: true, efforts: ["high", "persistent"],
      defaultContext: 272000, maxContext: 872000, effectiveContextPercent: 95,
    });
    const discussionAgent = phone ? "gemini" : "codex";
    const submitted = [];
    const touch = () => new Date().toISOString();
    await page.route("https://req.test/**", async (route) => {
      const request = route.request(),
        url = new URL(request.url());
      const api = url.pathname;
      const json = (value) => route.fulfill({ json: value });
      if (api === "/api/dirs") return json([{ id: root, display_name: "测试项目", root_path: "/demo" }]);
      if (api === "/api/dir") return json({ entries: [] });
      if (api === "/api/relay/status") return json({ remote_host: false, e2ee_required: false });
      if (api === "/api/agents") return json({ agents, shells: [] });
      if (api === "/api/collab/templates") return json({ items: [], skills: [] });
      if (api === "/api/collab/runs" && request.method() === "POST") {
        start = request.postDataJSON();
        assert.equal(start.understand_requirement, true);
        assert.equal(start.mode || "quick", mode);
        const step = {
          key: "requirement",
          title: "需求理解",
          role: "primary",
          read_only: true,
          agent: start.requirement_model.agent,
          model: start.requirement_model.model,
          session_key: key,
          status: "waiting_user",
          requirement: { revision: 1, version: 0, document_revision: 0 },
        };
        requirement = {
          run: {
            id: reqId,
            root_id: root,
            mode: "requirement",
            title: "保留会话位置",
            readonly_check_state: "modified",
            readonly_check_note: "审核期间检测到工作区文件变更：docs/README.md",
            task_prompt: start.task_prompt,
            current_step: "requirement",
            status: "waiting_user",
            snapshot: { mode, members: start.members },
            steps: [step],
            created_at: touch(),
            updated_at: touch(),
          },
          review_items: [],
        };
        return json(requirement);
      }
      if (api === "/api/collab/runs")
        return json({ items: [child?.run, requirement?.run, unrelated].filter(Boolean), waiting_count: 0 });
      if (api === "/api/collab/runs/" + reqId) return json(requirement);
      if (api === "/api/collab/runs/" + childId) return json(child);
      if (api === "/api/collab/runs/" + reqId + "/requirement") {
        const body = request.postDataJSON(),
          state = requirement.run.steps[0].requirement;
        assert.equal(body.revision, state.revision);
        requirement.run.updated_at = touch();
        if (body.action === "message" || body.action === "generate") {
          submitted.push([body.action, body.model, body.effort, body.context_limit]);
          state.context_limit = body.context_limit;
        }
        if (body.action === "message") {
          assert.match(body.text, /从原消息/);
          assert.equal(body.agent, discussionAgent);
          state.revision++;
        } else if (body.action === "generate") {
          state.document_revision = state.revision;
          state.version++;
          requirement.requirement_document = doc;
        } else if (body.action === "handoff") {
          assert.equal(body.target_mode, mode);
          assert.equal(body.base_document, doc);
          assert.equal(body.document, confirmed);
          requirement.requirement_document = body.document;
          state.handed_run_id = childId;
          state.handed_mode = mode;
          requirement.run.status = "completed";
          child = {
            run: {
              ...requirement.run,
              id: childId,
              snapshot: { ...requirement.run.snapshot, requirement_run_id: meeting ? reqId : undefined },
              mode,
              title: "交接后的运行",
              steps: [],
              status: "running",
              current_step: meeting ? "proposal" : "impl",
            },
            review_items: [],
          };
          if (meeting) child.meeting = { rounds: [{ number: 1, turns: [], items: [] }] };
          return json(child);
        } else assert.fail("意外操作 " + body.action);
        return json(requirement);
      }
      if (api.startsWith("/api/sessions/"))
        return json({
          key,
          root_id: root,
          type: "chat",
          name: "需求理解",
          source: "collab_review",
          agent: start.requirement_model.agent,
          model: start.requirement_model.model,
          activity_history_version: 1,
          reply_metadata_version: 1,
          exchanges: [{ seq: 1, role: "agent", content: "要保留哪个位置？", timestamp: touch() }],
        });
      if (api.startsWith("/api/")) return json({ items: [], tasks: [], agents: [], shells: [] });
      const file = api === "/" ? "index.html" : api.slice(1);
      const body = await readFile(path.join(dist, file));
      const contentType = {
        ".js": "text/javascript",
        ".css": "text/css",
        ".html": "text/html",
        ".svg": "image/svg+xml",
      }[path.extname(file)];
      return route.fulfill({
        contentType,
        body:
          file === "index.html"
            ? body
                .toString()
                .replace("</head>", '<meta name="local-ai-agent-mode" content="standalone"></head>')
            : body,
      });
    });
    await page.goto("https://req.test/" + (phone ? "?device=phone" : ""));
    // Wait for discovery before opening the setup that selects its initial members.
    const agentSelector = page.locator('[data-onboarding="agent-selector"] > button:visible').first();
    await agentSelector.click();
    await expect(page.locator('[data-agent-row="claude"] > button').first()).toBeEnabled();
    await page.keyboard.press("Escape");
    await page
      .locator(
        phone ? ".remote-phone-chat-header .collab-entry-btn" : ".remote-topbar .collab-entry-btn:visible",
      )
      .first()
      .click();
    if (meeting) await page.getByRole("button", { name: "开大会", exact: true }).click();
    const check = page.getByRole("checkbox", { name: "先做需求理解" });
    await expect(check).toBeChecked({ checked: meeting });
    const picker = page.getByRole("group", { name: "需求理解模型" });
    if (!meeting) await expect(picker).toHaveCount(0);
    await check.check();
    await expect(picker).toContainText(meeting ? "codex-1" : "claude-1");
    await picker.getByRole("button").click();
    await page.locator(`[data-agent-row="${discussionAgent}"] button`).first().click();
    if (phone) {
      await page.getByRole("button", { name: "gemini-1", exact: true }).click();
    } else {
      await page.getByRole("button", { name: /^思考强度/ }).click();
      await page.getByRole("button", { name: "persistent", exact: true }).click();
    }
    await expect(picker).toContainText(discussionAgent + "-1");
    if (meeting) {
      await page.locator(".meeting-picker-person").nth(1).click();
      await expect(picker).toContainText("gemini-1");
    }
    await page.locator(".collab-setup-wrap textarea").fill("保留会话位置");
    await page.getByRole("button", { name: "开始需求理解" }).click();
    await expect(page.locator(".requirement-pane")).toBeVisible();
    assert.equal(start.requirement_model.agent, discussionAgent);
    assert.equal(start.requirement_model.model, discussionAgent + "-1");
    if (!phone) assert.equal(start.requirement_model.effort, "persistent");
    assert.deepEqual(start.members.map(({agent}) => agent), ["codex", "claude"]);
    assert.ok(start.members.every(member => !member.model));
    if (meeting) assert.equal(start.final_author_slot_id, start.members[1].slot_id);
    const pane = page.getByRole("region", { name: "需求理解" });
    await expect(pane.getByText("要保留哪个位置？")).toBeVisible();
    await expect(pane.locator('[data-onboarding="attachment-action"]')).toBeVisible();
    if (phone) {
      await expect(pane.locator('[data-mindfs-command-input-width="1"]')).toHaveCSS("flex-direction", "column");
      await expect(pane.locator('[data-onboarding="input-controls"]')).toHaveCSS("position", "static");
      await expect(pane.locator(".remote-phone-composer .remote-phone-activity")).toHaveCount(1);
    }
    await expect(pane.getByText(/检测到工作区文件变更/)).toHaveCount(0);
    await expect(pane.getByText("此时还不会开始执行")).toBeVisible();
    if (!phone) {
      await pane.locator('[data-onboarding="agent-selector"] > button').click();
      await page.getByRole("button", { name: /^思考强度/ }).click();
      await page.getByRole("button", { name: "persistent", exact: true }).click();
      await page.getByRole("button", { name: /^上下文/ }).click();
      await page.getByRole("button", { name: "长上下文 · 828K" }).click();
      await page.keyboard.press("Escape");
    }
    await pane.getByRole("button", { name: "整理需求文档", exact: true }).click();
    const document = pane.getByRole("textbox", { name: "需求确认文档正文" });
    await expect(document).toHaveValue(doc);
    await expect(pane.getByText("点击后开始执行，之后需求不再修改")).toBeVisible();
    await pane.getByRole("button", { name: "继续聊" }).click();
    const editor = pane.locator('[contenteditable="true"]');
    await editor.fill("从原消息继续");
    await pane.locator('[data-onboarding="input-controls"] button').last().click();
    await expect(pane.getByText("有新对话，文档还没更新", { exact: true })).toBeVisible();
    await pane.getByRole("button", { name: "需求确认文档", exact: true }).click();
    await expect(pane.getByRole("button", { name: "确认并开始" + name })).toBeDisabled();
    await pane.getByRole("button", { name: "重新整理" }).click();
    await expect(pane.getByText("需求确认文档 · 第 2 版")).toBeVisible();
    if (!phone) {
      assert.deepEqual(submitted, ["generate", "message", "generate"].map(action =>
        [action, "codex-1", "persistent", 872000]));
    }
    await document.fill(confirmed);
    await pane.getByRole("button", { name: "确认并开始" + name }).click();
    await expect(page.locator(".collab-pane-title").first()).toContainText("交接后的运行");
    const row = page.locator(".collab-run-group[data-current] .collab-run-item");
    const menu = page.locator(".collab-pane-head").getByRole("button", { name: "运行列表" });
    if (phone) await menu.click();
    await expect(row).toHaveCount(1);
    await expect(row).toHaveClass(/active/);
    await expect(row).toHaveAttribute("data-kind", mode);
    await expect(row.locator(".collab-run-title")).toHaveText("保留会话位置");
    await row.click();
    await page.getByRole("button", { name: "查看需求理解", exact: true }).click();
    await expect(document).toHaveValue(confirmed);
    await expect(document).toHaveAttribute("readonly", "");
    await pane.getByRole("button", { name: "对话", exact: true }).click();
    await expect(pane.getByText("要保留哪个位置？")).toBeVisible();
    if (phone) await menu.click();
    await expect(row).toHaveClass(/active/);
    if (phone) await page.getByRole("button", { name: "收起运行列表", exact: true }).click();
    await pane.getByRole("button", { name: "查看运行" }).click();
    await expect(page.locator(".collab-pane-title").first()).toContainText("交接后的运行");
    unrelated = { ...child.run, id: "same-title-independent", snapshot: { ...child.run.snapshot, requirement_run_id: undefined }, title: requirement.run.title, status: "completed" };
    await page.reload();
    await page.locator(phone ? ".remote-phone-chat-header .collab-entry-btn" : ".remote-topbar .collab-entry-btn:visible").first().click();
    if (phone && !(await row.first().isVisible())) await menu.click();
    await expect(row).toHaveCount(2);
    await expect(row.locator(".collab-run-title")).toHaveText([requirement.run.title, requirement.run.title]);
    assert.deepEqual(errors, []);
    await page.close();
  }
});
