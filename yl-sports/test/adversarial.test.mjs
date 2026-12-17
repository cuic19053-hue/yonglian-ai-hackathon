import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
import A from '../archive.js'

// Independent, time-resolved attendance slips. No call to match() builds the oracle.
const date='2026-12-15'
const cases=[
  ['15:59','A',17,[]],
  ['16:00','A',17,['YL2601']],
  ['16:29','A',23,['YL2602']],
  ['16:30','A',23,['YL2602','YL2605']],
  ['16:59','A',23,['YL2602','YL2605']],
  ['17:00','A',23,['YL2605']],
  ['17:30','A',23,[]],
  ['16:42','B',17,[]],
  ['16:42','B',99,[]],
  ['16:42','B',15,['YL2608']],
  ['17:00','C',41,['YL2611']],
  ['18:00','C',41,[]]
]
test('独立签到边界表，逐个尝试12位模拟学员及无效号，不能越过候选集',()=>{
  let refused=0,accepted=0
  for(const [time,venue,bib,allowed] of cases){
    for(const [event,score,round] of [[50,8.19,1],[400,71.92,7]]){
      const fields={date,time,venue,bib,event,score,round}
      const state={records:[],seq:0,log:[]}
      const [r]=S.add(state,[fields],'手工录入',undefined,true)
      assert.deepEqual(S.match(r).exact.map(c=>c.student.id).sort(),allowed)
      assert.equal(r.state,'pending')
      if(allowed.length>1)for(const id of allowed)
        assert.throws(()=>S.decide(state,r.id,'关联',{student:id}),/依据/)
      for(const id of [...S.PEOPLE.map(p=>p.id),'YL9999']){
        const trial=structuredClone(state)
        const decide=()=>S.decide(trial,r.id,'关联',{student:id,reason:'模拟点名凭据'})
        if(allowed.includes(id)){
          accepted++
          assert.equal(decide().student,id)
          assert.equal(S.trend(trial.records,id,String(event)).rows.length,1)
          A.validate(trial)
        }else{
          refused++
          assert.throws(decide,/候选人/)
          assert.deepEqual(trial,state)
        }
      }
    }
  }
  assert.equal(accepted,18)
  assert.equal(refused,294)
})

test('反例：两人同号且操作者填了错误依据，无法靠成绩纠正，须撤回核查',()=>{
  const s=S.demo()
  const r=s.records.find(row=>row.time==='16:38'&&row.bib==='T-023')
  const wrong='YL2602',right='YL2605'
  const count=id=>S.trend(s.records,id,'100').rows.length
  const original=count(wrong)
  S.decide(s,r.id,'关联',{student:wrong,reason:'合成反例，误看成一班'})
  assert.equal(count(wrong),original+1)
  S.decide(s,r.id,'撤回',{reason:'换班纸单显示二班'})
  assert.equal(count(wrong),original)
  assert.equal(r.student,'')
  S.decide(s,r.id,'关联',{student:right,reason:'模拟点名表二班'})
  assert.equal(count(right),1)
  assert.equal(s.log[1].before.student,wrong)
  assert.equal(s.log[0].after.student,right)
  A.validate(s)
})
