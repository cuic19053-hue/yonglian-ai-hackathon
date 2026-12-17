import assert from 'node:assert/strict'
import {open,run,send,stop,sleep,errors} from './chrome.mjs'
try{
  await open(new URL('./replay.html',import.meta.url).href)
  await send('Network.enable')
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
  await send('Page.reload')
  await sleep(340)
  for(const [device,w,h] of [['desktop',1440,960],['mobile',390,844]]){
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,mobile:device==='mobile',deviceScaleFactor:1})
    const images=await run(`(async()=>{
      const $=id=>document.getElementById(id)
      const check=async()=>{
        await $('surface').decode()
        const s=$('surface')
        if(s.naturalWidth!==${w}||s.naturalHeight!==${h})throw Error('Wrong size '+s.src)
        if(s.src!==$('full').href||s.src!==$('source').href)throw Error('Original image link mismatch')
        if(document.documentElement.scrollWidth>document.documentElement.clientWidth)throw Error('Overflow: '+s.src)
        return s.src
      }
      $('${device}').click()
      const result=[]
      for(const o of $('choice').options){
        $('choice').value=o.value;$('choice').dispatchEvent(new Event('change'))
        if($('versions').hidden){
          result.push(await check())
          for(let i=0;i<6;i++){$('next').click();result.push(await check())}
          if(!$('next').disabled)throw Error('Unexpected frame count')
          $('prev').click();await check()
        }else{
          for(const n of ['before','after']){$(n).click();result.push(await check())}
        }
      }
      $('play').click()
      return [...new Set(result)].length
    })()`)
    assert.equal(images,31)
    await sleep(3100)
    assert.match(await run("document.querySelector('#step').textContent"),/6 \/ 6/)
    assert.equal(await run("document.querySelector('#play').textContent"),'慢放一次')
    console.log(device,'all',images,'offline images opened with expected dimensions; end of playback verified')
  }
  assert.deepEqual(errors,[])
}finally{await stop()}
