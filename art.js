'use strict'
// The poster is a pure function of four public counts, the selected agent and
// the hourly distribution. The browser renders this same SVG into the PNG.
;(function(root) {
  const colors = {
    lime:['#dafa54','#101800','#101800'],
    wave:['#aebeff','#111643','#2838c8'],
    flame:['#ff6941','#30130c','#572015'],
    night:['#181b25','#f4f3ed','#c8fa5a']
  }
  const esc = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c])
  const num = n => Number.isSafeInteger(n)&&n>0?n:0
  const fmt = n => num(n).toLocaleString('en-US')
  const pi = Math.PI
  const r = v => Math.round(v*10)/10

  function pattern(s,ink) {
    const hours=Array.from({length:24},(_,i)=>num(s.hours?.[i]))
    const peak = Math.max(...hours,1)
    const values=hours.map(n=>n/peak)
    const phase=(num(s.peakHour)/24)*pi*2
    // Each sector corresponds to one hour. Interpolation preserves the profile
    // while the rotation between rings builds a continuous, open spiral.
    const points=[]
    const segments=120
    for(let j=0;j<segments;j++) {
      const h=j*24/segments, k=Math.floor(h), t=(1-Math.cos(pi*(h-k)))/2
      const v=values[k]*(1-t)+values[(k+1)%24]*t
      const a=j/segments*2*pi-pi/2
      points.push([a,v])
    }
    let d=''
    for(let row=0;row<43;row++) {
      const k=row/42
      let ring=''
      for(const [a,v] of points) {
        const rad=(100+262*k)*(1+.085*Math.cos(5*a+phase)+.08*Math.cos(3*a-phase)+v*.21)
        const theta=a+1.17*k+phase*.23
        const x=1284+Math.cos(theta)*rad
        const y=466+Math.sin(theta)*rad*.91
        ring+=(ring?'L':'M')+r(x)+' '+r(y)
      }
      d+=ring+'Z'
    }
    return '<path fill="none" stroke="'+ink+'" stroke-width="3.9" stroke-linejoin="round" d="'+d+'"/>'
  }

  function poster(s,o={}) {
    const zh=o.lang==='zh', t=(en,cn)=>zh?cn:en
    const [bg,ink,accent]=colors[Object.hasOwn(colors,o.theme)?o.theme:'lime']
    const font='Arial, Helvetica, Microsoft YaHei, sans-serif'
    const mono='Consolas, Menlo, monospace'
    const agent=s.agent==='codex'?'Codex':s.agent==='claude'?'Claude Code':'Claude Code + Codex'
    const p=fmt(s.prompts), y=String(num(s.year)).slice(-4)
    const text=(x,y,v,size,bold=500,space=0,family=font,anchor='start')=>
      '<text x="'+x+'" y="'+y+'" font-family="'+family+'" font-size="'+size+'" font-weight="'+bold+'" letter-spacing="'+space+'" text-anchor="'+anchor+'">'+esc(v)+'</text>'
    const metric=(x,n,label)=>text(x,804,fmt(n),Math.min(100,Math.floor(555/Math.max(fmt(n).length,1))),700,-4)+text(x,861,label,32,600)
    const title=[y,'Agent Wrapped',agent,fmt(s.prompts)+t(' prompts',' 条提示'),fmt(s.activeDays)+t(' active days',' 个活跃日'),fmt(s.sessions)+t(' sessions',' 次会话'),fmt(s.streak)+t(' days in a row',' 天连续活跃')].join(' · ')
    return '<svg xmlns="http://www.w3.org/2000/svg" width="1620" height="1080" viewBox="0 0 1620 1080" role="img">'+
      '<title>'+esc(title)+'</title><rect fill="'+bg+'" width="1620" height="1080"/>'+
      '<g fill="'+ink+'">'+pattern(o.hideHours ? {} : s,accent)+
      '<path d="M84 87l24 40 24-57 22 57 25-49" stroke="'+ink+'" stroke-width="13" fill="none"/>'+
      text(205,121,'Agent Wrapped',52,750,-2)+
      (o.demo?'<rect x="604" y="74" width="124" height="54" fill="none" rx="27" stroke="'+ink+'" stroke-width="2"/>'+text(666,110,t('DEMO','示例'),27,700,1,mono,'middle'):'')+
      text(85,286,agent,43,600,-1)+
      text(70,520,p,Math.min(262,Math.floor(1270/Math.max(p.length,1))),760,-Math.min(16,Math.floor(70/p.length)))+
      text(88,630,t(s.prompts===1?'prompt sent':'prompts sent','条编程提示'),61,550,-2)+
      metric(87,s.activeDays,t('Active days','活跃天数'))+
      metric(428,s.sessions,t('Sessions','会话次数'))+
      metric(764,s.streak,t('Day streak','最长连续天数'))+
      text(1284,493,y,66,800,-4,mono,'middle')+
      '<path stroke="'+ink+'" stroke-width="2" d="M88 927H1532"/>'+
      text(88,1008,'github.com/technology1521/agent-wrapped',32,600,-.4,mono)+
      text(1532,1008,t('YEAR IN CODE','编程年报')+' / '+y,32,700,1,mono,'end')+
      '</g></svg>'
  }
  const api={poster}
  if (typeof module!=='undefined'&&module.exports) module.exports=api
  else root.AWArt=api
})(globalThis)
