import test from 'node:test'
import assert from 'node:assert/strict'
import '../hotel.js'
import '../handoff-data.js'

const H=globalThis.Hotel
const proof=(db,ref)=>H.handoffProof(db,ref).join('\n')

test('单品凭据能复算账实与理论，不附同单其他食材或单价',()=>{
  const db=H.seed(),before=structuredClone(db)
  const t=proof(db,{kind:'food',i:6})
  assert.match(t,/期初 12 .* 净领 36 = 账存 24/)
  assert.match(t,/仓库推算流出 37 .* 配方理论 34 .* 流出减理论 3/)
  for(const token of ['SH-001','LL-001','LL-002','鲍鱼 48 只','3 份 × 6 = 18只','16 份 × 1 = 16只','厨房待盘'])
    assert.ok(t.includes(token),token)
  assert.doesNotMatch(t,/东星斑|海参|牙具|工资/)
  for(const row of H.handoffRows(db).filter(r=>r.ref)){
    const detail=proof(db,row.ref)
    assert.ok(detail.length)
    assert.doesNotMatch(detail,/undefined|null|NaN|¥/)
  }
  assert.deepEqual(db,before)
})

test('部分退料、销售撤销和厨房报损在各自的来源下列明，旧实盘不代入',()=>{
  const db=H.seed()
  const code=H.submitReturn(db,{against:'LL-001',who:'甲',shift:'夜班',note:'交接 J9',quantities:{1:2,2:0.2}})
  H.reviewDoc(db,{code,who:'乙',pass:true})
  H.countKitchen(db,{i:6,party:'听雨厅',opening:2,remaining:1,waste:1,note:'厨房簿 12',who:'丙'})
  const old=H.activeSales(db,6)[0]
  H.sale(db,{party:old.party,dish:old.dish,qty:0,who:'丁',correctionOf:old.id,reason:'错录撤销'})
  const t=proof(db,{kind:'food',i:6})
  for(const token of ['TL-001','原行 #1','本次退 2只','夜班','交接 J9','仓库待盘','余料 1 − 报损 1 = 推算用量 18','厨房簿 12','错录撤销'])
    assert.ok(t.includes(token),token)
  assert.doesNotMatch(t,/本次退 0.2|东星斑|实盘 #21/)
  assert.match(proof(db,{kind:'doc',code}),/本次退 0.2千克/)
})

test('核准、去重、别名原行和旧跟进可分别导出，食品凭据只跟对应品名',()=>{
  const db=H.seed()
  db.reports[2]='品名 数量 单位\n大连鲍鱼 18 只\n\n鲜鲍 18 只\n红东星斑 2 千克'
  const code=H.queue(db,{who:'甲',confirmDuplicates:true})
  const order=db.orders.at(-1)
  H.reviewOrder(db,{code,who:'乙',pass:true,quantities:Object.fromEntries(order.items.map(p=>[p.i,p.qty]))})
  const doc=H.submitDoc(db,{...H.receiptDraft(db,code),party:'新供应商',raw:'鲜鲍 5 只\n东星斑 1 千克'})
  H.reviewDoc(db,{code:doc,who:'主管',pass:true})
  const t=proof(db,{kind:'food',i:6})
  assert.match(t,/CG-001 .*核准 30只/)
  assert.match(t,/海鲜岗 #4 .*鲜鲍 18 只 .*重复未计/)
  assert.doesNotMatch(t,/红东星斑|凉菜岗/)
  const all=proof(db,{kind:'order',code})
  assert.match(all,/海鲜岗 #5 .*红东星斑/)
  assert.match(all,/净收 5/)
  const key='room-'+H.balance(db,'3楼',0).current.id
  H.explain(db,{key,subject:'3楼牙具',status:'待跟进',owner:'客房',who:'甲',note:'再看清单 18'})
  H.register(db,{floor:'3楼',i:0,qty:44,kind:'盘点',who:'乙'})
  assert.match(proof(db,{kind:'review',key}),/实盘 42 .*差异 -2[\s\S]*再看清单 18/)
})
