'use strict';
const P=Park, $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const KEY='yl-park-ops:v1', modal=$('#modal');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const yuan=n=>'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const signed=n=>(n>0?'+':'')+n;
const pages={ticket:'票务汇总',check:'复核交接',pos:'商品收银',box:'批次库存',ledger:'进销存流水'};
const draft=o=>['draft','rejected'].includes(o.state);
const label=(v,kind='')=>`<span class="pill ${kind}">${esc(v)}</span>`;
const btn=(a,text,ico='',cl='',key='',disabled=false)=>`<button type="button" class="${cl}" data-act="${a}" data-key="${esc(key)}" ${disabled?'disabled':''}>${ico?icon(ico):''}${esc(text)}</button>`;
const ibtn=(a,ico,title,k='',disabled=false)=>`<button type="button" class="iconbtn" title="${title}" aria-label="${title}" data-act="${a}" data-key="${esc(k)}" ${disabled?'disabled':''}>${icon(ico)}</button>`;
const opts=(list,value)=>list.map(x=>{const [k,t]=Array.isArray(x)?x:[x,x];return `<option value="${esc(k)}" ${String(k)===String(value)?'selected':''}>${esc(t)}</option>`}).join('');
const select=(id,data,value,name,cls='')=>`<span class="select ${cls}"><select id="${id}" name="${id}" aria-label="${name}">${opts(data,value)}</select>${icon('down',15)}</span>`;
const input=(name,caption,value='',more='')=>`<label>${caption}<input name="${name}" value="${esc(value)}" ${more}></label>`;
const reason=caption=>input('reason',caption,'','required maxlength="100" placeholder="请填写原因，便于后续追溯"');
const qtyAttr='required type="number" step="1" min="1" max="99999"', priceAttr='required type="number" min="0.01" step="0.01"';
const note=(text,cl='')=>`<div class="note ${cl}">${icon('info',17)}<div>${text}</div></div>`;
const empty=(text='暂无符合条件的记录')=>`<div class="empty">${icon('ledger',28)}${text}</div>`;
const table=(heads,rows,cl='')=>`<div class="scroll"><table class="${cl}"><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')}</tbody></table></div>${rows.length?'':empty()}`;
const pairs=data=>`<dl>${data.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')}</dl>`;
const renderTime=v=>esc(v.slice(5,16));
const platform=v=>`<span class="platform"><i class="p${P.platforms.indexOf(v)}">${[ '美','携','<svg width="17" height="17" viewBox="0 0 24 24"><path d="M13 2h4q0 5 5 5v4q-3 0-5-2v7a7 7 0 1 1-8-7v4a3 3 0 1 0 4 3z" fill="white" style="filter:drop-shadow(-1px -1px #21f4ef) drop-shadow(1px 1px #fe2c55)"/></svg>',icon('store',16)][P.platforms.indexOf(v)]}</i>${esc(v)}</span>`;
let db,raw,storage='local',page='ticket',user=P.people[0],day=P.today(),tab='list',q='',channel='',state='',pg=1,selected=new Set(),cart={},timer,confirmFn,imp;
const limit=8;
try {
  raw=localStorage.getItem(KEY);
  if(raw) {db=JSON.parse(raw); if(db.schema!==1 || !['orders','lots','items','exports','moves','sales'].every(k=>Array.isArray(db[k]))) {db=null;throw Error();}}
  else {db=P.seed();raw=JSON.stringify(db);localStorage.setItem(KEY,raw);}
} catch {
  storage=raw&&!db?.orders?'broken':'memory';db=P.seed();
}
day=db.orders.some(o=>o.day===P.today())?P.today():db.orders[0]?.day||db.day;
function notify(text) {
  const el=$('#toast'); el.textContent=text; el.classList.add('on');clearTimeout(timer);
  timer=setTimeout(()=>el.classList.remove('on'),3400);
}
function fail(e) {
  const target=$('#err');
  if (modal.open&&target) { target.textContent=e.message; target.hidden=false; }
  else notify(e.message);
}
function ensureFresh() {
  if(storage==='local' && localStorage.getItem(KEY)!==raw){
    if(!$('#outdated').open)$('#outdated').showModal();
    throw Error('其他窗口已更新，请刷新后重试');
  }
}
function commit(change,allowReset=false) {
  if(storage==='broken'&&!allowReset)throw Error('本地数据格式异常，未覆盖。可重置示例恢复使用。');
  ensureFresh();
  const next=structuredClone(db),result=change(next);
  if(storage!=='memory'){
    const data=JSON.stringify(next);
    try {localStorage.setItem(KEY,data);}catch{throw Error('本机存储不足，操作未保存，请先导出并清理空间');}
    raw=data;storage='local';
  }
  db=next;
  return result;
}
let scopeIds=null,manualSelection=false,workBack=null,workMatch='code';
const workHints={code:'输入完整平台订单号',batch:'输入完整导入批号',contains:'搜索单号、批号、文件或提交人'};
function clearSelection(){selected.clear();manualSelection=false;}
function resetFilters(){q='';state='';channel='';pg=1;scopeIds=null;clearSelection();}
function nav(to,view=to==='check'?'pending':'list') {
  $('#toast').classList.remove('on');
  workBack=null;
  page=to;tab=view;resetFilters();
  if(tab==='work'){state=page==='check'?'pending':'open';workMatch='code';}
  if(tab==='refunds')state=P.today();
  if(tab==='shift')setShiftDay(P.today());
  document.body.classList.remove('openNav');render();window.scrollTo(0,0);
}
function finish(text){modal.close();clearSelection();render();notify(text);}
function dialog(title,content,ok='',fn=null,width='',cancel='取消',danger=false){
  confirmFn=fn;
  modal.className=width;
  modal.innerHTML=`<form id="dlg"><div class="dialogHead"><h2 id="dialogTitle">${esc(title)}</h2>${ibtn('close','close','关闭')}</div>
  <div class="dialogBody">${content}</div><div id="err" role="alert" hidden></div>
  ${ok?`<div class="dialogFoot">${btn('close',cancel)}<button type="submit" class="${danger?'danger':'primary'}">${esc(ok)}</button></div>`:''}</form>`;
  if(!modal.open)modal.showModal();
  else $('#dlg .dialogHead button').focus({preventScroll:true});
  modal.querySelector('.dialogBody').scrollTop=0;
}
modal.addEventListener('close',()=>{if(!modal.open){modal.replaceChildren();confirmFn=null;imp=null;}});
// 用户开始纠错后，移除上一次提交的报错，保留实时分配与找零提示。
modal.addEventListener('input',e=>{if(!e.target.closest('.mapping')&&$('#err'))$('#err').hidden=true;},true);
modal.addEventListener('submit',e=>{
  e.preventDefault();
  if(!modal.open||e.target!==$('#dlg'))return;
  try {if(confirmFn)confirmFn(Object.fromEntries(new FormData(e.target)));} catch(err){fail(err);}
});
function download(name,rows) {
  saveFile(name+'.csv',P.csv(rows),'text/csv');
}
function saveFile(name,text,type='application/json'){
  ensureFresh();
  const href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
  const link=document.createElement('a');link.href=href;link.download='永联景区_'+name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}
