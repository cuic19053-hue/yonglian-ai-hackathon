import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';
import E from '../exchange.js';

function scenario(){
  const source=P.seed('2026-12-17'),receiver=P.seed('2026-12-17');
  const [a,b]=source.orders.filter(o=>o.state==='approved' && o.qty-o.rq>1);
  const first=P.handover(source,[a.id,b.id],'周宁','财务');
  const old=P.csv(P.handoverRows(first));
  const refund=()=>P.refund(source,a.id,1,'15','合成退款','林晓');
  const reissue=()=>{
    P.review(source,[a.id],'submit','林晓');
    P.review(source,[a.id],'approve','周宁');
    P.handover(source,[a.id],'周宁','财务');
    return P.csv(P.reuseRows(source,first.id));
  };
  return {source,receiver,a,b,first,old,refund,reissue};
}

test('离线接收方只记版本，不复制订单，旧单在重开档后仍不能回退',async()=>{
  const {source,receiver,a,b,first,old,refund,reissue}=scenario();
  const v1=await E.issue(source,first.id);
  for(const word of [a.code,b.code,a.ticket,'林晓','周宁','财务',a.source.file])assert.ok(!v1.includes(word));
  const before=structuredClone(receiver.orders);
  assert.equal((await E.verify(receiver,old,v1)).match,true);
  refund();
  const pending=await E.issue(source,first.id);
  const stop=await E.verify(receiver,old,pending);
  assert.equal(stop.pending,true);
  assert.equal(stop.differences.length,1);
  assert.equal(stop.match,false);assert.equal(stop.net,null);
  await assert.rejects(E.receipt(stop,'接收甲'),/只能/);
  E.remember(receiver,stop.ref);
  await assert.rejects(E.verify(structuredClone(receiver),old,v1),/落后/);
  await assert.rejects(E.verify(source,old,v1),/落后/);
  const updated=reissue(),ready=await E.issue(source,first.id);
  const stale=await E.verify(receiver,old,ready);
  assert.equal(stale.match,false);assert.equal(stale.pending,false);
  const view=await E.verify(receiver,updated,ready);
  E.remember(receiver,view.ref);
  assert.equal(view.match,true);assert.equal(view.net,first.net-1500);
  await assert.rejects(E.verify(receiver,old,pending),/落后/);
  assert.deepEqual(receiver.orders,before);assert.equal(receiver.exports.length,0);
  const ack=await E.receipt(view,'财务甲');
  const result=await E.readReceipt(source,first.id,ack);
  assert.equal(result.contact,'财务甲');
  P.acknowledge(source,first.id,result.signature,result.contact,'周宁');
  await assert.rejects(E.readReceipt(source,first.id,ack),/回执/);
});
test('同号不同档、篡改、删行和旧回执均不能通过',async()=>{
  const {source,receiver,first,old,refund,reissue}=scenario();
  const ref=await E.issue(source,first.id);
  await assert.rejects(E.verify(receiver,old,ref.replace('"replacement": false','"replacement": true')),/摘要/);
  await assert.rejects(E.verify(receiver,scenario().old,ref),/不匹配/);
  await assert.rejects(E.verify(receiver,old.split('\r\n').slice(0,2).join('\n'),ref),/不匹配/);
  assert.equal((await E.verify(receiver,old.replace('财务','其他'),ref)).match,false);
  const initial=await E.verify(receiver,old,ref);
  await assert.rejects(E.receipt(initial,'不适用'),/只能/);
  refund();
  const updated=reissue();
  const view=await E.verify(receiver,updated,await E.issue(source,first.id));
  const ack=await E.receipt(view,'乙');
  await assert.rejects(E.readReceipt(source,first.id,ack.replace('乙','丙')),/摘要/);
  await assert.rejects(E.readReceipt(source,source.exports[0].id,ack),/不属于/);
  P.refund(source,source.orders.find(o=>o.state==='approved'&&o.handed===1).id,1,'12','再退','林晓');
  await assert.rejects(E.readReceipt(source,first.id,ack),/回执/);
});
