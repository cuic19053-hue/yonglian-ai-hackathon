import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';

const day=P.today(),clerk='林晓',keeper='周宁';
const first=d=>P.available(d,'YL001')[0]?.batch;
function setup(){
  const d=P.seed(day);
  const sale=P.sell(d,{YL001:5},clerk,'扫码','',day,'POS-R2');
  const [a,b]=sale.lines.map(l=>P.lotOf(d,l.lot));
  const back=(qty=2,hold=true,key='BACK-R2',i=0)=>P.returnGoods(d,sale.id,i,qty,'待查',clerk,key,hold);
  return {d,sale,a,b,back};
}
const inspect=(d,id,ok,bad,user=keeper,note='逐件核实')=>P.inspectReturn(d,id,ok,bad,note,user);

test('同一退货的两条去向，收款都只减一次，待检不参与近效期扣库和手选',()=>{
  const {d,a,b,sale,back}=setup(),direct=setup();
  direct.back(2,false);
  assert.equal(first(direct.d),'YL-01A');
  assert.equal(P.stockOf(direct.d,'YL001'),24);
  assert.equal(back(),600);
  const id=d.moves[0].id;
  assert.equal(back(),600);
  assert.equal(P.stockOf(d,'YL001'),22);
  assert.equal(first(d),'YL-01B');
  assert.throws(()=>back(2,false),/去向/);
  assert.throws(()=>back(1),/不一致/);
  assert.throws(()=>back(2,true,'BACK-NEW'),/超过/);
  assert.throws(()=>P.planSale(d,{YL001:1},day,{[a.id]:1}),/待检/);
  assert.throws(()=>P.planSale(d,{YL001:23}),/不足/);
  const count=()=>P.shiftReport(d,day+'T00:00',P.shift(day,1)+'T00:00');
  const report=count();
  assert.deepEqual([report.returnCount,report.returns],[1,600]);
  assert.deepEqual([a.stock,b.stock],[2,22]);
  const m=inspect(d,id,1,1);
  assert.equal(m.entry.amount,0);
  assert.deepEqual(count(),report);
  assert.equal(first(d),'YL-01A');
  assert.equal(P.stockOf(d,'YL001'),23);
  assert.deepEqual([a.stock,b.stock],[1,22]);
  assert.equal(P.auditStock(d).flagged.length,0);
  assert.equal(P.sum(P.receiptRows(d,sale.id).slice(1),r=>r[12]),9);
  assert.equal(P.sell(d,{YL001:1},keeper).lines[0].lot,a.id);
});

test('两区分盘，货架22和隔离2为盘平，错区、漏区及重复回放不误记盘亏',()=>{
  const {d,b,back}=setup();
  back(2,true,'B-TWO',1);
  assert.equal(b.stock,24);
  const before=structuredClone(d);
  assert.throws(()=>P.countLot(d,b.id,22,'只数货架',keeper),/隔离区/);
  for(const n of [0,1,3])assert.throws(()=>P.countZones(d,b.id,22,n,'错区',keeper),/隔离区/);
  assert.deepEqual(d,before);
  assert.equal(P.countZones(d,b.id,22,2,'两区核实',keeper,'C1'),0);
  assert.equal(P.countZones(d,b.id,22,2,'两区核实',keeper,'C1'),0);
  assert.throws(()=>P.countZones(d,b.id,23,1,'两区核实',keeper,'C1'),/不一致/);
  assert.equal(P.stockOf(d,b.sku),22);
  assert.equal(P.countZones(d,b.id,21,2,'非待检少一件',keeper,'C2'),-1);
  assert.equal(P.stockOf(d,b.sku),21);
  assert.equal(P.auditStock(d).flagged.length,0);
  assert.deepEqual(P.traceRows(d,b.id).at(-1).slice(-2),[2,21]);
});

