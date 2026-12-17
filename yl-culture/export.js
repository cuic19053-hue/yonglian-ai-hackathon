(function(root,C){
  'use strict';
  // UTF-8 BOM 便于桌面表格软件识别中文。转义公式前缀及双引号。
  function csv(rows){
    function quote(cell){
      let value=String(cell??'');
      if(/^[\s\uFEFF]*[=+@-]/.test(value))value="'"+value;
      return '"'+value.replaceAll('"','""')+'"';
    }
    return '\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n');
  }
  function data(s,y){
    const name=(k,id)=>id?C.get(s,k,id).name:'';
    const club=r=>name('clubs',r.clubId), item=r=>name('items',r.itemId);
    const member=r=>name('members',r.memberId),show=r=>name('shows',r.showId);
    const yuan=n=>n==null?'':(n/100).toFixed(2),rate=n=>(n*100).toFixed(1)+'%';
    const balances=new Map(s.items.flatMap(i=>C.ledger(s,i.id).records.map(a=>[a.move.id,[a.available,a.out,a.repair]])));
    return {
      '总部汇总':[['年度','俱乐部','年度额度','在册会员','申请数','待审','已批准含结项','结项数','核准预算','执行费用','有效签到人次','现场参与率','最近年评分','计分签到人次','计分去重会员','计分参与率','待复核签到','最近年评单','评价依据'],
        ...s.clubs.map(c=>{
          const d=C.stats(s,y,c.id),r=s.reviews.find(r=>r.clubId===c.id&&r.year===String(y));
          return [y,c.name,yuan(c.limit),d.members,d.total,d.pending,d.approved,d.done,yuan(d.budget),yuan(d.spent),d.attendance,d.members?rate(d.rate):'',r?.score,
            d.eligibleAttendance,d.eligibleUnique,d.done?rate(d.eligibleRate):'',d.waiting,r?.id,C.reviewStatus(s,r)];
        })],
      '物资库存':[['编号','物资','位置','单位','可用','在借','在修'],
        ...s.items.map(i=>[i.id,i.name,i.loc,i.unit,i.available,C.sum(C.loans(s,i.id),'remaining'),C.sum(C.repairing(s,i.id),'qty')])],
      '出入库流水':[['单号','日期','物资','业务','数量','经办人','说明','当前未还数量','出库单','维修单','验收单','场次','物资编号','操作后可用','操作后在借','操作后在修'],
        ...s.moves.map(m=>[m.id,m.date,item(m),m.type,m.qty,m.owner,m.note,m.remaining,m.loanId,m.repairId,m.checkId,m.showId,m.itemId,...balances.get(m.id)])],
      '维修记录':[['维修单','报修日','物资','数量','报修人','故障','来源单号','状态','全部归还日','累计费用','末次归库说明','末次收货人','场次','待验收','待归库','已归库','验收单','归库流水'],
        ...s.repairs.map(r=>{
          const a=C.repairAccount(s,r);
          return [r.id,r.date,item(r),r.qty,r.owner,r.note,r.loanId,a.status,r.fixDate,a.accepted?yuan(a.cost):'',r.result,r.receiver,r.showId,
            a.pending,a.waiting,a.returned,a.checks.map(c=>c.id).join('、'),a.checks.flatMap(c=>c.moves.map(m=>m.id)).join('、')];
        })],
      '维修验收':[['验收单','维修单','出库单','场次','物资','日期','结论','本批数量','本批费用','验收人','说明','待归库','归库流水','依据'],
        ...s.repairs.flatMap(r=>C.repairAccount(s,r).checks.map(c=>[c.id,r.id,r.loanId,r.showId,item(r),c.date,c.result,c.qty,
          c.result==='通过'?yuan(c.cost):'',c.owner,c.note,c.left,c.moves.map(m=>m.id).join('、'),c.legacy?'旧版归库单':'分批验收']))],
      '演出记录':[['编号','演出','戏班','日期','时间','地点','累计登记收费','服务条数','收费笔数','评价条数','场均分','未结反馈数','未结反馈编号','回访次数','回访后未结','服务单','收费单','借单','维修单','未归借单','未清维修单'],
        ...s.shows.map(r=>{
          const a=C.showAccount(s,r.id),ids=list=>list.map(x=>x.id).join('、');
          return [r.id,r.name,r.troupe,r.date,r.time,r.place,a.charges.length?yuan(a.amount):'',a.services.length,a.charges.length,a.ratings.length,
            a.score?.toFixed(2),a.open.length,ids(a.open),a.visits.length,ids(a.follow),ids(a.services),ids(a.charges),ids(a.loans),ids(a.repairs),ids(a.out),ids(a.repairing)];
        })],
      '现场服务':[['编号','登记日','演出号','剧目','服务项目','经办','说明'],
        ...s.services.map(r=>[r.id,r.date,r.showId,show(r),r.name,r.owner,r.note])],
      '收费记录':[['编号','登记日','演出号','剧目','收费项目','单价','数量','金额','经办','服务单'],
        ...s.charges.map(r=>[r.id,r.date,r.showId,show(r),r.name,yuan(r.price),r.qty,yuan(r.amount),r.owner,r.serviceId])],
      '戏班评价':[['编号','登记日','演出号','剧目','戏班','会员编号','艺术','互动','履约','均分','评语'],
        ...s.ratings.map(r=>[r.id,r.date,r.showId,show(r),C.get(s,'shows',r.showId).troupe,C.get(s,'members',r.memberId).code,r.art,r.interact,r.punctual,C.ratingScore(r).toFixed(2),r.note])],
      '反馈工单':[['单号','日期','演出','会员编号','反馈','分类','风险关键词','状态','负责人','场次号','服务或收费单','最近回访结果','下次跟进'],
        ...s.tickets.map(t=>[t.id,t.date,show(t),C.get(s,'members',t.memberId).code,t.note,t.category,t.alerts.join('、'),t.status,t.owner,t.showId,t.sourceId,C.visitResult(C.lastVisit(t)),t.due])],
      '工单跟进':[['单号','日期','步骤','经办人','说明','操作后状态','场次号','服务或收费单','回访结论','下次跟进'],
        ...s.tickets.flatMap(t=>t.history.map(e=>[t.id,e.date,e.action,e.owner,e.note,e.status,t.showId,t.sourceId,C.visitResult(e),e.due]))],
      '俱乐部':[['编号','日期','名称','负责人','年度额度'],
        ...s.clubs.map(c=>[c.id,c.date,c.name,c.leader,yuan(c.limit)])],
      '会员与申请':[['申请单','日期','俱乐部','会员编号','姓名','状态','审核人','审核日','意见'],
        ...s.members.map(m=>[m.id,m.date,club(m),m.code,m.name,m.status,m.auditor,m.auditDate,m.reason])],
      '活动台账':[['单号','活动日','时间','地点','人数上限','俱乐部','活动','申请人','申请日','申请说明','预算','状态','审核人','审核日','意见','核准','签到数','已支出','结项人','结项日','总结','当前负责人','待复核签到','待核跨年单','结项签到凭据','结项支出凭据'],
        ...s.events.map(e=>[e.id,e.date,e.time,e.place,e.cap,club(e),e.name,e.owner,e.applied,e.note,yuan(e.budget),e.status,e.auditor,e.auditDate,e.reason,yuan(e.approved),e.signs.length,yuan(C.used(s,e.id)),e.closer,e.closed,e.summary,
          C.ownerOf(e),C.waitingSigns(e).length,e.changeRequest?.id,e.settlement?.signs.join('、'),e.settlement?.costs.join('、')])],
      '活动变更':[['活动单','俱乐部','变更号','日期','操作','原安排','拟改安排','原负责人','接手人','原核准','已支出','原签到数','经办','原因','跨年申请号','结论','原审核人','原审核日','原审核意见','新核准'],
        ...s.events.flatMap(e=>(e.changes||[]).map(c=>[e.id,club(e),c.id,c.date,c.action,C.scheduleLabel(c.from),c.to?C.scheduleLabel(c.to):'',c.organizer,c.successor,
          yuan(c.approved),yuan(c.spent),c.attendance,c.owner,c.note,c.requestId,c.result,c.originalAudit?.owner,c.originalAudit?.date,c.originalAudit?.note,yuan(c.newAmount)]))],
      '签到明细':[['活动单','俱乐部','活动','日期','会员编号','会员','有效凭据','经办','计入年评参与'],
        ...s.events.flatMap(e=>e.signs.map(x=>[e.id,club(e),e.name,x.date,C.get(s,'members',x.memberId).code,member(x),C.signId(e,x),x.owner,e.status==='已结项'?'是':'否']))],
      '签到变更':[['活动单','俱乐部','凭据','操作','登记日期','活动日期','会员编号','经办','说明','原凭据','来源'],
        ...s.events.flatMap(e=>C.signHistory(e).map(x=>[e.id,club(e),x.id,x.action,x.date,x.scheduled,C.get(s,'members',x.memberId).code,x.owner,x.note,x.source,x.legacy?'旧版签到':'现场记录']))],
      '执行费用':[['编号','登记日','活动单','活动','项目','金额','经办','说明'],
        ...s.costs.map(r=>[r.id,r.date,r.eventId,name('events',r.eventId),r.name,yuan(r.amount),r.owner,r.note])],
      '年度评价':[['编号','评价日','年度','俱乐部','参与率','结项率','核准预算','执行费用','人工评分','综合分','评价人','意见','参与样本','计分去重会员','当时在册','结项场次','批准场次','依据状态'],
        ...s.reviews.map(r=>[r.id,r.date,r.year,club(r),rate(r.metrics.rate),rate(r.completion),yuan(r.metrics.budget),yuan(r.metrics.spent),r.manual,r.score,r.owner,r.note,
          r.basis?'已结项有效签到':'旧版全部有效签到',r.metrics.unique,r.metrics.members,r.metrics.done,r.metrics.approved,C.reviewStatus(s,r)])],
      '年评依据':[['评价单','年度','俱乐部','活动单','活动日','当时状态','审核日','审核人','核准','执行','支出单','结项日','现场人次','待复核','计分签到凭据','计分会员编号','在册关系数'],
        ...s.reviews.flatMap(r=>r.basis?r.basis.events.map(e=>[r.id,r.year,club(r),e.id,e.date,e.status,e.auditDate,e.auditor,yuan(e.approved),yuan(e.spent),
          e.costs.join('、'),e.closed,e.attendance,e.waiting,e.signs.map(x=>x.id).join('、'),e.signs.map(x=>C.get(s,'members',x.memberId).code).join('、'),r.basis.roster.length]):
          [[r.id,r.year,club(r),'','','旧版仅有汇总','','','','','','','','','','',r.metrics.members]])],
      '操作记录':[['日期','操作','目标编号','经办人','状态'],
        ...s.logs.map(r=>[r.date,r.action,r.target,r.owner,r.state])]
    };
  }
  root.YLExport={csv,data};
})(globalThis,globalThis.YLCulture);
