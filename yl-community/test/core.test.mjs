import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../core.js';

const date = '2026-12-15', now = C.parse(date+' 10:30');
const empty = () => ({now, cases:[], shifts:[], orders:[], batch:0});
const request = {source:'日常巡查', type:'乱停车', area:'永和苑', spot:'东门', text:'门口乱停车', at:C.fmt(now)};
const assign = {action:'指派', team:'秩序一组', due:C.fmt(now+15), note:'请跟进'};
const fix = {action:'提交整改', note:'已处理'};
const archive = {action:'复查归档', note:'现场确认', confirm:true};
const shift = {post:C.posts[0], person:C.staff[0], day:date, start:'10:30', end:'11:00'};
const sign = {action:'签到',note:'完成交接'};
const verify = {action:'人工核实',result:'在岗已核实',note:'现场已确认',confirm:true};
const csv = (...rows) => C.csv([C.columns,...rows]);
const order = (id,age=30,node='处理中',at=40) => [id,C.fmt(now-at*60),'东门','照明',node,C.fmt(now-age*60),'灯具待修'];

test('示例可复现，三个场景的统计从明细计算',()=>{
  const db=C.seed();
  assert.deepEqual(C.stats(db.cases,db.now),{counts:[3,4,2,3],late:2,total:12});
  assert.equal(db.shifts.filter(x=>C.shiftInfo(x,db.now).alarm).length,2);
  const a=C.analyze(db);
  assert.equal(a.slow.node,'处理中');
  assert.equal(a.stuck.length,6);
  assert.equal(a.repeats.length,4);
  assert.deepEqual(C.seed(),db);
});

test('时间精确到分钟，拒绝日期溢出和格式错误',()=>{
  assert.equal(C.parse('2026-12-15T10:30'),now);
  assert.equal(C.fmt(now+1440),'2026-12-16 10:30');
  for(const s of ['2026-02-29 12:00','2026-12-15 24:00','10:00','2026/12/15 13:00']) assert.throws(()=>C.parse(s));
});

test('分类按关键词顺序建议，人工分类优先',()=>{
  assert.deepEqual(['纸箱堆物','墙上小广告','门前违停','陌生车辆','其他情况',''].map(C.suggest),[...C.categories,'']);
  const db=empty();
  assert.equal(C.report(db,{...request,type:'其他'}).type,'其他');
  for (const change of [{spot:'  '},{type:''},{area:'不存在'},{source:''},{at:C.fmt(now+1)},{text:'x'.repeat(121)}]) {
    assert.throws(()=>C.report(db,{...request,...change}));
  }
  assert.equal(db.cases.length,1);
});

test('指派、超时、提交、退回重设时限及人工归档形成完整记录',()=>{
  const db=empty(), x=C.report(db,request);
  C.change(db,x.id,assign);
  assert.equal(C.overdue(x,now+15),false);
  db.now+=16;
  assert.equal(C.overdue(x,db.now),true);
  C.change(db,x.id,fix);
  assert.equal(C.overdue(x,db.now),false);
  assert.equal(x.state,'待复查');
  C.change(db,x.id,{action:'退回整改',due:C.fmt(now+60),note:'仍有占道'});
  assert.equal(x.team,assign.team);
  assert.equal(x.due,now+60);
  C.change(db,x.id,fix);
  assert.throws(()=>C.change(db,x.id,{...archive,confirm:false}),/人工/);
  C.change(db,x.id,archive);
  assert.equal(x.state,'已归档');
  assert.deepEqual(x.log.map(l=>l.action),['日常巡查','指派','提交整改','退回整改','提交整改','复查归档']);
  assert.throws(()=>C.change(db,x.id,assign),/状态/);
});

test('跳过流程、过期时限、空说明和无效班组不得改变记录',()=>{
  const db=empty(), x=C.report(db,request);
  for(const f of [archive,fix,{...assign,team:'空'},{...assign,due:C.fmt(now)},{...assign,note:'  '}]) {
    assert.throws(()=>C.change(db,x.id,f));
  }
  assert.equal(x.log.length,1);
  assert.equal(x.due,null);
  assert.throws(()=>C.change(db,'XC-0012',assign),/不存在/);
});

test('排班拒绝点位或值岗员重叠，允许相邻班次',()=>{
  const db=empty();
  C.schedule(db,shift);
  assert.throws(()=>C.schedule(db,{...shift,person:C.staff[1]}),/点位/);
  assert.throws(()=>C.schedule(db,{...shift,post:C.posts[1]}),/值岗员/);
  assert.throws(()=>C.schedule(db,{...shift,end:'10:20'}),/结束时间/);
  assert.throws(()=>C.schedule(db,{...shift,day:'2026-12-14'}),/已结束/);
  C.schedule(db,{...shift,start:'11:00',end:'11:30'});
  assert.equal(db.shifts.length,2);
});

test('迟报边界和补签保留提醒，信息不足需再次人工核实',()=>{
  const db=empty(),x=C.schedule(db,shift);
  const info=()=>C.shiftInfo(x,db.now);
  db.now+=10;
  assert.equal(info().alarm,false);
  db.now++;
  assert.equal(info().alarm,true);
  C.duty(db,x.id,sign);
  assert.equal(info().state,'已签到');
  assert.equal(info().alarm,true);
  assert.throws(()=>C.duty(db,x.id,sign),/未签到/);
  assert.throws(()=>C.duty(db,x.id,{...verify,confirm:false}),/人工/);
  C.duty(db,x.id,{...verify,result:'信息不足'});
  assert.equal(info().alarm,true);
  C.duty(db,x.id,verify);
  assert.equal(info().alarm,false);
  assert.equal(info().late,true);
  assert.equal(x.log.length,3);
});

