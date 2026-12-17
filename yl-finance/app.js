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
// A labelled, tab-scoped walkthrough. No reads from or writes to the regular books.
const modeName=new URLSearchParams(location.search).get('exercise')
const skuDemo=modeName==='sku',reviewDemo=modeName==='review',practice=reviewDemo||skuDemo||modeName==='day'
const STORE=practice?'yl-finance:exercise:'+modeName+':v1':'yl-finance:v1',month0='2026-11'
const storage=()=>practice?sessionStorage:localStorage
function exercise(){
  const b=F.sample(month0)
  const shop='科创园店',day=month0+'-09'
  const original=b.rows.filter(r=>r.data.shop===shop&&r.data.day===day)
  b.rows=b.rows.filter(r=>!original.includes(r))
  // file:// pages cannot fetch sibling CSVs reliably. Tests compare this input
  // with the bundled 03-零销售正确.csv and recalculate all results independently.
  const csv=[F.keys.map(label).join(','),[day,'北岸店','BA-01',12,3,0,15,'6.50','0.00','3.80'].join(',')].join('\n')
  const incoming=F.convert(F.sourceFile('03-零销售正确.csv',F.parseTable(csv)))
  b.calendar={...F.calendarFor(month0,'合成排班 · 原四店全月营业，北岸店仅 9 日营业',[
    ...b.calendar.shops,{shop:'北岸店',open:'9',skus:'BA-01'}]),sample:true}
  const replacement=[F.keys.map(label),...original.map(r=>F.keys.map(k=>r.data[k]))].map(a=>a.join(',')).join('\n')
  return {shop,day,replacement,book:F.importPlan(b,incoming,'append',month0).book}
}
function productExercise(){
  const book=F.blank(),shop='南店',day=month0+'-30'
  const header=F.keys.map(label).join(',')
  book.calendar={...F.calendarFor(month0,'合成演练 · 南店商品清单 v1',[
    {shop,open:'全月',skus:'米,茶',periods:'糕,2026-11-01,2026-11-30'}
  ]),sample:true}
  const csv=[header]
  for(let n=1;n<=F.days(month0);n++){
    const date=F.dateAt(month0,n)
    csv.push([date,shop,'米',10,2,2,10,10,20,6].join(','),[date,shop,'茶',5,0,0,5,8,0,4].join(','))
  }
  const rows=F.convert(F.sourceFile('南店_11月合成日报.csv',F.parseTable(csv.join('\n'))))
  const replacement=header+'\n'+[day,shop,'糕',3,0,0,3,5,0,2].join(',')
  return {shop,day,replacement,book:F.merge(book,rows.map(r=>({...r,sample:true})),'append',month0).book}
}
const R=YLRevision
const exerciseSeed=reviewDemo?R.exercise():skuDemo?productExercise():practice?exercise():null
const initial=()=>({current:month0,books:{[month0]:practice?structuredClone(exerciseSeed.book):F.sample()}})
let db,volatile=false,broken=false,lastSaved=null
try{
  lastSaved=storage().getItem(STORE)
  db=JSON.parse(lastSaved)||initial()
  F.calculate(db.books[db.current],db.current)
}catch {db=initial();volatile=true;broken=true}
const L=YLLedger,ledger=L.toolkit({esc,icon,btn,cash,option,note,tag,empty,practice,skuDemo})
let dayFilter='',receipt='',traceKey='',adjustment=null
let m,b,c,t,page=reviewDemo?'revision':'home',basis='report',filter='pending',query='',shopFilter='',p=0,sort='sales',dir=-1,toastTimer
const dialog=$('#dialog')
function refresh(){m=db.current;b=db.books[m];c=F.calculate(b,m,{unsaved:volatile});t=c.total}
function save(){
  if(!broken) try{
    // Also check here on browsers without Web Locks. Do not overwrite an unseen revision.
    if(storage().getItem(STORE)!==lastSaved){volatile=true;return false}
    const serialized=JSON.stringify(db)
    storage().setItem(STORE,serialized)
    lastSaved=serialized;volatile=false;return true
  }catch{volatile=true}
  return false
}
function refreshArchive(){
  if(broken)return true
  let raw,latest
  try{
    raw=storage().getItem(STORE)
    if(raw===lastSaved)return true
    latest=JSON.parse(raw)||initial()
    F.calculate(latest.books[latest.current],latest.current)
  }catch{
    volatile=broken=true
    render()
    fail('存档异常，为防止覆盖，后续修改仅保留在本页')
    return false
  }
  if(volatile){
    broken=true
    render()
    fail('另一个窗口已保存，请先导出本页未保存的结果，再重新打开')
    return false
  }
  const sameBook=JSON.stringify(latest.books[m])===JSON.stringify(b)
  const sameTemplates=JSON.stringify(db.templates||[])===JSON.stringify(latest.templates||[])
  // An editor can depend on another month's roster, templates or the entire database (reset).
  const changedDependency=dialog.open&&(!sameTemplates||
    !!dialog.querySelector('[data-a=resetDone]')||
    JSON.stringify(F.previousRoster(latest.books,m))!==JSON.stringify(F.previousRoster(db.books,m)))
  if(dialog.open&&(!sameBook||changedDependency)){
    const box=$('#error')
    box.innerHTML='其他窗口已更新存档。为防止覆盖，当前操作未保存。请先复制需要保留的输入，再关闭本框载入最新数据。 '+btn('close','关闭并载入最新数据','link')
    box.scrollIntoView({block:'nearest'})
    return false
  }
  lastSaved=raw
  if(sameBook){
    // Keep references held by this window's row editor, but rebase unrelated months.
    latest.books[m]=b;latest.current=m;db=latest
    return true
  }
  if(latest.books[m])latest.current=m
  db=latest
  if(page==='revision')reviewView.reset()
  if(db.current!==m)navigate('home')
  else render()
  const handoff=document.querySelector('yl-handoff')?.shadowRoot
  if(handoff?.querySelector('dialog[open]'))handoff.querySelector('#refresh')?.click()
  toast('已同步其他窗口的最新存档，请核对当前结果')
  return false
}
window.addEventListener('storage',e=>{if(e.key===STORE||e.key===null)refreshArchive()})
window.addEventListener('pageshow',()=>refreshArchive())
dialog.addEventListener('close',()=>{
  if(!dialog.open){
    if(traceKey&&!receipt)ledger.focusDay(traceKey)
    traceKey=''
  }
  refreshArchive()
})
function toast(msg) {
  const el=$('#toast')
  el.textContent=msg;el.classList.add('visible');clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el.classList.remove('visible'),3400)
}
function finish(msg,confirm=false) {
  const change=F.movement(c,F.calculate(b,m))
  F.record(b,msg,undefined,confirm,change)
  const saved=save()
  if(!saved&&confirm){
    b.confirmed=''
    b.history.pop()
  }
  const before=c
  dialog.close()
  refresh()
  const day=traceKey&&c.coverage.days.find(x=>L.dayKey(x)===traceKey)
  const applied=day&&!!$('[data-ledger]')&&!confirm&&msg!=='返回试算状态'&&page!=='rows'
  receipt=applied?dayReceipt(day,before,saved,msg):''
  adjustment=(page==='fees'||page==='bridge')&&!confirm&&msg!=='返回试算状态'?{change,before,msg,saved}:null
  if(page==='revision')reviewView.toggle('mode','now')
  render(true)
  if(applied)markChanges(before,day)
  if(adjustment)showChange()
  if(adjustment&&saved){
    clearTimeout(toastTimer);$('#toast').classList.remove('visible')
    return
  }
  const notice=applied?day.shop+' '+day.day.slice(-2)+' 日'+(msg.includes('补交完成')?'已补交':' · '+L.stateOf(day).detail)+' · 管报利润'+(before.total.profit===t.profit?'不变':' '+signed(t.profit-before.total.profit)+' 元'):msg
  toast(saved?notice:confirm?'确认未写入，已保留试算，请重试保存后再确认':'修改仅在本页，原存档未变，请先导出试算')
}
const retryButton=()=>broken?'':btn('retrySave','重试本地保存','link')
function modal(title,html,actions='',width='') {
  dialog.getAnimations().forEach(animation=>animation.cancel())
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
  if(to==='revision'&&page!=='revision')reviewView.reset()
  ledger.reset(to==='coverage'?shop:'');dayFilter=traceKey=receipt='';adjustment=null
  dialog.close();page=to;filter=selection||'all';query='';shopFilter=shop;p=0
  render();window.scrollTo(0,0)
}
const pages={home:'经营总览',coverage:'应交日历',rows:'日表核对',fees:'费用分摊',bridge:'管报桥接',revision:'版本复核'}
const titles={...pages,home:'多店经营月报',fees:'共用费用分摊',bridge:'账面与管报桥接',revision:'同月利润复核'}
const logo=`<svg aria-hidden="true" width="34" height="34" viewBox="0 0 36 36"><rect x="1" y="1" width="34" height="34" rx="10" fill="#087c71"/><path d="M8 9h6l6 10-3 5z" fill="#fff"/><path d="M22 9h6L17 28h-6z" fill="#8cf1cd"/><path d="m13.6 23.5 3.5-6 2.9 5-3.1 5.4z" fill="#ddfff4"/></svg>`
const sampleSource=()=>F.hasSample(b)
function paint(el,html,patch){
  if(!patch){el.innerHTML=html;return}
  const next=el.cloneNode(false)
  next.innerHTML=html
  L.updateNode(el,next)
}
function render(edited=false){
  if(!edited){refresh();receipt='';adjustment=null}
  const patch=edited&&!!$('[data-ledger]')&&(page==='home'||page==='coverage')
  paint($('#top'),`<div class="wrap nav"><div class="brand">${logo}永联管报</div>
    <nav>${Object.entries(pages).map(([k,v])=>btn('nav',v+(k==='rows'&&c.pending.length?`<sup>${c.pending.length}</sup>`:''),'navitem '+(page===k?'active':''),'',k)).join('')}</nav>
    <div class="tools">${practice?tag(icon('flask',14)+(reviewDemo?'两店演练':skuDemo?'缺品演练':'缺报演练'),'demo'):sampleSource()?tag(icon('flask',14)+(b.rows.some(x=>!x.sample)?'含合成数据':'合成示例'),'demo'):tag('本机数据','good')}
    ${btn('reset',practice?'重置演练':'重置示例','bare','reset')}${ib('help','help','使用说明')}</div></div>`,patch)
  paint($('#main'),`<div class="wrap">
    <div class="toolbar"><div class="heading"><h1>${titles[page]}</h1>
      ${btn('period',m.slice(0,4)+'年'+m.slice(5)+'月 '+icon('down',14),'month','calendar')}</div>
      <div class="tools">${btn('import','导入日表','','upload')}${btn('download','下载月报','primary','download')}</div>
    </div>
    <div id="bookAlerts">${b.confirmed&&!c.confirmed&&!volatile?note('旧存档的确认不符合当前核对条件，已按试算展示。请重新核对后确认。','warn'):''}
    ${volatile?note('本地未保存 · 浏览器存储不可用、已满或存档异常。本页仅可试算，重新打开可能仍显示旧结果。请保留本页并先导出。 '+retryButton(),'warn'):''}
    ${c.blocked.length?note('有 '+c.blocked.length+' 笔费用无有效权重，尚未计入管报试算，仍保留在原始费用池。请设置权重或调整分摊依据。','warn'):''}
    </div>
    ${({home,coverage,rows,fees,bridge,revision}[page])()}
    </div>`,patch)
  paint($('#foot'),`<div class="wrap"><span>仅按本月已导入数据试算 · 未接总账　<span class="desktop">永联 AI 入企黑客松 · 财务与商业</span></span>
    <div class="tools">${volatile?'仅内存':icon('check',15)+(practice?' 仅本标签页保存':' 本地保存')}${btn('history','操作记录','bare','log')}</div></div>`,patch)
}
function metric(name,value,sub,large=false){
  return `<div class="metric ${large?'major':''}"><div>${name}${large?tag(c.confirmed?'已确认':'试算','glass'):''}</div>
    <strong>${value}</strong><small>${sub}</small></div>`
}
function summary(){
  const caption='经营数据'
  return `<section class="summary">
    <h2>${caption}</h2>
    ${metric('管报利润率',F.ratio(t.profit,t.sales),c.confirmed?'已确认':'按有效行试算')}
    ${metric('净销售额（元）',cash(t.sales),c.stores.length+' 家门店 · '+num(t.units)+' 件')}
    ${metric('销售毛利（元）',cash(t.gross),'毛利率　'+F.ratio(t.gross,t.sales))}
    ${metric('管报费用（元）',cash(t.fee),'剔除加回　'+cash(t.add))}
    ${metric('期末库存（件）',num(t.stock),c.early?c.early+' 项未到月末':'各商品末次结存')}
  </section>`
}
function flow(){
  const is=basis==='report',cost=is?t.fee:c.pool,profit=is?t.profit:c.originalBookProfit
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
  const v=c.coverage
  const done=Number(v.passed)+Number(!c.pending.length&&!!c.ok.length)+Number(!c.blocked.length&&!!c.ok.length)+Number(!!c.confirmed)
  return `<section class="panel checks"><div class="panelhead"><h2>月结检查</h2><span class="count">${done} / 4 项完成</span></div>
    <div class="progress">${[0,1,2,3].map(i=>`<i class="${i<done?'complete':''}"></i>`).join('')}</div>
    ${check('应交日历',v.error?'门店和营业日待核':v.complete+' / '+v.expected+' 店日已齐 · 未交 '+v.missing,v.error?'待核':v.passed?'已齐':'待处理',v.passed?'good':'amber','nav','coverage','calendar')}
    ${check('销售与库存勾稽',c.pending.length?c.pending.length+' 行暂未计入试算':c.ok.length+' 行计入 · '+c.ignored+' 行忽略',c.pending.length?'待处理':c.ok.length?'已通过':'待导入',c.pending.length?'amber':c.ok.length?'good':'','issues','','clipboard')}
    ${check('共用费用分摊',c.fees.length+' 笔费用，'+c.fees.filter(f=>f.reason).length+' 笔剔除',c.blocked.length?'待分摊':c.ok.length?'已平衡':'待导入',c.blocked.length?'amber':c.ok.length?'good':'','nav','fees','split')}
    ${check('账管桥接确认',c.confirmed?'本月结果已确认':c.canConfirm?'请复核费用口径与利润':'查看未满足的确认条件',c.confirmed?'已确认':c.canConfirm?'待确认':'试算',c.confirmed?'good':'','nav','bridge','scale')}
    </section>`
}
function stores(){
  const list=c.stores.slice().sort((a,b)=>dir*(a[sort]-b[sort]))
  const sorted=(k,title)=>btn('sort',title+icon('sort',13),'sort '+(sort===k?'chosen':''),'',k)
  const cells=s=>`<td>${s.days?btn('coverageShop',dayCount(s.shop),'link','',s.shop):'—'}</td><td>${cash(s.sales)}</td><td>${cash(s.gross)}</td><td>${cash(s.fee)}</td>
    <td class="profit">${cash(s.profit)}</td><td>${F.ratio(s.profit,s.sales)}</td><td>${num(s.stock)}</td>`
  return `<section class="panel detail" id="detail"><div class="panelhead"><h2>门店经营明细 ${tag(c.stores.length+' 家')}</h2>
    ${btn('storeExport','导出明细','bare','download')}</div>
    ${!list.length?empty('暂无门店数据'):table(['门店','已齐 / 应交',sorted('sales','净销售额'),sorted('gross','销售毛利'),sorted('fee','管报费用'),sorted('profit','管报利润'),'利润率',sorted('stock','期末库存'),'追溯'],
    list.map((s,i)=>`<tr><td>${btn('shop',`<i class="shopIcon s${c.stores.indexOf(s)%4}">${icon('shop',16)}</i>${esc(s.shop)}`,'shopName','',s.shop)}</td>${cells(s)}<td>${btn('shop','查看','link','',s.shop)}</td></tr>`).join('')+`<tr class="total"><td>合计</td>${cells(t)}<td></td></tr>`)}
    </section>`
}
function home(){
  return coverage()+profitStrip()+summary()+`<div class="overview"><section class="panel chart">
    <div class="panelhead"><h2>利润流向 ${ib('flowInfo','info','流向图说明')}</h2>
    <div class="seg">${btn('basis','管报口径',basis==='report'?'on':'','','report')}${btn('basis','账面口径',basis==='book'?'on':'','','book')}</div></div>
    ${flow()}<div class="caption">单位为元 · 点击节点追溯明细</div>
    </section>${checks()}</div>`+stores()
}

