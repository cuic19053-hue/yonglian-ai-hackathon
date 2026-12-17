import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
import O from '../order.js'
import T from '../timing.js'
import L from '../lane.js'
import A from '../archive.js'

const wrong='17 26 31 28',truth='17 31 26 28'
const lane={grid:'1=031 2=028 3=017 4=026',finish:'3 1 4 2'}
function fixture(){
  const s=S.demo(),h=L.demo(s)
  const save=(options={})=>O.commit(s,h.id,{first:wrong,second:wrong,mode:'send',note:'合成起跑及独立终点卡',checked:true,lane,...options})
  return {s,h,save}
}

test('分道 · 同源错误两端保留，人工改正只补两笔，不写学员、不改变时间',()=>{
  const {s,h,save}=fixture()
  const ms=h.marks.map(m=>m.ms)
  assert.deepEqual(O.inspect(s,h,wrong,wrong).ready,[1,2,3,4])
  assert.deepEqual(save().sent,[1,4])
  assert.deepEqual(h.marks.map(m=>m.bib),['T-017','','','T-028'])
  assert.deepEqual(O.saved(s,h).dualReady,[2,3])
  assert.throws(()=>save(),/没有可转/)
  assert.throws(()=>save({lane:undefined}),/分道/)
  assert.throws(()=>T.submit(s,h.id),/双单/)
  assert.deepEqual(save({first:truth,second:truth}).sent,[2,3])
  assert.deepEqual(h.marks.map(m=>m.ms),ms)
  assert.equal(s.records.length,22)
  assert.ok(s.records.slice(0,4).every(r=>r.state==='pending'&&!r.student))
})

test('分道 · 重复道次、分道重号、未知、漏位与划掉均不猜测',()=>{
  const {s,h}=fixture()
  const examine=patch=>O.inspect(s,h,truth,truth,{...lane,...patch})
  assert.deepEqual(examine({finish:'3 1 1 2'}).held,[2,3])
  assert.deepEqual(examine({grid:'1=31 2=28 3=17 4=31'}).held,[2,3])
  assert.deepEqual(examine({finish:'3 1 ? 2'}).held,[3])
  assert.deepEqual(examine({grid:'3=17 1=? 4=26'}).held,[2,4])
  for(const finish of ['3 1 4','3,,1 4 2','3 1 13 2','3 1 0 2','3 1 -1 2']) assert.throws(()=>examine({finish}))
  for(const grid of ['1=1 1=2','0=1','2=000','2=1000','']) assert.throws(()=>examine({grid}))
  T.discard(h,2,'误触测试')
  assert.deepEqual(examine({finish:'3 4 4 2'}).ready,[1,3,4])
})

test('分道 · 24 种道次排列 × 24 种同错排列，只能收紧原双单',()=>{
  const {s,h}=fixture()
  function permutations(list){
    if(!list.length)return [[]]
    return list.flatMap(x=>permutations(list.filter(y=>y!==x)).map(z=>[x,...z]))
  }
  const cases=permutations([1,2,3,4])
  for(const finish of cases)for(const observed of cases){
    const seq=observed.join(' ')
    const v=O.inspect(s,h,seq,seq,{grid:'1=1 2=2 3=3 4=4',finish:finish.join(' ')})
    assert.deepEqual(v.ready,observed.flatMap((x,i)=>x===finish[i]?[i+1]:[]))
  }
  const v=O.inspect(s,h,truth,wrong,lane)
  assert.deepEqual(v.ready,[1,4])
  assert.equal(O.inspect(s,h,'? ? ? ?',truth,lane).ready.length,0)
})

test('分道 · 后补道次卡可阻止既有唯一候选，已关联需人工撤回，未确认不得转',()=>{
  const {s,h,save}=fixture()
  assert.throws(()=>save({checked:false}),/勾选/)
  save({lane:undefined})
  const [r,q]=s.records.slice(1,3)
  const student=S.match(r).exact[0].student.id
  S.decide(s,r.id,'关联',{student})
  save({mode:'file'})
  assert.match(S.orderIssue(s,r),/分道/)
  assert.equal(r.state,'linked')
  assert.throws(()=>S.decide(s,q.id,'关联',{student:S.match(q).exact[0].student.id}),/分道/)
  S.decide(s,r.id,'撤回',{reason:'查起跑卡'})
  assert.ok(!S.trend(s.records,student,r.event).rows.includes(r))
  assert.throws(()=>S.decide(s,r.id,'关联',{student}),/分道/)
  assert.equal(A.validate(s).heats[0],h)
})

