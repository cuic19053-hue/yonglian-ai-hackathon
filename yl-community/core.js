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
  const reporters = ['未标记','巡查员 A','巡查员 B','主管转录'];
  function suggestions(text) {
    return rules.slice(0,-1).filter(r=>r[1].test(text)).map(r=>r[0]);
  }
  // 只规整全角数字和格式空格。数字间的空白保留，避免把 1 2 楼当成 12 楼。
  function position(spot) {
    return spot.trim().replace(/[０-９]/g,c=>String(c.charCodeAt(0)-65296))
      .replace(/\s+/g,' ').replace(/(?<!\d) | (?!\d)/g,'');
  }
  // 后补上报可能发现得更早。取最早发现，分钟相同保留先登记的那一份。
  function earliest(primary, reports) {
    let first=primary;
    for (const r of reports) {
      if (r.at<first.at || (r.at===first.at && Number(r.id.slice(3))<Number(first.id.slice(3)))) first=r;
    }
    return first;
  }
  function candidates(db, report) {
    if (!report.spot || !report.type || report.type===normal || report.link || (report.state && report.state!==stages[0])) return [];
    const start = report.id ? db.cases.findIndex(x=>x.id===report.id)+1 : 0;
    const spot = position(report.spot);
    const attached=report.id?db.cases.filter(x=>x.state==='关联上报' && x.link.id===report.id):[];
    const first=earliest(report,attached);
    const closedById=new Map(db.cases.filter(x=>x.state===stages[3]).map(x=>[x.id,x.log.find(l=>l.action==='复查归档')?.at]));
    return db.cases.slice(start).filter(x=>x.area===report.area && x.type===report.type &&
      x.state!=='关联上报' && position(x.spot)===spot).map(x=>{
        const closedAt=closedById.get(x.id);
        const origin=x.link?.kind==='整改后复发'?x.link.id:null;
        const originClosed=origin?closedById.get(origin):null;
        let kind='', reason='';
        if (closedAt!=null) {
          if (first.at>closedAt) kind='整改后复发';
          else if (first!==report) reason='随单 '+first.id+' 发现不晚于 '+x.id+' 归档，不能标为复发';
        } else if (x.fixed==null && x.state!==stages[2]) {
          if (origin && (originClosed==null || first.at<=originClosed)) {
            reason='发现不晚于 '+origin+' 归档，不能随复发单跟进';
          } else kind='同一事件';
        }
        return {x,kind,closedAt,reason};
      });
  }
  function recordLink(db, item, f) {
    check(f.confirm===true, '请人工确认两次上报的关系');
    const note = field(f.note,'判定依据',200);
    const candidate = candidates(db,item).find(c=>c.x.id===f.id);
    check(candidate?.kind && candidate.kind===f.kind, candidate?.reason||'位置、时间或状态不符合关联条件，请独立建单');
    const target = candidate.x;
    if (f.kind==='同一事件') {
      check(!db.cases.some(x=>x.link?.id===item.id),'已有随单上报，请先撤销其关联');
      item.state='关联上报';
    }
    item.link = {id:target.id, kind:f.kind, at:db.now, note};
    item.log.push({at:db.now,action:f.kind,parent:target.id,text:target.id+' · '+note});
    target.log.push({at:db.now,action:f.kind,text:item.id+' · '+note});
  }
  function relate(db, id, f) {
    const item = byId(db.cases,id);
    if (f.kind!=='撤销关联') return recordLink(db,item,f);
    const link = item.link;
    check(link && f.confirm===true,'请确认撤销已有的关联');
    const target = byId(db.cases,link.id);
    const note = field(f.note,'撤销依据',200);
    if (item.state==='关联上报') item.state=stages[0];
    delete item.link;
    item.log.push({at:db.now,action:'撤销关联',parent:target.id,text:target.id+' · '+note});
    target.log.push({at:db.now,action:'撤销关联',text:item.id+' · '+note});
  }
  // 一张主单一次派工。随单上报保留独立编号，按主单检索、导出和复查。
  function caseRows(db) {
    const rows = new Map(db.cases.filter(x=>x.state!=='关联上报').map(x=>[x.id,{...x,reports:[],recurrences:[]}]));
    for (const x of db.cases) {
      if (!x.link) continue;
      const master = rows.get(x.link.id);
      if (master) master[x.state==='关联上报'?'reports':'recurrences'].push(x);
    }
    for (const x of rows.values()) {
      const first=earliest(x,x.reports);
      x.first={id:first.id,at:first.at,recorded:first.log[0].at};
    }
    return [...rows.values()];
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
      reporter:choice(reporters,f.reporter||reporters[0],'演示代号'), team: '', due: null, state: stages[0], log: [{at: db.now, action: source, text}]};
    if (isNormal) {
      item.state = stages[3];
      item.log.push({at: db.now, action: '确认归档', text: '人工确认现场无异常，无需整改。'});
    }
    if (f.relation) recordLink(db,item,f.relation);
    db.cases.unshift(item);
    return item;
  }
  // 处置只记录显式选择的演示代号。责任岗位、计划接手人、实际回执人分别保留。
  const demoRoles={
    '派单岗':['派单员 A','派单员 B'],
    '整改岗':['组员 A','组员 B'],
    '复查岗':['复查员 A','复查员 B']
  };
  const transitions={
    指派:['派单岗','整改岗'], 提交整改:['整改岗','复查岗'],
    退回整改:['复查岗','整改岗'], 复查归档:['复查岗']
  };
  function roleOptions(action, next=false) {
    return demoRoles[transitions[action]?.[next?1:0]] || [];
  }
  function recordActor(x, event) {
    if (event.action===x.source || event.action==='确认归档') {
      return x.reporter && x.reporter!=='未标记'?x.reporter:'上报人未标记';
    }
    const role=transitions[event.action]?.[0];
    if (!role) return '关联核对';
    const team=role==='整改岗'?x.team:role;
    return event.actor?(role==='整改岗'?team+' · ':'')+event.actor:team+' · 未标记个人';
  }
  function receiver(x) {
    if (x.state==='已归档') return '已归档';
    if (x.state==='待指派') return '派单岗';
    if (x.state==='关联上报') return x.link.id;
    const action=x.log.findLast(l=>['指派','退回整改','提交整改'].includes(l.action));
    const role=x.state==='整改中'?x.team:'现场复查岗';
    return role+(action?.recipient?' · '+action.recipient:'');
  }
  function deadlineInfo(x,now) {
    if (x.state!=='整改中') return null;
    const start=x.log.findLast(l=>l.action==='指派'||l.action==='退回整改').at;
    const delta=x.due-now;
    return {start,delta,phase:delta<0?'late':delta===0?'due':'open',
      fraction:Math.max(0,Math.min(1,(now-start)/(x.due-start)))};
  }
  function change(db, id, f) {
    const item = byId(db.cases, id);
    const action = choice(['指派', '提交整改', '退回整改', '复查归档'], f.action, '操作');
    const required = action === '指派' ? 0 : action === '提交整改' ? 1 : 2;
    check(item.state === stages[required], '当前状态不支持该操作');
    let text = field(f.note, '处理说明', 200);
    const event = {at:db.now, action};
    if (f.actor) event.actor=choice(roleOptions(action),f.actor,'经办代号');
    if (f.recipient) event.recipient=choice(roleOptions(action,true),f.recipient,'接手代号');
    if (action==='提交整改') event.lateMinutes = Math.max(0,db.now-item.due);
    if (required === 0 || action === '退回整改') {
      const due = parse(f.due);
      check(due > db.now, '整改时限须晚于演示时间');
      const team = choice(teams, required === 0 ? f.team : item.team, '责任班组');
      item.team = team;
      item.due = event.due = due;
      text = team + '，限 ' + fmt(due) + ' 前完成。' + text;
      item.state = stages[1];
    } else if (required === 1) {
      item.state = stages[2];
      item.fixed = db.now;
    } else {
      check(f.confirm === true, '请先人工确认整改结果');
      item.state = stages[3];
    }
    item.log.push({...event, text});
  }
  function overdue(item, now) { return item.state === stages[1] && item.due < now; }
  function stats(list, now) {
    list = list.filter(x=>x.state!=='关联上报');
    return {counts: stages.map(s => list.filter(x => x.state === s).length),
      late: list.filter(x => overdue(x, now)).length, total: list.length};
  }
  function trace(x, now) {
    check(x.state!=='关联上报','请查看主单的处置时间');
    const reported=x.log[0].at;
    const steps=[];
    let stage=stages[0], start=reported, due=null, parent=null;
    function finish(end, live=false) {
      const owner = parent || (stage===stages[0]?'待分配班组':stage===stages[1]?x.team:'现场复查');
      const late = stage===stages[1] && due!=null ? Math.max(0,end-due) : null;
      steps.push({stage,owner,start,end,due,minutes:end-start,late,live});
    }
    const route={'指派':1,'提交整改':2,'退回整改':1,'复查归档':3,'确认归档':3};
    let returns=0;
    for (const e of x.log) {
      if ((e.action==='同一事件' && e.parent) || (e.action==='撤销关联' && parent)) {
        finish(e.at);
        parent=e.action==='同一事件'?e.parent:null;
        stage=parent?'随单跟进':stages[0];
        start=e.at;
        continue;
      }
      if (!Object.hasOwn(route,e.action)) continue;
      finish(e.at);
      stage=stages[route[e.action]];
      start=e.at;
      due=e.due??null;
      if (e.action==='退回整改') returns++;
      // v1 指派日志的时限写在固定格式前缀里。无法核对的旧时限留空。
      if (stage===stages[1] && due==null) {
        const match=/^.+?，限 (\d{4}-\d\d-\d\d \d\d:\d\d) 前完成。/.exec(e.text);
        if (match) {
          try { due=parse(match[1]); } catch { due=null; }
        }
      }
    }
    if (stage!==stages[3]) {
      if (stage===stages[1]) due=x.due;
      finish(now,true);
    }
    const current=steps.find(s=>s.live);
    const lateRounds=steps.filter(s=>!s.live && s.late>0);
    return {reported, delay:reported-x.at, steps, current, returns, lateRounds};
  }
  function patrolAnalysis(db) {
    const rows=caseRows(db).filter(x=>x.type!==normal).map(x=>({...x,trace:trace(x,db.now)}));
    const buckets=[
      ...stages.slice(0,3).map(label=>({label,rows:rows.filter(x=>x.state===label)
        .sort((a,b)=>b.trace.current.minutes-a.trace.current.minutes)})),
      {label:'当前逾期',rows:rows.filter(x=>overdue(x,db.now)).sort((a,b)=>a.due-b.due)},
      {label:'已反馈曾逾期',rows:rows.filter(x=>x.trace.lateRounds.length)},
      {label:'有退回',rows:rows.filter(x=>x.trace.returns)},
      {label:'有随单上报',rows:rows.filter(x=>x.reports.length)},
      {label:'确认复发',rows:rows.filter(x=>x.link)},
      {label:'已归档',rows:rows.filter(x=>x.state===stages[3])}
    ];
    return {rows,buckets};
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
    const row = {id: 'BG-' + (db.shifts.length + 1), post, person, start, end, created: db.now, signed: null, log: [], pending: false, verified: false};
    db.shifts.push(row);
    return row;
  }
  // 迟报在第 11 分钟出现，短班次最晚于结束时触发。补录排班不倒推发现时刻。
  function alertAt(x) {
    return Math.max(x.created ?? x.start, Math.min(x.start + grace + 1, x.end));
  }
  function nextAlert(db) {
    const times = db.shifts.filter(x => x.signed == null).map(alertAt).filter(t => t > db.now);
    return times.length ? Math.min(...times) : null;
  }
  const verification = ['在岗已核实', '已协调替岗', '已交主管跟进', '信息不足', '现场问题已处理', '需到场复核', '撤销到场安排'];
  const closedResults = ['在岗已核实', '已协调替岗', '现场问题已处理'];
  function shiftInfo(x, now) {
    const late = (x.signed ?? now) >= alertAt(x);
    const state = now < x.start ? '未开始' : now >= x.end ? '已结束' : x.signed == null ? '待签到' : '已签到';
    const issues = [];
    if (late) issues.push({key:'迟报', at:alertAt(x), title:x.signed == null ? '签到迟报（未签到）' : '签到迟报（已补签）', closed:false});
    // 旧存档按当时已发生的原因回放。新结论只作用于指定原因，日志下标不会被删除或重排。
    for (const [i, entry] of x.log.entries()) {
      if (entry.action === '巡检' && entry.result === '需核实') {
        issues.push({key:'巡检 #'+(i+1), at:entry.at, title:'巡检反馈异常', text:entry.text, closed:false});
      } else if (['人工核实','撤销核实','登记申诉'].includes(entry.action)) {
        for (const issue of issues) {
          if (entry.issue ? entry.issue !== issue.key : (issue.closed || issue.at > entry.at)) continue;
          if (issue.closed && entry.action!=='人工核实') issue.reopened=entry.at;
          if (entry.action==='人工核实' && issue.firstAt==null) issue.firstAt=entry.at;
          issue.last = entry;
          issue.closed = entry.action === '人工核实' && closedResults.includes(entry.result);
          if (entry.result === '已交主管跟进') issue.escalated = true;
          if (entry.result === '需到场复核') issue.visit = entry;
          if (issue.closed || entry.result==='撤销到场安排') issue.visit=null;
          if (issue.closed) issue.escalated = false;
        }
      }
    }
    issues.sort((a,b) => a.at-b.at);
    const outstanding = issues.filter(i => !i.closed);
    const reason = outstanding.map(i=>i.title+(i.escalated?' · 主管跟进中':'')+(i.visit?' · 需到场复核':'')).join('、');
    const visits=outstanding.filter(i=>i.visit).sort((a,b)=>a.visit.at-b.visit.at);
    return {state, late, alarm:!!outstanding.length, reason, issues, outstanding, visits, live: now >= x.start && now < x.end};
  }
  function duty(db, id, f) {
    const x = byId(db.shifts, id), info = shiftInfo(x, db.now);
    const action = choice(['签到', '巡检', '人工核实', '撤销核实', '登记申诉'], f.action, '操作');
    const text = field(f.note, '现场记录', 200);
    const entry = {at:db.now, action, result:'', text};
    if (action === '签到') {
      check(info.live && x.signed == null, '仅当班且未签到时可签到');
      x.signed = db.now;
    } else if (action === '巡检') {
      check(info.live, '仅当班期间可巡检');
      entry.result = choice(['现场正常', '需核实'], f.result, '巡检结果');
    } else {
      const targets = action === '人工核实' ? info.outstanding :
        action === '撤销核实' ? info.issues.filter(i=>i.closed) : info.issues;
      check(targets.length, '暂无可处理的核实记录');
      const target = f.issue ? targets.find(i=>i.key === f.issue) : targets.length === 1 && targets[0];
      check(target, '请选择要处理的具体原因');
      check(f.confirm === true, '请先人工确认处理依据');
      entry.issue = target.key;
      if (action === '人工核实') {
        entry.result = choice(verification, f.result, '核实结论');
        check(entry.issue !== '迟报' || entry.result !== '现场问题已处理', '迟报需单独核实在岗情况');
        check(!target.visit || entry.result!=='需到场复核','已安排到场，无需重复登记');
        check(target.visit || entry.result!=='撤销到场安排','本项没有待到场安排');
        if (target.visit && closedResults.includes(entry.result)) {
          check(f.site===true,'请先确认到场复核，或登记撤销到场安排的依据');
          entry.site=true;
        }
      } else entry.result = '重新核实';
    }
    x.log.push(entry);
    // 保留 v1 兼容字段，界面及导出始终以逐条记录为准。
    const current = shiftInfo(x, db.now);
    x.pending = current.outstanding.some(i=>i.key !== '迟报');
    x.verified = current.issues.some(i=>i.key === '迟报' && i.closed);
  }
  // 保留每个 CSV 记录的原文与起始物理行号，包括带引号的跨行字段。
  function readCSV(input) {
    check(typeof input === 'string' && input.length <= 512000 && new TextEncoder().encode(input).length <= 512000, '请导入不超过 500 KB 的 CSV');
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
  // 默认严格拒绝重复编号。只有显式允许，才将七列解析值完全一致的行记为重传。
  const orderKeys = ['id','at','point','type','node','entered','text'];
  function preview(db, input, {skipReplays=false}={}) {
    const [header, ...rows] = readCSV(input);
    check(header && header.cells.length === columns.length && columns.every((c,i) => c === header.cells[i]), '表头不匹配，请按模板列名和顺序填写');
    check(rows.length, '请在表头后加入工单');
    check(rows.length <= 1000, '每批最多 1000 条');
    const seen = new Map(db.orders.map(o=>[o.id,o])), errors = [], valid = [], replays = [], audit = [];
    for (const {line, cells, raw} of rows) {
      const result = {line, id:cells[0], raw};
      audit.push(result);
      try {
        check(cells.length === columns.length, '列数应为 7');
        const [id, t, point, type, node, u, text] = cells.map((c,i) => field(c, columns[i], [40,16,50,30,10,16,150][i]));
        choice(nodes, node, '当前节点');
        const at = parse(t), entered = parse(u);
        check(at <= entered && entered <= db.now, '时间顺序应为受理 ≤ 进入节点 ≤ 演示时间');
        const row = {id, at, point, type, node, entered, text, raw, line};
        const prior = seen.get(id);
        if (prior) {
          const diff = columns.filter((_,i)=>prior[orderKeys[i]]!==row[orderKeys[i]]);
          result.prior = prior;
          const where = (prior.batch?'第 '+prior.batch+' 批':'本批')+' 第 '+prior.line+' 行';
          check(!diff.length, '工单号重复 '+id+'，与'+where+'冲突 · '+diff.join('、')+'不同');
          result.status='重传';
          replays.push({line,id,raw,keptBatch:prior.batch??db.batch+1,keptLine:prior.line});
          if (!skipReplays) errors.push('第 '+line+' 行 · 工单号重复 '+id+'（与'+where+'一致）');
          continue;
        }
        seen.set(id,row);
        valid.push(row);
        result.status='新增';
      } catch (error) {
        result.status='拦截';
        result.reason=error.message;
        errors.push('第 '+line+' 行 · '+error.message);
      }
    }
    check(db.orders.length + valid.length <= 3000, '累计最多 3000 条，重传不占名额');
    return {valid, errors, replays, audit};
  }
  function ingest(db, input, name, options) {
    const {valid, errors, replays} = preview(db, input, options);
    check(!errors.length, errors[0]);
    if (!valid.length) return 0;
    const source = {batch:db.batch+1, name:String(name).slice(0,100), imported:db.now};
    db.batch = source.batch;
    db.orders.unshift(...valid.map(row => ({...row,...source})));
    if (replays.length) (db.replayBatches??=[]).unshift({...source, rows:replays});
    return valid.length;
  }
  function receipts(db) {
    const batches = new Map();
    for (const x of db.orders) {
      if (!batches.has(x.batch)) batches.set(x.batch,{batch:x.batch, name:x.name, imported:x.imported, ids:[], rows:[]});
      batches.get(x.batch).ids.push(x.id);
    }
    for (const r of db.replayBatches||[]) {
      const batch=batches.get(r.batch);
      if (batch) batch.rows=r.rows;
    }
    return [...batches.values()];
  }
  function groupKey(x) { return JSON.stringify([x.point, x.type]); }
  const reviewKinds = ['同一事件多报','整改后复发','不同事件','信息不足'];
  const orderSequence = (a,b)=>a.at-b.at || a.batch-b.batch || a.line-b.line;
  // 不从已办结推断复发，也不因人工标注改写源单数量。每个后续编号可对照组内较早一单。
  function reviewGroups(db, repeats) {
    const orders = new Map(db.orders.map(o=>[o.id,o]));
    const last = new Map((db.orderReviews||[]).map(r=>[r.id,r]));
    return repeats.map(g=>{
      const all = g.ids.map(id=>orders.get(id)).sort(orderSequence);
      const earlier = new Set(), pending = [], results = new Map();
      for (const x of all) {
        const r = last.get(x.id);
        const valid = r && r.kind!=='撤销复核' && earlier.has(r.target);
        const status = !earlier.size?'首条对照':valid?r.kind:'待核对';
        if (status==='待核对' || status==='信息不足') pending.push(x.id);
        results.set(x.id,status);
        earlier.add(x.id);
      }
      return {...g,all,pending,results};
    });
  }
  function comparisonKinds(x, prior, discovered) {
    // 受理可能晚于现场发现。人工核实的发现时间只参与这一对编号的判定。
    check(discovered==null || Number.isSafeInteger(discovered) && discovered<=x.at,'核实的发现时间不能晚于本单受理');
    const later = prior.node==='已办结' && (discovered??x.at)>prior.entered;
    return reviewKinds.filter(k=>k!==(later?'同一事件多报':'整改后复发'));
  }
  // 从全表分组中取当前范围。即使对照单被节点或积压筛选排除，也保留原有判定。
  function reviewSelection(rows, comparisons, selected='') {
    const results=new Map(comparisons.flatMap(g=>[...g.results]));
    const scopes=[
      {key:'',label:'全部',count:rows.length},
      {key:'待核对',label:'待核',count:0},
      {key:'同一事件多报',label:'多报',count:0},
      {key:'整改后复发',label:'复发',count:0},
      {key:'不同事件',label:'不同事件',count:0}
    ];
    const byKind=new Map(scopes.map(scope=>[scope.key,scope]));
    let uncertain=0;
    const list=rows.filter(x=>{
      const status=results.get(x.id);
      if (status==='信息不足') uncertain++;
      const key=status==='信息不足'?'待核对':status;
      const scope=byKind.get(key);
      if (scope) scope.count++;
      return !selected || selected===key;
    });
    return {list,results,scopes,uncertain};
  }
  function reviewOrder(db, id, f) {
    const x=byId(db.orders,id);
    check(f.confirm===true,'请确认已核对两份原始记录');
    const note=field(f.note,'复核依据',200);
    const previous=(db.orderReviews||[]).findLast(r=>r.id===id);
    const active=previous && previous.kind!=='撤销复核';
    let target=f.target, discovered;
    if (f.kind==='撤销复核') {
      check(active,'没有可撤销的结论');
      target=previous.target;
    } else {
      const group = analyze(db).comparisons.find(g=>g.results.has(id));
      check(group,'当前不在同点同类候选中');
      const prior=group.all.slice(0,group.all.indexOf(x)).find(o=>o.id===target);
      check(prior,'请选择同组较早的工单');
      check(!active || previous.kind==='信息不足' || !group.results.has(previous.target),'请先撤销原结论');
      if (f.discovered) discovered=parse(f.discovered);
      choice(comparisonKinds(x,prior,discovered),f.kind,'复核结论');
    }
    const review={id,target,kind:f.kind,at:db.now,note};
    if (discovered!=null) review.discovered=discovered;
    (db.orderReviews??=[]).push(review);
  }
  // 跨台账只认完整点位和同类。每一份导入原行独立核对，不沿现有关联递推。
  const siteKey=(point,type)=>JSON.stringify([position(point),type]);
  function crossRows(db) {
    const sites=new Map(), events=new Map();
    for (const x of db.cases) {
      if (x.state!=='已归档' || x.type===normal) continue;
      const key=siteKey(x.area+x.spot,x.type);
      if (!sites.has(key)) sites.set(key,[]);
      sites.get(key).push(x);
    }
    for (const list of sites.values()) list.sort((a,b)=>b.at-a.at);
    for (const r of db.crossReviews||[]) {
      if (!events.has(r.id)) events.set(r.id,[]);
      events.get(r.id).push(r);
    }
    const rows=[];
    for (const order of db.orders) {
      const matches=sites.get(siteKey(order.point,order.type))?.filter(p=>p.at<=order.at);
      if (!matches?.length) continue;
      const history=events.get(order.id)||[];
      const last=history.at(-1);
      const active=last?.action==='撤销'?null:history.findLast(r=>r.action==='交接');
      const status=!active?'待核对':active.kind==='待补证'?'待补证':last.action==='签收'?'已签收':'待签收';
      rows.push({order,matches,history,active,status});
    }
    return rows;
  }
  function crossEvidence(order,patrol,found,subject,cycles=[]) {
    check(patrol?.state==='已归档' && patrol.type!==normal && patrol.at<=order.at &&
      siteKey(patrol.area+patrol.spot,patrol.type)===siteKey(order.point,order.type),'请选择同点同类的已复查巡查单');
    check(found===null || Number.isSafeInteger(found) && found>=parse('1900-01-01 00:00') && found<=order.at,
      '发现时间不能晚于受理，请核对原始凭据');
    choice(['未核实','同一部位','不同部位'],subject,'部位核对结果');
    // 首次反馈至最终通过之间可能多轮退回，无法证明已恢复正常。
    const fixed=patrol.log.find(e=>e.action==='提交整改');
    const closed=patrol.log.find(e=>e.action==='复查归档');
    check(fixed && closed && fixed.at<=closed.at,'缺有效整改反馈或复查记录');
    const gap=order.at-patrol.log[0].at;
    const result=(kind,why,role)=>({kind,why,role,fixed,closed,gap,
      baseline:Math.abs(gap)<=threshold?'重复':'分开'});
    const hold=why=>result('待补证',why,'巡查岗');
    if (found===null) return hold('缺原始发现时间，不能用受理时间代替');
    if (found<patrol.at) return hold('发现早于巡查首报，请核对更早的处置轮次');
    if (subject==='未核实') return hold('同点可能有多个部位，请补充现场对照');
    if (subject==='不同部位') return result('独立事件','点位相同，实际部位不同','派单岗');
    // 取发现时已经开始的最近轮次。晚补录不能因受理时又有新一轮而错配。
    const newer=cycles.find(p=>p.at>patrol.at && p.at<=found);
    if (newer) throw Error('发现时已有更新一轮巡查，请改选 '+newer.id+' 核对。同址不同部位请另行查证。');
    if (found<fixed.at) return result('同一事件多报','比首次整改反馈早 '+(fixed.at-found)+' 分钟，请核对原班组回执','整改岗');
    if (found===closed.at) return hold('与复查通过同一分钟，无法确定先后');
    if (found<closed.at) return hold('整改已反馈，发现时尚未复查通过');
    return result('整改后复发','复查通过后 '+(found-closed.at)+' 分钟再次发现，单独跟进','复查岗');
  }
  // 写入和交班副本重放共用同一条状态约束。签收不改变两本台账及其积压数。
  function checkCrossEvent(order,patrol,previous,event,cycles) {
    const {action,at,note}=event;
    check(typeof note==='string' && field(note,'交接依据',200)===note,'请核对交接依据');
    check(Number.isSafeInteger(at) && at>=order.imported && (!previous || at>=previous.at),'交接时间异常');
    if (action==='交接') {
      check(!previous || previous.action==='撤销' || previous.kind==='待补证','请先撤销已有结论');
      const e=crossEvidence(order,patrol,event.found,event.subject,cycles);
      check(e.closed.at<=at && e.kind===event.kind && e.role===event.role,'巡查复查时间、结论或接手岗位不符');
    } else {
      check(previous && previous.action!=='撤销' && previous.patrol===event.patrol &&
        previous.kind===event.kind && previous.role===event.role,'没有对应的有效交接');
      check(event.found===undefined && event.subject===undefined,'签收或撤销不能覆盖原交接依据');
      check(action==='撤销' || action==='签收' && previous.action==='交接' && previous.kind!=='待补证','无法签收，请先核对待办');
    }
  }
  function crossReview(db,id,f) {
    check(f.confirm===true,'请人工核实本次操作');
    const row=byId(db.orders,id), action=f.action;
    const previous=(db.crossReviews||[]).findLast(r=>r.id===id);
    const patrol=byId(db.cases,action==='交接'?f.patrol:previous?.patrol);
    const event={id,patrol:patrol.id,action,at:db.now,note:field(f.note,'交接依据',200)};
    if (action==='交接') {
      const found=f.discovered?parse(f.discovered):null;
      const {kind,role}=crossEvidence(row,patrol,found,f.subject);
      check(kind===f.kind,'核对条件已变，请重新确认候选');
      Object.assign(event,{found,subject:f.subject,kind,role});
    } else if (previous) {
      Object.assign(event,{kind:previous.kind,role:previous.role});
    }
    const cycles=crossRows(db).find(r=>r.order.id===id)?.matches;
    checkCrossEvent(row,patrol,previous,event,cycles);
    (db.crossReviews??=[]).push(event);
    return event;
  }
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
    return {flow, repeats, comparisons:reviewGroups(db,repeats), slow, open: flow.flatMap(s => s.ids), stuck: flow.flatMap(s => s.stuck)};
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
    const db = {version: 1, now, cases: [], shifts: [], orders: [], replayBatches: [], orderReviews: [], batch: 0};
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
    orderSequence, reviewSelection, roleOptions, recordActor, receiver, deadlineInfo,
    crossRows, crossEvidence, crossReview, checkCrossEvent,
    reporters, suggestions, position, candidates, relate, caseRows, byId, report, change, overdue, stats, trace, patrolAnalysis, schedule, shiftInfo, duty, alertAt, nextAlert, verification, closedResults, readCSV, preview, ingest, receipts, analyze, reviewKinds, comparisonKinds, reviewOrder, csv, example, seed};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Community = api;
})(globalThis);
