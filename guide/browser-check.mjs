// Optional cross-project smoke checks. These use a temporary browser profile & loopback port.
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {server} from './server.mjs'

const require=createRequire(import.meta.url)
let playwright
try {playwright=require('playwright')}
catch {playwright=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const browser=await playwright.chromium.launch({channel:'chrome',headless:true})
const shots=process.env.YL_SCREENSHOTS
if(shots)await mkdir(shots,{recursive:true})
const app=server()
await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
const direct=process.argv.includes('--direct')
const root=direct?new URL('../',import.meta.url).href.replace(/\/$/,''):'http://127.0.0.1:'+app.address().port
const apps=globalThis.ylProjects
const context=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'})
const problems=[]
const saved=new Map()
await context.route(/^https?:\/\//,route=>{
  const address=route.request().url()
  if(!direct && address.startsWith(root+'/'))return route.continue()
  problems.push('意外联网请求 '+new URL(address).origin)
  return route.abort('blockedbyclient')
})
let checked=0
function checkPage(page,key){
  page.setDefaultTimeout(6500)
  page.on('pageerror',e=>problems.push(key+' '+e.message))
  page.on('response',res=>{if(res.status()>=400)problems.push(key+' '+res.status()+' '+res.url())})
  page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')problems.push(key+' '+r.url()+' '+r.failure()?.errorText)})
}
async function layout(page,key,size){
  await page.setViewportSize({width:size,height:size>700?800:844})
  await page.evaluate(()=>document.fonts.ready)
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const width=await page.evaluate(()=>document.documentElement.scrollWidth)
  if(width>size+3)problems.push(key+' 屏宽 '+size+'，文档宽 '+width)
  if(shots)await page.screenshot({path:join(shots,key+'-'+size+'.png'),animations:'disabled'})
}
try{
  const page=await context.newPage()
  checkPage(page,'guide')
  await page.goto(root+'/index.html')
  await page.waitForFunction(n=>document.querySelectorAll('article').length===n,apps.length)
  const urls=await page.locator('.detail a[href^="https://github.com/"]').evaluateAll(links=>links.map(a=>a.href))
  assert.deepEqual(urls,apps.map(p=>'https://github.com/cuic19053-hue/'+p.folder))
  await layout(page,'guide',1366)
  const select=page.locator('#query')
  await select.fill('第 28 行')
  assert.equal(await page.locator('.summary b').innerText(),'研学线路策划')
  await page.locator('.toggle').click()
  assert.match(await page.locator('.detail').innerText(),/备用教案/)
  await page.locator('.pin').click()
  await page.reload()
  await page.locator('#pinned').click()
  assert.equal(await page.locator('.summary b').innerText(),'研学线路策划')
  await page.locator('.pin').click()
  await page.locator('.empty button').click()
  await page.locator('#depts').getByRole('button',{name:/酒店/}).click()
  assert.equal(await page.locator('.chips span').count(),3)
  await page.getByRole('button',{name:/全部场景/}).click()
  await select.fill('不存在的事业部')
  assert.equal(await page.locator('article').count(),0)
  await page.locator('.empty button').click()
  await layout(page,'guide',390)
  for(const project of apps){
    for(const row of project.rows){
      await select.fill(String(row.id))
      assert.equal(await page.locator('article').count(),1)
      assert.equal(await page.locator('.summary b').innerText(),project.title)
    }
  }
  await select.fill('')
  await layout(page,'guide',320)
  console.log('目录筛选、行号映射、场景说明、收藏持久化及重置通过。')
  if(!process.argv.includes('--catalog')){
    const subset=process.argv.slice(2).filter(arg=>!arg.startsWith('--'))
    await page.setViewportSize({width:1366,height:800})
    for(const {key,title,href,launch} of apps){
      if(subset.length&&!subset.includes(key))continue
      let tab
      try{
        const link=page.locator('a[href="'+href+'"]')
        assert.equal(await link.count(),1,'入口不可用')
        const pending=context.waitForEvent('page',{timeout:7500})
        await link.click()
        tab=await pending
        checkPage(tab,key)
        await tab.waitForLoadState('load')
        await tab.waitForFunction(()=>document.body.innerText.trim().length>35)
        assert.equal(tab.url(),new URL(href,root+'/').href)
        if(launch){
          assert.equal(await tab.locator('#name').innerText(),title)
          assert.equal(await tab.locator('#visit').getAttribute('href'),launch.url)
          assert((await tab.locator('#commands').innerText()).includes(launch.command))
        }
        await layout(tab,key,1280)
        await layout(tab,key,390)
        const map=new Map(await tab.evaluate(()=>Object.entries(localStorage)))
        if(!direct){
          for(const [k,val] of saved){
            if(map.get(k)!==val)problems.push(key+' 改写了其他模块的本地缓存 '+k)
          }
          for(const [k,val] of map)saved.set(k,val)
        }
        console.log('✓ '+key+'  '+title+'  '+(await tab.title()))
        checked++
      }catch(e){problems.push(key+' '+e.message.slice(0,240))}
      finally{await tab?.close()}
    }
  }
}finally{
  await browser.close()
  app.close()
}
console.log('已访问 '+checked+' 个项目入口。')
if(problems.length){
  console.error([...new Set(problems)].join('\n'))
  process.exitCode=1
}
