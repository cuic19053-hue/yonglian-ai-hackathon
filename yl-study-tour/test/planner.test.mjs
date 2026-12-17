import test from 'node:test'
import assert from 'node:assert/strict'
import core from '../core.js'
const {examples, plan, minutes, clock, routes, rainPlan, taskFor, validate}=core

function audited(data,r) {
  const {sites,input:f}=data
  assert.equal(r.ok,true,JSON.stringify(r.errors))
  assert.ok(r.finish-r.start<=f.duration)
  assert.ok(r.finish<=1080)
  assert.ok(r.fee<=f.budget)
  assert.equal(r.groups.reduce((n,g)=>n+g.size,0),f.count)
  assert.ok(r.groups[0].size-r.groups.at(-1).size<=1)
  assert.equal(new Set(r.order).size,r.order.length)
  assert.equal(r.order.reduce((fee,id)=>fee+sites.find(s=>s.id===id).cost,0),r.fee)
  assert.equal(r.start,minutes(f.start))
  for (const [i,id] of Object.entries(data.locks))assert.equal(r.order[i],id)
  for(const [i,round] of r.rounds.entries()) {
    const previous=r.rounds[i-1]
    assert.equal(round.depart,i?previous.finish+previous.rest:r.start+10)
    assert.equal(round.begin-round.depart,round.travel+round.wait)
    assert.equal(new Set(r.groups.map(g=>g.visits[i].id)).size,r.groups.length)
    for(const g of r.groups){
      const v=g.visits[i],s=sites.find(s=>s.id===v.id)
      assert.ok(g.size<=Math.min(s.capacity,30))
      assert.ok(s.enabled && s.minGrade<=f.grade)
      assert.ok(round.begin>=minutes(s.open))
      assert.ok(round.finish<=minutes(s.close))
      assert.ok(round.finish-round.begin>=s.duration)
      assert.ok(v.walk<=round.travel)
      assert.equal(v.walk,Math.ceil(v.meters/r.speed))
      if(f.weather===2) assert.ok(s.rain)
    }
  }
  for(const g of r.groups) {
    assert.deepEqual(g.visits.map(v=>v.id).sort(),[...r.order].sort())
    const path=['gate',...g.visits.map(v=>v.id),'gate']
    assert.equal(g.meters,path.slice(1).reduce((m,to,i)=>m+routes[path[i]][to].meters,0))
    assert.ok(g.back+r.rounds.at(-1).finish<=r.returnAt)
  }
  assert.equal(r.returnAt+10,r.finish)
}

test('default assignment is deterministic and every group can complete it',()=>{
  const d=examples(), before=structuredClone(d)
  const r=plan(d)
  audited(d,r)
  assert.deepEqual(r,plan(d));assert.deepEqual(d,before)
  assert.deepEqual(r.order,['craft','farm','pet','cabin'])
  assert.equal(r.fee,82);assert.equal(r.groups.length,3)
  assert.equal(clock(r.finish),'11:53')
  assert.equal(r.groups[0].meters,1301)
})

test('higher headcounts split evenly, and a 150-person six-way rotation remains disjoint',()=>{
  for(const n of [1,31,71,76,118,149,150]){
    const d=examples()
    Object.assign(d.input,{count:n,budget:180,duration:300})
    const r=plan(d)
    audited(d,r)
    if(n===150)assert.equal(r.groups.length,6)
  }
})

test('different grades change reachability and walking speed',()=>{
  const d=examples()
  d.input.grade=0
  const young=plan(d)
  audited(d,young)
  assert.equal(young.order.includes('water'),false)
  d.input.grade=3
  const older=plan(d)
  audited(d,older)
  assert.ok(older.speed>young.speed)
  assert.notEqual(taskFor(d.sites[0],d,older).level,taskFor(d.sites[0],examples(),young).level)
})

test('opening times can add waiting and exact close is allowed',()=>{
  const d=examples()
  d.input.count=12
  d.sites.forEach(s=>s.enabled=s.id==='craft')
  d.sites[0].open='09:34'
  d.sites[0].close='09:59'
  const r=plan(d)
  audited(d,r)
  assert.equal(r.rounds[0].wait,20)
  d.sites[0].close='09:58'
  const failure=plan(d)
  assert.ok(!failure.ok)
  assert.match(failure.errors.join(''),/09:58.*09:59/)
})

