# AgentRelay

[English](README.md) · [协作流程](docs/workflow.md) · [接入不同 Agent](integrations/README.md) · [Apache-2.0](LICENSE)

在同一个本地项目里，让人和多个 AI 助手分工、交接、复核。运行 `awb list` 就能看到任务负责人、可并行的工作和需要等待的前置条件。项目负责人可以在网页上暂停任务、要求补证或作出决定。

![用虚构报表项目演示任务进展和待处理事项](docs/dashboard.png)

## 先试一下

推荐使用 Windows 和 Python 3.11 以上版本，含 3.11。在已激活 Python 环境的 PowerShell 中执行以下命令。

```powershell
git clone https://github.com/Wanna001/Agentrelay.git
cd Agentrelay
python -m pip install .
python examples/demo.py
```

演示脚本会新建一个独立的示例文件夹，填入虚构任务并打开浏览器。左下角可以停止服务，也可以在终端按 Ctrl+C。演示目录会保留。

## 用在自己的项目

切换到项目根目录，第一次执行初始化，然后启动网页。

```powershell
awb init --name "示例项目" --profile software
awb start
```

如果终端找不到 `awb`，可在同一个 Python 环境使用 `python -m agentrelay` 替代。初始化只创建 `.agentrelay/`，保留已有的项目说明。再次运行会拒绝覆盖。可以在另一个终端执行任务命令，所有人都从同一个项目根目录操作。

| 需要做什么 | 从哪里开始 |
| --- | --- |
| 看可认领任务和依赖 | `awb list`、`awb plan` |
| 新会话接续 | `awb handoff T101`、`awb inbox T101` |
| 确认任务版本和历史 | `awb show T101` |
| 独立核验和第三方仲裁 | `awb peer`、`awb brief T101` |
| 人工介入 | 网页的「介入与核验」 |

`general`、`software`、`research` 三套预设决定两条任务线的名称。编号沿用 T 和 W 前缀。在 `.agentrelay/config.json` 中可修改项目名、分类名称和默认等级，重启服务后生效。详见[从建单到复核的示例](docs/workflow.md)。

## 使用边界

- 适用于同一台可信电脑、同一份工作目录，当前重点验证 Windows。没有多机同步和强身份认证。
- 参与者需保持稳定署名。路径互斥约束登记操作，编辑器仍能直接修改文件。
- 仅监听本机回环地址。网页授权只登记决定，具体操作仍由执行者实施。不要转发一次性登录链接或对外开放端口。
- 本地状态包含任务内容、署名、文件路径和摘要。不要将其提交到共享仓库。详见[隐私与发布检查](docs/privacy.md)。

运行时无需第三方 Python 包、模型密钥或数据库。使用 [Apache License 2.0](LICENSE)。
