'use strict'
const storageKey='yl-hotel:v1'
const modules=[
  ['bed','客房管理','客房工作台',[['swap','领退盘点'],['linen','布草对账'],['bill','实做计件']]],
  ['store','仓储管理','物资仓储工作台',[['receipt','送货领料'],['box','库存查询']]],
  ['meal','餐饮采购','餐饮采购工作台',[['list','六岗报菜'],['cart','采购复核'],['search','贵重食材追查']]]
]
const fresh=()=>({module:0,tab:0,floor:H.floors[0],who:H.staff[0],kind:'预领',item:0,
  wash:'送洗',batch:'',worker:H.staff[0],doc:'送货',docDrafts:{},post:0,food:6,traceMode:'销售登记',onlyDiff:false,limit:6})
let db,ui=fresh(),disk=null,memory=false,confirmAction=null,timer
const modal=$('#modal')
const val=id=>$('#'+id)?.value??''
function store(next){
  if(!memory){
    if(localStorage.getItem(storageKey)!==disk)throw new Error('其他页面已更新台账。请刷新后核对最新数据。')
    const text=JSON.stringify(next)
    try{localStorage.setItem(storageKey,text);disk=text}
    catch{throw new Error('本地保存失败，请释放浏览器存储空间并重试。本次操作未入账。')}
  }
  db=next
}
function init(){
  try{
    disk=localStorage.getItem(storageKey)
    db=disk?JSON.parse(disk):H.seed()
    if(db.version!==1||!Array.isArray(db.events))throw new Error()
    if(!disk)store(db)
  }catch{
    db=H.seed();memory=true
    $('#notice').textContent='本地存储不可用或数据格式异常。当前使用临时合成数据，关闭前请导出。'
  }
  render()
}
function alertUser(message,error=false){
  if(modal.open&&error){$('#dialog-error').textContent=message;return}
  const t=$('#toast')
  t.textContent=message;t.className=error?'visible bad':'visible'
  clearTimeout(timer);timer=setTimeout(()=>t.className='',error?6000:3200)
}
function dialog(name,html,action=null,yes='确认登记',wide=false){
  confirmAction=action
  modal.className=wide?'wide':''
  modal.innerHTML=`<div class="dialog-head"><h2 id="dialog-title">${esc(name)}</h2><button data-act="dismiss" aria-label="关闭">${icon('close',22)}</button></div>
    <div class="dialog-body">${html}</div>
    <div role="alert" id="dialog-error"></div>
    <div class="dialog-foot">${btn('dismiss',action?'取消':'关闭','outline')}${action?btn('confirm',yes,'primary','check'):''}</div>`
  if(!modal.open)modal.showModal()
  modal.querySelector('.dialog-body').scrollTop=0
}
function commit(mutator,success,after){
  const next=JSON.parse(JSON.stringify(db))
  const result=mutator(next)
  store(next)
  if(modal.open)modal.close()
  after?.(result)
  render()
  alertUser(success||result||'已保存')
}
function preview(mutator){
  return mutator(JSON.parse(JSON.stringify(db)))
}
function render(){
  const [,,heading,tabs]=modules[ui.module]
  $('#top').innerHTML=`<div class="brand">${logo}永联酒店</div>
    <nav aria-label="部门">${modules.map(([ico,label],i)=>btn('module',label,i===ui.module?'active':'',ico,i)).join('')}</nav>
    <div class="tools"><span class="synthetic">合成数据</span>${btn('reset','<span>重置示例</span>','quiet','reset').replace('<button','<button aria-label="重置示例"')}${btn('export','导出台账','outline','export')}</div>`
  $('#hero').innerHTML=`<h1>${heading}</h1><div class="subline">${icon('calendar',17)}2026年12月15日　星期二<span></span><span class="shift">${icon('sun',17)}日班</span></div>
    <nav class="tabs" aria-label="工作流程">${tabs.map(([ico,label],i)=>btn('tab',label,i===ui.tab?'active':'',ico,i)).join('')}</nav>`
  const content=[[roomPage,laundryPage,workPage],[docPage,stockPage],[foodPage,orderPage,tracePage]][ui.module][ui.tab]()
  $('#main').innerHTML=content+history()
  if(ui.module===0&&ui.tab===2)workPreview()
  if(ui.module===1&&ui.tab===0)parsePreview()
  if(ui.module===2&&ui.tab===0&&!pendingOrder())foodPreview()
}
function history(){
  const group=[['客房','布草','计件'],['仓储','仓储'],['采购','采购','食材']][ui.module][ui.tab]
  const events=db.events.filter(e=>e.area===group||(group==='仓储'&&['预领','退回'].includes(e.what))||(group==='客房'&&e.what==='审核出库'&&db.room.some(r=>r.id===e.id))).reverse()
  return card(title('history','操作记录',badge(events.length+' 条','muted')),
    table(['时间','操作','业务明细','经办人','原文 / 说明'],events.slice(0,ui.limit).map(e=>[esc(e.time),badge(e.what,'plain'),esc(e.detail),esc(e.who),e.raw?textButton('raw','查看',e.id):'—']),'events','完成登记后，记录会显示在这里')+
    (events.length>6?btn('more',ui.limit>=events.length?'收起记录':'查看更多','more') : ''),'history')
}
function floorWho(){
  return pair(field('所属楼层',select('floor',H.floors,ui.floor)),field('经办人',select('who',H.staff,ui.who)))
}
function roomPage(){
  const {floor,kind,item}=ui
  const g=H.goods[item],b=H.balance(db,floor,item)
  const cap=kind==='预领'?'中心仓可领 '+H.amount(item,H.stock(db,item).now):kind==='退回'?'最多可退 '+H.amount(item,b.limit):'当前账面 '+H.amount(item,b.book)
  const qty=kind==='预领'?10:kind==='退回'?2:b.book
  const count=kind==='盘点'
  const form=card(title('pen','物耗登记'),
    segment('kind',['预领','退回','盘点'],kind)+floorWho()+
    field('客耗品',`<div class="withProduct">${itemIcon(item)}${select('item',H.goods.map(r=>[r.i,r.name]),item)}</div>`)+
    `<div class="field amount"><label for="qty">${count?'实盘数量':kind+'数量'}<small>${cap}</small></label><div class="stepper"><button data-act="minus" aria-label="减少数量">${icon('minus')}</button>${numeric('qty',qty)}<span>${g.unit}</span><button data-act="plus" aria-label="增加数量">${icon('plus')}</button></div></div>`+
    field('备注',input('note','','填写用途或差异原因','maxlength="120"'),'选填')+
    primary('register','确认'+kind),'entry')
  const rows=H.goods.map(g=>({...g,...H.balance(db,floor,g.i)}))
  const done=rows.filter(r=>r.actual!==null).length
  const problems=rows.filter(r=>r.diff)
  const ledger=card(title('ledger','楼层物耗台账'+badge(floor,'floor'),
      btn('usage','客耗汇总','link','list'))+
    stats([['box','物品种类',rows.length,'种'],['done','已盘点',done,'/ '+rows.length,'blue'],['warn','盘点差异',problems.length,'项','orange']]),
    table(['客耗品','期初','预领','退回','账面','实盘','差异','操作'],rows.filter(r=>!ui.onlyDiff||r.diff).map(r=>{
      const approved=db.notes.some(n=>n.key==='room-'+r.current?.id)
      return [product(r),r.start,r.take,r.back,'<b>'+r.book+'</b>',r.actual??'—',signed(r.diff),
        r.diff?textButton('roomAudit',approved?'已复核':'核查',r.i):textButton('countItem',r.current?'复盘':'盘点',r.i)]
    }),'goods','本楼层暂无盘点差异')+
    `<div class="caption"><span>${icon('info',15)}差异 = 实盘 − 账面</span><label class="check"><input type="checkbox" id="onlyDiff" ${ui.onlyDiff?'checked':''}>只看差异</label></div>`,'ledger')
  return split(form,ledger)
}
function registerRoom(){
  const p={floor:ui.floor,who:ui.who,i:ui.item,kind:ui.kind,qty:val('qty'),note:val('note').trim()}
  const detail=preview(d=>H.register(d,p))
  const b=H.balance(db,p.floor,p.i),now=H.stock(db,p.i).now
  const delta=p.kind==='预领'?+p.qty:-p.qty
  dialog('确认'+p.kind,'<p class="summary">'+esc(detail)+'</p>'+
    (p.kind==='盘点'?help('本次实盘用于核对差异，账面数量保留。',+p.qty!==b.book):
      help('楼层账面 '+b.book+' → '+(b.book+delta)+'，中心仓 '+now+' → '+(now-delta)+(b.current?'。该物品需重新盘点。':'')))+
    '<p>经办人　'+esc(p.who)+'</p>'+(p.note?'<p>备注　'+esc(p.note)+'</p>':''),
    ()=>commit(d=>H.register(d,p),p.kind+'已登记',()=>{ui.onlyDiff=false}),'确认入账')
}
function usage(){
  dialog('客耗汇总',help('估算耗用 = 期初 + 预领 − 退回 − 实盘。仅按已盘点楼层计算，包含未查明损耗。负值表示盘盈。')+
    table(['物品',...H.floors,'已盘合计','覆盖楼层'],H.goods.map(g=>{
      const c=H.floors.map(f=>H.balance(db,f,g.i)).filter(r=>r.actual!==null)
      return [g.name,...H.floors.map(f=>{const r=H.balance(db,f,g.i);return r.actual===null?'待盘':-r.diff}),c.length?H.amount(g.i,H.sum(c,r=>-r.diff)):'—',c.length+' / 4']
    })),null,'',true)
}
function audit(key,subject,body){
  const existing=db.notes.find(n=>n.key===key)
  if(existing)return dialog('已复核 · '+subject,body+'<h3>'+esc(existing.who)+' 的核查说明</h3><p>'+esc(existing.note)+'</p>')
  dialog('差异核查',`<p class="summary">${esc(subject)}</p>`+body+field('复核人',input('auditor','主管 02'))+
    field('核查说明',input('auditNote','','填写原因或跟进措施','maxlength="160"'))+help('复核只记录说明，保留原账面和差异。'),
    ()=>commit(d=>H.explain(d,{key,subject,who:val('auditor'),note:val('auditNote')}),'已保存核查说明'),'确认复核')
}

