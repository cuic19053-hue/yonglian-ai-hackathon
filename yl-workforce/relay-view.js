'use strict';
// 交接与复检共用班表，隔离演练只在闭包内保留副本。
window.relayJump=function(db,event,btn){
  const {active,root,seats}=Relief.trace(db,event);
  return btn('relay',`<strong>替补复检 · ${active.length} 席 →</strong><span>${seats.map(Relay.seatText).join('　')}</span>`,
    'relay-jump','data-id="'+root.id+'"');
};
window.relayView=function({modal,dialog,escape:esc,btn,select,field,check,proof,empty,download,commit,getDb,date,currentArchive,attendanceAction}){
  const B=window.Relay,R=window.Relief,W=window.Workforce;
  let sample,mode,state,current,message;
  const data=()=>sample||getDb();
  const control=(v,label,cls='link',id=0,attrs='')=>btn('relayStep',label,cls,`data-value="${v}" data-id="${id}" ${attrs}`);
  const query=q=>dialog.querySelector(q);
  const form=()=>query('form').elements;
  const active=()=>state.rows.find(r=>r.x.id===current);
  const text=t=>'<p class="relay-note">'+esc(t)+'</p>';
  const focus=el=>el?.focus({preventScroll:true});
  const path=exposed=>`<svg aria-hidden="true" viewBox="0 0 80 40" fill="none" stroke="currentColor" stroke-width="2.5">
    <path d="M9 28H22C37 28 37 10 51 10H69M33 22Q39 32 52 32H70" stroke-linecap="round" pathLength="1"/>
    <g fill="#114447"><circle cx="9" cy="28" r="5"/><circle cx="69" cy="10" r="5"/>
    ${exposed?'<path d="M66 28L74 36M74 28L66 36" stroke="#ffbd7b"/>':'<circle cx="69" cy="32" r="5"/>'}</g></svg>`;
  function guard(){
    if(!sample && !currentArchive()) throw Error('存档已变化，请刷新后重开替补复检。');
  }
  function open(id,kind){
    mode=kind;
    sample=kind?B.rehearsal(kind):null;
    const db=data(),day=kind?W.demoDate:date(),list=B.roots(db,day);
    const event=list.find(e=>e.id===id)||list[0];
    if(!event && !kind && day===W.demoDate) return open(0,'chain');
    if(!event) return modal('替补复检',empty(day+' 暂无已登记的缺席单。')+
      control('chain','打开独立接力演练','primary'));
    current=0;
    message='';
    refresh(event);
  }
  function refresh(event,selected=0){
    state=B.inspect(data(),event);
    current=state.rows.find(r=>r.x.id===selected)?.x.id||state.rows[0]?.x.id||0;
    overview();
  }
  function show(title,body,label,submit){
    modal((sample?'演练 · ':'')+title,`<section class="relay">${body}</section>`,label,submit,{wide:true});
    dialog.classList.add('relay-dialog');
    const head=query('#modal-title');
    head.tabIndex=-1;
    focus(head);
  }
  function strap(){
    if(!sample) return `<div class="relay-bar"><b>${state.root.date} · 本机 #${state.root.id}</b>
      ${control('chain','独立演练')}${control('export','交接 TXT')}</div>`;
    return `<div class="relay-bar"><b>副本 · 不存档</b>${control(mode==='chain'?'direct':'chain',mode==='chain'?'换收银':'换配送')}
      ${control('reset','复位演练')}${B.roots(getDb(),date()).length?control('live','回本机'):''}</div>`;
  }
  function lane(r){
    const {s,x,test}=r;
    return control('lane',`<span>${s.start} · ${s.site} #${s.id}</span><strong>${R.code(x.pid)}</strong>
      <small>${!test?'考勤核实':test.best.gap?'未找到后备':'有后备方案'}</small>`,
      'relay-stop'+(test?.best.gap?' warn':''),x.id,'aria-pressed="'+(current===x.id)+'"');
  }
  function roleBar(r){
    return '<div class="relay-roles">'+r.receipt.roles.map(k=>{
      const pending=r.receipt.missing.includes(k);
      return control(k,W.responseRoles[k]+'<b>'+(pending?'待核':'已录 ✓')+'</b>',pending?'missing':'done',r.x.id);
    }).join('')+'</div>';
  }
  function panel(r){
    const {s,p,x,eta,test}=r;
    const shift=`<strong>${esc(R.code(p.id)+' '+p.name)} · ${s.role}</strong><span>${s.start}–${s.overnight?'次日 ':''}${s.end}</span>`;
    const why=test?.best.gap?R.blocker(test):test?'后备须另核回执，未锁人。':'考勤待人工复查，暂停拒接改派。';
    return `<section class="relay-route"><div class="relay-line">${shift}</div>
      <p>${p.site===s.site?'本点接班':'借出 '+p.site+' → '+s.site} · 指派 #${x.id}</p>
      ${roleBar(r)}
      <div class="relay-line"><span class="${eta.delay?'relay-hot':''}">${eta.label}</span>
        ${!sample?attendanceAction(s.id,p.id):''}</div>
      ${eta.delay?clock(s,eta.delay):''}
      <div class="relay-verdict ${test?.best.gap?'warn':''}"><b>若本人拒接 · ${B.backup(r)}</b>${text(why)}</div>
      ${test?`<div class="relay-controls">${control('eta',eta.delay?'更正预报':'预报迟到','outline')}${control('refuse','拒接试算 →','primary')}</div>`:''}</section>`;
  }
  function overview(){
    const {root,exposed,tested,pending,rows,seats,notices,cases}=state;
    const more=sample?[]:B.roots(data(),date()).filter(e=>e!==root);
    show('替补复检',strap()+`<header class="relay-signal">${path(exposed)}<div>
      <strong>${!tested?'暂无可试算的替补':exposed?'未找到后备 '+exposed+' / '+tested+' 席':tested+' 席均有后备方案'}</strong>
      <p>${R.code(root.pid)} 缺席 · 全日缺 ${state.dayGap} · 待核 ${pending} 项</p></div></header>
      <div role="status" class="relay-seats">${message?'<b>'+esc(message)+'</b>':''}
        ${seats.map(seat=>!sample && seat.gap?btn('relayLocate',B.seatText(seat)+' →','link','data-id="'+seat.id+'"'):
          '<span>'+B.seatText(seat)+'</span>').join('')}</div>
      ${rows.length?`<div class="relay-rail" aria-label="选择替补人员">${rows.map(lane).join('')}</div>${panel(active())}`:
        text('已留缺或原指派已变更。主管按上方班次核对余缺，另找合格人选或协调减量。')}
      ${notices.map(x=>`<div class="relay-line"><span>${R.code(x.pid)} · 撤 #${x.shiftId} ${x.site}</span>
        ${control('notice',x.notice?'告知已核 · 更正':'核对撤班告知','link',x.id)}</div>`).join('')}
      ${cases.length>1?text(cases.slice(1).map(e=>'续单 #'+e.id+' '+R.code(e.pid)+' '+W.releaseReasons[e.reason]+(e.restored?'（限制已解除）':'')).join(' · ')):''}
      ${text('先核无后备，再看开班时间。各席独立模拟本人拒接，最多撤 3 个暂排。回执、告知逐项核对，预报不入账。')}
      <details><summary>交接明细与核对依据</summary><pre>${esc(B.brief(data(),state))}</pre></details>
      ${more.length?'<div class="relay-bar">其他单 '+more.map(e=>btn('relay','#'+e.id+' '+e.site,'link','data-id="'+e.id+'"')).join('')+'</div>':''}`);
  }
  function titleLine(x){
    return `<div class="relay-bar"><b>${sample?'演练副本 · 不存档':'本机复核 · #'+state.root.id}</b>${control('back','返回复检')}</div>
      <strong>${R.code(x.pid)} · ${x.date} · ${R.slot({...x,id:x.shiftId})}</strong>`;
  }
  // 每次更改条件都重新展示将写入的对象，清除上次核实状态。
  function verify(title,x,html,label,command,notice){
    const old=data(),rootId=state.root.id;
    show(title,titleLine(x)+html+proof()+check('verified',false,'已人工核对模拟凭据和本次影响，仅转录线下结果'),
      sample?'演练'+label:label,f=>{
        guard();
        if(old!==data()) throw Error('安排已变，请重新核对');
        if(!f.has('verified')) throw Error('请先人工核实本次操作');
        const cmd={...command(f),verified:true,ref:f.get('ref')};
        if(sample) sample=cmd.type==='relief'?R.apply(sample,cmd):W.change(sample,cmd);
        else commit(cmd,'已保存，未发送通知');
        message=notice;
        refresh(data().events.find(e=>e.id===rootId),current);
      });
    query('#form').oninput=e=>{
      if(e.target.name!=='verified') form().verified.checked=false;
    };
  }
  function clock(s,delay){
    const {at,risk}=R.timing(s,delay);
    return `<div class="relay-clock"><div><i style="width:${100*risk/W.duration(s)}%"></i></div>
      <span>${delay?s.start+' → '+at+'　开班风险 '+risk+' 分钟':'撤回预报，恢复实到待核'}</span>
      ${delay>=W.duration(s)?'<b>已达班末，立即联系主管核实</b>':''}</div>`;
  }
  function estimate(r){
    const {x,s,eta}=r,value=eta.delay||30;
    verify('预计晚到',x,field('相对计划开班的分钟数 · 填 0 撤回预报',
      `<input name="delay" type="number" required min="0" max="1440" step="1" value="${value}">`)+
      '<div id="estimate" role="status">'+clock(s,value)+'</div>'+
      text('风险按这一席从开班到预计到达的时长计算，最长为整班。保留原排，暂停自动调出。请主管协调开班支援，人事按实际打卡核实。'),
      '保存预报',f=>({type:'eta',id:s.id,pid:x.pid,source:x.id,delay:Number(f.get('delay'))}),'预报已更新，未写考勤');
    form().delay.oninput=e=>{
      query('#estimate').innerHTML=e.target.validity.valid?clock(s,+e.target.value):'请输入 0 至 1440 的整数分钟';
    };
  }
  function refusal(r,reason='decline',exclude=0,limit=3,key=''){
    const {x,s,p,receipt}=r,db=data();
    const result=B.probe(db,x,reason,limit,exclude);
    const plan=result.plans.find(t=>t.key===key)||result.best;
    const roles=receipt.roles.filter(k=>!receipt.missing.includes(k)).map(k=>W.responseRoles[k]).join('、');
    const choices=p.site===s.site?['decline']:['decline','denied'];
    const pick=(name,caption,list,v)=>field(caption,select(name,list,v,caption));
    const limits=reason==='decline'?'限制本人接此班':'限制本人重叠时段跨点借调';
    const alternatives=db.people.filter(a=>a.hired && a.id!==p.id).map(a=>[a.id,R.code(a.id)+' '+a.name]);
    const moves=plan.steps.map(step=>{
      const t=W.getShift(db,step.id);
      return text(R.code(step.pid)+(step.from?' 撤 #'+step.from:'')+' → '+R.slot(t)+' · 培训至 '+step.until+
        ' · 周期预计 '+step.loads.map(l=>l.next+' 分钟').join(' / ')+(step.trip?' · 转场余 '+(step.trip.gap-step.trip.required)+' 分钟':''));
    }).join('');
    verify('拒接试算',x,`<div class="relay-fields">
      ${pick('failure','核实原因',choices.map(k=>[k,W.releaseReasons[k]]),reason)}
      ${pick('limit','最多撤暂排',[0,1,2,3],limit)}
      ${pick('exclude','本次排除一人',[[0,'无'],...alternatives],exclude)}
      ${pick('plan','登记方案',result.plans.map(t=>[t.key,B.route(t)]),plan.key)}
      </div><div class="relay-verdict ${plan.gap?'warn':''}" role="status">
      <b>全日缺口　原 ${state.dayGap} → 拒接 ${state.dayGap+1} → 本案 ${plan.dayGap}</b>
      <p>${s.site} #${s.id} 缺 ${s.count-s.people.length} → ${s.count-s.people.length+plan.gap} · 打扰 ${plan.disturbed.length} 人 · 新违规 ${plan.violations}</p>
      ${moves||text(result.best.gap?R.blocker(result):'选择留缺，由主管另行增援。')}
      ${result.limited?text('已达搜索上限，可能仍有其他方案。'):''}</div>
      ${text(limits+'。'+(roles?'将清除当前回执（'+roles+'），历史保留。':'')+'新排须重核，撤班另告知，留缺请转人工。')}
      <details><summary>逐人核对资格和限制</summary>${result.groups.map(g=>'<b>'+R.slot(g.s)+'</b>'+g.checks.map(c=>
        text(R.code(c.pid)+' '+(c.reasons.join('，')||'可直补')+(c.routes.length?'，可尝试撤 #'+c.routes.join('、'):''))
      ).join('')).join('')}</details>`,
      plan.gap?'登记留缺':'登记改派',()=>({type:'relief',options:result.options,plan:plan.key,serial:db.serial}),
      R.code(x.pid)+' '+W.releaseReasons[reason]+' · '+B.route(plan));
    for(const el of dialog.querySelectorAll('.relay-fields select')) el.onchange=()=>{
      guard();
      const f=form();
      refusal(r,f.failure.value,+f.exclude.value,+f.limit.value,el.name==='plan'?el.value:'');
      focus(form()[el.name]);
    };
  }
  function step(v,id){
    if(v==='live') return open();
    if(['chain','direct','reset'].includes(v)) return open(0,v==='reset'?mode:v);
    guard();
    const r=active();
    if(v==='back') return overview();
    if(v==='lane'){
      current=id;message='';overview();
      return focus(query('[aria-pressed=true]'));
    }
    if(v==='export') return download('替补复检-'+state.root.date+'-'+state.root.id+'.txt','\ufeff'+B.brief(data(),state),'text/plain');
    if(v==='eta') return estimate(r);
    if(v==='refuse') return refusal(r);
    if(v==='notice'){
      const e=state.notices.find(x=>x.id===id),retract=!!e.notice;
      const back=data().shifts.some(s=>s.id===e.shiftId && s.people.includes(e.pid));
      return verify('撤班告知',e,text((back?'原班已重新指派，先核最新班单。':'')+(retract?'撤回误录，恢复待告知。':'仅记录原班已线下告知，不发送消息。')),
        retract?'撤回误录':'登记告知',()=>({type:'notice',id,retract}),'撤班告知已更新');
    }
    if(r?.receipt.roles.includes(v)){
      const {x,p,s,receipt}=r,retract=!!receipt.replies[v];
      return verify(W.responseRoles[v],x,text((v==='loan'?'借出 '+p.site+' → '+s.site+'。':'')+
        (retract?'撤回已录回执，恢复待核。':'仅记录已核实的同意凭据。拒接请返回复检进行试算。')),
        retract?'撤回误录':'登记回执',()=>({type:'reply',id:s.id,pid:p.id,role:v,retract}),W.responseRoles[v]+(retract?'已恢复待核':'已录入'));
    }
  }
  return {open,step};
};
