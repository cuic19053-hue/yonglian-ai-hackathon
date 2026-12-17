"use strict";
const {esc:e,icon:i,pic,spark}=UI,M=Market;
const $=selector=>document.querySelector(selector);
const key='yl-market:workbench:v1';
const tabs=['选品看板','营销创作','品牌素材库','审稿记录'];
const actions=['全部','当季主推','建议返场','即将上市','临近下市','暂缓推广','已下市','常规在售','待上市'];
const tagClass={'当季主推':'green','建议返场':'purple','即将上市':'blue','临近下市':'orange','暂缓推广':'red'};
const formatDate=s=>s.slice(5).replace('-','.');
const status={editing:'草稿',pending:'待审稿',approved:'已通过'};
const defaultState=()=>({
  products:M.sampleProducts(),date:M.sampleDate,demo:true,selected:0,pair:null,brands:structuredClone(M.brands),assets:[],brand:0,channel:0,draft:null,history:[]
});
let state,tab=0,filter=0,query='',sortBy='score',dir=-1,rows=[],libraryBrand=0,noticeTimer,stored=true,invalid=false;
let preview=null,upload=null,form=null;
const dialog=$('#dialog');
const main=$('#app');
function notify(s){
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
  try{
    const raw=localStorage.getItem(key);
    if(!raw) return defaultState();
    const obj=JSON.parse(raw);
    if(!obj.products?.length||!obj.brands?.length||!Array.isArray(obj.history)||!Array.isArray(obj.assets)) throw Error();
    M.rank(obj.products,obj.date);
    return obj;
  }catch{
    stored=false;invalid=true;notify('无法读取原存档，已打开临时示例。重置示例可恢复存储。');return defaultState();
  }
}
function save(strict=false){
  try {
    if(invalid) throw Error();
    localStorage.setItem(key, JSON.stringify(state));stored=true;
  }catch{
    stored=false;
    if(strict&&!invalid){
      throw Error('浏览器空间不足，请压缩图片或移除无引用的素材。');
    }
  }
  if($('#store')){
    $('#store').innerHTML=storageLabel();
    $('#store').classList.toggle('warn',!stored);
  }
}
function storageLabel(){return stored?i('local')+'已存本地':i('info')+'仅本次有效';}
const btn=(act,label,cls='plain',extra='')=>`<button type="button" class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
const tag=(label,cls=tagClass[label]||'')=>`<span class="tag ${cls}">${e(label)}</span>`;
const options=(list,index)=>list.map((x,k)=>`<option value="${k}" ${index===k?'selected':''}>${e(x)}</option>`).join('');
const info=(a,b)=>`<div class="line"><span>${a}</span><b>${b}</b></div>`;
const mode=()=>tag(state.demo?'合成示例':'本地导入',state.demo?'amber':'green');
const selected=()=>rows.find(p=>p.id===state.selected)||rows[0];
const productImg=p=>Number.isInteger(p.tile)?'tile'+p.tile:'';
const pair=()=>rows.find(x=>x.id===state.pair);
function renderBar(){
  $('#bar').innerHTML=`<div class="wrap top">
    <button class="wordmark" data-act="tab" data-id="0"><img alt="" width="38" height="38" src="assets/mark.svg">永联鲜选</button>
    <nav>${tabs.map((s,j)=>btn('tab',i(['board','edit','photo','history'][j],19)+s+(j===3&&state.draft?.status==='pending'?'<em>1</em>':''),tab===j?'active':'',`data-id="${j}" ${tab===j?'aria-current="page"':''}`)).join('')}</nav>
    <div class="tools"><span id="store" class="${stored?'':'warn'}">${storageLabel()}</span>
    ${btn('help',i('help',19)+'<span>使用指南</span>','plain','aria-label="使用指南"')}
    ${btn('reset',i('reset',18),'plain','aria-label="重置示例" title="重置示例"')}</div>
  </div>`;
}
function render(next=tab){
  const changed=tab!==next;tab=next;
  rows=M.rank(state.products,state.date);
  if(!rows.some(p=>p.id===state.selected))state.selected=rows[0].id;
  renderBar();
  main.innerHTML=[board,studio,library,historyView][tab]();
  if(tab===1&&state.draft)paint();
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
  return `<section class="hero">
    <div class="hero-title"><h1>时令选品看板</h1>${mode()}</div>
    <div class="metrics">${['候选商品','当季主推','建议返场','临近下市'].map((name,j)=>{
      const k=[0,1,2,4][j];
      return btn('filter',name+' <strong>'+counts[k]+'</strong><span>款</span>','metric',`data-id="${k}"`);
    }).join('')}</div>
  </section>
  <div class="board-layout">
    <section class="panel leaderboard">
      <div class="table-title"><h2>商品机会榜</h2>${btn('rules',i('help',17),'muted plain','title="查看评分规则" aria-label="查看评分规则"')}
        <div class="spacer"></div><label class="datebox" title="切换分析日">${i('date',17)}${e(state.date.replaceAll('-','.'))}${i('down',14)}<input id="date" aria-label="分析日期" type="date" value="${e(state.date)}" min="2000-01-01" max="2099-12-31"></label>
        ${btn('import',i('upload',17)+'导入数据','primary compact')}</div>
      <div class="filterbar">
        <div class="filters">${['全部','当季主推','建议返场','临近下市'].map((s,j)=>{
          const k=[0,1,2,4][j];
          return btn('filter',s,'filter '+(filter===k?'on':''),`data-id="${k}"`);
        }).join('')}<label class="morefilter ${[0,1,2,4].includes(filter)?'':'on'}">${[0,1,2,4].includes(filter)?'更多':actions[filter]}${i('down',14)}
        <select aria-label="全部建议类型" id="otherfilter">${options(actions,filter)}</select></label></div>
        <label class="search">${i('search',16)}<input type="search" placeholder="搜索商品" aria-label="搜索商品、品类或产地" id="query" maxlength="32" value="${e(query)}"></label>
      </div>
      <div id="table">${table()}</div>
      <div class="footnote">${i('local',16)}本地规则分析，无在线抓取 ${btn('rules','评分规则'+i('next',14),'link')}</div>
    </section>
    <aside class="panel detail" id="detail">${detail()}</aside>
  </div>`;
}
function filtered(){
  const q=query.trim().toLowerCase();
  const val=p=>sortBy==='rate'?p.echo.rate:sortBy==='heat'?p.heat[6]:p[sortBy];
  return rows.filter(p=>(!filter||p.action===actions[filter])&&[p.name,p.category,p.origin].some(t=>t.toLowerCase().includes(q))).sort((a,b)=>dir*(val(a)-val(b)));
}
function table(){
  const shown=filtered();
  const order=(name,key)=>btn('sort',name+(sortBy===key?(dir===-1?' ↓':' ↑'):i('sort',12)),sortBy===key?'sort sorted':'sort',`data-key="${key}"`);
  return `<div class="tr th"><span>商品</span><span>${order('售价/斤','price')}</span><span>${order('7日热度','heat')}</span><span>${order('好评率','rate')}</span><span>${order('选品分','score')}</span><span>建议</span></div>
    <div class="tbody">${shown.map(p=>`<button class="tr product ${p.id===state.selected?'selected':''}" data-act="select" data-id="${p.id}" aria-pressed="${p.id===state.selected}">
      <span class="item">${pic(productImg(p),p.name)}<span><b>${e(p.name)}</b><small>${e(p.category)}</small></span></span>
      <span>¥${M.money(p.price)}</span>
      <span class="heat" title="近七日热度 ${p.heat.join('、')}">${spark(p)}<b>${p.heat[6]}</b></span>
      <span class="${p.echo.risk?'warn':''}">${p.echo.rate}%</span>
      <span class="score">${p.score}</span><span>${tag(p.action)}</span>
    </button>`).join('')||`<div class="empty">没有匹配的商品${btn('clear','清除筛选','outline')}</div>`}</div>`;
}
function detail(){
  const p=selected(),q=pair()||M.pairWith(rows,p);
  if(!filtered().length) return `<div class="empty">${i('search',36)}调整筛选条件后查看商品</div>`;
  const progress=Math.max(0,Math.min(100,100*(-p.toStart)/Math.max(1,p.left-p.toStart)));
  return `<div class="spotlight">
    ${pic(productImg(p),p.name,[],'heroimg')}
    <div class="spottext"><div><h2>${e(p.name)}</h2><small>${i('pin',15)}${e(p.origin)}</small></div>
      <div class="ring" style="--pct:${p.score}%"><strong>${p.score}</strong>选品分</div></div>
    <div class="corner">${i('leaf',16)}${p.action}</div>
    </div>
    <div class="details">
      <div class="line"><h3>${i('date')}时令窗口</h3><span class="remaining">${p.left<0?'已下市 '+(-p.left)+' 天':p.toStart>0?'距上市 '+p.toStart+' 天':p.left===0?'今天下市':'距下市 '+p.left+' 天'}</span></div>
      <div class="progress"><div style="width:${progress}%"></div></div>
      <div class="axis"><span>${formatDate(p.start)} 上市</span><span>${formatDate(p.end)} 下市</span></div>
      <div class="reading"><div class="line"><h3>${i('spark',19)}选品解读</h3>${btn('evidence','查看依据'+i('next',14),'link')}</div>
        <p>近 7 日热度${p.delta===0?'持平':(p.delta>0?'上升 ':'下降 ')+Math.abs(p.delta)+' 点'}，${p.comments.length} 条评论中有 ${p.echo.plus.length} 条好评，毛利率约 ${p.margin.toFixed(1)}%。${e(p.reason)}</p>
      </div>
      ${p.eligible&&q?`<div class="match"><div class="line"><h3>${i('bag')}${pair()?'已选搭配':'推荐搭配'}</h3>${btn('choosePair','更换'+i('next',14),'link')}</div>
        <div class="pairrow">${pic(productImg(q),q.name)}<div><b>${e(q.name)}</b><small>¥${M.money(q.price)}/斤 · ${q.category===p.category?'同类':'跨品类'}搭配</small></div>
        ${btn('pair',pair()?i('check',15)+'已加入':i('plus',15)+'加入组合','soft',`data-id="${q.id}"`)}</div></div>`:''}
      ${btn('create',i('spark',20)+(p.eligible?'生成营销初稿':'预拟营销初稿'),'primary large')}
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
    ${info('七日热度（早 → 晚）',p.heat.join(' · '))}
    ${info('商品卖点',e(p.point))}</div>
    <h3>评分拆解 · ${p.score} 分</h3>
    ${['时令窗口','市场热度','评论口碑','毛利空间'].map((x,j)=>`<div class="bars"><span>${x}</span><progress max="${[35,30,20,15][j]}" value="${p.parts[j]}"></progress><b>${p.parts[j].toFixed(1)} / ${[35,30,20,15][j]}</b></div>`).join('')}
    <h3>评论舆情 · 好评率 ${p.echo.rate}%</h3>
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
    <h3>建议优先级</h3><p>先判断是否在售。非正毛利或负面比例 ≥ 35% 暂缓推广。再判断临近下市。两季间隔至少 30 天，上市当日到其后 14 天且 ≥ 75 分建议返场。其余 ≥ 80 分当季主推，否则常规在售。搭配从可推广且非临近下市的商品里优先取跨品类高分款。</p>
    <p>仅为选品参考。库存、门店实际来货、促销资质和成本费用需人工核实。</p>`,btn('close','知道了','primary'));
}
function importData(){
  preview=null;
  openModal('导入行情与评论',`<div class="line"><b>UTF-8 CSV · 每行一款商品</b>${btn('template',i('download',16)+'下载示例模板','link')}</div>
    <p>每次导入 1–100 款商品，文件限 1 MB。售价和成本单位为元/斤，七日热度从早到晚填 7 个 0–100 的整数。每条评论用 | 分隔。日期填 YYYY-MM-DD，上次下市日可留空。</p>
    <label class="field">选择文件<input type="file" id="csvfile" accept=".csv,text/csv"></label>
    <label class="field">或粘贴 CSV 原文<textarea id="csvtext" rows="6" placeholder="${e(M.columns.join(','))}"></textarea></label>
    <div class="line">${btn('fill','填入合成示例','link')}<label class="tick"><input type="checkbox" id="example" checked>标记为合成数据</label></div>
    <div id="preview"></div>`,btn('close','取消','outline')+btn('preview','校验并预览','primary'),true);
}
function parsePreview(){
  resetPreview();
  const data=M.parse($('#csvtext').value);
  const list=M.rank(data,state.date);
  preview=data;
  $('#preview').innerHTML=`<h3>校验通过 · ${data.length} 款</h3><div class="inset limited">${list.map(p=>info(e(p.name)+' · '+p.comments.length+' 条评论',p.score+' 分　'+tag(p.action))).join('')}</div>
    <p class="warn">分析日为 ${state.date}。确认后替换整个商品集，清除当前草稿或待审稿，保留品牌、素材和审稿记录。请使用已脱敏数据。</p>`;
  $('.modalfoot').innerHTML=btn('close','取消','outline')+btn('confirmImport','确认替换并导入','primary');
  $('#preview').scrollIntoView({block:'nearest'});
}
function resetPreview(){
  preview=null;
  $('#preview').innerHTML='';$('#error').textContent='';
  $('.modalfoot').innerHTML=btn('close','取消','outline')+btn('preview','校验并预览','primary');
}
function resetBoard(){filter=0;query='';sortBy='score';dir=-1;state.pair=null;state.selected=M.rank(state.products,state.date)[0].id;}
function applyImport(){
  if(!preview)throw Error('请先校验预览');
  const demo=$('#example').checked;
  const samples=M.sampleProducts();
  state.products=preview.map(p=>({...p,tile:demo?samples.find(s=>s.name===p.name)?.tile:undefined}));
  state.demo=demo;state.draft=null;resetBoard();preview=null;
  dialog.close();save();render(0);notify('已导入 '+rows.length+' 款商品，按当前分析日重新计算');
}
function updateList(){
  const list=filtered();
  if(list.length&&!list.some(p=>p.id===state.selected)){state.selected=list[0].id;state.pair=null;save();}
  $('#table').innerHTML=table();$('#detail').innerHTML=detail();
}
function selectProduct(id){
  if(state.selected!==id)state.pair=null;
  state.selected=id;save();
  document.querySelectorAll('.product').forEach(b=>{b.classList.toggle('selected',+b.dataset.id===id);b.setAttribute('aria-pressed',+b.dataset.id===id);});
  $('#detail').innerHTML=detail();
  if(matchMedia('(max-width: 900px)').matches) $('#detail').scrollIntoView({behavior:'instant',block:'start'});
}
function choosePair(){
  const available=rows.filter(p=>p.id!==selected().id&&p.eligible);
  openModal('为'+selected().name+'选择搭配',`<p>选一款在售、毛利为正且无负面预警的商品带入正文。海报展示主商品。</p>${available.map(p=>btn('pair',pic(productImg(p),p.name)+e(p.name)+'<span class="spacer"></span>'+tag(p.action)+(state.pair===p.id?i('check'):i('plus')),'pick',`data-id="${p.id}"`)).join('')}`);
}


function createDialog(fromDraft=false){
  const d=fromDraft?state.draft:null, product=d?.product||selected();
  const duo=d?d.pair:product.eligible?pair():null;
  form={product,pair:duo,brand:d?.brandIndex??state.brand,channel:d?M.channels.indexOf(d.channel):state.channel,price:d?.price??true,date:d?.date||state.date,demo:d?d.demo:state.demo,old:d};
  openModal('生成营销初稿',`<div class="summary">${pic(productImg(product),product.name)}<div><b>${e(product.name)}${duo?' ＋ '+e(duo.name):''}</b><small>${product.action} · ${form.date} · ${form.demo?'合成示例':'本地导入'}</small></div></div>
    <div class="two"><label class="field">品牌<select id="chooseBrand">${options(state.brands.map(b=>b.name),form.brand)}</select></label>
      <label class="field">投放渠道<select id="chooseChannel">${options(M.channels,form.channel)}</select></label></div>
    <div class="inset" id="genRules">${generationRules()}</div>
    <label class="tick"><input type="checkbox" id="withPrice" ${form.price?'checked':''}>初稿和海报展示主商品售价</label>
    <p>本地模板按品牌语气、渠道、商品卖点和评论组稿。请核对文案及图片授权。</p>
    ${state.draft&&state.draft.status!=='approved'?'<p class="warn">确认生成会替换当前未归档的稿件，包括人工修改。</p>':''}`,
    btn('close','取消','outline')+btn('generate',i('spark')+'确认生成','primary'));
}
function generationRules(){
  const b=state.brands[form.brand];
  return info('品牌语气',b.tone)+info('品牌用语',e(b.phrase))+info('渠道形式',['体验笔记 · 3:4','到货通知 · 1:1','到店引导 · 2:3'][form.channel])+info('品牌禁用词',e(b.bans)||'无');
}
function generate(){
  const f=form,p=f.product,b=state.brands[f.brand],channel=M.channels[f.channel];
  state.channel=f.channel;state.brand=f.brand;
  const fields=M.generate(p,b,channel,f.pair,f.price);
  let image=productImg(p);
  if(f.old&&f.old.brandIndex===f.brand)image=f.old.image;
  state.draft={...fields,brand:{...b},brandIndex:f.brand,channel,product:p,pair:f.pair||null,price:f.price,demo:f.demo,date:f.date,image,status:'editing',note:''};
  dialog.close();save();render(1);notify('已生成本地初稿，请精修并核对');
}
function pagehead(title,sub,buttons=''){
  return `<div class="pagehead"><div><h1>${title}</h1><p>${sub}</p></div><div class="row">${buttons}</div></div>`;
}
function compliance(d){
  const issues=M.check(d);
  return `<div class="audit ${issues.length?'failed':''}"><div class="line"><h3>${i(issues.length?'info':'check')}${issues.length?'发现 '+issues.length+' 项待处理':'品牌用语检查通过'}</h3>
    ${btn('brandRules','查看规则','link')}</div>
    ${issues.length?'<ul>'+issues.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>':'<p>已核对品牌用语、限制词和选品状态，仍需人工审稿。</p>'}</div>`;
}
function studio(){
  const d=state.draft;
  if(!d)return pagehead('营销创作','以选品看板中的商品为主角，生成不同渠道的图文内容。')+`<section class="panel start">
    ${pic(productImg(selected()),selected().name,[],'cover')}<div><h2>${e(selected().name)} ${tag(selected().action)}</h2>
    <p>${e(selected().point)}</p><p>可选小红书笔记、社群团购或门店海报。初稿由本地规则生成。</p>
    <div class="row">${btn('tab','重新选品','outline','data-id="0"')+btn('create',i('spark')+'生成营销初稿','primary')}</div></div></section>`;
  const editable=d.status==='editing';
  const field=(k,label,limit,lines)=>`<label class="field"><span class="line">${label}<small id="n-${k}">${d[k].length}/${limit}</small></span>
    ${lines?`<textarea rows="${lines}"`:'<input type="text"'} data-field="${k}" maxlength="${limit}" ${editable?'':'readonly'}
      ${lines?'>'+e(d[k])+'</textarea>':'value="'+e(d[k])+'">'} </label>`;
  return pagehead('营销创作 '+tag(status[d.status],editable?'orange':'green'),`${d.demo?'合成示例':'本地导入'} · ${d.date} 选品快照 · 本地规则组稿`,
      btn('tab','返回选品','outline','data-id="0"')+(editable?btn('regenerate',i('reset',16)+'调整品牌与渠道','outline'):''))
    +`<div class="studio">
    <section class="panel writing">
      <div class="summary">${pic(productImg(d.product),d.product.name)}<div><b>${e(d.product.name)}${d.pair?' ＋ '+e(d.pair.name):''}</b><small>${e(d.brand.name)} · ${d.brand.tone} · ${d.channel}</small></div>
        <span class="spacer"></span>${tag(d.product.action)}</div>
      ${d.note?'<p class="feedback">'+(d.status==='approved'?'审稿意见':'退回意见')+'　'+e(d.note)+'</p>':''}
      ${field('title','标题',20)+field('sub','海报卖点',32)+field('body','渠道正文',400,6)+field('closing','行动引导',16)}
      <div id="check">${compliance(d)}</div>
      <div id="decisions">${decisions(d)}</div>
    </section>
    <section class="panel artwork">
      <div class="line"><h2>海报预览</h2><small>${d.channel} · 1080 × ${[1440,1080,1620][M.channels.indexOf(d.channel)]} px</small></div>
      <div class="canvasbox"><canvas id="poster" aria-label="实时海报预览"></canvas></div>
      <div class="line"><small>${d.image?.startsWith('tile')?'AI 合成配图':d.image?'本地授权素材':'未设置配图'} · 居中裁切</small>
      ${editable?btn('chooseImage',i('photo',16)+'更换配图','link'):''}</div>
      <p class="minor">海报采用标题、卖点和行动引导。文案文件包含标题、正文和行动引导。</p>
      ${d.status==='approved'?exportsBar():'<div class="locked">'+i('history')+'人工审稿通过后可导出 PNG 和 TXT</div>'}
    </section></div>`;
}
function decisions(d){
  return d.status==='editing'?btn('submit',i('history')+'提交审稿','primary large',M.check(d).length?'disabled':''):
    d.status==='pending'?btn('review',i('history')+'开始人工审稿','primary large'):
    btn('duplicate','复制为新草稿','outline large');
}
function exportsBar(id=''){
  return `<div class="export">${btn('png',i('download',16)+'海报 PNG','primary',`data-record="${id}"`)+btn('txt',i('download',16)+'文案 TXT','outline',`data-record="${id}"`)+btn('copy',i('copy',16)+'复制','outline',`data-record="${id}"`)}</div>`;
}
function paint(){
  const prev=$('#poster');
  if(!prev)return;
  // A fresh node ensures an older image decode cannot paint over a more recent edit.
  const next=prev.cloneNode(false);prev.replaceWith(next);
  UI.poster(next,state.draft,state.assets).catch(()=>notify('配图无法读取，请重新选择'));
}
function showBrandRules(){
  const b=state.draft.brand;
  openModal(b.name+' · 稿件规范快照',`<div class="inset">${info('语气',b.tone)+info('正文必含',e(b.phrase))+info('品牌禁用词',e(b.bans)||'无')}</div>
    <h3>通用限制词</h3><p>${e(M.restrictions.join('、'))}</p><p>匹配时会统一大小写、全角字符，并忽略空格和常见标点。此处为演示规则，无法自动验证商品事实、图片内容、促销资质或法规合规性。</p>`);
}
function reviewModal(){
  const d=state.draft;
  openModal('人工审稿 · '+d.channel,`<div class="review-grid">
    <div><canvas id="reviewPoster" aria-label="待审海报"></canvas></div>
    <div><h3>${e(d.title)}</h3><p class="pre">${e(d.body)}</p><b>${e(d.closing)}</b>
    <p>${e(d.brand.name)} · ${d.demo?'合成示例':'本地导入'} · ${d.date}<br>${e(d.product.name)} · ¥${M.money(d.product.price)}/斤 · ${e(d.product.origin)}<br>上市 ${d.product.start}　下市 ${d.product.end}</p></div></div>
    <label class="field">审稿意见（退回必填）<textarea id="note" maxlength="180" rows="2" placeholder="例如：第二段去掉未经核实的配送承诺"></textarea></label>
    <label class="tick"><input type="checkbox" id="confirmed">我已核对价格、库存、时令、品牌用语、图片授权及文案事实。示例仅用于演示。</label>`,
    btn('return','退回修改','outline')+btn('approve','确认通过并归档','primary'),true);
  UI.poster($('#reviewPoster'),d,state.assets);
}
function decision(act){
  const d=state.draft;
  const note=$('#note')?.value||'';
  const result=M.review(d,act,note,$('#confirmed')?.checked||false);
  
  if(act!=='submit') state.history.unshift({time:Date.now(),draft:result});
  state.draft=result;
  save();
  dialog.close();render(1);notify({approve:'已通过审稿，可以导出图文',return:'已退回，可继续精修',submit:'已提交，待人工审稿'}[act]);
}
function library(){
  const b=state.brands[libraryBrand];
  return pagehead('品牌素材库','三套可编辑的示例规范。修改后对新生成的稿件生效。',btn('addImage',i('upload')+'导入素材','primary'))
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
  return [...own,...tiles].map(a=>{
    const image=pic(a.id,a.name,state.assets,'assetimg');
    const content=`${image}<div class="caption"><b>${e(a.name)}</b><small>${e(a.meta||(a.brand===-1?'共享':'品牌专用')+' · 已确认授权')}</small></div>`;
    return btn(choose?'image':'viewImage',content,'asset '+(choose&&state.draft.image===a.id?'chosen':''),`data-key="${a.id}"`);
  }).join('');
}
function chooseImage(){
  openModal('更换海报配图',`<div class="line"><b>${e(state.draft.brand.name)}</b>${btn('addHere',i('upload',16)+'导入素材','link')}</div>
    <p>仅显示此品牌与共享素材。AI 合成配图用于示意，请核对与商品是否匹配。</p>
    <div class="gallery choose">${gallery(state.draft.brandIndex,true)}</div>`,'',true);
}
function viewImage(id){
  const a=state.assets.find(a=>a.id===id);
  const used=state.draft?.image===id||state.history.some(h=>h.draft.image===id);
  openModal(a?.name||M.sampleProducts()[Number(id.slice(4))].name,`${pic(id,'素材预览',state.assets,'cover')}<p>${a?'本地导入 · 已由导入人确认使用授权。':'本地共享 · AI 合成示意图，非实物照片。'}${used?' 当前稿件或归档有引用。':''}</p>`,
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
  state.brands[libraryBrand]=b;dialog.close();save();render();
}
function addImage(here=false){
  upload=null;
  openModal('导入本地素材',`<label class="field">JPG / PNG / WebP · 6 MB 以内<input type="file" accept="image/png,image/jpeg,image/webp" id="imagefile"></label>
    <div id="imagePreview"></div>
    <label class="field">素材名称<input id="aname" maxlength="24" placeholder="例如：草莓门店实拍"></label>
    <label class="field">可用品牌<select id="abrand">${here?`<option value="${state.draft.brandIndex}">${e(state.draft.brand.name)}</option>`:options(state.brands.map(b=>b.name),libraryBrand)}<option value="-1">全部品牌共享</option></select></label>
    <label class="tick"><input type="checkbox" id="rights">我已确认该图片的使用授权和适用品牌</label>
    <p>仅保留本地压缩副本，最长边 1280 像素。请另行保存原始文件。</p>`,btn('close','取消','outline')+btn(here?'saveHere':'saveImage',here?'保存并使用':'保存到素材库','primary'));
}
function saveImage(here){
  if(!upload||!$('#aname').value.trim())throw Error('请先选择有效图片并填写名称');
  if(!$('#rights').checked)throw Error('请先确认图片授权');
  const a={id:'img'+Date.now(),url:upload,name:$('#aname').value.trim(),brand:+$('#abrand').value};
  const prev=state.draft?.image;
  state.assets.unshift(a);if(here)state.draft.image=a.id;
  try{save(true);}catch(err){state.assets.shift();if(here)state.draft.image=prev;save();throw err;}
  if(!here&&a.brand>=0)libraryBrand=a.brand;
  upload=null;dialog.close();render();notify(stored?'素材已保存在此浏览器':'图片仅本次有效，请在退出前导出');
}


function historyView(){
  const pending=state.draft?.status==='pending';
  const recordRow=(d,j,time)=>`<div class="record">
    ${pic(d.image,d.product.name,state.assets)}
    <div><b>${e(d.title)}</b><small>${e(d.brand.name)} · ${d.channel} · ${d.demo?'合成示例':'本地导入'}</small></div>
    <span class="spacer"></span><small>${time?new Date(time).toLocaleString('zh-CN',{hour12:false}):'当前稿件'}</small>
    ${tag(j===-1?'待审稿':d.status==='approved'?'已通过':'已退回',d.status==='approved'?'green':'orange')}
    ${btn(j===-1?'review':'record',j===-1?'去审稿':'查看记录',j===-1?'primary':'outline',`data-id="${j}"`)}</div>`;
  return pagehead('审稿记录','本机工作台的审稿快照，保留退回意见与已通过的图文。')+
    `<section class="panel records">${pending?recordRow(state.draft,-1):''}${state.history.map((r,j)=>recordRow(r.draft,j,r.time)).join('')}
      ${!pending&&!state.history.length?`<div class="empty">${i('history',36)}还没有审稿记录${btn('tab','前往营销创作','primary','data-id="1"')}</div>`:''}</section>`;
}
function showRecord(j){
  const d=state.history[j].draft;
  openModal(d.status==='approved'?'已通过 · 图文归档':'已退回 · 稿件快照',`<div class="review-grid"><div><canvas id="archivePoster" aria-label="归档海报"></canvas></div>
    <div><h3>${e(d.title)}</h3><p class="pre">${e(d.body)}</p><b>${e(d.closing)}</b>
    <p>${e(d.brand.name)} · ${d.channel} · ${d.date}<br>${d.demo?'合成示例':'本地导入'} · ${e(d.product.name)}</p></div></div>
    <div class="inset">审稿意见　${e(d.note||'通过，无补充意见')}</div>`,d.status==='approved'?exportsBar(j):btn('close','关闭','outline'),true);
  UI.poster($('#archivePoster'),d,state.assets);
}
function download(blob,name){
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'-');
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),6000);
}
async function output(type,index){
  const d=index===''?state.draft:state.history[+index].draft;
  const text=M.copyText(d);
  const stem=d.brand.name+'-'+d.product.name+'-'+d.channel+'-'+d.date;
  if(type==='copy'){
    try{await navigator.clipboard.writeText(text);if(dialog.open)dialog.close();notify('文案已复制');}
    catch{openModal('请手动复制文案',`<textarea id="manual" readonly rows="12">${e(text)}</textarea>`);$('#manual').select();}
  } else if(type==='txt') download(new Blob(['\ufeff',text],{type:'text/plain;charset=UTF-8'}),stem+'.txt');
  else {
    const canvas=document.createElement('canvas');canvas.hidden=true;
    document.body.append(canvas);
    try{
      await UI.poster(canvas,d,state.assets);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw Error('海报生成失败，请更换配图重试');
      download(blob,stem+'.png');
    }finally{canvas.remove();}
  }
}
function help(){
  openModal('使用指南',`<h3>从选品到图文归档</h3>
    <p>1. 在选品看板切换分析日，或导入脱敏的 CSV。示例基准日是 2026 年 12 月 15 日，与设备日期无关。</p>
    <p>2. 点击任一商品，查看评分、舆情原句与时令依据。加入一款搭配后，两款商品一起进入文案。</p>
    <p>3. 选择品牌和渠道，生成初稿。可在品牌素材库维护规范，也可在创作页添加有授权的配图。</p>
    <p>4. 编辑标题、卖点、正文和行动引导。处理限制词后提交审稿，人工核对通过后导出 PNG 海报和 TXT 文案，或退回修改。</p>
    <div class="inset"><b>本地运行说明</b><p>数据、图片及稿件仅存在当前浏览器及访问地址。使用本地词表、加权评分和中文模板，无在线抓取，不调用云端模型，也不自动发布。初始品牌、行情、评论和配图均为合成示例。换浏览器、清空站点数据或重置示例会使存档不可用，请及时导出。</p></div>`,
    btn('reset','重置示例','outline')+btn('rules','查看评分规则','primary'));
}
async function handle(b){
  const {act,key:target,record}=b.dataset,id=+b.dataset.id;
  switch(act){
    case 'tab':render(id);break;
    case 'close':dialog.close();break;
    case 'help':help();break;
    case 'reset':confirmBox('重置为合成示例','将移除此工作台的导入商品、图片、品牌修改、草稿与审稿记录。此操作无法撤销。','doReset','确认重置');break;
    case 'doReset':
      state=defaultState();invalid=false;libraryBrand=0;resetBoard();save();dialog.close();render(0);if(!stored)invalid=true;notify(stored?'已恢复合成示例':'浏览器存储不可用，仅本次有效');break;
    case 'filter':filter=id;query='';refreshFilters();break;
    case 'clear':filter=0;query='';refreshFilters();break;
    case 'sort':
      dir=sortBy===target?-dir:-1;sortBy=target;updateList();break;
    case 'select':selectProduct(id);break;
    case 'rules':rules();break;
    case 'evidence':evidence();break;
    case 'choosePair':choosePair();break;
    case 'pair':
      state.pair=state.pair===id?null:id;
      dialog.close();save();$('#detail').innerHTML=detail();notify(pair()?'组合将写入营销正文':'已取消搭配');break;
    case 'import':importData();break;
    case 'template':download(new Blob(['\ufeff',M.template()],{type:'text/csv;charset=utf-8'}),'永联鲜选-合成行情模板.csv');break;
    case 'fill':resetPreview();$('#csvtext').value=M.template();$('#example').checked=true;break;
    case 'preview':parsePreview();break;
    case 'confirmImport':applyImport();break;
    case 'create':createDialog();break;
    case 'regenerate':createDialog(true);break;
    case 'generate':generate();break;
    case 'chooseImage':chooseImage();break;
    case 'image':state.draft.image=target;save();dialog.close();render();break;
    case 'viewImage':viewImage(target);break;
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
    case 'duplicate':state.draft={...state.draft,status:'editing',note:''};save();render();break;
    case 'txt':case 'copy':case 'png':await output(act,record);break;
    case 'record':showRecord(id);break;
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
  const x=ev.target;
  if(x.id==='query'){query=x.value;updateList();}
  if(x.id==='csvtext')resetPreview();
  if(x.dataset.field&&state.draft?.status==='editing'){
    const k=x.dataset.field;state.draft[k]=x.value;save();
    $('#n-'+k).textContent=x.value.length+'/'+x.maxLength;
    $('#check').innerHTML=compliance(state.draft);
    $('#decisions').innerHTML=decisions(state.draft);
    if(k!=='body')paint();
  }
});
document.addEventListener('change',async ev=>{
  const x=ev.target;
  try{
    switch(x.id){
      case 'date':
        try{M.day(x.value);}catch(err){x.value=state.date;throw err;}
        state.date=x.value;resetBoard();save();render();notify('已按分析日重算，历史稿件保留原快照');break;
      case 'otherfilter':filter=+x.value;query='';refreshFilters();break;
      case 'chooseBrand':form.brand=+x.value;$('#genRules').innerHTML=generationRules();break;
      case 'chooseChannel':form.channel=+x.value;$('#genRules').innerHTML=generationRules();break;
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
  state=loadState();save();if(!stored)invalid=true;render(0);
})();

