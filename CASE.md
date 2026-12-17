# How six prompts become five, six or four

[中文说明](#同样六次提问年报为什么会变) · [Codex sample](case/codex.jsonl) · [Claude Code sample](case/claude.jsonl)

Open both fictional files together, select **2026** and **Both**, then change the time zone. Can you explain the difference before looking at the dates?

| Time zone · 时区 | Prompts · 提问 | Tokens | Included · 计入编号 |
| --- | ---: | ---: | --- |
| UTC | 5 | 1,300 | 2–6 |
| Asia/Shanghai | 6 | 1,500 | 1–6 |
| America/New_York | 4 | 1,080 | 3–6 |

| # | UTC | Shanghai · 上海 | New York · 纽约 | Tokens |
| --- | --- | --- | --- | ---: |
| 1 | Dec 31, 2025 · 20:10 | Jan 1, 2026 · 04:10 | Dec 31, 2025 · 15:10 | 200 |
| 2 | Jan 1, 2026 · 04:50 | Jan 1, 2026 · 12:50 | Dec 31, 2025 · 23:50 | 220 |
| 3 | Jan 1, 2026 · 05:05 | Jan 1, 2026 · 13:05 | Jan 1, 2026 · 00:05 | 240 |

Shanghai has already entered 2026 at prompt 1. New York crosses midnight between prompts 2 and 3. Prompts 4–6 fall in 2026 in all three places and account for **260, 280 and 300 tokens**. Codex reports cumulative totals of 200, 420 and 660. Subtract each previous reading **before** filtering by local year.

## 同样六次提问，年报为什么会变？

同时导入两份虚构日志，选 **2026** 和 **全部**。第 1 次提问时上海已经跨年，第 2 次提问时纽约还是 2025 年 12 月 31 日晚。纽约到第 3 次才进入新年。后面 3 次在三地都算入 2026 年，共 840 个 token。

Codex 的累计读数是 200、420、660。先算出每次新增的 200、220、240，再按当地年份筛选。纽约只计第 3 次的 240，加上后面 840，合计 **1,080**。下面三条命令可以直接复算。

```sh
node cli.cjs case --year 2026 --tz UTC
node cli.cjs case --year 2026 --tz Asia/Shanghai
node cli.cjs case --year 2026 --tz America/New_York
```

[How sessions are counted · 统计口径](FORMATS.md) · [Automated check · 自动验证](test/case.test.cjs)
