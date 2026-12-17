import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../core.js';
import demo from '../demo.js';
import R from '../relief.js';
import P from '../planner.js';

const date=W.demoDate;
const scenario=()=>W.change(demo(),{type:'assign',id:101,pids:[22,23]});
const incident={id:103,pid:7};
const measures=x=>[x.gap,x.violations,x.disturbed.length,x.moves,x.dayGap];
const submit=(db,r,plan=r.best)=>({options:r.options,plan:plan.key,serial:db.serial,verified:true,ref:'合成复核'});
const reply={type:'reply',id:101,pid:23,role:'employee',verified:true,ref:'模拟接单'};

test('按缺席席位核对，不把其他班填满计作救回，检查撤回、转场及工时来源',()=>{
  const db=scenario(),copy=structuredClone(db);
  const r=R.compare(db,incident);
  assert.deepEqual(measures(r.baseline),[1,0,0,0,4]);
  assert.deepEqual(measures(r.best),[0,0,2,1,3]);
  assert.deepEqual(r.best.steps.map(x=>[x.id,x.pid,x.from]),[[103,23,101],[101,20,0]]);
  assert.deepEqual(r.best.disturbed,[23,20]);
  assert.equal(r.risks,3);
  assert.equal(r.best.steps[1].next,1950);
  assert.equal(r.best.steps[1].trip.gap,120);
  assert.equal(r.best.steps[1].trip.required,30);
  assert.deepEqual(db,copy);
  const park=R.compare(db,{id:104,pid:9});
  const removed=W.change(db,{type:'unassign',id:104,pid:9,reason:'absent',ref:'合成'});
  const day=P.compare(removed,date,104);
  assert.ok(day.replan.gap<W.daily(removed,date).gap);
  assert.equal(day.replan.rows.some(x=>x.id===104),false);
  assert.equal(park.best.gap,1);
});

test('顺序优先低工时，少打扰优先未排同事，主管可选顺序或仅留缺',()=>{
  const db=demo(),r=R.compare(db,{id:107,pid:17});
  assert.deepEqual(measures(r.baseline),[0,0,1,0,5]);
  assert.deepEqual(measures(r.best),[0,0,0,0,5]);
  assert.equal(r.baseline.steps[0].pid,5);
  assert.equal(r.best.steps[0].pid,26);
  for(const [opt,expected] of [[r.baseline,[18,5]],[r.best,[18,26]],[r.plans.at(-1),[18]]]){
    const done=R.apply(db,submit(db,r,opt));
    assert.deepEqual(W.getShift(done,107).people,expected);
    assert.equal(R.history(done,date)[0].cover.gap,opt.gap);
  }
});

test('只撤一个候选或只改暂排上限，恢复提示必须经单条件重算成立',()=>{
  const db=scenario();
  for(const exclude of [20,23]){
    const r=R.compare(db,{...incident,exclude});
    assert.deepEqual(measures(r.best),[1,0,0,0,4]);
    assert.equal(r.retry.field,'excluded');
    assert.deepEqual(r.retry.plan,R.compare(db,incident).best);
  }
  const capped=R.compare(db,{...incident,limit:0});
  assert.equal(capped.retry.value,1);
  assert.equal(R.compare(db,{...incident,limit:0,exclude:20}).retry,undefined);
  const hard=W.change(db,{type:'rules',rules:{...db.rules,limit:32}});
  const r=R.compare(hard,incident);
  assert.equal(r.best.gap,1);
  assert.equal(r.retry,undefined);
  assert.match(r.groups[1].checks.find(x=>x.pid===20).reasons.join(),/超过上限.*1950/);
  const budget=R.compare(db,incident,0);
  assert.equal(budget.limited,true);
  assert.match(R.blocker(budget),/搜索预算/);
  assert.throws(()=>R.compare(db,{...incident,limit:4}),/上限/);
});

test('原表、任何回执及撤回历史、暂存、实勤与人工复核锁定，缺席者的考勤同样受保护',()=>{
  const db=scenario(),r=R.compare(db,incident),cmd=submit(db,r);
  const locked=W.change(db,reply);
  const draft={type:'savePunch',shiftId:101,pid:23,segments:[{date,start:'08:00',end:''}],ref:'合成'};
  for(const d of [locked,W.change(db,{...reply,role:'manager'}),W.change(locked,{...reply,retract:true}),
    W.change(db,draft),W.change(db,{type:'work',shiftId:101,pid:23,date,start:'08:00',end:'14:00',rest:0,bank:0}),
    W.change(demo(),{type:'assign',id:101,pids:[22,23],reviewed:true})]){
    assert.ok(W.lockReason(d,W.getShift(d,101),23));
    assert.equal(R.compare(d,incident).best.gap,1);
    assert.throws(()=>R.apply(d,cmd),/变化/);
    assert.deepEqual(W.getShift(d,103).people,[7,8]);
  }
  assert.match(W.lockReason(db,W.getShift(db,101),3),/原表/);
  assert.throws(()=>R.compare(W.change(db,{...draft,pid:7,shiftId:103,segments:[{date,start:'09:00',end:''}]}),incident),/暂存/);
  assert.throws(()=>R.compare(W.change(db,{type:'work',shiftId:103,pid:7,date,start:'09:00',end:'15:00',rest:0,bank:0}),incident),/考勤/);
});

