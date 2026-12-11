# dsh-power-monitor

Energy and cost monitor for DeepSeek Harness — for people running LLMs locally: local power draw and electricity cost, session token usage converted at DeepSeek API list prices, and what running locally saves.

DeepSeek Harness 能耗监控插件：在侧边栏与主面板中展示本机功耗、用电量与电费估算，并统计会话 Token 用量及按 DeepSeek API 刊例价估算的等价成本。

![本机功耗、电费与 Token 成本面板预览](assets/preview.png)

## 主题：本地跑大模型，到底省了多少钱？

本插件主要面向**在自己机器上跑大模型**的用户：

- **电费**：基于 CPU 占用率的经验功耗模型，估算本地推理的功率、累计用电量与电费（面板中可按实际电源规格调整）；
- **Token 账**：统计会话 Token 用量，按 **DeepSeek API 刊例价**换算成等价费用；
- **省了多少**：两者对照，直观展示**本地运行相对直接调用云 API 节省下来的钱**——本地只花电费，云 API 则要按 Token 付真金白银。

## 声明：全程由本地模型完成

本项目的代码、README 与图标**全程由本地模型 Qwen4-35B-A3B 完成**（本地 Basalt 推理，未调用任何云端模型）。本仓库的目的之一即**测试本地模型在真实工程任务上的能力**：仓库设计、编码、调试、文档撰写与插件市场收录申请流程，全部由本地模型 + DeepSeek Harness 驱动完成。

### 本地模型配置

| 项 | 值 |
| --- | --- |
| 模型 | Qwen4-35B-A3B Uncensored（MoE，35B 总参数 / 3B 激活） |
| 权重 | `Qwen4-35B-A3B-Uncensored-NVFP4.basalt`（NVFP4 量化） |
| 推理引擎 | Basalt v0.7.2，OpenAI 兼容接口 `http://127.0.0.1:8080/v1` |
| KV cache | int8 |
| 上下文 | 131072 tokens（输出上限 32768） |
| 解码 | 投机解码（drafter `dflash2`，spec 8） |
| 专家常驻 | resident-experts，常驻预算 5 GiB |
| 视觉 | dynamic（支持图像输入） |

### 机器配置

| 项 | 值 |
| --- | --- |
| CPU | Intel Core i7-9700 @ 3.00GHz（8 核 8 线程） |
| 内存 | 32 GB |
| GPU | NVIDIA GeForce RTX 5060 Ti（16 GB） |
| 操作系统 | Windows 11 Pro（build 26300） |

## 功能

- 侧边栏 + 主面板：实时功率、累计用电量、电费估算；
- 会话 Token 用量、DeepSeek API 刊例价等价成本、本地运行节省对照；
- 功率模型为基于 CPU 占用率的经验估算，面板中可按实际电源规格调整；
- 要求 DSH `>=0.2.2-rc.2`（见 `package.json` 的 `engines.dsh`）；
- 界面文案支持中文 / 英文（`locale/`）。

## 安装

```sh
dsh plugin add github:Makerpol/dsh-power-monitor
```

或在插件页「发现」标签添加收录本插件的插件索引源。

## 结构

| 文件 | 说明 |
| --- | --- |
| `index.js` | 服务端插件入口 |
| `client.js` | Web 客户端（侧边栏入口 + 主面板） |
| `cordis.patch.yml` | bundle 补丁（插入 `dsh-power-monitor` 行） |
| `locale/zh.json`、`locale/en.json` | 中英文案 |
| `icon.svg` | 插件图标 |
| `assets/icon-180.png` | 市场卡片位图图标（180×180 PNG，供 awesome-dsh-plugin 等目录收录使用） |

## 许可

MIT，见 [LICENSE](LICENSE)。