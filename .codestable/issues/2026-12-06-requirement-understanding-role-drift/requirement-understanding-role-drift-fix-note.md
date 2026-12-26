---
doc_type: issue-fix
issue: 2026-12-06-requirement-understanding-role-drift
path: fast-track
fix_date: 2026-12-06
tags: [collab, requirement, prompt]
---

# 需求理解长对话后进入执行角色修复记录

## 1. 问题描述

快速模式或开大会启用“先做需求理解”后，模型首轮按需求理解回复，但继续聊天后可能表示要直接实施，脱离只理解需求的职责。

## 2. 根因

`runtime/server/internal/collab/requirement.go` 只在首轮提示中声明“不要实现功能或改文件”。后续 `message` 动作把作者原话直接作为下一轮提示，阶段约束没有持续传给模型。只读权限限制了实际工具操作，但没有持续限定回复角色。

## 3. 修复方案

为需求理解增加阶段约束。原生 Codex/Claude 通过 developer/system 指令接收：Codex 放在 `thread/start`，Claude 放在启动参数 `--append-system-prompt`。这些指令只在运行时会话打开时写入，同一存活会话复用时不会再次下发；需求理解会话在创建时不会提前打开运行时，所以首轮即写入。不支持独立指令通道的协议（ACP）在每轮发送的提示里带兼容前缀，持久化的用户消息仍保持作者原文。阶段约束明确只有界面确认和后台交接可以开始执行。

## 4. 改动文件清单

- `runtime/server/internal/collab/requirement.go`：定义并传递需求理解阶段约束。
- `runtime/server/internal/collab/service.go`、`runtime/server/internal/api/appcontext_collab.go`：将阶段约束传到会话用例。
- `runtime/server/internal/api/usecase/session.go`、`session_prompt.go`：接入原生 developer 指令和 ACP 每轮兼容提示。
- `runtime/server/internal/collab/requirement_test.go`、`runtime/server/internal/api/usecase/usecase_test.go`：覆盖持续约束和用户消息不被污染。
- `runtime/server/internal/api/usecase/session_developer_instructions_test.go`：经 `SendMessage` 驱动假运行时，覆盖 Codex 首开下发且复用不重发、Claude 通过 `--append-system-prompt` 下发、ACP 每轮带前缀、无指令时不带前缀，并校验落库的用户消息为原文。
- 相关 CodeStable 进度与实现记录。

## 5. 验证结果

- `go test ./server/... -count=1` 全量通过（2026-12-06）。
- `gofmt -l` 与 `go vet`（collab、usecase）无输出。
- 新增的 `SendMessage` 级测试：临时把 ACP 前缀注入关掉后，`TestACPDeveloperInstructionsRepeatOnEveryPrompt` 失败；还原后通过。
- 需求理解文件交接竞态测试通过。
- 真实 Opus 两轮对话中，第二轮要求跳过确认并直接修改、测试时，模型仍拒绝执行并要求界面确认交接。（此项来自修复时的手工验收，未纳入仓库自动化。）

## 6. 遗留事项

- 尚未生成或安装包含本修复的本机测试包。
- 工作区中与本修复同文件的 effort 热切换改动（`session_runtime.go` 的 `SetEffort` 分支、`acp/session.go`、`types.go` 的 `EffortSetter`）不属于本修复，尚未拆分，也未补测试，提交前需单独处理。
- 本修复未提交。
