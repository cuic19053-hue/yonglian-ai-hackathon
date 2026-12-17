import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import Reports from '../reports.js'

const actor='试验品控', person={actor,note:'模拟核查 A-1',confirm:true}
const changeDay=(s,day)=>C.settings(s,{...s.score,day,warn:s.warn})
const review=(s,b,result='模拟通过')=>C.review(s,'batch',b.id,{...person,result})
const lot=s=>s.batches['YR-261215-01']

test('报告有效但范围不符需复核，登记版本可追，补一项不消掉其他问题',()=>{
  const s=C.seed(),b=s.batches['YR-261215-02']
  const old=b.docs[1],type=old.type
  review(s,b,'退回补正')
  C.updateDoc(s,b,type,{...old,actor,source:'已核对',expires:'2027-02-10'})
  const d=C.inspect(s,b).docs[1]
  assert.equal(d.owner,'品控')
  assert.deepEqual(d.problems,['范围应含「鲜鸡蛋」','缺指标「兽残筛查」'])
  assert.match(d.basis,/鲜鸡蛋/)
  C.updateDoc(s,b,type,{...b.docs[1],actor,scope:'鲜鸡蛋、鸭蛋',metric:'兽残筛查'})
  const a=C.inspect(s,b)
  assert.equal(a.docs[1].problems.length,0)
  assert.equal(a.docs[2].owner,'采购')
  assert.deepEqual(a.docs[2].problems,['未提交'])
  assert.match(C.blocks(s,b).join(),/预警/)
  assert.match(C.reviewChanges(s,'batch',b.id).join(),/R1 → R3/)
  assert.deepEqual(C.docVersions(s,b,type).map(x=>x.revision),[3,2,1])
  assert.match(Reports.html(s,'batch',b.id),/鸭蛋/)
  assert.throws(()=>review(s,b),/差异/)
})
test('统一全角和大小写，但不同批号、近似品种、不同指标仍须核查',()=>{
  const s=C.seed(),b=lot(s)
  b.docs[2].batch='ｙｒ－２６１２１５－０１'
  b.docs[1].scope='番茄､上海青'
  b.docs[1].expires=s.day
  assert.equal(C.inspect(s,b).errors,0)
  review(s,b)
  b.docs[2].batch='YR-261215-02'
  b.docs[1].scope='上海青苗'
  b.docs[1].metric='农残筛查补充'
  assert.equal(C.inspect(s,b).errors,2)
  assert.equal(C.inspect(s,b).docs[1].problems.length,2)
  assert.throws(()=>review(s,b),/差异/)
})
test('换渠道显式确认，实标不变，复审快照保持原口径，换回仍需人复查',()=>{
  const s=C.seed(),b=lot(s),channel='商超零售'
  const copy=structuredClone(b)
  review(s,b)
  const preview=C.previewChannel(s,b,channel)
  assert.equal(preview.inspection.errors,1)
  assert.deepEqual(b,copy)
  assert.throws(()=>C.changeChannel(s,b,{...person,channel,confirm:false}),/确认/)
  assert.throws(()=>C.changeChannel(s,b,{...person,channel:'陌生渠道'}),/渠道/)
  C.changeChannel(s,b,{...person,channel})
  assert.deepEqual(b.label,copy.label)
  assert.equal(C.status(s,'batch',b.id),'需复审')
  assert.match(C.reviewChanges(s,'batch',b.id).join(),/营养标示 鲜蔬标示 → 每100g 能量 60kJ/)
  assert.match(Reports.snapshot(s.reviews[0]),/校园团餐/)
  assert.throws(()=>review(s,b),/差异/)
  C.changeChannel(s,b,{...person,channel:'校园团餐'})
  assert.match(C.reviewChanges(s,'batch',b.id).join(),/渠道曾调整/)
  review(s,b)
  assert.deepEqual(C.reviewChanges(s,'batch',b.id),[])
})
test('模拟标准定时生效，撤回、乱序、撞期、跨日、同品异渠道和当前决定隔离',()=>{
  const s=C.seed(),b=lot(s),key=C.ruleKey(b),r=s.rules[key]
  const add=(version,effective)=>C.updateRule(s,b,{...r,version,effective,actor,nutrition:version})
  review(s,b)
  add('v4','2026-12-20')
  add('v2','2026-12-16')
  add('v3','2026-12-17')
  assert.throws(()=>add('v5','2026-12-16'),/该日已有/)
  assert.throws(()=>add('V2','2026-12-19'),/新版本号/)
  assert.throws(()=>add('v0','2026-12-14'),/生效日/)
  assert.equal(C.status(s,'batch',b.id),'模拟通过')
  assert.equal(C.inspect(s,b).errors,0)
  C.cancelRule(s,b,'v4',person)
  const stored=JSON.parse(JSON.stringify(s))
  changeDay(stored,'2026-12-21')
  assert.equal(stored.rules[key].version,'v3')
  assert.equal(stored.rules['veg@商超零售'].version,'V1.0')
  assert.match(C.reviewChanges(stored,'batch',b.id).join(),/V1.0 → v3/)
  assert.equal(stored.history.filter(h=>h.action==='演示标准到期生效').length,2)
  assert.equal(stored.reviews[0].evidence.lots[0].rule.version,'V1.0')
  assert.equal(stored.scheduled[key].length,0)
  changeDay(s,'2026-12-16')
  assert.equal(s.rules[key].version,'v2')
  assert.equal(C.inspect(s,b).errors,1)
  assert.throws(()=>review(s,b),/差异/)
})

