(function(root){
'use strict'
const C=root.YL||require('./core.js')
const escape=value=>String(value??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const e=escape
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map(row=>'<tr>'+row.map(x=>'<td>'+e(x||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
function ticket(s,t){
  const p=t.plan,r=C.recurrence(s,t)
  return '<section><h3>'+e(t.id)+'　'+e(t.title)+'（'+C.stage(t)+'）</h3><p>'+e(t.batch)+'　'+e(t.customer)+'　'+t.date+' '+t.time+'　受理人 '+e(t.actor)+'　'+e(t.category)+'</p>'+
    '<blockquote>'+e(t.raw)+'</blockquote>'+
    table(['岗位','岗位原记录','结论','查证日期与经办人','证据'],C.roles.map((role,i)=>{
      const c=t.checks[i]
      return [role,s.batches[t.batch].route[i],c?.result||'待查证',c&&c.date+' '+c.actor,c?.note]
    }))+
    (p?table(['原因分类','原因','纠正','预防','负责人','记录 / 期限'],[[p.cause,p.reason,p.fix,p.prevent,p.owner,p.date+' / '+p.due]]):'<p>尚未记录整改方案</p>')+
    (p?.draft?'<p>辅助起草依据（已人工核对）　'+e(p.draft)+'</p>':'')+
    (t.closed?'<p>复验结案　'+t.closed.date+'　'+e(t.closed.actor)+'　'+e(t.closed.note)+'</p>':'')+
    '<p>近 30 天内可比的历史结案单　'+e(r.prior.map(o=>o.id).join('、')||'无')+'　同因 '+r.same.length+' 单</p></section>'
}
function drawLot(b,r,a){
  return '<h4>'+e(b.id)+'　'+C.product(b)+'　'+b.channel+'　登记日 '+e(b.date)+'</h4>'+
    '<p>演示标准 '+e(r.version)+'　适用范围 '+e(r.scope)+'　必交 '+e(r.required)+'　报告指标 '+e(r.metric)+'</p>'+
    table(['证明','编号 / 出具方','签发 / 到期','范围 / 指标或批号','来源核验','差异'],a.docs.map(d=>{
      const x=d.doc
      return [d.type,x&&[x.no,x.issuer].join(' / '),x&&x.issued+' / '+x.expires,x&&[x.scope,x.metric||x.batch].filter(Boolean).join(' / '),x?.source,[...d.problems,...d.tips].join('，')||'匹配']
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
    v.lots.map(({batch,rule})=>drawLot(batch,rule,C.inspect({day:v.day,warn:v.warn,rules:{[C.ruleKey(batch)]:rule}},batch))).join('')+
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
     const r=C.risk(s,k)
     return '<h3>'+e(k)+'　'+e(s.vendors[k])+'　'+r.score+' 分　'+r.level+'　'+C.status(s,'vendor',k)+'</h3><p>'+r.parts.map(([a,n,w])=>a+' '+n+' × '+w).join('，')+'</p>'+alertTable(s.alerts.filter(a=>a.vendor===k))
   }).join('')+
   '<h2>批次证明与标签</h2>'+bs.map(b=>'<section><h3>'+e(C.vendorOf(s,b))+'　'+C.status(s,'batch',b.id)+'</h3>'+drawLot(b,s.rules[C.ruleKey(b)],C.inspect(s,b))+
    '<p>准入限制　'+e(C.blocks(s,b).join('，')||'无自动拦截，须人工确认')+'</p></section>').join('')+
   '<h2>工单查证与整改</h2><p>近 30 天受理 '+recent.length+' 单，同类再发 '+repeated.length+' 单，同因再发 '+repeated.filter(t=>C.recurrence(s,t).same.length).length+' 单。按同供应商、商品与类别匹配此前已结案工单，同因须原因分类相同。</p>'+
   (ts.map(t=>ticket(s,t)).join('')||'暂无关联工单')+
   '<h2>人工复审与证据快照</h2>'+(records.map(r=>'<h3>'+e(r.id)+'　'+e(r.result)+'</h3>'+snapshot(r)).join('')||'暂无复审')+
   '<h2>资料变更记录</h2>'+(history.length?table(['日期 / 操作人','对象 / 操作','修改前','修改后'],history.map(h=>[h.date+' '+h.actor,h.ref+' '+h.action,h.before,h.after])):'暂无变更')+'</body></html>'
}
function download(s,type,id){
  const blob=new Blob([html(s,type,id)],{type:'text/html;charset=utf-8'})
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download='永润-'+(id||'迎审材料')+'-'+s.day+'.html'
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
const api={escape,snapshot,html,download}
if(typeof module==='object'&&module.exports)module.exports=api
else root.Reports=api
})(globalThis)
