/* 登记后的逐席反事实。每个试算从同一份当前班表出发，后备不互相预留。 */
(function(root,make){
  if(typeof module==='object') module.exports=make(require('./core'),require('./relief'),require('./demo'));
  else root.Relay=make(root.Workforce,root.Relief,root.workforceSample);
})(globalThis,function(W,R,demo){
  'use strict';
  const badge=x=>'#'+x.shiftId+' '+R.code(x.pid);
  function roots(db,date){
    return R.history(db,date).filter(e=>!e.cover.source);
  }
  function probe(db,x,reason='decline',limit=3,exclude=0){
    if(R.arrival(db,x).locked) throw Error('已有考勤或暂存打卡，请先核对小时考勤');
    return R.compare(db,{id:x.shiftId,pid:x.pid,source:x.id,reason,limit,exclude});
  }
  function inspect(db,event){
    const trace=R.trace(db,event);
    const rows=trace.active.map(x=>{
      const s=W.getShift(db,x.shiftId),p=W.getPerson(db,x.pid);
      const receipt=W.receipt(db,s,x.pid),eta=R.arrival(db,x);
      const test=eta.locked?null:probe(db,x);
      const priority=eta.locked?3:test.best.gap?0:eta.delay?1:2;
      return {x,s,p,receipt,eta,test,priority};
    }).sort((a,b)=>a.priority-b.priority || a.s.start.localeCompare(b.s.start) || a.x.id-b.x.id);
    const notices=trace.changes.filter(e=>e.kind==='release');
    return {...trace,rows,notices,
      pending:rows.reduce((n,t)=>n+t.receipt.missing.length,0)+notices.filter(e=>!e.notice).length,
      tested:rows.filter(t=>t.test).length,
      exposed:rows.filter(t=>t.test?.best.gap).length,
      dayGap:W.daily(db,event.date).gap};
  }
  function route(plan){
    return plan.steps.map(x=>R.code(x.pid)+' → #'+x.id).join('，') || '留缺，转人工协调';
  }
  function backup(row){
    return !row.test?'转考勤核实':row.test.best.gap?
      (row.test.limited?'搜索触顶，待核':'未找到后备'):'可试 '+route(row.test.best);
  }
  const seatText=seat=>'#'+seat.id+' '+(seat.s?seat.s.site+' 缺 '+seat.gap+' 人次':'已删除');
  function brief(db,state){
    const {root,seats,rows,dayGap,exposed,tested,pending,notices}=state;
    const lines=['合成交接 #'+root.id+' · '+root.date+' · 未发送，按开班日',
      '现场主管｜全日缺 '+dayGap+' 人次，'+seats.map(seatText).join('，'),
      '单人拒接试算 '+tested+' 席，未找到后备 '+exposed+' 席，回执及撤班告知待核 '+pending+' 项。',
      '各席独立复算，最多撤回 3 个暂排，不锁人。后备须重新核实。'];
    for(const {x,s,p,receipt,eta,...rest} of rows){
      const role=k=>W.responseRoles[k]+(receipt.missing.includes(k)?'待核':'已录');
      lines.push('',R.code(p.id)+' · '+R.slot(s)+' · 指派 #'+x.id,
        receipt.roles.map(k=>role(k)+(k==='loan'?'（'+p.site+'）':'')).join(' / '),
        '人事考勤｜'+eta.label+'。预报不入账，实到以核实的打卡为准。',
        '若本人拒接｜'+backup(rest));
    }
    for(const x of notices) lines.push('原班告知｜'+badge(x)+' '+x.site+' '+(x.notice?'已核':'待核'));
    return [...lines,'','变更核对',...R.follow(db,root)].join('\r\n');
  }
  // 两份副本均调用业务命令生成。没有读写浏览器存档的入口。
  function rehearsal(kind){
    const chain=kind==='chain';
    let db=demo();
    if(chain) db=W.change(db,{type:'assign',id:101,pids:[22,23]});
    const options=chain?{id:103,pid:7}:{id:107,pid:17};
    const plan=R.compare(db,options).best;
    return R.apply(db,{options,plan:plan.key,serial:db.serial,verified:true,ref:'合成起点'});
  }
  return {roots,probe,inspect,route,backup,seatText,brief,rehearsal};
});
