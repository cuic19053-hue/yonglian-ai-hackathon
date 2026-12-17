/* 每天一车。留位是限时回执，采用只生成团务试算，永远不产生预订。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'))
  else root.Coach=factory(root.YL)
})(globalThis,function(C){
  'use strict'
  const cars=C.vendors[0]
  const pad=n=>String(n).padStart(2,'0')
  const minute=(t=new Date())=>[t.getFullYear(),pad(t.getMonth()+1),pad(t.getDate())].join('-')+'T'+pad(t.getHours())+':'+pad(t.getMinutes())
  const time=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)
  const valid=v=>typeof v==='string'&&v.length===16&&C.validDate(v.slice(0,10))&&v[10]==='T'&&time(v.slice(11))
  const integer=(v,lo,hi)=>/^\d+$/.test(String(v))&&+v>=lo&&+v<=hi
  const cost=(q,amount,rate)=>{
    const cost=q.cost-q.rows[0].amount+amount,fee=Math.round(cost*rate/100)
    return {cost,fee,total:cost+fee}
  }
  function context(d,p,q,i){
    const {date,events}=p.days[i],r=d.r
    const pickup=i?C.clock(events[0].at):d.meet.time
    const place=i?q.rows[1].name:d.meet.place.trim()
    const spec=JSON.stringify([d.batch,date,r.adults,r.children,pickup,place,events,
      d.rain||!!d.rainDates?.includes(date)])
    return {date,pickup,place,spec}
  }
  function prepare(d,p,q){
    const days=p.days.map((_,i)=>{
      const info=context(d,p,q,i),saved=d.coach?.work.days[i]
      const offers=saved?.spec===info.spec?structuredClone(saved.offers):q.groups[0].map(x=>({
        price:x.val,cap:x.cap,arrival:info.pickup,until:'',checked:false,
        source:x.label+(x.until?' 至 '+x.until:'')+(x.reason?' · '+x.reason:'')
      }))
      return {...info,offers}
    })
    return {days,same:d.coach?.work.same||false}
  }
  // 只通过显式“模拟”操作载入。回执按当前人数、车队目录及设备时钟构造。
  function simulate(d,p,q,now=new Date()){
    const work=prepare(d,p,q),need=C.people(d.r),hit=Math.min(1,work.days.length-1)
    work.days.forEach((day,i)=>{
      const original=q.rows[0].services?.[i].j??d.selected[0],backup=(original+1)%cars.length
      day.offers=cars.map(([,price,limit],j)=>{
        const prior=j===original,expired=i===hit&&prior
        const val=q.rows[0].services?.[i].price??q.rows[0].val
        return {price:prior?val:i!==hit&&j===backup?Math.max(1,val-80):price,
          cap:i===hit&&j===backup?Math.min(limit,need-1):limit,arrival:day.pickup,
          until:minute(new Date(+now+(expired?-5:60+j*15)*60000)),checked:true,
          source:'模拟回执 D'+(i+1)+'-'+(j+1)}
      })
    })
    return work
  }
  function inspect(d,p,q,work,now){
    const need=C.people(d.r)
    return p.days.map((_,i)=>{
      const {date,pickup,place,spec}=context(d,p,q,i),day=work.days[i]
      return cars.map(([name,,limit],j)=>{
        const x=day.offers[j],errors=[]
        if(day.spec!==spec)errors.push('用车条件已变，须复询')
        if(!x.checked)errors.push('待核回执')
        if(!integer(x.price,1,99999))errors.push('车价须为 1–99999 元整数')
        if(!integer(x.cap,0,limit))errors.push('余位须为 0–'+limit+' 整数')
        else if(+x.cap<need)errors.push('余 '+x.cap+' / 需 '+need+' 座')
        if(!valid(x.until))errors.push('缺有效截止时间')
        else if(x.until<=now)errors.push('留位已过期')
        if(!place||!time(pickup)||pickup>'09:00')errors.push('集合信息待核')
        else if(date+'T'+pickup<=now)errors.push('已到集合时间')
        if(!time(x.arrival))errors.push('缺到车时间')
        else if(x.arrival>pickup)errors.push('晚于 '+pickup+' 集合')
        return {...x,date,j,name,limit,errors,price:+x.price,cap:+x.cap}
      })
    })
  }
  function evaluate(d,p,q,work,now=minute()){
    const rows=inspect(d,p,q,work,now)
    const prior=rows.map((_,i)=>q.rows[0].services?.[i].j??d.selected[0])
    const groups=rows.reduce((combos,g)=>combos.flatMap(a=>g.map(x=>[...a,x])),[[]])
    const options=groups.map(list=>{
      const changes=list.filter((x,i)=>x.j!==prior[i]).map(x=>x.date)
      const invalid=list.filter(x=>x.errors.length)
      const mixed=work.same&&list.some(x=>x.j!==list[0].j)
      const amount=list.reduce((n,x)=>n+x.price*100,0)
      return {list,changes,invalid,mixed,amount,...cost(q,amount,d.rate)}
    })
    const valid=options.filter(x=>!x.invalid.length&&!x.mixed)
    const byCost=(a,b)=>a.amount-b.amount
    const byChange=(a,b)=>a.changes.length-b.changes.length||byCost(a,b)
    // 对照组只排除没有合法标价的行，不预先过滤回执和容量。
    const blind=options.filter(x=>x.list.every((r,i)=>integer(work.days[i].offers[r.j].price,1,99999))).sort(byCost)[0]
    const cheap=valid.slice().sort(byCost)[0],best=valid.sort(byChange)[0]
    const gaps=rows.filter(g=>g.every(x=>x.errors.length)).map(g=>g[0].date)
    const other=q.blocked.filter(x=>x.k!==0).map(x=>x.name+' '+x.reason)
    for(const k of d.needsVendor||[])if(k!==0)other.push(C.cats[k]+' 待重选')
    const stop=gaps.length?gaps.join('、')+' 无可用车队':!best?'没有全程可用的同一车队':other.join('、')
    return {rows,prior,blind,cheap,best,stop,now,count:options.length,feasible:valid.length}
  }
  const fingerprint=result=>JSON.stringify([result.stop,result.best?.list,result.best?.total])
  function adopt(d,p,q,work,preview,reviewed,now=minute()){
    if(d.settled)throw Error('已结算，不能换车')
    if(!reviewed)throw Error('请先逐日核对回执')
    const result=evaluate(d,p,q,work,now)
    if(result.stop)throw Error(result.stop)
    if(fingerprint(result)!==fingerprint(preview))throw Error('推荐已变化，请重新核对')
    const coach={work:structuredClone(work),picks:result.best.list.map(x=>x.j),when:now,
      base:{prior:result.prior,cost:q.cost,fee:q.fee,total:q.total,q:d.quoted?d.qRev:0,m:d.docs?d.mRev:0}}
    return {...d,coach,quoted:false,docs:false,needsVendor:(d.needsVendor||[]).filter(k=>k!==0)}
  }
  // 始终重验所采用的组合。过期只能报错，不得悄悄跳到新推荐。
  function price(d,p,q,now=minute()){
    const {work,picks}=d.coach
    const services=inspect(d,p,q,work,now).map((g,i)=>g[picks[i]])
    const amount=services.reduce((n,x)=>n+x.price*100,0)
    const name=services.map(x=>x.date.slice(5)+' '+x.name).join('、')
    const reason=services.filter(x=>x.errors.length).map(x=>x.date+' '+x.errors.join('、')).join('；')
    const cap=Math.min(...services.map(x=>x.cap)),until=services.map(x=>x.until).sort()[0]
    const row={k:0,name,services,qty:1,val:amount/100,unit:'元 / 全程',amount,label:'逐日核价',cap,need:C.people(d.r),until,reason}
    const totals=cost(q,amount,d.rate)
    return {...totals,rows:[row,...q.rows.slice(1)],each:Math.round(totals.total/row.need),diff:d.r.budget?totals.total-d.r.budget*100:null}
  }
  return {minute,prepare,simulate,evaluate,adopt,price,fingerprint}
})
