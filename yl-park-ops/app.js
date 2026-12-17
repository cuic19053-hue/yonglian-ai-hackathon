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
function commit(change,allowReset=false) {
  if(storage==='broken'&&!allowReset)throw Error('本地数据格式异常，未覆盖。可重置示例恢复使用。');
  if(storage==='local' && localStorage.getItem(KEY)!==raw)throw Error('其他窗口已更新，请刷新后重试');
  const next=structuredClone(db),result=change(next);
  if(storage!=='memory'){
    const data=JSON.stringify(next);
    try {localStorage.setItem(KEY,data);}catch{throw Error('本机存储不足，操作未保存，请先导出并清理空间');}
    raw=data;storage='local';
  }
  db=next;
  return result;
}
function resetFilters(){q='';state='';channel='';pg=1;selected.clear();}
function nav(to,view=to==='check'?'pending':'list') {
  page=to;tab=view;resetFilters();document.body.classList.remove('openNav');render();window.scrollTo(0,0);
}
function finish(text){modal.close();selected.clear();render();notify(text);}
function dialog(title,content,ok='',fn=null,width='',cancel='取消',danger=false){
  confirmFn=fn;
  modal.className=width;
  modal.innerHTML=`<form id="dlg"><div class="dialogHead"><h2 id="dialogTitle">${esc(title)}</h2>${ibtn('close','close','关闭')}</div>
  <div class="dialogBody">${content}</div><div id="err" role="alert" hidden></div>
  ${ok?`<div class="dialogFoot">${btn('close',cancel)}<button type="submit" class="${danger?'danger':'primary'}">${esc(ok)}</button></div>`:''}</form>`;
  if(!modal.open)modal.showModal();
  modal.querySelector('.dialogBody').scrollTop=0;
}
modal.addEventListener('close',()=>{if(!modal.open){modal.replaceChildren();confirmFn=null;imp=null;}});
modal.addEventListener('submit',e=>{
  e.preventDefault();
  try {if(confirmFn)confirmFn(Object.fromEntries(new FormData(e.target)));} catch(err){fail(err);}
});
function download(name,rows) {
  const href=URL.createObjectURL(new Blob([P.csv(rows)],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=href;link.download='永联景区_'+name+'.csv';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}
const dayPicker=()=>`<div class="dateControl">${ibtn('stepDay','prev','前一天','-1',day<='1900-01-01')}<label>${icon('date',16)}${esc(day)}<input aria-label="售票日期" id="day" type="date" value="${day}" min="1900-01-01" max="${P.today()}"></label>${ibtn('stepDay','next','后一天','1',day>=P.today())}</div>`;
const heading=(actions='',dates=false)=>`<div class="heading"><div><h1>${pages[page]}</h1>${dates?dayPicker():''}</div><div class="actions">${actions}</div></div>`;
const search=placeholder=>`<label class="search">${icon('search',17)}<input id="search" type="search" value="${esc(q)}" aria-label="${placeholder}" placeholder="${placeholder}"></label>`;
const tabs=items=>`<div class="tabs">${items.map(([id,text])=>btn('tab',text,'',tab===id?'active':'',id)).join('')}</div>`;
const has=(...parts)=>parts.join(' ').toLowerCase().includes(q.trim().toLowerCase());
function paged(headers,rows,cls='') {
  const max=Math.max(1,Math.ceil(rows.length/limit));
  pg=Math.min(max,Math.max(1,pg));
  return table(headers,rows.slice((pg-1)*limit,pg*limit),cls)+`<div class="pager"><span>共 ${rows.length} 条记录</span><div>${ibtn('page','prev','上一页',-1,pg===1)}<b>${pg}</b> / ${max}${ibtn('page','next','下一页',1,pg===max)}</div></div>`;
}
function render() {
  const pending=db.orders.filter(o=>o.state==='pending').length, alarms=db.lots.filter(l=>l.stock&&P.life(l).days<=7).length;
  const navItem=k=>`<button data-act="nav" data-key="${k}" class="${k===page?'current':''}">${icon(k,20)}${pages[k]}${k==='check'&&pending?`<small>${pending}</small>`:k==='box'&&alarms?`<i class="alertDot" title="${alarms} 个效期预警"></i>`:''}</button>`;
  $('#sidebar').innerHTML=`<div class="brand">${logo}<div><strong>永联景区</strong><span>运营工作台</span></div></div>
    <nav><p>票务管理</p>${navItem('ticket')}${navItem('check')}<p>商品管理</p>${navItem('pos')}${navItem('box')}${navItem('ledger')}</nav>
    <div class="sideBottom">${landscape}${btn('help','使用说明','help')}${btn('reset','重置示例','reset')}</div>`;
  $('#bar').innerHTML=`<div>${ibtn('toggleNav','panel','展开或收起导航')}<span class="divider"></span><span class="crumb">工作台 ${icon('next',14)}</span><b>${pages[page]}</b></div>
    <div><span class="saved">${icon('save',16)}${storage==='local'?'已保存至本机':'临时模式'}</span><span class="synthetic">合成数据</span>
    <span class="divider"></span><button data-act="account" class="account" title="切换经办人"><span>${user[0]}</span>${user}${icon('down',14)}</button></div>`;
  const isTickets=page==='ticket'||page==='check';
  const warning=storage==='local'?'':note(storage==='memory'?'当前浏览器无法持久保存，刷新后数据将丢失。':'已存数据格式异常，当前仅展示示例。请重置示例后继续。','warn');
  $('#main').innerHTML=warning+(isTickets?ticketPage():page==='pos'?posPage():page==='box'?inventoryPage():ledgerPage());
  updateList();
}
function updateList(){
  if(!$('#results'))return;
  $('#results').innerHTML=page==='pos'?products():page==='box'?lotsList():page==='ledger'?movements():orderList();
  if($('#batch'))refreshSelection();
}
function orders() {
  return db.orders.filter(o=>o.day===day && (!channel||o.platform===channel)&&(!state||o.state===state)
    && has(o.code,o.ticket,o.source.batch,o.source.file) && (page==='ticket'||o.state===tab));
}
function banner(list) {
  const s=P.summary(list);
  return `<section class="banner"><div><span>净票款（元）</span><strong><small>¥</small>${yuan(s.net).slice(1)}</strong><em>原票款 ${yuan(s.amount)}</em></div>
   <div><span>净售票数</span><strong>${s.sold}<small> 张</small></strong><em>共售 ${s.qty} 张</em></div>
   <div><span>退款金额（元）</span><strong><small>¥</small>${yuan(s.ra).slice(1)}</strong><em>已退 ${s.rq} 张</em></div></section>`;
}
function ticketPage() {
  const list=db.orders.filter(o=>o.day===day);
  const isTicket=page==='ticket',history=tab==='history';
  const bar=isTicket?btn('ticketExport','导出表格','download','', '', !orders().length)+btn('import','导入票务','upload','primary'):
    btn('account','切换经办人','reset');
  const tabBar=isTicket?tabs([['list','订单明细'],['group','渠道汇总']]):tabs([['pending','待复核 '+list.filter(o=>o.state==='pending').length],['approved','已复核'],['rejected','已退回'],['history','交接记录']]);
  const hint=isTicket?'':note(history?'保留历次交接快照，可重新下载。交接后发生退款，须再次复核并以最新版本为准。':tab==='pending'?`当前复核人 <b>${user}</b>。提交人与复核人须不同，可从右上角切换经办人。侧栏显示所有日期待复核总数。`:tab==='approved'?'勾选订单或按当前筛选导出二次使用表。交接后若再退款，旧表需更新。':'可在订单详情查看退回原因，回到票务汇总重新提交。');
  return heading(bar,!history)+ (isTicket?banner(list):hint)+`
  <section class="paper">
  <div class="tabBar">${tabBar}<div id="batch"></div></div>
  ${history?'':`<div class="tools"><div>${search('搜索订单号、票种或导入批号')}${select('channel',[['','全部平台'],...P.platforms],channel,'来源平台')}
  ${isTicket?select('state',[['','全部状态'],...Object.entries(P.states)],state,'复核状态'):''}</div>
  <span id="matched"></span></div>`}
  <div id="results"></div></section>${isTicket?'<p class="footnote">按售票日统计全部平台，退款冲减原售票日。筛选条件仅影响下方台账和导出范围。</p>':''}`;
}
const eligible=o=>page==='ticket'?draft(o):['pending','approved'].includes(tab);
const chosen=()=>orders().filter(o=>eligible(o)&&(!selected.size||selected.has(o.id)));
function refreshSelection(){
  const count=chosen().length;
  const info=selected.size?`<span class="muted">已选 ${count} 笔</span>`:'';
  $('#batch').innerHTML=info+(page==='ticket'&&tab==='list'?btn('submit','提交复核'+(count?' ('+count+')':''),'send','outline','',!count):
    tab==='pending'?btn('reject','退回','','','',!count)+btn('approve','通过复核','tick','primary','',!count):tab==='approved'?btn('handover','导出二次使用表','download','primary','',!count):'');
  const checks=$$('[data-order]');
  if($('#markAll')){
    const marked=checks.filter(c=>c.checked).length;
    $('#markAll').checked=marked>0&&marked===checks.length;$('#markAll').indeterminate=marked>0&&marked<checks.length;
    $('#markAll').disabled=!checks.length;
  }
  if($('#matched')) $('#matched').textContent='共 '+orders().length+' 笔订单';
  if(page==='ticket')$('[data-act="ticketExport"]').disabled=!orders().length;
}
function orderList() {
  if(tab==='history') {
    const versions=new Map(db.orders.map(o=>[JSON.stringify([o.platform,o.code]),o.version]));
    return paged(['交接单号','导出时间','交接人','接收方','订单数','净票款','版本核对','操作'],db.exports.map(r=>{
      const stale=r.rows.filter(row=>versions.get(JSON.stringify([row[1],row[2]]))!==row[13]).length;
      return [r.id,esc(r.time),r.user,esc(r.receiver),r.count,yuan(r.net),stale?label(stale+' 笔有更新','rejected'):label('无变化','approved'),btn('again','下载原表','','link',r.id)];
    }));
  }
  const list=orders();
  if(tab==='group'){
    const grouped=P.groupRows(list);
    if(grouped.length)grouped.push({platform:'合计',...P.summary(list)});
    return table(['来源平台','订单数','售票张数','退票张数','净售票数','原票款','退款金额','净票款','操作'],grouped.map(s=>[s.platform==='合计'?'<b>合计</b>':platform(s.platform),s.count,s.qty,s.rq,'<b>'+s.sold+'</b>',yuan(s.amount),yuan(s.ra),'<b>'+yuan(s.net)+'</b>',s.platform==='合计'?'':btn('drill','查看明细','','link',s.platform)]));
  }
  const extra=page==='check', canCheck=tab!=='rejected';
  const headers=[...(canCheck?['<input id="markAll" type="checkbox" aria-label="选择本页可操作订单">']:[]),'来源平台','平台订单号','票种','净票数','净票款',extra?'提交人':'复核状态',...(extra?['状态']:[]),'操作'];
  const rows=list.map(o=>[
    ...(canCheck?[`<input type="checkbox" aria-label="选择 ${esc(o.code)}" ${eligible(o)?'data-order="'+o.id+'"':'disabled'} ${selected.has(o.id)?'checked':''}>`]:[]),
    platform(o.platform),btn('detail',o.code,'','code',o.id),esc(o.ticket),`${o.qty-o.rq} 张`,
    `<b>${yuan(o.amount-o.ra)}</b> ${o.rq?label(o.qty===o.rq?'全退':'部分退','refund'):''}`,
    ...(extra?[esc(o.submitter)]:[]),label(o.handed===o.version?'已交接':P.states[o.state],o.state),
    `<div class="inline">${btn('detail','详情','','link',o.id)}${extra?'':btn('refund','退款','','link',o.id,o.rq===o.qty)}</div>`
  ]);
  return paged(headers,rows,canCheck?'tickets'+(extra?' reviewRows':''):'');
}
function openDetails(id) {
  const o=P.orderOf(db,id), s=o.source;
  dialog('订单详情 · '+o.code,`
   <div class="between">${platform(o.platform)}${label(P.states[o.state],o.state)}</div>
   ${pairs([['售票日期',o.day],['票种',o.ticket],['原订单',o.qty+' 张 / '+yuan(o.amount)],['累计退款',o.rq+' 张 / '+yuan(o.ra)],['净收入',(o.qty-o.rq)+' 张 / '+yuan(o.amount-o.ra)],['当前版本','v'+o.version]])}
   <h3>原始数据</h3><p class="muted">${esc(s.file)} · ${s.batch} · 第 ${s.row} 行</p>
   ${table(['来源列名','原始值','映射字段'],s.header.map((h,i)=>[esc(h),esc(s.raw[i]),P.fields[s.mapping.indexOf(i)]||'未使用']),'compact')}
   <h3>操作记录</h3><div class="timeline">${o.log.slice().reverse().map(l=>`<div><b>${l.action} · ${l.user}</b><time>${esc(l.time)}</time><p>${esc(l.note)}</p></div>`).join('')}</div>
  `,o.rq<o.qty?'办理退款':'关闭',()=>o.rq<o.qty?openRefund(id):modal.close(),'','返回');
}
function openRefund(id) {
  const o=P.orderOf(db,id), left=o.qty-o.rq,remain=o.amount-o.ra;
  dialog('办理票务退款',`<h3>${esc(o.code)} · ${esc(o.ticket)}</h3>
   <p>可退 ${left} 张，剩余票款 <b>${yuan(remain)}</b></p>
   ${note('金额按剩余票款均摊预填，可按平台实际金额调整。确认后订单回到未提交，须重新复核。'+(o.handed?'请同步通知此前接收方更新交接表。':''),'warn')}
   <div class="grid">${input('qty','本次退票张数',1,qtyAttr+' id="refundQty"')}${input('amount','本次退款金额（元）',P.decimal(Math.round(remain/left)),priceAttr+' id="refundAmount"')}</div>
   ${reason('退款原因')}`, '确认登记退款',f=>{
     commit(d=>P.refund(d,id,f.qty,f.amount,f.reason,user));finish('退款已登记，订单需重新提交复核');
   });
  $('#refundQty').max=left;
  $('#refundQty').oninput=e=>$('#refundAmount').value=P.decimal(Math.round(remain*e.target.value/left));
}
function reviewAction(action) {
  const list=chosen(),s=P.summary(list), ids=list.map(o=>o.id);
  const title={submit:'提交复核',approve:'通过复核',reject:'退回订单',handover:'导出二次使用表'}[action];
  const isExport=action==='handover', own=['approve','reject'].includes(action)&&list.some(o=>o.submitter===user);
  const scope=selected.size?'已勾选订单':'当前筛选下全部可操作订单（含其他页）';
  const form=`${note(scope+'，共 <b>'+s.count+' 笔</b>，净售 '+s.sold+' 张，净票款 <b>'+yuan(s.net)+'</b>。')}
   <p>经办人 <b>${user}</b>　售票日 ${day}</p>
   ${table(['平台订单号','票种','净票款','提交人'],list.map(o=>[esc(o.code),esc(o.ticket),yuan(o.amount-o.ra),esc(o.submitter||'—')]),'compact short')}
   ${own?note('包含本人提交的订单，请切换经办人或只勾选他人提交的订单。','warn'):''}
   ${action==='reject'?reason('退回原因'):isExport?input('receiver','交接给','财务组','required maxlength="40"')+note('导出已复核订单的来源、票种、退款及净额等字段，按平台和订单号覆盖使用。已交接 '+list.filter(o=>o.handed===o.version).length+' 笔，重复导出请勿累加。'):input('note',action==='submit'?'交班备注（选填）':'复核说明（选填）','','maxlength="100"')}`;
  dialog(title,form,own?'切换经办人':isExport?'确认交接并下载 CSV':'确认'+title,f=>{
    if(own){account();return;}
    if(isExport){
      const record=commit(d=>P.handover(d,ids,user,f.receiver));
      download('二次使用表_'+record.id,P.handoverRows(record));
      finish('已生成交接记录 '+record.id+'，可随时重新下载');
    } else {
      commit(d=>P.review(d,ids,action,user,f.reason||f.note));
      finish(s.count+' 笔订单已'+title);
    }
  });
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
      const added=commit(d=>P.importRows(d,P.platforms[imp.index],imp.rows,imp.map,user,imp.file));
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
    submit.textContent='确认导入 '+ok.length+' 笔';submit.disabled=!ok.length;
  }catch(e){fail(e);}
}
function posPage(){
  const lines=Object.entries(cart);
  const amount=P.sum(lines,([sku,n])=>P.itemOf(db,sku).price*n);
  return heading(btn('receipts','小票与退货','history'))+`
  <div class="posLayout"><section class="paper catalog"><div class="between">${search('搜索商品名或编码')}<span class="muted">点击商品加入</span></div>
  <div id="results"></div></section>
  <section class="paper cart" id="basket"><div class="between"><h2>${icon('cart',21)} 收银单</h2>${btn('clear','清空','','link','',!lines.length)}</div>
  <div class="basket">${lines.map(([sku,n])=>{
    const item=P.itemOf(db,sku);
    return `<div class="cartRow"><div class="between"><b>${esc(item.name)}</b><b>${yuan(item.price*n)}</b></div>
    <div class="between"><small>${yuan(item.price)} / 件</small><div class="counter">${ibtn('minus','minus','减少一件',sku)}
    <input aria-label="${esc(item.name)}数量" type="number" min="1" max="99999" value="${n}" data-count="${sku}">${ibtn('add','plus','增加一件',sku)}</div></div></div>`;
  }).join('')||empty('点击商品开始收银')}</div>
  ${note('自动优先扣减近效期批次，已过期库存不可售。')}
  <div class="between total"><span>应收 · ${P.sum(lines,x=>x[1])} 件</span><strong>${yuan(amount)}</strong></div>
  ${btn('checkout','去结算','cart','primary large','',!lines.length)}</section></div>
  ${lines.length?btn('basket','查看收银单 · '+yuan(amount),'cart','primary floatCart'):''}`;
}
function products(){
  const list=db.items.filter(i=>has(i.sku,i.name));
  return list.length?`<div class="products">${list.map(i=>{
    const stock=P.stockOf(db,i.sku),near=P.available(db,i.sku)[0],urgent=near&&P.life(near).kind==='near';
    return `<button data-act="add" data-key="${i.sku}" ${stock?'':'disabled'}>
      <span class="art ${i.art}">${productArt(i.art)}${urgent?label(P.life(near).label,'pending'):''}</span><strong>${esc(i.name)}</strong>
      <small>${i.sku} · 可售 ${stock} 件</small><div class="between"><b>${yuan(i.price)}</b>${icon('plus')}</div></button>`;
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
function checkout(){
  const {lines,amount}=P.planSale(db,cart);
  dialog('结算与扣库',`<div class="between"><b>应收金额</b><strong class="big">${yuan(amount)}</strong></div>
    <h3>扣减批次</h3>${table(['商品','批次','到期日','数量','小计'],lines.map(l=>{
      const batch=P.lotOf(db,l.lot);
      return [esc(P.itemOf(db,l.sku).name),esc(batch.batch),batch.expiry||'无效期',l.qty,yuan(l.qty*l.price)];
    }),'compact')}
    <label>收款方式${select('method',['扫码','现金','银行卡'],'扫码','收款方式')}</label>
    <div id="cashBox" hidden>${input('cash','实收现金（元）',P.decimal(amount),'type="number" min="0" step="0.01" id="cash"')}<b id="change">找零 ¥0.00</b></div>
    ${note('本地模拟收款。核对批次与金额后确认，系统会立即扣减库存并生成小票。')}`,'确认收款并扣库',f=>{
      const sale=commit(d=>{
        P.requireThat(JSON.stringify(P.planSale(d,cart).lines)===JSON.stringify(lines),'批次已变化，请重新结算');
        return P.sell(d,cart,user,f.method,f.cash);
      });
      cart={};render();receipt(sale.id);notify('收款成功，库存已扣减');
    },'medium');
  $('#method').onchange=e=>$('#cashBox').hidden=e.target.value!=='现金';
  $('#cash').oninput=e=>{const n=Math.round(+e.target.value*100)-amount;$('#change').textContent=n>=0?'找零 '+yuan(n):'还差 '+yuan(-n);};
}
const returned=sale=>P.sum(sale.lines,l=>l.price*l.returned);
function receipts(){
  dialog('小票与退货',`<input type="search" id="billSearch" placeholder="输入小票号或商品名称" aria-label="查找小票"><div id="bills"></div>`,'',null,'medium');
  const list=()=>{
    const text=$('#billSearch').value.toLowerCase().trim();
    $('#bills').innerHTML=table(['小票号','收款时间','方式','实收净额','操作'],db.sales.filter(s=>[s.id,...s.lines.map(l=>P.itemOf(db,l.sku).name)].join(' ').toLowerCase().includes(text)).map(s=>[s.id,renderTime(s.time),s.method,yuan(s.amount-returned(s)),btn('receipt','详情与退货','','link',s.id)]),'compact');
  };
  $('#billSearch').oninput=list;list();
}
function receipt(id){
  const s=db.sales.find(x=>x.id===id);
  dialog('收银小票 · '+id,`
    ${pairs([['经办人',s.user],['时间',s.time],['收款方式',s.method],['订单总额',yuan(s.amount)],...(s.method==='现金'?[['实收现金',yuan(s.cash)],['找零',yuan(s.cash-s.amount)]]:[]),['已退',yuan(returned(s))],['净收款',yuan(s.amount-returned(s))]])}
    ${table(['商品','批次','单价','售出','已退','操作'],s.lines.map((l,i)=>[esc(P.itemOf(db,l.sku).name),esc(P.lotOf(db,l.lot).batch),yuan(l.price),l.qty,l.returned,btn('return',l.qty===l.returned?'已退完':'退货','','link',id+'|'+i,l.qty===l.returned)]),'compact')}
    <div class="between">${btn('receipts','全部小票','prev','link')}${btn('close','完成','','primary')}</div>`,'',null,'medium');
}
function beginReturn(key){
  const [id,index]=key.split('|'),s=db.sales.find(x=>x.id===id),line=s.lines[index],lot=P.lotOf(db,line.lot);
  dialog('原批次退货',`<h3>${esc(P.itemOf(db,line.sku).name)} · ${esc(lot.batch)}</h3>
    <p>小票 ${id}，可退 ${line.qty-line.returned} 件，单价 ${yuan(line.price)}</p>
    ${note(P.life(lot).kind==='expired'?'该批次已过期，退回后仍禁止销售。':'请核对商品与批次，确认可回库。本操作只登记退款与库存变化。','warn')}
    ${input('qty','退货数量',1,qtyAttr+' id="retQty"')}${reason('退货说明')}
    <b id="retTotal">应退 ${yuan(line.price)}</b>`,'确认退货回库',f=>{
      const value=commit(d=>P.returnGoods(d,id,index,f.qty,f.reason,user));
      render();receipt(id);notify('已退 '+yuan(value)+' 并回补原批次');
    });
  $('#retQty').max=line.qty-line.returned;
  $('#retQty').oninput=e=>$('#retTotal').textContent='应退 '+yuan(line.price*e.target.value);
}
function metrics(data){
  return `<section class="paper metrics">${data.map(([name,value,kind])=>`<div><span>${name}</span><strong class="${kind||''}">${value}</strong></div>`).join('')}</section>`;
}
function inventoryPage(){
  const live=db.lots.filter(l=>l.stock>0), near=live.filter(l=>P.life(l).kind==='near'), exp=live.filter(l=>P.life(l).kind==='expired');
  const qty=list=>P.sum(list,l=>l.stock);
  return heading(btn('exportStock','导出库存','download')+btn('receive','批次进货','plus','primary'))+
    metrics([['商品种类',db.items.length],['可售库存（件）',qty(live)-qty(exp)],['临期 0–7 天（件）',qty(near),'orange'],['已过期锁定（件）',qty(exp),'red']])+
    `<section class="paper"><div class="tabBar">${tabs([['list','全部批次'],['near','临期 '+near.length],['expired','已过期 '+exp.length],['zero','已售罄']])}</div>
    <div class="tools">${search('搜索商品名、编码或批次')}<span class="muted">按到期日升序 · 过期禁售</span></div><div id="results"></div></section>`;
}
function filteredLots(){
  return db.lots.filter(l=>has(l.sku,l.batch,P.itemOf(db,l.sku).name,l.supplier)&&
    (tab==='list'||(tab==='zero'?!l.stock:l.stock>0&&P.life(l).kind===tab))).sort((a,b)=>P.life(a).days-P.life(b).days);
}
function lotsList(){
  return paged(['商品','批次号','进价 / 售价','账面库存','可售','到期日','效期状态','操作'],filteredLots().map(l=>{
    const i=P.itemOf(db,l.sku), life=P.life(l);
    return [`<b>${esc(i.name)}</b><small class="sub">${esc(l.sku)}</small>`,esc(l.batch),yuan(l.cost)+' / '+yuan(i.price),l.stock,life.days<0?0:l.stock,l.expiry||'—',label(life.label,life.kind==='expired'?'rejected':life.kind==='near'?'pending':'approved'),btn('count','盘点核对','','link',l.id)];
  }));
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
function countStock(id){
  const l=P.lotOf(db,id), item=P.itemOf(db,l.sku);
  const related=db.moves.filter(m=>m.lot===id);
  dialog('盘点核对',`<h3>${esc(item.name)} · ${esc(l.batch)}</h3>
    ${pairs([['供货方',l.supplier],['入库日',l.day],['流水合计',P.sum(related,m=>m.delta)+' 件'],['账面库存',l.stock+' 件']])}
    ${table(['时间','类型','变动','结存','经办人'],related.map(m=>[renderTime(m.time),m.type,signed(m.delta),m.balance,m.user]),'compact short')}
    ${input('stock','实盘件数',l.stock,'id="actual" type="number" min="0" max="99999" required')}
    <div id="diff">账实相符</div>${reason('盘点说明')}
    ${note('确认后按实盘件数更新该批次，差异计入流水。过期批次仍禁止销售。')}`,'确认盘点',f=>{
      const n=commit(d=>P.countLot(d,id,f.stock,f.reason,user));finish('盘点完成，库存变动 '+signed(n));
    });
  $('#actual').oninput=e=>{
    const diff=+e.target.value-l.stock;
    $('#diff').textContent=diff?(diff>0?'盘盈 ':'盘亏 ')+Math.abs(diff)+' 件':'账实相符';
  };
}
function filteredMoves(){
  return db.moves.filter(m=>(!state||m.type===state)&&has(m.ref,m.sku,m.note,P.itemOf(db,m.sku).name,P.lotOf(db,m.lot).batch,m.user));
}
function ledgerPage(){
  const sales=db.moves.filter(m=>['销售','退货'].includes(m.type));
  return heading(btn('exportMoves','导出流水','download')+btn('receipts','小票与退货','history','primary'))+
    metrics([['累计进货（件）',P.sum(db.moves.filter(m=>m.type==='进货'),m=>m.delta)],['销售净件数',-P.sum(sales,m=>m.delta)],['退货（件）',P.sum(sales.filter(m=>m.type==='退货'),m=>m.delta)],['净销售额',yuan(P.sum(sales,m=>m.amount))]])+
    `<section class="paper"><div class="tools"><div>${search('搜索商品、批次或单号')}${select('state',[['','全部类型'],'进货','销售','退货','盘盈','盘亏','盘平'],state,'流水类型')}</div></div><div id="results"></div></section>`;
}
function movements(){
  return paged(['操作时间','类型','商品 / 批次','关联单号','变动','批次结存','收支金额','经办人','备注'],filteredMoves().map(m=>[
    renderTime(m.time),label(m.type,m.delta>0?'approved':m.type==='销售'?'':'pending'),
    esc(P.itemOf(db,m.sku).name)+'<small class="sub">'+esc(P.lotOf(db,m.lot).batch)+'</small>',
    m.ref.startsWith('S')?btn('receipt',m.ref,'','link',m.ref):m.ref,'<b>'+signed(m.delta)+'</b>',m.balance,m.amount?yuan(m.amount):'—',m.user,'<span class="clip" title="'+esc(m.note)+'">'+esc(m.note)+'</span>'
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
   <h3>规则与数据边界</h3><p>内置数据均为合成示例。字段识别、重复判定、库存推荐与预警均按本地规则计算，未接入大模型、平台接口、支付或真实身份校验。保存范围为本浏览器当前站点，请单窗口操作。</p>
   ${btn('seedDay','查看示例日期 '+db.day,'date','outline')}`);
}
function switchDay(value){
  if(!value)return render();
  const v=P.dateOf(value);P.requireThat(v<=P.today(),'不能选择未来日期');
  day=v;resetFilters();render();
}
const actions={
 toggleNav:()=>document.body.classList.toggle(matchMedia('(max-width: 960px)').matches?'openNav':'collapsed'),
 nav:k=>nav(k),tab:k=>nav(page,k),page:k=>{pg+=+k;updateList();},close:()=>modal.close(),
 stepDay:k=>switchDay(P.shift(day,+k)),seedDay:()=>{modal.close();day=db.day;nav('ticket');},
 help,account,user:k=>{user=k;modal.close();render();notify('当前经办人已切换为 '+user);},
 reset:()=>dialog('重置合成示例',note('将清除本应用的订单、商品、库存、操作记录和购物车，重新生成今天的合成数据。此操作无法撤销，请先导出需要保留的表格。','warn'),
   '确认重置',()=>{commit(d=>{for(const k of Object.keys(d))delete d[k];Object.assign(d,P.seed());},true);day=db.day;user=P.people[0];cart={};modal.close();nav('ticket');notify('已恢复合成示例');},'','取消',true),
 detail:openDetails,refund:openRefund,submit:()=>reviewAction('submit'),approve:()=>reviewAction('approve'),reject:()=>reviewAction('reject'),handover:()=>reviewAction('handover'),
 again:id=>download('二次使用表_'+id,P.handoverRows(db.exports.find(x=>x.id===id))),
 ticketExport,drill:p=>{channel=p;tab='list';pg=1;selected.clear();render();},
 import:startImport,backImport:importInput,sample:fillSample,
 template:()=>download(P.platforms[imp.index]+'_模板',[P.templates[imp.index]]),
 exceptions:()=>download('导入异常',[['源行','原因',...imp.rows[0]],...previewData().filter(x=>x.kind!=='ok').map(x=>[x.row,x.reason,...x.raw])]),
 basket:()=>$('#basket').scrollIntoView({block:'start'}),
 add:k=>changeCart(k,(cart[k]||0)+1),minus:k=>changeCart(k,cart[k]-1),clear:()=>{cart={};render();},checkout,receipt,receipts,return:beginReturn,receive:intake,count:countStock,
 exportStock:()=>{
   const list=filteredLots();P.requireThat(list.length,'暂无可导出的库存');
   download('批次库存_'+P.today(),[['商品编码','名称','批次','供货方','入库日','效期','状态','进价(元)','售价(元)','账面库存','可售'],...list.map(l=>[l.sku,P.itemOf(db,l.sku).name,l.batch,l.supplier,l.day,l.expiry,P.life(l).label,P.decimal(l.cost),P.decimal(P.itemOf(db,l.sku).price),l.stock,P.life(l).days<0?0:l.stock])]);
 },
 exportMoves:()=>{
   const list=filteredMoves();P.requireThat(list.length,'暂无可导出的流水');
   download('进销存流水_'+P.today(),[['流水号','时间','类型','商品编码','名称','批次','关联单号','变动','结存','收支(元)','经办人','备注'],...list.map(m=>[m.id,m.time,m.type,m.sku,P.itemOf(db,m.sku).name,P.lotOf(db,m.lot).batch,m.ref,m.delta,m.balance,P.decimal(m.amount),m.user,m.note])]);
 }
};
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');if(!el||el.disabled)return;
  try{actions[el.dataset.act](el.dataset.key);}catch(err){fail(err);}
});
function filter(){selected.clear();pg=1;updateList();}
document.addEventListener('input',e=>{if(e.target.id==='search'){q=e.target.value;filter();}});
document.addEventListener('change',e=>{
  const el=e.target;
  try{
    if(el.id==='day')switchDay(el.value);
    if(el.id==='state'){state=el.value;filter();}
    if(el.id==='channel'){channel=el.value;filter();}
    if(el.id==='markAll'){
      $$('[data-order]').forEach(c=>{c.checked=el.checked;if(c.checked)selected.add(c.dataset.order);else selected.delete(c.dataset.order);});
      refreshSelection();
    }
    if(el.dataset.order){if(el.checked)selected.add(el.dataset.order);else selected.delete(el.dataset.order);refreshSelection();}
    if(el.dataset.count)changeCart(el.dataset.count,P.integer(el.value));
  }catch(err){if(el.dataset.count)el.value=cart[el.dataset.count];fail(err);}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('openNav');});
window.addEventListener('storage',e=>{if(e.key===KEY)notify('其他窗口已更新本机数据，请刷新页面');});
render();
