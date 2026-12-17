(() => {
'use strict';
const C = Community;
const R = CommunityReply;
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {
  alertTime:'M20.8 10a9 9 0 1 0-2.2 8M12 7v5l3 2m5-1v4m0 3v.3',
  forward:'M4 12a8 8 0 1 0 2-5.4L3 10m0-6v6h6M12 8v4l3 2',
  flag:'M5 21V4c5-4 8 4 15 0v10c-7 4-10-4-15 0',
  patrol:'M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3M9 2h6v5H9zM8 14l3 3 5-6',
  school:'M2 9l10-6 10 6-10 6zM6 12v6q6 5 12 0v-6M22 9v7',
  chart:'M3 3v18h18M8 16v-5m5 5V5m5 11V8',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  settings:'M4 6h6m4 0h6M4 18h10m4 0h2M4 12h2m4 0h10M14 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  plus:'M12 5v14M5 12h14', download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  arrow:'M9 5l7 7-7 7', prev:'M15 5l-7 7 7 7', down:'m5 9 7 7 7-7',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  expand:'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',
  close:'m6 6 12 12M6 18 18 6',
  search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5',
  car:'M4 10l2-6h12l2 6m-16 0h16l2 3v5H2v-5zM5 14h2m10 0h2M4 18v2m16-2v2',
  box:'m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5v4',
  ad:'M4 10h4l12-5v14L8 14H4a2 2 0 0 1 0-4M8 10v4m-3 0 2 6h4l-2-6',
  shield:'m12 2 8 3v7q0 6-8 10-8-4-8-10V5zM12 8v4m0 3v.1',
  calendar:'M3 6h18v15H3zM7 3v6m10-6v6M3 12h18',
  bell:'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21q2 2 4 0',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6m0-10v.1',
  check:'m4 12 5 5L20 6', file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6',
  spark:'M10 4q1 9 9 9-8 1-9 9-1-8-9-9 8 0 9-9M19 2v6m-3-3h6',
  user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2q0-5 8-5t8 5v2',
};
const icon = (name, size=18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const button = (act, label, glyph='', cls='btn', val='', title='') => `<button type="button" class="${cls}" data-act="${act}" data-val="${h(val)}" ${title ? `title="${h(title)}" aria-label="${h(title)}"` : ''}>${glyph ? icon(glyph) : ''}${label}</button>`;
const options = (list, current='') => list.map(x => `<option ${x===current?'selected':''}>${h(x)}</option>`).join('');
const choose = (name, list, current='', placeholder='') => `<select required name="${name}">${placeholder?`<option value="">${placeholder}</option>`:''}${options(list,current)}</select>`;
const label = (text, html, cls='') => `<label class="field ${cls}"><span>${text}</span>${html}</label>`;
const input = (name, value='', type='text', extra='') => `<input required type="${type}" name="${name}" value="${h(value)}" ${extra}>`;
const notes = (ph, value='') => `<textarea required name="note" maxlength="200" rows="3" placeholder="${ph}">${h(value)}</textarea>`;
const agree = text => `<label class="agree"><input required name="confirm" type="checkbox">${text}</label>`;
const dt = n => C.fmt(n).replace(' ','T');
const dateOf = n => C.fmt(n).slice(0,10);
const hhmm = n => C.fmt(n).slice(-5);
const short = n => C.fmt(n).slice(5);
const hours = n => (n/60).toFixed(1).replace(/\.0$/, '');
const badge = (text, cls) => `<span class="badge ${cls}">${h(text)}</span>`;
const timeHint = () => `<p class="hint">${icon('clock',15)} 演示时间 ${C.fmt(db.now)}，可手动推进。</p>`;
const kv = pairs => `<dl>${pairs.map(([k,v]) => `<div><dt>${k}</dt><dd>${h(v)}</dd></div>`).join('')}</dl>`;
const timeline = logs => `<h3>处理记录</h3><ol class="timeline">${logs.slice().reverse().map(l=>`<li><b>${h([l.action,l.issue,l.result,l.site?'已到场':''].filter(Boolean).join(' · '))}</b><time>${short(l.at)}</time><p>${h(l.text)}</p></li>`).join('')}</ol>`;
const pages = [['巡查处置','patrol'], ['校园在岗','school'], ['工单分析','chart']];
const dialog = $('#dialog');
const copyKey=C.KEY+':handover';
let isolated=false;
let db, persisted, memoryOnly = false, page = 0, day, pageNo = 1, filter, toastTimer;
let activeTicket=null;
const pageSize = 8;
const views=new Map();
// 只在当前工作台记住各页的筛选与翻页。派生清单始终从当前演示时刻重算。
function rememberPage() {
  views.set(page,{filter:{...filter},pageNo,day,today:dateOf(db.now),scroll:window.scrollY});
}
function switchPage(n) {
  clearToast();
  if (n===page) { window.scrollTo(0,0); return; }
  rememberPage();
  page=n;
  const saved=views.get(page);
  day=saved && saved.day!==saved.today?saved.day:dateOf(db.now);
  if (saved) { filter={...saved.filter}; pageNo=saved.pageNo; }
  else resetFilters();
  render();
  window.scrollTo(0,saved?.scroll||0);
  document.querySelector('nav [aria-current]')?.focus({preventScroll:true});
}
function warning(text) {
  $('#warning').textContent = text;
  $('#warning').hidden = !text;
}
function init() {
  views.clear();
  memoryOnly=false;
  isolated=false;
  warning('');
  let snapshot;
  try { snapshot=sessionStorage.getItem(copyKey); } catch { /* 可继续尝试本机台账 */ }
  try {
    if (snapshot!=null) {
      db=CommunityArchive.decode(snapshot);
      persisted=snapshot;
      isolated=true;
      warning('交班副本 · 仅存本标签页。关闭前请在数据管理中导出 JSON。');
    } else if ((persisted=localStorage.getItem(C.KEY))!==null) {
      db=CommunityArchive.decode(persisted);
    } else {
      db = C.seed();
      persisted = JSON.stringify(db);
      localStorage.setItem(C.KEY, persisted);
    }
  } catch {
    memoryOnly = true;
    db = C.seed();
    warning(snapshot!=null?'交班副本异常，原始存储未覆盖。当前为临时示例，请另开标签页核对。':'本机存储不可用或数据异常，暂用内存演示。请在关闭页面前导出。');
  }
  day = dateOf(db.now);
}
function mutate(run) {
  const copy = JSON.parse(JSON.stringify(db));
  const result = run(copy);
  if (!memoryOnly) {
    const next = JSON.stringify(copy);
    try {
      const storage=isolated?sessionStorage:localStorage, key=isolated?copyKey:C.KEY;
      if (storage.getItem(key) !== persisted) throw Error('conflict');
      storage.setItem(key, next);
    } catch (e) {
      throw Error(e.message==='conflict' ? '数据已在其他页面变更，请刷新后再操作。' : '本机存储空间不足或受限，未保存，请减少导入量或导出备份。');
    }
    persisted = next;
  }
  db = copy;
  return result;
}
// 同浏览器的其他标签页可能先录入。读取最新存档时不替换正在编辑的表单。
function readLatest() {
  if (isolated || memoryOnly) return true;
  try {
    const raw=localStorage.getItem(C.KEY);
    if (raw===persisted) return true;
    if (dialog.open && activeTicket && raw) {
      const next=CommunityArchive.decode(raw);
      if (next.now>db.now && JSON.stringify({...db,now:next.now})===JSON.stringify(next)) {
        const from=db.now;
        db=next;
        persisted=raw;
        day=dateOf(db.now);
        redrawClock(from);
        return true;
      }
    }
    if (dialog.open) {
      showError('其他标签页已更新。请保留输入，关闭弹窗后核对最新记录再操作。');
      return false;
    }
    const next=CommunityArchive.decode(raw);
    if (day===dateOf(db.now)) day=dateOf(next.now);
    db=next;
    persisted=raw;
    warning('');
    render();
    toast('已读取其他标签页保存的最新记录');
    return true;
  } catch {
    warning('无法读取最新存档，当前显示上次读取的记录。请核查本机数据。');
    return false;
  }
}
function resetFilters() {
  filter = {q:'', state:'', type:'', area:'', focus:'', scope:null, name:'', review:''};
  pageNo = 1;
}
function clearToast() {
  clearTimeout(toastTimer);
  $('#toast').classList.remove('show');
}
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2800);
}
function modal(title, body, submit='', onSave=null, size='') {
  clearToast();
  activeTicket?.stop();
  activeTicket=null;
  dialog.className = size;
  dialog.innerHTML = `<form><div class="modal-head"><h2 id="modal-title">${title}</h2>${button('close','','close','square','','关闭')}</div>
    <div class="modal-content">${body}</div>
    <p class="error" hidden role="alert"></p>
    ${submit ? `<div class="modal-foot">${button('close','取消')}<button class="btn primary">${submit}</button></div>` : ''}</form>`;
  const form = dialog.querySelector('form');
  form.onsubmit = e => {
    e.preventDefault();
    if (!onSave || !dialog.open || !form.isConnected) return;
    const data = Object.fromEntries(new FormData(form));
    data.confirm = data.confirm === 'on';
    try { onSave(data); } catch (err) { showError(err.message); }
  };
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector('.modal-content').scrollTop = 0;
  return form;
}
function showError(message='') {
  const out = dialog.querySelector('.error');
  out.textContent = message;
  out.hidden = !message;
}
function done(message, clear=true) {
  dialog.close();
  if (clear) resetFilters();
  render();
  if (message) toast(message);
}
// 换阶段会使原单离开筛选范围。先留下能继续查看的回执，不扩大筛选范围。
function savedCase(x, message) {
  const nearList = $('#ledger').getBoundingClientRect().top<innerHeight*.48;
  const current = x.state==='关联上报'?C.byId(db.cases,x.link.id):x;
  const next = ['查看指派','查看整改','查看复查','查看归档'][C.stages.indexOf(current.state)];
  done('',false);
  const before = nearList?$('#table'):$('.overview');
  before.insertAdjacentHTML('beforebegin',`<section id="saved-case" class="saved-case" aria-label="刚刚保存的工单">
    <div role="status">${icon('check',17)}<span>${h(message)}</span></div>
    ${button('follow',next+icon('arrow',14),'','link',current.id,next+' · '+current.id)}
    ${button('dismiss-case','','close','square','','收起保存结果')}
  </section>`);
  const strip=$('#saved-case');
  const trigger=strip.querySelector('[data-act=follow]');
  trigger.focus({preventScroll:true});
  const bounds=strip.getBoundingClientRect();
  if (bounds.top<(innerWidth<=560?68:0) || bounds.bottom>innerHeight) strip.scrollIntoView({block:'nearest'});
  changedTime($('tr[data-act=case][data-val="'+current.id+'"]'));
}
function download(name, data, type='text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([data], {type}));
  const a = document.createElement('a');
  a.href = url;
  a.download = '永联社区_' + (isolated?'交班副本_':'') + name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportRows(name, rows) {
  if (rows.length < 2) return toast('当前没有可导出的记录');
  download(name+'_'+dateOf(db.now)+'.csv',C.csv(rows));
  toast(`已生成 ${rows.length-1} 行 CSV`);
}
function toolbar() {
  $('#main').dataset.page=String(page);
  document.title = '永联社区 · ' + pages[page][0];
  const alarms = db.shifts.filter(x=>C.shiftInfo(x,db.now).alarm).length;
  $('nav').innerHTML = pages.map(([name,i],n)=> `<button data-act="page" data-val="${n}" ${n===page?'aria-current="page"':''}>${icon(i,19)}${name}${n===1 && alarms?`<span class="nav-count" title="全部日期待核实班次" aria-label="待核实 ${alarms} 个班次">${alarms}</span>`:''}</button>`).join('');
  $('#clock').innerHTML = icon('clock',17) + `<span>演示时钟</span><b>${hhmm(db.now)}</b>${icon('down',13)}`;
  $('#clock').title = '推进演示时间 · ' + C.fmt(db.now);
  $('#clock').setAttribute('aria-label',$('#clock').title);
  const date=$('.page-title .date');
  if (date) date.textContent=calendarTitle();
  $('#manage').innerHTML = icon('settings',21);
}
function calendarTitle() {
  const week='日一二三四五六'[new Date(db.now*60000).getUTCDay()];
  return dateOf(db.now).replace('-','年').replace('-','月')+'日　星期'+week;
}
function render() {
  toolbar();
  const title = ['社区巡查','校园在岗','工单分析'][page];
  const actions = [
    button('cases-export','导出台账','download') + button('report','现场上报','plus','btn primary'),
    button('shift-export','导出记录','download') + button('schedule','新增排班','plus','btn primary'),
    button('analysis-export','导出分析','download') + button('import','导入工单','upload','btn primary')
  ][page];
  $('#main').innerHTML = `<div class="page-title"><div><h1>${title}</h1><span class="date">${calendarTitle()}</span></div><div class="row">${actions}</div></div>${[patrolPage,schoolPage,analysisPage][page]()}`;
  if (page !== 1) renderTable();
}
function search(ph) {
  return `<label class="search">${icon('search',17)}<input type="search" aria-label="${ph}" placeholder="${ph}" value="${h(filter.q)}"></label>`;
}
function dropdown(key, list, all) {
  return `<select aria-label="${all}" data-filter="${key}"><option value="">${all}</option>${options(list,filter[key])}</select>`;
}
function tableWrap(title, tools) {
  return `<section class="panel ledger" id="ledger"><div class="bar"><h2>${title} <small id="count"></small></h2><div class="row filters">${tools}</div></div>
    <div id="table"></div></section>`;
}
function matches(x, keys) {
  const q = filter.q.trim().toLowerCase();
  return !q || keys.some(k => String(x[k]).toLowerCase().includes(q));
}
function matchedCases() {
  const keys=['id','spot','area','text','team','type','source','reporter'];
  return C.caseRows(db).filter(x => (!filter.area || x.area===filter.area)
    && (!filter.type || x.type===filter.type)
    && (matches(x,keys) || x.reports.some(r=>matches(r,keys)) ||
      (x.state!=='已归档' && matches({owner:C.receiver(x)},['owner']))));
}
function caseList(scope=matchedCases()) {
  return scope.filter(x=>(!filter.state || x.state===filter.state || (filter.state==='未归档' && x.state!=='已归档'))
    && (!filter.focus || C.overdue(x,db.now)));
}
function orderSelection() {
  const analysis=C.analyze(db), scope=filter.scope;
  let ids;
  if (scope?.kind==='stuck') ids=new Set(analysis.stuck);
  if (scope?.kind==='node') {
    const stage=analysis.flow.find(s=>s.node===scope.node);
    ids=new Set(scope.stuck?stage?.stuck:stage?.ids);
  }
  if (scope?.kind==='batch') ids=new Set(db.orders.filter(x=>x.batch===scope.batch).map(x=>x.id));
  if (scope?.kind==='group') ids=new Set(analysis.repeats.find(x=>x.point===scope.point && x.type===scope.type)?.ids);
  const rows=db.orders.filter(x => (!ids || ids.has(x.id)) && (!filter.state || x.node===filter.state)
    && matches(x,['id','point','type','text','node','name']));
  return C.reviewSelection(rows,analysis.comparisons,filter.review);
}
function reviewFilters({scopes,uncertain}) {
  const total=scopes.slice(1).reduce((sum,s)=>sum+s.count,0);
  return `<div class="review-filters" role="group" aria-label="筛选当前范围的复核结果">
    <div>${scopes.map(s=>`<button type="button" data-act="review-filter" data-val="${s.key}"
      aria-pressed="${filter.review===s.key}">${s.label} <b>${s.count}</b></button>`).join('')}</div>
    <span>当前范围内有 ${total} 张同点同类后续单${uncertain?'，待核含 '+uncertain+' 张信息不足':''}。首条对照只计入全部。</span>
  </div>`;
}
function renderTable() {
  const cases = page===0;
  const selection=cases?matchedCases():orderSelection();
  const list = cases ? caseList(selection) : selection.list;
  if (cases) {
    const {counts,total}=C.stats(selection,db.now);
    const numbers=[total,...counts,total-counts[3]];
    document.querySelectorAll('.case-stages button').forEach((el,i)=>{
      el.querySelector('b').textContent=numbers[i];
      el.setAttribute('aria-pressed',String(!filter.focus && el.dataset.val===filter.state));
    });
  }
  const cols = cases ? ['事件内容','巡查点位','最早发现','接手岗位','整改时限','处置状态','操作'] :
    ['工单号','点位与问题','受理时间','当前节点','节点停留','来源行','操作'];
  const end = Math.max(1,Math.ceil(list.length/pageSize));
  pageNo = Math.max(1,Math.min(end,pageNo));
  const start = (pageNo-1)*pageSize;
  $('#count').textContent = list.length;
  const tag = filter.area || filter.focus || filter.name;
  const rows = list.slice(start,start+pageSize).map(x => {
    const cells = cases ? caseCells(x) : orderCells(x,selection.results.get(x.id));
    return `<tr data-act="${cases?'case':'order'}" data-val="${h(x.id)}">${cells.map((c,i) => `<td data-label="${cols[i]}">${c}</td>`).join('')}</tr>`;
  }).join('');
  $('#table').innerHTML = `${tag ? `<div class="filter-tag">${button('clear',h(tag)+icon('close',14),'','chip')}<span>已按条件筛选</span></div>` : ''}
    ${cases?'':reviewFilters(selection)}
    ${rows ? `<div class="scroll"><table><thead><tr>${cols.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    <div class="pager"><span>共 ${list.length} 条</span><button data-act="back" aria-label="上一页" ${pageNo===1?'disabled':''}>${icon('prev',15)}</button>${pageNo} / ${end}<button data-act="next" aria-label="下一页" ${pageNo===end?'disabled':''}>${icon('arrow',15)}</button></div>` : `<div class="empty">没有匹配的记录 ${button('clear','清空筛选','','link')}</div>`}`;
}
const tones = ['amber','blue','purple','green'];
function mapHTML(expanded=false) {
  const work = C.caseRows(db);
  const pins = C.places.map((area,i) => {
    const list = work.filter(x=>x.area===area && x.state!=='已归档');
    const late = list.filter(x=>C.overdue(x,db.now)).length;
    return `<button type="button" class="pin p${i} ${late?'late':''} ${filter.area===area?'selected':''}" data-act="area" data-val="${area}" aria-label="${area}，${list.length} 条待办${late?'，其中逾期 '+late+' 条':''}" aria-pressed="${filter.area===area}">
      <span>${area}</span><b>${list.length}</b>${late?'<i aria-hidden="true">!</i>':''}</button>`;
  }).join('');
  return `<div class="map">${expanded?'':`<div class="map-caption">${icon('map',17)}巡查点位</div>${button('expand','','expand','square expand','','放大点位图')}`}
    ${pins}<div class="legend"><span></span>未归档<span></span>含逾期</div><small>点位示意图</small></div>`;
}
const friendlyDate = (when,now=db.now)=>dateOf(when)===dateOf(now)?hhmm(when):short(when);
function deadlineText(delta, full=false) {
  const n=Math.abs(delta);
  const span=full?n+' 分钟':duration(n);
  return delta===0?'刚到期':(delta<0?'逾期 ':'剩余 ')+span;
}
function deadlineQueue() {
  const rows=C.caseRows(db).filter(x=>x.state==='整改中')
    .sort((a,b)=>a.due-b.due||a.at-b.at);
  const late=rows.filter(x=>C.overdue(x,db.now)).length;
  return `<section class="deadlines" aria-label="当前整改时限">
    <div class="section-title">
      <h2>整改时限 <small>${rows.length}</small></h2>
      ${late?button('late','逾期 '+late+' 单 '+icon('arrow',14),'','late-link'):'<span>暂无逾期</span>'}
    </div>
    <div class="time-list" id="time-list">${rows.map(x=>{
      const t=C.deadlineInfo(x,db.now);
      return `<button type="button" class="time-row" data-act="track" data-val="${x.id}" data-phase="${t.phase}">
        <span class="time-symbol">${icon(t.delta<0?'alertTime':'clock',19)}</span>
        <span class="time-where"><b>${h(x.area)}<em>·</em>${h(x.spot)}</b><small>${x.id}　${h(C.receiver(x))}</small></span>
        <span class="time-value"><b>${deadlineText(t.delta)}</b><small>${friendlyDate(x.due)} 截止</small></span>
        ${icon('arrow',15)}
      </button>`;
    }).join('') || `<div class="quiet">${icon('check',24)}<b>暂无整改中的工单</b>${button('stage','查看待复查','','link','待复查')}</div>`}</div>
    ${rows.length>3?`<button type="button" class="more-deadlines" data-act="more-deadlines" aria-expanded="false" aria-controls="time-list" data-total="${rows.length}">展开全部 ${rows.length} 单 ${icon('down',14)}</button>`:''}
  </section>`;
}
function patrolPage() {
  const stages=['全部',...C.stages,'未归档'];
  const stageList=stages.map((s,i)=>`<button type="button" data-act="stage" data-val="${i?s:''}">${s}<b></b></button>`).join('');
  return `${replyStrip()}<div class="overview">${mapHTML()}${deadlineQueue()}</div>
    <section class="panel ledger patrol-ledger" id="ledger">
      <div class="bar">
        <h2>巡查台账 <small id="count"></small></h2>
        <div class="row filters">${search('搜索编号、点位或问题')}${dropdown('type',[...C.categories,C.normal],'全部分类')}
        ${button('patrol-review','巡查复盘','chart','link')}</div>
      </div>
      <div class="case-stages" role="group" aria-label="按当前点位、分类和搜索范围筛选处置状态">${stageList}</div>
      <div id="table"></div>
    </section>`;
}
function caseCells(x) {
  const i = [...C.categories,C.normal].indexOf(x.type), n = C.stages.indexOf(x.state);
  const timing=C.deadlineInfo(x,db.now);
  const recent=x.log.findLast(l=>l.action==='提交整改'||l.action==='复查归档'||l.action==='确认归档');
  const deadline=timing?`<b class="due-text" data-phase="${timing.phase}">${deadlineText(timing.delta)}</b><small>${friendlyDate(x.due)} 截止</small>`:
    n===0?'待指派后设置':`<span>${n===2?'已反馈':'已归档'}</span><small>${recent?short(recent.at):''}</small>`;
  const owner=n===3?x.team?x.team+'（已办结）':'无需整改':C.receiver(x);
  return [`<div class="subject"><span class="avatar">${icon(['box','ad','car','shield','patrol','check'][i],21)}</span><div><b>${h(x.text)}</b><small>${x.id} <em>·</em> ${x.type}</small>${x.reports.length?`<small class="case-link">含 ${x.reports.length} 份随单上报</small>`:''}${x.link?`<small class="case-link">复发 · ${x.link.id}</small>`:''}</div></div>`,
    `<b>${x.area}</b><small>${h(x.spot)}</small>`, short(x.first.at)+(x.first.id!==x.id?`<small>随单 ${x.first.id}</small>`:''), h(owner),
    deadline, badge(x.state,tones[n]), button('case',['指派','整改反馈','复查','详情'][n]+icon('arrow',14),'','link',x.id)];
}
function duration(m) {
  return (m>=60?Math.floor(m/60)+'小时':'')+(m%60?m%60+'分':'');
}
function draft(value) {
  const draftKey = (isolated?copyKey:C.KEY)+':report-draft';
  try {
    if (value===null) sessionStorage.removeItem(draftKey);
    else if (value) sessionStorage.setItem(draftKey,JSON.stringify(value));
    else return JSON.parse(sessionStorage.getItem(draftKey));
  } catch { return null; }
  return true;
}
function saveReport(f) {
  const row = mutate(d=>C.report(d,f));
  draft(null);
  // 新建或复发会产生新编号，沿用原来的上报后回到全台账行为。
  resetFilters();
  savedCase(row,row.id+' · '+C.recordActor(row,row.log[0])+(row.type===C.normal?' 巡查正常，已归档':row.state==='关联上报'?' 已随 '+row.link.id+' 跟进':' 已上报，等待指派'));
}
function report() {
  const saved = draft();
  const recent = db.cases.find(x=>!filter.area || x.area===filter.area);
  const form = modal('现场上报与巡查记录', `<div class="fields">
    ${saved?`<div class="draft full">已恢复本页草稿，提交前请核对时间。${button('discard','清除草稿','','link')}</div>`:''}
    ${recent?`<button type="button" class="recent full" id="recent">${icon('pin',16)}<span>沿用上次位置 · ${h(recent.area)} ${h(recent.spot)}</span></button>`:''}
    ${label('巡查点位',choose('area',C.places,saved?.area??filter.area,'选择点位'))}
    ${label('具体位置',input('spot',saved?.spot,'text','maxlength="36" placeholder="例：3号楼一单元"'))}
    ${label('现场描述','<textarea name="text" required maxlength="120" rows="2" placeholder="记录看到的情况，不填写个人信息">'+h(saved?.text)+'</textarea>','full')}
    ${label('问题分类',choose('type',C.categories,'','请选择分类'))}
    ${label('记录来源',choose('source',['现场上报','日常巡查'],saved?.source))}
    <div class="full" id="suggest" aria-live="polite"></div>
    <div id="normal-confirm" class="full" hidden></div>
    ${label('发现时间 · 演示时钟',input('at',saved?.at||dt(db.now),'datetime-local',`max="${dt(db.now)}"`))}
    ${label('上报人 · 演示代号（选填）',choose('reporter',C.reporters,saved?.reporter))}
    <small class="full" id="draft-status">未提交内容暂存于本标签页，关闭标签页后可能丢失。</small>
  </div>`, '确认上报', f => {
    const proposal = {...f,at:C.parse(f.at)};
    if (!f.spot.trim() || !f.text.trim()) throw Error('请填写具体位置和现场描述');
    const list = C.candidates(db,proposal);
    if (list.length) return compare(proposal,list,f);
    saveReport(f);
  },'report');
  const fields = form.elements, type=fields.type;
  let manual = Boolean(saved?.manual);
  function sourceOptions() {
    const daily = fields.source.value==='日常巡查';
    const normal = Array.from(type.options).find(opt=>opt.value===C.normal);
    if (daily && !normal) type.add(new Option(C.normal,C.normal));
    if (!daily && normal) {
      if (type.value===C.normal) manual=false;
      normal.remove();
    }
  }
  sourceOptions();
  if (manual) type.value=saved.type;
  function update(persist=true) {
    const hits = C.suggestions(fields.text.value);
    if (!manual) type.value = hits.length===1 ? hits[0] : '';
    const normal = type.value===C.normal;
    const next = $('#normal-confirm');
    next.hidden=!normal;
    if (normal && !next.firstChild) next.innerHTML=agree('人工确认此次巡查无异常，无需整改，直接归档');
    if (!normal) next.innerHTML='';
    const data = Object.fromEntries(new FormData(form));
    const same = C.candidates(db,{...data,at:0}).length;
    const suggestion = normal?'巡查正常将直接归档。':manual?'已手选分类，提交前请核对。':hits.length===1?'按关键词建议，可直接修改分类。':
      hits.length>1?'同时命中'+hits.join('、')+'，请手选分类。':'输入现场描述后推荐分类，无匹配请手选。';
    $('#suggest').textContent=same?`同址同类 ${same} 单，下一步核对，暂未提交。`:suggestion;
    $('#suggest').className='full '+(same?'match-hint':'');
    form.querySelector('.primary').textContent=normal?'确认归档':same?'核对同址上报':type.value?'按「'+type.value+'」上报':'确认上报';
    if (persist && !draft({...data,manual,confirm:undefined}))
      $('#draft-status').textContent='无法保存本页草稿，请在关闭前提交。';
  }
  form.oninput = e=>{
    if (e.target===fields.source) sourceOptions();
    if (e.target===type) manual=!!type.value;
    if (e.target!==fields.confirm && fields.confirm) fields.confirm.checked=false;
    update();
  };
  if (recent) $('#recent').onclick=()=>{
    fields.area.value=recent.area;
    fields.spot.value=recent.spot;
    if (fields.confirm) fields.confirm.checked=false;
    update();
    fields.text.focus();
  };
  update(false);
}
function compare(item, list, fresh) {
  const available=list.filter(c=>c.kind && !(item.reports?.length && c.kind==='同一事件'));
  const form=modal('核对同址上报',`<div class="comparison">
    <strong>${h(item.area)} · ${h(item.spot)} · ${h(item.type)}</strong>
    <p>本次 · ${h(item.text)}</p><small>${C.fmt(item.at)} 发现 · ${h(item.reporter||'未标记')}</small>
    </div><p class="hint">核对具体对象和时间。位置相同也可能是不同风险。拿不准时请保留独立工单。</p>
    <div class="issues">
      ${fresh?'<label class="issue"><input type="radio" name="candidate" value="" checked><span><b>独立建单</b>另一个问题，或还不能确认</span></label>':''}
      ${list.map(c=>{
        const x=c.x, allowed=available.includes(c);
        const explain=allowed?(c.kind==='同一事件'?'同一事件 · 只跟进原单':'整改后复发 · 另立工单'):
          c.reason || (c.closedAt!=null?'发现不晚于原单归档，不能判复发':'已有整改反馈或关联记录，请独立跟进');
        return `<label class="issue">${allowed?`<input type="radio" name="candidate" value="${x.id}" required>`:''}
          <span><b>${explain}</b>${h(x.text)}
          <small>${x.id} · ${h(x.spot)} · ${x.state} · ${h(x.reporter||'未标记')}</small>
          <small>${short(x.at)} 发现${c.closedAt!=null?' · '+short(c.closedAt)+' 归档':''}</small></span></label>`;
      }).join('')}
    </div><div id="link-note"></div>
    ${button(fresh?'report':'case',fresh?'返回修改':'返回工单','prev','link',item.id||'')}`,
    fresh?'独立建单':'确认关联', f=>{
      const candidate=available.find(c=>c.x.id===f.candidate);
      if (!candidate) {
        if (fresh) return saveReport(fresh);
        throw Error('请选择要关联的工单');
      }
      const relation={...f,id:candidate.x.id,kind:candidate.kind};
      if (fresh) return saveReport({...fresh,relation});
      mutate(d=>C.relate(d,item.id,relation));
      done(item.id+' · '+candidate.kind+' · '+candidate.x.id);
    });
  form.onchange=e=>{
    if (e.target.name!=='candidate') return;
    const c=available.find(c=>c.x.id===e.target.value);
    $('#link-note').innerHTML=c?label('判定依据',notes('例：核对为同一层同一批纸箱'))+agree('已人工核对位置、对象和处置时间'):'';
    form.querySelector('.primary').textContent=!c?'独立建单':c.kind==='同一事件'?'确认随原单跟进':'确认复发并建单';
    if (c) $('#link-note').scrollIntoView({block:'nearest'});
  };
}
function undoLink(id) {
  const x=C.byId(db.cases,id), parent=x.link.id;
  const linked=x.state==='关联上报';
  modal('撤销关联',`<p>${x.id} · ${h(x.text)}</p>
    <p>撤销与 ${parent} 的「${x.link.kind}」。${linked?'这条上报会恢复为独立待指派，原单状态保持不变。':'两单现有状态均保留。'}</p>
    ${label('撤销依据',notes('请记录何处有误'))}${agree('确认撤销，保留原判定记录')}`,'确认撤销',f=>{
    mutate(d=>C.relate(d,id,{...f,kind:'撤销关联'}));
    done(id+(linked?' 已恢复待指派':' 已撤销复发标记'));
  });
}
function evidence(x) {
  const links = x.reports.map(r=>`<div class="evidence">
    <b>随单上报 · ${r.id}</b>
    <p>${h(r.text)}</p><small>${h(r.area)} ${h(r.spot)} · ${short(r.at)} 发现 · ${h(r.reporter||'未标记')} · ${r.source}</small>
    <small>${short(r.link.at)} 核对 · ${h(r.link.note)}</small>
    ${button('unlink','撤销关联','','link',r.id)}</div>`).join('');
  const revivals=x.recurrences.map(r=>button('case','复发记录 '+r.id,'arrow','link',r.id)).join(' ');
  const origin=x.link?`<div class="evidence"><b>整改后复发</b><p>${h(x.link.note)}</p>
    <div class="row">${button('case','回看原单 '+x.link.id,'arrow','link',x.link.id)}${button('unlink','撤销关联','','link',x.id)}</div></div>`:'';
  const candidates=C.candidates(db,x);
  const compare=candidates.some(c=>c.kind && !(x.reports.length && c.kind==='同一事件'))?
    button('compare','核对同址上报 · '+candidates.length+' 单','file','btn small',x.id):'';
  const blocked=candidates.filter(c=>c.reason).map(c=>`<p class="hint">${h(c.reason)}。请核对各份上报时间与位置。</p>`).join('');
  return links+origin+revivals+compare+blocked;
}
function reportText(r) {
  return [r.id,C.fmt(r.at)+' 发现',r.area,r.spot,r.source,r.reporter||'未标记',r.text,logText(r.log)].join(' · ');
}
function traceSummary(x) {
  if (x.type===C.normal) return '';
  const t=C.trace(x,db.now);
  return `<details class="step-log"><summary>查看各环节用时 · 退回 ${t.returns} 次 · 反馈逾期 ${t.lateRounds.length} 次</summary>
    <p>${C.fmt(t.reported)} 登记，距主单发现 ${t.delay} 分钟</p>
    ${t.steps.map(step=>`<div><b>${step.stage} · <span ${step.live?'data-step-duration':''}>${step.minutes}</span> 分钟</b>　${h(step.owner)}
      <small>${short(step.start)} → <span ${step.live?'data-step-end':''}>${short(step.end)}</span>${step.live?'（演示截至）':''}</small>
      ${step.stage==='整改中'?`<small>时限 ${step.due==null?'未知':short(step.due)} <span ${step.live?'data-step-late':''}>${step.late>0?' · 逾期 '+step.late+' 分钟':''}</span></small>`:''}</div>`).join('')}
  </details>`;
}
function receiptTimeline(x) {
  const events=x.log.map(l=>{
    const role=C.recordActor(x,l);
    const action=l.action==='提交整改'?'提交整改回执':l.action;
    const result=l.action==='复查归档'?'现场复查通过，按此结论归档':action;
    return `<li><div><b>${h(result)}</b><time>${C.fmt(l.at)}</time></div>
      <small>${h(role)}${l.recipient?' → '+h(l.recipient):''}${l.lateMinutes>0?' <strong>反馈逾期 '+l.lateMinutes+' 分钟</strong>':''}</small>
      <p>${h(l.text)}</p></li>`;
  });
  return `<h3>处置记录 <small>${events.length}</small></h3><ol class="timeline case-history">${events.reverse().join('')}</ol>`;
}
function phaseSteps(x,index) {
  if (x.type===C.normal) return '';
  const current=index+1;
  return `<ol class="phase-steps" aria-label="处置进度">${['上报','指派','整改','复查','归档'].map((stage,i)=>{
    const done=i<current || index===3;
    return `<li class="${done?'passed':i===current?'present':''}" ${i===current?'aria-current="step"':''}><i>${done?icon('check',12):i+1}</i>${stage}</li>`;
  }).join('')}</ol>`;
}
function caseTop(x,index) {
  const s=C.trace(x,db.now).current;
  const active=index===1, latest=x.log.findLast(l=>l.action==='复查归档'||l.action==='确认归档');
  const title=active?'整改时限':index===0?'下一步':index===2?'待现场复查':'归档时间';
  const outcome=index===0?'指派班组':index===2?'核对整改回执':index===3?short(latest.at):'';
  const role=s?'当前接手　'+C.receiver(x):'确认人　'+C.recordActor(x,latest);
  return `<section class="ticket-dock">
    <div class="where">${icon('pin',18)}<b>${h(x.area)} · ${h(x.spot)}</b>${badge(x.state,tones[index])}</div>
    <div class="ticket-clock" data-phase="${active?C.deadlineInfo(x,db.now).phase:index===2?'review':'settled'}">
      <div class="clock-line">
        <div class="time-data"><span>${title}</span>
          <strong class="deadline-now" ${active?'aria-hidden="true"':''}>${active?deadlineText(x.due-db.now,true):outcome}</strong>
        </div>
        <div class="tick-tools">
          <span>演示时钟 <b id="case-now">${hhmm(db.now)}</b></span>
          ${active?`<button type="button" id="ticket-tick" aria-label="演示时钟推进 15 分钟，保留当前工单" title="将本工作台的演示时钟推进 15 分钟">${icon('forward',16)}+15 分钟</button>`:''}
        </div>
      </div>
      ${active?`<div class="time-track" aria-hidden="true"><span class="track-fill"></span><i></i></div>
        <span class="sr-only" id="clock-announcement" role="status" aria-live="polite" aria-atomic="true"></span>`:''}
      <div class="owner-line"><span>${h(role)}</span>
        <span>${active?friendlyDate(x.due)+' 截止':s?'已等 '+s.minutes+' 分钟':x.type===C.normal?'正常巡查':'复查通过'}</span></div>
    </div>
  </section>`;
}
function attachClock(form,x) {
  const live=form.querySelector('.ticket-clock');
  const tick=form.querySelector('#ticket-tick');
  const track=live.querySelector('.track-fill'), value=live.querySelector('.deadline-now');
  const current=live.querySelector('#case-now'), notice=live.querySelector('#clock-announcement');
  const start=C.deadlineInfo(x,db.now).start;
  const dueLabel=live.querySelector('.owner-line span:last-child');
  const wait=form.querySelector('[data-wait]'), durationText=form.querySelector('[data-step-duration]');
  const stepEnd=form.querySelector('[data-step-end]'), lateText=form.querySelector('[data-step-late]');
  let frame, unlock, shown;
  function draw(minute) {
    if (shown===minute) return;
    shown=minute;
    const t=C.deadlineInfo(x,minute);
    live.dataset.phase=t.phase;
    current.textContent=hhmm(minute);
    current.title=C.fmt(minute);
    track.style.width=(100*t.fraction)+'%';
    value.textContent=deadlineText(t.delta,true);
    dueLabel.textContent=friendlyDate(x.due,minute)+' 截止';
    wait.textContent='本环节已等 '+(minute-start)+' 分钟';
    durationText.textContent=minute-start;
    stepEnd.textContent=short(minute);
    lateText.textContent=t.delta<0?' · 逾期 '+(-t.delta)+' 分钟':'';
  }
  function refresh(from) {
    cancelAnimationFrame(frame);
    const to=db.now, delta=to-from;
    const t=C.deadlineInfo(x,to);
    const at=C.fmt(to);
    const next=deadlineText(t.delta,true);
    notice.textContent=x.id+'，演示时钟 '+at+'，整改'+next+'，截止 '+C.fmt(x.due);
    if (!delta || quietMotion.matches || document.hidden) {draw(to); return;}
    const began=performance.now();
    // 每一帧来自同一时限。慢帧也会在结束时落到准确分钟。
    const duration=delta===15?900:520;
    const pause=from<x.due && x.due<to?Math.min(140,duration/4):0;
    const boundary=(duration-pause)*(x.due-from)/delta;
    const animate=ts=>{
      if (!form.isConnected || !dialog.open) return;
      const elapsed=ts-began;
      const effective=elapsed-Math.max(0,Math.min(pause,elapsed-boundary));
      const pct=quietMotion.matches?1:Math.max(0,Math.min(1,effective/(duration-pause)));
      draw(from+Math.round(delta*pct));
      if (pct<1) frame=requestAnimationFrame(animate);
    };
    frame=requestAnimationFrame(animate);
  }
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(unlock);
  }
  tick.onclick=()=>{
    if (tick.getAttribute('aria-disabled')==='true') return;
    try {
      showError();
      const from=moveClock(15);
      tick.setAttribute('aria-disabled','true');
      unlock=setTimeout(()=>tick.removeAttribute('aria-disabled'),quietMotion.matches?400:930);
      redrawClock(from);
    } catch(error) {
      showError(error.message);
    }
  };
  activeTicket={refresh,stop,finish:()=>{cancelAnimationFrame(frame);draw(db.now);}};
  refresh(db.now);
}
function patrolReview(key='') {
  const {rows,buckets}=C.patrolAnalysis(db);
  const selected=buckets.find(b=>b.label===key) || buckets[0];
  const form=modal('巡查复盘',`<div class="section-title"><span>演示截至 ${C.fmt(db.now)}</span>${button('trace-export','导出各环节','download','link')}</div>
    <div class="wait-summary">${buckets.slice(0,3).map(b=>`<button type="button" data-act="patrol-review" data-val="${b.label}" aria-pressed="${b===selected}">
      ${b.label}<b>${b.rows.length} 单</b><small>${b.rows.length?'最长 '+b.rows[0].trace.current.minutes+' 分钟':'当前无待办'}</small></button>`).join('')}</div>
    <p class="hint">本地 ${rows.length} 张问题单，另有 ${rows.reduce((n,x)=>n+x.reports.length,0)} 份随单上报。排除正常巡查，和导入工单分开统计。下列筛选可重叠。</p>
    ${label('查看巡查明细',`<select name="scope">${buckets.map(b=>`<option value="${b.label}" ${b===selected?'selected':''}>${b.label} · ${b.rows.length} 单</option>`).join('')}</select>`)}
    <div class="wait-list">${selected.rows.map(x=>{
      const s=x.trace.current;
      const status=s?`${s.owner} · ${s.stage} ${s.minutes} 分钟${s.late?' · 逾期 '+s.late+' 分钟':''}`:'已归档';
      const evidence=[x.trace.returns?'退回 '+x.trace.returns+' 次':'',
        x.trace.lateRounds.length?'反馈曾逾期 '+x.trace.lateRounds.length+' 次':'',
        x.reports.length?'随单 '+x.reports.length+' 份':'',x.link?'复发自 '+x.link.id:''].filter(Boolean);
      return `<button type="button" data-act="case" data-val="${x.id}"><span>
        <b>${x.id} · ${h(x.area)} ${h(x.spot)}</b><small>${h(x.text)}</small>
        <span>${h(status)}</span>${evidence.length?`<small>${h(evidence.join(' · '))}</small>`:''}
      </span>${icon('arrow',16)}</button>`;
    }).join('')||'<div class="empty">当前没有符合条件的巡查单</div>'}</div>`,'',null,'wide');
  form.elements.scope.onchange=e=>patrolReview(e.target.value);
}
function traceExport() {
  const rows=C.patrolAnalysis(db).rows;
  exportRows('巡查各环节',[
    ['演示截至','主单号','点位','具体位置','分类','发现','登记','主单上报耗时分钟','环节序号','环节','责任环节或班组','进入时间','退出或统计时间','当前环节','停留分钟','整改时限','当前逾期分钟','已反馈逾期分钟','随单编号','复发自','最早发现','最早发现依据编号','该依据登记时间'],
    ...rows.flatMap(x=>x.trace.steps.map((s,i)=>[C.fmt(db.now),x.id,x.area,x.spot,x.type,C.fmt(x.at),C.fmt(x.trace.reported),
      x.trace.delay,i+1,s.stage,s.owner,C.fmt(s.start),C.fmt(s.end),s.live?'是':'否',s.minutes,s.due!=null?C.fmt(s.due):'',
      s.live?s.late:'',s.live?'':s.late,x.reports.map(y=>y.id).join(' / '),x.link?.id,C.fmt(x.first.at),x.first.id,C.fmt(x.first.recorded)]))
  ]);
}
function caseDialog(id,returnId='') {
  const x=C.byId(C.caseRows(db),id);
  const index=C.stages.indexOf(x.state), t=C.trace(x,db.now);
  const rule=C.rules.find(r=>r[0]===x.type);
  const deadline=()=>label('整改时限',input('due',dt(db.now+rule[3]*60),'datetime-local',`min="${dt(db.now+1)}"`));
  const previous=x.log.findLast(l=>['指派','退回整改','提交整改','复查归档','确认归档'].includes(l.action));
  const feedback=x.log.findLast(l=>l.action==='提交整改');
  const returned=x.log.findLastIndex(l=>l.action==='退回整改');
  const prior=returned<0?null:x.log.slice(0,returned).findLast(l=>l.action==='提交整改');
  const submitted=t.steps.filter(s=>s.stage==='整改中' && !s.live);
  const rounds=new Map(x.log.filter(l=>l.action==='提交整改').map((l,i)=>[l,submitted[i]]));
  const personal=(action,next=false)=>label(next?'下一位接手人':'本次经办人',
    `<select name="${next?'recipient':'actor'}"><option value="">仅记岗位</option>${options(C.roleOptions(action,next))}</select>`);
  const previousTitle={'指派':'指派要求','退回整改':'退回原因','提交整改':'整改回执','复查归档':'复查通过并归档','确认归档':'巡查正常并归档'};
  const latest=(l,older=false)=>`<div class="${older?'prior-record':'last-record'}"><div class="record-head"><b>${previousTitle[l.action]}</b>
      <small>${h(C.recordActor(x,l))} · ${short(l.at)}</small></div>
      <p>${h(l.text)}</p>
      ${rounds.get(l)?.late>0?`<small class="red-text">${older?'上轮':'本轮'}整改反馈逾期 ${rounds.get(l).late} 分钟，已停止计时</small>`:''}
    </div>`;
  const lastReview=prior?`<details class="previous-round">
    <summary>上轮回执${previous===x.log[returned]?'':'与退回原因'} · ${short(prior.at)}　${h(C.recordActor(x,prior))}</summary>
    ${latest(prior,true)}${previous===x.log[returned]?'':latest(x.log[returned],true)}
  </details>`:'';
  const sources=`<section class="case-source">
    <h3 class="description">${h(x.text)}</h3>
    <div class="source-line">${h(x.type)}<em>·</em>${h(x.source)}<em>·</em>${h(C.recordActor(x,x.log[0]))}<em>·</em>${C.fmt(x.at)} 发现</div>
    ${x.first.id!==x.id?`<div class="comparison"><b>最早发现 · ${C.fmt(x.first.at)}</b>
        <p>随单 ${x.first.id} 于 ${C.fmt(x.first.recorded)} 登记。主单仍按原指派时间和时限计算。</p></div>`:''}
    ${evidence(x)}
    ${R.rows(db).filter(r=>r.ticket?.id===id).map(r=>button('reply','回到 '+h(r.id)+' · '+r.state,'prev','link',r.id)).join('')}
    ${index===3 && C.crossRows(db).some(r=>r.matches.some(p=>p.id===id))?button('cross-list','核对同址导入工单','arrow','link',id):''}
    ${previous?latest(previous):''}
    ${feedback && index===3?latest(feedback):''}
    ${lastReview}
  </section>`;
  const actions=['指派','提交整改','复查归档'];
  const forms=[
    ()=>`<div class="fields">${label('责任班组',choose('team',C.teams,rule[2]))}${deadline()}</div>
      ${label('指派说明',notes('请填写处理要求','请现场核实并在时限内反馈整改情况。'))}`,
    ()=>label('整改反馈',notes('记录处理位置和实际结果，提交后交现场复查')),
    ()=>`${label('复查结论',choose('action',['复查归档','退回整改'],'','请人工选择结论'))}<div id="return-due" hidden></div>
      ${label('复查意见',notes('请记录现场核实情况或退回原因'))}`
  ];
  const work=index===3?'':`<section class="case-fields">${forms[index]()}
      <div class="personnel"><div class="fields">
        ${personal(actions[index])}<div id="receiver">${index===2?'':personal(actions[index],true)}</div>
      </div><small>演示代号选填，不代表身份核验。</small></div>
      ${index===2?'<div id="review-check"></div>':''}</section>`;
  const title=['指派整改','整改反馈','现场复查','归档详情'][index];
  const caseTitle=`${title}<span>${x.id}</span>`;
  const form=modal(caseTitle,
    phaseSteps(x,index)+sources+work+
    `<section class="case-trail">${t.current?`<small data-wait>本环节已等 ${t.current.minutes} 分钟</small>`:''}
    ${traceSummary(x)}${receiptTimeline(x)}</section>`,
    ['确认指派','提交整改回执','确认复查',''][index],f=>{
      const action=index===2?f.action:actions[index];
      mutate(d=>C.change(d,id,{...f,action}));
      const saved=C.byId(db.cases,id);
      const event=saved.log.at(-1);
      const label={指派:'已指派',提交整改:'已提交回执',退回整改:'已退回整改',复查归档:'复查通过并归档'}[action];
      const owner=C.recordActor(saved,event).replace(' · 未标记个人','');
      if (returnId) {
        render();
        replyDialog(returnId,'',1);
        toast(id+' · '+owner+' '+label);
        return;
      }
      savedCase(saved,id+' · '+owner+' '+label+(saved.state==='已归档'?'':' → '+C.receiver(saved)));
    },'ticket');
  form.dataset.caseId=id;
  form.querySelector('.modal-head').insertAdjacentHTML('afterend',caseTop(x,index));
  if (index===1) attachClock(form,x);
  if (index===2) form.elements.action.onchange=e=>{
    const back=e.target.value==='退回整改';
    $('#return-due').hidden=!back;
    $('#return-due').innerHTML=back?deadline():'';
    $('#receiver').innerHTML=back?personal('退回整改',true):'';
    $('#review-check').innerHTML=e.target.value==='复查归档'?agree('已人工复查，确认整改完成并归档'):'';
  };
}
function casesExport() {
  exportRows('巡查台账', [['编号','记录来源','发现时间','巡查点位','具体位置','现场描述','分类','责任班组','整改时限','处置状态','当前逾期','处理记录','上报人代号','关联原单','判定依据','随单上报数','随单上报依据','复发单号','最早发现','最早发现依据编号','该依据登记时间'],
    ...caseList().map(x=>[x.id,x.source,C.fmt(x.at),x.area,x.spot,x.text,x.type,x.team,x.due?C.fmt(x.due):'',x.state,C.overdue(x,db.now)?'是':'否',logText(x.log),x.reporter||'未标记',x.link?.id,x.link?.note,x.reports.length,x.reports.map(reportText).join('\n'),x.recurrences.map(r=>r.id).join(' / '),C.fmt(x.first.at),x.first.id,C.fmt(x.first.recorded)])]);
}
function logText(log) { return log.map(l=>[C.fmt(l.at),l.action,l.issue,l.result,l.site?'已到场':'',l.actor?'经办 '+l.actor:'',l.recipient?'接手 '+l.recipient:'',l.text].filter(Boolean).join(' ')).join('\n'); }

function dayShifts() {
  return db.shifts.filter(x=>dateOf(x.start)===day).sort((a,b)=>a.start-b.start);
}
function filteredShifts(list) {
  if (filter.focus==='需到场') return list.filter(x=>C.shiftInfo(x,db.now).visits.length)
    .sort((a,b)=>C.shiftInfo(a,db.now).visits[0].visit.at-C.shiftInfo(b,db.now).visits[0].visit.at);
  if (filter.focus==='待核实') return list.filter(x=>C.shiftInfo(x,db.now).alarm)
    .sort((a,b)=>C.shiftInfo(a,db.now).outstanding[0].at-C.shiftInfo(b,db.now).outstanding[0].at);
  if (filter.focus==='已签到') return list.filter(x=>x.signed!=null);
  if (filter.focus==='已巡检班次') return list.filter(x=>x.log.some(l=>l.action==='巡检'));
  return list;
}
function schoolPage() {
  const list = dayShifts(), flags = list.filter(x=>C.shiftInfo(x,db.now).alarm);
  const visits = flags.filter(x=>C.shiftInfo(x,db.now).visits.length);
  const pending = db.shifts.filter(x=>C.shiftInfo(x,db.now).alarm && dateOf(x.start)!==day).sort((a,b)=>a.start-b.start);
  const signed = list.filter(x=>x.signed!=null).length;
  const inspected = list.filter(x=>x.log.some(l=>l.action==='巡检')).length;
  const stats = [['排班总数',list.length,''],['已签到',signed,'已签到'],['已巡检',inspected,'已巡检班次'],['待核实',flags.length,'待核实']];
  const visible = filteredShifts(list);
  return `<section class="panel duty-overview">
    <div class="bar"><h2>固定点位排班</h2>
      <div class="row daypicker">${button('yesterday','','prev','square','','前一天')}<input type="date" required min="1900-01-02" max="2099-12-30" aria-label="查看排班日期" id="day" value="${day}">${button('tomorrow','','arrow','square','','后一天')}${button('today','今天','','btn small')}</div>
    </div>
    <div class="stats" role="group" aria-label="按所选日期筛选班次">${stats.map(([label,n,key])=>`<button data-act="duty-filter" data-val="${key}" aria-pressed="${filter.focus===key}" class="stat">
      <span>${label}</span><b>${n}</b></button>`).join('')}</div>
    <div class="duty-rule">${icon('info',16)}<span><b>迟报不能判定离岗。</b>开班超过 ${C.grace} 分钟未签到，请联系点位核实。导航计全部日期，这里按当日班次计。</span></div>
    ${pending.length?button('other-day',`其他日期还有 ${pending.length} 条提醒，查看 ${dateOf(pending[0].start)}`,'bell','link other',dateOf(pending[0].start)):''}
  </section>
  <section class="panel shifts">
    <div class="bar"><h2>签到与巡检${filter.focus && !['待核实','需到场'].includes(filter.focus)?' · '+filter.focus:''}</h2>
    <div class="switch">${button('clear','全部班次','',!filter.focus?'active':'')}${button('alarm','待核实 '+flags.length,'',filter.focus==='待核实'?'active':'')}
      ${button('duty-filter','需到场 '+visits.length,'',filter.focus==='需到场'?'active':'','需到场')}</div></div>
    ${visible.map(shiftRow).join('') || `<div class="empty">${filter.focus?'没有符合筛选条件的班次':day+' 暂无排班'} ${filter.focus?button('clear','查看全部','','link'):button('schedule','新增排班','','link')}</div>`}
  </section>`;
}
function shiftRow(x) {
  const info = C.shiftInfo(x,db.now);
  const last = x.log.at(-1);
  const next=info.visits.length?'按安排到场复核':info.outstanding.some(i=>i.escalated)?'主管跟进并回填':'联系点位核实';
  const evidence=last && !(last.result==='需核实' && info.alarm);
  return `<div class="shift" data-shift="${h(x.id)}">
    <div class="post-name"><b>${x.post}</b><small>${hhmm(x.start)} – ${hhmm(x.end)}　${x.person}</small><small>${h(x.id)}</small></div>
    <div class="sign-fact">${badge(info.state,info.state==='已签到'?'green':'gray')}
      <small>${x.signed!=null?hhmm(x.signed)+' '+(info.late?'补签':'签到'):'暂无签到登记'}</small></div>
    <div class="shift-reason">
      ${info.alarm?`<div class="attention"><strong>${icon('bell',15)} ${info.outstanding.length} 项待核实 · ${next}</strong>
        ${info.outstanding.map(i=>`<p>${hhmm(i.at)}　${h(i.title)}${i.escalated?' · 主管跟进中':''}${i.text?' · '+h(i.text):''}${i.visit?' · 需到场复核':''}</p>`).join('')}</div>`
        :info.issues.length?badge('已核实','green'):'<span class="no-alert">暂无待核提醒</span>'}
      ${evidence?`<small class="fact-note">${hhmm(last.at)}　${h([last.action,last.result,last.text].filter(Boolean).join(' · '))}</small>`:''}
    </div>
    <div class="row">${info.live && x.signed==null?button('signin','签到','','btn small',x.id):''}${info.live?button('inspect','巡检','','btn small',x.id):''}
    ${info.alarm?button('verify','人工核实','','btn small primary',x.id):''}${button('shift-detail','记录','','link',x.id)}</div>
  </div>`;
}
function plan() {
  const now = db.now, base = dateOf(now)===day?now:C.parse(day+' 08:00');
  const start = hhmm(base)==='23:59'?'23:58':hhmm(base);
  const end = dateOf(base+240)===day?hhmm(base+240):'23:59';
  modal('新增排班',`${timeHint()}<div class="fields">
    ${label('学校固定点位',choose('post',C.posts,'','选择点位'),'full')}
    ${label('日期',input('day',day,'date','min="1900-01-02" max="2099-12-30"'))}
    ${label('值岗员',choose('person',C.staff,'','选择值岗员'))}
    ${label('开始时间',input('start',start,'time'))}${label('结束时间',input('end',end,'time'))}</div>
    <p class="hint">同一时段，每个点位仅排一人。值岗员不可兼岗。</p>`,'确认排班',f=>{
      mutate(d=>C.schedule(d,f)); day=f.day;
      done('排班已添加');
    });
}
function issueText(i) {
  return [i.key, i.title, i.text, C.fmt(i.at)+' 触发', i.escalated?'主管跟进中':'',
    firstResponse(i),i.visit && '需到场复核 · '+C.fmt(i.visit.at)+' '+i.visit.text,
    i.last && i.last!==i.visit && C.fmt(i.last.at)+' '+i.last.action+' · '+i.last.result+' · '+i.last.text].filter(Boolean).join(' · ');
}
function firstResponse(i) {
  return i.firstAt==null?'未登记人工核实':C.fmt(i.firstAt)+' 首次人工核实，距触发 '+(i.firstAt-i.at)+' 分钟';
}
function compareResponse(items, value) {
  if (!value) return '请选择一个模拟时间。';
  try {
    const t=C.parse(value);
    if (t>db.now) return '对照时间不能晚于演示时钟。';
    const diff=n=>n===t?'同一分钟':(n<t?'早 ':'晚 ')+Math.abs(n-t)+' 分钟';
    return items.map(i=>i.key+' · 提醒触发'+diff(i.at)+'，'+(i.firstAt==null?'尚无人工核实记录':'首次核实记录'+diff(i.firstAt))).join('\n');
  } catch { return '请核对模拟时间。'; }
}
function issueList(items, select) {
  return `<div class="issues">${items.map(i=>`<label class="issue ${i.closed?'closed':''}">
    ${select?`<input type="radio" name="issue" required value="${h(i.key)}" ${items.length===1?'checked':''}>`:''}
    <span><b>${i.key==='迟报'?'':h(i.key)+' · '}${h(i.title)}${i.closed?' · 已核实':i.escalated?' · 主管跟进中':''}</b>
      ${i.text?`<span>${h(i.text)}</span>`:''}
      <small>${short(i.at)} 触发${!i.closed?(i.reopened?' · 重开后 ':' · 已等 ')+(db.now-(i.reopened??i.at))+' 分钟':''}</small>
      <small>${h(firstResponse(i)).replace(/(距触发 \d+ 分钟)$/, '<em>$1</em>')}</small>
      ${i.visit?`<span>需到场复核 · ${short(i.visit.at)} ${h(i.visit.text)}</span>`:''}
      ${i.last && i.last!==i.visit?`<small>${short(i.last.at)} ${h(i.last.action)} · ${h(i.last.result)} · ${h(i.last.text)}</small>`:''}</span>
  </label>`).join('')}</div>`;
}
function dutyDialog(id,action) {
  const x = C.byId(db.shifts,id), info = C.shiftInfo(x,db.now);
  const pendingSign=info.outstanding.some(i=>i.key==='迟报');
  const title = `<div class="sign-summary">
    <h3>${icon('pin',17)} ${x.post} ${badge(info.state,x.signed!=null?'green':'gray')}</h3>
    <p>${h(x.id)}　${dateOf(x.start)}　${hhmm(x.start)} – ${hhmm(x.end)}　${x.person}</p>
    <p><b>签到登记</b>　${x.signed!=null?hhmm(x.signed)+(info.late?' 补签':' 签到'):'暂无签到登记'}</p></div>
    ${info.late?`<div class="duty-caution${pendingSign?'':' resolved'}">${icon(pendingSign?'info':'check',16)}<span>${pendingSign?'迟报仅说明未按时登记，不能判定离岗。请联系点位核实。':'迟报已核实，原签到时间和人工结论分别保留。'}</span></div>`:''}`;
  let content = '';
  const closed = info.issues.filter(i=>i.closed);
  const targets = action==='人工核实'?info.outstanding:action==='撤销核实'?closed:action==='登记申诉'?info.issues:null;
  if (action) {
    content = `<p class="hint">${icon('clock',15)} 演示时间 ${C.fmt(db.now)}　${info.alarm?info.outstanding.length+' 项待核实':info.issues.length?'已核实':'暂无提醒'}</p>`;
    if (targets) content += `<h3>${action==='人工核实'?'待核原因':'关联记录'}${targets.length>1?' · 请选择一项':''}</h3>`+issueList(targets,true);
    if (action==='巡检') content += label('巡检结果',choose('result',['现场正常','需核实'],'','请选择结果'));
    if (action==='人工核实') content += label('人工核实结论',choose('result',C.verification,'','请选择结论'))+'<div id="site-confirm" hidden></div>';
    content += label(targets?'核实依据或原因':action+'记录',notes(action==='签到'?'记录交接或到岗情况':'请记录现场所见与处理依据，不填写个人信息'));
    if (targets) content += agree(action==='人工核实'?'已核实并记录本项依据。转交、待到场或信息不足会保留提醒。':'确认保留原记录，将此项重新列为待核实。');
  } else if (info.issues.length) {
    content = issueList(info.issues,false)+`<div class="row issue-actions">
      ${info.alarm?button('verify','人工核实','','btn small primary',id):''}
      ${closed.length?button('undo-check','撤销核实','','btn small',id):''}
      ${button('appeal','登记申诉','','btn small',id)}</div>
      <details class="simulate"><summary>试算与甲方抽查的时差</summary>
        <p class="hint">仅作模拟，不保存。首次人工核实记录不能证明实际获知时间。</p>
        ${label('假设甲方抽查时间','<input id="reference" type="datetime-local" max="'+dt(db.now)+'">')}
        <output aria-live="polite" id="delta"></output>
      </details>`;
  }
  const form = modal(action||'班次记录',title+content+(x.log.length?'<hr>'+timeline(x.log):''),
    action?'确认'+action:'',f=>{
      mutate(d=>C.duty(d,id,{...f,action,site:f.site==='on'}));
      const left = C.shiftInfo(C.byId(db.shifts,id),db.now).outstanding.length;
      done(x.id+' · 已记录'+(f.result?'「'+f.result+'」':action)+(left?'，仍有 '+left+' 项待核实':''),false);
    },'duty');
  if (!action && info.issues.length) {
    $('#reference').oninput=e=>{ $('#delta').textContent=compareResponse(info.issues,e.target.value); };
  }
  if (action==='人工核实') {
    const field=form.elements.result;
    const notesByIssue=new Map();
    let previous='';
    const selected=()=>info.outstanding.find(i=>i.key===form.elements.issue.value);
    const updateResult=()=>{
      const site=$('#site-confirm');
      site.hidden=!(selected()?.visit && C.closedResults.includes(field.value));
      site.innerHTML=site.hidden?'':'<label class="agree"><input name="site" type="checkbox" required>已到该点位现场复核，以下记录为到场依据</label>';
      form.elements.confirm.checked=false;
    };
    const updateIssue=()=>{
      const i=selected();
      if (previous) notesByIssue.set(previous,form.elements.note.value);
      previous=i?.key;
      form.elements.note.value=notesByIssue.get(previous)||'';
      for (const opt of field.options) opt.disabled=
        (opt.value==='现场问题已处理' && i?.key==='迟报') ||
        (opt.value==='需到场复核' && !!i?.visit) ||
        (opt.value==='撤销到场安排' && !i?.visit);
      field.value='';
      updateResult();
    };
    field.onchange=updateResult;
    form.querySelectorAll('[name=issue]').forEach(r=>r.onchange=updateIssue);
    updateIssue();
  }
}
function shiftExport() {
  exportRows('排班与巡检_'+day,[['班次','点位','值岗员','开始','结束','签到时间','签到状态','迟报','待核实','提醒原因','现场记录','待核实项数','逐项依据','统计截至'],
    ...filteredShifts(dayShifts()).map(x=>{
      const a = C.shiftInfo(x,db.now);
      return [x.id,x.post,x.person,C.fmt(x.start),C.fmt(x.end),x.signed!=null?C.fmt(x.signed):'',a.state,a.late?'是':'否',a.alarm?'是':'否',a.reason,logText(x.log),
        a.outstanding.length,a.issues.map(issueText).join('\n'),C.fmt(db.now)];
    })]);
}
// 将导入原行同本地已复查的巡查单对照。跨台账的决定只写入独立交接日志。
function crossBanner() {
  const rows=C.crossRows(db), count=key=>rows.filter(r=>r.status===key).length;
  return `<section class="panel cross-banner">
    <span class="cross-symbol">${icon('patrol',21)}</span>
    <div><h3>跨台账核对 <small>巡查归档 × 导入工单</small></h3>
      <p>${rows.length?`${count('待核对')} 待核对　${count('待补证')} 待补证　${count('待签收')} 待签收　${count('已签收')} 已签收`:
        '暂无匹配。导入完整点位与分类一致的工单，核对原始发现与现场复查。'}</p></div>
    <div class="cross-buttons">${!count('已签收')?button('reply-list','签收追办','flag','link'):''}
    ${button('cross-list',rows.length?'核对重复与复发':'查看核对方法','arrow','btn small'+(rows.length?' primary':''))}</div>
  </section>`;
}
function crossList(patrolId='') {
  const rows=C.crossRows(db).filter(r=>!patrolId || r.matches.some(p=>p.id===patrolId));
  modal('跨台账核对'+(patrolId?' · '+h(patrolId):''),`<p class="hint">导入点位须等于巡查区域加具体位置，分类相同，且受理不早于巡查发现。仅对照已复查归档的问题单。原台账及积压数保持不变。</p>
    ${rows.length?`<div class="wait-list cross-list">${rows.map(({order:x,matches,status,active})=>
      `<button type="button" data-act="cross" data-val="${h(x.id)}"><span>
        <b>${h(x.id)} · ${h(x.point)} · ${h(x.type)}</b>
        <small>${h(x.text)}</small>
        <span>${active?h(active.patrol+' · '+active.kind+' → '+active.role):matches.length+' 张可对照的巡查单'}</span>
      </span>${badge(status,status==='已签收'?'green':status==='待补证'?'amber':'blue')}${icon('arrow',16)}</button>`).join('')}</div>`:
      `<div class="comparison"><b>演练一张延迟报修</b>
      <p>点「导入工单」→「选择文件」，打开演练样例里的 06_跨台账复查.csv。导入后回到这里，选择 FK-01 对照 XC-0003。</p>
      <small>只使用合成记录。点位示例为永和苑6号楼二单元，分类为楼道堆物。</small></div>
      ${button('import','导入工单','upload','btn primary')}`}`,'',null,'wide');
}
function crossHistory(history) {
  return history.length?timeline(history.map(r=>({
    at:r.at,action:r.action==='交接'?'工单分析岗 → '+r.role:r.action==='签收'?r.role+'签收':'工单分析岗撤销',
    result:r.patrol+' · '+r.kind,
    text:(r.action==='交接'?(r.found==null?'原时缺失':C.fmt(r.found)+' 发现')+' · '+r.subject+' · ':'')+r.note
  }))):'';
}
function crossDialog(id,undo=false) {
  const {order:x,matches,active,status,history}=C.crossRows(db).find(r=>r.order.id===id);
  const edit=!undo && (!active || status==='待补证');
  const action=undo?'撤销':edit?'交接':status==='待签收'?'签收':'';
  const selected=active?.patrol||matches[0].id;
  const title=undo?'撤销跨台账关联':edit?'核对重复与复发':active.role+' · '+status;
  const when=active?.found;
  const form=modal(title,`<div class="section-title"><h3>${h(x.point)} · ${h(x.type)}</h3>${button('cross-list','全部核对单','prev','link')}</div>
    ${status==='已签收'?undo?'<p class="red-text">撤销后停止本轮追办和预约，独立巡查单与历史回执保留。重新签收须重新选单。</p>':
      button('reply','继续追办与回告','arrow','btn primary',id):''}
    <div class="cross-source">
      <div><b>导入 · ${h(id)}</b><small>${C.fmt(x.at)} 受理</small><p>${h(x.text)}</p>
        <details><summary>${h(x.name)} · 第 ${x.line} 行</summary><pre>${h(x.raw)}</pre></details>
      </div>
      <div id="cross-patrol"></div>
    </div>
    ${edit && matches.length>1?label('选择对应的巡查轮次',`<select name="patrol">${matches.map(p=>
      `<option value="${p.id}" ${p.id===selected?'selected':''}>${p.id} · ${short(p.at)} 发现 · ${short(p.log.find(l=>l.action==='复查归档').at)} 复查</option>`).join('')}</select>`):
      `<input type="hidden" name="patrol" value="${h(selected)}">`}
    <div id="cross-track"></div>
    ${edit?`<div class="cross-fields">
      ${label('发现日期',input('foundDay',dateOf(when??x.at),'date',`max="${dateOf(x.at)}" min="1900-01-01"`))}
      ${label('原始时间 · 缺失留空',`<input type="time" name="foundTime" value="${when==null?'':hhmm(when)}">`)}
      ${label('现场部位',choose('subject',['未核实','同一部位','不同部位'],active?.subject))}
    </div>`:`<p>${when==null?'原时缺失':C.fmt(when)+' 发现'} · ${active.subject}</p>`}
    <div id="cross-result" role="status"></div>
    ${active?`<div class="cross-previous">工单分析岗交接 · ${h(active.note)}
      ${undo?'':button('cross-undo','撤销关联','','link',id)}</div>`:''}
    ${action?label(undo?'撤销原因':edit?'交接依据或待查项':active.role+'签收回执',
      `<textarea required name="note" rows="2" maxlength="200" placeholder="${undo?'写清需要更正的依据':edit?'填写原始凭据、部位或需补查的内容':'记录接手安排，不会改变原工单状态'}"></textarea>`)+
      agree(undo?'保留原决定和撤销原因，重新列入待核对':edit?'已核对两份原始记录，仅交接候选，不自动合单':'确认已接手，签收只表示收到核对单') : ''}
    ${crossHistory(history)}${replyHistory((db.replyLog||[]).filter(e=>e.id===id),'历轮追办记录（含撤销前）')}`,undo?'确认撤销':edit?'确认交接':action?'确认签收':'',f=>{
    mutate(d=>C.crossReview(d,id,{...f,action,kind:form.dataset.kind,
      discovered:f.foundTime?f.foundDay+'T'+f.foundTime:''}));
    render();
    crossDialog(id);
    toast(undo?'已撤销，原始记录保留':edit?'已写入交接单':'已记录接岗回执');
  },'wide cross-dialog');
  const fields=form.elements;
  function showPatrol(p) {
    const {fixed,closed}=C.crossEvidence(x,p,null,'未核实');
    $('#cross-patrol').innerHTML=`<b>巡查 · ${h(p.id)} · ${h(p.team)}</b><small>${C.fmt(p.log[0].at)} 登记</small>
      <p>${h(p.text)}</p><details><summary>查看整改与复查依据</summary>
      ${p.log.filter(l=>['提交整改','退回整改','复查归档'].includes(l.action)).map(l=>
        `<p>${short(l.at)} ${l.action} · ${h(C.recordActor(p,l))}<br>${h(l.text)}</p>`).join('')}</details>`;
    $('#cross-track').innerHTML=[['巡查发现',p.at],['首次整改反馈',fixed.at],['复查通过',closed.at]]
      .map(([k,t])=>`<span>${k}<b>${short(t)}</b></span>`).join('');
  }
  function refresh(changed=false) {
    const p=C.byId(matches,fields.patrol.value);
    if ($('#cross-patrol').dataset.id!==p.id) {
      showPatrol(p);
      $('#cross-patrol').dataset.id=p.id;
    }
    if (changed) {
      fields.confirm.checked=false;
      showError();
    }
    const box=$('#cross-result');
    try {
      const found=edit?(fields.foundTime.value?C.parse(fields.foundDay.value+'T'+fields.foundTime.value):null):when;
      const e=C.crossEvidence(x,p,found,edit?fields.subject.value:active.subject,edit?matches:[]);
      form.dataset.kind=e.kind;
      const pending=e.kind==='待补证';
      box.className=pending?'pending':'';
      box.innerHTML=`<div><strong>${e.kind}${pending?'':'候选'}</strong> → ${e.role}</div>
        <p>${e.why}</p><small>24 小时窗口判「${e.baseline}」 · 两次登记相隔 ${Math.abs(e.gap)} 分钟${found==null?'':' · 发现至受理 '+(x.at-found)+' 分钟'}</small>`;
      if (edit) form.querySelector('.modal-foot .primary').textContent=pending?'交接补证':'确认交接';
    } catch(e) {
      form.dataset.kind='';
      box.className='pending';
      box.textContent=e.message;
    }
    if (edit) form.querySelector('.modal-foot .primary').disabled=!form.dataset.kind;
  }
  if (edit) {
    for (const el of [fields.foundDay,fields.foundTime,fields.subject]) el.oninput=()=>refresh(true);
    fields.patrol.onchange=()=>{
      fields.subject.value='未核实';
      fields.note.value='';
      refresh(true);
    };
  }
  refresh();
}
// 回告始终对到一条导入原行和一次签收，不对同址候选整组操作。
function replySummary(rows) {
  const done=rows.filter(r=>r.done).length, ready=rows.filter(r=>r.proof && !r.done).length;
  return `${rows.length-done-ready} 待核依据　${ready} 待回告　${done} 已收到`;
}
function replyWhen(r) {
  if (r.done) return short(r.last.at)+' 收到';
  if (r.ticket?.state==='整改中') return short(r.ticket.due)+' 截止 · '+deadlineText(r.ticket.due-db.now,true);
  if (!r.due) return '签收后 '+(db.now-r.signed.at)+' 分钟';
  const left=r.due-db.now;
  return short(r.due)+' 重试 · '+(left>0?'还剩 '+left+' 分钟':left===0?'现在到时':'晚 '+(-left)+' 分钟');
}
function replyNext(r) {
  if (r.done) return '查看回执';
  if (!r.ticket) return r.multi?'核对原单':'另找本轮巡查';
  if (r.state==='需改选') return '解除选单后重选';
  if (!r.proof) return '继续'+(r.state==='整改中'?'整改':r.state.slice(1));
  return r.due?'核对重试回执':'登记回告';
}
function replyStrip() {
  const rows=R.rows(db);
  if (!rows.length) return '';
  const urgent=rows.filter(r=>r.due<=db.now).length;
  return `<button type="button" class="reply-strip" data-act="reply-list">
    ${icon('flag')}<b>签收追办</b><span>${replySummary(rows)}</span>
    ${urgent?`<b class="red-text">${urgent} 单到时重试</b>`:''}${icon('arrow',16)}</button>`;
}
function replyCards(rows) {
  return rows.map(r=>`<button type="button" data-act="reply" data-val="${h(r.id)}"
    class="reply-card ${r.due<=db.now || r.ticket && C.overdue(r.ticket,db.now)?'urgent':r.done?'done':r.proof?'ready':''}">
    <b>${h(r.id)}<small>${h(r.active.kind)}</small></b>
    <span>${h(r.order.point)} · ${h(r.order.type)}<small>${h(r.order.text)}</small></span>
    <span><strong>${r.state}</strong> ${h(r.owner)}<small>${replyWhen(r)}</small></span>
    <span>${r.ticket?h(r.ticket.id)+' · ':''}${replyNext(r)} ${icon('arrow',15)}</span>
    </button>`).join('');
}
function replyBoard() {
  const rows=R.rows(db), waiting=rows.filter(r=>!r.done);
  if (!rows.length) return '';
  const shown=(waiting.length?waiting:rows).slice(0,3);
  return `<section class="reply-board" aria-label="签收追办">
    <div class="reply-header"><img src="./reply-route.svg" width="112" height="58" alt="">
      <div><h2>签收后，谁来回告？</h2><p>${replySummary(rows)}</p></div>
      ${button('reply-list','全部追办 '+rows.length,'arrow','btn small')}</div>
    ${replyCards(shown)}
  </section>`;
}
function replyList(scope='') {
  const rows=R.rows(db);
  const groups={'全部':rows,'待核依据':rows.filter(r=>!r.proof),'待回告':rows.filter(r=>r.proof&&!r.done),'已收到':rows.filter(r=>r.done)};
  const name=scope||'全部', list=groups[name];
  const form=modal('签收追办',`<div class="section-title"><p>${short(db.now)} · 仅演练，不发送消息</p>
    ${button('reply-export','导出全部','download','link')}</div>
    <div class="reply-tabs">${Object.entries(groups).map(([key,g])=>`<button type="button" data-act="reply-list" data-val="${key}" aria-pressed="${key===name}">${key} ${g.length}</button>`).join('')}</div>
    <div>${replyCards(list)||`<p class="empty">${rows.length?'当前筛选没有记录。':'暂无已签收的核对单。先核对跨台账工单并签收。'}</p>`}</div>
    ${!rows.length?`<p>演练可在数据管理中打开「08_签收待追办.json」交班副本。</p>
      ${!isolated&&!memoryOnly?button('open-copy','打开交班副本','upload','btn primary'):''} ${button('cross-list','去核对','arrow','link')}`:''}`,'',null,'reply-list');
  if (scope) form.querySelector('[aria-pressed="true"]').focus();
}
function replyHistory(log,title) {
  if (!log.length) return '';
  return `<details class="reply-history"><summary>${title} · ${log.length} 条</summary>${log.map(e=>`<p>
    <small>第 ${e.sign} 笔交接记录 · ${C.fmt(e.at)} · ${h(e.patrol)}</small>
    <b>${h(e.role)} · ${h(e.action)}${e.due?' → '+short(e.due)+' 重试':''}</b>${h(e.note)}</p>`).join('')}</details>`;
}
const replyStage=r=>r.done?3:r.proof?2:1;
function replyPath(r,previous) {
  const progress=replyStage(r);
  const stages=[['签收',r.signed.role],['复查',r.proof?'已归档':r.ticket?r.ticket.state:'缺依据'],['回告',r.proof?r.state:'待复查通过']];
  const start=previous && previous<progress?(previous-1)/(progress-1):1;
  return `<div class="reply-path" style="--completed:${(progress-1)*50}%;--start:${start}">${stages.map(([s,t],i)=>
    `<div class="${i<progress?'met':i===progress?'next':''}"><i>${i<progress?icon('check',16):i+1}</i><b>${s}</b><small>${t}</small></div>`).join('')}</div>`;
}
function replyTimer(form,r) {
  const el=form.querySelector('.reply-clock'), trigger=el.querySelector('button');
  let busy=false;
  function display() {
    el.querySelector('span').textContent='演示 '+short(db.now)+' · '+(db.now>=r.due?'已到预约时间':'距重试 '+(r.due-db.now)+' 分钟');
    el.style.setProperty('--elapsed',Math.min(100,(db.now-r.last.at)*100/(r.due-r.last.at))+'%');
    trigger.hidden=db.now>=r.due;
  }
  display();
  trigger.onclick=()=>{
    if (busy || db.now>=r.due || !form.isConnected) return;
    busy=true;
    try {
      const from=moveClock(Math.min(15,r.due-db.now));
      redrawClock(from);
      showError();
      display();
      const current=C.byId(R.rows(db),r.id);
      form.querySelector('.reply-state b').textContent=current.state+' · '+current.owner;
      form.querySelector('.reply-state span').textContent=replyWhen(current);
      form.querySelector('.reply-path div:last-child small').textContent=current.state;
      form.elements.confirm.checked=false;
      if (db.now>=r.due) {
        form.elements.result.add(new Option('未接通','未接通'));
        if (!form.elements.result.value) $('#reply-due').textContent='已到预约时间，请核实本次回告结果。';
        changedTime(form.querySelector('.reply-state'));
        el.focus({preventScroll:true});
      } else if (r.due-db.now<15) trigger.textContent='推进到预约时间';
    } catch(e) { showError(e.message); }
    finally { setTimeout(()=>{busy=false;},400); }
  };
}
function replyDialog(id,mode='',previous=0) {
  const r=C.byId(R.rows(db,id),id), x=r.ticket, a=r.active;
  const old=r.old.log.find(e=>e.action==='复查归档');
  const source=`<div class="reply-intro">
    <div class="section-title">${button('reply-list','全部追办','prev','link')}${button('cross','原行与签收依据','file','link',id)}</div>
    <h3>${h(r.order.point)} · ${h(r.order.type)}</h3><p>${h(r.order.text)}</p>
    <div class="reply-compare"><span>原单 ${r.old.id} · ${short(old.at)} 通过</span>
      <b>${a.kind} · ${short(a.found)} 发现</b></div>
    <details class="reply-origin"><summary>${r.signed.role} · ${short(r.signed.at)} 签收，查看交接依据</summary>
      <p>${h(r.order.name)} 第 ${r.order.line} 行 · ${C.fmt(r.order.at)} 受理</p>
      <p>工单分析岗 · ${h(a.note)}</p><p>${r.signed.role} · ${h(r.signed.note)}</p>
      <p>${r.old.id} · ${h(C.recordActor(r.old,old))} · ${h(old.text)}</p></details></div>`;
  const stamp=`<div class="reply-state" role="status"><b>${r.state}${r.owner?' · '+h(r.owner):''}</b>
    <span>${replyWhen(r)}</span></div>`;
  const clock=r.due&&!mode?`<div class="reply-clock" tabindex="-1"><span></span>
    <button type="button" class="btn small">${icon('clock',16)}${r.due-db.now<15?'推进到预约时间':'演示时钟 +15 分钟'}</button></div>`:'';
  const facts=x?`<div class="reply-proof"><b>${x.id} · ${h(x.text)}</b>
    <p>${r.proof?short(r.proof.at)+' '+h(C.recordActor(x,r.proof))+' 复查通过 · '+h(r.proof.text):
      r.state==='需改选'?'该记录已随其他工单办理，请解除选单并重新核对。':'尚未复查通过，不能登记收到。'}</p>
    ${button('reply-case',r.proof?'查看归档':r.state==='需改选'?'查看主单':replyNext(r),'arrow',r.proof?'link':'btn primary',id)}
    ${!r.last?button('reply-release','解除选单','','link',id):''}</div>`:'';
  const last=r.last?`<div class="reply-last ${r.done?'received':''}"><strong>${r.done?'已登记收到 · 不代表满意':'上次未接通'}</strong>
    <p>${short(r.last.at)} 回告岗 · ${h(r.last.note)}</p>${button('reply-undo','撤回回执','','link',id)}</div>`:'';
  const back=button('reply','返回追办单','prev','link',id);
  let fields='',submit='', action=mode;
  if (mode==='解除选单' || mode==='撤回回执') {
    fields=back+label(mode+'原因',notes('填写更正依据，历史记录会保留'))+
      agree(mode==='解除选单'?'只解除选单，巡查记录继续保留':'撤回最近一次有效回执，恢复上一步状态');
    submit='确认'+mode;
  } else if (mode==='转建巡查') {
    fields=back+`<p>按凭条发现时间建独立巡查单，来源为主管转录。核对具体部位，避免重复派工。</p>`+
      label('现场部位与问题 · 最多 120 字','<textarea name="note" required maxlength="120" rows="2" placeholder="例：三楼拐角纸箱挡路，凭条 D"></textarea>')+
      agree('已核实凭条，现有巡查均不对应此处问题');
    submit='转建并交派单岗';
  } else if (!x) {
    action='选定巡查';
    const available=r.options.filter(o=>!o.reason);
    fields=`<fieldset class="reply-options"><legend>${r.multi?'同次多报，请核对原单结果':'请选本轮巡查，地址相同也要核对部位'}</legend>
      ${r.options.map(({x:p,reason,other})=>`<label class="${reason?'blocked':''}">
        <input type="radio" required name="patrol" value="${p.id}" ${reason?'disabled':''}>
        <span><b>${p.id} · ${reason?'不可选':p.state}</b>　${short(p.at)} 发现
        <small>${h(p.text)}${reason?' · '+h(reason):''}</small>
        ${!reason?`<small>${h(C.receiver(p))} · ${h(p.log.findLast(l=>['复查归档','提交整改','退回整改','指派'].includes(l.action))?.text||'待分派')}</small>`:''}
        ${other?`<small class="reply-conflict">也符合 ${h(other.id)} 的时间，请区分 · ${h(other.text)}</small>`:''}</span></label>`).join('')}</fieldset>`+
      (!r.multi?button('reply-create','没有对应单，转建巡查','plus','link',id):'');
    if (available.length) {
      fields+=label('选单依据',notes('记录对照的凭条、部位和实际物品'))+agree('已核对是同一次问题，选择此单跟进');
      submit='选定巡查';
    }
  } else if (r.proof && !r.done) {
    const early=r.due>db.now;
    fields=`<div class="fields">${label('回告结果 · 本机模拟',choose('result',early?['确认收到']:['确认收到','未接通'],'','选择回告结果'))}
      <div id="reply-delay"></div></div>
      <div id="reply-due" aria-live="polite">${early?'预约未到，仅可补录已收到的回执。':''}</div>`+
      label('回告内容与回执依据',notes('记录处理结果和模拟反馈，不填写姓名或联系方式'))+
      agree('已核对处理结果和本次回执，仅本机登记');
    submit='登记回告';
  }
  const form=modal('追办 · '+h(id),source+replyPath(r,previous)+stamp+clock+facts+last+fields+
    replyHistory(r.log,'本次签收后的记录'),submit,f=>{
      const e=mutate(d=>R.record(d,id,{...f,sign:r.sign,step:r.log.length,action:action||f.result}));
      render();
      replyDialog(id,'',replyStage(r));
      toast(id+' · '+e.role+' · '+e.action+(e.due?'，'+short(e.due)+' 重试':''));
    },'wide reply-dialog'+(previous?' just-changed':''));
  if (clock) replyTimer(form,r);
  if (form.elements.result) {
    const update=()=>{
      const retry=form.elements.result.value==='未接通';
      $('#reply-delay').innerHTML=retry?label('下次重试（分钟）',choose('minutes',R.retryMinutes)):'';
      const refresh=()=>{
        $('#reply-due').textContent=retry?'回告岗将于 '+C.fmt(db.now+Number(form.elements.minutes.value))+' 重试，保留待办。':
          form.elements.result.value?'仅登记收到，不代表满意。':'';
      };
      if (retry) form.elements.minutes.onchange=refresh;
      refresh();
    };
    form.elements.result.onchange=update;
  }
  form.oninput=e=>{ if (form.elements.confirm && e.target!==form.elements.confirm) form.elements.confirm.checked=false; };
  form.querySelector('.modal-head button').focus({preventScroll:true});
}
function replyExport() {
  exportRows('签收追办',[['工单号','导入文件','原行','点位','原发现','判定','原巡查','签收岗','签收时间','选定巡查','复查时间','复查依据','状态','接手','重试时间','有效回执时间','回执说明','本轮操作与更正（模拟）'],
    ...R.rows(db).map(r=>[r.id,r.order.name,r.order.line,r.order.point,C.fmt(r.active.found),r.active.kind,r.old.id,
      r.signed.role,C.fmt(r.signed.at),r.ticket?.id,r.proof&&C.fmt(r.proof.at),r.proof?.text,r.state,r.owner,
      r.due&&C.fmt(r.due),r.last&&C.fmt(r.last.at),r.last?.note,r.log.map(e=>[C.fmt(e.at),e.role,e.action,e.patrol,e.note].join(' ')).join('\n')])]);
}
function analysisPage() {
  const a = C.analyze(db);
  const max = Math.max(1,...a.flow.map(s=>s.ids.length));
  const s = a.slow;
  return `${replyBoard()}<section class="insight">
    <span class="avatar">${icon('chart',23)}</span>
    <div><div class="lead-flow"><b>${s?`「${s.node}」积压最多，${s.stuck.length} 单已满 24 小时`:'当前没有停留满 24 小时的未办结工单'}</b>
      ${s?button('node-stuck','看这 '+s.stuck.length+' 单'+icon('arrow',14),'','link',s.node):''}</div>
      <p>共 ${db.orders.length} 单，未办结 ${a.open.length} 单，积压 ${a.stuck.length} 单。近 30 天有 ${a.repeats.length} 组同点位同类问题。</p>
    </div><div class="insight-actions">${button('patrol-review','巡查复盘','patrol','link')}${button('receipts','导入批次','file','link')}${button('rules','分析规则','info','link')}</div>
  </section>
  ${crossBanner()}
  <div class="charts">
    <section class="panel chart"><div class="section-title"><h2>节点积压</h2>${button('stuck','查看全部积压'+icon('arrow',14),'','link')}</div>
      <div class="legend-flow"><span class="key">未满 24 小时</span><span class="key">积压</span><span>积压 / 未结</span><span>平均停留</span></div>
      ${a.flow.map((x,i)=>`<button class="flow" data-act="flow" data-val="${i}" title="查看该节点全部未办结工单">
        ${x.node}<span class="meter"><i style="width:${100*(x.ids.length-x.stuck.length)/max}%"></i><i style="width:${100*x.stuck.length/max}%"></i></span>
        <b>${x.stuck.length} / ${x.ids.length}</b><span title="合计 ${x.minutes} 分钟">${x.ids.length?'约 '+hours(x.avg)+' 小时':'—'}</span></button>`).join('')}
    </section>
    <section class="panel chart"><div class="section-title"><h2>同点同类候选</h2><span>近 30 天 · 待核 ${a.comparisons.reduce((n,g)=>n+g.pending.length,0)} 单</span></div>
      <div class="repeats">${a.comparisons.map((x,i)=>`<button data-act="repeat" data-val="${i}"><i>${i+1}</i>
        <span>${h(x.point)}</span><span>${h(x.type)}</span><b>${x.ids.length} 单<small>${x.pending.length?`待核 ${x.pending.length}`:'已核对'}</small></b>${icon('arrow',15)}</button>`).join('')||'<div class="empty">未发现同点同类候选</div>'}</div>
    </section>
  </div>
  ${tableWrap('工单明细',search('搜索工单、点位或问题')+dropdown('state',C.nodes,'全部节点')+button('orders-export','导出明细','download','btn small'))}`;
}
function orderCells(x,status) {
  const age = db.now-x.entered, closed = x.node==='已办结';
  return [`<b>${h(x.id)}</b>${status?`<small class="case-link">${h(status)}</small>`:''}`, `<b>${h(x.point)} · ${h(x.type)}</b><small>${h(x.text)}</small>`,short(x.at),
    badge(x.node,closed?'green':'blue'), closed?'—':`<span class="${age>=C.threshold?'red-text':''}">${duration(age)||'0分'}</span><small>${age>=C.threshold?'已积压':'未积压'}</small>`,
    `第 ${x.batch} 批 · ${x.line} 行`,`<div class="order-actions">${status==='待核对'||status==='信息不足'?button('order-review','核对关系','','link',x.id):''}${button('order','看原行','','link',x.id)}</div>`];
}
function reviewEvidence(r) {
  return (r.discovered==null?'':'核实发现时间 '+C.fmt(r.discovered)+' · ')+r.note;
}
function reviewLog(id) {
  return (db.orderReviews||[]).filter(r=>r.id===id).map(r=>({at:r.at,action:r.kind,result:'对照 '+r.target,text:reviewEvidence(r)}));
}
function sourceCard(x) {
  return `<div class="comparison">
    <b>${h(x.id)} · ${x.node}</b><p>${h(x.text)}</p>
    <small>${C.fmt(x.at)} 受理 · ${C.fmt(x.entered)} 进入${x.node}</small>
    <small>第 ${x.batch} 批 · ${h(x.name)} 第 ${x.line} 行</small>
    <details><summary>核对 CSV 原文</summary><pre>${h(x.raw)}</pre></details>
  </div>`;
}
function reviewDialog(id,undo=false) {
  const x=C.byId(db.orders,id);
  const g=C.analyze(db).comparisons.find(g=>g.results.has(id));
  const prior=undo?[]:g.all.slice(0,g.all.indexOf(x)).reverse();
  const log=reviewLog(id);
  const content=undo?`<p>原结论和本次撤销依据都会保留，窗口内的后续编号将重新列入核对。</p>${timeline(log)}`:
    `${label('选择较早的对照单',`<select name="target" required>${prior.map(o=>`<option value="${h(o.id)}">${h(o.id)} · ${short(o.at)} · ${o.node}</option>`).join('')}</select>`)}
      <div id="prior"></div>
      ${label('本单现场发现时间（有凭据时选填）',`<input name="discovered" type="datetime-local" max="${dt(x.at)}" min="1900-01-01T00:00">`)}
      <p class="hint" id="time-rule" aria-live="polite"></p>
      <div id="kinds"></div>`;
  const form=modal(undo?'撤销复核':'核对同点同类工单',`<h3>${h(x.point)} · ${h(x.type)}</h3>${sourceCard(x)}
    ${content}
    ${label(undo?'撤销原因':'复核依据',notes('写清两单差别或相同依据。证据不足时请记录待查项。'))}
    ${agree(undo?'确认撤销，保留原始记录':'已人工对照原行，结论只标注这两个编号的关系。')}
    <p class="hint">核对不会改变来源工单、节点或积压数。</p>`,undo?'确认撤销':'保存复核',f=>{
      mutate(d=>C.reviewOrder(d,id,undo?{...f,kind:'撤销复核'}:f));
      done(undo?'已撤销复核':f.kind==='信息不足'?'已记录，仍待核对':'已保存复核结论',false);
    },'wide');
  if (!undo) {
    const update=(changeTarget=false)=>{
      const y=C.byId(prior,form.elements.target.value);
      const field=form.elements.discovered;
      if (changeTarget) {
        $('#prior').innerHTML=sourceCard(y);
        form.elements.note.value='';
        field.value='';
      }
      form.elements.confirm.checked=false;
      const valid=field.validity.valid;
      const found=valid && field.value?C.parse(field.value):null;
      const allowed=valid?C.comparisonKinds(x,y,found):[];
      $('#kinds').innerHTML=label('本单与对照单的关系',choose('kind',allowed,'','请人工选择'));
      const compare=found==null?'按受理时间初筛，若为补录请核对发现时间。':
        '发现至受理 '+(x.at-found)+' 分钟。';
      const reason=allowed.includes('整改后复发')?'标记复发前，请核实此前已解决、本次再次发生。':
        y.node!=='已办结'?'对照单尚未办结，不能标为复发。':
        (found==null?'受理':'发现')+'时间不晚于对照单办结，不能标为复发。';
      $('#time-rule').textContent=!valid?'请核对日期，发现时间不能晚于本单受理。':compare+reason+'信息不足会保留待办。';
    };
    form.elements.target.onchange=()=>update(true);
    form.elements.target.oninput=()=>{form.elements.confirm.checked=false;};
    form.elements.discovered.oninput=()=>update();
    form.addEventListener('change',e=>{ if (e.target.name==='kind') form.elements.confirm.checked=false; });
    update(true);
  }
}
function crossOrigin(x) {
  const row=C.crossRows(db).find(r=>r.order.id===x.id);
  if (row) return `<div class="cross-previous">跨台账 · ${row.status} ${row.active?h(row.active.patrol+' · '+row.active.kind):''}
    ${button('cross','对照巡查归档','arrow','link',x.id)}</div>`;
  const samePlace=db.cases.filter(p=>C.position(p.area+p.spot)===C.position(x.point));
  const sameType=samePlace.filter(p=>p.type===x.type);
  const closed=sameType.filter(p=>p.state==='已归档' && p.type!==C.normal);
  const why=!samePlace.length?'巡查区域加具体位置未匹配':!sameType.length?'同址巡查分类不一致':
    !closed.length?'尚无复查通过的问题单':'受理早于该处巡查发现';
  return `<p class="hint">跨台账未匹配 · ${why}，请独立核对。</p>`;
}
function original(id) {
  const x = C.byId(db.orders,id);
  const retries=C.receipts(db).flatMap(b=>b.rows.filter(r=>r.id===id).map(r=>'第 '+b.batch+' 批 '+b.name+' 第 '+r.line+' 行'));
  const group = C.analyze(db).comparisons.find(g=>g.results.has(id));
  const age = db.now-x.entered, log=reviewLog(id);
  const status = group?.results.get(id), active=log.length && log.at(-1).action!=='撤销复核';
  const match=active && (db.orderReviews||[]).findLast(r=>r.id===id);
  const stuck=x.node!=='已办结' && age>=C.threshold;
  modal('工单原行<span>'+h(x.id)+'</span>',`<div class="source-heading">
    <h3>${icon('pin',18)} <span>${h(x.point)} · ${h(x.type)}</span>${badge(x.node,x.node==='已办结'?'green':'blue')}</h3>
    <p>${h(x.text)}</p>
    <div class="source-age ${stuck?'stuck':''}">${icon('clock',16)}
      ${x.node==='已办结'?'已办结，不计入节点积压':`${stuck?'已积压':'未积压'} · 节点停留 ${age} 分钟（${duration(age)||'0分'}）`}</div>
    </div>
    ${kv([['受理时间',C.fmt(x.at)],['进入节点',C.fmt(x.entered)],['演示截至',C.fmt(db.now)],['来源文件',x.name],['导入位置',`第 ${x.batch} 批 · 原文件第 ${x.line} 行`],['导入时间',C.fmt(x.imported)],['跳过重传',retries.join('、')||'无'],
      ['同点同类',group?`近 30 天 ${group.ids.length} 单 · ${status}`:'未命中近 30 天候选规则']])}
    <div class="row issue-actions">
      ${group?.pending.includes(id)?button('order-review','核对关系','','btn small primary',id):''}
      ${active?button('review-undo','撤销复核','','btn small',id):''}
      ${group?button('repeat-id','同组明细','arrow','link',id):''}
    </div>
    ${crossOrigin(x)}
    <h3>CSV 原文</h3><pre>${C.columns.join(',')+'\n'+h(x.raw)}</pre>
    ${match?`<details class="step-log paired"><summary>${status===match.kind?'当前':'历史'}对照单 · ${h(match.target)}</summary>
      ${sourceCard(C.byId(db.orders,match.target))}</details>`:''}
    ${log.length?timeline(log):''}`,'',null,'original');
}
function ordersExport() {
  const {results,list}=orderSelection();
  const notes=new Map(), latest=new Map();
  for(const r of db.orderReviews||[]) {
    if (!notes.has(r.id)) notes.set(r.id,[]);
    notes.get(r.id).push([C.fmt(r.at),r.kind,'对照 '+r.target,reviewEvidence(r)].join(' · '));
    if (results.get(r.id)===r.kind) latest.set(r.id,r);
  }
  exportRows('工单明细',[[...C.columns,'停留分钟','积压','来源批次','来源文件','原行号','原行内容','统计截至','当前同点同类复核','历次复核','当前对照号','核实发现时间','发现至受理分钟'],
    ...list.map(x=>{
      const r=latest.get(x.id), found=r?.discovered;
      return [x.id,C.fmt(x.at),x.point,x.type,x.node,C.fmt(x.entered),x.text,
        x.node==='已办结'?'':db.now-x.entered,x.node!=='已办结' && db.now-x.entered>=C.threshold?'是':'否',x.batch,x.name,x.line,x.raw,C.fmt(db.now),
        results.get(x.id),(notes.get(x.id)||[]).join('\n'),r?.target,found==null?'':C.fmt(found),found==null?'':x.at-found];
    })]);
}
function analysisExport() {
  const a = C.analyze(db);
  exportRows('工单分析',[['统计截至','统计项','节点或点位','问题类型','未办结或同组单数','积压数','平均停留小时','关联工单号','积压工单号','合计停留分钟','待核对工单号',...C.reviewKinds.map(k=>k+'编号')],
    ...a.flow.map(s=>[C.fmt(db.now),'节点积压（满24小时）',s.node,'',s.ids.length,s.stuck.length,hours(s.avg),s.ids.join(' / '),s.stuck.join(' / '),s.minutes,'','','','','']),
    ...a.comparisons.map(g=>[C.fmt(db.now),'近30天同点同类',g.point,g.type,g.ids.length,'','',g.ids.join(' / '),'','',g.pending.join(' / '),
      ...C.reviewKinds.map(k=>g.ids.filter(id=>g.results.get(id)===k).join(' / '))])]);
}
function passage(r) {
  const prev=r.prior;
  return prev?(prev.batch?'第 '+prev.batch+' 批':'本批')+' 第 '+prev.line+' 行':'';
}
function auditRows(audit,name) {
  return [['预检文件','源行','工单号','预检结果（未写入）','原因','对照位置','对照文件','原文','对照原文'],
    ...audit.map(r=>[name,r.line,r.id,r.status,r.reason||'',passage(r),r.prior?.name||(r.prior?name:''),r.raw,r.prior?.raw])];
}
function receiptDialog() {
  const batches=C.receipts(db);
  modal('导入批次',`<p class="hint">仅列成功追加的批次。跳过的重传行不计入工单和积压。点编号核对保留的原行。</p>
    ${button('receipt-export','导出批次核对单','download','btn small')}
    ${batches.map(b=>`<div class="receipt"><div class="bar"><div><b>第 ${b.batch} 批 · ${h(b.name)}</b>
      <small>${C.fmt(b.imported)} · 新增 ${b.ids.length} 单 · 跳过 ${b.rows.length} 行</small></div>
      ${button('batch','看新增单','','btn small',b.batch)}</div>
      ${b.rows.length?`<details><summary>查看重传来源</summary>${b.rows.map(r=>`<p>原第 ${r.line} 行 · ${button('order',h(r.id),'','link',r.id)} → 保留第 ${r.keptBatch} 批第 ${r.keptLine} 行</p>`).join('')}</details>`:''}
    </div>`).join('')}`,'',null,'wide');
}
function receiptExport() {
  const byId = new Map(db.orders.map(x=>[x.id,x]));
  const rows = [['批次','文件','导入时间','源行','工单号','处理','保留批次','保留文件','保留原行','源行内容','保留原文']];
  for (const b of C.receipts(db)) {
    const added = b.ids.map(id=>byId.get(id));
    for (const x of [...added,...b.rows].sort((a,b)=>a.line-b.line)) {
      const kept = byId.get(x.id);
      rows.push([b.batch,b.name,C.fmt(b.imported),x.line,x.id,x.keptBatch?'重传跳过':'新增',
        kept.batch,kept.name,kept.line,x.raw,kept.raw]);
    }
  }
  exportRows('导入批次核对单',rows);
}
function importDialog() {
  let source = '粘贴工单.csv', fileVersion = 0, originalText = null, lastTyped = null;
  const form = modal('导入模拟工单',`${timeHint()}<p class="hint">仅使用合成数据。选择 UTF-8 CSV 或粘贴文本，单批最多 1,000 条。只追加新编号。</p>
    <div class="import-buttons">${button('template','下载模板','download','btn small')}
      <button id="sample" type="button" class="btn small">填入 3 条示例</button>
      <button id="retry-sample" type="button" class="btn small">含重传示例</button>
      <label class="btn small file-picker">${icon('file',16)}选择文件<input id="file" type="file" accept=".csv,text/csv" class="sr-only"></label>
    </div>
    ${label('CSV 内容',`<textarea id="paste" name="csv" rows="5" required spellcheck="false" placeholder="${C.columns.join(',')}"></textarea>`)}
    <div id="preview" aria-live="polite"></div>
    <p class="hint">节点为${C.nodes.join('、')}。受理时间 ≤ 进入节点时间 ≤ 演示时间，格式 YYYY-MM-DD HH:mm。同号且解析后七列一致才可跳过。冲突与错行整批拦截。</p>`,
    '确认导入',f=>{
      const n = mutate(d=>C.ingest(d,originalText ?? f.csv,source,{skipReplays:f.skip==='on'}));
      done('第 '+db.batch+' 批 · 已追加 '+n+' 单，跳过 '+C.receipts(db)[0].rows.length+' 行');
    }, 'wide');
  const paste = $('#paste'), file = $('#file'), submit = form.querySelector('.primary');
  function preview() {
    submit.disabled = true;
    submit.textContent='确认导入';
    showError();
    $('#preview').innerHTML = '';
    if (!paste.value.trim()) return;
    try {
      const {valid,errors,replays,audit} = C.preview(db,originalText ?? paste.value,{skipReplays:true});
      const reasons = audit.filter(r=>r.prior);
      const blocked = errors.length>0;
      const pure = !valid.length && !blocked;
      $('#preview').innerHTML = `<div class="preview-head"><b>${h(source)}</b><button id="audit" type="button" class="link">下载预检单</button></div>
        <p class="preview-totals">待新增 ${valid.length} 单　重传 ${replays.length} 行　拦截 ${errors.length} 行</p>
        ${blocked?`<div class="import-errors">整批未写入，请核对来源并重试。<br>${errors.map(h).join('<br>')}</div>`:''}
        ${pure?'<p>全部为历史重传，无需再次导入，不产生新批次。</p>':''}
        ${reasons.length?`<div class="import-lines">${reasons.map(r=>`<p>第 ${r.line} 行 · ${h(r.id)} · ${r.reason?'冲突':'重传'} → ${h(passage(r))}</p>`).join('')}</div>`:''}
        ${!blocked && replays.length && valid.length?`<label class="agree"><input type="checkbox" name="skip" required>已核对，跳过 ${replays.length} 行重传，只写入 ${valid.length} 单</label>`:''}
        ${!blocked && valid.length?`<div class="import-lines">${valid.slice(0,3).map(x=>`<p>第 ${x.line} 行　${h(x.id)}　${h(x.point)}　${h(x.type)}　${x.node}</p>`).join('')}</div>`:''}`;
      $('#audit').onclick=()=>exportRows('未写入预检单',auditRows(audit,source));
      const skip = form.elements.skip;
      if (skip) skip.onchange=()=>{submit.disabled=!skip.checked;};
      submit.disabled = blocked || pure || !!skip;
      submit.textContent = blocked?'请先纠错':pure?'无新增单':`确认导入 ${valid.length} 单`;
    } catch (e) { showError(e.message); }
  }
  // Chromium 多行粘贴可能为每个换行重复派发相同最终值。仅在同一次文本编辑中复用预检。
  paste.oninput = () => {
    if (lastTyped===paste.value) return;
    lastTyped=paste.value;
    fileVersion++; originalText=null; source='粘贴工单.csv'; preview();
  };
  function sample(retry) {
    fileVersion++; originalText=lastTyped=null;
    source=retry?'含重传示例.csv':'新增示例.csv';
    const csv=C.example(db.now,true);
    paste.value=csv+(retry?'\n'+csv.split('\r\n')[2]:'');
    preview();
  }
  $('#sample').onclick = () => sample(false);
  $('#retry-sample').onclick = () => sample(true);
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    const version = ++fileVersion;
    lastTyped=null;
    file.value=''; paste.value=''; preview();
    if (selected.size>512000) return showError('文件超过 500 KB，请拆分后导入。');
    try {
      const text = new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer());
      if (fileVersion!==version || !paste.isConnected) return;
      source = selected.name; originalText=text; paste.value = text; preview();
      if (!text.trim()) showError('文件为空，请重新选择。');
    } catch { if (fileVersion===version && paste.isConnected) showError('读取失败，请检查是否为 UTF-8 CSV。'); }
  };
  preview();
}

