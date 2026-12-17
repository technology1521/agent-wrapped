'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const vm = require('node:vm')
const {createParser} = require('../parse.js')

const stamp = '2026-05-27T11:00:00.000Z'
const at = s => new Date(Date.parse(stamp) + s * 1000).toISOString()
const fixture = name => fs.readFileSync(path.join(__dirname,'../examples',name+'.jsonl'),'utf8').trim().split('\n')
const raw = value => typeof value === 'string' ? value : JSON.stringify(value)
function parse(...files) {
  const parser = createParser()
  for (const file of files) {
    parser.startFile()
    for (const record of file) parser.push(raw(record))
  }
  return parser.finish()
}
const tokens = events => events.reduce((acc, e) => acc + e.tokens, 0)
const kinds = events => events.map(e => e.kind)
const meta = id => ({type:'session_meta',payload:{id}})
const roll = (type,payload,s=0) => ({type,payload,timestamp:at(s)})
const message = (role,text,s) => roll('response_item',{type:'message',role,content:[{type:role==='user'?'input_text':'output_text',text}]},s)
const prompt = (message,s) => roll('event_msg',{type:'user_message',message},s)
const usage = (total,last,s) => roll('event_msg',{type:'token_count',info:{
  total_token_usage:total == null ? null : {total_tokens:total},
  last_token_usage:last == null ? null : {total_tokens:last}
}},s)
const claude = (msg,s=0,extra={}) => ({type:'assistant',timestamp:at(s),sessionId:'demo',
  message:{role:'assistant',...msg},...extra})
const ask = (content,s=0) => ({type:'user',timestamp:at(s),sessionId:'demo',message:{role:'user',content}})

test('both supplied examples agree on a 2,200 token total',()=>{
  const {events,stats} = parse(fixture('codex'),fixture('claude'))
  assert.deepEqual(stats,{files:2,lines:15,invalid:0,skipped:3,duplicates:4})
  assert.equal(events.length,10)
  for (const agent of ['codex','claude']) {
    const group = events.filter(e=>e.agent===agent)
    assert.deepEqual(kinds(group),['user','tool','usage','assistant','usage'])
    assert.equal(new Set(group.map(e=>e.session)).size,1)
    assert.equal(tokens(group),agent==='claude'?1000:1200)
  }
  assert.equal(tokens(events),2200)
})

test('an entire duplicate import makes no additional events',()=>{
  const files = [fixture('claude'),fixture('codex')]
  const first = parse(...files)
  const twice = parse(...files,...files)
  assert.deepEqual(first.events,twice.events)
  assert.ok(twice.stats.duplicates > first.stats.duplicates)
})

test('a response item and an event pair once in either order',()=>{
  const {events} = parse([
    prompt('yes',1),prompt('yes',2),message('user','yes',3),message('user',' yes ',4),
    message('assistant','A\r\nB',5),roll('event_msg',{type:'agent_message',message:'A\nB'},6),
    prompt('yes',7),roll('event_msg',{type:'task_complete'},8),message('user','yes',9)
  ])
  assert.deepEqual(kinds(events),['user','user','assistant','user','user'])
  assert.deepEqual(events.map(e=>e.ts),[1,2,5,7,9].map(n=>Date.parse(at(n))))
})

test('ignore system, context, reasoning, partial streams and tool returns',()=>{
  const {events} = parse([
    prompt('<environment_context>sample',1),
    message('user','# AGENTS.md instructions for fictional',2),
    message('developer','rules',3),message('system','rules',4),
    roll('event_msg',{type:'agent_message_delta',delta:'part'},5),
    roll('response_item',{type:'reasoning',text:'internal'},6),
    roll('response_item',{type:'function_call_output',call_id:'c1',output:'result'},7),
    roll('response_item',{type:'message',role:'assistant',status:'in_progress',content:'part'},8),
    {type:'stream_event',timestamp:stamp,event:{type:'content_block_delta'}},
    ask([{type:'tool_result',content:'answer'}]),
    ask('<system-reminder>injected'), {...ask('hidden'),isMeta:true},
    {...ask('sidechain'),isSidechain:true}, {...ask('summary'),isCompactSummary:true},
    claude({content:[{type:'thinking',thinking:'internal'}]}),
    claude({model:'<synthetic>',content:'fake',usage:{output_tokens:100}}),
    claude({content:'failed',usage:{output_tokens:100}},1,{isApiErrorMessage:true})
  ])
  assert.deepEqual(events,[])
})

test('tool call IDs count once, including multi-block assistant snapshots',()=>{
  const tool = id => ({type:'tool_use',id,input:{title:'demo'}})
  const {events} = parse([
    roll('response_item',{type:'function_call',call_id:'c1'},1),
    roll('response_item',{type:'function_call',call_id:'c1'},2),
    roll('response_item',{type:'custom_tool_call',call_id:'c2'},3),
    roll('response_item',{type:'web_search_call',id:'c3'},4),
    claude({id:'c',content:[tool('x')]},5),
    claude({id:'c',content:[tool('x'),tool('y'),{type:'text',text:'hello'}]},6),
    claude({id:'c',content:[{type:'text',text:'hello again'}]},7)
  ])
  assert.equal(events.filter(e=>e.kind==='tool').length,5)
  assert.equal(events.filter(e=>e.kind==='assistant').length,1)
})

test('cumulative usage across overlapping files is sorted and differenced per session',()=>{
  const {events} = parse(
    [meta('A'),usage(190,70,3),usage(100,100,1),usage(190,70,4)],
    [meta('A'),usage(100,100,1),usage(120,20,2),usage(125,5,5),usage(220,30,6)],
    [meta('B'),usage(100,100,1)]
  )
  assert.deepEqual(events.map(e=>e.tokens),[100,100,20,70,30])
  assert.equal(tokens(events),320)
})

