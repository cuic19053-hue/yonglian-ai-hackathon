// Real pointer, keyboard and touch paths on the local file. All test data live
// inside the browser's disposable user directory created by chrome.mjs.
import {open,stop,run,send,sleep,errors,scratch} from './chrome.mjs'
import {coverageScene,month} from './scene.mjs'
import {mkdirSync,writeFileSync,readFileSync,readdirSync,mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
import '../sheets.js'
import '../ledger.js'
import assert from 'node:assert/strict'
const F=globalThis.YLFinance,q=JSON.stringify
const capture=process.argv.includes('--frames')
const dir=new URL('./visual/frames/',import.meta.url)
if(capture)mkdirSync(dir,{recursive:true})
const scene=coverageScene()
const {book,calc,missing,zero,replacement}=scene
const format=n=>(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const action=(a,id)=>`[data-a="${a}"]`+(id!=null?`[data-id="${id}"]`:'')
const modal=(a,id)=>'#dialog[open] '+action(a,id)
const el=(s,fn)=>run(`(()=>{const x=document.querySelector(${q(s)});if(!x)throw Error("Missing "+${q(s)});return ${fn}})()`)
const txt=async (s='body')=>el(s,'x.innerText')
const db=()=>run(`JSON.parse(localStorage.getItem('yl-finance:v1')).books['${month}']`)
const now=async()=>F.calculate(await db(),month)
let mobile=false,profile='desktop'
async function until(test,why=test){
  for(let n=0;n<80;n++){if(await run(test))return;await sleep(32)}
  throw Error('Timed out '+why)
}
const flush=async()=>{await run("navigator.locks?.request('yl-finance:v1',()=>{})");await sleep(24)}
const key=async(key,code)=>{
  for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,...(type==='keyDown'&&key==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})})
  await flush()
}
const click=async selector=>{
  const box=await el(selector,`(()=>{
    if(x.matches(':disabled'))throw Error("Disabled "+x.outerHTML.slice(0,140))
    let r=x.getBoundingClientRect()
    if(!r.width||!r.height)throw Error("Hidden "+x.outerHTML.slice(0,120))
    if(r.y<0||r.bottom>innerHeight||!x.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))){
      x.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});r=x.getBoundingClientRect()
    }
    const a=Math.round(r.x+r.width/2),b=Math.round(r.y+r.height/2),hit=document.elementFromPoint(a,b)
    if(!x.contains(hit))throw Error("Obscured "+x.outerHTML.slice(0,120)+" by "+hit?.outerHTML.slice(0,120))
    return {x:a,y:b}
  })()`)
  if(mobile){
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[box]})
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else{
    await send('Input.dispatchMouseEvent',{...box,type:'mouseMoved'})
    for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{...box,type,button:'left',clickCount:1})
  }
  await flush()
}
const set=(selector,v)=>el(selector,`(()=>{x.value=${q(v)};for(const k of ['input','change'])x.dispatchEvent(new Event(k,{bubbles:true}))})()`)
const put=async b=>{
  await run(`localStorage.setItem('yl-finance:v1',${q(q({current:month,books:{[month]:b}}))})`)
  await send('Page.reload')
  await sleep(250)
  await until("document.querySelector('[data-ledger]')&&document.readyState==='complete'")
  await run('window.scrollTo(0,0)')
}
async function viewport(w,h,touch){
  mobile=touch;profile=mobile?'mobile':'desktop'
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile})
  await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5})
}
async function screen(name,type='webp'){
  const {data}=await send('Page.captureScreenshot',{format:type,quality:94})
  writeFileSync(new URL(`${profile}-${name}.${type}`,dir),Buffer.from(data,'base64'))
}
// Capture frames from the browser's own animations, including their native
// easing and stagger. Only the playback clock is controlled, never the UI data.
async function frames(name,act,selector,times){
  if(capture)await screen(name+'-start')
  if(capture)await send('Animation.setPlaybackRate',{playbackRate:0})
  try{
    await act()
    const targets=await run(`(()=>{
      window.track=document.getAnimations().filter(a=>a.effect?.target?.matches(${q(selector)})&&!(a instanceof CSSTransition))
      if(track.length)track.push(...document.getAnimations().filter(a=>a.effect?.target?.id==='toast'))
      return track.map(a=>a.effect.target.className)
    })()`)
    assert.ok(targets.length,name+' must have at least one data-driven animation')
    if(capture){
      for(const time of times){
        await run(`track.forEach(a=>{a.pause();a.currentTime=${time}})`)
        await sleep(24);await screen(name+'-'+time)
      }
    }
  }finally{
    if(capture)await send('Animation.setPlaybackRate',{playbackRate:1})
    await run("window.track?.forEach(a=>a.finish());delete window.track")
  }
}
const kind=k=>'.dayTile[data-kind="'+k+'"]'
const isOpen="document.querySelector('#dialog').open"
const focused="document.activeElement.dataset.key"
async function trace(){
  await put(book)
  const v=calc.coverage
  assert.equal(await run("document.querySelectorAll('.dayTile').length"),v.days.length)
  assert.equal(await run("document.querySelectorAll('.dayTile[tabindex=\"0\"]').length"),1)
  assert.equal(await el(kind('missing'),'x.dataset.key'),q([missing.shop,missing.day]))
  assert.equal(await el(kind('zero'),'x.dataset.key'),q([zero.shop,zero.day]))
  assert.ok(await el(kind('zero'),'x.getClientRects().length'))
  assert.equal(await run("document.querySelectorAll('[data-kind=closed]').length"),v.days.filter(x=>x.state==='closed').length)
  assert.equal(await run("document.querySelectorAll('[data-kind=duplicate]').length"),v.days.filter(d=>d.rows.some(r=>r.peers.length)).length)
  await click(kind('zero'))
  assert.match(await txt('#dialog'),/净销售额 0\.00 元/)
  assert.match(await txt('#dialog'),/03-零销售正确.csv/)
  await click(modal('close'))
  await click('.dayTile[data-kind="closed"]:is(.dates>div:not([hidden])>button)')
  assert.match(await txt('#dialog'),/闭店免交/);assert.equal(await run("!!document.querySelector('#dialog [data-a=targetImport]')"),false)
  await click(modal('close'))
  const duplicate=calc.pending.filter(r=>r.peers.length)
  const [r,peer]=duplicate
  if(mobile)await click('.nextTasks '+action('locate',v.days.findIndex(d=>d.rows.includes(r))))
  if(mobile){await click(modal('close'));await run('scrollTo(0,0)')}
  const origin=kind('duplicate')
  if(mobile)assert.equal(await el(origin,"getComputedStyle(x).webkitTapHighlightColor"),'rgba(0, 0, 0, 0)')
  await frames('trace',()=>click(origin),'.dayDialog,.traceLine,.stamp,.daySource',[0,65,135,220,335,490])
  assert.match(await txt('#dialog'),/重传/)
  assert.equal(await el('.daySources button','x.dataset.id'),String(r.row.id))
  for(const item of duplicate)assert((await txt('#dialog')).includes(item.row.file+' · 第 '+item.row.line+' 行'))
  await click(modal('row',r.row.id))
  assert.match(await txt('#dialog'),/本行未计入/)
  await set('#dialog [name=reason]','留在当前表单')
  await click(modal('row',peer.row.id))
  assert.match(await txt('#error'),/尚未保存/)
  assert.equal(await el('#dialog [name=reason]','x.value'),'留在当前表单')
  await set('#dialog [name=reason]','')
  await click(modal('rowShop',r.row.id))
  const store=calc.stores.find(s=>s.shop===r.shop)
  assert.ok((await txt('#dialog')).includes(format(store.profit)))
  await click(modal('row',r.row.id));await click(modal('rowDay'))
  await click(modal('row',r.row.id));await click(modal('keep',r.row.id));await click(modal('keepConfirm',r.row.id))
  const after=await now()
  assert.equal(after.ignored,calc.ignored+duplicate.length-1)
  assert.equal(after.pending.length,calc.pending.length-duplicate.length)
  assert.equal(after.coverage.missing,v.missing)
  assert.equal(await run(focused),q([r.shop,r.day]))
  assert.equal(await run('document.activeElement.dataset.state'),'ready')
  assert.ok((await txt('.profitStrip')).includes(format(after.total.profit)))
  assert.equal(await run("document.querySelectorAll('[data-kind=duplicate]').length"),0)
  console.log(profile,'zero, closure, source → duplicate, unsaved guard → profit → retain original, restored focus')
}

