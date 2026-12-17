'use strict'
// Presentation state belongs to this page. Never add drafts, filters or an
// expanded row to approved stock movements or to a user's saved ledger.
function freshDesk(){
  return {roomDrafts:new Map(),roomViews:new Map(),foodViews:new Map(),foodDrafts:new Map(),
    lastRoom:null,lastKitchen:null,returnTo:null,stockQuery:''}
}
let desk=freshDesk()
function roomView(){
  if(!desk.roomViews.has(ui.floor))desk.roomViews.set(ui.floor,{filter:'all',open:null})
  return desk.roomViews.get(ui.floor)
}
function foodView(){
  if(!desk.foodViews.has(ui.food))desk.foodViews.set(ui.food,{filter:'all',query:'',open:null,warehouse:false})
  return desk.foodViews.get(ui.food)
}
const roomKey=()=>[ui.floor,ui.item,ui.kind].join('/')
const foodKey=()=>[ui.food,ui.traceMode].join('/')
function cacheEntry(){
  if($('#room-entry')){
    desk.roomDrafts.set($('#room-entry').dataset.key,{qty:val('qty'),note:val('note'),
      version:Number($('#room-entry').dataset.version)})
  }
  if($('#food-entry')){
    const form=$('#food-entry')
    desk.foodDrafts.set(form.dataset.key,{dish:val('dish'),party:val('saleParty'),
      qty:val('saleQty'),actual:val('actual'),who:val('foodWho'),version:form.dataset.version})
  }
}
function pendingCount(){
  return db.docs.filter(d=>d.state==='待审核').length
}
function roomActive(){return ui.module===0&&ui.tab===0}
function kitchenActive(){return ui.module===2&&ui.tab===2}
function dateLine(){
  const [y,m,d]=db.day.split('-').map(Number)
  const week='日一二三四五六'[new Date(y,m-1,d).getDay()]
  return '<div class="biz-date">'+icon('calendar',17)+'<span>营业日</span><time datetime="'+esc(db.day)+'">'+
    y+'年'+m+'月'+d+'日</time><span>星期'+week+'</span></div>'
}
function renderShell(){
  const nav=modules.map(([name,label,,tabs],m)=>{
    const current=m===ui.module
    const tray=tabs.map(([sym,title],t)=>{
      const active=current&&ui.tab===t
      const wait=m===1&&t===0?pendingCount():m===2&&t===1?db.orders.filter(o=>o.state==='待复核').length:null
      const count=wait===null?'':'<small class="queue-count" data-count="'+m+'"'+(wait?'':' hidden')+'>'+wait+'</small>'
      return btn(current?'tab':'route',title+count,active?'current':'',sym,current?t:m+'-'+t)
        .replace('<button','<button'+(active?' aria-current="page"':''))
    }).join('')
    return '<div class="nav-group'+(current?' active':'')+'">'+btn('module',label,'nav-parent',name,m)+
      '<div class="nav-pages">'+tray+'</div></div>'
  }).join('')
  const brand='<div class="brand"><img src="./mark.svg" width="40" height="40" alt=""><div>永联酒店<small>YONGLIAN HOTEL</small></div></div>'
  const tools='<div class="tools"><span class="synthetic">合成数据</span>'+
    btn('reset','<span>重置示例</span>','quiet','reset').replace('<button','<button aria-label="重置示例" title="重置示例"')+
    btn('export','<span>导出台账</span>','outline','export').replace('<button','<button aria-label="导出台账" title="导出台账"')+
    btn('handoff','交接单<kbd>Alt J</kbd>','handoff-link','join')+'</div>'
  const viewKey=[ui.module,ui.tab,db.day].join('-')
  if($('#top').dataset.view!==viewKey){
    $('#top').innerHTML='<div class="rail">'+brand+'<nav aria-label="酒店业务">'+nav+
      '</nav><div class="riverbank" aria-hidden="true"></div></div><div class="mast"><div class="wrap mast-inner">'+
      dateLine()+tools+'</div></div>'
    $('#top').dataset.view=viewKey
    if(inDrill){
      $('#top').insertAdjacentHTML('beforeend','<div class="drill-strip">退料演练 · 本标签页独立存档 <a href="./index.html">退出演练</a></div>')
      $('#top [data-act=reset]').setAttribute('aria-label','复位退料演练')
      $('#top [data-act=reset]').title='复位退料演练'
      $('#top [data-act=reset] span').textContent='复位演练'
    }
  }
  updateCounts()
  document.body.dataset.desk=roomActive()?'room':kitchenActive()?'kitchen':'office'
}
function updateCounts(){
  for(const tag of document.querySelectorAll('.queue-count')){
    const n=tag.dataset.count==='1'?pendingCount():db.orders.filter(o=>o.state==='待复核').length
    tag.textContent=n
    tag.hidden=!n
  }
}
function viewTitle(name,control='',actions=''){
  return '<div class="view-title"><div class="view-name"><h1 tabindex="-1">'+esc(name)+'</h1>'+control+'</div>'+
    '<div class="view-actions">'+actions+'</div></div>'
}
function pickContext(id,values,selected,label,sym){
  return '<div class="context-select">'+icon(sym,19)+select(id,values,selected,'aria-label="'+label+'"')+'</div>'
}
function roomTitle(){
  return viewTitle('楼层盘点',pickContext('floor',H.floors,ui.floor,'盘点楼层','floor'),
    btn('goKitchen','后厨查单'+icon('upRight',16),'link cross')+
    btn('focusEntry','物耗登记','outline compact-entry','pen')+
    btn('floorSheet',db.floorDrafts?.[ui.floor]?'继续整层盘点':'整层盘点','primary','sheets'))
}
function kitchenTitle(){
  const list=H.valuable.map(g=>[g.i,g.name])
  return viewTitle('食材追查',pickContext('food',list,ui.food,'贵重食材','dish'),
    btn('backRoom','返回'+ui.floor+'盘点','link cross','arrow')+
    btn('focusEntry','食材登记','outline compact-entry','pen')+
    btn('foodAudit',H.latestReview(db,H.trace(db,ui.food).key)?'追加核查':'核查说明','outline','pen'))
}
function officeTitle(){
  return viewTitle(modules[ui.module][3][ui.tab][1])
}
function entryHeading(name,subject){
  return '<div class="entry-heading"><div><h2>'+name+'</h2><span>'+esc(subject)+'</span></div></div>'
}
function entryReturn(){
  return btn('backLedger','回到核对列表','link compact-entry','arrow')
}
function toggleButton(act,v,label,tone,id,open,context){
  return btn(act,esc(label)+icon('down',15),'expand '+tone,'',v)
    .replace('<button','<button aria-expanded="'+!!open+'" aria-controls="'+id+'" aria-label="'+esc(context+'，'+label+'，查看流水')+'"')
}
function detailBox(id,open,html){
  return '<div class="track'+(open?' shown':'')+'" id="'+id+'"'+(open?'':' inert')+
    '><div class="track-clip">'+html+'</div></div>'
}
function filterButton(action,state,v,label,n){
  return btn(action,label+'<span>'+n+'</span>','filter','',v).replace('<button','<button aria-pressed="'+(state===v)+'"')
}
function trailStep(caption,detail,number,extras='',tone=''){
  return '<li class="step '+tone+'"><div><strong>'+esc(caption)+'</strong><small>'+esc(detail)+'</small>'+extras+
    '</div><b>'+esc(number)+'</b></li>'
}
function docButton(code){
  return textButton('readDoc',icon('receipt',15)+esc(code),code)
}
function sourceDetail(rows){
  return '<div class="paper-lines">'+sourceLines(rows)+'</div>'
}

