(function (root) {
'use strict'
const catalog = typeof module==='object' ? require('./catalog.js') : root.catalog
const grades = {A:15,B:16,C:18}
const brands = {永润:'永润智配',天天鲜:'天天鲜'}
const folders = ['资格文件','商务文件','技术文件','报价文件']
const rules = [
  ['营业执照',0,/营业执照/,'2029-09-30'],
  ['食品经营许可证',0,/食品经营许可|食品流通许可/,'2026-12-20'],
  ['食品生产许可证',0,/食品生产许可/],
  ['健康证明',0,/健康证|健康证明/,'2027-03-01'],
  ['信用报告',0,/信用报告|信用记录|信用中国/],
  ['法定代表人授权书',1,/授权委托书|法人授权|法定代表人授权书|授权书/],
  ['投标函',1,/投标函/],
  ['类似项目业绩',1,/类似业绩|类似项目业绩|业绩证明|供货合同/,'2027-07-31'],
  ['供应承诺函',1,/供应承诺|供货承诺/],
  ['检测报告',2,/检测报告|检验报告|检测证明/,'2027-02-28'],
  ['配送方案',2,/配送方案|配送计划|运输方案/],
  ['应急预案',2,/应急预案|应急保障|应急方案/],
  ['食品安全方案',2,/食品安全(管理)?(方案|制度)/],
  ['冷链证明',2,/冷链(证明|资质|车辆证)/],
  ['报价明细表',3,/报价(明细)?(单|表|清单)|分项报价|价格清单/]
]
const priceDoc='报价明细表'
function extract(text) {
  const found=new Map()
  const unknown=[]
  for(const line of text.replace(/\r\n?/g,'\n').split(/[。；;\n]+/).map(s=>s.trim()).filter(Boolean)){
    let matched=false
    if(!/无需|免交|不必|不要求|不需|可不|不用|不提供/.test(line)){
      rules.forEach(([name,group,re])=>{
        if(!re.test(line))return
        matched=true
        if(found.has(name))found.get(name).source+='。'+line
        else found.set(name,{name,group,source:line})
      })
    }
    if(!matched)unknown.push(line)
  }
  return {docs:[...found.values()],unknown}
}
function createBid(id,name,client,owner,start,end,due,text='',month='2026-12'){
  return {id,name,client,owner,start,end,due,month,text,docs:extract(text).docs,changes:{},quote:null}
}
function seed(){
  return {version:1, month:'2026-12', active:'S1', pricing:{},imports:[],follow:[],
    clients:[
      ['青禾实验学校','A','永润',100,'周老师','每周回访，重点确认蔬菜到货时间。'],
      ['云栖第一中学','A','天天鲜',82,'徐老师','每周四对接食堂，月末复盘用量。'],
      ['澄湾外国语学校','B','永润',66,'张老师','每两周电话跟进，关注蛋奶规格。'],
      ['启明中心小学','B','天天鲜',52,'苏老师','每月核对菜单，提前确认水果品类。'],
      ['松林幼儿园','C','天天鲜',28,'吴老师','按月跟进新品试用反馈。'],
      ['栖湖职业学院','A','永润',132,'郑老师','每周安排供应计划，核对多个食堂需求。']
    ].map(([name,grade,brand,scale,contact,note],i)=>({id:'S'+(i+1),name,grade,brand,scale,contact,note,threshold:grades[grade]})),
    bids:[
      createBid('B1','青禾实验学校食材配送项目','S1','林晓','2026-12-16','2026-12-21','2026-12-23',
        '资格要求提供营业执照、有效的食品经营许可证。\n附法定代表人授权书和类似项目业绩。\n提交配送方案、应急预案及检测报告。\n按当月清单填写分项报价表。'),
      createBid('B2','云栖一中食堂生鲜供应项目','S2','林晓','2026-12-19','2026-12-23','2026-12-25',
        '提供营业执照、健康证明及信用报告。\n提交投标函、冷链证明和配送计划。\n另附报价清单及报价表。'),
      createBid('B3','澄湾外国语学校粮油采购项目','S3','方宁','2026-12-17','2026-12-20','2026-12-21',
        '需营业执照、检测报告、供货承诺函。\n提交食品安全管理方案和报价明细表。')
    ]}
}
function clientOf(s,id=s.active){return s.clients.find(c=>c.id===id)}
function cents(v) {
  const str=String(v??'').trim()
  if(!/^\d{1,5}(\.\d{1,2})?$/.test(str)||Number(str)<=0)throw Error('单价应为 0.01 至 99999.99 元，最多两位小数')
  return Math.round(Number(str)*100)
}
function quantity(v) {
  if(!/^\d{1,5}$/.test(String(v))||Number(v)>10000)throw Error('月用量应为 0 至 10000 的整数，填 0 可移出报价')
  return Number(v)
}
const money=v=>(v/100).toFixed(2)
function gradeRate(price,cost) {return 100*(price-cost)/price}
function target(cost,threshold) {return Math.ceil(cost*10000/(10000-Math.round(threshold*100)))}
function sheet(s,id=s.active,month=s.month){
  const c=clientOf(s,id), k=s.clients.indexOf(c), d=s.pricing[month]||{}
  const diff=(Number(month.slice(0,4))-2026)*12+Number(month.slice(-2))-12
  return catalog.map((item,i)=>{
    const baseCost=Math.max(1,Math.round(item.cost*(1+((diff*(i%11-5))%13)/100)))
    const normal=19.2+((i*37+k*59)%64)/10+k*0.25
    const rate=(i+k*5)%17===1 ? 8.7+(i%5) : normal
    const basePrice=Math.round(baseCost*100/(100-rate))
    const baseQty=Math.max(1,Math.round(item.qty*c.scale/100))
    const patch=d[id]?.[item.id]||{}
    const qty=patch.qty??baseQty,price=patch.price??basePrice,cost=d.costs?.[item.id]??baseCost
    const margin=gradeRate(price,cost)
    const low=qty>0&&(price-cost)*10000<price*Math.round(c.threshold*100)
    return {...item,baseCost,basePrice,baseQty,cost,price,qty,margin,low,changed:price!==basePrice||cost!==baseCost||qty!==baseQty}
  })
}
function summary(rows){
  let revenue=0,cost=0,low=0,count=0
  for (const r of rows) {
    if(!r.qty)continue
    revenue+=r.price*r.qty
    cost+=r.cost*r.qty
    if(r.low)low++
    count++
  }
  return {revenue,cost,low,count,profit:revenue-cost,margin:revenue?gradeRate(revenue,cost):null}
}
function adjust(s,id,price,qty,cost){
  const row=sheet(s).find(r=>r.id===id)
  if(!row)throw Error('商品编号不存在')
  const patch={price:cents(price),qty:quantity(qty)}
  const value=cents(cost)
  const d=s.pricing[s.month]??={}
  ;(d[s.active]??={})[id]=patch
  ;(d.costs??={})[id]=value
}
// 以确认时的本月成本重新核算整批。全部编号通过校验后才写入。
function floorPrices(s,ids){
  if(!ids.length)throw Error('请先选择商品')
  if(new Set(ids).size!==ids.length)throw Error('商品重复')
  const threshold=clientOf(s).threshold
  const rows=new Map(sheet(s).map(r=>[r.id,r]))
  const updates=ids.map(id=>{
    const r=rows.get(id)
    if(!r?.low)throw Error('请选择当前学校仍低于警戒线的商品')
    const price=target(r.cost,threshold)
    if(price>9999999)throw Error(r.name+' 底价超出可报价范围，请手工复核成本')
    return [id,{price,qty:r.qty}]
  })
  const d=s.pricing[s.month]??={}
  d[s.active]={...d[s.active],...Object.fromEntries(updates)}
}
function checkDraft(brand,profileBrand,value,confirmed){
  const other=brand==='永润'?'天天鲜':'永润'
  if(!value.trim()||!value.includes(brand)||value.includes(other))throw Error('请保留所选品牌，避免混用“永润”和“天天鲜”')
  if(brand!==profileBrand&&!confirmed)throw Error('请确认本次品牌选择')
}
function csvCell(v){
  let t=String(v??'')
  if(typeof v==='string' && /^[\s\u0000-\u001f]*[=+@\-]/.test(t))t="'"+t
  return '"'+t.replaceAll('"','""')+'"'
}
function csv(rows){return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')}
function readCSV(line){
  const result=[]
  let field='',quoted=false,closed=false
  for(let i=0;i<line.length;i++){
    const ch=line[i]
    if(quoted){
      if(ch!=='"')field+=ch
      else if(line[i+1]==='"'){field+='"';i++}
      else {quoted=false;closed=true}
    }else if(ch===','||ch==='，'||ch==='\t'){result.push(field.trim());field='';closed=false}
    else if(ch==='"'&&!field.trim()&&!closed){field='';quoted=true}
    else if(ch==='"'||(closed&&ch.trim()))throw Error('引号位置有误')
    else field+=ch
  }
  if(quoted)throw Error('引号未闭合')
  return [...result,field.trim()]
}
function previewImport(s,str){
  const rows=sheet(s)
  const errors=[],changes=[],seen=new Set()
  let unchanged=0
  const lines=str.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
  let first=true,header=['商品编号','采购成本'],index=1
  if(str.length>250000||lines.length>1000)return {errors:['最多 1000 行、25 万字符'],changes:[],unchanged}
  lines.forEach((line,i)=>{
    if(!line.trim())return
    try{
      const cells=readCSV(line)
      if(first&&['商品编号','编号','SKU'].includes(cells[0].toUpperCase())){
        first=false;header=cells;index=cells.findIndex(c=>/^(采购成本|新成本|成本|采购单价)([（(]元[）)])?$/.test(c))
        if(index<1)throw Error('表头需要“采购成本”列')
        return
      }
      first=false
      if(cells.length!==header.length)throw Error('列数不符，请按模板填写')
      const id=cells[0].toUpperCase(),row=rows.find(r=>r.id===id)
      if(!row)throw Error('找不到商品编号 '+id.slice(0,30))
      if(seen.has(id))throw Error('商品编号重复 '+id)
      seen.add(id)
      const nameIndex=header.indexOf('商品名称')
      if(nameIndex>=0&&cells[nameIndex]!==row.name)throw Error('名称与编号不匹配 '+id)
      const cost=cents(cells[index])
      if(cost===row.cost)unchanged++
      else changes.push({...row,newCost:cost,newMargin:gradeRate(row.price,cost)})
    }catch(e){errors.push('第 '+(i+1)+' 行　'+e.message)}
  })
  if(!seen.size&&!errors.length)errors.push('没有数据行，请填写商品编号和采购成本')
  return {errors,changes,unchanged}
}
function importCosts(s,str){
  const result=previewImport(s,str)
  if(result.errors.length||!result.changes.length)throw Error(result.errors[0]||'成本未变化')
  const d=s.pricing[s.month]??={}
  const costs=d.costs??={}
  for(const change of result.changes)costs[change.id]=change.newCost
  s.imports.unshift({month:s.month,at:new Date().toISOString(),items:result.changes.map(r=>[r.id,r.cost,r.newCost])})
  s.imports=s.imports.slice(0,20)
}
function conflicts(s,b){
  return s.bids.filter(o=>o.id!==b.id&&o.owner.trim()===b.owner.trim()&&o.start<=b.end&&b.start<=o.end)
    .map(other=>({other,from:[other.start,b.start].sort()[1],to:[other.end,b.end].sort()[0]}))
}
function checkBid(b){
  if(!b.name.trim()||!b.owner.trim())throw Error('请完整填写项目名和负责人')
  if(![b.start,b.end,b.due].every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d))throw Error('请填写有效的日期')
  if(b.start>b.end||b.end>b.due)throw Error('请检查排期，开始日 ≤ 完稿日 ≤ 截标日')
}
function snapshot(s,id=s.active,month=s.month) {
  const c=clientOf(s,id),rows=sheet(s,id,month).filter(r=>r.qty)
  return {client:id,name:c.name,brand:c.brand,month,threshold:c.threshold,...summary(rows),lines:rows.map(r=>[r.id,r.price,r.qty,r.cost])}
}
function linkBid(s,bidId,id,month,approved){
  const b=s.bids.find(b=>b.id===bidId)
  if(!b||b.client!==id||b.month!==month)throw Error('报价客户或月份与项目不符')
  const data=snapshot(s,id,month)
  if(!data.count)throw Error('没有可报价的商品')
  if(data.low&&!approved)throw Error('请先确认低毛利风险')
  b.quote={rev:(b.quote?.rev||0)+1,at:new Date().toISOString(),data}
}
function quoteStatus(s,b){
  if(!b.quote)return '待关联'
  return JSON.stringify(b.quote.data)===JSON.stringify(snapshot(s,b.client,b.month))?'已关联':'待更新'
}
function materials(s,b){
  const docs=b.docs.slice()
  if(!docs.some(d=>d.name===priceDoc))docs.push({name:priceDoc,group:3,source:'项目默认附表'})
  return docs.sort((a,b)=>a.group-b.group).map(d=>{
    if(d.name===priceDoc){
      const status=quoteStatus(s,b)
      return {...d,status,ready:status==='已关联',note:b.quote?'V'+b.quote.rev+' / '+b.quote.data.month:'请关联同校同月报价'}
    }
    const expires=rules.find(([name])=>name===d.name)?.[3]
    const change=Object.hasOwn(b.changes,d.name)?b.changes[d.name]:null
    const status=change?(change.ready?'已核验':'待补齐'):!expires?'待补齐':expires<b.due?'已过期':'可用'
    const note=change?.note||(expires?'示例库有效至 '+expires:'未登记资料')
    return {...d,status,note,ready:['可用','已核验'].includes(status)}
  })
}
function quoteCSV(s,id=s.active,month=s.month){
  const c=clientOf(s,id), rows=sheet(s,id,month).filter(r=>r.qty),total=summary(rows)
  if(!rows.length)throw Error('没有可报价的商品')
  return csv([['合成示例 · 请勿用于真实交易',brands[c.brand],c.name,month+' 食材月度报价单'],
    ['商品编号','商品名称','类别','规格','单位','月用量','报价单价（元）','金额（元）'],
    ...rows.map(r=>[r.id,r.name,r.category,r.pack,r.unit,r.qty,money(r.price),money(r.qty*r.price)]),
    ['合计',total.count+' 项','','','','','',money(total.revenue)]])
}
function checklist(s,b){
  const related=conflicts(s,b)
  const docs=materials(s,b)
  return csv([['模拟组卷清单',b.name,clientOf(s,b.client).name,b.month,'截标日',b.due],
    ['负责人',b.owner,'制作排期',b.start,b.end,'待处理 '+docs.filter(d=>!d.ready).length+' 项'],
    ['排期冲突',related.map(r=>r.other.name+' '+r.from+' 至 '+r.to).join('、')||'未发现同人重叠'],
    ['关联报价',quoteStatus(s,b),b.quote?'V'+b.quote.rev:'',b.quote?money(b.quote.data.revenue)+' 元':'',b.quote?.data.brand||''],
    ['序号','分卷','材料名称','状态','登记说明','要求原文'],
    ...docs.map((d,i)=>[i+1,folders[d.group],d.name,d.status,d.note,d.source])])
}
function draft(s,c,brand,month=s.month){
  const info=summary(sheet(s,c.id,month))
  const when=month.replace('-','年')+'月'
  const body=brand==='永润'?'本月食材配送清单已按计划用量整理，请您核对各品项规格、数量及到货时段。':'这份清单整理了本月的食材和预估用量，想和您确认一下新鲜蔬果的搭配与送达时间。'
  return c.contact+'，您好！我是'+brands[brand]+'的配送服务专员。\n\n'+c.name+when+'预计涉及 '+info.count+' 个品项，合计约 '+money(info.revenue)+' 元。'+body+'如有菜单调整，我们会据此更新报价。\n\n'+brands[brand]+'服务团队'
}
const api={catalog,seed,clientOf,grades,brands,folders,priceDoc,extract,createBid,checkBid,cents,money,quantity,gradeRate,target,sheet,summary,adjust,floorPrices,checkDraft,csv,previewImport,importCosts,conflicts,snapshot,linkBid,quoteStatus,materials,quoteCSV,checklist,draft}
if(typeof module==='object')module.exports=api
else root.Biz=api
})(globalThis)
