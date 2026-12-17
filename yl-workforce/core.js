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
  const duration = row => minutes(row.end) - minutes(row.start) - (row.rest || 0);
  const hours = value => String(Number((value / 60).toFixed(2)));
  const validDate = value => typeof value === 'string' && /^20\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  const addDays = (date, n) => new Date(Date.parse(date) + n * dayMs).toISOString().slice(0, 10);
  const inRange = (row, period) => row.date >= period.start && row.date <= period.end;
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
    assert(minutes(row.end) > minutes(row.start), '结束时间须晚于开始时间，跨日班需拆分登记');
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
  function pending(db, pid) {
    return db.shifts.filter(s => s.people.includes(pid) && !isLogged(db, s.id, pid));
  }
  function occupancy(db, pid, date, ignoreId) {
    return [
      ...db.shifts.filter(s => s.id !== ignoreId && s.date === date && s.people.includes(pid)),
      ...db.logs.filter(l => l.date === date && l.pid === pid)
    ];
  }
  function clashes(db, pid, row, ignoreId) {
    const reasons = [];
    for (const block of occupancy(db, pid, row.date, ignoreId)) {
      const gap = Math.max(minutes(block.start) - minutes(row.end), minutes(row.start) - minutes(block.end));
      const where = block.kind === 'leave' ? '调休' : block.site;
      const desc = where + ' ' + block.start + '–' + block.end;
      if (gap < 0) reasons.push('时段冲突 · ' + desc);
      else if (row.site && block.site && row.site !== block.site && gap < db.rules.travel)
        reasons.push('转场不足 ' + db.rules.travel + ' 分钟 · ' + desc);
    }
    return [...new Set(reasons)];
  }
  function qualification(p, shift) {
    const reasons = [];
    if (!p.hired) reasons.push('尚未确认入职');
    if (!p.skills.includes(shift.role)) reasons.push('缺少' + shift.role + '培训');
    if (p.skills.length && p.expiry < shift.date) reasons.push('资格已过期');
    if (shift.start < p.start || shift.end > p.end) reasons.push('可用时段 ' + p.start + '–' + p.end + ' 不覆盖班次');
    return reasons;
  }
  function issues(db, p, shift) {
    if (shift.people.includes(p.id)) return ['已在本班次'];
    return [...qualification(p, shift), ...clashes(db, p.id, shift)];
  }
  function alertFor(db, total) {
    const limit = db.rules.limit * 60;
    return total >= limit ? '已达上限' : total >= limit * db.rules.warning / 100 ? '临近上限' : '正常';
  }
  function summary(db, pid, period) {
    const logs = db.logs.filter(l => l.pid === pid && inRange(l, period));
    const sum = rows => rows.reduce((s, l) => s + duration(l), 0);
    const actual = sum(logs.filter(l => l.kind === 'work'));
    const leave = sum(logs.filter(l => l.kind === 'leave'));
    const planned = sum(pending(db, pid).filter(s => inRange(s, period)));
    const total = actual + planned;
    const balance = db.logs.filter(l => l.pid === pid && l.date <= period.end)
      .reduce((s, l) => s + (l.kind === 'leave' ? -duration(l) : l.bank), 0);
    return {actual, planned, leave, total, balance, alert: alertFor(db, total)};
  }
  function candidates(db, shift) {
    const period = periodOf(db, shift.date);
    return db.people.filter(p => !shift.people.includes(p.id)).map(p => {
      const reasons = issues(db, p, shift);
      const current = summary(db, p.id, period).total;
      const next = current + duration(shift);
      const local = p.site === shift.site;
      return {p, local, reasons, current, next, alert: alertFor(db, next)};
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
        actual:log.kind === 'work' ? duration(log) : 0, bank, paid,
        cents:Math.round(paid * Math.round(source.rate * 100) / 60)});
    }
    const logs = db.logs.slice().sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start) || a.id-b.id);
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
        next.shifts.push({id:id(), site, role, date, start, end, count, people:[]});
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
          s.people.push(pid);
        }
        break;
      }
      case 'unassign': {
        const s = getShift(next, cmd.id);
        assert(s.people.includes(cmd.pid), '该人员不在本班次');
        assert(!isLogged(next, s.id, cmd.pid), '已登记考勤，请先撤销对应记录');
        s.people = s.people.filter(pid => pid !== cmd.pid);
        break;
      }
      case 'recruit': {
        const {site, start, end, target} = cmd;
        const name = String(cmd.name || '').trim();
        assert(name && name.length <= 16, '请填写 1 至 16 字的演示姓名');
        assert(Object.hasOwn(sites, site) && roles.includes(target), '请选择点位和目标岗位');
        validTime({date:demoDate,start,end});
        next.people.push({id:id(), name, site, start, end, target, hired:false, skills:[], expiry:''});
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
        p.skills = [...new Set([...p.skills, ...cmd.skills])];
        p.expiry = cmd.expiry;
        assert(pending(next, p.id).every(s => s.date <= p.expiry), '有效期不能早于该人员已排待考勤班次');
        break;
      }
      case 'availability': {
        const p = getPerson(next,cmd.pid);
        validTime({...cmd,date:demoDate});
        assert(pending(next,p.id).every(s => cmd.start <= s.start && cmd.end >= s.end), '新时段未覆盖已排待考勤班次，请先调整排班');
        p.start = cmd.start;
        p.end = cmd.end;
        break;
      }
      case 'work':
      case 'leave': {
        validTime(cmd);
        const {pid,date,start,end} = cmd;
        const p = getPerson(next,pid);
        assert(p.hired, '仅已入职人员可登记');
        const log = {id:id(), kind:cmd.type, pid, date, start, end};
        if (cmd.type === 'work') {
          const s = getShift(next,cmd.shiftId);
          assert(s.date === date && s.people.includes(pid), '考勤须对应当天已排班人员');
          assert(!isLogged(next,s.id,pid), '该班次已登记，不能重复计薪');
          assert(Number.isInteger(cmd.rest) && cmd.rest >= 0 && cmd.rest < duration(log), '休息分钟数须小于出勤时长');
          log.rest = cmd.rest;
          assert(Number.isInteger(cmd.bank) && cmd.bank >= 0 && cmd.bank <= duration(log), '转调休时长不能超过净出勤时长');
          Object.assign(log,{shiftId:s.id, site:s.site, role:s.role, rate:next.rules.rates[s.role], bank:cmd.bank});
        }
        const reasons = clashes(next,pid,log,log.shiftId);
        assert(!reasons.length, reasons.join('，'));
        next.logs.push(log);
        ledger(next);
        break;
      }
      case 'undo': {
        assert(next.logs.some(l => l.id === cmd.id), '未找到该考勤记录');
        next.logs = next.logs.filter(l => l.id !== cmd.id);
        ledger(next);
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
        next.rules = {anchor,days,limit,warning,travel,rates:{...table}};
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
      const active = shifts.filter(s => minutes(s.start) < (h+1)*60 && minutes(s.end) > h*60);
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
  return {sites,roles,rates,demoDate,minutes,duration,hours,validDate,addDays,inRange,periodOf,getShift,getPerson,
    isLogged,pending,clashes,issues,summary,candidates,alertFor,ledger,change,daily,csv};
});
