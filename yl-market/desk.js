'use strict';
// Presentation helpers use the app's DOM primitives. Business decisions stay in workflow.js.
function afterChange(message,next=tab){
  const changed=W.invalidate(state);
  save();dialog.close();render(next);
  notify(message+(changed.length?'，'+changed.length+' 版需复审':''));
}
function reasonList(a,withIssues=true){
  const lines=withIssues?a.reasons:a.stops;
  return (lines.length?'<ul>'+lines.map(s=>'<li>'+e(s)+'</li>').join('')+'</ul>':'')+
    a.warnings.map(s=>'<p class="advice">'+e(s)+'</p>').join('');
}
function auditHeader(d,a,studio=false){
  if(studio&&!a.stops.length&&!a.warnings.length)return '';
  const stop=studio?a.stops.length:a.blocked;
  const label=stop?(d.status==='approved'?'原版通过 · 当前停发':'请先修订'):a.ready?'人工已通过 · 可导出':d.status==='pending'?'规则未命中异常 · 等待人工确认':'退回修改';
  return `<section class="situation ${stop?'danger':a.warnings.length?'attention':''}">
    <div class="line"><h3>${i(stop?'flag':'info')}${studio&&!stop?'选品依据提醒':label}</h3>
    ${studio?btn('repair','按现状修订','outline compact'):''}</div>${reasonList(a,!studio)}</section>`;
}
function monitored(){
  const versions=new Map();
  for(const d of [...W.active(state),...state.history.map(h=>h.draft)]){
    if(d.status!=='editing'||W.active(state).includes(d))versions.set(d.version,d);
  }
  return [...versions.values()];
}
function impactPreview(next){
  const nextRows=M.rank(next.products,next.date);
  const impacts=[];
  for(const d of monitored()){
    const now=W.inspect(state,d,rows),after=W.inspect(next,d,nextRows);
    const diff=after.reasons.filter(x=>!now.reasons.includes(x));
    const hints=after.warnings.filter(x=>!now.warnings.includes(x));
    if(diff.length||hints.length)impacts.push(`<p class="${diff.length?'warn':''}"><b>${d.version} · ${d.channel} · ${diff.length?'需复审':'提醒'}</b><br>${e([...diff,...hints].join('，'))}</p>`);
  }
  return impacts.length?'<div class="inset limited"><b>本次变更涉及 '+impacts.length+' 版</b>'+impacts.join('')+'</div>':'<small>未发现新增的稿件风险。</small>';
}
function impactBanner(){
  const affected=monitored().filter(d=>!W.task(state,d).closed&&W.inspect(state,d,rows).stops.length);
  const d=state.draft;
  const current=d&&W.inspect(state,d,rows);
  if(!affected.length&&!current?.warnings.length)return '';
  const recalls=openRecalls().length;
  const reason=(recalls?recalls+' 版待核查撤稿。':'')+(affected.length?W.inspect(state,affected[0],rows).stops[0]:current?.warnings[0]);
  return `<div class="impact ${affected.length?'danger':'attention'}">${i('flag')}<div><b>${affected.length?affected.length+' 版需复核 · '+[...new Set(affected.map(x=>x.channel))].join('、'):'当前稿提醒'}</b>
    <p>${e(reason)}</p></div><span class="spacer"></span>${btn('tab',recalls?'核查撤稿':current?.stops.length||!affected.length?'查看当前稿':'查看审稿记录','outline compact','data-id="'+(recalls?3:current?.stops.length||!affected.length?1:3)+'"')}</div>`;
}
function reviewPreview(d,id){
  return `<div class="review-grid"><div><canvas id="${id}" aria-label="版本海报"></canvas></div>
    <div><h3>${e(d.title)}</h3><p class="pre">${e(d.body)}</p><b>${e(d.closing)}</b>
    <p>${e(d.brand.name)} · ${d.channel} · ${d.demo?'合成示例':'本地导入'} · ${d.date}<br>${e(d.brand.tone)} · ${e(d.brand.phrase)}</p></div></div>`;
}
function reviewChanges(d){
  const quotes=W.quotedPrices(d),diff=W.changes(d);
  const items=[d.product,d.pair].filter(Boolean).map((p,j)=>{
    const shown=(!j&&d.price)||quotes.some(x=>x.pair===!!j);
    return `<p><b>${j?'搭配品':'主品'} · ${e(p.name)} · ${W.price(p.price)}</b> · ${shown?'稿内标价':'仅供核对，稿内未标价'}<br>表内卖点　${e(p.point)}</p>`;
  }).join('');
  const manual=diff.map(x=>`<p><b>${x.label}</b>　${x.before?'<del>'+e(x.before)+'</del> ':''}${x.after?'<ins>'+e(x.after)+'</ins>':'已删除'}</p>`).join('');
  return `<section class="claimreview"><h3>价格与卖点 · 起稿快照</h3>${items}
    ${d.allot?'<h3>主品分货 · 本渠道 '+d.allot.amount+' 斤</h3><p>'+e(Supply.summary(d.allot.plan))+'</p><small>请核对批次及已接订单，确认该渠道只使用这一版。</small>':''}
    ${d.frame?'<h3>包装安全区 · 请放大核对小字与范围</h3><p>'+e(frameSource(d.image))+' · '+e(Framing.summary(d))+'</p>':''}
    ${manual||d.brief?'<h3>对照本地模板 · 需核实人工用语</h3>':''}
    ${d.brief?'<p>手填补充句　'+e(d.brief)+(d.body.includes(d.brief)?'':'（已从正文改写或删除）')+'</p>':''}
    ${manual}
    ${d.claimSource||manual||d.brief?'<p>手写依据　'+e(d.claimSource||'未填写，请核对后签注或退回')+'</p>':''}
    <small>图中内容、品牌语气和线下承诺需人工核实。手写依据仅在本机保存。</small></section>`;
}
async function renderReviewPoster(selector,d){
  const canvas=$(selector);
  try{await UI.poster(canvas,d,state.assets);}
  catch{
    if(!canvas.isConnected)return;
    const approve=$('#dialog [data-act="approve"]');
    if(approve)approve.disabled=true;
    error('配图无法读取，请更换后重新送审');
  }
}
function assetScope(a){
  const scope=a.channels?.join('、')||'旧版未记渠道';
  return [a.revoked?'已停用':'本地授权声明',a.brand===-1?'共享':'品牌专用',scope,a.expiry?'截至 '+a.expiry:a.channels?'无期限':'未记期限'].join(' · ');
}
const editValue=(field,value)=>field==='price'?W.price(value):value;
function localEditText(p){
  return Object.entries(p.localEdits||{}).map(([k,v])=>W.editLabels[k]+' · 表内 '+editValue(k,v.original)+' / 本机 '+editValue(k,p[k])+'（调整于 '+new Date(v.at).toLocaleString('zh-CN',{hour12:false})+'）').join('，');
}
function editReview({conflicts,unmatched}){
  if(!conflicts.length&&!unmatched.length)return '';
  const discarded=unmatched.length?`<details class="advice" open><summary>本机调整无法带入 · ${unmatched.length} 款</summary>
    <p>数据类型、商品名、产地或品类未匹配。确认替换会移除以下调整，可先取消并核对表格。</p>
    <div class="limited">${unmatched.map(p=>'<p>'+e(p.name+' / '+p.origin+' · '+localEditText(p))+'</p>').join('')}</div></details>`:'';
  if(!conflicts.length)return discarded;
  return discarded+`<section id="localReview"><h3>核对本机调整 · ${conflicts.length} 项</h3>
    <p id="editStatus" aria-live="polite"></p>
    <div class="editOptions">${conflicts.map(c=>`<fieldset><legend>${e(c.name)} · ${W.editLabels[c.field]}</legend><div>
      ${[['keep','保留本机',c.current],['import','采用新表',c.incoming]].map(([value,label,v])=>`<label><input type="radio" name="choice-${c.id}" data-edit-choice="${c.id}" value="${value}"><span>${label}<b>${e(editValue(c.field,v))}</b></span></label>`).join('')}
    </div></fieldset>`).join('')}</div></section>`;
}
function sourceNote(p,demo,date){
  const source=demo?'合成示例':p.source?'自报来源，未独立核实':'无来源，真实性未核实';
  const stamp=p.collected?p.collected+(p.collected.slice(0,10)>date?'（晚于分析日）':''):'未填采集时间';
  const sample=!p.comments.length?'评论缺测':p.comments.length===1?'仅 1 条评论，样本不足以推断整体':p.comments.length+' 条，样本有限';
  return [source,p.source,stamp,sample,p.localEdits?'本机调整 · '+localEditText(p):''].filter(Boolean).join(' · ');
}
function proofBody(d){
  const rows=[d.product,d.pair].filter(Boolean).map((p,j)=>{
    const use=[d.sub.includes(p.point)?'海报':'',d.body.includes(p.point)?'正文':''].filter(Boolean).join(' / ')||'未原文引用';
    return `<div class="sourceitem"><b>${j?'搭配品':'主品'} · ${e(p.name)} · ${W.price(p.price)}</b>
      <p>${e(p.origin)}　${p.start} 至 ${p.end} · ${p.action}</p>
      <p>表内卖点「${e(p.point)}」 · ${use}</p>
      <p>${e(sourceNote(p,d.demo,d.date))}</p></div>`;
  }).join('');
  const changed=d.initial?W.fields.map((k,j)=>d.initial[k]!==d[k]?W.fieldNames[j]:'').filter(Boolean):[];
  const asset=state.assets.find(x=>x.id===d.image);
  return rows+`<div class="sourceitem"><b>海报卖点 · ${d.sub===d.product.point?'引用主品表内原文':'人工用语，需单独确认'}</b>
    <p>${e(d.sub)}</p><p>${d.demo?'合成示例':'本地表格'} · ${d.date} 选品快照 · ${d.price?'海报标主品单价':'海报不标价'}</p>
    ${d.claimSource?'<p>手写依据 · '+e(d.claimSource)+'</p>':''}
    <p>配图 · ${e(asset?.name||frameSource(d.image))}</p>
    ${d.frame?'<p>包装安全区 · '+e(Framing.summary(d))+'</p>':''}
    ${asset?'<p>'+e(assetScope(asset))+' · '+e(asset.reference||'无备注')+'</p>':''}
    <p>${d.from?'源自 '+e(d.from)+' · ':''}${d.reviewer?'签注 '+e(d.reviewer)+(d.status==='approved'?' · 已核对本版':' · 退回'):'本版尚无人工签注'}</p>
    ${changed.length?'<p>本版起稿后改动了'+changed.join('、')+'</p>':''}
    ${d.initial?'<details><summary>回看本版起稿</summary><p class="pre">'+e(W.fields.map(k=>d.initial[k]).join('\n\n'))+'</p></details>':''}</div>`;
}
function proof(d,live=false){
  return `<details class="proof"><summary>商品依据、配图与版本 · ${d.version}</summary><div ${live?'id="liveProof"':''}>${proofBody(d)}</div></details>`;
}
function stockText(item){
  const time=item.at?new Date(item.at).toLocaleString('zh-CN',{hour12:false}):'旧存档，时间未记录';
  return [item.demo?'合成示例':'本地导入',item.category,item.origin,item.unavailable?'登记缺货':'已核实到货',time,item.note].filter(Boolean).join(' · ');
}
function stockHistory(p){
  const entries=state.stockLog.filter(x=>x.demo===state.demo&&M.nameKey(x.name)===M.nameKey(p.name));
  if(!entries.length)return '';
  const label=p.stockPending?'同名商品缺货，本品供货待核':p.unavailable?'缺货停推':'同名商品供货记录';
  return `<details class="supply"${p.unavailable?' open':''}><summary class="${p.unavailable?'warn':''}">${label} · ${entries.length} 条</summary>
    <small>当前为${e(p.category)} · ${e(p.origin)}，仅记录本机人工操作</small>
    <div class="limited">${entries.reverse().map(x=>'<p>'+e(stockText(x))+'</p>').join('')}</div></details>`;
}
function stockPreview(plan,demo){
  const {matched,absent}=plan;
  const type=demo?'合成示例':'本地导入';
  const switched=demo===state.demo?'':'切换数据类型，合成与本地供货记录分开核对。';
  if(!matched.length&&!absent.length)return '<p>'+switched+type+'表没有库存列，实际供货请人工核实。</p>';
  return `<div class="supply inset"><b>供货待核 ${matched.length} 款 · 表外保留 ${absent.length} 条</b>
    <p>${switched}行情表没有库存列，导入不会解除缺货。请在「调整行情」核实到货。</p>
    <div class="limited">${matched.map(({product:p,record:r,pending})=>`<p class="warn"><b>${e(p.name)}</b> · ${pending?'同名待核，暂停推广。原 '+e(r.category+' / '+r.origin)+' → 现 '+e(p.category+' / '+p.origin):'保留缺货 · '+e(p.origin)}</p>`).join('')}
    ${absent.map(r=>'<p>表外保留 · '+e(r.name+' / '+r.category+' / '+r.origin)+'</p>').join('')}</div></div>`;
}
function adjustProduct(){
  const p=selected();
  const choices=[p.unavailable?'已核实本品到货，解除暂停':'未标记缺货','缺货，暂停推广'];
  if(p.stockPending)choices.push('同名待核，继续暂停');
  openModal(p.name+' · 调整行情',`<p>只修改这件商品。分析日 ${state.date}，已通过的版本保留原始图文。</p>
    <div class="two">
      <label class="field">售价（元/斤）<input id="skuPrice" inputmode="decimal" value="${p.price}"></label>
      <label class="field">供货情况<select id="stock">${options(choices,p.stockPending?2:p.unavailable?1:0)}</select></label>
    </div>
    ${stockHistory(p)}
    <div id="stockChange" hidden><label class="field">供货变更备注（选填）<input id="stockNote" maxlength="80" placeholder="经办人、到货单号或缺货原因"></label><p id="stockResult" class="advice"></p></div>
    <div class="two"><label class="field">上市日<input id="startDate" type="date" value="${p.start}"></label>
      <label class="field">下市日（含当天）<input id="endDate" type="date" value="${p.end}"></label></div>
    <label class="field">表内卖点<input id="skuPoint" maxlength="32" value="${e(p.point)}"></label>
    <div id="impact" aria-live="polite"></div>`,btn('close','取消','outline')+btn('saveAdjustment','确认调整','primary'));
  const update=()=>{
    try{
      const next=adjusted(),item=M.analyze(next.products.find(x=>x.id===p.id),state.date);
      $('#stockChange').hidden=next.stockLog===state.stockLog;
      $('#stockResult').textContent=item.unavailable?'暂停作为主品和搭配品推广。':
        '仅解除本品供货限制，旧版不恢复批准。当前为「'+item.action+'」。'+(item.eligible?'':item.reason);
      $('#impact').innerHTML=impactPreview(next);$('#error').textContent='';
    }
    catch(err){$('#impact').textContent=err.message;}
  };
  $('.modalbody').addEventListener('input',update);update();
}
function adjusted(){
  const price=$('#skuPrice').value.trim(),start=$('#startDate').value,end=$('#endDate').value;
  const p=selected(),point=$('#skuPoint').value.trim();
  if(!/^\d{1,5}(\.\d{1,2})?$/.test(price)||+price<=0)throw Error('售价须大于 0，最多 5 位整数、2 位小数');
  if(M.day(start)>M.day(end))throw Error('上市日不能晚于下市日');
  if(p.last&&M.day(p.last)>=M.day(start))throw Error('上次下市日必须早于本次上市日');
  if(!point||point.length>32)throw Error('请填写不超过 32 字的卖点');
  return W.adjustStock(state,{...p,price:+price,start,end,point},$('#stock').value,$('#stockNote').value);
}
function saveAdjustment(){
  state=adjusted();
  if(!M.rank(state.products,state.date).find(p=>p.id===state.pair)?.eligible)state.pair=null;
  filter=0;afterChange('已按当前行情重算');
}
function repairDialog(record){
  const d=record==null?state.draft:state.history[+record].draft;
  const p=W.find(rows,d.product),q=W.find(rows,d.pair),b=state.brands[d.brandIndex];
  if(!p||!b||state.demo!==d.demo){
    openModal('请重新选品','<p>品牌或主品已缺失，或数据类型已切换。请从看板重新选品，原记录保留。</p>',btn('close','知道了','primary'));return;
  }
  const keep=q?.eligible?q:null;
  const baseline=W.templateOf(d);
  const removed=d.pair&&!keep;
  const brief=!removed&&d.brief&&d.body.includes(d.brief)?d.brief:'';
  const template=M.generate(p,b,d.channel,keep,d.price,brief);
  const merged=W.reviseBody(d,template);
  const retained={...W.content(d),body:merged.exact?merged.body:d.body};
  const custom=W.fields.filter(k=>baseline[k]!==d[k]);
  const details=custom.map(k=>{
    const label=W.fieldNames[W.fields.indexOf(k)];
    const on=!removed&&(k!=='body'||merged.exact);
    const hint=k!=='body'?'':!merged.exact?'<p class="warn">旧句已经改写，无法逐行核对。默认采用新版模板，勾选后请手工复核原文。</p>':
      retained.body!==d.body?'<p class="pre">已按新依据更新原模板行，保留其他段落　'+e(retained.body)+'</p>':'';
    return `<div class="inset"><label class="tick"><input type="checkbox" data-keep="${k}" ${on?'checked':''}>保留人工${label}</label>
      <p class="pre">原文　${e(d[k])}</p>${hint}<p class="pre">新版模板　${e(template[k])}</p></div>`;
  }).join('');
  const extras=removed?W.paragraphs(d,true):[];
  form={d,p,keep,b,template,removed,brief,retained,extras};
  openModal('按现状修订 · '+d.version,`<p>${e(p.name)} · ${W.price(p.price)} · ${state.date} · ${e(b.name)} · ${d.channel}</p>
    ${removed?'<p class="warn">移除已不可推或缺失的搭配品「'+e(d.pair.name)+'」。人工内容默认不保留，请逐项排除别称和搭配承诺。</p>':''}
    ${removed&&d.brief?'<p>已移除原补充句「'+e(d.brief)+'」，如仍适用可在新稿正文重写。</p>':''}
    ${extras.length?`<div class="inset"><label class="tick"><input type="checkbox" id="keepParagraphs">只带回以下手写段，已核实与原搭配无关</label><p class="pre">${e(extras.map(x=>x.line).join('\n'))}</p></div>`:''}
    <p>按当前表格重建模板字段，保留项请逐句核实。新版需要独立审稿。</p>${details}
    ${W.active(state).some(x=>x.channel===d.channel&&x!==d&&x.status!=='approved')?'<p class="warn">将替换该渠道未归档的工作稿，请先核实。</p>':''}`,
    btn('close','取消','outline')+btn('confirmRepair','建立修订稿','primary'),true);
  if(extras.length){
    const partial=$('#keepParagraphs'),whole=$('[data-keep="body"]');
    partial.addEventListener('change',()=>{if(partial.checked)whole.checked=false;});
    whole.addEventListener('change',()=>{if(whole.checked)partial.checked=false;});
  }
}
function applyRepair(){
  const {d,p,keep,b,template,removed,brief}=form;
  const fields={...template};
  for(const x of dialog.querySelectorAll('[data-keep]:checked'))fields[x.dataset.keep]=form.retained[x.dataset.keep];
  if($('#keepParagraphs')?.checked)fields.body=W.appendParagraphs(fields.body,form.extras);
  if(removed&&Object.values(fields).some(v=>v.includes(d.pair.name)))throw Error('仍含原搭配品，请取消保留相关字段，稍后精修');
  const fresh={...d,...fields,brief,claimSource:'',product:p,pair:keep,brand:{...b},date:state.date};
  if(fresh.allot&&fresh.closing===template.closing)delete fresh.allot;
  if(W.checkAsset(state,fresh).length)fresh.image='';
  const next=W.revision(state,fresh,d.version);
  if(!state.history.some(h=>h.draft.version===d.version)){
    const {previous,initial,...reference}=d;
    next.previous=reference;
  }
  W.focus(state,next);
  save();dialog.close();render(1);notify('修订稿已建立，请核实人工改写后送审');
}

