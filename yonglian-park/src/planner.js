import {lookup,ways,nodes,path} from './park.js'

// A unit of the hand-drawn plan is not a measured distance. Divide the path
// length by a configurable pace to estimate walking separately from the visit.
export const pace=60
const minutes=new Map()
export function walk(from,to){
  if(from===to)return 0
  const key=from+'/'+to
  if(!minutes.has(key)){
    const seq=path(from,to)
    let length=0
    for(let i=1;i<seq.length;i++){
      const [a,b,...middle]=ways.find(([u,v])=>u===seq[i-1]&&v===seq[i]||u===seq[i]&&v===seq[i-1])
      const pts=[nodes[a],...middle,nodes[b]]
      for(let j=1;j<pts.length;j++)length+=Math.hypot(pts[j][0]-pts[j-1][0],pts[j][1]-pts[j-1][1])
    }
    minutes.set(key,Math.ceil(length/pace))
  }
  return minutes.get(key)
}

export function reason(id,state,quiet){
  if(state[id].paused)return '体验暂停'
  if(quiet&&state[id].count>=state[id].capacity*.8)return '避开密集'
  return ''
}

export function measure(ids,from='gate'){
  let visit=0,walking=0
  const legs=ids.map(id=>{
    const p=lookup[id],duration=walk(from,p.entry)
    visit+=p.minutes
    walking+=duration
    from=p.entry
    return {id,walk:duration,minutes:p.minutes}
  })
  return {ids,legs,visit,walking,total:visit+walking}
}

// Preserve theme order and enumerate the at most 64 possible subsequences.
// Keep the current stop unless unavailable. Prefer a searched spot, then
// most visits, then the lowest walking estimate.
export function recommend({plan,state,quiet=false,budget=0,focus='',done=[],current='',spent=0,from='gate'}){
  const omitted={},open=[]
  const left=budget?Math.max(0,budget-spent):Infinity
  for(const id of plan.ids){
    if(done.includes(id))continue
    const why=reason(id,state,quiet)
    if(why)omitted[id]=why
    else open.push(id)
  }
  const keep=open.includes(current)
  const rest=open.filter(id=>id!==current)
  let best=measure([]),score=-Infinity
  for(let mask=0;mask<2**rest.length;mask++){
    const ids=rest.filter((_,i)=>mask&(1<<i))
    if(keep)ids.unshift(current)
    const route=measure(ids,from)
    if(route.total>left)continue
    const value=Number(ids.includes(focus))*10000+ids.length*100-route.walking
    if(value>score){best=route;score=value}
  }
  for(const id of open)if(!best.ids.includes(id))omitted[id]='时长不足'
  return {...best,omitted}
}

export function nextStop(trip,options){
  const [id]=trip.route.ids
  if(!id)return trip
  const done=[...trip.done,id],spent=trip.spent+trip.route.legs[0].walk+lookup[id].minutes
  const from=lookup[id].entry
  return {done,spent,from,route:recommend({...options,done,spent,from})}
}

export function replan(trip,options){
  const {done,spent,from,route:old}=trip
  const route=recommend({...options,done,spent,from,current:old.ids[0]})
  const out=old.ids.filter(id=>!route.ids.includes(id))
  const added=route.ids.filter(id=>!old.ids.includes(id))
  const messages=out.map(id=>{
    const p=lookup[id],why=route.omitted[id]
    if(why==='体验暂停')return p.device+'暂停，跳过'+p.short
    if(why==='避开密集')return p.short+'人流密集，已按偏好避开'
    return '剩余时长有限，跳过'+p.short
  })
  if(added.length)messages.push('已纳入'+added.map(id=>lookup[id].short).join('、'))
  return {...trip,route,notice:messages.join('。')}
}
