import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../core.js';
import demo from '../demo.js';
import P from '../planner.js';
import credits from './credits.cjs';

const date='2026-12-16', tomorrow='2026-12-17',pid=22;
const demand={type:'demand',date,site:'中央厨房',role:'配餐打包',start:'22:00',end:'04:00',overnight:true,count:1};
const work={type:'work',pid,shiftId:101,date,start:'22:00',end:'04:00',overnight:true,rest:5,bank:10,nextRest:10,nextBank:50};
const assign={type:'assign',id:101,pids:[pid]};
const post=(db,...cmds)=>cmds.reduce(W.change,db);

test('撤销原出勤时跨期兑付从 23 调为 24 元，留痕只计入实际兑付日且不重复',()=>{
  const db=credits(), first=db.logs[0].id, second=db.logs[1].id;
  const x=W.change(db,{type:'undo',id:first});
  const a=W.statement(x,pid,W.periodOf(x,tomorrow));
  assert.deepEqual([a.cents,a.paid,a.leave,a.balance],[2400,60,60,0]);
  assert.equal(a.reallocations.length,1);
  const change=a.reallocations[0];
  assert.equal(change.before[0].source,first);
  assert.equal(change.before[0].cents,2300);
  assert.equal(change.after[0].source,second);
  assert.equal(change.after[0].cents,2400);
  assert.deepEqual(W.statement(x,pid,W.periodOf(x,date)).reallocations,[]);
  assert.equal(W.ledger(db).at(-1).cents,2300);
  assert.throws(()=>W.change(x,{type:'undo',id:second}),/不足/);
});
test('部分更正保留两项原价，后续恢复时留下反向变化，未改兑付不重复记变动',()=>{
  const db=credits(), first=db.logs[0].id;
  const correct={type:'correct',id:first,start:'08:00',end:'12:00',rest:0,bank:30,ref:'模拟复核'};
  let x=W.change(db,correct);
  assert.deepEqual(x.reallocations[0].after.map(r=>r.cents),[1150,1200]);
  x=W.change(x,{...correct,rest:15});
  assert.equal(x.reallocations.length,1);
  x=W.change(x,{...correct,bank:60});
  assert.equal(x.reallocations.length,2);
  const statement=W.statement(x,pid,W.periodOf(x,tomorrow));
  assert.deepEqual([statement.rows.length,statement.cents,statement.actual],[1,2300,0]);
});
const sum=(db,day)=>W.summary(db,pid,W.periodOf(db,day));
function night(patch={}) {
  const db=demo();
  db.people=[{...W.getPerson(db,pid),start:'20:00',end:'09:00',overnight:true}];
  db.shifts=[];db.logs=[];db.serial=100;
  return W.change(db,{...demand,...patch});
}
test('跨周期净出勤替代计划，分天扣休与转休，重复登记、越界、透支均回滚',()=>{
  const db=W.change(night(),assign);
  assert.deepEqual([sum(db,date).planned,sum(db,tomorrow).planned],[120,240]);
  for(const patch of [{nextRest:240},{nextBank:231},{bank:116},{rest:120},{nextBank:undefined},{overnight:false}])
    assert.throws(()=>W.change(db,{...work,...patch}));
  let x=W.change(db,work);
  assert.throws(()=>W.change(x,work),/重复/);
  assert.deepEqual([sum(x,date),sum(x,tomorrow)].map(a=>[a.actual,a.planned,a.balance]),[[115,0,10],[230,0,60]]);
  const leave={type:'leave',pid,date:tomorrow,start:'04:00',end:'05:00'};
  assert.throws(()=>W.change(x,{...leave,start:'03:59'}),/冲突/);
  x=W.change(x,leave);
  const ledger=W.ledger(x);
  assert.deepEqual(ledger.map(r=>[r.date,r.sourceDate,r.actual,r.paid,r.cents]),
    [[date,date,115,105,4200],[tomorrow,tomorrow,230,180,7200],[tomorrow,date,0,10,400],[tomorrow,tomorrow,0,50,2000]]);
  assert.equal(sum(x,tomorrow).balance,0);
  const old=x.logs[0],snapshot=JSON.stringify(x);
  const correct={...work,type:'correct',id:old.id,ref:'模拟改正',nextRest:15};
  assert.throws(()=>W.change(x,{...correct,nextBank:48}),/余额不足/);
  assert.equal(JSON.stringify(x),snapshot);
  x=W.change(x,{type:'rules',rules:{...x.rules,rates:{...x.rules.rates,配餐打包:55}}});
  const y=W.change(x,correct);
  assert.equal(y.logs.length,2);
  assert.deepEqual([sum(y,date).actual,sum(y,tomorrow).actual,sum(y,tomorrow).planned],[115,225,0]);
  assert.deepEqual(W.ledger(y).map(r=>r.rate),[24,24,24,24]);
  assert.equal(y.revisions[0].before.id,y.revisions[0].after.id);
  assert.throws(()=>W.change(y,{type:'undo',id:old.id}),/余额不足/);
  const z=post(y,{type:'undo',id:x.logs[1].id},{type:'undo',id:old.id});
  assert.deepEqual([sum(z,date).total,sum(z,tomorrow).total],[120,240]);
});
test('跨期夜班次日才到岗，登记和更正均以实际到岗日归集，撤销恢复双边计划',()=>{
  const base=W.change(night(),assign);
  const late={type:'work',pid,shiftId:101,start:'00:10',end:'04:00',rest:0,bank:0,date:tomorrow};
  assert.throws(()=>W.change(base,{...late,date}),/到岗日期/);
  assert.throws(()=>W.change(base,{...late,start:'04:01',end:'07:00'}),/没有交集/);
  const direct=W.change(base,late);
  const first=W.change(base,work);
  const corrected=W.change(first,{...late,type:'correct',id:first.serial,ref:'次日才到'});
  for(const x of [direct,corrected]){
    assert.deepEqual([date,tomorrow].map(d=>[sum(x,d).actual,sum(x,d).planned]),[[0,0],[230,0]]);
    assert.equal(W.ledger(x).length,1);
    assert.equal(W.ledger(x)[0].date,tomorrow);
    assert.equal(W.ledger(x)[0].cents,9200);
    const back=W.change(x,{type:'undo',id:x.logs[0].id});
    assert.deepEqual([date,tomorrow].map(d=>sum(back,d).planned),[120,240]);
  }
});
test('夜班校验两日资格，午夜恰好结束仅验首日；前夜占用与转场不过午夜清零',()=>{
  const d=night();d.people[0].expiry=date;
  assert.throws(()=>W.change(d,assign),/过期/);
  const midnight=night({end:'00:00'});midnight.people[0].expiry=date;
  const x=W.change(midnight,assign);
  assert.equal(W.parts(x.shifts[0]).length,1);
  assert.equal(sum(x,tomorrow).planned,0);
  const base=W.change(night(),assign);
  for(const start of ['03:45','04:29','04:30']){
    const s={...demand,date:tomorrow,overnight:false,role:'理货补货',site:'生鲜门店',start,end:'06:00'};
    const y=W.change(base,s);
    const apply=()=>W.change(y,{...assign,id:y.serial});
    if(start==='04:30') assert.doesNotThrow(apply);
    else assert.throws(apply,start==='03:45'?/时段冲突/:/转场不足/);
  }
  assert.throws(()=>W.change(base,{type:'availability',pid,start:'06:00',end:'23:00'}),/未覆盖/);
  assert.equal(W.daily(base,date).bins[23].assigned,1);
});
test('夜班只在第二周期触及上限也要拦截，跨日调休分日扣减',()=>{
  const db=night();
  db.rules.limit=3;
  assert.equal(P.compare(db,date,101).global.gap,1);
  assert.throws(()=>W.change(db,{...assign,reviewed:true}),/超过周期/);
  db.rules.limit=4;
  assert.throws(()=>W.change(db,assign),/复核/);
  const x=post(db,{...assign,reviewed:true},work,{type:'leave',pid,date:tomorrow,start:'23:30',end:'00:30',overnight:true});
  assert.deepEqual(W.ledger(x).filter(r=>r.kind==='leave').map(r=>r.paid),[10,20,30]);
  assert.equal(sum(x,tomorrow).balance,0);
});
test('单日算例 360 − 15 − 60，连改两次不叠加、不改变原价',()=>{
  const day=night({start:'20:00',end:'02:00'});
  const db=demo();
  const a={...work,date:W.demoDate,start:'08:00',end:'14:00',overnight:false,rest:15,bank:60,nextRest:0,nextBank:0};
  let x=post(db,assign,a);
  const id=x.serial;
  for(const rest of [20,15]) x=W.change(x,{...a,type:'correct',ref:'复核',id,rest});
  const rows=W.ledger(x).filter(r=>r.id===id);
  assert.deepEqual(rows.map(r=>[r.actual,r.paid,r.cents]),[[345,285,11400]]);
  assert.equal(sum(x,W.demoDate).actual,675);
  assert.equal(sum(x,W.demoDate).planned,0);
  assert.equal(W.duration(day.shifts[0]),360);
});

