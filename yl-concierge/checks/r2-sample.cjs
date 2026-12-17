// 只使用隔离浏览器内的模拟亲子团。先复演首轮临行换车，再逐项核材料。
const {withBrowser}=require('./fixtures.cjs')
const {resolve}=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const dir=resolve(__dirname,'r2')
fs.mkdirSync(dir,{recursive:true})
async function sample({page,act,state,text},width){
  await page.setViewportSize({width,height:width===1366?900:844})
  await page.clock.setFixedTime(new Date('2027-04-17T08:10:00'))
  await act('confirmReq','go:2','quote','accept','go:3','confirmDocs','go:2','coach')
  await page.click('#rescueDemo')
  await page.check('#rescueReview')
  await act('accept','quote','accept','go:3','confirmDocs','checklist')
  for(const box of await page.locator('#modal [data-task]').all())await box.check()
  const status=await text('#checkStats')
  await act('accept','go:1','day:0')
  const d=await state()
  assert.deepEqual(d.coach.picks,[0,2])
  const ids=d.roster.map(r=>r.contact),missing=d.roster.findLast(r=>r.kind==='儿童').contact
  const reads=ids.filter(s=>s!==missing).concat(ids[0])
  console.log(width,d.id,d.qRev,d.mRev,status,'应到',ids.length,'报到',reads.length,'唯一',new Set(reads).size,'重复',ids[0],'缺',missing)
  return {d,ids,reads,missing}
}
module.exports={sample,dir}
if(require.main===module)withBrowser(async scenario=>{
  for(const width of [1366,390])await scenario(width,async args=>{
    const {page,layout,text,handoff}=args
    await sample(args,width)
    console.log('原有交接', (await handoff()).split('\n').filter(s=>/核卡|应急卡|点名|实到/.test(s)))
    await layout()
    console.log('点名入口',/集合点名|转场点名|实到人数/.test(await text('#work')))
    const path=resolve(dir,'before-'+width+'.png')
    if(!fs.existsSync(path))await page.screenshot({path,animations:'disabled'})
  })
})
