'use strict'

const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const {spawnSync} = require('node:child_process')

const root = path.resolve(__dirname, '..')
const cli = path.join(root, 'cli.cjs')
const examples = path.join(root, 'examples')
const fixture = name => fs.readFileSync(path.join(examples, name + '.jsonl'), 'utf8')

function sandbox(t) {
  const parent = fs.realpathSync(os.tmpdir())
  const dir = fs.mkdtempSync(path.join(parent, 'agent-wrapped-'))
  t.after(() => {
    assert.equal(path.dirname(dir), parent)
    assert.match(path.basename(dir), /^agent-wrapped-[a-zA-Z0-9]+$/)
    fs.rmSync(dir, {recursive: true, force: true, maxRetries: 2})
  })
  const here = name => path.join(dir, name)
  const put = (file, contents) => {
    fs.mkdirSync(path.dirname(here(file)), {recursive: true})
    fs.writeFileSync(here(file), contents)
  }
  // Redirect both home variables and both product-specific roots for every child.
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, NODE_OPTIONS: '',
    CODEX_HOME: here('artificial-codex'), CLAUDE_CONFIG_DIR: here('artificial-claude') }
  const run = (...args) => {
    const result = spawnSync(process.execPath, [cli, ...args], {cwd: dir, env, encoding: 'utf8', timeout: 20000})
    assert.ifError(result.error)
    assert.equal(result.signal, null)
    assert(!result.stderr.includes(dir), 'private temporary path in stderr')
    assert(!result.stdout.includes(dir), 'private temporary path in stdout')
    return result
  }
  const json = (...args) => {
    const result = run(...args, '--json')
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  }
  return {here, put, run, json, env}
}

test('help and invalid arguments never opt into log discovery', t => {
  const {run, put} = sandbox(t)
  put('artificial-codex/sessions/example.jsonl', fixture('codex'))
  const help = run('--help','--lang','zh')
  assert.equal(help.status, 0)
  assert.match(help.stdout, /默认日志目录/)
  for (const args of [[], ['--local','--demo'], ['--demo',examples], ['--local',examples],
    ['--demo','--year','2026.0'], ['--demo','--tz','Missing/Clock'], ['--demo','--lang','fr'],
    ['--demo','--agent','other'], ['--demo','--json','--json'], ['--demo','--html','source.jsonl'],
    ['--demo','--svg','out.html'], ['--demo','--svg','out.svg','--html','out.html'],
    ['--demo','--html'], ['--bad-option']]) {
    const result = run(...args)
    assert.equal(result.status, 2, result.stderr)
    assert.equal(result.stdout, '')
  }
})

test('privacy mode produces a schedule-free SVG and no detailed terminal output', t => {
  const {run, here, json} = sandbox(t)
  const result = run(examples, '--svg', 'public.svg', '--hide-hours')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout, '')
  assert.doesNotMatch(result.stderr, /Peak hour/)
  const expected = require('../art.js').poster({...json(examples), hours:[], peakHour:null})
  assert.equal(fs.readFileSync(here('public.svg'),'utf8'), expected)
  for (const flags of [[], ['--json'], ['--html','full.html'], ['--svg','mixed.svg','--json']]) {
    const bad = run(examples, '--hide-hours', ...flags)
    assert.equal(bad.status, 2)
    assert.equal(bad.stdout, '')
  }
})

test('both example agents reconcile with terminal and JSON totals', t => {
  const {run, json} = sandbox(t)
  const result = run(examples, '--lang', 'zh')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /2026 · UTC · 全部/)
  assert.match(result.stdout, /会话 2/)
  assert.match(result.stdout, /2,200/)
  const s = json(examples)
  assert.deepEqual([s.year,s.sessions,s.prompts,s.replies,s.tools,s.tokens], [2026,2,2,2,2,2200])
  assert.deepEqual(s.agents, {codex: 1, claude: 1})
  assert.equal(json(examples, '--agent','codex').tokens, 1200)
  assert.equal(json(examples, '--agent','claude').tokens, 1000)
  assert.deepEqual(json(path.join(examples,'claude.jsonl'),path.join(examples,'codex.jsonl')), s)
  assert.doesNotMatch(JSON.stringify(s), /fictional-|tide chart|read_schedule|message|request-one/)
})

