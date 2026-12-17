// One reference per month. Only the fields needed to reproduce validation and allocation.
(() => {
'use strict'
const F=YLFinance
function pin(b,month,label,time=new Date().toISOString()){
  const rows=b.rows.map(({id,file,line,batch,data,ignored})=>({id,file,line,batch,data,ignored}))
  return structuredClone({month,label,time,book:{rows,calendar:b.calendar,fees:b.fees,weights:b.weights,confirmed:b.confirmed}})
}

// Deliberately run the same import, validation, fee split and history code as a local book.
function exercise(){
  const m='2026-11',a='湖畔店',z='码头店'
  const sale=(n,shop,units,cost)=>[F.dateAt(m,n),shop,'茉莉茶',20,units,units,20,30,units*30,cost]
  function source(name,rows){
    const csv=[F.keys.map(k=>F.fields[k][0]),...rows].map(x=>x.join(',')).join('\n')
    return F.convert(F.sourceFile(name,F.parseTable(csv))).map(r=>({...r,sample:true}))
  }
  const seed=F.blank()
  seed.calendar={...F.calendarFor(m,'合成排班 · 两店仅 8、9 日营业',[a,z].map(shop=>({shop,open:'8,9',skus:'茉莉茶'}))),sample:true}
  seed.fees=[
    {id:'F001',name:'仓配服务费',amount:12001,basis:'sales',reason:'',sample:true},
    {id:'F002',name:'展销布置费',amount:8000,basis:'equal',reason:'',sample:true}
  ]
  let b=F.importPlan(seed,source('两店初报.csv',[sale(8,a,10,10),sale(8,z,10,10),sale(9,z,0,10)]),'append',m).book
  b.reference=pin(b,m,'区域初报','2026-11-10T01:00:00Z')
  function step(next,message,hour){
    const change=F.movement(F.calculate(b,m),F.calculate(next,m))
    b=F.record(next,message,'2026-11-10T0'+hour+':00:00Z',false,change)
  }
  step(F.importPlan(b,source('湖畔补交.csv',[sale(9,a,10,10)]),'append',m,{day:m+'-09',shop:a}).book,'湖畔店 9 日补交 · 湖畔补交.csv',2)
  step(F.importPlan(b,source('湖畔成本更正.csv',[sale(8,a,10,16)]),'daily',m).book,'湖畔店 8 日替换 · 湖畔成本更正.csv',3)
  const fees=structuredClone(b.fees)
  fees[1].reason='合成政策 · 展销一次性布置费用不计入考核'
  step({...b,fees},'剔除 F002 展销布置费 · '+fees[1].reason,4)
  return {book:b}
}

const labels={enter:'新增计入',leave:'退出计入',edit:'原有行修订',share:'原规则重摊',policy:'费用与权重',exclude:'剔除变化'}
const stages=Object.keys(labels)
const gross=r=>r?r.sales-r.cogs:0
const key=r=>JSON.stringify([r.shop,r.day,r.sku])
const dateKey=d=>JSON.stringify([d.shop,d.day])
const side=c=>{
  const lines=new Map(),days=new Map(c.coverage.days.map(d=>[dateKey(d),d]))
  for(const r of c.records){
    const id=key(r)
    if(!lines.has(id))lines.set(id,{others:[]})
    const group=lines.get(id)
    if(!r.row.ignored&&!r.issues.length)group.good=r
    else group.others.push(r)
  }
  return {lines,days}
}
function missing(group,d,sku){
  if(group?.others.length){
    const kinds=new Set(group.others.flatMap(r=>r.row.ignored?['忽略']:r.issues.map(i=>i.kind)))
    return [...kinds].join('、')+' · 未计入'
  }
  return d?.state==='missing'?'整日未交':d?.expected===false?'非应交日':d?.requiredSkus.includes(sku)?'缺必交商品':'无此行'
}
function rowsBetween(old,current){
  const a=side(old),z=side(current),changes=[],scope=[]
  for(const k of new Set([...a.lines.keys(),...z.lines.keys()])){
    const left=a.lines.get(k),right=z.lines.get(k)
    const from=left?.good,to=right?.good,item=to||from
    if(!item)continue
    const {shop,day,sku}=item
    const dayId=dateKey(item)
    const reason=(set,g)=>{
      const d=set.days.get(dayId)
      return missing(g,d,sku)
    }
    const type=!from?'enter':!to?'leave':F.keys.slice(3).some(f=>from[f]!==to[f])?'edit':'same'
    const other=from?right:left
    changes.push({shop,day,sku,from,to,type,delta:gross(to)-gross(from),
      status:!from?reason(a,left):!to?reason(z,right):'',others:from&&to?[]:other?.others||[]})
  }
  for(const k of new Set([...a.days.keys(),...z.days.keys()])){
    const from=a.days.get(k),to=z.days.get(k)
    const signature=d=>JSON.stringify([d?.expected??null,...(d?.requiredSkus||[]).slice().sort()])
    if(signature(from)!==signature(to)){
      const {shop,day}=to||from
      scope.push({shop,day,from,to})
    }
  }
  return {changes,scope}
}

// Evaluate each fee on three sets of inputs, applying current exclusion switches last.
// In particular, an unchanged exclusion whose allocation changed isn't a new decision.
function portions(calc){
  return new Map(calc.fees.map(f=>[f.id,{...f,byShop:new Map(f.parts?.map(p=>[p.shop,p])||[])}]))
}
function charge(f,shop){
  return (shop?f?.byShop.get(shop)?.value:f?.allocated)??0
}
function feeImpact(f,shop){
  const {before,held,now}=f
  const net=(cost,excluded)=>excluded?0:charge(cost,shop)
  const a=net(before,before?.reason),h=net(held,before?.reason)
  const p=net(now,before?.reason),n=net(now,now?.reason)
  return {share:a-h,policy:h-p,exclude:p-n}
}
function compare(book,m,now=F.calculate(book,m)){
  const ref=book.reference
  if(!ref?.book||ref.month!==m)throw Error('缺少本月对照版或月份不符')
  const before=F.calculate(ref.book,m)
  const held=F.calculate({...book,confirmed:'',fees:ref.book.fees,weights:ref.book.weights},m)
  const {changes,scope}=rowsBetween(before,now)
  const a=portions(before),h=portions(held),n=portions(now)
  const fees=[...new Set([...a.keys(),...n.keys()])].map(id=>({id,before:a.get(id),held:h.get(id),now:n.get(id)}))
  const locations=new Set([...(before.coverage.shops),...now.coverage.shops].map(x=>x.shop))
  function build(shop){
    const get=calc=>shop?calc.stores.find(x=>x.shop===shop):calc.total
    const value=calc=>get(calc)?.profit??0
    const lines=changes.filter(x=>!shop||x.shop===shop)
    const shared=lines.filter(x=>x.from&&x.to).length
    const amount=Object.fromEntries(stages.map(k=>[k,0]))
    for(const r of lines)if(r.type!=='same')amount[r.type]+=r.delta
    for(const f of fees){
      const effect=feeImpact(f,shop)
      for(const k of Object.keys(effect))amount[k]+=effect[k]
    }
    const start=value(before),end=value(now),fixed=value(held)
    const subtotal=start+amount.enter+amount.leave+amount.edit+amount.share
    if(subtotal!==fixed||fixed+amount.policy+amount.exclude!==end)throw Error('分项与管报不符，请核对原版与本版')
    return {shop,start,end,fixed,amount,shared,lines,initial:shop?!!get(before):!!before.ok.length,current:shop?!!get(now):!!now.ok.length,
      scope:scope.filter(x=>!shop||x.shop===shop)}
  }
  return {ref,before,held,now,fees,total:build(''),stores:[...locations].filter(Boolean).map(build)}
}
const source=r=>'#'+r.row.id+' '+r.row.file+' 第 '+r.row.line+' 行'+(r.row.batch?' · '+r.row.batch:'')
const coverage=d=>!d?'无店日':d.label+' · '+(d.expected===null?'日历待核':d.expected?'应报 '+(d.requiredSkus.join('、')||'未列商品'):'免报')
const status=c=>c.confirmed?'本机已确认':c.blockers.join('。')||'待人工确认'
const feeName=f=>f?f.name+' · '+F.policies[f.basis]+(f.policy?' · '+f.policy:'')+(f.parts?'':' · 无有效权重')+(f.reason?(f.parts?' · 已剔除 ':' · 拟剔除 ')+f.reason:f.parts?' · 计入':' · 待分摊'):'无此项'

function report(r){
  const {ref,before,held,now,total,stores,fees}=r
  const money=fen=>({fen})
  const delta=s=>[s.shop||'全部门店',s.initial?'有':'无',s.current?'有':'无',s.shared,
    ...[s.start,...stages.map(k=>s.amount[k]),s.fixed,s.end,s.end-s.start].map(money)]
  const stat=(name,c)=>[name,c.coverage.summary,c.ok.length,c.pending.length,c.ignored,
    ...[c.originalBookProfit,c.unallocated,c.total.add,c.total.profit].map(money),status(c),c.coverage.calendar?.source||'待核']
  function line(r){
    return r?[source(r),r.units,money(r.price),money(r.cost),money(r.sales),money(gross(r))]:Array(6).fill('')
  }
  function part(f,shop){
    const p=f?.byShop.get(shop)
    return f?[feeName(f),money(f.amount),p?.weight??'',f.weightTotal,p?.extra?1:0,money(charge(f,shop)),money(f.reason?charge(f,shop):0)]:Array(7).fill('')
  }
  return {
    '复核说明':[
      ['同月版本 · 元','应交范围','有效行','待核行','忽略行','原始账面','未分摊','生效剔除','管报利润','状态与阻断项','日历依据'],
      stat('留版',before),stat('沿用原费用模拟',held),stat('本版',now),
      ['对照月份',ref.month,ref.label,ref.time],['用途','区域与财务内部试算。含全部门店和成本，不用于门店外发或业绩增速判断。'],
      ['顺序','按店、日期、商品匹配有效行。先换日报，用原费用重摊，再换费用和权重，最后换剔除开关。'],
      ['复算','留版加前四项等于沿用原费用，再加后两项等于本版。无有效门店行时，金额按零贡献对账，不代表零销售。'],
      ['范围提示',total.scope.length+' 个店日的应交条件不同。仅凭当前清单不能证明全量。费用表销售权重按分。']
    ],
    '逐店变动':[['范围','留版有效行','本版有效行','共同键数','留版管报',...Object.values(labels),'沿用原费用','本版管报','管报变化'],delta(total),...stores.map(delta)],
    '日表依据':[['门店','日期','编码','类型','未计入侧状态','相关原行','毛利变动',...['留版','本版'].flatMap(t=>['来源','销量','单价','单位成本','净销售','毛利'].map(x=>t+x))],
      ...total.lines.map(x=>[x.shop,x.day,x.sku,labels[x.type]||'未改数值',x.status,x.others.map(source).join('、'),money(x.delta),...line(x.from),...line(x.to)])],
    '费用依据':[['门店','编号','原规则重摊','费用与权重','剔除变化',...['留版','沿用','本版'].flatMap(t=>['项目与依据','金额','本店权重','总权重','余分','分到店','加回'].map(x=>t+x))],
      ...stores.flatMap(({shop})=>fees.map(f=>[shop,f.id,...Object.values(feeImpact(f,shop)).map(money),...part(f.before,shop),...part(f.held,shop),...part(f.now,shop)]))],
    '应交变动':[['门店','日期','留版','本版'],...total.scope.map(x=>[x.shop,x.day,coverage(x.from),coverage(x.to)])]
  }
}
globalThis.YLRevision={pin,exercise,compare,charge,feeImpact,source,coverage,status,feeName,labels,stages,report,gross}
})()