const dayPicker=()=>`<div class="dateControl">${ibtn('stepDay','prev','前一天','-1',day<='1900-01-01')}<label>${icon('date',16)}${esc(day)}<input aria-label="售票日期" id="day" type="date" value="${day}" min="1900-01-01" max="${P.today()}"></label>${ibtn('stepDay','next','后一天','1',day>=P.today())}</div>`;
const heading=(actions='',dates=false)=>`<div class="heading"><div><h1>${pages[page]}</h1>${dates?dayPicker():''}</div><div class="actions">${actions}</div></div>`;
const search=placeholder=>`<label class="search">${icon('search',17)}<input id="search" type="search" value="${esc(q)}" aria-label="${placeholder}" placeholder="${placeholder}"></label>`;
const tabs=items=>`<div class="tabs">${items.map(([id,text])=>btn('tab',text,'',tab===id?'active':'',id)).join('')}</div>`;
const has=(...parts)=>parts.join(' ').toLowerCase().includes(q.trim().toLowerCase());
function paged(headers,rows,cls='',format=x=>x) {
  const max=Math.max(1,Math.ceil(rows.length/limit));
  pg=Math.min(max,Math.max(1,pg));
  return table(headers,rows.slice((pg-1)*limit,pg*limit).map(format),cls)+`<div class="pager"><span>共 ${rows.length} 条记录</span><div>${ibtn('page','prev','上一页',-1,pg===1)}<b>${pg}</b> / ${max}${ibtn('page','next','下一页',1,pg===max)}</div></div>`;
}
function render() {
  const isTickets=page==='ticket'||page==='check';
  const due=isTickets?Desk.indexSheets():0;
  document.body.dataset.page=page;
  const pending=db.orders.filter(o=>o.state==='pending').length, alarms=db.lots.filter(l=>l.stock&&P.life(l).days<=7).length;
  const navItem=k=>`<button data-act="nav" data-key="${k}" class="${k===page?'current':''}">${icon(k,20)}${pages[k]}${k==='check'&&pending?`<small>${pending}</small>`:k==='box'&&alarms?`<i class="alertDot" title="${alarms} 个效期预警"></i>`:''}</button>`;
  $('#sidebar').innerHTML=`<div class="brand">${logo}<div><strong>永联景区</strong><span>运营工作台</span></div></div>
    <nav><p>票务管理</p>${navItem('ticket')}${navItem('check')}<p>商品管理</p>${navItem('pos')}${navItem('box')}${navItem('ledger')}</nav>
    <div class="sideBottom">${landscape}${btn('help','使用说明','help')}${btn('reset','重置示例','reset')}</div>`;
  $('#bar').innerHTML=`<div>${ibtn('toggleNav','panel','展开或收起导航')}<div class="roles">
    ${btn('desk','票务','ticket',isTickets?'active':'','ticket')}${btn('desk','收银','pos',!isTickets?'active':'','pos')}</div>
    ${due?btn('outstanding','待换版 '+due,'refund','dueButton'):''}</div>
    <div><span class="saved">${icon('save',16)}${storage==='local'?'已保存至本机':'临时模式'}</span><span class="synthetic">合成数据</span>
    <span class="divider"></span><button data-act="account" class="account" title="切换经办人"><span>${user[0]}</span>${user}${icon('down',14)}</button></div>`;
  const warning=storage==='local'?'':note(storage==='memory'?'当前浏览器无法持久保存，刷新后数据将丢失。':'已存数据格式异常，当前仅展示示例。请重置示例后继续。','warn');
  $('#main').innerHTML=warning+(isTickets?ticketPage():page==='pos'?posPage():page==='box'?inventoryPage():ledgerPage());
  updateList();
  if(page==='pos')refreshCart();
}
function updateList(){
  if(!$('#results'))return;
  $('#results').innerHTML=page==='pos'?products():page==='box'?lotsList():page==='ledger'?movements():orderList();
  if($('#batch'))refreshSelection();
  Desk.syncPreview();
}
function orders() {
  return db.orders.filter(o=>o.day===day && (!scopeIds||scopeIds.has(o.id)) && (!channel||o.platform===channel)&&(!state||o.state===state)
    && has(o.code,o.ticket,o.source.batch,o.source.file) && (page==='ticket'||o.state===tab));
}
function banner(list) {
  const s=P.summary(list);
  return `<section class="banner"><div><span>${scopeIds?'本组':''}净票款（元）</span><strong><small>¥</small>${yuan(s.net).slice(1)}</strong><em>原票款 ${yuan(s.amount)}</em></div>
   <div><span>净售票数</span><strong>${s.sold}<small> 张</small></strong><em>共售 ${s.qty} 张</em></div>
   <div><span>退款金额（元）</span><strong><small>¥</small>${yuan(s.ra).slice(1)}</strong><em>已退 ${s.rq} 张</em></div></section>`;
}
function ticketPage() {
  const list=db.orders.filter(o=>o.day===day);
  const isTicket=page==='ticket',history=tab==='history';
  const bar=isTicket?btn('ticketExport','导出表格','download','', '', !orders().length)+btn('import','导入票务','upload','primary'):
    btn('corrections','更正清单','refund','primary')+btn('verify','核验交接表','upload','outline')+btn('account','切换经办人','reset');
  const work=['work','跨日查单'];
  const tabBar=isTicket?tabs([['list','订单明细'],['group','渠道汇总'],['issues','问题行 '+allIssues().filter(pendingIssue).length],work,['refunds','退款登记']]):tabs([['pending','待复核 '+list.filter(o=>o.state==='pending').length],['approved','已复核'],['rejected','已退回'],['history','交接记录'],work]);
  if(tab==='refunds'){
    const dates=new Set([P.today(),...P.refundJournal(db).registered.map(r=>r.time.slice(0,10))]);
    if(state&&state!=='undated')dates.add(state);
    return heading(btn('exportRefunds','导出退款登记','download','primary'))+
      note('按本机登记日查退票，原售票日净票款已扣减。勿重复冲减，平台到账时间另核。')+
      `<section class="paper"><div class="tabBar">${tabBar}</div>
      <div class="tools"><div>${search('搜索订单号、退款单号或经办人')}${select('channel',[['','全部平台'],...P.platforms],channel,'来源平台')}
      ${select('state',[...[...dates].sort().reverse().map(d=>[d,d===P.today()?d+' 今天':d]),['','全部登记日'],['undated','未归日累计']],state,'退款登记日')}</div></div>
      <div id="results"></div></section>`;
  }
  if(tab==='work')return heading(btn('account','切换经办人','reset'))+
    note('按售票日、平台、导入批号和经办人分组，较早的在前。当前经办人 <b>'+esc(user)+'</b>。已交接订单可在「全部状态」下查找。')+
    `<section class="paper"><div class="tabBar">${tabBar}</div>
    <div class="tools"><div class="workFilters">${select('workMatch',[['code','完整单号'],['batch','完整批号'],['contains','模糊搜索']],workMatch,'查找方式')}${search(workHints[workMatch])}${select('channel',[['','全部平台'],...P.platforms],channel,'来源平台')}
    ${select('state',[['open','全部待办'],['mine','我可复核'],['draft','未提交'],['pending','待复核'],['rejected','已退回'],['approved','待交接'],['done','已交接'],['','全部状态']],state,'跨日范围')}</div></div>
    <div id="results"></div></section>`;
  if(tab==='issues')return heading(btn('exportIssues','导出证据','download')+btn('import','导入票务','upload','primary'))+
    note('跨售票日保留跳过行。数字为待核对条数，重复行已跳过。仅在确认平台累计退款后按差额登记。')+
    `<section class="paper"><div class="tabBar">${tabBar}</div>
    <div class="tools"><div>${search('搜索单号、批号、文件或原因')}${select('channel',[['','全部平台'],...P.platforms],channel,'来源平台')}
    ${select('state',[['','全部问题行'],['pending','待核对'],['conflict','同号异值'],['error','格式异常'],['duplicate','重复'],['resolved','已核对']],state,'问题类型')}</div></div>
    <div id="results"></div></section>`;
  const hint=isTicket?'':note(history?'按原交接范围核验。失效表暂停下载，全部重新交接后可整表换版，保留未变行。':tab==='pending'?`当前复核人 <b>${user}</b>。提交人与复核人须不同，可从右上角切换经办人。侧栏显示所有日期待复核总数。`:tab==='approved'?'仅交接本版尚未导出的订单。已有表格请到「交接记录」核验并下载。':'可在订单详情查看退回原因，回到票务汇总重新提交。');
  const withPreview=!history&&tab!=='group';
  return heading(bar,!history)+
  (scopeIds?note('仅定位本组 '+scopeIds.size+' 笔，切换日期或标签退出。<div class="inline">'+btn('backWork','返回跨日查单','','link')+btn('tab','查看当日全部','','link',tab)+'</div>'):'')+
  (withPreview?'<div class="ticketFrame"><div class="ticketLedger">':'')+
  (isTicket?banner(scopeIds?list.filter(o=>scopeIds.has(o.id)):list):hint)+`
  <section class="paper">
  <div class="tabBar">${tabBar}<div id="batch"></div></div>
  ${history?`<div class="tools"><div>${search('搜索交接单、接收方或订单号')}${select('state',[['','全部交接单'],['todo','待处理换版'],['stale','全部失效原表']],state,'换版进度')}</div></div>`:`<div class="tools"><div>${search('搜索订单号、票种或导入批号')}${select('channel',[['','全部平台'],...P.platforms],channel,'来源平台')}
  ${isTicket?select('state',[['','全部状态'],...Object.entries(P.states)],state,'复核状态'):''}</div>
  <span id="matched"></span></div>`}
  <div id="results"></div></section>${isTicket?'<p class="footnote">'+(scopeIds?'合计仅含定位组':'按售票日统计全部平台')+'，退款冲减原售票日。筛选条件仅影响下方台账和导出范围。</p>':''}`+
  (withPreview?'</div><aside id="previewTicket" aria-label="票单及交接凭证"></aside></div>':'');
}
const eligible=o=>page==='ticket'?draft(o):tab==='pending'||(tab==='approved'&&o.handed!==o.version);
const chosen=()=>orders().filter(o=>eligible(o)&&(!manualSelection||selected.has(o.id)));
function refreshSelection(){
  if(tab==='history')return;
  const count=chosen().length;
  const info=manualSelection?`<span class="muted">已选 ${count} 笔</span>`:'<span class="mobileMatched">共 '+orders().length+' 笔订单</span>';
  $('#batch').innerHTML=info+(page==='ticket'&&tab==='list'?btn('submit','提交复核'+(count?' ('+count+')':''),'send','outline','',!count):
    tab==='pending'?btn('reject','退回','','','',!count)+btn('approve','通过复核','tick','primary','',!count):tab==='approved'?btn('handover','导出二次使用表','download','primary','',!count):'');
  const checks=$$('[data-order]');
  if($('#markAll')){
    const marked=checks.filter(c=>c.checked).length;
    $('#markAll').checked=marked>0&&marked===checks.length;$('#markAll').indeterminate=marked>0&&marked<checks.length;
    $('#markAll').disabled=!checks.length;
  }
  if($('#matched')){
    const matches=orders(),exact=matches.filter(o=>q.trim()&&o.code.toUpperCase()===q.trim().toUpperCase());
    $('#matched').textContent='共 '+matches.length+' 笔订单';
    $('#exactOrders')?.remove();
    if(exact.length&&exact.length<matches.length){
      $('#results').insertAdjacentHTML('beforebegin',`<div id="exactOrders">${icon('search',15)}<span>相似单号共 ${matches.length} 笔</span>${btn('exact','只看完整单号 ('+exact.length+')','','link')}</div>`);
    }
  }
  if(page==='ticket')$('[data-act="ticketExport"]').disabled=!orders().length;
}
function refundView(){
  const {registered,undated}=P.refundJournal(db);
  const matches=r=>(!channel||channel===r.order.platform)&&has(r.order.code,r.refundKey,r.user,r.evidence,r.order.source.batch);
  const pending=undated.filter(matches);
  return {pending,list:state==='undated'?pending:registered.filter(r=>matches(r)&&(!state||r.time.startsWith(state)))};
}
function refundList(){
  const {list,pending}=refundView(),unknown=state==='undated';
  $('[data-act="exportRefunds"]').disabled=!list.length;
  $('[data-act="exportRefunds"]').lastChild.textContent=unknown?'导出未归日累计':'导出退款登记';
  const amount=rows=>yuan(P.sum(rows,r=>r.amount));
  const warning=unknown?'逐单列出缺少登记信息的累计差额，未计入任何登记日。':
    pending.length?'另有 '+pending.length+' 单未归日累计 '+amount(pending)+'，未计入。'+btn('undated','查看待核','','link'):'';
  return `<div class="reportLine">${unknown?'未归日累计':'登记退款'} · ${list.length} ${unknown?'单':'笔'} · ${P.sum(list,r=>r.qty)} 张 · ${amount(list)}</div>`+
    (warning?note(warning,'warn'):'')+
    paged(['本机登记 / 经办人','平台 / 订单','退票 / 退款','原售票日 / 依据','追溯'],list.map(r=>{
      const o=r.order;
      return [r.time?esc(r.time)+'<small class="sub">'+esc(r.user)+' · v'+r.version+'</small>':label('未归日','pending'),
        platform(o.platform)+'<small class="sub">'+esc(o.code)+'</small>',
        '<b>'+yuan(r.amount)+'</b><small class="sub">'+r.qty+' 张</small>',
        esc(o.day)+'<small class="sub">'+esc(unknown?r.note:r.refundKey||r.evidence||'未填退款单号')+'</small>',
        '<div class="inline">'+(r.evidence?btn('issue','差额证据','','link',r.evidence):'')+btn('detail','原单详情','','link',o.id)+'</div>'];
    }),'reportTable');
}
function workList(){
  const list=db.orders.filter(o=>!channel||channel===o.platform);
  const groups=P.workGroups(list,user,state,q,workMatch);
  const status={draft:'待提交',pending:'待复核',rejected:'已退回',approved:'待交接',done:'已交接'};
  const count=P.sum(groups,g=>g.orders.length),days=new Set(groups.map(g=>g.day)).size;
  return `<div class="reportLine">共 ${days} 个售票日 · ${count} 笔订单</div>`+
    paged(['售票日期 / 批号','平台 / 订单','状态 / 经办人','净张数 / 净票款','操作'],groups.map(g=>{
      const o=g.orders[0],s=P.summary(g.orders),own=g.stage==='pending'&&g.actor===user;
      return [esc(g.day)+'<small class="sub">'+esc(g.batch)+'</small>',
        platform(g.platform)+'<small class="sub">'+esc(o.code)+(s.count>1?' 等 '+s.count+' 笔':'')+'</small>',
        label(status[g.stage],g.stage)+'<small class="sub">'+esc(g.actor)+(own?' · 需换人':'')+'</small>',
        s.sold+' 张<small class="sub">'+yuan(s.net)+'</small>',
        btn('locate',g.stage==='done'?'查原单':'定位 '+s.count+' 笔','','outline',g.orders.map(o=>o.id).join(','))];
    }),'reportTable');
}
function orderList() {
  if(tab==='refunds')return refundList();
  if(tab==='work')return workList();
  if(tab==='issues')return issueList();
  if(tab==='history') {
    const index=P.sheetIndex(db);
    const views=db.exports.filter(r=>has(r.id,r.receiver,r.user,...r.rows.map(row=>row[1]+' '+row[2])))
      .map(r=>P.inspectSheet(db,r.id,index)).filter(v=>!state||v.changed&&(state!=='todo'||!v.ack));
    return paged(['交接单 / 接收方','导出时间 / 交接人','原表','版本核对','操作'],views.map(v=>{
      const r=v.record;
      return ['<b>'+r.id+'</b><small class="sub">'+esc(r.receiver)+'</small>',esc(r.time)+'<small class="sub">'+esc(r.user)+'</small>',
        r.count+' 笔 · '+yuan(r.net),v.changed?label(v.changed+' 笔失效','rejected')+'<small class="sub">'+(!v.complete?'暂停复用':v.ack?'已登记换版':'可换版 · 待回执')+'</small>':label('当前有效','approved'),
        btn('inspect',v.changed?'核对换版':'核验下载','','link',r.id)];
    }),'sheetList');
  }
  const list=orders();
  if(tab==='group'){
    const grouped=P.groupRows(list);
    if(grouped.length)grouped.push({platform:'合计',...P.summary(list)});
    return table(['来源平台','订单数','售票张数','退票张数','净售票数','原票款','退款金额','净票款','操作'],grouped.map(s=>[s.platform==='合计'?'<b>合计</b>':platform(s.platform),s.count,s.qty,s.rq,'<b>'+s.sold+'</b>',yuan(s.amount),yuan(s.ra),'<b>'+yuan(s.net)+'</b>',s.platform==='合计'?'':btn('drill','查看明细','','link',s.platform)]));
  }
  const extra=page==='check', canCheck=tab!=='rejected';
  const headers=[canCheck?'<input id="markAll" type="checkbox" aria-label="选择本页可操作订单">':'','平台 / 订单号','票种 / 净票数','净票款','状态 / 版本','操作'];
  return paged(headers,list,'orderRows',o=>Desk.row(o,extra,canCheck));
}
function openDetails(id) {
  const o=P.orderOf(db,id), s=o.source;
  dialog('订单详情 · '+o.code,`
   ${Desk.voucher(o)}${Desk.evidence(o)}
   ${pairs([['售票日期',o.day],['票种',o.ticket],['原订单',o.qty+' 张 / '+yuan(o.amount)],['累计退款',o.rq+' 张 / '+yuan(o.ra)],['净收入',(o.qty-o.rq)+' 张 / '+yuan(o.amount-o.ra)],['当前版本','v'+o.version]])}
   <h3>原始数据</h3><p class="muted">${esc(s.file)} · ${s.batch} · 第 ${s.row} 行</p>
   ${table(['来源列名','原始值','映射字段'],s.header.map((h,i)=>[esc(h),esc(s.raw[i]),P.fields[s.mapping.indexOf(i)]||'未使用']),'compact')}
   ${allIssues().filter(i=>i.x.prior?.id===id&&i.x.kind==='conflict').map(i=>btn('issue','核对 '+i.g.batch+' 第 '+i.x.row+' 行 · '+(i.x.resolution?.action||'同号异值'),'','link',i.key)).join('')}
   <h3>操作记录</h3><div class="timeline">${o.log.slice().reverse().map(l=>`<div><b>${l.action} · ${l.user}</b><time>${esc(l.time)}</time><p>${esc(l.note)}</p></div>`).join('')}</div>
  `,o.rq<o.qty?'办理退款':'关闭',()=>o.rq<o.qty?openRefund(id):modal.close(),'','返回');
}
function openRefund(id) {
  const o=P.orderOf(db,id), left=o.qty-o.rq,remain=o.amount-o.ra;
  dialog('办理票务退款',`<h3 class="refundIdentity">${platform(o.platform)} <span>${esc(o.code)}</span> · v${o.version} · ${esc(o.ticket)}</h3>
   <p>可退 ${left} 张，剩余票款 <b>${yuan(remain)}</b></p>
   ${note('金额按剩余票款均摊预填，可按平台实际金额调整。确认后订单回到未提交，须重新复核。'+(o.handed?'请同步通知此前接收方更新交接表。':''),'warn')}
   <div class="grid">${input('qty','本次退票张数',1,qtyAttr+' id="refundQty"')}${input('amount','本次退款金额（元）',P.decimal(Math.round(remain/left)),priceAttr+' id="refundAmount"')}</div>
   ${reason('退款原因')}${input('refundKey','平台退款单号（选填）','','maxlength="60" placeholder="填写后可防止本单重复登记"')}`, '确认登记退款',f=>{
     commit(d=>P.refund(d,id,f.qty,f.amount,f.reason,user,f.refundKey.trim()));
     modal.close();Desk.refunded(id);
   });
  $('#refundQty').max=left;
  $('#refundQty').oninput=e=>$('#refundAmount').value=P.decimal(Math.round(remain*e.target.value/left));
}
function reviewAction(action) {
  const list=chosen(),s=P.summary(list), ids=list.map(o=>o.id);
  const title={submit:'提交复核',approve:'通过复核',reject:'退回订单',handover:'导出二次使用表'}[action];
  const isExport=action==='handover', own=['approve','reject'].includes(action)&&list.some(o=>o.submitter===user);
  const scope=selected.size?'已勾选订单':'当前筛选下全部可操作订单（含其他页）';
  const conflicts=allIssues().filter(i=>pendingIssue(i)&&ids.includes(i.x.prior?.id));
  const form=`${note(scope+'，共 <b>'+s.count+' 笔</b>，净售 '+s.sold+' 张，净票款 <b>'+yuan(s.net)+'</b>。')}
   <p>经办人 <b>${user}</b>　售票日 ${day}</p>
   ${conflicts.length?note('涉及 '+conflicts.length+' 条待核同号异值，按台账原值处理。'+btn('issue','查看首条差异','','link',conflicts[0].key),'warn'):''}
   ${table(['渠道 / 订单号','版本','票种','净票款','提交人'],list.map(o=>[esc(o.platform)+' · '+esc(o.code),'v'+o.version,esc(o.ticket),yuan(o.amount-o.ra),esc(o.submitter||'—')]),'compact short')}
   ${own?note('包含本人提交的订单，请切换经办人或只勾选他人提交的订单。','warn'):''}
   ${action==='reject'?reason('退回原因'):isExport?input('receiver','交接给','财务组','required maxlength="40"')+note('只含待交接版本。按平台和订单号覆盖，勿累加。旧表有多笔时，请在交接记录下载原范围的整表换版。'):input('note',action==='submit'?'交班备注（选填）':'复核说明（选填）','','maxlength="100"')}`;
  dialog(title,form,own?'切换经办人':isExport?'确认交接并下载 CSV':'确认'+title,f=>{
    if(own){account();return;}
    if(isExport){
      const record=commit(d=>P.handover(d,ids,user,f.receiver));
      download('二次使用表_'+record.id,P.handoverRows(record));
      finish('已生成交接记录 '+record.id+'，可随时重新下载');
    } else {
      commit(d=>P.review(d,ids,action,user,f.reason||f.note));
      if(scopeIds){
        locate(ids.join(','));
        notify(s.count+' 笔订单已'+title+'，已定位本组新状态');
      }else finish(s.count+' 笔订单已'+title);
    }
  });
}
function verifyDialog(){
  dialog('核验交接表',`
    ${note('原存档只需交接 CSV。接收方在另一台设备上核验，还需向经办人索取刚生成的离线核验单。')}
    <label>交接 CSV 原件<input type="file" id="sheetFile" accept=".csv" required></label>
    <label>异机核验单（同一存档可不选）<input type="file" id="referenceFile" accept=".json"></label>
    <p class="muted">核验不会上传或导入票单。异机只记已见版本，不能获知核验单生成后的变化。请勿将文件另存或重排。</p>
    ${btn('corrections','收到差异包，去核验更正','refund','link')}
    ${btn('history','手头只有单号，查询交接记录','history','link')}`,'核验整表',async()=>{
      const file=$('#sheetFile'),f=file.files[0];
      try{
        P.requireThat(f && f.size<=36000000,'请选择原始交接 CSV');
        const reference=$('#referenceFile').files[0];
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
        if(!file.isConnected||!modal.open)return;
        if(!reference){showSheet(P.verifySheet(db,text),true);return;}
        P.requireThat(reference.size<=2000000,'请使用本应用的 JSON 核验单');
        const view=await ParkExchange.verify(db,text,await reference.text());
        if(!file.isConnected||!modal.open)return;
        commit(d=>ParkExchange.remember(d,view.ref));
        remoteResult(view);
      }catch(e){if(file.isConnected)fail(e);}
    });
}
function remoteResult(view){
  const {ref,count,match,net,differences,pending}=view, canAck=match&&ref.replacement;
  const message=match?'文件与该时点的核验单一致。请先向交接人确认没有后续变更。':
    pending?'有订单尚未重新复核或交接，暂停整表复用。':
    differences.length?'版本不一致，暂停整表复用。请索取同一范围的换版表和最新核验单。':'文件摘要不符，暂停复用。请向经办人索取原件。';
  dialog('异机核验 · '+ref.id,`
    <div class="between">${label(match?'快照匹配':'暂停复用',match?'pending':'rejected')}<span class="muted">核验单生成于 ${esc(ref.time)}</span></div>
    ${note(message,match?'':'warn')}
    ${match?pairs([['覆盖范围',ref.id+' · '+count+' 笔'],['该时点净额',yuan(net)]]):''}
    ${differences.length?table(['文件中的票单','文件版本','核验单版本'],differences.map(r=>[esc(r.platform)+' · '+esc(r.code),'v'+r.file,'v'+r.target]),'compact short'):''}
    <p class="muted">文件摘要用于检查内容一致性，不能证明发件人身份、实时状态或实际签收。请通过可信渠道核对来源。</p>
    ${canAck?input('contact','接收人代号','','required maxlength="40"')+
      '<label class="rowCheck"><input required type="checkbox">已确认并覆盖旧表，生成本次换版回执</label>':''}
    ${btn('verify','重新选文件','prev','link')}`,canAck?'下载回执':'',async f=>{
      try{
        const form=$('#dlg'),text=await ParkExchange.receipt(view,f.contact);
        if(form.isConnected&&modal.open)saveFile('换版回执_'+ref.id+'.json',text);
      }catch(e){fail(e);}
    });
}
async function referenceFile(id){
  try{
    const form=$('#dlg'),text=await ParkExchange.issue(db,id);
    if(form.isConnected&&modal.open)saveFile('离线核验单_'+id+'.json',text);
  }catch(e){fail(e);}
}
function showSheet(v,fromFile=false){
  ensureFresh();
  const r=v.record, blocked=v.entries.filter(e=>!e.ready).length;
  const heading=v.stale?`${v.stale} 笔失效 · 停用${fromFile?'此文件':'原表'}`:'全部匹配 · 当前有效';
  const delta=v.current.net-v.net;
  const totals=(sold,net)=>sold+' 张 · '+yuan(net);
  const status=e=>!e.o?'订单缺失':!e.ready?(draft(e.o)?'去提交':e.o.state==='pending'?'去复核':e.o.handed!==e.o.version?'去交接':'快照异常'):e.stale?'已换版':v.stale?'本单未变':'有效';
  const rows=v.entries.slice().sort((a,b)=>Number(b.stale)-Number(a.stale)).map(e=>{
    const {row,o}=e;
    return `<div class="sheetLine"><div><b>${esc(row[1])} · ${esc(row[2])}</b><small class="sub">${esc(row[15])} 第 ${row[16]} 行</small></div>
      <div>v${row[13]} · ${totals(row[8],P.money(row[9],true))}${e.stale&&o?`<strong class="sub red">→ v${o.version} · ${totals(o.qty-o.rq,o.amount-o.ra)}</strong>`:''}</div>
      ${!e.ready&&o?btn('resolveOrder',status(e),'','outline',o.id):label(status(e),e.stale?'pending':'approved')}</div>`;
  }).join('');
  dialog((fromFile?'文件核验':'交接核验')+' · '+r.id,`
    <div class="between">${label(heading,v.stale?'rejected':'approved')}<span class="muted">原接收方 · ${esc(r.receiver)}</span></div>
    ${pairs([[fromFile?'所选文件':'原表合计',totals(v.sold,v.net)],['本机台账 · '+v.entries.length+' 笔',totals(v.current.sold,v.current.net)]])}
    ${note((delta?'净额差 '+(delta>0?'+':'−')+yuan(Math.abs(delta))+'。':'')+(blocked?`还有 ${blocked} 笔未完成，当前净额仅供核对，整表暂停复用。`:v.stale?'请用核验覆盖表替换原表范围，未变订单已保留。勿将两份表相加。':'仅代表本机当前存档。复用前请再次核验，按渠道和订单号覆盖。'),v.stale?'warn':'')}
    <div class="sheetLines">${rows}</div>
    ${v.changed&&r.token?`<div class="adjustEntry"><span>原表 ${r.count} 行 · 变动 ${v.changed} 行</span>${btn('correctionSource','出具更正清单','refund','outline',r.id)}</div>`:''}
    ${r.acks?.length?'<h3>换版回执</h3>'+r.acks.map(a=>`<p class="muted">${v.ack===a?'当前':'历史'} · ${esc(a.contact)} 确认替换 · ${esc(a.user)} 登记于 ${esc(a.time)}${a.receivedAt?' · 异机回执 '+esc(a.receivedAt):' · 人工登记'}</p>`).join(''):''}
    ${r.token?`<div class="between wrap"><span class="muted">接收方异机核验 · 仅含标识、版本和摘要</span>${btn('reference','下载离线核验单','download','link',r.id)}</div>`:''}
    <div class="between wrap">${btn('history','交接记录','prev','link')}
      ${v.changed&&v.complete&&!v.ack?btn('ack','登记换版回执','','outline',r.id):''}
      ${btn('reuse',blocked?'暂停下载':v.changed?'下载整表换版':'下载有效表','download','primary',r.id,!!blocked)}
    </div>`,'',null,'medium');
}
function locate(keys){
  const ids=keys.split(','),o=P.orderOf(db,ids[0]);
  if(tab==='work')workBack={page,q,channel,state,pg,workMatch};
  else if(!scopeIds)workBack=null;
  const viewTicket=draft(o)||o.handed===o.version;
  modal.close();day=o.day;resetFilters();
  page=viewTicket?'ticket':'check';tab=viewTicket?'list':o.state;
  scopeIds=new Set(ids);channel=o.platform;
  if(!viewTicket||draft(o)){manualSelection=true;selected=new Set(ids);}
  render();window.scrollTo(0,0);
}
function backWork(){
  if(!workBack)return nav(page,'work');
  resetFilters();({page,q,channel,state,pg,workMatch}=workBack);tab='work';render();window.scrollTo(0,0);
}
function resolveOrder(id){
  locate(id);
}
function ackDialog(id){
  const v=P.inspectSheet(db,id);
  dialog('登记换版回执 · '+id,`
    ${note('仅登记已线下确认的结果，不会自动发送。后续再次退款需重新确认。','warn')}
    ${pairs([['原接收方',v.record.receiver],['本次覆盖',v.entries.length+' 笔 · '+yuan(v.current.net)]])}
    <label>异机换版回执（人工登记可不选）<input type="file" id="ackFile" accept=".json"></label>
    ${input('contact','确认接收人（演示用代号）','','required maxlength="40"')}
    <label class="rowCheck"><input required type="checkbox">已确认接收方停用旧表并覆盖相应订单</label>`,'保存回执',f=>{
      P.requireThat(!$('#ackFile').files.length||verified,'请核对回执文件，或清空文件后人工登记');
      commit(d=>{
        const ack=P.acknowledge(d,id,v.signature,verified?.contact||f.contact,user);
        if(verified)ack.receivedAt=verified.time;
      });
      finish('已登记换版回执');
    });
  let verified=null;
  const el=$('#ackFile'),contact=$('#dlg [name=contact]');
  el.onchange=async()=>{
    const file=el.files[0];
    verified=null;contact.value='';contact.readOnly=!!file;
    $('#dlg input[type=checkbox]').checked=false;
    if(!file)return;
    try{
      P.requireThat(file.size<10000,'请选择本应用生成的回执');
      const data=await ParkExchange.readReceipt(db,id,await file.text());
      if(el.isConnected&&el.files[0]===file){verified=data;contact.value=data.contact;}
    }catch(e){if(el.isConnected&&el.files[0]===file)fail(e);}
  };
}
function ticketExport(){
  const list=orders(), s=P.summary(list);
  dialog('导出票务表格',`${note('当前筛选共 '+s.count+' 笔，净票款 '+yuan(s.net)+'。包含未交接订单。正式交接请到「复核交接 → 已复核」。')}
  <label>导出内容${select('format',[['list','订单明细（含来源、复核状态）'],['group','渠道汇总（按平台）'],['byTicket','渠道票种汇总（按平台和票种）']],tab,'导出内容')}</label>
  <p class="muted">CSV · UTF-8，适用于电子表格软件。长订单号请按文本列导入。</p>`,'下载 CSV',f=>{
    const rows=f.format==='list'?[P.exportHead,...list.map(P.ticketRow)]:[['售票日期','平台','票种','订单数','原票数','退票数','净票数','原票款(元)','退款(元)','净票款(元)'],...P.groupRows(list,f.format==='byTicket').map(s=>[s.day,s.platform,s.ticket||'全部票种',s.count,s.qty,s.rq,s.sold,P.decimal(s.amount),P.decimal(s.ra),P.decimal(s.net)])];
    download(({list:'票务明细_',group:'渠道汇总_',byTicket:'渠道票种汇总_'})[f.format]+day,rows);modal.close();
  });
}
const allIssues=()=> (db.issues||[]).flatMap(g=>g.skipped.map(x=>({g,x,key:g.batch+':'+x.row})));
const pendingIssue=({x})=>x.kind!=='duplicate'&&!x.resolution;
const issueStatus=x=>x.kind==='duplicate'?'已跳过':x.resolution?.action||'待核对';
function filteredIssues(){
  return allIssues().filter(i=>{
    const {g,x}=i;
    return (!channel||g.platform===channel) && (!state||state===x.kind||state==='pending'&&pendingIssue(i)||state==='resolved'&&x.resolution)
      && has(g.batch,g.file,g.platform,x.code,x.reason,x.resolution?.note);
  });
}
function issueList(){
  const list=filteredIssues();
  $('[data-act=exportIssues]').disabled=!list.length;
  return paged(['渠道 / 订单号','批号 / 来源','原因','处理进度','操作'],list.map(({g,x,key})=>[
    esc(g.platform)+'<b class="sub">'+esc(x.code||'无单号')+'</b>',
    esc(g.batch)+' · 第 '+x.row+' 行<small class="sub">'+esc(g.file)+'</small>',
    esc(x.reason),label(issueStatus(x),x.resolution?'approved':x.kind==='duplicate'?'':'pending'),
    btn('issue',pendingIssue({x})?'核对差异':'查看证据','','link',key)
  ]),'sheetList issues');
}
function exportIssues(){
  download('票务问题行_'+P.today(),[['批号','平台','文件','源行','订单号','原因','处理进度','原始列名','原始值','映射序号(从0起)','比对原单','经办人','导入时间','核对人','核对时间','核对说明'],
    ...filteredIssues().map(({g,x})=>[g.batch,g.platform,g.file,x.row,x.code,x.reason,issueStatus(x),
      JSON.stringify(g.header),JSON.stringify(x.raw),JSON.stringify(g.mapping),JSON.stringify(x.prior||null),
      g.user,g.time,x.resolution?.user,x.resolution?.time,x.resolution?.note])]);
}
function showIssue(key){
  const {group:g,x,order:o,delta}=P.issueDetail(db,key), can=pendingIssue({x});
  const values=s=>[s.day,s.ticket,s.qty,yuan(s.amount),s.rq,yuan(s.ra)];
  const incoming=x.o?values(x.o):[], prior=x.prior?values(x.prior):[],current=o?values(o):[];
  const changed=o && o.version!==x.prior.version;
  const compare=o?table(['字段','源表',...(changed?['比对时 v'+x.prior.version]:[]),'当前 v'+o.version],
    P.fields.slice(1).map((name,i)=>[name,incoming[i]===prior[i]?esc(incoming[i]):'<b class="red">'+esc(incoming[i])+'</b>',...(changed?[esc(prior[i])]:[]),esc(current[i])]),'compact compare'):'';
  const history=x.resolution;
  dialog('问题行核对 · '+g.batch+' / '+x.row,`
    <div class="between"><h3>${esc(g.platform)} · ${esc(x.code||'无单号')}</h3>${label(issueStatus(x),can?'pending':'')}</div>
    <p class="muted">${esc(g.file)} 第 ${x.row} 行 · ${g.time} · ${esc(g.user)}</p>
    ${note(esc(x.reason)+(o?'。原单来自 '+esc(o.source.file)+' 第 '+o.source.row+' 行，批号 '+o.source.batch+'。':''),can?'warn':'')}
    ${compare}
    ${delta?`<div class="refundDiff"><b>累计差额 · 退 ${delta.qty} 张，${yuan(delta.amount)}</b>
      <p>原售票日 ${o.day} · 净额 ${yuan(o.amount-o.ra)} → ${yuan(o.amount-x.o.ra)}，登记后须重新复核。${o.handed?'旧表将失效。':''}</p>
      <label class="rowCheck"><input type="checkbox" id="applyDiff" name="apply">已核实源表为累计退款，按差额登记</label></div>`:''}
    <details ${o?'':'open'}><summary>原始列与映射 · ${x.raw.length} 列</summary>
      ${table(['来源列','原始值','映射字段'],Array.from({length:Math.max(g.header.length,x.raw.length)},(_,i)=>[
        esc(g.header[i]??'多余列'),esc(x.raw[i]??'缺列'),P.fields[g.mapping.indexOf(i)]||'未使用']),'compact short')}</details>
    ${can?reason('核对说明（保留原账时请说明依据）'):history?note(esc(history.user)+' · '+history.time+' · '+esc(history.note)):''}`,
    can?'保留原账并记录':'',f=>{
      const apply=f.apply==='on';
      const id=commit(d=>P.resolveIssue(d,key,user,f.reason,apply));
      if(apply){
        resolveOrder(id);Desk.refunded(id);
      }else finish('已记录核对说明，未改动原单');
    },'medium');
  if(delta)$('#applyDiff').onchange=e=>$('#dlg [type=submit]').textContent=e.target.checked?'确认登记退款差额':'保留原账并记录';
}
function startImport(){
  imp={index:0,file:'粘贴表格',text:''};importInput();
}
function importInput(){
  dialog('导入票务',`
    <label>来源平台${select('source',P.platforms.map((v,i)=>[i,v]),imp.index,'来源平台')}</label>
    <div class="between"><b>选择文件或粘贴表格</b>${btn('template','下载模板','download','link')}</div>
    <label class="file">${icon('upload',25)}<strong id="fileTitle">${imp.text?esc(imp.file):'选择 CSV / TSV 文件'}</strong>UTF-8 编码，含表头，最多 1,000 行<input type="file" id="file" accept=".csv,.tsv,.txt"></label>
    <textarea id="paste" aria-label="粘贴票务表格" placeholder="可从电子表格复制，连同表头粘贴到这里。金额单位为元。">${esc(imp.text)}</textarea>
    <div class="between"><span class="muted">内含重复、冲突和异常行</span>${btn('sample','填入合成示例','','outline')}</div>
    ${note('一笔订单一行。按平台和订单号去重，日期取源表售票日期。请勿使用含个人信息的表格。')}`,'下一步 · 映射与预览',()=>{
      imp.text=$('#paste').value;
      imp.rows=P.parseTable(imp.text);
      imp.map=P.guess(imp.rows[0]);importPreview();
    },'medium');
  $('#source').onchange=e=>{
    imp.index=+e.target.value;
    if(imp.file==='合成示例.csv')fillSample();
  };
  $('#paste').oninput=()=>{imp.file='粘贴表格';$('#fileTitle').textContent='粘贴表格';};
  $('#file').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      P.requireThat(f.size<=1000000,'请使用小于 1 MB 的文件');
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
      if(!e.target.isConnected)return;
      $('#paste').value=text;imp.file=f.name;$('#fileTitle').textContent=f.name;$('#err').hidden=true;
    }catch{fail(Error('读取失败，请选择 1 MB 以内的 UTF-8 CSV / TSV 文件'));}
  };
}
function fillSample(){
  imp.file='合成示例.csv';$('#paste').value=P.csv(P.sample(imp.index,day,true)).slice(1);
  $('#fileTitle').textContent=imp.file;$('#err').hidden=true;
}
function previewData(){
  return P.preview(db,P.platforms[imp.index],imp.rows,imp.map);
}
function importPreview(){
  const h=imp.rows[0],opts=[[-1,'不映射'],...h.map((v,i)=>[i,v])];
  dialog('映射与预览 · '+P.platforms[imp.index],`
    <div class="between">${btn('backImport','上一步','prev','link')}<span class="muted">原票款填退款前的总额，* 为必填</span></div>
    <div class="grid mapping">${P.fields.map((f,i)=>`<label>${f}${i<5?' *':''}${select('map'+i,opts,imp.map[i],f)}</label>`).join('')}</div>
    <div id="preview"></div>`,'确认导入',()=>{
      const added=commit(d=>P.importRows(d,P.platforms[imp.index],imp.rows,imp.map,user,imp.file,P.today(),true));
      if(!added.length){
        modal.close();nav('ticket','issues');notify('已留存问题行，未新增或修改票单');return;
      }
      if(added.some(o=>o.day!==added[0].day)){
        modal.close();nav('ticket','work');workMatch='batch';q=added[0].source.batch;render();
        notify('本次导入跨售票日，请逐组提交。跳过 '+(imp.rows.length-1-added.length)+' 行');return;
      }
      day=added[0].day; modal.close();nav('ticket');
      notify('已导入 '+added.length+' 笔，跳过 '+(imp.rows.length-1-added.length)+' 行。当前显示 '+day);
    },'wide');
  $$('.mapping select').forEach((el,i)=>el.onchange=()=>{imp.map[i]=Number(el.value);showPreview();});
  showPreview();
}
function showPreview(){
  const submit=$('#dlg [type=submit]');submit.disabled=true;$('#err').hidden=true;$('#preview').innerHTML='';
  try{
    const all=previewData(), ok=all.filter(x=>x.kind==='ok'), dup=all.filter(x=>x.kind==='duplicate').length;
    const money=P.summary(ok.map(x=>x.o)).net;
    $('#preview').innerHTML=note(`可导入 <b>${ok.length} 笔</b> / 净票款 ${yuan(money)}，重复 ${dup} 笔，冲突或异常 ${all.length-ok.length-dup} 笔。仅导入可用行。`)+
     table(['源行','订单号','售票日期','票种','原张数','原票款','校验结果'],all.map(x=>[x.row,esc(x.code),x.o?.day||'—',esc(x.ticket),x.o?.qty??'—',x.o?yuan(x.o.amount):'—',label(x.reason,x.kind==='ok'?'approved':x.kind==='duplicate'?'pending':'rejected')]),'compact short')+
     (all.length>ok.length?btn('exceptions','下载跳过的行及原因','download','link'):'');
    submit.textContent=ok.length?'确认导入 '+ok.length+' 笔':'仅留存问题行（不入账）';submit.disabled=false;
  }catch(e){fail(e);}
}
function posPage(){
  const lines=Object.entries(cart);
  return heading(btn('receipts','小票与退货','history'))+`
  <div class="between posInfo"><span>收银日 ${P.today()} · 过期禁售</span>
    ${db.sales.length?btn('receipt','最近小票 '+db.sales[0].id,'','link',db.sales[0].id):''}</div>
  ${Inspection.rail()}
  <div class="posLayout"><section class="paper catalog"><div class="between">${search('搜索商品名或编码')}<span class="muted">点击商品加入</span></div>
  <div id="results"></div></section>
  <section class="paper cart" id="basket"><div class="between"><h2>${icon('cart',21)} 收银单</h2>${btn('clear','清空','','link','',!lines.length)}</div>
  <div class="basket">${lines.map(([sku,n])=>{
    const item=P.itemOf(db,sku);
    return `<div class="cartRow"><div class="between"><b>${esc(item.name)}</b><b class="subtotal"></b></div>
    <div class="between"><small>${yuan(item.price)} / 件</small><div class="counter">${ibtn('minus','minus','减少一件',sku)}
    <input aria-label="${esc(item.name)}数量" type="number" inputmode="numeric" required min="1" max="99999" value="${esc(n)}" data-count="${sku}">${ibtn('add','plus','增加一件',sku)}</div></div>
    <div class="between cartError" hidden><small class="red" role="alert"></small>${btn('removeItem','移除','','link',sku)}</div></div>`;
  }).join('')||empty('点击商品开始收银')}</div>
  <div id="allocation"></div>
  ${note('优先扣近效期，未列效期请现场核实。')}
  <div class="between total" aria-live="polite"><span></span><strong></strong></div>
  ${btn('checkout','去结算','cart','primary large','',!lines.length)}</section></div>
  ${lines.length?btn('basket','查看收银单','cart','primary floatCart'):''}`;
}
// 输入过程中仅更新小计和校验。失焦时重建整页会吞掉紧接着的一次结算点击。
function refreshCart(){
  const audit=P.auditStock(db),date=P.today();
  let count=0,amount=0,invalid=false;
  for(const field of $$('[data-count]')){
    const sku=field.dataset.count, row=field.closest('.cartRow');
    const stock=P.sum(P.available(db,sku,date,audit),l=>l.stock);
    let message='',subtotal=0;
    try{
      const n=P.integer(field.value);
      P.requireThat(n<=stock,'可售库存只有 '+stock+' 件');
      cart[sku]=n;
      subtotal=P.itemOf(db,sku).price*n;
      count+=n;amount+=subtotal;
    }catch(e){
      cart[sku]=field.value;
      invalid=true;message=e.message;
    }
    field.setAttribute('aria-invalid',String(!!message));
    row.querySelector('.cartError').hidden=!message;
    row.querySelector('.cartError small').textContent=message;
    row.querySelector('.subtotal').textContent=message?'—':yuan(subtotal);
  }
  $('#basket .total span').textContent=invalid?'请修正商品数量':'应收 · '+count+' 件';
  $('#basket .total strong').textContent=invalid?'—':yuan(amount);
  $('#basket [data-act=checkout]').disabled=invalid||!count;
  if($('.floatCart'))$('.floatCart').lastChild.textContent=invalid?'查看待修正商品':'查看收银单 · '+yuan(amount);
  Desk.allocation();
}
function products(){
  const list=db.items.filter(i=>has(i.sku,i.name));
  const audit=P.auditStock(db),date=P.today();
  return list.length?`<div class="products">${list.map(i=>{
    const lots=P.available(db,i.sku,date,audit),stock=P.sum(lots,l=>l.stock);
    return `<button data-act="add" data-key="${i.sku}" ${stock?'':'disabled'}>
      <span class="art ${esc(i.art)}">${productArt(i.art)}<span class="itemNo">${esc(i.sku)}</span></span>
      <strong>${esc(i.name)}</strong>
      <span class="priceRow"><b>${yuan(i.price)}</b><span>可售 ${stock} 件</span>${icon('plus')}</span>
      ${Desk.productLots(db,i.sku,lots,date,audit)}</button>`;
  }).join('')}</div>`:empty('未找到商品，可在批次库存中新建');
}
function changeCart(sku,n){
  P.integer(n,true);
  P.requireThat(P.stockOf(db,sku)>=n,'可售库存只有 '+P.stockOf(db,sku)+' 件');
  if(n)cart[sku]=n;else delete cart[sku];
  render();
  const basket=$('#basket');
  if(basket && basket.getBoundingClientRect().top<innerHeight-100)$('.floatCart')?.classList.add('hideCart');
}
window.addEventListener('scroll',()=>{const el=$('.floatCart');if(el)el.classList.toggle('hideCart',$('#basket').getBoundingClientRect().top<innerHeight-100);},{passive:true});
const refInput=(caption,example)=>input('request',caption+'（可选）','','autocomplete="off" maxlength="64" placeholder="留空自动生成，原单重试填 '+example+'"');
let checkoutKey;
function checkout(){
  const date=P.today(), {lines,amount}=P.planSale(db,cart,date);
  checkoutKey??=P.uniqueKey();
  const key=checkoutKey;
  const groups=Object.keys(cart).map(sku=>({sku,lots:P.available(db,sku,date)}));
  const editable=groups.some(g=>g.lots.length>1);
  const choices=groups.map(({sku,lots})=>`
    <fieldset class="pickGroup"><legend>${esc(P.itemOf(db,sku).name)} · 应扣 ${cart[sku]} 件</legend>
    ${lots.map(l=>`<label class="pickLot"><span>${esc(l.batch)}<small class="sub">${l.expiry||'无效期'} · 可售 ${l.stock}</small></span>
      <input type="number" inputmode="numeric" data-lot="${l.id}" min="0" max="${l.stock}" step="1" required
       aria-label="${esc(sku+' '+l.batch)} 实扣件数" value="${lines.find(x=>x.lot===l.id)?.qty||0}"></label>`).join('')}
    <output class="pickDiff" data-sku="${sku}"></output></fieldset>`).join('');
  dialog('结算与扣库',`<div class="between"><b>应收 · ${P.sum(lines,l=>l.qty)} 件</b><strong class="big">${yuan(amount)}</strong></div>
    <div class="between"><h3>扣减批次 · ${date}</h3>${editable?'<label class="rowCheck pickSwitch"><input type="checkbox" id="manualPick">按实物改批次</label>':''}</div>
    <div id="recommended" class="lotsPreview">${lines.map(l=>{
      const batch=groups.find(g=>g.sku===l.sku).lots.find(b=>b.id===l.lot);
      return `<div class="between"><div><b>${esc(P.itemOf(db,l.sku).name)} · ${esc(batch.batch)}</b><small class="sub">${batch.expiry||'无效期'} · 扣后余 ${batch.stock-l.qty} 件可售${batch.held?' · 另有待检 '+batch.held+' 件':''}</small></div>
        <b>${l.qty} 件 · ${yuan(l.qty*l.price)}</b></div>`;
    }).join('')}</div>
    <div id="picks" hidden>${choices}</div>
    <label>收款方式${select('method',['扫码','现金','银行卡'],'扫码','收款方式')}</label>
    <div id="cashBox" hidden>${input('cash','实收现金（元）',P.decimal(amount),'type="number" min="0" step="0.01" id="cash" disabled')}<b id="change">找零 ¥0.00</b></div>
    ${refInput('收银流水号','原流水号或小票号')}
    <div id="replayInfo" hidden></div>
    ${note('本地模拟收款。请核对实物批号。重试沿用原流水号，确认后只扣一次。')}`,'确认收款并扣库',f=>{
      const picks=readPicks(),request=f.request.trim()||key;
      ensureFresh();
      const prior=P.replaySale(db,cart,f.method,f.cash,request,picks);
      if(prior){
        cart={};checkoutKey=null;render();receipt(prior.id,'已找回原小票，本次未收款、未扣库');
        return;
      }
      const sale=commit(d=>{
        const current=P.today();
        P.requireThat(current===date,'收银日已变化，请关闭并重新结算');
        if(!picks)P.requireThat(JSON.stringify(P.planSale(d,cart,current).lines)===JSON.stringify(lines),'批次已变化，请重新结算');
        return P.sell(d,cart,user,f.method,f.cash,current,request,picks);
      });
      cart={};checkoutKey=null;render();receipt(sale.id,'',false,true);
    },'medium');
  const readPicks=()=>$('#manualPick')?.checked?Object.fromEntries($$('#picks input').map(el=>[el.dataset.lot,el.value])):null;
  function updatePicks(){
    const manual=$('#manualPick')?.checked||false;
    $('#recommended').hidden=manual;$('#picks').hidden=!manual;
    $$('#picks input').forEach(el=>el.disabled=!manual);
    for(const el of $$('.pickDiff')){
      const qty=P.sum([...el.closest('fieldset').querySelectorAll('input')],e=>Number(e.value));
      const diff=cart[el.dataset.sku]-qty;
      el.classList.toggle('red',!!diff);
      el.textContent=diff?(diff>0?'还差 ':'超出 ')+Math.abs(diff)+' 件':'已分配 '+qty+' 件';
    }
  }
  $('#dlg [name=request]').oninput=e=>{
    const prior=P.saleByKey(db,e.target.value.trim());
    $('#replayInfo').hidden=!prior;
    $('#replayInfo').innerHTML=prior?note('已登记 '+prior.id+' · '+yuan(prior.amount)+'。信息一致将打开原小票，不再收款或扣库。','warn'):'';
    $('#dlg [type=submit]').textContent=prior?'核对并找回原小票':'确认收款并扣库';
  };
  $('#picks').oninput=updatePicks;
  if(editable)$('#manualPick').onchange=updatePicks;
  updatePicks();
  $('#method').onchange=e=>$('#cash').disabled=$('#cashBox').hidden=e.target.value!=='现金';
  $('#cash').oninput=e=>{const n=Math.round(+e.target.value*100)-amount;$('#change').textContent=n>=0?'找零 '+yuan(n):'还差 '+yuan(-n);};
}
const returned=sale=>P.sum(sale.lines,l=>l.price*l.returned);
function receipts(){
  dialog('小票与退货',`<input type="search" id="billSearch" placeholder="输入小票号、流水号、商品或批次" aria-label="查找小票"><div id="bills"></div>`,'',null,'medium');
  const list=()=>{
    const text=$('#billSearch').value.toLowerCase().trim();
    const refs=new Set(db.moves.filter(m=>m.type==='退货'&&m.key?.toLowerCase().includes(text)).map(m=>m.ref));
    $('#bills').innerHTML=table(['小票号','收款时间','方式','实收净额','操作'],db.sales.filter(s=>refs.has(s.id)||[s.id,s.key,...s.lines.flatMap(l=>[l.sku,P.lotOf(db,l.lot).batch,P.itemOf(db,l.sku).name])].join(' ').toLowerCase().includes(text)).map(s=>[btn('receipt',s.id,'','link',s.id),renderTime(s.time),s.method,yuan(s.amount-returned(s)),btn('receipt','详情与退货','','link',s.id)]),'compact');
  };
  $('#billSearch').oninput=list;list();
}
function receipt(id,message='',backToLot=false,justSold=false){
  const s=db.sales.find(x=>x.id===id);
  P.requireThat(s,'未找到小票');
  const returns=db.moves.filter(m=>m.ref===id&&m.type==='退货');
  const audit=P.auditStock(db);
  const sold=new Map(db.moves.filter(m=>m.ref===id&&m.type==='销售').map(m=>[m.lot,m]));
  dialog('收银小票 · '+id,`
    ${backToLot?btn('resumeCount','返回盘点核对','prev','link'):''}
    <div class="billHead"><span>${icon('pos',20)} ${justSold?'结算成功 · 已扣库':'小票净额'}</span><strong>${yuan(s.amount-returned(s))}</strong></div>
    ${message?note(esc(message),justSold?'':'warn'):''}
    ${pairs([['经办人',s.user],['时间',s.time],['收款方式',s.method],['订单总额',yuan(s.amount)],...(s.method==='现金'?[['实收现金',yuan(s.cash)],['找零',yuan(s.cash-s.amount)]]:[]),['已退',yuan(returned(s))],['净收款',yuan(s.amount-returned(s))]])}
    <p class="muted">${s.manual?'按实物选批':'近效期优先'} · 收银流水号 ${esc(s.key||s.id)}</p>
    <div class="receiptLines${justSold?' justSold':''}">${s.lines.map((l,i)=>{
      const lot=P.lotOf(db,l.lot);
      return `<div class="between"><div><b>${esc(P.itemOf(db,l.sku).name)} · ${esc(lot.batch)}</b>
        <small class="sub">${yuan(l.price)} × ${l.qty} 件 · 已退 ${l.returned} · 可退 ${l.qty-l.returned}</small>
        ${Desk.stockStep(sold.get(l.lot))}
        <small class="sub">${lot.expiry||'未列效期 · 待核'} · 账面 ${lot.stock} · 可售 ${P.sellable(audit.lots.get(lot.id))} · 待检 ${audit.lots.get(lot.id).held}</small></div>
        ${backToLot?label('盘点查阅'):l.qty===l.returned?label('已退完'):`<span class="qcChoices">${btn('holdReturn','退货待检','','outline',id+'|'+i)}${btn('return','完好退货','','link',id+'|'+i)}</span>`}</div>`;
    }).join('')}</div>
    ${returns.length?'<h3>退货记录</h3>'+returns.map(m=>`<div><b>${esc(P.lotOf(db,m.lot).batch)} · ${m.delta} 件 · ${yuan(-m.amount)}</b><small class="sub">${m.time} · ${esc(m.user)} · ${esc(m.note)}<br>退货流水号 ${esc(m.key||m.id)}</small>${Inspection.status(audit,m,backToLot)}</div>`).join(''):''}
    <div class="between wrap">${btn('receipts','全部小票','prev','link')}${btn('exportReceipt','下载明细','download','link',id)}${btn('close','完成','','primary')}</div>`,'',null,'medium');
}
function beginReturn(key,hold=false){
  const [id,index]=key.split('|'),s=db.sales.find(x=>x.id===id),line=s.lines[index],lot=P.lotOf(db,line.lot),auto=P.uniqueKey();
  dialog(hold?'退货待检 · 原批隔离':'完好退货 · 原批回库',`<h3>${esc(P.itemOf(db,line.sku).name)} · ${esc(lot.batch)}</h3>
    <p>小票 ${id}，可退 ${line.qty-line.returned} 件，单价 ${yuan(line.price)}</p>
    ${note(hold?'包装、状态存疑时，先核对原批并将实物移至待检区。退货计一次退款，验收前禁售。':P.life(lot).kind==='expired'?'该批次已过期，退回后仍禁止销售。':'只用于确认完好、允许直接回库的商品。存疑请取消并选「退货待检」。','warn')}
    ${input('qty','退货数量',1,qtyAttr+' id="retQty"')}${reason('退货说明')}
    ${hold?input('request','退货流水号（重试请沿用原号）','','required maxlength="64" placeholder="例如 BACK-R2"'):refInput('退货流水号','原退货流水号')}
    <b id="retTotal"></b>`,hold?'确认退货并隔离':'确认退货回库',f=>{
      const request=f.request.trim()||auto, prior=db.moves.find(m=>m.type==='退货'&&m.key===request);
      const value=commit(d=>P.returnGoods(d,id,index,f.qty,f.reason,user,request,hold));
      render();receipt(id,prior?'已登记该笔退货，未重复退款或回补':'已退 '+yuan(value)+(hold?' · '+lot.batch+' 隔离 '+f.qty+' 件，交另一人验收':' 并回补 '+lot.batch+' · '+P.life(lot).label));
    });
  // 剩余量可能小于第一次登记数量。让原流水先进入防重核对，新退货仍由原批可退数约束。
  const keyField=$('#dlg [name=request]');
  const change=()=>{
    const n=Number($('#retQty').value),key=keyField.value.trim();
    const prior=key&&db.moves.find(m=>m.type==='退货'&&m.key===key);
    $('#retTotal').textContent=prior?'已登记 '+prior.ref+' · '+(prior.hold?'隔离退货':'直接回库')+' · '+prior.delta+' 件。提交只核对原记录':
      !$('#retQty').validity.valid||n>line.qty-line.returned?'新退货最多 '+(line.qty-line.returned)+' 件，重试请填原退货号':
      '应退 '+yuan(line.price*n)+' · 账面 +'+n+' · 可售 +'+(hold||P.life(lot).days<0?0:n);
  };
  $('#retQty').oninput=keyField.oninput=change;change();
}
function metrics(data){
  return `<section class="paper metrics">${data.map(([name,value,kind])=>`<div><span>${name}</span><strong class="${kind||''}">${value}</strong></div>`).join('')}</section>`;
}
function inventoryPage(){
  const audit=P.auditStock(db);
  const live=db.lots.filter(l=>l.stock>0), near=live.filter(l=>P.life(l).kind==='near'), exp=live.filter(l=>P.life(l).kind==='expired');
  const qty=list=>P.sum(list,l=>l.stock);
  return heading(btn('exportStock','导出库存','download')+btn('receive','批次进货','plus','primary'))+
    Inspection.rail(audit)+
    metrics([['商品种类',db.items.length],['可售库存（件）',P.sum(live,l=>P.sellable(audit.lots.get(l.id)))],['临期 0–7 天（件）',qty(near),'orange'],['已过期锁定（件）',qty(exp),'red']])+
    (audit.flagged.length||audit.orphans.length?note('有 '+audit.flagged.length+' 批流水异常、'+audit.orphans.length+' 条记录找不到批次。请核对原始单据，暂停异常批次变动。','warn'):'')+
    `<section class="paper"><div class="tabBar">${tabs([['list','全部批次'],['near','临期 '+near.length],['expired','已过期 '+exp.length],['zero','零库存'],['audit','流水异常 '+audit.flagged.length]])}</div>
    <div class="tools">${search('搜索商品名、编码或批次')}<span class="muted">按到期日升序 · 过期禁售</span></div><div id="results"></div></section>`;
}
function filteredLots(audit=P.auditStock(db)){
  return db.lots.filter(l=>has(l.sku,l.batch,P.itemOf(db,l.sku).name,l.supplier)&&
    (tab==='list'||(tab==='audit'?audit.lots.get(l.id).issues.length:tab==='zero'?!l.stock:l.stock>0&&P.life(l).kind===tab))).sort((a,b)=>P.life(a).days-P.life(b).days);
}
function lotsList(){
  const audit=P.auditStock(db);
  return paged(['商品','批次号','进价 / 售价','账面库存','可售','到期日','效期状态','操作'],filteredLots(audit).map(l=>{
    const i=P.itemOf(db,l.sku), life=P.life(l), bad=audit.lots.get(l.id).issues.length;
    const a=audit.lots.get(l.id);
    return [`<b>${esc(i.name)}</b><small class="sub">${esc(l.sku)}</small>`,esc(l.batch),yuan(l.cost)+' / '+yuan(i.price),l.stock+(a.held?`<small class="sub">含待检 ${a.held}</small>`:''),bad?'暂停':P.sellable(a),l.expiry||'—',bad?label('流水异常','rejected'):label(life.label,life.kind==='expired'?'rejected':life.kind==='near'?'pending':'approved'),btn('count','盘点核对','','link',l.id)];
  }),'lotList');
}
function intake(){
  dialog('批次进货',`
   <label>商品${select('sku',[...db.items.map(i=>[i.sku,i.sku+'　'+i.name]),['new','＋ 新建商品']],db.items[0].sku,'商品')}</label>
   <div id="newItem" hidden><div class="grid">${input('code','商品编码','','placeholder="如 YL009" maxlength="24"')}${input('name','商品名称','','maxlength="24"')}${input('price','零售价（元）','','type="number" min="0.01" step="0.01"')}</div></div>
   <div class="grid">${input('batch','批次号','','required maxlength="32" placeholder="按外包装填写"')}${input('supplier','供货方','永联文旅供销社','required maxlength="40"')}${input('qty','进货数量',1,qtyAttr)}${input('cost','进货单价（元）','','type="number" required min="0" step="0.01"')}${input('expiry','到期日','','required type="date" id="expiry" min="'+P.today()+'"')}<label class="rowCheck"><input type="checkbox" id="noExpiry">无效期限制</label></div>
   <p id="intakeTotal"></p>${note('同一商品批号不可重复，已过期商品不允许入库。')}`,'确认进货入库',f=>{
     const lot=commit(d=>P.receive(d,{...f,sku:f.sku==='new'?f.code:f.sku},user));
     resetFilters();tab='list';q=lot.batch;finish('进货成功，已记录库存流水');
   },'medium');
  $('#sku').onchange=e=>{
    const make=e.target.value==='new';$('#newItem').hidden=!make;
    $$('#newItem input').forEach(el=>{el.disabled=!make;el.required=make;});
  };
  $('#sku').dispatchEvent(new Event('change'));
  $('#noExpiry').onchange=e=>$('#expiry').disabled=e.target.checked;
  $('#dlg').oninput=()=>{
    const f=new FormData($('#dlg'));
    $('#intakeTotal').textContent='进货合计 '+yuan(Math.round(+f.get('cost')*100)*Number(f.get('qty')));
  };
}
let countDraft;
function countStock(id,draftValues=null){
  const a=P.auditStock(db).lots.get(id);
  P.requireThat(a,'批次不存在，请核对原流水');
  const l=a.lot, item=P.itemOf(db,l.sku), locked=!!a.issues.length,request=P.uniqueKey();
  const trail=a.trail.slice().reverse().map(({m,before,expected,errors})=>
    `<div class="traceLine">
      <div><b>${esc(m.type)} · ${signed(m.delta)} 件</b><small class="sub">${esc(m.time)} · ${esc(m.user)}</small></div>
      <div>结存 ${before} → ${m.balance}${errors.length?' '+label('应为 '+expected,'rejected'):''}<small class="sub">${esc(m.id)}</small></div>
      <div>${m.ref.startsWith('S')?btn('traceReceipt',m.ref,'','link',m.ref):esc(m.ref)}<small class="sub">${m.amount?yuan(m.amount):'—'}</small></div>
      <small class="traceNote">${Inspection.movement(m)}${esc(m.note)}${m.key?' · '+esc(m.key):''}</small>
    </div>`).join('');
  dialog('盘点核对 · '+l.batch,`
    <div class="between"><h3>${esc(item.name)} · ${esc(l.sku)}</h3>
      ${label(P.life(l).label,P.life(l).days<0?'rejected':'')}</div>
    ${pairs([['供货方',l.supplier],['入库日 / 到期日',l.day+' / '+(l.expiry||'未列')],['流水复算 / 账面',a.ledger+' / '+l.stock+' 件'],['账面减流水',signed(a.diff)+' 件']])}
    ${a.held?note('账面含隔离区 '+a.held+' 件，请一并实盘。待检品只在退货验收中报损。','warn'):''}
    ${locked?note(esc(a.issues.join('；'))+'。已暂停该批次变动，请导出核查。','warn'):''}
    <div class="between"><h3>逐笔追溯 · ${a.trail.length} 条</h3>${btn('traceExport','下载批次明细','download','link',id)}</div>
    <div class="traceList">${trail}</div>
    ${locked?'':`<div class="grid">${input('stock',a.held?'非待检实盘（件）':'实盘件数',draftValues?.stock??(a.held?'':l.stock),'id="actual" type="number" min="0" max="99999" required')}
    ${a.held?input('isolated','隔离区实盘（件）',draftValues?.isolated??'','id="isolated" type="number" min="0" max="99999" required')+'</div><div>':''}
    ${input('reason','盘点说明',draftValues?.reason||'','required maxlength="100" placeholder="盘平或差异原因"')}</div>
    <div class="between"><b id="diff"></b>${btn('loss','单独登记报损','','link',id,l.stock<=a.held)}</div>
    ${note('确认后按实盘更新。若损耗已计入盘点，不要重复报损。小票仅供追溯，差异原因需现场核实。')}`}`,locked?'':'确认盘点',f=>{
      const n=commit(d=>a.held?P.countZones(d,id,f.stock,f.isolated,f.reason,user,request):P.countLot(d,id,f.stock,f.reason,user,request));
      finish('盘点完成，库存变动 '+signed(n));
    },'medium');
  countDraft={id};
  if(!locked){
    const change=()=>{
      const input=$('#actual'),zone=$('#isolated'),total=+input.value+(zone?+zone.value:0),diff=total-l.stock;
      $('#diff').textContent=!input.validity.valid||zone&&!zone.validity.valid?'请核对实盘件数':
        zone&&+zone.value!==a.held?'隔离数不符，请回查退货验收':
        (zone?'合计 '+total+' 件 · ':'')+'实盘减账面 '+signed(diff)+' 件 · '+(diff?(diff>0?'盘盈':'盘亏'):'盘平');
    };
    if(a.held)$('#isolated').oninput=change;
    $('#actual').oninput=change;change();
  }
}
function traceReceipt(id){
  countDraft.values=Object.fromEntries(new FormData($('#dlg')));
  receipt(id,'',true);
}
function loss(id){
  const l=P.lotOf(db,id),request=P.uniqueKey();
  const held=P.auditStock(db).lots.get(id).held;
  dialog('登记报损',`<h3>${esc(P.itemOf(db,l.sku).name)} · ${esc(l.batch)}</h3>
    ${note('当前账面 '+l.stock+' 件。只扣本批库存并保留原因，无收退款。已盘亏的数量请勿重复登记。','warn')}
    ${held?note('含隔离区 '+held+' 件，此处最多报损非待检品 '+(l.stock-held)+' 件。'):''}
    ${input('qty','报损件数',1,'required type="number" min="1" max="'+(l.stock-held)+'" step="1"')}
    ${reason('报损原因')}${refInput('报损流水号','原报损流水号')}`,'确认报损',f=>{
      const key=f.request.trim()||request,prior=db.moves.some(m=>m.type==='报损'&&m.key===key);
      const delta=commit(d=>P.writeOff(d,id,f.qty,f.reason,user,key));
      finish(prior?'已登记过，未重复扣库':'已登记报损 '+(-delta)+' 件');
    },'','取消',true);
}
function filteredMoves(){
  return db.moves.filter(m=>(!state||m.type===state)&&has(m.id,m.key,m.ref,m.sku,m.note,P.itemOf(db,m.sku)?.name,P.lotOf(db,m.lot)?.batch,m.user));
}
let shiftStart,shiftEnd;
function setShiftDay(date){
  shiftStart=date+'T00:00';shiftEnd=P.shift(date,1)+'T00:00';pg=1;
}
function ledgerPage(){
  const shift=tab==='shift';
  const buttons=shift?btn('exportShift','导出对账明细','download'):btn('exportMoves','导出流水','download');
  const filters=shift?`<div class="shiftFilters">
      <label>起始（含）<input type="datetime-local" id="shiftStart" value="${esc(shiftStart)}"></label>
      <label>结束（不含）<input type="datetime-local" id="shiftEnd" value="${esc(shiftEnd)}"></label>
      <label>办理人${select('state',[['','全部经办人'],...new Set([...P.people,...db.moves.map(m=>m.user)])],state,'办理人')}</label>
      ${btn('shiftToday','今天','date')}</div>`:
    `<div class="tools"><div>${search('搜索商品、批次或单号')}${select('state',[['','全部类型'],'进货','销售','退货','退货验收','盘盈','盘亏','盘平','报损'],state,'流水类型')}</div><span>合计随筛选更新</span></div>`;
  return heading(buttons+btn('receipts','小票与退货','history','primary'))+
    `<section class="paper ledger"><div class="tabBar">${tabs([['list','流水明细'],['shift','收银对账']])}</div>
    ${filters}<div id="results"></div></section>`;
}
function shiftList(){
  const downloadButton=$('[data-act="exportShift"]');
  downloadButton.disabled=true;
  let report;
  try{report=P.shiftReport(db,shiftStart,shiftEnd,state);}
  catch(e){return note(esc(e.message),'warn');}
  const r=report;
  downloadButton.disabled=!r.list.length;
  const methods=[...r.methods].map(([k,n])=>esc(k)+' '+yuan(n)).join(' · ');
  return metrics([['销售 '+r.saleCount+' 笔 / '+r.sold+' 件',yuan(r.sales)],['退货 '+r.returnCount+' 笔 / '+r.returned+' 件',yuan(r.returns)],
    ['净售件数',r.sold-r.returned],['登记净额',yuan(r.net)]])+
    (methods?'<div class="reportLine">销售按收款方式 · '+methods+'</div>':'')+
    (r.flagged?note('存在小票或库存异常，请核对批次流水后再使用合计。','warn'):'')+
    note('按本机流水时间和办理人统计，跨批销售算一笔，退货计在退回当班。退回方式未记录，登记净额不能用作现金结余。')+
    paged(['办理时间 / 经办人','原小票 / 业务流水号','类型 / 方式','件数 / 登记额','批次明细'],r.list.map(e=>[
      esc(e.time)+'<small class="sub">'+esc(e.user)+'</small>',
      btn('receipt',e.ref,'','link',e.ref)+'<small class="sub">'+esc(e.key)+'</small>',
      label(e.type,e.type==='销售'?'approved':'pending')+'<small class="sub">'+esc(e.method)+'</small>',
      '<b>'+yuan(e.amount)+'</b><small class="sub">'+e.qty+' 件</small>',
      (e.flagged?label('待核','rejected'):'')+e.lines.map(({batch,m})=>esc(batch)+' × '+Math.abs(m.delta)).join('<br>')
    ]),'reportTable shiftTable');
}
function movements(){
  if(tab==='shift')return shiftList();
  const moves=filteredMoves(),sales=moves.filter(m=>['销售','退货'].includes(m.type));
  $('[data-act="exportMoves"]').disabled=!moves.length;
  return metrics([['进货（件）',P.sum(moves.filter(m=>m.type==='进货'),m=>m.delta)],['销售净件数',-P.sum(sales,m=>m.delta)],['退货（件）',P.sum(sales.filter(m=>m.type==='退货'),m=>m.delta)],['净销售额',yuan(P.sum(sales,m=>m.amount))]])+
    paged(['操作时间','类型','商品 / 批次','关联单号','变动','批次结存','收支金额','经办人','备注'],moves.map(m=>[
    renderTime(m.time),label(m.type,m.delta>0?'approved':m.type==='销售'?'':'pending'),
    esc(P.itemOf(db,m.sku)?.name||m.sku)+'<small class="sub">'+esc(P.lotOf(db,m.lot)?.batch||'缺失批次')+'</small>',
    (m.ref.startsWith('S')?btn('receipt',m.ref,'','link',m.ref):btn('count',m.ref,'','link',m.lot))+'<small class="sub">'+esc(m.id)+'</small>','<b>'+signed(m.delta)+'</b>',m.balance,m.amount?yuan(m.amount):'—',m.user,Inspection.movement(m)+'<span class="clip" title="'+esc(m.note)+'">'+esc(m.note)+'</span>'
  ]));
}
function account(){
  dialog('切换经办人',`<p class="muted">模拟岗位交接，无需登录。切换后新操作记在对应经办人名下。</p>
    ${P.people.map((p,i)=>`<button type="button" data-act="user" data-key="${p}" class="person"><i>${p[0]}</i>${p}<span>${['票务员','复核员','店员'][i]}</span>${user===p?icon('tick'):''}</button>`).join('')}`);
}
function help(){
  dialog('使用说明',`<h3>票务汇总与交接</h3>
   <p>在「导入票务」选择平台，填入合成示例或上传 CSV。确认映射后，系统只接收可用行。同平台订单号忽略英文大小写，内容相同跳过，内容不同标记冲突，不覆盖旧单。</p>
   <p>在台账勾选订单，或按筛选批量提交。到「复核交接」切换经办人，通过后在「已复核」导出二次使用表。退款后版本增加，原售票日净额同步减少，需重新交接。</p>
   <h3>商品与效期</h3><p>「批次库存」可进货、盘点。商品收银时先扣更早到期的批次，同日按入库先后，无效期商品排在最后。到期当天仍可售，余 0–7 天预警，过期禁售。退货从小票选择原批次。</p>
   <h3>退货隔离与验收</h3><p>确认可直接回库才点「完好退货」。状态不明点「退货待检」，按原号登记，实物移至隔离区。另一人从收银或库存页点「去验收」，分填放行与报损。验收没有收支，待检件不可另报损。盘点须分开计数。点「试一笔」可随时复位演练。</p>
   <h3>规则与数据边界</h3><p>内置数据均为合成示例。字段识别、重复判定、库存推荐与预警均按本地规则计算，未接入大模型、平台接口、支付或真实身份校验。保存范围为本浏览器当前站点，请单窗口操作。</p>
   ${btn('seedDay','查看示例日期 '+db.day,'date','outline')}`);
}
function switchDay(value){
  if(!value)return render();
  const v=P.dateOf(value);P.requireThat(v<=P.today(),'不能选择未来日期');
  day=v;resetFilters();render();
}
const actions={
 corrections:()=>CorrectionUI.start(),correctionSource:id=>CorrectionUI.source(id),
 holdReturn:id=>beginReturn(id,true),inspectGoods:()=>Inspection.queue(),inspectItem:id=>Inspection.detail(id),
 inspectLab:()=>Inspection.lab(),
 desk:k=>nav(k),
 outstanding:()=>{nav('check','history');state='todo';render();},
 peek:Desk.peek,
 exact:()=>{
   const exact=orders().filter(o=>o.code.toUpperCase()===q.trim().toUpperCase());
   if(!exact.length)return;
   scopeIds=new Set(exact.map(o=>o.id));clearSelection();pg=1;render();
   $('.orderCode')?.focus({preventScroll:true});
 },
 toggleNav:()=>document.body.classList.toggle(matchMedia('(max-width: 960px)').matches?'openNav':'collapsed'),
 nav:k=>nav(k),tab:k=>nav(page,k),page:k=>{pg+=+k;updateList();},close:()=>modal.close(),
 stepDay:k=>switchDay(P.shift(day,+k)),seedDay:()=>{modal.close();day=db.day;nav('ticket');},
 help,account,user:k=>{user=k;modal.close();render();notify('当前经办人已切换为 '+user);},
 reset:()=>dialog('重置合成示例',note('将清除本应用的订单、商品、库存、操作记录和购物车，重新生成今天的合成数据。此操作无法撤销，请先导出需要保留的表格。','warn'),
   '确认重置',()=>{commit(d=>{for(const k of Object.keys(d))delete d[k];Object.assign(d,P.seed());},true);day=db.day;user=P.people[0];cart={};modal.close();nav('ticket');notify('已恢复合成示例');},'','取消',true),
 detail:openDetails,refund:openRefund,submit:()=>reviewAction('submit'),approve:()=>reviewAction('approve'),reject:()=>reviewAction('reject'),handover:()=>reviewAction('handover'),
 verify:verifyDialog,inspect:id=>showSheet(P.inspectSheet(db,id)),locate,backWork,resolveOrder,ack:ackDialog,reference:referenceFile,
 history:()=>{modal.close();nav('check','history');},
 reuse:id=>download('核验覆盖表_'+id,P.reuseRows(db,id)),
 ticketExport,drill:p=>{channel=p;tab='list';pg=1;clearSelection();render();},
 import:startImport,backImport:importInput,sample:fillSample,
 issue:showIssue,exportIssues,
 undated:()=>{state='undated';pg=1;render();},
 exportRefunds:()=>{
   const {list}=refundView();
   P.requireThat(list.length,'当前筛选没有记录');
   download(state==='undated'?'退款未归日累计':'退款登记_'+(state||'全部登记日'),P.refundRows(list));
 },
 template:()=>download(P.platforms[imp.index]+'_模板',[P.templates[imp.index]]),
 exceptions:()=>download('导入异常',[['源行','原因',...imp.rows[0]],...previewData().filter(x=>x.kind!=='ok').map(x=>[x.row,x.reason,...x.raw])]),
 basket:()=>$('#basket').scrollIntoView({block:'start'}),
 add:k=>changeCart(k,Number(cart[k]||0)+1),minus:k=>changeCart(k,cart[k]-1),removeItem:k=>changeCart(k,0),clear:()=>{cart={};checkoutKey=null;render();},checkout,receipt,receipts,return:beginReturn,receive:intake,count:countStock,
 exportReceipt:id=>download('小票明细_'+id,P.receiptRows(db,id)),
 traceReceipt,loss,resumeCount:()=>countStock(countDraft.id,countDraft.values),
 traceExport:id=>download('批次明细_'+id,P.traceRows(db,id)),
 exportStock:()=>{
   const audit=P.auditStock(db),list=filteredLots(audit);P.requireThat(list.length,'暂无可导出的库存');
   download('批次库存_'+P.today(),[['商品编码','名称','批次','供货方','入库日','效期','状态','进价(元)','售价(元)','账面库存','可售','流水复算','账面减流水','流水核对','含隔离待检'],...list.map(l=>{
     const a=audit.lots.get(l.id);
     return [l.sku,P.itemOf(db,l.sku).name,l.batch,l.supplier,l.day,l.expiry,P.life(l).label,P.decimal(l.cost),P.decimal(P.itemOf(db,l.sku).price),l.stock,P.sellable(a),a.ledger,a.diff,a.issues.join(' / ')||'一致',a.held];
   })]);
 },
 shiftToday:()=>{setShiftDay(P.today());render();},
 exportShift:()=>{
   const report=P.shiftReport(db,shiftStart,shiftEnd,state);
   P.requireThat(report.list.length,'当前时段无收银记录');
   download('收银对账_'+shiftStart.slice(0,10)+'_'+shiftEnd.slice(0,10),P.shiftRows(report));
 },
 exportMoves:()=>{
   const list=filteredMoves();P.requireThat(list.length,'暂无可导出的流水');
   download('进销存流水_'+P.today(),[['流水号','时间','类型','商品编码','名称','批次','关联单号','变动','结存','收支(元)','经办人','备注','业务流水号'],...list.map(m=>[m.id,m.time,m.type,m.sku,P.itemOf(db,m.sku)?.name,P.lotOf(db,m.lot)?.batch,m.ref,m.delta,m.balance,m.amount/100,m.user,m.note,m.key||''])]);
 }
};
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');if(!el?.isConnected||el.disabled)return;
  const fromProduct=el.closest('.products');
  try{
    actions[el.dataset.act](el.dataset.key);
    if(!e.detail&&fromProduct&&!el.isConnected){
      const target=$$('.products button').find(b=>b.dataset.key===el.dataset.key);
      target?.focus({preventScroll:true});
    }
  }catch(err){fail(err);}
});
function filter(){clearSelection();pg=1;updateList();}
document.addEventListener('input',e=>{
  if(e.target.id==='shiftStart'){shiftStart=e.target.value;filter();}
  if(e.target.id==='shiftEnd'){shiftEnd=e.target.value;filter();}
  if(e.target.id==='search'){q=e.target.value;filter();}
  if(e.target.dataset.count)refreshCart();
});
document.addEventListener('change',e=>{
  const el=e.target;
  try{
    if(el.id==='day')switchDay(el.value);
    if(el.id==='workMatch'){
      workMatch=el.value;
      $('#search').placeholder=workHints[workMatch];
      $('#search').setAttribute('aria-label',workHints[workMatch]);
      filter();
    }
    if(el.id==='state'){state=el.value;filter();}
    if(el.id==='channel'){channel=el.value;filter();}
    if(el.id==='markAll'){
      manualSelection=true;
      $$('[data-order]').forEach(c=>{c.checked=el.checked;if(c.checked)selected.add(c.dataset.order);else selected.delete(c.dataset.order);});
      refreshSelection();
    }
    if(el.dataset.order){
      manualSelection=true;
      if(el.checked)selected.add(el.dataset.order);else selected.delete(el.dataset.order);
      refreshSelection();
      Desk.syncPreview(el.checked?el.dataset.order:$('.orderRows [data-order]:checked')?.dataset.order);
    }
    if(el.dataset.count)refreshCart();
  }catch(err){fail(err);}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('openNav');});
