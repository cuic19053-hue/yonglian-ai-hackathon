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
function monthComparison(s,id,from,to){
  if(![from,to].every(v=>/^20[2-9]\d-(0[1-9]|1[0-2])$/.test(v)))throw Error('请选择有效月份')
  if(from===to)throw Error('请选两个不同月份')
  const customer=clientOf(s,id)
  if(!customer)throw Error('请先选择学校')
  const left=sheet(s,id,from),right=sheet(s,id,to)
  const before=summary(left),after=summary(right)
  const base=new Map(left.map(r=>[r.id,r]))
  const total={price:0,cost:0,qty:0,profit:0}
  const lines=right.map(b=>{
    const a=base.get(b.id)
    // 先按基准月单位毛利替换用量，再按本月用量替换售价与进价。单位均为分。
    const qty=(b.qty-a.qty)*(a.price-a.cost)
    const price=(b.price-a.price)*b.qty,cost=(a.cost-b.cost)*b.qty
    const profit=price+cost+qty
    total.price+=price;total.cost+=cost;total.qty+=qty;total.profit+=profit
    return {id:b.id,name:b.name,a,b,price,cost,qty,profit}
  }).sort((x,y)=>x.profit-y.profit)
  return {id,name:customer.name,threshold:customer.threshold,from,to,fromCode:costCode(s,from),
    toCode:costCode(s,to),before,after,total,lines}
}
function monthCSV(report){
  const {name,from,to,before,after,total,lines,threshold,fromCode,toCode}=report
  return csv([['内部模拟测算 · 含成本 · 请勿外发',name,'当前警戒线(%)',threshold],
    ['月份','成本版本','报价收入(元)','采购成本(元)','毛利额(元)','加权毛利率(%)','低毛利项数'],
    ...[[from,fromCode,before],[to,toCode,after]].map(([month,version,v])=>[month,version,v.revenue/100,v.cost/100,v.profit/100,v.margin==null?'':Number(v.margin.toFixed(6)),v.low]),
    ['商品编号','商品','单位','基准售价','本月售价','基准进价','本月进价','基准用量','本月用量','售价影响(元)','进价影响(元)','用量影响(元)','毛利变化(元)','基准低毛利','本月低毛利'],
    ...lines.map(({a,b,price,cost,qty,profit})=>[b.id,b.name,b.unit,a.price/100,b.price/100,a.cost/100,b.cost/100,a.qty,b.qty,price/100,cost/100,qty/100,profit/100,a.low?'是':'否',b.low?'是':'否']),
    ['合计','','','','','','','','',total.price/100,total.cost/100,total.qty/100,total.profit/100,before.low,after.low]])
}
function adjust(s,id,price,qty,cost){
  const row=sheet(s).find(r=>r.id===id)
  if(!row)throw Error('商品编号不存在')
  const patch={price:cents(price),qty:quantity(qty)}
  const value=cents(cost)
  if(value!==row.cost){
    applyCostImpact(s,costImpact(s,[{...row,newCost:value}],patch))
  }
  const d=s.pricing[s.month]??={}
  ;(d[s.active]??={})[id]=patch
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
const costCode=(s,month=s.month)=>'C'+(s.pricing[month]?.version||0)
const basisColumn='制表时成本（勿改）'
const costHeader=['商品编号','商品名称','采购成本','报价月份','成本版本',basisColumn]
function costTemplate(s){
  return csv([costHeader,...sheet(s).map(r=>[r.id,r.name,money(r.cost),s.month,costCode(s),money(r.cost)])])
}
function previewImport(s,str){
  const rows=sheet(s)
  const errors=[],changes=[],seen=new Set(),originals=[]
  let unchanged=0
  const lines=str.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
  let first=true,header=['商品编号','采购成本'],index=1,versioned=false,origin,invalidHeader=false
  if(str.length>250000||lines.length>1000)return {errors:['最多 1000 行、25 万字符'],changes:[],unchanged}
  lines.forEach((line,i)=>{
    if(!line.trim()||invalidHeader)return
    try{
      const cells=readCSV(line)
      if(first&&['商品编号','编号','SKU'].includes(cells[0].toUpperCase())){
        first=false;header=cells;invalidHeader=true
        const isCost=c=>/^(采购成本|新成本|成本|采购单价)([（(]元[）)])?$/.test(c)
        if(new Set(cells).size!==cells.length||cells.filter(isCost).length>1)throw Error('表头或成本列重复，请保留一个采购成本列')
        index=cells.findIndex(isCost)
        if(index<1)throw Error('表头需要“采购成本”列')
        versioned=cells.includes('报价月份')||cells.includes('成本版本')
        if(versioned&&(!cells.includes('报价月份')||!cells.includes('成本版本')))throw Error('请同时保留报价月份与成本版本')
        if(versioned&&cells.length>5&&!cells.includes(basisColumn))throw Error('请保留“'+basisColumn+'”列，或重新下载模板')
        // 额外列可能携带单位、净重或生效条件，不能截掉后把箱价当目录价。
        const supported=['商品名称','报价月份','成本版本',basisColumn,'单位']
        const extra=cells.findIndex((key,k)=>k>0&&k!==index&&!supported.includes(key))
        if(extra>=0)throw Error('无法核对列“'+cells[extra].slice(0,30)+'”，请先用「箱价试算」核实单位与适用月')
        if(!versioned&&cells.length>3)throw Error('请使用本页模板或两列采购调价数据')
        invalidHeader=false
        return
      }
      first=false
      if(cells.length!==header.length)throw Error('列数不符，请按模板填写')
      if(versioned){
        if(cells[header.indexOf('报价月份')]!==s.month)throw Error('报价月份与当前 '+s.month+' 不符，请先切换月份')
        const code=cells[header.indexOf('成本版本')]
        if(!/^C(0|[1-9]\d*)$/.test(code))throw Error('成本版本格式有误')
        if(origin!==undefined&&origin!==code)throw Error('同一批次存在多个成本版本')
        origin=code
      }
      const id=cells[0].toUpperCase(),row=rows.find(r=>r.id===id)
      if(!row)throw Error('找不到商品编号 '+id.slice(0,30))
      if(seen.has(id))throw Error('商品编号重复 '+id)
      seen.add(id)
      const nameIndex=header.indexOf('商品名称')
      if(nameIndex>=0&&cells[nameIndex]!==row.name)throw Error('名称与编号不匹配 '+id)
      const unitIndex=header.indexOf('单位')
      if(unitIndex>=0&&cells[unitIndex]!==row.unit)throw Error(id+' 单位“'+(cells[unitIndex]||'未填').slice(0,30)+'”与目录“'+row.unit+'”不符，请先用「箱价试算」核实')
      const cost=cents(cells[index])
      if(header.includes(basisColumn))originals.push({id,num:i+1,cost:cents(cells[header.indexOf(basisColumn)])})
      if(cost===row.cost)unchanged++
      else changes.push({...row,newCost:cost,newMargin:gradeRate(row.price,cost),sourceRow:i+1})
    }catch(e){errors.push('第 '+(i+1)+' 行　'+e.message)}
  })
  if(!seen.size&&!errors.length)errors.push('没有数据行，请填写商品编号和采购成本')
  // 同号版本可能来自不同的设备或重置前的存档。逐行检查底表，包含没有改价的行。
  if(origin&&!errors.length){
    const old=origin!==costCode(s)
    const base=old?originalCosts(s,rows,origin):new Map(rows.map(r=>[r.id,r.cost]))
    if(!base)errors.push('成本版本无法完整核对，请下载当前模板。')
    else for(const r of originals){
      if(r.cost!==base.get(r.id))errors.push('第 '+r.num+' 行　'+r.id+' 制表时成本 '+money(r.cost)+' 与本机 '+origin+' 的 '+money(base.get(r.id))+' 不符。请下载本机模板，只转填实际改价。')
    }
    if(errors.length)return {errors,changes:[],unchanged,versioned,basisMismatch:true}
    if(old){
      const comparison=compareOldCosts(s,base,origin,changes)
      comparison.checked=originals.length
      return {errors:['成本版本已变化，旧表不能直接导入。'],changes:[],unchanged,versioned,comparison}
    }
  }
  return {errors,changes,unchanged,versioned,checked:errors.length?0:originals.length}
}
// 只在同一月份有连续、可核对的本机记录时回算。传回原值的行不能覆盖他人后来更新的成本。
function originalCosts(s,rows,origin){
  const targetVersion=Number(origin.slice(1)),current=s.pricing[s.month]?.version||0
  if(targetVersion>=current)return null
  const versions=new Map(costLog(s).filter(r=>r.month===s.month&&r.version).map(r=>[r.version,r]))
  const base=new Map(rows.map(r=>[r.id,r.cost]))
  for(let i=current;i>targetVersion;i--){
    const event=versions.get(i)
    if(!event)return null
    for(const [id,before,after] of event.items){
      if(base.get(id)!==after)return null
      base.set(id,before)
    }
  }
  return base
}
function compareOldCosts(s,base,origin,changes){
  const proposed=[],preserved=[],conflicts=[]
  for(const r of changes){
    const initial=base.get(r.id)
    const line={id:r.id,name:r.name,initial,current:r.cost,incoming:r.newCost,sourceRow:r.sourceRow}
    if(initial===r.newCost)preserved.push(line)
    else if(initial===r.cost)proposed.push(line)
    else conflicts.push(line)
  }
  return {origin,current:costCode(s),month:s.month,proposed,preserved,conflicts}
}
function prepareCosts(s,source,choices){
  const plan=previewImport(s,source).comparison
  if(!plan)throw Error('不能比对该表，请重新下载本月模板')
  const changes=plan.proposed.slice()
  for(const r of plan.conflicts){
    if(!['current','incoming'].includes(choices[r.id]))throw Error('请逐项处理成本冲突，尚未选择 '+r.name)
    if(choices[r.id]==='incoming')changes.push(r)
  }
  if(!changes.length)throw Error('已全部保留现价，无需导入')
  const content=csv([costHeader,
    ...changes.map(r=>[r.id,r.name,money(r.incoming),plan.month,plan.current,money(r.current)])])
  return {content,origin:plan.origin,sourceRows:changes.map(r=>r.sourceRow),
    decisions:plan.conflicts.map(r=>[r.id,r.initial,r.current,r.incoming,choices[r.id]])}
}
function importCosts(s,str,resolution=null){
  const result=previewImport(s,str)
  if(result.errors.length||!result.changes.length)throw Error(result.errors[0]||'成本未变化')
  const record=costImpact(s,result.changes)
  // 编号与 items 同序。仅保存原表行号，不保存上传文件、路径和未采用的内容。
  record.sourceRows=result.changes.map(r=>r.sourceRow)
  if(matchesResolution(resolution,str)){
    record.origin=resolution.origin
    record.decisions=resolution.decisions
    if(resolution.sourceRows)record.sourceRows=resolution.sourceRows.slice()
  }
  applyCostImpact(s,record)
}
function matchesResolution(resolution,content){
  const normalized=value=>value.trim().replace(/\r\n?/g,'\n')
  return !!resolution&&normalized(resolution.content)===normalized(content)
}
// 预览和确认共享同一套计算。只复制本月受影响的分支，避免修改预览前的数据。
function costImpact(s,changes,patch){
  const {month,active}=s,base=s.pricing[month]||{}
  const version=(base.version||0)+1
  const items=changes.map(r=>[r.id,r.cost,r.newCost])
  const next={...base,version,costs:{...base.costs,...Object.fromEntries(items.map(([id,,v])=>[id,v]))}}
  if(patch)next[active]={...base[active],[items[0][0]]:patch}
  const preview={...s,pricing:{...s.pricing,[month]:next}}
  const schools=[]
  for(const c of s.clients){
    const before=sheet(s,c.id),after=sheet(preview,c.id)
    const index=new Map(before.map((r,i)=>[r.id,i]))
    // 仅保存受影响行的报价与用量。成本按批记录，索引对应 items。
    const lines=[]
    items.forEach(([id],i)=>{
      const a=before[index.get(id)],b=after[index.get(id)]
      if(!a.qty&&!b.qty)return
      const line=[i,b.price,b.qty]
      if(a.price!==b.price||a.qty!==b.qty)line.push(a.price,a.qty)
      lines.push(line)
    })
    if(!lines.length)continue
    const projects=s.bids.filter(b=>b.client===c.id&&b.month===month).sort(byDeadline).map(b=>{
      const was=quoteStatus(s,b),diff=quoteReview(preview,b)
      const state=!diff?'待关联':!diff.changed?'与快照一致':was==='待更新'?'仍待更新':'新增待更新'
      return {id:b.id,name:b.name,owner:b.owner,due:b.due,end:b.end,rev:b.quote?.rev||0,state,reason:diff?.changed?diff.label:'',
        changedIds:diff?.items.map(r=>r.id)||[]}
    })
    const {id,name,grade,brand,threshold,manager}=c
    schools.push({id,name,grade,brand,threshold,manager,lines,projects,before:summary(before),after:summary(after)})
  }
  return {month,version,items,schools,kind:patch?'单品调整':'批量导入'}
}
function applyCostImpact(s,rec){
  const d=s.pricing[rec.month]??={}
  d.version=rec.version
  const costs=d.costs??={}
  for(const [id,,v] of rec.items)costs[id]=v
  const key=rec.kind==='单品调整'?'manualCosts':'imports'
  s[key]=[{...rec,at:new Date().toISOString()},...(s[key]||[])].slice(0,20)
}
function costLog(s){
  return [...s.imports,...(s.manualCosts||[])].sort((a,b)=>b.at.localeCompare(a.at)||(b.version||0)-(a.version||0))
}
function impactLines(rec,c){
  const names=new Map(catalog.map(r=>[r.id,r.name]))
  return c.lines.map(([i,price,qty,oldPrice=price,oldQty=qty])=>{
    const [id,oldCost,cost]=rec.items[i],floor=target(cost,c.threshold)
    const low=qty>0&&price<floor,wasLow=oldQty>0&&oldPrice<target(oldCost,c.threshold)
    const state=!qty?'已移出':!oldQty?'新增用量':low?(wasLow?'仍低毛利':'新增低毛利'):wasLow?'恢复达标':'达标'
    return {id,name:names.get(id)||id,oldCost,cost,price,qty,oldPrice,oldQty,floor,state,low,
      margin:qty?gradeRate(price,cost):null,oldMargin:oldQty?gradeRate(oldPrice,oldCost):null,
      profit:(price-cost)*qty-(oldPrice-oldCost)*oldQty,extra:low?(floor-price)*qty:0}
  }).sort((a,b)=>Number(b.low)-Number(a.low)||a.profit-b.profit)
}
// 从已确认的数据或本次试算反查，不查询后续变动的学校档案。
function impactByProduct(rec,term){
  const needle=term.trim().toLowerCase()
  if(!needle)return []
  const groups=new Map()
  for(const school of rec.schools){
    for(const line of impactLines(rec,school)){
      if(!(line.name+' '+line.id).toLowerCase().includes(needle))continue
      if(!groups.has(line.id))groups.set(line.id,{id:line.id,name:line.name,profit:0,extra:0,low:0,rows:[]})
      const group=groups.get(line.id)
      group.profit+=line.profit
      group.extra+=line.extra
      if(line.low)group.low++
      group.rows.push({school,line})
    }
  }
  for(const g of groups.values()){
    g.rows.sort((x,y)=>Number(y.line.low)-Number(x.line.low)||x.line.profit-y.line.profit)
  }
  return [...groups.values()].sort((x,y)=>x.profit-y.profit)
}
function impactCSV(rec){
  return csv([['内部模拟测算 · 含成本 · 请勿外发',rec.month,'C'+rec.version,rec.kind,rec.at],
    ['学校','分级','档案品牌','跟进负责人','警戒线(%)','商品编号','商品','原成本','新成本','原售价','新售价','原用量','新用量','门槛价','毛利变化(元)','达标差额(元)','状态','当时项目及负责人'],
    ...rec.schools.flatMap(c=>impactLines(rec,c).map(r=>[c.name,c.grade,brands[c.brand],c.manager||'待指定',c.threshold,r.id,r.name,
      money(r.oldCost),money(r.cost),money(r.oldPrice),money(r.price),r.oldQty,r.qty,money(r.floor),r.profit/100,money(r.extra),r.state,
      c.projects.map(b=>[b.name,b.due,b.owner,b.rev?'V'+b.rev:'',b.state,b.reason].filter(Boolean).join(' ')).join('、')]))])
}
function conflicts(s,b){
  return s.bids.filter(o=>o.id!==b.id&&o.owner.trim()===b.owner.trim()&&o.start<=b.end&&b.start<=o.end)
    .map(other=>({other,from:[other.start,b.start].sort()[1],to:[other.end,b.end].sort()[0]}))
}
function validDate(day){
  return /^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day
}
const days=(from,to)=>(Date.parse(to)-Date.parse(from))/86400000
const moveDay=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
function scheduleOptions(s,b,asOf){
  if(!validDate(asOf))throw Error('请填写有效的排查日')
  checkBid(b)
  const span=days(b.start,b.end)+1
  // 逐个跳过已占用区间。保留完整日历天数，不提前开工，也不压缩工期。
  const owners=new Set([b.owner.trim(),...s.bids.map(x=>x.owner.trim())])
  const options=[]
  for(const owner of owners){
    let start=asOf>b.start?asOf:b.start
    const reservations=s.bids.filter(x=>x.id!==b.id&&x.owner.trim()===owner).sort((x,y)=>x.start.localeCompare(y.start))
    for(const x of reservations){
      if(x.end<start)continue
      if(days(start,x.start)>=span)break
      if(x.end>=b.due){start=null;break}
      start=moveDay(x.end,1)
    }
    if(!start||days(start,b.due)+1<span)continue
    const end=moveDay(start,span-1)
    options.push({owner,start,end,slack:days(end,b.due)})
  }
  return options.sort((a,b)=>b.slack-a.slack)
}
function workPlan(s,asOf){
  if(!validDate(asOf))throw Error('请填写有效的排查日')
  return s.bids.slice().sort((a,b)=>Number(a.due<asOf)-Number(b.due<asOf)||byDeadline(a,b)).map(b=>{
    const docs=materials(s,b),missing=docs.filter(d=>!d.ready&&d.name!==priceDoc)
    const clashes=conflicts(s,b),quote=quoteStatus(s,b)
    const left=days(asOf,b.due),span=days(b.start,b.end)+1
    const reprint=assemblyChanged(s,b)
    const unresolved=missing.length>0||clashes.length>0||quote!=='已关联'||reprint
    return {b,missing,clashes,quote,left,span,unresolved,reprint,untilEnd:days(asOf,b.end),
      options:clashes.length?scheduleOptions(s,b,asOf):[]}
  })
}
function checkBid(b){
  if(!b.name.trim()||!b.owner.trim())throw Error('请完整填写项目名和负责人')
  if(![b.start,b.end,b.due].every(validDate))throw Error('请填写有效的日期')
  if(b.start>b.end||b.end>b.due)throw Error('请检查排期，开始日 ≤ 完稿日 ≤ 截标日')
}
function snapshot(s,id=s.active,month=s.month) {
  const c=clientOf(s,id),rows=sheet(s,id,month).filter(r=>r.qty)
  // 前四列兼容早期存档。另存当时的品名与规格，后续目录修订也能核对旧稿。
  return {client:id,name:c.name,brand:c.brand,month,grade:c.grade,threshold:c.threshold,
    costVersion:s.pricing[month]?.version??0,...summary(rows),
    lines:rows.map(r=>[r.id,r.price,r.qty,r.cost,r.name,r.category,r.pack,r.unit])}
}
function compareQuotes(before,after){
  if(before.client!==after.client||before.month!==after.month)throw Error('仅可比较同校同月报价')
  const old=new Map(before.lines.map(r=>[r[0],r]))
  const next=new Map(after.lines.map(r=>[r[0],r]))
  const fields=[],items=[]
  let external=false
  for(const [key,label,out] of [['name','学校名称',true],['brand','品牌',true],['grade','分级',false],['threshold','警戒线',false]]){
    if(before[key]!=null&&before[key]!==after[key]){
      fields.push({key,label,from:before[key],to:after[key]})
      if(out)external=true
    }
  }
  for(const id of new Set([...old.keys(),...next.keys()])){
    const a=old.get(id),b=next.get(id),reasons=[]
    if(!a||!b)reasons.push(!a?'新增':'移出')
    else{
      if(a[1]!==b[1])reasons.push('售价')
      if(a[2]!==b[2])reasons.push('用量')
      if(a.length>4&&a.slice(4).some((v,i)=>v!==b[i+4]))reasons.push('品名或规格')
    }
    if(reasons.length)external=true
    if(a&&b&&a[3]!==b[3])reasons.push('成本')
    if(reasons.length)items.push({id,name:b?.[4]||a?.[4]||catalog.find(r=>r.id===id)?.name||id,from:a,to:b,reasons})
  }
  const changed=!!(fields.length||items.length)
  const causes=[...new Set([...fields.map(f=>f.label),...items.flatMap(r=>r.reasons)])]
  return {before,after,fields,items,changed,external,
    revenue:after.revenue-before.revenue,profit:before.profit==null?null:after.profit-before.profit,
    label:!changed?'内容一致':external?'对客报价有变':'仅内部复核',
    reasons:causes.join('、')+(items.length?' · '+items.length+' 个品项':'')}
}
function quoteReview(s,b){
  return b.quote?compareQuotes(b.quote.data,snapshot(s,b.client,b.month)):null
}
function nextRevision(b){
  return (b.quote?.rev??b.history?.[0]?.rev??0)+1
}
function archiveQuote(b){
  if(!b.quote)return
  ;(b.history??=[]).unshift(b.quote)
  b.quote=null
}
function linkBid(s,bidId,id,month,approved){
  const b=s.bids.find(b=>b.id===bidId)
  if(!b||b.client!==id||b.month!==month)throw Error('报价客户或月份与项目不符')
  const data=snapshot(s,id,month)
  if(!data.count)throw Error('没有可报价的商品')
  if(data.low&&!approved)throw Error('请先确认低毛利风险')
  if(b.quote&&!compareQuotes(b.quote.data,data).changed)return false
  const rev=nextRevision(b)
  archiveQuote(b)
  b.quote={rev,at:new Date().toISOString(),data}
  return true
}
function quoteStatus(s,b){
  if(!b.quote)return '待关联'
  return quoteReview(s,b).changed?'待更新':'已关联'
}
function byDeadline(a,b){
  // 较早的调价记录只保存截标日。同日优先有完稿日的项目，缺失时按项目编号稳定排序。
  return a.due.localeCompare(b.due)||Number(!a.end)-Number(!b.end)
    ||(a.end||'').localeCompare(b.end||'')||(a.id||'').localeCompare(b.id||'')
}
function pendingQuotes(s){
  return s.bids.filter(b=>b.quote).sort(byDeadline)
    .map(b=>({bid:b,diff:quoteReview(s,b)})).filter(x=>x.diff.changed)
}
// 模拟目录只保存文件索引。项目指向明确版本，目录换版不改写已核验的引用。
const seedFiles=rules.filter(r=>r[3]).map(([name,,,expires])=>({name,expires,scope:'*',rev:1,code:'示例版'}))
function library(s){
  return [...(s.library||[]),...seedFiles]
}
function fileNames(s){
  return [...new Set([...s.bids.flatMap(b=>b.docs.map(d=>d.name)),...library(s).map(x=>x.name)])].filter(n=>n!==priceDoc)
}
function applicableFiles(s,b,name){
  return library(s).filter(x=>x.name===name&&(x.scope==='*'||x.scope===b.client))
}
function fileLabel(s,x){
  return 'M'+x.rev+' '+x.code+' · '+(x.scope==='*'?'全部学校':clientOf(s,x.scope)?.name||'范围待核')+' · 有效至 '+x.expires
}
function references(s,name,scope){
  return s.bids.filter(b=>(scope==='*'||b.client===scope)&&b.docs.some(d=>d.name===name)).sort(byDeadline)
    .map(b=>({b,doc:materialInfo(s,b,name)}))
}
function registerFile(s,{name,scope,expires,code}){
  if(!fileNames(s).includes(name))throw Error('请选择清单内的材料，报价请通过关联管理')
  if(scope!=='*'&&!s.clients.some(c=>c.id===scope))throw Error('请选择适用学校')
  if(!validDate(expires))throw Error('请填写有效的到期日')
  if(!code?.trim()||code.trim().length>50)throw Error('请填写文件版本标识，最多 50 字')
  const same=library(s).filter(x=>x.name===name)
  if(same.some(x=>x.code===code.trim()))throw Error('此材料的文件版本已登记，请核对版本标识')
  const file={name,scope,expires,code:code.trim(),rev:(same[0]?.rev||0)+1,at:new Date().toISOString()}
  ;(s.library??=[]).unshift(file)
  return file
}
function verifyFile(s,b,name,{mode,ref,expires='',note='',undated=false}){
  if(name===priceDoc||!b.docs.some(d=>d.name===name))throw Error('请先核对项目材料清单')
  let result
  if(mode==='shared'){
    const file=applicableFiles(s,b,name)[0]
    if(!file||file.rev!==ref)throw Error('此版本不适用于本项目或已有新版，请重新核验')
    if(file.expires<b.due)throw Error('共享版不能覆盖截标日，请登记新版本')
    result={ref,ready:true,note:note.trim()}
  }else{
    if(!['ready','missing'].includes(mode)||!note.trim())throw Error('请填写核验备注')
    if(mode==='ready'&&!(undated&&!expires)&&(!validDate(expires)||expires<b.due))throw Error('请核对有效期，材料须覆盖截标日')
    result={ready:mode==='ready',note:note.trim(),expires:mode==='ready'?expires:'',undated:mode==='ready'&&undated&&!expires}
  }
  Object.defineProperty(b.changes,name,{value:result,enumerable:true,configurable:true,writable:true})
}
function reviewMaterials(b,docs,reason='',newClient=false){
  // 同一学校保留原缺口和核验依据。换校只留下待核标识，避免携带原学校的专用证明。
  const entries=[]
  for(const {name} of docs){
    if(name===priceDoc)continue
    const prior=Object.hasOwn(b.changes,name)?b.changes[name]:null
    if(newClient)entries.push([name,{recheck:'客户已更换'}])
    else if(prior)entries.push([name,reason&&prior.ready?{...prior,recheck:reason}:prior])
  }
  return Object.fromEntries(entries)
}
function materialInfo(s,b,name){
  const change=Object.hasOwn(b.changes,name)?b.changes[name]:null
  const files=applicableFiles(s,b,name),candidate=files[0]
  const ref=change?change.ref:seedFiles.find(x=>x.name===name)?.rev
  const file=ref&&files.find(x=>x.rev===ref)
  let status,note
  if(ref){
    status=!file?'待核验':file.expires<b.due?'已过期':ref!==candidate.rev?'待换版':change?'已核验':'可用'
    note=(file?fileLabel(s,file):'M'+ref+' 不适用或未找到')+(change?.note?' · '+change.note:'')
  }else{
    status=change?.ready?(change.expires&&change.expires<b.due?'已过期':'已核验'):candidate&&!change?'待核验':'待补齐'
    note=change?.note||'未登记项目材料'
    if(change?.ready)note+=' · '+(change.expires?'有效至 '+change.expires:change.undated?'人工确认无到期日':'旧记录未填有效期')
  }
  if(candidate&&candidate.rev!==ref&&!(!ref&&change?.ready)){
    note+=' · 目录 '+fileLabel(s,candidate)+(candidate.expires<b.due?'（不覆盖截标）':'（需核验）')
  }
  if(change?.recheck){
    if(status==='已核验'||(!change.ready&&candidate))status='待核验'
    note=change.recheck+' · '+note
  }
  return {status,note,ready:['可用','已核验'].includes(status),ref,candidate}
}
function materials(s,b){
  const docs=b.docs.slice()
  if(!docs.some(d=>d.name===priceDoc))docs.push({name:priceDoc,group:3,source:'项目默认附表'})
  return docs.sort((a,b)=>a.group-b.group).map(d=>{
    if(d.name===priceDoc){
      const status=quoteStatus(s,b)
      const diff=status==='待更新'?quoteReview(s,b):null
      const note=b.quote?'V'+b.quote.rev+' / '+b.quote.data.month:'请关联同校同月报价'
      const proof=b.quote?' · '+quoteFileNote(b):''
      return {...d,status,ready:status==='已关联',note:note+(diff?' · '+diff.label+' · '+diff.reasons:'')+proof}
    }
    return {...d,...materialInfo(s,b,d.name)}
  })
}
function quoteCSV(s,id=s.active,month=s.month){
  return customerCSV(snapshot(s,id,month))
}
function customerCSV({name,brand,month,lines,revenue}){
  if(!lines.length)throw Error('没有可报价的商品')
  return csv([['合成示例 · 请勿用于真实交易',brands[brand],name,month+' 食材月度报价单'],
    ['商品编号','商品名称','类别','规格','单位','月用量','报价单价（元）','金额（元）'],
    ...lines.map(([id,price,qty,,title,category,pack,unit])=>[id,title,category,pack,unit,qty,money(price),money(qty*price)]),
    ['合计',lines.length+' 项','','','','','',money(revenue)]])
}
// 仅比对本工具的模拟客版。文件名和合计不足以识别同额错版，未匹配的文件内容不向外传递。
function quoteFileCheck(s,b,content){
  if(!b.quote)throw Error('请先关联同校同月报价')
  const original=b.quote.data,current=snapshot(s,b.client,b.month)
  const clean=text=>text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'')
  const text=clean(content),lines=text.split('\n')
  const expected=original.lines.every(row=>row.length===8)?clean(customerCSV(original)):null
  const project=expected===null?null:text===expected
  const latest=current.lines.length>0&&text===clean(customerCSV(current))
  const review=compareQuotes(original,current)
  const matched=project===true&&latest&&!review.changed
  let message
  if(project===null)message='旧快照未记录品名规格，无法完整比对。请人工核对原文件。'
  else if(matched)message='校月、品牌、八列明细和合计逐行相符。请人工核实实际装入标书的附件。'
  else if(project&&latest)message='对客内容相同，项目仍有内部变化。请先复核关联，再比对原客版。'
  else if(project)message='文件对应项目旧报价。请先复核关联和最新客版。'
  else if(latest)message='文件与最新报价相符，项目仍关联旧版。请先复核并更新关联。'
  else{
    const reference=expected.split('\n')
    if(lines[0]!==reference[0])message='标题不符，请核对模拟模板、学校、品牌和月份。'
    else if(lines[1]!==reference[1])message='表头不符，请检查是否误选内部表或增删了列。'
    else if(lines.length!==reference.length)message='行数与项目不符，请核对品项增减或多余行。'
    else{
      const changed=original.lines.filter((_,i)=>lines[i+2]!==reference[i+2])
      message=changed.length?'与项目有 '+changed.length+' 行明细不符，请核对行序、格式及对应商品 '+changed.slice(0,8).map(r=>r[0]).join('、')+(changed.length>8?' 等':'')+'。':'合计行与项目不符。'
    }
  }
  return {project,latest,matched,message}
}
function recordQuoteFile(s,b,content){
  const result=quoteFileCheck(s,b,content)
  if(!result.matched)throw Error(result.message)
  b.quoteFileProof={rev:b.quote.rev,at:new Date().toISOString()}
}
function quoteFileNote(b){
  if(!b.quote)return '请先关联报价'
  return b.quoteFileProof?.rev===b.quote.rev?'客版曾与 V'+b.quote.rev+' 相符，装入附件仍需人工核实':'客版尚未与 V'+b.quote.rev+' 比对'
}
// 对客文件与项目快照是两种独立动作。仅记本机最近生成的依据，不推断下载或送达。
function customerFile(s,id=s.active,month=s.month){
  return (s.customerFiles||[]).find(x=>x.client===id&&x.month===month)
}
function customerBasis(s,id,month){
  const {name,brand,lines,revenue}=snapshot(s,id,month)
  return {client:id,month,name,brand,revenue,lines:lines.map(([key,price,qty,,...info])=>[key,price,qty,null,...info])}
}
function fileReview(s,id=s.active,month=s.month){
  const previous=customerFile(s,id,month)
  if(!previous)return null
  const diff=compareQuotes(previous.data,customerBasis(s,id,month))
  return diff.external?{previous,diff}:null
}
function prepareCustomerFile(s,id=s.active,month=s.month){
  const content=quoteCSV(s,id,month)
  const previous=customerFile(s,id,month),data=customerBasis(s,id,month)
  const edition=!previous?1:previous.edition+Number(compareQuotes(previous.data,data).external)
  const name=data.name+month+'月度报价-第'+edition+'版'
  const file={client:id,month,name,edition,at:new Date().toISOString(),data}
  s.customerFiles=[file,...(s.customerFiles||[]).filter(x=>x!==previous)]
  return {name,content}
}
const delivery=(typeof module==='object'?require('./delivery.js'):root.createDelivery)({catalog,cents,money,validDate,quoteStatus})
function assemblyChanged(s,b){
  return !!b.assembly&&b.assembly.content!==checklist(s,b)
}
function prepareAssembly(s,b){
  const content=checklist(s,b)
  const edition=b.assembly?b.assembly.edition+Number(b.assembly.content!==content):1
  const name='内部-'+b.name+'组卷清单-第'+edition+'版'
  b.assembly={content,edition,name,at:new Date().toISOString()}
  return {name,content}
}
function checklist(s,b){
  const related=conflicts(s,b)
  const docs=materials(s,b)
  const diff=quoteReview(s,b)
  return csv([['模拟组卷清单',b.name,clientOf(s,b.client).name,b.month,'截标日',b.due],
    ['负责人',b.owner,'制作排期',b.start,b.end,'待处理 '+docs.filter(d=>!d.ready).length+' 项'],
    ['排期冲突',related.map(r=>r.other.name+' '+r.from+' 至 '+r.to).join('、')||'未发现同人重叠'],
    ['关联报价',quoteStatus(s,b),b.quote?'V'+b.quote.rev:'',b.quote?money(b.quote.data.revenue)+' 元':'',b.quote?.data.brand||''],
    ...(diff?.changed?[['内部复核',diff.label,diff.reasons,'当前试算金额',money(diff.after.revenue),'保留原版本，待人工复核'],
      ...diff.items.map(r=>['差异品项',r.id,r.name,r.reasons.join('、')])]:[]),
    ...delivery.csvRows(s,b),
    ['序号','分卷','材料名称','状态','登记说明','要求原文'],
    ...docs.map((d,i)=>[i+1,folders[d.group],d.name,d.status,d.note,d.source])])
}
function draftBasis(s,c,month){
  const rows=sheet(s,c.id,month).filter(r=>r.qty)
  const {count,revenue}=summary(rows)
  return {name:c.name,brand:c.brand,contact:c.contact,count,revenue,
    items:rows.map(r=>[r.id,r.price,r.qty])}
}
function draftIssues(s,f){
  if(!f.basis)return ['旧稿未记录报价依据']
  const a=f.basis,b=draftBasis(s,clientOf(s,f.client),f.month)
  const issues=[]
  if(a.name!==b.name)issues.push('学校名称')
  if(a.brand!==b.brand)issues.push('档案品牌')
  if(a.contact!==b.contact)issues.push('对接人')
  if(a.revenue!==b.revenue)issues.push('报价合计')
  if(JSON.stringify(a.items)!==JSON.stringify(b.items))issues.push('品项、售价或用量')
  return issues
}
function latestDraft(s,id,month=s.month){
  return s.follow.find(f=>f.client===id&&f.month===month)
}
function draft(s,c,brand,month=s.month){
  const info=summary(sheet(s,c.id,month))
  const when=month.replace('-','年')+'月'
  const body=brand==='永润'?'本月食材配送清单已按计划用量整理，请您核对各品项规格、数量及到货时段。':'这份清单整理了本月的食材和预估用量，想和您确认一下新鲜蔬果的搭配与送达时间。'
  return c.contact+'，您好！我是'+brands[brand]+'的配送服务专员。\n\n'+c.name+when+'预计涉及 '+info.count+' 个品项，合计约 '+money(info.revenue)+' 元。'+body+'如有菜单调整，我们会据此更新报价。\n\n'+brands[brand]+'服务团队'
}
// 读取旧存档时只校验已保存的依据，不用当前商品或当前学校档案重算历史单价。
function validateArchive(s){
  const requireField=(ok,part)=>{if(!ok)throw Error(part+'记录不完整')}
  const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
  const text=x=>typeof x==='string'&&!!x.trim()
  const month=x=>/^20[2-9]\d-(0[1-9]|1[0-2])$/.test(x)
  const price=x=>Number.isInteger(x)&&x>0&&x<=9999999
  const qty=x=>Number.isInteger(x)&&x>=0&&x<=10000
  const list=(a,test)=>Array.isArray(a)&&a.every(x=>x!=null&&test(x))
  const dated=x=>text(x)&&Number.isFinite(Date.parse(x))
  const rev=x=>Number.isSafeInteger(x)&&x>0
  requireField(s?.version===1&&month(s.month)&&obj(s.pricing),'月份')
  requireField(list(s.clients,c=>text(c.id)&&text(c.name)&&Object.hasOwn(brands,c.brand)&&Object.hasOwn(grades,c.grade)
    &&Number.isFinite(c.scale)&&c.scale>0&&c.threshold>0&&c.threshold<100),'学校')
  const ids=new Set(s.clients.map(c=>c.id))
  requireField(ids.has(s.active)&&ids.size===s.clients.length,'所选学校')
  for(const [m,d] of Object.entries(s.pricing)){
    requireField(month(m)&&obj(d)&&(d.version===undefined||rev(d.version)||d.version===0)&&
      (d.costs===undefined||obj(d.costs)&&Object.values(d.costs).every(price)),'采购成本')
    for(const id of ids)if(d[id]!==undefined){
      requireField(obj(d[id])&&Object.values(d[id]).every(r=>obj(r)&&price(r.price)&&qty(r.qty)),'学校单价与用量')
    }
  }
  function linesOK(data,external){
    if(!data||!ids.has(data.client)||!month(data.month)||!text(data.name)||!Object.hasOwn(brands,data.brand))return false
    const keys=new Set()
    let revenue=0,cost=0
    if(!list(data.lines,r=>{
      if(!Array.isArray(r)||!text(r[0])||keys.has(r[0])||!price(r[1])||!qty(r[2])||!r[2])return false
      if(external?r[3]!==null:!price(r[3]))return false
      if((external||r.length!==4)&&(r.length!==8||!r.slice(4).every(text)))return false
      keys.add(r[0]);revenue+=r[1]*r[2];cost+=r[3]*r[2]
      return true
    }))return false
    return !!keys.size&&data.revenue===revenue&&(external||data.count===keys.size&&data.cost===cost&&data.profit===revenue-cost)
  }
  requireField(list(s.customerFiles??[],x=>rev(x.edition)&&text(x.name)&&dated(x.at)&&linesOK(x.data,true)
    &&x.data.client===x.client&&x.data.month===x.month),'客版文件')
  requireField(list(s.follow,f=>ids.has(f.client)&&month(f.month)&&Object.hasOwn(brands,f.brand)&&text(f.text)
    &&(!f.basis||list(f.basis.items,r=>Array.isArray(r)&&text(r[0])&&price(r[1])&&qty(r[2])))),'跟进草稿')
  requireField(list(s.library??[],f=>text(f.name)&&text(f.code)&&rev(f.rev)&&validDate(f.expires)
    &&(f.scope==='*'||ids.has(f.scope))),'资料目录')
  for(const entries of [s.imports,s.manualCosts??[]]){
    requireField(list(entries,r=>month(r.month)&&dated(r.at)&&list(r.items,a=>Array.isArray(a)&&text(a[0])&&price(a[1])&&price(a[2]))
      &&(r.sourceRows===undefined||list(r.sourceRows,n=>Number.isInteger(n)&&n>=1&&n<=1000)
        &&r.sourceRows.length===r.items.length&&new Set(r.sourceRows).size===r.sourceRows.length)
      &&(!r.origin||Array.isArray(r.decisions))&&list(r.schools??[],c=>ids.has(c.id)&&obj(c.before)&&obj(c.after)
        &&list(c.lines,l=>Array.isArray(l)&&!!r.items[l[0]]&&price(l[1])&&qty(l[2]))&&list(c.projects,b=>text(b.state)))),'成本变更')
  }
  requireField(Array.isArray(s.bids)&&s.bids.length,'投标项目')
  for(const b of s.bids){
    checkBid(b)
    requireField(text(b.id)&&ids.has(b.client)&&month(b.month)&&obj(b.changes)&&list(b.docs,d=>text(d.name)&&folders[d.group]),'项目材料')
    let newer=Infinity
    const validQuote=q=>{
      if(!rev(q.rev)||q.rev>=newer||!dated(q.at)||!linesOK(q.data,false))return false
      newer=q.rev
      return true
    }
    if(b.quote)requireField(validQuote(b.quote)&&b.quote.data.client===b.client&&b.quote.data.month===b.month,'关联报价')
    requireField(list(b.history??[],validQuote),'历史报价')
    delivery.validate(b)
    if(b.assembly)requireField(rev(b.assembly.edition)&&text(b.assembly.content)&&text(b.assembly.name),'组卷清单')
    materials(s,b)
  }
  return s
}
const api={catalog,seed,clientOf,grades,brands,folders,priceDoc,extract,createBid,checkBid,cents,money,quantity,gradeRate,target,sheet,summary,adjust,floorPrices,checkDraft,csv,previewImport,importCosts,conflicts,snapshot,linkBid,quoteStatus,materials,quoteCSV,checklist,draft,validateArchive,
  compareQuotes,quoteReview,nextRevision,archiveQuote,byDeadline,pendingQuotes,
  costCode,costTemplate,costImpact,costLog,impactLines,impactCSV,
  validDate,scheduleOptions,workPlan,
  library,fileNames,fileLabel,references,registerFile,verifyFile,materialInfo,
  draftBasis,draftIssues,latestDraft,customerFile,fileReview,prepareCustomerFile,assemblyChanged,prepareAssembly,
  monthComparison,monthCSV,impactByProduct,reviewMaterials,prepareCosts,matchesResolution,
  quoteFileCheck,recordQuoteFile,quoteFileNote,delivery}
if(typeof module==='object')module.exports=api
else root.Biz=api
})(globalThis)
