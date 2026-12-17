/* Compare two independent finish sheets. The only matching key here is the bib. */
(function(root){
  'use strict'
  const S=typeof module==='object'?require('./core.js'):root.Sports
  const T=typeof module==='object'?require('./timing.js'):root.Timing
  const Lane=typeof module==='object'?require('./lane.js'):root.LaneCheck
  const cap=200
  const modes={file:'保存交接',send:'转入复核',release:'退回手工'}
  function parse(text,side){
    const raw=String(text??'').normalize('NFKC').trim()
    if(!raw) throw Error(side+' 单缺少记录。看不清的号码用 ? 占位')
    if(raw.length>4000||/^[,、]|[,、]$|[,、]\s*[,、]|\t *\t|\n *\n/.test(raw)) throw Error(side+' 单过长或有空列，请用 ? 表示未知位')
    const tokens=raw.split(/[\s,、]+/)
    if(tokens.length>cap) throw Error(side+' 单最多 '+cap+' 位，请保留原单分组人工核对')
    return tokens.map((v,i)=>{
      if(v==='?') return v
      const bib=S.identityFields({bib:v}).value.bib
      if(!bib) throw Error(side+' 单第 '+(i+1)+' 位无效，只接受 1–999 的匿名编号或 ?')
      return bib
    })
  }
  // A matched pair belongs to some longest common subsequence iff its best
  // prefix and suffix can meet the optimum. Its rank is then fixed. A sole
  // feasible pair at that rank occurs in EVERY optimum, without enumerating paths.
  function align(a,b){
    const n=a.length,m=b.length
    if(!n||!m||n>cap||m>cap) throw Error('两单各需 1–200 位')
    const table=()=>Array.from({length:n+1},()=>new Uint16Array(m+1))
    const left=table(),right=table()
    const hit=(i,j)=>a[i]!=='?'&&a[i]===b[j]
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      left[i+1][j+1]=hit(i,j)?left[i][j]+1:Math.max(left[i][j+1],left[i+1][j])
    }
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--){
      right[i][j]=hit(i,j)?right[i+1][j+1]+1:Math.max(right[i+1][j],right[i][j+1])
    }
    const length=left[n][m],ranks=Array.from({length},()=>[])
    const possible=a.map(()=>[])
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      if(hit(i,j)&&left[i][j]+1+right[i+1][j+1]===length){
        ranks[left[i][j]].push([i+1,j+1])
        possible[i].push(j+1)
      }
    }
    const fixed=ranks.filter(rank=>rank.length===1).map(rank=>rank[0])
    // A number can occur in every optimum even when its B position varies.
    const canSkip=a.map((_,i)=>left[i].some((prefix,j)=>prefix+right[i+1][j]===length))
    return {length,possible,fixed,canSkip,edits:n+m-2*length}
  }
  function range(prefix,positions){
    if(!positions.length) return prefix+' 无对应位'
    return prefix+' #'+positions[0]+(positions.length>1?'–#'+positions.at(-1):'')
  }
  const span=(x,y)=>Array.from({length:y-x-1},(_,i)=>x+i+1)
  function gaps(pairs,n,m){
    let i=0,j=0
    const out=[]
    for(const [x,y] of [...pairs,[n+1,m+1]]){
      const a=span(i,x),b=span(j,y)
      if(a.length||b.length) out.push({a,b,label:range('A',a)+' ↔ '+range('B',b)})
      i=x;j=y
    }
    return out
  }
  const repeated=(seq,x)=>seq.indexOf(x)!==seq.lastIndexOf(x)
  const canonical=value=>S.identityFields({bib:value}).value.bib
  const masked=(a,voids)=>a.map((x,i)=>voids.includes(i+1)?'?':x)
  const stable=(a,b,result)=>result.fixed.filter(([n])=>{
    const x=a[n-1]
    return !repeated(a,x)&&!repeated(b,x)
  }).map(([n])=>n)
  function inspect(state,h,first,second,lane){
    const a=parse(first,'A'),b=parse(second,'B')
    if(a.length!==h.marks.length) throw Error('A 单需逐位对应原始 '+h.marks.length+' 笔计时，当前 '+a.length+' 位。未知或划掉位填 ?，不可压缩顺序')
    const voids=h.marks.filter(m=>m.discard).map(m=>m.n)
    const input=masked(a,voids)
    const result=align(input,b)
    const guaranteed=new Map(result.fixed)
    const dual=stable(input,b,result)
    const check=lane?Lane.inspect(lane,a,voids):null
    const consensus=dual.filter(n=>!check?.rows[n-1].issue)
    const rows=h.marks.map((mark,i)=>{
      const x=a[i],n=i+1,j=guaranteed.get(n),possible=result.possible[i]
      let issue=''
      if(mark.discard) issue='已划掉，保留原序号'
      else if(x==='?') issue='A 旁记缺号，不能按位置补人'
      else if(!j) issue=possible.length?'等价对齐，可能落在 B '+possible.slice(0,4).map(k=>'#'+k).join('、')+(possible.length>4?' 等 '+possible.length+' 位':'')+(result.canSkip[i]?'，也可能跳过此位':''):'B 无稳定对应，查漏报或错序'
      else if(!dual.includes(n)) issue='同组编号重复，请核实原单'
      else if(mark.recordId&&state.records.find(r=>r.id===mark.recordId)?.bib!==x) issue='与已转记录号码不符，请查记录'
      else if(!mark.recordId&&mark.bib&&canonical(mark.bib)!==x) issue='与冲线单已有号码不同，先查原凭据'
      const value={...T.fieldsFor(h,mark),bib:x}
      if(!issue&&T.open(mark)) issue=S.collision(state.records,value)
      const candidate=x==='?'?'未见编号':S.STATES[S.match(value,state.plans).kind]
      const track=check?.rows[i],dualIssue=issue
      if(track?.issue&&!mark.discard) issue=[issue,track.issue].filter(Boolean).join('。')
      return {n,x,j,possible,issue,dualIssue,track,candidate,recordId:mark.recordId,open:T.open(mark),score:T.score(mark).toFixed(2)}
    })
    const pass=rows.filter(r=>!r.issue)
    const segments=gaps(pass.map(r=>[r.n,r.j]),a.length,b.length)
    for(const seg of segments){
      const reasons=seg.a.map(n=>rows[n-1].issue)
      if(!seg.a.length) reasons.push('仅 B 有报号，查漏按或多报，不能补造秒数')
      if(seg.b.some(j=>b[j-1]==='?')) reasons.push('B 有未知位')
      if(seg.b.some(j=>b[j-1]!=='?'&&repeated(b,b[j-1]))) reasons.push('B 有重号')
      const unique=[...new Set(reasons)]
      seg.reason=unique.slice(0,3).join('，')+(unique.length>3?'，其余原因见逐行对照':'')
      const aside=seg.a.map(n=>rows[n-1]).map(r=>'#'+r.n+' '+r.x+' '+r.score+'秒'+(r.recordId?' '+r.recordId:''))
      const bside=seg.b.map(j=>'#'+j+' '+b[j-1])
      const evidence=check?seg.a.map(n=>check.rows[n-1].source).join('、'):''
      seg.source=[aside.length?'A '+aside.join('、'):'',bside.length?'B '+bside.join('、'):'',evidence].filter(Boolean).join(' / ')
    }
    return {...result,a,b,voids,rows,segments,consensus,
      lane:check?.card,dualReady:rows.filter(r=>r.open&&!r.dualIssue).map(r=>r.n),
      ready:pass.filter(r=>r.open).map(r=>r.n),
      held:rows.filter(r=>r.open&&r.issue).map(r=>r.n)}
  }
  const active=h=>h.orders?.length&&h.orders.at(-1).mode!=='release'
  const original=h=>h.marks.map(m=>m.discard?'?':m.bib||'?').join(' ')
  function saved(state,h){
    const last=h.orders?.at(-1)
    if(!last) return null
    const v=inspect(state,h,last.a.join(' '),last.b.join(' '),last.lane)
    if(last.lane&&last.version!==(h.revisions?.length||0)){
      v.stale=true
      v.ready=[]
      v.held=v.rows.filter(r=>r.open).map(r=>r.n)
    }
    return v
  }
  // Always re-evaluate from current storage, never trust row numbers from the UI.
  function commit(state,id,{first,second,mode,note,checked,lane,laneVersion},when=new Date().toISOString()){
    const h=state.heats?.find(g=>g.id===id)
    if(!h||!Object.hasOwn(modes,mode)) throw Error('请选择原冲线组')
    note=String(note??'').trim()
    if(!note||note.length>120) throw Error('请填写 1–120 字的凭据来源或处理原因')
    if(mode!=='file'&&checked!==true) throw Error('请先核对两份独立原单并勾选确认')
    if(mode==='release'){
      if(!active(h)) throw Error('没有正在核对的双单')
      first=h.orders.at(-1).a.join(' ')
      second=h.orders.at(-1).b.join(' ')
      lane=h.orders.at(-1).lane
    }
    if(active(h)&&h.orders.at(-1).lane&&!lane) throw Error('本组已启用分道核验，需保留道次凭据')
    if(mode!=='release'&&lane&&h.revisions?.length&&laneVersion!==h.revisions.length)
      throw Error('分组已补正，请重新打开并核对分道凭据')
    const result=inspect(state,h,first,second,lane)
    const sent=mode==='send'?result.ready:[]
    if(mode==='send'&&!sent.length) throw Error('当前没有可转的对照位，请保留待核')
    if(sent.length){
      for(const n of sent){
        const m=h.marks[n-1]
        if(!m.bib) T.edit(h,n,result.a[n-1])
      }
      T.submit(state,id,when,sent)
    }
    const {a,b,voids,consensus}=result
    const item={a,b,voids,consensus,version:h.revisions?.length||0,sent,mode,note,when}
    if(result.lane) item.lane=result.lane
    ;(h.orders??=[]).push(item)
    return item
  }
  function demo(state){
    const h=T.begin(state,{date:S.DATES.at(-1),time:'16:48',venue:'A',event:'50',round:1},true)
    for(const ms of [7860,8050,8140,8350,8720]) T.mark(h,ms)
    return h
  }
  function validate(h){
    const check=ok=>{if(!ok) throw Error('存档校验未通过，双单核对来源或转入记录不一致')}
    check(Array.isArray(h.orders)&&h.orders.length>0)
    const moved=new Set()
    for(const [i,o] of h.orders.entries()){
      check(o&&typeof o==='object'&&Object.keys(o).every(k=>['a','b','voids','sent','version','mode','note','when','consensus','lane'].includes(k)))
      check(typeof o.note==='string'&&o.note.trim()&&o.note.length<=120&&typeof o.when==='string'&&Number.isFinite(Date.parse(o.when)))
      check(typeof o.mode==='string'&&Object.hasOwn(modes,o.mode)&&Number.isInteger(o.version)&&o.version>=0&&o.version<=(h.revisions?.length||0))
      for(const seq of [o.a,o.b])check(Array.isArray(seq)&&seq.length&&seq.length<=cap&&seq.every(v=>typeof v==='string'&&(v==='?'||/^T-(?!000)\d{3}$/.test(v))))
      check(o.a.length===h.marks.length)
      for(const list of [o.sent,o.voids,o.consensus]) check(Array.isArray(list)&&list.every((v,k)=>Number.isInteger(v)&&v>(list[k-1]||0)&&v<=o.a.length))
      check((o.mode==='send')===!!o.sent.length)
      if(o.mode==='release')check(i>0&&h.orders[i-1].mode!=='release'&&['a','b'].every(k=>o[k].join()===h.orders[i-1][k].join()))
      const a=masked(o.a,o.voids)
      const prev=h.orders[i-1]
      if(prev?.lane&&prev.mode!=='release') check(o.lane)
      let permitted=stable(a,o.b,align(a,o.b))
      if(o.lane!==undefined){
        check(o.lane&&typeof o.lane==='object'&&Object.keys(o.lane).length===2)
        const result=Lane.inspect(o.lane,o.a,o.voids)
        check(o.lane.grid===result.card.grid&&o.lane.finish===result.card.finish)
        permitted=permitted.filter(n=>!result.rows[n-1].issue)
      }
      if(o.mode==='release') check(['grid','finish'].every(k=>prev.lane?.[k]===o.lane?.[k]))
      check(o.consensus.join()===permitted.join())
      for(const n of o.sent){
        const m=h.marks[n-1],x=a[n-1]
        check(!moved.has(n)&&o.consensus.includes(n)&&m.recordId&&canonical(m.bib)===x&&(m.version||0)===o.version)
        moved.add(n)
      }
    }
  }
  const api={align,parse,inspect,commit,active,original,saved,demo,validate,modes}
  if(typeof module==='object') module.exports=api
  else root.FinishOrder=api
})(globalThis)
