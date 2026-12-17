/* Read-only reconciliation across the attendance changes, finish slips and decision ledger. */
(function(root) {
  'use strict'
  const S=typeof module==='object'?require('./core.js'):root.Sports
  const T=typeof module==='object'?require('./timing.js'):root.Timing
  const kinds={ready:'唯一候选',conflict:'同号冲突',missing:'无候选'}
  const outcomes={linked:'已关联',pending:'待复核',rejected:'已拒配'}
  const scopedRecords=state=>[...state.records,...T.pending(state).map(({h})=>h)]
  const dates=state=>[...new Set([...scopedRecords(state),...(state.plans||[]).filter(p=>!p.cancelled)].map(r=>r.date))].sort().reverse()
  const inScope=(r,q)=>['date','venue','event','round'].every(k=>!q[k]||String(r[k]??'')===String(q[k]))
  function build(state,scope={}){
    const ledger=new Map()
    for(const entry of state.log) {
      const id=entry.after.id
      if(!ledger.has(id))ledger.set(id,{ops:0,fixes:0,undos:0})
      const data=ledger.get(id)
      if(entry.action==='导入'){
        data.initial=entry.after.reviewState||S.match(entry.after).kind
        data.initialBib=entry.after.bib
      }else data.ops++
      if(entry.action==='更正') data.fixes++
      if(entry.action==='撤回') data.undos++
    }
    const issued=(state.plans||[]).filter(p=>!p.cancelled&&inScope(p,{date:scope.date,venue:scope.venue}))
      .map(p=>({p,linked:[],pending:[],rejected:[],other:[],waiting:[]}))
    const lookup=new Map(issued.map(row=>[row.p.id,row]))
    const counts={ready:0,conflict:0,missing:0,pending:0,linked:0,rejected:0,ops:0,fixes:0,undos:0}
    const rows=S.ordered(state.records.filter(r=>inScope(r,scope))).map(r=>{
      const match=S.match(r,state.plans),data=ledger.get(r.id)
      counts[match.kind]++
      counts[r.state]++
      for(const key of ['ops','fixes','undos']) counts[key]+=data[key]
      for(const c of match.exact){
        const plan=lookup.get(c.plan)
        if(plan) plan[r.state==='linked'&&c.student.id!==r.student?'other':r.state].push(r.id)
      }
      return {r,match,...data}
    })
    const waiting=T.pending(state).filter(({h})=>inScope(h,scope))
    for(const {h,m} of waiting){
      const {value,errors}=S.validate(T.fieldsFor(h,m))
      if(errors.length)continue
      for(const c of S.match(value,state.plans).exact) lookup.get(c.plan)?.waiting.push(T.stamp(h,m))
    }
    for(const data of issued){
      data.status=data.linked.length?'本人已关联':data.pending.length?'有候选待核':
        data.waiting.length?'冲线待转':data.rejected.length?'有拒配待查':data.other.length?'同号已归他人':'未见成绩'
      data.refs=[...data.linked,...data.pending,...data.other,...data.rejected]
      data.unresolved=!data.linked.length
    }
    return {scope,counts,rows,waiting,issued:issued.sort((a,b)=>Number(b.unresolved)-Number(a.unresolved))}
  }
  function report(view){
    const table=[['类别','序号','日期','时间或课时','场地','项目(米)','轮次','编号','成绩(秒)','当前处理','首次候选','当前候选','已关联学员或发码对象','原始编号','复核操作数','更正次数','撤回次数','关联单号','说明','数据来源']]
    for(const {r,match,initial,initialBib,ops,fixes,undos} of view.rows)
      table.push(['成绩',r.id,r.date,r.time,r.venue,r.event,r.round,r.bib,r.score.toFixed(2),outcomes[r.state],kinds[initial],kinds[match.kind],
        S.person(r.student)?.name,initialBib,ops,fixes,undos,r.finish,[match.reason,r.note].filter(Boolean).join(' · '),(r.synthetic?'合成示例':'本机导入')+' · '+r.source])
    for(const {h,m} of view.waiting)
      table.push(['冲线',T.stamp(h,m),h.date,h.time,h.venue,h.event,h.round,m.bib,T.score(m).toFixed(2),m.bib?'待转复核':'未补编号','','','','','','','','',h.source?'按纸单抄录':'按表 '+m.ms+' 毫秒',h.source||(h.synthetic?'合成课时':'现场秒表')])
    for(const {p,status,refs,waiting} of view.issued)
      table.push(['发码',p.id,p.date,p.start+'–'+p.end,p.venue,view.scope.event,view.scope.round,p.bib,'',status,'','',S.person(p.student).name,'','','','',
        [...refs,...waiting].join(' / '),'仅对照所选范围，未见成绩不能判为缺席或漏记',S.SESSIONS[p.group].title])
    return S.toCSV(table)
  }
  const api={build,report,kinds,outcomes,dates,scopedRecords}
  if(typeof module==='object')module.exports=api
  else root.Reconcile=api
})(globalThis)