function laundryPage(){
  const batches=db.laundry.map(b=>({...b,...H.batchInfo(b)})).reverse()
  const pending=batches.filter(b=>b.left)
  const chosen=pending.find(b=>b.code===ui.batch)||pending[0]
  const send=ui.wash==='送洗'
  const fields=send?floorWho()+field('洗涤厂',select('vendor',H.vendors))+
    pair(field('布草种类',select('linen',H.linen)),field('送洗件数',numeric('qty',30)))+
    help('送洗后生成独立批号。回收按批次核对，支持分批交回。')+primary('send','确认送洗'):
    !chosen?empty('暂无待回批次，请先登记送洗'):field('待回收批次',select('batch',pending.map(b=>[b.code,b.code+' · '+b.floor+' '+b.kind+' · 剩 '+b.left+' 件']),chosen.code))+
    field('验收人',select('who',H.staff,ui.who),chosen.vendor)+
    pair(field('合格件数',numeric('ok',chosen.left)),field('破损件数',numeric('damaged',0)))+
    '<label class="check"><input type="checkbox" id="short"> 将本批剩余未回件数结为短少</label>'+
    field('差异说明',input('washNote','','破损或短少时必填'))+primary('receive','确认回收')
  const total=k=>H.sum(batches,r=>r[k])
  return split(card(title('linen','布草登记'),segment('wash',['送洗','回收'],ui.wash)+fields,'entry'),
    card(title('ledger','送洗与回收对账',btn('usage','客耗汇总','link','list'))+
      stats([['linen','累计送洗',total('qty'),'件'],['history','待回收',total('left'),'件','blue'],['warn','破损与短少',total('problem'),'件','orange']]),
      table(['批次 / 洗涤厂','楼层 / 布草','送洗','合格','破损','短少','待回','状态',''],batches.map(b=>[
        textButton('batchDetail',b.code,b.code)+'<small class="block">'+b.vendor+'</small>',b.floor+' '+b.kind,b.qty,b.ok,b.damaged,b.loss,b.left,
        badge(b.state,b.left?'blue':b.problem?'amber':''),b.left?textButton('pickBatch','回收',b.code):textButton('batchDetail','明细',b.code)
      ])),'ledger'))
}
function washSubmit(send){
  const p=send?{floor:ui.floor,who:ui.who,kind:val('linen'),qty:val('qty'),vendor:val('vendor')}:
    {code:val('batch'),who:ui.who,ok:val('ok'),damaged:val('damaged'),note:val('washNote'),close:$('#short').checked}
  const apply=d=>send?H.send(d,p):H.receive(d,p)
  const detail=preview(apply)
  dialog(send?'送洗交接':'回收验收',`<p class="summary">${esc(detail)}</p><p>${send?esc(p.floor+' · '+p.kind+' '+p.qty+' 件 · '+p.vendor):esc(p.note)}</p><p>经办人　${esc(p.who)}</p>`+
    (p.close?help('本批次将结清，未回部分记为短少。',true):''),()=>commit(apply,send?'已登记送洗 '+detail:'已登记回收',id=>{ui.batch=send?id:p.code}),'确认登记')
}

