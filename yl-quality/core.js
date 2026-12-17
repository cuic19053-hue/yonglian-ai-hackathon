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
  const items = str => String(str||'').split(/[,、，;；\n]+/).map(s=>s.trim()).filter(Boolean)
  const compact = v=>String(v||'').normalize('NFKC').replace(/\s/g,'').toUpperCase()
  const need = (v,msg) => { if(!v) throw new Error(msg) }
  function required(obj,keys) {need(keys.every(k=>typeof obj[k]==='string' && obj[k].trim()),'请填写所有必填项，不能只输入空格')}
  function validDate(v) {
    return /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v
  }
  const days = (a,b) => Math.round((Date.parse(a)-Date.parse(b))/86400000)
  const product = b => crops[b.sku][0]
  const ruleKey = b => b.sku+'@'+b.channel
  const stage = t => t.closed ? '已结案' : t.plan ? '待验证' : t.checks.every(Boolean) ? '待整改' : '查证中'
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
      const checks=lot.route.map((evidence,i)=>i<count?{actor:names[i],date,result:reason&&i===reason[0]?'发现异常':'核实正常',note:reason&&i===reason[0]?reason[1]:evidence}:null)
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
    if(references.length>1) warnings.push('存在多个编号，请人工选择一个批次并分单处理')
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
    return {raw,batch,customer,category,title:name+(category==='其他'?'客诉':category),warnings,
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
  function verify(s,t,i,data){
    need(roles[i]&&!t.plan,'当前工单不能修改查证记录')
    required(data,['actor','note'])
    need(['核实正常','发现异常'].includes(data.result),'请确认岗位查证结论')
    t.checks[i]={...data,date:s.day}
  }
  // 草稿只引用已登记的异常和复发计数。没有异常时留空根因，避免把客户描述写成事实。
  function suggest(s,t) {
    need(t.checks.every(Boolean)&&!t.closed,'请在查证齐全后、结案前生成草稿')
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
    return {cause:hits.length===1?causes[hits[0]]:'',reason:basis.slice(0,120),
      fix:t.batch+'　'+fix.join('。')+'。',prevent:prevent.join('。')+'。',
      basis:'异常岗位 '+(hits.map(i=>roles[i]).join('、')||'无')+'，问题类别 '+t.category+'，此前同类结案 '+prior+' 单。'}
  }
  function plan(s,t,data){
    need(t.checks.every(Boolean)&&!t.closed,'请先完成五岗查证，结案后不可修改')
    required(data,['owner','reason','fix','prevent','cause','due'])
    if(data.draft)need(data.confirm,'请先核实草稿中的原因和措施')
    need(causes.includes(data.cause),'请选择原因分类')
    need(validDate(data.due)&&data.due>=s.day,'整改期限不能早于演示日')
    t.plan={...data,date:s.day}
  }
  function close(s,t,data){
    need(t.plan&&!t.closed,'请先保存整改方案，已结案工单不能重复结案')
    required(data,['actor','note'])
    need(data.confirm,'请确认整改已经复验通过')
    t.closed={actor:data.actor,note:data.note,date:s.day}
  }
  function recurrence(s,t){
    const b=s.batches[t.batch]
    const related=s.tickets.filter(o=>{
      const x=s.batches[o.batch]
      return days(s.day,o.date)>=0 && days(s.day,o.date)<30 && x.vendor===b.vendor && x.sku===b.sku && t.category===o.category
    })
    const prior=related.filter(o=>o.id!==t.id && o.closed && o.closed.date<t.date)
    const same=prior.filter(o=>o.plan.cause===t.plan?.cause)
    return {related,prior,same}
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
        if(!items(doc.scope).map(compact).includes(compact(rule.scope))) problems.push('范围应含「'+rule.scope+'」')
        if(type==='检测报告'){
          const missing=items(rule.metric).filter(m=>!items(doc.metric).map(compact).includes(compact(m)))
          if(missing.length) problems.push('缺指标「'+missing.join('、')+'」')
        }
        if(type==='批次合格证' && doc.batch!==b.id) problems.push('合格证批号不符')
        if(doc.source!=='已核对') problems.push(doc.source+'，需核原件')
      }
      docs.push({type,doc,problems,tips})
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
  }
  function evidence(s,type,id){
    const vendor=type==='batch'?s.batches[id].vendor:id
    const lots=batchesOf(s,vendor)
    return {day:s.day,warn:s.warn,score:s.score,risk:risk(s,vendor).score,
      decision:type==='batch'?vendorDecision(s,vendor):null,vendor:s.vendors[vendor],lots:lots.map(b=>({batch:b,rule:s.rules[ruleKey(b)]})),
      complaints:risk(s,vendor).complaints.map(t=>[t.id,t.category,stage(t)]),alerts:s.alerts.filter(a=>a.vendor===vendor)}
  }
  function status(s,type,id){
    const record=s.reviews.find(r=>r.type===type&&r.id===id)
    if(!record) return '待复审'
    return JSON.stringify(evidence(s,type,id))===JSON.stringify(record.evidence)?record.result:'需复审'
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
    need(type==='batch'?Object.hasOwn(s.batches,id):type==='vendor'&&Object.hasOwn(s.vendors,id),'复审对象无效')
    const outcomes=type==='batch'?['退回补正','模拟通过']:['持续观察','暂停合作','维持合作']
    need(outcomes.includes(data.result),'请选择复审结论')
    if(type==='batch'&&data.result==='模拟通过'){
      const reasons=blocks(s,s.batches[id])
      need(!reasons.length,reasons.join('，'))
    }
    if(type==='vendor'&&data.result==='维持合作') need(!risk(s,id).alerts.length && risk(s,id).level!=='高风险','高风险或预警未排除，不能直接维持合作')
    s.reviews.unshift({type,id,result:data.result,actor:data.actor,note:data.note,date:s.day,evidence:JSON.parse(JSON.stringify(evidence(s,type,id)))})
  }
  function log(s,actor,action,ref,before,after){
    s.history.unshift({date:s.day,actor,action,ref,before:JSON.stringify(before),after:JSON.stringify(after)})
  }
  function updateDoc(s,b,type,data){
    required(data,['no','issuer','scope','issued','expires','source','actor'])
    need(validDate(data.issued)&&validDate(data.expires)&&data.issued<=data.expires,'请检查签发日和到期日')
    need(['待核对','来源存疑','已核对'].includes(data.source),'请核对来源')
    if(type==='检测报告') required(data,['metric'])
    if(type==='批次合格证') required(data,['batch'])
    const i=b.docs.findIndex(d=>d.type===type)
    const doc={...data,type}
    log(s,data.actor,'维护'+type,b.id,b.docs[i]||null,doc)
    if(i<0) b.docs.push(doc)
    else b.docs[i]=doc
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
    log(s,data.actor,'编辑演示标准',key,s.rules[key],data)
    s.rules[key]={...data}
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
  const api={scoring,settings,vendorDecision,roles,patterns,causes,channels,fields,labelFields,crops,items,validDate,days,product,ruleKey,stage,batchesOf,ticketsOf,vendorOf,seed,
    identify,createTicket,verify,suggest,plan,close,recurrence,inspect,risk,matchVendor,addAlert,resolveAlert,releaseAlert,status,blocks,review,updateDoc,updateLabel,updateRule,addBatch,log}
  if(typeof module==='object' && module.exports) module.exports=api
  else root.YL=api
})(globalThis)
