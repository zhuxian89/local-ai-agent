# 协作卡片最近工具活动

2026-11-30 完成源码与隔离实例验收。本机已安装含程序路径修复的测试包 `0.1.74-local.3`。[升级回执](../../../build/reports/standalone-0.1.74-local.3-live-upgrade/result.txt)

快速模式的阶段卡片和会议的成员发言卡片在收到工具活动后显示一行表情和摘要。运行中显示「读取 README.md」或「运行 git status」，工具结束后变为灰色「最近：…」，回合结束后移除。快速模式右侧显示阶段耗时，会议沿用成员名旁的计时。

工具摘要复用现有工具回调。文件只取文件名，命令去除 shell 包装和开头的工作目录切换，取首段，摘要最多保留 26 个字符并以省略号标记截断。命中敏感词的命令只显示「运行」。状态仅在内存中，每回合合并重复事件，1.5 秒窗口内保留最后一次更新。会议各发言独立处理，沿用已有的草案读取检查。

## 命令行中的程序路径

旧版在取首段后直接截断 26 个字符，测试复现了截图里的 `/Applications/UTM.app/Cont…`。现在先把首个程序路径缩短为可执行文件名，再保留参数并截断。以 `utmctl list` 为例，卡片显示「运行 utmctl list」。快速模式与会议共用此摘要。新增回归覆盖 macOS 应用内的可执行程序、带空格和引号的路径、Windows 路径、相对路径。[Go 回归](../../../build/reports/collab-card-activity/command-path.log)

## 自动化验证

| 验证 | 结果 |
|---|---|
| Go 协作与 API 包 | `go test -race -count=1 ./server/internal/collab ./server/internal/api` 通过。覆盖工具摘要、敏感词、仅含 ID 的完成事件、合并、结束清除、慢发送端和阶段回调。[输出](../../../build/reports/collab-card-activity/go-accept.log) |
| 前端 | `node --test tests/collab-*.test.mjs tests/remote-entry-build.test.mjs` 共 12 项通过。[输出](../../../build/reports/collab-card-activity/web-final.log) |
| 类型与构建 | TypeScript 类型检查与 Vite 生产构建通过。[类型检查](../../../build/reports/collab-card-activity/typecheck.log) · [构建](../../../build/reports/collab-card-activity/vite.log) |

Go 竞态验证曾发现一个原有重试用例在假审核员写完工作区前就开始清理临时目录。该用例现在等到审核按预期结束，再检查实现阶段的交付文件。

## 浏览器验收

在临时项目、数据目录和 Agent 配置下运行独立后台，Chrome 分别使用本地入口和隔离 Relay 的节点入口。代理端为两个受控 ACP 进程，在临时 Git 仓库读取文件并执行命令。运行记录、WebSocket 事件、Relay 转发和页面渲染均经过实际服务。测试未调用线上模型账号。远程节点配置为 `e2ee_required=false`。

- 快速运行走到 `completed`，双成员会议在提案回合后进入 `waiting_user`。四个浏览器页面均收到对应运行的活动与清除事件。[运行状态](../../../build/reports/collab-card-activity/refresh.log) · [事件与布局](../../../build/reports/collab-card-activity/layout.json)
- 两名成员分别执行长命令和读取长文件名。选中第一张卡片后，第二张仍能更新为「读取 README.md」并切换为灰色「最近」，卡片高度不变，第一张仍显示原命令。
- 另起快速任务，从 Relay 网页刷新并重新打开运行。旧活动行消失，下一次读取 README.md 后重新出现，回合结束后消失。[刷新验证](../../../build/reports/collab-card-activity/refresh.log)
- 已逐张查看以下 8 张截图。活动行均高 22 px，活动文字与标题或成员名的左边距差为 0 px；长命令和文件名单行截断，375 px 下页面无横向溢出。[布局测量](../../../build/reports/collab-card-activity/visual-final.log)

| 入口 / 视口 | 快速模式 | 双成员会议 |
|---|---|---|
| 本地 · 1440 px · 浅色 | [截图](../../../build/reports/collab-card-activity/quick-local-light-1440.png) | [截图](../../../build/reports/collab-card-activity/group-local-light-1440.png) |
| Relay · 1440 px · 深色 | [截图](../../../build/reports/collab-card-activity/quick-remote-dark-1440.png) | [截图](../../../build/reports/collab-card-activity/group-remote-dark-1440.png) |
| Relay · 375 px · 浅色 | [截图](../../../build/reports/collab-card-activity/quick-remote-light-375.png) | [截图](../../../build/reports/collab-card-activity/group-remote-light-375.png) |
| Relay · 375 px · 深色 | [截图](../../../build/reports/collab-card-activity/quick-remote-dark-375.png) | [截图](../../../build/reports/collab-card-activity/group-remote-dark-375.png) |

## 审查后修正（2026-11-30）

- 回合结束时等待「清除」事件发出最多 300 毫秒，之后不再等待，避免卡死的客户端拖住阶段结束。清除仍在后台完成。
- 搜索类摘要（含无查询词时退回使用的工具标题）也经过敏感词过滤，命中则只显示「搜索」。
- 会议计时解析失败时不再残留孤立的「 · 」，分隔符随计时一起渲染。
- 新增 Go 用例：敏感搜索不显示、清除卡住时结束不被拖住。

这三处修改之后重新验证的范围：`go test -race ./server/internal/collab ./server/internal/api` 通过；`TestCardActivity*`、`TestSummarizeToolCall` 连续 5 次通过；TypeScript 类型检查无报错；`collab-activity-display`、`collab-meeting` 两项前端测试通过。**上面「浏览器验收」的截图和布局测量是修正前的，未重跑**；本次修改不涉及样式，但会议计时的渲染结构有变化，未重新截图。加密远程节点（`e2ee_required=true`）仍未验证，作者确认日常未开启加密。未打包、未安装。
