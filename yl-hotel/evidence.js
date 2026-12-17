'use strict'
// Read-only drill-downs leave the active form and the handoff filters intact.
function proofLine(label,value,body=''){
  return '<article class="proof"><div><b>'+esc(label)+'</b><strong>'+esc(value)+'</strong></div>'+body+'</article>'
}
function sourceLines(rows){
  return rows.map(r=>'<div class="original">'+(r.originLine!=null?
    '原行 #'+r.originLine+'　'+esc(r.originText)+' · 本次退 '+H.amount(r.i,r.qty):
    '#'+r.line+'　'+esc(r.source))+'</div>').join('')
}
function originalPost(o,k){
  const before=(o.originals||o.reportOriginals)?.[k]
  return before!=null&&before!==o.reports[k]?'<details><summary>'+H.posts[k]+'岗 · 核对前原文</summary>'+
    sourceLines(H.parse(before,true).lines)+'</details>':''
}
function roomProof(floor,i){
  const b=H.floorTrail(db,floor,i),g=H.goods[i],p=b.previous
  const overview='账面 '+b.book+g.unit+'　'+(b.actual===null?'待盘':'实盘 '+b.actual+'　差异 '+H.signed(b.diff))
  const context=p&&!b.current?help('上次实盘 '+p.qty+'，当时账面 '+p.book+'，差异 '+H.signed(p.diff)+'。盘后净变动 '+H.signed(b.net)+'，请重新清点。',true):
    help('按登记顺序倒排，期初 '+b.start+g.unit+'。差额变化 = 本次差异 − 上次差异，不代表实际消耗。')
  const entries=b.entries.reverse().map(r=>{
    const label='#'+r.id+'　'+r.kind+' '+r.qty+g.unit
    const value='账面 '+r.book+(r.diff!==null?' · 差异 '+H.signed(r.diff):'')
    return proofLine(label,value,'<small>'+esc(r.time+'　'+r.who)+'</small>'+
      (r.delta!==null?'<p>较上盘差额变化 '+H.signed(r.delta)+g.unit+'</p>':'')+
      (r.doc?'<p>单据 '+textButton('readDoc',esc(r.doc),r.doc)+
        (r.against?' · 退自 '+textButton('readDoc',esc(r.against),r.against)+' · '+esc(r.shift+' '+r.returnNote):'')+
        '</p>'+sourceLines(r.sources):'')+
      (r.note?'<p>备注　'+esc(r.note)+'</p>':'')+
      (r.review?'<p>复核 #'+r.review.id+'　'+esc(r.review.who+' · '+r.review.note)+'</p>':''))
  }).join('')
  dialog(floor+' · '+g.name+'凭据','<p class="summary">'+overview+'</p>'+context+(entries||empty('只有期初数，暂无登记')))
}
function orderProgress(o){
  return '<h3>核准与实际收货</h3>'+table(['品名','核准','净收','待审','核准减净收','收退单'],H.orderBalance(db,o.code).map(p=>[
    H.catalog[p.i].name,H.amount(p.i,p.buy),p.received,p.pending,p.left,p.codes.map(code=>textButton('readDoc',esc(code),code)).join('<br>')||'—']))
}
function foodProof(i){
  const t=H.trace(db,i),g=H.catalog[i],unit=g.unit
  const docs=refs=>refs.map(r=>{
    const d=db.docs.find(d=>d.code===r.code)
    return '<details open><summary>'+esc(d.code+' · '+d.type+' '+r.qty+unit+' · '+d.party+(d.against?' · '+d.shift+' 退自 '+d.against:''))+'</summary>'+
      sourceLines(d.items.find(p=>p.i===i).sources)+(d.against?'<p>'+esc(d.note)+'</p>':'')+
      '<small>'+esc(d.who+' 制单 · '+d.reviewer+' 审核 #'+d.reviewId)+'</small>'+(d.orderCode?orderLink({...d,items:d.items.filter(p=>p.i===i)}):'')+'</details>'
  }).join('')
  const count=t.count?'#'+t.count.id+' '+t.count.who+' 实盘 '+t.count.qty+(t.actual===null?'（已失效）':''):'无盘点'
  const review=H.latestReview(db,t.key)
  dialog(g.name+' · 去向凭据',
    '<p class="summary">'+db.day+'　账存 '+t.now+unit+'　'+(t.actual===null?'待盘':'实盘 '+t.actual+unit+'　仓库缺口 '+H.signed(t.stockDiff))+'</p>'+
    help(count+'。期初 '+t.start+'，送货 '+t.received+'，退货 '+t.sentBack+'，净领 '+t.issued+'，理论 '+t.expected+'。仓库推算流出减理论 '+(t.diff??'待盘')+'。',t.actual===null)+
    docs(t.incoming)+t.destinations.map(d=>proofLine(d.party,'领用偏差 '+H.signed(d.diff)+unit,
      '<p>领料 '+d.taken+' − 退料 '+d.returned+' = 净领 '+d.issued+' − 理论 '+d.expected+'</p>'+docs(d.docs)+
      (d.kitchen?'<p>厨房 #'+d.kitchen.id+'　期初 '+d.kitchen.opening+'，余料 '+d.kitchen.remaining+'，报损 '+d.kitchen.waste+
        '，推算用量 '+d.kitchen.used+'，减理论 '+H.signed(d.kitchenDiff)+'</p><small>'+esc(d.kitchen.who+' · '+d.kitchen.note)+'</small>':help('厨房待盘，无法核对用量。'))+
      (d.sales.map(s=>'<p>#'+s.id+'　'+esc(s.dish)+' '+s.qty+' 份 × '+s.per+' = '+s.used+unit+' · '+esc(s.who)+'</p>').join('')||help('无销售登记',true)))).join('')+
    db.sales.filter(s=>s.i===i&&s.correctionOf).map(s=>{
      const old=db.sales.find(o=>o.id===s.correctionOf)
      return help('销售更正 #'+old.id+' '+old.party+' '+old.dish+' '+old.qty+' 份 → #'+s.id+' '+s.party+' '+s.dish+' '+s.qty+' 份 · '+s.who+' '+s.reason)
    }).join('')+
    (review?help('复核 #'+review.id+' '+review.who+' · '+review.note):'')+
    help('按包厢名称核对。厨房盘存与仓库分开，差异需核实原始凭据。'))
}
function reviewTrail(key){
  const n=H.latestReview(db,key)
  return '<pre>'+esc(n.facts||'早期说明无结构化凭据，请查原流水。')+'</pre>'+
    db.notes.filter(r=>r.key===key).map(r=>proofLine('#'+r.id+'　'+r.who,r.status||'仅说明',
      '<p>'+esc([r.owner,r.note,r.proof].filter(Boolean).join(' · '))+'</p>')).join('')
}
function inspectProof(ref){
  switch(ref.kind){
    case 'review':return dialog('原凭据 · 跟进记录',reviewTrail(ref.key))
    case 'room':return roomProof(ref.floor,ref.i)
    case 'food':return foodProof(ref.i)
    case 'batch':return batchDetail(ref.code,true)
    case 'doc':return docReview(ref.code,true)
    case 'work':{
      const who=H.staff[ref.k],w=db.work.find(w=>w.who===who)
      return dialog(who+' · 实做凭据',help('排房 '+H.plan[ref.k].join('、')+'。仅按本人已确认的实做房号试算。')+
        (w?'<p class="summary">实做 '+w.rooms.length+' 间 × ¥'+w.rate+' = '+money(w.pay)+'</p>':empty('暂无登记'))+
        db.events.filter(e=>e.area==='计件'&&e.who===who).reverse().map(e=>proofLine('#'+e.id+' '+e.what,e.time,'<p>'+esc(e.detail)+'</p><pre>'+esc(e.raw)+'</pre>')).join(''))
    }
    case 'posts':case 'order':{
      const o=ref.code?db.orders.find(o=>o.code===ref.code):db
      const c=H.combine(o.reports,o.separateLines)
      return dialog((ref.code||'六岗草稿')+' · 岗位原行',separateSummary(o)+(o.state==='已交采购'?orderProgress(o):'')+H.posts.map((post,k)=>{
        const dup=c.duplicates.filter(r=>r.post===post).map(r=>r.line)
        return proofLine(post+'岗',dup.length?'重复行 '+dup.join('、'):'',
          sourceLines(H.parse(o.reports[k],true).lines)+originalPost(o,k))
      }).join(''))
    }
  }
}


function stockProof(i){
  const g=H.catalog[i],s=H.stock(db,i)
  const moves=H.stockTrail(db,i)
  dialog(g.name+' · 中心仓流水',
    '<p class="summary">期初 '+s.start+' + 入 '+s.into+' − 出 '+s.out+' = '+H.amount(i,s.now)+'</p>'+
    help('从最近一笔往前查，按审核或登记流水号排序。待审、驳回及盘点不改变库存。')+
    (moves.reverse().map(r=>proofLine('#'+r.id+' '+r.type+' · '+r.party,r.before+' → '+r.balance+'（'+H.signed(r.change)+g.unit+'）',
      '<small>'+esc([r.time,r.shift,r.who,r.reviewer?'复核 '+r.reviewer:''].filter(Boolean).join(' · '))+'</small>'+
      (r.code?'<div>'+textButton('readDoc',esc(r.code),r.code)+' '+esc([r.sourceNo,r.orderCode,r.against?'退自 '+r.against:''].filter(Boolean).join(' · '))+'</div>'+
        sourceLines(r.sources):'')+
      (r.note?'<p>'+esc(r.note)+'</p>':''))).join('')||empty('尚无收发记录')))
}

