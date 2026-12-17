'use strict'
const inDrill=new URLSearchParams(location.search).get('return-drill')==='1'
const storageKey=inDrill?'yl-hotel:transfer-rehearsal:v1':'yl-hotel:v1'
const ledgerStorage=()=>inDrill?sessionStorage:localStorage
const starter=()=>inDrill?transferView.sample():H.seed()
const modules=[
  ['bed','客房管理','客房工作台',[['swap','领退盘点'],['linen','布草对账'],['bill','实做计件']]],
  ['store','仓储管理','物资仓储工作台',[['receipt','送货领料'],['box','库存查询'],['join','差异试算'],['swap','退料交接']]],
  ['meal','餐饮采购','餐饮采购工作台',[['list','六岗报菜'],['cart','采购复核'],['search','贵重食材追查']]]
]
const fresh=()=>({module:0,tab:0,floor:H.floors[0],who:H.staff[0],kind:'预领',item:0,
  wash:'送洗',batch:'',worker:H.staff[0],doc:'送货',docTerm:'',docState:'全部',post:0,food:6,traceMode:'销售登记',limit:6})
let db,ui=fresh(),disk=null,memory=false,confirmAction=null,timer
let draftDirty=false,stale=false
const modal=$('#modal')
let modalOrigin=null
const val=id=>$('#'+id)?.value??''
function storageWarning(){
  if(memory)return '本地存储不可用或数据格式异常。当前使用临时合成数据，关闭前请导出。'
  if(stale)return '其他页面已更新台账。当前页是旧版本，请先导出本页草稿，再刷新核对，不会覆盖新存档。'
  if(draftDirty)return '草稿仅保留在本页，尚未写入本机。请先导出或释放存储空间后重试，关闭或刷新会丢失修改。'
  return ''
}
function showStorage(){
  const msg=storageWarning()
  $('#notice').innerHTML=esc(msg)+(msg?' '+textButton('json','下载本页快照'):'')+
    (draftDirty&&!stale?' '+textButton('retrySave','重试保存'):'')
}
// A failed draft save keeps the newest inputs in memory. Business commits
// still replace the ledger only after the complete next state is durable.
function store(next,draft=false){
  if(!memory)try{
    if(ledgerStorage().getItem(storageKey)!==disk)stale=true
    if(stale)throw new Error('旧版本')
    const text=JSON.stringify(next)
    ledgerStorage().setItem(storageKey,text)
    disk=text
    draftDirty=false
  }catch{
    if(!draft){
      showStorage()
      throw new Error(stale?storageWarning():'本地保存失败，请释放浏览器存储空间并重试。本次操作未入账。')
    }
    draftDirty=true
  }
  db=next
  showStorage()
}
function init(){
  if(inDrill){ui.module=1;ui.tab=3}
  try{
    disk=ledgerStorage().getItem(storageKey)
    db=disk?JSON.parse(disk):starter()
    if(db.version!==1||db.day!==H.day||!Number.isSafeInteger(db.seq)||
      !['room','laundry','work','docs','reports','orders','sales','counts','events','notes'].every(k=>Array.isArray(db[k]))||
      db.reports.length!==H.posts.length||!db.reports.every(v=>typeof v==='string'))throw new Error()
    if(!disk)store(db)
    render()
    H.handoffRows(db)
  }catch{
    db=starter();memory=true
    showStorage()
    render()
  }
}
function alertUser(message,error=false){
  if(modal.open&&error){$('#dialog-error').textContent=message;return}
  const t=$('#toast')
  t.textContent=message;t.className=error?'visible bad':'visible'
  clearTimeout(timer);timer=setTimeout(()=>t.className='',error?6000:3200)
}
function focusInvalid(id){
  const field=$('#'+id)
  field.setAttribute('aria-invalid','true')
  field.setAttribute('aria-describedby','dialog-error')
  field.focus()
}
function dialog(name,html,action=null,yes='确认登记',wide=false){
  if(!modal.open)modalOrigin=document.activeElement
  confirmAction=action
  modal.className=wide?'wide':''
  modal.innerHTML=`<div class="dialog-head"><h2 id="dialog-title">${esc(name)}</h2><button data-act="dismiss" aria-label="关闭">${icon('close',22)}</button></div>
    <div class="dialog-body">${html}</div>
    <div role="alert" id="dialog-error"></div>
    <div class="dialog-foot">${btn('dismiss',action?'取消':'关闭','outline')}${action?btn('confirm',yes,'primary','check'):''}</div>`
  if(!modal.open)modal.showModal()
  modal.querySelector('.dialog-body').scrollTop=0
}
function commit(mutator,success,after,refresh=render){
  const origin=modal.open&&modalOrigin
  const view=$('#top').dataset.view
  const next=JSON.parse(JSON.stringify(db))
  const result=mutator(next)
  store(next)
  if(modal.open)modal.close()
  after?.(result)
  refresh(result)
  if(origin&&view===$('#top').dataset.view&&!origin.isConnected&&!modal.open){
    const target=origin.dataset.act&&findAction(origin.dataset.act,origin.dataset.val)
    if(target||document.activeElement===document.body)refocus(target||$('#ledger')||$('#main h1'))
  }
  if(typeof success==='function')success(result)
  else alertUser(success||result||'已保存')
}
function preview(mutator){
  return mutator(JSON.parse(JSON.stringify(db)))
}
function clearEntryError(){
  const field=$('.quick [aria-describedby="entry-error"]')
  if(field){
    field.removeAttribute('aria-invalid')
    field.removeAttribute('aria-describedby')
  }
  $('#entry-error')?.remove()
}
function entryPreview(id,mutator,count=false){
  clearEntryError()
  try{return preview(mutator)}
  catch(e){
    const field=$('#'+id)
    const error=document.createElement('small')
    error.id='entry-error'
    error.setAttribute('role','alert')
    error.textContent=count&&!field.value&&!field.validity.badInput?
      '实盘未填。确实没有请填 0，尚未清点请暂缓登记。':e.message
    field.closest('.field').append(error)
    field.setAttribute('aria-invalid','true')
    field.setAttribute('aria-describedby',error.id)
    field.focus()
    error.scrollIntoView({block:'nearest'})
    return null
  }
}
function render(){
  renderShell()
  if(ui.module===1&&ui.tab===3){
    $('#main').innerHTML=transferView.page()
    return
  }
  if(ui.module===1&&ui.tab===2){
    $('#main').innerHTML=trialView.page()
    return
  }
  const content=[[roomPage,laundryPage,workPage],[docPage,stockPage],[foodPage,orderPage,tracePage]][ui.module][ui.tab]()
  $('#main').innerHTML=(roomActive()||kitchenActive()?'':officeTitle())+content+history()
  if(ui.module===0&&ui.tab===2)workPreview()
  if(ui.module===1&&ui.tab===0)parsePreview()
  if(ui.module===2&&ui.tab===0&&!pendingOrder())foodPreview()
}
function history(){
  const group=[['客房','布草','计件'],['仓储','仓储'],['采购','采购','食材']][ui.module][ui.tab]
  const events=db.events.filter(e=>e.area===group||(group==='仓储'&&['预领','退回'].includes(e.what))||
    (group==='客房'&&e.area==='仓储'&&db.room.some(r=>r.id===e.id))).reverse()
  return card(title('history','操作记录',badge(events.length+' 条','muted')),
    table(['时间','操作','业务明细','经办人','原文 / 说明'],events.slice(0,ui.limit).map(e=>[esc(e.time),badge(e.what,'plain'),esc(e.detail),esc(e.who),e.raw?textButton('raw','查看',e.id):'—']),'events','完成登记后，记录会显示在这里')+
    (events.length>6?btn('more',ui.limit>=events.length?'收起记录':'查看更多','more') : ''),'history')
}
function floorWho(){
  return pair(field('所属楼层',select('floor',H.floors,ui.floor)),field('经办人',select('who',H.staff,ui.who)))
}
function floorSheet(){
  const floor=ui.floor,draft=db.floorDrafts?.[floor]
  const rows=H.sheetRows(db,floor)
  dialog(floor+' · 整层盘点',
    help('只填已清点的物品。留空保留原状态，确实没有填 0。草稿按楼层暂存。')+
    '<div class="sheet-grid">'+rows.map(r=>'<label class="sheet-entry"><span><b>'+r.name+'（'+r.unit+'）</b>'+
      '<small>账面 '+r.book+' · '+(r.actual===null?'待盘':'上盘 '+r.actual)+'</small></span>'+
      input('sheetQty'+r.i,r.value,'未盘留空','inputmode="numeric" data-sheet="'+r.i+'"')+
      '<output id="sheetFlag'+r.i+'" class="error">'+(r.changed?'须重盘':'')+'</output></label>').join('')+'</div>'+
    pair(field('盘点人',select('sheetWho',H.staff,draft?.who??ui.who)),field('交班备注',input('sheetNote',draft?.note??'','','maxlength="100"')))+
    '<small id="sheetStatus"></small>',()=>{
      const s=H.prepareSheet(db,floor)
      dialog('确认整层盘点 · '+s.code,'<p class="summary">'+s.floor+' · '+esc(s.who)+' · 已填 '+s.entries.length+' 项</p>'+
        s.entries.map(r=>proofLine(H.catalog[r.i].name,'差异 '+H.signed(r.diff),'<p>账面 '+r.book+'　实盘 '+H.amount(r.i,r.qty)+'</p>')).join('')+
        help('未填的 '+(H.goods.length-s.entries.length)+' 项保留原状态。本次不改变账面和中心仓。')+
        (s.note?'<p>'+esc(s.note)+'</p>':'')+textButton('floorSheet','返回修改'),
        ()=>commit(d=>H.countFloor(d,floor),'',()=>{ui.who=s.who}),'确认登记')
    },'核对本层')
  function updateStatus(){
    $('#sheetStatus').textContent=storageWarning()||'已填 '+H.sheetRows(db,floor).filter(r=>r.value!=='').length+' / '+H.goods.length+' 项 · 未提交'
  }
  updateStatus()
  for(const el of modal.querySelectorAll('input,select'))el.oninput=()=>{
    const lines={...db.floorDrafts?.[floor]?.lines}
    if(el.dataset.sheet!=null){
      const i=+el.dataset.sheet
      if(el.value.trim())lines[i]={value:el.value,version:H.sheetVersion(db,floor,i)}
      else delete lines[i]
      $('#sheetFlag'+i).textContent=''
    }
    const floorDrafts={...db.floorDrafts,[floor]:{lines,who:val('sheetWho'),note:val('sheetNote')}}
    if(!Object.keys(lines).length&&!val('sheetNote').trim()&&val('sheetWho')===ui.who)delete floorDrafts[floor]
    store({...db,floorDrafts},true)
    const trigger=$('#main [data-act=floorSheet]')
    trigger.textContent=floorDrafts[floor]?'继续整层盘点':'整层盘点'
    updateStatus()
  }
}
function registerRoom(){
  const p={floor:ui.floor,who:ui.who,i:ui.item,kind:ui.kind,qty:val('qty'),note:val('note').trim()}
  const detail=entryPreview('qty',d=>H.register(d,p),p.kind==='盘点')
  if(detail===null)return
  const b=H.balance(db,p.floor,p.i),now=H.stock(db,p.i).now
  const delta=p.kind==='预领'?+p.qty:-p.qty
  dialog('确认'+p.kind,'<p class="summary">'+esc(detail)+'</p>'+
    (p.kind==='盘点'?help('本次实盘用于核对差异，账面数量保留。',+p.qty!==b.book):
      help('楼层账面 '+b.book+' → '+(b.book+delta)+'，中心仓 '+now+' → '+(now-delta)+(b.current?'。该物品需重新盘点。':'')))+
    '<p>经办人　'+esc(p.who)+'</p>'+(p.note?'<p>备注　'+esc(p.note)+'</p>':''),
    ()=>commit(d=>H.register(d,p),()=>roomReceipt(p),()=>desk.roomDrafts.delete(roomKey())),p.kind==='盘点'?'保存实盘':'确认入账')
}
function usage(){
  dialog('客耗汇总',help('估算耗用 = 期初 + 预领 − 退回 − 实盘。仅按已盘点楼层计算，包含未查明损耗。负值表示盘盈。')+
    table(['物品',...H.floors,'已盘合计','覆盖楼层'],H.goods.map(g=>{
      const c=H.floors.map(f=>H.balance(db,f,g.i)).filter(r=>r.actual!==null)
      return [g.name,...H.floors.map(f=>{const r=H.balance(db,f,g.i);return r.actual===null?'待盘':-r.diff}),c.length?H.amount(g.i,H.sum(c,r=>-r.diff)):'—',c.length+' / 4']
    })),null,'',true)
}
function reviewButton(area){
  const rows=H.reviewHistory(db,area)
  if(!rows.length)return ''
  const n=rows.filter(r=>r.status==='待跟进').length
  return textButton('reviewLog','复核记录'+(n?' ('+n+')':''),area)
}
function reviewLog(area){
  const entries=H.reviewHistory(db,area)
  dialog(area+' · 复核记录',help('按原始凭据分别追记。括号内为待跟进数，盘平后旧问题仍需单独核实。')+
    entries.map(n=>proofLine(n.subject,n.status,
      '<p>'+esc([n.owner,n.note,n.proof].filter(Boolean).join(' · '))+'</p>'+
      '<div class="actions">'+textButton('continueReview','查看与追记',n.key)+'</div>')).join(''))
}
function audit(key,subject,body=''){
  const existing=H.latestReview(db,key)
  const owner=key.startsWith('room-')?'客房主管':'厨师长'
  dialog(existing?'复核追记':'差异核查','<p class="summary">'+esc(subject)+'</p>'+
    (existing?reviewTrail(key):body)+
    pair(field('复核人',input('auditor','主管 02')),field('处理状态',select('auditStatus',['待跟进','已核实'],'待跟进')))+
    field('跟进岗位',input('auditOwner',existing?.owner||owner,'','maxlength="48"'),'待跟进时填写')+
    field('核实凭据',input('auditProof','','原单号或复查依据','maxlength="120"'),'已核实时必填')+
    field('核查说明',input('auditNote','','填写原因或跟进措施','maxlength="160"'))+
    help('只保存核查说明和跟进状态。账面、实盘和差额保持不变。'),
    ()=>{
      const needs=['auditor','auditNote',val('auditStatus')==='待跟进'?'auditOwner':'auditProof']
      const missing=needs.find(id=>!val(id).trim())
      if(missing)focusInvalid(missing)
      commit(d=>H.explain(d,{key,subject,who:val('auditor'),note:val('auditNote'),status:val('auditStatus'),owner:val('auditOwner'),proof:val('auditProof')}),'已保存核查说明')
    },'确认复核')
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
    pair(field('合格件数',numeric('ok','')),field('破损件数',numeric('damaged',0)))+
    field('洗涤方回单号',input('receipt','','同批回单防重','maxlength="48"'),'选填')+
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
    {code:val('batch'),who:ui.who,ok:val('ok'),damaged:val('damaged'),note:val('washNote'),receipt:val('receipt'),close:$('#short').checked}
  const apply=d=>send?H.send(d,p):H.receive(d,p)
  const detail=preview(apply)
  dialog(send?'送洗交接':'回收验收',`<p class="summary">${esc(detail)}</p><p>${send?esc(p.floor+' · '+p.kind+' '+p.qty+' 件 · '+p.vendor):esc([p.receipt,p.note].filter(Boolean).join(' · '))}</p><p>经办人　${esc(p.who)}</p>`+
    (p.close?help('本批次将结清，未回部分记为短少。',true):''),()=>commit(apply,send?'已登记送洗 '+detail:'已登记回收',id=>{ui.batch=send?id:p.code}),'确认登记')
}

