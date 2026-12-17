'use strict'
// Reuse the existing local ledger's save, stale-tab guard, dialog and Alt+J export.
const trialView=(()=>{
  const {sample,fmt,floorCounts,trial}=H.trial
  const sourceName=d=>d.live==null?'独立分柜样例 / 手填':'楼层盘点 · '+H.goods[d.live].name
  const lines=s=>s.split(/\r?\n/).filter(l=>l.trim()).map(l=>l.trim().split(/\s+/))
  const diff=p=>p.duplicate?'重号隔离':p.missing?'缺盘':!p.need?'持平':(p.dir==='退'?'少 ':'多 ')+fmt(p.need)+p.unit
  const remaining=p=>p.duplicate||p.missing?'未知':fmt(p.need-p.fixed)+p.unit
  const unused=t=>t.block||'余 '+fmt(t.amount-t.fixed)+t.unit
  const mode=g=>g.item+' · '+(g.dir==='退'?'查退料':'查领料')
  const totals=g=>mode(g)+'　差 '+fmt(g.need)+g.unit+'，待核 '+fmt(g.need-g.rest)+'，未解释 '+fmt(g.rest)+
    '（至少缺 '+fmt(g.min)+'，争用 '+fmt(g.rest-g.min)+'），同量法表面余 '+fmt(g.old)
  const compare=r=>'同量法冲突 '+r.errors+' / '+r.baseline.length+' 对 · 约束后 '+r.stable+' 对待核'
  const missing=r=>r.counts.filter(p=>p.missing||p.duplicate).map(p=>p.id+' '+diff(p))
  const rule='模拟试算，按领用方实盘减账面。先补盘，再核原联和争用，最后查余额。不得销差或定责。'
  function snapshot(d,r){
    const at=new Date().toLocaleString('zh-CN',{hour12:false})
    const summary=[sourceName(d)+' · '+at+' · 盘前 '+d.minutes+' 分',compare(r),
      ...r.groups.map(totals),...missing(r)].join(' ｜ ')
    const proof=[rule,summary,'盘点单 · 单号 物料 单位 去向 班次 时间 账面 实盘',...d.counts.split('\n'),
      '凭证 · 单号 物料 单位 去向 班次 时间 方向 数量 关联 状态',...d.slips.split('\n'),
      '候选及争用（区间不可相加）',...r.candidates.map(c=>c.pair+' '+c.amount+' · '+c.why),
      '差额与余量',...r.counts.map(p=>p.id+' '+diff(p)+'，未解释 '+remaining(p)),
      ...r.slips.map(t=>t.id+' '+unused(t)),'同量法',...r.baseline,'排除原因',...r.rejected]
    return {summary,proof,input:{...d},seq:db.seq}
  }
  function handoff(add){
    const saved=db.trialHandoff
    if(!saved||!Array.isArray(saved.proof))return
    const warning=saved.seq===db.seq?'':'台账已有新流水，请重新核对。'
    add('第13行 · 仓库','换班差异试算 · 快照 #'+saved.seq,warning+saved.summary,
      '接班库管 · '+(saved.input.note||'核对原联、补盘及余额')+'。仅供待核，不销差。',1,
      ()=>dialog('换班试算 · 留存快照',help(warning||rule,!!warning)+'<pre>'+esc(saved.proof.join('\n'))+'</pre>',null,'',true),
      ()=>saved.proof)
  }
  function summary(r){
    return (r.groups.map(g=>{
      const pct=g.need?100*(g.need-g.rest)/g.need:0
      return '<div class="trial-total"><div><b>'+esc(mode(g))+'</b><span>原差额 '+esc(fmt(g.need)+g.unit)+'</span></div>'+
        '<div><span>有据待核</span><strong>'+fmt(g.need-g.rest)+'</strong></div>'+
        '<div><span>未解释</span><strong>'+fmt(g.rest)+'</strong></div>'+
        '<div class="trial-bar"><div><i style="width:'+pct+'%"></i></div><span>至少缺 '+fmt(g.min)+' · 争用 '+fmt(g.rest-g.min)+' · 同量法表面余 '+fmt(g.old)+'</span></div></div>'
    }).join('')||help('没有可计算的非零差额，缺盘不计为零。'))+
      '<div class="trial-status">'+badge(r.known+' 张有差','plain')+badge('同量法冲突 '+r.errors+' / '+r.baseline.length,'amber')+badge(r.stable+' 对待核')+
      (r.missing?badge(missing(r).join('、'),'amber'):'')+'<span>只列线索，不销差、不定责</span></div>'
  }
  function tickets(r){
    return r.slips.map((t,j)=>{
      const matches=r.candidates.filter(c=>c.ticket===t.id)
      return '<article class="trial-ticket"><div class="trial-line"><b>'+esc(t.id+'　'+t.floor+' · '+t.shift+'班 '+t.stamp)+'</b>'+
        '<span>'+esc(t.item+' '+t.dir+' '+fmt(t.amount)+t.unit)+'</span>'+
        (t.status==='已记'?'':'<div class="trial-btns">'+textButton('trialQuantity','改量',j)+textButton('trialExclude',t.status==='排除'?'恢复待核':'暂排',j)+'</div>')+'</div>'+
        (matches.map(c=>'<div class="trial-edge"><b>→ '+esc(c.count)+'</b>'+badge(c.amount,c.lo===c.hi?'':'amber')+
          '<small>'+esc(c.why)+'</small></div>').join('')||(t.block?'':'<small>'+esc(t.issue||'暂无候选，见下方排除原因')+'</small>'))+
        (t.block||t.amount!==t.fixed?'<div class="trial-rest">'+esc(unused(t))+'</div>':'')+'</article>'
    }).join('')||help('尚未录入纸质凭证，请点「编辑原单」添加。')
  }
  function results(r){
    const balances=r.counts.map(p=>'<div class="trial-count"><div><b>'+esc(p.id+' · '+p.floor)+'</b>'+
      '<small>'+esc(p.item+'　账 '+fmt(p.book)+' / 盘 '+(p.missing?'?':p.actual))+'</small></div>'+
      '<span>'+esc(diff(p))+'</span>'+badge('余 '+remaining(p),p.need>p.fixed||p.missing||p.duplicate?'amber':'plain')+'</div>').join('')
    return summary(r)+'<div class="trial-columns">'+
      card(title('receipt','凭证可以解释哪些单',badge(r.slips.length+' 张','plain')),tickets(r)+
        '<details><summary>排除原因 · '+r.rejected.length+' 条</summary><pre>'+esc(r.rejected.join('\n')||'无')+'</pre></details>','trial-panel')+
      '<div>'+card(title('sheets','逐单余额'),balances,'trial-panel')+
      card(title('swap','只按数量会怎样',badge('冲突 '+r.errors+' / '+r.baseline.length,'amber')),
        '<p>按录入顺序，一张单取第一张未用的同量凭证。</p><pre>'+esc(r.baseline.join('\n')||'无同量配对')+'</pre>','trial-panel trial-old')+'</div></div>'
  }
  function page(){
    if(!desk.trial)desk.trial={...(db.trialHandoff?.input||sample)}
    const d=desk.trial
    if(d.live!=null)d.counts=floorCounts(db,d.live)
    const r=trial(d,db)
    const sources=[['','分柜样例 / 手填'],...H.goods.map(g=>[g.i,'楼层盘点 · '+g.name])]
    const saved=db.trialHandoff
    return viewTitle('差异试算','',btn('trialEdit','编辑原单','outline','pen')+btn('trialSave','留到交接单','primary','join'))+
      '<div class="trial"><div class="trial-controls"><b>库管换班</b>'+select('trialSource',sources,d.live??'','aria-label="盘点来源"')+
      '<span>盘前时间窗</span>'+[10,30,60].map(m=>btn('trialTime',m+' 分',+d.minutes===m?'primary':'outline','',m)
        .replace('<button','<button aria-pressed="'+(+d.minutes===m)+'"')).join('')+textButton('trialReset','恢复样例')+'</div>'+
      '<p class="trial-hint">'+(d.live==null?'同楼层各单须属独立分柜，不能重复盘同一份库存。':'读取本页各楼层最新盘点。班次未标，纸质凭证须关联 #流水号。')+
      ' 盘少先查退料，盘多先查领料。物料、单位、楼层和时间须相符，跨班须指明单号。</p>'+
      results(r)+'<p class="trial-hint">按可覆盖总量最大试算，各种分法中相同的数量才列待核。争用区间不可相加，未确定分法的量保留在余额内。</p>'+
      '<div class="trial-send">'+field('接班库管要查什么',input('trialNote',d.note,'如，补盘 P3，向中班调取 T5 原联','maxlength="160"'))+
      btn('trialSave','留到交接单','primary','join')+'</div>'+
      '<p class="trial-hint">未留存的修改仅在本页。'+(saved?'已留一份快照，按 Alt + J 搜「换班差异试算」查凭据。':'留存后可在交接单查凭据及下载 TXT。')+'</p></div>'
  }
  function edit(d){
    const guide='空格分列，每组至多 30 行。时间用 HH:mm，跨日用 YYYY-MM-DDTHH:mm。列内不要加空格。'
    dialog('编辑试算原单',help(guide)+
      field('盘点 · 单号 物料 单位 楼层 班次 时间 账面 实盘',area('trialCounts',d.counts,'缺盘填 ?',5))+
      '<small>'+(d.live==null?'缺盘填 ?，实盘为 0 需明确填 0。':'楼层快照只读，修改须回到领退盘点。')+'</small>'+
      field('纸质凭证 · 单号 物料 单位 楼层 班次 时间 退/领 数量 关联单 状态',area('trialSlips',d.slips,'每行一张凭证',4))+
      '<small>关联单用逗号隔开，同班未指定填 *。状态填 待核 / 已记 / 排除。请勿重复抄入已登记单据。</small>'+
      (d.live==null?'':help('例如「纸01 牙具 套 3楼 早 13:55 退 2 #26 待核」。请按当前盘点行改品名、时间和编号。')),
      ()=>{
        const next={...d,counts:val('trialCounts'),slips:val('trialSlips')}
        trial(next,db)
        desk.trial=next
        modal.close()
        render()
      },'重新试算',true)
    $('#trialCounts').readOnly=d.live!=null
  }
  const actions={
    trialEdit(){edit(desk.trial)},
    trialTime(v){desk.trial.minutes=v;render();refocus(findAction('trialTime',v))},
    trialQuantity(j){
      const rows=lines(desk.trial.slips),row=rows[j]
      dialog('试改凭证量 · '+row[0],'<pre>'+esc(row.join(' '))+'</pre>'+
        field('试算数量（'+esc(row[2])+'）',input('trialQty',row[7],'','inputmode="decimal"'))+
        help('仅调整本次试算，其他单据不变。'),()=>{
          row[7]=val('trialQty').trim()
          const next={...desk.trial,slips:rows.map(r=>r.join(' ')).join('\n')}
          trial(next,db)
          desk.trial=next
          modal.close();render();refocus(findAction('trialQuantity',j))
        },'重新试算')
      $('#trialQty').select()
    },
    trialExclude(j){
      const rows=lines(desk.trial.slips)
      rows[j][9]=rows[j][9]==='排除'?'待核':'排除'
      desk.trial.slips=rows.map(row=>row.join(' ')).join('\n')
      render()
      refocus(findAction('trialExclude',j))
    },
    trialReset(){
      dialog('恢复分柜样例',help('将覆盖当前试算输入，保留此前的交接快照和业务数据。'),()=>{
        desk.trial={...sample};modal.close();render()
      },'恢复样例')
    },
    trialSave(){
      const d=desk.trial,r=trial(d,db),save=snapshot(d,r)
      dialog('留给接班库管',help(rule)+ '<p>'+esc(save.summary)+'</p>'+
        field('交接备注',input('trialMemo',d.note,'补充下一岗的核对事项','maxlength="160"'))+
        help(db.trialHandoff?'将替换上一份试算快照，原业务台账不变。':'仅保存本机快照，可从交接单下载含凭据 TXT。'),()=>{
          save.input.note=val('trialMemo')
          store({...db,trialHandoff:save})
          d.note=save.input.note
          modal.close();render()
          alertUser(memory?'临时模式，离开前请在交接单下载 TXT':'已留存 · 按 Alt + J 搜「换班差异试算」')
        },'确认留存')
    }
  }
  document.addEventListener('input',({target:t})=>{
    if(t.id==='trialNote')desk.trial.note=t.value
  })
  document.addEventListener('change',({target:t})=>{
    if(t.id!=='trialSource')return
    const live=t.value===''?null:+t.value
    t.value=desk.trial.live??''
    dialog('切换盘点来源',help('为避免串单，将替换当前试算输入，不改变上次交接。楼层数据取自本机演示台账，不带入样例凭证。'),()=>{
      desk.trial=live==null?{...sample}:{...sample,live,slips:''}
      modal.close();render()
    },'切换来源')
  })
  return {page,actions,handoff}
})()
