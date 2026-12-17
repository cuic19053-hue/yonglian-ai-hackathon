import './yl-third.js'
import {viewport} from './view.js'
import {initial,places,lookup,traffic,plans} from './park.js'
import {walk,recommend,reason,measure,replan,nextStop} from './planner.js'
import {openDialog,sourceLabel} from './dialogs.js'
import {isOld} from './events.js'
import {flatView} from './flat.js'
import {connect} from './stream.js'
import {Map,Route,ChartNoAxesCombined,Maximize,Minimize,Volume2,VolumeX,Search,List,LocateFixed,Plus,Minus,Layers,MapPin,Play,Pause,ChevronRight,ChevronLeft,Camera,Check,X,ArrowLeft,Clock3,FerrisWheel,Landmark,Wheat,House,PawPrint,Waves,Info,Mouse,RotateCcw,History,FileUp} from 'lucide'
const icons={Map,Route,ChartNoAxesCombined,Maximize,Minimize,Volume2,VolumeX,Search,List,LocateFixed,Plus,Minus,Layers,MapPin,Play,Pause,ChevronRight,ChevronLeft,Camera,Check,X,ArrowLeft,Clock3,FerrisWheel,Landmark,Wheat,House,PawPrint,Waves,Info,Mouse,RotateCcw,History,FileUp}
const icon=(name,size=18)=>{
  const [tag,attrs,children]=icons[name]
  return '<svg aria-hidden="true" viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+children.map(([el,a])=>'<'+el+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
}
const $=s=>document.querySelector(s)
const btn=(action,img,title,cls='')=>`<button type="button" class="tool ${cls}" data-act="${action}" title="${title}" aria-label="${title}">${icon(img,20)}</button>`
const sym=p=>`<i class="sym" style="--color:${p.color}">${icon(p.icon,16)}</i>`
let mode=new URLSearchParams(location.search).get('mode')==='ops'?'ops':'map',selected=null,plan=plans[0],quiet=false,auto=false,audio=false,saving=false
let wasOld=false,trip=null,focus='',budget=0,notice='',snapshot={ready:false,local:false,revision:0,log:[],data:initial()}
let timer,toastTimer,pop='',layer='names',query='',data=initial(),time=Date.now(),source='本机模拟'
const home=()=>mode==='map'&&!selected&&!trip
const ops=()=>mode==='ops'
const options=()=>({plan,state:data,quiet,budget,focus})
const planned=()=>trip?.route||recommend(options())
const clock=ts=>new Date(ts).toLocaleTimeString('zh-CN',{hour12:false})
const warning=()=>!snapshot.ready?'状态未更新，显示上次快照':Object.values(data).some(s=>isOld(s))?'有固定数据已超 10 分钟，请复核':''
function updateBadge(){
  const item=$('.source')
  if(item){
    item.classList.toggle('warn',!!warning())
    item.innerHTML=`<span></span>${snapshot.ready?(warning()?'数据待核':snapshot.local?'单机模拟':'联动模拟'):source}${icon('Info',14)}`
  }
}
const severity=s=>s.paused?'off':s.count>=s.capacity*.8?'busy':s.count>=s.capacity*.55?'warm':'good'
const status=id=>`<span data-status="${id}" class="tag ${severity(data[id])}">${traffic(data[id])}</span>`
const logo=`<svg width="45" height="44" viewBox="0 0 48 46" fill="none" aria-hidden="true">
<circle cx="32" cy="11.2" r="6.6" fill="#edb454"/>
<path d="M4 23Q3 9 17 4Q19 16 4 23" fill="#6eaa61"/>
<path d="M3 26C13 23 16 12 24 13C30 14 34 24 45 20Q42 29 29 24Q21 18 17 24L12 29Z" fill="#13765e"/>
<path d="M3 29Q15 26 23 30T45 25Q42 35 29 36C18 37 16 30 5 33Z" fill="#45a087"/>
<path d="M9 36C19 34 23 42 37 37Q23 48 9 36" fill="#0c6756"/>
</svg>`
const art=`<svg class="art" viewBox="0 0 320 150" fill="none" aria-hidden="true">
<circle cx="264" cy="44" r="18" fill="#f9d686"/>
<path d="M83 128Q194 59 232 72T326 37V151H90" fill="#d3e6c8"/>
<path d="M101 123Q189 75 251 101T331 95V152H66" fill="#b0d7ba"/>
<path d="M140 132Q264 105 332 62V145H144" fill="#87bfa8"/>
<g stroke="#edf7e7" stroke-width="1.6"><path d="M174 148Q224 109 330 87M123 145Q190 115 255 100M228 150Q284 101 339 102M278 158Q290 130 327 123"/></g>
<g transform="translate(258 53)"><path fill="#fffdf0" d="M-14 30L0 14H40V37H-14Z"/><path d="M-17 28L-3 10H37L49 27H9L-3 14L-13 28Z" fill="#427969"/><path d="M16 38V29H23V38M-6 34V28H0V34" fill="#518473"/></g>
<path d="M228 46q4 -3 7 1q0 -5 6 -7M208 40q5 -1 8 3q0 -6 6 -8" stroke="#45856d" stroke-width="1.7" stroke-linecap="round"/>
</svg>`
const gallery={
  craft:['陶瓷艺坊','https://www.yong-lian.cn/uploadfile/202204/fabc3fed06cb289.jpg'],
  cabin:['木屋','https://www.yong-lian.cn/uploadfile/202204/c36f76c98b7d6b6.jpg'],
  pet:['园区航拍','https://www.yong-lian.cn/static/nonglv/images/inner-wl-pic3.jpg'],
  play:['游乐场','https://www.yong-lian.cn/static/nonglv/images/inner-wl-pic2.jpg']
}
let canvas=$('#scene'),view
const pick=id=>{
  if(pop){closePop();return}
  if(id&&id!==selected)openArea(id)
  else if(!id&&selected)back()
}
function useFlat(){
  const alternate=canvas.cloneNode()
  canvas.replaceWith(alternate);canvas=alternate
  canvas.setAttribute('aria-label','江南农耕文化园平面导览')
  $('#map').classList.add('fallback')
  document.body.classList.add('no3d')
  view=flatView(canvas,pick)
}
const context=canvas.getContext('webgl2',{antialias:true,alpha:false})
if(!context)useFlat()
else{
  try{
    view=viewport(canvas,pick,()=>{if(auto)pause();if(pop)closePop()},context)
    canvas.addEventListener('webglcontextlost',()=>{useFlat();render();toast('三维显示中断，已切换平面导览')})
  }catch{useFlat()}
}
function toast(msg){
  $('#toast').textContent=msg;$('#toast').classList.add('show')
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200)
}
function header(){
  $('header').innerHTML=`<button class="brand" data-act="map">${logo}永联云游</button>
  <nav>${[['map','Map',view.flat?'平面导览':'三维导览'],['route','Route','游览路线'],['ops','ChartNoAxesCombined','运营看板']].map(([key,img,title])=>`<button class="${mode===key?'chosen':''}" data-act="${key}" aria-pressed="${mode===key}">${icon(img,19)}${title}</button>`).join('')}</nav>
  <div class="settings"><button data-act="info" class="source" title="查看模型与数据说明"><span></span>模拟数据${icon('Info',14)}</button>
  ${btn('audio',audio?'Volume2':'VolumeX',audio?'关闭语音讲解':'开启语音讲解')}${document.fullscreenEnabled?btn('screen',document.fullscreenElement?'Minimize':'Maximize',document.fullscreenElement?'退出全屏':'全屏展示'):''}</div>`
}
function markers(){
  const order=mode==='route'&&!selected?planned().ids:[]
  $('#labels').innerHTML=layer==='none'&&!ops()?'':places.map(p=>{
    const s=data[p.id],show=ops()||layer==='flow',idx=order.indexOf(p.id)
    const sub=isOld(s)?'<span class="detail busy">待复核</span>':show?`<span class="detail ${severity(s)}">${s.count} 人 · ${traffic(s)}</span>`:s.paused?'<span class="detail off">暂停体验</span>':''
    return `<button class="pin${selected===p.id?' here':''}" data-act="area" data-id="${p.id}" style="--color:${p.color}" title="${p.name}">${idx>=0?`<i class="stepNo">${idx+1}</i>`:sym(p)}<span>${p.short}${sub}</span></button>`
  }).join('')
  view.markers(document.querySelectorAll('.pin'),$('#pointer'))
}
const compass=`<button class="compass" data-act="north" aria-label="恢复正北方向" title="恢复正北方向"><svg id="pointer" width="60" height="60" viewBox="0 0 60 60">
<circle cx="30" cy="30" r="28.5" fill="#fffe" stroke="white" stroke-width="2"/>
<circle cx="30" cy="30" r="25" stroke-dasharray="1 3.91" fill="none" stroke="#9fb4ac" stroke-width="2"/>
<circle cx="30" cy="9" r="6.3" fill="#fff"/>
<text x="30" y="12" text-anchor="middle" font-size="10" font-weight="700" fill="#294a42">N</text>
<path fill="#d76a54" d="M30 15L37 34L30 30L23 34Z"/><path fill="#476d64" d="M30 48L37 34L30 30L23 34Z"/>
</svg></button>`
function render(aim=true){
  header();updateBadge();pop='';query=''
  $('#ui').innerHTML=`
    ${home()?`<div class="search glass">${icon('Search',20)}<input type="search" id="q" aria-label="搜索景点或设施" placeholder="搜索景点或设施" autocomplete="off">${btn('list','List','景点列表')}</div>
    <section class="intro glass">${art}<h1>江南农耕文化园</h1><p>${icon('MapPin',15)} 江苏 · 张家港 · 永联村</p>
    <div><button class="primary" data-act="roam">${icon('Play',16)}开始漫游</button></div></section>`:
    '<section class="panel glass" aria-label="功能面板"></section>'}
    ${view.flat?'<div class="modeLabel">三维不可用 · 平面导览</div>':compass}
    <div class="maptools">${btn('shot','Camera','保存当前视角明信片','glass')}${!ops()?btn('layers','Layers','地图图层','glass'):''}
      <div class="stack glass">${btn('plus','Plus','放大')}${btn('minus','Minus','缩小')}${btn('reset','LocateFixed','重置视角')}</div>
    </div>
    <div id="pop"></div>
    <button class="legend" data-act="info">${icon('Info',13)} 示意模型 · 点位待核</button>
    ${home()&&!view.flat?'<div class="tip">'+icon('Mouse',16)+' 拖动旋转<span></span>滚轮缩放<span></span>右键平移</div>':''}
  `
  document.body.classList.toggle('withPanel',!home())
  if(home()){
    $('#q').onfocus=()=>openPop('list')
    $('#q').oninput=e=>{query=e.target.value;openPop('list')}
    $('#q').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('.results button[data-act=area]')?.click()}
  }else panel()
  markers()
  if(aim)view.aim(selected,!home())
  view.route(mode==='route'?planned().ids:[],trip?.from)
  if(!home()){
    const heading=$('.panel h2')
    if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
  }
}
function results(){
  const found=places.filter(p=>(p.name+p.keywords+p.device+p.short).includes(query.trim()))
  return `<div class="results glass"><div class="row"><b>园区景点</b>${btn('close','X','关闭列表')}</div>${found.map(p=>`<button data-act="area" data-id="${p.id}">${sym(p)}<span>${p.name}</span>${status(p.id)}${icon('ChevronRight',15)}</button>`).join('')||'<p>没有找到相关景点，试试“陶艺”或“摩天轮”。</p>'}</div>`
}
function openPop(name){
  pop=name
  let html=''
  if(name==='list')html=results()
  if(name==='layers')html=`<section class="layers glass"><b>地图图层</b>${[['names','景点名称'],['flow','分区客流'],['none','纯净模型']].map(([k,t])=>`<button data-act="layer" data-id="${k}">${t}${layer===k?icon('Check',16):''}</button>`).join('')}</section>`
  if(name==='info')html=`<div class="scrim" data-act="close"></div><section class="info glass" role="dialog" aria-label="模型与数据说明"><div class="row"><h2>模型与数据说明</h2>${btn('close','X','关闭说明')}</div>
    <p>以张家港永联小镇的江南农耕文化园为原型。六个分区参考市文旅部门介绍，建筑和水岸参考公开照片与航拍建模。</p>
    <p>道路、建筑尺寸、木屋和农园位置为估计值，不能用于现场导航。人流、设施开关和停留时间均为演示设定，未连接景区设备。</p>
    <p>模拟步行时间按示意步道长度折算，不含排队和返程。${snapshot.local?'单机版仅在当前页面生效，刷新后重置。':'联动版与同一服务的窗口共享状态。'}${warning()}</p>
    <p>电脑拖动旋转，右键拖动平移，滚轮缩放。手机用双指平移或缩放。点击相机可保存当前视角。</p><small>${source} · 数据每 6 秒刷新</small>
    <div class="links"><a href="https://www.zjg.gov.cn/zjg/lyxx/202209/561d502ab69946799e69c26abd51c0fa.shtml" target="_blank" rel="noopener">分区来源</a><a href="https://nonglv.yong-lian.cn/index.php?c=category&id=61" target="_blank" rel="noopener">园方相册</a><a href="https://www.chinanews.com/tp/2020/06-13/9211392.shtml" target="_blank" rel="noopener">航拍参考</a></div></section>`
  $('#pop').innerHTML=html
  if(name==='info')$('.info button').focus()
}
function closePop(){pop='';$('#pop').innerHTML='';if($('#q')){$('#q').blur();$('#q').value='';query=''}}
function syncTags(){
  for(const elem of document.querySelectorAll('[data-status]')){
    const s=data[elem.dataset.status]
    elem.textContent=traffic(s)
    elem.className='tag '+severity(s)
  }
}
function panel(){
  const el=$('.panel')
  if(!el)return
  const prevScroll=el.scrollTop
  const was=document.activeElement
  const restore=el.contains(was)&&was.dataset.act?was.dataset:null
  let content=''
  const top=(title,prev=false)=>`<div class="row top">${prev?btn('back','ArrowLeft','返回'):''}<h2>${title}</h2>${btn('map','X','返回三维导览')}</div>`
  if(selected){
    const p=lookup[selected],s=data[selected]
    content=top(p.name,true)
    if(warning()&&!ops())content+='<p class="advice alert">'+warning()+'</p>'
    if(ops()){
      content+=`<div id="current">${areaStats(p,s)}</div>
      <hr><h3>模拟现场上报</h3>
      ${p.id==='play'?'<div class="presets"><button data-act="preset" data-id="busy">上报密集</button><button data-act="preset" data-id="stop">暂停摩天轮</button><button data-act="preset" data-id="open">恢复开放</button></div>':''}
      <form id="update" data-revision="${snapshot.revision}"><label>分区人数<input type="number" value="${s.count}" min="0" max="99999" step="1" required name="count"></label>
      <label>${p.device}<select name="paused"><option value="false">正常开放</option><option value="true"${s.paused?' selected':''}>暂停体验</option></select></label>
      <p class="note">上报后固定本区数据，仅影响演示。暂停体验会移除对应停留点。</p>
      <button class="primary wide" type="submit">更新模拟数据</button></form>
      <button class="backlink" data-act="restore">${icon('RotateCcw',15)} 恢复自动模拟</button>`
    }else{
      const displayText=s.paused?p.device+'暂时无法体验。可在路线页查看其余开放站点。':p.text
      content+=`${trip?tourInfo():''}<div class="stats">${status(p.id)}<span>${icon('Clock3',15)} 建议 ${p.minutes} 分钟</span></div>
      <p class="story">${displayText}</p>
      ${gallery[p.id]?`<a class="ref" href="${gallery[p.id][1]}" rel="noopener noreferrer" target="_blank">${icon('Camera',15)}查看园方实拍 · ${gallery[p.id][0]} ${icon('ChevronRight',13)}</a>`:''}
      <div class="facility">${sym(p)}<span>${p.device}</span><b class="${s.paused?'off':'good'}">${s.paused?'已暂停':isOld(s)||!snapshot.ready?'待核实':'可体验'}</b></div>
      ${trip?tourControls():
      `<div class="actions"><button class="primary" data-act="listen">${icon('Volume2')}听讲解</button><button class="light" data-act="directions">${icon('Route')}查看路线</button></div>`}`
    }
  }else if(ops()){
    const rows=plans[0].ids.map(id=>lookup[id])
    const count=places.reduce((n,p)=>n+data[p.id].count,0),paused=places.filter(p=>data[p.id].paused).length
    const busy=places.filter(p=>!data[p.id].paused&&severity(data[p.id])==='busy').length
    content=top('园区运行概况')+`<small class="stamp">${source} · ${clock(time)} · ${snapshot.local?'仅当前窗口':'同服务窗口共享'}</small>
      ${warning()?'<div class="advice alert">'+warning()+'</div>':''}
      <div class="opsTools"><button data-act="import">${icon('FileUp',15)}导入样例</button><button data-act="history">${icon('History',15)}记录 ${snapshot.log.length||''}</button><button data-act="resetAll">${icon('RotateCcw',15)}重置</button></div>
      <div class="numbers"><div><small>分区总人数</small><strong>${count.toLocaleString()}</strong></div><div><small>人流密集</small><strong class="busy">${busy}</strong></div><div><small>暂停体验</small><strong>${paused}</strong></div></div>
      <div class="row"><h3>分区客流与设施</h3><small>点击上报</small></div>
      <div class="areas">${rows.map(p=>{
        const s=data[p.id],n=Math.round(s.count/p.capacity*100)
        return `<button data-act="area" data-id="${p.id}"><div class="row"><b>${p.short}</b>${status(p.id)}<small>${isOld(s)?'待复核':s.source==='import'?'导入':s.manual?'手工':'模拟'}</small><span>${s.count} 人</span>${icon('ChevronRight',14)}</div><div class="bar"><i class="${severity(s)}" style="width:${Math.min(n,100)}%"></i></div></button>`
      }).join('')}</div><small>密集阈值为模拟容量的 80%。点击分区可上报。</small>`
  }else{
    content=top('游览路线')+routePanel()
  }
  el.innerHTML=content;el.scrollTop=prevScroll
  if(restore)el.querySelector('[data-act="'+restore.act+'"]'+(restore.id?'[data-id="'+restore.id+'"]':''))?.focus({preventScroll:true})
  if($('#update'))$('#update').onsubmit=async e=>{
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    await save({count:Number(fields.get('count')),paused:fields.get('paused')==='true'},Number(e.currentTarget.dataset.revision))
  }
}
function areaStats(p,s){
  return `${warning()?'<p class="advice alert">'+warning()+'</p>':''}<div class="stats">${status(p.id)}<span>当前 ${s.count} 人 / 模拟容量 ${p.capacity} 人</span></div><small>${p.device} · ${s.paused?'暂停体验':'正常开放'} · ${sourceLabel(s)} · ${clock(s.at||time)}</small>`
}

