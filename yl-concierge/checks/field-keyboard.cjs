// 从键盘打开并读完长预览，覆盖小屏和横屏。所有数据来自独立示例。
const {withBrowser}=require('./fixtures.cjs')
const assert=require('node:assert/strict')
const W=require('../workflow.js')

withBrowser(async scenario=>{
  for(const [width,height] of [[320,568],[390,667],[844,390],[1366,768]]){
    await scenario(width,async({page,act,layout,state})=>{
      await page.setViewportSize({width,height})
      await act('confirmReq','go:2','quote','accept','go:3','confirmDocs','go:1','day:1')
      async function readThenCancel(action){
        const saved=await state()
        await page.focus('[data-action="'+action+'"]')
        await page.keyboard.press('Enter')
        await page.waitForSelector('dialog[open]')
        await layout()
        const body=page.locator('dialog[open] .modalbody')
        const max=await body.evaluate(el=>el.scrollHeight-el.clientHeight)
        if(max>1){
          await page.keyboard.press('Tab')
          assert.ok(await body.evaluate(el=>el===document.activeElement))
          await page.keyboard.press('End')
          await page.waitForFunction(()=>{
            const el=document.querySelector('dialog[open] .modalbody')
            return el.scrollTop+el.clientHeight>=el.scrollHeight-1
          })
        }
        assert.ok(await page.locator('dialog[open] [data-action=accept]').evaluate(el=>{
          const r=el.getBoundingClientRect()
          return r.top>=0&&r.bottom<=innerHeight
        }))
        await page.keyboard.press('Escape')
        assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),action)
        assert.deepEqual(await state(),saved)
        return max
      }
      const weather=await readThenCancel('dayWeather')
      await act('go:2')
      const d=await state()
      const car=W.quote(d).groups[0].find(x=>!x.reason&&x.j!==d.selected[0])
      const trial=await readThenCancel('vendor:0:'+car.j)
      console.log('PASS keyboard',width+'x'+height,'weather and trial reached bottom, focus returned, unchanged storage',weather,trial)
    })
  }
})
