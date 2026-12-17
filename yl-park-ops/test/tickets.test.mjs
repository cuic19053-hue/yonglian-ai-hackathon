import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';

const day='2026-12-15';
const demo=()=>P.seed(day);
const fixture=(i=0,issues=false)=>P.sample(i,day,issues);
function add(db,rows=fixture()){
  return P.importRows(db,'美团',rows,P.guess(rows[0]),'林晓','原始导出.csv',day);
}

test('四个平台列顺序不同，均能识别源字段并保留原始行',()=>{
  const db=demo();
  for(const [i,name] of P.platforms.entries()){
    const rows=P.parseTable(P.csv(fixture(i))), map=P.guess(rows[0]);
    const added=P.importRows(db,name,rows,map,'林晓','演示.csv',day);
    assert.deepEqual(P.summary(added),{count:3,qty:6,amount:30800,rq:1,ra:3000,sold:5,net:27800,refunds:1});
    assert.equal(added[2].source.row,4);
    assert.deepEqual(added[2].source.raw,rows[3]);
    assert.equal(added[2].source.raw[map[2]],'优待票');
    assert.equal(added[2].source.batch,added[0].source.batch);
  }
});

test('CSV 引号、逗号、BOM、换行、制表符与危险公式文本',()=>{
  const row=['甲,乙','含"引号"','第 1 行\n第 2 行','2026-12-15','3'];
  const head=fixture()[0].slice(0,5);
  assert.deepEqual(P.parseTable(P.csv([head,row])),[head,row]);
  assert.deepEqual(P.parseTable(fixture().map(r=>r.join('\t')).join('\r\n')),fixture());
  assert.ok(P.csv([['=1+2','+1','@SUM()','-1',-9]]).includes('"\'=1+2","\'+1","\'@SUM()","\'-1","-9"'));
  assert.throws(()=>P.parseTable('a,b,c,d,e\n"open,1,2,3,4'),/闭合/);
  assert.throws(()=>P.parseTable('a,b,c,d,d\n1,2,3,4,5'),/表头/);
  assert.throws(()=>P.parseTable('a,b,c,d,e\n'),/表头和数据/);
});

test('同平台按订单号去重，同号异值隔离，跨平台同号允许导入',()=>{
  const db=demo(),rows=fixture(0,true),map=P.guess(rows[0]);
  rows[4][0]=rows[4][0].toLowerCase();
  assert.deepEqual(P.preview(db,'美团',rows,map,day).map(x=>x.kind),
    ['ok','ok','ok','duplicate','conflict','error']);
  assert.equal(add(db,rows).length,3);
  const old=structuredClone(db);
  assert.throws(()=>add(db,rows),/没有可导入/);
  assert.deepEqual(db,old);
  assert.equal(P.importRows(db,'携程',rows,map,'林晓','跨平台.csv',day).length,3);
});

test('自定义字段可手动映射，重复列、半组退款列和缺失必填列禁止导入',()=>{
  const db=demo(),rows=[['A','B','C','D','E'],['景区通票','1','F-0001','20.10',day]];
  assert.throws(()=>P.preview(db,'美团',rows,undefined,day),/必填/);
  assert.throws(()=>P.preview(db,'美团',rows,[0,1,2,3,3,-1,-1],day),/重复/);
  assert.throws(()=>P.preview(db,'美团',fixture(),[0,1,2,3,4,5,-1],day),/同时映射/);
  const [x]=P.preview(db,'美团',rows,[2,4,0,1,3,-1,-1],day);
  assert.equal(x.o.amount,2010);assert.equal(x.o.rq,0);
});

test('错误日期、未来订单、超退、列数和精度异常逐行拦截',()=>{
  const db=demo(),[head,row]=fixture();
  const rows=[head,...[[1,'2026-02-29'],[1,'2026-12-16'],[5,'4'],[6,'20'],[4,'1.234'],[3,'1.5'],[0,'']].map(([i,v])=>row.with(i,v)),row.slice(1)];
  assert.ok(P.preview(db,'美团',rows,P.guess(head),day).every(x=>x.kind==='error'));
  assert.equal(P.dateOf('2024/2/29 00:21:36'),'2024-02-29');
  assert.equal(P.money('￥1,234.09'),123409);
  assert.throws(()=>P.money('-20'));
  assert.throws(()=>P.money('1e4'));
});

test('分组净额与明细守恒，多日多平台不串单',()=>{
  const db=demo(),rows=fixture();
  rows[1][1]='2026-12-14';add(db,rows);
  for(const byTicket of [true,false]){
    const grouped=P.groupRows(db.orders,byTicket);
    assert.equal(P.sum(grouped,g=>g.net),P.summary(db.orders).net);
    assert.equal(P.sum(grouped,g=>g.sold),P.summary(db.orders).sold);
    assert.equal(grouped.find(g=>g.day==='2026-12-14').net,12000);
  }
});

test('双人复核不可越级，不可自审，混合状态批量提交失败不产生部分更改',()=>{
  const db=demo(),[o,other]=add(db),ids=[o.id];
  assert.throws(()=>P.handover(db,ids,'林晓','财务组'),/已复核/);
  P.review(db,ids,'submit','林晓');
  const before=structuredClone(db);
  assert.throws(()=>P.review(db,ids,'approve','林晓'),/不能自行/);
  assert.throws(()=>P.review(db,[other.id,o.id],'submit','周宁'),/状态/);
  assert.throws(()=>P.review(db,ids,'reject','周宁',' '),/退回原因/);
  assert.deepEqual(db,before);
  P.review(db,ids,'reject','周宁','请核对退款');
  assert.equal(o.state,'rejected');
  P.review(db,ids,'submit','林晓','已核实');
  P.review(db,ids,'approve','周宁');
  assert.equal(o.state,'approved');
  assert.equal(o.log.length,5);
});

test('部分退款后失效原复核，历史交接快照保持不变，再次交接版本增加',()=>{
  const db=demo(),[o]=add(db),ids=[o.id];
  const hand=()=>{
    P.review(db,ids,'submit','林晓');
    P.review(db,ids,'approve','周宁');
    return P.handover(db,ids,'周宁','财务组');
  };
  const first=hand(), snapshot=P.csv(P.handoverRows(first));
  P.refund(db,o.id,1,'60.01','平台实退','林晓');
  assert.equal(o.state,'draft');assert.notEqual(o.handed,o.version);
  assert.throws(()=>P.handover(db,ids,'林晓','财务组'),/复核/);
  const second=hand();
  assert.equal(first.net,12000);assert.equal(second.net,5999);
  assert.equal(second.rows[0][13],2);
  assert.equal(second.rows[0][12],'周宁');
  assert.equal(P.csv(P.handoverRows(first)),snapshot);
  assert.equal(P.handoverRows(second)[0].length,P.handoverRows(second)[1].length);
});

test('拒绝超额、全退未退清、空原因和重复全退',()=>{
  const db=demo(),[o]=add(db);
  const refund=(q,a,r='退票')=>P.refund(db,o.id,q,a,r,'林晓');
  for(const fields of [[3,60],[2,60],[1,120],[2,120.01],[1,60,'']])assert.throws(()=>refund(...fields));
  assert.equal(o.version,1);
  refund(2,120);
  assert.equal(P.summary([o]).net,0);
  assert.throws(()=>refund(1,60));
});
