import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../core.js';
import archive from '../archive.js';
import {readFileSync} from 'node:fs';

const review=(db,id,target,kind,extras={})=>C.reviewOrder(db,id,{kind,target,note:'核对原始回执与时间',confirm:true,...extras});
const group=db=>C.analyze(db).comparisons.find(g=>g.point==='永和苑东门');

test('同点同类候选单独标注，多报、复发和不同事件均不影响源行积压',()=>{
  const db=C.seed(), original=structuredClone(db.orders), flow=C.analyze(db).flow;
  assert.deepEqual(group(db).pending,['YL-010','YL-015','YL-018']);
  review(db,'YL-010','YL-007','同一事件多报');
  review(db,'YL-015','YL-010','整改后复发');
  review(db,'YL-018','YL-015','不同事件');
  assert.equal(group(db).pending.length,0);
  assert.deepEqual(C.analyze(db).flow,flow);
  assert.deepEqual(db.orders,original);
  assert.throws(()=>review(db,'YL-018','YL-015','信息不足'),/先撤销/);
  review(db,'YL-018','','撤销复核');
  assert.deepEqual(group(db).pending,['YL-018']);
  assert.equal(db.orderReviews.at(-1).target,'YL-015');
  assert.throws(()=>review(db,'YL-018','','撤销复核'));
  review(db,'YL-018','YL-015','信息不足');
  assert.deepEqual(group(db).pending,['YL-018']);
  review(db,'YL-018','YL-015','同一事件多报');
  assert.deepEqual(group(db).pending,[]);
  assert.equal(db.orderReviews.length,6);
});

test('无对照、跨组、逆时序、未办结判复发、无发现时间依据的事后多报均拒绝',()=>{
  const db=C.seed();
  for (const target of ['YL-017','YL-018','缺失']) assert.throws(()=>review(db,'YL-018',target,'不同事件'));
  assert.throws(()=>review(db,'YL-015','YL-018','同一事件多报'));
  assert.throws(()=>review(db,'YL-018','YL-015','整改后复发'));
  assert.throws(()=>review(db,'YL-015','YL-010','同一事件多报'));
  assert.throws(()=>review(db,'YL-018','YL-015','不同事件',{confirm:false}));
  assert.throws(()=>review(db,'YL-018','YL-015','不同事件',{note:' '}));
  assert.equal(db.orderReviews.length,0);
});

test('30 天窗口滚动保留历史复核，对照移出后不沿用到另一编号',()=>{
  const db=C.seed();
  review(db,'YL-015','YL-007','不同事件');
  db.now+=30*1440-99*60;
  assert.equal(group(db).results.get('YL-015'),'不同事件');
  db.now++;
  assert.equal(group(db).results.get('YL-015'),'待核对');
  review(db,'YL-015','YL-010','整改后复发');
  assert.equal(db.orderReviews.length,2);
  db.now+=30*1440;
  assert.equal(group(db),undefined);
  review(db,'YL-015','','撤销复核');
  assert.equal(db.orderReviews.length,3);
  assert.deepEqual(archive.decode(JSON.stringify(db)),db);
});

test('延后受理可按可核实的发现时间对照，多报与复发均不改受理时间或积压',()=>{
  const db=C.seed();
  const csv=readFileSync(new URL('../演练样例/04_延后受理.csv',import.meta.url),'utf8');
  C.ingest(db,csv,'复核.csv');
  const original=structuredClone(db.orders), flow=C.analyze(db).flow;
  const act=(id,at,kind)=>review(db,id,'JT1',kind,{discovered:'2026-12-15 '+at});
  assert.throws(()=>act('JT2','10:00','整改后复发'),/晚于本单受理/);
  assert.throws(()=>act('JT2','09:30','整改后复发'),/复核结论/);
  assert.throws(()=>act('JT3','10:10','同一事件多报'),/复核结论/);
  act('JT2','09:10','同一事件多报');
  act('JT3','10:10','整改后复发');
  const result=C.analyze(db);
  assert.deepEqual(result.comparisons.find(g=>g.ids.includes('JT2')).pending,[]);
  assert.deepEqual(result.flow,flow);
  assert.deepEqual(db.orders,original);
  assert.deepEqual(archive.decode(JSON.stringify(db)),db);
  const corrupt=structuredClone(db);
  corrupt.orderReviews[0].discovered+=21;
  assert.throws(()=>archive.decode(JSON.stringify(corrupt)),/发现时间/);
  review(db,'JT2','','撤销复核');
  assert.deepEqual(archive.decode(JSON.stringify(db)),db);
  db.orderReviews.at(-1).target='JT2';
  assert.throws(()=>archive.decode(JSON.stringify(db)));
});

test('不同点位的独立样例，办结当分钟不支持复发，下一分钟可核对',()=>{
  const db=C.seed();
  const csv=C.csv([C.columns,
    ['B-1','2026-12-14 13:00','地库西侧','照明','已办结','2026-12-14 14:20','照明已恢复'],
    ['B-2','2026-12-14 15:30','地库西侧','照明','处理中','2026-12-14 15:40','再次报修']]);
  C.ingest(db,csv,'地库演练.csv');
  const mark=discovered=>review(db,'B-2','B-1','整改后复发',{discovered:'2026-12-14 '+discovered});
  assert.throws(()=>mark('14:20'));
  mark('14:21');
  assert.equal(C.byId(db.orders,'B-2').at-db.orderReviews[0].discovered,69);
  assert.deepEqual(archive.decode(JSON.stringify(db)),db);
});

test('积压范围按全表复核结论筛选，信息不足仍待核，不重算首条或误扣积压',()=>{
  const db=C.seed();
  const stuck=key=>{
    const a=C.analyze(db), rows=db.orders.filter(x=>a.stuck.includes(x.id));
    return C.reviewSelection(rows,a.comparisons,key);
  };
  assert.deepEqual(stuck('待核对').list.map(x=>x.id),['YL-015','YL-014','YL-013']);
  assert.deepEqual(stuck().scopes.map(s=>s.count),[6,3,0,0,0]);
  review(db,'YL-014','YL-011','信息不足');
  review(db,'YL-015','YL-010','整改后复发');
  review(db,'YL-013','YL-006','不同事件');
  assert.equal(stuck().uncertain,1);
  assert.deepEqual(stuck('待核对').list.map(x=>x.id),['YL-014']);
  assert.deepEqual(stuck('整改后复发').list.map(x=>x.id),['YL-015']);
  assert.deepEqual(stuck().scopes.map(s=>s.count),[6,1,0,1,1]);
  assert.equal(stuck().results.get('YL-010'),'待核对');
  review(db,'YL-015','','撤销复核');
  assert.deepEqual(stuck().scopes.map(s=>s.count),[6,2,0,0,1]);
});
