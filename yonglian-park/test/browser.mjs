import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile,mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parkServer} from '../server.mjs'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const output=process.env.CAPTURE_DIR||await mkdtemp(join(tmpdir(),'park27-'))
await mkdir(output,{recursive:true})
const errors=[],checks=[]
const file=new URL('../dist/index.html',import.meta.url).href
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const server=parkServer()
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port+'/'
const page=async (options={},target=url,flat=false)=>{
  const p=await b.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce',...options})
  if(target===file)await p.context().setOffline(true)
  p.setDefaultTimeout(13000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',msg=>{if(msg.type()==='error'&&!/net::ERR_(INTERNET_DISCONNECTED|ABORTED)/.test(msg.text()))errors.push(msg.text().slice(0,300))})
  if(flat)await p.addInitScript(()=>{
    const ctx=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:ctx.call(this,type,...args)}
    Object.defineProperty(window,'speechSynthesis',{value:null})
  })
  await p.goto(target)
  await p.locator('.pin').first().waitFor()
  assert.equal(await p.locator('.fallback').count(),Number(flat))
  await p.locator('.source').filter({hasText:target===file?'单机模拟':'联动模拟'}).waitFor()
  return p
}
const act=(p,action,id)=>p.locator('[data-act="'+action+'"]'+(id?'[data-id="'+id+'"]':'')).first().click()
const nav=(p,id)=>p.locator('nav [data-act='+id+']').click()
const seen=(p,selector,text)=>p.locator(selector).filter({hasText:text}).first().waitFor()
const capture=async(p,name)=>{
  await p.waitForTimeout(230)
  await p.screenshot({path:join(output,name+'.png'),style:'#toast{opacity:0!important}'})
  const info=await p.evaluate(()=>{
    const pins=Array.from(document.querySelectorAll('.pin:not([hidden])')).map(el=>el.getBoundingClientRect())
    const overlaps=pins.filter((a,i)=>pins.some((b,j)=>j!==i&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
    const panel=document.querySelector('.panel')
    const overlays=[...document.querySelectorAll('.panel,.intro,.search,.maptools .tool,.modeLabel')].map(el=>el.getBoundingClientRect())
    const obscured=pins.filter(a=>overlays.some(b=>b.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
    return {obscured:obscured.length,overlap:overlaps.length,clipped:document.body.scrollWidth>innerWidth||!!panel&&panel.scrollWidth>panel.clientWidth+1,
      scroll:panel?panel.scrollHeight-panel.clientHeight:0}
  })
  console.log(name,info);checks.push({name,...info})
}
const download=async(p,button)=>{
  const [f]=await Promise.all([p.waitForEvent('download'),button.click()])
  const path=join(output,f.suggestedFilename())
  await f.saveAs(path)
  return readFile(path)
}
const office=async(p,which)=>{
  await p.locator('.areas [data-id=play]').click()
  await act(p,'preset',which)
  await p.locator('.areas').waitFor()
}
try{
 const visitor=await page(),admin=await page()
 await capture(visitor,'overview')
 for(const [id,name] of Object.entries({craft:'workshop',play:'play',cabin:'cabin',pet:'pet',water:'water',farm:'farm'})){
  await visitor.locator('.pin[data-id='+id+']').click()
  await capture(visitor,name)
  await nav(visitor,'map')
 }
 await visitor.locator('#q').fill('摩天轮');await visitor.locator('#q').press('Enter')
 await seen(visitor,'h2','儿童游乐场')
 await act(visitor,'directions')
 await act(visitor,'budget','60');await seen(visitor,'.advice','2 站')
 await act(visitor,'budget','90');await act(visitor,'quiet');await seen(visitor,'.advice','3 站')
 await capture(visitor,'route')
 await nav(admin,'ops')
 await office(admin,'busy')
 await seen(visitor,'.omit','避开密集')
 await capture(visitor,'rerouted')
 await capture(admin,'operations')
 await act(visitor,'quiet')
 await act(visitor,'go')
 await seen(visitor,'.panel h2','儿童游乐场')
 await office(admin,'stop')
 await seen(visitor,'.changeReason','摩天轮暂停')
 await seen(visitor,'.panel h2','永联水世界')
 await capture(visitor,'changed')
 await office(admin,'open')
 await seen(visitor,'.changeReason','儿童游乐场')
 await seen(visitor,'.upcoming','儿童游乐场')
 await capture(visitor,'recovered')
 await act(visitor,'next');await seen(visitor,'.panel h2','儿童游乐场')
 await act(admin,'import')
 await admin.locator('textarea').fill('area,count,paused\nplay,89,1\nwater,-2,1')
 await seen(admin,'dialog .error','第 3 行')
 assert(await admin.locator('#confirm').isDisabled())
 await admin.locator('#csvFile').setInputFiles(fileURLToPath(new URL('../samples/亲子游-摩天轮暂停.csv',import.meta.url)))
 await seen(admin,'#preview','3 处')
 await capture(admin,'import')
 const csv=await download(admin,admin.locator('#getSample'));assert(csv.toString().includes('play,219,1'))
 await admin.locator('#confirm').click();await admin.locator('dialog').waitFor({state:'hidden'})
 await seen(visitor,'.panel h2','萌宠乐园')
 await act(admin,'history');await seen(admin,'article','样例导入')
 await capture(admin,'history')
 const records=await download(admin,admin.locator('#confirm'))
 assert(records.toString().includes('手工上报')&&records.toString().includes('样例导入'))
 await admin.locator('#cancel').click()
 await act(admin,'resetAll');await admin.locator('#confirm').click();await seen(admin,'.areas','舒适')
 await nav(visitor,'map')
 const png=await download(visitor,visitor.locator('[data-act=shot]'))
 assert(png.length>60000&&png.readUInt32BE(16)===1280&&png.readUInt32BE(20)>650)
 console.log('PNG',png.length,'CSV',records.length)
 await visitor.close();await admin.close()
 const m=await page({isMobile:true,hasTouch:true,viewport:{width:390,height:844}},file)
 await capture(m,'mobile')
 await m.locator('.pin[data-id=play]').tap()
 await seen(m,'h2','儿童游乐场')
 await act(m,'directions');await act(m,'budget','90');await capture(m,'mobile-route')
 await act(m,'go');await capture(m,'mobile-tour')
 await nav(m,'ops');await capture(m,'mobile-ops')
 await act(m,'import')
 await m.locator('textarea').fill('area,count,paused\n'+['play','pet','farm','water','craft','cabin'].map(s=>s+',0,1').join('\n'))
 await m.locator('#confirm').click();await m.locator('dialog').waitFor({state:'hidden'})
 await nav(m,'route');await seen(m,'.advice','暂停')
 await act(m,'fresh');assert.equal(await m.locator('.omit').count(),6)
 await nav(m,'ops');await act(m,'resetAll');await m.locator('#confirm').click()
 await nav(m,'route');await m.locator('[data-act=go]').waitFor()
 await m.close()
 const f=await page({},file,true)
 await capture(f,'flat')
 await f.locator('.pin[data-id=play]').click()
 await act(f,'listen');await seen(f,'#toast','不支持语音')
 await act(f,'directions');await act(f,'go');await seen(f,'h2','儿童游乐场')
 await nav(f,'ops');await office(f,'stop');await nav(f,'route');await seen(f,'.omit','暂停')
 await f.close()
 const mf=await page({isMobile:true,hasTouch:true,viewport:{width:390,height:844}},file,true)
 await capture(mf,'mobile-flat')
 await nav(mf,'ops')
 await capture(mf,'mobile-flat-ops')
 await office(mf,'stop')
 await nav(mf,'route')
 await seen(mf,'.omit','暂停')
 await mf.close()
 assert.deepEqual(errors,[])
 await writeFile(join(output,'checks.json'),JSON.stringify({checks,errors},null,2))
 assert.deepEqual(checks.filter(i=>i.clipped||i.overlap||i.obscured),[])
 console.log('PASS',output)
}finally{
 if(errors.length)console.error(errors)
 await b.close();server.closeAllConnections();server.close()
}