// 演示数据只保存一次。跨期动效按两次真实演示时刻插值，不写入中间分钟。
function moveClock(minutes) {
  const from=db.now;
  mutate(d=>{
    if (!Number.isSafeInteger(minutes)||minutes<1) throw Error('请重新选择推进时长。');
    d.now+=minutes;
    if (dateOf(d.now)>'2099-12-29') throw Error('已到演示日期上限');
  });
  day=dateOf(db.now);
  return from;
}
const quietMotion=matchMedia('(prefers-reduced-motion: reduce)');
function changedTime(el) {
  if (!quietMotion.matches && el?.animate) {
    el.getAnimations().forEach(a=>a.cancel());
    el.animate([{backgroundColor:'#fee6c7'},{backgroundColor:'transparent'}],{duration:950,easing:'ease-out'});
  }
}
function redrawClock(from) {
  // 从分析页进入转建单时也有正在阅读的整改时钟，不能只刷新背后的分析数字。
  if (page!==0) {render();activeTicket?.refresh(from);return;}
  toolbar();
  if ($('.reply-strip')) $('.reply-strip').outerHTML=replyStrip();
  const work=C.caseRows(db);
  const ids=new Map(work.map(x=>[x.id,x]));
  const deadlines=$('.deadlines');
  const late=work.filter(x=>C.overdue(x,db.now)).length;
  $('.deadlines .section-title').lastElementChild.outerHTML=late?
    button('late','逾期 '+late+' 单 '+icon('arrow',14),'','late-link'):'<span>暂无逾期</span>';
  for (const row of deadlines.querySelectorAll('.time-row')) {
    const item=ids.get(row.dataset.val);
    const t=C.deadlineInfo(item,db.now);
    row.dataset.phase=t.phase;
    row.querySelector('.time-symbol').innerHTML=icon(t.delta<0?'alertTime':'clock',19);
    row.querySelector('.time-value b').textContent=deadlineText(t.delta);
    row.querySelector('.time-value small').textContent=friendlyDate(item.due)+' 截止';
    if (from<=item.due && t.delta<0) changedTime(row);
  }
  const map=$('.overview .map');
  const fresh=document.createElement('template');
  fresh.innerHTML=mapHTML();
  fresh.content.querySelectorAll('.pin').forEach((next,i)=>{
    const existing=map.querySelector('.p'+i);
    if (existing.outerHTML!==next.outerHTML) existing.replaceWith(next);
  });
  const visible=[...document.querySelectorAll('#table tr[data-act=case]')];
  const anchor=visible.find(el=>el.getBoundingClientRect().bottom>100);
  const top=anchor?.getBoundingClientRect().top;
  if (filter.focus) {
    renderTable();
    const same=anchor && document.querySelector('#table tr[data-val="'+anchor.dataset.val+'"]');
    if (same && same.getBoundingClientRect().top<innerHeight) window.scrollBy(0,same.getBoundingClientRect().top-top);
  } else {
    for (const row of visible) {
      const x=ids.get(row.dataset.val);
      if (x.state!=='整改中') continue;
      row.cells[4].innerHTML=caseCells(x)[4];
      if (from<=x.due && x.due<db.now) changedTime(row.cells[4]);
    }
  }
  activeTicket?.refresh(from);
}
function clockDialog() {
  const next = C.nextAlert(db);
  modal('演示时钟',`<p class="current">${C.fmt(db.now)}</p>
    <p>演示时钟固定在当前场景时间。手动推进后将重新计算整改时限、签到提醒和工单停留时间。</p>
    ${label('推进时长',`<select name="step"><option value="15">15 分钟</option><option value="60">1 小时</option><option value="240">4 小时</option><option value="1440">1 天</option>`+(next?`<option value="${next-db.now}">到下次签到提醒 · ${short(next)}</option>`:'')+'</select>')}
    <p class="hint">${isolated?'只推进当前交班副本，不变更本机台账。':memoryOnly?'仅在当前临时演示中推进。':'推进会保存到本机。重置示例可恢复初始时间及数据。'}</p>`,'确认推进',f=>{
    const from=moveClock(Number(f.step));
    dialog.close();
    redrawClock(from);
    toast('演示时钟已推进到 '+C.fmt(db.now));
  });
}
function snapshotInfo(data) {
  const work=C.stats(data.cases,data.now);
  const cross=C.crossRows(data);
  return kv([['演示截至',C.fmt(data.now)],['巡查台账',work.total+' 条 · 另有 '+(data.cases.length-work.total)+' 份随单'],
    ['排班记录',data.shifts.length+' 条 · 待核实 '+data.shifts.filter(x=>C.shiftInfo(x,data.now).alarm).length+' 个班次'],
    ['模拟工单',data.orders.length+' 条 · 积压 '+C.analyze(data).stuck.length+' 条'],
    ...(cross.length?[['跨台账核对',cross.length+' 单 · 未签收 '+cross.filter(r=>r.status!=='已签收').length+' 单']]:[]),
    ...(cross.some(r=>r.status==='已签收')?[['签收追办',replySummary(R.rows(data))]]:[])]);
}
function openCopy() {
  let incoming=null, read=0;
  const form=modal('打开交班副本',`<p>选择本项目「导出全部 JSON」生成的合成数据。核对后在当前标签页继续办理，不覆盖本机台账，不会合并两边的修改。</p>
    ${label('离线交班文件 · 最大 20 MB','<input type="file" required id="archive" accept=".json,application/json">')}
    <div id="snapshot" aria-live="polite"></div>
    ${agree('已核对合成数据来源和演示时间。关闭标签页前需重新导出。')}`,'打开副本',f=>{
      if (!incoming || !f.confirm) throw Error('请核对交班文件。');
      try {
        if (sessionStorage.getItem(copyKey)!==null) throw Error();
        sessionStorage.setItem(copyKey,JSON.stringify(incoming));
      } catch { throw Error('本标签页已有副本或可用存储空间不足，本机台账未改动。'); }
      init();page=0;done('已进入独立交班副本');window.scrollTo(0,0);
    });
  const file=$('#archive'), submit=form.querySelector('.primary');
  submit.disabled=true;
  file.onchange=async()=>{
    const version=++read, selected=file.files[0];
    submit.disabled=true;
    form.elements.confirm.checked=false;
    incoming=null;
    $('#snapshot').textContent='';
    showError();
    if (!selected) return;
    if (selected.size>CommunityArchive.maxBytes) return showError('文件超过 20 MB，未打开。');
    try {
      const data=await selected.arrayBuffer();
      if (version!==read || !file.isConnected) return;
      incoming=CommunityArchive.decode(new TextDecoder('utf-8',{fatal:true}).decode(data));
      $('#snapshot').innerHTML=snapshotInfo(incoming);
      submit.disabled=false;
    } catch(e) {
      if (version!==read || !file.isConnected) return;
      file.value='';
      showError(e.message?.startsWith('无法打开副本')?e.message:'请检查文件编码或内容。');
    }
  };
}
function exitCopy() {
  modal('退出交班副本',`<p>返回本机台账并移除本标签页的副本和副本草稿。原始文件与本机记录都不会修改。</p>
    ${button('backup','导出副本 JSON','download')}
    ${agree('已导出最新副本，或无需保留副本内的修改')}`,'退出副本',f=>{
      if (!isolated || !f.confirm) throw Error('请先确认是否已保留副本。');
      sessionStorage.removeItem(copyKey);
      draft(null);
      init();page=0;done('已返回本机台账');window.scrollTo(0,0);
    });
}
function manage() {
  modal('数据管理',`<p>仅用于合成数据演示。${isolated?'当前为交班副本，关闭标签页前请导出。':memoryOnly?'当前仅保存在内存中。':'记录保存在当前浏览器本地。'}</p>
    ${snapshotInfo(db)}
    <div class="menu">${button('clock','演示时钟','clock')}${button('rules','规则说明','info')}
      ${button('backup','导出全部 JSON','download')}
      ${isolated?button('exit-copy','退出副本','prev'):memoryOnly?'':button('open-copy','打开交班副本','upload')+button('reset','重置示例','reset','btn red-text')}</div>`);
}
function rulesDialog() {
  modal('演示数据与规则说明',`<div class="rules"><h3>社区巡查</h3>
    <p>地图和全部示例均为合成数据。点位数统计未归档记录，含逾期的点位以红色标出。仅“整改中”且超过时限才计为当前逾期，待复查单独跟进。</p>
    <p>关键词只命中一类时建议分类，多类或无匹配须手选。随单上报须人工确认，可查原文并撤销。原单有整改反馈后不再并单。归档后发现的问题另建，人工核实后可标记复发。分类、责任班组和截止时间均由操作人确认。问题归档需现场复查。日常巡查选择“巡查正常”并人工确认后直接归档。</p>
    <h3>校园在岗</h3><p>开班超过 10 分钟未签到或班次结束仍无签到会提醒核实。补签不会消除提醒。每班可有多条原因，逐项核实。转交或信息不足继续提醒。需到场由人工标记，撤销安排不结案。记录内可撤销核实、登记申诉、试算对照时差。仅记录人工输入，不采集人脸、轨迹或真实身份，不自动认定缺岗或惩戒。</p>
    <h3>工单分析</h3><p>七列解析值一致的同号行可确认跳过。同号冲突不写入。统计全部成功批次。各未办结节点停留时间从进入节点算到演示时钟，满 24 小时计为积压。积压数相同时按平均停留时间排序，再相同按业务流程顺序。</p>
    <p>近 30 天受理的工单按去除首尾空格后的点位、问题类型完全相同分组，2 单起列为候选，含已办结。按受理时间、批次及原行排序。后续每单对照一条较早记录，人工复核结果不扣减来源工单或积压。信息不足、撤销或对照单出窗口后仍有更早候选时需再核。列表筛选仅影响明细和对应导出。</p>
    <h3>跨台账核对</h3><p>逐条对照导入原行和同址同类巡查归档，不限于近 30 天的导入组。发现日期默认受理日，跨日补录要改日期。缺原时、部位不明或整改反馈后还没复查通过，交巡查岗补证。同一部位在首次反馈前发现可核为多报，复查通过后再次发现可核为复发。24 小时登记窗口仅供比较。签收只处理本次交接，不消除两本台账里的原待办。</p>
    <p class="hint">全部计算在本地按规则完成，未连接外部系统或在线模型。演示时钟仅手动推进。请勿录入真实个人信息。</p></div>`);
}
function setFilters(next={}) {
  resetFilters();
  Object.assign(filter,next);
  render();
}
function moveDay(n) {
  const value = dateOf(C.parse(day+' 00:00')+1440*n);
  if (value<'1900-01-02'||value>'2099-12-30') return;
  day = value; setFilters();
}
function focusTable(next={}) {
  if (dialog.open) dialog.close();
  setFilters(next);
  const el = $('#ledger');
  el.tabIndex=-1;
  el.focus({preventScroll:true});
  if (el.getBoundingClientRect().top>innerHeight*.45) el.scrollIntoView({block:'start'});
}
const actions = {
  page:v=>switchPage(Number(v)),
  close:()=>dialog.close(),
  clear:()=>setFilters(),
  back:()=>{pageNo--;renderTable(); $('#ledger').scrollIntoView({block:'start'});},
  next:()=>{pageNo++;renderTable(); $('#ledger').scrollIntoView({block:'start'});},
  clock:clockDialog,manage,rules:rulesDialog,
  'open-copy':openCopy, 'exit-copy':exitCopy,
  backup:()=>download('合成数据_'+dateOf(db.now)+'.json',JSON.stringify(db,null,2),'application/json'),
  reset:()=>modal('重置示例',`<p>将覆盖本工作台的巡查、排班、工单和演示时间。自行录入的数据无法恢复。</p>
    ${agree('确认已备份或无需保留当前记录')}`,'确认重置',()=>{
      mutate(d=>{delete d.crossReviews;delete d.replyLog;Object.assign(d,C.seed());});
      views.clear();draft(null);day=dateOf(db.now); done('已恢复初始示例');
    }),
  report, discard:()=>{draft(null);report();},
  compare:id=>{const x=C.byId(C.caseRows(db),id);compare(x,C.candidates(db,x));},
  unlink:undoLink,
  'patrol-review':patrolReview, 'trace-export':traceExport,
  case:caseDialog, track:caseDialog, follow:caseDialog, 'cases-export':casesExport,
  'dismiss-case':()=>{
    const strip=$('#saved-case');
    const next=strip.nextElementSibling?.querySelector('button:not(:disabled)')||$('[data-act=report]');
    strip.remove();
    next.focus({preventScroll:true});
  },
  'more-deadlines':()=>{
    const open=$('.deadlines').classList.toggle('expanded'), trigger=$('.more-deadlines');
    trigger.setAttribute('aria-expanded',String(open));
    trigger.innerHTML=(open?'收起时限清单':'展开全部 '+trigger.dataset.total+' 单')+icon('down',14);
    if (!open) $('#time-list').scrollTop=0;
  },
  area:v=>focusTable({area:v,state:'未归档'}), expand:()=>modal('巡查点位 · 选择点位查看台账',mapHTML(true),'',null,'big-map'),
  stage:v=>{
    if (page!==0) page=0;
    filter.focus=''; filter.state=v; pageNo=1;
    renderTable();
    if ($('#ledger').getBoundingClientRect().top>innerHeight*.45) $('#ledger').scrollIntoView({block:'start'});
  },
  late:()=>focusTable({focus:'整改已逾期'}),
  'duty-filter':focus=>setFilters({focus}), alarm:()=>setFilters({focus:'待核实'}), yesterday:()=>moveDay(-1),tomorrow:()=>moveDay(1),
  today:()=>{day=dateOf(db.now);setFilters();}, 'other-day':v=>{day=v;setFilters({focus:'待核实'});},
  schedule:plan,signin:id=>dutyDialog(id,'签到'),inspect:id=>dutyDialog(id,'巡检'),verify:id=>dutyDialog(id,'人工核实'),
  'undo-check':id=>dutyDialog(id,'撤销核实'), appeal:id=>dutyDialog(id,'登记申诉'),
  'shift-detail':id=>dutyDialog(id), 'shift-export':shiftExport,
  'analysis-export':analysisExport, 'orders-export':ordersExport,
  'cross-list':crossList, cross:id=>crossDialog(id), 'cross-undo':id=>crossDialog(id,true),
  'reply-list':replyList, 'reply-export':replyExport, reply:id=>replyDialog(id),
  'reply-create':id=>replyDialog(id,'转建巡查'), 'reply-release':id=>replyDialog(id,'解除选单'),
  'reply-undo':id=>replyDialog(id,'撤回回执'),
  'reply-case':id=>{
    const x=C.byId(R.rows(db),id).ticket;
    if (x.state==='关联上报') caseDialog(x.link.id);
    else caseDialog(x.id,id);
  },
  'order-review':id=>reviewDialog(id), 'review-undo':id=>reviewDialog(id,true),
  'review-filter':v=>{
    filter.review=v;
    pageNo=1;
    renderTable();
    $('.review-filters [aria-pressed="true"]').focus({preventScroll:true});
  },
  'repeat-id':id=>actions.repeat(C.analyze(db).comparisons.findIndex(g=>g.results.has(id))),
  receipts:receiptDialog, 'receipt-export':receiptExport,
  batch:v=>focusTable({scope:{kind:'batch',batch:Number(v)},name:'第 '+v+' 批 · 新增工单'}),
  order:original,import:importDialog,template:()=>download('工单模板.csv','\uFEFF'+C.example(db.now,true)),
  flow:i=>{const x=C.analyze(db).flow[i];focusTable({scope:{kind:'node',node:x.node},name:x.node+' · 未办结'});},
  repeat:i=>{const x=C.analyze(db).repeats[i];focusTable({scope:{kind:'group',point:x.point,type:x.type},name:x.point+' · '+x.type});},
  'node-stuck':node=>focusTable({scope:{kind:'stuck'},name:'积压满 24 小时',state:node}),
  stuck:()=>focusTable({scope:{kind:'stuck'},name:'积压满 24 小时'})
};
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-act]');
  if (!target || target.disabled) return;
  actions[target.dataset.act](target.dataset.val);
});
document.addEventListener('change',e=>{
  if (e.target.dataset.filter) {
    filter[e.target.dataset.filter] = e.target.value;
    pageNo=1;renderTable();
  } else if (e.target.id==='day') {
    if (e.target.validity.valid) { day=e.target.value;setFilters(); }
    else e.target.value=day;
  }
});
document.addEventListener('input',e=>{
  if (e.target.type==='search') {filter.q=e.target.value;pageNo=1;renderTable();}
});
init();
resetFilters();
render();

