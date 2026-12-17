(() => {
'use strict';
const C = Community;
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {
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
const timeline = logs => `<h3>处理记录</h3><ol class="timeline">${logs.slice().reverse().map(l=>`<li><b>${l.action}${l.result?' · '+l.result:''}</b><time>${short(l.at)}</time><p>${h(l.text)}</p></li>`).join('')}</ol>`;
const pages = [['巡查处置','patrol'], ['校园在岗','school'], ['工单分析','chart']];
const dialog = $('#dialog');
let db, persisted, memoryOnly = false, page = 0, day, pageNo = 1, filter, toastTimer;
const pageSize = 8;
function warning(text) {
  $('#warning').textContent = text;
  $('#warning').hidden = !text;
}
function init() {
  try {
    persisted = localStorage.getItem(C.KEY);
    db = persisted && JSON.parse(persisted);
    if (db && (db.version!==1 || !Number.isInteger(db.now) || !['cases','shifts','orders'].every(k => Array.isArray(db[k])))) throw Error();
    if (!db) {
      db = C.seed();
      persisted = JSON.stringify(db);
      localStorage.setItem(C.KEY, persisted);
    }
  } catch {
    memoryOnly = true;
    db = C.seed();
    warning('本机存储不可用或数据异常，暂用内存演示。请在关闭页面前导出。');
  }
  day = dateOf(db.now);
}
function mutate(run) {
  const copy = JSON.parse(JSON.stringify(db));
  const result = run(copy);
  if (!memoryOnly) {
    const next = JSON.stringify(copy);
    try {
      if (localStorage.getItem(C.KEY) !== persisted) throw Error('conflict');
      localStorage.setItem(C.KEY, next);
    } catch (e) {
      throw Error(e.message==='conflict' ? '数据已在其他页面变更，请刷新后再操作。' : '本机存储空间不足或受限，未保存，请减少导入量或导出备份。');
    }
    persisted = next;
  }
  db = copy;
  return result;
}
function resetFilters() {
  filter = {q:'', state:'', type:'', area:'', focus:'', ids:null, name:''};
  pageNo = 1;
}
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2800);
}
function modal(title, body, submit='', onSave=null, size='') {
  dialog.className = size;
  dialog.innerHTML = `<form><div class="modal-head"><h2 id="modal-title">${title}</h2>${button('close','','close','square','','关闭')}</div>
    <div class="modal-content">${body}</div>
    <p class="error" hidden role="alert"></p>
    ${submit ? `<div class="modal-foot">${button('close','取消')}<button class="btn primary">${submit}</button></div>` : ''}</form>`;
  const form = dialog.querySelector('form');
  form.onsubmit = e => {
    e.preventDefault();
    if (!onSave) return;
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
  toast(message);
}
function download(name, data, type='text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([data], {type}));
  const a = document.createElement('a');
  a.href = url;
  a.download = '永联社区_' + name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportRows(name, rows) {
  if (rows.length < 2) return toast('当前没有可导出的记录');
  download(name+'_'+dateOf(db.now)+'.csv',C.csv(rows));
  toast(`已生成 ${rows.length-1} 行 CSV`);
}
function render() {
  document.title = '永联社区 · ' + pages[page][0];
  $('nav').innerHTML = pages.map(([name,i],n)=> `<button data-act="page" data-val="${n}" ${n===page?'aria-current="page"':''}>${icon(i,19)}${name}</button>`).join('');
  $('#clock').innerHTML = icon('clock',16) + `<span>演示时钟</span> ${hhmm(db.now)}`;
  $('#clock').title = '推进演示时间 · ' + C.fmt(db.now);
  $('#manage').innerHTML = icon('settings',21);
  const title = ['社区巡查','校园在岗','工单分析'][page];
  const week = '日一二三四五六'[new Date(db.now*60000).getUTCDay()];
  const date = dateOf(db.now).replace('-','年').replace('-','月')+'日';
  const actions = [
    button('cases-export','导出台账','download') + button('report','现场上报','plus','btn primary'),
    button('shift-export','导出记录','download') + button('schedule','新增排班','plus','btn primary'),
    button('analysis-export','导出分析','download') + button('import','导入工单','upload','btn primary')
  ][page];
  $('#main').innerHTML = `<div class="page-title"><div><h1>${title}</h1><span class="date">${date}　星期${week}</span></div><div class="row">${actions}</div></div>${[patrolPage,schoolPage,analysisPage][page]()}`;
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
function caseList() {
  return db.cases.filter(x => (!filter.area || x.area===filter.area)
    && (!filter.type || x.type===filter.type)
    && (!filter.state || x.state===filter.state || (filter.state==='未归档' && x.state!=='已归档'))
    && (!filter.focus || C.overdue(x,db.now))
    && matches(x,['id','spot','area','text','team','type','source']));
}
function orderList() {
  const ids = filter.ids && new Set(filter.ids);
  return db.orders.filter(x => (!ids || ids.has(x.id)) && (!filter.state || x.node===filter.state)
    && matches(x,['id','point','type','text','node','name']));
}
function renderTable() {
  const cases = page===0;
  const list = cases ? caseList() : orderList();
  const cols = cases ? ['事件内容','巡查点位','发现时间','责任班组','整改时限','处置状态','操作'] :
    ['工单号','点位与问题','受理时间','当前节点','节点停留','来源行','操作'];
  const end = Math.max(1,Math.ceil(list.length/pageSize));
  pageNo = Math.max(1,Math.min(end,pageNo));
  const start = (pageNo-1)*pageSize;
  $('#count').textContent = list.length;
  const tag = filter.area || filter.focus || filter.name;
  const rows = list.slice(start,start+pageSize).map(x => {
    const cells = cases ? caseCells(x) : orderCells(x);
    return `<tr data-act="${cases?'case':'order'}" data-val="${h(x.id)}">${cells.map((c,i) => `<td data-label="${cols[i]}">${c}</td>`).join('')}</tr>`;
  }).join('');
  $('#table').innerHTML = `${tag ? `<div class="filter-tag">${button('clear',h(tag)+icon('close',14),'','chip')}<span>已按条件筛选</span></div>` : ''}
    ${rows ? `<div class="scroll"><table><thead><tr>${cols.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    <div class="pager"><span>共 ${list.length} 条</span><button data-act="back" aria-label="上一页" ${pageNo===1?'disabled':''}>${icon('prev',15)}</button>${pageNo} / ${end}<button data-act="next" aria-label="下一页" ${pageNo===end?'disabled':''}>${icon('arrow',15)}</button></div>` : `<div class="empty">没有匹配的记录 ${button('clear','清空筛选','','link')}</div>`}`;
}
const tones = ['amber','blue','purple','green'];
const colors = ['#f5a532','#3678ee','#8966d9','#21b58c'];
function mapHTML(expanded=false) {
  const pins = C.places.map((area,i) => {
    const list = db.cases.filter(x=>x.area===area && x.state!=='已归档');
    const late = list.some(x=>C.overdue(x,db.now));
    return `<button class="pin p${i} ${late?'late':''} ${filter.area===area?'selected':''}" data-act="area" data-val="${area}" aria-label="${area}，${list.length} 条待办${late?'，含逾期':''}">${area}<b>${list.length}</b></button>`;
  }).join('');
  return `<div class="map">${expanded?'':`<div class="map-caption">${icon('map')}巡查点位</div>${button('expand','','expand','square expand','','放大点位图')}`}
    ${pins}<div class="legend"><span></span>待办数量<span></span>含逾期</div><small>社区示意图</small></div>`;
}
function patrolPage() {
  const {counts,late,total} = C.stats(db.cases,db.now);
  let percent = 0;
  const stops = counts.map((n,i) => {
    const start = percent;
    percent += n / total * 100;
    return n ? `${colors[i]} ${start}% ${Math.max(start,percent-.55)}%,white ${Math.max(start,percent-.55)}% ${percent}%` : '';
  }).filter(Boolean);
  return `<div class="overview">
    ${mapHTML()}
    <section class="panel summary">
      <div class="section-title"><h2>处置概况</h2><span>全部点位</span></div>
      <div class="ratio">
        <button class="donut" style="background:conic-gradient(${stops.join(',') || '#e8edf5,#e8edf5'})" data-act="clear" aria-label="查看全部巡查"><b>${total}</b><span>巡查总数</span></button>
        <div class="breakdown">${C.stages.map((s,i)=>`<button data-act="stage" data-val="${s}"><i style="background:${colors[i]}"></i>${s}<b>${counts[i]}</b>${icon('arrow',13)}</button>`).join('')}</div>
      </div>
      <button class="alert ${late?'':'safe'}" data-act="${late?'late':'clear'}">${icon(late?'clock':'check',17)}${late?`<strong>${late}</strong> 条整改已逾期`:'暂无逾期整改'}<span>${late?'查看':'查看全部'}${icon('arrow',14)}</span></button>
    </section>
  </div>${tableWrap('巡查台账',search('搜索事件、点位或编号')+dropdown('type',[...C.categories,C.normal],'全部分类')+dropdown('state',['未归档',...C.stages],'全部状态'))}`;
}
function caseCells(x) {
  const i = [...C.categories,C.normal].indexOf(x.type), n = C.stages.indexOf(x.state);
  const late = C.overdue(x,db.now);
  return [`<div class="subject"><span class="avatar ${['amber','purple','blue','green','cyan','green'][i]}">${icon(['box','ad','car','shield','patrol','check'][i],21)}</span><div><b>${h(x.text)}</b><small>${x.type} <em>·</em> ${x.id}</small></div></div>`,
    `<b>${x.area}</b><small>${h(x.spot)}</small>`, short(x.at), x.team || '—',
    x.due ? `<span class="${late?'red-text':''}">${short(x.due)}</span>${late?`<small class="red-text">已逾期 ${duration(db.now-x.due)}</small>`:''}` : '—',
    badge(x.state,tones[n]), button('case',['指派','整改反馈','复查','详情'][n],'','link',x.id)];
}
function duration(m) {
  return (m>=60?Math.floor(m/60)+'小时':'')+(m%60?m%60+'分':'');
}
function report() {
  const form = modal('现场上报与巡查记录', `${timeHint()}<div class="fields">
    ${label('记录来源',choose('source',['现场上报','日常巡查']))}
    ${label('发现时间',input('at',dt(db.now),'datetime-local',`max="${dt(db.now)}"`))}
    ${label('巡查点位',choose('area',C.places,filter.area,'选择点位'))}
    ${label('具体位置',input('spot','','text','maxlength="36" placeholder="例：3号楼一单元"'))}
    ${label('现场描述','<textarea name="text" required maxlength="120" rows="3" placeholder="记录看到的情况，不填写个人信息"></textarea>','full')}
    <div class="full suggest" id="suggest"></div>
    ${label('确认分类',choose('type',C.categories,'','请选择分类'),'full')}
    <div id="normal-confirm" class="full" hidden></div>
  </div>`, '确认上报', f => {
    const row = mutate(d=>C.report(d,f));
    done(row.id+(row.type===C.normal?' 巡查正常，已归档':' 已录入，等待指派'));
  });
  const update = () => {
    const type = C.suggest(form.elements.text.value);
    $('#suggest').innerHTML = icon('spark',16) + (type ? `规则建议归为「${type}」 ${button('adopt','采用建议','','link',type)}` : '输入描述后可按关键词推荐分类，需人工确认。');
  };
  const updateType = () => {
    const isNormal = form.elements.type.value===C.normal;
    $('#normal-confirm').hidden = !isNormal;
    $('#normal-confirm').innerHTML = isNormal?agree('人工确认此次巡查无异常，无需整改，直接归档'):'';
    form.querySelector('.primary').textContent = isNormal?'确认归档':'确认上报';
  };
  form.elements.source.onchange = () => {
    const type = form.elements.type;
    const daily = form.elements.source.value==='日常巡查';
    const normalOption = Array.from(type.options).find(opt=>opt.value===C.normal);
    if (daily && !normalOption) type.add(new Option(C.normal,C.normal));
    if (!daily) normalOption?.remove();
    updateType();
  };
  form.elements.type.onchange = updateType;
  form.elements.text.oninput = update;
  update();
}
function caseDialog(id) {
  const x = C.byId(db.cases,id), index = C.stages.indexOf(x.state);
  const rule = C.rules.find(r=>r[0]===x.type);
  const deadline = () => label('整改时限', input('due',dt(db.now+rule[3]*60),'datetime-local',`min="${dt(db.now+1)}"`));
  const about = `<div class="case-title">${badge(x.state,tones[index])} ${x.id} · ${x.type}</div><h3 class="description">${h(x.text)}</h3>
    ${kv([['发现位置',x.area+' · '+x.spot],['发现时间',C.fmt(x.at)],['记录来源',x.source],['责任班组',x.team||(x.type===C.normal?'无需整改':'未指派')],...(x.due?[['整改时限',C.fmt(x.due)+(C.overdue(x,db.now)?'（已逾期）':'')]]:[])])}`;
  const fields = [
    () => `<div class="fields">${label('责任班组',choose('team',C.teams,rule[2]))}${deadline()}</div>
      ${label('指派说明',notes('请填写处理要求','请现场核实并在时限内反馈整改情况。'))}`,
    () => label('整改反馈',notes('请记录实际处理情况，提交后等待复查')),
    () => `${label('复查结论',choose('action',['复查归档','退回整改'],'','请人工选择结论'))}<div id="return-due" hidden></div>
      ${label('复查意见',notes('请记录现场核实情况或退回原因'))}<div id="review-check"></div>`
  ];
  const form = modal(['指派整改','整改反馈','现场复查','归档详情'][index],
    about + (index!==3?`<hr>${timeHint()}${fields[index]()}`:'') + '<hr>' + timeline(x.log),
    ['确认指派','提交整改','确认复查',''][index], f=>{
      mutate(d=>C.change(d,id,{...f, action:['指派','提交整改',f.action][index]}));
      done(id+' · '+C.byId(db.cases,id).state);
    });
  if (index===2) form.elements.action.onchange = e => {
    const back = e.target.value==='退回整改';
    $('#return-due').hidden = !back;
    $('#return-due').innerHTML = back?deadline():'';
    $('#review-check').innerHTML = back?'':agree('已人工复查，确认整改完成并归档');
  };
}
function casesExport() {
  exportRows('巡查台账', [['编号','记录来源','发现时间','巡查点位','具体位置','现场描述','分类','责任班组','整改时限','处置状态','当前逾期','处理记录'],
    ...caseList().map(x=>[x.id,x.source,C.fmt(x.at),x.area,x.spot,x.text,x.type,x.team,x.due?C.fmt(x.due):'',x.state,C.overdue(x,db.now)?'是':'否',logText(x.log)])]);
}
function logText(log) { return log.map(l=>[C.fmt(l.at),l.action,l.result,l.text].filter(Boolean).join(' ')).join('\n'); }

function dayShifts() {
  return db.shifts.filter(x=>dateOf(x.start)===day).sort((a,b)=>a.start-b.start);
}
function filteredShifts(list) {
  if (filter.focus==='待核实') return list.filter(x=>C.shiftInfo(x,db.now).alarm);
  if (filter.focus==='已签到') return list.filter(x=>x.signed!=null);
  if (filter.focus==='已巡检班次') return list.filter(x=>x.log.some(l=>l.action==='巡检'));
  return list;
}
function schoolPage() {
  const list = dayShifts(), flags = list.filter(x=>C.shiftInfo(x,db.now).alarm);
  const pending = db.shifts.filter(x=>C.shiftInfo(x,db.now).alarm && dateOf(x.start)!==day).sort((a,b)=>a.start-b.start);
  const signed = list.filter(x=>x.signed!=null).length;
  const inspected = list.filter(x=>x.log.some(l=>l.action==='巡检')).length;
  const stats = [['排班总数',list.length,'calendar'],['已签到',signed,'check'],['已巡检班次',inspected,'patrol'],['待核实',flags.length,'bell']];
  const visible = filteredShifts(list);
  return `<section class="panel duty-overview">
    <div class="bar"><h2>固定点位排班</h2>
      <div class="row daypicker">${button('yesterday','','prev','square','','前一天')}<input type="date" required min="1900-01-02" max="2099-12-30" aria-label="查看排班日期" id="day" value="${day}">${button('tomorrow','','arrow','square','','后一天')}${button('today','今天','','btn small')}</div>
    </div>
    <div class="stats">${stats.map(([label,n,i],k)=>`<button data-act="duty-filter" data-val="${k?label:''}" class="stat ${filter.focus===label?'active':''}">
      <span class="avatar ${['blue','green','purple','red'][k]}">${icon(i,21)}</span><span>${label}<b>${n}</b></span></button>`).join('')}</div>
    <div class="duty-rule">${icon('info',16)} 开班超过 ${C.grace} 分钟未签到会提醒核实。签到与在岗情况分别记录，迟报不代表缺岗。</div>
    ${pending.length?button('other-day',`其他日期还有 ${pending.length} 条提醒，查看 ${dateOf(pending[0].start)}`,'bell','link other',dateOf(pending[0].start)):''}
  </section>
  <section class="panel shifts">
    <div class="bar"><h2>签到与巡检${filter.focus && filter.focus!=='待核实'?' · '+filter.focus:''}</h2><div class="switch">${button('clear','全部班次','',!filter.focus?'active':'')}${button('alarm','待核实 '+flags.length,'',filter.focus==='待核实'?'active':'')}</div></div>
    ${visible.map(shiftRow).join('') || `<div class="empty">${filter.focus?'没有符合筛选条件的班次':day+' 暂无排班'} ${filter.focus?button('clear','查看全部','','link'):button('schedule','新增排班','','link')}</div>`}
  </section>`;
}
function shiftRow(x) {
  const info = C.shiftInfo(x,db.now);
  const last = x.log.at(-1);
  return `<div class="shift">
    <div><b>${x.post}</b><small>${hhmm(x.start)} – ${hhmm(x.end)}　${x.person}</small></div>
    <div>${badge(info.state,info.state==='已签到'?'green':info.state==='待签到'?'amber':'gray')}
      <small>${x.signed!=null?hhmm(x.signed)+' 签到':'暂无签到'}</small></div>
    <div>${info.alarm?`<strong class="red-text">${icon('bell',15)} ${info.reason} · 待核实</strong>`:info.late?'迟报已核实':last?last.result || '签到已记录':'—'}
      <small>${last?h(hhmm(last.at)+' '+last.text):'暂无现场记录'}</small></div>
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
function dutyDialog(id,action) {
  const x = C.byId(db.shifts,id), info = C.shiftInfo(x,db.now);
  const title = `<h3>${x.post}　${badge(info.state,'blue')}</h3>
    ${kv([['班次',dateOf(x.start)+' '+hhmm(x.start)+' – '+hhmm(x.end)],['值岗员',x.person],['签到时间',x.signed!=null?C.fmt(x.signed):'暂无签到'],
      ['提醒',info.alarm?info.reason+'，需人工核实':info.late?'迟报已核实':'无']])}`;
  let content = '';
  if (action) {
    content = '<hr>'+timeHint();
    if (action==='巡检') content += label('巡检结果',choose('result',['现场正常','需核实'],'','请选择结果'));
    if (action==='人工核实') content += label('人工核实结论',choose('result',['在岗已核实','已协调替岗','已交主管跟进','信息不足'],'','请选择结论'));
    content += label(action+'记录',notes(action==='签到'?'记录交接或到岗情况':'请记录现场所见及跟进情况'));
    if (action==='人工核实') content += agree('已完成人工核实，信息不足时保留提醒');
  }
  modal(action||'班次记录',title+content+(x.log.length?'<hr>'+timeline(x.log):''),
    action?'确认'+action:'',f=>{
      mutate(d=>C.duty(d,id,{...f,action}));
      done(C.shiftInfo(C.byId(db.shifts,id),db.now).alarm?'记录已保存，仍需人工核实':'现场记录已保存');
    });
}
function shiftExport() {
  exportRows('排班与巡检_'+day,[['班次','点位','值岗员','开始','结束','签到时间','签到状态','迟报','待核实','提醒原因','现场记录'],
    ...filteredShifts(dayShifts()).map(x=>{
      const a = C.shiftInfo(x,db.now);
      return [x.id,x.post,x.person,C.fmt(x.start),C.fmt(x.end),x.signed!=null?C.fmt(x.signed):'',a.state,a.late?'是':'否',a.alarm?'是':'否',a.reason,logText(x.log)];
    })]);
}
function analysisPage() {
  const a = C.analyze(db);
  const max = Math.max(1,...a.flow.map(s=>s.ids.length));
  const s = a.slow;
  return `<section class="insight">
    <span class="avatar">${icon('spark',23)}</span>
    <div><b>${s?`「${s.node}」积压最多，${s.stuck.length} 单停留已满 24 小时`:'当前没有停留满 24 小时的未办结工单'}</b>
      <p>共 ${db.orders.length} 单，未办结 ${a.open.length} 单，积压 ${a.stuck.length} 单。近 30 天有 ${a.repeats.length} 组同点位同类问题。</p>
    </div>${button('rules','分析规则','info','link')}
  </section>
  <div class="charts">
    <section class="panel chart"><div class="section-title"><h2>节点积压</h2>${button('stuck','查看全部积压'+icon('arrow',14),'','link')}</div>
      <div class="legend-flow"><span class="key">未满 24 小时</span><span class="key">积压</span><span>积压 / 未结</span><span>平均停留</span></div>
      ${a.flow.map((x,i)=>`<button class="flow" data-act="flow" data-val="${i}" title="查看该节点全部未办结工单">
        ${x.node}<span class="meter"><i style="width:${100*(x.ids.length-x.stuck.length)/max}%"></i><i style="width:${100*x.stuck.length/max}%"></i></span>
        <b>${x.stuck.length} / ${x.ids.length}</b><span>${hours(x.avg)} 小时</span></button>`).join('')}
    </section>
    <section class="panel chart"><div class="section-title"><h2>重复问题</h2><span>近 30 天 · 含已办结</span></div>
      <div class="repeats">${a.repeats.map((x,i)=>`<button data-act="repeat" data-val="${i}"><i>${i+1}</i>
        <span>${h(x.point)}</span><span>${h(x.type)}</span><b>${x.ids.length} 次</b>${icon('arrow',15)}</button>`).join('')||'<div class="empty">未发现重复问题</div>'}</div>
    </section>
  </div>
  ${tableWrap('工单明细',search('搜索工单、点位或问题')+dropdown('state',C.nodes,'全部节点')+button('orders-export','导出明细','download','btn small'))}`;
}
function orderCells(x) {
  const age = db.now-x.entered, closed = x.node==='已办结';
  return [`<b>${h(x.id)}</b>`, `<b>${h(x.point)} · ${h(x.type)}</b><small>${h(x.text)}</small>`,short(x.at),
    badge(x.node,closed?'green':'blue'), closed?'—':`<span class="${age>=C.threshold?'red-text':''}">${hours(age)} 小时</span>`,
    `第 ${x.batch} 批 · ${x.line} 行`,button('order','看原行','','link',x.id)];
}
function original(id) {
  const x = C.byId(db.orders,id);
  const group = C.analyze(db).repeats.find(g=>g.ids.includes(id));
  const age = db.now-x.entered;
  modal('工单原行',`<h3>${h(x.id)}　${badge(x.node,'blue')}</h3>
    ${kv([['来源文件',x.name],['导入位置',`第 ${x.batch} 批 · 原文件第 ${x.line} 行`],['导入时间',C.fmt(x.imported)],['受理时间',C.fmt(x.at)],['进入节点',C.fmt(x.entered)],
      ['点位',x.point],['问题类型',x.type],['问题描述',x.text],['节点积压',x.node==='已办结'?'已办结，不计入':hours(age)+' 小时，'+(age>=C.threshold?'已积压':'未积压')],
      ['重复问题',group?`近 30 天同点位同类问题 ${group.ids.length} 单`:'未命中近 30 天重复规则']])}
    <h3>CSV 原文</h3><pre>${C.columns.join(',')+'\n'+h(x.raw)}</pre>`);
}
function ordersExport() {
  exportRows('工单明细',[[...C.columns,'停留分钟','积压','来源批次','来源文件','原行号','原行内容'],
    ...orderList().map(x=>[x.id,C.fmt(x.at),x.point,x.type,x.node,C.fmt(x.entered),x.text,
      x.node==='已办结'?'':db.now-x.entered,x.node!=='已办结' && db.now-x.entered>=C.threshold?'是':'否',x.batch,x.name,x.line,x.raw])]);
}
function analysisExport() {
  const a = C.analyze(db);
  exportRows('工单分析',[['统计截至','统计项','节点或点位','问题类型','未办结或重复数','积压数','平均停留小时','关联工单号','积压工单号'],
    ...a.flow.map(s=>[C.fmt(db.now),'节点积压（满24小时）',s.node,'',s.ids.length,s.stuck.length,hours(s.avg),s.ids.join(' / '),s.stuck.join(' / ')]),
    ...a.repeats.map(g=>[C.fmt(db.now),'近30天重复',g.point,g.type,g.ids.length,'','',g.ids.join(' / '),''])]);
}
function importDialog() {
  let source = '粘贴工单.csv', fileVersion = 0, originalText = null;
  const form = modal('导入模拟工单',`${timeHint()}<p class="hint">仅使用合成数据。选择 UTF-8 CSV 或粘贴文本，按模板追加，单批最多 1,000 条。工单号不可重复。</p>
    <div class="import-buttons">${button('template','下载模板','download','btn small')}
      <button id="sample" type="button" class="btn small">填入 3 条示例</button>
      <label class="btn small">${icon('file',16)}选择文件<input id="file" type="file" accept=".csv,text/csv" hidden></label>
    </div>
    ${label('CSV 内容',`<textarea id="paste" name="csv" rows="6" required spellcheck="false" placeholder="${C.columns.join(',')}"></textarea>`)}
    <div id="preview" aria-live="polite"></div>
    <p class="hint">可用节点为${C.nodes.join('、')}。时间格式为 YYYY-MM-DD HH:mm，受理时间 ≤ 进入节点时间 ≤ 演示时间。整批校验通过后才会写入。</p>`,
    '确认导入',f=>{
      const n = mutate(d=>C.ingest(d,originalText ?? f.csv,source));
      done('已追加 '+n+' 单并重新计算');
    }, 'wide');
  const paste = $('#paste'), file = $('#file'), submit = form.querySelector('.primary');
  function preview() {
    submit.disabled = true;
    showError();
    $('#preview').innerHTML = '';
    if (!paste.value.trim()) return;
    try {
      const {valid,errors} = C.preview(db,originalText ?? paste.value);
      $('#preview').innerHTML = `<b>${h(source)} · ${valid.length} 条有效，${errors.length} 条错误</b>
        ${errors.length ? `<div class="import-errors">${errors.map(h).join('<br>')}</div>`:`<div class="import-lines">${valid.slice(0,3).map(x=>`<p>第 ${x.line} 行　${h(x.id)}　${h(x.point)}　${h(x.type)}　${x.node}</p>`).join('')}</div>`}`;
      submit.disabled = !!errors.length;
    } catch (e) { showError(e.message); }
  }
  paste.oninput = () => { fileVersion++; originalText=null; source='粘贴工单.csv'; preview(); };
  $('#sample').onclick = () => { fileVersion++; originalText=null; source='新增示例.csv'; paste.value=C.example(db.now,true); preview(); };
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    const version = ++fileVersion;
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

function clockDialog() {
  modal('演示时钟',`<p class="current">${C.fmt(db.now)}</p>
    <p>演示时钟固定在当前场景时间。手动推进后将重新计算整改时限、签到提醒和工单停留时间。</p>
    ${label('推进时长','<select name="step"><option value="15">15 分钟</option><option value="60">1 小时</option><option value="240">4 小时</option><option value="1440">1 天</option></select>')}
    <p class="hint">推进会保存到本机。重置示例可恢复初始时间及数据。</p>`,'确认推进',f=>{
    mutate(d=>{
      d.now += Number(f.step);
      if (dateOf(d.now)>'2099-12-29') throw Error('已到演示日期上限');
    });
    day = dateOf(db.now);
    done('演示时钟已推进到 '+C.fmt(db.now));
  });
}
function manage() {
  modal('数据管理',`<p>仅用于合成数据演示。${memoryOnly?'当前仅保存在内存中。':'记录保存在当前浏览器本地。'}</p>
    ${kv([['巡查记录',db.cases.length+' 条'],['排班记录',db.shifts.length+' 条'],['模拟工单',db.orders.length+' 条']])}
    <div class="menu">${button('clock','演示时钟','clock')}${button('rules','规则说明','info')}
      ${button('backup','导出全部 JSON','download')}${button('reset','重置示例','reset','btn red-text')}</div>`);
}
function rulesDialog() {
  modal('演示数据与规则说明',`<div class="rules"><h3>社区巡查</h3>
    <p>地图和全部示例均为合成数据。点位数统计未归档记录，含逾期的点位以红色标出。仅“整改中”且超过时限才计为当前逾期，待复查单独跟进。</p>
    <p>按描述关键词顺序匹配楼道堆物、张贴广告、乱停车、陌生车辆，其余归为其他。分类、责任班组和截止时间均由操作人确认。问题归档需现场复查。日常巡查选择“巡查正常”并人工确认后直接归档。</p>
    <h3>校园在岗</h3><p>开班超过 10 分钟未签到或班次结束仍无签到会提醒核实。补签不会消除提醒。核实结论为“信息不足”时继续提醒。仅记录人工输入，不采集人脸、轨迹或真实身份，不自动认定缺岗或惩戒。</p>
    <h3>工单分析</h3><p>统计全部导入批次。各未办结节点停留时间从进入节点算到演示时钟，满 24 小时计为积压。积压数相同时按平均停留时间排序，再相同按业务流程顺序。</p>
    <p>近 30 天受理的工单按去除首尾空格后的点位、问题类型完全相同分组，2 单起标为重复，含已办结。结果仅供排查，不推定根因。列表筛选仅影响明细和对应导出。</p>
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
  if (el.getBoundingClientRect().top>innerHeight*.45) el.scrollIntoView({block:'start'});
}
const actions = {
  page:v=>{page=Number(v); day=dateOf(db.now); setFilters(); window.scrollTo(0,0);},
  close:()=>dialog.close(),
  clear:()=>setFilters(),
  back:()=>{pageNo--;renderTable(); $('#ledger').scrollIntoView({block:'start'});},
  next:()=>{pageNo++;renderTable(); $('#ledger').scrollIntoView({block:'start'});},
  clock:clockDialog,manage,rules:rulesDialog,
  backup:()=>download('合成数据_'+dateOf(db.now)+'.json',JSON.stringify(db,null,2),'application/json'),
  reset:()=>modal('重置示例',`<p>将覆盖本工作台的巡查、排班、工单和演示时间。自行录入的数据无法恢复。</p>
    ${agree('确认已备份或无需保留当前记录')}`,'确认重置',()=>{
      mutate(d=>Object.assign(d,C.seed()));
      day=dateOf(db.now); done('已恢复初始示例');
    }),
  report, adopt:v=>{
    const type=dialog.querySelector('[name=type]');
    type.value=v;
    type.dispatchEvent(new Event('change'));
  },
  case:caseDialog, 'cases-export':casesExport,
  area:v=>focusTable({area:v,state:'未归档'}), expand:()=>modal('巡查点位 · 选择点位查看台账',mapHTML(true),'',null,'big-map'),
  stage:v=>focusTable({state:v}), late:()=>focusTable({focus:'整改已逾期'}),
  'duty-filter':focus=>setFilters({focus}), alarm:()=>setFilters({focus:'待核实'}), yesterday:()=>moveDay(-1),tomorrow:()=>moveDay(1),
  today:()=>{day=dateOf(db.now);setFilters();}, 'other-day':v=>{day=v;setFilters({focus:'待核实'});},
  schedule:plan,signin:id=>dutyDialog(id,'签到'),inspect:id=>dutyDialog(id,'巡检'),verify:id=>dutyDialog(id,'人工核实'),
  'shift-detail':id=>dutyDialog(id), 'shift-export':shiftExport,
  'analysis-export':analysisExport, 'orders-export':ordersExport,
  order:original,import:importDialog,template:()=>download('工单模板.csv','\uFEFF'+C.example(db.now,true)),
  flow:i=>{const x=C.analyze(db).flow[i];focusTable({ids:x.ids,name:x.node+' · 未办结'});},
  repeat:i=>{const x=C.analyze(db).repeats[i];focusTable({ids:x.ids,name:x.point+' · '+x.type});},
  stuck:()=>focusTable({ids:C.analyze(db).stuck,name:'积压满 24 小时'})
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
})();
