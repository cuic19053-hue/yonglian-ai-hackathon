import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
import R from '../roster.js'
import T from '../timing.js'
import A from '../reconcile.js'

const date='2026-12-17'
const setup={date,venue:'A',start:'16:00',end:'17:00',student:'class',group:0,reason:'合成点名'}
const fields={date,time:'16:45',venue:'A',bib:'17',event:50,score:7.83,round:2}
test('课后核对按当前记录一笔一计，初筛和最终处理分列',()=>{
  const s=S.demo()
  const check=()=>A.build(s,{date:'2026-12-15'})
  assert.deepEqual(check().counts,{ready:6,conflict:1,missing:2,pending:5,linked:3,rejected:1,ops:4,fixes:0,undos:0})
  S.decide(s,'R00016','更正',{fields:{...s.records[2],bib:15},reason:'纸单错误'})
  S.decide(s,'R00016','关联',{student:'YL2608'})
  const row=check().rows.find(item=>item.r.id==='R00016')
  assert.equal(row.initial,'missing')
  assert.equal(row.initialBib,'T-099')
  assert.equal(row.match.kind,'ready')
  assert.equal(row.ops,2)
  S.decide(s,'R00016','撤回',{reason:'线索未明'})
  assert.deepEqual(check().counts,{ready:7,conflict:1,missing:1,pending:5,linked:3,rejected:1,ops:7,fixes:1,undos:1})
  assert.equal(check().issued.length,0)
})
test('发码不等同于出勤，冲线转入前后不重计，过滤项目与轮次不影响候选',()=>{
  const s=S.demo()
  R.apply(s,setup)
  const check=(scope={})=>A.build(s,{date,...scope})
  const status=()=>check().issued.find(a=>a.p.student==='YL2601').status
  assert.equal(check().issued.filter(x=>x.status==='未见成绩').length,4)
  const h=T.begin(s,fields)
  T.mark(h,7827);T.mark(h,8855)
  T.edit(h,1,17)
  assert.equal(status(),'冲线待转')
  assert.equal(check().waiting.length,2)
  const [r]=T.submit(s,h.id)
  assert.equal(status(),'有候选待核')
  assert.equal(check().waiting.length,1)
  assert.equal(check().counts.pending,1)
  S.decide(s,r.id,'拒配',{reason:'待核实'})
  assert.equal(status(),'有拒配待查')
  S.decide(s,r.id,'撤回',{reason:'补充凭据'})
  S.decide(s,r.id,'关联',{student:'YL2601',reason:'发码收据'})
  assert.equal(status(),'本人已关联')
  assert.equal(check({round:1}).rows.length,0)
  assert.equal(check({event:100}).issued.filter(q=>q.status==='未见成绩').length,4)
  assert.equal(check({venue:'B'}).issued.length,0)
  assert.equal(check({event:'50',round:'2'}).counts.ops,3)
  assert.match(A.report(check()),/H0001 #2/)
  assert.match(A.report(check()),/P0001/)
})
test('两人同号一条冲突成绩，确认一人的成绩不算另一人的，撤销安排不再列入发码',()=>{
  const s=S.demo()
  R.apply(s,setup)
  R.apply(s,{...setup,group:1,student:'YL2605',bib:17},true)
  const [r]=S.add(s,[fields],'手工录入')
  const check=()=>A.build(s,{date})
  assert.equal(check().counts.conflict,1)
  assert.equal(check().issued.filter(x=>x.status==='有候选待核').length,2)
  S.decide(s,r.id,'关联',{student:'YL2605',reason:'二班纸单'})
  assert.equal(check().issued.find(q=>q.p.student==='YL2601').status,'同号已归他人')
  assert.equal(check().issued.filter(q=>q.status==='本人已关联').length,1)
  R.apply(s,{cancel:'P0005',reason:'更正'},true)
  assert.equal(check().issued.length,4)
  assert.equal(check().counts.linked,0)
  assert.equal(check().counts.pending,1)
})