function jumpHandoff(nextPage, next, open) {
  if (page!==nextPage) rememberPage();
  page=nextPage;
  day=next.day||dateOf(db.now);
  if (page===1) {
    setFilters({focus:'待核实'});
    window.scrollTo(0,0);
  } else {
    focusTable(next);
    $('#ledger').scrollIntoView({block:'start'});
  }
  if (open) open();
}
const handoff=window.ylHandoff('09 · 社区巡查与工单', add=>{
  if (!readLatest()) throw Error('交接单需要最新存档');
  const replies=R.rows(db).filter(r=>!r.done);
  const open=C.patrolAnalysis(db).rows.filter(x=>x.trace.current);
  open.sort((a,b)=>Number(C.overdue(b,db.now))-Number(C.overdue(a,db.now)) ||
    (C.overdue(a,db.now)?a.due-b.due:b.trace.current.minutes-a.trace.current.minutes));
  for (const x of open) {
    const s=x.trace.current;
    const details=[x.type,x.state,x.text,'当前接手 '+C.receiver(x),`本环节已等 ${s.minutes} 分钟`];
    for (const r of replies.filter(r=>r.ticket?.id===x.id)) details.push(r.id+' · '+r.active.kind+'，归档后转回告岗');
    if (x.state==='整改中') details.push(C.fmt(x.due)+' 截止');
    if (x.reports.length) details.push('随单 '+x.reports.map(r=>r.id).join('、'));
    if (x.first.id!==x.id) details.push('最早发现 '+C.fmt(x.first.at)+' · '+x.first.id+' 补录于 '+C.fmt(x.first.recorded));
    if (x.link) details.push('复发自 '+x.link.id);
    if (x.state==='整改中') details.push(deadlineText(x.due-db.now,true));
    if (x.state==='待复查') details.push('反馈 · '+x.log.findLast(l=>l.action==='提交整改').text);
    const action=x.state==='待指派'?'分配班组并给出时限。':x.state==='待复查'?'回到原点位复查，记录结果。':x.team+' 跟进整改反馈。';
    add('第16行 · 巡查',`${x.id} · ${x.area} ${x.spot}`,details.join(' · '),action,s.late?1:2,
      ()=>jumpHandoff(0,{q:x.id},()=>caseDialog(x.id)));
  }
  for(const x of db.shifts) {
    const r=C.shiftInfo(x,db.now);
    if (r.alarm) add('第17行 · 在岗',x.id+' · '+x.post,
      short(x.start)+'–'+hhmm(x.end)+' · '+r.state+' · '+r.outstanding.length+' 项待核实 · '+r.outstanding.map(issueText).join(' / '),
      (r.visits.length?'按已登记的原因到场复核并回填依据。':r.outstanding.some(i=>i.escalated)?'校园主管跟进并回填结论。':'联系点位逐项核实并登记凭据。')+'迟报不能直接推断离岗。',1,
      ()=>jumpHandoff(1,{day:dateOf(x.start)},()=>dutyDialog(x.id,'人工核实')));
  }
  const a=C.analyze(db);
  for (const {order:x,matches,active,status} of C.crossRows(db)) {
    if (status==='已签收') continue;
    const p=active?C.byId(matches,active.patrol):matches[0];
    const closed=p.log.find(l=>l.action==='复查归档');
    const details=[x.point,x.type,x.name+' 第 '+x.line+' 行',C.fmt(x.at)+' 受理',p.team,
      C.fmt(closed.at)+' 复查通过'];
    if (active) details.push(active.found==null?'原时缺失':C.fmt(active.found)+' 发现',active.subject,active.kind,active.note);
    add('第18行 · 跨台账',x.id+' / '+p.id+' · '+status,details.join(' · '),
      !active?'工单分析岗核对原始发现和现场部位。':status==='待补证'?'巡查岗补齐凭据后重核。':active.role+'核实并填写接手回执。',
      active?.kind==='整改后复发'?1:2,()=>jumpHandoff(2,{q:x.id},()=>crossDialog(x.id)));
  }
  for (const r of replies) {
    if (r.ticket && !r.proof && r.state!=='需改选') continue; // 在办巡查只交接一次
    add('第18行 · 签收追办',r.id+' · '+r.state,
      [r.order.point,r.order.text,r.active.kind,r.signed.role+' '+C.fmt(r.signed.at)+' 签收',
        r.ticket?r.ticket.id+' '+C.fmt(r.proof?.at??r.ticket.at):'原单 '+r.old.id,
        r.last?.note,replyWhen(r)].filter(Boolean).join(' · '),
      r.owner+' · '+replyNext(r),r.due<=db.now?1:2,()=>jumpHandoff(2,{q:r.id},()=>replyDialog(r.id)));
  }
  for (const f of a.flow.filter(x=>x.stuck.length)) {
    add('第18行 · 积压',f.node,`积压 ${f.stuck.length}/${f.ids.length} 单 · ${f.stuck.join('、')}`,
      '按工单号回查导入原行并核实停留原因。',1,
      ()=>jumpHandoff(2,{scope:{kind:'node',node:f.node,stuck:true},name:f.node+' · 积压满 24 小时'}));
  }
  for (const g of a.comparisons.filter(g=>g.pending.length)) {
    add('第18行 · 重复',g.point+' · '+g.type,`近30天 ${g.ids.length} 单 · 待核 ${g.pending.length} 单 · ${g.pending.join('、')}`,
      '对照原行、发现、受理和办结时间，区分补录多报、复发与不同事件。',2,
      ()=>jumpHandoff(2,{scope:{kind:'group',point:g.point,type:g.type},name:g.point+' · '+g.type}));
  }
},()=>C.fmt(db.now)+(isolated?' · 交班副本':''));
function resume() {
  if (isolated || memoryOnly) return;
  if (handoff?.isOpen()) handoff.refresh();
  else readLatest();
}
window.addEventListener('storage',e=>{if (e.key===C.KEY || e.key===null) resume();});
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) activeTicket?.finish();
  else resume();
});
window.addEventListener('pageshow',resume);
dialog.addEventListener('close',()=>{
  if (dialog.open) return;
  activeTicket?.stop();
  activeTicket=null;
  dialog.replaceChildren();
  resume();
});
})();
