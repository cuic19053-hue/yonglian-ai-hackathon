/* 团务读图所需的派生值。仅比较同一工作团的快照，不保存第二份报价或名单。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'),require('./workflow.js'))
  else root.Field=factory(root.YL,root.Flow)
})(globalThis,function(C,W){
  'use strict'
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  const when=e=>C.clock(e.at)+(e.end>e.at?'–'+C.clock(e.end):'')
  const dateNow=(t=new Date())=>[t.getFullYear(),t.getMonth()+1,t.getDate()].map(x=>String(x).padStart(2,'0')).join('-')
  // 记住打开的日期，不把一次试看的第 2 天套到另一个团，跨午夜优先定位实际出行日。
  function selectDay(d,stored,today=dateNow()){
    const dates=W.dates(d.r)
    const picked=stored?.batch===d.batch&&stored.today===today?dates.indexOf(stored.date):-1
    return picked>=0?picked:Math.max(0,dates.indexOf(today))
  }
  function meeting(d,p,q,i){
    const start=C.clock(p.days[i].events[0].at)
    if(i===0)return {place:d.meet.place.trim()||'集合地点待补',time:d.meet.time||'待补',
      info:start+' 游客中心出发',label:'集合时间',uncertain:!d.meet.time||!d.meet.place.trim()||d.meet.time>start}
    return {place:q.rows[1].name,time:start,info:'酒店集合出发 · 具体点位待核',label:'集合出发',uncertain:!!q.rows[1].reason}
  }
  function lodging(d){
    const count=new Map()
    let empty=0
    for(const x of d.roster){
      const id=x.room.trim()
      if(!id)empty++
      else count.set(id,(count.get(id)||0)+1)
    }
    const overnight=+d.r.days>1
    const errors=C.rosterIssues(d.roster,d.r)
    return {overnight,errors,unassigned:overnight?empty:0,occupied:count.size,
      single:[...count.values()].filter(n=>n===1).length,expected:overnight?Math.ceil(C.people(d.r)/+d.r.room):0}
  }
  // 以体验时段定位；午餐与散团独立于上午是否排到项目。比较接驳分钟，避免只看同名站。
  function nodes(day){
    return day.events.map((e,i,all)=>({
      key:day.date+'/'+(e.site!=null?'s'+e.index:i===0?'start':i===all.length-1?'end':'lunch'),
      text:when(e)+' '+e.name,trip:e.trip,event:e
    }))
  }
  function changedNodes(before,after){
    const prior=new Map(before.days.flatMap(nodes).map(x=>[x.key,x]))
    const next=new Map(after.days.flatMap(nodes).map(x=>[x.key,x]))
    return [...new Set([...prior.keys(),...next.keys()])].flatMap(key=>{
      const from=prior.get(key),to=next.get(key)
      if(from?.text===to?.text&&from?.trip===to?.trip)return []
      return [{key,from,to}]
    }).sort((a,b)=>a.key.slice(0,10).localeCompare(b.key.slice(0,10))||(a.to||a.from).event.at-(b.to||b.from).event.at)
  }
  function nodeLabel({from,to}){
    if(!from)return '新增'
    if(!to)return '移除'
    const a=from.event,b=to.event
    if(a.site!==b.site)return '换站'
    const shift=b.at-a.at
    if(shift)return (shift>0?'推迟':'提前')+Math.abs(shift)+' 分'
    const drive=b.trip-a.trip
    if(drive)return '车程 '+(drive>0?'+':'−')+Math.abs(drive)+' 分'
    return '有变'
  }
  function reference(d){
    // 新版发出后仍与上一套带 M 的团单比较。只有报价时才退回上一版 Q。
    const m=d.versions.findLast(x=>x.m&&(!d.docs||x.m<d.mRev))
    return m||d.versions.findLast(x=>!x.m&&(!d.quoted||x.q<d.qRev))
  }
  // 备选只修改复制出的选择。打开预览和点击换用分别走一次当下的数量、回价及有效期校验。
  function candidate(d,k,j){
    if(d.settled)throw Error('已结算，请先撤销结算')
    const row=W.quote(d).groups[k]?.[j]
    if(!row?.qty)throw Error('当前行程无需此项供应')
    if(row.reason)throw Error(row.reason+'，请复询或改选')
    if(d.quoted&&d.selected[k]===j)throw Error('当前报价已选用这家供应商')
    const selected=d.selected.slice()
    selected[k]=j
    return {...d,selected,needsVendor:(d.needsVendor||[]).filter(n=>n!==k),quoted:false,docs:false}
  }
  function impact(a,b){
    const head=a.adults!==b.adults||a.children!==b.children
    const calendar=a.date!==b.date||a.days.length!==b.days.length
    const dates=Array.from({length:Math.max(a.days.length,b.days.length)},(_,i)=>i)
    const routes=dates.filter(i=>!same(a.days[i],b.days[i])||a.rain.includes(a.days[i]?.date)!==b.rain.includes(b.days[i]?.date))
    const room=a.room!==b.room
    const changes=a.roster&&b.roster?W.members(a.roster,b.roster):[]
    const identity=list=>list.map(({name,kind,contact})=>[name,kind,contact])
    const people=!!(a.roster&&b.roster&&!same(identity(a.roster),identity(b.roster)))
    const assignment=!!(a.roster&&b.roster&&!same(a.roster,b.roster))
    const meet=!!(a.meet&&b.meet&&(a.meet.time!==b.meet.time||a.meet.place!==b.meet.place))
    const contact=!!(a.meet&&b.meet&&(a.meet.guide!==b.meet.guide||a.meet.code!==b.meet.code))
    const prices=b.rows.flatMap((row,k)=>{
      const old=a.rows[k]
      if(!(old.qty||row.qty)||same(row,old))return []
      // 票面总数随某天项目改变时不把别的日期标成有变化。
      const ticketOnly=k===3&&routes.length&&!head&&!calendar&&
        ['name','val','cap','label','until'].every(key=>row[key]===old[key])
      let days=ticketOnly?routes:k===1?dates.slice(0,-1):dates
      let renamed=old.name!==row.name
      if(k===0&&!calendar&&(row.services||old.services)){
        const leg=(v,i)=>v.services?.[i]||{name:v.name,price:+v.val}
        renamed=dates.some(i=>leg(old,i).name!==leg(row,i).name)
        days=dates.filter(i=>head||leg(old,i).name!==leg(row,i).name||leg(old,i).price!==leg(row,i).price)
      }
      return [{k,old,row,days,delta:row.amount-old.amount,renamed}]
    })
    const supplier=k=>prices.some(x=>x.k===k&&x.renamed)
    const all=head||calendar||room||assignment||supplier(1)
    const days=all?dates:[...new Set([...routes,...prices.flatMap(x=>x.days),...(meet?[0]:[])])].sort()
    // 这里列主要核对项。页眉、换版提示及版号随整套材料更新，不宣称其他文件可以沿用。
    const docs=Array.from({length:5},()=>[])
    function add(list,reason,flag){
      if(flag)for(const k of list)docs[k].push(reason)
    }
    add([0,1,2,3,4],'人数',head)
    add([0,1,2,3,4],'日期',calendar)
    add([0,1,2,3,4],'团名',a.title!==b.title)
    add([0,3],'日程',routes.length)
    add([0,3,4],'集合',meet)
    add([0,4],'联络',contact)
    add([0],'用车',supplier(0))
    add([0],'用餐',supplier(2))
    add([0,2],'住宿',room||supplier(1))
    add([3],'酒店集合',supplier(1))
    add([1,2],'分房',assignment&&!people)
    add([1,2,4],'人员',people)
    add([0],'接待提醒',!!a.notes!==!!b.notes)
    return {days,routes,prices,docs,changes,head,room,assignment,calendar,people,meet,contact,
      total:b.total-a.total,fee:b.fee-a.fee,cost:b.cost-a.cost}
  }
  return {dateNow,selectDay,meeting,lodging,nodes,changedNodes,nodeLabel,reference,impact,candidate}
})
