import test from 'node:test'
import assert from 'node:assert/strict'
import '../hotel.js'
import '../handoff-data.js'
const H=globalThis.Hotel
const count=(db,p={})=>H.countKitchen(db,{i:6,party:'听雨厅',opening:0,remaining:1,waste:1,who:'甲',note:'盘存凭据',...p})
const trace=db=>H.trace(db,6)

test('厨房期初、余料、报损分别显式填写，单处清点不能外推全部，仓库缺口不变',()=>{
  const db=H.seed(),initial=structuredClone(db)
  for(const p of [{opening:''},{remaining:null},{waste:' '},{note:''},{waste:-1},{remaining:20},{waste:1.6}])
    assert.throws(()=>count(db,p))
  assert.deepEqual(db,initial)
  count(db)
  const t=trace(db)
  assert.deepEqual([t.kitchenUsed,t.kitchenDiff,t.stockDiff,t.issuedDiff,t.diff],[null,null,1,2,3])
  assert.deepEqual(t.uncounted.map(r=>r.party),['云水厅'])
  const row=t.destinations[0]
  assert.deepEqual([row.kitchen.used,row.kitchen.waste,row.kitchenDiff,row.diff],[18,1,0,2])
  count(db,{party:'云水厅',waste:0,remaining:0})
  assert.equal(trace(db).kitchenUsed,34)
  assert.equal(trace(db).kitchenDiff,0)
  assert.deepEqual(H.stock(db,6),H.stock(initial,6))
  assert.match(H.handoffRows(db).find(r=>r.key.includes('鲜鲍鱼')).evidence,/报损 1/)
})
test('新增销售只更新理论；退料审核只让本去向和仓库待盘；历史清点仍可查',()=>{
  const db=H.seed()
  count(db)
  count(db,{party:'云水厅',waste:0,remaining:0})
  const key=trace(db).key
  H.sale(db,{party:'听雨厅',dish:'鲍鱼一品盅',qty:1,who:'乙'})
  assert.notEqual(trace(db).key,key)
  assert.equal(trace(db).kitchenDiff,-1)
  const code=H.submitReturn(db,{against:'LL-001',shift:'晚班',who:'甲',quantities:{1:1},note:'退料1'})
  assert.equal(trace(db).kitchenUsed,34)
  H.reviewDoc(db,{code,who:'丙',pass:true})
  const t=trace(db)
  assert.equal(t.actual,null)
  assert.equal(t.kitchenUsed,null)
  assert.deepEqual(t.uncounted.map(d=>d.party),['听雨厅'])
  assert.equal(t.destinations[0].lastKitchen.used,18)
  assert.equal(t.destinations[1].kitchen.used,16)
  assert.match(H.csv(H.report(db)),/历史.*盘存凭据/)
})
test('独立称重样例，0.8 千克配方，销售更正、再次撤销不改库存不重复入账',()=>{
  const db=H.seed(),prior=H.stock(db,7)
  count(db,{i:7,opening:'0.125',remaining:'0.1',waste:'0.025'})
  const t=H.trace(db,7)
  assert.equal(t.destinations[0].kitchenDiff,0)
  const id=t.destinations[0].sales[0].id
  const correct=(correctionOf,qty,reason)=>H.sale(db,{correctionOf,dish:'清蒸东星斑',party:'听雨厅',qty,who:'乙',reason})
  assert.throws(()=>correct(id,2),/原因/)
  correct(id,2,'错记一份')
  assert.equal(H.trace(db,7).expected,3.2)
  assert.throws(()=>correct(id,1,'重复更正'),/当前有效/)
  correct(db.sales.at(-1).id,0,'应撤销')
  const now=H.trace(db,7)
  assert.equal(now.expected,1.6)
  assert.equal(now.actual,t.actual)
  assert.equal(now.destinations[0].kitchenDiff,2.4)
  assert.deepEqual(H.stock(db,7),prior)
  assert.match(H.csv(H.report(db)),/被更正/)
})

