(function(){
'use strict'
const B=Biz, I=icon, $=id=>document.getElementById(id)
const storageKey='yl-school-bids:v1'
let s=B.seed(),page='quote',selectedBid='B1',toastTimer,unlock=null
let q=initialQuery()
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const pct=n=>n==null?'—':n.toFixed(2)+'%'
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
function initialQuery(filter='all'){return {filter,cat:'',search:'',sort:'',dir:1,n:1,limit:10}}
function problem(msg){$('warning').hidden=false;$('warning').textContent=msg}
try{
  const raw=localStorage.getItem(storageKey)
  if(raw){
    const saved=JSON.parse(raw)
    if(saved.version!==1||!B.clientOf(saved)||!saved.bids.length||B.sheet(saved).length!==200)throw Error()
    s=saved
  }
}catch{problem('无法读取本地记录，已载入合成示例。请检查浏览器存储设置。')}
function save(){
  try{localStorage.setItem(storageKey,JSON.stringify(s));$('warning').hidden=true}
  catch{problem('本地存储不可用，修改仅在当前页面保留，请及时导出。')}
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
function close(){$('modal').close();unlock=null}
function finish(msg){save();close();render();toast(msg)}
function fail(message){if($('modal').open){$('error').hidden=false;$('error').textContent=message}else toast(message)}
document.addEventListener('submit',e=>{
  e.preventDefault()
  if(unlock)try{unlock()}catch(error){fail(error.message)}
})
function changePage(next){
  close();page=next;q=initialQuery();render();window.scrollTo(0,0)
}
function render(){
  const nav=[['quote','月度报价'],['clients','客户管理'],['bids','投标协作']]
  $('header').innerHTML=`<div class="wrap header-inner"><div class="logo"><img src="mark.svg" alt="">永润智配</div>
    <nav>${nav.map(([key,label])=>btn('nav',label,key,page===key?'current':'',key,page===key?'aria-current="page"':'')).join('')}</nav>
    <div class="tools"><span class="demo"><i></i>合成数据</span><b></b>
    ${btn('help','<span>规则说明</span>','help','plain','','aria-label="规则说明" title="规则说明"')}${btn('reset','<span>重置示例</span>','reset','plain','','aria-label="重置示例" title="重置示例"')}</div></div>`
  $('main').className='wrap'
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
      s.month=value;q=initialQuery();finish('已切换至 '+monthText(value))
    },'切换月份')
}
function chooseClient(){
  modal('切换报价客户',`<div class="pick-list">${s.clients.map(c=>{
    const r=B.summary(B.sheet(s,c.id))
    return ctl('pick',`<div class="grow"><strong>${h(c.name)}</strong><small>${c.grade} 级客户　${B.brands[c.brand]}　警戒线 ${c.threshold}%</small></div><span class="sum-mini">¥${fmt(r.revenue)}</span>${s.active===c.id?I('check'):I('right')}`,s.active===c.id?'chosen':'',c.id)
  }).join('')}</div>`,null,'',btn('nav','管理客户','clients','text','clients'))
}
function quotePage(){
  const c=B.clientOf(s), rows=B.sheet(s), sum=B.summary(rows)
  $('main').innerHTML=heading('月度报价',btn('import','导入调价','upload')+btn('export','导出报价','download','primary'))+`
    <section class="summary">
      ${ctl('choose',`<span class="school-icon">${I('school',26)}</span><span class="identity"><strong>${h(c.name)}${I('down',18)}</strong><span>${tag(c.grade+' 级客户','level')}${B.brands[c.brand]}</span></span>`,'customer-switch','','aria-label="切换报价客户 '+h(c.name)+'"')}
      <div class="stat amount"><span>预计报价总额 <span class="unit">（元）</span></span><strong>${fmt(sum.revenue)}</strong></div>
      ${ctl('profit',`<span>综合毛利率 ${I('help',14)}</span><strong class="green">${pct(sum.margin)}</strong>`,'stat')}
      ${ctl('low',`<span>低毛利品项 ${I('right',14)}</span><strong class="risk">${sum.low}<em>项</em></strong>`,'stat low-stat')}
    </section>
    <section class="panel sheet">
      <div class="filters">
        <div class="tabs">${[['all','全部商品',rows.length],['low','低毛利',sum.low],['changed','已调价',rows.filter(r=>r.changed).length]].map(([v,label,count])=>ctl('filter',label+`<span class="counter ${v==='low'&&count?'pink':''}">${count}</span>`,q.filter===v?'on':'',v,`aria-pressed="${q.filter===v}"`)).join('')}</div>
        <div class="search-tools"><label class="search">${I('search',17)}<input type="search" placeholder="搜索商品名称或编号" aria-label="搜索商品名称或编号" value="${h(q.search)}" id="search"></label>
        <label class="category"><select aria-label="商品品类" id="category">${opt('','全部品类',q.cat)}${[...new Set(rows.map(r=>r.category))].map(v=>opt(v,v,q.cat)).join('')}</select>${I('down',15)}</label></div>
      </div><div id="table-area"></div>
    </section>
    <div class="below"><span>${I('help',15)}本月警戒线 ${c.threshold}%　·　修改采购成本将同步本月所有客户</span>${btn('history','导入记录','clock','text')}</div>`
  displayRows()
}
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
      finish('已调整 '+ids.length+' 项报价，可在“已调价”中查看')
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
  const sorted=(name,key)=>`<th class="num">${ctl('sort',name+I(q.sort===key?(q.dir===1?'up':'down'):'sort',15),'sorter'+(q.sort===key?' sorted':''),key)}</th>`
  const start=Math.max(1,Math.min(q.n-2,pages-4))
  const numbers=Array.from({length:Math.min(5,pages)},(_,i)=>i+start)
  const nav=(n,content,attr='')=>ctl('paginate',content,n===q.n?'active-num':'',n,attr)
  $('table-area').innerHTML=`${q.filter==='low'&&list.length?`<div class="bulk-bar split"><span>${list.length} 项低于 ${B.clientOf(s).threshold}% 警戒线</span>${btn('batch','批量试算','spark','soft')}</div>`:''}<div class="scroll"><table class="quote-table">
    <thead><tr><th>商品名称</th><th>品类</th><th>规格 / 单位</th>${sorted('采购成本 (元)','cost')}${sorted('月用量','qty')}${sorted('报价单价 (元)','price')}${sorted('毛利率','margin')}<th class="center">操作</th></tr></thead>
    <tbody>${rows.map(r=>`<tr>
      <td><div class="item"><div class="thumb t-${r.art}">${produce(r)}</div><div><strong>${r.name}</strong><small>${r.id}</small></div></div></td>
      <td class="muted cat-cell">${r.category}</td><td class="muted pack-cell">${r.pack} / ${r.unit}</td>
      <td class="num cost-cell" data-key="采购成本">${showMoney(r.cost,r.baseCost)}</td><td class="num qty-cell" data-key="月用量">${r.qty.toLocaleString('zh-CN')}<span class="only-mobile"> ${r.unit}</span></td>
      <td class="num price-cell" data-key="报价单价">${ctl('adjust',showMoney(r.price,r.basePrice),'price-link',r.id,'aria-label="调整'+r.name+'报价 '+fmt(r.price)+'"')}</td>
      <td class="num rate-cell" data-key="毛利率">${r.qty?`<span class="margin ${r.low?'bad':''}">${r.low?I('alert',14):''}${pct(r.margin)}</span>`:tag('已移出')}</td>
      <td class="center op-cell">${btn('adjust','调整','edit','text',r.id,'aria-label="调整'+r.name+'"')}</td>
    </tr>`).join('')}</tbody></table></div>
    ${rows.length?'':`<div class="empty">${I('search',28)}<strong>没有符合条件的商品</strong>${btn('clear','查看全部商品','','text')}</div>`}
    <div class="pagination"><div>共 ${list.length} 项　<select id="limit" aria-label="每页显示">${[10,20,50,200].map(n=>opt(n,n+' 条 / 页',q.limit)).join('')}</select></div>
    <div class="numbering">${nav(q.n-1,I('left',15),'aria-label="上一页" '+(q.n<=1?'disabled':''))}${numbers.map(n=>nav(n,n)).join('')}${numbers.at(-1)<pages-1?'…':''}${numbers.at(-1)<pages?nav(pages,pages):''}${nav(q.n+1,I('right',15),'aria-label="下一页" '+(q.n>=pages?'disabled':''))}</div></div>`
}
function profitInfo(){
  const current=B.summary(B.sheet(s))
  modal('本月毛利测算',`<div class="stat-grid">${[['报价总额',fmt(current.revenue)],['采购总成本',fmt(current.cost)],['预计毛利额',fmt(current.profit)],['综合毛利率',pct(current.margin)]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div>`+alertBox('综合毛利率 = (报价总额 − 采购总成本) ÷ 报价总额。金额为人民币元，按月用量加权，未扣配送、税费与损耗。'),null)
}
function adjust(id){
  const r=B.sheet(s).find(r=>r.id===id),c=B.clientOf(s)
  modal('调整商品',`<div class="item prominent"><div class="thumb t-${r.art}">${produce(r)}</div><div><strong>${r.name}　${r.id}</strong><small>${r.pack} / ${r.unit}　${h(c.name)}　${s.month}</small></div></div>
    <div class="grid">${field('采购成本（元 / '+r.unit+'）','cost',B.money(r.cost),'inputmode="decimal" required')}${field('报价单价（元 / '+r.unit+'）','price',B.money(r.price),'inputmode="decimal" required')}</div>
    ${field('月用量（'+r.unit+'）','qty',r.qty,'inputmode="numeric" required')}
    <div id="calc"></div>
    <details><summary>同品跨校毛利对比（调整前）</summary>
    ${s.clients.map(customer=>{
      const row=B.sheet(s,customer.id).find(v=>v.id===id)
      return `<div class="split detail-line"><span>${h(customer.name)}</span><b class="${row.low?'risk':'green'}">${row.qty?fmt(row.price)+' 元　'+pct(row.margin):'已移出'}</b></div>`
    }).join('')}</details>
    <p class="hint">采购成本对本月全部 ${s.clients.length} 家学校生效。报价和用量仅修改当前学校，月用量填 0 将移出本月报价。</p>`,()=>{
      calc()
      if($('ack')&&!$('ack').checked)throw Error('请确认调价影响')
      B.adjust(s,id,get('price'),get('qty'),get('cost'))
      finish(r.name+' 已调整，毛利已重算')
    },'确认调整',btn('baseline','恢复模拟原值','','text',id))
  calc()
}
function calc(){
  const r=B.sheet(s).find(x=>x.id===$('form').querySelector('[data-act="baseline"]').dataset.id)
  const c=B.clientOf(s)
  try{
    const cost=B.cents(get('cost')),price=B.cents(get('price')),qty=B.quantity(get('qty'))
    const thresholdPrice=B.target(cost,c.threshold),isLow=qty>0&&price<thresholdPrice
    const ack=$('ack')?.checked
    $('calc').innerHTML=`<div class="preview"><div class="split"><span>试算毛利率</span><strong class="${isLow?'risk':'green'}">${qty?pct(B.gradeRate(price,cost)):'移出报价'}</strong></div>
    <div class="split">${c.threshold}% 警戒线对应底价 ${fmt(thresholdPrice)} 元 ${btn('suggest','采用底价','','text',thresholdPrice,' '+(thresholdPrice>9999999?'disabled':''))}</div>
    <div class="split">预计毛利额 <b>${fmt((price-cost)*qty)} 元</b></div></div>${isLow||cost!==r.cost||!qty?`<label class="ack"><input type="checkbox" id="ack" ${ack?'checked':''}>我已确认${[isLow?'毛利低于警戒线':'',cost!==r.cost?'采购成本将同步本月全部学校':'',!qty?'将移出本月报价':''].filter(Boolean).join('，')}</label>`:''}`
  }catch(e){$('calc').innerHTML=alertBox(h(e.message),'warn')}
}