function roomTrail(i){
  const b=H.floorTrail(db,ui.floor,i),g=H.goods[i],unit=g.unit
  const first=trailStep('本日期初',ui.floor+' · '+g.name,b.start+unit)
  const lines=b.entries.map(r=>{
    const doc=r.doc?docButton(r.doc)+(r.against?' 退自 '+docButton(r.against):'')+sourceDetail(r.sources):''
    const ref=['#'+r.id,r.time,r.who,r.shift].filter(Boolean).join(' · ')
    const extra=[r.note,r.returnNote].filter(Boolean).map(n=>'<p>'+esc(n)+'</p>').join('')+
      (r.review?'<p class="annotation">'+esc([r.review.status||'说明',r.review.who,r.review.note,r.review.proof].filter(Boolean).join(' · '))+'</p>':'')
    return trailStep(r.kind+' '+(r.change?H.signed(r.change):r.qty)+unit,ref,
      r.diff===null?'账面 '+r.book+unit:'实盘 − 账面 '+H.signed(r.diff)+unit,doc+extra,r.diff?'marked':'')
  }).join('')
  const previous=b.previous
  const conclusion=b.actual!==null?'实盘 '+b.actual+' − 账面 '+b.book+' = '+H.signed(b.diff)+unit:
    previous?'上盘差额 '+H.signed(previous.diff)+unit+'，盘后净变动 '+H.signed(b.net)+unit+'，须重盘':'尚未实盘，差额未知'
  return '<div class="trace-box"><div class="trace-heading"><b>'+esc(g.name)+' · 领退流水</b>'+
    textButton('roomProof','完整凭据'+icon('chevron',14),i)+'</div><ol class="steps">'+first+lines+'</ol>'+
    '<div class="trace-conclusion"><strong>'+esc(conclusion)+'</strong>'+
    (b.diff?textButton('countItem','重新盘点',i):'')+'</div></div>'
}
function roomRows(rows){
  const state=roomView()
  const matches=rows.filter(r=>state.filter==='all'||(state.filter==='missing'?r.actual===null:!!r.diff))
  if(!matches.length)return '<div class="no-lines">'+icon('done',25)+'<p>'+ui.floor+
    (state.filter==='missing'?'已完成本层盘点':'暂无已盘差额')+'</p>'+textButton('roomFilter','查看全部','all')+'</div>'
  return '<div class="room-columns labels" aria-hidden="true"><span>客耗品</span><span>期初</span><span>预领</span><span>退回</span>'+
    '<span>账面</span><span>实盘</span><span>差额</span><span>操作</span></div>'+
    matches.map(r=>{
      const pending=r.actual===null,open=state.open===r.i,id='room-track-'+r.i
      const signedLabel=pending?'待盘':r.diff?(r.diff<0?'少 ':'多 ')+Math.abs(r.diff)+r.unit:'持平'
      const tone=pending?'waiting':r.diff<0?'less':r.diff>0?'more-than':'even'
      const check=H.latestReview(db,'room-'+r.current?.id)
      const action=check?.status==='待跟进'?'跟进':check?.status==='已核实'?'已核实':'核查'
      const op=r.diff?textButton('roomAudit',action,r.i):textButton('countItem',pending?'盘点':'复盘',r.i)
      const fields=[['期初',r.start],['预领',r.take],['退回',r.back],['账面',r.book],['实盘',r.actual??'—']]
      return '<article class="inventory-row" data-row="'+r.i+'" aria-label="'+r.name+'">'+
        '<div class="room-columns">'+btn('roomProof',product(r),'item-button','',r.i)+
        fields.map(([title,n],k)=>'<span class="fig '+(k>2?'major':'history-fig')+'"><small>'+title+'</small>'+n+'</span>').join('')+
        toggleButton('expandRoom',r.i,signedLabel,tone,id,open,ui.floor+r.name+'，账面'+r.book+'，实盘'+(r.actual??'待盘'))+
        op+'</div>'+detailBox(id,open,open?roomTrail(r.i):'')+'</article>'
    }).join('')
}
function roomLedger(){
  const rows=H.goods.map(g=>({...g,...H.balance(db,ui.floor,g.i)}))
  const counted=rows.filter(r=>r.actual!==null).length,issues=rows.filter(r=>r.diff).length
  const {filter}=roomView()
  return '<section class="card inventory" id="ledger" tabindex="-1" aria-label="'+ui.floor+'客耗品台账">'+
    '<div class="ledger-head"><div class="heading"><h2>客耗品核对</h2><div class="actions">'+reviewButton('客房')+
    btn('usage','客耗汇总','link','list')+'</div></div>'+
    '<div class="ledger-tools"><div class="filters" aria-label="盘点状态">'+filterButton('roomFilter',filter,'all','全部',rows.length)+
    '<label class="filter"><input type="checkbox" id="onlyDiff" aria-label="只看差额" '+(filter==='diff'?'checked':'')+'>'+
    '有差额<span>'+issues+'</span></label>'+filterButton('roomFilter',filter,'missing','待盘',rows.length-counted)+'</div>'+
    '<div class="completion"><progress max="'+rows.length+'" value="'+counted+'" aria-label="本层已盘"></progress>'+
    '已盘 <b>'+counted+'/'+rows.length+'</b></div></div></div><div id="room-rows">'+roomRows(rows)+'</div>'+
    '<div class="ledger-key">'+icon('info',16)+'差额 = 实盘 − 账面。点差额看领退，核查说明不改库存。</div></section>'
}
function roomPage(){
  const {floor,kind,item}=ui
  const g=H.goods[item],b=H.balance(db,floor,item)
  const version=H.sheetVersion(db,floor,item),draft=desk.roomDrafts.get(roomKey())
  const stale=!!draft&&draft.version!==version
  const cap=kind==='预领'?'中心仓可领 '+H.amount(item,H.stock(db,item).now):kind==='退回'?'最多可退 '+H.amount(item,b.limit):'当前账面 '+H.amount(item,b.book)
  const qty=stale?'':draft?.qty??(kind==='预领'?10:kind==='退回'?2:'')
  const form='<section class="card entry quick" id="room-entry" data-key="'+esc(roomKey())+'" data-version="'+version+'">'+
    entryHeading('物耗登记',floor+' · '+g.name)+segment('kind',['预领','退回','盘点'],kind)+
    field('客耗品','<div class="withProduct">'+itemIcon(item)+select('item',H.goods.map(r=>[r.i,r.name]),item)+'</div>')+
    '<div class="field amount"><label for="qty">'+(kind==='盘点'?'实盘数量':kind+'数量')+'<small>'+cap+'</small></label>'+
    '<div class="stepper"><button data-act="minus" aria-label="减少数量">'+icon('minus')+'</button>'+numeric('qty',qty)+
    '<span>'+g.unit+'</span><button data-act="plus" aria-label="增加数量">'+icon('plus')+'</button></div></div>'+
    (stale?help('该物品已有新领退或盘点，请核实后重填数量。',true):'')+
    field('经办人',select('who',H.staff,ui.who))+
    field('备注',input('note',draft?.note??'','填写用途或差异原因','maxlength="120"'),'选填')+
    primary('register','确认'+kind)+entryReturn()+'</section>'
  return roomTitle()+'<div class="desk-grid">'+roomLedger()+form+'</div>'
}

