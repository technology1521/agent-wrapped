'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/\r\n/g, '\n').trimEnd()
const csp = source => "'sha256-" + createHash('sha256').update(source).digest('base64') + "'"

// A report contains aggregate counters only. The raw JSONL and the event list
// have no place in the viewer, even when a caller passes additional options.
function safeReport(input) {
  if (!input?.summary) return null
  const s = input.summary
  const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0
  const date = d => /^\d{4}-\d\d-\d\d$/.test(d) ? d : ''
  const lang = input.lang === 'zh' ? 'zh' : 'en'
  const summary = {
    year: count(s.year), agent: ['codex','claude'].includes(s.agent) ? s.agent : 'all',
    timeZone: new Intl.DateTimeFormat('en',{timeZone:s.timeZone}).resolvedOptions().timeZone,
    start:date(s.start), end:date(s.end), busiest:date(s.busiest),
    peakHour:s.peakHour === null ? null : count(s.peakHour),
    days:s.days.map(day=>({date:date(day.date), prompts:count(day.prompts), sessions:count(day.sessions),
      tokens:count(day.tokens), tools:count(day.tools)})),
    hours:s.hours.map(count), months:s.months.map(count), years:[count(s.year)],
    agents:{codex:count(s.agents.codex),claude:count(s.agents.claude)},
    models:s.models.map(m=>({name:['GPT-5','GPT-4','o-series','Claude Opus','Claude Sonnet','Claude Haiku','other'].includes(m.name) ? m.name : 'other',tokens:count(m.tokens)}))
  }
  for (const k of ['sessions','prompts','replies','tools','tokens','activeDays','streak','busiestCount']) summary[k]=count(s[k])
  if (!summary.year || summary.hours.length!==24 || summary.months.length!==12 ||
      summary.days.length<365 || summary.days.length>366 || !summary.days.every(d=>d.date)) {
    throw new Error('Invalid report. Use the result of AWStats.summarize().')
  }
  return {summary,lang,demo:input.demo===true}
}

function render(input) {
  const report = safeReport(input)
  const data = 'window.wrappedReport=' + JSON.stringify(report).replace(/</g,'\\u003c') + ';'
  const css = read('style.css')
  const scripts = [data,...['parse.js','stats.js','art.js','app.js'].map(read)]
  if (scripts.some(src=>/<\/script/i.test(src)) || /<\/style/i.test(css)) throw new Error('Embedded closing tag')
  const policy = ["default-src 'none'","base-uri 'none'","form-action 'none'","connect-src 'none'",
    "img-src data: blob:",'style-src '+csp(css),'script-src '+scripts.map(csp).join(' ')].join('; ')
  let html=read('index.html').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,
    ()=>'<meta http-equiv="Content-Security-Policy" content="'+policy+'">')
  html=html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
    .replace(/<!-- scripts -->[\s\S]*?<!-- end -->/,()=>scripts.map(src=>'<script>'+src+'</script>').join('\n'))
  if (/<script [^>]*src=/.test(html)||!html.includes(policy)||!html.includes(data)) throw new Error('Build mismatch')
  return html+'\n'
}
if (require.main===module) {
  const dest=path.join(__dirname,'docs','index.html')
  const html=render()
  if (process.argv.includes('--check')) {
    if(fs.readFileSync(dest,'utf8')!==html) throw new Error('Rebuild with node build.cjs')
  } else {
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    fs.writeFileSync(dest,html)
  }
  console.log('Agent Wrapped · '+Buffer.byteLength(html)+' bytes')
}
module.exports={render}
