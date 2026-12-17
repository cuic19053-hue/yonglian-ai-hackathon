import {start} from './arena.mjs'
import {secondTrial} from './arena-round2.mjs'
import {strict as assert} from 'node:assert'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir} from 'node:fs/promises'
const require=createRequire(import.meta.url)
let pw
try {pw=require('playwright')}catch{pw=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const list=globalThis.ylArena, second=process.argv.includes('--round2'), only=process.argv.slice(2).filter(v=>v!=='--round2')
assert.equal(list.map(p=>p.no).join(','),'01,02,03,04,05,06,07,08,09,10,13,17,18,19')
const dir=process.env.YL_STAGE_SHOTS
if(dir)await mkdir(dir,{recursive:true})

const app=await start()
const browser=await pw.chromium.launch({channel:'chrome',headless:true})
const results=[]
let tab,page
const ui=selector=>tab.locator(selector)
const tap=async(...labels)=>{for(const name of labels)await tab.getByRole('button',{name}).first().click()}
const fill=async(sel,v)=>{await ui(sel).fill(v);await ui(sel).press('Tab')}
const has=async pattern=>{
  await tab.waitForFunction(source=>new RegExp(source).test(document.body.innerText.replace(/\s+/g,' ')),pattern.source,{timeout:4800}).catch(()=>{throw Error('未看到 '+pattern)})
}
const trials={
  '01':async()=>{
    await tap('跨车试算','新建两车样单')
    await has(/甲车.*未签 40袋.*乙车.*未签 30袋/)
    await tap('复制行')
    await has(/可认 0袋 未解释 25袋 行号重复.*只计一次/)
    await has(/暂缓整单签收/)
    return '两车样单重复一行，重复的 25 袋没有再次抵扣。'
  },
  '02':async()=>{
    await tap('原料准入','换证预演','六批演练')
    await has(/转交 4 \/ 6 批/)
    await fill('#tripDate','2026-12-23')
    await has(/转交 1 \/ 6 批.*待核实 1.*生效前 4/)
    return '拟生效日后移，六批中转交数从 4 改为 1，缺日期的仍待核。'
  },
  '03':async()=>{
    await tap('箱价试算')
    await has(/4\.80 → 6\.00 元\/公斤/)
    await fill('#offernet','9')
    await has(/4\.80 → 4\.666667 元\/公斤/)
    await fill('#offernet','')
    await has(/暂停试算.*净重/)
    return '箱净重改为 9 公斤，成本约 4.67 元每公斤。清空后停止试算。'
  },
  '04':async()=>{
    await tap('缺席预案')
    await has(/推荐 · YR023/)
    await tap('排除 YR023')
    await has(/推荐 · YR022/)
    await has(/原班和回执保持不变/)
    return '临时排除 YR023 后改荐 YR022，主管仍需确认。'
  },
  '05':async()=>{
    await tap('生成营销初稿','确认生成','包装安全区','试用合成包装','横竖挑战')
    await has(/横屏.*平移后完整保留.*竖屏.*78\.8%/)
    await tap('框整图')
    await has(/满铺.*(?:不可兼得|保不全)/)
    return '合成包装横版可平移保全，竖版满铺存在上限。'
  },
  '06':async()=>{
    await tap('确认并编排行程','比价报价','用车替代预案','模拟次日失效')
    await has(/只看标价.*不可行.*留位已过期/)
    await has(/多 ¥80，少换 1 天/)
    return '留位过期使最低价组合不可用。两种可行方案相差 80 元、1 天换车。'
  },
  '07':async()=>{
    await tap('差异试算','10 分')
    await has(/有据待核 8 未解释 6/)
    await tap('60 分')
    await has(/有据待核 13 未解释 1.*P3 缺盘/)
    return '核对范围从 10 分钟改为 60 分钟，未解释量从 6 变为 1，缺盘仍保留。'
  },
  '08':async()=>{
    await tap('双单核对')
    await has(/多解.*留核.*转入复核 · 3/)
    await fill('#duo-b',await ui('#duo-a').inputValue())
    await has(/学员仍需确认.*转入复核 · 5/)
    return '对齐前 3 条可转、2 条留核。两单顺序一致后 5 条可转，学员仍需确认。'
  },
  '09':async()=>{
    await tap('工单分析','核对关系')
    await ui('[name=target]').selectOption('YL-010')
    await has(/标记复发前/)
    await fill('[name=discovered]','2026-12-12T10:00')
    await has(/发现时间不晚于对照单办结，不能标为复发/)
    return '补录办结前的发现时间后，不能再标为复发。'
  },
  '10':async()=>{
    await has(/缺品 30 项 零售出 30 项/)
    await tap('编辑营业日历')
    await fill('[name=periods]','糕,2026-11-30,2026-11-30')
    await tap('预览核对结果')
    await has(/缺品 30 → 1 项 · 零售出 30 项/)
    return '按供货起日重算，缺品由 30 项降至 1 项，零售出仍为 30 项。'
  },
  '13':async()=>{
    await tap('复核交接','更正清单')
    const attach=async()=>{
      const files=await page.locator('#samples a').evaluateAll(links=>links.map(a=>a.href))
      for(const [i,field] of ['#basisCSV','#changeJSON'].entries()){
        const r=await fetch(files[i])
        assert.equal(r.status,200)
        await ui(field).setInputFiles({name:decodeURIComponent(files[i].split('/').pop()),mimeType:i?'application/json':'text/csv',buffer:Buffer.from(await r.arrayBuffer())})
      }
      await tap('核验并试算')
    }
    await attach()
    await has(/已用整表净额 ¥180\.00.*目标整表净额 ¥60\.00.*本次补正 1 行/)
    await ui('#confirmChange').check()
    await tap('确认模拟接收')
    await has(/已登记本次接收/)
    await tap('再核验一份')
    await attach()
    await has(/不再抵扣.*本次净额差 ¥0\.00.*本次补正 0 行/)
    return '原交接表净额从 180 元补正为 60 元，重复接收差额为 0 元。'
  },
  '17':async()=>{
    await has(/1\/2 → 2\/2/)
    await tap('验收推迟 15 分钟')
    await has(/全单准时无解.*迟 4 分.*1\/2 → 1\/2/)
    return '验收推迟 15 分钟后，从两单都能准时变为一单迟 4 分钟。'
  },
  '18':async()=>{
    await tap('套件试算')
    await has(/合同合计 640\.00 元 散件首报 670\.00 元 散件复报 600\.00 元/)
    await fill('#kit-sets','3')
    await has(/暂不可核价.*合同合计 960\.00 元 散件首报 —/)
    return '两套可复算 640、670、600 元。改成三套后拒绝沿用原价差。'
  },
  '19':async()=>{
    await tap('双版选片')
    await ui('#selection-group').selectOption({label:'合成演练'})
    await has(/A · 截击 返工 1\/2(?: 版)? 同片交两版 B · 收拍 返工 0\/2/)
    await ui('#selection-strip').selectOption({index:1})
    await has(/B · 收拍 返工 0\/2(?: 版)? 同片交两版 B · 收拍 返工 0\/2/)
    return '合成三种可比构图中，双版优先避免一版返工。右边加留后两种选择相同。'
  }
}
try{
  for(const row of list){
    const no=row.no
    if(only.length&&!only.includes(no))continue
    const ctx=await browser.newContext({locale:'zh-CN',reducedMotion:'reduce',viewport:{width:1360,height:850},timezoneId:'Asia/Shanghai'})
    ctx.setDefaultTimeout(8500)
    const errors=[]
    ctx.on('page',p=>p.on('pageerror',err=>errors.push(err.message.slice(0,100))))
    await ctx.route(/^https?:/,route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort())
    page=await ctx.newPage()
    tab=null
    try{
      await page.goto(app.url+'/#'+(second?'r2-':'')+no)
      if(second)assert.equal(await page.locator('#headline').innerText(),row.round2.name)
      await page.locator('#launch[href]').waitFor()
      const popup=ctx.waitForEvent('page')
      await page.locator('#launch').click()
      tab=await popup
      await tab.waitForLoadState()
      const result=second?await secondTrial(no,tab,page,has):await trials[no]()
      assert.deepEqual(errors,[])
      console.log('✓',no,result)
      results.push({no,result,pass:true})
    }catch(e){
      console.error('×',no,e.message.slice(0,220))
      results.push({no,pass:false})
      process.exitCode=1
    }finally{
      if(tab&&dir)await tab.screenshot({path:join(dir,no+'-实测.png'),animations:'disabled'}).catch(()=>{})
      await ctx.close()
    }
  }
  if(dir)await (await import('node:fs/promises')).writeFile(join(dir,'复测.json'),JSON.stringify(results,null,2))
  console.log(results.filter(r=>r.pass).length,'/',results.length,'项现场挑战通过')
}finally{await browser.close();app.close()}
