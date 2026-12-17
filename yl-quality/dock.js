// 每张单只对应一个供方和批次。到货行单独留痕，绝不写入准入、客诉或库存。
(function(root){
'use strict'
const C=root.YL||require('./core.js')
const ensure=(ok,msg)=>{if(!ok)throw Error(msg)}
const copy=x=>JSON.parse(JSON.stringify(x))
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const clean=v=>String(v??'').trim()
const code=v=>clean(v).normalize('NFKC').toUpperCase()
function usable(v){
  const t=clean(v)
  return t.length>0&&t.length<=120&&!/^(无|待补证?|未核|待核对?|未知|空|待定|待填|暂无|N\/?A|[-—.。/]+)$/i.test(t.replace(/\s/g,''))&&!/[\x00-\x1f\u2028-\u202e]/.test(t)
}
function value(v,label){
  const t=clean(v)
  ensure(usable(t),'请填写'+label+'，不能使用占位文字')
  return t
}
function amount(v){
  ensure(/^[1-9]\d{0,5}$/.test(clean(v)),'筐数须为 1 至 999999 的整数')
  return Number(v)
}
function lineId(v){
  const id=code(v)
  ensure(/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(id),'运单行号限 1–40 位，使用字母、数字、点、横线或下划线')
  return id
}
function stamp(s,d,action,actor,ref,row,detail){
  d.log.push(copy({seq:d.log.length+1,date:s.day,action,actor,ref,line:row?.id||'',detail}))
}
function origin(s,source,plan){
  ensure(plan?.rows?.length===1,'请从预演中明确选一批')
  const p=C.previewTransit(s,s.batches[source],plan)
  return copy({source,plan,src:p.src,base:p.rows[0],day:s.day})
}
function create(s,source,plan,data){
  const scope=origin(s,source,plan)
  const {id}=scope.base,vendor=scope.src.vendor
  ensure(!(s.docks||[]).some(d=>d.vendor===vendor&&d.id===id),'已有该批交接，请核对旧单并更新依据')
  const actor=value(data.actor,'建单人代号'),total=amount(data.total)
  ensure(data.confirm,'请确认所选批号和计划总筐数')
  const d={id,vendor,total,scope,lines:[],log:[]}
  stamp(s,d,'建单',actor,plan.ref,null,{scope,total})
  s.docks??=[]
  s.docks.unshift(d)
  return d
}
// 核对日独立于上轮的预计日。已实到的往日不按「预计日已过」处理。
function assess(s,d,line){
  const {source,src,base,plan}=d.scope
  const holds=[],lot=s.batches[d.id],vendor=d.vendor
  let r,live,review='',documents=[],alerts=[]
  if(!line.arrived)return {group:'未实到',holds:['采购补实到日，预计日不能代替'],eligible:false}
  if(!C.validDate(line.arrived)||line.arrived>s.day)holds.push('采购核对实到日')
  try{
    const arrival={...plan,rows:[{...plan.rows[0],eta:line.arrived}]}
    const projected=C.previewTransit(s,s.batches[source],arrival,{arrived:true})
    r=projected.rows[0];live=projected.src
    if((r.group!=='独立用证'&&!eq(live,src))||base.relation!==r.relation||base.channel!==r.channel||base.product!==r.product)
      holds.push('来源版本、渠道或引用变化，供应商管理从预演更新依据')
    if(r.ruleDate&&line.arrived<r.ruleDate)holds.push('品控补实到日的历史规则')
    if(['范围缺口','待核实'].includes(r.group))holds.push(r.action)
    if(r.group==='独立用证'&&!lot)holds.push('临时独立证未登记，供应商管理补单独授权')
    if(r.group==='拟核新证'&&!usable(plan.no))holds.push('供应商管理补拟证编号')
    if(r.group!=='独立用证'&&!usable(plan.ref))holds.push('采购补运单或替代依据')
  }catch(err){holds.push('重新核对来源 · '+err.message)}
  if(lot){
    review=C.status(s,'batch',lot.id)
    documents=lot.docs.map(x=>[x.type,x.no,x.revision||1])
    if(['需复审','退回补正'].includes(review))holds.push('品控处理批次准入 · '+review)
    const check=C.inspect(s,lot)
    for(const x of check.docs){
      if(x.problems.length)holds.push(x.owner+'核对'+x.type+' · '+x.problems.join('，'))
      const doc=x.doc
      if(doc&&(x.type!=='主体资质'||r?.group==='独立用证')&&(doc.issued>line.arrived||doc.expires<line.arrived))
        holds.push(x.owner+'核对'+x.type+'的实到日有效期')
    }
    if(check.labels.some(x=>x.problem))holds.push('品控核对实标差异')
  }
  const risk=C.risk(s,vendor)
  alerts=risk.alerts.map(x=>x.id)
  if(alerts.length)holds.push('品控核实未排除线索 '+alerts.join('、')+'，不据此判责')
  if(risk.level==='高风险')holds.push('供应商管理复评高风险')
  if(C.vendorDecision(s,vendor)==='暂停合作')holds.push('供应商暂停合作，联系供应商管理')
  const independent=r?.group==='独立用证'
  const doc=independent?lot?.docs.find(x=>x.type==='主体资质')?.no:line.arrived<plan.effective?src.no:plan.no
  const tickets=lot?C.ticketsOf(s,d.id).filter(t=>!t.closed).map(t=>t.id):[]
  return {eligible:!holds.length,holds,group:r?.group||'来源待核',doc:doc||'缺编号',rule:r?.rule,
    ruleDate:r?.ruleDate,required:r?.required,relation:r?.relation,review,documents,alerts,tickets,
    channel:r?.channel,...(independent?{}:{source:live?.no,version:live?.revision,ref:plan.ref,effective:plan.effective,scope:plan.scope})}
}
function inspect(s,d,line){
  const check=assess(s,d,line)
  const {id,qty,arrived,order,receipt}=line
  // 工单仅作回查线索，新投诉不单独改变指令。限制、所用证明或实到变化时要求重核。
  const {tickets,...basis}=check
  const snapshot=copy({id,qty,arrived,basis})
  const stale=!!order&&(!eq(snapshot,order.snapshot)||!!line.corrected)
  const state=stale?(receipt?'已回执待复点':'撤回待核'):receipt?'已回执':order?'待仓库回执':arrived?'待品控签认':'待补实到'
  const route=stale?'暂停执行':!arrived?'待核实':order?.route||(check.eligible?'转待验':'隔离')
  return {line,check,snapshot,state,route,stale,token:JSON.stringify([d.log.length,snapshot])}
}
function summary(s,d){
  const rows=d.lines.map(line=>inspect(s,d,line))
  const sum=fn=>rows.reduce((v,r)=>v+(fn(r)?r.line.qty:0),0)
  const assigned=sum(()=>true),known=sum(r=>r.line.arrived),done=sum(r=>r.state==='已回执')
  const held=sum(r=>r.line.arrived&&!r.check.eligible)
  const oldGap=d.scope.base.group==='范围缺口'
  const scopeGap=sum(r=>r.check.group==='范围缺口')
  const unclear=sum(r=>r.line.arrived&&['待核实','来源待核'].includes(r.check.group))
  const comparable=known>0&&d.scope.base.group!=='待核实'&&!unclear
  return {rows,assigned,known,done,held,missing:d.total-known,remainder:d.total-assigned,
    oldGap:d.scope.base.group==='待核实'?null:oldGap?known:0,scopeGap,unclear,comparable,stale:sum(r=>r.stale),pending:d.total-done}
}
function validateTime(s,arrival){
  ensure(!arrival||C.validDate(arrival)&&arrival>='0001-01-01'&&arrival<=s.day,'实到日不能晚于核对日 '+s.day+'，未到请留空')
}
function amendTotal(s,d,data){
  ensure(s.docks?.includes(d),'请重开当前到货单')
  const total=amount(data.total),actor=value(data.actor,'采购代号'),ref=value(data.ref,'变更依据')
  const assigned=d.lines.reduce((n,x)=>n+x.qty,0)
  ensure(total>=assigned,'已分配 '+assigned+' 筐，请先核对并更正误录行')
  ensure(total!==d.total,'总数没有变化')
  ensure(data.confirm,'请确认已核对采购计划和运单')
  stamp(s,d,'更正计划总数',actor,ref,null,{before:d.total,after:total,assigned})
  d.total=total
}
function submit(s,d,index,cmd,data){
  ensure(s.docks?.includes(d),'请重开当前到货单')
  const line=d.lines[index],actor=value(data.actor,'岗位代号')
  const v=line&&inspect(s,d,line)
  if(cmd!=='add')ensure(v&&v.token===data.token,'单据或依据已变化，请重开本车核对')
  if(cmd==='edit'||cmd==='add'){
    const id=lineId(data.id),qty=amount(data.qty),arrived=clean(data.arrived)
    validateTime(s,arrived)
    const old=cmd==='edit'?line:null
    ensure(!s.docks.some(x=>x.vendor===d.vendor&&x.lines.some(r=>r!==old&&r.id===id)),'同供方运单行号重复，请查原行或补行号')
    const capacity=d.total-d.lines.reduce((n,x)=>n+(x===old?0:x.qty),0)
    ensure(qty<=capacity,'超出批次计划，本次最多 '+capacity+' 筐。请核对误录行或点「改总数」核对采购计划')
    const ref=value(data.ref,old?'更正依据':'收货记录索引')
    const next={id,qty,arrived,ref,actor}
    if(old){
      ensure(!old.order||old.id===id,'更改行号前，先按原行号复点并撤回指令')
      ensure(old.id!==id||old.qty!==qty||old.arrived!==arrived,'没有变化，无需重复保存')
      ensure(!old.order||data.confirm,'已有指令，请确认暂停原指令并通知仓库')
      stamp(s,d,'更正到货',actor,ref,next,{before:{id:old.id,qty:old.qty,arrived:old.arrived},after:next})
      if(old.order)old.corrected=true
      Object.assign(old,next)
    }else{
      stamp(s,d,'登记到货',actor,ref,next,next)
      d.lines.push(next)
    }
    return
  }
  const ref=value(data.ref,'实物或单据索引')
  ensure(data.confirm,'请勾选人工确认')
  if(cmd==='void'){
    ensure(!line.order,'先核销旧指令再作废')
    stamp(s,d,'作废误录',actor,ref,line,line)
    d.lines.splice(index,1)
  }else if(cmd==='sign'){
    ensure(line.arrived&&!line.order,'缺实到日或已有指令，请核对')
    ensure(['隔离','转待验'].includes(data.route),'请选择仓库动作')
    ensure(data.route!=='转待验'||v.check.eligible,'该车仍有疑点，仅可先隔离')
    const order={actor,ref,date:s.day,route:data.route,snapshot:v.snapshot}
    stamp(s,d,'品控签认',actor,ref,line,order)
    line.order=order
  }else if(cmd==='ack'){
    ensure(!v.stale&&line.order&&!line.receipt,'无可执行的新指令，请联系品控')
    ensure(code(data.scan)===line.id,'运单行号不符，停止并核对车次')
    ensure(amount(data.qty)===line.qty,'实点筐数不符，请复点。录错可重填，实物有差异请联系采购更正并重新签认')
    ensure(code(actor)!==code(line.order.actor),'请由另一名仓库经办人复核')
    ensure(data.zone===(line.order.route==='隔离'?'隔离区':'待验区'),'库区与指令不符，核清库位后再回执')
    const receipt={actor,ref,date:s.day,zone:data.zone,qty:line.qty}
    stamp(s,d,'仓库回执',actor,ref,line,receipt)
    line.receipt=receipt
  }else if(cmd==='recall'){
    ensure(line.order,'无待撤回指令')
    ensure(code(actor)!==code(line.order.actor),'请由另一名仓库经办人复点')
    stamp(s,d,'仓库复点撤回',actor,ref,line,{previous:line.order,receipt:line.receipt})
    delete line.order;delete line.receipt;delete line.corrected
  }else throw Error('未知操作')
}
function refresh(s,d,next,actor,ref,confirmed){
  ensure(confirmed,'请确认更新依据并核对受影响的旧指令')
  value(actor,'核对人');value(ref,'替代依据')
  const fresh=origin(s,next.source,next.plan)
  ensure(s.docks.includes(d)&&fresh.src.vendor===d.vendor&&fresh.base.id===d.id&&fresh.base.product===d.scope.base.product,'必须为原供方、原批号和商品')
  ensure(!eq(fresh,d.scope),'依据未变化')
  stamp(s,d,'更新核对依据',actor,ref,null,{before:d.scope,after:fresh})
  d.scope=fresh
  d.lines.forEach(x=>{if(x.order)x.corrected=true})
}
function validate(s){
  if(s.docks===undefined)return
  const seen=new Set(),bad='到货交接存档异常'
  ensure(Array.isArray(s.docks),bad)
  for(const d of s.docks){
    ensure(d?.scope?.base?.id===d.id&&s.batches[d.scope.source]?.vendor===d.vendor&&d.scope.src?.vendor===d.vendor&&
      d.scope.base.id===code(d.scope.plan?.rows?.[0]?.id)&&Array.isArray(d.scope.base.tickets)&&
      d.scope.plan?.rows?.length===1&&C.validDate(d.scope.plan.effective)&&Array.isArray(d.lines)&&Array.isArray(d.log)&&
      d.log.length&&d.log.every((x,i)=>x?.action&&x.seq===i+1)&&!seen.has(d.vendor+'#'+d.id),bad)
    seen.add(d.vendor+'#'+d.id)
    let total=0
    for(const x of d.lines){
      const key=d.vendor+'|'+lineId(x.id)
      const o=x.order,a=x.receipt
      ensure(x.id===lineId(x.id)&&!seen.has(key)&&typeof x.qty==='number'&&typeof x.arrived==='string',bad)
      if(o)ensure(o.snapshot?.id===x.id&&o.snapshot.basis&&usable(o.actor)&&usable(o.ref)&&
        C.validDate(o.date)&&['隔离','转待验'].includes(o.route),bad)
      if(a)ensure(o&&a.qty===o.snapshot.qty&&a.zone===(o.route==='隔离'?'隔离区':'待验区')&&
        usable(a.actor)&&usable(a.ref)&&code(a.actor)!==code(o.actor)&&C.validDate(a.date),bad)
      seen.add(key)
      validateTime(s,x.arrived)
      total+=amount(x.qty)
    }
    ensure(total<=amount(d.total),bad)
  }
}
function handoff(s,d){
  const stat=summary(s,d)
  return stat.rows.map(v=>[d.id,v.line.id,v.line.arrived||'未确认实到',v.line.qty+' 筐',v.state,v.route,
    v.line.ref&&'收货依据 '+v.line.ref,v.line.order&&!v.stale&&'品控 '+v.line.order.actor+' / '+v.line.order.ref,
    ...v.check.holds,...(v.check.tickets||[])].filter(Boolean).join(' · ')).concat(stat.remainder?[d.id+' 采购还需拆分 '+stat.remainder+' 筐']:[])
}
function text(s,d,mode){
  const stat=summary(s,d),{base,src,plan}=d.scope
  const out=['永润智配　到货交接 · '+mode+' · 核对日 '+s.day,'仅合成演示，待验和隔离均不构成放行。复核最新指令后再处置，不据投诉判责。',
    [d.vendor,d.id,base.product,base.channel,'原证 '+src.no+' R'+src.revision,'拟证 '+(plan.no||'待核'),plan.scope,plan.effective,plan.ref].join(' / '),
    '计划 '+d.total+' 筐，实到 '+stat.known+'，未确认 '+stat.missing+'，有效回执 '+stat.done+'，待复点或撤回 '+stat.stale,
    '按预计日整批套用范围缺口 '+(stat.oldGap??'待核')+'，按实到逐车范围缺口 '+stat.scopeGap+'，另有待判 '+stat.unclear+'（筐，只计已知实到）',
    ...handoff(s,d)]
  for(const v of stat.rows){
    const {line,check}=v
    out.push([line.id,check.group,check.doc,check.rule,check.required,check.relation,line.order?.actor,line.order?.ref,line.receipt?.zone,line.receipt?.actor,line.receipt?.ref].filter(Boolean).join(' / '))
  }
  out.push('按序留痕（历史指令不能替代当前核对）')
  for(const h of d.log)out.push([h.seq,h.date,h.action,h.line,h.actor,h.ref,JSON.stringify(h.detail)].join(' / '))
  return out.map(x=>x.replace(/[\x00-\x1f\u2028-\u202e]/g,' ')).join('\r\n')
}
const api={origin,create,submit,refresh,amendTotal,inspect,summary,validate,handoff,text}
if(typeof module==='object'&&module.exports)module.exports=api
else root.Dock=api
})(globalThis)