function workPage(){
  const k=H.staff.indexOf(ui.worker), w=db.work.find(r=>r.who===ui.worker)
  const raw=w?.raw??(k===0?'301、302、303、305、306、307、308、310':'')
  return split(card(title('pen','实做登记'),
    field('服务员',select('worker',H.staff,ui.worker))+
    field('实际完成房号',area('rooms',raw,'例如 301 302 303，支持空格或换行',3),w?'更正当日记录':'逐间填写')+
    field('单价（元 / 间）',numeric('price',w?.rate??12,'单价',1000,'0.01'))+
    '<div id="work-result" aria-live="polite"></div>'+primary('saveWork',w?'核对并更正':'核对计件工资'),'entry'),
    card(title('bill','客房计件工资')+
      stats([['people','已登记',db.work.length,'/ 4'],['bed','实做房量',H.sum(db.work,r=>r.rooms.length),'间','blue'],['bill','应计工资',H.sum(db.work,r=>r.pay).toFixed(2),'元','orange']]),
      table(['服务员','排房','实做','加做','计件工资',''],H.staff.map((s,i)=>{
        const r=db.work.find(w=>w.who===s)
        return [s,H.plan[i].length,r?r.rooms.length:badge('待登记','muted'),r?.extra.length??'—',r?money(r.pay):'—',textButton('pickWorker',r?'核对':'登记',i)]
      }))+`<div class="inset"><h3>${ui.worker} 的排房记录</h3><div class="chips">${H.plan[k].map(n=>badge(n,'plain')).join('')}</div>${help('排房仅用于比对。实际完成的房号按人去重，同一房间当日只能计件一次。')}</div>`,'ledger'))
}
function workData(){
  return {who:ui.worker,raw:val('rooms'),rate:val('price')}
}
function workPreview(){
  const p=workData()
  try{
    const w=H.evaluateWork(db,p.who,p.raw,p.rate)
    $('#work-result').innerHTML='<div class="calc">实做 '+w.rooms.length+' 间 <b>'+money(w.pay)+'</b></div>'+
      (w.missing.length?help('未完成排房　'+w.missing.join('、')):'')+(w.extra.length?help('排房外加做　'+w.extra.join('、'),true):'')
  }catch(e){$('#work-result').innerHTML=help(e.message,true)}
}
function wage(){
  const p=workData(),w=H.evaluateWork(db,p.who,p.raw,p.rate)
  const old=db.work.find(r=>r.who===p.who)
  dialog('计件工资复核',`<p class="summary">${p.who}　${w.rooms.length} 间 × ¥${w.rate} = ${money(w.pay)}</p><p>实做房号　${esc(w.rooms.join('、'))}</p>`+
    (old?help('本次覆盖原有 '+old.rooms.length+' 间、'+money(old.pay)+' 的记录。原文保留在流水。',true):'')+
    (w.extra.length?`<label class="check"><input type="checkbox" id="extra">已核实加做房号 ${w.extra.join('、')}</label>`:''),
    ()=>commit(d=>H.saveWork(d,{...p,acceptExtra:$('#extra')?.checked}),'已按实做房量计件'),'确认计件')
}