function template(){
  download(s.month+'采购调价模板',B.csv([['商品编号','商品名称','采购成本'],...B.sheet(s).map(r=>[r.id,r.name,B.money(r.cost)])]))
}
function importDialog(){
  modal('导入采购调价',`<p>${monthText(s.month)} · 新成本将同步 ${s.clients.length} 家学校，保留现有报价单价。</p>
    <div class="row wrap-row">${btn('template','下载 200 项模板','download')}${btn('sample','填入调价示例','spark','text')}</div>
    <label>选择 UTF-8 CSV 文件（最多 250 KB）<input type="file" id="file" accept=".csv,.txt,text/csv,text/plain"></label>
    <label>或粘贴表格内容<textarea id="data" rows="5" maxlength="250000" placeholder="商品编号,采购成本&#10;YR-001,5.65&#10;YR-003,3.60"></textarea></label>
    <div id="preview"></div>`,()=>{
      const content=get('data'),v=B.previewImport(s,content)
      if(v.errors.length||!v.changes.length)throw Error(v.errors[0]||'请先录入变更')
      if(!$('ack')?.checked)throw Error('请核对全部成本变动并确认')
      B.importCosts(s,content);q=initialQuery('changed');finish('已更新 '+v.changes.length+' 项成本，并重算本月全部客户毛利')
    },'确认导入','',true)
  preview()
}
function preview(){
  $('error').hidden=true
  const str=get('data'),v=B.previewImport(s,str)
  $('submit').disabled=!!v.errors.length||!v.changes.length
  if(!str){$('preview').innerHTML='<p class="hint">支持两列无表头数据，或下载模板后修改“采购成本”列。任一行错误将阻止整批写入。</p>';return}
  const c=B.clientOf(s),changes=new Map(v.changes.map(r=>[r.id,r.newCost]))
  const impact=s.clients.map(c=>{
    const rows=B.sheet(s,c.id)
    return [c,B.summary(rows).low,rows.filter(r=>r.qty&&r.price<B.target(changes.get(r.id)??r.cost,c.threshold)).length]
  })
  $('preview').innerHTML=`<div class="stack"><strong>变更 ${v.changes.length} 项　未变 ${v.unchanged} 项　错误 ${v.errors.length} 行</strong>
    ${v.errors.length?alertBox(v.errors.slice(0,6).map(h).join('<br>')+(v.errors.length>6?'<br>仅显示前 6 个错误':'')+'<br>请修正后再整批导入。','warn'):''}
    ${v.changes.length?`<div class="scroll compact-table"><table><thead><tr><th>商品</th><th>原成本 → 新成本</th><th>${h(c.name)}毛利率</th></tr></thead><tbody>${v.changes.map(r=>`<tr><td>${r.name}</td><td>${fmt(r.cost)} → ${fmt(r.newCost)}</td><td class="${r.newMargin<c.threshold?'risk':''}">${r.qty?pct(r.margin)+' → '+pct(r.newMargin):'已移出'}</td></tr>`).join('')}</tbody></table></div>
    <details><summary>查看各学校低毛利项数变化</summary>${impact.map(([c,n,m])=>`<p class="split">${h(c.name)} <b>${n} → ${m}</b></p>`).join('')}</details>
    ${v.errors.length?'':'<label class="ack"><input type="checkbox" id="ack">已核对成本和影响，确认同步全部学校</label>'}`:''}</div>`
}
function history(){
  modal('采购调价导入记录',`<p class="hint">保留最近 20 批成功导入，单品调整不计入此记录。</p>${s.imports.map(rec=>`<details><summary>${rec.month}　${rec.items.length} 项　${time(rec.at)}</summary>${rec.items.map(([id,b,a])=>`<p class="split">${id} ${B.catalog.find(r=>r.id===id)?.name}<span>${fmt(b)} → ${fmt(a)}</span></p>`).join('')}</details>`).join('')||'尚无导入记录。'}`,null)
}
function exportDialog(bid){
  const id=bid?.client||s.active,month=bid?.month||s.month
  const c=B.clientOf(s,id),rows=B.sheet(s,id,month),sum=B.summary(rows)
  const projects=s.bids.filter(b=>b.client===id&&b.month===month)
  if(!sum.count){toast('没有可报价品项，请先恢复月用量');return}
  modal(bid?'关联月度报价':'导出月度报价',`<div class="preview">
    <div class="split"><b>${h(c.name)}</b>${tag(B.brands[c.brand],'green-tag')}</div>
    <div class="split">${month}　${sum.count} 个品项 <strong>¥${fmt(sum.revenue)}</strong></div>
  </div>
  <p>${bid?'将当前全量报价固化为项目快照，替换原关联版本。':'导出完整月度报价 CSV，忽略当前筛选，排除用量为 0 的商品。文件不含采购成本、毛利和内部备注。'}</p>
  ${bid?`<p>项目　<b>${h(bid.name)}</b>　V${(bid.quote?.rev||0)+1}</p>`:select('同时关联投标项目（可选）','linkProject',opt('','仅下载报价','')+projects.map(b=>opt(b.id,b.name+(b.quote?'（替换 V'+b.quote.rev+'）':''))).join(''))+(!projects.length?'<small>没有同校同月项目，可在投标协作中新建。</small>':'')}
  ${sum.low?`${alertBox('有 '+sum.low+' 项低于 '+c.threshold+'% 警戒线，请复核后确认。','warn')}<details><summary>查看低毛利明细</summary>${rows.filter(r=>r.low).map(r=>`<div class="split detail-line">${r.name} <span class="risk">${pct(r.margin)}</span></div>`).join('')}</details><label class="ack"><input id="ack" type="checkbox">已人工复核，接受本次低毛利风险</label>`:''}`,()=>{
    if(sum.low&&!$('ack').checked)throw Error('请先确认低毛利风险')
    const selected=bid?.id||get('linkProject')
    if(selected){B.linkBid(s,selected,id,month,true);selectedBid=selected}
    if(!bid)download(c.name+month+'月度报价',B.quoteCSV(s,id,month))
    finish((bid?'':'报价已导出')+(selected?(bid?'已关联报价':'，已关联投标项目'):''))
  },bid?'确认关联':'确认导出')
}
function clientPage(){
  $('main').innerHTML=heading('客户管理',btn('new-client','新增客户','add','primary'))+`
  <section class="panel">
    <div class="panel-title"><h2>学校客户 ${tag(s.clients.length+' 家')}</h2><span class="hint">综合毛利按当月实际报价与模拟用量测算</span></div>
    <div class="client-list">${s.clients.map(c=>{
      const summary=B.summary(B.sheet(s,c.id))
      const last=s.follow.find(f=>f.client===c.id)
      return `<article class="client-row">
        <div class="company"><strong>${h(c.name)} ${tag(c.grade+' 级','level')}</strong><small>${B.brands[c.brand]}　${h(c.contact)}</small><p>${h(c.note)||'尚未设置维护计划'}</p></div>
        <div><small>月度报价总额（元）</small><b>${fmt(summary.revenue)}</b>${btn('open-quote','查看报价'+I('right',14),'','text tiny',c.id)}</div>
        <div><small>综合毛利率</small><b class="${summary.margin<c.threshold?'risk':'green'}">${pct(summary.margin)}</b><small>警戒线 ${c.threshold}%　低毛利 ${summary.low} 项</small></div>
        <div class="client-actions"><div class="row">${btn('edit-client','编辑','','',c.id)}${btn('draft','跟进草稿','chat','soft',c.id)}</div>
        <small>${last?h(last.month)+' · '+B.brands[last.brand]+'草稿已保存':'暂无跟进草稿'}</small></div>
      </article>`
    }).join('')}</div>
  </section>`
}
function editClient(id){
  const original=B.clientOf(s,id||'-')
  const c=original||{name:'',contact:'',grade:'B',brand:'永润',threshold:16,note:'',scale:60}
  modal(original?'编辑客户档案':'新增学校客户',`
    ${field('学校名称','schoolName',c.name,'required maxlength="32"')}
    <div class="grid">${field('对接人称呼','contact',c.contact,'required maxlength="20"')+select('对外品牌','brand',Object.keys(B.brands).map(v=>opt(v,B.brands[v],c.brand)).join(''))}
    ${select('客户分级','grade',Object.entries(B.grades).map(([v,n])=>opt(v,v+' 级 · '+n+'%',c.grade)).join(''))}
    ${field('低毛利警戒线（%）','threshold',c.threshold,'required min="1" max="80" step="0.1"','number')}</div>
    <p class="hint">分级由人工评定。切换级别会带入示例警戒线，可再修改。新警戒线对该校所有月份生效。</p>
    ${txt('维护计划 / 跟进偏好','note',c.note,3,240)}
    ${original?'':alertBox('新客户使用 200 项模拟清单和基准用量的 60%，可逐项调整。')}`,()=>{
      const name=get('schoolName'),contact=get('contact'),threshold=Number(get('threshold'))
      if(!name||!contact||!Number.isFinite(threshold)||threshold<1||threshold>80)throw Error('请填写名称、称呼和 1% 至 80% 的警戒线')
      if(s.clients.some(v=>v.name===name&&v.id!==id))throw Error('学校名称重复')
      Object.assign(c,{name,contact,threshold,brand:get('brand'),grade:get('grade'),note:get('note')})
      if(!original){c.id='S'+(s.clients.length+1);s.clients.push(c)}
      finish('客户档案已保存')
    })
}
function draftDialog(id,brand,previous){
  const c=B.clientOf(s,id)
  brand=brand||c.brand
  const records=s.follow.filter(f=>f.client===id)
  const month=previous?.month||s.month
  modal('双品牌跟进草稿',`<div class="split"><b>${h(c.name)}　${month}</b>${tag('档案品牌 · '+B.brands[c.brand],'green-tag')}</div>
    <div class="segmented">${Object.keys(B.brands).map(k=>ctl('brand',B.brands[k],k===brand?'selected':'',k,`data-client="${id}"`)).join('')}</div>
    <p class="hint">${previous?'已载入历史文本，金额可能与当前报价不同。':'使用本月报价生成。切换品牌将重新生成文本。'}草稿仅保存在本机，不会自动发送。</p>
    ${txt('跟进内容','draft',previous?.text||B.draft(s,c,brand),7,1200)}
    ${brand===c.brand?'':'<label class="ack"><input type="checkbox" id="ack">本次采用不同于客户档案的品牌，我已核对</label>'}
    ${records.length?`<details><summary>已保存的跟进草稿（${records.length}）</summary>${records.map(f=>btn('load-draft',f.month+'　'+B.brands[f.brand]+'　'+time(f.at),'file','plain record',s.follow.indexOf(f))).join('')}</details>`:''}`,()=>{
      const text=get('draft')
      B.checkDraft(brand,c.brand,text,$('ack')?.checked)
      s.follow.unshift({client:id,brand,text,month,at:new Date().toISOString()})
      finish('已保存本地草稿，未发送')
    },'保存草稿',btn('copy','复制文本','copy','text'))
}

