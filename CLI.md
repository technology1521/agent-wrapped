# Agent Wrapped on the command line

Run these commands from the source folder with Node.js 20 or later. No installation, API key or network connection is needed. [中文操作](#命令行使用)

## Try a fictional year

~~~sh
node cli.cjs --demo --year 2026 --html wrapped.html
~~~

Open `wrapped.html` to explore the calendar offline. The demo has **250 active days** in UTC. The file holds the report and its viewer. Give each new export a different filename.

For a small, verifiable example, run `node cli.cjs examples --year 2026`. The [Codex sample](examples/codex.jsonl) contributes 1,200 tokens and the [Claude Code sample](examples/claude.jsonl) contributes 1,000. Together they produce two sessions, two prompts, two replies, two tool calls and [2,200 tokens](FORMATS.md).

## Pick your input

Choose one source per run. Running with no arguments only prints usage.

~~~sh
node cli.cjs exports/january.jsonl exports/february.jsonl
node cli.cjs exports --year 2026 --tz America/New_York --agent claude
node cli.cjs --local --html my-year.html
~~~

- **Paths** accept one or more UTF-8 JSONL files or directories. Directory scans include nested `.jsonl` files, including uppercase extensions. Put `--` before paths that start with a dash.
- **`--local`** opts into reading the directories below. Check the environment overrides before running. Missing directories are skipped. Restrict discovery to a single product with `--agent codex` or `--agent claude`.
- **`--demo`** generates fictional events without reading logs.

| Product | Default directories | Override for the parent |
| --- | --- | --- |
| Codex | `~/.codex/sessions` and `~/.codex/archived_sessions` | `CODEX_HOME` |
| Claude Code | `~/.claude/projects` | `CLAUDE_CONFIG_DIR` |

Here `~` means the home folder. When you supply paths, the CLI parses those files and applies the agent filter to the resulting activity. To avoid reading an unrelated transcript, select specific files or use `--local` with a product filter.

## Choose the report

~~~sh
node cli.cjs examples --year 2026 --tz Asia/Shanghai --agent codex --json
node cli.cjs examples --lang zh --html sample-zh.html
node cli.cjs --help
~~~

| Option | Effect |
| --- | --- |
| `--year YYYY` | Select 1000–9999. Defaults to the latest year in the input, before agent filtering. Demo uses the current year. |
| `--tz ZONE` | Calendar time zone, default `UTC`. Use an IANA name such as `Asia/Tokyo`. Dates, streaks and peak hours follow this setting. |
| `--agent all\|codex\|claude` | Select one product or both. Default `all`. |
| `--lang en\|zh` | Terminal, HTML and SVG language. Default `en`. JSON field names stay the same. |
| `--json` | Send the aggregate summary to stdout as one JSON object. Messages go to stderr. The `years` list includes years found across the input. |
| `--html FILE.html` | Create a new, standalone report in an existing directory. Works with `--json`. Existing files and linked parent directories are refused. |
| `--svg FILE.svg` | Create a static poster for a README under the same file rules. Choose one of `--html` and `--svg` per run. |
| `--hide-hours` | Use with `--svg` alone. Draw a fixed motif independent of work hours and suppress the terminal summary. Incompatible with `--json` and `--html`. |

An active day has at least one prompt. A session can span several days. A token total reflects the usage records available in these files. Missing logs, copied history or an incomplete last line can affect counts. Review the result before sharing. It includes dates, activity patterns and model families. It omits prompts, replies, file paths and session IDs.

## Make a README poster

~~~sh
node cli.cjs --local --year 2026 --svg my-year.svg --hide-hours
~~~

Preview the SVG locally. It shows the year, product selection, prompts, active days, sessions and longest streak. Without `--hide-hours` the pattern also reflects the hourly prompt distribution. It excludes exact dates, model names, token counts and transcript text. See the [GitHub profile guide](SHOWCASE.md) for a comparison of what each format reveals. To share, place just the reviewed SVG beside your README and add the following Markdown.

~~~md
![My 2026 coding activity](my-year.svg)
~~~

To preview a fictional poster, use `node cli.cjs --demo --svg sample.svg`. The image is marked **DEMO**. Run `node --test test/cli.test.cjs` to check export privacy, write protection, agent filters and input limits with fictional logs in temporary directories.

## File handling and exit codes

The reader skips symbolic links, `.git` and `node_modules`, and processes the same underlying file only once on filesystems with stable file IDs. It reads up to the size seen during discovery. If a session is still being recorded, run again after the last line is complete.

Limits per run are 20,000 files, 100,000 directory entries, 1,000,000 physical lines and 2 GiB in total. Each file may have up to 256 MiB and each line up to 4 MiB before the newline. Choose a smaller folder if a limit is reached. Year selection takes place after reading.

- **0** — report or help printed. Malformed JSON records can be skipped with a count on stderr.
- **1** — no recognized activity, an input or size error, or unsuccessful export.
- **2** — invalid arguments or input type.

## 命令行使用

在源码目录中使用 Node.js 20 或更高版本。先运行虚构示例，双击生成的 `wrapped.html` 即可离线查看。第二条命令只处理仓库自带的两份虚构日志，合计 2 个会话、2 次提问、2 次回复、2 次工具调用和 2,200 个 token。

~~~sh
node cli.cjs --demo --year 2026 --lang zh --html wrapped.html
node cli.cjs examples --lang zh
~~~

处理自己的日志时，可以指定一个或多个 JSONL 文件或目录，也可以明确使用 `--local` 查找默认日志。两种方式选其一。

~~~sh
node cli.cjs exports --year 2026 --tz Asia/Shanghai --lang zh --html my-year.html
node cli.cjs --local --agent codex --lang zh --json
~~~

`--local` 查找上表中的 Codex 会话目录、归档目录和 Claude Code 项目目录，受 `CODEX_HOME`、`CLAUDE_CONFIG_DIR` 影响。此时 `--agent codex` 或 `--agent claude` 只读取相应产品的目录。手工指定路径时会先解析这些文件，再按产品筛选。默认时区为 UTC，默认年份为输入中最新的年份。只有含提问的日期计入活跃天数。

目录搜索会跳过符号链接、`.git` 和 `node_modules`。请使用 UTF-8 编码的 JSONL。单行上限 4 MiB，单文件 256 MiB，一次最多 2 GiB、20,000 个文件、100,000 个目录项和 100 万行。输入超过限制时请缩小范围。输出需指定已有目录中的新文件。HTML 报告省去对话原文、路径和会话编号，仍包含日期、活跃规律和模型系列，分享前请检查。

想给个人主页配图，可以运行 `node cli.cjs --local --year 2026 --lang zh --svg my-year.svg`。海报包含年份、产品、提问数、活跃天数、会话次数和最长连续天数，图案反映各小时的提问分布。请先在本机查看，再决定是否把这张 SVG 放进公开仓库。`--html` 和 `--svg` 每次只能使用一个。

要隐藏作息，请在 SVG 命令末尾加上 `--hide-hours`。图案将固定，终端也不会输出统计摘要。此选项不能与 `--json` 或 `--html` 同用。