function foodTrail(t,party){
  const g=H.catalog[ui.food],unit=g.unit
  const dest=t.destinations.find(d=>d.party===party)
  const steps=[]
  if(!dest)steps.push({id:0,html:trailStep('本日期初','中心仓 · '+g.name,t.start+unit)})
  for(const r of H.stockTrail(db,g.i)){
    if(dest&&!dest.docs.some(d=>d.code===r.code))continue
    const n=dest?-r.change:r.change
    const doc=docButton(r.code)+(r.against?' 退自 '+docButton(r.against):'')
    const sub=[r.time,r.party,r.shift,r.who,'复核 '+r.reviewer].filter(Boolean).join(' · ')
    steps.push({id:r.id,html:trailStep(r.type+' '+H.signed(n)+unit,sub,dest?'':'结余 '+r.balance+unit,
      doc+sourceDetail(r.sources)+(r.note?'<p>'+esc(r.note)+'</p>':''))})
  }
  if(dest){
    for(const s of dest.sales){
      steps.push({id:s.id,html:trailStep('销售 · '+s.dish,'#'+s.id+' · '+s.who+' · '+s.qty+' 份 × '+s.per+unit,
        '理论 '+s.used+unit,s.correctionOf?'<p>更正自 #'+s.correctionOf+' · '+esc(s.reason)+'</p>':'')})
    }
    const k=dest.lastKitchen
    if(k)steps.push({id:k.id,html:trailStep(dest.kitchen?'厨房盘存':'上次厨房盘存 · 已失效',
      '#'+k.id+' · '+k.who+' · '+k.note,'报损 '+k.waste+unit,
      '<p>期初 '+k.opening+' + 净领 '+k.issued+' − 余料 '+k.remaining+' − 报损 '+k.waste+' = 推算用量 '+k.used+unit+'</p>',
      k.waste?'marked':'')})
  }else if(t.count){
    const c=t.count
    steps.push({id:c.id,html:trailStep(t.actual===null?'仓库上次实盘 · 已失效':'仓库实盘',
      '#'+c.id+' · '+c.who,c.qty+unit,'',t.stockDiff?'marked':'')})
  }
  const summary=dest?dest.kitchen?'厨房推算用量 '+dest.kitchen.used+' − 理论 '+dest.expected+' = '+H.signed(dest.kitchenDiff)+unit:
    '厨房待盘，余料和报损待核实。':t.actual===null?'仓库待盘，暂不推算流出量。':
    '账面 '+t.now+' − 实盘 '+t.actual+' = 仓库缺口 '+H.signed(t.stockDiff)+unit
  return '<div class="trace-box"><div class="trace-heading"><b>'+esc(party||'中心仓')+' · '+g.name+'流水</b>'+
    textButton('foodProof','完整凭据'+icon('chevron',14))+'</div><ol class="steps">'+steps.sort((a,b)=>a.id-b.id).map(s=>s.html).join('')+
    '</ol><div class="trace-conclusion"><strong>'+esc(summary)+'</strong></div></div>'
}
function kitchenStock(t,g){
  const open=foodView().warehouse,unit=g.unit
  const diff=t.stockDiff
  const label=diff===null?'待盘':diff===0?'持平':(diff>0?'少 ':'多 ')+Math.abs(diff)+unit
  const tone=diff===null?'waiting':diff===0?'even':diff>0?'less':'more-than'
  const value=(name,v)=>'<div><small>'+name+'</small><b>'+(v??'—')+'</b></div>'
  const reason=t.actual===null?'仓库待盘，暂不推算流出量。':
    '仓库推算流出 '+t.consumed+' − 菜谱理论 '+t.expected+' = '+H.signed(t.diff)+unit
  return '<section class="card warehouse-box"><div class="heading"><h2>仓库收发存<small>单位 · '+unit+'</small></h2>'+
    '<div class="actions">'+reviewButton('食材')+textButton('foodProof','查凭据'+icon('chevron',15))+'</div></div>'+
    '<div class="stock-line">'+value('期初',t.start)+'<i>+</i>'+value('送货',t.received)+'<i>−</i>'+value('退货',t.sentBack)+'<i>−</i>'+
    value('净领',t.issued)+'<i>=</i>'+value('账面',t.now)+value('实盘',t.actual)+
    toggleButton('expandStock',g.i,label,tone,'stock-trace',open,g.name+'仓库')+'</div>'+
    detailBox('stock-trace',open,open?foodTrail(t):'')+
    '<div class="stock-balance"><strong>'+esc(reason)+'</strong><span>仓库缺口 '+(diff===null?'待盘':H.signed(diff))+
    '　净领偏差 '+H.signed(t.issuedDiff)+'</span></div></section>'
}

