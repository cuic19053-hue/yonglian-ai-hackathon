import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import Reports from '../reports.js'

const actor='演示仓管'
const prior='KS-261202-01'
const pair={actor,role:'仓储',note:'查两份记录均漏交接',confirm:true,verdict:'同因'}
const done={actor,note:'复查双签已补',ref:'FY-789',caller:'客服甲',feedback:'确认收到',confirm:true}
const plan={owner:actor,cause:'库温管理',reason:'核查交接缺口',due:'2026-12-16',fix:'补交',prevent:'交接复核'}
function ready(){
  const s=C.seed(),t=s.tickets[0]
  C.verify(s,t,3,{actor,note:'交班台账缺页',result:'发现异常'})
  C.verify(s,t,4,{actor,note:'车单齐',result:'核实正常'})
  C.plan(s,t,plan)
  return {s,t}
}

test('空台账、待补证、原存档的占位查证均不能凑齐五岗',()=>{
  const s=C.seed()
  const b=C.addBatch(s,{id:'YR-261215-31',sku:'tom',vendor:'GY-001',actor,channel:'校园团餐'})
  const t=C.createTicket(s,{...C.identify(s,'番茄有异味，批次 '+b.id),actor,customer:'演示店',confirm:true},'13:00')
  for(let i=0;i<5;i++){
    const data={actor,result:'核实正常',note:b.route[i]}
    assert.throws(()=>C.verify(s,t,i,data),/实际凭据/)
    assert.throws(()=>C.verify(s,t,i,{...data,note:'有台账'}),/实际凭据/)
    t.checks[i]=data
  }
  assert.equal(C.gaps(t).length,5)
  assert.throws(()=>C.plan(s,t,plan),/五岗/)
  t.plan=plan
  assert.throws(()=>C.close(s,t,done),/缺凭据/)
  C.returnToChecks(s,t,{actor,note:'重查原始凭据'})
  C.verify(s,t,3,{actor,note:'少一页',result:'待补证',owner:'夜班甲'})
  assert.equal(C.gaps(t)[3].owner,'夜班甲')
  C.verify(s,t,3,{actor,note:'确认夜班漏记',result:'发现异常',ref:'冷库交班簿第八页'})
  assert.equal(C.gaps(t).length,4)
})
test('逐案关联不能串到其他商品，改判可溯，改方案和退回使比对失效',()=>{
  const {s,t}=ready()
  for(const id of [t.id,'KS-261211-01','UNKNOWN'])assert.throws(()=>C.compare(s,t,id,pair),/同类/)
  assert.throws(()=>C.compare(s,t,prior,{...pair,confirm:false}),/人工/)
  C.compare(s,t,prior,pair)
  C.compare(s,t,prior,{...pair,verdict:'证据不足'})
  assert.equal(C.recurrence(s,t).same.length,0)
  assert.match(s.history[0].before,/同因/)
  C.plan(s,t,{...plan,cause:'分拣与包装'})
  assert.throws(()=>C.compare(s,t,prior,pair),/分类不同/)
  assert.throws(()=>C.close(s,t,done),/上次/)
  C.compare(s,t,prior,{...pair,verdict:'异因'})
  C.returnToChecks(s,t,{actor,note:'依据与签收单不一致'})
  assert.equal(C.stage(t),'待整改')
  assert.deepEqual(t.comparisons,[])
  assert.match(s.history[0].before,/异因/)
})
test('窗口外仍能追到上次整改，旧案快照不随日期和材料变化',()=>{
  const {s,t}=ready()
  C.compare(s,t,prior,pair)
  C.close(s,t,done)
  const html=Reports.atClose(t)
  const b=s.batches[t.batch]
  C.updateDoc(s,b,'检测报告',{...b.docs[1],actor,no:'更新',scope:'芹菜'})
  s.day='2027-03-01'
  const r=C.recurrence(s,t)
  assert.equal(r.same.length,0)
  assert.equal(r.prior.length,0)
  assert.equal(r.latest.id,prior)
  assert.equal(r.compared.get(prior).verdict,'同因')
  assert.equal(Reports.atClose(t),html)
  assert.match(Reports.html(s,'ticket',t.id),/W-261202-01/)
  assert.throws(()=>C.returnToChecks(s,t,done),/仅可退回/)
  assert.throws(()=>C.compare(s,t,prior,pair),/已结案/)
})
test('外部预警既不判责也不自动解禁，客诉移交后仍拦准入',()=>{
  const {s,t}=ready()
  C.addAlert(s,{query:'GY-001',note:'模拟未核实',type:'抽检通报'})
  C.compare(s,t,prior,{...pair,verdict:'证据不足',note:'无法调取前次签收页，安排补查'})
  assert.throws(()=>C.close(s,t,done),/移交/)
  C.close(s,t,{...done,disposition:'转供应商管理岗查证'})
  assert.equal(C.recurrence(s,t).same.length,0)
  assert.match(C.blocks(s,s.batches[t.batch]).join(),/预警/)
  assert.match(Reports.atClose(t),/模拟未核实/)
})

