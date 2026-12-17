"use strict";
const {esc:e,icon:i,pic,spark}=UI,M=Market,W=Workflow;
const $=selector=>document.querySelector(selector);
const key='yl-market:workbench:v1';
const supplyTrial=new URLSearchParams(location.search).get('practice')==='supply';
// A small buffer in the same atomic write leaves room for a stop when storage fills up.
const reserve=' '.repeat(8192);
const tabs=['选品看板','营销创作','品牌素材库','审稿记录'];
const actions=['全部','当季主推','建议返场','即将上市','临近下市','暂缓推广','已下市','常规在售','待上市','数据缺测','供货待核'];
const tagClass={'当季主推':'green','建议返场':'purple','即将上市':'blue','临近下市':'orange','暂缓推广':'red'};
const formatDate=s=>s.slice(5).replace('-','.');
const status={editing:'草稿',pending:'待审稿',approved:'已通过'};
const defaultState=()=>({
  products:M.sampleProducts(),date:M.sampleDate,demo:true,selected:0,pair:null,brands:structuredClone(M.brands),assets:[],brand:0,channel:0,draft:null,history:[]
});
let state,tab=0,filter=0,query='',sortBy='score',dir=-1,rows=[],libraryBrand=0,noticeTimer,stored=true,invalid=false;
let preview=null,upload=null,form=null;
let savedRaw=null,conflicted=false;
const dialog=$('#dialog');
const main=$('#app');
function notify(s){
  if(state?.pendingWrite)s='本次变更尚未保存，请勿刷新。腾出空间后点击「重试保存」。';
  clearTimeout(noticeTimer); const n=$('#notice');
  n.textContent=s;n.classList.add('show');noticeTimer=setTimeout(()=>n.classList.remove('show'),3300);
}
function error(s){
  if(dialog.open&&$('#error')){
    $('#error').textContent=s;
    $('#error').scrollIntoView({block:'center'});
  }
  else notify(s);
}
function loadState(){
  if(supplyTrial)return supplyPractice(defaultState());
  try{
    const raw=localStorage.getItem(key);
    savedRaw=raw;
    if(!raw) return defaultState();
    const obj=JSON.parse(raw);
    if(!obj.products?.length||!obj.brands?.length||!Array.isArray(obj.history)||!Array.isArray(obj.assets)) throw Error();
    if(obj._reserve===1||obj._reserve?.holds){
      obj.recovery=true;
      obj.holds={...obj.holds,...obj._reserve.holds};
    }
    delete obj._reserve;
    M.rank(obj.products,obj.date);
    return obj;
  }catch{
    stored=false;invalid=true;notify('无法读取原存档，已打开临时示例。重置示例可恢复存储。');return defaultState();
  }
}
// A second tab can update the same file:// workspace. Never overwrite its changes
// just because the old tab has added a new export event, or selected a product.
function currentStorage(){
  if(supplyTrial)return true;
  if(conflicted)return false;
  if(invalid||!state)return true;
  try{if(localStorage.getItem(key)===savedRaw)return true;}
  catch{if(savedRaw===null)return true;}
  conflicted=true;
  const edits=[];
  for(const d of W.active(state).filter(x=>x.status==='editing')){
    for(const [j,k] of W.fields.entries()){
      if(d[k]!==d.initial?.[k])edits.push(d.version+' · '+d.channel+' · '+W.fieldNames[j]+'\n'+d[k]);
    }
  }
  for(const [id,name] of [['note','审稿意见'],['brief','补充句'],['reason','回执'],['skuPoint','卖点'],['stockNote','供货备注'],['poolSource','盘点依据'],['poolLot','分货批次']]){
    const input=$('#dialog #'+id);
    if(input?.value.trim())edits.push(name+'\n'+input.value);
  }
  document.querySelector('yl-handoff')?.shadowRoot?.querySelector('dialog[open]')?.close();
  const warning=document.createElement('dialog');
  warning.id='storageConflict';warning.setAttribute('aria-labelledby','conflictTitle');
  warning.innerHTML=`<div class="modalbody"><h2 id="conflictTitle">本地存档已变更或不可读</h2>
    <p>其他标签页可能已调整商品或审批。本页已暂停保存、审稿和导出，请重新读取最新存档。若正在另一页工作，请先在那里完成修改。</p>
    ${edits.length?'<details open><summary>本页手写内容 · 仅供对照</summary><p class="warn">重读前请保留需要的文字，勿直接使用旧价。</p><p class="pre">'+e(edits.join('\n\n'))+'</p></details>':''}
    <button class="primary" id="reloadLocal">重新读取存档</button></div>`;
  document.body.append(warning);
  warning.addEventListener('cancel',ev=>ev.preventDefault());
  $('#reloadLocal').onclick=()=>location.reload();
  warning.showModal();
  return false;
}
window.addEventListener('storage',ev=>{if(ev.key===key||ev.key===null)currentStorage();});
window.addEventListener('pageshow',()=>currentStorage());
window.addEventListener('beforeunload',ev=>{
  if(state?.pendingWrite&&!conflicted){ev.preventDefault();ev.returnValue=true;}
});
function writeSnapshot(raw){
  if(savedRaw!==raw)localStorage.setItem(key,raw);
  savedRaw=raw;
}
function markInterrupted(){
  if(!savedRaw)return;
  const previous=JSON.parse(savedRaw);
  const holds={...previous._reserve?.holds};
  const known=new Set([...W.active(previous),...previous.history.map(h=>h.draft)].map(d=>d.version));
  for(const [id,hold] of Object.entries(state.holds)){
    if(known.has(id)&&!previous.holds?.[id])holds[id]=hold;
  }
  // Keep the prior data intact. When only a single character fits, flag it for manual review.
  try{writeSnapshot(JSON.stringify({...previous,_reserve:{holds}}));}
  catch{
    if(previous._reserve?.holds)return;
    try{writeSnapshot(JSON.stringify({...previous,_reserve:1}));}catch{/* Storage itself may be unavailable. */}
  }
}
function storageWarning(){
  const box=$('#saveAlert');
  box.hidden=!state.pendingWrite&&!state.recovery;
  if(box.hidden){box.replaceChildren();return;}
  box.innerHTML=state.pendingWrite?
    '<div><b>保存失败，暂缓审稿与交付</b><p>本页保留未保存的修改。请勿刷新或关闭。腾出空间后重试，可移除本应用内无引用的素材。</p></div>'+btn('retrySave','重试保存','outline'):
    '<div><b>上次保存中断，正在显示旧存档</b><p>请按原始凭据补录缺货、调价、授权或回执等变更，核对后再恢复审稿与交付。</p></div>'+btn('reviewStorage','核对存档','outline');
}
function save(strict=false){
  if(supplyTrial)return;
  if(!currentStorage())return;
  try {
    if(invalid) throw Error();
    const snapshot={...state,pendingWrite:undefined,_reserve:reserve};
    try{writeSnapshot(JSON.stringify(snapshot));}
    catch(err){
      if(err.name!=='QuotaExceededError'||strict)throw err;
      writeSnapshot(JSON.stringify({...snapshot,_reserve:0}));
    }
    delete state.pendingWrite;stored=true;
  }catch{
    stored=false;
    if(strict&&!invalid){
      throw Error('浏览器空间不足，请压缩图片或移除无引用的素材。');
    }
    if(!invalid&&savedRaw){
      state.pendingWrite=true;
      markInterrupted();
    }
  }
  storageWarning();
  if($('#store')){
    $('#store').innerHTML=storageLabel();
    $('#store').classList.toggle('warn',!stored||!!state.recovery);
  }
}
function storageLabel(){
  if(supplyTrial)return '隔离演练';
  if(state.pendingWrite||state.recovery)return i('info')+(state.pendingWrite?'未保存':'存档待核');
  return stored?i('local')+'已存本地':i('info')+'仅本次有效';
}
const btn=(act,label,cls='plain',extra='')=>`<button type="button" class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
const tag=(label,cls=tagClass[label]||'')=>`<span class="tag ${cls}">${e(label)}</span>`;
const options=(list,index)=>list.map((x,k)=>`<option value="${k}" ${index===k?'selected':''}>${e(x)}</option>`).join('');
const info=(a,b)=>`<div class="line"><span>${a}</span><b>${b}</b></div>`;
const mode=()=>tag(state.demo?'合成示例':'本地导入',state.demo?'amber':'green');
const selected=()=>rows.find(p=>p.id===state.selected)||rows[0];
const productImg=p=>Number.isInteger(p.tile)?'tile'+p.tile:'';
const pair=()=>rows.find(x=>x.id===state.pair);
function renderBar(){
  const pending=W.active(state).filter(d=>d.status==='pending').length;
  $('#bar').innerHTML=`<div class="wrap top">
    <button class="wordmark" data-act="tab" data-id="0"><img alt="" width="38" height="38" src="assets/mark.svg">永联鲜选</button>
    <nav>${tabs.map((s,j)=>btn('tab',i(['board','edit','photo','history'][j],19)+s+(j===3&&pending?'<em>'+pending+'</em>':''),tab===j?'active':'',`data-id="${j}" ${tab===j?'aria-current="page"':''}`)).join('')}</nav>
    <div class="tools"><span id="store" class="${stored&&!state.recovery?'':'warn'}">${storageLabel()}</span>
    ${btn('help',i('help',19)+'<span>使用指南</span>','plain','aria-label="使用指南"')}
    ${btn('reset',i('reset',18),'plain','aria-label="重置示例" title="重置示例"')}</div>
  </div>`;
}
function render(next=tab){
  const changed=tab!==next;tab=next;
  rows=M.rank(state.products,state.date);
  if(!rows.some(p=>p.id===state.selected))state.selected=rows[0].id;
  renderBar();
  main.innerHTML=(supplyTrial?'<div class="practiceBar"><b>合成分货演练 · 仅本页有效</b>'+btn('reset','重新演练','link')+'</div>':'')+[board,studio,library,historyView][tab]();
  if(tab===1&&state.draft){markProof(state.draft);paint();}
  if(changed)window.scrollTo(0,0);
}
dialog.addEventListener('close',()=>{
  if(!dialog.open){
    dialog.replaceChildren();
    preview=null;upload=null;form=null;
  }
});
function openModal(title,content,foot='',wide=false){
  dialog.className=wide?'wide':'';
  dialog.innerHTML=`<div class="modalhead"><h2 id="dialog-title">${e(title)}</h2>${btn('close',i('close',21),'plain','aria-label="关闭"')}</div>
    <div class="modalbody">${content}</div>
    <div id="error" role="alert"></div>${foot?'<div class="modalfoot">'+foot+'</div>':''}`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
function confirmBox(title,text,act,label){
  openModal(title,'<p>'+e(text)+'</p>',btn('close','取消','outline')+btn(act,label,'primary'));
}
function board(){
  const counts=[rows.length,...actions.slice(1).map(a=>rows.filter(r=>r.action===a).length)];
  return `<div class="seasonbar">
    <div class="hero-title"><h1>时令选品</h1>${mode()}<small>本地评分</small></div>
    <span class="spacer"></span>
    <label class="datebox">${i('date',17)}<span>分析日</span>${e(state.date.replaceAll('-','.'))}${i('down',14)}<input id="date" aria-label="分析日期" type="date" value="${e(state.date)}" min="2000-01-01" max="2099-12-31"></label>
    ${btn('import',i('upload',17)+'导入数据','outline compact')}
  </div>
  ${impactBanner()}
  <section class="panel detail" id="detail" aria-label="已选商品">${detail()}</section>
  <section class="panel leaderboard" id="catalogue">
      <div class="filterbar">
        <div class="table-title"><h2>选品清单</h2>${btn('rules',i('help',17),'muted plain','title="查看评分规则" aria-label="查看评分规则"')}</div>
        <div class="filters">${['全部','当季主推','建议返场','临近下市'].map((s,j)=>{
          const k=[0,1,2,4][j];
          return btn('filter',s+' <b>'+counts[k]+'</b>','filter '+(filter===k?'on':''),`data-id="${k}" aria-pressed="${filter===k}"`);
        }).join('')}<label class="morefilter ${[0,1,2,4].includes(filter)?'':'on'}">${[0,1,2,4].includes(filter)?'更多':actions[filter]}${i('down',14)}
        <select aria-label="全部建议类型" id="otherfilter">${options(actions,filter)}</select></label></div>
        <label class="search">${i('search',16)}<input type="search" placeholder="搜索商品、品类或产地" aria-label="搜索商品、品类或产地" id="query" maxlength="32" value="${e(query)}"></label>
      </div>
      <div id="table">${table()}</div>
      <div class="footnote">${i('local',16)}本地规则，无在线抓取 ${rows.some(p=>p.missing.length)?btn('filter','缺测 '+rows.filter(p=>p.missing.length).length+' 款','link warn','data-id="9"'):''}
        ${rows.some(p=>p.unavailable)?btn('filter','供货待核 '+rows.filter(p=>p.unavailable).length+' 款','link warn','data-id="10"'):''}${btn('rules','评分规则'+i('next',14),'link')}</div>
    </section>
    `;
}
function filtered(){
  const q=query.trim().toLowerCase();
  const val=p=>sortBy==='rate'?p.echo.rate:sortBy==='heat'?p.heat[6]:p[sortBy];
  return rows.filter(p=>(!filter||(filter===9?p.missing.length:filter===10?p.unavailable:p.action===actions[filter]))&&[p.name,p.category,p.origin].some(t=>t.toLowerCase().includes(q)))
    .sort((a,b)=>(val(a)==null)-(val(b)==null)||dir*(val(a)-val(b)));
}
function table(){
  const shown=filtered();
  const order=(name,key)=>btn('sort',name+(sortBy===key?(dir===-1?' ↓':' ↑'):i('sort',12)),sortBy===key?'sort sorted':'sort',`data-key="${key}"`);
  return `<div class="tr th"><span>商品</span><span>${order('售价/斤','price')}</span><span>${order('7日热度','heat')}</span><span>${order('好评率','rate')}</span><span>${order('选品分','score')}</span><span>建议</span></div>
    <div class="tbody">${shown.map(p=>`<button class="tr product ${p.id===state.selected?'selected':''}" data-act="select" data-id="${p.id}" aria-pressed="${p.id===state.selected}">
      <span class="item">${pic(productImg(p),p.name)}<span><b>${e(p.name)}</b><small>${e(p.category)}${p.comments.length===1?' · 仅1评':p.missing.length?' · 缺测':''}</small></span></span>
      <span>¥${M.money(p.price)}</span>
      <span class="heat" title="近七日热度 ${p.heat.join('、')||'缺测'}">${p.heat.length?spark(p):''}<b>${p.heat[6]??'缺测'}</b></span>
      <span class="${p.echo.risk?'warn':''}">${p.echo.rate==null?'缺测':p.echo.rate+'%'}</span>
      <span class="score">${p.score??'—'}</span><span>${tag(p.action)}</span>
    </button>`).join('')||`<div class="empty">没有匹配的商品${btn('clear','清除筛选','outline')}</div>`}</div>`;
}
function detail(){
  const p=selected(),q=pair()||M.pairWith(rows,p);
  if(!filtered().length) return `<div class="empty">${i('search',36)}调整筛选条件后查看商品</div>`;
  const progress=Math.max(0,Math.min(100,100*(-p.toStart)/Math.max(1,p.left-p.toStart)));
  const list=filtered(),pos=list.findIndex(item=>item.id===p.id);
  const flip=(step,label)=>btn('browse',i('next'),step<0?'back':'forward',`data-id="${step}" aria-label="${label}"`);
  return `<div class="produce-photo">
    ${pic(productImg(p),p.name,[],'heroimg')}
    ${!productImg(p)?'<small>暂无商品配图</small>':'<small>合成示意图</small>'}
    ${list.length>1?`<div class="browse">${flip(-1,'上一款商品')}<span>${String(pos+1).padStart(2,'0')} / ${String(list.length).padStart(2,'0')}</span>${flip(1,'下一款商品')}</div>`:''}
    </div>
    <div class="produce">
      <div class="place">${tag(p.action)} <span>${i('pin',15)}${e(p.origin)} · ${e(p.category)}</span></div>
      <h2 aria-live="polite">${e(p.name)}</h2>
      <p class="selling">${e(p.point)}</p>
      <div class="offer"><strong><sup>¥</sup>${M.money(p.price)}</strong> / 斤 ${btn('adjust',i('edit',15)+'调整行情','link')}</div>
      ${stockHistory(p)}
      ${p.eligible&&q?`<div class="pairrow">${pic(productImg(q),q.name)}<div><small>${pair()?'已选搭配':'推荐搭配'} · ¥${M.money(q.price)}/斤</small><b>${e(q.name)}</b></div>
        ${btn('choosePair','更换','link')}${btn('pair',pair()?i('check',15)+'已加入':i('plus',15)+'加入组合','soft',`data-id="${q.id}" aria-pressed="${!!pair()}"`)}</div>`:''}
      ${btn('create',i('edit',18)+(p.eligible?'生成营销初稿':'预拟营销初稿')+i('next',18),'primary large')}
      ${supplyEntry(p)}
    </div>
    <div class="reading">
      <div class="season-score"><div><h3>${UI.season(state.date)} · 选品分</h3><strong>${p.score??'缺测'}</strong>${p.score===null?'':'<small> / 100</small>'}</div>${UI.fruitPrint(state.date)}</div>
      <div class="line"><b>时令窗口</b><span class="remaining">${p.left<0?'已下市 '+(-p.left)+' 天':p.toStart>0?'距上市 '+p.toStart+' 天':p.left===0?'今天下市':'距下市 '+p.left+' 天'}</span></div>
      <div class="progress"><div style="width:${progress}%"></div></div>
      <div class="axis"><span>${formatDate(p.start)} 上市</span><span>${formatDate(p.end)} 下市</span></div>
      <p>${p.delta===null?'热度缺测':'近 7 日热度'+(p.delta===0?'持平':(p.delta>0?'上升 ':'下降 ')+Math.abs(p.delta)+' 点')}，${p.comments.length?p.comments.length+' 条评论中有 '+p.echo.plus.length+' 条好评':'评论缺测'}，毛利率约 ${p.margin.toFixed(1)}%。${e(p.reason)}</p>
      ${state.demo&&!p.source&&!p.missing.length&&!p.localEdits?'':'<small>'+e(sourceNote(p,state.demo,state.date))+'</small>'}
      ${btn('evidence','查看选品依据'+i('next',14),'link')}
    </div>`;
}
function evidence(){
  const p=selected();
  const group=(s,arr)=>`<div class="commentgroup"><b>${s}（${arr.length}）</b><div>${arr.map(c=>tag(c,s==='负面'?'red':s==='正面'?'green':'')).join('')||'—'}</div></div>`;
  openModal(p.name+' · 选品依据',`<div class="line"><b>${mode()}  ${state.date}</b>${tag(p.action)}</div>
    <p>${p.reason}</p><div class="inset">
    ${info('时令窗口',p.start+' 至 '+p.end)}
    ${info('上次下市',p.last||'未记录') + info('两季间隔',p.last?(M.day(p.start)-M.day(p.last))+' 天':'—')}
    ${info('售价 / 成本（元/斤）',M.money(p.price)+' / '+M.money(p.cost))}
    ${info('七日热度（早 → 晚）',p.heat.join(' · ')||'缺测')}
    ${info('采集信息',e(sourceNote(p,state.demo,state.date)))}
    ${info('商品卖点',e(p.point))}</div>
    <h3>评分拆解 · ${p.score===null?'缺测，不计总分':p.score+' 分'}</h3>
    ${['时令窗口','市场热度','评论口碑','毛利空间'].map((x,j)=>`<div class="bars"><span>${x}</span>${p.parts[j]===null?'<span></span><b>缺测</b>':'<progress max="'+[35,30,20,15][j]+'" value="'+p.parts[j]+'"></progress><b>'+p.parts[j].toFixed(1)+' / '+[35,30,20,15][j]+'</b>'}</div>`).join('')}
    <h3>评论舆情 · ${p.echo.rate===null?'无可核读样本':'好评率 '+p.echo.rate+'%'}</h3>
    <p>按本地词表逐条判断，负面优先，未命中归为中性。样本量小，请核读原句。</p>
    ${group('正面',p.echo.plus)+group('中性',p.echo.neutral)+group('负面',p.echo.minus)}
    <p>命中词频　${e(p.echo.words.map(([x,n])=>x+' × '+n).join('、')||'无')}</p>`,btn('rules','评分规则','outline')+btn('create','带入营销创作','primary'));
}
function rules(){
  openModal('本地分析与评分规则',`<p>仅使用当前数据集。分析日决定窗口，改日期不会回推热度或同步新行情。各项相加后四舍五入为选品分。</p>
    <div class="inset"><h3>时令窗口　35 分</h3><p>在售 35，最后 7 天及下市当日 19.25，未来 14 天即将上市 15.75，其余 0。</p>
    <h3>市场热度　30 分</h3><p>最新热度占 70%，趋势值占 30%。趋势值为 50 加上首尾热度差，限制在 0 到 100，合计再乘 0.3。</p>
    <h3>评论口碑　20 分</h3><p>（正面数 + 中性数 × 0.5）÷ 评论总数 × 20。好评率只计正面。词表每条只取首个命中，负面优先，不能识别复杂否定或反讽。</p>
    <h3>毛利空间　15 分</h3><p>（售价 − 成本）÷ 售价，0% 到 40% 线性计分，超出范围按上下限计算。</p></div>
    <h3>建议优先级</h3><p>先判断是否在售。负面比例 ≥ 35%、供货待核或非正毛利均暂缓推广。再判断临近下市。两季间隔至少 30 天，上市当日到其后 14 天且 ≥ 75 分建议返场。其余 ≥ 80 分当季主推，否则常规在售。搭配从可推广且非临近下市的商品里优先取跨品类高分款。</p>
    <p>仅为选品参考。库存、门店实际来货、促销资质和成本费用需人工核实。</p>`,btn('close','知道了','primary'));
}
function importData(){
  preview=null;
  openModal('导入行情与评论',`<div class="line"><b>UTF-8 CSV · 每行一款商品</b>${btn('template',i('download',16)+'下载示例模板','link')}</div>
    <p>每次导入 1–100 款商品，文件限 1 MB。售价和成本单位为元/斤，七日热度从早到晚填 7 个 0–100 的整数。每条评论用 | 分隔。日期填 YYYY-MM-DD，上次下市日可留空。</p>
    <div class="inset">${btn('sourceTemplate',i('download',16)+'下载带来源模板（14 列）','link')}<p>另含采集渠道、采集时间（北京时间 YYYY-MM-DD HH:mm）和评论样本量。样本量须与评论原句数一致。热度或评论可整格留空，评论缺测填 0 条，不计算总分。</p></div>
    <label class="field">选择文件<input type="file" id="csvfile" accept=".csv,text/csv"></label>
    <label class="field">或粘贴 CSV 原文<textarea id="csvtext" rows="6" placeholder="${e(M.columns.join(','))}"></textarea></label>
    <div class="line">${btn('fill','填入合成示例','link')}<label class="tick"><input type="checkbox" id="example" checked>标记为合成数据</label></div>
    <div id="preview"></div>`,btn('close','取消','outline')+btn('preview','校验并预览','primary'),true);
}
function parsePreview(){
  resetPreview();
  const demo=$('#example').checked;
  const plan=W.stockPlan(state,M.parse($('#csvtext').value),demo);
  preview={plan,demo,choices:new Map()};
  const result=W.importEdits(state,plan.products,demo);
  $('#preview').innerHTML=`<h3>校验通过 · ${plan.products.length} 款 · ${plan.products.filter(p=>!p.heat.length||!p.comments.length).length} 款缺测</h3>
    ${stockPreview(plan,demo)}${editReview(result)}<div id="importResult"></div>`;
  $('.modalfoot').innerHTML=btn('close','取消','outline')+btn('confirmImport','确认替换并导入','primary');
  renderImport(result);
  $('#preview').scrollIntoView({block:'start'});
}
function renderImport({data,pending,errors}){
  const button=$('[data-act="confirmImport"]');
  button.disabled=!!(pending||errors.length);
  button.textContent=errors.length?'请修正日期冲突':pending?'还有 '+pending+' 项待选':'确认替换并导入';
  if($('#editStatus'))$('#editStatus').textContent=pending?'还需选择 '+pending+' 项。下方预览对待选项暂用新表值。':'已选择全部差异，确认前请核对下方稿件影响。';
  if(errors.length){
    $('#importResult').innerHTML=errors.map(msg=>'<p role="alert" class="warn">'+e(msg)+'</p>').join('');
    return;
  }
  const list=M.rank(data,state.date);
  $('#importResult').innerHTML=`<div class="inset limited">${list.map(p=>info(e(p.name)+' · '+p.comments.length+' 条评论', (p.score===null?p.missing.join('、')+'缺测':p.score+' 分')+'　'+tag(p.action))).join('')}</div>
    <p class="warn">分析日为 ${state.date}。整表替换，保留稿件和记录。已审与待审版本按新表重查，停用后须复审。请使用已脱敏数据。</p>${impactPreview({...state,products:data,demo:preview.demo})}`;
}
function resetPreview(){
  preview=null;
  $('#preview').innerHTML='';$('#error').textContent='';
  $('.modalfoot').innerHTML=btn('close','取消','outline')+btn('preview','校验并预览','primary');
}
function resetBoard(){filter=0;query='';sortBy='score';dir=-1;state.pair=null;state.selected=M.rank(state.products,state.date)[0].id;}
function applyImport(){
  if(!preview)throw Error('请先校验预览');
  const {plan,demo,choices}=preview;
  const {data,pending,errors}=W.importEdits(state,plan.products,demo,choices);
  if(errors.length||pending)throw Error(errors[0]||'请先逐项核对本机调整');
  const samples=M.sampleProducts();
  state.products=data.map(p=>({...p,tile:demo?samples.find(s=>s.name===p.name)?.tile:undefined}));
  state.demo=demo;resetBoard();preview=null;
  afterChange('已导入 '+state.products.length+' 款商品',0);
}
function updateList(){
  const list=filtered();
  if(list.length&&!list.some(p=>p.id===state.selected)){state.selected=list[0].id;state.pair=null;save();}
  $('#table').innerHTML=table();$('#detail').innerHTML=detail();
}
function selectProduct(id,step=0){
  if(state.selected!==id)state.pair=null;
  state.selected=id;save();
  document.querySelectorAll('.product').forEach(b=>{b.classList.toggle('selected',+b.dataset.id===id);b.setAttribute('aria-pressed',+b.dataset.id===id);});
  $('#detail').innerHTML=detail();
  if(step)$('#detail [data-act="browse"][data-id="'+step+'"]')?.focus({preventScroll:true});
  else $('#detail').scrollIntoView({behavior:'instant',block:'nearest'});
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
    $('#detail .heroimg')?.animate([{opacity:.35,transform:'scale(1.04)'},{opacity:1,transform:'scale(1)'}],{duration:320,easing:'ease-out'});
  }
}
function choosePair(){
  const available=rows.filter(p=>p.id!==selected().id&&p.eligible);
  openModal('为'+selected().name+'选择搭配',`<p>选一款在售、毛利为正且无负面预警的商品带入正文。海报展示主商品。</p>${available.map(p=>btn('pair',pic(productImg(p),p.name)+e(p.name)+'<span class="spacer"></span>'+tag(p.action)+(state.pair===p.id?i('check'):i('plus')),'pick',`data-id="${p.id}"`)).join('')}`);
}


function createDialog(fromDraft=false){
  const d=fromDraft?state.draft:null, product=d?W.find(rows,d.product):selected();
  if(!product)throw Error('主品已不在选品表，请返回看板重新选品');
  const duo=d?W.find(rows,d.pair):product.eligible?pair():null;
  form={product,pair:duo,brand:d?.brandIndex??state.brand,channel:d?M.channels.indexOf(d.channel):state.channel,price:d?.price??true,date:state.date,demo:state.demo,old:d};
  openModal('生成营销初稿',`<div class="summary">${pic(productImg(product),product.name)}<div><b>${e(product.name)}${duo?' ＋ '+e(duo.name):''}</b><small>${product.action} · ${form.date} · ${form.demo?'合成示例':'本地导入'}</small></div></div>
    <div class="two"><label class="field">品牌<select id="chooseBrand">${options(state.brands.map(b=>b.name),form.brand)}</select></label>
      <label class="field">投放渠道<select id="chooseChannel">${options(M.channels,form.channel)}</select></label></div>
    <div class="inset" id="genRules">${generationRules()}</div>
    <label class="tick"><input type="checkbox" id="withPrice" ${form.price?'checked':''}>初稿和海报展示主商品售价</label>
    <label class="field">共用补充句（选填）<input id="brief" maxlength="60" value="${e(d?.brief)}" placeholder="如经确认的提货安排或搭配吃法，写入各渠道正文"></label>
    <p>本地模板按品牌、渠道和选品组稿。不会自动引用评论。补充句请核实来源。</p>
    <p class="warn" id="replaceHint">${replaceHint()}</p>`,
    btn('close','取消','outline')+btn('generate',i('spark')+'确认生成','primary'));
}
function generationRules(){
  const b=state.brands[form.brand];
  return info('品牌语气',b.tone)+info('品牌用语',e(b.phrase))+info('渠道形式',['体验笔记 · 3:4','到货通知 · 1:1','到店引导 · 2:3'][form.channel])+info('品牌禁用词',e(b.bans)||'无');
}
function replaceHint(){
  const prev=W.active(state).find(x=>x.channel===M.channels[form.channel]);
  if(!prev||prev.status==='approved')return '';
  return '确认生成将替换'+prev.channel+' '+prev.version+'「'+prev.title+'」及人工修改。其他渠道保留。';
}
function generate(){
  const f=form,p=f.product,b=state.brands[f.brand],channel=M.channels[f.channel];
  state.channel=f.channel;state.brand=f.brand;
  const brief=$('#brief').value.trim();
  const fields=M.generate(p,b,channel,f.pair,f.price,brief);
  let image=productImg(p);
  if(f.old&&f.old.brandIndex===f.brand)image=f.old.image;
  const frame=f.old?.image===image?structuredClone(f.old.frame):undefined;
  W.focus(state,W.revision(state,{...fields,brief,brand:{...b},brandIndex:f.brand,channel,product:p,pair:f.pair||null,price:f.price,demo:f.demo,date:f.date,image,frame},f.old?.version));
  dialog.close();save();render(1);notify('已生成本地初稿，请精修并核对');
}
function pagehead(title,sub,buttons=''){
  return `<div class="pagehead"><div><h1>${title}</h1><p>${sub}</p></div><div class="row">${buttons}</div></div>`;
}
function compliance(d){
  const a=W.inspect(state,d,rows);
  return `<div class="audit ${a.issues.length?'failed':''}"><div class="line"><h3>${i(a.issues.length?'info':'check')}${a.issues.length?'发现 '+a.issues.length+' 项稿内问题':'稿内规则未命中异常'}</h3>
    ${btn('brandRules','查看规则','link')}</div>
    ${a.issues.length?reasonList({reasons:a.issues,warnings:[]}):'<p>'+(a.stops.length?'选品或审批依据已变化，请按页面顶部提示修订。':a.ready?'本版已经人工确认':'仍需人工核实事实、配图和品牌语气')+'</p>'}</div>`;
}
function studio(){
  const d=state.draft;
  if(!d)return pagehead('营销创作','以选品看板中的商品为主角，生成不同渠道的图文内容。')+`<section class="panel start">
    ${pic(productImg(selected()),selected().name,[],'cover')}<div><h2>${e(selected().name)} ${tag(selected().action)}</h2>
    <p>${e(selected().point)}</p><p>可选小红书笔记、社群团购或门店海报。初稿由本地规则生成。</p>
    <div class="row">${btn('tab','重新选品','outline','data-id="0"')+btn('create',i('spark')+'生成营销初稿','primary')}</div></div></section>`;
  const editable=d.status==='editing',audit=W.inspect(state,d,rows);
  const field=(k,label,limit,lines)=>`<label class="field scriptField" data-part="${k}"><span class="line">${label}<small id="n-${k}">${d[k].length}/${limit}</small></span>
    ${lines?`<textarea rows="${lines}"`:'<input type="text"'} data-field="${k}" maxlength="${limit}" aria-describedby="hint-${k}" ${editable?'':'readonly'}
      ${lines?'>'+e(d[k])+'</textarea>':'value="'+e(d[k])+'">'}<span class="inlineCue" id="hint-${k}"></span></label>`;
  const h=UI.plate(d).height;
  const label=audit.blocked&&!editable?'需复审':d.status==='approved'?'人工已通过':status[d.status];
  return `<section class="studioHead">
    <div><div class="line"><h1>${e(d.product.name)}</h1>${tag(label,audit.blocked&&!editable?'red':d.status==='approved'?'green':'orange')}</div>
    <small>${e(d.version)} · ${d.demo?'合成示例':'本地导入'} · ${d.date} 选品快照 · 本地模板</small></div>
    <div class="headActions">
      <label class="datebox ${state.date!==d.date?'dateShift':''}">${i('date',16)}分析日 ${e(state.date.replaceAll('-','.'))}
        <input id="date" aria-label="分析日期" type="date" value="${e(state.date)}" min="2000-01-01" max="2099-12-31"></label>
      ${btn('tab','返回选品','outline compact','data-id="0"')}
      ${btn('jumpCopy','看文案 ↓','outline compact goMobile')}
      ${editable?btn('regenerate',i('reset',15)+'调整品牌与渠道','outline compact'):''}
    </div></section>`
    +channelStrip()+auditHeader(d,audit,true)+`<div class="studio">
    <section class="panel artwork" aria-label="海报与交付">
      <div class="line stageTitle"><h2>海报预览</h2><small>${d.channel} · 1080 × ${h} px</small>
        ${btn('contrast',i('history',16)+'旧稿对照','link')}</div>
      <div class="canvasbox">
        <div class="printFrame" style="--ratio:${1080/h};aspect-ratio:1080 / ${h}">
          <canvas id="poster" aria-label="${e(d.product.name)} · ${d.channel}海报"></canvas>
          <div id="marks"></div>
        </div>
      </div>
      <div class="line assetline"><span id="pictureNote"></span>
        ${editable?btn('chooseImage',i('photo',16)+'更换配图','link'):''}
        ${d.image&&(editable||d.frame)?btn('framePhoto',i('sort',16)+'包装安全区','soft'):''}</div>
      <div id="paintError" role="alert"></div>
      ${audit.ready?exportsBar()+nextCheck(d):''}
      <details class="deliverInfo"><summary>${audit.ready?'已通过 · 查看图文范围':'人工通过后可导出 PNG 和 TXT'}</summary><p>海报包含标题、卖点和行动引导。文案包含标题、正文和行动引导。复核标注仅在本页展示。</p></details>
    </section>
    <section class="panel writing" aria-label="编辑稿件">
      <div class="line writerHead"><div><h2>渠道文案</h2><small><i style="background:${d.brand.color}"></i>${e(d.brand.name)} · ${e(d.brand.tone)}</small></div>${btn('jumpPoster','看海报 ↑','link goMobile')}<div id="decisions">${decisions(d)}</div></div>
      <div id="priceBasis"></div>
      <div id="supplyEntry">${supplyEntry(d.product,d)}</div>
      ${d.note?'<p class="feedback">'+(d.status==='approved'?'审稿意见':'退回意见')+'　'+e(d.note)+'</p>':''}
      ${field('title','标题',20)+field('sub','海报卖点',32)+field('body','渠道正文',400,7)+field('closing','行动引导',16)}
      <div id="check">${compliance(d)}</div>
      <label class="field">手写内容依据（选填，仅供内审）<input type="text" id="claimSource" maxlength="100" placeholder="如到货单号、试吃记录或现场核对人" value="${e(d.claimSource)}" ${editable?'':'readonly'}></label>
      ${proof(d,true)}
    </section></div>

    <div class="sr" role="status" id="canvasStatus"></div>`;
}
function decisions(d){
  const a=W.inspect(state,d,rows);
  return d.status==='editing'?btn('submit',i('history')+'提交审稿','primary large',a.blocked?'disabled':''):
    d.status==='pending'?btn('review',i('history')+(a.blocked?'查看待审与退回':'开始人工审稿'),'primary large'):
    a.ready?btn('duplicate','复制为新草稿','outline large'):'';
}
function exportsBar(id=''){
  return `<div class="export">${btn('png',i('download',16)+'海报 PNG','primary',`data-record="${id}"`)+btn('txt',i('download',16)+'文案 TXT','outline',`data-record="${id}"`)+btn('copy',i('copy',16)+'复制','outline',`data-record="${id}"`)}</div>`;
}
const reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function markProof(d){
  const flags=W.cues(state,d,rows),plate=UI.plate(d);
  const set=(el,text)=>{if(el.innerHTML!==text)el.innerHTML=text;};

  for(const key of W.fields){
    const field=$('[data-part="'+key+'"]'),input=field.querySelector('[data-field]'),flag=flags[key];
    field.classList.toggle('needsCheck',!!flag);
    input.setAttribute('aria-invalid',String(!!flag));
    const hint=$('#hint-'+key);
    hint.textContent=flag?flag.messages.join('。'):'';

  }
  const {photo:[x,y,w,h],title,sub,price,height}=plate;
  const areas={photo:[x+8,y+8,w-16,h-16],brand:[37,20,1006,106],title:[35,title-64,1010,128],sub:[36,sub-54,1008,108],price:[33,price-60,497,120],closing:[546,price-66,489,132]};
  const pins=[];
  for(const [k,[x,y,w,h]] of Object.entries(areas)){
    const flag=flags[k];if(!flag)continue;
    const label=k==='price'?flag.label+' → '+W.price(W.find(rows,d.product).price):flag.label;
    pins.push(btn('cue',`<span>${e(label)}</span>`,'pinMark '+k,`data-key="${k}" aria-label="${e(flag.messages.join('。'))}" style="left:${x/10.8}%;top:${y*100/height}%;width:${w/10.8}%;height:${h*100/height}%"`));
  }
  const marks=$('#marks');
  const prev=marks.dataset.stamp;
  const stamp=pins.join('');
  if(prev!==stamp){
    marks.dataset.stamp=stamp;
    marks.innerHTML=stamp;
    if(!reducedMotion())marks.querySelectorAll('.pinMark').forEach(el=>el.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:260}));
  }
  const fit=Framing.result(d);
  const note=fit?(fit.padded?'留边':'满铺')+' · 安全区 '+Framing.pct(fit.chosen.kept):
    /^(pack|tile)/.test(d.image)?'内置合成图 · 仅供演示':d.image?'本地授权声明 · 居中裁切':'未设置配图';
  set($('#pictureNote'),flags.photo?'<b class="warn">'+e(flags.photo.messages.join('。'))+'</b>':e(note));
  const quotes=W.quotedPrices(d);
  set($('#priceBasis'),[d.product,d.pair].filter(Boolean).map((product,j)=>{
    const now=W.find(rows,product),changed=now&&now.price!==product.price;
    const blocked=!now?.eligible;
    const text=changed?' → '+W.price(now.price):'';
    const quoted=(!j&&d.price)||quotes.some(q=>q.pair===!!j);
    const why=blocked?(!now?'不在表内':now.stockPending?'供货待核':now.unavailable?'缺货':now.action):changed?(quoted?'价格已变':'仅核价'):!j&&d.price?'海报标价':quoted?'文案标价':'未标价';
    return `<div class="basis ${blocked||changed&&quoted?'problem':changed?'remind':''}"><span>${j?'搭配':'主品'} · ${e(product.name)}</span><strong>${W.price(product.price)}${text}</strong><small>${e(why)}</small></div>`;
  }).join(''));
  const msg=d.channel+'，'+d.version+'。'+(Object.values(flags).map(x=>x.label).join('、')||'');
  if($('#canvasStatus').textContent!==msg)$('#canvasStatus').textContent=msg;
}
function contrast(){
  const d=state.draft,a=W.inspect(state,d,rows);
  const previous=state.history.find(h=>h.draft.version===d.from)?.draft||d.previous;
  const old=previous||{...d,...(d.initial||W.templateOf(d)),image:d.initialImage??d.image,frame:d.initialFrame};
  const side=(item,label,id)=>`<section><h3>${label} · ${e(item.version)}</h3>
    <canvas id="${id}" aria-label="${label}海报"></canvas>
    <b class="comparePrice">${item.price?W.price(item.product.price):'海报未标价'}</b>
    <p>${e(item.brand.name)} · ${e(item.channel)}<br>${item.date}</p></section>`;
  const delta=W.fields.map((key,j)=>`<details ${old[key]!==d[key]?'open':''}><summary>${W.fieldNames[j]} · ${old[key]!==d[key]?'有改动':'相同'}</summary>
    <div class="textPair"><p class="pre"><b>原稿</b>　${e(old[key])}</p><p class="pre"><b>当前</b>　${e(d[key])}</p></div></details>`).join('');
  const facts=[d.product,d.pair].filter(Boolean).map((item,j)=>{
    const now=W.find(rows,item);
    const record=x=>x?W.price(x.price)+' · '+x.start+' 至 '+x.end+' · '+(x.unavailable?'供货待核':x.action):'已移出选品表';
    return `<div class="inset"><b>${j?'搭配':'主品'} · ${e(item.name)}</b><p>本稿　${e(record(item))}</p><p class="${record(item)!==record(now)?'warn':''}">当前　${e(record(now))}</p></div>`;
  }).join('');
  openModal('旧稿对照 · '+d.version,`<p>选品快照 ${d.date} → 分析日 ${state.date} · ${a.ready?'本版已由 '+e(d.reviewer)+' 确认':a.blocked?'当前不可交付':'还需人工审核'}</p>
    <div class="compareGrid">${side(old,previous?'来源稿':d.initial?'本版起稿':'模板','oldPlate')}${side(d,'当前稿','livePlate')}</div>
    ${!previous&&d.initialImage==null?'<small>旧存档未记录起稿配图，左侧按本版图片示意。</small>':''}
    ${previous?.reviewer?'<p>来源稿当时由 '+e(previous.reviewer)+(previous.status==='approved'?' 通过':' 退回')+'，该签注仅适用于来源稿。</p>':''}
    <div class="copyDelta">${delta}</div>
    ${facts}${reasonList(a)}`,
    btn('close','返回稿件','primary'),true);
  renderReviewPoster('#oldPlate',old);renderReviewPoster('#livePlate',d);
}
function changeChannel(id){
  const target=W.active(state).find(d=>d.channel===M.channels[id]);
  if(!target||target===state.draft)return;
  const source=state.draft,from=M.channels.indexOf(source.channel),canvas=$('#poster');
  const firstStage=$('.canvasbox').getBoundingClientRect();
  const start=canvas.getBoundingClientRect();
  const oldSlot=$('.slot.selected').getBoundingClientRect();
  const navTop=$('.channels').getBoundingClientRect().top;
  W.focus(state,target);save();render(1);
  const slot=$('.slot.selected');
  slot.focus({preventScroll:true});
  if(navTop>=0&&navTop<innerHeight)window.scrollBy(0,$('.channels').getBoundingClientRect().top-navTop);
  if(reducedMotion())return;
  const end=$('.printFrame').getBoundingClientRect(),nextSlot=slot.getBoundingClientRect();
  const duration=420,easing='cubic-bezier(.22,.75,.2,1)',dir=Math.sign(id-from);
  const ink=document.createElement('i');ink.className='activeInk';slot.append(ink);
  ink.animate([{transform:'translateX('+(oldSlot.x-nextSlot.x)+'px)'},{transform:'translateX(0)'}],{duration,easing}).onfinish=()=>ink.remove();
  const stage=$('.canvasbox'),bounds=stage.getBoundingClientRect();
  if(Math.abs(firstStage.height-bounds.height)>1){
    stage.animate([{height:firstStage.height+'px'},{height:bounds.height+'px'}],{duration,easing});
  }
  // Keep only the shared photo moving between its two measured crop rectangles.
  // Outgoing typography exits before the incoming title and price become visible.
  if(canvas.dataset.painted&&start.width){
    canvas.removeAttribute('id');canvas.className='oldPrint';canvas.setAttribute('aria-hidden','true');
    Object.assign(canvas.style,{left:(start.left-bounds.left)+'px',top:(start.top-bounds.top)+'px',width:start.width+'px',height:start.height+'px'});
    stage.append(canvas);
    canvas.animate([{opacity:1},{opacity:0,transform:'translateX('+(-dir*12)+'px)'}],{duration:100,easing:'ease-out',fill:'forwards'}).onfinish=()=>canvas.remove();
    const src=source.image&&source.image===target.image&&UI.imgSrc(source.image,state.assets);
    if(src&&!source.frame&&!target.frame&&!W.checkAsset(state,source).length&&!W.checkAsset(state,target).length){
      const image=new Image();image.className='photoSlide';image.alt='';image.src=src;
      const crop=(d,box)=>{
        const [x,y,w,h]=UI.plate(d).photo,k=box.width/1080;
        return {left:box.left-bounds.left+x*k+'px',top:box.top-bounds.top+y*k+'px',width:w*k+'px',height:h*k+'px'};
      };
      stage.append(image);
      const move=image.animate([crop(source,start),crop(target,end)],{duration,easing});
      image.animate([{opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.65},{opacity:0}],{duration});
      move.onfinish=()=>image.remove();
    }
  }
  $('.printFrame').animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:duration-100,delay:100,easing,fill:'backwards'});
  $('.writing').animate([{opacity:.62,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:290,easing});
}
function paint(){
  const prev=$('#poster');if(!prev)return;
  const next=prev.cloneNode(false);
  // Keep the last preview visible during decode. Only the latest request may replace it.
  const stage=prev.parentElement;
  const stamp=Symbol();stage.request=stamp;
  next.removeAttribute('id');next.className='rendering';next.removeAttribute('data-painted');
  stage.append(next);
  UI.poster(next,state.draft,state.assets).then(()=>{
    if(!next.isConnected||stage.request!==stamp){next.remove();return;}
    next.className='';next.id='poster';next.dataset.painted='1';prev.replaceWith(next);
    if($('#paintError').hasChildNodes()){
      $('#paintError').replaceChildren();
      $('#decisions').innerHTML=decisions(state.draft);
      document.querySelectorAll('.artwork .export button').forEach(b=>b.disabled=false);
    }
  }).catch(()=>{
    next.remove();
    if(stage.request!==stamp||!stage.isConnected)return;
    prev.width=prev.width;prev.removeAttribute('data-painted');
    document.querySelectorAll('#decisions [data-act="submit"],.artwork .export button').forEach(b=>b.disabled=true);
    $('#paintError').innerHTML='<p class="warn">配图无法读取，请更换后重新送审。</p>'+btn('retryPaint','重试预览','link');
  });
}
function showBrandRules(){
  const b=state.draft.brand;
  openModal(b.name+' · 稿件规范快照',`<div class="inset">${info('语气',b.tone)+info('正文必含',e(b.phrase))+info('品牌禁用词',e(b.bans)||'无')}</div>
    <h3>通用限制词</h3><p>${e(M.restrictions.join('、'))}</p><p>匹配时会统一大小写、全角字符，并忽略空格和常见标点。此处为演示规则，无法自动验证商品事实、图片内容、促销资质或法规合规性。</p>`);
}
function reviewModal(){
  const d=state.draft,a=W.inspect(state,d,rows);
  openModal('人工审稿 · '+d.channel+' · '+d.version,`${auditHeader(d,a)}
    ${reviewPreview(d,'reviewPoster')}${reviewChanges(d)}${proof(d)}
    <label class="field">审核人或岗位代号<input id="reviewer" maxlength="24" autocomplete="off" placeholder="本地签注，未经身份认证"></label>
    <label class="field">审稿意见（退回必填）<textarea id="note" maxlength="180" rows="2" placeholder="例如，第二段去掉未经核实的配送承诺"></textarea></label>
    <label class="tick"><input type="checkbox" id="confirmed">我已核对主配品价格、单位、库存、时令、品牌语气、图片授权及本版全部卖点。示例仅用于演示。</label>`,
    btn('return','退回修改','outline')+btn('approve','确认通过并归档','primary',a.blocked?'disabled':''),true);
  renderReviewPoster('#reviewPoster',d);
}
function decision(act){
  const note=$('#dialog #note')?.value||'';
  W.decide(state,act,note,$('#confirmed')?.checked||false,$('#reviewer')?.value);
  save();
  dialog.close();render(1);notify({approve:'已通过审稿，可以导出图文',return:'已保存退回版，可继续精修',submit:'已提交，待人工审稿'}[act]);
}
function library(){
  const b=state.brands[libraryBrand];
  return pagehead('品牌素材库','修改规范后，引用该品牌的旧版需要复审。',btn('addImage',i('upload')+'导入素材','primary'))
    +impactBanner()
    +`<section class="panel brandbox"><div class="brandlist">${state.brands.map((x,j)=>btn('brand',`<span class="swatch" style="background:${x.color}"></span>${e(x.name)}`,j===libraryBrand?'current':'',`data-id="${j}"`)).join('')}</div>
    <div class="guidelines"><div><h2>${e(b.name)}</h2><p>${e(b.phrase)}</p></div>
      <div><small>语气</small><b>${b.tone}</b></div><div><small>品牌禁用词</small><b>${e(b.bans)||'无'}</b></div>
      ${btn('editBrand',i('edit',16)+'编辑规范','outline')}</div></section>
    <div class="gallery-title"><h2>可用素材</h2><span>当前品牌专用及共享配图</span></div>
    <section class="gallery">${gallery(libraryBrand,false)}</section>`;
}
function gallery(brand,choose){
  const tiles=M.sampleProducts().map(p=>({id:productImg(p),name:p.name,meta:'共享 · AI 合成'}));
  const own=state.assets.filter(a=>a.brand===brand||a.brand===-1);
  return [...own,...tiles].filter(a=>!choose||!W.checkAsset(state,{...state.draft,image:a.id}).length).map(a=>{
    const image=pic(a.id,a.name,state.assets,'assetimg');
    const content=`${image}<div class="caption"><b>${e(a.name)}</b><small>${e(a.meta||assetScope(a))}</small></div>`;
    return btn(choose?'image':'viewImage',content,'asset '+(choose&&state.draft.image===a.id?'chosen':''),`data-key="${a.id}"`);
  }).join('');
}
function chooseImage(){
  openModal('更换海报配图',`<div class="line"><b>${e(state.draft.brand.name)}</b>${btn('addHere',i('upload',16)+'导入素材','link')}</div>
    <p>只显示本品牌、本渠道授权期内的素材。合成图仅供同名合成示例使用。</p>
    <div class="gallery choose">${gallery(state.draft.brandIndex,true)||'<p>暂无适用配图，请先导入授权素材。</p>'}</div>`,'',true);
}
function viewImage(id){
  const a=state.assets.find(a=>a.id===id);
  const refers=d=>d.image===id||d.initialImage===id||d.previous?.image===id;
  const used=W.active(state).some(refers)||state.history.some(h=>refers(h.draft));
  const refs=monitored().filter(refers).map(d=>d.version+' · '+d.channel);
  openModal(a?.name||M.sampleProducts()[Number(id.slice(4))].name,`${pic(id,'素材预览',state.assets,'cover')}<p>${a?e(assetScope(a)):'本地共享 · AI 合成示意图，非实物照片。'}</p>
    ${a?'<p>授权备注　'+e(a.reference||'未填')+'。权限由操作者声明，未在线验证。</p>':''}
    ${used?'<div class="inset">工作稿及通过版引用　'+e(refs.join('，')||'仅有历史退回记录')+'</div>':''}`,
    (a&&!a.revoked?btn('revoke','停用授权','outline',`data-key="${id}"`):'')+
    (a&&!used?btn('removeImage','移除素材','outline',`data-key="${id}"`):'')+btn('close','关闭','primary'));
}
function editBrand(){
  const b=state.brands[libraryBrand];
  openModal('编辑品牌规范',`<p>规范为本地演示配置，历史稿件保留当时的规范快照。</p>
    <div class="two"><label class="field">品牌名<input id="bname" maxlength="10" value="${e(b.name)}"></label>
    <label class="field">语气<select id="btone">${options(M.tones,M.tones.indexOf(b.tone))}</select></label></div>
    <label class="field">品牌用语（正文必含）<input id="bphrase" maxlength="18" value="${e(b.phrase)}"></label>
    <label class="field">禁用词（顿号分隔）<input id="bbans" maxlength="100" value="${e(b.bans)}"></label>
    <label class="field">海报主色（请选深色）<input type="color" id="bcolor" value="${b.color}"></label>`,
    btn('close','取消','outline')+btn('saveBrand','保存规范','primary'));
}
function saveBrand(){
  const b={name:$('#bname').value.trim(),tone:M.tones[+$('#btone').value],phrase:$('#bphrase').value.trim(),bans:$('#bbans').value.trim(),color:$('#bcolor').value};
  if(!b.name||!b.phrase||state.brands.some((x,j)=>x.name===b.name&&j!==libraryBrand))throw Error('品牌名和用语必填，品牌名不能重复');
  const [r,g,v]=b.color.slice(1).match(/../g).map(s=>parseInt(s,16));
  if(.299*r+.587*g+.114*v>150) throw Error('颜色太浅，请选取更深的主色以保证文字对比度');
  const bad=M.conflicts(b,[b.phrase,b.name])[0];
  if(bad)throw Error('品牌名或必含用语与限制词「'+bad+'」冲突');
  state.brands[libraryBrand]=b;afterChange('已更新品牌规范');
}
function addImage(here=false){
  upload=null;
  openModal('导入本地素材',`<label class="field">JPG / PNG / WebP · 6 MB 以内<input type="file" accept="image/png,image/jpeg,image/webp" id="imagefile"></label>
    <div id="imagePreview"></div>
    <label class="field">素材名称<input id="aname" maxlength="24" placeholder="例如：草莓门店实拍"></label>
    <label class="field">可用品牌<select id="abrand">${here?`<option value="${state.draft.brandIndex}">${e(state.draft.brand.name)}</option>`:options(state.brands.map(b=>b.name),libraryBrand)}<option value="-1">全部品牌共享</option></select></label>
    <div class="line assetrights">${M.channels.map((c,j)=>`<label class="tick"><input type="checkbox" name="permitted" value="${j}" ${!here||state.draft.channel===c?'checked':''}>${c}</label>`).join('')}</div>
    <label class="field">授权截止日（含当日，无期限才留空）<input type="date" id="expiry" min="2000-01-01" max="2099-12-31"></label>
    <label class="field">授权备注（选填）<input id="reference" maxlength="48" placeholder="如内部留存的授权凭据编号"></label>
    <label class="tick"><input type="checkbox" id="rights">我已确认图片授权、适用品牌、渠道和期限</label>
    <p>仅保留本地压缩副本，最长边 1280 像素。请另行保存原始文件。</p>`,btn('close','取消','outline')+btn(here?'saveHere':'saveImage',here?'保存并使用':'保存到素材库','primary'));
}
function saveImage(here){
  if(!upload||!$('#aname').value.trim())throw Error('请先选择有效图片并填写名称');
  if(!$('#rights').checked)throw Error('请先确认图片授权');
  const channels=[...dialog.querySelectorAll('[name="permitted"]:checked')].map(x=>M.channels[+x.value]);
  if(!channels.length||here&&!channels.includes(state.draft.channel))throw Error('请勾选适用渠道，直接使用须包含当前渠道');
  const expiry=$('#expiry').value;
  if($('#expiry').validity.badInput)throw Error('请填写完整授权截止日');
  if(expiry)M.day(expiry);
  const a={id:'img'+Date.now(),url:upload,name:$('#aname').value.trim(),brand:+$('#abrand').value,channels,expiry,reference:$('#reference').value.trim()};
  if(here){
    const issues=W.checkAsset({...state,assets:[a]},{...state.draft,image:a.id});
    if(issues.length)throw Error(issues[0]);
  }
  const prev=state.draft;
  state.assets.unshift(a);if(here)state.draft={...prev,image:a.id,frame:undefined};
  try{save(true);}catch(err){state.assets.shift();if(here)state.draft=prev;save();throw err;}
  if(!here&&a.brand>=0)libraryBrand=a.brand;
  upload=null;dialog.close();render();notify(stored?'素材已保存在此浏览器':'图片仅本次有效，请在退出前导出');
}


function historyView(){
  const pending=W.active(state).filter(d=>d.status==='pending');
  const recordRow=(d,j,time)=>{
    const a=W.inspect(state,d,rows);
    const blocked=a.blocked&&d.status!=='editing';
    return `<div class="record ${blocked?'stopped':''}">
    ${pic(d.image,d.product.name,state.assets)}
    <div><b>${e(d.title)}</b><small>${d.version} · ${e(d.brand.name)} · ${d.channel} · ${d.demo?'合成示例':'本地导入'}</small>
    ${blocked?'<small class="warn">'+e(a.reasons[0])+'</small>':a.warnings.length?'<small>'+e(a.warnings[0])+'</small>':''}</div>
    <span class="spacer"></span><small>${time?new Date(time).toLocaleString('zh-CN',{hour12:false}):'当前稿件'}<br>${e(d.reviewer||'')}</small>
    ${tag(blocked?(j===-1?'待修订':'原通过 · 停发'):j===-1?'待审稿':d.status==='approved'?'已通过':'已退回',blocked?'red':d.status==='approved'?'green':'orange')}
    ${btn(j===-1?'reviewChannel':'record',j===-1?'去审稿':'查看记录',j===-1?'primary':'outline',`data-id="${j===-1?M.channels.indexOf(d.channel):j}"`)}</div>`;
  };
  return pagehead('审稿记录','保留当时的意见与图文。交付前会按当前商品、品牌和素材重查。')+recallPanel()+
    `<section class="panel records">${pending.map(d=>recordRow(d,-1)).join('')}${state.history.map((r,j)=>recordRow(r.draft,j,r.time)).join('')}
      ${!pending.length&&!state.history.length?`<div class="empty">${i('history',36)}还没有审稿记录${btn('tab','前往营销创作','primary','data-id="1"')}</div>`:''}</section>`;
}
function showRecord(j){
  const d=state.history[j].draft,a=W.inspect(state,d,rows);
  openModal(d.version+(d.status==='approved'?' · 通过时的图文':' · 退回时的图文'),`${auditHeader(d,a)}
    ${reviewPreview(d,'archivePoster')}${reviewChanges(d)}${proof(d)}${deliveryLog(d,j)}
    <div class="inset">审核人　${e(d.reviewer||'未记录')}<br>审稿意见　${e(d.note||'通过，无补充意见')}</div>`,
    a.ready?exportsBar(j):btn('close','关闭','outline')+btn('repair','按现状修订','primary',`data-record="${j}"`),true);
  renderReviewPoster('#archivePoster',d);
}
function download(blob,name){
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'-');
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),6000);
}
async function output(type,index){
  if(!currentStorage())return;
  const d=index===''?state.draft:state.history[+index].draft;
  const text=W.release(state,d);
  const stem=W.filename(d);
  let kind=type;
  if(type==='copy'){
    try{await navigator.clipboard.writeText(text);if(dialog.open)dialog.close();notify('文案已复制');}
    catch{kind='manual';openModal('请手动复制文案',`<textarea id="manual" readonly rows="12">${e(text)}</textarea>`);$('#manual').select();}
  } else if(type==='txt') download(new Blob(['\ufeff',text],{type:'text/plain;charset=UTF-8'}),stem+'.txt');
  else {
    const canvas=document.createElement('canvas');canvas.hidden=true;
    document.body.append(canvas);
    try{
      await UI.poster(canvas,d,state.assets);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw Error('海报生成失败，请更换配图重试');
      if(!currentStorage())return;
      W.release(state,d);
      download(blob,stem+'.png');
    }finally{canvas.remove();}
  }
  W.dispatch(state,d,kind);save();
  if($('#deliveryLog'))$('#deliveryLog').innerHTML=deliveryLogContent(d);
  if(kind==='png'||kind==='txt')notify(d.version+' · 已发起文件下载，请在下载目录核对');
}
function help(){
  openModal('使用指南',`<h3>从选品到图文归档</h3>
    <p>1. 在选品看板切换分析日，或导入脱敏的 CSV。示例基准日是 2026 年 12 月 15 日，与设备日期无关。</p>
    <p>2. 点击任一商品，查看评分、舆情原句与时令依据。加入一款搭配后，两款商品一起进入文案。</p>
    <p>如需承诺供应量，先在「试算分货」登记主品的实盘、已占和预留。到营销创作点「渠道分货」核对各版，勾选要替换行动引导的草稿。<a href="index.html?practice=supply" target="_blank" rel="noopener">另页试用隔离演练</a>，刷新可复位。</p>
    <p>3. 选择品牌和渠道，生成初稿。可在品牌素材库维护规范，也可在创作页添加有授权的配图。</p>
    <p>4. 编辑标题、卖点、正文和行动引导。处理限制词后提交审稿，人工核对通过后导出 PNG 海报和 TXT 文案，或退回修改。</p>
    <div class="inset"><b>本地运行说明</b><p>数据、图片及稿件仅存在当前浏览器及访问地址。使用本地词表、加权评分和中文模板，无在线抓取，不调用云端模型，也不自动发布。初始品牌、行情、评论和配图均为合成示例。换浏览器、清空站点数据或重置示例会使存档不可用，请及时导出。</p></div>`,
    btn('reset','重置示例','outline')+btn('rules','查看评分规则','primary'));
}
async function handle(b){
  if(!currentStorage())return;
  const {act,key:target,record}=b.dataset,id=+b.dataset.id;
  switch(act){
    case 'retrySave':
      save();render();notify(stored?'已保存本页修改':'空间仍不足，请先腾出空间');break;
    case 'reviewStorage':
      confirmBox('已核对上次未保存的变更？','请先对照原始记录补录变更，并核查已交付版本。确认后会重新检查所有稿件，已停用的版本仍须重新送审。','finishRecovery','已核对并补录');break;
    case 'finishRecovery':
      delete state.recovery;W.invalidate(state);save();
      if(!stored)state.recovery=true;
      dialog.close();render();notify('存档已核对，已按当前条件重查');break;
    case 'tab':render(id);break;
    case 'close':dialog.close();break;
    case 'help':help();break;
    case 'reset':
      if(supplyTrial){location.reload();break;}
      confirmBox('重置为合成示例','将移除此工作台的导入商品、供货记录、图片、品牌修改、草稿与审稿记录。此操作无法撤销。','doReset','确认重置');break;
    case 'doReset':
      state=W.initialize(defaultState());invalid=false;libraryBrand=0;resetBoard();save();dialog.close();render(0);if(!stored)invalid=true;notify(stored?'已恢复合成示例':'浏览器存储不可用，仅本次有效');break;
    case 'filter':filter=id;query='';refreshFilters();break;
    case 'clear':filter=0;query='';refreshFilters();break;
    case 'sort':
      dir=sortBy===target?-dir:-1;sortBy=target;updateList();break;
    case 'select':selectProduct(id);break;
    case 'browse':{
      const list=filtered(),at=list.findIndex(p=>p.id===state.selected);
      if(list.length)selectProduct(list[(at+id+list.length)%list.length].id,id);
      break;
    }
    case 'rules':rules();break;
    case 'evidence':evidence();break;
    case 'supplyBoard':openSupply(selected());break;
    case 'supplyStudio':openSupply(state.draft.product,state.draft);break;
    case 'clearAllot':Supply.unbind(state.draft);save();render();notify('已取消本稿限供，请核对行动引导');break;
    case 'choosePair':choosePair();break;
    case 'pair':
      state.pair=state.pair===id?null:id;
      dialog.close();save();$('#detail').innerHTML=detail();notify(pair()?'组合将写入营销正文':'已取消搭配');break;
    case 'import':importData();break;
    case 'template':download(new Blob(['\ufeff',M.template()],{type:'text/csv;charset=utf-8'}),'永联鲜选-合成行情模板.csv');break;
    case 'sourceTemplate':download(new Blob(['\ufeff',M.sourceTemplate()],{type:'text/csv;charset=utf-8'}),'永联鲜选-含采集信息合成模板.csv');break;
    case 'fill':resetPreview();$('#csvtext').value=M.template();$('#example').checked=true;break;
    case 'preview':parsePreview();break;
    case 'confirmImport':applyImport();break;
    case 'create':createDialog();break;
    case 'regenerate':createDialog(true);break;
    case 'generate':generate();break;
    case 'sync':syncDialog();break;
    case 'startChannel':syncDialog(id);break;
    case 'contrast':contrast();break;
    case 'retryPaint':paint();break;
    case 'jumpPoster':$('.artwork').scrollIntoView({block:'start'});$('#app [data-act="contrast"]').focus({preventScroll:true});break;
    case 'jumpCopy':$('.writing').scrollIntoView({block:'start'});$('[data-field="title"]').focus({preventScroll:true});break;
    case 'cue':{
      const field=$('[data-field="'+target+'"]');
      if(field&&state.draft.status==='editing'){
        field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
      }else if(target==='photo'&&state.draft.status==='editing'&&(!state.draft.image||W.checkAsset(state,state.draft).length))chooseImage();
      else contrast();
      break;
    }
    case 'confirmSync':syncVariants();break;
    case 'channel':changeChannel(id);break;
    case 'reviewChannel':{
      W.focus(state,W.active(state).find(d=>d.channel===M.channels[id]));save();render(1);
      if(act==='reviewChannel')reviewModal();
      break;
    }
    case 'chooseImage':chooseImage();break;
    case 'framePhoto':await openFrameEditor();break;
    case 'image':
      if(state.draft.image!==target)delete state.draft.frame;
      state.draft.image=target;save();dialog.close();render();break;
    case 'viewImage':viewImage(target);break;
    case 'revoke':{
      const assets=state.assets.map(a=>a.id===target?{...a,revoked:true}:a);
      openModal('确认停用素材授权','<p>该图将停止用于创作。受影响的通过版暂停交付，历史记录保留。如需再用，请重新核实授权并导入。</p>'+impactPreview({...state,assets}),
        btn('close','取消','outline')+btn('confirmRevoke','停用授权','primary',`data-key="${target}"`));
      break;
    }
    case 'confirmRevoke':state.assets.find(a=>a.id===target).revoked=true;afterChange('已停用素材授权');break;
    case 'brand':libraryBrand=id;render();break;
    case 'editBrand':editBrand();break;
    case 'saveBrand':saveBrand();break;
    case 'addImage':addImage();break;
    case 'addHere':addImage(true);break;
    case 'saveImage':saveImage(false);break;
    case 'saveHere':saveImage(true);break;
    case 'removeImage':confirmBox('确认移除素材','将删除本地保存的压缩图片，原始文件不受影响。','remove-'+target,'确认移除');break;
    case 'brandRules':showBrandRules();break;
    case 'submit':case 'approve':case 'return':decision(act);break;
    case 'review':reviewModal();break;
    case 'duplicate':state.draft=W.revision(state,state.draft,state.draft.version);save();render();break;
    case 'adjust':adjustProduct();break;
    case 'saveAdjustment':saveAdjustment();break;
    case 'repair':repairDialog(record);break;
    case 'confirmRepair':applyRepair();break;
    case 'txt':case 'copy':case 'png':await output(act,record);break;
    case 'record':showRecord(id);break;
    case 'pause':recallDialog(id,true);break;
    case 'resolve':recallDialog(id,false);break;
    case 'logRecall':logRecall();break;
    case 'recallFile':downloadRecall();break;
    default:if(act.startsWith('remove-')){state.assets=state.assets.filter(a=>a.id!==act.slice(7));save();dialog.close();render();}
  }
}
function refreshFilters(){
  const list=filtered();
  if(list.length&&!list.some(p=>p.id===state.selected)){state.selected=list[0].id;state.pair=null;save();}
  render();
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');
  if(!b||b.disabled)return;
  if($('#error'))$('#error').textContent='';
  handle(b).catch(err=>error(err.message));
});
document.addEventListener('input',ev=>{
  if(!currentStorage())return;
  const x=ev.target;
  if(x.id==='query'){query=x.value;updateList();}
  if(x.id==='csvtext')resetPreview();
  if(x.id==='claimSource'&&state.draft?.status==='editing'){
    state.draft.claimSource=x.value;save();
    if($('#liveProof'))$('#liveProof').innerHTML=proofBody(state.draft);
  }
  if(x.dataset.field&&state.draft?.status==='editing'){
    $('#notice').classList.remove('show');
    const k=x.dataset.field;state.draft[k]=x.value;save();
    $('#supplyEntry').innerHTML=supplyEntry(state.draft.product,state.draft);
    $('#n-'+k).textContent=x.value.length+'/'+x.maxLength;
    $('#check').innerHTML=compliance(state.draft);
    if($('#liveProof'))$('#liveProof').innerHTML=proofBody(state.draft);
    $('.channels').outerHTML=channelStrip();
    const old=$('#app .situation'),next=auditHeader(state.draft,W.inspect(state,state.draft,rows),true);
    if(old)old.outerHTML=next;else if(next)$('.studio').insertAdjacentHTML('beforebegin',next);
    $('#decisions').innerHTML=decisions(state.draft);
    if($('#paintError').hasChildNodes()&&$('#decisions [data-act="submit"]'))$('#decisions [data-act="submit"]').disabled=true;
    markProof(state.draft);
    if(k!=='body')paint();
  }
});
document.addEventListener('change',async ev=>{
  if(!currentStorage())return;
  const x=ev.target;
  try{
    if(preview&&x.dataset.editChoice){
      preview.choices.set(x.dataset.editChoice,x.value);
      renderImport(W.importEdits(state,preview.plan.products,preview.demo,preview.choices));
      return;
    }
    switch(x.id){
      case 'date':
        try{M.day(x.value);}catch(err){x.value=state.date;throw err;}
        if(state.date===x.value)break;
        state.date=x.value;resetBoard();afterChange('已按分析日重算，历史稿件保留原快照');break;
      case 'example':resetPreview();break;
      case 'otherfilter':filter=+x.value;query='';refreshFilters();break;
      case 'chooseBrand':form.brand=+x.value;$('#genRules').innerHTML=generationRules();break;
      case 'chooseChannel':form.channel=+x.value;$('#genRules').innerHTML=generationRules();$('#replaceHint').textContent=replaceHint();break;
      case 'withPrice':form.price=x.checked;break;
      case 'csvfile':{
        resetPreview();
        const file=x.files[0];if(!file)return;
        $('#csvtext').value='';
        if(file.size>1024*1024)throw Error('CSV 文件请控制在 1 MB 以内');
        const data=await file.text();
        if(x.isConnected&&x.files[0]===file){resetPreview();$('#csvtext').value=data;}
        break;
      }
      case 'imagefile':{
        upload=null;$('#imagePreview').innerHTML='';$('#error').textContent='';
        const file=x.files[0];if(!file)return;
        const result=await UI.compress(file);
        if(x.isConnected&&x.files[0]===file){
          upload=result;$('#aname').value=file.name.replace(/\.[^.]+$/,'').slice(0,24);
          $('#imagePreview').innerHTML=`<img src="${upload}" alt="待导入图片">`;
        }break;
      }
    }
  }catch(err){error(err.message);}
});
(async()=>{
  try{await UI.load();}catch{notify('本地配图加载失败，请检查图集文件');}
  state=W.initialize(loadState());W.invalidate(state);save();if(!stored&&!savedRaw)invalid=true;
  render(supplyTrial&&state.draft?1:0);
  if(supplyTrial&&state.draft)openSupply(state.draft.product,state.draft);
})();


;window.ylHandoff("05 · 时令选品与品牌创作", (add) => {
  if(!currentStorage())return
  if(state.pendingWrite||state.recovery)add('第8行 · 存档','暂停审稿与交付',state.pendingWrite?'本页变更尚未保存。':'上次保存中断，当前为旧存档。','核对并补录变更，重查已交付版本。',1)
  const products=M.rank(state.products,state.date)
  const supply=W.stockPlan(state)
  supplyHandoff(add,products)
  for(const {product,record,pending} of supply.matched)
    add('第9行 · 供货',product.name+' · '+(pending?'同名供货待核':'缺货停推'),stockText(record),'在「调整行情」核实本品供货，旧批准仍须复审。',1)
  for(const record of supply.absent)
    add('第9行 · 供货',record.name+' · 本次表外',stockText(record),'缺货记录保留，再次导入时核实。',2)
  for(const p of products) {
    if(p.localEdits)add('第9行 · 本机调整',p.name+' · '+(state.demo?'合成示例':'本地导入'),localEditText(p),'与最新报价、上市窗口或卖点凭据核对后送审。')
    if(p.missing.length)add('第9行 · 缺测',p.name+' · '+p.missing.join('、')+'缺测',sourceNote(p,state.demo,state.date),'补齐样本再参与总分排序。')
    if (!p.eligible || p.closing || p.action==='建议返场')
      add('第9行 · 窗口',p.name+' · '+p.action,`${p.start} 至 ${p.end}。${p.reason}`,
        p.echo.risk?'逐条核对负面评论，暂缓主推。':p.closing?'确认库存和撤稿日，安排替代品。':'复核供货、售价及返场条件。',p.echo.risk?1:2)
  }
  const d=state.draft
  if(!d) {
    const best=products.find(x=>x.eligible&&!x.closing&&x.score!==null)
    add('第8行 · 制作','尚无当前稿',best?'可选 '+best.name+'，选品分 '+best.score:'暂无窗口充足的候选','确认渠道和素材，再生成初稿。')
    add('第19行 · 品牌','待选规范',`当前有 ${state.brands.length} 套品牌规范`,'先确认品牌和用语范围，送审前检查配图授权。')
    return
  }
  for (const draft of monitored()) {
    const a=W.inspect(state,draft,products)
    const who=draft.version+' · '+draft.product.name+' · '+draft.channel
    const recall=W.task(state,draft)
    if(recall.required)add('第8行 · 撤稿核对',who+' · '+recall.status,W.taskText(state,draft),
      recall.closed?'人工处理记录已保留，原批准不恢复。':'人工核对投放与撤稿结果，在审稿记录填写回执。',recall.closed?3:1)
    if(recall.closed)continue
    if(draft.frame)add('第19行 · 包装安全区',who+' · '+draft.brand.name,
      frameSource(draft.image)+' · '+Framing.summary(draft)+(a.blocked?' · '+a.reasons.join(' / '):''),
      a.blocked?'暂停交付，修正后重新核对。':'核对标注范围、包装小字与留边效果，按渠道人工审稿。',a.blocked?1:a.ready?3:2)
    add('第8行 · 制作',who,[...a.stops,...a.warnings].join(' / ')||'未发现主配商品价格和窗口变化',
      a.blocked?'暂停交付，按当前依据修订后重新送审。':'交付前再核实库存及图文事实。',a.blocked?1:a.warnings.length?2:3)
    add('第19行 · 品牌',who+' · '+draft.brand.name+' · '+status[draft.status],
      [...a.issues,...a.stops.filter(x=>x.includes('品牌'))].join('，')||'稿内规则未命中异常',
      a.blocked?'核对变更与授权，修订后复审。':a.ready?'人工已通过 · '+draft.reviewer:'核实授权、卖点与事实后人工确认。',a.blocked?1:a.ready?3:2)
  }
})
