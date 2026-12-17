import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import W from '../workflow.js'
import F from '../field.js'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
const sandbox={window:{},YL:C,atob,Uint8Array}
runInNewContext(readFileSync(new URL('../exports.js',import.meta.url),'utf8'),sandbox)
const out=sandbox.window.Out
function sample(index=0,overrides={}){
  const r={...C.parse(C.samples[index][1]).req,...overrides}
  const d=W.change({id:'YL-TEST',batch:'00112233',source:'模拟',roster:[],selected:[],rate:12,
    custom:{},rain:false,entries:[],meet:{time:'08:32',place:'模拟南门',guide:'演示领队',code:'TEST'}},r)
  W.confirm(d);W.confirm(d,true)
  return d
}

test('仅本团本标签页当天选择的日期可恢复，跨日、改期、切团时重新定位',()=>{
  const d=sample(1),[a,b,c]=W.dates(d.r)
  const saved={date:b,batch:d.batch,today:a}
  assert.equal(F.selectDay(d,null,c),2)
  assert.equal(F.selectDay(d,saved,a),1)
  assert.equal(F.selectDay(d,saved,c),2)
  assert.equal(F.selectDay(d,{...saved,date:'2020-08-08'},a),0)
  assert.equal(F.selectDay({...d,batch:'OTHER'},saved,a),0)
  assert.equal(F.selectDay(d,null,'2026-01-01'),0)
  assert.match(F.dateNow(new Date(2027,2,1,0,0,0)),/^2027-03-01$/)
})
test('集合信息首日取可编辑记录，后续取酒店和行程首站时间，无住宿也能核对',()=>{
  const d=sample(),p=W.plan(d),q=W.quote(d)
  const first=F.meeting(d,p,q,0),next=F.meeting(d,p,q,1)
  assert.equal(first.place,d.meet.place)
  assert.equal(first.time,'08:32')
  assert.equal(next.time,C.clock(p.days[1].events[0].at))
  assert.equal(next.place,q.rows[1].name)
  assert.match(next.info,/待核/)
  assert.equal(F.meeting({...d,meet:{time:'09:30',place:''}},p,q,0).uncertain,true)
  const one=F.lodging(sample(2))
  assert.equal(one.overnight,false)
  assert.equal(one.unassigned+one.expected+one.occupied,0)
})
test('车队调价遍及两日，用车通知有变，材料换版后仍能找到上版',()=>{
  const d=sample(),a=d.versions.at(-1)
  d.quoted=d.docs=false
  d.selected[0]=W.quote(d).groups[0].find(x=>!x.reason&&x.j!==d.selected[0]).j
  assert.equal(F.reference(d),a)
  const diff=F.impact(a,W.snapshot(d,true))
  assert.deepEqual(diff.days,[0,1])
  assert.deepEqual(diff.routes,[])
  assert.deepEqual(diff.prices.map(x=>x.k),[0])
  assert.deepEqual(diff.docs,[['用车'],[],[],[],[]])
  assert.equal(diff.total,diff.prices[0].delta+diff.fee)
  W.confirm(d)
  assert.equal(F.reference(d),a)
  W.confirm(d,true)
  assert.equal(F.reference(d),a)
  const current=d.versions.at(-1)
  d.docs=false
  assert.equal(F.reference(d),current)
})
test('减员后分房数不变仍指出换房、名单、卡片与受影响用餐及门票',()=>{
  const d=sample(),next=W.change(d,{...d.r,adults:'7'},[0])
  const diff=F.impact(F.reference(next),W.snapshot(next,true))
  assert.equal(diff.room,false)
  assert.equal(diff.assignment,true)
  assert.equal(diff.people,true)
  assert.deepEqual(diff.prices.map(x=>x.k),[2,3])
  assert.ok(diff.docs.every(x=>x.includes('人数')))
  assert.match(diff.changes.join(' '),/YL-01.*YL-08.*206 → 201/)
  const rooms=F.lodging(next)
  assert.deepEqual([rooms.expected,rooms.occupied,rooms.single,rooms.unassigned],[6,6,1,0])
  next.roster[0].room=''
  assert.equal(F.lodging(next).unassigned,1)
  assert.ok(F.lodging(next).errors.length)
})
test('单日转雨只突出改变的时段和接驳，其他日不分摊票价，人工回价需复核',()=>{
  const d=sample(),a=W.snapshot(d,true)
  const car=W.quote(d).rows[0]
  d.responses={['0-'+car.j]:{status:'manual',price:car.val,cap:car.cap,spec:W.spec(d,0)}}
  const wet=W.weatherChange(d,1),p=W.plan(d),v=W.plan(wet)
  assert.deepEqual(p.days[0],v.days[0])
  const changed=F.changedNodes(p,v)
  assert.ok(changed.every(x=>x.key.startsWith(v.days[1].date+'/')))
  assert.ok(changed.some(x=>x.from.text===x.to.text&&x.from.trip!==x.to.trip))
  assert.ok(!changed.some(x=>x.key.endsWith('start')))
  assert.equal(W.quote(wet).blocked[0].k,0)
  const diff=F.impact(a,W.snapshot(wet,true))
  assert.deepEqual(diff.routes,[1])
  assert.deepEqual(diff.prices.find(x=>x.k===3).days,[1])
  assert.deepEqual(diff.docs,[['日程'],[],[],['日程'],[]])
  assert.equal(diff.total,diff.fee+diff.cost)
  assert.equal(diff.room||diff.assignment,false)
})
test('旧版原件保持可核对，新版按日附酒店和时间，不带入客户报价及其他个人信息',async()=>{
  const d=sample(1),p=W.plan(d),q=W.quote(d),hotel=q.rows[1].name
  delete d.materialLayout
  const legacy=out.materials(d,p,q)
  const bytes=new File([out.materialZip(d,legacy)],'模拟旧版.zip')
  assert.doesNotMatch(legacy[3][1],/具体点位/)
  assert.ok((await out.verifyFiles(d,p,q,'internal',[bytes])).ok)
  W.confirm(d,true)
  assert.equal(d.materialLayout,2)
  assert.ok(!(await out.verifyFiles(d,p,q,'internal',[bytes])).ok)
  const fresh=out.materials(d,p,q)
  for(const i of [0,3]){
    assert.equal(fresh[i][1].split(hotel+' 集合出发').length-1,p.days.length-1)
    assert.match(fresh[i][1],/具体点位请与领队核实/)
    assert.doesNotMatch(fresh[i][1],/资源成本|YL-01|¥|预算/)
  }
  assert.ok(!out.quoteFiles(d,p,q)[0][1].includes(hotel))
  assert.ok(out.fieldSheet(d,p,q,W.checklist(d,out.names)).includes(hotel+' 集合出发'))
})
test('试换保留当前团档案，生效前再校验待回价、供量与结算状态',()=>{
  const d=sample(),before=structuredClone(d),j=1
  const next=F.candidate(d,0,j)
  assert.deepEqual(d,before)
  assert.equal(next.docs||next.quoted,false)
  assert.notEqual(next.selected,d.selected)
  assert.equal(next.selected[0],j)
  assert.equal(next.selected[1],d.selected[1])
  assert.equal(next.batch,d.batch)
  assert.equal(next.versions,d.versions)
  assert.equal(next.entries,d.entries)
  assert.equal(next.roster,d.roster)
  assert.equal(W.quote(next).total-W.quote(d).total,107520)
  const blocked=value=>({...d,responses:{'0-1':value}})
  assert.throws(()=>F.candidate(blocked({status:'pending'}),0,j),/待回价/)
  assert.throws(()=>F.candidate(blocked({status:'manual',cap:8}),0,j),/可供/)
  assert.throws(()=>F.candidate({...d,settled:true},0,j),/已结算/)
  assert.throws(()=>F.candidate(d,0,0),/已选用/)
  assert.throws(()=>F.candidate(sample(2),1,j),/无需/)
})
test('换酒店指向住宿夜与次日集合，同一供应商只改价格不误报换站',()=>{
  const d=sample(1),j=2
  const next=F.candidate(d,1,j)
  const diff=F.impact(W.snapshot(d,true),W.snapshot(next,true))
  assert.deepEqual(diff.routes,[])
  assert.deepEqual(diff.docs,[['住宿'],[],['住宿'],['酒店集合'],[]])
  assert.deepEqual(diff.days,[0,1,2])
  assert.deepEqual(diff.prices[0].days,[0,1])
  assert.ok(!diff.room)
  const rate={...d,custom:{['1-'+d.selected[1]]:500}}
  assert.ok(F.impact(W.snapshot(d,true),W.snapshot(rate,true)).docs.every(x=>!x.length))
})
test('全室内的一天改雨不虚构换站或价差，通知和行程仍应更新雨天标识',()=>{
  const d=sample(1)
  const i=W.plan(d).days.findIndex(v=>v.visits.length&&v.visits.every(n=>C.sites[n].indoor))
  assert.notEqual(i,-1)
  const wet=W.weatherChange(d,i)
  assert.deepEqual(F.changedNodes(W.plan(d),W.plan(wet)),[])
  const changed=F.impact(W.snapshot(d,true),W.snapshot(wet,true))
  assert.deepEqual(changed.days,[i])
  assert.deepEqual(changed.prices,[])
  assert.equal(changed.total,0)
  assert.deepEqual(changed.docs,[['日程'],[],[],['日程'],[]])
})