$('#outdated').oncancel=e=>e.preventDefault();
$('#refreshData').onclick=()=>location.reload();
let deviceDay=P.today(),dayTimer;
function checkEnvironment(){
  try{ensureFresh();}catch(e){fail(e);return;}
  clearTimeout(dayTimer);
  const current=new Date(),midnight=new Date(current);
  midnight.setHours(24,0,0,0);
  dayTimer=setTimeout(checkEnvironment,Math.max(50,midnight-current+25));
  if(P.today(current)===deviceDay)return;
  deviceDay=P.today(current);
  // 保留查询的票务日期；只重算依赖设备日历的库存与收银提示。
  render();
  const handoff=$('yl-handoff')?.shadowRoot;
  if(handoff?.querySelector('dialog[open]'))handoff.querySelector('#refresh')?.click();
  if(modal.open && ['pos','box','ledger'].includes(page)){
    const body=$('.dialogBody');
    $('#dateNotice')?.remove();
    body.insertAdjacentHTML('afterbegin','<div id="dateNotice">'+note('收银日已变为 '+deviceDay+'，请关闭后重新核对批次与效期。','warn')+'</div>');
    body.scrollTop=0;
    const confirm=$('#dlg [type=submit]');
    if(confirm)confirm.disabled=true;
  }
  notify('已按 '+deviceDay+' 更新库存效期');
}
window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)checkEnvironment();});
window.addEventListener('focus',checkEnvironment);
window.addEventListener('pageshow',checkEnvironment);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkEnvironment();});
checkEnvironment();
render();

