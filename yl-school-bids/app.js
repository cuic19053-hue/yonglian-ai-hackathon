(function(){
'use strict'
const B=Biz, W=Workbench, I=icon, $=id=>document.getElementById(id)
const storageKey='yl-school-bids:v1'
let s=B.seed(),page='quote',selectedBid='B1',toastTimer,unlock=null
let q=initialQuery()
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const pct=n=>n==null?'—':n.toFixed(2)+'%'
const signed=n=>(n>0?'+':'')+fmt(n)
const opt=(value,text,selected)=>`<option value="${h(value)}" ${selected===value?'selected':''}>${h(text)}</option>`
const ctl=(act,text,style='',id='',attr='')=>`<button type="button" class="${style}" data-act="${act}" data-id="${h(id)}" ${attr}>${text}</button>`
const btn=(act,label,ic='',style='',id='',attr='')=>ctl(act,(ic?I(ic):'')+label,style,id,attr)
const tag=(t,kind='')=>`<span class="tag ${kind}">${h(t)}</span>`
const alertBox=(content,kind='')=>`<div class="notice ${kind}">${I(kind==='warn'?'alert':'help',17)}<div>${content}</div></div>`
const field=(label,id,value='',extra='',type='text')=>`<label>${label}<input id="${id}" type="${type}" value="${h(value)}" ${extra}></label>`
const txt=(label,id,value='',rows=4,limit=500)=>`<label>${label}<textarea id="${id}" rows="${rows}" maxlength="${limit}">${h(value)}</textarea></label>`
const select=(label,id,options)=>`<label>${label}<select id="${id}">${options}</select></label>`
const monthText=m=>m.slice(0,4)+' 年 '+Number(m.slice(5))+' 月'
const time=t=>new Date(t).toLocaleString('zh-CN',{hour12:false})
const get=id=>$(id).value.trim()
const desk=createQuoteView({B,W,I,h,fmt,pct,signed,btn,ctl,tag})
const boxes=createPackView({h,fmt,pct,signed,btn,modal,download,checkCurrent})
const drops=createDeliveryView({B,h,btn,fmt,signed,modal,checkCurrent,finish,goBid(id){
  selectedBid=id
  page='bids'
  q=initialQuery()
  render()
  const target=document.querySelector('.bid-main .drop-panel')
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:'center'})
}})
const narrow=window.matchMedia('(max-width: 959px)')
function initialQuery(filter='all',line=''){return {filter,cat:'',search:'',sort:'',dir:1,n:1,limit:10,line,hold:false}}
function jumpToLine(id){
  const position=visibleRows().findIndex(r=>r.id===id)
  q.line=id
  if(position>=0)q.n=Math.floor(position/q.limit)+1
}
function problem(msg){$('warning').hidden=false;$('warning').textContent=msg}
let lastRaw=null,temporary=false,pendingWrite=false
const staleText='其他页面已更新存档。为防止覆盖，已暂停写入和导出。请先记下未保存的输入，再刷新本页。'
try{
  lastRaw=localStorage.getItem(storageKey)
  if(lastRaw!==null)s=B.validateArchive(JSON.parse(lastRaw))
}catch{
  temporary=true
  problem('本地存档不可读，已保护原记录。当前为临时合成示例，操作仅在本页有效，刷新后丢失。')
}
function checkCurrent(){
  if(temporary)return
  if(localStorage.getItem(storageKey)!==lastRaw){
    problem(staleText)
    throw Error(staleText)
  }
}
// 支持 Web Locks 的浏览器串行处理确认动作。即使未收到 storage 通知，也在锁内核对原文。
async function withCurrent(action){
  if(pendingWrite)return
  pendingWrite=true
  document.documentElement.setAttribute('aria-busy','true')
  const run=()=>{checkCurrent();return action()}
  try{
    if(!temporary&&navigator.locks)await navigator.locks.request(storageKey,run)
    else await run()
  }catch(error){fail(error.message)}
  finally{pendingWrite=false;document.documentElement.removeAttribute('aria-busy')}
}
window.addEventListener('storage',e=>{
  if(temporary||(e.key!==storageKey&&e.key!==null))return
  try{checkCurrent()}catch(error){
    document.querySelector('yl-handoff')?.shadowRoot?.querySelector('dialog[open]')?.close()
    if($('modal').open)fail(error.message)
  }
})
function save(){
  if(temporary)return
  try{
    checkCurrent()
    const value=JSON.stringify(s)
    localStorage.setItem(storageKey,value)
    lastRaw=value
    $('warning').hidden=true
  }catch(error){
    s=lastRaw===null?B.seed():JSON.parse(lastRaw)
    close();render()
    const message=error.message===staleText?staleText:'未能保存，本次改动已撤回。请检查浏览器的本地存储空间与权限后再试。'
    problem(message)
    throw Error(message)
  }
}
function toast(message){
  clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=message
  toastTimer=setTimeout(()=>$('toast').hidden=true,3200)
}
function download(name,data){
  const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_')+'.csv'
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function modal(title,body,action,label='确认保存',extra='',wide=false){
  desk.stop()
  const el=$('modal')
  $('toast').hidden=true
  el.className=wide?'wide':''
  el.innerHTML=`<form id="form"><div class="modal-head"><h2 id="modal-title">${h(title)}</h2>${ctl('close',I('close',21),'icon-btn','','aria-label="关闭"')}</div>
   <div class="modal-content">${body}</div><div id="error" role="alert" hidden></div>
   ${action||extra?`<div class="modal-foot">${extra}<span class="spacer"></span>${action?ctl('close','取消')+'<button class="primary" type="submit" id="submit">'+label+'</button>':''}</div>`:''}</form>`
  unlock=action
  if(!el.open)el.showModal()
  el.querySelector('.modal-content').scrollTop=0
}
function close(){desk.stop();$('modal').close();unlock=null}
function finish(msg){save();close();render();toast(temporary?'仅本页临时生效，刷新后丢失':msg)}
function fail(message){if($('modal').open){$('error').hidden=false;$('error').textContent=message}else toast(message)}
document.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target,action=unlock
  if(action)withCurrent(()=>{if(form===$('form')&&$('modal').open)action()})
})
function changePage(next){
  close();page=next;q=initialQuery();render();window.scrollTo(0,0)
}
function render(){
  desk.stop()
  const nav=[['quote','月度报价'],['clients','客户管理'],['bids','投标协作']]
  $('header').innerHTML=`<div class="wrap header-inner"><div class="logo"><img src="mark.svg" alt="">永润智配</div>
    <nav>${nav.map(([key,label])=>btn('nav',label,key,page===key?'current':'',key,page===key?'aria-current="page"':'')).join('')}</nav>
    <div class="tools"><span class="demo"><i></i>合成数据</span><b></b>
    ${btn('help','<span>规则说明</span>','help','plain','','aria-label="规则说明" title="规则说明"')}${btn('reset','<span>重置示例</span>','reset','plain','','aria-label="重置示例" title="重置示例"')}</div></div>`
  $('main').className='wrap '+page+'-page'
  if(page==='quote')quotePage()
  if(page==='clients')clientPage()
  if(page==='bids')bidPage()
}
function heading(title,actions,showMonth=true){
  return `<div class="page-heading"><div class="row heading-title"><h1>${title}</h1>${showMonth?ctl('month',I('calendar',17)+monthText(s.month)+I('down',15),'month-btn'):''}</div><div class="actions">${actions}</div></div>`
}
function chooseMonth(){
  modal('选择业务月份',field('报价月份','monthInput',s.month,'min="2020-01" max="2099-12" required','month')+
    alertBox('首次打开其他月份会自动生成模拟成本。调价按月保存，标书仍使用各自指定的报价月份。'),()=>{
      const value=get('monthInput')
      if(!/^20[2-9]\d-(0[1-9]|1[0-2])$/.test(value))throw Error('请选择 2020 至 2099 年之间的有效月份')
      setMonth(value)
    },'切换月份')
}
function setMonth(value,step=0){
  if(!value)return
  const mode=value<s.month?'previous':'month'
  s.month=value
  q=initialQuery('all',q.line)
  jumpToLine(q.line)
  q.motion=mode
  finish('已切换至 '+monthText(value)+' · '+B.costCode(s))
  const trigger=step?document.querySelector('[data-act="step-month"][data-id="'+step+'"]'):null
  const fallback=document.querySelector('[data-act="month"]')
  ;(trigger&&!trigger.disabled?trigger:fallback)?.focus({preventScroll:true})
}
function chooseClient(){
  modal('切换报价客户',`<div class="pick-list">${s.clients.map(c=>{
    const r=B.summary(B.sheet(s,c.id))
    return ctl('pick',`<div class="grow"><strong>${h(c.name)}</strong><small>${c.grade} 级客户　${B.brands[c.brand]}　警戒线 ${c.threshold}%</small></div><span class="sum-mini">¥${fmt(r.revenue)}</span>${s.active===c.id?I('check'):I('right')}`,s.active===c.id?'chosen':'',c.id)
  }).join('')}</div>`,null,'',btn('nav','管理客户','clients','text','clients'))
}
function quotePage(){
  const c=B.clientOf(s), rows=B.sheet(s), sum=B.summary(rows)
  const last=B.latestDraft(s,c.id)
  const {kind,code}=W.monthSource(s)
  const step=n=>btn('step-month',I(n>0?'right':'left',16),'','icon-btn',n,'aria-label="'+(n>0?'下个月':'上个月')+'"'+(W.adjacent(s.month,n)?'':' disabled'))
  $('main').innerHTML=`
    <div class="quote-title">
      <div class="row"><h1>月度报价</h1>
        <div class="month-switch">${step(-1)}${ctl('month',monthText(s.month)+I('down',14),'month-btn')}${step(1)}</div>
      </div>
      ${btn('cost-report',`<b>${code}</b> <span>${h(kind)}<em> · 调价影响</em></span>${I('right',14)}`,'','source-button text','','aria-label="'+s.month+' 成本 '+code+' '+h(kind)+' · 调价影响"')}
      <div class="row quote-actions">${btn('pack','箱价试算','spark','soft')}${btn('import','导入调价','upload')}${btn('export','导出客户报价','download','primary')}</div>
    </div>
    <section class="summary" aria-label="${s.month} 学校报价概况">
      ${ctl('choose',`<span class="identity"><strong>${h(c.name)}${I('down',19)}</strong><span>${tag(c.grade+' 级客户','level')}${B.brands[c.brand]} <i></i> 警戒线 ${c.threshold}%</span></span>`,'customer-switch','','aria-label="切换报价客户 '+h(c.name)+'"')}
      <div class="campus" aria-hidden="true"></div>
      <div class="stat amount"><span>预计报价总额<em>（元）</em></span><strong>${fmt(sum.revenue)}</strong></div>
      ${ctl('profit',`<span>综合毛利率 ${I('help',14)}</span><strong>${pct(sum.margin)}</strong>`,'stat')}
      ${ctl('low',`<span>低毛利品项 ${I('right',14)}</span><strong>${sum.low}<em> 项</em></strong>`,'stat low-stat')}
    </section>
    ${reviewBanner()}
    ${fileBanner()}
    ${last&&B.draftIssues(s,last).length?`<div class="draft-alert split"><span>${h(c.name)} · ${s.month} 跟进草稿待更新 · ${B.draftIssues(s,last).join('、')}</span>${btn('load-draft','复核草稿','chat','text',s.follow.indexOf(last))}</div>`:''}
    <div class="desk-body"><section class="panel sheet" aria-label="商品清单">
      <div class="filters">
        <div class="tabs">${[['all','全部商品',rows.length],['low','低毛利',sum.low],['changed','已调价',rows.filter(r=>r.changed).length]].map(([v,label,count])=>ctl('filter',label+`<span class="counter ${v==='low'&&count?'pink':''}">${count}</span>`,q.filter===v?'on':'',v,`aria-pressed="${q.filter===v}"`)).join('')}</div>
        <div class="search-tools"><label class="search">${I('search',17)}<input type="search" placeholder="搜索商品名称或编号" aria-label="搜索商品名称或编号" value="${h(q.search)}" id="search"></label>
        <label class="category"><select aria-label="商品品类" id="category">${opt('','全部品类',q.cat)}${[...new Set(rows.map(r=>r.category))].map(v=>opt(v,v,q.cat)).join('')}</select>${I('down',15)}</label></div>
      </div><div id="table-area"></div>
    </section>
    <aside class="panel detail-panel" id="lineDetail" tabindex="-1" aria-label="单品核价"></aside>
    </div>
    <div class="below"><span>${I('help',15)}采购进价按月共享，报价与用量按学校保存。差额按当前用量试算。</span>${btn('history','成本记录','clock','text')}</div>`
  syncDeskOrder()
  displayRows()
}
function syncDeskOrder(){
  const body=document.querySelector('.desk-body')
  if(!body)return
  if(narrow.matches)body.prepend($('lineDetail'))
  else body.append($('lineDetail'))
}
narrow.addEventListener?.('change',syncDeskOrder)
function visibleRows(){
  const term=q.search.trim().toLowerCase()
  let rows=B.sheet(s).filter(r=>(q.filter==='all'||r[q.filter])&&(!q.cat||q.cat===r.category)&&(r.name+r.id.toLowerCase()).includes(term))
  if(q.sort)rows.sort((a,b)=>(a[q.sort]-b[q.sort])*q.dir)
  return rows
}
function showMoney(value,base){
  return fmt(value)+(value!==base?`<span class="${value>base?'risk':'green'}">${value>base?' ↑':' ↓'}</span>`:'')
}
function batchDialog(){
  const c=B.clientOf(s)
  const rows=visibleRows().filter(r=>r.low).map(r=>({...r,floor:B.target(r.cost,c.threshold)}))
  const total=B.summary(B.sheet(s))
  modal('批量试算达标报价',`<p>${h(c.name)}　${s.month}　警戒线 ${c.threshold}%</p>
    <p class="hint">以下包括筛选结果的所有页。仅调整勾选商品的报价至达标底价，不改变采购成本和月用量。请核对市场接受价格。</p>
    <div class="scroll floor-table"><table><thead><tr><th><input id="allFloors" type="checkbox" aria-label="全选可调整项" checked></th><th>商品</th><th>原价 → 底价（元）</th><th>预计毛利率</th></tr></thead><tbody>
    ${rows.map((r,i)=>`<tr><td><input class="floor-option" type="checkbox" value="${i}" aria-label="${r.name}" ${r.floor<=9999999?'checked':'disabled'}></td><td>${r.name}</td><td>${fmt(r.price)} → ${r.floor<=9999999?fmt(r.floor):'超出范围'}</td><td>${pct(B.gradeRate(r.floor,r.cost))}</td></tr>`).join('')}
    </tbody></table></div>
    <div id="impact" class="preview"></div><label class="ack"><input type="checkbox" id="ack">已逐项核对，确认采用所选底价</label>`,()=>{
      if(!$('ack').checked)throw Error('请核对并确认所选报价')
      const ids=selected().map(r=>r.id)
      B.floorPrices(s,ids)
      const changed=selected().find(r=>r.id===q.line)||selected()[0]
      finishLine(changed,'已调整 '+ids.length+' 项报价，可在“已调价”中查看')
    },'确认批量调整','',true)
  const boxes=Array.from(document.querySelectorAll('.floor-option:not(:disabled)'))
  function selected(){return boxes.filter(el=>el.checked).map(el=>rows[el.value])}
  function showImpact(){
    const chosen=selected(),extra=chosen.reduce((n,r)=>n+(r.floor-r.price)*r.qty,0)
    $('impact').innerHTML=`<div class="split">选中 ${chosen.length} / ${rows.length} 项 <b>月报价增加 ${fmt(extra)} 元</b></div><div class="split">预计综合毛利率 <b>${pct(total.margin)} → ${pct(B.gradeRate(total.revenue+extra,total.cost))}</b></div>`
    $('submit').disabled=!chosen.length
    $('allFloors').checked=chosen.length===boxes.length&&boxes.length>0
    $('allFloors').indeterminate=chosen.length!==boxes.length&&chosen.length>0
    $('ack').checked=false
  }
  $('allFloors').onchange=e=>{boxes.forEach(el=>el.checked=e.target.checked);showImpact()}
  boxes.forEach(el=>el.onchange=showImpact)
  showImpact()
}
function displayRows(){
  const list=visibleRows(),pages=Math.max(1,Math.ceil(list.length/q.limit))
  q.n=Math.min(q.n,pages)
  const rows=list.slice((q.n-1)*q.limit,q.n*q.limit)
  if(!q.hold&&!rows.some(r=>r.id===q.line))q.line=rows[0]?.id||''
  const sorted=(name,key)=>`<th scope="col" class="num" aria-sort="${q.sort===key?(q.dir===1?'ascending':'descending'):'none'}">${ctl('sort',name+I(q.sort===key?(q.dir===1?'up':'down'):'sort',14),'sorter'+(q.sort===key?' sorted':''),key)}</th>`
  const start=Math.max(1,Math.min(q.n-2,pages-4))
  const numbers=Array.from({length:Math.min(5,pages)},(_,i)=>i+start)
  const nav=(n,content,attr='')=>ctl('paginate',content,n===q.n?'active-num':'',n,attr)
  $('table-area').innerHTML=`${q.filter==='low'&&list.length?`<div class="bulk-bar split"><span>${list.length} 项低于 ${B.clientOf(s).threshold}% 警戒线</span>${btn('batch','批量试算','spark','soft')}</div>`:''}<div class="scroll"><table class="quote-table">
    <thead><tr><th scope="col">商品 / 规格</th>${sorted('采购进价','cost')}${sorted('月用量','qty')}${sorted('对客单价','price')}${sorted('毛利率','margin')}<th scope="col" class="center">操作</th></tr></thead>
    <tbody>${rows.map(r=>`<tr data-sku="${r.id}" class="${q.line===r.id?'current-line':''}">
      <td>${ctl('select-line',`<span class="thumb t-${r.art}">${produce(r)}</span><span class="line-name"><strong>${r.name}</strong><small>${r.id} <em>· ${r.category}</em> · ${r.pack}</small></span>`,
        'item line-button',r.id,'aria-controls="lineDetail" aria-pressed="'+(q.line===r.id)+'" title="查看'+r.name+'核价详情"')}</td>
      <td class="num cost-cell" data-key="采购进价">${showMoney(r.cost,r.baseCost)}</td><td class="num qty-cell" data-key="月用量">${r.qty.toLocaleString('zh-CN')}<span class="row-unit"> ${r.unit}</span></td>
      <td class="num price-cell" data-key="对客单价">${ctl('adjust',showMoney(r.price,r.basePrice),'price-link',r.id,'aria-label="调整'+r.name+'报价 '+fmt(r.price)+'"')}</td>
      <td class="num rate-cell" data-key="毛利率">${r.qty?`<span class="margin ${r.low?'bad':''}">${r.low?I('alert',14):''}${pct(r.margin)}</span>`:tag('已移出')}</td>
      <td class="center op-cell">${btn('adjust','调整','edit','text',r.id,'aria-label="调整'+r.name+'"')}</td>
    </tr>`).join('')}</tbody></table></div>
    ${rows.length?'':`<div class="empty">${I('search',28)}<strong>没有符合条件的商品</strong>${btn('clear','查看全部商品','','text')}</div>`}
    <div class="pagination"><div>共 ${list.length} 项　<select id="limit" aria-label="每页显示">${[10,20,50,200].map(n=>opt(n,n+' 条 / 页',q.limit)).join('')}</select></div>
    <div class="numbering">${nav(q.n-1,I('left',15),'aria-label="上一页" '+(q.n<=1?'disabled':''))}${numbers.map(n=>nav(n,n)).join('')}${numbers.at(-1)<pages-1?'…':''}${numbers.at(-1)<pages?nav(pages,pages):''}${nav(q.n+1,I('right',15),'aria-label="下一页" '+(q.n>=pages?'disabled':''))}</div></div>`
  showDetail(list)
}
function showDetail(list=visibleRows()){
  const at=list.findIndex(r=>r.id===q.line)
  const r=at>=0?list[at]:q.hold?B.sheet(s).find(r=>r.id===q.line):null
  const panel=$('lineDetail')
  document.querySelector('[data-act="pack"]').disabled=!r
  panel.scrollTop=0
  panel.innerHTML=desk.detail(s,r,{pinned:at<0,from:q.recent?.id===r?.id?q.recent?.from:null})
  panel.classList.toggle('no-line',!r)
  for(const el of panel.querySelectorAll('[data-act="step-line"]')){
    const step=Number(el.dataset.id)
    el.disabled=step===1?at>=list.length-1:at<=0
  }
  desk.reveal(panel,q.motion)
  q.motion=''
}
function selectLine(id,keyboard=false){
  const next=document.querySelector('.line-button[data-id="'+id+'"]')
  if(!next)return
  q.motion=q.line===id?'repeat':'line';q.line=id;q.hold=false
  for(const el of document.querySelectorAll('.line-button')){
    el.closest('tr').classList.toggle('current-line',el===next)
    el.setAttribute('aria-pressed',String(el===next))
  }
  showDetail()
  if(keyboard)next.focus()
  else if(narrow.matches){
    $('lineDetail').focus({preventScroll:true})
    $('lineDetail').scrollIntoView({block:'nearest'})
  }
}
function stepLine(step,keyboard=false,start=q.line){
  const list=visibleRows()
  const index=list.findIndex(r=>r.id===start)+step
  const next=list[index]
  if(!next)return
  const newPage=1+Math.floor(index/q.limit)
  if(q.n!==newPage){
    q.hold=false;q.n=newPage;q.line=next.id;q.motion='line'
    displayRows()
  }else selectLine(next.id,keyboard)
  const el=keyboard?document.querySelector('.current-line .line-button'):document.querySelector('[data-act="step-line"][data-id="'+step+'"]')
  if(el&&!el.disabled)el.focus({preventScroll:!keyboard})
  else $('lineDetail').focus({preventScroll:true})
  if(!keyboard&&!narrow.matches)document.querySelector('.current-line')?.scrollIntoView({block:'nearest'})
}
function profitInfo(){
  const current=B.summary(B.sheet(s))
  modal('本月毛利测算',`<div class="stat-grid">${[['报价总额',fmt(current.revenue)],['采购总成本',fmt(current.cost)],['预计毛利额',fmt(current.profit)],['综合毛利率',pct(current.margin)]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div>`+alertBox('综合毛利率 = (报价总额 − 采购总成本) ÷ 报价总额。金额为人民币元，按月用量加权，未扣配送、税费与损耗。'),null,'',btn('compare-months','两月毛利对照','calendar','soft',s.active))
}
function compareMonths(id){
  const c=B.clientOf(s,id)
  const date=new Date(s.month+'-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth()+(s.month==='2020-01'?1:-1))
  const from=date.toISOString().slice(0,7)
  const attr='min="2020-01" max="2099-12" required'
  modal('两月毛利对照 · '+c.name,`<div class="grid">
    ${field('基准月','compareFrom',from,attr,'month')}${field('对照月','compareTo',s.month,attr,'month')}</div>
    <div id="monthly"></div>
    <div class="row compare-filter"><input id="compareSearch" type="search" aria-label="对照商品名称或编号" placeholder="搜索商品名称或编号">
      <select id="compareFilter" aria-label="对照条件"><option value="all">全部商品</option><option value="down">毛利减少</option><option value="low">新增低毛利</option></select></div>
    <div class="compare-items" id="monthlyItems"></div>
    <small>先按基准月单位毛利计算用量变化，再按对照月用量分别计算售价和进价变化。三项相加即毛利变化。两月均为本机模拟试算，未调整的品项使用模拟基准，统一按当前 ${c.threshold}% 警戒线回算。</small>`,
    null,'',btn('month-csv','导出全部内部明细','download','soft',id),true)
  let report
  function display(){
    const term=get('compareSearch').toLowerCase(),filter=get('compareFilter')
    const rows=report?.lines.filter(r=>(r.name+r.id.toLowerCase()).includes(term)&&
      (filter==='all'||(filter==='down'?r.profit<0:r.b.low&&!r.a.low)))||[]
    $('monthlyItems').innerHTML=rows.map(r=>`<details>
      <summary>${h(r.name)} · ${r.id} ${r.b.low&&!r.a.low?tag('新增低毛利','pink'):''}<b class="${r.profit<0?'risk':'green'}">${signed(r.profit)} 元</b></summary>
      <div class="compare"><span>基准 → 对照</span><b>原值 → 新值</b><b>毛利影响</b>
        ${[['售价','price'],['进价','cost'],['用量','qty']].map(([label,k])=>{
          const format=k==='qty'?String:fmt
          return `<span>${label}</span><b>${format(r.a[k])} → ${format(r.b[k])}</b><b>${signed(r[k])}</b>`
        }).join('')}</div>
      </details>`).join('')||'<small>无匹配品项</small>'
    $('monthlyItems').scrollTop=0
  }
  function update(){
    try{
      report=B.monthComparison(s,id,get('compareFrom'),get('compareTo'))
      const {from,to,before,after,total,fromCode,toCode}=report
      $('monthly').innerHTML=`<div class="compare">
       <span>金额（元）</span><b>${from} · ${fromCode}</b><b>${to} · ${toCode}</b>
       ${[['预计收入','revenue',fmt],['采购成本','cost',fmt],['预计毛利','profit',fmt],['加权毛利率','margin',pct],['低毛利项','low',String]].map(([label,k,format])=>`<span>${label}</span><b>${format(before[k])}</b><b>${format(after[k])}</b>`).join('')}</div>
       <div class="month-breakdown"><b>毛利变化 ${signed(total.profit)} 元</b><span>售价 ${signed(total.price)} · 进价 ${signed(total.cost)} · 用量 ${signed(total.qty)}</span></div>`
    }catch(err){report=null;$('monthly').innerHTML=alertBox(h(err.message),'warn')}
    $('modal').querySelector('[data-act="month-csv"]').disabled=!report
    display()
  }
  $('compareFrom').oninput=$('compareTo').oninput=update
  $('compareSearch').oninput=$('compareFilter').onchange=display
  update()
}
function finishLine(r,message){
  jumpToLine(r.id)
  q.hold=!visibleRows().some(row=>row.id===r.id)
  q.recent={id:r.id,from:r.qty?{price:r.price,cost:r.cost,label:'调整前'}:null}
  q.motion='adjust'
  finish(message)
  const panel=$('lineDetail')
  if(!panel)return
  const focus=panel.querySelector('.affected .next-step')||panel
  if(focus!==panel)focus.focus({preventScroll:true})
  showResult(panel,focus)
}
function showResult(panel,focus){
  if(!panel)return
  if(focus&&focus!==panel)focus.scrollIntoView({block:'nearest'})
  const rect=panel.getBoundingClientRect()
  if(rect.top>=0&&rect.bottom<=innerHeight)return
  if(rect.height<=innerHeight||!focus||focus===panel)panel.scrollIntoView({block:rect.height>innerHeight?'start':'nearest'})
}
function adjust(id,useFloor=false){
  const r=B.sheet(s).find(r=>r.id===id),c=B.clientOf(s)
  const target=B.target(r.cost,c.threshold)
  const price=useFloor&&r.low&&target<=9999999?target:r.price
  modal('调整商品',`<div class="item prominent"><div class="thumb t-${r.art}">${produce(r)}</div><div><strong>${r.name}　${r.id}</strong><small>${r.pack} / ${r.unit}　${h(c.name)}　${s.month}</small></div></div>
    <div class="grid">${field('采购成本（元 / '+r.unit+'）','cost',B.money(r.cost),'inputmode="decimal" required')}${field('对客单价（元 / '+r.unit+'）','price',B.money(price),'inputmode="decimal" required')}</div>
    ${field('月用量（'+r.unit+'）','qty',r.qty,'inputmode="numeric" required')}
    <div id="calc" tabindex="-1" aria-label="本校报价试算"></div>
    <div id="costPreview"></div>
    <details><summary>同品跨校毛利对比（调整前）</summary>
    ${s.clients.map(customer=>{
      const row=B.sheet(s,customer.id).find(v=>v.id===id)
      return `<div class="split detail-line"><span>${h(customer.name)}</span><b class="${row.low?'risk':'green'}">${row.qty?fmt(row.price)+' 元　'+pct(row.margin):'已移出'}</b></div>`
    }).join('')}</details>
    <p class="hint">采购成本对本月全部 ${s.clients.length} 家学校生效。报价和用量仅修改当前学校，月用量填 0 将移出本月报价。</p>`,()=>{
      calc(true)
      if($('ack')&&!$('ack').checked)throw Error('请确认调价影响')
      B.adjust(s,id,get('price'),get('qty'),get('cost'))
      finishLine(r,r.name+' 已调整，毛利已重算')
    },'确认调整',btn('baseline','恢复模拟原值','','text',id),true)
  $('modal').classList.add('price-dialog')
  calc()
}
function calc(submitting=false){
  if(!submitting)desk.stop()
  const r=B.sheet(s).find(x=>x.id===$('form').querySelector('[data-act="baseline"]').dataset.id)
  const c=B.clientOf(s)
  $('costPreview').innerHTML=''
  try{
    const cost=B.cents(get('cost')),price=B.cents(get('price')),qty=B.quantity(get('qty'))
    if(cost!==r.cost)$('costPreview').innerHTML=impactView(B.costImpact(s,[{...r,newCost:cost}],{price,qty}))
    const comparison=price!==r.price||cost!==r.cost?r.qty?{price:r.price,cost:r.cost,label:'当前'}:null:W.lineSource(s,r).from
    const gauge=W.meter(price,cost,qty,c.threshold,comparison)
    const thresholdPrice=gauge.floor,isLow=!!gauge.low
    const ack=submitting&&$('ack')?.checked
    const applied=price===thresholdPrice&&price!==r.price
    const delta=price*qty-r.price*r.qty
    $('calc').innerHTML=`<div class="trial-block">
    ${desk.meterHTML(gauge,'试算毛利率')}
    <div class="split trial-floor"><span>内部底价 <b>¥${fmt(thresholdPrice)}</b> / ${r.unit}</span> ${btn('suggest',applied?'已填入底价':'采用底价','','soft',thresholdPrice,thresholdPrice>9999999||applied?'disabled':'')}</div>
    ${thresholdPrice>9999999?'<small class="risk">门槛价超过可填上限 99,999.99 元，请核实进价和计价单位。</small>':''}
    <div class="split trial-delta"><span>月报价变化 <b>${signed(delta)} 元</b></span><span>预计毛利额 <b>${fmt((price-cost)*qty)} 元</b></span></div>
    ${applied?'<small class="trial-tip">仅试算本校月价，确认调整后再复核标书。</small>':''}</div>${isLow||cost!==r.cost||!qty?`<label class="ack"><input type="checkbox" id="ack" ${ack?'checked':''}>我已确认${[isLow?'毛利低于警戒线':'',cost!==r.cost?'采购成本将同步本月全部学校':'',!qty?'将移出本月报价':''].filter(Boolean).join('，')}</label>`:''}`
    if(!submitting)desk.animateMeter($('calc'))
  }catch(e){$('calc').innerHTML=alertBox(h(e.message),'warn')}
}

function template(){
  download('内部模拟-'+s.month+'采购调价模板-'+B.costCode(s),B.costTemplate(s))
}
function importDialog(){
  modal('导入采购调价',`<div class="import-head"><p>${monthText(s.month)} · 成本 ${B.costCode(s)} · 同步 ${s.clients.length} 所学校，保留各校报价</p>
    <div class="row wrap-row">${btn('template','下载 200 项模拟模板','download')}${btn('sample','填入调价示例','spark','text')}</div>
    </div>
    <div class="import-source">
      <label><span>上传 UTF-8 CSV <small>最多 250 KB</small></span><input type="file" id="file" accept=".csv,.txt,text/csv,text/plain"></label>
      <label><span>或粘贴表格</span><textarea id="data" rows="3" maxlength="250000" placeholder="商品编号,采购成本&#10;YR-001,5.65&#10;YR-003,3.60"></textarea></label>
    </div>
    <div id="preview"></div>`,()=>{
      const content=$('data').value,v=B.previewImport(s,content)
      if(v.errors.length||!v.changes.length)throw Error(v.errors[0]||'请先录入变更')
      if(!$('ack')?.checked)throw Error('请核对全部成本变动并确认')
      const item=v.changes.find(r=>r.id===$('data').selectedSKU)||v.changes[0]
      B.importCosts(s,content,$('data').resolution)
      q=initialQuery(B.sheet(s).find(r=>r.id===item.id).changed?'changed':'all')
      jumpToLine(item.id)
      q.motion='import'
      finish('已更新 '+v.changes.length+' 项成本，并重算本月全部客户毛利')
      showResult($('lineDetail'))
    },'确认导入','<div id="importAck"></div>',true)
  $('modal').classList.add('import-dialog')
  preview()
}
function oldCostPanel(plan,unchanged){
  const {origin,current,preserved,proposed,conflicts}=plan
  const list=(items,caption)=>items.length?`<details><summary>${caption} · ${items.length} 项</summary>
    ${items.map(r=>`<div class="change-row"><b>${h(r.name)} · ${r.id}</b><span>本机 ${fmt(r.current)}　表内 ${fmt(r.incoming)}</span></div>`).join('')}</details>`:''
  return `<div class="stack">
    ${alertBox('成本版本从 '+origin+' 变为 '+current+'，旧表不能直接导入。对照以本机历史为准。','warn')}
    ${basisHint(plan.checked)}
    <b>同价 ${unchanged} 项 · 保留本机 ${preserved.length} 项 · 表内新改 ${proposed.length} 项 · 冲突 ${conflicts.length} 项</b>
    ${list(preserved,'表内仍是原价，保留本机更新')}
    ${list(proposed,'仅表内有修改，待纳入试算')}
    ${conflicts.map(r=>`<div class="review-card">
      <b>${h(r.name)} · ${r.id}　${tag('双方均改','amber')}</b>
      <small>原价 ${origin}　${fmt(r.initial)} 元</small>
      <select class="cost-choice" aria-label="${h(r.name)} 成本冲突" data-sku="${r.id}">
        <option value="">请选择本项成本</option>
        <option value="current">保留本机 ${fmt(r.current)} 元</option>
        <option value="incoming">采用表内 ${fmt(r.incoming)} 元</option>
      </select></div>`).join('')}
    ${proposed.length||conflicts.length?`<label class="ack"><input type="checkbox" id="originAck">已确认表格出自本机同一份 ${plan.month} 存档，核对过原价和保留项</label>
      ${btn('prepare-costs','生成差异预览','','soft')}
      <small>仅生成待导入行。再次核对各校影响并确认导入后才生效。不同存档的同号版本不可混用。</small>`:'<p>表内没有需要写入的变化，无需重复导入。</p>'}
    </div>`
}
function prepareCosts(){
  if(!$('originAck').checked)throw Error('请先核实旧表来源与保留项')
  const choices=Object.fromEntries([...document.querySelectorAll('.cost-choice')].map(el=>[el.dataset.sku,el.value]))
  const source=$('data').value,result=B.prepareCosts(s,source,choices)
  $('data').resolution={...result,source}
  $('file').value=''
  $('data').value=result.content
  preview()
}
function basisHint(count){
  return count?'<small>制表时成本与本机对应版本一致 · 已核对 '+count+' 项</small>':
    alertBox('旧模板未带制表时成本。请人工核对同一存档和原进价，同号版本也可能来自不同底表。','warn')
}
function preview(){
  $('error').hidden=true
  $('submit').disabled=true
  $('importAck').replaceChildren()
  desk.stop()
  try{previewCosts()}
  catch(error){
    $('submit').disabled=true
    $('importAck').replaceChildren()
    $('preview').replaceChildren()
    fail('无法试算调价影响，本批未写入。请保留表格，核对后重试。')
    console.error(error)
  }
}
function previewCosts(){
  const str=$('data').value,v=B.previewImport(s,str)
  $('data').selectedSKU=''
  if(!B.matchesResolution($('data').resolution,str))$('data').resolution=null
  $('submit').disabled=!!v.errors.length||!v.changes.length
  if(v.comparison){
    $('preview').innerHTML=oldCostPanel(v.comparison,v.unchanged)
    for(const el of document.querySelectorAll('.cost-choice'))el.onchange=()=>$('originAck').checked=false
    return
  }
  if(!str.trim()){$('preview').innerHTML='<p class="hint">只填目录单位下的采购成本。无单位的两列数据请先核实，箱装请回月度报价用「箱价试算」。保留制表时成本以核对底表。</p>';return}
  const c=B.clientOf(s)
  const impact=!v.errors.length&&v.changes.length?B.costImpact(s,v.changes):null
  $('preview').innerHTML=`<div class="stack"><strong>${v.basisMismatch?'底表核对未通过，整批未写入':`变更 ${v.changes.length} 项　未变 ${v.unchanged} 项　错误 ${v.errors.length} 行`}</strong>
    ${v.errors.length?alertBox(v.errors.slice(0,6).map(h).join('<br>')+(v.errors.length>6?'<br>仅显示前 6 个错误':'')+'<br>请修正后再整批导入。','warn'):''}
    ${impact?`<div class="import-compare">
      <div class="import-lines"><div class="raw-heading"><span>采购原行</span><span>进价变动</span><span>本校毛利率</span></div>
        <div class="raw-items">${v.changes.map((r,i)=>`<button type="button" class="pick-cost" data-index="${i}" aria-controls="trialLine">
          <span><small>${$('data').resolution?.sourceRows?.[i]??r.sourceRow}</small>${r.name}</span>
          <span class="raw-price">${fmt(r.cost)} → <b>${fmt(r.newCost)}</b></span>
          <span class="raw-rate">${r.qty?`${pct(r.margin)} → <b class="${r.price<B.target(r.newCost,c.threshold)?'risk':'green'}">${pct(r.newMargin)}</b>`:'已移出'}</span></button>`).join('')}</div></div>
      <div id="trialLine" aria-live="polite"></div>
    </div>${v.versioned?basisHint(v.checked):alertBox('输入未带月份和版本，请人工确认适用于 '+s.month+'、基于 '+B.costCode(s)+'。','warn')}
    ${impactView(impact)}`:v.errors.length?'':'<p class="hint">全部成本与当前版本一致，无需再次导入。</p>'}</div>`
  if(impact){
    $('importAck').innerHTML=`<label class="ack"><input type="checkbox" id="ack">已核对全部 ${v.changes.length} 项成本和影响，确认同步 ${s.clients.length} 所学校</label>`
    bindProductSearch(impact,false)
    const buttons=[...document.querySelectorAll('.pick-cost')]
    const show=(i)=>{
      const r=v.changes[i]
      $('data').selectedSKU=r.id
      buttons.forEach((el,n)=>el.setAttribute('aria-pressed',String(n===i)))
      const m=W.meter(r.price,r.newCost,r.qty,c.threshold,{price:r.price,cost:r.cost,label:'原'})
      const projects=impact.schools.find(school=>school.id===c.id)?.projects||[]
      const affected=projects.filter(b=>b.changedIds.includes(r.id)).length
      const unlinked=projects.filter(b=>!b.rev).length
      const note=affected?'涉及 '+affected+' 份标书':unlinked?unlinked+' 份待关联':'无快照差异'
      $('trialLine').innerHTML=`<div class="trial-header"><strong>${r.name}</strong><span>${h(c.name)} · ${s.month}</span></div>
        <small>对客 ¥${fmt(r.price)} · 内部底价 ¥${fmt(m.floor)} · ${note}</small>
        ${desk.meterHTML(m,'本校毛利率试算')}`
      desk.stop();desk.animateMeter($('trialLine'))
    }
    buttons.forEach((el,i)=>{
      el.onclick=()=>{show(i);showTrial()}
      el.onkeydown=e=>{
        if(!['ArrowDown','ArrowUp'].includes(e.key))return
        e.preventDefault()
        const next=i+(e.key==='ArrowDown'?1:-1)
        if(!buttons[next])return
        buttons[next].focus()
        show(next)
        showTrial()
      }
    })
    show(0)
  }
  if($('data').resolution)$('preview').insertAdjacentHTML('afterbegin',
    `<div class="split merge-note"><span>已比对 ${$('data').resolution.origin}，只预览将写入的行。</span>${btn('restore-costs','返回旧表','','text')}</div>`)
}
function showTrial(){
  const trial=$('trialLine')
  if(!trial)return
  const bounds=trial.closest('.modal-content').getBoundingClientRect()
  const rect=trial.getBoundingClientRect()
  if(rect.bottom>bounds.bottom||rect.top<bounds.top)trial.scrollIntoView({block:'nearest'})
}
function bindProductSearch(rec,recorded){
  const control=$('impactFind')
  if(!control)return
  const results=$('productResults')
  control.oninput=()=>{
    const term=control.value.trim(),groups=B.impactByProduct(rec,term)
    $('schoolResults').hidden=!!term
    results.hidden=!term
    if(!term){results.replaceChildren();return}
    results.innerHTML=groups.map(g=>`<article class="product-group">
      <div class="split"><h3>${h(g.name)} · ${h(g.id)}</h3>${tag(g.low+' / '+g.rows.length+' 校低毛利',g.low?'pink':'green-tag')}</div>
      <p>本品毛利变化 ${signed(g.profit)} 元 · 达标差额 ${fmt(g.extra)} 元</p>
      ${g.rows.map(({school:c,line:r})=>`<div class="product-school">
        <div class="split"><b>${h(c.name)} ${tag(c.grade+' 级')} ${B.brands[c.brand]}</b>${tag(r.state,r.low?'pink':'green-tag')}</div>
        <p>单价 ${fmt(r.price)} × ${r.qty} · ${c.threshold}% 门槛价 ${r.floor<=9999999?fmt(r.floor):'超出范围'}</p>
        <small>成本 ${fmt(r.oldCost)} → ${fmt(r.cost)} · 毛利率 ${pct(r.oldMargin)} → ${pct(r.margin)}<br>毛利 ${signed(r.profit)} 元 · 达标差额 ${fmt(r.extra)} 元 · 跟进 ${h(c.manager||'待指定')}</small>
        ${c.projects.map(b=>{
          const reason=!b.rev?'待关联':!b.changedIds?'本批'+b.state:b.changedIds.includes(g.id)?'本品有差异':b.state.endsWith('待更新')?'其他内容待更新':'本品一致'
          return `<small>${h(b.name)} · ${b.due} · ${h(b.owner)} ${b.rev?'V'+b.rev:''} · ${reason}</small>`
        }).join('')}
        ${recorded?btn('impact-product','查看当月最新单价'+I('right',14),'','text tiny',c.id,`data-month="${rec.month}" data-sku="${h(g.id)}"`):''}
      </div>`).join('')}
    </article>`).join('')||'<small>本批未找到涉及用量的匹配品项，可清空搜索返回学校列表。</small>'
    results.scrollTop=0
  }
  control.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
}
function impactView(rec,recorded=false){
  const projects=rec.schools.flatMap(c=>c.projects).sort(B.byDeadline)
  const stale=projects.filter(b=>b.state.endsWith('待更新'))
  const delta=rec.schools.reduce((n,c)=>n+c.after.profit-c.before.profit,0)
  const raw=rec.schools.map(c=>{
    const lines=B.impactLines(rec,c),change=c.after.profit-c.before.profit
    return `<details class="school-impact">
      <summary>${h(c.name)}　${c.grade} 级 · ${B.brands[c.brand]}<span>毛利 ${signed(change)} 元 · 低毛利 ${c.before.low} → ${c.after.low} 项</span></summary>
      <p>警戒线 ${c.threshold}% · 跟进 ${h(c.manager||'待指定')} · 综合毛利率 ${pct(c.before.margin)} → ${pct(c.after.margin)}</p>
      <small>${c.projects.map(b=>h(b.name)+' · '+b.due+' 截标 · '+h(b.owner)+' · '+(b.rev?'V'+b.rev+' ':'')+b.state+' '+b.reason).join('<br>')||'当时无同校同月项目'}</small>
      ${recorded?btn('impact-school','打开该校当月最新报价'+I('right',14),'','text tiny',c.id,`data-month="${rec.month}"`):''}
      ${lines.map(r=>`<div class="change-row">
          <div><b>${h(r.name)}　${tag(r.state,r.low?'pink':'')}</b>
          <small>成本 ${fmt(r.oldCost)} → ${fmt(r.cost)}<br>毛利率 ${pct(r.oldMargin)} → ${pct(r.margin)}</small></div>
          <div>售价 ${r.price!==r.oldPrice?fmt(r.oldPrice)+' → ':''}${fmt(r.price)} × ${r.qty!==r.oldQty?r.oldQty+' → ':''}${r.qty}
          <small>门槛价 ${r.floor<=9999999?fmt(r.floor):'超出范围'} · 差额 ${fmt(r.extra)} 元<br>毛利 ${signed(r.profit)} 元</small></div>
        </div>`).join('')}
    </details>`
  }).join('')
  return `<div class="impact-panel">
    <div class="split"><b>${recorded?'确认时':'试算'} · ${rec.month} C${rec.version}</b>${tag('涉及 '+rec.schools.length+' 所学校')}</div>
    <div class="split"><span>预计毛利合计变化</span><strong class="${delta<0?'risk':'green'}">${signed(delta)} 元</strong></div>
    <small>${stale.length?'待更新 '+stale.length+' 份 · 最早 '+stale[0].due+' 截标 · '+h(stale[0].name)+' V'+stale[0].rev+' · '+h(stale[0].owner):'此次涉及的学校中没有待更新的已关联标书'} · 待关联 ${projects.filter(b=>!b.rev).length} 份</small>
    ${recorded||rec.kind==='批量导入'?`<input type="search" id="impactFind" aria-label="按商品反查学校" placeholder="输入品名或编号，反查各校影响">
      <div id="productResults" hidden></div>`:''}
    <div id="schoolResults">${raw}</div>
    <small>仅计变更前或后有用量的品项。毛利变化包括同次调整的售价和用量，达标差额按调整后用量试算，不自动改价。</small>
  </div>`
}
function costReport(index,sku){
  const log=B.costLog(s)
  const i=index===''?W.monthSource(s).entries[0]?.i:Number(index)
  const rec=log[i]
  if(!rec){
    modal('调价影响 · '+s.month,`<p>本月尚无可查的成本变更。可导入示例或在商品「调整」中修改成本，确认前会显示逐校试算。</p>`,
      null,'',btn('history','全部成本记录','clock','text')+btn('import','导入调价','upload','soft'))
    return
  }
  const details=rec.schools?impactView(rec,true):alertBox('旧记录未保存逐校影响，仅展示当时记录的成本。')
  modal('调价影响 · '+rec.month,`<small>${time(rec.at)} · ${rec.kind||'批量导入'} · 历史记录，后续改价与项目进度请查看最新报价。</small>
    ${rec.origin?`<details><summary>旧表 ${h(rec.origin)} · ${rec.decisions.length} 项冲突已人工处理</summary>
    ${rec.decisions.map(([id,base,current,incoming,choice])=>`<p>${h(id)} · 原 ${fmt(base)} · 本机 ${fmt(current)} · 表内 ${fmt(incoming)} · ${choice==='current'?'保留本机':'采用表内'}</p>`).join('')||'两份修改不重叠。'}</details>`:''}
    <details><summary>成本变更 ${rec.items.length} 项</summary>${rec.items.map(([id,b,a],n)=>`<p class="split">${rec.sourceRows?'第 '+rec.sourceRows[n]+' 行 · ':''}${h(id)} ${h(B.catalog.find(r=>r.id===id)?.name)}<span>${fmt(b)} → ${fmt(a)}</span></p>`).join('')}</details>
    ${details}`,null,'',btn('history','全部成本记录','clock','text')+(rec.schools?btn('impact-export','导出内部明细','download','soft',i):''),true)
  if(rec.schools)bindProductSearch(rec,true)
  if(sku&&$('impactFind')){
    $('impactFind').value=sku
    $('impactFind').oninput()
  }
}
function history(){
  const log=B.costLog(s)
  modal('采购成本记录',`<p class="hint">按月从 C0 起算。各保留最近 20 批导入和 20 次单品成本修改，未变动的成本不升版。</p>
    <div class="pick-list">${log.map((rec,i)=>btn('cost-report',
      `<span class="grow">${rec.month} · ${rec.version?'C'+rec.version:'旧记录'} · ${rec.kind||'批量导入'} ${rec.items.length} 项<small>${time(rec.at)}</small></span>${I('right',16)}`,'','',i)).join('')||'<p class="hint">暂无调价记录，先导入成本或调整一个商品。</p>'}</div>`,null)
}
function reviewBanner(){
  const pending=B.pendingQuotes(s)
  if(!pending.length)return ''
  const {bid:b,diff}=pending[0]
  return `<div class="review-banner split"><div>${I('alert',18)}<div><strong>${pending.length} 份标书待更新</strong>
      <span>全部在册 · 最早 ${b.due} 截标</span>
    <small>${h(b.name)} · ${h(b.owner)} · <b>${b.month} 报价 V${b.quote.rev}</b> · ${h(diff.label)}（${h(diff.reasons)}）</small></div></div>
    ${btn('pending','查看影响'+I('right',15),'','amber-action')}</div>`
}
function withUnit(line,index){
  if(!line)return '—'
  return index===2?line[index]+(line[7]||''):fmt(line[index])
}
function fileBanner(){
  const files=(s.customerFiles||[]).filter(x=>B.fileReview(s,x.client,x.month))
  if(!files.length)return ''
  return `<div class="draft-alert split"><span>${files.length} 份已生成的客版内容有变 · ${h(files[0].name)}.csv</span>
    ${btn('files','复核客版','file','text')}</div>`
}
function fileDialog(){
  const files=s.customerFiles.map(x=>B.fileReview(s,x.client,x.month)).filter(Boolean)
  modal('已生成的客版 · 待复核',`<small>按学校和月份核对最近生成的一份。未读取磁盘文件，无法判断是否已发送。</small>
    ${files.map(({previous:x,diff})=>`<article class="review-card"><h3>${h(x.name)}.csv</h3>
      <small>生成于 ${time(x.at)} · 本机上次生成 → 当前报价</small>
      <b>${fmt(x.data.revenue)} → ${fmt(diff.after.revenue)} 元 · ${h(diff.reasons)}</b>
      <small>${diff.items.slice(0,8).map(r=>h(r.name)).join('、')}${diff.items.length>8?' 等':''}</small>
      ${btn('impact-school','查看当前报价','','soft',x.client,`data-month="${x.month}"`)}</article>`).join('')}`,null)
}
function difference(diff,open=false,sku=''){
  if(!diff?.changed)return ''
  const {before:a,after:b}=diff
  const changes=diff.items.slice().sort((a,b)=>Number(b.id===sku)-Number(a.id===sku)).map(r=>{
    const lines=[[1,'售价'],[2,'用量'],[3,'成本']].filter(([i])=>r.from?.[i]!==r.to?.[i])
    const spec=r.reasons.includes('品名或规格')?`<small>${h(r.from.slice(4).join(' '))} → ${h(r.to.slice(4).join(' '))}</small>`:''
    return `<div class="change-row${sku===r.id?' review-focus':''}"><b>${h(r.name)} ${sku===r.id?tag('当前商品','green-tag'):''}<small>${h(r.id)} · ${r.reasons.join('、')}</small></b>
      <div>${lines.map(([i,label])=>`<div>${label}　${h(withUnit(r.from,i))} → ${h(withUnit(r.to,i))}</div>`).join('')}${spec}</div></div>`
  }).join('')
  const value=(k,v)=>h(k==='brand'?B.brands[v]:k==='threshold'?v+'%':v)
  return `<div class="diff">
    <div class="row wrap-row">${tag(diff.label,diff.external?'pink':'amber')}<b>${h(diff.reasons)}</b></div>
    <div class="compare">
      <span>内部复核</span><b>项目快照${a.costVersion!=null?' · C'+a.costVersion:''}</b><b>当前试算 · C${b.costVersion}</b>
      ${[['收入（元）','revenue',fmt],['毛利（元）','profit',fmt],['综合毛利率','margin',pct],['低毛利项','low',String]].map(([label,key,format])=>`<span>${label}</span><b>${format(a[key])}</b><b>${format(b[key])}</b>`).join('')}
    </div>
    ${diff.fields.map(f=>`<p>${f.label}　${value(f.key,f.from)} → ${value(f.key,f.to)}</p>`).join('')}
    ${changes?`<details ${open?'open':''}><summary>逐品差异 · ${diff.items.length} 项</summary>${changes}</details>`:''}
    <small>${diff.external?'复核对客文件、跟进草稿及组卷附件，确认后按需重新导出。':'对客文件内容未变，复核内部毛利即可。'} 预计毛利变化 ${signed(diff.profit)} 元。</small>
  </div>`
}
function pendingDialog(){
  const list=B.pendingQuotes(s)
  modal('待更新标书 · '+list.length+' 份',`<p class="hint">全部学校与月份，按截标日从早到晚排列。打开项目后可复核关联，原快照保留。</p>
    ${list.map(({bid:b,diff})=>`<article class="review-card"><div class="split"><h3>${h(b.name)}</h3>${btn('open-bid','进入项目','','soft',b.id)}</div>
      <small>${b.due} 截标 · ${h(b.owner)} · ${h(diff.before.name)} · ${b.month} · V${b.quote.rev}</small>
      ${difference(diff,list.length===1)}</article>`).join('')}`,null,'','',true)
}
function versions(){
  const b=activeBid(),all=[b.quote,...(b.history||[])].filter(Boolean)
  modal('报价版本 · '+b.name,`<p class="hint">按本项目的确认顺序留存，历史版只读。切换客户或报价月份后需重新关联。</p>
    ${all.map(q=>{
      const d=q.data,prior=all.find(x=>x.rev===q.rev-1)
      const diff=prior&&prior.data.client===d.client&&prior.data.month===d.month?B.compareQuotes(prior.data,d):null
      return `<article class="review-card"><div class="split"><h3>V${q.rev}　${h(d.name)} · ${d.month}</h3>${tag(q===b.quote?'当前关联':'已归档',q===b.quote?'green-tag':'')}</div>
        <small>${time(q.at)} · ${B.brands[d.brand]} · ${d.grade?h(d.grade)+' 级':'分级未记录'} · 警戒线 ${d.threshold}% · ${d.costVersion==null?'成本版本未记录':'成本 C'+d.costVersion}</small>
        <p>报价 ${fmt(d.revenue)} 元　成本 ${fmt(d.cost)} 元　毛利率 ${pct(d.margin)}</p>
        ${diff?`<small>较 V${prior.rev}　${h(diff.reasons)}　毛利变化 ${signed(diff.profit)} 元</small>`:''}
        <details><summary>快照原值 · ${d.count} 项 · 低毛利 ${d.low} 项</summary>
        ${d.lines.map(([id,price,qty,cost,name,,,unit])=>`<div class="change-row"><b>${h(name||B.catalog.find(r=>r.id===id)?.name)} <small>${h(id)}</small></b><div>售价 ${fmt(price)} × ${qty}${h(unit)}<small>成本单价 ${fmt(cost)} 元</small></div></div>`).join('')}</details>
      </article>`
    }).join('')}`,null,'','',true)
}
function exportDialog(bid,sku=''){
  const id=bid?.client||s.active,month=bid?.month||s.month
  const c=B.clientOf(s,id),rows=B.sheet(s,id,month),sum=B.summary(rows)
  const projects=s.bids.filter(b=>b.client===id&&b.month===month)
  const prev=!bid&&B.customerFile(s,id,month),review=prev&&B.fileReview(s,id,month)
  if(!sum.count){toast('没有可报价品项，请先恢复月用量');return}
  modal(bid?(bid.quote?'复核标书报价':'关联月度报价'):'导出客户报价',`<div class="preview">
    <div class="split"><b>${h(c.name)}</b>${tag(B.brands[c.brand],'green-tag')}</div>
    <div class="split">${month}　${sum.count} 个品项 <strong>¥${fmt(sum.revenue)}</strong></div>
  </div>
  <p>${bid?'关联当前全量报价，旧版留档。不会自动发送、替换附件或送标。':'导出完整月度报价 CSV，忽略当前筛选，排除用量为 0 的商品。文件不含采购成本、毛利和内部备注。'}</p>
  ${bid?`<div class="review-project"><b>${h(bid.name)}</b><small>${h(bid.owner)} · ${bid.due} 截标 · ${bid.quote?'项目快照 V'+bid.quote.rev:'尚未关联'} · 当前成本 ${B.costCode(s,month)}</small></div>`:select('同时关联投标项目（可选）','linkProject',opt('','仅下载报价','')+projects.map(b=>opt(b.id,b.name+(b.quote?'（现 V'+b.quote.rev+'）':''))).join(''))+(!projects.length?'<small>没有同校同月项目，可在投标协作中新建。</small>':'')}
  ${prev?alertBox('上次生成 '+h(prev.name)+'.csv。'+(review?'本次变动 '+h(review.diff.reasons)+'，确认后生成第 '+(prev.edition+1)+' 版。':'对客内容相同，沿用文件版次。'),review?'warn':''):''}
  <div id="versionPreview"></div>
  ${sum.low?`${alertBox('有 '+sum.low+' 项低于 '+c.threshold+'% 警戒线，请复核后确认。','warn')}<details><summary>查看低毛利明细</summary>${rows.filter(r=>r.low).map(r=>`<div class="split detail-line">${r.name} <span class="risk">${pct(r.margin)}</span></div>`).join('')}</details>`:''}`,()=>{
    if(sum.low&&!$('ack').checked)throw Error('请先确认低毛利风险')
    const selected=bid?.id||get('linkProject')
    if(selected){
      const project=projects.find(b=>b.id===selected)
      if(project?.quote&&B.quoteReview(s,project).changed&&!$('replaceAck')?.checked)throw Error('请核对差异并确认新版本')
      B.linkBid(s,selected,id,month,true);selectedBid=selected
    }
    const file=!bid&&B.prepareCustomerFile(s,id,month)
    save()
    if(file)download(file.name,file.content)
    close();render()
    const linked=selected?(temporary?'关联仅在本页生效':'已关联报价'):''
    toast([file?'已生成客版，请核对下载':'',linked].filter(Boolean).join(' · '))
  },bid?'确认关联':'确认导出','<div class="quote-checks" id="quoteChecks"></div>',true)
  $('modal').classList.add(bid?'snapshot-dialog':'customer-dialog')
  function showVersion(){
    const b=bid||projects.find(x=>x.id===get('linkProject')),diff=b&&B.quoteReview(s,b)
    $('submit').disabled=!!bid&&!!diff&&!diff.changed
    $('versionPreview').innerHTML=!b?'':!b.quote?alertBox('确认后关联为 V'+B.nextRevision(b)) :
      !diff.changed?alertBox('与 V'+b.quote.rev+' 一致，保留当前版本。') : difference(diff,true,sku)
    // 每次切换关联对象都重新核对，不沿用上一项目的确认。
    $('quoteChecks').innerHTML=(diff?.changed?`<label class="ack"><input type="checkbox" id="replaceAck">已核对差异，归档 V${b.quote.rev} 并关联 V${B.nextRevision(b)}</label>`:'')+
      (sum.low?`<label class="ack"><input id="ack" type="checkbox">已复核并接受 ${sum.low} 项低毛利风险（警戒线 ${c.threshold}%）</label>`:'')
  }
  if(!bid)$('linkProject').onchange=showVersion
  showVersion()
}
function clientPage(){
  $('main').innerHTML=heading('客户管理',btn('new-client','新增客户','add','primary'))+`
  <section class="panel">
    <div class="panel-title"><h2>学校客户 ${tag(s.clients.length+' 家')}</h2><span class="hint">综合毛利按当月实际报价与模拟用量测算</span></div>
    <div class="client-list">${s.clients.map(c=>{
      const summary=B.summary(B.sheet(s,c.id))
      const last=B.latestDraft(s,c.id),issues=last?B.draftIssues(s,last):[]
      return `<article class="client-row">
        <div class="company"><strong>${h(c.name)} ${tag(c.grade+' 级','level')}</strong><small>${B.brands[c.brand]}　${h(c.contact)} · 跟进 ${h(c.manager||'待指定')}</small><p>${h(c.note)||'尚未设置维护计划'}</p></div>
        <div><small>月度报价总额（元）</small><b>${fmt(summary.revenue)}</b>${btn('open-quote','查看报价'+I('right',14),'','text tiny',c.id)}</div>
        <div><small>综合毛利率</small><b class="${summary.margin<c.threshold?'risk':'green'}">${pct(summary.margin)}</b><small>警戒线 ${c.threshold}%　低毛利 ${summary.low} 项</small>${btn('compare-months','两月对照','','text tiny',c.id)}</div>
        <div class="client-actions"><div class="row">${btn('edit-client','编辑','','',c.id)}${btn('draft','跟进草稿','chat','soft',c.id)}</div>
        ${issues.length?btn('load-draft',B.brands[last.brand]+'旧稿待复核'+I('right',14),'','text tiny',s.follow.indexOf(last)):`<small>${last?h(last.month)+' · '+B.brands[last.brand]+'草稿已保存':'本月暂无跟进草稿'}</small>`}</div>
      </article>`
    }).join('')}</div>
  </section>`
}
function editClient(id){
  const original=B.clientOf(s,id||'-')
  const c=original||{name:'',contact:'',grade:'B',brand:'永润',threshold:16,note:'',scale:60}
  modal(original?'编辑客户档案':'新增学校客户',`
    ${field('学校名称','schoolName',c.name,'required maxlength="32"')}
    ${field('内部跟进负责人','manager',c.manager||'','maxlength="20" placeholder="未指定，可留空"')}
    <div class="grid">${field('对接人称呼','contact',c.contact,'required maxlength="20"')+select('对外品牌','brand',Object.keys(B.brands).map(v=>opt(v,B.brands[v],c.brand)).join(''))}
    ${select('客户分级','grade',Object.entries(B.grades).map(([v,n])=>opt(v,v+' 级 · '+n+'%',c.grade)).join(''))}
    ${field('低毛利警戒线（%）','threshold',c.threshold,'required min="1" max="80" step="0.1"','number')}</div>
    <p class="hint">分级由人工评定。切换级别会带入示例警戒线，可再修改。新警戒线对该校所有月份生效。</p>
    ${txt('维护计划 / 跟进偏好','note',c.note,3,240)}
    ${original?'':alertBox('新客户使用 200 项模拟清单和基准用量的 60%，可逐项调整。')}`,()=>{
      const name=get('schoolName'),contact=get('contact'),threshold=Number(get('threshold'))
      if(!name||!contact||!Number.isFinite(threshold)||threshold<1||threshold>80)throw Error('请填写名称、称呼和 1% 至 80% 的警戒线')
      if(s.clients.some(v=>v.name===name&&v.id!==id))throw Error('学校名称重复')
      Object.assign(c,{name,contact,threshold,manager:get('manager'),brand:get('brand'),grade:get('grade'),note:get('note')})
      if(!original){c.id='S'+(s.clients.length+1);s.clients.push(c)}
      finish('客户档案已保存')
    })
}
function validateDraft(c,brand,value){
  B.checkDraft(brand,c.brand,value,$('ack')?.checked)
  if(s.clients.some(x=>x.id!==c.id&&!c.name.includes(x.name)&&value.includes(x.name)))throw Error('内容含其他学校全名，请核实收件方')
  if(/采购成本|毛利率|警戒线|达标底价/.test(value))throw Error('内容含内部测算字段，请核对后移除')
}
function draftDialog(id,brand,previous,month=previous?.month||s.month){
  const c=B.clientOf(s,id)
  brand=brand||c.brand
  const records=s.follow.filter(f=>f.client===id)
  const issues=previous?B.draftIssues(s,previous):[]
  const basis=B.draftBasis(s,c,month)
  const title=`<div class="split"><b>${h(c.name)}　${month}</b>${tag('档案品牌 · '+B.brands[c.brand],'green-tag')}</div>
    <small>跟进 ${h(c.manager||'待指定')} · 当前报价 ${basis.count} 项 · ${fmt(basis.revenue)} 元</small>`
  if(issues.length){
    modal('旧草稿待复核',title+alertBox('变化或待核对字段　'+issues.join('、')+'。原文只读，请按原月份和当前档案重建，核对后再复制。','warn')+
      `<div><small>${time(previous.at)} · ${B.brands[previous.brand]} · ${previous.basis?'当时报价 '+fmt(previous.basis.revenue)+' 元':'旧记录'}</small>
      <p class="old-draft">${h(previous.text)}</p></div>`,
      null,'',btn('refresh-draft','按原月份重建','reset','primary',id,`data-month="${month}"`))
    return
  }
  modal('双品牌跟进草稿',title+`
    <div class="segmented">${Object.keys(B.brands).map(k=>ctl('brand',B.brands[k],k===brand?'selected':'',k,`data-client="${id}" data-month="${month}"`)).join('')}</div>
    <p class="hint">${previous?'已载入历史文本，请核对手工措辞和金额。':'使用所示月份报价。切换品牌将重新生成文本。'}草稿仅保存在本机，不会自动发送。</p>
    ${txt('跟进内容','draft',previous?.text||B.draft(s,c,brand,month),7,1200)}
    ${brand===c.brand?'':'<label class="ack"><input type="checkbox" id="ack">本次采用不同于客户档案的品牌，我已核对</label>'}
    ${records.length?`<details><summary>已保存的跟进草稿（${records.length}）</summary>${records.map(f=>btn('load-draft',h(f.month)+'　'+B.brands[f.brand]+'　'+time(f.at)+(B.draftIssues(s,f).length?' · 待复核':''),'file','plain record',s.follow.indexOf(f))).join('')}</details>`:''}`,()=>{
      const text=get('draft')
      validateDraft(c,brand,text)
      s.follow.unshift({client:id,brand,text,month,basis,at:new Date().toISOString()})
      finish('已保存本地草稿，未发送')
    },'保存草稿',btn('copy','复制文本','copy','text'))
}

function activeBid(){return s.bids.find(b=>b.id===selectedBid)||s.bids[0]}
function conflictsNotice(b){
  const conflicts=B.conflicts(s,b)
  return conflicts.length?alertBox(conflicts.map(r=>`<b>排期冲突</b>　${h(b.owner)} 在 ${r.from} 至 ${r.to} 同时负责「${h(r.other.name)}」`).join('<br>'),'warn'):`<div class="safe">${I('check',16)}未发现同一负责人排期重叠</div>`
}
let planDate='2026-12-17'
function planBar(){
  const plan=B.workPlan(s,planDate)
  const first=plan.find(x=>x.unresolved&&x.left>=0)
  const overdue=plan.filter(x=>x.unresolved&&x.left<0).length
  return `<div class="plan-bar split">
    <div><small>全部在册 · 模拟排查日 ${planDate} · ${plan.filter(x=>x.unresolved).length} 份未结 ${overdue?'· 已过截标 '+overdue+' 份':''}</small>
      ${first?`<div class="first-due"><b>最早截标 ${first.b.due}</b><button type="button" class="text" data-act="first-due" data-id="${h(first.b.id)}">${h(first.b.name)}${I('right',14)}</button><span>${h(first.b.owner)} · 缺件或待核 ${first.missing.length} 项 · 报价${first.quote}</span></div>`:'<b>未发现尚未截标的待办，请核对实际交付。</b>'}</div>
    <div class="row wrap-row">${btn('library','资料目录','file','soft')}${btn('plan','截标安排','calendar','soft')}</div></div>`
}
function dueText(n){
  return n<0?'已过截标 '+(-n)+' 天':n?'距截标 '+n+' 天':'当日截标'
}
function planDialog(){
  modal('截标安排 · 全部项目',`<div class="plan-date">${field('模拟排查日','planDate',planDate,'required','date')}
    <small>按截标日优先，过期项目列在末尾。排查日仅供本页模拟。空档按在册制作人的完整日历天数计算，含首尾日，不早于原开始日和排查日。</small></div>
    <div id="workPlan" class="stack"></div>
    <p class="hint">同名视为同一人。候选不含已排的重叠区间，未核实工时、休假、资质、证明到手时间和截标时刻。仅供人工协调，不能保证按时送标。</p>`,null,'','',true)
  function update(){
    const date=get('planDate')
    if(!B.validDate(date)){$('workPlan').innerHTML=alertBox('请填写有效排查日','warn');return}
    planDate=date
    $('workPlan').innerHTML=B.workPlan(s,planDate).map(({b,missing,clashes,quote,left,span,untilEnd,options,reprint})=>`
      <article class="review-card"><div class="split"><h3>${h(b.name)}</h3>${btn('open-bid','进入项目','','text',b.id)}</div>
      <div class="row wrap-row">${tag(dueText(left),left<=0?'pink':'amber')} <b>${b.due} 截标</b> ${h(b.owner)} · ${b.start} 至 ${b.end} · ${span} 天</div>
      ${untilEnd<0&&left>=0?alertBox('已过计划完稿日，请核对实际进度。','warn'):''}
      <p>${b.month} 报价${quote} ${b.quote?'V'+b.quote.rev:''}${quote==='待更新'?' · '+B.quoteReview(s,b).label:''}</p>
      ${reprint?alertBox('第 '+b.assembly.edition+' 版组卷清单已变化，待重新导出。','warn'):''}
      ${missing.length?`<div class="blockers">${missing.map(d=>`<div>${tag(d.status,d.status==='已过期'?'pink':'amber')} ${h(d.name)}${d.status==='待补齐'&&!Object.hasOwn(b.changes,d.name)?'':' · '+h(d.note)}</div>`).join('')}</div>`:'<small>其他材料无登记缺口</small>'}
      ${clashes.length?`${conflictsNotice(b)}
        ${options.map((o,i)=>`<div class="slot split"><div>${h(o.owner)} · ${o.start} 至 ${o.end}<small class="${o.slack?'':'risk'}">${o.slack?'距截标余 '+o.slack+' 天':'零缓冲 · 当天完稿，须核对截标时刻'}</small></div>
          ${btn('use-slot','预填排期','','soft',b.id,`data-slot="${i}"`)}</div>`).join('')||'<small class="risk">按原工期无完整空档，请人工协调人选或重新评估工期。</small>'}`:''}
      </article>`).join('')
  }
  $('planDate').oninput=update
  update()
  $('modal').addEventListener('close',()=>{if(page==='bids')render()},{once:true})
}
function useSlot(id,el){
  const b=s.bids.find(x=>x.id===id)
  const slot=B.scheduleOptions(s,b,planDate)[Number(el.dataset.slot)]
  if(!slot)throw Error('排期已改变，请重新排查')
  editBid(id,slot)
}
function bidPage(){
  const b=activeBid(),docs=B.materials(s,b),missing=docs.filter(r=>!r.ready).length
  const status=B.quoteStatus(s,b),ready=status==='已关联',diff=B.quoteReview(s,b)
  $('main').innerHTML=heading('投标协作',btn('new-bid','新建项目','add')+btn('assembly','导出组卷清单','download','primary'),false)+`
  ${planBar()}
  <div class="bid-layout">
    <aside class="panel"><div class="panel-title"><h2>并行项目 ${tag(s.bids.length)}</h2><small>按截标日</small></div>
    ${s.bids.slice().sort(B.byDeadline).map(item=>{
      const n=B.materials(s,item).filter(r=>!r.ready).length
      const conflict=B.conflicts(s,item).length>0
      const checks=B.delivery.list(s,item).filter(x=>x.state!=='已回签').length
      return ctl('bid',`<strong>${h(item.name)}</strong><small>${h(item.owner)}　${item.due} 截标</small><div class="row">${n?tag(n+' 项待处理','amber'):tag('资料齐备','green-tag')}${conflict?tag('排期冲突','pink'):''}</div>
        <small>${item.month}　${item.quote?'V'+item.quote.rev+' · '+B.quoteStatus(s,item):'报价待关联'}${checks?' · 分批待核 '+checks+' 项':''}</small>`,item.id===b.id?'bid-item chosen':'bid-item',item.id,'aria-pressed="'+(item.id===b.id)+'"')
    }).join('')}</aside>
    <section class="panel bid-main" tabindex="-1" aria-label="当前项目">
      <div class="split project-title"><h2>${h(b.name)}</h2>${btn('edit-bid','编辑排期','edit','text',b.id)}</div>
      <div class="project-info">${I('clock',16)}<span>${h(b.owner)}</span><span>制作 ${b.start} 至 ${b.end}</span><b>截标 ${b.due}</b></div>
      ${conflictsNotice(b)}
      ${b.assembly?`<div class="assembly-status">${B.assemblyChanged(s,b)?alertBox('内部组卷清单第 '+b.assembly.edition+' 版内容已变化，请核对后重新导出。','warn'):'<small>内部组卷清单第 '+b.assembly.edition+' 版 · 与当前记录一致 · '+time(b.assembly.at)+'</small>'}</div>`:''}
      <div class="linked split${diff?.changed?' needs-review':''}"><div><b>${b.month} 月度报价　</b>${tag(status,ready?'green-tag':'amber')}
      <small>${h(B.clientOf(s,b.client).name)}${b.quote?'　快照 V'+b.quote.rev+'　¥'+fmt(b.quote.data.revenue):'　尚未关联报价快照'}</small>
      ${diff?.changed?`<small>快照成本 ${diff.before.costVersion!=null?'C'+diff.before.costVersion:'未记录'} → 当前成本 ${B.costCode(s,b.month)}　当前报价 ¥${fmt(diff.after.revenue)}</small>`:''}
      ${diff?.changed?`<small class="risk">${diff.label} · ${h(diff.reasons)} · 毛利 ${signed(diff.profit)} 元</small>`:''}</div>
      <div class="actions">${btn('bid-quote','查看报价','','text')}${b.quote||b.history?.length?btn('versions','版本记录','','text'):''}${b.quote?btn('check-file','核对客版','file','soft'):''}${ready?'':btn('link',b.quote?'更新关联':'关联报价','link','soft')}</div></div>
      ${drops.panel(s,b)}
      <div class="split material-title"><h2>组卷资料　<span>已就绪 ${docs.length-missing} / ${docs.length}</span></h2>${btn('extract','提取要求','spark','primary')}</div>
      <div class="materials">${docs.map((d,i)=>`<div class="material${d.status==='已过期'?' expires':''}">
        <span class="muted">${B.folders[d.group]}</span><div><strong>${h(d.name)}</strong><small>${h(d.note)}</small></div>
        ${tag(d.status==='已过期'?'截标时已过期':d.status,d.ready?'green-tag':d.status==='已过期'?'pink':'amber')}
        ${d.name===B.priceDoc?(ready?btn('versions','查看','','text'):btn('link','关联','','text')):btn('verify','核验','','text',i)}
      </div>`).join('')}</div>
      <p class="hint">按截标日校验示例资料有效期。手工核验只登记本项目的状态和备注，实际文件需线下复核。</p>
    </section></div>`
  const aside=document.querySelector('.bid-layout aside'),chosen=aside.querySelector('.chosen')
  if(chosen&&aside.scrollWidth>aside.clientWidth)aside.scrollLeft=chosen.getBoundingClientRect().left-aside.getBoundingClientRect().left-1
}
function editBid(id,slot=null){
  const orig=s.bids.find(b=>b.id===id)
  const b=orig||B.createBid('B'+(s.bids.length+1),'',s.active,'林晓',s.month+'-16',s.month+'-20',s.month+'-23','',s.month)
  modal(orig?'编辑项目与排期':'新建投标项目',`
    ${slot?alertBox('仅预填候选。原安排为 '+h(b.owner)+' · '+b.start+' 至 '+b.end+'，保存后才生效。请核实实际工时、资质和截标时刻。','warn'):''}
    ${field('项目名称','bidName',b.name,'required maxlength="50"')}
    <div class="grid">${select('学校客户','bidClient',s.clients.map(c=>opt(c.id,c.name,b.client)).join(''))}
    ${field('报价月份','bidMonth',b.month,'min="2020-01" max="2099-12" required','month')}
    ${field('制作负责人','owner',b.owner,'required maxlength="16"')}
    ${field('截标日','due',b.due,'required','date')}
    ${field('开始日','start',b.start,'required','date')}
    ${field('完稿日','end',b.end,'required','date')}</div>
    <div id="schedule"></div>
    ${orig?'<p class="hint">换校或换月会归档报价并解除关联。改截标日时保留缺口和原核验依据，已核验材料需复查。换校不沿用原校证明与备注。</p>':'<p class="hint">新建后可粘贴标书条款，提取要求并确认组卷资料。</p>'}`,()=>{
      const changed=readSchedule(b)
      B.checkBid(changed)
      if(!/^20[2-9]\d-(0[1-9]|1[0-2])$/.test(changed.month))throw Error('请填写有效报价月份')
      if(s.bids.some(o=>o.name===changed.name&&o.id!==changed.id))throw Error('项目名称重复')
      if(B.conflicts(s,changed).length&&!$('keepConflict')?.checked)throw Error('请调整负责人、制作区间，或确认暂时保留冲突')
      if(b.client!==changed.client||b.month!==changed.month)B.archiveQuote(changed)
      if(b.client!==changed.client||b.due!==changed.due)changed.changes=B.reviewMaterials(b,b.docs,'截标日已变更',b.client!==changed.client)
      Object.assign(b,changed)
      if(!orig)s.bids.push(b)
      selectedBid=b.id
      finish('已保存项目排期')
    },'保存项目')
  function readSchedule(item){
    return {...item,name:get('bidName'),client:get('bidClient'),month:get('bidMonth'),owner:get('owner'),start:get('start'),end:get('end'),due:get('due')}
  }
  function check(){
    const data=readSchedule(b)
    $('schedule').innerHTML=conflictsNotice(data)+(B.conflicts(s,data).length?'<label class="ack"><input type="checkbox" id="keepConflict">知悉排期冲突，暂时保留</label>':'')+
      (data.end&&data.end===data.due?alertBox('完稿日与截标日相同，零缓冲。保存前请核对具体截止时刻。','warn'):'')
  }
  if(slot)for(const k of ['owner','start','end'])$(k).value=slot[k]
  for(const k of ['owner','start','end','due'])$(k).addEventListener('input',check)
  check()
}
let proposal=[]
function extractDialog(){
  const b=activeBid()
  modal('提取标书要求',`${txt('粘贴招标要求原文','terms',b.text,5,6000)}
    <div class="split"><small>按关键词匹配。请逐句核对遗漏、否定及附加条件。</small>${btn('parse','重新提取','spark','soft')}</div>
    <div id="proposed"></div>
    <div class="row add-material"><input id="additional" aria-label="补充资料名称" placeholder="手动补充材料名称" maxlength="50"><select id="folder" aria-label="分卷">${B.folders.map((t,i)=>opt(i,t,0)).join('')}</select>${btn('append','添加','add')}</div>
    <label class="ack"><input type="checkbox" id="reviewed">已核对原文及所有未识别条款，确认替换本项目材料清单。报价明细表将始终附入。</label>`,()=>{
      if(!$('reviewed').checked)throw Error('请先核对原文与清单')
      if(get('additional'))throw Error('请先添加补充材料或清空输入框')
      const docs=proposal.filter((d,i)=>$('doc'+i).checked)
      if(!docs.length)throw Error('请至少选中或补充一项资料')
      const original=b.text
      b.text=get('terms');b.docs=docs
      b.changes=B.reviewMaterials(b,docs,original!==b.text?'招标要求已变更':'')
      finish('已按人工复核结果更新资料清单')
    },'应用清单','',true)
  parseTerms(true)
}
function parseTerms(first=false){
  const result=B.extract(get('terms'))
  proposal=result.docs.map(d=>({...d}))
  if(first)for(const d of activeBid().docs)if(!proposal.some(v=>v.name===d.name))proposal.push({...d})
  $('proposed').innerHTML=`<div class="stack">${result.unknown.length?alertBox('待人工解读 '+result.unknown.length+' 句<br>'+result.unknown.map(h).join('<br>'),'warn'):''}
    <b>匹配 ${result.docs.length} 项，勾选需要组卷的资料</b>
    <div id="doclist"></div><small>重新提取会重建候选清单。原文变化后，手工资料需重新核验。</small></div>`
  proposal.forEach((d,i)=>addDocRow(d,i,first?activeBid().docs.some(x=>x.name===d.name):true))
  $('reviewed').checked=false
  $('submit').disabled=false
}
function addDocRow(d,i,checked=true){
  $('doclist').insertAdjacentHTML('beforeend',`<label class="doc-choice"><input id="doc${i}" type="checkbox" ${checked?'checked':''}><div><b>${h(d.name)}</b>　${tag(B.folders[d.group])}<small>${h(d.source)}</small></div></label>`)
}
function appendDoc(){
  const name=get('additional')
  if(!name)throw Error('请填写材料名称')
  if($('submit').disabled)throw Error('原文已修改，请先重新提取')
  if(proposal.some(d=>d.name===name))throw Error('该材料已在候选清单中')
  const d={name,group:Number(get('folder')),source:'人工补充'}
  proposal.push(d);addDocRow(d,proposal.length-1);$('additional').value='';$('reviewed').checked=false
}
function libraryDialog(name){
  const names=B.fileNames(s)
  modal('共享资料目录',`<p class="hint">模拟文件索引，仅登记版本和有效期，不含原件。适用范围内最近登记的一版供核验，原项目引用保留。报价明细表单独管理。</p>
    ${select('材料名称','fileName',names.map(n=>opt(n,n,name)).join(''))}
    <div id="fileList" class="stack"></div>`,null,'',btn('register-file','登记新版','add','primary'),true)
  function refresh(){
    const key=get('fileName')
    const records=B.library(s).filter(x=>x.name===key)
    const refs=B.references(s,key,'*')
    $('fileList').innerHTML=`<div><h3>版本与有效期</h3>
      ${records.map(x=>`<div class="change-row"><div>${h(B.fileLabel(s,x))}<small>${x.at?time(x.at):'默认合成资料'}</small></div>${tag(refs.filter(r=>r.doc.ref===x.rev).length+' 份引用')}</div>`).join('')||'<p>尚无共享版，可登记新版。</p>'}</div>
      <div><h3>项目引用 · 按截标日</h3>${refs.map(({b,doc})=>`<div class="change-row"><div><b>${h(b.name)}</b>　${tag(doc.status,doc.ready?'green-tag':'amber')}
        <small>${b.due} 截标 · ${h(b.owner)}<br>${h(doc.note)}</small></div>${btn('open-bid','进入项目','','text',b.id)}</div>`).join('')||'<small>没有项目使用此材料。</small>'}</div>`
  }
  $('fileName').onchange=refresh
  refresh()
}
function registerDialog(){
  const name=get('fileName')
  modal('登记共享材料 · '+name,`
    ${field('文件版本标识','fileCode','','required maxlength="50" placeholder="例如 12 月补件第 2 版"')}
    <div class="grid">${select('适用范围','fileScope',s.clients.map(c=>opt(c.id,c.name,activeBid().client)).join('')+opt('*','全部学校',''))}
    ${field('有效至（含当日）','fileExpires','','required','date')}</div>
    <div id="fileImpact"></div>
    ${alertBox('同名材料在所选范围内以本次登记为最新版本。不会自动替换标书附件。请先核实适用条件、原件和有效期。','warn')}
    <label class="ack"><input type="checkbox" id="ack">已核实版本、范围与涉及项目，确认登记</label>`,()=>{
      if(!$('ack').checked)throw Error('请核实影响后再登记')
      const file=B.registerFile(s,{name,scope:get('fileScope'),expires:get('fileExpires'),code:get('fileCode')})
      save();render();libraryDialog(file.name)
    },'确认登记','',true)
  function refresh(){
    $('ack').checked=false
    const refs=B.references(s,name,get('fileScope')),expires=get('fileExpires')
    $('fileImpact').innerHTML=`<b>涉及 ${refs.length} 份项目清单</b>${refs.map(({b,doc})=>{
      const state=doc.ready&&!doc.ref?'项目自备，保持原核验':expires&&expires<b.due?'不能覆盖截标日':doc.ref?'原 M'+doc.ref+' 待复核':'可供核验'
      return `<div class="change-row"><div>${h(b.name)}<small>${h(b.owner)} · ${b.due} 截标</small></div><div>${tag(state,state==='不能覆盖截标日'?'pink':'amber')}</div></div>`
    }).join('')}`
  }
  for(const k of ['fileScope','fileExpires','fileCode'])$(k).oninput=refresh
  refresh()
}
function verifyMaterial(i){
  const b=activeBid(),d=B.materials(s,b)[i],file=d.candidate
  const previous=Object.hasOwn(b.changes,d.name)?b.changes[d.name]:null
  const mode=file&&file.expires>=b.due&&(!previous?.ready||d.ref)?'shared':previous?.ready&&!d.ref?'ready':'missing'
  modal('核验项目资料',`<b>${h(d.name)}　${tag(d.status)}</b><p>${h(d.source)}</p>
    <small>${h(b.name)} · 截标日 ${b.due}<br>${h(d.note)}</small>
    ${select('核验结果','verified',(file?opt('shared','引用目录 M'+file.rev+' · '+file.code,mode):'')+opt('ready','本项目自备，已核验有效',mode)+opt('missing','待补齐或需重新核验',mode))}
    <div id="fileCheck"></div>
    ${field('登记备注（自备版本或缺口必填）','evidence',previous?.note||'','maxlength="120"')}
    ${alertBox('请核对实际文件、适用范围和完整性。确认只更新本项目，不自动组卷。')}`,()=>{
      const mode=get('verified')
      if(mode==='shared'&&!$('ack').checked)throw Error('请核对实际文件并确认引用')
      B.verifyFile(s,b,d.name,{mode,ref:file?.rev,expires:$('expires')?.value||'',undated:!!$('undated')?.checked,note:get('evidence')})
      finish('已登记本项目核验结果')
    },'确认登记',btn('library-for','查看目录','','text',i))
  function refresh(){
    const mode=get('verified')
    $('fileCheck').innerHTML=mode==='shared'?alertBox(h(B.fileLabel(s,file)),file.expires<b.due?'warn':'')+
      '<label class="ack"><input type="checkbox" id="ack">已核对共享文件，确认本项目引用</label>':
      mode==='ready'?field('本项目自备文件有效至','expires',previous?.expires||'','','date')+
      `<label class="ack"><input type="checkbox" id="undated" ${previous?.undated?'checked':''}>已核实该文件无到期日</label>`:''
    if($('undated')){
      const sync=()=>{$('expires').disabled=$('undated').checked;if($('undated').checked)$('expires').value=''}
      $('undated').onchange=sync
      sync()
    }
  }
  $('verified').onchange=refresh
  refresh()
}
function checkQuoteFile(){
  const b=activeBid(),q=b.quote
  if(!q)throw Error('请先关联报价')
  let accepted=null
  modal('核对组卷客版',`<div class="preview">
    <b>${h(b.name)} · V${q.rev}</b>
    <small>${h(q.data.name)} · ${B.brands[q.data.brand]} · ${b.month} · ${q.data.lines.length} 项 · ¥${fmt(q.data.revenue)}</small>
    ${b.quoteFileProof?.rev===q.rev?`<small>上次相符 ${time(b.quoteFileProof.at)} · 换文件请重新核对</small>`:''}</div>
    <label>选择本工具导出的模拟客版 CSV（最多 250 KB）<input type="file" id="attachment" accept=".csv,text/csv"></label>
    <div id="fileResult" class="stack" aria-live="polite"></div>
    <p class="hint">仅在本机核对所选文件，按原行序和格式比较，允许 UTF-8 BOM 和常见换行差异。请勿选择真实文件。确认后只记版本和时间，不保存文件或路径，不自动替换附件、换版或送标。</p>`,()=>{
      if(!accepted||accepted.file!==$('attachment').files[0])throw Error('请重新选择并核对客版文件')
      if(!$('ack')?.checked)throw Error('请确认已核对本次所选文件')
      B.recordQuoteFile(s,b,accepted.text)
      finish('已记录本次比对，组卷附件请人工核实')
    },'记录核对结果')
  const picker=$('attachment'),out=$('fileResult'),submit=$('submit')
  submit.disabled=true
  $('modal').addEventListener('close',()=>{accepted=null},{once:true})
  picker.onchange=async()=>{
    const file=picker.files[0]
    accepted=null;submit.disabled=true;out.replaceChildren()
    if(!file)return
    if(!file.size||file.size>250000){out.innerHTML=alertBox('请选择非空且不超过 250 KB 的客版 CSV。','warn');return}
    const current=()=>$('modal').open&&$('attachment')===picker&&picker.files[0]===file
    try{
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      if(!current())return
      checkCurrent()
      const result=B.quoteFileCheck(s,b,text)
      const status=ok=>tag(ok===null?'无法核对':ok?'相符':'不符',ok?'green-tag':'amber')
      out.innerHTML=`<div class="split">项目快照 V${q.rev} ${status(result.project)}</div>
        <div class="split">该校该月最新报价 ${status(result.latest)}</div>
        ${alertBox(h(result.message),result.matched?'':'warn')}`
      if(result.matched){
        accepted={file,text}
        out.insertAdjacentHTML('beforeend','<label class="ack"><input type="checkbox" id="ack">已核对本次所选文件，确认记录此次比对</label>')
        submit.disabled=false
      }
    }catch(e){
      if(current())out.innerHTML=alertBox(e.message===staleText?staleText:'无法读取，请改用原始 UTF-8 模拟客版 CSV。','warn')
    }
  }
}
function assemble(){
  const b=activeBid(),docs=B.materials(s,b),missing=docs.filter(d=>!d.ready)
  modal('导出组卷清单',`<strong>${h(b.name)}</strong>${conflictsNotice(b)}
    ${b.assembly?alertBox('上次生成 '+h(b.assembly.name)+'.csv · '+time(b.assembly.at)+(B.assemblyChanged(s,b)?'，内容有变，请复核。':'，内容一致。')):''}
    ${missing.length?alertBox('仍有 '+missing.length+' 项待处理，包括 '+missing.map(d=>h(d.name)).join('、')+'。','warn'):'<p>清单内资料状态均已就绪，请另行复核实际文件。</p>'}
    ${b.quote?`<div class="split"><small>${B.quoteFileNote(b)}</small>${btn('check-file','核对客版','file','text')}</div>`:''}
    ${drops.panel(s,b,true)}
    <p>按资格、商务、技术、报价顺序导出 ${docs.length} 项材料的 CSV，包含原文、状态、备注和排期冲突。${B.delivery.list(s,b).length?'另含分批核价依据与成本，勿外发。':''}仅作内部准备清单，不含附件。</p>`,()=>{
    const file=B.prepareAssembly(s,b)
    save();download(file.name,file.content);close();render();toast('已生成内部组卷清单')
  },'确认导出')
}
function help(){
  modal('测算与协作规则',`<div class="rules">
  <h3>合成演示数据</h3><p>200 项品名、价格、用量、学校和项目均为模拟，初始月份为 2026 年 12 月。所有处理在本机浏览器完成，不上传文件，不发送消息。</p>
  <h3>月度报价</h3><p>采购成本按月共享。学校单价、用量按客户和月份独立保存。已调价和表内箭头以模拟原值为基准。导入模板只更新成本，错误行会阻止整批写入。</p>
  <h3>单品核价</h3><p>月份旁的 C 编号是本月成本版本。商品下方标出本品最近一次进价变动，点原行可反查当时各校影响。毛利线的空心点代表调整前，实心点代表当前试算。标书的 V 编号是该项目独立保存的报价快照。</p>
  <p>选中商品名或导入预览行后可按 ↑ ↓ 切换。商品名上按 → 进入核价区，在核价区按 ← 返回清单。手机可点「商品清单」返回。按 Alt + J 打开交接单。</p>
  <h3>毛利预警</h3><p>单品毛利率 =（报价 − 采购成本）÷ 报价。综合毛利率按总额计算，未扣除税费、配送及损耗。低于客户警戒线即预警，按未舍入值判断，达标底价向上取整到分。默认 A 级 15%、B 级 16%、C 级 18%，均可调整。</p>
  <h3>客户与投标</h3><p>双品牌草稿基于本地模板。投标要求由关键词匹配，需逐句复核。资料按示例有效期与人工登记核验。同名负责人的制作日期重叠含首尾日。每份标书关联同校同月的报价，换版保留旧快照。仅调整成本或分级警戒线时，复核内部毛利即可。</p>
  <p>不调用外部模型，无联网行情、文件验真或多人同步。请勿输入真实敏感数据。</p></div>`,null)
}
function reset(){
  modal('重置示例数据？',alertBox('本应用保存的调价、客户档案、跟进草稿和投标修改都将被清除，恢复到 2026 年 12 月的合成示例。其他应用不受影响。','warn'),()=>{
    s=B.seed();page='quote';selectedBid='B1';q=initialQuery();planDate='2026-12-17'
    finish('示例已重置')
    boxes.clear()
    window.scrollTo(0,0)
  },'确认重置')
}
const actions={
  nav:changePage,month:chooseMonth,choose:chooseClient,help,reset,close,
  pick(id){
    const line=q.line
    s.active=id;q=initialQuery('all',line);jumpToLine(line);q.motion='month'
    save();close();page='quote';render();window.scrollTo(0,0)
  },
  'step-month'(id){setMonth(W.adjacent(s.month,Number(id)),Number(id))},
  'select-line':id=>selectLine(id),
  'sheet-focus'(){
    const current=document.querySelector('.current-line .line-button')
    const control=current||$('search')
    control.focus({preventScroll:true})
    const target=current&&current.closest('tr').rowIndex>3?current:document.querySelector('.sheet')
    target.scrollIntoView({block:target===current?'center':'start'})
  },
  'step-line':id=>stepLine(Number(id)),
  'line-source':index=>costReport(index,q.line),
  'locate-line'(id){q=initialQuery();jumpToLine(id);render();document.querySelector('.current-line .line-button')?.focus()},
  'desk-adjust':id=>adjust(id),
  'try-floor':id=>adjust(id,true),
  'inspect-project'(id){selectedBid=id;changePage('bids')},
  'review-project'(id){
    const project=s.bids.find(b=>b.id===id&&b.month===s.month&&b.client===s.active)
    if(project)exportDialog(project,q.line)
  },
  profit:profitInfo,low(){q=initialQuery('low');render()},
  'compare-months':compareMonths,
  'month-csv'(id){
    const report=B.monthComparison(s,id,get('compareFrom'),get('compareTo'))
    download('内部勿外发-'+report.name+report.from+'至'+report.to+'-毛利对照',B.monthCSV(report))
  },
  filter(filter){q.filter=filter;q.hold=false;q.n=1;render();document.querySelector('.tabs .on')?.focus({preventScroll:true})},
  sort(col){q.dir=q.sort===col?-q.dir:1;q.sort=col;q.hold=false;q.n=1;displayRows();document.querySelector('.sorted')?.focus({preventScroll:true})},
  clear(){q=initialQuery();render()},
  paginate(n){q.n=Number(n);q.hold=false;displayRows();document.querySelector('.sheet').scrollIntoView({block:'start'});document.querySelector('.current-line .line-button')?.focus({preventScroll:true})},
  adjust:id=>adjust(id),batch:batchDialog,baseline(id){const r=B.sheet(s).find(r=>r.id===id);$('cost').value=B.money(r.baseCost);$('price').value=B.money(r.basePrice);$('qty').value=r.baseQty;calc()},
  suggest(v){$('price').value=B.money(Number(v));calc();$('calc').focus({preventScroll:true})},
  import:importDialog,template,history,export:()=>exportDialog(),
  pack:()=>boxes.open(s,q.line),'pack-export':()=>boxes.exportReview(),
  'drop-pack'(id){
    const offer=boxes.offerFor(id)
    drops.open(s,s.bids.find(b=>b.id===id),offer.sku,offer)
  },
  'drop-quote':id=>drops.open(s,s.bids.find(b=>b.id===id),q.line),
  'drop-again':sku=>drops.open(s,activeBid(),sku),
  'drop-reply':no=>drops.reply(s,activeBid(),no),
  'prepare-costs':prepareCosts,
  'restore-costs'(){$('data').value=$('data').resolution.source;preview()},
  'cost-report':index=>costReport(index),
  'impact-export'(i){
    const rec=B.costLog(s)[i]
    download('内部勿外发-'+rec.month+'-C'+rec.version+'-调价影响',B.impactCSV(rec))
  },
  'impact-school'(id,el){s.month=el.dataset.month;s.active=id;save();changePage('quote')},
  'impact-product'(id,el){
    s.month=el.dataset.month;s.active=id;save();changePage('quote')
    q.search=el.dataset.sku;$('search').value=q.search;displayRows()
  },
  pending:pendingDialog,files:fileDialog,versions,'open-bid'(id){selectedBid=id;changePage('bids')},
  sample(){
    const rows=B.sheet(s)
    $('data').value='商品编号,采购成本\n'+[0,2,5,7].map((i,j)=>rows[i].id+','+B.money(rows[i].baseCost+[105,48,-42,63][j])).join('\n')
    $('file').value='';$('data').scrollTop=0;preview();showTrial()
  },
  'edit-client':editClient,'new-client':()=>editClient(),'open-quote'(id){s.active=id;save();changePage('quote')},
  draft:id=>draftDialog(id),brand:(brand,el)=>draftDialog(el.dataset.client,brand,null,el.dataset.month),
  'refresh-draft'(id,el){draftDialog(id,null,null,el.dataset.month)},
  'load-draft'(index){const f=s.follow[index];draftDialog(f.client,f.brand,f)},
  async copy(){
    const value=get('draft')
    const selected=$('modal').querySelector('.segmented .selected')
    validateDraft(B.clientOf(s,selected.dataset.client),selected.dataset.id,value)
    try{await navigator.clipboard.writeText(value);$('modal').querySelector('[data-act="copy"]').textContent='已复制'}
    catch{$('draft').focus();$('draft').select();fail('文本已选中，请按系统复制快捷键')}
  },
  plan:planDialog,'use-slot':useSlot,library:()=>libraryDialog(),
  'library-for':i=>libraryDialog(B.materials(s,activeBid())[i].name),'register-file':registerDialog,
  'new-bid':()=>editBid(),'edit-bid':id=>editBid(id),bid(id){selectedBid=id;render();document.querySelector('.bid-item.chosen')?.focus({preventScroll:true})},
  'first-due'(id){
    selectedBid=id;render()
    const current=document.querySelector('.bid-main')
    current.focus({preventScroll:true})
    current.scrollIntoView({block:'start'})
  },
  'bid-quote'(){const b=activeBid();s.active=b.client;s.month=b.month;save();changePage('quote')},
  link:()=>exportDialog(activeBid()),assembly:assemble,verify:verifyMaterial,'check-file':checkQuoteFile,
  extract:extractDialog,parse:()=>parseTerms(),append:appendDoc
}
const storedActions=new Set(['pick','step-month','open-quote','bid-quote','impact-school','impact-product','copy','template','impact-export','month-csv','pack-export'])
$('modal').addEventListener('cancel',()=>{desk.stop();unlock=null})
document.addEventListener('click',async e=>{
  const el=e.target.closest('button[data-act]')
  if(!el){
    const row=e.target.closest('.quote-table tbody tr')
    if(row&&window.getSelection()?.isCollapsed!==false)selectLine(row.dataset.sku)
    return
  }
  if($('error'))$('error').hidden=true
  const run=()=>actions[el.dataset.act](el.dataset.id,el)
  if(storedActions.has(el.dataset.act)){await withCurrent(run);return}
  try{await run()}catch(error){fail(error.message)}
})
document.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'&&e.target.closest('#lineDetail')&&!e.altKey&&!e.metaKey&&!e.ctrlKey){
    e.preventDefault()
    actions['sheet-focus']()
    return
  }
  if(!e.target.matches('.line-button')||e.altKey||e.metaKey||e.ctrlKey)return
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    stepLine(e.key==='ArrowDown'?1:-1,true,e.target.dataset.id)
  }
  if(e.key==='ArrowRight'){
    e.preventDefault()
    selectLine(e.target.dataset.id)
    $('lineDetail').focus()
  }
})
document.addEventListener('input',e=>{
  const id=e.target.id
  if($('error'))$('error').hidden=true
  if(id==='search'){q.search=e.target.value;q.hold=false;q.n=1;displayRows()}
  if(['cost','price','qty'].includes(id))calc()
  if(id==='data'){$('file').value='';preview()}
  if(id==='terms'){$('proposed').innerHTML=alertBox('原文已修改，请重新提取。');$('submit').disabled=true;$('reviewed').checked=false}
  if(/^doc\d+$/.test(id))$('reviewed').checked=false
})
document.addEventListener('change',async e=>{
  const el=e.target
  if(el.id==='category'){q.cat=el.value;q.hold=false;q.n=1;displayRows()}
  if(el.id==='limit'){q.limit=Number(el.value);q.hold=false;q.n=1;displayRows();$('limit').focus({preventScroll:true})}
  if(el.id==='grade')$('threshold').value=B.grades[el.value]
  if(el.id==='file'&&el.files[0]){
    const file=el.files[0]
    $('data').value='';preview()
    if(file.size>250000){fail('文件过大，请上传 250 KB 以内的 UTF-8 CSV');return}
    let content
    try{content=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
    catch{
      if($('file')===el&&el.files[0]===file)fail('文件读取失败，请另存为 UTF-8 CSV')
      return
    }
    if($('file')!==el||el.files[0]!==file)return
    $('data').value=content;$('data').scrollTop=0;preview();showTrial()
    if($('submit').disabled)$('preview').querySelector('.warn')?.scrollIntoView({block:'nearest'})
  }
})
render()

  window.ylHandoff("03 · 学校报价与投标", (add) => {
    checkCurrent()
    const customer=B.clientOf(s)
    const file=B.fileReview(s)
    if(file)add('第4行 · 对客文件',file.previous.name+'.csv','内容有变 · '+file.diff.reasons,'请复核后重新生成，是否已发出需另行确认。',1)
    const last=B.latestDraft(s,s.active)
    if(last&&B.draftIssues(s,last).length)add('第4行 · 客户跟进',s.month+' · '+customer.name+' · '+B.brands[last.brand]+'旧稿',
      '待复核 '+B.draftIssues(s,last).join('、'),'跟进负责人 '+(customer.manager||'待指定')+'，请按原月份重建并人工核对，未发送。',1)
    for (const r of B.sheet(s).filter(x=>x.low)) {
      const floor=B.target(r.cost,customer.threshold)
      add('第4行 · 月度报价',`${s.month} · ${customer.name} · ${r.name}`,
        `现价 ${B.money(r.price)} 元，门槛价 ${B.money(floor)} 元。按用量 ${r.qty} 计，差额 ${B.money((floor-r.price)*r.qty)} 元`,
        floor>9999999?'门槛价超过可填上限 99,999.99 元，请先核实进价和计价单位。':`按 ${customer.grade} 级客户复核采购成本，调价后检查关联标书。`,r.price<r.cost?1:2)
    }
    for (const b of s.bids.slice().sort(B.byDeadline)) {
      for(const {r,state,result:x} of B.delivery.list(s,b)){
        if(state==='已回签')continue
        const action=state==='退回采购重询'?'请采购补新依据后重算。'+r.reply.note:
          state==='待投标复核'?'请在投标项目核对每批用量和余量，回签或退回重询。':'请核对项目与最新快照，重算或说明原因后撤回。'
        add('第5行 · 分批核价',`${b.name} · ${x.name} · ${b.due} 截标`,
          `${state} · ${b.owner} · ${b.month} · D${r.no} / 原 V${r.rev} · ${x.batches.length} 批 · 本品原试算毛利 ${signed(x.profit)} 元`,
          '内部勿外发。'+action,1)
      }
      if(B.assemblyChanged(s,b))add('第5行 · 组卷清单',b.assembly.name+'.csv',b.owner+' · '+b.due+' 截标 · 项目记录已变化','复核材料、排期与报价后重新导出内部清单。',1)
      const conflicts=B.conflicts(s,b)
      const missing=B.materials(s,b).filter(d=>!d.ready&&d.name!==B.priceDoc).map(d=>d.name+'（'+d.status+(d.status==='待补齐'&&!Object.hasOwn(b.changes,d.name)?'':' · '+d.note)+'）')
      const quote=B.quoteStatus(s,b),diff=B.quoteReview(s,b)
      if (!conflicts.length && !missing.length && quote==='已关联') continue
      add('第5行 · 标书',`${b.name} · ${b.due} 截标`,
        [b.owner,b.month+' 报价'+quote+(b.quote?' V'+b.quote.rev:''),...(diff?.changed?[diff.label,diff.reasons,diff.items.slice(0,5).map(r=>r.name).join('、')]:[]),...missing,...conflicts.map(x=>`${x.from} 至 ${x.to} 与 ${x.other.name} 冲突`)].filter(Boolean).join('，'),
        (conflicts.length?'协调制作人或错开排期。':'')+(missing.length?'按清单补件。':'')+(diff?.changed?(diff.external?'核对客版与组卷附件，再确认关联。':'对客文件未变，核对内部毛利后确认关联。'):!b.quote?'关联同校同月报价。':''),conflicts.length||quote==='待更新'?1:2)
    }
  })
})()