async function receipt(){
  await put(book)
  await click(kind('missing'))
  assert.match(await txt('#dialog'),/未收到当天的原行/)
  assert.equal(await run("!!document.querySelector('.daySource')"),false)
  await click(modal('targetImport'))
  const wrong=replacement.replaceAll(missing.day,'2026-12-09')
  await set('#paste',wrong);await click(modal('parse'));await click(modal('preview'))
  assert.match(await txt('#error'),/补交目标/)
  assert.deepEqual(await db(),book)
  await click(modal('retryImport'))
  await set('#paste',replacement);await click(modal('parse'));await click(modal('preview'))
  assert.match(await txt('#dialog'),/确认导入/)
  const before=await run(`(()=>{
    window.oldTiles=[...document.querySelectorAll('.dayTile')]
    window.changed=new Set()
    window.observer=new MutationObserver(list=>list.forEach(m=>{
      const b=m.target.closest?.('.dayTile')
      if(b)changed.add(b.dataset.key)
    }))
    observer.observe(document.querySelector('.matrix'),{attributes:true,subtree:true,childList:true})
    return [scrollY,document.querySelector('#calendarShop').value,document.querySelector('.segment b').textContent]
  })()`)
  await frames('receipt',()=>click(modal('commit')),'.dayTile,.bookCount,.dayReceipt',[0,85,185,355,550,845])
  await until('!'+isOpen)
  const [same,changed,y,shop,segment]=await run(`(()=>{
    const next=[...document.querySelectorAll('.dayTile')]
    observer.disconnect()
    return [oldTiles.filter((x,i)=>x===next[i]).length,Array.from(changed),scrollY,
      document.querySelector('#calendarShop').value,document.querySelector('.segment b').textContent]
  })()`)
  assert.equal(same,calc.coverage.days.length)
  assert.deepEqual(changed,[q([missing.shop,missing.day])])
  assert.deepEqual([y,shop,segment],before)
  assert.equal(await run(focused),q([missing.shop,missing.day]))
  const s=await now()
  assert.equal(s.coverage.missing,0);assert.equal(s.coverage.zero,1)
  assert.equal(s.coverage.complete,calc.coverage.complete+1)
  const present=F.calculate(F.sample(month),month)
  assert.equal(s.total.profit,present.total.profit)
  assert.equal(s.originalBookProfit,present.originalBookProfit)
  const change=s.total.profit-calc.total.profit
  assert((await txt('.dayReceipt')).includes(format(change)))
  assert((await txt('.profitStrip')).includes(format(s.total.profit)))
  await click('.dayReceipt button')
  assert.match(await txt('#dialog'),/粘贴日表.csv/);await click(modal('close'))
  await send('Page.reload');await sleep(320)
  assert.deepEqual((await now()).total,s.total)
  console.log(profile,'rejected wrong month, retry; preserved',same,'buttons, changed only',...changed,'profit',format(change))
}
async function feeFlow(){
  await put(book)
  const f=calc.fees.find(a=>a.reason&&a.parts)
  const exclude=action('exclude',f.id),change=modal('toggleFee',f.id)
  await click(action('nav','fees'))
  await click(exclude)
  assert((await txt('.profitChange')).includes(format(calc.total.profit-f.allocated)))
  await frames('fees',()=>click(change),'.profitChange,[data-money]',[0,100,210,360,610,960])
  const on=await now()
  assert.equal(on.originalBookProfit,calc.originalBookProfit)
  assert.equal(on.total.profit,calc.total.profit-f.allocated)
  assert((await txt('.profitStrip .profitChange')).includes(format(calc.total.profit)+' → '+format(on.total.profit)))
  assert.match(await txt('.profitStrip .profitChange'),/保持不变/)
  await click(exclude);await click(change);assert.match(await txt('#error'),/剔除理由/)
  await set('#dialog [name=reason]',f.reason);await click(change)
  assert.deepEqual((await now()).total,calc.total)
  const fee=calc.fees.find(a=>a.parts&&a.basis!=='equal')
  await click(action('fee',fee.id))
  await set('#dialog [name=basis]','equal')
  await until("document.querySelector('#feePreview').innerText.includes('店间重分配')")
  assert.equal((await now()).fees.find(a=>a.id===fee.id).basis,fee.basis)
  await click(modal('close'))
  await click(action('weights'))
  for(const [i] of calc.stores.entries())await set('[name=area'+i+']','0')
  await until("document.querySelector('#feePreview').innerText.includes('未分摊')")
  await click(modal('saveWeights'))
  const held=await now()
  assert.equal(held.originalBookProfit,calc.originalBookProfit)
  assert.equal(held.canConfirm,false);assert(held.unallocated>0)
  assert.match(await txt('.profitStrip'),/未分摊暂差/)
  await click(action('nav','bridge'));await click('.bridgePanel '+action('review'))
  assert.match(await txt('#dialog'),/未完成分摊/)
  assert.equal(await run('!!document.querySelector("#agree")'),false)
  await click(modal('close'))
  const old=structuredClone(book);delete old.calendar
  await put(old)
  assert.match(await txt('.bookCount'),/应交待核/)
  assert.equal(await run('document.querySelectorAll("[data-state=missing]").length'),0)
  await click(action('download'))
  assert.match(await txt('#dialog'),/试算草稿/);await click(modal('close'))
  console.log(profile,'fee before/after, required reason, abandoned preview, zero weights and missing roster')
}

