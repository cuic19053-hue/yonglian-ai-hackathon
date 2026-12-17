/* 每一站从本版确认名单独立清点。只保存本团名单序号，不保存粘贴的原文。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'),require('./workflow.js'))
  else root.Muster=factory(root.YL,root.Flow)
})(globalThis,function(C,W){
  'use strict'
  const norm=x=>String(x??'').normalize('NFKC').trim().toUpperCase()
  const empty=()=>({seen:[],count:null,excluded:0,confirmed:'',time:''})
  const edition=d=>d.batch+'-'+W.version({q:d.qRev,m:d.mRev}).replace(' / ','-')
  function ready(d){
    if(!d.r||!d.docs||!d.quoted||!d.batch||!d.mRev||!d.qRev||!d.roster.length)return false
    const last=d.versions?.at(-1)
    return last?.q===d.qRev&&last.m===d.mRev&&
      JSON.stringify(last.roster)===JSON.stringify(d.roster)&&!C.rosterIssues(d.roster,d.r).length
  }
  function stops(d){
    const p=W.plan(d),q=W.quote(d,p)
    return p.days.flatMap(({events,date},day)=>events.flatMap((e,index)=>{
      // 集合、每次体验结束、午餐结束。终点没有下一段接驳。
      if(index===events.length-1||index&&e.end<=e.at)return []
      const at=index?C.clock(e.end):day?C.clock(e.at):d.meet.time
      const place=index?e.name:day?q.rows[1].name:d.meet.place
      const car=q.rows[0].services?.[day]?.name||q.rows[0].name
      return [{day,date,at,place,car,key:date+'/'+index,label:index?'离场':'集合'}]
    }))
  }
  function active(d){
    return d.muster?.edition===edition(d)?d.muster:null
  }
  function station(d,day){
    const options=stops(d).filter(x=>x.day===day)
    return options.find(x=>x.key===active(d)?.last?.[day])||options[0]
  }
  function status(d,stop){
    const row=active(d)?.points?.[stop.key]||empty()
    const seen=new Set(row.seen)
    const missing=[],present=[]
    d.roster.forEach((r,i)=>(seen.has(i)?present:missing).push(i))
    missing.sort((a,b)=>Number(d.roster[b].kind==='儿童')-Number(d.roster[a].kind==='儿童'))
    const children=missing.filter(i=>d.roster[i].kind==='儿童').length
    const gap=row.count===null?null:row.count-present.length
    const canConfirm=missing.length===0&&gap===0
    const checked=canConfirm&&!!row.confirmed
    const title=checked?'本站已复点':!row.time?'尚未点名':missing.length?'待点 '+missing.length+' 人':
      gap===null?'待复点':gap?'人数冲突':'待人工确认'
    return {...row,children,present,missing,canConfirm,checked,title,gap}
  }
  function examine(d,stop,version,lines){
    const tokens=String(lines).split(/\r\n?|\n/).map((value,i)=>({code:norm(value),line:i+1})).filter(x=>x.code)
    const prior=new Set(status(d,stop).present)
    const codes=new Map(d.roster.map((x,i)=>[norm(x.contact),i]))
    const add=[],duplicates=[],unknown=[]
    let error=''
    if(!version.trim())error='请先核对并填写纸张完整版本'
    else if(norm(version)!==edition(d))error='批次或版号不符，请更换本团当前版名单后重录'
    else if(!tokens.length)error='请逐行输入本团联络代号'
    else if(tokens.length>120||lines.length>3600)error='每批至多 120 行、3600 字，请分批核点'
    if(!error){
      tokens.forEach(({code,line})=>{
        const i=codes.get(code)
        if(i==null)unknown.push(line)
        else if(prior.has(i))duplicates.push(i)
        else {prior.add(i);add.push(i)}
      })
      if(unknown.length)error='第 '+unknown.slice(0,6).join('、')+' 行不在本版名单，整批未记。核对退出者或代号'
      else if(!add.length)error='没有新增人员，重复提交不计入'
    }
    const missed=d.roster.flatMap((_,i)=>prior.has(i)?[]:[i])
    return {lines:tokens.length,add:error?[]:add,duplicates,unknown,missed:error?status(d,stop).missing:missed,error}
  }
  function demo(d){
    const omit=d.roster.findLastIndex(x=>x.kind==='儿童')
    const i=omit>=0?omit:d.roster.length-1
    const ids=d.roster.filter((_,k)=>k!==i).map(x=>x.contact)
    if(ids.length)ids.push(ids[0])
    return ids.join('\n')
  }
  // 只比较本团实际确认过的 M 版。行程与通知之外的内部字段不得进入团员提示。
  function correction(d,version){
    if(!ready(d))return null
    const before=d.versions.find(v=>v.m&&v.m<d.mRev&&norm(version)===edition({...d,qRev:v.q,mRev:v.m}))
    if(!before)return null
    const current=d.versions.at(-1),lines=[]
    const car=(v,i)=>v.rows[0].services?.[i].name||v.rows[0].name
    if(before.date!==current.date||before.days.length!==current.days.length){
      lines.push('出行日期已调整，请按新版重新核对全程。')
    }
    if(before.meet.time!==current.meet.time||before.meet.place!==current.meet.place||before.date!==current.date)
      lines.push('首日集合改为 '+current.date+' '+current.meet.time+' '+current.meet.place)
    for(const [i,day] of current.days.entries()){
      const j=before.days.findIndex(x=>x.date===day.date)
      const old=before.days[j]
      if(!old||car(before,j)!==car(current,i))
        lines.push(day.date+' 计划用车　'+(old?car(before,j)+' → ':'')+car(current,i))
      if(i&&(!old||j===0||before.rows[1].name!==current.rows[1].name))
        lines.push(day.date+' 酒店集合　'+current.rows[1].name+'（具体点位请与领队核实）')
      if(!old||JSON.stringify(old)!==JSON.stringify(day)||before.rain.includes(day.date)!==current.rain.includes(day.date))
        lines.push(day.date+(current.rain.includes(day.date)?' 雨天':'')+'　'+(day.stops.join('、')||'无体验安排')+' · '+day.end+' 结束')
    }
    return [d.id+' · 请停用 '+norm(version),'改用 '+edition(d)+' 的通知和行程',...lines,
      '仅提示交通、集合和日程变化，请以完整新版为准，出发前与领队核实。合成演练。'].join('\n')
  }
  // 所有写入都重新核对团单版本、站次和名册。人数复点与逐人点名是两份独立输入。
  function record(d,target,op,time=new Date().toISOString()){
    if(!ready(d)||target.edition!==edition(d)||d.settled)throw Error('当前团单不可编辑，请返回核对材料和结算状态')
    const stop=stops(d).find(s=>s.key===target.key)
    if(!stop)throw Error('本版没有此站，请重选')
    const current=active(d)||{edition:edition(d),last:{},points:{}}
    if(op.type==='select')return {...d,muster:{...current,last:{...current.last,[stop.day]:stop.key}}}
    const row=current.points[stop.key]||empty()
    const next={...row,time,confirmed:''}
    switch(op.type){
      case 'add':case 'undo':{
        if(!Number.isInteger(op.i)||!d.roster[op.i])throw Error('成员不在当前名单')
        if(op.type==='add'){
          if(row.seen.includes(op.i))return d
          next.seen=row.seen.concat(op.i)
        }else{
          if(!row.seen.includes(op.i))return d
          next.seen=row.seen.filter(k=>k!==op.i)
        }
        break
      }
      case 'batch':{
        const result=examine(d,stop,op.version,op.lines)
        if(result.error)throw Error(result.error)
        next.seen=row.seen.concat(result.add)
        next.excluded+=result.duplicates.length
        next.lastBatch={lines:result.lines,added:result.add.length,repeated:[...new Set(result.duplicates)]}
        break
      }
      case 'count':
        if(!/^(0|[1-9]\d?)$/.test(String(op.value)))throw Error('请填写独立复点人数，范围 0–99 的整数')
        if(row.count===+op.value)return d
        next.count=+op.value
        break
      case 'confirm':
        if(!status(d,stop).canConfirm)throw Error('请先核实待点代号与复点差额')
        if(row.confirmed)return d
        next.confirmed=time
        break
      case 'clear':break
      default:throw Error('不支持的点名操作')
    }
    if(next.seen!==row.seen)next.count=null
    const points={...current.points,[stop.key]:next}
    if(op.type==='clear')delete points[stop.key]
    return {...d,muster:{edition:current.edition,last:{...current.last,[stop.day]:stop.key},points}}
  }
  function totals(d){
    const rows=stops(d).map(stop=>({stop,...status(d,stop)})).filter(x=>x.time)
    return {rows,pending:rows.filter(r=>!r.checked)}
  }
  function report(d,stop,blocked,when){
    const s=status(d,stop)
    const label=i=>d.roster[i].contact+'（'+d.roster[i].kind+'）'
    const local=t=>new Date(t).toLocaleString('zh-CN')
    return ['转场点名 · 内部交接 · 合成演练',d.id+' · '+edition(d),
      stop.date+' '+stop.at+' '+stop.place+' · '+stop.label+' · 计划用车 '+stop.car,
      '导出时刻 '+when+' · 仅限本机记录，不构成送达、预订或放行许可',
      blocked?'用车待核 · 暂停发放，联系计调复核':'用车另行人工核实',
      '本站 '+s.title+' · 逐人 '+s.present.length+' / '+d.roster.length+' · 独立复点 '+(s.count??'未填')+
        ' · 排除重复 '+s.excluded+' 次',
      '待点代号 '+(s.missing.map(label).join('、')||'无'),
      '已点代号 '+(s.present.map(label).join('、')||'无'),
      '本站最近记录 '+(s.time?local(s.time):'未开始')+' · 人工确认 '+(s.confirmed?local(s.confirmed):'未确认')+'（本机时间）',
      '本版已记录站次（未开始的站不计入）',
      ...totals(d).rows.map(r=>r.stop.date+' '+r.stop.at+' '+r.stop.place+' · '+r.title+' · '+r.present.length+'/'+d.roster.length),
      '请与接班人当面核对差异，未点不等于退团。下一站重新清点。'].join('\r\n')
  }
  return {ready,edition,stops,station,active,status,examine,demo,correction,record,totals,report}
})
