// 视图只读模型。金额沿用 Biz 的分，门槛和快照沿用原业务规则。
(function(root){
'use strict'
const B=typeof module==='object'?require('./business.js'):root.Biz

function monthSource(s){
  const current=s.pricing[s.month],code=B.costCode(s)
  const log=B.costLog(s)
  const entries=log.map((rec,i)=>({rec,i})).filter(x=>x.rec.month===s.month)
    .sort((a,b)=>(b.rec.version||0)-(a.rec.version||0))
  const latest=entries[0]?.rec
  const kind=current?.version?latest?.version===current.version?(latest.kind||'历史记录'):'记录已截断':
    Object.keys(current?.costs||{}).length?'旧档成本':'模拟基准'
  return {code,kind,entries}
}

// 区分整月成本版本与本品最后一次进价变化。后续只调售价时，比较当时的月价与现在的月价。
function lineSource(s,r,source=monthSource(s)){
  for(const {rec,i} of source.entries){
    const item=rec.items.findIndex(x=>x[0]===r.id)
    if(item<0)continue
    const [,oldCost,cost]=rec.items[item]
    if(cost!==r.cost)break
    const row=rec.schools?.find(c=>c.id===s.active)?.lines.find(l=>l[0]===item)
    const sourceRow=rec.sourceRows?.[item]
    const label=rec.kind==='单品调整'?'单品调整':Number.isInteger(sourceRow)?
      (rec.origin?rec.origin+' 原表':'采购表')+'第 '+sourceRow+' 行':rec.kind||'旧版记录'
    const origin={index:i,code:rec.version?'C'+rec.version:'旧档',label,oldCost,cost}
    if(row&&r.qty){
      const [,atPrice,atQty,oldPrice=atPrice,oldQty=atQty]=row
      if(atQty&&atPrice!==r.price)origin.from={price:atPrice,cost,label:'调价时'}
      else if(atQty&&oldQty)origin.from={price:oldPrice,cost:oldCost,label:'调整前'}
    }
    return origin
  }
  const tracked=Object.hasOwn(s.pricing[s.month]?.costs||{},r.id)
  return {code:'',label:tracked?'更早记录未保留':'模拟基准',cost:r.cost}
}

function meter(price,cost,qty,threshold,from=null){
  const floor=B.target(cost,threshold)
  if(!qty)return {floor,status:'已移出',empty:true}
  const rate=B.gradeRate(price,cost),low=price<floor
  const previous=from?B.gradeRate(from.price,from.cost):null
  const changed=previous!==null&&previous!==rate
  const crossed=changed&&(from.price<B.target(from.cost,threshold))!==low
  const status=crossed?(low?'跌破警戒线':'恢复达标'):low?(price<cost?'亏损':'低于警戒线'):'已达标'
  const left=Math.min(0,Math.floor(Math.min(rate,previous??rate)/5)*5)
  const right=Math.max(30,Math.ceil(Math.max(threshold+4,rate,previous??rate)/5)*5)
  const pos=v=>100*(v-left)/(right-left)
  return {rate,low,threshold,floor,previous:changed?previous:null,crossed,status,
    left,right,point:pos(rate),mark:pos(threshold),start:changed?pos(previous):pos(rate),
    delta:(floor-price)*qty,fromLabel:changed?from.label:''}
}

// 每份报价按项目自己的快照核对。其余商品的待办不能算作本品引起的换版。
function references(s,r){
  return s.bids.filter(b=>b.client===s.active&&b.month===s.month).sort(B.byDeadline).map(b=>{
    const review=B.quoteReview(s,b)
    const original=b.quote?.data.lines.find(x=>x[0]===r.id)
    const change=review?.items.find(x=>x.id===r.id)
    const external=!!change?.reasons.some(reason=>reason!=='成本')
    const state=!review?'待关联':!change?(review.changed?'其他变更':!original?'未列入':'一致'):
      external?'本品换版':'成本复核'
    return {b,original,change,review,state,external}
  }).sort((a,b)=>Number(!!b.change)-Number(!!a.change)||B.byDeadline(a.b,b.b))
}

function adjacent(month,step){
  const [y,m]=month.split('-').map(Number)
  const result=new Date(Date.UTC(y,m-1+step,1)).toISOString().slice(0,7)
  return result<'2020-01'||result>'2099-12'?null:result
}
const api={monthSource,lineSource,meter,references,adjacent}
if(typeof module==='object')module.exports=api
else root.Workbench=api
})(globalThis)