test('budget, duration, grade, availability and capacity conflicts explain themselves',()=>{
  const d=examples()
  d.input.budget=10
  assert.match(plan(d).errors.join(''),/至少需 50 元.*超出预算 40/)
  d.input.budget=100;d.input.duration=60
  assert.match(plan(d).errors.join(''),/最短需/)
  d.input.duration=180;d.input.count=91;d.input.weather=2
  assert.match(plan(d).errors.join(''),/最多容纳 90 人/)
  d.input.start='17:30'
  assert.match(plan(d).errors.join(''),/没有符合/)
  d.input.start='08:00';d.input.weather=0;d.input.grade=0;d.locks={0:'water'}
  assert.match(plan(d).errors.join(''),/最低学段/)
  d.sites[5].enabled=false
  assert.match(plan(d).errors.join(''),/已停用/)
})

test('replanning and a requested alternative both retain pinned A-rounds',()=>{
  const d=examples()
  d.locks={0:'craft',2:'pet'}
  const r=plan(d)
  const other=plan(d,r.order.join(','))
  audited(d,r);audited(d,other)
  assert.notDeepEqual(r.order,other.order)
  d.sites.find(s=>s.id==='pet').capacity=10
  assert.match(plan(d).errors.join(''),/当前最多容纳.*锁定/)
  d.locks={0:'craft',1:'craft'}
  assert.ok(plan(d).invalid)
})

test('rain comparison preserves current plan and flags release of incompatible pins',()=>{
  const d=examples()
  d.locks={2:'pet'}
  const prev=structuredClone(d)
  const alt=rainPlan(d)
  assert.deepEqual(d,prev)
  assert.equal(alt.released,true)
  assert.match(alt.originalErrors.join(''),/雨天/)
  audited(alt.data,alt.result)
  assert.equal(alt.result.history.id,'rain')
  assert.equal(alt.result.fee,60)
  d.locks={0:'farm'}
  const pinned=rainPlan(d)
  assert.equal(pinned.released,false)
  assert.equal(pinned.result.order[0],'farm')
  d.input.count=95
  assert.ok(!rainPlan(d).result.ok)
})

test('empty, fractional and out-of-range inputs are rejected with no spurious result',()=>{
  for (const [key,value] of Object.entries({grade:9,count:null,duration:59,budget:-1,start:'12:60',weather:3,topics:[],history:'missing',inspiration:'missing'})) {
    const d=examples()
    d.input[key]=value
    assert.ok(plan(d).invalid,key)
  }
  for(const x of [0,181,24.5,NaN,Infinity,'72']){
    const d=examples();d.input.count=x
    assert.ok(plan(d).invalid)
  }
  for (const fields of [{open:'18:00'},{open:'07:59'},{capacity:0},{duration:10},{cost:-4},{task:'  '},{topics:[]}]){
    const d=examples();Object.assign(d.sites[1],fields)
    assert.ok(validate(d).length)
  }
})

test('case selection and material edits reach the plan and task cards',()=>{
  const d=examples()
  d.input.history='maker';d.input.inspiration='story'
  d.ideas[1].method='每站写下一个关于种子的发现'
  const r=plan(d)
  audited(d,r)
  assert.equal(r.history.id,'maker')
  assert.notDeepEqual(r.order,plan(examples()).order)
  assert.equal(taskFor(d.sites[0],d,r).extension,d.ideas[1].method)
})

test('route graph is connected, symmetric and shortest under the simulated weights',()=>{
  for(const [a,row] of Object.entries(routes))for(const [b,v] of Object.entries(row)){
    assert.equal(v.meters,routes[b][a].meters)
    let x=a,sum=0
    for(const {idx,reverse} of v.edges){
      const [c,d,m]=core.roads[idx]
      assert.equal(x,reverse?d:c)
      x=reverse?c:d;sum+=m
    }
    assert.equal(x,b);assert.equal(sum,v.meters)
    for(const c in routes)assert.ok(v.meters<=routes[a][c].meters+routes[c][b].meters)
  }
})

test('varied classroom constraints never yield a double booking or a late visit',()=>{
  for(let i=0;i<80;i++){
    const d=examples()
    Object.assign(d.input,{duration:60+(i*53)%241,grade:i%4,count:1+i*17%155,start:clock(480+i*37%501),weather:i%3,budget:35+i*13%120})
    if(i%4===0)d.locks={1:'cabin'}
    const r=plan(d)
    if(r.ok)audited(d,r)
    else assert.ok(r.errors.length)
  }
})

test('rain substitution removes only impossible locks and keeps all compatible ones',()=>{
  const d=examples()
  d.locks={0:'craft',1:'farm',2:'pet'}
  const alt=rainPlan(d)
  audited(alt.data,alt.result)
  assert.deepEqual(alt.data.locks,{0:'craft',1:'farm'})
  assert.deepEqual(alt.removed,[{round:3,id:'pet'}])
  assert.deepEqual(alt.result.order,plan(alt.data).order)
  assert.equal(d.locks[2],'pet')
})
