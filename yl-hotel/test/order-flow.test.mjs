import test from 'node:test'
import assert from 'node:assert/strict'
import '../hotel.js'
import '../handoff-data.js'
const H=globalThis.Hotel
const submitOrder=db=>H.queue(db,{who:'甲',confirmDuplicates:true})
const approveOrder=(db,code)=>{
  const quantities=Object.fromEntries(db.orders.at(-1).items.map(p=>[p.i,p.qty]))
  H.reviewOrder(db,{code,who:'乙',quantities:{...quantities,6:26,7:0},pass:true,reason:'剩余备货'})
}
const review=(db,code,reason)=>H.reviewDoc(db,{code,who:'仓库复核',pass:true,reason})
const row=(db,code)=>H.orderBalance(db,code).find(p=>p.i===6)
test('实收数量不能把标点当分列，错误行整张阻止，手工纸单仍可逗号分隔',()=>{
  const db=H.seed(),orderCode=submitOrder(db)
  approveOrder(db,orderCode)
  const draft={...H.receiptDraft(db,orderCode),party:'合成收货'}
  const before=structuredClone(db)
  for(const value of ['2,','2*','1:','2×','2、','２，','2e','1.1']){
    const d={...draft,raw:H.receiptRaw(db,orderCode,{6:value,15:'2.3'})}
    assert.equal(H.parseDoc(d).errors.length,1)
    assert.throws(()=>H.submitDoc(db,d),/错误行/)
    assert.deepEqual(db,before)
    assert.match(H.handoffRows({...db,docDrafts:{送货:d}}).find(r=>r.key.includes('送货草稿')).evidence,/错误 1 行/)
  }
  assert.equal(H.parseDoc({raw:'鲜鲍鱼,2,只'}).valid[0].qty,2)
  H.submitDoc(db,{...draft,raw:H.receiptRaw(db,orderCode,{6:'２',15:'2.3'})})
  assert.equal(row(db,orderCode).pending,2)
})
test('核准量与实收分开，只收填过的行；待审不入账，审核与退货保持采购来源',()=>{
  const db=H.seed(),code=submitOrder(db)
  const start=H.stock(db,6)
  assert.throws(()=>H.receiptDraft(db,code),/复核通过/)
  approveOrder(db,code)
  const d=H.receiptDraft(db,code)
  assert.deepEqual(d.amounts,{})
  assert.deepEqual(H.stock(db,6),start)
  assert.throws(()=>H.submitDoc(db,{...d,party:'供货',raw:'东星斑 1 千克'}),/未核准/)
  const raw=H.receiptRaw(db,code,{6:3,7:'',11:''})
  assert.equal(raw,'鲜鲍鱼 3 只')
  H.submitDoc(db,{...d,raw,party:'供货'})
  assert.deepEqual(H.stock(db,6),start)
  assert.equal(row(db,code).pending,3)
  review(db,d.code)
  assert.equal(row(db,code).left,23)
  assert.equal(H.stock(db,6).now,start.now+3)
  const ret=H.submitReturn(db,{against:d.code,quantities:{1:2},who:'仓管',note:'质量退货',shift:'晚班'})
  review(db,ret)
  const r=row(db,code)
  assert.deepEqual([r.received,r.returned,r.left],[1,2,25])
  assert.deepEqual(r.codes,[d.code,ret])
  assert.deepEqual(r.sources.map(s=>[s.post,s.line]),[['海鲜',1],['宴会',1]])
  assert.match(H.csv(H.report(db)),/海鲜 #1、宴会 #1/)
})
test('两个收货员分批录入，审核时重新提示超核准，须单独说明',()=>{
  const db=H.seed(),code=submitOrder(db)
  approveOrder(db,code)
  const a=H.submitDoc(db,{...H.receiptDraft(db,code),raw:'鲍鱼 24 只',party:'甲'})
  const b=H.submitDoc(db,{...H.receiptDraft(db,code),raw:'大连鲍鱼 4 只',party:'乙'})
  review(db,a)
  assert.throws(()=>review(db,b),/超核准 2只/)
  assert.equal(row(db,code).received,24)
  review(db,b,'主管已复核多送2只')
  assert.equal(row(db,code).left,-2)
  assert.equal(H.handoffRows(db).find(r=>r.key.includes('收货核对')).level,1)
})


test('同岗同量可核对为另笔，保留行号与依据，退回后可重选；其他重复仍要确认',()=>{
  const db=H.seed()
  db.reports[1]+='\n青瓜 4 公斤'
  const raw=db.reports[1]
  const select={k:1,line:3,reason:'另桌清单 018'}
  assert.throws(()=>H.separateLine(db,{...select,reason:''}),/独立需求依据/)
  assert.throws(()=>H.separateLine(db,{...select,line:1}),/该行已变化/)
  H.separateLine(db,select)
  const merged=H.combine(db.reports,db.separateLines)
  assert.equal(merged.items.find(r=>r.i===15).qty,8)
  assert.equal(merged.duplicates.length,1)
  assert.equal(merged.duplicates[0].line,4)
  assert.throws(()=>H.queue(db,{who:'汇总'}),/重复行/)
  const code=submitOrder(db)
  const item=db.orders[0].items.find(p=>p.i===15)
  assert.deepEqual(item.sources.map(s=>s.line),[1,3,4])
  assert.equal(item.sources[1].evidence,'另桌清单 018')
  assert.match(H.csv(H.purchaseRows(db.orders[0])),/独立需求 · 另桌清单 018/)
  H.reviewOrder(db,{code,who:'乙',pass:false,reason:'再核实'})
  assert.equal(db.reports[1],raw)
  assert.equal(H.combine(db.reports,db.separateLines).separate.length,1)
  H.separateLine(db,{...select,undo:true})
  assert.equal(H.combine(db.reports,db.separateLines).items.find(p=>p.i===15).qty,4)
})
test('岗位原文变更或首行插入不沿用旧判断，其他岗位相同食材不受影响',()=>{
  const db=H.seed()
  db.reports[0]='黄瓜 4 千克'
  H.separateLine(db,{k:1,line:3,reason:'已核对'})
  assert.equal(H.combine(db.reports,db.separateLines).items.find(p=>p.i===15).qty,12)
  db.reports[1]='\n'+db.reports[1]
  const c=H.combine(db.reports,db.separateLines)
  assert.equal(c.items.find(p=>p.i===15).qty,8)
  assert.equal(c.duplicates[0].line,4)
})