test('recursive input skips dependencies, repositories, directory links and duplicate files', t => {
  const {put, here, json} = sandbox(t)
  put('logs/nested/file.JSONL', fixture('codex'))
  put('logs/node_modules/sub/ignore.jsonl', fixture('claude'))
  put('logs/.git/ignore.jsonl', fixture('claude'))
  put('logs/unrelated.log', fixture('claude'))
  put('elsewhere/hidden.jsonl', fixture('claude'))
  fs.symlinkSync(here('elsewhere'), here('logs/link'), process.platform === 'win32' ? 'junction' : 'dir')
  fs.linkSync(here('logs/nested/file.JSONL'), here('logs/hard-link.jsonl'))
  const s = json('logs', 'logs/nested', 'logs/nested/file.JSONL')
  assert.equal(s.sessions, 1)
  assert.equal(s.agents.claude, 0)
  assert.equal(s.tokens, 1200)
  assert.deepEqual(json('logs/nested', 'logs/link/hidden.jsonl', 'logs/.git/ignore.jsonl'), s)
})

test('explicit --local reads only the requested fictional agent folders', t => {
  const {put, run, json} = sandbox(t)
  assert.equal(run('--local').status, 1)
  put('artificial-codex/archived_sessions/part.jsonl', fixture('codex'))
  put('artificial-codex/sessions/2026/01/01/log.jsonl', fixture('codex').replaceAll('fictional-codex','sample-two'))
  put('artificial-claude/projects/example/log.jsonl', fixture('claude'))
  put('artificial-claude/history.jsonl', Buffer.from([255]))
  const s = json('--local')
  assert.deepEqual(s.agents, {codex: 2, claude: 1})
  put('artificial-claude/projects/private.jsonl', Buffer.from([255]))
  assert.equal(json('--local','--agent','codex').sessions, 2)
  assert.equal(run('--local','--agent','claude').status, 1)
})

test('default config roots respect a sandboxed home directory', t => {
  const {put, env, json, here} = sandbox(t)
  const home = spawnSync(process.execPath, ['-e','process.stdout.write(require("node:os").homedir())'],
    {env, cwd: here('.'), encoding:'utf8'})
  assert.equal(home.status, 0)
  assert.equal(home.stdout, here('.'))
  delete env.CODEX_HOME
  delete env.CLAUDE_CONFIG_DIR
  put('.codex/sessions/2026/12/01/session.jsonl', fixture('codex'))
  put('.claude/projects/fiction/book.jsonl', fixture('claude'))
  assert.equal(json('--local').tokens, 2200)
})

test('UTF-8 across chunk boundaries, CRLF, BOM and a missing final newline work', t => {
  const {put, json} = sandbox(t)
  const user = JSON.parse(fixture('claude').split('\n')[0])
  user.timestamp = '2026-01-01T00:01:00Z'
  user.message.content = '🌲'
  const prefix = JSON.stringify(user).split('🌲')[0]
  user.message.content = 'x'.repeat(65535 - Buffer.byteLength(prefix) - 3) + '🌲'
  put('winter.jsonl', '\uFEFF' + JSON.stringify(user) + '\r\n\r\n' + JSON.stringify({...user, uuid: 'second'}))
  const s = json('winter.jsonl','--tz','America/New_York')
  assert.deepEqual([s.year, s.busiest, s.peakHour, s.prompts], [2025, '2025-12-31', 19, 2])
  assert.equal(json('winter.jsonl','--year','2026').prompts, 2)
})

test('malformed records produce a count on stderr without echoing prompts or paths', t => {
  const {put, run} = sandbox(t)
  put('unlisted-private-name.jsonl', '{"unlisted-private-name"\n' + fixture('codex'))
  const r = run('unlisted-private-name.jsonl','--json')
  assert.equal(r.status, 0, r.stderr)
  assert.equal(JSON.parse(r.stdout).tokens, 1200)
  assert.match(r.stderr,/Invalid records skipped · 1/)
  assert.doesNotMatch(r.stderr + r.stdout,/unlisted-private-name|fictional-codex|moon icon/)
  put('unlisted-private-name.jsonl', '{}\n')
  for (const file of ['unlisted-private-name.jsonl','unlisted-private-name-missing.jsonl']) {
    const bad = run(file, '--html','report.html')
    assert.equal(bad.status, 1)
    assert.doesNotMatch(bad.stderr + bad.stdout, /unlisted-private-name/)
  }
})

