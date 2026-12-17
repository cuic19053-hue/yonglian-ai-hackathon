import test from 'node:test'
import assert from 'node:assert/strict'
import '../core.js'
import '../revision.js'
import '../sheets.js'
const F=YLFinance,R=YLRevision,m='2026-11'
const sample=()=>R.exercise().book
const pin=b=>{b.reference=R.pin(b,m,'初报')}
function check(b){
  const initial=JSON.stringify(b),r=R.compare(b,m)
  assert.equal(JSON.stringify(b),initial)
  for(const k of R.stages)assert.equal(r.stores.reduce((a,s)=>a+s.amount[k],0),r.total.amount[k])
  for(const s of [r.total,...r.stores]){
    assert.equal(s.end-s.start,Object.values(s.amount).reduce((a,x)=>a+x,0))
    assert.equal(s.end-s.fixed,s.amount.policy+s.amount.exclude)
  }
  return r
}
test('同一月三次变化，补交与原有行方向相反。原行已被替换仍可追溯',()=>{
  const b=sample(),r=check(b)
  assert.equal(b.history.length,3)
  assert.deepEqual([r.before.coverage.complete,r.now.coverage.complete,r.total.shared],[3,4,3])
  assert.deepEqual([r.total.start,r.total.fixed,r.total.end],[19999,33999,41999])
  assert.deepEqual(r.total.amount,{enter:20000,leave:0,edit:-6000,share:0,policy:0,exclude:8000})
  assert.equal(r.total.lines.find(x=>x.type==='enter').status,'整日未交')
  const edit=r.total.lines.find(x=>x.type==='edit')
  assert.deepEqual([edit.from.row.file,edit.to.row.file],['两店初报.csv','湖畔成本更正.csv'])
  assert.equal(r.now.originalBookProfit,33999)
  assert.equal(r.now.confirmed,'')
})
test('另一家店日报未改，追到仓配费的最后一分和剔除选择',()=>{
  const b=sample(),r=check(b),s=r.stores.find(x=>x.shop==='码头店')
  assert.ok(s.lines.every(x=>x.type==='same'))
  assert.deepEqual([s.start,s.fixed,s.end,s.amount.share,s.amount.exclude],[10000,12000,16000,2000,4000])
  assert.ok(r.fees[0].held.byShop.get('湖畔店').extra)
  b.fees[1].reason=''
  const next=check(b)
  assert.equal(next.total.end,33999)
  assert.equal(next.now.originalBookProfit,r.now.originalBookProfit)
})
test('未分摊拟剔除不计加回，原规则模拟仍守恒。移除、重建费用不按同名混合',()=>{
  const b=sample()
  b.fees[0].basis='area'
  b.fees[0].reason='暂拟'
  const r=check(b)
  assert.deepEqual([r.now.unallocated,r.now.canConfirm,r.total.amount.policy,r.total.amount.exclude],[12001,false,12001,8000])
  b.fees[0].id='F009';b.fees[0].basis='equal'
  const after=check(b)
  assert.equal(after.fees.length,3)
  assert.deepEqual([after.total.amount.policy,after.total.amount.exclude],[0,20001])
  pin(b)
  b.fees[0].reason='仅改依据'
  b.fees[0].amount+=3
  assert.equal(check(b).total.amount.exclude,0)
})
test('重复导致退出，保留后重新计入。零销售行退出也须显示',()=>{
  const b=sample()
  pin(b)
  const zero=b.rows.find(x=>x.data.units==='0')
  const other=F.importPlan(b,[structuredClone(zero)],'append',m).book
  const r=check(other)
  const gap=r.total.lines.find(x=>x.type==='leave')
  assert.equal(gap.delta,0)
  assert.match(gap.status,/重复/)
  assert.equal(gap.others.length,2)
  assert.equal(r.now.canConfirm,false)
  pin(other)
  other.rows.at(-1).ignored='重复'
  const undone=check(other)
  assert.match(undone.total.lines.find(x=>x.type==='enter').status,/重复/)
  assert.equal(undone.now.canConfirm,true)
})
test('首轮缺品的反例，缩小清单不产生任何日报增量和利润；无名册不可确认',()=>{
  const b=sample()
  b.calendar.shops[0].periods='糕,2026-11-08,2026-11-09'
  pin(b)
  delete b.calendar.shops[0].periods
  const r=check(b)
  assert.deepEqual([r.before.coverage.partial,r.now.coverage.partial,r.total.scope.length,r.total.end-r.total.start],[2,0,2,0])
  assert.ok(r.total.lines.every(x=>x.type==='same'))
  delete b.calendar
  assert.equal(check(b).now.canConfirm,false)
})
test('留版不套娃，不改确认，不靠行编号配对，拒绝跨月对照',()=>{
  const b=sample()
  b.confirmed='2026-11-11T13:20:00Z'
  pin(b);pin(b)
  assert.equal(b.reference.book.reference,undefined)
  b.rows.reverse().forEach((row,i)=>row.id=i+100)
  const r=check(JSON.parse(JSON.stringify(b)))
  assert.equal(r.before.confirmed,b.confirmed)
  assert.equal(r.held.confirmed,'','模拟不得带入本版月结标记')
  assert.ok(r.total.lines.every(x=>x.type==='same'))
  assert.throws(()=>R.compare(b,'2026-12'),/月份不符/)
})
test('独立四店样例，修正销售、库存与重传；零权重、恢复、整店退出和折分',()=>{
  const b=F.sample()
  pin(b)
  for(const r of F.calculate(b,m).pending)Object.assign(r.row.data,r.fix)
  b.rows.find(x=>x.id===175).ignored='合成重复'
  b.weights.forEach(x=>x.area=0)
  const first=check(b)
  assert.deepEqual([first.before.pending.length,first.now.pending.length,first.now.ignored,first.now.unallocated],[4,0,1,7680000])
  assert.equal(first.total.lines.filter(x=>x.type==='enter').length,3)
  b.weights.forEach((x,i)=>x.area=[1,1,1,0][i])
  b.fees[0].amount=301
  b.fees[4].reason=''
  const fixed=check(b)
  assert.equal(fixed.now.fees[0].extraCount,1)
  assert.equal(fixed.now.fees[0].allocated,301)
  b.rows=b.rows.filter(r=>r.data.shop!=='科创园店')
  const exit=check(b)
  assert.equal(exit.stores.find(s=>s.shop==='科创园店').current,false)
  assert.equal(exit.now.coverage.absent.length,1)
})
test('独立反例，改进货成本与调价恰好抵消，仍展示双行；工作簿含明细，门店单无财务版',async()=>{
  const b=sample()
  pin(b)
  b.rows.find(x=>x.id===2).data.cost='11'
  Object.assign(b.rows.find(x=>x.id===5).data,{price:'31',sales:'310'})
  const r=check(b)
  assert.equal(r.total.end,r.total.start)
  assert.deepEqual(r.total.lines.filter(x=>x.type==='edit').map(x=>x.delta).sort((a,b)=>a-b),[-1000,1000])
  const xml=await YLSheets.unzip(await YLSheets.xlsx(R.report(r)).arrayBuffer())
  assert.match(xml.get('xl/worksheets/sheet3.xml'),/两店初报.csv/)
  assert.doesNotMatch(JSON.stringify(YLSheets.storeTasks(b,m,'码头店')),/区域初报|湖畔成本更正|费用依据|仓配服务费/)
})

