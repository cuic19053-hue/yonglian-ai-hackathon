// Synthetic inputs only. The expected finish order is hidden from both paths.
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import S from '../core.js'
import T from '../timing.js'
import O from '../order.js'

const a={
  fields:{date:'2026-12-15',time:'16:49',venue:'A',event:'50',round:1},
  ms:[7860,8050,8440,8720],truth:[17,31,26,28],
  first:'17 26 31 28',second:'17 26 31 28',
  grid:'1=031 2=028 3=017 4=026',finish:'3 1 4 2'
}
const clean={...a,first:'17 31 26 28',second:'17 31 26 28'}
const cases=[
  {...a,name:'不同秒数，两单同错'},
  {...clean,name:'查清后修正两单'},
  {name:'首轮同秒反例',fields:{date:'2026-12-11',time:'17:08',venue:'C',event:'100',round:2},
    ms:[15110,15280,15280,16140],truth:[41,36,18,9],
    first:'41 18 36 9',second:'41 18 36 9',grid:'1=9 2=18 3=36 4=41',finish:'4 3 2 1'},
  {...clean,name:'终点漏记一位',finish:'3 ? 4 2'},
  {...clean,name:'终点重复一道',finish:'3 1 1 2'},
  {...clean,name:'报号换位仍留核',second:a.second},
  {name:'留出五人组，三个号码轮转',fields:{date:'2026-12-08',time:'16:27',venue:'B',event:'200',round:3},
    ms:[31810,32100,32160,32990,33870],truth:[105,42,7,501,93],
    first:'105 501 42 7 93',second:'105 501 42 7 93',grid:'1=007 2=093 4=501 5=042 7=105',finish:'7 5 1 4 2'},
  {...a,name:'反例，终点卡也记反',finish:'3 4 1 2'},
  {...clean,name:'反例，只有终点卡记反',finish:'3 4 1 2'}
]
function run(input,withCard){
  const state=S.demo(),h=T.begin(state,input.fields,true)
  const {first,second,grid,finish}=input
  input.ms.forEach(ms=>T.mark(h,ms))
  const lane=withCard?{grid,finish}:undefined
  const result=O.inspect(state,h,first,second,lane)
  if(result.ready.length) O.commit(state,h.id,{mode:'send',first,second,lane,checked:true,note:'合成真值对照'})
  const correct=[],wrong=[],held=[],differentTime=[],suggested=[]
  h.marks.forEach((m,i)=>{
    const r=state.records.find(row=>row.id===m.recordId)
    if(!r){ held.push(i+1); suggested.push(null); return }
    assert.equal(r.state,'pending')
    assert.equal(r.student,'')
    const bib=Number(r.bib.slice(2))
    suggested.push(bib)
    if(bib===input.truth[i]) correct.push(i+1)
    else {
      wrong.push(i+1)
      if(input.ms[input.truth.indexOf(bib)]!==m.ms) differentTime.push(i+1)
    }
  })
  assert.deepEqual(held,result.held)
  assert.equal(correct.length+wrong.length+held.length,input.truth.length)
  return {suggested,correct,wrong,held,differentTime}
}
const results=cases.map(input=>({input,dual:run(input,false),lane:run(input,true)}))
assert.deepEqual(results[0].dual.wrong,[2,3])
assert.deepEqual(results[0].lane.held,[2,3])
assert.deepEqual(results[2].dual.differentTime,[])
assert.deepEqual(results[6].lane.correct,[1,5])
assert.deepEqual(results[7].lane.wrong,[2,3])
const raw=JSON.stringify({unit:'合成按次。数组为原始按次，从 1 开始。suggested 是实际转入的编号，null 留核。differentTime 指该号对应的时间与真值时间不同。没有自动关联学员。',results},null,2)+'\n'
if(process.argv.includes('--save')) writeFileSync(new URL('./lane/results.json',import.meta.url),raw)
process.stdout.write(raw)
