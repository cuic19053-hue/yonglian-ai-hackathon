import {start} from './arena.mjs'
import {rules,toolkit} from './field-models.mjs'
import {strict as assert} from 'node:assert'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir,readFile} from 'node:fs/promises'
const require=createRequire(import.meta.url)
let pw
try{pw=require('playwright')}catch{pw=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const only=process.argv.slice(2).filter(s=>s!=='--offline'),dir=process.env.YL_STAGE_SHOTS
if(dir)await mkdir(dir,{recursive:true})
const browser=await pw.chromium.launch({channel:'chrome',headless:true})
const app=await start(),errors=[],kit=toolkit()
const ctx=await browser.newContext({locale:'zh-CN',reducedMotion:'reduce',viewport:{width:1366,height:850}})
ctx.setDefaultTimeout(6000)
await ctx.route(/^https?:/,r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
ctx.on('page',p=>{
  p.on('pageerror',e=>errors.push(p.url()+' '+e.message.slice(0,180)))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,160))})
})
const page=await ctx.newPage()
const shot=async(tab,name)=>{if(dir)await tab.screenshot({path:join(dir,name+'.png'),animations:'disabled'})}
let passed=0
try{
  if(process.argv.includes('--offline')){
    const copy=await ctx.newPage()
    await copy.route(/^https?:/,r=>{errors.push('离线版尝试请求外部资源');return r.abort()})
    await copy.goto(new URL('../outputs/yl-third/19项离线试算.html',import.meta.url).href)
    assert.equal(await copy.locator('nav button').count(),rules.length)
    assert(await copy.locator('#rounds').isHidden())
    for(const r of rules){
      await copy.locator('nav button[value="'+r.no+'"]').click()
      await copy.locator('#launch').click()
      const box=copy.locator('yl-trial')
      assert.equal(await box.locator('#heading').textContent(),r.name)
      await box.locator('#variant').click()
      assert(await box.locator('td.diff').count()>0)
      await box.locator('#close').click()
      await box.waitFor({state:'detached'})
    }
    await copy.close()
    console.log('离线单文件 19 项通过')
  }
  await page.goto(app.url)
  assert.equal(await page.locator('nav button').count(),19)
  for(const [key,count] of [['ext',4],['main',15],['all',19]]){
    await page.click('[data-kind="'+key+'"]')
    assert.equal(await page.locator('nav button').count(),count)
  }
  for(const width of [320,390,768,900,1366]){
    await page.setViewportSize({width,height:850})
    for(const {no,name} of rules){
      await page.selectOption('#mobile',no,{force:true})
      assert.equal(await page.locator('#headline').innerText(),name)
      assert.equal(await page.locator('#notes').isVisible(),false)
      assert.equal(await page.locator('#repository').getAttribute('href'),'https://github.com/cuic19053-hue/'+globalThis.ylField.find(r=>r.no===no).folder)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),no+' 目录 '+width)
      if(no==='03')await shot(page,'目录-'+width)
    }
  }
  for(const rule of rules){
    const {no}=rule
    if(only.length&&!only.includes(no))continue
    let tab
    try{
      await page.goto(app.url+'/#r3-'+no)
      await page.locator('[aria-current=true][value="'+no+'"]').waitFor()
      const pop=ctx.waitForEvent('page')
      await page.locator('#launch').click()
      tab=await pop
      const sheet=tab.locator('yl-trial')
      const el=selector=>sheet.locator(selector)
      await el('dialog[open]').waitFor()
      const initial=Object.fromEntries(rule.fields.map(([key,,val])=>[key,val]))
      const expect=async input=>{
        let advice
        const [title,rows]=rule.run(kit.read(rule,input),kit,s=>{advice=s})
        assert.equal(await el('#advice').textContent(),advice)
        assert.equal(await el('#title').textContent(),title)
        const values=await el('tbody td:last-child').allTextContents()
        assert.equal(values[0],title)
        assert.deepEqual(values.slice(1,rows.length+1),rows.map(r=>String(r[1])))
      }
      await expect(initial)
      await el('#variant').click()
      const changed={...initial,...rule.change}
      await expect(changed)
      assert(await el('td.diff').count()>0)
      await shot(tab,no+'-桌面')
      const wait=tab.waitForEvent('download')
      await el('#save').click()
      const saved=JSON.parse(await readFile(await (await wait).path(),'utf8'))
      assert.deepEqual(saved.current.input,changed)
      const upload=data=>el('#file').setInputFiles({name:'trial.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
      await el('#reset').click()
      await expect(initial)
      await upload({...saved,no:'00'})
      await el('#note').filter({hasText:'编号不符'}).waitFor()
      await expect(initial)
      await upload({...saved,current:{...saved.current,result:['wrong']}})
      await el('#note').filter({hasText:'复算结果不符'}).waitFor()
      await expect(initial)
      await upload(saved)
      await el('#note').filter({hasText:'已按本机规则复算'}).waitFor()
      await expect(changed)
      await el('#keep').click()
      assert.equal(await el('td.diff').count(),0)
      const input=el('#fields [name]').first()
      await input.fill('')
      assert(await el('#save').isDisabled())
      assert(await el('table').isHidden())
      assert.equal(await el('#title').textContent(),'暂停试算')
      assert.equal(await input.getAttribute('aria-invalid'),'true')
      assert(await el('#advice').isHidden())
      await el('#fix').click()
      assert(await input.evaluate(x=>x.getRootNode().activeElement===x))
      await input.fill(String(changed[rule.fields[0][0]]))
      await expect(changed)
      await el('#reset').click()
      await el('#close').click()
      await tab.keyboard.press('Alt+t')
      await el('dialog[open]').waitFor()
      await el('#close').click()
      if(no==='17')await tab.click('#team-trial')
      else if(no==='14'){
        await tab.locator('[data-act=route]').first().click()
        await tab.click('[data-act=returnCheck]')
        assert.match(await el('#source').innerText(),/业务页快照/)
      }else{
        const h=tab.locator('yl-handoff')
        if(no==='07')await tab.locator('.handoff-link:visible').first().click()
        else await h.locator('#open').click()
        await h.locator('#trial').click()
      }
      await el('dialog[open]').waitFor()
      await el('#reset').click()
      for(const width of [390,320]){
        await tab.setViewportSize({width,height:800})
        await el('dialog').evaluate(d=>d.scrollTop=0)
        assert(await el('dialog').evaluate(d=>d.clientWidth>=280&&d.scrollWidth<=d.clientWidth+1),no+' 试算宽度 '+width)
        if(width===390)await shot(tab,no+'-手机')
        await el('#jump').click()
        assert(await el('#outcome').evaluate(x=>x.getRootNode().activeElement===x))
        await el('#variant').click()
        await expect(changed)
        await el('#reset').click()
      }
      await el('#close').click()
      console.log('✓ '+no+' '+rule.name)
      passed++
    }catch(e){
      errors.push(no+' '+e.stack.slice(0,420))
      if(tab)await shot(tab,no+'-error').catch(()=>{})
    }finally{await tab?.close()}
  }
}finally{await browser.close();app.close()}
console.log('全项试算 '+passed+' / '+(only.length||19))
if(errors.length){console.error(errors);process.exitCode=1}