function activeBid(){return s.bids.find(b=>b.id===selectedBid)||s.bids[0]}
function conflictsNotice(b){
  const conflicts=B.conflicts(s,b)
  return conflicts.length?alertBox(conflicts.map(r=>`<b>排期冲突</b>　${h(b.owner)} 在 ${r.from} 至 ${r.to} 同时负责「${h(r.other.name)}」`).join('<br>'),'warn'):`<div class="safe">${I('check',16)}未发现同一负责人排期重叠</div>`
}
function bidPage(){
  const b=activeBid(),docs=B.materials(s,b),missing=docs.filter(r=>!r.ready).length
  const status=B.quoteStatus(s,b),ready=status==='已关联'
  $('main').innerHTML=heading('投标协作',btn('new-bid','新建项目','add')+btn('assembly','导出组卷清单','download','primary'),false)+`
  <div class="bid-layout">
    <aside class="panel"><div class="panel-title"><h2>并行项目 ${tag(s.bids.length)}</h2></div>
    ${s.bids.map(item=>{
      const n=B.materials(s,item).filter(r=>!r.ready).length
      const conflict=B.conflicts(s,item).length>0
      return ctl('bid',`<strong>${h(item.name)}</strong><small>${h(item.owner)}　${item.due} 截标</small><div class="row">${n?tag(n+' 项待处理','amber'):tag('资料齐备','green-tag')}${conflict?tag('排期冲突','pink'):''}</div>`,item.id===b.id?'bid-item chosen':'bid-item',item.id)
    }).join('')}</aside>
    <section class="panel bid-main">
      <div class="split project-title"><h2>${h(b.name)}</h2>${btn('edit-bid','编辑排期','edit','text',b.id)}</div>
      <div class="project-info">${I('clock',16)} ${h(b.owner)}　制作 ${b.start} 至 ${b.end}　截标 ${b.due}</div>
      ${conflictsNotice(b)}
      <div class="linked split"><div><b>${b.month} 月度报价　</b>${tag(status,ready?'green-tag':'amber')}
      <small>${h(B.clientOf(s,b.client).name)}${b.quote?'　V'+b.quote.rev+'　¥'+fmt(b.quote.data.revenue):'　尚未关联报价快照'}</small>
      ${status==='待更新'?'<small class="risk">成本、客户资料或报价已变动，请重新复核关联。</small>':''}</div>
      <div class="actions">${btn('bid-quote','查看报价','','text')}${btn('link',b.quote?'更新关联':'关联报价','link','soft')}</div></div>
      <div class="split material-title"><h2>组卷资料　<span>已就绪 ${docs.length-missing} / ${docs.length}</span></h2>${btn('extract','提取要求','spark','primary')}</div>
      <div class="materials">${docs.map((d,i)=>`<div class="material">
        <span class="muted">${B.folders[d.group]}</span><div><strong>${h(d.name)}</strong><small>${h(d.note)}</small></div>
        ${tag(d.status,d.ready?'green-tag':d.status==='已过期'?'pink':'amber')}
        ${d.name===B.priceDoc?btn('link','关联','','text'):btn('verify','核验','','text',i)}
      </div>`).join('')}</div>
      <p class="hint">按截标日校验示例资料有效期。手工核验只登记本项目的状态和备注，实际文件需线下复核。</p>
    </section></div>`
}
function editBid(id){
  const orig=s.bids.find(b=>b.id===id)
  const b=orig||B.createBid('B'+(s.bids.length+1),'',s.active,'林晓',s.month+'-16',s.month+'-20',s.month+'-23','',s.month)
  modal(orig?'编辑项目与排期':'新建投标项目',`
    ${field('项目名称','bidName',b.name,'required maxlength="50"')}
    <div class="grid">${select('学校客户','bidClient',s.clients.map(c=>opt(c.id,c.name,b.client)).join(''))}
    ${field('报价月份','bidMonth',b.month,'min="2020-01" max="2099-12" required','month')}
    ${field('制作负责人','owner',b.owner,'required maxlength="16"')}
    ${field('截标日','due',b.due,'required','date')}
    ${field('开始日','start',b.start,'required','date')}
    ${field('完稿日','end',b.end,'required','date')}</div>
    <div id="schedule"></div>
    ${orig?'<p class="hint">更换客户或月份会解除报价关联。更换客户或截标日会清除本项目手工核验结果，需重新核验。</p>':'<p class="hint">新建后可粘贴标书条款，提取要求并确认组卷资料。</p>'}`,()=>{
      const changed=readSchedule(b)
      B.checkBid(changed)
      if(!/^20[2-9]\d-(0[1-9]|1[0-2])$/.test(changed.month))throw Error('请填写有效报价月份')
      if(s.bids.some(o=>o.name===changed.name&&o.id!==changed.id))throw Error('项目名称重复')
      if(B.conflicts(s,changed).length&&!$('keepConflict')?.checked)throw Error('请调整负责人、制作区间，或确认暂时保留冲突')
      if(b.client!==changed.client||b.month!==changed.month)changed.quote=null
      if(b.client!==changed.client||b.due!==changed.due)changed.changes={}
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
    $('schedule').innerHTML=conflictsNotice(data)+(B.conflicts(s,data).length?'<label class="ack"><input type="checkbox" id="keepConflict">知悉排期冲突，暂时保留</label>':'')
  }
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
      b.changes=original!==b.text?{}:Object.fromEntries(Object.entries(b.changes).filter(([k])=>docs.some(d=>d.name===k)))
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
function verifyMaterial(i){
  const b=activeBid(),d=B.materials(s,b)[i]
  modal('核验项目资料',`<b>${h(d.name)}　${tag(d.status)}</b><p>${h(d.source)}</p><p class="hint">${h(d.note)}　·　截标日 ${b.due}</p>
  ${select('核验结果','verified',opt('ready','已核验，文件有效',d.ready?'ready':'missing')+opt('missing','待补齐或需重新核验',d.ready?'ready':'missing'))}
  ${field('登记备注（文件版本、有效期或缺口）','evidence',Object.hasOwn(b.changes,d.name)?d.note:'','maxlength="120" required')}
  ${alertBox('仅记录人工核验结果。请在确认文件真实、完整且覆盖截标日后，标记为已核验。')}`,()=>{
    if(!get('evidence'))throw Error('请填写核验备注')
    Object.defineProperty(b.changes,d.name,{value:{ready:get('verified')==='ready',note:get('evidence')},configurable:true,writable:true,enumerable:true})
    finish('已登记本项目核验结果')
  },'确认登记')
}
function assemble(){
  const b=activeBid(),docs=B.materials(s,b),missing=docs.filter(d=>!d.ready)
  modal('导出组卷清单',`<strong>${h(b.name)}</strong>${conflictsNotice(b)}
    ${missing.length?alertBox('仍有 '+missing.length+' 项待处理，包括 '+missing.map(d=>h(d.name)).join('、')+'。','warn'):'<p>清单内资料状态均已就绪，请另行复核实际文件。</p>'}
    <p>按资格、商务、技术、报价顺序导出 ${docs.length} 项材料的 CSV，包含原文、状态、备注和排期冲突。仅作内部准备清单，不含附件。</p>`,()=>{
    download(b.name+'组卷清单',B.checklist(s,b));close();toast('已导出组卷清单')
  },'确认导出')
}
function help(){
  modal('测算与协作规则',`<div class="rules">
  <h3>合成演示数据</h3><p>200 项品名、价格、用量、学校和项目均为模拟，初始月份为 2026 年 12 月。所有处理在本机浏览器完成，不上传文件，不发送消息。</p>
  <h3>月度报价</h3><p>采购成本按月共享。学校单价、用量按客户和月份独立保存。已调价包含相对模拟原值变动的采购成本、报价或用量。导入模板只更新成本，错误行会阻止整批写入。</p>
  <h3>毛利预警</h3><p>单品毛利率 =（报价 − 采购成本）÷ 报价。综合毛利率按总额计算，未扣除税费、配送及损耗。低于客户警戒线即预警，按未舍入值判断，达标底价向上取整到分。默认 A 级 15%、B 级 16%、C 级 18%，均可调整。</p>
  <h3>客户与投标</h3><p>双品牌草稿基于本地模板。投标要求由关键词匹配，需逐句复核。资料按示例有效期与人工登记核验。仅检查同名负责人的制作日期重叠，含首尾日。关联报价为同校同月的单一快照，更新会替换旧版。</p>
  <p>不调用外部模型，无联网行情、文件验真或多人同步。请勿输入真实敏感数据。</p></div>`,null)
}
function reset(){
  modal('重置示例数据？',alertBox('本应用保存的调价、客户档案、跟进草稿和投标修改都将被清除，恢复到 2026 年 12 月的合成示例。其他应用不受影响。','warn'),()=>{
    s=B.seed();page='quote';selectedBid='B1';q=initialQuery()
    finish('示例已重置')
    window.scrollTo(0,0)
  },'确认重置')
}
const actions={
  nav:changePage,month:chooseMonth,choose:chooseClient,help,reset,close,
  pick(id){s.active=id;q=initialQuery();save();changePage('quote')},
  profit:profitInfo,low(){q=initialQuery('low');render()},
  filter(filter){q.filter=filter;q.n=1;render()},
  sort(col){q.dir=q.sort===col?-q.dir:1;q.sort=col;q.n=1;displayRows()},
  clear(){q=initialQuery();render()},
  paginate(n){q.n=Number(n);displayRows();document.querySelector('.sheet').scrollIntoView({block:'start'})},
  adjust,batch:batchDialog,baseline(id){const r=B.sheet(s).find(r=>r.id===id);$('cost').value=B.money(r.baseCost);$('price').value=B.money(r.basePrice);$('qty').value=r.baseQty;calc()},
  suggest(v){$('price').value=B.money(Number(v));calc()},
  import:importDialog,template,history,export:()=>exportDialog(),
  sample(){
    const rows=B.sheet(s)
    $('data').value='商品编号,采购成本\n'+[0,2,5,7].map((i,j)=>rows[i].id+','+B.money(rows[i].baseCost+[105,48,-42,63][j])).join('\n')
    $('file').value='';preview()
  },
  'edit-client':editClient,'new-client':()=>editClient(),'open-quote'(id){s.active=id;save();changePage('quote')},
  draft:id=>draftDialog(id),brand:(brand,el)=>draftDialog(el.dataset.client,brand),
  'load-draft'(index){const f=s.follow[index];draftDialog(f.client,f.brand,f)},
  async copy(){
    const value=get('draft')
    const selected=$('modal').querySelector('.segmented .selected')
    B.checkDraft(selected.dataset.id,B.clientOf(s,selected.dataset.client).brand,value,$('ack')?.checked)
    try{await navigator.clipboard.writeText(value);$('modal').querySelector('[data-act="copy"]').textContent='已复制'}
    catch{$('draft').focus();$('draft').select();fail('文本已选中，请按系统复制快捷键')}
  },
  'new-bid':()=>editBid(),'edit-bid':editBid,bid(id){selectedBid=id;render()},
  'bid-quote'(){const b=activeBid();s.active=b.client;s.month=b.month;save();changePage('quote')},
  link:()=>exportDialog(activeBid()),assembly:assemble,verify:verifyMaterial,
  extract:extractDialog,parse:()=>parseTerms(),append:appendDoc
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('button[data-act]')
  if(!el)return
  if($('error'))$('error').hidden=true
  try{await actions[el.dataset.act](el.dataset.id,el)}catch(error){fail(error.message)}
})
document.addEventListener('input',e=>{
  const id=e.target.id
  if($('error'))$('error').hidden=true
  if(id==='search'){q.search=e.target.value;q.n=1;displayRows()}
  if(['cost','price','qty'].includes(id)){if($('ack'))$('ack').checked=false;calc()}
  if(id==='data')preview()
  if(id==='terms'){$('proposed').innerHTML=alertBox('原文已修改，请重新提取。');$('submit').disabled=true;$('reviewed').checked=false}
  if(/^doc\d+$/.test(id))$('reviewed').checked=false
})
document.addEventListener('change',async e=>{
  const el=e.target
  if(el.id==='category'){q.cat=el.value;q.n=1;displayRows()}
  if(el.id==='limit'){q.limit=Number(el.value);q.n=1;displayRows()}
  if(el.id==='grade')$('threshold').value=B.grades[el.value]
  if(el.id==='file'&&el.files[0]){
    const file=el.files[0]
    $('data').value='';preview()
    if(file.size>250000){fail('文件过大，请上传 250 KB 以内的 UTF-8 CSV');return}
    try{
      const content=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      if($('file')!==el||el.files[0]!==file)return
      $('data').value=content;preview()
    }catch{fail('文件读取失败，请另存为 UTF-8 CSV')}
  }
})
render()
})()

