import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rules,toolkit} from './field-models.mjs'

const k=toolkit()
function run(n,patch={}){
  const r=rules[n-1]
  assert.equal(r.no,String(n).padStart(2,'0'))
  const v=Object.fromEntries(r.fields.map(([key,,sample])=>[key,sample]))
  let advice
  const [head,rows,why,warn]=r.run(k.read(r,{...v,...patch}),k,s=>{advice=s})
  assert(advice?.length&&!/NaN|undefined|Infinity/.test(advice),r.name)
  assert.equal(typeof warn,'boolean')
  assert(why.length&&rows.length)
  assert.equal(new Set(rows.map(([name])=>name)).size,rows.length)
  return {head,rows:Object.fromEntries(rows),why,warn,advice}
}
const expectations=[
  ['版本不一致，暂停核销','未签需求 60 袋'],
  ['待追 12 筐，待隔离 5 筐','待追 0 筐，待隔离 0 筐'],
  ['本品毛利 -771.60 元','本品毛利 26.40 元'],
  ['可补 2 / 3 岗','可补 3 / 3 岗'],
  ['承诺缺口 1 斤','承诺后余 0 斤'],
  ['不能整组入座','可整组入座'],
  ['至少盘盈 2 只','盘点在待签区间内'],
  ['唯一候选 1 / 3 条','唯一候选 3 / 3 条'],
  ['逾期 10 分钟','刚好到期'],
  ['逐店四舍五入少分 1 分','逐店四舍五入无尾差'],
  ['租金待收 100.00 元','本期租金结清'],
  ['高峰缺 3 件','高峰余 2 件'],
  ['结算金额相符','少收待查 60.00 元'],
  ['预计超时 10 分钟','返程后余 5 分钟'],
  ['3 轮，合计 70 分钟','6 轮，合计 145 分钟'],
  ['共同可用 31 天','共同可用 59 天'],
  ['准时 3 / 3 单','准时 2 / 3 单'],
  ['涉及复核 1080.00 元','涉及复核 1080.00 元'],
  ['需调整保护区','仅平移无解']
]
assert.equal(rules.length,expectations.length)
rules.forEach((rule,j)=>test(rule.no+' 初始值、对照和缺项',()=>{
  const a=run(j+1),b=run(j+1,rule.change)
  assert.deepEqual([a.head,b.head],expectations[j])
  assert.notDeepEqual(a.rows,b.rows)
  for(const [key] of rule.fields){
    for(const bad of ['','  ',null,[],{},'a'.repeat(601)])assert.throws(()=>run(j+1,{[key]:bad}),/请检查/)
  }
}))

// Independent numeric checks on the new decision cues. Keep the existing JSON result shape.
const checks=[
  [{stockRev:3,picked:120,sent:114},'拦下 6 袋，已超发 14 袋'],
  [{},'去向 2 的 10 筐，占在外未回量的 83.3%'],
  [{window:20},'保本箱价最高 42.21 元'],
  [{slots:'AA,AA,-'},'1 岗无候选，另 1 岗与其他岗位争用人选'],
  [{},'20、12、9 斤'],
  [{},'2 席因同行组不能拆分'],
  [{count:35},'实到 2 只、未到 2 只'],
  [{video:'8000',delay:0},'1 条无候选，2 条有冲突'],
  [{pauses:'15-45,30-50,130-160'},'第 135 分钟'],
  [{fee:2},'店 3 减 1 分'],
  [{start:'2027-12-30',free:4},'2028-01-03，首月用掉 2 天免租，跨月剩余 2 天'],
  [{events:'10-20/9,15-22/9,40-60/10',gap:2},'累计缺货 36 分钟'],
  [{paid:3700},'再扣一次跨期退款'],
  [{},'最多可停留 60 分钟'],
  [{limit:68},'需 3 位老师和 36 套工具'],
  [{needed:31},'最晚起租日为 2027-03-01，可选 1 个起租日'],
  [{arrivals:'3/20,10/20'},'超过截止 2 分钟'],
  [{},'超量 1 件，仅 1 件参与单价复核'],
  [{margin:24},'上限为 20 像素。当前要求高出 4 像素']
]
assert.equal(checks.length,rules.length)
checks.forEach(([patch,expected],j)=>test(rules[j].no+' 复核提示 · '+expected,()=>{
  const {advice}=run(j+1,patch)
  assert(advice.includes(expected),advice)
}))

