/* The same deterministic engine runs from file:// and in Node's test runner. */
(function (root) {
'use strict'
const grades = ['小学低段（1–3 年级）','小学高段（4–6 年级）','初中','高中']
const themes = ['农耕实践','自然观察','非遗手作','科学探索']
const weathers = ['晴天','阴天','雨天']
const ids = ['craft','farm','play','pet','cabin','water']
const groupNames = 'ABCDEF'
const clock = t => String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
function minutes(s) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return NaN
  return Number(s.slice(0,2))*60 + Number(s.slice(-2))
}
const site = (id,name,room,capacity,open,close,cost,duration,rain,minGrade,topics,title,task,materials,check) =>
  ({id,name,room,capacity,open,close,cost,duration,rain,minGrade,topics,title,task,materials,check,enabled:true})
function examples() {
  return {
    input:{ grade:1, count:72, budget:100, start:'09:00', duration:180, weather:0, topics:[0,1], inspiration:'auto', history:'auto' },
    sites:[
      site('craft','传统作坊区','水乡豆腐坊',32,'08:30','16:30',28,25,true,0,[2,0],
        '一粒黄豆的变身','观察浸泡前后的黄豆，按顺序排列磨浆、过滤、点卤工序卡。','密封豆样、工序卡、铅笔','排对三道工序，讲清一个变化。仅观察，避免接触热源和过敏原。'),
      site('farm','农家乐园区','风车稻田与农耕棚',30,'08:30','17:00',20,25,true,0,[0,1],
        '稻田里的生长密码','在田埂指定点观察稻株，给生长阶段卡排序。雨天改在农耕棚观察标本。','稻株标本、生长阶段卡、放大镜','标注两处结构，解释一种农事活动。保持在划定范围内。'),
      site('play','儿童游乐场','摩天轮观察台',36,'09:00','16:30',18,25,false,0,[3],
        '摩天轮上的几何','在围栏外观察轮辐，用纸盘制作等分模型，对比不同等分数。','纸盘、彩笔、圆形贴纸','画出一组对称结构并说明依据。全程不乘坐设施。'),
      site('pet','肥米粒萌宠乐园','牧场观察廊',25,'09:00','16:00',22,25,false,0,[1],
        '小小动物行为师','隔栏静观小羊三分钟，用正字记录进食、行走和休息次数，再画行为图。','行为观察表、记录板、洗手用品','用一次计数支持判断。不接触、不投喂，离场洗手。'),
      site('cabin','休闲木屋区','湖畔自然教室',36,'08:30','17:00',12,25,true,0,[1,2],
        '听见水乡的声音','在教室里听三段环境声，标记声音的远近与来源，合成一幅声音地图。','离线音频、音箱、空白地图、彩笔','图中至少有三种声音和图例。室内活动，远离岸边。'),
      site('water','永联水世界','水循环科普台',28,'09:30','16:00',26,30,false,1,[3,1],
        '一滴水的旅行','观察岸上循环装置模型，描画水流方向，比较两种坡度的流速。','水循环模型、秒表、实验记录单','画出完整流向，记录两次读数。仅限干区，不下水。')
    ],
    cases:[
      {id:'harvest',title:'田野里的自然课堂',grade:1,weather:0,topics:[0,1],order:['craft','farm','pet','cabin'],note:'从作坊追溯作物来源，在木屋汇总田间与牧场观察笔记。'},
      {id:'maker',title:'水乡小小工程师',grade:2,weather:1,topics:[3,1],order:['water','play','pet','cabin'],note:'用同一张记录单比较转动、水流与动物行为的节律。'},
      {id:'rain',title:'屋檐下的农耕课',grade:0,weather:2,topics:[0,2],order:['farm','craft','cabin'],note:'将稻株标本提前送到棚内，手作成果集中在木屋展示。'}
    ],
    ideas:[
      {id:'sketch',title:'自然笔记接力',topic:1,source:'自然教育手账（合成灵感）',materials:'折页纸、彩笔',method:'每站换一位记录员，画一个细节并留下问题，下一位先回应再续画。'},
      {id:'story',title:'种子旅行护照',topic:0,source:'农场探索营（合成灵感）',materials:'空白护照、贴纸',method:'以一粒种子的口吻写下每站的发现，在护照中贴上对应图标。'},
      {id:'explain',title:'一分钟小讲解员',topic:2,source:'博物馆导览课（合成灵感）',materials:'提示卡、计时器',method:'轮流挑选一个细节，准备一分钟讲解，让同伴复述最重要的一点。'},
      {id:'guess',title:'先猜再验证',topic:3,source:'科学馆探究课（合成灵感）',materials:'双色便签',method:'用两种颜色分别写下预测与观察结果，交流出现差异的原因。'}
    ],
    locks:{}
  }
}
// Map coordinates, walking distances (simulated metres) and SVG centre lines.
const nodes = {gate:[395,357],craft:[158,296],farm:[274,144],play:[511,113],pet:[748,146],cabin:[844,295],water:[566,309],north:[504,159],south:[573,365],west:[335,237],east:[687,242]}
const roads = [
  ['gate','craft',197,'C319 388 228 360 158 296'],
  ['craft','farm',195,'C-1 300 14 137 274 144'],
  ['farm','north',185,'C359 148 404 174 504 159'],
  ['north','play',42,'Q515 137 511 113'],
  ['north','pet',196,'C582 149 660 123 748 146'],
  ['pet','cabin',164,'C972 138 1004 296 844 295'],
  ['cabin','south',223,'Q749 372 573 365'],
  ['water','south',46,'Q579 336 573 365'],
  ['south','gate',141,'Q466 353 395 357'],
  ['gate','west',118,'Q390 294 335 237'],
  ['west','farm',101,'Q302 209 274 144'],
  ['west','craft',155,'Q250 262 158 296'],
  ['west','north',156,'Q421 214 504 159'],
  ['pet','east',94,'Q729 213 687 242'],
  ['east','cabin',143,'Q765 253 844 295'],
  ['east','water',116,'Q628 266 566 309'],
  ['north','east',172,'Q604 217 687 242'],
  ['east','south',150,'Q671 346 573 365'],
  ['west','water',211,'Q453 236 566 309']
]
const routes = {}
for (const from in nodes) {
  const open = new Set(Object.keys(nodes)), dist = {[from]:0}, paths = {[from]:[]}
  const cost = key => dist[key] ?? Infinity
  while (open.size) {
    const a = [...open].sort((x,y)=>cost(x)-cost(y))[0]
    open.delete(a)
    roads.forEach(([x,y,m],idx)=>{
      const b = a===x ? y : a===y ? x : null
      if (b && dist[a]+m < cost(b)) {
        dist[b]=dist[a]+m
        paths[b]=[...paths[a],{idx,reverse:a===y}]
      }
    })
  }
  routes[from] = Object.fromEntries(Object.keys(nodes).map(k=>[k,{meters:dist[k],edges:paths[k]}]))
}
const int = (v,min,max) => Number.isInteger(v)&&v>=min&&v<=max
const validTopics = a => Array.isArray(a)&&a.length>0&&a.every(t=>int(t,0,3))
function validate({input:f,sites,cases,ideas,locks}) {
  const errors=[]
  if (!int(f.grade,0,3)||!int(f.weather,0,2)) errors.push('请选择学段和天气。')
  if (!int(f.count,1,180)) errors.push('学生人数须为 1 至 180 的整数，每组最多 30 人，全园最多 6 组。')
  if (!int(f.budget,0,9999)) errors.push('人均预算须为 0 至 9999 的整数（元）。')
  if (!int(f.duration,60,300)) errors.push('活动时长须为 60 至 300 的整数（分钟）。')
  if (!(minutes(f.start)>=480&&minutes(f.start)<1080)) errors.push('模拟园区开放时间为 08:00–18:00，请调整入园时间。')
  if (!validTopics(f.topics)) errors.push('请至少选一个研学主题。')
  if (sites.length!==6||!ids.every(id=>sites.some(s=>s.id===id))) errors.push('请保留园区全部六个分区。')
  for (const s of sites) {
    if (!(minutes(s.open)>=480&&minutes(s.close)<=1080&&minutes(s.close)>minutes(s.open)))
      errors.push(s.name+'的开放区间须在 08:00–18:00 内，结束须晚于开始。')
    if (!int(s.capacity,1,300)||!int(s.duration,15,90)||!int(s.cost,0,9999))
      errors.push(s.name+'需填写整数，容量 1–300 人、课时 15–90 分钟、费用 0–9999 元。')
    if (!int(s.minGrade,0,3)||!validTopics(s.topics)||![s.room,s.title,s.task,s.materials,s.check].every(x=>x?.trim()))
      errors.push(s.name+'缺少设施、学段、主题或教案内容。')
  }
  if (!cases.length || cases.some(c=>!c.title.trim()||!c.note.trim()||!validTopics(c.topics)||!int(c.grade,0,3)||!int(c.weather,0,2)||!c.order.length||new Set(c.order).size!==c.order.length||!c.order.every(id=>ids.includes(id)))) errors.push('案例须有名称、复盘、适用条件和不重复的有效站点。')
  if (!ideas.length || ideas.some(i=>![i.title,i.source,i.materials,i.method].every(x=>x?.trim())||!int(i.topic,0,3))) errors.push('请补全创意素材的名称、来源、主题、材料和方法。')
  if (f.history!=='auto'&&!cases.some(x=>x.id===f.history)||f.inspiration!=='auto'&&!ideas.some(x=>x.id===f.inspiration)) errors.push('引用的案例或素材已失效，请重新选择。')
  if (!Object.entries(locks).every(([n,id])=>int(+n,0,5)&&ids.includes(id))||new Set(Object.values(locks)).size!==Object.keys(locks).length) errors.push('锁定的轮次或站点重复，请解除锁定。')
  return errors
}
const matches = (a,b) => a.filter(t=>b.includes(t)).length
function reference(data) {
  const {input:f,cases,ideas}=data
  const merit = c => matches(c.topics,f.topics)*4 + (f.grade===c.grade?3:0) + (f.weather===c.weather? (f.weather===2?12:2):0)
  const history = cases.find(c=>c.id===f.history)||[...cases].sort((a,b)=>merit(b)-merit(a))[0]
  const idea = ideas.find(i=>i.id===f.inspiration)||ideas.find(i=>f.topics.includes(i.topic))||ideas[0]
  return {history,idea}
}
function excluded(s,f) {
  if (!s.enabled) return '已停用'
  if (f.weather===2&&!s.rain) return '没有已配置的雨天场地'
  if (f.grade<s.minGrade) return '最低学段为'+grades[s.minGrade]
  if (minutes(s.close)<=minutes(f.start)) return clock(minutes(s.close))+' 已闭场'
  if (minutes(s.open)>=minutes(f.start)+f.duration) return s.open+' 才开放'
  return ''
}
function plan(data,avoid='',preferredLocks={}) {
  const errors=validate(data)
  if (errors.length) return {ok:false,errors,invalid:true}
  const {input:f,sites,locks}=data, {history,idea}=reference(data)
  const start=minutes(f.start), end=Math.min(start+f.duration,1080)
  const speed=[46,55,62,65][f.grade]-(f.weather===2?12:0)
  const excludedList=sites.filter(s=>excluded(s,f)).map(s=>({id:s.id,reason:excluded(s,f)}))
  const available=sites.filter(s=>!excluded(s,f))
  const name=id=>sites.find(s=>s.id===id).name
  const locked=Object.entries(locks)
  for (const [n,id] of locked) {
    const reason=excludedList.find(e=>e.id===id)?.reason
    if (reason) errors.push('第 '+(+n+1)+' 轮锁定的'+name(id)+reason+'，请解锁或调整条件。')
    else if (+n>=available.length) errors.push('锁定的第 '+(+n+1)+' 轮超出可用站数，请解锁。')
  }
  if (!available.length) errors.push('没有符合学段、天气和时段的场地。请核对资源库或调整需求。')
  const failure=()=>({ok:false,errors,excludedList})
  if (errors.length) return failure()
  const walk=(a,b)=>Math.ceil(routes[a][b].meters/speed)
  let tested=0, feasible=0, maxStudents=0, minFee=Infinity, minTime=Infinity, best=null, alternative=null
  let hoursConflict='', timeConflict='', cheapest='', minCostAnyTime=Infinity
  // For each ordered subset, the most restrictive station determines the group count.
  // Every parallel round starts together. Fast groups use the balance for notes.
  function evaluate(list) {
    tested++
    const n=list.length, cap=Math.min(30,...list.map(s=>s.capacity)), g=Math.ceil(f.count/cap)
    maxStudents=Math.max(maxStudents,n*cap)
    if (g>n) return
    const fee=list.reduce((sum,s)=>sum+s.cost,0)
    minFee=Math.min(minFee,fee)
    if(fee>f.budget && minCostAnyTime<=fee) return
    const order=list.map(s=>s.id)
    const groups=Array.from({length:g},(_,i)=>({name:groupNames[i],size:Math.floor(f.count/g)+(i<f.count%g?1:0),last:'gate',meters:0,walk:0,visits:[]}))
    let t=start+10, conflict=''
    const rounds=[]
    for (let k=0;k<n;k++) {
      const stations=groups.map((_,i)=>list[(k+i)%n])
      const transfers=groups.map((group,i)=>walk(group.last,stations[i].id))
      const travel=Math.max(...transfers)
      const ready=t+travel
      const begin=Math.max(ready,...stations.map(s=>minutes(s.open)))
      const length=Math.max(...stations.map(s=>s.duration)) + [0,0,3,5][f.grade]
      const finish=begin+length
      const late=stations.find(s=>finish>minutes(s.close))
      if (late&&!conflict) conflict=name(late.id)+'须在 '+late.close+' 前结束，第 '+(k+1)+' 轮需到 '+clock(finish)+'。'
      const rest=(k===1&&n>=4)?10:0
      rounds.push({begin,finish,ready,depart:t,rest,travel,wait:begin-ready})
      groups.forEach((group,i)=>{
        const id=stations[i].id
        group.visits.push({id,walk:transfers[i],meters:routes[group.last][id].meters})
        group.meters+=routes[group.last][id].meters
        group.walk+=transfers[i]
        group.last=id
      })
      t=finish+rest
    }
    for (const group of groups) {
      group.back=walk(group.last,'gate')
      group.meters+=routes[group.last].gate.meters
      group.walk+=group.back
    }
    const returnAt=t+Math.max(...groups.map(group=>group.back))
    const finish=returnAt+10
    if (fee<=f.budget && finish-start<minTime) {
      minTime=finish-start
      timeConflict=conflict
    }
    if (conflict) {
      if (!hoursConflict&&fee<=f.budget&&finish<=end) hoursConflict=conflict
      return
    }
    if (finish>end) return
    if (fee<minCostAnyTime) {minCostAnyTime=fee;cheapest=list.map(s=>s.name).join('、')}
    if (fee>f.budget) return
    feasible++
    const covered=f.topics.filter(topic=>list.some(s=>s.topics.includes(topic)))
    const preference=list.reduce((sum,s,i)=>sum+matches(s.topics,f.topics)*10+(history.order.includes(s.id)?18:0)+(history.order[i]===s.id?7:0),0)
    const retained=Object.entries(preferredLocks).filter(([k,id])=>order[k]===id).length
    const score=n*100+covered.length*55+preference-g*3-fee*0.08-groups.reduce((sum,gr)=>sum+gr.walk,0)/g-rounds.reduce((sum,r)=>sum+r.wait,0)
    const candidate={ok:true,order,groups,fee,rounds,start,finish,returnAt,covered,score,speed,history,idea,excludedList,retained}
    if (!best||retained>best.retained||(retained===best.retained&&score>best.score)) best=candidate
    if (avoid&&order.join(',')!==avoid&&(!alternative||score>alternative.score)) alternative=candidate
  }
  function explore(list,unused) {
    if (list.length && locked.every(([n,id])=>list[n]?.id===id)) evaluate(list)
    for (const s of unused) {
      if (locks[list.length]&&locks[list.length]!==s.id) continue
      if (locked.some(([n,id])=>id===s.id&&+n!==list.length)) continue
      explore([...list,s],unused.filter(x=>x!==s))
    }
  }
  explore([],available)
  if (best) return {...(alternative||best),tested,feasible,noAlternative:!!avoid&&!alternative}
  if (maxStudents<f.count) errors.push('按每组最多 30 人、同轮每站一组，当前最多容纳 '+maxStudents+' 人，少 '+(f.count-maxStudents)+' 个名额。请分批或增加可用场地。')
  else if (minFee>f.budget) errors.push('容纳本批学生至少需 '+minFee+' 元/人，超出预算 '+(minFee-f.budget)+' 元。请提高预算或拆批。')
  else {
    if (minTime>end-start) errors.push('预算内最短需 '+minTime+' 分钟，当前可用 '+(end-start)+' 分钟（18:00 闭园）。请延长时长或提前入园。')
    if (hoursConflict||timeConflict) errors.push((hoursConflict||timeConflict)+' 请调整入园时间或核实开放时段。')
    if (isFinite(minCostAnyTime)) errors.push('满足时间和人数的最低费用为 '+minCostAnyTime+' 元/人（'+cheapest+'）。')
  }
  if (locked.length) errors.push('本次保留了 '+locked.length+' 个轮次锁定，可解锁后重新计算。')
  return failure()
}
function rainPlan(data) {
  const input={...data.input,weather:2}
  const copy={...data,input}
  const pinned=plan(copy)
  if (pinned.ok||pinned.invalid||!Object.keys(data.locks).length) return {data:copy,result:pinned,released:false}
  copy.locks={}
  // Diagnose with pins first. If necessary, keep the largest feasible subset
  // and use the normal teaching score to break ties. The caller opts in.
  const result=plan(copy,'',data.locks)
  if (!result.ok) return {data:{...data,input},result,released:false}
  const removed=[]
  for (const [n,id] of Object.entries(data.locks)) {
    if (result.order[n]===id) copy.locks[n]=id
    else removed.push({round:Number(n)+1,id})
  }
  return {data:copy,result,released:true,removed,originalErrors:pinned.errors}
}
function taskFor(site,data,result) {
  const levels=['画一画，再用一句话说出发现。','记录两条证据，和同伴互相解释。','比较两组记录，提出一个可验证的问题。','说明观察偏差，提出改进方案并进行同伴互评。']
  return {title:site.title,activity:site.task,materials:site.materials,check:site.check,level:levels[data.input.grade],extension:result.idea.method}
}
const api={grades,themes,weathers,ids,groupNames,clock,minutes,nodes,roads,routes,examples,validate,reference,plan,rainPlan,taskFor}
if(typeof module!=='undefined'&&module.exports) module.exports=api
else root.TourCore=api
})(globalThis)
