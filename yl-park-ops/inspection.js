'use strict';
// 同一套分流表单用于原台账和独立演练。演练只在内存中运行，关闭即丢弃。
const Inspection=(()=>{
  const box=`<svg class="qcBox" viewBox="0 0 86 60" aria-hidden="true" fill="none">
    <ellipse cx="41" cy="52" rx="35" ry="5" fill="#093a36" opacity=".16"/>
    <path fill="#fff5cb" d="m7 15 32-10 31 10-31 11z"/><path fill="#f4bd68" d="M7 15 39 26v28L7 42z"/>
    <path fill="#d58b45" d="M39 26 70 15v27L39 54z"/><path fill="#ffdf99" d="m22 20 32-10 7 2-32 11v10l-7-2z"/>
    <path d="m13 34 10 3" stroke="#754c2c" stroke-width="3"/><circle cx="64" cy="35" r="12" fill="#f3fbf3" stroke="#237b6d" stroke-width="4"/>
    <path stroke="#11534c" stroke-width="5" stroke-linecap="round" d="m73 44 9 9"/><path stroke="#237b6d" stroke-width="2.5" d="m58 35 4 4 8-9"/>
  </svg>`;
  function rail(audit=P.auditStock(db)){
    const all=[...audit.inspections.values()],pending=all.filter(t=>!t.decision);
    const qty=P.sum(pending,t=>t.source.delta);
    const first=pending[0]?.source;
    return `<section class="qcRail ${qty?'waiting':''}" aria-label="退货验收">
      ${box}<div><strong>退货验收 <em>${qty?'隔离 '+qty+' 件':'暂无待检'}</em></strong>
      <small>${first?esc(P.lotOf(db,first.lot).batch)+(pending.length>1?' 等 '+pending.length+' 笔':'')+' · 已计退款，验收前禁售':'按原批次隔离，验收时不再退款'}</small></div>
      <div class="qcActions">${btn('inspectLab','试一笔','','link')}${btn('inspectGoods',qty?'去验收 '+pending.length+' 笔':'验收记录','',qty?'primary':'outline')}</div></section>`;
  }
  function status(audit,s,readOnly){
    if(!s.hold)return '';
    const m=audit.inspections.get(s.id)?.decision;
    const text=m?'已验收 · 放行 '+m.release+' / 报损 '+(-m.delta):'待检 '+s.delta+' 件 · 禁售';
    return readOnly?label(text):btn('inspectItem',text+' ›','','link',s.id);
  }
  function movement(m){
    if(m.countedHeld!==undefined)return '非待检 '+(m.balance-m.countedHeld)+' · 隔离区 '+m.countedHeld+' / ';
    return m.type==='退货验收'?'放行 '+m.release+' · 报损 '+(-m.delta)+' · '+esc(m.source)+' / ':m.hold?'隔离待检 / ':'';
  }
  function queue(){
    const audit=P.auditStock(db),tasks=[...audit.inspections.values()].reverse();
    tasks.sort((a,b)=>Number(!!a.decision)-Number(!!b.decision));
    const pending=tasks.filter(t=>!t.decision).length;
    dialog('退货验收 · '+pending+' 笔待检',`
      <div class="between wrap"><b>当前经办人　${esc(user)}</b>
      <button type="button" id="qcExport" class="outline" ${tasks.length?'':'disabled'}>导出全部验收清单</button></div>
      ${tasks.length?'<input type="search" aria-label="查找退货" id="qcSearch" placeholder="小票号、退货流水号、原批次或商品">':''}
      <div id="qcList"></div>
      <div class="between wrap"><small>同一浏览器存档交接 · 先核对实物与批号</small>${btn('inspectLab','试一笔','','link')}</div>`,'',null,'medium qc');
    const draw=()=>{
      const q=$('#qcSearch')?.value.trim().toUpperCase();
      const list=tasks.map(({source:s,decision:m})=>{
        const a=audit.lots.get(s.lot),l=a.lot,name=P.itemOf(db,l.sku).name;
        if(q&&![name,s.key,s.id,s.ref,l.batch,m?.id].some(k=>k?.toUpperCase().includes(q)))return '';
        return `<article class="qcCard"><div><b>${esc(name)} · ${esc(l.batch)} × ${s.delta}</b>
          <small>${s.ref}　${esc(s.key)} · ${esc(s.user)}　${s.time}</small>
          <small>${m?movement(m)+esc(m.user):'隔离待检 · '+esc(P.life(l).label)+' · '+esc(s.note)}</small></div>
          ${btn('inspectItem',m?'看凭证':a.issues.length?'待核对':'去验收','','outline',s.id)}</article>`;
      }).join('');
      $('#qcList').innerHTML=list||empty(q?'查无记录，请核对原小票或退货号':'暂无待检记录。从小票选择「退货待检」后在此交接。');
    };
    if($('#qcSearch'))$('#qcSearch').oninput=draw;
    $('#qcExport').onclick=()=>{try{download('退货验收_'+P.today(),P.inspectionRows(db));}catch(e){fail(e);}};
    draw();
  }
  function lab(){
    const d=P.seed();
    const sale=P.sell(d,{YL001:5},P.people[0],'扫码','',P.today(),'DEMO-5');
    P.returnGoods(d,sale.id,0,2,'外包装待查',sale.user,'DEMO-2',true);
    detail(d.moves[0].id,d);
  }
  function next(d,sku){
    const lot=P.available(d,sku)[0];
    return lot?lot.batch:'无可售批次';
  }
  function route(qty,pass,loss,animate=false){
    return `<section class="qcRoute ${animate?'qcDone':''}" aria-label="本笔退货去向">
      <div class="qcOrigin">${box}<span>原批隔离<b>${qty} 件</b></span></div>
      <svg viewBox="0 0 84 100" preserveAspectRatio="none" aria-hidden="true">
        <path class="qcPass" d="M0 50 H20 Q40 50 40 31 Q40 23 53 23 H84" style="--width:${pass/qty*7+1};opacity:${pass?1:.25}"/>
        <path class="qcFail" d="M0 50 H20 Q40 50 40 69 Q40 77 53 77 H84" style="--width:${loss/qty*7+1};opacity:${loss?1:.25}"/>
      </svg>
      <div class="qcSplit"><div>放行回架 <b>${pass} 件</b></div><div>验收报损 <b>${loss} 件</b></div></div>
    </section>`;
  }
  function detail(id,sandbox=null,saved=null){
    const d=sandbox||db,actor=sandbox?P.people[1]:user;
    const audit=P.auditStock(d),task=audit.inspections.get(id);
    P.requireThat(task,'未找到待检退货，请重查原小票');
    const {source:s,decision:m}=task,a=audit.lots.get(s.lot),l=a.lot,life=P.life(l);
    const blocked=a.issues.length>0,own=s.user===actor,editable=!m&&!own&&!blocked;
    const head=`<div class="qcTicket">
      <div class="between"><b>${esc(P.itemOf(d,l.sku).name)}</b>${label(blocked?'流水异常':m?'已验收':life.days<0?'过期禁售':'隔离待检',blocked||life.days<0?'rejected':m?'approved':'pending')}</div>
      <strong>${esc(l.batch)}</strong><span>${l.expiry||'未列效期，须核实口径'} · 收银日 ${P.today()}</span>
      <small>小票 ${s.ref}　退货 ${esc(s.key)}　凭证 ${s.id}</small>
      <small>${esc(s.user)} · ${s.time} · ${esc(s.note)}</small>
      <div class="qcNet">已退 ${s.delta} 件 · ${yuan(-s.amount)} <b>验收收支 ¥0.00</b></div></div>`;
    const intro=sandbox?'<div class="qcTrial">独立演练 · 跨批卖 5 件，原批退 2 件 · 不写存档</div>':'';
    const switcher=own&&!m&&!blocked?`${note('退货人不能自验。请交给另一人，切换模拟经办人后继续。','warn')}
      <div class="qcSwitch">${P.people.filter(p=>p!==actor).map(p=>`<button type="button" data-switch="${esc(p)}" class="outline">切换为 ${esc(p)}</button>`).join('')}</div>`:'';
    const form=`<div class="qcFields">
      ${input('release','核实可放行（件）',sandbox?1:'','id="qcRelease" type="number" inputmode="numeric" required min="0" max="'+s.delta+'"')}
      ${input('loss','核实需报损（件）',sandbox?1:'','id="qcLoss" type="number" inputmode="numeric" required min="0" max="'+s.delta+'"')}
      </div>
      <div id="qcPreview" aria-live="polite"></div>
      ${input('reason','验收依据 · '+actor,sandbox?'演练复核外包装与数量':'','required maxlength="100" placeholder="实物核查结果，整笔确认后不能重办"')}
      <label class="qcConfirm"><input type="checkbox" required id="qcCheck">已核对实物、原批号及报损授权，确认整笔去向</label>`;
    const history=m?`<div class="qcResult" role="status"><b>${saved&&!saved.replay?'已完成验收':'原验收凭证'} · ${m.id}</b>
      <small>${esc(m.user)} · ${m.time} · ${esc(m.note)}</small></div>
      ${route(s.delta,m.release,-m.delta,!!saved&&!saved.replay)}
      <div class="qcOutcome">验收时账面 ${m.balance-m.delta} → ${m.balance} 件 · 退款不变<br>
      当前本批可售 ${P.sellable(a)} 件 · 下一件优先 <b>${esc(next(d,l.sku))}</b></div>`:'';
    const links=sandbox?btn('inspectLab','复位重演','reset','outline'):
      btn('inspectGoods','验收记录','history','link')+btn('receipt','查原小票','','outline',s.ref);
    dialog(sandbox?'退货验收 · 试一笔':'退货验收 · '+id,
      intro+head+history+(blocked?note(esc(a.issues.join('、'))+'。请暂停处理，回批次盘点核实。','warn'):switcher)+
      (editable?form:'')+`<div class="between wrap qcLinks">${links}</div>`,
      editable?(sandbox?'模拟验收':'确认验收'):'',f=>{
        P.requireThat($('#qcCheck').checked,'请先核对实物和授权');
        const apply=x=>P.inspectReturn(x,id,f.release,f.loss,f.reason,actor);
        const response=sandbox?apply(d):commit(apply);
        if(!sandbox)render();
        detail(id,sandbox,response);
      },'medium qc');
    for(const button of $$('#dlg [data-switch]'))button.onclick=()=>{
      user=button.dataset.switch;render();detail(id);
    };
    if(!editable)return;
    const preview=()=>{
      const target=$('#qcPreview'),pass=$('#qcRelease'),loss=$('#qcLoss');
      $('#qcCheck').checked=false;
      try{
        P.requireThat(pass.value!==''&&loss.value!=='','共 '+s.delta+' 件。请分别输入放行与报损，无则填 0。未核实请保留待检。');
        const ok=P.integer(pass.value,true),bad=P.integer(loss.value,true);
        const trial=structuredClone(d);
        P.inspectReturn(trial,id,ok,bad,'试算',actor);
        target.innerHTML=route(s.delta,ok,bad)+`<div class="qcOutcome">
          本批可售 <b>${P.sellable(a)} → ${P.sellable(a)+ok}</b> 件 · 账面 ${l.stock} → ${l.stock-bad} 件<br>
          下一件优先 <b>${esc(next(d,l.sku))} → ${esc(next(trial,l.sku))}</b></div>`;
      }catch(e){target.innerHTML=note(esc(e.message),'warn');}
    };
    $('#qcRelease').oninput=$('#qcLoss').oninput=preview;
    $('#dlg [name=reason]').oninput=()=>{$('#qcCheck').checked=false;};
    preview();
  }
  return {rail,queue,detail,lab,status,movement};
})();
