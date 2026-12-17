'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const {escape:h,people,day,prefs,cats,validate,clock}=YL
const {money,num,table,download}=Out
const icons={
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
try{
  const loaded=JSON.parse(localStorage.getItem(key))
  if(loaded?.draft&&loaded.history&&loaded.id){ d=loaded; page=d.page||0 }
}catch{saveOK=false}
function save(){
  d.page=page
  try{ localStorage.setItem(key,JSON.stringify(d));saveOK=true }catch{saveOK=false}
  if($('#saved')) $('#saved').innerHTML=saveOK?ic('saved',17)+'已存本机':ic('alert',17)+'未保存，请检查存储空间'
  document.body.classList.toggle('unsaved',!saveOK)
}
function toast(msg){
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
const plan=()=>YL.route(d.r,d.rain,d.manual)
const quote=()=>YL.quote(d.r,plan(),d.custom,d.selected,d.rate)
const reconcile=()=>YL.reconciliation(d.entries,quote())
const changed=()=>!d.r||d.chat!==d.source||JSON.stringify(d.draft)!==JSON.stringify(d.r)||d.source!==d.extracted
const stage=()=>!d.r?'待确认需求':d.settled?'已结算':d.docs?'出团材料已确认':d.quoted?'报价已确认':'待确认报价'
const tabs=[['chat','需求采集'],['route','行程编排'],['money','比价报价'],['folder','出团材料'],['bill','费用结算'],['users','客户档案']]
$('#top').innerHTML=`<div class="brand"><svg width="39" height="39" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#087862"/><circle cx="25" cy="12" r="4" fill="#ffdc92"/><path d="M6 22Q10 22 15 13L21 20Q26 25 34 20M6 26Q12 23 19 26T34 25M11 31Q14 29 20 31T30 30" stroke="#fff" fill="none" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>永联私享</div><span class="product">行程报价与出团结算</span><div class="tools"><span id="saved"></span><span class="demo">合成数据</span><button class="plain reset" aria-label="重置示例" data-action="reset">${ic('reset',17)}<span>重置示例</span></button><button class="plain help" data-action="help" aria-label="使用说明">${ic('help',20)}</button></div>`
function banner(){
  const r=d.r||d.draft
  const range=YL.validDate(r.date)&&+r.days>=1&&+r.days<=3?`${r.date.replaceAll('-','.')}${+r.days>1?' – '+day(r.date,+r.days-1).slice(5).replace('-','.'):''}`:'日期待定'
  $('#banner').innerHTML=`<div class="tripid">团号 ${h(d.id)}<i></i><span><b></b>${stage()}</span></div>
  <h1>${h(d.title||YL.title(r))}<button class="plain" data-action="rename" aria-label="修改团名">${ic('edit',17)}</button></h1>
  <div class="facts"><span>${ic('calendar')}${range}</span><span>${ic('time')}${r.days?h(r.days)+' 天 '+Math.max(0,+r.days-1)+' 晚':'天数待定'}</span><span>${ic('users')}${r.adults?people(r)+' 人':'人数待定'}</span><span>${ic('pin')}江苏 · 永联村</span></div>`
}
function render(go=false){
  save();banner()
  $('#tabs').innerHTML=tabs.map(([k,t],i)=>`<button data-action="go:${i}" ${i===page?'aria-current="page"':''}>${ic(k,19)}${t}</button>`).join('')
  const need=page>0&&page<5&&!d.r
  const unquoted=(page===3||page===4)&&!d.quoted
  $('#work').innerHTML=need||unquoted?
    `<section class="panel empty">${ic(need?'clipboard':'money',38)}<h2>${need?'请先确认本团需求':'请先确认整团报价'}</h2><p>${need?'核对客户、日期、人数和偏好后，即可自动编排行程并试算价格。':'出团材料和对账单需要已确认的供应方与成本明细。'}</p>${primary(need?'go:0':'go:2',need?'核对需求':'核对报价')}</section>`:
    ((d.r&&changed()&&page>0&&page<5)?note('需求页有未确认的修改。当前仍按已确认的需求计算。'+btn('go:0','查看草稿'),'warn'):'')+
    [intake,schedule,pricing,documents,expenses,profiles][page]()
  const current=$('#tabs [aria-current]')
  $('#tabs').scrollLeft=current.offsetLeft-$('#tabs').offsetLeft-12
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
  return `<div class="between"><div class="person"><div class="avatar">${h(r.name.trim()[0])}</div><div><b>${h(r.name.trim())}</b> ${tag('老客户')}<small>上次出行　${item.date.replaceAll('-','.')}　${item.number} 人</small></div></div><div class="oldmoney"><b>${money(item.total)}</b><small>上次${item.settled?'成交额':'报价'}</small></div></div><div class="muted prior">${h(item.notes||item.prefs.join('、')||'暂无备注')}</div>`
}
function chips(r){
  return prefs.map((v,i)=>`<button type="button" class="chip" data-action="pref:${i}" aria-pressed="${r.prefs.includes(v)}">${r.prefs.includes(v)?ic('check',14):''}${v}</button>`).join('')
}
function intake(){
  const r=d.draft
  return `<div class="columns intake"><div class="stack">
    <section class="panel inputpanel">
    ${head('chat','客户沟通记录',`<label class="samples">切换示例 ${ic('down',15)}<select id="sample" aria-label="切换示例"><option value="" selected disabled>选择模拟询单</option>${options(YL.samples.map(([s],i)=>[i,s]),-1)}</select></label>`)}
    <div class="textwrap"><textarea id="source" aria-label="客户沟通记录" maxlength="3000" placeholder="粘贴虚构微信沟通记录，例如姓名、出发日期、人数和游玩偏好…">${h(d.source)}</textarea><div class="textbar">${btn('clear','清空','trash')}<span id="length">${d.source.length} / 3000</span></div></div>
    <div class="between actionbar"><span class="muted" id="parseStatus">${ic('saved',16)}${!d.source.trim()?'可粘贴沟通记录或手工填表':d.extracted===d.source?'本地规则识别，信息不上传':'原文有变动，请重新提取'}</span>${btn('extract','提取需求','sparkle','primary')}</div>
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
    ${field('整团预算（元）','type="number" data-r="budget" min="1" placeholder="未指定"',r.budget)}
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
  return `共 <b>${people(r)||'—'}</b> 人　·　<b>${r.prefs.length}</b> 项偏好`
}
function intakeIssues(){
  let a=[...d.issues,...validate(d.draft)]
  if(d.source.trim()&&d.extracted!==d.source)a.unshift('沟通原文已改，确认前请重新提取')
  if(+d.draft.days>1&&+d.draft.children&&(+d.draft.room===1||+d.draft.children>+d.draft.adults))a.push('过夜儿童须与成人同房，请调整房型或人数')
  return a.length?note(a.map(h).join('。'),'warn'):''
}
function parseInput(){
  if(!d.source.trim())return toast('请先粘贴一段虚构的客户沟通记录')
  const update=()=>{
    const {req,issues}=YL.parse(d.source)
    d.draft=req;d.issues=issues;d.extracted=d.source
    render();toast(validate(req).length?'已提取，请补全缺失项':'已提取需求，请核对后确认')
    if(window.innerWidth<820) $('.reqpanel').scrollIntoView({block:'start'})
  }
  if(d.r&&changed()&&JSON.stringify(d.draft)!==JSON.stringify(d.r))ask('重新提取需求','将覆盖右侧已编辑的需求草稿，已确认的行程暂时保留。','重新提取',update)
  else update()
}
function confirmReq(){
  if(!changed())return go(1)
  if(d.source.trim()&&d.source!==d.extracted)return toast('原文已修改，请先点击“提取需求”')
  const r=d.draft, errs=validate(r)
  if(errs.length)return fail(errs[0])
  if(+r.days>1&&+r.children&&(+r.room===1||+r.children>+r.adults))return fail('请调整房型或成人数，确保每名儿童都有成人同房')
  if(d.settled)return fail('已结算团请从客户档案新建行程，或先撤销结算')
  const apply=()=>{
    const keep=d.r&&r.adults===d.r.adults&&r.children===d.r.children&&r.days===d.r.days&&r.room===d.r.room
    d.extracted=d.chat=d.source
    d.r=structuredClone(r);d.r.name=d.r.name.trim();d.draft.name=d.r.name
    if(!d.named)d.title=YL.title(d.r)
    d.manual=null;d.rain=false;d.rate=12;d.custom={}
    d.selected=YL.cheapest(YL.pricing(d.r,plan()))
    d.quoted=false;d.docs=false;d.issues=[]
    if(!keep)d.roster=YL.assign(YL.mockRoster(d.r),d.r)
    activeDay=0
    go(1);toast('已按偏好和资源约束编排 '+plan().count+' 个项目')
  }
  if(d.r||d.issues.length) ask('确认本团需求',d.issues.map(h).join('。')+`<p>请核实 ${h(r.name)} 一行 ${people(r)} 人，${h(r.date)} 出发，共 ${r.days} 天。</p>`+(d.r?'将重排行程、重置询价并撤销报价和材料确认。团员结构、天数或房型变化会重建示例名单。原费用仍保留，请重新核对。':''),'已核实，编排行程',apply)
  else apply()
}
function schedule(){
  const p=plan(),r=d.r,dd=p.days[activeDay]||p.days[0]
  const choice=p.days.map((v,i)=>`<button class="daypick" aria-pressed="${i===activeDay}" data-action="day:${i}">第 ${i+1} 天　${v.date.slice(5).replace('-','/')}</button>`).join('')
  const timeline=dd.events.map(x=>{
    const spot=YL.sites[x.site]
    return `<div class="event ${spot?'spot':''}">
    <time>${clock(x.at)}</time><i></i>
    <div class="evcontent">${x.trip?`<div class="trip">${ic('car',15)} 车程 ${x.trip} 分钟</div>`:''}
    <b>${x.name}</b> ${r.prefs.includes(x.tag)?tag('偏好匹配'):''}
    ${spot?`<small>${x.end-x.at} 分钟　·　${spot.indoor?'室内':'户外'}　·　限 ${spot.cap} 人　·　票面 ${money(x.cost*100)}</small>`:''}</div>
    ${spot?btn('replace:'+x.index,'替换','','link',d.quoted):''}</div>`
  }).join('')
  const matched=r.prefs.filter(v=>!p.unmet.includes(v))
  const exclusions=p.unmet.map(v=>{
    const resources=YL.sites.filter(s=>prefs[s.tag]===v)
    const reasons=[...new Set(resources.flatMap(s=>p.days.map(x=>YL.block(s,r,x.date,d.rain))))]
    return v+'（'+(reasons.includes('')?'可用时段不足':reasons.join('、'))+'）'
  })
  return `<div class="columns wideleft"><section class="panel">
    ${head('route','每日行程',tag('当日车程 '+dd.drive+' 分钟'))}
    <div class="dayrow">${choice}</div>
    ${!dd.visits.length?note('当天没有符合条件的剩余项目，暂作自由活动。请核实后再报价。','warn'):''}
    <div class="timeline">${timeline}</div>
    </section><div class="stack">
    <section class="panel">${head('sparkle','编排条件',btn('rules','规则说明','help','subtle'))}
    <div class="between setting"><b>雨天模式</b><button class="toggle" data-action="rain" role="switch" aria-label="雨天模式" aria-checked="${d.rain}" ${d.quoted?'disabled':''}><i></i></button></div>
    <div class="muted">${d.rain?'只安排室内项目':'晴天方案，室内外项目均可'} · 每天至多 ${r.prefs.includes(prefs[7])?2:3} 项</div>
    <div class="chips compact">${matched.map(x=>tag(ic('check',14)+x)).join('')||'暂未匹配偏好'}</div>
    ${exclusions.length?note('未安排　'+exclusions.join('、'),'warn'):''}
    ${r.notes?note('接待备注需人工落实<br>'+h(r.notes)):''}
    ${d.quoted?note('行程已随报价锁定。'+btn('unlockQuote','撤销报价确认','','link')):btn('reroute','按偏好重新编排','reset','outline full')}
    </section><section class="panel">${head('money','行程小计')}
    ${priceRow('全程活动',p.count+' 项 / 车程 '+p.totalDrive+' 分钟')}
    ${priceRow('票面合计',money(p.tickets*100))}
    ${priceRow('整团报价试算',money(quote().total),'bigline')}
    ${primary('go:2','供应商比价与报价')}</section></div></div>`
}
function replaceSite(index){
  const p=plan(),id=p.ids[activeDay][index]
  const body=YL.sites.filter(s=>s.id!==id).map(s=>{
    let err=''
    try{let ids=structuredClone(p.ids);ids[activeDay][index]=s.id;YL.route(d.r,d.rain,ids)}
    catch(e){err=e.message}
    return `<div class="between optionrow"><div><b>${s.name}</b>　${s.indoor?'室内':'户外'}<small>${clock(s.open)}–${clock(s.close)} · ${s.len} 分钟 · 成人 ¥${s.a} / 儿童 ¥${s.c}</small>${err?`<small class="error">${h(err)}</small>`:''}</div>${btn('swap:'+index+':'+s.id,'选用','','outline',!!err)}</div>`
  }).join('')
  pop('替换'+YL.sites[id].name,body)
}
function budgetLabel(q){
  return q.diff===null?'未限定预算':q.diff>0?'超出预算 '+money(q.diff):'预算结余 '+money(-q.diff)
}
function pricing(){
  const q=quote(),r=d.r,low=YL.cheapest(q.groups)
  const amounts=[r.days+' 车天',Math.ceil(people(r)/+r.room)+' 间 × '+(+r.days-1)+' 晚',people(r)+' 人 × '+(2*r.days-1)+' 餐','票面 '+money(plan().tickets*100)]
  const groups=q.groups.map((g,k)=>`<div class="supplier"><div class="between"><h3>${cats[k]}</h3><span class="muted">${amounts[k]}</span></div>
    ${!g[0].qty?'<p class="muted">本团无需此项费用</p>':`<div class="offers">${g.map(x=>{
      const on=d.selected[k]===x.j
      return `<button class="offer" data-action="vendor:${k}:${x.j}" aria-pressed="${on}" ${x.reason||d.quoted?'disabled':''}>
      <b>${x.name}</b><span>${x.val} ${x.unit}</span>
      <strong>${money(x.amount)}</strong>${x.reason?`<small class="error">${x.reason}</small>`:x.j===low[k]?'<small>可选最低价</small>':'<small>可接待</small>'}</button>`
    }).join('')}</div>`}</div>`).join('')
  const budget=budgetLabel(q)
  return `<div class="columns wideleft"><section class="panel">${head('money','供应商比价',`<div class="buttons">${btn('rates','修改询价','edit','link',d.quoted)}${btn('cheap','选最低价','','outline',d.quoted)}</div>`)}
    ${groups}<small>合成询价，按整团容量筛选。车辆每天一台，餐饮含每日午餐与非末日晚餐。</small></section>
    <section class="panel aside">${head('bill','单团报价',tag(d.quoted?'已确认':'试算中'))}
    ${q.rows.map(x=>priceRow(cats[x.k],money(x.amount))).join('')}
    ${priceRow('资源总成本',money(q.cost),'subtotal')}
    ${priceRow(`<label>服务费 <input aria-label="服务费率" id="rate" type="number" min="0" max="100" value="${d.rate}" ${d.quoted?'disabled':''}> %</label>`,money(q.fee))}
    <div class="total"><span>整团报价</span><strong>${money(q.total)}</strong><div>人均约 ${money(q.each)}　·　${people(r)} 人</div></div>
    <div id="budgetLabel">${note(budget,q.diff>0?'warn':'')}</div>
    ${d.quoted?primary('go:3','制作出团材料'):btn('quote','确认报价','check','primary full')}
    ${btn('clientQuote','下载客户报价单','download','outline full')}
    ${btn('quoteZip','内部报价与成本包','download','link full')}
    ${d.quoted?btn('unlockQuote','撤销报价确认','','subtle full',d.settled):''}</section></div>`
}
function modifyRates(){
  const groups=quote().groups
  pop('修改供应商询价',`<p class="muted">填写整数单价，景点按票面百分比结算。只修改当前团。</p>`+groups.map((g,k)=>!g[0].qty?'':`<h3>${cats[k]} · ${g[0].unit}</h3><div class="grid3">${g.map(x=>field(x.name,`type="number" data-price="${k}-${x.j}" min="1"`,x.val)).join('')}</div>`).join(''),'保存并重算',()=>{
    let updates={}
    for(const inp of $$('[data-price]')){
      const id=inp.dataset.price,max=id[0]==='3'?100:99999
      if(!Number.isInteger(+inp.value)||+inp.value<1||+inp.value>max)return fail('请输入 1–'+max+' 的整数')
      updates[id]=+inp.value
    }
    d.custom=updates;modal.close();render();toast('已重算当前组合，可重新选最低价')
  },true)
}
function docErrors(){
  const errs=YL.rosterIssues(d.roster,d.r)
  if(Object.values(d.meet).some(x=>!x.trim())||d.meet.time>'09:00')errs.unshift('请填写领队与集合信息，集合时间不能晚于 09:00')
  return errs
}
function documents(){
  const errors=docErrors(),m=d.meet
  return `<div class="columns wideleft">
   <div class="stack"><section class="panel">
    ${head('users','名单与分房',btn('import','粘贴名单','upload','link',d.docs))}
    <div class="between actionbar">
    <span class="muted">${d.roster.length} / ${people(d.r)} 人 · ${+d.r.days===1?'当天往返':Math.ceil(people(d.r)/+d.r.room)+' 间'+(d.r.room==='1'?'单人间':'双床房')}</span>
    <div class="buttons">${btn('mock','模拟名单','','subtle',d.docs)}${btn('rooms','自动分房','','outline',d.docs||d.r.days==='1')}</div></div>
    <div class="scroll list"><table class="roster"><thead><tr><th>姓名</th><th>类型</th><th>联络代号</th><th>房号</th><th></th></tr></thead>
    <tbody>${d.roster.map((x,i)=>`<tr>${['name','kind','contact','room'].map((k,j)=>{
      let a=`data-row="${i}" data-k="${k}" aria-label="第${i+1}行${['姓名','类型','联络代号','房号'][j]}" ${d.docs||k==='room'&&d.r.days==='1'?'disabled':''}`
      return `<td>${k==='kind'?`<select ${a}>${options([['成人','成人'],['儿童','儿童']],x[k])}</select>`:`<input ${a} maxlength="24" value="${h(x[k])}">`}</td>`
    }).join('')}<td><button aria-label="删除第${i+1}行" data-action="removeRow:${i}" class="subtle" ${d.docs?'disabled':''}>${ic('trash',16)}</button></td></tr>`).join('')}</tbody></table></div>
    ${btn('addRow','添加团员','plus','link',d.docs||d.roster.length>=60)}
    </section>
    <section class="panel">${head('clipboard','集合与应急信息')}
    <div class="grid2">${[['place','集合地点'],['time','集合时间'],['guide','领队称呼'],['code','应急联络代号']].map(([k,l])=>field(l,`data-meet="${k}" maxlength="40" ${k==='time'?'type="time"':''}`,m[k],d.docs?'disabled':'')).join('')}</div></section></div>
    <section class="panel aside">${head('folder','出团材料',tag(d.docs?'已确认':'待核对'))}
    <div id="docstate">${docState(errors)}</div>
    ${Out.names.map((v,i)=>`<button class="file" data-action="preview:${i}">${ic('note')}${v}<span>预览 ${ic('right',15)}</span></button>`).join('')}
    <div id="docActions">${docActions(errors)}</div>
    <small>文件包含 5 份可打印网页及名单、分房 CSV。请勿录入真实个人信息。</small></section></div>`
}
function docState(errors){
  return errors.length?note(errors.slice(0,3).map(h).join('<br>')+(errors.length>3?' 等 '+errors.length+' 项':''),'warn'):note('人数、房间与儿童同住校验通过')
}
function docActions(errors){
  return d.docs?btn('docsZip','下载出团材料包','download','primary full')+primary('go:4','归集费用与发票')+btn('unlockDocs','修改名单与集合信息','','subtle full',d.settled):
    btn('confirmDocs','确认名单与材料','check','primary full',!!errors.length)
}
function preview(i){
  pop(Out.names[i],(!d.docs?note('内部预览，信息尚未确认','warn'):'')+`<div class="preview">${Out.doc(d,plan(),quote(),i)}</div>`,'',null,true)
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
function expenses(){
  const q=quote(),a=reconcile(),bad=a.issues.filter(x=>x.length).length
  const items=d.entries.map((e,i)=>{
    const issues=a.issues[i]
    if(filter&&!issues.length)return ''
    return `<div class="expense">
      <div class="between"><b>${i+1}. ${cats[e.cat]} · ${h(e.vendor)}</b><strong>${money(e.cost)}</strong></div>
      <small>${e.date}　票号 ${h(e.no||'未填')}　票面 ${money(e.bill)}</small>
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
    ${head('clipboard','对账汇总',tag(d.settled?'已结算':'待确认'))}
    ${table(['项目','预算成本','实际支出','票面'],a.rows.map((x,i)=>[cats[i],num(x.budget),num(x.cost),num(x.bill)]))}
    ${priceRow('整团报价',money(q.total))}
    ${priceRow('实际支出',money(a.cost))}
    ${priceRow('票面合计',money(a.bill))}
    ${priceRow('实付减票面',money(a.cost-a.bill),a.cost!==a.bill?'error':'')}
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
  const current=d
  const list=[]
  for(const x of quote().rows.filter(x=>x.amount)){
    const no='DEMO'+d.n+'00'+(x.k+1),cost=x.amount+(x.k===2?6000:0)
    const data=YL.csv([['合成票据，仅演示'],['票号','单位','金额','类别'],[no,x.name,num(cost),cats[x.k]]])
    const file=await attachment(cats[x.k]+'模拟票据.csv',YL.encode(data),'csv')
    list.push({cat:x.k,vendor:x.name,date:d.r.date,cost,no,bill:x.k===2?x.amount:cost,files:[file],note:x.k===2?'加餐 60 元，模拟录入差错，请核对附件':'模拟费用',checked:false})
  }
  if(d!==current||!d.quoted||d.entries.length||d.settled)return
  d.entries=list;filter=false;render();toast('已加入模拟账单，餐饮票面少录 60 元')
}
function entryDialog(i=-1,copy=false){
  const e=d.entries[i]||{cat:0,vendor:quote().rows[0].name,date:d.r.date,files:[],no:'',note:''}
  const index=copy?-1:i
  const body=`<div class="grid2">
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
  pop(copy?'复制费用':i>=0?'编辑费用':'录入费用',body,'保存并核对',async()=>{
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
    const next=d.entries.slice();next[index<0?next.length:index]=item
    if(next.flatMap(x=>x.files).reduce((s,f)=>s+f.data.length,0)>3200000)return fail('附件总量超过 2.4 MB，请压缩后再试')
    const old=d.entries
    d.entries=next;save()
    if(!saveOK){d.entries=old;save();return fail('本机存储不足，本笔未保存，请减少附件大小')}
    modal.close();filter=false;render();toast('已保存，台账与对账汇总已更新')
  })
  $('#ecat').onchange=()=>$('#evendor').value=quote().rows[+$('#ecat').value].name
}
function profiles(){
  const list=history()
  return `<section class="panel">${head('users','客户档案与复购',`<div class="buttons">${btn('profileCsv','导出记录','download','outline')}${btn('new','新建团','plus','primary')}</div>`)}
    <p class="muted">按虚构称呼匹配，确认报价后留档。仅已结算的团计入模拟成交额。</p>
    <div class="grid2">${[...new Set(list.map(x=>x.name))].map(name=>{
      const records=list.filter(x=>x.name===name).sort((a,b)=>b.date.localeCompare(a.date))
      const last=records[0]
      return `<article class="customer"><div class="between"><div class="person"><div class="avatar">${h(name[0])}</div><div><b>${h(name)}</b><small>${records.length} 次报价　·　成交额 ${money(records.reduce((s,x)=>s+(x.settled?x.total:0),0))}</small></div></div>${btn('new:'+list.indexOf(last),'沿用偏好','','link')}</div>
      <div class="chips compact">${[...new Set(records.flatMap(x=>x.prefs))].map(x=>tag(h(x))).join('')}</div>
      ${records.map(x=>`<div class="profileline"><div class="between"><b>${x.date} · ${h(x.title)}</b><strong>${money(x.total)}</strong></div><small>${x.id} · ${x.number} 人 · ${x.days} 天　${x.settled?'已结算':'已报价'}</small><div class="muted">${h(x.notes||'暂无备注')}</div><details><summary>查看沟通与已排项目</summary><p>${h(x.source||'手工录入，无沟通原文')}</p><small>已排项目　${h(x.projects?.join('、')||'未记录')}</small></details></div>`).join('')}</article>`
    }).join('')}</div></section>`
}
function newTrip(index){
  const list=history(), item=list[index]
  ask('新建团并切换工作区',`本地仅保留一个团的完整工作区。${d.quoted?'当前客户、偏好及报价摘要会保留在档案。':'当前未确认报价的草稿将清除。'}名单、询价与费用附件将清除，所需文件请先导出。${item?'将带入 '+h(item.name)+' 的偏好及备注，请重新核实。':''}`,'新建团',()=>{
    d=create(-1,list,d.n+1)
    if(item)Object.assign(d.draft,{name:item.name,prefs:[...item.prefs],notes:item.notes})
    activeDay=0;filter=false;go(0)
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
function deliver(label,files){download(d.id+'-'+label+'.zip',YL.zip(files));toast('已生成 '+label+' · '+files.length+' 份文件')}
async function action(code){
  const [a,...args]=code.split(':'),[i,j]=args.map(Number)
  switch(a){
    case 'go':go(i);break
    case 'close':modal.close();break
    case 'accept':{
      const b=modal.querySelector('[data-action="accept"]')
      b.disabled=true
      try{await accept?.()}finally{b.disabled=false}
      break
    }
    case 'help':help();break
    case 'rules':rules();break
    case 'reset':ask('重置所有示例？','这会清除本应用的本地团务、附件与复购记录，并恢复初始合成数据。所需文件请先下载。','确认重置',()=>{
      d=create();activeDay=0;filter=false;go(0);toast('已恢复初始示例')
    });break
    case 'rename':
      pop('修改团名',field('团名','id="newtitle" maxlength="26"',d.title||YL.title(d.draft)),'保存',()=>{
        const t=$('#newtitle').value.trim()
        if(!t)return fail('请填写团名')
        d.title=t;d.named=true;modal.close();render()
      });break
    case 'clear':$('#source').value='';$('#source').dispatchEvent(new Event('input',{bubbles:true}));$('#source').focus();break
    case 'extract':parseInput();break
    case 'pref':{
      const v=prefs[i],r=d.draft
      r.prefs=r.prefs.includes(v)?r.prefs.filter(x=>x!==v):[...r.prefs,v]
      $('#chips').innerHTML=chips(r);$('#summary').innerHTML=summary()
      $('#chips button:nth-child('+(i+1)+')').focus({preventScroll:true})
      updateDraft();break
    }
    case 'confirmReq':confirmReq();break
    case 'day':activeDay=i;render();break
    case 'rain':case 'reroute':{
      const run=()=>{d.manual=null;if(a==='rain')d.rain=!d.rain;render();toast('已重排行程，报价同步更新')}
      if(d.manual) ask('重新编排行程','将清除手动替换的项目，按当前偏好重新计算。','重新编排',run)
      else run()
      break
    }
    case 'replace':replaceSite(i);break
    case 'swap':{
      const ids=plan().ids
      ids[activeDay][i]=j;YL.route(d.r,d.rain,ids)
      d.manual=ids;modal.close();render();toast('已更新行程、车程与门票成本');break
    }
    case 'vendor':d.selected[i]=j;render();break
    case 'rates':modifyRates();break
    case 'cheap':d.selected=YL.cheapest(quote().groups);render();toast('已选用各项可接待的最低报价');break
    case 'quote':{
      const q=quote(), p=plan()
      ask('确认整团报价',`整团报价 <b>${money(q.total)}</b>，资源成本 ${money(q.cost)}，服务费 ${money(q.fee)}。确认后锁定行程与价格，写入客户档案。${p.days.some(day=>!day.visits.length)?note('部分日期无可用项目，暂作自由活动','warn'):''}${q.diff>0?note('超预算 '+money(q.diff)+'，请先取得客户同意','warn'):''}${p.unmet.length?note('未满足偏好　'+p.unmet.map(h).join('、'),'warn'):''}`,'已核对，确认报价',()=>{d.quoted=true;render();toast('报价已确认，已写入客户档案')})
      break
    }
    case 'unlockQuote':
      if(d.settled)return fail('请先撤销结算')
      ask('撤销报价确认','将撤销本次报价和出团材料确认，保留名单与费用。修改后请重新核对并下载。','撤销确认',()=>{d.quoted=false;d.docs=false;render()});break
    case 'clientQuote':{
      const [[name,html]]=Out.quoteFiles(d,plan(),quote())
      download(d.id+'-'+name,new Blob([html],{type:'text/html;charset=utf-8'}));break
    }
    case 'quoteZip':deliver('报价与成本',Out.quoteFiles(d,plan(),quote()));break
    case 'mock':ask('重建模拟名单','将用当前人数生成虚构团员并自动分房，覆盖当前名单。','重建名单',()=>{d.roster=YL.assign(YL.mockRoster(d.r),d.r);render()});break
    case 'import':bulk();break
    case 'rooms':d.roster=YL.assign(d.roster,d.r);render();toast('已优先安排儿童和成人同房');break
    case 'removeRow':d.roster.splice(i,1);render();break
    case 'addRow':d.roster.push({name:'',kind:'成人',contact:'',room:''});render();$('.list').scrollTop=$('.list').scrollHeight;break
    case 'confirmDocs':
      if(docErrors().length)return fail(docErrors()[0])
      d.docs=true;render();toast('已确认，可下载整套材料');break
    case 'unlockDocs':d.docs=false;render();break
    case 'preview':preview(i);break
    case 'docsZip':if(d.docs&&!docErrors().length)deliver('出团材料',Out.materials(d,plan(),quote()));break
    case 'demoEntries':await demoEntries();break
    case 'filter':filter=!filter;render();break
    case 'entry':entryDialog(i);break
    case 'clone':entryDialog(i,true);break
    case 'del':ask('删除这笔费用？','将同时删除这笔费用的本地附件。','删除费用',()=>{d.entries.splice(i,1);render()});break
    case 'file':{
      const f=d.entries[i].files[j]
      download(f.name,new Blob([Out.bytes(f)]));break
    }
    case 'settle':{
      const rec=reconcile()
      if(!rec.ok)return fail('请先核实所有费用')
      ask('确认结算',`已核实全部票据与附件，实际支出 ${money(rec.cost)}，报价减实付 ${money(rec.margin)}。确认后会锁定账单，并更新模拟成交额。${rec.cost>quote().cost?note('实际支出超成本预算 '+money(rec.cost-quote().cost),'warn'):''}`,'确认结算',()=>{d.settled=true;render();toast('本团已结算，客户档案已更新')});break
    }
    case 'unsettle':ask('撤销结算','本团将从模拟成交额中扣除，可继续编辑账单。','撤销结算',()=>{d.settled=false;render()});break
    case 'expenseZip':deliver('费用结算',Out.settlement(d,quote(),reconcile()));break
    case 'new':newTrip(i);break
    case 'profileCsv':
      download('客户记录.csv',new Blob([YL.csv([['团号','客户','日期','团名','人数','天数','偏好','备注','沟通原文','已排项目','整团报价','状态'],...history().map(x=>[x.id,x.name,x.date,x.title,x.number,x.days,x.prefs.join('、'),x.notes,x.source,x.projects?.join('、'),num(x.total),x.settled?'已结算':'已报价'])])],{type:'text/csv;charset=utf-8'}));break
  }
}
function updateDraft(){
  $('#intakeIssues').innerHTML=intakeIssues()
  $('#summary').innerHTML=summary()
  $('[data-action="confirmReq"]').innerHTML=(changed()?'确认并编排行程':'查看行程')+ic('arrow',17)
  save();if(!d.r)banner()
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
    save()
  }else if(data.r){
    d.draft[data.r]=el.value
    if(data.r==='name')$('#previous').innerHTML=previous(d.draft)
    updateDraft()
  }else if(data.row!=null||data.meet){
    if(data.meet)d.meet[data.meet]=el.value
    else d.roster[+data.row][data.k]=el.value
    const errors=docErrors()
    $('#docstate').innerHTML=docState(errors);$('#docActions').innerHTML=docActions(errors)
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
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]')
  if(b&&!b.disabled)action(b.dataset.action).catch(err=>fail(err.message))
})
render()
