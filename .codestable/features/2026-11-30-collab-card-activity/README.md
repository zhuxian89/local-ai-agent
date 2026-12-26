# 协作卡片「最近一步」状态行：计划与进度

## 当前状态（2026-11-30）

- 源码已完成，快速模式及双成员会议已在隔离后台和 Relay 网页通过验收。本机已安装含程序路径修复的测试包 `0.1.74-local.3`。[升级回执](../../../build/reports/standalone-0.1.74-local.3-live-upgrade/result.txt) [实现与验证](implementation.md)
- 设计稿已确认（作者 2026-11-30 说「舒服多了」）：[点击预览](../../../docs/design/collab-card-activity-v1/preview.html)。
- 第 3 至 7 节保留实施前的设计依据。实际接线、节流方式与远程验证范围见第 9 节。

## 1. 目标与原则

快速模式的阶段卡片、会议的成员发言卡片在**运行中**时，卡片内多显示一行固定高度的单行状态行：

```
[表情]  动词 + 一个短对象                      [已运行时长，仅快速模式]
```

例：`🔥 运行 npx tsc --noEmit`、`👨‍💻 读取 service.go`、灰色的 `👨‍💻 最近：读取 MeetingTurnCard.tsx`。

**这是象征性元素，让人觉得它在干活、显得专业靠谱，没人会一直盯着看。** 所以：

1. **轻量第一。** 只用已经在流动的数据；拿不到或很难拿的，直接放弃该项，不做兜底，不做大改。
2. **不改持久化。** 状态行内容只存内存，不写数据库或运行文件。不涉及表结构，无需数据库迁移。
3. **不新增订阅、不绑定会话、不新增 HTTP 接口。**
4. **不进入任何 Agent 的上下文。** 只是界面观察，不改提示词，不影响盲写隔离。

## 2. 范围

**做：**
- 读取、查看目录、搜索、修改、运行命令、联网查找、MCP、子任务，共 8 类工具调用的最近一步。
- 快速模式五个阶段卡片 + 会议成员发言卡片，两处共用一套后端与前端逻辑。
- 会议里多个成员并行发言，每张卡片各自独立显示。

**不做（作者已确认的取舍）：**

| 项 | 不做的原因 |
|---|---|
| 「思考中 / 生成中」 | 需要另加回调，只为象征性元素不值得 |
| 刷新页面后保持 | 需要持久化或随快照返回；刷新后该行先空着，下一次工具调用就会出现 |
| 等你回答 / 出错的状态行 | 卡片状态本身已表达；状态行只出现在运行中的卡片 |
| 多工具并行计数 | 设计稿里没有保留 |
| 完整路径、完整命令的悬停提示 | 避免完整命令经 `BroadcastAll` 发给所有客户端；悬停提示与可见文字一致 |
| 命令语义归类（如「跑测试」） | `activityReaction.ts` 明确写了不从命令文本推断成败；只做机械截取 |
| Antigravity 的特殊路径兜底 | 只取文件名，取不到就只显示动词 |
| 需求理解面板（`requirement.go`）的状态行 | 它不是卡片 |

## 3. 现状（实现前必读，均已读过代码）