test('一诉多批逐单查证，任一批重复或未知时不产生部分工单',()=>{
  const s=C.seed()
  const a='YR-261215-01',b='YR-261202-01',c='YR-261121-01'
  const raw='客户：云栖小学食堂，上海青两批发黄 '+a+'、'+b
  const input={...C.identify(s,raw),actor,batch:a,confirm:true}
  const t=C.receive(s,input,[b],'12:30'), family=C.complaint(s,t)
  assert.equal(family.tickets.length,2)
  assert.deepEqual(family.unmatched,[])
  C.verify(s,t,0,{actor,note:'采购单数量一致',result:'核实正常'})
  assert.equal(C.gaps(family.tickets.find(o=>o!==t)).length,5)
  const state=JSON.stringify(s)
  for(const extra of [[a],[c],['YR-261215-789']]){
    assert.throws(()=>C.receive(s,{...input,batch:c},extra,'12:32'))
    assert.equal(JSON.stringify(s),state)
  }
  const report=Reports.html(s,'ticket',t.id)
  assert.match(report,/共 2 批/)
  assert.match(report,/YR-261202-01/)
})
test('原单已锁后补开，旧单内容不变，跨日补单不把同一投诉算作上次整改',()=>{
  const {s,t}=ready()
  C.compare(s,t,prior,pair)
  C.close(s,t,done)
  const before=JSON.stringify(t)
  s.day='2026-12-16'
  const added=C.addToComplaint(s,t,{actor,batch:'YR-261202-01',confirm:true},'11:15')
  assert.equal(C.complaint(s,t).tickets.length,2)
  assert.equal(C.complaint(s,added).id,t.id)
  assert.equal(C.gaps(added).length,5)
  assert.ok(!C.recurrence(s,added).history.includes(t))
  assert.ok(!C.recurrence(s,added).prior.includes(t))
  assert.equal(JSON.stringify(t),before)
})
test('原文中未登记的批次保留提示，补登记时须人工补开才清除提示',()=>{
  const s=C.seed(),id='YR-261215-38'
  const raw='客户：湖畔小学食堂，番茄发黄，YR-261214-03、'+id
  const t=C.receive(s,{...C.identify(s,raw),actor,batch:'YR-261214-03',confirm:true},[],'17:20')
  assert.deepEqual(C.complaint(s,t).unmatched,[id])
  C.addBatch(s,{actor,id,sku:'tom',channel:'校园团餐',vendor:'GY-001'})
  assert.deepEqual(C.complaint(s,t).unmatched,[id])
  C.addToComplaint(s,t,{actor,batch:id,confirm:true},'17:21')
  assert.deepEqual(C.complaint(s,t).unmatched,[])
})

