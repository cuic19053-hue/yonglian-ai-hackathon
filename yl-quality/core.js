/* 同一套纯规则供浏览器和 node --test 使用，不依赖网络或系统日期。 */
(function (root) {
  'use strict'
  const roles = ['采购', '品控', '加工', '仓储', '运输']
  const patterns = {
    '外观异常': ['黄叶','发黄','黄了','烂叶','腐烂','变色','发黑','枯萎','萎蔫','霉斑','外观'],
    '包装破损': ['碎','漏液','破裂','破损','开裂','破了','压坏','裂纹'],
    '异物': ['虫','异物','头发','塑料','杂质','石子'],
    '温度异常': ['温度','化冻','解冻','不冰','常温','偏热','失温'],
    '数量短缺': ['少了','缺斤','少送','短缺','缺货','少一','缺少'],
    '标签问题': ['标签','配料','标识','过敏','过期','保质期','生产日期','印刷'],
    '气味异常': ['异味','发酸','酸味','臭味','腥味'],
    '其他': []
  }
  const causes = ['采收与来料','验收遗漏','分拣与包装','库温管理','交接与运输','标签维护','其他原因']
  const channels = ['校园团餐','商超零售']
  const fields = {ingredients:'配料顺序', allergens:'过敏原提示', additives:'添加剂声明', nutrition:'营养标示'}
  const labelFields = {...fields, claim:'宣传用语'}
  const scoring={doc:['证明异常',15],soon:['证照临期',5],label:['标签差异',8],ticket:['近 30 天客诉',5],alert:['未排除线索',30],medium:['中风险起分',25],high:['高风险起分',60]}
  const defaultScore=()=>Object.fromEntries(Object.entries(scoring).map(([k,v])=>[k,v[1]]))
  const proof = ['主体资质','检测报告','批次合格证']
  const crops = {
    veg: ['上海青','青菜、小青菜、上海青菜','农残筛查','上海青','无','无','鲜蔬标示'],
    tom: ['番茄','西红柿、圣女果','农残筛查','番茄','无','无','鲜蔬标示'],
    egg: ['鲜鸡蛋','鸡蛋、鲜蛋','兽残筛查','鸡蛋','蛋类','无','每100g 蛋白质 13g'],
    sauce: ['芝麻酱','麻酱、芝麻调味酱','微生物检测','芝麻、水、食用盐','芝麻','无','每100g 蛋白质 16g'],
    berry: ['草莓','红颜草莓','农残筛查','草莓','无','无','鲜果标示']
  }
  const items = str => String(str||'').split(/[,、，､;；\n]+/).map(s=>s.trim()).filter(Boolean)
  const compact = v=>String(v||'').normalize('NFKC').replace(/\s/g,'').toUpperCase()
  const covers = (scope,target)=>items(scope).map(compact).includes(compact(target))
  const code = v=>String(v||'').normalize('NFKC').trim().toUpperCase()
  const need = (v,msg) => { if(!v) throw new Error(msg) }
  function required(obj,keys) {need(keys.every(k=>typeof obj[k]==='string' && obj[k].trim()),'请填写所有必填项，不能只输入空格')}
  function validDate(v) {
    return /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v
  }
  const days = (a,b) => Math.round((Date.parse(a)-Date.parse(b))/86400000)
  const product = b => crops[b.sku][0]
  const ruleKey = b => b.sku+'@'+b.channel
  const stage = t => t.closed ? '已结案' : gaps(t).length ? '查证中' : t.plan ? '待验证' : '待整改'
  const usable = v => !!compact(v) && !/原始记录未录入|^(?:待补证?|待核对?|无|未录入|[.。/—-]+)$/.test(compact(v))
  const routeRef = (b,i) => b.route[i]?.match(/\b(?:CG|JC|JG|W|PS)-\d{6}-\d{2,4}\b/)?.[0]||''
  // 只用明确填写的索引比对已登记的台账，不扫描自由描述猜测责任。
  function referenceWarnings(s,t,i,ref){
    const tokens=new Set(code(ref).match(/[A-Z0-9_-]+/g)||[])
    if(!tokens.size)return []
    const warnings=new Set()
    for(const b of Object.values(s.batches)){
      if(b.id!==t.batch&&tokens.has(b.id))warnings.add('索引包含其他批次 '+b.id)
      for(const [j,role] of roles.entries()){
        const known=routeRef(b,j)
        if(known&&tokens.has(known)&&(b.id!==t.batch||i!==j))
          warnings.add(known+' 已登记于 '+b.id+' 的'+role+'岗')
      }
    }
    return [...warnings]
  }
  const complete = c => c && ['核实正常','发现异常'].includes(c.result) && usable(c.note) && compact(c.actor) &&
    (c.ref===undefined || usable(c.ref)) // 早期查证只有说明。保留原文，不替它补编单号。
  function gaps(t){
    return roles.flatMap((role,i)=>{
      const c=t.checks[i]
      if(complete(c))return []
      return [{role,i,owner:c?.owner||role,need:c?.result==='待补证'?c.note:'核对'+['采购单及到货','抽检单及留样','加工单及分拣','库位及交接台账','运单及签收'][i]+'记录'}]
    })
  }
  const batchesOf = (s,id)=>Object.values(s.batches).filter(b=>b.vendor===id)
  const ticketsOf = (s,id)=>s.tickets.filter(t=>t.batch===id)
  const vendorOf = (s,b)=>s.vendors[b.vendor]
  function makeRule(sku,channel) {
    const [name,,metric,ingredients,allergens,additives,nutrition]=crops[sku]
    const retail=channel===channels[1]
    return {version:'V1.0',required:proof.join('、'),metric,ingredients,allergens,additives,
      nutrition: retail && sku==='veg' ? '每100g 能量 60kJ' : nutrition,
      banned:retail?'特供、零风险、治愈、第一':'特供、零风险、治愈、纯天然',
      scope:name}
  }
  function seed(){
    const s={schema:1,score:defaultScore(),day:'2026-12-15',warn:30,rules:{},vendors:{
      'GY-001':'青禾蔬菜基地','GY-002':'丰谷蛋品合作社','GY-003':'禾味食品厂','GY-004':'晴川果园'
    },batches:{},tickets:[],alerts:[],reviews:[],history:[]}
    for(const sku of Object.keys(crops)) for(const ch of channels) s.rules[sku+'@'+ch]=makeRule(sku,ch)
    function batch(id,sku,vendor,date,line,storage,route,temp,extra={}){
      const channel=sku==='sauce'||sku==='berry'?channels[1]:channels[0]
      const rule=s.rules[ruleKey({sku,channel})]
      const suffix=id.slice(3)
      const docs=proof.map((type,i)=>({type,no:['ZZ','JC','HG'][i]+'-'+suffix,
        scope:product({sku}),issuer:i===1?'澄江检测中心':s.vendors[vendor],
        issued:i===2?date:'2026-10-01',expires:i===0?'2027-10-01':'2027-01-31',
        metric:i===1?rule.metric:'',batch:i===2?id:'',source:'已核对'}))
      const b={id,date,sku,vendor,channel,docs,
        label:{...Object.fromEntries(Object.keys(fields).map(k=>[k,rule[k]])),claim:'原产地直供'},
        route:['采购单 CG-'+suffix+'，'+s.vendors[vendor]+'，到货数量与签收一致。','抽检单 JC-'+suffix+'，留样记录齐全，外观抽检无异常。',line+'，加工单 JG-'+suffix+'，已记录分拣与复称。',storage+'，记录 W-'+suffix+'，'+temp+'。',route+'，签收单 PS-'+suffix+'，交接温度见随车记录。'],
        nodes:[s.vendors[vendor],rule.metric,line,storage,route]}
      s.batches[id]=b
      if(extra.late) docs[1].expires='2026-12-12'
      if(extra.soon) docs[0].expires='2026-12-29'
      if(extra.wrong) Object.assign(docs[1],{scope:'鸭蛋',metric:'水分',source:'来源存疑'})
      if(extra.missing) docs.pop()
      if(sku==='sauce') Object.assign(b.label,{ingredients:'水、芝麻、食用盐',allergens:'未标示',claim:'纯天然，零风险'})
      return id
    }
    const a=batch('YR-261215-01','veg','GY-001','2026-12-15','2 号分拣线','3 号冷库','冷链 06 车','凌晨 04:10 温度 8.2℃，交接记录缺一页',{soon:true})
    const b=batch('YR-261215-02','egg','GY-002','2026-12-15','1 号包装线','常温 1 库','配送 02 车','库温 18℃',{late:true,wrong:true,missing:true})
    const c=batch('YR-261214-03','tom','GY-001','2026-12-14','1 号分拣线','1 号冷库','冷链 03 车','库温 5℃')
    const d=batch('YR-261213-01','sauce','GY-003','2026-12-13','灌装 A 线','常温 2 库','配送 07 车','库温 19℃',{late:true})
    const e=batch('YR-261211-02','berry','GY-004','2026-12-11','水果分装线','2 号冷库','冷链 03 车','库温 4℃')
    const f=batch('YR-261202-01','veg','GY-001','2026-12-02','2 号分拣线','3 号冷库','冷链 06 车','库温记录中断 40 分钟')
    const g=batch('YR-261121-01','veg','GY-001','2026-11-21','2 号分拣线','3 号冷库','冷链 06 车','交接班库温漏记')
    const names=['沈禾','李品','陈晨','周晓','姜远']
    function ticket(seq,batch,tm,customer,title,category,raw,count,reason,close){
      const lot=s.batches[batch],date=lot.date
      const checks=lot.route.map((evidence,i)=>i<count?{actor:names[i],ref:routeRef(lot,i),date,result:reason&&i===reason[0]?'发现异常':'核实正常',note:reason&&i===reason[0]?reason[1]:evidence}:null)
      const plan=reason?{cause:category==='标签问题'?'标签维护':causes[reason[0]],reason:reason[1],fix:reason[2],prevent:reason[3],owner:names[reason[0]],due:close||'2026-12-16',date}:null
      const closed=close?{actor:'林宁',note:'已复查整改台账与次日交接单，客户确认补货完成。',date:close}:null
      s.tickets.push({id:'KS-'+date.slice(2).replaceAll('-','')+'-'+seq,date,time:tm,customer,title,category,raw,batch,checks,plan,closed,actor:'林宁'})
    }
    ticket('02',a,'09:42','云栖小学食堂','上海青叶片发黄','外观异常','今天早上送到的上海青有好几筐叶片发黄、萎蔫，批次 YR-261215-01，请帮忙查一下原因。',3)
    ticket('01',b,'08:16','滨河园区餐厅','鲜鸡蛋破损','包装破损','两箱鸡蛋有破损，托盘边角被压坏。',1)
    ticket('01',c,'16:35','悦湖中学食堂','番茄数量短缺','数量短缺','番茄少了两袋，请核查分装记录。',5)
    ticket('01',d,'14:20','嘉邻超市城南店','芝麻酱标签遗漏','标签问题','芝麻酱标签没看到过敏原提示。',5,[2,'灌装线误取旧版标签','暂存并核对同版次库存','领用标签时双人核对版本'])
    ticket('01',e,'10:05','星桥生鲜店','草莓包装破损','包装破损','收货时发现外盒开裂。',5,[4,'周转筐堆叠挤压','补送一箱','增加隔板并复核码放高度'],'2026-12-12')
    ticket('01',f,'11:03','湖畔小学食堂','上海青叶片萎蔫','外观异常','上海青叶片萎蔫。',5,[3,'交班漏检库温','调换货品，补录温度','班组交接增加签收栏'],'2026-12-04')
    ticket('01',g,'08:19','云栖小学食堂','上海青出现黄叶','外观异常','青菜出现黄叶。',5,[3,'库温交接漏记','复核冷库记录并换货','增设温度交接表'],'2026-11-23')
    s.alerts.push({id:'FX-001',vendor:'GY-002',query:s.vendors['GY-002'],date:'2026-12-14',type:'抽检通报',note:'模拟通报 CJ-12，蛋品报告编号与存档记录不一致，需核对原件。'})
    return s
  }
  function identify(s,input){
    const raw=input.trim()
    need(raw,'请先粘贴投诉原文')
    const normalized=raw.normalize('NFKC').toUpperCase()
    const ids=[...new Set(normalized.match(/(?:[A-Z]{1,8}[-_][A-Z0-9_-]*\d[A-Z0-9_-]*|\b\d{6,}\b)/g)||[])]
    const explicit=[...normalized.matchAll(/批(?:次|号)(?:号|编号)?\s*[:：为是#]?\s*([A-Z0-9_-]+)/g)].map(m=>m[1])
    const references=[...new Set([...ids,...explicit])]
    const skus=Object.keys(crops).filter(k=>[crops[k][0],...items(crops[k][1])].some(w=>raw.includes(w)))
    const candidates=Object.values(s.batches).filter(b=>skus.includes(b.sku))
    const known=s.batches[references[0]]
    const warnings=[]
    let batch=''
    if(references.length>1) warnings.push('存在多个编号，请按签收单选首批，再勾选同一投诉的其他批次。未登记编号不会建单')
    else if(references.length && !known) warnings.push('编号未入库，请核对或先登记批次')
    else if(skus.length>1 || (known && skus.length && !skus.includes(known.sku))) warnings.push('商品与批次存在歧义，请核对原单')
    else if(known) batch=known.id
    else if(candidates.length===1) {batch=candidates[0].id;warnings.push('仅按商品匹配，需核实批次')}
    else warnings.push(candidates.length?'同一商品有多个批次，请按签收单选择':'未定位到批次，请人工选择')
    const hits=Object.entries(patterns).flatMap(([key,list])=>list.filter(w=>raw.includes(w)).map(w=>[key,w]))
    const category=hits[0]?.[0]||'其他'
    if(!hits.length) warnings.push('未命中类别词，请人工分类')
    if(new Set(hits.map(x=>x[0])).size>1) warnings.push('命中多类问题，请确认主要类别')
    let customer=raw.match(/(?:客户|门店|单位)\s*[:：]\s*([^，,。；;\n\s]+)/)?.[1]||raw.match(/^([\u4e00-\u9fa5]{2,14}(?:食堂|餐厅|超市|商店|生鲜店|学校))/)?.[1]||''
    const name=batch?product(s.batches[batch]):skus.length===1?crops[skus[0]][0]:''
    return {raw,batch,customer,category,title:name+(category==='其他'?'客诉':category),warnings,references,
      evidence:[references.join('、'),skus.map(k=>crops[k][0]).join('、'),hits.map(x=>x[1]).join('、')].filter(Boolean).join(' / ')}
  }
  function createTicket(s,input,time){
    required(input,['customer','raw','title','actor','batch','category'])
    need(Object.hasOwn(s.batches,input.batch)&&Object.hasOwn(patterns,input.category),'请选择有效批次和问题类别')
    need(input.confirm,'请确认已人工核对批次和原文')
    need(!s.tickets.some(t=>t.batch===input.batch && compact(t.raw)===compact(input.raw)),'该批次已有相同原文的工单，请先核对，避免重复受理')
    const id='KS-'+s.day.slice(2).replaceAll('-','')+'-'+String(1+s.tickets.filter(t=>t.date===s.day).length).padStart(2,'0')
    const {customer,raw,title,actor,batch,category}=input
    const t={id,customer,raw,title,actor,batch,category,date:s.day,time,checks:roles.map(()=>null),plan:null,closed:null}
    s.tickets.unshift(t)
    return t
  }
  const complaintId=t=>t.complaint||t.id
  function complaint(s,t){
    const id=complaintId(t)
    const tickets=s.tickets.filter(x=>complaintId(x)===id)
    const mentioned=identify(s,t.raw).references.filter(x=>/^YR-\d{6}-\d{2,4}$/.test(x))
    const unmatched=mentioned.filter(x=>!tickets.some(o=>o.batch===x))
    return {id,tickets,unmatched}
  }
  // 先在副本逐批校验编号和原文。任一失败都不写入主列表。
  function receive(s,input,extra,time){
    const ids=[input.batch,...extra]
    need(new Set(ids).size===ids.length,'请勿重复勾选首批或相同批次')
    const pending={...s,tickets:s.tickets.slice()}
    const created=ids.map(batch=>createTicket(pending,{...input,batch},time))
    for(const t of created.slice(1))t.complaint=created[0].id
    s.tickets=pending.tickets
    return created[0]
  }
  function addToComplaint(s,original,data,time){
    need(s.tickets.includes(original),'找不到原工单')
    const {customer,raw,title,category}=original
    const {batch,actor,confirm}=data
    const t=createTicket(s,{customer,raw,title,category,batch,actor,confirm},time)
    t.complaint=complaintId(original)
    return t
  }
  function verify(s,t,i,data){
    need(Number.isInteger(i)&&roles[i]&&!t.plan&&!t.closed,'当前工单不能修改查证记录')
    required(data,['actor','note'])
    const {actor,note,result}=data
    if(result==='待补证'){
      required(data,['owner'])
      t.checks[i]={actor,note,result,owner:data.owner,date:s.day}
      return
    }
    need(['核实正常','发现异常'].includes(result),'请确认岗位查证结论')
    const ref=data.ref??routeRef(s.batches[t.batch],i)
    need(usable(note)&&usable(ref),'请填写实际凭据编号或位置和核实结果，缺记录可先选“待补证”')
    const alerts=referenceWarnings(s,t,i,ref)
    if(alerts.length)need(usable(data.shared),'索引与其他批次或岗位重合，请更正或说明为何共用')
    t.checks[i]={actor,note,result,ref,date:s.day,...(alerts.length?{shared:data.shared,alerts}:{})}
  }
  // 未锁单可以退回。废止的方案和逐案比对随变更留档，不沿用到新证据上。
  function returnToChecks(s,t,data){
    need(t.plan&&!t.closed,'仅可退回待复验的工单')
    required(data,['actor','note'])
    log(s,data.actor,'退回补查',t.id,{plan:t.plan,comparisons:t.comparisons||[],follow:t.follow},data)
    t.returned={actor:data.actor,note:data.note,date:s.day}
    t.plan=null
    t.comparisons=[]
    delete t.follow
  }
  // 草稿只引用已登记的异常和复发计数。没有异常时留空根因，避免把客户描述写成事实。
  function suggest(s,t) {
    need(!gaps(t).length&&!t.closed,'请在查证齐全后、结案前生成草稿')
    const actions=[
      ['核对采购单、进货凭证和原料批次，向供应商索取说明','按批次留存供方交付凭证，复核到货差异'],
      ['复查留样编号、抽检记录及验收依据，记录复核结果','增设验收异常登记与复核签字'],
      ['复查分拣、包装和复称工单，核对同批次出库记录','对分拣和封装交接单执行双人复核'],
      ['复核库位、温度与交接记录，标记并追查记录缺口','交班时逐项核对温度台账，异常记录由下一班复签'],
      ['核查装车、在途和交接凭据，向收货方复核到货情况','交接时留存签收与在途记录，补齐异常反馈栏']
    ]
    const hits=t.checks.flatMap((c,i)=>c.result==='发现异常'?[i]:[])
    const prior=recurrence(s,t).prior.length
    const label=t.category==='标签问题'
    const basis=hits.map(i=>roles[i]+'记录「'+t.checks[i].note.slice(0,65)+'」').join('，')
    const fix=hits.map(i=>actions[i][0])
    const prevent=hits.map(i=>actions[i][1])
    if(label){fix.push('核对实际标签与该渠道标准，登记版次差异');prevent.push('启用标签版次清单并记录领用复核人')}
    if(!fix.length){
      fix.push('向客户补充索取'+t.category+'的照片、签收凭证并对照该批次记录')
      prevent.push('复盘本次五岗记录，补充涉及'+t.category+'的查证要点')
    }
    if(prior)prevent.push('复查此前 '+prior+' 单同类客诉的整改执行情况，记录复查日期和结果')
    return {cause:'',reason:'',observations:basis,
      fix:t.batch+'　'+fix.join('。')+'。',prevent:prevent.join('。')+'。',
      basis:'异常岗位 '+(hits.map(i=>roles[i]).join('、')||'无')+'，问题类别 '+t.category+'，此前同类结案 '+prior+' 单。'}
  }
  function plan(s,t,data){
    need(!gaps(t).length&&!t.closed,'请先完成五岗查证，结案后不可修改')
    required(data,['owner','reason','fix','prevent','cause','due'])
    if(data.draft)need(data.confirm,'请先核实草稿中的原因和措施')
    need(causes.includes(data.cause),'请选择原因分类')
    need(validDate(data.due)&&data.due>=s.day,'整改期限不能早于演示日')
    for(const key of ['verifyDue','callDue']){
      if(data[key])need(validDate(data[key])&&data[key]>=s.day,'复验和回访期限不能早于演示日')
    }
    if(t.plan){
      log(s,data.owner,'更正整改方案',t.id,{plan:t.plan,comparisons:t.comparisons||[],follow:t.follow},data)
      t.comparisons=[]
      delete t.follow
    }
    t.plan={...data,date:s.day}
  }
  const verdicts=['同因','异因','证据不足']
  function comparisonEntry(s,t,id,data){
    const prior=recurrence(s,t).history.find(o=>o.id===id)
    need(prior,'只能核对此前已结案的同类工单')
    required(data,['actor','note','role','verdict'])
    const {actor,note,role,verdict}=data,i=roles.indexOf(role)
    need(verdicts.includes(verdict)&&i>=0&&data.confirm,'请人工确认比对结论和证据岗位')
    need(usable(note),'请说明两批凭据之间的联系或差异')
    if(verdict==='同因'){
      need(prior.plan?.cause===t.plan.cause,'分类不同，请先复核原因分类')
      need(complete(prior.checks[i]),'上单该岗缺证，不能认定同因')
    }
    const entry={id,actor,note,role,verdict,date:s.day}
    if(verdict==='证据不足'){
      entry.owner=data.owner?.trim()||actor
      entry.due=data.due||s.day
      need(validDate(entry.due)&&entry.due>=s.day,'追查日期不能早于演示日')
    }
    return entry
  }
  function compare(s,t,id,data){
    need(t.plan&&!t.closed&&!gaps(t).length,'请先完成查证并保存整改方案，已结案不能修改')
    const previous=t.comparisons?.find(c=>c.id===id)
    const entry=comparisonEntry(s,t,id,data)
    if(previous)log(s,data.actor,'更正逐案比对',t.id,previous,entry)
    t.comparisons=[entry,...(t.comparisons||[]).filter(c=>c.id!==id)]
  }
  // 已结案的原因、五岗及原比对保持不变，补充材料独立按两张工单归档。
  function supplements(s,t,id){
    return (s.addenda||[]).filter(x=>x.ticketId===t.id&&(!id||x.id===id))
  }
  function supplement(s,t,id,data){
    need(t.closed&&t.comparisons?.some(c=>c.id===id&&c.verdict==='证据不足'),'仅可追查结案时证据不足的比对')
    need(usable(data.ref),'请填写新增凭据或查证记录的索引')
    const entry=comparisonEntry(s,t,id,data)
    s.addenda??=[]
    s.addenda.unshift({...entry,ref:data.ref,ticketId:t.id})
  }
  function openComparisons(s){
    return s.tickets.flatMap(t=>{
      if(!t.comparisons?.length)return []
      const r=recurrence(s,t)
      return r.history.flatMap(o=>{
        const c=r.compared.get(o.id)
        if(c?.verdict!=='证据不足')return []
        const owner=c.owner||c.actor,due=c.due||c.date
        return [{t,o,c,owner,due,overdue:due<s.day}]
      })
    }).sort((a,b)=>a.due.localeCompare(b.due))
  }
  // 复验与回访可以由不同岗位、在不同日期办理；失败记录不能被结案表单跳过。
  const followTypes={
    verification:{label:'复验',owner:'verifier',due:'verifyDue',role:'品控岗',pass:'通过',retry:'未通过'},
    contact:{label:'回访',owner:'caller',due:'callDue',role:'客诉岗',pass:'已回访',retry:'待重联'}
  }
  // 按本批材料和相关限制比对。日期流逝、其他批次改字、未生效标准本身不触发。
  function verificationBasis(s,t){
    const b=s.batches[t.batch],r=s.rules[ruleKey(b)],a=inspect(s,b)
    const rows=[['客户渠道',b.channel],['标准',r.version+(r.effective?' / '+r.effective:'')]]
    for(const d of a.docs){
      const x=d.doc
      const issues=d.problems.map(p=>p.startsWith('已过期')?'已过期':p)
      rows.push(['证明 · '+d.type,x?[x.no,'R'+(x.revision||1),...issues].join(' '):'未提交'])
    }
    for(const [key,title] of Object.entries(labelFields))rows.push(['实标 · '+title,b.label[key]||'未录入'])
    const riskInfo=risk(s,b.vendor)
    rows.push(['待核线索',riskInfo.alerts.map(a=>a.id+' '+(a.review?.result||'待核对')).join('、')||'无'])
    rows.push(['准入限制',blocks(s,b).join('，')||'无'])
    return Object.fromEntries(rows)
  }
  function verificationChanges(s,t){
    if(t.closed)return t.closed.changes||[]
    const check=t.follow?.verification
    if(check?.result!=='通过')return []
    if(!check.basis)return ['早期复验记录缺少当时的材料清单，请人工核对']
    const now=verificationBasis(s,t)
    return differences(check.basis,now,Object.fromEntries(Object.keys({...check.basis,...now}).map(k=>[k,k])))
  }
  function followUp(s,t,kind,data){
    need(t.plan&&!t.closed&&!gaps(t).length&&Object.hasOwn(followTypes,kind),'请在完成查证并保存方案后、结案前登记')
    const type=followTypes[kind],{actor,note,result,ref,next}=data
    required(data,['actor','note','result'])
    need(usable(note)&&[type.pass,type.retry].includes(result)&&data.confirm,'请核实处理结果并确认')
    if(kind==='verification')need(usable(ref),'请记录复验凭据')
    if(result===type.retry)need(validDate(next)&&next>=s.day,'请填写不早于演示日的重试日期')
    const entry={actor,note,result,ref,date:s.day,next:result===type.retry?next:''}
    if(kind==='verification')entry.basis=verificationBasis(s,t)
    t.follow??={}
    log(s,actor,'登记'+type.label,t.id,t.follow[kind]||null,entry)
    t.follow[kind]=entry
  }
  function tasks(s,t){
    if(!t.plan||t.closed||gaps(t).length)return []
    return Object.entries(followTypes).map(([kind,type])=>{
      const record=t.follow?.[kind],owner=t.plan[type.owner]||type.role
      const due=record?.next||t.plan[type.due]||t.plan.due,done=record?.result===type.pass
      const overdue=!done&&due<s.day
      const text=type.label+' · '+owner+' · '+(done?record.result+' '+record.date:
        (record?record.result+'，重试 ':'期限 ')+due+(overdue?' 已逾期':due===s.day?' 今日到期':''))
      return {kind,record,owner,due,done,overdue,text}
    })
  }
  function close(s,t,input){
    need(t.plan&&!t.closed,'请先保存整改方案，已结案工单不能重复结案')
    need(!gaps(t).length,'五岗仍缺凭据，请退回补查')
    const data={...input}
    for(const {kind,record,done} of tasks(s,t)){
      if(!record)continue
      need(done,followTypes[kind].label+'尚未完成，请先登记重试结果')
      if(kind==='verification')Object.assign(data,{actor:record.actor,ref:record.ref,note:record.note})
      else Object.assign(data,{caller:record.actor,feedback:record.note})
    }
    required(data,['actor','note'])
    need(data.confirm,'请确认整改已经复验通过')
    need(usable(data.ref)&&usable(data.note)&&usable(data.feedback)&&compact(data.caller),'请分别记录复验凭据、实际结果、回访人和客户反馈')
    const r=recurrence(s,t)
    need(!r.latest||r.compared.has(r.latest.id),'请先比对上次整改，可如实记录证据不足')
    const b=s.batches[t.batch],holds=blocks(s,b),changes=verificationChanges(s,t)
    if(holds.length)need(usable(data.disposition),'该批尚有准入疑点，请记录移交对象和处理情况。结案不能解除准入限制')
    if(changes.length)need(usable(data.disposition),'复验后材料或限制有变化，请复核后说明对本次整改的影响')
    const {actor,note,ref,caller,feedback,disposition}=data
    t.closed={actor,note,ref,caller,feedback,disposition,changes,date:s.day,
      verifiedOn:t.follow?.verification?.date||s.day,contactedOn:t.follow?.contact?.date||s.day,
      snapshot:JSON.parse(JSON.stringify({batch:b,rule:s.rules[ruleKey(b)],warn:s.warn,holds,inspection:inspect(s,b),
        alerts:s.alerts.filter(a=>a.vendor===b.vendor),status:status(s,'batch',b.id)}))}
  }
  function recurrence(s,t){
    const b=s.batches[t.batch]
    const group=s.tickets.filter(o=>{
      const x=s.batches[o.batch]
      return x.vendor===b.vendor && x.sku===b.sku && t.category===o.category
    })
    const inWindow=o=>days(s.day,o.date)>=0 && days(s.day,o.date)<30
    const related=group.filter(inWindow)
    const history=group.filter(o=>complaintId(o)!==complaintId(t)&&o.closed&&o.closed.date<t.date)
      .sort((a,b)=>b.closed.date.localeCompare(a.closed.date)||b.id.localeCompare(a.id))
    const prior=history.filter(inWindow)
    const compared=new Map((t.comparisons||[]).map(c=>[c.id,c]))
    if(t.closed)for(const c of supplements(s,t).reverse())compared.set(c.id,c)
    const sameClass=prior.filter(o=>o.plan?.cause&&o.plan.cause===t.plan?.cause)
    const same=sameClass.filter(o=>compared.get(o.id)?.verdict==='同因')
    return {related,prior,same,sameClass,history,latest:history[0],compared}
  }
  function inspect(s,b) {
    const rule=s.rules[ruleKey(b)],docs=[],labels=[]
    for(const type of new Set([...items(rule.required),...b.docs.map(d=>d.type)])){
      const doc=b.docs.find(d=>d.type===type)
      const problems=[],tips=[]
      if(!doc) problems.push('未提交')
      else{
        const left=days(doc.expires,s.day)
        if(!validDate(doc.issued)||!validDate(doc.expires)||doc.issued>doc.expires) problems.push('日期无效')
        else if(doc.issued>s.day) problems.push('尚未生效')
        else if(left<0) problems.push('已过期 '+(-left)+' 天')
        else if(left<=s.warn) tips.push(left?'距到期 '+left+' 天':'今日到期')
        if(!covers(doc.scope,rule.scope)) problems.push('范围应含「'+rule.scope+'」')
        if(type==='检测报告'){
          const missing=items(rule.metric).filter(m=>!items(doc.metric).map(compact).includes(compact(m)))
          if(missing.length) problems.push('缺指标「'+missing.join('、')+'」')
          if(doc.batch&&!items(doc.batch).map(code).includes(b.id))problems.push('报告列明批次不含 '+b.id)
          if(doc.vendor&&!items(doc.vendor).map(code).includes(b.vendor))problems.push('报告列明供方不含 '+b.vendor)
        }
        if(type==='批次合格证' && code(doc.batch)!==b.id) problems.push('合格证批号不符')
        if(doc.source!=='已核对') problems.push(doc.source+'，需核原件')
      }
      const owner=type==='主体资质'?'供应商管理':type==='检测报告'?'品控':'采购'
      const target='范围含「'+rule.scope+'」'+(type==='检测报告'?'，指标含「'+rule.metric+'」':type==='批次合格证'?'，对应 '+b.id:'')
      const limits=type==='检测报告'&&doc?'。'+(doc.batch?'所列批次须含 '+b.id:'批次限定未登记')+'，'+(doc.vendor?'所列供方须含 '+b.vendor:'供方限定未登记')+'，以原件复核为准':''
      const basis=target+'。'+(doc?'按 '+s.day+' 核对起止日和来源登记':'请向供方索取')+limits
      const remaining=doc&&validDate(doc.expires)&&validDate(doc.issued)&&doc.issued<=s.day&&doc.issued<=doc.expires
        ?days(doc.expires,s.day):null
      docs.push({type,doc,problems,tips,owner,basis,remaining})
    }
    for(const [key,name] of Object.entries(labelFields)){
      const actual=b.label[key],expected=key==='claim'?'避用 '+rule.banned:rule[key]
      const bad=key==='claim'?items(rule.banned).filter(k=>compact(actual).includes(compact(k))):[]
      const ok=!!actual && (key==='claim'?!bad.length:compact(actual)===compact(expected))
      labels.push({name,expected,actual,problem:ok?'':!actual?'未录入':bad.length?'命中 '+bad.join('、'):'字段不一致'})
    }
    const errors=docs.filter(d=>d.problems.length).length+labels.filter(l=>l.problem).length
    return {docs,labels,errors,tips:docs.filter(d=>d.tips.length).length}
  }
  // 以供应商编号为边界，列出当前登记版本。相同证明在不同批次的适用性分别核验。
  function deadlines(s,id){
    return batchesOf(s,id).flatMap(b=>inspect(s,b).docs.flatMap((d,index)=>{
      const left=d.remaining
      if(left===null||left>s.warn)return []
      const state=left<0?'已过期 '+(-left)+' 天':left===0?'今日到期':'距到期 '+left+' 天'
      return [{batch:b.id,product:product(b),channel:b.channel,index,state,...d}]
    })).sort((a,b)=>a.remaining-b.remaining||a.batch.localeCompare(b.batch)||a.index-b.index)
  }
  function risk(s,id){
    const lots=batchesOf(s,id)
    const audits=lots.map(b=>inspect(s,b))
    const complaints=s.tickets.filter(t=>s.batches[t.batch].vendor===id && days(s.day,t.date)<30 && s.day>=t.date)
    const alerts=s.alerts.filter(a=>a.vendor===id&&!a.release&&a.review?.result!=='排除')
    const w=s.score
    const parts=[
      ['证明异常',audits.reduce((n,a)=>n+a.docs.filter(d=>d.problems.length).length,0),w.doc],
      ['证照临期',audits.reduce((n,a)=>n+a.tips,0),w.soon],
      ['标签差异',audits.reduce((n,a)=>n+a.labels.filter(d=>d.problem).length,0),w.label],
      ['近 30 天客诉',complaints.length,w.ticket],
      ['未排除线索',alerts.length,w.alert]
    ]
    const score=Math.min(100,parts.reduce((n,[,count,weight])=>n+count*weight,0))
    const level=score>=w.high?'高风险':score>=w.medium?'中风险':'低风险'
    return {score,level,parts,complaints,alerts}
  }
  function matchVendor(s,query){
    return Object.keys(s.vendors).find(id=>[id,s.vendors[id]].map(compact).includes(compact(query)))
  }
  function addAlert(s,data){
    required(data,['query','type','note'])
    const vendor=matchVendor(s,data.query)
    need(vendor,'未精确匹配供应商全称或编号，请核对后录入')
    need(!s.alerts.some(a=>a.vendor===vendor&&compact(a.note)===compact(data.note)),'已存在同一条线索')
    s.alerts.unshift({...data,date:s.day,id:'FX-'+String(s.alerts.length+1).padStart(3,'0'),vendor})
    return vendor
  }
  function resolveAlert(s,a,data){
    required(data,['actor','note'])
    need(['排除','确认关联'].includes(data.result)&&!a.review,'请选择有效结论，已核对的线索不能重复处理')
    a.review={...data,date:s.day}
  }
  function releaseAlert(s,a,data){
    need(a.review?.result==='确认关联'&&!a.release,'仅可复核尚未解除的关联预警')
    required(data,['actor','note'])
    need(data.confirm,'请确认已核查整改凭据')
    a.release={date:s.day,actor:data.actor,note:data.note}
  }
  function vendorDecision(s,id){
    return s.reviews.find(r=>r.type==='vendor'&&r.id===id)?.result||''
  }
  function settings(s,data){
    need(validDate(data.day)&&data.day>=s.day,'演示日期不能早于当前日期')
    need(String(data.warn).trim()!==''&&Number.isInteger(+data.warn)&&+data.warn>=0&&+data.warn<=365,'临期提醒应为 0 到 365 的整数')
    const score={}
    for(const k of Object.keys(scoring)){
      need(Number.isInteger(+data[k])&&+data[k]>0&&+data[k]<=100,'各项分值应为 1 到 100 的整数')
      score[k]=+data[k]
    }
    need(score.medium<score.high,'中风险起分须低于高风险起分')
    log(s,'演示设置','调整日期及评分标准','全局',[s.day,s.warn,s.score],[data.day,+data.warn,score])
    s.day=data.day;s.warn=+data.warn;s.score=score
    for(const [key,queue] of Object.entries(s.scheduled||{})){
      while(queue.length&&queue[0].effective<=s.day){
        const r=queue.shift()
        log(s,r.actor,'演示标准到期生效',key,s.rules[key],r)
        s.rules[key]=r
      }
    }
  }
  function evidence(s,type,id){
    const vendor=type==='batch'?s.batches[id].vendor:id
    const lots=batchesOf(s,vendor)
    return {day:s.day,warn:s.warn,score:s.score,risk:risk(s,vendor).score,
      decision:type==='batch'?vendorDecision(s,vendor):null,vendor:s.vendors[vendor],lots:lots.map(b=>({batch:b,rule:s.rules[ruleKey(b)]})),
      complaints:risk(s,vendor).complaints.map(t=>[t.id,t.category,stage(t)]),alerts:s.alerts.filter(a=>a.vendor===vendor)}
  }
  // 快照保留供方全貌。批次决定只比较本批材料及供方共同条件。
  function reviewBasis(snapshot,type,id){
    if(type!=='batch')return snapshot
    const {risk,score,lots,...rest}=snapshot
    return {...rest,score,highRisk:risk>=(score||defaultScore()).high,lots:lots.filter(x=>x.batch.id===id)}
  }
  function status(s,type,id){
    const record=s.reviews.find(r=>r.type===type&&r.id===id)
    if(!record) return '待复审'
    if(type==='batch'&&record.result==='模拟通过'&&blocks(s,s.batches[id]).length)return '需复审'
    return JSON.stringify(reviewBasis(evidence(s,type,id),type,id))===JSON.stringify(reviewBasis(record.evidence,type,id))?record.result:'需复审'
  }
  const ruleFields={version:'版本',effective:'生效日',scope:'适用范围',required:'必交证明',metric:'检测指标',...fields,banned:'宣传避用词'}
  function differences(a,b,fields){
    return Object.entries(fields).flatMap(([key,title])=>(a?.[key]??'')===(b?.[key]??'')?[]:[title+' '+(a?.[key]??'未记录')+' → '+(b?.[key]??'未记录')])
  }
  function reviewChanges(s,type,id){
    const last=s.reviews.find(r=>r.type===type&&r.id===id)
    if(!last)return []
    const current=evidence(s,type,id)
    const before=reviewBasis(last.evidence,type,id),after=reviewBasis(current,type,id)
    const changed=(a,b)=>JSON.stringify(a)!==JSON.stringify(b)
    const uncovered=type==='batch'&&last.result==='模拟通过'&&blocks(s,s.batches[id]).length
    if(!changed(before,after)&&!uncovered)return []
    const out=differences(before,after,{day:'核对日期',warn:'临期天数',risk:'供方评分',decision:'供方决定'})
    if(before.highRisk!==after.highRisk)out.push('供方评分 '+last.evidence.risk+' → '+current.risk+'，'+(after.highRisk?'进入':'退出')+'高风险')
    if(uncovered&&!last.findings)out.push('当前核验发现旧决定未覆盖的疑点，请复核原始凭据')
    if(uncovered&&last.findings&&!changed(before,after))out.push('存在新的准入限制，请复核原始凭据')
    if(changed(before.score,after.score))out.push('评分参数已调整')
    if(changed(before.complaints,after.complaints))out.push('近 30 天客诉清单或工单状态变化')
    if(changed(before.alerts,after.alerts))out.push('线索状态或依据变化 · '+after.alerts.filter(a=>changed(a,before.alerts.find(x=>x.id===a.id))).map(a=>a.id).join('、'))
    for(const {batch:b,rule} of after.lots){
      const old=before.lots.find(x=>x.batch.id===b.id)
      if(!old){out.push('供方新增批次 '+b.id);continue}
      if(!changed(old,{batch:b,rule}))continue
      const x=old.batch
      const details=differences(x,b,{channel:'客户渠道'})
      if(!details.length&&b.channelRevision!==x.channelRevision)details.push('渠道曾调整')
      details.push(...differences(old.rule,rule,ruleFields),...differences(x.label,b.label,labelFields).map(d=>'实标 '+d))
      for(const doc of b.docs){
        const prev=x.docs.find(d=>d.type===doc.type)
        if(changed(doc,prev))details.push(doc.type+' '+(prev?'R'+(prev.revision||1)+' → ':'新增 ')+'R'+(doc.revision||1)+' · '+doc.no+
          (prev?' '+differences(prev,doc,{no:'编号',issuer:'出具方',scope:'范围',metric:'指标',batch:'批次',vendor:'供方',issued:'签发日',expires:'到期日',source:'来源'}).join('，'):''))
      }
      out.push((type==='batch'&&b.id!==id?'同供方 ':'')+b.id+' · '+(details.join('，')||'登记信息变化'))
    }
    return out.length?out:['关联资料变化，请与上次快照核对']
  }
  function blocks(s,b){
    const reasons=[]
    if(inspect(s,b).errors) reasons.push('存在未消除的证明或标签差异')
    if(risk(s,b.vendor).level==='高风险') reasons.push('供应商高风险')
    if(risk(s,b.vendor).alerts.length) reasons.push('存在未排除的预警')
    if(vendorDecision(s,b.vendor)==='暂停合作') reasons.push('供应商暂停合作')
    return reasons
  }
  function review(s,type,id,data){
    required(data,['actor','note','result'])
    need(data.confirm,'请人工确认复审决定')
    need(type==='batch'?Object.hasOwn(s.batches,id):type==='vendor'&&Object.hasOwn(s.vendors,id),'复审对象无效')
    const outcomes=type==='batch'?['退回补正','模拟通过']:['持续观察','暂停合作','维持合作']
    need(outcomes.includes(data.result),'请选择复审结论')
    if(type==='batch'&&data.result==='模拟通过'){
      const reasons=blocks(s,s.batches[id])
      need(!reasons.length,reasons.join('，'))
    }
    if(type==='vendor'&&data.result==='维持合作') need(!risk(s,id).alerts.length && risk(s,id).level!=='高风险','高风险或预警未排除，不能直接维持合作')
    const snapshot=evidence(s,type,id)
    const findings=Object.fromEntries(snapshot.lots.map(({batch})=>[batch.id,inspect(s,batch)]))
    s.reviews.unshift(JSON.parse(JSON.stringify({type,id,result:data.result,actor:data.actor,note:data.note,date:s.day,evidence:snapshot,findings})))
  }
  function log(s,actor,action,ref,before,after){
    s.history.unshift({date:s.day,actor,action,ref,before:JSON.stringify(before),after:JSON.stringify(after)})
  }
  function updateDoc(s,b,type,data){
    need(type!==proof[0]||!credentialLink(s,b),'共用资质须先预览共同换证或单批改证')
    const next=prepareDoc(s,b,type,data)
    if(type===proof[0])flagSameNumber(s,b,next,[b.id])
    putDoc(s,b,next)
  }
  function prepareDoc(s,b,type,data){
    required(data,['no','issuer','scope','issued','expires','source','actor'])
    need(validDate(data.issued)&&validDate(data.expires)&&data.issued<=data.expires,'请检查签发日和到期日')
    need(['待核对','来源存疑','已核对'].includes(data.source),'请核对来源')
    if(type==='检测报告') required(data,['metric'])
    if(type==='批次合格证') required(data,['batch'])
    const i=b.docs.findIndex(d=>d.type===type)
    return {...data,type,revision:i<0?1:(b.docs[i].revision||docVersions(s,b,type).length)+1,recorded:s.day}
  }
  function putDoc(s,b,doc){
    const i=b.docs.findIndex(d=>d.type===doc.type)
    if(doc.type===proof[0]){
      for(const c of pendingChecks(s,b)){
        if(code(doc.no)!==code(c.oldNo))c.ended='目标已改号'
      }
    }
    log(s,doc.actor,'维护'+doc.type,b.id,b.docs[i]||null,doc)
    if(i<0) b.docs.push(doc)
    else b.docs[i]=doc
  }
  // 共用关系仅取自人工登记的事件，证号、出具方、供方名称均不是关联键。
  const subject=b=>b.docs.find(d=>d.type===proof[0])
  const subjectData=({no,issuer,scope,issued,expires,source})=>({no,issuer,scope,issued,expires,source})
  function sameNumber(s,b){
    const no=code(subject(b)?.no)
    return !no?[]:batchesOf(s,b.vendor).filter(x=>x.id!==b.id&&code(subject(x)?.no)===no)
  }
  // 旧号相同仅供查证。同号再保存不消除线索，不加入风险或放行规则。
  function checkState(s,c){
    if(c.resolution)return '已核实无需跟换'
    return c.ended||'待核同号'
  }
  function pendingChecks(s,b){
    return (s.credentialChecks||[]).filter(c=>c.target===b.id&&checkState(s,c)==='待核同号')
  }
  function flagSameNumber(s,b,next,ids){
    const old=subject(b)
    if(!old||JSON.stringify(subjectData(old))===JSON.stringify(subjectData(next)))return
    for(const x of sameNumber(s,b)){
      if(ids.includes(x.id))continue
      for(const c of pendingChecks(s,x))if(c.from===b.id)c.ended='已有后续提示'
      s.credentialChecks??=[]
      s.credentialChecks.unshift({id:'HZ-'+(s.credentialChecks.length+1),vendor:b.vendor,from:b.id,
        target:x.id,revision:subject(x).revision||1,oldNo:old.no,no:next.no,sourceRevision:next.revision,
        date:s.day,actor:next.actor})
    }
  }
  function resolveCredentialCheck(s,id,data){
    const c=s.credentialChecks?.find(x=>x.id===id)
    need(c&&checkState(s,c)==='待核同号','请刷新后核对当前版本')
    required(data,['actor','ref','note'])
    need(usable(data.ref)&&usable(data.note),'请记录原件索引与无需跟换的依据')
    need(data.confirm,'请人工确认本次无需跟换')
    c.resolution={actor:data.actor,ref:data.ref,note:data.note,date:s.day,revision:subject(s.batches[c.target]).revision||1}
  }
  function credentialEvent(s,b){
    return s.credentialEvents?.find(a=>a.vendor===b.vendor&&a.rows.some(r=>r.id===b.id))
  }
  function credentialLink(s,b){
    const a=credentialEvent(s,b)
    return a?.action==='单批改证'?undefined:a
  }
  function credentialWork(s,b){
    const a=credentialEvent(s,b)
    if(!a)return
    const row=a.rows.find(r=>r.id===b.id),d=subject(b)
    if(row.origin||row.revision!==(d?.revision||1))return
    const prior=s.reviews.find(r=>r.type==='batch'&&r.id===b.id)
    const lot=prior?.evidence.lots.find(x=>x.batch.id===b.id)?.batch
    if(lot&&subject(lot)?.revision===row.revision)return
    return a.action+' · '+a.group+' · '+(row.oldNo||'缺件')+' → '+d.no+' R'+row.revision+' · '+(prior?'需复审':'待首审')
  }
  function credentialRows(s,vendor){
    return batchesOf(s,vendor).map(b=>{
      const link=credentialLink(s,b),work=credentialWork(s,b),checks=pendingChecks(s,b)
      const d=inspect(s,b).docs.find(x=>x.type===proof[0]),state=status(s,'batch',b.id)
      const details=[d?.problems.length?'供应商管理补证 · '+d.problems.join('，'):work?'品控核实原件与批次条件':'',
        ...blocks(s,b),...(!work&&state==='需复审'?reviewChanges(s,'batch',b.id):[])]
      const registration=(link?link.group+' 第 '+link.edition+' 版':'未共用')+' · '+(d?.doc?.no||'缺件')
      return {b,work,checks,registration,state,text:details.filter(Boolean).join('，')}
    }).sort((a,b)=>Number(!!b.work)-Number(!!a.work)||b.checks.length-a.checks.length)
  }
  const withSubject=(b,doc)=>({...b,docs:[...b.docs.filter(d=>d.type!==proof[0]),doc]})
  const subjectCheck=(s,b,doc)=>inspect(s,withSubject(b,doc)).docs.find(x=>x.type===proof[0])
  function shareOptions(s,b){
    const doc=subject(b)
    if(!doc)return []
    const source=subjectCheck(s,b,doc)
    return batchesOf(s,b.vendor).filter(x=>x!==b).map(x=>{
      const link=credentialLink(s,x),d=subjectCheck(s,x,doc)
      const reasons=link?['已共用 '+link.group]:source.problems.length?['请先核实来源批次资质',...source.problems]:d.problems
      return {id:x.id,oldNo:subject(x)?.no,rule:s.rules[ruleKey(x)],reasons,tips:d.tips}
    })
  }
  function shareCredential(s,b,ids,data){
    need(s.batches[b.id]===b&&subject(b),'请先登记来源批次主体资质')
    need(Array.isArray(ids)&&ids.length&&ids.length===new Set(ids).size,'请勾选要共用的批次，每批只选一次')
    const options=shareOptions(s,b)
    for(const id of ids){
      const row=options.find(x=>x.id===id)
      need(row,'只能选择同一供应商的其他批次')
      need(!row.reasons.length,id+' · '+row.reasons.join('，'))
    }
    const link=credentialLink(s,b)
    return applyCredential(s,b,'共用登记',ids,subject(b),data,link)
  }
  function renewalTargets(s,b,action){
    const link=credentialLink(s,b)
    need(s.batches[b.id]===b&&link,'请核对共用关系')
    need(['共同换证','单批改证'].includes(action),'请选择换证范围')
    return action==='单批改证'?[b.id]:batchesOf(s,b.vendor).filter(x=>credentialLink(s,x)?.group===link.group).map(x=>x.id)
  }
  function previewRenewal(s,b,data){
    need(usable(data.note),'请填写实际替代依据或原件位置')
    const ids=renewalTargets(s,b,data.action)
    return credentialPlan(s,b,data.action,ids,data,data.actor,credentialLink(s,b)).event
  }
  // 仅以本次清单为分母。台账引用按当前登记还原，临时运单按填表人的假设。
  // 两类记录都没有可靠的到货事实，不能回填入库日、证件签发日或批号中的数字。
  const transitGroups=['拟核新证','范围缺口','待核实','生效前','独立用证']
  const transitUses=['关系待核','拟用原证','独立用证']
  function transitSource(s,b){
    need(b&&s.batches[b.id]===b&&code(subject(b)?.no),'请选择已登记主体资质的来源批次')
    const doc=subject(b),link=credentialLink(s,b)
    return {id:b.id,vendor:b.vendor,name:vendorOf(s,b),...subjectData(doc),
      revision:doc.revision||1,group:link?.group||'',edition:link?.edition}
  }
  function previewTransit(s,b,plan,{arrived=false}={}){
    const src=transitSource(s,b),{effective,scope,rows}=plan
    need(validDate(effective)&&effective>='0001-01-01','请填写有效的拟生效日，含当天')
    need(items(scope).length,'请填写拟证适用范围，多项用顿号分隔')
    need(Array.isArray(rows)&&rows.length,'请先选入批次或添加临时在途批次')
    const seen=new Set(),result=[]
    for(const entry of rows){
      const id=code(entry.id),eta=String(entry.eta??'').trim(),temp=entry.temporary===true
      need(/^[A-Z0-9][A-Z0-9_.-]{0,39}$/.test(id),'批号须为 1 至 40 位字母、数字、点、横线或下划线，以字母或数字开头')
      need(!seen.has(id),'批号重复，请逐批核对 '+id)
      seen.add(id)
      const x=temp?entry:s.batches[id]
      let use,relation,tickets=[]
      if(temp){
        need(!Object.hasOwn(s.batches,id),id+' 已有台账，请从台账选入')
        need(Object.hasOwn(crops,x.sku)&&channels.includes(x.channel)&&transitUses.includes(x.use),id+' 请核对商品、渠道和引用关系')
        use=x.use
        relation='临时清单 · '+use+'（手填假设）'
      }else{
        need(x&&x.vendor===b.vendor,id+' 未登记或不属于当前供方')
        const doc=subject(x),link=credentialLink(s,x)
        const direct=x===b||!!src.group&&src.group===link?.group
        const same=code(doc?.no)===code(src.no)
        const clues=pendingChecks(s,x).filter(c=>c.from===b.id||src.group&&credentialLink(s,s.batches[c.from])?.group===src.group)
        use=direct?'拟用原证':!code(doc?.no)||same||clues.length?'关系待核':'独立用证'
        relation=[direct?(x===b?'来源批次':'登记共用'):!code(doc?.no)?'缺主体证号':same?'同号未关联':clues.length?'待核同号':'另证登记',
          link&&link.group+' 第'+link.edition+'版',doc&&doc.no+' R'+(doc.revision||1),...clues.map(c=>c.id)].filter(Boolean).join(' · ')
        tickets=ticketsOf(s,id).filter(t=>!t.closed).map(t=>t.id)
      }
      const dated=validDate(eta)&&eta>='0001-01-01'
      const timing=!eta?'缺日期':!dated?'日期无效':eta<effective?'生效前':eta===effective?'生效日':'生效后'
      // 只读选择预计日可见的最后一个预约版本，不推进演示日。未知日期仅展示现行口径。
      const key=ruleKey(x),current=s.rules[key]
      const rule=dated?(s.scheduled?.[key]||[]).reduce((r,q)=>q.effective<=eta?q:r,current):current
      const matches=covers(scope,rule.scope)
      const gaps=[]
      if(!dated)gaps.push(timing+'，采购补预计到货日')
      else if(!arrived&&eta<s.day)gaps.push('预计日已过，采购核实到货状态')
      if(arrived&&dated&&rule.effective&&rule.effective>eta)gaps.push('实到早于可查规则，品控补历史口径')
      if(use==='关系待核')gaps.push('供应商管理核实原件与引用关系')
      if(use==='拟用原证'){
        if(src.source!=='已核对')gaps.push('原证来源待核')
        if(!covers(src.scope,rule.scope))gaps.push('原证范围不含「'+rule.scope+'」')
        if(!validDate(src.issued)||!validDate(src.expires)||src.issued>src.expires)gaps.push('原证日期异常')
        else if(dated&&eta<effective&&(eta<src.issued||eta>src.expires))gaps.push('到货日落在原证登记起止日外')
      }
      let group,action
      if(use==='独立用证'){
        group='独立用证';action='本轮不跟换，另核独立证明'
      }else if(gaps.length){
        group='待核实';action=gaps.join('，')+'，核清后重算'
      }else if(eta<effective){
        group='生效前';action='暂按原证核对，改期后重算'
      }else if(!matches){
        group='范围缺口';action='拟证不含「'+rule.scope+'」，供应商管理补证'
      }else{
        group='拟核新证';action='品控核实新件、授权及到货条件'
      }
      result.push({id,eta,timing,group,action,relation,tickets,temporary:temp,product:product(x),channel:x.channel,
        rule:rule.version,ruleDate:rule.effective||'',scheduled:rule!==current,required:rule.scope,matches})
    }
    const counts=Object.fromEntries(transitGroups.map(k=>[k,result.filter(r=>r.group===k).length]))
    // 清单内比较工作量。以本轮分流为参照，不据此推算真实误报或漏报。
    const queue=result.filter(r=>!['生效前','独立用证'].includes(r.group)).map(r=>r.id)
    const target=new Set(queue)
    function compare(selected){
      const ids=new Set(selected.map(r=>r.id))
      return {total:ids.size,extra:[...ids].filter(id=>!target.has(id)),missed:queue.filter(id=>!ids.has(id))}
    }
    return {src,day:s.day,effective,scope,no:plan.no||'',ref:plan.ref||'',rows:result,counts,
      total:result.length,queue:queue.length,all:compare(result),byDate:compare(result.filter(r=>['生效日','生效后'].includes(r.timing)))}
  }
  function renewCredential(s,b,data,preview){
    const ids=renewalTargets(s,b,data.action)
    return applyCredential(s,b,data.action,ids,data,data,credentialLink(s,b),preview)
  }
  // 先在副本上核验所有批次和供方阈值，确认时重新计算，全部有效才逐批写入。
  function credentialPlan(s,b,action,ids,input,actor,link){
    const doc=subjectData(input),batches={...s.batches},rows=[],other=[]
    const group=link?.group||'GZ-'+((s.credentialEvents?.length||0)+1)
    const edition=(link?.edition||1)+(action==='共同换证'?1:0)
    for(const id of ids){
      const x=s.batches[id]
      batches[id]=withSubject(x,prepareDoc(s,x,proof[0],{...doc,actor}))
    }
    const next={...s,batches},before=risk(s,b.vendor),after=risk(next,b.vendor)
    for(const x of batchesOf(s,b.vendor)){
      const old=subject(x),rule=s.rules[ruleKey(x)],origin=x===b&&action==='共用登记'&&!link
      const row={id:x.id,oldNo:old?.no||'',oldRevision:old?(old.revision||1):0,channel:x.channel,
        version:rule.version,effective:rule.effective||'',scope:rule.scope,previous:status(s,'batch',x.id)}
      if(!ids.includes(x.id)&&!origin){
        if(action!=='共用登记')other.push({...row,sameNo:code(old?.no)===code(subject(b).no),
          linked:credentialLink(s,x)?.group||'',next:status(next,'batch',x.id)})
        continue
      }
      const d=subject(batches[x.id]),check=subjectCheck(s,x,d)
      rows.push({...row,origin,revision:d.revision||1,problems:check.problems,tips:check.tips,blocks:blocks(next,batches[x.id])})
    }
    const event={group,edition,action,vendor:b.vendor,from:b.id,date:s.day,actor,doc,rows,other,
      before:before.score,after:after.score,high:s.score.high}
    return {event,batches}
  }
  function applyCredential(s,b,action,ids,input,data,link,preview){
    required(data,['actor','note'])
    need(usable(data.note),'请填写共用或替代依据')
    need(data.confirm,'请确认本次共用或替换范围')
    const {event,batches}=credentialPlan(s,b,action,ids,input,data.actor,link)
    if(action!=='共用登记')need(JSON.stringify(event)===JSON.stringify(preview),'影响范围或材料有变化，请重新预览')
    if(action==='共同换证')flagSameNumber(s,b,subject(batches[b.id]),ids)
    for(const id of ids)putDoc(s,s.batches[id],subject(batches[id]))
    event.note=data.note
    s.credentialEvents??=[]
    s.credentialEvents.unshift(event)
    if(action==='共用登记'){
      for(const c of s.credentialChecks||[]){
        if(!c.ended&&!c.resolution&&credentialLink(s,s.batches[c.from])?.group===event.group&&
          credentialLink(s,s.batches[c.target])?.group===event.group)c.ended='已登记共用'
      }
    }
    return event
  }
  function docVersions(s,b,type){
    const current=b.docs.find(d=>d.type===type)
    if(!current)return []
    const older=s.history.filter(h=>h.ref===b.id&&h.action==='维护'+type&&h.before).map(h=>JSON.parse(h.before)).filter(Boolean)
    const versions=[current,...older]
    return versions.map((doc,i)=>({...doc,revision:doc.revision||versions.length-i}))
  }
  function updateLabel(s,b,data){
    required(data,[...Object.keys(labelFields),'actor'])
    log(s,data.actor,'修改实标',b.id,b.label,data)
    b.label={...data}
  }
  function updateRule(s,b,data){
    required(data,['scope','version','required','metric','banned','actor',...Object.keys(fields)])
    need(['required','banned','metric'].every(k=>items(data[k]).length),'列表至少保留一项')
    const key=ruleKey(b)
    const effective=data.effective??s.day
    need(validDate(effective)&&effective>=s.day,'生效日应为演示日或未来日期')
    const queue=s.scheduled?.[key]||[],rule={...data,effective}
    need(![s.rules[key],...queue].some(r=>compact(r.version)===compact(rule.version)),'请使用不同于当前及待生效标准的新版本号')
    if(effective>s.day){
      need(!queue.some(r=>r.effective===effective),'该日已有待生效标准，请先撤回或更换日期')
      log(s,data.actor,'登记待生效标准',key,null,rule)
      s.scheduled??={}
      s.scheduled[key]=[...queue,rule].sort((a,b)=>a.effective.localeCompare(b.effective))
    }else{
      log(s,data.actor,'编辑演示标准',key,s.rules[key],rule)
      s.rules[key]=rule
    }
  }
  function cancelRule(s,b,version,data){
    required(data,['actor','note'])
    const key=ruleKey(b),queue=s.scheduled?.[key]||[]
    const match=queue.find(r=>r.version===version)
    need(match,'找不到待生效标准')
    log(s,data.actor,'撤回待生效标准',key,match,data)
    s.scheduled[key]=queue.filter(r=>r!==match)
  }
  function previewChannel(s,b,channel){
    need(channels.includes(channel)&&channel!==b.channel,'请选择另一个客户渠道')
    const next={...b,channel},rule=s.rules[ruleKey(next)]
    return {rule,changes:differences(s.rules[ruleKey(b)],rule,ruleFields),inspection:inspect(s,next)}
  }
  function changeChannel(s,b,data){
    required(data,['actor','channel','note'])
    previewChannel(s,b,data.channel)
    need(data.confirm,'请核对实际客户渠道，确认变更')
    log(s,data.actor,'变更客户渠道',b.id,{channel:b.channel,rule:s.rules[ruleKey(b)]},data)
    b.channel=data.channel
    b.channelRevision=(b.channelRevision||0)+1
  }
  function addBatch(s,data){
    required(data,['id','sku','vendor','channel','actor'])
    const id=data.id.toUpperCase()
    need(/^YR-\d{6}-\d{2,4}$/.test(id),'请按 YR-六位数字-两至四位数字 填写批号')
    need(!Object.hasOwn(s.batches,id),'批次已存在，请检查批号')
    const {sku,vendor,channel}=data
    need(Object.hasOwn(crops,sku)&&Object.hasOwn(s.vendors,vendor)&&channels.includes(channel),'请检查供应商、商品和渠道')
    const b={id,sku,vendor,channel,date:s.day,docs:[],label:{ingredients:'',allergens:'',additives:'',nutrition:'',claim:''},
      nodes:[s.vendors[vendor],'待录检测单','待核分拣线','待核库位','待核运单'],route:roles.map(r=>r+'原始记录未录入，请查证后填写单号与实际结果。')}
    log(s,data.actor,'登记批次',id,null,b)
    s.batches={[id]:b,...s.batches}
    return b
  }
  // 只校验运行所需的存档结构；旧版没有凭据索引和比对字段时仍按原记录展示。
  function readWorkspace(text){
    const s=JSON.parse(text)
    const check=ok=>need(ok,'存档结构不完整')
    check(s?.schema===1&&validDate(s.day)&&s.vendors&&s.rules&&s.batches)
    if(!s.score)s.score=defaultScore()
    check(['tickets','alerts','reviews','history'].every(k=>Array.isArray(s[k]))&&s.tickets.length)
    for(const [id,b] of Object.entries(s.batches)){
      check(id===b.id&&/^YR-\d{6}-\d{2,4}$/.test(id)&&Object.hasOwn(crops,b.sku)&&Object.hasOwn(s.vendors,b.vendor)&&channels.includes(b.channel))
      check(validDate(b.date)&&s.rules[ruleKey(b)]&&b.label&&Array.isArray(b.docs)&&b.docs.every(d=>d?.type))
      check([b.route,b.nodes].every(row=>Array.isArray(row)&&row.length===roles.length&&row.every(v=>typeof v==='string')))
    }
    if(s.credentialChecks!==undefined){
      check(Array.isArray(s.credentialChecks))
      const keys=new Set()
      for(const c of s.credentialChecks){
        check(/^HZ-\d+$/.test(c?.id)&&!keys.has(c.id)&&validDate(c.date)&&c.no&&c.oldNo)
        check(Object.hasOwn(s.vendors,c.vendor)&&c.target!==c.from&&s.batches[c.target]?.vendor===c.vendor&&s.batches[c.from]?.vendor===c.vendor)
        check(Number.isInteger(c.revision)&&c.revision>0&&Number.isInteger(c.sourceRevision))
        check(subject(s.batches[c.target])&&(!c.ended||['已有后续提示','已登记共用','目标已改号'].includes(c.ended)))
        check(!c.resolution||validDate(c.resolution.date)&&c.resolution.ref&&c.resolution.note&&c.resolution.actor)
        keys.add(c.id)
      }
    }
    if(s.credentialEvents!==undefined){
      check(Array.isArray(s.credentialEvents))
      const groups=new Map()
      for(const a of s.credentialEvents){
        check(/^GZ-\d+$/.test(a?.group)&&Number.isInteger(a.edition)&&a.edition>0&&validDate(a.date))
        check(['共用登记','共同换证','单批改证'].includes(a.action)&&a.doc?.no&&s.batches[a.from]?.vendor===a.vendor)
        check(Array.isArray(a.rows)&&a.rows.length&&Array.isArray(a.other))
        check(a.rows.every(r=>s.batches[r?.id]?.vendor===a.vendor&&Number.isInteger(r.revision)&&Array.isArray(r.problems)&&Array.isArray(r.tips)&&Array.isArray(r.blocks)))
        check(a.other.every(r=>s.batches[r?.id]?.vendor===a.vendor))
        check(!groups.has(a.group)||groups.get(a.group)===a.vendor)
        groups.set(a.group,a.vendor)
      }
      const active=new Map()
      for(const b of Object.values(s.batches)){
        const a=credentialLink(s,b)
        if(!a)continue
        const d=subject(b),ref=JSON.stringify([a.edition,subjectData(a.doc)])
        check(d&&(d.revision||1)===a.rows.find(r=>r.id===b.id).revision&&JSON.stringify(subjectData(d))===JSON.stringify(subjectData(a.doc)))
        check(!active.has(a.group)||active.get(a.group)===ref)
        active.set(a.group,ref)
      }
    }
    const ids=new Set()
    for(const t of s.tickets){
      check(t.id&&!ids.has(t.id)&&Object.hasOwn(s.batches,t.batch)&&Object.hasOwn(patterns,t.category))
      check(typeof t.raw==='string'&&t.raw.trim()&&validDate(t.date)&&Array.isArray(t.checks)&&t.checks.length===roles.length)
      check(t.checks.every(c=>c===null||typeof c?.note==='string'))
      check(!t.closed||t.plan&&validDate(t.closed.date))
      check(!t.comparisons||Array.isArray(t.comparisons)&&t.comparisons.every(c=>c?.id))
      ids.add(t.id)
    }
    check(s.tickets.every(t=>!t.complaint||ids.has(t.complaint)))
    if(s.addenda)check(Array.isArray(s.addenda)&&s.addenda.every(c=>ids.has(c?.ticketId)&&ids.has(c.id)&&verdicts.includes(c.verdict)&&validDate(c.date)))
    check(Object.values(s.scheduled||{}).every(q=>Array.isArray(q)&&q.every(r=>validDate(r?.effective))))
    check(s.reviews.every(r=>Array.isArray(r?.evidence?.lots)&&r.evidence.lots.every(x=>x?.batch&&x.rule)))
    check(s.history.every(h=>h?.action)&&s.alerts.every(a=>a?.id))
    return s
  }
  const api={transitSource,transitUses,previewTransit,sameNumber,checkState,pendingChecks,resolveCredentialCheck,credentialLink,credentialWork,credentialRows,shareOptions,shareCredential,previewRenewal,renewCredential,
    deadlines,supplements,supplement,openComparisons,verificationChanges,readWorkspace,referenceWarnings,followTypes,followUp,tasks,complaintId,complaint,receive,addToComplaint,previewChannel,changeChannel,docVersions,cancelRule,ruleFields,reviewChanges,
    gaps,complete,routeRef,returnToChecks,verdicts,compare,scoring,settings,vendorDecision,roles,patterns,causes,channels,fields,labelFields,crops,items,validDate,days,product,ruleKey,stage,batchesOf,ticketsOf,vendorOf,seed,
    identify,createTicket,verify,suggest,plan,close,recurrence,inspect,risk,matchVendor,addAlert,resolveAlert,releaseAlert,status,blocks,review,updateDoc,updateLabel,updateRule,addBatch,log}
  if(typeof module==='object' && module.exports) module.exports=api
  else root.YL=api
})(globalThis)
