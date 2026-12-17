/* 一次只补回一个缺席席位。试算不改存档，确认时重新求解并重放排班命令。 */
(function(root,factory){
  if(typeof module==='object') module.exports=factory(require('./core.js'));
  else root.Relief=factory(root.Workforce);
})(globalThis,function(W){
  'use strict';
  const code=id=>'YR'+String(id).padStart(3,'0');
  const slot=s=>'#'+s.id+' '+s.site+' '+s.role+' '+s.start+'–'+(s.overnight?'次日 ':'')+s.end;
  const release=(db,{id,pid,reason='absent'},ref)=>W.change(db,{type:'unassign',id,pid,reason,ref});
  const key=steps=>steps.map(x=>x.id+'-'+x.pid).join('/') || 'open';
  const book=(base,date,steps,absenceId)=>steps.length?W.change(base,{
    type:'applyPlan',date,absenceId,reviewMoves:true,
    rows:steps.map(({id,pid})=>({id,pid})),
    drops:steps.filter(x=>x.from).map(({from,pid})=>({id:from,pid}))
  }):base;
  const order=(a,b)=>a.gap-b.gap || a.disturbed.length-b.disturbed.length ||
    a.moves-b.moves || a.cross-b.cross || a.load-b.load || a.key.localeCompare(b.key,'en');

  // 每人最多出现一次。其资格、工时与转场只依赖自己的原班及撤回的那一班。
  function inspect(db,s,p,from) {
    const trial=from?{...db,shifts:db.shifts.map(x=>x===from?{...x,people:x.people.filter(pid=>pid!==p.id)}:x)}:db;
    const reasons=W.issues(trial,p,s);
    const {alert,over,loads,next}=W.projection(trial,p.id,s);
    if(alert!=='正常') reasons.push((over?'超过上限':alert)+' · '+loads.filter(l=>W.alertFor(db,l.next)!=='正常')
      .map(l=>l.key+' 起 '+l.next+' 分钟').join('、'));
    if(reasons.length) return {reasons};
    const times=trial.shifts.filter(x=>x.people.includes(p.id))
      .map(x=>W.tripWindow(trial,p.id,...([x,s].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)))).trip)
      .filter(t=>t && t.gap<1440).sort((a,b)=>a.gap-b.gap);
    return {step:{id:s.id,pid:p.id,from:from?.id||0,site:p.site,local:s.site===p.site,
      next,loads,trip:times[0],until:W.validity(p,s.role,W.lastDay(s)).until}};
  }
  function search(db,input,budget){
    const {id,pid,exclude=0,limit=3}=input;
    const target=W.getShift(db,id),date=target.date;
    if(!Number.isInteger(limit)||limit<0||limit>3) throw Error('撤回上限须为 0 至 3 人');
    if(exclude) W.getPerson(db,exclude);
    const options={id,pid,exclude,limit};
    if(input.source!=null || input.reason!=null){
      if(!['decline','denied'].includes(input.reason)) throw Error('请核实拒接原因');
      const booking=W.activeBook(db,id,pid);
      if(!booking || booking.id!==input.source || !db.events.some(e=>e.cover?.changes.includes(booking.id)))
        throw Error('替补指派已变化，请重开交接单');
      Object.assign(options,{source:booking.id,reason:input.reason});
    }
    const base=release(db,options,'合成预览');
    const day=db.shifts.filter(s=>s.date===date);
    const roster=new Set(day.flatMap(s=>s.people));
    const occupied=new Map(db.people.map(p=>[p.id,base.shifts.filter(s=>s.people.includes(p.id))]));
    const before=W.daily(db,date);
    const risks=W.audit(base,date);
    const groups=new Map(),answers=[];
    let nodes=0,limited=false;
    function cost(steps){
      const disturbed=steps.map(x=>x.pid).filter(p=>roster.has(p));
      return {steps,key:key(steps),gap:steps.length?0:1,disturbed,moves:steps.filter(x=>x.from).length,
        cross:steps.filter(x=>!x.local).length,load:steps.reduce((n,x)=>n+x.next,0)};
    }
    function group(id){
      if(groups.has(id)) return groups.get(id);
      const s=W.getShift(base,id),direct=[],moves=[],checks=[];
      for(const p of base.people){
        const check={pid:p.id,reasons:[],routes:[]};
        checks.push(check);
        if(p.id===pid || p.id===exclude || s.people.includes(p.id)){
          check.reasons.push(p.id===pid?'本次缺席':p.id===exclude?'主管本次排除':'已在本班');
          continue;
        }
        const result=inspect(base,s,p);
        if(result.step) {direct.push(result.step);continue;}
        check.reasons=result.reasons;
        if(!p.hired || !W.qualifiedFor(p,s) || !W.covers(p,s)) continue;
        for(const old of occupied.get(p.id)){
          const why=old.date!==date?'其他开班日':W.lockReason(base,old,p.id);
          if(why){
            if(W.conflict(base,s,old) || old.date===date) check.reasons.push('#'+old.id+' 锁定 · '+why);
            continue;
          }
          const trial=inspect(base,s,p,old);
          if(trial.step) {moves.push(trial.step);check.routes.push(old.id);}
          else check.reasons.push('即使撤 #'+old.id+' 仍有 '+trial.reasons.join('、'));
        }
      }
      direct.sort((a,b)=>a.next-b.next || Number(b.local)-Number(a.local) || a.pid-b.pid);
      const g={s,direct,moves,checks};
      groups.set(id,g);
      return g;
    }
    // 广度优先。直补可行时，交换至少打扰一名原排人员且多一次撤回，不可能更优。
    const queue=[{id,path:[]}];
    for(let head=0;head<queue.length;head++){
      const {id:seat,path}=queue[head];
      const g=group(seat);
      const used=x=>path.some(y=>y.pid===x.pid);
      for(const x of g.direct) if(!used(x)) answers.push(cost([...path,x]));
      if(path.length>=limit || answers.some(a=>a.disturbed.length<=path.length+1)) continue;
      for(const x of g.moves){
        if(used(x)||path.some(y=>y.id===x.from)) continue;
        if(nodes>=budget){limited=true;break;}
        queue.push({id:x.from,path:[...path,x]});
        nodes++;
      }
    }
    const root=groups.get(id);
    const open=cost([]);
    const best=answers.sort(order).slice(0,4);
    const first=root.direct[0];
    if(first && !best.some(a=>a.key===key([first]))) best.push(cost([first]));
    const plans=[...best,open];
    for(const plan of plans){
      const after=book(base,date,plan.steps,base.serial);
      // 分开数原有风险和新出现的违规人次，连同未被改派的班一起核查。
      const diff=W.audit(after,date).filter(r=>!risks.some(x=>x.s.id===r.s.id && x.p.id===r.p.id));
      plan.violations=diff.length;
      plan.dayGap=W.daily(after,date).gap;
      if(diff.length || plan.dayGap!==before.gap+plan.gap ||
        day.some(s=>W.getShift(after,s.id).people.length!==s.people.length-(s.id===id?plan.gap:0)))
        throw Error('复核发现新风险或其他班次减员，请人工核查');
    }
    const baseline=plans.find(a=>a.key===key(first?[first]:[]));
    return {options,date,target,before,plans,baseline,best:plans[0],groups:[...groups.values()],
      risks:risks.length,nodes,limited,roster:roster.size-1};
  }

  // 只改变一项临时筛选，二次求解通过后才能提示哪个条件有用。绝不放宽资格或锁定。
  function compare(db,input,budget=3000){
    const result=search(db,input,budget);
    if(result.best.gap && !result.limited){
      const {exclude,limit}=result.options;
      const retry=exclude?search(db,{...input,exclude:0},budget):null;
      if(retry && !retry.best.gap){
        result.retry={field:'excluded',value:0,action:'恢复 '+code(exclude),plan:retry.best};
      }else if(limit<3){
        const more=search(db,{...input,limit:3},budget);
        if(!more.best.gap){
          const value=more.best.moves;
          result.retry={field:'moveLimit',value,action:'允许撤 '+value+' 人',plan:more.best};
        }
      }
    }
    return result;
  }
  function blocker(result){
    const {options,groups,limited,best}=result;
    if(limited) return '达到搜索预算，结果仅供复核，可能另有可行链。';
    if(!best.gap) return '';
    const branch=groups[0].moves[0];
    if(!options.limit && branch) return '只允许直接补位。可试放宽暂排撤回上限。';
    if(branch){
      const tail=groups.find(g=>g.s.id===branch.from);
      return '调 '+code(branch.pid)+' 会空出 #'+branch.from+'，'+
        (tail && !tail.direct.length?'该班也无人能直接接替。':'后续无人能在限制内接回。');
    }
    const lock=groups[0].checks.find(c=>c.reasons.some(r=>r.includes('锁定 · 已有回执')));
    if(lock) return code(lock.pid)+' 的原班已有回执，不能撤回。其余人员也无法在当前规则下补位。';
    return '没有无预警的直接人选，也没有能释放出人选的单班暂排。';
  }
  const retryText=retry=>retry.action+' 后可补回 · '+retry.plan.steps.map(x=>code(x.pid)+' → #'+x.id).join('、');
  const metric=plan=>'新增缺口 '+plan.gap+' · 新违规 '+plan.violations+' · 打扰已排 '+plan.disturbed.length+
    ' 人 · 撤回 '+plan.moves+' 人 · 全日仍缺 '+plan.dayGap;
  function describe(db,result,plan){
    const {options,date,target,before,baseline,risks}=result;
    const lines=[
      date+' · '+slot(target)+' · '+code(options.pid)+' '+(options.reason?W.releaseReasons[options.reason]:'缺席'),
      '原排 '+before.assigned+'/'+before.demand+' 人次，已有缺口 '+before.gap+'，模拟移出后存量风险 '+risks+' 人次。',
      '排除 '+(options.exclude?code(options.exclude):'无')+' · 最多撤回 '+options.limit+' 人 · 转场底值 '+db.rules.travel+
        ' 分钟 · 周期 '+db.rules.days+' 天 / '+db.rules.limit+' 小时，达到 '+db.rules.warning+'% 不建议。',
      '顺序补位　'+metric(baseline)+'　'+(baseline.steps.map(x=>code(x.pid)).join('、')||'无人'),
      '所选预案　'+metric(plan)+'　打扰按当日已排且班单变化的同事去重，缺席者除外。',
      blocker(result),result.retry?retryText(result.retry):''
    ];
    for(const x of plan.steps){
      const s=W.getShift(db,x.id);
      lines.push(code(x.pid)+' · '+x.site+' → '+slot(s)+(x.from?'，撤回 '+slot(W.getShift(db,x.from)):'，保留其余安排'),
        '培训至 '+x.until+'，周期 '+x.loads.map(l=>l.key+' 起 '+l.current+' → '+l.next+' 分钟').join('、')+
        (x.trip?'，'+x.trip.route+' 间隔 '+x.trip.gap+' / 需 '+x.trip.required+' 分钟':''));
    }
    if(plan.gap) lines.push('本次留缺，请主管另寻合格人选并核实是否缩减服务。');
    return lines.filter(Boolean);
  }

  function apply(db,cmd){
    if(cmd.verified!==true) throw Error('请先人工核实缺席及整条变动');
    const result=compare(db,cmd.options);
    const plan=result.plans.find(p=>p.key===cmd.plan);
    if(!plan || cmd.serial!==db.serial) throw Error('预案已变化，请重新核对');
    const base=release(db,result.options,cmd.ref);
    const after=book(base,result.date,plan.steps,base.serial);
    const event=after.events.find(e=>e.id===base.serial);
    event.cover={lines:describe(db,result,plan),gap:plan.gap,metric:metric(plan),
      originalGap:result.target.count-result.target.people.length,
      changes:after.events.filter(e=>e.id>base.serial).map(e=>e.id)};
    if(result.options.source) event.cover.source=result.options.source;
    return after;
  }
  const history=(db,date)=>(db.events||[]).filter(e=>e.date===date && e.cover).reverse();
  // 按事件号追踪整单，防止同班同人撤回再排时继承旧回执。只串联明确关联的续单。
  function trace(db,event){
    const orders=history(db,event.date).reverse();
    const owner=new Map(orders.flatMap(e=>e.cover.changes.map(id=>[id,e])));
    let root=event;
    while(owner.has(root.cover.source) && owner.get(root.cover.source).id<root.id) root=owner.get(root.cover.source);
    const ids=new Set(),cases=[];
    for(const row of orders) if(row.id===root.id || ids.has(row.cover.source)){
      cases.push(row);
      for(const id of row.cover.changes) ids.add(id);
    }
    const changes=db.events.filter(x=>ids.has(x.id));
    const seats=[...new Set([root.shiftId,...changes.map(x=>x.shiftId)])].map(id=>{
      const s=db.shifts.find(s=>s.id===id);
      return {id,s,gap:s?s.count-s.people.length:null};
    });
    const active=changes.filter(x=>x.kind==='book' && W.activeBook(db,x.shiftId,x.pid)?.id===x.id);
    return {root,cases,changes,seats,active};
  }
  function arrival(db,x){
    const s=W.getShift(db,x.shiftId);
    const log=db.logs.find(l=>l.shiftId===s.id && l.pid===x.pid);
    const draft=W.punchDraft(db,s.id,x.pid);
    const delay=log || draft?0:W.forecastFor(db,x.id);
    const {at,risk}=timing(s,delay);
    const label=log?(log.kind==='work'?'已登记实勤 · '+(log.date===s.date?'':'次日 ')+log.start+' 到 · '+W.duration(log)+' 分钟':'已登记调休，核对缺岗'):draft?'暂存打卡，先核补卡':
      delay?'预报 '+at+' 到，开班风险 '+risk+' 分钟':'实到待核';
    return {locked:!!(log||draft),delay,at,risk,label};
  }
  function timing(s,delay){
    const time=W.minutes(s.start)+delay;
    const at=(time>=1440?'次日 ':'')+String(Math.floor(time/60)%24).padStart(2,'0')+':'+String(time%60).padStart(2,'0');
    const risk=Math.min(delay,W.duration(s));
    return {at,risk};
  }
  function follow(db,event){
    const lines=[],{cases,changes,seats,active}=trace(db,event);
    for(const row of cases){
      if(row.cover.source){
        const home=W.getPerson(db,row.pid).site;
        lines.push('续单 #'+row.id+' · '+code(row.pid)+' '+W.releaseReasons[row.reason]+' · #'+row.shiftId+' '+row.site+
          '，请主管核对本人'+(home!==row.site?'和借出方（'+home+'）':'')+'是否知悉最新班单。人事另核实到。');
      }
      if(row.restored) lines.push('#'+row.id+' 限制已解除，请另核当前班表。');
    }
    for(const x of changes){
      const prefix=code(x.pid)+' · #'+x.shiftId+' ';
      if(x.kind==='release'){
        lines.push(prefix+(x.notice?'撤班告知已核':'撤班待告知'));
        continue;
      }
      const s=db.shifts.find(s=>s.id===x.shiftId);
      if(!s?.people.includes(x.pid) || !active.includes(x)){
        lines.push(prefix+'后续已变更，另核班单');
        continue;
      }
      const {missing}=W.receipt(db,s,x.pid);
      lines.push(prefix+(missing.length?'待核 '+missing.map(k=>W.responseRoles[k]).join('、'):'回执齐')+' · '+arrival(db,x).label);
    }
    const s=db.shifts.find(s=>s.id===event.shiftId);
    lines.push(s?'#'+s.id+' 事前缺 '+event.cover.originalGap+'，登记时新增 '+event.cover.gap+
      '，当前仍缺 '+(s.count-s.people.length)+' 人次':'原班已删除');
    for(const seat of seats) if(seat.id!==event.shiftId)
      lines.push('#'+seat.id+' '+(seat.s?seat.s.site+' 当前仍缺 '+seat.gap+' 人次':'原班已删除'));
    return lines;
  }
  return {compare,apply,history,follow,trace,arrival,timing,describe,metric,blocker,retryText,code,slot};
});
