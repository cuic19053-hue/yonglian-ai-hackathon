(function(root){
'use strict'
const C=root.YL||require('./core.js')
const escape=value=>String(value??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const e=escape
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map(row=>'<tr>'+row.map(x=>'<td>'+e(x||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
function atClose(t){
  const v=t.closed?.snapshot
  if(!v)return '<p>早期记录未留存结案时的准入口径。</p>'
  const {batch,rule,warn,holds,alerts,status}=v
  return '<h4>结案时的批次与标准 · '+e(t.closed.date)+'</h4><p>'+e(status)+'　'+e(holds.join('，')||'无自动拦截')+'</p>'+
    (v.inspection?'':'<p>早期快照按当时材料与标准、当前程序复算。</p>')+
    drawLot(batch,rule,v.inspection||C.inspect({day:t.closed.date,warn,rules:{[C.ruleKey(batch)]:rule}},batch))+alertTable(alerts)
}
function ticket(s,t){
  const p=t.plan,r=C.recurrence(s,t)
  const group=C.complaint(s,t)
  return '<section><h3>'+e(t.id)+'　'+e(t.title)+'（'+C.stage(t)+'）</h3><p>'+e(t.batch)+'　'+e(t.customer)+'　'+t.date+' '+t.time+'　受理人 '+e(t.actor)+'　'+e(t.category)+'</p>'+
    '<blockquote>'+e(t.raw)+'</blockquote>'+
    (group.tickets.length>1?'<p>同一投诉 · 首单 '+e(group.id)+' · 共 '+group.tickets.length+' 批，分别查证</p>'+
      table(['关联工单','批次','当前状态','待补岗位'],group.tickets.map(o=>[o.id,o.batch,C.stage(o),C.gaps(o).map(g=>g.role).join('、')])):'')+
    (group.unmatched.length?'<p>原文提及但未关联，请核对　'+e(group.unmatched.join('、'))+'</p>':'')+
    table(['岗位','岗位原记录','结论','查证日期与经办人','凭据索引与结果'],C.roles.map((role,i)=>{
      const c=t.checks[i]
      return [role,s.batches[t.batch].route[i],C.complete(c)?c.result:c?'待补证':'待查证',c&&c.date+' '+c.actor,[c?.ref,c?.note,c?.shared&&'共用依据 '+c.shared].filter(Boolean).join(' · ')]
    }))+
    (C.gaps(t).length?'<p>待补凭据　'+e(C.gaps(t).map(g=>g.role+' / '+g.owner+' · '+g.need).join('，'))+'</p>':'')+
    (p?table(['原因分类','原因','纠正','预防','负责人','记录 / 期限'],[[p.cause,p.reason,p.fix,p.prevent,p.owner,p.date+' / '+p.due]]):'<p>尚未记录整改方案</p>')+
    (p?.draft?'<p>辅助起草依据（已人工核对）　'+e(p.draft)+'</p>':'')+
    (C.tasks(s,t).length?table(['分工与进度','最近办理','凭据及结果'],C.tasks(s,t).map(({text,record})=>[text,record&&record.date+' · '+record.actor,record&&[record.ref,record.note].filter(Boolean).join(' · ')])):'')+
    C.verificationChanges(s,t).map(line=>'<p>复验后变化 · '+e(line)+'</p>').join('')+
    (t.closed?'<p>复验结案　'+e([t.closed.date,t.closed.actor,t.closed.ref,t.closed.note].filter(Boolean).join(' · '))+'</p>'+
      (t.closed.feedback?'<p>复验日 '+e(t.closed.verifiedOn)+'　客户回访　'+e(t.closed.contactedOn)+' · '+e(t.closed.caller)+' · '+e(t.closed.feedback)+'</p>':'')+
      (t.closed.disposition?'<p>复核与移交　'+e(t.closed.disposition)+'</p>':'')+atClose(t):'')+
    '<p>近 30 天内可比的历史结案单　'+e(r.prior.map(o=>o.id).join('、')||'无')+'　分类一致 '+r.sameClass.length+' 单，人工确认同因 '+r.same.length+' 单</p>'+
    (t.comparisons?.some(c=>c.verdict==='证据不足')?'<h4>证据不足的追查记录</h4>'+
      table(['前单 / 时点','复核人 / 岗位','判断 / 凭据','说明','追查人 / 日期'],
        t.comparisons.filter(c=>c.verdict==='证据不足').flatMap(c=>[c,...C.supplements(s,t,c.id).reverse()].map((x,i)=>[
          x.id+' · '+(i?'追加复核':t.closed?'结案时':'当前')+' '+x.date,x.actor+' · '+x.role,[x.verdict,x.ref].filter(Boolean).join(' · '),x.note,
          x.verdict==='证据不足'?(x.owner||x.actor)+' '+(x.due||x.date):'已核对'
        ])))+'<p>当前统计采用每对工单最新人工判断。原结案记录保留。</p>':'')+
    (r.latest?'<h4>上次整改与逐案比对（含窗口外）</h4>'+table(['历史单 / 批次','原因 / 措施','复验','比对凭据（前单 / 本单）','人工比对'],r.history.filter(o=>o===r.latest||r.compared.has(o.id)).map(o=>{
      const c=r.compared.get(o.id),i=C.roles.indexOf(c?.role)
      const ref=x=>[s.batches[x.batch].route[i],x.checks[i]?.ref,x.checks[i]?.note].filter(Boolean).join(' · ')
      return [o.id+' / '+o.batch,[o.plan.reason,o.plan.fix,o.plan.prevent].join(' · '),[o.closed.date,o.closed.actor,o.closed.ref,o.closed.note].filter(Boolean).join(' · '),c&&[c.role,ref(o),ref(t)].join(' / '),c?[c.verdict,c.date,c.actor,c.note].join(' · '):'未留逐案判断']
    })):'' )+'</section>'
}
function versions(s,b,type){
  const list=C.docVersions(s,b,type)
  if(!list.length)return '<p>尚未提交</p>'
  return '<h4>'+e(type)+' · 登记版本（由新到旧，非发证机构版次）</h4>'+
    table(['版本 / 登记','编号 / 出具方','签发至到期','范围 / 指标或批号','来源核验'],list.map(d=>[
      'R'+d.revision+' · '+([d.recorded,d.actor].filter(Boolean).join(' ')||'初始登记'),
      d.no+' / '+d.issuer,d.issued+' 至 '+d.expires,[d.scope,d.metric,d.batch,d.vendor].filter(Boolean).join(' / '),d.source]))
}
function currentCredentials(s,vendor){
  if(!s.credentialEvents?.some(x=>x.vendor===vendor)&&!s.credentialChecks?.some(x=>x.vendor===vendor))return ''
  const rows=C.credentialRows(s,vendor)
  return '<h4>导出时主体资质 · 共用及换证待审 '+rows.filter(x=>x.work).length+' 批</h4>'+
    table(['批次 / 商品 / 渠道','当前登记','复审状态','待处理变更与同号线索','核对与限制'],rows.map(x=>[
      [x.b.id,C.product(x.b),x.b.channel].join(' / '),x.registration,x.state,
      [x.work,...x.checks.map(c=>'待核同号 '+c.id)].filter(Boolean).join('，'),x.text
    ]))
}
function credentialHistory(s,vendor){
  const events=(s.credentialEvents||[]).filter(x=>x.vendor===vendor)
  const checks=(s.credentialChecks||[]).filter(c=>c.vendor===vendor)
  const clues=checks.length?'<h4>同号核对记录（仅供查证）</h4>'+table(['线索 / 变更人','变更批次 / 证号','持证批次','状态','核实记录'],checks.map(c=>[
    c.id+' · '+c.date+' · '+c.actor,c.from+' · '+c.oldNo+' → '+c.no+' R'+c.sourceRevision,c.target+' R'+c.revision,
    C.checkState(s,c),c.resolution&&[c.resolution.date,c.resolution.actor,'R'+c.resolution.revision,c.resolution.ref,c.resolution.note].join(' · ')
  ])):''
  if(!events.length)return clues
  return clues+'<h4>主体资质共用与换证记录</h4>'+events.map(a=>{
    const title=a.group+' · '+a.action+(a.action==='单批改证'?'（退出共用）':' · 第 '+a.edition+' 版')
    return '<p><strong>'+e(title)+'</strong>　'+e(a.date+' · '+a.actor+' · 操作批次 '+a.from+' · '+a.note)+'</p>'+
      '<p>'+e([a.doc.no,a.doc.issuer,a.doc.scope,a.doc.issued+' 至 '+a.doc.expires,a.doc.source].join(' / '))+'</p>'+
      '<p>当时供方评分 '+e(a.before)+' → '+e(a.after)+'，高风险起分 '+e(a.high)+'。以下按登记时口径保存。</p>'+
      table(['批次 / 商品','渠道与适用范围','原登记 → 新登记','原决定 / 操作','核对与限制'],a.rows.map(r=>[
        r.id+' / '+C.product(s.batches[r.id]),[r.channel,r.version,r.effective||'生效日未登记',r.scope].join(' / '),
        (r.oldNo?r.oldNo+' R'+r.oldRevision:'未提交')+(r.origin?'（沿用）':' → '+a.doc.no+' R'+r.revision),
        r.previous+' / '+(r.origin?'共用来源':r.previous==='待复审'?'待首审':'需复审'),
        [...r.problems.map(x=>'供应商管理补证 · '+x),...r.tips,...r.blocks].join('，')||'字段匹配，人工核实'
      ]))+(a.other.length?'<p>未替换　'+e(a.other.map(r=>[r.id,r.oldNo||'缺件',r.linked,
        r.sameNo&&r.linked!==a.group?'同号未关联':'',r.previous+' → '+r.next].filter(Boolean).join(' · ')).join('，'))+'</p>':'')
  }).join('')
}
function drawLot(b,r,a){
  return '<h4>'+e(b.id)+'　'+C.product(b)+'　'+b.channel+'　登记日 '+e(b.date)+'</h4>'+
    '<p>演示标准 '+e(r.version)+'　生效日 '+e(r.effective||'未登记')+'　适用范围 '+e(r.scope)+'　必交 '+e(r.required)+'　报告指标 '+e(r.metric)+'</p>'+
    table(['证明','编号 / 出具方','签发 / 到期','范围 / 指标或批号','来源核验','差异'],a.docs.map(d=>{
      const x=d.doc
      return [d.type+' · '+d.owner,x&&[x.no+' R'+(x.revision||1),x.issuer].join(' / '),x&&x.issued+' / '+x.expires,x&&[x.scope,x.metric,x.batch,x.vendor].filter(Boolean).join(' / '),x?.source,([...d.problems,...d.tips].join('，')||'匹配')+'。'+d.basis]
    }))+table(['字段','标准','实际','差异'],a.labels.map(l=>[l.name,l.expected,l.actual,l.problem||'一致']))
}
function alertTable(alerts){
  return !alerts.length?'<p>暂无外部线索</p>':table(['日期 / 来源','命中','摘要','核对结果','核对依据','解除凭据'],alerts.map(a=>[a.date+' '+a.type+' '+a.id,a.query,a.note,a.review?.result||'待处理',a.review&&a.review.date+' '+a.review.actor+' '+a.review.note,a.release&&a.release.date+' '+a.release.actor+' '+a.release.note]))
}
function snapshot(record){
  const v=record.evidence
  return '<p>'+record.date+'　'+e(v.vendor)+'　'+e(record.actor)+'　'+e(record.result)+'　'+e(record.note)+'</p>'+
    '<p>当时临期阈值 '+v.warn+' 天，风险评分 '+e(v.risk)+' 分，供应商决定 '+e(v.decision||'见复评记录')+'。</p>'+
    (v.score?table(['评分依据','分值'],Object.entries(C.scoring).map(([k,d])=>[d[0],String(v.score[k])])):'')+
    (record.findings?'':'<p>早期快照按当时材料与标准、当前程序复算。</p>')+
    v.lots.map(({batch,rule})=>drawLot(batch,rule,record.findings?.[batch.id]||C.inspect({day:v.day,warn:v.warn,rules:{[C.ruleKey(batch)]:rule}},batch))).join('')+
    alertTable(v.alerts)+table(['近 30 天客诉','类别','当时状态'],v.complaints)
}
function html(s,type,id){
  const all=type==='all',one=type==='ticket'
  const ts=s.tickets.filter(t=>all||(one?t.id===id:t.batch===id))
  const bs=Object.values(s.batches).filter(b=>all||b.id===(one?ts[0].batch:id))
  const keys=new Set(bs.map(b=>b.vendor))
  const refs=new Set([...keys,...bs.map(b=>b.id),...bs.map(C.ruleKey),...ts.map(t=>t.id),'全局'])
  const name=all?'迎审材料':one?'客诉工单':'批次档案'
  const records=s.reviews.filter(r=>all||refs.has(r.id)),history=s.history.filter(h=>all||refs.has(h.ref))
  const recent=ts.filter(t=>C.days(s.day,t.date)<30)
  const repeated=recent.filter(t=>C.recurrence(s,t).prior.length)
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>永润智配 · '+name+'</title><style>'+
   'body{max-width:1060px;margin:30px auto;padding:0 20px;font:14px/1.7 system-ui,sans-serif;color:#183f38;overflow-wrap:anywhere}h2{margin-top:35px;border-bottom:2px solid #20846b}h3,h4{margin-top:24px}table{width:100%;border-collapse:collapse;margin:10px 0}td,th{padding:7px;text-align:left;border:1px solid #bbd4ce;vertical-align:top}th,blockquote{background:#eaf5f0}blockquote{margin:8px 0;padding:12px}td,p,blockquote{white-space:pre-wrap}tr{break-inside:avoid}h2,h3,h4{break-after:avoid}@media print{body{font-size:10pt;margin:0;padding:0}}@media screen and (max-width:680px){table{min-width:600px}.scroll{overflow-x:auto}}'+
   '</style></head><body><h1>永润智配 · '+name+'</h1><strong>合成演示数据　演示日 '+e(s.day)+'　临期阈值 '+s.warn+' 天</strong><p>仅演示流程，按可编辑字段核对。未验证原件、法律合规或食品安全，不作为实际放行依据。</p>'+
   '<h2>供应商风险与外部线索</h2><p>全部登记批次计证明与标签，近 30 天计客诉。总分封顶 100，'+s.score.medium+' 分起中风险，'+s.score.high+' 分起高风险。</p>'+
   [...keys].map(k=>{
     const r=C.risk(s,k),due=C.deadlines(s,k)
     return '<h3>'+e(k)+'　'+e(s.vendors[k])+'　'+r.score+' 分　'+r.level+'　'+C.status(s,'vendor',k)+'</h3><p>'+r.parts.map(([a,n,w])=>a+' '+n+' × '+w).join('，')+'</p>'+alertTable(s.alerts.filter(a=>a.vendor===k))+
       (due.length?'<h4>同供方到期证明（按批次分别核对）</h4>'+table(['批次 / 商品','证明 / 编号','有效至','日期状态','核对岗位'],
         due.map(x=>[x.batch+' '+x.product,x.type+' '+x.doc.no,x.doc.expires,x.state,x.owner])):'')+
       currentCredentials(s,k)+credentialHistory(s,k)
   }).join('')+
   '<h2>批次证明与标签</h2>'+bs.map(b=>'<section><h3>'+e(C.vendorOf(s,b))+'　'+C.status(s,'batch',b.id)+'</h3>'+drawLot(b,s.rules[C.ruleKey(b)],C.inspect(s,b))+
    '<p>准入限制　'+e(C.blocks(s,b).join('，')||'无自动拦截，须人工确认')+'</p>'+
    (C.credentialWork(s,b)?'<p>品控跟进　'+e(C.credentialWork(s,b))+'</p>':'')+
    C.reviewChanges(s,'batch',b.id).map(d=>'<p>需复审 · '+e(d)+'</p>').join('')+
    (s.scheduled?.[C.ruleKey(b)]||[]).map(r=>'<p>待生效 · '+e(r.version)+' · '+e(r.effective)+'</p>').join('')+
    b.docs.filter(d=>C.docVersions(s,b,d.type).length>1).map(d=>versions(s,b,d.type)).join('')+'</section>').join('')+
   '<h2>工单查证与整改</h2><p>本次导出近 30 天涉及 '+new Set(recent.map(C.complaintId)).size+' 条投诉，受理 '+recent.length+' 单，同类再发 '+repeated.length+' 单，同因再发 '+repeated.filter(t=>C.recurrence(s,t).same.length).length+' 单。按同供应商、商品与类别匹配此前已结案工单，同诉分单互不计复发，同因须逐案核对凭据并人工确认。评分按工单计。</p>'+
   (ts.map(t=>ticket(s,t)).join('')||'暂无关联工单')+
   '<h2>人工复审与证据快照</h2>'+(records.map(r=>'<h3>'+e(r.id)+'　'+e(r.result)+'</h3>'+snapshot(r)).join('')||'暂无复审')+
   '<h2>资料变更记录</h2>'+(history.length?table(['日期 / 操作人','对象 / 操作','修改前','修改后'],history.map(h=>[h.date+' '+h.actor,h.ref+' '+h.action,h.before,h.after])):'暂无变更')+'</body></html>'
}
function transitBasis(r){
  return [r.relation,r.channel+' '+r.rule+(r.scheduled?' 预约':'')+(r.ruleDate?' 自 '+r.ruleDate:''),
    (['缺日期','日期无效'].includes(r.timing)?'暂按现行标准，':'')+'要求「'+r.required+'」',
    r.matches?'拟证含此项':'拟证不含此项',r.tickets.length?'未结客诉 '+r.tickets.join('、'):''].filter(Boolean).join(' · ')
}
function transitComparison(label,{total,extra,missed}){
  const show=ids=>ids.length+' 批'+(ids.length?'（'+ids.join('、')+'）':'')
  return label+' '+total+' 批，多查 '+show(extra)+'，漏查 '+show(missed)
}
function transitText(p,mode){
  const {src,day,effective,no,scope,ref,rows,counts,total,queue}=p
  const lines=['永润智配 / 换证预演交接单 / '+mode+' / 合成数据 · 只读',
    '演示日 '+day+'　供方 '+src.vendor+' '+src.name+'　来源批次 '+src.id,
    '原证 '+src.no+' R'+src.revision+(src.group?' · '+src.group+' 第'+src.edition+'版':' · 单批登记')+
      '　'+src.issuer+'　'+src.source+'　'+src.scope+'　'+src.issued+' 至 '+src.expires,
    '拟证 '+(no.trim()||'编号待核')+'　范围 '+scope+'　假设自 '+effective+' 起（含当天）',
    '清单及替代依据 '+(ref.trim()||'未填，须补核')+'　预计到货日取本次输入，非入库登记日。',
    '本清单 '+total+' 批，转交 '+queue+' 批（含待核实）。同一清单，以下以预演转交范围为参照。',
    transitComparison('同供方全查',p.all),transitComparison('只查生效日及之后',p.byDate),
    Object.entries(counts).map(([k,n])=>k+' '+n).join('　'),
    '生效前与独立用证留作对照。未列入的批次及实际漏查量未知。请逐批核对原件、授权、期限和实到日。',
    '不认定法规效力、旧证撤销或放行。未写入审批、换证或客诉记录。']
  rows.forEach((r,i)=>lines.push('',(i+1)+'. '+r.id+'　'+r.product+'　预计 '+(r.eta||'待补')+'　'+r.timing+' / '+r.group,
    transitBasis(r),'处理建议　'+r.action,'核对人 ______　原件索引 ______　人工意见及日期 ____________________'))
  return lines.map(line=>line.replace(/[\x00-\x1f\x7f\u2028-\u202e\u2066-\u2069]/g,' ')).join('\r\n')
}
function saveFile(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download=name
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function download(s,type,id){
  saveFile(new Blob([html(s,type,id)],{type:'text/html;charset=utf-8'}),'永润-'+(id||'迎审材料')+'-'+s.day+'.html')
}
function downloadTransit(p,mode){
  saveFile(new Blob(['\ufeff',transitText(p,mode)],{type:'text/plain;charset=utf-8'}),'换证预演-'+p.src.id+'-'+p.effective+'.txt')
}
const api={escape,snapshot,atClose,versions,credentialHistory,html,download,transitBasis,transitComparison,transitText,downloadTransit,saveFile}
if(typeof module==='object'&&module.exports)module.exports=api
else root.Reports=api
})(globalThis)
