'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const {escape:h,people,day,prefs,cats,validate,clock}=YL
const {money,num,table,download}=Out
const icons={
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  rain:'M5 15a4 4 0 0 1 0-8 6 6 0 0 1 11.6-.5A4.5 4.5 0 0 1 19 15M8 14l-2 5m7-5-3 8m8-8-2 5',
  bed:'M2 19V5m0 10h20v4m0-4v-3q0-2-3-2h-7v5M5 10a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  boat:'M2 14h20l-4 4H6zM6 14V9h12v5M3 9Q8 9 12 4q4 5 9 5M10 9v5m4-5v5M2 21q2-2 5-1t5 0 5 0 5 0',
  rice:'M11 22Q16 6 5 3m5 6Q3 10 3 5q4-1 7 4m3 4q0-7 6-8-1 6-6 8M12 17q-8-1-8-5 6-1 8 5m1 1q3-6 8-5-2 6-8 5',
  hall:'M3 10h18L12 3zM6 13v5m6-5v5m6-5v5M3 21h18',
  art:'M4 18q3 0 3-3l2-2 3 3-2 2q-2 3-7 2zM10 12l8-9q2-2 3 1l-8 11M3 5h5M5.5 2.5v5',
  meal:'M4 3v6q0 3 3 3t3-3V3M7 3v18M19 3v18m0-18q-5 3-5 11h5',
  leaf:'M4 21q1-6 11-13M7 15C1 6 14 4 20 3c1 12-5 18-12 14',
  cup:'M3 7h14v7q0 4-4 4H8q-5 0-5-4zm14 1q9 0 1 6M2 21h18M7 2v2m5-2v2',
  flag:'M5 22V3m1 2q4-3 8-1t6 0v10q-3 1-7 0t-7 1',
  ticket:'M3 5h18v5q-4 2 0 4v5H3v-5q4-2 0-4zM14 5v2m0 4v2m0 4v2',
  lock:'M7 10V8a5 5 0 0 1 10 0v2M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M12 14v3',
  swap:'M2 8h18l-4-4M22 16H4l4 4',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01',
  check:'M4 12l5 5L20 6',
  saved:'M7 18H6a4 4 0 0 1-1-8 7 7 0 0 1 13-2 5 5 0 0 1 1 10M9 15l3 3 5-6',
  users:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2q0-4 5-4h6q5 0 5 4v2M17 4a4 4 0 0 1 0 8m2 3q3 1 3 5',
  chat:'M21 13q0 5-5 5H9l-5 3v-4q-2-1-2-4V8q0-5 5-5h9q5 0 5 5zM7 9h9m-9 4h6',
  route:'M5 11s4-3 4-6a4 4 0 1 0-8 0q0 2 4 6zM19 20s4-3 4-6a4 4 0 0 0-8 0q0 2 4 6zM5 5h.01M19 14h.01M13 6h3m-6 14H5a3 3 0 0 1 0-6h5',
  money:'M5 3h14q1 0 1 1v16q0 1-1 1H5q-1 0-1-1V4q0-1 1-1M9 7l3 4 3-4m-6 4h6m-6 3h6m-3-3v6',
  folder:'M2 19V5a2 2 0 0 1 2-2h6l3 4h7q2 0 2 2v10a2 2 0 0 1-2 2H4q-2 0-2-2M3 11h18',
  bill:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 4h6',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM7 3v4m10-4v4M3 10h18M7 14h2m4 0h2',
  pin:'M12 22s8-7 8-13A8 8 0 1 0 4 9q0 5 8 13zM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  clipboard:'M9 5H6q-2 0-2 2v12q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-3M9 3h6v4H9zM8 14l3 3 5-6',
  sparkle:'M10 5q1 8 8 8-7 1-8 8-1-7-8-8 7-1 8-8M18 2v6m-3-3h6M19 17v4m-2-2h4',
  time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
  edit:'M16 4l4 4M4 20l1-5L17 3q1-1 2 0l2 2q1 1 0 2L9 19z',
  download:'M12 2v13m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  plus:'M12 5v14M5 12h14',close:'M5 5l14 14M5 19 19 5',
  car:'M3 15V6q0-3 3-3h12q3 0 3 3v11H3zM3 11h18M6 14h1m10 0h1M6 17v3m12-3v3',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  upload:'M12 17V3M5 10l7-7 7 7M3 17v4h18v-4',
  copy:'M8 8h12v13H8zM4 16H3V3h12v2',
  alert:'M3 20h18L12 3zM12 10v4m0 3h.01',
  note:'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h5',
  card:'M3 5h18v14H3zM3 9h18M7 15h3'
}
const ic=(name,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
const btn=(a,text,icon='',cls='plain',disabled=false)=>`<button type="button" class="${cls}" data-action="${a}" ${disabled?'disabled':''}>${icon?ic(icon,17):''}${text}</button>`
const primary=(a,t,dis=false)=>btn(a,t+ic('arrow',17),'','primary',dis)
const tag=(t,cls='')=>`<span class="tag ${cls}">${t}</span>`
const note=(t,cls='')=>`<div class="note ${cls}">${ic(cls==='warn'?'alert':'help',16)}<div>${t}</div></div>`
const head=(icon,text,right='')=>`<div class="head"><h2>${ic(icon,21)}${text}</h2>${right}</div>`
const field=(label,attr,value,extra='')=>`<label class="field">${label}<input ${attr} value="${h(value)}" ${extra}></label>`
const options=(pairs,val)=>pairs.map(([k,l])=>`<option value="${h(k)}" ${String(val)===String(k)?'selected':''}>${h(l)}</option>`).join('')
const select=(label,attr,pairs,val)=>`<label class="field">${label}<select ${attr}>${options(pairs,val)}</select></label>`
const priceRow=(label,value,cls='')=>`<div class="between line ${cls}"><span>${label}</span><strong>${value}</strong></div>`
const key='yl-concierge:v1'
const seed=[
  {id:'YL-0612',name:'林小禾',date:'2026-06-12',title:'永联水乡 · 夏日亲子游',prefs:['农耕体验','自然漫步','轻松慢游'],total:682000,number:10,source:'上次来小朋友尤其喜欢农耕课，希望多留点自由时间，餐食清淡一些。',projects:['江南农耕园','稻香湿地栈道'],notes:'偏好双床房、清淡餐，喜欢小团慢游',settled:true,days:2},
  {id:'YL-0328',name:'周云朵',date:'2026-03-28',title:'永联水乡 · 园区参访',prefs:['园区参访','团队拓展'],total:765000,number:20,source:'这次公司考察，想让同事们一起做点团队游戏。',projects:['水乡文化展厅','协作挑战馆'],notes:'午餐不吃辣，偏好集体活动',settled:true,days:1}
]
function create(index=0,history=seed,n=1){
  const source=YL.samples[index]?.[1]||''
  const {req,issues}=YL.parse(source)
  return {n,id:'YL-'+String(2600+n),history,index,source,extracted:source,draft:req,issues,r:null,title:'',manual:null,rain:false,custom:{},selected:[],rate:12,quoted:false,roster:[],meet:{place:'永联游客中心南门',time:'08:45',guide:'小禾导游',code:'YL-SOS-01'},docs:false,entries:[],settled:false}
}
let d=create(),page=0,activeDay=0,filter=false,saveOK=true,toastTimer
let lastSaved=null,stale=false,loadFailed=false
try{
  lastSaved=localStorage.getItem(key)
  if(lastSaved!==null){
    const loaded=JSON.parse(lastSaved)
    if(!loaded?.draft||!Array.isArray(loaded.history)||!Array.isArray(loaded.entries)||!loaded.id)throw Error('无法识别存档')
    d=loaded;page=Number.isInteger(d.page)&&d.page>=0&&d.page<6?d.page:0
  }
}catch{saveOK=false;loadFailed=lastSaved!==null}
function storageStatus(){
  const alert=$('#storageAlert')
  alert.hidden=saveOK&&!stale&&!loadFailed
  if(stale||loadFailed){
    $('#modal').close()
    document.querySelector('yl-handoff')?.shadowRoot.querySelector('dialog')?.close()
    $('main').inert=$('header').inert=true
    alert.innerHTML=note((loadFailed?'无法读取旧存档。原数据未覆盖，请检查存档格式。':'本机记录已被其他页面更改。旧页已暂停编辑和导出，重新载入将放弃此页未保存的输入。')+
      btn('reload','重新载入本机记录','reset','outline'),'warn')
  }else if(!saveOK){
    alert.innerHTML=note('本次修改尚未写入本机。请勿关闭页面，检查存储权限或空间，重试成功后再导出。'+btn('retry','重试保存','saved','outline'),'warn')
  }
  if($('#saved'))$('#saved').innerHTML=saveOK&&!stale?ic('saved',17)+'已存本机':ic('alert',17)+(stale?'旧页已暂停':'未保存')
  const wasUnsaved=document.body.classList.contains('unsaved')
  const unsaved=!saveOK||stale||loadFailed
  document.body.classList.toggle('unsaved',unsaved)
  if(wasUnsaved!==unsaved&&$('#versionSlot')){
    $('#versionSlot').innerHTML=versionBar()
    banner()
  }
}
function currentStorage(){
  if(stale||loadFailed)return false
  const raw=localStorage.getItem(key)
  if(raw===lastSaved)return true
  // 仅切换页面不产生业务冲突。直接比较本机内容，兼容无版号的旧存档。
  try{
    const normalize=s=>JSON.stringify({...JSON.parse(s),page:0})
    if(raw&&lastSaved&&normalize(raw)===normalize(lastSaved)){lastSaved=raw;return true}
  }catch{/* 存档不再可解析，同样暂停覆盖 */}
  stale=true;saveOK=false;storageStatus()
  return false
}
function checkStorage(){
  try{return currentStorage()}catch{saveOK=false;storageStatus();return !stale&&!loadFailed}
}
window.addEventListener('storage',e=>{if(e.key===key||e.key===null)checkStorage()})
function save(){
  d.page=page
  try{
    if(currentStorage()){
      const raw=JSON.stringify(d)
      if(raw!==lastSaved)localStorage.setItem(key,raw)
      lastSaved=raw;saveOK=true
    }
  }catch{saveOK=false}
  storageStatus()
}
function toast(msg){
  if(!saveOK||stale)msg=stale?'旧页已暂停，请重新载入':'尚未保存，暂停发放和导出，请重试保存'
  $('#toast').textContent=msg;$('#toast').classList.add('show')
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3000)
}
const modal=$('#modal')
let accept=null
function pop(title,body,action='',callback=null,wide=false){
  modal.className=wide?'wide':''
  modal.innerHTML=`<div class="head"><h2 id="dialogtitle">${title}</h2><button type="button" aria-label="关闭" data-action="close" class="plain">${ic('close')}</button></div><div class="modalbody">${body}<div id="msg" role="alert"></div></div>${action?`<div class="end buttons">${btn('close','取消','','outline')}${btn('accept',action,'','primary')}</div>`:''}`
  accept=callback
  if(!modal.open)modal.showModal()
}
const ask=(title,desc,action,fn)=>pop(title,`<p>${desc}</p>`,action,()=>{modal.close();fn()})
const fail=msg=>{if(modal.open){$('#msg').innerHTML=note(h(msg),'warn');$('#msg').scrollIntoView({block:'nearest'})}else toast(msg)}
const plan=()=>Flow.plan(d)
const quote=()=>Flow.quote(d)
const reconcile=()=>YL.reconciliation(d.entries,quote())
const changed=()=>!d.r||d.chat!==d.source||JSON.stringify(d.draft)!==JSON.stringify(d.r)||d.source!==d.extracted
const coachIssue=()=>d.coach?quote().rows[0].reason:''
const stage=()=>!d.r?'待确认需求':changed()?'需求变更待核对':d.settled?'已结算':coachIssue()?'用车待复核':d.docs?'出团材料已确认':d.quoted?'报价已确认':'待确认报价'
const batch=()=>crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').toUpperCase()
function ensureVersions(){
  d.batch ||= batch()
  d.versions ||= []
  Flow.prepareEntries(d)
  if(d.r&&d.quoted&&!d.qRev){
    const docs=d.docs
    Flow.confirm(d)
    if(docs&&!docErrors().length)Flow.confirm(d,true)
    d.legacy=true
  }
  if(d.docs&&d.delivery?.m!==d.mRev)d.delivery=Flow.nextDelivery(d)
}
ensureVersions()
const tabs=[['chat','需求采集'],['route','行程编排'],['money','比价报价'],['folder','出团材料'],['bill','费用结算'],['users','客户档案']]
$('#top').innerHTML=`<div class="brand"><svg width="39" height="39" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#087862"/><circle cx="25" cy="12" r="4" fill="#ffdc92"/><path d="M6 22Q10 22 15 13L21 20Q26 25 34 20M6 26Q12 23 19 26T34 25M11 31Q14 29 20 31T30 30" stroke="#fff" fill="none" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>永联私享</div><span class="product">行程报价与出团结算</span><div class="tools"><span id="saved"></span><span class="demo">合成数据</span><button class="plain reset" aria-label="重置示例" data-action="reset">${ic('reset',17)}<span>重置示例</span></button><button class="plain help" data-action="help" aria-label="使用说明">${ic('help',20)}</button></div>`
function banner(){
  const r=d.r||d.draft
  const range=YL.validDate(r.date)&&+r.days>=1&&+r.days<=3?`${r.date.replaceAll('-','.')}${+r.days>1?' – '+day(r.date,+r.days-1).slice(5).replace('-','.'):''}`:'日期待定'
  $('#banner').innerHTML=`<div class="tripid">团号 ${h(d.id)}<i></i><span><b></b>${saveOK&&!stale?stage():'存档待核'}</span></div>
  <h1>${h(d.title||YL.title(r))}<button class="plain" data-action="rename" aria-label="修改团名" ${d.settled?'disabled':''}>${ic('edit',17)}</button></h1>
  <div class="facts"><span>${ic('calendar')}${range}</span><span>${ic('time')}${r.days?h(r.days)+' 天 '+Math.max(0,+r.days-1)+' 晚':'天数待定'}</span><span>${ic('users')}${r.adults?people(r)+' 人':'人数待定'}</span><span>${ic('pin')}江苏 · 永联村</span></div>`
}
// 选中的出行日只记在当前标签页。选择日期不向另一页写业务记录。
const dayKey=key+':reading'
let reading,displayedDate,midnightTimer
try{reading=JSON.parse(sessionStorage.getItem(dayKey))}catch{}
function rememberDay(i){
  reading={batch:d.batch,date:Flow.dates(d.r)[i],today:Field.dateNow()}
  try{sessionStorage.setItem(dayKey,JSON.stringify(reading))}catch{}
}
function syncReadingDate(){
  const now=new Date()
  displayedDate=Field.dateNow(now)
  // 日期变过一次就结束上次手选，校准系统时钟后也不恢复过期的选择。
  if(reading&&reading.today!==displayedDate){
    reading=undefined
    try{sessionStorage.removeItem(dayKey)}catch{}
  }
  activeDay=d.r?Field.selectDay(d,reading,displayedDate):0
  clearTimeout(midnightTimer)
  if(d.r&&(page===1||page===3)){
    const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)
    midnightTimer=setTimeout(refreshReadingDate,midnight-now+50)
  }
}
// 手机隔夜回到前台时可能没有重新加载。只更新当日视图，保留待确认操作与名单输入。
function refreshReadingDate(){
  if(document.hidden||modal.open||Field.dateNow()===displayedDate)return
  const panel=page===1?$('.daybook'):page===3?$('#docQuick'):null
  if(!panel||!checkStorage()||!saveOK)return
  const action=panel.contains(document.activeElement)?document.activeElement.dataset.action:''
  const prior=activeDay
  syncReadingDate()
  if(page===1){
    panel.outerHTML=schedule()
  }else{
    panel.innerHTML=folio.docQuick(d,activeDay)
    MusterView.refresh(d,activeDay)
  }
  // 避免继续按回车时误改新日期的同名项目。
  const focus=action&&page===1&&prior!==activeDay?'day:'+activeDay:action
  if(focus)$('#work [data-action="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true})
  const info=page===1?$('.boarding'):$('.dispatch-date')
  $('#liveChange').textContent='日期已更新。'+Flow.dates(d.r)[activeDay]+' '+info.innerText
}
// 跨分钟只刷新受影响的控件，不覆盖正在填写的名单。
let coachTimer,lastIssue=''
function watchCoach(){
  clearTimeout(coachTimer)
  lastIssue=coachIssue()
  if(d.coach)coachTimer=setTimeout(refreshCoach,60010-Date.now()%60000)
}
function refreshCoach(){
  const prior=lastIssue
  watchCoach()
  if(!d.coach||lastIssue===prior||!checkStorage())return
  $('#rollRoot')?.dispatchEvent(new Event('coachchange'))
  banner()
  $('#versionSlot').innerHTML=versionBar()
  if(page===3&&$('#docActions')){
    const errors=docErrors()
    $('#docstate').innerHTML=docState(errors)
    $('#docActions').innerHTML=docActions(errors)
    $('#docStatus').textContent=docStatus()
    for(const el of $$('#docFiles .file'))el.disabled=!!lastIssue
  }
  if(page===2&&$('#supplier0')){
    const q=quote()
    $('#supplier0').outerHTML=CoachView.summary(d,q)
    for(const el of $$('#work [data-action=quoteZip],#work [data-action=clientQuote]'))
      el.disabled=!!lastIssue||!d.quoted&&!!(q.blocked.length||d.needsVendor?.length)
  }
  if(lastIssue&&modal.open&&$('#modal .verifyTools,#modal .preview,#issuedFiles'))modal.close()
  const hand=document.querySelector('yl-handoff')?.shadowRoot
  if(hand?.querySelector('dialog[open]'))hand.querySelector('#refresh').click()
  if(lastIssue){
    $('#toast').classList.remove('show')
    $('#liveChange').textContent='逐日用车待复核，暂停发放'
  }
}
function resumeView(){
  if(checkStorage()){refreshReadingDate();refreshCoach()}
}
window.addEventListener('pageshow',resumeView)
window.addEventListener('focus',resumeView)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumeView()})
modal.addEventListener('close',refreshReadingDate)
function render(go=false,operation=null){
  ensureVersions()
  syncReadingDate()
  document.body.dataset.page=page
  save();banner()
  if(!$('#tabs').children.length)$('#tabs').innerHTML=tabs.map(([k,t],i)=>`<button type="button" data-action="go:${i}">${ic(k,19)}${t}</button>`).join('')
  $$('#tabs button').forEach((el,i)=>i===page?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current'))
  const need=page>0&&page<5&&!d.r
  const unquoted=(page===3||page===4)&&!d.quoted
  const held=d.r&&changed()&&page>0&&page<5
  const content=held?holdPanel():need||unquoted?
    `<section class="panel empty">${ic(need?'clipboard':'money',38)}<h2>${need?'请先确认本团需求':'请先确认整团报价'}</h2><p>${need?'核对客户、日期、人数和偏好后，即可自动编排行程并试算价格。':'出团材料和对账单需要已确认的供应方与成本明细。'}</p>${primary(need?'go:0':'go:2',need?'核对需求':'核对报价')}</section>`:
    [intake,schedule,pricing,documents,expenses,profiles][page]()
  const work=`<div id="versionSlot">${versionBar()}</div>`+content
  folio.mount($('#work'),work,operation)
  watchCoach()
  if(go) window.scrollTo(0,0)
}
function go(n){page=n;$('#toast').classList.remove('show');render(true)}
function record(){
  return {id:d.id,name:d.r.name,date:d.r.date,title:d.title,source:d.chat,projects:plan().ids.flat().map(id=>YL.sites[id].name),prefs:d.r.prefs,notes:d.r.notes,number:people(d.r),days:d.r.days,total:quote().total,settled:d.settled}
}
function history(){return d.quoted?[record(),...d.history]:d.history}
function previous(r){
  const list=d.history.filter(x=>x.name===r.name.trim()).sort((a,b)=>b.date.localeCompare(a.date))
  if(!list.length) return `<div class="muted">未匹配到同名客户，确认首份报价后会建立档案。</div>`
  const item=list[0]
  return `<div class="between"><div class="person"><div class="avatar">${h(r.name.trim()[0])}</div><div><b>${h(r.name.trim())}</b> ${tag('同名参考')}<small>上次出行　${item.date.replaceAll('-','.')}　${item.number} 人</small></div></div><div class="oldmoney"><b>${money(item.total)}</b><small>上次${item.settled?'成交额':'报价'}</small></div></div><div class="muted prior">${h(item.notes||item.prefs.join('、')||'暂无备注')}</div><small>仅作历史建议。请确认同一客户，并重问人数、预算和本次接待要求。</small>`
}
function chips(r){
  return prefs.map((v,i)=>`<button type="button" class="chip" data-action="pref:${i}" aria-pressed="${r.prefs.includes(v)}">${r.prefs.includes(v)?ic('check',14):''}${v}</button>`).join('')
}
function budgetField(r){
  const head=r.budgetBasis==='head'
  const k=head?'perHead':'budget'
  return `<div class="budgetField"><label class="field" for="limit">${head?'人均':'整团'}预算（元）</label>
    ${btn('basis',head?'改整团':'改人均','','link')}
    <input type="number" id="limit" data-r="${k}" min="1" value="${h(r[k])}" placeholder="${head?'请填写':'未指定'}"></div>`
}
function questions(){
  const {required,check}=Flow.questions(d.draft,d.source,d.issues)
  const section=(label,items)=>items.length?[label,...items.map((x,i)=>(i+1)+'. '+x),'']:[]
  const lines=['您好，为安排这次永联行程，想和您核实以下事项。','',
    ...section('报价前请补充',required),...section('接待与备选安排',check)]
  return {required,check,text:lines.join('\r\n')}
}
function inquiry(){
  const list=questions()
  pop('询单核对 · 本机草稿',note('根据本次表单整理，未读取外部消息。请删改后另行沟通。')+
    '<textarea class="askText" id="askText" aria-label="追问清单" rows="12">'+h(list.text)+'</textarea>'+
    '<small>仅下载当前编辑的文字，不含内部成本、旧档案和名单。</small>','下载追问清单',()=>{
      const body=$('#askText').value.trim()
      if(!body)return fail('请保留要核对的问题')
      download(d.id+'-追问清单.txt',new Blob(['\ufeff',body],{type:'text/plain;charset=utf-8'}));modal.close()
    })
}
function nextQuestions(){
  if(d.source.trim()&&d.source!==d.extracted)return '<div>原文已改，重新提取后再核对追问清单。</div>'
  const {required,check}=questions()
  return `<div><b>${required.length?'报价前需补充 '+required.length+' 项':'接待核对 '+check.length+' 项'}</b><small>${h(required[0]||check[0])}</small></div>${btn('inquiry','查看追问清单','clipboard','outline')}`
}
function intake(){
  const r=d.draft
  return `<div class="columns intake"><div class="stack">
    <section class="panel inputpanel">
    ${head('chat','客户沟通记录',`<label class="samples">切换示例 ${ic('down',15)}<select id="sample" aria-label="切换示例"><option value="" selected disabled>选择模拟询单</option>${options(YL.samples.map(([s],i)=>[i,s]),-1)}</select></label>`)}
    <div class="textwrap"><textarea id="source" aria-label="客户沟通记录" maxlength="3000" placeholder="粘贴虚构微信沟通记录，例如姓名、出发日期、人数和游玩偏好…">${h(d.source)}</textarea><div class="textbar">${btn('clear','清空','trash')}<span id="length">${d.source.length} / 3000</span></div></div>
    <div class="between actionbar"><span class="muted" id="parseStatus">${ic('saved',16)}${!d.source.trim()?'可粘贴沟通记录或手工填表':d.extracted===d.source?'本地规则识别，信息不上传':'原文有变动，请重新提取'}</span>${btn('extract','提取需求','sparkle','primary')}</div>
    <div class="followup between"><small>客户只改了一项？保留其余表单内容。</small>${btn('supplement','补充沟通','plus','link',d.settled)}</div>
    <div class="questions between" id="questions">${nextQuestions()}</div>
    </section>
    <section class="panel priorpanel">${head('history','复购参考',btn('go:5','客户档案'+ic('right',14),'','link'))}<div id="previous">${previous(r)}</div></section>
    </div>
    <section class="panel reqpanel">${head('clipboard','需求确认',btn('rules','识别规则','help','subtle'))}
    <div class="grid3">
    ${field('客户称呼','data-r="name" maxlength="20" placeholder="请填写"',r.name)}
    ${field('出发日期','type="date" data-r="date" min="2000-01-01" max="2099-12-31"',r.date)}
    ${select('行程时长','data-r="days"',[['','请选择'],[1,'1 天 0 晚'],[2,'2 天 1 晚'],[3,'3 天 2 晚']],r.days)}
    ${field('成人（人）','type="number" data-r="adults" min="1" max="60" placeholder="请填写"',r.adults)}
    ${field('儿童（人）','type="number" data-r="children" min="0" max="59"',r.children)}
    ${budgetField(r)}
    </div>
    <div class="prefblock"><div class="label">行程偏好 <span>可多选</span></div><div class="chips" id="chips">${chips(r)}</div></div>
    <div class="requirements">${select('住宿房型','data-r="room"',[['2','双床房'],['1','单人间']],r.room)}
    ${field('接待备注','data-r="notes" placeholder="接送、饮食、过敏等" maxlength="300"',r.notes)}</div>
    <div id="intakeIssues">${intakeIssues()}</div>
    <div class="between actionbar confirmbar"><span class="muted" id="summary">${summary()}</span>${primary('confirmReq',changed()?'确认并编排行程':'查看行程')}</div></section>
  </div>`
}
function summary(){
  const r=d.draft
  return `共 <b>${r.adults&&r.children!==''?people(r):'—'}</b> 人　·　${r.budgetBasis==='head'?'整团 '+(r.budget?money(+r.budget*100):'待核'):'<b>'+r.prefs.length+'</b> 项偏好'}`
}
function intakeIssues(){
  let a=[...d.issues,...validate(d.draft)]
  if(d.source.trim()&&d.extracted!==d.source)a.unshift('沟通原文已改，确认前请重新提取')
  if(+d.draft.days>1&&d.draft.adults!==''&&+d.draft.children&&(+d.draft.room===1||+d.draft.children>+d.draft.adults))a.push('过夜儿童须与成人同房，请调整房型或人数')
  const option=d.draft.budgetUnclear?btn('noBudget','暂不设预算','','outline'):''
  return a.length?note(a.map(h).join('。')+option,'warn'):''
}
function parseInput(){
  if(!d.source.trim())return toast('请先粘贴一段虚构的客户沟通记录')
  const update=()=>{
    const {req,issues}=YL.parse(d.source)
    d.draft=req;d.issues=issues;d.extracted=d.source
    render();toast(validate(req).length?'已提取，请补全缺失项':'已提取需求，请核对后确认')
    if(window.innerWidth<820) $('.reqpanel').scrollIntoView({block:'start'})
  }
  if(d.r&&changed())ask('整段重新提取','会覆盖已编辑的需求草稿，没提到的日期、人数或备注可能丢失。只改一项请点取消后使用「补充沟通」。','整段重新提取',update)
  else update()
}
function supplement(){
  const replace=d.source!==d.extracted
  const previous=d.extracted||''
  const text=replace?(d.source.startsWith(previous)?d.source.slice(previous.length).trim():d.source):''
  const display=(r,k)=>k==='prefs'?r.prefs.join('、'):k==='room'?(r.room==='1'?'单人间':'双床房'):
    k==='budget'?(r.budgetUnclear?'金额待核':(r.budgetBasis==='head'?'人均 '+r.perHead+' 元 · ':'')+(r.budget?'整团 '+r.budget+' 元':'未给预算')):r[k]
  function read(){
    const raw=$('#addition').value.trim()
    if(!raw)throw Error('请粘贴本次补充内容')
    const source=[previous,raw].filter(Boolean).join('\n')
    if(source.length>3000)throw Error('合并后沟通记录超过 3000 字，请精简后重试')
    const {r,issues}=Flow.supplement(d.draft,raw)
    const rows=Object.entries({name:'称呼',date:'出发',days:'天数',adults:'成人',children:'儿童',budget:'预算',room:'房型',prefs:'偏好',notes:'备注'})
      .map(([k,title])=>[title,display(d.draft,k)||'待核',display(r,k)||'待核']).filter(([,a,b])=>a!==b)
    return {r,source,issues,rows}
  }
  pop('补充沟通 · 核对本次变更',`<small>仅填写新增的模拟或脱敏消息。对照下方变更，原记录保留。未识别和有歧义的内容请回表单核实。</small>
    <textarea class="askText" id="addition" aria-label="本次补充沟通" maxlength="2000" rows="4" placeholder="例如，改成 7 大 4 小，预算调整到 11000 元，其他不变。">${h(text)}</textarea>
    <div id="patchPreview" aria-live="polite"></div>`,'仅更新草稿',()=>{
      const {r,source,issues,rows}=read()
      if(d.draft.budgetUnclear&&!r.budgetUnclear)resolveBudget()
      d.draft=r;d.source=d.extracted=source
      d.issues=[...new Set([...d.issues,...issues,...(!rows.length?['本条仅追加到原文，未自动修改字段，请人工核对']:[])])]
      modal.close();render();toast('已追加原文，确认需求后才会重算')
      if(window.innerWidth<820)$('.reqpanel').scrollIntoView({block:'start'})
    },true)
  const show=()=>{
    $('#msg').textContent=''
    try{
      const {rows,issues}=read()
      $('#patchPreview').innerHTML=(rows.length?table(['字段','当前','补充后'],rows):note('未识别到明确的字段变更，仅追加原文，请手工核实。','warn'))+
        (issues.length?note(issues.map(h).join('。'),'warn'):'')
    }catch(e){$('#patchPreview').innerHTML=$('#addition').value?note(h(e.message),'warn'):''}
  }
  $('#addition').oninput=show;show();$('#addition').focus()
}
function holdPanel(){
  return `<section class="panel empty">${ic('alert',32)}<h2>需求有修改，已暂停使用原版</h2>
    <p>原记录仍保留。请核对需求后再报价、制作材料或结算。${d.settled?'已结算团须先撤销结算。':''}</p>
    <div class="buttons">${primary('go:0','核对需求草稿')}${btn('discard','放弃草稿，恢复原版','','outline')}${d.settled?btn('unsettle','撤销结算','','link'):''}</div></section>`
}
const lastMaterial=()=>d.versions.findLast(x=>x.m)
const signed=v=>(v>0?'+':v<0?'−':'')+money(Math.abs(v))
const folio=createFolio({ic,btn,note,head,priceRow,tag,primary,signed,budgetLabel,supplyAlert})
function versionBar(){
  if(!d.r)return ''
  const held=changed()
  return (held||page>0&&page<5||lastMaterial()?folio.revision(d,held,saveOK&&!stale&&!loadFailed):'')+
    (coachIssue()?note(h(coachIssue())+'。暂停发放，请到「比价报价」复核逐日用车。','warn'):'')+
    (!held&&page>0&&page<5&&d.needsVendor?.length?note(d.needsVendor.map(k=>cats[k]).join('、')+' 原选择供应量不足，已按可接待最低价试算。请到比价页点选供应商或「选最低价」确认。','warn'):'')
}
function diffTable(a,b){
  const group=x=>x.adults+' 成人 / '+x.children+' 儿童'
  const schedule=x=>x?x.date+' · '+(x.stops.join('，')||'暂无体验，暂作自由活动')+' · '+x.end+' 结束 · 车程 '+x.drive+' 分钟':'无'
  const lines=[
    ['团名',a.title,b.title],['客户称呼',a.name,b.name],['人数',group(a),group(b)],['住宿',a.room,b.room],
    ['雨天',a.rain.join('、')||'无',b.rain.join('、')||'无'],
    ...Array.from({length:Math.max(a.days.length,b.days.length)},(_,i)=>['第 '+(i+1)+' 天',schedule(a.days[i]),schedule(b.days[i])]),
    ['未满足偏好',a.unmet.join('、')||'无',b.unmet.join('、')||'无'],
    ['接待备注',a.notes||'无',b.notes||'无'],
    ...a.rows.map((row,k)=>{
      const item=v=>!v.qty?'无需计费':v.name+' · '+v.qty+' × '+v.val+' '+v.unit+' · '+money(v.amount)+'（限 '+v.cap+(k===1?' 间':' 人')+'）'+(v.label||'')+(v.until?' 至 '+v.until:'')
      return [cats[k],item(row),item(b.rows[k])]
    }),
    ['成本',money(a.cost),money(b.cost)],['服务费',a.rate+'% · '+money(a.fee),b.rate+'% · '+money(b.fee)],
    ['整团价',money(a.total),money(b.total)],['总预算',a.budget?money(a.budget*100):'未给预算',b.budget?money(b.budget*100):'未给预算']
  ]
  if(a.meet&&b.meet)lines.push(['集合及应急',Object.values(a.meet).join(' · '),Object.values(b.meet).join(' · ')])
  const delta=lines.filter(([,x,y])=>x!==y)
  const changes=a.roster&&b.roster?Flow.members(a.roster,b.roster):[]
  return `<div class="delta">整团价 ${money(a.total)} → ${money(b.total)}　<b>${signed(b.total-a.total)}</b></div>`+
    (changes.length?note(changes.map(h).join('<br>'),'warn'):'')+
    (delta.length?table(['变更项','原版','本次'],delta):'<p>计价、行程与适用的集合信息一致。</p>')+
    '<details><summary>逐项核对全部条件</summary>'+table(['项目','原版','本次'],lines)+'</details>'
}
function compare(){
  const versions=d.versions,now=Flow.snapshot(d,true)
  const items=versions.map((x,i)=>[i,Flow.version(x)+' · '+new Date(x.time).toLocaleString('zh-CN',{hour12:false})]).reverse()
  const index=versions.findLastIndex(x=>x.m&&(!d.docs||x.m!==d.mRev))
  const base=index>=0?index:Math.max(0,versions.length-(d.quoted?2:1))
  const view=i=>diffTable(versions[i],now)+(!versions[i].roster?'<small>报价版本不含人员明细，比较名单请选带 M 的版本。</small>':'')
  pop('版本对照 · 内部核对',select('对照版本','id="baseVersion"',items,base)+
    '<p>与当前'+(d.docs?Flow.version(now):'工作稿')+'比较。Q 为报价，M 为出团材料。旧文件无法自动收回。</p><div id="diff">'+view(base)+'</div>','',null,true)
  $('#baseVersion').onchange=e=>$('#diff').innerHTML=view(+e.target.value)
}
function departureFields(groups){
  return groups.map(({kind,need})=>`<fieldset><legend>${kind}减少 ${need} 人 · 勾选已核实退出者</legend>
    <div class="picklist">${d.roster.map((x,i)=>x.kind===kind?`<label class="check"><input type="checkbox" data-leave="${i}">${h(x.name)} · ${h(x.contact)} ${x.room?' / '+h(x.room)+' 房':''}</label>`:'').join('')}</div></fieldset>`).join('')
}
const selectedDepartures=()=>$$('#modal [data-leave]:checked').map(el=>+el.dataset.leave)
function resolveDepartures(){
  const groups=Flow.pendingDepartures(d)
  if(!groups.length)return fail('请先核对名单、报价和结算状态')
  const update=()=>Flow.resolveDepartures(d,selectedDepartures())
  pop('核对退出者',note('当前需求已是 '+people(d.r)+' 人。只调整名单和分房，人数不再扣减，报价、费用保持不变。请人工核实同住关系。')+
    departureFields(groups)+'<div id="departurePreview" aria-live="polite"></div>','已核实，更新名单',()=>{
      const next=update()
      d=next;modal.close();go(d.quoted?3:2);toast('已按原人数更新名单，请复核分房')
    },true)
  for(const box of $$('#modal [data-leave]'))box.onchange=()=>{
    const preview=$('#departurePreview')
    $('#msg').textContent=''
    try{
      const next=update(),errors=YL.rosterIssues(next.roster,next.r)
      preview.innerHTML=note(Flow.members(d.roster,next.roster).map(h).join('<br>'))+
        (errors.length?note(errors.slice(0,3).map(h).join('，'),'warn'):'')
    }catch(e){preview.innerHTML=note(h(e.message),'warn')}
  }
}
function confirmReq(sameCustomer=false){
  if(!changed())return go(1)
  if(d.source.trim()&&d.source!==d.extracted)return toast('原文已修改，请先点击“提取需求”')
  if(d.r&&d.draft.name.trim()&&d.draft.name.trim()!==d.r.name&&!sameCustomer){
    return pop('请核对客户和团号',note(h(d.r.name)+' → '+h(d.draft.name)+'，不能自动沿用原团名单、费用与附件。','warn')+
      '<p>另一位客户请另开新团。如果只是同一团更正称呼，可保留原团号和数据，后续重新确认报价。</p>'+
      btn('splitTrip','按新客户另开团','plus','primary full')+
      btn('sameCustomer','已核实为同一团，仅更正称呼','','outline full',d.settled))
  }
  if(d.settled)return fail('已结算团请从客户档案新建行程，或先撤销结算')
  const r=d.draft,errs=validate(r)
  if(errs.length)return fail(errs[0])
  const initial=Flow.change(d,r,[],sameCustomer)
  const apply=next=>{
    d=next
    go(1);toast('已按偏好和资源约束编排 '+plan().count+' 个项目')
  }
  if(!d.r&&!d.issues.length)return apply(initial)
  const smaller=d.r?Flow.reductions(d,r):[]
  const choices=departureFields(smaller)
  const before=d.r&&Flow.snapshot(d,true)
  const view=next=>{
    const errors=YL.rosterIssues(next.roster,r)
    return (errors.length?note('保留待核名单，制作材料前请处理。'+h(errors.slice(0,2).join('，')),'warn'):'')+
      (before?diffTable(before,Flow.snapshot(next,true)):'')
  }
  pop('确认本团需求',d.issues.map(h).join('。')+`<p>请核实 ${h(r.name)} 一行 ${people(r)} 人，${h(r.date)} 出发，共 ${r.days} 天。</p>`+
    (d.r?note('将撤销报价与材料确认，保留询价、费率、原费用和在团人员。请重新核对房间、资源及特殊需求。'+(d.coach&&!initial.coach?'改期或变更天数将移除逐日回执，须重新选择用车。':''),'warn'):'')+
    choices+(choices?'<small>身份未明可暂不选，稍后点「核对退出者」补认。保留原人员，确认材料前须核实同住关系。</small>':'')+
    '<div id="changePreview">'+view(initial)+'</div>','已核实，编排行程',()=>{
      const next=Flow.change(d,r,selectedDepartures(),sameCustomer)
      modal.close();apply(next)
    },!!d.r)
  for(const box of $$('#modal [data-leave]'))box.onchange=()=>{
    try{$('#changePreview').innerHTML=view(Flow.change(d,r,selectedDepartures(),sameCustomer));$('#msg').textContent=''}
    catch(e){box.checked=false;fail(e.message)}
  }
}
function leave(){
  const pick=()=>{const i=+$('#who').value,x=d.roster[i],r={...d.r},k=x.kind==='成人'?'adults':'children'
    r[k]=String(+r[k]-1)
    return Flow.change(d,r,[i])
  }
  const choices=d.roster.map((x,i)=>[i,x.name+' · '+x.contact+' · '+x.kind+(x.room?' / '+x.room+' 房':'')])
  if(YL.rosterIssues(d.roster,d.r).length)return fail('请先在出团材料核对现有名单和分房')
  pop('团员退出',select('按姓名和联络代号确认退出者','id="who"',[['','请选择'],...choices],'')+
    note('自动扣减对应人数，原报价和材料确认将撤销。换房建议需人工核实同住关系。','warn')+
    '<div id="leavePreview"></div>','确认退出并重算',()=>{
      if(!$('#who').value)return fail('请先选择退出者')
      const next=pick()
      modal.close();d=next;go(2);toast('名单与报价已重算，请核对变更')
    },true)
  $('#who').onchange=()=>{
    $('#msg').textContent='';$('#leavePreview').innerHTML=''
    if(!$('#who').value)return
    try{
      const next=pick()
      $('#leavePreview').innerHTML=folio.exitPreview(d,next)+diffTable(Flow.snapshot(d,true),Flow.snapshot(next,true))
    }
    catch(e){fail(e.message)}
  }
}
function freeDays(p){
  return p.days.flatMap((v,i)=>v.visits.length?[]:['第 '+(i+1)+' 天（'+v.date+'）']).join('、')
}
function compareSpread(){
  const next=Flow.redistribute(d)
  if(!next)return fail('当前无可用的跨日调整方案')
  const counts=x=>Flow.plan(x).days.map(v=>v.visits.length).join(' / ')
  const prompt='每天的体验数从 '+counts(d)+' 变为 '+counts(next)+'。保留原项目和计费基数，跨日调整会改变时间。请重新核实场次与交通。'
  pop('比较跨日调整',note(prompt)+
    (d.quoted?note('应用后原报价和出团材料确认将撤销。取消可保留当前版。','warn'):'')+
    diffTable(Flow.snapshot(d,true),Flow.snapshot(next,true))+supplyAlert(Flow.quote(next)),
    '采用跨日调整',()=>{d=next;modal.close();render();toast('已调整项目日期，请核实时间及受影响的回价')},true)
}
function schedule(){
  const p=plan(),r=d.r,wet=Flow.weather(d)
  const matched=r.prefs.filter(v=>!p.unmet.includes(v))
  const exclusions=p.unmet.map(v=>{
    const resources=YL.sites.filter(s=>prefs[s.tag]===v)
    const reasons=[...new Set(resources.flatMap(s=>p.days.map(x=>YL.block(s,r,x.date,wet.includes(x.date)))))]
    return v+'（'+(reasons.filter(Boolean).concat(reasons.includes('')?['其余时段未排入']:[]).join('、'))+'）'
  })
  return folio.schedule(d,activeDay,{empty:freeDays(p),matched,exclusions})
}
function replaceSite(index){
  const p=plan(),id=p.ids[activeDay][index]
  const body=YL.sites.filter(s=>s.id!==id).map(s=>{
    let err='',impact=''
    try{
      const ids=structuredClone(p.ids);ids[activeDay][index]=s.id
      const alt=YL.route(d.r,Flow.weather(d),ids),ev=alt.days[activeDay].events.find(x=>x.site===s.id)
      impact=clock(ev.at)+'–'+clock(ev.end)+' · 全团 '+signed(Flow.quote(d,alt).total-quote().total)+' · 当天结束 '+clock(alt.days[activeDay].events.at(-1).at)
    }
    catch(e){err=e.message}
    return `<div class="between optionrow"><div><b>${s.name}</b>　${s.indoor?'室内':'户外'}<small>${clock(s.open)}–${clock(s.close)} · ${s.len} 分钟 · 成人 ¥${s.a} / 儿童 ¥${s.c}</small>${err?`<small class="error">${h(err)}</small>`:`<small>${impact}</small>`}</div>${btn('swap:'+index+':'+s.id,'选用','','outline',!!err)}</div>`
  }).join('')
  pop('替换'+YL.sites[id].name,body)
}
function budgetLabel(q,confirmed=d.quoted){
  if(q.blocked.length&&!confirmed)return (q.diff===null?'未给预算 · ':'')+'所选回价不可用，请复询或改选'
  return q.diff===null?'未给预算':q.diff>0?'超出预算 '+money(q.diff):'预算结余 '+money(-q.diff)
}
function supplyAlert(q,confirmed=d.quoted){
  if(!q.blocked.length)return ''
  const reasons=q.blocked.map(x=>cats[x.k]+' · '+x.name+'（'+x.reason+'）')
  return note(reasons.map(h).join('<br>')+'<br>'+(confirmed?'这是已确认记录，回价条件变化需人工核实，系统不会取消原报价。':'有无效回价。所列金额仅作内部参考，不能确认或下载报价。'),'warn')
}
function reply(k){
  const g=quote().groups[k],unit=k===1?'间':'人'
  const rows=g.map(x=>{
    const key=k+'-'+x.j
    return `<div class="replyRow"><div class="between"><b>${h(x.name)}</b><small>需 ${x.need} ${unit} · 上限 ${x.limit} ${unit}</small></div>
      <div class="replyFields">
      ${select('回价状态','data-reply="'+key+'"',[['sample','参考价'],['pending','待回价'],['manual','人工回价'],['none','无供应']],x.status)}
      ${field(x.unit,'data-answer="'+key+'" type="number" min="1"',x.val)}
      ${field('本次可供（'+unit+'）','data-cap="'+key+'" type="number" min="0" max="'+x.limit+'"',x.cap)}
      ${field('有效至（可空）','data-until="'+key+'" type="date" min="2000-01-01" max="2099-12-31"',x.until)}
      </div>
      ${x.reason?'<small class="error">'+h(x.reason)+'</small>':''}
      ${x.outdated?'<label class="check"><input type="checkbox" data-renew="'+key+'">已按本次条件重新询价</label>':''}</div>`
  }).join('')
  pop(cats[k]+' · 询价记录',`<div class="rfq"><div class="between"><b>询价文字草稿</b>${btn('rfq:'+k,'下载 TXT','download','link')}</div>
    <p>${h(Flow.spec(d,k))}</p></div><small>仅限模拟或脱敏回价。选「人工回价」录入价格和余量，有效日期含当天，留空表示未提供。切回参考价会恢复样例价和供应量。此处不发送消息或锁定资源。</small>${rows}`,'保存询价记录',()=>{
    const custom={...d.custom},responses={...d.responses}
    for(const x of g){
      const id=k+'-'+x.j,get=name=>$('#modal [data-'+name+'="'+id+'"]')
      const status=get('reply').value
      if(status==='manual'){
        const price=+get('answer').value,cap=get('cap').value,until=get('until').value
        if(!Number.isInteger(price)||price<1||price>(k===3?100:99999))return fail(x.name+' 单价须为正整数，折扣不超过 100%')
        if(cap===''||!Number.isInteger(+cap)||+cap<0||+cap>x.limit)return fail(x.name+' 可供量须为 0–'+x.limit+' 的整数')
        if(get('until').validity.badInput||until&&!YL.validDate(until))return fail('请核对有效日期')
        const renew=get('renew')
        if(renew&&!renew.checked){
          if(price!==x.val||+cap!==x.cap||until!==x.until)return fail('请勾选已重新询价，或将状态改成待回价')
          continue
        }
        custom[id]=price
        responses[id]={status,price,cap:+cap,until,spec:Flow.spec(d,k)}
      }else if(status==='sample'){
        if(responses[id])delete custom[id]
        delete responses[id]
      }
      else responses[id]={status}
    }
    d.responses=responses;d.custom=custom
    modal.close();render();toast('已记录回价，请核对可用量及整团报价')
  },true)
  for(const el of $$('#modal [data-reply]')){
    const refresh=()=>{
      const group=el.closest('.replyRow')
      group.querySelectorAll('input').forEach(x=>x.disabled=el.value!=='manual')
    }
    el.onchange=refresh;refresh()
  }
}
function pricing(){
  const q=quote(),r=d.r,low=YL.cheapest(q.groups)
  const amounts=[r.days+' 车天',Math.ceil(people(r)/+r.room)+' 间 × '+(+r.days-1)+' 晚',people(r)+' 人 × '+(2*r.days-1)+' 餐','票面 '+money(plan().tickets*100)]
  const groups=q.groups.map((g,k)=>!k&&d.coach?CoachView.summary(d,q):`<div class="supplier" id="supplier${k}" tabindex="-1"><div class="between"><h3>${ic(['car','bed','meal','ticket'][k],18)} ${cats[k]} <span>${g[0].qty?folio.label(k,+r.days):''}</span></h3><div class="buttons"><span class="muted">${amounts[k]}</span>${g[0].qty?btn('reply:'+k,'询价记录','clipboard','link',d.quoted):''}</div></div>
    ${!g[0].qty?'<p class="muted">本团无需此项费用</p>':`<div class="offers">${g.map(x=>{
      const on=d.selected[k]===x.j
      const canCompare=d.quoted&&!on&&!x.reason&&!d.settled
      return `<button class="offer ${canCompare?'can-compare':''}" data-action="vendor:${k}:${x.j}" aria-pressed="${on}" ${x.reason||d.quoted&&!canCompare?'disabled':''} ${canCompare?'aria-haspopup="dialog"':''}>
      <b>${x.name}</b><span>${x.val} ${x.unit}</span>
      <strong>${money(x.amount)}</strong><small>${h(x.label)}${x.until?' · 至 '+h(x.until):''}${!x.reason?' · '+x.cap+(k===1?' 间':' 人'):''}</small>${x.reason?`<small class="error">${h(x.reason)}</small>`:canCompare?`<small class="trial">试换 ${signed(x.amount-q.rows[k].amount)}</small>`:d.quoted&&on?'<small>本版选用</small>':x.j===low[k]?'<small>可选最低价</small>':'<small>可接待</small>'}</button>`
    }).join('')}</div>`}</div>`).join('')
  const budget=budgetLabel(q)
  return `<div class="columns wideleft pricing"><section class="panel">${head('money','供应商比价',`<div class="buttons">${btn('rates','修改询价','edit','link',d.quoted)}${btn('cheap',d.coach?'其他项最低价':'选最低价','','outline',d.quoted)}</div>`)}
    <div class="coach-entry"><div><b>${ic('car')} 临行留位复核</b><small>按天查余座、截止与到车时间，优先保留原车队。</small></div>${btn('coach',d.coach?'复核逐日用车':'用车替代预案','swap','primary',d.settled)}</div>
    <div class="trade-note">仅样例或人工回价，未预订。${d.settled?'已结算，本页只读。':d.quoted?'点「试换」先看影响。卡片差价仅含此项成本。':'点选方案后整团重算。'}</div>
    <div id="priceImpact">${folio.changeSummary(d,folio.changeBase(d),'pricing-note')}</div>
    ${groups}<small>合成询价，按整团容量筛选。车辆每天一台，餐饮含每日午餐与非末日晚餐。</small></section>
    <section class="panel aside">${head('bill','单团报价',tag(d.quoted?'已确认':'试算中'))}
    ${supplyAlert(q)}${q.rows.map(x=>`<div data-key="category-${x.k}">${priceRow(cats[x.k],money(x.amount))}</div>`).join('')}
    ${priceRow('资源总成本',money(q.cost),'subtotal')}
    ${priceRow(`<label>服务费 <input aria-label="服务费率" id="rate" type="number" min="0" max="100" value="${d.rate}" ${d.quoted?'disabled':''}> %</label>`,money(q.fee))}
    <div class="total"><span>${!d.quoted&&q.blocked.length?'无效回价 · 仅供内部参考':'整团报价'}</span><strong data-key="amount">${money(q.total)}</strong><div>人均约 ${money(q.each)}　·　${people(r)} 人</div></div>
    <div id="budgetLabel">${note(budget,q.diff>0?'warn':'')}</div>
    ${d.quoted?primary('go:3','制作出团材料'):btn('quote','确认报价','check','primary full')}
    ${btn('clientQuote','下载客户报价单','download','outline full',!!coachIssue()||!d.quoted&&!!(q.blocked.length||d.needsVendor?.length))}
    ${btn('quoteZip','内部报价与成本包','download','link full',!!coachIssue()||!d.quoted&&!!(q.blocked.length||d.needsVendor?.length))}
    ${d.quoted?btn('unlockQuote','撤销报价确认','','subtle full',d.settled):''}</section></div>`
}
function modifyRates(){
  const groups=quote().groups
  const status=groups.flat().some(x=>x.qty&&x.status!=='sample')?
    note('已记录状态的供应商在这里只读。请回到比价页，点该类别「询价记录」一起核对价格、可供量和有效期。'):''
  const price=x=>field(x.name+(x.status!=='sample'?' · '+x.label:''),
    `type="number" data-price="${x.k}-${x.j}" min="1"`,x.val,x.status!=='sample'?'disabled':'')
  pop('修改供应商询价',`<p class="muted">仅修改本团参考价，供应量按样例。填写整数单价，景点按票面百分比结算。</p>`+status+
    groups.map((g,k)=>!g[0].qty?'':!k&&d.coach?'<small>交通请在「复核逐日用车」中修改。</small>':`<h3>${cats[k]} · ${g[0].unit}</h3><div class="grid3">${g.map(price).join('')}</div>`).join(''),'保存并重算',()=>{
    let updates={}
    for(const inp of $$('[data-price]')){
      const id=inp.dataset.price,max=id[0]==='3'?100:99999
      if(d.responses?.[id])continue
      if(!Number.isInteger(+inp.value)||+inp.value<1||+inp.value>max)return fail('请输入 1–'+max+' 的整数')
      updates[id]=+inp.value
    }
    d.custom={...d.custom,...updates};modal.close();render();toast('已重算当前组合，可重新选最低价')
  },true)
}
function docErrors(){
  const errs=YL.rosterIssues(d.roster,d.r)
  if(d.coach&&quote().rows[0].reason)errs.unshift('逐日留位待复核，请返回比价报价')
  if(Object.values(d.meet).some(x=>!x.trim())||d.meet.time>'09:00')errs.unshift('请填写领队与集合信息，集合时间不能晚于 09:00')
  return errs
}
const docStatus=()=>coachIssue()?'暂停发放':d.docs?'已确认':'待核对'
function documents(){
  const errors=docErrors(),m=d.meet
  const diff=folio.changeBase(d)
  return `<div id="docQuick">${folio.docQuick(d,activeDay)}</div>
   ${MusterView.entry(d,activeDay)}
   <div class="columns wideleft documents ${d.docs?'issued':'checking'}">
   <div class="stack"><section class="panel doc-target" tabindex="-1" id="docRoster">
    ${head('users','名单与分房',btn('import','粘贴名单','upload','link',d.docs))}
    <div class="between actionbar">
    <span class="muted" id="roomSummary">${folio.roomSummary(d)}</span>
    <div class="buttons">${btn('mock','模拟名单','','subtle',d.docs)}${btn('rooms','自动分房','','outline',d.docs||d.r.days==='1')}</div></div>
    <div class="scroll list"><table class="roster"><thead><tr><th>姓名</th><th>类型</th><th>联络代号</th><th>房号</th><th></th></tr></thead>
    <tbody>${d.roster.map((x,i)=>`<tr>${['name','kind','contact','room'].map((k,j)=>{
      if(d.docs)return `<td>${h(k==='room'&&d.r.days==='1'?'—':x[k])}</td>`
      let a=`data-row="${i}" data-k="${k}" aria-label="第${i+1}行${['姓名','类型','联络代号','房号'][j]}" ${d.docs||k==='room'&&d.r.days==='1'?'disabled':''}`
      return `<td>${k==='kind'?`<select ${a}>${options([['成人','成人'],['儿童','儿童']],x[k])}</select>`:`<input ${a} maxlength="24" value="${h(x[k])}">`}</td>`
    }).join('')}<td><button aria-label="删除第${i+1}行" data-action="removeRow:${i}" class="subtle" ${d.docs?'disabled':''}>${ic('trash',16)}</button></td></tr>`).join('')}</tbody></table></div>
    ${btn('addRow','添加团员','plus','link',d.docs||d.roster.length>=60)}
    </section>
    <section class="panel doc-target" id="docMeet" tabindex="-1">${head('clipboard','首日集合与应急信息')}
    <div class="grid2">${[['place','集合地点'],['time','集合时间'],['guide','领队称呼'],['code','应急联络代号']].map(([k,l])=>field(l,`data-meet="${k}" maxlength="40" ${k==='time'?'type="time"':''}`,m[k],d.docs?'disabled':'')).join('')}</div></section></div>
    <section class="panel aside doc-target" id="docFiles" tabindex="-1">${head('folder','出团材料','<span class="tag" id="docStatus">'+docStatus()+'</span>')}
    ${d.r.notes?note('领队私下核实，通知不含此备注<br>'+h(d.r.notes),Flow.special(d.r)?'warn':''):''}
    <div id="docstate">${docState(errors)}</div>
    <div id="fileChanges">${documentLinks(diff)}</div>
    <div id="docActions">${docActions(errors)}</div>
    <small>内部整包含名单、分房和应急卡，仅限领队保管。团员包只含通知和行程。请勿录入真实个人信息。</small></section></div>`
}
function documentLinks(diff){
  const prev=diff?.a.m
  const paused=coachIssue()?'disabled':''
  return (prev?`<div class="file-caption between">对照 ${h(Flow.version(diff.a))} · 整套换版 ${btn('impact','查看影响','','link')}</div>`:'')+
    Out.names.map((v,i)=>`<button class="file" data-action="preview:${i}" ${paused}>${ic('note')}${v}${prev?tag(h(diff.docs[i].join('、')||'随版更新'),diff.docs[i].length?'orange':''):''}<span>预览 ${ic('right',15)}</span></button>`).join('')
}
function docState(errors){
  return errors.length?note(errors.slice(0,3).map(h).join('<br>')+(errors.length>3?' 等 '+errors.length+' 项':''),'warn'):note('人数、房间与儿童同住校验通过')
}
function docActions(errors){
  if(d.docs&&coachIssue())return btn('go:2','暂停发放 · 复核逐日用车','car','outline full')+btn('unlockDocs','修改名单与集合信息','','subtle full',d.settled)
  return d.docs?btn('guestZip','团员包 · 通知与行程','download','primary full')+btn('docsZip','内部整包 · 五份材料和两张表','folder','outline full')+btn('verifyFiles','核对手中材料','check','link full')+primary('go:4','归集费用与发票')+btn('unlockDocs','修改名单与集合信息','','subtle full',d.settled):
    btn('confirmDocs','确认名单与材料','check','primary full',!!errors.length)
}
function preview(i){
  pop(Out.names[i],(!d.docs?note('内部预览，信息尚未确认','warn'):'')+`<div class="preview">${Out.doc(d,plan(),quote(),i)}</div>`,'',null,true)
}
function verifyFiles(){
  if(!d.docs||changed()||docErrors().length)return fail('请先确认当前版材料')
  pop('核对手中材料',`<b>${h(d.id)} · ${h(Out.edition(d,true))}</b>
    ${select('准备交给谁','id="recipient"',[['guest','团员 · 通知与行程'],['internal','领队内部 · 五份材料及两张表']],'guest')}
    <label class="field">选择原始 ZIP，或多选解压后的 HTML、CSV
      <input id="issuedFiles" type="file" accept=".zip,.html,.csv" multiple>
    </label>
    <small>只选本应用的模拟材料。按内容在本页比对，不上传、不保存，核对结果不会标记为已发。</small>
    <div id="fileResult" role="status"></div>
    <div id="replaceFiles" hidden>${btn('freshFiles','下载所选用途的本版原件','download','outline full')}</div>`)
  const scope=$('#recipient'),input=$('#issuedFiles'),result=$('#fileResult'),retry=$('#replaceFiles')
  let sequence=0
  scope.onchange=()=>{sequence++;input.value='';result.textContent='';retry.hidden=true}
  input.onchange=async()=>{
    const files=Array.from(input.files),request=++sequence
    input.value='';retry.hidden=true;result.textContent=''
    if(!files.length||!checkStorage())return
    result.textContent='正在核对…'
    try{
      const report=await Out.verifyFiles(d,plan(),quote(),scope.value,files)
      if(sequence!==request||!modal.open||!result.isConnected||!checkStorage())return
      const count=report.matched+' / '+report.count
      const missing=report.missing.length?'缺本版原件　'+report.missing.join('、'):''
      result.innerHTML=report.ok?note('与本版一致　'+count+' 份，已齐。请再核实接收人。'):
        note(['暂缓分发　匹配 '+count+' 份',...report.issues,missing,'请改选原件，或下载本版后重试。'].filter(Boolean).map(h).join('<br>'),'warn')
      retry.hidden=report.ok
    }catch(e){
      if(sequence===request&&result.isConnected)result.innerHTML=note(h(e.message),'warn')
    }
  }
}
function openChecklist(){
  const list=Flow.checklist(d,Out.names)
  if(!list||changed())return fail('请先确认当前版出团材料')
  const group=(title,rows)=>rows.length?`<section class="verifyGroup"><h3>${title}</h3>
    <div class="verifyGrid">${rows.map(t=>`<label class="verifyItem"><input type="checkbox" data-task="${t.key}" ${t.done?'checked':''}>
    <span><b>${h(t.label)}</b><small>${h(t.hint)}</small></span></label>`).join('')}</div></section>`:''
  pop('领队核对 · '+h(Flow.version({q:d.qRev,m:d.mRev})),`
    <div class="verifyTools">
      <div class="between"><b id="checkStats" role="status"></b>${btn('leaderFile','内部打印单','download','link')}</div>
      <div class="between"><input type="search" id="filterCards" aria-label="查找材料或人员" placeholder="姓名、代号、房号或材料">
      <label class="check"><input id="pendingOnly" type="checkbox">仅待核</label></div>
    </div>
    <small>团号 ${h(d.id)} · ${h(Out.edition(d,true))}。这里只核材料与卡片，到场请用「转场点名」。下载不会标为已发。</small>
    ${list.previous?note('请替换 '+h(list.previous)+' 并停用更早的材料，每位在团人员都要核对新版卡。','warn'):''}
    ${group('五份材料',list.files)}
    ${group('已移出或更改身份 · 仅核停用旧卡',list.old)}
    ${group('在团人员 · 核对本版应急卡',list.cards)}
    <p id="verifyEmpty" hidden>没有符合筛选条件的待核项。</p>`,'完成并返回',()=>modal.close(),true)
  const refresh=()=>{
    const needle=$('#filterCards').value.trim().toUpperCase(),pending=$('#pendingOnly').checked
    let visible=0
    for(const row of $$('.verifyItem')){
      row.hidden=!row.textContent.toUpperCase().includes(needle)||pending&&row.querySelector('input').checked
      if(!row.hidden)visible++
    }
    for(const group of $$('.verifyGroup'))group.hidden=!group.querySelector('.verifyItem:not([hidden])')
    $('#verifyEmpty').hidden=visible>0
    const live=Flow.checklist(d,Out.names)
    $('#checkStats').textContent='已核 '+(live.tasks.length-live.left)+' / '+live.tasks.length+' · 待核 '+live.left
  }
  $('#filterCards').oninput=refresh
  $('#pendingOnly').onchange=refresh
  for(const box of $$('#modal [data-task]'))box.onchange=()=>{
    if(!checkStorage())return
    if(coachIssue()){modal.close();refreshCoach();return toast('留位失效，暂停领队核对')}
    const key=box.dataset.task
    d.delivery.checked=d.delivery.checked.filter(k=>k!==key)
    if(box.checked)d.delivery.checked.push(key)
    save()
    if(!saveOK){
      if(box.checked)d.delivery.checked=d.delivery.checked.filter(k=>k!==key)
      else d.delivery.checked.push(key)
      box.checked=!box.checked
      return fail('核对未保存，请检查本机存储后重试')
    }
    $('#msg').textContent=''
    refresh()
    $('[data-action="checklist"]').innerHTML=ic('clipboard',17)+'领队核对 · '+Flow.checklist(d,Out.names).left
  }
  refresh()
}
function bulk(){
  pop('粘贴虚构名单',`<p>每人一行，按姓名、类型、联络代号、房号排列，用逗号或制表符分隔。可省略房号后自动分房。导入将替换当前名单。</p><textarea id="bulk" rows="8" placeholder="江小雨，成人，YL-01，201&#10;顾小云，儿童，YL-02，201"></textarea>`,'替换名单',()=>{
    const rows=YL.readRows($('#bulk').value)
    if(!rows.length||rows.length>60)return fail('请粘贴 1–60 行虚构名单')
    if(rows.some(x=>!x.name||!x.contact||!['成人','儿童'].includes(x.kind)||Object.values(x).some(v=>v.length>24)))return fail('请按格式填写姓名、成人或儿童、联络代号，各字段不超过 24 字')
    d.roster=d.r.days==='1'?rows.map(x=>({...x,room:''})):rows
    modal.close();render()
  })
}
const expenseVersion=n=>n?Flow.version({q:n}):'未记录'
function saveLedger(entries,settled=false){
  const prior=d
  d=Flow.ledgerChange(d,entries,settled)
  save()
  if(saveOK)return true
  d=prior;save()
  if(!stale)fail('费用变更未保存，已保留原账单和版号。请检查本机空间或减少附件。')
  return false
}
function expenses(){
  const q=quote(),a=reconcile(),bad=a.issues.filter(x=>x.length).length
  const items=d.entries.map((e,i)=>{
    const issues=a.issues[i]
    if(filter&&!issues.length)return ''
    return `<div class="expense">
      <div class="between"><b>${h(e.ref)} · ${cats[e.cat]} · ${h(e.vendor)}</b><strong>${money(e.cost)}</strong></div>
      <small>${e.date}　票号 ${h(e.no||'未填')}　票面 ${money(e.bill)}</small>
      <small class="${a.gaps[i]?'error':''}">实付减票面 ${signed(a.gaps[i])}　录入 ${expenseVersion(e.originQ)} / 核对 ${expenseVersion(e.reviewQ)}</small>
      ${e.original&&(e.original.cost!==e.cost||e.original.bill!==e.bill)?`<small>首录 ${Out.ledgerNo(e.original.s)}　实付 ${money(e.original.cost)} · 票面 ${money(e.original.bill)}</small>`:''}
      <div class="attachments">${e.files.map((f,j)=>btn('file:'+i+':'+j,h(f.name),'download','link')).join('')}</div>
      ${e.note?`<small>${h(e.note)}</small>`:''}
      <div class="between">${tag(issues.length?issues.map(h).join(' · '):e.checked?'人工已复核':'票款相符',issues.length?'orange':'')}
      <div class="buttons">${btn('entry:'+i,'编辑','','link',d.settled)}${btn('clone:'+i,'复制','','subtle',d.settled)}${btn('del:'+i,'删除','','subtle',d.settled)}</div></div></div>`
  }).join('')
  return `<div class="columns wideleft"><section class="panel">
    ${head('bill','费用与发票',btn('entry','录入费用','plus','primary',d.settled))}
    <div class="between toolsrow"><span>共 ${d.entries.length} 笔　·　待核实 ${bad} 笔</span>
    <div class="buttons">${!d.entries.length?btn('demoEntries','填入模拟账单','sparkle','link'):btn('filter',filter?'显示全部':'仅看待核实','','link')}</div></div>
    ${items||`<div class="empty">${ic('bill',40)}<p>${filter?'没有待核实的费用':'按类别录入实际支出，并附上模拟票据。'}</p></div>`}
    </section><section class="panel aside">
    ${head('clipboard','对账汇总',tag((d.sRev?Out.ledgerNo(d.sRev)+' · ':'')+(d.settled?'已结算':'草稿')))}
    ${table(['项目','预算成本','实际支出','票面'],a.rows.map((x,i)=>[cats[i],num(x.budget),num(x.cost),num(x.bill)]))}
    ${priceRow('整团报价',money(q.total))}
    ${priceRow('实际支出',money(a.cost))}
    ${priceRow('票面合计',money(a.bill))}
    ${priceRow('实付减票面',money(a.cost-a.bill),a.cost!==a.bill?'error':'')}
    ${a.short||a.excess?note((a.short&&a.excess&&a.cost===a.bill?'总额相抵，仍有逐笔差异。':'')+'票面少于实付 '+money(a.short)+' · 多于实付 '+money(a.excess),'warn'):''}
    ${priceRow(a.cost>q.cost?'成本超支':'成本结余',money(Math.abs(q.cost-a.cost)),a.cost>q.cost?'error':'')}
    ${priceRow('报价减实付',money(a.margin),'bigline')}
    ${a.missing.length?note('缺少费用类别　'+a.missing.join('、'),'warn'):''}
    ${bad?note('先补齐票号、附件并核对差额和疑似重复项。','warn'):''}
    ${d.settled?btn('unsettle','撤销结算','','subtle full'):btn('settle','确认结算','check','primary full',!a.ok)}
    ${btn('expenseZip','下载台账与附件','download','outline full',!d.entries.length)}
    <small>金额单位为元。按整团报价估算结余，未接入收款或税务系统。附件仅在本机保存。</small></section></div>`
}
async function attachment(name,bytes,ext){
  let binary=''
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
  const hash=globalThis.crypto?.subtle?
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join(''):
    YL.crc32(bytes)+'-'+bytes.length
  return {name,data:btoa(binary),ext,hash}
}
async function demoEntries(){
  const current=d,currentRev=d.qRev
  const list=[]
  for(const x of quote().rows.filter(x=>x.amount)){
    const no='DEMO'+d.n+'00'+(x.k+1),cost=x.amount+(x.k===2?6000:0)
    const data=YL.csv([['合成票据，仅演示'],['票号','单位','金额','类别'],[no,x.name,num(cost),cats[x.k]]])
    const file=await attachment(cats[x.k]+'模拟票据.csv',YL.encode(data),'csv')
    list.push({cat:x.k,vendor:x.name,date:d.r.date,cost,no,bill:x.k===2?x.amount:cost,files:[file],note:x.k===2?'加餐 60 元，模拟录入差错，请核对附件':'模拟费用',checked:false})
  }
  if(d!==current||d.qRev!==currentRev||!d.quoted||d.entries.length||d.settled)return
  if(!saveLedger(list.map((e,i)=>Flow.linkEntry(d,e,null,d.nextEntry+i))))return
  filter=false;render();toast('已加入模拟账单，餐饮票面少录 60 元')
}
function entryDialog(i=-1,copy=false){
  const e=d.entries[i]||{cat:0,vendor:quote().rows[0].name,date:d.r.date,files:[],no:'',note:''}
  const index=copy?-1:i
  const old=index>=0?e:null
  const row=quote().rows[e.cat]
  const needsReview=old&&e.basis!==quote().bases[e.cat]
  const body=(old?note(h(e.ref)+' · 录入 '+expenseVersion(e.originQ)+'，当前 '+expenseVersion(d.qRev)+
    (needsReview?'。现选 '+h(row.name)+' · 预算成本 '+money(row.amount)+'。请对照原支出逐笔复核，保留实际供应方和实付。':''),needsReview?'warn':''):'')+`<div class="grid2">
    ${select('费用类别','id="ecat"',cats.map((c,i)=>[i,c]),e.cat)}
    ${field('费用日期','id="edate" type="date"',e.date)}
    ${field('供应方','id="evendor" maxlength="50"',e.vendor)}
    ${field('实际支出（元）','id="ecost" type="number" min="0" step="0.01"',e.cost?num(e.cost):'')}
    ${field('发票号码','id="eno" maxlength="40" placeholder="可后补"',e.no)}
    ${field('票面金额（元）','id="ebill" type="number" step="0.01" min="0" placeholder="可后补"',e.bill?num(e.bill):'')}
    </div><label class="field">归集附件（可多选）<input id="efiles" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.csv"></label>
    <small>只用合成数据。支持 PDF、JPG、PNG、CSV，单次 1.5 MB，本团合计 2.4 MB。按票号和文件内容查重，不读取发票字段。</small>
    ${e.files.map((f,j)=>`<label class="check"><input type="checkbox" data-keep="${j}" checked>保留 ${h(f.name)}</label>`).join('')}
    ${field('备注','id="enote" maxlength="100"',e.note)}
    <label class="check"><input type="checkbox" id="echecked" ${e.checked&&!copy?'checked':''}>已核实同日同商同额属于不同支出（需备注）</label>`
  pop(copy?'复制费用':i>=0?'编辑费用':'录入费用',body,needsReview?'按本版复核并保存':'保存并核对',async()=>{
    const cost=YL.cents($('#ecost').value),bill=$('#ebill').value?YL.cents($('#ebill').value):0
    const files=$$('[data-keep]:checked').map(el=>e.files[+el.dataset.keep])
    const item={cat:+$('#ecat').value,vendor:$('#evendor').value.trim(),date:$('#edate').value,cost,bill,no:$('#eno').value.trim(),note:$('#enote').value.trim(),checked:$('#echecked').checked,files}
    if(item.checked&&!item.note)return fail('请在备注写明复核原因')
    const picker=$('#efiles'),batch=[...picker.files]
    if(batch.reduce((s,f)=>s+f.size,0)>1500000)return fail('单次新附件总计请控制在 1.5 MB 内')
    for(const f of batch){
      const ext=f.name.split('.').pop().toLowerCase()
      if(!['jpg','jpeg','pdf','png','csv'].includes(ext)||!f.size)return fail('请选用非空 PDF、JPG、PNG 或 CSV 文件')
      const bytes=new Uint8Array(await f.arrayBuffer())
      if(ext==='csv'&&/(?:^|[,;\t\r\n])\s*"?\s*[+=@-]/m.test(new TextDecoder().decode(bytes)))return fail('请移除 CSV 附件中可能执行公式的内容')
      files.push(await attachment(f.name,bytes,ext))
    }
    if(!modal.open || $('#efiles')!==picker)return
    const errs=YL.checkEntry(item,d.entries,index)
    if(errs.length)return fail(errs.join('。'))
    const next=d.entries.slice();next[index<0?next.length:index]=Flow.linkEntry(d,item,old)
    if(next.flatMap(x=>x.files).reduce((s,f)=>s+f.data.length,0)>3200000)return fail('附件总量超过 2.4 MB，请压缩后再试')
    if(!saveLedger(next))return
    modal.close();filter=false;render();toast('已保存，台账与对账汇总已更新')
  })
  $('#ecat').onchange=()=>$('#evendor').value=quote().rows[+$('#ecat').value].name
}
function profiles(){
  const list=history()
  return `<section class="panel">${head('users','客户档案与复购',`<div class="buttons">${btn('profileCsv','导出记录','download','outline')}${btn('new','新建团','plus','primary')}</div>`)}
    <p class="muted">按虚构称呼匹配，确认报价后留档。仅已结算的团计入模拟成交额。</p>
    ${d.parked?`<div class="parked between"><div><b>暂存团 · ${h(d.parked.id)}</b><small>${h(d.parked.r?.name||d.parked.draft.name||'未填称呼')} · ${d.parked.roster.length} 人 · ${d.parked.entries.length} 笔费用</small></div>${btn('resume','切换到此团','history','outline')}</div>`:''}
    <div class="grid2">${[...new Set(list.map(x=>x.name))].map(name=>{
      const records=list.filter(x=>x.name===name).sort((a,b)=>b.date.localeCompare(a.date))
      const last=records[0]
      return `<article class="customer"><div class="between"><div class="person"><div class="avatar">${h(name[0])}</div><div><b>${h(name)}</b><small>${records.length} 次报价　·　成交额 ${money(records.reduce((s,x)=>s+(x.settled?x.total:0),0))}</small></div></div>${btn('new:'+list.indexOf(last),'沿用偏好','','link')}</div>
      <div class="chips compact">${[...new Set(records.flatMap(x=>x.prefs))].map(x=>tag(h(x))).join('')}</div>
      ${records.map(x=>`<div class="profileline"><div class="between"><b>${x.date} · ${h(x.title)}</b><strong>${money(x.total)}</strong></div><small>${x.id} · ${x.number} 人 · ${x.days} 天　${x.settled?'已结算':'已报价'}</small><div class="muted">${h(x.notes||'暂无备注')}</div><details><summary>查看沟通与已排项目</summary><p>${h(x.source||'手工录入，无沟通原文')}</p><small>已排项目　${h(x.projects?.join('、')||'未记录')}</small></details></div>`).join('')}</article>`
    }).join('')}</div></section>`
}
function switchTrip(next){
  const prior=d,priorPage=page
  d=next;page=0;ensureVersions();save()
  if(!saveOK){
    d=prior;page=priorPage;save()
    return fail('本机空间不足，未切换工作团。原内容已保留，请先处理存储空间。')
  }
  modal.close();activeDay=0;filter=false;go(0)
}
function newTrip(index,split=false){
  const list=history(), item=list[index]
  const fresh=split&&d.source!==d.chat&&YL.parse(d.source).req.name===d.draft.name.trim()
  const previous=d.parked
  const detail=split?(fresh?'新团将从当前新消息重新提取，请核实表单。':'新团只带入新称呼，请补录本次沟通。'):(item?'仅沿用 '+h(item.name)+' 的活动偏好建议，须重新核实。':'新团从空白需求开始。')
  pop('新建团并切换工作区',`<p>${detail}不复制名单、供应报价或费用。已确认报价的摘要会保留在档案。</p>
    <label class="check"><input type="checkbox" id="parkTrip" checked>本机暂存 ${h(d.id)} 的完整工作记录，含名单、询价与附件${split?'，按上次确认的需求保留':''}</label>
    ${note((previous?'暂存位已有 '+h(previous.id)+'。勾选将替换此暂存团。':'只能暂存一个团。')+'取消勾选将清除当前团完整工作记录。所需材料请先导出。','warn')}`,'新建团',()=>{
    const next=create(-1,list,Math.max(d.n,d.sequence||0,previous?.n||0)+1)
    if(item)Object.assign(next.draft,{name:item.name,prefs:[...item.prefs]})
    if(split){
      next.draft.name=d.draft.name.trim()
      if(fresh){
        const parsed=YL.parse(d.source)
        next.source=next.extracted=d.source;next.draft=parsed.req;next.issues=parsed.issues
      }
    }
    next.parked=$('#parkTrip').checked?Flow.park(d,split):previous
    switchTrip(next)
  })
}
function resumeTrip(){
  if(!d.parked)return
  const old=d.parked
  pop('切换工作团',`<p>暂存当前团 ${h(d.id)}，恢复 ${h(old.id)} 的名单、询价、材料版号和费用。两个团独立保存，交接单只取当前团。</p>`,'切换',()=>{
    switchTrip({...old,history:history().filter(x=>x.id!==old.id),sequence:Math.max(d.sequence||0,d.n,old.n),parked:Flow.park(d)})
  })
}
function rules(){
  pop('本地识别与编排规则',`<h3>需求提取</h3><p>按姓名前缀、绝对日期、人数、天数和预算关键词识别。支持“我是林小禾”“8 大 4 小”“两天一晚”“人均 500 元”。无年份按设备日期推测，未区分年龄暂按成人。房型默认双床。</p>
  <h3>行程安排</h3><p>模拟 09:00 集合，11:45–13:00 午餐，17:30 前返回。根据模拟坐标直线距离，按每公里 3 分钟加 5 分钟上下车，向上取整到 5 分钟。检查容量、闭馆日、室内外、时段和车程，优先安排未满足的偏好，再按通行时间与亲子适合度排序。</p>
  <h3>适用边界</h3><p>仅支持永联片区 1–3 天、1–60 人。采用本地规则和贪心排序，不调用大模型、地图或供应商系统，无法保证全局最优。复杂否定、相对日期、饮食与无障碍等请人工核实。费用附件仅查重，不验真。</p>`)
}
function help(){
  pop('演示指南',`<p>这是永联私享服务的离线参赛原型，所有人物、联络代号、资源及票据均为合成数据。请勿输入真实个人信息。</p>
  <ol><li>切换示例或粘贴询单，提取并确认需求。</li><li>切换雨天或替换项目，修改供应商价格、服务费率并确认报价。</li><li>导入名单或使用模拟团员，分房后预览并下载五份材料。</li><li>填入模拟账单。复制一笔可验证查重，核对模拟餐饮票据并补足票面差额后确认结算。</li><li>进入客户档案导出记录，或沿用偏好新建团。</li></ol>
  <p>数据保存在当前浏览器本机。重置会清除本应用的团务记录与附件。下载包内网页可打开打印。</p>${btn('rules','查看识别与编排规则','help','link')}`)
}
function deliver(label,files,materials=false,stamp=Out.edition(d,materials)){
  const blob=materials?Out.materialZip(d,files):YL.zip(files)
  download(d.id+'-'+stamp+'-'+label+'.zip',blob)
  toast('已生成 '+label+' · '+files.length+' 份文件')
}
async function action(code){
  const [a,...args]=code.split(':'),[i,j]=args.map(Number)
  if(a==='reload')return location.reload()
  if(a==='close')return modal.close()
  if(!checkStorage())return
  if(d.coach&&['clientQuote','quoteZip','guestZip','docsZip','leaderFile','checklist','confirmDocs','preview','verifyFiles'].includes(a)&&coachIssue())
    return fail('逐日用车留位失效或条件有变，暂停发放，请复核')
  if(a==='retry'){save();return toast(saveOK?'已存本机':'仍未保存，请检查存储权限或空间')}
  if(!saveOK&&['clientQuote','quoteZip','docsZip','guestZip','expenseZip','profileCsv','settle','quote','confirmDocs','new','reset','leaderFile','checklist'].includes(a))return fail('请先重试保存本机记录')
  switch(a){
    case 'go':go(i);break
    case 'viewDay':go(1);break
    case 'muster':{
      if(!Muster.ready(d)||changed()||!saveOK)return fail('请先保存并确认当前团单')
      let selectedDay=activeDay
      MusterView.open(d,activeDay,{pop,modal,selected:i=>{selectedDay=i},stored:()=>checkStorage()&&saveOK,blocked:coachIssue,
        write:next=>{
          if(!checkStorage()||!saveOK)throw Error('请先处理本机存档提示')
          const before=d
          d=next
          save()
          if(!saveOK){
            d=before;save()
            throw Error('本次点名未保存，已保留原记录。检查存储空间后重试')
          }
        }})
      const opened=Field.dateNow()
      modal.addEventListener('close',()=>{
        if(!saveOK||stale||!checkStorage())return
        if(selectedDay!==activeDay&&opened===Field.dateNow()&&(page===1||page===3)){
          rememberDay(selectedDay)
          render(false,{focus:'muster'})
        }else MusterView.refresh(d,activeDay)
      },{once:true})
      break
    }
    case 'dailyCosts':{
      const panel=$('.cost-sheet')
      panel.focus({preventScroll:true})
      panel.scrollIntoView({block:'start',behavior:'instant'})
      break
    }
    case 'reviewQuote':{
      if(page!==2)go(2)
      const button=$('[data-action=quote]')
      if(button){button.focus({preventScroll:true});button.scrollIntoView({block:'nearest'})}
      break
    }
    case 'supplier':{
      go(2)
      const group=$('#supplier'+i)
      if(group){
        group.focus({preventScroll:true})
        group.scrollIntoView({block:'nearest',behavior:'instant'})
      }
      break
    }
    case 'impact':pop('费用与换发范围 · 内部核对',folio.impactDetails(d),'',null,true);break
    case 'docJump':{
      const target=$(['#docRoster','#docMeet','#docFiles'][i])
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'start',behavior:'instant'})
      break
    }
    case 'dayRooms':{
      if(d.quoted){go(3);return action('docJump:0')}
      const rooms=Field.lodging(d)
      pop('本团名单与分房 · 内部核对',note('报价待确认。核对报价后可编辑名单与分房。')+
        (rooms.errors.length?note(rooms.errors.map(h).join('、'),'warn'):'')+
        table(['姓名','联络代号','房号'],d.roster.map(x=>[x.name||'待补',x.contact||'待补',rooms.overnight?x.room||'待分':'无需分房'])),
        '去核对报价',()=>{modal.close();go(2)})
      break
    }
    case 'compare':compare();break
    case 'checklist':openChecklist();break
    case 'verifyFiles':verifyFiles();break
    case 'freshFiles':return action($('#recipient').value==='guest'?'guestZip':'docsZip')
    case 'leaderFile':{
      if(!d.docs||changed())return fail('请先确认本版出团材料')
      const html=Out.fieldSheet(d,plan(),quote(),Flow.checklist(d,Out.names))
      download(d.id+'-'+Out.edition(d,true)+'-领队核对单-内部.html',new Blob([html],{type:'text/html;charset=utf-8'}))
      break
    }
    case 'leave':leave();break
    case 'resolve':resolveDepartures();break
    case 'discard':ask('放弃本次需求修改','恢复上一次确认的需求、行程与报价状态。','放弃修改',()=>{
      d.draft=structuredClone(d.r);d.source=d.extracted=d.chat||'';d.issues=[];render()
    });break
    case 'accept':{
      const b=modal.querySelector('[data-action="accept"]')
      b.disabled=true
      try{await accept?.()}finally{b.disabled=!!(modal.open&&$('#rescueReview')&&!$('#rescueReview').checked)}
      break
    }
    case 'help':help();break
    case 'rules':rules();break
    case 'reset':ask('重置所有示例？','这会清除本应用的本地团务、附件与复购记录，并恢复初始合成数据。所需文件请先下载。','确认重置',()=>{
      d=create();activeDay=0;filter=false;go(0);toast('已恢复初始示例')
    });break
    case 'rename':
      pop('修改团名',field('团名','id="newtitle" maxlength="26"',d.title||YL.title(d.draft))+(d.quoted?note("改名后，原报价及材料需重新确认","warn"):""),'保存',()=>{
        const t=$('#newtitle').value.trim()
        if(!t)return fail('请填写团名')
        if(t!==d.title&&d.quoted){d.quoted=false;d.docs=false;page=2}
        d.title=t;d.named=true;modal.close();render()
      });break
    case 'clear':$('#source').value='';$('#source').dispatchEvent(new Event('input',{bubbles:true}));$('#source').focus();break
    case 'extract':parseInput();break
    case 'supplement':supplement();break
    case 'noBudget':
      d.draft.budgetBasis='group';d.draft.perHead='';d.draft.budget=''
      resolveBudget();render();break
    case 'basis':{
      const r=d.draft,head=r.budgetBasis==='head'
      if(head){r.budgetBasis='group';r.perHead=''}
      else{r.budgetBasis='head';r.perHead='';r.budget=''}
      render();$('#limit').focus();break
    }
    case 'inquiry':inquiry();break
    case 'pref':{
      const v=prefs[i],r=d.draft
      r.prefs=r.prefs.includes(v)?r.prefs.filter(x=>x!==v):[...r.prefs,v]
      $('#chips').innerHTML=chips(r);$('#summary').innerHTML=summary()
      $('#chips button:nth-child('+(i+1)+')').focus({preventScroll:true})
      updateDraft();break
    }
    case 'confirmReq':confirmReq();break
    case 'day':
      if(i!==activeDay){rememberDay(i);render(false,{focus:code})}
      break
    case 'spread':compareSpread();break
    case 'rain':case 'dayWeather':{
      const single=a==='dayWeather',next=Flow.weatherChange(d,single?activeDay:null)
      const changes=Field.changedNodes(plan(),Flow.plan(next))
      const apply=()=>{
        if(single)rememberDay(activeDay)
        d=next;render(false,{focus:a,highlight:true,changes,reason:'天气与行程已更新'})
      }
      if(single||d.quoted||d.manual){
        const title=single?'第 '+(activeDay+1)+' 天 · 天气变更':'全程天气变更'
        const body=note((single?(+d.r.days>1?'其他日期的场次和时间不变。':'仅调整当日行程。'):'将按偏好重排全程，替换手动安排。')+(d.quoted?'应用后撤销原报价和材料确认。':''),'warn')+folio.preview(d,next)
        pop(title,body,'应用变更并重算',()=>{modal.close();apply()},true)
        modal.classList.add('weather-dialog')
      }else apply()
      break
    }
    case 'reroute':{
      const run=()=>{d.manual=null;d.keptSchedule=false;render();toast('已重排行程，报价同步更新')}
      if(d.manual){
        const alt={...d,manual:null,keptSchedule:false}
        pop('比较备选行程',note('取消将保留现有安排。选择备选后，需复核受影响的回价。')+
          diffTable(Flow.snapshot(d,true),Flow.snapshot(alt,true))+supplyAlert(Flow.quote(alt)),
          '采用备选行程',()=>{modal.close();run()},true)
      }
      else run()
      break
    }
    case 'replace':replaceSite(i);break
    case 'swap':{
      const before=plan(),ids=before.ids
      ids[activeDay][i]=j;YL.route(d.r,Flow.weather(d),ids)
      d.manual=ids;d.keptSchedule=false;rememberDay(activeDay);modal.close()
      render(false,{focus:'replace:'+i,highlight:true,changes:Field.changedNodes(before,plan()),reason:'已替换体验'});break
    }
    case 'vendor':{
      const apply=()=>{
        const next=Field.candidate(d,i,j)
        if(modal.open)modal.close()
        d=next
        render(false,{focus:code,highlight:true,reason:'已更换'+cats[i]+'供应商'})
      }
      if(d.quoted){
        const preview=Field.candidate(d,i,j)
        pop('试换'+cats[i]+' · 内部比价',folio.vendorPreview(d,preview,i),'撤销原版并换用',apply,true)
        modal.classList.add('vendor-dialog')
      }else apply()
      break
    }
    case 'coach':{
      if(!saveOK||d.settled||changed())return fail('请先核对本团状态')
      CoachView.open(d,{pop,modal,fail,check:()=>checkStorage()&&saveOK,apply:next=>{
        const prior=d
        d=next;save()
        if(!saveOK){d=prior;save();return fail('保存失败，原版保留')}
        modal.close();render(false,{focus:'coach'});toast('已转为试算，请重新确认报价与材料。未预订')
      }})
      break
    }
    case 'wholeCar':{
      if(d.settled)return fail('请先撤销结算')
      ask('恢复整团用车比价','将移除逐日回执，回到原整团车价试算，撤销报价及材料确认。请重新询价并点选车队。','恢复整团试算',()=>{
        delete d.coach;d.quoted=d.docs=false
        if(!d.needsVendor.includes(0))d.needsVendor.push(0)
        render()
      })
      break
    }
    case 'reply':reply(i);break
    case 'rfq':download(d.id+'-'+cats[i]+'询价草稿.txt',new Blob(['\ufeff',Flow.spec(d,i)],{type:'text/plain;charset=utf-8'}));break
    case 'rates':modifyRates();break
    case 'cheap':{
      const choices=YL.cheapest(quote().groups)
      if(d.coach)choices[0]=d.selected[0]
      d.selected=choices.map((j,k)=>j<0?d.selected[k]:j)
      d.needsVendor=(d.needsVendor||[]).filter(k=>choices[k]<0)
      render();toast(choices.includes(-1)?'有类别暂无可用报价，请补回价':d.coach?'保留逐日用车，其他项选用最低报价':'已选用各项可接待的最低报价');break
    }
    case 'quote':{
      if(d.needsVendor?.length)return fail('请重新点选可接待的供应商，或选最低价')
      const q=quote(), p=plan()
      if(q.blocked.length)return fail('所选回价不可用，请复询或重选供应商')
      const special=Flow.special(d.r)
      ask('确认整团报价',`整团报价 <b>${money(q.total)}</b>，资源成本 ${money(q.cost)}，服务费 ${money(q.fee)}。确认后锁定行程与价格，写入客户档案。${p.days.some(day=>!day.visits.length)?note('部分日期无可用项目，暂作自由活动','warn'):''}${q.diff>0?note('超预算 '+money(q.diff)+'，请先取得客户同意','warn'):''}${p.unmet.length?note('未满足偏好　'+p.unmet.map(h).join('、'),'warn'):''}${d.r.notes?note('请人工核对接待要求　'+h(d.r.notes)+'。本机记录仅表示顾问已核对，不代表供应方已落实。',special?'warn':''):''}`,special?'已人工核对特殊需求，确认报价':'已核对，确认报价',()=>{Flow.confirm(d);d.reviewQ=special?d.qRev:0;render();toast('报价已确认，已写入客户档案')})
      break
    }
    case 'unlockQuote':
      if(d.settled)return fail('请先撤销结算')
      ask('撤销报价确认','将撤销本次报价和出团材料确认，保留名单与费用。修改后请重新核对并下载。','撤销确认',()=>{d.quoted=false;d.docs=false;render()});break
    case 'clientQuote':{
      const [[name,html]]=Out.quoteFiles(d,plan(),quote())
      download(d.id+'-'+Out.edition(d)+'-'+name,new Blob([html],{type:'text/html;charset=utf-8'}));break
    }
    case 'quoteZip':deliver('报价与成本',Out.quoteFiles(d,plan(),quote()));break
    case 'mock':ask('重建模拟名单','将用当前人数生成虚构团员并自动分房，覆盖当前名单。','重建名单',()=>{d.roster=YL.assign(YL.mockRoster(d.r),d.r);render()});break
    case 'import':bulk();break
    case 'rooms':d.roster=YL.assign(d.roster,d.r);render();toast('已优先安排儿童和成人同房');break
    case 'removeRow':d.roster.splice(i,1);render();break
    case 'addRow':d.roster.push({name:'',kind:'成人',contact:'',room:''});render();$('.list').scrollTop=$('.list').scrollHeight;break
    case 'confirmDocs':
      if(docErrors().length)return fail(docErrors()[0])
      Flow.confirm(d,true);render(matchMedia('(max-width:940px)').matches);toast('已确认，可下载整套材料');break
    case 'unlockDocs':d.docs=false;render();return action('docJump:0')
    case 'preview':preview(i);break
    case 'guestZip':case 'docsZip':
      if(!d.docs||changed()||docErrors().length)return fail('请先核对并确认当前版材料')
      if(a==='guestZip')deliver('团员通知与行程',Out.guestFiles(d,plan(),quote()),true)
      else deliver('出团材料-内部',Out.materials(d,plan(),quote()),true)
      break
    case 'demoEntries':await demoEntries();break
    case 'filter':filter=!filter;render();break
    case 'entry':entryDialog(i);break
    case 'clone':entryDialog(i,true);break
    case 'del':ask('删除这笔费用？','将同时删除这笔费用的本地附件。','删除费用',()=>{if(saveLedger(d.entries.filter((_,j)=>j!==i)))render()});break
    case 'file':{
      const f=d.entries[i].files[j]
      download(f.name,new Blob([Out.bytes(f)]));break
    }
    case 'settle':{
      const rec=reconcile()
      if(!rec.ok)return fail('请先核实所有费用')
      ask('确认结算',`已核实全部票据与附件，实际支出 ${money(rec.cost)}，报价减实付 ${money(rec.margin)}。确认后会锁定账单，并更新模拟成交额。${rec.cost>quote().cost?note('实际支出超成本预算 '+money(rec.cost-quote().cost),'warn'):''}`,'确认结算',()=>{if(saveLedger(d.entries,true)){render();toast('本团已结算，客户档案已更新')}});break
    }
    case 'unsettle':ask('撤销结算','本团将从模拟成交额中扣除，账单转为新草稿。请停用原已结算文件。','撤销结算',()=>{if(saveLedger(d.entries))render()});break
    case 'expenseZip':deliver('费用结算-'+(d.settled?'已结算':'草稿'),Out.settlement(d,quote(),reconcile()),false,Out.ledgerEdition(d));break
    case 'new':newTrip(i);break
    case 'splitTrip':newTrip(undefined,true);break
    case 'sameCustomer':modal.close();confirmReq(true);break
    case 'resume':resumeTrip();break
    case 'profileCsv':
      download('客户记录.csv',new Blob([YL.csv([['团号','客户','日期','团名','人数','天数','偏好','备注','沟通原文','已排项目','整团报价','状态'],...history().map(x=>[x.id,x.name,x.date,x.title,x.number,x.days,x.prefs.join('、'),x.notes,x.source,x.projects?.join('、'),num(x.total),x.settled?'已结算':'已报价'])])],{type:'text/csv;charset=utf-8'}));break
  }
}
function resolveBudget(){
  delete d.draft.budgetUnclear
  d.issues=d.issues.filter(x=>!/^预算有(?:简写|多个)/.test(x))
}
function updateDraft(){
  YL.syncBudget(d.draft)
  $('#questions').innerHTML=nextQuestions()
  $('#intakeIssues').innerHTML=intakeIssues()
  $('#summary').innerHTML=summary()
  $('[data-action="confirmReq"]').innerHTML=(changed()?'确认并编排行程':'查看行程')+ic('arrow',17)
  save();banner()
  $('#versionSlot').innerHTML=versionBar()
}
document.addEventListener('input',e=>{
  const el=e.target,data=el.dataset
  if(el.id==='source'){
    d.source=el.value;if(!d.source.trim())d.issues=[];$('#length').textContent=el.value.length+' / 3000'
    $('#parseStatus').textContent=!d.source.trim()?'可粘贴沟通记录或手工填表':d.extracted===d.source?'本地规则识别，信息不上传':'原文有变动，请重新提取'
    updateDraft()
  }else if(el.id==='rate'){
    const valid=el.value!==''&&Number.isInteger(+el.value)&&+el.value>=0&&+el.value<=100
    $('[data-action="quote"]').disabled=!valid
    if(!valid){$('#budgetLabel').innerHTML=note('服务费率应为 0–100 的整数','warn');return}
    d.rate=+el.value
    const q=quote()
    el.closest('.line').querySelector('strong').textContent=money(q.fee)
    $('.total strong').textContent=money(q.total)
    $('.total div').textContent='人均约 '+money(q.each)+'　·　'+people(d.r)+' 人'
    $('#budgetLabel').innerHTML=note(budgetLabel(q),q.diff>0?'warn':'')
    $('#priceImpact').innerHTML=folio.changeSummary(d,folio.changeBase(d),'pricing-note')
    save()
  }else if(data.r){
    d.draft[data.r]=el.value
    if((data.r==='budget'||data.r==='perHead')&&el.value)resolveBudget()
    if(data.r==='name')$('#previous').innerHTML=previous(d.draft)
    updateDraft()
  }else if(data.row!=null||data.meet){
    if(data.meet)d.meet[data.meet]=el.value
    else d.roster[+data.row][data.k]=el.value
    const errors=docErrors()
    $('#docstate').innerHTML=docState(errors);$('#docActions').innerHTML=docActions(errors)
    $('#fileChanges').innerHTML=documentLinks(folio.changeBase(d))
    $('#roomSummary').innerHTML=folio.roomSummary(d)
    if(data.meet){$('#docQuick').innerHTML=folio.docQuick(d,activeDay);refreshCoach()}
    save()
  }
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.id==='sample'){
    const i=+el.value
    const fill=()=>{
      d.index=i;d.extracted=d.source=YL.samples[i][1]
      const parsed=YL.parse(d.source);d.draft=parsed.req;d.issues=parsed.issues
      render();toast('已载入并识别模拟询单')
    }
    el.value=''
    if(d.r||d.source!==YL.samples[d.index]?.[1]||JSON.stringify(d.draft)!==JSON.stringify(YL.parse(d.source).req))ask('切换示例','将覆盖当前沟通原文和需求草稿，已确认的行程保持不变。','载入示例',fill)
    else fill()
  }
  if(el.id==='rate'&&(!el.value||!el.validity.valid)){
    el.value=d.rate
    el.dispatchEvent(new Event('input',{bubbles:true}))
    fail('服务费率应为 0–100 的整数，已恢复上次有效值')
  }
})
document.addEventListener('keydown',e=>{
  if(!e.target.matches('.daypick')||e.altKey||e.ctrlKey||e.metaKey)return
  const last=+d.r.days-1
  const target={ArrowLeft:Math.max(activeDay-1,0),ArrowRight:Math.min(activeDay+1,last),Home:0,End:last}[e.key]
  if(target==null)return
  e.preventDefault()
  action('day:'+target).catch(err=>fail(err.message))
})
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]')
  if(b&&b.isConnected&&!b.disabled&&(!b.closest('dialog')||modal.open))action(b.dataset.action).catch(err=>fail(err.message))
})
render()

