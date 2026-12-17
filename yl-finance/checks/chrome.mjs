import {spawn} from 'node:child_process'
import {writeFileSync, mkdirSync, mkdtempSync, rmSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL, fileURLToPath} from 'node:url'
import {once} from 'node:events'
export const sleep=ms=>new Promise(ok=>setTimeout(ok,ms))
const root=fileURLToPath(new URL('../',import.meta.url))
export const scratch=mkdtempSync(resolve(root,'.browser-check-'))
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--disable-gpu','--disable-component-update','--remote-debugging-pipe','--user-data-dir='+resolve(scratch,'profile'),'about:blank'
],{stdio:['ignore','ignore','pipe','pipe','pipe']})
let buf='',id=0,sid,cmds=new Map()
export const errors=[]
chrome.on('error',e=>{rmSync(scratch,{recursive:true,force:true});console.error('请通过 CHROME_BIN 指定 Chrome 路径。',e.message);process.exit(1)})
chrome.stderr.on('data',s=>{if(String(s).includes('FATAL'))console.error(String(s))})
chrome.stdio[4].setEncoding('utf8')
chrome.stdio[4].on('data',s=>{
  buf+=s
  while(buf.includes('\0')){
    const i=buf.indexOf('\0'), msg=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1)
    if(msg.id&&cmds.has(msg.id)){
      const [success,fail]=cmds.get(msg.id);cmds.delete(msg.id)
      if(msg.error)fail(Error(msg.error.message));else success(msg.result)
    } else if(msg.method==='Runtime.exceptionThrown'||(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')){
      console.error(JSON.stringify(msg.params).slice(0,1100));errors.push(msg.params)
    }
  }
})
export const send=(method,params={},sessionId=sid)=>new Promise((ok,no)=>{
  cmds.set(++id,[ok,no]);chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')
})
export const run=async expression=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text)
  return r.result.value
}
export const shot=async name=>{
  await sleep(150)
  const {data}=await send('Page.captureScreenshot')
  writeFileSync(resolve(scratch,name+'.png'),Buffer.from(data,'base64'))
}
export const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
export const open=async(url=pathToFileURL(resolve(root,'index.html')).href)=>{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'})
  sid=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId
  await send('Runtime.enable');await send('Page.enable')
  mkdirSync(resolve(scratch,'download'),{recursive:true})
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:resolve(scratch,'download')})
  await size(1440,1000)
  await send('Page.navigate',{url})
  await sleep(500)
}
export async function stop(){
  await send('Browser.close')
  if(chrome.exitCode===null)await once(chrome,'exit')
  rmSync(scratch,{recursive:true,force:true,maxRetries:4})
}
