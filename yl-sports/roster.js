/* Local, dated variations on the synthetic timetable. */
(function(root){
  'use strict'
  const S=typeof module==='object'?require('./core.js'):root.Sports
  const describe=p=>[p.id,p.date,p.start+'–'+p.end,p.venue+' 区',S.SESSIONS[p.group].title,S.person(p.student).name,p.bib].join(' · ')
  const active=p=>!p.cancelled
  const overlap=(a,b)=>a.date===b.date&&a.start<b.end&&a.end>b.start
  const choice=c=>c.student.name+' / '+c.group.title+(c.plan?' '+c.plan:'')
  function proposed(state,input,when){
    const reason=String(input.reason??'').trim()
    if(!reason||reason.length>120) throw Error('请填写 1 至 120 字的发码凭据或撤销原因')
    const plans=structuredClone(state.plans||[])
    if(input.cancel){
      const p=plans.find(p=>p.id===input.cancel&&active(p))
      if(!p) throw Error('当堂发码记录已不存在或已撤销')
      Object.assign(p,{cancelReason:reason,cancelled:when})
      return {plans,changed:[p],reason}
    }
    if(!/^[0-3]$/.test(String(input.group))) throw Error('请先选择班级')
    const group=Number(input.group),members=input.student==='class'?S.SESSIONS[group].members:[S.person(input.student)]
    const changed=[]
    for(const student of members){
      if(!student) throw Error('请选择合成学员')
      const v={...input,bib:input.student==='class'?student.bib:input.bib,time:input.start}
      const {value,errors}=S.identityFields(v)
      if(errors.length) throw Error(errors.join('，'))
      const end=S.identityFields({...v,time:input.end}).value.time
      if(!end||end<=value.time) throw Error('结束时间必须晚于开始时间，限同日')
      const p={id:'P'+String(plans.length+1).padStart(4,'0'),group,student:student.id,venue:value.venue,bib:value.bib,
        date:value.date,start:value.time,end,when,reason}
      const other=plans.find(q=>active(q)&&q.student===student.id&&overlap(p,q))
      if(other) throw Error(student.name+' 已有重叠安排 '+other.id+'。请先核查并撤销对应发码，或缩小时间范围')
      changed.push(p)
      plans.push(p)
    }
    return {plans,changed,reason}
  }
  function preview(state,input,when=new Date().toISOString()){
    const {plans,changed,reason}=proposed(state,input,when)
    const affected=[]
    for(const r of state.records){
      if(r.state==='rejected'||!changed.some(p=>p.date===r.date&&r.time>=p.start&&r.time<p.end)) continue
      const before=S.match(r,state.plans).exact.map(choice)
      const after=S.match(r,plans).exact.map(choice)
      if(before.join('|')!==after.join('|')) affected.push({r,before,after})
    }
    // Check every interval boundary, including a class which starts halfway through the new lesson.
    const clashes=new Set()
    for(const p of changed){
      const base=S.SESSIONS.find(g=>g.members.some(m=>m.id===p.student))
      const points=new Set([p.start,...[...S.SESSIONS,...plans.filter(q=>active(q)&&overlap(p,q))].flatMap(g=>[g.start,g.end])])
      for(const time of [...points].sort()){
        if(time<p.start||time>=p.end) continue
        const probe=input.cancel?{date:p.date,time,venue:base.venue,bib:S.person(p.student).bib}:{...p,time}
        const {exact}=S.match(probe,plans)
        if(exact.length>1&&exact.some(c=>c.student.id===p.student)){
          clashes.add(probe.venue+' 区 '+probe.bib+' 在 '+time+' 同号，'+exact.map(choice).join('、'))
          break
        }
      }
    }
    return {plans,changed,reason,affected,clashes:[...clashes],reopen:affected.filter(a=>a.r.state==='linked')}
  }
  function apply(state,input,confirmed=false,when=new Date().toISOString()){
    const view=preview(state,input,when)
    if((view.reopen.length||view.clashes.length)&&!confirmed) throw Error('请先核对受影响的已关联成绩和同号风险')
    const ids=view.changed.map(p=>p.id).join('、')
    const reason=(input.cancel?'撤销发码 ':'当堂发码 ')+ids+'，候选发生变化，须重新核对'
    for(const {r} of view.reopen) S.decide(state,r.id,'撤回',{reason},when)
    state.plans=view.plans
    for(const p of view.changed) {
      const list=view.affected.map(a=>a.r.id)
      if(input.cancel) p.cancelAffected=list
      else p.affected=list
    }
    return view
  }
  function report(state) {
    return S.toCSV([['发码单','日期','开始','结束','场地','班级','模拟学员号','模拟学员','训练编号','发码凭据','登记时间(ISO)','影响记录','状态','撤销原因','撤销时间(ISO)','撤销影响'],
      ...(state.plans||[]).map(p=>[p.id,p.date,p.start,p.end,p.venue,S.SESSIONS[p.group].title,p.student,S.person(p.student).name,p.bib,
        p.reason,p.when,p.affected?.join(' / '),active(p)?'有效':'已撤销',p.cancelReason,p.cancelled,p.cancelAffected?.join(' / ')])])
  }
  const api={describe,preview,apply,report}
  if(typeof module==='object') module.exports=api
  else root.Roster=api
})(globalThis)
