# Contributing to Agent Wrapped

For a counting problem, include the agent, expected totals and a small invented JSONL example. Make up session IDs, file names and prompts. Never attach your session directory, account data or a real conversation.

1. Start with the examples in `examples/` or `case/`.
2. Add a failing test under `test/`. Run `npm test` with Node.js 20 or later.
3. Edit the root sources and run `node build.cjs` to refresh `docs/index.html`. Check it with `node build.cjs --check`.
4. Open the generated HTML offline. Test both languages, import the two files from `examples/` together and check the recorded total of 2,200. Try a narrow screen, a year change and PNG, SVG and JSON downloads.

Keep the browser app and the CLI free of runtime dependencies. New log formats should reduce input to timestamped counters. Keep transcript text, identifiers, arbitrary model strings and file paths out of exports and error messages.

For an optional offline integration test, make `playwright` available to Node and run `node test/browser.cjs`. It uses Playwright's Chromium by default. Set `BROWSER_CHANNEL` to `chrome` or `msedge` to use a locally installed browser. Only fictional files from this repository and an invalid UTF-8 sample are opened.
