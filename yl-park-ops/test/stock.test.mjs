import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';

const day='2026-12-15', user='陈晨', demo=()=>P.seed(day);
const intake={sku:'new01',name:'桂花酥',cost:'2.30',price:'4.99',qty:6,expiry:'2026-12-20',batch:'B1',supplier:'合成供货方'};
const sell=(db,cart)=>P.sell(db,cart,user,'扫码','',day);
const receive=(db,extra={})=>P.receive(db,{...intake,...extra},user,day);
function balance(db){
  for(const l of db.lots){
    let n=0;
    for(const m of db.moves.filter(m=>m.lot===l.id).reverse()){
      n+=m.delta;assert.equal(m.balance,n);assert.ok(n>=0);
    }
    assert.equal(l.stock,n);
  }
}

test('按到期日跨月预警，当天可售，过期库存保留但锁定',()=>{
  for(const [n,kind] of [[-1,'expired'],[0,'near'],[7,'near'],[8,'normal']]){
    assert.equal(P.life({expiry:P.shift('2026-12-29',n)},'2026-12-29').kind,kind);
  }
  const db=demo();
  assert.equal(P.stockOf(db,'YL004',day),24);
  assert.equal(P.stockOf(db,'YL001',P.shift(day,2)),27);
  assert.equal(P.stockOf(db,'YL001',P.shift(day,3)),24);
  assert.equal(P.stockOf(db,'YL005','2030-01-01'),29);
});

test('新建商品、原商品进货、重复批次、过期进货与无效输入',()=>{
  const db=demo(),a=receive(db);
  assert.equal(P.itemOf(db,'NEW01').price,499);
  assert.equal(db.moves[0].amount,-1380);assert.equal(a.stock,6);
  assert.throws(()=>receive(db,{batch:'b1'}),/同名批次/);
  assert.throws(()=>receive(db,{batch:'B2',expiry:'2026-12-14'}),/过期/);
  assert.throws(()=>receive(db,{batch:'B3',qty:-1}),/数量/);
  assert.throws(()=>receive(db,{sku:'A B'}),/编码/);
  assert.throws(()=>receive(db,{batch:'B4',supplier:''}),/供货方/);
  receive(db,{batch:'B5',price:100});
  assert.equal(P.itemOf(db,'NEW01').price,499);
  assert.equal(P.stockOf(db,'NEW01',day),12);
  balance(db);
});

test('优先售近效期，按入库顺序打破并列，无效期最后扣减',()=>{
  const db=demo();
  const last=receive(db,{batch:'A',expiry:''}), a=receive(db,{batch:'B'}),b=receive(db,{batch:'C'});
  const first=receive(db,{batch:'D',expiry:day});
  const sale=sell(db,{NEW01:19});
  assert.deepEqual(sale.lines.map(l=>l.lot),[first.id,a.id,b.id,last.id]);
  assert.equal(last.stock,5);
  assert.equal(sale.amount,9481);
  balance(db);
});

test('购物车跨商品校验失败时不扣任何库存，实收不足也不落单',()=>{
  const db=demo(),before=structuredClone(db);
  assert.throws(()=>sell(db,{YL001:2,YL004:25}),/库存不足/);
  assert.throws(()=>sell(db,{YL001:0}),/数量/);
  assert.throws(()=>sell(db,{}),/添加/);
  assert.throws(()=>P.sell(db,{YL001:2},user,'现金','5.99',day),/实收不足/);
  assert.deepEqual(db,before);
  const sale=P.sell(db,{YL001:2},user,'现金','10.00',day);
  assert.equal(sale.cash-sale.amount,400);
  balance(db);
});

test('跨批销售按小票部分退回，过期后退货不增加可售数量',()=>{
  const db=demo(),sale=sell(db,{YL001:5});
  assert.deepEqual(sale.lines.map(l=>l.qty),[3,2]);
  assert.equal(P.returnGoods(db,sale.id,0,1,'退回原批次',user),300);
  assert.equal(P.stockOf(db,'YL001',day),23);
  assert.equal(P.stockOf(db,'YL001',P.shift(day,3)),22);
  assert.equal(db.moves[0].amount,-300);
  assert.equal(db.moves[0].ref,sale.id);
  assert.throws(()=>P.returnGoods(db,sale.id,0,3,'重复退货',user),/超过/);
  assert.throws(()=>P.returnGoods(db,sale.id,1,1,'',user),/退货原因/);
  assert.throws(()=>P.returnGoods(db,'不存在',0,1,'错误小票',user),/超过/);
  balance(db);
});

test('盘点记录盘盈、盘亏与盘平，账面库存与逐笔流水一致',()=>{
  const db=demo(),lot=receive(db);
  assert.equal(P.countLot(db,lot.id,7,'漏记一件',user),1);
  assert.equal(P.countLot(db,lot.id,7,'复盘',user),0);
  assert.equal(P.countLot(db,lot.id,0,'报损',user),-7);
  assert.deepEqual(db.moves.slice(0,3).map(m=>m.type),['盘亏','盘平','盘盈']);
  assert.throws(()=>P.countLot(db,lot.id,'1.2','非整数',user));
  assert.throws(()=>P.countLot(db,lot.id,3,'',user));
  balance(db);
});