test('有效报告明示限定须逐项命中，允许多批共用，不从缺省字段推定限定',()=>{
  const s=C.seed(),b=lot(s),report=b.docs[1]
  assert.match(C.inspect(s,b).docs[1].basis,/供方限定未登记/)
  review(s,b)
  C.updateDoc(s,b,report.type,{...report,actor,batch:'YR-261215-010',vendor:'GY-0010'})
  assert.equal(C.inspect(s,b).docs[1].problems.length,2)
  assert.throws(()=>review(s,b),/差异/)
  review(s,b,'退回补正')
  const old=Reports.snapshot(s.reviews[0])
  C.updateDoc(s,b,report.type,{...report,actor,batch:'YR-261202-01、yr-261215-01',vendor:'gy-001'})
  assert.equal(C.inspect(s,b).errors,0)
  review(s,b)
  assert.equal(old,Reports.snapshot(s.reviews[1]))
  assert.match(old,/报告列明批次不含/)
  assert.match(Reports.html(s,'batch',b.id),/GY-0010/)
})
test('明示引用异批或异岗记录须更正或说明，完整编号匹配，保留可追查共用依据',()=>{
  const s=C.seed(),t=s.tickets[0]
  const check={actor,result:'发现异常',ref:'ｗ－２６１２０２－０１',note:'台账缺页'}
  assert.throws(()=>C.verify(s,t,3,check),/重合/)
  assert.throws(()=>C.verify(s,t,3,{...check,ref:'PS-261215-01'}),/重合/)
  assert.throws(()=>C.verify(s,t,3,{...check,ref:'YR-261202-01 第3页'}),/重合/)
  assert.equal(C.referenceWarnings(s,t,3,'W-261202-011').length,0)
  C.verify(s,t,3,{...check,shared:'两批共用一份冷库月报，见附页2'})
  assert.match(Reports.html(s,'ticket',t.id),/两批共用/)
  C.verify(s,t,3,{...check,ref:'W-261215-01'})
  assert.ok(!t.checks[3].shared)
})
test('历史无明细的快照复算时明示局限，当前已有疑点不显示通过',()=>{
  const s=C.seed(),b=lot(s)
  review(s,b)
  delete s.reviews[0].findings
  s.reviews[0].evidence.lots[0].batch.docs[1].batch='YR-261202-01'
  b.docs[1].batch='YR-261202-01'
  assert.equal(C.status(s,'batch',b.id),'需复审')
  assert.match(C.reviewChanges(s,'batch',b.id).join(),/旧决定/)
  assert.match(Reports.snapshot(s.reviews[0]),/当前程序复算/)
})

test('同供方到期证明按各批次当前版本排序，截止日当天有效，次日拦准入',()=>{
  const s=C.seed(),b=lot(s),tom=s.batches['YR-261214-03']
  const rows=()=>C.deadlines(s,tom.vendor)
  assert.deepEqual(rows().map(x=>[x.batch,x.doc.no,x.remaining]),[[b.id,'ZZ-261215-01',14]])
  assert.ok(!rows().some(x=>x.doc.no==='JC-261215-02'))
  s.warn=13
  assert.deepEqual(rows(),[])
  s.warn=14
  assert.equal(rows().length,1)
  changeDay(s,'2026-12-29')
  assert.equal(rows()[0].state,'今日到期')
  review(s,b)
  changeDay(s,'2026-12-30')
  assert.equal(rows()[0].state,'已过期 1 天')
  assert.throws(()=>review(s,b),/差异/)
  C.updateDoc(s,tom,'主体资质',{...tom.docs[0],actor,expires:'2026-12-26'})
  assert.deepEqual(rows().map(x=>x.batch),[tom.id,b.id])
  C.updateDoc(s,b,'主体资质',{...b.docs[0],actor,no:'ZZ-续证',expires:'2027-11-30'})
  assert.deepEqual(rows().map(x=>x.batch),[tom.id])
  assert.equal(C.docVersions(s,b,'主体资质')[1].no,'ZZ-261215-01')
  assert.equal(C.inspect(s,b).errors,0)
})
test('缺件、日期无效、尚未生效不作为正常临期，整批核验仍拦截',()=>{
  const s=C.seed(),b=lot(s)
  b.docs[0].issued='2026-12-22'
  b.docs[1].expires='2026-02-30'
  b.docs.pop()
  assert.equal(C.deadlines(s,b.vendor).length,0)
  assert.equal(C.inspect(s,b).errors,3)
  assert.throws(()=>review(s,b),/差异/)
})
