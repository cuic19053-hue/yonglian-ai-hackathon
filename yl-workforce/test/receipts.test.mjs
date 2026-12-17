import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../core.js';
import P from '../planner.js';
import demo from '../demo.js';
const date=W.demoDate;
const book={type:'assign',id:101,pids:[22]};
const reply={type:'reply',id:101,pid:22,role:'employee',verified:true,ref:'模拟-001'};
const withdraw={type:'unassign',id:101,pid:22,reason:'absent',ref:'模拟-002'};
const check=db=>W.receipt(db,W.getShift(db,101),22);
test('员工、借出方、主管的记录独立，撤回错误回复不改排班',()=>{
  const old=demo();
  assert.equal(W.receipt(old,old.shifts[0],3).status,'原表未核');
  let db=W.change(old,book);
  assert.deepEqual(check(db).missing,['employee','loan','manager']);
  for(const patch of [{verified:false},{ref:'  '},{role:'owner'}]) assert.throws(()=>W.change(db,{...reply,...patch}));
  for(const role of ['loan','employee','manager']) db=W.change(db,{...reply,role});
  assert.equal(check(db).status,'回执齐');
  assert.throws(()=>W.change(db,reply),/变更/);
  db=W.change(db,{...reply,retract:true});
  assert.deepEqual(check(db).missing,['employee']);
  assert.equal(W.daily(db,date).gap,4);
  assert.equal(db.logs.length,old.logs.length);
  assert.throws(()=>W.change(db,{...reply,pid:1,role:'loan'}),/无需/);
});
test('临时无法到岗限制重叠班，不误伤非重叠班，恢复后不自动回填或继承回执',()=>{
  let db=[book,reply,withdraw].reduce(W.change,demo());
  assert.throws(()=>W.change(db,book),/无法到岗/);
  assert.equal(W.daily(db,date).gap,5);
  assert.equal(P.compare(db,date,101).global.rows.some(r=>r.pid===22),false);
  const p=W.getPerson(db,22);
  const other={...db.shifts[0],id:500,site:'生鲜门店',role:'理货补货',people:[]};
  assert.ok(W.issues(db,p,other).some(r=>r.includes('无法到岗')));
  assert.deepEqual(W.issues(db,p,{...other,start:'14:00',end:'15:00'}),[]);
  const restore={type:'restoreCandidate',id:db.serial,ref:'改正'};
  db=W.change(db,restore);
  assert.equal(W.daily(db,date).gap,5);
  assert.throws(()=>W.change(db,restore));
  assert.equal(check(W.change(db,book)).missing.length,3);
});
test('借出方拒绝只影响跨点，拒单仅限该班，排班调整不产生限制',()=>{
  for(const reason of ['denied','decline','mistake']){
    const db=[book,{...withdraw,reason}].reduce(W.change,demo());
    const p=W.getPerson(db,22), s=db.shifts[0];
    assert.deepEqual(W.issues(db,p,{...s,id:500,site:p.site,role:'理货补货'}),[]);
    assert.equal(!!W.issues(db,p,s).length,reason!=='mistake');
    assert.equal(!!W.issues(db,p,{...s,id:501}).length,reason==='denied');
  }
});
test('撤回一个原班次后，同一批缺口逐班与全日复算，不再把撤出者排回',()=>{
  const x=W.change(demo(),{...withdraw,pid:1});
  const {local,global}=P.compare(x,date,101);
  assert.equal(global.gap,1);
  assert.equal(local.gap,1);
  assert.equal(global.moved,0);
  assert.equal(global.conflicts,0);
  assert.ok(!global.rows.some(r=>r.pid===1));
});

test('允许撤回无回复暂排后可挽回配送，已回复或已考勤的安排不可动，批量回滚',()=>{
  const db=[{...book,pids:[22,23]},{...withdraw,id:102,pid:4}].reduce(W.change,demo());
  const {local,global,replan}=P.compare(db,date,102);
  assert.deepEqual([local,global,replan].map(p=>[p.gap,p.cross,p.moved,p.conflicts]),[[1,1,0,0],[1,1,0,0],[0,3,0,0]]);
  assert.deepEqual(replan.drops,[{id:101,pid:23}]);
  const cmd={type:'applyPlan',date,rows:replan.rows,drops:replan.drops,reviewMoves:true};
  assert.throws(()=>W.change(db,{...cmd,reviewMoves:false}),/复核暂排/);
  const done=W.change(db,cmd);
  assert.equal(W.daily(done,date).gap,0);
  assert.ok(W.getShift(done,103).people.includes(23));
  assert.equal(W.getShift(done,101).people.includes(23),false);
  const locked=W.change(db,{...reply,pid:23});
  assert.equal(P.compare(locked,date,102).replan,undefined);
  assert.throws(()=>W.change(locked,cmd),/锁定/);
  assert.equal(W.daily(locked,date).gap,4);
  const arrived=W.change(db,{type:'work',pid:23,shiftId:101,date,start:'08:00',end:'14:00',bank:0,rest:0});
  assert.throws(()=>W.change(arrived,cmd),/锁定/);
  assert.throws(()=>W.change(db,{...cmd,drops:[{id:101,pid:1}]}),/锁定/);
  assert.throws(()=>W.change(db,{...cmd,rows:cmd.rows.filter(r=>r.id!==101)}),/原班次/);
  const invalid={...cmd,rows:[...cmd.rows,{id:101,pid:4}]};
  assert.throws(()=>W.change(db,invalid));
  assert.ok(db.shifts[0].people.includes(23));
});

test('改班告知不代录回执，班单只含本人班次，恢复同班不显示为已撤',()=>{
  const before=[book,{type:'unassign',id:101,pid:22}].reduce(W.change,demo());
  const changes=W.changesForDay(before,date);
  const cmd={type:'notice',id:changes[0].id,verified:true,ref:'通知-1'};
  assert.deepEqual(W.itinerary(before,22,date).removed.map(s=>s.id),[101]);
  assert.deepEqual(W.itinerary(before,23,date).removed,[]);
  assert.throws(()=>W.change(before,{...cmd,verified:false}));
  const after=W.change(before,cmd);
  assert.throws(()=>W.change(after,cmd));
  const restored=W.change(W.change(after,{...cmd,retract:true}),book);
  assert.equal(W.changesForDay(restored,date)[0].notice,undefined);
  const latest=W.itinerary(restored,22,date);
  assert.equal(latest.removed.length,0);
  assert.deepEqual(latest.active[0].missing,['employee','loan','manager']);
  assert.doesNotMatch(JSON.stringify(latest),/通知-1/);
});
