// Private Chrome profile with serial pointer and touch input. No network or server.
import {open,stop,run,send,sleep,errors,scratch} from './chrome.mjs'
import {writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import '../core.js'
import '../sheets.js'
import '../revision.js'
const q=JSON.stringify,m='2026-11',F=YLFinance,R=YLRevision,normal='yl-finance:v1',exercise='yl-finance:exercise:review:v1'
const evidence=process.argv.includes('--evidence')
const action=(a,id)=>`[data-a="${a}"]`+(id!=null?`[data-id="${id}"]`:'')
const modal=(a,id)=>'#dialog[open] '+action(a,id)
const el=(s,fn)=>run(`(()=>{const x=document.querySelector(${q(s)});if(!x)throw Error("Missing "+${q(s)});return ${fn}})()`)
const txt=async (s='body')=>el(s,'x.innerText')
let mobile=false,profile='desktop'
async function until(test,why=test){
  for(let n=0;n<80;n++){if(await run(test))return;await sleep(32)}
  throw Error('Timed out '+why)
}
const flush=async()=>{await run("navigator.locks?.request('yl-finance:v1',()=>{})");await sleep(84)}
const key=async(key,code)=>{
  for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,...(type==='keyDown'&&key==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})})
  await flush()
}
const click=async selector=>{
  if(process.argv.includes('--trace'))console.log(selector)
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
async function viewport(w,h,touch){
  mobile=touch;profile=mobile?'mobile':'desktop'
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile})
  await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5})
}

