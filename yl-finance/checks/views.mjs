// Optional capture. Never overwrite the baseline with the new UI.
import {open,stop,run,send,sleep,errors} from './chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {coverageScene,month} from './scene.mjs'
import assert from 'node:assert/strict'
const dest=new URL('./visual/',import.meta.url)
mkdirSync(dest,{recursive:true})
const legacy=process.argv.includes('--baseline')
const q=JSON.stringify
const act=async (a,id)=>run(`(document.querySelector('dialog[open]')||document).querySelector('${'[data-a="'+a+'"]'+(id===undefined?'':'[data-id="'+id+'"]')}').click()`)
const dump=async (name,delay=480)=>{
  await sleep(delay)
  const {data}=await send('Page.captureScreenshot',{format:'png'})
  writeFileSync(new URL((legacy?'before-':'after-')+name+'.png',dest),Buffer.from(data,'base64'),{flag:legacy?'wx':'w'})
}
try {
  const {book,calc}=coverageScene()
  console.log('Controlled variation:',calc.coverage.summary,calc.coverage.zero,calc.ok.length,calc.pending.length,calc.ignored,calc.originalBookProfit,calc.total.profit)
  await open()
  await send('Network.enable')
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
  assert.equal(legacy,await run("!document.querySelector('[data-ledger]')"),'Incorrect capture version')
  for(const [label,width,height,mobile] of [['desktop',1440,960,false],['mobile',390,844,true]]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile})
    await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5})
    await run("localStorage.removeItem('yl-finance:v1')")
    await send('Page.reload')
    await dump(label+'-start',720)
    await run(`localStorage.setItem('yl-finance:v1',${q(q({current:month,books:{[month]:book}}))})`)
    await send('Page.reload')
    await dump(label+'-mixed',720)
    await act('nav','coverage')
    await dump(label+'-days')
    const id=calc.coverage.days.findIndex(d=>d.rows.some(r=>r.peers.length))
    await act('day',id)
    await dump(label+'-duplicate')
    await act('close')
    await act('nav','fees')
    const f=calc.fees.find(f=>f.reason&&f.parts)
    await act('exclude',f.id)
    await dump(label+'-adjust')
    await act('close')
    console.log('Captured',label,width,height)
  }
  assert.deepEqual(errors,[])
}finally{await stop()}
