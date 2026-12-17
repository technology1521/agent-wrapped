'use strict'
;(() => {
  const $=id=>document.getElementById(id)
  const list=(selector)=>[...document.querySelectorAll(selector)]
  const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
  const number=n=>n.toLocaleString('en-US')
  const hour=n=>n==null?'—':String(n).padStart(2,'0')+':00'
  const params=new URLSearchParams(location.search)
  const initial=window.wrappedReport
  let lang=params.get('lang')||initial?.lang||navigator.language
  let zh=/^zh/i.test(lang)
  const t=(en,cn)=>zh?cn:en
  const plural=(n,name,cn)=>t(' '+name+(n===1?'':'s'),cn)
  const yearNow=new Date().getUTCFullYear()
  let session={demo:true,events:AWStats.demo(yearNow),timeZone:'UTC',agent:'all',year:yearNow}
  if(initial)session={demo:initial.demo,fixed:initial.summary,year:initial.summary.year,
    timeZone:initial.summary.timeZone, agent:initial.summary.agent}
  let summary,theme='lime',card='',drawing=0,request=0
  const copy={
    open:['Open session logs','导入会话记录'],local:['Processed on this device','仅在本机处理'],
    make:['Make your card','定制分享卡'],source:['Coding agent','编程助手'],both:['Both','全部'],
    year:['Year','年份'],tz:['Time zone','时区'],color:['Palette','配色'],clear:['Clear data','清除数据'],
    png:['Save card as PNG','保存 PNG 海报'],svg:['Save SVG','下载 SVG'],json:['Stats JSON','统计 JSON'],
    hideHours:['Hide my hourly pattern on PNG and SVG','在 PNG 和 SVG 海报上隐藏作息规律'],
    activity:['Daily activity','活跃日历'],less:['Less','少'],more:['More','多'],
    rhythm:['Coding rhythm','编程时段'],stats:['By the numbers','使用统计'],
    method:['What counts and what stays private?','统计口径与隐私说明'],
    dialog:['Open local sessions','打开本地会话'],
    private:['Choose Claude Code or Codex JSONL files. Your logs stay on this device.','选择 Claude Code 或 Codex 的 JSONL 文件。会话记录仅在本机处理。'],
    drop:['Drop .jsonl files here','把 .jsonl 文件拖到这里'],
    browse:['Choose files','选择文件'],directory:['Choose folder','选择文件夹'],
    where:['Look in your home folder','通常在用户主目录下'],
    limit:['Open up to 256 MiB at once. For a large history, use the CLI. New files replace the current report.','一次最多读取 256 MiB。记录较多时可以使用命令行。新导入的记录会替换当前报告。'],
    cli:['Run from the terminal','查看命令行用法'],
    lime:['Citron','青柠'],wave:['Periwinkle','蓝紫'],flame:['Tangerine','橙红'],night:['Midnight','午夜']
  }
  const descriptions=[
    ['An active day has at least one user prompt. Days, streaks and hours use the selected time zone. A session counts when it has any recognized event, including a reply, a tool call or reported usage. Ties go to the earliest day or hour.',
     '至少发出一条提示的日期记作活跃日。日期、连续天数和小时按所选时区计算。只要会话里存在可识别的事件，就计入会话数。遇到并列时取最早的日期或小时。'],
    ['Token counts use the usage fields recorded in your logs, including cache reads where reported. Some sessions omit them. This view cannot determine charges or time spent working.',
     'Token 数据来自日志中记录的用量，含已报告的缓存读取。部分记录没有用量信息。这里无法推算账单金额或实际工时。'],
    ['Only files you open are read. No account, network requests or browser storage are needed. Clear data or close the tab to drop imported events. The demo uses a fictional full year.',
     '只读取你选择的文件，无需账号、网络或浏览器存储。清除数据或关闭标签页即可移除导入的事件。示例采用一整年的虚构记录。'],
    ['The image shows totals and a pattern shaped by hourly activity. JSON and HTML also reveal dates, hours, model families and time zone. Review those details before sharing. No export includes chat text or paths.',
     '分享图会显示汇总数字，图案取决于每小时的活跃情况。JSON 和 HTML 还包含日期、时段、模型系列和时区。分享前请核对这些信息。导出文件不含对话原文和路径。']
  ]
  function translate() {
    document.documentElement.lang=t('en','zh-CN')
    document.title=t('Agent Wrapped · Your year in Claude Code and Codex','Agent Wrapped · 你的 AI 编程年报')
    $('lang').textContent=t('中文','English')
    $('heading').replaceChildren(document.createTextNode(t('Your year in ','你的 AI ')),el('em',t('code.','编程年报')))
    for(const elem of list('[data-t]')) elem.textContent=t(...copy[elem.dataset.t])
    for(const elem of list('[data-theme]')) {
      elem.title=t(...copy[elem.dataset.theme])
      elem.setAttribute('aria-label',elem.title)
    }
    $('closeImport').setAttribute('aria-label',t('Close','关闭'))
    $('explain').replaceChildren(...descriptions.map(pair=>el('p',t(...pair))))
    $('reset').textContent=session.fixed?t('Try demo','查看示例'):t('Clear data','清除数据')
  }
  function selector(node,values,value) {
    node.replaceChildren(...values.map(v=>new Option(String(v).replaceAll('_',' '),v,false,v===value)))
    node.disabled=!!session.fixed||values.length<2
  }
  function settings() {
    const {agent,year,timeZone,fixed}=session
    const years = !fixed&&session.demo ? [yearNow,yearNow-1,yearNow-2] :
      Array.from(new Set([...summary.years,year])).sort((a,b)=>b-a)
    selector($('year'),years,year)
    if($('zone').options.length===0 || !$('zone').querySelector('option:checked') ||
       $('zone').value!==timeZone || $('zone').disabled!==!!fixed) {
      const local=Intl.DateTimeFormat().resolvedOptions().timeZone
      const available=Intl.supportedValuesOf?.('timeZone') || ['Europe/London','America/New_York','Asia/Shanghai','Asia/Tokyo','Australia/Sydney']
      selector($('zone'),fixed?[timeZone]:[...new Set(['UTC',local,timeZone,...available])],timeZone)
    }
    for(const btn of list('[data-agent]')) {
      btn.setAttribute('aria-pressed',String(btn.dataset.agent===agent))
      btn.disabled=!!fixed
    }
    const info=session.stats
    $('source').textContent=(session.demo?t('Fictional demo','虚构示例'):session.fixed?t('Saved report','已保存的报告'):
      number(info.files)+plural(info.files,'local file',' 个本地文件'))+' · '+year+' · '+timeZone.replaceAll('_',' ')
    $('reset').hidden=session.demo&&!fixed
    let msg=''
    if(!summary.sessions) msg=fixed?t('No activity in this report. Open logs or generate a report for another year.','本报告没有活动。请导入会话记录或生成其他年份的年报。'):t('No activity for this selection. Try another year or agent.','当前选择没有活动，可以切换年份或编程助手。')
    else if(info)msg=t('Import complete. ','已导入。')+number(info.lines)+t(' lines · ',' 行 · ')+
      number(info.invalid)+t(' invalid · ',' 行无效 · ')+number(info.skipped)+t(' ignored · ',' 行忽略 · ')+
      number(info.duplicates)+t(' duplicates',' 行重复')
    $('notice').textContent=msg
    $('notice').hidden=!msg
  }

  function draw() {
    const id=++drawing
    const canvas=$('art')
    for (const b of list('[data-theme]')) b.setAttribute('aria-pressed',String(b.dataset.theme===theme))
    const s=summary
    canvas.setAttribute('aria-label',[
      s.year,s.agent,number(s.prompts)+t(' prompts',' 条提示'),s.activeDays+t(' active days',' 个活跃日'),
      number(s.sessions)+t(' sessions',' 次会话'),s.streak+t(' days in a row',' 天连续活跃')
    ].join(' · '))
    card=AWArt.poster(s,{lang:t('en','zh'),theme,demo:session.demo,hideHours:$('hideHours').checked})
    $('save').disabled=true
    const url=URL.createObjectURL(new Blob([card],{type:'image/svg+xml;charset=utf-8'}))
    const img=new Image()
    const ctx=canvas.getContext('2d')
    ctx.clearRect(0,0,canvas.width,canvas.height)
    img.onload=()=>{
      URL.revokeObjectURL(url)
      if(id!==drawing)return
      ctx.drawImage(img,0,0)
      $('save').disabled=false
    }
    img.onerror=()=>{
      URL.revokeObjectURL(url)
      if(id!==drawing)return
      $('notice').hidden=false
      $('notice').textContent=t('The preview could not render. SVG is still available.','预览加载失败，仍可下载 SVG。')
    }
    img.src=url
  }
  function calendar(s) {
    const halves=list('#map .map')
    for(const grid of halves)grid.replaceChildren()
    const shift=(new Date(s.days[0].date+'T00:00:00Z').getUTCDay()+6)%7
    for(let i=0;i<shift;i++)halves[0].append(el('b'))
    const selected=s.days.findIndex(d=>d.date===s.busiest)
    const buttons=[]
    let current
    const activate=b=>{
      if(current){
        current.tabIndex=-1
        current.setAttribute('aria-pressed','false')
      }
      current=b
      b.tabIndex=0
      b.setAttribute('aria-pressed','true')
      $('day').textContent=b.title
    }
    s.days.forEach((d,i)=>{
      const b=el('button')
      const text=d.date+' · '+number(d.prompts)+plural(d.prompts,'prompt',' 条提示')+' · '+
        number(d.sessions)+plural(d.sessions,'session',' 次会话')
      b.title=text
      b.setAttribute('aria-label',text)
      b.setAttribute('aria-pressed','false')
      b.className='l'+(d.prompts?Math.ceil(4*d.prompts/s.busiestCount):0)
      b.tabIndex=-1
      b.onclick=b.onfocus=()=>activate(b)
      b.onpointerenter=()=>$('day').textContent=text
      b.onpointerleave=()=>$('day').textContent=current?.title||''
      b.onkeydown=e=>{
        const step={ArrowRight:7,ArrowLeft:-7,ArrowUp:-1,ArrowDown:1}[e.key]
        if(step) {e.preventDefault();buttons[Math.max(0,Math.min(s.days.length-1,i+step))].focus()}
      }
      buttons.push(b)
      halves[Math.floor((shift+i)/189)].append(b)
    })
    activate(buttons[Math.max(0,selected)])
    $('activeText').textContent=s.activeDays+plural(s.activeDays,'active day',' 个活跃日')+(s.start?' · '+t('Best streak ','最长连续 ')+s.start+' – '+s.end:'')
  }
  function stats(s) {
    const max=Math.max(1,...s.hours)
    $('peak').textContent=s.peakHour==null?t('No prompts recorded','没有提示记录'):
      t('Peak hour ','最活跃时段 ')+hour(s.peakHour)+' – '+hour((s.peakHour+1)%24)+' · '+number(max)+plural(max,'prompt',' 条提示')
    $('readHour').textContent=s.timeZone
    $('hourBars').replaceChildren(...s.hours.map((n,i)=>{
      const b=el('button')
      b.style.height=(n?Math.max(n/max*100,2):1)+'%'
      b.title=hour(i)+' · '+number(n)+plural(n,'prompt',' 条提示')
      b.setAttribute('aria-label',b.title)
      if(i===s.peakHour)b.className='best'
      b.onpointerenter=b.onfocus=b.onclick=()=>$('readHour').textContent=b.title
      return b
    }))
    const rows=[
      ['Claude Code'+t(' prompts',' 提示'),number(s.agents.claude)],
      ['Codex'+t(' prompts',' 提示'),number(s.agents.codex)],
      [t('Replies','文字回复'),number(s.replies)],
      [t('Tool calls','工具调用'),number(s.tools)],
      [t('Recorded tokens','记录的 token'),number(s.tokens)],
      [t('Top model by tokens','Token 最多的模型'),s.models[0]?.name||'—'],
      [t('Busiest day','最活跃日'),s.busiest||'—']
    ]
    $('counts').replaceChildren(...rows.map(([k,v])=>{
      const row=el('div')
      row.append(el('dt',k),el('dd',v))
      return row
    }))
  }
  function refresh(recalculate=true) {
    if(recalculate) {
      summary=session.fixed||AWStats.summarize(session.events,session)
      session.year=summary.year
    }
    translate()
    settings()
    draw()
    calendar(summary)
    stats(summary)
  }

  async function loadFiles(input) {
    const chosen=Array.from(input).filter(f=>/\.jsonl$/i.test(f.name))
    const id=++request
    const message=text=>$('progress').textContent=text
    if(!chosen.length)return message(t('Choose at least one .jsonl file.','请选择至少一个 .jsonl 文件。'))
    if(chosen.length>10000||chosen.reduce((n,f)=>n+f.size,0)>256*1024*1024) {
      return message(t('Over 10,000 files or 256 MiB. Try a smaller folder or the CLI.','超过一万个文件或 256 MiB，请选择较小的文件夹或使用命令行。'))
    }
    const parser=AWParse.createParser()
    const maxLine=16*1024*1024
    let lines=0
    function push(line) {
      if(++lines>1000000||line.length>maxLine)throw new RangeError()
      parser.push(line)
    }
    try {
      for(let i=0;i<chosen.length;i++) {
        if(id!==request)return
        message(t('Reading ','正在读取 ')+(i+1)+' / '+chosen.length)
        parser.startFile()
        const reader=chosen[i].stream().getReader()
        const decoder=new TextDecoder('utf-8',{fatal:true})
        let rest='',tick=performance.now()
        try {
          for(;;) {
            if(id!==request)return
            const {done,value}=await reader.read()
            const data=rest+(done?decoder.decode():decoder.decode(value,{stream:true}))
            const rows=data.split('\n')
            rest=rows.pop()
            for(const line of rows)push(line)
            if(rest.length>maxLine)throw new RangeError()
            if(done){if(rest)push(rest);break}
            if(performance.now()-tick>50) {
              await new Promise(resolve=>setTimeout(resolve,0))
              tick=performance.now()
            }
          }
        } finally {await reader.cancel().catch(()=>{})}
      }
      if(id!==request)return
      const {events,stats}=parser.finish()
      if(!events.length)return message(t('No supported events found. Choose Codex or Claude Code session logs.','没有找到可识别的事件，请选择 Codex 或 Claude Code 会话日志。'))
      const next={events,stats,demo:false,timeZone:session.timeZone,agent:'all'}
      const data=AWStats.summarize(events,next)
      session={...next,year:data.year}
      summary=data
      $('import').close()
      refresh(false)
    } catch(err) {
      if(id===request)message(err instanceof RangeError?
        t('This log exceeds browser limits. Try the CLI.','数据超过浏览器处理范围，请尝试命令行。'):
        t('Could not read these files. Choose UTF-8 JSONL logs.','读取失败，请使用 UTF-8 编码的 JSONL 文件。'))
    }
  }
  function download(blob,name) {
    if(!blob)return
    const url=URL.createObjectURL(blob)
    const a=el('a')
    a.href=url
    a.download='agent-wrapped-'+summary.year+'-'+summary.agent+(session.demo?'-demo':'')+'.'+name
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  $('save').onclick=()=>{
    const id=drawing
    $('art').toBlob(blob=>{if(id===drawing)download(blob,'png')},'image/png')
  }
  $('saveSVG').onclick=()=>download(new Blob([card],{type:'image/svg+xml;charset=utf-8'}),'svg')
  $('saveJson').onclick=()=>download(new Blob([JSON.stringify(summary,null,2)+'\n'],{type:'application/json'}),'json')
  $('lang').onclick=()=>{zh=!zh;refresh(false)}
  $('year').onchange=()=>{
    session.year=Number($('year').value)
    if(session.demo)session.events=AWStats.demo(session.year)
    refresh()
  }
  $('zone').onchange=()=>{
    const next={...session,timeZone:$('zone').value}
    try {
      let updated=AWStats.summarize(next.events,next)
      if(!updated.years.includes(next.year)) {
        next.year=updated.years[0]
        updated=AWStats.summarize(next.events,next)
      }
      session=next;summary=updated;refresh(false)
    } catch {
      $('zone').value=session.timeZone
      $('notice').hidden=false
      $('notice').textContent=t('This time zone puts a date out of range.','转换时区后部分日期超出范围。')
    }
  }
  for(const b of list('[data-agent]'))b.onclick=()=>{session.agent=b.dataset.agent;refresh()}
  for(const b of list('[data-theme]'))b.onclick=()=>{theme=b.dataset.theme;draw()}
  $('hideHours').onchange=draw
  $('add').onclick=()=>{$('progress').textContent='';$('import').showModal()}
  $('closeImport').onclick=()=>$('import').close()
  $('import').onclose=()=>{request++;$('drop').classList.remove('over')}
  $('browse').onclick=()=>$('files').click()
  $('browseDir').onclick=()=>$('folder').click()
  $('browseDir').hidden=!('webkitdirectory' in $('folder'))
  for(const button of [$('folder'),$('files')])button.onchange=()=>{
    if(button.files.length)loadFiles(button.files)
    button.value=''
  }
  $('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')}
  $('drop').ondragleave=()=>$('drop').classList.remove('over')
  $('drop').ondrop=e=>{
    e.preventDefault()
    $('drop').classList.remove('over')
    loadFiles(e.dataTransfer.files)
  }
  for(const name of ['dragover','drop'])window.addEventListener(name,e=>e.preventDefault())
  $('reset').onclick=()=>{
    request++
    session={demo:true,events:AWStats.demo(yearNow),year:yearNow,agent:'all',timeZone:'UTC'}
    refresh()
  }
  refresh()
})()