function docPage(){
  const type=ui.doc, incoming=type==='送货'
  const draft=ui.docDrafts[type]||{}
  let seq=db.docs.filter(d=>d.type===type).length, no
  do{ no=(incoming?'SH-':'LL-')+String(++seq).padStart(3,'0') }while(db.docs.some(d=>d.code===no))
  const docs=db.docs.slice().reverse()
  return split(card(title('receipt','单据录入',textButton('dictionary','品名词典')),
    segment('doc',['送货','领料'],type)+
    pair(field('单号',input('code',draft.code??no)),field('制单人',input('maker',draft.who??'仓管 01')))+
    field(incoming?'供应商':'领用去向',input('party',draft.party??(incoming?'云湖日用品':'听雨厅'),'','list="parties"')+
      '<datalist id="parties">'+choices(incoming?['云湖日用品','湖畔水产']:['听雨厅','云水厅','厨房',...H.floors])+'</datalist>',incoming?'':'客房填 3楼 等楼层名')+
    field('粘贴单据明细',area('rawDoc',draft.raw??H.demos[type],'每行填写品名 数量 单位',5))+
    primary('submitDoc','提交审核','receipt'),'entry'),
    card(title('list','逐行解析',badge('本地规则','plain')),
      '<div id="parsed" aria-live="polite"></div>'+help('支持空格、逗号或表格粘贴。重复品名合计校验，错误行需全部修正。审核通过后更新库存。'),'parse-card'))+
    card(title('ledger','单据审核',badge(docs.filter(d=>d.state==='待审核').length+' 张待审','plain')),
      table(['单号','类型','供应商 / 去向','品种','制单人','审核人','状态','操作'],docs.map(d=>[
        esc(d.code),d.type,esc(d.party),d.items.length,esc(d.who),esc(d.reviewer)||'—',badge(d.state,d.state==='已通过'?'':d.state==='待审核'?'amber':'muted'),
        textButton('reviewDoc',d.state==='待审核'?'审核'+(d.type==='送货'?'入库':'出库'):'查看原单',d.code)
      ])),'ledger below')
}
function docData(){return {type:ui.doc,code:val('code'),who:val('maker'),party:val('party'),raw:val('rawDoc')}}
function parsePreview(){
  const d=docData(),p=H.parse(d.raw),items=H.merge(p.valid)
  let error=''
  try{H.validateStock(db,{...d,items})}catch(e){error=e.message}
  $('#parsed').innerHTML=table(['行号','原行','标准品名','数量','解析结果'],p.lines.filter(l=>l.source.trim()).map(r=>[
    r.line,'<span class="original">'+esc(r.source)+'</span>',H.catalog[r.i]?.name||'—',r.qty?H.amount(r.i,r.qty):'—',
    r.error?'<span class="error">'+esc(r.error)+'</span>':r.skip?badge(r.skip,'muted'):badge('已识别')
  ]),'','请粘贴送货单或领料单')+
    '<div class="inset"><h3>预计'+(d.type==='送货'?'入库':'出库')+'　'+items.length+' 种</h3><div class="chips">'+items.map(p=>{
      const n=H.stock(db,p.i).now, next=H.round(n+(d.type==='送货'?1:-1)*p.qty)
      return badge(H.catalog[p.i].name+'　'+n+' → '+H.amount(p.i,next),next<0?'amber':'plain')
    }).join('')+'</div></div>'+(error?help(error,true):'')
}
function submitDoc(){
  const p=docData()
  preview(d=>H.submitDoc(d,p))
  dialog('提交'+p.type+'单',`<p class="summary">${esc(p.code)}　${esc(p.party)}</p><pre>${esc(p.raw)}</pre>`+
    help('提交后进入下方审核列表，待审单不占用库存。'),
    ()=>commit(d=>H.submitDoc(d,p),'已提交，下方可审核',()=>{
      delete ui.docDrafts[p.type]
      setTimeout(()=>$('.below')?.scrollIntoView({block:'start'}),0)
    }),'提交审核')
}
function reviewFields(who,label,reason){
  return pair(field(label,input('reviewer',who)),field('处理意见',select('verdict',[['yes','通过'],['no',reason]])))+
    field('说明',input('why','',reason+'或调整时必填','maxlength="120"'))
}
function reviewData(code){
  return {code,who:val('reviewer'),pass:val('verdict')==='yes',reason:val('why')}
}
function docReview(code){
  const d=db.docs.find(d=>d.code===code),pending=d.state==='待审核',incoming=d.type==='送货'
  let error=''
  if(pending)try{H.validateStock(db,d)}catch(e){error=e.message}
  dialog('单据'+(pending?'审核':'明细')+' · '+code,`<p class="summary">${d.type}　${esc(d.party)}　${badge(d.state,'plain')}</p><p>制单人　${esc(d.who)}</p>`+
    table(['物品','单据合计','来源行',...(pending?['现存','通过后']:[])],d.items.map(p=>{
      const now=H.stock(db,p.i).now
      return [H.catalog[p.i].name,H.amount(p.i,p.qty),p.sources.map(s=>s.line).join(', '),...(pending?[now,H.round(now+(incoming?1:-1)*p.qty)]:[])]
    }))+ '<h3>原单</h3><pre>'+esc(d.raw)+'</pre>'+(error?help(error,true):'')+
    (pending?reviewFields('主管 02','审核人','驳回')+(H.floors.includes(d.party)&&!incoming?help('审核出库后同步计入该楼层的预领。'):''):
     '<p>审核人　'+esc(d.reviewer)+'　'+esc(d.reason)+'</p>'),
    pending?()=>commit(next=>H.reviewDoc(next,reviewData(code))):null,'确认审核',true)
}
function stockRows(filter=''){
  return table(['物品','单位','期初','累计入库','累计出库','当前库存','业务类别'],H.catalog.filter(g=>[g.name,...g.alias].some(s=>s.includes(filter.trim()))).map(g=>{
    const s=H.stock(db,g.i)
    return [g.name,g.unit,s.start,s.into,s.out,'<b>'+s.now+'</b>',g.i<6?badge('客耗品','blue'):g.i<9?textButton('pickFood','贵重食材追查',g.i):badge('厨房食材','plain')]
  }),'','未找到该品名，请尝试标准名称')
}
function stockPage(){
  return card(title('box','中心仓库存',input('search','','搜索品名或别名','type="search" aria-label="搜索品名或别名"'))+
    help('当前库存 = 期初 + 已审送货 + 客房退回 − 已审领料 − 客房直接预领。楼层领料只扣一次。'),
    '<div id="stockRows">'+stockRows()+'</div>','ledger')
}
function dictionary(){
  dialog('品名与单位词典',help('仅匹配下列标准名称和别名。公斤、kg 统一为千克，最多三位小数。其余单位须为整数。')+
    table(['标准名','单位','可识别别名'],H.catalog.filter(g=>ui.module!==2||g.i>=6).map(g=>[g.name,g.unit,g.alias.join('、')])),null,'',true)
}

