# 架构索引

当前索引覆盖已经核实并落档的模块。

- [跨设备协作](../features/2026-12-24-device-collaboration/device-collaboration-design.md)以来源会话和目标项目关联两端独立聊天。Relay 核对网页身份及节点归属，发起后台按会话提供内置 MCP，接收端按请求 ID 去重。[联调范围](../features/2026-12-24-device-collaboration/device-collaboration-implementation.md)

- [IDEA 会话标签工作集](ui-session-tabs.md)：主聊天区按项目维护少量已打开会话，历史选择和新会话首次发送复用既有选择链路；运行灯读取既有 pending，pending key 原位提升。关闭标签只关闭前端视图，不停止或删除会话；历史页继续提供全部会话和搜索。
- [共用工具活动展示](ui-tool-activity.md)：Codex 与 Claude 的实时与历史工具事实贯通保存、传输和缓存补录；共用语义摘要用于活动行与底部名称，显示可靠终态和可用原生耗时。旧字段可降级，按会话保留显式展开，详情按需共享在途请求并保持阅读位置和原文复制，底部独立计时。历史重复导入按调用合并，混合会话保留可靠归属。闭合段内至少 3 项连续完成普通活动可折叠成组，保持原正文顺序、特殊操作、子项展开和焦点。现状覆盖 F1–F6。
