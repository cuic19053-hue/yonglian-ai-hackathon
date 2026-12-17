import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';
const day='2026-12-17',user='陈晨';
function fixture(){
  const db=P.seed(day), a=db.lots.find(l=>l.batch==='YL-01A');
  const s=P.sell(db,{YL001:5},user,'扫码','',day,'POS-8');
  P.returnGoods(db,s.id,0,1,'完好',user,'R-5');
  return {db,a,s,m:db.moves.find(m=>m.ref===s.id&&m.lot===a.id&&m.type==='销售')};
}

test('逐笔检查中间结存，即便最终余额相同也会隔离，不阻塞无关批次',()=>{
  const {db,a,m,s}=fixture();
  m.balance++;
  const check=P.auditStock(db).flagged;
  assert.equal(check.length,1);
  assert.equal(check[0].diff,0);
  assert.match(check[0].issues[0],/结存不符/);
  assert.equal(P.stockOf(db,a.sku,day),22);
  const before=structuredClone(db);
  assert.throws(()=>P.countLot(db,a.id,1,'实盘',user),/异常/);
  assert.throws(()=>P.writeOff(db,a.id,1,'隔离',user),/异常/);
  assert.throws(()=>P.returnGoods(db,s.id,0,1,'退',user),/异常/);
  assert.throws(()=>P.sell(db,{YL001:1},user,'扫码','',day,'K',{[a.id]:1}),/异常/);
  assert.deepEqual(db,before);
  assert.notEqual(P.sell(db,{YL001:1},user,'扫码','',day).lines[0].lot,a.id);
  const rows=P.parseTable(P.csv(P.traceRows(db,a.id)));
  assert.equal(rows[2][15],'结存不符');
  assert.equal(rows[2][6],s.id);
});
test('独立识别漏退、错价、关联单错位、孤立记录与账面额外变动',()=>{
  for(const mutate of [
    ({s})=>s.lines[0].returned++, ({m})=>m.amount++, ({m})=>m.ref='S-other',
    ({a})=>a.stock++, ({m})=>m.lot='B-missing', ({s})=>s.amount++
  ]){
    const f=fixture();mutate(f);
    assert.ok(P.auditStock(f.db).flagged.length>0);
  }
});
test('盘亏、盘平、报损分开留痕，报损不计销售，重试和超量不多扣',()=>{
  const {db,a}=fixture();
  const milk=db.lots.find(l=>l.batch==='YL-04A');
  const net=P.sum(db.moves,m=>m.amount);
  assert.equal(P.countLot(db,a.id,0,'少一件',user,'C-1'),-1);
  assert.equal(P.countLot(db,a.id,0,'少一件',user,'C-1'),-1);
  P.countLot(db,a.id,0,'复盘',user,'C-2');
  const loss=qty=>P.writeOff(db,milk.id,qty,'过期',user,'D-1');
  assert.throws(()=>loss(7),/超过/);
  assert.throws(()=>loss(0),/数量/);
  assert.equal(loss(2),-2);
  assert.equal(loss(2),-2);
  assert.throws(()=>loss(1),/不一致/);
  assert.equal(milk.stock,4);
  assert.equal(P.stockOf(db,'YL004',day),24);
  assert.equal(P.sum(db.moves,m=>m.amount),net);
  assert.deepEqual(db.moves.slice(0,3).map(m=>m.type),['报损','盘平','盘亏']);
  assert.deepEqual(P.auditStock(db).flagged,[]);
  const trace=P.traceRows(db,a.id).slice(1);
  assert.deepEqual(trace.map(r=>r[10]),[3,0,1,0,0]);
  assert.equal(trace.at(-1)[17],0);
});