test('独立留出 · 2 月三店已齐数和总毛利不动，重传退出与补单进入相抵，5 分改 7 分再剔除',()=>{
  const month='2027-02',day=month+'-28'
  const row=(shop,cost)=>{
    const data={shop,sku:'001',day,units:'1',start:'3',incoming:'1',end:'3',price:'10',sales:'10',cost:String(cost)}
    return {data,raw:{...data},file:shop+'月末.csv',line:2}
  }
  const a=F.blank()
  a.calendar=F.calendarFor(month,'三店月末试营业',['A店','B店','C店'].map(shop=>({shop,open:'28',skus:'001'})))
  a.fees=[{id:'F001',name:'合成分摊',amount:5,basis:'equal',reason:''}]
  const b=F.importPlan(a,[row('A店',6),row('B店',10)],'append',month).book
  b.reference=R.pin(b,month,'月末初版')
  const next=F.importPlan(b,[row('A店',6),row('C店',6)],'append',month).book
  next.fees=[{...a.fees[0],amount:7,reason:'合成调整'}]
  const r=R.compare(next,month)
  assert.deepEqual([r.before.coverage.complete,r.now.coverage.complete,r.now.pending.length,r.now.ignored],[2,2,2,0])
  assert.deepEqual([r.total.start,r.total.fixed,r.total.end,r.now.originalBookProfit],[395,395,400,393])
  assert.deepEqual(r.total.amount,{enter:400,leave:-400,edit:0,share:0,policy:-2,exclude:7})
  assert.deepEqual(r.stores.map(s=>s.amount.share),[3,-1,-2])
  assert.equal(r.now.canConfirm,false)
})
