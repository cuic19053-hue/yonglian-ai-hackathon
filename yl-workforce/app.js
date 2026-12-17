(() => {
  'use strict';
  const W = window.Workforce;
  const P = window.DayPlanner;
  const D = window.Dispatch;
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
  let db, previous = null, writable=true, stale=false, timer, handler, savedPicks=null;
  const initial = () => ({
    page:'board', date:W.demoDate, site:'',gap:false, mode:'timeline', shiftId:101, picks:[],
    q:'', role:'', status:'', queue:'', tab:'summary', alertOnly:false, payTab:'detail',link:0,follow:null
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
  function currentArchive() {
    if (stale) return false;
    if (!writable) return true;
    try {
      const now=localStorage.getItem(key);
      if(now===previous) return true;
      // 另一个窗口只翻页时无需阻塞，比较已读存档的业务部分。
      if(now && JSON.stringify(JSON.parse(now)?.db)===JSON.stringify(previous?JSON.parse(previous)?.db:workforceSample())){
        previous=now;
        return true;
      }
    } catch { /* 存储已变化或无法读取，禁止用旧快照覆盖。 */ }
    stale=true;
    storageWarning('其他窗口已更改存档或已无法读取。本页暂停写入，请刷新后重新核对。');
    return false;
  }
  window.addEventListener('storage',e=>{ if (e.key===key || !e.key) currentArchive(); });
  function save() {
    if(!writable || !currentArchive()) return;
    const item=JSON.stringify({db,date:ui.date,page:ui.page,shiftId:ui.shiftId});
    try {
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
    if(!currentArchive()) throw Error('存档已变化，请刷新后重新核对班次。');
    const changed=cmd.type==='relief'?Relief.apply(db,cmd):W.change(db,cmd);
    const effects=payChanges(changed);
    if(effects.length && !$('#modal input[name=reviewPay]:checked')) {
      throw Error('其他调休的来源或金额将变化，请核对后再保存。');
    }
    if(!currentArchive()) throw Error('存档已变化，请刷新后重新核对班次。');
    db=changed;
    ui.follow=null;
    ui.link=0;
    if(after) after();
    ui.picks=[];
    dialog.close();
    render();
    if(ui.page==='board' && ui.follow) {
      const target=$('#linkage [data-action=locate]')||$('#linkage');
      target?.focus({preventScroll:true});
      $('#linkage')?.scrollIntoView({block:'nearest'});
      animatePreview('posted');
    }
    save();
    toast(stale?'存档已变化，操作未保存，请刷新':writable?message:'仅在本页临时生效，刷新将丢失');
  }
  const h=W.hours;
  const person=id=>W.getPerson(db,id);
  const period=()=>W.periodOf(db,ui.date);
  const sum=id=>W.summary(db,id,period());
  const fmt=day=>day.slice(5).replace('-','/');
  const when=s=>s.start+'–'+(s.overnight?'次日 ':'')+s.end;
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
  const times=(start,end,overnight=false)=>field('开始时间',input('start','time',start))+field('结束时间',input('end','time',end))+
    '<div class="wide night">'+check('overnight',overnight,'次日结束（跨午夜）')+'</div>';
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
  const trainingRoles=p=>[...new Set([p.target,...p.skills])];
  const stateOf=p=>{
    if(!p.hired) return '待入职';
    const values=(ui.role?[ui.role]:trainingRoles(p)).map(role=>W.validity(p,role,ui.date).status);
    return ['待培训','尚未生效','资格过期','即将到期'].find(k=>values.includes(k))||'已就绪';
  };
  const expiryText=p=>trainingRoles(p).map(role=>{
    const v=W.validity(p,role,ui.date);
    return role+' '+(v.until|| (v.from?v.from+' 起':'待培训'))+(v.status==='已就绪'?'':' · '+v.status);
  });
  const expiryHint=(p,s)=>{
    const v=W.validity(p,s.role,s.date);
    if(!v.valid) return '';
    return `<small class="${v.status==='即将到期'?'risk':''}">${s.role} 至 ${v.until}${v.status==='即将到期'?' · 请安排续训':''}</small>`;
  };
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
    document.body.classList.toggle('dispatch-page',ui.page==='board');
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
    if(ui.page==='board' && selected() && (ui.follow||ui.picks.length)) markRows(D.inspect(db,selected(),ui.picks));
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
    return `<section class="panel metrics" aria-label="当前筛选统计">
      ${stat('users','需求人次',demand,'人次','blue')}
      ${stat('done','已排人次',assigned,'人次','green')}
      ${stat('gap','待补缺口',gap,'人次','orange')}
      <div class="stat coverage"><div class="ring" style="--pct:${pct}%"></div><div><small>排班覆盖率</small><div class="stat-value">${demand?pct:'–'}<span>%</span></div></div></div>
      <div class="distribution"><div><strong>分时需求</strong><small><i></i>已排</small><small><i></i>缺口</small></div>
      <div class="chart"><div class="bars">${bars}</div><div class="axis">${Array.from({length:5},(_,i)=>String(Math.round(start+i*(end-start)/4)).padStart(2,'0')+':00').map(t=>`<span>${t}</span>`).join('')}</div></div></div>
    </section>`;
  }
  const responses = () => db.shifts.filter(s=>s.date===ui.date).flatMap(s=>s.people.map(pid=>
    ({s,p:person(pid),...W.receipt(db,s,pid)})));
  const pendingReplies = s => s.people.filter(pid=>W.receipt(db,s,pid).status==='待回执').length;
  const fullBadge = s => pendingReplies(s)?badge('待回执 '+pendingReplies(s),'amber'):badge('已排满','green');
  const replyButton = (s,pid) => {
    const r=W.receipt(db,s,pid);
    return btn('receipt',r.status,'link',`data-id="${s.id}" data-pid="${pid}"`);
  };
  function auditNotice(){
    const alerts=W.audit(db,ui.date);
    if(!alerts.length) return '';
    const people=new Set(alerts.map(r=>r.p.id)).size;
    const transit=alerts.filter(r=>r.reasons.some(reason=>reason.includes('转场不足'))).length;
    return `<div class="audit-strip">${I('alert',16)}<span>全日已有 ${people} 人、${alerts.length} 个已排人次需复核${transit?'，其中 '+transit+' 人次转场不足':''}</span>
      ${btn('audit','查看原因'+I('right',14),'link')}</div>`;
  }
  function auditDialog(){
    const rows=W.audit(db,ui.date);
    modal('已排风险 · 全部点位',`<div class="plan-scope">${ui.date} · 仅待考勤 ${btn('auditCsv','导出风险','link')}</div>
      ${rows.map(({s,p,reasons})=>`<div class="audit-row"><div>${nameCell(p)}${btn('manage',s.site+' '+when(s)+I('right',14),'link',`data-id="${s.id}"`)}</div>
        ${reasons.map(r=>`<p>${escape(r)}</p>`).join('')}</div>`).join('')}
      ${note('按受影响的已排人次列示，同一对转场可能涉及两班。先核实工时或转场条件，再从班次管理调整人员。试排不会清除这些风险。')}`,
      '',null,{wide:true});
  }
  const minuteText=n=>n>=60?Math.floor(n/60)+'小时'+(n%60?n%60+'分':''):n+'分钟';
  const marginText=t=>t.margin<0?'差 '+(-t.margin)+' 分钟':t.margin?'余 '+t.margin+' 分钟':'刚好赶到';
  const journey=t=>`${t.trip.route} · 间隔 ${t.trip.gap} 分钟，需 ${t.trip.required} 分钟，${marginText(t)}`;
  const pairTime=(s,day)=>s.date===day?when(s):fmt(s.date)+' '+when(s);
  function comparisonGraphic(s,t,state){
    const {axis,bars,band}=D.scale(s,t.s);
    const label=t.split?'午夜分段':t.overlap?'重叠 '+minuteText(t.overlap):t.trip?marginText(t):'时段可衔接';
    const lane=(shift,n)=>`<div class="lane-name"><strong>${shift.site}</strong><small>${t.split?when(shift):pairTime(shift,s.date)}</small></div>
      <div class="lane"><div class="rail" style="left:${bars[n].x}%;width:${bars[n].width}%">
        <span>${shift.role}</span></div></div>`;
    return `<div class="pair-chart ${state} ${t.overlap?'overlap':'travel'}">
      <div class="plot-axis">${axis.map(tick=>`<span class="${tick.midnight?'midnight':''}" style="left:${tick.x}%">${tick.label}</span>`).join('')}</div>
      ${lane(s,0)}${lane(t.s,1)}
      <div class="bands" aria-hidden="true">
        ${axis.map(tick=>`<i class="gridline ${tick.midnight?'midnight':''}" style="left:${tick.x}%"></i>`).join('')}
        <div class="band" style="left:${band.x}%;width:${band.width}%"></div>
        <svg class="link-drawing" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M${band.x} 23V50H${band.x+band.width}V77" pathLength="1"/>
        </svg>
        <b style="left:clamp(48px,${band.x+band.width/2}%,100% - 48px)">${label}</b>
      </div>
      <span class="sr-only">${label}</span>
    </div>`;
  }
  function scene(data){
    const s=selected();
    const posted=ui.follow?.[ui.link||0];
    const picks=ui.picks;
    const mark=`<svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h5c5 0 3 12 8 12h3M4 17h5c5 0 3-12 8-12h3"/><circle cx="4" cy="5" r="2.6" fill="#97efd2"/><circle cx="20" cy="5" r="2.6" fill="#ffc27e"/><circle cx="4" cy="17" r="2.6"/><circle cx="20" cy="17" r="2.6"/></svg>`;
    const title=`<h2>${mark}${posted?'登记结果':picks.length?'试选影响':'跨班联排'}</h2>`;
    if(!s) return '';
    const picked=data.links.filter(r=>picks.includes(r.pid) && !r.booked);
    const links=ui.follow|| (picked.length?picked:data.links);
    const index=ui.link<links.length?ui.link:0;
    const link=links[index];
    const first=posted?.from||link?.basis||s;
    const selectedNames=picks.map(pid=>code(person(pid))).join('、');
    const safe=picks.length && !data.losses.length;
    const label=posted?'已登记 · 待核回执':picks.length?'未写入 · '+(remaining(s)===picks.length?'可补齐':'还缺 '+(remaining(s)-picks.length)+' 人'):'当日全部点位';
    const counter=links.length>1?`<div class="scene-pages">
      ${btn('pairPrev',I('left',15),'','aria-label="上一组关联班次"')}<span>${index+1} / ${links.length}</span>
      ${btn('pairNext',I('right',15),'','aria-label="下一组关联班次"')}</div>`:'';
    const relayLink=posted||picks.length?'':btn('relay',Relay.roots(db,ui.date).length?'替补复检':'接力演练','relay-entry');
    const header=`<div class="scene-head">${title}<span>${label}</span>${relayLink}${counter}</div>`;
    const locate=target=>btn('locate',(dayShifts().some(r=>r.id===target.id)?'定位':'跨筛选查看')+target.site+I('right',14),'locate',`data-id="${target.id}"`);
    if(!link){
      const slices=W.parts(s);
      if(slices.length===2){
        const days=slices.map(part=>({...part,site:fmt(part.date),role:minuteText(W.duration(part))}));
        return header+`<div class="comparison safe split">${comparisonGraphic(days[0],{s:days[1],split:true},'safe')}</div>
          <div class="scene-bottom safe"><span>${s.site} · ${s.role}　${when(s)}，按开班日排班</span></div>`;
      }
      return header+`<div class="scene-blank">${s.site} · ${when(s)}<small>${remaining(s)?
        data.all.some(c=>!c.reasons.length)?'没有其他缺岗班次会失去无警报人选':'暂无可排人选，请核对培训、转场和工时':'本班已排满，请核对接单与出勤'}</small></div>`;
    }
    const p=person(link.pid);
    const chosen=picks.includes(link.pid);
    const lost=data.losses.find(r=>r.s.id===link.s.id);
    const left=posted?posted.left:lost?.left??link.before;
    const tone=posted?'posted':link.margin<0?'shortfall':safe?'safe':chosen && link.reason?'loss':'neutral';
    let info='', chip='';
    if(posted){
      chip='已排';
      info=posted.summary;
    } else if(link.assigned){
      chip=link.margin<0?'转场不足':link.booked?'已排转场':'衔接已排';
      info=(link.actual?'含实际打卡 · ':'')+journey(link);
    } else {
      chip=link.reason?link.before===1?'唯一人选':'共享人选':'可连排';
      const other=link.s.site+' '+link.s.start;
      if(!link.reason) info=link.trip?journey(link):'两班可连排，合排后工时无警报';
      else if(chosen) info=`${other} 无警报人选 <b>${link.before} → <em>${left}</em></b>${left===0?'，缺 '+remaining(link.s)+' 人':''}`;
      else if(safe) {
        chip='仍可选';
        info=`试选 ${selectedNames}，${code(p)} 仍可补${link.s.site}。其他班人选不变`;
      }
      else info=link.before===1?`派往${s.site}，${other} 将失去唯一无警报人选`:
        `派往${s.site}，${other} 无警报人选 ${link.before} → ${link.before-1}`;
      if(link.reason && !link.overlap) info+=' · '+escape(link.reason);
    }
    return header+`<div class="comparison ${tone}">${comparisonGraphic(first,link,tone)}
        <div class="link-person">${A(p.id)}<div><strong>${escape(p.name)}</strong> <small>${code(p)}</small></div>
          <span>${chip}</span></div></div>
      <div class="scene-bottom ${tone}"><span>${info}</span>${posted?locate(link.s):
        picks.length?btn('unpick','撤回试选','locate'):link.assigned?'':locate(link.s)}</div>`;
  }
  function markRows(data){
    const impacted=(ui.follow||data?.losses||[]).map(x=>x.s.id);
    for(const row of el('.shift-row')){
      const hit=impacted.includes(+row.dataset.id);
      row.classList.toggle('affected',hit);
      const hint=row.querySelector('.row-hint');
      if(hint) hint.textContent=hit?(ui.follow?'已变动':'试选影响'):'';
    }
  }
  function animatePreview(mode){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) return;
    // 只为新绘制的结果做过渡，不靠计时器修改选择或业务记录。
    const animate=(selector,frames,duration)=>el(selector).forEach(node=>{
      node.getAnimations().forEach(a=>a.cancel());
      node.animate(frames,{duration,easing:'cubic-bezier(.23,.8,.22,1)'});
    });
    animate('.link-drawing path',[{strokeDashoffset:1},{strokeDashoffset:0}],510);
    animate('.scene-bottom>span,.trial-effect',[{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'none'}],330);
    animate('.band',[{transform:'scaleX(.04)',opacity:.45},{transform:'scaleX(1)',opacity:1}],480);
    animate('.shift-row.affected .block',
      [{transform:'translateY(-50%) scale(.96)',opacity:.55},{transform:'translateY(-50%) scale(1)',opacity:1}],380);
    animate('.trial-shift.changed,.scene-bottom em',[{opacity:.5,transform:'scale(.96)'},{opacity:1,transform:'none'}],360);
    if(mode==='reset') animate('.selected .site-icon',[{transform:'scale(.8)'},{transform:'scale(1)'}],320);
  }
  function board() {
    const waiting=responses().filter(r=>r.status==='待回执').length+W.changesForDay(db,ui.date).filter(e=>!e.notice).length;
    const data=selected()?D.inspect(db,selected(),ui.picks):null;
    return head('当日排班',btn('inbox',I('users',16)+'接单与借调'+(waiting?' · '+waiting:''),'outline inbox-btn')+exportBtn()+btn('demand',I('plus')+'新增需求','outline')+
      btn('relief','缺席预案','outline relief-btn')+btn('plan',I('switch',17)+'全日试排','primary plan-btn'))+nightNotice()+
      (data?'':btn('relay','替补复检与演练','link'))+
      `<section class="workspace ${data?'':'no-shifts'}">
        ${data?`<section id="linkage" aria-label="当日班次关联" tabindex="-1">${scene(data)}</section>`:''}
        <div class="board-side">${data?`<aside class="panel suggest" aria-label="当前班次与补位人选" id="suggest">${recommend(data)}</aside>`:''}
        <div class="overview">${metrics()}${auditNotice()}</div></div>
        <div class="panel rota">
        <div class="panel-head"><h2>点位排班表</h2>${siteFilter()}<span class="spacer"></span>${check('gap',ui.gap,'仅看缺口')}
        ${tabs([['timeline',I('timeline',16)+'时间轴'],['list',I('list',16)+'列表']],ui.mode,'mode')}</div>
        ${schedule()}
      </div></section>`;
  }
  function nightNotice() {
    const carry=db.shifts.filter(s=>s.date!==ui.date && W.lastDay(s)===ui.date && (!ui.site||s.site===ui.site));
    if(!carry.length && !dayShifts().some(s=>s.overnight)) return '';
    return `<div class="night-note">按开班日统计，时间轴和分时图仅画至午夜。${carry.map(s=>
      btn('origin',`前夜 ${s.site} 至 ${s.end}（缺 ${remaining(s)}）`,'link',`data-id="${s.id}"`)).join('')}</div>`;
  }
  function schedule() {
    const shifts=dayShifts();
    if(!shifts.length) return empty(ui.site||ui.gap?'暂无符合条件的班次，请调整筛选。':'当天暂无班次，可新增用工需求。')+
      `<div class="center">${ui.site||ui.gap?btn('clear','清除筛选','outline'):btn('demand','新增需求','outline')}</div>`;
    const start=Math.min(6,...shifts.map(s=>Math.floor(W.minutes(s.start)/120)*2));
    const end=Math.max(22,...shifts.map(s=>s.overnight?24:Math.ceil(W.minutes(s.end)/120)*2));
    const units=(end-start)/2;
    const ticks=Array.from({length:units+1},(_,i)=>`<span style="left:${100*i/units}%">${String(start+i*2).padStart(2,'0')}:00</span>`).join('');
    const list=ui.mode==='list';
    return `<div class="schedule ${ui.mode}" style="--unit:${100/units}%"><div class="schedule-header shift-grid">
      <span>点位 / 岗位</span>${list?'<div class="times-list">班次时间<span>时长</span><span>已排 / 需求</span></div>':`<div class="ticks">${ticks}</div>`}<span>已排人员</span><span>状态</span></div>
      ${shifts.map(s=>{
        const gap=remaining(s),active=ui.shiftId===s.id;
        const left=(W.minutes(s.start)/60-start)*100/(end-start),width=(s.overnight?1440-W.minutes(s.start):W.duration(s))*100/(60*(end-start));
        const short=width<33;
        const details=`<div class="times-list">${when(s)}<span>${h(W.duration(s))} 小时</span><span>${s.people.length} / ${s.count}</span></div>`;
        const people=s.people.slice(0,3).map(pid=>A(pid)).join('');
        const label=`${s.site} ${s.role} ${when(s)} 已排 ${s.people.length} 人，缺 ${gap} 人`;
        return `<div class="shift-grid shift-row ${active?'selected':''} ${tone(s.site)}" data-action="shift" data-id="${s.id}">
          <button type="button" class="site-cell" aria-label="选择${label}" aria-pressed="${active}">${siteIcon(s.site)}<span><strong>${s.site}</strong><small>${s.role}${s.overnight?' · 跨日':''}</small></span></button>
          ${list?details:`<div class="track" title="${label}">${s.overnight?`<span class="night-label">${when(s)}</span>`:''}<div class="block ${short?'short':''}" style="left:${left}%;width:${width}%"><b>${s.overnight?'':when(s)}</b><span>${I('users',13)}${s.people.length}/${s.count}</span></div></div>`}
          <div class="stack" title="${s.people.map(id=>escape(person(id).name)).join('、')}">${people}${s.people.length>3?'<i>+'+(s.people.length-3)+'</i>':''}${!people?'<small>待安排</small>':''}</div>
          <div class="status"><span class="row-hint"></span>${gap?badge('缺 '+gap+' 人','orange'):fullBadge(s)}${iconBtn('manage','right','管理'+s.site+s.role+'班次',`data-id="${s.id}"`)}</div>
          <small class="mobile-time">${when(s)}　已排 ${s.people.length}/${s.count}</small>
        </div>`;
      }).join('')}</div>`;
  }
  function shiftInfo(s) {
    return `<div class="shift-info"><div><strong>${s.site} <span>·</span> ${s.role}</strong>${remaining(s)?badge('缺 '+remaining(s)+' 人','orange'):fullBadge(s)}</div>
      <small>${I('clock',15)}${when(s)}<i></i>${h(W.duration(s))} 小时<i></i>已排 ${s.people.length}/${s.count} 人</small></div>`;
  }
  function annotate(s) {
    return D.inspect(db,s,ui.picks).all;
  }
  function riskLine(losses) {
    return (losses||[]).map(({s,left,before,lost})=>
      `<small class="risk ${left?'':'critical'}">${s.site} ${s.start} · 无警报人选 ${before} → ${left}${left===0?'，会失去最后人选':''}。${lost.map(l=>code(person(l.pid))+' '+escape(l.reason)).join('、')}</small>`).join('');
  }
  function candidate(c,full=false) {
    const {p,reasons,local,next,current,alert}=c;
    const picked=ui.picks.includes(p.id);
    const blocked=reasons.length>0;
    const loadLabel=c.loads.map(l=>(c.loads.length>1?fmt(l.key)+' 起 ':'周期 ')+h(l.current)+' → '+h(l.next)+' h').join('<br>');
    const line=blocked?escape(reasons.join('，')):`${loadLabel}${alert!=='正常'?'<em>'+alert+'</em>':''}`;
    const threat=c.losses?.find(r=>!r.left)||c.losses?.[0];
    const tag=blocked?'':threat?badge(threat.left?'共享':'他班唯一',threat.left?'amber':'red'):
      alert!=='正常'?badge('须复核','amber'):badge('无争用','green');
    const trip=c.trips?.[0];
    const summary=threat?`<small class="risk ${threat.left?'':'critical'}">${threat.s.site} ${threat.s.start} · 人选 ${threat.before} → ${threat.left}${c.losses.length>1?' 等 '+c.losses.length+' 班':''}</small>`:'';
    return `<label class="candidate ${picked?'picked':''} ${blocked?'blocked':''} ${!blocked&&!full?'pick-card':''}">
      ${!blocked&&!full?`<span draggable="true" class="drag-person" data-pid="${p.id}" title="拖到本班试选，也可以点选">${A(p.id)}</span>`:A(p.id)}
      <span class="bio"><span><strong>${escape(p.name)}</strong><small>${code(p)}</small>${tag}</span>
      <small>${local?'本点位':p.site} · ${line}</small>${!blocked && (full || W.validity(p,selected().role,ui.date).status==='即将到期')?expiryHint(p,selected()):''}${full?riskLine(c.losses):summary}${trip?`<small class="trip-line">${full?journey(trip):trip.s.site+' '+trip.s.start+' · 转场'+marginText(trip)}</small>`:''}${full?`<small>${code(p)} · ${when(p)} · ${p.skills.join('、') || '待培训'}</small>`:''}</span>
      ${blocked?'':`<input type="checkbox" name="pick" value="${p.id}" ${picked?'checked':''} aria-label="选择${escape(p.name)}">`}</label>`;
  }
  function reviewButton() {
    return btn('review',I('done',18)+`复核排班${ui.picks.length?'（'+ui.picks.length+' 人）':''}`,'primary review',ui.picks.length?'':'disabled');
  }
  function recommend(data) {
    const s=selected();
    const top=`<div class="panel-head"><h2>${I('users',20)}${s&&!remaining(s)?'班次人员':'选人补位'}</h2><span class="spacer"></span>${btn('explain',I('info',15)+'推荐规则','link muted')}</div>`;
    if(!s) return top+empty('从排班表选择一个班次');
    const all=data?.all||annotate(s);
    const valid=all.filter(c=>!c.reasons.length);
    const ready=valid.filter((c,i)=>i<3 || ui.picks.includes(c.p.id));
    const count=valid.filter(c=>c.alert==='正常').length;
    const manage=btn('manage','管理班次'+I('right',14),'link',`data-id="${s.id}"`);
    return top+shiftInfo(s)+`<div class="suggest-body">${remaining(s)?`
      <div class="subhead"><strong>${count===1?'唯一无警报人选':`无警报 <span>${count}</span> 人`}</strong>${manage}</div>
      <div class="candidates">${ready.map(c=>candidate(c)).join('') || empty('暂无可用人员，可查看未通过原因。')}</div>
      <div class="pick-actions">${ui.picks.length?btn('unpick','撤回试选','outline'):''}${reviewButton()}</div>
      <div class="candidate-actions">${btn('all','查看全部人员与冲突'+I('right',14),'link')}${btn('recruit','按缺口招聘','link',`data-id="${s.id}"`)}</div>
      <small class="footnote">${I('shield',14)}仅供调度参考，接单须另核实</small>`:`
      <div class="subhead"><strong>已排人员</strong>${manage}</div>
      ${s.people.map(id=>`<div class="member">${nameCell(person(id))}<span class="spacer"></span>${replyButton(s,id)}${attendanceAction(s.id,id)}</div>`).join('')}
      ${btn('manage','管理班次','outline full',`data-id="${s.id}"`)}`}</div>`;
  }
  function users() {
    const onboard=ui.page==='train';
    const pool=onboard?todo():workers();
    const states=[onboard?'待入职':'已就绪','待培训','资格过期','即将到期','尚未生效'];
    const results=pool.filter(p=>match(p) && (!ui.site||p.site===ui.site) && (!ui.status||stateOf(p)===ui.status) &&
      (!ui.role || trainingRoles(p).includes(ui.role)));
    return head(onboard?'招聘与培训待办':'共享临时工池',exportBtn()+btn('recruit',I('plus')+'登记候选人','primary'))+
      `<section class="panel">
        <div class="panel-head filters">${search()}${siteFilter()}${filter('role',W.roles,ui.role,'全部岗位')}${filter('status',states,ui.status,'全部状态')}<span class="spacer"></span><small>共 ${results.length} 人</small></div>
        ${table(['人员 / 工号','所属点位','意向岗位','已培训岗位','每日可用','分岗位有效期','状态','操作'],results.map(p=>{
          const status=stateOf(p);
          const edit=btn('availability','可用时段','link',`data-id="${p.id}"`);
          const action=btn(!p.hired?'hire':'train',!p.hired?'确认入职':status==='资格过期'?'资格复核':p.skills.length?'补充培训':'培训登记','link',`data-id="${p.id}"`);
          const origin=db.shifts.find(s=>s.id===p.originId);
          const back=origin?btn('origin','回到 '+fmt(origin.date)+' '+origin.start,'link',`data-id="${origin.id}"`):'';
          return [nameCell(p),p.site,p.target,p.skills.join('、')||'—',when(p),expiryText(p).join('<br>'),badge(status,status==='已就绪'?'green':status==='资格过期'?'red':'amber'),`<div class="actions">${edit}${action}${back}</div>`];
        }),onboard?'当前筛选下没有待办事项。':'暂无符合条件的工友。')}
      </section>
      ${note(onboard?'列出待入职、意向岗位待培训及资格过期、尚未生效或今明两日到期的人员。入职由调度员人工确认，培训登记后可在共享工池查看。':'工池包含各点位已入职人员。排班会逐班核验岗位培训、资格有效期和时间冲突。') }`;
  }
  const punchTimes=segments=>segments.map(t=>fmt(t.date)+' '+(t.start||'缺上班卡')+'–'+
    (t.overnight?'次日 ':'')+(t.end||'缺下班卡')).join(' / ');
  const punchStatus=d=>d.segments.some(t=>!t.start || !t.end)?'待补卡':'待核对';
  const punchNote=d=>d.voided?'作废暂存 #'+d.voided+' · '+d.ref:
    `暂存 #${d.id} · ${punchTimes(d.segments)} · 休 ${d.rest} 转 ${d.bank}${d.nextRest||d.nextBank?'，次日休 '+d.nextRest+' 转 '+d.nextBank:''} · ${d.ref}`;
  const piecesText=l=>l.pieces?l.pieces.map(when).join(' / '):when(l);
  function pendingRows() {
    return db.shifts.filter(s=>W.during(s,period()).length).flatMap(s=>s.people.filter(id=>!W.isLogged(db,s.id,id))
      .map(pid=>({s,p:person(pid),draft:W.punchDraft(db,s.id,pid)}))).sort((a,b)=>Number(!!b.draft)-Number(!!a.draft) ||
        (a.s.date+a.s.start).localeCompare(b.s.date+b.s.start));
  }
  function clockRows() {
    if(ui.tab==='pending') return pendingRows().filter(({p})=>match(p)).map(({s,p,draft})=>[nameCell(p),s.date,s.site,s.role,
      when(s)+(draft?`<small class="punch-note">${escape(punchTimes(draft.segments))}</small>`:''),h(W.periodMinutes(s,period()))+' h',attendanceAction(s.id,p.id)]);
    if(ui.tab==='logs') return db.logs.flatMap(l=>W.during(l,period())).filter(l=>match(person(l.pid)))
      .sort((a,b)=>b.id-a.id).map(l=>[nameCell(person(l.pid)),l.date,l.kind==='work'?l.site+' · '+l.role:badge('调休','purple'),escape(piecesText(l)),
        (l.rest||0)+' 分钟',h(W.duration(l))+' h',h(l.kind==='work'?l.bank:-W.duration(l))+' h',
        `<div class="actions">${btn('correct','更正 #'+l.id,'link',`data-id="${l.id}"`)}${btn('undo','撤销','link danger',`data-id="${l.id}"`)}</div>`]);
    return workers().filter(match).map(p=>({p,...sum(p.id)})).filter(r=>!ui.alertOnly || r.alert!=='正常')
      .sort((a,b)=>b.total-a.total).map(r=>[
        nameCell(r.p),r.p.site,h(r.actual)+' h',h(r.planned)+' h',`<div class="load"><strong>${h(r.total)} / ${db.rules.limit} h</strong><div><i class="${r.alert==='正常'?'blue':r.alert==='临近上限'?'amber':'red'}" style="width:${Math.min(100,r.total/60/db.rules.limit*100)}%"></i></div></div>`,
        alertBadge(r.alert),h(r.leave)+' h',h(r.balance)+' h',
        `<div class="actions">${btn('account','个人对账','link',`data-id="${r.p.id}"`)}${btn('personLogs','明细','link',`data-id="${r.p.id}"`)}${btn('leave','调休','link',`data-id="${r.p.id}"`)}</div>`
      ]);
  }
  function clock() {
    const drafts=pendingRows().filter(x=>x.draft);
    const summaries=workers().map(p=>sum(p.id));
    const alerts=summaries.filter(s=>s.alert!=='正常').length;
    const total=key=>h(summaries.reduce((a,r)=>a+r[key],0));
    const heads={summary:['人员 / 工号','所属点位','实到累计','待考勤','预计 / 周期上限','预警','已调休','期末可休','操作'],
      pending:['人员 / 工号','日期','工作点位','岗位','完整计划时间','本周期时长','操作'],
      logs:['人员 / 工号','日期','工作点位 / 类型','实际时段','扣休','时长','调休增减','操作']};
    return head('小时考勤',exportBtn()+btn('leave',I('clock',17)+'登记调休','outline')+btn('work',I('plus')+'登记考勤','primary'),true)+
      `<section class="panel metrics compact">${stat('clock','净出勤累计',total('actual'),'小时','blue')}
      ${stat('board','待考勤班次',pendingRows().length,'人次','purple')}
      ${stat('switch','已用调休',total('leave'),'小时','green')}
      ${stat('alert','周期预警',alerts,'人','orange')}</section>
      ${drafts.length?`<div class="audit-strip"><span>本周期有 ${drafts.length} 人次暂存打卡，仍按计划预留，未入账。</span>${btn('punchList','查看待补与待核','link')}</div>`:''}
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
    const account=pid=>btn('account','个人对账','link',`data-id="${pid}"`);
    heads.push('全部点位');
    const rows=detail?data.map(r=>[nameCell(person(r.pid)),r.date,r.site+' · '+r.role,r.kind==='leave'?'调休兑付 #'+r.source:'出勤 #'+r.id,
      h(r.actual)+' h',h(r.bank)+' h',h(r.paid)+' h','¥'+r.rate,`<strong>${money(r.cents)}</strong>`,account(r.pid)]):
      amounts.map(r=>[nameCell(person(r.pid)),h(r.actual)+' h',h(r.bank)+' h',h(r.paid)+' h',`<strong>${money(r.cents)}</strong>`,account(r.pid)]);
    return head('计薪明细',btn('rules',I('sliders',16)+'计薪规则','outline')+btn('export',I('export',17)+'导出'+(detail?'明细':'汇总'),'primary'),true)+
      `<section class="panel metrics compact">${stat('users','计薪人数',amounts.length,'人','blue')}
      ${stat('clock','实到累计',h(total('actual')),'小时','purple')}
      ${stat('done','计薪时长',h(total('paid')),'小时','green')}
      ${stat('money','模拟合计',money(total('cents')),'','orange')}</section>
      <section class="panel"><div class="panel-head filters">${tabs([['detail','逐笔明细'],['total','按人汇总']],ui.payTab,'payTab')}<span class="spacer"></span>${siteFilter()}${search()}</div>
      ${table(heads,rows,'当前周期没有符合筛选条件的已登记考勤。')}</section>
      ${note('模拟金额按每笔计薪分钟 × 登记时岗位时薪 ÷ 60 四舍五入到分。转调休暂不计薪，使用时按最早积存的原岗位、原时薪兑付。未接入工资系统。')}`;
  }
  function logDescription(l){
    if(!l) return '已撤销';
    const detail=l.kind==='work'?W.parts(l).map(p=>fmt(p.date)+' 休 '+p.rest+' 转 '+p.bank).join('、'):'使用调休';
    return `${l.date} ${l.segments?punchTimes(l.segments):when(l)} · ${detail} · ${W.duration(l)} 分钟`+
      (l.punchRef?' · '+l.punchRef:'');
  }
  function roundingText(g) {
    const entries=g.items.map(r=>`${fmt(r.date)} #${r.id}（${r.paid} 分钟 · ${money(r.cents)}）`).join(' + ');
    const diff=g.cents-g.combined;
    return `来源 ${g.sourceDate} #${g.source} · ¥${g.rate}/h。${entries}。本期逐笔兑付 ${money(g.cents)}，同来源日合并 ${g.paid} 分钟试算 ${money(g.combined)}，逐笔${diff>0?'多':'少'} ${Math.abs(diff)} 分钱。`;
  }
  function accountDialog(pid){
    const p=person(pid),a=W.statement(db,pid,period());
    const entry=(r,i)=>`<div class="pay-entry"><div><strong>${r.date}　${r.kind==='work'?'出勤':'调休'} #${r.id}</strong>
      <b>${money(r.cents)}</b></div>
      <small>${r.pieces?'分段出勤':when(r)} · ${r.site} · ${r.role}</small>
      <p>${escape(payFormula(r))}</p>
      <small>${r.paid} ÷ 60 × ${r.rate} 元/小时 = ${money(r.cents)}（按分取整）</small></div>`;
    modal('个人对账 · 模拟',`<div class="plan-scope">${nameCell(p)}${btn('accountCsv',I('export',15)+'导出个人对账','link',`data-id="${pid}"`)}</div>
      <small>${period().start} 至 ${period().end} · 本人全部点位</small>
      <div class="balance-box"><div><small>实际净出勤</small><strong>${h(a.actual)} h</strong></div><div><small>计薪时长</small><strong>${h(a.paid)} h</strong></div>
        <div><small>模拟合计</small><strong>${money(a.cents)}</strong></div></div>
      <div class="account-lines">
        <p>实勤 ${a.actual} + 待考勤 ${a.planned} = 预计 ${a.total} 分钟</p>
        <p>实勤 ${a.actual} − 转休 ${a.banked} + 兑付 ${a.leave} = 计薪 ${a.paid} 分钟</p>
        <p>期初可休 ${a.opening} + 转入 ${a.banked} − 已休 ${a.leave} = 期末可休 ${a.balance} 分钟</p>
      </div>
      ${a.plans.length?`<details><summary>待考勤 ${a.planned} 分钟，暂不计薪</summary>
        ${a.plans.map(s=>`<p>${s.date} · ${s.site} ${when(s)} · ${W.duration(s)} 分钟 ${W.punchDraft(db,s.id,pid)?badge('打卡待核','amber'):''}</p>`).join('')}</details>`:''}
      ${a.punchNotes.length?`<details><summary>打卡暂存历史 · 不计入流水</summary>${a.punchNotes.map(d=>`<p>班 #${d.shiftId} · ${escape(punchNote(d))}</p>`).join('')}</details>`:''}
      <h3>逐笔计算</h3>${a.rows.map(entry).join('')||'<p>本期没有计薪流水。</p>'}
      ${a.rounding.length?`<h3>调休取整差异 · 仅对照</h3>${a.rounding.map(g=>`<div class="pay-entry">${escape(roundingText(g))}</div>`).join('')}
        <small>模拟合计沿用逐笔取整，差额未入账。</small>`:''}
      ${a.reallocations.length?`<h3>调休来源变化 · 不重复计薪</h3>${a.reallocations.map(r=>`<div class="pay-entry">${escape(payChangeText(r))}</div>`).join('')}`:''}
      ${a.history.length?`<h3>更正与撤销 · 整笔记录</h3>${a.history.map(r=>`<div class="pay-entry"><strong>#${r.before.id} · ${escape(r.ref)}</strong>
        <p>原　${escape(logDescription(r.before))}<br>现　${escape(logDescription(r.after))}</p></div>`).join('')}`:''}
      ${note('调休按原出勤先后兑付。时间以分钟为准，金额逐笔四舍五入到分。仅供合成数据核对，未发薪。')}`,
      '',null,{wide:true});
  }
  function accountCsv(pid){
    const p=person(pid),a=W.statement(db,pid,period());
    const common=[code(p),p.name,period().start,period().end];
    const rows=[['工号','姓名','周期起','周期止','类型','日期','原流水号','点位','岗位','开始','结束','实勤分钟','待考勤分钟','计薪分钟','时薪','模拟金额','扣休分钟','转休增减分钟','来源日期','来源出勤号','计算或更正详情'],
      [...common,'合成汇总','','','全部','','','',a.actual,a.planned,a.paid,'',(a.cents/100).toFixed(2),'',a.banked-a.leave,'','',
        `期初可休 ${a.opening} + 转入 ${a.banked} − 使用 ${a.leave} = 期末 ${a.balance} 分钟`],
      ...a.rows.map(r=>[...common,r.kind==='work'?'出勤':'调休兑付',r.date,r.id,r.site,r.role,r.start,r.end,r.actual,'',r.paid,r.rate,(r.cents/100).toFixed(2),r.rest,r.bank,r.sourceDate,r.source,payFormula(r)]),
      ...a.plans.map(s=>[...common,'待考勤',s.date,s.id,s.site,s.role,s.start,s.end,'',W.duration(s),'','','','','','','',W.punchDraft(db,s.id,pid)?'打卡待核，暂不计薪':'仅计划，不计薪']),
      ...a.punchNotes.map(d=>[...common,'打卡历史（未计入）',d.date,'',...Array(13).fill(''),'班 #'+d.shiftId+' · '+punchNote(d)]),
      ...a.rounding.map(g=>[...common,'调休取整差异（仅对照）',...Array(15).fill(''),roundingText(g)]),
      ...a.reallocations.map(r=>[...common,'调休来源变更',r.date,r.id,...Array(13).fill(''),payChangeText(r)]),
      ...a.history.map(r=>[...common,'整笔变更',r.before.date,r.before.id,r.before.site,r.before.role,...Array(11).fill(''),
        r.ref+' · '+logDescription(r.before)+' → '+logDescription(r.after)])];
    downloadRows('个人对账-'+code(p)+'-'+period().start,rows);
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
      ${times('08:00','14:00')}</div>${note('夜班勾选次日结束，按开班日派人，跨周期按午夜拆分工时。')}`,'创建需求',f=>{
        const date=f.get('date');
        commit({type:'demand',site:f.get('point'),role:f.get('job'),date,count:+f.get('count'),...readTime(f)},'需求已创建，请选择人员',()=>{
          ui.date=date;ui.site='';ui.gap=false;ui.shiftId=db.serial;
        });
        revealSelection();
      });
  }
  const readTime=f=>({start:f.get('start'),end:f.get('end'),overnight:f.has('overnight')});
  function attendanceAction(id,pid) {
    const draft=W.punchDraft(db,id,pid);
    return W.isLogged(db,id,pid)?badge('已考勤','green'):btn('work',draft?punchStatus(draft):'登记考勤','link',`data-id="${id}" data-pid="${pid}"`);
  }
  function manage(id) {
    const s=W.getShift(db,id);
    modal('班次管理 · '+fmt(s.date),shiftInfo(s)+`<div class="subhead"><strong>已排人员</strong>${!s.people.length?btn('removeShift','删除需求','link danger',`data-id="${id}"`):''}</div>
      ${s.people.map(pid=>`<div class="member">${nameCell(person(pid))}<span>${person(pid).site}</span><span class="spacer"></span>
      ${replyButton(s,pid)}${attendanceAction(id,pid)}${W.isLogged(db,id,pid)?'':btn('unassign','移出','link danger',`data-id="${id}" data-pid="${pid}"`)}</div>`).join('') || '<p>暂未安排人员。</p>'}
      ${field('调整需求人数',input('count','number',s.count,`min="${Math.max(1,s.people.length)}" max="99"`))}`,'保存人数',
      f=>commit({type:'resize',id,count:+f.get('count')},'班次需求已更新'));
  }
  const proof = () => field('合成凭据号或说明',input('ref','text','','maxlength="40" placeholder="仅填写模拟编号或虚构说明"'),true);
  function inbox() {
    const rows=responses();
    const blocked=W.exclusions(db).filter(e=>e.date===ui.date);
    const notices=W.changesForDay(db,ui.date);
    const openNotices=notices.filter(e=>!e.notice);
    const statuses=['待回执','原表未核','回执齐','补位限制','撤班待告知','已核告知'];
    const counts=statuses.map(k=>k==='补位限制'?blocked.length:k==='撤班待告知'?openNotices.length:
      k==='已核告知'?notices.length-openNotices.length:rows.filter(r=>r.status===k).length);
    const filterOptions=statuses.map((k,i)=>[k,k+' '+counts[i]]);
    const show=openNotices.length?'撤班待告知':counts[0]?'待回执':blocked.length?'补位限制':counts[2]?'回执齐':'原表未核';
    modal('接单与借调',`<div class="plan-scope">${ui.date} · 全部点位 ${btn('eventCsv','导出当日变更','link')}</div>
      ${btn('personal',I('board',16)+'查看个人班单'+I('right',14),'personal-open')}
      <div class="inbox-filters">${select('phase',filterOptions,show,'回执状态')}
        ${filter('actor',Object.entries(W.responseRoles),'','全部待办方')}
        <input name="who" type="search" placeholder="工号或点位" aria-label="工号或点位"></div>
      <div id="contacts"></div>${note('排班已占用时段。原表未核表示缺少回复记录。回执齐也须另登实勤。这里仅转录合成回执，不联系本人。') }`,
      '',null,{wide:true});
    function list(){
      const f=new FormData($('#form')), phase=f.get('phase'), role=f.get('actor'), q=f.get('who').trim().toLowerCase();
      const match=(p,s)=>(code(p)+p.name+p.site+s.site+s.role).toLowerCase().includes(q);
      $('#form').elements.actor.disabled=!['待回执','原表未核'].includes(phase);
      if(phase==='撤班待告知'||phase==='已核告知'){
        $('#contacts').innerHTML=notices.filter(e=>!!e.notice===(phase==='已核告知') && match(person(e.pid),e))
          .map(e=>`<div class="contact">${nameCell(person(e.pid))}<div>原班 #${e.shiftId} · ${e.site}
            <small>${e.role} ${when(e)} · 变更 #${e.id}</small></div>
            ${btn('notice',e.notice?'纠正误录':'核对告知','link',`data-id="${e.id}"`)}</div>`).join('')||empty('当前没有匹配的撤班告知');
        return;
      }
      const html=phase==='补位限制'?blocked.filter(e=>match(person(e.pid),e)).map(e=>
        `<div class="contact">${nameCell(person(e.pid))}<div>${e.site} · ${when(e)}<small>${W.releaseReasons[e.reason]} · ${escape(e.ref)}</small></div>
        ${btn('restore','恢复候选','link',`data-id="${e.id}"`)}</div>`).join(''):
        rows.filter(r=>r.status===phase && (phase==='回执齐'||!role||r.missing.includes(role)) && match(r.p,r.s))
          .map(({s,p,missing})=>`<div class="contact">${nameCell(p)}<div>${p.site===s.site?s.site:p.site+' → '+s.site} · ${s.role} ${when(s)}
            <small>${missing.length?'待 '+missing.map(k=>W.responseRoles[k]).join('、'):'回执已齐'}${W.isLogged(db,s.id,p.id)?' · 已登记出勤':''}</small></div>
            ${btn('receipt','核对','link',`data-id="${s.id}" data-pid="${p.id}"`)}</div>`).join('');
      $('#contacts').innerHTML=html||empty('当前条件下没有记录');
    }
    $('#form').oninput=list;
    list();
  }
  const itineraryButton=pid=>btn('itinerary',I('export',14)+'个人班单 TXT','link',`data-id="${pid}"`);
  function employeeState(s){
    return s.status==='原表未核'?'原表未核':s.missing.includes('employee')?'暂排 · 待本人接单':'本人已接';
  }
  function personal(){
    const roster=db.people.map(p=>({p,it:W.itinerary(db,p.id,ui.date)}))
      .filter(x=>x.it.active.length || x.it.removed.length)
      .sort((a,b)=>Number(!!b.it.removed.length)-Number(!!a.it.removed.length) ||
        Number(b.it.active.some(s=>s.status!=='原表未核'))-Number(a.it.active.some(s=>s.status!=='原表未核')));
    const options=roster.map(({p})=>[p.id,code(p)+' · '+p.name]);
    modal('个人班单',`<div class="plan-scope">${ui.date} · 合成数据 ${btn('inbox','返回接单与借调','link')}</div>
      ${roster.length?field('选择工号',select('employee',options,options[0][0],'选择工号')):empty('当日没有在排或已撤回的班次')}
      <div id="personal" aria-live="polite"></div>`);
    if(!roster.length) return;
    const employee=$('#form').elements.employee;
    function show(){
      const {p,it}=roster.find(x=>x.p.id===+employee.value);
      const card=(t,removed)=>{
        const pending=removed?[]:t.missing.filter(k=>k!=='employee').map(k=>W.responseRoles[k]);
        const state=removed?'已撤班':employeeState(t);
        return `<article class="duty ${removed?'removed':state==='本人已接'?'accepted':'tentative'}">
          <div>${badge(state,removed?'gray':state==='本人已接'?'green':'amber')}<small>${fmt(t.date)} · #${t.id}</small></div>
          <strong>${when(t)}</strong>${t.site} · ${t.role}
          <small>${removed?'原安排已移出，请核对最新班单':t.status==='回执齐'?'各方回执齐':t.status==='原表未核'?'请联系主管核对原班':'待核实'+(pending.length?' · '+pending.join('、'):'本人接单')}</small>
          ${!removed && estimateHint(t,p)?'<small class="relay-hot">'+estimateHint(t,p)+'</small>':''}
          ${t.trip?`<small class="trip-line">${journey({trip:t.trip,margin:t.trip.gap-t.trip.required})}</small>`:''}</article>`;
      };
      $('#personal').innerHTML=`<div class="member">${nameCell(p)}<span class="spacer"></span>${itineraryButton(p.id)}</div>
        ${it.active.map(t=>card(t,false)).join('')||'<p>当日没有在排班次。</p>'}
        ${it.removed.map(t=>card(t,true)).join('')}
        ${note('只读快照。本人已接仅表示录过线下回复，还要核对借出与现场回执。未通知本人。')}`;
    }
    employee.onchange=show;show();
  }
  function itineraryText(pid) {
    const it=W.itinerary(db,pid,ui.date);
    const lines=['永润智配 · 合成数据 · 个人班单',code(person(pid))+'　'+ui.date,
      '此为本地排班快照，未发送。请以线下核实的最新安排为准。','','当前安排'];
    if(!it.active.length) lines.push('当日暂无安排');
    for(const s of it.active){
      const t=s.trip;
      if(t) lines.push(`转场 ${t.route} · 需 ${t.required} 分钟，最早 ${t.earliest} 到${t.required>t.gap?'，请立即联系主管核对':''}`);
      lines.push(`#${s.id} · ${s.date} ${when(s)} · ${s.site} ${s.role}`);
      lines.push([...new Set([employeeState(s),s.status]),...s.missing.map(k=>'待核实'+W.responseRoles[k]),s.logged?'已登出勤':'未登出勤'].join(' / '));
      const hint=estimateHint(s,person(pid));
      if(hint) lines.push(hint);
    }
    if(it.removed.length) lines.push('','已撤回的安排',...it.removed.map(s=>`已撤班 #${s.id} · ${s.date} ${when(s)} · ${s.site} ${s.role}`));
    lines.push('','有冲突或无法到岗，请及时联系现场主管。');
    return lines.join('\r\n');
  }
  function noticeDialog(id){
    const e=W.changesForDay(db,ui.date).find(x=>x.id===id);
    const assigned=db.shifts.some(s=>s.id===e.shiftId && s.people.includes(e.pid));
    modal(e.notice?'纠正告知记录':'核对撤班告知',`<div class="plan-scope">${nameCell(person(e.pid))}${itineraryButton(e.pid)}</div>
      <p>变更 #${e.id} · ${e.date} 原班 ${e.site} ${e.role} ${when(e)}</p>
      ${assigned?badge('该班已重新指派，请核对最新安排','amber'):''}
      <pre class="itinerary">${escape(itineraryText(e.pid))}</pre>${proof()}
      <label class="tick attest"><input type="checkbox" name="verified" required>${e.notice?'确认告知记录误录，重新列入待办':'已人工核对线下告知凭据，仅记录结果，不代替本人接单'}</label>`,
      e.notice?'恢复待告知':'登记告知',f=>commit({type:'notice',id,retract:!!e.notice,ref:f.get('ref'),verified:f.has('verified')},'已更新告知记录，未发送消息'));
  }
  function receiptDialog(id,pid) {
    const s=W.getShift(db,id),p=person(pid);
    const r=W.receipt(db,s,pid);
    const choices=[['','选择已核实的回复或更正项'],...r.roles.map(k=>[k,(r.replies[k]?'撤回误录 · ':'录入 · ')+W.responseRoles[k]])];
    modal('核对线下回执',shiftInfo(s)+`<div class="member">${nameCell(p)}${p.site}<span class="spacer"></span>
      ${W.isLogged(db,id,pid)?badge('已登记出勤','green'):btn('unassign','移出 / 无法到岗','link danger',`data-id="${id}" data-pid="${pid}"`)}</div>
      ${r.roles.map(k=>`<div class="reply-line"><span>${W.responseRoles[k]}${k==='loan'?' · '+p.site:''}</span><strong>${r.replies[k]?'已录 · '+escape(r.replies[k].ref):'待核实'}</strong></div>`).join('')}
      <div class="plan-scope">${s.date} · 当前安排 ${itineraryButton(pid)}</div>
      ${field('本次操作',select('actor',choices,'','回执操作'))}${proof()}
      <label class="tick attest"><input type="checkbox" name="verified" required>我已核对上述模拟凭据，仅转录线下结果，不代替当事人确认</label>
      ${note('如拒单、借出不同意或无法到岗，请移出并选择原因。已考勤须先核对考勤。') }`,
      '保存记录',f=>{
        const role=f.get('actor');
        if(!role) throw Error('请选择本次核实的回执');
        commit({type:'reply',id,pid,role,ref:f.get('ref'),verified:f.has('verified'),retract:!!r.replies[role]},'已保存回执记录');
      });
  }
  function release(id,pid) {
    const s=W.getShift(db,id),p=person(pid);
    const reasons=Object.entries(W.releaseReasons).filter(([k])=>k!=='denied'||s.site!==p.site);
    modal('移出班次',shiftInfo(s)+`<div class="member">${nameCell(p)}${p.site}</div>
      ${btn('relief','先看缺席预案 →','link',`data-id="${id}" data-pid="${pid}"`)}
      ${field('原因',select('reason',reasons,'mistake','移出原因'))}<div id="release-ref"></div>
      ${note('排班调整后可重新选择。本班拒单仅限本班。借出未同意暂不推荐重叠时段的跨点工作。临时无法到岗暂不推荐所有重叠班次。均不影响其他日期的无关班次。') }`,
      '确认移出',f=>commit({type:'unassign',id,pid,reason:f.get('reason'),ref:f.get('ref')},'缺口已重开，可重新试排',()=>{
        ui.shiftId=id;ui.site='';ui.gap=false;
      }),{danger:true});
    $('#form').elements.reason.onchange=e=>$('#release-ref').innerHTML=e.target.value==='mistake'?'':proof();
  }
  function restoreDialog(id) {
    const e=W.exclusions(db).find(x=>x.id===id);
    modal('恢复候选资格',nameCell(person(e.pid))+`<p>${e.date} ${when(e)} · ${W.releaseReasons[e.reason]}。请先核实情况已变化。解除本条限制后仍须重验资格、冲突、工时及回执，不自动排班。</p>${proof()}`,
      '解除本条限制',f=>commit({type:'restoreCandidate',id,ref:f.get('ref')},'已恢复候选，未自动指派'));
  }
  function exportEvents() {
    const names={book:'排班',reply:'录入回执',retract:'撤回误录',release:'移出',restore:'解除限制',notice:'撤班告知',reopen:'撤回告知记录'};
    downloadRows('接单与变更-'+ui.date,[['变更序号','开班日','班次','点位','时段','工号','所属点位','动作','回执方','移出原因','合成说明','移出前状态','关联变更序号','预警复核'],
      ...(db.events||[]).filter(e=>e.date===ui.date).map(e=>[e.id,e.date,e.shiftId,e.site,when(e),code(person(e.pid)),person(e.pid).site,
        e.kind==='eta'?(e.delay?'预报晚到 '+e.delay+' 分钟':'撤回迟到预报'):names[e.kind],W.responseRoles[e.actor],W.releaseReasons[e.reason],e.ref,e.previous,e.source||e.cover?.source,e.reviewed?'是':''])]);
  }
  function showAll() {
    const s=selected();
    const all=annotate(s);
    savedPicks={picks:ui.picks.slice(),link:ui.link,follow:ui.follow};
    modal('共享工池匹配',shiftInfo(s)+`
      <div class="find-match"><label class="search">${I('search',16)}<input type="search" name="matchPerson" aria-label="搜索候选人" placeholder="姓名或工号"></label>
      ${select('reason',['全部人员','可排人员','时段冲突','转场不足','资格已过期','资格尚未生效','缺少培训','超过周期上限','可用时段',...Object.values(W.releaseReasons).slice(1)],'','匹配原因')}</div>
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
    const losses=P.impact(db,P.openings(db,ui.date),s,ui.picks);
    modal('人工复核排班',shiftInfo(s)+`<p>${s.date} 将新增 ${people.length} 人，确认后还缺 ${remaining(s)-people.length} 人。</p>
      ${people.map(c=>`<div class="member">${nameCell(c.p)}<span>${c.p.site}</span><span class="spacer"></span><strong>${c.loads.map(l=>(c.loads.length>1?fmt(l.key)+' 起 ':'')+h(l.next)+' h').join('<br>')}</strong>${alertBadge(c.alert)}</div>`).join('')}
      ${losses.length?`<div class="review-risk"><strong>对其他缺岗班次的影响</strong>${riskLine(losses)}${btn('plan','对比全日试排','link')}</div>`:''}
      ${alerts.length?`<label class="warn-box"><input name="reviewed" required type="checkbox">我已复核周期预警，仍确认本次安排。</label>`:''}
      ${note('已校验岗位培训、资格日期、可用时段、调休及转场。以上工时为安排后的周期预计值。')}`,
      '登记排班',f=>commit({type:'assign',id:s.id,pids:ui.picks,reviewed:f.has('reviewed')},'已排 '+people.length+' 人，请核对接单情况',()=>{
        if(losses.length) ui.follow=losses.sort((a,b)=>a.left-b.left).map(loss=>followEffect(loss,s));
      }));
  }
  function followEffect(loss,from) {
    const target=W.getShift(db,loss.s.id);
    const left=W.candidates(db,target).filter(c=>!c.reasons.length && c.alert==='正常').length;
    const ids=loss.lost.map(r=>code(person(r.pid))).join('、');
    return {...D.interval(db,from,target),from,s:target,pid:loss.lost[0].pid,left,
      summary:`${ids} 已排${from.site}。${target.site}${remaining(target)?
        '无警报人选 '+loss.before+' → '+left+'，还缺 '+remaining(target)+' 人':'已补齐'}`};
  }
  const planNames = {local:'逐班补位', global:'全日统筹', replan:'调整暂排'};
  const trial = () => P.compare(db,ui.date,selected()?.id);
  function planDay(which='global') {
    const result=trial(), plan=result[which], prior=W.audit(db,ui.date).length;
    if(!result.needed) return modal('全日试排',empty('当天所有点位均无缺口。'));
    const available=plan.rows.length && !plan.conflicts && !plan.moved;
    const diff=result.global.cross-result.local.cross;
    const first=selected();
    const effects=D.effects(db,result.groups,plan);
    const priority=D.effects(db,result.groups,result.local).find(r=>r.unfilled);
    if(priority) effects.sort((a,b)=>b.unfilled-a.unfilled ||
      Number(b.from.id===priority.s.id)-Number(a.from.id===priority.s.id));
    const impact=effects[0];
    const effect=impact?`<div class="trial-effect ${impact.unfilled?'warning':''}">
      <strong>${impact.lost.map(r=>code(person(r.pid))).join('、')} → ${impact.from.site} ${impact.from.start}</strong>
      <span>${impact.s.site} ${impact.s.start} 失去上述人选，${impact.unfilled?'仍缺 '+impact.unfilled+' 人':'由其他人补齐'}</span></div>`:'';
    const item=(v,label)=>`<span><b>${v}</b>${label}</span>`;
    const body=`<div class="plan-scope">${ui.date} · 全部点位 · 缺 ${result.needed} 人次 ${btn('peakTrial','核对高峰缺岗','link')}${btn('planCsv',I('export',15)+'导出对照','link')}</div>
      <div class="comparisons">${Object.keys(planNames).filter(k=>result[k]).map(k=>{
        const a=result[k];
        return btn('plan',`<strong>${planNames[k]}</strong>${item(a.gap,'未补')}${item(a.conflicts,'新冲突')}${item(a.cross,'新跨点')}${item(a.moved,'锁定班变动')}`,
          'plan-option '+(k===which?'chosen':''),`data-value="${k}" aria-pressed="${k===which}"`);
      }).join('')}</div>
      <p class="delta">${result.local.gap===result.global.gap?'逐班与统筹补位人数相同':`全日统筹可多补 ${result.local.gap-result.global.gap} 人次`}，${diff>0?'多借 '+diff+' 人次':diff<0?'少借 '+(-diff)+' 人次':'跨点不变'}。${result.replan?`另可调整 ${result.replan.drops.length} 人次暂排，再补 ${result.global.gap-result.replan.gap} 人次。`:''}</p>
      ${effect}
      ${prior?`<div class="prior-risk">原排 ${prior} 人次需复核，未计入新冲突。${btn('audit','查看','link')}</div>`:''}
      ${result.limited?badge('已到搜索上限，仅列当前找到的方案','amber'):''}
      <div class="subhead"><strong>${planNames[which]} · 新增 ${plan.rows.length}${plan.drops.length?'，撤回 '+plan.drops.length:''} 人次</strong>${badge('尚未写入','blue')}</div>
      ${plan.drops.length?`<div class="review-risk"><strong>需撤回的暂排 · 尚无任何回复</strong>
        ${plan.drops.map(r=>{const s=W.getShift(db,r.id);return `<p>${code(person(r.pid))} · ${s.site} ${s.role} ${when(s)}</p>`;}).join('')}
        <label class="tick attest"><input name="reviewMoves" type="checkbox" required>已核实无人回复，允许撤回以上暂排，另行线下告知</label></div>`:''}
      ${result.groups.filter(({s})=>remaining(s)||plan.drops.some(r=>r.id===s.id)).map(({s})=>{
        const added=plan.rows.filter(row=>row.id===s.id).map(({pid})=>person(pid));
        const missing=plan.missing.find(m=>m.s.id===s.id);
        return `<div class="trial-shift ${impact?.s.id===s.id?'changed':''}"><div><strong>${s.site} · ${s.role}</strong><small>${when(s)}　原缺 ${remaining(s)} 人</small></div>
          <div>${added.map(p=>`<div>${code(p)} ${escape(p.name)} ${badge(p.site===s.site?'本点位':'借自'+p.site,p.site===s.site?'gray':'blue')}</div>`).join('')}
          ${missing?`<div>${badge('仍缺 '+missing.count+' 人','orange')}<small>${missing.reasons.map(([k,n])=>k+' '+n+' 人').join('、')}</small></div>`:''}</div></div>`;
      }).join('')}
      ${note(`逐班从${first&&remaining(first)?first.site+' '+first.start:'首个缺口'}开始，按预计工时取人。全日统筹只补空位，优先少缺岗，再少跨点。调整暂排仅可撤回未获任何回复的新增安排。各方案排除预警，锁定原表、已回复、已考勤和人工预警复核的安排。按开班日计算，不受点位筛选或手动勾选影响。试排没有联系员工。`)}`;
    modal('全日试排',body,available?'登记'+planNames[which]+'方案':'',f=>{
      commit({type:'applyPlan',date:ui.date,rows:plan.rows,drops:plan.drops,reviewMoves:f.has('reviewMoves')},'已登记 '+plan.rows.length+' 人次，请线下核实接单',()=>{
        ui.site='';ui.gap=false;
        if(impact) ui.follow=effects.map(x=>followEffect(x,x.from));
        else ui.shiftId=plan.missing[0]?.s.id||plan.rows[0].id;
      });
    },{wide:true});
    animatePreview('plan');
    $('.plan-option.chosen').focus({preventScroll:true});
  }
  function exportPlan() {
    const result=trial();
    const rows=[['试排未确认','日期','方案','班次号','点位','岗位','时段','新排工号','来源点位','仍缺人次','全日未补','新增硬冲突','新增跨点人次','打乱锁定班次','搜索限制','撤回暂排工号']];
    for(const [key,label] of Object.entries(planNames)) {
      const plan=result[key];
      if(!plan) continue;
      for(const {s} of result.groups) {
        const drops=plan.drops.filter(r=>r.id===s.id);
        const people=plan.rows.filter(r=>r.id===s.id).map(r=>person(r.pid));
        rows.push(['仅试排',ui.date,label,s.id,s.site,s.role,when(s),people.map(code).join('、'),people.map(p=>p.site).join('、'),
          remaining(s)+drops.length-people.length,plan.gap,plan.conflicts,plan.cross,plan.moved,result.limited?'达到上限':'未触发',drops.map(r=>code(person(r.pid))).join('、')]);
      }
    }
    downloadRows('全日试排-'+ui.date,rows);
  }
  function recruit(originId) {
    const origin=originId?W.getShift(db,originId):null;
    modal('登记招聘候选人',`<div class="fields">${field('演示姓名',input('name','text','','maxlength="16" placeholder="仅填写虚构姓名"'),true)}
      ${field('所属点位',select('point',sites,origin?.site||ui.site,'所属点位'))}${field('意向岗位',select('target',W.roles,origin?.role||'','意向岗位'))}${times(origin?.start||'06:00',origin?.end||'22:00',origin?.overnight)}</div>
      ${note('开始和结束时间为每日可用时段。登记后进入招聘待办，需人工确认入职及培训。')}`,
      '登记候选人',f=>commit({type:'recruit',name:f.get('name'),site:f.get('point'),target:f.get('target'),originId:origin?.site===f.get('point')&&origin.role===f.get('target')?origin.id:null,...readTime(f)},'已加入招聘待办',()=>go('train')));
  }
  function train(pid) {
    const p=person(pid);
    modal('培训与资格登记',nameCell(p)+`<p>意向岗位为 ${p.target}。只勾选本次已核实的岗位，其他岗位有效期不变。</p>
      <div class="skills">${W.roles.map(role=>{
        const v=W.validity(p,role,ui.date);
        return `<label class="tick"><input type="checkbox" name="skills" value="${role}"><span>${role}<small>${v.until?'至 '+v.until:v.status}</small></span></label>`;
      }).join('')}</div>
      <div class="fields">${field('生效日',dayInput(ui.date,'from'))}
      ${field('有效至（含当日）',dayInput(W.addDays(ui.date,180),'expiry'))}</div>
      <label class="tick attest"><input type="checkbox" required>我已人工核实所选培训和资格有效期</label>`,'确认登记',f=>{
        commit({type:'train',pid,skills:f.getAll('skills'),from:f.get('from'),expiry:f.get('expiry')},'已更新所选岗位，请复核班次',()=>{
          if(p.originId && db.shifts.some(s=>s.id===p.originId) && W.qualifiedFor(person(pid),W.getShift(db,p.originId))) openOrigin(p.originId);
        });
      });
  }
  function openOrigin(id){
    const s=W.getShift(db,id);
    go('board');ui.date=s.date;ui.shiftId=id;
  }
  const payTotal = rows => rows.reduce((sum,r)=>sum+r.cents,0);
  const payFormula = r => r.kind==='work'?
    (r.pieces?piecesText(r)+'，打卡合计 ':'')+
    `${r.actual+r.rest} − 休息 ${r.rest} = 实勤 ${r.actual}，减转休 ${r.bank} = 计薪 ${r.paid} 分钟（${h(r.paid)} h）`+
    (r.punchRef?' · '+r.punchRef:''):
    `兑付 ${r.paid} 分钟，来自 ${r.sourceDate} ${r.role} #${r.source}`;
  const payChanges=after=>(after.reallocations||[]).slice(db.reallocations?.length||0);
  function payChangeText(r){
    const describe=parts=>parts.map(x=>`${x.site} #${x.source}（${x.sourceDate}）${x.paid} 分钟`).join(' + ')+
      '，合计 '+money(payTotal(parts));
    return `${r.action} #${r.trigger} 影响 ${r.date} 调休 #${r.id}。原为 ${describe(r.before)} → 改为 ${describe(r.after)}`;
  }
  function payReview(changes) {
    if(!changes.length) return '';
    return `<div class="review-risk"><strong>后续调休将重新分配</strong>
      ${changes.map(r=>`<p>${escape(payChangeText(r))}</p>`).join('')}
      <label class="tick attest"><input type="checkbox" name="reviewPay" required>已核对受影响的调休来源和模拟金额</label></div>`;
  }
  function undoDialog(id) {
    const cmd={type:'undo',id};
    const changes=payChanges(W.change(db,cmd));
    modal('撤销考勤 #'+id,`<p>撤销整笔记录，跨日的两段一并撤销。出勤撤销后恢复原班计划。仅修正分钟时请使用更正，保留原时薪。</p>${payReview(changes)}`,
      '确认撤销',()=>commit(cmd,'已撤销并重算计薪'),{danger:true});
  }
  function punchWarnings(log,original) {
    const shift=W.getShift(db,log.shiftId);
    const x=W.punchReview(shift,log,original);
    const warnings=[];
    if(x.gap) warnings.push(`<div><strong>首末跨度 ${x.span} − 段间离岗 ${x.gap} = 打卡 ${x.gross} 分钟</strong></div>`);
    if(x.extra) warnings.push(`<div class="review-risk"><strong>打卡超出计划 ${x.extra} 分钟</strong>
      ${x.reviewDate?`<p>下班卡为 ${W.addDays(log.date,1)} ${log.end}，请排除次日上班卡。</p>
        ${check('reviewDate',false,'已核对跨日下班卡的日期和方向')}`:'请核对实际到离岗时间。'}</div>`);
    if(x.reviewRest) warnings.push(`<div class="review-risk"><strong>原单扣休 ${x.oldRest} 分钟，本次另扣 ${x.rest} 分钟</strong>
      <p>原单若已含段间离岗，请从段内扣休中剔除这部分。</p>
      ${check('reviewRest',false,'已核实段内扣休未重复包含离岗时间')}</div>`);
    return warnings.join('');
  }
  function previewLog(cmd,original) {
    const calc=$('#calc');
    try {
      const after=W.change(db,cmd.segments?{...cmd,verified:true,reviewDate:true,reviewRest:true,ref:'预览'}:original?{...cmd,ref:'预览'}:cmd);
      const id=original?.id||after.serial;
      const all=W.ledger(after), rows=all.filter(r=>r.id===id);
      const old=W.ledger(db).filter(r=>r.pid===rows[0].pid);
      const log=after.logs.find(l=>l.id===id);
      calc.innerHTML=(log.kind==='work'?punchWarnings(log,original):'')+
        rows.map(r=>`<div><strong>${r.date}　${r.role} · ¥${r.rate}/h</strong><br>${escape(payFormula(r))}<br>模拟计薪 ${money(r.cents)}</div>`).join('')+
        (original||rows.length>1?`<div>本笔合计 ${original?money(payTotal(old.filter(r=>r.id===id)))+' → ':''}${money(payTotal(rows))}</div>`:'')+
        payReview(payChanges(after));
    } catch(e) { calc.textContent=e.message; }
  }
  function estimateHint(s,p){
    const source=W.activeBook(db,s.id,p.id);
    const delay=source && W.forecastFor(db,source.id);
    if(!delay || W.isLogged(db,s.id,p.id)) return '';
    return '曾预报晚到 '+delay+' 分钟（预计 '+Relief.timing(s,delay).at+'）。请核对实际打卡，预报不计入实勤。';
  }
  function punchEditor(s,p,original,edited) {
    const shiftId=s.id,pid=p.id, draft=W.punchDraft(db,shiftId,pid);
    const base=draft||edited||original||{};
    const tomorrow=W.addDays(s.date,1);
    const late=base.date===tomorrow;
    const rows=base.segments||[base.start!==undefined?base:{date:s.date,start:'',end:''}];
    const mins=(key,label,value)=>field(label,input(key,'number',value||0,'min="0" max="1439"'));
    const controls=day=>`<div class="punch-mins" id="${day?'following':'opening'}"><strong>${fmt(day?tomorrow:s.date)}</strong>
      ${mins(day?'nextRest':'rest','段内扣休（分）',day?(late?base.rest:base.nextRest):late?0:base.rest)}
      ${mins(day?'nextBank':'bank','转调休（分）',day?(late?base.bank:base.nextBank):late?0:base.bank)}</div>`;
    modal(original?'分段更正 #'+original.id:'分段与补卡',`<div class="punch-head">${nameCell(p)}
      <div>${s.site} · ${s.role}<br>${s.date}　${when(s)}</div></div>
      ${estimateHint(s,p)?'<div class="relief-alert">'+estimateHint(s,p)+'</div>':''}
      ${draft?`<div class="prior-risk"><span>${escape(punchNote(draft))}</span>${btn('voidPunch','作废暂存','link')}</div>`:''}
      <p class="punch-tip">按到岗顺序填写。${original?'整笔替换，保留原时薪。':'漏卡请留空并暂存，补齐前整班不入账。'}</p>
      <div id="punch-rows"></div>
      ${btn('morePunch',I('plus',15)+'增加一段','link')}
      <div class="punch-totals">
        <small>段间离岗已排除。仅填打卡段内另需扣除的休息，每天合计一次。</small>
        ${controls(false)}${controls(true)}
      </div>
      <div id="calc" aria-live="polite"></div>
      <div class="punch-check">${proof()}
        ${check('verified',false,'已核对每段打卡、扣休和转休')}</div>`,
      original?'保存更正':'整班入账',f=>{
        const cmd=command(f);
        commit(cmd,original?'已整笔更正并重算调休':'已登记整班出勤，计薪明细已更新',()=>{
          ui.tab='logs';
          if(ui.page==='clock'){
            const log=db.logs.find(l=>l.pid===pid && l.shiftId===shiftId);
            if(!W.during(log,period()).length) ui.date=log.date;
          }
        });
      },{wide:true});
    const form=$('#form'), fields=form.elements, list=$('#punch-rows');
    function addRow(t){
      const item=document.createElement('div');
      item.className='punch-row';
      const dates=[[s.date,fmt(s.date)],[tomorrow,fmt(tomorrow)]];
      item.innerHTML=`<strong></strong>
        ${W.lastDay(s)===tomorrow?field('到岗日',select('pDay',dates,t.date,'到岗日')):''}
        ${field('上班卡',`<input name="pIn" type="time" value="${escape(t.start)}">`)}
        ${field('下班卡',`<input name="pOut" type="time" value="${escape(t.end)}">`)}
        ${check('pNight',t.overnight,'次日结束')}
        ${btn('removePunch','移除','link danger')}`;
      list.append(item);
    }
    const items=()=>el('.punch-row',list);
    function command(f) {
      const segments=items().map(item=>({
        date:item.querySelector('[name=pDay]')?.value||s.date,
        start:item.querySelector('[name=pIn]').value,end:item.querySelector('[name=pOut]').value,
        overnight:item.querySelector('[name=pNight]').checked
      }));
      return {type:original?'correct':'work',id:original?.id,shiftId,pid,segments,ref:f.get('ref'),verified:f.has('verified'),
        reviewDate:f.has('reviewDate'),reviewRest:f.has('reviewRest'),
        rest:+f.get('rest'),bank:+f.get('bank'),nextRest:+f.get('nextRest'),nextBank:+f.get('nextBank')};
    }
    function preview() {
      $('#error').hidden=true;
      fields.verified.checked=false;
      const current=items();
      current.forEach((item,i)=>{
        item.querySelector('strong').textContent='第 '+(i+1)+' 段';
        item.querySelector('button').disabled=current.length===1;
        const late=item.querySelector('[name=pDay]')?.value===tomorrow;
        const night=item.querySelector('[name=pNight]');
        if(late) night.checked=false;
        night.disabled=late;
      });
      const cmd=command(new FormData(form));
      $('#following').hidden=!(s.overnight || cmd.segments.some(t=>t.overnight) || cmd.nextRest || cmd.nextBank);
      previewLog(cmd,original);
    }
    rows.forEach(addRow);
    form.oninput=e=>{if(!['verified','reviewPay','reviewDate','reviewRest'].includes(e.target.name)) preview();};
    if(!original) $('.dialog-actions').insertAdjacentHTML('afterbegin',btn('savePunch','暂存打卡','outline'));
    form.onclick=e=>{
      const button=e.target.closest('button');
      try {
        switch(button?.dataset.action) {
          case 'morePunch': {
            const last=command(new FormData(form)).segments.at(-1);
            addRow({date:last.overnight?tomorrow:last.date,start:'',end:''});
            preview();
            list.lastElementChild.querySelector('[name=pIn]').focus();
            break;
          }
          case 'removePunch': button.closest('.punch-row').remove();preview();break;
          case 'savePunch': {
            if([...form.elements].some(input=>input.name!=='reviewPay' && !input.reportValidity())) return;
            commit({...command(new FormData(form)),type:'savePunch'},'已暂存，仍保留整班计划，未入账',()=>{ui.tab='pending';});
            break;
          }
          case 'voidPunch':
            modal('作废暂存 #'+draft.id,`<p>${escape(punchNote(draft))}</p><p>保留历史和原计划，重新开放登记及移出。</p>${proof()}`,
              '确认作废',f=>commit({type:'voidPunch',shiftId,pid,ref:f.get('ref')},'暂存已作废，原计划保留'),{danger:true});
            break;
        }
      }catch(error){showError(error);}
    };
    preview();
  }
  function work(shiftId,pid,original) {
    if(original?.segments || (shiftId && W.punchDraft(db,shiftId,pid))) return punchEditor(W.getShift(db,shiftId),person(pid),original);
    const rows=original?[{s:W.getShift(db,original.shiftId),p:person(original.pid)}]:pendingRows();
    if(!rows.length) return modal('登记考勤',empty('本周期已无待考勤班次，请先在调配看板确认排班。'));
    const values=rows.map(({s,p},i)=>[i,`${fmt(s.date)}  ${p.name}（${code(p)}） · ${s.site}  ${when(s)}`]);
    const selectedIndex=shiftId?rows.findIndex(({s,p})=>s.id===shiftId && p.id===pid):rows.findIndex(row=>!row.draft);
    if(!shiftId && selectedIndex<0) return punchEditor(rows[0].s,rows[0].p);
    if(selectedIndex<0) throw Error('班次已登记或不在当前周期内');
    const first=original||rows[selectedIndex].s;
    const minutes=(label,key)=>field(label,input(key,'number',first[key]||0,'min="0" max="1439"'));
    const command=f=>{
      const {s,p}=rows[+f.get('assignment')];
      const time=readTime(f);
      const split=time.overnight && time.end!=='00:00';
      return {type:original?'correct':'work',id:original?.id,ref:f.get('ref'),shiftId:s.id,pid:p.id,date:f.get('arrival')||s.date,...time,
        rest:+f.get('rest'),bank:+f.get('bank'),nextRest:split?+f.get('nextRest'):0,nextBank:split?+f.get('nextBank'):0};
    };
    modal(original?'更正出勤 #'+original.id:'登记实际出勤',`<div class="fields">
      ${field('开班日 · 人员与班次',select('assignment',values,selectedIndex,'待考勤人员与班次'),true)}
      <div class="wide relief-alert" id="eta-hint" hidden></div>
      <div class="wide punch-switch">${btn('punchEditor','分段与补卡','link')}<span>有离岗或漏卡请逐段登记</span></div>
      <div id="arrival-day" class="wide"></div>
      ${times(first.start,first.end,first.overnight)}
      <strong class="wide" id="first-date"></strong>
      ${minutes('扣除休息（分钟）','rest')}${minutes('转调休（分钟）','bank')}
      <div id="next-part" class="fields wide"><strong id="second-date" class="wide"></strong>
      ${minutes('次日休息（分钟）','nextRest')}${minutes('次日转休（分钟）','nextBank')}</div>
      ${original?proof():''}
      </div><div id="calc" aria-live="polite"></div>
      ${note(original?'保留原出勤号和时薪，整笔替换并重算两天及后续调休。':'夜班按午夜拆分。登记实勤会替换该班的计划，不代录回执。转休部分留到使用时计薪。')}`,
      original?'保存更正':'确认登记',f=>{
        const cmd=command(f);
        commit(cmd,original?'已更正原出勤，计划与计薪已重算':'出勤已登记，计薪明细已更新',()=>{
          ui.tab='logs';if(!original) ui.q='';
          if(ui.page==='clock' && !W.during(cmd,period()).length) ui.date=cmd.date;
        });
      });
    const form=$('#form'),fields=form.elements;
    const edits=new Set();
    function checkArrival(s,p){
      const hint=$('#eta-hint');
      hint.textContent=estimateHint(s,p);
      hint.hidden=!hint.textContent;
      if(!hint.hidden) fields.start.value='';
    }
    $('#form [data-action=punchEditor]').onclick=()=>{
      const {s,p}=rows[+fields.assignment.value];
      const seed=command(new FormData(form));
      if(!original) {
        if(!edits.has('start')) seed.start='';
        if(!edits.has('end')) seed.end='';
        if(!edits.has('overnight')) seed.overnight=false;
      }
      punchEditor(s,p,original,edits.size?seed:null);
    };
    function arrivalDay(shift,date) {
      const box=$('#arrival-day');
      const last=W.lastDay(shift);
      box.hidden=last===shift.date;
      box.innerHTML=box.hidden?'':field('实际到岗日期（切换后请重填时间与分钟）',
        select('arrival',[[shift.date,shift.date+' · 开班日'],[last,last+' · 次日到岗']],date,'实际到岗日期'));
      fields.overnight.disabled=date!==shift.date;
      if(!box.hidden) fields.arrival.onchange=()=>{
        fields.overnight.disabled=fields.arrival.value!==shift.date;
        fields.overnight.checked=!fields.overnight.disabled;
        fields.start.value='';
        fields.end.value=shift.end;
        fields.rest.value=fields.bank.value=fields.nextRest.value=fields.nextBank.value=0;
        preview();
      };
    }
    function preview() {
      const cmd=command(new FormData(form));
      const split=cmd.overnight && cmd.end!=='00:00';
      $('#next-part').hidden=!split;
      fields.nextRest.disabled=fields.nextBank.disabled=!split;
      const shift=rows[+fields.assignment.value].s;
      $('#first-date').textContent='计划 '+fmt(shift.date)+' '+when(shift)+' · '+fmt(cmd.date)+' 实勤';
      $('#second-date').textContent=W.addDays(cmd.date,1)+' · 零点起';
      previewLog(cmd,original);
    }
    form.oninput=e=>{ if(e.target.name!=='reviewPay') { edits.add(e.target.name);preview(); } };
    fields.assignment.onchange=e=>{
      const {s,p}=rows[+e.target.value];
      edits.clear();
      if(W.punchDraft(db,s.id,p.id)) return punchEditor(s,p);
      arrivalDay(s,s.date);
      fields.start.value=s.start;
      checkArrival(s,p);
      fields.end.value=s.end;
      fields.overnight.checked=!!s.overnight;
      fields.rest.value=fields.bank.value=fields.nextRest.value=fields.nextBank.value=0;
      preview();
    };
    arrivalDay(rows[selectedIndex].s,first.date);
    checkArrival(rows[selectedIndex].s,rows[selectedIndex].p);
    preview();
  }
  function leave(pid,original) {
    const list=workers().filter(p=>!original||p.id===pid).map(p=>[p.id,`${p.name}（${code(p)}） · 期末可休 ${h(sum(p.id).balance)} h`]);
    const command=f=>({type:original?'correct':'leave',id:original?.id,ref:f.get('ref'),pid:+f.get('pid'),date:f.get('date'),...readTime(f)});
    modal(original?'更正调休 #'+original.id:'登记调休',`<div class="fields">
      ${field('人员',select('pid',list,pid||list[0]?.[0],'调休人员'),true)}
      ${field('调休日期',dayInput(original?.date||ui.date),true)}${times(original?.start||'18:00',original?.end||'19:00',original?.overnight)}
      ${original?proof():''}</div><div id="calc" aria-live="polite"></div>
      ${note('按调休发生时的可用余额先入先出。期末可休包含本周期后续记录，不保证当前可用。')}`,original?'保存更正':'确认调休',f=>{
        commit(command(f),'已重算余额与调休计薪明细',()=>{
          ui.date=f.get('date');ui.tab='logs';if(!original) ui.q='';
        });
      });
    const preview=()=>previewLog(command(new FormData($('#form'))),original);
    $('#form').oninput=e=>{ if(e.target.name!=='reviewPay') preview(); };
    preview();
  }
  function rules() {
    const r=db.rules;
    modal('模拟规则设置',`<div class="fields">
      ${field('周期起算日',dayInput(r.anchor,'anchor'))}
      ${field('周期长度',select('days',[7,14,28].map(d=>[d,d+' 天']),r.days,'周期长度'))}
      ${field('周期工时上限（小时）',input('limit','number',r.limit,'min="1" max="672" step="0.5"'))}
      ${field('达到上限的多少比例预警（%）',input('warning','number',r.warning,'min="1" max="100"'))}
      ${field('跨点位最少转场（分钟）',input('travel','number',r.travel,'min="0" max="180"'))}</div>
      <details class="routes"><summary>分方向额外转场时间（分钟）</summary>
        <p>只增加指定方向的缓冲。例如厨房到门店需要多等车 10 分钟，反向不受影响。均为演示值。</p>
        <div class="fields">${W.routes.map((route,i)=>field(route,input('extra'+i,'number',r.extra?.[route]||0,'min="0" max="180"'))).join('')}</div></details>
      <h3>岗位时薪（元 / 小时）</h3><div class="fields rates">${W.roles.map((role,i)=>field(role,input('rate'+i,'number',r.rates[role],'min="0.01" max="1000" step="0.01"'))).join('')}</div>
      ${note('周期由起算日向前后等长划分。预警对全部数据生效，修改转场参数后会重查待考勤排班，时薪仅用于后续登记。属于演示假设，不作合规判断。')}`,
      '保存规则',f=>{
        const rates=Object.fromEntries(W.roles.map((role,i)=>[role,+f.get('rate'+i)]));
        const extra=Object.fromEntries(W.routes.map((route,i)=>[route,+f.get('extra'+i)]).filter(([,n])=>n));
        commit({type:'rules',rules:{extra,anchor:f.get('anchor'),days:+f.get('days'),limit:+f.get('limit'),warning:+f.get('warning'),travel:+f.get('travel'),rates}},'模拟规则已更新');
      },{wide:true});
  }
  function exportFile() {
    let rows=[], name=pages[ui.page]+'-'+ui.date;
    const ids=p=>[code(p),p.name];
    if(ui.page==='board') {
      rows=[['日期','班次号','点位','岗位','开始','结束','次日结束','需求人次','已排人次','缺口','已排人员及来源点位','工号与回执进度（不代表已到岗）'],
        ...dayShifts().map(s=>[s.date,s.id,s.site,s.role,s.start,s.end,s.overnight?'是':'否',s.count,s.people.length,remaining(s),
          s.people.map(id=>code(person(id))+' '+person(id).name+'（'+person(id).site+'）').join('、'),s.people.map(pid=>{
            const r=W.receipt(db,s,pid);
            return code(person(pid))+' '+r.status+(r.missing.length?' '+r.missing.map(k=>W.responseRoles[k]).join('/'):'');
          }).join('、')])];
    } else if(ui.page==='users'||ui.page==='train') {
      const pool=ui.page==='users'?workers():todo();
      rows=[['工号','姓名','点位','意向岗位','已培训岗位','每日开始','每日结束','可用至次日','分岗位有效期','状态','生效日与截止日','来源班次'],
        ...pool.filter(p=>match(p) && (!ui.site||p.site===ui.site) && (!ui.status||stateOf(p)===ui.status) &&
          (!ui.role || trainingRoles(p).includes(ui.role)))
          .map(p=>[...ids(p),p.site,p.target,p.skills.join('、'),p.start,p.end,p.overnight?'是':'否',expiryText(p).join('、'),stateOf(p),p.skills.flatMap(role=>W.certificates(p,role).map(v=>role+' '+(v.from==='2000-01-01'?'原表起日未知':v.from)+' 至 '+v.until)).join('、'),p.originId])];
    } else {
      const span=period();
      name=pages[ui.page]+'-'+span.start+'_'+span.end;
      if(ui.page==='wallet') {
        const data=payData();
        if(ui.payTab==='detail') {
          rows=[['工号','姓名','日期','流水号','来源出勤号','计薪归属点位','岗位','类型','开始','结束','实到分钟','调休增减分钟','计薪分钟','时薪（元）','模拟金额（元）','来源日期','扣休分钟','计薪计算'],
            ...data.map(r=>[...ids(person(r.pid)),r.date,r.id,r.source,r.site,r.role,r.kind==='work'?'出勤':'调休兑付',r.start,r.end,r.actual,r.bank,r.paid,r.rate,(r.cents/100).toFixed(2),r.sourceDate,r.rest,payFormula(r)])];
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
        rows=[['工号','姓名','日期','工作点位','岗位','开始','结束','次日结束','本周期计划分钟','整班计划分钟','班次号','打卡状态','暂存内容（未计薪）'],
          ...pendingRows().filter(r=>match(r.p)).map(({p,s,draft})=>[...ids(p),s.date,s.site,s.role,s.start,s.end,s.overnight?'是':'否',W.periodMinutes(s,span),W.duration(s),s.id,draft?punchStatus(draft):'待登记',draft?punchNote(draft):''])];
      } else {
        name+='-登记流水';
        rows=[['工号','姓名','日期','类型','点位','岗位','开始','结束','休息分钟','时长分钟','调休增减分钟','原流水号','原班次号','实际打卡段','核对说明'],
          ...db.logs.flatMap(l=>W.during(l,span)).filter(l=>match(person(l.pid))).map(l=>[...ids(person(l.pid)),l.date,l.kind==='work'?'出勤':'调休',l.site,l.role,l.start,l.end,l.rest||0,W.duration(l),l.kind==='work'?l.bank:-W.duration(l),l.id,l.shiftId,l.pieces?piecesText(l):'',l.punchRef])];
      }
    }
    downloadRows(name,rows);
  }
  function downloadRows(name,rows) {
    if(rows.length<=1) return toast('当前筛选下没有可导出的记录');
    download(name+'.csv',W.csv(rows),'text/csv');
    toast('已生成 '+(rows.length-1)+' 条 CSV 记录');
  }
  function download(filename,body,type){
    if(!currentArchive()) throw Error('存档已变化，请刷新后再导出');
    const url=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}));
    const a=document.createElement('a');
    a.download='永润智配-合成数据-'+filename;
    a.href=url;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  function go(page) {
    ui={...initial(),page,date:ui.date,shiftId:ui.shiftId};
    window.scrollTo(0,0);
  }
  function setDate(day) {
    if(!W.validDate(day)) throw Error('日期须在 2000 至 2099 年之间');
    ui.date=day;ui.picks=[];ui.shiftId=null;ui.follow=null;ui.link=0;
    render();save();
  }
  const revealSelection=()=>{
    if(matchMedia('(max-width: 920px)').matches) $('#linkage')?.scrollIntoView({block:'start'});
    else $('.shift-row.selected')?.scrollIntoView({block:'nearest'});
  };
  function refreshPreview(mode){
    const s=selected();
    if(!s||!$('#linkage')) return;
    const data=D.inspect(db,s,ui.picks);
    $('#linkage').innerHTML=scene(data);
    $('#suggest').innerHTML=recommend(data);
    markRows(data);
    const message=data.losses.map(r=>r.s.site+' '+r.s.start+' 无警报人选 '+r.before+' 变为 '+r.left).join('，');
    $('#preview-status').textContent=ui.picks.length?'试选 '+ui.picks.length+' 人，'+(message||'其他缺岗班次无人选损失'):'已撤回试选，未登记排班';
    if(!dialog.open) animatePreview(mode);
  }
  function choose(input) {
    const pid=+input.value,s=selected();
    if(input.checked && ui.picks.length>=remaining(s)) {
      input.checked=false;
      throw Error('该班次还缺 '+remaining(s)+' 人，请先取消已选人员');
    }
    ui.follow=null;ui.link=0;
    ui.picks=input.checked?[...new Set([...ui.picks,pid])]:ui.picks.filter(id=>id!==pid);
    if(dialog.open) {
      input.closest('.candidate').classList.toggle('picked',input.checked);
      $('#picked-count').textContent='已选 '+ui.picks.length+' 人';
      $('#error').hidden=true;
    }
    refreshPreview(input.checked?'pick':'reset');
    if(!dialog.open) $('#suggest [name=pick][value="'+pid+'"]')?.focus({preventScroll:true});
  }
  const relief=window.reliefView({modal,dialog,escape,btn,select,field,check,proof,empty,download,commit,
    getDb:()=>db,date:()=>ui.date,selectShift:id=>{ui.site='';ui.gap=false;ui.shiftId=id;}});
  const relay=window.relayView({modal,dialog,escape,btn,select,field,check,proof,empty,download,commit,
    getDb:()=>db,date:()=>ui.date,currentArchive,attendanceAction});
  function act(target) {
    const {action,page,key:k,value}=target.dataset;
    const id=+target.dataset.id,pid=+target.dataset.pid;
    switch(action) {
      case 'relay':relay.open(id);break;
      case 'relayStep':relay.step(target.dataset.value,id);break;
      case 'cancel': dismissModal();break;
      case 'nav': go(page);render();save();break;
      case 'tab': ui[k]=value;render();$('[data-key="'+k+'"][data-value="'+value+'"]')?.focus({preventScroll:true});break;
      case 'prev': case 'next': setDate(W.addDays(ui.date,(action==='prev'?-1:1)*(['clock','wallet'].includes(ui.page)?db.rules.days:1)));break;
      case 'today':setDate(W.demoDate);break;
      case 'pairNext':case 'pairPrev': {
        const data=D.inspect(db,selected(),ui.picks);
        const n=ui.follow?.length||data.links.filter(r=>ui.picks.includes(r.pid)&&!r.booked).length||data.links.length;
        if(!n) break;
        ui.link=((ui.link||0)+(action==='pairNext'?1:-1)+n)%n;
        $('#linkage').innerHTML=scene(data);
        $('#preview-status').textContent=$('#linkage').innerText;
        $('#linkage [data-action="'+action+'"]')?.focus({preventScroll:true});
        animatePreview('pair');
        break;
      }
      case 'unpick':{
        const last=ui.picks.at(-1);
        ui.link=0;ui.picks=[];ui.follow=null;
        refreshPreview('reset');
        ($('#suggest input[value="'+last+'"]')||$('#linkage')).focus({preventScroll:true});
        break;
      }
      case 'relayLocate':
        dismissModal();
        if(ui.page!=='board') go('board');
        ui.site='';ui.gap=false;
        // 落到当前班次，保留原来定位逻辑
      case 'locate':
      case 'shift':
        if(action==='locate' && !dayShifts().some(s=>s.id===id)) {ui.site='';ui.gap=false;}
        ui.follow=null;ui.link=0;
        if(id!==ui.shiftId) ui.picks=[];
        ui.shiftId=id;
        render();save();revealSelection();
        (matchMedia('(max-width: 920px)').matches?$('#linkage'):$('.shift-row.selected .site-cell'))?.focus({preventScroll:true});
        animatePreview('select');break;
      case 'clear':ui.gap=false;ui.site='';render();break;
      case 'all':showAll();break;
      case 'review':review();break;
      case 'peakTrial':{
        if(!currentArchive())return toast('当前窗口数据已过期，请刷新后重试')
        const pool=P.openings(db,ui.date)
        let slots=[],peak=''
        for(const {s} of pool){
          const active=pool.filter(({s:a})=>a.start<=s.start&&(a.overnight||a.end>s.start))
          const rows=active.flatMap(({s:a,pool:people})=>Array(remaining(a)).fill(people.map(x=>code(x.p)).join(' ')||'-'))
          if(rows.length>slots.length){slots=rows;peak=s.start}
        }
        if(!slots.length)return toast('当天没有缺岗。')
        if(slots.length>20||slots.join(',').length>600)return toast('高峰超出试算范围，请按全日试排复核。')
        window.ylOpenTrial({slots:slots.join(','),out:'-'},ui.date+' '+peak+' 起班当日缺岗峰值。按缺口展开无警报候选，未计前日跨夜班。全日安排请看原试排。')
        break
      }
      case 'plan':planDay(value);break;
      case 'relief':relief.open(id||selected()?.id,pid);break;
      case 'reliefHistory':relief.history(id);break;
      case 'reliefExport':relief.exportText();break;
      case 'reliefExclude':relief.exclude(pid);break;
      case 'reliefRetry':relief.retry();break;
      case 'reliefBack':relief.back();break;
      case 'audit':auditDialog();break;
      case 'auditCsv':
        downloadRows('已排风险-'+ui.date,[['日期','班次号','点位','岗位','班次时间','工号','风险原因'],
          ...W.audit(db,ui.date).map(({s,p,reasons})=>[s.date,s.id,s.site,s.role,when(s),code(p),reasons.join('；')])]);
        break;
      case 'demand':demand();break;
      case 'manage':manage(id);break;
      case 'removeShift':
        confirm('删除空班次','确认删除该用工需求？','确认删除',()=>commit({type:'removeShift',id},'已删除该需求'),true);break;
      case 'unassign':release(id,pid);break;
      case 'inbox':inbox();break;
      case 'personal':personal();break;
      case 'notice':noticeDialog(id);break;
      case 'itinerary':download('个人班单-'+code(person(id))+'-'+ui.date+'.txt','\ufeff'+itineraryText(id),'text/plain');break;
      case 'receipt':receiptDialog(id,pid);break;
      case 'restore':restoreDialog(id);break;
      case 'eventCsv':exportEvents();break;
      case 'explain':
        modal('智能补位的计算规则',`<h3>先校验人员资格和时间</h3>
        <p>检查人工入职、岗位培训、资格截止日和每日可用时间。排除已在本班次、其他点位或本点位时段冲突、调休冲突，以及跨点位间隔少于 ${db.rules.travel} 分钟加该方向额外缓冲的人员。</p>
        <h3>再比较周期工时</h3><p>周期预计工时 = 已登记净出勤 + 待考勤排班。候选人卡片显示补位前后的小时数。按补位后工时从低到高排列，同工时优先本点位，再按工号排序。</p>
        <p>本周期 ${period().start} 至 ${period().end}，上限 ${db.rules.limit} 小时，达到 ${db.rules.warning}% 预警。临近或恰好达到上限需复核，超出禁止新增。全日试排仅使用无警报人选。</p>
        ${note('使用本地确定性规则，不调用外部模型，不评估个人表现，不自动录用、排班或惩戒。')}`,'调整模拟规则',rules);break;
      case 'recruit':recruit(id);break;
      case 'origin':openOrigin(id);render();save();revealSelection();break;
      case 'hire':
        confirm('人工确认入职',`确认 ${escape(person(id).name)}（${code(person(id))}）已完成线下入职手续？接下来需人工登记 ${person(id).target} 培训。`,'确认已入职',()=>commit({type:'hire',pid:id},'入职已确认，请登记岗位培训'));break;
      case 'train':train(id);break;
      case 'availability': {
        const p=person(id);
        modal('每日可用时段',nameCell(p)+`<div class="fields">${times(p.start,p.end,p.overnight)}</div>`,'保存时段',
          f=>commit({type:'availability',pid:id,...readTime(f)},'可用时段已更新'));break;
      }
      case 'work': if(id) work(id,pid); else work(); break;
      case 'punchList': ui.tab='pending';ui.q='';render();break;
      case 'leave':leave(id);break;
      case 'account':accountDialog(id);break;
      case 'accountCsv':accountCsv(id);break;
      case 'personLogs':ui.q=code(person(id));ui.tab='logs';render();break;
      case 'correct': {
        const log=db.logs.find(l=>l.id===id);
        if(!log) throw Error('未找到原记录');
        if(log.kind==='work') work(log.shiftId,log.pid,log);
        else leave(log.pid,log);
        break;
      }
      case 'undo':undoDialog(id);break;
      case 'rules':rules();break;
      case 'export':exportFile();break;
      case 'planCsv':exportPlan();break;
      case 'help':
        modal('永润智配 · 调度员演示',`<p>本地原型使用虚构人员与点位，示例日为 2026 年 12 月 15 日。浏览器只在本地保存操作，请勿输入真实个人资料。</p>
          <h3>从调配到计薪</h3><p>选择中央厨房配餐打包班次，查看候选人及冲突。勾选人员后复核并确认排班。</p>
          <p>进入小时考勤，在待考勤中登记出勤与转调休分钟。随后可在计薪明细查看并导出结果。</p>
          <div class="actions">${btn('rules',I('gear')+'模拟规则','outline')}${btn('reset',I('reset')+'重置示例','outline')}</div>`);break;
      case 'reset':
        confirm('重置示例数据','将覆盖本应用在当前浏览器中保存的所有人员、班次、考勤和规则。确认恢复为初始合成数据？','确认重置',()=>{
          if(!currentArchive()) throw Error('存档已变化，请刷新后再重置。');
          db=workforceSample();ui=initial();dialog.close();
          try {previous=localStorage.getItem(key);writable=true;$('#storage-warning').hidden=true;} catch {}
          render();save();window.scrollTo(0,0);toast('已恢复示例数据');
        },true);break;
    }
  }
  // 桌面拖头像只触发同一试选路径，禁止跨行放置或直接写入排班。
  let dragging=null;
  function endDrag(){
    dragging=null;
    document.body.classList.remove('dragging');
  }
  document.addEventListener('dragstart',event=>{
    const handle=event.target.closest('.drag-person');
    if(!handle||dialog.open) return;
    dragging={pid:+handle.dataset.pid,id:ui.shiftId};
    event.dataTransfer.effectAllowed='copy';
    event.dataTransfer.setData('text/plain','试选');
    document.body.classList.add('dragging');
  });
  document.addEventListener('dragend',endDrag);
  document.addEventListener('dragover',event=>{
    if(dragging && event.target.closest('#linkage,.shift-row.selected')) event.preventDefault();
  });
  document.addEventListener('drop',event=>{
    if(!dragging) return;
    event.preventDefault();
    const {pid,id}=dragging;
    endDrag();
    if(!event.target.closest('#linkage,.shift-row.selected')||id!==ui.shiftId||dialog.open) return;
    const input=$('#suggest [name=pick][value="'+pid+'"]');
    if(input && !input.checked) input.click();
  });
  document.addEventListener('click',event=>{
    const target=event.target.closest('[data-action]');
    if(!target) return;
    try {act(target);} catch(e) {showError(e);}
  });
  document.addEventListener('change',event=>{
    const el=event.target;
    try {
      if(el.name==='pick') return choose(el);
      if(dialog.open && el.closest('.relief-inputs')) return relief.change(el);
      if(el.name==='point' && $('#form')?.elements.job) {
        $('#form').elements.job.innerHTML=options(W.sites[el.value]);
      }
      if(dialog.open) return;
      if(el.name==='viewDate') {
        if(el.value) setDate(el.value);
        else el.value=ui.date;
      } else if(['site','gap','role','status','alertOnly'].includes(el.name)) {
        ui.follow=null;ui.link=0;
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
  function dismissModal(){
    // 关窗即恢复，避免下一次快速点选被延后的 close 事件覆盖。
    dialog.close();
    if(savedPicks) {
      Object.assign(ui,savedPicks);
      savedPicks=null;
      refreshPreview('reset');
    }
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();dismissModal();});
  dialog.addEventListener('submit',event=>{
    event.preventDefault();
    try {handler?.(new FormData(event.target));} catch(e) {showError(e);}
  });
  dialog.addEventListener('click',e=>{
    if(e.target===dialog && (e.clientX<dialog.getBoundingClientRect().left || e.clientX>dialog.getBoundingClientRect().right ||
      e.clientY<dialog.getBoundingClientRect().top || e.clientY>dialog.getBoundingClientRect().bottom)) dismissModal();
  });
  load();
  render();

  window.ylHandoff("04 · 临时用工与排班", (add) => {
    if(!currentArchive()) return add('存档更新','当前窗口数据已过期','无法核实当前排班','请刷新页面后重开交接单。',1)
    for(const event of Relay.roots(db,ui.date)) {
      add('第7行 · 缺席交接',`缺席 #${event.id} · ${event.cover.lines[0]}`,
        '登记时 · '+event.cover.metric,Relief.follow(db,event).join('。')+'。在接单与借调核对最新回执及撤班告知。',2)
    }
    const pool=P.openings(db,ui.date)
    for(const {s:a,pool:c} of pool) {
      const gap=a.count-a.people.length
      const conflicts=c.filter(x=>P.impact(db,pool,a,[x.p.id]).length)
      const single=c.filter(x=>!conflicts.includes(x)).map(x=>code(x.p))
      add('第7行 · 缺岗',`${ui.date} · ${a.site} · ${a.role} ${when(a)}`,
        `缺 ${gap} 人，资格和工时无警报 ${c.length} 人。其中与其他班次争用（含转场、合排预警）的有 ${conflicts.map(x=>code(x.p)).join('、')||'0 人'}`,
        (single.length?'先询问无争用候选 '+single.slice(0,gap).join('、')+'。':'先协调共用人选或新增用工。')+'先对比全日试排，再核对通勤和工时。',single.length<gap?1:2)
    }
    for(const {s,p,reasons} of W.audit(db,ui.date)) {
      add('第7行 · 已排风险',`${s.date} · ${s.site} ${when(s)} · ${code(p)}`,
        reasons.join('，'),'核对原表、转场缓冲和实际工时，在班次管理中处理。',1)
    }
    for (const r of responses().filter(x=>x.status==='待回执')) {
      add('第7行 · 回执',`${r.s.date} · ${r.s.site} ${when(r.s)} · ${code(r.p)}`,
        '已排，来自'+r.p.site+'，待核实'+r.missing.map(k=>W.responseRoles[k]).join('、'),
        '请在接单与借调中核实线下回复，无法到岗时移出并重新试排。',1)
    }
    for(const e of W.changesForDay(db,ui.date).filter(e=>!e.notice)) {
      add('第7行 · 撤班告知',`变更 #${e.id} · ${code(person(e.pid))} · 原班 ${e.site} ${when(e)}`,
        '未核对撤班告知记录','在接单与借调中核对最新个人班单和线下告知凭据。',1)
    }
    for(const e of W.exclusions(db).filter(e=>e.date===ui.date)){
      add('第7行 · 补位限制',`${code(person(e.pid))} · ${e.site} ${when(e)}`,W.releaseReasons[e.reason],
        '仅在实际情况变更后恢复候选，须重新指派并核实回执。',2)
    }
    for (const p of db.people.filter(p=>p.hired)) for(const role of p.skills){
      const v=W.validity(p,role,ui.date)
      if(['即将到期','资格过期'].includes(v.status)) add('第7行 · 续训',`${code(p)} · ${role}`,
        `${v.status} · 有效至 ${v.until}`,'核实该岗位培训，单独登记续期，复查跨日班。',v.valid?2:1)
    }
    const period=W.periodOf(db,ui.date)
    for(const {s,p,draft} of pendingRows().filter(x=>x.draft)){
      add('第7行 · 打卡待核',`班 #${s.id} · ${s.date} ${s.site} · ${code(p)}`,
        punchStatus(draft)+' · '+punchTimes(draft.segments),'小时考勤 → 待考勤，逐段核对后再入账。暂存只保留计划。',1)
    }
    for (const p of db.people) {
      const x=W.summary(db,p.id,period)
      if(x.alert!=='正常') add('第7行 · 工时',`${code(p)} · ${period.start} 至 ${period.end}`,
        `实勤 ${x.actual} 分钟，待考勤计划 ${x.planned} 分钟，${x.alert}`,'核实净工时和调休记录，复核周期内后续班次。',x.alert==='已达上限'?1:2)
    }
  })
})();
