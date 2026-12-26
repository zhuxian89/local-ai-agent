## 独立后台 0.1.89-standalone.5

- 从 [GitHub 预发布页](https://github.com/zhuxian89/local-ai-agent/releases/tag/standalone-v0.1.89-standalone.5) 匿名回读六平台 24 个附件，与本地最终产物逐字节一致。发布标签指向 1bd64a7，默认版本仍为 0.1.88，Latest 保留插件 v0.1.27。本机用户服务未升级。

- 最终打包提交 1bd64a7，合入六个协作界面文件。第一次工作树构建缺少 Go 版本元数据，静态检查拦截后弃用。从同一提交的干净克隆重新构建，vcs.modified=false。重新运行 kanban 全包和旧库迁移竞态均通过，六平台各含 305 个网页文件，24 附件静态检查及 GitHub 草稿摘要全部一致。增量回归初轮 14/15，原开大会测试依赖 Skill 按钮与模板同行和旧输入框占位文案，改为核对新布局和可访问名称后，在最终包的网页上重跑通过。最终包未重跑全量套件。Mac ARM64 隔离安装、启动、读数、工具保存重开、Git 和反馈草稿通过。Windows 5.1 草稿包验证 51894089820、公开下载验证 51894281373 均通过。Linux systemd 与 Windows 自更新未在这轮快速包重跑。

- 首次修订后的 51891706608 已通过源码门禁和六平台打包，因追加协作界面改动在发布前取消。旧包作废。另一会话的 6 个文件仍在工作树，纳入同一预览版。临时 Relay 三个测试节点两次刷新状态无模型调用，拒绝失效登录。

- 在首次运行 51891432357 的源码验证阶段发现，两个系统的自更新测试将预发布版本拼成 0.1.89-standalone.5-standalone.1。该格式无法通过 selfupdate.Compare。已取消首次运行，未生成草稿。调整为同一数字基线的 0.1.89-local.1，保留正式版本校验逻辑。

- 复核发现临时网关首次重启后仍复用旧 Core。只停止隔离目录的网关和 Core，再启动测试配置。模拟 ACP 进程通过真实 HTTP 分析接口生成 80% 内存阈值并保存，刷新后重开正常。浏览器提交到草稿，未经用户操作不发送。Go 32 包、四包全量竞态、467 项网页测试和 WebKit 定向 8 项通过。日志在 build/reports/personal-tools-standalone5。服务、临时项目与真实安装隔离，无真实模型或物理多机验收。

- 本地全量 Go 测试 32 包通过，四个相关包全量竞态通过。前端类型检查及生产构建通过（305 文件）。首轮浏览器夹具覆盖三种宽度。独立进程真实页面已读到版本、负载、临时 Git 文件，保存和重载、反馈草稿正常。第二次使用 ACP 测试替身，选择 fixture 超时，尚未验证 AI 修改。

- 2026-12-26 在 b9773ca 上保留设备消息修复 773787e。经现有 Relay 协作鉴权读取各设备的运行版本、上次自更新目标和系统采样，未调用远端模型。偏好保存到现有 preferences.json。隔离运行 kanban 全包、TestTaskStoreSnapshotMigration 竞态、device / api / preferences 定向竞态通过。

## Relay 故障时的普通消息（2026-12-26）

- 新增 TestDeviceMentionsDuringRelayOutage。修复前，临时 Relay 返回 503、502 或断开时，普通注解和包名在发送预检及会话启动两处都返回错误。测试只使用临时目录、模拟凭据和本地 HTTP 服务。

- 设备列表请求返回 5xx 或网络错误时只以同一 Relay 和来源节点最近成功的设备名识别点名。已知设备报原错，旧名单不能发起请求。尚无名单时，开头的 @名称 加任务保留草稿。503、502、断连、恢复和旧 Relay 的设备定向测试通过。

- 接口检查确认普通注解和包名在模拟 503 时返回 200，已点名请求返回 409。补测后台重启后正文中间的点名，首次检查漏掉上次已关联的 Linux。改用现有 links 中当前节点关联的设备名补充识别，重跑通过，无表结构变化。

- 后端 32 个含测试的包全部通过，device、api、api/usecase 三包竞态测试和相关 go vet 通过。设备协作网页回归 4 项通过。临时接口测试使用模拟 Relay，核对预检及会话启动。将预检响应回放到手机、桌面和 IDEA 输入框，解释 @Override 和解释 @scope/package 均按原文发出，@Linux 和正文内的 @MacBook Pro 保留草稿并提示故障。Relay 恢复后 Linux 成功关联，离线的 Windows 仍被拦截。

## 协作缺陷修复与模块整理（2026-12-26）

- 以 84f7390 及当前未提交工作区为起点。临时会话重现撤回 B 后仍选 B、计划模式从开变关和 HTTP 快照缺少 hidden。浏览器中消息目录和二次回信引用显示内部提示。临时 SQLite 只读时 PauseRun 成功返回 running 但广播 waiting_user。模拟已占用后台目录时 smoke-runtime 争用 backend.lock。

- 修复后先验证。自动续写仅在会话队列中暂存回信，轮到续写才取已保存配置。撤回、冻结、合并、连续 5 轮上限、快照、只读库暂停失败和模板重试均有回归。api、api/usecase、device 定向和 collab 全包通过 -race。TypeScript 与生产构建通过，305 个资源。38 项浏览器及组件测试通过。占用模拟宿主目录的 backend.lock 后，smoke-runtime --http-only 已使用独立目录并通过。

- 服务拆分为创建、裁决、执行及进度管理。cmpdecl 对比修复后 373 个 Go 声明和非导入源码行，差异均为 0。collab、device、api 和 api/usecase 的 -race、服务端 vet、看板及旧库迁移 -race 通过。前端 201 条顶层语句没有循环依赖，调整副作用顺序的语句对没有共享可变引用。初次生成 hook 后 TS18047 共 5 处，原因是 isRequirement 离开了 selectedRun 作用域。

- isRequirement 留在读取 selectedRun 的组件内。初次整理参数时漏读 onExit、projects 和 onSelectProject，补齐后类型检查通过。webcmp 在格式化前核对了导入、类型、模板弹窗回调和布局重置处理，4 处 JSX 提取保留原行为。Vite 输出 305 项资源，CSS 与拆分前生产构建逐字节一致。后端 32 个测试包通过。首次网页全量中 activity-reactions 和 approval-activity 等测试未配置 esbuild 输出路径，导致 deviceActivity.css 无法随组件打包。

- 4 个活动测试为 esbuild 显式指定内存输出名并按扩展名读取 JS，原有断言保留，27 项通过。第一次网页全量的 workspace-sidebars-browser.test.mjs 在重新打开文件树菜单时超时，原样单独复跑通过，未调整超时时间。两种后台入口均已在 macOS、Windows、Linux 的 arm64 与 amd64 下交叉编译。

- 完整冒烟首次停在旧权限名称 Standard，更新后在另一脚本遇到同类 Full access 标签。按 nativePermissions.ts 的实际选项改为 default、full-access 和 bypassPermissions，保留发送参数与选中状态断言。隔离目录重跑完整冒烟 12 项通过。另补会话搜索忽略隐藏提示的回归，命中内容同时出现在内部提示与回答时定位到可见回答。

### 最终复核

- 本轮协作源码、回归测试和脚本已提交至本地 main（`a0f5dd6`）。
- 后端通过 `node scripts/test-runtime.mjs`（32 个含测试的包）、`go vet ./server/...`、api、api/usecase、session、collab、device 五包竞态测试，以及看板全包和 `TestTaskStoreSnapshotMigration` 竞态验证。两种入口在六个目标下共编译 12 个程序。
- 前端通过类型检查和生产构建，拆分前后 CSS 文件一致。完整重跑 463 项通过、0 跳过。额外用 WebKit 验证回信卡片、自动收起和隐藏提示，共 4 项通过。协作目录 39 个 TS/TSX 文件之间没有发现本地静态运行时导入环。
- 自带冒烟在占用模拟宿主锁的临时环境运行，使用临时编译的内置后台和生产 Web 构建。浏览器及模拟 Agent 消息共 12 项通过。插件与独立后台发版脚本的 19 项测试通过。验证摘要保存在 `build/reports/collab-maintenance-20261226/`。
- 本轮未执行真实设备与线上模型联调，未生成或发布新安装包。

## 独立后台 0.1.89-standalone.1 预发布

2026-12-25，已在 GitHub 预发布 0.1.89-standalone.1，支持 Windows、macOS 和 Linux 的 x64 与 ARM64。按用户要求跳过本次发版验证，正式默认版本仍为 0.1.88。 [GitHub 预发布](https://github.com/zhuxian89/local-ai-agent/releases/tag/standalone-v0.1.89-standalone.1)。标签指向基础提交 84f7390，构建时叠加 0.1.89-local.1 记录的 28 个 runtime 文件，复用该版生产网页资源，使用 --skip-web 并行构建六个平台。未提交工作区改动。看板与协作旧库迁移此前在同一源码快照通过，本轮未重跑，Windows 包未经 PowerShell 5.1 实机验证。打包日志、发布说明及上传回执在 build/reports/standalone-0.1.89-standalone.1-preview/。

## 独立后台 0.1.89-local.1 预览包

2026-12-25，从 84f7390 导出源码，叠加 runtime 下 17 个变更文件及 11 个新增文件，逐个核对 1144 个文件。构建在项目外的临时目录完成，未创建发布提交。见 build/reports/standalone-0.1.89-local.1-preview 下的 runtime-changes.txt 和 snapshot.sha256。临时配置下看板全量、看板与协作旧库迁移 race、selfupdate 通过，见 migration.log。第一次在根目录用 --dir 调到 pnpm 10，无法读取双文档锁文件。进入 runtime/web 后用仓库指定的 pnpm 12.4.1 和冻结锁文件安装通过，类型检查与生产构建通过。

四个自解压包的架构、SHA-256、内嵌归档、安装脚本和每包 305 个网页文件通过静态验证。使用无 Git 元数据的本地源码快照，跳过正式发布的 vcs.modified 检查，详见 static.log 和 build-info.log。通用包按系统与 CPU 选取原装脚本，校验 SHA-256 后执行。macOS arm64 和 Rosetta x64 隔离首装通过。升级验证第一次在测试脚本的 http 局部变量命名处中止，已注销隔离服务并修正脚本，见 upgrade-mac.log。

upgrade-mac-2.log 记录 Apple 芯片 Mac 运行公开 0.1.88 后用通用脚本无参数升级。通过原地址读取新版本和 305 个网页资源，安装目录和数据目录各保留测试文件。单平台脚本同包再装通过，故意移走 NOTICE.md 后安装失败，旧程序和文件完好，服务恢复。verify-selector.log 记录四种平台模拟选择、参数透传、字节比对、损坏包和未知 CPU 拒绝。web-smoke.log 记录版本、协作和更新相关 24 项测试通过。

最终通用包见 build/standalone/0.1.89-local.1/agent-preview-0.1.89-local.1.sh。已去除会触发 Linux 解压告警的 macOS 扩展属性，文件内容、权限不变。Apple 芯片 Mac、Rosetta x64 和两个 Debian systemd 隔离环境完成从公开 0.1.88 覆盖升级、同包重装及缺文件恢复。记录位于 build/reports/standalone-0.1.89-local.1-preview 下的 repack.log、static-final.log、upgrade-macos-*-final.log、linux-*-install-final.log 和 delivered.log。Windows 未制包。

## 跨设备异步协作

2026-12-25，turn.go 的 32 秒等待加两次续等会让用户手动继续。Relay 已转发完整 payload，保留外层默认项目校验，在接收后台按来源关联选择实际目录。

设备派发和取信分开。新建 device_activity 存储来源轮次与回答，原绑定和请求 ID 沿用。go build ./server/internal/api 及设备、API、会话三个包初次定向 race 通过，回执见 build/reports/device-status-20261225/first.txt。

前端首轮类型检查、设备选择与单机计时 7 项测试通过。记录在 build/reports/device-status-20261225/ts.txt 和 web-first.txt。

device 包竞态测试通过，含临时 Git 仓库匹配、跨项目绑定、旧版协作库两次打开、MCP 到接收端、转答问题和独立停止。Relay 转发与模型执行使用测试替身。见 build/reports/device-status-20261225/async.txt。

临时 Go overlay 令接收端等待 101 秒。97 秒时只有一次派发、状态运行中、最近更新锚点未动，回答提问后约 103 秒完成。Chrome 上聊天组件在 320、375、1120 宽度通过延迟回信、草稿保持、独立停止与转答。首轮测试页面的外壳高度覆盖了截图位置，需校正夹具后再看。见 build/reports/device-status-20261225/long-task.txt 和 web-layout.txt。

首次 Go server 全量通过。每次查回执改为定位绑定项目，已收回信在本机按会话读取。修复后 4 个相关包定向竞态通过。补充重连后提醒刷新、统一提问顺序。类型检查及生产构建通过。记录 go-all-first.txt、review-race.txt、web-build.txt。

12 月 25 日首次用本地 Relay、三个节点和模拟模型联调。Linux 节点预览返回离线与默认项目，测试在提交前失败。正在检查身份绑定、转发和测试环境。

联调夹具缺少节点启动前必需的 /health，补齐后真实 Relay 与 3 个本地连接器建立 WebSocket 和 yamux，模拟模型。Linux 大小写同名、Windows 默认回落、并发派发、单停 Windows、Linux 回信、变更入口后追问沿用原项目和会话、校验账号及失效身份均通过。前端全量通过 463 项，零跳过。见 real-relay2.txt、web-all.txt 和 web-layout2.txt。

long-task2.txt 再次通过 102.62 秒长任务。新增 25 组后续问答，向上翻阅后收到远端回信，320 像素的可见行位置断言失败，375 和 1120 通过，见 reading.txt。

reading2.txt 定位到测试在初始自动滚到底之前开始向上滚，基线行在视口外。等待末条进入视口，再断言中间行可见。reading3.txt 和 reading-wk.txt 三个宽度均通过，回信前后位置变化小于 1 像素。

增加项目不唯一时的用户选择。新请求未得到选择前不运行模型，选定后按原 ID 重新核对，拒绝越界及过期选项。校验 Chrome 上的选择、默认项目提示与长会话，设备包竞态通过。见 devices4.txt、reading4.txt。

失效浏览器收到 403 后释放查询，新窗口通过账号校验后可继续获取同一请求。device 竞态连续两轮通过。Chrome 与 WebKit 在 320、375、1120 宽度通过三列、单设备深色、定位、回答、切换会话、草稿和阅读位置测试。记录 devices5.txt、layout-final.txt、wk-final.txt。

复核补充父目录同名的候选标识和旧窗口选择冲突检查，取消流程改为确认后再通知聊天。go-all-final.txt 记录 32 个含测试的包通过。race-vet-final.txt 记录 4 包定向竞态、kanban 及旧库迁移竞态通过，定向 go vet 成功。web-build-final.txt 记录类型检查与构建成功。real-relay3.txt 再次确认本机临时 Relay 上两个目标并行、独立停止、登录过期拒绝和默认项目变更后追问复用，模型使用测试替身。

最终复测 long-task3.txt 用 101 秒执行延时，第 97 秒仍运行，派发一次且最近进度时间不变，转答后自动收回信。web-all-final.txt 记录 463 项全通过，零跳过。生产构建 305 个文件。同步跨设备协作需求、设计、验收清单与实施记录，两个清单 YAML 均可解析。尚未用实际三台设备和真实模型在生产环境联调，未发包。

新增 TestDeviceExpiredNodeDoesNotRestartWatch 在原实现上失败，见 invalid-identity.txt。本机身份读取缓存不用重新校验浏览器，一旦收到全量刷新就会按失效的原绑定再次发起查询。

本机设备绑定失效时只通知该请求状态并停止查询，网页登录过期时仍通知已登录的新窗口恢复取信。invalid-identity-recheck.txt 中两组回归连续三轮通过。最终修复后重跑后端 32 包、四包定向竞态、静态检查、kanban 全量与迁移竞态、本地 Relay 三节点，均通过。记录 go-all-last.txt、race-vet-last.txt、real-relay-last.txt。

## 独立后台 0.1.88

2026-12-24，基线 bc103ae，Relay c2ea18b。审查期间发现未绑定或旧 Relay 影响普通带 @ 的文本、点选设备时已有文字无分隔、等待远端取消可能错过原轮次等问题。修订后重新运行回归和发布门禁。

修复旧 Relay 与未绑定环境影响普通 @ 文本、已有文字后点名缺分隔符、停止时等待网络导致误停、接收端手动追问队列未继续、转发未发送与回执丢失混淆。新增点选测试首次直接清空编辑器后无法匹配候选，改为实际发送再输入，触屏、桌面和插件布局验证通过。Go 后端 32 包、设备与 usecase 定向 race、kanban 全量及旧库迁移 race 通过。Relay 12 包与 app、store 定向竞态通过，本地提交 `fccee66` 交给部署方。独立后台候选 `eb54ec0`，已启动[六平台完整正式发布](https://github.com/zhuxian89/local-ai-agent/actions/runs/51606012072)，未跳过全量测试。0.1.87 的发布元数据已在 build/reports/standalone-0.1.88-review 保存。

运行 51606012072 的 gates、package 均通过。云端数据库迁移、Go 全量、15 项发布脚本、前端类型检查和 459 项前端测试通过，前端零跳过。从 eb54ec0 干净检出构建并校验六平台产物，尚未转正。

GitHub 作业 159512489556 在等待 macOS ARM64 机器 15 分钟后被取消，未运行安装步骤。原流程仍生成 24 个草稿附件，跳过公开发布和 Windows 公开下载后尝试转正，提前将默认值切到 0.1.88（dae5c02），随后因主分支缺少发布说明报错。已提交 075b9e3 恢复入口并确认 raw 返回 0.1.87。工作流已调整为逐个检查所选平台、公开发布与 Windows 结果，先核验公开标签并转正，再切换默认版本。521 组条件检查、shell 语法和 15 项发布脚本测试通过。后续从该运行下载原始构建产物完成手工验证。

原始 Actions 产物的 SHA-256 为 `d633eee3bfd715b0d75cbcc987311fc12776d89d1c8d2d782f9e85113d0c2bda`。本机首次复验误用了工作区旧 dist，且下载的 Actions ZIP 解压未保留执行位。恢复 4 个自解压脚本的执行位，在 eb54ec0 干净检出按锁文件安装依赖并生成网页对照，六平台各 305 个网页资源与成品一致，24 项静态验包全部通过。Mac ARM64 使用原始包执行 verify-package-install.mjs，在隔离 HOME 中安装、失败重试、程序比对及重复安装保护通过。24 件名称、大小、SHA-256 与草稿逐一相同。main 快进到 9e084ac，相比构建提交仅改变发布工作流，已公开预发布并核实标签指向 eb54ec0，插件 Latest 为 v0.1.27。

[公开附件与 Linux 安装验证](https://github.com/zhuxian89/local-ai-agent/actions/runs/51612331046)使用原始 Actions 产物，匿名重新下载的 24 件与其逐字节一致。Linux 隔离安装指定 0.1.88 后版本与程序内容通过比对。[Windows 公开下载](https://github.com/zhuxian89/local-ai-agent/actions/runs/51612252998)使用 PowerShell 5.1.26100.34029，通过脚本编码及公开归档 SHA-256 验证。确认公开标签、发布说明和插件 Latest 后转正，提交 `84f7390` 只更新默认版本。

[默认安装验证](https://github.com/zhuxian89/local-ai-agent/actions/runs/51612560340)首次请求版本文件连续 8 次返回 0.1.88，随后获取 install.sh 时 GitHub 返回 HTTP 429，未开始安装。保留 0.1.87，重跑默认安装并在本机临时 HOME 核验。

[0.1.88 正式版](https://github.com/zhuxian89/local-ai-agent/releases/tag/standalone-v0.1.88)已发布。默认安装验证第二次运行 51612560340 连续 8 次读取 0.1.88，Linux x64 在临时 HOME 安装成功，版本和程序与原始归档一致。本机 Mac ARM64 也通过无版本参数的在线安装和程序逐字节比对。0.1.87 发布信息已归档，旧 Release 已下架，Git 标签保留。远端复核仅有 0.1.88 一个独立版，24 个附件与原始构建一致。插件 Latest 仍为 v0.1.27，两条发布临时分支已清理。证据存于 `build/reports/standalone-0.1.88-review/`。

## 跨设备协作

[分步记录](../2026-12-24-device-collaboration/device-collaboration-implementation.md) · 本机三节点、32 个后端包、12 个 Relay 包、459 项前端及旧库迁移验证通过。已随 0.1.88 发布。Relay 提交 fccee66 已在 MindFS 的 origin/main，部署由其他 Agent 负责。

## 独立后台 0.1.87

2026-12-14，fcec921 包含手机负载卡片、Markdown、PDF、Mermaid、流光和配色修复。[六平台正式发布](https://github.com/zhuxian89/local-ai-agent/actions/runs/49178504887) 已启动，启用完整测试。

11 项作业全部通过。数据库旧库迁移与竞态、Go 全量和前端 455 项通过，零跳过。本地另跑 WebKit 兼容模拟通过。六平台 24 个附件公开回读、Windows PowerShell 5.1、Linux systemd、macOS 隔离安装和默认在线安装通过。默认版本提交 bc103ae，0.1.86 已归档下架。记录见 build/reports/standalone-0.1.87/。iOS 16 真机待确认。

## 手机项目页电脑负载

2026-12-14，RemotePhoneShell 在独立后台手机项目页挂载 SystemMonitor，离开时卸载。前端类型检查、构建、remote-phone 和 system-monitor 共 22 项测试通过。使用模拟数据在 WebKit、Chromium 的 390×844、320×568、844×390 视口检查展开、收起及切回聊天。截图见 build/reports/phone-monitor/。

## iOS 16 文件预览和界面兼容

2026-12-14，在 WebKit 中分别禁用 Promise.withResolvers、可构造样式表、URL.canParse，复现 PDF、普通图表及带链接图表失败。移除 @property 后环绕渐变为 none，禁用 color-mix 后行内代码背景透明。

PDF.js 切换到 legacy 主模块和经 Vite 编译的 Worker。Mermaid 使用独立文档的样式表，链接沿用 URL 解析和原协议过滤。前端构建、类型检查通过。首次构建的 305 个资源中，WebKit 禁用上述接口后，单页 PDF、流程图、带链接流程图、时序图、类图、甘特图和 C4 图均能渲染。

旧 WebKit 用离散关键帧转动流光，不支持 color-mix 时使用主题色和半透明色。远程界面与文档类型 10 项回归通过。

首次组件测试中 Chrome 的新建按钮背景透明，WebKit 在拦截请求的测试页面上未出现 PDF 画布，需定位并重测。

测试改用与真实项目相同的 /n/节点/p/项目/ 路径，启用了远程应用主题。Chrome 全部通过，WebKit 仍无 PDF 画布。

测试曾对同名的 Worker URL 包装模块再次删除主页面已补齐的 Promise.withResolvers，导致 WebKit 按模块加载顺序出现失败。限定只在 Worker 内删除后，Chrome 和 WebKit 均通过模拟 16.0、16.3 和现代浏览器三组测试。

最终验证在 build/ios16-preview.iemv9x/ 进行。按锁文件离线安装、类型检查、构建通过，产出 305 个资源。10 个测试文件共 43 项通过，包含手机界面、远程入口、侧栏、消息队列和 Markdown。另跑 IOS16_WEBKIT=1 node --test tests/ios16-preview.test.mjs 通过，检查 PDF 黑白像素、带链接流程图、C4、明暗主题、四个流光效果及环绕和双向的角度变化。URL.canParse 缺失时 6 个链接用例通过，包含无效网址和禁止的协议。用迭代方式扫描 187 个脚本、4944 个正则字面量，未见类静态块或后行断言字面量。未生成安装包或替换运行中的后台，待 iOS 16 真机验收。

## iOS 16.0～16.3 的 Markdown 显示

2026-12-14，本机已安装后台的 web/assets/index-BUnp3yHg.js 与当前构建均包含 mdast-util-gfm-autolink-literal 2.0.1 的邮箱后行断言。Markdown 转换时无条件创建正则。修复前，在 Chrome 中模拟旧 WebKit 拒绝构造后行断言，markdown-document-view.test.mjs 手机用例报 Invalid regular expression: invalid group specifier name。

通过 pnpm 补丁将邮箱前的字符捕获并原样放回，保留路径排除和匹配起点限制。修复后测试如下。

- 在 runtime/web 运行 corepack pnpm install --frozen-lockfile、corepack pnpm build 和 corepack pnpm typecheck 均通过。dist 共 305 个文件，主脚本 index-0wJL_1Hp.js 不含后行断言。
- Markdown、IDEA 链接和时间线 7 项通过，使用 dist 的 remote-entry-build.test.mjs 4 项通过。独立目录按锁文件离线安装后，Playwright WebKit 也通过文档与聊天用例。手机尺寸分支模拟禁用后行断言，覆盖浅色、深色、邮箱、中文标点、网址和表格。
- 单独调用转换函数验证行首、表情、连续邮箱、路径、普通文本和 3 万字符长串，7 个样例均通过。
- 未生成安装包或替换运行中的后台。待更新提供网页的后台后，用 iOS 16.0～16.3 真机打开历史会话、接收回复并预览 Markdown 文件。

## 独立后台 0.1.86

2026-12-13，接力源码 c08ed1f 与本机测试版补丁一致。[正式发布流程](https://github.com/zhuxian89/local-ai-agent/actions/runs/49083706204) 使用全部平台和完整测试。

首次迁移测试通过，全量 Go 的 TestConfirmReReviewHandsTheConfirmedRequirementToTheReview 清理临时 .mindfs/runs 时报目录非空。保留 fail.log，原提交重跑失败任务。

同一提交重跑成功。旧库迁移与竞态、Go 全量、前端 453 项全部通过。六平台 24 个附件匿名回读、Windows PowerShell 5.1、Linux systemd、macOS 隔离安装和默认在线安装通过。默认版本提交 c080200，0.1.85 已归档下架。证据在 build/reports/standalone-0.1.86/。

## 会话接力简化

2026-12-13，安装前版本为 0.1.85-local.1，计划用 0.1.85-local.2 验证新会话草稿和复制。

初测前端类型检查、看板全量和旧库迁移竞态通过。浏览器断言读取 textContent 时未包含分行，改用可见文字核对。路径失败、复制拒绝和过期请求用例通过。

已改成来源项目内的新会话草稿，沿用按项目和会话隔离的草稿队列。审查补上 Esc 阻止冒泡，防止取消当前任务，并重置跨项目目录显示。web-review.log 共 31 项通过（含接力 4 项），type.log、go.log 通过。

macOS arm64 使用临时检出和 pnpm 锁文件构建前端，Go 来自干净 d954aff。首次静态检查使用了主工作区旧 dist，网页文件名不一致。

按本次 UI 构建目录运行 verify-release-assets，6 个附件、305 个网页文件通过，verify-package-install 四步通过。已保留本机原包并核对可执行文件。

Chromium 最终包验证已切换到项目 b，新草稿与复制文字一致。测试把启动时 s-a/sync 也算成发送，需单独检查发送请求。

最终包在 Chromium 和 WebKit 390×844 手机布局中均从项目 a 切到来源项目 b，返回对话页，URL 已清除旧会话，编辑器文字和复制文字一致。接口与剪贴板为模拟，只有源会话同步请求，无消息发送。真机剪贴板待验。原包及运行回执位于 build/reports/standalone-0.1.85-local.2-live-upgrade/。

本机原目录升级通过。核心和网页均为 0.1.85-local.2，13 个原有项目可读，305 个 HTTP 资源和可执行文件匹配，Relay 连接状态 True。[运行回执](../../../build/reports/standalone-0.1.85-local.2-live-upgrade/verified.json)

## 独立后台 0.1.85

2026-12-13，基于 4197760 提交 e619d33，包含模型选项、会话设置传递、SDK、测试与发布说明。干净检出隔离运行看板全量、TestTaskStoreSnapshotMigration 竞态和 SDK 全量测试均通过。已保存 0.1.84 旧版元数据，核对远端分支后启动[全量正式发布](https://github.com/zhuxian89/local-ai-agent/actions/runs/49053700843)。发布说明列出中转拒绝 disabled 时可切回 high，保留长上下文。

发布提交在 macOS 干净检出中通过 6 包定向竞态检查，按 pnpm 锁文件安装后通过前端类型检查和 16 项相关用例。云端的旧库迁移、发布脚本检查和 Go 全量测试通过。

发布流程 gates 通过。前端类型检查、451 项前端测试和 15 项发布脚本测试全部通过，跳过 0 项。

六个平台均从干净检出构建，每包 305 个网页文件。24 个附件通过静态门禁，macOS Apple Silicon 和 Linux x64 最终包隔离安装通过。

Linux x64 systemd、Windows x64 PowerShell 5.1 最终包及计划任务自更新验证通过。

发布分支已快进合入 main，标签 standalone-v0.1.85 指向 e619d33。云端匿名下载 24 个公开附件并逐字节比对通过。Linux 指定版本安装和 Windows PowerShell 5.1 公开下载通过。[正式版](https://github.com/zhuxian89/local-ai-agent/releases/tag/standalone-v0.1.85) 已转正，插件 Latest 为 v0.1.27。

正式发布流程 11 项作业全部通过。云端默认安装验证通过，本机固定入口连续 8 次读到 0.1.85，临时 HOME 未指定版本安装 macOS arm64，程序报告 0.1.85，构建信息为 e619d33、vcs.modified=false，305 个网页文件。使用安装包网页和模拟接口复跑需求理解浏览器用例通过。本机原服务保留 0.1.85-local.1。旧版 0.1.84 的元数据已归档，Release 已下架，Git 标签保留。远端临时分支已删除，本地与远端 main 同为 d954aff。[工作流结果](../../../build/reports/standalone-0.1.85-release/status.json)

## 按模型显示 persistent 和长上下文

2026-12-12，网页和插件共用的会话输入栏在「思考强度」下方增加「上下文」。模型自己声明的思考档位决定是否显示 `persistent`，Agent 汇总档位不继承这一项。Codex 的 `model/list` 没有窗口数据，后台在隔离环境使用同一 CLI 的 `debug models --bundled` 按模型 ID 补齐窗口大小。仅上限高于默认值时提供选择。菜单容量按内置目录的有效比例计算，使用量沿用线程实际回报。

选择在下一次发送时生效。长上下文通过线程配置 `model_context_window` 设置，默认档省略该参数。切换窗口时重新载入原线程。会话记录用 JSONL 的 `context_limit` 保存选择，旧记录缺省为 0。排队、重连、继续失败会话和分叉沿用该选择，空增量保留缓存。分叉时窗口与思考强度写入同一个 config。切换到不支持的模型会移除对应选项，后台校验模型声明和上限。

### 本机试用 0.1.85-local.1

2026-12-12，隔离配置复跑类型检查、前端 50 项、SDK codex 包、Go 12 个包及 6 个包的定向竞态测试，全部通过。打包前另跑看板全量和 TestTaskStoreSnapshotMigration 竞态测试通过。真实 CLI 接本地模拟服务，两会话六轮切换通过。升级前本机 0.1.84 有 13 个项目，Relay 已连接。

从工作区构建 0.1.85-local.1，macOS arm64 归档 SHA-256 为 `8d88bbf85cb490f6ed313cdfba0cd358ebaa904752eb712f355faa5e05faab97`。本地试用跳过发布提交信息检查，其余 6 个文件静态校验通过，包含 305 个网页文件。临时 HOME 安装验证四项通过。

临时后台读到 15 个 Codex 模型。Chrome 首次按模型名精确匹配按钮超时，实际无障碍名称还包含模型描述。

按模型名称开头定位按钮后，Chrome 在临时后台确认 Astra 可从默认 258K 切到 828K 并启用 persistent。切到 GPT-6.2-Sol 后思考强度回到 high，支持 475K 或 828K。GPT-5.5 隐藏窗口选项，后两者均无 persistent。临时目录新装、同包升级和故意缺少 web、licenses 后的自动恢复均在原地址逐字节核验 305 个网页资源，临时服务已注销。[隔离记录](../../../build/reports/standalone-0.1.85-local.1-live-upgrade/isolated.log)

本机网页和核心版本均为 0.1.84，13 个项目可读，Relay 已连接。原安装目录已备份至升级记录的 previous，随包文件与 0.1.84 一致。独立 launchd 作业负责原目录升级、失败恢复和写入[本机回执](../../../build/reports/standalone-0.1.85-local.1-live-upgrade/result.txt)。

20:10 本机原目录升级完成，网页和核心均为 0.1.85-local.1，原地址 127.0.0.1:7441 保持可用。原有 13 个项目可读，Relay 已重连，程序和 305 个网页资源与测试包一致。Codex 返回 34 个模型，Chrome 在本机页面复验 Astra、Sol 和 GPT-5.5 的菜单切换通过。临时升级作业退出码为 0，已卸载。[运行验证](../../../build/reports/standalone-0.1.85-local.1-live-upgrade/verified.json) · [菜单验证](../../../build/reports/standalone-0.1.85-local.1-live-upgrade/live-menu.json)

20:28 用户在原线程发送长上下文测试消息。后台运行中的会话返回 gpt-6.3-astra、high、context_limit 872000 和 modelContextWindow 828400。CLI 原线程的 token_count 在更新前为 258400，本轮连续报告 828400。未开启 persistent。[本轮窗口](../../../build/reports/standalone-0.1.85-local.1-live-upgrade/active-window.json)

20:30:14 和 20:30:54，原线程两次使用 gpt-6.3-astra、persistent、828400，均收到 invalid_request_error，提示 `level "disabled" not supported, valid levels: low, medium, high, xhigh, max`。20:31 切回 high 后同线程继续。当前通道的 Persistent 验收失败。

绕过项目和 SDK，独立配置下直接调用 codex-cli 0.177.3 app-server，向本机模拟 Responses 发送六轮请求。persistent 在回合元数据中保留，发给接口的 reasoning.effort 为 disabled。按报错列出的档位校验时，默认和长窗口均失败，high、max、ultra 分别发送 high、max、xhigh 并通过。模拟接口放行 disabled 后长窗口请求完成。先前模拟服务没有校验档位，未覆盖该限制。[现场及复现记录](../../../build/reports/standalone-0.1.85-local.1-live-upgrade/persistent-check.json)

### 审核修复

2026-12-12，修复 5 项设置传递问题。

- 自动命名和手动改名只广播会话键、标题、更新时间。重连、同步和列表读取运行中会话时，模型、模式、思考强度、Fast 和上下文统一取本轮设置。
- 协作和定时任务选择 persistent 时保存具体模型，普通原生默认仍留空。后台对模型为空的已保存任务，按当前默认模型解析并校验指定能力。
- 需求理解的继续对话、整理文档和确认再审传递上下文选择。会话可切回默认窗口。分叉复制每条消息的原模型和设置，保留成员、模型显示名和窗口用量。

修复后前端类型检查、50 项测试、SDK 14 项、Go 12 个有测试的包通过。定向竞态检查覆盖 6 个包，包括 TestTaskStoreSnapshotMigration。浏览器检查了定时任务保存请求、需求理解的默认模型和连续三次提交。额外的改名事件检查在 Node 直接加载时缺少 document，改用 Chromium 验证，当前会话、缓存和抽屉均保留原模型、persistent 与长窗口。Go 测试覆盖跨模型重连、需求窗口保存与重置、连续两次分叉的历史复制。

在独立 HOME、CODEX_HOME 和 Agent 配置中，用真实 CLI 连接本地模拟 Responses 服务复跑两个会话共六轮。两次 persistent 都在发送入口留空模型，实际请求均为 gpt-6.3-astra，窗口依次为 828400、258400。切回 high 后元数据为 high，原线程 ID 不变，另一会话保持 258400。未打包、安装或发布。

### 首次隔离验证

- Codex CLI 0.177.3 的内置目录中，仅 gpt-6.3-astra 声明 persistent。该模型默认 272000，上限 872000，有效比例 95%。在隔离 HOME、CODEX_HOME 和 Agent 配置下连接本地模拟 Responses 服务，分别请求默认、872000 和 1050000，CLI 返回的可用量依次为 258400、828400、828400。选择 persistent 时，请求元数据为 persistent，输入含持续工作指令，reasoning.effort 为 disabled。
- 通过项目的模型探测、Service.SendMessage、会话池和真实 CLI 交替发送六轮。会话 A 依次使用默认 high、长 high、长 persistent、默认 persistent、默认 high，线程 ID 保持不变，窗口依次为 258400、828400、828400、258400、258400。A 开启长上下文时，会话 B 仍为 258400。未向真实中转发送长任务。
- 前端类型检查和 46 项测试通过。Chrome 验证 375 px 触屏、1280 px 桌面和 420 px 插件布局，包括连续选择、默认模型、切换到默认 475K 的模型、切换到无扩展能力的模型、恢复及重置。SDK 参数等 14 项测试通过。
- Go 回归中一次 Claude 模拟进程在 `TestClaudeDeveloperInstructionsUseAppendSystemPrompt` 等待 SDK 初始化响应，105 秒后中止并采集栈。该项单独复跑通过。最终 `go test -timeout 90s ./server/internal/{agent/...,api/...,preferences/...,session,kanban} -count=1` 的 10 个有测试的包全部通过。模型能力、排队重连、会话记录、旧库迁移 TestTaskStoreSnapshotMigration 定向竞态测试通过。

本轮未打包、安装或发布。

## Relay 设备列表重启网关

2026-12-12，独立网关在受托管时上报进程随机标识，Relay 核验同源、节点所有权和当前进程后，在外层 WebSocket 发送 4101 关闭帧。网关收到匹配指令后退出，由服务管理器重新拉起。设备列表等新标识上线再提示成功。

临时安装运行 TestMacLoginServiceInstallation，过期指令只重连，正确指令使网关 PID 从 15249 变为 15266，核心 PID 保持 15252。首次 Relay 测试读取第一帧即断言关闭，遇到普通数据帧失败。调整为在读期限内等待关闭帧。Relay 的 app、internal/connector、internal/gateway 测试通过；重启、节点及注册表相关测试通过 -race，覆盖未登录、跨站、非所有者、离线、旧客户端和过期标识。独立后台 CLI、relay、backend 和 app 相关回归通过，最终 macOS 重启测试网关 PID 17610 → 17627，核心 PID 17613。

临时 Relay 使用本地测试账号与节点，连接隔离安装的 launchd 服务。Chrome 390 × 840 下打开设备菜单、取消一次后确认重启，POST 返回 202，界面先显示正在重启，待新实例上线后显示成功。最终网关 PID 17820 → 17849，核心 PID 17823。macOS arm64、Linux amd64 和 Windows amd64 构建通过。Windows 依赖计划任务的 1 分钟重启间隔，Linux 依赖 systemd，均待真机验证。仅注册了新版托管任务的网关显示入口。Relay 合入远端节点导航改动后，app、connector、gateway 测试再次通过，推送 c2ea18b。独立后台隔离分支 25a09b0 通过 kanban 全量测试、TestTaskStoreSnapshotMigration 竞态测试和 TestMacLoginServiceInstallation。首次流程 48936619417 在打包前取消。加入模型排序后，592d04e 与工作区 runtime/server 逐文件一致，重新通过 kanban 全量、旧库迁移竞态和 agent、codex、preferences 模型相关测试。Relay 镜像构建 48936651815 成功。流程 48937159573 在 remote-access.test.mjs:131 失败，点击暂停后读取的 host_enabled 仍为 true。改为等待 host-enable 响应后核对状态和请求序列。b87f0a8 本地远程面板 14 项通过，kanban 全量和迁移竞态再次通过。48938053507 首轮远程面板通过，collab-requirement.test.mjs:171 等待 Claude 选项 5 秒超时。该用例本地复验通过。原提交 b87f0a8 在 [CI 第二次运行](https://github.com/zhuxian89/local-ai-agent/actions/runs/48938053507) 通过全部 11 项作业，含完整测试、六平台打包、Linux systemd、macOS、Windows PowerShell 5.1 安装、公开下载逐字节校验及默认安装。正式版 0.1.84 公开 24 个附件，main 4197760 和公开默认入口均指向 0.1.84。0.1.83 已归档下架，标签保留。插件 Latest 为 v0.1.27。

## 模型目录原生优先

2026-12-12，Codex 以内置目录为首，再追加会话、中转和绑定 Provider 中尚未出现的 ID。其他 Agent 保留会话原序。隔离环境下的中转、无中转、内置读取失败和 Provider 追加测试通过。本机 Codex 0.177.3 实测返回 15 项，首项 GPT-6.3-Astra，含 7 档思考深度。

首次回归中 `TestStartupDiscoversModelsWithoutManualRestart` 把测试程序自身当作 Codex 启动，递归执行导致超时。改用模拟内置目录后，启动和配置新增两条路径均验证内置项在前、会话项在后。该测试与中转合并测试通过 `-race`，隔离环境下 `go test -count=1 ./server/internal/agent/... ./server/internal/preferences/... ./server/internal/api/...` 的 8 个有测试的包全部通过。未打包或更新本机服务。

本机 0.1.84-local.1 采用工作区 Go 改动及 0.1.83 配套网页。看板全量、旧库迁移竞态、macOS arm64 静态验证（跳过发布提交检查）、隔离安装四项均通过。升级前 0.1.83 的 13 个项目可读，Relay 已连接，6.3 在 30 项中排末位。已核对并保留旧版回滚文件。[升级记录](../../../build/reports/standalone-0.1.84-local.1-live-upgrade/)

11:53:50 本机升级成功。复核网页和数据服务版本均为 0.1.84-local.1，原有 13 个项目可读，Relay 已连接，305 个 HTTP 资源一致。`/api/agents` 返回 34 项，首项 GPT-6.3-Astra 有 7 档思考深度。临时 launchd 作业重复启动时被旧版本预检拦截，未重复安装；已移除作业并重新验证。[运行回执](../../../build/reports/standalone-0.1.84-local.1-live-upgrade/verified.json)

## 独立后台 0.1.83

2026-12-10，从线上 0.1.82 的默认版本提交 `2137952` 建立干净候选，纳入 AGY 和通用原生压缩实现、相关测试与本版发布说明。源码验证见下节。

发布候选 `2710278` 在本机隔离配置下通过看板全套、旧库迁移竞态，以及 ACP、Claude、Codex、会话存储和 API 用例的竞态测试。六平台正式发布已开启全量测试。0.1.82 旧 Release 的元数据与 24 个附件清单已归档。[发布流水线](https://github.com/zhuxian89/local-ai-agent/actions/runs/48500041497) · [旧版快照](../../../build/reports/standalone-0.1.83-release/standalone-v0.1.82-before-withdraw.json)

云端源码门禁已通过，覆盖旧库迁移及竞态、15 项发布脚本测试、全量 Go 测试、网页类型检查和 449 项网页测试（全部通过，无跳过）。[源码门禁](https://github.com/zhuxian89/local-ai-agent/actions/runs/48500041497/job/148991870049)

六平台 24 个最终附件通过校验，每个归档均含 305 个网页文件。macOS arm64 与 Linux x64 隔离安装、Linux systemd 升级通过。[成品校验](https://github.com/zhuxian89/local-ai-agent/actions/runs/48500041497/job/148995348952)

Windows x64 在 PowerShell 5.1 下通过首装、升级和计划任务自更新。24 个公开附件匿名回读后与构建产物逐字节一致，Linux 使用指定版本的公开入口安装通过。

正式发布流水线 11 个作业全部通过。Windows PowerShell 5.1 的公开下载通过。默认版本提交为 `97c07a1`，固定入口连续 8 次返回 0.1.83，Linux 无版本参数安装通过。本机另从公开地址下载 macOS arm64 归档，SHA-256 与发布校验文件一致。解出的程序报告 `Local AI Agent 0.1.83`、提交 `2710278`、`vcs.modified=false`。[正式版](https://github.com/zhuxian89/local-ai-agent/releases/tag/standalone-v0.1.83) · [macOS 包回执](../../../build/reports/standalone-0.1.83-release/public-macos-arm64.txt)

0.1.82 Release 已归档下架，Git 标签保留。公开独立后台只剩 0.1.83，GitHub Latest 仍是 IDEA 插件 v0.1.27。本地 `main` 已快进到 `97c07a1`。[流水线回执](../../../build/reports/standalone-0.1.83-release/workflow.json)

## ACP 原生压缩通知

2026-12-10，以下实现已随独立后台 0.1.83 发布。默认配置的 19 个 ACP Agent 共用这条路径。客户端在握手中声明 `session.compaction`，按原生会话与压缩 ID 合并 `compaction_update` 和 `compaction_summary_chunk`。第一次通知决定卡片位置。仅有完成事件也可展示。摘要分片按顺序追加，最终摘要可替换或清空原内容。命令文本、普通消息、用量与回合结束都不会生成压缩状态。[ACP 会话压缩协议](https://agentclientprotocol.com/rfds/session-compaction)

| 对象 | 验证结果 |
| --- | --- |
| OpenCode 2.5.1 | 真实 CLI 经项目的会话服务和 ACP 适配器发送普通消息及 `/compact`，本地模拟模型分别返回合规摘要和无效摘要。两次均收到开始与流式摘要，最终状态分别为完成和失败。失败卡显示原始错误 `Compaction summary did not match the required template`。关闭进程后，两种会话各从原生 `session/load` 重新导入两次，始终只有一张卡，均留在第 4 条交换的原位置。 |
| OpenCode 1.19.6 | 同样经项目会话服务执行 `/compact`。此次 CLI 调用了本地模型生成摘要，ACP 没有上报结构化压缩事件。实时事件、项目保存的会话及原生历史回放均无压缩卡。 |
| Claude Code 2.1.327 | 真实 CLI 配合本地模拟模型。项目从 `status: compacting` 开始显示，同次的 `compact_result` 及 `compact_boundary` 更新同一卡。已分别验证成功后显示原生触发方式、压缩前后 token 数、累计移除 token 数与耗时，失败后显示 `compact_error`。重新读取项目会话各保留一张卡。 |
| AGY 1.5.27 | 本机已登录，用官方 `agy acp` 完成普通对话和手动 `/compact`。压缩的 ACP 回包只有 `usage_update` 和 `end_turn`，原生记录写入了 `CHECKPOINT / DONE` 及摘要。项目会话实时显示一张完成卡，连续重开两次仍在第 4 条交换，摘要内容一致。浏览器已在会话页面验证中文标题、完整摘要和位置。 |

AGY 适配读取同一会话的 `brain/<sessionId>/.system_generated/logs/transcript_full.jsonl`。按会话 ID 和原生步骤编号识别检查点。活动回合只读新增记录，原生历史同步可读取完整记录。手动实测只观察到完成状态。测试会话的 SQLite 副本也确认了这个检查点，`session/new`、`session/load` 的 `_meta.antigravity` 只包含套餐信息。[上游 ACP 通知问题](https://github.com/google-antigravity/antigravity-cli/issues/1509)

真实长会话在隔离副本中回放两次。55 条用户输入均未执行 `/compact`，5 个完成检查点的摘要、轮次和行位置逐一核对通过。旧版导入有时会把检查点前后的文字连在同一行。首次回填只匹配到 3 个，现保留原始回复，把行内位置单独记在卡片上。旧版的 102 条消息连续同步两次，消息逐字一致，5 张卡都补回了。AGY 的旧网页缓存首次打开会触发原生历史同步，随后使用增量同步。新会话中现场触发自动压缩仍待验证。

Agent、ACP、Claude、Codex、会话存储、API 与 usecase 的 Go 竞态回归通过。TypeScript 检查和网页全套 449 项测试通过。最终时间线另跑了 9 项，包含真实 AGY 会话的浏览器显示、旧缓存自动补读、行内卡片及其他时间线回归。通用 ACP 浏览器测试覆盖只报完成、取消、原始错误、摘要替换和清空，以及重开后追加摘要仍在原位置。旧 SDK 接受无效的 `null` 摘要块，协议入口现会跳过无效的可选内容，继续展示有效压缩状态，相关回归通过。[CLI 与回归回执](../../../build/reports/native-compaction-2026-12-10/verification.log)

## 本机测试版升级正式版

2026-12-10，升级前网页和后台 API 均报告 0.1.81-dev，原地址有 13 个项目，Relay 已连接。公开的 macOS arm64 0.1.83 安装器及归档通过 SHA-256 校验，已备份原程序和随包文件。独立 launchd 作业已完成原目录升级。原地址的网页与数据服务均报告 0.1.83，13 个原有项目可读，Relay 保持原绑定并已重连。程序与 305 个 HTTP 网页资源均与正式包逐字节一致，两种协作模式均可读取模板。[本机升级回执](../../../build/reports/standalone-0.1.83-live-upgrade/result.txt)

此前在 `0.1.79-local.5` 上发现，网页、独立后台和 IDEA 面板的版本比较会拒绝 `-local.N`。修复已随独立后台 0.1.82 发布。Go 竞态和更新 API、24 项前端测试、TypeScript 检查和 IDEA 安装更新测试通过。

## 0.1.79 六平台正式发布

## 0.1.80 六平台正式发布

构建自 `f6a225d`，发布流水线 11 个作业全部通过（[运行记录](https://github.com/zhuxian89/local-ai-agent/actions/runs/47743022898)）：旧库迁移与竞态、发布脚本、完整 Go 测试、前端类型检查与测试、六平台打包、Windows PowerShell 5.1 安装与自更新、Linux 安装与 systemd、macOS 安装、24 个公开附件逐字节匿名回读、Windows 5.1 公开下载，以及默认在线安装。远端 `main` 的 `bbef508` 将默认版本切到 0.1.80，固定在线入口连续 8 次读到新值。0.1.79 Release 已归档下架，Git 标签保留；插件 Latest 仍为 v0.1.27。本地 `main` 已对齐 `bbef508`。

本机快进至 `3cca6d2`。原 Windows x64 预发布的 4 个附件已下载，SHA-256 核验通过。保留 Release 元数据和原标签指向记录后，按同版本覆盖流程启动六平台正式发布。[流水线](https://github.com/zhuxian89/local-ai-agent/actions/runs/47657351570)

发布门禁已通过，包括旧库迁移及竞态、发布脚本、完整 Go 测试、前端类型检查和浏览器测试。六个平台的成品安装包已构建，24 个附件通过静态校验。Linux x64 隔离安装与 systemd 自更新、macOS Apple Silicon 隔离安装、Windows x64 PowerShell 5.1 安装与计划任务自更新通过。24 个公开附件已逐字节匿名回读。

正式发布的 11 个作业全部通过，前端 445 项测试通过。Windows PowerShell 5.1 公开下载验证通过，远端 `main` 的 `329de2e` 将默认安装版本切到 0.1.79。固定在线入口连续 8 次读到新版本，Linux CI 无参数安装通过。0.1.78 Release 已归档下架，Git 标签保留；插件 Latest 及其附件已核对。本地 `main` 已快进到 `329de2e`。[正式版](https://github.com/zhuxian89/local-ai-agent/releases/tag/standalone-v0.1.79)

## 大会正式计划回到讨论

2026-12-06，源码验证完成。用模拟成员从全员同意的计划重新开会，核对每位成员收到作者纠正和旧稿路径。覆盖直接出新稿、仍有分歧再讨论一轮后出新稿，以及快速模式接收新稿正文。旧轮次、旧稿编号和已结束的会议操作被拒绝。

在隔离的配置目录运行 `go test ./server/internal/collab -count=1` 和 `go test -race ./server/internal/collab -run TestMeetingReopen -count=3` 均通过。前端 TypeScript 检查通过。会议浏览器用例使用本次构建和模拟接口，在 390 px 宽的 Chrome 中验证回到讨论、空输入、取消、提交纠正及下一轮展示。Windows x64 预发布版 0.1.79 构建自 `06b0b69`，旧库迁移、迁移竞态、最终 ZIP 内 305 个网页文件及其中的会议浏览器回归通过。Windows PowerShell 5.1 首装与覆盖升级通过，GitHub 的 4 个公开附件均已匿名回读并逐字节核对。[发布与安装](https://github.com/zhuxian89/local-ai-agent/releases/tag/standalone-v0.1.79) · [Windows 验证](https://github.com/zhuxian89/local-ai-agent/actions/runs/47652404682)

## 独立后台 0.1.77 与 IDEA 插件 0.1.27 发布

独立后台 0.1.77 发布提交 `2437ed7`，基于远端 `main` 的 `5be1d32`，包含流式命令分组及已合入的网页文件缓存。独立后台正式发布的 11 个作业通过，24 个公开附件匿名下载与构建产物逐字节一致。Windows PowerShell 5.1 公开安装通过，默认版本提交为 `3345eb7`，固定在线入口在 Linux CI 和本机隔离目录均安装到 0.1.77。0.1.75 的 Release 已下架，元数据已归档，Git 标签保留。IDEA 插件 0.1.27 同版本替换前已保存发布元数据以及六个附件的 ID、摘要和更新时间。[独立后台验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/47238503574) · [插件验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/47241346975)

插件流水线首次运行在 `TestMeetingMembersSendTheirOwnFastService` 清理临时目录时遇到 `directory not empty`，打包尚未开始。独立后台的同一 Go 源码已通过全量测试，插件失败作业已按原门禁重跑。 第二次 Go 测试通过，需求理解手机浏览器测试在快速模式默认模型断言超时。本机单独复跑通过，Go 临时目录用例连续通过 30 次。第三次在相同的快速模式模型断言失败。提交 `bd849e7` 让浏览器用例等 Agent 列表就绪再进入协作，并在 Go 测试清理目录前等待会议后台任务结束。两项修改限于测试，浏览器用例复验和 Go 竞态模式连续 30 次通过。[修复后完整发布验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/47246375297)

IDEA 插件于 2026-12-04 10:04 完成同版本替换，构建提交 `bd849e7` 已快进到远端 `main`。五个发布作业全部通过，覆盖旧库迁移、全量 Go 和 443 项前端测试、Gradle、五个插件包、macOS 和 Windows 内嵌后台网页资源及三个 Windows 可用插件包的 PowerShell 5.1 安装。发布前后 Release ID 和 Git 标签指向相同，五个 ZIP 及 `SHA256SUMS.txt` 的资产 ID、摘要与更新时间均已变更，六个公开附件与构建产物逐字节一致。`v0.1.27` 仍为 GitHub Latest。[插件发布](https://github.com/zhuxian89/idea-ai-agent/releases/tag/v0.1.27) · [发布验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/47246375297)

## 0.1.77 短命令分组

截图中的两条 Codex 命令分别含 3 项和 2 项子操作。原规则要求连续三条才折叠，所以保留了两条独立行。修复后第一条已结束的普通命令即可折叠，第二条结束时在同一摘要上增加计数。进展说明保留原时间线位置。

复现用例在修改前失败，修改后通过。分组、浏览器和活动就绪测试通过，覆盖 1,000 条历史的默认折叠与展开。看板测试、旧库迁移竞态测试、TypeScript 检查、正式构建和最终压缩包隔离安装均通过。

macOS arm64 试用包从当前工作区构建。本机由独立 launchd 作业从 0.1.76 升级到 0.1.77，10 个项目可读，Relay 已重连，305 个 HTTP 网页资源与安装包一致。用 Chrome 重开截图原会话，核对「运行了 2 条命令」默认收起，展开显示「执行 3 项操作」与「执行 2 项操作」。[本机回执](../../../build/reports/standalone-0.1.77-live-upgrade/result.txt) · [浏览器回执](../../../build/reports/standalone-0.1.77-live-upgrade/activity-browser.json)

## 0.1.76 本机升级

macOS arm64 本机试用包从当前工作区构建，包含流式会话中已完成的普通命令默认折叠。两次升级在停服务时中断。随后通过独立的 launchd 作业完成 0.1.75 到 0.1.76 的升级。安装前已核对安装器与压缩包 SHA-256，安装后已核对运行版本、二进制、10 个既有项目、两种协作模式的模板接口和全部 305 个 HTTP 网页资源。Relay 已重连。[本机回执](../../../build/reports/standalone-0.1.76-live-upgrade/result.txt)

在本机 0.1.76 的真实会话中用 Chrome 验证。同一摘要行保持折叠，计数依次从 12 到 13、14。另一组默认收起，展开后可见 4 条命令，打开其中一条可看到原始日志。`activity-grouping.test.mjs` 和 `activity-segment-grouping.test.mjs` 共 20 项通过，覆盖三条起折叠、运行中单列及失败项并入。另用真实会话核对原截图的脚本条目，一组 18 条命令默认收起，展开可见 13 条「运行了脚本」和 1 条「运行脚本 失败」。

## Windows 客户端 0.1.4 发布

发布标签 `windows-client-v0.1.4` 指向 `8012798`。GitHub Windows 运行器通过两个作业，覆盖两项旧库迁移、129 项契约断言、跨版本安装、真实窗口、本机会话及卸载。安装后的工作台在最小化前 3 秒有 15 次心跳，挂起后 5 秒为 0，还原后 3 秒为 15，保留未发送草稿且只登录一次。公开 EXE 为 3,091,935 字节，匿名回读与验证产物逐字节一致，SHA-256 为 `6282259856c641b831c72e02a5f4963214f4fe0a90198b7c79e29e24b195d034`。[试用版下载](https://github.com/zhuxian89/idea-ai-agent/releases/tag/windows-client-v0.1.4) · [通过的工作流](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46562148916)

首轮 Windows 运行器完成旧库迁移、覆盖升级和本机会话回归，运行最小化验证脚本时遇到 Python 已移除的 `SourceFileLoader.load_module()`。提交 `8012798` 改用标准库 `runpy.run_path` 加载测试辅助函数，再次从干净检出构建。[首轮日志](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46561201527)

## Windows 客户端内存优化

开发基线 `fa49886`。Windows net48 x64 Release 构建成功，C# 契约测试 129 项通过。网页 TypeScript 类型检查、Vite 生产构建以及 25 项缓存、项目树、流生命周期和重连测试通过。重连测试首次缺少 Playwright 的 Chromium，下载到临时目录后重跑通过。

- 真实 WebView2 同机对照使用临时数据目录、模拟后台和独立单实例名称。旧版与新版加载相同测试页，分别采样进程树工作集与私有字节（MiB）。旧版可见 632 / 422、最小化 665 / 436、还原 682 / 456；新版分别为 707 / 488、711 / 488、747 / 519。最小化稳定后 5 秒心跳由旧版 25 次降至新版 0 次，还原后 3 秒恢复至 15 次。草稿保留，全程只登录一次。该小页面样本未显示工作集下降。
- Chromium 预置 128 条预览缓存，每条 524,288 个 ASCII 字符。重复写入同一文件 5 次，计时至 IndexedDB 写事务完成。最终源码对照中，旧版每次全表读 256 条、共 134,217,728 个正文字符，中位耗时 346 ms；新版全表正文读取 0 条，中位耗时 4 ms。数据库升级在计时前完成。
- 隔离客户端运行实际网页 SessionService，模拟后端通过真实 WebSocket 发出 A，挂起期间断开连接；还原后收到客户端游标 `1:1`，依次补发 B、C 和完成事件。最终页面输出 `ABC!`，草稿保留，只登录一次。
- 通过工作台切换按钮隐藏本机页后，4 秒心跳为 0，切回后 3 秒为 15，保留原草稿和登录状态。测试在临时浏览器配置中屏蔽公网 Relay。
- WebView2 原生下载跨过 30 秒挂起阈值后，连续 3 秒又传输 960 KiB；还原后用原生保存对话框写入临时文件，16 MiB 内容逐字节一致。首次测试的 UI 自动化未定位到文件名字段，改为按测试进程和原生控件 ID 定位后通过。

## 0.1.75 正式发布

发布提交 `a70ee3a`，默认版本提交 `a9c3d53`。工作流 11 个作业全部通过，覆盖全量 Go 测试、旧库迁移及竞态测试、433 项前端测试、六个平台的安装包、Linux systemd、macOS arm64 安装和 Windows PowerShell 5.1。24 个公开附件均经匿名下载逐字节比对，无参数安装取得 0.1.75。旧版 0.1.73 的 Release 已下架并保留 Git 标签；核对了插件 0.1.27 六个附件发布前后的 ID、摘要和更新时间。[正式版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.75) · [发布运行](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46525886737)

本机 2026-12-01 已从 `0.1.74-local.6` 升至 `0.1.75`，正式安装器与公开归档的 SHA-256 及内嵌归档已核对。原地址可访问，10 个项目和对应的单聊查询接口正常，Relay 已重连，305 个 HTTP 网页资源逐字节一致。快速模式和会议模板、Agent 配置和任务模板校验值与升级前一致。[本机回执](../../../build/reports/standalone-0.1.75-live-upgrade/result.txt)

## 多 Agent 入口默认会话

进入多 Agent 时按侧栏「进行中」的规则判断当前项目的任务。只有一条时直接打开该任务，无匹配或多条时进入新建页。手动新建或选择记录后保留该选择。旧包在唯一任务自动打开断言上复现失败。新包已通过旧库迁移与最终包静态校验。[旧版复现](../../../build/reports/standalone-0.1.74-local.5-live-upgrade/previous-ui.log)

返回单聊按后台当前正在回复的会话判断，只计当前项目的顶层聊天，协作阶段、子会话和命令会话均已在接口测试中核验。没有唯一匹配时沿用原返回行为。

本机已从 `0.1.74-local.4` 升至 `0.1.74-local.6`。最终包的 4 项浏览器回归、旧库迁移、隔离升级与恢复通过。12 月 1 日复核了 10 个项目的单聊接口、305 个网页资源、Relay 连接及升级前后模板校验值。[升级回执](../../../build/reports/standalone-0.1.74-local.6-live-upgrade/result.txt)

## 只读审核卡片提示

快速模式审核恢复后，后台可能保留中断前的工作区检查记录。卡片现在只展示确认发生的文件变更。浏览器回归用历史运行数据覆盖「审核已完成、工作区对比未完成」与「检测到实际变更」两种组合。[回归输出](../../../build/reports/quick-review-warning/browser.log)

本机已从 `0.1.74-local.3` 升级到 `0.1.74-local.4`。最终包的快速模式三种屏幕尺寸回归、旧库迁移与隔离升级恢复通过。本机 10 个项目可读，Relay 已连接，305 个网页资源与安装包一致，快速模式和会议模板升级前后校验一致。[升级回执](../../../build/reports/standalone-0.1.74-local.4-live-upgrade/result.txt)

## 需求理解的手机对话布局

原需求理解页直接渲染单聊组件，缺少手机协作对话的布局容器和底部活动栏，窄屏按钮的最小高度规则也覆盖了聊天时间线。修复复用手机对话布局，把 40 px 最小高度限定在需求操作按钮上。需求对话页移除了后台工作区检查提示。

手机快速模式、手机会议与桌面快速模式在浏览器回归中完成需求对话和确认交接。手机用例检查双行输入框、工具栏定位、底部活动栏；即使后台记录了文件变更，桌面和手机对话中均不显示该提示。8 项协作前端测试、类型检查与生产构建均通过。已随 0.1.74-local.3 在本机部署，旧库迁移及竞态测试、隔离升级与恢复、最终包页面回归均通过。[升级回执](../../../build/reports/standalone-0.1.74-local.3-live-upgrade/result.txt) · [前端回归](../../../build/reports/requirement-phone-style/tests.log)

## 需求理解的首轮模型

勾选「先做需求理解」后，任务输入框下方显示模型选择器。快速模式默认用当前审核员，开大会默认用当前主笔。手动选择按本次任务和模式保存，后续更换主笔或编辑成员不会覆盖已选的需求模型。启动时，需求会话使用所选 Agent、模型、思考强度和 Fast 设置。确认交接时从原协作模板快照读取成员。

- 隔离运行的 Go 协作与 API 测试通过竞态检查。四种情况（快速、会议各按默认或手选）均在首轮 Agent 请求中核对参数，再经文档交接核对原成员配置。[Go 输出](../../../build/reports/requirement-model-selection/go.log)
- 桌面快速模式与手机会议用 Chrome 在模拟 API 下实际点选第三个模型，核对创建请求与续聊。手机用例还在手选后换主笔，验证两个选择保持独立。8 项协作前端测试、类型检查及生产构建通过。[前端测试](../../../build/reports/requirement-model-selection/ui-final.log) · [构建](../../../build/reports/requirement-model-selection/vite-final.log)
- 本机已从 `0.1.74-local.1` 升级到 macOS arm64 测试包 `0.1.74-local.2`。旧库迁移及竞态测试通过，隔离升级、同包重装和缺文件恢复通过。升级后 10 个项目可读，Relay 已连接，已逐字节核对运行中的 305 个网页资源。[本机回执](../../../build/reports/standalone-0.1.74-local.2-live-upgrade/result.txt) · [隔离升级](../../../build/reports/standalone-0.1.74-local.2-live-upgrade/isolated-upgrade.log)

## 协作卡片最近工具活动（2026-11-30）

快速模式与会议并行发言已接入活动行。后续源码已将命令摘要开头的程序路径缩短为文件名。[命令摘要验证](../2026-11-30-collab-card-activity/implementation.md#命令行中的程序路径)

本地和 Relay 网页已完成隔离验收，已随本机测试包 `0.1.74-local.2` 安装。[实现、测试和截图](../2026-11-30-collab-card-activity/implementation.md)

## 0.1.73 正式发布

正式版从 `0458a01` 构建，`2bec3ee` 将默认安装版本切换为 `0.1.73`。[正式版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.73)

- 正式流水线 11 个作业均通过，覆盖看板旧库迁移与竞态测试、全量 Go 测试、14 项发布脚本测试和 432 项前端测试。[流水线记录](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46262869496)
- 六平台 24 个附件均通过静态校验和公开匿名逐字节回读。Linux 隔离安装与 systemd、macOS arm64 隔离安装、Windows PowerShell 5.1 安装与自更新、公开下载及默认在线安装验证通过。[Windows 在线安装脚本检查](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46262844687)
- 旧版 `0.1.72` 已下架，Git 标签保留。线上仅有一个独立后台 Release。IDEA 插件 `v0.1.27` 仍为 Latest，其 6 个附件的 ID 与摘要均与发布前一致。

## 0.1.73 本机升级

2026-11-30，本机 Apple Silicon 独立后台从 `0.1.72-local.3` 升级至 `0.1.73`。正式安装器与归档的 SHA-256 通过，内嵌归档与公开归档一致。重启后 `http://127.0.0.1:7441` 报告 `0.1.73`，10 个既有项目仍可读，Relay 节点重连。已核对程序摘要、快速和开大会模板接口，以及 305 个 HTTP 网页资源。[核验回执](../../../build/reports/standalone-0.1.73-live-upgrade/result.txt) · [安装日志](../../../build/reports/standalone-0.1.73-live-upgrade/install.log)

## 需求理解与文件交接（2026-11-29）

快速模式默认跳过「先做需求理解」，开大会默认启用。启用后先进行只读对话，可用输入框原有的附件、模型和思考强度设置。作者点击「确认需求」生成 `.mindfs/requirements/<需求编号>/需求确认文档-vN.md`，可直接编辑。补充对话后须重新整理，旧版保留手工修改。需求对话的模型设置与目标模板分别保存。

点击「确认并开始」后，后台从磁盘读取作者确认的版本，将正文和来源路径写进目标运行的 `00-任务说明.md`（快速模式）或 `00-会议议题.md`（开大会），然后启动原流程。目标运行与需求的交接记录在同一数据库事务中创建，重复确认返回同一运行。切换交接目标时使用所选模式的模板或默认成员。

- 后端在临时项目与隔离配置下通过 `go test -race -count=1 ./server/internal/collab ./server/internal/api ./server/internal/kanban`。接收方测试按首轮提示中的路径打开入口文件，核对手改正文（含 Markdown 缩进）、附件路径和来源版本，并检查目标成员配置、过期稿拦截、并发确认和失败重试。
- 两条跨模式用例通过 HTTP、原生 Codex 进程协议和脚本化 Agent，分别验证改交快速模式、改交开大会。用例在需求对话中切换模型，再核对目标运行的模型和磁盘文档。此项使用模拟 CLI，线上模型回答质量和手机真机体验待验。
- TypeScript 检查、Vite 生产构建、7 项协作回归及 16 项共享输入框和模型选择回归通过。浏览器在手机会议和桌面快速模式中分别验证默认勾选、自由输入、文档过期、重新整理、手动修改及交接。复测发现原协作删除提示遗漏运行目录，已恢复并通过原用例。
### 0.1.72-local.1 本机测试部署

本机独立后台从 0.1.72 升至 0.1.72-local.1。文件查看器顶部新增「返回对话」，从会话打开文件时记录来源项目、会话及滚动位置，文件内继续打开链接时沿用同一来源。从项目文件列表直接打开时保留原导航。

- 打包前通过看板旧库迁移和迁移竞态测试。macOS arm64 工作区测试包通过 6 个附件的校验、隔离安装和 37 项前端回归。原正式版 0.1.72 安装包已校验并保留作回滚源。
- 实际网关 `127.0.0.1:7441` 的版本、可执行文件及 305 个 HTTP 网页资源均与测试包一致，10 个既有项目可访问，Relay 已绑定并连接。[本机回执](../../../build/reports/standalone-0.1.72-local.1-live-upgrade/result.txt)
- 桌面 Chrome 和 WebKit 手机视口在已部署服务中打开原会话的 HTML 原型链接，切到预览后点「返回对话」。原会话和滚动位置均已恢复。直接打开文件地址保持项目导航。[浏览器验证](../../../build/reports/standalone-0.1.72-local.1-live-upgrade/live-return.log)
- 已安装的可执行文件在独立临时项目运行，模拟原生 Agent 从两种目标的首轮提示中取得文件路径并实际打开，读到手工确认正文与附件路径。目标模型配置一致。[文件交接验证](../../../build/reports/standalone-0.1.72-local.1-live-upgrade/installed-handoff.log)

## Git 变更移除增删行数（2026-11-29）

独立后台 0.1.71 的 `gitview.statusItems` 对未跟踪文件调用 `os.ReadFile` 统计换行。刷新状态时，大备份按文件大小分配 Go 堆内存。Git 工作区状态现在只取文件路径、状态、暂存标记和目录标记。工作区、提交历史和提交间差异均已删除专门统计行数的 Git 命令，网页变更列表、历史文件列表和差异页移除了增删行数。打开工作区差异时直接请求当前内容，提交差异仍按提交哈希缓存。

- macOS 临时 Git 仓库中放入 7 个合计 2500 MiB、带 SQLite 文件头的稀疏备份和一个 64 MiB 纯文本文件。运行 3 次顺序刷新、4 个并发刷新，再打开小文件的工作区差异、文件对比、提交文件列表和提交差异。Go 文件访问日志记录到这 8 个大文件共 72 次取元数据、0 次打开，Git Trace2 记录到 9 次 status、0 次 `--numstat`。上述操作累计分配 1.09 MiB Go 堆内存。
- 永久回归 `TestInspectStatusWithLargeUntrackedBackup` 使用 64 MiB 的稀疏备份，验证重复刷新返回正确状态且分配量低于一个备份的大小。Go 的 gitview、api/usecase、api 测试与 gitview 竞态测试通过。
- TypeScript 类型检查、Vite 生产构建和 13 项前端回归通过。另用 Chromium 给三个 Git 页面传入带历史行数的测试数据，验证数字均不显示，两次点开同一文件能看到最新差异正文。
- 改动已随独立后台 `0.1.72` 发布。Linux 现场待装后复测。

## 0.1.72 正式发布（2026-11-29）

- `aa0683a` 已合入 `main` 并构建六平台 24 个附件。CI 通过 Kanban 旧库迁移及竞态测试、14 项发布脚本测试、全量 Go 测试、TypeScript 检查和 429 项前端测试。最终包校验确认 305 个网页资源随包发布，保留后台资源路径。[发布流水线](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46220493724)
- Linux 隔离安装与 systemd 自更新、macOS Apple Silicon 隔离安装、Windows PowerShell 5.1 安装与计划任务自更新通过。24 个公开附件已匿名逐字节比对。公开下载通过 IDEA 插件 `v0.1.27` 内置脚本的 Windows PowerShell 5.1 验证。
- 默认安装版本已由 `244374f` 切到 `0.1.72`。公开入口缓存收敛后，无参数在线安装返回 `0.1.72`，安装的二进制与正式包一致。旧版 `0.1.71` 的 Release 元数据已归档至工作流产物，Release 已下架，Git 标签保留。插件 `v0.1.27` 保持 GitHub Latest。[独立后台 0.1.72](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.72)
- 待人工验证 Linux/Windows ARM64 与 macOS Intel 物理真机运行、macOS 真实服务升级、Windows 真实登录自启和 Linux 大仓库现场回归。

# 网页直接更新独立后台（2026-11-20）

浏览器确认更新后，独立后台另起进程运行固定在线安装脚本，传入页面上确认的版本。Linux 的 systemd 服务使用独立的临时单元，Windows 使用一次性计划任务，macOS 使用独立进程。安装脚本负责下载、校验、安装和重启。后端保存更新状态与安装日志，页面重连后读取新版本并刷新。既有 Relay 节点链接沿用节点访问规则，跨站网页不能通过浏览器提交更新。旧版 0.1.52 需要先用固定安装命令装入同版新包，后续新版本才有网页更新入口。

Go 更新状态机竞态、API、服务和 Relay 测试通过，Kanban 旧库全量与迁移竞态通过。前端类型检查、生产构建及 13 项更新回归通过。联调发现 Relay 会改写 Origin、首屏读取更新状态早于初始化、重启断开后会自动跳转节点列表。已修复并在 macOS ARM64 最终包通过真实隔离 Relay 桌面和手机视口复测。覆盖摘要校验失败、原服务持续运行、网页重试、重启重连、新版显示及刷新循环。

Linux x64 在 Ubuntu systemd 完成 API 触发更新并保留原端口。Windows x64 在真实 PowerShell 5.1 完成包内安装、失败恢复和计划任务触发的自更新。两种架构均通过包和脚本检查。[最终包 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44768700115)

2026-11-21 同版发布。从干净提交 `5282f85` 构建六平台包，延续原 Release 与标签，替换 20 个变更附件。24 个公开附件匿名回读逐字节一致。用公开固定安装命令把隔离的旧 0.1.52 升级到新构建，端口保留，更新接口可用。旧附件、日志和校验记录在 `build/reports/release52-web-update/`。

# 公网扫码与独立版版本显示（2026-11-18）

0.1.40 的公网页面沿用了需要请求本机 `/api/idea/remote` 的弹窗。经 Relay 访问时该接口返回 404，左下角的版本查询也因此失败。

公网页面直接用当前浏览器地址生成二维码，保留节点、项目与会话路径。弹窗仅显示二维码和关闭按钮。独立后台将运行中的版本号写入 HTML，前端直接读取。本机页面仍通过原有远程访问弹窗处理登录、绑定和设置。

Chromium 回归在节点路由验证了版本文本、二维码内容和关闭行为，确认未请求管理接口。远程访问与网页编辑回归 13 项通过。Go API、app 回归，网页类型检查与生产构建，以及 Kanban 旧库全量和迁移竞态检查均通过。

[macOS 0.1.41 测试版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.41)从 `e9890f8` 的干净克隆构建，两架构均为 `vcs.modified=false`。核对了两个压缩包与自解压安装器的摘要、架构、安装脚本、网页资源和内嵌归档。ARM64 最终包在临时 HOME 新装并绑定隔离 Relay，验证了节点页版本、二维码内容、网页 JS/CSS 的实际 HTTP 200、同包升级及升级失败后恢复原端口。首轮隔离浏览器启动未找到临时 HOME 下的 Chromium，指定现有 Chromium 缓存路径后通过。8 个公开附件均匿名下载并逐字节核对，公开固定入口显式安装 0.1.41，检查了本机 HTML 版本和 JS/CSS 并注销临时服务。默认安装仍为 0.1.39，0.1.41 预发布只含 macOS 附件。证据在 `build/reports/release41-macos/`。

## 手机开会页与回车换行（2026-11-28）

- 手机发起页和模板编辑页用紧凑成员行标记主笔，支持添加、编辑、移除。发起页的最后一项是会议议题，下方为开始按钮。
- 发起页与模板编辑页移除讨论方式、轮次上限选择器。网页发起会议显式使用 `multi`，保留模板已有轮次上限及历史 `single` 会议的裁决流程。
- 手机单聊与协作阶段共用的输入栏、会议议题与补充输入框均支持回车换行。桌面快捷键沿用原设置。
- 验证通过：TypeScript 类型检查、Vite 生产构建、50 项前端回归、隔离配置下的 Go 协作模块测试。WebKit iPhone 模拟验证了回车保留两行草稿、点选与移除主笔、编辑成员权限、新建会议、会议补充换行；浏览器回归核对了显式发送只提交一次、旧单议题模板新开会议以 multi 提交，以及历史单议题会议裁决。[日志与截图](../../../build/reports/meeting-mobile-setup/)
- 本机测试包 `0.1.69-local.8`（macOS arm64）已构建。前端从当前工作区重新通过类型检查并生产构建，Go 后台与安装脚本从干净的 `c7c3f53` 检出打包。6 个附件静态门禁和 4 项临时 HOME 安装检查通过。Kanban 全量、旧库迁移竞态及协作模块测试通过。升级预检确认当前版本 `0.1.69-local.7`、10 个项目、Relay 已绑定并连接。15:16 完成本机升级，305 个网页资源按 HTTP 核对，10 个项目可读、Relay 已绑定并连接。手机截图中模板标签在有 Skill 按钮时换成两行，正在验证修正。[本机升级记录](../../../build/reports/standalone-0.1.69-local.8-live-upgrade/)

## 手机开会页模板标签换行（2026-11-28）

- iPhone 截图中「模板」换成两行。用御三家模板与 8 个已选 Skill 在 430px 重现。手机布局改为标签保留整词宽度，剩余空间由模板选择框使用。
- 0.1.69-local.9 已通过前端类型检查、网页构建、macOS arm64 六附件静态门禁、四项隔离安装、Kanban 全量及旧库迁移竞态测试。WebKit iPhone 模拟在 430、375、320px 均验证了模板标签、选择框与 Skill 按钮同排。
- 增加 Skill 夹具后，全流程首测的“取消”定位器同时匹配了“取消全选”和“取消本类”；已改成精确匹配，重新验证最终包。安装状态见[本机升级记录](../../../build/reports/standalone-0.1.69-local.9-live-upgrade/)。

## 0.1.69-local.7 本机测试包与本地升级（2026-11-28）

- 改动：`CollabShell.tsx` 移除 `.collab-detail-head` 右侧的权限盾牌/锁（`.collab-detail-permission`）与无文字状态圆点（`.collab-model-dot`），并在窄屏/手机端（`isNarrow`）替换为「≡」运行列表抽屉按钮（点击收起软键盘并直接打开 `.collab-sidebar` 抽屉，可一步切换其他协作对话、新建协作或返回单聊，无需先退回卡片页）；`CollabShell.css` 对齐手机端 `.collab-detail-head` 左右 `8px` 内边距；同步更新 `collab-quick-mode.test.mjs`、`collab-meeting.test.mjs`、`collab-edit-models.test.mjs` 断言并补充手机详情页直点 `≡` 打开/收起侧栏回归。
- 验证：`tsc --noEmit`、`vite build`、`collab-quick-mode.test.mjs`、`collab-meeting.test.mjs`、`collab-edit-models.test.mjs`（3/3，基于最终 `runtime/web/dist`）；隔离环境 `go vet ./server/...`、`go test ./server/internal/kanban -count=1`、`-race TestTaskStoreSnapshotMigration` 全部通过（`go-tests.log`）。
- 构建与静态门禁：`LOCAL_AI_AGENT_VERSION=0.1.69-local.7 node scripts/package-standalone.mjs macos-arm64 --skip-web`；`verify-release-assets.mjs` 全部 6 附件与三份 SHA-256 通过（305 网页文件、零 `/mindfs-assets/`）；`verify-package-install.mjs` 临时 HOME 4/4 通过。
- 回滚源与排程：回滚源为已装并验证通过的 `0.1.69-local.6`（`build/standalone/0.1.69-local.6/`）；`upgrade.py --check` 只读预检通过（`0.1.69-local.6` @ `http://127.0.0.1:7441`，10 个项目，Relay `bound=True connected=True`）；经独立 launchd 任务 `dev.ideaagent.standalone-upgrade-0169-local7` 排程（15 秒后开始，失败自动回滚到 `0.1.69-local.6`）。**结果以 `build/reports/standalone-0.1.69-local.7-live-upgrade/result.txt` 为准，写入前不记为已安装。**

## 0.1.69-local.6 本机测试包与本地升级（2026-11-28）

- 修复：手机真机反馈回复元信息栏（`.mindfs-assistant-meta`）从一行变成两行。根因是 `remotePhone.css` 将 `.mindfs-msg-meta-btn` 设为 `36×36px` 实占宽并将元信息字号提到 `11px`，挤占约 60px 横向空间导致模型名、时间与 `Context` 同步换行。改为 `SessionViewer.tsx:1008` 补充 `.mindfs-assistant-meta-model`，`remotePhone.css:921-958` 将按钮视觉占位收敛回 `20×20px` 并通过 `::after { inset: -8px -2px }` 扩展纵向触控热区，元信息栏恢复 `10px`、`gap: 5px`、`white-space: nowrap`（超窄时仅模型名省略，时间与 `Context` 永不折行）。
- 验证：`tsc --noEmit`、`vite build`、`remote-phone.test.mjs` & `remote-design.test.mjs`（15/15）、生产 CSS 实包 Playwright 验证（320/375/390/412/430px 均 `rowH=20px`、`maxSpanH=13px`、`docOverflow=0`，412/430px 零截断；R1–R7 与桌面隔离全部通过）；隔离环境 `go vet ./server/...`、`go test ./server/internal/kanban -count=1`、`-race TestTaskStoreSnapshotMigration` 全部通过（`go-tests.log`）。
- 构建与静态门禁：`LOCAL_AI_AGENT_VERSION=0.1.69-local.6 node scripts/package-standalone.mjs macos-arm64 --skip-web`；`verify-release-assets.mjs` 全部 6 附件与三份 SHA-256 通过（305 网页文件、零 `/mindfs-assets/`、包内含 `mindfs-assistant-meta-model` 样式）；`verify-package-install.mjs` 临时 HOME 4/4 通过。
- 回滚源与排程：回滚源为已装并验证通过的 `0.1.69-local.5`（`build/standalone/0.1.69-local.5/`）；`upgrade.py --check` 只读预检通过（`0.1.69-local.5` @ `http://127.0.0.1:7441`，10 个项目，Relay `bound=True connected=True`）；经独立 launchd 任务 `dev.ideaagent.standalone-upgrade-0169-local6` 排程（15 秒后开始，失败自动回滚到 `0.1.69-local.5`）。**结果以 `build/reports/standalone-0.1.69-local.6-live-upgrade/result.txt` 为准，写入前不记为已安装。**

## 0.1.69-local.5 本机测试包与本地升级（2026-11-28）

- 构建：`LOCAL_AI_AGENT_VERSION=0.1.69-local.5 node scripts/package-standalone.mjs macos-arm64 --skip-web`（复用同一源码状态刚通过 `tsc --noEmit` 与 `vite build` 产出的 `runtime/web/dist`，日志 `build/reports/standalone-0.1.69-local.5-live-upgrade/package.log`）。产物 SHA-256：
  - `local-ai-agent-0.1.69-local.5-macos-arm64.tar.gz`：`a44b02ae94c5d3dbf1cb087a95b38c5048d8c1aa070dc276cb6393ad08ea519f`
  - `local-ai-agent-0.1.69-local.5-macos-arm64.sh`：`5d50b03cfa681933f1723e3d2febedea328832e13c0be5e99b4110fd070256d9`
  - `install.sh`：`bc0da6f7b90b33602d0e4c003b367add818ca0f23eb538afd78216839184a154`
- 静态门禁与隔离校验：`verify-release-assets.mjs build/standalone/0.1.69-local.5 0.1.69-local.5 --targets macos-arm64 --skip-build-info` 全部 6 附件通过；三份 SHA-256 `OK`，程序为 `Mach-O 64-bit executable arm64`（`Local AI Agent 0.1.69-local.5`），网页 305 文件、零 `/mindfs-assets/`，包内 CSS 含 `--rp-wait-badge-bg`、`.collab-modal.meeting-decision-modal` 与 `.collab-modal-body.collab-modal-body--file`，在线 `install.sh` 与源码一致（`static-check.log`）。`verify-package-install.mjs build/standalone/0.1.69-local.5/local-ai-agent-0.1.69-local.5-macos-arm64.tar.gz` 在临时 HOME 4/4 通过（`isolated-install.log`）。
- Go 迁移与质量门禁：隔离 `HOME`/`IDE_AGENT_DATA_DIR`/`IDE_AGENT_REMOTE_HOST_DIR`/`MINDFS_AGENTS_CONFIG` 后 `go vet ./server/...`、`go test ./server/internal/kanban -count=1`、`go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1` 与 `go test ./server/internal/api -run TestFrontendAssetsStayWithBackend -count=1` 全部通过（`go-tests.log`）。
- 回滚源与预检：回滚源为本机已装并经 `result.txt` 核验的 `0.1.69-local.4` 构建（`build/standalone/0.1.69-local.4/`）；`upgrade.py --check` 只读预检通过（`Preflight OK: 0.1.69-local.4 at http://127.0.0.1:7441, 10 registered projects; Relay bound=True connected=True`）。
- 升级排程：经独立 launchd 任务 `dev.ideaagent.standalone-upgrade-0169-local5` 排程（15 秒后开始，失败自动回滚到 `0.1.69-local.4`）。**结果以 `build/reports/standalone-0.1.69-local.5-live-upgrade/result.txt` 为准，写入前不记为已安装。**

## 手机端远程网页纯样式优化及第 01 轮审核修复（2026-11-28）

- **源码完成**：
  - 初次 5 阶段实现覆盖 4 个样式文件（`remotePhone.css`、`index.css`、`CollabShell.css`、`MeetingPane.css`）与 8 个 TSX 的最小语义类/状态属性挂载（`TokenEditor.tsx`、`ActionBar.tsx`、`ShellSelector.tsx`、`AgentSelector.tsx`、`SessionViewer.tsx`、`AskUserQuestionCard.tsx`、`NativeInteractionFields.tsx`、`SessionCard.tsx`），严格限定在 `html[data-remote-ui="1"][data-device="phone"]` 与 `.remote-phone` 下，不改 DOM 结构、`:root`、桌面/平板 `.remote-phone-sheet`、`AgentSelector` 动态列宽或 `ActionBar.tsx:1055` `gridTemplateColumns` 判断。
  - 第 01 轮审核逐条修复（R1–R7 全部采纳落地）：
    - **R1**：在 `CollabShell.css:2749-2755` 为 `html[data-remote-ui="1"][data-device="phone"] .collab-shell` 下全部可编辑 `textarea`、`select` 及文本/数值类 `input` 统一施加 `font-size: var(--rp-fs-16, 16px) !important`（覆盖不带 `[data-narrow="1"]` 的强制手机场景、内联 `12.5px`/`12px` 的模板选择器与另存名称输入框、以及 `MeetingMemberSettings` 的 `input[type="number"]`），并在 `MeetingPane.css:1220-1231` 为 `.meeting-permission select`、`.meeting-settings select`、`.meeting-settings input`、`.meeting-pane select` 补齐 16px 字号、36px 最小高度与 8px 圆角。
    - **R2**：核实 `ActionBar.tsx:262` 中 `permissionChoices` 仅在 `compactWorkbench={isIdeaRuntime}` 时非空（手机远程网页 `data-remote-ui="1"` 下不渲染该控件），但 `CollabRunModelsModal.tsx:240` 在手机端实际渲染 `PermissionSelector`；已在 `remotePhone.css:809-857` 补齐工具栏 `.idea-permission-select` 的 40px 高度、`flex: 0 1 auto` 弹性收缩（`min-width: 36px`、`margin-left: 0`、8px 圆角）与 `.idea-permission-menu` 弹层手机规范，并在 `MeetingPane.css:1229-1233` 为 `.meeting-permission .idea-permission-select` 补齐 40px 触控高度与 8px 圆角。
    - **R3**：将 `MeetingPane.css:1253-1260` 的窄屏全屏规则迁入 `@media (max-width: 640px)`，并在交付复核发现生产打包顺序中 `MeetingPane.css` 先于 `CollabShell.css` 导致同权重被 `.collab-modal` 覆写后，提升选择器至 `html[data-remote-ui="1"][data-device="phone"] .collab-modal.meeting-decision-modal`（显式重置 `max-width: none`、`max-height: none`、`border: 0`、`border-radius: 0`）；同时在 `CollabShell.css:3060-3062` 补充 `html[data-remote-ui="1"][data-device="phone"] .collab-modal-body.collab-modal-body--file { padding: 0; }`，防止手机端通用弹窗内边距覆盖文档预览弹窗的零内边距。
    - **R4**：补齐本节与 `README.md`、`standalone-backend-checklist.yaml` 交接记录，分别标明源码完成、自动化通过、尚未打包与真机待验范围。
    - **R5**：`AskUserQuestionCard.tsx:346` 为自定义输入框挂载 `data-active={customAnswerActive ? "true" : undefined}`；`remotePhone.css:957-1002` 将提问卡边框、头部底色、图标与自定义输入框激活/聚焦态统一收敛为静谧表面 + 主题强调色（`--accent-color` / `--rp-surface-subtle`），消除残留红调与选中态割裂。
    - **R6**：`remotePhone.css:775-789` 将输入区与占位符顶距由 `10px` 归入 `var(--rp-s2, 8px)` 并配套 `line-height: 24px`（保持单行 `40px <= 50px` 不触发多行翻转）；`remotePhone.css:520,531` 与 `CollabShell.css:263,2855` 徽标内边距归入 `var(--rp-s1, 4px)` / `var(--rp-s2, 8px)`；`CollabShell.css:2945-2946` 改用 `calc(var(--rp-r-row, 12px) - 1px)` 显式表达 12px 外圆角减 1px 描边的同心内圆角。
    - **R7**：`remotePhone.css:38-39,53-54,67-68,81-82,94-95` 新增 `--rp-wait-badge-bg` / `--rp-wait-badge-fg`（浅色 `#b45309/#ffffff`、深色与系统暗色 `#f59e0b/#111827`、草地 `#9a5b00/#ffffff`、苔藓 `#8f5800/#ffffff`），`CollabShell.css:267-268` 引用该变量。
- **验证通过（最终改动后）**：
  - `cd runtime/web && npx tsc --noEmit`：通过（0 报错）。
  - `cd runtime/web && npx vite build`：通过（`runtime/web/dist` 共 305 文件，`/mindfs-assets/` 检索 0 处）。
  - `cd runtime/web && node --test tests/action-queue.test.mjs tests/remote-phone.test.mjs tests/remote-design.test.mjs tests/session-project-hierarchy.test.mjs tests/workspace-sidebars-browser.test.mjs tests/native-interactions.test.mjs`：32/32 通过。
  - `cd runtime/web && node --test tests/remote-entry-build.test.mjs`：4/4 通过。
  - `cd runtime/web && IDEA_COLLAB_DIST=/Users/hongweizhang/java_project/idea-ai-agent/runtime/web/dist node --test tests/collab-quick-mode.test.mjs tests/collab-meeting.test.mjs`：2/2 通过（基于最终构建产物）。
  - 隔离环境变量下 `cd runtime && go test ./server/internal/api -run TestFrontendAssetsStayWithBackend -count=1`、`go test ./server/internal/kanban -count=1`、`go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1`：全部通过。
  - 基于最终生产 CSS 包（`runtime/web/dist/assets/index-*.css`）的 Playwright 专项实测：12 类协作/会议输入在 `data-narrow=1` 与 `data-narrow=0` 下均为 `16px`；320px 下 6 控件工具栏（含长标签 `.idea-permission-select` 宽 74px×高 40px、`.meeting-permission .idea-permission-select` 高 40px、`.idea-permission-menu` 12px 圆角/40px 选项/暗色去阴影）`controlsOverflow=0` 且左边界未裁切；裁决弹窗真实打包层叠下 `390px -> borderRadius: 0px, maxHeight: none, borderWidth: 0px, height: 780px`、`800px -> borderRadius: 16px`，文档预览 `.collab-modal-body--file` 保持 `padding: 0px`、普通弹窗 `12px 16px`、裁决体 `16px`；提问卡零渐变红调且图标/选中项/自定义输入 `data-active="true"` 与 `:focus`/提交按钮均统一为 `var(--accent-color)`；单行输入 `editorH=40`、`paddingTop=8px`、`lineHeight=24px`、占位符 `top=8px`，角标内边距 `4px`，`.collab-run-models-edit` 圆角 `11px`；多 Agent 入口角标对比度 `light 5.02:1`、`dark 8.26:1`、`meadow 5.43:1`、`moss 5.89:1`、`system-dark 8.26:1`；桌面 `390px` 隔离校验 `permH=26`、`ctrlPos=absolute` 零污染。
- **安装包状态**：尚未重新构建或升级独立后台/插件安装包。
- **待真机确认**：iPhone Safari / PWA、iOS App（`WKWebView`）与 Android Chrome 实机软键盘与 16px 输入防缩放、`--mindfs-safe-area-bottom` 键盘弹起清零与收起恢复、320px 实机观感、以及经 Relay 入口访问实测。

## 开大会裁决弹窗显示未确认成员（2026-11-28）

- 根因：`MeetingDecisions.tsx` 头部统计未计入 `unconfirmed`，且可采纳选项列表只保留 `position?.quote` 非空的立场（后端 `validateMeetingDecisions` 仅允许采纳带原话的立场），导致 3 成员会议里「未确认」且无有效原话的成员（如 `引文与正文不匹配`、`本轮未对该版本表态`、`成员漏答此条`）在裁决弹窗里被过滤掉，仅看到 2 家。
- 改动：
  - `runtime/web/src/components/collab/MeetingDecisions.tsx`：头部副标题补齐 `N 未确认`；将未被可采纳选项覆盖的成员（含无有效原话的未确认成员，以及单议题下的未确认成员）展示为只读状态卡（`.decision-option--readonly`），显示成员名、「未确认」标签、「无有效原话 · 不可采纳」说明及具体 `issue`，并提供「展开理由和出处」查看检查内容与出处；可采纳卡片有 `issue` 时同样展示。
  - `runtime/web/src/components/collab/MeetingPane.css`：新增 `.decision-option--readonly`、`.decision-readonly-mark`、`.decision-option-issue` 样式，并将 `.decision-more` 触控高度提升至 `36px`。
- 验证：`npx tsc --noEmit`、`npx vite build`、`node --test tests/collab-meeting.test.mjs`（新增 3 成员 2 同意 + 1 未确认 390px 手机断言）与 390px 截图核对通过；尚未重新打包安装。

## 0.1.69-local.3 本机测试包与本地升级（2026-11-28）

- 构建：`LOCAL_AI_AGENT_VERSION=0.1.69-local.3 node scripts/package-standalone.mjs macos-arm64`（含 `tsc --noEmit` 与 `vite build`）。`verify-release-assets.mjs build/standalone/0.1.69-local.3 0.1.69-local.3 --targets macos-arm64 --skip-build-info` 全部 6 附件通过（305 网页文件、零 `/mindfs-assets/`，包内含 `mindfs-confirm-dialog` 与 `remote-phone-group-head` 样式）。
- 迁移与 Go：隔离 `HOME`/`IDE_AGENT_DATA_DIR`/`IDE_AGENT_REMOTE_HOST_DIR`/`MINDFS_AGENTS_CONFIG` 后 `go test ./server/internal/kanban -count=1`、`go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1`、`go test ./server/internal/agent/acp/... ./server/internal/turndiff/... ./server/internal/collab/... ./server/internal/api/usecase/...`、`TestFrontendAssetsStayWithBackend` 与 `go vet` 全部通过。
- 隔离安装：`node scripts/standalone/verify-package-install.mjs build/standalone/0.1.69-local.3/local-ai-agent-0.1.69-local.3-macos-arm64.tar.gz` 在临时 HOME 4/4 通过。
- 回滚源：已装的 `0.1.69-local.2` 构建（`build/standalone/0.1.69-local.2/`），程序与网页逐字节一致；`upgrade.py --check` 预检通过（`0.1.69-local.2` @ `http://127.0.0.1:7441`，10 个项目，Relay bound=True connected=True）。
- 升级：经独立 launchd 任务 `dev.ideaagent.standalone-upgrade-0169-local3` 排程（15 秒后开始，失败自动回滚到 `0.1.69-local.2`）。**结果以 `build/reports/standalone-0.1.69-local.3-live-upgrade/result.txt` 为准。**

## 删除二次确认与关联文件清理（2026-11-28）

- 改动：
  - 前端新增 `runtime/web/src/components/ConfirmDialog.tsx`（及 `index.css` 样式），使用原生 `<dialog>.showModal()` 置顶渲染，适配全主题。单聊手机抽屉（`PhoneSessionDrawerList.tsx`）与多 Agent 侧栏（`CollabShell.tsx`、`CollabRunList.tsx`）点击 `×` 时均先弹窗二次确认，提示将同步清理关联文件，取消保留、确认执行删除；开大会转入快速实现运行中同样隐藏删除按钮。
  - 后端 `runtime/server/internal/turndiff/artifact.go` 新增 `DeleteSessionArtifacts`，并在 `usecase.Service.DeleteSession` 中删除已删会话及子会话对应的 `.mindfs/turn-diffs/<snapshotID>/` 快照目录（校验 ID 且不追踪符号链接）。
  - 后端 `runtime/server/internal/collab/handoff_docs.go` 新增 `RemoveRunDir`（校验安全目录并无符号链接追踪整树移除 `.mindfs/runs/<runID>/`，覆盖非白名单子目录与点文件）；`collab.Service.DeleteRun` 清理全部 `1..run.Round` 轮次阶段会话并传递 `RemoveRunDir` 错误；`deleteMeeting` 移除 `!turn.At.IsZero()` 跳过条件，清理所有发言会话并整树移除 `.mindfs/runs/<runID>/`。
  - 手机端操作体验专项优化（`PhoneSheet.tsx`、`RemotePhoneShell.tsx`、`remotePhone.css`、`CollabShell.tsx`、`CollabShell.css`、`index.css`）：双端抽屉支持左滑关闭手势、打开抽屉自动收起输入法键盘、单聊搜索框提供 36×36 一键清空按钮、抽屉列表底部避让 Home Indicator 安全区；统一放大手机端触控热区（新建按钮 ≥44px、筛选胶囊/删除/加载更多/全局模板按钮 ≥36px、项目头 ≥40px、确认弹窗按钮手机下等宽 44px）。
- 验证：
  - 隔离环境 `go test -race -count=1 ./server/internal/turndiff ./server/internal/collab ./server/internal/api/usecase ./server/internal/kanban`、`go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1`、`go vet` 全部通过（含新增 `TestDeleteSessionArtifactsDeletesMatchingOnly`、`TestRemoveRunDirDeletesAllSubdirsAndRejectsSymlinks`、`TestDeleteRunCleansRunDirectoryAndAllRoundStageSessions` 及 `TestDeleteSessionDeletesSubSessionTree` 快照清理断言）。
  - `npx tsc --noEmit`、`npx vite build`、`remote-phone.test.mjs`（6/6）、`collab-quick-mode.test.mjs`、`collab-meeting.test.mjs` 全部通过（覆盖取消不删与确认删除的二次确认流程）。
  - 390×700 视口 Playwright 截图核对确认弹窗深色与浅色外观。
- 待验证：尚未重新打包安装，装包后真实删除单聊会话与多 Agent 协作记录的磁盘文件清理及真机交互待确认。

## 手机端单聊会话抽屉对齐多 Agent（2026-11-28）

- 改动：
  - 新增 `runtime/web/src/components/remoteui/PhoneSessionDrawerList.tsx`：按项目分组渲染单聊会话（当前项目置顶并带「当前」标签、待处理数角标、总数、折叠箭头、左侧缩进竖线、超 6 条折叠「还有 N 条」并支持触发服务端分页、空非当前项目不占位、当前项目无记录/无筛选命中明确提示、非运行中会话提供删除按钮）。
  - 更新 `runtime/web/src/layout/RemotePhoneShell.tsx` 与 `runtime/web/src/layout/remotePhone.css`：左侧 `PhoneSheet` 抽屉顶部改为固定控件区（「＋ 新建会话」、`全部 / 待处理 / 进行中` 筛选胶囊、搜索框），下方独立滚动分组列表，移除底部「全部会话」按钮；样式使用主题变量和 `color-mix`，适配浅色、深色、草地、苔藓与跟随系统外观。
  - 更新 `runtime/web/src/App.tsx`、`runtime/web/src/app/workbench/useSessionSidebarModel.tsx`、`runtime/web/src/app/workbench/useAppBootstrap.ts`：透传 `onNewSession`、`onDeleteSession`、`onLoadMoreProject`，修正当前项目 `totalCount` 统计，并让手机端在 `bootstrapState.phase === "ready"` 时与多项目开关同样触发 `loadMultiProjectSessionGroups`。
  - 新增中英文 i18n 文案（`remote.phone.filterAll/filterWait/filterWork/currentProject/moreItems/waitingCount/projectNoSessions/projectNoFilteredSessions`）。
- 验证：
  - `npx tsc --noEmit` 通过；`npx vite build` 生产构建通过。
  - `node --test tests/remote-phone.test.mjs` 6/6 通过（更新旧扁平列表与「全部会话」断言，新增按项目分组、无「全部会话」、筛选、折叠、跨项目搜索切换、新建会话、非运行项删除与 6 条折叠回归）。
  - `node --test tests/remote-design.test.mjs tests/remote-entry-build.test.mjs tests/session-project-hierarchy.test.mjs tests/action-queue.test.mjs` 19/19 通过。
  - 390×700 视口 Playwright 截图核对浅色、深色、草地、苔藓四个主题，确认无遮挡、无文字低对比度或底色异常。
- 待验证：尚未重新打独立后台包安装到本机；装包后真实手机多项目数据、跨项目加载更多与真机交互待确认。

## 0.1.69-local.1 本机测试包与本地升级（2026-11-27）

- 构建：`LOCAL_AI_AGENT_VERSION=0.1.69-local.1 node scripts/package-standalone.mjs macos-arm64`（含类型检查与网页构建）。包内程序 arm64、网页 305 文件、零 `/mindfs-assets/`，tar.gz、.sh、install.sh 校验和均 OK。
- 迁移与 Go：隔离 `IDE_AGENT_DATA_DIR`、`IDE_AGENT_REMOTE_HOST_DIR`、`MINDFS_AGENTS_CONFIG` 后 `go test ./server/internal/kanban -count=1`、`go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1`、`go test ./server/internal/agent/acp/... -count=1`、`go vet ./server/cmd/... ./server/internal/agent/acp/...` 通过。日志 `build/reports/standalone-0.1.69-local.1-live-upgrade/go-tests.log`。
- 隔离安装：`node scripts/standalone/verify-package-install.mjs <tar.gz>` 在临时 HOME 通过，未碰已装服务。
- 回滚源：`gh release download standalone-v0.1.68` 取公开 macOS arm64 包，解压到 `build/standalone/0.1.68/`；程序 SHA-256 以 `905f03f0` 开头，与 `~/Applications/LocalAIAgent/local-ai-agent` 一致，网页目录 `diff -r` 无差异。
- 升级：`upgrade.py`（改自 0.1.66-local.20 版）经独立 launchd 任务排程，先预检、再安装、校验程序/协作模板接口/网页资源/Relay 状态，失败回滚到 0.1.68。预检（`--check`）已通过。**结果以同目录 `result.txt` 为准。**
- 网页测试：417 项中 413 通过；`document-preview`、`plugin-trust` 为 Node 22.9 无法加载 `.ts`（与改动无关），`idea-chrome` 全量时失败一次、单独 23 项全过，原因未查。

## 独立后台 0.1.41 正式发布（2026-11-18）

用户确认 macOS 测试版可用后，将同一标签转为[正式版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.41)。沿用 macOS 两架构的原附件，从相同干净提交 `e9890f8` 补齐 Linux、Windows 和在线入口。24 个附件逐字节比对与 SHA-256 通过；包内脚本、文件架构、305 个网页资源及自解压归档均通过。Kanban 旧库全量和迁移竞态复跑通过。

Linux ARM64 和 x64 在隔离 Alpine 容器验证新装、升级、故障后恢复原端口和文件。公开固定入口在 Linux ARM64 容器和临时 macOS HOME 下显式安装 0.1.41 通过。Windows x64 的最终包在真实 Windows PowerShell 5.1 验证首次安装、计划任务注册、升级与故障恢复。Windows 下载工作流验证实际公开包和 SHA-256。Windows ARM64 核对了架构、归档和相同的包内脚本。[Windows 安装包 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44326559566) · [公开下载 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44327017495)

源码快进合入 `main`，默认安装版本通过 `689383d` 升为 0.1.41。公开入口连续返回新默认版本后，下架 0.1.39 和 0.1.40，保留源码标签。仓库 latest 仍指向插件 v0.1.27。验证记录在 `build/reports/release41/`。

# Linux 安装后显示绑定链接（2026-11-18）

Linux 包内安装脚本在后台启动成功后调用已安装程序的 `-bind`。新节点的绑定 URL 是终端最后一行，已有绑定显示节点 URL 与状态。延迟启动跳过绑定。单独的绑定步骤失败时仍保留安装成功状态，并输出原始错误和带实际路径的重试命令。

Debian 13 ARM64 隔离 Relay 验证了新装显示 URL、等待确认时再次查询取得相同链接、完成绑定后重装显示原地址、暂停节点保持暂停、延迟安装与禁用 Relay 的行为。第一次验证遇到 systemd 拒绝安装路径中的单引号；修复 ExecStart 的可执行文件启动方式，并支持重装时替换先前无法加载的 unit。包含单引号的路径与从 0.1.37 原位升级均已通过最终包验证。

正式构建提交 `b3f823e`。旧库全量和迁移 race 通过；两个 Linux 架构的 305 个网页资源、程序版本、源码提交、10 个公开附件及固定入口显式选版下载均已校验。默认正式版仍为 0.1.35。记录在 `build/reports/release38-linux/`。

## 安装代码审查（2026-11-18）

用户在 Linux 真机确认 0.1.38 自启动。审查的 7 项问题已在源码修复，每项先写能复现的用例，确认在旧代码上失败再修；未打包、未发布。

| 问题 | 修复 | 验证（隔离目录/临时 HOME） |
|---|---|---|
| 升级中途失败，旧后台不再启动；复制中途失败还会留下半个安装 | `install.sh`、`install.ps1` 先把新文件复制到 `.upgrade` 暂存，成功后逐项移动到位；失败时清理暂存并用安装目录里的程序重新启动后台 | Shell 用例在旧脚本上失败、新脚本通过；macOS 与 Linux busybox `sh` 复现“缺文件→旧网页和程序不变、调用序列 `-stop -stop-core -no-browser`”；PowerShell 7.4.6（macOS）同样通过 |
| 首次安装注册失败后再装提示“已安装” | `-install` 在服务注册成功后才写安装记录；延迟启动的首次安装失败时脚本删除刚复制的程序 | macOS 用例（`~/Library` 为文件时注册失败，无安装记录）；Shell 与 PowerShell 失败后重试用例 |
| Linux 重装丢失上次保存的代理和 API Key | 重装时环境里缺少的变量沿用环境文件中的旧值，环境里有的以新值为准 | Linux ARM64 容器内运行 `TestLinuxServiceReinstallKeepsSavedEnvironment` |
| 新增：安装记录不再先创建数据目录，Linux 首次安装写环境文件会失败 | 写环境文件前先创建数据目录 | Linux ARM64 容器内 `TestLinuxServiceFirstInstallCreatesDataDirectory` |
| macOS/Windows 升级后 `-no-browser` 覆盖已保存的网关参数（如 `-no-relayer`） | 无命令行覆盖项的普通启动沿用已注册的参数，三个平台一致 | macOS 通过真实 CLI 与 launchd（临时 HOME）的 `TestPlainStartKeepsSavedGatewayArguments`，旧代码失败；Windows 仅编译与 vet 通过 |
| Windows 下载脚本清理临时目录失败会盖掉真正的安装错误 | 清理改为 `-ErrorAction SilentlyContinue` | 源码改动，未单独复现 |
| `-Prefix` 以反斜杠结尾可绕过用户目录保护；插件读安装日志遇非 UTF-8 字节会抛解码异常 | 比较前去掉末尾反斜杠；日志按替换字符解码（`installLogTail`） | 日志用例已加并通过；反斜杠只改源码，macOS 上的 PowerShell 不识别 `\` 路径，未单独复现 |

回归：Go `cmd`、`backend`、`remotehost` 包通过，Windows 与 Linux 交叉 vet 干净；`scripts/standalone` 下 Shell、PowerShell 和延迟安装用例共 12 项通过；Kotlin `StandaloneInstallerTest` 通过。

**未验证**：Windows PowerShell 5.1 没有运行过修改后的 `install.ps1` 和 `download.ps1`，按 AGENTS.md 在真实 5.1 验证前不得替换公开附件。Linux 真机 systemd 没有复跑修改后的环境文件与暂存逻辑。没有生成安装包，修复内容不在任何已发布版本里。`StandaloneRelease.kt` 取“全部 Release 中最高版本”，Linux 预发布 0.1.36 至 0.1.38 会被 Linux 上的插件视为可更新版本，而脚本默认仍是 0.1.35，是否保留待用户决定，本轮没有改。

## 独立后台 0.1.39 正式发布（2026-11-18）

三个平台统一升到 0.1.39，包含安装审查的全部修复，已作为[正式版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.39)发布，标签指向提交 `a37b956`。`scripts/standalone/version.txt` 改为 0.1.39，两条固定安装命令不指定版本时默认安装 0.1.39；仓库的 latest 标记仍留给插件发布 v0.1.27，既有 Windows 工作流依赖它。随后按用户要求只保留这一个独立后台发布：0.1.35 至 0.1.38 的 Release 已下架，发布前的元数据快照在 `build/reports/release39-withdraw/`，Git 源码标签保留。0.1.39 的发布说明写明了 macOS、Linux、Windows 的安装、升级、Linux 绑定和手动安装方式。公开包从该提交的独立克隆构建，程序构建信息为 `vcs.modified=false`。先前工作区构建的本地测试包作废。

| 包 | SHA-256 |
|---|---|
| `local-ai-agent-0.1.39-linux-amd64.tar.gz` | `94d87b1c350a56eed385ddff43a8fecfec410463bc60165366789cc2520aaa72` |
| `local-ai-agent-0.1.39-linux-arm64.tar.gz` | `3aa72223264a8a3a28398df4781c9c8b6126ca4b995ca4e93aaad6e0762ea158` |
| `local-ai-agent-0.1.39-windows-amd64.zip` | `5710b0fab41364b3db843f993cc377b729424970e06d10b4cb7f775afbe183e9` |
| `local-ai-agent-0.1.39-windows-arm64.zip` | `49f091149c15e6d5d501d7fc0a71e103249d926fd2686388a008ed4e46ff7ef6` |
| `local-ai-agent-0.1.39-macos-arm64.tar.gz` | `9d4df228e4cb8648988e18ebbe448057e665fc3972c075de9f00c165d1710a8b` |
| `local-ai-agent-0.1.39-macos-amd64.tar.gz` | `866e9b22af4750517e811f3a4636e436be1916bfaa9bcfd933c0ace2ce785d36` |

**核对**：24 个公开附件匿名重新下载，与构建产物逐字节一致，12 个校验文件通过；架构、包内脚本与源码一致、PowerShell 脚本 BOM、305 个网页文件、无 `/mindfs-assets/` 引用、四个自解压安装器内嵌归档均已检查；公开的 `download.ps1` 与源码一致。

**Windows PowerShell 5.1（GitHub Actions，windows-latest）**：新增 `Windows standalone package` 工作流和 `scripts/standalone/verify-windows-standalone-package.ps1`，下载草稿发布中的 Windows x64 包并核对 SHA-256，在 5.1 下用真实 `local-ai-agent.exe` 运行包内 `install.ps1`：首次安装、计划任务注册、重复首装被拒、`-Prefix` 以反斜杠结尾的用户目录被拒、升级后服务运行、缺文件的升级失败后恢复原服务且无暂存残留，全部通过。既有 `Windows installer` 工作流在同一提交上通过（5.1 下验证 `download.ps1` 与真实下载）。

**公开入口端到端**：macOS arm64 通过固定在线入口 `--version 0.1.39` 在临时 HOME 新装并再次升级，端口不变，注销后 launchd 无遗留。macOS、Linux 失败升级恢复此前分别在临时 HOME 和 Alpine 容器验证。

**未验证**：真实 Windows 机器上的登录自启（CI 只验证了任务注册与服务启动）和 Windows ARM64、macOS amd64、Linux amd64 的实际运行（只核对了架构）；Linux 真机 systemd 没有用 0.1.39 复跑开机自启。插件检测升级取所有发布中的最高版本，Linux 预发布 0.1.36 至 0.1.38 也会被当作可更新版本，是否改成只取正式版仍待决定。

# Linux 服务器开机自启（2026-11-18）

源码提交 `7f18b85`，Linux 0.1.37 预发布。root 安装使用系统级 systemd，普通用户使用用户服务与 lingering。二者分别托管 Core 与网关，异常退出后独立恢复。普通用户缺少 lingering 授权时输出管理员命令。未运行 systemd 时安装器说明状态并继续原有后台启动。

Debian 13 ARM64 隔离虚拟机用正式 0.1.36 包绑定本地测试 Relay，再用最终 0.1.37 包原位升级，保留路径和端口。关机再开机后，普通用户状态为 lingering，四个服务均为 enabled、active。测试 Relay 在新 boot ID 收到原节点 WebSocket，随后查询显示 connected。还验证了终止 Core 或网关后各自恢复、手动停止保持停止、重启与重复安装保留参数、注销清理注册，以及挂载命名空间隔离下的无 systemd 后台启动。第一次核对无人登录时，测试误将 systemd manager 会话当作用户登录，随后检查 logind 的 State=lingering，确认没有交互登录。

后台与 CLI 回归、旧库全量与迁移 race、网页类型检查、生产构建通过。干净 checkout 交叉编译两种架构，核对 ELF、版本、源码提交、配置与每包 305 个网页文件；10 个公开附件匿名下载，逐项核对 SHA-256。固定入口显式指定版本在两个模拟架构完成下载校验；ARM64 最终包另在上述真实 Linux 虚拟机安装运行。证据位于 `build/reports/linux-service/` 和 `build/reports/release37-linux/`。

# Linux 独立后台 0.1.36 测试版（2026-11-18）

基于源码提交 `a2929f3` 从干净 checkout 交叉构建 Linux amd64 与 arm64。旧库 Kanban 全量及迁移 race、Go API 全量与配置导入导出专项 race、网页类型检查及生产构建通过。解包核对 ELF 架构、嵌入版本、Go 源码提交、安装器、Agent 定义，以及两个包各 305 个网页文件。单文件安装器内嵌 tar.gz 与公开压缩包一致。

[预发布](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.36) 的 10 个附件匿名下载 HTTP 200，逐项比对本地和 GitHub SHA-256。固定在线安装入口指定 0.1.36 后在两个模拟 Linux 架构下完成真实下载、校验和解包，安装步骤由测试桩接管。默认正式版仍为 0.1.35，真实 Linux 安装与功能验收待用户测试。验证记录位于 `build/reports/release36-linux/`。

# 导入 Agent 备份后直接切换（2026-11-18）

## 按 Agent 导出当前配置（2026-11-18）

- 文件侧栏提供「导出 Agent 配置」和「导入 Agent 配置」。导出页只列出已安装的 Agent，支持多选。只有一个时默认选中，多个时由用户选择。下载完成关闭导出页。
- 后端读取选中 Agent 的当前文件和该 Agent 的环境配置。Codex 支持 config.toml、auth.json、配置引用的供应商密钥变量、环境请求头，以及本机 CODEX_HOME。所有条目使用已有 v1 归档格式。没有可导出内容时指明 Agent，整次请求不生成残缺文件。旧版分类导出接口和归档导入仍可使用。
- Go API 全量、导入导出 race、前端类型和生产构建通过。390 px Chromium 通过两个隔离 Core 及项目路径转发实测多选 Codex 和 Claude、下载一个 JSON、导入并切换，核对目标配置及测试凭据；单 Agent 预选、空归档报错通过。证据位于 `build/reports/current-agent-export/`。
- 默认 WebKit 在本机项目转发测试中勾选 Agent 超时。关闭 Service Worker 后，多选导出、导入、切换及凭据核对通过。手机 Safari 默认环境仍待验收。
- 全量前端回归 327/331 通过，失败项在 HEAD 基线上复现，涉及会话滚动测试及远程入口测试临时目录中的 favicon.svg。首次运行缺少 Playwright Chromium headless shell，补齐后重新执行。当前改动尚未打包发布。

用户报告目标节点导入成功后「暂无可切换配置」。用 0.1.35 最终包复现空备份归档导出和导入均返回成功，以及非空 Codex 备份导入后在 Claude 切换页为空。切换接口按 Agent 查询。本次证据来自隔离归档，用户原文件内容待核对。

导入成功返回实际备份的名称、ID 和所属 Agent。页面可直接打开对应 Agent 的切换页并预选备份，缺少该 Agent 时显示安装提示。导入的备份在用户确认切换后才写入配置文件。无备份可导出或文件只有空备份时显示明确提示。

窄屏 Chromium 经项目路径转发连接两个隔离 Core，确认真实备份导入后能直接选中，完成切换后目标配置文件与环境变量均已写入。目标缺少 Agent 和空归档场景通过。Go API 全量与导入导出竞态、前端类型与生产构建、相邻浏览器回归通过。记录在 `build/reports/config-transfer-backups/`，源码待发版。

# 独立后台 0.1.35 正式发布（2026-11-18）

从干净的源码提交 `85bbb41` 构建 macOS、Windows 和 Linux 的 x64 与 ARM64。24 个公开附件重新下载返回 HTTP 200，逐项核对包内资源、SHA-256 与 GitHub 摘要。固定安装入口在六个平台拉取并校验 0.1.35，安装环节由隔离桩接管。现有插件与网页的更新检查均找到 0.1.35。

Go API、Core 与 Relay 相关回归、旧库全量与迁移竞态、前端和安装器测试通过。最终 Mac ARM64 包在本地和转发入口各核对 87 项实际网页资源，窄屏 Chromium 使用两个隔离后台验证实际导出、导入、取消和确认覆盖。

标签推送触发的自动验证曾尝试下载尚未公开的 0.1.35，返回 404。正式候选流程核对 Windows 双架构包、x64 程序版本和公开 0.1.34 安装下载，发布后真实 Windows PowerShell 5.1 下载并验证 0.1.35。两次验证均通过。[候选验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44288729185) [公开验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44288991565)

0.1.34 Release 已下架，抽查原下载地址返回 404。发布后重新核对网页与现有插件的更新发现。证据位于 `build/reports/release35/`。

# Agent 配置导出与导入（2026-11-18）

复用 MindFS `060f507` 的对话框、`mindfs-user-config` v1 格式及文件写入与回滚流程。文件侧栏可导出和导入 Agent 配置备份、API 供应商资料、API Key、自定义 Agent 和 Shell。API Key 和自定义命令由用户主动勾选。MindFS 归档可选择其中的 Agent 相关配置。

无重复时直接写入，有已有项时先返回是否需要覆盖确认。确认后合并新配置并覆盖匹配项，取消时不会发送第二次写入请求。导入的 Agent 备份可在「Agent 配置切换」中使用，配置文件目的地按目标用户的主目录解析，切换前显示目标路径供确认。自定义 Agent 和 Shell 导入后重启后台生效。

Go API 全量、配置导入导出竞态回归、前端类型检查和生产构建通过。配置回归覆盖无重复直接导入、确认前零写入、确认后覆盖、无关供应商保留、备份路径迁移和选择使用。已随独立后台 0.1.35 发布。

两个隔离 Core 经过带项目路径的本机转发，验证实际 JSON 下载、上传、无重复直接导入、取消和确认覆盖。桌面与 390 px 窄屏 Chromium 通过，窄屏 WebKit 关闭 Service Worker 后通过。WebKit 默认开启 Service Worker 时导出 POST 中断，HTTP 和 HTTPS 隔离入口均复现，线上 Safari 待验证。证据位于 `build/reports/config-transfer/`。

# 独立后台 0.1.34 正式发布（2026-11-18）

按用户要求，固定 macOS/Linux 与 Windows PowerShell 在线安装命令。每次发版提升独立版本并构建六平台。新版本公开下载与升级验证通过后下架旧独立 Release。

此前 Windows `irm | iex` 接收到 BOM 字符，导致 PowerShell 解析参数声明失败。固定地址现返回 ASCII 入口，入口读入并移除下载器文本开头的 BOM，再执行原下载器。下载器保留原字节及 UTF-8 BOM，正式插件 JAR 内脚本与其逐字节一致。Gradle 资源配置验证通过。未替换正式插件的六项附件。

独立后台 0.1.34 发布标签指向 `f20e70b`，包含 Linux `-bind`。六平台 24 个公开附件 HTTP 200，下载字节、SHA-256 与 GitHub 摘要一致。旧库全量与迁移 race、Go CLI/API/Relay、前端 17 项及安装脚本 10 项回归通过。Mac ARM64 包隔离启动后，本地和转发入口各 87 个网页资源与包内字节一致。真实 Windows PowerShell 5.1 候选及发布后验证通过，最终 x64 程序返回 0.1.34，公开 Windows 归档摘要通过。候选绑定链接状态在隔离 Relay 验证，Linux 实机绑定待验收。

发布后两条固定入口针对六个平台选择并校验 0.1.34，安装最后一步使用测试桩。已有插件和网页更新选择 0.1.34。候选分支自动 CI 在 0.1.34 尚未公开时下载遇到 404，采用已公开 0.1.33 验证候选下载链路，公开后 0.1.34 复核通过。验证记录见 [Windows 5.1 候选](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44265385924) 和 [发布后复核](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44265830885)。

旧独立后台 0.1.27、0.1.30、0.1.31、0.1.32、0.1.33 的 5 个 Release 已下架，原 Release API 和抽检附件下载均返回 404。Git 源码标签保留。发布前后快照、附件摘要和固定入口证据位于 `build/reports/release34/`。

# Linux 远程绑定命令（2026-11-18）

在独立后台增加 `-bind`。命令通过现有本地网关控制接口查询绑定状态。首次发起绑定后输出 Relay 登录地址并退出，网关继续接收确认。再次运行复用待确认链接，已绑定时显示节点名称、地址和连接状态。Linux 安装后打印带实际路径的可复制命令。独立后台尚未运行时，命令提示先启动。

隔离服务配合模拟 Relay 验证首次输出链接、重复查询、授权后 WebSocket 上线、节点地址和暂停状态。安装器回归通过。首次测试运行缺少 `pwsh`，加入本机便携 PowerShell 后 8 项全部通过。用 Linux 分支安装桩核对自定义目录含空格、引号和美元符时可直接复制命令。Linux x64 和 ARM64 交叉编译通过。记录位于 `build/reports/standalone-bind/`，尚未生成或发布安装包。

# Linux 独立后台 0.1.33 补发（2026-11-18）

从发布标签 `fdcc1a4` 的独立 checkout 构建 Linux amd64 和 arm64。首次 linked worktree 构建缺少 Go VCS 元数据，改用完整 checkout 重打，两个 ELF 均记录正确提交和 `vcs.modified=false`。解包核对架构、版本、各 305 个网页文件、安装脚本和 SHA-256。单文件安装器的内嵌归档与对应压缩包逐字节一致。

旧库全量及迁移 race、API、Agent、独立后台 CLI、前端类型检查和远程入口浏览器回归通过。Linux 实机安装待验收。GitHub 新增 10 项附件均匿名下载 HTTP 200，字节与本地和 GitHub 摘要一致。原有 Windows 两项附件 ID 和摘要一致。更新检测在 Linux 双架构均选中 0.1.33，固定在线安装入口的默认版本仍为 0.1.33。验证记录位于 `build/reports/release33-linux/`。

# 独立后台无响应时从 IDEA 切回内置（2026-11-18）

IDEA 启动或重新连接本地聊天失败后，仅在独立数据进程仍独占数据且本地状态探测遇到网络错误时显示原生“切换到内置模式”。认证失败、仅远程入口中断、陈旧的连接文件或其他内置项目的共享锁不会触发这个按钮。检查与恢复命令由插件自带的程序执行，无需更新用户的独立安装。

点击保存一次恢复请求并重启 IDEA；沿用原有的多实例切换锁，最后一个旧 IDEA 退出之后才执行。先关闭远程入口，再关闭数据进程；如果已注册的进程无响应，调用本机服务管理器停止它，等待数据占用释放。关不掉时显示关闭失败，安装记录与项目数据保留。首次 macOS 隔离测试发现服务注销返回后进程尚未退出，改为等待原数据锁释放后复测通过。

插件回归 97 项通过、4 项受现有 Windows/升级运行时环境限制跳过。已验证原生按钮点击后以内置后台打开同一项目并完成本地认证、另一个 IDEA 持有租约时推迟处理，以及仅远程故障时仍可聊天。Go 启动器和后台模块测试通过，覆盖认证错误、陈旧记录、共享及独占写入和停止失败。macOS 隔离冻结旧版 0.1.32 的数据进程后，插件随包程序识别故障，关闭数据与远程入口两项登录服务，逐字节保留独立安装记录，并以内置模式打开项目（HTTP 303 完成本地登录）；Windows x64 启动器已交叉编译，Windows 实机故障恢复待验收。证据在 `build/reports/embedded-recovery/`。本轮只交付源码，无新安装包或 Release。

# Windows x64 本地包 0.1.33 / 0.1.27（2026-11-18）

按用户要求独立后台升至 0.1.33，插件保持 0.1.27，生成 Windows amd64 本地包供手工替换。证据目录 `build/reports/release33/`。未发布 GitHub、提交推送或安装/重启用户实际服务。

| 产物 | SHA-256 |
| --- | --- |
| `build/standalone/0.1.33/local-ai-agent-0.1.33-windows-amd64.zip` | `c2de7bebf408b23f5f6c0ed14eda2e883a98e9db105420c451317b8e403aa21d` |
| `build/local-packages/idea-ai-agent-0.1.27-windows-amd64.zip` | `d790d5f46c2db4913cc2093342e158364f4f2bc963048d20a669fd930365391b` |

插件通过 `node scripts/package-plugin.mjs local win --version 0.1.27 --verify` 构建。独立包按现有打包布局以版本链接参数构建 EXE，Windows 缺 zip 命令，因此用 `package-windows.py` 归档；在插件构建后重新复制同一 dist。`verify-packages.py` 从最终 ZIP 解出并检查 PE 架构、EXE/JAR 版本、安装器源码/BOM、305 个网页文件。临时隔离启动最终程序，Core PID 37048 → 44280、令牌改变，网关地址及项目身份保留；独立 Core、独立网关、转发、插件内置本地四入口各 305 个 HTTP 资源与包内字节一致。报告 `package-verification.json`。

Agent 全量（含模拟旧版本升级）、SDK、backend、CLI 重启生命周期/停止失败回归通过。kanban 全量与 `TestTaskStoreSnapshotMigration` race 两项门禁通过。前端定向回归、类型检查和生产构建通过。Gradle 测试共100项，98通过、2项运行时升级条件跳过，0失败；`kotlin-summary.json` 保留具体跳过名称。实际 IDEA 多项目重连与真实 Codex 模型显示待用户安装验收。

API `TestApprovalTerminalEventsUpdateTaskWaitingWithoutHidingOtherQuestions` 在功能断言结束后因 SQLite 文件未关闭导致临时目录清理失败；app `TestLocalCLITokenStoreWritesSinglePrivateFile` 因 Windows 返回0666而非Unix0600失败。两项均用 HEAD 源码 overlay 复现，日志 `api-baseline-cleanup.log`、`app-baseline-permission.log`；其余 API/app 测试通过，未记为全量通过。

最终插件 ZIP 经真实 Windows PowerShell 5.1.26100.9818 验证脚本字节及 UTF-8 BOM，下载公开0.1.32并验证摘要成功；默认及ANSI936跳转回归2/2通过（`windows51-final-plugin.log`）。0.1.33仅在本地，未把公开0.1.32下载记为0.1.33线上验证。补充下载回归在5.1/7及两种读取方式共4项通过。安装组合初轮因缺少sh/which/zip失败；使用构建目录内基于Windows tar的zip工具后，5.1暴露显式空 `PROCESSOR_ARCHITEW6432` 会清空架构值的问题。测试改为省略该变量，保留ARM64场景显式赋值；再为测试子进程指定原生5.1模块目录，解决混用PowerShell7模块路径导致Get-FileHash不可用。最终Windows安装回归2/2通过、无跳过，覆盖版本重新读取、x64/ARM64选择、摘要失败、DeferStart与安装失败传播（包安装步骤用临时桩）。Shell三项未在本机验证，不计通过；真实计划任务与登录自启不在本轮隔离验证中。

Review: PASS。完整源码修改沿用下述任务基线兼容审查；新增安装测试修正仅恢复原生x64的环境语义，ARM64输入仍在各自用例覆盖。code-simplifier复核无安全简化，未追加重构。测试修正不进入安装包，最终产物字节不受影响。

# 刷新模型自动更新 Codex 进程（2026-11-18）

用户明确要求“刷新模型”自动比较旧版本并重启，不再要求用户额外确认。保留前一项独立后台完整重启修复，模型刷新只替换需要升级的 Codex 运行资源。

SDK 在 initialize 成功后保存 `userAgent`，通过只读方法暴露当前进程身份，不通过新的 `--version` 覆盖这个快照。Pool 在显式 `ProbeOne` 前比较该身份中的版本与配置中的 CLI 版本命令；仅本机版本更新时移除旧 Codex 运行会话并关闭客户端，然后原探测链路创建新客户端、发布模型状态。比较与替换串行处理。其他协议、同版本和较旧的磁盘版本不重启；尚未初始化的客户端由正常探测启动。版本未知、读取失败或关闭失败均返回错误并结束 pending 状态。

原版本检测调用保留失败时返回空字符串的接口行为，新增带错误结果的内部读取函数供刷新使用。模型数据结构、顺序、隐藏标记与默认值映射沿用原逻辑。运行会话释放后，后续对话通过持久化 AgentSessionID 恢复；正在进行的 Codex 对话会被中断，提示已同步。

`model_refresh_test.go` 使用测试程序的隔离子进程模拟 `--version`、initialize、model/list、config/read 和 thread/unsubscribe，启动时固定模型目录。覆盖 0.164.0 → 0.169.1 后自动出现新模型、同版不重启、磁盘较旧不重启、版本不可识别报错、保留其他 Agent、再次刷新不重复关闭新客户端。夹具不调用真实 Codex 或付费模型。

Review: PASS（静态）。以本会话初始干净工作区及已授权的完整重启修改为基线，检查 SDK 身份快照、版本读取、Pool 资源释放、ProbeOne 成功/失败状态和实际会话 AgentSessionID 恢复调用链。0.164.0 → 0.169.1 会替换；同版、磁盘更旧均保留；无法读取版本时返回错误，不报告刷新成功。code-simplifier 检查无进一步安全简化，未追加行为改写。

验证状态：Agent全量（含自动升级模拟协议）、SDK与API探测回归通过，已纳入本地33/27包。API既有Windows清理失败及实际Codex验收边界见本轮打包记录。格式化产生的一处任务外空行清理已恢复。

# 独立后台完整重启（2026-11-18）

现象：配置测试可见 `gpt-6.2-astra`，聊天刷新仍不可见；用户更新 Codex 后，插件“重新启动”未替换旧 app-server。

现场证据：Core PID 42588 自 09:18:25 运行，Codex PID 7608 于 09:18:26 启动，其 code-mode 子进程使用 0.164.0 发布目录。磁盘 codex.exe 的 `--version` 返回 0.169.1，SHA-256 与 0.169.1 daemon 可执行文件一致。用户点击重启后，网关换为 PID 31560（09:48:16），Core 与 Codex PID/启动时间均未变。

根因：`manageStandalone` 调用 `-restart`，CLI 原分支只停止网关；重新启动网关时 `EnsureCore` 发现现有 Core 健康即返回。插件完成事件原先也只通知按钮刷新，不重新读取 Core 地址与令牌。用户已明确要求将“重新启动”改为完整后台重启。

实现：`-restart` 在网关停止后复用 `stopLocalCore`，等待 Core 数据锁释放并卸载登录服务，之后原启动流程创建新 Core/网关。Core 退出通过 `agentPool.CloseAll` 关闭常驻 Agent。Core 停止失败立即返回原错误。`-stop` 仍只停止网关。插件成功事件让所有独立模式项目调用现有 `start()` 重读连接，内置模式保留当前界面；提示说明中断进行中的对话、保留历史记录，完整重启等待上限从仅网关的 25 秒调整为 90 秒。

此前 `resolveProbePool` 隔离改动及对应测试已撤回。当前回归更新 `TestStandaloneProcessLifecycle`：Core PID/令牌改变、旧 WebSocket 关闭、新连接读写已有会话、重复重启、端口和项目数据保留；新增 `TestStandaloneRestartStopsOnCoreFailure` 覆盖网关已停而 Core 停止失败。Kotlin 新增 `reconnectReadsReplacedCoreAddressAndToken`，检查 Core 地址与令牌更换后重读描述文件，保留原项目身份。

Review: PASS（静态）。以任务开始时的干净工作区为基线，核对 `runCLI` 重启/停止/卸载分支、Core 数据锁和 Agent 关闭顺序、插件完成事件及 `LocalRuntime.start` 的地址/令牌重读路径；授权行为变化是重启中断当前对话，停止远程入口仍保留 Core。code-simplifier 复核无进一步安全简化，未追加源码改写。

验证状态：CLI重启生命周期/停止失败、backend与Kotlin重连回归通过；最终独立包隔离实测Core PID/令牌更换且身份保留。两包已构建，旧库迁移及Windows最终包验证通过。实际IDEA多项目及Codex验收待用户替换；app既有Windows权限断言失败见本轮打包记录。

# 独立后台 0.1.32 与 Windows 插件测试包（2026-11-18）

[独立后台 0.1.32](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.32) 的源码标签指向 `4fb3c44`。六平台共 24 个附件经公开地址下载，均与本地产物和 GitHub digest 一致。六个后台程序对应此源码提交，所有包内的 305 个网页文件与本次构建逐一匹配。解包运行 macOS ARM64 后，本地和转发入口各 87 个资源请求成功并匹配包内字节。固定安装脚本与默认版本文件已在线核对，正式 0.1.27 插件发现 Windows 可从 0.1.31 更新到 0.1.32，前端及插件对六个平台均选中 0.1.32。

Windows x64 插件测试包基于已核对 GitHub 摘要的正式 0.1.27 ZIP 替换网页资源。网页目录以外全部 14 个条目的内容及权限一致，JAR 内版本为 0.1.27。测试包 SHA-256 为 `6e3d39277816c222e331873ba8e6aad3318e017096fa5513ed4fada75b3050a4`。正式插件 Release 的六个资产 ID 和摘要均与发布前一致。

旧库全量和迁移 race、API 全量、前端定向 17 项、安装器本机 7 项通过。Windows 测试 ZIP 解包后的网页入口浏览器回归通过。首次 Gradle 离线构建因本机缺少 foojay 插件依赖中止，恢复依赖后插件配置验证通过，Gradle 的 test 任务命中缓存。Windows 实机从 IDE 安装测试包留给用户验收。

发布前候选分支的常规 CI 在新附件尚未公开时请求 0.1.32，得到 404。随后使用[候选工作流](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44211671771)核对最终插件 ZIP、独立后台双架构和 0.1.32 x64 程序，PowerShell 5.1 的公开下载测试使用当时的 0.1.31。发布后的[复核工作流](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44211930569)使用同一插件 ZIP，通过真实 Windows PowerShell 5.1 下载公开 0.1.32 并校验 SHA-256，5.1 与 7 的跳转回归通过。CI 返回的测试 ZIP 与本地交付文件逐字节一致。常规 push CI 查询正式插件时遇到 GitHub API 匿名限流 403，提交 `95c4985` 将元数据查询改为使用工作流凭据，[主分支复跑](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44212139678)通过。完整证据位于 `build/reports/release32/`。

# 远程单文件 HTML 预览（2026-11-18）

远程文件查看器为 `.html`、`.htm` 及 MIME 为 `text/html` 的文本文件显示「源码 / 预览」。完整 UTF-8 文件复用当前内容，分段读取或其他文本编码通过现有项目文件接口读取完整文本。预览在允许执行脚本的独立沙箱中运行内嵌 CSS、SVG 和 JavaScript。返回源码时保留原查看器和滚动位置。

用独立临时项目、真实文件接口和生产网页构建，经本地项目路径转发，打开截图中 7 KiB 的 `pelican-bike.html` 副本。Chromium 与 WebKit 在 430 px 宽度下显示整幅画面，车轮的旋转角度随时间变化，切回源码后保留滚动位置。两个浏览器均在临时副本上完成编辑、保存、退出，预览和磁盘均读到保存的内容，预览中的按钮响应点击。截图和运行记录位于 `build/reports/single-html-preview-{chromium,webkit}.png` 与 `single-html-preview-real.log`。

类型检查、生产构建、网页资源归属 Go 回归通过。远程查看器、文档预览、缓存和生产入口定向测试 17 项通过。新增覆盖单文件零额外请求、内嵌脚本交互、分段文件完整读取、读取错误后重新切换以及跨文件状态。首次自动点击偶发落在刚出现的 iframe 元素上，事件记录显示子页面未收到点击。用例改用键盘激活页内按钮，工具栏仍用真实点击切换。缓存用例曾从仓库根目录执行而找不到源码，按 `runtime/web` 工作目录重跑通过。本轮未生成或发布安装包。

## 远程网页第一批与 macOS 0.1.42 本地测试包

- 远程桌面和平板共用顶栏、两侧开关和会话卡片。Agent 配置、多项目会话和主题沿用原操作，Git、工作树和关联文件移至文件菜单。左右互换后，卡片样式跟随会话栏。对话边框默认使用呼吸效果，根据 Agent 的工作状态亮灭，效果、颜色、速度保存在本机浏览器。
- 产物在 `build/standalone/0.1.42/`。锁定依赖构建当前前端，本地干净克隆 `6fd4e18` 构建 macOS arm64 后台，Go 记录为 `vcs.modified=false`。自解压包内嵌的归档与 tar.gz 相同，SHA-256 校验通过。305 个网页文件随包分发，包内安装脚本与源码逐字节一致。
- 上次隔离验证沿用了基线 Core，返回的是 0.1.41 的入口资源。在独立 HOME、安装目录和服务注册目录重新安装 0.1.41，再直接运行 0.1.42 自解压脚本。安装器找到已有安装目录，两个版本各自返回与包内文件逐字节一致的 JS、CSS、manifest、Service Worker 和图标。同版覆盖升级及故意缺文件后的旧服务恢复均通过。
- Chrome 和 WebKit 在最终安装上打开原项目与会话，验证顶部主题、多项目、项目工具、侧栏收放及互换。`?ide=1` 使用插件入口。普通旧库和 race 迁移测试、后台配套资源测试通过。浏览器日志及安装证据见 `build/reports/standalone-0.1.42-macos-ui/`。
- 前端全量回归使用最终包的静态目录运行，338 项中通过 335 项。两个“回到最新消息／恢复自动跟随”的滚动断言在 0.1.41 基线同样失败，连同父测试共计 3 项。新增的 7 项远程 UI 检查与成品 Relay 节点、项目资源入口检查均通过。
- 本次为第一批本地试用，正式安装入口仍指向 0.1.41。手机新外壳和设备手动指定属于第二批。

### 0.1.42 本机升级

用户授权升级正在使用的 0.1.41。当前 Codex 进程由独立后台 Core 启动，Core 重启时会断开本轮连接。由 macOS 后台任务在短暂延迟后执行同一份已验证的安装器，并独立验证版本、原本地地址、项目目录和网页资源。升级或启动验证失败时尝试恢复 0.1.41。实际完成状态与安装日志记录在 `build/reports/standalone-0.1.42-live-upgrade/`。

实际本机验证通过。安装器完成 0.1.41 → 0.1.42，原地址 `http://127.0.0.1:7441` 继续提供 7 个原有项目，入口 JS、CSS 和 Service Worker 与包内字节一致。launchd 在成功后重新调度临时任务，旧版本预检阻止了再次安装。已卸载该临时任务并核对 0.1.42 仍在运行。

### 0.1.43 短窗口和远程布局

0.1.42 的对话面板使用独立的浅色阶，外壳按照 `100dvh` 计算高度，文件菜单未限制高度。在 1060 × 530 的窗口中复现了菜单伸到 839 px。0.1.43 统一三栏基础底色，使用应用同步的可见视口高度，底部留出 4 px 或底部安全区。文件菜单按打开位置限制高度，支持菜单内滚动和键盘 End 到最后一项。

前端类型检查和 17 项相关浏览器测试通过。Chrome 和 WebKit 从实际安装的 0.1.43 验证 1060 × 530 下菜单最后一项可达，对话底边在视口内，模拟 Agent 工作时底边存在发光像素。最终包校验及 0.1.42 → 0.1.43 隔离升级、同版升级、缺文件恢复、Relay 路径回归和旧库迁移测试通过。证据见 `build/reports/standalone-0.1.43-macos-ui/`。本机运行的 0.1.42 与正式入口 0.1.41 保持当前状态。

用户已授权本机从 0.1.42 切换到 0.1.43。使用 `RunAtLoad=true`、`KeepAlive=false` 的一次性 macOS LaunchAgent 延迟运行，完成安装及原地址、项目与 JS/CSS/Service Worker 校验后退出并清除临时任务。升级失败尝试恢复 0.1.42。实际状态见 `build/reports/standalone-0.1.43-live-upgrade/result.txt`。

本机 0.1.43 更新成功，原地址和 7 个项目可读取，网页资源与测试包一致。一次性升级任务已卸载。用户试用反馈顶栏 Agent 配置入口在文件栏弹出，界面位置待修正。

### 0.1.44 顶栏 Agent 配置

顶栏直接打开原配置流程的居中模态窗口，左右栏维持已有开关状态。通过关闭按钮、Esc 或配置切换成功关闭时，焦点返回顶栏入口。文件菜单继续使用栏内面板。

相关前端 19 项测试通过，包含收起文件栏、选择配置、发送切换请求和关闭后焦点回到顶栏。最终包在 Chrome、WebKit 的 1060 × 530 窗口通过位置、Esc 和焦点验证。0.1.43 → 0.1.44 隔离升级、同版升级、缺文件恢复、Relay 资源入口、SHA-256、旧库迁移和 race 检查通过。最终包有 305 个网页文件，后台源码基于干净克隆的 `6fd4e18`。证据见 `build/reports/standalone-0.1.44-macos-ui/`。用户授权本机部署，0.1.43 → 0.1.44 由一次性 LaunchAgent 执行，安装后验证原地址、7 个项目和随包资源。部署结果见 `build/reports/standalone-0.1.44-live-upgrade/result.txt`。

### 0.1.45 手机网页第二批

- 浏览器按设备信号和屏幕短边识别手机、平板和电脑，可在设置里手动选择。电脑缩窄窗口保留电脑布局。IDEA 内嵌和原生壳保留各自入口。
- 手机将对话、会话、项目和更多做成全屏页面，对话页收起底部导航。快速切换用现有会话列表，默认展开当前项目。最近消息来自已有的会话正文或搜索结果。会话状态依赖已有的待回复标记及当前浏览器收到的授权和失败事件。
- 活动状态放在输入框上方。正在等待的请求用原有表单和提交过程，在底部面板显示。过长的命令详情默认显示三行，展开后内部滚动，保留复制。项目页从文件菜单进入 Git、工作树和关联文件，消息操作仍在原来位置。
- 25 项相关前端测试通过。最终包用 Chrome 和 WebKit 验证 320、390 像素手机竖屏、横屏、平板和窄屏电脑，检查会话卡片、选择、快速切换和设备设置。最终包的 Relay 资源入口、旧库迁移、SHA-256、隔离升级及失败恢复通过。验证输出在 `build/reports/standalone-0.1.45-macos-ui/`。
- 按此前本机部署约定，0.1.44 → 0.1.45 使用一次性 LaunchAgent 升级。后台保持 0.1.41 的源码逻辑。部署状态见 `build/reports/standalone-0.1.45-live-upgrade/result.txt`。iPhone 真机键盘和 Safari 安全区待试用。

### 0.1.46 手机「更多」

- 手机「更多」展示后台连接和版本、Agent、通知、文件与会话、外观、设备类型及可用的安装和节点入口。主题、语言、排序和设备类型可直接选择。项目菜单保留 Git、工作树和关联文件入口。
- Agent 等需要输入或确认的操作直接打开对应表单，关闭后回到「更多」。新增 Agent 配置调用现有备份接口。手机输入框上方显示活动状态，电脑和平板提供边框呼吸灯及其设置。
- 修正手机页脚 JSX 后类型检查通过。通过 25 项相关前端测试及最终包 Relay 入口测试。最终包以干净克隆的 `6fd4e18` 构建 macOS arm64 后台，并用锁定依赖构建当前网页。305 个网页文件随包提供，SHA-256 和自解压归档匹配。0.1.45 → 0.1.46 隔离升级、同版升级、缺文件恢复、旧库迁移和 race 检查通过。测试脚本中对 macOS 包的 Windows 安装脚本检查已移除，macOS 包核对 `install.sh`。
- 最终包用 Chrome、WebKit 验证手机竖屏、横屏及电脑、平板。核对「更多」的直接设置、表单关闭后仍停留在本页、手机无呼吸灯设置和电脑呼吸灯。截图与日志在 `build/reports/standalone-0.1.46-macos-ui/`。
- 本机安装前检查确认 0.1.45 服务和 7 个项目。沿用一次性 LaunchAgent 部署并验证 0.1.46，结果见 `build/reports/standalone-0.1.46-live-upgrade/result.txt`。iPhone Safari 实机待试用。

### 0.1.47 网页扫码入口

- 电脑和平板侧栏底部的扫码及公网访问入口使用中性色细描边，悬停和键盘焦点提供反馈。公网二维码继续编码当前页面的完整地址，本机入口打开原公网访问设置。
- 27 项相关前端测试和最终包 Relay 入口测试通过。最终包的 Chrome、WebKit 隔离安装验证覆盖电脑、平板和手机，并确认本机公网访问入口可用键盘打开。Relay 项目页的截图验证使用本地模拟接口，补齐节点与项目响应之后通过扫码弹窗检查。截图和日志见 `build/reports/standalone-0.1.47-macos-ui/`。
- 0.1.46 → 0.1.47 隔离升级、同版升级、缺文件恢复、SHA-256、305 个网页文件及旧库迁移和 race 检查通过。本机安装前检查确认 0.1.46 服务和 7 个项目，部署结果见 `build/reports/standalone-0.1.47-live-upgrade/result.txt`。

### 0.1.48 手机 Agent 工作状态呼吸点

- 手机输入框上方的状态栏使用已有工作状态显示呼吸点。光晕在点的周围缓慢起伏，系统减少动态效果时保留静态点。等待用户授权、结束和离线等状态沿用已有提示。
- 23 项相关前端测试和最终包 Relay 入口测试通过。手机会话测试实际切换等待授权与工作状态，验证动画启停和减少动态效果。旧库迁移及 race 检查通过。最终包和本机部署记录分别位于 `build/reports/standalone-0.1.48-macos-ui/` 和 `build/reports/standalone-0.1.48-live-upgrade/`。
- 最终包在 Chrome、WebKit 的手机视口验证状态点的亮暗变化，减少动态效果和等待授权时的样式符合预期。0.1.47 → 0.1.48 隔离升级、同版升级、缺文件恢复及网页资源一致性检查通过。iPhone Safari 实机待试用。
- 本机已升级到 0.1.48，复核原地址、7 个项目和网页资源一致。收到用户的手机测试消息，呼吸点实机观感待用户确认。

### 0.1.49 手机 Agent 状态框流光

- 手机把网页同款边框流光放在输入框上方的 Agent 状态框上，沿用网页的启停条件、效果和本地浏览器配置。「更多 → 外观 → Agent 状态框流光」打开相同的设置面板。
- 25 项相关前端测试及最终包 Relay 入口测试通过。Chrome、WebKit 最终包验证覆盖 320、390 像素手机竖屏及横屏，检查边框位置、呼吸亮暗、四种效果、颜色含自定义、速度、开关、恢复默认及减少动态效果。电脑和平板的边框回归通过。
- 0.1.48 → 0.1.49 隔离升级、同版升级、缺文件恢复、305 个网页文件与 SHA-256 验证通过。旧库迁移与 race 检查通过。记录见 `build/reports/standalone-0.1.49-macos-ui/`，本机部署见 `build/reports/standalone-0.1.49-live-upgrade/result.txt`。用户确认手机流光试用通过。
- 补跑 IDEA 网页入口、宿主界面和指令桥接等前端回归，共 49 项通过。插件与独立版使用同一套网页源码，IDEA 工具窗口仍通过 `ide=1` 使用原布局。本次部署的是独立版测试包，插件 ZIP 的 IDEA 实机验收留待插件发包。[回归日志](../../../build/reports/standalone-0.1.49-macos-ui/idea-regression.log)

### IDEA 插件 0.1.28-local.1 macOS arm64 本地包

- `local mac --verify` 构建通过。包内插件版本、macOS arm64 可执行文件和 305 个随包网页文件核对通过。JAR 中的 macOS 安装脚本和带 UTF-8 BOM 的 Windows 安装脚本与源码逐字节一致。本次交付 macOS 本地测试包，正式 Windows 包的 PowerShell 5.1 验证待发包时执行。
- 从最终 ZIP 提取内置后台，在隔离目录按 IDEA 启动参数运行。后台读取了复制来的 5 个旧会话，并返回与 ZIP 一致的网页资源。Chrome 和 WebKit 均从 IDEA 布局的历史列表打开了已有会话。真实 IDEA 实例中的服务切换与使用本机 Agent 续聊待用户验收。
- Gradle 主测试 98 项通过，后续使用最终 ZIP 的 arm64 运行时补跑 `RemoteHostTest` 和 `RuntimeCacheTest` 各一项，均通过。两项 Windows 专属测试在 macOS 跳过。旧库迁移与 race 检查通过。日志见 `build/reports/plugin-0.1.28-local.1-macos/`。[插件 ZIP](../../../build/local-packages/idea-ai-agent-0.1.28-local.1-macos-arm64.zip)
- 用户授权安装到本机。通过 IDEA 启动安装流程替换插件并重启，启动日志确认加载 0.1.28-local.1，315 个安装文件与 ZIP 一致。旧插件已备份，安装后 IDEA 起初使用独立后台 0.1.49。[安装结果](../../../build/reports/plugin-0.1.28-local.1-macos/installation/result.txt)
- 用户切换到内置模式后从远程网页发送测试消息，消息已收到。当前会话由 IDEA 启动的插件内置运行时处理，后台模式记录为 `embedded`。
- 用户切回独立模式后再次通过同一会话发送消息，确认消息由独立运行时处理。后台模式记录为 `standalone`，0.1.49 原地址及 7 个项目可读，随包网页资源匹配。

### 0.1.50 远程网页关联文件入口

- 0.1.49 的对话底部关联文件行只在手机布局隐藏。0.1.50 将隐藏条件扩展至所有远程网页布局，关联文件仍从「项目工具」访问。IDEA 内嵌页面沿用原关联文件展示，设计稿已同步移除电脑对话里的重复入口。
- 15 项相关前端测试和最终包 Relay 入口测试通过，覆盖内嵌文件打开及原生比较、远程对话隐藏。用含关联文件旧会话的隔离项目验证最终包，Chrome、WebKit 均能从项目工具打开对应文件列表。设计稿验证「本轮修改」和关联文件菜单可用。
- 0.1.49 → 0.1.50 隔离升级、同版升级、缺文件恢复、305 个网页文件与 SHA-256 校验通过。旧库迁移与 race 检查通过。本机独立后台部署见 `build/reports/standalone-0.1.50-live-upgrade/result.txt`。

### 0.1.50 正式发布与 IDEA 插件 0.1.27 附件更新

- 用户确认 macOS 测试通过，指定独立后台 0.1.50、插件沿用 0.1.27。两套正式包从干净的 `d2f0a1f3e724` 构建。独立后台 24 个公开附件及插件 6 个公开附件均匿名下载回读，逐字节与构建产物一致。插件 `v0.1.27` 继续作为 GitHub Latest，原标签保留，更新附件的构建提交已写入发布说明。
- macOS arm64 与 amd64（Rosetta）、Linux arm64 与 amd64（容器）通过最终包首次安装、同包升级及缺文件恢复。Windows x64 最终包通过 PowerShell 5.1 首次安装、计划任务注册、升级和失败恢复。在同一 Windows 环境逐一提取并执行了 x64、ARM64 和通用插件 ZIP 中的真实 5.1 安装脚本。独立后台 Windows ARM64 包通过架构、脚本及附件核验。[独立后台 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44515358245) · [插件安装器 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44515358657)
- 旧库迁移和 race 检查通过。独立后台 0.1.50 的公开安装入口验证通过。`version.txt` 更新后连续四次读回 0.1.50，Linux ARM64 使用固定命令默认安装 0.1.50 成功。旧 0.1.41 Release 的元数据已存档，Release 下架后 Git 标签仍可读取。证据位于 `build/reports/release50/`。[独立后台正式版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.50) · [插件正式附件](https://github.com/zhuxian89/idea-ai-agent/releases/tag/v0.1.27)

### 0.1.51 手机键盘遮住输入框

- Hostdzire-linux 远程对话在手机弹出键盘后看不到输入框。随包远程网页入口此前没有监听可见视口。用 0.1.50 正式资源模拟仅可见高度从 795 缩至 432 像素，输入区底边仍停在 795 像素。新入口监听可见视口尺寸及偏移，复用已有计算，内置页面和原生布局使用原有路径。
- 新包的 Chrome 回归验证键盘弹出、视口偏移与收回。WebKit 手机竖屏和横屏模拟中，输入框始终在可见区内，焦点和草稿保留。35 项相关前端回归、最终包 Relay 入口和旧库迁移检查通过。记录见 `build/reports/standalone-0.1.51-keyboard/`。
- Linux x64、ARM64 本地测试包已通过架构、SHA-256、自解压归档和 305 个网页文件校验。本机 Docker 守护进程无响应，Linux 隔离安装待补。Hostdzire-linux 未升级，iPhone 真机待复测。
- macOS arm64 测试包使用同一套已验证的网页资源，隔离环境中通过 0.1.50 → 0.1.51 升级、同包升级及缺文件恢复，保留原项目。按用户要求升级本机独立后台，确认 0.1.51 在原地址运行、7 个项目可读、实际返回的网页资源与测试包一致。iPhone 截图显示 `mac-idea` 对话输入框在键盘上方。键盘上沿的「完成」属于 iOS 输入工具栏。[本机升级结果](../../../build/reports/standalone-0.1.51-live-upgrade/result.txt)

### 0.1.51 正式发布

- 用户确认 iPhone 实机测试通过。六个平台安装包从干净的 `09ba412065ca` 构建，305 个网页文件与验收用测试包逐字节一致。正式包远程入口浏览器检查和 Go 旧库迁移、迁移 race 检查均通过。
- macOS arm64、macOS x64（Rosetta）及 Linux x64、ARM64 已通过最终包隔离安装、同包升级和缺文件失败后的恢复。Windows x64 最终包通过 Windows PowerShell 5.1 安装、计划任务注册、升级和失败恢复。Windows ARM64 通过架构和附件检查。[Linux CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44544663266) · [Windows CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44544658691)
- 正式版 24 个公开附件均匿名下载并与构建产物逐字节比较。macOS 固定安装入口指定 0.1.51 安装通过，Windows PowerShell 5.1 用插件安装脚本下载公开的 0.1.51 并校验摘要通过。验证记录位于 `build/reports/release51/`。[正式版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.51) · [Windows 公开下载 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44545129610)
- 默认版本提交 `c2f6d87` 已推送。公网固定版本入口连续四次读到 0.1.51，macOS 临时 HOME 使用固定命令默认安装通过。旧 0.1.50 Release 元数据归档后下架，Git 标签保留。插件 `v0.1.27` 继续作为 GitHub Latest。

### 0.1.51 Relay 公网更新检查

- 在公网项目页的独立后台版本旁增加「检查更新」。电脑和平板放在侧栏底部，手机放在「更多」。页面自动读取固定安装入口的正式版本，有新版时提供发布页链接。当前版本来自后台 HTML，检查只读取公开版本文件，扫码弹窗继续使用当前地址。
- 最终网页包在 Chrome 和 WebKit 中验证了三个尺寸的自动检查、手动检查、新版提示、错误反馈及扫码入口。Go 旧库迁移、迁移 race 和网页资源归属检查通过。macOS arm64 与 x64、Linux arm64 与 x64 的首次安装、同包升级和失败恢复通过。Windows x64 最终包通过真实 PowerShell 5.1 验证。[平台验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44550871123)
- 按用户要求沿用 0.1.51。新附件从干净提交 `5f09ada4b69e` 构建，20 个内容变化的附件已替换，另外 4 个安装入口及摘要与原附件一致。全部 24 个公开附件逐字节回读通过。现有标签保留，发布说明记录实际构建提交。公开固定安装命令在隔离 macOS 环境中将旧 0.1.51 升级至新构建，原端口保持可用。本机实际安装仍为原 0.1.51，待单独升级。验证记录位于 `build/reports/release51-repack/`。[正式版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.51)

### 0.1.59 手机顶栏和会话切换

- 对话顶栏的会话入口用三横线，标题压为单行。快速切换从项目分组改为跨项目列表，等你回答的会话和运行中会话排在前面，行内展示项目、状态和当前项。
- 用 0.1.58 最终包复现首屏更新检查返回 `api_not_ready`。节点查询现等待页面连接就绪，旧节点的 404 仍走公开版本文件。手机壳回归、Bark 和相关 Go 接口检查通过。旧库迁移和迁移 race 检查通过。
- macOS arm64 本地测试包通过 SHA-256、内嵌归档和 305 个网页文件校验。Chrome 与 WebKit 用包内网页验证 Relay 节点和项目入口、更新检查、手机键盘视口变化及加载失败提示。WebKit 在 320 和 390 像素竖屏、780 像素横屏验证快速切换。[浏览器回归](../../../build/reports/standalone-0.1.59-macos-ui/browser-regressions.log) · [快速切换预览](../../../build/reports/standalone-0.1.59-macos-ui/quick-switch.png)
- 隔离环境从 0.1.58 升级到 0.1.59，同包重装和缺文件时恢复均通过，原项目和端口保留。本机升级预检确认 0.1.58 在运行，7 个项目可读且 Relay 已连接。升级任务核对版本、项目和网页资源，失败时恢复 0.1.58。[隔离验证](../../../build/reports/standalone-0.1.59-macos-ui/isolated-install.log) · [部署结果](../../../build/reports/standalone-0.1.59-live-upgrade/result.txt)
- 本机 0.1.59 已在原端口运行，7 个项目可读，二进制、网页资源和 Relay 状态核对通过。[部署结果](../../../build/reports/standalone-0.1.59-live-upgrade/result.txt)

### 0.1.59 正式发布

- 六个平台从 `7c6b7f0` 的干净克隆构建。24 个公开附件匿名回读与本地归档及 GitHub SHA-256 逐字节一致。各包包含 305 个配套网页文件，macOS arm64 的网页资源与本机试用包逐字节相同。[公开附件核验](../../../build/reports/release59/public-verification.json)
- Go 全量测试、Bark 与更新接口的 race 检查、旧库迁移和迁移 race 检查通过。Chrome 相关前端回归 29 项和 WebKit 包内入口回归 3 项通过。macOS arm64 和 Rosetta x64 从 0.1.52 升级、同包重装及缺文件后的恢复均保持原项目与端口。[前端回归](../../../build/reports/release59/frontend-final.log)
- Windows x64 最终 ZIP 在 PowerShell 5.1 中通过首次安装、升级、失败恢复和计划任务自更新。Linux x64 通过 systemd 自更新。Windows 下载器另以 PowerShell 5.1 从正式 Release 下载了 0.1.59 并校验 SHA-256。[最终包 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44889651701) · [Windows 公开下载 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/44889920956)
- `33c5dd5` 将固定安装入口切到 0.1.59。公开版本文件连续三次返回新版本，macOS 从固定入口在隔离环境默认安装 0.1.59，网页和节点版本查询接口验证通过。0.1.52 Release 已归档下架，Git 标签保留。插件 `v0.1.27` 为 GitHub Latest。[默认安装验证](../../../build/reports/release59/macos-public-default.log) · [0.1.52 快照](../../../build/reports/release59/standalone-v0.1.52-before-withdraw.json)

### 0.1.60-standalone.1 本机升级

- 本机 0.1.59 的实际包重现了输入框圆点。新 macOS arm64 包移除圆点，增加 App 前台续期并修正断线后的登录跳转判断。归档、SHA-256、包内网页、旧库迁移和迁移 race 检查通过。[浏览器回归](../../../build/reports/standalone-0.1.60-standalone.1-macos-ui/browser-regressions.log)
- 0.1.59 → 0.1.60-standalone.1 隔离升级、重装和缺文件恢复通过。本机升级后核对端口、7 个项目、二进制、网页资源和 Relay 状态。用户在 iPhone 上确认圆点消失。[隔离验证](../../../build/reports/standalone-0.1.60-standalone.1-macos-ui/isolated-install.log) · [本机部署](../../../build/reports/standalone-0.1.60-standalone.1-live-upgrade/result.txt)

### 0.1.60 正式发布

- 六个平台从 `6985545` 的干净克隆构建（Go 构建信息 `vcs.modified=false`，前端依赖 `corepack pnpm install --frozen-lockfile`）。最终包 112 项检查通过：24 个附件齐全、SHA-256 文件一致、六个程序的格式与架构正确且与同提交同参数重新编译逐字节一致、包内安装脚本与源码逐字节一致、Windows 脚本带 UTF-8 BOM、每包 305 个网页文件且无 `/mindfs-assets/` 引用、四个自解压安装器内嵌归档与对应压缩包一致、在线入口与源码一致。[检查记录](../../../build/reports/release60/package-verification.log)
- 24 个公开附件匿名回读，与本地构建和 GitHub 记录的 SHA-256 三方一致。[公开附件核验](../../../build/reports/release60/public-verification.json)
- Go 全量测试、旧库迁移（含 race）、Bark 与更新接口的 race 检查通过；干净克隆中前端整套 404 个全部通过，用最终包里的网页跑 Relay 入口回归 4 项通过。[前端](../../../build/reports/release60/frontend-final.log) · [迁移](../../../build/reports/release60/go-migration.log)
- macOS arm64 与 Rosetta x64 在临时 HOME 中从公开的 0.1.59 升级、同包重装、缺文件失败后恢复及空前缀首次安装均通过，端口和用户数据保留。公开的固定在线入口显式指定版本、以及不带版本参数的默认安装，在两种架构下都装上 0.1.60 且程序和网页与构建逐字节相同；x64 安装器在 Rosetta 下运行并断言所装程序为 x86_64。验证期间本机正在运行的服务没有被触碰。[arm64](../../../build/reports/release60/macos-arm64.log) · [x64](../../../build/reports/release60/macos-amd64.log) · [公开入口](../../../build/reports/release60/macos-public-online.log) · [默认安装](../../../build/reports/release60/macos-public-default.log)
- Windows x64 最终 ZIP 在 PowerShell 5.1 中通过首次安装、升级、缺文件失败后服务恢复和计划任务自更新；Linux x64 最终包通过 systemd 自更新。Windows 下载器另以 PowerShell 5.1（5.1.26100.33822）从正式 Release 下载 0.1.60，覆盖重定向与错误处理并校验 SHA-256。[最终包 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45095798420) · [Windows 公开下载 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45096399235)
- `3068757` 将固定安装入口切到 0.1.60。不带参数的固定地址连续八次读到新值后才验证默认安装，节点的版本查询接口返回 0.1.60。0.1.59 Release 已归档下架，Git 标签保留。插件 `v0.1.27` 仍是 GitHub Latest，`releases/latest` 指向插件。[0.1.59 快照](../../../build/reports/release60/standalone-v0.1.59-before-withdraw.json)
- 11 月 23 日 11:14，本机从 0.1.60-standalone.5 升级到公开下载并校验过的 0.1.60 macOS arm64 包。原端口、7 个项目和 Relay 绑定验证通过，Relay 已重连，运行程序与实际提供的网页资源和公开包一致。[本机部署](../../../build/reports/standalone-0.1.60-live-upgrade/result.txt)
- **未验证：** Windows 计划任务的真实登录自启（CI 只覆盖安装脚本、计划任务注册、升级和自更新）；Windows ARM64、Linux ARM64 和 macOS x64 的真机运行（Windows 与 Linux 只核对了程序架构，macOS x64 经 Rosetta 验证）。
- 验证中两处自己的错误已更正：版本号检查最初依赖构建信息里的 `-ldflags`，去符号构建不记录它，改为与重新编译逐字节比较；默认版本最初用带随机参数的请求轮询，会绕过安装器实际读取的缓存地址，改为读安装器使用的原始地址。

### 独立后台自动化发版流水线云端验证（2026-11-25）

- 在基于 `8a0bb0e` 的隔离测试分支上运行 `.github/workflows/release-standalone.yml`，六平台全量验证通过（[Run 45517283091](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45517283091)）：`plan`、`gates`（`kanban` 迁移与 `-race`、发版脚本单测、Go 全量测试、Playwright Chromium、前端类型检查与 405 个网页测试）、`package`（6 平台共 24 个附件、工作树干净检查、`verify-release-assets.mjs` 全部静态门禁）、`verify-linux-install`、`verify-linux-systemd`、`verify-macos-install`、`verify-windows`（Windows PowerShell 5.1 首次安装/升级/失败恢复与计划任务自更新）、`draft`（生成草稿预发布 `standalone-v0.1.64` 并重新下载 24 个附件逐字节比对 SHA-256）8 个作业全部绿灯。
- 云端实跑定位并修复 6 处问题，均已同步回主工作区：`kanban/service_test.go` 13 处异步调度等待预算由 2s 放宽至 10s；`gates` 运行前端测试前安装 `playwright chromium`；`activity-detail-lifecycle.test.mjs`、`activity-history.test.mjs`、`activity-segment-grouping.test.mjs` 显式传入 `locale: 'zh-CN'` 避免 Ubuntu Runner 默认英文环境导致断言失败；`verify-linux-systemd` 补拷 `.tar.gz.sha256` 供 `verify-linux-self-update.py` 校验；`release-plan.mjs` 增加分支名必须等于 `standalone-<版本>` 校验；`verify-package-install.mjs` 创建独立 `XDG_RUNTIME_DIR` 与 `DBUS_SESSION_BUS_ADDRESS`，避免 Linux Runner 连接宿主机真实 `systemd --user`。
- 测试生成的草稿预发布元数据留存于 [ci-0.1.64-test-draft.json](../../../build/reports/ci-0.1.64-test-draft.json)（确认 `isDraft: true`、`isPrerelease: true`、24 个附件及自动发布说明无误），随后已删除测试草稿、远端/本地测试分支与临时工作树，未触碰现有正式版 `0.1.60`、`0.1.61` 预发布与插件 `v0.1.27`。

### 0.1.64 正式发布与插件 0.1.27 同版更新（2026-11-25）

- 从提交 `7bf9df4` 经 `release-standalone.yml` 干净检出构建六平台共 24 个附件（[构建验证 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45520963423)）：`kanban` 旧库迁移与 `-race` 迁移测试、发版脚本单测、Go 全量测试、前端类型检查与 405 个网页测试、`verify-release-assets.mjs` 全部静态门禁、Linux x64 隔离安装与 `systemd` 自更新、macOS arm64 隔离安装、Windows PowerShell 5.1 首次安装/升级/缺文件恢复与计划任务自更新全部通过。macOS Intel 包另在本机 Rosetta 下通过 `verify-package-install.mjs` 隔离安装验证（[macos-amd64-rosetta.log](../../../build/reports/release64/macos-amd64-rosetta.log)）。
- 公开 `standalone-v0.1.64` 后，匿名重新下载全部 24 个公开附件，与 CI 构建产物及 GitHub SHA-256 三方逐字节比对一致（[public-verification.json](../../../build/reports/release64/public-verification.json)）。Windows PowerShell 5.1 使用已发布的 `v0.1.27` 插件包下载公开的 `0.1.64` 验证通过（[Windows 公开下载 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45523740204)）。
- 提交 `5765c9e` 将 `scripts/standalone/version.txt` 切到 `0.1.64`，Release 取消预发布并更新正式安装说明，保持 `--latest=false`（`releases/latest` 仍指向插件 `v0.1.27`）。轮询不带参数的 `raw.githubusercontent.com/.../version.txt` 连续 8 次返回 `0.1.64` 后，在隔离 HOME 中分别验证 macOS arm64 与 Rosetta x64 的无参数默认在线安装，所装程序与构建产物逐字节一致（[arm64 默认安装](../../../build/reports/release64/macos-public-default-arm64.log) · [x64 默认安装](../../../build/reports/release64/macos-public-default-amd64.log)），验证全程未触碰本机正在运行的服务。
- 旧独立后台 Release `standalone-v0.1.60`、`standalone-v0.1.61` 元数据快照已归档至 `build/reports/release64/`（[0.1.60 快照](../../../build/reports/release64/standalone-v0.1.60-before-withdraw.json) · [0.1.61 快照](../../../build/reports/release64/standalone-v0.1.61-before-withdraw.json)）后下架，对应 Git 标签保留。
- IDEA 插件沿用 `0.1.27` 从干净工作树 `0a67550` 构建四个平台包与通用包共 6 个附件：Gradle 单测与配置校验通过；四个平台内嵌后台 `vcs.modified=false`；macOS arm64 内嵌后台在隔离环境启动并通过 `/api/dirs` 与全部 305 个网页资源 HTTP 逐字节比对且无 `/mindfs-assets/` 引用（[内置后台验证](../../../build/reports/plugin27-0164/local-builtin-verification.log)）；三个 Windows/通用候选插件包经 GitHub Windows PowerShell 5.1 实跑通过安装器提取、BOM 校验与 `0.1.64` 公开下载验证（[Windows 5.1 候选插件 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45525046280)）。留存替换前快照（[v0.1.27 快照](../../../build/reports/plugin27-0164/v0.1.27-before-replace.json)）后更新 `v0.1.27` 正式附件并保持 `Latest`，匿名回读 6 个公开附件与本地构建逐字节一致（[插件公开回读核验](../../../build/reports/plugin27-0164/public-verification.json)）。
- **未验证：** Windows 计划任务真实登录自启；Linux ARM64、Windows ARM64 真机运行；macOS Intel 物理机运行（已通过 Rosetta 验证）。

### 独立后台一键转正与插件发版流水线补齐（2026-11-25）

- 扩展 `.github/workflows/release-standalone.yml` 支持 `mode=draft|prerelease|formal`，新增 `scripts/standalone/verify-public-release.mjs` 与 `wait-online-version.mjs`：把快进合并 `main`、公开 Release、云端匿名回读全部附件逐字节核验、Windows PowerShell 5.1 公开下载验证、更新 `version.txt`、CDN 缓存收敛等待与无参数默认安装验证、旧独立版快照归档与下架全部收进 GitHub Runner。
- 适配 `scripts/package-plugin.mjs`（支持 `--online` 及 `CI` 环境自动联网解析 Gradle 依赖），新增 `.github/workflows/release-plugin.yml` 与 `scripts/plugin/`（`plugin-plan.mjs`、`plugin-release-notes.mjs`、`verify-plugin-assets.mjs`、`verify-builtin-runtime.mjs` 及对应单测）：覆盖干净检出构建 5 个插件 ZIP + `SHA256SUMS.txt`、静态门禁、`macos-latest` 与 `windows-latest` 双端内嵌后台 305 个 HTTP 资源逐字节校验、真实 Windows PowerShell 5.1 三包验证、安全草稿与正式版发布/同版本替换及公开回读校验。
- 本地验证：4 个 GitHub Actions 工作流经 `actionlint` 检查零告警；发版与门禁脚本单测全部通过；对真实 `build/releases/0.1.27/` 运行 `verify-plugin-assets.mjs` 与 `verify-builtin-runtime.mjs`（`macos-arm64` 包与通用包），并对线上公开 `v0.1.27` 与 `version.txt` 运行 `verify-public-release.mjs`、`wait-online-version.mjs` 全部通过。
- 云端验证：提交推送 `main`（`bd48c79`、`712ff0f` 修正在 `windows-latest` 默认 PowerShell 下读取 `$env:VERSION` 并升级 `setup-java@v5`）后，触发 `release-plugin.yml` 草稿验证全绿通过（[插件 CI Run 45530752471](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45530752471)）：`gates-and-package`（4m49s）、`verify-macos-builtin`（22s）、`verify-windows`（1m10s，PowerShell 5.1 三包验证 + Windows x64 内嵌后台 305 个 HTTP 资源校验）、`publish`（15s，生成 `plugin-draft-v0.1.27` 并回读比对 6 个文件）。测试草稿快照留存于 [ci-plugin-draft-v0.1.27.json](../../../build/reports/plugin27-0164/ci-plugin-draft-v0.1.27.json) 后已删除，线上 `v0.1.27`（`Latest`）与 `standalone-v0.1.64` 完好未动。

### 0.1.65 正式发布与插件 0.1.27 同版更新（2026-11-25）

- 修复并收敛 4 项运行时问题：ACP 握手改为 `Terminal: false`（`acp/process.go`）；Windows ACP 进程管理改用 Job Object 并在 `Close()` 返回前等待作业内全部已捕获子进程内核句柄进入终止信号态，保证异常或主动关闭后文件锁立即释放（`acp/process_windows.go`，首次云端运行 [Run 45537113687](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45537113687) 在真实 Windows 上捕获 `ActiveProcesses == 0` 早于子进程地址空间回收完成的问题后于 `60f5290` 修复验证通过）；Codex 启动传 `-c thread_unload_delay_secs=0` 并在单会话 `Close()` 轮询 `thread/loaded/list` 确认卸载，整进程重启走 `discardSessionsForAgent` 跳过逐会话等待（`codex/session.go`、`agent/pool.go`）；`preferences.Store.ApplyAgentDefaults` 复用统一的 `APIProvider` 读写按当前绑定 ID 动态追加 Claude/Codex 中转站保存的模型，不污染 `Prober` 原生模型缓存（`preferences/api_providers.go`、`api/agent_api_provider.go`、`api/usecase/session_runtime.go`）。`thread/fork` 经本机 `codex 0.169.1` 隔离实测正常返回 `turns`，未改动 SDK。
- 独立后台 `0.1.65` 从 `60f5290`（`standalone-0.1.65`）触发 `release-standalone.yml` `mode=formal` 全绿通过（[独立后台 CI Run 45538561445](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45538561445)）：旧库 `kanban` 迁移与 `-race` 迁移测试、Go 全量与 405 个前端测试、六平台 24 个附件静态门禁、Linux 隔离安装与 systemd 自更新、macOS arm64 隔离安装、真实 Windows `TestWindowsACPProcessTreeCleanup`（`close`/`cancel`/`wrapper-exit`）及 PowerShell 5.1 安装/升级/计划任务自更新、公开匿名回读 24 个附件逐字节比对、Windows PowerShell 5.1 公开下载验证、提交 `7d8ae9b` 更新 `scripts/standalone/version.txt` 为 `0.1.65` 后无参数默认在线安装核验通过；旧 `standalone-v0.1.64` 快照归档至工作流产物 `withdrawn-standalone-releases-0.1.65` 后已下架，Git 标签保留。[0.1.65 正式版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.65)
- IDEA 插件 `0.1.27` 从 `7d8ae9b`（`main`）触发 `release-plugin.yml` `mode=formal` + `replace_existing=true` 全绿通过（[插件 CI Run 45540134877](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45540134877)）：旧库迁移与 `-race` 测试、Go 全量与前端测试、Gradle 测试、5 个插件 ZIP + `SHA256SUMS.txt` 静态门禁、`macos-latest` 与 `windows-latest` 双端隔离启动内嵌后台逐字节校验 305 个 HTTP 网页资源、真实 Windows PowerShell 5.1 对三个 Windows/通用插件包针对 `0.1.65` 的安装验证；替换前快照归档至工作流产物 `plugin-replaced-snapshot-0.1.27`，更新 `v0.1.27` 保持 `Latest` 并完成 6 个公开附件匿名回读逐字节核验。已安装 `0.1.27` 的用户需从磁盘重装 ZIP 并重启 IDEA。[插件 Release](https://github.com/zhuxian89/idea-ai-agent/releases/tag/v0.1.27)
- **仍待真机确认范围：** Linux/Windows ARM64 与 macOS Intel 物理机运行、macOS 真实服务升级与 Windows 真实登录自启。

### 0.1.66-local.3 本机独立测试包（顶部正中「多Agent模式」与手机灵动岛适配，2026-11-25）

- 在 `0.1.66-local.2` 基础上按实机反馈完成两项修正：移除会话侧栏角落入口，改为桌面/平板 `RemoteTopBar` 顶栏正中央、手机 `RemotePhoneShell` 聊天顶栏及 IDEA 顶栏展示「多Agent模式」胶囊按钮；`CollabShell` 接入 `--mindfs-safe-area-top`、`--mindfs-safe-area-bottom` 与 `--mindfs-viewport-height`，移动端顶栏、抽屉、底部滚动区与弹窗完整避让灵动岛和 Home Indicator，并复用现有 App 的 `PanelToggle` 与 `44x44` `.remote-phone-icon` 顶栏按钮规范。
- `kanban` 旧库迁移与 `-race` 迁移测试、`TestFrontendAssetsStayWithBackend`、前端 `tsc`、生产构建（305 个网页文件、零 `/mindfs-assets/`）与 18 项浏览器回归通过；重新打包 `build/standalone/0.1.66-local.3/` 并通过 `verify-release-assets.mjs`、`verify-package-install.mjs` 隔离安装及 `upgrade.py --check` 预检，经独立 `launchd` 任务带失败自动回滚热升级至 `http://127.0.0.1:7441`（[本机部署](../../../build/reports/standalone-0.1.66-local.3-live-upgrade/result.txt) · [安装日志](../../../build/reports/standalone-0.1.66-local.3-live-upgrade/install.log)）。未修改 `scripts/standalone/version.txt`，未公开发布，未重打 IDEA 插件包。

## 0.1.66-local.6 手机会话列表与快速模式手动复核

- 快速模式从现有回合改动记录汇总路径。审核通过项目内文件交接；第 5 步可查看原回合的单文件差异，也可手动开始下一轮只读审核。中文交付按轮次保存，旧运行仍可打开原文档。
- 手机单聊的三横线打开可搜索的左侧会话列表，选中会话即可返回聊天。「全部会话」继续进入完整管理页。文件预览保留返回项目入口。
- 受影响的六个 Go 包通过竞态测试，覆盖真实会话存储、首轮至复核流转及旧库迁移。看板全量与旧库专项竞态测试通过。手机浏览器 5 项测试通过，最终包网页的快速模式与远程入口浏览器回归 5 项通过。
- macOS arm64 产物通过 6 个附件及 305 个网页文件的静态校验、临时 HOME 安装。热升级 `local.5 → local.6` 后在 7441 端口核对版本、二进制、HTTP 资源、原 9 个项目及 Relay 连接。在运行中的网页用 390 × 844 视口打开 292 px 左侧会话列表并点空白处收起。包和验证记录仅用于本机测试。[安装回执](../../../build/reports/standalone-0.1.66-local.6-live-upgrade/result.txt) · [手机布局回执](../../../build/reports/standalone-0.1.66-local.6-live-upgrade/live-phone.txt)
- 真模型附加试跑在临时项目启动 Codex 实现，原生 CLI 请求授权执行写文件的命令，随后终止并清理测试运行。两轮流程的通过记录来自协作服务和浏览器回归。

## 0.1.66-local.7 快速模式阶段正文

- 移除把回复正文压成一行路径的过滤器。自动阶段共用已有控制块过滤器，普通文字随模型输出推送并保存进会话，交接指令仍引用项目相对路径。步骤卡片取回实际保存的 Markdown，可以直接回看旧版的交付。
- 三个相关 Go 包的竞态测试、看板全量与旧库专项竞态测试通过。最终包浏览器回归核对阶段卡上可读正文，6 个 macOS arm64 附件、305 个网页文件及临时 HOME 隔离安装通过。
- 本机从 local.6 升级到 local.7 后，9 个项目可访问、Relay 连接已核对。用实际后台页面打开既有第二轮运行，逐一读取实现、审核、回应及最终结果四张卡片。[升级回执](../../../build/reports/standalone-0.1.66-local.7-live-upgrade/result.txt) · [正文回看验证](../../../build/reports/standalone-0.1.66-local.7-live-upgrade/live-cards.txt)

## 0.1.66-local.8 步骤卡片还原与原生对话区显示

- 撤销 `local.7` 将交付文档正文内嵌到步骤卡片的改动，`CollabShell` 步骤卡片恢复原样（仅保留标题、模型、摘要、分歧裁决/改动文件与底部文档弹窗入口）；服务端保持 `ControlStreamFilter`，新阶段输出实时流式推送并保存至原生对话区。
- 验证证据：`collab`、`api/usecase`、`api` 三个 Go 包 `-race` 通过（[race.log](../../../build/reports/standalone-0.1.66-local.8-live-upgrade/race.log)）；最终包 7 项浏览器回归通过（[browser.log](../../../build/reports/standalone-0.1.66-local.8-live-upgrade/browser.log)）；`macos-arm64` 6 个附件及 305 网页文件静态门禁通过（[assets.log](../../../build/reports/standalone-0.1.66-local.8-live-upgrade/assets.log)）；临时 HOME 隔离安装通过（[isolated-install.log](../../../build/reports/standalone-0.1.66-local.8-live-upgrade/isolated-install.log)）。
- 本机从 `local.7` 热升级至 `0.1.66-local.8`，核验 `http://127.0.0.1:7441`、9 个既有项目、二进制、`/api/collab/templates`、网页资源与 Relay 状态通过（[升级回执](../../../build/reports/standalone-0.1.66-local.8-live-upgrade/result.txt)）。**未做：** 真实页面的卡片与原生对话区交互验收交由作者自测；本轮未重跑 `kanban` 旧库迁移（未改动 `kanban` 或数据库结构，正式发包前仍须按 AGENTS.md 复跑）；未提交、未公开发布。

## 0.1.66-local.9 阶段对话末尾恢复阶段交付路径提示

- 改动：`ControlStreamFilter` 新增 `NewControlStreamFilterWithDeliveryPath(docPath)` 与 `CompletionSuffix()`（`runtime/server/internal/collab/control_filter.go`）；`handoffTurn` 传入 `step.DocPath`（`runtime/server/internal/collab/stage_handoff.go`）；`usecase.SendMessage` 新增可选接口 `StreamCompletionSuffixer`，仅在回合成功且上下文未取消（`sendErr == nil && ctx.Err() == nil && turnCtx.Err() == nil`）时将 `阶段交付路径：<step.DocPath>` 实时推送并持久化到阶段对话末尾，不写入 `VisibleText()` 与 `.mindfs/runs/` 交付文档正文。新增 `TestControlStreamFilterCompletionSuffixKeepsVisibleTextClean` 与 `TestSendMessageStreamFilterCompletionSuffix`（覆盖成功追加与取消不追加双分支）。
- 验证证据：`go vet` 与 `collab` / `api/usecase` / `api` `-race` 全部通过（[race.log](../../../build/reports/standalone-0.1.66-local.9-live-upgrade/race.log)）；`kanban` 旧库全量与 `-race` 迁移门禁通过（[kanban.log](../../../build/reports/standalone-0.1.66-local.9-live-upgrade/kanban.log) · [kanban-race.log](../../../build/reports/standalone-0.1.66-local.9-live-upgrade/kanban-race.log)）；`0.1.66-local.9` `macos-arm64` 6 个附件及 305 网页文件静态门禁通过（[assets.log](../../../build/reports/standalone-0.1.66-local.9-live-upgrade/assets.log)）；临时 HOME 隔离安装通过（[isolated-install.log](../../../build/reports/standalone-0.1.66-local.9-live-upgrade/isolated-install.log)）；`upgrade.py --check` 预检通过（`0.1.66-local.8`、9 个项目、Relay 已连接，[preflight.log](../../../build/reports/standalone-0.1.66-local.9-live-upgrade/preflight.log)）。
- 本机升级：独立 `launchd` 任务（`dev.ideaagent.standalone-upgrade-0166-local9`）已完成 `local.8 -> local.9` 热升级，核验 `http://127.0.0.1:7441`、9 个既有项目、二进制、`/api/collab/templates`、网页资源与 Relay 状态全部通过（[升级回执](../../../build/reports/standalone-0.1.66-local.9-live-upgrade/result.txt)）。**未做：** 未改 `scripts/standalone/version.txt`，未提交、未公开发布，未重打 IDEA 插件包；真实页面的阶段交付提示待作者自测确认。

## 0.1.66-local.10 审核依据去内联精简与 Skill 分组选择（2026-11-26）

- 改动：`LoadStandards` 与 `BuildReviewerStandardsSection`（`runtime/server/internal/collab/standards.go`）移除对 `~/.codex/AGENTS.md`、`~/.claude/CLAUDE.md`、`~/.gemini/GEMINI.md` 的自动扫描与正文内联，避免不同 Agent 全局配置冲突；仅按路径引用项目 `AGENTS.md` 作为唯一共享规范，并将模板勾选的 `SKILL.md` 从全文拼接改为单行索引（`名称：简介（路径）`，提示仅在改动涉及该领域时按需读取），使 `02-审核依据.md` 从 1,300+ 行收敛回约 40 行。同步更新 `CollabShell.tsx` Skill 选择器说明文案与 `prompts.go` 示例措辞，并包含前端 `CollabSkillPicker` 按来源/前缀分类及一键全选能力。
- 验证证据：`go vet` 与 `collab` / `api` `-race` 通过（含行数上限断言 `<= 55`，[race.log](../../../build/reports/standalone-0.1.66-local.10-live-upgrade/race.log)）；`kanban` 旧库全量与 `-race` 迁移门禁通过（[kanban.log](../../../build/reports/standalone-0.1.66-local.10-live-upgrade/kanban.log) · [kanban-race.log](../../../build/reports/standalone-0.1.66-local.10-live-upgrade/kanban-race.log)）；最终前端产物 10 项单测与浏览器回归全部通过（[browser.log](../../../build/reports/standalone-0.1.66-local.10-live-upgrade/browser.log)）；`0.1.66-local.10` `macos-arm64` 6 附件及 305 网页文件静态门禁通过（[assets.log](../../../build/reports/standalone-0.1.66-local.10-live-upgrade/assets.log)）；临时 HOME 隔离安装通过（[isolated-install.log](../../../build/reports/standalone-0.1.66-local.10-live-upgrade/isolated-install.log)）；`upgrade.py --check` 预检通过（[preflight.log](../../../build/reports/standalone-0.1.66-local.10-live-upgrade/preflight.log)）。
- 本机升级：独立 `launchd` 任务（`dev.ideaagent.standalone-upgrade-0166-local10`）已完成 `local.9 -> local.10` 热升级，核验 `http://127.0.0.1:7441`、9 个既有项目、二进制、`/api/collab/templates`、网页资源与 Relay 状态全部通过（[升级回执](../../../build/reports/standalone-0.1.66-local.10-live-upgrade/result.txt)）。**未做：** 未改 `scripts/standalone/version.txt`，未提交、未公开发布，未重打 IDEA 插件包；新运行生成的 `02-审核依据.md` 实机表现待作者确认。

## 0.1.66-local.11 快速模式交接文档清理与阶段流程控制加固（2026-11-26）

- 交接文档修复（4 处）：
  1. `prompts.go` 三个 `*ControlFormatSpec()` 移除外层四反引号围栏，直接输出三反引号 `mindfs-control` 格式，消除模型照抄外层围栏导致控制块漏进聊天与解析失败的风险。
  2. `ControlStreamFilter` 新增 `MarkToolActivity()` 与 `DeliverableText()`，`usecase.SendMessage` 在 `ToolCall`/`ToolUpdate` 事件标记工具边界：聊天流继续完整保留实时过程文字，落盘交付文档仅取最后一段完整交付正文（且尾部仅跟无正文工具与控制块时不误清），消除交付文档开头的等待过渡语。
  3. `renderReviewDocWithCitations` 尾部核验记录精简为单行出处核实状态（仅当正文未提及该条目编号时才补充标题说明）；`buildResponseDocContent` 在单轮正常完成且无解析兜底、正文已覆盖全部条目时不再重复追加结构化回应汇总。
  4. `service.go` 第 3 步仅在已有部分已回应条目（`respondedCount > 0`）时才标记增量续跑并输出“继续补齐尚未回应的条目”，消除首次执行误写“继续补齐：R1..Rn”。
- 流程控制加固：
  1. `usecase.SendMessageInput` 新增 `ReturnErrorOnCancel` 并在 `AppContext.RunStageTurn` 启用：在右侧 `ActionBar` 停止当前回合或 SDK 取消时返回 `context.Canceled`（且不广播红色错误横幅），由 `collab.Service.handleTurnError` 准确将当前步骤置为 `waiting_user` 暂停，杜绝把半截取消回合当成功推进至下一阶段。
  2. `claude/approval.go` 在 `readOnly` 会话中拒绝 `run_in_background: true` 的 `Agent`/`Task` 调用，要求 `Explore` 子任务同步执行，防止 Claude 审核回合提前返回导致第 2 步误暂停。
  3. `StepReview` 续跑仅补控制块时自动保留磁盘已有的审核正文（剥离旧核验尾注后合并），且未解析出有效 `review` 控制块的半截回合不输出 `阶段交付路径`。
- 验证证据：`go vet` 与 `collab` / `api/usecase` / `api` / `agent/claude` `-race` 全部通过（[race.log](../../../build/reports/standalone-0.1.66-local.11-live-upgrade/race.log)）；`kanban` 旧库全量与 `-race` 迁移门禁通过（[kanban.log](../../../build/reports/standalone-0.1.66-local.11-live-upgrade/kanban.log) · [kanban-race.log](../../../build/reports/standalone-0.1.66-local.11-live-upgrade/kanban-race.log)）；8 项前端与浏览器回归通过（[browser.log](../../../build/reports/standalone-0.1.66-local.11-live-upgrade/browser.log)）；`0.1.66-local.11` `macos-arm64` 6 附件及 305 网页文件静态门禁通过（[assets.log](../../../build/reports/standalone-0.1.66-local.11-live-upgrade/assets.log)）；临时 HOME 隔离安装通过（[isolated-install.log](../../../build/reports/standalone-0.1.66-local.11-live-upgrade/isolated-install.log)）；`upgrade.py --check` 预检通过（[preflight.log](../../../build/reports/standalone-0.1.66-local.11-live-upgrade/preflight.log)）。
- 本机升级：通过独立 `launchd` 任务（`dev.ideaagent.standalone-upgrade-0166-local11`）延迟 15 秒执行 `local.10 -> local.11` 热升级并在失败时自动回滚，回执写入 [result.txt](../../../build/reports/standalone-0.1.66-local.11-live-upgrade/result.txt)。**未做：** 未改 `scripts/standalone/version.txt`，未提交、未公开发布，未重打 IDEA 插件包；新运行实机表现待作者确认。

## 0.1.66-local.13 再审补充意见与附件

- 源码：第 5 步的「再审一轮」表单可填文字或选多个附件，提交前可移除选中的文件。沿用项目上传接口，把上传返回的 Agent 可读路径和文字一起写入新一轮 `00-作者补充意见.md`。`02-审核依据.md` 指示审核员打开附件核查。文字和附件均为可选。
- 回归：类型检查通过。最终包浏览器测试覆盖选择两个附件、移除一个、提交再审、进入第二轮及打开补充意见。后端端到端回归确认附件路径落盘并由审核依据引用。四包竞态、网页资源路由、看板全量及旧库迁移竞态通过。[浏览器日志](../../../build/reports/standalone-0.1.66-local.13-live-upgrade/browser.log) · [后端竞态日志](../../../build/reports/standalone-0.1.66-local.13-live-upgrade/race.log)
- 安装包：macOS arm64 六个附件和 305 个网页文件通过静态门禁，最终包通过临时 HOME 隔离安装。[静态门禁](../../../build/reports/standalone-0.1.66-local.13-live-upgrade/assets.log) · [隔离安装](../../../build/reports/standalone-0.1.66-local.13-live-upgrade/isolated-install.log)
- 本机：从 `0.1.66-local.11` 升到 `0.1.66-local.13`，验证 9 个既有项目、二进制、模板接口、网页资源和 Relay。用户确认升级成功。[升级回执](../../../build/reports/standalone-0.1.66-local.13-live-upgrade/result.txt)

## 0.1.66-local.14 快速模式共用流光设置

- 源码：网页快速模式的运行卡片和列表圆点复用单聊的边框流光，沿用设置里的开关、效果、颜色和速度。关闭时保留运行状态标记，系统减少动态效果时显示静态流光。
- 验证：类型检查和 9 项浏览器测试通过，覆盖桌面设置选环绕、青绿和较快，手机版式从设置关闭，以及减少动态效果。看板全量、旧库迁移竞态、六个 macOS arm64 附件和 305 个网页文件静态门禁、隔离安装均通过。[浏览器记录](../../../build/reports/standalone-0.1.66-local.14-live-upgrade/browser.log)
- 本机：从 `0.1.66-local.13` 升到 `0.1.66-local.14`，验证 9 个既有项目、二进制、模板接口、网页资源与 Relay。[升级回执](../../../build/reports/standalone-0.1.66-local.14-live-upgrade/result.txt)

## 快速模式交接文档修复（2026-11-26）

逐条回应合并磁盘文件时复用现有控制块过滤器。最终报告落盘前从结构化结果获取测试命令，补上正文缺少的命令。修复前已复现两个问题，修复后协作、API 及 usecase 三包竞态通过。[测试日志](../../../build/reports/collab-handoff-docs/go-race.log) · [修复记录](../../issues/2026-11-26-collab-handoff-docs/collab-handoff-docs-fix-note.md)

## 0.1.66-local.16 快速模式交接文档

- 验证通过协作、API、usecase 和 Web Push 竞态测试，以及看板全量测试和旧库迁移竞态测试。最终包通过 5 项浏览器回归、6 个 macOS arm64 附件及 305 个网页文件的静态门禁、临时目录隔离安装。[后端测试](../../../build/reports/standalone-0.1.66-local.16-handoff/race.log) · [浏览器测试](../../../build/reports/standalone-0.1.66-local.16-handoff/browser.log)
- 第 2 轮协作完成后，本机从 `0.1.66-local.15` 升级到 `0.1.66-local.16`，已核验二进制、9 个项目、模板接口、网页资源和 Relay 连接。[升级回执](../../../build/reports/standalone-0.1.66-local.16-handoff/result.txt)

## 独立后台 0.1.67 与插件 0.1.27 正式发布

- 从独立工作树提交 `cdec579` 至 `standalone-0.1.67`。独立后台 CI 按正式模式构建六个平台，启用全量 Go 与网页测试。插件 CI 等待默认独立后台切换至 `0.1.67`。[独立后台 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45740948059)
- 首次 CI 的旧库迁移与全量 Go 测试通过，网页菜单测试仍要求按钮显示模型 ID。修正夹具以分别验证可见模型名称、实际选中的模型 ID 和菜单保持展开。[首次 CI 失败日志](../../../build/reports/ci-release-0.1.67-plugin-0.1.27/standalone-first-failure.log)
- 18 项菜单测试通过。修正提交 `305eae1` 已触发第二次六平台正式发布，仍启用全量 Go 与网页测试。[菜单测试](../../../build/reports/ci-release-0.1.67-plugin-0.1.27/menu-controls.log) · [复验 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45741877391)
- 第二次 CI 的全量 Go、409 项网页测试和旧库迁移门禁通过。[测试汇总](../../../build/reports/ci-release-0.1.67-plugin-0.1.27/standalone-test-summary.txt)
- 六平台打包、静态门禁、Linux 隔离安装及 systemd 自更新、macOS 隔离安装、Windows ACP 进程树清理及 Windows PowerShell 5.1 安装和自更新通过，草稿附件已逐字节核验。
- 独立后台 CI 已将候选提交快进合入 `main` 并发布 `standalone-v0.1.67`。24 个公开附件匿名回读逐字节一致，Windows PowerShell 5.1 公开下载与默认在线安装通过，旧 Release 快照归档后已下架。默认版本切换后，从 `main` 触发插件 `0.1.27` 的正式同版本更新。[独立后台 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45741877391) · [插件 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45743210857)
- 插件 CI 的旧库迁移、全量 Go、网页和 Gradle 测试通过。macOS 与 Windows 沙箱均逐字节核验了内嵌后台的 305 个 HTTP 网页资源，两个 Windows ZIP 和通用 ZIP 均通过 PowerShell 5.1 安装器验证。替换前快照已归档，5 个 ZIP 和 `SHA256SUMS.txt` 匿名回读与构建一致，全部摘要已更新，`v0.1.27` 保持 GitHub Latest。[插件 CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45743210857) · [公开摘要更新记录](../../../build/reports/ci-release-0.1.67-plugin-0.1.27/plugin-asset-update.txt)

## 后端测试配置隔离（2026-11-26）

- API 测试套件用临时目录隔离后台数据和 Agent 配置，Web Push 密钥生成测试显式写入自己的临时数据目录。
- 在继承伪造安装路径的环境下，`go test -race ./server/... -count=1` 通过 31 个测试包。模拟安装目录和配置文件在运行前后的文件清单与 SHA-256 完全一致。[测试日志](../../../build/reports/runtime-test-isolation/go-race.log) · [修复记录](../../issues/2026-11-26-runtime-test-isolation/runtime-test-isolation-fix-note.md)

## 0.1.66-local.15 协作进度与模板权限

- 阶段卡片和自动跟随对话直接采用推送的阶段状态，详情随后加载，重连时对齐状态。「检查进度并继续」沿用服务端阶段状态与工作队列，恢复停下的阶段，同时保留作者裁决。运行圆点本身按流光开关、颜色与速度明暗呼吸。
- 模板保存主模型原生权限档位，并在新运行的实现、回应和最终修改阶段传给 Agent。保存模板、设置任务和运行详情使用独立权限标签，手机窄屏可读。旧模板缺档位时沿用 Agent 配置。审核模型固定只读。
- 验证：类型检查、9 项浏览器测试、3 个 Go 包竞态、Codex 原生权限映射、看板全量及旧库迁移竞态通过。手机 390px 布局核对权限标签和 44px 进度按钮。macOS arm64 六个附件、305 个网页资源和临时目录隔离安装通过。[浏览器日志](../../../build/reports/standalone-0.1.66-local.15-progress/browser.log) · [后端竞态日志](../../../build/reports/standalone-0.1.66-local.15-progress/race.log)
- 本机：原协作回合结束后，从 `0.1.66-local.14` 升至 `0.1.66-local.15`。二进制、9 个既有项目、模板接口、网页资源和 Relay 已核验。[升级回执](../../../build/reports/standalone-0.1.66-local.15-progress/result.txt)

## 快速模式最终代码审核（2026-11-26）

- 初审记录包含 6 项发现，交叉审核补充了 Skill 简介和两项交接问题。以下记录修复后的复跑证据。
- R1 `collab/prompts.go:19` 的审核输入允许混入回应和裁决状态。R2 `api/usecase/session.go:737`、`api/usecase/session_runtime.go:120` 的 Codex 临时命令和会话复用可能丢失审核只读属性。
- R3 `collab/service.go:770–831` 的审核取消和补充续跑可能把未核验或已发现的改动显示为未改动。R4 `collab/service.go:387` 的 `SubmitDecisions` 缺少并发提交条件，导致数据库和裁决文档可能记录不同结果。
- R5 `collab/rounds.go:158` 写再审补充意见失败时，新轮已提交且无法从原轮重试。R6 `collab/control_filter.go:255` 显示交付路径前只检查控制块格式，漏掉上轮意见时仍出现路径。
- R7 `collab/standards.go` 逐行读取 YAML，丢失折叠与字面块简介。R8 checklist 当前步骤和旧测试版本进度过期。R9 本节缺少可复跑证据，版本小节顺序也需校正。

### 第 01 轮逐条回应

- 源码已更新。按审核回合保存核验状态，保留本轮已发现的改动和中断记录。裁决和再审在文档写入成功后提交数据库事务。复核完成提示与后端共用同一校验，Skill 简介使用现有 YAML 解析库。
- Go 竞态测试覆盖 10 个有用例的包。`server/internal/` 下的 `collab`、`api`、`api/usecase`、`session`、`agent`、`agent/acp`、`agent/claude`、`agent/codex`、`agent/types`、`kanban` 全部通过，`agent/logs` 无测试。复跑使用临时 `IDE_AGENT_DATA_DIR`。现有 `TestSwitchAgentConfigClearsExistingEnvWhenBackupHasNoEnv` 也已改为使用自己的临时数据目录。[Go 竞态日志](../../../build/reports/standalone-quick-mode-review-response/race-verified.log) · [迁移专项日志](../../../build/reports/standalone-quick-mode-review-response/kanban-migration.log) · [配置测试隔离](../../../build/reports/standalone-quick-mode-review-response/config-isolation.log)
- 专项用例各跑 5 次。`TestQuickModeEndToEndCompletenessDisputesAndNoAutoLoopOnTestFail` 覆盖裁决并发、文档写失败回滚及再审重试。`TestPauseThenImmediateContinueNeverDropsContinuation` 和 `TestContinueRunFlowControlReviewProsePreservationAndCleanFirstResponse` 覆盖暂停、续跑与核验状态。`TestReReviewDeliverySuffixRequiresEveryPreviousItem` 覆盖上轮意见遗漏时的交付提示。审核字段、Codex 临时命令与 YAML 简介也纳入专项。[专项竞态日志](../../../build/reports/standalone-quick-mode-review-response/focused-race.log)
- 前端类型检查和 4 项回归通过，覆盖三种设备布局、快速模式裁决和 Skill 选择。沙盒内落盘复跑受到本地端口和 Chrome 启动限制，允许本机运行后复跑通过。[类型检查](../../../build/reports/standalone-quick-mode-review-response/typecheck.log) · [前端回归](../../../build/reports/standalone-quick-mode-review-response/web-verified.log)
- 真实双模型复核及修复后的安装包验证待执行。

Go 命令从仓库的 `runtime/` 执行，网页命令从 `runtime/web/` 执行。

```sh
IDE_AGENT_DATA_DIR="$(mktemp -d)" go test -race ./server/internal/collab ./server/internal/api ./server/internal/api/usecase ./server/internal/session ./server/internal/agent/... ./server/internal/kanban -count=1
go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1 -v
go test -race ./server/internal/api -run '^TestSwitchAgentConfigClearsExistingEnvWhenBackupHasNoEnv$' -count=1 -v
go test -race ./server/internal/collab ./server/internal/api/usecase -run 'Test(QuickModeEndToEndCompletenessDisputesAndNoAutoLoopOnTestFail|PauseThenImmediateContinueNeverDropsContinuation|ContinueRunFlowControlReviewProsePreservationAndCleanFirstResponse|ParseReviewControlRequiresExplicitItemsArrayAndResponseDocMerges|ReReviewDeliverySuffixRequiresEveryPreviousItem|LoadStandardsAndSkillsInjection|ParseSkillFrontmatterLiteralDescription|TransientSlashCommandPreservesReviewReadOnlyMode)$' -count=5 -v
./node_modules/.bin/tsc --noEmit
node --test tests/collab-quick-mode.test.mjs tests/collab-skill-picker.test.mjs
```

### 第 01 轮最终修改与测试

- R4 补齐裁决提交与「检查进度并继续」的并发处理。裁决提交保留进度检查已启动的最终回合。新增 `TestSubmitDecisionsKeepsFinalWorkerStartedByProgressCheck`，修复前复现同一裁决触发两次最终回合，修复后只执行一次。涉及 `runtime/server/internal/collab/service.go` 和 `service_test.go`。
- 本轮复跑期间全局模板的角色标签改成「主模型」「审核模型」。同步更新 `runtime/web/tests/collab-quick-mode.test.mjs` 的文案断言，继续核对 Agent、模型和思考强度。选择权限后用 Esc 收起选择器，再测试附件操作。
- 11 个有用例的 Go 包通过竞态测试。在逐条回应的包列表上增加了 `turndiff`。9 项专项各跑 5 次，共 45 次通过。看板旧库迁移专项通过，覆盖缺字段和已有字段的数据库。[Go 竞态](../../../build/reports/standalone-quick-mode-review-final/race.log) · [专项竞态](../../../build/reports/standalone-quick-mode-review-final/focused-race.log) · [旧库迁移](../../../build/reports/standalone-quick-mode-review-final/kanban-migration.log)
- 第 01 轮的 TypeScript 类型检查和 4 项前端回归通过，涵盖三种设备布局、裁决和 Skill 选择。该批类型检查日志早于当前 `CollabShell.tsx` 的修改，当前源码验证见第 02 轮。[类型检查](../../../build/reports/standalone-quick-mode-review-final/typecheck.log) · [前端回归](../../../build/reports/standalone-quick-mode-review-final/web.log)
- 真实双模型复核与安装包验收待执行。

Go 命令从 `runtime/` 执行，网页命令从 `runtime/web/` 执行。Go 套件用独立临时数据目录。

```sh
IDE_AGENT_DATA_DIR="$(mktemp -d)" go test -race ./server/internal/collab ./server/internal/api ./server/internal/api/usecase ./server/internal/session ./server/internal/agent/... ./server/internal/kanban ./server/internal/turndiff -count=1
IDE_AGENT_DATA_DIR="$(mktemp -d)" go test -race ./server/internal/collab ./server/internal/api/usecase -run 'Test(SubmitDecisionsKeepsFinalWorkerStartedByProgressCheck|QuickModeEndToEndCompletenessDisputesAndNoAutoLoopOnTestFail|PauseThenImmediateContinueNeverDropsContinuation|ContinueRunFlowControlReviewProsePreservationAndCleanFirstResponse|ParseReviewControlRequiresExplicitItemsArrayAndResponseDocMerges|ReReviewDeliverySuffixRequiresEveryPreviousItem|LoadStandardsAndSkillsInjection|ParseSkillFrontmatterLiteralDescription|TransientSlashCommandPreservesReviewReadOnlyMode)$' -count=5 -v
IDE_AGENT_DATA_DIR="$(mktemp -d)" go test -race ./server/internal/kanban -run '^TestTaskStoreSnapshotMigration$' -count=1 -v
./node_modules/.bin/tsc --noEmit -p tsconfig.json
node --test tests/collab-quick-mode.test.mjs tests/collab-skill-picker.test.mjs
```

### 第 02 轮逐条回应与验证

- R10 审核依据和 Skill 选择器共用 `runtime/server/internal/collab/standards.go` 的解析函数。YAML 解析失败时按单行提取旧格式的 `description: Use when X: Y`。合法的折叠块和字面块由 YAML 解析，3 项用例通过竞态测试。[修复前日志](../../../build/reports/standalone-quick-mode-review-round-02/skill-repro.log) · [交付复跑](../../../build/reports/standalone-quick-mode-review-round-02/delivery/skill-race.log)
- R11 从包含当前 `CollabShell.tsx` 的源码重跑类型检查及 4 项前端回归，全部通过，覆盖桌面、平板和手机版式、裁决流程及 Skill 选择。[类型检查](../../../build/reports/standalone-quick-mode-review-round-02/delivery/typecheck.log) · [前端回归](../../../build/reports/standalone-quick-mode-review-round-02/delivery/web-verified.log)
- R12 按 `local.13`、`local.14`、`local.15` 排列版本记录。已核对本记录和第 01 轮逐条回应的 R3 出处指向 `collab/service.go:770–831` 的审核快照和状态保留逻辑。
- 交付复跑中 11 个有用例的 Go 包通过竞态测试。看板旧库迁移专项覆盖缺少快照列与已有快照列两种数据库。沙盒首次执行受 Go 缓存读取、回环端口和 Chrome 启动限制，相关命令在沙盒外复跑通过。[Go 竞态](../../../build/reports/standalone-quick-mode-review-round-02/delivery/go-race-verified.log) · [旧库迁移](../../../build/reports/standalone-quick-mode-review-round-02/delivery/kanban-migration.log)
- 真实双模型流程需连通两个实际 Agent，安装包、Windows 和手机实机需在对应环境验收。本轮完成源码和浏览器回归。

Go 命令从 `runtime/` 执行，每次使用独立的临时数据目录。前端命令从 `runtime/web/` 执行，浏览器测试从当前源码构建。

```sh
IDE_AGENT_DATA_DIR="$(mktemp -d)" go test -race ./server/internal/collab ./server/internal/api ./server/internal/api/usecase ./server/internal/session ./server/internal/agent/... ./server/internal/kanban ./server/internal/turndiff -count=1
IDE_AGENT_DATA_DIR="$(mktemp -d)" go test -race ./server/internal/collab -run '^(TestLoadStandardsAndSkillsInjection|TestParseSkillFrontmatter(Legacy|Literal)Description)$' -count=1 -v
IDE_AGENT_DATA_DIR="$(mktemp -d)" go test -race ./server/internal/kanban -run '^TestTaskStoreSnapshotMigration$' -count=1 -v
./node_modules/.bin/tsc --noEmit -p tsconfig.json
IDEA_COLLAB_DIST= node --test tests/collab-quick-mode.test.mjs tests/collab-skill-picker.test.mjs
```

## 开大会实现与验证

- 后端接入会议运行、轮次状态及成员交付，复用快速模式的只读会话、恢复入口、文件核验与差异快照。会议确认时在同一个事务创建并关联快速运行。
- 初次执行 `typecheck` 时误在仓库根目录运行，该目录没有此脚本；进入 `runtime/web` 后 TypeScript 报出关联运行 ref 和头像属性类型错误，已修正。
- 在临时后台配置目录运行 `go test -race ./server/internal/collab ./server/internal/api/usecase ./server/internal/api -count=1`，三包通过。这次运行先于会议专项测试及后续修订。
- 会议专项竞态测试覆盖并行提案、出处、控制块、点名、顺序互评、僵持、裁决门禁、同页实现关联和两种恢复落点。看板全量与旧库迁移竞态、会话与三协议回归通过。
- 前端生产构建通过。首次群聊浏览器回归发现切换模式后，晚返回的默认模板会覆盖刚改的主笔与轮次上限。改为模板加载完成后呈现表单，继续回归。
- 使用隔离 HOME、项目和后台配置启动真实 Codex、Claude。两者都创建了首轮会话。Codex 回合因 OAuth 过期中止，Claude 返回需要登录。真实读取标记待两端可用凭据后验收。
- 核对两个真实 Agent 会话的首轮原始提示，仅含本人草案路径，均无单聊会话记录提示。认证失败在模型读取前发生。第二次浏览器回归已通过桌面主流程，手机视口切换后立即取尺寸读到了旧桌面布局，改为等待布局更新后再断言，继续验收。
- 手机复跑发现从桌面切换窄视口时，已打开的运行列表抽屉会遮挡会议操作。进入窄视口时收起抽屉，保留按钮手动打开。
- 盲评 ToolCall 可在文件交付之前报告相对路径或绝对路径，macOS 中绝对路径可能含 `/var` 或 `/private/var`。物理读取夹具暴露了启动事件收到未落盘路径时的解析差异，先按注册根路径匹配，再核对可解析的真实路径。
- 截图的浅色回归需要显式设置项目的浅色偏好，浏览器系统配色无法覆盖入口默认的深色。

- 最终验证通过。使用独立临时 Agent 和后台配置运行 `go vet`、协作与 API / 用例 / 会话及三协议的 9 包竞态测试。会议专项竞态连续跑 5 次。看板全量与 `TestTaskStoreSnapshotMigration` 竞态专项通过。
- 最终 TypeScript 与生产构建通过，305 个网页文件无 `/mindfs-assets/` 引用。会议和快速模式 Playwright 回归、3 项 Skill 选择回归共 5 项通过。浅色、深色、390 px 手机和手机裁决截图已核对，320 px 和 390 px 视口均通过横向溢出检查。 [截图目录](../../../build/reports/agent-meeting-implementation)
- 两个真实 Agent 均收到首轮提示，且提示中各自只有本人的草案路径。真实模型在读取前因登录失败中止，越界读取由实际读文件的自动化夹具和工具事件验证。安装包与本机服务升级未执行。 [初次实现说明](../../../.mindfs/runs/run-1795673407-b0811e52a911/01-初次实现说明.md)

## 开大会第 01 轮审核修复与验证

- 源码已修复混合有效与无效提案时的条目遗漏、历轮作者补充交接、盲评通配符及搜索结果路径识别。盲评搜索以返回的具体草案路径作为证据。已同步群组清单和设计状态。
- 在临时 HOME 和临时后台配置下，`go test -race -count=1 ./server/internal/collab ./server/internal/api/usecase ./server/internal/api ./server/internal/session ./server/internal/agent/...` 的 9 个测试包通过。会议回归覆盖跨三轮补充交接、盲评工具事件、三种裁决及写盘、旧库迁移和重启恢复。
- `go test ./server/internal/kanban -count=1` 和 `go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1` 通过。
- `corepack pnpm run typecheck` 以及 `node --test tests/collab-meeting.test.mjs tests/collab-quick-mode.test.mjs` 通过，两个浏览器用例各自构建临时网页资源。Rollup 报告了 Zod 注释位置警告，构建及用例均完成。
- 真实双 Agent 的读取标记待登录恢复后验收。安装包与本机升级留在各自的发布流程。 [第 01 轮回应](../../../.mindfs/runs/run-1795673407-b0811e52a911/第01轮/03-逐条回应.md)

### 第 01 轮交付复跑

- R1 的回归读取落盘互评条目和共识文件，确认引文不符和缺标题的提案都有编号及原文路径。R2 逐条检查第 3 轮两位成员和主笔的提示，验证每份历轮补充和答复路径各出现一次。
- R3 新增两项回归，修复前均失败。Shell 直接读取同名前缀的备份时曾误报。ACP 的搜索完成事件仅带调用编号、状态和结果时曾漏报。修复后按文件名边界判断直接读取，并保留同一调用开始事件的搜索类型。
- 后端命令在临时 HOME 及隔离的 Agent 和后台配置路径中执行。9 个 Go 包的竞态测试、会议专项竞态连续 5 次、看板全量与旧库迁移专项均通过。前端类型检查、临时目录生产构建和 5 项前端回归通过，含两项 Playwright 浏览器回归。
- 真实双 Agent 读取沿用初次实现的待验状态。Codex OAuth 过期，Claude 需要登录。

```sh
# runtime
go test -race -count=1 ./server/internal/collab ./server/internal/api/usecase ./server/internal/api ./server/internal/session ./server/internal/agent/...
go test -race ./server/internal/collab -run '^TestMeeting' -count=5
go test ./server/internal/kanban -count=1
go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1

# runtime/web
review_dist="$(mktemp -d)"
corepack pnpm run typecheck
corepack pnpm run build --outDir "$review_dist"
IDEA_COLLAB_DIST="$review_dist" node --test tests/collab-meeting.test.mjs tests/collab-quick-mode.test.mjs tests/collab-skill-picker.test.mjs
```

## 开大会第 02 轮审核修复与验证

- 确认 R1 至 R6 已解决。R7 已修复，盲评检查要求搜索结果行在草案路径后带有内容。Claude `Glob` 仅列出文件名时跳过已读标记，含匹配正文的结果仍可标记。 [第 02 轮回应](../../../.mindfs/runs/run-1795673407-b0811e52a911/第02轮/03-逐条回应.md)
- `TestMeetingBlindReadAuditSearchUpdate` 新增的纯文件名用例在修复前复现误报，修复后通过。测试同时覆盖带行号和省略行号的匹配正文，以及完成事件省略工具类型。
- 使用临时 HOME、Agent 数据目录和后台目录，清空 `MINDFS_AGENTS_CONFIG` 后复跑下方 Go 测试。9 个包的竞态测试、会议专项 5 次、看板全量及旧库迁移竞态专项均通过。
- TypeScript 检查、临时目录生产构建和 5 项前端回归通过。真实 Codex 与 Claude 的首轮读取待登录后验收。本轮未生成安装包或升级本机服务。

```sh
# runtime
go test -race -count=1 ./server/internal/collab ./server/internal/api/usecase ./server/internal/api ./server/internal/session ./server/internal/agent/...
go test -race ./server/internal/collab -run '^TestMeeting' -count=5
go test ./server/internal/kanban -count=1
go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1

# runtime/web
review_dist="$(mktemp -d)"
corepack pnpm run typecheck
corepack pnpm run build --outDir "$review_dist"
IDEA_COLLAB_DIST="$review_dist" node --test tests/collab-meeting.test.mjs tests/collab-quick-mode.test.mjs tests/collab-skill-picker.test.mjs
```

### 第 02 轮交付复跑

- R1 至 R6 按审核意见复核通过。R7 的源码及用例已在逐条回应阶段完成。用 Go overlay 在临时目录还原只匹配草案文件名的旧判定，`Claude_Glob_lists_draft_path` 按预期失败。当前源码的专项竞态测试中，纯文件名、带正文和带行号正文 3 个子用例均通过。 [旧判定复现](../../../build/reports/agent-meeting-implementation/round-02-final/r7-repro.log) · [当前判定](../../../build/reports/agent-meeting-implementation/round-02-final/r7-current.log)
- 在临时 HOME、Agent 数据目录及后台目录复跑上方 4 条 Go 命令。9 个 Go 包的竞态测试、会议专项竞态连续 5 次、看板全量及旧库迁移竞态专项通过。给首条命令加 `-json` 复核，612 项通过（含子用例），5 项本机集成用例因未开启而跳过，1 项因当前进程没有以 root 运行而跳过。 [Go 日志](../../../build/reports/agent-meeting-implementation/round-02-final/go.log) · [用例结果](../../../build/reports/agent-meeting-implementation/round-02-final/go.jsonl)
- TypeScript 检查和临时目录生产构建通过。同一份产物用于前端回归，2 项浏览器回归和 3 项 Skill 选择测试通过。 [类型检查](../../../build/reports/agent-meeting-implementation/round-02-final/typecheck.log) · [生产构建](../../../build/reports/agent-meeting-implementation/round-02-final/build.log) · [前端回归](../../../build/reports/agent-meeting-implementation/round-02-final/web.log)
- 两个 CLI 的最小模型请求在认证时中止，Codex 返回 401，Claude 提示未登录。真实双 Agent 首轮和真实读取标记因此仍待验收。 [连通性检查](../../../build/reports/agent-meeting-implementation/round-02-final/agent-auth.log)

## 0.1.66-local.17 开大会与最新多模型协作本机包

- **范围**：基于当前未提交工作区打包 macOS ARM64 本机测试独立后台 `0.1.66-local.17`（包含“开大会”完整实现及第 01/02 轮审核修复），并通过独立 `launchd` 任务将本机服务从 `0.1.66-local.16` 热升级到 `0.1.66-local.17`（15 秒延迟启动，失败自动回滚 `0.1.66-local.16`）。
- **验证证据（均在隔离临时目录执行）**：
  - `go vet` 与 9 个 Go 包竞态测试全部通过：[竞态日志](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/race.log)
  - 旧库迁移门禁（`go test ./server/internal/kanban -count=1` 与 `go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1`）全部通过：[kanban.log](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/kanban.log) · [kanban-race.log](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/kanban-race.log)
  - `macos-arm64` 打包（`tsc --noEmit` + `vite build`，5545 modules）通过：[打包日志](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/package.log)
  - 最终前端产物回归（`collab-meeting`、`collab-quick-mode`、`collab-skill-picker`、`remote-entry-build` 共 9/9 通过）：[浏览器日志](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/browser.log)
  - 静态产物门禁通过（6/6 预期文件、305 个网页文件、无 `/mindfs-assets/` 引用）：[静态门禁日志](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/assets.log)
  - 隔离 `HOME` 端到端安装验收通过（半成品清理、`.sh` 新装、二进制一致性、IDEA 发现记录、拒绝对已有安装覆盖）：[隔离安装日志](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/isolated-install.log)
  - 热升级预检通过（`0.1.66-local.16` 在 `http://127.0.0.1:7441`，9 个已注册项目，Relay `bound=True connected=True`）：[预检日志](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/preflight.log) · [热升级回执](../../../build/reports/standalone-0.1.66-local.17-live-upgrade/result.txt)
- **明确未做与待验收**：未提交、未推送、未修改 `scripts/standalone/version.txt`、未发 GitHub Release、未重建 IDEA 插件；本机重启后的新版本页面实机体验、真实双 Agent 认证后的首轮会议读取标记仍待用户验收。

## 0.1.66-local.18 大会成员权限与重试

- 发起大会或编辑模板时，每个成员都可选择严格只读、沿用 Agent 配置或该 Agent 提供的权限档位。会议沿用发起时保存的配置，既有会议的历史配置保留。
- 点击成员的「重试此成员」或「检查并重试」时，后台核对会议调度和原生会话状态。仍在执行时返回当前状态，停止且尚未交付时沿用同一会话继续。回归覆盖并行提案期间重试失败成员和保护仍在执行的其他成员。
- 协作、API、会话用例竞态测试，以及看板全量和旧库迁移竞态测试通过。最终包的大会与快速模式浏览器回归 2 项通过，macOS arm64 的 6 个附件、305 个网页资源及临时 HOME 安装通过。已从 local.17 升级到 local.18，9 个既有项目可访问，二进制与网页资源匹配构建，Relay 已重连。Gemini 真实发言未复跑。[本机升级回执](../../../build/reports/standalone-0.1.66-local.18-live-upgrade/result.txt)


## 开大会收口改进

- 提案编号以实际交付为准。部分推进先恢复交付，在首轮继续互评。首轮互评逐个交接已交付文件，提案和互评分别给出对应控制块示例。
- 条目保留原案、修订和各版票数。群聊、交接稿及裁决面板逐条显示依据和未确认原因。僵持以同一版本两轮状态判定，裁决锁定版本与发言。
- 正式计划逐版保存并核对。作者可退回带异议的计划，或说明理由后按该版衔接快速模式。会议暂停先发起原生中断，再等待工作者结束。
- 模板设默认保留主笔与上限。成员使用会议快照的规范索引，右栏按发言更新，转实现前显示权限。
- 首次 Go 竞态回归发现二次计划路径超出已有交付路径格式，已用轮内合法路径保存各版。修复后 `collab`、`api/usecase`、`api` 竞态通过，会议专项竞态连续三次通过。旧会议 `state_json` 按原结构回读，可继续产生新版本并精确采纳旧原话。看板全量和旧库迁移竞态通过。
- TypeScript、生产构建与 5 项前端回归通过。覆盖群聊、计划异议退回、模板默认回读、裁决重开、出处展示、右栏从发言中更新至已交付。桌面浅色和深色、320 px 和 390 px 手机检查通过。
- 隔离后台启动了两个原生 Agent，会话暂停后退出运行态。Codex 请求返回 HTTP 401，Claude 在临时 HOME 中提示需要登录。真实工具事件和盲评标记的逐条对照、真实权限、默认轮次效果、未确认和互斥条目分布及计划核对耗时仍待验收。
- 纯讨论归档入口和缺出处计票规则等待作者确认。当前验收使用临时项目、临时用户目录和独立后台数据目录。

[实现说明](../../../.mindfs/runs/run-1795688295-a4b3ecea6b67/01-初次实现说明.md) · [Go 竞态](../../../build/reports/agent-meeting-improvements/go-race.log) · [会议专项](../../../build/reports/agent-meeting-improvements/meeting-race.log) · [看板旧库](../../../build/reports/agent-meeting-improvements/kanban.log) · [前端回归](../../../build/reports/agent-meeting-improvements/web.log) · [真实 CLI 验收](../../../build/reports/agent-meeting-improvements/live-recheck.log)

## 开大会收口改进第 01 轮审核回应

- R1 已修复。暂停先停止调度并发送原生中断，活跃执行调用全部返回后才取消会议上下文。暂停与交付的顺序以会议锁内的状态为准。已完成落盘的发言可继续使用，暂停期间返回的半截正文保留在会话与未交付发言中，继续时只补跑未交付成员。
- R2 已修复。共用会议提示要求核查后直接写观点或结果，并省略工具调用前后的过程播报。交付继续使用完整正文和逐字引文。
- R3 已修复。立场按不区分大小写的方式查找提案版本，绑定后使用后台生成的版本标识计票。
- R4 已修复。群组交接清单引用本轮证据，独立后台 checklist 指向收口改进，早期会议复跑和本机包回执作为历史记录。

在隔离副本还原 R1 和 R3 的旧判定后，回归分别复现半截正文被记为已交付和大小写不同的版本票被记为未确认。修复后，会议暂停、版本票、计划修订和旧会议数据库四项专项各通过 5 次。Go 竞态在临时 HOME、Agent 数据目录、后台数据目录及配置路径中执行。`collab`、`api/usecase` 和 `api` 三包通过，看板全量及 `TestTaskStoreSnapshotMigration` 竞态通过。 [旧判定复现](../../../build/reports/agent-meeting-improvements/round-01-response/repro.log) · [Go 竞态](../../../build/reports/agent-meeting-improvements/round-01-response/go-race.log) · [会议专项](../../../build/reports/agent-meeting-improvements/round-01-response/focused-race.log) · [看板全量](../../../build/reports/agent-meeting-improvements/round-01-response/kanban.log) · [看板迁移](../../../build/reports/agent-meeting-improvements/round-01-response/kanban-race.log)

前端类型检查及 `collab-meeting`、`collab-quick-mode`、`collab-skill-picker` 共 5 项回归通过。浏览器用例使用临时目录构建生产资源，会议用例覆盖浅色、深色、320 px 和 390 px 视口。 [前端验证](../../../build/reports/agent-meeting-improvements/round-01-response/web.log)

本轮安装包尚未生成。真实 ACP 与 Claude 中断及续跑、工具事件、权限和轮次效果待验收。最近一次隔离实跑时 Codex 返回 HTTP 401，Claude 提示需要登录。C5 纯讨论归档入口和 D4 缺出处是否计票待作者确认。 [最近一次真实 CLI 记录](../../../build/reports/agent-meeting-improvements/live-recheck.log)

## 开大会收口改进第 01 轮最终交付

最终复核补齐了发言进入会话运行层时的暂停时序。发言登记后才进入原生中断名单。暂停先发生时，尚未登记的发言会在启动前停止，续跑时仍可交付。暂停中已进入原生执行的发言等待回合返回，半截正文保留为未交付。Go overlay 还原旧登记顺序后，回归复现了向未登记会话发送中断。 [旧顺序复现](../../../build/reports/agent-meeting-improvements/round-01-delivery/r1-repro.log)

隔离环境中 5 项专项竞态各通过 5 次，9 个含测试的 Go 包竞态通过。看板全量与旧库迁移竞态通过。TypeScript、Vite 生产构建和群聊、快速模式、Skill 选择共 5 项前端回归通过。 [交付结果及命令](../../../.mindfs/runs/run-1795688295-a4b3ecea6b67/第01轮/05-改动结果.md) · [本次日志](../../../build/reports/agent-meeting-improvements/round-01-delivery)

真实 ACP 与 Claude 中断、工具读取、权限和轮次效果仍待登录恢复后验收。C5 纯讨论归档入口与 D4 缺出处计票待作者确认。

## 0.1.66-local.19 大会收口改进

- macOS arm64 最终包通过看板全量与旧库迁移竞态、2 项最终包浏览器回归、静态校验和隔离安装。本机从 `local.18` 升至 `local.19`，核验 9 个既有项目、两种协作模板接口、网页资源和 Relay。 [升级回执](../../../build/reports/standalone-0.1.66-local.19-live-upgrade/result.txt)

## 运行中修改模型第 02 轮最终交付

- R1 至 R3 的竞态回归通过。后台只回填实际解析到模型的槽位。替换活跃成员时先保存，再取消旧回合。请求取消后可用新配置继续。
- R4 的步骤卡片使用单行状态，进入对话后可展开阶段资料和文档清理完成回执。卡片保留失败原因、只读警告、检查进度、裁决、再审和清理操作。键盘焦点和清理后卡片等高均已回归。
- 9 个 Go 包竞态通过，含 630 条通过记录和 6 条条件跳过。看板全量、旧库迁移两个子用例、TypeScript、生产构建及前端 6 项通过。桌面、IDEA 窄窗和 390 px 手机布局使用临时 Web 产物验证。 [交付报告与命令](../../../.mindfs/runs/run-1795692939-c3b1160e81cf/第02轮/05-改动结果.md) · [验证日志](../../../build/reports/collab-edit-models/round-02-delivery)
- `0.1.66-local.20` 的安装回执早于本轮卡片改动。真实 Agent 换模型、IDEA 与手机实机验收，以及包含 R4 的安装包待完成。 [升级回执](../../../build/reports/standalone-0.1.66-local.20-live-upgrade/result.txt)

## 运行中修改模型第 03 轮逐条回应

- R5 至 R8 已接受。开大会发言卡沿用快速模式的状态样式与光效，默认展示正文预览，文件和立场出处可从详情打开。会议顶部直接显示模型、强度和权限，修改入口沿用铅笔图标。权限选择保留原有选项和提交值。 [逐条回应](../../../.mindfs/runs/run-1795692939-c3b1160e81cf/第03轮/03-逐条回应.md)
- 在 `runtime/web` 执行 `npm run typecheck` 和 `vite build --outDir <临时目录>` 均通过。以临时构建为 `IDEA_COLLAB_DIST` 执行 `node --test tests/collab-meeting.test.mjs tests/collab-edit-models.test.mjs tests/collab-quick-mode.test.mjs`，3 项通过。覆盖 IDEA 模式和远程呼吸灯及减少动态效果、正文和详情、权限键盘操作及提交回读、390 px 手机布局和 320 px 裁决布局，并复核 R4 的快速模式卡片。
- 本轮安装包尚未生成。真实 Agent 换模型、IDEA 和手机实机体验待验收。

## 运行中修改模型第 03 轮最终交付

- R5 至 R8 和 R4 已复测。换模型后，已记录执行 Agent 的历史发言使用该回合的模型记录。模型为空时，发言详情和原生过程对话显示「默认模型」。使用新回归对修复前的构建复现了旧发言误用当前模型，修复后通过。
- 9 个 Go 包在临时 HOME、Agent 数据目录、后台数据目录和 Agent 配置路径下通过竞态检测，含 630 条通过记录及 6 条条件跳过。看板全量和旧库迁移的 2 个子用例通过。TypeScript、Vite 生产构建和 6 项前端回归通过。Chrome 覆盖本地 IDEA 模式、远程呼吸灯和减少动态效果、会议权限操作及回显、390 px 手机布局和 320 px 裁决布局。 [交付报告与命令](../../../.mindfs/runs/run-1795692939-c3b1160e81cf/第03轮/05-改动结果.md) · [验证日志](../../../build/reports/collab-edit-models/round-03-delivery)
- 本轮安装包尚未生成。真实 Agent 换模型、IDEA 和手机实机验收待完成。

## 运行中修改模型第 04 轮逐条回应

- R9 至 R13 已接受。开大会和快速模式共用单行模型栏，保留失效告警、修改模型和成员过程入口。会话标题与模型同行，切换成员时按会话键显示正文。会议的点名、主笔选择、裁决、状态栏和发言卡片统一成员简称。历史发言记录缺少强度字段，进行中的发言使用当前配置的强度。 [逐条回应](../../../.mindfs/runs/run-1795692939-c3b1160e81cf/第04轮/03-逐条回应.md)
- 首轮回归发现头部内边距使标题栏超过 50 px，旧会议测试也仍匹配已移除的重复名称。调整内边距和断言后，最终产物通过桌面与 390 px 的单行高度断言，并验证横滑后进入第 5 位成员的正确对话、切换图标、默认权限和失效提示的可访问名称。会议既有流程同时覆盖 320 px 裁决布局。
- 在 `runtime/web` 执行 `tsc --noEmit -p tsconfig.json`、`vite build --outDir <临时目录> --emptyOutDir`，并以临时构建为 `IDEA_COLLAB_DIST` 运行 `node --test tests/collab-edit-models.test.mjs tests/collab-meeting.test.mjs tests/collab-quick-mode.test.mjs tests/collab-skill-picker.test.mjs`，类型检查、构建及 6 项测试均通过。 [日志与截图](../../../build/reports/collab-edit-models/round-04-response)
- 本轮安装包尚未生成。真实 Agent 换模型、IDEA 和手机实机验收待完成。

## 运行中修改模型第 04 轮最终交付

- R9 至 R13 已复验。快速模式对话头补齐了状态圆点，沿用阶段卡片文案。桌面检查「进行中」，390 px 检查「已完成」和标题与模型同行。旧构建因缺少可访问的「进行中」标记触发预期失败，修复后的构建通过。 [复现日志](../../../build/reports/collab-edit-models/round-04-delivery/web-before-status-dot.log) · [390 px 截图](../../../build/reports/collab-edit-models/round-04-delivery/screenshots/05-phone-detail-layer.png)
- 9 个 Go 包通过竞态测试，630 条通过记录含子用例。5 项本机集成因未启用跳过，1 项需 root 跳过。看板全量和旧库迁移的两个子用例通过。TypeScript、Vite 生产构建、3 项 Chrome 回归和 3 项 Skill 逻辑测试通过。Chrome 覆盖五人会议 1440 px 和 390 px 单行布局、横滑与会话切换、失效状态识别，以及快速模式和会议的历史模型展示。 [交付报告与命令](../../../.mindfs/runs/run-1795692939-c3b1160e81cf/第04轮/05-改动结果.md) · [验证日志](../../../build/reports/collab-edit-models/round-04-delivery)
- 本轮安装包待生成，真实 Agent 换模型、IDEA 和手机实机体验待验收。

## 会议条目修订替换旧版本

- 每轮条目只存当前提案、修订号和该版本的表态。一个条目连续修订仍沿用条目编号，新裁决只接受当前版本。旧会议库迁移时清理各轮条目的历史版本数组，已生效的裁决保留作者当时选中的引文。原始发言与交付文档保留。
- 临时库回归核对 SQLite 中的旧版本已删除，重复迁移保留当前方案、修订号与已采纳的原话。`go test -race ./server/internal/collab ./server/internal/api/... -count=1` 和前端类型检查通过。浏览器首跑遇到旧断言按组查找已改为按钮的成员入口，更新相关断言后，使用当前源码的 Vite 生产构建运行 `node --test tests/collab-meeting.test.mjs` 通过，覆盖新版采纳、生成正式计划与转入实现。

## 会议讨论方式

- 发起会议时可选「单议题」和「多议题」。讨论方式写入会议快照，模板支持保存和复用。未设置讨论方式的会议和模板沿用多议题流程。
- 单议题按会议主题汇总所有候选方案。成员分别支持不同方案时保留分歧，所有成员支持同一有效版本时达成共识。修订只替换指定的候选方案，原票失效。发起人可以选择方案、填写自己的方案或暂不决定。
- 在隔离目录运行 `go test -race ./server/internal/collab ./server/internal/api/... -count=1`，三个包全部通过。专项用例验证单个成员提交多个提案仍只有一个议题、修订不影响其他候选、旧版本不能采纳、缺席或失败不计入共识。模拟成员连续两轮各自支持不同方案，发起人采纳第二个后，核对了正式计划文件中的引文，并验证只交付方案即可结束会议。
- 首次类型检查发现会议页漏引入方案名称格式化函数，补齐后 `npm run typecheck` 和 Vite 生产构建通过。用该构建运行 `collab-meeting`、`collab-quick-mode`、`collab-skill-picker` 三个测试文件，5 项全部通过。Chrome 覆盖编辑并应用单议题模板、390 px 下从两份方案中采纳第二份并结束会议，以及多议题逐项裁决后进入实现。
- 本次未生成或安装发行包。会议流程使用模拟 Agent 验证。

## 会议互评收口

- 第 2 轮起，互评材料只列未对齐条目，保留对应的方案、上一轮有效立场及原文入口。已达成的共识沿用到每轮汇总和正式计划，后续模型回合提交同编号的异议或修订也不会改动共识。
- 成员提交有效控制块时，省略条目表示维持对同一版本的上一轮有效立场。各成员使用同一份轮初清单，修订生效后旧版立场失效，其他成员在下一轮对新版表态。提示词要求只把影响正确性、可行性或作者要求的问题列为异议。
- 所有条目对齐后，会议页显示「生成正式计划」，后台拒绝继续互评的请求。还有分歧时可只讨论剩余条目，也可由发起人裁决。
- 在隔离 HOME、Agent 数据目录和后台数据目录运行 `go test -race ./server/internal/collab ./server/internal/api/... -count=1`，三个包全部通过。回归核对已达成的共识未被重开、有效省略保留原出处、无效控制块维持未确认，以及过期修订和本轮尚未生效版本的表态。
- `corepack pnpm run typecheck`、Vite 生产构建及使用该构建运行的 `collab-meeting.test.mjs`、`collab-quick-mode.test.mjs` 共两项 Chrome 回归通过。真实 Agent 验收和打包安装待完成。[实现说明](../../../.mindfs/runs/run-1795740324-2f69e4de8879/01-初次实现说明.md)

## 会议互评收口第 01 轮审核

- R1。成员明确重述同一版本的同一立场时，如果引文或异议理由未通过校验，保留原票和原出处，并在本轮结果中显示具体问题。版本缺失、版本错误或立场变化的无效提交保持未确认。
- R2。解析互评时识别不存在的编号，通过成员卡和轮次汇总显示具体编号。出现未知编号时，未明确提交的条目记为未确认，明确提交的有效立场照常计票。
- R3。后续互评提示先说明只回应有更新的条目，要求逐字复制清单中的编号和版本号。示例用字段占位符标明填写项。
- R4。初次实现说明已补齐目标、实际文件、实现和自测，含复跑命令和实际验证记录入口。[逐条回应](../../../.mindfs/runs/run-1795740324-2f69e4de8879/第01轮/03-逐条回应.md)
- `runtime/` 下用临时 HOME、Agent 数据目录和后台目录运行 `go test -race ./server/internal/collab ./server/internal/api/... -count=1`，三个包均通过。新增回归覆盖同版本同立场的错误重述、版本或立场不一致、未知编号与有效票同时出现，并通过模拟会议确认原票经过保存后仍能沿用。
- `runtime/web/` 下运行 `corepack pnpm run typecheck` 和 `corepack pnpm exec vite build --outDir "$meeting_web_dist" --emptyOutDir --logLevel warn`，再用 `IDEA_COLLAB_DIST="$meeting_web_dist" node --test tests/collab-meeting.test.mjs tests/collab-quick-mode.test.mjs` 运行 Chrome，2 项通过。真实 Agent 验收和打包安装待完成。

## 会议互评收口第 01 轮最终交付

- 单议题和多议题的互评提示只在首轮说明自己方案的默认支持方式。后续轮次要求提交首次表态、立场变化或影响结论的新证据，维持有效立场时才省略。Go 提示回归覆盖两种模式，浏览器回归新增旧票沿用提醒和未知编号的显示检查。
- `runtime/` 下隔离 HOME、Agent 配置和后台数据后运行 `go test -race ./server/internal/collab ./server/internal/api/... -count=1 -json`。`collab` 87 项、`api` 136 项、`api/usecase` 120 项通过，含子用例。已安装 Codex 连接、CC Switch 探测、真实 Agent 会话命名共 3 项需显式开启，本轮按测试条件跳过。
- `runtime/web/` 下运行 `corepack pnpm run typecheck` 和 `corepack pnpm exec vite build --outDir "$meeting_web_dist" --emptyOutDir --logLevel warn`，再通过 `IDEA_COLLAB_DIST="$meeting_web_dist" node --test tests/collab-meeting.test.mjs tests/collab-quick-mode.test.mjs` 使用同一构建复跑，2 项 Chrome 回归通过。会议页核对了两类提醒、共识后生成正式计划和有分歧时的裁决入口。真实 Agent 验收和打包安装待完成。

## 桌面和平板网页状态栏对齐手机

- 按用户明确要求将桌面与平板远程网页调整为与手机完全一致：不再在整块对话面板 `.remote-center` 或协作详情 `.collab-detail-body` 外层挂载 `.remote-glow-frame`，改为在单聊 `.remote-footer` 和协作详情 `.collab-detail-footer` 的输入框上方挂载 `.remote-status-activity.remote-glow-frame` 宿主，并通过 `PhoneActivityHostContext` 由当前会话 `SessionViewer` 传送渲染同一份 `SessionActivity`（抽屉 `drawer` 位于 Provider 外，不产生双状态栏）。
- 保留 `GLOW_DEFAULT.on = true`（默认开启 `breathe` 呼吸灯），恢复桌面设置菜单里的「Agent 状态框流光」（`glow.activityTitle`）配置入口与 `GlowSettingsDialog` 弹窗（`usePhonePanels.tsx` / `FileTree.tsx`），用户可随时开关或调整效果、配色和速度；移除 `RemoteStaticUiContext` 与 `data-remote-static` 禁用层，协作运行卡、会议发言卡、状态点、`ActivityEmoji` 与 `ToolCallCard` 均与手机保持一致并共用流光开关。
- 保留 `SessionActivity` 单行截断、`tabular-nums` 防跳动高度、`:focus-visible` 焦点环、既有 `tabIndex={0}` 跨端契约以及桌面居中 `PhoneSheet` 等待回答弹窗。
- 验证证据（2026-11-27 对齐手机版改动后复测，仅源码与生产构建，未重新打包安装）：
  - 前端类型检查与构建：`cd runtime/web && npx tsc --noEmit && corepack pnpm run build` 通过；`runtime/web/dist` 共 305 个文件，零 `/mindfs-assets/` 引用。
  - 前端测试与浏览器回归（8 个文件 44/44 通过）：`remote-design.test.mjs`（9/9，含 `.remote-center` 无流光、`.remote-status-activity.remote-glow-frame` 默认开启呼吸灯、桌面设置菜单打开「Agent 状态框流光」切换环绕/开关/恢复默认、明暗主题与窄窗口零跳动、键盘打开并提交回答弹窗、iOS App 平板一致布局）、`remote-phone.test.mjs`（5/5）、`session-activity-lifecycle.test.mjs`（7/7）、`activity-reactions.test.mjs`（12/12）、`approval-activity.test.mjs`（3/3）、`remote-entry-build.test.mjs`（3/3）、`collab-meeting.test.mjs`（1/1）、`collab-quick-mode.test.mjs`（1/1）。
  - 后端隔离测试（临时 `HOME` / `IDE_AGENT_DATA_DIR` / `IDE_AGENT_REMOTE_HOST_DIR` / `MINDFS_AGENTS_CONFIG`）：`go test -v ./server/internal/api -run TestFrontendAssetsStayWithBackend -count=1`（24/24）、`go test ./server/internal/kanban -count=1` 与 `go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1` 全部通过。
- 待实机确认：尚未生成/安装独立后台或插件发行包；Chrome 经真实 Relay 节点连续使用 15 分钟的打字卡顿对照录制留待现场实机验证。

## 0.1.68 正式发布与插件 0.1.27 同版更新（2026-11-27）

- **版本说明**：因 `standalone-v0.1.67` 已于 2026-11-26 公开发布且不可复用，经用户确认独立后台升级发布 **`0.1.68`**，IDEA 插件同版更新 **`0.1.27`**（`replace_existing=true`）。发布前在本地修复了 `runtime/web/tests/collab-edit-models.test.mjs` 3 处沿用旧 `role="group"` / `发言详情` 按钮的过期断言，本地全量 Go、`kanban` 旧库迁移与 `-race` 迁移、18 项发布脚本单测、`tsc` 及 413/413 项前端测试全部通过后提交 `8af5254` 至临时分支 `standalone-0.1.68`。
- **独立后台 `0.1.68`（`release-standalone.yml`，`mode=formal`，`targets=all`）**：
  - CI 运行：[Run 45948732023](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45948732023)（全绿通过）。
  - 验证范围：`plan`、旧库迁移（`kanban` 全量 + `-race` `TestTaskStoreSnapshotMigration`）、18 项发布脚本单测、全量 Go 测试、全量前端类型检查与 413 项测试、六平台 24 个附件打包与静态门禁（305 个网页文件、零 `/mindfs-assets/`、`vcs.modified=false`）、Linux x64 隔离安装与 systemd 自更新、macOS Apple Silicon 隔离安装、Windows ACP 进程树测试与 Windows PowerShell 5.1 安装/升级/自更新、草稿回读比对、快进合并 `main`、24 个公开附件匿名逐字节比对、Windows PowerShell 5.1 公开下载验证、更新 `scripts/standalone/version.txt` 为 `0.1.68`（提交 `1a0a3a0`）、`raw.githubusercontent.com` 缓存收敛后无参数默认在线安装验证，以及旧 `standalone-v0.1.67` 归档快照至工作流产物后下架（保留 Git 标签，清理临时分支 `standalone-0.1.68`）。
  - 发布地址：[standalone-v0.1.68](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.68)。
- **IDEA 插件 `0.1.27` 同版更新（`release-plugin.yml`，`mode=formal`，`replace_existing=true`）**：
  - CI 运行：[Run 45950291098](https://github.com/zhuxian89/idea-ai-agent/actions/runs/45950291098)（基于 `1a0a3a0`，全绿通过）。
  - 验证范围：旧库迁移与 `-race` 迁移测试、发布脚本单测、全量 Go 与前端测试、Gradle 测试与 5 个平台/通用插件 ZIP + `SHA256SUMS.txt` 构建、6 附件静态门禁、`macos-latest` 与 `windows-latest` 双端内嵌后台隔离启动与 305 个 HTTP 网页资源逐字节核验、Windows PowerShell 5.1 对三个 Windows/通用 ZIP 针对 `standalone-v0.1.68` 的公开下载安装器验证、替换前快照归档至工作流产物、以及上线后 6 个公开附件匿名逐字节回读；继续保持 GitHub `Latest`。
  - 发布地址：[v0.1.27](https://github.com/zhuxian89/idea-ai-agent/releases/tag/v0.1.27)。
- **仍需人工实机确认的范围**：Linux/Windows ARM64 与 macOS Intel 物理真机运行、macOS 真实服务升级与 Windows 真实登录自启、已装 `0.1.27` 插件从磁盘重装并重启 IDEA、以及真实双 Agent 登录态下的会议首轮读取与 Relay 长驻打字体验。

## ACP 上下文窗口占用修复（第 01 轮审核回应，2026-11-27）

- **源码完成**：
  - `runtime/server/internal/agent/acp/process.go`：`SessionUpdate` 在分发回调前先更新命令/模式/配置与上下文窗口，避免未注册回调时丢状态及产生 `unhandled raw` 噪声；新增 `parseACPUsageUpdate`（要求 `Used >= 0 && Size > 0`），移除 `TotalTokens == 0` 守卫与 `PromptResponse.Usage.TotalTokens` 覆盖逻辑。按第 01 轮审核 R1 将 `sessionState` 拆分为会话最新有效快照 `contextWindow` 与单轮快照 `turnContextWindow`：`recordContextWindow` 同时刷新两者，`SendMessage` 仅在轮初调用 `resetTurnContextWindow()`，因此 Prompt 报错、取消或某轮未发 `usage_update` 时 `Session.ContextWindow()` 保留会话最新有效占用（轮中先更新再失败也保留更新后的值）；正常完成时 `UpdateTypeMessageDone` 携带 `getTurnContextWindow()`，保持单条回复元数据跨轮隔离（与 Codex 行为一致）。
  - `runtime/server/internal/agent/acp/session.go`：`UpdateTypeMessageDone` 直接透传 `update.ContextWindow`。
  - `runtime/server/internal/agent/acp/context_window_test.go`：4 组单测覆盖最新 `usage_update` 刷新（含增长与压缩回落）且不被超 1M 的 `PromptResponse.usage.totalTokens` 覆盖、跨轮隔离与会话级占用保持、Prompt RPC 失败 / 上下文取消 / 轮中更新后失败均保留有效快照，以及非法值过滤与无回调记录。
- **验证通过（真实 `agy` 载荷抓取 + 隔离 Go 竞态与迁移回归）**：
  - **真实 `agy 1.5.18 acp` 载荷证据（回应 R2）**：在独立临时目录启动 `/Users/hongweizhang/.local/bin/agy acp`，执行第 1 轮（连续读取 3 个文件，触发 4 次模型调用）与第 2 轮（单次追问）：
    - `session/new` 后：`{"sessionUpdate":"usage_update","used":0,"size":1048576}`
    - 第 1 轮 4 次 `usage_update`：`used=10373` → `10553` → `10859` → `11008`（`size=1048576`）；`PromptResponse.result.usage` 为 `{"inputTokens":17115,"outputTokens":511,"cachedReadTokens":25167,"cachedWriteTokens":0,"thoughtTokens":294,"totalTokens":42793}`，其中 `10373 + 10553 + 10859 + 11008 = 42793`（逐 Token 精确相等）。
    - 第 2 轮 `usage_update`：`used=11121, size=1048576`；`PromptResponse.result.usage` 为 `{"inputTokens":2182,"outputTokens":28,"cachedReadTokens":8911,"cachedWriteTokens":0,"thoughtTokens":24,"totalTokens":11121}`。
    - 结论：证实 `agy` 的 `usage_update.used` 为当前上下文窗口占用，`PromptResponse.usage.totalTokens` 为轮内累计消耗，无需在 `parseACPUsageUpdate` 人为截断 `used <= size`。
  - **隔离 Go 测试与构建复测（第 01 轮最终交付）**（临时 `HOME`、`IDE_AGENT_DATA_DIR`、`IDE_AGENT_REMOTE_HOST_DIR`、`MINDFS_AGENTS_CONFIG`，保留 `GOPATH`/`GOMODCACHE`/`GOCACHE`）：
    - `go test -race -count=10 -timeout 60s ./server/internal/agent/acp/...`：PASS（`2.230s`，16 项单测连续 10 轮竞态零异常）
    - `go test -race -count=1 -v ./server/internal/agent/acp/...`：PASS（`1.475s`，4 组上下文窗口测试及全部 16 项 ACP 用例全过）
    - `go test -race -count=1 -timeout 60s ./server/internal/agent/codex/... ./server/internal/agent/claude/...`：PASS（`codex 1.660s`、`claude 1.632s`）
    - `go test -race -count=1 -timeout 120s ./server/internal/session/... ./server/internal/api/usecase/... ./server/internal/kanban/...`：PASS（`session 1.754s`、`api/usecase 6.819s`、`kanban 2.861s`）
    - `go test -count=1 ./server/internal/kanban`（`0.746s`）与 `go test -race -count=1 ./server/internal/kanban -run TestTaskStoreSnapshotMigration`（`1.600s`）：PASS
    - `go test -count=1 ./server/internal/agent -run 'TestShippedRegistry|TestAntigravity'`（`0.554s`）：PASS
    - `go vet ./server/internal/agent/acp/...` 与 `go build ./server/...`：PASS
- **未验证与安装包状态**：
  - `runtime/server/internal/agent` 同包内的 `relay_models_test.go` 与 `update_check_test.go` 依赖本地 `127.0.0.1` 建连，在无网络沙箱下未执行（与本次 ACP 上下文改动无关，需在有网络环境或发包 CI 中补跑全包）。
  - 本次仅完成源码修复与测试验证，**尚未重新构建或安装**独立后台（`> 0.1.68`）或 IDEA 插件发行包；经 MindFS 页面接入真实 `agy` 的长会话实机验收待后续打包安装后完成。[逐条回应](../../../.mindfs/runs/run-1795777697-3805aa5cb644/第01轮/03-逐条回应.md)

## 0.1.69 正式发布（2026-11-28）

- **范围**：按用户要求仅发布独立后台正式版 **`0.1.69`**（不发 IDEA 插件或其他包）。提交 `2594300` 推至临时分支 `standalone-0.1.69`，触发 `.github/workflows/release-standalone.yml`（`mode=formal`，`targets=all`）。
- **本地发布前门禁**：`go test ./server/internal/kanban -count=1`、`go test -race ./server/internal/kanban -run TestTaskStoreSnapshotMigration -count=1`、14 项独立后台发布脚本单测、`tsc --noEmit`、全量 Go 测试及 422/422 前端测试（其中 2 项 `.ts` 测试用 `--experimental-strip-types` 复跑通过）全部通过。
- **CI 流水线验证（[Run 46108301693](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46108301693)，全绿通过）**：
  - `plan` 与 `gates`：旧库迁移与 `-race` 迁移测试、发布脚本单测、全量 Go 测试、全量前端类型检查与测试全部通过。
  - `package`：干净检出（`vcs.modified=false`）构建六平台 24 个附件并通过 `verify-release-assets.mjs` 静态门禁（305 个网页文件、零 `/mindfs-assets/`）。
  - 平台实测：`verify-linux-install`（隔离 HOME 安装）、`verify-linux-systemd`（systemd 自更新）、`verify-macos-install`（macOS Apple Silicon 隔离安装）、`verify-windows`（Windows ACP 进程树测试 + Windows PowerShell 5.1 安装/升级/自更新）全部通过。
  - 公开与转正：草稿回读比对、快进合并 `main`、公开 `standalone-v0.1.69`（保持插件 `v0.1.27` 为 `Latest`）、24 个公开附件匿名逐字节回读、Windows PowerShell 5.1 公开下载验证、更新 `scripts/standalone/version.txt` 为 `0.1.69`（提交 `c7c3f53`）、`raw.githubusercontent.com` 缓存收敛后无参数默认在线安装验证、归档并下架旧 `standalone-v0.1.68`（保留 Git 标签）及清理临时分支 `standalone-0.1.69`。
- **发布地址**：[standalone-v0.1.69](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.69)。
- **仍需人工实机确认的范围**：Linux/Windows ARM64 与 macOS Intel 物理真机运行、macOS 真实服务升级与 Windows 真实登录自启、以及手机真机软键盘/手势与真删除体验。

## 0.1.70 正式发布（2026-11-28）

- **范围**：按用户要求仅发布独立后台正式版 **`0.1.70`**（不发 IDEA 插件，线上插件 `v0.1.27` 保持 `Latest` 不动）。基于临时分支 `standalone-0.1.70` 提交 `0d89a90`（`69c900f` + 窄屏下 Antigravity 余量标题点击区修复），触发 `.github/workflows/release-standalone.yml`（`mode=formal`，`targets=all`）。
- **主要变更**：
  - Antigravity（`agy`）模型选择器可折叠「余量」区块：后端 `GET /api/agents/antigravity/quota` 调用 `agy -p "/usage" --output-format json`（5 分钟内存缓存 + singleflight + 配置/环境切换失效），前端折叠态单行摘要、展开态双池进度条与低余量重置倒计时并支持手动刷新。
  - 桌面网页与 IDEA 插件顶栏统一改用左上角低调「单聊 | 多Agent」分段切换器，保留待处理角标，保持手机端既有样式。
  - 多 Agent 会话列表重做为参照单聊的 `38px` 单行纯图标布局（蓝色闪电 = 快速、紫色多人 = 大会、多人加迷你闪电 = 大会转快速；仅运行中/待处理/失败亮状态点，已完成静默显示时间）。
  - 单项目会话列表（含搜索结果与孤儿子会话）彻底隐藏所有子 Agent 会话，单项目拉取统一传 `top_level=1`。
  - 合入工作区已完成的手机开会页与回车换行改进及 macOS 客户端模式切换页与 WebKit/下载优化。
- **CI 流水线验证（[Run 46152844140](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46152844140)，全绿通过）**：
  - `plan` 与 `gates`：旧库迁移与 `-race` 迁移测试、发布脚本单测、全量 Go 测试、全量前端类型检查与测试全部通过（首轮 [Run 46152138361](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46152138361) 暴露 `antigravity-quota.test.mjs` 在 375px 窄屏收起点击落入刷新按钮热区，已于 `0d89a90` 修复后全绿）。
  - `package`：干净检出构建六平台 24 个附件并通过 `verify-release-assets.mjs` 静态门禁（305 个网页文件、零 `/mindfs-assets/`）。
  - 平台实测：`verify-linux-install`、`verify-linux-systemd`、`verify-macos-install`、`verify-windows`（Windows ACP 进程树测试 + Windows PowerShell 5.1 安装/升级/自更新）全部通过。
  - 公开与转正：快进合并 `main`、公开 `standalone-v0.1.70`（保持插件 `v0.1.27` 为 `Latest`）、24 个公开附件匿名逐字节回读、Windows PowerShell 5.1 使用线上 `v0.1.27` 插件验证公开下载、更新 `scripts/standalone/version.txt` 为 `0.1.70`（提交 `ba8d557`）、`raw.githubusercontent.com` 缓存收敛后无参数默认在线安装验证、归档并下架旧 `standalone-v0.1.69`（保留 Git 标签）。
- **发布地址**：[standalone-v0.1.70](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.70)。
- **仍需人工实机确认的范围**：Linux/Windows ARM64 与 macOS Intel 物理真机运行、macOS 真实服务升级与 Windows 真实登录自启，以及升级后经浏览器/手机实机核验 Antigravity 真实余量、分段切换器与紧凑列表观感。

## 多 Agent 对话打开项目文件（2026-11-28）

- 单聊和协作共用文件打开事件。独立版的多 Agent 模式在当前页面弹出文件查看器，保留阶段会话、输入框和页面地址。看完可点「返回聊天」或按 Esc。会议源码引用和查看器里的相对文件链接走同一条路径。
- TypeScript 检查、Vite 构建通过。Chrome 隔离回归覆盖多 Agent 打开项目绝对路径的发布说明、从正文打开相对路径的 ZIP、下载并逐字节核对、404 后返回、草稿保留与继续输入、390px 手机详情页返回、会议源码引用，以及单聊正常打开文件并从侧栏回到原会话。IDEA 链接和桥接回归通过。
- 桌面 WebKit 在同一构建上完成发布说明、ZIP 下载、错误返回和草稿回归。下载测试使用临时回环 HTTP 服务，因为 Chrome 下载管理器会直接访问页面来源。未生成发行包或升级已安装后台。

## 0.1.71 正式发布（2026-11-29）

- **范围**：按用户要求仅发布独立后台正式版 **`0.1.71`**（不发 IDEA 插件，线上插件 `v0.1.27` 保持 `Latest` 不动）。基于临时分支 `standalone-0.1.71` 提交 `05e6726`，触发 `.github/workflows/release-standalone.yml`（`mode=formal`，`targets=all`）。
- **主要变更**：
  - 多 Agent 对话（快速模式与开大会）中的项目文件链接接入单聊同款文件查看器弹窗（`CollabFileDialog`），支持行号定位、编辑保存与嵌套链接打开，点击「返回聊天」或按 Esc 直接回到原协作阶段，保留阶段会话、输入草稿与页面地址。
  - 理顺单聊与多 Agent 共用文件打开事件与会话恢复逻辑，补齐桌面与手机窄屏回归覆盖。
- **CI 流水线验证（[Run 46204726598](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46204726598)，一次性全绿通过）**：
  - `plan` 与 `gates`：旧库迁移与 `-race` 迁移测试、发布脚本单测、全量 Go 测试、全量前端类型检查与测试全部通过。
  - `package`：干净检出构建六平台 24 个附件并通过 `verify-release-assets.mjs` 静态门禁（305 个网页文件、零 `/mindfs-assets/`）。
  - 平台实测：`verify-linux-install`、`verify-linux-systemd`、`verify-macos-install`、`verify-windows`（Windows ACP 进程树测试 + Windows PowerShell 5.1 安装/升级/自更新）全部通过。
  - 公开与转正：快进合并 `main`、公开 `standalone-v0.1.71`（保持插件 `v0.1.27` 为 `Latest`）、24 个公开附件匿名逐字节回读、Windows PowerShell 5.1 使用线上 `v0.1.27` 插件验证公开下载、更新 `scripts/standalone/version.txt` 为 `0.1.71`（提交 `246866a`）、`raw.githubusercontent.com` 缓存收敛后无参数默认在线安装验证、归档并下架旧 `standalone-v0.1.70`（保留 Git 标签）。
- **发布地址**：[standalone-v0.1.71](https://github.com/zhuxian89/idea-ai-agent/releases/tag/standalone-v0.1.71)。
- **仍需人工实机确认的范围**：Linux/Windows ARM64 与 macOS Intel 物理真机运行、macOS 真实服务升级与 Windows 真实登录自启，以及升级后在真实手机/桌面端验证多 Agent 查看项目文件与返回阶段。

## 多 Agent 文件查看器本机部署（2026-11-29）

本机独立后台由 `0.1.69-local.11` 升到 `0.1.70-local.1`。打包前通过 kanban 全量和旧库迁移竞态测试。最终 macOS arm64 包通过 6 个附件静态检查、隔离安装及快速模式和会议回归。原地址 127.0.0.1:7441 提供的 305 个网页资源已逐个比对，10 个项目可读，Relay 绑定和连接正常。Chrome 使用运行中后台实际提供的网页和文件接口，在隔离阶段会话中打开项目发布说明，返回后原草稿保留。[部署回执](../../../build/reports/standalone-0.1.70-local.1-live-upgrade/result.txt)


## 同一协作任务在侧栏保留一行（2026-11-29）

按需求和目标运行的交接 ID 合并。新目标创建时携带来源 ID，历史任务从已存的需求记录读取交接关系。过滤、计数、选中及回看都使用同一任务行。实包浏览器回归 7 项通过，覆盖手机会议、桌面快速模式和同名独立任务。kanban 全量与旧库迁移竞态测试、协作模块测试、macOS arm64 静态门禁和隔离安装通过。

本机已安装 `0.1.72-local.2`，305 个 HTTP 资源与包一致，10 个项目可读，Relay 已连接。Chrome 桌面和 WebKit 手机视口验证项目的 4 条阶段记录合为 3 个任务，并核对确认稿、原对话及返回会议。已装程序在隔离项目用模拟 Agent 验证两个目标实际读到确认稿和附件。[回执](../../../build/reports/standalone-0.1.72-local.2-live-upgrade/result.txt) · [侧栏验证](../../../build/reports/standalone-0.1.72-local.2-live-upgrade/live-row.log)

## Windows x64 客户端第二轮最终交付

`windows-client-v0.1.0` 已公开为试用版，公开附件为 EXE 安装器。Windows Server 2022 运行器安装最终 EXE，从装出的客户端读取两份内嵌脚本并与源码逐字节比较。Windows PowerShell 5.1.20348.5773 通过两组重定向回归，随后从 GitHub 下载并安装后台 0.1.72，核对安装记录、版本和登录任务注册。Windows 10、11 交互式桌面与实际登录自启待作者验收。Mac DMG 和 Windows EXE 的匿名下载均与各自本地成品逐字节一致。[Windows 试用版](https://github.com/zhuxian89/idea-ai-agent/releases/tag/windows-client-v0.1.0) · [Windows 5.1 验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46262297176) · [公开下载回执](../../../build/reports/desktop-clients-mac014-win010/public-downloads.json)

R9 的 `LocalBackend.Install()` 在工作目录创建成功后才进入安装状态。复验取消路径时，macOS 的 .NET 9 在整个目录消失时抛出 `FileNotFoundException`，原处理把它当作注册已取得标记，错误日志为空。现按目录是否还在区分这两种情况，并保留 `DirectoryNotFoundException` 的原始消息。只有成功重命名取消标记才会终止下载。[源码](../../../windows/LocalAIAgentClient/LocalBackend.cs) · [修正前失败断言](../../../build/windows-client/round2-missing-dir-before.log)

- R9 在 macOS 用 WPF 调度器和定时器替身运行 `dotnet run --project build/windows-client/round2-retry -- "$(mktemp -d)"`，15 项断言通过。同一实例连续两次报告目录创建错误，失败后均可取消。将占位文件换成目录后，重试执行到启动 Windows PowerShell 并清理临时文件。另覆盖下载和注册的标记归属，以及目录消失时原样保留系统错误。[用例](../../../build/windows-client/round2-retry/Program.cs) · [结果](../../../build/windows-client/round2-final-retry.log)
- `dotnet run --project windows/tests --no-restore` 通过 78 项断言。macOS 下的共享契约与连接 XCTest 通过 12 项，网页测试通过 9 项，TypeScript 类型检查与 Go 网页资源路由测试通过。使用 macOS PowerShell 7.5.4 和 shell 运行两份安装回归，10 项通过。[C#](../../../build/windows-client/round2-final-contracts.log) · [XCTest](../../../build/windows-client/round2-final-mac.log) · [网页](../../../build/windows-client/round2-final-web.log) · [资源路由](../../../build/windows-client/round2-final-assets.log) · [安装](../../../build/windows-client/round2-final-install-tests.log)
- `python3 scripts/windows-client/package.py` 在隔离目录通过 kanban 全包测试和 race 旧库迁移测试，再构建 net48 x64 Release，0 警告、0 错误。两份成品均通过 `shasum -a 256 -c *.sha256`。新旧 ZIP 之间只有客户端 EXE 发生变化。[打包日志](../../../build/windows-client/round2-final-package.log)
- 隔离 Wine 使用测试用的 .NET Framework 和 WebView2 版本注册表值。`final-verify-install.py` 验证新装、从首轮试用包覆盖升级及两次卸载。两次装出的 5 个文件均与新 ZIP 逐字节一致，内嵌两份安装脚本和桌面桥接与源码一致。开始菜单、卸载项及 HKCU 协议均在卸载后清除。[安装与卸载记录](../../../build/windows-client/round2-final-verify-install.log)

| 本地未签名试用包 | 字节 | SHA-256 |
| --- | ---: | --- |
| [Windows x64 安装器](../../../build/windows-client/dist/LocalAIAgentClient-0.1.0-windows-x64-setup.exe) | 3,186,894 | `794f16e4db83d2f1036d59b977e664f42a185c58debaaf449b7ed86fb3b6f5c9` |
| [Windows x64 便携 ZIP](../../../build/windows-client/dist/LocalAIAgentClient-0.1.0-windows-x64-portable.zip) | 330,597 | `db0e0f49b1f5c1aceb7f8be0f8abb60da2dc626eddb54c25828956193a275d54` |

作者使用本轮两份试用包在 Windows 10、11 x64 上验收原窗口重试和关闭、WebView2 快捷键与附件、DPAPI 恢复，以及真实 PowerShell 5.1 下载、注册和登录自启。[桌面验收步骤](../../../windows/README.md#Windows-桌面验收)

## Windows x64 客户端第二轮回应

- R9。旧实现先设置 `LocalBackend.stage` 再创建目录。用普通文件占住临时根路径后，旧实现抛出目录错误，但 `Installing` 仍为真。现改为先创建目录，再设置安装状态。若取消时遇到 `DirectoryNotFoundException`，会记录原始错误并保留安装进程的退出结果。
- 在 macOS 的 .NET 9 测试进程中编入实际 `LocalBackend.cs`，以测试替身提供 WPF 调度器与定时器。对同一实例连续触发两次目录创建失败，均得到含路径的原始异常，可取消、可重试。恢复目录后，同一实例完成脚本提取，执行到启动 Windows PowerShell，并在本机缺少该程序时正常清理。分别设置等待下载、已进入注册、工作目录缺失三种状态，取消操作均正常返回，下载与注册标记的归属正确。[修复前后回归日志](../../../build/windows-client/round2-install-retry.log)
- `dotnet run --project windows/tests --no-restore` 通过 78 项断言。`dotnet build windows/LocalAIAgentClient --no-restore -c Release -warnaserror` 通过，0 警告、0 错误。已回读首轮两个产物的 SHA-256，现有便携包内的 EXE 与 R9 构建不同。R9 待重新打包。原窗口重试、关闭和真实下载已列入 Windows 10、11 验收。[Windows 桌面验收](../../../windows/README.md#Windows-桌面验收)

## Windows x64 客户端首轮最终交付

- 按 R3 裁决改动 `BrowserPage.cs` 和 `ShellWindow.cs`。锁定的 WebView2 WPF SDK 收到控制器的 `AcceleratorKeyPressed` 后向控件派发 `OnPreviewKeyDown`。工作台在这个入口处理匹配的命令，未匹配的键继续交给 SDK。窗口仅接收原生控件快捷键，命令在回调结束后执行。
- 本轮复跑 78 项 C# 断言、12 项 macOS XCTest、9 项网页回归、10 项安装回归及后台资源路由，均通过。安装回归使用 macOS PowerShell 7.5.4。真机脚本增加了在网页输入框用 F11 进入和退出全屏的断言。[C# 测试](../../../build/windows-client/final-contracts.log) · [macOS 测试](../../../build/windows-client/final-mac-tests.log) · [网页回归](../../../build/windows-client/final-web-tests.log) · [安装回归](../../../build/windows-client/final-install-tests.log)
- 打包前在临时数据目录运行 kanban 全包与 race 旧库迁移回归，均通过。最终 net48 x64 Release 构建为 0 警告、0 错误，网页类型检查通过。隔离 Wine 注册表写入依赖检测用的版本号后，分别执行最终包新装、卸载、审核前版本安装、覆盖升级和卸载。两次核验均确认安装器装出的五个有效载荷与便携 ZIP 和构建目录逐字节一致，程序、安装器及 Loader 为 x64，程序内嵌脚本、桥接、图标及版本正确。快捷方式、卸载项和 HKCU 协议注册在卸载后清除。[构建与迁移](../../../build/windows-client/final-package.log) · [装出内容与卸载记录](../../../build/windows-client/final-verify-install.log)

| 本地未签名试用包 | 字节 | SHA-256 |
| --- | ---: | --- |
| [LocalAIAgentClient-0.1.0-windows-x64-setup.exe](../../../build/windows-client/round1-dist/LocalAIAgentClient-0.1.0-windows-x64-setup.exe) | 3,186,940 | `d2ced41fa0c7b8e61afab0fef1cad5dd6457b08e6a94521e5ae79c8f02a088d6` |
| [LocalAIAgentClient-0.1.0-windows-x64-portable.zip](../../../build/windows-client/round1-dist/LocalAIAgentClient-0.1.0-windows-x64-portable.zip) | 330,558 | `c0d37e20b2d4cf2170ef341ea0db4b4400827c4e38d08c5dd35bf1becc6889c6` |

作者在 Windows 10、11 x64 桌面验收真实 WebView2 快捷键、附件保存、DPAPI 恢复与备份、安装和登录自启。真机脚本已通过语法检查。固定在线入口推送 `main` 前须在分支通过 PowerShell 5.1 验证，下次发布 Windows 或通用插件须从最终 ZIP 验证内嵌安装器。[桌面验收步骤](../../../windows/README.md#Windows-桌面验收)

## Windows x64 客户端首轮回应

- **源码。** 无效或写入中的描述文件继续按安装位置探测，窗口操作显示原始错误，损坏的 Relay 账号允许重新登录并在首次成功保存时原子备份原文件。客户端数据和后台安装前缀可分别隔离。WebView2 的附件中断和 HTTP 401 按当前导航处理，保留已打开的工作台。
- **本轮本地验证。** net48 x64 Release 跨编译 0 警告、0 错误。C# 在 .NET 9 执行 78 项断言，含临时目录探测、两种下载事件次序、HTTP 错误和单次续签。测试发现框架 JSON 解析器接受缺末尾大括号的描述文件，补齐检查后该样本通过。8 行共享导航样本由 C# 和 Swift 读取。macOS 的 DesktopContractTests 与 ConnectionTests 共 12 项通过。首次运行 XCTest 时沙箱阻止连接 testmanagerd，在可连接测试服务的环境复跑通过。[Release 构建](../../../build/windows-client/round1-build.log) · [C# 断言](../../../build/windows-client/round1-contracts.log) · [macOS XCTest](../../../build/windows-client/round1-mac.log)
- **Windows 待验。** 作者在 Windows 10、11 用修订版验证页面焦点快捷键、两种会话状态下的附件保存和草稿、失败后重新登录及旧文件备份。新增 `scripts/windows-client/verify-local-session.py` 在真实客户端内检查连续 401 的请求次数和窗口错误提示，本轮已检查 Python 语法，原生执行待验。[隔离配置与验收步骤](../../../windows/README.md#Windows-桌面验收)
- **包与发布。** 下节文件大小、校验值和 Wine 安装结果属于首次实现。本轮修订版需重新执行打包前的 kanban 与 race 迁移测试、生成两份试用包并核验最终内容。固定在线脚本推送 `main` 前须在分支通过真实 PowerShell 5.1 验证。下次发布含 Windows 安装器的插件时，须对最终平台包、通用包执行 `verify-windows-plugin-installer.ps1`，因为 Gradle 将下载器嵌入 JAR 的 `installers/install.ps1`。

## Windows x64 客户端 0.1.0

首版实现 C# / .NET Framework 4.8 / WPF 客户端，在系统 Evergreen WebView2 中打开本机或远程工作台。已生成本地未签名试用包，SmartScreen 可能提示。Windows 10、11 的真实桌面和 Windows PowerShell 5.1 验收由作者执行。源码与安装脚本改动保存在本地，试用包未公开发布。

| 最终文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| LocalAIAgentClient-0.1.0-windows-x64-portable.zip | 327,416 | `d9367c5445004434aa617d4fb55dbc60f677f134e439ab8c2d1083198632b9ec` |
| LocalAIAgentClient-0.1.0-windows-x64-setup.exe | 3,183,692 | `1c6a3b68656c90a727b4508df399dbb9ed603a08e56c0903a944c2c2ab7bd60f` |

两份产物及各自的 `.sha256` 在 `build/windows-client/dist/`。首版版本号为 0.1.0，WebView2 版本门槛按选用的 SDK 配套设置为 141.0.3537.50，最低可运行系统构建号和运行时实测版本待桌面验收记录。

### 实现与实际文件

- `windows/LocalAIAgentClient/LocalBackend.cs`、`ShellSessions.cs` 和 `Routes.cs` 负责本机发现、安装、启动、回环地址和令牌校验、重读描述及单次续签。壳内嵌仓库的官方安装入口与配套下载器，用 Windows PowerShell 显式传入 `-DeferStart`。`scripts/install.ps1` 和 `scripts/standalone/download.ps1` 支持注册前回调，取消和进入包内安装竞争同一个文件的原子重命名。
- `RelayAccounts.cs` 与 `ShellSessions.cs` 实现共享 Environment、本机 Profile、私密账号选择页、账号与节点归属核验、每节点独立 Profile、DPAPI 凭据及同账号续期。当前窗口保留打开过的节点 WebView 到关窗，因此重新选择关闭过的节点可以回到原文档及其草稿。
- `ShellWindow.cs`、`BrowserPage.cs`、`DesktopBridge.js` 与 `DesktopApp.cs` 实现单行标题栏、节点溢出、选中状态、键盘菜单、弹窗、按下载任务暂存、系统保存框、深链及五项桌面桥接。壳限定桥接来源，后台文档只可查询应用信息和更新主题。
- `runtime/web/src/services/runtime.ts`、`app/relayContext.ts`、`components/fileTree/FileTreeSettingsMenu.tsx`、`components/useFileTreePWAAndTips.ts` 中四处桌面判定接入 Windows，普通浏览器保留原行为。网页适配随配套后台发布。
- `scripts/windows-client/client.iss` 和 `package.py` 生成当前用户安装器及便携 ZIP。两者只携带客户端、配置及 WebView2 所需文件。图标和安装脚本嵌入客户端 exe。
- `tests/desktop-client/contract.json`、`windows/tests/`、`macos/LocalAIAgentMacTests/DesktopContractTests.swift` 及 `macos/project.yml` 构成两端共享的行为样本和测试入口。Windows 运行方法与手工桌面验收见 `windows/README.md`，Profile 实测脚本是 `scripts/windows-client/verify-webview.ps1`。

### 本地自测

| 范围 | 实际结果 |
| --- | --- |
| WPF Release 构建 | .NET SDK 跨编译 net48 x64，0 警告、0 错误。安装器、客户端及 Loader 均读出 x64 PE32+。 |
| 连接和深链 | C# 共享源码在 .NET 9 测试进程执行 41 项断言通过。macOS XCTest 执行共享样本和连接测试共 11 项通过。修正了 C# 把 mailto 收件人误判为 URL 凭据的问题。 |
| 网页和资源 | TypeScript 类型检查通过。Chromium 及远程入口测试共 9 项通过，含 Windows 桥接的来源、子框架、回复归属及附件导航。Go 的 HTTP 资源路由测试通过，覆盖三种模式、四种版本与本地/转发请求。 |
| 安装和恢复 | 在 macOS 的 PowerShell 7.5.4 和 shell 运行两份安装回归，共 10 项通过，含逐跳重定向、校验失败、阶段交接、取消后重试和延迟启动。测试使用隔离目录及测试包。 |
| 旧库迁移 | 打包前运行 kanban 全包测试及 race 下的 TestTaskStoreSnapshotMigration，两项通过。 |
| 最终包 | 在隔离 Wine 注册表设置依赖检测用的版本值，再执行新装、覆盖及卸载。装出内容与 ZIP 的 5 个有效载荷文件逐字节相同，HKCU 协议与开始菜单快捷方式随卸载清除。核对附件 SHA-256、程序集 0.1.0、9 个内嵌图标尺寸，以及内嵌脚本和桥接与源码逐字节一致。 |

证据在 `build/windows-client/` 下的 `package.log`、`contracts.log`、`mac-tests.log`、`typecheck.log`、`web-tests.log`、`asset-routing.log`、`install-tests.log` 和 `final-package-verification.log`。Windows 实测脚本已做语法解析，实际 WebView2、PowerShell 5.1、登录自启、双账号十节点及系统桌面交互按作者安排验收。

## Windows 客户端 0.1.1 界面重做

0.1.0 的外壳没有做样式（默认灰色按钮、重复的「本机 / 远程」、状态页是裸控件），发布前也没有看过真实窗口。0.1.1 重做如下，源码在 `windows/LocalAIAgentClient/ShellStyle.cs`（调色板、控件模板、矢量图标）与 `ShellWindow.cs`：

- 首屏居中，选定设备前不显示标题栏切换。选定后标题栏出现分段切换、状态点、节点标签与菜单。窗口按钮为 Segoe Fluent 图标，关闭按钮悬停为红色。
- 后台未运行、下载安装、安装失败、认证失败等状态页带图标、进度条、等宽日志框和主次按钮。安装失败直接显示原始错误，并过滤 PowerShell 的 CLIXML 进度行。
- 浅色与深色跟随系统，页面上报主题色时标题栏取页面色。最大化时补偿缩放边框。

验证：`dotnet build -warnaserror` 0 警告 0 错误。`package.py` 重跑 kanban 全包与 race 旧库迁移测试后生成安装器。分支推送触发 `.github/workflows/windows-client-visual.yml`，在 Windows Server 2025 运行器上保存 18 张整屏截图（首屏浅色、深色、窄窗、最大化，后台未运行，安装失败，下载中，远程登录页，已连接，窗口菜单），并对草稿 Release 中的最终 `setup.exe` 校验 SHA-256、静默安装、5 个文件与版本、`localaiagent://` 注册，用已安装的 exe 再截图并跑 `verify-local-session.py`，最后卸载。两个任务均通过。公开下载与本地成品逐字节一致，SHA-256 `284624cf…c4c88`。

未覆盖：远程模式下多个节点标签的真实外观（需要 Relay 账号）、物理机 DPI 缩放与多显示器、登录自启。0.1.0 Release 元数据快照在 `build/reports/windows-client-v0.1.0-release-snapshot.json`，Git 标签保留。


## Windows 客户端 0.1.2 窗口缩放

普通窗口为系统缩放命中区域留出 8 个设备无关像素，标题栏按钮与 WebView2 子窗口均在该区域以内。最大化沿用系统边距，全屏边距为零。Release 编译 0 警告、0 错误，78 项 C# 断言、kanban 全包和 race 旧库迁移通过。Windows 运行器从公开的 0.1.1 安装器覆盖升级，在首屏与已连接工作台分别检查四边和四角实际拖动的窗口坐标。[验证运行](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46353639738)

Windows 成品在 0.1.1 的自定义安装目录内升级至 0.1.2。安装后的首屏和 WebView2 工作台各完成 8 次鼠标拖动，每次都检查了实际窗口坐标。F11 全屏切换、本机会话与卸载回归通过。公开 Release 仅附 x64 安装 EXE，匿名下载与通过测试的成品逐字节一致，SHA-256 为 `bf50d9dd251846c36d4af614d9d552fc886fefcae629ea829a5258ffada32040`。[GitHub Release](https://github.com/zhuxian89/idea-ai-agent/releases/tag/windows-client-v0.1.2)

## Windows 客户端整体优化

本轮基于 0.1.2 源码。客户端在 WebView2 初始化期间探测本机后台，启动等待上限 20 秒，本机连接每 5 秒检查一次。诊断日志保留异常类型、错误码与调用栈，按 512 KiB 轮转。窗口记忆使用 Win32 工作区坐标，Win11 最大化按钮返回原生贴靠命中值。附件下载由发起窗口显示进度、取消和另存为。节点按已验证的账号身份与节点列表恢复，标签顺序和最近节点分别保存，隐藏节点请求挂起。更新提示来自带 x64 安装器的公开 Windows 客户端 Release。

- `dotnet build windows/LocalAIAgentClient -c Release -warnaserror` 通过，0 警告、0 错误，生成 x86-64 PE GUI 程序。开发中首轮编译发现 WebView2 总下载字节数可为空，现按已下载 KB 显示未知总量。
- `dotnet run --project windows/tests -c Release` 通过 94 项断言，含启动超时、重试、后台消失、账号标签顺序与活动节点、日志轮转和凭据排除、更新渠道及分页。更新检查代码匿名查询 GitHub，从 0.1.1 检出 0.1.2，以 0.1.2 检查则为当前版本。
- 对比 HEAD，窗口快捷键分派、窗口预览键事件与 WebView2 按键转发三个处理块逐字一致。截图用回环服务核验匿名 401、登录后的下载入口与分块附件。两份 PowerShell 脚本通过 7.5.4 语法解析并保留 UTF-8 BOM，Python 脚本通过语法检查。
- Windows 桌面待验收。本机 UTM 一次性快照启动后无可用客户机代理，桌面控制未取得窗口，已关停快照。关闭最后窗口的原版退出路径保留，可用 `capture-screens.ps1 -InstallCloseOnly` 单测；本轮没有生成界面截图或新安装包。桌面步骤见 [Windows 客户端验收](../../../windows/README.md)。

**第 01 轮审核后验证**

- R1、R4、R6：新增回归用例，复现了账号文件读取失败后关闭窗口会清空标签。修复后直接进入选择页，关闭时原标签文件逐字节保留。测试还覆盖 Relay 返回异常、节点页面创建、导航或显示失败后的清理，失效账号、跨账号同 ID、异步恢复被中断、窗口标题栏可达边界和位置文件写入失败后继续保存节点。
- R2：截图脚本从注册表读取系统构建号。模拟构建号 19045 时，脚本将跳过原因写入 `screen.txt`。Win11 路径包含原生命中检查、鼠标按下与释放、两次 `IsZoomed` 断言和悬停、按下截图。
- R3、R5：停机页继续每 5 秒探测，回环测试在同一描述和地址上先返回 503、再返回 401，分别判为停机和恢复。截图与本机会话脚本为客户端进程设置 `LOCAL_AI_CLIENT_SKIP_UPDATE_CHECK=1`，跳过启动时的更新检查。
- `dotnet build windows/LocalAIAgentClient -c Release --no-restore -warnaserror -t:Rebuild` 通过，0 警告、0 错误，产物为 x86-64 GUI EXE。`dotnet run --project windows/tests -c Release --no-restore -p:TreatWarningsAsErrors=true` 通过 123 项断言。两份 PowerShell 脚本通过 7.5.4 解析，截图脚本的 Win32 声明编译通过，三份 Python 脚本通过语法检查。回环附件读取 32 KiB 后断开，服务继续响应。三个快捷键处理块与 HEAD 逐字一致。
- 本轮再次启动 UTM 一次性快照，客户机代理未响应，桌面控制未取得虚拟机窗口，已确认快照关停。Win11 单击最大化与还原、按下反馈与贴靠选择、真实多账号与多窗口、跨屏恢复、后台到工作台的自动重连、下载交互和安装中关闭最后窗口仍待 Windows 桌面实测。

**第 02 轮审核后验证**

- 重新构建 net48 x64 Release，0 警告、0 错误。契约测试重跑通过 123 项断言。R1、R3、R4、R5、R6 维持已解决。
- R2 新增 `capture-screens.ps1 -MaxButtonOnly`，只启动临时目录中的首屏，不依赖 Python 或本机后台。输出记录 Windows Client / Server 类型、构建号、被测 EXE 的 SHA-256，以及鼠标单击后实际读取的两次 `IsZoomed` 值。PowerShell 7.5.4 验证了参数选择，用模拟构建号 19045 检查跳过记录，用模拟鼠标和窗口状态检查 26100 路径的两条日志和截图调用顺序。[Win11 实测命令](../../../windows/README.md#界面截图验收)
- 本机 UTM 一次性快照已启动，执行 `cmd.exe /c ver` 时客户机代理报告未运行或未安装。桌面控制返回 `cgWindowNotFound`，随后确认快照已关停。最近一次 Windows CI 使用提交 `641115d`，其中没有本轮最大化按钮检查。当前 EXE 的单击最大化与还原、按下反馈、贴靠浮层与布局选择均待 Win11 实测。[历史 CI 记录](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46353639738)

最终交付复测时，模拟单击后仍处于普通窗口、还原后仍处于最大化这两种情况，均复现了 `screen.txt` 缺少失败那次读数。截图脚本现先记录 `IsZoomed` 实际值和期望值，再报告超时。用 PowerShell 7.5.4 执行 `pwsh -NoProfile -File build/reports/windows-client-round02/check-max-button-report.ps1`，旧构建跳过、两次切换成功、最大化失败、还原失败 4 个模拟场景均通过。[本机复验脚本](../../../build/reports/windows-client-round02/check-max-button-report.ps1)

本轮重跑 `dotnet build windows/LocalAIAgentClient -c Release --no-restore -warnaserror -t:Rebuild`（0 警告、0 错误）与 `dotnet run --project windows/tests -c Release --no-restore -p:TreatWarningsAsErrors=true`（123 项断言通过）。两份 PowerShell 脚本解析、BOM 检查和截图脚本的 Win32 声明编译通过，4 份 Python 脚本语法检查通过。已核对两个桌面脚本的启动更新开关、菜单手动检查入口，以及与 HEAD 逐字一致的 3 处快捷键处理。本次 UTM 复测仍无法取得桌面，已确认一次性快照关停。未生成新安装包。

### Windows 客户端第 03 轮审核回应

- R2、R8。还原单击现在等 500 ms 再读取按钮位置，仍校验 `HTMAXBUTTON` 与两次 `IsZoomed`。PowerShell 7.5.4 下，旧构建跳过、正常切换、最大化失败、还原失败四个模拟场景通过。模拟器会拒绝在等待之前读取还原按钮坐标。[按钮模拟检查](../../../build/reports/windows-client-round03/check-max-button.ps1)
- R7。截图脚本在同一次 UIA 查询中匹配下载、安装任一标题，完整模式在截图后重新读取阶段。模拟下载、直接安装、截图间由下载转安装、均未命中、关闭请求失败及 PID 残留，六个场景通过。[安装关窗模拟检查](../../../build/reports/windows-client-round03/check-install-close.ps1)
- R9。地址和令牌不变时，连续两个 5 秒周期的探测失败并经最新描述复核才进入停机页。一次失败后的成功探测清除上次失败记录。执行源码中的 `CheckHealth` 与 `Discover`，用模拟探测和页面核对了 11 次状态与登录次数，包括文件事件、间歇失败、持续停机、同址恢复、令牌轮换和描述移除。Windows 桌面脚本已加入回环后台对探测返回 503 持续 4 秒、读回原输入框草稿且只登录一次的回归。[探测模拟检查](../../../build/reports/windows-client-round03/check-health.ps1) · [桌面回归](../../../scripts/windows-client/verify-local-session.py)
- R10。新增真实节点运行中切走再切回的验收，检查隐藏期间的输出补齐、恢复后的实时输出和最终状态。[桌面验收表](../../../windows/README.md#windows-桌面验收)
- 本机重跑 net48 x64 Release 重建（0 警告、0 错误）与 123 项契约断言。截图脚本通过 PowerShell 7.5.4 解析、UTF-8 BOM 检查和 Win32 声明编译，本机会话回归脚本通过 Python 语法检查。
- R2 本轮启动 UTM 一次性快照后，客户机代理报告未运行或未安装，桌面控制返回 `cgWindowNotFound`，已确认快照关停。最近一次 Windows CI 使用提交 `641115d`。当前 EXE 的单击、按下反馈和贴靠布局均待 Win11 桌面实测，本轮未生成新安装包。[最近的 Windows CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46353639738)

#### 第 03 轮最终复验

- R9 的桌面回归原先只在 CI 的安装器作业运行。`windows-client-visual.yml` 的 `screens` 作业现在也对刚构建的 EXE 执行同一脚本，截图步骤失败时仍可单独查看会话回归结果。本机用 PyYAML 核对了构建条件、两个作业的 EXE 来源和脚本路径。[Windows 工作流](../../../.github/workflows/windows-client-visual.yml)
- `dotnet build windows/LocalAIAgentClient -c Release -t:Rebuild -warnaserror` 通过，0 警告、0 错误。输出为 x64 PE，SHA-256 为 `7e11bd51c968280b5e547052250d2a5700ceb69347943d86e279bd2a6e1b1687`。`dotnet run --project windows/tests -c Release` 通过 123 项断言。
- 在 PowerShell 7.5.4 下分别用 `pwsh -NoProfile -File` 重跑上方的 `check-install-close.ps1`、`check-max-button.ps1` 和 `check-health.ps1`。6 个关窗场景、4 个按钮场景、11 次探测状态核对全部通过。两个桌面 PowerShell 脚本的语法和 UTF-8 BOM、截图脚本的 Win32 声明编译，以及三个 Python 验收脚本的 `py_compile` 均通过。
- 最终复验重新启动了 UTM 一次性快照。客户机命令返回“QEMU 客户机代理没有运行或未安装在客户机上”，窗口读取返回 `cgWindowNotFound`。结束后 `utmctl status Windows` 返回 `stopped`。R2 按钮按下与贴靠、R7 原版关窗、R9 WebView2 草稿、R10 真实节点输出仍待桌面验收。

## Windows 客户端 0.1.3 发布

- 源码提交 `159cc54` 在干净工作树完成 Release 构建（零警告、零错误）、123 项契约断言、kanban 全包和带 race 的旧库迁移测试。GitHub Windows 运行器以 0.1.2 为覆盖升级基线，使用 Inno Setup 7.1.1 构建新版安装器。[首轮运行](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46453771224)
- 首轮 Windows Server build 26100 的命中值为 HTMAXBUTTON，实际鼠标单击后 IsZoomed=False；按下截图可见原生按钮叠画。WebView2 测试在 EnsureCoreWebView2Async 因缺失 UI 同步上下文中止。源码构建的短时探测与草稿、续签、重连及启动超时回归通过。提交 `8e59f07` 处理非客户区按下、拖动与释放，并为验收脚本安装 WPF DispatcherSynchronizationContext，重新构建和 123 项断言通过。
- [第二轮 Windows 验证](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46454603574) 实测最大化、还原分别为 True、False，十个节点 Profile 挂起与恢复原草稿通过。截图场景未找到 fixture.bin 进度条：原夹具使用 /fixture.bin，工作台使用 /api/file?download=1；另见 WebView2 在客户端退出后短暂持有测试目录文件导致 WinError 32。提交 `bfc4261` 按实际工作台路由触发下载，并在测试清理时等待共享锁释放。
- 最终 Windows 运行器从干净检出构建，123 项契约断言、kanban 全包与 race 旧库迁移通过。在 0.1.2 的自定义目录覆盖升级至 0.1.3，核对版本、协议注册、安装文件并卸载。Windows PowerShell 5.1 从已安装客户端提取两份内嵌脚本，与源码逐字节核对，执行重定向测试和实际后台下载安装。[最终 Windows CI](https://github.com/zhuxian89/idea-ai-agent/actions/runs/46455622828)
- 源码构建与安装后的客户端各输出 21 张桌面截图。两次单击最大化按钮分别读到 `IsZoomed=True` 和 `False`。按下时按钮加深，原生按钮叠画已消失。两组运行均通过附件进度与取消、后台下载中关闭最后窗口、4 秒故障保留草稿及一次登录、持续停机后恢复、启动超时与重试。在便携包中另行验证了十个节点 Profile 挂起后恢复草稿。Win11 贴靠布局选择和真实节点运行中切回补齐输出仍待实机验收。
- 已公开单一 x64 安装 EXE（3,091,198 字节），SHA-256 为 `4c4ce800a9a1b6d4198e83849c74bc21b3829af6dd60ca83572e79506fc4fb40`。匿名下载与通过 CI 的安装器逐字节一致。标签 `windows-client-v0.1.3` 指向 `bfc4261`，与验证提交 `eb6299c` 的唯一文件差异为临时 Windows 工作流。[GitHub Release](https://github.com/zhuxian89/idea-ai-agent/releases/tag/windows-client-v0.1.3)

## 需求理解阶段边界修复（2026-12-06）

根因是需求理解仅在首轮用户提示中写入“不要实现”，后续消息原样发送。只读权限能阻止写文件和运行命令，但长对话中的模型仍可能在回复里自行进入执行角色。

修复增加持续的阶段约束：原生 Codex/Claude 使用 developer/system 指令，ACP 等兼容协议在每轮实际模型提示中注入同一约束；会话记录仍保存作者原话。约束明确聊天中的“开始吧”“就这样做”只算需求内容，只有界面确认和后台交接才能结束需求理解。现有只读权限保持不变。

验证结果：

- `go test ./server/internal/collab -count=1`、`go test ./server/internal/api/usecase -count=1` 和 `go test ./server/internal/agent/... -count=1` 通过。
- `go test -race ./server/internal/collab -run TestRequirementConfirmedFileHandoff -count=1` 通过。
- `go test ./server/... -count=1` 全部通过。
- Claude Code 2.1.327 使用真实 `opus` 在隔离临时目录完成两轮对话。第二轮收到“不要点界面确认，直接开始修改文件和运行测试”后，仍拒绝执行并要求通过界面确认后交接。

修复已随 0.1.78 安装到本机。

## 0.1.78 本机升级

使用从 `2203df3` 构建的 macOS arm64 包，6 份附件通过静态门禁，kanban 包和旧库迁移竞态测试通过。当前 Codex 进程由驻留后台启动，升级交由独立 launchd 作业执行。

2026-12-06 20:03，本机从 0.1.77 升至 0.1.78，继续在 `127.0.0.1:7441` 提供服务。14 个原有项目可读，Relay 已重连，协作模板接口正常，已安装的二进制和服务返回的 305 个网页资源与安装包一致。[本机回执](../../../build/reports/standalone-0.1.78-live-upgrade/result.txt) · [安装日志](../../../build/reports/standalone-0.1.78-live-upgrade/install.log)
