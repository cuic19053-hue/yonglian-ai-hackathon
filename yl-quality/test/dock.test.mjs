import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import D from '../dock.js'

const confirm={actor:'P-1',ref:'HX-1',confirm:true}
const signed={...confirm,actor:'Q-1',route:'隔离'}
const ack={...confirm,actor:'W-1',scan:'YD-02',qty:40,zone:'隔离区'}
const dt=d=>'2026-12-'+d
function setup(opts={}){
  const s=C.seed(),[b,other]=C.batchesOf(s,'GY-001')
  const subject=b.docs.find(x=>x.type==='主体资质')
  C.updateDoc(s,b,'主体资质',{...subject,scope:'上海青、番茄',actor:confirm.actor})
  const row={id:'ZT-04',sku:'tom',use:'拟用原证',channel:C.channels[0],temporary:true,eta:dt(19)}
  const plan={effective:dt(18),scope:'上海青',ref:'H-18',no:'ZZ-NEXT',rows:[row],...opts}
  const d=D.create(s,b.id,plan,{...confirm,total:100})
  C.settings(s,{...s.score,warn:s.warn,day:dt(20)})
  const stat=()=>D.summary(s,d)
  const act=(i,cmd,data)=>D.submit(s,d,i,cmd,{...confirm,token:stat().rows[i]?.token,...data})
  const add=(n,q,day)=>act(-1,'add',{id:'YD-0'+n,qty:q,arrived:day?dt(day):''})
  return {s,b,other,d,stat,act,add,plan}
}
test('同一番茄批号跨界分车，按实到分流。界线含当天，首车不随第二车改期',()=>{
  const {add,stat,act,d}=setup()
  add(1,60,17);add(2,40,19)
  assert.deepEqual(stat().rows.map(x=>[x.route,x.check.doc]),[['转待验','ZZ-261215-01'],['隔离','ZZ-NEXT']])
  assert.equal(stat().oldGap,100)
  assert.equal(stat().scopeGap,40)
  const first=structuredClone(d.lines[0])
  for(const [date,gap] of [[17,0],[18,40],[20,40]]){
    act(1,'edit',{id:'YD-02',qty:40,arrived:dt(date)})
    assert.equal(stat().scopeGap,gap)
    assert.deepEqual(d.lines[0],first)
  }
  act(0,'edit',{...first,arrived:dt(19)})
  assert.equal(stat().oldGap,stat().scopeGap)
})
test('未确认单列，不用预计日签认。超量、占位、未来、重号、并发重放不改留痕',()=>{
  const {add,stat,act,d}=setup()
  add(1,60)
  assert.deepEqual([stat().missing,stat().remainder,stat().known,stat().comparable],[100,40,0,false])
  const before=JSON.stringify(d)
  assert.throws(()=>act(0,'sign',signed),/实到日/)
  assert.throws(()=>add(2,41,18),/最多 40/)
  assert.throws(()=>add(2,0,19),/整数/)
  assert.throws(()=>add(2,40,21),/核对日/)
  assert.throws(()=>act(-1,'add',{id:' ｙｄ-01',qty:1}),/重复/)
  assert.throws(()=>act(-1,'add',{id:'Z',qty:1,ref:'待补'}),/占位/)
  assert.equal(JSON.stringify(d),before)
  const token=stat().rows[0].token
  act(0,'edit',{id:'YD-01',qty:60,arrived:dt(17)})
  assert.throws(()=>act(0,'void',{token}),/变化/)
  act(0,'void',confirm)
  assert.equal(stat().remainder,100)
  assert.equal(d.log.at(-1).detail.qty,60)
})
test('未补拟证号或依据不得转待验，旧预演缺日期时不给出零差额',()=>{
  const {add,stat,act}=setup({scope:'番茄',ref:'待 补',no:'待补',rows:[{id:'WT',sku:'tom',channel:C.channels[0],use:'拟用原证',temporary:true}]})
  add(2,40,19)
  assert.deepEqual(stat().rows[0].check.holds,['供应商管理补拟证编号','采购补运单或替代依据'])
  assert.equal(stat().oldGap,null)
  assert.equal(stat().comparable,false)
  assert.throws(()=>act(0,'sign',{...signed,route:'转待验'}),/仅可先隔离/)
})
test('品控和仓库分开确认。错车、同人、错筐、错区、重复及无确认都不可累计',()=>{
  const {add,act,stat,d}=setup()
  add(2,40,19)
  assert.throws(()=>act(0,'sign',{...signed,confirm:false}),/人工确认/)
  assert.throws(()=>act(0,'sign',{...signed,route:'转待验'}),/仅可先隔离/)
  act(0,'sign',signed)
  for(const [bad,msg] of [[{scan:'YD-01'},/行号/],[{actor:'ｑ-1'},/另一名/],[{qty:41},/筐数不符/],[{zone:'待验区'},/库区/]]){
    assert.throws(()=>act(0,'ack',{...ack,...bad}),msg)
    assert.equal(stat().done,0)
  }
  act(0,'ack',ack)
  assert.throws(()=>act(0,'ack',ack),/无可执行/)
  assert.equal(stat().done,40)
  assert.equal(d.log.filter(x=>x.action==='仓库回执').length,1)
})
test('更正后原回执暂停，改回原日也须复点重签。重新读取、TXT 和交接单保留历史',()=>{
  const {add,s,d,act,stat}=setup()
  add(1,60,17);add(2,40,19)
  act(1,'sign',signed);act(1,'ack',ack)
  assert.throws(()=>act(1,'edit',{id:'NEW',qty:40,arrived:dt(17)}),/行号/)
  for(const n of [17,19,17]){
    act(1,'edit',{id:'YD-02',qty:40,arrived:dt(n)})
    assert.equal(stat().stale,40)
    assert.equal(stat().done,0)
  }
  assert.match(D.handoff(s,d)[1],/已回执待复点.*暂停执行/)
  const saved=C.readWorkspace(JSON.stringify(s))
  D.validate(saved)
  assert.equal(D.summary(saved,saved.docks[0]).pending,100)
  saved.docks[0].lines[1].receipt.qty=80
  assert.throws(()=>D.validate(saved),/存档异常/)
  act(1,'recall',ack)
  act(1,'sign',{...signed,route:'转待验'})
  act(1,'ack',{...ack,zone:'待验区'})
  assert.equal(stat().done,40)
  assert.match(D.text(s,d,'测试'),/隔离区[\s\S]+仓库复点撤回[\s\S]+待验区/)
})
test('来源改版时共用车暂停，另证批次不跟换。只有新单独报告变化才改变该车依据',()=>{
  const {s,b,other,plan,act,add,stat}=setup()
  add(1,60,17)
  act(0,'sign',{...signed,route:'转待验'})
  const alt=D.create(s,b.id,{...plan,rows:[{id:other.id,eta:s.day}]},{...confirm,total:24})
  const check=()=>D.inspect(s,alt,alt.lines[0])
  D.submit(s,alt,-1,'add',{...confirm,id:'W-4',qty:24,arrived:dt(15)})
  assert.equal(check().check.group,'独立用证')
  D.submit(s,alt,0,'sign',{...signed,token:check().token})
  const report=other.docs.find(x=>x.type==='检测报告')
  const old=structuredClone(report)
  C.updateDoc(s,b,'主体资质',{...b.docs.find(x=>x.type==='主体资质'),no:'Z-OTHER',actor:'A'})
  assert.equal(stat().stale,60)
  assert.deepEqual(report,old)
  assert.equal(check().stale,false)
  C.updateDoc(s,other,'检测报告',{...report,no:'JC-NEW',actor:'A'})
  assert.equal(check().stale,true)
})
test('独立反例，预计生效前、实际在当天。临时另证不能借原证通过，供应商未排除线索须人工核',()=>{
  const row={id:'TEST-D',sku:'veg',channel:C.channels[0],temporary:true,eta:dt(16),use:'拟用原证'}
  const {add,stat,s,b,plan}=setup({scope:'番茄',rows:[row]})
  add(3,28,18)
  assert.deepEqual([stat().oldGap,stat().scopeGap],[0,28])
  const d=D.create(s,b.id,{...plan,rows:[{...row,id:'IND',use:'独立用证'}]},{...confirm,total:4})
  D.submit(s,d,-1,'add',{...confirm,id:'IND-A',qty:4,arrived:s.day})
  assert.match(D.handoff(s,d)[0],/隔离.*单独授权/)
  s.alerts.push({id:'WX-X',vendor:b.vendor})
  assert.match(stat().rows[0].check.holds.join(),/WX-X.*不据此判责/)
})
test('跨批重号不入账，更新依据只影响本批，原件、业务记录与原快照不改写',()=>{
  const {s,b,d,plan,stat,add,act}=setup()
  const batches=JSON.stringify(s.batches),tickets=JSON.stringify(s.tickets)
  add(1,20,19)
  act(0,'sign',signed)
  const alt=D.create(s,b.id,{...plan,rows:[{...plan.rows[0],id:'ALT'}]},{...confirm,total:4})
  assert.throws(()=>D.submit(s,alt,-1,'add',{...confirm,id:'YD-01',qty:4,arrived:s.day}),/重复/)
  D.refresh(s,d,D.origin(s,b.id,{...plan,scope:'番茄'}),'Q','H-20',true)
  assert.equal(stat().stale,20)
  assert.equal(d.log.at(-1).detail.before.plan.scope,'上海青')
  assert.equal(alt.scope.plan.scope,'上海青')
  assert.equal(JSON.stringify(s.batches),batches)
  assert.equal(JSON.stringify(s.tickets),tickets)
})
test('更正计划总数不用重建单。不可低于已分配，未变更的签认继续保留',()=>{
  const {add,act,d,s,stat}=setup()
  add(2,40,19)
  act(0,'sign',signed)
  act(0,'ack',ack)
  assert.throws(()=>D.amendTotal(s,d,{...confirm,total:39}),/已分配 40/)
  assert.throws(()=>D.amendTotal(s,d,{...confirm,total:41,confirm:false}),/核对采购/)
  D.amendTotal(s,d,{...confirm,total:41})
  assert.equal(stat().done,40)
  assert.equal(stat().pending,1)
  assert.deepEqual(d.log.at(-1).detail,{before:100,after:41,assigned:40})
  assert.match(D.handoff(s,d)[0],/收货依据 HX-1.*品控 Q-1/)
})
test('已生效版本晚于实到日时，不借用较新规则倒推。未判数与已确认范围缺口分列',()=>{
  const {s,b,add,stat}=setup({rows:[{id:'B-H',sku:'veg',channel:C.channels[0],temporary:true,use:'拟用原证',eta:dt(19)}]})
  add(1,10,17)
  const rule=s.rules[C.ruleKey(b)]
  C.updateRule(s,b,{...rule,version:'V-2-D',effective:s.day,actor:'Q2'})
  assert.equal(stat().unclear,10)
  assert.equal(stat().comparable,false)
  assert.match(stat().rows[0].check.holds.join(),/历史/)
})
