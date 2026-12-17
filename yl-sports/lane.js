/* A start card maps lane -> bib. A separate observer names a lane for each
   stopwatch press. Never generate either card from the two bib sequences. */
(function(root){
  'use strict'
  const S=typeof module==='object'?require('./core.js'):root.Sports
  const T=typeof module==='object'?require('./timing.js'):root.Timing
  function tokens(value,label){
    const raw=String(value??'').normalize('NFKC').trim()
    if(!raw) throw Error('请填写'+label+'，未看清的位置用 ? 保留')
    if(raw.length>1800||/^[,、]|[,、]$|[,、]\s*[,、]|\n\s*\n|\t *\t/.test(raw)) throw Error(label+'过长或有空列，请填 ? 占位')
    return raw.split(/[\s,、]+/)
  }
  function inspect(card,a,voids=[]){
    const map=new Map(),bibLanes=new Map()
    for(const entry of tokens(card.grid,'起跑分道表')){
      const rule=entry.match(/^([1-9]|1[0-2])=(.+)$/)
      if(!rule) throw Error('起跑表请写 道次=编号，例如 1=031 2=028，支持第 1–12 道')
      const lane=Number(rule[1]),bib=rule[2]==='?'?'?':S.identityFields({bib:rule[2]}).value.bib
      if(!bib) throw Error('第 '+lane+' 道编号无效，请核对 1–999 或填 ?')
      if(map.has(lane)) throw Error('第 '+lane+' 道出现两次，请核实起跑表')
      map.set(lane,bib)
      if(bib!=='?') bibLanes.set(bib,(bibLanes.get(bib)||[]).concat(lane))
    }
    const finish=tokens(card.finish,'终点道次')
    if(finish.length!==a.length) throw Error('终点道次需逐笔对应 '+a.length+' 次按表，当前 '+finish.length+' 位。漏记填 ?，不可顺移')
    const positions=new Map()
    finish.forEach((lane,i)=>{
      if(lane==='?') return
      if(!/^(?:[1-9]|1[0-2])$/.test(lane)) throw Error('终点 #'+(i+1)+' 请填 1–12 的道次或 ?')
      if(!voids.includes(i+1)) positions.set(lane,(positions.get(lane)||[]).concat(i+1))
    })
    const rows=finish.map((lane,i)=>{
      const bib=map.get(Number(lane))||'?'
      let issue=''
      if(voids.includes(i+1)) issue='已划掉，保留按次'
      else if(lane==='?') issue='终点道次不明，查对应按次'
      else if(positions.get(lane).length>1) issue='同一道重复冲线，查 #'+positions.get(lane).join('、#')
      else if(bib==='?') issue='起跑表缺第 '+lane+' 道编号'
      else if(bibLanes.get(bib).length>1) issue='起跑表同号，查第 '+bibLanes.get(bib).join('、')+' 道'
      else if(a[i]==='?') issue='旁记未知，不能按分道补号'
      else if(a[i]!==bib) issue='道次与旁记不符，查起跑表和终点原卡'
      return {lane,bib,issue,source:'#'+(i+1)+' '+(lane==='?'?'道次未知':lane+' 道')+' → '+bib}
    })
    const grid=[...map].sort(([x],[y])=>x-y).map(([n,bib])=>n+'='+(bib==='?'?'?':bib.slice(2))).join(' ')
    return {card:{grid,finish:finish.join(' ')},rows}
  }
  function demo(state){
    const fields={date:S.DATES.at(-1),time:'16:49',venue:'A',event:'50',round:1}
    // Keep repeated drills separate. Never change the round of an existing heat.
    const rounds=new Set((state.heats||[]).filter(h=>h.synthetic&&h.date===fields.date&&h.time===fields.time&&h.venue===fields.venue&&h.event===fields.event).map(h=>h.round))
    while(rounds.has(fields.round)) fields.round++
    const h=T.begin(state,fields,true)
    for(const ms of [7860,8050,8440,8720]) T.mark(h,ms)
    return h
  }
  const api={inspect,demo}
  if(typeof module==='object') module.exports=api
  else root.LaneCheck=api
})(globalThis)