;window.ylHandoff("13 · 票务与商品库存", (add) => {
  ensureFresh()
  const index=P.sheetIndex(db)
  for(const g of db.issues||[]){
    const unresolved=g.skipped.filter(x=>pendingIssue({x}))
    if(unresolved.length)add('第25行 · 问题行',g.platform+' · '+g.batch,
      g.file+' · '+unresolved.length+' 条待核，首条第 '+unresolved[0].row+' 行 '+(unresolved[0].code||'无单号')+' · '+unresolved[0].reason,
      '票务汇总 → 问题行，按批号核对。未经确认不改原账。',2)
  }
  for(const r of db.exports) {
    const v=P.inspectSheet(db,r.id,index)
    if(!v.changed || v.ack)continue
    add('第25行 · 换版',r.id+' · '+r.receiver,
      `${v.changed} 笔旧版失效 · 原表 ${P.decimal(r.net)} 元 · 台账 ${P.decimal(v.current.net)} 元`,
      v.complete?'在交接记录下载整表换版，线下确认后登记回执。':'暂停原表复用，在交接记录核对并完成复核与交接。',1)
  }
  for(const o of db.orders) {
    if(o.state==='approved'&&o.handed===o.version) continue
    const stale=o.handed!=null&&o.handed!==o.version
    const action={draft:'提交复核。',pending:'由另一位经办人复核。',rejected:'核对退回原因并重提。',approved:'导出二次使用表并登记接收方。'}
    add('第25行 · 票单',`${o.platform} · ${o.code} · V${o.version}`,
      `${P.states[o.state]}，净 ${o.qty-o.rq} 张，净额 ${P.decimal(o.amount-o.ra)} 元 · 售票日 ${o.day} · ${o.source.batch} · ${o.source.file} 第 ${o.source.row} 行`+
      (o.submitter?' · 提交人 '+o.submitter:''),
      (stale?'已交接 V'+o.handed+' 失效，提醒接收方换版。':'')+action[o.state],stale||o.state==='rejected'?1:2)
  }
  // 票单可以回看历史日期，库存效期始终与收银页使用同一天。
  const audit=P.auditStock(db)
  for(const {source:s,decision} of audit.inspections.values())if(!decision){
    const lot=P.lotOf(db,s.lot)
    add('第26行 · 退货待检',lot.batch+' · '+s.key,s.ref+' · '+s.id+' · 隔离 '+s.delta+' 件 · 退货人 '+s.user,
      '保持隔离。另一人从「批次库存 → 退货验收」核实放行或报损，勿重复退款。',1)
  }
  for(const a of audit.flagged)add('第26行 · 流水',a.lot.sku+' · '+a.lot.batch,a.issues.join(' / '),'暂停变动，在批次库存核对流水与小票。',1)
  for(const ref of audit.orphans)add('第26行 · 流水',ref,'单据无法关联批次','请核查原始记录。',1)
  const today=P.today()
  for(const lot of db.lots.filter(x=>x.stock>0)) {
    const life=P.life(lot,today)
    if(life.kind==='normal' && lot.expiry) continue
    add('第26行 · 效期',`${lot.sku} · ${lot.batch}`,`截至 ${today} 在库 ${lot.stock} · ${lot.expiry||'未列效期'} · ${life.label}`,
      !lot.expiry?'确认是否适用效期管理。':life.kind==='expired'?'隔离并盘点该批次，禁止销售。':'优先复核在架数量和下架时间。',life.days<=0?1:2)
  }
})