test('确认前原表不动，伪造链、未复核和无凭据均拒绝，交接随回执及后续改派变化',()=>{
  const db=scenario(),copy=structuredClone(db),r=R.compare(db,incident),cmd=submit(db,r);
  for(const edit of [{ref:' '},{verified:false},{plan:'103-20'},{options:{...incident,exclude:20}},{serial:0}]){
    assert.throws(()=>R.apply(db,{...cmd,...edit}));
  }
  let done=R.apply(db,cmd);
  assert.deepEqual(db,copy);
  assert.deepEqual(done.logs,db.logs);
  assert.deepEqual(W.ledger(done),W.ledger(db));
  assert.equal(W.exclusions(done).at(-1).pid,7);
  assert.equal(W.changesForDay(done,date).at(-1).pid,23);
  assert.equal(W.receipt(done,W.getShift(done,103),23).missing.length,3);
  const status=()=>R.follow(done,R.history(done,date)[0]).join(' ');
  assert.match(status(),/撤班待告知.*员工接单.*事前缺 1，登记时新增 0，当前仍缺 1/);
  done=W.change(done,{type:'notice',id:W.changesForDay(done,date).at(-1).id,verified:true,ref:'合成'});
  for(const role of ['employee','loan','manager']) done=W.change(done,{...reply,id:103,role});
  assert.match(status(),/撤班告知已核.*回执齐/);
  done=W.change(done,{type:'unassign',id:103,pid:23});
  done=W.change(done,{type:'assign',id:103,pids:[23]});
  assert.match(status(),/后续已变更/);
  done=W.change(done,{type:'restoreCandidate',id:R.history(done,date)[0].id,ref:'合成纠错'});
  assert.match(status(),/限制已解除/);
  assert.throws(()=>R.apply(done,cmd));
});

function queue(){
  const db=demo(),skills=['配餐打包','理货补货','分拣包装','游客接待'];
  db.logs=[];
  db.shifts=Object.keys(W.sites).map((site,i)=>({id:i+11,site,role:skills[i],date,start:'08:00',end:'12:00',count:1,people:[]}));
  db.people=Array.from({length:5},(_,i)=>({...db.people[i],id:i+1,skills:skills.slice(Math.max(0,i-1),i+1)}));
  return db.shifts.reduce((d,s,i)=>W.change(d,{type:'assign',id:s.id,pids:[i+1]}),db);
}
test('四个班逐次接力，限制撤两班无解，允许三班后完整回放',()=>{
  const db=queue(),opts={id:11,pid:1};
  const short=R.compare(db,{...opts,limit:2});
  assert.equal(short.best.gap,1);
  assert.equal(short.retry.value,3);
  const r=R.compare(db,opts);
  assert.deepEqual(measures(r.best),[0,0,3,3,0]);
  assert.deepEqual(R.apply(db,submit(db,r)).shifts.map(s=>s.people),[[2],[3],[4],[5]]);
  const changed=W.change(db,{...reply,id:13,pid:3});
  assert.equal(R.compare(changed,opts).best.gap,1);
});

test('跨日培训须覆盖次日，方向缓冲与已登记实勤晚走都能阻断直补',()=>{
  const db=queue(),o={id:11,pid:1};
  db.shifts=db.shifts.slice(0,2);
  db.people=db.people.slice(0,2);
  Object.assign(db.shifts[0],{start:'22:00',end:'02:00',overnight:true});
  Object.assign(db.shifts[1],{start:'19:00',end:'21:30'});
  for(const p of db.people) Object.assign(p,{start:'18:00',end:'04:00',overnight:true});
  const locked=W.change(db,{...reply,id:12,pid:2});
  assert.equal(R.compare(locked,o).best.gap,0);
  const late=W.change(locked,{type:'work',shiftId:12,pid:2,date,start:'19:00',end:'21:31',rest:0,bank:0});
  assert.match(R.compare(late,o).groups[0].checks[1].reasons.join(),/仅 29/);
  for(const [route,gap] of [['中央厨房 → 生鲜门店',0],['生鲜门店 → 中央厨房',1]]){
    const d=W.change(locked,{type:'rules',rules:{...db.rules,extra:{[route]:1}}});
    assert.equal(R.compare(d,o).best.gap,gap);
  }
  locked.people[1].expiry=date;
  assert.equal(R.compare(locked,o).best.gap,1);
  assert.match(R.compare(locked,o).groups[0].checks[1].reasons.join(),/须覆盖 2026-12-16/);
});