test('byte limits and UTF-8 errors stop before report creation', t => {
  const {put, here, run} = sandbox(t)
  const check = (file, pattern) => {
    const result = run(file, '--html','report.html')
    assert.equal(result.status,1)
    assert.match(result.stderr, pattern)
    assert.equal(result.stdout, '')
    assert(!fs.existsSync(here('report.html')))
  }
  put('large.jsonl', Buffer.alloc(4 * 1024 * 1024 + 1, 32))
  check('large.jsonl', /4 MiB/)
  put('broken.jsonl', Buffer.from([255, 254]))
  check('broken.jsonl', /UTF-8/)
  fs.truncateSync(here('large.jsonl'), 256 * 1024 * 1024 + 1)
  check('large.jsonl', /256 MiB/)
})

test('demo and real-format sample reports carry only the selected aggregate data', t => {
  const {put, here, run, json} = sandbox(t)
  put('artificial-claude/projects/drafts/private-test-file.jsonl', fixture('claude').replace('Check the tide chart colors.', 'private-canary</script>'))
  put('artificial-codex/sessions/earlier.jsonl', fixture('codex').replaceAll('2026-','2023-'))
  for (const isDemo of [true, false]) {
    const target = isDemo ? 'demo.html' : 'example.html'
    const s = json(isDemo ? '--demo' : '--local','--year','2026','--lang','zh','--html',target)
    const html = fs.readFileSync(here(target),'utf8')
    assert.doesNotMatch(html, /private-canary|private-test-file|fictional-claude|request-one/)
    const stored = JSON.parse(html.match(/window\.wrappedReport=(\{.+?\});<\/script>/)[1])
    assert.equal(stored.lang, 'zh')
    assert.equal(stored.demo, isDemo)
    assert.equal(stored.summary.tokens, s.tokens)
    assert.deepEqual(stored.summary.models, s.models)
    assert.deepEqual(stored.summary.years, [2026])
    if (!isDemo) assert.deepEqual(s.years, [2026,2023])
    assert(!Object.hasOwn(stored,'events'))
    assert(html.includes("connect-src 'none'"))
  }
  assert.match(run('--demo','--year','2026').stdout,/fictional demo/)
})

test('HTML export refuses to replace an existing file or a linked destination', t => {
  const {put, here, run} = sandbox(t)
  put('elsewhere/sentinel', 'safe')
  fs.symlinkSync(here('elsewhere'), here('link'), process.platform === 'win32' ? 'junction' : 'dir')
  assert.equal(run('--demo','--html','link/report.html').status, 1)
  assert(!fs.existsSync(here('elsewhere/report.html')))
  put('kept.html','preserve this file')
  fs.linkSync(here('kept.html'), here('linked.html'))
  assert.match(run('--local','--html','kept.html').stderr, /Output exists/)
  assert.match(run('--local','--svg','missing/image.svg').stderr, /existing output directory/)
  for (const target of ['kept.html','linked.html']) {
    const result = run('--demo','--html',target)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr,/Output exists/)
    assert.equal(fs.readFileSync(here(target),'utf8'), 'preserve this file')
  }
})

test('SVG posters are static, omit log content and mark the demo', t => {
  const {put, here, run, json} = sandbox(t)
  put('artificial-claude/projects/private-folder/log.jsonl', fixture('claude').replace('Check the tide chart colors.', 'PRIVATE_TEST</script>'))
  const s = json('--local','--year','2026','--agent','claude','--lang','zh','--svg','readme.svg')
  assert.equal(s.prompts, 1)
  const image = fs.readFileSync(here('readme.svg'),'utf8')
  assert.match(image, /^<svg /)
  assert.match(image, /2026.*Claude Code.*1 条提示/)
  assert.doesNotMatch(image, /PRIVATE_TEST|private-folder|fictional-claude|request-one|Claude Sonnet|示例|2026-07-21|<script|href=/i)
  const result = run('--demo','--svg','sample.svg')
  assert.equal(result.status, 0, result.stderr)
  assert.match(fs.readFileSync(here('sample.svg'),'utf8'), />DEMO</)
  assert.equal(run('--demo','--svg','readme.svg').status, 1)
  assert.equal(fs.readFileSync(here('readme.svg'),'utf8'), image)
})