function channelStrip(){
  const channels=M.channels.map((name,j)=>{
    const d=W.active(state).find(x=>x.channel===name);
    const ratio=['3:4','1:1','2:3'][j];
    if(!d)return btn('startChannel',`<b>${name}</b><small>${ratio} · 新建</small>`,'slot blank',`data-id="${j}"`);
    const blocked=W.inspect(state,d,rows).blocked;
    const label=blocked?(d.status==='approved'?'停发':'待核对'):status[d.status];
    return btn('channel',`<b>${name}</b><small>${ratio} · ${d.version}${d.product.name!==state.draft.product.name?' · '+e(d.product.name):''}${d.allot?' · '+d.allot.amount+'斤':''}</small><span class="slotstate">${label}</span>`,
      'slot'+(d===state.draft?' selected':'')+(blocked?' issue':''),`data-id="${j}" aria-pressed="${d===state.draft}"`);
  }).join('');
  return `<section class="channels" aria-label="各渠道工作稿">${channels}
    ${btn('sync',i('copy',17)+'适配其他渠道','soft')}</section>`;
}
function syncDialog(target=null){
  const d=state.draft;
  const a=W.inspect(state,d,rows);
  if(a.blocked)throw Error('请先处理当前稿的待核对项');
  const choices=M.channels.map((name,j)=>{
    if(name===d.channel)return '';
    if(state.variants[name]?.status==='pending')return '<p>'+name+' · 待审，已保护。退回或通过后可重新适配。</p>';
    const {variant:v,kept,old,replaced}=W.adaptation(state,name);
    return `<div class="inset"><label class="tick"><input type="checkbox" data-target="${j}" ${old||target!==null&&target!==j?'':'checked'}>${name} · ${old?'替换工作区的 '+old.version+'「'+e(old.title)+'」':'新建草稿'}</label>
      ${old?'<p class="warn">勾选后覆盖该渠道工作稿。已归档的版本保留。</p>':''}
      ${kept.length?'<p>保留本渠道手写'+kept.join('和')+'，请复核价格与措辞。</p>':''}
      ${replaced?'<p class="warn">旧正文修改过事实行，勾选后会重建正文，请先对照手写内容。</p><details><summary>查看旧正文</summary><p class="pre">'+e(old.body)+'</p></details>':''}
      ${!v.image?'<p class="warn">该图未覆盖此渠道，需单独选图。</p>':''}
      ${d.allot&&!v.closing?'<p class="warn">本渠道未分到货，行动引导已留空，须另行核实。</p>':''}
      ${v.allot?'<p>按该渠道分货 · '+e(v.closing)+'</p>':''}
      ${v.frame?'<p>按本渠道重新计算 · '+e(Framing.summary(v))+'</p>'+Framing.issues(v).map(x=>'<p class="warn">'+e(x)+'，仅生成待核对草稿。</p>').join(''):''}
      <details><summary>预览正文与引导</summary><p class="pre" data-preview-channel="${j}">${e(v.body)}\n${e(v.closing)}</p></details></div>`;
  }).join('');
  const extra=W.paragraphs(d);
  const base=W.templateOf(d).body;
  const remaining=d.body.split('\n').filter(line=>line.trim()&&!base.split('\n').includes(line)&&!extra.some(x=>x.line===line));
  const carry=W.active(state).length>=M.channels.length?'':(extra.length?
    `<div class="inset"><label class="tick"><input id="carryText" type="checkbox" checked>新渠道也带入这些手写段</label><p class="pre">${e(extra.map(x=>x.line).join('\n'))}</p><p>请核对提货、供货和渠道适用性。已有渠道保留各自改写。</p></div>`:'')+
    (remaining.length?`<details open><summary class="warn">以下手写行未自动带入，请对照新渠道预览</summary><p class="pre">${e(remaining.join('\n'))}</p></details>`:'');
  form={target};
  openModal('适配其他渠道',`<p>${d.version} · ${e(d.brand.name)} · ${e(d.product.name)}。共享标题、海报卖点和授权范围内的配图，按渠道准备正文与引导。新稿分别送审。</p>
    <div class="inset"><b>${e(d.title)}</b><p>${e(d.sub)}</p>${d.brief&&d.body.includes(d.brief)?'<p>共用补充句　'+e(d.brief)+'</p>':''}</div>${carry}${choices}`,
    btn('close','取消','outline')+btn('confirmSync','生成所选渠道','primary'));
  $('#carryText')?.addEventListener('change',ev=>{
    dialog.querySelectorAll('[data-preview-channel]').forEach(el=>{
      const v=W.adaptation(state,M.channels[+el.dataset.previewChannel],ev.target.checked).variant;
      el.textContent=v.body+'\n'+v.closing;
    });
  });
}
function syncVariants(){
  const channels=[...dialog.querySelectorAll('[data-target]:checked')].map(x=>M.channels[+x.dataset.target]);
  W.adapt(state,channels,$('#carryText')?.checked??true);
  const jump=form.target;
  if(jump!==null&&channels.includes(M.channels[jump])){
    dialog.close();changeChannel(jump);return;
  }
  dialog.close();save();render(1);notify('已生成 '+channels.length+' 份独立工作稿，点击渠道查看');
}

