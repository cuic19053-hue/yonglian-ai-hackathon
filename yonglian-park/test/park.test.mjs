import test from 'node:test'
import assert from 'node:assert/strict'
import {places,plans,lookup,initial,traffic,suggest,advance,change,nodes,path,ways} from '../src/park.js'
import {parkServer} from '../server.mjs'

test('六个分区 ID 和停留点唯一，讲解与推荐路线引用有效',()=>{
  assert.equal(places.length,6)
  assert.equal(new Set(places.map(p=>p.entry)).size,6)
  assert.deepEqual(new Set(plans[0].ids),new Set(Object.keys(lookup)))
  for(const p of places){
    assert.ok(p.text&&p.device&&nodes[p.entry])
    assert.ok(p.minutes>0&&Number.isFinite(p.x)&&Number.isFinite(p.z))
  }
})
test('任意两站均可沿模型步道通达，非法站点报错',()=>{
  for(const from in nodes)for(const to in nodes){
    const legs=path(from,to)
    assert.equal(legs[0],from)
    assert.equal(legs.at(-1),to)
    assert.equal(new Set(legs).size,legs.length)
    for(let i=1;i<legs.length;i++){
      assert.ok(ways.some(([a,b])=>a===legs[i]&&b===legs[i-1]||b===legs[i]&&a===legs[i-1]))
    }
  }
  assert.throws(()=>path('missing','gate'))
})
test('80% 阈值、大于模拟容量及设施暂停优先级',()=>{
  const state=initial().craft
  assert.equal(traffic({...state,count:159}),'较热闹')
  assert.equal(traffic({...state,count:160}),'人流密集')
  assert.equal(traffic({...state,count:345}),'人流密集')
  assert.equal(traffic({...state,count:345,paused:true}),'暂停体验')
})
test('正常与避开密集两种路线均跳过暂停体验，全部暂停不推站点',()=>{
  let data=change(initial(),'water',{count:0,paused:true})
  data=change(data,'play',{count:219,paused:false})
  assert.deepEqual(suggest(plans[1],data),['play','pet'])
  assert.deepEqual(suggest(plans[1],data,true),['pet'])
  for(const p of places)data=change(data,p.id,{count:10,paused:true})
  assert.deepEqual(suggest(plans[0],data),[])
})
test('手动上报固定模拟值，恢复后重新参与刷新，原记录保持不变',()=>{
  const before=initial(),input={count:0,paused:false}
  let next=advance(change(before,'pet',input),()=>.999)
  assert.equal(next.pet.count,0)
  assert.equal(next.cabin.count,before.cabin.count+3)
  next=change(next,'pet',{reset:true})
  assert.equal(next.pet.count,before.pet.count)
  assert.equal(next.pet.manual,false)
  assert.equal(advance(next,()=>0).pet.count,before.pet.count-3)
})
test('拒绝未知分区、小数、字符串、负数、越界或缺字段',()=>{
  for(const count of [null,undefined,1.5,'0',NaN,-1,100000])
    assert.throws(()=>change(initial(),'craft',{count,paused:false}))
  assert.throws(()=>change(initial(),'__proto__',{reset:true}))
  assert.throws(()=>change(initial(),'farm',{count:12,paused:'false'}))
})
test('本地服务推送快照与更新，拒绝无效或跨域写入',async t=>{
  const server=parkServer(60000)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const prefix='http://127.0.0.1:'+server.address().port
  const ctrl=new AbortController()
  t.after(()=>{ctrl.abort();server.closeAllConnections();server.close()})
  const stream=await fetch(prefix+'/api/events',{signal:ctrl.signal})
  const r=stream.body.getReader(), get=async()=>JSON.parse(new TextDecoder().decode((await r.read()).value).slice(6))
  assert.deepEqual((await get()).data,initial())
  const post=(body,headers={})=>fetch(prefix+'/api/areas/play',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)})
  assert.equal((await post({count:-1,paused:false})).status,400)
  assert.equal((await post({reset:true},{Origin:'https://example.org'})).status,403)
  assert.equal((await post({count:221,paused:true})).status,200)
  assert.ok((await get()).data.play.paused)
  const snapshot=await (await fetch(prefix+'/api/park')).json()
  assert.equal(snapshot.data.play.count,221)
  assert.equal((await post({reset:true})).status,200)
  assert.deepEqual((await get()).data,initial())
})
