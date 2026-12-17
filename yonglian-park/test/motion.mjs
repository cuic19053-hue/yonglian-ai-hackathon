import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {parkServer} from '../server.mjs'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const server=parkServer()
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port+'/'
const errors=[]
try{
  const page=await b.newPage({viewport:{width:1280,height:720},reducedMotion:'no-preference'})
  page.setDefaultTimeout(22000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(url)
  await page.locator('.source',{hasText:'联动模拟'}).waitFor()
  assert.equal(await page.locator('.fallback').count(),0)
  const report=async paused=>{
    const res=await page.request.post(url+'api/areas/play',{data:{count:123,paused}})
    assert(res.ok())
    await page.locator('.facility b',{hasText:paused?'已暂停':'可体验'}).waitFor()
  }
  const wheel=()=>page.screenshot({clip:{x:714,y:260,width:193,height:118}})
  const changes=async()=>{
    const first=await wheel()
    await page.waitForTimeout(920)
    return !first.equals(await wheel())
  }
  await page.locator('#q').fill('摩天轮')
  await page.keyboard.press('Enter')
  await page.locator('.facility').waitFor()
  // Let the full camera easing settle before comparing the spokes.
  await page.waitForTimeout(3800)
  assert(await changes(),'wheel must rotate before suspension')
  await report(true)
  await page.waitForTimeout(550)
  assert(!await changes(),'wheel must stay still during suspension')
  await report(false)
  assert(await changes(),'wheel must rotate again after reopening')
  await page.keyboard.press('Escape')
  await page.locator('[data-act=roam]').click()
  await page.locator('button[aria-label="暂停漫游"]').waitFor()
  await page.locator('h2',{hasText:'儿童游乐场'}).waitFor()
  await page.locator('h2',{hasText:'农家乐园区'}).waitFor()
  await page.locator('#scene').press('ArrowRight')
  await page.locator('button[aria-label="继续漫游"]').waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS: wheel pixels moving → stopped → moving, automatic second stop, keyboard pause')
}finally{await b.close();server.closeAllConnections();server.close()}
