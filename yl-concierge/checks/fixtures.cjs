// 独立 file:// 浏览器上下文。下载在 Playwright 临时目录中只读回验。
const {chromium}=require('playwright')
const fs=require('node:fs'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {crc32}=require('../core.js')
const url=pathToFileURL(resolve(__dirname,'../index.html')).href
function unpack(data){
  let pos=0
  const files=new Map()
  while(data.readUInt32LE(pos)===0x04034b50){
    assert.equal(data.readUInt16LE(pos+8),0,'ZIP 必须使用 store')
    const namePos=pos+30,n=data.readUInt16LE(pos+26)
    const name=data.subarray(namePos,namePos+n).toString()
    const start=namePos+n+data.readUInt16LE(pos+28)
    const end=start+data.readUInt32LE(pos+18)
    const bytes=data.subarray(start,end)
    assert.equal(crc32(bytes),data.readUInt32LE(pos+14))
    assert.ok(!files.has(name))
    files.set(name,bytes)
    pos=end
  }
  assert.equal(data.readUInt32LE(pos),0x02014b50)
  assert.equal(data.readUInt16LE(data.length-12),files.size)
  return files
}
// 多组窗口按序复用一个进程。每次仍使用独立的离线上下文，及时释放页面和下载。
async function withBrowser(run){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{await run((width,check)=>scenario(width,check,browser))}
  finally{await browser.close()}
}
async function scenario(width,run,browser){
  if(!browser)return withBrowser(test=>test(width,run))
  const context=await browser.newContext({acceptDownloads:true,offline:true,viewport:{width,height:844},hasTouch:width<500,isMobile:width<500})
  try{
    const page=await context.newPage(),errors=[]
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
    await page.goto(url)
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('yl-concierge:v1')))
    const act=async(...codes)=>{for(const code of codes)await page.locator('[data-action="'+code+'"]').first().click()}
    const text=s=>page.locator(s).innerText()
    const download=async code=>{
      const [item]=await Promise.all([page.waitForEvent('download'),typeof code==='function'?code():act(code)])
      const bytes=fs.readFileSync(await item.path()),name=item.suggestedFilename()
      return {name,bytes,files:name.endsWith('.zip')?unpack(bytes):null}
    }
    const open=async bytes=>{
      const tab=await context.newPage()
      try{
        await tab.goto('data:text/html;charset=utf-8;base64,'+bytes.toString('base64'))
        assert.equal(await tab.locator('script').count(),0)
        return await tab.locator('body').innerText()
      }finally{await tab.close()}
    }
    const layout=async()=>{
      const sizes=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,...Array.from(document.querySelectorAll('dialog[open]')).flatMap(el=>[el.scrollWidth,el.clientWidth])])
      for(let i=0;i<sizes.length;i+=2)assert.ok(sizes[i]<=sizes[i+1]+1,'页面或对话框横向溢出 '+sizes)
    }
    const handoff=async()=>{
      await page.keyboard.press('Alt+j')
      const report=await text('yl-handoff #list')
      await page.locator('yl-handoff #close').click()
      return report
    }
    try{await run({page,context,url,state,act,text,download,open,layout,handoff})}
    catch(e){console.log((await text('body').catch(()=>'')).slice(-600));throw e}
    assert.deepEqual(errors,[])
  }finally{await context.close()}
}
module.exports={scenario,unpack,withBrowser}
