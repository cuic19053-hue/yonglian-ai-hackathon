/* 当日联排的只读投影。分钟用同一条绝对时间轴，避免午夜回绕。 */
(function(root,factory){
  if(typeof module==='object') module.exports=factory(require('./core'),require('./planner'));
  else root.Dispatch=factory(root.Workforce,root.DayPlanner);
})(globalThis,function(W,P){
  'use strict';
  const start=s=>Date.parse(s.date)/60000+W.minutes(s.start);
  const end=s=>start(s)+W.minutes(s.end)-W.minutes(s.start)+(s.overnight?1440:0);
  function interval(db,a,b){
    const overlap=Math.max(0,Math.min(end(a),end(b))-Math.max(start(a),start(b)));
    const trip=overlap?null:W.transfer(db,a,b);
    return {overlap,trip,margin:trip?trip.gap-trip.required:null};
  }
  // 保留与冲突检查相同的计划占用。实勤晚走或早到也会压缩转场时间。
  function neighbours(db,s,pid){
    const assigned=db.shifts.filter(t=>t.id!==s.id && t.people.includes(pid));
    const bySide=[null,null];
    for(const t of assigned){
      const before=end(t)<=start(s);
      if(!before && start(t)<end(s)) continue;
      const {from,to,trip}=before?W.tripWindow(db,pid,t,s):W.tripWindow(db,pid,s,t);
      const gap=start(to)-end(from);
      const side=before?0:1;
      if(gap>=1440 || gap>=(bySide[side]?.gap??Infinity)) continue;
      bySide[side]={s:before?from:to,basis:before?to:from,gap,pid,assigned:true,trip,overlap:0,
        margin:trip?trip.gap-trip.required:null,actual:!!(from.kind||to.kind)};
    }
    return bySide.filter(x=>x?.trip);
  }
  function inspect(db,s,picks=[]){
    const groups=P.openings(db,s.date);
    const current=groups.find(g=>g.s.id===s.id);
    const losses=P.impact(db,groups,s,picks);
    const all=current?.all||W.candidates(db,s);
    const links=[];
    for(const c of all){
      if(c.reasons.length) continue;
      const pid=c.p.id;
      c.losses=P.impact(db,groups,s,[pid]);
      c.trips=neighbours(db,s,pid).sort((a,b)=>a.margin-b.margin);
      if(!current) continue;
      for(const g of groups){
        if(g===current || !g.pool.some(x=>x.p.id===pid)) continue;
        const threat=c.losses.find(r=>r.s.id===g.s.id);
        const combined=losses.find(r=>r.s.id===g.s.id);
        const left=combined?.left??g.pool.length;
        links.push({s:g.s,pid,before:g.pool.length,left,reason:threat?.lost[0].reason,
          critical:!!threat && (g.pool.length===1 || !left),...interval(db,s,g.s)});
      }
      links.push(...c.trips);
    }
    // 单班满员后仍可核对已排班次与相邻点位的通勤余量。
    for(const pid of s.people) links.push(...neighbours(db,s,pid).map(x=>({...x,booked:true})));
    const rank=r=>r.margin<0?0:r.critical?1:r.reason?2:r.trip?3:4;
    links.sort((a,b)=>rank(a)-rank(b) || (a.margin??0)-(b.margin??0));
    return {all,losses,links,groups};
  }
  // 按试排去向说明另一班失去谁，同时标出同批是否已补齐。
  function effects(db,groups,plan){
    const changes=[];
    for(const {s} of groups){
      const ids=plan.rows.filter(r=>r.id===s.id).map(r=>r.pid);
      if(!ids.length) continue;
      for(const loss of P.impact(db,groups,s,ids)){
        const unresolved=plan.missing.find(m=>m.s.id===loss.s.id);
        changes.push({...loss,from:s,unfilled:unresolved?.count||0});
      }
    }
    return changes.sort((a,b)=>b.unfilled-a.unfilled || a.left-b.left);
  }
  const clock=n=>String(Math.floor(n/60)%24).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  function scale(a,b){
    const first=Math.min(start(a),start(b)),last=Math.max(end(a),end(b));
    const step=[15,30,60,120,180,240,360,720].find(m=>m*5>=last-first)||1440;
    const min=Math.floor(first/step)*step,max=Math.ceil(last/step)*step;
    const pos=n=>100*(n-min)/(max-min);
    const axis=[];
    for(let n=min;n<=max;n+=step) axis.push({x:pos(n),label:clock(n),midnight:n%1440===0});
    const bars=[a,b].map(t=>({x:pos(start(t)),width:pos(end(t))-pos(start(t))}));
    const left=Math.max(start(a),start(b)),right=Math.min(end(a),end(b));
    return {axis,bars,band:{x:pos(Math.min(left,right)),width:Math.abs(pos(right)-pos(left))}};
  }
  return {inspect,interval,effects,scale};
});
