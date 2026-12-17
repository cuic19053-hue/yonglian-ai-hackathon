import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import W from '../workflow.js'
import Coach from '../coach.js'
import M from '../muster.js'

function sample(overrides={}){
  const r={...C.parse(C.samples[0][1]).req,...overrides}
  const d=W.change({id:'YL-TEST',batch:'AABBCCDD',source:'模拟',roster:[],selected:[],rate:12,
    custom:{},rain:false,entries:[],meet:{time:'08:45',place:'模拟南门',guide:'演示领队',code:'TEST'}},r)
  W.confirm(d);W.confirm(d,true)
  return d
}
const target=(d,i=0)=>({edition:M.edition(d),key:M.stops(d)[i].key})
const run=(d,op,i=0)=>M.record(d,target(d,i),op)
const batch=(d,lines)=>({type:'batch',version:M.edition(d),lines})
const first=d=>M.status(d,M.stops(d)[0])
const count=value=>({type:'count',value})
const confirm={type:'confirm'}
const all=d=>run(d,batch(d,d.roster.map(x=>x.contact).join('\n')))
test('材料与卡片全核仍从 0 点名，12 条同号漏点会保留儿童缺口',()=>{
  const d=sample(),stop=M.stops(d)[0]
  d.delivery.checked=W.checklist(d,['a','b','c','d','e']).tasks.map(x=>x.key)
  assert.equal(W.checklist(d,['a','b','c','d','e']).left,0)
  assert.equal(first(d).present.length,0)
  const lines=M.demo(d),input=M.examine(d,stop,M.edition(d),lines)
  assert.deepEqual([input.lines,input.add.length,input.duplicates,input.missed],[12,11,[0],[11]])
  const next=run(d,batch(d,lines))
  assert.deepEqual([first(next).children,first(next).excluded],[1,1])
  assert.equal(first(run(next,count(12))).canConfirm,false)
  assert.throws(()=>run(next,batch(next,lines)),/重复/)
  assert.equal(run(next,{type:'add',i:0}),next)
  assert.equal(d.muster,undefined)
  assert.deepEqual(W.quote(next),W.quote(d))
  assert.deepEqual(next.delivery,d.delivery)
  assert.deepEqual(next.roster,d.roster)
  assert.deepEqual(next.entries,d.entries)
})
test('代号按名单规则折叠大小写和全角，空行、旧版、外团、未知代号整批不记',()=>{
  const d=sample()
  const op=batch(d,'ＹＬ－０１\r\nyl-01\n yl-02 \n')
  assert.deepEqual(first(run(d,op)).present,[0,1])
  for(const version of ['','Q01-M01','DEADBEEF-Q01-M01'])assert.throws(()=>run(d,{...op,version}),/版本|版号/)
  for(const lines of ['  ','YL-01\nYL-99','YL-01\n'.repeat(121)])assert.throws(()=>run(d,batch(d,lines)))
  const bad=M.examine(d,M.stops(d)[0],op.version,'YL-01\n \nYL-99')
  assert.match(bad.error,/第 3 行/)
  assert.deepEqual([bad.add,bad.missed.length],[[],12])
  assert.throws(()=>run(d,batch(d,'YL-01'+' '.repeat(3600))),/3600/)
  assert.equal(d.muster,undefined)
  assert.throws(()=>run(d,{type:'add',i:-1}))
})
test('确认须复点相符，误点撤回使确认与复点数失效，点击或重提均幂等',()=>{
  const d=all(sample())
  for(const bad of ['','-1','07','12.0','a','100'])assert.throws(()=>run(d,count(bad)))
  for(const value of [0,11,13])assert.throws(()=>run(run(d,count(value)),confirm))
  assert.throws(()=>run(d,confirm))
  const done=run(run(d,count(12)),confirm)
  assert.ok(first(done).checked)
  assert.equal(run(done,confirm),done)
  assert.ok(!first(run(done,count(11))).checked)
  const undo=run(done,{type:'undo',i:3})
  assert.deepEqual([first(undo).missing,first(undo).count,first(undo).checked],[[3],null,false])
  assert.equal(run(undo,{type:'undo',i:3}),undo)
  assert.ok(!first(run(undo,{type:'add',i:3})).canConfirm)
})
test('每站按行程日期、离场时刻和酒店计算，下一站从零开始，清空只清本站',()=>{
  const d=run(run(all(sample()),count(12)),confirm),stops=M.stops(d),p=W.plan(d)
  assert.equal(stops[0].at,d.meet.time)
  assert.equal(stops[1].at,C.clock(p.days[0].events[1].end))
  assert.equal(stops.find(x=>x.day===1).place,W.quote(d).rows[1].name)
  assert.equal(M.status(d,stops[1]).present.length,0)
  const next=run(d,{type:'add',i:3},1)
  assert.deepEqual(M.station(next,0),stops[1])
  assert.equal(M.totals(next).pending.length,1)
  const clear=run(next,{type:'clear'},1)
  assert.equal(M.totals(clear).rows.length,1)
  assert.ok(first(clear).checked)
  assert.deepEqual(M.status(clear,stops[1]).present,[])
})
test('材料单独换版、改雨和减员均不能复用旧点名；结算后只读',()=>{
  const d=run(run(all(sample()),count(12)),confirm),old=target(d)
  for(const next of [W.weatherChange(d,1),W.change(d,{...d.r,adults:'7'},[0]),{...structuredClone(d),docs:false}]){
    assert.equal(M.ready(next),false)
    if(!next.quoted)W.confirm(next)
    W.confirm(next,true)
    assert.equal(first(next).present.length,0)
    assert.equal(M.totals(next).rows.length,0)
    assert.throws(()=>M.record(next,old,{type:'add',i:1}),/不可编辑/)
  }
  assert.throws(()=>run({...d,settled:true},{type:'clear'}))
  assert.equal(M.ready({...d,roster:[]}),false)
  assert.throws(()=>run({...d,roster:d.roster.toReversed()},{type:'clear'}))
})
test('逐人全到而复点不符，切到次日或确认另一站也保留前站待办，修正仅消除本站',()=>{
  const d=run(all(sample()),count(11))
  const i=M.stops(d).findIndex(x=>x.day===1)
  const next=run(run(run(d,batch(d,d.roster.map(x=>x.contact).join('\n')),i),count(12),i),confirm,i)
  assert.equal(M.status(next,M.stops(next)[i]).checked,true)
  assert.deepEqual(M.totals(next).pending.map(x=>x.title),['人数冲突'])
  const corrected=run(run(next,count(12)),confirm)
  assert.equal(M.totals(corrected).pending.length,0)
  assert.equal(M.totals(corrected).rows.length,2)
})
test('同一批次不同材料版按实际车日生成团员提示，外团与本版无提示',t=>{
  const d=sample()
  t.mock.timers.enable({apis:['Date'],now:new Date(d.r.date+'T08:10:00')})
  const p=W.plan(d),q=W.quote(d),work=Coach.simulate(d,p,q)
  const next=Coach.adopt(d,p,q,work,Coach.evaluate(d,p,q,work),true)
  W.confirm(next);W.confirm(next,true)
  const txt=M.correction(next,M.edition(d))
  assert.match(txt,/2027-04-18.*港城旅行车队 → 水乡大巴/)
  assert.doesNotMatch(txt,/2027-04-17|¥|成本|预算|回执|花生|YL-01|人数|房号/)
  assert.equal(M.correction(next,'DEADBEEF-Q01-M01'),null)
  assert.equal(M.correction(next,M.edition(next)),null)
  assert.match(M.stops(next).find(x=>x.day===1).car,/水乡大巴/)
})
test('雨天换站与单纯价格变化分开，内部待点交接不含姓名和接待备注',()=>{
  const d=sample(),next=W.weatherChange(d,1)
  W.confirm(next);W.confirm(next,true)
  const update=M.correction(next,M.edition(d))
  assert.match(update,/2027-04-18 雨天.*自然探索馆/)
  assert.doesNotMatch(update,/计划用车|2027-04-17/)
  const price={...d,rate:15,quoted:false,docs:false}
  W.confirm(price);W.confirm(price,true)
  assert.doesNotMatch(M.correction(price,M.edition(d)),/计划用车|集合改为|结束|价格/)
  const partial=run(next,batch(next,M.demo(next)))
  const text=M.report(partial,M.stops(partial)[0],true,'演示时刻')
  assert.match(text,/暂停发放[\s\S]*待点代号 YL-12/)
  assert.doesNotMatch(text,/花生|成本|预算|林小雨|罗小舟/)
})
test('独立反例与范围检查，1、5、23、60 人的正常表和数量掩盖的重复',()=>{
  for(const n of [1,5,23,60]){
    const d=sample({adults:String(n),children:'0',days:n===5?'1':'3'})
    const ids=d.roster.map(r=>r.contact)
    assert.ok(first(run(run(all(d),count(n)),confirm)).checked)
    if(n===1)assert.equal(M.demo(d),'')
    else{
      const log=ids.slice();log[1]=log.at(-1)
      const next=run(d,batch(d,log.join('\n')))
      assert.deepEqual(first(next).missing,[1])
      assert.equal(first(next).excluded,1)
    }
  }
})