test('未通过、未接通不可用快捷结案绕过，跨日重试不互相覆盖',()=>{
  const {s,t}=ready()
  const assigned={...plan,verifier:'复验丙',caller:'客服丁',verifyDue:s.day,callDue:'2026-12-18'}
  assert.throws(()=>C.plan(s,t,{...assigned,callDue:'2026-12-13'}),/期限/)
  C.plan(s,t,assigned)
  C.compare(s,t,prior,pair)
  const verification={...done,actor:'复验丙',result:'未通过',next:'2026-12-16'}
  const contact={actor:'客服丁',result:'待重联',note:'忙音',next:'2026-12-18',confirm:true}
  assert.throws(()=>C.followUp(s,t,'verification',{...verification,next:''}),/重试/)
  C.followUp(s,t,'verification',verification)
  C.followUp(s,t,'contact',contact)
  assert.throws(()=>C.close(s,t,done),/复验尚未/)
  s.day='2026-12-17'
  assert.deepEqual(C.tasks(s,t).map(x=>x.overdue),[true,false])
  C.followUp(s,t,'verification',{...verification,result:'通过',ref:'R-3'})
  assert.throws(()=>C.close(s,t,done),/回访尚未/)
  s.day='2026-12-18'
  C.followUp(s,t,'contact',{...contact,result:'已回访',note:'确认补发'})
  assert.throws(()=>C.close(s,t,{}),/确认/)
  C.close(s,t,done)
  assert.equal(t.closed.ref,'R-3')
  assert.equal(t.closed.verifiedOn,'2026-12-17')
  assert.equal(t.closed.contactedOn,'2026-12-18')
  assert.equal(t.closed.caller,'客服丁')
  assert.equal(C.tasks(s,t).length,0)
  assert.match(Reports.html(s,'ticket',t.id),/忙音/)
  assert.throws(()=>C.followUp(s,t,'contact',contact),/结案前/)
})
test('变更整改方案或退回补查后不继承原有通过记录',()=>{
  for(const reset of [(s,t)=>C.plan(s,t,{...plan,fix:'补发替换'}),(s,t)=>C.returnToChecks(s,t,done)]){
    const {s,t}=ready()
    C.followUp(s,t,'verification',{...done,result:'通过'})
    reset(s,t)
    assert.ok(!t.follow)
    assert.match(s.history[0].before,/FY-789/)
  }
})

test('原 v1 存档保留手工记录，损坏结构拒绝读取，可完整重读新增的复验和共用依据',()=>{
  const old=C.seed()
  delete old.score
  for(const t of old.tickets)for(const c of t.checks)if(c)delete c.ref
  const restored=C.readWorkspace(JSON.stringify(old))
  assert.equal(restored.score.ticket,5)
  assert.equal(C.gaps(restored.tickets[0]).length,2)
  assert.equal(C.recurrence(restored,restored.tickets[0]).same.length,0)
  old.tickets[0].checks=null
  assert.throws(()=>C.readWorkspace(JSON.stringify(old)),/结构/)
  const {s,t}=ready()
  C.returnToChecks(s,t,done)
  C.verify(s,t,3,{actor,result:'发现异常',ref:'W-261202-01',note:'核查月报',shared:'月报附录列明两批'})
  C.plan(s,t,plan)
  C.compare(s,t,prior,pair)
  C.followUp(s,t,'verification',{...done,result:'通过'})
  C.close(s,t,done)
  const state=JSON.stringify(s),copy=C.readWorkspace(state)
  assert.equal(JSON.stringify(copy),state)
  assert.equal(C.recurrence(copy,copy.tickets[0]).same.length,1)
  assert.match(Reports.html(copy,'ticket',t.id),/月报附录/)
})

