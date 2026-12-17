const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const { summarize, demo } = require('../stats.js')

const event = (time, kind = 'user', agent = 'codex', session = 1, tokens = 0, model = 'other') =>
  Object.freeze({ ts: Date.parse(time), agent, session, kind, tokens, model })
const sum = list => list.reduce((a, b) => a + b, 0)

test('a quiet year still has every calendar date and no invented peak', () => {
  const s = summarize([], { year: 2024 })
  assert.deepEqual([s.timeZone, s.agent, s.years], ['UTC', 'all', []])
  assert.equal(s.days.length, 366)
  assert.deepEqual(s.days[59], { date: '2024-02-29', prompts: 0, sessions: 0, tokens: 0, tools: 0 })
  assert.equal(s.days[365].date, '2024-12-31')
  assert.deepEqual(s.hours, Array(24).fill(0))
  assert.deepEqual(s.months, Array(12).fill(0))
  assert.deepEqual([s.peakHour, s.busiest, s.busiestCount, s.start, s.end, s.streak], [null, '', 0, '', '', 0])
  assert.equal(summarize([], { year: 2100 }).days.length, 365)
  assert.equal(summarize([], { year: 2000 }).days.length, 366)
})

test('sessions are unique per agent across midnight and counted on both local days', () => {
  const rows = Object.freeze([
    event('2024-03-01T01:02Z', 'usage', 'claude', 1, 70, 'Claude Sonnet'),
    event('2024-02-28T23:56Z'),
    event('2024-02-29T00:01Z', 'tool'),
    event('2024-02-29T00:02Z', 'assistant'),
    event('2024-02-29T00:04Z', 'usage', 'codex', 1, 10, 'GPT-5'),
    event('2024-02-29T00:06Z'),
    event('2024-02-29T00:07Z', 'user', 'claude'),
    event('2024-02-29T00:08Z', 'usage', 'codex', 1, 100, 'GPT-5'),
    event('2024-03-01T01:00Z', 'user', 'claude'),
    event('2024-03-02T12:00Z', 'tool', 'codex', 2)
  ])
  const s = summarize(rows, {year: 2024})
  assert.deepEqual(s, summarize([...rows].reverse(), {year: 2024}))
  assert.deepEqual([s.sessions, s.prompts, s.replies, s.tools, s.tokens], [3, 4, 1, 2, 180])
  assert.deepEqual(s.agents, {codex: 2, claude: 2})
  assert.deepEqual(s.models, [{name: 'GPT-5', tokens: 110}, {name: 'Claude Sonnet', tokens: 70}])
  assert.deepEqual(s.days[59], {date: '2024-02-29', prompts: 2, sessions: 2, tokens: 110, tools: 1})
  assert.deepEqual([s.activeDays, s.streak, s.start, s.end], [3, 3, '2024-02-28', '2024-03-01'])
  assert.deepEqual([s.busiest, s.busiestCount, s.peakHour], ['2024-02-29', 2, 0])
  assert.deepEqual([s.months[1], s.months[2]], [3, 1])
  const single = summarize(rows, {year: 2024, agent: 'claude'})
  assert.deepEqual([single.sessions, single.prompts, single.tools, single.tokens], [1, 2, 0, 70])
  assert.deepEqual(single.agents, {codex: 0, claude: 2})
})

test('local midnight moves a prompt between years and keeps the full source year menu', () => {
  const rows = [
    event('2026-01-01T00:04Z', 'user', 'claude'),
    event('2026-12-31T18:15Z'),
    event('2025-12-31T10:00Z', 'tool', 'claude')
  ]
  const east = summarize(rows, {timeZone: 'Asia/Kathmandu', agent: 'codex'})
  assert.deepEqual([east.year, east.years, east.busiest, east.peakHour], [2027, [2027, 2026, 2025], '2027-01-01', 0])
  const west = summarize(rows, {year: 2025, timeZone: 'America/Los_Angeles'})
  assert.deepEqual([west.years, west.busiest, west.peakHour, west.prompts, west.tools], [[2026, 2025], '2025-12-31', 16, 1, 1])
})

test('US spring skips 02:00 and fall repeats 01:00 without changing calendar streaks', () => {
  const rows = [
    '2026-03-07T17:00Z', '2026-03-08T06:59Z', '2026-03-08T07:00Z', '2026-03-09T16:00Z',
    '2026-10-31T16:00Z', '2026-11-01T05:30Z', '2026-11-01T06:30Z', '2026-11-02T17:00Z'
  ].map(time => event(time))
  const s = summarize(rows, {year: 2026, timeZone: 'America/New_York'})
  assert.deepEqual(s.hours.slice(1, 4), [3, 0, 1])
  assert.deepEqual([s.activeDays, s.streak, s.start, s.end], [6, 3, '2026-03-07', '2026-03-09'])
  assert.deepEqual([s.busiest, s.busiestCount, s.peakHour], ['2026-03-08', 2, 12])
})