function destinationRows(t,g){
  const state=foodView()
  const query=state.query.normalize('NFKC').trim().toLowerCase()
  const items=t.destinations.map((d,k)=>({...d,k})).filter(d=>{
    if(state.filter==='waiting'&&d.kitchen)return false
    if(state.filter==='exception'&&!d.diff&&!d.kitchenDiff&&!d.kitchen?.waste)return false
    return !query||[d.party,...d.docs.map(r=>r.code),...d.sales.map(s=>s.dish),d.kitchen?.note]
      .some(v=>v&&v.normalize('NFKC').toLowerCase().includes(query))
  })
  if(!items.length)return '<div class="no-lines">'+icon('search',23)+'<p>'+
    (!t.destinations.length?'本品暂无已审领退或销售记录':!query&&state.filter==='waiting'?'本品去向均已盘存':'没有符合条件的去向')+
    '</p>'+(t.destinations.length?textButton('clearParty','清除筛选'):'')+'</div>'
  return items.map(d=>{
    const open=state.open===d.party, id='party-'+d.k
    const k=d.kitchen
    const label=d.diff===0?'领用持平':(d.diff>0?'多领 ':'少领 ')+Math.abs(d.diff)+g.unit
    const countState=k?'已盘':d.lastKitchen?'待重盘':'待盘'
    return '<article class="destination" data-party="'+esc(d.party)+'"><div class="dest-main"><div class="dest-id">'+
      '<h3>'+icon('pin',17)+esc(d.party)+'</h3><div class="order-tags">'+(d.docs.map(r=>docButton(r.code)).join('')||'无领料单')+'</div></div>'+
      '<div class="dest-amt"><small>净领</small><b>'+d.issued+'</b></div><div class="dest-amt"><small>理论</small><b>'+d.expected+'</b></div>'+
      toggleButton('expandParty',d.k,label,d.diff?'less':'even',id,open,d.party+g.name)+
      '<div class="dest-count">'+textButton('kitchenCount',k?'重新盘存':'登记盘存',d.party)+'</div></div>'+
      '<div class="dest-sales">'+(d.sales.map(s=>'<span>'+esc(s.dish)+' '+s.qty+' 份 × '+s.per+g.unit+' '+
      textButton('correctSale','更正 #'+s.id,s.id)+'</span>').join('')||'暂无销售登记')+'</div>'+
      '<div class="dest-status">'+badge(countState,k?'':'muted')+
      (k?'<span>余料 '+k.remaining+g.unit+' · 报损 '+k.waste+g.unit+' · 用量减理论 '+H.signed(d.kitchenDiff)+g.unit+'</span>':
        '<span>厨房余料、报损待核实</span>')+'</div>'+detailBox(id,open,open?foodTrail(t,d.party):'')+'</article>'
  }).join('')
}
function kitchenLedger(t,g){
  const state=foodView()
  const total=t.kitchenUsed===null?'':'<div class="kitchen-total">全部去向合计 · 厨房推算用量 '+t.kitchenUsed+
    ' − 理论 '+t.expected+' = '+H.signed(t.kitchenDiff)+g.unit+'</div>'
  return '<section class="card kitchen"><div class="heading"><h2>包厢领用与盘存</h2>'+
    '<label class="find-party">'+icon('search',16)+input('partySearch',state.query,'包厢、单号或菜品','type="search" aria-label="按包厢、单号或菜品查找"')+'</label></div>'+
    '<div class="filters">'+filterButton('partyFilter',state.filter,'all','全部',t.destinations.length)+
    filterButton('partyFilter',state.filter,'waiting','待盘',t.uncounted.length)+
    filterButton('partyFilter',state.filter,'exception','偏差或报损',t.exceptions.length)+'</div>'+
    '<div id="party-rows">'+destinationRows(t,g)+'</div>'+total+
    '<div class="ledger-key">'+icon('info',16)+'厨房推算用量 = 期初 + 净领 − 余料 − 报损。核实原单和菜谱后再判断。</div></section>'
}
function tracePage(){
  const i=ui.food,g=H.catalog[i],t=H.trace(db,i),unit=g.unit,isSale=ui.traceMode==='销售登记'
  const draft=desk.foodDrafts.get(foodKey())
  // A kitchen count or a sale changes the explanation, not warehouse stock.
  const version=Math.max(t.count?.id??0,H.stockTrail(db,i).at(-1)?.id??0)
  const stale=!isSale&&draft&&Number(draft.version)!==version
  const options=H.recipes.filter(r=>r.i===i).map(r=>[r.name,r.name+' · '+r.per+unit+'/份'])
  const pending=pendingCount()
  const form='<aside><section class="card entry quick" id="food-entry" data-key="'+foodKey()+'" data-version="'+version+'">'+
    entryHeading('食材登记',g.name+' · '+unit)+segment('traceMode',['销售登记','仓库实盘'],ui.traceMode)+
    (isSale?field('菜品与单份用量',select('dish',options,draft?.dish))+
      pair(field('包厢 / 去向',input('saleParty',draft?.party??'听雨厅')),field('销售份数',numeric('saleQty',draft?.qty??1))):
      field('剩余库存（'+unit+'）',numeric('actual',stale?'':draft?.actual??'','实盘数',999999,unit==='千克'?'0.001':'1'),'账面 '+t.now+unit)+
      (stale?help('本品已有新收发或实盘，请重新核对库存。',true):''))+
    field('经办人',input('foodWho',draft?.who??(isSale?'前台 01':'仓管 01')))+
    primary('recordFood',isSale?'确认销售登记':'确认实盘')+entryReturn()+'</section>'+
    '<div class="pending-shortcut">'+icon('receipt',19)+'<span>仓库待审核 <b>'+pending+'</b> 张</span>'+
    textButton('toReview',pending?'去审核':'查单据')+'</div></aside>'
  return kitchenTitle()+'<div class="desk-grid"><div class="food-ledger" id="ledger" tabindex="-1">'+
    kitchenStock(t,g)+kitchenLedger(t,g)+'</div>'+form+'</div>'
}

