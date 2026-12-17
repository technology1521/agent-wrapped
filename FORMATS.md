# What the recap counts

Use UTF-8 JSONL with one JSON object per line. The reader understands a subset of local Codex and Claude Code session logs. The numbers describe the records you give it. They do not measure subscription limits, cost, time spent working or the quality of the work.

## Check the math with two fictional files

| Input | Prompts | Text replies | Tool calls | Recorded tokens |
| --- | ---: | ---: | ---: | ---: |
| [Codex](examples/codex.jsonl) | 1 | 1 | 1 | 1,200 |
| [Claude Code](examples/claude.jsonl) | 1 | 1 | 1 | 1,000 |

The Codex counters read 900, 900 and 1,200. The increments are 900, 0 and 300. The first Claude message has two usage snapshots. Its larger one contributes 120 + 400 + 200 + 30 = 750 tokens. The next message contributes 30 + 180 + 40 = 250. The two files together give **2,200 tokens**.

```sh
node cli.cjs examples --year 2026 --tz UTC --json
node --test test/parse.test.cjs
```

## Codex

The reader follows the [protocol events and counters](https://github.com/openai/codex/blob/main/codex-rs/protocol/src/protocol.rs) and [response items](https://github.com/openai/codex/blob/main/codex-rs/protocol/src/models.rs).

- A session uses `session_meta.payload.id` with `session_id` as a fallback. A fork with a different thread ID counts separately. A `turn_context` can supply the model. A later turn can change it.
- `user_message` and `agent_message` in `event_msg` count visible text. A `response_item` of type `message` can supply the same text. Within a run by one speaker, matching text from these two sources pairs one for one, ignoring outer whitespace and differences between LF and CRLF. The first copy supplies the time. Commentary can count as a reply. Raw deltas, reasoning and system messages are skipped.
- Each recorded function, custom tool, local shell, web search, tool search, computer or image generation call can count once. Call IDs suppress repeats. Output records do not count as calls. A call need not have succeeded.
- For `event_msg.payload.type = token_count`, the reader sorts snapshots by time within a session, including overlapping files. It counts positive increases in `info.total_token_usage.total_tokens`. When that total is missing it tries input plus output. Cached input and reasoning output are already included. When there is no cumulative figure, `last_token_usage` supplies an increment. Repeated last-only increments at the same millisecond and amount count once.
- The first positive cumulative total is attributed to its first observed date. A partial log can therefore place earlier usage on that date. A counter reset within a session can undercount later usage until it exceeds the earlier high. A last-only recorder that repeats a snapshot with a different timestamp can overcount. Rate-limit records without usage contribute nothing.

## Claude Code

See the [SDK transcript envelope](https://github.com/anthropics/claude-agent-sdk-python/blob/main/src/claude_agent_sdk/types.py) and [Messages usage fields](https://github.com/anthropics/anthropic-sdk-typescript/blob/main/src/resources/messages/messages.ts).

- A session uses `sessionId` or `session_id`. Top-level `user` and `assistant` rows contain a nested `message`. A nonblank text string or text block contributes one prompt or reply per message. Text fragments of one assistant message share an identity based on `message.id`, then `requestId`, then `uuid`. User rows prefer `uuid`. Stream deltas, marked sidechains, synthetic rows, compact summaries and API error placeholders are skipped.
- Assistant `tool_use` and `server_tool_use` blocks count separately, with repeated tool IDs counted once. A tool-only assistant record can contribute tokens and tool calls without a text reply. A user record containing only tool results adds no prompt.
- Add `input_tokens`, `output_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens` from `message.usage`. If the cache write total is absent, use the two `cache_creation` duration buckets when available. For multiple snapshots with the same message identity, retain the largest valid sum at the earliest observed usage time. An incomplete snapshot can undercount the final message.

## Privacy and limits

The parser reads supplied strings in memory. It uses temporary fingerprints to match records and sequential integers to group sessions. It emits no message bodies, tool arguments, real session IDs, project names, paths or custom model labels. Fingerprints are internal matching aids and can collide. The returned events still contain exact timestamps. Keep them private. Review any recap before sharing, since activity dates, hours, models and totals may reveal work patterns.

Records need a timestamp in ISO 8601 form with a timezone, such as `2026-07-21T17:05:02.000Z`, or integer milliseconds since the Unix epoch. Supported instants fall in UTC years 1970 through 9999. Session metadata and turn context can omit the timestamp. Blank lines are ignored. Unknown or unsupported records are skipped. Empty text, images alone and recognizable injected context do not count as prompts. A user message starting with a literal context marker can also be skipped.

Select complete, distinct session files when possible. Reimporting the same file does not multiply its events. Without a session ID, the reader uses a fingerprint of an early record to group the file. Without message or call IDs it falls back to time and text or record fingerprints. Similar files may merge, while edited or partial copies may count separately. Forks, rollbacks and provider-specific replay histories are not reconstructed.

## JavaScript API

Call `require('./parse.js').createParser()` in Node or `AWParse.createParser()` in a browser. Call `startFile()` once per file, `push(line)` once per decoded line, then `finish()` once for the full collection. It returns `{events, stats}` in memory.

Each event has `ts` in milliseconds, `agent` (`codex` or `claude`), a numeric `session`, `kind` (`user`, `assistant`, `tool` or `usage`), `tokens` (zero except on usage) and `model` (a fixed family label or `other`). Events are sorted by time.

`stats` records file count, nonblank lines, invalid records, skipped records and duplicates. A line can yield multiple events. A duplicate usage snapshot can refine an earlier event. These counters describe import behavior and do not add up to the event count.
