import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../core.js';
import archiveStore from '../archive.js';

const area='锦溪苑', spot='9号楼一层';
const request = (db,other={})=>({area,spot,text:'楼道堆放纸箱',source:'现场上报',type:'楼道堆物',at:C.fmt(db.now),reporter:'巡查员 A',...other});
const link=(x,kind='同一事件')=>({kind,id:x.id,confirm:true,note:'核对现场位置与对象'});
const undo=(db,x)=>C.relate(db,x.id,link(x,'撤销关联'));
const assign=(db,x)=>C.change(db,x.id,{action:'指派',team:'楼宇组',due:C.fmt(db.now+5),note:'清理纸箱'});
const fixed=(db,x)=>C.change(db,x.id,{action:'提交整改',note:'清理完毕'});
const archive=(db,x)=>C.change(db,x.id,{action:'复查归档',confirm:true,note:'现场通过'});

test('同址候选不默认并单，可人工核实、归档后拆回，原证据独立可查',()=>{
  const db=C.seed();
  const x=C.report(db,request(db));
  assign(db,x);
  const y=C.report(db,request(db,{reporter:'巡查员 B',text:'拐角有箱子',spot:'９ 号楼 一层'}));
  assert.equal(C.stats(db.cases,db.now).total,14);
  const before=structuredClone(db);
  for (const f of [{confirm:false},{note:' '},{id:y.id},{id:'XC-0011'},{kind:'整改后复发'}])
    assert.throws(()=>C.relate(db,y.id,{...link(x),...f}));
  assert.deepEqual(db,before);
  C.relate(db,y.id,link(x));
  assert.throws(()=>assign(db,y));
  assert.equal(C.caseRows(db)[0].reports[0].reporter,'巡查员 B');
  db.now+=15;
  assert.deepEqual(C.stats(db.cases,db.now),{counts:[3,5,2,3],late:3,total:13});
  fixed(db,x);
  assert.equal(x.log.at(-1).lateMinutes,10);
  archive(db,x);
  undo(db,y);
  assert.equal(y.state,'待指派');
  assert.equal(x.state,'已归档');
  assert.equal(x.log.at(-1).action,'撤销关联');
  assert.equal(C.stats(db.cases,db.now).total,14);
  assert.throws(()=>undo(db,y));
});

test('退回或待复查后不能随单，归档前发现的补录不标复发，复发单可单独派工',()=>{
  const db=C.seed(), x=C.report(db,request(db));
  assign(db,x);
  const bad=()=>C.report(db,request(db,{relation:link(x)}));
  fixed(db,x);
  assert.throws(bad);
  C.change(db,x.id,{action:'退回整改',due:C.fmt(db.now+5),note:'遗漏'});
  assert.throws(bad);
  db.now+=2;
  fixed(db,x); archive(db,x);
  const relation=link(x,'整改后复发');
  assert.throws(()=>C.report(db,request(db,{relation})));
  db.now+=30;
  assert.throws(()=>C.report(db,request(db,{at:C.fmt(db.now-31),relation})));
  assert.throws(bad);
  assert.equal(db.cases.length,13);
  const y=C.report(db,request(db,{relation}));
  assert.equal(y.state,'待指派');
  assert.equal(C.caseRows(db)[1].recurrences[0].id,y.id);
  assign(db,y);
  undo(db,y);
  assert.equal(y.state,'整改中');
  assert.equal(C.caseRows(db)[1].recurrences.length,0);
});

test('同类不同位置、同址不同类、不同小区、数字歧义、链式关联都不能吞单',()=>{
  const db=C.seed(), x=C.report(db,request(db,{spot:'12号楼'}));
  for(const extra of [{spot:'1 2号楼'},{spot:'12号楼',area:'永和苑'},{spot:'12号楼',type:'张贴广告'},{spot:'12号楼二层'}])
    assert.throws(()=>C.report(db,request(db,{...extra,relation:link(x)})));
  const y=C.report(db,request(db,{spot:'12号楼'}));
  const z=C.report(db,request(db,{spot:'12号楼',relation:link(y)}));
  assert.throws(()=>C.relate(db,y.id,link(x)));
  assert.throws(()=>C.relate(db,x.id,link(y)));
  assert.throws(()=>C.report(db,request(db,{spot:'12号楼',relation:link(z)})));
  assert.equal(C.caseRows(db)[0].reports[0].id,z.id);
  assert.deepEqual(C.suggestions('未登记车辆乱停'),['乱停车','陌生车辆']);
});

