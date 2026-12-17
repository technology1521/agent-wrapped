'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const path = require('node:path')

function report(directory, zone, year = 2026) {
  const args = ['cli.cjs',directory,'--year',String(year),'--tz',zone,'--json']
  const text = execFileSync(process.execPath,args,{cwd:path.join(__dirname,'..'),encoding:'utf8'})
  return JSON.parse(text)
}

for (const [zone,prompts,tokens,jan1,jan1Tokens] of [
  ['UTC',5,1300,2,460],
  ['Asia/Shanghai',6,1500,3,660],
  ['America/New_York',4,1080,1,240]
]) {
  test('case files split at local midnight in '+zone,()=>{
    const s = report('case',zone)
    assert.equal(s.prompts,prompts)
    assert.equal(s.tokens,tokens)
    assert.equal(s.activeDays,4)
    assert.equal(s.streak,3)
    assert.equal(s.sessions,3)
    assert.deepEqual(s.days[0],{date:'2026-01-01',sessions:1,tools:0,prompts:jan1,tokens:jan1Tokens})
    assert.deepEqual(s.agents,{codex:jan1,claude:3})
    const prior = report('case',zone,2025)
    assert.equal(s.prompts+prior.prompts,6)
    assert.equal(s.tokens+prior.tokens,1500)
  })
}

test('the walkthrough stays separate from the two introductory examples',()=>{
  const s = report('examples','UTC')
  assert.equal(s.prompts,2)
  assert.equal(s.tokens,2200)
})
