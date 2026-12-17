// 文件直开与本机存档使用相同的校验。只处理数据，不执行文件内容。
(function(root,C){
  'use strict';
  const prefix=C.key+':copy:';
  const activeKey=C.key+':selected';
  const types={items:'W',moves:'L',repairs:'X',shows:'Y',services:'F',charges:'S',ratings:'P',
    tickets:'G',clubs:'C',members:'H',events:'A',costs:'Z',reviews:'N'};
  const amount=n=>Number.isSafeInteger(n)&&n>=0;
  function ensure(ok,msg){if(!ok)throw new Error(msg)}
  function date(d){
    ensure(typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&C.shift(d,0)===d,'日期无效');
  }
  function schedule(x){
    date(x.date);
    ensure(/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)&&typeof x.place==='string'&&x.place.trim(),'场地或时间异常');
  }
  function history(t){
    let status='待受理';
    for(const step of t.history){
      date(step.date);
      const next={'待受理':'assign','处理中':'reply','待回访':'visit'}[status];
      ensure(next&&step.action===C.labels[next],'工单流程不符 '+t.id);
      if(next==='visit'){
        ensure(['已办结','处理中'].includes(step.status)&&(!step.result||step.result===(step.status==='已办结'?'已解决':'需跟进')),'回访结论异常 '+t.id);
      }else ensure(step.status===(next==='assign'?'处理中':'待回访'),'工单步骤异常 '+t.id);
      status=step.status;
      if(step.due)date(step.due);
    }
    ensure(status===t.status&&Array.isArray(t.alerts)&&C.categories.includes(t.category),'工单状态异常 '+t.id);
    if(t.due)date(t.due);
  }
  function checkReview(s,r){
    const m=r.metrics;
    ensure(/^20\d{2}$/.test(r.year)&&Number.isInteger(r.manual)&&r.manual>0&&r.manual<=5&&
      [m.unique,m.members,m.done,m.approved,m.spent,m.budget,m.attendance].every(amount)&&
      m.done>0&&m.done<=m.approved&&m.unique<=m.members&&m.rate===m.unique/m.members&&r.completion===m.done/m.approved&&
      r.score===Math.round(40*m.rate+30*r.completion+6*r.manual),'年评分数或分母不符 '+r.id);
    if(!r.basis)return;
    const {roster,events}=r.basis;
    const ids=new Set(roster),seen=new Set(),members=new Set();
    ensure(ids.size===m.members&&ids.size===roster.length&&roster.every(id=>C.get(s,'members',id).clubId===r.clubId),'年评在册样本不符 '+r.id);
    let attendance=0,done=0;
    for(const x of events){
      date(x.date);
      ensure(x.date.startsWith(r.year)&&!seen.has(x.id)&&C.get(s,'events',x.id).clubId===r.clubId&&C.approved(x)&&
        amount(x.approved)&&amount(x.spent)&&x.spent<=x.approved&&amount(x.attendance)&&amount(x.waiting),'年评活动依据异常 '+r.id);
      seen.add(x.id);
      const costs=x.costs.map(id=>C.get(s,'costs',id));
      ensure(new Set(x.costs).size===x.costs.length&&costs.every(c=>c.eventId===x.id)&&C.sum(costs,'amount')===x.spent,'年评支出依据异常 '+r.id);
      if(x.status==='已结项'){
        done++;
        date(x.closed);
        const e=C.get(s,'events',x.id);
        ensure(e.status==='已结项'&&x.signs.length===x.attendance&&x.signs.length===e.signs.length&&
          new Set(x.signs.map(v=>v.memberId)).size===x.signs.length,'年评结项依据不符 '+r.id);
        for(const sign of x.signs){
          ensure(ids.has(sign.memberId)&&e.signs.some(z=>z.memberId===sign.memberId&&C.signId(e,z)===sign.id),'年评签到依据异常 '+r.id);
          members.add(sign.memberId);attendance++;
        }
      }else ensure(!x.signs.length&&!x.closed,'未结项签到不能计入年评');
    }
    ensure(done===m.done&&events.length===m.approved&&members.size===m.unique&&attendance===m.attendance&&
      C.sum(events,'approved')===m.budget&&C.sum(events,'spent')===m.spent,'年评汇总与凭据不符 '+r.id);
  }
  function checkSigns(e,register){
    const active=new Map(),waiting=new Map();
    for(const x of C.signHistory(e)){
      date(x.date);date(x.scheduled);
      if(x.legacy)ensure(x.id===e.id+'/'+x.memberId,'旧版签到编号不符');
      else register(x.id,'D');
      if(x.action==='签到'){
        ensure(!active.has(x.memberId)&&!waiting.has(x.memberId),'签到流水重复 '+e.id);
        active.set(x.memberId,x.id);
      }else{
        const from=waiting.has(x.memberId)?waiting:active;
        ensure(from.has(x.memberId)&&from.get(x.memberId)===x.source,'签到来源异常 '+e.id);
        from.delete(x.memberId);
        if(x.action==='改期待复核')waiting.set(x.memberId,x.source);
        else if(x.action===C.labels.confirmSign)active.set(x.memberId,x.id);
        else ensure(x.action===C.labels.uncheck,'未知签到操作');
      }
    }
    for(const [list,map] of [[e.signs,active],[C.waitingSigns(e),waiting]]){
      ensure(list.length===map.size&&list.every(x=>map.get(x.memberId)===C.signId(e,x)),'签到流水与名单不符 '+e.id);
      for(const x of list)date(x.date);
    }
  }
  function parse(raw){
    let source;
    try{source=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error('无法读取 JSON，请选择本应用导出的全部数据')}
    const s=C.validate(source);
    const seen=new Set(),ratings=new Set(),members=new Set(),budgets=new Map();
    function register(id,code){
      ensure(typeof id==='string'&&/^[A-Z]\d{4,}$/.test(id)&&id[0]===code&&!seen.has(id)&&
        Number(id.slice(1))<=s.seq,'单据编号重复、格式错误或超过流水号');
      seen.add(id);
    }
    for(const [k,code] of Object.entries(types)){
      for(const r of s[k]){
        register(r.id,code);
        date(r.date);
        if(['clubs','members','items','shows','events','services','charges','costs'].includes(k))ensure(typeof r.name==='string'&&r.name.trim(),'缺少名称 '+r.id);
        if(['members','events','reviews'].includes(k))C.get(s,'clubs',r.clubId);
        if(['services','charges','ratings'].includes(k)||k==='tickets'&&r.showId)C.get(s,'shows',r.showId);
      }
    }
    for(const r of s.repairs)for(const c of r.checks){
      date(c.date);
      if(!c.legacy)register(c.id,'V');
      else ensure(s.moves.some(m=>m.id===c.id&&m.repairId===r.id&&m.type==='维修归还'),'旧归库单缺失');
    }
    for(const m of s.members){
      const key=m.clubId+'|'+m.code;
      ensure(/^[A-Z0-9-]{2,16}$/.test(m.code)&&['已入会','已驳回','待审核'].includes(m.status),'会员编号或状态异常 '+m.id);
      if(m.status!=='已驳回'){ensure(!members.has(key),'本社会员重复 '+m.id);members.add(key)}
    }
    for(const r of s.shows)schedule(r);
    for(const c of s.charges){
      ensure(amount(c.price)&&c.price>0&&Number.isSafeInteger(c.qty)&&amount(c.amount)&&c.amount===C.qty(c.qty)*c.price,'收费单价与合计不符 '+c.id);
      if(c.serviceId)ensure(C.get(s,'services',c.serviceId).showId===c.showId,'服务与收费场次不符');
    }
    for(const r of s.ratings){
      const m=C.get(s,'members',r.memberId),key=r.showId+'|'+m.code;
      ensure(m.status==='已入会'&&!ratings.has(key)&&[r.art,r.interact,r.punctual].every(x=>Number.isInteger(x)&&x>=1&&x<=5),'场次重复评价或评分异常 '+r.id);
      ratings.add(key);
    }
    for(const t of s.tickets){
      C.get(s,'members',t.memberId);
      if(t.sourceId)ensure(C.showEntries(s,t.showId).some(v=>v.id===t.sourceId),'反馈凭据与场次不符 '+t.id);
      history(t);
    }
    for(const c of s.clubs)ensure(amount(c.limit),'年度额度无效');
    for(const c of s.costs)ensure(amount(c.amount)&&c.amount>0&&C.approved(C.get(s,'events',c.eventId)),'活动支出异常 '+c.id);
    for(const e of s.events){
      schedule(e);date(e.applied);
      ensure(Number.isInteger(e.cap)&&e.cap>0&&amount(e.approved)&&amount(e.budget)&&
        (C.approved(e)||(['已驳回','待审核'].includes(e.status)&&!e.approved)),'活动审批或容量异常 '+e.id);
      if(C.approved(e)){
        date(e.auditDate);
        const scope=e.clubId+e.date.slice(0,4);
        const total=(budgets.get(scope)||0)+e.approved;
        ensure(total<=C.get(s,'clubs',e.clubId).limit,'核准总额超过年度额度 '+e.id);
        budgets.set(scope,total);
      }
      checkSigns(e,register);
      for(const change of e.changes||[]){
        register(change.id,'B');date(change.date);schedule(change.from);
        if(change.to)schedule(change.to);
      }
      if(e.changeRequest){
        schedule(e.changeRequest.to);
        ensure(e.status==='已批准'&&e.changeRequest.to.date.slice(0,4)!==e.date.slice(0,4)&&
          e.changes?.some(x=>x.id===e.changeRequest.id&&x.action==='申请跨年'),'跨年申请异常 '+e.id);
      }
      if(e.settlement){
        const b=e.settlement;
        ensure(e.status==='已结项'&&b.approved===e.approved&&b.spent===C.used(s,e.id)&&
          JSON.stringify(b.signs)===JSON.stringify(e.signs.map(x=>C.signId(e,x)))&&
          JSON.stringify(b.costs)===JSON.stringify(s.costs.filter(x=>x.eventId===e.id).map(x=>x.id)),'结项凭据与明细不符 '+e.id);
      }
    }
    for(const r of s.reviews)checkReview(s,r);
    for(const l of s.logs){date(l.date);ensure(seen.has(l.target),'操作记录缺少原单')}
    return s;
  }
  root.YLArchive={parse,prefix,activeKey};
})(globalThis,globalThis.YLCulture);
