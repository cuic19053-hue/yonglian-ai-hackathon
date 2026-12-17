// 仅核对本项目导出的演示记录。结构一致不证明文件来源、现场事实或身份。
(function(root) {
  'use strict';
  const C = typeof module!=='undefined' && module.exports ? require('./core.js') : root.Community;
  const maxBytes=20*1024*1024;
  const first=C.parse('1900-01-01 00:00'), last=C.parse('2099-12-31 23:59');
  const date=(n,before=last)=>Number.isSafeInteger(n) && n>=first && n<=before;
  const text=(v,max=200)=>typeof v==='string' && !!v.trim() && v.length<=max;
  function check(condition, message) {
    if (!condition) throw Error('无法打开副本 · '+message);
  }
  function validLog(x,now) {
    let prev=first;
    for (const l of x.log) {
      if (!l || !text(l.action,30) || !text(l.text,320) || !date(l.at,now) || l.at<prev) return false;
      if (l.result!=null && typeof l.result!=='string') return false;
      if (l.issue!=null && !text(l.issue,30)) return false;
      if (l.due!=null && (!date(l.due) || l.due<=l.at)) return false;
      if (l.actor!==undefined && !C.roleOptions(l.action).includes(l.actor)) return false;
      if (l.recipient!==undefined && !C.roleOptions(l.action,true).includes(l.recipient)) return false;
      prev=l.at;
    }
    return true;
  }
  function patrol(db) {
    const index=new Map(db.cases.map(x=>[x.id,x]));
    for (const [i,x] of db.cases.entries()) {
      const id='XC-'+String(db.cases.length-i).padStart(4,'0');
      check(x.id===id && C.places.includes(x.area) && [...C.categories,C.normal].includes(x.type) &&
        ['现场上报','日常巡查'].includes(x.source) && text(x.spot,36) && text(x.text,120) &&
        (x.reporter==null||C.reporters.includes(x.reporter)),id+' 点位、来源或编号异常');
      check(Array.isArray(x.log) && x.log.length && validLog(x,db.now) && date(x.at,x.log[0].at) &&
        x.log[0].action===x.source && x.log[0].text===x.text,id+' 首报或时间记录不一致');
      let state='待指派', fixed=null, deadline=null;
      for (const e of x.log.slice(1)) {
        if (['同一事件','撤销关联','整改后复发'].includes(e.action)) {
          if (e.parent!=null) check(index.has(e.parent) && e.parent!==id,id+' 关联依据异常');
          continue;
        }
        const allowed={待指派:['指派','确认归档'],整改中:['提交整改'],待复查:['退回整改','复查归档'],已归档:[]};
        check(allowed[state].includes(e.action),id+' 操作顺序异常');
        if (e.action==='指派'||e.action==='退回整改') deadline=e.due??null;
        if (e.action==='提交整改') {
          fixed=e.at;
          if (deadline!=null && e.lateMinutes!=null) check(e.lateMinutes===Math.max(0,fixed-deadline),id+' 逾期时间不符');
        }
        if (e.action==='确认归档') check(x.type===C.normal && x.source==='日常巡查',id+' 无整改归档不符合条件');
        state=['指派','退回整改'].includes(e.action)?'整改中':e.action==='提交整改'?'待复查':'已归档';
      }
      const linked=x.state==='关联上报';
      check((linked?state==='待指派' && x.link?.kind==='同一事件':state===x.state) &&
        (x.type!==C.normal || x.log[1]?.action==='确认归档') && (x.fixed??null)===fixed,id+' 状态与处理记录不符');
      const assigned=x.type!==C.normal && state!=='待指派';
      check(assigned?C.teams.includes(x.team) && date(x.due) && (deadline==null || deadline===x.due):x.team==='' && x.due===null,id+' 班组或时限异常');
      if (x.link!=null) {
        const parent=index.get(x.link.id);
        check(parent && parent.id!==id && Number(parent.id.slice(3))<Number(id.slice(3)) &&
          parent.state!=='关联上报' && parent.area===x.area && parent.type===x.type &&
          C.position(x.spot)===C.position(parent.spot) && text(x.link.note) && date(x.link.at,db.now) &&
          x.link.at>=x.log[0].at && x.log.some(l=>l.action===x.link.kind && l.at===x.link.at && l.text===parent.id+' · '+x.link.note) &&
          parent.log.some(l=>l.action===x.link.kind && l.at===x.link.at && l.text===id+' · '+x.link.note),id+' 主单或判定依据异常');
        const closed=parent.log.find(l=>l.action==='复查归档');
        check(linked?x.link.kind==='同一事件':x.link.kind==='整改后复发' && closed && x.at>closed.at,id+' 关联类型或复发时序不符');
      }
    }
    for (const row of C.caseRows(db)) {
      if (!row.link) continue;
      const origin=index.get(row.link.id);
      check(row.first.at>origin.log.find(l=>l.action==='复查归档').at,row.id+' 随单上报与复发时间冲突');
    }
  }
  function shifts(db) {
    const ends=new Map();
    for (const [i,x] of db.shifts.entries()) {
      const id='BG-'+(i+1);
      check(x.id===id && C.posts.includes(x.post) && C.staff.includes(x.person) && date(x.start) &&
        date(x.end) && x.end>x.start && Math.floor(x.end/1440)===Math.floor(x.start/1440) &&
        (x.created==null || date(x.created,db.now) && x.created<x.end),id+' 排班异常');
      check(Array.isArray(x.log) && validLog(x,db.now),id+' 班次记录异常');
      const signs=x.log.filter(l=>l.action==='签到');
      check(signs.length<=1 && (signs[0]?.at??null)===x.signed,id+' 签到记录不一致');
      const causes=new Set(), visits=new Set(), closed=new Set();
      let byIssue=x.created!=null;
      for (const [i,l] of x.log.entries()) {
        check(l.at>=Math.max(x.created??x.start,x.start),id+' 现场时间不符');
        if (l.action==='签到' || l.action==='巡检') {
          check(l.at<x.end && l.issue==null && l.site==null,id+' 现场记录异常');
          if (l.action==='签到') check(!l.result,id+' 签到结论异常');
          else {
            check(['现场正常','需核实'].includes(l.result),id+' 巡检结果异常');
            if (l.result==='需核实') causes.add('巡检 #'+(i+1));
          }
          continue;
        }
        if (l.at>=C.alertAt(x) && (x.signed??db.now)>=C.alertAt(x)) causes.add('迟报');
        if (l.action==='人工核实') check(C.verification.includes(l.result),id+' 核实结论异常');
        else check(['登记申诉','撤销核实'].includes(l.action) && l.result==='重新核实',id+' 复核操作异常');
        // 只有未升级的旧班次可出现不分项的历史核实记录。逐项办理后不再接受整班结案。
        if (l.issue==null) {
          check(!byIssue && l.action==='人工核实' && causes.size && l.site==null &&
            !['需到场复核','撤销到场安排'].includes(l.result),id+' 缺少核实原因');
          if (C.closedResults.includes(l.result)) for (const key of causes) closed.add(key);
          continue;
        }
        byIssue=true;
        check(causes.has(l.issue),id+' 找不到对应的核实原因');
        if (l.action!=='人工核实') {
          check(l.site==null && (l.action==='登记申诉' || closed.has(l.issue)),id+' 没有可撤销的核实结论');
          closed.delete(l.issue);
          continue;
        }
        check(!closed.has(l.issue) && !(l.issue==='迟报' && l.result==='现场问题已处理'),id+' 核实原因与结论不符');
        const closing=C.closedResults.includes(l.result);
        if (closing && visits.has(l.issue)) check(l.site===true,id+' 缺少到场确认');
        else check(l.site==null,id+' 到场依据无对应安排');
        if (l.result==='需到场复核') {
          check(!visits.has(l.issue),id+' 到场安排不符');
          visits.add(l.issue);
        } else if (l.result==='撤销到场安排') {
          check(visits.delete(l.issue),id+' 未找到到场安排');
        } else if (closing) {
          closed.add(l.issue);
          visits.delete(l.issue);
        }
      }
    }
    for (const x of [...db.shifts].sort((a,b)=>a.start-b.start)) {
      for (const key of [x.post,x.person]) {
        check(!ends.has(key) || ends.get(key)<=x.start,'排班重叠');
        ends.set(key,x.end);
      }
    }
  }
  function orders(db) {
    const index=new Map(), batches=new Map(), physical=new Set();
    check(Number.isInteger(db.batch) && db.batch>0 && db.batch<=db.orders.length,'批次不符');
    function line(batch,line) {
      const key=batch+'-'+line;
      check(Number.isSafeInteger(line) && line>=2 && !physical.has(key),'批次行号冲突');
      physical.add(key);
    }
    function original(x,raw) {
      check(typeof raw==='string' && raw.length<=512000,'原行丢失或过长');
      const parsed=C.readCSV(raw);
      check(parsed.length===1,'工单原行格式异常');
      const cells=parsed[0].cells;
      check(cells.length===7 && cells[0]===x.id && C.parse(cells[1])===x.at && cells[2]===x.point &&
        cells[3]===x.type && cells[4]===x.node && C.parse(cells[5])===x.entered && cells[6]===x.text,'工单字段与原行不一致');
    }
    for (const x of db.orders) {
      check(text(x.id,40) && !index.has(x.id) && text(x.point,50) && text(x.type,30) && text(x.text,150) &&
        C.nodes.includes(x.node) && date(x.imported,db.now) && date(x.entered,x.imported) && date(x.at,x.entered),'工单号重复、字段或时间异常');
      check(Number.isInteger(x.batch) && x.batch>0 && x.batch<=db.batch && text(x.name,100),'批次标识异常');
      const b=batches.get(x.batch);
      check(!b || b.name===x.name && b.imported===x.imported,'批次来源不一致');
      original(x,x.raw);
      line(x.batch,x.line);
      batches.set(x.batch,x);
      index.set(x.id,x);
    }
    check(batches.size===db.batch,'导入批次缺失');
    for (const b of db.replayBatches??[]) {
      const source=batches.get(b.batch);
      check(source && source.name===b.name && source.imported===b.imported && Array.isArray(b.rows),'重传批次异常');
      for (const r of b.rows) {
        const kept=index.get(r.id);
        check(kept && kept.line===r.keptLine && kept.batch===r.keptBatch && kept.batch<=b.batch &&
          (kept.batch<b.batch || kept.line<r.line),'重传对应原行异常');
        original(kept,r.raw);
        line(b.batch,r.line);
      }
    }
    const active=new Map();
    let lastReview=first;
    for (const r of db.orderReviews??[]) {
      const x=index.get(r.id), y=index.get(r.target);
      check(x && y && x.point===y.point && x.type===y.type && C.orderSequence(y,x)<0 &&
        date(r.at,db.now) && r.at>=Math.max(x.imported,y.imported,lastReview) && text(r.note),'工单复核依据不符');
      const prev=active.get(r.id);
      if (r.kind==='撤销复核') {
        check(prev?.target===r.target && r.discovered==null,'未找到相应复核结论');
        active.delete(r.id);
      } else {
        check(r.at-y.at<=30*C.threshold && (!prev || prev.kind==='信息不足' ||
          r.at-index.get(prev.target).at>30*C.threshold),'工单复核顺序或时间不符');
        check((r.discovered==null || date(r.discovered,x.at)) &&
          C.comparisonKinds(x,y,r.discovered).includes(r.kind),'工单复核的发现时间或结论不符');
        active.set(r.id,r);
      }
      lastReview=r.at;
    }
    const patrols=new Map(db.cases.map(x=>[x.id,x]));
    const latest=new Map();
    const cycles=new Map(C.crossRows(db).map(r=>[r.order.id,r.matches]));
    let lastCross=first;
    for (const r of db.crossReviews??[]) {
      const x=index.get(r.id), patrol=patrols.get(r.patrol);
      check(x && patrol && date(r.at,db.now) && r.at>=lastCross,'跨台账编号或时间异常');
      // 同一分钟可能先交接、后归档，回放只用当时确定已经完成的其他轮次。
      const prior=cycles.get(r.id)?.filter(p=>p.log.find(e=>e.action==='复查归档').at<r.at);
      try { C.checkCrossEvent(x,patrol,latest.get(r.id),r,prior); }
      catch(e) { check(false,'跨台账核对异常 · '+e.message); }
      latest.set(r.id,r);
      lastCross=r.at;
    }
  }
  function decode(input) {
    try {
      check(typeof input==='string' && input.length<=maxBytes,'文件过大');
      const db=JSON.parse(input.replace(/^\uFEFF/,''));
      check(db?.version===1 && date(db.now,C.parse('2099-12-29 23:59')) &&
        ['cases','shifts','orders'].every(k=>Array.isArray(db[k]) && db[k].length) && db.orders.length<=3000 &&
        ['replayBatches','orderReviews','crossReviews'].every(k=>db[k]===undefined || Array.isArray(db[k])),'请选择本项目导出的完整 JSON');
      patrol(db);
      shifts(db);
      orders(db);
      if (db.replyLog!==undefined) {
        const reply=typeof module!=='undefined' && module.exports ? require('./reply.js') : root.CommunityReply;
        try { reply.validate(db); }
        catch (e) { check(false,'签收追办异常 · '+e.message); }
      }
      return db;
    } catch (e) {
      if (e.message?.startsWith('无法打开副本')) throw e;
      throw Error('无法打开副本 · 文件格式或记录内容异常，请重新导出完整 JSON。');
    }
  }
  const api={decode,maxBytes};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.CommunityArchive=api;
})(globalThis);
