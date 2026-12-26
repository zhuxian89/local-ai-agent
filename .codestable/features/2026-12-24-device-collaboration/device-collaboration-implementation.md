# 跨设备协作实施记录

## 2026-12-26 自动续写

发起端在已有会话队列中暂存回信，用户消息优先。空闲时合并同一会话的回信，读取当前已保存的模型、执行选项和计划模式。收到回信不会重写计划模式。普通会话不保留额外的发送任务副本。连续自动续写仍以 5 轮为限，由已保存的隐藏轮次计算。

隐藏提示保留时间线位置，刷新时保留隐藏标记。消息目录、手机摘要和搜索结果均排除内部提示。自动续写再次派发任务时，卡片引用该任务正文。见[回归记录](../2026-11-11-standalone-backend/standalone-backend-implementation.md#协作缺陷修复与模块整理2026-12-26)。

## 2026-12-25 异步协作

发起端把本轮序号、任务和请求 ID 一起写入协作库。内置 MCP 返回提交回执，后台跟进原请求。接收端使用自己项目下的会话，按来源设备、项目、会话区分，进度仅返回动作与必要的对象。普通问题可在原聊天作答，原生确认留在执行设备。

项目匹配和选择由接收端核实。Relay 仍按默认项目检查入口，转发当前协议的请求体。变更默认项目时，仅在转发前明确拒绝旧入口后刷新同一设备的入口。旧关联继续使用原项目。

状态栏按可用宽度在全称和短写间切换。状态信息来自工具参数和流事件，长文本省略。每列独立显示总耗时和最近进展，不计入后台查询。回信按完成时间插在合适的用户轮次之前，本机仍在回答时暂缓展示正文。点击设备定位消息。

### 本机复核

记录位于 `build/reports/device-status-20261225/`。所有测试使用隔离的数据目录和配置。

- `long-task3.txt` 使用临时测试延时。第 97 秒只派发一次，进度时间未被轮询刷新。101 秒后模拟远端提出问题，转答后自动收到回信。
- `real-relay-last.txt` 使用本机临时 Relay 与三个 WebSocket / yamux 节点，模型使用测试替身。验证并行联系两台设备，单停 Windows，Linux 回信，变更默认项目后继续同一会话，拒绝失效身份。
- `go-all-last.txt` 的 32 个含测试包通过。`race-vet-last.txt` 的设备、会话、API、用例四包定向竞态检查及静态检查通过。协作旧库重复打开保留历史数据，kanban 回归及旧库迁移竞态通过。
- `invalid-identity-recheck.txt` 记录设备解绑和浏览器登录过期两组竞态测试连续三轮通过。失效的本机绑定只更新当前请求，避免全量刷新重新触发查询。网页登录过期时允许已经登录的新窗口恢复查询。
- `layout-final.txt` 和 `wk-final.txt` 使用真实会话组件与模拟数据，验证 320、375、1120 像素宽度的双计时、选项目、提问和停止、单台深色、晚到的旧状态、草稿焦点和向上阅读。`web-build-final.txt` 记录类型检查与生产构建通过，网页 305 个文件。`web-all-final.txt` 记录前端全量 463 项通过，零跳过。

尚未发包。真实设备、线上 Relay 和真实模型端到端体验待验收。

## 0.1.88 基线记录

### P1 · 本机接入探测

在临时 HOME、数据目录和配置下跑本机 CLI，使用回环 HTTP MCP 和测试数据。Codex 0.177.3 单个 app-server 的三个线程中，两个通过 thread/start 的 config.mcp_servers 分别访问 A、B 地址，第三个看不到内置工具。三个线程均保留已有测试 MCP。无需实验接口或拆进程。

Claude Code 首次探测的模拟服务对缺少 params 的消息报错，修正测试服务后 mcp_status 返回 connected 并列出工具。agy acp 声明支持 HTTP，隔离环境 session/new 返回 Authentication required，未读取个人登录信息。

### P2/P3 · 首轮接线

Relay 复用已认证的设备连接，浏览器身份与节点凭证分开校验。首轮 cloud 测试中 TestSQLiteSchemaContainsRelayAndIdentityTables 仍期望旧表清单，其他包通过。补充 device_collaboration 预期和旧库验证。后台接入中。

### P4–P6 · 首次联调

更新表清单后 Relay store、app 测试和账号隔离、伪造头、退出后旧身份拒绝用例通过。前端类型检查通过。桌面和 IDEA 补全通过，375px 触屏确认时测试用 Tab 未替换，补测真实触屏操作。首轮三节点联调发现 Go rand.Text() 生成 26 字符，未达到 Relay 设置接口的最小长度，已调整生成长度。

### P6 · 三节点结果

本地临时 Relay 下注册同账号三台测试节点，使用真实 WebSocket / yamux 与后端会话、Codex CLI，模型由本机回环 HTTP 服务模拟。A→Linux 两轮、B→Linux 一轮、A→Windows 一轮，接收项目分别保存 4/2、2 条消息。旧聊天先发本地消息再首次点名，SDK 恢复线程后模型请求包含两个工具，历史保留用户原文，远端未注入工具。

初次真实 CLI 联调时 API TestMain 重置了临时 CODEX_HOME，测试子进程的配置路径为空，一条模拟请求误到外部中转返回 404。改为独立传入非空的临时 CODEX_HOME、HOME、PATH，已从回环服务确认后续模型请求。未代答原生工具确认的样例在 120 秒结束。另一次隔离测试通过原生表单提交测试确认，模型收到 function_call_output，包含远端完成结果。手机触屏点选已通过，窄插件 Tab 受发送后延时失焦影响，等待键盘收起后复测。

### 回归复核

代码围栏中的点名首次回归误匹配，已将多行正则中的行末改为输入末尾，邮箱、引用、行内代码和围栏用例通过。设备协作包和发送锁竞态测试通过。前端首轮全量 459 项通过，新增分组及保存断言在 375px 触屏、桌面和 420px 插件样式均通过。Go 全量首轮通过，第二轮已有协作复审测试 TestConfirmReReviewHandsTheConfirmedRequirementToTheReview 在清理临时目录时失败，待单独复测和全量复跑。

复审用例单独跑 10 次通过，但第二次全量复跑仍在清理第 02 轮目录时失败。该测试只等到原运行轮次变成 2 就返回，此时异步审核还会写文件。保留全部断言，补等对应 worker.done 后再释放临时目录。仅改此测试。

### 2026-12-24 本机验证结论

**已随[独立后台 0.1.88](https://github.com/zhuxian89/local-ai-agent/releases/tag/standalone-v0.1.88)发布。** 构建提交 `eb54ec0` 包含网页、会话、内置 HTTP MCP 和 Agent 适配。MindFS 的 `fccee66` 已合入远端 main，包含设备目录、身份核验和请求转发。Relay 由其他 Agent 部署，启用协作需要发起端、接收端都升级。详见[验包和发布记录](../2026-11-11-standalone-backend/standalone-backend-implementation.md#独立后台-0188)。

### 用户怎么用

1. 在接收端点输入框附件「+」左侧的服务器图标，打开「本机协作设置」。启用协作，选好项目、Agent 和模型，保存。单项目自动选中。
2. 在另一台机器的普通聊天点服务器图标或输入 `@`，选设备后接着打字。首次使用时，原生 Agent 可能要求确认工具调用。
3. 回到同一个会话直接追问。需要人工确认时，在对方项目的「设备协作」中处理，然后在原会话说“继续”。

### 真实协议与测试数据

| 场景 | 结果 |
|---|---|
| 同机三个隔离节点 | 通过临时 Relay、WebSocket 和 yamux 实测。两条并发来源指向同一个项目，保持 2 条独立会话。另一个目标只收到自己的消息。最终复跑启用 Go 竞态检查 |
| Codex 0.177.3 | 实际 CLI 连接本地模拟模型，旧会话重新加载后包含两个工具，完成原生确认并通过工具结果返回回答。68 秒任务在约 32、64 秒返回同一请求 ID，第三次调用取回终态，实际只执行一次 |
| Claude Code | 实际 CLI 加载本机 HTTP MCP。模拟模型调用 ask_device，第二次模型请求收到了测试回复 |
| OpenCode 2.5.1 | 临时安装包校验后执行 ACP initialize、session/new、session/load 和 session/prompt。模型服务限定在回环地址，通过 Code Mode 发现两个工具并执行 ask_device，拿到测试回复 |
| AGY | 隔离环境没有可用登录，止于初始化和声明 HTTP MCP 支持 |

### 可重复回归

- `runtime` 的 `go test ./server/... -count=1` 最终通过，32 个含测试的包。既有复审清理修正后定向 10 次通过。`go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1` 通过。
- `server/internal/device/device_test.go` 覆盖文本识别、请求去重、断线恢复、删除、待确认、预算、迟到启动及停止。`server/internal/api/usecase/device_turn_test.go` 覆盖忙时不排队和迟到的取消。两包定向竞态测试通过。
- Codex Go SDK 的线程配置、上下文窗口和权限定向测试通过。两仓新增服务与 API 的定向 `go vet` 通过。
- `mindfs/cloud` 的 `go test ./...` 全部 12 个包通过。旧库升级后能保存并再次读取协作项目。账号、同账号发现、离线、伪造身份、网页登录失效均有回归。
- `runtime/web` 类型检查、生产构建通过，产物 305 个文件。最终 `node --test --test-concurrency=4 tests/*.test.mjs` 通过 459 项，0 跳过。`device-collaboration.test.mjs` 覆盖 375px 触屏、1280px 桌面、420px 插件布局，检查末尾空格、补全、离线、冲突保留草稿、设置保存及分组。

三节点测试在同一台 Mac 上用临时测试入口执行，设备名代表不同测试节点。真实手机、IDEA 宿主、跨物理设备、线上 Relay 及独立网关升级尚未验收。具体剩余场景见[执行清单](device-collaboration-checklist.yaml)。

本机回执保存在 `build/reports/device-collaboration-2026-12-24/`。包含 [CLI 联调](../../../build/reports/device-collaboration-2026-12-24/integration.txt)、[后端](../../../build/reports/device-collaboration-2026-12-24/go.txt)、[Relay](../../../build/reports/device-collaboration-2026-12-24/cloud.txt)、[前端](../../../build/reports/device-collaboration-2026-12-24/web.txt)和[竞态测试](../../../build/reports/device-collaboration-2026-12-24/race.txt)。
