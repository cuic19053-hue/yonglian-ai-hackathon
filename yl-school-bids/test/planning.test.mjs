import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

test('按截标日倒排，不假设人员可提前开工或压缩日历天，过期项目仍保留',()=>{
  const s=B.seed(),original=structuredClone(s)
  const plan=B.workPlan(s,'2026-12-17')
  assert.deepEqual(plan.map(x=>x.b.id),['B3','B1','B2'])
  assert.deepEqual(plan.map(x=>x.left),[4,6,8])
  assert.deepEqual(plan[1].options,[])
  assert.deepEqual(plan[2].options,[{owner:'方宁',start:'2026-12-21',end:'2026-12-25',slack:0}])
  assert.deepEqual(s,original)
  assert.deepEqual(B.workPlan(s,'2026-12-22').map(x=>x.b.id),['B1','B2','B3'])
  assert.throws(()=>B.workPlan(s,'2026-02-29'),/排查日/)
  const slot=plan[2].options[0]
  Object.assign(s.bids[1],slot)
  assert.equal(B.conflicts(s,s.bids[0]).length,0)
  assert.ok(B.workPlan(s,'2026-12-17')[1].missing.some(d=>d.name==='食品经营许可证'&&d.status==='已过期'))
})
test('跨闰日和嵌套区间按首尾占用跳过，能找到完整单日窗口',()=>{
  const s=B.seed()
  const make=(id,start,end,due=end)=>B.createBid(id,id,'S1','  林晓  ',start,end,due)
  const b=make('B4','2028-02-28','2028-02-28','2028-03-03')
  s.bids=[b,make('B5','2028-02-27','2028-02-29'),make('B6','2028-02-28','2028-02-28'),make('B7','2028-03-02','2028-03-03')]
  assert.deepEqual(B.scheduleOptions(s,b,'2028-02-27'),[{owner:'林晓',start:'2028-03-01',end:'2028-03-01',slack:2}])
  b.end='2028-02-29'
  assert.deepEqual(B.scheduleOptions(s,b,'2028-02-27'),[])
})