function dayCount(name){
  const s=c.coverage.shops.find(s=>s.shop===name)
  return s?.expected==null?'日历待核':s.complete+' / '+s.expected
}
function coverage(){
  return ledger.sheet(c,m,page==='coverage',receipt)
}
function drawSheet(){
  const root=$('[data-ledger]')
  if(!root)return
  const template=document.createElement('template')
  template.innerHTML=coverage()
  L.updateNode(root,template.content.firstElementChild)
}
const signed=value=>(value>0?'+':'')+cash(value)
function dayReceipt(d,previous,saved,msg){
  const id=c.coverage.days.indexOf(d)
  const change=t.profit-previous.total.profit
  const count=c.coverage.complete
  const what=msg.includes('补交完成')?'补交':'核对'
  return `<div class="dayReceipt" tabindex="-1">
    ${icon(saved?'check':'alert',19)}
    <div><strong>${esc(d.shop)} · ${L.stamp(d)}　${saved?what+'后':'未保存'} · ${L.stateOf(d).detail}</strong>
    <small>${count===null?'应交待核':'已齐 '+previous.coverage.complete+' → '+count+' 店日'} · 管报利润${change?' '+signed(change)+' 元':'不变'} · 仍为试算</small></div>
    ${btn('locate','核对来源','link','right',id)}
  </div>`
}
function markChanges(previous,day){
  const old=new Map(previous.coverage.days.map(d=>[L.dayKey(d),d]))
  const signature=d=>[d?.state,d?.valid,d?.pending,d?.ignored,d?.sales,d&&L.stateOf(d).kind].join('/')
  for(const d of c.coverage.days){
    const key=L.dayKey(d)
    if(key!==traceKey&&signature(d)===signature(old.get(key)))continue
    const target=ledger.findDay(key)
    L.animate(target,[{boxShadow:'0 0 0 3px #07847e',transform:'scale(.92)'},{boxShadow:'0 0 0 5px #07847e33',transform:'scale(1.04)',offset:.44},{boxShadow:'0 0 0 0 transparent',transform:'none'}],{duration:820})
  }
  if(previous.coverage.complete!==c.coverage.complete)L.animate($('.bookCount'),[{color:'#ffce80'},{color:'#fff'}],{duration:850})
  const line=$('.dayReceipt')
  L.animate(line,[{opacity:.45,transform:'translateY(-6px)'},{opacity:1,transform:'none'}])
  $('#ledgerStatus').textContent=line.textContent
  if(!ledger.focusDay(traceKey))line.focus()
}
function showDay(id,trigger){
  const x=c.coverage.days[id]
  if(!x)return
  const required=x.requiredSkus.join('、')
  const mark=L.stateOf(x)
  traceKey=L.dayKey(x)
  let origin=ledger.findDay(traceKey)
  if(!origin||!origin.getClientRects().length){
    if(ledger.state.shop&&ledger.state.shop!==x.shop)ledger.reset()
    if(ledger.state.mode!=='all'&&!origin)ledger.choose()
    ledger.locate(x);drawSheet()
    origin=ledger.findDay(traceKey)
  }
  if(origin?.matches('.dayTile'))ledger.paintKey(origin)
  const focusElement=trigger||document.activeElement
  if(!dialog.open&&focusElement&&!focusElement.matches('.dayTile')&&origin)ledger.focusDay(traceKey)
  const hasStore=c.stores.some(s=>s.shop===x.shop)
  const rows=x.rows.slice().sort((a,b)=>Number(!!b.issues.length)-Number(!!a.issues.length)||Number(!!a.row.ignored)-Number(!!b.row.ignored))
  const action=mark.kind==='duplicate'?'同店、同日、同商品重复。请对照下方原行，按凭证保留一条。':x.action
  const target=x.expected&&!x.complete&&!x.pending
  const sources=rows.map(r=>btn('row',`<span><b>#${r.row.id}　${esc(r.sku)}</b>${r.duplicateCount?`<em>同组 ${r.duplicateCount} 行</em>`:''}<small>${esc(r.row.file)} · 第 ${r.row.line} 行</small>
      ${r.row.batch?`<small>批次 ${esc(r.row.batch)}</small>`:''}</span><span>${rowStatus(r)} ${icon('right',15)}</span>`,'daySource'+(r.issues.length?' flagged':''),'',r.row.id)).join('')
  modal(`<span class="stamp">${ledger.symbol(mark.kind)}</span><span>${esc(x.shop)} · ${x.day}</span>`,`<div class="stack">
    <div class="line wraprow"><b>${mark.detail}</b><span>已计入 ${x.valid} 行 · 待核 ${x.pending} 行 · 忽略 ${x.ignored} 行</span></div>
    ${note(esc(action)+(x.valid?'。已计入净销售额 '+cash(x.sales)+' 元。':''),x.problem?'warn':'')}
    ${sources?`<div class="daySources"><i class="traceLine" aria-hidden="true"></i>${sources}</div>`:`<p class="noRows">${x.state==='closed'?'闭店免交，当天没有上报记录。':'未收到当天的原行。缺报不能按零销售处理。'}</p>`}
    ${x.expected?`<p class="dayRequired">当日必交商品　${esc(required||(x.unconfigured?'未配置，仅核到店日':'当日无必交商品'))}${x.missingSkus.length?'<br>尚无有效行　'+esc(x.missingSkus.join('、')):''}</p>`:''}
    ${x.products.length?`<div class="skuSources">${x.products.map(p=>`<div><b>${esc(p.sku)}</b> ${tag(p.status,p.status==='缺品'?'amber':'')} <small>${esc(p.basis)} · ${p.rows.length?p.rows.map(r=>'#'+r.row.id).join('、'):'无商品原行'}</small></div>`).join('')}</div>`:''}
    <small>${esc(c.coverage.calendar?.source||c.coverage.error)}</small></div>`,
    btn('calendar','核对日历','bare','calendar',x.shop)+(x.rows.length?btn('dayRows','筛选当天原行','','',id):'')+
      (hasStore?btn('shop','门店利润',target?'':'primary','',x.shop):btn('unreported','利润口径','','',id))+
      (target?btn('targetImport','定向补交','primary','upload',id):''),'dayDialog')
  ledger.lead(origin||trigger,dialog)
}
function skuAudit(shop){
  const shops=c.coverage.shops.filter(s=>s.expected!==null&&c.coverage.calendar?.shops.some(x=>x.shop===s.shop))
  const s=shops.find(x=>x.shop===shop)||shops.find(x=>F.productStats(x.days).missing)||shops[0]
  if(!s)return editCalendar()
  const stats=F.productStats(s.days)
  const groups=new Map()
  for(const d of s.days)for(const p of d.products){
    const key=JSON.stringify([p.sku,p.status,p.basis])
    if(!groups.has(key))groups.set(key,{...p,days:[]})
    groups.get(key).days.push(d)
  }
  const list=[...groups.values()].sort((a,b)=>(b.status==='缺品')-(a.status==='缺品'))
  const spans=days=>days.length===F.days(m)?'全月':F.dayRanges(days.map(d=>+d.day.slice(-2)),m)+' 日'
  const byDay=s.days.filter(x=>x.expected&&x.rows.length).length
  modal('商品核验 · '+m,`<div class="stack">
    <select id="skuShop" aria-label="商品核验门店">${shops.map(x=>option(x.shop,x.shop,s.shop)).join('')}</select>
    <div class="skuMetrics"><div>已收到店日<b>${byDay} / ${s.expected}</b></div><div>已收日应报商品行<b>${stats.noList?'待核':stats.required}</b></div>
      <div>无原行缺品<b class="skuWarn">${stats.noList?'待核':stats.missing}</b></div><div>有效零售出<b>${stats.noList?'待核':stats.zero}</b></div></div>
    <small>${esc(c.coverage.calendar.source)} · 仅核清单范围，未列商品且无原行时无法发现。点日期查首日原行。</small>
    ${stats.noList?note('本店未配置清单，仅按店日核对。','warn'):''}
    ${stats.absent?note('整日未交 '+stats.absent+' 天，优先补日报，不重复追品。 '+btn('locate','查看首日','link','',c.coverage.days.indexOf(s.days.find(d=>d.state==='missing'))),'warn'):''}
    ${list.map(g=>`<div class="skuGroup"><div><b>${esc(g.sku)}</b> ${tag(g.status+' · '+g.days.length+' 天',g.status==='缺品'||g.status==='期外有报'?'amber':'')}
      <small>${esc(g.basis)}</small></div>${btn('locate',spans(g.days)+' ›','link','',c.coverage.days.indexOf(g.days[0]))}</div>`).join('')}
    ${note('缺品请店长核原单，不推算金额。上架、停售和期间停报按清单有效期判断。期外有报请核实，仍按有效原行试算。')}
    </div>`,btn('calendar','编辑营业日历','','calendar',s.shop)+btn('storeTasks','下载本店核对单','primary','download',s.shop),'wide')
}
function calendarLine(s={}){
  return `<div class="calendarLine">${field('shop','门店名称',s.shop,'maxlength="120" placeholder="门店全名"')}
    ${field('open','应交日期',s.open,'placeholder="全月 / 1-5,8-30"')}
    ${field('skus','每日固定必交（可选）',s.skus,'placeholder="用逗号分隔"')}
    ${btn('dropShop','移除','dangerText small')}
    <details class="skuPeriods"${s.periods?' open':''}><summary>分期必交商品（可选）</summary>
      <label>每行填商品编码、起日、止日，含首尾。支持逗号或制表符，分期商品请从固定项移除。
      <textarea rows="2" name="periods" placeholder="如 YL-301,${m}-08,${m}-15">\n${esc(s.periods||'')}</textarea></label>
    </details></div>`
}
function editCalendar(name='',draft=c.coverage.calendar){
  const shops=draft?.shops||[{}],prior=F.previousRoster(db.books,m)
  modal('营业日历 · '+m,`<div class="stack">
    ${note('按名册逐店填写。应交日填「全月」「停业」或 1-8,10-'+F.days(m)+'，其余日期视为停业。零销售日仍需交表。')}
    ${field('source','排班或停业依据（必填）',draft?.source,'maxlength="180" placeholder="填写排班版本、审批编号或演示依据"')}
    ${prior?`<div class="priorNames">${btn('priorShops','补入 '+prior.month+' 名册中的店名','soft','shop')}<small>${prior.sample?'上月为合成排班。':''}仅添加未列出的名称，日期、必交商品和依据都需按本月核实。</small></div>`:''}
    <div id="calendarLines">${shops.map(calendarLine).join('')}</div>
    <div class="tools wraprow">${btn('addShop','添加门店','','plus')}${btn('observedShops','补入已见店名','link')}</div>
    <small>补入已见店名只填名称。另请对照独立名册补上全月没交的店，核实开业和停业日期。未声明必交商品时无法判断少报商品。</small>
    </div>`,cancel()+btn('previewCalendar','预览核对结果','primary'),'wide')
  const match=[...dialog.querySelectorAll('[name=shop]')].find(el=>name&&el.value===name)
  if(match) match.closest('.calendarLine').querySelector('[name=open]').focus()
}
function readCalendar(){
  const shops=[...dialog.querySelectorAll('.calendarLine')].map(row=>Object.fromEntries([...row.querySelectorAll('input,textarea')].map(el=>[el.name,el.value])))
  return F.calendarFor(m,input('source'),shops)
}
function appendCalendarRows(observed){
  const list=$('#calendarLines')
  if(observed) {
    const known=new Set([...list.querySelectorAll('[name=shop]')].map(x=>x.value.trim()))
    const source=observed==='prior'?F.previousRoster(db.books,m).names.map(shop=>({shop})):c.coverage.shops
    const extra=source.filter(s=>!known.has(s.shop))
    if(!extra.length) return fail('没有可补入的新店名，请对照名册手动添加')
    if(list.children.length===1&&[...list.querySelectorAll('input,textarea')].every(i=>!i.value.trim()))list.replaceChildren()
    list.insertAdjacentHTML('beforeend',extra.map(({shop})=>calendarLine({shop})).join(''))
  }else list.insertAdjacentHTML('beforeend',calendarLine())
  $('#error').textContent=''
  list.lastElementChild.querySelector(observed?'[name=open]':'[name=shop]').focus()
}
let calendarDraft
function previewCalendar(){
  try{calendarDraft=readCalendar()}catch(e){return fail(e.message)}
  const next=F.calculate({...b,calendar:calendarDraft},m),v=next.coverage
  const before=F.productStats(c.coverage.days),after=F.productStats(v.days)
  const removed=c.coverage.calendar?.shops.filter(x=>!calendarDraft.shops.some(y=>x.shop===y.shop))||[]
  const prior=F.previousRoster(db.books,m)
  const skipped=prior?.names.filter(shop=>!calendarDraft.shops.some(y=>y.shop===shop))||[]
  modal('确认营业范围 · '+m,`<div class="stack">
    <p>依据　${esc(calendarDraft.source)}</p>
    ${skipped.length?note(prior.month+(prior.sample?' 合成名册':' 名册')+'中有 '+skipped.length+' 家本月未列入 · '+esc(skipped.join('、'))+'。请核实停业、撤店或范围变化，漏店请返回修改。','warn'):''}
    ${removed.length?note('本次移出名册 · '+esc(removed.map(x=>x.shop).join('、'))+'。请核实没有漏店。','warn'):''}
    ${skipped.length||removed.length?field('rosterNote','名册变化说明（可填停业、撤店或统计范围依据）','','maxlength="160"'):''}
    ${note(esc(v.summary)+'。待核行 '+c.pending.length+' → '+next.pending.length+'，管报试算 '+cash(t.profit)+' → '+cash(next.total.profit)+' 元。',v.passed?'':'warn')}
    ${note('已收日应报商品行 '+before.required+' → '+after.required+'，缺品 '+before.missing+' → '+after.missing+' 项 · 零售出 '+after.zero+' 项 · 期外有报 '+after.outside+' 项 · 未配置 '+after.noList+' 店日。仅按清单范围核验，不推算缺失金额。',after.missing||after.outside||after.noList?'warn':'')}
    ${after.required<before.required||after.missing<before.missing?note('核验范围已改变，本次未补入日报。请核对上下架依据，避免因缩短有效期或删去编码掩盖漏报。','warn'):''}
    ${table(['门店','应交日期','已齐 / 应交','固定必交','分期必交'],calendarDraft.shops.map(s=>{
      const city=v.shops.find(x=>x.shop===s.shop)
      return `<tr><td>${esc(s.shop)}</td><td>${esc(s.open)}</td><td>${city.complete} / ${city.expected}</td><td class="long">${esc(s.skus||'未指定')}</td><td class="long">${esc(s.periods||'无').replaceAll('\n','<br>')}</td></tr>`
    }).join(''))}
    ${note('名册外和停业日上报将转待核，暂不计入。保存会重新分摊并撤销原月结确认，保留日表原行。')}
    <label class="choice"><input type="checkbox" id="calendarAgree">我已对照本月完整名册和排班，核实停业日与必交商品。</label>
    </div>`,btn('calendarBack','返回修改')+btn('saveCalendar','保存日历并重算','primary'),'wide')
}
function saveCalendar(){
  if(!$('#calendarAgree').checked)return fail('请先勾选本月营业范围核对项')
  const old=c.coverage.calendar
  const describe=s=>s.shop+' '+s.open+' · 固定 '+(s.skus||'无')+' · 分期 '+(s.periods||'无')
  const log=calendarDraft.shops.flatMap(s=>{
    const prev=old?.shops.find(y=>y.shop===s.shop)
    if(prev?.open===s.open&&prev.skus===s.skus&&prev.periods===s.periods)return []
    return [(prev?describe(prev)+' → ':'新增 ')+describe(s)]
  })
  for(const s of old?.shops||[]) if(!calendarDraft.shops.some(y=>y.shop===s.shop))log.push('移出 '+describe(s))
  const prior=F.previousRoster(db.books,m)
  const omitted=prior?.names.filter(name=>!calendarDraft.shops.some(x=>x.shop===name))||[]
  if(omitted.length)log.push('较 '+prior.month+' 未列入 '+omitted.join('、'))
  if(dialog.querySelector('[name=rosterNote]')&&input('rosterNote'))log.push('名册变动说明 '+input('rosterNote'))
  b.calendar=calendarDraft
  ledger.reset();receipt=traceKey=''
  finish('核对营业日历 · '+(old?old.source+' → ':'')+calendarDraft.source+(log.length?' · '+log.join('，'):''))
}

