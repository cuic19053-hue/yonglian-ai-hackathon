(() => {
'use strict'
const F=YLFinance, X=YLSheets, $=s=>document.querySelector(s)
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const num=n=>n.toLocaleString('en-US')
const cash=n=>F.decimal(n).replace(/\B(?=(\d{3})+\.)/g,',')
const label=k=>F.fields[k][0]
const icons={
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2"/>',
  down:'<path d="m6 9 6 6 6-6"/>',right:'<path d="m9 6 6 6-6 6"/>',left:'<path d="m15 6-6 6 6 6"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  reset:'<path d="M3 4v6h6M3.5 10a9 9 0 1 1 1 7"/>',
  help:'<circle cx="12" cy="12" r="9.25"/><path d="M9.1 9a3 3 0 1 1 4.4 2.65Q12 12.4 12 14m0 3h.01"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  alert:'<path d="M10.3 4a2 2 0 0 1 3.4 0L22 18q1 2-2 2H4q-3 0-2-2ZM12 9v4m0 3h.01"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  log:'<path d="M4 6a10 10 0 0 1 17 6 9 9 0 1 1-18 1M3 3v5h5m4 0v5l3 2"/>',
  shop:'<path d="M4 11v10h16V11M2 8l3-5h14l3 5v1a3.3 3.3 0 0 1-6.6 0A3.4 3.4 0 0 1 8.6 9 3.3 3.3 0 0 1 2 9ZM9 21v-6h6v6M9 3 8.5 9M15 3l.5 6"/>',
  file:'<path d="M14 2H6Q4 2 4 4v16q0 2 2 2h12q2 0 2-2V8Zm0 0v6h6M8 12h8m-8 4h6"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  split:'<path d="M4 5h2q6 0 6 7t6 7h3m-3-3 3 3-3 3M4 19h2q6 0 6-7t6-7h3m-3-3 3 3-3 3"/>',
  clipboard:'<rect x="5" y="5" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1" fill="white"/><path d="m9 14 2 2 4-5"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  edit:'<path d="m16 4 4 4M4 20l4-1L21 6l-3-3L5 16z"/>',
  sort:'<path d="M8 20V4L4 8m12-4v16l4-4"/>',
  grid:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18m-12 0v10"/>',
  scale:'<path d="M12 3v18m-5 0h10M4 6h16M5 6l-4 9h8zm14 0-4 9h8z"/>',
  bars:'<path d="M5 19v-6M12 19V5M19 19V9" stroke-width="3"/>',
  flask:'<path d="M9 3h6m-5 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8"/>'
}
const icon=(id,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icons[id]}</svg>`
const btn=(a,name,cls='',i='',id='')=>`<button type="button" class="${cls}" data-a="${a}" data-id="${esc(id)}">${i?icon(i):''}${name}</button>`
const ib=(a,i,title)=>`<button class="bare square" type="button" data-a="${a}" title="${title}" aria-label="${title}">${icon(i,19)}</button>`
const tag=(s,cls='')=>`<span class="tag ${cls}">${s}</span>`
const option=(v,name,sel)=>`<option value="${esc(v)}"${v===sel?' selected':''}>${esc(name)}</option>`
const field=(name,title,value='',attr='')=>`<label>${title}<input name="${esc(name)}" value="${esc(value)}" ${attr}></label>`
const note=(text,cls='')=>`<div class="note ${cls}">${icon(cls==='warn'?'alert':'info')}<div>${text}</div></div>`
const empty=s=>`<div class="empty">${s}</div>`
const table=(heads,body,cls='')=>`<div class="scroll"><table class="${cls}"><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>`
const STORE='yl-finance:v1', month0='2026-11'
const initial=()=>({current:month0,books:{[month0]:F.sample()}})
let db,volatile=false,broken=false
try{
  db=JSON.parse(localStorage.getItem(STORE))||initial()
  F.calculate(db.books[db.current],db.current)
}catch {db=initial();volatile=true;broken=true}
let m,b,c,t,page='home',basis='report',filter='pending',query='',shopFilter='',p=0,sort='sales',dir=-1,toastTimer
const dialog=$('#dialog')
function refresh(){m=db.current;b=db.books[m];c=F.calculate(b,m);t=c.total}
function save(){
  if(!broken) try{localStorage.setItem(STORE,JSON.stringify(db));volatile=false}catch{volatile=true}
}
function toast(msg) {
  const el=$('#toast')
  el.textContent=msg;el.classList.add('visible');clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el.classList.remove('visible'),3400)
}
function finish(msg,confirm=false) {
  F.record(b,msg,undefined,confirm)
  save();dialog.close();render()
  toast(volatile?'仅保存在本页内存中，请下载月报备份':msg)
}
function modal(title,html,actions='',width='') {
  dialog.className=width
  dialog.innerHTML=`<div class="modalhead"><h2 id="modalTitle">${title}</h2>${ib('close','close','关闭')}</div>
    <div class="modalbody">${html}<div id="error" role="alert"></div></div>
    ${actions?`<div class="modalfoot">${actions}</div>`:''}`
  if(!dialog.open) dialog.showModal()
  else dialog.querySelector('button').focus()
  $('.modalbody').scrollTop=0
}
const cancel=()=>btn('close','取消')
const actions=(a,title,id='',cls='primary')=>cancel()+btn(a,title,cls,'',id)
const fail=msg=>{if(dialog.open){$('#error').textContent=msg;$('#error').scrollIntoView({block:'nearest'})}else toast(msg)}
function navigate(to,selection='',shop=''){
  dialog.close();page=to;filter=selection||'all';query='';shopFilter=shop;p=0
  render();window.scrollTo(0,0)
}
const pages={home:'经营总览',rows:'日表核对',fees:'费用分摊',bridge:'管报桥接'}
const titles={...pages,home:'多店经营月报',fees:'共用费用分摊',bridge:'账面与管报桥接'}
const logo=`<svg aria-hidden="true" width="34" height="34" viewBox="0 0 36 36"><rect x="1" y="1" width="34" height="34" rx="10" fill="#087c71"/><path d="M8 9h6l6 10-3 5z" fill="#fff"/><path d="M22 9h6L17 28h-6z" fill="#8cf1cd"/><path d="m13.6 23.5 3.5-6 2.9 5-3.1 5.4z" fill="#ddfff4"/></svg>`
const sampleSource=()=>F.hasSample(b)
function render(){
  refresh()
  $('#top').innerHTML=`<div class="wrap nav"><div class="brand">${logo}永联管报</div>
    <nav>${Object.entries(pages).map(([k,v])=>btn('nav',v+(k==='rows'&&c.pending.length?`<sup>${c.pending.length}</sup>`:''),'navitem '+(page===k?'active':''),'',k)).join('')}</nav>
    <div class="tools">${sampleSource()?tag(icon('flask',14)+(b.rows.some(x=>!x.sample)?'含合成数据':'合成示例'),'demo'):tag('本机数据','good')}
    ${btn('reset','重置示例','bare','reset')}${ib('help','help','使用说明')}</div></div>`
  $('#main').innerHTML=`<div class="wrap">
    <div class="toolbar"><div class="heading"><h1>${titles[page]}</h1>
      ${btn('period',m.slice(0,4)+'年'+m.slice(5)+'月 '+icon('down',14),'month','calendar')}</div>
      <div class="tools">${btn('import','导入日表','','upload')}${btn('download','下载月报','primary','download')}</div>
    </div>
    ${volatile?note('浏览器存储不可用、已满或存档异常。当前修改仅保留在本页，请先导出。','warn'):''}
    ${c.blocked.length?note('有 '+c.blocked.length+' 笔费用权重合计为零，暂未计入利润。请设置权重或调整分摊依据。','warn'):''}
    ${({home,rows,fees,bridge}[page])()}
    </div>`
  $('#foot').innerHTML=`<div class="wrap"><span>永联 AI 入企黑客松 · 财务与商业　<span class="desktop">样例政策仅供演示，不构成财务建议</span></span>
    <div class="tools">${volatile?'仅内存':icon('check',15)+' 本地保存'}${btn('history','操作记录','bare','log')}</div></div>`
}
function metric(name,value,sub,large=false){
  return `<div class="metric ${large?'major':''}"><div>${name}${large?tag(b.confirmed?'已确认':'试算','glass'):''}</div>
    <strong>${value}</strong><small>${sub}</small></div>`
}
function summary(){
  const lines=Array.from({length:19},(_,i)=>`<path d="M${4+i*12} 156Q${170+i*10} ${60-i*4} ${250+i*12} ${100-i*7}T${590+i*8} -20"/>`).join('')
  return `<section class="summary">
    <svg aria-hidden="true" class="wave" viewBox="0 0 600 145" preserveAspectRatio="none" stroke="#98f4d6" stroke-width=".85" fill="none">${lines}</svg>
    ${metric('管报利润（元）',cash(t.profit),'利润率　'+F.ratio(t.profit,t.sales),true)}
    ${metric('净销售额（元）',cash(t.sales),c.stores.length+' 家门店 · '+num(t.units)+' 件')}
    ${metric('销售毛利（元）',cash(t.gross),'毛利率　'+F.ratio(t.gross,t.sales))}
    ${metric('管报费用（元）',cash(t.fee),'剔除加回　'+cash(t.add))}
    ${metric('期末库存（件）',num(t.stock),c.early?c.early+' 项未到月末':'各商品末次结存')}
  </section>`
}
function flow(){
  const is=basis==='report',cost=is?t.fee:t.bookFee,profit=is?t.profit:t.bookProfit
  if(!c.stores.length) return empty('暂无有效日表，请导入或处理待核对行。')
  if(profit<0||t.sales<=0||t.gross<0) return `<div class="negative">${[['净销售额',t.sales],['减　销售成本',t.cogs],['减　'+(is?'管报':'账面')+'费用',cost],[(is?'管报':'账面')+'利润',profit]].map(([k,v])=>`<div>${k}<b>${cash(v)}</b></div>`).join('')}</div>`
  const sw=800,H=245
  const colors=['#4987d8','#55adc2','#7f92cb','#8bb8dd','#197baf','#879db3','#05a292','#d59140','#008471']
  let paths='',nodes=''
  const max=4
  const list=c.stores.length<=max?c.stores:c.stores.slice(0,max-1).concat({shop:'其他 '+(c.stores.length-3)+' 店',sales:F.sum(c.stores.slice(3),'sales'),group:true})
  function node(x,y,h,i,name,v,a,id='',align=false){
    const height=Math.max(h,4),tx=x+(align?-11:18),ty=Math.min(220,Math.max(17,y+h/2-5))
    const title=name+'　'+cash(v)+' 元　占净销售额 '+F.ratio(v,t.sales)
    const short=[...name].length>7?[...name].slice(0,6).join('')+'…':name
    nodes+=`<g class="node" tabindex="0" role="button" aria-label="${esc(title)}" data-a="${a}" data-id="${esc(id)}">
      <title>${esc(title)}</title><rect x="${x}" y="${y}" width="8" height="${height}" rx="2" fill="${colors[i]}"/>
      <text x="${tx}" y="${ty}" text-anchor="${align?'end':'start'}"><tspan>${esc(short)}</tspan><tspan class="val" x="${tx}" dy="20">${cash(v)}</tspan></text></g>`
  }
  function link(x,y,u,v,h,i) {
    const mid=(x+8+u)/2
    paths+=`<path fill="${colors[i]}" fill-opacity=".2" d="M${x+8} ${y} C${mid} ${y} ${mid} ${v} ${u} ${v}v${h}C${mid} ${v+h} ${mid} ${y+h} ${x+8} ${y+h}Z"/>`
  }
  let size=148
  const scale=n=>size*n/t.sales
  while(list.reduce((height,s)=>height+Math.max(scale(s.sales),45),0)>H-4) size--
  let y=48
  // Reserve text space even if one location has nearly all sales.
  const heights=list.map(s=>scale(s.sales))
  const slots=heights.map(h=>Math.max(h,45))
  const gap=Math.max(0,(H-slots.reduce((a,b)=>a+b,0))/(slots.length+1))
  let sy=gap
  list.forEach((s,i)=>{
    const h=heights[i]
    const sy2=sy+(slots[i]-h)/2
    sy+=slots[i]+gap
    link(118,sy2,297,y,h,i)
    node(118,sy2,h,i,s.shop,s.sales,s.group?'detail':'shop',s.group?'':s.shop,true)
    y+=h
  })
  const ch=scale(t.cogs),gh=size-ch,fh=scale(cost),ph=scale(profit)
  const gy=H-34-gh,fy=H-25-fh,py=fy-65-ph
  link(297,48,486,22,ch,5)
  link(297,48+ch,486,gy,gh,6)
  link(486,gy,662,py,ph,8)
  link(486,gy+ph,662,fy,fh,7)
  node(297,48,size,4,'净销售额',t.sales,'allRows')
  node(486,22,ch,5,'销售成本',t.cogs,'allRows')
  node(486,gy,gh,6,'销售毛利',t.gross,'nav','bridge')
  node(662,py,ph,8,is?'管报利润':'账面利润',profit,'nav','bridge')
  node(662,fy,fh,7,is?'管报费用':'账面费用',cost,'nav','fees')
  const mobileItem=(a,id,name,value,i)=>btn(a,`<span><i style="background:${colors[i]}"></i>${esc(name)}</span><b>${cash(value)}</b>`,'miniNode','',id)
  const bar=parts=>`<div class="miniBand">${parts.map(([value,total,i])=>`<i style="width:${value*100/total||0}%;background:${colors[i]}"></i>`).join('')}</div>`
  const mini=`<div class="miniFlow">
    <div class="miniGrid">${list.map((s,i)=>mobileItem(s.group?'detail':'shop',s.group?'':s.shop,s.shop,s.sales,i)).join('')}</div>
    ${bar(list.map((s,i)=>[s.sales,t.sales,i]))}
    ${mobileItem('allRows','','净销售额',t.sales,4)}
    ${bar([[t.cogs,t.sales,5],[t.gross,t.sales,6]])}
    <div class="miniGrid">${mobileItem('allRows','','销售成本',t.cogs,5)}${mobileItem('nav','bridge','销售毛利',t.gross,6)}</div>
    <div class="miniDesc">毛利分为费用与利润 ${icon('down',14)}</div>
    ${bar([[cost,t.gross,7],[profit,t.gross,8]])}
    <div class="miniGrid">${mobileItem('nav','fees',is?'管报费用':'账面费用',cost,7)}${mobileItem('nav','bridge',is?'管报利润':'账面利润',profit,8)}</div>
  </div>`
  return mini+`<div class="flowScroll"><svg class="flow" viewBox="0 0 ${sw} ${H}" aria-label="门店销售、毛利、费用与利润流向，单位元">${paths}${nodes}</svg></div>`
}
function check(title,sub,status,cls,a,id,i){
  return `<button type="button" class="check" data-a="${a}" data-id="${id}"><span class="state ${cls}">${icon(i,18)}</span>
    <div><b>${title}</b><small>${sub}</small></div>${tag(status,cls)}${icon('right',15)}</button>`
}
function checks(){
  const done=Number(!!c.ok.length)+Number(!c.pending.length&&!!c.ok.length)+Number(!c.blocked.length&&!!c.ok.length)+Number(!!b.confirmed)
  return `<section class="panel checks"><div class="panelhead"><h2>月结检查</h2><span class="count">${done} / 4 项完成</span></div>
    <div class="progress">${[0,1,2,3].map(i=>`<i class="${i<done?'complete':''}"></i>`).join('')}</div>
    ${check('日表合并',c.stores.length+' 家门店，共 '+b.rows.length+' 行',c.ok.length?'已导入':'待导入',c.ok.length?'good':'','allRows','','layers')}
    ${check('销售与库存勾稽',c.pending.length?c.pending.length+' 行暂未计入试算':c.ok.length+' 行计入 · '+c.ignored+' 行忽略',c.pending.length?'待处理':c.ok.length?'已通过':'待导入',c.pending.length?'amber':c.ok.length?'good':'','issues','','clipboard')}
    ${check('共用费用分摊',c.fees.length+' 笔费用，'+c.fees.filter(f=>f.reason).length+' 笔剔除',c.blocked.length?'待分摊':c.ok.length?'已平衡':'待导入',c.blocked.length?'amber':c.ok.length?'good':'','nav','fees','split')}
    ${check('账管桥接确认',b.confirmed?'本月结果已确认':'账面利润加回剔除项',b.confirmed?'已确认':'待确认',b.confirmed?'good':'','nav','bridge','scale')}
    </section>`
}
function stores(){
  const list=c.stores.slice().sort((a,b)=>dir*(a[sort]-b[sort]))
  const sorted=(k,title)=>btn('sort',title+icon('sort',13),'sort '+(sort===k?'chosen':''),'',k)
  const cells=s=>`<td>${s.days?s.days.size+' / '+F.days(m):'—'}</td><td>${cash(s.sales)}</td><td>${cash(s.gross)}</td><td>${cash(s.fee)}</td>
    <td class="profit">${cash(s.profit)}</td><td>${F.ratio(s.profit,s.sales)}</td><td>${num(s.stock)}</td>`
  return `<section class="panel detail" id="detail"><div class="panelhead"><h2>门店经营明细 ${tag(c.stores.length+' 家')}</h2>
    ${btn('storeExport','导出明细','bare','download')}</div>
    ${!list.length?empty('暂无门店数据'):table(['门店','有效天数',sorted('sales','净销售额'),sorted('gross','销售毛利'),sorted('fee','管报费用'),sorted('profit','管报利润'),'利润率',sorted('stock','期末库存'),'追溯'],
    list.map((s,i)=>`<tr><td>${btn('shop',`<i class="shopIcon s${c.stores.indexOf(s)%4}">${icon('shop',16)}</i>${esc(s.shop)}`,'shopName','',s.shop)}</td>${cells(s)}<td>${btn('shop','查看','link','',s.shop)}</td></tr>`).join('')+`<tr class="total"><td>合计</td>${cells(t)}<td></td></tr>`)}
    </section>`
}
function home(){
  return summary()+`<div class="overview"><section class="panel chart">
    <div class="panelhead"><h2>利润流向 ${ib('flowInfo','info','流向图说明')}</h2>
    <div class="seg">${btn('basis','管报口径',basis==='report'?'on':'','','report')}${btn('basis','账面口径',basis==='book'?'on':'','','book')}</div></div>
    ${flow()}<div class="caption">单位为元 · 点击节点追溯明细</div>
    </section>${checks()}</div>`+stores()
}

function rows(){
  const tabs={pending:'待核对 '+c.pending.length,ok:'已计入 '+c.ok.length,ignored:'已忽略 '+c.ignored,all:'全部 '+c.records.length}
  const shops=[...new Set(c.records.map(r=>r.shop).filter(Boolean))]
  return `<section class="panel">
    <div class="panelhead wraprow"><div class="tabs">${Object.keys(tabs).map(k=>btn('filter',tabs[k],filter===k?'on':'','',k)).join('')}</div>
    <div class="tools filters"><select id="shopFilter" aria-label="筛选门店">${option('','全部门店',shopFilter)}${shops.map(s=>option(s,s,shopFilter)).join('')}</select>
    <label class="search">${icon('search')}<input id="query" placeholder="搜索商品、文件或异常" aria-label="搜索日表" value="${esc(query)}"></label></div></div>
    <div class="inset">${c.pending.length?`<div class="attention">${note('待核对行不参与计算。同日同店同商品只计一次，请核实重复行后保留正确记录。','warn')}${btn('impact','试算核对影响','','bars')}</div>`:note('日表按门店、日期、商品编码查重。销售额和库存均按行勾稽，点击原行可复核。')}</div>
    <div id="records">${recordList()}</div></section>`
}
function rowStatus(r) {
  return r.row.ignored?tag('已忽略'):r.issues.length?[...new Set(r.issues.map(i=>i.kind))].map(s=>tag(s+(s==='重复'?'行':'差异'),'amber')).join(' '):tag('已计入','good')
}
function recordList(){
  const list=c.records.filter(r=>(!shopFilter||r.shop===shopFilter)
    && (filter==='all'||(filter==='pending'&&r.issues.length)||(filter==='ok'&&!r.issues.length&&!r.row.ignored)||(filter==='ignored'&&r.row.ignored))
    && (!query||[r.shop,r.sku,r.day,r.row.file,...r.issues.map(x=>x.kind+x.msg)].join(' ').toLowerCase().includes(query.toLowerCase())))
  const size=14, pages=Math.ceil(list.length/size)
  p=Math.max(0,Math.min(p,pages-1))
  if(!list.length) return empty(filter==='pending'&&!c.pending.length?'没有待核对行。'+btn('allRows','查看全部日表','link'):'没有匹配的记录。'+btn('allRows','清空筛选','link'))
  return table(['门店 / 日期','状态','商品编码','销量','净销售额','期初','入库','期末','来源文件 / 原行','操作'],
    list.slice(p*size,(p+1)*size).map(r=>{
      const d=r.row.data
      return `<tr><td>${btn('row',esc(r.shop||'门店缺失'),'link bold','',r.row.id)}<small>${esc(r.day||'日期缺失')}</small></td><td>${rowStatus(r)}</td><td>${esc(r.sku)}</td><td>${esc(d.units)}</td>
        <td>${r.sales==null?esc(d.sales):cash(r.sales)}</td><td>${esc(d.start)}</td><td>${esc(d.incoming)}</td><td>${esc(d.end)}</td>
        <td>${btn('row',esc(r.row.file)+' · '+r.row.line+' 行','link source','',r.row.id)}</td>
        <td>${btn('row',r.issues.length?'核对':r.row.ignored?'恢复':'查看','link','',r.row.id)}</td></tr>`
    }).join(''))+
    `<div class="pager">共 ${list.length} 行 ${btn('prev','上一页','small')} ${p+1} / ${pages} ${btn('next','下一页','small')}</div>`
}
function impact(){
  const {before,after,edits,excluded}=F.impact(b,m)
  const delta=(n,format)=> (n>0?'+':'')+format(n)
  modal('试算核对影响',`<div class="stack">
    ${note('按当月全部待核对行预演，未修改日表。假设 '+edits+' 行采用公式建议值，'+excluded+' 行作为相同副本忽略，费用按新权重重新分摊。')}
    ${table(['指标','当前试算','假设核对后','变动'],[['净销售额','sales'],['销售成本','cogs'],['管报费用','fee'],['管报利润','profit'],['期末库存（件）','stock']].map(([name,k])=>{
      const format=k==='stock'?num:cash
      return `<tr><td>${name}</td><td>${format(before.total[k])}</td><td>${format(after.total[k])}</td><td>${delta(after.total[k]-before.total[k],format)}</td></tr>`
    }).join(''))}
    <h3>各店管报利润变动（元）</h3>
    ${table(['门店','当前试算','假设核对后','变动'],[...new Set([...before.stores,...after.stores].map(s=>s.shop))].map(name=>{
      const a=before.stores.find(s=>s.shop===name)?.profit||0,z=after.stores.find(s=>s.shop===name)?.profit||0
      return `<tr><td>${esc(name)}</td><td>${cash(a)}</td><td>${cash(z)}</td><td>${delta(z-a,cash)}</td></tr>`
    }).join(''))}
    ${after.pending.length||after.blocked.length?note('预演后仍有 '+after.pending.length+' 行待核对，'+after.blocked.length+' 笔费用待分摊。结果仅涵盖有效部分。','warn'):''}
    <p>仅按销量、单价和库存等式推算。重复行须十项字段相同且无其他异常才保留首行。冲突记录仍隔离，最终结果以逐行人工核实为准。</p></div>`,btn('close','返回核对','primary'),'wide')
}
const getRow=id=>c.records.find(r=>r.row.id===+id)
function rowModal(id){
  const r=getRow(id), row=r.row
  const data=k=>field(k,label(k)+(r.fix[k]!=null?' · 建议 '+r.fix[k]:''),row.data[k],row.ignored?'disabled':'maxlength="120"')
  const peers=r.peers.map(getRow)
  modal('核对日表原行',`
    <div class="line wraprow"><b>${esc(row.file)} · 第 ${row.line} 行</b><span>${rowStatus(r)}</span></div>
    ${r.issues.length?note(r.issues.map(x=>esc(x.msg)).join('<br>'),'warn'):row.ignored?note('忽略原因　'+esc(row.ignored)):''}
    ${peers.length?`<div class="peers"><b>其他重复行</b>${peers.map(({row:x})=>btn('row',`#${x.id} ${esc(x.file)} 第 ${x.line} 行 · 销量 ${esc(x.data.units)} · 净销售额 ${esc(x.data.sales)}`,'link','',x.id)).join('')}</div>`:''}
    <div class="formgrid editrow">${F.keys.map(data).join('')}</div>
    ${Object.keys(r.fix).length?btn('suggest','填写建议值','soft','edit',id)+'<small>按现有销量、成交单价及进销存关系推算，保存前请核实。</small>':''}
    <details><summary>原始映射值 · 行编号 #${id}</summary><div class="raw">${F.keys.map(k=>`<span>${label(k)}　<b>${esc(row.raw[k])}</b></span>`).join('')}</div></details>
    ${row.ignored?'':field('reason','处理备注（忽略时必填）','','maxlength="120" placeholder="填写核对依据"')}`,
    row.ignored?actions('restore','恢复并重新勾稽',id):btn('ignore','忽略此行','dangerText','',id)+
      (peers.length?btn('keep','仅保留此行','','',id):'')+btn('saveRow','确认修改','primary','',id),'wide')
}
function saveRow(id,keep) {
  const r=getRow(id),row=r.row
  const data=Object.fromEntries(F.keys.map(k=>[k,dialog.querySelector('[name="'+k+'"]').value.trim()]))
  const note=dialog.querySelector('[name=reason]').value.trim()
  const diff=F.keys.filter(k=>data[k]!==row.data[k]).map(k=>label(k)+' '+row.data[k]+' → '+data[k])
  if(!diff.length&&!keep) return fail('请先修改字段或关闭窗口')
  if(keep&&['shop','day','sku'].some(k=>data[k]!==row.data[k])) return fail('业务键已变更，请先单独确认修改')
  const test={...b,rows:b.rows.map(x=>x===row?{...x,data}:keep&&r.peers.includes(x.id)?{...x,ignored:'重复'}:x)}
  const issues=F.reconcile(test,m).find(x=>x.row.id===+id).issues
  if(issues.length) return fail(issues.map(x=>x.msg).join('。'))
  if(keep){
    modal('确认处理重复行',`<p>保留 #${id} ${esc(row.file)} 第 ${row.line} 行，其余 ${r.peers.length} 行标为忽略。可在已忽略列表恢复。</p>`+
      table(['忽略行','来源','销量','净销售额'],r.peers.map(k=>{const x=getRow(k).row;return `<tr><td>#${k}</td><td>${esc(x.file)} 第 ${x.line} 行</td><td>${esc(x.data.units)}</td><td>${esc(x.data.sales)}</td></tr>`}).join('')),
      actions('keepConfirm','确认保留 #'+id,id))
    pendingKeep=()=>apply()
  } else apply()
  function apply(){
    row.data=data
    if(keep) for(const k of r.peers) getRow(k).row.ignored='重复，保留 #'+id
    finish((keep?'保留 #'+id+'，忽略 #'+r.peers.join('、#'):'修改 #'+id)+' '+diff.join('，')+(note?' · '+note:''))
  }
}
let pendingKeep
function fees(){
  const allocated=F.sum(b.fees,'amount')
  return `<section class="panel"><div class="panelhead wraprow"><h2>共用费用池 ${tag(b.fees.length+' 笔')}</h2>
    <div class="tools">${btn('weights','门店权重','','edit')}${btn('fee','新增费用','primary','plus')}</div></div>
    <div class="inset">${note('按元录入，分摊精确到分。剩余分依权重乘金额后的余数从大到小补齐，同余按门店名称字序分配。剔除仅影响管报。')}</div>
    ${b.fees.length?table(['费用项目','账面金额（元）','分摊依据','已分摊','管报金额','管报状态','操作'],c.fees.map(f=>`
      <tr><td>${btn('parts',esc(f.name),'link bold','',f.id)}<small>${f.id}</small></td><td>${cash(f.amount)}</td>
      <td>${btn('fee',F.policies[f.basis]+icon('edit',14),'bare small','',f.id)}</td>
      <td>${f.parts?cash(f.amount):tag('权重为零','amber')}</td><td>${!f.parts?'—':cash(f.reason?0:f.amount)}</td>
      <td>${tag(f.reason?'已剔除':'计入',f.reason?'amber':'good')}</td>
      <td>${btn('parts','分摊明细','link','',f.id)}${btn('exclude',f.reason?'恢复':'剔除','link','',f.id)}${btn('fee','编辑','link','',f.id)}</td></tr>`).join('')+
        `<tr class="total"><td>合计</td><td>${cash(allocated)}</td><td></td><td>${cash(t.bookFee)}</td><td>${cash(t.fee)}</td><td colspan="2">未分摊 ${cash(c.unallocated)} 元</td></tr>`):empty('本月没有共用费用，可新增费用并选择分摊方式。')}</section>
    <section class="panel"><div class="panelhead"><h2>分摊到店</h2>${btn('nav','查看管报桥接 '+icon('right'),'link','','bridge')}</div>
      ${!c.stores.length?empty('请先导入日表'):table(['门店','营业面积（㎡）','自定权重',...c.fees.map(f=>btn('parts',esc(f.name),'link','',f.id)),'账面费用','剔除加回','管报费用'],
        c.stores.map((s,i)=>`<tr><td>${esc(s.shop)}</td><td>${s.area}</td><td>${s.custom}</td>
        ${c.fees.map(f=>`<td>${f.parts?cash(f.parts[i].value):'—'}</td>`).join('')}<td>${cash(s.bookFee)}</td><td>${cash(s.add)}</td><td class="profit">${cash(s.fee)}</td></tr>`).join(''))}
    </section>`
}
const getFee=id=>b.fees.find(f=>f.id===id)
function feeModal(id) {
  const f=getFee(id)||{name:'',basis:'sales'}
  modal(id?'编辑费用与分摊政策':'新增共用费用',`<div class="stack">
    ${field('name','费用名称',f.name,'maxlength="36" placeholder="例如：区域物流服务费"')}
    ${field('amount','账面金额（元）',f.amount?F.decimal(f.amount):'','inputmode="decimal" placeholder="请输入正数，最多两位小数"')}
    <label>分摊依据<select name="basis">${Object.entries(F.policies).map(([k,v])=>option(k,v,f.basis)).join('')}</select></label>
    ${note('按已计入日表的门店分摊。营业面积和自定权重可在门店权重中设置，零权重门店分得 0 元。')}
    ${f.reason?note('此费用已从管报剔除。'+esc(f.reason),'warn'):''}</div>`,
    (id?btn('deleteFee','删除费用','dangerText','',id):'')+actions('saveFee','保存并重算',id))
}
const input=name=>dialog.querySelector('[name="'+name+'"]').value.trim()
function saveFee(id){
  const amount=F.money(input('amount')),name=input('name'),basis=input('basis')
  if (!name||!amount) return fail('请填写名称和大于 0、小于 10 亿元的金额，最多两位小数')
  if(b.fees.some(f=>f.name===name&&f.id!==id)) return fail('费用名称重复，请核对或使用不同名称')
  const prev=getFee(id)
  if(prev){
    const before=prev.name+' '+F.decimal(prev.amount)+' 元 '+F.policies[prev.basis]
    Object.assign(prev,{name,amount,basis})
    finish('修改 '+id+' '+before+' → '+name+' '+F.decimal(amount)+' 元 '+F.policies[basis])
  }else{
    if(b.fees.length>=100) return fail('每月最多录入 100 笔费用')
    b.feeSeq=Math.max(b.feeSeq||0,...b.fees.map(x=>Number(x.id.slice(1))))+1
    const id='F'+String(b.feeSeq).padStart(3,'0')
    b.fees.push({id,name,amount,basis,reason:''})
    finish('新增 '+id+' '+name+' '+F.decimal(amount)+' 元 · '+F.policies[basis])
  }
}
function parts(id){
  const f=c.fees.find(x=>x.id===id)
  modal('分摊明细 · '+esc(f.name),`<p>${id}　账面金额 <b>${cash(f.amount)}</b> 元，按${F.policies[f.basis]}分摊</p>
    ${f.parts?table(['门店','权重','占比','补余分','分摊金额（元）'],f.parts.map(x=>`<tr><td>${esc(x.shop)}</td>
      <td>${f.basis==='sales'?cash(x.weight):num(x.weight)}</td><td>${F.ratio(x.weight,F.sum(f.parts,'weight'))}</td><td>${x.extra?'+1 分':'—'}</td><td>${cash(x.value)}</td></tr>`).join('')+
      `<tr class="total"><td>合计</td><td></td><td>100%</td><td></td><td>${cash(F.sum(f.parts,'value'))}</td></tr>`):note('没有可用权重，请调整分摊依据或门店权重。','warn')}
    ${f.reason?note('管报已剔除，原因：'+esc(f.reason),'warn'):note('该费用同时计入账面和管报。')}`,
    btn('exclude',f.reason?'恢复计入':'从管报剔除','','',id)+btn('fee','编辑政策','primary','',id),'wide')
}
function weights(){
  if(!c.stores.length) return toast('请先导入有效日表')
  modal('门店分摊权重',note('面积和权重均填非负整数。新增店默认值为 0，若合计为 0 将暂停相关费用的分摊。')+
    table(['门店','营业面积（㎡）','自定权重'],c.stores.map((s,i)=>`<tr><td>${esc(s.shop)}</td>${['area','custom'].map(k=>`<td><input aria-label="${esc(s.shop)}${F.policies[k]}" inputmode="numeric" name="${k+i}" value="${s[k]}"></td>`).join('')}</tr>`).join('')),
    actions('saveWeights','保存并重算'),'wide')
}
function saveWeights(){
  const list=c.stores.map((s,i)=>({shop:s.shop,area:F.count(input('area'+i)),custom:F.count(input('custom'+i))}))
  if(list.some(x=>x.area===null||x.custom===null)) return fail('权重与面积必须为 0 到 9999999 的整数')
  const changes=list.flatMap((s,i)=>['area','custom'].filter(k=>s[k]!==c.stores[i][k]).map(k=>s.shop+F.policies[k]+' '+c.stores[i][k]+' → '+s[k]))
  if(!changes.length) return dialog.close()
  for(const x of list) x.sample=b.weights.some(old=>old.shop===x.shop&&old.sample&&(old.area===x.area||old.custom===x.custom))
  b.weights=b.weights.filter(x=>!list.some(s=>s.shop===x.shop)).concat(list)
  finish('修改权重 · '+changes.join('，'))
}
function exclude(id){
  const f=getFee(id)
  modal(f.reason?'恢复计入管报':'从管报剔除',`<p>${id}　${esc(f.name)}　<b>${cash(f.amount)} 元</b></p>
    ${note('账面记录与分摊比例保留。'+(f.reason?'恢复后该项计入管报费用。':'剔除后该项分摊金额将加回各店管报利润，可随时恢复。'))}
    ${f.reason?'<p>原剔除理由　'+esc(f.reason)+'</p>':field('reason','剔除理由（必填）','','maxlength="120" placeholder="请填写本次调整依据"')}`,actions('toggleFee',f.reason?'确认恢复':'确认剔除',id))
}

