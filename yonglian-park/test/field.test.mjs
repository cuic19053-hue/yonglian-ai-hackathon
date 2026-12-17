import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {initial,change,plans,places} from '../src/park.js'
import {measure,recommend,replan,nextStop} from '../src/planner.js'
import {parseCSV,snapshot,apply,tick,isOld,sample,fixedFor} from '../src/events.js'
const theme=plans[1]
const start=options=>({done:[],spent:0,from:'gate',route:recommend(options)})
test('亲子 90 分钟包含三站，60 分钟缩短为两站，45 分钟优先保留搜索目标',()=>{
  const options={plan:theme,state:initial(),budget:90}
  const route=recommend(options)
  assert.deepEqual(route.ids,['play','water','pet'])
  assert.equal(route.total,86);assert.equal(route.walking,16);assert.equal(route.visit,70)
  assert.equal(recommend({...options,budget:60}).ids.length,2)
  assert.deepEqual(recommend({...options,budget:45,focus:'pet'}).ids,['pet'])
  assert.equal(recommend({...options,budget:1}).ids.length,0)
})
test('全部 64 种开闭组合与每个预算下均不超时、不重复、不含暂停项目',()=>{
  for(let mask=0;mask<64;mask++){
    let state=initial()
    places.forEach(({id},i)=>{if(mask&(1<<i))state=change(state,id,{count:117,paused:true})})
    for(const plan of plans)for(const budget of [0,45,60,90]){
      const r=recommend({plan,state,budget})
      assert(r.total<=budget||!budget)
      assert.equal(r.ids.length,new Set(r.ids).size)
      assert(r.ids.every(id=>!state[id].paused))
      assert.equal(r.total,measure(r.ids).total)
    }
  }
})
test('正在游览时暂停转站，恢复后保留当前站并补回，完成站不会重排',()=>{
  const options={plan:theme,state:initial(),budget:90}
  let trip=start(options)
  const paused=change(initial(),'play',{count:219,paused:true})
  trip=replan(trip,{...options,state:paused})
  assert.equal(trip.route.ids[0],'water');assert.match(trip.notice,/摩天轮暂停/)
  trip=replan(trip,options)
  assert.equal(trip.route.ids[0],'water');assert(trip.route.ids.includes('play'))
  assert(trip.route.total<=90)
  trip=nextStop(trip,options)
  assert.deepEqual(trip.done,['water'])
  assert.equal(trip.from,'water')
  assert(!replan(trip,options).route.ids.includes('water'))
  assert(trip.spent+trip.route.total<=90)
})
test('已到末站时关闭它不会回跳到已完成站点',()=>{
  const opts={plan:theme,state:initial()}
  const trip=nextStop(nextStop(start(opts),opts),opts)
  const end=replan(trip,{...opts,state:change(opts.state,'pet',{count:0,paused:true})})
  assert.deepEqual(end.route.ids,[])
})
test('拥挤与暂停分开计算，关闭避拥仍然排除暂停',()=>{
  let state=change(initial(),'play',{count:192,paused:false})
  assert(recommend({plan:theme,state}).ids.includes('play'))
  assert(!recommend({plan:theme,state,quiet:true}).ids.includes('play'))
  state=change(state,'play',{count:0,paused:true})
  assert(!recommend({plan:theme,state}).ids.includes('play'))
})
test('样例兼容 UTF-8 BOM、CRLF，拒绝非法列、重复、负数、越界、未知及空值',()=>{
  assert.equal(parseCSV('\ufeff'+sample.replaceAll('\n','\r\n')).length,3)
  for(const line of ['play,1,0\nplay,2,1','unknown,15,1','__proto__,3,1','pet,-2,0','pet,1.1,0','pet,999999,0','pet,,0','pet,3,2','pet,1,1,test','pet,1,']){
    assert.throws(()=>parseCSV('area,count,paused\n'+line))
  }
  assert.throws(()=>parseCSV('id,count,paused\npet,10,0'))
  assert.throws(()=>parseCSV('a'.repeat(2049)))
})
test('原子导入失败保留整份旧状态，手动上报和导入可追溯，过时写入被拒绝',()=>{
  const old=snapshot(100)
  const broken=readFileSync(new URL('../samples/校验示例-负人数.csv',import.meta.url),'utf8')
  assert.throws(()=>apply(old,{csv:broken}),/第 3 行/)
  assert.deepEqual(old,snapshot(100))
  const first=apply(old,{id:'play',input:{count:208,paused:false}},120)
  assert.throws(()=>apply(first,{revision:0,csv:sample}),/其他窗口/)
  const second=apply(first,{revision:1,csv:sample},140)
  assert.equal(second.log[0].changes[0].before.count,208)
  assert.equal(second.log[0].changes[0].after.count,219)
  assert.equal(second.log[0].at,140)
  assert.equal(second.log[1].source,'manual');assert.equal(second.log[0].source,'import')
  assert.equal(second.data.pet.source,'import');assert.equal(second.data.cabin.manual,false)
})
test('单区恢复、十分钟陈旧标识、全园重置、日志上限和会话隔离',()=>{
  const first=apply(snapshot(0),{csv:sample},90)
  assert.equal(isOld(first.data.pet,90+fixedFor-1),false)
  assert.equal(isOld(tick(first).data.pet,90+fixedFor),true)
  const restored=apply(first,{id:'pet',input:{reset:true}})
  assert.deepEqual(restored.data.pet,initial().pet)
  assert.equal(restored.data.play.paused,true)
  let reset=apply(restored,{resetAll:true})
  assert.deepEqual(reset.data,initial());assert.equal(reset.log.length,3)
  for(let i=0;i<70;i++)reset=apply(reset,{id:'water',input:{count:i,paused:false}})
  assert.equal(reset.log.length,60)
  assert.equal(reset.revision,73)
  assert.equal(snapshot().log.length,0)
})
