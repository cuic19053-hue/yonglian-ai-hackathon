/* Pure domain logic, shared by the offline page and node --test. */
(function (root) {
  'use strict'
  const STORE_KEY = 'yl-sports:review:v1'
  const FIELDS = ['date','time','venue','bib','event','score']
  const LABELS = ['日期','时间','场地','训练编号','项目','成绩']
  const ROUND_LABELS = [...LABELS,'轮次']
  const EVENTS = ['50','100','200','400']
  const VENUES = ['A','B','C']
  const STATES = { ready:'待确认', conflict:'有冲突', missing:'未匹配', linked:'已关联', rejected:'已拒配' }
  const PEOPLE = [
    ['林子越','017'],['陈思远','023'],['苏雨桐','031'],['周辰','026'],
    ['沈一航','023'],['许安然','028'],['刘星宇','012'],['赵可欣','015'],
    ['王予安','036'],['李沐阳','009'],['徐嘉宁','041'],['顾浩然','018']
  ].map(([name,bib],i) => ({name,bib:'T-'+bib, id:'YL'+(2601+i)}))
  const DATES = ['2026-11-24','2026-11-27','2026-12-01','2026-12-04','2026-12-08','2026-12-11','2026-12-15']
  const SESSIONS = [
    ['短跑进阶一班','16:00','17:00','A',[0,1,2,3]],
    ['短跑进阶二班','16:30','17:30','A',[4,5]],
    ['田径基础一班','16:00','17:00','B',[6,7,8]],
    ['田径基础二班','17:00','18:00','C',[9,10,11]]
  ].map(([title,start,end,venue,members]) => ({title,start,end,venue,members:members.map(i=>PEOPLE[i])}))
  const SAMPLE = '2026-12-15 16:58 田径场A区 T-031 50米 7.92秒\n2026-12-15 16:54 田径场A区 T-023 100米 15.82秒\n2026-12-15 16:51 田径场B区 T-099 50米 8.62秒'
  const person = id => PEOPLE.find(p=>p.id===id)
  const clean = s=>String(s ?? '').normalize('NFKC').trim()
  function identityFields(input) {
    const errors = []
    const parts = clean(input.date).match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/)
    const date = parts ? [parts[1],parts[2].padStart(2,'0'),parts[3].padStart(2,'0')].join('-') : ''
    if (!date || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date) errors.push('日期无效')
    const m = clean(input.time).match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
    const time = m ? m[1].padStart(2,'0')+':'+m[2] : ''
    if (!time) errors.push('时间需为时:分')
    const venue = clean(input.venue).toUpperCase().replace(/^(?:田径场|训练场|场地|跑道)/,'').replace(/(?:区|场|道)$/,'').trim()
    if (!VENUES.includes(venue)) errors.push('场地限 A、B、C 区')
    const n = clean(input.bib).toUpperCase().match(/^(?:T-?|#)?(\d{1,3})$/)
    const bib = n && Number(n[1]) ? 'T-'+n[1].padStart(3,'0') : ''
    if (!bib) errors.push('编号需为 T-001 至 T-999')
    return {value:{date,time,venue,bib},errors}
  }
  function validate(input) {
    const {value,errors}=identityFields(input)
    const event = clean(input.event).replace(/(?:米|m)(?:短跑|跑)?$/i,'').trim()
    if (!EVENTS.includes(event)) errors.push('项目限 50、100、200、400 米')
    const raw = clean(input.score).replace(/[秒s]$/i,'').trim()
    const score = Number(raw)
    if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(raw) || score<=0 || score>600) errors.push('成绩需大于 0 且不超过 600 秒，最多两位小数')
    Object.assign(value,{event,score})
    const round=clean(input.round)
    if (round) {
      if (!/^\d{1,3}$/.test(round)||!Number(round)) errors.push('轮次需为 1 至 999 的整数，不清楚请留空')
      else value.round=Number(round)
    }
    return {value,errors}
  }
  const covers=(group,time)=>time>=group.start&&time<group.end
  function match(r,plans=[]) {
    const today=(Array.isArray(plans)?plans:[]).filter(p=>p.date===r.date&&!p.cancelled)
    const assigned=new Set(today.filter(p=>covers(p,r.time)).map(p=>p.student))
    const scheduled=DATES.includes(r.date)
    function candidate(group,student,bib,inClass,plan='') {
      const checks=[inClass,r.venue===group.venue,r.bib===bib]
      return {student,group,bib,plan,checks,hits:checks.filter(Boolean).length}
    }
    const base=SESSIONS.flatMap(group=>group.members.map(p=>candidate(group,p,p.bib,scheduled&&covers(group,r.time))))
    const added=today.map(p=>candidate({title:SESSIONS[p.group].title,start:p.start,end:p.end,venue:p.venue},
      person(p.student),p.bib,covers(p,r.time),p.id))
    const candidates=[...added,...base.filter(c=>!assigned.has(c.student.id))]
      .sort((a,b)=>b.hits-a.hits || Number(b.checks[2])-Number(a.checks[2]))
    const exact=candidates.filter(c=>c.hits===3)
    const kind=exact.length>1?'conflict':exact.length===1?'ready':'missing'
    const closest=candidates.find(c=>c.checks[2])
    const replaced=base.some(c=>c.hits===3&&assigned.has(c.student.id))
    const temporary=replaced||exact.some(c=>c.plan)
    const reason=kind==='missing'?(replaced?'原编号已因当堂换班或换号停用':!closest?'课表中没有此训练编号':
      !scheduled&&!today.length?'该日期没有排课':!candidates.some(c=>c.checks[1]&&c.checks[2])?'编号与上课场地不符':'训练时间不在对应课时内')
      :kind==='conflict'?'同一时段有多位学员使用此编号':temporary?'三项吻合，须核对当堂发码或换班凭据':'时间、场地和训练编号均吻合'
    return {kind,exact,closest,reason,temporary}
  }
  const status = (r,plans)=>r.state==='pending'?match(r,plans).kind:r.state
  const stamp = r=>r.date+' '+r.time
  const minuteKey = r=>[stamp(r),r.venue,r.bib,r.event].join('|')
  const signature = r=>minuteKey(r)+'|'+(r.round??'')
  const roundLabel = r=>r.round?'第 '+r.round+' 轮':'轮次未记'
  const peers = (records,r)=>records.filter(q=>q.id!==r.id && minuteKey(q)===minuteKey(r))
  const ordered = data=>[...data].sort((a,b)=>stamp(b).localeCompare(stamp(a))||(b.round||0)-(a.round||0)||b.id.localeCompare(a.id))
  // An unknown round cannot prove that two measurements are different.
  function collision(rows,value) {
    const other=rows.find(r=>minuteKey(r)===minuteKey(value)&&(!r.round||!value.round||r.round===value.round))
    if (!other) return ''
    const hint=other.round&&value.round?'同轮不可重复登记':'轮次不全，请先核实并补齐两条轮次'
    return '重复风险，已有 '+other.id+'（'+roundLabel(other)+'，'+other.score.toFixed(2)+' 秒）。'+hint
  }
  function splitCSV(line) {
    const cells = []
    let text = '', quoted=false, closed=false
    for (let i=0;i<line.length;i++) {
      const c = line[i]
      if (quoted) {
        if (c==='"' && line[i+1]==='"') { text+='"'; i++ }
        else if (c==='"') {quoted=false;closed=true}
        else text+=c
      } else if (c===',' || c==='，' || c==='\t') {
        cells.push(text.trim());text='';closed=false
      } else if (c==='"' && !text.trim() && !closed) quoted=true
      else if (c==='"' || (closed && c.trim())) throw new Error('CSV 引号格式有误')
      else text+=c
    }
    if (quoted) throw new Error('CSV 引号未闭合')
    cells.push(text.trim())
    return cells
  }
  const ALIASES = [['日期','训练日期','date'],['时间','训练时间','time'],['场地','场区','venue'],['训练编号','编号','bib'],['项目','项目(米)','距离','event'],['成绩','成绩(秒)','用时','score']]
  function parseLine(line) {
    let rest = clean(line)
    const plain=rest.split(/\s+/)
    if (/^\d{4}[-/.年]/.test(plain[0]) && /^\d{1,2}:\d\d$/.test(plain[1]) &&
        /^(?:田径场|训练场|跑道)?[a-z]区?$/i.test(plain[2]) && !/(?:编号|项目|用时|成绩|距离)/.test(rest) &&
        !plain.some(s=>/^(米|秒|m|s)$/i.test(s))) {
      if(![6,7].includes(plain.length)) throw Error('请按顺序填写六项，轮次可选，请检查空格和多余内容')
      const [date,time,venue,bib,event,score,tag]=plain
      const round=tag?.replace(/^(?:轮次:?|第)(\d+)轮?$/,'$1')
      return {date,time,venue,bib,event,score,round}
    }
    const fields={}
    const take = (key,re)=>{
      const found = rest.match(re)
      if (found) { fields[key]=found[1]; rest=rest.replace(re,' ') }
    }
    take('date',/(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?)/)
    take('time',/(\d{1,2}:\d\d)(?![:\d])/)
    take('venue',/(?:场地|田径场|训练场|跑道)\s*:?\s*([a-z])\s*区?/i)
    if (!fields.venue) take('venue',/\b([abc])\s*区?\b/i)
    take('bib',/((?:T-?|#)\d{1,3})\b/i)
    if (!fields.bib) take('bib',/(?:训练编号|编号)\s*:?\s*(\d{1,3})\b/)
    take('event',/(\d+)\s*(?:米|m)(?:短跑|跑)?/i)
    take('score',/((?:[+-])?\d+(?:\.\d+)?)\s*(?:秒|s)/i)
    take('round',/(?:轮次\s*:?\s*|第\s*)(\d+)\s*轮?/)
    const tokens = rest.replace(/训练编号|训练日期|训练时间|编号|日期|时间|场地|项目|距离|成绩|用时|短跑|区|[|,;、:]/g,' ').trim().split(/\s+/).filter(Boolean)
    for (const key of FIELDS) if (!fields[key]) fields[key]=tokens.shift()
    if (!fields.round && tokens.length===1 && /^\d+$/.test(tokens[0])) fields.round=tokens.shift()
    if (tokens.length) throw new Error('有多余内容，请每行只保留一条成绩和可选轮次')
    return fields
  }
  function preview(text,records=[],csv=false) {
    const lines = text.replace(/^\uFEFF/,'').split(/\r\n?|\n/).map((v,i)=>({raw:v.replace(/^[^\S\t]+|[^\S\t]+$/g,''),line:i+1})).filter(x=>x.raw.trim())
    if (!lines.length) throw new Error('请先输入成绩')
    if (lines.length>201 || text.length>200000) throw new Error('每次最多 200 条，文件不超过 200 KB')
    let order
    const header = splitCSV(lines[0].raw).map(v=>clean(v).toLowerCase())
    const aliases=[...ALIASES,['轮次','轮','round']]
    if (header.some(cell=>aliases.some(names=>names.includes(cell)))) {
      order = aliases.slice(0,header.length).map(names=>header.findIndex(x=>names.includes(x)))
      if (order.includes(-1) || ![6,7].includes(header.length)) throw new Error('请保留日期、时间、场地、训练编号、项目、成绩六列表头，可加轮次')
      lines.shift()
      csv=true
    }
    if (!lines.length) throw new Error('表头下还没有成绩')
    if (lines.length>200) throw new Error('每次最多 200 条')
    const seen = [...records]
    return lines.map(({raw,line})=>{
      try {
        let fields
        if (csv || /[\t"]/.test(raw) || /[,，]/.test(raw)&&(!/编号|项目|用时|成绩|日期/.test(raw)||/[,，]\s*[,，]/.test(raw))) {
          const cells=splitCSV(raw)
          if (![6,7].includes(cells.length) || (order && cells.length!==order.length)) throw new Error('应有 6 列或含轮次的 7 列，请核对表头和分隔符')
          fields = Object.fromEntries([...FIELDS,'round'].map((k,i)=>[k,cells[order?order[i]:i]]))
        } else fields=parseLine(raw)
        const {value,errors} = validate(fields)
        if (!errors.length) {
          const duplicate=collision(seen,value)
          if (duplicate) errors.push(duplicate)
          else seen.push({...value,id:'本批第 '+line+' 行'})
        }
        return {line,raw,value,errors}
      } catch(e) { return {line,raw,errors:[e.message]} }
    })
  }
  // Treat all sides of an ambiguous batch as one review group. Row order is not evidence.
  function batchReview(text,records=[],csv=false) {
    const rows=preview(text,records,csv)
    const valid=rows.filter(r=>r.value&&!validate(r.value).errors.length)
    for(const a of valid) {
      const b=valid.find(b=>a!==b&&minuteKey(a.value)===minuteKey(b.value)&&
        (!a.value.round||!b.value.round||a.value.round===b.value.round))
      if(b&&!a.errors.length) a.errors.push('与本批第 '+b.line+' 行重复风险，请共同核对')
    }
    const keep=new Set(rows.filter(r=>!r.errors.length).map(r=>r.line))
    const remaining=text.split(/\r\n?|\n/).filter((_,i)=>!keep.has(i+1)).join('\n')
    return {rows,remaining}
  }
  function historical(state,value) {
    // A scanned slip may be re-encoded or transcribed again after a correction.
    const ids=new Set()
    const key=minuteKey(value)
    for(const l of state.log) {
      const prior=l.before
      if(l.action==='更正'&&prior.id!==value.id&&minuteKey(prior)===key&&prior.score===value.score&&
        (!prior.round||!value.round||prior.round===value.round)) ids.add(prior.id)
    }
    return [...ids]
  }
  function checkPhoto(state,value) {
    const hits=historical(state,value)
    if(hits.length) throw Error('疑似重复截图，读数与 '+hits.join('、')+' 更正前一致。请核查原单，确有另一成绩请用手工录入并说明依据')
  }
  function audit(state,action,before,after,reason,when) {
    const copy=r=>({...r,reviewState:status(r,state.plans)})
    state.log.unshift({action,before:before?copy(before):null,after:copy(after),reason,when,actor:'本机教练'})
  }
  function add(state,inputs,source,when=new Date().toISOString(),synthetic=false,receipt='',finishes=[]) {
    if (!inputs.length || inputs.length>200) throw new Error('每次需导入 1 至 200 条')
    if(receipt) {
      if(inputs.length!==1||!/^([0-9a-f]{64})$/.test(receipt)) throw new Error('单行截图凭据无效')
      const prior=state.records.find(r=>r.receipt===receipt)
      if(prior) throw new Error('重复截图，已登记为 '+prior.id+'。请核查原记录')
    }
    const seen=[...state.records]
    const batch=inputs.map(input=>{
      const {value,errors}=validate(input)
      if (errors.length) throw new Error(errors.join('，'))
      const duplicate=collision(seen,value)
      if (duplicate) throw new Error(duplicate)
      if (source==='截图识别'||source==='截图补录') checkPhoto(state,value)
      seen.push({...value,id:'本批第 '+(seen.length-state.records.length+1)+' 行'})
      return value
    })
    const rows=batch.map((value,index)=>{
      const row={...value,id:'R'+String(++state.seq).padStart(5,'0'),source,synthetic,state:'pending',student:'',note:''}
      if(receipt) row.receipt=receipt
      if(finishes[index]) row.finish=finishes[index]
      audit(state,'导入',null,row,source,when)
      return row
    })
    state.records.unshift(...rows)
    return rows
  }
  // A changed finish order can invalidate a time-to-bib link even if the
  // class roster still contains one exact candidate for that bib.
  function orderIssue(state,row) {
    if(!row.finish) return ''
    const [id,place]=row.finish.split(' #')
    const h=state.heats?.find(g=>g.id===id),sheet=h?.orders?.at(-1)
    if(!sheet||sheet.mode==='release') return ''
    if(h.marks.filter(m=>m.discard).map(m=>m.n).join()!==sheet.voids.join()) return '冲线划掉状态有变化，请重新保存双单'
    if(!sheet.consensus.includes(Number(place))||sheet.a[Number(place)-1]!==row.bib)
      return (sheet.lane?'分道核验':'双单')+' V'+h.orders.length+' 无法确认此位置与编号，请先复查冲线顺序'
    return ''
  }
  // A single edit is invalid while the other result still owns the desired
  // bib. Only propose a reciprocal correction from the latest filed evidence.
  function pairPreview(state,id){
    const h=state.heats?.find(g=>g.id===id),sheet=h?.orders?.at(-1)
    if(!sheet?.lane||sheet.mode==='release'||sheet.version!==(h.revisions?.length||0)) return []
    const pair=[]
    for(const m of h.marks){
      if(!m.recordId) continue
      const row=state.records.find(r=>r.id===m.recordId)
      const bib=sheet.a[m.n-1]
      if(!row||row.finish!==id+' #'+m.n) return []
      if(row.bib===bib) continue
      if(row.state!=='pending'||row.student||(m.version||0)!==sheet.version||
         row.score!==Math.round(m.ms/10)/100||orderIssue(state,{...row,bib})) return []
      const ctx=sheet.version?h.revisions[sheet.version-1].fields:h
      if(!['date','time','venue','event','round'].every(k=>row[k]===ctx[k])) return []
      pair.push({row,n:m.n,bib})
    }
    if(pair.length!==2||pair[0].bib!==pair[1].row.bib||pair[1].bib!==pair[0].row.bib) return []
    return pair
  }
  function correctPair(state,id,{reason,checked,version},when=new Date().toISOString()){
    const h=state.heats?.find(g=>g.id===id)
    const pair=pairPreview(state,id)
    if(!pair.length||version!==h.orders.length) throw Error('原单已变动或记录仍有决定，请撤回复核结果并重新核查两笔')
    reason=String(reason??'').trim()
    if(checked!==true||!reason||reason.length>80) throw Error('请填写 1–80 字的成对更正依据并勾选确认')
    const note='分道 '+id+' V'+version+' '+pair.map(p=>p.row.id).join('/')+' 成对更正 · '+reason
    if(note.length>120) throw Error('请缩短成对更正依据')
    const other=state.records.filter(r=>!pair.some(p=>p.row===r))
    // Test the entire final set before changing either row. No temporary bib.
    for(const {row,bib} of pair){
      const value={...row,bib}
      const duplicate=collision(other,value)
      if(duplicate) throw Error(duplicate)
      other.push(value)
    }
    for(const {row,bib} of pair){
      const before={...row}
      Object.assign(row,{bib,note})
      audit(state,'更正',before,row,note,when)
    }
  }
  function decide(state,id,action,{student='',reason='',fields}={},when=new Date().toISOString()) {
    const row=state.records.find(r=>r.id===id)
    if (!row) throw new Error('记录不存在')
    const before={...row}
    const result=match(row,state.plans)
    reason=String(reason).trim()
    if (reason.length>120) throw new Error('原因限 120 字')
    if (['关联','拒配'].includes(action) && row.state!=='pending') throw new Error('请先撤回复核结果')
    if ((action!=='关联'||result.kind==='conflict'||result.temporary||peers(state.records,row).length||historical(state,row).length) && !reason) throw new Error('请填写复核依据或操作原因')
    if (action==='关联') {
      const issue=orderIssue(state,row)
      if(issue) throw new Error(issue)
      if (!result.exact.some(c=>c.student.id===student)) throw new Error('请从三项均吻合的候选人中选择学员')
      Object.assign(row,{state:'linked',student,note:reason||'三项均吻合，人工确认'})
    } else if (action==='拒配') {
      Object.assign(row,{state:'rejected',student:'',note:reason})
    } else if (action==='更正' || action==='撤回') {
      if (action==='更正') {
        const {value,errors}=validate(fields)
        if (errors.length) throw new Error(errors.join('，'))
        if ([...FIELDS,'round'].every(key=>value[key]===row[key])) throw new Error('请至少修改一项内容')
        const duplicate=collision(state.records.filter(r=>r!==row),value)
        if (duplicate) throw new Error(duplicate)
        delete row.round
        Object.assign(row,value)
      } else if (row.state==='pending') throw new Error('该记录仍在复核中')
      Object.assign(row,{state:'pending',student:'',note:reason})
    } else throw new Error('未知操作')
    audit(state,action,before,row,row.note,when)
    return row
  }
  function trend(records,id,event) {
    const rows=ordered(records.filter(r=>r.state==='linked'&&r.student===id&&r.event===event)).reverse()
    const n=rows.length
    if (!n) return {rows,best:null,avg:null,delta:null}
    const scores=rows.map(r=>r.score)
    return {rows,best:Math.min(...scores),avg:scores.reduce((a,b)=>a+b,0)/n,
      delta:n>1?Number((scores[n-1]-scores[n-2]).toFixed(2)):null}
  }
  function toCSV(rows) {
    return '\uFEFF'+rows.map(row=>row.map(v=>{
      const s=String(v??'')
      return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
    }).join(',')).join('\r\n')
  }
  const values=r=>[r.date,r.time,r.venue,r.bib,r.event,r.score.toFixed(2)]
  const roundValues=r=>[...values(r),r.round??'']
  function exportRecords(records,plans=[]) {
    return toCSV([['记录号','数据类型',...ROUND_LABELS,'来源','状态','学员号','模拟学员','判定依据','复核备注','冲线单'],...records.map(r=>
      [r.id,r.synthetic?'合成示例':'本机导入',...roundValues(r),r.source,STATES[status(r,plans)],r.student,person(r.student)?.name,match(r,plans).reason,r.note,r.finish])])
  }
  function demo() {
    const state={records:[],log:[],seq:0}
    function seed(di,time,venue,bib,event,score,source,action,index,note) {
      const date=DATES[di]
      const when=date+'T'+time+':00+08:00'
      const row=add(state,[{date,time,venue,bib,event,score}],source,when,true)[0]
      if (action) decide(state,row.id,action,{student:PEOPLE[index]?.id,reason:note},when)
    }
    ;[8.42,8.25,8.34,8.10,8.03,7.97].forEach((score,i)=>seed(i,'16:36','A',17,50,score,'CSV 导入','关联',0))
    seed(4,'16:24','B',12,100,16.73,'手工录入','关联',6)
    seed(5,'16:32','B',12,100,16.54,'文本提取','关联',6)
    seed(5,'16:45','A',31,50,8.13,'截图识别','关联',2)
    seed(6,'16:04','A',23,100,15.87,'CSV 导入','关联',1)
    seed(6,'16:10','A',45,50,8.55,'截图识别','拒配',null,'现场名单中无此训练编号')
    seed(6,'16:15','B',15,50,8.44,'手工录入','关联',7)
    seed(6,'16:19','B',12,100,16.20,'文本提取','关联',6)
    seed(6,'16:22','A',26,100,15.62,'CSV 导入')
    seed(6,'16:26','B',36,50,8.32,'手工录入')
    seed(6,'16:33','B',99,50,8.15,'截图识别')
    seed(6,'16:38','A',23,100,14.52,'CSV 导入')
    seed(6,'16:42','A',17,50,7.86,'截图识别')
    for (const entry of state.log) entry.actor='合成示例'
    state.log.sort((a,b)=>Date.parse(b.when)-Date.parse(a.when))
    return state
  }
  const api={STORE_KEY,FIELDS,LABELS,ROUND_LABELS,EVENTS,VENUES,STATES,PEOPLE,DATES,SESSIONS,SAMPLE,person,identityFields,validate,match,status,stamp,signature,roundLabel,peers,minuteKey,ordered,preview,batchReview,historical,checkPhoto,add,decide,trend,toCSV,values,roundValues,exportRecords,demo}
  Object.assign(api,{collision,orderIssue,pairPreview,correctPair})
  if (typeof module==='object' && module.exports) module.exports=api
  else root.Sports=api
})(globalThis)
