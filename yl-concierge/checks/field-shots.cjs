// 从应用的当前合成询单出发。每次使用新浏览器存档。默认只生成改后截图。
const {withBrowser}=require('./fixtures.cjs')
const {resolve}=require('node:path')
const {mkdirSync,existsSync,writeFileSync}=require('node:fs')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const W=require('../workflow.js')
const C=require('../core.js')
const Field=require('../field.js')
const motion=resolve(__dirname,'field','motion')
const phase=process.argv.includes('--before')?'before':'after'
const dir=resolve(__dirname,'field',phase)
if(phase==='before'&&existsSync(dir))throw Error('已保存基线，禁止覆盖')
mkdirSync(dir,{recursive:true})
if(phase==='after')mkdirSync(motion,{recursive:true})

// 真实点击先执行应用逻辑。只暂停应用创建的 Web Animations，按原始时间线拍摄，不替换动画或页面数据。
async function record(page,act,width){
  // 先让上一个导航按钮的悬停过渡结束，避免混入本次取样。
  await page.mouse.move(0,0)
  await page.evaluate(()=>Promise.allSettled(document.querySelector('header').getAnimations({subtree:true}).map(a=>a.finished)))
  await page.evaluate(()=>{
    document.addEventListener('click',()=>{
      window.effects=document.querySelector('#work').getAnimations({subtree:true})
        .filter(effect=>effect.effect.target.closest('[data-edited]'))
      for(const effect of window.effects){effect.pause();effect.currentTime=0}
    },{once:true})
  })
  await act('accept')
  const duration=await page.evaluate(()=>Math.max(...effects.map(e=>e.effect.getTiming().duration)))
  assert.ok(Number.isFinite(duration)&&duration>0)
  await page.mouse.move(0,0)
  const frames=[]
  for(const t of [0,80,200,duration]){
    await page.evaluate(t=>{for(const effect of effects)effect.currentTime=t},t)
    const frame=await page.screenshot({path:resolve(motion,width+'-'+t+'.png'),animations:'allow'})
    if(frames.length)assert.ok(!frames.at(-1).equals(frame),'连续帧必须反映画面变化')
    frames.push(frame)
  }
  // 使用本次真实节点的可见矩形，与首帧逐像素对照。画布仅用来解码，不改写截图。
  const stats=await page.evaluate(async images=>{
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    canvas.width=innerWidth;canvas.height=innerHeight
    const zones=Array.from(document.querySelectorAll('header,.revstamp,.dayrow,.boarding,.event:not([data-edited])'),el=>{
      const {top,bottom,left,right}=el.getBoundingClientRect()
      return [Math.max(0,Math.ceil(top)),Math.min(innerHeight,Math.floor(bottom)),Math.max(0,Math.ceil(left)),Math.min(innerWidth,Math.floor(right))]
    }).filter(([t,b,l,r])=>b>t&&r>l)
    let base,changed=0
    for(const data of images){
      const img=new Image()
      img.src='data:image/png;base64,'+data
      await img.decode()
      ctx.drawImage(img,0,0)
      const pixels=new Uint32Array(ctx.getImageData(0,0,innerWidth,innerHeight).data.buffer)
      if(!base){base=pixels;continue}
      for(const [t,b,l,r] of zones)for(let y=t;y<b;y++)for(let i=y*innerWidth+l;i<y*innerWidth+r;i++)if(base[i]!==pixels[i])changed++
    }
    return {zones:zones.length,changed}
  },frames.map(f=>f.toString('base64')))
  console.log('四帧固定区域像素对照',width,stats)
  assert.ok(stats.zones>=5)
  assert.equal(stats.changed,0)
  await page.evaluate(()=>{for(const effect of effects)effect.finish();delete window.effects})
}

