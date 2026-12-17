import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import C from '../core.js';
import archive from '../archive.js';
import {sample,secondCycle,comparison} from './cross_cases.mjs';

const row=(db,id)=>C.crossRows(db).find(r=>r.order.id===id);
const hand=(d,id,extra={})=>C.crossReview(d,id,{action:'交接',patrol:'XC-0003',kind:'整改后复发',
  discovered:'2026-12-14 20:15',subject:'同一部位',note:'复查后新增座椅',confirm:true,...extra});
const change=(d,id,action)=>C.crossReview(d,id,{action,note:action+'依据',confirm:true});
const decode=d=>archive.decode(JSON.stringify(d));

test('跨表用完整点位和分类，包含首条导入原行，未复查与近似地址均排除',()=>{
  const db=sample();
  const item=(num,point,type)=>['X'+num,'2026-12-15 10:15',point,type,'待派单','2026-12-15 10:15','需核对'];
  C.ingest(db,C.csv([C.columns,item(1,'永和苑 ６ 号楼二单元','楼道堆物'),
    item(2,'永和苑6号楼一单元','楼道堆物'),item(3,'永和苑6号楼二单元','张贴广告'),
    item(4,'邻里中心2层东侧楼梯','楼道堆物'),item(5,'6号楼二单元','楼道堆物')]),'其他.csv');
  assert.deepEqual(C.crossRows(db).map(r=>r.order.id),['X1','FK-01','FK-02','FK-03','FK-04']);
  assert.equal(row(db,'X1').matches[0].id,'XC-0003');
  assert.throws(()=>hand(db,'X2'),/同点同类/);
  assert.throws(()=>hand(db,'X4',{patrol:'XC-0007'}),/已复查/);
});

test('同组对比，误合并、漏复发、拆开同事件与待补证分别核算',()=>{
  const rows=comparison();
  const duplicate='同一事件多报', recurrence='整改后复发';
  const count=method=>[
    rows.filter(r=>[recurrence,'独立事件'].includes(r.label) && method(r)===duplicate).length,
    rows.filter(r=>r.label===recurrence && method(r)!==recurrence).length,
    rows.filter(r=>r.label===duplicate && method(r)!==duplicate).length,
    rows.filter(r=>method(r)==='待补证').length
  ];
  assert.equal(rows.length,9);
  assert.deepEqual(count(r=>r.window==='重复'?duplicate:'独立事件'),[4,2,1,0]);
  assert.deepEqual(count(r=>r.result),[0,0,0,3]);
  for(const r of rows) assert.equal(r.result,r.label,r.id);
  const saved=JSON.parse(readFileSync(new URL('../验收/跨台账/同样本对照.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
  assert.deepEqual(rows,saved);
});

test('缺原时或部位未核只能交巡查补证，补齐后独立复查，签收后撤销仍可追溯',()=>{
  const db=sample(), before=structuredClone(db), id='FK-03';
  hand(db,id,{kind:'待补证',discovered:'',subject:'不同部位',note:'缺原时'});
  assert.equal(row(db,id).active.found,null);
  assert.equal(row(db,id).status,'待补证');
  assert.throws(()=>change(db,id,'签收'),/无法签收/);
  hand(db,id,{kind:'待补证',subject:'未核实',note:'部位尚待确认'});
  hand(db,id,{discovered:'2026-12-15 08:45'});
  assert.equal(row(db,id).status,'待签收');
  assert.equal(row(db,id).active.role,'复查岗');
  assert.throws(()=>hand(db,id),/先撤销/);
  change(db,id,'签收');
  assert.equal(row(db,id).status,'已签收');
  assert.throws(()=>change(db,id,'签收'),/无法签收/);
  change(db,id,'撤销');
  assert.equal(row(db,id).status,'待核对');
  assert.throws(()=>change(db,id,'撤销'),/有效交接/);
  assert.equal(row(db,id).history.length,5);
  assert.deepEqual(db.orders,before.orders);
  assert.deepEqual(db.cases,before.cases);
  assert.deepEqual(C.analyze(db),C.analyze(before));
  assert.deepEqual(decode(db),db);
});

test('无依据、未来时刻、同分钟、伪造候选或未确认均拒绝，原档无变化',()=>{
  const db=sample(), before=structuredClone(db);
  for(const params of [{note:' '},{confirm:false},{discovered:''},{subject:'不同部位'},
    {discovered:'2026-12-14 20:07'},{discovered:'2026-12-14 20:46'},{discovered:'2026-02-30 12:00'},
    {discovered:'2026-12-14 18:30'},{discovered:'2026-12-14 19:55'},{kind:'同一事件多报'}])
    assert.throws(()=>hand(db,'FK-02',params));
  assert.deepEqual(db,before);
});

test('同址多轮，按原始发现匹配轮次，错选旧单拦截，更早补录仍可对照旧单',()=>{
  const db=sample(), p=secondCycle(db);
  assert.equal(row(db,'Z2').matches.length,2);
  const discovered='2026-12-15 10:36';
  assert.throws(()=>hand(db,'Z2',{discovered}),/请改选 XC-0013/);
  hand(db,'Z2',{discovered,patrol:p.id,kind:'同一事件多报'});
  assert.equal(row(db,'Z2').active.role,'整改岗');
  change(db,'Z2','撤销');
  hand(db,'Z2',{discovered:'2026-12-14 19:40',kind:'同一事件多报'});
  assert.equal(row(db,'Z2').active.patrol,'XC-0003');
  assert.deepEqual(decode(db),db);
});

test('多轮退回，从首次整改反馈到最终复查之间的补录都不能判复发',()=>{
  const db=sample(), p=C.byId(db.cases,'XC-0007');
  db.now+=1;
  C.change(db,p.id,{action:'退回整改',note:'仍有纸箱',due:C.fmt(db.now+40)});
  const seen=db.now+1;
  db.now+=10;
  C.change(db,p.id,{action:'提交整改',note:'第二次移走'});
  db.now++;
  C.change(db,p.id,{action:'复查归档',confirm:true,note:'通过'});
  const x={point:p.area+p.spot,type:p.type,at:db.now};
  assert.equal(C.crossEvidence(x,p,seen,'同一部位').kind,'待补证');
  assert.deepEqual(decode(db),db);
});

test('交班副本逐项复核岗位、结论、时间、巡查编号及签收顺序，兼容旧档',()=>{
  const db=sample();
  assert.deepEqual(decode(db),db);
  hand(db,'FK-02');
  change(db,'FK-02','签收');
  assert.deepEqual(decode(db),db);
  for(const patch of [{role:'派单岗'},{kind:'独立事件'},{found:null},{patrol:'XC-0002'},{at:db.now+5},
    {action:'签收'},{subject:'不同部位'}]) {
    const bad=structuredClone(db);
    Object.assign(bad.crossReviews[0],patch);
    assert.throws(()=>decode(bad),/跨台账/);
  }
  db.crossReviews[1].found=0;
  assert.throws(()=>decode(db),/跨台账/);
});
