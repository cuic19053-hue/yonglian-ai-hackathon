// No browser state, user data or live roster. Truth is supplied separately
// from each observed list and never provided to the alignment function.
import S from '../core.js'
import T from '../timing.js'
import O from '../order.js'
import assert from 'node:assert/strict'

const samples=[
  ['同长漏重','17 31 23 26 28','17 31 23 26 28','17 23 26 26 28'],
  ['原单查清','17 31 23 26 28','17 31 23 26 28','17 31 23 26 28'],
  ['外部秒表多报','41 36 18 9','41 36 18 9','41 99 36 18 9'],
  ['相邻换位','41 36 18 9','41 36 18 9','41 18 36 9'],
  ['同源错误反例','41 36 18 9','41 18 36 9','41 18 36 9'],
  ['只剩读数','17 31 23 26 28','? ? ? ? ?','17 23 26 26 28'],
  ['留出七人组','7 42 501 62 93 40 105','7 42 501 ? 93 40 105','7 501 62 93 40 105']
]
const results=samples.map(([name,truth,first,second])=>{
  const gold=truth.split(' ').map(Number)
  const s=S.demo()
  let h
  if(gold.length===4){
    const times=first.split(' ').map((x,i)=>[15.11,15.28,15.28,16.14][i]+' '+x).join('\n')
    h=T.transcribe(s,{date:'2026-12-11',time:'17:08',venue:'C',event:100,round:2,times})
  }else if(gold.length===5) h=O.demo(s)
  else{
    h=T.begin(s,{date:'2026-12-08',time:'16:27',venue:'B',event:200,round:3},true)
    for(const ms of [31740,31990,32180,32190,33110,33990,34040]) T.mark(h,ms)
  }
  const compare=vals=>{
    const correct=[],wrong=[],held=[]
    gold.forEach((bib,i)=>(!vals[i]?held:vals[i]===bib?correct:wrong).push(i+1))
    return {correct,wrong,held}
  }
  const naive=compare(second.split(' ').map(Number))
  const v=O.inspect(s,h,first,second)
  if(v.ready.length) O.commit(s,h.id,{first,second,mode:'send',checked:true,note:'模拟回放'})
  const proposed=h.marks.map(m=>s.records.find(r=>r.id===m.recordId))
  assert.ok(proposed.every(row=>!row||(row.state==='pending'&&!row.student)))
  const dual=compare(proposed.map(row=>row&&Number(row.bib.slice(2))))
  assert.deepEqual(dual.held,v.held)
  return {name,truth,first,second,total:gold.length,ms:h.marks.map(m=>m.ms),naive,dual,
    segments:v.segments.map(g=>g.label),onlyB:v.segments.filter(g=>!g.a.length).flatMap(g=>g.b),
    linked:proposed.filter(row=>row?.state==='linked').length}
})

const old=S.demo(),h=O.demo(old)
samples[0][3].split(' ').forEach((x,i)=>T.edit(h,i+1,x))
let error=''
try{T.submit(old,h.id)}catch(e){error=e.message}
assert.match(error,/重复/)
console.log(JSON.stringify({unit:'原始按次，数组为 1 起序号。onlyB 单列，不补造时间。全部合成。',legacy:{
  sample:samples[0][0],error,held:T.pending(old).length,transferred:h.marks.filter(m=>m.recordId).length
},results},null,2))