test('员工对账复算 4.75 小时和累计 264.50 元，待考勤不计薪，来源与余额一致',()=>{
  let db=W.change(demo(),assign);
  const span=W.periodOf(db,W.demoDate);
  const before=W.statement(db,pid,span);
  assert.deepEqual([before.planned,before.actual,before.paid,before.cents],[360,330,330,12650]);
  db=post(db,{type:'work',pid,shiftId:101,date:W.demoDate,start:'08:00',end:'14:00',rest:15,bank:60},
    {type:'leave',pid,date:W.demoDate,start:'18:00',end:'19:00'});
  const a=W.statement(db,pid,span);
  assert.deepEqual([a.opening,a.actual,a.planned,a.banked,a.leave,a.balance,a.paid,a.cents],[0,675,0,60,60,0,675,26450]);
  assert.equal(a.rows.at(-1).source,a.rows[1].id);
  assert.equal(a.rows[1].paid/60,4.75);
  assert.equal(a.history.length,0);
});
test('对账单期初按前期结转，跨班调休与更正可追原号',()=>{
  let db=post(night(),assign,work);
  db=post(db,{...work,type:'correct',id:db.serial,ref:'夜班核实',nextRest:15},
    {type:'leave',pid,date:tomorrow,start:'07:00',end:'08:00'});
  const a=W.statement(db,pid,W.periodOf(db,tomorrow));
  assert.deepEqual([a.opening,a.banked,a.leave,a.balance,a.actual,a.paid,a.cents],[10,50,60,0,225,235,9400]);
  assert.equal(a.history.length,1);
  assert.equal(a.history[0].before.nextRest,10);
  assert.equal(a.history[0].after.nextRest,15);
});
