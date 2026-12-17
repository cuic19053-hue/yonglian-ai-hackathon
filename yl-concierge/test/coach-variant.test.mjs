import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import W from '../workflow.js'
import F from '../field.js'
import Coach from '../coach.js'

// 核心逻辑完成后的独立输入。手工构造逐日回执，未调用模拟按钮的生成器。
function run(t,prices,late){
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-08-20T07:42:00')})
  const r={...C.parse(C.samples[1][1]).req,date:'2027-08-20',adults:'23',children:'0',days:'3'}
  const d=W.change({id:'TEST',batch:'VARIANT',source:'合成',roster:[],selected:[],rate:9,
    custom:{},rain:false,entries:[],meet:{time:'08:30',place:'模拟集合点'}},r)
  W.confirm(d);W.confirm(d,true)
  const p=W.plan(d),q=W.quote(d),work=Coach.prepare(d,p,q)
  assert.equal(d.selected[0],1)
  for(const [i,day] of work.days.entries())day.offers=prices[i].map((price,j)=>({
    price,cap:[19,23,31][j],checked:true,source:'独立合成回执 '+i+'-'+j,
    until:'2027-08-20T08:15',arrival:late&&i===2&&j===1?'09:02':'08:20'
  }))
  const result=Coach.evaluate(d,p,q,work)
  const next=Coach.adopt(d,p,q,work,result,true)
  const b=W.quote(next)
  assert.deepEqual(W.plan(next),p)
  assert.equal(b.total,result.best.total)
  const brief=x=>[x.amount/100,x.invalid.length,x.changes.length,x.list.map(y=>y.name).join('/')]
  t.diagnostic(JSON.stringify({unit:'元',count:result.count,feasible:result.feasible,stops:p.count,
    blind:brief(result.blind),cheap:brief(result.cheap),best:brief(result.best),
    cost:[q.cost/100,b.cost/100],total:[q.total/100,b.total/100]}))
  return {...result,d,next}
}
test('留出变体，23 名成人、三天、9%，末日原车迟到两分钟',t=>{
  const {count,feasible,blind,cheap,best,d,next}=run(t,[[880,1360,1190],[880,1360,1470],[880,1360,1620]],true)
  assert.deepEqual([count,feasible,blind.invalid.length],[27,4,3])
  assert.deepEqual([cheap.amount,cheap.changes.length],[417000,2])
  assert.deepEqual([best.amount,best.changes.length],[434000,1])
  assert.deepEqual(next.coach.picks,[1,1,2])
  assert.deepEqual(F.impact(d.versions.at(-1),W.snapshot(next,true)).days,[2])
})
test('反例，最低标价正好是全部可行的原选，不应声称有改进',t=>{
  const {feasible,blind,cheap,best,next}=run(t,Array(3).fill([1490,1360,1610]),false)
  assert.equal(feasible,8)
  assert.deepEqual(next.coach.picks,[1,1,1])
  assert.deepEqual(blind,best)
  assert.deepEqual(best,cheap)
  assert.equal(best.changes.length,0)
})
