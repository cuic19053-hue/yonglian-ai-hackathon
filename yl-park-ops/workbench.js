'use strict';
// The receipt links are projections of the saved orders, never a second record of delivery.
const Desk=(()=>{
  let previewId, receipts=new Map(), outstanding=0;

  function indexSheets(){
    const index=P.sheetIndex(db);
    receipts=new Map();
    outstanding=0;
    for(const r of db.exports){
      const v=P.inspectSheet(db,r.id,index);
      if(v.changed&&!v.ack)outstanding++;
      for(const e of v.entries){
        if(!e.o)continue;
        const id=e.o.id;
        if(!receipts.has(id))receipts.set(id,[]);
        receipts.get(id).push({r,version:e.original[13],changed:v.changed,complete:v.complete,ack:v.ack});
      }
    }
    return outstanding;
  }

  const proofs=o=>receipts.get(o.id)||[];
  const pending=o=>proofs(o).filter(p=>p.changed&&!p.ack);
  const status=o=>o.handed===o.version?'已交接':P.states[o.state];
  const lastChange=o=>o.log.findLast(l=>l.action==='退款后待提交'&&l.version===o.version&&Number.isSafeInteger(l.amount));

  function evidence(o){
    const records=proofs(o);
    const next=draft(o)?'提交复核':o.state==='pending'?'等待另一人复核':o.handed!==o.version?'导出二次使用表':'核验交接表';
    return `<section class="proof">
      <div class="between"><h3>${icon('check',17)} 交接凭证</h3><span>${records.length} 份</span></div>
      ${records.length?records.map(({r,version,changed,complete,ack})=>{
        const message=!changed?'本表有效':ack?'旧表失效 · 已确认换版':complete?'旧表失效 · 待回执':'旧表失效 · 暂停复用';
        return `<button class="proofLink ${changed&&!ack?'invalid':''}" data-act="inspect" data-key="${esc(r.id)}" type="button">
          <span><b>${esc(r.receiver)}</b><small>${esc(r.id)} · v${version} · ${esc(r.user)}</small>
          <strong>${message}</strong></span>${icon('next',16)}</button>`;
      }).join(''):'<p class="noSheet">本单暂无交接记录</p>'}
      ${pending(o).length?'<p class="replaceNote">请通知原接收方停用旧表，换版后核对回执。</p>':''}
      <div class="nextStep"><span>下一步</span><b>${next}</b></div>
    </section>`;
  }

  function voucher(o){
    const s=o.source,change=lastChange(o);
    return `<section class="voucher">
      <div class="passArt"><div class="passTitle">永联景区 <span>票单存根</span></div><b>v${o.version}</b></div>
      <div class="passBody">
        <div class="between">${platform(o.platform)}${label(status(o),o.state)}</div>
        <strong class="passId">${esc(o.code)}</strong>
        <div class="passMeta"><span>${esc(o.ticket)} · 净 ${o.qty-o.rq} 张</span><span>${esc(o.day)}</span></div>
        <div class="passValue"><span>净票款</span><b>${yuan(o.amount-o.ra)}</b></div>
        ${change?`<div class="passDelta">v${o.version-1} → v${o.version}　最近退款 −${yuan(change.amount)}</div>`:''}
      </div>
      <div class="stub"><span>${esc(s.batch)} · 第 ${s.row} 行</span><span>${esc(s.file)}</span></div>
    </section>`;
  }

  function preview(id){
    previewId=id;
    const panel=$('#previewTicket');
    if(!panel)return;
    for(const el of $$('.orderCode'))el.setAttribute('aria-pressed',String(el.dataset.key===id));
    const o=id&&P.orderOf(db,id);
    panel.innerHTML=o?voucher(o)+evidence(o)+
      `<div class="proofButtons">${btn('detail','订单详情','ticket','',id)}${o.handed===o.version?
        btn('inspect','核验交接','check','outline',proofs(o)[0]?.r.id,!proofs(o).length):
        btn('locate','定位本单','next','outline',id)}</div>`:
      '<div class="blankPass">'+icon('ticket',36)+'<b>暂无票单</b>可更换日期或筛选条件</div>';
  }
  function syncPreview(preferred=previewId){
    if(!$('#previewTicket'))return;
    const pageIds=$$('.orderCode').map(el=>el.dataset.key);
    preview(pageIds.includes(preferred)?preferred:pageIds[0]);
  }
  function peek(id){
    if(!$('#previewTicket')?.offsetWidth)return openDetails(id);
    preview(id);
  }

  function row(o,review,checkable){
    const change=lastChange(o),needs=pending(o),net=o.amount-o.ra;
    const key=esc(o.id),code=esc(o.code);
    const identity=`<button class="orderCode" type="button" data-act="peek" data-key="${key}" aria-label="查看 ${esc(o.platform)} ${code}">${platform(o.platform)}
      <span class="codeText">${code}</span></button>`;
    const version=`<span class="version">${change?'<s>v'+(o.version-1)+'</s>'+icon('arrow',13):''}<b>v${o.version}</b></span>`;
    const amount=`<div class="rowMoney"><b>${yuan(net)}</b>${change?`<small class="moneyChange"><s>${yuan(net+change.amount)}</s> <span>−${yuan(change.amount)}</span></small>`:
      o.rq?label(o.qty===o.rq?'全退':'部分退','refund'):''}</div>`;
    const alert=needs.length?`<button class="oldProof" data-act="inspect" data-key="${esc(needs[0].r.id)}" type="button">${icon('info',14)}<span>${esc(needs[0].r.receiver)} · ${esc(needs[0].r.id)} ${needs[0].version===o.version?'本单未变，原表停用':'旧表失效'}${needs.length>1?' 等 '+needs.length+' 份':''}</span>${icon('next',12)}</button>`:'';
    return [
      checkable?`<input type="checkbox" aria-label="选择 ${esc(o.platform)} ${code}" ${eligible(o)?'data-order="'+key+'"':'disabled'} ${selected.has(o.id)?'checked':''}>`:'',
      identity+alert,
      `<span class="orderGoods">${esc(o.ticket)}</span><small class="sub">净 ${o.qty-o.rq} 张</small>`,
      amount,
      `<div class="orderStage">${label(status(o),o.state)}${version}</div>${review?'<small class="sub">提交人 '+esc(o.submitter||'—')+'</small>':''}`,
      `<div class="inline">${btn('detail','详情','','link',o.id)}${review?'':btn('refund','退款','','link',o.id,o.rq===o.qty)}</div>`
    ];
  }

  // Trigger on the successful write only. Filtering, reloading and replaying never call this.
  function refunded(id){
    $('#toast').classList.remove('on');
    previewId=id;
    if(page==='ticket'&&tab==='list'){
      // 一次退票只送审被修改的订单，保持原行、页码及其他单据的相对位置。
      manualSelection=true;
      selected=new Set([id]);
      render();
      if(!$$('.orderCode').some(el=>el.dataset.key===id))locate(id);
    }else locate(id);
    const code=$$('.orderCode').find(el=>el.dataset.key===id);
    if(code){
      const row=code.closest('tr');
      row.classList.add('revised');
      code.focus({preventScroll:true});
      row.scrollIntoView({block:'nearest',behavior:'instant'});
      $('#previewTicket .passValue')?.classList.add('revisedNet');
    }
    const o=P.orderOf(db,id);
    const change=lastChange(o);
    const message=`${o.code} 已换为 v${o.version}，净额 ${yuan(o.amount-o.ra)}${change?'，减少 '+yuan(change.amount):''}。请重新提交复核。`;
    if(code)$('#feedback').textContent=message;
    else notify(message);
  }

  function productLots(db,sku,lots,date,audit){
    const sellable=new Set(lots.map(l=>l.id));
    const blocked=db.lots.filter(l=>l.sku===sku&&l.stock>0&&!sellable.has(l.id));
    const badges=lots.map(l=>{
      const life=P.life(l,date);
      return `<span class="lotChip ${life.days<=7?'soon':''}"><b>${esc(l.batch)}</b><span>${l.stock} 件</span>
        <small>${l.expiry?(life.days<=7?esc(life.label):esc(l.expiry)+' 到期'):'未列效期 · 待核'}${l.held?' · 另待检 '+l.held:''}</small></span>`;
    });
    for(const l of blocked){
      const a=audit.lots.get(l.id);
      const reason=P.life(l,date).days<0?'过期禁售':a.issues.length?'流水待核':'待检禁售';
      badges.push(`<span class="lotChip locked"><b>${esc(l.batch)}</b><span>${l.stock} 件</span><small>${reason}</small></span>`);
    }
    return '<span class="lotStrip">'+(badges.join('')||'暂无在库批次')+'</span>';
  }

  function allocation(){
    const target=$('#allocation');
    if(!target)return;
    target.replaceChildren();
    if(!Object.keys(cart).length||$('#basket [data-act=checkout]').disabled)return;
    const {lines}=P.planSale(db,cart);
    const audit=P.auditStock(db);
    target.innerHTML='<div class="between"><b>预计扣库</b><small>结算时可改批</small></div>'+
      lines.map(l=>{
        const lot=P.lotOf(db,l.lot);
        const free=P.sellable(audit.lots.get(l.lot));
        return `<div class="planRow"><span>${esc(lot.batch)}</span><span>${free} − ${l.qty} = ${free-l.qty} 件</span></div>`;
      }).join('');
  }

  function stockStep(m){
    if(!m)return '';
    const before=m.balance-m.delta;
    return `<div class="stockStep" style="--ratio:${before?m.balance/before:0}">
      <span>售前 ${before}</span>${icon('arrow',15)}<b>扣 ${-m.delta} 件</b>${icon('arrow',15)}<span>售后 ${m.balance}</span>
      <i aria-hidden="true"></i></div>`;
  }
  return {indexSheets,evidence,voucher,syncPreview,peek,row,refunded,productLots,allocation,stockStep};
})();