test('同人、缺失、负数、合计不符、错误凭证均拒绝，重开同单同内容幂等，改内容拦截',()=>{
  const {d,back}=setup();
  back();
  const id=d.moves[0].id,before=structuredClone(d);
  for(const args of [[id,1,1,clerk],[id,'',2],[id,-1,3],[id,0,1],[id,3,0],[id,1,1,keeper,' '],['wrong',1,1]]) {
    assert.throws(()=>inspect(d,...args));
    assert.deepEqual(d,before);
  }
  const entry=inspect(d,id,1,1).entry;
  const copy=JSON.parse(JSON.stringify(d));
  assert.equal(inspect(copy,id,1,1).replay,true);
  assert.throws(()=>inspect(copy,id,2,0),/已验收/);
  assert.throws(()=>inspect(copy,id,1,1,keeper,'改口径'),/已验收/);
  assert.deepEqual(copy,d);
  const rows=P.parseTable(P.csv(P.inspectionRows(copy)));
  assert.equal(rows[1][15],entry.id);
  assert.deepEqual(rows[1].slice(10,15),['2','6.00','0','1','1']);
});

test('同批仍有正常货时按件冻结，两次隔离先验后到的一笔，盘亏报损不能动用待检品',()=>{
  const {d,b,back}=setup();
  back(1,true,'R-1',1);
  const firstId=d.moves[0].id;
  back(1,true,'R-2',1);
  const secondId=d.moves[0].id;
  assert.equal(P.available(d,b.sku)[0].stock,22);
  assert.throws(()=>P.sell(d,{YL001:23},clerk,'扫码','',day,'S-HOLD',{[b.id]:23}),/待检/);
  assert.throws(()=>P.writeOff(d,b.id,23,'破损',keeper),/隔离/);
  assert.throws(()=>P.countLot(d,b.id,1,'漏计隔离',keeper),/隔离/);
  P.sell(d,{YL001:22},clerk);
  assert.deepEqual([b.stock,P.stockOf(d,b.sku)],[2,0]);
  inspect(d,secondId,1,0);
  assert.deepEqual([b.stock,P.stockOf(d,b.sku)],[2,1]);
  inspect(d,firstId,0,1);
  assert.deepEqual([b.stock,P.stockOf(d,b.sku)],[1,1]);
  assert.equal(P.auditStock(d).flagged.length,0);
});

test('隔离期间跨日过期不可放行，全损不发起第二次退款',()=>{
  const past=P.shift(day,-4),d=P.seed(past);
  const sale=P.sell(d,{YL001:3},clerk,'扫码','',past,'OLD');
  P.returnGoods(d,sale.id,0,3,'原批晚退',clerk,'R-OLD',true);
  const m=d.moves[0];
  assert.throws(()=>inspect(d,m.id,1,2),/过期/);
  assert.equal(P.stockOf(d,'YL001'),24);
  inspect(d,m.id,0,3);
  assert.equal(P.stockOf(d,'YL001'),24);
  assert.equal(P.lotOf(d,m.lot).stock,0);
  assert.equal(P.sum(d.moves.filter(x=>x.ref===sale.id),x=>x.amount),0);
  assert.equal(P.auditStock(d).flagged.length,0);
});

test('验收中间流水被改写、重复或串批时，余额相等仍冻结问题批次',()=>{
  const {d,a,back}=setup();
  back();
  inspect(d,d.moves[0].id,2,0);
  for(const edit of [x=>x.moves[0].release++,x=>x.moves[0].amount=-600,
      x=>x.moves[0].source='OTHER',x=>x.moves[0].user=clerk,x=>x.moves.unshift({...x.moves[0]})]){
    const copy=structuredClone(d);
    edit(copy);
    const check=P.auditStock(copy).lots.get(a.id);
    assert.equal(check.diff,0);
    assert.match(check.issues.join(),/验收/);
    assert.equal(first(copy),'YL-01B');
  }
});

test('独立反例，前一批还有货，即便后一批全放行，下一单仍扣前一批',()=>{
  const d=P.seed(),[a,b]=P.available(d,'YL003');
  const s=P.sell(d,{YL003:2},clerk,'扫码','',day,'CAKE',{[b.id]:2});
  P.returnGoods(d,s.id,0,2,'外箱',clerk,'CAKE-R',true);
  assert.equal(P.planSale(d,{YL003:1}).lines[0].lot,a.id);
  inspect(d,d.moves[0].id,2,0);
  assert.equal(P.planSale(d,{YL003:1}).lines[0].lot,a.id);
  assert.equal(P.auditStock(d).flagged.length,0);
});
