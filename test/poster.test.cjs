'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const { readFileSync } = require('node:fs')
const { poster } = require('../art.js')
const { demo, summarize } = require('../stats.js')

const stats = summarize(demo(2026), {year:2026, timeZone:'UTC'})
const themes = {lime:'#dafa54', wave:'#aebeff', flame:'#ff6941', night:'#181b25'}
const labels = {
  en:['prompts sent', 'Active days', 'Sessions', 'Day streak', 'DEMO'],
  zh:['条编程提示', '活跃天数', '会话次数', '最长连续天数', '示例']
}

function standalone(svg) {
  assert.match(svg, /^<svg [^>]*viewBox="0 0 1620 1080"[^>]*role="img">/)
  assert.match(svg, /<\/svg>$/)
  assert.match(svg, /<title>[^<]+<\/title>/)
  // The XML namespace identifies the SVG vocabulary. It loads no resource.
  const body = svg.replace('xmlns="http://www.w3.org/2000/svg"', '')
  assert.doesNotMatch(body, /(?:https?:|data:|javascript:|file:|url\s*\(|@import|\b(?:href|src|on\w+)\s*=)/i)
  assert.doesNotMatch(body, /NaN|Infinity|undefined|<!|<\?/)
  const tags = [...body.matchAll(/<\/?([a-z][\w:.-]*)\b/gi)].map(m => m[1])
  assert(tags.every(tag => ['svg','title','rect','g','path','text'].includes(tag)))
}

for (const [theme, bg] of Object.entries(themes)) {
  for (const [lang, words] of Object.entries(labels)) {
    test('standalone fictional poster · ' + theme + ' · ' + lang, () => {
      const options = {lang, theme, demo:true}
      const svg = poster(stats, options)
      standalone(svg)
      assert.equal(poster(stats, options), svg)
      assert(svg.includes('<rect fill="' + bg + '"'))
      for (const word of words) assert(svg.includes('>' + word + '</text>'), word)
      for (const key of ['prompts','sessions','activeDays','streak']) {
        assert(svg.includes('>' + stats[key].toLocaleString('en-US') + '</text>'), key)
      }
      assert(svg.includes('>2026</text>'))
      assert(svg.includes('>Claude Code + Codex</text>'))
      assert(!poster(stats, {lang, theme}).includes('>' + words.at(-1) + '</text>'))
    })
  }
}

test('the poster ignores dates, tokens, model names, messages and identifiers', () => {
  const privateFields = {
    start:'2032-08-01', end:'2032-08-09', busiest:'2032-08-03', busiestCount:983,
    timeZone:'Pacific/Kiritimati', models:[{name:'private-label', tokens:47621}],
    tools:84123, replies:72304, tokens:92847121, years:[2026, 2025, 2024],
    agents:{codex:807, claude:102}, months:Array(12).fill(13),
    days:[{date:'2041-07-23', prompts:702, sessions:761, tokens:913}],
    message:'Fictional transcript', sessionId:'fictional-session', path:'/private/fictional.jsonl'
  }
  assert.equal(poster({...stats, ...privateFields}), poster(stats))
  assert.notEqual(poster({...stats, hours:Array(24).fill(3)}), poster(stats))
  assert.notEqual(poster({...stats, peakHour:(stats.peakHour + 1) % 24}), poster(stats))
})

test('unknown options and markup-like text cannot become XML elements or external links', () => {
  const bad = '"><image href="https://invalid.example/private-label"/>'
  const input = {
    ...stats, agent:bad, year:bad, prompts:bad, sessions:NaN, activeDays:-1, streak:Infinity,
    hours:Array(24).fill(bad), peakHour:bad
  }
  const svg = poster(input, {lang:bad, theme:bad})
  standalone(svg)
  assert(!svg.includes('private-label'))
  assert.equal(svg, poster({...stats, year:0, prompts:0, sessions:0, activeDays:0, streak:0,
    hours:Array(24).fill(0), peakHour:null}, {lang:'en', theme:'lime'}))
  for (const theme of ['__proto__','constructor','toString']) assert.equal(poster(stats, {theme}), poster(stats))
})

test('only the first 24 hourly counts affect the artwork and missing hours stay finite', () => {
  const expected = poster({...stats, hours:[8, 4, ...Array(22).fill(0)]})
  const short = poster({...stats, hours:[8, 4]})
  standalone(short)
  assert.equal(short, expected)
  assert.equal(poster({...stats, hours:[...stats.hours, 900000]}), poster(stats))
  assert.equal(poster({...stats, hours:null}), poster({...stats, hours:Array(24).fill(0)}))
})

test('hiding hours removes every trace of the schedule from the poster', () => {
  const early = {...stats, hours:[stats.prompts], peakHour:0}
  const late = {...stats, hours:[...Array(23).fill(0), stats.prompts], peakHour:23}
  assert.notEqual(poster(early), poster(late))
  for (const theme of Object.keys(themes)) {
    const opts = {theme, hideHours:true}
    assert.equal(poster(early,opts), poster(late,opts))
    assert.equal(poster(early,opts), poster({...stats, hours:[], peakHour:0},{theme}))
    assert.notEqual(poster(early,opts), poster({...early, prompts:1},opts))
  }
})

test('browser and Node agree on a quiet year, individual agents and singular prompts', () => {
  const scope = {}
  vm.runInNewContext(readFileSync(require.resolve('../art.js'), 'utf8'), scope)
  for (const agent of ['codex','claude']) {
    const quiet = summarize([], {year:2026, agent})
    const rows = [{ts:Date.UTC(2026, 0, 1), agent, session:1, kind:'user', tokens:0, model:'other'}]
    const single = summarize(rows, {year:2026, agent})
    for (const s of [quiet, single]) {
      const svg = scope.AWArt.poster(s)
      standalone(svg)
      assert.equal(svg, poster(s))
      assert(svg.includes('>' + (agent === 'codex' ? 'Codex' : 'Claude Code') + '</text>'))
      assert(svg.includes('>' + (s.prompts === 1 ? 'prompt sent' : 'prompts sent') + '</text>'))
    }
  }
})