function bridge(){
  const adds=c.fees.filter(f=>f.reason)
  return `<section class="panel"><div class="panelhead wraprow"><h2>利润桥接 ${tag(b.confirmed?'已确认':'试算',b.confirmed?'good':'amber')}</h2>
      <div class="tools">${btn('history','操作记录','bare','log')}${btn('review',b.confirmed?'撤销确认':'确认月结','primary','clipboard')}</div></div>
    <div class="equation">${[['账面利润',t.bookProfit],['剔除加回',t.add],['管报利润',t.profit]].map(([k,v],i)=>`${i?'<span>'+(i===1?'+':'=')+'</span>':''}<div>${k}<strong>${cash(v)}</strong></div>`).join('')}</div>
    <div class="inset">${note('账面利润 = 净销售额 '+cash(t.sales)+' − 销售成本 '+cash(t.cogs)+' − 已分摊账面费用 '+cash(t.bookFee)+' 元。桥接差额 '+cash(t.bookProfit+t.add-t.profit)+' 元。')}
    ${c.pending.length?note(c.pending.length+' 行待核对，暂不计入。'+btn('issues','处理异常','link'),'warn'):''}
    ${c.gaps||c.early?note('当前有效日表缺少 '+c.gaps+' 个店日，'+c.early+' 个门店商品未覆盖月末。月结前请核实范围。','warn'):''}</div>
    ${table(['门店','销售毛利','账面费用','账面利润','加回金额','管报利润','勾稽差额','追溯'],[...c.stores,t].map(s=>`<tr class="${s===t?'total':''}"><td>${esc(s.shop||'合计')}</td>
      ${['gross','bookFee','bookProfit','add','profit'].map(k=>'<td>'+cash(s[k])+'</td>').join('')}<td>${cash(s.bookProfit+s.add-s.profit)}</td>
      <td>${s.shop?btn('shop','追溯','link','',s.shop):''}</td></tr>`).join(''))}
    </section>
    <section class="panel"><div class="panelhead"><h2>管报剔除清单</h2>${btn('nav','管理费用 '+icon('right'),'link','','fees')}</div>
    ${adds.length?table(['费用名称','来源编号','剔除理由','加回金额','操作'],adds.map(f=>`<tr><td>${btn('parts',esc(f.name),'link','',f.id)}</td><td>${f.id}</td>
      <td class="long">${esc(f.reason)}</td><td>${cash(f.parts?f.amount:0)}</td><td>${btn('exclude','恢复计入','link','',f.id)}</td></tr>`).join('')):empty('本月没有剔除项目')}</section>`
}
function shop(name){
  const s=c.stores.find(x=>x.shop===name)
  modal(esc(name)+' · 利润追溯',`<p>有效日表 ${s.days.size} 天，共 ${s.lines} 行。末次库存合计 ${num(s.stock)} 件。</p>
    <div class="stack">${[['净销售额',s.sales],['减　销售成本',s.cogs],['减　账面费用',s.bookFee],['账面利润',s.bookProfit],['加　剔除费用',s.add],['管报利润',s.profit]].map(([n,v])=>`<div class="line"><span>${n}</span><b>${cash(v)}</b></div>`).join('')}</div><h3>费用来源</h3>
    ${table(['分摊项目','分摊金额','管报处理'],c.fees.map(f=>`<tr><td>${btn('parts',esc(f.name),'link','',f.id)}</td><td>${f.parts?cash(f.parts.find(x=>x.shop===name).value):'—'}</td><td>${f.reason?'剔除':'计入'}</td></tr>`).join(''))}`,btn('nav','查看分摊','','','fees')+btn('storeRows','追溯日表原行','primary','',name))
}