const act=(a,id)=>click(action(a,id)),pop=(a,id)=>click(modal(a,id))
const current=()=>txt('[data-result]')
const file=(name,data)=>{if(evidence)writeFileSync(new URL('./visual/r2-'+name,import.meta.url),data)}
async function snap(name,pause=460){
  if(!evidence)return
  await sleep(pause)
  file(name+'.png',Buffer.from((await send('Page.captureScreenshot')).data,'base64'))
}
const held=()=>act('reviewMode','held'),actual=()=>act('reviewMode','now')
const db=()=>run('JSON.parse(localStorage.getItem('+q(normal)+'))?.books["2026-11"]')
const isolated=()=>run('JSON.parse(sessionStorage.getItem('+q(exercise)+'))?.books["2026-11"]')
async function reload(){
  await send('Page.reload')
  await sleep(390)
  await until('!!document.querySelector("nav")&&document.readyState==="complete"')
  await run('scrollTo(0,0)')
}
async function load(b){
  const data=q({current:m,books:{[m]:b}})
  await run('localStorage.setItem('+q(normal)+','+q(data)+')')
  await reload()
  await act('nav','revision')
}
async function fits(){
  const overflow=await run(`[...document.querySelectorAll("html,nav,.rev,.r-step,.r-member,.r-raw,.r-proof,.r-top,.r-chart,.r-stack,dialog[open],.modalbody")].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth])`)
  assert.deepEqual(overflow,[])
}
async function motion(){
  await send('Animation.setPlaybackRate',{playbackRate:0})
  try{
    await held()
    const changed=await run(`(()=>{window.tween=document.getAnimations().filter(a=>a.effect.target?.closest?.(".r-track,.r-proof"));return tween.map(a=>a.transitionProperty)})()`)
    assert.ok(changed.includes('width'),q(changed))
    for(const n of [0,145,355]){
      await run('tween.forEach(a=>{a.pause();a.currentTime='+n+'})')
      await snap('mode-'+n,50)
    }
  }finally{
    await send('Animation.setPlaybackRate',{playbackRate:1})
    await run('window.tween?.forEach(a=>a.finish());delete window.tween')
  }
}
async function exported(){
  await act('reviewExport')
  const path=resolve(scratch,'download')
  for(let i=0;i<50;i++){
    await sleep(70)
    const name=readdirSync(path).find(x=>x.endsWith('两版及模拟.xlsx'))
    if(!name)continue
    const data=readFileSync(resolve(path,name))
    const xml=await YLSheets.unzip(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
    const sheet=n=>xml.get('xl/worksheets/sheet'+n+'.xml')
    assert.match(sheet(1),/区域初报/)
    assert.match(sheet(2),/199\.99.*200\.00.*-60\.00.*80\.00.*339\.99.*419\.99.*220\.00/)
    assert.match(sheet(2),/码头店.*20\.00.*40\.00.*120\.00.*160\.00.*60\.00/)
    assert.match(sheet(3),/两店初报.csv/)
    assert.match(sheet(3),/湖畔成本更正.csv/)
    assert.match(sheet(4),/展销一次性布置费用/)
    assert.match(sheet(5),/留版/)
    file('内部复核单.xlsx',data)
    return
  }
  throw Error('未找到内部复核单')
}
async function demo(href){
  await send('Page.navigate',{url:href})
  await sleep(460)
  await until('!!document.querySelector("[data-result]")')
  await run('scrollTo(0,0)')
  await fits()
  assert.equal(await current(),'+220.00')
  assert.match(await txt('.r-proof'),/湖畔成本更正/)
  await snap(profile)
  if(mobile){
    assert.equal(await run('Array.from(document.querySelectorAll(".r-member[aria-pressed=true] .r-item-name")).filter(e=>e.offsetHeight).length'),5)
    await run('document.querySelector(".r-shops").scrollIntoView({block:"end"})')
    await snap('mobile-stores')
    await run('scrollTo(0,0)')
  }
  await act('reviewStep','enter')
  assert.match(await txt('.r-proof'),/整日未交/)
  if(mobile)await snap('mobile-source')
  await act('reviewStep','edit')
  await act('row','5')
  await set('#dialog [name=cost]','-1')
  await pop('saveRow')
  assert.match(await txt('#error'),/单位成本/)
  await set('#dialog [name=cost]','10')
  await pop('saveRow')
  assert.equal(await current(),'+280.00')
  await reload()
  assert.equal(await current(),'+280.00')
  await act('reset');await pop('resetDone')
  assert.equal(await current(),'+220.00')
  await run('document.getElementById("toast").getAnimations().forEach(a=>a.finish())')
  await act('reviewPeer','码头店')
  assert.equal(await current(),'+60.00')
  assert.match(await txt('.r-proof'),/仓配服务费/)
  assert.match(await txt('.r-proof'),/60\.00.*30000 \/ 60000/s)
  assert.match(await txt('.r-proof'),/40\.00.*30000 \/ 90000/s)
  assert.equal(await el('#reviewStore','x.value'),'码头店')
  await run('scrollTo(0,0);document.activeElement.blur()')
  await sleep(3500)
  await snap(profile+'-peer')
  const saved=await isolated()
  const bar=()=>el(action('reviewStep','share')+' .r-track i','x.getBoundingClientRect().width')
  const width=await bar()
  if(!mobile)await motion()
  else await held()
  assert.equal(await current(),'+20.00')
  assert.deepEqual(await isolated(),saved)
  await sleep(370)
  assert.equal(await bar(),width,'口径开关不应改变重摊的图形比例')
  assert.equal(await run('!!document.querySelector(".r-proof [data-a=exclude]")'),false)
  await fits()
  if(!mobile)await exported()
  await actual()
  await act('reviewStep','exclude')
  await act('exclude','F002')
  await pop('toggleFee','F002')
  assert.equal(await current(),'+20.00')
  assert.equal(F.calculate(await isolated(),m).originalBookProfit,33999)
  await act('exclude','F002')
  await pop('toggleFee','F002')
  assert.match(await txt('#error'),/剔除理由/)
  await set('#dialog [name=reason]','演练复核依据')
  await pop('toggleFee','F002')
  assert.equal(await current(),'+60.00')
  await act('reset');await pop('resetDone')
  assert.equal(await current(),'+220.00')
  assert.equal(await db(),undefined)
  console.log(profile,'two stores • source retry • reset • fee change • original book • profile isolation passed')
}

async function regular(){
  const seed=R.exercise().book.reference.book
  const b={...F.blank(),...seed,next:4}
  b.rows.forEach(x=>x.raw={...x.data})
  await load(b)
  await act('pinReview')
  await pop('saveReview')
  assert.match(await txt('#error'),/留版名称/)
  await set('[name=reviewLabel]','独立初报')
  await run('window.orig=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error("full")}')
  await pop('saveReview')
  assert.match(await txt('#error'),/旧存档未变/)
  await run('Storage.prototype.setItem=window.orig')
  assert.ok(!(await db()).reference)
  await pop('saveReview')
  assert.equal(await current(),'0.00')
  await act('pinReview');await set('[name=reviewLabel]','错误覆盖')
  await pop('saveReview')
  assert.match(await txt('#error'),/先勾选/)
  await pop('close')
  const body=F.keys.map(k=>F.fields[k][0]).join(',')+'\n2026-11-09,湖畔店,茉莉茶,20,10,10,20,30,300,10'
  async function paste(){
    await act('import');await set('#paste',body);await pop('parse');await pop('preview');await pop('commit')
    await act('nav','revision')
  }
  await paste()
  assert.equal(await current(),'+200.00')
  await paste()
  assert.equal(await current(),'0.00')
  assert.match(await txt('.r-warn'),/待核/)
  await reload();await act('nav','revision')
  assert.equal((await db()).reference.label,'独立初报')
  await act('pinReview');await set('[name=reviewLabel]','重复待核版')
  await click('#replaceReview');await pop('saveReview')
  assert.equal((await db()).reference.label,'重复待核版')
  await act('nav','rows')
  await act('row','4');await pop('keep','4');await pop('keepConfirm','4')
  await act('nav','revision')
  assert.equal(await current(),'+200.00')
  assert.match(await txt('.r-proof'),/重复/)
  await snap('retry')
  console.log('ordinary saved baseline • storage retry • overwrite guard • duplicate import • choose surviving row passed')
}
async function stress(){
  const b=R.exercise().book
  b.calendar.shops[0].skus='茉莉茶,糕'
  b.fees[0].basis='custom'
  await load(b)
  assert.match(await txt('.r-context'),/未完成分摊/)
  await act('reviewScope')
  assert.match(await txt('#dialog'),/糕/)
  await pop('close')
  await snap('risk')
  const other=R.exercise().book
  other.fees=[{id:'F003',name:'新增费用',amount:107,basis:'equal',reason:'演练'}]
  await load(other)
  await act('reviewStep','share')
  assert.match(await txt('.r-proof'),/仓配服务费/)
  assert.doesNotMatch(await txt('.r-proof'),/新增费用/)
  await act('reviewStep','policy')
  assert.match(await txt('.r-proof'),/新增费用/)
  await act('reviewStep','exclude')
  assert.match(await txt('.r-proof'),/新增费用/)
  assert.doesNotMatch(await txt('.r-proof'),/仓配服务费/)
  delete b.calendar
  b.rows[0].file='<img src=x>'+'长文件名'.repeat(40)
  b.rows[0].data.shop='超长门店'.repeat(28)
  await load(b)
  assert.match(await txt('.r-context'),/日历待核/)
  await act('reviewStep','enter')
  for(const w of [320,375,390,768,1024,1440]){
    await viewport(w,844,w<=390);await sleep(100);await fits()
  }
  assert.equal(await run('!!document.querySelector(".rev img")'),false)
  await viewport(390,844,true)
  await load(F.blank())
  await fits()
  await act('pinReview')
  assert.match(await txt('#toast'),/请先导入/)
  console.log('added and removed fees • scope • zero weights • absent calendar • long values • empty month • responsive widths passed')
}
try{
  await open()
  console.log((await send('Browser.getVersion')).product)
  await send('Network.enable')
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1})
  await act('nav','revision')
  const href=await el('.r-demo','x.href')
  assert.ok(href.endsWith('index.html?exercise=review'))
  if(!process.argv.includes('--ordinary')){
  await demo(href)
  await viewport(390,844,true)
  await demo(href)
  await viewport(1440,1000,false)
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  await el(action('reviewMode','held'),'x.focus()');await key('Enter',13)
  assert.equal(await current(),'+140.00')
  for(let i=0;i<6;i++)await run('document.querySelector(\'[data-a="reviewMode"][data-id="'+(i%2?'now':'held')+'"]\').click()')
  assert.equal(await current(),'+220.00')
  assert.equal(await run('document.querySelector(".r-board").getAnimations({subtree:true}).length'),0)
  console.log('keyboard • rapid changes • reduced motion passed')
  await send('Page.navigate',{url:new URL('../index.html',import.meta.url).href})
  await sleep(400)
  }
  await regular()
  await stress()
  assert.equal(errors.length,0)
} catch(error){
  console.error(error)
  if(!error.message.includes('超时'))console.error((await txt()).slice(-640))
  process.exitCode=1
}finally{await stop()}
