import {start} from './arena.mjs'
import {strict as assert} from 'node:assert'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir} from 'node:fs/promises'
const require=createRequire(import.meta.url)
let pw
try {pw=require('playwright')}catch{pw=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const list=globalThis.ylArena, only=process.argv.slice(2)
assert.equal(list.map(p=>p.no).join(','),'01,02,03,04,05,06,07,08,09,10,13,17,18,19')
const dir=process.env.YL_STAGE_SHOTS
if(dir)await mkdir(dir,{recursive:true})
const failures=[],app=await start()
const browser=await pw.chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({reducedMotion:'reduce',locale:'zh-CN',viewport:{width:1366,height:850}})
const page=await ctx.newPage()
ctx.setDefaultTimeout(6500)
function checkErrors(p,no){
 p.on('pageerror',e=>failures.push(no+' script '+e.message.slice(0,120)))
 p.on('response',r=>{if(r.status()>=400)failures.push(no+' '+r.status()+' '+r.url().slice(0,140))})
 p.on('requestfailed',r=>{if((r.failure()?.errorText||'')!=='net::ERR_ABORTED')failures.push(no+' failed '+r.url().slice(0,130))})
}
checkErrors(page,'入口')
await ctx.route(/^https?:/,r=>{
  if(new URL(r.request().url()).hostname!=='127.0.0.1')return r.abort()
  return r.continue()
})
try{
  for(const path of ['/demo/00','/demo/20','/demo/14/src/app.js','/demo/16/vendor/other.js','/proof/16','/.local/五维Ultra/任务.json','/demo/02/..%2fREADME.md','/demo/05/test/core.test.mjs','/guide/arena.mjs']){
    assert.equal((await fetch(app.url+path)).status,404,path)
  }
  await page.goto(app.url+'/#03')
  assert.equal(await page.locator('nav button').count(),14)
  assert.equal(await page.locator('#mobile').inputValue(),'03')
  await page.locator('#clock').click()
  await page.waitForFunction(()=>document.querySelector('#clock').textContent.includes('01:29'))
  await page.locator('#reset').click()
  await page.locator('[data-kind=ext]').click()
  assert.equal(await page.locator('nav button').count(),3)
  await page.locator('input').fill('拍框')
  assert.equal(await page.locator('nav button').count(),1)
  await page.locator('input').fill('___')
  await page.locator('#clear').click()
  assert.equal(await page.locator('nav button').count(),14)
  await page.locator('#next').click()
  await page.locator('nav button[value="03"]').click()
  for(const round of [1,2]){
    await page.locator('[data-round="'+round+'"]').click()
    for (const width of [1366,900,768,390,320]){
      await page.setViewportSize({width,height:850})
      await page.selectOption('#mobile','03',{force:true})
      if(dir)await page.screenshot({path:join(dir,'第'+round+'轮目录-'+width+'.png'),fullPage:true,animations:'disabled'})
      for(const p of list){
        await page.selectOption('#mobile',p.no,{force:true})
        assert.equal(await page.locator('#headline').innerText(),round===2?p.round2.name:p.name)
        assert.equal(await page.locator('#notes').getAttribute('href'),(round===2?'/proof2/':'/proof/')+p.no)
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.no+' '+width)
      }
    }
  }
  console.log('目录、过滤、排练计时、五种宽度和访问范围通过')
  await page.setViewportSize({width:1366,height:850})
  for(const p of list){
    if(only.length&&!only.includes(p.no))continue
    let tab
    try{
      await page.locator('nav button[value="'+p.no+'"]').click()
      assert.equal(await page.locator('#launch').getAttribute('aria-disabled'),'false','入口未就绪')
      const pop=ctx.waitForEvent('page')
      await page.locator('#launch').click()
      tab=await pop
      checkErrors(tab,p.no)
      await tab.waitForLoadState('load')
      await tab.waitForFunction(()=>document.body.innerText.trim().length>30)
      await tab.waitForTimeout(550)
      for(const width of [1366,390]){
        await tab.setViewportSize({width,height:850})
        await tab.evaluate(()=>document.fonts.ready)
        await tab.waitForTimeout(160)
        const total=await tab.evaluate(()=>document.documentElement.scrollWidth)
        if(total>width+3)failures.push([p.no,width,total].join(' 宽 '))
        if(dir)await tab.screenshot({path:join(dir,p.no+'-'+width+'.png'),animations:'disabled'})
      }
      for(const path of ['/proof/','/proof2/']){
        const r=await fetch(app.url+path+p.no)
        assert.equal(r.status,200)
        assert((await r.text()).length>100)
      }
      console.log(p.no,await tab.title())
    }catch(e){failures.push(p.no+' '+e.message.slice(0,130))}
    finally{if(tab)await tab.close()}
  }
}finally{await browser.close();app.close()}
if(failures.length){console.error(failures);process.exitCode=1}else console.log('浏览器入口检查通过')
