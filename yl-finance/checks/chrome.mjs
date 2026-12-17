import {spawn} from 'node:child_process'
import {writeFileSync, existsSync, mkdirSync, mkdtempSync} from 'node:fs'
import {rm} from 'node:fs/promises'
import {resolve,dirname} from 'node:path'
import {pathToFileURL, fileURLToPath} from 'node:url'
import {once} from 'node:events'
export const sleep=ms=>new Promise(ok=>setTimeout(ok,ms))
const root=fileURLToPath(new URL('../',import.meta.url))
export const scratch=mkdtempSync(resolve(root,'.browser-check-'))
const binary=process.env.CHROME_BIN||[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].find(existsSync)||'chrome'
const chrome=spawn(binary,[
  '--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--disable-gpu','--disable-component-update','--remote-debugging-pipe','--user-data-dir='+resolve(scratch,'profile'),'about:blank'
],{stdio:['ignore','ignore','pipe','pipe','pipe']})
let buf='',id=0,sid,cmds=new Map()
export const errors=[]
async function cleanup(){
  if(dirname(scratch)!==resolve(root))throw Error('测试目录不在项目内')
  await rm(scratch,{recursive:true,force:true,maxRetries:6})
  if(existsSync(scratch))throw Error('未能清理浏览器临时目录')
}
chrome.on('error',async e=>{await cleanup();console.error('请通过 CHROME_BIN 指定 Chrome 路径。',e.message);process.exit(1)})
chrome.once('exit',()=>{
  for(const [,fail] of cmds.values())fail(Error('隔离浏览器已退出'))
  cmds.clear()
})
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
  if(chrome.exitCode!==null||chrome.signalCode!==null)return no(Error('隔离浏览器不可用'))
  const request=++id
  const timer=setTimeout(()=>{cmds.delete(request);no(Error('浏览器请求超时 '+method))},18000)
  const settle=fn=>value=>{clearTimeout(timer);fn(value)}
  cmds.set(request,[settle(ok),settle(no)])
  chrome.stdio[3].write(JSON.stringify({id:request,method,params,sessionId})+'\0')
})
export const run=async (expression,sessionId=sid)=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId)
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
  return sid
}
export async function stop(){
  // Chrome on Windows may close the pipe before replying to Browser.close.
  if(chrome.exitCode===null&&chrome.signalCode===null){
    const exit=once(chrome,'exit')
    const timer=setTimeout(()=>chrome.kill(),5000)
    void send('Browser.close').catch(()=>{})
    await exit
    clearTimeout(timer)
  }
  await cleanup()
}
