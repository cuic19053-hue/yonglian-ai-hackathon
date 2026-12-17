import assert from 'node:assert/strict'
import test from 'node:test'
import '../hotel.js'
import '../handoff-data.js'
const H=globalThis.Hotel
const line=(db,i,value)=>({value,version:H.sheetVersion(db,'4楼',i)})
test('整层实盘先核全表再登记，空白不覆盖，零保留，一张单据能追到多个盘点流水',()=>{
  const db=H.seed()
  const before=H.goods.map(g=>H.stock(db,g.i))
  db.floorDrafts={'4楼':{who:'许文静',lines:{0:line(db,0,'0'),1:line(db,1,''),2:line(db,2,'2.5')}}}
  const original=structuredClone(db)
  assert.throws(()=>H.countFloor(db,'4楼'),/整数/)
  assert.deepEqual(db,original)
  db.floorDrafts['4楼'].lines[2]=line(db,2,'21')
  const sheet=H.prepareSheet(db,'4楼')
  assert.equal(sheet.entries.length,2)
  H.countFloor(db,'4楼')
  assert.equal(H.balance(db,'4楼',0).actual,0)
  assert.equal(H.balance(db,'4楼',1).actual,null)
  assert.equal(H.balance(db,'4楼',2).diff,-1)
  assert.equal(db.room.filter(r=>r.sheet===sheet.code).length,2)
  assert.deepEqual(H.goods.map(g=>H.stock(db,g.i)),before)
  assert.deepEqual(db.floorDrafts,{})
  assert.match(H.csv(H.report(db)),new RegExp(sheet.code))
})
test('草稿期间即使一领一退账面未变，旧实盘仍需重填，不影响同层其他物品',()=>{
  const db=H.seed()
  db.floorDrafts={'4楼':{who:'许文静',lines:{0:line(db,0,'19'),1:line(db,1,'36')}}}
  for(const kind of ['预领','退回'])H.register(db,{floor:'4楼',i:0,who:'甲',kind,qty:3})
  assert.equal(H.balance(db,'4楼',0).book,20)
  assert.deepEqual(H.sheetRows(db,'4楼').slice(0,2).map(r=>r.changed),[true,false])
  assert.throws(()=>H.countFloor(db,'4楼'),/重盘/)
  assert.match(H.handoffRows(db).find(r=>r.key.includes('整层草稿')).evidence,/须重盘/)
  db.floorDrafts['4楼'].lines[0]=line(db,0,'20')
  H.countFloor(db,'4楼')
  assert.equal(H.balance(db,'4楼',1).diff,0)
})
const receive=(db,opts)=>H.receive(db,{code:'BC-001',who:'验收',ok:2,damaged:0,...opts})
const verify=b=>{
  const r=H.batchInfo(b)
  assert.equal(b.qty,r.ok+r.damaged+r.left+b.loss)
  assert.ok(r.left>=0)
  return [r.ok,r.damaged,b.loss,r.left]
}
test('分批回单防重，更正已结短少后恢复待回，历史不重复计数',()=>{
  const db=H.seed(),b=db.laundry[0]
  receive(db,{damaged:1,receipt:'X1',note:'破损'})
  assert.deepEqual(verify(b),[38,1,0,3])
  assert.throws(()=>receive(db,{receipt:'x１'}),/回单号已登记/)
  const older=b.returns.at(-1).id
  receive(db,{close:true,note:'少一',receipt:'X2'})
  assert.deepEqual(verify(b),[40,1,1,0])
  const correctionOf=b.returns.at(-1).id
  const prev=structuredClone(db)
  assert.throws(()=>receive(db,{correctionOf:older}),/最近/)
  assert.throws(()=>receive(db,{correctionOf}),/更正说明/)
  assert.throws(()=>receive(db,{correctionOf,ok:4,note:'超收'}),/超过/)
  assert.deepEqual(db,prev)
  receive(db,{correctionOf,receipt:'X2',note:'还有一件在途'})
  assert.deepEqual(verify(b),[40,1,0,1])
  assert.equal(H.activeReturns(b).length,3)
  assert.equal(b.returns.length,4)
  receive(db,{ok:1,receipt:'X3'})
  assert.deepEqual(verify(b),[41,1,0,0])
  assert.ok(H.report(db).some(r=>r.includes('X2')&&r.includes('被更正')))
})
test('v1 批次只有批次级短少，首次更正不丢历史',()=>{
  const db=H.seed(),b=db.laundry[1]
  const old=b.returns[0]
  delete old.loss
  delete old.receipt
  delete old.correctionOf
  receive(db,{code:'BC-002',ok:49,damaged:1,correctionOf:old.id,note:'复核收全'})
  assert.equal(old.loss,1)
  assert.deepEqual(verify(b),[49,1,0,0])
})
test('实做冲突不占房，区分他人代做与无人登记；更正后归属和金额同步',()=>{
  const db=H.seed(),who='林晓梅'
  db.workDrafts={[who]:{raw:'301 401',rate:12}}
  assert.throws(()=>H.saveWork(db,{who,...db.workDrafts[who]}),/许文静/)
  assert.equal(db.work.length,2)
  assert.ok(H.coverage(db,who).unclaimed.includes('301'))
  H.saveWork(db,{who,raw:'３０１ 302 404',rate:12,acceptExtra:true})
  assert.equal(db.work.at(-1).pay,36)
  assert.equal(db.workDrafts[who],undefined)
  assert.deepEqual(H.coverage(db,'许文静').byOthers,['404 林晓梅'])
  assert.ok(!H.coverage(db,'许文静').unclaimed.includes('404'))
  H.saveWork(db,{who,raw:'301 302',rate:12})
  assert.equal(db.work.at(-1).pay,24)
  assert.ok(H.coverage(db,'许文静').unclaimed.includes('404'))
  assert.ok(db.events.some(e=>e.raw==='３０１ 302 404'))
})

