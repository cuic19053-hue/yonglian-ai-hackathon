/* 仅试排开班日的缺口，沿用 core.js 的资格、占用和周期校验。 */
(function (root, factory) {
  if (typeof module === 'object') module.exports = factory(require('./core.js'));
  else root.DayPlanner = factory(root.Workforce);
})(globalThis, function (W) {
  'use strict';
  const gap = s => s.count - s.people.length;
  function openings(db, date) {
    return db.shifts.filter(s => s.date === date && gap(s)).map(s => {
      const all = W.candidates(db, s);
      return {s, all, pool:all.filter(x => !x.reasons.length && x.alert === '正常')};
    });
  }
  // 一个候选同时满足两个单班，不保证满足班次组合。
  function incompatibility(db, selected, other, pid) {
    const reason = W.conflict(db, selected, other.s);
    if (reason) return reason;
    const {loads} = W.projection(db, pid, selected);
    const candidate = other.pool.find(x => x.p.id === pid);
    for (const l of loads) {
      const otherLoad = candidate.loads.find(x => x.key === l.key);
      if (otherLoad && W.alertFor(db, otherLoad.next + l.next - l.current) !== '正常')
        return '合排触发工时预警';
    }
    return '';
  }
  function impact(db, groups, selected, pids) {
    return groups.filter(g => g.s.id !== selected.id).flatMap(g => {
      const lost = g.pool.filter(x => pids.includes(x.p.id)).map(x =>
        ({pid:x.p.id, reason:incompatibility(db, selected, g, x.p.id)})).filter(x => x.reason);
      if (!lost.length) return [];
      return [{s:g.s, before:g.pool.length, left:g.pool.length-lost.length, lost}];
    });
  }
  function solve(db, date, firstId, budget, previous=null) {
    const origin=previous?.db || db;
    const originals=new Map(origin.shifts.map(s=>[s.id,s]));
    const kept=(id,pid)=>originals.get(id).people.includes(pid);
    const groups = openings(db, date);
    const needed = groups.reduce((n,g) => n + gap(g.s), 0);
    const choices = new Map(); // pid -> trial shifts (same person may take adjacent shifts)
    const rows = [];
    function eligible(g, x) {
      const prior = choices.get(x.p.id);
      if (!prior?.length) return true;
      if (prior.some(y => y.s.id === g.s.id || W.conflict(db, y.s, g.s))) return false;
      return x.loads.every(l => {
        let total = l.next;
        for (const y of prior) {
          const load = y.x.loads.find(v => v.key === l.key);
          if (load) total += load.next - load.current;
        }
        return W.alertFor(db, total) === '正常';
      });
    }
    let cross = 0, loadCost = 0, retained = 0;
    function push(g, x) {
      const pid = x.p.id;
      if (!choices.has(pid)) choices.set(pid, []);
      choices.get(pid).push({s:g.s, x});
      rows.push({id:g.s.id, pid});
      if (kept(g.s.id,pid)) retained++;
      else if (!x.local) cross++;
      loadCost += Math.max(...x.loads.map(l=>l.next));
    }
    function pop(x) {
      choices.get(x.p.id).pop();
      const {id,pid}=rows.pop();
      if (kept(id,pid)) retained--;
      else if (!x.local) cross--;
      loadCost -= Math.max(...x.loads.map(l=>l.next));
    }
    const snapshot = () => ({rows:[...rows], gap:needed-rows.length, cross, loadCost, retained});
    // 基线使用所选班优先，其余按原表顺序，使用同一批无警报人选。
    for (const g of [...groups].sort((a,b) => Number(b.s.id===firstId)-Number(a.s.id===firstId))) {
      let count = gap(g.s);
      for (const x of g.pool) {
        if (!eligible(g,x)) continue;
        push(g,x);
        if (!--count) break;
      }
    }
    const local = snapshot();
    let best = previous ? {...previous.seed,rows:[...previous.seed.rows,...previous.flexible],retained:previous.flexible.length} : local;
    choices.clear();
    rows.length = cross = loadCost = retained = 0;
    const order = groups.filter(g => g.pool.length || (previous && g.s.people.length<originals.get(g.s.id).people.length)).sort((a,b) =>
      a.pool.length-gap(a.s) - (b.pool.length-gap(b.s)) || a.s.id-b.s.id);
    const suffix = [0];
    for (let i=order.length-1; i>=0; i--) {
      const g = order[i];
      g.pool.sort((a,b) => Number(b.local)-Number(a.local) || a.next-b.next || a.p.id-b.p.id);
      suffix.unshift(suffix[0] + Math.min(g.pool.length,gap(g.s)));
    }
    let nodes = 0, limited = false;
    function search(index, offset, count) {
      if (++nodes > budget) { limited = true; return; }
      const betterTie=retained>best.retained || (retained===best.retained &&
        (cross<best.cross || (cross===best.cross && loadCost<best.loadCost)));
      if ((!previous || index===order.length) && (rows.length>best.rows.length ||
        (rows.length===best.rows.length && betterTie))) best=snapshot();
      if (index === order.length) return;
      const g = order[index], remaining = gap(g.s)-count;
      const bound = rows.length + Math.min(remaining,g.pool.length-offset) + suffix[index+1];
      if (bound < best.rows.length || (!previous && bound === best.rows.length && cross > best.cross)) return;
      for (let i=offset; remaining && i<g.pool.length; i++) {
        const x = g.pool[i];
        if (!eligible(g,x)) continue;
        push(g,x);
        search(index,i+1,count+1);
        pop(x);
        if (limited) return;
      }
      // 空岗是允许的结果。保留某个空岗可能使另外两班都有人。
      if (count+g.s.people.length>=originals.get(g.s.id).people.length) search(index+1,0,0);
    }
    if (suffix[0] + order.length > 400) limited = true;
    else search(0,0,0);

    function verify(plan) {
      // 对两个试排独立重放真实写入路径，任一新冲突即拒绝输出整份方案。
      const drops=(previous?.flexible||[]).filter(r=>!plan.rows.some(row=>row.id===r.id && row.pid===r.pid));
      const added=plan.rows.filter(row=>!kept(row.id,row.pid));
      const after = added.length ? W.change(origin,{type:'applyPlan',date,rows:added,drops,reviewMoves:true}) : origin;
      const moved = origin.shifts.filter(s => s.date === date &&
        s.people.some(pid => !W.movable(origin,s,pid) && !W.getShift(after,s.id).people.includes(pid))).length;
      const missing = groups.flatMap(g => {
        const s = W.getShift(after,g.s.id);
        if (!gap(s)) return [];
        const all = W.candidates(after,s);
        const reasons = new Map();
        for (const c of all) for (const reason of c.reasons.length ? c.reasons : [c.alert]) {
          const key = reason.split(' · ')[0].split('（')[0];
          reasons.set(key,(reasons.get(key)||0)+1);
        }
        return [{s, count:gap(s), reasons:[...reasons].sort((a,b)=>b[1]-a[1]).slice(0,3)}];
      });
      const conflicts = added.filter(({id,pid}) => {
        const s = W.getShift(after,id);
        const trial = {...s,people:s.people.filter(p=>p!==pid)};
        const others = {...after,shifts:after.shifts.map(item=>item.id===id?trial:item)};
        return W.issues(others,W.getPerson(others,pid),trial).length || W.projection(others,pid,trial).over;
      }).length;
      return {...plan, rows:added, drops, conflicts, moved, missing};
    }
    if(previous) return {plan:best.gap<previous.seed.gap?verify(best):null,limited,nodes};
    return {date, needed, local:verify(local), global:verify(best), limited, nodes, groups};
  }
  function compare(db,date,firstId,budget=20000) {
    const result=solve(db,date,firstId,budget);
    if(!result.global.gap || result.limited) return result;
    const flexible=[];
    const shifts=db.shifts.map(s=>{
      if(s.date!==date) return s;
      const people=s.people.filter(pid=>{
        if(!W.movable(db,s,pid)) return true;
        flexible.push({id:s.id,pid});
        return false;
      });
      return {...s,people};
    });
    if(!flexible.length) return result;
    const extra=solve({...db,shifts},date,firstId,budget-result.nodes,{db,flexible,seed:result.global});
    result.nodes+=extra.nodes;
    result.limited=extra.limited;
    if(extra.plan) {
      result.replan=extra.plan;
      for(const {id} of extra.plan.drops) if(!result.groups.some(g=>g.s.id===id))
        result.groups.push({s:W.getShift(db,id),pool:[],all:[]});
    }
    return result;
  }
  return {openings, impact, compare};
});