function openRecalls(){
  return state.history.map((h,j)=>({...h,j,task:W.task(state,h.draft)})).filter(x=>x.task.open);
}
function recallPanel(){
  const open=openRecalls();
  if(!open.length)return '';
  return `<section class="panel recall"><div class="line"><h2>撤稿待核查 · ${open.length} 版</h2>
    ${btn('recallFile',i('download',15)+'核对单 TXT','outline compact')}</div>
    <p>本机导出记录无法证明已发布。请逐渠道核对排期、已发图文和线下物料，再填处理结果。</p>
    ${open.map(({draft:d,task:t,j})=>`<div class="recallrow"><div><b>${d.version} · ${d.channel} · ${e(d.title)}</b>
      <p>${e(t.hold.reasons.join(' / '))}</p><small>${e(t.status)} · ${t.events.length} 次本机交付操作</small></div>
      ${btn('resolve','填写回执','outline compact',`data-id="${j}"`)}</div>`).join('')}</section>`;
}
function nextCheck(d){
  const dates=W.checkpoint(state,d);
  return dates.length?`<p class="minor"><b>下次复核　${dates[0].date}</b> · ${e(dates.map(x=>x.reason).join('、'))}。分析日需手动更新。</p>`:'';
}
function deliveryLogContent(d){
  const t=W.task(state,d);
  const events=t.events.slice().reverse().map(item=>'<p>'+e(new Date(item.time).toLocaleString('zh-CN'))+' · '+e(W.dispatchTypes[item.kind])+'</p>').join('');
  return `<b>交付记录 · ${t.events.length} 次${t.status?' · '+t.status:''}</b><p>${e(W.filename(d))}</p>
    ${t.hold?'<p class="warn pre">'+e(W.taskText(state,d))+'</p>':nextCheck(d)}
    ${events?'<details><summary>查看操作时间</summary>'+events+'</details>':''}
    <small>记录本机操作，无法判断文件是否保存成功或已经发布。</small>`;
}
function deliveryLog(d,j){
  if(d.status!=='approved')return '';
  const held=state.holds[d.version];
  return `<div class="inset"><div id="deliveryLog">${deliveryLogContent(d)}</div>
    ${btn(held?'resolve':'pause',held?'补充处理结果':'人工停发此版','link',`data-id="${j}"`)}</div>`;
}
function recallDialog(j,manual){
  const d=state.history[j].draft;
  form={d,manual};
  openModal(manual?'人工停发 · '+d.version:'核对撤稿 · '+d.version,
    `<h3>${e(d.brand.name)} · ${d.channel} · ${e(d.title)}</h3>
      ${manual?'<p class="warn">停发后本版保留，只可回看。再用时需修订送审。</p>':
        '<div class="inset pre">'+e(W.taskText(state,d))+'</div><label class="field">人工核对结果<select id="resolution">'+options(W.resolutions,0)+'</select></label>'}
      <label class="field">经办人或岗位代号<input id="operator" maxlength="24"></label>
      <label class="field">${manual?'停发原因':'核对依据或跟进记录'}<textarea id="reason" rows="2" maxlength="180" placeholder="${manual?'如实物与海报不符':'如线下展架位置、待查排期、经办回执编号'}"></textarea></label>
      <p>只在本地登记。请自行完成外部操作，不会自动通知或撤稿。</p>`,
    btn('close','取消','outline')+btn('logRecall',manual?'确认停发':'登记结果','primary'));
}
function logRecall(){
  const {d,manual}=form;
  const operator=$('#operator').value,note=$('#reason').value;
  if(manual)W.pause(state,d,note,operator);
  else W.respond(state,d,W.resolutions[+$('#resolution').value],operator,note);
  afterChange(manual?'已在本机停发该版':'已记录人工处理结果',3);
}
function downloadRecall(){
  const open=openRecalls();
  if(!open.length)throw Error('暂无待核查的撤稿任务');
  const text=['永联鲜选 · 撤稿核对单　'+state.date+' · '+open.length+' 版',
    '仅供人工核对，未连接发布渠道。请核对各版本的发布、排期和印刷物，停用旧材料，再登记回执。',
    ...open.map(({draft:d})=>(d.demo?'【合成示例】':'【本地导入】')+W.taskText(state,d))].join('\n\n');
  download(new Blob(['\ufeff',text],{type:'text/plain;charset=UTF-8'}),'永联鲜选-撤稿核对单-'+state.date+'.txt');
}
