import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';
const day='2026-12-14', today='2026-12-17', h=P.templates[0];
const row=['001-X',day,'折扣票','3','30.04','1','10.01'];
const cumulative=row.with(5,'2').with(6,'20.02');
function add(db,rows,p='美团'){
  return P.importRows(db,p,[h,...rows],P.guess(h),'林晓','合成数据.csv',today,true);
}
const keyOf=d=>d.issues[0].batch+':2';

test('保留同文件首单和异常映射，确认纯问题文件不得改票务金额',()=>{
  const d=P.seed(today);
  const [o]=add(d,[row,row,row.with(4,'35'),row.with(1,'错日期')]);
  const g=d.issues[0];
  assert.equal(g.skipped.length,3);
  assert.equal(g.skipped[0].prior.id,o.id);
  assert.equal(g.skipped[0].prior.row,2);
  assert.match(g.skipped[1].reason,/订单原款/);
  assert.equal(g.skipped[2].raw[1],'错日期');
  assert.deepEqual(g.mapping,P.guess(h));
  const old=structuredClone(d.orders);
  assert.equal(add(d,[row]).length,0);
  assert.deepEqual(d.orders,old);
  assert.throws(()=>P.resolveIssue(d,keyOf(d),'周宁','已跳过'),/已处理/);
  const key=g.batch+':4';
  assert.equal(P.issueDetail(d,key).delta,null);
  assert.throws(()=>P.resolveIssue(d,key,'周宁','不能按差额退款',true),/不符合/);
  P.resolveIssue(d,key,'周宁','核对原账保留');
  assert.deepEqual(d.orders,old);
});
test('跨日累计实退只登记增量，历史原单重新复核、不串平台、不重放旧证据',()=>{
  const d=P.seed(today), [a]=add(d,[row]),[b]=add(d,[row],'携程');
  P.review(d,[a.id,b.id],'submit','林晓');P.review(d,[a.id,b.id],'approve','周宁');
  const j=P.handover(d,[a.id,b.id],'周宁','财务');
  add(d,[cumulative]);const key=keyOf(d);
  add(d,[cumulative]);const stale=keyOf(d);
  assert.deepEqual(P.issueDetail(d,key).delta,{qty:1,amount:1001});
  assert.throws(()=>P.resolveIssue(d,key,'林晓','',true),/核对说明/);
  P.resolveIssue(d,key,'林晓','核实平台累计数',true);
  assert.deepEqual([a.version,a.state,a.day,a.rq,a.ra,a.amount-a.ra],[2,'draft',day,2,2002,1002]);
  assert.equal(a.log.at(-1).evidence,key);
  assert.equal(a.log.at(-1).amount,1001);
  assert.equal(b.ra,1001);
  assert.equal(P.inspectSheet(d,j.id).stale,1);
  assert.throws(()=>P.resolveIssue(d,key,'林晓','重复',true),/已处理/);
  assert.throws(()=>P.resolveIssue(d,stale,'林晓','旧记录',true),/有变化/);
  add(d,[cumulative]);
  assert.equal(P.issueDetail(d,keyOf(d)).x.kind,'duplicate');
  add(d,[row]);
  assert.equal(P.issueDetail(d,keyOf(d)).delta,null);
  assert.equal(a.ra,2002);
});
test('原票款、票种、售票日、原张数或单项退数异常都不预填',()=>{
  const d=P.seed(today);add(d,[row]);
  for(const [i,v] of [[1,'2026-12-13'],[2,'票B'],[3,'4'],[4,'35'],[5,'1'],[6,'9.99']]){
    add(d,[cumulative.with(i,v)]);
    assert.equal(P.issueDetail(d,keyOf(d)).delta,null);
  }
});
test('同一订单平台退款单号防重，另一平台同号仍可独立登记',()=>{
  const d=P.seed(today),[a]=add(d,[row]),[b]=add(d,[row],'抖音');
  const refund=o=>P.refund(d,o.id,1,'10.01','实退','林晓','RF-12');
  refund(a);const copy=structuredClone(d);
  assert.throws(()=>refund(a),/已登记/);assert.deepEqual(d,copy);
  refund(b);assert.equal(b.ra,2002);
});
