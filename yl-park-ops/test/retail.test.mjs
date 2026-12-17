import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';
const day='2026-12-17', user='陈晨', demo=()=>P.seed(day);
const lot=(d,b)=>d.lots.find(l=>l.batch===b);
const sale=(d,key='POS-8',cart={YL001:5},picks=null)=>P.sell(d,cart,user,'扫码','',day,key,picks);

test('重复销售请求返回原小票，重开档后仍不扣减，同号异值拒绝，不误合并下一位顾客',()=>{
  const d=demo(), s=sale(d);
  const copy=JSON.parse(JSON.stringify(d)), before=structuredClone(copy);
  assert.equal(sale(copy).id,s.id);
  assert.equal(P.sell(copy,{YL001:'5'},user,'扫码','',P.shift(day,4),'POS-8').id,s.id);
  assert.throws(()=>sale(copy,'POS-8',{YL001:4}),/不一致/);
  assert.throws(()=>sale(copy,'POS-8',{YL001:5},{[lot(copy,'YL-01B').id]:5}),/不一致/);
  assert.throws(()=>P.sell(copy,{YL001:5},user,'现金','15',day,'POS-8'),/不一致/);
  assert.equal(P.stockOf(copy,'YL001',day),22);
  assert.deepEqual(copy,before);
  assert.notEqual(sale(copy,'POS-9').id,s.id);
  assert.equal(P.stockOf(copy,'YL001',day),17);
});
test('首次失败可原号纠错，现金金额归一，售罄后也可重放',()=>{
  const d=demo(), before=structuredClone(d);
  const cash=paid=>P.sell(d,{YL001:27},user,'现金',paid,day,'C-8');
  assert.throws(()=>cash(80),/实收不足/);
  assert.deepEqual(d,before);
  const s=cash(100);
  assert.equal(cash('100.00').id,s.id);
  assert.throws(()=>cash(90),/不一致/);
  assert.equal(P.stockOf(d,'YL001',day),0);
});
test('手选不能跨商品、超库存、漏件、多件或选过期，失败均无副作用',()=>{
  const d=demo(),a=lot(d,'YL-01A').id,b=lot(d,'YL-01B').id;
  const before=structuredClone(d);
  for(const picks of [{[a]:4,[b]:1},{[a]:3,[b]:3},{[a]:2,[b]:2},{[a]:'1.5',[b]:3},{x:5},{[lot(d,'YL-02A').id]:5}]){
    assert.throws(()=>sale(d,'P-1',{YL001:5},picks));
  }
  assert.throws(()=>sale(d,'P-1',{YL004:1},{[lot(d,'YL-04A').id]:1}),/过期/);
  assert.throws(()=>P.planSale(d,{YL001:5},P.shift(day,3),{[a]:3,[b]:2}),/过期/);
  assert.deepEqual(d,before);
  const actual=sale(d,'P-1',{YL001:5},{[b]:4,[a]:1});
  assert.deepEqual(actual.lines.map(l=>[l.lot,l.qty]),[[a,1],[b,4]]);
  assert.equal(lot(d,'YL-01A').stock,2);assert.equal(lot(d,'YL-01B').stock,20);
});
test('退货号重试不重复回补，退货原价与小票净额可由 CSV 复算，跨批不串',()=>{
  const d=demo(), s=sale(d);
  const refund=(index,qty,key='POS-8')=>P.returnGoods(d,s.id,index,qty,'完好退回',user,key);
  assert.equal(refund(0,1),300);
  const before=structuredClone(d);
  assert.equal(refund(0,1),300);
  assert.throws(()=>refund(1,1),/不一致/);
  assert.throws(()=>refund(0,2),/不一致/);
  assert.deepEqual(d,before);
  assert.deepEqual([lot(d,'YL-01A').stock,lot(d,'YL-01B').stock],[1,22]);
  const rows=P.parseTable(P.csv(P.receiptRows(d,s.id))).slice(1);
  assert.equal(rows.length,3);
  assert.equal(P.sum(rows,r=>Number(r[12])),12);
  assert.deepEqual(rows.map(r=>r[7]),['YL-01A','YL-01B','YL-01A']);
  assert.equal(rows[2][15],'POS-8');
  refund(1,2,'RET-2');
  assert.equal(refund(1,2,'RET-2'),600);
  assert.equal(lot(d,'YL-01B').stock,24);
});
test('独立样例，茶点当日到期与无效期混合，手选加购其他商品，售后退至原批',()=>{
  const d=demo(), add=(batch,qty,expiry)=>P.receive(d,{sku:'snack',name:'茶点',price:'3.33',cost:'1.75',supplier:'模拟',batch,qty,expiry},user,day);
  const a=add('N-1',4,day),b=add('N-2',5,''),m=lot(d,'YL-04B');
  const picks={[a.id]:2,[b.id]:3,[m.id]:1};
  const s=sale(d,'Q-1',{SNACK:5,YL004:1},picks);
  assert.equal(s.amount,2265);
  assert.equal(sale(d,'Q-1',{YL004:1,SNACK:5},picks).id,s.id);
  P.returnGoods(d,s.id,0,1,'未拆封',user,'R-2');
  assert.deepEqual([a.stock,b.stock,m.stock],[3,2,23]);
  assert.equal(P.stockOf(d,'SNACK',P.shift(day,1)),2);
  assert.equal(P.sum(d.moves.filter(m=>m.ref===s.id),m=>m.amount),1932);
});