function findAction(name,value,scope=document){
  return [...scope.querySelectorAll('[data-act="'+name+'"]')].find(b=>value==null||b.dataset.val===String(value))
}
function refocus(node,scroll=false){
  if(!node)return
  node.focus({preventScroll:true})
  if(scroll)node.scrollIntoView({block:'nearest',inline:'nearest'})
}
function savePosition(){
  if(roomActive())desk.lastRoom=scrollY
  if(kitchenActive())desk.lastKitchen=scrollY
}
function showPage(m,t,restore=true){
  savePosition()
  ui.module=m;ui.tab=t;ui.limit=6
  if(desk.returnTo&&(m!==1||t!==0)){
    ui.docTerm=desk.returnTo.term
    ui.docState=desk.returnTo.state
    desk.returnTo=null
  }
  render()
  const y=roomActive()?desk.lastRoom:kitchenActive()?desk.lastKitchen:null
  window.scrollTo(0,restore?y||0:0)
  if(restore&&roomActive()&&roomView().open!==null){
    refocus(findAction('expandRoom',roomView().open)||$('#main h1'),true)
  }else if(restore&&kitchenActive()&&foodView().open!==null){
    refocus(partyRow(foodView().open)?.querySelector('.expand')||$('#partySearch'),true)
  }else refocus($('#main h1'))
}
function filterRooms(filter){
  const state=roomView()
  state.filter=filter
  const key=state.open
  if(key!==null){
    const b=H.balance(db,ui.floor,key)
    if((filter==='diff'&&!b.diff)||(filter==='missing'&&b.actual!==null))state.open=null
  }
  $('#ledger').outerHTML=roomLedger()
  refocus(filter==='diff'?$('#onlyDiff'):findAction('roomFilter',filter))
}
function filterParties(filter){
  const state=foodView(),t=H.trace(db,ui.food)
  if(filter){
    state.filter=filter
    $('.kitchen').outerHTML=kitchenLedger(t,H.catalog[ui.food])
    refocus(findAction('partyFilter',filter))
  }else{
    state.query=val('partySearch')
    $('.count-receipt')?.remove()
    $('#party-rows').innerHTML=destinationRows(t,H.catalog[ui.food])
  }
}
function partyRow(party){
  return [...document.querySelectorAll('#party-rows [data-party]')].find(row=>row.dataset.party===party)
}
function roomReceipt({floor,i,kind,qty}){
  const g=H.goods[i],b=H.floorTrail(db,floor,i)
  const status=b.actual===null?'待盘'+(b.previous?'，上盘差额 '+H.signed(b.previous.diff)+g.unit:''):
    '实盘 '+b.actual+g.unit+'，差额 '+H.signed(b.diff)+g.unit
  const info=floor+' '+g.name+' · '+kind+' '+Number(qty)+g.unit+' 已登记。账面 '+b.book+g.unit+'，'+status
  const entry=$('#room-entry')
  entry.querySelector('[data-act=register]').insertAdjacentHTML('afterend',
    '<div class="count-receipt"><span role="status">'+esc(info)+'</span>'+textButton('roomProof','查本次流水',i)+'</div>')
  entry.querySelector('.count-receipt').scrollIntoView({block:'nearest'})
}
function countReceipt(party){
  const row=partyRow(party)
  const count=H.trace(db,ui.food).destinations.find(d=>d.party===party).kitchen
  const html='<div class="count-receipt"><span role="status">'+esc(party)+' · 盘存 #'+count.id+
    ' 已保存，仓库不变</span>'+textButton('showCount','查看本次流水',party)+'</div>'
  if(row)row.querySelector('.dest-status').insertAdjacentHTML('afterend',html)
  else $('#party-rows').insertAdjacentHTML('beforebegin',html)
  refocus(findAction('showCount',party),true)
}
function toggleTrack(b){
  const key=b.dataset.act,i=+b.dataset.val
  const state=key==='expandRoom'?roomView():foodView()
  const stock=key==='expandStock'
  const opening=b.getAttribute('aria-expanded')!=='true'
  const panel=document.getElementById(b.getAttribute('aria-controls'))
  const trace=key==='expandRoom'?null:H.trace(db,ui.food)
  const entry=key==='expandParty'?trace.destinations[i].party:i
  function close(button){
    const box=document.getElementById(button.getAttribute('aria-controls'))
    // If an earlier history extends above the viewport, collapsing it can
    // move the new trigger several screens away. Preserve its visual offset
    // in the same layout pass, without a timer that could affect a later tap.
    const anchor=button!==b && (box.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)
      && box.getBoundingClientRect().top<0
    const y=anchor?b.getBoundingClientRect().top:0
    if(anchor)box.style.transition='none'
    button.setAttribute('aria-expanded','false')
    box.inert=true
    box.classList.remove('shown')
    if(anchor){
      window.scrollBy(0,b.getBoundingClientRect().top-y)
      box.style.removeProperty('transition')
    }
  }
  if(stock)state.warehouse=opening
  else state.open=opening?entry:null
  if(!opening){close(b);return}
  const other=document.querySelector('[data-act="'+key+'"][aria-expanded=true]')
  if(other&&other!==b)close(other)
  panel.querySelector('.track-clip').innerHTML=trace?foodTrail(trace,stock?undefined:entry):roomTrail(i)
  panel.inert=false
  // Measure the populated collapsed box once; reversing mid-transition
  // reuses its current height and leaves no queued animation callbacks.
  panel.getBoundingClientRect()
  panel.classList.add('shown')
  b.setAttribute('aria-expanded','true')
  const rect=b.getBoundingClientRect()
  if(rect.top<0||rect.bottom>innerHeight-104)b.scrollIntoView({block:'center'})
}
const deskActions={
  route(v){const [m,t]=v.split('-').map(Number);showPage(m,t)},
  goKitchen(){showPage(2,2)},
  backRoom(){showPage(0,0)},
  toReview(){
    desk.returnTo={term:ui.docTerm,state:ui.docState}
    ui.docTerm='';ui.docState=pendingCount()?'待审核':'全部'
    showPage(1,0,false)
    $('#docRows').closest('.card').scrollIntoView({block:'start'})
    refocus($('#docTerm'))
  },
  backKitchen(){showPage(2,2)},
  handoff(){document.querySelector('yl-handoff')?.shadowRoot.querySelector('#open').click()},
  roomFilter:filterRooms,
  partyFilter:filterParties,
  clearParty(){foodView().query='';filterParties('all')},
  showCount(party){
    if(!partyRow(party))filterParties('all')
    if(!partyRow(party))this.clearParty()
    const b=partyRow(party)?.querySelector('.expand')
    if(!b)return
    if(b.getAttribute('aria-expanded')!=='true')toggleTrack(b)
    refocus(b,true)
  },
  backLedger(){refocus($('#ledger'));$('#ledger').scrollIntoView({block:'start'})},
  focusEntry(){
    $('.quick').scrollIntoView({block:'start'})
    refocus($('#item')||$('#dish')||$('#actual'))
  }
}
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||modal.open||e.defaultPrevented||document.activeElement?.localName==='yl-handoff')return
  if(e.target.matches('input,textarea,select'))return
  const panel=e.target.closest('.track')
  const b=(panel?document.querySelector('[aria-controls="'+panel.id+'"]'):e.target.closest('.expand[aria-expanded=true]'))||
    document.querySelector('.expand[aria-expanded=true]')
  if(b){
    e.preventDefault()
    toggleTrack(b)
    refocus(b,true)
  }
})

// Review commits update only the matching row, its totals and the stock preview.
// In a pending-only view removing the last row must reveal the normal empty state.
function refreshApproval(code){
  const host=$('#docRows')
  const row=host&&findAction('reviewDoc',code,host)?.closest('tr')
  if(!row){render();return}
  const docs=H.findDocs(db,ui.docTerm,ui.docState)
  const d=docs.find(d=>d.code===code)
  const next=(row.nextElementSibling||row.previousElementSibling)?.querySelector('button')
  if(d){
    const html=document.createElement('template')
    html.innerHTML=docRows([d])
    const replacement=html.content.querySelector('tbody tr')
    row.replaceWith(replacement)
    replacement.classList.add(d.state==='已通过'?'passed-now':'rejected-now')
  }else{
    if(!docs.length)host.innerHTML=docRows([])
    else row.remove()
    refocus(next||$('#docState'))
  }
  $('#pending-count').innerHTML=badge(pendingCount()+' 张待审','plain')
  updateCounts()
  parsePreview()
  $('.history').outerHTML=history()
}