| 事实 | 位置 |
|---|---|
| 阶段回合统一经 `RunStageTurn`，请求结构有 `OnToolCall func(agenttypes.ToolCall)`，每次工具调用与工具更新都会触发，首次触发时 `Status` 为 `running`，完成时再触发一次 | `runtime/server/internal/collab/service.go:43`、`runtime/server/internal/api/usecase/session.go:423` |
| **会议**已设置 `OnToolCall`（只用来做「读过他人草案」检查） | `collab/meeting_worker.go:421` |
| **快速模式没有设置** `OnToolCall` | `collab/stage_handoff.go:32` |
| 实时事件的下发已有先例：可选接口 `meetingChunkSink`，服务端用类型断言调用，`AppContext` 用 `BroadcastAll` 发出 | `collab/meeting_stream.go:9-30`、`api/appcontext_collab.go:233` |
| 测试用的假 runner 不实现该接口，类型断言失败即跳过，所以新增同类可选接口不会破坏现有测试 | `collab/service_test.go` 的 `fakeCollabRunner` |
| 前端接收 WebSocket 事件的入口 `handleMessage` 对未知事件类型没有白名单，会走通用 `emit`；快速模式已这样订阅 `collab.run.updated` | `web/src/services/session.ts:447`、`web/src/app/workbench/useCollabState.ts:53` |
| 工具类型枚举：`read、list、edit、delete、move、search、web_search、execute、think、fetch、task、ask_user、todo、switch_mode、other` | `agent/types/types.go:413-427` |
| 结构化的 `ActivityFactsV1`（含 `Operation`、`Actions`）在 Codex、Claude 上有，Antigravity 只有类型与标题 | `agent/types/activity.go:11` |
| 本机日志中 `read`/`edit` 的标题常是 `File ../../../Users/<name>/<项目>/…` 这类带多层 `../` 的路径；`execute` 的标题是完整命令，Codex 的标题形如 `/bin/zsh -lc '<命令>'` | 实测自 `.mindfs/sessions/collab-run-*.aux.jsonl` |
| 前端已有可复用的表情映射 `toolReaction(operation)` 与表情组件 `ActivityEmoji` | `web/src/services/activityReaction.ts`、`web/src/components/ActivityEmoji.tsx` |
| 卡片与头部 CSS | `web/src/components/collab/CollabShell.css`（快速模式 `.collab-card`、`.collab-tc-top`），`MeetingPane.css`（会议 `.meeting-message-head`） |
| 快速模式卡片渲染 | `web/src/components/collab/CollabShell.tsx` 约 2262–2300 行（`.collab-tc-top` 之后） |
| 会议卡片渲染 | `web/src/components/collab/MeetingTurnCard.tsx` |

## 4. 数据流

```
Agent 工具调用
  → usecase/session.go 更新循环调用 req.OnToolCall(tool)        （已有）
  → collab 的 activity 回调：summarize → 节流门 → 可选接口 CollabActivity(...)
  → api.AppContext.CollabActivity → BroadcastAll "collab.activity"   （参照 MeetingChunk）
  → 前端 useCollabState 订阅 → 按 key 存最近一条
  → CollabShell / MeetingTurnCard 在卡片运行中且有值时渲染一行
```

**与先前口头方案的差异：** 先前曾说「通过现有 `collab.run.updated` 推送」。读代码后改为**新增一个小事件 `collab.activity`**：`run.updated` 带整份 Run、且会写库，工具事件频繁，不适合；新事件体积只有几十字节，且完全沿用 `MeetingChunk` 的做法。

### 4.1 事件载荷

```json
{
  "root_id": "…", "run_id": "…",
  "scope": "step",            // "step"（快速模式阶段）或 "turn"（会议发言）
  "key": "response",          // scope=step 时是 step.Key；scope=turn 时是 MeetingTurn.ID
  "state": "running",         // "running" | "recent" | "clear"
  "op": "read",               // 取值与前端 ActivityOperation 一致：
                              //   execute read list search web_search fetch file_change mcp task other
  "object": "service.go"      // 已摘要并截断，可为空串
}
```

- `state`：工具 `Status` 为 `running` 时是 `running`；`complete`/`failed` 等结束态时是 `recent`；回合结束时服务端发一次 `clear`，前端删掉该条。
- 前端据 `state` 决定文案前缀：`recent` 显示灰色「最近：」。
- `ask_user`、`think`、`todo`、`switch_mode`、无法归类的 `other`：**不发事件**（保留上一条）。

## 5. 后端任务

全部在 `runtime/server/internal/` 下。

### 5.1 新文件 `collab/activity.go`

1. **可选接口**（风格同 `meetingChunkSink`）：
   ```go
   type activitySink interface {
       CollabActivity(rootID, runID, scope, key, state, op, object string)
   }
   ```
