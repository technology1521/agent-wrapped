// Aggregate parsed events only. No transcript, path or session identifier enters the report.
;(function (root) {
  'use strict'

  const dayMs = 86400000
  const families = new Set(['GPT-5', 'GPT-4', 'o-series', 'Claude Opus', 'Claude Sonnet', 'Claude Haiku'])
  const kinds = new Set(['user', 'assistant', 'tool', 'usage'])

  function checkYear(year) {
    if (!Number.isInteger(year) || year < 1000 || year > 9999) throw new RangeError('Expected a four-digit year')
    return year
  }

  // Translate instants to wall-clock components first. Only then use UTC arithmetic
  // on the calendar labels, so neither a 23-hour nor a 25-hour day breaks a streak.
  function clock(timeZone) {
    if (timeZone === 'UTC') return ts => {
      const d = new Date(ts)
      return {year:d.getUTCFullYear(), month:d.getUTCMonth() + 1, day:d.getUTCDate(), hour:d.getUTCHours()}
    }
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone, calendar:'gregory', numberingSystem:'latn', hourCycle:'h23',
      year:'numeric', month:'numeric', day:'numeric', hour:'numeric'
    })
    return ts => {
      const local = {}
      for (const part of formatter.formatToParts(ts)) {
        if (part.type !== 'literal') local[part.type] = Number(part.value)
      }
      return local
    }
  }

  function summarize(events, {year, timeZone = 'UTC', agent = 'all'} = {}) {
    if (!Array.isArray(events)) throw new TypeError('Expected an array of parsed events')
    if (!['all', 'claude', 'codex'].includes(agent)) throw new RangeError('Unknown agent')
    if (typeof timeZone !== 'string') throw new TypeError('Expected a time zone name')
    const localTime = clock(timeZone)
    const years = new Set()
    let latest = -Infinity
    for (const e of events) {
      if (!Number.isSafeInteger(e?.ts) || !Number.isSafeInteger(e.session) || e.session < 0 ||
          (e.agent !== 'codex' && e.agent !== 'claude') || !kinds.has(e.kind) ||
          (e.kind !== 'usage' && e.tokens !== 0)) throw new TypeError('Invalid parsed event')
      latest = Math.max(latest, e.ts)
    }
    if (year === undefined) year = localTime(events.length ? latest : Date.now()).year
    checkYear(year)
    const first = Date.UTC(year, 0, 1)
    const length = (Date.UTC(year + 1, 0, 1) - first) / dayMs
    const days = Array.from({length}, (_, i) => ({
      date:new Date(first + i * dayMs).toISOString().slice(0, 10), prompts:0, sessions:0, tokens:0, tools:0
    }))
    const hours = Array(24).fill(0)
    const months = Array(12).fill(0)
    const agents = {codex:0, claude:0}
    const modelTokens = new Map()
    const sessions = new Set()
    const daily = new Map()
    let prompts = 0, replies = 0, tools = 0, tokens = 0
    for (const e of events) {
      const local = localTime(e.ts)
      years.add(checkYear(local.year))
      if (local.year !== year || (agent !== 'all' && agent !== e.agent)) continue
      const index = (Date.UTC(year, local.month - 1, local.day) - first) / dayMs
      const day = days[index]
      const session = e.agent + '/' + e.session
      sessions.add(session)
      if (!daily.has(index)) daily.set(index, new Set())
      daily.get(index).add(session)
      if (e.kind === 'user') {
        prompts++
        day.prompts++
        agents[e.agent]++
        hours[local.hour]++
        months[local.month - 1]++
      } else if (e.kind === 'assistant') {
        replies++
      } else if (e.kind === 'tool') {
        tools++
        day.tools++
      } else if (e.kind === 'usage') {
        if (!Number.isSafeInteger(e.tokens) || e.tokens < 0 || !Number.isSafeInteger(tokens + e.tokens)) {
          throw new RangeError('Invalid token count or unsafe total')
        }
        if (!e.tokens) continue
        const name = families.has(e.model) ? e.model : 'other'
        tokens += e.tokens
        day.tokens += e.tokens
        modelTokens.set(name, (modelTokens.get(name) || 0) + e.tokens)
      }
    }
    const models = Array.from(modelTokens, ([name, tokens]) => ({name, tokens}))
      .sort((a, b) => b.tokens - a.tokens || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    // Strict improvements keep the earliest day, hour or streak on ties.
    let activeDays = 0, run = 0, streak = 0, busiestCount = 0
    let start = '', end = '', busiest = ''
    for (const [i, day] of days.entries()) {
      day.sessions = daily.get(i)?.size || 0
      if (!day.prompts) {
        run = 0
        continue
      }
      activeDays++
      if (++run > streak) {
        streak = run
        start = days[i + 1 - run].date
        end = day.date
      }
      if (day.prompts > busiestCount) {
        busiestCount = day.prompts
        busiest = day.date
      }
    }
    const peakHour = prompts ? hours.indexOf(Math.max(...hours)) : null
    return {
      year, timeZone, agent, years:[...years].sort((a, b) => b - a),
      sessions:sessions.size, prompts, replies, tools, tokens, activeDays,
      streak, start, end, busiest, busiestCount, peakHour, days, hours, months, agents, models
    }
  }

  // A seeded fictional year with busy weekdays, some weekends and a summer sprint.
  // Leave both edges empty to keep all events in the same year from UTC-12 to UTC+14.
  function demo(year = new Date().getUTCFullYear()) {
    const first = Date.UTC(checkYear(year), 0, 1)
    const length = (Date.UTC(year + 1, 0, 1) - first) / dayMs
    let seed = year
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const pick = n => Math.floor(n * random())
    const candidates = []
    for (let i = 1; i < length - 1; i++) {
      const ts = first + i * dayMs
      const weekday = new Date(ts).getUTCDay()
      const weight = i >= 185 && i < 204 ? 2 : weekday === 0 || weekday === 6 ? 0 : 0.52
      candidates.push({ts, score:weight + random()})
    }
    const events = []
    let session = 0
    const dates = candidates.sort((a, b) => b.score - a.score).slice(0, 250).sort((a, b) => a.ts - b.ts)
    for (const date of dates) {
      const count = 1 + pick(4)
      for (let i = 0; i < count; i++) {
        session++
        const agent = random() < 0.57 ? 'codex' : 'claude'
        const model = agent === 'codex' ? ['GPT-5', 'GPT-5', 'o-series'][pick(3)]
          : ['Claude Sonnet', 'Claude Sonnet', 'Claude Opus', 'Claude Haiku'][pick(4)]
        const hour = random() < 0.25 ? pick(24) : [9, 10, 11, 14, 15, 16, 20, 20, 20, 21][pick(10)]
        const begin = date.ts + (60 * hour + pick(20)) * 60000
        const turns = 1 + pick(8)
        for (let j = 0; j < turns; j++) {
          const ts = begin + j * 240000
          const add = (kind, seconds, tokens = 0) => events.push({ts:ts + seconds * 1000, agent, session, kind, tokens, model})
          add('user', 0)
          const calls = pick(5)
          for (let n = 0; n < calls; n++) add('tool', 10 + 12 * n)
          add('assistant', 75)
          add('usage', 76, 300 + pick(7200))
        }
      }
    }
    return events.sort((a, b) => a.ts - b.ts)
  }

  const api = Object.freeze({summarize, demo})
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.AWStats = api
})(globalThis)
