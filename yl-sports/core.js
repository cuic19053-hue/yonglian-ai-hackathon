/* Pure domain logic, shared by the offline page and node --test. */
(function (root) {
  'use strict'
  const STORE_KEY = 'yl-sports:review:v1'
  const FIELDS = ['date','time','venue','bib','event','score']
  const LABELS = ['日期','时间','场地','训练编号','项目','成绩']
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
  function validate(input) {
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
    const event = clean(input.event).replace(/(?:米|m)(?:短跑|跑)?$/i,'').trim()
    if (!EVENTS.includes(event)) errors.push('项目限 50、100、200、400 米')
    const raw = clean(input.score).replace(/[秒s]$/i,'').trim()
    const score = Number(raw)
    if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(raw) || score<=0 || score>600) errors.push('成绩需大于 0 且不超过 600 秒，最多两位小数')
    return {value:{date,time,venue,bib,event,score},errors}
  }
  function match(r) {
    const candidates = SESSIONS.flatMap(group=>group.members.map(student=>{
      const checks = [DATES.includes(r.date) && r.time>=group.start && r.time<group.end, r.venue===group.venue, r.bib===student.bib]
      return {student,group,checks,hits:checks.filter(Boolean).length}
    })).sort((a,b)=>b.hits-a.hits || Number(b.checks[2])-Number(a.checks[2]))
    const exact = candidates.filter(c=>c.hits===3)
    const kind = exact.length>1 ? 'conflict' : exact.length===1 ? 'ready' : 'missing'
    const closest = candidates.find(c=>c.checks[2])
    const reason = kind==='missing' ? (!closest ? '课表中没有此训练编号' :
      !DATES.includes(r.date) ? '该日期没有排课' : !candidates.some(c=>c.checks[1] && c.checks[2]) ? '编号与上课场地不符' : '训练时间不在对应课时内')
      : kind==='conflict' ? '同一时段有多位学员使用此编号' : '时间、场地和训练编号均吻合'
    return {kind,exact,closest,reason}
  }
  const status = r=>r.state==='pending'?match(r).kind:r.state
  const stamp = r=>r.date+' '+r.time
  const signature = r=>[stamp(r),r.venue,r.bib,r.event].join('|')
  const ordered = data=>[...data].sort((a,b)=>stamp(b).localeCompare(stamp(a))||b.id.localeCompare(a.id))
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
    const tokens = rest.replace(/训练编号|训练日期|训练时间|编号|日期|时间|场地|项目|距离|成绩|用时|短跑|区|[|,;、:]/g,' ').trim().split(/\s+/).filter(Boolean)
    for (const key of FIELDS) if (!fields[key]) fields[key]=tokens.shift()
    if (tokens.length) throw new Error('有多余内容，请每行只保留一条成绩的六个字段')
    return fields
  }
  function preview(text,records=[],csv=false) {
    const lines = text.replace(/^\uFEFF/,'').split(/\r\n?|\n/).map((v,i)=>({raw:v.trim(),line:i+1})).filter(x=>x.raw)
    if (!lines.length) throw new Error('请先输入成绩')
    if (lines.length>201 || text.length>200000) throw new Error('每次最多 200 条，文件不超过 200 KB')
    let order = [0,1,2,3,4,5]
    const header = splitCSV(lines[0].raw).map(v=>clean(v).toLowerCase())
    if (header.some(cell=>ALIASES.some(names=>names.includes(cell)))) {
      order = ALIASES.map(names=>header.findIndex(x=>names.includes(x)))
      if (order.includes(-1) || header.length!==6) throw new Error('请按模板保留日期、时间、场地、训练编号、项目、成绩六列表头')
      lines.shift()
      csv=true
    }
    if (!lines.length) throw new Error('表头下还没有成绩')
    if (lines.length>200) throw new Error('每次最多 200 条')
    const keys = new Set(records.map(signature))
    return lines.map(({raw,line})=>{
      try {
        let fields
        if (csv || raw.includes('\t') || raw.includes('"')) {
          const cells=splitCSV(raw)
          if (cells.length!==6) throw new Error('应有 6 列，请检查分隔符')
          fields = Object.fromEntries(FIELDS.map((k,i)=>[k,cells[order[i]]]))
        } else fields=parseLine(raw)
        const {value,errors} = validate(fields)
        if (!errors.length) {
          const key = signature(value)
          if (keys.has(key)) errors.push('同一分钟、场地、编号和项目已存在')
          else keys.add(key)
        }
        return {line,raw,value,errors}
      } catch(e) { return {line,raw,errors:[e.message]} }
    })
  }
  function audit(state,action,before,after,reason,when) {
    state.log.unshift({action,before:before?{...before}:null,after:{...after},reason,when,actor:'本机教练'})
  }
  function add(state,inputs,source,when=new Date().toISOString(),synthetic=false) {
    if (!inputs.length || inputs.length>200) throw new Error('每次需导入 1 至 200 条')
    const seen=new Set(state.records.map(signature))
    const batch=inputs.map(input=>{
      const {value,errors}=validate(input)
      if (errors.length) throw new Error(errors.join('，'))
      if (seen.has(signature(value))) throw new Error('存在重复记录，请检查时间、场地、编号和项目')
      seen.add(signature(value))
      return value
    })
    const rows=batch.map(value=>{
      const row={...value,id:'R'+String(++state.seq).padStart(5,'0'),source,synthetic,state:'pending',student:'',note:''}
      audit(state,'导入',null,row,source,when)
      return row
    })
    state.records.unshift(...rows)
    return rows
  }
  function decide(state,id,action,{student='',reason='',fields}={},when=new Date().toISOString()) {
    const row=state.records.find(r=>r.id===id)
    if (!row) throw new Error('记录不存在')
    const before={...row}
    const result=match(row)
    reason=String(reason).trim()
    if (reason.length>120) throw new Error('原因限 120 字')
    if (['关联','拒配'].includes(action) && row.state!=='pending') throw new Error('请先撤回复核结果')
    if ((action!=='关联'||result.kind==='conflict') && !reason) throw new Error('请填写复核依据或操作原因')
    if (action==='关联') {
      if (!result.exact.some(c=>c.student.id===student)) throw new Error('请从三项均吻合的候选人中选择学员')
      Object.assign(row,{state:'linked',student,note:reason||'三项均吻合，人工确认'})
    } else if (action==='拒配') {
      Object.assign(row,{state:'rejected',student:'',note:reason})
    } else if (action==='更正' || action==='撤回') {
      if (action==='更正') {
        const {value,errors}=validate(fields)
        if (errors.length) throw new Error(errors.join('，'))
        if (FIELDS.every(key=>value[key]===row[key])) throw new Error('请至少修改一项内容')
        if (state.records.some(r=>r!==row&&signature(value)===signature(r))) throw new Error('更正后与已有记录重复')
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
  function exportRecords(records) {
    return toCSV([['记录号','数据类型',...LABELS,'来源','状态','学员号','模拟学员','判定依据','复核备注'],...records.map(r=>
      [r.id,r.synthetic?'合成示例':'本机导入',...values(r),r.source,STATES[status(r)],r.student,person(r.student)?.name,match(r).reason,r.note])])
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
  const api={STORE_KEY,FIELDS,LABELS,EVENTS,VENUES,STATES,PEOPLE,DATES,SESSIONS,SAMPLE,person,validate,match,status,stamp,signature,ordered,preview,add,decide,trend,toCSV,values,exportRecords,demo}
  if (typeof module==='object' && module.exports) module.exports=api
  else root.Sports=api
})(globalThis)
