import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
import R from '../roster.js'
import T from '../timing.js'
import A from '../archive.js'
function sample(){
  const s=S.demo()
  const h=T.begin(s,{date:'2026-12-17',time:'13:17',venue:'A',event:50,round:2})
  T.mark(h,7685); T.mark(h,7827); T.mark(h,8390)
  T.edit(h,1,'17')
  T.discard(h,3,'误触')
  const [row]=T.submit(s,h.id)
  R.apply(s,{date:h.date,start:'13:00',end:'14:00',venue:'A',bib:17,group:0,student:'YL2601',reason:'测试纸单'})
  S.decide(s,row.id,'关联',{student:'YL2601',reason:'按点名表确认'})
  S.decide(s,row.id,'更正',{reason:'纸单',fields:{...row,bib:31}})
  return s
}
test('旧版无轮次无新快照字段也可校验和往返',async()=>{
  const old=S.demo()
  old.log.forEach(l=>{ delete l.after.reviewState; if(l.before) delete l.before.reviewState })
  const stored=await A.encode(old)
  assert.deepEqual((await A.decode(stored)).state,old)
  await assert.rejects(()=>A.decode(stored.replace('7.86','6.29')),/改变/)
  await assert.rejects(()=>A.decode('not JSON'),/JSON/)
})
test('完整恢复原始读数、补号待办、学员发码、编号前后变化及来源',async()=>{
  const s=sample(), raw=await A.encode(s), copy=(await A.decode(raw)).state
  assert.deepEqual(copy,s)
  assert.equal(T.pending(copy)[0].m.n,2)
  assert.equal(copy.log[0].before.bib,'T-017')
  assert.equal(copy.records[0].bib,'T-031')
  assert.equal(copy.records[0].state,'pending')
  assert.equal(copy.heats[0].marks[0].ms,7685)
})
test('异常标记、错误身份、重复轮次、断裂历史及无对应读数的档案均拒绝',()=>{
  const mutations=[
    s=>s.records[0].source='<svg>',
    s=>s.log[0].reason='伪修改',
    s=>s.log[0].before.student='YL2603',
    s=>s.log.splice(0,1),
    s=>s.records.at(-1).student='YL2605',
    s=>s.seq=2,
    s=>s.records[1]={...s.records[0],id:s.records[1].id},
    s=>s.plans[0].group=9,
    s=>s.plans[0].start='24:00',
    s=>s.plans[0].date='invalid',
    s=>s.heats[0].marks[0].ms+=100,
    s=>s.heats[0].marks[2].history[0].note='不一致',
    s=>s.heats=[],
    s=>s.records[1].extra='unsupported'
  ]
  for(const change of mutations){
    const data=sample()
    change(data)
    assert.throws(()=>A.validate(data),/校验未通过/,String(change))
  }
})
