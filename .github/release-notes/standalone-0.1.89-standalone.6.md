- 单聊里输入 `@` 选择模型，请它只读查看方案或代码。每次可以邀请一个模型，下一句仍由原模型接手，再次点名同一个模型可以继续追问。
- 点击回复下的「审核」，选择审核模型后直接开始。浏览器会记住上次选择。审核时会参考选中回复、之前的需求和对应的改动记录。
- 审核意见直接显示在原对话里。点击「交给原模型核实并修复」，让原模型逐条核实、修复并测试，有分歧的留给你决定。讨论方案时可以只让原模型评估建议。
- 修复了新建聊天收到正式会话编号后，刷新页面可能回到空白会话的问题。

### 指定安装此预览版

macOS 和 Linux

```sh
curl -fsSL https://raw.githubusercontent.com/zhuxian89/local-ai-agent/main/scripts/install.sh | sh -s -- --version 0.1.89-standalone.6
```

Windows PowerShell

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/zhuxian89/local-ai-agent/main/scripts/install.ps1))) -Version '0.1.89-standalone.6'
```
