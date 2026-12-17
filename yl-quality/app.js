(function(){
'use strict'
const C=window.YL,{icon:I,logo,food,scene}=window.Art
const $=id=>document.getElementById(id)
const e=window.Reports.escape
const KEY='yl-quality:workspace:v1'
// 独立窗口只在内存里演练，不读取、保存或重置日常存档。
const exercise=new URLSearchParams(location.search).get('demo')==='paired'
function pairedExample(){
  const state=C.seed()
  const first=state.tickets.find(t=>!t.closed&&C.gaps(t).length&&C.recurrence(state,t).latest)
  if(!first)return {state}
  const a=state.batches[first.batch],prior=C.recurrence(state,first).latest
  const b=C.batchesOf(state,a.vendor).find(x=>x!==a&&x.sku===a.sku&&x.id!==prior.batch&&!C.inspect(state,x).errors)
  if(!b)return {state}
  const person={actor:'演示品控',note:'模拟授权清单 AZ-28',confirm:true}
  const second=C.addToComplaint(state,first,{...person,batch:b.id},'10:12')
  C.verify(state,second,0,{actor:'演示采购',result:'核实正常',note:b.route[0]})
  C.verify(state,second,1,{actor:person.actor,result:'待补证',note:'核对报告所列批号',owner:'品控值班员'})
  C.shareCredential(state,a,[b.id],person)
  C.updateDoc(state,b,'检测报告',{...b.docs.find(d=>d.type==='检测报告'),actor:person.actor,batch:a.id})
  for(const x of [a,b])C.review(state,'batch',x.id,{...person,result:C.blocks(state,x).length?'退回补正':'模拟通过'})
  return {state,first:first.id}
}
let persistent=true,previous,s,storageReason=''
const sample=exercise&&pairedExample()
if(exercise)s=sample.state
else try{
  previous=localStorage.getItem(KEY)
  s=previous===null?C.seed():C.readWorkspace(previous)
  window.Dock.validate(s)
}catch{
  s=C.seed()
  persistent=false
  storageReason=previous===undefined?'浏览器存储不可用。':'原存档无法读取，未覆盖。以下为临时合成样例。'
}
let page=0,selected=sample?.first||s.tickets[0].id,lot=s.tickets.find(t=>t.id===selected).batch,vendor=s.batches[lot].vendor,
    section=0,filter='全部',query='',batchQuery='',mobileDetail=exercise,lastDraft='',draft=null,toastTimer
const dialog=$('dialog')
const tabs=['客诉追溯','原料准入','供应商风险','复盘与迎审']
const byId=id=>s.tickets.find(t=>t.id===id)
const active=()=>byId(selected)
const batch=()=>s.batches[lot]
const fmt=date=>date.slice(5).replace('-','/')
const statusColor=v=>['查证中','待验证','待查证','待补证','证据不足','中风险','待复审','待首审','需复审','待处理','持续观察'].includes(v)?'amber':
 ['待整改','确认关联'].includes(v)?'blue':['高风险','发现异常','退回补正','暂停合作','已逾期'].includes(v)?'red':
 ['已结案','排除'].includes(v)?'gray':'green'
const badge=(v,color=statusColor(v))=>'<span class="badge '+color+'">'+e(v)+'</span>'
const button=(act,txt,cls='',id='',extra='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" data-id="'+e(id)+'" '+extra+'>'+txt+'</button>'
const arrow=I('arrow',15)
const title=(txt,side='')=>'<div class="between"><h3>'+txt+'</h3>'+side+'</div>'
const empty=txt=>'<div class="empty">'+I('info')+txt+'</div>'
const note=(txt,color='')=>'<div class="note '+color+'">'+I(color==='warn'?'warn':'info',17)+'<div>'+txt+'</div></div>'
const hint=txt=>'<p class="muted">'+txt+'</p>'
const pair=(a,b)=>'<div class="pair"><span>'+a+'</span><div>'+b+'</div></div>'
const options=(arr,v)=>arr.map(it=>{const [id,txt]=Array.isArray(it)?it:[it,it];return '<option value="'+e(id)+'" '+(v===id?'selected':'')+'>'+e(txt)+'</option>'}).join('')
const field=(label,control,wide=false)=>'<label class="field '+(wide?'full':'')+'"><span>'+label+'</span>'+control+'</label>'
const input=(key,label,v='',placeholder='',type='text',wide=false,max=120)=>field(label,'<input name="'+key+'" type="'+type+'" value="'+e(v)+'" placeholder="'+e(placeholder)+'" maxlength="'+max+'" required>',wide)
const area=(key,label,v='',placeholder='',rows=3)=>field(label,'<textarea name="'+key+'" rows="'+rows+'" placeholder="'+e(placeholder)+'" maxlength="3000" required>'+e(v)+'</textarea>',true)
const select=(key,label,arr,v='',wide=false)=>field(label,'<select name="'+key+'" required>'+options(arr,v)+'</select>',wide)
const confirm=txt=>'<label class="confirm full"><input type="checkbox" name="confirm" required><span>'+txt+'</span></label>'
const grid=html=>'<div class="fields">'+html+'</div>'
const actor=(v='',label='经办人')=>input('actor',label,v,'填写演示姓名')
const optional=(...args)=>input(...args).replace(' required>','>')
function notice(msg){
  $('toast').textContent=msg
  $('toast').classList.add('show')
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000)
}
function save(){
  try{
    if(exercise||!persistent) return
    if(localStorage.getItem(KEY)!==previous){persistent=false;storageReason='其他页面已改写存档，未覆盖该版本。';return}
    const next=JSON.stringify(s)
    localStorage.setItem(KEY,next)
    previous=next
  }catch{persistent=false;storageReason='未写入存档，请检查浏览器权限和可用空间。'}
}
function modal(name,content,form='',submit='保存',id='',wide=false,foot=''){
  dialog.className=wide?'wide':''
  dialog.innerHTML='<form data-form="'+form+'" data-id="'+e(id)+'"><header class="between"><h2 id="dialog-title">'+name+'</h2>'+
   button('dismiss',I('x',21),'round','','aria-label="关闭"')+'</header><div class="body">'+content+
   '<div id="error" role="alert"></div></div><footer>'+foot+button('dismiss',form?'取消':'关闭','outline')+
   (form?'<button type="submit" class="primary">'+submit+'</button>':'')+'</footer></form>'
  if(!dialog.open) dialog.showModal()
  dialog.querySelector('.body').scrollTop=0
  dialog.querySelector('textarea,input,select')?.focus({preventScroll:true})
}
function dockLabel(){
  const count=(s.docks||[]).filter(d=>window.Dock.summary(s,d).pending).length
  return I('box',17)+'到货交接'+(count?'<span class="badge amber">'+count+' 批待办</span>':'')
}
function render(){
  const pageTitle=['客诉工作台','原料准入','供应商风险','复盘与迎审'][page]
  const today=s.tickets.filter(t=>t.date===s.day).length
  const open=s.tickets.filter(t=>!t.closed).length
  const headerActions=[
    button('new',I('plus',20)+'受理客诉','primary large'),
    button('newBatch',I('plus',20)+'登记批次','primary large'),
    button('alert',I('plus',20)+'录入风险线索','primary large'),
    button('exportAll',I('download')+'导出迎审材料','primary large')][page]
  const subtitles=['今日新增 <b>'+today+'</b><i></i>待结案 <b>'+open+'</b>','共 '+Object.keys(s.batches).length+' 个批次','共 '+Object.keys(s.vendors).length+' 家供应商','近 30 个演示日，含当日']
  $('app').innerHTML='<header class="top"><div class="wrap bar"><div class="brand">'+logo+'永润智配</div><nav aria-label="主导航">'+
    tabs.map((v,i)=>button('page',I(['trace','shield','vendor','archive'][i])+v,page===i?'active':'',i,page===i?'aria-current="page"':'')).join('')+
    '</nav><div class="tools">'+(exercise?'<span class="demo"><b></b>双批演练 · 刷新重置</span>':
      '<a class="exercise" href="./index.html?demo=paired" target="_blank" rel="noopener" title="打开独立合成样例，刷新重置">'+I('swap',15)+'双批演练</a><span class="demo"><b></b>合成演示</span>')+
    button('settings',I('settings',20),'round','','aria-label="演示设置" title="演示设置与重置"')+'</div></div></header>'+
    '<main class="wrap '+(page===0?'cases ':'')+(mobileDetail?'focused':'')+'">'+(!persistent?note(storageReason+'当前操作仅保留在本页，请及时导出。','warn'):'')+
    '<div class="pageHead between"><div><h1>'+pageTitle+'</h1><span class="subtitle">'+subtitles[page]+'</span></div>'+
    (page<2?'<span class="dockButtons">'+button('dock',dockLabel(),'outline')+headerActions+'</span>':headerActions)+'</div>'+
    [workbench,admission,suppliers,reports][page]()+
    '<footer class="siteFoot"><span>'+I('calendar',15)+'演示日 '+e(s.day)+'</span>合成数据，仅作流程演示。规则可编辑，不构成法务或食安认定。'+button('settings','设置与重置','link')+'</footer></main>'
  observeMap()
}
function jump(p,id,sub=0){
  dialog.close()
  page=p
  section=sub
  mobileDetail=!!id
  if(p===0){selected=id||selected;query='';filter='全部'}
  if(p===1){lot=id||lot;batchQuery=''}
  if(p===2)vendor=id||vendor
  render()
  window.scrollTo(0,0)
}
const back=()=>button('list',I('back',17)+'返回列表','link goBack')
const search=(value,id,placeholder)=>'<div class="search">'+I('search',17)+'<input type="search" autocomplete="off" id="'+id+'" placeholder="'+placeholder+'" aria-label="'+placeholder+'" value="'+e(value)+'"></div>'
function workbench(){
  const matches=matchingTickets()
  if(matches.length&&!matches.includes(active())){selected=matches[0].id;section=0}
  return '<div class="desk"><aside class="panel"><div class="asideTop">'+title('客诉工单 <span class="count">'+s.tickets.length+'</span>',button('sort',I('filter',16)+'筛选','smallText'))+
    search(query,'query','工单、客户、批次、证号或供方')+
    '<div class="segments">'+['全部','处理中','已结案'].map(k=>button('filter',k,k===filter?'chosen':'',k)).join('')+'</div>'+
    (!['全部','处理中','已结案'].includes(filter)?button('filter',e(filter)+' '+I('x',14),'badge amber','全部'):'')+
    '</div><div class="list" id="ticketList">'+ticketList()+'</div></aside><article class="panel detail">'+(matches.length?back()+ticketDetail(active()):empty('请调整搜索或筛选条件'))+'</article></div>'
}
function matchingTickets(){
  return s.tickets.filter(t=>{
    const b=s.batches[t.batch]
    return [t.title,t.id,t.complaint,t.batch,t.customer,C.product(b),t.category,b.vendor,C.vendorOf(s,b),t.plan?.owner,t.plan?.caller,t.plan?.verifier,...b.docs.map(d=>d.no),...t.checks.flatMap(c=>[c?.ref,c?.owner])].join(' ').toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter==='全部'||(filter==='处理中'?!t.closed:filter===C.stage(t)))
  })
}
function ticketRow(t){
  const b=s.batches[t.batch],work=C.credentialWork(s,b)
  return button('choose',food(b.sku)+'<div class="rowInfo"><div class="between"><strong>'+e(t.title)+'</strong>'+badge(C.stage(t))+'</div>'+
    '<div class="between minor"><span>'+e(t.customer)+'</span><time>'+(t.date===s.day?'今天 '+t.time:fmt(t.date)+' '+t.time)+'</time></div>'+
    '<div class="rowBatch">'+e(b.id)+'<span>'+e(work?'资质待审':shortGap(t))+'</span></div></div>',
    'rowButton '+(t.id===selected?'selected':''),t.id,'aria-pressed="'+(t.id===selected)+'"')
}
function ticketList(){
  return matchingTickets().map(ticketRow).join('')||empty('没有匹配的工单，请调整筛选')
}
// 只沿当前批次与明确登记的主体资质关系绘制，不按同号或同供方推断关联。
let sourceType='主体资质'
const subjectType='主体资质'
const currentProof=b=>{
  const docs=C.inspect(s,b).docs
  const index=Math.max(0,docs.findIndex(x=>x.type===sourceType))
  return {docs,index,item:docs[index]}
}
function shortGap(t){
  const gaps=C.gaps(t)
  return t.closed?'已结案':gaps.length?'待补 '+gaps.map(g=>g.role).join('、'):'五岗已齐'
}
function targetBody(t,b,hit,selected){
  const work=C.credentialWork(s,b),state=C.status(s,'batch',b.id)
  const tag=work?(state==='待复审'?'待首审':'需复审'):state
  const last=state==='需复审'&&s.reviews.find(r=>r.type==='batch'&&r.id===b.id)
  const verdict='<span class="verdict"><span class="srOnly">批次准入</span>'+
    (last?'<small>原'+e(last.result)+' →</small>':'')+badge(tag)+'</span>'
  return '<span class="targetTitle">'+I('box',17)+'<b>'+e(b.id)+'</b>'+verdict+'</span>'+
    '<span class="targetInfo">'+(selected?'<b>本批</b>':'')+e(t?shortGap(t):'同证 · 其他批次')+'</span>'+
    '<span class="srOnly">'+(hit?'所选凭证关联':'所选凭证未关联')+'</span>'
}
function evidenceMap(t,b){
  const family=C.complaint(s,t),{docs,index,item}=currentProof(b)
  // 首单始终在前，切换工单时行位置不随选择跳动。
  const tickets=[...family.tickets].reverse()
  const link=item?.type===subjectType&&C.credentialLink(s,b)
  const related=link?C.batchesOf(s,b.vendor).filter(x=>C.credentialLink(s,x)?.group===link.group):[b]
  const rows=tickets.map(o=>({o,x:s.batches[o.batch]}))
  for(const x of related)if(!tickets.some(o=>o.batch===x.id))rows.push({x})
  const pending=related.filter(x=>C.credentialWork(s,x)).length
  const issue=item?.problems.length
  const available=!!item?.doc
  const caption=!available?'本批缺件':link?'共用 '+related.length+' 批':item.type===subjectType?'本批登记':'本批独立登记'
  const work=C.credentialWork(s,b)
  const impact=pending&&item?.type===subjectType?' · 待审 '+pending+' 批':''
  const clue=C.pendingChecks(s,b).length
  const info=issue?item.owner+'补证 · '+item.problems.join('，'):item?.type===subjectType&&work?work:
    item?.doc?[item.doc.scope,item.doc.expires+' 到期',item.doc.source].join(' · '):'请核实渠道要求'
  return '<section class="evidence" aria-label="证据与批次">'+
    '<div class="map"><div class="sources"><div class="mapHeading">'+I('vendor',16)+'<b>'+e(C.vendorOf(s,b))+'</b></div>'+
    '<div class="sourcesBody">'+(docs.map((d,i)=>{
      const bad=d.problems.length,warn=d.tips.length
      return button('source','<span class="paper">'+I(d.type===subjectType?'shield':d.type==='检测报告'?'trace':'ticket',19)+'</span>'+
        '<span class="sourceName"><strong>'+e(d.type)+'</strong><small>'+e(d.doc?.no||'未提交')+'</small></span>'+
        badge(!d.doc?'缺件':bad?'异常':warn?'临期':'匹配',bad?'red':warn?'amber':'green'),'source',i,
        'aria-pressed="'+(i===index)+'" aria-controls="batchTargets proofFocus"')
    }).join('')||empty('未配置证明'))+'</div></div>'+
    '<div class="siblings"><div class="mapHeading between"><b>本次投诉 · '+tickets.length+' 批</b>'+button('addLot',I('plus',14)+'同诉补单','smallText')+'</div>'+
    '<div class="targets" id="batchTargets">'+rows.map(({o,x})=>{
      const hit=available&&related.includes(x),selected=o===t
      return button(o?'ticket':'batch',targetBody(o,x,hit,selected),'target'+(hit?' hit':'')+(selected?' selected':''),o?.id||x.id,
        'data-lot="'+x.id+'" '+(selected?'aria-current="true" aria-disabled="true"':''))
    }).join('')+'</div></div>'+
    '<svg class="wires" aria-hidden="true" width="100%" height="100%"></svg></div>'+
    (family.unmatched.length?note('原文另提及 '+e(family.unmatched.join('、'))+'，请核对后补单。','warn'):'')+
    '<div class="proofFocus" id="proofFocus"><div class="focusText" aria-live="polite"><strong>'+e(caption+impact)+'</strong>'+
    '<span class="'+(issue?'issue':'')+'">'+e(info)+'</span></div>'+
    '<div class="credLinks">'+(available?button('openProof','原证与版本'+arrow,'link'):'')+
    (item?.type===subjectType&&available?button('transit','换证预演','link transitEntry',b.id):'')+
    (item?.type===subjectType&&available?button('quickShare','跨批复用','link'):'')+
    (item?button('quickDoc',link?'换证':available?'核对':'补录','outline'):'')+'</div></div>'+
    (item?.type!==subjectType&&work?'<div class="mapWarning">'+I('info',15)+e(work)+'</div>':'')+
    (clue?button('batch','供应商管理待核同号 '+clue+' 条'+arrow,'link',b.id):'')+'</section>'
}

// 绘制可变高度的来源与目标之间的线路。动画是一次性的，状态由文字和选中标记保留。
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const mapObserver=new ResizeObserver(()=>drawWires())
function observeMap(play=false){
  mapObserver.disconnect()
  const map=document.querySelector('.map')
  if(!map)return
  mapObserver.observe(map)
  drawWires(play)
}
function drawWires(play=false){
  const svg=document.querySelector('.wires'),src=document.querySelector('.source[aria-pressed=true]')
  if(!svg||!src||!svg.clientWidth)return
  const box=svg.getBoundingClientRect(),a=src.getBoundingClientRect()
  const x=a.right-box.left,y=a.top+a.height/2-box.top
  const targets=[...document.querySelectorAll('.target.hit')]
  const markup=targets.map(el=>{
    const r=el.getBoundingClientRect(),tx=r.left-box.left,ty=r.top+r.height/2-box.top,m=(tx+x)/2
    const path='M '+x+' '+y+' C '+m+' '+y+' '+m+' '+ty+' '+tx+' '+ty
    return '<path d="'+path+'" class="baseWire"/><path d="'+path+'" pathLength="1" class="flowWire"/>'+
      '<circle cx="'+x+'" cy="'+y+'" r="3.3"/><circle cx="'+tx+'" cy="'+ty+'" r="3.6"/>'
  }).join('')
  if(svg.layout!==markup){svg.innerHTML=markup;svg.layout=markup}
  if(play){
    for(const item of [src,...targets,...svg.querySelectorAll('.flowWire')])item.getAnimations().forEach(a=>a.cancel())
    if(reduced.matches)return
    // 保持端点几何位置不变，避免观察器在绘制途中重建路径。
    src.animate([{backgroundColor:'#bcead0'},{backgroundColor:'#e4f5eb'}],{duration:280})
    for(const line of svg.querySelectorAll('.flowWire')){
      line.animate([{strokeDashoffset:'1px'},{strokeDashoffset:'0px'}],{duration:440,easing:'ease-in-out'})
    }
    for(const dest of targets)dest.animate([
      {boxShadow:'0 0 0 0 #0d986900'},{boxShadow:'0 0 0 4px #0d986936',background:'#d6f4dc'},{boxShadow:'0 0 0 0 #0d986900'}
    ],{duration:490,delay:325})
  }
}
function selectSource(i){
  const t=active(),b=s.batches[t.batch],item=C.inspect(s,b).docs[i]
  if(!item)return
  sourceType=item.type
  document.querySelector('.evidence').outerHTML=evidenceMap(t,b)
  document.querySelector('.source[aria-pressed=true]').focus({preventScroll:true})
  observeMap(true)
}
function deadlineLink(b){
  const rows=C.deadlines(s,b.vendor)
  const expired=rows.filter(x=>x.remaining<0).length
  return button('deadlines','同供方到期证明 '+badge(rows.length+' 项',expired?'red':rows.length?'amber':'gray')+arrow,'link dueLink',b.id)
}
function deadlineRows(id,focus){
  const rows=C.deadlines(s,id)
  return hint('演示日 '+s.day+'，按批次列过期、今日到期和 '+s.warn+' 天内到期的登记。缺件或日期无效请另查批次。')+
    (rows.map(d=>'<div class="proof deadline"><div><strong>'+e(d.type)+'</strong>'+badge(d.state,d.remaining<0?'red':'amber')+
      '<small>'+e(d.doc.no)+' · R'+(d.doc.revision||1)+' · '+e(d.doc.expires)+' 到期</small>'+
      '<small>'+(focus?(d.batch===focus?'本批 · ':'其他批次 · '):'')+e(d.batch)+' · '+e(d.product)+' · '+e(d.channel)+'</small>'+
      '<small>'+e(d.owner)+'核对 · '+e(d.doc.source)+'</small>'+
      (d.problems.length?'<small class="issue">'+e(d.problems.join('，'))+'</small>':'')+'</div>'+
      button('dueDoc','核对证明'+arrow,'link',d.batch+'|'+d.index)+'</div>').join('')||empty('当前没有符合上述日期条件的证明'))
}
function roleNode(t,b,i){
  const role=C.roles[i],c=t.checks[i],done=C.complete(c),bad=c?.result==='发现异常'
  const result=done?c.result:c?'待补证':'待查证'
  return button('verify','<span class="illustration">'+scene(i)+'<span class="nodeState '+(done?(bad?'red':'green'):'pending')+'">'+
    I(done?(bad?'warn':'check'):'clock',13)+'</span></span><strong>'+role+'</strong><small>'+e(done?c.ref||result:c?.owner||b.nodes[i])+'</small>',
    'node '+(done?bad?'found':'done':'todo'),i,'aria-label="'+e(role+'查证，'+result+'，'+(c?.owner||b.nodes[i]))+'"')
}
function taskLine(t){
  const gaps=C.gaps(t),g=gaps[0]
  const next=t.closed||t.plan||!g?'':button('verify','补'+g.role+'凭据'+arrow,'primary',g.i)
  return '<div class="taskLine"><div><strong>五岗查证 <b>'+(C.roles.length-gaps.length)+' / '+C.roles.length+'</b></strong>'+
    (g?'<span>'+e(g.owner+' · '+g.need)+'</span>':'<span>'+e(C.stage(t))+'</span>')+'</div>'+next+'</div>'
}
function reviewTabs(t){
  const r=C.recurrence(s,t),n=C.roles.length-C.gaps(t).length
  return '<div class="subtabs">'+['跨岗查证 <em>'+n+'/5</em>','整改与结案','复发分析'+(r.prior.length?' <em>'+r.prior.length+'</em>':'')].map((txt,i)=>button('section',txt,i===section?'current':'',i,'aria-pressed="'+(i===section)+'"')).join('')+'</div>'
}
function lastAction(t,r){
  const o=r.latest,c=o&&r.compared.get(o.id)
  const ref=o?.closed?.ref||o?.checks.find(x=>x?.result==='发现异常'&&x.ref)?.ref
  const label=c?c.verdict:t.plan&&!t.closed?'比对两单凭据':ref?'凭据 '+ref:'查看上次凭据'
  return '<div class="lastAction">'+I('reset',18)+'<div><div class="lastHeading"><strong>上次整改</strong>'+
    (o?'<span>'+e(o.batch)+'</span>':'')+'</div><p>'+e(o?o.plan?.prevent||o.plan?.fix||'未记录预防措施':'暂无更早的同类结案')+'</p></div>'+
    '<div class="recap"><span>近 30 日同类 <b>'+r.prior.length+'</b>　已核同因 <b>'+r.same.length+'</b></span>'+
    (o?button('prior',e(label)+arrow,'link wrapButton',o.id):'')+'</div></div>'
}
function ticketDetail(t){
  const b=s.batches[t.batch],rec=C.recurrence(s,t)
  return '<div class="caseCover">'+window.Art.harvest(b.sku)+'<div class="coverText">'+
    '<div class="caseId">'+I('ticket',15)+e(t.id)+badge(C.stage(t))+'</div>'+
    '<h2>'+e(t.title)+'</h2><div class="caseClient">'+I('vendor',15)+e(t.customer)+'<span>'+e(t.date+' '+t.time)+'</span></div></div></div>'+
    '<div class="caseBody"><div class="caseBar">'+button('quote',I('chat',17)+'<span>'+e(t.raw)+'</span>'+arrow,'rawQuote')+
    button('exportTicket',I('download',16)+'导出工单','caseExport',t.id)+'</div>'+
    evidenceMap(t,b)+
    '<section class="trace"><div class="between"><div class="traceTitle"><h3>批次追溯</h3><span class="code">'+I('qr',15)+e(b.id)+'</span></div>'+
    '<div class="traceActions">'+deadlineLink(b)+button('batch','批次档案'+arrow,'link',b.id)+'</div></div>'+
    '<div class="chain">'+C.roles.map((role,i)=>roleNode(t,b,i)).join('')+'</div>'+taskLine(t)+'</section>'+
    lastAction(t,rec)+reviewTabs(t)+'<div class="subbody">'+[checks,rectify,repeats][section](t,b)+'</div></div>'
}
function checkLineRow(t,b,i){
  const c=t.checks[i],done=C.complete(c)
  return '<div class="checkGrid checkLine"><strong>'+C.roles[i]+'</strong><div class="excerpt">'+
    (c?'<b>'+e(c.owner||c.actor)+'</b>'+e(c.note):'<span class="muted">'+e(b.route[i])+'</span>')+'</div>'+
    badge(done?c.result:c?'待补证':'待查证')+button('verify',done||t.closed?'查看':c?'补证':'去查证',done?'smallText':'link',i)+'</div>'
}
function checks(t,b){
  return '<div class="checkGrid tableHead"><span>岗位</span><span>查证记录</span><span>状态</span><span>操作</span></div>'+
    C.roles.map((role,i)=>checkLineRow(t,b,i)).join('')+(!C.gaps(t).length||t.plan?'<div class="end">'+button('section','整改与结案'+arrow,'primary',1)+'</div>':'')
}
function showTab(i,focus){
  section=i
  const t=active()
  document.querySelector('.subtabs').outerHTML=reviewTabs(t)
  document.querySelector('.subbody').innerHTML=[checks,rectify,repeats][i](t,s.batches[t.batch])
  if(focus)document.querySelector('.subtabs .current').focus({preventScroll:true})
}
function afterVerification(i){
  const t=active(),b=s.batches[t.batch],chain=document.querySelector('.chain')
  const fromTable=document.activeElement?.closest('.checkLine')
  // 保持另外四岗的 DOM、凭证连线、页面滚动与其他批次不动。
  chain.children[i].outerHTML=roleNode(t,b,i)
  const node=chain.children[i]
  document.querySelector('.taskLine').outerHTML=taskLine(t)
  document.querySelector('.target.selected .targetInfo').innerHTML='<b>本批</b>'+e(shortGap(t))
  document.querySelector('.caseId .badge').outerHTML=badge(C.stage(t))
  const row=document.querySelector('#ticketList .selected')
  if(row&&matchingTickets().includes(t))row.outerHTML=ticketRow(t)
  else{filter='全部';query='';render();return}
  const line=document.querySelectorAll('.checkLine')[i]
  if(!section&&line){
    line.outerHTML=checkLineRow(t,b,i)
    document.querySelector('.subtabs').outerHTML=reviewTabs(t)
  }else showTab(section,false)
  const done=C.complete(t.checks[i])
  const retry=document.querySelectorAll('.checkLine')[i]?.querySelector('button')
  ;(fromTable&&retry?retry:node).focus({preventScroll:true})
  if(!reduced.matches){
    node.animate([{backgroundColor:done?'#c3f0ce':'#ffe2ac',transform:'translateY(-3px)'},{transform:'none'}],{duration:660,easing:'ease-out'})
    node.querySelector('.nodeState').animate([{transform:'scale(.4)'},{transform:'scale(1.2)'},{transform:'none'}],{duration:380})
  }
}
function chooseRelated(id){
  const old=active(),next=byId(id)
  if(!next||old===next)return
  if(!matchingTickets().includes(next)){query='';filter='全部'}
  selected=id;section=0;mobileDetail=true
  const position=document.querySelector('.map').getBoundingClientRect().top
  render()
  const map=document.querySelector('.map')
  if(map&&position<0)window.scrollBy(0,map.getBoundingClientRect().top-position)
  document.querySelector('.target.selected')?.focus({preventScroll:true})
  drawWires(true)
  notice('当前 '+next.batch+' · '+shortGap(next))
}
function followRow(task){
  const {kind,record,done,overdue,text}=task
  return '<div class="proof"><div>'+badge(done?'完成':overdue?'逾期':record?'待重试':'待办',done?'green':overdue?'red':'amber')+'　'+e(text)+
    (record?'<small>'+e([record.date,record.actor,record.ref,record.note].filter(Boolean).join(' · '))+'</small>':'')+
    '</div>'+button('follow',done?'更正':record?'重试':'登记','link',kind)+'</div>'
}
function changedSinceCheck(t){
  const updates=C.verificationChanges(s,t)
  if(!updates.length)return ''
  return '<div class="changes">'+title(t.closed?'复验至结案期间的变化':'复验后有变化',button('batch','批次档案'+arrow,'link',t.batch))+
    bullets(updates)+(t.closed?'':hint('请品控判断是否影响上次复验。必要时重新登记复验，结案时说明处理依据。'))+'</div>'
}
function rectify(t){
  const gaps=C.gaps(t),r=C.recurrence(s,t)
  if(gaps.length&&!t.closed) return note('待补凭据　'+e(gaps.map(g=>g.owner+' · '+g.need).join('；')),'warn')+
    (t.plan?button('returnChecks','退回补查','outline'):button('section','继续查证'+arrow,'link',0))
  const p=t.plan
  if(!p)return (t.returned?note('退回补查 · '+e(t.returned.actor)+'　'+e(t.returned.note),'warn'):'')+
    note('五岗查证已齐，请结合证据确认原因，记录纠正与预防措施。')+button('plan',I('edit')+'填写整改方案','primary')
  const pending=r.latest&&!r.compared.has(r.latest.id)
  const tasks=C.tasks(s,t),retry=tasks.some(x=>x.record&&!x.done)
  return title('整改方案',!t.closed&&p.due<s.day?badge('已逾期'):badge(C.stage(t)))+
    pair('原因分类',e(p.cause))+pair('原因说明',e(p.reason))+pair('纠正措施',e(p.fix))+pair('预防措施',e(p.prevent))+
    pair('负责人 / 期限',e(p.owner)+' / '+e(p.due))+changedSinceCheck(t)+
    (t.closed?pair('复验记录',e(t.closed.actor)+'（'+e(t.closed.verifiedOn||t.closed.date)+'）'+e(t.closed.ref)+' '+e(t.closed.note))+
      (t.closed.feedback?pair('客户回访',e(t.closed.caller)+'　'+e(t.closed.contactedOn)+'　'+e(t.closed.feedback)):'')+
      pair('结案日期',e(t.closed.date))+
      (t.closed.disposition?pair('复核与移交',e(t.closed.disposition)):'')+
      (t.closed.snapshot?button('atClose','查看结案时的批次与标准'+arrow,'link'):hint('早期记录未留存结案时的准入口径。')):
    '<section class="group">'+title('复验与回访')+tasks.map(followRow).join('')+'</section>'+
    (retry?note('上次办理未完成。请按记录重试，或退回补查。','warn'):'')+
    '<div class="end wrapline">'+button('returnChecks','退回补查','link')+button('plan','修改方案','outline')+
      (pending?button('prior','先比对上次整改'+arrow,'primary',r.latest.id):retry?'':button('close',I('check')+'复验结案','primary'))+'</div>')
}
function ticketLink(t){
  return button('ticket','<span><strong>'+e(t.title)+'</strong><small>'+e(t.id)+'　'+e(t.plan?.cause||'原因待确认')+'</small></span>'+badge(C.stage(t))+arrow,'jump',t.id)
}
function previousCard(t,o,r){
  const c=r.compared.get(o.id),canEdit=t.plan&&!t.closed
  const follow=t.closed&&t.comparisons?.some(x=>x.id===o.id&&x.verdict==='证据不足')
  return '<div class="prior"><div class="between wrapline"><strong>'+(o===r.latest?'上次整改':'历史整改')+' · '+o.closed.date+'</strong>'+
    badge(c?(c.ticketId?'案后复核 · ':'人工比对 · ')+c.verdict:o.plan?.cause===t.plan?.cause?'分类相同 · 未核因':'同类 · 未核因',c&&c.verdict!=='证据不足'?'blue':'amber')+'</div>'+
    '<p>'+e(o.batch)+'　'+e(o.plan?.prevent||'未留预防措施')+'</p>'+
    '<div class="between wrapline">'+button('ticket',e(o.id)+arrow,'smallText',o.id)+
    button('prior',(follow?'查看 / 追加凭据':canEdit?c?'查看 / 更正比对':'比对两单凭据':'查看上次凭据')+arrow,'link',o.id)+'</div>'+
    (c?'<small>'+e([c.role,c.actor,c.date,c.ref,c.note].filter(Boolean).join(' · '))+'</small>':'')+
    (c?.verdict==='证据不足'?'<small>追查 · '+e(c.owner||c.actor)+' · '+e(c.due||c.date)+'</small>':'')+'</div>'
}
function repeats(t){
  const r=C.recurrence(s,t)
  return title('近 30 天同类历史结案 '+r.prior.length+' 单')+
    hint('同一供应商、商品和问题类别，且早于本单受理日结案。分类一致 '+r.sameClass.length+' 单，人工确认同因 '+r.same.length+' 单。')+
    title('历次整改 · 含窗口外')+(r.history.map(o=>previousCard(t,o,r)).join('')||empty('暂无可比的上次整改'))+
    '<section class="group">'+title('近 30 天其他同类工单')+(r.related.filter(o=>C.complaintId(o)!==C.complaintId(t)&&!r.history.includes(o)).map(ticketLink).join('')||empty('暂无其他工单'))+'</section>'
}
function matchingBatches(){
  const term=batchQuery.trim().toLowerCase()
  return Object.values(s.batches).filter(b=>!term||[b.id,b.vendor,C.vendorOf(s,b),C.product(b),b.channel,...b.docs.map(d=>d.no),
    ...C.docVersions(s,b,'主体资质').map(x=>x.no),C.credentialLink(s,b)?.group].join(' ').toLowerCase().includes(term))
}
function batchList(){
  return matchingBatches().map(b=>{
    const a=C.inspect(s,b)
    return button('batch',food(b.sku)+'<div class="rowInfo"><div class="between"><strong>'+C.product(b)+'</strong>'+badge(a.errors?a.errors+' 项异常':a.tips?a.tips+' 项临期':'无差异',a.errors?'red':a.tips?'amber':'green')+'</div><div class="minor between"><span>'+b.id+'</span><span>'+C.status(s,'batch',b.id)+'</span></div></div>','rowButton '+(lot===b.id?'selected':''),b.id)
  }).join('')||empty('未匹配到批次')
}
function admission(){
  const matches=matchingBatches()
  if(matches.length&&!matches.includes(batch()))lot=matches[0].id
  return '<div class="desk"><aside class="panel"><div class="asideTop">'+title('批次清单')+search(batchQuery,'batchQuery','批次、商品、供应商或证号')+'</div><div id="batchList" class="list">'+batchList()+'</div></aside>'+
    '<article class="panel dossier">'+(matches.length?lotDetail(batch()):empty('请调整批次搜索条件'))+'</article></div>'
}
const bullets=lines=>'<ul class="reasons">'+lines.map(line=>'<li>'+e(line)+'</li>').join('')+'</ul>'
const ruleDate=r=>r.effective?r.effective+' 起生效':'初始生效日未登记'
function changes(type,id){
  const list=C.reviewChanges(s,type,id)
  if(!list.length)return ''
  const index=s.reviews.findIndex(r=>r.id===id&&r.type===type)
  return '<div class="changes">'+title('与上次复审相比',button('snapshot','上次快照'+arrow,'link',index))+bullets(list)+'</div>'
}
function schedule(b){
  const queue=s.scheduled?.[C.ruleKey(b)]||[]
  return queue.map(r=>'<details class="queued"><summary>待生效 · '+e(r.version)+'　'+r.effective+'</summary>'+
    pair('登记人',e(r.actor))+Object.entries(C.ruleFields).map(([k,name])=>pair(name,e(r[k]))).join('')+
    button('cancelRule','撤回此版本','danger',r.version)+'</details>').join('')
}
function checkLine(c){
  return c.id+' · '+c.from+' 的主体资质 '+c.oldNo+' → '+c.no+' R'+c.sourceRevision
}
function credentialChecks(b){
  return C.pendingChecks(s,b).map(c=>'<div class="checkNotice"><strong>待核同号 · 供应商管理</strong>'+
    '<small>'+e(checkLine(c))+'</small><small>本批仍用旧号。请核原件，线索不影响评分或原决定。</small>'+
    '<div class="credLinks">'+button('batch','查变更批次'+arrow,'link',c.from)+button('resolveCheck','登记无需跟换','link',c.id)+'</div></div>').join('')
}
function credentialTools(b){
  const link=C.credentialLink(s,b),work=C.credentialWork(s,b)
  const count=link?C.batchesOf(s,b.vendor).filter(x=>C.credentialLink(s,x)?.group===link.group).length:0
  return (link?'<small>共用 '+e(link.group)+' · 第 '+link.edition+' 版 · 当前 '+count+' 批</small>':'')+
    (work?'<small class="issue">'+e(work)+'</small>':'')+
    '<div class="credLinks">'+button('share','跨批复用'+arrow,'link')+
    button('transit','换证预演'+arrow,'link transitEntry',b.id)+
    (s.credentialEvents?.some(x=>x.vendor===b.vendor)||s.credentialChecks?.some(x=>x.vendor===b.vendor)?button('credentialList','换证与复审'+arrow,'link',b.vendor):'')+'</div>'+
    credentialChecks(b)
}
function lotDetail(b,rule=s.rules[C.ruleKey(b)],v=C.vendorOf(s,b),a=C.inspect(s,b),blocked=C.blocks(s,b)){
  const alerts=C.risk(s,b.vendor).alerts
  const related=C.complaint(s,active()).tickets.find(t=>t.batch===b.id)
  const common=C.credentialLink(s,b)?.group
  const origin=related||(common&&C.credentialLink(s,s.batches[active().batch])?.group===common&&active())
  return back()+(origin?button('ticket',I('back',15)+(related?'回到本批工单 ':'回到同证工单 ')+e(origin.id),'link returnCase',origin.id):'')+
    '<div class="between wrapline"><div class="heading"><h2>'+C.product(b)+'</h2>'+badge(C.status(s,'batch',b.id))+'</div>'+
    '<div class="actions">'+button('exportBatch',I('download',16)+'导出','outline',lot)+button('reviewBatch','人工复审','primary')+'</div></div>'+
    '<div class="meta"><span>'+I('qr',16)+b.id+'</span><span>入库登记 '+b.date+'</span>'+button('vendor',I('vendor',16)+e(v)+arrow,'link',b.vendor)+deadlineLink(b)+'</div>'+
    '<div class="standard between wrapline"><div><strong>'+b.channel+' · '+e(rule.version)+'</strong><small>演示标准 · '+ruleDate(rule)+'</small></div><div class="actions">'+button('channel','变更渠道','link')+button('rule',I('settings',16)+'编辑标准','link')+'</div></div>'+
    schedule(b)+changes('batch',b.id)+
    (blocked.length?note(e(blocked.join('，'))+'。当前仅可退回补正。','warn'):note('未命中拦截项。请人工核实原件和渠道要求后再作演示决定。'))+
    (alerts.length?button('vendor','核对供方线索 '+e(alerts.map(x=>x.id).join('、'))+arrow,'link wrapButton',b.vendor)+hint('线索未排除，不据此判责。'):'')+
    title('证明核验',badge(a.docs.length+' 类','gray'))+
    a.docs.map((d,i)=>'<div class="proof"><div><strong>'+e(d.type)+'</strong> '+badge(d.problems.length?'异常':d.tips.length?'临期':'匹配',d.problems.length?'red':d.tips.length?'amber':'green')+
      (d.doc?'<small>'+e(d.doc.no)+' · R'+(d.doc.revision||1)+'　'+e(d.doc.issuer)+'　'+e(d.doc.issued)+' 至 '+e(d.doc.expires)+'</small><small>范围 '+e(d.doc.scope)+(d.doc.metric?'　指标 '+e(d.doc.metric):'')+(d.doc.batch?'　批号 '+e(d.doc.batch):'')+(d.doc.vendor?'　供方 '+e(d.doc.vendor):'')+'　'+e(d.doc.source)+'</small>':'')+
      (d.problems.length||d.tips.length?'<small class="issue">'+e(d.owner+'核对 · '+[...d.problems,...d.tips].join('，'))+'</small>':'')+
      button('versions','适用依据与版本'+arrow,'link',i)+(d.type==='主体资质'&&d.doc?credentialTools(b):'')+'</div>'+
      button('doc',(d.type==='主体资质'&&C.credentialLink(s,b)?'换证':d.doc?'核对':'补录')+arrow,'link',i)+'</div>').join('')+
    '<section class="group">'+title('标签比对',button('label',I('edit',15)+'编辑实标','link'))+
    '<div class="diff tableHead"><span>字段</span><span>渠道标准</span><span>实际标签</span><span>比对</span></div>'+
    a.labels.map(x=>'<div class="diff"><strong>'+x.name+'</strong><span>'+e(x.expected)+'</span><span>'+e(x.actual||'—')+'</span>'+badge(x.problem||'一致',x.problem?'red':'green')+'</div>').join('')+'</section>'+
    reviewHistory('batch',lot)+'<section class="group">'+title('关联客诉')+(C.ticketsOf(s,lot).map(ticketLink).join('')||empty('暂无关联工单'))+'</section>'
}
function reviewHistory(type,id){
  const list=s.reviews.filter(r=>r.type===type&&r.id===id)
  return '<section class="group">'+title('人工复审记录')+(list.map(r=>'<div class="proof"><div>'+badge(r.result)+'　'+e(r.actor)+'　'+r.date+'<small>'+e(r.note)+'</small></div>'+button('snapshot','证据快照'+arrow,'link',s.reviews.indexOf(r))+'</div>').join('')||empty('还没有人工复审记录'))+'</section>'
}
function suppliers(){
  const id=vendor,r=C.risk(s,id),alerts=s.alerts.filter(a=>a.vendor===id)
  return '<div class="desk"><aside class="panel"><div class="asideTop">'+title('供应商名录')+'</div><div class="list">'+
    Object.entries(s.vendors).sort(([a],[b])=>C.risk(s,b).score-C.risk(s,a).score).map(([k,v])=>{
      const x=C.risk(s,k)
      return button('vendor','<div class="rowInfo"><div class="between"><strong>'+e(v)+'</strong>'+badge(x.level)+'</div><div class="minor between"><span>'+k+'　'+x.score+' 分</span><span>'+C.status(s,'vendor',k)+'</span></div></div>','rowButton '+(k===id?'selected':''),k)
    }).join('')+'</div></aside><article class="panel dossier">'+back()+
    '<div class="between wrapline"><div class="heading"><h2>'+e(s.vendors[id])+'</h2>'+badge(r.level)+'</div>'+button('reviewVendor','人工复评','primary')+'</div>'+
    '<div class="meta"><span>'+e(id)+'</span><span>复评结论　'+C.status(s,'vendor',id)+'</span></div>'+
    changes('vendor',id)+(C.vendorDecision(s,id)==='暂停合作'?note('当前暂停合作，重新复评前将继续拦截该供应商的批次。','warn'):'')+
    '<div class="score"><div><strong>'+r.score+'</strong> / 100</div><div class="meter"><b style="width:'+r.score+'%"></b></div></div>'+
    '<div class="parts">'+r.parts.map(([txt,count,w])=>'<div><span>'+txt+'</span><strong>'+count+' × '+w+' 分</strong></div>').join('')+'</div>'+
    hint('按全部登记批次累计证明和标签问题，按近 30 天逐工单计客诉。同一投诉多批分单会分别计分。'+s.score.medium+' 分起为中风险，'+s.score.high+' 分起为高风险，最高 100 分。评分仅用于演示。')+
    '<section class="group">'+title('外部风险线索',button('alert','录入线索'+I('plus',16),'link'))+
    (alerts.map(a=>'<div class="proof"><div><strong>'+e(a.type)+'</strong> '+badge(a.release?'已解除':a.review?.result||'待处理')+'<small>'+e(a.id)+'　'+a.date+'　命中 '+e(a.query)+'</small><p>'+e(a.note)+'</p>'+
      (a.review?'<small>'+e(a.review.result)+'　'+e(a.review.actor)+'　'+a.review.date+'　'+e(a.review.note)+'</small>':'')+
      (a.release?'<small>复核解除　'+e(a.release.actor)+'　'+a.release.date+'　'+e(a.release.note)+'</small>':'')+'</div>'+
      (!a.review?button('resolve','核对'+arrow,'link',a.id):a.review.result==='确认关联'&&!a.release?button('release','复核解除'+arrow,'link',a.id):'')+'</div>').join('')||empty('暂无已登记的外部线索'))+'</section>'+
    credentialQueue(id)+
    '<section class="group">'+title('到期证明')+deadlineRows(id)+'</section>'+
    '<section class="group">'+title('批次与证明')+C.batchesOf(s,id).map(b=>{
      const a=C.inspect(s,b)
      return button('batch','<span>'+C.product(b)+'　'+b.id+'</span><small>'+a.errors+' 项异常，'+a.tips+' 项临期</small>'+arrow,'jump',b.id)
    }).join('')+'</section>'+reviewHistory('vendor',id)+
    '<section class="group">'+title('近 30 天客诉')+(r.complaints.map(ticketLink).join('')||empty('没有相关工单'))+'</section></article></div>'
}
function workQueue(){
  const entries=s.tickets.filter(t=>!t.closed&&!C.gaps(t).length).map(t=>{
    const pending=C.tasks(s,t).filter(task=>!task.done)
    const r=C.recurrence(s,t)
    const compare=t.plan&&r.latest&&!r.compared.has(r.latest.id)?'品控 · 待比对 '+r.latest.id:''
    const lines=[...pending.map(x=>x.text),compare,...C.verificationChanges(s,t).map(x=>'品控复核 · '+x)].filter(Boolean)
    return {t,due:pending.map(x=>x.due).sort()[0]||t.plan?.due||'',lines}
  }).sort((a,b)=>a.due.localeCompare(b.due))
  return entries.map(({t,lines})=>'<div class="rec">'+button('handle','<span><strong>'+e(t.title)+'</strong><small>'+e(t.id)+'　'+e(t.batch)+'</small></span>'+badge(C.stage(t))+arrow,'jump',t.id)+
    (t.plan?'<small>整改 · '+e(t.plan.owner)+' · '+t.plan.due+'</small>':'')+
    (lines.length?bullets(lines):hint(t.plan?'待人工结案':'待录整改方案'))+'</div>').join('')||empty('暂无待整改或待复验工单')
}
function comparisonQueue(){
  const pending=C.openComparisons(s)
  if(!pending.length)return ''
  return '<section class="group">'+title('同因待追查',badge(pending.length+' 对','amber'))+
    hint('含已结案和 30 天窗口外的工单。补证不改原结案内容。')+
    pending.map(({t,o,c,owner,due,overdue})=>button('track','<span><strong>'+e(t.id)+' 与 '+e(o.id)+'</strong>'+
      '<small>'+e(t.batch)+' / '+e(o.batch)+'</small><small>'+e([owner,due,c.note].join(' · '))+'</small></span>'+
      badge(overdue?'已逾期':'追查','amber')+arrow,'jump',t.id+'|'+o.id)).join('')+'</section>'
}
function reports(){
  const recent=s.tickets.filter(t=>C.days(s.day,t.date)<30)
  const repeated=recent.filter(t=>C.recurrence(s,t).prior.length)
  const same=repeated.filter(t=>C.recurrence(s,t).same.length)
  return '<div class="reportGrid"><article class="panel dossier">'+title('复发追踪')+
    '<div class="totals">'+[['受理工单',recent],['已结案',recent.filter(t=>t.closed)],['同类再发',repeated],['同因再发',same]].map(([name,ts])=>'<div><span>'+name+'</span><strong>'+ts.length+'</strong></div>').join('')+'</div>'+
    hint('近 30 日受理 '+new Set(recent.map(C.complaintId)).size+' 条投诉，按批分单。同供方、商品和类别，前单早于本单受理日结案。同诉分单不互计复发，逐案核实同因，每张复发单只计一次。')+
    '<section class="group">'+title('同类再发明细')+(repeated.map(t=>'<div class="rec">'+ticketLink(t)+'<small>'+e(C.vendorOf(s,s.batches[t.batch]))+'　'+t.category+'　'+(C.recurrence(s,t).same.length?'已核实同因':'未确认同因')+'</small></div>').join('')||empty('近 30 天没有同类再发'))+'</section>'+
    comparisonQueue()+'<section class="group">'+title('整改待跟进')+workQueue()+'</section></article>'+
    '<aside class="panel dossier">'+title('迎审材料清单')+hint('导出全部演示记录为独立 HTML 文件，可离线查看或用浏览器打印为 PDF。')+
    [['供应商与风险线索',Object.keys(s.vendors).length+' 家'],['批次、证明及实标',Object.keys(s.batches).length+' 批'],['客诉与整改',s.tickets.length+' 单'],['人工复审及证据快照',s.reviews.length+' 条'],['资料与标准变更',s.history.length+' 条']].map(([a,b])=>pair(a,b)).join('')+
    '<section class="group">'+title('最近变更')+(s.history.slice(0,5).map(h=>'<div class="proof"><div>'+e(h.action)+'　'+e(h.actor)+'<small>'+h.date+'　'+e(h.ref)+'</small></div></div>').join('')||empty('尚未修改资料或标准'))+'</section></aside></div>'
}
const example='客户：星桥生鲜店，今天到货的番茄少了两筐，批次 YR-261214-03，麻烦核实。'
function newComplaint(){
  modal('受理客诉',area('raw','投诉原文',lastDraft,'粘贴客户反馈，建议包含客户、商品、批次和问题描述。',6)+
    button('example','填入示例','link')+hint('本地规则识别批号、商品别名与症状词。请仅输入合成内容，勿粘贴真实个人信息。'),'identify',I('spark')+'识别投诉')
}
const lotName=b=>b.id+'　'+C.product(b)+' / '+C.vendorOf(s,b)
function extraLots(){
  const lots=Object.values(s.batches)
  const suggested=lots.filter(b=>draft.references.includes(b.id))
  const order=[...suggested,...lots.filter(b=>!suggested.includes(b))]
  return '<details class="full extras" '+(suggested.length>1?'open':'')+'><summary>同一投诉还涉及其他批次</summary>'+
    hint('按同一个客户和类别逐批建单，分开查证。请只勾选额外批次。')+
    order.map(b=>'<label class="confirm"><input type="checkbox" name="extra" value="'+e(b.id)+'"><span>'+e(lotName(b))+(suggested.includes(b)?' · 原文提及':'')+'</span></label>').join('')+'</details>'
}
function confirmComplaint(){
  modal('核对受理信息',note('识别依据　'+e(draft.evidence||'没有匹配词')+'。按词典顺序推荐类别，无法理解否定或推断责任。')+
    (draft.warnings.length?note(e(draft.warnings.join('。')),'warn'):'')+grid(
    area('raw','原文（重新识别请返回上一步）',draft.raw,'',2).replace('<textarea','<textarea readonly')+
    input('customer','客户单位',draft.customer)+actor('', '受理人')+
    select('batch','首批',[['','请选择已登记的批次'],...Object.values(s.batches).map(b=>[b.id,lotName(b)])],draft.batch,true)+extraLots()+
    input('title','工单标题',draft.title,'', 'text',false,38)+select('category','问题类别',Object.keys(C.patterns),draft.category)+
    '<div class="full" id="countLots" role="status"></div>'+confirm('我已核对原文、客户、问题类别和实际批次')),'create','确认受理','',true,button('new','上一步','link'))
  countLots()
}
function countLots(){
  const form=dialog.querySelector('form'),first=form.elements.batch.value
  for(const box of form.querySelectorAll('[name=extra]')){
    box.disabled=box.value===first
    if(box.disabled)box.checked=false
  }
  const selected=[first,...new FormData(form).getAll('extra')].filter(Boolean)
  const others=draft.references.filter(x=>x.startsWith('YR-')&&!selected.includes(x))
  $('countLots').textContent='将建 '+selected.length+' 单'+(others.length?' · 原文未选 '+others.join('、'):'')
}
function addLot(){
  const t=active(),{tickets}=C.complaint(s,t)
  const available=Object.values(s.batches).filter(b=>!tickets.some(x=>x.batch===b.id))
  if(!available.length)return notice('其余批次需先在原料准入登记')
  modal('为同一投诉补开工单',pair('原单',e(t.id)+' · '+e(t.customer))+pair('原文',e(t.raw))+
    note('沿用原文、客户、标题和问题类别。补开的批次从零查证，不会改动原单或继承结论。')+
    grid(select('batch','补开批次',[['','请选择'],...available.map(b=>[b.id,lotName(b)])],'',true)+actor('','受理人')+
    confirm('已核对同一投诉和补充批次的签收记录')),'addLot','确认补开')
}
function verifyDialog(i){
  const t=active(),b=s.batches[t.batch],c=t.checks[i]
  const info=pair('关联批次',b.id+'　'+C.product(b))+pair('岗位记录',e(b.route[i]))+
    (i<2?button('batch','核对证明和标签'+arrow,'link',b.id):'')
  if(t.plan||t.closed)return modal(C.roles[i]+'查证',info+(c?pair('查证人',e(c.actor)+'　'+c.date)+pair('结论',badge(c.result))+pair('凭据索引',e(c.ref||'早期记录见说明'))+pair('证据与说明',e(c.note))+(c.shared?pair('共用依据',e(c.shared)):''):hint('未留凭据'))+(!t.closed?button('returnChecks','退回补查','link'):''))
  const origin=C.routeRef(b,i)
  modal(C.roles[i]+'查证',info+hint('如暂时拿不到凭据，选“待补证”并指定补证人。')+grid(
    actor(c?.actor,'查证人')+select('result','查证结论',[['','请选择结论'],'核实正常','发现异常','待补证'],c?.result)+
    input('ref','原始凭据编号或位置',c?.ref||origin,'如台账页码、签收单号','text',true)+
    '<div id="refIssues" class="full"></div>'+input('shared','共用依据',c?.shared,'更正索引，或说明凭据如何覆盖本批本岗','text',true)+
    input('owner','补证人',c?.owner,'指定补交人','text',true)+
    area('note','证据与说明',c?.note,'记录实际结果、异常依据或欠缺材料')+
    (origin?button('copyRoute','引用岗位记录','link',i):'')),'verify','保存查证',i)
  checkFields()
}
function checkFields(){
  const form=dialog.querySelector('form'),missing=form.elements.result.value==='待补证'
  for(const k of ['ref','owner']){
    const control=form.elements[k]
    control.disabled=control.closest('label').hidden=(k==='ref')===missing
  }
  form.elements.note.previousElementSibling.textContent=missing?'欠缺什么凭据':'核实结果与依据'
  const warnings=missing?[]:C.referenceWarnings(s,active(),+form.dataset.id,form.elements.ref.value)
  const shared=form.elements.shared
  shared.disabled=shared.closest('label').hidden=$('refIssues').hidden=!warnings.length
  $('refIssues').innerHTML=warnings.length?note(e(warnings.join('。'))+'。请更正编号或补充共用依据。','warn'):''
}
function priorDialog(id){
  const t=active(),o=byId(id),c=t.comparisons?.find(x=>x.id===id)
  const add=!!t.closed&&c?.verdict==='证据不足',editable=t.plan&&(!t.closed||add)
  const history=add?[c,...C.supplements(s,t,id).reverse()]:[]
  const last=history.at(-1)||c
  const record=(x,i)=>{
    const check=x.checks[i],route=s.batches[x.batch].route[i]
    return '<div><b>'+ (x===o?'上单':'本单')+' · '+e(x.batch)+'</b><p>'+e(route)+'</p><small>'+e(check?[check.actor,check.result,check.ref,check.note===route?'':check.note,check.shared].filter(Boolean).join(' · '):'待查证')+'</small></div>'
  }
  const priority=i=>last?.role===C.roles[i]?2:[o,t].some(x=>x.checks[i]?.result==='发现异常')?1:0
  const list=C.roles.map((_,i)=>i).sort((a,b)=>priority(b)-priority(a)).map(i=>
    '<section class="compareLine"><strong>'+C.roles[i]+'</strong>'+
    (priority(i)?' '+badge(priority(i)===2?'比对岗位':'有异常记录','amber'):'')+
    '<div class="evidencePair">'+record(o,i)+record(t,i)+'</div></section>').join('')
  modal('上次整改与本次凭据',pair('上次结案',e(o.id)+'　'+o.closed.date)+pair('上次原因',e(o.plan.cause+' · '+o.plan.reason))+
    pair('纠正与预防',e(o.plan.fix)+'　'+e(o.plan.prevent))+pair('复验记录',e([o.closed.actor,o.closed.ref,o.closed.note,o.closed.feedback].filter(Boolean).join(' · ')))+
    pair('本次原因',t.plan?e(t.plan.cause+' · '+t.plan.reason):'待确认')+
    hint('优先展示已比对或有异常的岗位。症状、分类或预警都不能单独证明同因。')+list+
    history.map((x,i)=>pair(i?'追加复核 '+i:'结案时判断',e([x.date,x.actor,x.role,x.verdict,x.ref,x.note,x.owner,x.due].filter(Boolean).join(' · ')))).join('')+
    (add?note('追加记录单独保存。当前统计采用最新人工结论，原结案内容不会被改写。'):'')+
    (editable?grid(select('role','主要比对岗位',[['','选择已核对的岗位'],...C.roles],last?.role)+
      select('verdict','逐案判断',[['','请选择'],...C.verdicts.filter(v=>v!=='同因'||t.plan.cause===o.plan.cause)],add?'':c?.verdict)+
      (add?input('ref','新增凭据或查证记录索引','','台账编号或查证位置','text',true):'')+
      area('note','判断依据与上次措施执行情况',add?'':c?.note,'比对两单原始凭据。证据不足时说明欠缺与后续处理。')+
      input('owner','继续追查人',last?.owner)+input('due','下次追查日期',last?.due>s.day?last.due:s.day,'','date')+
      actor(add?'':c?.actor,'品控复核人')+
      confirm('已逐案复核，本次判断只针对这两张工单')):c?pair('人工比对',e([c.date,c.actor,c.role,c.verdict,c.note].join(' · '))):hint(t.closed?'未留逐案判断':'保存本次整改方案后可记录比对结果。')),
    editable?add?'supplement':'compare':'',add?'追加复核':'保存比对',id,true)
  if(editable)trackingFields()
}
function trackingFields(){
  const form=dialog.querySelector('form')
  for(const name of ['owner','due']){
    const control=form.elements[name]
    control.disabled=control.closest('label').hidden=form.elements.verdict.value!=='证据不足'
  }
}
function planDialog(){
  const t=active(),p=t.plan||{}
  const problems=t.checks.filter(c=>c?.result==='发现异常')
  modal('制定整改方案',(!t.plan?button('suggest',I('spark',16)+'根据查证生成整改草稿','link'):t.comparisons?.length||t.follow?note('重新保存将归档原比对、复验和回访，需按新方案重新核对。','warn'):'')+'<div id="suggestion"></div>'+note(problems.length?'查证异常　'+problems.map(c=>e(c.note)).join(' / '):'暂无岗位上报异常，请依据实际证据说明原因。')+grid(
    select('cause','原因分类',[['','请选择'],...C.causes],p.cause)+input('reason','原因说明',p.reason)+
    area('fix','纠正措施',p.fix,'本次如何处置',2)+area('prevent','预防措施',p.prevent,'如何避免再次发生',2)+
    input('owner','整改负责人',p.owner)+input('due','整改期限',p.due||s.day,'','date')+
    '<details class="full extras" '+(p.verifier||p.caller||p.verifyDue||p.callDue?'open':'')+'><summary>分派复验与回访</summary>'+
    hint('未指派时由品控岗、客诉岗跟进，期限默认沿用整改期限。')+
    grid(optional('verifier','复验负责人',p.verifier,'品控岗')+optional('verifyDue','复验期限',p.verifyDue,'','date')+
      optional('caller','回访负责人',p.caller,'客诉岗')+optional('callDue','回访期限',p.callDue,'','date'))+
    '</details><div class="full" id="draftConfirm"></div>'),'plan','保存整改方案','',true)
}
function followDialog(kind){
  const t=active(),type=C.followTypes[kind],record=t.follow?.[kind]
  modal('登记'+type.label,pair('工单',e(t.id)+' · '+e(t.batch))+pair('纠正措施',e(t.plan.fix))+
    (record?pair('上次记录',e([record.date,record.result,record.actor,record.ref,record.note].filter(Boolean).join(' · '))):'')+
    grid(actor(t.plan[type.owner],type.label+'人')+select('result','办理结果',[['','请选择'],type.pass,type.retry])+
      (kind==='verification'?input('ref','复验凭据编号或位置','','','text',true):'')+
      area('note',kind==='verification'?'实际结果与后续处理':'回访情况及客户反馈')+
      input('next','下次处理日期',s.day,'','date',true)+confirm('已核实本次办理记录')),'follow','保存'+type.label,kind)
  retryField()
}
function retryField(){
  const form=dialog.querySelector('form'),control=form.elements.next
  control.disabled=control.closest('label').hidden=form.elements.result.value!==C.followTypes[form.dataset.id].retry
}
function credentialQueue(id,expanded=false){
  const events=(s.credentialEvents||[]).filter(a=>a.vendor===id)
  const checks=(s.credentialChecks||[]).filter(a=>a.vendor===id)
  if(!events.length&&!checks.length)return ''
  const rows=C.credentialRows(s,id),n=rows.filter(x=>x.work).length
  const pending=rows.flatMap(x=>x.checks).length,other=rows.filter(x=>!x.work&&x.state==='需复审').length
  return '<section class="group">'+title('主体资质 · 待审 '+n+' 批',expanded?'':button('credentialList','换证记录'+arrow,'link',id))+
    hint('仅统计共用、换证或单批改证后尚未人工处理的版本。退回后仍要补证。')+
    (other?note('另有 '+other+' 批因其他条件变化需复审，见各批限制与差异。','warn'):'')+
    (pending?note('另有同号线索 '+pending+' 条，点“查本批”核对，不计入共用待审。','warn'):'')+
    rows.map(({b,checks,work,state,registration,text})=>{
      return '<div class="proof deadline"><div><strong>'+C.product(b)+' · '+b.id+'</strong>'+badge(state)+
        '<small>'+e(b.channel+' · '+registration)+'</small>'+
        (work?'<small class="issue">'+e(work)+'</small>':'')+
        checks.map(c=>'<small class="issue">待核同号 · '+e(checkLine(c))+'</small>').join('')+
        (text?'<small>'+e(text)+'</small>':'')+'</div>'+button('batch','查本批'+arrow,'link',b.id)+'</div>'
    }).join('')+'</section>'
}
function shareDialog(){
  const b=batch(),d=b.docs.find(x=>x.type==='主体资质'),choices=C.shareOptions(s,b)
  const available=choices.some(x=>!x.reasons.length)
  modal('跨批复用主体资质',pair('来源批次',e(b.vendor+' · '+C.vendorOf(s,b)+' / '+b.id+' · '+C.product(b)))+
    pair('原件登记',e(d.no+' · '+d.issuer+' · '+d.source))+pair('范围与日期',e(d.scope+' / '+d.issued+' 至 '+d.expires))+
    note('只替换勾选批次的主体资质，原版可回看。来源批次沿用当前版本，其他材料分别核对。证号相同也须确认授权。')+
    title('按各批当前渠道核对')+
    (choices.map(x=>{
      const other=s.batches[x.id],ok=!x.reasons.length
      return '<label class="confirm credChoice"><input type="checkbox" name="target" value="'+x.id+'" '+(ok?'':'disabled')+'><span><strong>'+
        e(C.product(other)+' · '+x.id)+'</strong> '+badge(ok?'可勾选':'不可复用',ok?'green':'gray')+
        '<small>'+e(other.channel+' · '+x.rule.version+' · 要求 '+x.rule.scope+' · 现证 '+(x.oldNo||'未提交'))+'</small>'+
        '<small class="issue">'+e([...x.reasons,...x.tips].join('，'))+'</small></span></label>'
    }).join('')||empty('同供方暂无其他批次'))+
    (available?grid(actor()+input('note','共用依据或原件位置')+confirm('已逐批核实授权，确认替换所选批次的主体资质，后续由品控逐批复审')):''),
    available?'share':'','登记共用',b.id,true)
}
let renewalDraft
function renewalDialog(i,data){
  const event=C.previewRenewal(s,batch(),data)
  renewalDraft={i,data,event}
  const {before,after,high,rows,other,doc}=event
  const highChange=(before>=high)!==(after>=high)
  modal('确认换证范围',pair('登记操作',e(event.vendor+' · '+event.group+' · '+event.action))+
    pair('拟用证明',e(doc.no+' · '+doc.issuer+' · '+doc.source))+pair('范围与日期',e(doc.scope+' / '+doc.issued+' 至 '+doc.expires))+
    note('供方评分 '+before+' → '+after+' 分，高风险起分 '+high+'。'+(after>=high?'所有批次均受高风险限制。':highChange?'退出高风险，其他批次也需核对原决定。':'未触及高风险限制。'),after>=high?'warn':'')+
    title('将替换 '+rows.length+' 批',badge('资质异常 '+rows.filter(r=>r.problems.length).length+' 批','amber'))+
    rows.map(r=>'<div class="proof"><div><strong>'+C.product(s.batches[r.id])+' · '+r.id+'</strong>'+
      badge(r.previous==='待复审'?'待首审':'需复审','amber')+
      '<small>'+e(r.oldNo+' R'+r.oldRevision+' → '+doc.no+' R'+r.revision+' · '+r.channel+' '+r.version+' · 要求 '+r.scope)+'</small>'+
      '<small class="'+(r.problems.length?'issue':'')+'">'+e(r.problems.length?'供应商管理补证 · '+r.problems.join('，'):'主体资质字段匹配 · 品控核实原件')+'</small>'+
      '<small>'+e([...r.tips,...r.blocks].join('，'))+'</small></div></div>').join('')+
    title('不换证 '+other.length+' 批')+(other.length?bullets(other.map(r=>C.product(s.batches[r.id])+' · '+r.id+' · '+(r.oldNo||'缺件')+
      (r.linked?' · '+r.linked:'')+(r.sameNo&&r.linked!==event.group?' · 同号未关联，核对原件':'')+' · '+r.previous+' → '+r.next)):'')+
    button('editRenewal','返回修改','link')+
    grid(confirm('已核实替代关系，立即替换以上 '+rows.length+' 批。未覆盖的批次保留异常，旧件只供回看。'+(event.action==='单批改证'?'本批将退出共用。':''))),
    'renew','确认换证',batch().id,true)
}
function docDialog(i,values){
  const b=batch(),entry=C.inspect(s,b).docs[i],d=values||entry.doc||{},r=s.rules[C.ruleKey(b)]
  const linked=entry.type==='主体资质'&&C.credentialLink(s,b)
  const peers=entry.type==='主体资质'&&!linked?C.sameNumber(s,b):[]
  modal(linked?'主体资质换证':'核对'+e(entry.type),pair('当前批次',e(b.id)+' · '+C.product(b)+' · '+e(C.vendorOf(s,b)))+
    (peers.length?note('同号未关联 · '+peers.map(x=>C.product(x)+' '+x.id).join('、')+'。本次只改本批，变动将提醒同号批次核对。如需共同换证，请先取消并登记跨批复用。','warn'):'')+
    note('要求范围含 '+e(r.scope)+(entry.type==='检测报告'?'，指标含 '+e(r.metric):'')+'。多项用顿号分隔，来源需人工查验。')+grid(
    (linked?select('action','当前共用 '+e(linked.group)+' · 选择影响范围',[['','请选择'],['共同换证','共同换证 · 全组同时替换'],['单批改证','单批改证 · 本批退出共用']],values?.action,true):'')+
    input('no','证明编号',d.no)+input('issuer','出具方',d.issuer)+
    input('issued','签发日',d.issued,'','date')+input('expires','有效期至',d.expires,'','date')+
    input('scope','证明适用范围',d.scope)+
    (entry.type==='检测报告'?input('metric','报告检测指标',d.metric)+
      optional('batch','报告限定批次（如列明）',d.batch,'当前 '+b.id)+optional('vendor','报告限定供方编号（如列明）',d.vendor,'当前 '+b.vendor)+
      '<small class="full">按原件逐项登记，多个编号用顿号分隔。空白表示未登记，需人工核实适用性。</small>':
      entry.type==='批次合格证'?input('batch','证明所列批号',d.batch):'')+
    select('source','本次来源核验',[['','请重新选择'],'待核对','来源存疑','已核对'],values?.source)+actor(values?.actor)+
    (linked?input('note','替代依据或原件位置',values?.note,'','text',true):''))+
    hint('每次保存形成新的登记版本。上一版来源状态为“'+e(entry.doc?.source||'未登记')+'”，换件后请重新核对。'),
    linked?'previewRenewal':'doc',linked?'预览换证影响':'保存证明',i,true)
}
function channelDialog(){
  const b=batch(),target=C.channels.find(c=>c!==b.channel)
  const {rule,changes,inspection:a}=C.previewChannel(s,b,target)
  const issues=[...a.docs.flatMap(d=>d.problems.map(x=>d.type+' · '+x)),...a.labels.filter(l=>l.problem).map(l=>l.name+' · '+l.problem)]
  modal('变更客户渠道',pair('批次',e(b.id)+'　'+C.product(b))+pair('当前渠道',b.channel+' · '+e(s.rules[C.ruleKey(b)].version))+
    pair('拟用渠道',target+' · '+e(rule.version)+' · '+ruleDate(rule))+
    title('渠道标准差异')+(changes.length?bullets(changes):hint('两套登记标准字段相同。'))+
    title('按新渠道预查 · '+a.errors+' 项差异')+(issues.length?bullets(issues):hint('未发现证明与标签字段差异，仍需人工复审。'))+
    note('只切换该批次的当前渠道，保留实标、证明和历史快照。请勿用此操作表示同时供给两种渠道。')+
    '<input type="hidden" name="channel" value="'+e(target)+'">'+grid(actor()+area('note','变更依据','','登记客户要求或订单索引',2)+confirm('已核对订单和目标渠道，确认切换')),'channel','切换至'+target)
}
function reviewDialog(type){
  const isBatch=type==='batch',b=batch(),id=isBatch?lot:vendor
  const r=C.risk(s,isBatch?b.vendor:id)
  const reasons=isBatch?C.blocks(s,b):[]
  const outcomes=isBatch?['退回补正',...(reasons.length?[]:['模拟通过'])]:['持续观察','暂停合作',...(r.level!=='高风险'&&!r.alerts.length?['维持合作']:[])]
  modal(isBatch?'批次人工复审':'供应商人工复评',pair('复核对象',e(isBatch?C.product(b)+'　'+lot:s.vendors[id]))+
    pair('供应商评分',r.score+' 分　'+badge(r.level))+
    (isBatch?pair('批次问题',C.inspect(s,b).errors+' 项异常，'+C.inspect(s,b).tips+' 项临期'):pair('未排除线索',r.alerts.length+' 条'))+
    note(reasons.length?e(reasons.join('，'))+'，仅可退回。':'此结论仅作模拟记录，证据、日期或标准变更后需重新评估。',reasons.length?'warn':'')+
    grid(actor('','复审人')+select('result','人工决定',[['','请选择'],...outcomes])+area('note','依据及后续措施','','填写查验凭据或退回原因')+confirm('我已核查相关证据，确认记录此演示结论')),'review','确认记录',type)
}
function settings(){
  modal('演示设置',note('本地合成数据。规则只检查登记字段，不核验原件真伪，不代替法务、食安认定或实际放行。')+
    grid(input('day','演示日期（仅向前）',s.day,'','date')+input('warn','临期提醒天数（0–365）',s.warn,'','number'))+
    hint(exercise?'本页为隔离演练，刷新后恢复初始双批样例，不改本机存档。':'日期用于到期、整改和复发统计。更改会触发复审状态重算。数据仅保存在此浏览器，双击和本地服务的存储彼此独立。')+
    '<details><summary>供应商风险评分标准</summary>'+hint('每个事件按对应分值累计，总分封顶 100。阈值和单项分值均为 1 至 100 的整数。')+
    grid(Object.entries(C.scoring).map(([k,v])=>input(k,v[0],s.score[k],'','number')).join(''))+'</details>'+
    (exercise?'':button('reset',I('reset',16)+'重置示例','danger')),'settings','保存设置')
}
function openDock(incoming){
  const live=()=>{
    if(exercise)return
    if(!persistent||localStorage.getItem(KEY)!==previous)throw Error('存档不可写或已被另一页修改。先下载本页留痕，刷新核对后重试')
  }
  window.DockUI.open(s,modal,incoming,{
    live,exercise,save:()=>{
      save()
      const entry=document.querySelector('[data-act=dock]')
      if(entry)entry.innerHTML=dockLabel()
      return persistent
    },
    plan:()=>window.Transit.open(s,page===1?batch():s.batches[active().batch],modal,fromTransit)
  })
}
function fromTransit(state,source,plan,demo,back){
  openDock({state,source,plan,demo,back})
}
const actions={
  page:id=>jump(+id),section:id=>showTab(+id,true),
  quote:()=>{
    const t=active()
    modal('投诉原文',pair('工单',e(t.id+' · '+t.customer))+pair('受理',e(t.actor+' · '+t.date+' '+t.time))+
      pair('本单批次',e(t.batch))+pair('问题类别',e(t.category))+'<p class="rawText">'+e(t.raw)+'</p>')
  },
  source:id=>selectSource(+id),
  openProof:()=>{lot=active().batch;actions.versions(currentProof(batch()).index)},
  quickShare:()=>{lot=active().batch;shareDialog()},
  quickDoc:()=>{lot=active().batch;docDialog(currentProof(batch()).index)},
  list:()=>{mobileDetail=false;render();window.scrollTo(0,0)},
  choose:id=>{selected=id;mobileDetail=true;section=0;sourceType=subjectType;render();window.scrollTo(0,0)},
  ticket:id=>jump(0,id),handle:id=>jump(0,id,1),follow:followDialog,batch:id=>jump(1,id),vendor:id=>jump(2,id),
  dismiss:()=>dialog.close(),settings,
  sort:()=>modal('筛选工单',select('filter','处理状态',['全部','处理中','查证中','待整改','待验证','已结案'],filter),'filter','应用筛选'),
  filter:id=>{filter=id;render()},
  new:newComplaint,addLot,example:()=>{dialog.querySelector('textarea').value=example},
  verify:id=>verifyDialog(+id),copyRoute:id=>{dialog.querySelector('textarea').value=s.batches[active().batch].route[id]},
  prior:priorDialog,
  track:id=>{const [ticket,prior]=id.split('|');jump(0,ticket,2);priorDialog(prior)},
  atClose:()=>modal('结案时的批次与标准',window.Reports.atClose(active()),'','','',true),
  returnChecks:()=>modal('退回补查',note('原方案和比对将留在变更记录。更正岗位凭据后需重新保存方案。','warn')+grid(actor()+area('note','复验未通过或退回原因')),'returnChecks','退回补查'),
  suggest:()=>{
    const template=C.suggest(s,active())
    const form=dialog.querySelector('form')
    for(const k of ['cause','reason','fix','prevent'])if(!form.elements[k].value.trim())form.elements[k].value=template[k]
    $('suggestion').innerHTML=note(e(template.basis)+'草稿仅提供措施建议。请核实并填写实际原因。')
    $('draftConfirm').innerHTML='<input type="hidden" name="draft" value="'+e(template.basis)+'">'+confirm('我已核实原因及措施，确认采用修改后的方案')
    dialog.querySelector('[data-act="suggest"]').remove()
  },
  plan:planDialog,close:()=>{
    const t=active(),holds=C.blocks(s,s.batches[t.batch]),updates=C.verificationChanges(s,t)
    modal('复验结案',pair('纠正措施',e(t.plan.fix))+pair('预防措施',e(t.plan.prevent))+
      (updates.length?title('复验后有变化')+bullets(updates):'')+
      (holds.length?note(e(holds.join('，'))+'。结案不解除限制，须单独移交。','warn'):'')+
      C.tasks(s,t).filter(x=>x.done).map(x=>pair(C.followTypes[x.kind].label+'已登记',e([x.record.date,x.record.actor,x.record.ref,x.record.note].filter(Boolean).join(' · ')))).join('')+
      grid((t.follow?.verification?'':actor(t.plan.verifier,'复验人')+input('ref','复验凭据编号或位置')+area('note','复验结果','','记录整改执行和复核结果',2))+
        (t.follow?.contact?'':input('caller','回访人',t.plan.caller)+area('feedback','客户反馈','','记录回访情况',2))+
        (holds.length||updates.length?area('disposition',[updates.length?'变更对复验的影响及依据':'',holds.length?'准入疑点移交':''].filter(Boolean).join('、'),'','记录核对结果，有疑点时写明接收人和处理安排',2):'')+
        confirm('整改已复验通过，确认结案并锁定工单')),'close','确认结案','',true)
  },
  newBatch:()=>modal('登记原料批次',grid(input('id','批次编号','','YR-261215-04')+select('sku','商品',Object.entries(C.crops).map(([id,v])=>[id,v[0]]))+
    select('vendor','供应商',Object.entries(s.vendors))+select('channel','客户渠道',C.channels)+actor())+hint('登记后请补录证明、实际标签及来源核对信息。'),'newBatch','确认登记'),
  doc:id=>docDialog(+id),
  dock:()=>openDock(),
  transit:id=>window.Transit.open(s,s.batches[id],modal,fromTransit),
  share:shareDialog,
  resolveCheck:id=>{
    const c=s.credentialChecks.find(x=>x.id===id)
    modal('核实无需跟换',pair('持证批次',e(c.target+' · '+C.product(s.batches[c.target])))+
      pair('同号线索',e(checkLine(c)))+note('仅排除本次同号提示。如需跟换，请取消后回到变更批次登记跨批复用，或在本批核对新的证明。')+
      grid(actor()+input('ref','原件或授权清单索引')+area('note','本批无需跟换的依据')+
        confirm('已核对原件和适用批次，确认无需跟随这次变更')),'resolveCheck','记录核实',id)
  },
  credentialList:id=>modal('换证与复审 · '+e(s.vendors[id]),credentialQueue(id,true)+window.Reports.credentialHistory(s,id),'','','',true),
  editRenewal:()=>docDialog(renewalDraft.i,renewalDraft.data),
  deadlines:id=>{
    const b=s.batches[id]
    modal('同供方到期证明',pair('供应商',e(C.vendorOf(s,b))+' · '+b.vendor)+pair('查询起点',e(id)+' · '+C.product(b))+
      deadlineRows(b.vendor,id)+hint('本批与其他批次各自核对。临期提醒不等于过期，也不能用来判定投诉原因。'),'','','',true)
  },
  dueDoc:key=>{
    const [id,index]=key.split('|')
    jump(1,id)
    docDialog(+index)
  },
  channel:channelDialog,
  versions:id=>{
    const b=batch(),d=C.inspect(s,b).docs[id],r=s.rules[C.ruleKey(b)]
    modal(e(d.type)+' · 适用依据',pair('当前口径',C.product(b)+' / '+b.channel+' / '+e(r.version)+' · '+ruleDate(r))+
      pair('核查岗位',d.owner)+note(e(d.basis))+
      (d.problems.length||d.tips.length?bullets([...d.problems,...d.tips]):hint('当前登记字段匹配。请人工核实原件真伪和授权范围。'))+
      window.Reports.versions(s,b,d.type),'','','',true)
  },
  label:()=>modal('编辑实际标签',grid(Object.entries(C.labelFields).map(([k,v])=>input(k,v,batch().label[k],'无内容可填“无”')).join('')+actor()),'label','保存实标','',true),
  rule:()=>{
    const b=batch(),r=s.rules[C.ruleKey(b)]
    modal('编辑演示标准',note(C.product(b)+' / '+b.channel+'。更改应用于该商品和渠道的所有批次。证明、指标、避用词用顿号分隔。')+
     grid(Object.entries(C.ruleFields).map(([k,v])=>k==='effective'?input(k,v,s.day,'','date'):k==='version'?input(k,'新版本号','','当前 '+r.version):input(k,v,r[k])).join('')+actor())+
     hint('生效日为今天时立即比对，未来版本在推进演示日时生效。这里没有内置法规条文。'),'rule','保存标准','',true)
  },
  cancelRule:id=>modal('撤回待生效标准',note('撤回 '+e(id)+'，保留现行版本与撤回记录。')+grid(actor()+area('note','撤回原因')),'cancelRule','确认撤回',id),
  reviewBatch:()=>reviewDialog('batch'),reviewVendor:()=>reviewDialog('vendor'),
  snapshot:id=>modal('复审时的证据快照',window.Reports.snapshot(s.reviews[id]),'','','',true),
  alert:()=>modal('录入风险线索',note('录入模拟通报或舆情，按供应商全称或编号精确匹配，不联网抓取。')+
    grid(input('query','供应商全称或编号',s.vendors[vendor])+select('type','线索来源',['抽检通报','舆情线索','外审反馈'])+
    area('note','出处与摘要','','填写通报编号或来源，以及需核查的内容')),'alert','匹配并登记'),
  resolve:id=>modal('核对风险线索',note(e(s.alerts.find(a=>a.id===id).note))+grid(actor('','核对人')+
    select('result','核对结果',[['','请选择'],'排除','确认关联'])+area('note','结论依据'))+hint('排除后移除该线索的分值。确认关联会继续计分和拦截批次。'),'resolve','确认核对',id),
  release:id=>{
    const a=s.alerts.find(x=>x.id===id)
    modal('复核并解除预警',note(e(a.note))+pair('原核对依据',e(a.review.note))+
      grid(actor('','复核人')+area('note','整改与复核凭据','','说明通报处置、补证或复检记录')+
        confirm('我已核实整改凭据，确认解除本条演示预警'))+hint('原核对记录将保留。解除后重新计分，批次仍须独立复审。'),'release','确认解除',id)
  },
  reset:()=>modal('重置示例',note('将清除此浏览器中本应用的全部修改，恢复 7 单合成示例。此操作不可撤销。','warn')+
    confirm('确认清空我的演示记录'),'reset','恢复示例'),
  exportTicket:id=>window.Reports.download(s,'ticket',id),
  exportBatch:id=>window.Reports.download(s,'batch',id),
  exportAll:()=>window.Reports.download(s,'all')
}
document.addEventListener('click',ev=>{
  const btn=ev.target.closest('button[data-act]')
  if(btn?.matches('.target[data-act=ticket]')){chooseRelated(btn.dataset.id);return}
  if(btn)actions[btn.dataset.act]?.(btn.dataset.id)
})
document.addEventListener('input',ev=>{
  if(ev.target.name==='ref'&&ev.target.form?.dataset.form==='verify')checkFields()
  if(ev.target.id==='query'){
    query=ev.target.value
    const matches=matchingTickets()
    if(matches.length&&!matches.includes(active())){selected=matches[0].id;section=0}
    $('ticketList').innerHTML=ticketList()
    document.querySelector('.detail').innerHTML=matches.length?back()+ticketDetail(active()):empty('请调整搜索或筛选条件')
    observeMap()
  }
  if(ev.target.id==='batchQuery'){
    batchQuery=ev.target.value
    const matches=matchingBatches()
    if(matches.length&&!matches.includes(batch()))lot=matches[0].id
    $('batchList').innerHTML=batchList()
    document.querySelector('.dossier').innerHTML=matches.length?lotDetail(batch()):empty('请调整批次搜索条件')
  }
})
dialog.addEventListener('change',ev=>{
  if(ev.target.name==='verdict')trackingFields()
  if(ev.target.name==='result'&&ev.target.form?.dataset.form==='verify')checkFields()
  if(ev.target.name==='result'&&ev.target.form?.dataset.form==='follow')retryField()
  if(['batch','extra'].includes(ev.target.name)&&ev.target.form?.dataset.form==='create')countLots()
})
dialog.addEventListener('submit',ev=>{
  ev.preventDefault()
  $('error').textContent=''
  const form=ev.target.dataset.form,id=ev.target.dataset.id
  const data=Object.fromEntries([...new FormData(ev.target)].map(([k,v])=>[k,v.trim()]))
  let msg='已保存',openPage=null
  try{
    switch(form){
      case 'filter':filter=data.filter;dialog.close();render();return
      case 'identify':lastDraft=data.raw;draft=C.identify(s,data.raw);confirmComplaint();return
      case 'addLot':
      case 'create':{
        const time=new Date().toTimeString().slice(0,5)
        const t=form==='addLot'?C.addToComplaint(s,active(),data,time):C.receive(s,data,new FormData(ev.target).getAll('extra'),time)
        lastDraft='';openPage=[0,t.id];msg='已受理 '+t.id+' · 同一投诉共 '+C.complaint(s,t).tickets.length+' 批';break
      }
      case 'verify':{
        const t=active(),c=t.checks[id]
        C.verify(s,t,+id,data)
        if(c)C.log(s,data.actor,'更正'+C.roles[id]+'查证',t.id,c,t.checks[id])
        if(!C.gaps(t).length){section=1;msg='查证已齐，可记录整改方案'}
        else msg='已记录'+C.roles[id]+'查证'
        break
      }
      case 'plan':{
        C.plan(s,active(),data)
        msg='方案已保存，等待复验';break
      }
      case 'returnChecks':C.returnToChecks(s,active(),data);section=0;msg='已退回，原方案保留在变更记录中';break
      case 'compare':C.compare(s,active(),id,data);msg='已保存这两单的人工比对';break
      case 'supplement':C.supplement(s,active(),id,data);msg='已追加复核，原结案内容保留';break
      case 'follow':C.followUp(s,active(),id,data);msg='已记录'+C.followTypes[id].label+'结果';break
      case 'close':C.close(s,active(),data);msg='已结案，复发统计已更新';break
      case 'newBatch':openPage=[1,C.addBatch(s,data).id];msg='已登记，请补录证明和实标';break
      case 'doc':C.updateDoc(s,batch(),C.inspect(s,batch()).docs[id].type,data);batchQuery='';break
      case 'resolveCheck':C.resolveCredentialCheck(s,id,data);msg='已记录同号核实依据';break
      case 'share':
        C.shareCredential(s,s.batches[id],new FormData(ev.target).getAll('target'),data)
        msg='已登记共用，请逐批复审';break
      case 'previewRenewal':renewalDialog(+id,data);return
      case 'renew':
        C.renewCredential(s,s.batches[id],{...renewalDraft.data,confirm:data.confirm},renewalDraft.event)
        batchQuery='';renewalDraft=null;msg='已换证，请逐批复审';break
      case 'label':C.updateLabel(s,batch(),data);break
      case 'rule':C.updateRule(s,batch(),data);msg=data.effective>s.day?'已登记，生效前沿用当前版本':'演示标准已更新，已重新比对';break
      case 'cancelRule':C.cancelRule(s,batch(),id,data);msg='已撤回待生效标准';break
      case 'channel':C.changeChannel(s,batch(),data);batchQuery='';msg='已切换渠道，原证明和实标未改动';break
      case 'review':C.review(s,id,id==='batch'?lot:vendor,data);msg='已保存复审决定与证据快照';break
      case 'alert':openPage=[2,C.addAlert(s,data)];msg='匹配成功，风险已重算';break
      case 'resolve':C.resolveAlert(s,s.alerts.find(a=>a.id===id),data);break
      case 'release':C.releaseAlert(s,s.alerts.find(a=>a.id===id),data);msg='已记录解除依据，风险已重算';break
      case 'settings':C.settings(s,data);msg='演示参数与风险分值已重算';break
      case 'reset':
        if(exercise)return
        try{localStorage.removeItem(KEY);persistent=true;previous=null}catch{persistent=false}
        s=C.seed();lastDraft='';draft=null;selected=s.tickets[0].id;lot=active().batch;vendor=batch().vendor
        openPage=[0];msg='已恢复示例';break
      default:return
    }
    if(page===0&&['verify','plan','returnChecks','close','doc','share','renew'].includes(form)&&!matchingTickets().includes(active())){
      filter='全部'
      if(!matchingTickets().includes(active()))query=''
    }
    save();dialog.close()
    if(openPage)jump(...openPage)
    else if(form==='verify'&&persistent&&page===0&&document.querySelector('.chain'))afterVerification(+id)
    else{
      render()
      if(page===0&&['doc','share','renew'].includes(form)){
        drawWires(true)
        document.querySelector('.source[aria-pressed=true]')?.focus({preventScroll:true})
      }
    }
    notice(persistent?msg:'本次编辑仅保留在当前页面，请及时导出')
  }catch(err){$('error').textContent=err.message;$('error').scrollIntoView({block:'nearest'})}
})
render()

  window.ylHandoff("02 · 批次追溯与准入复审", (add) => {
    for(const d of s.docks||[]){
      const h=window.Dock.summary(s,d)
      if(h.pending)add('第6行 · 到货交接',d.vendor+' · '+d.id+' · 待办 '+h.pending+' 筐',
        window.Dock.handoff(s,d).join('。'),'打开到货交接，按运单行核对指令和实点。转待验不代表放行。',1)
    }
    for (const t of s.tickets.filter(t=>!t.closed)) {
      const missing=C.gaps(t)
      const {prior,same,latest,compared}=C.recurrence(s,t)
      const held=C.blocks(s,s.batches[t.batch]).length
      const family=C.complaint(s,t)
      const tasks=C.tasks(s,t).filter(x=>!x.done)
      const updates=C.verificationChanges(s,t)
      add('第3行 · 客诉',`${t.id} · ${t.batch} · ${C.stage(t)}`,
        `近30日同类历史结案 ${prior.length} 单，人工确认同因 ${same.length} 单，${held?'该批还有准入疑点':'同步检查供应商证明'}`+
          (latest?'。上次整改 '+latest.id+' · '+latest.batch+' · '+(compared.get(latest.id)?.verdict||'待比对')+' · '+latest.plan.prevent:'')+
          (family.tickets.length>1?'。同诉 '+family.id+' · '+family.tickets.map(o=>o.batch).join('、'):'')+
          (family.unmatched.length?'。原文未关联 '+family.unmatched.join('、')+'，请核对':''),
        missing.length?'待补岗位依据 · '+missing.map(g=>g.role+(g.role===g.owner?'':'（'+g.owner+'）')+' · '+g.need).join('、'):
          t.plan?'整改 '+t.plan.owner+' · '+t.plan.due+'。'+([...tasks.map(x=>x.text),...updates.map(x=>'复验后变化，品控复核 '+x)].join('，')||'复验和回访已记录，请核对后人工结案。'):'汇总五岗记录，登记原因、责任人和整改日期。',
        held||updates.length||same.length||tasks.some(x=>x.overdue)?1:2)
    }
    for (const {t,o,c,owner,due,overdue} of C.openComparisons(s)) {
      add('第3行 · 同因追查',t.id+' 与 '+o.id,t.batch+' / '+o.batch+' · '+c.role+' · 证据不足 · '+c.note,
        owner+' · '+due+(overdue?' 已逾期':'')+' · 到复盘与迎审补充依据，不改原结案。',overdue?1:2)
    }
    for (const b of Object.values(s.batches)) {
      const a=C.inspect(s,b)
      const reasons=[...C.blocks(s,b),...a.docs.filter(d=>d.problems.length||d.tips.length).map(d=>d.owner+'核对 '+d.type+' '+(d.doc?.no||'')+' '+[...d.problems,...d.tips].join('、')),
        ...[C.credentialWork(s,b)].filter(Boolean),
        ...C.pendingChecks(s,b).map(c=>'供应商管理待核同号 · '+checkLine(c)+'，请核实是否共用，不据此判定失效'),
        ...a.labels.filter(l=>l.problem).map(l=>'品控核对 '+l.name+' '+l.problem),
        ...C.risk(s,b.vendor).alerts.map(a=>a.id+' 供方线索待复核，不据此判责'),
        ...C.reviewChanges(s,'batch',b.id).map(d=>'需复审 · '+d)]
      if (!reasons.length) continue
      const refs=s.tickets.filter(t=>t.batch===b.id&&!t.closed).map(t=>t.id)
      add('第6行 · 准入',`${b.id} · ${b.vendor} · ${b.channel}`,reasons.join('，'),
        (refs.length?'关联未结客诉 '+refs.join('、')+'。':'')+'按渠道核原件和标签，交品控复评。',a.errors||refs.length?1:2)
    }
  })
})()
