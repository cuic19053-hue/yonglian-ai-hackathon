(function(){
'use strict'
const C=window.YL,{icon:I,logo,food,scene}=window.Art
const $=id=>document.getElementById(id)
const e=window.Reports.escape
const KEY='yl-quality:workspace:v1'
let persistent=true,previous,s
try{
  previous=localStorage.getItem(KEY)
  s=previous?JSON.parse(previous):C.seed()
  if(!s.score)s.score=C.seed().score
  if(s.schema!==1||!s.tickets?.length||!s.batches||!s.vendors||!C.validDate(s.day)) throw Error()
}catch{
  s=C.seed()
  persistent=false
}
let page=0,selected=s.tickets[0].id,lot=s.tickets[0].batch,vendor=s.batches[lot].vendor,
    section=0,filter='全部',query='',batchQuery='',mobileDetail=false,lastDraft='',draft=null,toastTimer
const dialog=$('dialog')
const tabs=['客诉追溯','原料准入','供应商风险','复盘与迎审']
const byId=id=>s.tickets.find(t=>t.id===id)
const active=()=>byId(selected)
const batch=()=>s.batches[lot]
const fmt=date=>date.slice(5).replace('-','/')
const statusColor=v=>['查证中','待验证','待查证','中风险','待复审','需复审','待处理','持续观察'].includes(v)?'amber':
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
function notice(msg){
  $('toast').textContent=msg
  $('toast').classList.add('show')
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000)
}
function save(){
  try{
    if(!persistent) return
    if(localStorage.getItem(KEY)!==previous){persistent=false;notice('检测到其他页面修改，当前编辑仅存于本页');return}
    const next=JSON.stringify(s)
    localStorage.setItem(KEY,next)
    previous=next
  }catch{persistent=false}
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
    '</nav><div class="tools"><span class="demo"><b></b>合成演示</span>'+button('settings',I('settings',20),'round','','aria-label="演示设置" title="演示设置与重置"')+'</div></div></header>'+
    '<main class="wrap '+(mobileDetail?'focused':'')+'">'+(!persistent?note('存储不可用或版本冲突。当前操作仅保留在本页，请及时导出。','warn'):'')+
    '<div class="pageHead between"><div><h1>'+pageTitle+'</h1><span class="subtitle">'+subtitles[page]+'</span></div>'+headerActions+'</div>'+
    [workbench,admission,suppliers,reports][page]()+
    '<footer class="siteFoot"><span>'+I('calendar',15)+'演示日 '+e(s.day)+'</span>合成数据，仅作流程演示。规则可编辑，不构成法务或食安认定。'+button('settings','设置与重置','link')+'</footer></main>'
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
    search(query,'query','搜索工单、客户或批次')+
    '<div class="segments">'+['全部','处理中','已结案'].map(k=>button('filter',k,k===filter?'chosen':'',k)).join('')+'</div>'+
    (!['全部','处理中','已结案'].includes(filter)?button('filter',e(filter)+' '+I('x',14),'badge amber','全部'):'')+
    '</div><div class="list" id="ticketList">'+ticketList()+'</div></aside><article class="panel detail">'+(matches.length?back()+ticketDetail(active()):empty('请调整搜索或筛选条件'))+'</article></div>'
}
function matchingTickets(){
  return s.tickets.filter(t=>{
    const b=s.batches[t.batch]
    return [t.title,t.id,t.batch,t.customer,C.product(b),t.category].join(' ').toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter==='全部'||(filter==='处理中'?!t.closed:filter===C.stage(t)))
  })
}
function ticketList(){
  return matchingTickets().map(t=>{
    const b=s.batches[t.batch]
    return button('choose',food(b.sku)+'<div class="rowInfo"><div class="between"><strong>'+e(t.title)+'</strong>'+badge(C.stage(t))+'</div>'+
      '<div class="between minor"><span>'+e(t.customer)+'</span><time>'+(t.date===s.day?'今天 '+t.time:fmt(t.date)+' '+t.time)+'</time></div></div>',
      'rowButton '+(t.id===selected?'selected':''),t.id)
  }).join('')||empty('没有匹配的工单，请调整筛选')
}
function ticketDetail(t){
  const b=s.batches[t.batch],n=t.checks.filter(Boolean).length,rec=C.recurrence(s,t)
  const next=t.checks.findIndex(c=>!c)
  const proceed=section===0&&next>=0?button('verify','查证'+C.roles[next]+arrow,'nextRole',next):''
  return '<div class="detailHead"><div class="between"><div class="caseId">'+I('ticket',16)+e(t.id)+'</div>'+
    button('exportTicket',I('download',16)+'导出工单','smallText',t.id)+'</div><div class="heading"><h2>'+e(t.title)+'</h2>'+badge(C.stage(t))+'</div>'+
    '<div class="meta"><span>'+I('vendor',16)+e(t.customer)+'</span><span>'+I('clock',16)+t.date+' '+t.time+'</span><span>'+I('user',16)+'受理人 '+e(t.actor)+'</span></div>'+
    '<div class="quote">'+I('chat',18)+'<p>'+e(t.raw)+'</p></div></div>'+
    '<section class="trace"><div class="between"><div class="traceTitle"><h3>批次追溯</h3><span class="code">'+I('qr',16)+e(b.id)+'</span></div>'+
    button('batch','批次档案'+arrow,'link',b.id)+'</div><div class="chain">'+C.roles.map((role,i)=>{
      const check=t.checks[i]
      return button('verify','<div class="illustration">'+scene(i)+'<span class="nodeState '+(check?(check.result==='发现异常'?'red':'green'):'pending')+'">'+I(check?(check.result==='发现异常'?'warn':'check'):'clock',13)+'</span></div><strong>'+role+'</strong><small>'+e(b.nodes[i])+'</small>','node',i,'aria-label="'+role+'查证，'+(check?check.result:'待查证')+'"')
    }).join('')+'</div></section>'+
    '<div class="subtabs">'+['跨岗查证 <em>'+n+'/5</em>','整改与结案','复发分析'+(rec.prior.length?' <em>'+rec.prior.length+'</em>':'')].map((txt,i)=>button('section',txt,i===section?'current':'',i)).join('')+proceed+'</div>'+
    '<div class="subbody">'+[checks,rectify,repeats][section](t,b)+'</div>'
}
function checks(t,b){
  return '<div class="checkGrid tableHead"><span>岗位</span><span>查证记录</span><span>状态</span><span>操作</span></div>'+
   C.roles.map((role,i)=>{
     const c=t.checks[i]
     return '<div class="checkGrid checkLine"><strong>'+role+'</strong><div class="excerpt">'+(c?'<b>'+e(c.actor)+'</b>'+e(c.note):'<span class="muted">'+e(b.route[i])+'</span>')+'</div>'+badge(c?c.result:'待查证')+button('verify',c?'查看':'去查证',c?'smallText':'link',i)+'</div>'
   }).join('')+(t.checks.every(Boolean)?'<div class="end">'+button('section','整改与结案'+arrow,'primary',1)+'</div>':'')
}
function rectify(t){
  if(!t.checks.every(Boolean)) return note('还有 '+t.checks.filter(x=>!x).length+' 个岗位待查证。五岗全部记录后，可填写原因和纠正、预防措施。')+
    button('section','继续查证'+arrow,'link',0)
  const p=t.plan
  if(!p)return note('五岗查证已齐，请结合证据确认原因，记录纠正与预防措施。')+button('plan',I('edit')+'填写整改方案','primary')
  return title('整改方案',!t.closed&&p.due<s.day?badge('已逾期'):badge(C.stage(t)))+
    pair('原因分类',e(p.cause))+pair('原因说明',e(p.reason))+pair('纠正措施',e(p.fix))+pair('预防措施',e(p.prevent))+
    pair('负责人 / 期限',e(p.owner)+' / '+e(p.due))+
    (t.closed?pair('复验记录',e(t.closed.actor)+'（'+e(t.closed.date)+'）'+e(t.closed.note)):
    '<div class="end">'+button('plan','修改方案','outline')+button('close',I('check')+'复验结案','primary')+'</div>')
}
function ticketLink(t){
  return button('ticket','<span><strong>'+e(t.title)+'</strong><small>'+e(t.id)+'　'+e(t.plan?.cause||'原因待确认')+'</small></span>'+badge(C.stage(t))+arrow,'jump',t.id)
}
function repeats(t){
  const r=C.recurrence(s,t)
  return title('近 30 天同类客诉 '+r.related.length+' 单')+hint('按供应商、商品和问题类别分组。只比较演示窗口内早于本单受理日结案的记录。')+
    note(r.prior.length?'此前已结案 '+r.prior.length+' 单。'+(t.plan?'其中与本单原因分类相同 '+r.same.length+' 单。':'本单尚未确认原因，暂不能判断是否同因复发。'):'本单暂无可比的历史结案记录。')+
    r.related.map(ticketLink).join('')
}
function matchingBatches(){
  return Object.values(s.batches).filter(b=>[b.id,C.vendorOf(s,b),C.product(b),b.channel].join(' ').toLowerCase().includes(batchQuery.trim().toLowerCase()))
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
  return '<div class="desk"><aside class="panel"><div class="asideTop">'+title('批次清单')+search(batchQuery,'batchQuery','搜索批次、商品或供应商')+'</div><div id="batchList" class="list">'+batchList()+'</div></aside>'+
    '<article class="panel dossier">'+(matches.length?lotDetail(batch()):empty('请调整批次搜索条件'))+'</article></div>'
}
function lotDetail(b,rule=s.rules[C.ruleKey(b)],v=C.vendorOf(s,b),a=C.inspect(s,b),blocked=C.blocks(s,b)){
  return back()+'<div class="between wrapline"><div class="heading"><h2>'+C.product(b)+'</h2>'+badge(C.status(s,'batch',b.id))+'</div>'+
    '<div class="actions">'+button('exportBatch',I('download',16)+'导出','outline',lot)+button('reviewBatch','人工复审','primary')+'</div></div>'+
    '<div class="meta"><span>'+I('qr',16)+b.id+'</span><span>入库登记 '+b.date+'</span>'+button('vendor',I('vendor',16)+e(v)+arrow,'link',b.vendor)+'</div>'+
    '<div class="standard between wrapline"><div><strong>'+b.channel+' · '+e(rule.version)+'</strong><small>演示标准，仅做字段比对与复审提示</small></div>'+button('rule',I('settings',16)+'编辑标准','link')+'</div>'+
    (blocked.length?note(e(blocked.join('，'))+'。当前仅可退回补正。','warn'):note('未命中拦截项。请人工核实原件和渠道要求后再作演示决定。'))+
    title('证明核验',badge(a.docs.length+' 类','gray'))+
    a.docs.map((d,i)=>'<div class="proof"><div><strong>'+e(d.type)+'</strong> '+badge(d.problems.length?'异常':d.tips.length?'临期':'匹配',d.problems.length?'red':d.tips.length?'amber':'green')+
      (d.doc?'<small>'+e(d.doc.no)+'　'+e(d.doc.issuer)+'　有效至 '+e(d.doc.expires)+'</small><small>范围 '+e(d.doc.scope)+(d.doc.metric?'　指标 '+e(d.doc.metric):'')+(d.doc.batch?'　批号 '+e(d.doc.batch):'')+'　'+e(d.doc.source)+'</small>':'')+
      (d.problems.length||d.tips.length?'<small class="issue">'+e([...d.problems,...d.tips].join('，'))+'</small>':'')+'</div>'+button('doc',(d.doc?'核对':'补录')+arrow,'link',i)+'</div>').join('')+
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
    (C.vendorDecision(s,id)==='暂停合作'?note('当前暂停合作，重新复评前将继续拦截该供应商的批次。','warn'):'')+
    '<div class="score"><div><strong>'+r.score+'</strong> / 100</div><div class="meter"><b style="width:'+r.score+'%"></b></div></div>'+
    '<div class="parts">'+r.parts.map(([txt,count,w])=>'<div><span>'+txt+'</span><strong>'+count+' × '+w+' 分</strong></div>').join('')+'</div>'+
    hint('按全部登记批次累计证明和标签问题，按近 30 天计客诉。'+s.score.medium+' 分起为中风险，'+s.score.high+' 分起为高风险，最高 100 分。评分仅用于安排复评。')+
    '<section class="group">'+title('外部风险线索',button('alert','录入线索'+I('plus',16),'link'))+
    (alerts.map(a=>'<div class="proof"><div><strong>'+e(a.type)+'</strong> '+badge(a.release?'已解除':a.review?.result||'待处理')+'<small>'+e(a.id)+'　'+a.date+'　命中 '+e(a.query)+'</small><p>'+e(a.note)+'</p>'+
      (a.review?'<small>'+e(a.review.result)+'　'+e(a.review.actor)+'　'+a.review.date+'　'+e(a.review.note)+'</small>':'')+
      (a.release?'<small>复核解除　'+e(a.release.actor)+'　'+a.release.date+'　'+e(a.release.note)+'</small>':'')+'</div>'+
      (!a.review?button('resolve','核对'+arrow,'link',a.id):a.review.result==='确认关联'&&!a.release?button('release','复核解除'+arrow,'link',a.id):'')+'</div>').join('')||empty('暂无已登记的外部线索'))+'</section>'+
    '<section class="group">'+title('批次与证明')+C.batchesOf(s,id).map(b=>{
      const a=C.inspect(s,b)
      return button('batch','<span>'+C.product(b)+'　'+b.id+'</span><small>'+a.errors+' 项异常，'+a.tips+' 项临期</small>'+arrow,'jump',b.id)
    }).join('')+'</section>'+reviewHistory('vendor',id)+
    '<section class="group">'+title('近 30 天客诉')+(r.complaints.map(ticketLink).join('')||empty('没有相关工单'))+'</section></article></div>'
}
function reports(){
  const recent=s.tickets.filter(t=>C.days(s.day,t.date)<30)
  const repeated=recent.filter(t=>C.recurrence(s,t).prior.length)
  const same=repeated.filter(t=>C.recurrence(s,t).same.length)
  return '<div class="reportGrid"><article class="panel dossier">'+title('复发追踪')+
    '<div class="totals">'+[['受理工单',recent],['已结案',recent.filter(t=>t.closed)],['同类再发',repeated],['同因再发',same]].map(([name,ts])=>'<div><span>'+name+'</span><strong>'+ts.length+'</strong></div>').join('')+'</div>'+
    hint('同一供应商、商品和类别在前单结案次日及之后再次受理，算一单同类再发。两单整改原因分类相同，才计入同因再发。仅比较窗口内的工单。')+
    '<section class="group">'+title('同类再发明细')+(repeated.map(t=>'<div class="rec">'+ticketLink(t)+'<small>'+e(C.vendorOf(s,s.batches[t.batch]))+'　'+t.category+'　'+(C.recurrence(s,t).same.length?'同因再发':t.plan?'原因分类不同':'待核原因')+'</small></div>').join('')||empty('近 30 天没有同类再发'))+'</section>'+
    '<section class="group">'+title('整改待跟进')+(s.tickets.filter(t=>!t.closed&&t.checks.every(Boolean)).map(t=>ticketLink(t)+(t.plan?hint('期限 '+t.plan.due+'　'+e(t.plan.owner)+(t.plan.due<s.day?'　已逾期':'')):'')).join('')||empty('暂无待整改或待复验工单'))+'</section></article>'+
    '<aside class="panel dossier">'+title('迎审材料清单')+hint('导出全部演示记录为独立 HTML 文件，可离线查看或用浏览器打印为 PDF。')+
    [['供应商与风险线索',Object.keys(s.vendors).length+' 家'],['批次、证明及实标',Object.keys(s.batches).length+' 批'],['客诉与整改',s.tickets.length+' 单'],['人工复审及证据快照',s.reviews.length+' 条'],['资料与标准变更',s.history.length+' 条']].map(([a,b])=>pair(a,b)).join('')+
    '<section class="group">'+title('最近变更')+(s.history.slice(0,5).map(h=>'<div class="proof"><div>'+e(h.action)+'　'+e(h.actor)+'<small>'+h.date+'　'+e(h.ref)+'</small></div></div>').join('')||empty('尚未修改资料或标准'))+'</section></aside></div>'
}
const example='客户：星桥生鲜店，今天到货的番茄少了两筐，批次 YR-261214-03，麻烦核实。'
function newComplaint(){
  modal('受理客诉',area('raw','投诉原文',lastDraft,'粘贴客户反馈，建议包含客户、商品、批次和问题描述。',6)+
    button('example','填入示例','link')+hint('本地规则识别批号、商品别名与症状词。请仅输入合成内容，勿粘贴真实个人信息。'),'identify',I('spark')+'识别投诉')
}
function confirmComplaint(){
  modal('核对受理信息',note('识别依据　'+e(draft.evidence||'没有匹配词')+'。按词典顺序推荐类别，无法理解否定或推断责任。')+
    (draft.warnings.length?note(e(draft.warnings.join('。')),'warn'):'')+grid(
    area('raw','原文（重新识别请返回上一步）',draft.raw,'',2).replace('<textarea','<textarea readonly')+
    input('customer','客户单位',draft.customer)+actor('', '受理人')+
    select('batch','关联批次',[['','请选择已登记的批次'],...Object.values(s.batches).map(b=>[b.id,b.id+'　'+C.product(b)+' / '+C.vendorOf(s,b)])],draft.batch,true)+
    input('title','工单标题',draft.title,'', 'text',false,38)+select('category','问题类别',Object.keys(C.patterns),draft.category)+
    confirm('我已核对原文、客户、问题类别和实际批次')),'create','确认受理','',true,button('new','上一步','link'))
}
function verifyDialog(i){
  const t=active(),b=s.batches[t.batch],c=t.checks[i]
  const info=pair('关联批次',b.id+'　'+C.product(b))+pair('岗位记录',e(b.route[i]))+
    (i<2?button('batch','核对证明和标签'+arrow,'link',b.id):'')
  if(t.plan)return modal(C.roles[i]+'查证',info+pair('查证人',e(c.actor)+'　'+c.date)+pair('结论',badge(c.result))+pair('证据与说明',e(c.note)))
  modal(C.roles[i]+'查证',info+hint('查证人需核对原始记录。填写可追溯的单号、核实结果或异常依据。')+grid(
    actor(c?.actor,'查证人')+select('result','查证结论',[['','请选择结论'],'核实正常','发现异常'],c?.result)+
    area('note','证据与说明',c?.note,'填写单号与实际情况')+
    (c?'':button('copyRoute','引用岗位记录','link',i))),'verify','确认查证',i)
}
function planDialog(){
  const t=active(),p=t.plan||{}
  const problems=t.checks.filter(c=>c?.result==='发现异常')
  modal('制定整改方案',(!t.plan?button('suggest',I('spark',16)+'根据查证生成整改草稿','link'):'')+'<div id="suggestion"></div>'+note(problems.length?'查证异常　'+problems.map(c=>e(c.note)).join(' / '):'暂无岗位上报异常，请依据实际证据说明原因。')+grid(
    select('cause','原因分类',[['','请选择'],...C.causes],p.cause)+input('reason','原因说明',p.reason)+
    area('fix','纠正措施',p.fix,'本次如何处置',2)+area('prevent','预防措施',p.prevent,'如何避免再次发生',2)+
    input('owner','整改负责人',p.owner)+input('due','整改期限',p.due||s.day,'','date')+'<div class="full" id="draftConfirm"></div>'),'plan','保存整改方案','',true)
}
function docDialog(i){
  const b=batch(),entry=C.inspect(s,b).docs[i],d=entry.doc||{},r=s.rules[C.ruleKey(b)]
  modal('核对'+e(entry.type),note('要求范围含 '+e(r.scope)+(entry.type==='检测报告'?'，指标含 '+e(r.metric):'')+'。多项用顿号分隔，来源需人工查验。')+grid(
    input('no','证明编号',d.no)+input('issuer','出具方',d.issuer)+
    input('issued','签发日',d.issued,'','date')+input('expires','有效期至',d.expires,'','date')+
    input('scope','证明适用范围',d.scope)+
    (entry.type==='检测报告'?input('metric','报告检测指标',d.metric):entry.type==='批次合格证'?input('batch','证明所列批号',d.batch):'')+
    select('source','来源核验',['待核对','来源存疑','已核对'],d.source)+actor()),'doc','保存证明',i,true)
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
    hint('日期用于到期、整改和复发统计。更改会触发复审状态重算。数据仅保存在此浏览器，双击和本地服务的存储彼此独立。')+
    '<details><summary>供应商风险评分标准</summary>'+hint('每个事件按对应分值累计，总分封顶 100。阈值和单项分值均为 1 至 100 的整数。')+
    grid(Object.entries(C.scoring).map(([k,v])=>input(k,v[0],s.score[k],'','number')).join(''))+'</details>'+
    button('reset',I('reset',16)+'重置示例','danger'),'settings','保存设置')
}
const actions={
  page:id=>jump(+id),section:id=>{section=+id;render()},
  list:()=>{mobileDetail=false;render();window.scrollTo(0,0)},
  choose:id=>{selected=id;mobileDetail=true;section=0;render();window.scrollTo(0,0)},
  ticket:id=>jump(0,id),batch:id=>jump(1,id),vendor:id=>jump(2,id),
  dismiss:()=>dialog.close(),settings,
  sort:()=>modal('筛选工单',select('filter','处理状态',['全部','处理中','查证中','待整改','待验证','已结案'],filter),'filter','应用筛选'),
  filter:id=>{filter=id;render()},
  new:newComplaint,example:()=>{dialog.querySelector('textarea').value=example},
  verify:id=>verifyDialog(+id),copyRoute:id=>{dialog.querySelector('textarea').value=s.batches[active().batch].route[id]},
  suggest:()=>{
    const template=C.suggest(s,active())
    const form=dialog.querySelector('form')
    for(const k of ['cause','reason','fix','prevent'])if(!form.elements[k].value.trim())form.elements[k].value=template[k]
    $('suggestion').innerHTML=note(e(template.basis)+'仅按岗位规则补齐空白栏。请将记录线索核实为原因，逐项修订建议。')
    $('draftConfirm').innerHTML='<input type="hidden" name="draft" value="'+e(template.basis)+'">'+confirm('我已核实原因及措施，确认采用修改后的方案')
    dialog.querySelector('[data-act="suggest"]').remove()
  },
  plan:planDialog,close:()=>modal('复验结案',pair('纠正措施',e(active().plan.fix))+pair('预防措施',e(active().plan.prevent))+
    grid(actor('','复验人')+area('note','复验与客户反馈','','记录复验凭据、结果和回访反馈')+confirm('整改已复验通过，确认结案并锁定工单')),'close','确认结案'),
  newBatch:()=>modal('登记原料批次',grid(input('id','批次编号','','YR-261215-04')+select('sku','商品',Object.entries(C.crops).map(([id,v])=>[id,v[0]]))+
    select('vendor','供应商',Object.entries(s.vendors))+select('channel','客户渠道',C.channels)+actor())+hint('登记后请补录证明、实际标签及来源核对信息。'),'newBatch','确认登记'),
  doc:id=>docDialog(+id),
  label:()=>modal('编辑实际标签',grid(Object.entries(C.labelFields).map(([k,v])=>input(k,v,batch().label[k],'无内容可填“无”')).join('')+actor()),'label','保存实标','',true),
  rule:()=>{
    const b=batch(),r=s.rules[C.ruleKey(b)]
    modal('编辑演示标准',note(C.product(b)+' / '+b.channel+'。更改应用于该商品和渠道的所有批次。证明、指标、避用词用顿号分隔。')+
     grid(Object.entries({version:'版本',scope:'适用范围',required:'必交证明',metric:'检测指标',...C.fields,banned:'宣传避用词'}).map(([k,v])=>input(k,v,r[k])).join('')+actor())+
     hint('配料、过敏原、添加剂、营养标示均按标准文本逐字段比对。这里没有内置法规条文。'),'rule','应用标准','',true)
  },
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
  if(btn)actions[btn.dataset.act]?.(btn.dataset.id)
})
document.addEventListener('input',ev=>{
  if(ev.target.id==='query'){
    query=ev.target.value
    const matches=matchingTickets()
    if(matches.length&&!matches.includes(active())){selected=matches[0].id;section=0}
    $('ticketList').innerHTML=ticketList()
    document.querySelector('.detail').innerHTML=matches.length?back()+ticketDetail(active()):empty('请调整搜索或筛选条件')
  }
  if(ev.target.id==='batchQuery'){
    batchQuery=ev.target.value
    const matches=matchingBatches()
    if(matches.length&&!matches.includes(batch()))lot=matches[0].id
    $('batchList').innerHTML=batchList()
    document.querySelector('.dossier').innerHTML=matches.length?lotDetail(batch()):empty('请调整批次搜索条件')
  }
})
dialog.addEventListener('submit',ev=>{
  ev.preventDefault()
  const form=ev.target.dataset.form,id=ev.target.dataset.id
  const data=Object.fromEntries([...new FormData(ev.target)].map(([k,v])=>[k,v.trim()]))
  let msg='已保存',openPage=null
  try{
    switch(form){
      case 'filter':filter=data.filter;dialog.close();render();return
      case 'identify':lastDraft=data.raw;draft=C.identify(s,data.raw);confirmComplaint();return
      case 'create':{
        const t=C.createTicket(s,data,new Date().toTimeString().slice(0,5))
        lastDraft='';openPage=[0,t.id];msg='已受理工单 '+t.id;break
      }
      case 'verify':{
        const t=active(),c=t.checks[id]
        C.verify(s,t,+id,data)
        if(c)C.log(s,data.actor,'更正'+C.roles[id]+'查证',t.id,c,t.checks[id])
        if(t.checks.every(Boolean)){section=1;msg='查证已齐，可记录整改方案'}
        else msg='已记录'+C.roles[id]+'查证'
        break
      }
      case 'plan':{
        const t=active(),p=t.plan
        C.plan(s,t,data)
        if(p)C.log(s,data.owner,'更正整改方案',t.id,p,t.plan)
        msg='方案已保存，等待复验';break
      }
      case 'close':C.close(s,active(),data);msg='已结案，复发统计已更新';break
      case 'newBatch':openPage=[1,C.addBatch(s,data).id];msg='已登记，请补录证明和实标';break
      case 'doc':C.updateDoc(s,batch(),C.inspect(s,batch()).docs[id].type,data);break
      case 'label':C.updateLabel(s,batch(),data);break
      case 'rule':C.updateRule(s,batch(),data);msg='演示标准已更新，已重新比对';break
      case 'review':C.review(s,id,id==='batch'?lot:vendor,data);msg='已保存复审决定与证据快照';break
      case 'alert':openPage=[2,C.addAlert(s,data)];msg='匹配成功，风险已重算';break
      case 'resolve':C.resolveAlert(s,s.alerts.find(a=>a.id===id),data);break
      case 'release':C.releaseAlert(s,s.alerts.find(a=>a.id===id),data);msg='已记录解除依据，风险已重算';break
      case 'settings':C.settings(s,data);msg='演示参数与风险分值已重算';break
      case 'reset':
        try{localStorage.removeItem(KEY);persistent=true;previous=null}catch{persistent=false}
        s=C.seed();lastDraft='';draft=null;selected=s.tickets[0].id;lot=active().batch;vendor=batch().vendor
        openPage=[0];msg='已恢复示例';break
      default:return
    }
    if(['verify','plan','close'].includes(form)&&!matchingTickets().includes(active()))filter='全部'
    save();dialog.close()
    if(openPage)jump(...openPage)
    else render()
    notice(persistent?msg:'本次编辑仅保留在当前页面，请及时导出')
  }catch(err){$('error').textContent=err.message;$('error').scrollIntoView({block:'nearest'})}
})
render()
})()
