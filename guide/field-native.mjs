import {start} from './arena.mjs'
import {strict as assert} from 'node:assert'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
const require=createRequire(import.meta.url)
let pw
try{pw=require('playwright')}catch{pw=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const browser=await pw.chromium.launch({channel:'chrome',headless:true})
const app=await start(),errors=[]
const paths={
  '01':async(t,click)=>{
    await t.getByRole('button',{name:'跨车试算'}).first().click()
    await t.getByRole('button',{name:'新建两车样单'}).click()
    await t.getByText(/甲车.*未签 40袋/).first().waitFor()
    await t.keyboard.press('Escape')
    await click('[data-do="link:stageTrial"]')
    return {qty:100,picked:100,sent:100,signed:30}
  },
  '04':async(t,click)=>{
    await click('[data-action=plan]')
    await click('[data-action=peakTrial]')
    return {slots:/YR\d+/,out:'-'}
  },
  '17':async(t,click)=>{
    await click('#team-trial')
    return {stock:65,arrivals:'9/20',jobs:'65/9/29,20/4/6',staff:2}
  },
  '03':async(t,click)=>{
    await click('[data-act=review-project][data-id=B1]')
    if(await t.locator('#ack').count())await t.check('#ack')
    await click('#modal [type=submit]')
    await t.getByRole('button',{name:'箱价试算'}).first().click()
    await t.fill('#offernet','7.15')
    await t.check('#packWhole')
    await click('[data-act=drop-pack][data-id=B1]')
    await t.fill('#drop-loads','20')
    await click('#drop-pool')
    return {net:7150,count:20,sales:510840,cost:4200}
  },
  '05':async(t,click)=>{
    await t.getByRole('button',{name:'试算分货'}).first().click()
    await t.selectOption('#poolMethod',{label:'优先保门店海报'})
    await click('#poolShrink')
    return {rate:0,store:20,group:8,online:8}
  },
  '10':async(t,click)=>{
    await click('nav [data-id=fees]')
    await click('[data-a=parts]')
    await click('[data-a=compareParts]')
    return {fee:/^[1-9]\d*$/,weights:/^\d+,\d+/}
  },
  '11':async(t,click)=>{
    await click('nav [data-act=nav][data-id="1"]')
    const rent=await t.locator('#archive-list tr').nth(1).locator('td').nth(3).textContent()
    await click('[data-act=firstMonth]')
    return {start:/^20\d\d-\d\d-\d\d$/,monthly:Math.round(Number(rent.replaceAll(',',''))*100),paid:0}
  },
  '12':async(t,click)=>{
    await click('[data-action=go][data-page=items]')
    const row=t.locator('[data-action=turnover]').first().locator('xpath=ancestor::tr')
    const cells=(await row.locator('td').allTextContents()).map(v=>Number.parseInt(v,10))
    await click('[data-action=turnover]')
    return {stock:+cells[2]+ +cells[3]+ +cells[4],out:+cells[3],repair:+cells[4]}
  },
  '14':async(t,click)=>{
    await click('[data-act=route]')
    await click('[data-act=budget][data-id="60"]')
    await click('[data-act=returnCheck]')
    return {budget:60,back:/^[1-9]\d*$/,queue:0}
  },
  '15':async(t,click)=>{
    const people=await t.locator('input[name=count]').inputValue()
    await click('[data-page=library]')
    await click('[data-act^=capacity-]')
    return {people,cap:/^[1-9]\d*$/,duration:/^[1-9]\d*$/}
  },
  '18':async(t,click)=>{
    await click('#open-settlement')
    await t.uncheck('#settle-same')
    assert(await t.locator('#settle-warranty').isDisabled())
    await t.check('#settle-same')
    await click('#settle-warranty')
    return {qty:3,allowed:2,warranty:0,actual:48000,contract:48000}
  },
  '19':async(t,click)=>{
    await click('#open-channel')
    await t.uncheck('#channel-pad')
    await t.selectOption('#channel-target',{index:1})
    await click('#channel-margin')
    const h=await t.locator('yl-trial [name=h]').inputValue()
    return {bottom:h,margin:16}
  }
}
let count=0
try{
  for(const [no,interact] of Object.entries(paths)){
    if(process.argv.length>2&&!process.argv.slice(2).includes(no))continue
    const t=await browser.newPage({locale:'zh-CN',viewport:{width:1366,height:850},reducedMotion:'reduce'})
    t.setDefaultTimeout(6500)
    t.on('pageerror',e=>errors.push(no+' '+e.message))
    await t.route(/^https?:/,r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
    try{
      await t.goto(app.url+'/demo/'+no)
      const want=await interact(t,s=>t.locator(s).first().click())
      const box=t.locator('yl-trial')
      await box.locator('dialog[open]').waitFor()
      assert.match(await box.locator('#source').innerText(),/业务页快照/)
      assert(await box.locator('#basis').isVisible())
      for(const [key,val] of Object.entries(want)){
        const value=await box.locator('[name="'+key+'"]').inputValue()
        if(val instanceof RegExp)assert.match(value,val,key)
        else assert.equal(value,String(val),key)
      }
      const field=box.locator('#fields [name]').first()
      await field.fill('')
      assert(await box.locator('#save').isDisabled())
      await box.locator('#close').click()
      if(no==='03')assert.equal(await t.inputValue('#drop-loads'),'20')
      if(no==='18')assert.equal(await t.inputValue('#settle-allowed'),'2')
      console.log('✓ '+no+' 业务页带入')
      count++
    }catch(e){errors.push(no+' '+e.stack.slice(0,360))}
    finally{await t.close()}
  }
}finally{await browser.close();app.close()}
console.log('带入业务页条件 '+count+' 项')
if(errors.length){console.error(errors);process.exitCode=1}
