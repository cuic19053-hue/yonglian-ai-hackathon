window.createRosterView=function({read,save,openDialog,button,options,esc,download,modal,refresh,notify,venues}){
  const R=window.Roster,S=window.Sports
  const $=q=>modal.querySelector(q)
  const groups=S.SESSIONS.map((g,i)=>[i,g.title])
  const students=[['','请选择'],['class','按本班模板整班发码'],...S.PEOPLE.map(p=>[p.id,p.name+' · '+p.id])]
  let draft
  function history(){
    const plans=read().plans||[]
    if(!plans.length) return ''
    return `<div class="roster-log"><div class="input-head"><h3>当堂发码记录</h3>${button('plan-export','导出发码单','link','export')}</div>
      ${[...plans].reverse().map(p=>`<div class="plan-item"><div>${R.describe(p)}<p class="hint">依据 · ${esc(p.reason)}${p.cancelled?'　已撤销 · '+esc(p.cancelReason):''}</p></div>
        ${p.cancelled?'':button('plan-cancel','撤销','link','',`data-id="${p.id}"`)}</div>`).join('')}</div>`
  }
  function form(values){
    const g=S.SESSIONS[0], date=new Date()
    const today=[date.getFullYear(),('0'+(date.getMonth()+1)).slice(-2),('0'+date.getDate()).slice(-2)].join('-')
    const d=values||{date:today,group:0,start:g.start,end:g.end,venue:g.venue}
    const cancel=d.cancel&&read().plans.find(p=>p.id===d.cancel)
    const intro='只覆盖所选学员当天这段时间的原课表，含开始、不含结束。班级只作复核凭据，同号仍会列出全部候选。'
    openDialog('roster',cancel?'撤销当堂发码':'课前发码与换班',cancel?
      `<p class="summary">${R.describe(cancel)}</p><p class="sub">撤销后按原课表重新列候选。既往成绩不会自动恢复关联。</p>
       <input type="hidden" name="cancel" value="${cancel.id}">`:
      `<p class="hint">${intro}</p><div class="form-grid roster-form">
       <label>日期<input type="date" name="date" value="${esc(d.date)}" required></label>
       <label>当堂班级<select name="group">${options(groups,d.group)}</select></label>
       <label>开始<input type="time" name="start" value="${esc(d.start)}" required></label>
       <label>结束<input type="time" name="end" value="${esc(d.end)}" required></label>
       <label>模拟学员<select required name="student">${options(students,d.student)}</select></label>
       <label>场地<select name="venue">${options(venues,d.venue)}</select></label>
       <label>当堂编号<input name="bib" value="${esc(d.bib)}" required maxlength="8" placeholder="如 T-072"></label>
       <p class="hint" id="original">请核对实际发码表，换班可同时换号。</p></div>`,
       '预览影响','',true)
    $('#error').insertAdjacentHTML('beforebegin',`<label class="plan-reason">${cancel?'撤销原因':'发码或换班依据'}<textarea name="reason" required maxlength="120" placeholder="填写合成点名表或现场换班凭据，不填真实个人信息">${esc(d.reason)}</textarea></label>
       ${cancel?'':history()}`)
    if(!cancel) showOriginal()
  }
  function showOriginal(){
    const person=$('[name=student]').value,group=S.SESSIONS[$('[name=group]').value]
    const student=S.person(person),whole=person==='class'
    $('[name=bib]').disabled=whole
    if(whole) $('[name=bib]').value=''
    $('#original').textContent=whole?group.members.map(p=>p.name+' '+p.bib).join('、'):student?
      '模板 · '+S.SESSIONS.find(g=>g.members.includes(student)).title+' '+student.bib:'请选择合成学员或整班模板'
  }
  function preview(data){
    const v=R.preview(read(),data)
    draft=data
    const warning=v.clashes.length||v.reopen.length
    openDialog('roster-check',data.cancel?'核对撤销影响':'核对发码影响',`
      <div class="summary">${v.changed.map(R.describe).join('<br>')}</div><p class="sub">依据 · ${esc(data.reason)}</p>
      ${v.clashes.map(c=>'<p class="warning">'+esc(c)+'。请考虑换号。</p>').join('')}
      <p class="note">候选变化 ${v.affected.length} 条 · 其中已关联 ${v.reopen.length} 条。保存后受影响的已关联成绩将退回待核，趋势同步移除。</p>
      ${v.affected.map(({r,before,after})=>`<div class="plan-impact"><b>${r.id} · ${r.time} ${r.venue} 区 ${r.bib} · ${r.event} 米 · ${S.roundLabel(r)} · ${r.state==='linked'?'已关联':'待核'}</b>
        <p>原候选　${before.join('、')||'无'}</p><p>新候选　${after.join('、')||'无'}</p></div>`).join('')}
      ${warning?'<label class="attest"><input type="checkbox" name="confirmed" required>已核对同号情况及退回待核的范围</label>':''}`,
      data.cancel?'确认撤销':'保存发码',button('plan-back','返回修改','link','left'),true)
  }
  function commit(data){
    const next=structuredClone(read())
    const v=R.apply(next,draft,data.confirmed==='on')
    save(next)
    modal.close()
    refresh(v.affected[0]?.r.id)
    notify((draft.cancel?'发码已撤销':'发码已保存')+'，退回待核 '+v.reopen.length+' 条')
    draft=null
  }
  function activate(action,id){
    if(action==='plan-open') form()
    if(action==='plan-cancel') form({cancel:id})
    if(action==='plan-back') form(draft)
    if(action==='plan-export') download('当堂发码单.csv',R.report(read()))
  }
  modal.addEventListener('change',e=>{
    if(!$('#original'))return
    if(e.target.name==='group'){
      const g=S.SESSIONS[e.target.value]
      for(const key of ['start','end','venue']) $('[name='+key+']').value=g[key]
    }
    if(['group','student'].includes(e.target.name)) showOriginal()
  })
  return {history,preview,commit,activate}
}