function rows(){
  const tabs={pending:'待核对 '+c.pending.length,ok:'已计入 '+c.ok.length,ignored:'已忽略 '+c.ignored,all:'全部 '+c.records.length}
  const shops=[...new Set(c.records.map(r=>r.shop).filter(Boolean))]
  return `<section class="panel">
    <div class="panelhead wraprow"><div class="tabs">${Object.keys(tabs).map(k=>btn('filter',tabs[k],filter===k?'on':'','',k)).join('')}</div>
    <div class="tools filters"><select id="shopFilter" aria-label="筛选门店">${option('','全部门店',shopFilter)}${shops.map(s=>option(s,s,shopFilter)).join('')}</select>
    <label class="search">${icon('search')}<input id="query" placeholder="商品、批次、#编号或异常" aria-label="搜索日表" value="${esc(query)}"></label></div></div>
    <div class="inset">${c.pending.length?`<div class="attention">${note('待核对行不参与计算。同日同店同商品只计一次，请核实重复行后保留正确记录。','warn')}${btn('impact','试算核对影响','','bars')}</div>`:note('日表按门店、日期、商品编码查重。销售额和库存均按行勾稽，点击原行可复核。')}</div>
    <div class="inset line wraprow">${btn('coverageShop',esc(dayFilter||'应交日历')+' · '+(c.coverage.error?'日历待核':c.coverage.problems+' 个店日待处理'),'link','calendar',shopFilter)}
    ${dayFilter?btn('storeRows','清除日期','link','',shopFilter):''}</div>
    <div id="records">${recordList()}</div></section>`
}
function rowStatus(r) {
  return r.row.ignored?tag('已忽略'):r.issues.length?[...new Set(r.issues.map(i=>i.kind))].map(s=>tag(s+(s==='重复'?'行':'差异'),'amber')).join(' '):tag('已计入','good')
}
function recordList(){
  const list=c.records.filter(r=>(!dayFilter||r.day===dayFilter)&&(!shopFilter||r.shop===shopFilter)
    && (filter==='all'||(filter==='pending'&&r.issues.length)||(filter==='ok'&&!r.issues.length&&!r.row.ignored)||(filter==='ignored'&&r.row.ignored))
    && (!query||['#'+r.row.id,r.shop,r.sku,r.day,r.row.file,r.row.batch,r.row.template,...r.issues.map(x=>x.kind+x.msg)].join(' ').toLowerCase().includes(query.toLowerCase())))
  const size=14, pages=Math.ceil(list.length/size)
  p=Math.max(0,Math.min(p,pages-1))
  if(!list.length) return empty(filter==='pending'&&!c.pending.length?'没有待核对行。'+btn('allRows','查看全部日表','link'):'没有匹配的记录。'+btn('allRows','清空筛选','link'))
  return table(['门店 / 日期','状态','商品编码','销量','净销售额','期初','入库','期末','来源文件 / 原行','操作'],
    list.slice(p*size,(p+1)*size).map(r=>{
      const d=r.row.data
      return `<tr><td>${btn('row',esc(r.shop||'门店缺失'),'link bold','',r.row.id)}<small>${esc(r.day||'日期缺失')} · #${r.row.id}</small></td><td>${rowStatus(r)}</td><td>${esc(r.sku)}</td><td>${esc(d.units)}</td>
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
    ${!after.coverage.passed?note('建议预演后 · '+esc(after.coverage.summary)+'。缺交数据须另行核查。','warn'):''}
    <p>仅按销量、单价和库存等式推算。重复行须十项字段相同且无其他异常才保留首行。冲突记录仍隔离，最终结果以逐行人工核实为准。</p></div>`,btn('close','返回核对','primary'),'wide')
}
const getRow=id=>c.records.find(r=>r.row.id===+id)
function editingRow(){
  const id=dialog.open&&dialog.querySelector('.editrow')?.dataset.row
  const r=id&&getRow(id)
  if(!r)return false
  return F.keys.some(k=>dialog.querySelector('[name="'+k+'"]').value!==String(r.row.data[k]))||
    !!dialog.querySelector('[name=reason]')?.value.trim()
}
function rowModal(id){
  if(editingRow())return fail('有尚未保存的输入，请先核实或保存，再切换关联行。')
  const r=getRow(id), row=r.row
  const store=c.stores.find(x=>x.shop===r.shop)
  const amounts=row.ignored||r.issues.length?'本行未计入本月试算。':
    '本行净销售额 '+cash(r.sales)+' 元，成本 '+cash(r.cogs)+' 元，毛利 '+cash(r.sales-r.cogs)+' 元。'
  const data=k=>field(k,label(k)+(r.fix[k]!=null?' · 建议 '+r.fix[k]:''),row.data[k],row.ignored?'disabled':'maxlength="120"')
  const peers=r.peers.map(getRow)
  const dayId=c.coverage.days.findIndex(d=>d.shop===r.shop&&d.day===r.day)
  modal('核对日表原行 · #'+row.id,`
    ${dayId>=0?`<div class="dialogTrail">${btn('rowDay',esc(r.shop)+' · '+r.day,'link','calendar',dayId)}${icon('right',14)}<b>${esc(r.sku)}</b></div>`:''}
    <div class="line wraprow"><b>${esc(row.file)} · 第 ${row.line} 行${row.batch?' · 批次 '+esc(row.batch):''}${row.template?' · '+esc(row.template):''}</b><span>${rowStatus(r)}</span></div>
    ${note(amounts+(store?' '+btn('rowShop','查看门店月报','link','shop',id):' 本店暂无有效月报行。'+btn('rowBasis','查看利润口径','link','scale',id)))}
    ${r.issues.length&&F.validPeriod(r.day.slice(0,7))&&F.validDate(r.day,r.day.slice(0,7))&&!F.validDate(r.day,m)?
      note('跨月补单 · 原日期属于 '+esc(r.day.slice(0,7))+'，本月暂未计入。请向业务核实归属期，在对应月份导入并核对后，凭依据忽略此处误传行。','warn'):''}
    ${r.issues.length?note(r.issues.map(x=>esc(x.msg)).join('<br>'),'warn'):row.ignored?note('忽略原因　'+esc(row.ignored)):''}
    ${peers.length?`<div class="peers"><b>其他重复行</b>${peers.map(({row:x})=>btn('row',`#${x.id} ${esc(x.file)} 第 ${x.line} 行 · 销量 ${esc(x.data.units)} · 净销售额 ${esc(x.data.sales)}`,'link','',x.id)).join('')}</div>`:''}
    <div class="formgrid editrow" data-row="${row.id}">${F.keys.map(data).join('')}</div>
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
function profitStrip(){
  const fields=[['原始账面利润',c.originalBookProfit,'book'],...(c.unallocated?[['未分摊暂差',c.unallocated,'unallocated']]:[]),['生效剔除加回',t.add,'add'],['管报利润',t.profit,'report']]
  return `<section class="profitStrip" aria-label="试算利润口径，单位元">
    <div class="profitEquation equation">${fields.map(([title,value,key],i)=>`
      ${i?'<i>'+(key==='report'?'=':'+')+'</i>':''}
      <div class="op-${key}${key==='report'?' major':''}"><span>${title}${key==='report'?tag(c.confirmed?'已确认':'试算',c.confirmed?'good':'amber'):''}</span>
      <strong data-money="${key}">${cash(value)}</strong></div>`).join('')}</div>
    <div class="profitAction"><span>管报减账面　<b>${signed(c.profitDelta)} 元</b></span>
    ${page==='bridge'?btn('nav','核对费用口径'+icon('right',15),'link','','fees'):btn('nav','查看利润桥接'+icon('right',15),'link','','bridge')}</div>
    ${adjustment?profitChange(adjustment.before,c,adjustment):''}
  </section>`
}
function profitChange(before,after,edit=null){
  const delta=F.movement(before,after)
  const stores=delta?.stores||[]
  const book=after.originalBookProfit-before.originalBookProfit
  const report=after.total.profit-before.total.profit
  const difference=(a,b)=>a===b?cash(a)+' 元，保持不变':cash(a)+' → '+cash(b)+' 元'
  const heading=edit?(edit.saved?'已重算 · ':'未保存 · ')+esc(edit.msg.split(' · ')[0]):'调整预览 · 尚未保存'
  const subtle=after.unallocated?'有 '+cash(after.unallocated)+' 元未分摊，暂不计入管报。':''
  const adds=after.total.add-before.total.add
  const gap=after.unallocated-before.unallocated
  const why=[book?'原始账面 '+signed(book):'',gap?'未摊暂差 '+signed(gap):'',adds?'生效剔除 '+signed(adds):''].filter(Boolean)
  return `<div class="profitChange" tabindex="-1"><div class="changeTitle"><b>${heading}</b>
    <span>${report?'管报利润 '+signed(report)+' 元':stores.length?'合计不变 · 店间重分配':'合计不变'}</span></div>
    <div class="changeLine"><span>原始账面</span><b>${difference(before.originalBookProfit,after.originalBookProfit)}</b></div>
    <div class="changeLine"><span>管报利润</span><b>${difference(before.total.profit,after.total.profit)}</b></div>
    ${why.length?'<div class="explain">'+why.join('　')+' 元</div>':''}
    ${subtle?'<small class="uncounted">'+subtle+'</small>':''}
    ${stores.length?`<details class="storeChanges"><summary>${stores.length} 家门店利润变动</summary>
      ${stores.map(([shop,a,b])=>`<div class="changeLine"><span>${esc(shop)}</span><b>${cash(a)} → ${cash(b)}　${signed(b-a)}</b></div>`).join('')}</details>`:''}
  </div>`
}
function showChange(){
  const panel=$('.profitStrip .profitChange')
  if(!panel)return
  const old=adjustment.before
  const values={book:old.originalBookProfit!==c.originalBookProfit,report:old.total.profit!==t.profit,
    unallocated:old.unallocated!==c.unallocated,add:old.total.add!==t.add}
  for(const key in values)if(values[key])L.animate(document.querySelector('[data-money="'+key+'"]'),
    [{backgroundColor:'#ffdf96'},{backgroundColor:'transparent'}],{duration:930})
  L.animate(panel,[{opacity:.65,transform:'translateY(-5px)'},{opacity:1,transform:'none'}])
  $('#ledgerStatus').textContent=panel.querySelector('.changeTitle').textContent
  panel.focus({preventScroll:true})
  if(panel.getBoundingClientRect().bottom>innerHeight||panel.getBoundingClientRect().top<0)
    $('.profitStrip').scrollIntoView({block:'start',behavior:'instant'})
}
function weightInputs(){
  return c.stores.map((s,i)=>({shop:s.shop,area:F.count(input('area'+i)),custom:F.count(input('custom'+i))}))
}
function previewFees(){
  const box=$('#feePreview')
  if(!dialog.open||!box)return
  let draft
  if(box.dataset.mode==='weights'){
    const list=weightInputs()
    if(list.some(s=>s.area===null||s.custom===null)){box.textContent='请填写有效的整数权重再预览。';return}
    draft={...b,weights:list}
  }else{
    const amount=F.money(input('amount'))
    if(!amount){box.textContent='输入有效的账面金额后可预览利润变化。';return}
    const fee=getFee(box.dataset.id)
    const next={...fee,amount,basis:input('basis')}
    draft={...b,fees:fee?b.fees.map(f=>f===fee?next:f):[...b.fees,next]}
  }
  const calc=F.calculate(draft,m)
  const old=box.querySelector('details')?.open
  box.innerHTML=profitChange(c,calc)
  if(old&&box.querySelector('details'))box.querySelector('details').open=true
  L.animate(box.querySelector('.changeTitle span'),[{backgroundColor:'#ffdf96'},{backgroundColor:'transparent'}],{duration:470})
}
let previewFrame=0
function scheduleFeePreview(){
  cancelAnimationFrame(previewFrame)
  previewFrame=requestAnimationFrame(previewFees)
}
function fees(){
  const allocated=F.sum(b.fees,'amount')
  return profitStrip()+`<section class="panel feePanel"><div class="panelhead wraprow"><h2>共用费用池 ${tag(b.fees.length+' 笔')}</h2>
    <div class="tools">${btn('weights','门店权重','','edit')}${btn('fee','新增费用','primary','plus')}</div></div>
    <div class="inset">${note('按元录入，分摊精确到分。剩余分依权重乘金额后的余数从大到小补齐，同余按门店名称字序分配。剔除仅影响管报。')}</div>
    ${b.fees.length?table(['费用项目','账面金额（元）','分摊依据','已分摊','管报金额','管报状态','操作'],c.fees.map(f=>`
      <tr><td>${btn('parts',esc(f.name),'link bold','',f.id)}<small>${f.id}</small></td><td>${cash(f.amount)}</td>
      <td>${btn('fee',F.policies[f.basis]+icon('edit',14),'bare small','',f.id)}</td>
      <td>${f.parts?cash(f.amount):tag('权重为零','amber')}</td><td>${!f.parts?'—':cash(f.reason?0:f.amount)}</td>
      <td>${tag(!f.parts?(f.reason?'待摊 · 拟剔除':'待分摊'):f.reason?'已剔除':'计入',f.reason||!f.parts?'amber':'good')}</td>
      <td class="feeActions">${btn('parts','分摊明细','link','',f.id)}${btn('exclude',f.reason?'恢复':'剔除','link','',f.id)}${btn('fee','编辑','link','',f.id)}</td></tr>`).join('')+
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
    ${field('policy','分摊依据说明（可填批复或合同编号）',f.policy,'maxlength="120"')}
    ${f.reason?note('此费用已从管报剔除。'+esc(f.reason),'warn'):''}<div id="feePreview" data-id="${esc(id)}" aria-live="polite"></div></div>`,
    (id?btn('deleteFee','删除费用','dangerText','',id):'')+actions('saveFee','保存并重算',id))
  previewFees()
}
const input=name=>dialog.querySelector('[name="'+name+'"]').value.trim()
function saveFee(id){
  const amount=F.money(input('amount')),name=input('name'),basis=input('basis'),policy=input('policy')
  if (!name||!amount) return fail('请填写名称和大于 0、小于 10 亿元的金额，最多两位小数')
  if(b.fees.some(f=>f.name===name&&f.id!==id)) return fail('费用名称重复，请核对或使用不同名称')
  const prev=getFee(id)
  if(prev){
    const before=prev.name+' '+F.decimal(prev.amount)+' 元 '+F.policies[prev.basis]+(prev.policy?' · '+prev.policy:'')
    Object.assign(prev,{name,amount,basis,policy})
    finish('修改 '+id+' '+before+' → '+name+' '+F.decimal(amount)+' 元 '+F.policies[basis]+(policy?' · '+policy:''))
  }else{
    if(b.fees.length>=100) return fail('每月最多录入 100 笔费用')
    b.feeSeq=Math.max(b.feeSeq||0,...b.fees.map(x=>Number(x.id.slice(1))))+1
    const id='F'+String(b.feeSeq).padStart(3,'0')
    b.fees.push({id,name,amount,basis,policy,reason:''})
    finish('新增 '+id+' '+name+' '+F.decimal(amount)+' 元 · '+F.policies[basis]+(policy?' · '+policy:''))
  }
}
function parts(id){
  const f=c.fees.find(x=>x.id===id)
  modal('分摊明细 · '+esc(f.name),`<div class="stack">
    <p>${id}　账面金额 <b>${cash(f.amount)}</b> 元，按${F.policies[f.basis]}分摊。${esc(f.policy||'')}</p>
    ${f.parts?note('用 '+num(f.amount)+' 分 × 本店权重 ÷ '+num(f.weightTotal)+'（总权重），先取整数分。余下 '+f.extraCount+' 分按余数从大到小补齐，同余按店名字序。'+(f.basis==='sales'?'净销售额权重按分列示。':'')):
      note('有效门店权重合计为 0，本笔 '+cash(f.amount)+' 元未分摊，暂不参与管报试算。','warn')}
    ${f.parts?table(['门店','权重','占比','整数商（分）','余数','次序','补余分','分摊金额（元）'],f.parts.map(x=>`<tr><td>${esc(x.shop)}</td>
      <td data-k="权重">${num(x.weight)}</td><td data-k="占比">${F.ratio(x.weight,f.weightTotal)}</td><td data-k="整数商（分）">${num(x.floor)}</td><td data-k="余数">${x.remainder}</td><td data-k="次序">${x.rank}</td><td data-k="补余分">${x.extra?'+1 分':'—'}</td><td data-k="分摊金额">${cash(x.value)}</td></tr>`).join('')+
      `<tr class="total"><td>合计</td><td data-k="总权重">${num(f.weightTotal)}</td><td data-k="占比">100%</td><td data-k="整数商（分）">${num(F.sum(f.parts,'floor'))}</td><td></td><td></td><td data-k="补余分">${f.extraCount} 分</td><td data-k="分摊合计">${cash(f.allocated)}</td></tr>`,'partTable'):btn('weights','检查门店权重','soft')}
    ${note('已分摊 '+cash(f.allocated)+' 元，未分摊 '+cash(f.unallocated)+' 元。'+(f.reason?'管报加回 '+cash(f.add)+' 元。剔除依据　'+esc(f.reason):'未设置剔除。'),f.reason?'warn':'')}</div>`,
    (f.parts?btn('compareParts','比较逐店取整','link','',id):'')+btn('exclude',f.reason?'恢复计入':'从管报剔除','','',id)+btn('fee','编辑政策','primary','',id),'wide')
}
function weights(){
  if(!c.stores.length) return toast('请先导入有效日表')
  modal('门店分摊权重',note('面积和权重均填非负整数。新增店默认值为 0，若合计为 0 将暂停相关费用的分摊。')+
    table(['门店','营业面积（㎡）','自定权重'],c.stores.map((s,i)=>`<tr><td>${esc(s.shop)}</td>${['area','custom'].map(k=>`<td><input aria-label="${esc(s.shop)}${F.policies[k]}" inputmode="numeric" name="${k+i}" value="${s[k]}"></td>`).join('')}</tr>`).join('')),
    actions('saveWeights','保存并重算'),'wide')
  $('#error').insertAdjacentHTML('beforebegin','<div id="feePreview" data-mode="weights" aria-live="polite"></div>')
  previewFees()
}
function saveWeights(){
  const list=weightInputs()
  if(list.some(x=>x.area===null||x.custom===null)) return fail('权重与面积必须为 0 到 9999999 的整数')
  const changes=list.flatMap((s,i)=>['area','custom'].filter(k=>s[k]!==c.stores[i][k]).map(k=>s.shop+F.policies[k]+' '+c.stores[i][k]+' → '+s[k]))
  if(!changes.length) return dialog.close()
  for(const x of list) x.sample=b.weights.some(old=>old.shop===x.shop&&old.sample&&(old.area===x.area||old.custom===x.custom))
  b.weights=b.weights.filter(x=>!list.some(s=>s.shop===x.shop)).concat(list)
  finish('修改权重 · '+changes.join('，'))
}
function exclude(id){
  const f=c.fees.find(x=>x.id===id)
  const next=F.calculate({...b,fees:b.fees.map(x=>x.id===id?{...x,reason:f.reason?'':'待核依据'}:x)},m)
  modal(f.reason?'恢复计入管报':'从管报剔除',`<p>${id}　${esc(f.name)}　<b>${cash(f.amount)} 元</b></p>
    ${profitChange(c,next)}
    ${f.parts?'':note('该笔尚未分摊，设置仅在分摊后生效。','warn')}
    ${f.parts?table(['门店','管报利润变动（元）'],f.parts.map(x=>`<tr><td>${esc(x.shop)}</td><td>${cash(f.reason?-x.value:x.value)}</td></tr>`).join('')):''}
    ${f.reason?'<p>原剔除理由　'+esc(f.reason)+'</p>':field('reason','剔除理由（必填）','','maxlength="120" placeholder="请填写本次调整依据"')}`,actions('toggleFee',f.reason?'确认恢复':'确认剔除',id))
}

function bridge(){
  const adds=c.fees.filter(f=>f.reason)
  return profitStrip()+`<section class="panel bridgePanel"><div class="panelhead wraprow"><h2>利润桥接 ${tag(c.confirmed?'已确认':'试算',c.confirmed?'good':'amber')}</h2>
      <div class="tools">${btn('history','操作记录','bare','log')}${btn('review',c.confirmed?'撤销确认':c.canConfirm?'确认月结':'查看待核项','primary','clipboard')}</div></div>
    <div class="bridgeRule"></div>
    <div class="inset">${note('按已计入日表，原始账面利润 = 销售毛利 '+cash(t.gross)+' − 原始费用池 '+cash(c.pool)+' 元。管报减原始账面 '+cash(c.profitDelta)+' 元，勾稽差额 '+cash(c.residual)+' 元。未连接总账。')}
    ${c.unallocated?note('门店合计仅扣除已分摊费用。仍有 '+cash(c.unallocated)+' 元未分摊，暂差不可当作剔除，当前只能试算。'+btn('nav','检查分摊','link','','fees'),'warn'):''}
    ${c.pending.length?note(c.pending.length+' 行待核对，暂不计入。'+btn('issues','处理异常','link'),'warn'):''}
    ${note(esc(c.coverage.summary)+'　'+btn('nav','核对应交日历','link','','coverage'),c.coverage.passed?'':'warn')}
    ${c.early?note(c.early+' 个门店商品的末次结存早于自然月末，请按排班核实。','warn'):''}</div>
    ${table(['门店','销售毛利','已摊账面费用','已摊口径账面利润','加回金额','管报利润','勾稽差额','追溯'],[...c.stores,t].map(s=>`<tr class="${s===t?'total':''}"><td>${esc(s.shop||'合计')}</td>
      ${['gross','bookFee','bookProfit','add','profit'].map(k=>'<td>'+cash(s[k])+'</td>').join('')}<td>${cash(s.bookProfit+s.add-s.profit)}</td>
      <td>${s.shop?btn('shop','追溯','link','',s.shop):''}</td></tr>`).join(''))}
    </section>
    <section class="panel"><div class="panelhead"><h2>管报剔除清单</h2>${btn('nav','管理费用 '+icon('right'),'link','','fees')}</div>
    ${adds.length?table(['费用名称','来源编号','剔除理由','加回金额','操作'],adds.map(f=>`<tr><td>${btn('parts',esc(f.name),'link','',f.id)}</td><td>${f.id}</td>
      <td class="long">${esc(f.reason)}</td><td>${cash(f.parts?f.amount:0)}</td><td>${btn('exclude','恢复计入','link','',f.id)}</td></tr>`).join('')):empty('本月没有剔除项目')}</section>`
}
function rowShop(id){
  const r=getRow(id)
  if(editingRow())return fail('有尚未保存的输入，请核实并确认修改后再查看门店月报。')
  shop(r.shop,r.row.id)
}
function unreported(name,back){
  modal('利润口径 · '+esc(name||'门店待核'),`<div class="stack">
    ${note('本店尚无有效行，无法计算门店利润。当前不参与费用分摊，不能按零利润填报。','warn')}
    <h3>全店当月试算（元）</h3>
    ${[['已计入销售毛利',t.gross],['减　全部原始费用',c.pool],['原始账面利润',c.originalBookProfit],
       ['加　未分摊暂差',c.unallocated],['加　生效剔除',t.add],['管报利润',t.profit]].map(([title,n])=>`<div class="line"><span>${title}</span><b>${cash(n)}</b></div>`).join('')}
    <small>${esc(c.coverage.summary)}。仅按本月有效行计算，未接总账。</small></div>`,back)
}
function shop(name,originId){
  const s=c.stores.find(x=>x.shop===name)
  modal(esc(name)+' · 利润追溯',`<div class="line wraprow">${tag(c.confirmed?'已确认':'试算',c.confirmed?'good':'amber')}${btn('coverageShop','已齐 / 应交　'+dayCount(name),'link','calendar',name)}
    ${originId?btn('row','返回 #'+originId,'link','left',originId):traceKey?btn('rowDay','返回店日','link','left',c.coverage.days.findIndex(d=>L.dayKey(d)===traceKey)):''}</div>
    <p>本月 ${s.days.size} 天有有效行，共 ${s.lines} 行。末次库存合计 ${num(s.stock)} 件。</p>
    ${c.unallocated?note('尚有 '+cash(c.unallocated)+' 元共用费用未分到门店，以下只计已分摊金额。','warn'):''}
    <div class="stack">${[['净销售额',s.sales],['减　销售成本',s.cogs],['减　账面费用',s.bookFee],['账面利润',s.bookProfit],['加　剔除费用',s.add],['管报利润',s.profit]].map(([n,v])=>`<div class="line"><span>${n}</span><b>${cash(v)}</b></div>`).join('')}</div><h3>费用来源</h3>
    ${table(['分摊项目','分摊金额','管报处理'],c.fees.map(f=>`<tr><td>${btn('parts',esc(f.name),'link','',f.id)}</td><td>${f.parts?cash(f.parts.find(x=>x.shop===name).value):'—'}</td><td>${!f.parts?'待分摊':f.reason?'剔除':'计入'}</td></tr>`).join(''))}`,btn('nav','查看分摊','','','fees')+btn('storeRows','追溯日表原行','primary','',name))
}

function download(blob,name) {
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),15000)
}
let files=[],mode='append',draft,importSeq=0,importTarget=null
function exampleText() {
  return [F.keys.map(label).join(','),[m+'-01','湖畔店','YL-301',100,25,12,113,'35.90','430.80','22.20'].join(','),
    [m+'-01','东街店','YL-301',90,20,16,94,'35.90','574.40','22.20'].join(',')].join('\r\n')
}
function targetNote(){
  return importTarget?note('定向补交 · '+esc(importTarget.shop)+' '+importTarget.day+'。仅接受该店当天的记录。'+
    (importTarget.required?'应补编码 '+esc(importTarget.required)+'。':'')+'不清除其他商品，不替换整月。'):''
}
function startImport(target=null){
  importTarget=target
  files=[];mode='append';draft=null;importSeq++
  modal('导入日表 · '+m,`
    <div class="stack">${targetNote()}<div class="line wraprow"><b>选择一份或多份门店日表</b>${importTarget?btn('targetTemplate','下载补交模板','link','download'):btn('template','下载 CSV 模板','link','download')}</div>
    <label class="drop" id="drop">${icon('upload',26)}<strong>选择文件或拖放到这里</strong><small>UTF-8 CSV、TSV 或 XLSX 首张表 · 合计不超过 5 MB</small>
    <input type="file" id="files" accept=".xlsx,.csv,.tsv,.txt" multiple></label>
    <div class="line wraprow"><b>也可从 Excel 粘贴含表头的数据</b>${importTarget?(practice&&(!skuDemo||importTarget.required==='糕')&&importTarget.shop===exerciseSeed.shop&&importTarget.day===exerciseSeed.day?btn('exerciseFill',skuDemo?'填入糕的零售出演练行':'填入缺报演练日表','soft small','clipboard'):''):btn('example','填入两店示例','link')}</div>
    <textarea id="paste" rows="5" aria-label="粘贴日表" placeholder="${importTarget?'粘贴本店当天的原始日表，含表头':esc(exampleText())}"></textarea>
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
    if(raw.trim()) loaded.push({...F.sourceFile('粘贴日表.csv',F.parseTable(raw)),sample:(practice&&raw.trim()===exerciseSeed.replacement)||raw.trim().replaceAll('\r','')===exampleText().replaceAll('\r','')})
    if(F.sum(loaded.map(f=>({n:f.body.length})),'n')>5000) throw Error('单次导入不能超过 5000 行')
    if(!dialog.open||!trigger.isConnected||seq!==importSeq) return
    files=loaded;mapping()
  } catch(e){
    if(trigger.isConnected){trigger.disabled=false;trigger.textContent='下一步 · 映射字段';fail('读取失败，请检查表头与文件编码。'+e.message)}
  }
}
function templateTools(f,i){
  const choices=(db.templates||[]).filter(t=>F.sameHeader(t,f))
  const count=files.filter(other=>F.sameHeader(other,f)).length
  const ident=choices.length?`<label>选用已存模板<select data-choose="${i}">${option('','手工映射',f.template)}${choices.map(t=>option(t.name,t.name,f.template)).join('')}</select></label>`:''
  return `<div class="mapActions">${ident}
    <label>另存品牌模板（可选）<input data-saveas="${i}" value="${esc(f.saveAs)}" maxlength="60" placeholder="如：品牌 A 日表 v1"></label>
    ${count>1?btn('copyMapping','用于同表头 '+count+' 份','soft','clipboard',i):''}</div>`
}
function syncFileMapping(i){
  const file=files[i]
  dialog.querySelectorAll('[data-file="'+i+'"]').forEach(el=>{el.value=file.map[el.dataset.key]})
  const choice=dialog.querySelector('[data-choose="'+i+'"]')
  if(choice)choice.value=file.template||''
  dialog.querySelector('[data-saveas="'+i+'"]').value=file.saveAs||''
  dialog.querySelector('[data-mapped="'+i+'"]').textContent=file.saveAs||file.template||''
}
function copyMapping(i){
  const source=files[i]
  try{F.templateFrom(source,'同表头复用')}catch(e){return fail(e.message)}
  let count=0,kept=0
  files.forEach((file,j)=>{
    if(file===source||!F.sameHeader(file,source))return
    if(file.manual||file.template||file.saveAs){kept++;return}
    Object.assign(file,{map:{...source.map},template:source.template,saveAs:source.saveAs})
    syncFileMapping(j)
    count++
  })
  $('#error').textContent=''
  $('#mapResult').textContent='已将第 '+(+i+1)+' 份映射用于另 '+count+' 份同表头文件。'+(kept?kept+' 份已有单独选择，已保留。':'')+'请抽查列值后再预览。'
  $('#mapResult').scrollIntoView({block:'nearest'})
}
function mapping(){
  modal('映射字段 · '+m,`<div class="stack">
    ${targetNote()}
    ${note('请复核原列序号及示例值。只有列名和顺序一致才可选已有模板。填写新名称将在确认导入时保存映射，跨月可选。')}
    <div id="mapResult" role="status"></div>
    ${files.map((f,i)=>`<details ${!i||Object.values(f.map).includes(-1)?'open':''}>
      <summary>${esc(f.name)} · ${f.body.length} 行 <span data-mapped="${i}">${esc(f.saveAs||f.template)}</span></summary>
      ${templateTools(f,i)}
      <div class="formgrid map">${F.keys.map(k=>`<label>${label(k)}
        <select aria-label="${esc(f.name)} ${label(k)}" data-file="${i}" data-key="${k}">${option(-1,'请选择原列',f.map[k])}
        ${f.headers.map((h,j)=>option(j,h+' ('+(j+1)+')',f.map[k])).join('')}</select></label>`).join('')}</div>
      <small>首行预览</small>${table(f.headers.map(esc),'<tr>'+f.headers.map((_,j)=>'<td>'+esc(f.body[0].cells[j])+'</td>').join('')+'</tr>')}
    </details>`).join('')}
    <label>合并方式<select name="mode">
      ${option('append','追加并查重 · 保留原行',mode)}${option('daily','替换同门店同日期的完整日表（含所有商品）',mode)}${importTarget?'':option('month','替换本月全部日表（保留费用和权重）',mode)}
    </select></label></div>`,btn('retryImport','重新选择')+btn('preview','预览合并结果','primary'),'wide')
}
function preview(){
  mode=input('mode')
  let records,res
  try {
    const templates=F.templatePlan(files,db.templates)
    records=files.flatMap(file=>F.convert(file).map(x=>({...x,sample:!!file.sample,template:file.saveAs||file.template||''})))
    res=F.importPlan(b,records,mode,m,importTarget)
    res.templates=templates
    res.brands=[...new Set(records.map(r=>r.template).filter(Boolean))]
  } catch(e) { return fail(e.message) }
  const {result,losses}=res
  draft=res
  const duplicates=result.pending.filter(r=>r.duplicateCount)
  const missing=result.stores.filter(s=>!s.area||!s.custom)
  modal('确认合并 · '+m,`<div class="stack">
    ${targetNote()}
    ${note((mode==='append'?'追加并查重':mode==='daily'?'按门店与日期替换整张日表':'全月替换')+'。将新增 '+records.length+' 行，移除 '+res.removed+' 行。'+(res.removed?'被替换原行无法撤销，请确保已备份。':''),res.removed?'warn':'')}
    <p>批次 ${res.batch} · 管报试算 ${cash(t.profit)} → ${cash(result.total.profit)} 元。${c.confirmed?'导入将撤销原月结确认。':''}</p>
    ${res.brands.length?note('本批使用模板 · '+esc(res.brands.join('、'))+'。新模板将保留表头和对应列序号，不含流水。'):''}
    ${losses.length?`<details open><summary>${losses.length} 个原有商品记录将失去有效行</summary>
      ${table(['门店','日期','商品','原行','原净销售额'],losses.slice(0,30).map(r=>`<tr><td>${esc(r.shop)}</td><td>${r.day}</td><td>${esc(r.sku)}</td><td>#${r.row.id}</td><td>${cash(r.sales)}</td></tr>`).join(''))}
      <small>${losses.length>30?'仅列前 30 项。':''}${mode==='append'?'重传会让新旧行一并隔离，核对后可保留正确记录。':'不完整的替换会移除未包含的原商品。若只补缺行，请返回映射选择追加。'}</small>
      </details>`:''}
    ${losses.length&&mode!=='append'?'<label class="choice"><input type="checkbox" id="acceptLoss">已检查原有商品缺失风险，仍按所选范围替换。</label>':''}
    ${table(['合并后','门店','已计入','待核对','其中重复','已忽略'],`<tr><td>${result.records.length} 行</td><td>${result.stores.length} 家有效</td><td>${result.ok.length}</td><td>${result.pending.length}</td><td>${duplicates.length}</td><td>${result.ignored}</td></tr>`)}
    ${note('合并后 · '+esc(result.coverage.summary)+(result.coverage.absent.length?' · 整店未交 '+esc(result.coverage.absent.map(s=>s.shop).join('、')):''),result.coverage.passed?'':'warn')}
    ${result.pending.length?note('待核对行将暂时隔离。重复时，新旧记录均不计入，直至人工选定。','warn'):''}
    ${missing.length?note('有 '+missing.length+' 家门店的面积或自定权重为零，请复核门店权重。本月原有费用政策会保留。','warn'):''}
    <b>合并后抽查（优先列出异常）</b>
    ${table(['来源','门店','日期','商品','状态'],[...result.pending,...result.ok.filter(r=>r.row.id>=b.next)].slice(0,6).map(r=>`<tr><td>${esc(r.row.file)} · ${r.row.line} 行</td><td>${esc(r.shop)}</td><td>${esc(r.day)}</td><td>${esc(r.sku)}</td><td>${rowStatus(r)}</td></tr>`).join(''))}
    </div>`,btn('mapping','返回映射')+btn('commit','确认导入','primary'),'wide')
}
function commit(){
  if(draft.losses.length&&draft.mode!=='append'&&!$('#acceptLoss')?.checked) return fail('请核实替换范围，确认原有商品缺失风险')
  const {book,result,batch,removed,templates,brands}=draft
  db.templates=templates
  const count=book.next-b.next, names=files.map(x=>x.name)
  const previous=b.confirmed
  const target=importTarget
  db.books[m]=b=book
  // record() needs the prior state so confirmation revocation survives the merge.
  b.confirmed=previous;draft=null;files=[];importTarget=null
  if(!target) {page='rows';ledger.reset();receipt=traceKey=''}
  else {
    if(page!=='home'&&page!=='coverage'){page='coverage';ledger.reset(target.shop)}
    traceKey=L.dayKey(target);ledger.locate(target)
  }
  filter=result.pending.length?'pending':'all';p=0;query=shopFilter=dayFilter=''
  finish((target?target.shop+' '+target.day+' 补交完成 · ':'')+'批次 '+batch+' 导入 '+count+' 行，替换 '+removed+' 行 · '+names.join('、')+(brands.length?' · 模板 '+brands.join('、'):''))
}
function review(){
  if(c.confirmed) return modal('撤销月结确认','<p>撤销后将恢复为试算状态，当前数据和调整记录保留。</p>',actions('revoke','确认撤销'))
  const warn=c.blockers.map(esc).join('<br>')
  const zero=b.fees.some(f=>['custom','area'].includes(f.basis)&&c.stores.some(s=>!s[f.basis]))
  modal('月结确认 · '+m,`<div class="stack"><div class="line">管报利润 <strong>${cash(t.profit)} 元</strong></div>
    ${c.fees.length?`<details><summary>核对 ${c.fees.length} 笔分摊和剔除依据</summary>${c.fees.map(f=>`<p><b>${f.id} ${esc(f.name)}</b>　${cash(f.amount)} 元 · ${F.policies[f.basis]} ${esc(f.policy)}<small>${f.reason?'剔除依据　'+esc(f.reason)+' · 生效 '+cash(f.add)+' 元':'未设置剔除'}${!f.parts?' · 待分摊':''}</small></p>`).join('')}</details>`:''}
    ${warn?note(warn,'warn'):note('账面利润 '+cash(t.bookProfit)+' 元，加回 '+cash(t.add)+' 元。分摊与桥接差额均为 0.00 元。')}
    <p>共 ${c.stores.length} 家有效门店，计入 ${c.ok.length} 行，忽略 ${c.ignored} 行。请核实忽略原因、费用政策和门店范围。</p>
    ${!c.coverage.passed?btn('nav','查看应交日历','','calendar','coverage'):note(esc(c.coverage.summary))}
    ${c.early?note(c.early+' 个门店商品的末次结存早于自然月末。','warn'):''}
    ${zero?note('存在面积或权重为零的门店，相应费用未分配到这些门店。','warn'):''}
    ${c.canConfirm?'<label class="choice"><input type="checkbox" id="agree">我已核对各店应交范围、分摊依据与权重、剔除理由及利润结果，确认本机月结试算。</label>':''}</div>`,
    volatile?cancel()+retryButton():c.canConfirm?actions('confirm','确认月结'):cancel()+(c.pending.length?btn('issues','核对日表','primary'):!c.coverage.passed?btn('nav','处理店日','primary','','coverage'):!c.ok.length?btn('import','导入日表','primary'):btn('nav','检查费用','primary','','fees')))
}
function downloadModal(){
  modal('下载月报 · '+m,`<div class="stack">
    <div class="line"><b>Excel 工作簿（.xlsx）</b>${tag(c.confirmed?'已确认':'试算草稿',c.confirmed?'good':'amber')}</div>
    <p>含月报说明、门店经营、账管桥接、费用分摊、日表追溯、操作记录、店日核对、利润变动和费用核对。原始映射值与修正值一同导出。</p>
    ${sampleSource()?note('工作簿含合成示例数据。'):''}
    ${volatile?note('本地未保存，请留存本页试算。原存档可能不同。','warn'):''}
    ${note(esc(c.coverage.summary),c.coverage.passed?'':'warn')}
    ${!c.confirmed?note('本月尚未确认。'+c.pending.length+' 行待核对，'+cash(c.unallocated)+' 元尚未分摊，均未计入试算。','warn'):''}</div>`,
    (c.confirmed?cancel():btn('review',c.canConfirm?'月结确认':'查看待核项'))+btn('export',c.confirmed?'下载已确认月报':'下载试算草稿','primary','download'))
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
  reviewView.reset();db.current=key;db.books[key]??=F.blank();save();navigate('home')
}
function history(){
  const event=x=>{
    const title=`<small>${new Date(x.time).toLocaleString('zh-CN',{hour12:false})}</small>${esc(x.text)}`
    if(!x.change)return title
    const {from,to,stores}=x.change
    return `${title}<details><summary>管报 ${cash(from[3])} → ${cash(to[3])} 元 · ${stores.length} 家门店变动</summary>
      ${table(['口径','变更前','变更后','差额'],['原始账面利润','未分摊暂差','生效剔除','管报利润'].map((k,i)=>`<tr><td>${k}</td><td>${cash(from[i])}</td><td>${cash(to[i])}</td><td>${cash(to[i]-from[i])}</td></tr>`).join(''))}
      ${stores.length?table(['门店','管报变更前','管报变更后','变动'],stores.map(([shop,a,z])=>`<tr><td>${esc(shop)}</td><td>${cash(a)}</td><td>${cash(z)}</td><td>${cash(z-a)}</td></tr>`).join('')):''}</details>`
  }
  modal('操作记录 · '+m,b.history.length?b.history.slice().reverse().map(x=>`<div class="log">${event(x)}</div>`).join(''):empty('尚无人工操作。核对、分摊与月结操作将在此记录。'),'','wide')
}
function help(){
  modal('使用说明',`<div class="stack">
    <div class="exerciseLink">${reviewDemo?'同月两版复核演练只在本标签页保存。选码头店，切换沿用原费用，点击原规则重摊查看仓配变化。<a href="./index.html">返回普通模式</a>':skuDemo?'分期演练仅保存在本标签页。把糕的起日改为 11 月 30 日，核对后补交当天零售出行。<a href="./index.html">返回普通模式</a>':practice?'缺报演练只在此标签页保存。点科创园店 9 日，定向补交后填入演练日表，核对再保存。<a href="./index.html">返回普通模式</a>':'<b>缺报与零销售</b><p>在独立标签页核对同一天的两个门店。演练不读取或覆盖普通存档。</p><a href="./index.html?exercise=day" target="_blank" rel="noopener">打开缺报演练 ↗</a>'}</div>
    ${note('永联 AI 入企黑客松 · 财务与商业。示例门店、流水和政策均为合成，不能作为财务建议。')}
    <h3>先检查应交范围</h3><p>按名册维护营业日历，零销售仍需有效行。停业有报、名册外行先隔离，缺店、缺日、仅忽略或缺必交商品须补核。缺少日历时仅可试算。</p>
    <h3>先核对，再分摊</h3><p>按月份选择日表，映射十个字段。同一门店、日期与商品编码唯一。重复和异常行不计入试算。销量 × 成交单价须等于净销售额，期初 + 入库 − 销量须等于期末，连续有效日还会核对上日期末和本日期初。</p>
    <h3>计算口径</h3><p>销售成本为销量乘单位成本。期末库存取各店各商品本月末次有效结存。只向当月有有效行的门店分摊费用。剔除项全额加回，不删除账面费用。</p>
    <h3>规则边界</h3><p>字段识别、勾稽和建议值由本地规则计算，未调用大模型。无法确认原始凭证真伪、税务分类、未声明商品或实际营业日。仅支持非负整数件数、人民币两位小数，不处理退货、调拨和税额拆分。</p>
    <p>数据保存在本机当前浏览器。只导入脱敏演示资料，清理浏览器数据前请下载月报。</p></div>`,btn('close','知道了','primary'))
}
const reviewView=YLRevisionView.toolkit({esc,cash,btn,tag,icon,option,signed})
let reviewData
function revision(){
  reviewData=null
  if(!b.reference)return reviewView.start(c,practice)
  try{
    reviewData=R.compare(b,m,c)
    return reviewView.render(reviewData,practice)
  }catch{
    return reviewView.start(c,practice,'当前对照未能复算。请先核实月份和旧存档，必要时另留本版。')
  }
}
function changeReview(key,id,el){
  if(!reviewData||!$('.rev'))return
  reviewView.toggle(key,id)
  const wrapper=document.createElement('div')
  wrapper.innerHTML=reviewView.render(reviewData,practice)
  L.updateNode($('.rev'),wrapper.firstElementChild)
  $('#reviewStore').value=wrapper.querySelector('#reviewStore').value
  const proof=$('.r-proof')
  if(key!=='more')proof.querySelector('.r-stack').scrollTop=0
  const phone=matchMedia('(max-width: 850px)').matches
  const target=key==='store'&&el.tagName==='BUTTON'?$('#reviewStore'):key==='step'&&phone?proof:null
  if(target){
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'start',behavior:'instant'})
  }
  if(key==='more'&&!el.isConnected)proof.focus({preventScroll:true})
  proof.getAnimations().forEach(a=>a.cancel())
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&key!=='more')
    proof.animate([{opacity:.58,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:220})
}
const reviewActions={
  reviewPeer:(id,el)=>{reviewView.toggle('store',id);changeReview('step','share',el);$('#reviewStore').focus({preventScroll:true});$('#reviewStore').scrollIntoView({block:'start'})},
  reviewMode:(id,el)=>changeReview('mode',id,el),
  reviewStep:(id,el)=>changeReview('step',id,el),
  reviewStore:(id,el)=>changeReview('store',id,el),
  reviewMore:(id,el)=>changeReview('more',id,el),
  reviewScope:()=>{
    const all=reviewData.total.scope
    modal('应交条件变动 · '+all.length+' 个店日',note('两版应交日或必交编码发生变化。此处列前 60 项，全部见内部复核单。','warn')+
      all.slice(0,60).map(x=>`<div class="log"><b>${esc(x.shop)} · ${esc(x.day)}</b><p>留版　${esc(R.coverage(x.from))}</p><p>本版　${esc(R.coverage(x.to))}</p></div>`).join(''),
      btn('close','返回')+btn('nav','核对应交日历','primary','','coverage'),'wide')
  },
  pinReview:()=>{
    if(volatile)return fail('请先重试本地保存，保存成功后再留版')
    if(!b.rows.length)return fail('请先导入本月日表，再留作对照')
    modal('留作对照 · '+m,`<div class="stack">
      ${note('冻结本月日报核对值、日历、费用及权重，保存在当前'+(practice?'演练标签页':'本机存档')+'。不改月结状态，不能用于恢复原文件。')}
      <p>有效 ${c.ok.length} 行 · 待核 ${c.pending.length} 行 · 忽略 ${c.ignored} 行<br>管报利润 ${cash(t.profit)} 元 · ${esc(R.status(c))}</p>
      ${field('reviewLabel','留版名称（必填）','','maxlength="40" placeholder="例如 区域初报"')}
      ${b.reference?`<label class="r-agree"><input id="replaceReview" type="checkbox"> 本月只留一版。我已核实旧版「${esc(b.reference.label)}」，同意覆盖，保存后不可撤回。</label>`:''}
      </div>`,actions('saveReview',b.reference?'确认更换':'保存对照'))
  },
  saveReview:()=>{
    const name=input('reviewLabel')
    if(!name)return fail('请填写留版名称')
    if(b.reference&&!$('#replaceReview')?.checked)return fail('请先勾选确认更换，或取消并导出旧版复核单')
    const prev=b.reference
    b.reference=R.pin(b,m,name)
    if(!save()){
      if(prev)b.reference=prev
      else delete b.reference
      volatile=false
      return fail('留版未写入，旧存档未变。请检查可用空间或重新打开最新存档，再试一次。')
    }
    dialog.close();reviewView.reset();render()
    toast('已留作对照，后续变更可在版本复核查看')
  },
  reviewExport:()=>{
    if(volatile)return fail('请先重试本地保存，再导出版本复核单')
    download(X.xlsx(R.report(reviewData)),m+'_区域内部复核_两版及模拟.xlsx')
    toast('已导出全部门店、两版及模拟。含成本，仅供内部核对')
  }
}
const handlers={
  ...reviewActions,
  skuAudit,
  retrySave:()=>{const ok=save();dialog.close();render();toast(ok?'本地保存成功，请重新核对月结':'仍未保存，请先导出本页试算')},
  storeTasks:id=>download(X.xlsx(X.storeTasks(b,m,id,{unsaved:volatile})),m+'_'+id+'_门店核对单.xlsx'),
  day:showDay,calendar:id=>editCalendar(id),addShop:()=>appendCalendarRows(false),observedShops:()=>appendCalendarRows(true),priorShops:()=>appendCalendarRows('prior'),
  dropShop:(_,el)=>el.closest('.calendarLine').remove(),previewCalendar,saveCalendar,calendarBack:()=>editCalendar('',calendarDraft),
  coverageShop:id=>navigate('coverage','',id),
  coverageMode:id=>{ledger.choose(id===ledger.state.mode?'all':id);drawSheet()},
  segment:(id,el)=>{ledger.range(+id,F.days(m));drawSheet();if(el.disabled)$('.segment button:not(:disabled)')?.focus()},
  locate:id=>showDay(id),
  unreported:id=>unreported(c.coverage.days[id].shop,btn('rowDay','返回店日','primary','left',id)),
  rowBasis:id=>editingRow()?fail('有尚未保存的输入，请先核实再查看利润口径。'):unreported(getRow(id).shop,btn('row','返回 #'+id,'primary','left',id)),
  rowDay:id=>editingRow()?fail('有尚未保存的输入，请先核实或保存，再返回店日。'):showDay(id),
  sourceInfo:()=>modal('营业日历与核对口径',ledger.info(c),btn('close','关闭')+btn('calendar','编辑营业日历','primary','calendar')),
  dayRows:id=>{const x=c.coverage.days[id];navigate('rows','all',x.shop);dayFilter=x.day;render()},
  close:()=>{dialog.close();refreshArchive()},nav:id=>navigate(id,id==='rows'&&c.pending.length?'pending':'all'),period,periodSet:setMonth,
  help,history,impact,copyMapping,download:downloadModal,review,import:()=>startImport(),retryImport:()=>startImport(importTarget),
  targetTemplate:()=>{
    const {day,shop,required}=importTarget
    const list=required?required.split(/[,、]/):['']
    download(X.xlsx({'补交日表':[F.keys.map(label),...list.map(sku=>[day,shop,sku,'','','','','','',''])]}),day+'_'+shop+'_补交模板.xlsx')
  },
  targetImport:id=>{
    const x=c.coverage.days[id]
    startImport({shop:x.shop,day:x.day,required:(x.state==='missing'?x.requiredSkus:x.missingSkus).join('、')})
  },parse:parseFiles,mapping,preview,commit,
  exerciseFill:()=>{
    if(!practice||importTarget?.shop!==exerciseSeed.shop||importTarget.day!==exerciseSeed.day)return
    if($('#paste').value.trim()||$('#files').files.length)return fail('已有待导入内容，请先核实。清空后才能填入演练日表。')
    $('#paste').value=exerciseSeed.replacement
    $('#error').textContent=''
    $('#paste').focus()
  },
  example:()=>{$('#paste').value=exampleText()},
  template:()=>download(new Blob(['\uFEFF'+exampleText()],{type:'text/csv;charset=utf-8'}),'门店日表模板_'+m+'.csv'),
  export:()=>{
    download(X.xlsx(X.report(b,m,{unsaved:volatile})),m+'_多店经营月报_'+(c.confirmed?'已确认':'试算草稿')+'.xlsx')
    dialog.close();toast('已生成月报工作簿')
  },
  storeExport:()=>{
    const report=X.report(b,m,{unsaved:volatile})
    download(X.xlsx({'门店经营':report['门店经营'],'说明':report['月报说明'],'店日核对':report['店日核对']}),m+'_门店明细_'+(c.confirmed?'已确认':'试算草稿')+'.xlsx')
  },
  confirm:()=>{if(!$('#agree').checked||!c.canConfirm) return fail('请先核对并勾选确认项');finish('已确认 '+m+' 月结，管报利润 '+cash(t.profit)+' 元',true)},
  revoke:()=>finish('返回试算状态'),
  basis:id=>{basis=id;render()},sort:id=>{dir=sort===id?-dir:-1;sort=id;render()},
  detail:()=>$('#detail').scrollIntoView(),shop:id=>shop(id),rowShop,allRows:()=>navigate('rows','all'),issues:()=>navigate('rows',c.pending.length?'pending':'ok'),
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
  compareParts(id){
    const f=c.fees.find(x=>x.id===id)
    if(!f?.parts)return
    const rows=[...f.parts].sort((a,b)=>a.shop===b.shop?0:a.shop<b.shop?-1:1)
    window.ylOpenTrial({fee:f.amount,weights:rows.map(x=>x.weight).join(',')},
      '按门店名称字序编号，带入当前费用与各店权重。只比较账面分摊，不含管报剔除。')
  },
  toggleFee:id=>{
    const f=getFee(id),reason=f.reason?'':input('reason')
    if(!f.reason&&!reason) return fail('请填写剔除理由')
    const msg=(f.reason?'恢复计入 ':'剔除 ')+f.id+' '+f.name+' · '+(f.reason||reason)
    f.reason=reason;finish(msg)
  },
  deleteFee:id=>modal('删除费用',`<p>确认移除「${esc(getFee(id).name)}」并重新计算分摊？仅调整管报时请使用剔除功能。</p>`,actions('remove','确认删除',id,'danger')),
  remove:id=>{const f=getFee(id);b.fees=b.fees.filter(x=>x.id!==id);finish('删除 '+id+' '+f.name+' '+cash(f.amount)+' 元')},
  reset:()=>modal(practice?'重置演练':'重置示例',note(practice?'只清空本标签页的演练进度，恢复初始合成样例。普通存档不受影响。':'将清除本应用所有月份的导入、品牌模板、费用政策和操作记录，恢复 2026 年 11 月的合成数据。此操作无法撤销，请先下载需要保留的月报。','warn'),actions('resetDone','确认重置','','danger')),
  resetDone:()=>{db=initial();broken=false;const saved=save();sort='sales';dir=-1;basis='report';reviewView.reset();navigate(reviewDemo?'revision':'home');toast(saved?'已恢复合成示例':'仅本页已恢复示例，旧存档未修改')},
  flowInfo:()=>modal('利润流向',`<p>流带宽度按金额占比绘制。净销售额扣除销售成本得到销售毛利，再扣除对应口径的费用得到利润。负利润或无销售时改用收支明细。</p><p>切换口径仅改变本图，页首与门店明细始终为管报口径。超过四家门店时，其余门店合并展示。</p>${note('待核对、已忽略的行和未分摊费用不参与计算。')}`)
}
const writes=new Set(['saveReview','commit','saveCalendar','saveRow','keepConfirm','ignore','restore','saveFee','saveWeights','toggleFee','remove','confirm','revoke','periodSet','resetDone','retrySave'])
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-a]');if(!el) return
  const action=el.dataset.a
  const invoke=()=>{
    if(!el.isConnected||dialog.contains(el)&&!dialog.open)return
    if(action!=='close'&&!refreshArchive())return
    return handlers[action](el.dataset.id||'',el)
  }
  try{
    if(writes.has(action)&&navigator.locks){
      if(el.disabled)return
      el.disabled=true
      try{await navigator.locks.request(STORE,invoke)}finally{el.disabled=false}
    }else await invoke()
  }catch(err){fail(err.message);console.error(err)}
})
document.addEventListener('focusin',e=>{if(e.target.matches('.dayTile'))ledger.paintKey(e.target)})
let sizeFrame
window.addEventListener('resize',()=>{
  cancelAnimationFrame(sizeFrame)
  sizeFrame=requestAnimationFrame(()=>{
    if(!$('[data-ledger]')||!ledger.resized())return
    const key=document.activeElement?.dataset.key
    ledger.choose(ledger.state.mode)
    const active=c.coverage.days.find(d=>L.dayKey(d)===(key||traceKey))
    if(active)ledger.locate(active)
    drawSheet()
    if(key&&!dialog.open)ledger.focusDay(key)
  })
})
document.addEventListener('keydown',e=>{
  if(e.repeat&&['Enter',' '].includes(e.key)&&e.target.matches('button,.node')){e.preventDefault();return}
  ledger.move(e,m,drawSheet)
  if(e.target.matches('.node')&&['Enter',' '].includes(e.key)){
    e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))
  }
})
document.addEventListener('input',e=>{
  if($('#feePreview')&&e.target.matches('input[name=amount],select[name=basis],input[name^=area],input[name^=custom]'))scheduleFeePreview()
  if(e.target.dataset.saveas!=null){
    const i=e.target.dataset.saveas
    files[i].saveAs=e.target.value.trim()
    dialog.querySelector('[data-mapped="'+i+'"]').textContent=files[i].saveAs||files[i].template||''
  }
  if(e.target.id==='query'){query=e.target.value.trim();p=0;$('#records').innerHTML=recordList()}
})
document.addEventListener('change',e=>{
  if(e.target.id==='reviewStore')return changeReview('store',e.target.value,e.target)
  if(e.target.id==='skuShop')return skuAudit(e.target.value)
  const el=e.target
  if(el.name==='basis'&&$('#feePreview'))scheduleFeePreview()
  if(el.id==='calendarShop'){ledger.reset(el.value);receipt='';drawSheet()}
  if(el.id==='shopFilter'){shopFilter=el.value;p=0;$('#records').innerHTML=recordList()}
  if(el.dataset.choose!=null){
    const i=el.dataset.choose,f=files[i]
    const selected=(db.templates||[]).find(t=>t.name===el.value&&F.sameHeader(t,f))
    f.map={...(selected?.map||f.map)}
    f.template=selected?.name||''
    f.manual=true
    f.saveAs=''
    syncFileMapping(i)
  }
  if(el.dataset.file!=null){
    const i=el.dataset.file,f=files[i]
    f.map[el.dataset.key]=+el.value
    f.manual=true
    f.template=''
    syncFileMapping(i)
  }
})
render()

  window.ylHandoff("10 · 多店经营与管报", (add) => {
    const month=db.current, book=db.books[month], calc=F.calculate(book,month,{unsaved:volatile})
    for (const r of calc.pending)
      add('第24行 · 日表',`#${r.row.id} · ${r.shop} · ${r.day} · ${r.sku}`,`${r.row.file} 第 ${r.row.line} 行 · `+r.issues.map(x=>x.msg).join('，'),
        r.peers?.length?'核对关联行 '+r.peers.join('、')+'，按凭证只保留一条。':'先核实源表差异，当前未计入。',1)
    for(const f of calc.fees.filter(f=>!f.parts||f.reason))
      add('第20行 · 费用',f.id+' '+f.name,`账面 ${cash(f.amount)} 元，按${F.policies[f.basis]}分摊，生效加回 ${cash(f.add)} 元`+(!f.parts?'，尚未分摊':'')+(f.reason?'，剔除依据 '+f.reason:''),!f.parts?'检查门店与分摊权重。':'复核加回依据及费用范围。',!f.parts?1:3)
    const v=calc.coverage,ready=calc.canConfirm
    if(v.error) add('第24行 · 应交日历',month,v.error,'核对完整名册与排班后再确认。',1)
    for(const s of v.shops) {
      const missing=s.days.filter(x=>x.state==='missing')
      if(missing.length)add('第24行 · 应交日历',s.shop+' · '+month+' · '+(s.expected===s.missing?'整店未交':'未交')+' '+missing.length+' 天',
        '未交日期 '+missing.map(x=>x.day).join('、'),'请补交完整日表，零销售也需有效记录。',1)
      for(const x of s.days){
        const gaps=x.products.filter(p=>p.status==='缺品')
        if(gaps.length)add('第24行 · 应交日历',x.shop+' · '+x.day,'缺必交商品 '+gaps.map(p=>p.sku+'（'+p.basis+'）').join('、'),
          '店长核原单后补交，不推算金额。同日参照 #'+x.rows[0].row.id+' '+x.rows[0].row.file+' 第 '+x.rows[0].row.line+' 行。',1)
        if(x.state==='ignored'||x.state==='partial'&&!gaps.length)
          add('第24行 · 应交日历',x.shop+' · '+x.day,x.label+' '+x.missingSkus.join('、'),'先核实原行及忽略依据。',1)
      }
    }
    add('第20行 · 月结',month+' · '+(calc.confirmed?'已确认':'试算'),
      `${v.summary}。有效 ${calc.ok.length} 行，待核 ${calc.pending.length} 行，已忽略 ${calc.ignored} 行，未分摊 ${calc.blocked.length} 笔，原始账面 ${cash(calc.originalBookProfit)} 元，管报 ${cash(calc.total.profit)} 元，利润差额 ${cash(calc.profitDelta)} 元（生效剔除 ${cash(calc.total.add)} 元，未分摊暂差 ${cash(calc.unallocated)} 元）`,
      !ready?calc.blockers.join('。')+'。保留试算标记。':calc.confirmed?'留存确认口径。':'逐店核对桥接后确认月结。',!ready?1:calc.confirmed?3:2)
  })
})()