test('正常巡检不自动清除异常，核实也不替代签到或抑制后续迟报',()=>{
  const db=empty(),x=C.schedule(db,shift);
  const inspect={action:'巡检',note:'记录缺项',result:'需核实'};
  C.duty(db,x.id,inspect);
  C.duty(db,x.id,{...inspect,result:'现场正常'});
  assert.equal(C.shiftInfo(x,now).alarm,true);
  C.duty(db,x.id,verify);
  assert.equal(x.signed,null);
  db.now+=15;
  assert.equal(C.shiftInfo(x,db.now).alarm,true);
  C.duty(db,x.id,verify);
  C.duty(db,x.id,inspect);
  assert.equal(C.shiftInfo(x,db.now).alarm,true);
});

test('班前、班后禁止签到或巡检，班后仍可核实提醒',()=>{
  const db=empty(),x=C.schedule(db,{...shift,start:'10:55'});
  assert.throws(()=>C.duty(db,x.id,sign));
  assert.throws(()=>C.duty(db,x.id,verify));
  db.now=x.end;
  assert.equal(C.shiftInfo(x,db.now).alarm,true);
  assert.throws(()=>C.duty(db,x.id,sign));
  assert.throws(()=>C.duty(db,x.id,{action:'巡检',note:'检查',result:'需核实'}));
  C.duty(db,x.id,verify);
  assert.equal(C.shiftInfo(x,db.now).state,'已结束');
  assert.equal(C.shiftInfo(x,db.now).alarm,false);
});

test('CSV 支持 BOM、双引号、逗号、换行、空行并保留原文和物理行',()=>{
  const row=order('A');
  row[6]='灯,"北侧"\r\n待修';
  const file=csv(row,order('B')).replace('\r\n','\r\n\r\n');
  const db=empty();
  assert.equal(C.ingest(db,file,'测试.csv'),2);
  assert.equal(db.orders[0].line,3);
  assert.equal(db.orders[1].line,5);
  assert.equal(db.orders[0].text,'灯,"北侧"\n待修');
  assert.ok(db.orders[0].raw.includes('"灯,""北侧""\r\n待修"'));
  assert.equal(db.orders[0].batch,1);
  assert.equal(db.orders[0].name,'测试.csv');
});

test('表头、引号、节点、时间、缺列及重复编号错误均不得部分导入',()=>{
  const db=empty();
  C.ingest(db,csv(order('A')),'第一批');
  const mixed=csv(order('B'),order('A'),order('B'),order('C',2,'未知'),order('D',-1),order('E',50),['F']);
  const report=C.preview(db,mixed);
  assert.equal(report.valid.length,1);
  assert.equal(report.errors.length,6);
  assert.match(report.errors[0],/第 3 行.*重复/);
  for (const text of [mixed,'错表头\n1',csv(),csv()+'\n"缺尾引号',csv()+'\n"值"x','x'.repeat(512001)]) {
    assert.throws(()=>C.ingest(db,text,'坏数据'));
  }
  assert.equal(db.orders.length,1);
  assert.equal(db.batch,1);
});

test('节点积压按满 24 小时统计并以平均停留时间打破平局，已办结排除',()=>{
  const db=empty();
  C.ingest(db,csv(order('A',24),order('B',23),order('C',31,'待派单'),order('D',40,'已办结')),'工单');
  const a=C.analyze(db);
  assert.deepEqual(a.stuck.sort(),['A','C']);
  assert.equal(a.open.length,3);
  assert.equal(a.slow.node,'待派单');
  assert.equal(a.flow[2].avg,23.5*60);
  db.now+=60;
  assert.equal(C.analyze(db).slow.node,'处理中');
  assert.equal(C.analyze(empty()).slow,undefined);
});

test('重复问题按近 30 天的点位和类型分组，含边界和已办结记录',()=>{
  const db=empty();
  const other=order('D'); other[2]='西门';
  const type=order('E'); type[3]='排水';
  C.ingest(db,csv(order('A'),order('B',45,'已办结',720),order('C',50,'处理中',721),other,type),'工单');
  assert.deepEqual(C.analyze(db).repeats,[{point:'东门',type:'照明',ids:['A','B']}]);
  db.now++;
  assert.equal(C.analyze(db).repeats.length,0);
});

test('导出保留中文及逗号引号并处理常见表格公式前缀',()=>{
  const raw=C.csv([['=SUM(1,2)','@a',' +2','-1','\tx','a"b','小区,东门']]);
  assert.ok(raw.startsWith('\uFEFF'));
  assert.deepEqual(C.readCSV(raw)[0].cells,["'=SUM(1,2)","'@a","' +2","'-1","'\tx",'a"b','小区,东门']);
});

test('正常巡查须人工确认且不生成整改任务，现场上报不能跳过处置',()=>{
  const db=empty(), f={...request,text:'通道正常',type:C.normal};
  assert.throws(()=>C.report(db,f),/确认/);
  assert.throws(()=>C.report(db,{...f,source:'现场上报',confirm:true}),/日常巡查/);
  const x=C.report(db,{...f,confirm:true});
  assert.deepEqual(C.stats(db.cases,now),{counts:[0,0,0,1],late:0,total:1});
  assert.equal(x.team,'');
  assert.throws(()=>C.change(db,x.id,assign),/状态/);
});