function batchDetail(code,readOnly=false){
  const b=db.laundry.find(b=>b.code===code),r=H.batchInfo(b),active=H.activeReturns(b)
  dialog('批次 '+code,'<p class="summary">'+esc(b.floor+' · '+b.kind+' · '+b.vendor)+'</p>'+
    '<p>送洗人 '+esc(b.who)+'　送洗 '+b.qty+' = 合格 '+r.ok+' + 破损 '+r.damaged+' + 短少 '+b.loss+' + 待回 '+r.left+'</p>'+
    b.returns.slice().reverse().map(rec=>{
      const e=db.events.find(e=>e.id===rec.id)
      const loss=rec.loss??(rec===b.returns.at(-1)?b.loss:0)
      return proofLine('#'+rec.id+' · '+(rec.receipt||'未填回单号'),active.includes(rec)?'有效':'已被更正',
        '<small>'+esc(rec.who+' · '+e.time)+(rec.correctionOf?' · 更正 #'+rec.correctionOf:'')+'</small>'+
        '<p>合格 '+rec.ok+'，破损 '+rec.damaged+'，短少 '+loss+'</p><p>'+esc(rec.note)+'</p>')
    }).join('')+(!readOnly&&active.length?btn('correctWash','更正最近一次回收','outline','pen',code):''))
}
function correctWash(code){
  const b=db.laundry.find(b=>b.code===code),r=H.activeReturns(b).at(-1)
  const available=H.batchInfo(b).left+r.ok+r.damaged+b.loss
  dialog('更正回收 · '+code,help('原 #'+r.id+' 合格 '+r.ok+'、破损 '+r.damaged+'、短少 '+b.loss+'。重填本次共 '+available+' 件的去向，未勾结清的余额恢复待回。',true)+
    pair(field('合格',numeric('fixOk',r.ok)),field('破损',numeric('fixDamaged',r.damaged)))+
    '<label class="check"><input type="checkbox" id="fixClose" '+(b.loss?'checked':'')+'> 剩余结为短少</label>'+
    field('回单号',input('fixReceipt',r.receipt))+field('验收人',select('fixWho',H.staff,r.who))+
    field('更正说明',input('fixWhy','','请注明复查依据','maxlength="120"')),
    ()=>commit(next=>H.receive(next,{code,correctionOf:r.id,ok:val('fixOk'),damaged:val('fixDamaged'),who:val('fixWho'),
      note:val('fixWhy'),receipt:val('fixReceipt'),close:$('#fixClose').checked}),'已更正，原验收信息保留',()=>{ui.batch=code}),'确认更正')
}
function workPage(){
  const k=H.staff.indexOf(ui.worker), w=db.work.find(r=>r.who===ui.worker)
  const draft=db.workDrafts?.[ui.worker]
  const raw=draft?.raw??w?.raw??''
  const coverage=H.coverage(db,ui.worker)
  return split(card(title('pen','实做登记'),
    field('服务员',select('worker',H.staff,ui.worker))+
    '<div><h3>点选已完成的排房</h3><div class="pick-rooms">'+H.plan[k].map(n=>btn('toggleRoom',n,'','',n)).join('')+'</div></div>'+
    field('实际完成房号',area('rooms',raw,'也可填房号，加做需确认',2),'按人暂存')+
    '<div class="actions between"><small id="workStatus">'+(draft?'未提交草稿':w?'已登记，可更正':'请按实做逐间确认')+'</small>'+textButton('clearWorkDraft','恢复登记值')+'</div>'+
    field('单价（元 / 间）',numeric('price',draft?.rate??w?.rate??12,'单价',1000,'0.01'))+
    '<div id="work-result" aria-live="polite"></div>'+primary('saveWork',w?'核对并更正':'核对计件工资'),'entry'),
    card(title('bill','客房计件工资')+
      stats([['people','已登记',db.work.length,'/ 4'],['bed','实做房量',H.sum(db.work,r=>r.rooms.length),'间','blue'],['bill','计件试算',H.sum(db.work,r=>r.pay).toFixed(2),'元','orange']]),
      table(['服务员','排房','实做','加做','计件工资',''],H.staff.map((s,i)=>{
        const r=db.work.find(w=>w.who===s)
        return [s,H.plan[i].length,r?r.rooms.length:badge('待登记','muted'),r?.extra.length??'—',r?money(r.pay):'—',textButton('pickWorker',r?'核对':'登记',i)]
      }))+'<div class="inset"><h3>'+ui.worker+' 的已登记排房进度</h3>'+
        '<p>他人代做　'+(coverage.byOthers.join('、')||'无')+'</p><p>无人登记　'+(coverage.unclaimed.join('、')||'无')+'</p>'+
        help('排房只用于比对，同一房间当日只计一次。金额为合成试算。')+'</div>','ledger'))
}
function saveWorkDraft(){
  const p=workData()
  store({...db,workDrafts:{...db.workDrafts,[p.who]:p}},true)
  $('#workStatus').textContent=storageWarning()?'仅本页，未提交':'未提交草稿'
  workPreview()
}
function workData(){
  return {who:ui.worker,raw:val('rooms'),rate:val('price')}
}
function workPreview(){
  const p=workData(),rooms=H.roomTokens(p.raw)
  for(const b of document.querySelectorAll('.pick-rooms button'))b.setAttribute('aria-pressed',String(rooms.includes(b.dataset.val)))
  if(!rooms.length){$('#work-result').innerHTML=help('空白不计件，排房不会自动加入。');return}
  try{
    const w=H.evaluateWork(db,p.who,p.raw,p.rate)
    $('#work-result').innerHTML='<div class="calc">实做 '+w.rooms.length+' 间 <b>'+money(w.pay)+'</b></div>'+
      (w.missing.length?help('本人未报　'+w.missing.join('、')):'')+(w.extra.length?help('排房外加做　'+w.extra.join('、'),true):'')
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

function receiptFields(d){
  const rows=H.orderBalance(db,d.orderCode)
  return '<div class="receipt-fields"><h3>'+esc(d.orderCode)+' · 本次实收</h3>'+
    help('只填到货行，未到留空。待审数量未计入净收。')+
    rows.map(r=>{
      const g=H.catalog[r.i]
      return '<label><span><b>'+g.name+'（'+g.unit+'）</b><small>核准 '+r.buy+' · 净收 '+r.received+' · 待审 '+r.pending+'</small></span>'+
        optionalQuantity('arrive'+r.i,d.amounts?.[r.i]??'','实收',g.unit)+'</label>'
    }).join('')+'</div>'
}
function orderLink(d){
  if(!d.orderCode)return ''
  const o=db.orders.find(o=>o.code===d.orderCode)
  const posts=new Set()
  return '<details open><summary>'+esc(d.orderCode)+' · 核准与岗位原行</summary>'+
    d.items.map(p=>{
      const r=o.items.find(r=>r.i===p.i)
      r.sources.forEach(s=>posts.add(s.post))
      return '<h3>'+H.catalog[p.i].name+' · 核准 '+r.buy+'</h3>'+r.sources.map(s=>'<div class="original">'+s.post+' #'+s.line+'　'+esc(s.source)+(s.duplicate?'（已去重）':s.evidence?'（另计 · '+esc(s.evidence)+'）':'')+'</div>').join('')
    }).join('')+[...posts].map(p=>originalPost(o,H.posts.indexOf(p))).join('')+'</details>'
}
function docPage(){
  const type=ui.doc, incoming=type==='送货'
  const draft=db.docDrafts?.[type]||{},no=H.nextCode(db,type)
  const old=db.docs.find(d=>d.code===draft.retryOf)
  return split(card(title('receipt','单据录入',textButton('dictionary','品名词典')),
    segment('doc',['送货','领料'],type)+
    pair(field('单号',input('code',draft.code??no)),field('制单人',input('maker',draft.who??'仓管 01')))+
    field(incoming?'供应商':'领用去向',input('party',draft.party??(incoming?'云湖日用品':'听雨厅'),'','list="parties"')+
      '<datalist id="parties">'+choices(incoming?['云湖日用品','湖畔水产']:['听雨厅','云水厅','厨房',...H.floors])+'</datalist>',incoming?'':'客房填 3楼 等楼层名')+
    (incoming?field('供应商原单号',input('sourceNo',draft.sourceNo,'原单有编号时填写','maxlength="48"'),'选填，防重复'):'')+
    (old?help('更正自 '+old.code+' · 驳回原因 '+old.reason,true):'')+
    (draft.orderCode?receiptFields(draft):field('粘贴单据明细',area('rawDoc',draft.raw??H.demos[type],'每行填写品名 数量 单位',5),'本机暂存'))+
    '<div class="actions between"><small id="draftState">'+(draft.type?storageWarning()?'仅在本页，未入账':'已暂存，未入账':'示例待替换')+'</small>'+textButton('clearDraft','清空本单')+'</div>'+
    '<div id="repeat" hidden>'+field('另一次收发的说明',input('repeatReason',draft.repeatReason,'与已有单据相同，核对后说明','maxlength="120"'))+'</div>'+
    primary('submitDoc','提交审核','receipt'),'entry'),
    card(title('list','逐行解析',badge('本地规则','plain')),
      '<div id="parsed" aria-live="polite"></div>'+help('支持空格、逗号或表格粘贴。重复品名合计校验，错误行需全部修正。审核通过后更新库存。'),'parse-card'))+
    card(title('ledger','单据审核','<span id="pending-count">'+badge(pendingCount()+' 张待审','plain')+'</span>'+
      (desk.returnTo?btn('backKitchen','返回食材追查','link','arrow'):'')),
      '<div class="doc-filter">'+input('docTerm',ui.docTerm,'搜原单号、往来方或品名','type="search" aria-label="搜索仓库单据"')+
      select('docState',['全部','待审核','已通过','已驳回'],ui.docState,'aria-label="单据状态"')+'</div>'+
      '<div id="docRows">'+docRows()+'</div>','ledger below doc-review-list')
}
function docRows(docs=H.findDocs(db,ui.docTerm,ui.docState)){
  return table(['单号','类型','供应商 / 去向','品种','制单人','审核人','状态','操作'],docs.map(d=>[
        esc(d.code)+(d.sourceNo||d.against||d.orderCode?'<small class="block">'+esc([d.sourceNo,d.against,d.orderCode].filter(Boolean).join(' · '))+'</small>':''),d.type,esc(d.party),d.items.length,esc(d.who),esc(d.reviewer)||'—',badge(d.state,d.state==='已通过'?'':d.state==='待审核'?'amber':'muted'),
        (d.transferNo?'<small class="block">'+esc(d.transferNo)+'</small>'+textButton('openTransfer',esc(transferView.status(d)),d.code):
          textButton('reviewDoc',d.state==='待审核'?'审核'+(H.isInbound(d)?'入库':'出库'):'查看原单',d.code))+
        (d.state==='已通过'&&!d.against?'<br>'+textButton('returnDoc',(db.returnDrafts?.[d.code]?'继续':'按行')+(d.type==='送货'?'退货':'退料'),d.code):'')+
        (d.state==='已驳回'&&!db.docs.some(n=>n.retryOf===d.code)?'<br>'+textButton('retryDoc',db.returnDrafts?.[d.code]?'继续更正':'更正重提',d.code):'')
      ]),'doc-list','没有匹配单据，请调整搜索词或状态')
}
function docData(){
  const d={...db.docDrafts?.[ui.doc],type:ui.doc,code:val('code'),who:val('maker'),
    party:val('party'),raw:val('rawDoc'),sourceNo:val('sourceNo'),repeatReason:val('repeatReason')}
  if(d.orderCode){
    d.amounts=Object.fromEntries(H.orderBalance(db,d.orderCode).map(r=>[r.i,val('arrive'+r.i)]))
    d.raw=H.receiptRaw(db,d.orderCode,d.amounts)
  }
  return d
}
function saveDocDraft(d){
  store({...db,docDrafts:{...db.docDrafts,[d.type]:d}},true)
  if($('#draftState'))$('#draftState').textContent=storageWarning()?'仅在本页，未入账':'已暂存，未入账'
}
function replaceDraft(d){
  const apply=()=>{
    saveDocDraft(d)
    if(modal.open)modal.close()
    ui.doc=d.type
    ui.module=1;ui.tab=0
    render()
    $(d.orderCode?'#party':'#rawDoc').focus()
  }
  const prev=db.docDrafts?.[d.type]
  if(prev&&(prev.raw||prev.sourceNo||prev.retryOf)){
    dialog('替换本单草稿',help('本机已有 '+d.type+' 草稿 '+prev.code+'。替换将清除这份未提交的内容，不影响原单和其他草稿。',true),apply,'确认替换')
  }else apply()
}
function fixLine(line,food=false){
  const raw=val(food?'rawFood':'rawDoc')
  const row=H.parse(raw,food).lines[line-1]
  dialog('人工核对 · 第 '+line+' 行','<pre>'+esc(row.source)+'</pre>'+help(row.error,true)+
    field('确认品名与单位',select('fixedItem',[['','请对照纸单选择'],...H.catalog.filter(g=>!food||g.i>=6).map(g=>[g.i,g.name+'（'+g.unit+'）'])],''))+
    field('确认数量',numeric('fixedQty','','照原单填写',999999,'0.001'))+help('只替换这一行，核对前的原文另存。请勿猜测品名或换算单位。'),()=>{
      const item=H.catalog[val('fixedItem')]
      if(!item)throw new Error('请核实标准品名')
      const changed=H.correctLine(raw,line,item.name+' '+val('fixedQty')+' '+item.unit)
      if(food)saveDraft(changed,raw)
      else saveDocDraft({...docData(),raw:changed,originalRaw:db.docDrafts?.[ui.doc]?.originalRaw??raw})
      modal.close()
      render()
    },'替换本行')
}
function docSource(d){
  const next=db.docs.find(o=>o.retryOf===d.code)
  const related=db.docs.filter(o=>o.against===d.code)
  return (d.against?'<p>'+esc(d.shift)+' · '+esc(d.note)+'　原单 '+textButton('readDoc',esc(d.against),d.against)+'</p>'+
    d.items.flatMap(p=>p.sources.map(s=>proofLine('原单 #'+s.originLine,'退 '+H.amount(p.i,s.qty),'<div class="original">'+esc(s.originText)+'</div>'))).join(''):'')+
    (related.length?'<p>关联退单　'+related.map(o=>textButton('readDoc',esc(o.code+' '+o.state),o.code)).join('　')+'</p>':'')+
    (d.transferNo?transferView.audit(d):'')+orderLink(d)+(d.sourceNo?'<p>供应商原单号　'+esc(d.sourceNo)+'</p>':'')+
    (d.retryOf?'<p>更正自 '+textButton('readDoc',esc(d.retryOf),d.retryOf)+'</p>':'')+
    (next?'<p>重提为 '+textButton('readDoc',esc(next.code),next.code)+'</p>':'')+
    (d.repeatReason?help('另一次收发说明 · '+d.repeatReason,true):'')+
    (d.originalRaw!=null&&d.originalRaw!==d.raw?'<details><summary>查看核对前原文</summary><pre>'+esc(d.originalRaw)+'</pre></details>':'')
}
function parsePreview(){
  const d=docData(),p=H.parseDoc(d),items=H.merge(p.valid)
  let error=''
  try{
    H.validateStock(db,{...d,items})
    error=H.overOrder(db,{...d,items}).join('、')
  }catch(e){error=e.message}
  const dup=H.duplicateDoc(db,{...d,items})
  $('#repeat').hidden=!dup||dup.exact
  $('#parsed').innerHTML=(dup?help(dup.exact?'原单号已用于 '+dup.code+'，请核对，禁止重复提交。':
    '与 '+dup.code+' 同一往来方、品名和合计数量。确属另一笔时请填写说明。',true):'')+table(['行号','原行','标准品名','数量','解析结果'],p.lines.filter(l=>l.source.trim()).map(r=>[
    r.line,'<span class="original">'+esc(r.source)+'</span>',H.catalog[r.i]?.name||'—',r.qty?H.amount(r.i,r.qty):'—',
    r.error?'<span class="error">'+esc(r.error)+'</span> '+(d.orderCode?'请改实收数量':textButton('fixDocLine','核对本行',r.line)):r.skip?badge(r.skip,'muted'):badge('已识别')
  ]),'','请粘贴送货单或领料单')+
    '<div class="inset"><h3>预计'+(d.type==='送货'?'入库':'出库')+'　'+items.length+' 种</h3><div class="chips">'+items.map(p=>{
      const n=H.stock(db,p.i).now, next=H.round(n+(d.type==='送货'?1:-1)*p.qty)
      return badge(H.catalog[p.i].name+'　'+n+' → '+H.amount(p.i,next),next<0?'amber':'plain')
    }).join('')+'</div></div>'+(error?help(error,true):'')
}
function submitDoc(){
  const p=docData()
  if($('#repeat').hidden)p.repeatReason=''
  preview(d=>H.submitDoc(d,p))
  dialog('提交'+p.type+'单',`<p class="summary">${esc(p.code)}　${esc(p.party)}</p><pre>${esc(p.raw)}</pre>`+
    docSource({...p,items:H.merge(H.parseDoc(p).valid)})+help('提交后进入下方审核列表，待审单不占用库存。'),
    ()=>commit(d=>H.submitDoc(d,p),'已提交，下方可审核',()=>{
      ui.docTerm='';ui.docState='全部'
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
function returnForm(code,retry,numbered=false){
  const d=db.docs.find(d=>d.code===code)
  const type=d.type==='送货'?'退货':'退料'
  const key=retry?.code||code
  const draft=H.returnDraft(db,code,retry?.code)
  const linked=type==='退料'&&(numbered||draft.linked||H.linkedOrigin(db,code))
  const rows=H.returnDraftRows(db,draft)
  const read=()=>({against:code,...(retry?{retryOf:retry.code}:{}),who:val('returnMaker'),shift:val('returnShift'),note:val('returnNote'),
    ...(type==='退料'?{linked:!!linked,transferNo:val('transferNo')}:{}),
    quantities:Object.fromEntries(rows.map(r=>[r.line,val('ret'+r.line)]))})
  dialog('按行'+type+' · '+code,
    '<div id="returnForm"><p class="summary">'+esc(d.party)+'　'+H.nextCode(db,type)+'</p>'+
    (retry?help('更正自 '+retry.code+' · '+retry.reason,true):'')+
    '<div class="actions between"><small id="returnSave"></small>'+textButton('discardReturn','清除草稿',key)+'</div>'+
    help('没退的行留空。草稿、待审不锁数量，通过时再核对累计退量及库存。')+
    (type==='退料'?field('交接联号',input('transferNo',draft.transferNo,linked?'必填，按退回纸联录入':'填联号，启用逐行实点','maxlength="40"'))+
      '<div id="xfCheck" aria-live="polite"></div>':'')+
    rows.map(r=>{
      const g=H.catalog[r.i]
      return proofLine('原单 #'+r.line+'　'+g.name,'可退 '+r.available+g.unit,
        '<div class="original">'+esc(r.source)+'</div><small>已退 '+r.returned+' · 待审 '+r.pending+'</small>'+
        (r.available||r.value?field('本次退量（'+g.unit+'）',optionalQuantity('ret'+r.line,r.value,'不退留空',g.unit)):badge('已退完','muted'))+
        (r.value&&!r.available?help('该行已退完，请复核后清空原输入。',true):''))
    }).join('')+
    pair(field('经办班次',input('returnShift',draft.shift)),field('制单人',input('returnMaker',draft.who)))+
    field('退回依据',input('returnNote',draft.note,'交接单号或退回说明','maxlength="120"'))+'</div>',
    ()=>commit(next=>H.submitReturn(next,read()),code=>alertUser(code+' 已提交，未入账'),newCode=>{
        if(db.docs.find(o=>o.code===newCode).transferNo){
          ui.module=1;ui.tab=3;desk.transferCode=newCode
          window.scrollTo(0,0)
          return
        }
        ui.module=1;ui.tab=0;ui.docTerm='';ui.docState='全部'
        setTimeout(()=>$('.below')?.scrollIntoView({block:'start'}),0)
      }),'提交'+type+'审核')
  function syncDraftLabel(){
    const saved=!!db.returnDrafts?.[key]
    if($('#xfCheck')){
      const no=val('transferNo'),old=H.transferConflict(db,{transferNo:no,party:d.party})
      $('#xfCheck').innerHTML=old?
        help('同联已登记在 '+old.code+' · '+old.state+'。请查原单。联号填错可修改，并非新批请清除草稿。',true)+
          textButton('locateTransfer','查看 '+esc(old.code),old.code):
        linked||no.trim()?help('本单须由仓管对照各原行实点，同一联只可入账一次。'):
          help('无编号按原流程审核，无法核对实收或识别同一退回。',true)
    }
    $('#returnSave').textContent=storageWarning()?'仅在本页，关闭页面前请导出':saved?'已暂存 · 未提交':'输入后自动暂存'
    $('#returnForm [data-act=discardReturn]').hidden=!saved
    $('#modal .dialog-foot [data-act=dismiss]').textContent=saved?'关闭留稿':'关闭'
  }
  syncDraftLabel()
  $('#returnForm').oninput=()=>{
    const first=!db.returnDrafts?.[key]
    store({...db,returnDrafts:{...db.returnDrafts,[key]:read()}},true)
    syncDraftLabel()
    if(first&&$('#docRows'))$('#docRows').innerHTML=docRows()
  }
}
function docReview(code,readOnly=false){
  const d=db.docs.find(d=>d.code===code),pending=!readOnly&&d.state==='待审核',incoming=H.isInbound(d)
  let error=''
  if(pending)try{
    H.validateStock(db,d)
    const over=H.overOrder(db,d)
    if(over.length)error=over.join('、')+'。请核对来货，若通过需填写说明。'
  }catch(e){error=e.message}
  dialog('单据'+(pending?'审核':'明细')+' · '+code,`<p class="summary">${d.type}　${esc(d.party)}　${badge(d.state,'plain')}</p><p>制单人　${esc(d.who)}</p>`+
    table(['物品','单据合计','来源行',...(pending?['现存','通过后']:[])],d.items.map(p=>{
      const now=H.stock(db,p.i).now
      return [H.catalog[p.i].name,H.amount(p.i,p.qty),p.sources.map(s=>s.line).join(', '),...(pending?[now,H.round(now+(incoming?1:-1)*p.qty)]:[])]
    }))+docSource(d)+ '<h3>原单</h3><pre>'+esc(d.raw)+'</pre>'+(error?help(error,true):'')+
    (!readOnly&&d.state==='已通过'&&!d.against?btn('returnDoc',incoming?'按行退货':'按行退料','outline','swap',d.code):'')+
    (pending?reviewFields('主管 02','审核人','驳回')+help('审核通过将'+(incoming?'增加':'扣减')+'仓库库存，驳回不入账。')+(H.floors.includes(d.party)&&['退料','领料'].includes(d.type)?help('审核后同步计入该楼层的'+(incoming?'退回':'预领')+'。'):''):
     (d.reviewer?'<p>审核人　'+esc(d.reviewer)+'　'+esc(d.reason)+'</p>':help('待审核，库存未变。在送货领料页审核。'))),
    pending?()=>commit(next=>H.reviewDoc(next,reviewData(code)),'',null,()=>refreshApproval(code)):null,'确认审核',true)
}
function stockRows(filter=''){
  return table(['物品','单位','期初','累计入库','累计出库','当前库存','业务类别'],H.catalog.filter(g=>[g.name,...g.alias].some(s=>s.includes(filter.trim()))).map(g=>{
    const s=H.stock(db,g.i)
    return [textButton('stockProof',g.name,g.i),g.unit,s.start,s.into,s.out,'<b>'+s.now+'</b>',g.i<6?badge('客耗品','blue'):g.i<9?textButton('pickFood','贵重食材追查',g.i):badge('厨房食材','plain')]
  }),'','未找到该品名，请尝试标准名称')
}
function stockPage(){
  return card(title('box','中心仓库存',input('search',desk.stockQuery,'搜索品名或别名','type="search" aria-label="搜索品名或别名"'))+
    help('当前库存 = 期初 + 已审送货和退料 + 客房直接退回 − 已审领料和退货 − 客房直接预领。楼层领料只扣一次。点品名查逐笔结存。'),
    '<div id="stockRows">'+stockRows(desk.stockQuery)+'</div>','ledger')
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
    help('同岗同品同量默认只计首行。若确为另一笔，填写依据后单独计入。')+
    primary('queue','提交采购复核','cart'),'entry'),
    card(title('list','六岗汇总',badge('本地规则','plain')),'<div id="foodPreview" aria-live="polite"></div>','ledger'))
}
function foodPreview(){
  const data=H.combine(db.reports,db.separateLines)
  H.posts.forEach((p,i)=>$('#post'+i).className=data.errors.some(e=>e.post===p)?'issue':data.missing.includes(p)?'':'ready')
  const complete=!data.missing.length&&!data.errors.length&&!data.duplicates.length
  $('#foodPreview').innerHTML=`<div class="rollup">已填 <b>${6-data.missing.length} / 6</b> 岗　合并 <b>${data.items.length}</b> 种　去重 <b>${data.duplicates.length}</b> 行</div>`+
    (complete?help(data.items.length?'六岗已齐，草稿未提交。请核对后提交采购复核。':'六岗均无需求，不生成采购单。'):'')+
    (data.missing.length?help('未填岗位　'+data.missing.join('、'),true):'')+
    data.errors.map(r=>'<div class="issue-row">'+help(r.post+'第 '+r.line+' 行　'+r.error,true)+
      textButton('fixFoodLine','核对本行',H.posts.indexOf(r.post)+'-'+r.line)+'</div>').join('')+
    [...data.duplicates,...data.separate].map(r=>'<div class="issue-row">'+
      help(r.post+' #'+r.line+'「'+r.source+'」'+(r.duplicate?'与同岗需求重复，暂不计入':'已另计 · '+r.evidence),r.duplicate)+
      textButton(r.duplicate?'separateLine':'undoSeparate',r.duplicate?'确为另笔':'恢复去重',H.posts.indexOf(r.post)+'-'+r.line)+'</div>').join('')+
    table(['标准食材','需求合计','岗位与原行','来源'],data.items.map(p=>[H.catalog[p.i].name,'<b>'+H.amount(p.i,p.qty)+'</b>',
      p.sources.map(s=>badge(s.post+' #'+s.line+' '+(s.duplicate?'重复':s.qty),s.duplicate?'amber':'plain')).join(' '),textButton('foodSource','原文',p.i)]),'','暂无需求，请填写左侧原文')
}
function separateDemand(v,undo=false){
  const [k,line]=v.split('-').map(Number)
  const c=H.combine(db.reports,db.separateLines)
  const r=[...c.duplicates,...c.separate].find(s=>s.post===H.posts[k]&&s.line===line)
  const lines=c.items.find(p=>p.i===r.i).sources.filter(s=>s.post===r.post&&s.qty===r.qty)
  dialog(r.post+'岗 · 核对同量需求',sourceLines(lines)+
    help('仅改变第 '+line+' 行的计入方式。'+(undo?'恢复去重后将减少 ':'另笔计入将增加 ')+H.amount(r.i,r.qty)+'，原文保留。',true)+
    (undo?'<p>原依据　'+esc(r.evidence)+'</p>':field('独立需求依据',input('separateWhy','','请填写不同单号或餐次等核对结果','maxlength="120"'))),
    ()=>commit(d=>H.separateLine(d,{k,line,undo,reason:val('separateWhy')}),undo?'已恢复去重':'已保留两笔需求'),undo?'恢复去重':'另笔计入')
}
function separateSummary(o){
  const rows=H.combine(o.reports,o.separateLines).separate
  return rows.length?help('同量另计 · '+rows.map(r=>r.post+' #'+r.line+'「'+r.source+'」 '+r.evidence).join('、'),true):''
}
function sources(o){
  return separateSummary(o)+'<details><summary>查看六岗原文</summary>'+H.posts.map((p,i)=>
    '<h3>'+p+'</h3><pre>'+esc(o.reports[i])+'</pre>'+originalPost(o,i)).join('')+'</details>'
}
function queue(){
  const c=H.combine(db.reports,db.separateLines)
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
    help('请按现存量与备货需要核定采购量，修改自动暂存，默认等于需求。核准 0 表示本次不采购该项。')+
    table(['食材','单位','岗位来源','合并需求','在库','核准采购量'],o.items.map(p=>{
      const g=H.catalog[p.i]
      return [g.name,g.unit,p.sources.filter(r=>!r.duplicate).map(r=>r.post+' '+r.qty).join('、'),p.qty,H.stock(db,p.i).now,
        numeric('buy'+p.i,db.orderDrafts?.[o.code]?.[p.i]??p.qty,'数量',999999,g.unit==='千克'?'0.001':'1').replace('<input','<input aria-label="'+g.name+'核准采购量"')]
    }),'order')+sources(o)+btn('orderReview','复核并交采购','primary','done',o.code),'entry')
    :card(title('cart','采购复核'),'<div class="caption"><span>暂无待复核清单</span>'+btn('tab','前往六岗报菜','primary','list',0)+'</div>','entry')
  const done=db.orders.filter(o=>o.state!=='待复核').reverse()
  return active+card(title('ledger','采购记录'),table(['单号','品种','汇总人','复核人','状态','详情','导出'],done.map(o=>[
    o.code,o.items.length,esc(o.who),esc(o.reviewer),badge(o.state,o.state==='已退回'?'amber':''),textButton('viewOrder','查看',o.code),o.state==='已交采购'?textButton('exportOrder','采购单 CSV',o.code)+'<br>'+textButton('receiveOrder','按单收货',o.code):'—'
  ]),'','通过或退回后显示记录'),'ledger below')
}
function orderReview(code,read=false){
  const o=db.orders.find(o=>o.code===code)
  const quantities=Object.fromEntries(o.items.map(p=>[p.i,read?p.buy:val('buy'+p.i)]))
  dialog('采购单 '+code,table(['食材','合并需求','核准采购'],o.items.map(p=>[H.catalog[p.i].name,H.amount(p.i,p.qty),esc(quantities[p.i])||'—']))+
    (o.state==='已交采购'?orderProgress(o):'')+sources(o)+(read?'<p>'+esc(o.reviewer)+'　'+esc(o.reason)+'</p>':
      reviewFields('复核 02','复核人','退回')+help('复核通过只生成本地采购单。采购单不会自动发送，也不会增加库存。')),
    read?null:()=>commit(d=>H.reviewOrder(d,{...reviewData(code),quantities}),'',r=>{if(r.includes('已退回'))ui.tab=0;window.scrollTo(0,0)}),'确认复核',true)
}

function kitchenForm(party){
  const i=ui.food,g=H.catalog[i],d=H.trace(db,i).destinations.find(d=>d.party===party)
  const last=d.lastKitchen
  const fields=[['kStart','厨房期初'],['kEnd','实盘余料'],['kWaste','累计报损'],['kWho','清点人'],['kNote','盘存或报损依据']]
  function missing(){
    return fields.find(([key])=>!val(key).trim()||!$('#'+key).validity.valid)
  }
  dialog('厨房盘存 · '+party,
    '<p class="summary">'+g.name+'（'+g.unit+'）　净领 '+d.issued+'　理论 '+d.expected+'</p>'+
    help('填本营业日截点的累计量。余料不含已退仓和已报损部分。没有时明确填 0，未知先不提交。')+
    (last?help('上次 #'+last.id+' · 期初 '+last.opening+'，净领 '+last.issued+'，余料 '+last.remaining+'，报损 '+last.waste+'。请重新清点。',true):'')+
    pair(field('厨房期初',numeric('kStart',last?.opening??'','',999999,g.unit==='千克'?'0.001':'1')),
      field('实盘余料',numeric('kEnd','','',999999,g.unit==='千克'?'0.001':'1')))+
    pair(field('累计报损',numeric('kWaste','','',999999,g.unit==='千克'?'0.001':'1')),field('清点人',input('kWho','后厨 01')))+
    field('盘存 / 报损依据',input('kNote','','清点或报损记录编号、事由','maxlength="120"'))+
    '<div id="kPreview" aria-live="polite"></div>',()=>{
      const field=missing()
      if(field){
        const input=$('#'+field[0])
        focusInvalid(field[0])
        const rule=g.unit==='千克'?'非负数，最多三位小数':'非负整数'
        throw new Error(input.type==='number'?'请核对「'+field[1]+'」，填入'+rule+'。没有时请填 0。':'请填写'+field[1]+'。')
      }
      $('#kPreview').replaceChildren()
      commit(next=>H.countKitchen(next,kitchenData(i,party)),()=>countReceipt(party))
    },'保存盘存')
  const update=()=>{
    if(missing()){$('#kPreview').replaceChildren();return}
    try{
      const detail=preview(next=>{H.countKitchen(next,kitchenData(i,party));return next.events.at(-1).detail})
      $('#kPreview').innerHTML=help(detail)
    }catch(e){$('#kPreview').innerHTML=help(e.message,true)}
  }
  for(const control of modal.querySelectorAll('input'))control.oninput=update
}
function kitchenData(i,party){
  return {i,party,opening:val('kStart'),remaining:val('kEnd'),waste:val('kWaste'),who:val('kWho'),note:val('kNote')}
}
function salesCorrection(id){
  const s=db.sales.find(s=>s.id===+id)
  const dishes=H.recipes.filter(r=>r.i===s.i).map(r=>[r.name,r.name+' · '+H.amount(s.i,r.per)+'/份'])
  dialog('更正销售 · #'+id,help('原记录 '+s.party+' · '+s.dish+' '+s.qty+' 份。输入 0 可撤销原登记。原文保留，重算理论用量，仓库实盘不变。',true)+
    field('菜品',select('reDish',dishes,s.dish))+
    pair(field('包厢 / 去向',input('reParty',s.party)),field('更正后份数',numeric('reQty',s.qty)))+
    field('更正人',input('reWho',s.who))+field('更正原因',input('reReason','','请注明核对凭据','maxlength="120"')),
    ()=>commit(next=>H.sale(next,{correctionOf:s.id,dish:val('reDish'),party:val('reParty'),
      qty:val('reQty'),who:val('reWho'),reason:val('reReason')}),'销售记录已更新，原记录保留'),'确认更正')
}
function recordFood(){
  const isSale=ui.traceMode==='销售登记'
  const p={i:ui.food,qty:val(isSale?'saleQty':'actual'),dish:val('dish'),party:val('saleParty'),who:val('foodWho')}
  const apply=d=>isSale?H.sale(d,p):H.countFood(d,p)
  const field=isSale&&!p.party.trim()?'saleParty':!p.who.trim()?'foodWho':isSale?'saleQty':'actual'
  const detail=entryPreview(field,d=>{apply(d);return d.events.at(-1).detail},field==='actual')
  if(detail===null)return
  dialog(ui.traceMode,'<p class="summary">'+esc(detail)+'</p>'+help('登记后将重新计算贵重食材差异。'),()=>commit(apply,'差异已重新计算',()=>desk.foodDrafts.delete(foodKey())),'确认登记')
}

function download(filename,body,json=false){
  const blob=new Blob([body],{type:json?'application/json;charset=utf-8':'text/csv;charset=utf-8'})
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download='永联酒店-合成数据-'+H.day+'-'+filename
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function saveDraft(value,before){
  const reportOriginals={...db.reportOriginals}
  if(before!=null&&reportOriginals[ui.post]==null)reportOriginals[ui.post]=before
  const separateLines={...db.separateLines}
  if(value!==db.reports[ui.post])delete separateLines[ui.post]
  store({...db,reportOriginals,separateLines,reports:db.reports.map((s,k)=>ui.post===k?value:s)},true)
  foodPreview()
}
const acts={
  ...transferView.actions,
  ...deskActions,
  ...trialView.actions,
  retrySave(){store(db);render();alertUser('本页草稿已写入本机，未提交')},
  module(v){showPage(+v,0)},
  tab(v){showPage(ui.module,+v)},
  more(){ui.limit=ui.limit===6?1000000:6;$('.history').outerHTML=history()},
  reset(){if(inDrill)return transferView.actions.resetDrill()
    dialog('重置示例',help('将清除本页面的登记、草稿和复核记录，恢复全部三部门合成数据。请先导出需要保留的内容。',true),
    ()=>{store(H.seed());ui=fresh();desk=freshDesk();modal.close();render();window.scrollTo(0,0);alertUser('已恢复合成数据')},'确认重置')},
  dismiss(){modal.close()},
  confirm(){if(modal.open)confirmAction?.()},
  export(){dialog('导出台账','<p>合成数据　'+esc(db.day)+'　'+db.events.length+' 条流水</p>'+
    primary('csv','综合台账 CSV','export')+btn('json','完整快照 JSON','outline full','export')+
    help('包含赛题原文、原始行和审核记录。CSV 可用表格软件打开，JSON 保留完整数据结构。'))},
  csv(){download('综合台账.csv',H.csv(H.report(db)));modal.close()},
  json(){download('完整快照.json',JSON.stringify({source:'合成演示数据',storageWarning:storageWarning(),topics:H.topics,catalog:H.catalog,recipes:H.recipes,plan:H.plan,floors:H.floors,opening:H.floors.map(f=>H.goods.map(g=>H.balance(db,f,g.i).start)),posts:H.posts,db},null,2),true);modal.close()},
  topics(){dialog('赛题原文',H.topics.map(([n,sector,title,body])=>'<h3>Excel 第 '+n+' 行　'+sector+'</h3><p class="original">'+esc(title)+'</p><pre>'+esc(body)+'</pre>').join(''),null,'',true)},
  help(){dialog('计算规则与边界',`<h3>客房领退与盘点</h3><p>账面 = 期初 + 预领 − 退回。每项取最后一次盘点，发生领退后需重盘。可退量同时受账面与上次实盘后推算余量约束。估算耗用包含损耗。</p>
    <h3>布草与计件</h3><p>送洗 = 合格 + 破损 + 短少 + 待回。按批次结清。工资只计实际登记的房间，每日每房只计一次，排房数仅供核对。</p>
    <h3>物资与采购</h3><p>品名用本地词典精确匹配。领料按合并数量做库存校验，审核后出入库。同岗同品同量默认计首行，另笔必须提供核实依据。不同岗位直接累加。贵重食材用销售份数乘配方核对领用，包厢名称须一致。</p>
    <h3>演示边界</h3><p>所有示例均为合成数据，固定在单个营业日。只处理粘贴的文本，未接入 OCR、外部模型、酒店或供应商系统。审核人按姓名区分，无登录与权限验证。数据仅在当前浏览器本地保存。</p>`,null,'',true)},
  raw(v){const e=db.events.find(e=>e.id===+v);dialog(e.what+' · '+e.time,'<p>'+esc(e.detail)+'</p><pre>'+esc(e.raw)+'</pre>')},
  plus(){clearEntryError();$('#qty').stepUp();cacheEntry()},minus(){clearEntryError();$('#qty').stepDown();cacheEntry()},
  register:registerRoom,usage,roomProof(v){roomProof(ui.floor,+v)},foodProof(){foodProof(ui.food)},
  countItem(v){ui.item=+v;ui.kind='盘点';render();$('#qty').focus();$('#qty').select();$('.quick').scrollIntoView({block:'nearest'})},
  reviewLog,floorSheet,
  continueReview(key){
    const n=H.latestReview(db,key)
    audit(key,n.subject||db.events.find(e=>e.id===n.id).detail)
  },
  roomAudit(v){
    const i=+v,b=H.balance(db,ui.floor,i)
    audit('room-'+b.current.id,ui.floor+' '+H.catalog[i].name+'　差异 '+H.signed(b.diff)+H.catalog[i].unit,
      '<p>期初 '+b.start+'　预领 '+b.take+'　退回 '+b.back+'　账面 '+b.book+'　实盘 '+b.actual+'</p><p>盘点人　'+esc(b.current.who)+'　'+esc(b.current.note)+'</p>')
  },
  send(){washSubmit(true)},receive(){washSubmit(false)},
  pickBatch(v){ui.wash='回收';ui.batch=v;render();$('#ok').focus()},
  batchDetail,correctWash,
  toggleRoom(v){
    const rooms=H.roomTokens(val('rooms'))
    $('#rooms').value=(rooms.includes(v)?rooms.filter(r=>r!==v):[...rooms,v]).join(' ')
    saveWorkDraft()
  },
  clearWorkDraft(){
    if(!db.workDrafts?.[ui.worker])return
    dialog('恢复登记值',help('清除当前服务员未提交的草稿。未登记人员恢复为空。',true),
      ()=>commit(next=>{delete next.workDrafts[ui.worker]},'已恢复'),'确认恢复')
  },
  saveWork:wage,pickWorker(v){ui.worker=H.staff[+v];render();$('#rooms').focus()},
  stockProof(v){stockProof(+v)},dictionary,submitDoc,reviewDoc:docReview,readDoc(v){docReview(v,true)},
  receiveOrder(v){replaceDraft(H.receiptDraft(db,v))},
  returnDoc(v){returnForm(v)},
  discardReturn(key){
    dialog('清除退回草稿',help('只删除 '+key+' 未提交的输入。原单、驳回记录和已审数量保留。',true),
      ()=>commit(next=>{delete next.returnDrafts[key]},'未提交的退回草稿已清除'),'确认清除')
  },
  retryDoc(v){
    const d=db.docs.find(o=>o.code===v)
    if(d.against)return returnForm(d.against,d)
    replaceDraft(H.retryDraft(db,v))
  },
  clearDraft(){replaceDraft({type:ui.doc,code:H.nextCode(db,ui.doc),who:val('maker'),party:'',raw:''})},
  fixDocLine(v){fixLine(+v)},
  fixFoodLine(v){
    const [post,line]=v.split('-').map(Number)
    if(ui.post!==post){ui.post=post;render()}
    fixLine(line,true)
  },
  post(v){ui.post=+v;render()},
  none(){
    const raw=val('rawFood')
    if(raw.trim()==='无需求')return
    const apply=()=>{
      saveDraft('无需求',raw.trim()?raw:undefined)
      $('#rawFood').value='无需求'
      if(modal.open)modal.close()
    }
    if(!raw.trim())return apply()
    dialog(H.posts[ui.post]+'岗 · 改为无需求',help('确认后本岗以下行不再参与汇总。核对前原文可在报菜凭据中查看。',true)+
      '<pre>'+esc(raw)+'</pre>',apply,'确认无需求')
  },
  demoFood(){dialog('载入六岗示例',help('将覆盖当前六岗报菜草稿，已复核清单不受影响。',true),
    ()=>commit(d=>{d.reports=[...H.demos.报菜];d.reportOriginals={};d.separateLines={}},'示例已载入'),'载入示例')},
  separateLine:separateDemand,undoSeparate(v){separateDemand(v,true)},
  foodSource(v){
    const p=H.combine(db.reports,db.separateLines).items.find(p=>p.i===+v)
    dialog(H.catalog[p.i].name+' · 来源行',table(['岗位','行号','原文','处理'],p.sources.map(r=>[r.post,r.line,esc(r.source),r.duplicate?badge('去重','amber'):r.evidence?esc('另计 · '+r.evidence):badge('计入')])))
  },
  queue,orderReview,viewOrder(v){orderReview(v,true)},exportOrder(v){download(v+'.csv',H.csv(H.purchaseRows(db.orders.find(o=>o.code===v))))},
  pickFood(v){ui.food=+v;showPage(2,2,false)},
  recordFood,kitchenCount:kitchenForm,correctSale:salesCorrection,
  foodAudit(){
    const t=H.trace(db,ui.food),g=H.catalog[ui.food]
    audit(t.key,g.name+'　仓库推算流出减理论 '+(t.diff===null?'待盘':H.signed(t.diff)+g.unit),
      '<p>仓库缺口 '+(t.stockDiff===null?'待盘':H.signed(t.stockDiff))+'　领用偏差 '+H.signed(t.issuedDiff)+'</p>'+
      table(['去向','净领','理论','净领偏差','报损','厨房用量减理论'],t.destinations.map(d=>[esc(d.party),d.issued,d.expected,H.signed(d.diff),d.kitchen?.waste??'待盘',d.kitchenDiff??'待盘'])))
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]')
  if(!b)return
  $('#toast.visible')?.classList.remove('visible')
  const {act,val:v}=b.dataset
  try{
    if(b.classList.contains('expand'))toggleTrack(b)
    else if(['kind','wash','doc','traceMode'].includes(act)){ui[act]=v;render();refocus(findAction(act,v))}
    else acts[act](v)
  }catch(err){alertUser(err.message,true)}
})
document.addEventListener('change',({target:t})=>{
  if(['floor','who','item','batch','worker','food'].includes(t.id)){
    ui[t.id]=['item','food'].includes(t.id)?+t.value:t.value
    if(t.id==='who')return
    if(t.id==='floor')ui.who=H.staff[H.floors.indexOf(t.value)]
    render()
    refocus($('#'+t.id))
  }
  if(t.id==='docState'){ui.docState=t.value;$('#docRows').innerHTML=docRows()}
  if(t.id==='onlyDiff')filterRooms(t.checked?'diff':'all')
})
document.addEventListener('input',e=>{
  const t=e.target
  if(modal.open&&modal.contains(t)){
    $('#dialog-error').textContent=''
    for(const field of modal.querySelectorAll('[aria-describedby="dialog-error"]')){
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
    }
  }
  try{
    if(t.id==='partySearch')filterParties()
    if(t.closest('.quick')&&t.id!=='item'&&t.id!=='who'){
      if(t.getAttribute('aria-describedby')==='entry-error')clearEntryError()
      cacheEntry()
    }
    if(['rooms','price'].includes(t.id))saveWorkDraft()
    if(/^buy\d+$/.test(t.id)){
      const code=pendingOrder().code
      store({...db,orderDrafts:{...db.orderDrafts,[code]:{...db.orderDrafts?.[code],[t.id.slice(3)]:t.value}}},true)
    }
    if(['code','maker','party','sourceNo','rawDoc','repeatReason'].includes(t.id)||/^arrive\d+$/.test(t.id)){
      const d=docData()
      if(t.id==='rawDoc'&&e.inputType==='insertFromPaste'&&d.originalRaw==null)d.originalRaw=d.raw
      saveDocDraft(d)
      parsePreview()
    }
    if(t.id==='rawFood')saveDraft(t.value,e.inputType==='insertFromPaste'?t.value:undefined)
    if(t.id==='docTerm'){ui.docTerm=t.value;$('#docRows').innerHTML=docRows()}
    if(t.id==='search'){desk.stockQuery=t.value;$('#stockRows').innerHTML=stockRows(t.value)}
  }catch(err){alertUser(err.message,true)}
})
window.addEventListener('storage',e=>{
  if(!memory&&(e.key===storageKey||e.key===null)&&e.newValue!==disk){
    stale=true
    showStorage()
  }
})
init()

;window.ylHandoff("07 · 客房与餐饮协作", (add) => {
  if(storageWarning())add('本地存档',db.day,storageWarning(),'请先处理本页存档提示。',1)
  trialView.handoff(add)
  for(const {group,key,evidence,next,level,ref} of H.handoffRows(db)){
    add(group,key,evidence,next,level,ref?()=>inspectProof(ref):null,ref?()=>H.handoffProof(db,ref):null)
  }
},()=>['合成数据','营业日 '+db.day,'截至本页流水 #'+db.seq,storageWarning()].filter(Boolean).join(' · '))