test('fallback usage and cached or reasoning components are never added twice',()=>{
  const {events} = parse([
    usage(null,65,1),usage(null,65,1),usage(80,15,2),
    roll('event_msg',{type:'token_count',info:{total_token_usage:{
      input_tokens:100,cached_input_tokens:70,output_tokens:25,reasoning_output_tokens:10
    }}},3),
    roll('event_msg',{type:'token_count',info:null},4),usage(0,90,5)
  ])
  assert.deepEqual(events.map(e=>e.tokens),[65,15,45])
})

test('Claude input, cache reads, cache writes and output count once per message',()=>{
  const usage = {input_tokens:50,output_tokens:10,cache_read_input_tokens:400,
    cache_creation_input_tokens:100,cache_creation:{ephemeral_1h_input_tokens:40,ephemeral_5m_input_tokens:60}}
  const {events} = parse([
    claude({id:'m1',usage:{...usage,output_tokens:25}},2),
    claude({id:'m1',usage},1),
    claude({id:'m2',usage:{...usage,cache_creation_input_tokens:null}},4),
    claude({usage:{output_tokens:1}},5,{requestId:'r'}),
    claude({usage:{output_tokens:4}},6,{requestId:'r'})
  ])
  assert.deepEqual(events.map(e=>e.tokens),[575,560,4])
  assert.equal(events[0].ts,Date.parse(at(1)))
})

test('malformed token counts cannot be coerced into totals',()=>{
  const {events} = parse([
    usage(-1,null,1),usage('1000',null,2),usage(Number.MAX_SAFE_INTEGER+1,null,3),
    claude({usage:{input_tokens:-10,output_tokens:20}},4),
    claude({usage:{cache_read_input_tokens:'2',output_tokens:20}},5),
    claude({usage:{input_tokens:Number.MAX_SAFE_INTEGER,output_tokens:1}},6),
    claude({usage:{output_tokens:2}},7)
  ])
  assert.deepEqual(events.map(e=>e.tokens),[2])
})

test('the model label always comes from a fixed vocabulary',()=>{
  const models = ['gpt-5.1-codex-max','gpt-4o-mini','o3-mini','claude-opus-4-5-20251101',
    'claude-3-5-sonnet-20241022','claude-haiku-4-5','gpt-5-nickname','other-private']
  const {events} = parse(models.map((model,i)=>claude({id:'m'+i,content:'ok',model},i)))
  assert.deepEqual(events.map(e=>e.model),['GPT-5','GPT-4','o-series','Claude Opus',
    'Claude Sonnet','Claude Haiku','other','other'])
})

test('no message, path, model alias, session or tool name survives serialization',()=>{
  const canary = 'PRIVATE_SENTINEL_5cf9'
  const result = parse(
    [meta(canary),roll('turn_context',{model:canary,cwd:'/tmp/'+canary}),prompt(canary,1),
      roll('response_item',{type:'function_call',name:canary,call_id:canary,arguments:canary},2)],
    [claude({id:canary,model:'claude-opus-'+canary,content:canary,usage:{input_tokens:50}},
      3,{sessionId:canary,requestId:canary,uuid:canary,cwd:canary})])
  assert.equal(JSON.stringify(result).includes(canary),false)
  for (const e of result.events) {
    assert.deepEqual(Object.keys(e).sort(),['agent','kind','model','session','tokens','ts'])
    assert.ok(Number.isInteger(e.session) && e.session >= 1)
    assert.equal(e.model,'other')
    assert.equal(e.kind==='usage',e.tokens>0)
  }
  assert.equal(new Set(result.events.map(e=>e.session)).size,2)
})

test('forego empty lines, skip unrelated data and tolerate truncated input',()=>{
  const parser = createParser()
  parser.startFile()
  for (const line of ['', '   ', '\ufeff'+raw(ask('ok')), 'null','{"bad":', '[]',
    raw({type:'progress'}),raw({...ask('date'),timestamp:'yesterday'}),42]) parser.push(line)
  const result = parser.finish()
  assert.deepEqual(result.stats,{files:1,lines:7,invalid:5,skipped:1,duplicates:0})
  assert.equal(result.events.length,1)
  assert.equal(parser.finish(),result)
  assert.throws(()=>parser.push('extra'),/finished/)
  assert.throws(()=>parser.startFile(),/finished/)
})

test('preserves explicit offsets and rejects impossible or ambiguous dates',()=>{
  const {events,stats} = parse(['2026-05-27T13:00:00.123456+02:00','2026-05-27T11:00:01',
    '2026-02-29T00:00:00Z','2026-09-31T12:00:00Z',Date.parse(stamp)].map((timestamp,i)=>
      ({...ask('test'+i),timestamp})))
  assert.deepEqual(events.map(e=>e.ts),[Date.parse(stamp),Date.parse(stamp)+123])
  assert.equal(stats.invalid,3)
})

test('ID-less files use separate local keys, including on repeated import',()=>{
  const one = [prompt('first',2),usage(12,null,4)]
  const two = [prompt('second',3),usage(4,null,5)]
  const {events} = parse(one,two,two,one)
  assert.equal(events.length,4)
  assert.equal(tokens(events),16)
  assert.equal(new Set(events.map(e=>e.session)).size,2)
})

test('browser build exposes only the parser API and agrees with Node',()=>{
  const context = vm.createContext({})
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../parse.js'),'utf8'),context)
  assert.deepEqual(Object.keys(context),['AWParse'])
  const parser = context.AWParse.createParser()
  for (const line of fixture('codex')) parser.push(line)
  assert.deepEqual(JSON.parse(JSON.stringify(parser.finish())),parse(fixture('codex')))
})
