import test from 'node:test'
import assert from 'node:assert/strict'
import '../hotel.js'
import '../handoff-data.js'

const H=globalThis.Hotel
const find=(db,term)=>H.handoffRows(db).find(r=>r.key.includes(term))
const move=(db,kind,qty)=>H.register(db,{floor:'3楼',i:0,kind,qty,who:'甲'})
const submit=(db,code,raw,party)=>H.submitDoc(db,{type:'领料',code,raw,party,who:'仓管'})
const approve=(db,code)=>H.reviewDoc(db,{code,who:'主管',pass:true})
test('六岗齐备仍提醒未提交，填无需求和表头空行不能混为一谈',()=>{
  const db=H.seed(),posts=()=>H.handoffRows(db).filter(r=>r.group.endsWith('报菜'))
  db.reports[1]='黄瓜 4 千克'
  const [ready]=posts()
  assert.match(ready.key,/六岗已齐 · 未提交/)
  assert.equal(ready.level,2)
  assert.match(ready.evidence,/10 种.*黄瓜 4千克/)
  assert.equal(ready.ref.kind,'posts')
  assert.equal(db.orders.length,0)
  const code=H.queue(db,{who:'汇总人'})
  assert.deepEqual(posts().map(r=>r.key),[code+' · 待复核'])
  H.reviewOrder(db,{code,who:'复核人',pass:false,reason:'核对原文'})
  assert.match(posts()[0].evidence,/退回 核对原文/)
  const empty=H.blank()
  empty.reports.fill('无需求')
  assert.equal(find(empty,'六岗均无需求').level,3)
  assert.throws(()=>H.queue(empty,{who:'汇总人'}),/至少保留/)
  empty.reports[2]='品名 数量 单位\n\n'
  assert.match(find(empty,'六岗').evidence,/未填 海鲜/)
  assert.equal(find(empty,'六岗均无需求'),undefined)
})
test('人工修正前的草稿可从综合台账按实际行号查回，提交后由采购单保留',()=>{
  const db=H.seed()
  db.reportOriginals={2:'\n鲍? 18 只'}
  assert.ok(H.report(db).some(row=>row[0]==='草稿核对前'&&row[1]==='海鲜'&&row[2]===2&&row[3]==='鲍? 18 只'))
  H.queue(db,{who:'甲',confirmDuplicates:true})
  assert.ok(!H.report(db).some(row=>row[0]==='草稿核对前'))
  assert.ok(H.purchaseRows(db.orders[0]).some(row=>row[0]==='核对前'&&row[1]==='海鲜'&&row[2]===2&&row[3]==='鲍? 18 只'))
})
test('核查不抹掉差额，领退后仍能逐笔解释上次实盘，复盘只比较同楼同品',()=>{
  const db=H.seed(),tooth='3楼 · 牙具'
  const id=H.balance(db,'3楼',0).current.id
  H.explain(db,{key:'room-'+id,subject:'牙具',who:'主管',note:'待回查'})
  assert.match(find(db,tooth).evidence,/差异 -2.*待回查/)
  move(db,'预领',10)
  move(db,'退回',2)
  const pending=find(db,tooth)
  assert.match(pending.evidence,/52.*待盘.*44.*42.*-2.*净变动 \+8.*预领10.*退回2/)
  assert.equal(H.floorTrail(db,'3楼',0).actual,null)
  move(db,'盘点',50)
  const trail=H.floorTrail(JSON.parse(JSON.stringify(db)),'3楼',0)
  assert.equal(trail.previous.delta,0)
  assert.equal(trail.previous.review,undefined)
  assert.deepEqual(trail.entries.map(e=>e.book),[48,44,44,54,52,52])
  assert.equal(find(db,tooth).level,1)
  move(db,'盘点',52)
  assert.equal(find(db,tooth),undefined)
  assert.equal(H.floorTrail(db,'3楼',0).previous.delta,2)
  assert.match(H.csv(H.report(db)),/楼层凭据[\s\S]*待回查/)
})
test('独立样例：4楼两行别名领料审核一次，保留源行，实盘零有效',()=>{
  const db=H.blank()
  submit(db,'F-1','品名 数量 单位\n纯净水 4 瓶\n\n矿泉水 2 瓶','4楼')
  assert.equal(H.floorTrail(db,'4楼',1).entries.length,0)
  approve(db,'F-1')
  const t=H.floorTrail(db,'4楼',1)
  assert.equal(t.book,42)
  assert.deepEqual(t.entries[0].sources.map(s=>s.line),[2,4])
  H.register(db,{floor:'4楼',kind:'盘点',qty:0,i:1,who:'乙'})
  assert.match(find(db,'4楼 · 矿泉水').evidence,/实盘 0，差异 -42/)
})
test('六岗提交和通过不再虚报全缺，退回及下一批保留岗位提示',()=>{
  const db=H.seed()
  assert.match(find(db,'六岗').evidence,/凉菜岗 #3/)
  const code=H.queue(db,{who:'甲',confirmDuplicates:true})
  assert.equal(find(db,'六岗'),undefined)
  assert.match(find(db,code).key,/待复核/)
  H.reviewOrder(db,{code,who:'乙',pass:false,reason:'重填'})
  assert.match(find(db,'六岗').evidence,/重填/)
  const again=H.queue(db,{who:'甲',confirmDuplicates:true})
  H.reviewOrder(db,{code:again,who:'乙',pass:true,quantities:Object.fromEntries(db.orders.at(-1).items.map(p=>[p.i,p.qty]))})
  assert.equal(find(db,'六岗'),undefined)
  db.reports[0]='无需求'
  assert.match(find(db,'六岗').evidence,/未填 凉菜/)
})
test('总计为零也保留相反去向、单号和菜品，复核不消项，待盘不写零',()=>{
  const db=H.seed()
  submit(db,'LL-003','鲍鱼 2 只','露台')
  approve(db,'LL-003')
  assert.match(find(db,'鲜鲍鱼').evidence,/待盘/)
  H.countFood(db,{i:6,qty:22,who:'乙'})
  H.sale(db,{party:'听雨厅',dish:'鲍鱼一品盅',qty:4,who:'丙'})
  const t=H.trace(db,6)
  assert.equal(t.diff,0)
  assert.deepEqual(t.exceptions.map(r=>r.diff),[-2,2])
  assert.match(find(db,'鲜鲍鱼').evidence,/听雨厅 -2.*LL-001.*一品盅.*露台 \+2.*LL-003/)
  H.explain(db,{key:t.key,who:'主管',note:'核对中',subject:'鲜鲍鱼'})
  assert.match(find(db,'鲜鲍鱼').evidence,/核对中/)
  H.sale(db,{party:'露台',dish:'鲍鱼一品盅',qty:2,who:'丙'})
  assert.equal(find(db,'鲜鲍鱼').level,1)
})


test('原盘待回查在复盘后独立保留，凭据补齐才可核实，后续差异不沿用',()=>{
  const db=H.seed(),key='room-'+H.balance(db,'3楼',0).current.id
  const p={key,subject:'3楼牙具',who:'甲',note:'询问交接人',status:'待跟进',owner:'客房主管'}
  assert.throws(()=>H.explain(db,{...p,owner:' '}),/跟进岗位/)
  H.explain(db,p)
  assert.equal(find(db,'3楼 · 牙具').level,1)
  move(db,'盘点',44)
  assert.match(find(db,'旧凭据待跟进').evidence,/客房主管/)
  move(db,'盘点',43)
  assert.throws(()=>H.explain(db,{...p,status:'已核实'}),/凭据/)
  H.explain(db,{...p,status:'已核实',who:'乙',proof:'复查单9',note:'确认原差额'})
  assert.equal(find(db,'旧凭据待跟进'),undefined)
  assert.equal(find(db,'3楼 · 牙具').level,1)
  assert.equal(H.balance(db,'3楼',0).diff,-1)
  assert.equal(db.notes.length,2)
  assert.equal(db.notes[0].facts,db.notes[1].facts)
  assert.match(H.latestReview(db,key).facts,/44.*42.*-2/)
})
test('销售信息变化后，旧核查留存原菜品和包厢；早期只有说明的记录也可补证',()=>{
  const db=H.seed(),key=H.trace(db,6).key
  const p={key,subject:'鲜鲍鱼',who:'复核人',note:'核菜谱',status:'待跟进',owner:'厨师长'}
  H.explain(db,p)
  H.sale(db,{party:'听雨厅',dish:'鲍鱼一品盅',qty:2,who:'乙'})
  const old=H.reviewHistory(db,'食材')[0]
  assert.match(old.facts,/听雨厅 净领 20 理论 18.*LL-001.*砂锅焗鲍鱼/)
  assert.match(find(db,'旧凭据待跟进').evidence,/厨师长/)
  H.explain(db,{...p,status:'已核实',proof:'销单 8'})
  assert.equal(H.latestReview(db,H.trace(db,6).key),undefined)
  const legacy=H.seed()
  legacy.notes.push({id:legacy.events[0].id,key:'room-26',who:'甲',note:'老记录'})
  assert.equal(H.reviewHistory(legacy,'客房')[0].status,'仅说明')
})

