import assert from 'node:assert/strict'
import {open,stop,run,send,shot,size,sleep,errors,scratch} from './chrome.mjs'
import {resolve} from 'node:path'
import {writeFileSync,readdirSync} from 'node:fs'
import '../core.js'
import '../sheets.js'
const data=async()=>JSON.parse(await run("localStorage.getItem('yl-finance:v1')"))
const book=async()=>{const d=await data();return d.books[d.current]}
const check=async()=>{const d=await data();return YLFinance.calculate(d.books[d.current],d.current)}
const act=async(a,id,scope='')=>{
  const selector=scope+'[data-a="'+a+'"]'+(id===undefined?'':'[data-id="'+id+'"]')
  await run(`(()=>{let el=(document.querySelector("dialog[open]")||document).querySelector('${selector}'); if(!el)throw Error("Missing "+'${selector}');el.click();return navigator.locks?.request('yl-finance:v1',()=>{})})()`)
}
const fill=(key,x)=>run(`document.querySelector('dialog [name="${key}"]').value=${JSON.stringify(x)}`)
const txt=()=>run('document.body.innerText')
const modal=()=>run('document.querySelector("dialog").innerText')
const reload=async()=>{await send('Page.reload');await sleep(400)}
const source=async paths=>{
  const doc=await send('DOM.getDocument')
  const {nodeId}=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#files'})
  await send('DOM.setFileInputFiles',{nodeId,files:paths.map(n=>resolve(scratch,n))})
}
try{
  await open()
  await act('reset'); await act('resetDone')
  assert.equal((await check()).pending.length,4)
  await act('basis','book');assert.match(await txt(),/238,109.92/)
  await act('basis','report')
  await run(`document.querySelector('.node').dispatchEvent(new MouseEvent("click",{bubbles:true}))`)
  assert.match(await modal(),/永联中心店/)
  await act('storeRows','永联中心店');await act('row',1);assert.match(await modal(),/第 2 行/)
  await act('close')
  await act('download');await act('review');assert.match(await modal(),/还有 4 行/)
  await act('issues')
  await shot('rows')
  await act('impact');assert.match(await modal(),/5,703.90/);await shot('impact');await act('close')
  for(const id of [36,105]){
    await act('row',id)
    if(id===36){
      assert.match(await modal(),/本行未计入/)
      await act('rowShop',36)
      assert.match(await modal(),/永联中心店 · 利润追溯/)
      assert.match(await modal(),/29 \/ 30/)
      await act('row',36)
      await shot('fix')
    }
    await act('suggest',id)
    if(id===36){
      await act('rowShop',36)
      assert.match(await modal(),/尚未保存的输入/)
    }
    await act('saveRow',id)
    assert.equal(await run('document.querySelector("dialog").open'),false)
  }
  await act('row',174);await act('keep',174);await act('keepConfirm',174)
  let c=await check()
  assert(c.canConfirm);assert.equal(c.ok.length,240);assert.equal(c.ignored,1)
  await act('filter','ok');await act('next');await act('next')
  await act('row',36)
  assert.match(await modal(),/净销售额 8,375.00 元，成本 5,775.40 元，毛利 2,599.60 元/)
  await act('rowShop',36);assert.match(await modal(),/30 \/ 30/)
  await act('row',36);await act('close')
  const orig=c.total
  console.log('1. Correcting sales, stock and duplicate passed',orig)
  await act('filter','ignored');await act('row',175);await act('restore',175)
  assert.equal((await check()).pending.length,2)
  await act('filter','pending');await act('row',175);await act('ignore',175)
  assert.match(await modal(),/请先填写忽略原因/)
  await fill('reason','确认重复');await act('ignore',175)
  await act('nav','fees');await shot('fees')
  await act('parts','F002');assert.match(await modal(),/分摊明细/)
  await act('fee','F002');await fill('basis','custom');await act('saveFee','F002')
  await act('weights');await fill('custom0','6');await act('saveWeights')
  assert.equal((await check()).stores[0].custom,6)
  await act('exclude','F005');await act('toggleFee','F005')
  assert.equal((await check()).total.profit,orig.bookProfit)
  await act('exclude','F005');await act('toggleFee','F005');assert.match(await modal(),/请填写剔除理由/)
  await fill('reason','仅限本次试算');await act('toggleFee','F005')
  assert.deepEqual((await check()).total,orig)
  await act('fee');await fill('name','水电费');await fill('amount','123.456');await act('saveFee');assert.match(await modal(),/最多两位/)
  await fill('amount','123.45');await act('saveFee')
  assert.equal((await check()).total.profit,orig.profit-12345)
  await act('fee','F006');await act('deleteFee','F006');await act('remove','F006')
  await act('nav','bridge');await shot('bridge')
  await act('review');await act('confirm');assert.match(await modal(),/请先核对/)
  await run('document.querySelector("#agree").click()');await act('confirm')
  assert.ok((await book()).confirmed)
  await reload()
  assert.match(await txt(),/已确认/);assert.deepEqual((await check()).total,orig)
  await act('download');await act('export');await sleep(600)
  assert.ok(readdirSync(resolve(scratch,'download')).some(x=>x.endsWith('.xlsx')))
  console.log('2. Fee editing, exact reconciliation, human approval, reload and XLSX download passed')
  await act('nav','fees');await act('exclude','F005');await act('toggleFee','F005')
  assert.equal((await book()).confirmed,'')
  await act('period');await fill('period','2026-12');await act('periodSet','')
  assert.equal((await book()).rows.length,0)
  await act('import');await act('example');await act('parse');await shot('mapping')
  await act('preview');await act('commit')
  assert.equal((await check()).stores.length,2)
  const heads=['营业日期','店名','货号','期初','入库数','销售数','期末','销售单价','收银','单位成本']
  const alpha=['2026/12/1','湖畔店','YL-301','100','30','12','118','36','432','22.20']
  const beta=['2026-12-01','星湖店','YL-201','10','30','16','24','20','320','16']
  writeFileSync(resolve(scratch,'a.csv'),'\uFEFF'+[heads,alpha].map(x=>x.join(',')).join('\n'))
  writeFileSync(resolve(scratch,'b.xlsx'),Buffer.from(await YLSheets.xlsx({日报:[[...heads.slice(0,8),'实收金额','单位成本'],beta]}).arrayBuffer()))
  await act('import');await source(['a.csv','b.xlsx']);await act('parse');await sleep(400)
  assert.match(await modal(),/映射字段/)
  await act('preview');assert.match(await modal(),/补齐字段/)
  await run(`(()=>{const s=document.querySelector('[data-file="0"][data-key="sales"]');s.value=8;s.dispatchEvent(new Event('change',{bubbles:true}))})()`)
  await fill('mode','daily');await act('preview')
  assert.match(await modal(),/移除 1 行/);await act('commit')
  c=await check();assert.equal(c.stores.length,3);assert.equal(c.pending.length,0)
  assert.equal(c.total.sales,43200+57440+32000)
  await act('import');await source(['b.xlsx']);await act('parse');await sleep(250)
  await act('preview');await act('commit');assert.equal((await check()).pending.length,2)
  await act('import');await act('example');await act('parse');await fill('mode','month');await act('preview');await act('commit')
  assert.equal((await check()).stores.length,2)
  console.log('3. Empty month, paste, CSV, XLSX, manual mapping, merge, replace and duplicate quarantine passed')
  await act('reset');await act('resetDone')
  const files=readdirSync(resolve(scratch,'../examples')).filter(f=>f.endsWith('.csv')).sort()
  await act('import');await source(files.map(f=>'../examples/'+f));await act('parse');await sleep(300)
  await run(`(()=>{const s=document.querySelector('[data-file="1"][data-key="sales"]');s.value=9;s.dispatchEvent(new Event('change',{bubbles:true}))})()`)
  await fill('mode','daily');await act('preview');assert.match(await modal(),/移除 7 行/)
  await act('commit');assert.deepEqual((await check()).total,orig)
  await act('reset');await act('resetDone')
  for(const w of [320,375,390,600,768,1024,1280,1920]){
    await size(w,850)
    for(const page of ['rows','coverage','fees','bridge','home']){
      await act('nav',page)
      const [width,sw,client]=await run('[innerWidth,document.documentElement.scrollWidth,document.documentElement.clientWidth]')
      assert.equal(width,w)
      assert.equal(sw,client,'horizontal overflow at '+w+' '+page)
      if(w===390)await shot('phone-'+page)
    }
  }
  assert.equal(errors.length,0)
  console.log('4. Responsive widths 320–1920 passed, no console errors.')
} catch(e){
  console.error(e);console.error((await txt()).slice(-900));await shot('error');process.exitCode=1
}finally{await stop()}