2. **`summarizeToolCall(tool agenttypes.ToolCall) (op, object string, ok bool)`**，纯函数，规则如下：

   | 判定 | 规则 |
   |---|---|
   | `op` | 优先用 `tool.Activity.Operation`（若非空且属于允许集合）；否则按 `Kind`：`read→read`，`list→list`，`search→search`，`web_search→web_search`，`fetch→fetch`，`edit/delete/move→file_change`，`execute→execute`，`task→task`；`other` 且 `Activity.Operation=="mcp"` 时为 `mcp`；其余 `ok=false` |
   | 文件类（`read/list/file_change`）的 `object` | 取第一个 `Locations[].Path`；没有则取 `Activity.Actions` 里第一个带路径的动作；再没有则取标题，去掉前缀 `File `。然后**只保留最后一段文件名**（同时按 `/` 与 `\` 分割）。结果为空则 `object=""` |
   | `search` 的 `object` | `Activity.Actions` 第一个的 `Query`；没有则用标题；截断到 26 个字符 |
   | `execute` 的 `object` | 取命令文本（标题）。依次：① 若形如 `<sh|bash|zsh> -c/-lc '…'`（可带 `/bin/` 前缀，单双引号均可），取引号内的内容；② 去掉开头的 `cd <目录> &&` 或 `cd <目录>;`（可重复）；③ 按 `&&`、`||`、`;`、`|` 切分，取第一段并去首尾空白；④ **按字符（rune）截断到 26 个，超出补 `…`**。 |
   | 敏感词保护 | `execute` 的第一段若（不区分大小写）含 `token`、`secret`、`password`、`passwd`、`authorization`、`api_key`、`apikey`、`bearer`、`key=` 之一，则 `object=""`（只显示「运行」） |
   | 其他类（`web_search/fetch/mcp/task`） | `object=""`，只显示动词 |

   所有截断必须按 rune，不得切断多字节字符。

3. **节流门 `activityGate`**（每个 `(root_id, run_id, scope, key)` 一个，存 `sync.Map`，回合结束时删除）：
   - 内容（`state+op+object`）与上次已发送的相同 → 不发。
   - 距上次发送不足 **1.5 秒** → 只记为 pending，并确保只有一个 `time.AfterFunc` 在到点时发出**最新的** pending（最后一条不能丢，否则长命令期间界面会一直停在上一步）。
   - `clear` 立即发送，并取消待发的 pending，删除门。
   - 门内部加互斥锁；发送在锁外进行，**回调本身不得阻塞 Agent 的更新循环**。
   - 为便于测试，间隔用字段注入（测试里用几十毫秒），不要写死全局常量。
4. **`func (s *Service) activityHook(run Run, scope, key string) (onToolCall func(agenttypes.ToolCall), done func())`**：
   - `onToolCall`：`summarizeToolCall` → `ok` 为假直接返回 → 交给节流门。
   - `done`：发 `clear`。调用方 `defer done()`。
   - `s.runner` 不实现 `activitySink` 时，两者都是空操作。

### 5.2 接线

1. **快速模式** `collab/stage_handoff.go:32` 的 `StageTurnRequest{…}` 增加 `OnToolCall`，并在调用前后加 `defer done()`；`scope="step"`，`key=step.Key`。
2. **会议** `collab/meeting_worker.go:421` 的 `OnToolCall` 保留原有 `audit.observe` 逻辑，**追加**调用活动回调；`scope="turn"`，`key=turn.ID`；回合结束 `done()`。注意原回调里的 `s.recordMeetingBlindRead` 行为不得改变。
3. `collab/requirement.go:126` **不接**。

### 5.3 `api/appcontext_collab.go`

增加 `func (s *AppContext) CollabActivity(...)`，用 `BroadcastAll` 发 `collab.activity`，载荷见 4.1，写法照 `MeetingChunk`（233 行）。

## 6. 前端任务

全部在 `runtime/web/src/` 下。

1. **类型** `services/collab.ts`：增加 `CollabActivityEvent`（字段同 4.1）。
2. **纯逻辑** 新文件 `components/collab/collabActivityDisplay.ts`（风格同 `meetingDisplay.ts`）：
   - `activityVerb(op)`：`read→读取`、`list→查看`、`search→搜索`、`file_change→修改`、`execute→运行`、`web_search/fetch→联网查找`、`mcp→调用外部工具`、`task→子任务`、其他→`处理`。（项目内卡片文案目前是写死的中文，如 `stepStatusLabel`，保持一致，不引入 i18n。）
   - `activityLabel(event)`：`recent` 时前缀「最近：」；有 `object` 时「动词 + 空格 + object」，否则只有动词。
   - 表情用 `toolReaction(op)` 的 `emoji`（`activityReaction.ts`），不另造一套。
3. **订阅** `app/workbench/useCollabState.ts`：仿 53 行的写法再订阅一次 `collab.activity`，只处理 `root_id === currentRootId` 的事件；用 `Map<string, CollabActivityEvent>` 存，key 为 `${run_id}:${scope}:${key}`；`clear` 删除。通过现有的 props 链传给 `CollabShell`（与 `latestRunEvent` 同路径）。该 Map 更新要触发重渲染，但不要让整个工作台随每条事件重渲染——只在值变化时更新。
4. **新组件** `components/collab/CollabActivityLine.tsx`：
   - 属性：`event`、`variant: "quick" | "meeting"`、`startedAt?`（仅 quick）。
   - 渲染：`ActivityEmoji` + 文本（单行省略）+（quick 且有 `startedAt`）已运行时长，格式 `m:ss`。时长用组件内自己的 1 秒计时器（参考 `MeetingTurnCard.tsx` 里的 `TurnElapsed`），**组件卸载时必须清除计时器**。
   - `title` 属性与可见文字相同。
5. **挂载点**：
   - 快速模式：`CollabShell.tsx` 阶段卡片里，`.collab-tc-top` 之后、失败提示之前；仅 `step.status === "running"` 且有该 step 的事件时渲染。
   - 会议：`MeetingTurnCard.tsx` 的 `.meeting-message-head` 之后；仅 `active`（`running` 或 `delivering`）且有该发言的事件时渲染，不传 `startedAt`（右侧胶囊已有计时）。
6. **样式**（加到 `CollabShell.css`，会议复用）：
   ```css
   .collab-activity { display:flex; align-items:center; height:22px; margin-bottom:4px; min-width:0; }
   .collab-activity[data-variant="quick"]   { gap:9px; }  /* 表情宽 20，与上方圆点同列 */
   .collab-activity[data-variant="meeting"] { gap:8px; }  /* 表情宽 18，与 Agent 图标同列 */
   /* 表情容器：quick 20px / meeting 18px，flex:none，居中 */
   /* 文本：flex:1; min-width:0; 单行省略；12.5px；颜色 var(--cb-text-sec)；对象部分 500 字重、var(--cb-text)，不用等宽字体 */
   /* 时长：flex:none; margin-left:8px; 12px; var(--cb-text-ter); tabular-nums */
   /* recent 状态：文本整体 var(--cb-text-ter) */
   ```
   具体像素与设计稿 `preview.html` 一致，以其为准。卡片本身高度不得因此行内容而变化。

## 7. 测试

### 7.1 Go（`runtime/server/internal/collab/activity_test.go`）

1. `summarizeToolCall` 表驱动，至少覆盖：
   - 带多层 `../` 与 `File ` 前缀的 Antigravity 读取标题 → 只剩文件名；Windows 反斜杠路径。
   - 有 `Locations` 的读取；有 `Activity.Actions` 的读取。
   - `/bin/zsh -lc 'ls -la a && git status -sb'` → `ls -la a`。
   - `cd runtime/web && npx tsc --noEmit && node --test x` → `npx tsc --noEmit`。
   - 命令超过 26 字符且含中文/多字节 → 不切坏字符，末尾 `…`。
   - 含 `Authorization`、`token`、`key=` 的命令 → `object=""`。
   - `ask_user`、`think`、`todo` → `ok=false`。
   - `Status` 为 `running` 与 `complete`/`failed` 的状态映射（可放在调用节流门的测试里）。
2. 节流门（间隔注入为小值）：相同内容不重发；窗口内连续多条只发最后一条；窗口外立即发；`clear` 立即发并取消待发；回合结束后不再有迟到事件。
3. 接线：假 runner 记录收到的 `StageTurnRequest`，断言快速模式 `OnToolCall` 非空；会议原有的盲写标记用例仍通过。
4. 命令：
   ```sh
   cd runtime && go test -race ./server/internal/collab -count=1
   ```
5. 不涉及表结构，但按 `AGENTS.md` 的发包前要求，打包前仍照常执行 kanban 迁移测试；本功能不需要新增迁移用例。

### 7.2 前端

1. `tests/collab-activity-display.test.mjs`：用 `activity-reactions.test.mjs` 同样的 esbuild 内联打包方式，测 `activityVerb`、`activityLabel`（有/无 `object`、`recent` 前缀）与表情映射。
2. 类型检查：`cd runtime/web && corepack pnpm typecheck`。
3. 回归：`tests/collab-meeting.test.mjs`、`tests/remote-entry-build.test.mjs` 及协作相关现有用例须仍通过。

### 7.3 真实界面验证（必须，不能只靠测试）

遵循 `AGENTS.md` 的「测试数据隔离」：用临时目录覆盖 `IDE_AGENT_DATA_DIR`、`IDE_AGENT_REMOTE_HOST_DIR`、`MINDFS_AGENTS_CONFIG`，起一个独立后台实例，**不得碰用户已装的服务和真实配置**。

1. 在独立实例里实际跑一次快速模式和一次会议（会议至少 2 位成员并行）。
2. 用无头浏览器分别截图，并**逐张查看**：浅色、深色、375px 手机宽度；快速模式运行中、会议并行发言。
3. 逐项核对：
   - 状态行文字左边与标题（快速模式）或成员名（会议）左边对齐，表情与圆点/Agent 图标同列。
   - 长文件名、长命令保持单行截断，卡片高度不变。
   - 并行成员各自独立更新，互不串。
   - 长命令执行期间，界面最终显示的是该命令，而不是上一步（验证节流不丢最后一条）。
   - 回合结束后状态行消失。
   - 点开其他卡片、切换阶段时，运行中卡片的状态行照常更新。
4. 经远程网页入口再看一次（`AGENTS.md` 要求本地与远程入口都验证）：确认 `collab.activity` 能到达远程页面。若远程链路对该事件有加密或过滤导致收不到，记录事实，**不要为此改 Relay**。

## 8. 验收标准

- 快速模式运行中的阶段卡片与会议并行发言的每张成员卡片，都能显示各自的最近一步，文案符合第 5.1 节规则。
- 行高固定 22px；卡片高度不随内容变化；浅色、深色、375px 均无错位。
- 不出现完整路径、完整命令；含敏感词的命令只显示「运行」。
- 无数据时不渲染该行，不报错、不占位。
- 没有新增数据库字段、HTTP 接口、会话绑定或订阅。
- 现有会议盲写标记行为不变；`go test -race` 与前端相关测试通过。
- 验证证据（命令输出、截图路径）写进 implementation 文档，源码完成、验证通过、安装包生成分别记录。

## 9. 实现与核实结果

- 每个阶段或会议发言回合持有自己的节流状态。工具回调只更新内存和唤醒发送协程，发送协程合并更新并在回合结束时按序清除。阻塞发送端的回归用例验证了后续工具回调仍能返回。
- `collab.activity` 复用工作台已有的 WebSocket 订阅。每个项目单独保存卡片活动，每张运行中的卡片订阅自己的快照。重新连接或刷新后从新事件开始显示。
- 工具类型从结构化 `Activity.Operation` 或 `Kind` 归一。ACP 有时只返回调用 ID 与完成状态，此时沿用该回合最近同一调用的摘要。命令在截断前检查整条文本中的敏感词。
- 本机隔离 Relay 的节点网页实收活动与清除事件。此节点使用 `e2ee_required=false`，验收覆盖这条远程路径。[浏览器记录](implementation.md#浏览器验收)

## 10. 实施顺序

1. 后端：`activity.go`（含单元测试）→ 接线 → `AppContext.CollabActivity`。每步跑 `go test -race ./server/internal/collab -count=1`。
2. 前端：类型 → 纯逻辑与测试 → 订阅 → 组件与样式 → 挂载点。
3. 独立实例真实验证与截图（7.3）。
4. 回写本文「当前状态」与进度，在 implementation 文档记录证据，并在 [agent-group README](../2026-11-25-agent-group/README.md) 加一行指向本目录。

**遇到下列情况立即停下并报告作者，不要硬做：**
- 要接上工具回调，必须改 `usecase/session.go` 的更新循环或 Agent 适配层。
- 发现 `BroadcastAll` 会拖慢 Agent 输出，且节流后仍可复现。
- 需要新增持久化字段、接口或订阅才能达成。

## 进度清单

- [x] 作者授权按本计划实施
- [x] 5.1 `activity.go` 与 Go 单元测试
- [x] 5.2 快速模式、会议接线
- [x] 5.3 `AppContext.CollabActivity`
- [x] 6 前端类型、纯逻辑、订阅、组件、样式、挂载
- [x] 7.2 前端测试与类型检查
- [x] 7.3 独立实例真实验证：浅色、深色、375px 截图已逐张查看
- [x] 7.3 远程入口验证
- [x] 回写 implementation 文档与交接入口