async function main(scenario){
  for(const width of [1366,390])await scenario(width,async({page,context,act,state,layout,download,open,handoff})=>{
    await page.setViewportSize({width,height:width===1366?900:844})
    async function shot(name){
      await page.locator('#toast.show').waitFor({state:'hidden'})
      await page.mouse.move(0,0)
      await layout()
      await page.screenshot({path:resolve(dir,width+'-'+name+'.png'),animations:'disabled'})
    }
    await shot('intake')
    await act('confirmReq','go:2','quote','accept','go:3','confirmDocs','go:1')
    const original=await state()
    assert.ok(original.docs)
    await shot('meet')
    await act('go:2')
    const vendor=W.quote(original).groups[0].find(x=>!x.reason&&x.j!==original.selected[0])
    if(phase==='after'){
      const saved=await state()
      await act('vendor:0:'+vendor.j)
      await shot('trial')
      await act('close')
      assert.deepEqual(await state(),saved)
    }
    await act('unlockQuote','accept')
    await act('vendor:0:'+vendor.j)
    const supplier=await state()
    await shot('vendor')
    if(phase==='after'){
      await page.evaluate(()=>window.scrollTo(0,0))
      await shot('offer')
    }
    await act('quote','accept','go:3','confirmDocs','leave')
    const who=supplier.roster.findIndex(x=>x.kind==='成人')
    await page.selectOption('#who',String(who))
    if(phase==='after')await shot('exit')
    await act('accept')
    const smaller=await state()
    await act('quote','accept','go:3','confirmDocs','go:1','day:1')
    const dry=await state(),wet=W.weatherChange(dry,1)
    assert.deepEqual(W.plan(wet).days[0],W.plan(dry).days[0])
    await shot('route')
    const here=()=>page.evaluate(()=>({
      day:document.querySelector('.daypick[aria-pressed=true]')?.innerText,
      top:Math.round(document.querySelector('.event.spot').getBoundingClientRect().top),
      scrollY:Math.round(scrollY),focus:document.activeElement.dataset.action
    }))
    const ready=await here()
    await act('dayWeather')
    await shot('preview')
    if(phase==='after')await record(page,act,width)
    else await act('accept')
    const next=await state()
    assert.deepEqual(W.plan(next),W.plan(wet))
    const applied=await here()
    if(phase==='after'){
      assert.equal(applied.top,ready.top)
      assert.equal(applied.scrollY,ready.scrollY)
      assert.equal(applied.focus,'dayWeather')
      assert.equal(await page.locator('.boarding[data-edited]').count(),0)
      const actual=await page.locator('.event[data-edited]').evaluateAll(els=>els.map(el=>el.dataset.key))
      assert.deepEqual(actual,Field.changedNodes(W.plan(dry),W.plan(next)).filter(x=>x.to).map(x=>x.key))
    }
    await shot('changed')
    await page.reload()
    const restored=await here()
    if(phase==='after')assert.equal(restored.day,applied.day)
    assert.match(await handoff(),/暂停使用/)
    await act('go:2','quote','accept','go:3','confirmDocs','go:1','day:1')
    await shot('issued')
    const latest=await state()
    await act('go:3')
    if(phase==='after'){
      await shot('documents')
      await page.keyboard.press('Alt+j')
      await page.locator('yl-handoff input').fill('第11行 · 换发')
      await page.locator('yl-handoff #refresh').click()
      assert.equal(await page.locator('yl-handoff section').count(),1)
      await shot('handoff')
      await page.locator('yl-handoff #close').click()
      if(width===390){
        await act('docJump:0')
        await shot('roster')
        await act('docJump:2')
      }
      await act('impact')
      await shot('impact')
      await act('close')
    }
    const pkg=await download('docsZip')
    for(const [name,data] of pkg.files)if(name.endsWith('.html')){
      const body=await open(data)
      assert.ok(body.includes(latest.batch))
      if(phase==='after'&&['01','04'].includes(name.slice(0,2))){
        const hotel=W.quote(latest).rows[1].name
        assert.ok(body.includes(hotel+' 集合出发'))
        assert.doesNotMatch(body,/花生|资源成本|预算|YL-01|¥/)
        if(width===1366){
          const tab=await context.newPage()
          await tab.goto('data:text/html;charset=utf-8;base64,'+data.toString('base64'))
          const pdf=await tab.pdf({format:'A4',displayHeaderFooter:false})
          const base=resolve(dir,name.slice(0,2)+'-A4')
          writeFileSync(base+'.pdf',pdf)
          execFileSync('pdftoppm',['-scale-to','1000','-png','-singlefile',base+'.pdf',base],{windowsHide:true})
          await tab.close()
        }
      }
    }
    if(phase==='after'){
      for(const [name,data] of (await download('guestZip')).files){
        assert.ok([...pkg.files].some(([n,file])=>n.endsWith(name.split('-').at(-1))&&data.equals(file)))
      }
      const q=W.quote(latest)
      const summary=[original,supplier,smaller,latest].map(x=>[W.quote(x).cost,x.rate,W.quote(x).fee,W.quote(x).total])
      console.log('费用分、费率%、服务费分、总价分',JSON.stringify(summary),'余量',-q.diff/100,
        '供应量',q.rows.map(x=>[x.need,x.cap]),'离团和换房',W.members(original.roster,latest.roster))
      assert.equal(C.people(latest.r),latest.roster.length)
      assert.deepEqual(C.rosterIssues(latest.roster,latest.r),[])
      // 模拟领队隔夜返回同一窗口。只改变测试页时钟和前台事件，不改团单。
      const [first,second]=W.dates(latest.r)
      await page.clock.setFixedTime(new Date(first+'T18:00:00'))
      await act('go:1','day:0')
      const overnight=await state()
      await shot('evening')
      await page.clock.setFixedTime(new Date(second+'T06:30:00'))
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
      assert.match(await page.locator('.daypick[aria-pressed=true]').innerText(),/今天/)
      assert.ok((await page.locator('.boarding').innerText()).includes(q.rows[1].name))
      assert.deepEqual(await state(),overnight)
      await shot('morning')
    }
    console.log(width,JSON.stringify({prices:[original,supplier,smaller,next].map(x=>W.quote(x).total/100),
      vendor:vendor.name,left:dry.roster.length,rooms:W.roomLabel(next.r),ready,applied,restored}))
  })
  if(phase==='after')for(const width of [1366,390])await scenario(width,async({page,act,layout,state})=>{
    await page.setViewportSize({width,height:width===1366?900:844})
    await page.fill('[data-r=budget]','')
    await act('confirmReq','go:2','reply:0')
    const car=(await state()).selected[0]
    await page.selectOption('[data-reply="0-'+car+'"]','pending')
    await act('accept','go:1')
    await layout()
    await page.mouse.move(0,0)
    if(width===390)await act('dailyCosts')
    await page.screenshot({path:resolve(dir,width+'-pending.png'),animations:'disabled'})
    await act('go:2','reply:0')
    await page.selectOption('[data-reply="0-'+car+'"]','sample')
    await act('accept','quote','accept','go:3','confirmDocs','go:1','day:0','dayWeather')
    assert.equal(await page.locator('.diffpair').count(),1)
    await record(page,act,width+'-first')
    assert.equal(await page.locator('.event[data-edited]').count(),1)
    await layout()
  })
}
withBrowser(main)
