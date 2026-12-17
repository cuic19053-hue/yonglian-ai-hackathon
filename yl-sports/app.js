(() => {
'use strict'
const S = window.Sports
const $ = (q,root=document)=>root.querySelector(q)
const main = $('#main')
const modal = $('#modal')
const paths={
  review:'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3 M9 3h6v4H9z m-1 11 3 3 5-6',
  trend:'M3 3v17h18 M6 15l5-5 3 3 7-8m-6 0h6v6',
  log:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v6l4 2',
  reset:'M3 5v6h6 M3 11a9 9 0 1 1 2 7',
  cloud:'M12 2c2 2 5 3 8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6c3-1 6-2 8-4z M8.5 12l2.5 2.5 5-5',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  plus:'M12 4v16M4 12h16',
  flask:'M9 3h6M10 3v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10',
  search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z M16 16l5 5',
  filter:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',down:'M12 4v16m-6-6 6 6 6-6',up:'M12 20V4m-6 6 6-6 6 6',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM7 3v4m10-4v4M3 10h18M7 14h2m4 0h3m-9 3h2',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0zM12 11v5m0-9v.6',
  time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0zM12 7v6l4 2',
  watch:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0zM12 2v4M9 2h6m4 6 2-2m-9 8 3-4',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  bib:'M7 6H4a2 2 0 0 0-2 2v10q0 2 2 2h16q2 0 2-2V8q0-2-2-2h-3M7 4v4m10-4v4M7 6h10m-10 6h10m-10 4h5',
  pen:'m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1 1-6zM14 5l5 5m-5 11h7',
  check:'m5 12 4 4 10-10',ok:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM7.5 12l3 3 6-6',
  close:'M6 6l12 12M6 18 18 6',no:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0zM6 6l12 12',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM3 17l5-4 4 3 4-5 5 6M10 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0z',
  text:'M4 5h16M4 10h16M4 15h16M4 20h10',
  file:'M5 3h10l5 5v13H5zM14 3v6h6M9 13h7m-7 4h7',
  upload:'M12 16V3M6 9l6-6 6 6M4 15v5h16v-5',
  alert:'M12 3 2 20h20L12 3zm0 6v5m0 3v.2',
  empty:'M3 13l4-9h10l4 9v7H3zM3 13h6l1 3h4l1-3h6',
  list:'M4 5h16v14H4zM4 10h16M10 10v9'
}
const icon=(k,n=18)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const button=(action,label,cl='',key='',extra='')=>`<button type="button" class="${cl}" data-do="${action}" ${extra}>${key?icon(key):''}${label}</button>`
const options=(items,active)=>items.map(v=>{
  const [id,label]=Array.isArray(v)?v:[v,v]
  return `<option value="${esc(id)}" ${String(id)===String(active)?'selected':''}>${esc(label)}</option>`
}).join('')
const empty=message=>`<div class="empty">${icon('empty',34)}<p>${message}</p></div>`
const badge=k=>`<span class="badge ${k}">${S.STATES[k]}</span>`
const score=r=>`<b class="score">${r.score.toFixed(2)}</b> <small>秒</small>`
const dateShort=r=>r.date.slice(5).replace('-','/')
const zone=x=>'田径场 '+x+' 区'
const len=x=>x+' 米'
const tabs=[['review','关联复核'],['trend','训练趋势'],['log','操作日志']]
const origins=['截图识别','文本提取','CSV 导入','手工录入','截图补录']
const dialogs=['粘贴文本','截图识别','CSV 文件','手工录入']
const pageSize=7
let state, saved, rawStored, screen='review', selected, tab='all', query='', filters={}, page=1, reverse=false
let trendId=S.PEOPLE[0].id, distance='50', logQuery='', logPage=1, focusCandidate='', dialogKind='', noticeTimer
let importType=0, draft='', preview=[], screenshot='', imageChanged=false, exampleInput=false, scanId=0
function load() {
  try {
    rawStored=localStorage.getItem(S.STORE_KEY)
    state=rawStored?JSON.parse(rawStored):S.demo()
    if (!state?.records?.length || !Array.isArray(state.log)) throw Error()
    saved=true
  } catch {
    state=S.demo()
    saved=false
  }
  selected=S.ordered(state.records)[0].id
}
function save(next) {
  if (saved) {
    try {
      if (localStorage.getItem(S.STORE_KEY)!==rawStored) throw new Error('changed')
      const json=JSON.stringify(next)
      localStorage.setItem(S.STORE_KEY,json)
      rawStored=json
    } catch(e) {
      if(e.message==='changed') throw new Error('其他页面已更改本机数据，请刷新后重试')
      throw new Error('浏览器无法写入，请导出备份并检查本地存储空间')
    }
  }
  state=next
}
const record=()=>state.records.find(r=>r.id===selected)
function notify(msg) {
  const t=$('#toast')
  t.textContent=msg
  t.classList.add('show')
  clearTimeout(noticeTimer)
  noticeTimer=setTimeout(()=>t.classList.remove('show'),3300)
}
function fail(message) {
  if (!modal.open) return notify(message)
  const box=$('#error',modal)
  box.textContent=message
  box.scrollIntoView({block:'nearest'})
}
function updateBar(){
  $('nav').innerHTML=tabs.map(([id,title])=>button('nav',title,screen===id?'active':'',id,`data-id="${id}" ${screen===id?'aria-current="page"':''}`)).join('')
  $('#persistence').innerHTML=icon(saved?'cloud':'alert',17)+(saved?'本机保存':'仅本次有效')
  $('[data-do=reset]').innerHTML=icon('reset',16)+'重置示例'
}
function render(){
  updateBar()
  const title=screen==='review'?'训练记录关联与复核':screen==='trend'?'训练趋势':'操作日志'
  main.innerHTML=`<div class="title"><h1>${title}<span class="demo">${icon('flask',15)}${state.records.every(r=>r.synthetic)?'合成数据':'合成学员'}</span></h1>
    <div class="actions">${button('export','导出 CSV','btn','export')}${screen==='review'?button('import','导入成绩','btn solid','plus'):button('nav','返回复核','btn solid','review','data-id="review"')}</div></div>
    ${saved?'':'<p class="warning">浏览器未提供可用的本地存储，刷新会丢失本次操作。请及时导出。</p>'}
    ${screen==='review'?`<div class="desk"><section class="panel queue">
      <div class="queue-head"><h2>训练记录</h2><div class="tools">
        <label class="search">${icon('search',17)}<input type="search" id="query" aria-label="搜索编号或学员" placeholder="搜索编号或学员" value="${esc(query)}"></label>
        ${button('filter','筛选','btn mini'+(filtered()?' on':''),'filter')}</div></div>
      <div id="queue-body"></div>
    </section><section id="detail" class="panel detail"></section></div>`:screen==='trend'?trendPage():logShell()}
    <footer>${icon('cloud',15)}离线工作台<span>·</span>仅使用已获授权的成绩<span>·</span>不接入摄像头，不识别人脸</footer>`
  if (screen==='review') { renderList(); renderDetail() }
  if (screen==='log') renderLog()
}
const filtered=()=>Object.values(filters).some(Boolean)
function results(){
  const needle=query.trim().toLowerCase()
  const base=S.ordered(state.records).filter(r=>{
    if (Object.keys(filters).some(k=>filters[k]&&r[k]!==filters[k])) return false
    const people=r.student?[S.person(r.student)]:r.state==='pending'?S.match(r).exact.map(c=>c.student):[]
    return [r.bib,r.id,...people.map(p=>p.name+' '+p.id)].join(' ').toLowerCase().includes(needle)
  })
  if (reverse) base.reverse()
  const counts={all:base.length,pending:0,linked:0,rejected:0}
  base.forEach(r=>counts[r.state]++)
  return {counts,rows:base.filter(r=>tab==='all'||r.state===tab)}
}
function pager(count,p,limit) {
  const pages=Math.max(1,Math.ceil(count/limit))
  return `<div class="pager"><span>共 ${count} 条记录</span><div>
    ${button('prev','','square','left','aria-label="上一页" '+(p<=1?'disabled':''))}
    <span><b>${p}</b> / ${pages}</span>
    ${button('next','','square','right','aria-label="下一页" '+(p>=pages?'disabled':''))}</div></div>`
}
function renderList(){
  const {counts,rows}=results()
  page=Math.min(page,Math.max(1,Math.ceil(rows.length/pageSize)))
  const visible=rows.slice((page-1)*pageSize,page*pageSize)
  if (!visible.some(r=>r.id===selected)) { selected=visible[0]?.id; focusCandidate='' }
  const labels={all:'全部',pending:'待复核',linked:'已关联',rejected:'已拒配'}
  $('#queue-body').innerHTML=`<div class="tabs">${Object.keys(labels).map(k=>button('tab',labels[k]+'<span>'+counts[k]+'</span>',tab===k?'active':'','',`data-id="${k}" aria-pressed="${tab===k}"`)).join('')}</div>
    <div class="grid col-head">${button('sort','训练时间'+icon(reverse?'up':'down',14))}<span>训练编号</span><span>场地</span><span>项目</span><span>成绩</span><span>关联状态</span><span></span></div>
    ${visible.map(r=>`<button type="button" data-do="select" data-id="${r.id}" aria-pressed="${r.id===selected}" class="grid data-row ${r.id===selected?'selected':''}">
      <span class="training-time"><span>${dateShort(r)}</span> ${r.time}</span><strong>${r.bib}</strong><span>${r.venue} 区</span><span>${len(r.event)}</span><span>${score(r)}</span>
      ${badge(S.status(r))}${icon('right',16)}</button>`).join('')||empty('没有符合条件的记录'+button('clear','显示全部','link'))}
    ${pager(rows.length,page,pageSize)}`
}
function avatar(student) {
  return `<span class="avatar a${S.PEOPLE.indexOf(student)%4}">${student.name.slice(0,1)}</span>`
}
function identity(c,radio=false) {
  const {student:p,group}=c
  return `<div class="candidate">
    ${radio?`<input type="radio" name="candidate" aria-label="选择${p.name}" value="${p.id}" ${focusCandidate===p.id?'checked':''}>`:''}
    ${avatar(p)}<div class="person"><div><b>${p.name}</b><span>${p.id}</span></div><p>${group.title}${radio?' / '+group.start+'–'+group.end:''}</p></div>
    ${!radio?button('trend','训练趋势','link','trend',`data-id="${p.id}"`):''}
  </div>`
}
function evidence(c,r) {
  const {group,student,checks}=c
  const data=[['time','课程时间',group.start+' – '+group.end],['pin','上课场地',zone(group.venue)],['bib','训练编号',student.bib]]
  return `<div class="evidence">${data.map(([ic,k,v],i)=>`<div class="proof">
    <span>${icon(ic,16)}${k}</span><b>${v}</b>
    <span class="${checks[i]?'yes':'bad'}">${icon(checks[i]?'ok':'no',16)}${checks[i]?'吻合':(!i&&!S.DATES.includes(r.date)?'未排课':'不符')}</span></div>`).join('')}</div>`
}
function renderDetail(){
  const r=record(), el=$('#detail')
  el.innerHTML=`<div class="detail-head"><h2>关联复核</h2><div class="tools">${button('schedule','模拟课表','link','calendar')}${button('rules','匹配规则','link','info')}</div></div>`
  if(!r) {el.innerHTML+=empty('请先从列表中选择训练记录');return}
  const {kind,exact,reason,closest}=S.match(r)
  const linked=r.state==='linked',rejected=r.state==='rejected', pending=r.state==='pending'
  const c=linked?exact.find(t=>t.student.id===r.student):exact[0]||closest
  const title=linked?'已关联学员':rejected?'已拒绝匹配':kind==='conflict'?'选择学员':kind==='missing'?'未找到匹配学员':'推荐学员'
  el.innerHTML+=`<div class="ticket${r.score>=100?' long-time':''}">
    <div>${icon('watch',19)}${len(r.event)}短跑</div><p><b>${r.score.toFixed(2)}</b> 秒</p>
  </div>
  <div class="meta"><span>${icon('time',17)}${S.stamp(r)}</span><span>${icon('pin',17)}${zone(r.venue)}</span><span>${icon('bib',17)}${r.bib}</span></div>
  <div class="origin"><span>${icon(['截图识别','截图补录'].includes(r.source)?'image':'file',16)}${r.synthetic?'合成示例':'本机导入'} · ${r.source}</span>${button('edit','更正记录','link','pen')}</div>
  <div class="matched"><div class="match-title"><h3>${title}</h3>
    ${(kind==='ready'||linked)&&!rejected?`<span class="yes">${icon('ok',17)} 3 项全部吻合</span>`:badge(S.status(r))}</div>
    ${!pending&&r.note?`<p class="note">${linked?'关联依据':'拒配原因'} · ${esc(r.note)}</p>`:''}
    ${rejected?`<p class="sub">${reason}。此记录不计入学员成绩，可撤回后重新复核。</p>`:
      !linked&&kind==='conflict'?`<p class="warning">${icon('alert',17)}${reason}，请核实点名表后选择。</p>`+
      exact.map(t=>`<label class="choice">${identity(t,true)}</label>`).join(''):
      (kind==='missing'?`<p class="warning">${icon('alert',17)}${reason}，请更正或拒配。</p>${c?'<p class="sub">相同编号的课表信息，仅供核对</p>':''}`:'')+
      (c?identity(c)+evidence(c,r):empty('可在模拟课表中查询可用编号'))}
  </div>
  <div class="decision">${pending?
    button('reject','拒绝匹配','btn','no')+(kind==='missing'?button('edit','更正后再匹配','btn solid','pen'):button('link','确认关联','btn solid','check',kind==='conflict'&&!focusCandidate?'disabled':'')):
    button('reopen','撤回复核','btn','reset')+(linked?button('trend','查看训练趋势','btn solid','trend',`data-id="${r.student}"`):button('edit','更正记录','btn solid','pen'))}</div>`
}
function showRecord(id,scroll=true) {
  screen='review';query='';filters={};reverse=false;tab='all';selected=id;focusCandidate=''
  page=Math.floor(results().rows.findIndex(r=>r.id===id)/pageSize)+1
  render()
  if(scroll) scrollDetail()
}
function scrollDetail() {
  if (matchMedia('(max-width: 1000px)').matches) $('#detail').scrollIntoView({block:'start'})
}
function changeList(){
  focusCandidate=''
  selected=null
  renderList()
  renderDetail()
}
const narrowChart=matchMedia('(max-width: 680px)')
narrowChart.addEventListener('change',()=>{ if(screen==='trend') render() })
function chart(rows) {
  if(!rows.length) return empty('暂无已关联的成绩，完成复核后可在这里查看。')
  const list=rows.slice(-10), n=list.length
  const scores=list.map(r=>r.score)
  const low=Math.min(...scores),high=Math.max(...scores),spread=Math.max(.2,high-low)
  const bottom=low-spread*.15,top=high+spread*.15
  const compact=narrowChart.matches, w=compact?402:822
  const x=i=>n===1?w/2:compact?48+324*i/(n-1):72+696*i/(n-1)
  const sparse=compact&&n>7
  const labelVisible=i=>!sparse || i===0 || (n-1-i)%2===0
  const y=s=>top===bottom?116:25+189*(top-s)/(top-bottom)
  const path=list.map((r,i)=>(i?'L':'M')+x(i)+' '+y(r.score)).join(' ')
  return `<div class="chart"><svg viewBox="0 0 ${w} 264" role="img" aria-label="按时间排列的最近十次已关联成绩折线图">
    <defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#ff693d" stop-opacity=".2"/><stop offset="1" stop-color="#ff693d" stop-opacity="0"/></linearGradient></defs>
    ${[0,.25,.5,.75,1].map(u=>`<path d="M40 ${25+u*189}H${w-16}" stroke="#dce1e7" stroke-dasharray="5 5"/><text x="18" y="${30+u*189}" fill="#78818d">${(top-u*(top-bottom)).toFixed(2)}</text>`).join('')}
    <path d="${path}L${x(n-1)} 218H${x(0)}Z" fill="url(#fade)"/><path d="${path}" fill="none" stroke="#f65a2b" stroke-width="3"/>
    ${list.map((r,i)=>`<g><title>${S.stamp(r)} · ${r.score.toFixed(2)} 秒</title>
    <circle cx="${x(i)}" cy="${y(r.score)}" r="5" fill="white" stroke="#f65a2b" stroke-width="3"/>
    ${labelVisible(i)?`<text x="${x(i)}" y="${y(r.score)-14}" fill="#172230" font-weight="bold">${r.score.toFixed(2)}</text>
    <text x="${x(i)}" y="244" fill="#677181">${dateShort(r)}</text>`:''}</g>`).join('')}</svg></div>`
}
const events=S.EVENTS.map(v=>[v,len(v)+'短跑'])
const venues=S.VENUES.map(v=>[v,zone(v)])
function trendPage(){
  const p=S.person(trendId)
  const {rows,best,avg,delta}=S.trend(state.records,trendId,distance)
  const metrics=[['最近成绩',rows.at(-1)?.score],['最佳成绩',best],['平均成绩',avg],['较上一次',delta]]
  return `<section class="panel sheet">
    <div class="trend-choose">${avatar(p)}<select id="trainee" aria-label="学员">${options(S.PEOPLE.map(a=>[a.id,a.name+'  '+a.id]),trendId)}</select>
      <select id="distance" aria-label="训练项目">${options(events,distance)}</select>
      <span class="sub">仅统计已关联记录，共 ${rows.length} 次</span></div>
    <div class="metrics">${metrics.map(([k,v],i)=>`<div><span>${k}</span><p>${v==null?'—':`<b>${i===3&&v!==0?(v<0?'快 ':'慢 '):''}${Math.abs(v).toFixed(2)}</b> 秒`}</p></div>`).join('')}</div>
    <div class="trend-columns"><div><h2>用时变化</h2><p class="sub">最近 10 次 · 单位为秒，用时越短越好</p>${chart(rows)}</div>
    <div><h2>已关联训练</h2><div class="history">${[...rows].reverse().map(r=>button('jump',`<span>${S.stamp(r)} · ${r.venue} 区</span><span>${score(r)}${icon('right',16)}</span>`,'history-row','',`data-id="${r.id}"`)).join('')||empty('尚无记录')}</div></div></div>
    </section>`
}
const localTime=iso=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(iso))
const snapshot=r=>r?[S.stamp(r),r.venue+' 区',r.bib,len(r.event),r.score.toFixed(2)+' 秒',S.STATES[S.status(r)],S.person(r.student)?.name].filter(Boolean).join(' / '):'—'
function logShell(){
  return `<section class="panel sheet log-panel"><div class="queue-head"><h2>复核与更正留痕</h2><label class="search">${icon('search',17)}<input id="log-query" type="search" aria-label="搜索操作日志" value="${esc(logQuery)}" placeholder="编号、学员或操作"></label></div><div id="logs"></div></section>`
}
function logs(){
  return state.log.filter(l=>[l.action,l.after.id,snapshot(l.before),snapshot(l.after),l.reason].join(' ').toLowerCase().includes(logQuery.trim().toLowerCase()))
}
function renderLog(){
  const all=logs()
  $('#logs').innerHTML=all.slice((logPage-1)*8,logPage*8).map(l=>`<div class="log-entry">
    <div><b>${l.action}</b><span>${localTime(l.when)} · ${l.actor}</span>${button('jump',l.after.id+' '+icon('right',14),'link','','data-id="'+l.after.id+'"')}</div>
    ${l.before?'<p class="sub">变更前　'+snapshot(l.before)+'</p>':''}
    <p>${l.before?'变更后':'新记录'}　${snapshot(l.after)}</p><p class="sub">说明　　 ${esc(l.reason)}</p></div>`).join('')||empty('没有符合条件的操作')
  $('#logs').innerHTML+=pager(all.length,logPage,8)
}
function openDialog(kind,title,body,submit='',extra='',wide=false) {
  dialogKind=kind
  modal.className=wide?'wide':''
  modal.innerHTML=`<form id="modal-form"><div class="modal-head"><h2 id="modal-title">${title}</h2>${button('close','','square','close','aria-label="关闭"')}</div>
    <div class="modal-content">${body}<p id="error" role="alert"></p></div>
    <div class="modal-actions">${extra}${button('close',submit?'取消':'知道了','btn')}${submit?'<button class="btn solid" type="submit">'+submit+'</button>':''}</div></form>`
  if (!modal.open) modal.showModal()
  $('.modal-content',modal).scrollTop=0
}
function fields(r) {
  return `<div class="form-grid">
  <label>训练日期<input required type="date" name="date" value="${esc(r.date)}"></label>
  <label>训练时间<input required type="time" name="time" value="${esc(r.time)}"></label>
  <label>训练场地<select required name="venue">${options([['','选择场地'],...venues],r.venue)}</select></label>
  <label>训练编号<input required name="bib" placeholder="例如 T-017" maxlength="8" value="${esc(r.bib)}"></label>
  <label>训练项目<select required name="event">${options([['','选择项目'],...events],r.event)}</select></label>
  <label>用时（秒）<input required type="text" inputmode="decimal" name="score" placeholder="例如 7.86" maxlength="8" value="${esc(r.score)}"></label></div>`
}
function decisionDialog(kind) {
  const r=record()
  const action=({edit:'更正记录',reject:'拒绝匹配',link:'确认关联',reopen:'撤回复核'})[kind]
  const p=S.person(focusCandidate)
  const summary=`<div class="summary">${S.stamp(r)}　${r.venue} 区　${r.bib}　${len(r.event)}　${score(r)}</div>`
  const message={link:'已选 '+(p?.name||'')+'，请填写区分同号学员的依据。',reopen:'撤回后需重新复核，此记录将不计入训练趋势。',reject:'拒配后保留原记录和拒配原因，不计入训练趋势。',edit:'保存后重新匹配，已有的关联或拒配结果将撤回。'}
  openDialog(kind,action,(kind==='edit'?fields(r):summary)+
    `<p class="sub">${message[kind]}</p><label>${kind==='link'?'复核依据':'操作原因'}<textarea name="reason" maxlength="120" required placeholder="${kind==='link'?'例如，点名表确认来自进阶二班':'请填写原因，最多 120 字'}"></textarea></label>`,
    kind==='edit'?'保存并重新匹配':action)
}
function finishDecision(kind,data) {
  const next=structuredClone(state)
  const action=({edit:'更正',reject:'拒配',link:'关联',reopen:'撤回'})[kind]
  const target=record()
  const candidate=S.match(target).exact
  const student=candidate.length===1?candidate[0].student.id:focusCandidate
  const r=S.decide(next,target.id,action,{student,fields:data,reason:data.reason})
  save(next)
  modal.close()
  if (r.student) {trendId=r.student;distance=r.event}
  focusCandidate=''
  if (!results().rows.some(t=>t.id===selected)) showRecord(selected,false)
  else render()
  notify(({edit:'更正已留痕，请重新复核',reject:'已拒配，原因已记入日志',link:'已关联至 '+S.person(r.student)?.name+'，训练趋势已更新',reopen:'已撤回，记录重新进入待复核'})[kind])
}
function schedule() {
  openDialog('schedule','模拟课表',`<p class="sub">以下 7 个训练日使用同一份合成排课。每堂课含开始时间，不含结束时间。</p>
    <div class="dates">${S.DATES.map(v=>`<span>${v}</span>`).join('')}</div>
    ${S.SESSIONS.map(g=>`<div class="class-block"><b>${g.title}</b>　${g.start} – ${g.end}　${zone(g.venue)}
      <div>${g.members.map(p=>`<span>${p.name}　${p.bib}</span>`).join('')}</div></div>`).join('')}
    <p class="warning">A 区 16:30 至 17:00 的两班均有 T-023，须依据点名表人工区分。</p>`,'','',true)
}
function rules(){
  openDialog('rules','匹配规则',`<div class="rules">
    <h3>三项都吻合才可关联</h3><p>训练日期须有排课，时间在课时内（含开始、不含结束）。场地和训练编号均须与同一学员的课表一致。</p>
    <h3>每条记录由教练确认</h3><p>唯一候选进入待确认。多名候选全部吻合时，须选择学员并填写依据。没有完全吻合的学员时，只能更正或拒配。</p>
    <h3>去重与更正</h3><p>同一分钟、同场地、同编号、同项目只保留一条记录。更正或撤回后需要重新复核，旧结果留在操作日志。</p>
    <h3>本机处理</h3><p>使用合成课表和确定性规则。截图仅作本机识别与核对，关闭后不保留。没有摄像头接口，也不采集人脸。</p></div>`)
}
function download(name,content,type='text/csv;charset=utf-8') {
  const a=document.createElement('a')
  const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type}))
  a.href=url;a.download='yl-sports-'+name
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}
function exportDialog(){
  const views=screen==='trend'?S.trend(state.records,trendId,distance).rows:screen==='log'?logs():results().rows
  const linked=state.records.filter(r=>r.state==='linked')
  const list=[['view',`当前${screen==='trend'?'学员及项目':screen==='log'?'日志':'列表（含全部页）'} · ${views.length} 条`],['linked','全部已关联 · '+linked.length+' 条'],['all','全部训练记录 · '+state.records.length+' 条'],['logs','完整操作日志 · '+state.log.length+' 条']]
  openDialog('export','导出 CSV',`<label>导出范围<select name="scope">${options(list,'view')}</select></label>
    <p class="sub">UTF-8 表格，包含合成学员信息。日志保留变更前后的快照与操作原因，截图不会导出。</p>`,'下载 CSV')
}
function exportCSV(scope) {
  const isLog=scope==='logs'||scope==='view'&&screen==='log'
  let csv
  if (isLog) {
    const data=scope==='logs'?state.log:logs()
    if (!data.length) throw new Error('当前没有可导出的日志')
    csv=S.toCSV([['北京时间','操作人','操作','记录号','数据类型','更改前','更改后','原因'],...data.map(l=>[localTime(l.when),l.actor,l.action,l.after.id,l.after.synthetic?'合成示例':'本机导入',snapshot(l.before),snapshot(l.after),l.reason])])
  } else {
    const data=scope==='view'?(screen==='trend'?S.trend(state.records,trendId,distance).rows:results().rows):S.ordered(state.records).filter(r=>scope==='all'||r.state==='linked')
    if(!data.length) throw new Error('当前没有可导出的记录')
    csv=S.exportRecords(data)
  }
  download((isLog?'操作日志':'训练记录')+'.csv',csv)
  modal.close()
}
function importDialog(type=0) {
  draft='';preview=[];screenshot='';imageChanged=false;exampleInput=false;scanId++
  importType=type
  const sample=button('sample',type===1?'试用示例截图':'填入示例','link')
  const sourceTabs=`<div class="source-tabs">${dialogs.map((s,i)=>button('source',s,i===type?'active':'',['text','image','file','pen'][i],`data-id="${i}" aria-pressed="${i===type}"`)).join('')}</div>`
  let body=''
  if(type===0 || type===2) {
    if(type===2) body=`<div class="upload-line"><label class="btn mini">${icon('upload',17)}选择 CSV<input class="visually-hidden" id="csv-file" type="file" accept=".csv,text/csv"></label>
      <span id="filename">UTF-8 · 200 KB 以内</span>${button('template','下载模板','link','export')}</div>`
    body+=`<div class="input-head"><b>${type===2?'CSV 内容':'成绩单文本'}</b>${sample}</div>
      <textarea id="batch" aria-label="成绩内容" maxlength="200000" placeholder="${type===2?'日期,时间,场地,训练编号,项目,成绩&#10;2026-12-15,16:58,A,T-031,50,7.92':'2026-12-15 16:58 田径场A区 T-031 50米 7.92秒'}">${esc(draft)}</textarea>
      <p class="hint">每行一条，依次填写日期、时间、场地、训练编号、项目（米）、成绩（秒）。最多 200 条。</p>`
  } else if(type===1) {
    body=`<div class="upload-line"><label class="btn mini">${icon('upload',16)}选择图片<input class="visually-hidden" type="file" id="image-file" accept="image/png,image/jpeg,image/webp"></label>
      ${sample}${button('sample-png','下载样图','link','export')}</div>
      <div id="scan" tabindex="0">${icon('image',28)}<span>拖放或粘贴已授权的单行成绩截图</span><small>PNG、JPEG、WebP，最大 6 MB</small></div>
      <p class="hint" id="scan-status">本机识别高对比度的单行英文和数字。建议裁到成绩行，复杂版式请对照图片补录。</p>
      <label>核对识别结果<textarea rows="2" id="batch" placeholder="2026-12-15 16:58 A T-031 50m 7.92s">${esc(draft)}</textarea></label>
      <p class="hint">请逐项核实日期、时间、场地、编号、项目和成绩。图片只用于本次核对。</p>`
  } else {
    body=fields({date:S.DATES.at(-1),time:'16:50',venue:'A',event:'50'})+
      `<p class="sub">无可用截图时，可按现场秒表和点名表手工录入。当前模拟课表含 2026-12-15 的 A 区 T-017，课时 16:00 至 17:00。</p>`
  }
  openDialog('import','导入成绩',sourceTabs+body+
    `<div id="preview"></div><p class="privacy">${icon('cloud',16)}仅导入已获授权的成绩，全部在本机处理。</p>`,
    type===3?'录入并匹配':'预览匹配',button('schedule-help','模拟课表','link','calendar'),true)
}
function invalidate() {
  preview=[]
  $('#preview').innerHTML=''
  $('#error').textContent=''
  $('[type=submit]',modal).textContent='预览匹配'
}
async function handleFile(file,example=false) {
  exampleInput=example
  if (!file) return
  const seq=++scanId
  invalidate()
  const isCSV=importType===2
  $('#batch').value=''
  draft=''
  if(!isCSV){screenshot='';$('#scan').classList.remove('zoom');$('#scan').textContent='正在读取图片…';$('#scan-status').textContent=''}
  try {
    if(isCSV) {
      if (file.size>200000) throw new Error('文件超过 200 KB，请拆分成小批次')
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      if (seq!==scanId) return
      $('#filename').textContent=file.name
      $('#batch').value=draft=text
      showPreview()
      return
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>6*1024*1024) throw new Error('请使用 6 MB 内的 PNG、JPEG 或 WebP 截图')
    const url=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=reject
      reader.readAsDataURL(file)
    })
    const img=new Image()
    img.alt='待核对的成绩单'
    img.src=url
    await img.decode()
    if (seq!==scanId) return
    if (img.width*img.height>16000000) throw new Error('图片过大，请裁到成绩行后重试')
    screenshot=url
    const zoom=document.createElement('button')
    zoom.type='button';zoom.dataset.do='zoom';zoom.textContent='查看原始尺寸'
    $('#scan').replaceChildren(img,zoom)
    const text=window.Optical.read(img)
    imageChanged=!text
    $('#batch').value=draft=text
    $('#scan-status').textContent=text?'已从像素提取单行成绩，请对照图片核实。':'未能可靠识别。请裁到单行后重试，或在下方对照补录六项数据。'
  } catch(e) {
    if (seq!==scanId) return
    if(!isCSV&&!screenshot) $('#scan').textContent='未读取到截图，请重新选择图片'
    fail(e.name==='TypeError'?'请检查文件是否为 UTF-8 编码':e.name==='EncodingError'?'图片无法解码，请更换截图':e.message||'读取失败')
  }
}
function showPreview(){
  draft=$('#batch').value
  if (importType===1&&!screenshot) throw new Error('请先选择授权截图，或切换至粘贴文本')
  preview=S.preview(draft,state.records,importType===2)
  const valid=preview.filter(t=>!t.errors.length)
  const invalid=preview.length-valid.length
  $('#preview').innerHTML=`<div class="input-head"><b>预览 · ${valid.length} 条可导入</b><span class="${invalid?'bad':'yes'}">${invalid?'需修正 '+invalid+' 条':'等待人工确认'}</span></div>
    <div class="preview-table">${preview.map(t=>`<div><span>第 ${t.line} 行</span>${t.errors.length?'<span class="bad">'+esc(t.errors.join('，'))+'</span>':`<span>${S.stamp(t.value)}　${t.value.venue} 区　${t.value.bib}　${len(t.value.event)}　${score(t.value)}</span>${badge(S.match(t.value).kind)}`}</div>`).join('')}</div>`
  $('[type=submit]',modal).textContent=invalid?'重新校验':'确认导入 '+valid.length+' 条'
  if (invalid) {preview=[];fail('请修改上方内容后重新预览。本批尚未写入。')}
  $('#preview').scrollIntoView({block:'nearest'})
}
function commitImport(data) {
  if(importType!==3&&!preview.length) return showPreview()
  const source=['文本提取',imageChanged?'截图补录':'截图识别','CSV 导入','手工录入'][importType]
  const next=structuredClone(state)
  const added=S.add(next,importType===3?[data]:preview.map(t=>t.value),source,undefined,exampleInput)
  save(next)
  modal.close()
  showRecord(added[0].id)
  notify('已导入 '+added.length+' 条，请逐条复核')
}
function filterDialog() {
  const all=[['','全部']]
  openDialog('filter','筛选训练记录',`<div class="form-grid">
    <label>训练日期<select name="date">${options([...all,...new Set(S.ordered(state.records).map(r=>r.date))],filters.date)}</select></label>
    <label>场地<select name="venue">${options([...all,...venues],filters.venue)}</select></label>
    <label>训练项目<select name="event">${options([...all,...events],filters.event)}</select></label>
    <label>采集来源<select name="source">${options([...all,...origins],filters.source)}</select></label></div>`,'应用筛选',button('clear','清除全部','link'))
}
function activate(action,id){
  switch(action) {
    case 'nav': screen=id;render();break
    case 'select': selected=id;focusCandidate='';renderList();renderDetail();scrollDetail();break
    case 'jump':showRecord(id);break
    case 'sort':reverse=!reverse;page=1;changeList();break
    case 'tab':tab=id;page=1;changeList();break
    case 'next':case 'prev':{
      const step=action==='next'?1:-1
      if(screen==='log') {logPage+=step;renderLog();window.scrollTo(0,0)}
      else {page+=step;changeList()}
      break
    }
    case 'trend':
      trendId=id;distance=record().event;screen='trend';render();window.scrollTo(0,0);break
    case 'rules':rules();break
    case 'schedule':schedule();break
    case 'filter':filterDialog();break
    case 'clear':filters={};query='';tab='all';page=1;modal.close();render();break
    case 'link':
      if (S.match(record()).kind==='ready') finishDecision('link',{})
      else decisionDialog('link')
      break
    case 'edit':case 'reject':case 'reopen':decisionDialog(action);break
    case 'import': importDialog();break
    case 'source': if(+id!==importType) importDialog(+id);break
    case 'schedule-help': {
      const existing=$('.compact-schedule',modal)
      if(existing) {existing.remove();return}
      $('#error').insertAdjacentHTML('beforebegin',`<div class="compact-schedule"><p>合成训练日 · ${S.DATES.join('、')}</p>
        ${S.SESSIONS.map(g=>`<p>${g.venue} 区　${g.start}–${g.end}　${g.members.map(p=>p.bib).join(' / ')}</p>`).join('')}</div>`)
      $('.compact-schedule',modal).scrollIntoView({block:'nearest'});break
    }
    case 'zoom':
      $('[data-do=zoom]').textContent=$('#scan').classList.toggle('zoom')?'缩回预览':'查看原始尺寸'
      $('#scan').scrollTo(0,0)
      break
    case 'sample':
      if(importType===1) {
        const sequence=++scanId
        window.Optical.sample().then(blob=>{if(sequence===scanId&&modal.open)handleFile(blob,true)})
      }
      else {
        invalidate()
        exampleInput=true
        $('#batch').value=draft=importType===0?S.SAMPLE:S.toCSV([S.LABELS,...S.preview(S.SAMPLE).map(t=>S.values(t.value))]).slice(1)
        if(importType===2) $('#filename').textContent='合成示例'
      }
      break
    case 'template':download('导入模板.csv',S.toCSV([S.LABELS,...S.preview(S.SAMPLE).map(t=>S.values(t.value))]));break
    case 'sample-png':window.Optical.sample().then(blob=>download('合成样图.png',blob));break
    case 'export':exportDialog();break
    case 'reset':openDialog('reset','重置示例数据','<p>将删除本工作台的所有导入、更正和复核日志，恢复 18 条合成记录。需要保留的内容请先导出。</p>','确认重置');break
    case 'close':modal.close();break
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]')
  if (b&&!b.disabled) {
    try {activate(b.dataset.do,b.dataset.id)} catch(err){fail(err.message)}
  }
})
document.addEventListener('input',e=>{
  const {id,value}=e.target
  if(id==='query'){query=value;page=1;changeList()}
  if(id==='log-query'){logQuery=value;logPage=1;renderLog()}
  if(id==='batch'){invalidate();imageChanged=true;exampleInput=false;draft=value}
})
document.addEventListener('change',e=>{
  const {id,value,name,files}=e.target
  if (name==='candidate') {focusCandidate=value;$('[data-do=link]').disabled=false}
  if (id==='trainee'||id==='distance') {
    if(id==='trainee'){
      trendId=value
      const recent=S.ordered(state.records).find(r=>r.student===value)
      if(recent)distance=recent.event
    } else distance=value
    render()
    $('#'+id).focus()
  }
  if (id==='csv-file'||id==='image-file') {handleFile(files[0]);e.target.value=''}
})
modal.addEventListener('paste',e=>{
  const file=e.clipboardData?.files[0]
  if (dialogKind==='import'&&importType===1&&file) {e.preventDefault();handleFile(file)}
})
modal.addEventListener('dragover',e=>e.preventDefault())
modal.addEventListener('drop',e=>{
  e.preventDefault()
  if (dialogKind==='import'&&[1,2].includes(importType)) handleFile(e.dataTransfer.files[0])
})
modal.addEventListener('close',()=>{
  if (modal.open) return
  preview=[];draft='';screenshot='';scanId++;dialogKind=''
  modal.replaceChildren()
})
modal.addEventListener('submit',e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.target))
  $('#error').textContent=''
  try {
    switch(dialogKind) {
      case 'import':commitImport(data);break
      case 'edit':case 'link':case 'reject':case 'reopen': finishDecision(dialogKind,data);break
      case 'export':exportCSV(data.scope);break
      case 'filter':filters=data;page=1;modal.close();render();break
      case 'reset':{
        save(S.demo())
        screen='review';trendId=S.PEOPLE[0].id;distance='50';logPage=1;logQuery='';reverse=false
        selected=state.records[0].id;focusCandidate=''
        activate('clear')
        notify('已恢复 18 条合成示例');break
      }
      default:modal.close()
    }
  } catch (err) {fail(err.message)}
})
load()
render()
})()
