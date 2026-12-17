# A poster for your GitHub profile

[中文说明](#在-github-个人主页展示海报) · [CLI options](CLI.md)

From the Agent Wrapped source folder, try a fictional year first. Add `--hide-hours` to replace the hourly pattern with a fixed design and suppress the terminal summary. In the browser, select **Hide my hourly pattern on PNG and SVG**. Detailed reports still contain the original hours.

~~~sh
node cli.cjs --demo --year 2026 --svg preview.svg
~~~

For your own poster, replace `--demo` with a chosen JSONL file or directory and use a new filename such as `wrapped-2026.svg`. Check the year and time zone. The default is UTC.

| Output | What a reader can learn |
| --- | --- |
| `--svg` | Year, agent selection, prompts, active days, sessions and longest streak. The pattern reflects your hourly activity, including the peak hour. |
| `--html` | The offline viewer embeds an entire year of daily counts, exact dates, time zone, hourly and monthly totals, tools, tokens and model families. |
| `--json` | The detailed summary goes to stdout. Its year list also reveals other years in the input, even across agent filters. |

All three omit chat text, paths and session IDs. **Open the poster locally and decide whether the numbers and work patterns are safe to publish.** Keep the logs and detailed reports private.

Copy only the reviewed SVG to `images/wrapped-2026.svg` in your public profile repository, named after your GitHub username. Add this relative image link to its root `README.md` and preview it before committing.

~~~md
![My 2026 coding activity](./images/wrapped-2026.svg)
~~~

## 在 GitHub 个人主页展示海报

在 Agent Wrapped 源码目录里，先用虚构数据试做一张中文海报。加上 `--hide-hours` 可以换用固定图案，并且不在终端展示统计摘要。浏览器里可勾选「在 PNG 和 SVG 海报上隐藏作息规律」。详细报告仍包含原有时段。

~~~sh
node cli.cjs --demo --year 2026 --lang zh --svg preview-zh.svg
~~~

做自己的海报时，把 `--demo` 换成选定的 JSONL 文件或目录，另取新文件名，例如 `wrapped-2026.svg`。核对年份和时区，默认时区为 UTC。

| 输出 | 读者能看到的信息 |
| --- | --- |
| `--svg` | 年份、所选工具、提问数、活跃天数、会话数和最长连续天数。图案反映各小时的活跃分布和高峰时段。 |
| `--html` | 离线报告内嵌全年每日统计、具体日期、时区、分时和分月统计、工具调用量、token 用量和模型系列。 |
| `--json` | 向标准输出写入详细统计。即使只筛选一种工具，年份列表仍会列出全部输入中出现的年份。 |

三种输出均省去对话原文、路径和会话 ID。**先在本机打开海报，确认数字和作息规律都适合公开。** 日志和详细报告建议保留在本机。

只将核对过的 SVG 放进与 GitHub 用户名同名的公开仓库，保存为 `images/wrapped-2026.svg`。在仓库根目录的 `README.md` 中加入下面的相对链接，提交前预览图片。

~~~md
![我的 2026 年编程活动](./images/wrapped-2026.svg)
~~~