async function keyboard(){
  await put(book)
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  await el(kind('missing'),'x.focus()')
  await key('ArrowDown',40)
  assert.equal(await run(focused),q([zero.shop,zero.day]))
  await key('ArrowRight',39);assert.equal(await run('document.activeElement.dataset.state'),'closed')
  await key('ArrowLeft',37);await key('ArrowUp',38)
  assert.equal(await run(focused),q([missing.shop,missing.day]))
  await key('Enter',13);assert(await run(isOpen))
  assert.equal(await run('document.getAnimations().length'),0)
  assert.match(await txt('#dialog'),/缺报/)
  await key('Escape',27)
  assert.equal(await run(focused),q([missing.shop,missing.day]))
  await key('End',35);await key('ArrowRight',39)
  assert.equal(await run('document.activeElement.getClientRects().length'),1)
  assert.equal(await run("document.querySelectorAll('.dayTile[tabindex=\"0\"]').length"),1)
  await run(`for(let n=0;n<20;n++)document.querySelector('[data-a=coverageMode][data-id=issues]').click()`)
  assert.equal(await run("document.querySelector('.bookModes [aria-pressed=true]').dataset.id"),'all')
  assert.deepEqual(await db(),book)
  await send('Emulation.setEmulatedMedia',{features:[]})
  console.log(profile,'keyboard axes, Enter/Esc, no animations, rapid filter switching')
}
async function noSpill(label){
  const spill=await run(`[...document.querySelectorAll('html,.bookSheet,.matrix,.ledgerBody,.bookHead,.sheetTools,.profitStrip,.summary,dialog[open],dialog[open] .modalbody,dialog[open] .modalfoot,.feePanel,.daySource,.nextTasks,.legendBar')].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth])`)
  assert.deepEqual(spill,[],label)
}
async function stress(){
  await viewport(320,680,true)
  await put(F.blank());await noSpill('blank month')
  assert.match(await txt('.ledgerBody'),/先设置/)
  assert.match(await txt('.bookCount'),/待核/)
  const absent=structuredClone(book)
  absent.rows=absent.rows.filter(row=>row.data.shop!==zero.shop)
  await put(absent);await set('#calendarShop',zero.shop)
  await click(kind('missing'));await click(modal('unreported'))
  assert.match(await txt('#dialog'),/不能按零利润填报/)
  assert((await txt('#dialog')).includes(format(F.calculate(absent,month).total.profit)))
  await click(modal('rowDay'));assert.match(await txt('#dialog'),/未收到当天/)
  await click(modal('close'))
  const invalid=structuredClone(book)
  invalid.rows.find(row=>row.data.shop===zero.shop).data.end='1'
  await put(invalid);await set('#calendarShop',zero.shop)
  await click(kind('stock'));await click(modal('row'));await click(modal('rowBasis'))
  assert.match(await txt('#dialog'),/尚无有效行/)
  await click(modal('row'));assert.match(await txt('#dialog'),/本行未计入/)
  await click(modal('close'))
  const b=structuredClone(book)
  const shop='营业点「'+'南区临时店A'.repeat(18)+'」'
  const long='调账补传'+'很长的文件名'.repeat(22)+' 01 <复核> & "交接".csv'
  const duplicate=calc.pending.find(r=>r.peers.length)
  for(const row of b.rows){
    if(row.data.shop===duplicate.shop){
      row.raw.shop=row.data.shop=shop;row.file=long
    }
  }
  for(const x of [...b.calendar.shops,...b.weights])if(x.shop===duplicate.shop)x.shop=shop
  b.calendar.source='跨店排班'.repeat(42)
  b.fees[0].name='临时活动'.repeat(9)
  await put(b);await noSpill('long names in matrix')
  await click('.statusKey '+action('coverageMode','duplicate'))
  await noSpill('long names in queue')
  await click('.dayQueue button');await noSpill('long names in source list')
  assert((await txt('#dialog')).includes(long))
  await click(modal('row',duplicate.row.id))
  await noSpill('long names in row');await click(modal('close'))
  await click(action('nav','fees'))
  await noSpill('long names in fees')
  await click(action('parts',b.fees[0].id));await noSpill('long names in allocation')
  await click(modal('close'))
  console.log('320 px blank month, missing whole store, no valid rows, long store, source, file, fee and allocation views fit')
}
async function filteredRetry(){
  await viewport(390,844,true)
  const b=structuredClone(book)
  b.rows=b.rows.filter(r=>!(r.data.day===missing.day&&r.data.shop==='永联中心店'))
  await put(b)
  await click('.bookModes '+action('coverageMode','missing'))
  const sel='.dayQueue button'
  assert.equal(await run('document.querySelectorAll(".dayQueue button").length'),2)
  const ix=F.calculate(b,month).coverage.days.findIndex(d=>d.shop===missing.shop&&d.day===missing.day)
  await run('window.otherButton=document.querySelector(".dayQueue button");void 0')
  await click('.dayQueue '+action('day',ix))
  await click(modal('targetImport'))
  await set('#paste',replacement);await click(modal('parse'));await click(modal('preview'))
  await run(`(()=>{
    const fn=Storage.prototype.setItem
    Storage.prototype.setItem=function(...args){
      Storage.prototype.setItem=fn
      throw new DOMException('模拟不足','QuotaExceededError')
    }
    const submit=document.querySelector('[data-a=commit]')
    for(let n=0;n<6;n++)submit.click()
    return navigator.locks?.request('yl-finance:v1',()=>{})
  })()`)
  await until("document.querySelector('.dayReceipt')?.innerText.includes('未保存')")
  assert.deepEqual(await db(),b)
  assert.equal(await el(sel,'x===window.otherButton'),true)
  assert.equal(await run('document.querySelectorAll(".dayQueue button").length'),1)
  assert.equal(await el('.bookModes [aria-pressed=true]','x.dataset.id'),'missing')
  await click(action('retrySave'))
  const saved=await now()
  assert.equal(saved.coverage.missing,1)
  assert.equal(saved.ignored,calc.ignored)
  assert.equal((await db()).history.length,b.history.length+1)
  assert.equal(saved.confirmed,'')
  console.log('Filtered multi-gap retry retained the other button, six clicks recorded once, quota retry persisted only the draft')
}
async function exportedExercise(c){
  const folder=mkdtempSync(resolve(scratch,'exercise-'))
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:folder})
  await click(action('download'))
  assert.match(await txt('#dialog'),/已确认月报/)
  await click(modal('export'))
  let file
  for(let n=0;n<80&&!file;n++){await sleep(40);file=readdirSync(folder).find(f=>f.endsWith('.xlsx'))}
  assert(file?.endsWith('已确认.xlsx'))
  const zip=readFileSync(resolve(folder,file))
  const entries=await YLSheets.unzip(zip.buffer.slice(zip.byteOffset,zip.byteOffset+zip.byteLength))
  const [sheet,bridge,days]=await run(`(()=>{
    const read=xml=>Array.from(new DOMParser().parseFromString(xml,'application/xml').querySelectorAll('row'),
      row=>[...row.children].map(cell=>cell.textContent))
    return [${[1,3,7].map(i=>'read('+q(entries.get('xl/worksheets/sheet'+i+'.xml'))+')').join(',')}]
  })()`)
  const report=Object.fromEntries(sheet),numbers=Object.fromEntries(bridge)
  assert.match(report.多店经营月报,/已确认/)
  assert.equal(+report.有效行,c.ok.length)
  assert.equal(+report['待核对（未计入）'],0);assert.equal(+report.已忽略,c.ignored)
  assert.equal(+report.零销售已齐店日,c.coverage.zero)
  assert.equal(numbers.原始账面利润,F.decimal(c.originalBookProfit))
  assert.equal(numbers.管报利润,F.decimal(c.total.profit))
  assert.equal(numbers.管报减原始账面,F.decimal(c.profitDelta))
  const day=(shop,d)=>days.find(row=>row[1]===shop&&row[2]===d)
  assert.equal(day(zero.shop,zero.day)[4],'零销售')
  assert.equal(day(missing.shop,missing.day)[4],'已齐')
  assert(days.slice(1).every(d=>d.at(-1)==='已确认'))
}
async function closeExercise(draft){
  const current=async()=>F.calculate(await draft(),month)
  await set('#calendarShop',zero.shop)
  assert((await txt('.bookTarget')).includes(zero.shop))
  assert(!(await txt('.bookTarget')).includes(missing.shop))
  assert.equal(await el('.bookTarget button','x.dataset.id'),zero.shop)
  await set('#calendarShop','')
  while((await current()).pending.length){
    const previous=await current(),d=YLLedger.priority(previous.coverage.days)[0]
    const r=d.rows.find(r=>r.issues.length)
    await click('.bookTarget button')
    await click(modal('row',r.row.id))
    if(r.peers.length){
      await click(modal('keep',r.row.id));await click(modal('keepConfirm',r.row.id))
    }else{
      await click(modal('suggest',r.row.id));await click(modal('saveRow',r.row.id))
    }
    assert((await current()).pending.length<previous.pending.length)
  }
  const done=await current()
  assert(done.canConfirm&&!done.confirmed)
  assert.equal(done.coverage.complete,done.coverage.expected)
  assert.equal(done.ignored,1)
  await click(action('nav','bridge'));await click('.bridgePanel '+action('review'))
  await click('#agree');await click(modal('confirm'))
  assert((await current()).confirmed)
  const fee=done.fees.find(f=>f.reason&&f.allocated)
  await click(action('nav','fees'));await click(action('exclude',fee.id));await click(modal('toggleFee',fee.id))
  const included=await current()
  assert.equal(included.confirmed,'')
  assert.equal(included.originalBookProfit,done.originalBookProfit)
  assert.equal(included.total.profit,done.total.profit-fee.add)
  await click(action('exclude',fee.id));await set('#dialog [name=reason]',fee.reason)
  await click(modal('toggleFee',fee.id))
  assert.deepEqual((await current()).total,done.total)
  assert.equal((await current()).confirmed,'')
  await click(action('nav','bridge'));await click('.bridgePanel '+action('review'))
  await click('#agree');await click(modal('confirm'))
  await send('Page.reload');await sleep(360)
  assert.match(await txt('.op-report'),/已确认/)
  await exportedExercise(await current())
  console.log(profile,'combined path verified in reopened XLSX',done.coverage.summary,'rows',done.ok.length,done.pending.length,done.ignored,
    'stock',done.total.stock,'book',format(done.originalBookProfit),'report',format(done.total.profit),'add-back',format(done.profitDelta))
}
async function exerciseTab(){
  const ordinary=await run("localStorage.getItem('yl-finance:v1')")
  await click(action('help'))
  const link=await el('.exerciseLink a','x.href')
  assert(link.startsWith('file:')&&link.includes('?exercise=day'))
  await send('Page.navigate',{url:link})
  await sleep(380)
  assert.match(await txt('.demo'),/缺报演练/)
  const draft=()=>run("JSON.parse(sessionStorage.getItem('yl-finance:exercise:day:v1'))?.books['2026-11']")
  await click(action('reset'));await click(modal('resetDone'))
  assert.deepEqual(await draft(),book)
  await click(kind('missing'));await click(modal('targetImport'))
  await set('#paste','待用输入')
  await click(modal('exerciseFill'))
  assert.equal(await el('#paste','x.value'),'待用输入')
  await set('#paste','')
  await click(modal('exerciseFill'));assert.equal(await el('#paste','x.value'),replacement)
  await click(modal('parse'));await click(modal('preview'));await click(modal('commit'))
  await send('Page.reload');await sleep(390)
  const after=F.calculate(await draft(),month)
  assert.equal(after.coverage.missing,0);assert.equal(after.coverage.zero,1)
  assert.equal(after.total.profit,F.calculate(F.sample(month),month).total.profit)
  await closeExercise(draft)
  assert.equal(await run("localStorage.getItem('yl-finance:v1')"),ordinary)
  await click(action('help'))
  await send('Page.navigate',{url:await el('.exerciseLink a','x.href')})
  await sleep(380)
  assert.equal(await run("localStorage.getItem('yl-finance:v1')"),ordinary)
  assert.equal(await run('!!document.querySelector("[data-a=exerciseFill]")'),false)
  console.log(profile,'exercise seed matches independent CSV; target, reload, separate storage and return verified')
}
try{
  await open()
  await send('Network.enable')
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
  await send('Animation.enable')
  if(!process.argv.includes('--edges'))for(const [w,h,touch] of [[1440,960,false],[390,844,true]]){
    await viewport(w,h,touch)
    if(!process.argv.includes('--exercise')){await trace();await receipt();await feeFlow();await keyboard()}
    await exerciseTab()
  }
  await stress();await filteredRetry()
  assert.deepEqual(errors,[])
} catch(e){
  console.error('Last view:',(await txt('#dialog').catch(()=>''))?.slice(0,380))
  throw e
} finally {await stop()}
