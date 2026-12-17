import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../core.js';

const skip = {skipReplays:true};
const csv = (...rows)=>C.csv([C.columns,...rows]);
const set = (id='独立-1', text='栏杆松动,\n需要检查')=>[id,'2026-12-13 09:00','试验区','设施','待验收','2026-12-14 10:30',text];

test('批内重传只新增唯一编号，保留批号和跨行原文；整批重放无副作用',()=>{
  const db=C.seed();
  const sample=C.example(db.now,true);
  const mixed=sample+'\n'+sample.split('\r\n')[2];
  const r=C.preview(db,mixed,skip);
  assert.equal(r.errors.length,0);
  assert.equal(r.valid.length,3);
  assert.equal(r.audit.length,4);
  assert.equal(r.audit[3].prior.line,3);
  assert.throws(()=>C.ingest(db,mixed,'未确认.csv'),/重复/);
  assert.equal(C.ingest(db,mixed,'含重传.csv',skip),3);
  assert.equal(db.orders.length,21);
  assert.equal(C.analyze(db).stuck.length,8);
  const before=JSON.stringify(db);
  assert.equal(C.ingest(db,mixed,'整批重放.csv',skip),0);
  assert.equal(JSON.stringify(db),before);
  assert.deepEqual(C.receipts(db)[0].rows.map(r=>[r.line,r.keptBatch,r.keptLine]),[[5,2,3]]);
  assert.equal(C.ingest(db,csv(set(),set(),set('独立-2')),'换行.csv',skip),2);
  assert.deepEqual(db.orders.slice(0,2).map(x=>x.line),[2,6]);
  const receipt=C.receipts(JSON.parse(JSON.stringify(db)))[0];
  assert.deepEqual(receipt.ids,['独立-1','独立-2']);
  assert.equal(receipt.rows[0].line,4);
  assert.equal(receipt.rows[0].raw,db.orders[0].raw);
  assert.equal(C.analyze(db).stuck.length,10);
});

test('同号六个非编号字段逐个变动，均须指出差异，混入错行时不能写入',()=>{
  const db=C.seed();
  C.ingest(db,csv(set()),'旧系统.csv');
  const before=structuredClone(db);
  const values=['','2026-12-13 08:55','不同位置','保洁','已办结','2026-12-14 10:31','另一事项'];
  for(let i=1;i<7;i++) {
    const other=set();
    other[i]=values[i];
    const content=csv(set('新单'),set(),other,['错行']);
    const r=C.preview(db,content,skip);
    assert.equal(r.replays.length,1);
    assert.equal(r.errors.length,2);
    assert.ok(r.errors[0].includes(C.columns[i]));
    assert.equal(r.audit[2].prior.name,'旧系统.csv');
    assert.throws(()=>C.ingest(db,content,'冲突.csv',skip),/冲突/);
    assert.deepEqual(db,before);
  }
  const a=set('新单'), b=set('新单','内容已变');
  assert.throws(()=>C.ingest(db,csv(a,b),'批内冲突',skip),/冲突/);
  assert.deepEqual(db,before);
});

test('历史重传只消耗新增配额，3000 条满额重传可预检，按 UTF-8 字节限长',()=>{
  const db=C.seed();
  const many=Array.from({length:2981},(_,i)=>({...db.orders[0],id:'S'+i}));
  db.orders.push(...many);
  const old=C.readCSV(db.orders[0].raw)[0].cells;
  assert.equal(C.ingest(db,csv(old,set()),'满额',skip),1);
  assert.equal(db.orders.length,3000);
  const retry=C.receipts(db)[0].rows[0];
  assert.equal(retry.keptBatch,1);
  assert.equal(C.ingest(db,csv(old,set()),'重传',skip),0);
  assert.throws(()=>C.ingest(db,csv(old,set('额外')),'超额',skip),/3000/);
  assert.throws(()=>C.readCSV('汉'.repeat(171000)),/500 KB/);
});
