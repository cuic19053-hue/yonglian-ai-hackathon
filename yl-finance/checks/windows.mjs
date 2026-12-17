import assert from 'node:assert/strict'
import {open,run,send,stop,sleep,errors} from './chrome.mjs'
import '../core.js'

const F=YLFinance,m='2026-11',dec='2026-12',key='yl-finance:v1'
const q=JSON.stringify
const db=async id=>JSON.parse(await run("localStorage.getItem('yl-finance:v1')",id))
const click=async(id,a,v)=>{
  const sel='[data-a="'+a+'"]'+(v==null?'':'[data-id="'+v+'"]')
  await run(`(()=>{
    const el=(document.querySelector('dialog[open]')||document).querySelector(${q(sel)})
    if(!el)throw Error('Missing '+${q(sel)})
    el.click()
    return navigator.locks?.request('yl-finance:v1',()=>{})
  })()`,id)
}
const fill=(id,name,v)=>run(`document.querySelector('dialog [name="${name}"]').value=${q(v)}`,id)
async function waitUntil(id,expression){
  for(let n=0;n<80;n++){
    if(await run(expression,id))return
    await sleep(40)
  }
  throw Error('Timed out: '+expression)
}
try{
  const a=await open()
  const b=F.sample()
  for(const r of F.calculate(b,m).pending)Object.assign(r.row.data,r.fix)
  b.rows.find(x=>x.id===175).ignored='合成重传'
  await run(`localStorage.setItem(${q(key)},${q(q({current:m,books:{[m]:b}}))})`,a)
  await send('Page.reload',{},a)
  await sleep(400)
  const z=await open()
  console.log('Web Locks available:',await run('!!navigator.locks',a))
  await click(a,'nav','bridge');await click(a,'review')
  await run('document.querySelector("#agree").click()',a)
  await click(a,'confirm')
  const stamp=(await db(a)).books[m].confirmed
  assert.ok(stamp)
  await waitUntil(z,'document.querySelector(".major").innerText.includes("已确认")')
  await click(z,'period');await fill(z,'period',dec);await click(z,'periodSet','')
  assert.equal((await db(a)).books[m].confirmed,stamp)
  assert.match(await run('document.querySelector(".month").innerText',a),/11月/)
  assert.match(await run('document.querySelector(".month").innerText',z),/12月/)
  // Both windows have a live form, but the edits affect independent books.
  await click(a,'nav','fees');await click(a,'fee','F001')
  await fill(a,'amount','88000.01')
  await click(z,'nav','fees');await click(z,'fee','')
  await fill(z,'name','十二月合成费用');await fill(z,'amount','3.25')
  await click(z,'saveFee','')
  await click(a,'saveFee','F001')
  const both=await db(a)
  assert.equal(both.books[m].confirmed,'')
  assert.equal(both.books[m].fees[0].amount,8800001)
  assert.equal(both.books[dec].fees[0].amount,325)
  console.log('1. Switching months preserved November confirmation. Edits in separate months both survived.')
  await click(z,'period');await click(z,'periodSet',m)
  await click(z,'nav','fees');await click(z,'fee','F001')
  await fill(z,'amount','111.11')
  await click(a,'fee','F001');await fill(a,'amount','222.22');await click(a,'saveFee','F001')
  await waitUntil(z,`document.querySelector('#error')?.innerText.includes('其他窗口已更新')`)
  await click(z,'saveFee','F001')
  assert.equal(await run(`document.querySelector('dialog [name=amount]').value`,z),'111.11')
  assert.equal((await db(a)).books[m].fees[0].amount,22222)
  await click(z,'close')
  await waitUntil(z,'document.body.innerText.includes("222.22")')
  await click(z,'fee','F001');await fill(z,'amount','333.33');await click(z,'saveFee','F001')
  assert.equal((await db(z)).books[m].fees[0].amount,33333)
  await waitUntil(a,'document.body.innerText.includes("333.33")')
  await click(z,'download')
  await click(a,'exclude','F005');await click(a,'toggleFee','F005')
  await waitUntil(z,`document.querySelector('#error')?.innerText.includes('其他窗口已更新')`)
  await click(z,'export')
  assert.equal(await run('document.querySelector("#dialog").open',z),true)
  await click(z,'close')
  await click(z,'nav','bridge')
  await waitUntil(z,`document.querySelector('.equation')?.innerText.includes('0.00')`)
  const done=await db(z)
  await send('Page.reload',{},a);await sleep(400)
  assert.deepEqual(await db(a),done)
  assert.equal(F.calculate(done.books[m],m).profitDelta,0)
  assert.equal(done.books[dec].fees[0].amount,325)
  assert.deepEqual(errors,[])
  console.log('2. A stale edit retained its input without overwriting, retry succeeded, stale export was stopped, saved books reopened.')
}finally{await stop()}
