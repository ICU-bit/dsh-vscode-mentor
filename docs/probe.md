# 手动陪练技术验证

本轮验证[首版设计](superpowers/specs/2026-12-15-mentor-v0.1-design.md)中的第一个问题：编辑器里没保存的函数能否送到 DSH，得到一条只读提示？

## 结果（2026-12-15）

Windows、VS Code 1.149.1、Node 26.15.0、DSH CLI 0.3.0-rc.2。

| 试验 | 结果 |
| --- | --- |
| `npm test` | 7 项通过。覆盖输入范围、旧结果、停笔计时、拒绝工具与不完整输出、启动错误和错误脱敏。 |
| `npm run test:host` | 真实 VS Code 扩展宿主、真实 DSH 进程、离线测试模型。自动代答弹窗，检查取消和同意两种路径。测试模型收到没有 `return` 的选区、一条消息和空工具列表。编辑器仍有未保存的修改，磁盘仍有 `return`。 |
| `npm run test:live` | 本次环境握手返回 `deepseek-official / deepseek-flash`，请求返回 `MISSING_CREDENTIAL`。尚未收到真实模型回答，不能据此评估教学质量或断言桌面端账号可复用。 |

## 运行

此原型使用 Windows 默认的 Node 安装位置 `%ProgramFiles%\nodejs\node.exe` 和 npm 全局 CLI `%APPDATA%\npm\node_modules\@deepseek-ai\dsh\lib\bin.js`。不需要给项目安装依赖。请使用与验证环境相符的工具版本。PowerShell 示例：

```powershell
npm test
$env:VSCODE_EXE = (Resolve-Path (Join-Path (Split-Path (Get-Command code.cmd).Source) '..\Code.exe')).Path
npm run test:host
```

也可把 `VSCODE_EXE` 设为实际的 VS Code 桌面程序绝对路径。测试在系统临时目录生成独立的编辑器配置、扩展目录和练习项目，仅对该测试进程关闭工作区信任提示。离线模式还有独立的 DSH 主目录和测试适配器；遇到非测试模型名就拒绝发送。测试不依赖个人项目，弹窗本身未做界面自动化。

**真实模型测试可选，可能计费。** 请先确认你自己的 DSH CLI 默认模型已经配置且可用。以下命令使用真实 DSH 配置，自动确认发送一次固定的 Python `add` 练习片段和问题，不需要把密钥交给扩展。期望得到关于返回值的提示，且 `bufferUnchanged` 和 `diskUnchanged` 均为 `true`。请人工确认提示包含验证方法、没有直接代写答案。

```powershell
npm run test:live
```

手动试用：在扩展项目根目录运行 `code --extensionDevelopmentPath="$PWD"`，在新窗口打开可信的本地练习项目，选中一段代码，右键选择 **DSH Mentor: 询问选中代码**。输入问题，核对弹窗里的模型和内容后选择是否发送。取消、切换文件或修改选区会结束本次检查，已发送的内容不能撤回。

## 边界

- 只支持单个本地选区，限 4096 个 UTF-16 代码单元，问题限 500。请求只包含选区、语言和问题，不上传路径或整份项目。部分敏感文件和私钥标记会被拒绝，仍需自行检查选区和问题中的秘密信息。
- 每次用 `--patch` 加载一次性覆盖层，关闭普通 headless 代理执行器，启用 DSH 自身的托管登录服务。扩展不解析凭据、不接管桌面会话、不安装长期插件。子进程先返回默认模型名称，同意后才通过标准输入传输内容。模型服务可能位于云端。CLI 默认模型和桌面当前对话的模型可能不同。
- 直接使用 `llm.stream`，不提供工具或历史，不执行返回内容。超时、断连或返回工具请求时不展示部分答案，不回退到其他服务。临时覆盖层依赖本版 DSH 的服务和配置名称。
- 没有启用后台监听、自动发问或项目规划。停笔策略仅做了定时器测试。下一步要用可用的模型验证反馈质量和耗时，再决定是否适合频繁触发。