test('环节用时在退回后分轮计算，关联与撤销不重置主单时钟',()=>{
  const db=C.seed(), at=db.now;
  const x=C.report(db,request(db,{at:C.fmt(at-16)}));
  db.now+=7;
  assign(db,x);
  db.now+=10;
  const y=C.report(db,request(db,{relation:link(x)}));
  db.now+=5;
  fixed(db,x);
  db.now+=12;
  undo(db,y);
  assert.equal(C.trace(x,db.now).current.minutes,12);
  assert.equal(C.trace(y,db.now).current.minutes,0);
  assert.deepEqual(C.trace(y,db.now).steps.map(s=>[s.stage,s.minutes]),[['待指派',0],['随单跟进',17],['待指派',0]]);
  C.change(db,x.id,{action:'退回整改',due:C.fmt(db.now+5),note:'仍有遗漏'});
  db.now+=6;
  const t=C.trace(x,db.now);
  assert.equal(t.delay,16);
  assert.equal(t.current.late,1);
  assert.equal(t.returns,1);
  assert.deepEqual(t.lateRounds.map(r=>r.late),[10]);
  fixed(db,x);
  db.now+=6;
  archive(db,x);
  db.now+=1440;
  const end=C.trace(x,db.now);
  assert.equal(end.current,undefined);
  assert.deepEqual(end.steps.map(r=>r.minutes),[7,15,12,6,6]);
  assert.deepEqual(end.lateRounds.map(r=>r.late),[10,1]);
  const old=structuredClone(x);
  for (const e of old.log) delete e.due;
  assert.deepEqual(C.trace(old,db.now),end);
  old.log[1].text='旧日志无法核实';
  assert.equal(C.trace(old,db.now).steps[1].late,null);
});

test('复盘不重复计随单证据和正常巡查，按当前环节时长排序',()=>{
  const db=C.seed();
  const x=C.report(db,request(db));
  const y=C.report(db,request(db,{relation:link(x)}));
  C.report(db,request(db,{type:C.normal,source:'日常巡查',confirm:true}));
  const a=C.patrolAnalysis(db);
  assert.equal(a.rows.length,13);
  assert.deepEqual(a.buckets.slice(0,3).map(b=>b.rows[0].trace.current.minutes),[66,277,309]);
  assert.deepEqual(a.buckets.find(b=>b.label==='当前逾期').rows.map(r=>r.id),['XC-0006','XC-0008']);
  assert.equal(a.buckets.find(b=>b.label==='有随单上报').rows[0].id,x.id);
  assert.throws(()=>C.trace(y,db.now));
});

test('先标复发再补报，原单归档前的发现不能并进复发单，归档后有效的最早发现可回查',()=>{
  const db=C.seed();
  const x=C.report(db,request(db));
  assign(db,x);
  db.now+=5;
  fixed(db,x); archive(db,x);
  const closed=db.now;
  db.now+=10;
  const y=C.report(db,request(db,{relation:link(x,'整改后复发')}));
  assign(db,y);
  db.now+=7;
  const before=structuredClone(db);
  const add=at=>C.report(db,request(db,{reporter:'巡查员 B',at:C.fmt(at),relation:link(y)}));
  assert.throws(()=>add(closed-5),/不能随复发单/);
  assert.throws(()=>add(closed),/不能随复发单/);
  assert.deepEqual(db,before);
  const z=add(closed+1);
  const current=()=>C.byId(C.caseRows(db),y.id);
  assert.deepEqual(current().first,{at:closed+1,id:z.id,recorded:db.now});
  assert.equal(C.trace(y,db.now).current.late,2);
  assert.deepEqual(archiveStore.decode(JSON.stringify(db)),db);
  const bad=structuredClone(db);
  bad.cases[0].at=closed;
  assert.throws(()=>archiveStore.decode(JSON.stringify(bad)),/随单上报与复发时间冲突/);
  undo(db,z);
  assert.equal(current().first.id,y.id);
  assert.equal(C.trace(y,db.now).current.late,2);
});

test('先关联补报再标复发，需按所有现存依据中最早的时间判断，拆出后可更正',()=>{
  const db=C.seed();
  const a=C.report(db,request(db));
  assign(db,a); fixed(db,a); archive(db,a);
  db.now+=15;
  const b=C.report(db,request(db));
  const earlier=C.report(db,request(db,{at:C.fmt(db.now-20),relation:link(b)}));
  const later=C.report(db,request(db,{at:C.fmt(db.now-3),relation:link(b)}));
  const mark=()=>C.relate(db,b.id,link(a,'整改后复发'));
  assert.throws(mark,/随单 XC-0015/);
  assert.equal(b.link,undefined);
  undo(db,earlier);
  mark();
  assert.equal(b.link.kind,'整改后复发');
  assert.equal(C.byId(C.caseRows(db),b.id).first.id,later.id);
  assert.deepEqual(archiveStore.decode(JSON.stringify(db)),db);
});
