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
    return {
      '总部汇总':[['年度','俱乐部','年度额度','在册会员','申请数','待审','已批准含结项','结项数','核准预算','执行费用','签到人次','参与率','最近年评分'],
        ...s.clubs.map(c=>{
          const d=C.stats(s,y,c.id);
          return [y,c.name,yuan(c.limit),d.members,d.total,d.pending,d.approved,d.done,yuan(d.budget),yuan(d.spent),d.attendance,rate(d.rate),s.reviews.find(r=>r.clubId===c.id&&r.year===y)?.score];
        })],
      '物资库存':[['编号','物资','位置','单位','可用','在借','在修'],
        ...s.items.map(i=>[i.id,i.name,i.loc,i.unit,i.available,C.sum(C.loans(s,i.id),'remaining'),C.sum(C.repairing(s,i.id),'qty')])],
      '出入库流水':[['单号','日期','物资','业务','数量','经办人','说明','未还数量','出库单','维修单'],
        ...s.moves.map(m=>[m.id,m.date,item(m),m.type,m.qty,m.owner,m.note,m.remaining,m.loanId,m.repairId])],
      '维修记录':[['维修单','报修日','物资','数量','报修人','故障','来源单号','状态','归还日','费用','结果','验收人'],
        ...s.repairs.map(r=>[r.id,r.date,item(r),r.qty,r.owner,r.note,r.loanId,r.fixed?'已归还':'维修中',r.fixDate,yuan(r.cost),r.result,r.receiver])],
      '演出记录':[['编号','演出','戏班','日期','时间','地点','累计收费'],
        ...s.shows.map(r=>[r.id,r.name,r.troupe,r.date,r.time,r.place,yuan(C.sum(s.charges.filter(x=>x.showId===r.id),'amount'))])],
      '现场服务':[['编号','登记日','演出号','剧目','服务项目','经办','说明'],
        ...s.services.map(r=>[r.id,r.date,r.showId,show(r),r.name,r.owner,r.note])],
      '收费记录':[['编号','登记日','演出号','剧目','收费项目','单价','数量','金额','经办'],
        ...s.charges.map(r=>[r.id,r.date,r.showId,show(r),r.name,yuan(r.price),r.qty,yuan(r.amount),r.owner])],
      '戏班评价':[['编号','登记日','演出号','剧目','戏班','会员','艺术','互动','履约','均分','评语'],
        ...s.ratings.map(r=>[r.id,r.date,r.showId,show(r),C.get(s,'shows',r.showId).troupe,member(r),r.art,r.interact,r.punctual,C.ratingScore(r).toFixed(2),r.note])],
      '反馈工单':[['单号','日期','演出','会员','反馈','分类','风险关键词','状态','负责人'],
        ...s.tickets.map(t=>[t.id,t.date,show(t),member(t),t.note,t.category,t.alerts.join('、'),t.status,t.owner])],
      '工单跟进':[['单号','日期','步骤','经办人','说明','操作后状态'],
        ...s.tickets.flatMap(t=>t.history.map(e=>[t.id,e.date,e.action,e.owner,e.note,e.status]))],
      '俱乐部':[['编号','日期','名称','负责人','年度额度'],
        ...s.clubs.map(c=>[c.id,c.date,c.name,c.leader,yuan(c.limit)])],
      '会员与申请':[['申请单','日期','俱乐部','会员编号','姓名','状态','审核人','审核日','意见'],
        ...s.members.map(m=>[m.id,m.date,club(m),m.code,m.name,m.status,m.auditor,m.auditDate,m.reason])],
      '活动台账':[['单号','活动日','时间','地点','人数上限','俱乐部','活动','申请人','申请日','申请说明','预算','状态','审核人','审核日','意见','核准','签到数','已支出','结项人','结项日','总结'],
        ...s.events.map(e=>[e.id,e.date,e.time,e.place,e.cap,club(e),e.name,e.owner,e.applied,e.note,yuan(e.budget),e.status,e.auditor,e.auditDate,e.reason,yuan(e.approved),e.signs.length,yuan(C.used(s,e.id)),e.closer,e.closed,e.summary])],
      '签到明细':[['活动单','俱乐部','活动','日期','会员编号','会员'],
        ...s.events.flatMap(e=>e.signs.map(x=>[e.id,club(e),e.name,x.date,C.get(s,'members',x.memberId).code,member(x)]))],
      '执行费用':[['编号','登记日','活动单','活动','项目','金额','经办','说明'],
        ...s.costs.map(r=>[r.id,r.date,r.eventId,name('events',r.eventId),r.name,yuan(r.amount),r.owner,r.note])],
      '年度评价':[['编号','评价日','年度','俱乐部','参与率','结项率','核准预算','执行费用','人工评分','综合分','评价人','意见'],
        ...s.reviews.map(r=>[r.id,r.date,r.year,club(r),rate(r.metrics.rate),rate(r.completion),yuan(r.metrics.budget),yuan(r.metrics.spent),r.manual,r.score,r.owner,r.note])],
      '操作记录':[['日期','操作','目标编号','经办人','状态'],
        ...s.logs.map(r=>[r.date,r.action,r.target,r.owner,r.state])]
    };
  }
  root.YLExport={csv,data};
})(globalThis,globalThis.YLCulture);
