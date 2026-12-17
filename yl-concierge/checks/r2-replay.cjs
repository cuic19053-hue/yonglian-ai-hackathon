// 使用设备日期。只点原演示入口，不注入团单，不预填点名记录。
const assert=require('node:assert/strict')
const {withBrowser}=require('./fixtures.cjs')
const M=require('../muster.js')
async function replay(width,{page,act,state,text,handoff,layout}){
  const press=name=>page.getByRole('button',{name,exact:true}).click()
  await act('confirmReq','go:2','quote','accept','go:3','confirmDocs','muster')
  const original=await state()
  const first=M.stops(original)[0]
  const roster=original.roster,missing=roster.findLast(r=>r.kind==='儿童')
  const ids=roster.filter(x=>x!==missing).map(x=>x.contact)
  const n=roster.length
  const count=async v=>{
    await page.fill('#rollCount',String(v))
    await press('记录人数')
  }
  for(let round=0;round<2;round++){
    await press('试填重复样例')
    assert.equal(await page.inputValue('#rollCodes'),ids.concat(ids[0]).join('\n'))
    await press('记入本站')
    assert.equal(await text('#rollNumber'),String(n-1))
    await page.locator('.roll-person').filter({hasText:missing.contact}).click()
    await count(n-1)
    await page.locator('[data-roll="next"]').click()
    await page.locator('[data-roll="pending"]').click()
    assert.match(await text('#rollGap'),/少 1 人/)
    await count(n)
    await press('确认本站人数')
    await page.keyboard.press('Escape')
    assert.match(await handoff(),/本站已复点/)
    await act('muster')
    await press('清空本站')
    await press('仅清空本站')
    assert.equal(await text('#rollNumber'),'0')
    await layout()
  }
  await page.reload()
  const restored=await state()
  assert.equal(M.status(restored,first).time,'')
  for(const key of ['versions','roster','delivery','entries'])assert.deepEqual(restored[key],original[key])
  console.log('PASS',width,'px',new Date().toLocaleDateString('zh-CN'),M.edition(original),'现场脚本连续两轮、交接单、复位后刷新，团单与材料未变')
}
withBrowser(async scenario=>{
  for(const width of [1366,390])await scenario(width,args=>replay(width,args))
}).catch(e=>{console.error(e);process.exitCode=1})
