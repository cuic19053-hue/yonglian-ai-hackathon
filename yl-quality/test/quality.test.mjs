import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import Reports from '../reports.js'

const sample='客户：星桥生鲜店，今天到货的番茄少了两筐，批次 YR-261214-03，麻烦核实。'
const person={actor:'演示人',note:'已核对合成单据 A01',confirm:'on'}
const accepted={...person,ref:'FY-01',caller:'演示乙',feedback:'已收到补发'}
const comparison={...person,role:'仓储',verdict:'同因'}
const form={cause:'库温管理',reason:'交班漏查',fix:'更换并复查库存',prevent:'交接双签',owner:'演示人',due:'2026-12-16'}
const make=(s,text=sample)=>({...C.identify(s,text),actor:'小乔',confirm:true})
const admit=(s,id)=>C.review(s,'batch',id,{...person,result:'模拟通过'})

test('合成种子与各自的批次、商品、供应商、证明及标准可双向追溯',()=>{
  const s=C.seed()
  assert.equal(s.tickets.length,7)
  for(const t of s.tickets){
    const b=s.batches[t.batch]
    assert.ok(C.vendorOf(s,b)&&C.product(b)&&s.rules[C.ruleKey(b)])
    assert.ok(C.batchesOf(s,b.vendor).includes(b))
    assert.ok(C.ticketsOf(s,b.id).includes(t))
    assert.ok(b.docs.length)
    assert.equal(b.route.length,5)
  }
})
test('解析原文，识别客户、批次、别名和症状词，大小写及全角归一',()=>{
  const s=C.seed()
  const input=C.identify(s,sample.replace('番茄','西红柿').replace('YR-','ｙｒ－'))
  assert.equal(input.customer,'星桥生鲜店')
  assert.equal(input.batch,'YR-261214-03')
  assert.equal(input.category,'数量短缺')
  assert.match(input.evidence,/少了/)
  assert.deepEqual(input.warnings,[])
})
test('空文、多编号、冲突商品、未知批次、多候选及未知类别均不静默建单',()=>{
  const s=C.seed()
  assert.throws(()=>C.identify(s,'　 '),/粘贴/)
  for(const raw of ['上海青发黄','番茄 YR-261211-02','鸡蛋 批次 XX-9999-09','鸡蛋和上海青','YR-261211-02 YR-261214-03']){
    const r=C.identify(s,raw)
    assert.equal(r.batch,'',raw)
    assert.ok(r.warnings.length>0)
  }
  assert.equal(C.identify(s,'请尽快联系我').category,'其他')
  assert.equal(s.tickets.length,7)
})
test('必须人工确认，原文去重，受理后生成唯一编号与五个空岗',()=>{
  const s=C.seed(),data=make(s)
  assert.throws(()=>C.createTicket(s,{...data,confirm:false}),/确认/)
  assert.throws(()=>C.createTicket(s,{...data,batch:'不存在'}),/有效批次/)
  assert.throws(()=>C.createTicket(s,{...data,customer:' '}),/填写/)
  const t=C.createTicket(s,data,'11:00')
  assert.equal(t.id,'KS-261215-03')
  assert.deepEqual(t.checks,[null,null,null,null,null])
  assert.throws(()=>C.createTicket(s,{...data,raw:'  '+data.raw+'  '}),/重复/)
})
test('五岗查证 → 整改 → 复验，缺证据或结案后修改均被拦截',()=>{
  const s=C.seed(),t=s.tickets[0]
  assert.throws(()=>C.plan(s,t,form),/五岗/)
  assert.throws(()=>C.close(s,t,person),/先保存/)
  assert.throws(()=>C.verify(s,t,3,{...person,note:'',result:'发现异常'}),/填写/)
  C.verify(s,t,3,{...person,result:'发现异常'})
  C.verify(s,t,4,{...person,result:'核实正常'})
  assert.equal(C.stage(t),'待整改')
  assert.throws(()=>C.plan(s,t,{...form,due:'2026-12-14'}),/早于/)
  assert.throws(()=>C.plan(s,t,{...form,due:'2026-02-30'}),/早于/)
  C.plan(s,t,form)
  assert.equal(C.stage(t),'待验证')
  assert.throws(()=>C.close(s,t,{...person,confirm:false}),/复验/)
  assert.throws(()=>C.close(s,t,person),/复验凭据/)
  assert.throws(()=>C.close(s,t,accepted),/上次整改/)
  C.compare(s,t,'KS-261202-01',comparison)
  C.close(s,t,accepted)
  assert.equal(C.stage(t),'已结案')
  assert.throws(()=>C.verify(s,t,3,person),/不能修改/)
  assert.throws(()=>C.close(s,t,person),/重复/)
  assert.throws(()=>C.plan(s,t,form),/结案后/)
})
test('按近 30 天、供应商、商品、类别和历史结案日筛选，同因须逐单比对',()=>{
  const s=C.seed(),t=s.tickets[0]
  assert.equal(C.recurrence(s,t).related.length,3)
  assert.equal(C.recurrence(s,t).prior.length,2)
  assert.equal(C.recurrence(s,t).same.length,0)
  C.verify(s,t,3,{...person,result:'发现异常'})
  C.verify(s,t,4,{...person,result:'核实正常'})
  C.plan(s,t,form)
  assert.equal(C.recurrence(s,t).sameClass.length,2)
  assert.equal(C.recurrence(s,t).same.length,0)
  C.compare(s,t,'KS-261202-01',comparison)
  assert.equal(C.recurrence(s,t).same.length,1)
  C.compare(s,t,'KS-261121-01',comparison)
  assert.equal(C.recurrence(s,t).same.length,2)
  s.tickets[5].closed.date=t.date
  assert.equal(C.recurrence(s,t).prior.length,1)
  s.day='2026-12-21'
  assert.equal(C.recurrence(s,t).prior.length,0)
  s.batches[s.tickets[5].batch].vendor='GY-002'
  assert.equal(C.recurrence(s,t).related.length,1)
})
test('临期包含截止日，次日过期，签发未来、范围相似词与批号不匹配不能通过',()=>{
  const s=C.seed(),b=s.batches[s.tickets[0].batch]
  assert.equal(C.inspect(s,b).tips,1)
  b.docs[0].expires=s.day
  assert.equal(C.inspect(s,b).docs[0].tips[0],'今日到期')
  b.docs[0].expires='2026-12-14'
  b.docs[1].issued='2026-12-16'
  b.docs[2].batch='YR-000000-00'
  b.docs[2].scope='上海青苗'
  const a=C.inspect(s,b)
  assert.equal(a.errors,3)
  assert.match(a.docs[0].problems.join(),/过期 1 天/)
  assert.match(a.docs[1].problems.join(),/尚未生效/)
  assert.equal(a.docs[2].problems.length,2)
  assert.throws(()=>admit(s,b.id),/差异/)
})
test('补正过期、指标、范围、来源及缺证后，仍先核实供应商预警，再人工通过',()=>{
  const s=C.seed(),b=s.batches['YR-261215-02'],report=b.docs[1]
  const a=C.inspect(s,b)
  assert.equal(a.docs[1].problems.length,4)
  assert.equal(a.docs[2].problems[0],'未提交')
  assert.throws(()=>C.updateDoc(s,b,'检测报告',{...report,actor:'李',expires:'2025-01-01'}),/到期日/)
  const doc={...report,actor:'李',no:'NEW-01',scope:'鸡蛋、鲜鸡蛋',metric:'兽残筛查、水分',expires:'2027-03-01',source:'已核对'}
  C.updateDoc(s,b,'检测报告',doc)
  C.updateDoc(s,b,'批次合格证',{...doc,no:'HG-01',batch:b.id})
  assert.equal(C.inspect(s,b).errors,0)
  assert.throws(()=>admit(s,b.id),/预警/)
  C.resolveAlert(s,s.alerts[0],{...person,result:'排除'})
  admit(s,b.id)
  assert.equal(C.status(s,'batch',b.id),'模拟通过')
  assert.equal(s.history.length,2)
})
test('标签逐字段差异、避用词与渠道标准可修改，旧复审保留原证据并标记需复审',()=>{
  const s=C.seed(),b=s.batches['YR-261213-01']
  const a=C.inspect(s,b)
  assert.equal(a.labels.filter(l=>l.problem).length,3)
  assert.match(a.labels.at(-1).problem,/零风险/)
  C.review(s,'batch',b.id,{...person,result:'退回补正'})
  const r=s.rules[C.ruleKey(b)]
  C.updateRule(s,b,{...r,version:'V2',actor:'质控',banned:'特供、零风险、原产地'})
  assert.equal(C.status(s,'batch',b.id),'需复审')
  assert.equal(s.reviews[0].evidence.lots[0].rule.version,'V1.0')
  assert.equal(s.rules['sauce@校园团餐'].version,'V1.0')
  C.updateLabel(s,b,{...b.label,actor:'质控',ingredients:r.ingredients,claim:'无',allergens:r.allergens})
  assert.ok(C.inspect(s,b).labels.every(l=>!l.problem))
  assert.throws(()=>C.updateRule(s,b,{...r,actor:'质控',banned:'、'}),/至少保留/)
})
test('供应商匹配排除模糊命中，线索去重，核对结果更新计分与复审',()=>{
  const s=C.seed(),id='GY-002'
  assert.equal(C.risk(s,id).score,65)
  assert.equal(C.risk(s,id).level,'高风险')
  assert.equal(C.matchVendor(s,'丰谷'),undefined)
  assert.equal(C.matchVendor(s,' gy-002 '),id)
  const a={query:'丰谷',type:'抽检通报',note:'通报A'}
  assert.throws(()=>C.addAlert(s,a),/未精确/)
  C.addAlert(s,{...a,query:id})
  assert.throws(()=>C.addAlert(s,{...a,query:id}),/已存在/)
  assert.equal(C.risk(s,id).score,95)
  assert.throws(()=>C.review(s,'vendor',id,{...person,result:'维持合作'}),/高风险/)
  C.resolveAlert(s,s.alerts[0],{...person,result:'确认关联'})
  assert.equal(C.risk(s,id).score,95)
  assert.throws(()=>C.resolveAlert(s,s.alerts[0],{...person,result:'排除'}),/重复/)
  C.resolveAlert(s,s.alerts[1],{...person,result:'排除'})
  assert.equal(C.risk(s,id).score,65)
})
test('供应商暂停合作使已有批次需复审，证据或演示日变化也不能绕过暂停',()=>{
  const s=C.seed(),b=s.batches['YR-261211-02']
  admit(s,b.id)
  C.review(s,'vendor',b.vendor,{...person,result:'暂停合作'})
  assert.equal(C.status(s,'batch',b.id),'需复审')
  s.day='2026-12-16'
  assert.equal(C.status(s,'vendor',b.vendor),'需复审')
  assert.throws(()=>admit(s,b.id),/暂停合作/)
  C.review(s,'vendor',b.vendor,{...person,result:'维持合作'})
  admit(s,b.id)
  assert.equal(C.status(s,'batch',b.id),'模拟通过')
})
test('新批次必须补齐证明和实际标签，拒绝无效批号、重复批号与无效评分阈值',()=>{
  const s=C.seed(),d={id:'YR-261215-09',sku:'veg',vendor:'GY-004',channel:'商超零售',actor:'演示人'}
  assert.throws(()=>C.addBatch(s,{...d,id:'abc'}),/批号/)
  const b=C.addBatch(s,d)
  assert.equal(C.inspect(s,b).errors,8)
  assert.throws(()=>C.addBatch(s,d),/批次已存在/)
  const settings={day:s.day,warn:10,...s.score}
  assert.throws(()=>C.settings(s,{...settings,medium:90}),/低于/)
  assert.throws(()=>C.settings(s,{...settings,warn:-1}),/临期/)
  C.settings(s,{...settings,doc:100})
  assert.equal(C.risk(s,d.vendor).score,100)
})
test('迎审材料可离线阅读，转义投诉输入，保留当时与当前证据，工单导出按对象收窄',()=>{
  const s=C.seed(),b=s.batches['YR-261211-02']
  s.tickets[0].raw='<script>throw Error()</script>'
  admit(s,b.id)
  C.updateLabel(s,b,{...b.label,actor:'质控',claim:'新宣传'})
  const html=Reports.html(s,'all')
  assert.doesNotMatch(html,/<script|https?:\/\//)
  assert.match(html,/&lt;script&gt;/)
  for(const v of ['新宣传','原产地直供','需复审','模拟通过','纠正','合成演示数据','核实正常'])assert.ok(html.includes(v),v)
  const ticket=Reports.html(s,'ticket',s.tickets[0].id)
  assert.ok(ticket.includes(s.tickets[0].id))
  assert.ok(!ticket.includes(s.tickets[1].id))
})
test('整改草稿使用异常岗位与同类结案次数，保留人工确认关口，无异常不推断根因',()=>{
  const s=C.seed(),t=s.tickets[0]
  assert.throws(()=>C.suggest(s,t),/查证齐全/)
  C.verify(s,t,3,{...person,result:'发现异常',note:'台账漏一页'})
  C.verify(s,t,4,{...person,result:'核实正常'})
  const draft=C.suggest(s,t)
  assert.equal(draft.cause,'')
  assert.equal(draft.reason,'')
  assert.match(draft.observations,/台账漏一页/)
  assert.match(draft.fix,/YR-261215-01/)
  assert.match(draft.prevent,/此前 2 单/)
  const plan={...draft,...form,draft:draft.basis}
  assert.throws(()=>C.plan(s,t,plan),/核实草稿/)
  C.plan(s,t,{...plan,confirm:true})
  assert.equal(t.plan.cause,'库温管理')
  assert.equal(C.suggest(s,s.tickets[2]).reason,'')
  assert.equal(C.suggest(s,s.tickets[2]).cause,'')
})
test('关联预警整改后需人工核凭解除，原确认和解除证据均保留且不能重复解除',()=>{
  const s=C.seed(),a=s.alerts[0],id=a.vendor
  assert.throws(()=>C.releaseAlert(s,a,person),/仅可复核/)
  C.resolveAlert(s,a,{...person,result:'确认关联',note:'原通报核对记录'})
  assert.throws(()=>C.releaseAlert(s,a,{...person,confirm:false}),/整改凭据/)
  assert.throws(()=>C.releaseAlert(s,a,{...person,note:' '}),/填写/)
  const before=C.risk(s,id).score
  C.releaseAlert(s,a,{...person,note:'解除复检记录'})
  assert.equal(C.risk(s,id).score,before-s.score.alert)
  assert.throws(()=>C.releaseAlert(s,a,person),/仅可复核/)
  const html=Reports.html(s,'all')
  assert.ok(html.includes('原通报核对记录')&&html.includes('解除复检记录'))
})
