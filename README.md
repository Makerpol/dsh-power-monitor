# dsh-power-monitor

DeepSeek Harness 能耗监控插件：在侧边栏与主面板中展示本机功耗、用电量与电费估算，并统计会话 Token 用量及按 DeepSeek API 刊例价估算的等价成本。

- 功率模型为基于 CPU 占用率的经验估算，面板中可按实际电源规格调整。
- 要求 DSH `>=0.2.2-rc.2`（见 `package.json` 的 `engines.dsh`）。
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