test('复验后报告替换仍匹配时，须看清变化，处理依据随结案固定',()=>{
  const {s,t}=ready(),b=s.batches[t.batch]
  C.compare(s,t,prior,pair)
  C.followUp(s,t,'verification',{...done,result:'通过'})
  C.updateDoc(s,b,'检测报告',{...b.docs[1],actor,no:'JC-NEW'})
  assert.deepEqual(C.blocks(s,b),[])
  assert.match(C.verificationChanges(s,t).join(),/JC-261215-01 R1 → JC-NEW R2/)
  assert.throws(()=>C.close(s,t,done),/复验后材料/)
  C.close(s,t,{...done,disposition:'新报告覆盖同批，已核实不影响原交接复验'})
  C.updateDoc(s,b,'检测报告',{...b.docs[1],actor,no:'JC-AFTER'})
  assert.doesNotMatch(C.verificationChanges(s,t).join(),/JC-AFTER/)
  assert.match(Reports.html(s,'ticket',t.id),/不影响原交接复验/)
})
test('复验后单纯跨日、同供方他批换号、未生效规则不误拦，到期生效和新预警有提示',()=>{
  const {s,t}=ready(),b=s.batches[t.batch],other=s.batches['YR-261214-03']
  C.followUp(s,t,'verification',{...done,result:'通过'})
  C.updateDoc(s,other,'检测报告',{...other.docs[1],actor,no:'JC-OTHER'})
  C.updateRule(s,b,{...s.rules[C.ruleKey(b)],actor,effective:'2026-12-18',version:'V2'})
  C.settings(s,{...s.score,warn:30,day:'2026-12-17'})
  assert.deepEqual(C.verificationChanges(s,t),[])
  C.settings(s,{...s.score,warn:30,day:'2026-12-18'})
  assert.match(C.verificationChanges(s,t).join(),/V1.0 → V2/)
  C.followUp(s,t,'verification',{...done,result:'通过',ref:'复签'})
  assert.deepEqual(C.verificationChanges(s,t),[])
  C.addAlert(s,{query:'GY-001',note:'合成反馈',type:'外审反馈'})
  assert.match(C.verificationChanges(s,t).join(),/FX-002/)
  assert.equal(C.recurrence(s,t).same.length,0)
})

test('证据不足在结案后仍追查，案后材料按对追加，当前判断和结案时点均可核对',()=>{
  const {s,t}=ready()
  const open={...pair,verdict:'证据不足',owner:'追查乙',due:'2026-12-16',note:'待补原始交接页'}
  assert.throws(()=>C.compare(s,t,prior,{...open,due:'2026-10-01'}),/日期/)
  C.compare(s,t,prior,open)
  C.compare(s,t,'KS-261121-01',{...pair,verdict:'异因'})
  assert.throws(()=>C.supplement(s,t,prior,{...pair,ref:'合成'}),/结案时/)
  C.close(s,t,done)
  const sealed=JSON.stringify(t)
  s.day='2026-12-17'
  assert.equal(C.openComparisons(s)[0].overdue,true)
  assert.throws(()=>C.supplement(s,t,prior,pair),/索引/)
  assert.throws(()=>C.supplement(s,t,'KS-261121-01',{...pair,ref:'外单'}),/证据不足/)
  C.supplement(s,t,prior,{...open,due:s.day,ref:'查件记录 1'})
  assert.equal(C.openComparisons(s)[0].overdue,false)
  C.supplement(s,t,prior,{...pair,ref:'<复查单 2>'})
  assert.equal(C.recurrence(s,t).same.length,1)
  assert.equal(C.openComparisons(s).length,0)
  assert.equal(JSON.stringify(t),sealed)
  const restored=C.readWorkspace(JSON.stringify(s))
  assert.equal(C.recurrence(restored,restored.tickets[0]).same.length,1)
  C.supplement(s,t,prior,{...pair,verdict:'异因',ref:'更正凭据 3'})
  assert.equal(C.recurrence(s,t).same.length,0)
  const html=Reports.html(s,'ticket',t.id)
  for(const v of ['待补原始交接页','查件记录 1','&lt;复查单 2&gt;','更正凭据 3'])assert.ok(html.includes(v))
  assert.equal(JSON.stringify(t),sealed)
})
test('超过统计窗口仍可追查，但后补同因不重新计入当月',()=>{
  const {s,t}=ready()
  C.compare(s,t,prior,{...pair,verdict:'证据不足'})
  C.close(s,t,done)
  s.day='2027-03-05'
  assert.equal(C.openComparisons(s).length,1)
  C.supplement(s,t,prior,{...pair,ref:'复查件 11'})
  assert.equal(C.openComparisons(s).length,0)
  assert.equal(C.recurrence(s,t).same.length,0)
  assert.equal(C.recurrence(s,t).compared.get(prior).verdict,'同因')
})