const pendingOrder=()=>db.orders.find(o=>o.state==='待复核')
function foodPage(){
  const o=pendingOrder()
  if(o)return card(title('cart','六岗报菜已提交',badge('待复核','amber')),
    '<p>'+o.code+'　'+esc(o.who)+' 已汇总 '+o.items.length+' 种食材。复核通过后可录入下一批，退回则恢复六岗原文。</p>'+btn('tab','前往采购复核','primary','cart',1)+sources(o),'entry')
  return split(card(title('pen','岗位报菜',textButton('dictionary','食材词典')),
    '<div class="posts">'+H.posts.map((p,i)=>btn('post',p+'<i id="post'+i+'"></i>',i===ui.post?'active':'','',i)).join('')+'</div>'+
    field(H.posts[ui.post]+'岗原文',area('rawFood',db.reports[ui.post],'每行填写食材 数量 单位',5),'自动保存')+
    '<div class="actions between">'+textButton('none','本岗无需求')+textButton('demoFood','载入六岗示例')+'</div>'+
    help('同岗同品同量只计首行。不同岗位的需求相加，别名按词典合并。')+
    primary('queue','提交采购复核','cart'),'entry'),
    card(title('list','六岗汇总',badge('本地规则','plain')),'<div id="foodPreview" aria-live="polite"></div>','ledger'))
}
function foodPreview(){
  const data=H.combine(db.reports)
  H.posts.forEach((p,i)=>$('#post'+i).className=data.errors.some(e=>e.post===p)?'issue':db.reports[i].trim()?'ready':'')
  $('#foodPreview').innerHTML=`<div class="rollup">已填 <b>${6-data.missing.length} / 6</b> 岗　合并 <b>${data.items.length}</b> 种　去重 <b>${data.duplicates.length}</b> 行</div>`+
    (data.missing.length?help('未填岗位　'+data.missing.join('、'),true):'')+
    data.errors.map(r=>help(r.post+'第 '+r.line+' 行　'+r.error,true)).join('')+
    (data.duplicates.length?help(data.duplicates.map(r=>r.post+'第 '+r.line+' 行「'+r.source+'」').join('、')+' 与同岗需求重复，已排除，请核实。',true):'')+
    table(['标准食材','需求合计','岗位与原行','来源'],data.items.map(p=>[H.catalog[p.i].name,'<b>'+H.amount(p.i,p.qty)+'</b>',
      p.sources.map(s=>badge(s.post+' #'+s.line+' '+(s.duplicate?'重复':s.qty),s.duplicate?'amber':'plain')).join(' '),textButton('foodSource','原文',p.i)]),'','暂无需求，请填写左侧原文')
}
function sources(o){
  return '<details><summary>查看六岗原文</summary>'+H.posts.map((p,i)=>'<h3>'+p+'</h3><pre>'+esc(o.reports[i])+'</pre>').join('')+'</details>'
}
function queue(){
  const c=H.combine(db.reports)
  preview(d=>H.queue(d,{who:'汇总 01',confirmDuplicates:true}))
  dialog('提交采购复核','<p class="summary">6 岗共 '+c.items.length+' 种食材</p>'+
    field('汇总人',input('collector','汇总 01'))+
    (c.duplicates.length?help(c.duplicates.map(r=>r.post+' #'+r.line+' '+r.source).join('、'),true)+
    '<label class="check"><input type="checkbox" id="dup">确认以上同岗重复行不再计入需求</label>':'')+
    sources(db),()=>commit(d=>H.queue(d,{who:val('collector'),confirmDuplicates:$('#dup')?.checked}),'已生成待复核清单',()=>{ui.tab=1;window.scrollTo(0,0)}),'确认提交')
}
function orderPage(){
  const o=pendingOrder()
  const active=o?card(title('cart','复核 '+o.code,badge('汇总人 '+o.who,'plain')),
    help('请按现存量与备货需要核定采购量，默认等于需求。核准 0 表示本次不采购该项。')+
    table(['食材','单位','岗位来源','合并需求','在库','核准采购量'],o.items.map(p=>{
      const g=H.catalog[p.i]
      return [g.name,g.unit,p.sources.filter(r=>!r.duplicate).map(r=>r.post+' '+r.qty).join('、'),p.qty,H.stock(db,p.i).now,
        numeric('buy'+p.i,p.qty,'数量',999999,g.unit==='千克'?'0.001':'1').replace('<input','<input aria-label="'+g.name+'核准采购量"')]
    }),'order')+sources(o)+btn('orderReview','复核并交采购','primary','done',o.code),'entry')
    :card(title('cart','采购复核'),'<div class="caption"><span>暂无待复核清单</span>'+btn('tab','前往六岗报菜','primary','list',0)+'</div>','entry')
  const done=db.orders.filter(o=>o.state!=='待复核').reverse()
  return active+card(title('ledger','采购记录'),table(['单号','品种','汇总人','复核人','状态','详情','导出'],done.map(o=>[
    o.code,o.items.length,esc(o.who),esc(o.reviewer),badge(o.state,o.state==='已退回'?'amber':''),textButton('viewOrder','查看',o.code),o.state==='已交采购'?textButton('exportOrder','采购单 CSV',o.code):'—'
  ]),'','通过或退回后显示记录'),'ledger below')
}
function orderReview(code,read=false){
  const o=db.orders.find(o=>o.code===code)
  const quantities=Object.fromEntries(o.items.map(p=>[p.i,read?p.buy:val('buy'+p.i)]))
  dialog('采购单 '+code,table(['食材','合并需求','核准采购'],o.items.map(p=>[H.catalog[p.i].name,H.amount(p.i,p.qty),esc(quantities[p.i])||'—']))+
    sources(o)+(read?'<p>'+esc(o.reviewer)+'　'+esc(o.reason)+'</p>':
      reviewFields('复核 02','复核人','退回')+help('复核通过只生成本地采购单。采购单不会自动发送，也不会增加库存。')),
    read?null:()=>commit(d=>H.reviewOrder(d,{...reviewData(code),quantities}),'',r=>{if(r.includes('已退回'))ui.tab=0;window.scrollTo(0,0)}),'确认复核',true)
}

