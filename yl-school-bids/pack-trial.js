// 只读试算。单价以分、净重以克表示，学校月表和标书快照各用自身的价、量、成本。
(function(root){
'use strict'
const B=typeof module==='object'?require('./business.js'):root.Biz
const W=typeof module==='object'?require('./workbench.js'):root.Workbench
const monthPattern=/^20[2-9]\d-(0[1-9]|1[0-2])$/
const direction=value=>value<0?'降价':value>0?'涨价':'持平'
const perKg=line=>line.cents*1000/line.grams
const rateText=value=>(value/100).toFixed(6).replace(/0{1,4}$/,'')
const compareRates=(left,right)=>direction(left.cents*right.grams-right.cents*left.grams)

function example(item,month){
  // 仅生成可改的算例，不能当作真实的历史采购记录。
  const boxed=item.unit==='公斤'&&item.cost*10<=9999999
  const unit=boxed?'箱':item.unit
  const prior={source:'模拟旧单 · 第 2 行',unit,net:boxed?'10':'',price:B.money(item.cost*(boxed?10:1))}
  const offer={source:'模拟新单 · 第 2 行',unit,net:boxed?'7':'',price:boxed?B.money(Math.round(item.cost*8.75)):B.money(item.cost)}
  return {sku:item.id,prior,offer,from:month,to:month,whole:false}
}

function measure(row,label,errors){
  const {source,price,unit,net}=row
  if(!source?.trim())errors.push(label+'缺少来源，请补单号或原行')
  let cents,grams
  try{cents=B.cents(price)}catch(e){errors.push(label+e.message)}
  if(unit==='箱'){
    if(!/^\d{1,3}(\.\d{1,3})?$/.test(net)||!(Number(net)>0)){
      errors.push(label+'每箱净重须为 0.001 至 999.999 公斤，请核对包装或称重单')
    }else grams=Math.round(Number(net)*1000)
  }else if(unit==='公斤'){
    grams=1000
    if(String(net??'').trim())errors.push(label+'按公斤计价，请清空箱净重')
  }else errors.push(label+'单位“'+(unit||'未填')+'”无法换算，仅支持箱或公斤')
  return {cents,grams}
}

// 先收集真实存在的引用。当前用量归零后，已关联的旧行仍可能承担风险。
function scope(s,sku){
  const item=B.sheet(s).find(r=>r.id===sku)
  if(!item)throw Error('请先在月度报价选择目录商品')
  const source=W.lineSource(s,item)
  const origin=[B.costCode(s),source.code===B.costCode(s)?'':source.code,source.label].filter(Boolean).join(' · ')
  const bids=s.bids.filter(b=>b.month===s.month).sort(B.byDeadline)
  const rows=[]
  const schools=s.clients.slice().sort((a,b)=>Number(b.id===s.active)-Number(a.id===s.active))
  for(const c of schools){
    const live=B.sheet(s,c.id)
    const {price,qty,cost}=live.find(r=>r.id===sku)
    if(!qty)continue
    rows.push({school:c.name,client:c.id,owner:c.manager||'客户经理待定',price,qty,cost,
      threshold:c.threshold,profit:B.summary(live).profit,origin,unit:item.unit,
      pending:bids.filter(b=>b.client===c.id&&!b.quote).map(b=>b.id+' '+b.name+' · '+b.owner+' · '+b.due)})
  }
  const absent=[]
  for(const b of bids){
    if(!b.quote)continue
    const {data,rev}=b.quote
    const line=data.lines.find(l=>l[0]===sku)
    if(!line){absent.push(b.id+' '+b.name);continue}
    const [,price,qty,cost,name,,pack,unit]=line
    const issue=(!unit||!name||!pack)?'旧快照缺品名、规格或单位，请查原标书':
      unit!==item.unit||name!==item.name||pack!==item.pack?'快照品名、规格或单位与目录不同，请复核原行':
      !(data.threshold>0&&data.threshold<100)?'快照缺有效警戒线，请核对原报价':''
    rows.push({bid:b.id,title:b.name,owner:b.owner,due:b.due,school:data.name,client:b.client,
      price,qty,cost,threshold:data.threshold,unit,profit:data.profit,issue,
      origin:'V'+rev+' · '+(data.costVersion==null?'旧成本版未知':'C'+data.costVersion),pending:[]})
  }
  return {month:s.month,item,origin,rows,absent,otherMonths:s.bids.length-bids.length}
}

function assess(row,offer,issues,whole,boxed){
  const reason=[...issues,row.issue].filter(Boolean).join('；')
  if(reason)return {...row,review:true,reason,status:'暂停试算'}
  const {price,qty,cost,threshold,profit}=row
  const {cents,grams}=offer
  const boxes=boxed?Math.ceil(qty*1000/grams):null
  const remainder=boxed?(boxes*grams-qty*1000)/1000:null
  const proportional=cents*1000*qty/grams
  const spend=whole?cents*boxes:proportional
  const alternate=boxed?price*qty-(whole?proportional:cents*boxes):null
  // 每公斤成本按分保存分子与分母，整箱极值乘一万可能超过安全整数。
  const num=whole?spend:cents*1000,den=whole?qty:grams
  const limit=10000-Math.round(threshold*100)
  if(limit<=0||limit>=10000)return {...row,review:true,reason:'警戒线精度异常，请核对客户档案',status:'暂停试算'}
  const divisor=BigInt(den*limit)
  const floor=Number((BigInt(num)*10000n+divisor-1n)/divisor)
  const loss=price*den<num
  const low=price<floor
  const delta=cost*qty-spend
  const lineProfit=price*qty-spend
  const total=profit+cost*qty-spend
  const totalLoss=total<0
  const status=loss?'本品亏损':low?'低毛利':'本品达标'
  const flip=boxed&&loss!==(alternate<0)
  const review=low||totalLoss||flip
  const affordable=Math.floor(price*qty/cents)
  // 整箱只能买得起整数箱。连一箱都买不起时，增大净重也无法保本。
  const minNet=whole?(affordable?Math.ceil(qty*1000/affordable)/1000:null):Math.ceil(cents*1000/price)/1000
  const actions=[]
  if(flip)actions.push('两种采购方式盈亏相反，先核实能否分摊余量')
  if(low)actions.push(floor>9999999?'达标价超上限，请核实规格与进价':'复核净重与售价，达标价 '+B.money(floor)+' 元/公斤')
  if(totalLoss)actions.push('整单试算亏损，逐项复核其余成本')
  return {...row,floor,loss,low,delta,lineProfit,total,totalLoss,status,review,reason:actions.join('；'),
    boxes,remainder,alternate,flip,minNet,margin:100*(price*den-num)/(price*den)}
}

function analyze(base,input){
  if(input.sku!==base.item.id)throw Error('试算商品与目录不一致')
  const issues=[]
  if(base.item.unit!=='公斤')issues.push('目录按“'+base.item.unit+'”计价，不能按公斤套算，请核对规格')
  const prior=measure(input.prior,'旧单',issues),offer=measure(input.offer,'新单',issues)
  if(!monthPattern.test(input.from)||!monthPattern.test(input.to)||input.from>input.to)
    issues.push('请按先后顺序填写新单起止月（2020 至 2099 年）')
  else if(base.month<input.from||base.month>input.to)
    issues.push('新单未覆盖报价月 '+base.month+'，请核对生效区间或切换报价月')
  const boxed=input.offer.unit==='箱'
  const whole=boxed&&input.whole===true
  const rows=base.rows.map(row=>assess(row,offer,issues,whole,boxed))
  const report={...base,input,issues,rows,whole,review:rows.filter(r=>r.review)}
  if(!issues.length){
    report.result={prior:rateText(perKg(prior)),offer:rateText(perKg(offer)),
      raw:direction(offer.cents-prior.cents),actual:compareRates(offer,prior),
      vsBook:compareRates(offer,{cents:base.item.cost,grams:1000}),
      different:compareRates(prior,{cents:base.item.cost,grams:1000})!=='持平'}
  }
  return report
}

function reviewCSV(report){
  const {input,item,month,origin,result}=report
  const raw=r=>[r.source,r.price,r.unit,r.net]
  const meta=[month,item.id,item.name,item.pack,item.unit,origin,B.money(item.cost),
    ...raw(input.prior),...raw(input.offer),input.from,input.to,result?.prior,result?.offer]
  const amount=v=>v==null?'':Number(B.money(v))
  return B.csv([['内部模拟勿外发','报价月','编号','商品','目录规格','目录单位','当月成本来源','当月进价',
    '旧单来源','旧单原价','旧单单位','旧单净重kg/箱','新单来源','新单原价','新单单位','新单净重kg/箱',
    '新单起月','新单止月','旧折元/公斤','新折元/公斤','学校编号','学校','取值依据','项目编号','标书','截标日',
    '负责人','待关联候选（未计标书）','原行单位','原行进价','售价','用量','警戒线%','保本净重kg/箱','达标价',
    '采购口径','整箱数','整箱余量kg','另一口径本品毛利元','本品毛利元','毛利变动元','原整单毛利元','试算整单毛利元','结论','重核原因与动作'],
    ...report.review.map(r=>[r.bid?'标书快照':'学校月表',...meta,r.client,r.school,r.origin,r.bid,r.title,r.due,
      r.owner,r.pending.join(' / '),r.unit,r.cost/100,r.price/100,r.qty,r.threshold,
      input.offer.unit==='箱'?(r.minNet===null?'一箱已超收入':r.minNet):'',amount(r.floor),
      r.total==null?'未试算':report.whole?'各校整箱余量不抵扣':'按用量分摊',r.boxes,r.remainder,amount(r.alternate),
      amount(r.lineProfit),amount(r.delta),amount(r.profit),
      amount(r.total),r.status,r.reason])])
}
const api={scope,example,analyze,reviewCSV}
if(typeof module==='object')module.exports=api
else root.PackTrial=api
})(globalThis)
