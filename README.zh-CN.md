# Agent Wrapped · AI 编程年报

用 Claude Code 和 Codex 的本地会话记录生成一张年报海报和一整年的活跃热力图。无需登录、密钥或上传记录。

[**在线体验**](https://technology1521.github.io/agent-wrapped/?lang=zh) · [**下载离线单文件**](https://github.com/technology1521/agent-wrapped/releases/latest/download/agent-wrapped.html) · [English](README.md) · [放到 GitHub 主页](SHOWCASE.md)

[![虚构示例中有 2,663 条编程提示、250 个活跃日和 19 天连续记录。](docs/preview-zh.png)](https://technology1521.github.io/agent-wrapped/?lang=zh)

## 做自己的海报

打开[中文版](https://technology1521.github.io/agent-wrapped/?lang=zh)，或双击下载的 HTML。首页自带一整年的虚构示例。切换 Claude、Codex 和全部，看看不同的提问时段如何改变海报右侧的图案。

1. 选择「导入会话记录」，打开 UTF-8 编码的 `.jsonl` 文件或文件夹。想看两款助手的合计，请一次选中两边的记录。再次导入会替换当前数据。
2. 选择年份和时区。用鼠标或方向键查看每天的提问数和会话数，找出最长连续活跃天数及高峰时段。
3. 选一种配色。公开分享前，可以勾选「在 PNG 和 SVG 海报上隐藏作息规律」。保存 PNG 用于分享，下载 SVG 放在 [GitHub 个人主页](SHOWCASE.md)，或导出 JSON 自行分析。

下面的 `~` 代表用户主目录。

| 编程助手 | 常见目录 |
| --- | --- |
| Claude Code | `~/.claude/projects/` |
| Codex | `~/.codex/sessions/` 和 `~/.codex/archived_sessions/` |

## 一条命令先看示例

安装 Node.js 20 或更高版本和 Git 后，可以生成离线示例。此命令不读取个人会话。

```sh
npx "github:technology1521/agent-wrapped#v1.0.0" --demo --lang zh --html demo.html
```

双击打开 `demo.html`。想用个人记录时，可以先下载源码查看。运行时无需安装第三方依赖。

```sh
git clone https://github.com/technology1521/agent-wrapped.git
cd agent-wrapped
node cli.cjs examples --year 2026 --lang zh
node cli.cjs --local --lang zh --svg my-year.svg --hide-hours
node cli.cjs --local --lang zh --tz Asia/Shanghai --html my-year.html
```

只有传入 `--local` 才会查找默认会话目录。也可以换成指定的文件或文件夹。每次导出请用新的文件名。详见[命令行说明](CLI.md)。

## 数字怎么算

[两份虚构日志](examples)合计 2 次提问、2,200 个 token。读取器会处理重复快照和累计用量。一天至少发出一次提问才计入活跃天数。日志可能缺失用量，统计结果不能代替账单。

[用六次跨年提问复算](CASE.md)，同一份数据在 UTC、上海和纽约分别计入 5、6、4 次提问。[支持格式和限制](FORMATS.md)

## 分享之前

所有解析在本机完成，无分析追踪，也不写入浏览器存储。海报展示汇总数字，图案反映每小时的提问分布。JSON 与 HTML 报告还会显示日期、时区和模型系列。请先预览再分享，保管好原始记录。浏览器一次最多导入 256 MiB，长记录可分批挑选或使用命令行。

开发时用 `npm test` 跑测试，用 `node build.cjs` 生成离线页面，用 `node build.cjs --check` 核对构建结果。[参与开发](CONTRIBUTING.md) · [MIT 许可](LICENSE)
