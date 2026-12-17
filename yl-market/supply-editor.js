'use strict';
function supplyPractice(s){
  W.initialize(s);
  const list=M.rank(s.products,s.date),product=list.find(p=>p.name==='红颜草莓'&&p.eligible);
  if(!product||!Number.isInteger(product.tile)||!UI.tiles[product.tile])return s;
  const pair=M.pairWith(list,product),channel=M.channels[1],brand=s.brands[0];
  s.selected=product.id;s.pair=pair?.id??null;
  const image='pack'+product.tile;
  const frame={image,width:Framing.sample.width,height:Framing.sample.height,...Framing.sampleMark(),pad:false};
  W.focus(s,W.revision(s,{product,pair,channel,brand:{...brand},brandIndex:0,demo:true,date:s.date,price:true,image,frame,
    ...M.generate(product,brand,channel,pair)}));
  s.draft.body+='\n周六早上把草莓铺在热吐司上。';
  if(!W.inspect(s,s.draft).blocked)W.adapt(s,M.channels.filter(c=>c!==channel));
  return s;
}
// Single local plan per product identity. Only explicitly selected editable CTAs change.
function supplyEntry(p,d=null){
  const plan=Supply.lookup(state,p,d?.demo??state.demo);
  const amount=d&&plan?.allocated[M.channels.indexOf(d.channel)];
  const issue=d&&(Supply.issues(state,d).length||W.supplyQueue(state,d).length);
  const label=d?'渠道分货':plan?'调整分货':'试算分货';
  const heading=plan?(d?d.channel+' 分得 '+amount+' 斤':plan.lot+' · 可分 '+plan.available+' 斤'):'一批货，三个渠道';
  const detail=plan?(d?d.allot?'本稿限供 '+d.allot.amount+' 斤':'未写入限供量':plan.allocated.map((n,j)=>['笔记','社群','门店'][j]+' '+n).join(' · ')):'先核余量，再写限供';
  return `<div class="stockEntry ${issue?'checkPool':''}">${crateMark()}
    <div><b>${e(heading)}</b><small>${issue?'数量待核 · ':''}${e(detail)}</small></div>
    ${btn(d?'supplyStudio':'supplyBoard',label+i('next',14),'link')}</div>`+
    (d?.allot&&d.status==='editing'?btn('clearAllot','取消本稿限供，恢复原引导','link unbind'):'')+
    (d&&W.supplyQueue(state,d).length?btn('tab','去审稿记录核查旧版','link unbind','data-id="3"'):'');
}
function crateMark(){
  return `<svg class="crate" viewBox="0 0 56 50" aria-hidden="true">
    <path fill="#35714e" d="M29 18Q23 1 42 3Q40 13 29 18M26 19Q10 18 9 7Q21 6 26 19"/>
    <g fill="#d95032"><circle cx="16" cy="21" r="9"/><circle cx="39" cy="21" r="9"/></g>
    <circle cx="28" cy="20" r="10" fill="#ef9d26"/>
    <path fill="#9d5b25" d="M5 23h46l-4 23H9z"/><path fill="#e3ab65" d="M2 23h52v8H2zM5 34h46v8H5z"/>
    <path fill="#fff3d1" d="M21 26h14v12H21z"/><path d="M25 31h6m-6 3h4" stroke="#9d5b25"/></svg>`;
}
function supplyHandoff(add,rows){
  for(const plan of state.supplies||[]){
    const p=rows.find(x=>Supply.key(x,state.demo)===plan.key);
    const summary=Supply.summary(plan);
    const missing=!p?.eligible;
    add('第9行 · 渠道分货',plan.name+' · '+(missing?'暂停取用':plan.gap?'少 '+plan.gap+' 斤':'可分 '+plan.available+' 斤'),
      (plan.demo?'合成示例':'本机填报')+' · '+summary,
      missing?'商品当前不在表内或不可推广，回选品核对。':'仅主品，按批次确认实盘和已接订单。未连接库存，不代替锁货。',missing||plan.gap?1:2);
  }
  for(const d of monitored().filter(x=>x.allot||Supply.issues(state,x).length)){
    if(W.task(state,d).closed)continue;
    const a=W.inspect(state,d,rows);
    add('第8行 · 限供核对',d.version+' · '+d.product.name+' · '+d.channel,
      (d.allot?d.allot.lot+' · 稿内 '+d.allot.amount+' 斤':'未绑定分货')+' · '+(a.reasons.join(' / ')||status[d.status]),
      a.blocked?'停发，核对旧版回执和限供量，再修订。':a.ready?'核实实际余量后人工交付。':'核对主品限供量后逐版人工签注。',a.blocked?1:a.ready?3:2);
  }
}
function openSupply(p,d=null){
  const product=W.find(rows,p);
  if(!product||Supply.key(p,d?.demo??state.demo)!==Supply.key(product,state.demo))
    throw Error('主品身份或数据来源已变，请返回选品核对现有商品');
  const plan=Supply.lookup(state,p);
  const active=W.active(state).filter(x=>Supply.key(x.product,x.demo)===Supply.key(p,state.demo));
  const sample={onHand:50,committed:10,reserve:4,priority:-1,request:[20,20,20],lot:'演示 A 盘',source:'合成演练 · 早班盘点',operator:'模拟选品岗'};
  const blank={onHand:'',committed:'',reserve:'',priority:-1,request:['','',''],lot:'',source:'',operator:''};
  const start=plan||(state.demo?sample:blank);
  const number=(id,label)=>`<label>${label}<input id="${id}" aria-label="${label}（斤）" inputmode="numeric" autocomplete="off" placeholder="待填" maxlength="6"></label>`;
  const card=(name,j)=>`<div class="poolLine" style="--tone:${['#397459','#ad512c','#466399'][j]}">
    <label>${name}<input id="ask${j}" inputmode="numeric" aria-label="${name}需求（斤）" maxlength="6" placeholder="待填"></label>
    <div class="poolBar" aria-hidden="true"><div></div></div>
    <output id="out${j}" aria-label="${name}分得斤数">—</output></div>`;
  openModal(p.name+' · 渠道分货',`
    <div class="poolIntro">
      ${pic(productImg(product),p.name,[],'poolCover')}
      <div><span>${state.demo?'合成演练':'本机填报'} · 仅分主品 · 整斤</span>
        <h3 id="poolHeadline">等待盘点</h3><div id="poolMath"></div>
      </div>
      <div id="poolResult" aria-live="polite"></div>
    </div>
    ${!product.eligible?'<p class="warn">本品当前不可推。可登记盘点，不能写入稿件。'+e(product.reason)+' 需先回选品核实，分货不会解除停推。</p>':''}
    <div class="poolLayout">
      <section class="poolSource">
        <h3>门店这批有多少 <small>单位 · 斤</small></h3>
        <div class="poolAmounts">${number('onHand','实盘')}${number('committed','已占用')}${number('reserve','预留')}</div>
        <p class="poolHint">实盘含已接未提订单。已占用和预留不可重复计入，不含在途。</p>
        <div class="poolRecord">
          <label>批次<input id="poolLot" placeholder="店别与批次代号" maxlength="32"></label>
          <label>经办岗位<input id="poolOperator" placeholder="填写岗位代号" maxlength="24"></label>
          <label>盘点依据<input id="poolSource" placeholder="如当班盘点单与核对时间" maxlength="64"></label>
        </div>
      </section>
      <section class="poolDemand">
        <h3>这批怎么分<select id="poolMethod" aria-label="分货规则">${options(Supply.methods,start.priority+1)}</select></h3>
        <div class="poolLegend">渠道需求 <span>实色分得 · 斜纹缺口</span><b>分得 / 斤</b></div>
        ${M.channels.map(card).join('')}
        <div id="poolCompare" aria-live="polite"></div>
        <button type="button" class="link" id="poolShrink">核算损耗后承诺</button>
      </section>
    </div>
    <div id="poolPlanNote" aria-live="polite"></div>
    <div id="poolWrites"></div>
    <details class="poolAbout"><summary>分配依据与使用边界</summary>
      <p>各渠道按需求比例分配，先取整，再按小数余数从大到小补 1 斤。余数相同时按列表顺序。选择优先渠道后先满足它，其余渠道按比例分剩余量。需求小于可分量时保留余量。填 0 表示该渠道不申请。</p>
      <p>同来源、品名、品类和产地在本机共享一张当前单。换批或渠道数量变化会停用对应批准。只约束主品的明确限供承诺，搭配品、别称、图片文字和平台实际订单须人工核实。按分析日记录，不自动过期。没有接入库存或扣减实物。</p>
    </details>`,
    '<div id="poolFooter"><label id="impactCheck" hidden><input id="impactAck" type="checkbox"><span></span></label><small id="poolScope"></small></div>'+
    (state.demo?'<button type="button" class="link" id="resetPool">复位试算</button>':'')+
    '<span class="spacer"></span>'+btn('close','取消','outline')+
    '<button type="button" class="primary" id="savePool">确认分货</button>',true);
  dialog.classList.add('supplyDialog');
  const writes=$('#poolWrites'),notice=$('#poolPlanNote'),saveBtn=$('#savePool');
  const input=id=>$('#'+id).value;
  const read=()=>({onHand:input('onHand'),committed:input('committed'),reserve:input('reserve'),priority:$('#poolMethod').selectedIndex-1,
    request:M.channels.map((_,j)=>input('ask'+j)),lot:input('poolLot'),operator:input('poolOperator'),source:input('poolSource')});
  const editable=d?active.filter(x=>x.status==='editing'):[];
  writes.innerHTML=editable.length?`<h3>写入海报和文案的行动引导 <small>仅勾选的草稿</small></h3>
    <div>${editable.map((x,j)=>{
      const managed=x.allot?x.closing===Supply.line(x.allot.amount):x.closing===W.templateOf(x).closing;
      return `<label class="poolWrite"><input type="checkbox" data-bind="${j}" ${managed?'checked':''}>
        <span>${e(x.channel)} · ${x.version}<small>${e(x.closing)||'空白'} → <b></b></small></span></label>`;
    }).join('')}</div>`:'';
  const ack=$('#impactAck'),impact=$('#impactCheck'),scope=$('#poolScope');
  function shortage(next){
    return next.onHand===0&&!product.unavailable;
  }
  const confirm=()=>{
    let next;
    try{next=Supply.plan(state,p,read());}catch(err){scope.textContent=notice.textContent=err.message;notice.className='warn';saveBtn.disabled=true;return;}
    notice.className='';
    const loss=Supply.roundingLoss(plan,next);
    if(loss){
      const channel=M.channels[loss.index],comparison=$('#poolCompare');
      comparison.textContent='可分量增加 '+(next.available-plan.available)+' 斤，整斤取整使'+channel+'从 '+loss.from+' 斤降至 '+loss.to+' 斤。';
      const choose=document.createElement('button');
      choose.type='button';choose.className='link';choose.id='protectShare';
      choose.textContent='试算优先保'+channel+' · '+loss.alternative.join(' / ')+' 斤';
      choose.addEventListener('click',()=>{
        const method=$('#poolMethod');
        method.selectedIndex=loss.index+1;ack.checked=false;
        refresh();method.focus();
      });
      comparison.append(choose);
    }
    const preview={...state};Supply.replace(preview,next);
    const changes=monitored().filter(x=>!state.holds[x.version]&&(
      (x.allot&&x.allot.key===next.key&&Supply.issues(preview,x).length)||
      (shortage(next)&&[x.product,x.pair].some(item=>item&&Supply.key(item,x.demo)===next.key))));
    const affected=changes.filter(x=>x.status!=='editing');
    const old=plan?'上次可分 '+plan.available+' 斤，'+M.channels.map((name,j)=>name+' '+plan.allocated[j]).join(' · ')+'。':'';
    notice.textContent=old+(affected.length?'确认后停用 '+affected.map(x=>x.version+' '+x.channel).join('、')+'。已交付版请去审稿记录登记撤稿回执。':
      (d?'请逐稿核对行动引导。':'看板只登记数量，前往营销创作写入草稿。')+'本机分货不锁库存。');
    if(affected.length)notice.className='warn';
    const detail=affected.map(x=>{
      const n=next.allocated[M.channels.indexOf(x.channel)];
      return x.version+' '+x.channel+(x.allot&&x.allot.amount!==n&&!shortage(next)?' '+x.allot.amount+'→'+n+'斤':'');
    });
    impact.hidden=!shortage(next)&&!affected.length;
    impact.querySelector('span').textContent=(shortage(next)?'实盘为零，同时标记缺货。':'')+
      (detail.length?'确认停用 '+detail.slice(0,2).join('、')+(detail.length>2?' 等 '+detail.length+' 版':''):'');
    if(!impact.hidden)scope.textContent='';
    saveBtn.disabled=!impact.hidden&&!ack.checked;
  };
  function refresh(){
    impact.hidden=true;scope.textContent='';
    let a;
    const shrink=$('#poolShrink');
    shrink.disabled=true;
    try{a=Supply.calculate(read());}
    catch(err){
      $('#poolHeadline').textContent='暂不能分货';$('#poolMath').textContent='请核实数量';$('#poolResult').textContent='';
      notice.className='warn';notice.textContent=err.message;
      $('#poolCompare').textContent=err.message;saveBtn.textContent='等待更正';saveBtn.disabled=true;writes.hidden=true;
      for(const el of dialog.querySelectorAll('.poolLine')){el.querySelector('output').textContent='—';el.querySelector('.poolBar').style.width='0';}
      return;
    }
    shrink.disabled=false;
    shrink.onclick=()=>window.ylOpenTrial({
      stock:a.onHand-a.committed,rate:0,reserve:a.reserve,store:a.allocated[2],group:a.allocated[1],online:a.allocated[0]
    },'到货按实盘扣已占。带入本次分得数量，线上指小红书。请补预计损耗率。');
    $('#poolHeadline').innerHTML='<span>可分 '+a.available+' 斤</span> <span>需求 '+a.total+' 斤</span>';
    $('#poolMath').textContent=a.onHand+' − '+a.committed+' − '+a.reserve+' = '+a.available+' 斤';
    $('#poolResult').className=a.gap?'short':'';
    $('#poolResult').textContent=a.gap?'缺 '+a.gap+' 斤':a.free?'余 '+a.free+' 斤':a.total?'刚好满足':'未申请';
    const peak=Math.max(1,...a.request);
    for(const [j,row] of [...dialog.querySelectorAll('.poolLine')].entries()){
      const n=a.allocated[j],bar=row.querySelector('.poolBar');
      bar.style.width=100*a.request[j]/peak+'%';
      bar.firstElementChild.style.width=(a.request[j]?100*n/a.request[j]:0)+'%';
      row.querySelector('output').textContent=n;
      row.querySelector('output').toggleAttribute('data-big',n>999);
    }
    const alt=Supply.calculate({...a,priority:a.priority===-1?2:-1});
    $('#poolCompare').textContent='若'+Supply.methods[alt.priority+1]+' · '+alt.allocated.join(' / ')+' 斤';
    writes.hidden=false;
    for(const x of writes.querySelectorAll('input')){
      const n=a.allocated[M.channels.indexOf(editable[+x.dataset.bind].channel)];
      x.disabled=!n||!product.eligible;
      x.closest('label').querySelector('b').textContent=x.disabled?'暂不可写':Supply.line(n);
    }
    const n=writes.querySelectorAll('input:checked:enabled').length;
    if(n)scope.textContent='将替换 '+n+' 稿的行动引导 · 可向下查看并取消勾选';
    else if(a.available===0&&a.onHand>0)scope.textContent='尚有实物，可分为零，请核查已接订单。';
    confirm();
    saveBtn.textContent=n?'确认并写入 '+n+' 稿':'确认分货';
  }
  function load(v){
    for(const k of ['onHand','committed','reserve'])$('#'+k).value=v[k];
    $('#poolMethod').selectedIndex=v.priority+1;
    for(const [j,n] of v.request.entries())$('#ask'+j).value=n;
    $('#poolSource').value=v.source;$('#poolLot').value=v.lot;$('#poolOperator').value=v.operator;
    ack.checked=false;refresh();
  }
  load(start);
  dialog.querySelector('.modalbody').addEventListener('input',()=>{ack.checked=false;refresh();});
  ack.addEventListener('change',refresh);
  $('#resetPool')?.addEventListener('click',()=>load(sample));
  saveBtn.addEventListener('click',()=>{
    if(!currentStorage()||!dialog.open)return;
    try{
      refresh();if(saveBtn.disabled)return;
      const next=Supply.plan(state,p,read());
      const targets=[...writes.querySelectorAll('input:checked:enabled')].map(x=>editable[+x.dataset.bind]);
      const saved=Supply.replace(state,next);
      if(shortage(next)){
        state=W.adjustStock(state,product,'1',next.lot+' · 实盘零斤 · '+next.operator);
        if(state.pair===product.id)state.pair=null;
      }
      for(const t of targets)Supply.bind(t,saved);
      const first=targets.length?'已写入 '+targets.length+' 稿，逐渠道人工送审':'已记录分货，未改动稿件';
      afterChange(first);
    }catch(err){error(err.message);}
  });
}