function tracePage(){
  const i=ui.food,t=H.trace(db,i),unit=H.catalog[i].unit,isSale=ui.traceMode==='销售登记'
  const count=t.actual===null?'待盘':t.actual
  const done=db.notes.some(n=>n.key===t.key)
  const options=H.recipes.filter(r=>r.i===i).map(r=>[r.name,r.name+' · '+r.per+unit+'/份'])
  return split(card(title('search','食材核查'),
    field('贵重食材',select('food',H.valuable.map(g=>[g.i,g.name]),i))+
    segment('traceMode',['销售登记','仓库实盘'],ui.traceMode)+
    (isSale?field('菜品与单份用量',select('dish',options))+
      pair(field('包厢 / 去向',input('saleParty','听雨厅')),field('销售份数',numeric('saleQty',1))):
      field('剩余库存（'+unit+'）',numeric('actual',t.now,'实盘数',999999,unit==='千克'?'0.001':'1'),'账面 '+t.now+unit))+
    field('经办人',input('foodWho',isSale?'前台 01':'仓管 01'))+
    primary('recordFood',isSale?'确认销售登记':'确认实盘'),'entry'),
    card(title('ledger',H.catalog[i].name+'去向追查',btn('foodAudit',done?'查看复核':'核查说明','link','pen'))+
      stats([['box','推算耗用',t.consumed??'—',unit],['meal','菜谱理论',t.expected,unit,'blue'],['warn','总差异',t.diff===null?'待盘':H.signed(t.diff),unit,'orange']]),
      '<div class="inset trace"><h3>仓库收发存（'+unit+'）</h3><p>期初 '+t.start+'　入库 '+t.into+'　领出 '+t.out+'　账面 '+t.now+'　实盘 '+count+'</p>'+
      t.incoming.map(d=>textButton('reviewDoc',esc(d.code)+' '+esc(d.party)+' +'+d.qty+unit,d.code)).join('　')+
      (t.actual===null?help('已审出入库变动后需重新盘点，暂不推算总差异。',true):
        help('仓库缺口 '+H.signed(t.stockDiff)+unit+'（账面 − 实盘）与领用偏差 '+H.signed(t.issuedDiff)+unit+'（领出 − 理论）合计 '+H.signed(t.diff)+unit+'。',!!(t.stockDiff||t.issuedDiff)))+'</div>'+
      table(['包厢 / 去向','领料单','领出','菜谱 × 销量','理论','领用偏差'],t.destinations.map(d=>[esc(d.party),
        d.docs.map(p=>textButton('reviewDoc',esc(p.code),p.code)).join('<br>')||'—',d.issued,
        d.sales.map(s=>esc(s.dish)+' '+s.per+' × '+s.qty).join('<br>')||'无销量',d.expected,signed(d.diff)]))+
      '<div class="inset">'+help('按去向名称精确匹配。推算耗用 = 期初 + 审核入库 − 实盘。差异只用于提示抽查，未推断具体原因。')+'</div>','ledger'))
}
function recordFood(){
  const isSale=ui.traceMode==='销售登记'
  const p={i:ui.food,qty:val(isSale?'saleQty':'actual'),dish:val('dish'),party:val('saleParty'),who:val('foodWho')}
  const apply=d=>isSale?H.sale(d,p):H.countFood(d,p)
  const detail=preview(d=>{apply(d);return d.events.at(-1).detail})
  dialog(ui.traceMode,'<p class="summary">'+esc(detail)+'</p>'+help('登记后将重新计算贵重食材差异。'),()=>commit(apply,'差异已重新计算'),'确认登记')
}

