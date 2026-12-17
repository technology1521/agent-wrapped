'use strict'
// Optional integration test. The application itself has no dependencies.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const {chromium} = require('playwright')
const {poster} = require('../art.js')

const root = path.join(__dirname,'..')
const local = pathToFileURL(path.join(root,'docs','index.html')).href
const example = name => path.join(root,'examples',name+'.jsonl')

async function check(browser, lang, width) {
  const context = await browser.newContext({
    viewport:{width,height:860}, offline:true, serviceWorkers:'block', acceptDownloads:true
  })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', e=>errors.push(e.message))
    page.on('console', m=>{if (m.type()==='error') errors.push(m.text())})
    context.on('request', r=>{if (/^https?:/.test(r.url())) errors.push(r.url())})
    const get = async (selector, ext) => {
      const [file] = await Promise.all([page.waitForEvent('download'),page.click(selector)])
      assert.equal(file.suggestedFilename(),'agent-wrapped-2026-all.'+ext)
      const bytes = fs.readFileSync(await file.path())
      assert.doesNotMatch(bytes.toString(),/fictional-claude|fictional-codex|tide chart|moon icon|request-one|read_schedule/i)
      return bytes
    }
    const fits = async () => assert(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    await page.goto(local+'?lang='+lang)
    await page.waitForSelector('#save:enabled')
    await fits()
    assert.equal(await page.locator('html').getAttribute('lang'), lang==='zh'?'zh-CN':'en')
    assert.equal(await page.locator('.map button').count(), new Date(Date.UTC(new Date().getUTCFullYear(),1,29)).getUTCMonth()===1?366:365)
    const current = page.locator('.map button[aria-pressed="true"]')
    const day = await current.getAttribute('title')
    await current.press('ArrowLeft')
    if ((await current.getAttribute('title'))===day) await current.press('ArrowRight')
    assert.notEqual(await current.getAttribute('title'),day)
    await page.click('#add')
    await page.setInputFiles('#files',[example('codex'),example('claude')])
    await page.waitForSelector('#reset:visible')
    await page.waitForSelector('#save:enabled')
    await fits()
    const summary = JSON.parse(await get('#saveJson','json'))
    assert.deepEqual([summary.prompts,summary.sessions,summary.tokens],[2,2,2200])
    await page.check('#hideHours')
    await page.click('[data-theme=wave]')
    const svg = await get('#saveSVG','svg')
    assert.equal(svg.toString(),poster(summary,{lang,theme:'wave',hideHours:true}))
    const png = await get('#save','png')
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1620,1080])
    await page.click('#add')
    await page.setInputFiles('#files',{name:'bad.jsonl',mimeType:'application/octet-stream',buffer:Buffer.from([255])})
    await page.waitForSelector('#progress:not(:empty)')
    await page.waitForFunction(()=>/UTF-8/.test(document.querySelector('#progress').textContent))
    await page.click('#closeImport')
    assert.deepEqual(JSON.parse(await get('#saveJson','json')),summary)
    await page.click('#reset')
    assert(await page.isHidden('#reset'))
    assert.deepEqual(errors,[])
    console.log(lang,width,'offline · 4 exports · zero HTTP requests')
  } finally {await context.close()}
}

;(async()=>{
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined})
  try {
    await check(browser,'en',1280)
    await check(browser,'zh',390)
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
