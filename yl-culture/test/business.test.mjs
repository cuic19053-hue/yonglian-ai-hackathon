import test from 'node:test';
import assert from 'node:assert/strict';
import '../core.js';
import '../export.js';
const C=globalThis.YLCulture;
const X=globalThis.YLExport;
const date='2026-12-15';
const staff={owner:'模拟经办',note:'演示记录'};
const pass={...staff,result:'通过'};
function setup(initial=C.empty()){
  let state=initial;
  return {get s(){return state},run(op,p,day=date){
    const result=C.transact(state,op,p,day);
    state=result.next;
    return result.row.id;
  }};
}
function clubSetup(){
  const app=setup(), {run}=app;
  const clubId=run('club',{name:'演示社团',owner:'甲',limit:'100.05'});
  const memberId=run('member',{name:'模拟会员',code:'M1',clubId});
  run('admit',{...pass,id:memberId});
  const event={clubId,date,time:'10:00',name:'体验课',place:'展馆',cap:2,budget:'150',...staff};
  const id=run('event',event);
  return {app,clubId,memberId,id,event};
}
test('合成示例随本地日历跨年，汇总来自明细',()=>{
  for(const d of [date,'2026-01-01','2028-02-29','2026-12-31']){
    const s=C.seed(d);
    assert.equal(C.pending(s).length,9);
    assert.equal(C.active(s).length,16);
    assert.equal(C.sum(s.items,'available'),174);
    assert.equal(C.validate(s),s);
  }
  const s=C.seed(date),a=C.stats(s,'2026');
  assert.equal(a.total,8);
  assert.equal(a.approved,6);
  assert.equal(a.done,4);
  assert.equal(a.attendance,13);
  assert.equal(a.unique,12);
  assert.equal(a.spent,C.sum(s.costs,'amount'));
  assert.equal(a.budget,s.clubs.reduce((n,c)=>n+C.stats(s,2026,c.id).budget,0));
});
test('借用、部分归还、从借用单报修和验收归还保持库存守恒',()=>{
  const a=setup(),{run}=a;
  const itemId=run('item',{name:'话筒',unit:'支',loc:'设备间'});
  const p={itemId,...staff,qty:4};
  run('stock',{...p,type:'入库'});
  const loanId=run('stock',{...p,qty:3,type:'出库'});
  run('stock',{...p,qty:1,type:'归还',loanId});
  const id=run('repair',{...p,qty:2,loanId});
  assert.equal(a.s.items[0].available,2);
  assert.equal(C.loans(a.s,itemId).length,0);
  assert.equal(C.repairing(a.s,itemId)[0].qty,2);
  run('fix',{id,amount:'1.05',...staff});
  assert.equal(a.s.items[0].available,4);
  assert.equal(a.s.repairs[0].cost,105);
  assert.throws(()=>run('fix',{id,...staff,amount:0}),/已归还/);
  assert.throws(()=>run('stock',{...p,type:'归还',loanId}),/未还数/);
});
test('异常出库、超量报修、错单、空白说明均不写入',()=>{
  const a=setup(C.seed(date)),{run}=a;
  const s=a.s, before=JSON.stringify(s), itemId=s.items[0].id;
  const p={...staff,itemId,qty:999};
  assert.throws(()=>run('stock',{...p,type:'出库'}),/可用库存不足/);
  assert.throws(()=>run('repair',p),/可用库存不足/);
  assert.throws(()=>run('repair',{...p,qty:1,loanId:s.moves.find(r=>r.remaining).id}),/不匹配/);
  assert.throws(()=>run('stock',{...p,type:'入库',note:'  '}),/请填写/);
  assert.throws(()=>run('stock',{...p,type:'入库',qty:0.5}),/正整数/);
  assert.equal(JSON.stringify(a.s),before);
});
test('日期、金额、单价与数量严格校验，收费和服务分开',()=>{
  const a=setup(C.seed(date)),{run}=a;
  for(const invalid of ['','1e3','-1','0.001','0','NaN'])assert.throws(()=>C.money(invalid));
  assert.equal(C.money('0',true),0);
  const p={name:'茶座',place:'西厅',troupe:'测试团',date,time:'17:00'};
  assert.throws(()=>run('show',{...p,date:'2026-02-30'}),/有效日期/);
  const showId=run('show',p);
  assert.throws(()=>run('show',p),/已有演出/);
  run('service',{showId,name:'引导',...staff});
  run('charge',{showId,name:'茶座',price:'0.29',qty:3,...staff});
  assert.equal(a.s.charges[0].amount,87);
  assert.equal(a.s.services[0].name,'引导');
  const rating={showId,memberId:C.active(a.s)[0].id,art:3,interact:4,punctual:5,...staff};
  assert.throws(()=>run('rating',{...rating,art:6}),/正整数/);
  assert.throws(()=>run('rating',rating,'2026-12-14'),/演出当日/);
  run('rating',rating);
  assert.equal(C.ratingScore(a.s.ratings[0]),4);
  assert.throws(()=>run('rating',rating),/已评价/);
});
test('反馈关键词建议、人工改类、优先跟进、回访重开和办结',()=>{
  const a=setup(C.seed(date)),{run}=a;
  const note='音响设备有杂音，存在安全隐患';
  assert.equal(C.classify(note).category,'设施设备');
  assert.equal(C.classify('再来').category,'其他');
  const id=run('ticket',{memberId:C.active(a.s)[0].id,note,category:'现场服务'});
  assert.equal(a.s.tickets[0].category,'现场服务');
  assert.equal(C.pending(a.s)[0].id,id);
  assert.equal(C.analysis(a.s,2026).urgent,1);
  assert.throws(()=>run('reply',{id,...staff}),/状态/);
  run('assign',{id,...staff});
  run('reply',{id,...staff});
  run('visit',{id,...staff,result:'需跟进'});
  assert.equal(a.s.tickets[0].status,'处理中');
  run('reply',{id,...staff});
  run('visit',{id,...staff,result:'已解决'});
  assert.equal(a.s.tickets[0].history.length,5);
  assert.equal(C.analysis(a.s,2026).urgent,0);
  assert.equal(C.analysis(a.s,2026).closed,4);
  assert.throws(()=>run('visit',{id,...staff,result:'已解决'}),/状态/);
});
test('入会防重复，驳回后可再申请，未审及其他俱乐部会员不可签到',()=>{
  const {app,clubId,id}=clubSetup(),{run}=app;
  const p={clubId,code:'M2',name:'乙'};
  const m=run('member',p);
  assert.throws(()=>run('member',{...p,code:'m2'}),/已在/);
  run('admit',{...staff,id:m,result:'驳回'});
  assert.throws(()=>run('admit',{...pass,id:m}),/已处理/);
  const memberId=run('member',p);
  run('audit',{...pass,id,amount:100});
  assert.throws(()=>run('check',{id,memberId}),/入会审核/);
  const other=run('club',{name:'测试二社',owner:'乙',limit:10});
  const outsider=run('member',{...p,clubId:other});
  run('admit',{...pass,id:outsider});
  assert.throws(()=>run('check',{id,memberId:outsider}),/仅限/);
});
test('审核校验申请金额、年度总额、驳回和重复操作',()=>{
  const {app,id,event}=clubSetup(),{run}=app;
  assert.throws(()=>run('event',event),/地点已有/);
  assert.throws(()=>run('cost',{id,name:'材料',amount:1,...staff}),/已批准/);
  assert.throws(()=>run('audit',{id,...pass,amount:151}),/申请金额/);
  assert.throws(()=>run('audit',{id,...pass,amount:101}),/年度余额/);
  run('audit',{id,...pass,amount:'100.05'});
  assert.throws(()=>run('audit',{id,...pass,amount:1}),/已处理/);
  const second=run('event',{...event,time:'11:00'});
  assert.throws(()=>run('audit',{id:second,...pass,amount:'0.01'}),/年度余额/);
  run('audit',{id:second,...staff,result:'驳回'});
  assert.equal(C.stats(app.s,2026).approved,1);
  const next=run('event',{...event,date:'2027-01-01'});
  run('audit',{id:next,...pass,amount:100});
  assert.equal(C.stats(app.s,2027).budget,10000);
});
test('签到去重、容量限制、发生费用、锁定结项、年评快照',()=>{
  const {app,id,memberId,clubId,event}=clubSetup(),{run}=app;
  const review={clubId,manual:5,year:'2026',...staff};
  assert.throws(()=>run('review',review),/至少一项/);
  run('audit',{...pass,id,amount:'100.05'});
  assert.throws(()=>run('close',{...staff,id}),/至少一人/);
  assert.throws(()=>run('check',{id,memberId},'2026-12-13'),/活动当天/);
  run('check',{id,memberId});
  assert.throws(()=>run('check',{id,memberId}),/重复/);
  const cost={...staff,id,name:'茶歇',amount:'80.05'};
  run('cost',cost);
  assert.throws(()=>run('cost',{...cost,amount:'20.01'}),/核准余额/);
  run('cost',{...cost,amount:20});
  run('close',{...staff,id});
  assert.throws(()=>run('cost',cost),/未结项/);
  run('review',review);
  assert.equal(app.s.reviews[0].score,100);
  const m=run('member',{clubId,name:'乙',code:'M2'});
  run('admit',{...pass,id:m});
  const second=run('event',{...event,time:'15:00',budget:0,cap:1});
  run('audit',{...pass,id:second,amount:0});
  run('check',{id:second,memberId});
  assert.throws(()=>run('check',{id:second,memberId:m}),/上限/);
  run('review',review);
  assert.deepEqual(app.s.reviews.map(r=>r.score),[65,100]);
});
test('导出包含业务明细，正确处理逗号、换行、双引号、公式前缀',()=>{
  const data=X.data(C.seed(date),'2026');
  for(const k of ['物资库存','出入库流水','维修记录','维修验收','演出记录','现场服务','收费记录','戏班评价','反馈工单','工单跟进',
    '俱乐部','会员与申请','活动台账','签到明细','执行费用','年度评价','操作记录','总部汇总']) assert.ok(data[k],k);
  assert.equal(data['签到明细'].length,14);
  assert.equal(data['总部汇总'].length,5);
  for(const rows of Object.values(data)){
    assert.ok(rows.every(r=>r.length===rows[0].length));
    assert.ok(X.csv(rows).startsWith('\uFEFF'));
  }
  const file=X.csv([['=1+1','a,"b"\n','  +7']]);
  assert.ok(file.includes("'=1+1"));
  assert.ok(file.includes('a,""b""\n'));
  assert.ok(file.includes("'  +7"));
});
test('同一会员加入不同俱乐部后，仍然每场演出只计一次评价',()=>{
  const a=setup(C.seed(date)),{run}=a;
  const r=a.s.ratings[0], person=C.get(a.s,'members',r.memberId);
  const clubId=a.s.clubs.find(c=>c.id!==person.clubId).id;
  const other=run('member',{clubId,name:person.name,code:person.code});
  run('admit',{...pass,id:other});
  assert.throws(()=>run('rating',{...r,memberId:other}),/已评价/);
});