function download(filename,body,json=false){
  const blob=new Blob([body],{type:json?'application/json;charset=utf-8':'text/csv;charset=utf-8'})
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download='永联酒店-合成数据-'+H.day+'-'+filename
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function saveDraft(value){
  store({...db,reports:db.reports.map((s,k)=>ui.post===k?value:s)})
  foodPreview()
}
const acts={
  module(v){ui.module=+v;ui.tab=0;ui.limit=6;render();window.scrollTo(0,0)},
  tab(v){ui.tab=+v;ui.limit=6;render();window.scrollTo(0,0)},
  more(){ui.limit=ui.limit===6?1000000:6;$('.history').outerHTML=history()},
  reset(){dialog('重置示例',help('将清除本页面的登记、草稿和复核记录，恢复全部三部门合成数据。请先导出需要保留的内容。',true),
    ()=>{store(H.seed());ui=fresh();modal.close();render();alertUser('已恢复合成数据')},'确认重置')},
  dismiss(){modal.close()},
  confirm(){confirmAction?.()},
  export(){dialog('导出台账','<p>合成数据　2026年12月15日　'+db.events.length+' 条流水</p>'+
    primary('csv','综合台账 CSV','export')+btn('json','完整快照 JSON','outline full','export')+
    help('包含赛题原文、原始行和审核记录。CSV 可用表格软件打开，JSON 保留完整数据结构。'))},
  csv(){download('综合台账.csv',H.csv(H.report(db)));modal.close()},
  json(){download('完整快照.json',JSON.stringify({source:'合成演示数据',topics:H.topics,catalog:H.catalog,recipes:H.recipes,plan:H.plan,floors:H.floors,opening:H.floors.map(f=>H.goods.map(g=>H.balance(db,f,g.i).start)),posts:H.posts,db},null,2),true);modal.close()},
  topics(){dialog('赛题原文',H.topics.map(([n,sector,title,body])=>'<h3>Excel 第 '+n+' 行　'+sector+'</h3><p class="original">'+esc(title)+'</p><pre>'+esc(body)+'</pre>').join(''),null,'',true)},
  help(){dialog('计算规则与边界',`<h3>客房领退与盘点</h3><p>账面 = 期初 + 预领 − 退回。每项取最后一次盘点，发生领退后需重盘。可退量同时受账面与上次实盘后推算余量约束。估算耗用包含损耗。</p>
    <h3>布草与计件</h3><p>送洗 = 合格 + 破损 + 短少 + 待回。按批次结清。工资只计实际登记的房间，每日每房只计一次，排房数仅供核对。</p>
    <h3>物资与采购</h3><p>品名用本地词典精确匹配。领料按合并数量做库存校验，审核后出入库。六岗报菜对同岗同品同量只计首行，需人工确认。不同岗位直接累加。贵重食材用销售份数乘配方核对领用，包厢名称须一致。</p>
    <h3>演示边界</h3><p>所有示例均为合成数据，固定在单个营业日。只处理粘贴的文本，未接入 OCR、外部模型、酒店或供应商系统。审核人按姓名区分，无登录与权限验证。数据仅在当前浏览器本地保存。</p>`,null,'',true)},
  raw(v){const e=db.events.find(e=>e.id===+v);dialog(e.what+' · '+e.time,'<p>'+esc(e.detail)+'</p><pre>'+esc(e.raw)+'</pre>')},
  plus(){$('#qty').stepUp()},minus(){$('#qty').stepDown()},
  register:registerRoom,usage,
  countItem(v){ui.item=+v;ui.kind='盘点';render();$('#qty').focus();$('#qty').select()},
  roomAudit(v){
    const i=+v,b=H.balance(db,ui.floor,i)
    audit('room-'+b.current.id,ui.floor+' '+H.catalog[i].name+'　差异 '+H.signed(b.diff)+H.catalog[i].unit,
      '<p>期初 '+b.start+'　预领 '+b.take+'　退回 '+b.back+'　账面 '+b.book+'　实盘 '+b.actual+'</p><p>盘点人　'+esc(b.current.who)+'　'+esc(b.current.note)+'</p>')
  },
  send(){washSubmit(true)},receive(){washSubmit(false)},
  pickBatch(v){ui.wash='回收';ui.batch=v;render();$('#ok').focus()},
  batchDetail(v){
    const b=db.laundry.find(b=>b.code===v)
    dialog('批次 '+v,`<p>${b.vendor}　${b.floor}　${b.kind}　送洗 ${b.qty} 件　短少 ${b.loss} 件</p>`+table(['验收人','合格','破损','说明'],b.returns.map(r=>[esc(r.who),r.ok,r.damaged,esc(r.note)||'—']),'','尚未交回'))
  },
  saveWork:wage,pickWorker(v){ui.worker=H.staff[+v];render();$('#rooms').focus()},
  dictionary,submitDoc,reviewDoc:docReview,
  post(v){ui.post=+v;render()},
  none(){$('#rawFood').value='无需求';saveDraft('无需求')},
  demoFood(){dialog('载入六岗示例',help('将覆盖当前六岗报菜草稿，已复核清单不受影响。',true),
    ()=>commit(d=>{d.reports=[...H.demos.报菜]},'示例已载入'),'载入示例')},
  foodSource(v){
    const p=H.combine(db.reports).items.find(p=>p.i===+v)
    dialog(H.catalog[p.i].name+' · 来源行',table(['岗位','行号','原文','处理'],p.sources.map(r=>[r.post,r.line,esc(r.source),r.duplicate?badge('去重','amber'):badge('计入')])))
  },
  queue,orderReview,viewOrder(v){orderReview(v,true)},exportOrder(v){download(v+'.csv',H.csv(H.purchaseRows(db.orders.find(o=>o.code===v))))},
  pickFood(v){ui.module=2;ui.tab=2;ui.food=+v;render();window.scrollTo(0,0)},
  recordFood,
  foodAudit(){
    const t=H.trace(db,ui.food),g=H.catalog[ui.food]
    audit(t.key,g.name+'　总差异 '+(t.diff===null?'待盘':H.signed(t.diff)+g.unit),
      '<p>仓库缺口 '+(t.stockDiff===null?'待盘':H.signed(t.stockDiff))+'　领用偏差 '+H.signed(t.issuedDiff)+'</p>'+
      table(['去向','领出','理论','差异'],t.destinations.map(d=>[esc(d.party),d.issued,d.expected,H.signed(d.diff)])))
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]')
  if(!b)return
  const {act,val:v}=b.dataset
  try{
    if(['kind','wash','doc','traceMode'].includes(act)){ui[act]=v;render()}
    else acts[act](v)
  }catch(err){alertUser(err.message,true)}
})
document.addEventListener('change',({target:t})=>{
  if(['floor','who','item','batch','worker','food'].includes(t.id)){
    ui[t.id]=['item','food'].includes(t.id)?+t.value:t.value
    if(t.id==='who')return
    if(t.id==='floor'){ui.who=H.staff[H.floors.indexOf(t.value)];ui.onlyDiff=false}
    render()
  }
  if(t.id==='onlyDiff'){
    ui.onlyDiff=t.checked
    const qty=val('qty'),note=val('note')
    render();$('#qty').value=qty;$('#note').value=note
  }
})
document.addEventListener('input',({target:t})=>{
  try{
    if(['rooms','price'].includes(t.id))workPreview()
    if(['code','maker','party','rawDoc'].includes(t.id)){
      ui.docDrafts[ui.doc]=docData()
      parsePreview()
    }
    if(t.id==='rawFood')saveDraft(t.value)
    if(t.id==='search')$('#stockRows').innerHTML=stockRows(t.value)
  }catch(err){alertUser(err.message,true)}
})
window.addEventListener('storage',e=>{
  if(e.key===storageKey&&e.newValue!==disk)$('#notice').textContent='其他页面已更新数据。请刷新后继续登记。'
})
init()
