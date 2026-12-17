# Agent Wrapped

**See your year in Claude Code and Codex.** Make a shareable card and a day-by-day heatmap from local session logs. No sign-in, API keys or uploads.

[**Open the demo**](https://technology1521.github.io/agent-wrapped/?lang=en) · [**Download offline HTML**](https://github.com/technology1521/agent-wrapped/releases/latest/download/agent-wrapped.html) · [简体中文](README.zh-CN.md) · [Profile card](SHOWCASE.md)

[![Agent Wrapped. A fictional year with 2,663 prompts, 250 active days and a 19-day streak.](docs/preview.png)](https://technology1521.github.io/agent-wrapped/?lang=en)

## Make yours

Open the [browser app](https://technology1521.github.io/agent-wrapped/?lang=en) or double-click the downloaded HTML. Try the fictional year first. Switch **Claude → Codex → Both** and watch the shape change with the hours you sent prompts.

1. Choose **Open session logs** and select UTF-8 `.jsonl` files or a folder. Select both agents' files together for a combined report. A new selection replaces the previous one.
2. Set the year and time zone. Explore the calendar with the mouse or arrow keys. Check the busiest day, longest streak and peak hour.
3. Pick a palette. To keep your schedule private, select **Hide my hourly pattern on PNG and SVG**. Save a **PNG** for a post, an **SVG** for your [GitHub profile](SHOWCASE.md), or **JSON** for your own analysis.

| Local logs | Usual location under your home directory |
| --- | --- |
| Claude Code | `~/.claude/projects/` |
| Codex | `~/.codex/sessions/` and `~/.codex/archived_sessions/` |

## From a terminal

With Node.js 20+ and Git, run a fictional year without opening your history.

```sh
npx "github:technology1521/agent-wrapped#v1.0.0" --demo --html demo.html
```

To inspect the source before using your own logs, clone the repository. No dependency installation is required.

```sh
git clone https://github.com/technology1521/agent-wrapped.git
cd agent-wrapped
node cli.cjs examples --year 2026
node cli.cjs --local --svg my-year.svg --hide-hours
node cli.cjs --local --tz America/New_York --html my-year.html
```

Only `--local` searches the default session directories. You can substitute a specific file or directory. Use a fresh output filename each time. [CLI options and limits](CLI.md)

## Check the numbers

The two fictional logs in [examples](examples) contain **two prompts and 2,200 recorded tokens**. The reader handles repeated usage snapshots and cumulative counters. A day counts as active when you send a prompt. Token totals depend on the records present and cannot predict your bill.

Try [six prompts across New Year](CASE.md). The same files count as five prompts in UTC, six in Shanghai and four in New York. [Counting rules and limitations](FORMATS.md)

## Before sharing

Processing runs locally. The app has no analytics or browser storage. The downloaded viewer works offline. The card displays counts and a pattern based on hourly activity. JSON and HTML reports also reveal dates, time zones and model families. Inspect your export and keep raw sessions private. The browser accepts up to 256 MiB per import. Use a smaller selection or the CLI for longer histories.

## Build and test

```sh
npm test
node build.cjs --check
```

Edit the source files at the repository root. Run `node build.cjs` to regenerate the standalone page in `docs/`. See [contributing](CONTRIBUTING.md) for fictional fixtures and privacy checks.

[MIT](LICENSE) · An independent project by [technology1521](https://github.com/technology1521).
