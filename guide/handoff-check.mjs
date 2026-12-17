import {createRequire} from 'node:module'
import {homedir,tmpdir} from 'node:os'
import {join} from 'node:path'
import {readFile,mkdtemp} from 'node:fs/promises'
import './entries.js'
import {spawn} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import {createServer} from 'node:net'
const require=createRequire(import.meta.url)
let pw
try {pw=require('playwright')}
catch {pw=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const browser=await pw.chromium.launch({channel:'chrome',headless:true})
const pages=globalThis.ylProjects
const dir=fileURLToPath(new URL('../',import.meta.url))
const temp=await mkdtemp(join(tmpdir(),'yl-check-'))
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function service(project,i) {
  const probe=createServer()
  await new Promise(r=>probe.listen(0,'127.0.0.1',r))
  const port=probe.address().port
  await new Promise(r=>probe.close(r))
  const env={...process.env,PORT:String(port),WORKSPACE_DATA_DIR:join(temp,String(i)),YR_DEMO_DIR:join(temp,'demo'),YL_PACKAGED_PAGES:'1',WECHAT_CLI_PYTHON:'',MODEL_API_KEY:'',PYTHONUTF8:'1'}
  const cwd=join(dir,project.folder,project.launch.cwd||'')
  const child=spawn(i===1?(process.platform==='win32'?'python':'python3'):process.execPath,[i===1?'demo.py':'server.mjs'],{env,cwd,windowsHide:true,stdio:'ignore'})
  const url=new URL(project.launch.url)
  url.port=String(port)
  return {url,child}
}
const problems=[]
const expected=[null,/需求 100袋，可配 70袋，缺口 30袋/,/待补岗位依据/,/猪后腿肉/,/YR022/,/青菜/,/YL-2601/,
  /账面 44 套，实盘 42，差异 -2/,/T-023/,/逾期 20 分钟/,/YL-208/,/业务减财务 500.00 元/,/预算审核/,
  /YL-04A/,/示例容量余/,/单轮峰值 24\/32 人，余 8 人/,/北街.*待核/s,/待退 20袋，待补 65袋/,/原超价 [^\n]*¥80\.00/,/尚无(?:可用主体)?关节数据/]
// 这些变化只发生在临时浏览器和独立的模拟服务数据目录内。
async function changes(page,i,box) {
  const read=async()=>{
    await box.locator('#open').click()
    const text=await box.locator('#list').innerText()
    await box.locator('#close').click()
    return text
  }
  await box.locator('#close').click()
  await page.setViewportSize({width:1360,height:860})
  if(i===3) {
    await page.locator('[data-act="import"]').click()
    await page.locator('[data-act="sample"]').click()
    await page.locator('#ack').check()
    await page.getByRole('button',{name:'确认导入'}).click()
    assert.match(await read(),/西红柿/)
    await page.locator('#search').fill('西红柿')
    await page.getByRole('button',{name:'调整西红柿报价'}).first().click()
    await page.getByRole('button',{name:'采用底价'}).click()
    await page.getByRole('button',{name:'确认调整'}).click()
    assert.doesNotMatch(await read(),/西红柿/)
  } else if(i===5) {
    await page.locator('[data-act="create"]').first().click()
    await page.locator('[data-act="generate"]').click()
    assert.match(await read(),/未发现主配商品价格和窗口变化/)
    await page.locator('nav [data-id="0"]').click()
    await page.locator('#date').fill('2026-12-16')
    assert.match(await read(),/稿件日期 2026-12-15(?: → 分析日|，选品日) 2026-12-16/)
  } else if(i===6) {
    await page.locator('[data-action="confirmReq"]').click()
    const result=await read()
    assert.match(result,/9,?387.39/)
    assert.match(result,/名单 12\/12/)
  } else if(i===9) {
    await page.locator('#clock').click()
    await page.getByRole('button',{name:'确认推进'}).click()
    assert.match(await read(),/逾期 35 分钟/)
  } else if(i===13) {
    // 用原有复核及退款函数验证换版，不更改其他来源的浏览器存档。
    const code=await page.evaluate(()=>{
      const o=db.orders[0],ids=[o.id]
      P.review(db,ids,'submit',P.people[0])
      P.review(db,ids,'approve',P.people[1])
      P.handover(db,ids,P.people[1],'测试接收方')
      return o.code
    })
    assert(!(await read()).includes(code))
    await page.evaluate(()=>{
      day='2020-01-01'
      const o=db.orders[0]
      P.refund(db,o.id,o.qty,P.decimal(o.amount),'测试全退',P.people[0])
    })
    const changed=await read()
    assert.match(changed,/已交接 V1 失效/)
    assert.match(changed,/YL-04A[\s\S]{1,100}已过期/)
  } else if(i===15) {
    await page.locator('input[name="budget"]').fill('10')
    await page.locator('button.generate').click()
    const text=await read()
    assert.match(text,/行程尚未确定/)
    assert.doesNotMatch(text,/单轮峰值/)
  } else if(i===17) {
    await page.locator('#file-confirm').click()
    assert.match(await read(),/待退 0袋，待补 65袋/)
    await page.locator('#file-confirm').click()
    assert.match(await read(),/已完成 1\/1 行/)
  } else if(i===18) {
    await page.locator('#requote-price').fill('490')
    await page.locator('#requote-form button[type="submit"]').click()
    assert.match(await read(),/原超价 [^\n]*¥80\.00(?:，| \/ )复报后 [^\n]*¥20\.00/)
  }
}
for (const [index,p] of pages.entries()) {
  const i=index+1
  if(i===14){console.log('14 号采用独立运营看板，请单独运行其浏览器测试。');continue}
  if(process.argv.length>2&&!process.argv.slice(2).map(Number).includes(i))continue
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1360,height:850},reducedMotion:'reduce'})
  const page=await ctx.newPage()
  page.setDefaultTimeout(6500)
  let child
  try {
    let url=new URL(p.href,pathToFileURL(join(dir,'index.html')))
    if(p.launch) {
      const local=await service(p,i)
      child=local.child
      url=local.url
      for(let t=0;t<60;t++){
        if(await fetch(url).then(r=>r.ok).catch(()=>false)) break
        await sleep(160)
      }
    }
    page.on('pageerror',e=>problems.push([i,e.message.slice(0,160)]))
    page.on('console',m=>{if (m.type()==='error') console.log(i,m.text().slice(0,200))})
    await page.route(/^https?:/,route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort())
    await page.goto(url.href,{waitUntil:'load',timeout:20000})
    if([1,5,14,17,18,19].includes(i)) await sleep(900)
    const box=page.locator('yl-handoff')
    if (i===7) await page.locator('.handoff-link:visible').first().click()
    else await box.locator('#open').click()
    const list=box.locator('#list')
    // 01 opens the dialog before the latest order-version check finishes.
    if(i===1) await list.locator('section').first().waitFor()
    const content=await list.innerText()
    console.log(i,(await box.locator('#stats').innerText()),content.replaceAll('\n',' ').slice(0,145))
    assert(!/读取失败|undefined|\[object Object\]|NaN|[0-9]null/.test(content))
    assert.match(content,expected[i])
    assert(await list.locator('section').count()>0)
    for(const row of p.rows) if(Number.isInteger(row.id)) assert(content.includes('第'+row.id+'行'), '未展示第'+row.id+'行')
    await box.locator('#refresh').click()
    if(i===1) await box.locator('#save:enabled').waitFor()
    await page.setViewportSize({width:390,height:844})
    const head=await box.locator('section strong').first().innerText()
    await box.locator('input').fill('无结果___________')
    assert(await box.locator('#save').isDisabled())
    await box.locator('input').fill(head)
    const download=page.waitForEvent('download')
    await box.locator('#save').click()
    const output=await readFile(await (await download).path(),'utf8')
    assert(output.includes(head))
    assert(await box.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await box.locator('#close').click()
    await page.keyboard.press('Alt+j')
    await box.locator('dialog[open]').waitFor()
    assert.equal(await box.locator('input').inputValue(),'')
    await changes(page,i,box)
  } catch(e) {problems.push([i,e.message.slice(0,245)])}
  finally {await ctx.close();child?.kill()}
}
await browser.close()
if(problems.length){console.error(problems);process.exitCode=1}else console.log('交接单检查通过')