function tourInfo(){
  const r=trip.route
  const next=r.ids[1]
  return `<div class="advice" aria-live="polite">
    ${trip.notice?'<div class="changeReason">'+trip.notice+'</div>':''}
    <b>${next?'下一站　'+lookup[next].short+' · 步行约 '+r.legs[1].walk+' 分钟':'本次行程的最后一站'}</b>
    <small>含本站剩余 ${r.ids.length} 站 · 体验 ${r.visit} 分钟 · 估计步行 ${r.walking} 分钟</small>
    ${next?'<span class="upcoming">'+r.ids.map(k=>lookup[k].short).join(' → ')+'</span>':''}
  </div>`
}
function tourControls(){
  const n=trip.done.length+1,total=trip.done.length+trip.route.ids.length
  return `<div class="progress"><span style="width:${n/total*100}%"></span></div>
    <div class="row playback"><b>${plan.name} · ${n} / ${total}</b>
    <div class="pager"><button class="tool" data-act="prev" aria-label="上一站" ${n===1?'disabled':''}>${icon('ChevronLeft')}</button>
    ${btn('toggle',auto?'Pause':'Play',auto?'暂停漫游':'继续漫游','green')}
    ${btn('next','ChevronRight',n===total?'结束漫游':'下一站')}</div></div>`
}
function routePanel(){
  const r=planned(),ids=r.ids
  const missing=Object.keys(r.omitted),available=plan.ids.filter(id=>!reason(id,data,quiet))
  const why=ids.length?(focus&&ids.includes(focus)?'优先安排'+lookup[focus].short+'。':'')+
    (budget?'优先多逛几站，站数相同时选步行更短的路线。':'按主题顺序游览，暂停的体验将自动跳过。'):
    available.length?'当前时长无法安排一站，请增加时间。':quiet&&plan.ids.some(k=>!data[k].paused)?'可选区域人流密集，可关闭避开密集或换主题。':'本主题体验均已暂停，可换主题或等待恢复。'
  return `<div class="plans">${plans.map(p=>`<button aria-pressed="${plan===p}" class="${plan===p?'active':''}" data-act="plan" data-id="${p.id}">${icon(p.icon,18)}${p.name}</button>`).join('')}</div>
    <div class="row pref"><h3>可用时长</h3><button class="quiet" data-act="quiet" aria-pressed="${quiet}"><i></i>避开密集</button></div>
    <div class="budget">${[45,60,90,0].map(n=>`<button data-act="budget" data-id="${n}" aria-pressed="${n===budget}">${n?n+' 分钟':'不限'}</button>`).join('')}</div>
    <div class="advice" aria-live="polite">
      <b>${ids.length?ids.length+' 站 · 预计 '+r.total+' 分钟':'暂时没有合适的行程'}</b>
      ${ids.length?`<small>体验 ${r.visit} 分钟 ＋ 估计步行 ${r.walking} 分钟</small>`:''}
      <div>${warning()||notice||why}</div>
      ${ids.length?'<button type="button" data-act="returnCheck">核算排队及返程</button>':''}
    </div>
    <div class="itinerary">${[...ids,...missing].map(id=>{
      const i=ids.indexOf(id)
      return `<button data-act="area" data-id="${id}" class="${i<0?'omit':''}"><i>${i<0?'–':i+1}</i><b>${lookup[id].short}</b>
      ${i<0?`<span class="tag off">${r.omitted[id]}</span>`:`<small>步行 ${r.legs[i].walk} 分</small>${status(id)}`}${icon('ChevronRight',14)}</button>`
    }).join('')}</div>
    <small class="footnote">从北入口出发，步行按示意路网估算，不含返程和排队。</small>
    <div class="dock">${ids.length?'<button class="primary wide" data-act="go">'+icon('Play',16)+'开始漫游</button>':
    '<button class="light wide" data-act="fresh">查看全园开放体验</button>'}</div>`
}
function refreshPlan(){
  panel();markers();view.route(planned().ids)
}
function refreshMarkers(){
  const active=document.activeElement
  const key=active.classList.contains('pin')?active.dataset.id:null
  markers()
  if(key)$('#labels [data-id="'+key+'"]')?.focus({preventScroll:true})
}
function refreshForm(){
  const form=$('#update')
  if(!form)return
  const conflict=Number(form.dataset.revision)!==snapshot.revision
  $('#current').innerHTML=areaStats(lookup[selected],data[selected])
    +(conflict?'<div class="error" role="alert">其他窗口已变更数据。<button data-act="reloadForm">载入最新值</button></div>':'')
  document.querySelectorAll('#update button,.presets button,[data-act=restore]').forEach(el=>el.disabled=conflict||!snapshot.ready||saving)
}
const update=connect(next=>{
  const old=snapshot,prev=data,before=mode==='route'?planned():null
  const stale=Object.values(next.data).some(s=>isOld(s))
  const signalChanged=old.ready!==next.ready||old.source!==next.source||wasOld!==stale
  wasOld=stale
  snapshot=next;data=next.data;time=next.updatedAt;source=next.source
  view.facility(data.play.paused)
  updateBadge()
  if(!$('#ui').children.length)return
  if(next.revision>old.revision&&next.log[0]?.source==='reset'&&old.ready){
    quiet=false;focus='';budget=0;plan=plans[0];layer='names'
    goMode(ops()?'ops':'map');toast('已恢复初始演示');return
  }
  const affected=places.filter(p=>prev[p.id].paused!==data[p.id].paused||traffic(prev[p.id])!==traffic(data[p.id]))
  if(old.ready&&!next.ready){
    if(auto)pause()
    toast('联动中断，已保留上次快照并自动重连')
  }else if(!old.ready&&next.ready&&old.source?.includes('重连'))toast('已重新连接，已同步最新快照')
  if(trip){
    const oldFirst=trip.route.ids[0]
    const current=replan(trip,options())
    if(current.notice){
      trip=current
      if(!trip.route.ids.length){
        const why=trip.done.length?'剩余体验均不可用，本轮已结束。':'暂无可游览的站点。'
        goMode('route');notice=why+'已返回路线选择，可调整偏好。';refreshPlan();toast(why);return
      }
      if(oldFirst!==trip.route.ids[0]){
        trip.notice+='。现前往'+lookup[trip.route.ids[0]].short
        showStop();toast(trip.notice);return
      }
      toast(trip.notice);view.route(trip.route.ids,trip.from)
    }else if(affected.some(p=>p.id===selected)&&!quiet){
      trip.notice=severity(data[selected])==='busy'?'本站人流密集，可手动前往下一站。':'本站客流已更新。'
    }
    if(current.notice||signalChanged||affected.length||old.revision!==snapshot.revision)panel()
  }else if(ops()){
    if(selected)refreshForm()
    else panel()
  }else if(mode==='route'&&!selected){
    const now=planned()
    if(before.ids.join()!==now.ids.join()){
      const dropped=before.ids.filter(id=>!now.ids.includes(id)).map(id=>lookup[id].short+'因'+now.omitted[id]+'跳过')
      const added=now.ids.filter(id=>!before.ids.includes(id)).map(id=>lookup[id].short+'已加入')
      notice=[...dropped,...added].join('，')
      view.route(now.ids)
    }else if(affected.length&&old.revision!==snapshot.revision)notice=''
    if(signalChanged||affected.length||old.revision!==snapshot.revision)panel()
  }else if(selected&&(signalChanged||affected.length||old.revision!==snapshot.revision))panel()
  if(signalChanged||affected.length||old.revision!==snapshot.revision||ops()||layer==='flow')refreshMarkers()
  syncTags()
})
async function save(input,revision=snapshot.revision){
  if(saving)return
  saving=true;refreshForm()
  const id=selected
  try{
    await update({id,input,revision})
    if(selected===id&&ops()){selected=null;render()}
    toast(lookup[id].short+(input.reset?'已恢复自动模拟':snapshot.local?'已更新，仅当前窗口生效':'已更新，联动窗口已同步'))
  }catch(e){toast(e.message)}finally{saving=false;refreshForm()}
}

