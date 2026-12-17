/* 纯业务层。浏览器直接加载，测试使用 CommonJS，无需模块服务器。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Workforce = api;
})(globalThis, function () {
  'use strict';
  const sites = {
    '中央厨房': ['配餐打包', '餐饮服务', '分拣包装'],
    '生鲜门店': ['理货补货', '收银服务', '分拣包装'],
    '配送中心': ['分拣包装', '仓储装卸', '理货补货'],
    '农耕园区': ['游客接待', '餐饮服务', '配餐打包']
  };
  const rates = { 配餐打包: 24, 餐饮服务: 26, 理货补货: 23, 收银服务: 25, 分拣包装: 22, 仓储装卸: 30, 游客接待: 27 };
  const roles = Object.keys(rates);
  const demoDate = '2026-12-15';
  const assert = (ok, reason) => { if (!ok) throw Error(reason); };
  const dayMs = 86400000;
  const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const duration = row => row.segments ? parts(row).reduce((n,p)=>n+duration(p),0) :
    (row.pieces ? row.pieces.reduce((n,p)=>n+minutes(p.end)-minutes(p.start),0) :
      minutes(row.end) - minutes(row.start) + (row.overnight?1440:0)) -
    (row.rest || 0) - (row.overnight ? row.nextRest||0 : 0);
  const hours = value => String(Number((value / 60).toFixed(2)));
  const validDate = value => typeof value === 'string' && /^20\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  const addDays = (date, n) => new Date(Date.parse(date) + n * dayMs).toISOString().slice(0, 10);
  const inRange = (row, period) => row.date >= period.start && row.date <= period.end;
  // 跨午夜的记录只有一个业务编号，分段仅用于核验、统计和导出。
  function parts(row) {
    if (row.segments) {
      // 先切到自然日，再合计同一班次的成对打卡。段间空档不进入扣休或取整。
      const {segments,nextRest,nextBank,...base}=row;
      const days=[];
      for(const {date,start,end} of segments.flatMap(parts)){
        if(days.at(-1)?.date!==date) days.push({...base,date,start,overnight:false,pieces:[],
          rest:(date===row.date?row.rest:nextRest)||0,bank:(date===row.date?row.bank:nextBank)||0});
        const day=days.at(-1);
        day.end=end;
        day.pieces.push({start,end});
      }
      return days;
    }
    if (!row.overnight) return [row];
    const {nextRest, nextBank, ...base}=row;
    const first={...base,overnight:false,end:'24:00'};
    if(row.end==='00:00') return [first];
    return [first,{...base,overnight:false,date:addDays(row.date,1),start:'00:00',rest:nextRest||0,bank:nextBank||0}];
  }
  const during = (row,period) => parts(row).filter(x=>inRange(x,period));
  const periodMinutes = (row,period) => during(row,period).reduce((n,part)=>n+duration(part),0);
  function periodOf(db, date) {
    const {anchor, days} = db.rules;
    const offset = Math.floor((Date.parse(date) - Date.parse(anchor)) / dayMs / days) * days;
    const start = addDays(anchor, offset);
    return {start, end: addDays(start, days - 1)};
  }
  function validTime(row) {
    assert(validDate(row.date), '请填写 2000 至 2099 年之间的有效日期');
    const format = /^([01]\d|2[0-3]):[0-5]\d$/;
    assert(format.test(row.start) && format.test(row.end), '请填写有效的开始和结束时间');
    if (row.overnight) {
      assert(row.overnight===true && row.end<row.start, '次日结束时，结束时刻须早于开始时刻，单班须短于 24 小时');
      assert(validDate(addDays(row.date,1)), '次日超出支持的日期范围');
    } else assert(row.end>row.start, '结束时间须晚于开始时间，跨日请勾选次日结束');
  }
  function getPerson(db, id) {
    const person = db.people.find(p => p.id === id);
    assert(person, '未找到该人员，请刷新后重试');
    return person;
  }
  function getShift(db, id) {
    const shift = db.shifts.find(s => s.id === id);
    assert(shift, '未找到该班次，请重新选择');
    return shift;
  }
  const isLogged = (db, shiftId, pid) => db.logs.some(l => l.shiftId === shiftId && l.pid === pid);
  const punchDraft = (db,shiftId,pid) => db.punchDrafts?.find(d=>d.shiftId===shiftId && d.pid===pid);
  function pending(db, pid) {
    return db.shifts.filter(s => s.people.includes(pid) && !isLogged(db, s.id, pid));
  }
  function occupancy(db, pid, date, ignoreId) {
    return [
      ...db.shifts.filter(s => s.id !== ignoreId && s.people.includes(pid)),
      ...db.logs.filter(l => l.pid === pid && (ignoreId == null || l.shiftId!==ignoreId))
    ];
  }
  const startAt = row => Date.parse(row.date) / 60000 + minutes(row.start);
  const endAt = row => Date.parse(row.date) / 60000 + minutes(row.end) + (row.overnight ? 1440 : 0);
  const routes=Object.keys(sites).flatMap(from=>Object.keys(sites).filter(to=>to!==from).map(to=>from+' → '+to));
  function transfer(db, a, b) {
    if (!a.site || !b.site || a.site===b.site) return null;
    const [from,to]=startAt(a)<=startAt(b)?[a,b]:[b,a];
    const route=from.site+' → '+to.site;
    const extra=db.rules.extra?.[route] || 0;
    const required=db.rules.travel + extra;
    const earliest=new Date((endAt(from)+required)*60000).toISOString();
    return {route,extra,required,earliest:earliest.slice(0,10)+' '+earliest.slice(11,16),gap:startAt(to)-endAt(from)};
  }
  // 两个查看方向共用同一对边界。提前签退或迟到不会释放计划占用。
  function tripWindow(db,pid,earlier,later) {
    const out=db.logs.find(l=>l.pid===pid && l.shiftId===earlier.id && l.kind==='work');
    const incoming=db.logs.find(l=>l.pid===pid && l.shiftId===later.id && l.kind==='work');
    const from=out && endAt(out)>endAt(earlier)?out:earlier;
    const to=incoming && startAt(incoming)<startAt(later)?incoming:later;
    return {from,to,trip:transfer(db,from,to)};
  }
  function conflict(db, row, block) {
    const gap = Math.max(startAt(block) - endAt(row), startAt(row) - endAt(block));
    if (gap < 0) return '时段冲突';
    if (gap>=db.rules.travel+180) return '';
    const trip=transfer(db,row,block);
    if(trip && gap<trip.required) return '转场不足 '+trip.required+' 分钟（仅 '+gap+' 分钟） · '+
      trip.route+'，最早 '+trip.earliest+' 到';
    return '';
  }
  function clashes(db, pid, row, ignoreId) {
    const reasons = [];
    for (const block of occupancy(db, pid, row.date, ignoreId)) {
      const reason = conflict(db, row, block);
      const where = block.kind === 'leave' ? '调休' : block.site;
      const date = row.date !== block.date ? block.date + ' ' : '';
      if (reason) reasons.push(reason + ' · ' + date + where + ' ' + block.start + '–' + (block.overnight?'次日 ':'') + block.end);
    }
    return [...new Set(reasons)];
  }
  // 老存档只有共用截止日。首次分岗位登记时保留旧期限，不延长其他岗位。
  function certificates(p,role) {
    return p.certificates?.[role] || (p.skills.includes(role) && p.expiry ? [{from:'2000-01-01',until:p.expiry}] : []);
  }
  function validity(p,role,date) {
    const spans=certificates(p,role);
    const current=spans.filter(v=>v.from<=date).at(-1);
    const until=current?.until || '';
    const status=!p.skills.includes(role)?'待培训':!current?'尚未生效':until<date?'资格过期':
      until<=addDays(date,1)?'即将到期':'已就绪';
    return {status,until,from:current?.from || spans[0]?.from || '',valid:!!current && until>=date};
  }
  const lastDay = row => row.overnight && row.end!=='00:00' ? addDays(row.date,1) : row.date;
  function qualifiedFor(p,shift) {
    return validity(p,shift.role,shift.date).valid && validity(p,shift.role,lastDay(shift)).valid;
  }
  function covers(p,shift) {
    const start=minutes(shift.start), end=minutes(shift.end)+(shift.overnight?1440:0);
    const a=minutes(p.start), b=minutes(p.end)+(p.overnight?1440:0);
    return (start>=a && end<=b) || (p.overnight && start>=a-1440 && end<=b-1440);
  }
  function qualification(p, shift) {
    const reasons = [];
    if (!p.hired) reasons.push('尚未确认入职');
    if (!p.skills.includes(shift.role)) reasons.push('缺少' + shift.role + '培训');
    else if (!qualifiedFor(p,shift)) {
      const v=validity(p,shift.role,shift.date);
      reasons.push(v.status==='尚未生效' ? '资格尚未生效 · '+v.from :
        '资格已过期 · '+shift.role+' 有效至 '+v.until+'，须覆盖 '+lastDay(shift));
    }
    if (!covers(p,shift)) reasons.push('可用时段 ' + p.start + '–' + (p.overnight?'次日 ':'') + p.end + ' 不覆盖班次');
    return reasons;
  }
  const responseRoles = {employee:'员工接单',loan:'借出点位',manager:'现场主管'};
  const releaseReasons = {mistake:'排班调整',decline:'本班拒单',denied:'借出未同意',absent:'临时无法到岗'};
  // 同一人撤班再排是新的一次指派。预报只归属于原排班事件。
  function activeBook(db,shiftId,pid) {
    const last=(db.events||[]).findLast(e=>e.shiftId===shiftId && e.pid===pid && ['release','book'].includes(e.kind));
    return last?.kind==='book'?last:null;
  }
  function forecastFor(db,source) {
    return (db.events||[]).findLast(e=>e.kind==='eta' && e.source===source)?.delay || 0;
  }
  function receipt(db, shift, pid) {
    const foreign = getPerson(db,pid).site !== shift.site;
    const roles = foreign ? ['employee','loan','manager'] : ['employee','manager'];
    const entry = shift.replies?.[pid];
    const replies = entry || {};
    const missing = roles.filter(role => !replies[role]);
    const status = !entry ? '原表未核' : missing.length ? '待回执' : '回执齐';
    return {status,roles,missing,replies};
  }
  function lockReason(db,s,pid) {
    if(!s.people.includes(pid)) return '已移出';
    if(isLogged(db,s.id,pid)) return '已考勤';
    if(punchDraft(db,s.id,pid)) return '暂存打卡';
    const {status,replies}=receipt(db,s,pid);
    if(status==='原表未核') return '原表保留';
    if(Object.keys(replies).length) return '已有回执 · '+Object.keys(replies).map(k=>responseRoles[k]).join('、');
    const last=(db.events||[]).findLast(e=>e.shiftId===s.id && e.pid===pid && e.kind!=='eta');
    if(last?.kind!=='book') return '有回复历史或缺暂排记录';
    if(forecastFor(db,last.id)) return '已有迟到预报，须人工核实';
    if(last.reviewed) return '工时已人工复核';
    return parts(s).every(part=>summary(db,pid,periodOf(db,part.date)).alert==='正常')?'':'工时预警';
  }
  const movable=(db,s,pid)=>!lockReason(db,s,pid);
  const exclusions = db => (db.events||[]).filter(e => e.kind==='release' && !e.restored && e.reason!=='mistake');
  function exclusionReasons(db,p,shift) {
    return exclusions(db).filter(e => {
      if (e.pid!==p.id) return false;
      if (e.reason==='decline') return e.shiftId===shift.id;
      if (e.reason==='denied' && p.site===shift.site) return false;
      return startAt(e)<endAt(shift) && startAt(shift)<endAt(e);
    }).map(e=>releaseReasons[e.reason]+' · '+e.date+' '+e.start+'–'+(e.overnight?'次日 ':'')+e.end);
  }
  function evidence(cmd) {
    const ref=String(cmd.ref||'').trim();
    assert(ref && ref.length<=40, '请填写 1 至 40 字的合成凭据号或说明');
    return ref;
  }
  function recordEvent(db,s,pid,kind,details) {
    const {id:shiftId,date,start,end,overnight,site,role}=s;
    const event={id:++db.serial,kind,shiftId,pid,date,start,end,overnight:!!overnight,site,role,...details};
    (db.events ||= []).push(event);
    return event;
  }
  // 撤班告知与本人接单是两件事。只读在排班和撤回记录，不带出其他人的资料。
  function changesForDay(db,date) {
    return (db.events||[]).filter(e=>e.date===date && e.kind==='release' && e.reason==='mistake');
  }
  function itinerary(db,pid,date) {
    const p=getPerson(db,pid);
    const shifts=db.shifts.filter(s=>s.people.includes(pid) && s.date<=date && lastDay(s)>=date)
      .sort((a,b)=>startAt(a)-startAt(b));
    const active=shifts.map((s,i)=>{
      const prior=shifts[i-1];
      const trip=prior?tripWindow(db,pid,prior,s).trip:null;
      const {status,missing}=receipt(db,s,pid);
      return {id:s.id,date:s.date,start:s.start,end:s.end,overnight:!!s.overnight,site:s.site,role:s.role,
        status,missing,trip,logged:isLogged(db,s.id,pid)};
    });
    const removed=(db.events||[]).filter(e=>e.pid===pid && e.kind==='release' && e.date<=date && lastDay(e)>=date)
      .filter(e=>!active.some(s=>s.id===e.shiftId)).map(e=>({
        id:e.shiftId,date:e.date,start:e.start,end:e.end,overnight:e.overnight,site:e.site,role:e.role
      }));
    return {pid:p.id,date,active,removed:[...new Map(removed.map(s=>[s.id,s])).values()]};
  }
  function issues(db, p, shift) {
    if (shift.people.includes(p.id)) return ['已在本班次'];
    return [...qualification(p, shift), ...exclusionReasons(db,p,shift), ...clashes(db, p.id, shift)];
  }
  function audit(db,date) {
    const rows=[];
    for(const s of db.shifts.filter(s=>s.date===date)) {
      for(const pid of s.people) {
        if(isLogged(db,s.id,pid)) continue;
        const p=getPerson(db,pid);
        const reasons=[...qualification(p,s),...exclusionReasons(db,p,s),...clashes(db,pid,s,s.id)];
        const spans=new Set(parts(s).map(part=>periodOf(db,part.date).start));
        for(const start of spans){
          const x=summary(db,pid,periodOf(db,start));
          if(x.total>db.rules.limit*60) reasons.push(start+' 起预计 '+x.total+' 分钟，超过上限 '+db.rules.limit*60+' 分钟');
        }
        if(reasons.length) rows.push({s,p,reasons});
      }
    }
    return rows;
  }
  function alertFor(db, total) {
    const limit = db.rules.limit * 60;
    return total >= limit ? '已达上限' : total >= limit * db.rules.warning / 100 ? '临近上限' : '正常';
  }
  function summary(db, pid, period) {
    const history = db.logs.filter(l => l.pid === pid).flatMap(parts);
    const logs = history.filter(l => inRange(l,period));
    const sum = rows => rows.reduce((s, l) => s + duration(l), 0);
    const actual = sum(logs.filter(l => l.kind === 'work'));
    const leave = sum(logs.filter(l => l.kind === 'leave'));
    const planned = sum(pending(db, pid).flatMap(s=>during(s,period)));
    const total = actual + planned;
    const balance = history.filter(l => l.date <= period.end)
      .reduce((s, l) => s + (l.kind === 'leave' ? -duration(l) : l.bank), 0);
    return {actual, planned, leave, total, balance, alert: alertFor(db, total)};
  }
  function projection(db, pid, shift) {
    const loads = [];
    for (const part of parts(shift)) {
      const period=periodOf(db,part.date);
      let load=loads.find(x=>x.key===period.start);
      if(!load) {
        const current=summary(db,pid,period).total;
        load={key:period.start,current,next:current};
        loads.push(load);
      }
      load.next+=duration(part);
    }
    const peak=Math.max(...loads.map(l=>l.next));
    return {current:loads[0].current,next:loads[0].next,loads,alert:alertFor(db,peak),over:peak>db.rules.limit*60};
  }
  function candidates(db, shift) {
    return db.people.filter(p => !shift.people.includes(p.id)).map(p => {
      const reasons = issues(db, p, shift);
      const forecast = projection(db, p.id, shift);
      if (forecast.over) reasons.push('超过周期上限 ' + db.rules.limit + ' 小时 · '+forecast.loads.filter(l=>l.next>db.rules.limit*60).map(l=>l.key+' 起 '+l.next+' 分钟').join('，'));
      const local = p.site === shift.site;
      return {p, local, reasons, ...forecast};
    }).sort((a, b) => Number(!!a.reasons.length) - Number(!!b.reasons.length) ||
      a.next - b.next || Number(b.local) - Number(a.local) || a.p.id - b.p.id);
  }
  // Work minutes exchanged for leave carry their original site, role and rate.
  // Replay chronologically so backdated operations can never overdraw a later balance.
  function ledger(db) {
    const queues = new Map();
    const rows = [];
    function add(log, source, paid, bank) {
      rows.push({id:log.id, pid:log.pid, date:log.date, kind:log.kind, start:log.start, end:log.end,
        site:source.site, role:source.role, rate:source.rate, source:source.id,
        sourceDate:source.date, rest:log.rest||0, actual:log.kind === 'work' ? duration(log) : 0, bank, paid,
        ...(log.pieces ? {pieces:log.pieces,punchRef:log.punchRef} : {}),
        cents:Math.round(paid * Math.round(source.rate * 100) / 60)});
    }
    const logs = db.logs.flatMap(parts).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start) || a.id-b.id);
    for (const l of logs) {
      if (!queues.has(l.pid)) queues.set(l.pid, []);
      const queue = queues.get(l.pid);
      if (l.kind === 'work') {
        add(l, l, duration(l) - l.bank, l.bank);
        if (l.bank) queue.push({source:l, available:l.bank});
      } else {
        let remaining = duration(l);
        while (remaining > 0) {
          assert(queue.length, l.date + ' 调休余额不足，不能透支或使用未来工时');
          const head = queue[0];
          const used = Math.min(head.available, remaining);
          head.available -= used;
          remaining -= used;
          add(l, head.source, used, -used);
          if (!head.available) queue.shift();
        }
      }
    }
    return rows;
  }
  function replayBalances(before,after,log,action) {
    // 回填或撤销更早的余额会改变已存在的调休来源，按实际兑付日留痕。
    const group=rows=>{
      const result=new Map();
      for(const r of rows) {
        if(r.pid!==log.pid || r.kind!=='leave' || r.id===log.id) continue;
        const key=r.id+'@'+r.date;
        if(!result.has(key)) result.set(key,[]);
        result.get(key).push(r);
      }
      return result;
    };
    const current=group(ledger(after)); // 透支在此抛错，原存档保持不变
    if(!current.size) return;
    for(const [key,prior] of group(ledger(before))){
      const revised=current.get(key);
      if(!revised || JSON.stringify(prior)===JSON.stringify(revised)) continue;
      const {date,id,pid}=prior[0];
      (after.reallocations ||= []).push({date,pid,id,trigger:log.id,action,
        sequence:after.serial,before:prior,after:revised});
    }
  }
  // 只对比本期同一来源日的多次调休兑付。原有逐笔计薪、FIFO 余额均不改动。
  function leaveRounding(rows) {
    const groups=new Map();
    for(const r of rows){
      if(r.kind!=='leave') continue;
      const key=r.source+'@'+r.sourceDate;
      if(!groups.has(key)) groups.set(key,{source:r.source,sourceDate:r.sourceDate,rate:r.rate,paid:0,cents:0,items:[]});
      const group=groups.get(key);
      group.paid+=r.paid;
      group.cents+=r.cents;
      group.items.push({id:r.id,date:r.date,paid:r.paid,cents:r.cents});
    }
    return [...groups.values()].map(g=>({...g,combined:Math.round(g.paid*Math.round(g.rate*100)/60)}))
      .filter(g=>g.items.length>1 && g.cents!==g.combined);
  }
  function statement(db,pid,period) {
    const rows=ledger(db).filter(r=>r.pid===pid && inRange(r,period));
    const stats=summary(db,pid,period);
    const plans=pending(db,pid).flatMap(s=>during(s,period));
    const sum=key=>rows.reduce((n,r)=>n+r[key],0);
    const banked=rows.reduce((n,r)=>n+Math.max(0,r.bank),0);
    const opening=stats.balance-sum('bank');
    const history=(db.revisions||[]).filter(record=>record.before.pid===pid &&
      [record.before,record.after].some(l=>l && during(l,period).length));
    const reallocations=(db.reallocations||[]).filter(r=>r.pid===pid && inRange(r,period));
    const punchNotes=(db.punchNotes||[]).filter(r=>r.pid===pid && r.date<=period.end && r.until>=period.start);
    return {...stats,opening,banked,paid:sum('paid'),cents:sum('cents'),rows,plans,history,reallocations,punchNotes,
      rounding:leaveRounding(rows)};
  }
  function checkSegments(s,rows,draft) {
    assert(Array.isArray(rows) && rows.length,'请填写打卡时段');
    let last=-Infinity;
    const format=/^([01]\d|2[0-3]):[0-5]\d$/;
    return rows.map(({date,start,end,overnight=false},i)=>{
      const label='第 '+(i+1)+' 段';
      assert(date===s.date || date===lastDay(s),label+'到岗日期不在班次内');
      assert(typeof overnight==='boolean' && (!overnight || date===s.date),label+'不能再次跨日');
      const part={date,start,end,overnight};
      if(!draft || (start && end)){
        assert(start && end,label+'缺'+(start?'下班':end?'上班':'上下班')+'卡，请补齐或先暂存');
        validTime(part);
        assert(startAt(part)<endAt(s) && endAt(part)>startAt(s),label+'与计划班次没有交集，请核对日期');
      } else {
        assert([start,end].every(t=>typeof t==='string' && (!t || format.test(t))),label+'时间无效');
        assert(start || end || rows.length===1,label+'为空，请删除空白段');
      }
      if(start) assert(startAt(part)>=last,label+'与前段重叠或顺序有误');
      else if(end) assert(endAt(part)>last,label+'下班时间不晚于前段');
      if(end || start) last=end ? endAt(part) : startAt(part)+1;
      return part;
    });
  }
  function withSegments(s,cmd) {
    const segments=checkSegments(s,cmd.segments,false);
    const {date,start}=segments[0], tail=segments.at(-1);
    const overnight=tail.date!==date || tail.overnight;
    // 编辑时以开班日为基准。只有次日到岗时，原有账本的首日即次日。
    if(date!==s.date) assert(!cmd.rest && !cmd.bank,'开班日没有打卡时长，不能扣休或转休');
    const offsets=date===s.date?{}:{rest:cmd.nextRest,bank:cmd.nextBank,nextRest:0,nextBank:0};
    return {...cmd,...offsets,segments,date,start,end:tail.end,overnight};
  }
  function clearDraft(db,shiftId,pid) {
    if(db.punchDrafts) db.punchDrafts=db.punchDrafts.filter(d=>d.shiftId!==shiftId || d.pid!==pid);
  }
  // 只从已校验的整班记录计算提醒。不能从旧单推断离岗是否已经包含在扣休中。
  function punchReview(s,log,original) {
    const span=endAt(log)-startAt(log);
    const rest=log.rest+(log.nextRest||0);
    const gross=duration(log)+rest;
    const gap=span-gross;
    const oldRest=(original?.rest||0)+(original?.nextRest||0);
    const oldGap=original ? endAt(original)-startAt(original)-duration(original)-oldRest : 0;
    const extra=Math.max(0,startAt(s)-startAt(log))+Math.max(0,endAt(log)-endAt(s));
    const reviewDate=lastDay(log)>lastDay(s) || (log.overnight && endAt(log)>endAt(s));
    return {span,gross,gap,rest,oldRest,extra,reviewDate,reviewRest:gap>oldGap && oldRest>0 && rest>0};
  }
  function change(db, cmd) {
    const next = JSON.parse(JSON.stringify(db));
    const id = () => ++next.serial;
    switch (cmd.type) {
      case 'demand': {
        const {site, role, date, start, end, count} = cmd;
        validTime(cmd);
        assert(Object.hasOwn(sites, site) && sites[site].includes(role), '点位与岗位不匹配');
        assert(Number.isInteger(count) && count >= 1 && count <= 99, '需求须为 1 至 99 人');
        assert(!next.shifts.some(s => s.site === site && s.role === role && s.date === date &&
          s.start === start && s.end === end), '相同需求已经存在，请调整原班次人数');
        next.shifts.push({id:id(), site, role, date, start, end, overnight:!!cmd.overnight, count, people:[]});
        break;
      }
      case 'resize': {
        const s = getShift(next, cmd.id);
        assert(Number.isInteger(cmd.count) && cmd.count >= Math.max(1,s.people.length) && cmd.count <= 99,
          '需求须为 1 至 99 人，且不得小于已排人数');
        s.count = cmd.count;
        break;
      }
      case 'removeShift': {
        const s = getShift(next, cmd.id);
        assert(!s.people.length, '请先移除已排人员');
        next.shifts = next.shifts.filter(item => item.id !== s.id);
        break;
      }
      case 'assign': {
        const s = getShift(next, cmd.id);
        assert(Array.isArray(cmd.pids) && cmd.pids.length, '请先选择候选人');
        assert(s.people.length + cmd.pids.length <= s.count, '选择人数超过班次缺口');
        for (const pid of cmd.pids) {
          const p = getPerson(next, pid);
          const reasons = issues(next, p, s);
          assert(!reasons.length, p.name + ' · ' + reasons.join('，'));
          const forecast = projection(next, pid, s);
          assert(!forecast.over, p.name + ' · 超过周期上限，禁止新增');
          assert(forecast.alert === '正常' || cmd.reviewed === true, '临近或达到工时上限，须先复核');
          s.people.push(pid);
          (s.replies ||= {})[pid]={};
          recordEvent(next,s,pid,'book',{reviewed:!!cmd.reviewed});
        }
        break;
      }
      case 'applyPlan': {
        assert(validDate(cmd.date) && Array.isArray(cmd.rows) && cmd.rows.length, '没有可应用的试排');
        // 原子复核，在副本上先释放未回复的暂排，再逐项走真实指派路径。
        const drops=cmd.drops || [];
        assert(Array.isArray(drops) && (!drops.length || cmd.reviewMoves===true),'请先复核暂排变动');
        let after=next;
        for(const {id:shiftId,pid} of drops) {
          const s=getShift(after,shiftId);
          assert(s.date===cmd.date && movable(after,s,pid),'该暂排已锁定，不能重排');
          after=change(after,{type:'unassign',id:shiftId,pid,reason:'mistake',replan:true,absenceId:cmd.absenceId});
        }
        for(const row of cmd.rows) {
          assert(getShift(after,row.id).date===cmd.date,'方案含其他日期的班次');
          after=change(after,{type:'assign',id:row.id,pids:[row.pid]});
        }
        assert(drops.every(row=>getShift(after,row.id).people.length>=getShift(db,row.id).people.length),
          '重排不能让原班次减少人手');
        assert(!drops.length || cmd.rows.length>drops.length,'重排须减少未补人次');
        return after;
      }
      case 'eta': {
        const s=getShift(next,cmd.id),pid=cmd.pid;
        assert(s.people.includes(pid) && activeBook(next,s.id,pid)?.id===cmd.source && cmd.source,
          '原指派已变化，请核对最新班单');
        assert(!isLogged(next,s.id,pid) && !punchDraft(next,s.id,pid),'已有考勤或暂存打卡，请先到小时考勤核实');
        assert(cmd.verified===true,'请人工核对到岗预报来源');
        assert(Number.isInteger(cmd.delay) && cmd.delay>=0 && cmd.delay<=1440,'预计晚到须为 0 至 1440 的整数分钟');
        assert(cmd.delay!==forecastFor(next,cmd.source),'与现有预报相同，无须重复登记');
        recordEvent(next,s,pid,'eta',{source:cmd.source,delay:cmd.delay,ref:evidence(cmd)});
        break;
      }
      case 'reply': {
        const s=getShift(next,cmd.id), pid=cmd.pid;
        assert(s.people.includes(pid), '人员已不在本班，请刷新');
        const {roles,replies}=receipt(next,s,pid);
        const role=cmd.role;
        assert(roles.includes(role),'该班无需此项回执');
        assert(cmd.verified===true,'仅可转录人工核实的线下回执');
        const ref=evidence(cmd);
        assert(cmd.retract ? !!replies[role] : !replies[role], '回执状态已变更，请重新核对');
        const event=recordEvent(next,s,pid,cmd.retract?'retract':'reply',{actor:role,ref});
        if(cmd.retract) delete replies[role];
        else replies[role]={id:event.id,ref};
        (s.replies ||= {})[pid]=replies;
        break;
      }
      case 'notice': {
        const e=(next.events||[]).find(row=>row.kind==='release' && row.reason==='mistake' && row.id===cmd.id);
        assert(e && cmd.verified===true,'请先核对撤班记录和线下凭据');
        assert(cmd.retract ? !!e.notice : !e.notice,'告知记录已变化，请重新核对');
        const event=recordEvent(next,{...e,id:e.shiftId},e.pid,cmd.retract?'reopen':'notice',
          {source:e.id,ref:evidence(cmd)});
        if(cmd.retract) delete e.notice;
        else e.notice=event.id;
        break;
      }
      case 'restoreCandidate': {
        const event=exclusions(next).find(e=>e.id===cmd.id);
        assert(event,'该限制已解除或不存在');
        event.restored=recordEvent(next,{...event,id:event.shiftId},event.pid,'restore',{ref:evidence(cmd),source:event.id}).id;
        break;
      }
      case 'unassign': {
        const s = getShift(next, cmd.id);
        assert(s.people.includes(cmd.pid), '该人员不在本班次');
        assert(!isLogged(next, s.id, cmd.pid), '已登记考勤，请先撤销对应记录');
        assert(!punchDraft(next,s.id,cmd.pid),'有暂存打卡，请先核实补卡或作废暂存');
        const reason=cmd.reason || 'mistake';
        assert(Object.hasOwn(releaseReasons,reason),'请核对移出原因');
        assert(reason!=='denied' || getPerson(next,cmd.pid).site!==s.site,'本点位无需借出确认');
        const ref=reason==='mistake'?'':evidence(cmd);
        const origin=cmd.absenceId?'缺席预案 #'+cmd.absenceId:'全日试排调整';
        recordEvent(next,s,cmd.pid,'release',{reason,ref:cmd.replan?origin:ref,previous:receipt(next,s,cmd.pid).status});
        if (s.replies) delete s.replies[cmd.pid];
        s.people = s.people.filter(pid => pid !== cmd.pid);
        break;
      }
      case 'recruit': {
        const {site, start, end, target} = cmd;
        const name = String(cmd.name || '').trim();
        assert(name && name.length <= 16, '请填写 1 至 16 字的演示姓名');
        assert(Object.hasOwn(sites, site) && roles.includes(target), '请选择点位和目标岗位');
        validTime({date:demoDate,start,end,overnight:cmd.overnight});
        if (cmd.originId) {
          const s=getShift(next,cmd.originId);
          assert(s.role===target && s.site===site,'请核对来源班次');
        }
        next.people.push({id:id(), name, site, start, end, overnight:!!cmd.overnight, target, hired:false, skills:[], expiry:'',originId:cmd.originId||null});
        break;
      }
      case 'hire': {
        const p = getPerson(next, cmd.pid);
        assert(!p.hired, '已确认入职');
        p.hired = true;
        break;
      }
      case 'train': {
        const p = getPerson(next,cmd.pid);
        assert(p.hired, '请先人工确认入职');
        assert(validDate(cmd.expiry), '请填写有效的资格截止日');
        assert(Array.isArray(cmd.skills) && cmd.skills.length && cmd.skills.every(r => roles.includes(r)), '请至少选择一项已完成培训的岗位');
        const from=cmd.from ?? '2000-01-01';
        assert(validDate(from) && from<=cmd.expiry, '资格有效期的生效日须不晚于截止日');
        if (!p.certificates) p.certificates=Object.fromEntries(p.skills.map(role=>[role,certificates(p,role)]));
        for (const role of new Set(cmd.skills)) {
          const history=certificates(p,role).filter(v=>v.from!==from);
          history.push({from,until:cmd.expiry});
          p.certificates[role]=history.sort((a,b)=>a.from.localeCompare(b.from));
        }
        p.skills = [...new Set([...p.skills, ...cmd.skills])];
        p.expiry = certificates(p,p.target).at(-1)?.until || '';
        assert(pending(next,p.id).every(s=>qualifiedFor(p,s)), '有效期未覆盖已排待考勤班次，请先调整排班');
        break;
      }
      case 'availability': {
        const p = getPerson(next,cmd.pid);
        validTime({...cmd,date:demoDate});
        assert(pending(next,p.id).every(s => covers(cmd,s)), '新时段未覆盖已排待考勤班次，请先调整排班');
        p.overnight = !!cmd.overnight;
        p.start = cmd.start;
        p.end = cmd.end;
        break;
      }
      case 'savePunch':
      case 'voidPunch': {
        const {pid,shiftId}=cmd;
        const s=getShift(next,shiftId);
        assert(s.people.includes(pid) && !isLogged(next,shiftId,pid),'只能暂存已排且待考勤的班次');
        const prior=punchDraft(next,shiftId,pid);
        const note={id:id(),pid,shiftId,date:s.date,until:lastDay(s),ref:evidence(cmd)};
        clearDraft(next,shiftId,pid);
        if(cmd.type==='voidPunch') {
          assert(prior,'未找到暂存打卡');
          note.voided=prior.id;
        } else {
          note.segments=checkSegments(s,cmd.segments,true);
          for(const key of ['rest','bank','nextRest','nextBank']){
            const value=cmd[key]??0;
            assert(Number.isInteger(value) && value>=0 && value<1440,'扣休和转休须填有效的非负整数分钟');
            note[key]=value;
          }
          (next.punchDrafts ||= []).push(note);
        }
        (next.punchNotes ||= []).push(note);
        break;
      }
      case 'work':
      case 'leave':
      case 'correct': {
        let original, ref;
        if (cmd.type==='correct') {
          original=next.logs.find(l=>l.id===cmd.id);
          assert(original,'未找到原考勤记录');
          ref=evidence(cmd);
          cmd={...cmd,type:original.kind,pid:original.pid,shiftId:original.shiftId,
            date:cmd.date||original.date};
          next.logs=next.logs.filter(l=>l.id!==original.id);
        }
        if(cmd.segments!==undefined) {
          assert(cmd.type==='work','调休不能按打卡分段');
          cmd=withSegments(getShift(next,cmd.shiftId),cmd);
        }
        validTime(cmd);
        const {pid,date,start,end} = cmd;
        const p = getPerson(next,pid);
        assert(p.hired, '仅已入职人员可登记');
        const log = {id:original?.id ?? id(), kind:cmd.type, pid, date, start, end, overnight:!!cmd.overnight};
        if (cmd.type === 'work') {
          const s = getShift(next,cmd.shiftId);
          assert((s.date===date || lastDay(s)===date) && s.people.includes(pid), '考勤须对应当天已排班人员');
          assert(!isLogged(next,s.id,pid), '该班次已登记，不能重复计薪');
          const draft=punchDraft(next,s.id,pid);
          if(cmd.segments) {
            log.segments=cmd.segments;
            log.punchRef=evidence(cmd);
            assert(cmd.verified===true,'请先核对每段打卡、扣休与转休');
            if(draft) {
              log.draftId=draft.id;
              clearDraft(next,s.id,pid);
            }
          } else assert(!draft && !original?.segments,'请在分段与补卡中核对完整时段');
          assert(startAt(log)<endAt(s) && endAt(log)>startAt(s),'实际出勤与计划班次没有交集，请核对到岗日期和班次');
          assert(date===s.date || !log.overnight,'夜班次日到岗后不能再次跨日，请核对结束日期');
          const split=parts(log);
          assert(split.length===2 || (!cmd.nextRest && !cmd.nextBank),'没有次日时长，不能扣次日分钟');
          for(const [i,part] of split.entries()){
            const rest=i?cmd.nextRest:cmd.rest, bank=i?cmd.nextBank:cmd.bank;
            assert(Number.isInteger(rest) && rest>=0 && rest<duration(part), part.date+' 休息分钟数须小于当日出勤时长');
            assert(Number.isInteger(bank) && bank>=0 && bank<=duration(part)-rest, part.date+' 转调休时长不能超过当日净出勤时长');
            if(i){ log.nextRest=rest;log.nextBank=bank; }
            else { log.rest=rest;log.bank=bank; }
          }
          Object.assign(log,{shiftId:s.id, site:s.site, role:s.role, rate:original?.rate ?? next.rules.rates[s.role]});
          const review=punchReview(s,log,original);
          if(review.reviewDate){
            assert(log.segments,'跨午夜且超出计划，请进入「分段与补卡」核实下班卡日期');
            assert(cmd.reviewDate===true,'请核对跨日下班卡，避免把次日上班卡配给本班');
          }
          assert(!review.reviewRest || cmd.reviewRest===true,'请复核原扣休，避免重复扣除离岗时间');
        }
        const reasons = clashes(next,pid,log,log.shiftId);
        assert(!reasons.length, reasons.join('，'));
        next.logs.push(log);
        if(original) (next.revisions ||= []).push({id:id(),before:original,after:log,ref});
        replayBalances(db,next,log,original?'更正':'登记');
        break;
      }
      case 'undo': {
        const before=next.logs.find(l=>l.id===cmd.id);
        assert(before, '未找到该考勤记录');
        next.logs = next.logs.filter(l => l.id !== cmd.id);
        (next.revisions ||= []).push({id:id(),before,after:null,ref:'撤销'});
        replayBalances(db,next,before,'撤销');
        break;
      }
      case 'rules': {
        const {anchor,days,limit,warning,travel,rates:table} = cmd.rules;
        assert(validDate(anchor) && [7,14,28].includes(days), '请选择有效的周期和起算日');
        assert(Number.isFinite(limit) && limit >= 1 && limit <= days*24, '上限须在 1 小时和周期总时长之间');
        assert(Number.isInteger(warning) && warning >= 1 && warning <= 100, '预警比例须为 1 至 100 的整数');
        assert(Number.isInteger(travel) && travel >= 0 && travel <= 180, '跨点位转场时间须在 0 至 180 分钟之间');
        assert(roles.every(r => Number.isFinite(table[r]) && table[r] > 0 && table[r] <= 1000 &&
          Math.abs(table[r]*100 - Math.round(table[r]*100)) < 0.000001), '岗位时薪须大于 0 且不高于 1000 元，最多两位小数');
        const extra=cmd.rules.extra ?? next.rules.extra ?? {};
        assert(typeof extra==='object' && !Array.isArray(extra) && Object.entries(extra).every(([route,n])=>
          routes.includes(route) && Number.isInteger(n) && n>=0 && n<=180),'点位间额外转场须为 0 至 180 分钟');
        next.rules = {anchor,days,limit,warning,travel,rates:{...table},extra:{...extra}};
        break;
      }
      default: throw Error('无效操作');
    }
    return next;
  }
  function daily(db, date) {
    const shifts = db.shifts.filter(s => s.date === date);
    const demand = shifts.reduce((sum, s) => sum + s.count, 0);
    const assigned = shifts.reduce((sum, s) => sum + s.people.length, 0);
    const bins = Array.from({length:24}, (_,h) => {
      const active = shifts.filter(s => minutes(s.start) < (h+1)*60 && (s.overnight?1440:minutes(s.end)) > h*60);
      return {hour:h, demand:active.reduce((a,s) => a+s.count,0), assigned:active.reduce((a,s) => a+s.people.length,0)};
    });
    return {demand,assigned,gap:demand-assigned,bins};
  }
  function csv(rows) {
    return '\ufeff' + rows.map(row => row.map(cell => {
      let value = String(cell ?? '');
      if (typeof cell === 'string' && /^[\s\u0000-\u001f]*[=+@\-]/.test(value)) value = "'" + value;
      return '"' + value.replace(/"/g, '""') + '"';
    }).join(',')).join('\r\n');
  }
  return {sites,roles,rates,demoDate,parts,during,periodMinutes,covers,minutes,duration,hours,validDate,addDays,inRange,periodOf,getShift,getPerson,
    activeBook,forecastFor,
    certificates,validity,lastDay,qualifiedFor,isLogged,punchDraft,punchReview,pending,receipt,routes,transfer,tripWindow,audit,movable,lockReason,responseRoles,releaseReasons,exclusions,conflict,clashes,issues,summary,projection,candidates,alertFor,ledger,statement,changesForDay,itinerary,change,daily,csv};
});
