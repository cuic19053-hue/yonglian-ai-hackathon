(() => {
  'use strict';
  const W = window.Workforce;
  const {icon:I,portrait:A} = window.Art;
  const $ = selector => document.querySelector(selector);
  const el = (s, root=document) => [...root.querySelectorAll(s)];
  const dialog = $('#modal');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[ch]);
  const sites = Object.keys(W.sites);
  const pages = {board:'调配看板',users:'共享工池',train:'招聘培训',clock:'小时考勤',wallet:'计薪明细'};
  const key = 'yl-workforce:v1';
  let db, previous = null, writable=true, timer, handler, savedPicks=null;
  const initial = () => ({
    page:'board', date:W.demoDate, site:'',gap:false, mode:'timeline', shiftId:101, picks:[],
    q:'', role:'', status:'', queue:'', tab:'summary', alertOnly:false, payTab:'detail'
  });
  let ui=initial();
  function storageWarning(message) {
    $('#storage-warning').textContent=message;
    $('#storage-warning').hidden=false;
  }
  function load() {
    try {
      previous = localStorage.getItem(key);
      const data = previous ? JSON.parse(previous) : null;
      if(data) {
        if(data.db?.version!==1 || !W.validDate(data.date)) throw Error();
        db=data.db;
        ui.date=data.date;
        ui.shiftId=data.shiftId;
        if (Object.hasOwn(pages,data.page)) ui.page=data.page;
        W.ledger(db);
      } else db=workforceSample();
    } catch {
      writable=false;
      db=workforceSample();
      storageWarning('无法读取本地存储。当前使用临时合成数据，刷新后修改会丢失。');
    }
  }
  function save() {
    if(!writable) return;
    const item=JSON.stringify({db,date:ui.date,page:ui.page,shiftId:ui.shiftId});
    try {
      if (localStorage.getItem(key)!==previous) {
        storageWarning('其他窗口已修改数据，本页修改暂未保存。请导出需要的数据后刷新本页。');
        writable=false;
        return;
      }
      localStorage.setItem(key,item);
      previous=item;
    } catch {
      storageWarning('本地存储不可写，本次操作仅在当前页面生效。');
      writable=false;
    }
  }
  function toast(message) {
    const node=$('#toast');
    node.textContent=message;
    node.classList.add('show');
    clearTimeout(timer);
    timer=setTimeout(()=>node.classList.remove('show'),2700);
  }
  function showError(error) {
    const box=$('#error');
    if (dialog.open && box) { box.hidden=false; box.textContent=error.message; }
    else toast(error.message);
  }
  function commit(cmd, message, after) {
    db=W.change(db,cmd);
    if(after) after();
    ui.picks=[];
    dialog.close();
    render();
    save();
    toast(message);
  }
  const h=W.hours;
  const person=id=>W.getPerson(db,id);
  const period=()=>W.periodOf(db,ui.date);
  const sum=id=>W.summary(db,id,period());
  const fmt=day=>day.slice(5).replace('-','/');
  const when=s=>s.start+'–'+s.end;
  const money=cents=>'¥'+(cents/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const remaining=s=>s.count-s.people.length;
  const tone=site=>['blue','green','purple','amber'][sites.indexOf(site)]||'blue';
  const badge=(text,style='gray')=>`<span class="badge ${style}">${escape(text)}</span>`;
  const siteIcon=site=>`<span class="site-icon ${tone(site)}">${I(['kitchen','shop','depot','park'][sites.indexOf(site)],20)}</span>`;
  const btn=(action,text,cls='',attrs='')=>`<button type="button" class="${cls}" data-action="${action}" ${attrs}>${text}</button>`;
  const iconBtn=(action,icon,title,extra='')=>btn(action,I(icon),'icon-btn',`aria-label="${title}" title="${title}" ${extra}`);
  const options=(values,current)=>values.map(value=> {
    const [v,label]=Array.isArray(value)?value:[value,value];
    return `<option value="${escape(v)}" ${String(v)===String(current)?'selected':''}>${escape(label)}</option>`;
  }).join('');
  const select=(name,values,current,label)=>`<select name="${name}" aria-label="${label}">${options(values,current)}</select>`;
  const filter=(name,values,current,label)=>select(name,[['',label],...values],current,label);
  const siteFilter=()=>filter('site',sites,ui.site,'全部点位');
  const check=(name,checked,text)=>`<label class="tick"><input type="checkbox" name="${name}" ${checked?'checked':''}>${text}</label>`;
  const input=(name,type,value,extra='')=>`<input required type="${type}" name="${name}" value="${escape(value)}" ${extra}>`;
  const dayInput=(value=ui.date,name='date')=>input(name,'date',value,'min="2000-01-01" max="2099-12-31"');
  const field=(label,element,wide=false)=>`<label class="field ${wide?'wide':''}"><span>${label}</span>${element}</label>`;
  const times=(start,end)=>field('开始时间',input('start','time',start))+field('结束时间',input('end','time',end));
  const search=()=>`<label class="search">${I('search',16)}<input type="search" name="q" value="${escape(ui.q)}" placeholder="搜索姓名或工号" aria-label="搜索姓名或工号"></label>`;
  const match=p=>!ui.q.trim() || (p.name+code(p)).toLowerCase().includes(ui.q.trim().toLowerCase());
  const code=p=>'YR'+String(p.id).padStart(3,'0');
  const nameCell=p=>`<div class="person">${A(p.id)}<div><strong>${escape(p.name)}</strong><small>${code(p)}</small></div></div>`;
  const empty=message=>`<div class="empty">${I('board',28)}<span>${message}</span></div>`;
  const note=text=>`<div class="note">${I('info',16)}<div>${text}</div></div>`;
  const table=(headers,rows,emptyText='暂无符合条件的数据，请调整筛选或日期。')=>rows.length?
    `<div class="table-wrap"><table><thead><tr>${headers.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(t=>`<td>${t}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty(emptyText);
  const tabs=(items,value,key)=>`<div class="segmented">${items.map(([id,title])=>btn('tab',title,value===id?'active':'',`data-key="${key}" data-value="${id}" aria-pressed="${value===id}"`)).join('')}</div>`;
  const alertBadge=status=>badge(status,status==='正常'?'green':status==='临近上限'?'amber':'red');
  const stateOf=p=>!p.hired?'待入职':!p.skills.includes(p.target)?'待培训':p.expiry<ui.date?'资格过期':'已就绪';
  const workers=()=>db.people.filter(p=>p.hired);
  const todo=()=>db.people.filter(p=>stateOf(p)!=='已就绪');
  const dayShifts=()=>db.shifts.filter(s=>s.date===ui.date && (!ui.site || s.site===ui.site) && (!ui.gap || remaining(s)));
  const selected=()=>dayShifts().find(s=>s.id===ui.shiftId);
  const exportBtn=()=>btn('export',I('export',17)+'导出'+({board:'排班',users:'工池',train:'待办',clock:'考勤',wallet:'明细'}[ui.page]),'outline');
  function dateSwitch(isPeriod=false) {
    const d=ui.date, range=period();
    const label=isPeriod?range.start.replaceAll('-','.')+' – '+range.end.replaceAll('-','.'):
      `${d.slice(0,4)}年${Number(d.slice(5,7))}月${Number(d.slice(8))}日 <span>周${'日一二三四五六'[new Date(d).getUTCDay()]}</span>`;
    return `<div class="date-switch">${iconBtn('prev','left',isPeriod?'上一周期':'前一天')}
      <label class="date-label">${I('board',16)}${label}${input('viewDate','date',d,'aria-label="查看日期" min="2000-01-01" max="2099-12-31"')}</label>
      ${iconBtn('next','right',isPeriod?'下一周期':'后一天')}</div>${d!==W.demoDate?btn('today','示例日','link'):''}`;
  }
  function head(title,actions,isPeriod=false) {
    return `<section class="page-head"><div class="hgroup"><h1>${title}</h1>${dateSwitch(isPeriod)}</div><div class="actions">${actions}</div></section>`;
  }
  function render() {
    if(ui.page==='board' && !selected()) {
      ui.shiftId=dayShifts().find(remaining)?.id || dayShifts()[0]?.id || null;
      ui.picks=[];
    }
    $('#header').innerHTML=`<div class="shell topbar">
      <div class="brand"><img width="34" height="34" src="./brand.svg" alt="">永润智配</div>
      <nav aria-label="主导航">${Object.entries(pages).map(([id,name])=>btn('nav',I(id,18)+name+(id==='train'&&todo().length?'<i class="notice-dot"></i>':''),ui.page===id?'active':'',`data-page="${id}" ${ui.page===id?'aria-current="page"':''}`)).join('')}</nav>
      <div class="tools">${btn('help','<i></i>合成数据','demo-pill','title="查看演示说明与重置示例"')}
      ${iconBtn('rules','gear','规则设置')}<b class="divider"></b>${btn('help',A(0)+'<span>调度员</span>'+I('down',14),'profile','aria-label="调度员 · 演示说明与重置示例"')}</div>
    </div>`;
    $('#main').innerHTML=`<div class="shell">${({board,users,train:users,clock,wallet})[ui.page]()}
      <footer><span>永润智配 · 用工调配与小时考勤</span><div>${btn('rules',I('gear',14)+'模拟规则','link muted')}${btn('reset',I('reset',14)+'重置示例','link muted')}</div></footer></div>`;
  }
  function stat(icon,label,value,unit,color) {
    return `<div class="stat"><div class="metric-icon ${color}">${I(icon,24)}</div><div><small>${label}</small><div class="stat-value">${value}<span>${unit}</span></div></div></div>`;
  }
  function metrics() {
    const {demand,assigned,gap,bins}=W.daily({shifts:dayShifts()},ui.date);
    const pct=demand?Math.round(assigned/demand*100):0;
    const start=Math.min(6,bins.find(b=>b.demand)?.hour??6);
    const end=Math.max(22,1+(bins.slice().reverse().find(b=>b.demand)?.hour??21));
    const max=Math.max(1,...bins.map(b=>b.demand));
    const bars=bins.slice(start,end).map(b=>`<div class="bin" title="${b.hour} 时段 · 需求 ${b.demand} 人次，已排 ${b.assigned} 人次"><span style="height:${b.demand/max*100}%"><i style="height:${b.demand?b.assigned/b.demand*100:0}%"></i></span></div>`).join('');
    return `<section class="panel metrics">
      ${stat('users','需求人次',demand,'人次','blue')}
      ${stat('done','已排人次',assigned,'人次','green')}
      ${stat('gap','待补缺口',gap,'人次','orange')}
      <div class="stat coverage"><div class="ring" style="--pct:${pct}%"></div><div><small>排班覆盖率</small><div class="stat-value">${demand?pct:'–'}<span>%</span></div></div></div>
      <div class="distribution"><div><strong>分时需求</strong><small><i></i>已排</small><small><i></i>缺口</small></div>
      <div class="chart"><div class="bars">${bars}</div><div class="axis">${Array.from({length:5},(_,i)=>String(Math.round(start+i*(end-start)/4)).padStart(2,'0')+':00').map(t=>`<span>${t}</span>`).join('')}</div></div></div>
    </section>`;
  }
  function board() {
    return head('用工调度台',exportBtn()+btn('demand',I('plus')+'新增需求','primary'))+metrics()+
      `<section class="workspace"><div class="panel rota">
        <div class="panel-head"><h2>点位排班表</h2>${siteFilter()}<span class="spacer"></span>${check('gap',ui.gap,'仅看缺口')}
        ${tabs([['timeline',I('timeline',16)+'时间轴'],['list',I('list',16)+'列表']],ui.mode,'mode')}</div>
        ${schedule()}
      </div><aside class="panel suggest" id="suggest">${recommend()}</aside></section>`;
  }
  function schedule() {
    const shifts=dayShifts();
    if(!shifts.length) return empty(ui.site||ui.gap?'暂无符合条件的班次，请调整筛选。':'当天暂无班次，可新增用工需求。')+
      `<div class="center">${ui.site||ui.gap?btn('clear','清除筛选','outline'):btn('demand','新增需求','outline')}</div>`;
    const start=Math.min(6,...shifts.map(s=>Math.floor(W.minutes(s.start)/120)*2));
    const end=Math.max(22,...shifts.map(s=>Math.ceil(W.minutes(s.end)/120)*2));
    const units=(end-start)/2;
    const ticks=Array.from({length:units+1},(_,i)=>`<span style="left:${100*i/units}%">${String(start+i*2).padStart(2,'0')}:00</span>`).join('');
    const list=ui.mode==='list';
    return `<div class="schedule ${ui.mode}" style="--unit:${100/units}%"><div class="schedule-header shift-grid">
      <span>点位 / 岗位</span>${list?'<div class="times-list">班次时间<span>时长</span><span>已排 / 需求</span></div>':`<div class="ticks">${ticks}</div>`}<span>已排人员</span><span>状态</span></div>
      ${shifts.map(s=>{
        const gap=remaining(s),active=ui.shiftId===s.id;
        const left=(W.minutes(s.start)/60-start)*100/(end-start),width=W.duration(s)*100/(60*(end-start));
        const short=width<33;
        const details=`<div class="times-list">${when(s)}<span>${h(W.duration(s))} 小时</span><span>${s.people.length} / ${s.count}</span></div>`;
        const people=s.people.slice(0,3).map(pid=>A(pid)).join('');
        const label=`${s.site} ${s.role} ${when(s)} 已排 ${s.people.length} 人，缺 ${gap} 人`;
        return `<div class="shift-grid shift-row ${active?'selected':''} ${tone(s.site)}" data-action="shift" data-id="${s.id}">
          <button type="button" class="site-cell" aria-label="选择${label}" aria-pressed="${active}">${siteIcon(s.site)}<span><strong>${s.site}</strong><small>${s.role}</small></span></button>
          ${list?details:`<div class="track" title="${label}"><div class="block ${short?'short':''}" style="left:${left}%;width:${width}%"><b>${when(s)}</b><span>${I('users',13)}${s.people.length}/${s.count}</span></div></div>`}
          <div class="stack" title="${s.people.map(id=>escape(person(id).name)).join('、')}">${people}${s.people.length>3?'<i>+'+(s.people.length-3)+'</i>':''}${!people?'<small>待安排</small>':''}</div>
          <div class="status">${gap?badge('缺 '+gap+' 人','orange'):badge('已排满','green')}${iconBtn('manage','right','管理'+s.site+s.role+'班次',`data-id="${s.id}"`)}</div>
          <small class="mobile-time">${when(s)}　已排 ${s.people.length}/${s.count}</small>
        </div>`;
      }).join('')}</div>`;
  }
  function shiftInfo(s) {
    return `<div class="shift-info"><div><strong>${s.site} <span>·</span> ${s.role}</strong>${remaining(s)?badge('缺 '+remaining(s)+' 人','orange'):badge('已排满','green')}</div>
      <small>${I('clock',15)}${when(s)}<i></i>${h(W.duration(s))} 小时<i></i>已排 ${s.people.length}/${s.count} 人</small></div>`;
  }
  function candidate(c,full=false) {
    const {p,reasons,local,next,current,alert}=c;
    const picked=ui.picks.includes(p.id);
    const blocked=reasons.length>0;
    const line=blocked?escape(reasons.join('，')):`周期 ${h(current)} → ${h(next)} h${alert!=='正常'?'<em>'+alert+'</em>':''}`;
    return `<label class="candidate ${picked?'picked':''} ${blocked?'blocked':''}">
      ${A(p.id)}<span class="bio"><span><strong>${escape(p.name)}</strong>${local?badge('本点位'):badge(p.site,'blue')}</span>
      <small>${line}</small>${full?`<small>${code(p)} · ${when(p)} · ${p.skills.join('、') || '待培训'}</small>`:''}</span>
      ${blocked?'':`<input type="checkbox" name="pick" value="${p.id}" ${picked?'checked':''} aria-label="选择${escape(p.name)}">`}</label>`;
  }
  function reviewButton() {
    return btn('review',I('done',18)+`复核排班${ui.picks.length?'（'+ui.picks.length+' 人）':''}`,'primary review',ui.picks.length?'':'disabled');
  }
  function recommend() {
    const s=selected();
    const top=`<div class="panel-head"><h2>${I('spark',23)}智能补位</h2><span class="spacer"></span>${btn('explain',I('info',15)+'推荐规则','link muted')}</div>`;
    if(!s) return top+empty('从排班表选择一个班次');
    const all=W.candidates(db,s);
    const valid=all.filter(c=>!c.reasons.length);
    const ready=valid.filter((c,i)=>i<3 || ui.picks.includes(c.p.id));
    const manage=btn('manage','管理班次'+I('right',14),'link',`data-id="${s.id}"`);
    return top+shiftInfo(s)+`<div class="suggest-body">${remaining(s)?`
      <div class="subhead"><strong>推荐人员 <span>${valid.length}</span></strong>${manage}</div>
      <div class="candidates">${ready.map(c=>candidate(c)).join('') || empty('暂无可用人员，可查看未通过原因。')}</div>
      ${btn('all','查看全部人员与冲突'+I('right',14),'link see-all')}
      ${reviewButton()}
      <small class="footnote">${I('shield',14)}仅提供规则建议，须人工确认</small>`:`
      <div class="subhead"><strong>已排人员</strong>${manage}</div>
      ${s.people.map(id=>`<div class="member">${nameCell(person(id))}<span class="spacer"></span>${attendanceAction(s.id,id)}</div>`).join('')}
      ${btn('manage','管理班次','outline full',`data-id="${s.id}"`)}`}</div>`;
  }
  function users() {
    const onboard=ui.page==='train';
    const pool=onboard?todo():workers();
    const states=onboard?['待入职','待培训','资格过期']:['已就绪','待培训','资格过期'];
    const results=pool.filter(p=>match(p) && (!ui.site||p.site===ui.site) && (!ui.status||stateOf(p)===ui.status) &&
      (!ui.role || p.skills.includes(ui.role) || (!p.skills.length && p.target===ui.role)));
    return head(onboard?'招聘与培训待办':'共享临时工池',exportBtn()+btn('recruit',I('plus')+'登记候选人','primary'))+
      `<section class="panel">
        <div class="panel-head filters">${search()}${siteFilter()}${filter('role',W.roles,ui.role,'全部岗位')}${filter('status',states,ui.status,'全部状态')}<span class="spacer"></span><small>共 ${results.length} 人</small></div>
        ${table(['人员 / 工号','所属点位','意向岗位','已培训岗位','每日可用','资格有效至','状态','操作'],results.map(p=>{
          const status=stateOf(p);
          const edit=btn('availability','可用时段','link',`data-id="${p.id}"`);
          const action=btn(!p.hired?'hire':'train',!p.hired?'确认入职':status==='资格过期'?'资格复核':p.skills.length?'补充培训':'培训登记','link',`data-id="${p.id}"`);
          return [nameCell(p),p.site,p.target,p.skills.join('、')||'—',when(p),p.expiry||'—',badge(status,status==='已就绪'?'green':status==='资格过期'?'red':'amber'),`<div class="actions">${edit}${action}</div>`];
        }),onboard?'当前筛选下没有待办事项。':'暂无符合条件的工友。')}
      </section>
      ${note(onboard?'仅显示未完成入职、意向岗位培训或资格复核的人员。入职由调度员人工确认，培训登记后可在共享工池查看。':'工池包含各点位已入职人员。排班会逐班核验岗位培训、资格有效期和时间冲突。') }`;
  }
  function pendingRows() {
    return db.shifts.filter(s=>W.inRange(s,period())).flatMap(s=>s.people.filter(id=>!W.isLogged(db,s.id,id))
      .map(pid=>({s,p:person(pid)}))).sort((a,b)=>(a.s.date+a.s.start).localeCompare(b.s.date+b.s.start));
  }
  function clockRows() {
    if(ui.tab==='pending') return pendingRows().filter(({p})=>match(p)).map(({s,p})=>[nameCell(p),s.date,s.site,s.role,when(s),h(W.duration(s))+' h',
      btn('work','登记考勤','link',`data-id="${s.id}" data-pid="${p.id}"`)]);
    if(ui.tab==='logs') return db.logs.filter(l=>W.inRange(l,period()) && match(person(l.pid)))
      .sort((a,b)=>b.id-a.id).map(l=>[nameCell(person(l.pid)),l.date,l.kind==='work'?l.site+' · '+l.role:badge('调休','purple'),when(l),
        (l.rest||0)+' 分钟',h(W.duration(l))+' h',h(l.kind==='work'?l.bank:-W.duration(l))+' h',
        btn('undo','撤销','link danger',`data-id="${l.id}"`)]);
    return workers().filter(match).map(p=>({p,...sum(p.id)})).filter(r=>!ui.alertOnly || r.alert!=='正常')
      .sort((a,b)=>b.total-a.total).map(r=>[
        nameCell(r.p),r.p.site,h(r.actual)+' h',h(r.planned)+' h',`<div class="load"><strong>${h(r.total)} / ${db.rules.limit} h</strong><div><i class="${r.alert==='正常'?'blue':r.alert==='临近上限'?'amber':'red'}" style="width:${Math.min(100,r.total/60/db.rules.limit*100)}%"></i></div></div>`,
        alertBadge(r.alert),h(r.leave)+' h',h(r.balance)+' h',
        `<div class="actions">${btn('personLogs','明细','link',`data-id="${r.p.id}"`)}${btn('leave','调休','link',`data-id="${r.p.id}"`)}</div>`
      ]);
  }
  function clock() {
    const summaries=workers().map(p=>sum(p.id));
    const alerts=summaries.filter(s=>s.alert!=='正常').length;
    const total=key=>h(summaries.reduce((a,r)=>a+r[key],0));
    const heads={summary:['人员 / 工号','所属点位','实到累计','待考勤','预计 / 周期上限','预警','已调休','期末可休','操作'],
      pending:['人员 / 工号','日期','工作点位','岗位','计划时间','预计时长','操作'],
      logs:['人员 / 工号','日期','工作点位 / 类型','实际时段','扣休','时长','调休增减','操作']};
    return head('小时考勤',exportBtn()+btn('leave',I('clock',17)+'登记调休','outline')+btn('work',I('plus')+'登记考勤','primary'),true)+
      `<section class="panel metrics compact">${stat('clock','净出勤累计',total('actual'),'小时','blue')}
      ${stat('board','待考勤班次',pendingRows().length,'人次','purple')}
      ${stat('switch','已用调休',total('leave'),'小时','green')}
      ${stat('alert','周期预警',alerts,'人','orange')}</section>
      <section class="panel"><div class="panel-head filters">
      ${tabs([['summary','周期汇总'],['pending','待考勤'],['logs','登记流水']],ui.tab,'tab')}<span class="spacer"></span>
      ${ui.tab==='summary'?check('alertOnly',ui.alertOnly,'仅看预警'):''}${search()}</div>
      ${table(heads[ui.tab],clockRows(),'当前没有匹配记录，可切换周期或清除筛选。')}</section>
      ${note(`预计工时 = 实际净出勤 + 待考勤班次。按 ${db.rules.days} 天周期、${db.rules.limit} h 上限、${db.rules.warning}% 提醒，仅供人工复核。调休不抵减已发生的工时。${btn('rules','调整规则','link')}`)}`;
  }
  function payData() {
    return W.ledger(db).filter(r=>W.inRange(r,period()) && match(person(r.pid)) && (!ui.site||r.site===ui.site)).reverse();
  }
  function aggregate(data) {
    const map=new Map();
    for(const row of data) {
      if(!map.has(row.pid)) map.set(row.pid,{pid:row.pid,actual:0,paid:0,bank:0,cents:0});
      const out=map.get(row.pid);
      for(const key of ['actual','paid','bank','cents']) out[key]+=row[key];
    }
    return [...map.values()].sort((a,b)=>b.cents-a.cents);
  }
  function wallet() {
    const data=payData();
    const amounts=aggregate(data);
    const total=key=>data.reduce((s,r)=>s+r[key],0);
    const detail=ui.payTab==='detail';
    const heads=detail?['人员 / 工号','日期','归属点位 / 岗位','计薪来源','实到','调休增减','计薪时长','时薪','模拟金额']:
      ['人员 / 工号','实到累计','调休净增减','计薪时长','模拟合计'];
    const rows=detail?data.map(r=>[nameCell(person(r.pid)),r.date,r.site+' · '+r.role,r.kind==='leave'?'调休兑付 #'+r.source:'出勤 #'+r.id,
      h(r.actual)+' h',h(r.bank)+' h',h(r.paid)+' h','¥'+r.rate,`<strong>${money(r.cents)}</strong>`]):
      amounts.map(r=>[nameCell(person(r.pid)),h(r.actual)+' h',h(r.bank)+' h',h(r.paid)+' h',`<strong>${money(r.cents)}</strong>`]);
    return head('计薪明细',btn('rules',I('sliders',16)+'计薪规则','outline')+btn('export',I('export',17)+'导出'+(detail?'明细':'汇总'),'primary'),true)+
      `<section class="panel metrics compact">${stat('users','计薪人数',amounts.length,'人','blue')}
      ${stat('clock','实到累计',h(total('actual')),'小时','purple')}
      ${stat('done','计薪时长',h(total('paid')),'小时','green')}
      ${stat('money','模拟合计',money(total('cents')),'','orange')}</section>
      <section class="panel"><div class="panel-head filters">${tabs([['detail','逐笔明细'],['total','按人汇总']],ui.payTab,'payTab')}<span class="spacer"></span>${siteFilter()}${search()}</div>
      ${table(heads,rows,'当前周期没有符合筛选条件的已登记考勤。')}</section>
      ${note('模拟金额按每笔计薪分钟 × 登记时岗位时薪 ÷ 60 四舍五入到分。转调休暂不计薪，使用时按最早积存的原岗位、原时薪兑付。未接入工资系统。')}`;
  }
  function modal(title,body,submit,fn,opts={}) {
    handler=fn;
    dialog.className=opts.wide?'large':'';
    dialog.innerHTML=`<form id="form"><div class="dialog-header"><h2 id="modal-title">${title}</h2>${iconBtn('cancel','close','关闭')}</div>
      <div class="dialog-body">${body}</div><div id="error" role="alert" hidden></div>
      ${submit?`<div class="dialog-actions">${btn('cancel','取消','outline')}<button type="submit" class="${opts.danger?'destructive':'primary'}">${submit}</button></div>`:''}</form>`;
    if(!dialog.open) dialog.showModal();
    $('.dialog-body').scrollTop=0;
  }
  const confirm=(title,text,label,fn,danger=false)=>modal(title,`<p>${text}</p>`,label,fn,{danger});
  function demand() {
    const site=ui.site||sites[0];
    modal('新增用工需求',`<div class="fields">
      ${field('工作点位',select('point',sites,site,'工作点位'))}
      ${field('岗位',select('job',W.sites[site],'','岗位'))}
      ${field('日期',dayInput())}${field('需求人数',input('count','number',2,'min="1" max="99"'))}
      ${times('08:00','14:00')}</div>${note('按同一自然日登记。创建后可查看可用人员，需另行确认排班。')}`,'创建需求',f=>{
        const date=f.get('date');
        commit({type:'demand',site:f.get('point'),role:f.get('job'),date,count:+f.get('count'),...readTime(f)},'需求已创建，请选择人员',()=>{
          ui.date=date;ui.site='';ui.gap=false;ui.shiftId=db.serial;
        });
        revealSelection();
      });
  }
  const readTime=f=>({start:f.get('start'),end:f.get('end')});
  function attendanceAction(id,pid) {
    return W.isLogged(db,id,pid)?badge('已考勤','green'):btn('work','登记考勤','link',`data-id="${id}" data-pid="${pid}"`);
  }
  function manage(id) {
    const s=W.getShift(db,id);
    modal('班次管理 · '+fmt(s.date),shiftInfo(s)+`<div class="subhead"><strong>已排人员</strong>${!s.people.length?btn('removeShift','删除需求','link danger',`data-id="${id}"`):''}</div>
      ${s.people.map(pid=>`<div class="member">${nameCell(person(pid))}<span>${person(pid).site}</span><span class="spacer"></span>
      ${attendanceAction(id,pid)}${W.isLogged(db,id,pid)?'':btn('unassign','移出','link danger',`data-id="${id}" data-pid="${pid}"`)}</div>`).join('') || '<p>暂未安排人员。</p>'}
      ${field('调整需求人数',input('count','number',s.count,`min="${Math.max(1,s.people.length)}" max="99"`))}`,'保存人数',
      f=>commit({type:'resize',id,count:+f.get('count')},'班次需求已更新'));
  }
  function showAll() {
    const s=selected();
    const all=W.candidates(db,s);
    savedPicks=ui.picks.slice();
    modal('共享工池匹配',shiftInfo(s)+`
      <div class="find-match"><label class="search">${I('search',16)}<input type="search" name="matchPerson" aria-label="搜索候选人" placeholder="姓名或工号"></label>
      ${select('reason',['全部人员','可排人员','时段冲突','转场不足','资格已过期','缺少培训'],'','匹配原因')}</div>
      <div class="subhead"><strong id="match-count"></strong><span id="picked-count">已选 ${ui.picks.length} 人</span></div>
      <div id="matches"></div>`,'返回看板',()=>{savedPicks=null;dialog.close();});
    function filterList() {
      const f=$('#form').elements;
      const query=f.matchPerson.value.trim().toLowerCase(), reason=f.reason.value;
      const visible=all.filter(({p,reasons})=>{
        if(!(p.name+code(p)).toLowerCase().includes(query)) return false;
        if(reason==='可排人员') return !reasons.length;
        if(reason==='缺少培训') return reasons.some(r=>r.includes('培训'));
        return reason==='全部人员'||reasons.some(r=>r.includes(reason));
      });
      const ok=visible.filter(c=>!c.reasons.length),blocked=visible.filter(c=>c.reasons.length);
      $('#match-count').textContent='可排 '+ok.length+' 人，暂不可排 '+blocked.length+' 人';
      $('#matches').innerHTML=visible.map(c=>candidate(c,true)).join('') || empty('没有匹配人员，请调整筛选。');
    }
    $('#form').elements.matchPerson.oninput=filterList;
    $('#form').elements.reason.onchange=filterList;
    filterList();
  }
  function review() {
    const s=selected();
    const people=W.candidates(db,s).filter(c=>ui.picks.includes(c.p.id));
    const alerts=people.filter(c=>c.alert!=='正常');
    modal('人工复核排班',shiftInfo(s)+`<p>${s.date} 将新增 ${people.length} 人，确认后还缺 ${remaining(s)-people.length} 人。</p>
      ${people.map(c=>`<div class="member">${nameCell(c.p)}<span>${c.p.site}</span><span class="spacer"></span><strong>${h(c.next)} h</strong>${alertBadge(c.alert)}</div>`).join('')}
      ${alerts.length?`<label class="warn-box"><input required type="checkbox">我已复核周期预警，仍确认本次安排。</label>`:''}
      ${note('已校验岗位培训、资格日期、可用时段、调休及转场。以上工时为安排后的周期预计值。')}`,
      '确认排班',()=>commit({type:'assign',id:s.id,pids:ui.picks},'已确认 '+people.length+' 人排班'));
  }
  function recruit() {
    modal('登记招聘候选人',`<div class="fields">${field('演示姓名',input('name','text','','maxlength="16" placeholder="仅填写虚构姓名"'),true)}
      ${field('所属点位',select('point',sites,ui.site,'所属点位'))}${field('意向岗位',select('target',W.roles,'','意向岗位'))}${times('06:00','22:00')}</div>
      ${note('开始和结束时间为每日可用时段。登记后进入招聘待办，需人工确认入职及培训。')}`,
      '登记候选人',f=>commit({type:'recruit',name:f.get('name'),site:f.get('point'),target:f.get('target'),...readTime(f)},'已加入招聘待办',()=>go('train')));
  }
  function train(pid) {
    const p=person(pid);
    modal('培训与资格登记',nameCell(p)+`<p>意向岗位为 ${p.target}，勾选已核验完成的岗位培训。</p>
      <div class="skills">${W.roles.map(role=>`<label class="tick"><input type="checkbox" name="skills" value="${role}" ${p.skills.includes(role)?'checked disabled':''}>${role}</label>`).join('')}</div>
      ${field('全部已培训岗位的资格有效至',dayInput(p.expiry>=ui.date?p.expiry:W.addDays(ui.date,180),'expiry'))}
      <label class="tick attest"><input type="checkbox" required>我已人工核实所选培训和资格有效期</label>`,'确认登记',f=>{
        if(f.get('expiry')<ui.date) throw Error('资格有效期不得早于当前查看日期');
        commit({type:'train',pid,skills:p.skills.concat(f.getAll('skills')),expiry:f.get('expiry')},'已更新培训与资格');
      });
  }
  function work(shiftId,pid) {
    const rows=pendingRows();
    if(!rows.length) return modal('登记考勤',empty('本周期已无待考勤班次，请先在调配看板确认排班。'));
    const values=rows.map(({s,p},i)=>[i,`${fmt(s.date)}  ${p.name}（${code(p)}） · ${s.site}  ${when(s)}`]);
    const selectedIndex=shiftId?rows.findIndex(({s,p})=>s.id===shiftId && p.id===pid):0;
    if(selectedIndex<0) throw Error('班次已登记或不在当前周期内');
    const first=rows[Math.max(0,selectedIndex)];
    modal('登记实际出勤',`<div class="fields">
      ${field('待考勤人员与班次',select('assignment',values,selectedIndex,'待考勤人员与班次'),true)}
      ${times(first.s.start,first.s.end)}
      ${field('扣除休息（分钟）',input('rest','number',0,'min="0" max="1439"'))}
      ${field('转调休（分钟）',input('bank','number',0,'min="0" max="1439"'))}
      </div><div id="calc"></div>
      ${note('允许按实际到离岗时间调整，不能与其他班次或调休重叠。登记后锁定时薪，转调休部分在使用时计薪。')}`,
      '确认登记',f=>{
        const {s,p}=rows[+f.get('assignment')];
        commit({type:'work',shiftId:s.id,pid:p.id,date:s.date,...readTime(f),rest:+f.get('rest'),bank:+f.get('bank')},
          '出勤已登记，计薪明细已更新',()=>{ui.tab='logs';ui.q='';});
      });
    function preview() {
      const f=new FormData($('#form')), {s}=rows[+f.get('assignment')],rate=db.rules.rates[s.role];
      const actual=W.duration({...readTime(f),rest:+f.get('rest')}), paid=actual-(+f.get('bank'));
      $('#calc').textContent=actual>0 && paid>=0?`${s.role} · ¥${rate}/h　净出勤 ${h(actual)} h　模拟计薪 ${money(Math.round(paid*Math.round(rate*100)/60))}`:'请核对时间、休息和转调休分钟数';
    }
    $('#form').oninput=preview;
    $('#form').elements.assignment.onchange=e=>{
      const {s}=rows[+e.target.value];
      $('#form').elements.start.value=s.start;
      $('#form').elements.end.value=s.end;
      $('#form').elements.rest.value=$('#form').elements.bank.value=0;
      preview();
    };
    preview();
  }
  function leave(pid) {
    const list=workers().map(p=>[p.id,`${p.name}（${code(p)}） · 期末可休 ${h(sum(p.id).balance)} h`]);
    modal('登记调休',`<div class="fields">
      ${field('人员',select('pid',list,pid||list[0]?.[0],'调休人员'),true)}
      ${field('调休日期',dayInput(),true)}${times('18:00','19:00')}</div>
      ${note('可使用此前已转入的余额，以调休发生时为准。不能与排班、出勤或其他调休重叠。')}`,'确认调休',f=>{
        const date=f.get('date');
        commit({type:'leave',pid:+f.get('pid'),date,...readTime(f)},'已扣减余额并生成调休计薪明细',()=>{
          ui.date=date;ui.tab='logs';ui.q='';
        });
      });
  }
  function rules() {
    const r=db.rules;
    modal('模拟规则设置',`<div class="fields">
      ${field('周期起算日',dayInput(r.anchor,'anchor'))}
      ${field('周期长度',select('days',[7,14,28].map(d=>[d,d+' 天']),r.days,'周期长度'))}
      ${field('周期工时上限（小时）',input('limit','number',r.limit,'min="1" max="672" step="0.5"'))}
      ${field('达到上限的多少比例预警（%）',input('warning','number',r.warning,'min="1" max="100"'))}
      ${field('跨点位最少转场（分钟）',input('travel','number',r.travel,'min="0" max="180"'))}</div>
      <h3>岗位时薪（元 / 小时）</h3><div class="fields rates">${W.roles.map((role,i)=>field(role,input('rate'+i,'number',r.rates[role],'min="0.01" max="1000" step="0.01"'))).join('')}</div>
      ${note('周期由起算日向前后等长划分。预警对全部数据生效，转场在新排班和登记出勤时校验，时薪仅用于后续登记。属于演示假设，不作合规判断。')}`,
      '保存规则',f=>{
        const rates=Object.fromEntries(W.roles.map((role,i)=>[role,+f.get('rate'+i)]));
        commit({type:'rules',rules:{anchor:f.get('anchor'),days:+f.get('days'),limit:+f.get('limit'),warning:+f.get('warning'),travel:+f.get('travel'),rates}},'模拟规则已更新');
      },{wide:true});
  }
  function exportFile() {
    let rows=[], name=pages[ui.page]+'-'+ui.date;
    const ids=p=>[code(p),p.name];
    if(ui.page==='board') {
      rows=[['日期','班次号','点位','岗位','开始','结束','需求人次','已排人次','缺口','已排人员及来源点位'],
        ...dayShifts().map(s=>[s.date,s.id,s.site,s.role,s.start,s.end,s.count,s.people.length,remaining(s),
          s.people.map(id=>code(person(id))+' '+person(id).name+'（'+person(id).site+'）').join('、')])];
    } else if(ui.page==='users'||ui.page==='train') {
      const pool=ui.page==='users'?workers():todo();
      rows=[['工号','姓名','点位','意向岗位','已培训岗位','每日开始','每日结束','资格有效至','状态'],
        ...pool.filter(p=>match(p) && (!ui.site||p.site===ui.site) && (!ui.status||stateOf(p)===ui.status) &&
          (!ui.role || p.skills.includes(ui.role) || (!p.skills.length && p.target===ui.role)))
          .map(p=>[...ids(p),p.site,p.target,p.skills.join('、'),p.start,p.end,p.expiry,stateOf(p)])];
    } else {
      const span=period();
      name=pages[ui.page]+'-'+span.start+'_'+span.end;
      if(ui.page==='wallet') {
        const data=payData();
        if(ui.payTab==='detail') {
          rows=[['工号','姓名','日期','流水号','来源出勤号','计薪归属点位','岗位','类型','开始','结束','实到分钟','调休增减分钟','计薪分钟','时薪（元）','模拟金额（元）'],
            ...data.map(r=>[...ids(person(r.pid)),r.date,r.id,r.source,r.site,r.role,r.kind==='work'?'出勤':'调休兑付',r.start,r.end,r.actual,r.bank,r.paid,r.rate,(r.cents/100).toFixed(2)])];
        } else {
          name+='-汇总';
          rows=[['工号','姓名','点位筛选','实到分钟','调休增减分钟','计薪分钟','模拟合计（元）'],
            ...aggregate(data).map(r=>[...ids(person(r.pid)),ui.site||'全部',r.actual,r.bank,r.paid,(r.cents/100).toFixed(2)])];
        }
      } else if(ui.tab==='summary') {
        name+='-周期汇总';
        rows=[['工号','姓名','所属点位','实到分钟','待考勤分钟','预计分钟','上限小时','预警状态','已调休分钟','期末可休分钟'],
          ...workers().filter(match).map(p=>({p,...sum(p.id)})).filter(r=>!ui.alertOnly || r.alert!=='正常')
            .map(r=>[...ids(r.p),r.p.site,r.actual,r.planned,r.total,db.rules.limit,r.alert,r.leave,r.balance])];
      } else if(ui.tab==='pending') {
        name+='-待考勤';
        rows=[['工号','姓名','日期','工作点位','岗位','开始','结束','计划分钟'],
          ...pendingRows().filter(r=>match(r.p)).map(({p,s})=>[...ids(p),s.date,s.site,s.role,s.start,s.end,W.duration(s)])];
      } else {
        name+='-登记流水';
        rows=[['工号','姓名','日期','类型','点位','岗位','开始','结束','休息分钟','时长分钟','调休增减分钟'],
          ...db.logs.filter(l=>W.inRange(l,span) && match(person(l.pid))).map(l=>[...ids(person(l.pid)),l.date,l.kind==='work'?'出勤':'调休',l.site,l.role,l.start,l.end,l.rest||0,W.duration(l),l.kind==='work'?l.bank:-W.duration(l)])];
      }
    }
    if(rows.length<=1) return toast('当前筛选下没有可导出的记录');
    const url=URL.createObjectURL(new Blob([W.csv(rows)],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');
    a.download='永润智配-合成数据-'+name+'.csv';
    a.href=url;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
    toast('已生成 '+(rows.length-1)+' 条 CSV 记录');
  }
  function go(page) {
    ui={...initial(),page,date:ui.date,shiftId:ui.shiftId};
    window.scrollTo(0,0);
  }
  function setDate(day) {
    if(!W.validDate(day)) throw Error('日期须在 2000 至 2099 年之间');
    ui.date=day;ui.picks=[];ui.shiftId=null;
    render();save();
  }
  const revealSelection=()=>{
    if(matchMedia('(max-width: 920px)').matches) $('#suggest')?.scrollIntoView({block:'start'});
    else $('.shift-row.selected')?.scrollIntoView({block:'nearest'});
  };
  function choose(input) {
    const pid=+input.value,s=selected();
    if(input.checked && ui.picks.length>=remaining(s)) {
      input.checked=false;
      throw Error('该班次还缺 '+remaining(s)+' 人，请先取消已选人员');
    }
    ui.picks=input.checked?[...new Set([...ui.picks,pid])]:ui.picks.filter(id=>id!==pid);
    if(dialog.open) {
      input.closest('.candidate').classList.toggle('picked',input.checked);
      $('#picked-count').textContent='已选 '+ui.picks.length+' 人';
      $('#error').hidden=true;
    }
    $('#suggest').innerHTML=recommend();
    if(!dialog.open) $('#suggest [name=pick][value="'+pid+'"]')?.focus({preventScroll:true});
  }
  function act(target) {
    const {action,page,key:k,value}=target.dataset;
    const id=+target.dataset.id,pid=+target.dataset.pid;
    switch(action) {
      case 'cancel': dialog.close();break;
      case 'nav': go(page);render();save();break;
      case 'tab': ui[k]=value;render();break;
      case 'prev': case 'next': setDate(W.addDays(ui.date,(action==='prev'?-1:1)*(['clock','wallet'].includes(ui.page)?db.rules.days:1)));break;
      case 'today':setDate(W.demoDate);break;
      case 'shift':
        if(id!==ui.shiftId) ui.picks=[];
        ui.shiftId=id;
        render();save();revealSelection();break;
      case 'clear':ui.gap=false;ui.site='';render();break;
      case 'all':showAll();break;
      case 'review':review();break;
      case 'demand':demand();break;
      case 'manage':manage(id);break;
      case 'removeShift':
        confirm('删除空班次','确认删除该用工需求？','确认删除',()=>commit({type:'removeShift',id},'已删除该需求'),true);break;
      case 'unassign':
        confirm('移出班次','确认将 '+escape(person(pid).name)+' 移出当前班次？人员仍保留在共享工池。','确认移出',()=>commit({type:'unassign',id,pid},'人员已移出班次'),true);break;
      case 'explain':
        modal('智能补位的计算规则',`<h3>先校验人员资格和时间</h3>
        <p>检查人工入职、岗位培训、资格截止日和每日可用时间。排除已在本班次、其他点位或本点位时段冲突、调休冲突，以及跨点位间隔少于 ${db.rules.travel} 分钟的人员。</p>
        <h3>再比较周期工时</h3><p>周期预计工时 = 已登记净出勤 + 待考勤排班。候选人卡片显示补位前后的小时数。按补位后工时从低到高排列，同工时优先本点位，再按工号排序。</p>
        <p>本周期 ${period().start} 至 ${period().end}，上限 ${db.rules.limit} 小时，达到 ${db.rules.warning}% 预警。预警只提醒复核。</p>
        ${note('使用本地确定性规则，不调用外部模型，不评估个人表现，不自动录用、排班或惩戒。')}`,'调整模拟规则',rules);break;
      case 'recruit':recruit();break;
      case 'hire':
        confirm('人工确认入职',`确认 ${escape(person(id).name)}（${code(person(id))}）已完成线下入职手续？接下来需人工登记 ${person(id).target} 培训。`,'确认已入职',()=>commit({type:'hire',pid:id},'入职已确认，请登记岗位培训'));break;
      case 'train':train(id);break;
      case 'availability': {
        const p=person(id);
        modal('每日可用时段',nameCell(p)+`<div class="fields">${times(p.start,p.end)}</div>`,'保存时段',
          f=>commit({type:'availability',pid:id,...readTime(f)},'可用时段已更新'));break;
      }
      case 'work': if(id) work(id,pid); else work(); break;
      case 'leave':leave(id);break;
      case 'personLogs':ui.q=code(person(id));ui.tab='logs';render();break;
      case 'undo':
        confirm('撤销考勤记录','确认撤销该笔记录并重算计薪与余额？如已有调休使用了这些工时，需先撤销调休。','确认撤销',()=>commit({type:'undo',id},'已撤销并重算计薪'),true);break;
      case 'rules':rules();break;
      case 'export':exportFile();break;
      case 'help':
        modal('永润智配 · 调度员演示',`<p>本地原型使用虚构人员与点位，示例日为 2026 年 12 月 15 日。浏览器只在本地保存操作，请勿输入真实个人资料。</p>
          <h3>从调配到计薪</h3><p>选择中央厨房配餐打包班次，查看候选人及冲突。勾选人员后复核并确认排班。</p>
          <p>进入小时考勤，在待考勤中登记出勤与转调休分钟。随后可在计薪明细查看并导出结果。</p>
          <div class="actions">${btn('rules',I('gear')+'模拟规则','outline')}${btn('reset',I('reset')+'重置示例','outline')}</div>`);break;
      case 'reset':
        confirm('重置示例数据','将覆盖本应用在当前浏览器中保存的所有人员、班次、考勤和规则。确认恢复为初始合成数据？','确认重置',()=>{
          db=workforceSample();ui=initial();dialog.close();
          try {previous=localStorage.getItem(key);writable=true;$('#storage-warning').hidden=true;} catch {}
          render();save();window.scrollTo(0,0);toast('已恢复示例数据');
        },true);break;
    }
  }
  document.addEventListener('click',event=>{
    const target=event.target.closest('[data-action]');
    if(!target) return;
    try {act(target);} catch(e) {showError(e);}
  });
  document.addEventListener('change',event=>{
    const el=event.target;
    try {
      if(el.name==='pick') return choose(el);
      if(el.name==='point' && $('#form')?.elements.job) {
        $('#form').elements.job.innerHTML=options(W.sites[el.value]);
      }
      if(dialog.open) return;
      if(el.name==='viewDate') {
        if(el.value) setDate(el.value);
        else el.value=ui.date;
      } else if(['site','gap','role','status','alertOnly'].includes(el.name)) {
        ui[el.name]=el.type==='checkbox'?el.checked:el.value;
        render();
      }
    } catch(e) {showError(e);}
  });
  document.addEventListener('input',event=>{
    if(event.target.name!=='q' || event.isComposing) return;
    const position=event.target.selectionStart;
    ui.q=event.target.value;
    render();
    const search=$('input[name=q]');
    search.focus({preventScroll:true});
    search.setSelectionRange(position,position);
  });
  document.addEventListener('compositionend',e=>{
    if(e.target.name==='q') e.target.dispatchEvent(new Event('input',{bubbles:true}));
  });
  dialog.addEventListener('input',()=>{ $('#error').hidden=true; });
  dialog.addEventListener('close',()=>{
    if(savedPicks) {
      ui.picks=savedPicks;
      savedPicks=null;
      $('#suggest').innerHTML=recommend();
    }
  });
  dialog.addEventListener('submit',event=>{
    event.preventDefault();
    try {handler?.(new FormData(event.target));} catch(e) {showError(e);}
  });
  dialog.addEventListener('click',e=>{
    if(e.target===dialog && (e.clientX<dialog.getBoundingClientRect().left || e.clientX>dialog.getBoundingClientRect().right ||
      e.clientY<dialog.getBoundingClientRect().top || e.clientY>dialog.getBoundingClientRect().bottom)) dialog.close();
  });
  load();
  render();
})();