test('分道 · 备份重算凭据和转入位，可说明原因退回手工',async()=>{
  const {s,h,save}=fixture()
  save()
  assert.deepEqual((await A.decode(await A.encode(s))).state,s)
  for(const patch of [{lane:{...lane,finish:'3 4 1 2'}},{lane:{...lane,grid:'1=31'}},{consensus:[1,2,3,4]},{sent:[1,2]}]){
    const bad=structuredClone(s)
    Object.assign(bad.heats[0].orders[0],patch)
    assert.throws(()=>A.validate(bad))
  }
  save({mode:'release',note:'凭据不适用，另行核查'})
  assert.equal(O.active(h),false)
  T.edit(h,2,'31')
  T.submit(s,h.id)
  assert.equal(A.validate(s).records.length,21)
})

test('分道 · 课时补正不沿用旧卡，重新核查才可转，合成演练分轮复用',()=>{
  const {s,h,save}=fixture()
  save({mode:'file'})
  T.revise(h,{...h,round:3,reason:'录错轮次'})
  assert.deepEqual(O.saved(s,h).ready,[])
  assert.deepEqual(O.saved(s,h).held,[1,2,3,4])
  assert.throws(()=>save({laneVersion:0}),/补正/)
  assert.deepEqual(save({laneVersion:1}).sent,[1,4])
  assert.equal(s.records[0].round,3)
  assert.equal(L.demo(s).round,2)
})

test('分道 · 已填号冲突和 T-023 多候选不被绕过，独立卡也同错时仍会漏检',()=>{
  const {s,h}=fixture()
  const shared=O.inspect(s,h,wrong,wrong,{...lane,finish:'3 4 1 2'})
  assert.deepEqual(shared.ready,[1,2,3,4])
  T.edit(h,2,26)
  assert.deepEqual(O.inspect(s,h,truth,truth,lane).held,[2])
  const a='23 31 26 28'
  const v=O.inspect(s,h,a,a,{...lane,grid:'1=31 2=28 3=23 4=26'})
  assert.equal(v.rows[0].candidate,'有冲突')
})

test('分道 · 已转双错单改互锁，成对更正一次写入两笔日志，不使用过渡编号',async()=>{
  const {s,h,save}=fixture()
  save({lane:undefined})
  const raw=structuredClone(h.marks)
  const rows=s.records.slice(1,3)
  for(const [i,bib] of [[0,31],[1,26]]){
    const r=rows[i]
    assert.throws(()=>S.decide(s,r.id,'更正',{reason:'模拟原流程改号',fields:{...r,bib}}),/重复风险/)
  }
  save({mode:'file',first:truth,second:truth})
  assert.deepEqual(S.pairPreview(s,h.id).map(p=>p.n),[2,3])
  const original=structuredClone(s)
  const input={reason:'道次与修正双单核准',checked:true,version:2}
  for(const patch of [{checked:false},{reason:''},{version:1}]){
    assert.throws(()=>S.correctPair(s,h.id,{...input,...patch}))
    assert.deepEqual(s,original)
  }
  S.correctPair(s,h.id,input)
  assert.deepEqual(h.marks,raw)
  assert.deepEqual(rows.map(r=>[r.bib,r.score,r.state]),[['T-031',8.05,'pending'],['T-026',8.44,'pending']])
  assert.equal(S.pairPreview(s,h.id).length,0)
  assert.throws(()=>S.correctPair(s,h.id,input))
  assert.ok(s.log.slice(0,2).every(l=>l.action==='更正'&&l.reason.includes('R00020/R00021')))
  assert.deepEqual((await A.decode(await A.encode(s))).state,s)
})

test('分道 · 已关联、未核准、跨轮、凭据缺失、第三条冲突均不能成对更正',()=>{
  const {s,h,save}=fixture()
  save({lane:undefined})
  const r=s.records[1]
  S.decide(s,r.id,'关联',{student:S.match(r).exact[0].student.id})
  save({mode:'file',first:truth,second:truth})
  assert.deepEqual(S.pairPreview(s,h.id),[])
  S.decide(s,r.id,'撤回',{reason:'查独立证据'})
  save({mode:'file',first:truth,second:truth,lane:{...lane,finish:'3 ? 4 2'}})
  assert.deepEqual(S.pairPreview(s,h.id),[])
  save({mode:'file',first:truth,second:truth})
  const other=structuredClone(s)
  other.records[1].round=2
  assert.deepEqual(S.pairPreview(other,h.id),[])
  s.records.push({...r,id:'R12345'})
  const snap=structuredClone(s)
  assert.throws(()=>S.correctPair(s,h.id,{reason:'复核',checked:true,version:4}),/重复风险/)
  assert.deepEqual(s,snap)
})
