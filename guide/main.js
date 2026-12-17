'use strict'
const $ = (q, el=document) => el.querySelector(q)
const projects = globalThis.ylProjects
const rows = projects.flatMap(p => p.rows)
const numbered = rows.filter(r=>Number.isInteger(r.id))
const label = r => Number.isInteger(r.id) ? '第 '+r.id+' 行' : '扩展 · '+r.id
const departments = [...new Set(rows.map(r=>r.dept))]
const state = {department:'', onlyPins:false, search:'', expanded:new Set(), pins:new Set(), status:null}
const storeKey = 'yl-guide:pins:v1'
try {state.pins = new Set(JSON.parse(localStorage.getItem(storeKey)||'[]').filter(k=>projects.some(p=>p.key===k)))} catch {}
const append = (el, name, text, className) => {
  const child = document.createElement(name)
  child.textContent = text
  if(className)child.className=className
  el.append(child)
  return child
}
$('#intro').textContent = projects.length+' 个独立项目 · 原表 '+numbered.length+' 个场景 · '+(rows.length-numbered.length)+' 个扩展项目'
function showDepts(){
  const nav = $('#depts')
  nav.replaceChildren()
  for(const dept of ['',...departments]){
    const btn = append(nav,'button',dept||'全部场景')
    append(btn,'span',rows.filter(r=>!dept||r.dept===dept).length)
    btn.dataset.dept=dept
    btn.onclick=()=>{
      state.department=dept
      if(!dept)reset()
      else render()
    }
  }
}
function reset(){
  state.department='';state.onlyPins=false;state.search='';$('#query').value='';render()
}
function match(row,p){
  if(state.department && state.department!==row.dept)return false
  if(state.onlyPins && !state.pins.has(p.key))return false
  const query=state.search
  if(!query)return true
  const rowNum=query.match(/^(?:第|#)?\s*0*(\d+)\s*行?$/)
  if(rowNum)return Number(rowNum[1])===row.id
  if(rows.some(r=>typeof r.id==='string' && r.id.toLowerCase()===query))return String(row.id).toLowerCase()===query
  const content=[p.title,p.folder,p.demo,p.roles,p.scope,label(row),row.dept,row.short,row.card,row.detail,row.pain,row.added,row.check,row.plan].join(' ').toLowerCase()
  return query.split(/\s+/).every(word=>content.includes(word))
}
function render(){
  for(const b of $('#depts').children)b.setAttribute('aria-pressed',b.dataset.dept===state.department)
  $('#view').textContent=[state.department,state.onlyPins?'已收藏':'',state.search?'搜索结果':''].filter(Boolean).join(' · ')||'全部项目'
  $('#pinned').setAttribute('aria-pressed',state.onlyPins)
  $('#np').textContent=state.pins.size||''
  const results=$('#results')
  results.replaceChildren()
  let total=0
  for(const p of projects){
    const subset=p.rows.filter(r=>match(r,p))
    if(!subset.length)continue
    total+=subset.length
    const article=$('#record').content.cloneNode(true)
    const org=[...new Set(subset.map(r=>r.dept))].join(' / ')
    $('.org',article).textContent=String(projects.indexOf(p)+1).padStart(2,'0')+' · '+org
    $('b',article).textContent=p.title
    const chips=$('.chips',article)
    for(const r of subset)append(chips,'span',label(r)+'  '+r.short)
    const toggle=$('.toggle',article),pin=$('.pin',article),detail=$('.detail',article)
    const open=$('.open',article)
    const repo='https://github.com/cuic19053-hue/'+p.folder
    open.href=p.href
    if(p.launch)open.firstChild.textContent='启动说明'
    open.setAttribute('aria-label',open.textContent+' · '+p.title+'（新窗口）')
    if(state.status && !state.status.includes(p.key)){
      open.href=repo
      open.textContent='查看仓库 ↗'
      open.setAttribute('aria-label',p.title+' 本地未安装，查看独立仓库')
    }
    detail.id=p.key
    toggle.setAttribute('aria-controls',p.key)
    const sync=()=>{
      const isOpen=state.expanded.has(p.key)
      toggle.setAttribute('aria-expanded',isOpen)
      detail.hidden=!isOpen
    }
    sync()
    toggle.onclick=()=>{
      if(state.expanded.has(p.key))state.expanded.delete(p.key)
      else state.expanded.add(p.key)
      sync()
    }
    const pinned=state.pins.has(p.key)
    pin.setAttribute('aria-pressed',pinned)
    pin.title=(pinned?'取消收藏':'收藏')+' · '+p.title
    pin.setAttribute('aria-label',pin.title)
    pin.dataset.key=p.key
    pin.onclick=()=>{
      if(pinned)state.pins.delete(p.key)
      else state.pins.add(p.key)
      try {localStorage.setItem(storeKey,JSON.stringify([...state.pins]))}catch{}
      render()
      ;($('[data-key="'+p.key+'"]')||$('#pinned')).focus({preventScroll:true})
    }
    append(detail,'h3',p.scope)
    append(detail,'p',p.roles)
    append(detail,'p',p.folder+' / '+(p.key==='yonglian-park'?'Start-Windows.cmd':'启动项目.cmd'))
    append(detail,'h3','现场演示')
    append(detail,'p',p.demo,'demo')
    append(detail,'p',p.key==='yonglian-park'?'在运营看板打开「记录」，可导出 CSV。':'在业务页点「交接单」或按 Alt + J，可筛选并下载本次记录。')
    for(const r of subset){
      append(detail,'h3',label(r)+' · '+r.dept)
      append(detail,'strong',r.card)
      const list=append(detail,'dl','','scene')
      for(const [name,value] of [['现场痛点',r.pain],['已有功能',r.detail],['功能说明',r.added],['复测方法',r.check],['进展与下一步',r.plan]]){
        append(list,'dt',name)
        append(list,'dd',value)
      }
    }
    append(detail,'h3','演示边界')
    append(detail,'p',p.boundary)
    const source=append(detail,'a',p.folder==='yonglian-order-desk'?'GitHub 私有仓库 ↗':'GitHub 项目仓库 ↗','readme')
    source.href=repo
    source.target='_blank'
    source.rel='noopener noreferrer'
    if(location.protocol==='file:'){
      const doc=append(detail,'a','本地 README ↗','readme')
      doc.href='./'+p.folder+'/README.md'
      doc.target='_blank'
      doc.rel='noopener'
    }
    results.append(article)
  }
  const n=results.children.length
  $('#count').textContent=n+' 个项目，'+total+' 条演示'
  if(!n){
    const blank=append(results,'div','','empty')
    append(blank,'p',state.onlyPins&&!state.pins.size?'还没有收藏。点击项目右侧的书签，即可加入演示清单。':'没有符合条件的场景，请试试其他关键词或事业部。')
    append(blank,'button','查看全部场景').onclick=reset
  }
}
$('#pinned').onclick=()=>{state.onlyPins=!state.onlyPins;render()}
$('#query').oninput=e=>{state.search=e.target.value.toLowerCase().trim();render()}
showDepts()
render()
if(location.protocol!=='file:'){
  const refresh=async()=>{
    try{
      const res=await fetch('./__entries',{cache:'no-store'})
      if(!res.ok)return
      const list=await res.json()
      if(Array.isArray(list)&&list.join()!==state.status?.join()){
        state.status=list
        render()
      }
      if(list.length<projects.length)setTimeout(refresh,15000)
    }catch{}
  }
  refresh()
}