function stopVoice(){window.speechSynthesis?.cancel()}
function narrate(){
  if(!selected)return
  if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){audio=false;header();updateBadge();toast('本机不支持语音，已显示文字讲解');return}
  stopVoice()
  const utter=new SpeechSynthesisUtterance(lookup[selected].name+'。'+(data[selected].paused?'当前体验暂停，请查看其他站点。':lookup[selected].text))
  utter.lang='zh-CN';utter.rate=1.05
  utter.onerror=e=>{if(!['canceled','interrupted'].includes(e.error))toast('本机语音不可用，请查看文字讲解')}
  speechSynthesis.speak(utter)
}
function pause(){
  auto=false;clearTimeout(timer);stopVoice()
  if(trip)panel()
}
function clearTour(){
  auto=false;clearTimeout(timer);stopVoice()
  trip=null
}
function showStop(){
  clearTimeout(timer);stopVoice()
  selected=trip.route.ids[0];render()
  if(audio)narrate()
  if(auto)timer=setTimeout(next,audio?21500:13000)
}
function next(){
  if(!trip)return
  trip=nextStop(trip,options())
  if(!trip.route.ids.length){goMode('route');toast('本次漫游结束');return}
  showStop()
}
function previous(){
  if(!trip?.done.length)return
  const done=trip.done.slice()
  let prior
  while(done.length){
    const last=done.pop()
    if(!reason(last,data,quiet)){prior=last;break}
  }
  if(!prior){toast('已游览的站点暂不可用');return}
  const from=done.length?lookup[done.at(-1)].entry:'gate'
  const spent=measure(done).total
  trip={done,spent,from,route:recommend({...options(),done,current:prior,spent,from})}
  showStop()
}
function launch(){
  const route=recommend(options())
  if(!route.ids.length){goMode('route');toast('暂无可用站点，查看路线原因');return}
  trip={route,done:[],from:'gate',spent:0}
  mode='route';auto=!matchMedia('(prefers-reduced-motion: reduce)').matches
  showStop()
}
function goMode(to){
  clearTour();selected=null;mode=to;notice='';render()
  if(to==='map')$('nav [data-act=map]').focus({preventScroll:true})
}
function openArea(id){clearTour();selected=id;render();refreshForm();if(audio&&!ops())narrate()}
function back(){clearTour();selected=null;render()}

