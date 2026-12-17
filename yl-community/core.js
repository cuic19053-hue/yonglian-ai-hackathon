// 共用纯业务逻辑。所有时间均以演示日历的分钟数表示，无时区转换。
(function (root) {
  'use strict';
  const KEY = 'yl-community:v1';
  const places = ['永和苑', '邻里中心', '滨河公园', '永联学校', '锦溪苑'];
  const teams = ['秩序一组', '秩序二组', '环境组', '楼宇组', '综合服务组'];
  const rules = [
    ['楼道堆物', /堆放|堆物|杂物|纸箱|堵塞楼道/, '楼宇组', 4],
    ['张贴广告', /广告|传单|牛皮癣|海报/, '环境组', 8],
    ['乱停车', /乱停|违停|占道|占用|停放|停车|乱放/, '秩序二组', 2],
    ['陌生车辆', /陌生|外来车|未登记|不明车辆/, '秩序一组', 1],
    ['其他', /./, '综合服务组', 24]
  ];
  const categories = rules.map(r => r[0]);
  const normal = '巡查正常';
  const stages = ['待指派', '整改中', '待复查', '已归档'];
  const posts = ['永联学校 · 南门', '永联学校 · 北门', '永联学校 · 教学楼', '永联学校 · 操场', '永联学校 · 食堂'];
  const staff = ['值岗员 A', '值岗员 B', '值岗员 C', '值岗员 D', '值岗员 E', '值岗员 F'];
  const nodes = ['待受理', '待派单', '处理中', '待验收', '已办结'];
  const columns = ['工单号', '受理时间', '点位', '问题类型', '当前节点', '进入节点时间', '问题描述'];
  const grace = 10, threshold = 1440;
  function check(ok, message) { if (!ok) throw new Error(message); }
  function field(s, label, max = 80) {
    const v = String(s ?? '').trim();
    check(v, '请填写' + label);
    check(v.length <= max, label + '最多 ' + max + ' 个字符');
    return v;
  }
  function choice(list, v, label) { check(list.includes(v), '请选择有效的' + label); return v; }
  function fmt(t) { return new Date(t * 60000).toISOString().slice(0, 16).replace('T', ' '); }
  function parse(s) {
    const str = String(s).trim().replace('T', ' ');
    check(/^(?:19|20)\d\d-\d\d-\d\d \d\d:\d\d$/.test(str), '时间格式应为 YYYY-MM-DD HH:mm');
    const n = Date.parse(str.replace(' ', 'T') + ':00Z') / 60000;
    check(Number.isFinite(n) && fmt(n) === str, '日期或时间无效');
    return n;
  }
  function suggest(s) { return s.trim() ? (rules.find(r => r[1].test(s)) || rules.at(-1))[0] : ''; }
  function byId(list, id) {
    const row = list.find(x => x.id === id);
    check(row, '记录不存在，请刷新后重试');
    return row;
  }
  function report(db, f) {
    const area = choice(places, f.area, '巡查点位');
    const isNormal = f.type === normal;
    if (isNormal) {
      check(f.source === '日常巡查', '仅日常巡查可选择巡查正常');
      check(f.confirm === true, '请人工确认本次巡查无异常');
    }
    const type = isNormal ? normal : choice(categories, f.type, '分类');
    const spot = field(f.spot, '具体位置', 36), text = field(f.text, '现场描述', 120);
    const source = choice(['现场上报', '日常巡查'], f.source, '来源');
    const at = parse(f.at);
    check(at <= db.now, '发现时间不能晚于演示时间');
    const item = {id: 'XC-' + String(db.cases.length + 1).padStart(4, '0'), area, type, source, spot, text, at,
      team: '', due: null, state: stages[0], log: [{at: db.now, action: source, text}]};
    if (isNormal) {
      item.state = stages[3];
      item.log.push({at: db.now, action: '确认归档', text: '人工确认现场无异常，无需整改。'});
    }
    db.cases.unshift(item);
    return item;
  }
  function change(db, id, f) {
    const item = byId(db.cases, id);
    const action = choice(['指派', '提交整改', '退回整改', '复查归档'], f.action, '操作');
    const required = action === '指派' ? 0 : action === '提交整改' ? 1 : 2;
    check(item.state === stages[required], '当前状态不支持该操作');
    let text = field(f.note, '处理说明', 200);
    if (required === 0 || action === '退回整改') {
      const due = parse(f.due);
      check(due > db.now, '整改时限须晚于演示时间');
      const team = choice(teams, required === 0 ? f.team : item.team, '责任班组');
      item.team = team;
      item.due = due;
      text = team + '，限 ' + fmt(due) + ' 前完成。' + text;
      item.state = stages[1];
    } else if (required === 1) {
      item.state = stages[2];
      item.fixed = db.now;
    } else {
      check(f.confirm === true, '请先人工确认整改结果');
      item.state = stages[3];
    }
    item.log.push({at: db.now, action, text});
  }
  function overdue(item, now) { return item.state === stages[1] && item.due < now; }
  function stats(list, now) {
    return {counts: stages.map(s => list.filter(x => x.state === s).length),
      late: list.filter(x => overdue(x, now)).length, total: list.length};
  }
  function schedule(db, f) {
    const post = choice(posts, f.post, '固定点位'), person = choice(staff, f.person, '值岗员');
    const start = parse(f.day + ' ' + f.start), end = parse(f.day + ' ' + f.end);
    check(end > start, '结束时间须晚于开始时间，跨天请拆分排班');
    check(end > db.now, '不能新增已结束的班次');
    for (const x of db.shifts) {
      if (x.start < end && x.end > start) {
        check(post !== x.post, '该点位已有重叠班次');
        check(person !== x.person, '该值岗员同时段已有排班');
      }
    }
    const row = {id: 'BG-' + (db.shifts.length + 1), post, person, start, end, signed: null, log: [], pending: false, verified: false};
    db.shifts.push(row);
    return row;
  }
  function shiftInfo(x, now) {
    const late = (x.signed ?? now) > x.start + grace || (x.signed == null && now >= x.end);
    const alarm = x.pending || (late && !x.verified);
    const state = now < x.start ? '未开始' : now >= x.end ? '已结束' : x.signed == null ? '待签到' : '已签到';
    const reason = x.pending ? '巡检反馈异常' : late ? (x.signed == null ? '签到迟报（未签到）' : '签到迟报（已补签）') : '';
    return {state, late, alarm, reason, live: now >= x.start && now < x.end};
  }
  function duty(db, id, f) {
    const x = byId(db.shifts, id), info = shiftInfo(x, db.now);
    const action = choice(['签到', '巡检', '人工核实'], f.action, '操作');
    const text = field(f.note, '现场记录', 200);
    let result = '';
    if (action === '签到') {
      check(info.live && x.signed == null, '仅当班且未签到时可签到');
      x.signed = db.now;
    } else if (action === '巡检') {
      check(info.live, '仅当班期间可巡检');
      result = choice(['现场正常', '需核实'], f.result, '巡检结果');
      if (result === '需核实') x.pending = true;
    } else {
      check(info.alarm, '暂无需核实的提醒');
      check(f.confirm === true, '请先确认已人工核实');
      result = choice(['在岗已核实', '已协调替岗', '已交主管跟进', '信息不足'], f.result, '核实结论');
      if (result !== '信息不足') {
        x.pending = false;
        // 巡检核实不能预先消除尚未产生的迟报。
        if (info.late) x.verified = true;
      }
    }
    x.log.push({at: db.now, action, result, text});
  }
  // 保留每个 CSV 记录的原文与起始物理行号，包括带引号的跨行字段。
  function readCSV(input) {
    check(typeof input === 'string' && input.length <= 512000, '请导入不超过 500 KB 的 CSV');
    const s = input.replace(/^\uFEFF/, '');
    let i = 0, line = 1, rows = [];
    const nl = () => { if (s[i++] === '\r' && s[i] === '\n') i++; line++; };
    while (i < s.length) {
      const start = i, number = line, cells = [];
      while (true) {
        let value = '';
        if (s[i] === '"') {
          i++;
          while (i < s.length) {
            if (s[i] === '"') {
              if (s[i+1] !== '"') break;
              value += '"'; i += 2;
            } else if (s[i] === '\r' || s[i] === '\n') { nl(); value += '\n'; }
            else value += s[i++];
          }
          check(s[i] === '"', '第 ' + number + ' 行引号未闭合');
          i++;
          check(i === s.length || /[,\r\n]/.test(s[i]), '第 ' + number + ' 行引号后有多余字符');
        } else {
          while (i < s.length && !/[,\r\n]/.test(s[i])) {
            check(s[i] !== '"', '第 ' + number + ' 行含未转义引号');
            value += s[i++];
          }
        }
        cells.push(value.trim());
        if (s[i] !== ',') break;
        i++;
      }
      const raw = s.slice(start, i);
      if (raw.trim()) rows.push({line: number, cells, raw});
      if (i < s.length) nl();
    }
    return rows;
  }
  function preview(db, input) {
    const [header, ...rows] = readCSV(input);
    check(header && header.cells.length === columns.length && columns.every((c,i) => c === header.cells[i]), '表头不匹配，请按模板列名和顺序填写');
    check(rows.length, '请在表头后加入工单');
    check(rows.length <= 1000 && db.orders.length + rows.length <= 3000, '每批最多 1000 条，累计最多 3000 条');
    const ids = new Set(db.orders.map(o => o.id)), errors = [], valid = [];
    for (const {line, cells, raw} of rows) {
      try {
        check(cells.length === columns.length, '列数应为 7');
        const [id, t, point, type, node, u, text] = cells.map((c,i) => field(c, columns[i], [40,16,50,30,10,16,150][i]));
        check(!ids.has(id), '工单号重复 ' + id);
        choice(nodes, node, '当前节点');
        const at = parse(t), entered = parse(u);
        check(at <= entered && entered <= db.now, '时间顺序应为受理 ≤ 进入节点 ≤ 演示时间');
        ids.add(id);
        valid.push({id, at, point, type, node, entered, text, raw, line});
      } catch (error) { errors.push('第 ' + line + ' 行 · ' + error.message); }
    }
    return {valid, errors};
  }
  function ingest(db, input, name) {
    const {valid, errors} = preview(db, input);
    check(!errors.length, errors[0]);
    const batch = ++db.batch;
    db.orders.unshift(...valid.map(row => ({...row, batch, name: String(name).slice(0,100), imported: db.now})));
    return valid.length;
  }
  function groupKey(x) { return JSON.stringify([x.point, x.type]); }
  function analyze(db) {
    const groups = new Map();
    const flow = nodes.slice(0,-1).map(node => ({node, ids: [], stuck: [], minutes: 0}));
    for (const x of db.orders) {
      const step = flow.find(s => s.node === x.node);
      if (step) {
        step.ids.push(x.id);
        step.minutes += db.now - x.entered;
        if (db.now - x.entered >= threshold) step.stuck.push(x.id);
      }
      if (db.now - x.at <= 30 * threshold) {
        const key = groupKey(x);
        if (!groups.has(key)) groups.set(key, {point: x.point, type: x.type, ids: []});
        groups.get(key).ids.push(x.id);
      }
    }
    for (const s of flow) s.avg = s.ids.length ? s.minutes / s.ids.length : 0;
    const repeats = [...groups.values()].filter(g => g.ids.length >= 2).sort((a,b) => b.ids.length - a.ids.length);
    const slow = flow.filter(s => s.stuck.length).sort((a,b) => b.stuck.length - a.stuck.length || b.avg - a.avg)[0];
    return {flow, repeats, slow, open: flow.flatMap(s => s.ids), stuck: flow.flatMap(s => s.stuck)};
  }
  function csv(rows) {
    const cell = v => {
      let str = String(v ?? '');
      if (/^\s*[=+@\-＝＋＠－]/.test(str) || /^[\t\r\n]/.test(str)) str = "'" + str;
      return '"' + str.replace(/"/g, '""') + '"';
    };
    return '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  }
  function example(now, extra = false) {
    const rows = extra ? [
      ['EX-01', 8, '永和苑东门', '违停', 1, 5, '门口非机动车占道'],
      ['EX-02', 55, '锦溪苑3号楼', '照明', 2, 40, '楼道灯需更换'],
      ['EX-03', 68, '锦溪苑3号楼', '照明', 3, 29, '二楼感应灯不亮']
    ] : [
      ['YL-018', 4, '永和苑东门', '违停', 0, 4, '出入口有车辆停放'],
      ['YL-017', 16, '邻里中心', '广告', 1, 15, '宣传栏外有小广告'],
      ['YL-016', 33, '锦溪苑3号楼', '照明', 1, 29, '楼道灯闪烁'],
      ['YL-015', 44, '永和苑东门', '违停', 2, 28, '通道有车辆占用'],
      ['YL-014', 48, '滨河公园', '设施维修', 2, 43, '长椅螺丝松动'],
      ['YL-013', 56, '邻里中心', '广告', 2, 48, '一楼电梯口有传单'],
      ['YL-012', 62, '永和苑5号楼', '堆物', 3, 8, '楼梯拐角有纸箱'],
      ['YL-011', 71, '滨河公园', '设施维修', 1, 63, '休息区长椅破损'],
      ['YL-010', 73, '永和苑东门', '违停', 4, 46, '车辆停在入口'],
      ['YL-009', 80, '永联学校', '环境保洁', 2, 12, '校门外有落叶'],
      ['YL-008', 85, '锦溪苑地库', '排水', 3, 38, '雨后地库积水'],
      ['YL-007', 99, '永和苑东门', '违停', 4, 70, '占用出入口'],
      ['YL-006', 125, '邻里中心', '广告', 4, 111, '电梯内有广告'],
      ['YL-005', 160, '永和苑5号楼', '堆物', 4, 124, '楼道堆放纸板'],
      ['YL-004', 180, '滨河公园', '绿化', 4, 169, '绿篱修剪'],
      ['YL-003', 225, '锦溪苑2号楼', '保洁', 4, 190, '单元门玻璃清洁'],
      ['YL-002', 267, '永联学校', '设施维修', 4, 225, '围栏待维修'],
      ['YL-001', 300, '锦溪苑地库', '照明', 4, 298, '地库灯管损坏']
    ];
    return csv([columns, ...rows.map(([id,a,p,t,i,b,s]) => [id, fmt(now-a*60),p,t,nodes[i],fmt(now-b*60),s])]).slice(1);
  }
  function seed() {
    const day = '2026-12-15', now = parse(day + ' 10:30');
    const db = {version: 1, now, cases: [], shifts: [], orders: [], batch: 0};
    const data = [
      [1,1,'西侧宣传栏','宣传栏外张贴培训广告', 3, 1600],
      [3,3,'北门入口','外来车辆登记信息待核查', 3, 1470],
      [0,0,'6号楼二单元','一楼楼道堆放旧家具', 3, 912],
      [4,1,'12号楼电梯间','电梯门上粘贴小广告', 2, 346],
      [2,4,'亲水步道','步道旁垃圾桶满溢', 1, 282],
      [0,2,'南门岗亭旁','车辆占用消防通道', 1, 235],
      [1,0,'2层东侧楼梯','楼梯转角堆放纸箱', 2, 156],
      [4,2,'地下车库入口','电动车占用车库出入口', 1, 145],
      [3,3,'学校西门','陌生车辆长时间停留', 0, 66],
      [2,1,'景观步道','路灯杆张贴小广告', 1, 53],
      [0,0,'3号楼一单元','楼道堆放废旧纸箱', 0, 32],
      [0,2,'东门出入口','非机动车占用人行通道', 0, 12]
    ];
    for (const [p,c,spot,text,stage,ago] of data) {
      db.now = now - ago;
      const row = report(db, {area: places[p], type: categories[c], source: ago%2 ? '现场上报' : '日常巡查', spot, text, at: fmt(db.now)});
      if (stage >= 1) {
        db.now += 5;
        change(db,row.id,{action:'指派', team:rules[c][2], due:fmt(db.now + rules[c][3]*60), note:'请现场核对并反馈处理情况。'});
      }
      if (stage >= 2) {
        db.now += 32;
        change(db,row.id,{action:'提交整改',note:['物品已移至指定区域','广告已清除，已清洁表面','','已人工核对登记信息'][c]});
      }
      if (stage >= 3) {
        db.now += 12;
        change(db,row.id,{action:'复查归档',note:'现场复查通过。',confirm:true});
      }
    }
    db.now = parse(day + ' 07:00');
    const shifts = [['08:00','12:00'],['07:30','11:30'],['09:00','13:00'],['10:25','15:00'],['11:00','14:00']].map(([start,end],i) => schedule(db,{day,start,end,post:posts[i],person:staff[i]}));
    for (const i of [1,2]) {
      db.now = shifts[i].start + 2;
      duty(db,shifts[i].id,{action:'签到',note:'已到岗，完成交接。'});
    }
    db.now = now - 20;
    duty(db,shifts[1].id,{action:'巡检',result:'需核实',note:'交接记录缺少一项，请现场核对。'});
    duty(db,shifts[2].id,{action:'巡检',result:'现场正常',note:'通道畅通，值守正常。'});
    db.now = now;
    ingest(db, example(now), '社区系统_合成工单.csv');
    return db;
  }
  const api = {KEY, places, teams, rules, categories, normal, stages, posts, staff, nodes, columns, grace, threshold, fmt, parse, suggest,
    byId, report, change, overdue, stats, schedule, shiftInfo, duty, readCSV, preview, ingest, analyze, csv, example, seed};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Community = api;
})(globalThis);