;window.ylHandoff("06 · 定制行程与团务", (add) => {
  // 下载或复制可能只留一条搜索结果。每条自身带团号、批次及暂停标志。
  const stopped=coachIssue()
  const paused=d.r&&changed()?' · 原版暂停':stopped?' · 暂停发放':''
  const id=d.id+' · '+(d.r?Out.edition(d):d.batch)+paused
  const ledgerId=d.id+' · '+Out.ledgerEdition(d)+paused
  if(!checkStorage()||!saveOK){
    add('本机存档',id,'当前页暂停交接','请先重新载入最新记录或重试保存。',1)
    return
  }
  if(!d.r) {
    const list=questions()
    add('第10行 · 需求',id,list.required.join(' ')||'人数、偏好及预算尚未确认','核对沟通原文和特殊需求，再编排行程。')
    add('第11行 · 团务',id,'尚无确认行程','确认报价后按成人、儿童人数生成名单和分房表。',3)
    return
  }
  if(changed())add('第10行 · 变更',id,'有未确认的需求修改，原版暂停使用','先核对草稿或恢复原版。以下为上次确认需求的数据。',1)
  const empty=freeDays(plan())
  if(empty)add('第10行 · 行程',id,empty+' 未安排体验，暂作自由活动','请核对用餐、接驳时间及是否需要跨日调整。',2)
  if(d.needsVendor?.length)add('第10行 · 询价',id,d.needsVendor.map(k=>cats[k]).join('、')+' 供应量不足，临时试算','请重选可接待的供应商。',1)
  if(Flow.special(d.r))add('第11行 · 特殊需求',id,d.quoted&&d.reviewQ===d.qRev?'报价时顾问已核对，现场仍需复核':'本版特殊需求待人工核对','请在团务页私下核实接待与同住安排，不转发个人备注。',2)
  const issued=lastMaterial()
  MusterView.handoff(d,changed(),stopped,add)
  if(d.docs&&!changed()&&!stopped){
    const list=Flow.checklist(d,Out.names),left=rows=>rows.filter(t=>!t.done).length
    if(list.left)add('第11行 · 领队核对',d.id+' · '+Out.edition(d,true),
      '材料待核 '+left(list.files)+' 份，在团应急卡待核 '+left(list.cards)+' 人，旧卡停用待核 '+left(list.old)+' 人',
      '打开领队核对，逐人核对新卡、停用旧版。下载不等于送达。',list.old.some(x=>!x.done)?1:2)
  }
  if(issued)add('第11行 · 版本',d.id+' · '+d.batch+' · '+Flow.version(issued)+paused,
    !d.docs||changed()||stopped?'暂停使用该版五份出团材料及两张表':'领队核对这套材料与应急卡的团号、版本',
    !d.docs||changed()||stopped?'确认变更后重新下载，人工收回旧文件。':'发放时请清理旧版。',d.docs&&!changed()&&!stopped?3:1)
  const previous=Field.reference(d)
  if(previous?.m&&!changed()&&!stopped){
    const diff=Field.impact(previous,Flow.snapshot(d,true))
    const focus=Out.names.filter((_,i)=>diff.docs[i].length)
    const dates=diff.days.length?'第 '+diff.days.map(i=>i+1).join('、')+' 天 · ':''
    const retired=d.batch+'-'+Flow.version(previous).replace(' / ','-')
    add('第11行 · 换发',d.id+' · '+Out.edition(d,true)+(d.docs?'':' · 暂勿发放'),
      '停用 '+retired+(previous.m>1?' 及更早版':'')+'。'+dates+(focus.length?'重点核对'+focus.join('、'):'核对整套新版号')+'。',
      (d.docs?'':'重新确认材料后，')+'团员换通知和行程，领队换整套 5 份材料和 2 张表，逐人核对应急卡。',d.docs?3:1)
  }
  let q
  try { q=quote() } catch(err) {
    add('第10行 · 询价',id,err.message,'重新选择有足够接待量的供应商，再确认报价。',1)
    return
  }
  if(d.coach)add('第10、11行 · 留位',d.id+' · '+Out.edition(d,true)+paused,CoachView.handoff(d,q),stopped||changed()?'暂停发放，计调须复核。':CoachView.next(d),stopped||changed()?1:2)
  for(const row of q.groups.flat().filter(x=>(x.k!==0||!d.coach)&&x.qty&&x.status!=='sample'&&x.reason)){
    const selected=row.j===d.selected[row.k]
    add('第10行 · 跟价',id+' · '+cats[row.k]+' · '+row.name,row.reason+(selected?' · 当前选用':' · 备选'),d.quoted?'原确认未自动取消，请人工核实。':'更新询价记录或选择其他供应商。',selected?1:2)
  }
  add('第10行 · 询价',id+' · '+stage(),`${q.blocked.length&&!d.quoted?'无效回价，仅供参考':'整团'} ${money(q.total)}，`+(q.diff==null?'未给预算':(q.diff>0?'超预算 ':'预算余量 ')+money(Math.abs(q.diff))),
    q.diff>0?'先复核交通、住宿和服务费，再和客户确认。':d.quoted?'保留确认版及偏好记录。':'核对资源和特殊需求后锁价。',q.diff>0?1:d.quoted?3:2)
  if(!d.docs) {
    const pending=Flow.pendingDepartures(d)
    if(pending.length)add('第11行 · 退团',id,'待核对退出者　'+pending.map(x=>x.kind+' '+x.need+' 人').join('、'),
      '点「核对退出者」核实代号及同住安排。报价人数已扣减。',1)
    const issues=docErrors()
    add('第11行 · 出团',id+` · 名单 ${d.roster.length}/${people(d.r)} 人`,issues.join('，')||'名单已核，材料未确认','检查分房、集合和应急联络卡。',issues.length?1:2)
  }
  if(d.entries.length)add('第11行 · 费用版本',ledgerId,
    d.settled?'已结算 · '+d.entries.length+' 笔':'核对草稿 · '+d.entries.length+' 笔',
    '请按本版对账单及费用编号核对台账与附件，停用旧结算包。',d.settled?3:2)
  if(!d.settled) {
    const a=YL.reconciliation(d.entries,q)
    a.issues.forEach((issues,i)=>{
      if(issues.length) add('第11行 · 票据',`${ledgerId} · ${d.entries[i].ref} · 第 ${i+1} 笔`,issues.join('、')+'，实付减票面 '+signed(a.gaps[i]),'对照实付与原票，核重并补齐附件。',1)
    })
    add('第11行 · 结算',d.entries.length?ledgerId:id,`实付减票面 ${money(a.cost-a.bill)}，票面少 ${money(a.short)} / 多 ${money(a.excess)}，缺支出分类 ${a.missing.join('、')||'无'}`,a.ok?'复核结算单。':'补齐分类支出，逐笔核票，不能以合计相抵。',a.ok?2:1)
  }
})