test('only prompts create activity, with the earliest date and hour winning ties', () => {
  const usage = event('2026-03-11T12:30Z', 'usage', 'codex', 4, 37, 'other')
  const quiet = summarize([usage], {year: 2026})
  assert.deepEqual([quiet.sessions, quiet.activeDays, quiet.peakHour, quiet.busiest, quiet.tokens], [1, 0, null, '', 37])
  assert.deepEqual(quiet.models, [{name:'other', tokens:37}])
  const s = summarize([event('2026-12-31T02:00Z'), event('2026-12-30T23:00Z'), usage], {year: 2026})
  assert.deepEqual([s.busiest, s.peakHour, s.streak, s.end], ['2026-12-30', 2, 2, '2026-12-31'])
})

test('model totals keep known families and collapse arbitrary names to other', () => {
  const models = ['GPT-5','GPT-4','o-series','Claude Opus','Claude Sonnet','Claude Haiku','other','private-model-label']
  const rows = models.map((name, i) => event('2026-05-01T00:00Z', 'usage', i < 3 ? 'codex' : 'claude', i, 10, name))
  const s = summarize(rows)
  assert.deepEqual(s.models[0], {name:'other', tokens:20})
  assert.deepEqual(s.models.slice(1).map(m => m.name), models.slice(0, 6).sort())
  assert.equal(s.tokens, 80)
  assert(!JSON.stringify(s).includes('private-model-label'))
})

test('one conversation crossing New Year contributes only the events in the selected year', () => {
  const rows = [event('2025-12-31T23:59:59.999Z'), event('2026-01-01T00:00:00.000Z', 'assistant')]
  const before = summarize(rows, {year:2025})
  const after = summarize(rows)
  assert.deepEqual([before.sessions, before.prompts, before.replies, before.busiest], [1, 1, 0, '2025-12-31'])
  assert.deepEqual([after.sessions, after.prompts, after.replies, after.activeDays], [1, 0, 1, 0])
  assert.equal(after.days[0].sessions, 1)
  assert.equal(after.year, 2026)
  assert.deepEqual(after.years, [2026, 2025])
})

test('demo is repeatable, chronological, text-free and reconciles at every level', () => {
  const rows = demo(2026)
  assert.deepEqual(rows, demo(2026))
  assert(rows.every((e, i) => Number.isSafeInteger(e.ts) && (!i || e.ts >= rows[i-1].ts)))
  for (const e of rows) {
    assert.deepEqual(Object.keys(e).sort(), ['agent', 'kind', 'model', 'session', 'tokens', 'ts'])
    assert.equal(e.kind === 'usage', e.tokens > 0)
  }
  const s = summarize(rows, {year: 2026})
  assert.equal(s.activeDays, 250)
  assert(s.months.every(x => x > 0))
  assert(s.agents.codex > 0 && s.agents.claude > 0 && s.models.length >= 3)
  assert.equal(s.agents.codex + s.agents.claude, s.prompts)
  assert.equal(sum(s.months), s.prompts)
  assert.equal(sum(s.hours), s.prompts)
  for (const key of ['prompts', 'tools', 'tokens']) assert.equal(sum(s.days.map(d => d[key])), s[key])
  assert.equal(sum(s.models.map(m => m.tokens)), s.tokens)
  for (const timeZone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
    assert.deepEqual(summarize(demo(2024), {year: 2024, timeZone}).years, [2024])
  }
})

test('the same public functions work in a browser without CommonJS', () => {
  const scope = {}
  vm.runInNewContext(readFileSync(require.resolve('../stats.js'), 'utf8'), scope)
  const result = scope.AWStats.summarize(scope.AWStats.demo(2026), {year: 2026})
  assert.deepEqual(JSON.parse(JSON.stringify(result)), summarize(demo(2026), {year: 2026}))
})

test('invalid calendar options and unsafe token sums fail explicitly', () => {
  assert.throws(() => summarize([], {year: 2025.3}), RangeError)
  assert.throws(() => summarize([], {timeZone: 'Missing/Clock'}), RangeError)
  assert.throws(() => summarize([], {agent: 'unknown'}), RangeError)
  const normal = event('2026-01-01T00:00Z')
  for (const invalid of [{agent:'stray'}, {ts:NaN}, {session:'private'}, {kind:'unknown'}, {tokens:4}]) {
    assert.throws(() => summarize([{...normal, ...invalid}]), TypeError)
  }
  assert.throws(() => summarize([1, Number.MAX_SAFE_INTEGER].map(n =>
    event('2026-02-01T09:00Z', 'usage', 'claude', 3, n)), {year: 2026}), RangeError)
})
