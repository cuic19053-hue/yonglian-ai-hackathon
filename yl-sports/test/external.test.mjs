import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
import T from '../timing.js'
import A from '../archive.js'
import C from '../reconcile.js'
const group={date:'2026-12-15',time:'16:52',venue:'A',event:50,times:'7.86 017\n8.05\n8.05 023'}
test('外部秒表只抄确定读数，不重排也不补空号，异常或重抄不改库',()=>{
  const s=S.demo(),initial=structuredClone(s)
  for(const times of ['','?','7.777','10 15 32','7.8\n7.5','6.5\n\n7.2','8 0','601','1\n'.repeat(201)]){
    assert.throws(()=>T.transcribe(s,{...group,times}))
    assert.deepEqual(s,initial)
  }
  const h=T.transcribe(s,group)
  assert.equal(s.records.length,18)
  assert.deepEqual(h.marks.map(m=>m.ms),[7860,8050,8050])
  assert.deepEqual(h.marks.map(m=>m.bib),['017','','023'])
  assert.throws(()=>T.transcribe(s,{...group,times:'7.86\n8.05\n8.05'}),/H0001/)
  assert.equal(s.heats.length,1)
  assert.deepEqual(T.submit(s,h.id).map(S.status),['ready','conflict'])
  assert.equal(T.pending(s)[0].m.n,2)
  assert.match(T.report(s),/外部秒表/)
})
test('补正只影响尚未转入的读数，跨日可追溯，已关联成绩不跟随待办变化',async()=>{
  const s=S.demo(),h=T.transcribe(s,group)
  const [r]=T.submit(s,h.id)
  S.decide(s,r.id,'关联',{student:'YL2601'})
  const initial=structuredClone(s.records)
  assert.throws(()=>T.revise(h,{...group,reason:'无改动'}),/至少/)
  assert.throws(()=>T.revise(h,{...group,round:1}),/依据/)
  const date='2026-12-18'
  T.revise(h,{...group,date,round:'3',reason:'混组核实'})
  assert.deepEqual(s.records,initial)
  assert.equal(T.context(h,h.marks[0]).date,group.date)
  assert.equal(T.pending(s)[0].h.date,date)
  assert.ok(C.dates(s).includes(date))
  assert.equal(C.build(s,{date,round:3}).waiting.length,1)
  const clone=(await A.decode(await A.encode(s))).state
  assert.deepEqual(clone,s)
  T.edit(h,2,'099')
  const [last]=T.submit(s,h.id)
  assert.equal(last.source,'外部秒表')
  assert.equal(last.finish,'H0001 #2')
  assert.equal(last.round,3)
  assert.equal(last.score,8.05)
  assert.equal(last.state,'pending')
  assert.deepEqual((await A.decode(await A.encode(s))).state,s)
  assert.throws(()=>T.revise(h,{...group,reason:'不能覆盖'}),/逐条/)
  h.marks[1].version=2
  assert.throws(()=>A.validate(s),/版本/)
})
test('现场同分钟撞单后补正轮次，不需重做秒表',()=>{
  const s=S.demo()
  for(const [i,ms] of [7540,7643].entries()){
    const h=T.begin(s,{...group,round:1},true)
    T.mark(h,ms)
    T.edit(h,1,'17')
    if(i){
      assert.throws(()=>T.submit(s,h.id),/重复/)
      T.revise(h,{...group,round:2,reason:'核实次序'})
    }
    const [r]=T.submit(s,h.id)
    assert.equal(r.round,i+1)
    S.decide(s,r.id,'关联',{student:'YL2601',reason:'核实轮次'})
  }
  assert.equal(S.trend(s.records,'YL2601','50').delta,.1)
  assert.equal(s.heats[0].marks[0].ms,7643)
  assert.equal(A.validate(s),s)
})
