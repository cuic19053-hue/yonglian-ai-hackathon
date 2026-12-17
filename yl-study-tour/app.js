(function(){
'use strict'
const {grades,themes,weathers,clock,examples,validate,reference,plan,rainPlan}=TourCore
const {esc,range}=Lesson
const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)]
const clone=x=>JSON.parse(JSON.stringify(x))
const icons={
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  info:'M12 11v6M12 7v.3 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z',
  rain:'M5 15a4 4 0 0 1-1-7 6.2 6.2 0 0 1 12-1 4 4 0 1 1 3 8M9 14l-2 5m7-5-3 7m7-4-1 3',
  cloud:'M6 18a4.8 4.8 0 0 1-1-9.5 6.4 6.4 0 0 1 12.5 1A4.3 4.3 0 1 1 18 18Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.6 1.6M18.4 18.4 20 20m0-16-1.6 1.6M5.6 18.4 4 20',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16',
  grid:'M3 4h18v16H3ZM3 10h18M3 15h18M10 4v16',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  shrink:'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
  sliders:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9M7 4h4v4H7ZM13 10h4v4h-4ZM8 16h4v4H8Z',
  pin:'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 6v6l4 2.5',
  route:'M8 18h9q5 0 5-4t-5-4H7Q2 10 2 6t5-4h9M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 3a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  wallet:'M19 8V5q0-2-2-2L5 5q-2 .5-2 3v10q0 2 2 2h15V8H3m18 4h-5a2 2 0 1 0 0 4h5Z',
  people:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20q0-6 8-6t8 6M17 5a4 4 0 0 1 0 7m2 3q3 1 3 5',
  down:'M6 9l6 6 6-6',
  next:'M9 6l6 6-6 6',
  close:'M5 5l14 14M5 19 19 5',
  check:'M4 12l5 5L20 6',
  plus:'M12 4v16M4 12h16',
  lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  unlock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8-1M12 15v2',
  shuffle:'M3 6h2q3 0 5 4m4 5q2 3 4 3h3m-3-3 3 3-3 3M3 18h2q3 0 7-6t6-6h3m-3-3 3 3-3 3',
  spark:'M10 3Q11 12 19 13 11 14 10 22 9 14 1 13 9 12 10 3ZM19 2v6m-3-3h6M4 3v4M2 5h4',
  book:'M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  bulb:'M9 18h6m-5 3h4m-5-6q0-1-2-3a6.5 6.5 0 1 1 10 0q-2 2-2 3Z',
  wheat:'M5 21 19 7M15 11q-2-8 6-9 1 7-6 9ZM11 15q-6-3-4-9 5 2 4 9ZM10 16q7-5 10 0-5 5-10 0ZM6 19q-6-3-4-8 5 2 4 8Z',
  leaf:'M5 18Q-1 6 13 5q6 0 8-3 2 21-13 17M3 22l12-12',
  craft:'M5 4h14l-3 4q6 4 4 9l-3 4H7l-3-4q-2-5 4-9ZM8 8h8m-12 5q4-3 8 0t8 0',
  lab:'M8 3h8m-6 0v6l-6 10q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8',
  file:'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h5',
  edit:'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4',
  alert:'M12 3 1.5 21h21ZM12 10v4m0 3v.2',
  flag:'M5 22V4q3-3 7 0t8 0v10q-4 3-8 0t-7 0'
}
function icon(id,size=18) { return '<svg class="icon i-'+id+'" aria-hidden="true" width="'+size+'" height="'+size+'" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>' }
$$('[data-icon]').forEach(n=>n.outerHTML=icon(n.dataset.icon))
const key='yl-study-tour:v1'
const fresh=()=>({data:examples(),avoid:'',confirmed:false,saved:[],pending:false})
let state=fresh(), result, group=0, view='map', category='sites', timer, expanded=false
const dialog=$('#dialog')
try {
  const item=JSON.parse(localStorage.getItem(key))
  if (item&&item.data&&Array.isArray(item.saved)) {
    // Display names belong to the park model, not the saved teaching parameters.
    const names=new Map(state.data.sites.map(s=>[s.id,s.name]))
    for(const snapshot of [item,...item.saved]){
      for(const s of snapshot.data.sites) s.name=names.get(s.id)
    }
    validate(item.data)
    state=item
  }
} catch { $('#save-warning').hidden=false }
const data=()=>state.data
const find=id=>data().sites.find(s=>s.id===id)
const name=id=>esc(find(id).name)
const locks=()=>Object.entries(data().locks)
function persist(){
  try { localStorage.setItem(key,JSON.stringify(state));$('#save-warning').hidden=true;return true }
  catch { $('#save-warning').hidden=false;return false }
}
function toast(message) {
  const t=$('#toast')
  t.textContent=message;t.hidden=false
  clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,3300)
}
function modal(title,body,foot='',large=false){
  dialog.className=large?'large':''
  dialog.innerHTML='<div class="modal-head"><h2 id="modal-title">'+esc(title)+'</h2><button class="square" data-act="close" aria-label="关闭">'+icon('close',21)+'</button></div><div class="modal-body">'+body+'</div>'+(foot?'<div class="modal-foot">'+foot+'</div>':'')
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('.modal-body').scrollTop=0
}
const btn=(act,label,symbol='',cls='')=>'<button type="button" class="btn '+cls+'" data-act="'+act+'">'+(symbol?icon(symbol):'')+label+'</button>'
const opts=(items,selected)=>items.map((s,i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+esc(s)+'</option>').join('')
function select(key,content,label) {
  return '<span class="select"><select name="'+key+'" aria-label="'+label+'">'+content+'</select>'+icon('down',16)+'</span>'
}
const input=(key,value,suffix='',type='number',max=9999)=>'<span class="input-unit"><input name="'+key+'" type="'+type+'" value="'+esc(value??'')+'" '+(type==='number'?'min="0" max="'+max+'" inputmode="numeric"':'')+' required>'+(suffix?'<span>'+suffix+'</span>':'')+'</span>'
const field=(label,content,cls='')=>'<label class="field '+cls+'"><span>'+label+'</span>'+content+'</label>'
const choice=(key,title,idx,selected,ic,radio=false)=>'<label class="choice"><input type="'+(radio?'radio':'checkbox')+'" name="'+key+'" value="'+idx+'" '+(selected?'checked':'')+'><span>'+icon(ic,17)+esc(title)+'</span></label>'
function form(){
  const f=data().input
  $('#inputs').innerHTML='<div class="section-head"><h2>'+icon('sliders',21)+'研学需求</h2><button type="button" data-act="cases" class="text">'+icon('book',16)+'参考案例</button></div>'+
    field('学生学段',select('grade',opts(grades,f.grade),'学生学段'))+
    '<div class="pair">'+field('学生人数',input('count',f.count,'人'))+field('人均预算',input('budget',f.budget,'元'))+'</div>'+
    '<div class="pair">'+field('入园时间',input('start',f.start,'','time'))+field('活动时长',input('duration',f.duration,'分钟'))+'</div>'+
    '<fieldset><legend>预计天气</legend><div class="weather">'+weathers.map((v,i)=>choice('weather',v,i,f.weather===i,['sun','cloud','rain'][i],true)).join('')+'</div></fieldset>'+
    '<fieldset><legend>研学主题 <small>可多选</small></legend><div class="topics">'+themes.map((v,i)=>choice('topics',v,i,f.topics.includes(i),['wheat','leaf','craft','lab'][i])).join('')+'</div></fieldset>'+
    '<button class="btn primary generate" type="submit">'+icon('spark',21)+'智能生成线路</button>'
}
function references() {
  const r=reference(data()),f=data().input
  const source=(key,title,list,matched,ic)=>'<label class="field"><span>'+icon(ic,16)+title+'</span>'+
    select(key,'<option value="auto">自动 · '+esc(matched.title)+'</option>'+list.map(item=>'<option value="'+esc(item.id)+'" '+(item.id===f[key]?'selected':'')+'>'+esc(item.title)+'</option>').join(''),title)+'</label>'
  $('#references').innerHTML='<div class="section-head"><h2>编排依据</h2><button class="text" data-act="rules">查看规则'+icon('next',14)+'</button></div>'+
    source('history','历史案例',data().cases,r.history,'book')+source('inspiration','创意素材',data().ideas,r.idea,'bulb')+
    '<p class="minor">均为合成示例。可在研学资源库编辑或新增，用于调整站点排序与任务卡。</p>'
}
function currentForm(){
  const fd=new FormData($('#inputs'))
  const num=k=>fd.get(k)===''?null:Number(fd.get(k))
  return {...data().input,grade:num('grade'),count:num('count'),budget:num('budget'),start:fd.get('start'),duration:num('duration'),weather:num('weather'),topics:fd.getAll('topics').map(Number)}
}
function status(){
  const pending=state.pending
  const approved=state.confirmed&&result.ok&&!pending
  $('#status').className=approved?'good':''
  $('#status').textContent=pending?'待重新生成':!result.ok?'需调整':approved?'已审阅':'待确认'
  $('#feedback').innerHTML=pending?'<div class="banner">'+icon('info')+'<span>需求已修改，当前仍为上次结果。请点击「智能生成线路」。</span></div>':!result.ok?'<div class="banner error">'+icon('alert',20)+'<div><b>暂时无法生成线路</b>'+result.errors.map(e=>'<p>'+esc(e)+'</p>').join('')+excluded(result)+'</div></div>':''
  if (!pending&&result.ok&&result.covered.length!==data().input.topics.length)
    $('#feedback').innerHTML='<div class="banner">'+icon('info')+'本次未覆盖'+data().input.topics.filter(i=>!result.covered.includes(i)).map(i=>themes[i]).join('、')+'，请尝试调整预算、时长或场地。</div>'
  if (locks().length) $('#feedback').innerHTML+='<div class="lock-line">'+icon('lock',16)+' A 组已锁定'+locks().map(([i,id])=>'<button data-unlock="'+i+'" title="解除锁定">第 '+(+i+1)+' 轮 '+name(id)+icon('close',14)+'</button>').join('')+'<button class="text" data-act="unlock">全部解锁</button></div>'
  for(const b of $$('[data-act="preview"],[data-act="shuffle"],[data-lock]')) b.disabled=pending||!result.ok
}
function excluded(r){
  return (r.excludedList||[]).map(e=>'<p class="minor">'+name(e.id)+'　'+esc(e.reason)+'</p>').join('')
}
function drawMap(){
  $('#art').innerHTML=TourMap.scene(data(),result,group)
  $('#map-group').innerHTML=result.ok?select('group',result.groups.map((g,i)=>'<option value="'+i+'" '+(i===group?'selected':'')+'>'+g.name+' 组路线 · '+g.size+' 人</option>').join(''),'地图分组'):''
  if (result.ok) $('#map-group').insertAdjacentHTML('afterbegin',icon('people',18))
}
function views(){
  $('#diagram').hidden=view!=='map'
  $('#rotations').hidden=view==='map'
  for(const b of $$('[data-view]')) {
    b.classList.toggle('on',view===b.dataset.view)
    b.setAttribute('aria-pressed',String(view===b.dataset.view))
    b.disabled=b.dataset.view==='table'&&!result.ok
  }
  $('#expand').innerHTML=icon(expanded?'shrink':'expand',19)
  $('#expand').title=expanded?'收起视图':'放大视图'
  $('#expand').setAttribute('aria-label',$('#expand').title)
}
function facts(){
  if(!result.ok) {$('#facts').innerHTML='';return}
  const g=result.groups[group]
  const metric=(ic,num,unit)=>'<div>'+icon(ic,21)+'<span><b>'+num+'</b> '+unit+'</span></div>'
  $('#facts').innerHTML=metric('pin',result.order.length,'个站点')+metric('clock',result.finish-result.start,'分钟')+metric('people',result.groups.length,'组轮换')+metric('route',(g.meters/1000).toFixed(2),'km')+metric('wallet',result.fee,'元/人')
}
function timeline() {
  const box=$('#timeline')
  box.hidden=!result.ok
  if(!result.ok) return
  const g=result.groups[group]
  const rows=g.visits.map((v,i)=>{
    const s=find(v.id),slot=result.rounds[i],n=result.order.indexOf(v.id)
    const locked=data().locks[n]===v.id
    return '<div class="stop"><div class="stop-main"><span class="num">'+(i+1)+'</span><div class="time"><strong>'+range(slot.begin,slot.finish)+'</strong><small>'+ (slot.finish-slot.begin)+' 分钟</small></div>'+
      '<div class="thumb '+s.id+'">'+TourMap.thumbnail(s.id)+'</div>'+
      '<div class="stop-info"><strong>'+esc(s.name)+'</strong><span class="indoor '+(s.rain?'':'outside')+'">'+(s.rain?'可避雨':'户外')+'</span><small>'+esc(s.title)+' · '+s.cost+' 元/人</small></div>'+
      '<button class="lock '+(locked?'locked':'')+'" data-lock="'+n+'" aria-label="'+(locked?'解锁':'锁定')+esc(s.name)+'" title="锁定 A 组第 '+(n+1)+' 轮的站点">'+icon(locked?'lock':'unlock',16)+'<span>'+(locked?'已锁定':'锁定')+'</span></button>'+
      '<button class="square detail" aria-label="展开'+esc(s.name)+'任务卡" aria-expanded="false" data-detail="'+i+'">'+icon('down')+'</button></div>'+
      '<div hidden class="detail-body" id="task-'+i+'"><p>本轮从上站步行约 '+v.walk+' 分钟（'+v.meters+' 米），'+clock(slot.depart)+' 出发。'+ (slot.rest?'活动后休整 10 分钟。':'')+'</p>'+Lesson.card(data(),result,v.id,n)+btn('site-'+s.id,'场地参数','edit','small')+'</div></div>'
  }).join('')
  box.innerHTML='<div class="section-head timeline-head"><div><h2>行程安排</h2><span class="minor">'+range(result.start,result.finish)+'</span></div><div class="right"><button class="text" data-act="shuffle">'+icon('shuffle',17)+'换条路线</button><i></i><button class="text" data-act="preview">'+icon('file',17)+'查看教案</button></div></div>'+
    '<div class="groups" aria-label="当前分组">'+result.groups.map((a,i)=>'<button data-group="'+i+'" aria-pressed="'+(i===group)+'" class="'+(i===group?'on':'')+'">'+a.name+' 组 <span>'+a.size+'人</span></button>').join('')+
    '<button data-act="rules" class="minor reason">编排说明'+icon('next',14)+'</button></div>'+
    '<div class="stops">'+rows+'</div>'+
    '<div class="summary-note">'+icon('flag',16)+'<span>'+clock(result.start)+' 出入口集合，'+clock(result.returnAt)+' 返抵，'+clock(result.finish)+' 离园。'+g.name+' 组步行约 '+g.walk+' 分钟，活动总费用 '+result.fee*data().input.count+' 元（全员）。</span></div>'
}
function show(){
  if (!result.ok||group>=result.groups.length) group=0
  if(!result.ok) view='map'
  drawMap()
  $('#rotations').innerHTML=result.ok?'<h3>分组轮换表</h3><p class="minor">每组错开一站出发，同轮各占一站。人数显示为本组人数 / 站点容量。</p>'+Lesson.rotation(data(),result):''
  facts();views();timeline();status()
}
function generate(avoid='',notice=''){
  state.avoid=avoid
  state.pending=false;state.confirmed=false
  result=plan(data(),avoid)
  references();show();persist()
  if(result.ok&&notice) toast(result.noAlternative?'当前约束下只有这一条可行线路':notice)
}
function restore() {
  result=plan(data(),state.avoid)
  if(state.pending) {state.confirmed=false;state.pending=false;state.avoid='';result=plan(data());persist()}
  form();references();show()
}
function setGroup(i) {group=i;drawMap();facts();timeline();status()}
function go(page){
  for(const b of $$('[data-page]')) {
    $('#'+b.dataset.page).hidden=b.dataset.page!==page
    b.classList.toggle('on',b.dataset.page===page)
  }
  if(page==='library') library()
  if(page==='saved') saved()
  window.scrollTo({top:0})
}
function expand(){
  expanded=!expanded
  $('#visual').classList.toggle('expanded',expanded)
  document.body.classList.toggle('fullscreen',expanded)
  for(const el of $$('.top, .heading, aside, #feedback, #timeline, footer')) el.inert=expanded
  if(!expanded) $('#visual').scrollIntoView({block:'nearest'})
  views()
}
function rules(){
  const current=!state.pending&&result.ok
  modal('编排规则与数据说明',(current?
    '<div class="soft"><h3>本次选择依据</h3><p>共检查 '+result.tested+' 种候选顺序，'+result.feasible+' 种可行。已覆盖'+(result.covered.map(i=>themes[i]).join('、')||' 0 个所选主题')+'。'+(state.avoid?'本次已尝试替换上一条路线。':'')+'</p>'+
    '<p>参考「'+esc(result.history.title)+'」　'+esc(result.history.note)+'</p><p>创意「'+esc(result.idea.title)+'」　'+esc(result.idea.method)+'</p>'+
    '<p>人均活动费用 '+result.fee+' 元，预算余 '+(data().input.budget-result.fee)+' 元/人。时长余 '+(data().input.duration-result.finish+result.start)+' 分钟，按 '+result.speed+' 米/分钟计算步行。</p>'+excluded(result)+'</div>':'')+
    '<h3>1. 筛选场地</h3><p>六区名称来自本地园区模型。设施、容量、时间、费用、天气、案例与外部灵感均为合成示例。按学段、开放时段、启用状态筛选，雨天只用标记可避雨的场地。</p>'+
    '<h3>2. 排序和轮换</h3><p>本地规则枚举不重复站序。每组至多 30 名学生，按最小场地容量收紧，均匀拆分，每组错开一站。各轮同步，按最长课时和最慢组步行预留，初中、高中每轮分别增加 3、5 分钟。四站以上第二轮后休整 10 分钟。</p>'+
    '<p>集合、总结各 10 分钟。路网最短距离采用模拟数据，雨天降速。锁定固定 A 组的站点与轮次，时间随重排变化。不同组的锁定统一映射到 A 组。</p>'+
    '<h3>3. 选择方案</h3><p>过滤超时、超预算、容量与开闭场冲突。综合站数、主题覆盖、参考案例的站点和次序加分，按花费、步行、等待和组数扣分。创意素材用于生成各站任务。换条路线会优先选其他可行顺序。</p>'+
    '<h3>使用边界</h3><p>本机计算，无在线模型、实时客流、预订或天气服务。预算只含学生活动费，人员配比、用餐、交通、保险、无障碍路径和场地安全需另行确认。存储仅限当前浏览器与入口。</p>',btn('close','知道了','','primary'))
}
function rain(){
  if(state.pending) generate()
  const alt=rainPlan(data()),r=alt.result
  const changed=alt.released?'<div class="banner error">'+esc(alt.originalErrors.join(' '))+' 采用时只解除 '+alt.removed.map(x=>'第 '+x.round+' 轮「'+name(x.id)+'」').join('、')+' 的锁定。原方案尚未改变。</div>':''
  const compare=result.ok&&r.ok?'<p>原线路 '+result.order.map(name).join(' → ')+'。人均费用由 '+result.fee+' 元调整至 '+r.fee+' 元。</p>':''
  modal('雨天备选',changed+(r.ok?'<div class="soft"><h3>'+r.order.map(name).join(' → ')+'</h3><p>'+range(r.start,r.finish)+'　'+r.groups.length+' 组轮换　'+r.fee+' 元/人　步速 '+r.speed+' 米/分钟</p>'+compare+'</div><p>只选可避雨场地，路段遮蔽、场地和天气预警须人工核实。采用后替换当前草案。</p>'+Lesson.rotation(alt.data,r):'<h3>暂无可行雨案</h3>'+r.errors.map(e=>'<p>'+esc(e)+'</p>').join('')+'<p>可考虑分批或改期，原方案保持不变。</p>')+excluded(r),
    btn('close','返回原方案')+(r.ok?btn('adopt',alt.released?'解除锁定并采用':'采用雨天方案','rain','primary'):''),true)
  if(r.ok) $('[data-act="adopt"]').onclick=()=>{
    state.data=alt.data;group=0;dialog.close();form();generate('','已采用雨天备选，请重新审阅')
  }
}
function preview(){
  if(state.pending||!result.ok)return
  const alt=data().input.weather===2?null:rainPlan(data())
  const approved=state.confirmed
  const checks=['已审阅各组人数、时间与活动费','已了解场地及天气参数须现场核验']
  modal('执行教案与任务卡',Lesson.content(data(),result,approved,alt),
    (approved?'<span class="approved">'+icon('check')+'已人工审阅</span>':'<div class="review">'+checks.map(s=>'<label><input type="checkbox">'+s+'</label>').join('')+'</div>')+
    (approved?btn('export','下载 HTML 教案','download','primary'):btn('approve','确认并保存','check','primary')),true)
  if(!approved){
    const approve=$('[data-act="approve"]')
    approve.disabled=true
    $('.review').onchange=()=>approve.disabled=!$$('.review input').every(e=>e.checked)
    approve.onclick=()=>{
      state.confirmed=true
      state.saved.unshift({id:Date.now(),data:clone(data()),avoid:state.avoid})
      const ok=persist()
      status();preview()
      if(!ok) $('.approved').textContent='仅本次有效，请及时下载'
    }
  } else {
    $('[data-act="export"]').onclick=()=>{
      const blob=new Blob([Lesson.html(data(),result,alt)],{type:'text/html;charset=utf-8'})
      const url=URL.createObjectURL(blob)
      const a=document.createElement('a')
      a.href=url;a.download='永联研学教案-'+weathers[data().input.weather]+'-'+data().input.count+'人.html'
      document.body.append(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(url),30000)
      dialog.close();toast('已生成离线教案，可用浏览器打开并打印')
    }
  }
}
function saved(){
  $('#saved').innerHTML='<div class="heading"><h1>我的方案</h1>'+btn('planner','返回策划','map')+'</div>'+
    '<p class="helper">人工审阅后自动保存到本浏览器。每份快照包含当时的场地、案例、素材与输入。</p>'+
    (state.saved.length?'<div class="collection">'+state.saved.map(s=>{
      const r=plan(s.data,s.avoid),f=s.data.input
      return '<section class="panel item"><span class="minor">'+new Date(s.id).toLocaleString('zh-CN')+'</span><h2>'+esc(r.history.title)+'</h2><p>'+grades[f.grade]+'　'+f.count+' 人　'+weathers[f.weather]+'　'+r.fee+' 元/人</p><p>'+r.order.map(name).join(' → ')+'</p><div class="item-foot">'+btn('load-'+s.id,'载入方案','book','small')+btn('delete-'+s.id,'删除','','small')+'</div></section>'
    }).join('')+'</div>':'<div class="panel empty">'+icon('book',36)+'<h2>还没有已审阅方案</h2><p>在教案预览中确认并保存后，方案会显示在这里。</p>'+btn('planner','开始策划','','primary')+'</div>')
}
function ask(title,body,label,action) {
  modal(title,'<p>'+body+'</p>',btn('close','取消')+btn('confirm',label,'','primary'))
  $('[data-act="confirm"]').onclick=()=>{dialog.close();action()}
}
const cats={sites:'场地设施',cases:'历史案例',ideas:'创意素材'}
function library(){
  const list=data()[category]
  $('#library').innerHTML='<div class="heading"><h1>研学资源库</h1>'+btn('planner','返回策划','map')+'</div>'+
    '<div class="section-head"><div class="tabs">'+Object.entries(cats).map(([k,v])=>'<button class="'+(k===category?'on':'')+'" data-cat="'+k+'">'+v+'</button>').join('')+'</div>'+
    (category!=='sites'?btn('add','新增'+(category==='cases'?'案例':'素材'),'plus','primary small'):'')+'</div>'+
    '<p class="helper">仅六区名称参考园区模型，以下内容均为合成示例。修改保存在本机，重新编排后生效，实际参数请现场确认。</p>'+
    '<div class="collection">'+list.map(s=>{
      const isSite=category==='sites',isCase=category==='cases'
      const body=isSite?'<div class="resource-art '+s.id+'">'+TourMap.thumbnail(s.id)+'</div><h2>'+esc(s.name)+'</h2><p>'+esc(s.room)+'　'+(s.enabled?s.rain?'可避雨':'户外':'已停用')+'</p><p>'+s.open+'–'+s.close+'　容量 '+s.capacity+' 人</p><p>'+s.duration+' 分钟　'+s.cost+' 元/人　'+grades[s.minGrade]+'起</p>':
        isCase?'<h2>'+esc(s.title)+'</h2><p>'+grades[s.grade]+'　'+weathers[s.weather]+'　'+s.topics.map(t=>themes[t]).join('、')+'</p><p>'+s.order.map(name).join(' → ')+'</p><p>'+esc(s.note)+'</p>':
        '<h2>'+esc(s.title)+'</h2><p>'+themes[s.topic]+'　'+esc(s.source)+'</p><p>'+esc(s.method)+'</p><p>材料　'+esc(s.materials)+'</p>'
      return '<section class="item panel">'+body+'<div class="item-foot">'+btn('edit-'+s.id,'编辑','edit','small')+(isSite?btn('capacity-'+s.id,'核算轮次','','small'):btn('use-'+s.id,'用于策划','check','small'))+'</div></section>'
    }).join('')+'</div>'
}
function editor(cat,id){
  const site=cat==='sites',history=cat==='cases'
  const item=clone(data()[cat].find(s=>s.id===id)|| (history?{id:'h'+Date.now(),grade:1,weather:0,topics:[0],order:[],title:'',note:''}:{id:'i'+Date.now(),topic:0,title:'',source:'',method:'',materials:''}))
  const text=(key,label,long=false)=>field(label,long?'<textarea required name="'+key+'" maxlength="360" rows="3">'+esc(item[key])+'</textarea>':'<input type="text" required name="'+key+'" maxlength="60" value="'+esc(item[key])+'">')
  const pick=(key,label,options)=>field(label,select(key,opts(options,item[key]),label))
  const number=(key,label)=>field(label,input(key,item[key]))
  const time=(key,label)=>field(label,input(key,item[key],'','time'))
  const check=(k,label)=>'<label><input name="'+k+'" type="checkbox" '+(item[k]?'checked':'')+'>'+label+'</label>'
  const topics='<fieldset><legend>适用主题</legend><div class="checks">'+themes.map((t,i)=>'<label><input name="topics" type="checkbox" value="'+i+'" '+(item.topics?.includes(i)?'checked':'')+'>'+t+'</label>').join('')+'</div></fieldset>'
  let body
  if(site) {
    body='<div class="checks">'+check('enabled','启用场地')+check('rain','具备雨天条件')+'</div>'+text('room','教学设施')+
      '<div class="pair">'+time('open','开放时间')+time('close','关闭时间')+number('capacity','单轮容量（人）')+number('cost','费用（元/人）')+number('duration','基础课时（分钟）')+pick('minGrade','最低学段',grades)+'</div>'+
      topics+text('title','课程名')+text('task','活动说明及雨天调整',true)+text('materials','准备材料')+text('check','评价与提醒',true)
  } else if(history) {
    body=text('title','案例名称')+'<div class="pair">'+pick('grade','学段',grades)+pick('weather','天气',weathers)+'</div>'+topics+
      '<fieldset><legend>按原路线依次点击站点，再次点击可移除</legend><div id="case-order"></div></fieldset>'+text('note','案例复盘与教学建议',true)
  } else body=text('title','创意名称')+text('source','灵感来源')+pick('topic','适用主题',themes)+text('method','学生任务',true)+text('materials','所需材料')
  modal(site?item.name:(id?'编辑':'新增')+cats[cat],'<form id="resource-form" novalidate><span class="minor">合成数据 · 参数与内容须现场核验</span>'+body+'</form>',
    '<span class="form-error" role="alert"></span>'+btn('close','取消')+'<button form="resource-form" class="btn primary">保存并重排</button>')
  if(history){
    const draw=()=>$('#case-order').innerHTML=data().sites.map(s=>{
      const idx=item.order.indexOf(s.id)
      return '<button type="button" data-order="'+s.id+'" class="btn small '+(idx>=0?'chosen':'')+'">'+(idx>=0?(idx+1)+' · ':'')+esc(s.name)+'</button>'
    }).join('')
    draw()
    $('#case-order').onclick=e=>{
      const key=e.target.closest('button')?.dataset.order
      if(key){item.order=item.order.includes(key)?item.order.filter(k=>k!==key):[...item.order,key];draw()}
    }
  }
  $('#resource-form').onsubmit=e=>{
    e.preventDefault()
    const form=e.currentTarget,fd=new FormData(form)
    const problem=$('.form-error')
    if(!form.reportValidity()) {problem.textContent='请补全必填内容';return}
    for(const key in item){
      if(!form.elements.namedItem(key))continue
      if(key==='topics') item[key]=fd.getAll(key).map(Number)
      else if(typeof item[key]==='boolean') item[key]=fd.has(key)
      else if(typeof item[key]==='number') item[key]=Number(fd.get(key))
      else item[key]=fd.get(key).trim()
    }
    const trial=clone(data())
    if(id)trial[cat][trial[cat].findIndex(x=>x.id===id)]=item
    else trial[cat].push(item)
    const errors=validate({...trial,input:examples().input})
    if(errors.length){problem.textContent=errors[0];return}
    state.data=trial
    dialog.close();generate()
    if(!$('#library').hidden) library()
    toast(result.ok?'资源已保存，已按新参数重排':'资源已保存，当前需求存在冲突')
  }
}
function lockAt(i){
  const id=result.order[i]
  if(data().locks[i]){unlock(i);return}
  data().locks[i]=id
  // Keep the displayed order when a pin is added to an alternate plan.
  result=plan(data(),state.avoid)
  state.confirmed=false
  show();persist()
  toast('已锁定 A 组第 '+(i+1)+' 轮 · '+find(id).name)
}
function unlock(i){
  if(i==='all')data().locks={}
  else delete data().locks[i]
  generate('','已解除锁定并重排')
}
const actions={
  close:()=>dialog.close(),rules,rain,preview,expand,
  reset:()=>ask('重置示例','恢复合成场地、案例、素材和默认需求，清除当前草案与锁定。已保存方案会保留。','重置示例',()=>{
    state={...fresh(),saved:state.saved};group=0;view='map';restore();persist();go('planner');toast('已恢复默认示例')
  }),
  shuffle:()=>{const old=result.order.join(',');generate(old,'已换用其他可行路线')},
  cases:()=>{category='cases';go('library')},
  planner:()=>go('planner'),
  unlock:()=>unlock('all'),add:()=>editor(category)
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button,[data-site]')
  if(!b||b.disabled)return
  const d=b.dataset
  if(d.site) {if(expanded)expand();editor('sites',d.site);return}
  if(d.page)go(d.page)
  if(d.cat){category=d.cat;library()}
  if(d.view){view=d.view;views()}
  if(d.group!==undefined)setGroup(+d.group)
  if(d.detail!==undefined){
    const body=$('#task-'+d.detail)
    body.hidden=!body.hidden
    b.setAttribute('aria-expanded',String(!body.hidden))
  }
  if(d.lock!==undefined)lockAt(+d.lock)
  if(d.unlock!==undefined)unlock(d.unlock)
  const act=d.act
  if(!act)return
  if(actions[act]){actions[act]();return}
  const [op,id]=act.split('-')
  if(op==='capacity'){
    const s=data().sites.find(x=>x.id===id)
    if(s)window.ylOpenTrial({
      people:data().input.count,cap:s.capacity,duration:s.duration,
      staff:2,ratio:12,kits:30,gap:5,limit:85
    },s.name+' · 仅带入策划人数、场地容量和每轮时长。其余为示例，请核定。')
    return
  }
  if(op==='edit')editor(category,id)
  if(op==='site')editor('sites',id)
  if(op==='use'){
    data().input[category==='cases'?'history':'inspiration']=id
    generate('','已应用到当前策划');go('planner')
  }
  if(op==='delete')ask('删除已存方案','仅删除这份本地快照，当前草案不受影响。','确认删除',()=>{
    state.saved=state.saved.filter(s=>s.id!==+id);persist();saved()
  })
  if(op==='load')ask('载入已存方案','将用保存时的需求和资源库覆盖当前草案及未归档的资源修改。','确认载入',()=>{
    const snapshot=state.saved.find(s=>s.id===+id)
    state={...fresh(),saved:state.saved,data:clone(snapshot.data),avoid:snapshot.avoid,confirmed:true}
    view='map';group=0;restore();persist();go('planner')
  })
})
$('#inputs').oninput=()=>{
  data().input=currentForm();state.pending=true;state.confirmed=false;persist();status()
}
$('#inputs').onsubmit=e=>{
  e.preventDefault();data().input=currentForm();group=0;generate('','已按当前需求生成线路')
  if(matchMedia('(max-width: 800px)').matches)$('#output').scrollIntoView({block:'start'})
}
$('#references').onchange=e=>{
  data().input[e.target.name]=e.target.value
  generate('','已更新编排依据与任务卡')
}
$('#map-group').onchange=e=>setGroup(+e.target.value)
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&expanded&&!dialog.open)expand()
  if((e.key==='Enter'||e.key===' ')&&e.target.dataset.site){e.preventDefault();if(expanded)expand();editor('sites',e.target.dataset.site)}
})
restore()

  window.ylHandoff("15 · 研学线路策划", (add) => {
    if (state.pending||!result?.ok) {
      add('第28行 · 暂缓交付','行程尚未确定',state.pending?'条件已变，原方案不能直接交接。':result?.errors?.join('，')||'缺少可行方案','修订约束后重新生成线路。',1)
      return
    }
    const d=state.data
    const rain=rainPlan(d)
    const sites=ids=>ids.map(id=>d.sites.find(x=>x.id===id))
    const alternate=rain.result.ok?rain.result.order:[]
    for(const site of sites(result.order)) {
      const visits=result.groups.flatMap(g=>g.visits.map((v,k)=>v.id===site.id?{g,k}:null).filter(Boolean))
      const peak=Math.max(...visits.map(v=>visits.filter(y=>v.k===y.k).reduce((sum,y)=>sum+y.g.size,0)))
      add('第28行 · 场地',site.name,`单轮峰值 ${peak}/${site.capacity} 人，余 ${site.capacity-peak} 人 · ${visits.map(x=>x.g.name+'组第'+(x.k+1)+'轮').join('、')}`,
        `备料 ${site.materials}。`+(rain.result.ok&&!alternate.includes(site.id)?'雨案取消本站。':'请与现场负责人核实。'),peak>=site.capacity?1:2)
    }
    add('第28行 · 雨案',rain.result.ok?'雨天切换':'暂无可行雨案',rain.result.ok?
      `费用变化 ${(rain.result.fee-result.fee)*d.input.count} 元，新增站点 ${sites(alternate.filter(x=>!result.order.includes(x))).map(x=>x.name).join('、')||'无'}`:rain.result.errors.join('，'),
      !rain.result.ok?'调整人数、预算或时长后重排。':rain.released?'需要解除部分锁定，请在雨天备选中逐项复核。':'核实课程材料和转场条件后再采用。',!rain.result.ok||rain.released?1:2)
  })
})()