function download(blob,name) {
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),15000)
}
let files=[],mode='append',draft,importSeq=0
function exampleText() {
  return [F.keys.map(label).join(','),[m+'-01','湖畔店','YL-301',100,25,12,113,'35.90','430.80','22.20'].join(','),
    [m+'-01','东街店','YL-301',90,20,16,94,'35.90','574.40','22.20'].join(',')].join('\r\n')
}
function startImport(){
  files=[];mode='append';draft=null;importSeq++
  modal('导入日表 · '+m,`
    <div class="stack"><div class="line wraprow"><b>选择一份或多份门店日表</b>${btn('template','下载 CSV 模板','link','download')}</div>
    <label class="drop" id="drop">${icon('upload',26)}<strong>选择文件或拖放到这里</strong><small>UTF-8 CSV、TSV 或 XLSX 首张表 · 合计不超过 5 MB</small>
    <input type="file" id="files" accept=".xlsx,.csv,.tsv,.txt" multiple></label>
    <div class="line wraprow"><b>也可从 Excel 粘贴含表头的数据</b>${btn('example','填入两店示例','link')}</div>
    <textarea id="paste" rows="5" aria-label="粘贴日表" placeholder="${esc(exampleText())}"></textarea>
    ${note('将导入当前月份。每个门店每天每个商品一行，金额以元为单位。XLSX 请将公式粘贴为值。若需单独试算，请先切换到空白月份。')}</div>`,actions('parse','下一步 · 映射字段'),'wide')
  const drop=$('#drop')
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
  drop.ondragleave=()=>drop.classList.remove('over')
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');$('#files').files=e.dataTransfer.files;fileChange()}
  $('#files').onchange=fileChange
}
function fileChange(){
  const a=Array.from($('#files').files)
  $('#drop strong').textContent=a.length?'已选 '+a.length+' 份 · '+a.map(f=>f.name).join('、'):'选择文件或拖放到这里'
}
async function parseFiles(){
  const seq=++importSeq, raw=$('#paste').value, list=Array.from($('#files').files),loaded=[]
  if(!list.length&&!raw.trim()) return fail('请选择文件或粘贴日表')
  if(list.reduce((n,f)=>n+f.size,0)+new Blob([raw]).size>5*1024*1024) return fail('合计大小超过 5 MB，请分批导入')
  if(list.length>150) return fail('每次最多选择 150 份文件')
  const trigger=dialog.querySelector('[data-a=parse]');trigger.disabled=true;trigger.textContent='正在读取…'
  try {
    for(const file of list){
      const buf=await file.arrayBuffer()
      if(/\.xls$/i.test(file.name)) throw Error('请先另存为 XLSX 或 CSV')
      const rows=/\.xlsx$/i.test(file.name)?await X.readBook(buf):F.parseTable(new TextDecoder('utf-8',{fatal:true}).decode(buf))
      loaded.push(F.sourceFile(file.name,rows))
    }
    if(raw.trim()) loaded.push({...F.sourceFile('粘贴日表.csv',F.parseTable(raw)),sample:raw.trim().replaceAll('\r','')===exampleText().replaceAll('\r','')})
    if(F.sum(loaded.map(f=>({n:f.body.length})),'n')>5000) throw Error('单次导入不能超过 5000 行')
    if(!dialog.open||!trigger.isConnected||seq!==importSeq) return
    files=loaded;mapping()
  } catch(e){
    if(trigger.isConnected){trigger.disabled=false;trigger.textContent='下一步 · 映射字段';fail('读取失败，请检查表头与文件编码。'+e.message)}
  }
}
function mapping(){
  modal('映射字段 · '+m,`<div class="stack">
    ${note('已按表头自动匹配。请逐份复核，缺失或重名的字段需要手工选择。括号内为原列序号。')}
    ${files.map((f,i)=>`<details ${!i||Object.values(f.map).includes(-1)?'open':''}>
      <summary>${esc(f.name)} · ${f.body.length} 行</summary>
      <div class="formgrid map">${F.keys.map(k=>`<label>${label(k)}
        <select aria-label="${esc(f.name)} ${label(k)}" data-file="${i}" data-key="${k}">${option(-1,'请选择原列',f.map[k])}
        ${f.headers.map((h,j)=>option(j,h+' ('+(j+1)+')',f.map[k])).join('')}</select></label>`).join('')}</div>
      <small>首行预览</small>${table(f.headers.map(esc),'<tr>'+f.headers.map((_,j)=>'<td>'+esc(f.body[0].cells[j])+'</td>').join('')+'</tr>')}
    </details>`).join('')}
    <label>合并方式<select name="mode">
      ${option('append','追加并查重 · 保留原行',mode)}${option('daily','替换同门店同日期的完整日表（含所有商品）',mode)}${option('month','替换本月全部日表（保留费用和权重）',mode)}
    </select></label></div>`,btn('import','重新选择')+btn('preview','预览合并结果','primary'),'wide')
}
function preview(){
  mode=input('mode')
  let records,res
  try {
    records=files.flatMap(file=>F.convert(file).map(x=>({...x,sample:!!file.sample})))
    res=F.merge(b,records,mode,m)
  } catch(e) { return fail(e.message) }
  const result=F.calculate(res.book,m)
  if(result.stores.length>200) return fail('演示版每月最多支持 200 家有效门店')
  draft=res.book
  const duplicates=result.pending.filter(r=>r.duplicateCount)
  const missing=result.stores.filter(s=>!s.area||!s.custom)
  modal('确认合并 · '+m,`<div class="stack">
    ${note((mode==='append'?'追加并查重':mode==='daily'?'按门店与日期替换整张日表':'全月替换')+'。将新增 '+records.length+' 行，移除 '+res.removed+' 行。'+(res.removed?'被替换原行无法撤销，请确保已备份。':''),res.removed?'warn':'')}
    ${table(['合并后','门店','已计入','待核对','其中重复','已忽略'],`<tr><td>${result.records.length} 行</td><td>${result.stores.length} 家有效</td><td>${result.ok.length}</td><td>${result.pending.length}</td><td>${duplicates.length}</td><td>${result.ignored}</td></tr>`)}
    ${result.pending.length?note('待核对行将暂时隔离。重复时，新旧记录均不计入，直至人工选定。','warn'):''}
    ${missing.length?note('有 '+missing.length+' 家门店的面积或自定权重为零，请复核门店权重。本月原有费用政策会保留。','warn'):''}
    <b>合并后抽查（优先列出异常）</b>
    ${table(['来源','门店','日期','商品','状态'],[...result.pending,...result.ok.filter(r=>r.row.id>=b.next)].slice(0,6).map(r=>`<tr><td>${esc(r.row.file)} · ${r.row.line} 行</td><td>${esc(r.shop)}</td><td>${esc(r.day)}</td><td>${esc(r.sku)}</td><td>${rowStatus(r)}</td></tr>`).join(''))}
    </div>`,btn('mapping','返回映射')+btn('commit','确认导入','primary'),'wide')
}
function commit(){
  const count=draft.next-b.next,removed=b.rows.length+count-draft.rows.length
  db.books[m]=b=draft;draft=null;files=[];page='rows'
  filter=F.calculate(b,m).pending.length?'pending':'all';p=0;query=shopFilter=''
  finish('导入 '+count+' 行，替换 '+removed+' 行')
}
function review(){
  if(b.confirmed) return modal('撤销月结确认','<p>撤销后将恢复为试算状态，当前数据和调整记录保留。</p>',actions('revoke','确认撤销'))
  const warn=!c.ok.length?'请先导入有效日表。':c.pending.length?'还有 '+c.pending.length+' 行待核对。':c.blocked.length?'有费用未完成分摊，请检查权重。':!c.bridge?'账管勾稽存在差额。':''
  const zero=b.fees.some(f=>['custom','area'].includes(f.basis)&&c.stores.some(s=>!s[f.basis]))
  modal('月结确认 · '+m,`<div class="stack"><div class="line">管报利润 <strong>${cash(t.profit)} 元</strong></div>
    ${warn?note(warn,'warn'):note('账面利润 '+cash(t.bookProfit)+' 元，加回 '+cash(t.add)+' 元。分摊与桥接差额均为 0.00 元。')}
    <p>共 ${c.stores.length} 家有效门店，计入 ${c.ok.length} 行，忽略 ${c.ignored} 行。请核实忽略原因、费用政策和门店范围。</p>
    ${c.gaps||c.early?note('有效日表缺少 '+c.gaps+' 个店日，'+c.early+' 个门店商品未覆盖月末。请确认是否符合实际营业范围。','warn'):''}
    ${zero?note('存在面积或权重为零的门店，相应费用未分配到这些门店。','warn'):''}
    ${c.canConfirm?'<label class="choice"><input type="checkbox" id="agree">我已核对纳入范围、权重、剔除理由与利润结果。</label>':''}</div>`,
    c.canConfirm?actions('confirm','确认月结'):cancel()+btn(!b.rows.length?'import':c.pending.length?'issues':!c.ok.length?'allRows':'nav','前往处理','primary','','fees'))
}
function downloadModal(){
  modal('下载月报 · '+m,`<div class="stack">
    <div class="line"><b>Excel 工作簿（.xlsx）</b>${tag(b.confirmed?'已确认':'试算草稿',b.confirmed?'good':'amber')}</div>
    <p>含月报说明、门店经营、账管桥接、费用分摊、日表追溯和操作记录。原始映射值与修正值一同导出。</p>
    ${sampleSource()?note('工作簿含合成示例数据。'):''}
    ${!b.confirmed?note('本月尚未确认。'+c.pending.length+' 行待核对，'+cash(c.unallocated)+' 元尚未分摊，均未计入试算。','warn'):''}</div>`,
    (b.confirmed?cancel():btn('review','月结确认'))+btn('export',b.confirmed?'下载已确认月报':'下载试算草稿','primary','download'))
}
function period(){
  modal('切换月份',`<div class="stack"><label>月份<input type="month" min="1900-01" max="2199-12" name="period" value="${m}"></label>
    <small>各月独立保存。首次打开的月份为空，可导入日表并设置费用。</small>
    <div class="tools wraprow">${Object.keys(db.books).sort().reverse().map(k=>btn('periodSet',k,m===k?'soft':'','',k)).join('')}</div></div>`,
    actions('periodSet','打开月份'))
}
function setMonth(id){
  const key=id||input('period')
  if(!F.validPeriod(key)) return fail('请输入有效月份，例如 2026-11')
  db.current=key;db.books[key]??=F.blank();save();navigate('home')
}
function history(){
  modal('操作记录 · '+m,b.history.length?b.history.slice().reverse().map(x=>`<div class="log"><small>${new Date(x.time).toLocaleString('zh-CN',{hour12:false})}</small>${esc(x.text)}</div>`).join(''):empty('尚无人工操作。核对、分摊与月结操作将在此记录。'))
}
function help(){
  modal('使用说明',`<div class="stack">
    ${note('永联 AI 入企黑客松 · 财务与商业。示例门店、流水和政策均为合成，不能作为财务建议。')}
    <h3>先核对，再分摊</h3><p>按月份选择日表，映射十个字段。同一门店、日期与商品编码唯一。重复和异常行不计入试算。销量 × 成交单价须等于净销售额，期初 + 入库 − 销量须等于期末，连续有效日还会核对上日期末和本日期初。</p>
    <h3>计算口径</h3><p>销售成本为销量乘单位成本。期末库存取各店各商品本月末次有效结存。只向当月有有效行的门店分摊费用。剔除项全额加回，不删除账面费用。</p>
    <h3>规则边界</h3><p>字段识别、勾稽和建议值由本地规则计算，未调用大模型。无法确认原始凭证真伪、税务分类、缺失商品或实际营业日。仅支持非负整数件数、人民币两位小数，不处理退货、调拨和税额拆分。</p>
    <p>数据保存在本机当前浏览器。只导入脱敏演示资料，清理浏览器数据前请下载月报。</p></div>`,btn('close','知道了','primary'))
}
const handlers={
  close:()=>dialog.close(),nav:id=>navigate(id,id==='rows'&&c.pending.length?'pending':'all'),period,periodSet:setMonth,
  help,history,impact,download:downloadModal,review,import:startImport,parse:parseFiles,mapping,preview,commit,
  example:()=>{$('#paste').value=exampleText()},
  template:()=>download(new Blob(['\uFEFF'+exampleText()],{type:'text/csv;charset=utf-8'}),'门店日表模板_'+m+'.csv'),
  export:()=>{
    download(X.xlsx(X.report(b,m)),m+'_多店经营月报_'+(b.confirmed?'已确认':'试算草稿')+'.xlsx')
    dialog.close();toast('已生成月报工作簿')
  },
  storeExport:()=>{
    const report=X.report(b,m)
    download(X.xlsx({'门店经营':report['门店经营'],'说明':report['月报说明']}),m+'_门店明细_'+(b.confirmed?'已确认':'试算草稿')+'.xlsx')
  },
  confirm:()=>{if(!$('#agree').checked||!c.canConfirm) return fail('请先核对并勾选确认项');finish('已确认 '+m+' 月结，管报利润 '+cash(t.profit)+' 元',true)},
  revoke:()=>finish('返回试算状态'),
  basis:id=>{basis=id;render()},sort:id=>{dir=sort===id?-dir:-1;sort=id;render()},
  detail:()=>$('#detail').scrollIntoView(),shop,allRows:()=>navigate('rows','all'),issues:()=>navigate('rows',c.pending.length?'pending':'ok'),
  storeRows:id=>navigate('rows','all',id),filter:id=>{filter=id;p=0;render()},
  prev:()=>{p--;$('#records').innerHTML=recordList()},next:()=>{p++;$('#records').innerHTML=recordList()},
  row:rowModal,saveRow:id=>saveRow(id,false),keep:id=>saveRow(id,true),keepConfirm:()=>{pendingKeep();pendingKeep=null},
  suggest:id=>{for(const [k,v] of Object.entries(getRow(id).fix))dialog.querySelector('[name="'+k+'"]').value=v;toast('建议值已填入，核实后确认修改')},
  ignore:id=>{
    const reason=input('reason');if(!reason) return fail('请先填写忽略原因')
    getRow(id).row.ignored=reason;finish('忽略 #'+id+' · '+reason)
  },
  restore:id=>{delete getRow(id).row.ignored;finish('恢复 #'+id+' 并重新勾稽')},
  fee:feeModal,saveFee,weights,saveWeights,parts,exclude,
  toggleFee:id=>{
    const f=getFee(id),reason=f.reason?'':input('reason')
    if(!f.reason&&!reason) return fail('请填写剔除理由')
    const msg=(f.reason?'恢复计入 ':'剔除 ')+f.id+' '+f.name+' · '+(f.reason||reason)
    f.reason=reason;finish(msg)
  },
  deleteFee:id=>modal('删除费用',`<p>确认移除「${esc(getFee(id).name)}」并重新计算分摊？仅调整管报时请使用剔除功能。</p>`,actions('remove','确认删除',id,'danger')),
  remove:id=>{const f=getFee(id);b.fees=b.fees.filter(x=>x.id!==id);finish('删除 '+id+' '+f.name+' '+cash(f.amount)+' 元')},
  reset:()=>modal('重置示例',note('将清除本应用所有月份的导入、费用政策和操作记录，恢复 2026 年 11 月的合成数据。此操作无法撤销，请先下载需要保留的月报。','warn'),actions('resetDone','确认重置','','danger')),
  resetDone:()=>{db=initial();broken=false;save();sort='sales';dir=-1;basis='report';navigate('home');toast('已恢复合成示例')},
  flowInfo:()=>modal('利润流向',`<p>流带宽度按金额占比绘制。净销售额扣除销售成本得到销售毛利，再扣除对应口径的费用得到利润。负利润或无销售时改用收支明细。</p><p>切换口径仅改变本图，页首与门店明细始终为管报口径。超过四家门店时，其余门店合并展示。</p>${note('待核对、已忽略的行和未分摊费用不参与计算。')}`)
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-a]');if(!el) return
  try{await handlers[el.dataset.a](el.dataset.id||'')}catch(err){fail(err.message);console.error(err)}
})
document.addEventListener('keydown',e=>{
  if(e.target.matches('.node')&&['Enter',' '].includes(e.key)){
    e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))
  }
})
document.addEventListener('input',e=>{
  if(e.target.id==='query'){query=e.target.value.trim();p=0;$('#records').innerHTML=recordList()}
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.id==='shopFilter'){shopFilter=el.value;p=0;$('#records').innerHTML=recordList()}
  if(el.dataset.file!=null)files[+el.dataset.file].map[el.dataset.key]=+el.value
})
render()
})()
