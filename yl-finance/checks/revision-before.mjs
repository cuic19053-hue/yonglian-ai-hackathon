// Capture the old operation log in a fresh disposable profile. Never replace previous evidence.
import '../core.js'
import '../revision.js'
import {open,stop,run,send,size,sleep,errors} from './chrome.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
try {
  const {book}=YLRevision.exercise(),m='2026-11'
  delete book.reference
  await open()
  await send('Network.enable')
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1})
  await run('localStorage.setItem("yl-finance:v1",'+JSON.stringify(JSON.stringify({current:m,books:{[m]:book}}))+')')
  await send('Page.reload')
  await sleep(550)
  console.log(await run('document.querySelector("#main").innerText.slice(0,450)'))
  await run('document.querySelector("[data-a=history]").click();document.querySelectorAll("#dialog details").forEach(x=>x.open=true)')
  console.log(await run('document.querySelector("#dialog").innerText'))
  for(const [w,h] of [[1440,1000],[390,844]]){
    await size(w,h)
    await sleep(400)
    if(process.argv.includes('--capture'))writeFileSync(new URL('./visual/r2-before-'+w+'.png',import.meta.url),Buffer.from((await send('Page.captureScreenshot')).data,'base64'),{flag:'wx'})
  }
  assert.equal(errors.length,0)
}finally{await stop()}
