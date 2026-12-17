/* Offline group stopwatch. Marks are evidence, never student assignments. */
(function(root) {
  'use strict'
  const S=typeof module==='object'?require('./core.js'):root.Sports
  const normalizeBib=bib=>String(bib??'').normalize('NFKC').trim().toUpperCase()
  const open=m=>!m.recordId&&!m.discard
  const pending=state=>(state.heats||[]).flatMap(h=>h.marks.filter(open).map(m=>({h:context(h,m),m})))
  const score=mark=>Math.round(mark.ms/10)/100
  const stamp=(heat,mark)=>heat.id+' #'+mark.n
  const settings=['date','time','venue','event','round']
  const same=(a,b)=>settings.every(k=>a[k]===b[k])
  function context(heat,m){
    // A transferred mark stays bound to the settings in force at submission.
    const version=m?.recordId?m.version||0:heat.revisions?.length||0
    return atVersion(heat,version)
  }
  function atVersion(heat,version){
    const change=heat.revisions?.[version-1]
    if(!change) return heat
    return {...heat,...change.fields,round:change.fields.round}
  }
  function setup(input) {
    const {value,errors}=S.validate({...input,bib:1,score:1})
    if(errors.length) throw Error(errors.join('，'))
    const {bib,score,...fields}=value
    return fields
  }
  function begin(state,fields,synthetic=false) {
    const heat={...setup(fields),id:'H'+String((state.heats?.length||0)+1).padStart(4,'0'),synthetic,marks:[]}
    ;(state.heats??=[]).unshift(heat)
    return heat
  }
  function revise(heat,data,when=new Date().toISOString()) {
    if(!heat.marks.some(open)) throw Error('本组已处理，请在成绩页逐条更正')
    const fields=setup(data)
    const reason=String(data.reason??'').trim()
    if(!reason||reason.length>120) throw Error('请填写 1 至 120 字的补正依据')
    if(same(fields,context(heat))) throw Error('请至少调整一项设置')
    ;(heat.revisions??=[]).push({fields,reason,when})
  }
  function transcribe(state,data){
    const fields=setup(data)
    const lines=String(data.times??'').trim().split(/\r\n?|\n/)
    if(!lines[0]||lines.length>200) throw Error('请按冲线顺序输入 1 至 200 行秒表读数')
    const heat=begin({heats:[...(state.heats||[])]},fields)
    heat.source='外部秒表'
    for(const [idx,line] of lines.entries()){
      const [score,bib,...extra]=line.normalize('NFKC').trim().split(/\s+/)
      const {value,errors}=S.validate({...fields,score,bib:bib??'1'})
      if(extra.length||errors.length) throw Error('第 '+(idx+1)+' 行请填写秒数及可选编号。'+errors.join('，'))
      const ms=Math.round(value.score*100)*10
      if(ms<heat.marks.at(-1)?.ms) throw Error('第 '+(idx+1)+' 行时间早于上一笔，请核实冲线顺序，未自动排序')
      const m=mark(heat,ms)
      if(bib) edit(heat,m.n,bib)
    }
    const prior=state.heats?.find(h=>same(fields,context(h))&&h.marks.length===heat.marks.length&&h.marks.every((m,i)=>score(m)===score(heat.marks[i])))
    if(prior) throw Error('与 '+prior.id+' 全组时间相同，请先核对原单及轮次')
    ;(state.heats??=[]).unshift(heat)
    return heat
  }
  function mark(heat,elapsed) {
    if(!Number.isFinite(elapsed)||elapsed<5||elapsed>600000) throw Error('计时超出 0.01 至 600 秒，未记录。请核对外部秒表')
    const ms=Math.round(elapsed)
    if(heat.marks.length&&ms<heat.marks.at(-1).ms) throw Error('计时中断，请重新起跑')
    const entry={n:heat.marks.length+1,ms,bib:''}
    heat.marks.push(entry)
    return entry
  }
  function edit(heat,n,bib) {
    const m=heat.marks[n-1]
    if(!m||!open(m)) throw Error('此冲线已处理')
    const raw=normalizeBib(bib)
    if(raw.length>8) throw Error('请只填写训练编号')
    m.bib=raw
  }
  function discard(heat,n,reason,when=new Date().toISOString()) {
    const m=heat.marks[n-1]
    if(!m||m.recordId) throw Error('已转复核，请到成绩页更正')
    const note=String(reason??'').trim()
    if(!note||note.length>120) throw Error('请填写 1 至 120 字的原因')
    const action=m.discard?'恢复':'划掉'
    m.discard=m.discard?'':note
    ;(m.history??=[]).push({when,action,note})
  }
  function fieldsFor(h,m) {
    return {...context(h,m),score:score(m),bib:m.bib}
  }
  function submit(state,id,when=new Date().toISOString(),positions=null) {
    const h=state.heats?.find(x=>x.id===id)
    if(!h) throw Error('未找到计时组')
    if(!positions&&h.orders?.length&&h.orders.at(-1).mode!=='release') throw Error('本组已存双单，请从双单核对转入，或说明原因后退回手工')
    const entries=h.marks.filter(m=>open(m)&&m.bib&&(!positions||positions.includes(m.n)))
    if(!entries.length) throw Error('请先核对冲线顺序并补填编号。未知可留空')
    if(entries.length>200) throw Error('每次最多转入 200 条')
    const batch=entries.map(m=>{
      const {value,errors}=S.validate(fieldsFor(h,m))
      if(errors.length) throw Error('#'+m.n+' '+errors.join('，'))
      return value
    })
    const rows=S.add(state,batch,h.source||'现场秒表',when,h.synthetic,'',entries.map(m=>stamp(h,m)))
    rows.forEach((row,i)=>{
      const m=entries[i]
      m.recordId=row.id
      if(h.revisions?.length)m.version=h.revisions.length
    })
    return rows
  }
  function report(state) {
    const stampFields=h=>S.stamp(h)+' '+h.venue+' 区 '+h.event+' 米 '+S.roundLabel(h)
    const lines=(state.heats||[]).flatMap(h=>h.marks.map(m=>{
      const applied=context(h,m)
      const history=h.revisions?.slice(0,m.recordId?m.version||0:undefined)
      return [h.id,m.n,h.source||(h.synthetic?'合成示例':'本机计时'),applied.date,applied.time,applied.venue,applied.event,applied.round,h.source?'':m.ms,
        score(m).toFixed(2),m.bib,m.recordId,m.recordId?'已转复核':m.discard?'已划掉':m.bib?'待转复核':'未填编号',
        m.history?.map(l=>l.when+' '+l.action+' '+l.note).join(' / '),stampFields(h),
        history?.map(l=>l.when+' '+stampFields(l.fields)+' '+l.reason).join(' / ')]
    }))
    return S.toCSV([['组号','冲线序号','数据类型','日期','起跑分钟','场地','项目(米)','轮次','按表毫秒','用时(秒)','原填编号','记录号','处理','划掉与恢复','原始分组','补正轨迹'],...lines])
  }
  const api={open,pending,score,stamp,setup,begin,context,atVersion,revise,transcribe,mark,edit,discard,fieldsFor,submit,report}
  if(typeof module==='object') module.exports=api
  else root.Timing=api
})(globalThis)
