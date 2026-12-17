import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
import R from '../roster.js'
const plan={date:'2026-12-15',start:'16:40',end:'16:50',student:'YL2605',group:0,venue:'A',bib:'17',reason:'合成点名卡'}
const off={date:'2026-12-17',time:'09:30',venue:'B',bib:'T-017',event:'100',score:15.88}
test('已确认的唯一变同号时先预览影响，撤回后移出趋势，撤销发码不自动认领',()=>{
  const state=S.demo(), row=state.records[0]
  S.decide(state,row.id,'关联',{student:'YL2601'})
  const before=structuredClone(state)
  const v=R.preview(state,plan)
  assert.deepEqual(v.reopen.map(a=>a.r.id),[row.id])
  assert.equal(v.clashes.length,1)
  assert.throws(()=>R.apply(state,plan),/同号/)
  assert.deepEqual(state,before)
  R.apply(state,plan,true)
  assert.equal(row.state,'pending')
  assert.equal(row.student,'')
  assert.equal(state.log[0].before.student,'YL2601')
  assert.equal(S.trend(state.records,'YL2601','50').rows.length,6)
  assert.equal(S.status(row,state.plans),'conflict')
  assert.match(S.exportRecords([row],state.plans),/有冲突/)
  assert.throws(()=>S.decide(state,row.id,'关联',{student:'YL2605'}),/依据/)
  S.decide(state,row.id,'关联',{student:'YL2605',reason:'换班表'})
  assert.equal(S.trend(state.records,'YL2605','50').rows.length,1)
  const cancel={cancel:'P0001',reason:'换班已撤回'}
  assert.throws(()=>R.apply(state,cancel),/受影响/)
  R.apply(state,cancel,true)
  assert.equal(row.state,'pending')
  assert.equal(S.trend(state.records,'YL2605','50').rows.length,0)
  assert.equal(S.status(row,state.plans),'ready')
  assert.match(R.report(state),/换班已撤回/)
})
test('异日整班发码后按实际场地、时间和编号生效，须补足凭据',()=>{
  const state=S.demo()
  const [row]=S.add(state,[off],'现场秒表')
  assert.equal(S.status(row),'missing')
  R.apply(state,{...plan,date:off.date,student:'class',venue:'B',start:'09:30',end:'10:00'})
  assert.equal(state.plans.length,4)
  for(const time of ['09:29','10:00'])assert.equal(S.match({...off,time},state.plans).kind,'missing')
  for(const event of S.EVENTS)assert.equal(S.match({...off,event,round:99},state.plans).exact[0].student.id,'YL2601')
  assert.throws(()=>S.decide(state,row.id,'关联',{student:'YL2601'}),/依据/)
  S.decide(state,row.id,'关联',{student:'YL2601',reason:'合成纸单'})
  assert.equal(row.student,'YL2601')
})
test('窄时间窗口替换，只影响该人，原课表在结束时恢复，发码也不能交叉覆盖',()=>{
  const state=S.demo(),r={...state.records[0],bib:'T-023'}
  R.apply(state,{...plan,bib:'077',venue:'B'})
  assert.equal(S.match(r,state.plans).exact.length,1)
  assert.equal(S.match({...r,time:'16:39'},state.plans).exact.length,2)
  assert.equal(S.match({...r,time:'16:50'},state.plans).exact.length,2)
  assert.equal(S.match({...r,venue:'B',bib:'T-077'},state.plans).exact[0].student.id,'YL2605')
  assert.throws(()=>R.apply(state,{...plan,start:'16:49',end:'17:30'}),/重叠/)
  R.apply(state,{...plan,bib:'078',start:'16:50',end:'17:31'})
  assert.equal(state.plans.length,2)
  assert.throws(()=>R.apply(state,{...plan,end:'16:30'}),/结束/)
  assert.throws(()=>R.apply(state,{...plan,reason:' '}),/凭据/)
})
test('发码之初无重叠也提示课中撞号，撤销后若恢复撞号需二次确认',()=>{
  const state=S.demo()
  const later={...plan,student:'YL2602',bib:'23',start:'16:00',end:'16:58'}
  assert.match(R.preview(state,later).clashes[0],/16:30/)
  assert.equal(R.preview(state,{...later,bib:'55'}).reopen[0].r.time,'16:04')
  R.apply(state,{...later,bib:'55'},true)
  const cancel={cancel:'P0001',reason:'回退'}
  assert.match(R.preview(state,cancel).clashes[0],/16:30/)
  assert.throws(()=>R.apply(state,cancel),/同号/)
})
