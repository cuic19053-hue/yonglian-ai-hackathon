import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

test('同一学校两个月的 200 项合计与逐品毛利归因相等，分项以分守恒',()=>{
  const s=B.seed()
  const report=()=>B.monthComparison(s,'S1','2026-12','2027-01')
  assert.deepEqual(report().total,{price:-155014,cost:127495,qty:0,profit:-27519})
  s.month='2027-01'
  B.adjust(s,'YR-001','6.29',400,'5.99')
  const d=report()
  assert.equal(d.lines.length,200)
  assert.deepEqual(d.total,{price:-115214,cost:59255,qty:-52440,profit:-108399})
  assert.deepEqual([d.after.revenue,d.after.cost,d.after.profit,d.after.low],[56054481,44081227,11973254,13])
  const item=d.lines.find(r=>r.id==='YR-001')
  assert.deepEqual([item.price,item.cost,item.qty,item.profit],[14000,-47600,-52440,-86040])
  for(const {a,b,price,cost,qty} of d.lines){
    assert.equal(price+cost+qty,(b.price-b.cost)*b.qty-(a.price-a.cost)*a.qty)
  }
  assert.equal(d.total.profit,d.after.profit-d.before.profit)
  assert.equal(B.monthCSV(d).split('\r\n').length,206)
  assert.match(B.monthCSV(d),/内部模拟测算/)
})
test('移出、空月、反向核对和不同学校均可计算，拒绝无效比较条件',()=>{
  const s=B.seed()
  const other=B.monthComparison(s,'S2','2026-11','2026-12')
  s.pricing[s.month]={S1:Object.fromEntries(B.catalog.map(r=>[r.id,{qty:0}]))}
  const d=B.monthComparison(s,'S1','2026-11',s.month)
  assert.equal(d.after.margin,null)
  assert.equal(d.after.low,0)
  assert.equal(d.total.profit,-d.before.profit)
  assert.equal(d.total.price,0)
  assert.equal(d.total.cost,0)
  assert.equal(B.monthComparison(s,'S1',s.month,'2026-11').total.profit,-d.total.profit)
  assert.deepEqual(B.monthComparison(s,'S2','2026-11','2026-12'),other)
  for(const m of [s.month,'2026-13','bad','2026-1','2019-12']){
    assert.throws(()=>B.monthComparison(s,'S1',m,s.month),/月份/)
  }
})
