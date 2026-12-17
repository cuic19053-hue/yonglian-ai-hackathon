import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../core.js';
import archive from '../archive.js';

function pending(db) {
  return db.cases.find(x=>x.state==='待指派');
}
test('身份代号与接手环节分开保存，历史记录不补造人名',()=>{
  const db=C.seed(),x=pending(db);
  const assign={action:'指派',team:C.teams[1],due:C.fmt(db.now+5),note:'到点核实',actor:'派单员 A',recipient:'组员 A'};
  const original=structuredClone(db);
  assert.throws(()=>C.change(db,x.id,{...assign,actor:'组员 A'}));
  assert.throws(()=>C.change(db,x.id,{...assign,recipient:'值岗员 E'}));
  assert.deepEqual(db,original);
  assert.equal(C.receiver(x),'派单岗');
  C.change(db,x.id,assign);
  assert.equal(C.receiver(x),x.team+' · 组员 A');
  assert.equal(C.recordActor(x,x.log.at(-1)),'派单员 A');
  db.now+=15;
  C.change(db,x.id,{action:'提交整改',actor:'组员 B',recipient:'复查员 A',note:'班组代办'});
  assert.equal(C.recordActor(x,x.log.at(-1)),x.team+' · 组员 B');
  assert.equal(C.receiver(x),'现场复查岗 · 复查员 A');
  C.change(db,x.id,{action:'退回整改',note:'还需核对',due:C.fmt(db.now+3),actor:'复查员 B',recipient:'组员 B'});
  assert.equal(C.receiver(x),x.team+' · 组员 B');
  C.change(db,x.id,{action:'提交整改',note:'已处理'});
  assert.equal(C.receiver(x),'现场复查岗');
  assert.match(C.recordActor(x,x.log.at(-1)),/未标记个人/);
  const finish={action:'复查归档',note:'确认清理',confirm:true,actor:'复查员 B'};
  assert.throws(()=>C.change(db,x.id,{...finish,recipient:'组员 A'}));
  C.change(db,x.id,finish);
  assert.equal(C.receiver(x),'已归档');
  assert.deepEqual(archive.decode(JSON.stringify(db)),db);
  x.log.at(-1).actor='组员 B';
  assert.throws(()=>archive.decode(JSON.stringify(db)),/无法打开/);
});

test('期限刻度用本轮指派或退回时间计算，截止当分钟不逾期，回执后只留历史',()=>{
  const db=C.seed(),x=pending(db);
  const t=db.now;
  assert.equal(C.deadlineInfo(x,t),null);
  C.change(db,x.id,{action:'指派',note:'处理',due:C.fmt(t+5),team:C.teams[0]});
  for (const [elapsed,phase,fraction] of [[0,'open',0],[2,'open',0.4],[5,'due',1],[6,'late',1],[15,'late',1]]) {
    assert.deepEqual(C.deadlineInfo(x,t+elapsed),{start:t,delta:5-elapsed,phase,fraction});
    assert.equal(C.overdue(x,t+elapsed),phase==='late');
  }
  db.now+=15;
  C.change(db,x.id,{action:'提交整改',note:'已处理'});
  assert.equal(C.deadlineInfo(x,db.now),null);
  assert.equal(C.trace(x,db.now).lateRounds[0].late,10);
  db.now+=8;
  C.change(db,x.id,{action:'退回整改',note:'遗漏',due:C.fmt(db.now+15)});
  assert.equal(C.deadlineInfo(x,db.now).start,t+23);
  assert.equal(C.deadlineInfo(x,db.now+15).phase,'due');
});