function shot(){
  try{
    const src=view.snapshot(),card=document.createElement('canvas')
    card.width=src.width;card.height=src.height+Math.round(src.width*.118)
    const c=card.getContext('2d'),u=card.width/1200
    c.drawImage(src,0,0);c.translate(0,src.height);c.scale(u,u)
    c.fillStyle='#fffef6';c.fillRect(0,0,1200,145);c.fillStyle='#124e40'
    c.font='bold 38px Songti SC,serif';c.fillText(selected?lookup[selected].name:'江南农耕文化园',48,66)
    c.font='21px sans-serif';c.fillText('江苏张家港 · 永联小镇     |     '+(view.flat?'平面':'三维')+'示意图',48,108)
    c.textAlign='right';c.font='bold 32px sans-serif';c.fillText('永联云游',1152,81)
    const a=document.createElement('a');a.download='永联云游-'+(selected?lookup[selected].short:'全景')+'.png';a.href=card.toDataURL();a.click()
    toast('已生成当前视角的明信片')
  }catch(e){toast(e.message)}
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-act]')
  if(!el)return
  const {act,id}=el.dataset
  if(['history','import','resetAll'].includes(act)){
    openDialog(act,snapshot,async command=>{await update(command);toast(command.csv?'已导入样例，已更新推荐路线':'已恢复初始演示')})
    return
  }
  if(pop&&act!=='list'&&act!=='layers')closePop()
  switch(act){
    case 'returnCheck':{
      const r=planned()
      if(r.ids.length)window.ylOpenTrial({
        budget:budget||90,visit:r.visit,walk:r.walking,queue:0,back:walk(lookup[r.ids.at(-1)].entry,'gate')
      },(budget?'按当前时长。':'不限时暂按 90 分钟。')+'排队初填 0 分钟，请按现场改填。')
      break
    }
    case 'ops':case 'map':case 'route':goMode(act);break
    case 'back':back();break
    case 'list':case 'layers':case 'info':pop===act?closePop():openPop(act);break
    case 'layer':layer=id;markers();break
    case 'area':openArea(id);break
    case 'reset':view.aim(selected,!home());break
    case 'plus':view.zoom(1.24);break
    case 'minus':view.zoom(1/1.24);break
    case 'north':view.north();break
    case 'shot':shot();break
    case 'screen':
      try{await (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())}catch{toast('当前浏览器不支持全屏')}break
    case 'audio':audio=!audio;header();updateBadge()
      if(audio&&selected&&!ops())narrate()
      else{stopVoice();toast(audio?'已开启语音，选择景点即可收听':'已关闭语音讲解')}break
    case 'listen':narrate();break
    case 'reloadForm':panel();refreshForm();break
    case 'preset':{
      const form=$('#update')
      form.elements.count.value=id==='open'?120:219;form.elements.paused.value=String(id==='stop')
      form.requestSubmit();break
    }
    case 'plan':plan=plans.find(p=>p.id===id);focus='';notice='';refreshPlan();break
    case 'budget':budget=Number(id);notice='';refreshPlan();break
    case 'fresh':focus='';quiet=false;budget=0;plan=plans[0];notice='';refreshPlan();break
    case 'directions':focus=selected;plan=plans.find(p=>p.id!=='all'&&p.ids.includes(selected))||plans[0];goMode('route');break
    case 'quiet':quiet=!quiet;notice='';refreshPlan();break
    case 'roam':plan=plans[0];focus='';quiet=false;budget=0;launch();break
    case 'go':launch();break
    case 'toggle':if(auto)pause();else{auto=true;showStop()}break
    case 'prev':previous();break
    case 'next':next();break
    case 'restore':save({reset:true},Number($('#update').dataset.revision));break
  }
})
document.addEventListener('fullscreenchange',()=>{header();updateBadge()})
document.addEventListener('keydown',e=>{if($('dialog[open]'))return;if(e.key==='Escape'){if(pop)closePop();else if(selected)back();else goMode('map')}})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&auto)pause()})
render()
