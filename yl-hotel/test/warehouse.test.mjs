import assert from 'node:assert/strict'
import test from 'node:test'
import '../hotel.js'
import '../handoff-data.js'
const H=globalThis.Hotel
const make=(db,p={})=>H.submitDoc(db,{type:'送货',who:'仓管 01',party:'晨光',code:'SH-R1',raw:'牙具 5 套\n拖鞋 7 双\n矿泉水 8 瓶',...p})
const approve=(db,code)=>H.reviewDoc(db,{code,who:'主管',pass:true})
const stock=db=>[0,2,1].map(i=>H.stock(db,i).now)
test('供应商原单号限制同一来货，驳回不占号，更正强制新单、保留前单',()=>{
  const db=H.seed()
  const code=make(db,{sourceNo:'S-１１ '})
  assert.throws(()=>make(db,{code:'S-2',sourceNo:'s-11',party:'晨 光',raw:'矿泉水 8 瓶'}),/原单号/)
  assert.throws(()=>approve(db,'S-2'),/不存在/)
  assert.throws(()=>H.reviewDoc(db,{code,who:'仓管０１',pass:true}),/分开/)
  H.reviewDoc(db,{code,who:'主管',pass:false,reason:'改为4套'})
  assert.deepEqual(stock(db),[334,188,438])
  assert.ok(H.handoffRows(db).some(r=>r.key.includes('已驳回')))
  const draft=H.retryDraft(db,code)
  draft.raw=H.correctLine(draft.raw,1,'牙具 4 套')
  const newCode=make(db,draft)
  assert.equal(db.docs.at(-1).retryOf,code)
  assert.equal(db.docs.at(-1).originalRaw,db.docs.at(-2).raw)
  assert.throws(()=>H.retryDraft(db,code),/重提/)
  approve(db,newCode)
  assert.deepEqual(stock(db),[338,195,446])
  assert.throws(()=>make(db,{code:'SH-R3',sourceNo:'S-11',repeatReason:'已检查'}),/原单号/)
  make(db,{code:'SH-R4',sourceNo:'S-11',party:'另一家'})
  assert.deepEqual(stock(db),[338,195,446])
})
test('乱序、别名、拆行重传提示；两次真实同量需说明；后单不锁前单审核',()=>{
  const db=H.blank()
  const code=make(db)
  const p={code:'B',raw:'纯净水 8 瓶\n牙刷套装 4 套\n牙具 1 套\n一次性拖鞋 7 双'}
  assert.throws(()=>make(db,p),/数量相同/)
  make(db,{...p,repeatReason:'核对另一车次'})
  approve(db,code)
  assert.equal(H.stock(db,0).now,365)
  approve(db,'B')
  assert.equal(H.stock(db,0).now,370)
  assert.match(H.csv(H.report(db)),/核对另一车次/)
})
test('只改指定行，含首空行、CRLF、原始品名和修正后内容',()=>{
  const db=H.blank(),originalRaw='\r\n品名 数量 单位\r\n牙? 1 套\r\n矿泉水 5 瓶'
  const raw=H.correctLine(originalRaw,3,'牙具 1 套')
  assert.equal(raw,originalRaw.replace('牙?','牙具'))
  assert.throws(()=>H.correctLine(originalRaw,3,'鲍鱼 2 份'),/核对/)
  assert.throws(()=>H.correctLine(originalRaw,0,'矿泉水 5 瓶'),/不存在/)
  assert.throws(()=>H.correctLine(originalRaw,3,'牙具 5 套\n牙具 8 套'),/核对/)
  make(db,{raw,originalRaw})
  const csv=H.csv(H.report(db))
  assert.match(csv,/"SH-R1","3","牙\? 1 套"/)
  assert.equal(db.docs[0].items[0].sources[0].line,3)
  assert.equal(H.stock(db,0).now,360)
})
test('报菜人工纠正原文经退回、重提可查，岗位不会串行',()=>{
  const db=H.seed()
  db.reportOriginals={2:'\n鲍? 18 只'}
  db.reports[2]=H.correctLine(db.reportOriginals[2],2,'鲜鲍鱼 18 只')
  const queue=()=>H.queue(db,{who:'甲',confirmDuplicates:true})
  const code=queue()
  assert.deepEqual(db.reportOriginals,{})
  H.reviewOrder(db,{code,who:'乙',pass:false,reason:'核对'})
  assert.equal(db.reportOriginals[2],'\n鲍? 18 只')
  queue()
  assert.match(H.csv(H.purchaseRows(db.orders.at(-1))),/"核对前","海鲜","2","鲍\? 18 只"/)
})


test('中心仓按批准顺序滚存，驳回、待审、盘点不记账，楼层单只出现一次',()=>{
  const db=H.seed()
  const first=make(db,{code:'FIRST',raw:'牙具 2 套',sourceNo:'A-101'})
  const second=make(db,{code:'NEXT',raw:'牙具 3 套'})
  make(db,{code:'LATER',raw:'牙具 40 套'})
  make(db,{code:'IGNORE',raw:'牙具 11 套'})
  H.reviewDoc(db,{code:'IGNORE',who:'主管',pass:false,reason:'漏料'})
  approve(db,second)
  approve(db,first)
  const floor=make(db,{type:'领料',code:'F',party:'4楼',raw:'牙具 10 套\n\n牙刷套装 1 套'})
  approve(db,floor)
  H.register(db,{i:0,floor:'4楼',kind:'盘点',who:'楼层',qty:29})
  approve(db,H.submitReturn(db,{against:floor,shift:'晚班',note:'退回',who:'甲',quantities:{3:1}}))
  const trail=H.stockTrail(db,0)
  assert.deepEqual(trail.map(r=>r.balance),[330,334,337,339,328,329])
  assert.deepEqual(trail.map(r=>r.type),['预领','退回','送货','送货','领料','退料'])
  assert.equal(trail.at(-1).sources[0].originLine,3)
  assert.equal(trail.at(-1).balance,H.stock(db,0).now)
  assert.deepEqual(H.findDocs(db,'Ａ-１０１').map(d=>d.code),['FIRST'])
  assert.deepEqual(H.findDocs(db,'牙刷套装','待审核').map(d=>d.code),['LATER'])
  assert.equal(H.findDocs(db,'4楼','已通过').length,2)
})
test('合成忙班 120 次收发，逐笔结存与独立算式、实际库存一致',()=>{
  const db=H.blank()
  let expected=3500
  for(let n=0;n<120;n++){
    const incoming=n%3===0
    const qty=11+n%19
    const p={type:incoming?'送货':'领料',code:'D'+n,party:'去向'+n,raw:'东星斑 '+(qty/1000)+' kg'}
    make(db,p)
    if(n%7===0)continue
    approve(db,p.code)
    expected+=incoming?qty:-qty
    if(n%5===0){
      approve(db,H.submitReturn(db,{against:p.code,shift:'复核',who:'甲',note:'原行退回',quantities:{1:'0.005'}}))
      expected+=incoming?-5:5
    }
  }
  assert.equal(H.stock(db,7).now,expected/1000)
  const rows=H.stockTrail(db,7)
  assert.equal(rows.at(-1).balance,expected/1000)
  let prior=3.5
  for(const r of rows){
    assert.equal(r.before,prior)
    assert.equal(H.round(prior+r.change),r.balance)
    prior=r.balance
  }
})

