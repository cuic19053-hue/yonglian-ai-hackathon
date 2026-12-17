import {start} from './arena.mjs'
import {strict as assert} from 'node:assert'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir,readFile} from 'node:fs/promises'
const dir=process.env.YL_NATIVE_SHOTS
if(dir)await mkdir(dir,{recursive:true})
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
  '02':async(t,click)=>{
    await t.getByText('到货交接',{exact:true}).first().click()
    await click('[data-dock=recall]')
    return {batch:100,hold:0,sent:'',back:''}
  },
  '06':async(t,click)=>{
    for(const a of ['confirmReq','go:2','quote','accept','go:3','seatTrial'])await click('[data-action="'+a+'"]')
    return {sizes:'2,2,2,2,2,2',a:'',b:''}
  },
  '07':async(t,click)=>{
    await t.getByRole('button',{name:/库存查询/}).first().click()
    await click('[data-act=stockRange]')
    return {start:60,take:36,back:0,pending:0,count:'',loss:''}
  },
  '08':async(t,click)=>{
    await click('[data-do=duo-open]')
    await click('[data-do=duo-offset]')
    return {manual:'7860,8050,8140,8350,8720',video:'',delay:0,tol:40}
  },
  '09':async(t,click)=>{
    await click('.time-row[data-act=track]')
    await click('#ticket-tick')
    await click('[data-act=pauseCheck]')
    return {elapsed:/^[1-9]\d*$/,limit:/^[1-9]\d*$/,pauses:'-'}
  },
  '13':async(t,click)=>{
    await click('[data-act=cashTrial]')
    return {sales:704400,same:0,before:0,fee:'',paid:''}
  },
  '16':async(t,click)=>{
    await click('nav [data-act=nav][data-id="0"]')
    await click('[data-act=joinDates]')
    await t.fill('#form [name=days]','35')
    await click('#form [type=submit]')
    return {periods:'?,?',needed:35}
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
  for(const [no,interact] of Object.entries(paths).sort(([a],[b])=>a.localeCompare(b))){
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
      const edits={
        '01':{signed:90},
        '03':{window:20},
        '04':{out:'YR023'},
        '05':{rate:10},
        '10':{fee:10000,weights:'1,1,1'},
        '11':{free:5,paid:3000000,deposit:1000000},
        '12':{events:'540-660/15,660-720/12',gap:15},
        '14':{queue:8},
        '15':{staff:1},
        '17':{arrivals:'24/20'},
        '18':{warranty:1,actual:52000},
        '19':{margin:24},
        '02':{sent:'32,18,10',back:'30,8,10'},
        '06':{a:5,b:7},
        '07':{count:27,loss:1},
        '08':{video:'7860,8050,8140,8350,8720'},
        '09':{pauses:'0-10,5-15'},
        '13':{before:6000,fee:300,paid:698100},
        '16':{periods:'2027-03-01/2027-05-31,2027-05-01/2027-07-31'}
      }
      const snapshot=()=>box.locator('#fields [name]').evaluateAll(els=>els.map(el=>el.value))
      const original=await snapshot()
      if(original.includes('')){
        assert(await box.locator('#save').isDisabled())
        assert(await box.locator('table').isHidden())
        assert(await box.locator('#fix').isVisible())
      }
      const result=()=>box.locator('#title').innerText()
      const initial=await result()
      if(no==='16'){
        await box.locator('[name=periods]').fill('2027-02-28/2027-05-01,?')
        assert.match(await box.locator('#reason').innerText(),/与已签租期.*重叠/)
        assert(await box.locator('#save').isDisabled())
      }
      for(const [key,v] of Object.entries(edits[no]))await box.locator('[name="'+key+'"]').fill(String(v))
      if(await box.locator('#save').isDisabled())throw Error(await box.locator('#reason').innerText())
      const expected=[
        '未签需求 10 袋','待追 12 筐，待隔离 40 筐','本品毛利 26.40 元','可补 3 / 4 岗','承诺缺口 4 斤',
        '不能整组入座','至少盘盈 4 只','唯一候选 5 / 5 条','逾期 110 分钟','逐店四舍五入少分 1 分',
        '租金待收 5832.26 元','高峰缺 3 件','结算金额相符','预计超时 15 分钟','6 轮，合计 175 分钟',
        '共同可用 31 天','准时 1 / 2 单','涉及复核 600.00 元','仅平移无解'
      ]
      assert.equal(await result(),expected[Number(no)-1])
      if(original.includes(''))assert.match(await box.locator('#source').innerText(),/已补齐/)
      assert(await box.locator('#advice').isVisible())
      const advice=await box.locator('#advice').innerText()
      console.log(no,initial,'→',await result(),advice)
      if(dir)await t.screenshot({path:join(dir,no+'.png'),animations:'disabled'})
      const pending=t.waitForEvent('download')
      await box.locator('#save').click()
      const file=JSON.parse(await readFile(await (await pending).path(),'utf8'))
      assert.equal(file.no,no)
      assert.equal(file.current.result[0],await result())
      if(original.includes(''))assert.deepEqual(file.baseline,file.current)
      await box.locator('#keep').click()
      await box.locator('#variant').click()
      await box.locator('#restore').click()
      assert.deepEqual(await snapshot(),original)
      assert.equal(await result(),initial)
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