test('01 未签需求分段互斥，超发及超签拦截',()=>{
  assert.deepEqual(run(1,{stockRev:3}).rows,{待补:'15 袋',已拣待发:'20 袋',在途未签:'25 袋',已签:'40 袋'})
  assert.throws(()=>run(1,{stockRev:3,signed:66}))
  assert.match(run(1,{stockRev:3,picked:110}).head,/超拣 10/)
})
test('02 分去向校验，多回一筐不能抵另一处的缺口',()=>{
  assert.throws(()=>run(2,{back:'33,7,10'}))
  assert.throws(()=>run(2,{hold:41}))
  assert.throws(()=>run(2,{back:'3,2'}))
})
test('03 非均分批次、尾组、跨组余量不能冲抵',()=>{
  const result=run(3,{count:3,loads:'3,3,3',window:2,net:10,cost:15,sales:30})
  assert.equal(result.head,'本品毛利 0.00 元')
  assert.equal(result.rows['整月合购下限'],'1 箱')
  assert.throws(()=>run(3,{count:2,loads:'1,2,3'}))
})
test('04 需改派已匹配人选时仍找齐可行岗，重复代号不增加人数',()=>{
  const p=run(4,{slots:'A B,A,C C'})
  assert.deepEqual(Object.values(p.rows),['B','A','C'])
  assert.equal(run(4,{slots:'a,A',out:'a'}).head,'可补 0 / 2 岗')
  assert.equal(run(4,{slots:'A,-'}).head,'可补 1 / 2 岗')
})
test('05 不足整斤的损耗进一，零库存不承诺',()=>{
  assert.equal(run(5,{stock:1,rate:1,reserve:0}).rows['可承诺'],'0 斤')
  assert.equal(run(5,{stock:0}).rows['缺口'],'42 斤')
  assert.throws(()=>run(5,{rate:101}))
})
test('06 两车边界与整组分配，和所有分组枚举比对',()=>{
  for(let a=0;a<=12;a++)for(let b=0;b<=12;b++){
    const groups=[4,2,3,2],assigned=Array.from({length:16},(_,m)=>groups.reduce((s,x,j)=>s+((m>>j)&1)*x,0))
    assert.equal(run(6,{sizes:groups.join(','),a,b}).warn,!assigned.some(p=>p<=a&&11-p<=b))
  }
})
test('07 待签上下限，退回数不可超过领出',()=>{
  assert.equal(run(7,{count:32}).head,'至少盘亏 1 只')
  for(const count of [33,37])assert(!run(7,{count}).warn)
  assert.throws(()=>run(7,{pending:16}))
})
test('08 校时后成负数、多人抢一个计时点、重复视频读数',()=>{
  assert.throws(()=>run(8,{video:'1'}))
  assert.equal(run(8,{manual:'1,1',video:'51',tol:0}).head,'唯一候选 0 / 2 条')
  assert.equal(run(8,{manual:'1',video:'51,51',tol:0}).head,'唯一候选 0 / 1 条')
})
test('09 裁到当前时刻，处理嵌套、相接、乱序和重复',()=>{
  assert.equal(run(9,{pauses:'130-160,0-10,5-6,10-20,0-10,200-221'}).rows['有效暂停'],'30 分钟')
  assert.throws(()=>run(9,{pauses:'10-5'}))
})
test('10 整数分守恒，包括大数和零权重门店',()=>{
  assert.throws(()=>run(10,{weights:'0,0'}))
  for(const weights of ['1,1,1','1,0,1','9007199254740991,9007199254740990,4']){
    for(const fee of [0,1,2,10000,999999999999]){
      const amounts=Object.values(run(10,{weights,fee}).rows).map(s=>Math.round(parseFloat(s)*100))
      assert.equal(amounts.reduce((a,b)=>a+b),fee)
      if(weights==='1,0,1')assert.equal(amounts[1],0)
    }
  }
})
test('11 闰日、自然月末和分级取整，押金不得超到账',()=>{
  assert.throws(()=>run(11,{start:'2027-02-29'}))
  assert.throws(()=>run(11,{deposit:430001}))
  assert.equal(run(11,{start:'2028-02-29',monthly:290015,free:0}).rows['租金应收'],'100.01 元')
})
test('12 整备期占用，既有借出与送修排除',()=>{
  const events='540-660/5,660-720/6'
  assert.equal(run(12,{events,gap:1}).head,'高峰缺 3 件')
  assert.equal(run(12,{events,out:2}).head,'高峰余 0 件')
  assert.throws(()=>run(12,{out:9}))
})
test('13 退款可使净到账为负，本期票超退拦截',()=>{
  assert.equal(run(13,{before:18000,paid:-2300}).warn,false)
  assert.throws(()=>run(13,{same:18001}))
})
test('14 返程刚好压线和零排队仍超时',()=>{
  assert.equal(run(14,{budget:100}).rows['允许排队'],'8 分钟')
  assert(run(14,{queue:0}).warn)
})
test('15 人手缺失、工具不足、末轮不加换场',()=>{
  assert.equal(run(15,{staff:0}).head,'无可用轮次')
  assert.equal(run(15,{kits:1,people:1}).head,'1 轮，合计 20 分钟')
})
test('16 待核、无交集与端点同日',()=>{
  assert.match(run(16,{periods:'?,?'}).head,/资料待核/)
  assert.equal(run(16,{periods:'2026-01-01/2026-01-05,2026-01-05/2026-01-06'}).head,'共同可用 1 天')
  assert.equal(run(16,{periods:'2026-01-01/2026-01-03,2026-01-05/2026-01-06'}).head,'共同可用 0 天')
})
test('17 与独立逐分钟枚举比对，人员及库存不可重复占用',()=>{
  assert.equal(run(17,{stock:10}).head,'总量还差 10 袋')
  assert.equal(run(17,{jobs:'1/1/-3'}).rows['当前共迟'],'4 分钟')
  // All start times up to last arrival plus the serial makespan, including voluntary idling.
  const jobs=[[2,2,3],[2,1,2],[1,2,4]]
  for(const staff of [1,2])for(const stock of [1,2,3])for(const eta of [1,3,4]){
    const supply=t=>stock+(t>=1?1:0)+(t>=eta?3:0)
    let optimum=Infinity
    for(let i=0;i<=9;i++)for(let j=0;j<=9;j++)for(let l=0;l<=9;l++){
      const start=[i,j,l],end=start.map((a,n)=>a+jobs[n][1])
      if(start.some(t=>start.filter((s,k)=>s<=t&&t<end[k]).length>staff||
        start.reduce((v,s,k)=>v+(s<=t?jobs[k][0]:0),0)>supply(t)))continue
      const late=end.map((b,n)=>Math.max(0,b-jobs[n][2]))
      optimum=Math.min(optimum,late.filter(Boolean).length*10000+late.reduce((s,x)=>s+x)*100+Math.max(...end))
    }
    const p=run(17,{staff,stock,arrivals:'1/1,'+eta+'/3',jobs:jobs.map(j=>j.join('/')).join(',')})
    const paths=Object.entries(p.rows).slice(2).map(([id,line])=>{
      const [a,b]=line.match(/\d+/g).map(Number)
      return {a,b,who:id.at(-1),job:jobs[Number(id.match(/\d+/)[0])-1]}
    })
    assert.equal(new Set(paths.map(p=>p.job)).size,jobs.length)
    for(const line of paths){
      assert.equal(line.b-line.a,line.job[1])
      assert.equal(paths.filter(x=>x.who===line.who&&x.a<=line.a&&line.a<x.b).length,1)
      assert(paths.filter(x=>x.a<=line.a).reduce((n,p)=>n+p.job[0],0)<=supply(line.a))
    }
    const score=(3-Number(p.head.match(/\d+/)[0]))*10000+parseInt(p.rows['当前共迟'])*100+Math.max(...paths.map(p=>p.b))
    assert.equal(score,optimum)
  }
})
test('18 质保与超量不双计，各分项始终合计到结算原金额',()=>{
  for(let warranty=0;warranty<=3;warranty++)for(let allowed=0;allowed<=4;allowed++){
    const {rows}=run(18,{warranty,allowed})
    assert.equal(Object.values(rows).reduce((s,v)=>s+parseFloat(v),0),1560)
    if(warranty===3)assert.equal(rows['余件超价'],'0.00 元')
  }
})
test('19 留白压线、无解、倒置外框',()=>{
  assert.equal(run(19,{margin:20}).rows['垂直'],'向上 20 px')
  assert.equal(run(19,{margin:24}).rows['高度不足'],'8 px')
  assert.throws(()=>run(19,{x:1400}))
})
