import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';

const day='2026-12-14';
function setup(code='SAME-08', qty=2, amount='120.00') {
  const db=P.seed('2026-12-17');
  const row=[code,day,'门票,成人',String(qty),amount,'0','0'];
  const rows=[P.templates[0],row,row.with(0,code.toLowerCase()),row.with(4,'125')];
  const add=(p,r)=>P.importRows(db,p,r,P.guess(rows[0]),'林晓','合成,"12".csv','2026-12-17')[0];
  const a=add('美团',rows),b=add('携程',rows.slice(0,2));
  const issue=(...orders)=>{
    const ids=orders.map(o=>o.id);
    P.review(db,ids,'submit','林晓');
    P.review(db,ids,'approve','周宁');
    return P.handover(db,ids,'周宁','财务组');
  };
  const first=issue(a,b);
  return {db,a,b,first,issue,file:P.csv(P.handoverRows(first))};
}
test('不同平台同号分开比对，旧表停用，重新交接后整表覆盖，回执随下次退款失效',()=>{
  const {db,a,b,first,file,issue}=setup();
  assert.equal(db.orders.length,26);
  assert.equal(P.verifySheet(db,file).net,24000);
  assert.throws(()=>P.handover(db,[b.id],'林晓','重复接收人'),/已交接/);
  P.refund(db,a.id,1,'60','部分退','林晓');
  const v=P.verifySheet(db,file);
  assert.equal(v.stale,1);
  assert.equal(v.current.net,18000);
  assert.equal(v.complete,false);
  assert.throws(()=>P.reuseRows(db,first.id),/暂停/);
  const second=issue(a);
  const corrected=P.csv(P.reuseRows(db,first.id));
  const check=P.verifySheet(JSON.parse(JSON.stringify(db)),corrected);
  assert.equal(check.stale,0);
  assert.equal(check.net,18000);
  assert.deepEqual(P.parseTable(corrected).slice(1).map(r=>[r[1],r[13],r[17],r[22]]),
    [['美团','2',second.id,first.id],['携程','1',first.id,first.id]]);
  P.acknowledge(db,first.id,check.signature,'接收甲','周宁');
  assert.equal(P.verifySheet(db,file).ack.contact,'接收甲');
  assert.throws(()=>P.acknowledge(db,first.id,check.signature,'重复','周宁'),/已登记/);
  P.refund(db,a.id,1,'60','全退','林晓');
  assert.equal(P.verifySheet(db,corrected).stale,1);
  assert.equal(P.verifySheet(db,file).ack,undefined);
  issue(a);
  assert.throws(()=>P.acknowledge(db,first.id,check.signature,'过时','周宁'),/版本/);
  assert.equal(P.verifySheet(db,P.csv(P.reuseRows(db,first.id))).net,12000);
  assert.equal(P.csv(P.handoverRows(first)),file);
});
test('混合已交接和待交接不得部分写入，审批完成仍须重新交接',()=>{
  const {db,a,b,first}=setup('0000777777777777777',3,'30.01');
  P.refund(db,b.id,1,'10.01','按实退分摊','林晓');
  P.review(db,[b.id],'submit','林晓');
  P.review(db,[b.id],'approve','周宁');
  const before=structuredClone(db);
  assert.throws(()=>P.handover(db,[b.id,a.id],'周宁','财务'),/已交接/);
  assert.deepEqual(db,before);
  assert.throws(()=>P.reuseRows(db,first.id),/暂停/);
  P.handover(db,[b.id],'周宁','财务');
  const v=P.verifySheet(db,P.csv(P.reuseRows(db,first.id)));
  assert.equal(v.net,5001);
  assert.equal(v.sold,5);
});
test('核验拒绝修改金额、删行、拼接和同号异存档，接受旧版原件和行尾转换',()=>{
  const {db,first,file}=setup('=X+1');
  const parts=file.split('\r\n');
  for(const bad of [file.replace('120.00','160.00'),parts.slice(0,2).join('\n'),
      [parts[0],parts[1],parts[1]].join('\n'),file.replaceAll(first.token,'fake'),setup('=X+1').file]) {
    assert.throws(()=>P.verifySheet(db,bad),/不符/);
  }
  assert.equal(P.verifySheet(db,parts.join('\n')+'\n').stale,0);
  delete first.token;
  const legacy=P.csv(P.handoverRows(first));
  assert.equal(P.parseTable(legacy)[0].length,21);
  assert.equal(P.verifySheet(db,legacy).stale,0);
  assert.equal(P.verifySheet(db,P.csv(P.reuseRows(db,first.id))).stale,0);
});
test('交接跨导入批次超过一千行可回读，票务入口仍保留上限',()=>{
  const db=P.seed(day), h=P.templates[0],ids=[];
  for(const n of [1,2]){
    const rows=[h,...Array.from({length:501},(_,i)=>[n+'-'+i,day,'票','1','1','0','0'])];
    ids.push(...P.importRows(db,'美团',rows,P.guess(h),'林晓','表.csv',day).map(o=>o.id));
  }
  P.review(db,ids,'submit','林晓');P.review(db,ids,'approve','周宁');
  const file=P.csv(P.handoverRows(P.handover(db,ids,'周宁','财务')));
  assert.throws(()=>P.parseTable(file),/1000/);
  assert.equal(P.verifySheet(db,file).net,100200);
});
