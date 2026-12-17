import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import W from '../workflow.js'
import F from '../field.js'
import Coach from '../coach.js'

// 只冻结本测试的日期。旧团原有确认、场次、名单与四类成本从真实模块生成。
function sample(t,index=0){
  const r=C.parse(C.samples[index][1]).req
  t.mock.timers.enable({apis:['Date'],now:new Date(r.date+'T08:10:00')})
  const d=W.change({id:'YL-TEST',batch:'AABBCCDD',source:'模拟',roster:[],selected:[],rate:12,
    custom:{},rain:false,entries:[],meet:{time:'08:45',place:'模拟南门',guide:'模拟领队',code:'TEST'}},r)
  W.confirm(d);W.confirm(d,true)
  const p=W.plan(d),q=W.quote(d),work=Coach.simulate(d,p,q)
  const evaluate=()=>Coach.evaluate(d,p,q,work)
  const adopt=(preview=evaluate())=>Coach.adopt(d,p,q,work,preview,true)
  return {d,p,q,work,evaluate,adopt}
}
test('同表对照，最低标价失效，可行最低多换一天，少换多花 80 元',t=>{
  const {d,p,q,work,evaluate}=sample(t),copy=structuredClone(d)
  const {blind,cheap,best,feasible,count}=evaluate()
  assert.deepEqual([feasible,count],[3,9])
  assert.deepEqual([blind.amount,blind.invalid.length,blind.changes],[168000,1,['2027-04-17']])
  assert.match(blind.invalid[0].errors.join(),/过期/)
  assert.deepEqual([cheap.amount,cheap.changes.length],[268000,2])
  assert.deepEqual([best.amount,best.changes],[276000,['2027-04-18']])
  assert.deepEqual([q.total,best.cost,best.fee,best.total],[938739,938160,112579,1050739])
  assert.throws(()=>Coach.adopt(d,p,q,work,evaluate(),false),/核对回执/)
  assert.deepEqual(d,copy)
})
test('按需求过滤，数量等于 12 可用，少一座、缺值、超上限、小数和太晚均拦截',t=>{
  const {work,evaluate,adopt}=sample(t)
  const x=work.days[1].offers[1]
  x.cap='12'
  assert.equal(evaluate().best.total,992499)
  const good={...x}
  work.days[1].offers[2].checked=false
  for(const [key,value] of [['cap',11],['cap',40],['cap',''],['cap',12.1],['price',0],['price',1.2],
    ['price',''],['arrival','09:01'],['arrival',''],['until','2027-02-29T09:10'],['until',''],['checked',false]]){
    Object.assign(x,good,{[key]:value})
    assert.equal(evaluate().feasible,0,key+'='+value)
    assert.throws(()=>adopt(),/无可用车队/)
  }
})
test('最低标价无需默认回执，整团已回也不能伪造日留位，其他类别阻塞仍有效',t=>{
  const {d,p,q,work}=sample(t)
  d.responses={'0-0':{status:'manual',price:880,cap:19,until:'2027-05-01',spec:W.spec(d,0)},
    '2-0':{status:'pending'}}
  const next=W.quote(d),blank=Coach.prepare(d,p,next)
  assert.equal(Coach.evaluate(d,p,q,blank).feasible,0)
  assert.equal(blank.days[0].offers[0].until,'')
  assert.match(blank.days[0].offers[0].source,/人工回价/)
  const r=Coach.evaluate(d,p,next,work)
  assert.match(r.stop,/待回价/)
  assert.throws(()=>Coach.adopt(d,p,next,work,r,true),/待回价/)
  assert.throws(()=>Coach.adopt({...d,settled:true},p,q,work,r,true),/已结算/)
})
test('时钟到点后禁止沿用旧推荐，采用后不得静默改选，报价和材料都重验',t=>{
  const {work,evaluate,adopt}=sample(t)
  Object.assign(work.days[1].offers[1],{cap:12,until:'2027-04-17T08:11'})
  const preview=evaluate(),next=adopt(preview)
  assert.deepEqual(next.coach.picks,[0,1])
  W.confirm(next)
  t.mock.timers.tick(60000)
  assert.equal(evaluate().best.list[1].j,2)
  assert.throws(()=>adopt(preview),/推荐已变化/)
  assert.match(W.quote(next).blocked[0].reason,/过期/)
  assert.deepEqual(next.coach.picks,[0,1])
  assert.throws(()=>W.confirm(next,true),/须复核/)
  assert.throws(()=>W.confirm({...next,quoted:false}),/须复核/)
})
test('一日无解与跨日无共同车队分别解释，限制不放宽',t=>{
  const {work,evaluate,adopt}=sample(t)
  work.same=true
  assert.deepEqual(adopt().coach.picks,[2,2])
  work.days[0].offers[2].checked=false
  assert.match(evaluate().stop,/没有全程/)
  work.same=false
  assert.deepEqual(adopt().coach.picks,[0,2])
  work.days[1].offers[2].cap=0
  assert.match(evaluate().stop,/04-18 无可用/)
})
test('只换第二天，复核交通费用，保留全量站点、其他回价、名单、证据与旧版',t=>{
  const {d,p,q,work,adopt}=sample(t)
  d.entries=q.rows.map((x,i)=>W.linkEntry(d,{cat:i,cost:x.amount,bill:x.amount,files:[]},null,i+1))
  const copy=structuredClone(d),next=adopt()
  work.days[1].offers[2].price=1
  const current=W.quote(next)
  assert.deepEqual([next.docs,next.quoted,next.settled],[false,false,undefined])
  assert.deepEqual(W.plan(next),p)
  assert.deepEqual(next.roster,d.roster)
  assert.deepEqual(next.entries,d.entries)
  assert.deepEqual(current.rows.slice(1),q.rows.slice(1))
  assert.deepEqual(next.entries.map(x=>x.basis===current.bases[x.cat]),[false,true,true,true])
  assert.equal(current.rows[0].amount,276000)
  W.confirm(next);W.confirm(next,true)
  const diff=F.impact(copy.versions.at(-1),next.versions.at(-1))
  assert.deepEqual([diff.days,diff.routes,diff.docs],[[1],[],[['用车'],[],[],[],[]]])
  assert.deepEqual(next.versions.slice(0,2),copy.versions)
  assert.deepEqual([next.qRev,next.mRev],[2,2])
  assert.deepEqual(d,copy)
})
test('改天数要重新点选，单日改雨只重询受影响天，变更集合使首日回执失效',t=>{
  const {adopt}=sample(t),d=adopt()
  const changed=W.change(d,{...d.r,days:'1'})
  assert.equal(changed.coach,undefined)
  assert.ok(changed.needsVendor.includes(0))
  assert.throws(()=>W.confirm(changed),/重新选择/)
  const wet=W.weatherChange(d,1),q=W.quote(wet)
  assert.deepEqual(q.rows[0].services.map(x=>x.errors.length>0),[false,true])
  const renewed=Coach.prepare(wet,W.plan(wet),q)
  assert.deepEqual(renewed.days[0],d.coach.work.days[0])
  assert.ok(renewed.days[1].offers.every(x=>!x.checked))
  d.meet.time='08:44'
  assert.match(W.quote(d).blocked[0].reason,/04-17.*条件已变/)
})
test('全日无调整时保持原车队，同价参考不能误算用车变动',t=>{
  const {d,work,adopt}=sample(t,2)
  const row=work.days[0].offers[d.selected[0]]
  row.until='2027-06-09T08:30'
  const next=adopt()
  assert.equal(W.quote(d).total,W.quote(next).total)
  const diff=F.impact(d.versions.at(-1),W.snapshot(next,true))
  assert.deepEqual(diff.days,[])
  assert.deepEqual(diff.docs[0],[])
  t.mock.timers.tick(35*60000)
  assert.match(W.quote(next).blocked[0].reason,/已到集合/)
})
