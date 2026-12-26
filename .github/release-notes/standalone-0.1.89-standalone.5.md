- 调整多 Agent 新建页。宽屏并排显示任务和配置，窄屏自动改为单列。切换「一写一审」和「开大会」时，标题随之更新。
- 在项目页打开「我的工具」，或点击聊天回复下方的书签。这个预览版可以保留两种只读工具，分别查看电脑状态和多项目 Git 改动。可以直接调整排序、内存提醒和过滤条件，也能在「修改工具」中请 Agent 调整显示设置。日常刷新不调用模型。
- 「电脑状态」展示运行版本、CPU 和内存。查看其他电脑时，请让对应设备也升级到本版，使用同一账号并开启设备协作。只有存在上次自更新目标记录时，才能核对它和运行版本的差异。
- 「本周建议」从本项目最近的会话标题中寻找重复需求，可以查看依据或保存需求草稿。也可勾选标题，主动交给 Agent 分析。主动调用模型会使用所选 Agent 的额度。
- 在回复下方点击反馈图标，或右键点击协作状态栏，选择要附上的事件和状态。反馈会放入新对话草稿，确认后再发送。填写期望结果可把这次问题记为验收场景。
- 包含异步协作和自动续答修复。Relay 暂时不可用时，含有普通代码注解和包名的提问也能发送。

### 指定安装此预览版

macOS 和 Linux

```sh
curl -fsSL https://raw.githubusercontent.com/zhuxian89/local-ai-agent/main/scripts/install.sh | sh -s -- --version 0.1.89-standalone.5
```

Windows PowerShell

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/zhuxian89/local-ai-agent/main/scripts/install.ps1))) -Version '0.1.89-standalone.5'
```
