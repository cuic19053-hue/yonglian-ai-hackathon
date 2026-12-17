// Hand-written attendance keys and finish slips, independent of match() output.
// "ops" counts recorded review decisions, not taps or keystrokes.
import S from '../core.js'
import { pathToFileURL } from 'node:url'
const A='2026-12-15', B='2026-12-11'
export const slips = [
  // Date, time, venue, raw bib, distance, seconds, round, intended person / outcome, corrected bib
  [
    [A,'16:42','A',17,50,7.86,1,'YL2601'],
    [A,'16:42','A',17,50,7.61,2,'YL2601'],
    [A,'16:38','A',23,100,14.52,1,'YL2605'],
    [A,'16:33','B',99,50,8.15,1,'YL2608',15],
    [A,'16:58','A',31,50,7.92,null,'YL2603'],
    [A,'16:58','A',31,50,7.92,null,'duplicate'],
    [A,'16:38','A',23,50,8.81,1,'pending'],
    [A,'16:50','B',99,50,8.29,null,'rejected'],
    [A,'16:42','A',17,100,15.27,1,'YL2601'],
  ],
  [
    [B,'17:02','C',41,100,15.35,3,'YL2611'],
    [B,'17:02','C',41,100,15.35,2,'YL2611'],
    [B,'17:02','C',41,100,15.10,1,'YL2611'],
    [B,'17:02','C',41,100,15.36,1,'duplicate'],
    [B,'16:30','A',23,200,31.2,2,'YL2602'],
    [B,'17:00','A',23,200,32.75,1,'YL2605'],
    [B,'17:00','B',12,50,9.45,null,'rejected'],
    [B,'17:15','C',91,400,75.4,null,'YL2610',9],
    [B,'16:45','A',23,50,7.6,null,'pending']
  ]
]
export function replay(group,api=S) {
  const state={records:[],log:[],seq:0}
  const stats={correct:0,wrong:0,missed:0,pending:0,rejected:0,blocked:0,unexpected:0,ops:[]}
  const initial={ready:0,conflict:0,missing:0}
  for(const [date,time,venue,bib,event,score,round,target,fix] of group) {
    const fields={date,time,venue,bib,event,score,round}
    let r
    try { [r]=api.add(state,[fields],round?'手工录入':'截图识别',undefined,true) }
    catch(e) {
      if(!/重复/.test(e.message)) throw e
      if(target==='duplicate') stats.blocked++
      else stats.missed++
      stats.ops.push(null)
      continue
    }
    initial[api.match(r).kind]++
    if(r.state!=='pending'||r.student) throw Error('Unexpected assignment')
    const start=state.log.length
    if(fix) api.decide(state,r.id,'更正',{fields:{...fields,bib:fix},reason:'合成纸质发码单核对'})
    if(target==='rejected') api.decide(state,r.id,'拒配',{reason:'无当堂编号凭据'})
    else if(target==='duplicate') stats.unexpected++
    else if(target!=='pending'){
      const chosen=api.match(r).exact.find(c=>c.student.id===target)
      if(chosen) api.decide(state,r.id,'关联',{student:chosen.student.id,reason:'合成点名表及轮次卡逐项核实'})
    }
    stats.ops.push(state.log.length-start)
    if(r.state==='linked') stats[r.student===target?'correct':'wrong']++
    else if(r.state==='pending') stats.pending++
    else stats.rejected++
  }
  return {stats,initial}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  for(const group of slips) console.log(JSON.stringify(replay(group)))