if(typeof window!=='undefined')window.createCheckPage=function({read,options,button,esc,venues,events,download}){
  const S=window.Sports,T=window.Timing,A=window.Reconcile
  let scope={},mode='pending',page=1
  const nav=(id,title)=>button('jump',title,'link','right','data-id="'+id+'"')
  function view(){
    const dates=A.dates(read())
    if(!dates.includes(scope.date)) scope.date=dates[0]
    return A.build(read(),scope)
  }
  function pageHtml(){
    const state=read()
    const {rows,counts:c,waiting,issued}=view()
    const rounds=[...new Set(A.scopedRecords(state).filter(r=>r.date===scope.date&&r.round).map(r=>r.round))].sort((a,b)=>a-b)
    if(scope.round&&!rounds.includes(Number(scope.round))){scope.round='';return pageHtml()}
    const controls=[['date','训练日',A.dates(state)],['venue','场地',[['','全部场地'],...venues]],['event','项目',[['','全部项目'],...events]],['round','轮次',[['','全部轮次'],...rounds.map(n=>[n,'第 '+n+' 轮'])]]]
    const checks=[['待复核',c.pending],['冲线待办',waiting.length],['已关联',c.linked],['已拒配',c.rejected]]
    const tabs=[['pending','待复核'],['fixed','有更正'],['rejected','已拒配'],['all','全部成绩']]
    const selected=rows.filter(a=>mode==='all'||a.r.state===mode||(mode==='fixed'&&a.fixes))
    const last=Math.max(1,Math.ceil(selected.length/10))
    page=Math.min(page,last)
    const pending=issued.filter(i=>i.unresolved).length
    return `<section class="panel sheet check-sheet">
      <div class="check-controls">${controls.map(([id,title,items])=>`<label>${title}<select data-scope="${id}">${options(items,scope[id])}</select></label>`).join('')}</div>
      <div class="metrics">${checks.map(([label,count])=>`<div><span>${label}</span><p><b>${count}</b> 条</p></div>`).join('')}</div>
      <p class="check-summary">当前 ${rows.length} 条成绩 · 唯一候选 ${c.ready} · 同号冲突 ${c.conflict} · 无候选 ${c.missing}</p>
      <p class="hint">累计复核 ${c.ops} 次，含更正 ${c.fixes} 次、撤回 ${c.undos} 次。每条关联、拒配、更正或撤回日志计一次。冲线待办单独计算。</p>
      <div class="check-columns">
        <section><h2>成绩核对</h2><div class="tabs">${tabs.map(([k,v])=>button('check-mode',v,k===mode?'active':'','','data-id="'+k+'" aria-pressed="'+(k===mode)+'"')).join('')}</div>
        ${selected.slice((page-1)*10,page*10).map(({r,match,initial,initialBib,ops})=>`
          <article class="check-line"><div><b>${r.bib} · ${r.event} 米 · ${r.score.toFixed(2)} 秒</b>${nav(r.id,r.id)}</div>
          <p>${r.time} · ${r.venue} 区 · ${S.roundLabel(r)} · ${A.outcomes[r.state]}${r.student?' '+S.person(r.student).name:''}</p>
          <p class="hint">${initialBib!==r.bib?'原 '+initialBib+' · ':''}${initial!==match.kind?A.kinds[initial]+' → ':''}${A.kinds[match.kind]} · 复核 ${ops} 次</p>
          <p class="hint">${esc(r.note||match.reason)}</p></article>`).join('')||'<p class="sub">所选范围内无此类成绩</p>'}
        ${last>1?`<div class="pager">${button('check-prev','上一页','link','left',page<=1?'disabled':'')}${page} / ${last}${button('check-next','下一页','link','right',page>=last?'disabled':'')}</div>`:''}
        </section>
        <section><h2>尚未转入的冲线</h2>
        ${waiting.map(({h,m})=>`<div class="check-line"><div><b>${T.stamp(h,m)} · ${T.score(m).toFixed(2)} 秒</b>
          ${button('clock-heat','补号核对','link','right','data-id="'+h.id+'"')}</div>
          <p>${h.time} · ${h.venue} 区 · ${h.event} 米 · ${S.roundLabel(h)} · ${esc(m.bib||'编号空缺')}</p></div>`).join('')||'<p class="sub">没有待转冲线</p>'}
        <div class="input-head"><h2>当堂发码核对</h2>${button('plan-open','课前发码','link','bib')}</div>
        <p class="note">有效发码 ${issued.length} 笔，范围内 ${pending} 笔尚未关联本人。只核对当堂发码，未见成绩不能判定缺席或漏记。请对照点名与分轮记录。</p>
        ${issued.map(({p,status,refs,waiting,unresolved})=>`<div class="check-line"><div><b>${p.bib} · ${S.person(p.student).name}</b>
          <span class="${unresolved?'unresolved':'yes'}">${status}</span></div>
          <p>${p.id} · ${p.venue} 区 · ${p.start}–${p.end} · ${S.SESSIONS[p.group].title}</p>
          <div class="refs">${refs.map(id=>nav(id,id)).join('')}${waiting.join('、')}</div></div>`).join('')}
        </section>
      </div>
      <p class="hint">下载核对表包含所选日期、场地、项目和轮次内全部成绩、冲线待办和发码，不受左侧状态筛选影响。</p>
    </section>`
  }
  function update(k,value){
    scope[k]=value
    page=1
    if(k==='date') scope.round=''
  }
  function activate(key,id){
    if(key==='check-mode'){mode=id;page=1}
    if(key==='check-next')page++
    if(key==='check-prev')page=Math.max(1,page-1)
    if(key==='check-export')download('课后核对-'+scope.date+'.csv',A.report(view()))
  }
  function reset(){scope={};mode='pending';page=1}
  return {pageHtml,update,activate,reset}
}
