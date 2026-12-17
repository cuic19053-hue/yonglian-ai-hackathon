import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';

const date='2026-12-17';
const tickets=(db,rows,platform='美团')=>P.importRows(db,platform,[P.templates[0],...rows],undefined,'林晓','跨日.csv',date);
const row=(code,day='2026-12-14')=>[code,day,'成人','4','120','0','0'];

test('单批千行跨三日，重传不重复入账，百笔退款使三张交接表全部提示换版',()=>{
  const d=P.seed(date);
  const rows=Array.from({length:1000},(_,i)=>['B'+i,'2026-12-'+(i%3+10),'成人','3','19.99','0','0']);
  const list=tickets(d,rows);
  const repeat=P.preview(d,'美团',[P.templates[0],...rows],undefined,date);
  assert.equal(repeat.filter(x=>x.kind==='duplicate').length,1000);
  P.review(d,list.map(o=>o.id),'submit','周宁');
  const batch=list[0].source.batch,groups=P.workGroups(d.orders,'林晓','mine',batch,'batch');
  assert.deepEqual(groups.map(g=>g.orders.length),[334,333,333]);
  for(const g of groups){
    const ids=g.orders.map(o=>o.id);
    P.review(d,ids,'approve','林晓');
    P.handover(d,ids,'林晓','财务');
  }
  for(let i=0;i<1000;i+=10)P.refund(d,list[i].id,1,'1.23','改期','周宁','C'+i);
  const journal=P.refundJournal(d);
  assert.equal(P.sum(journal.registered,x=>x.amount),12300);
  assert.equal(P.summary(list).net,1986700);
  assert.equal(d.exports.filter(r=>P.inspectSheet(d,r.id).changed>0).length,3);
  assert.equal(P.sum(P.workGroups(d.orders,'周宁','open',batch,'batch'),g=>g.orders.length),100);
});

test('跨日按导入批号、日期和提交人分组，复核后只交接本组',()=>{
  const d=P.seed(date);
  const [a,b,c,x]=tickets(d,[row('WORK-A'),row('WORK-AA'),row('WORK-B','2026-12-15'),row('WORK-C')]);
  const [y]=tickets(d,[row('WORK-A')],'携程');
  const [z]=tickets(d,[row('WORK-Z')]);
  const list=[a,b,c,x,y,z];
  P.review(d,[a.id,c.id,x.id,y.id,z.id],'submit','周宁');
  P.review(d,[b.id],'submit','林晓');
  const groups=P.workGroups(list,'林晓','mine');
  assert.deepEqual(groups.map(g=>g.orders),[[a,x],[y],[z],[c]]);
  assert.equal(P.workGroups(list,'周宁','mine')[0].orders[0],b);
  assert.throws(()=>P.review(d,[a.id,b.id],'approve','林晓'),/自行复核/);
  const ids=groups[0].orders.map(o=>o.id);
  P.review(d,ids,'approve','林晓');
  assert.equal(P.handover(d,ids,'林晓','财务').count,2);
  assert.deepEqual(P.workGroups(list,'林晓','done')[0].orders,[a,x]);
  P.refund(d,a.id,1,'10.01','改期','周宁');
  assert.deepEqual(P.workGroups(list,'周宁','draft')[0].orders,[a]);
  assert.equal(P.workGroups(list,'林晓','pending').length,4);
});

function nightSale(){
  const d=P.seed(date);
  const s=P.sell(d,{YL001:5},'林晓','现金','20','2026-12-16','NIGHT');
  P.returnGoods(d,s.id,0,1,'退货','陈晨','NEXT');
  P.returnGoods(d,s.id,0,1,'退货','陈晨','NEXT');
  s.time='2026-12-16 23:59:59';
  for(const m of d.moves)if(m.ref===s.id)m.time=m.type==='销售'?s.time:'2026-12-17 00:00:00';
  for(const m of d.moves)if(m.ref!==s.id&&m.type==='销售')m.time=m.time.slice(0,10)+' 10:00:00';
  for(const sale of d.sales)if(sale!==s)sale.time=sale.time.slice(0,10)+' 10:00:00';
  return {d,s};
}
test('跨日完整单号不夹带同前缀，按批号不匹配同名文件和别批订单号',()=>{
  const d=P.seed(date);
  const [a,b]=tickets(d,[row('WORK-A'),row('WORK-AA')]);
  const [x]=tickets(d,[row(a.source.batch)]);
  const [y]=tickets(d,[row('WORK-A')],'携程');
  x.source.file=a.source.batch+'.csv';
  P.review(d,[a.id,b.id,x.id,y.id],'submit','周宁');
  const query=(text,mode)=>P.workGroups(d.orders,'林晓','mine',text,mode).flatMap(g=>g.orders);
  assert.deepEqual(query(' work-a '),[y,a]);
  assert.deepEqual(query('work-a','contains'),[y,a,b]);
  assert.deepEqual(query(a.source.batch,'batch'),[a,b]);
  assert.deepEqual(query(a.source.batch,'code'),[x]);
});
const from='2026-12-16T22:00',edge='2026-12-17T00:00',until='2026-12-17T06:00';
test('现金实收含找零，跨批按一张小票，交班秒只进下一班，重试不加退货',()=>{
  const {d,s}=nightSale();
  const first=P.shiftReport(d,from,edge);
  const second=P.shiftReport(d,edge,until);
  const all=P.shiftReport(d,from,until);
  assert.deepEqual([first.saleCount,first.sold,first.sales,first.net,s.cash],[1,5,1500,1500,2000]);
  assert.equal(first.methods.get('现金'),1500);
  assert.deepEqual([second.returnCount,second.returned,second.net,second.methods.size],[1,1,-300,0]);
  assert.equal(P.shiftReport(d,from,until,'林晓').net,1500);
  assert.equal(P.shiftReport(d,from,until,'陈晨').net,-300);
  assert.equal(all.net,first.net+second.net);
  assert.equal(all.flagged,false);
  const exported=P.parseTable(P.csv(P.shiftRows(all))).slice(1);
  assert.equal(exported.length,3);
  assert.equal(exported[0][8],'退回方式未记录');
  assert.deepEqual(exported.map(row=>row[12]),['YL-01A','YL-01B','YL-01A']);
  assert.equal(exported.reduce((n,r)=>n+Number(r[14]),0),12);
  assert.equal(exported.reduce((n,r)=>n+Number(r[13]),0),4);
  assert.throws(()=>P.shiftReport(d,until,edge),/晚于/);
  assert.throws(()=>P.shiftReport(d,edge,edge),/晚于/);
  assert.throws(()=>P.shiftReport(d,from,''),/完整/);
  assert.throws(()=>P.shiftReport(d,from,'2026-02-30T00:00'),/日期无效/);
});

test('银行卡跨品退两笔，排除报损和进货，旧流水无业务号能追原小票，异常带到导出',()=>{
  const {d}=nightSale();
  const s=P.sell(d,{YL002:3,YL005:2},'周宁','银行卡','',date,'SHOP');
  P.returnGoods(d,s.id,0,1,'退茶','周宁','BACK-A');
  P.returnGoods(d,s.id,1,2,'退冰箱贴','周宁','BACK-B');
  P.writeOff(d,s.lines[0].lot,1,'破损','周宁','LOSS-Q');
  s.time='2026-12-17 04:00:00';
  for(const m of d.moves){
    if(m.ref===s.id){m.time=s.time;delete m.key;}
    if(m.type==='报损'||m.type==='进货')m.time=s.time;
  }
  delete s.key;
  const report=P.shiftReport(d,edge,until,'周宁');
  assert.deepEqual([report.saleCount,report.returnCount,report.net],[1,2,1600]);
  assert.equal(report.methods.get('银行卡'),6000);
  assert.equal(report.list.find(e=>e.type==='销售').key,s.id);
  assert.equal(P.shiftRows(report).length,5);
  d.moves.find(m=>m.ref===s.id).balance++;
  const bad=P.shiftReport(d,edge,until,'周宁');
  assert.ok(bad.flagged);
  assert.ok(P.shiftRows(bad).some(r=>r.at(-1)==='本笔待核'));
});

test('登记逐笔回读，导入累计和旧日志的差额不倒填日期',()=>{
  const d=P.seed(date);
  const [o]=tickets(d,[['CHECK','2026-12-10','成人','5','90.01','1','12.10']]);
  P.refund(d,o.id,1,'20.01','更正','周宁','R-1');
  o.log.at(-1).time='2026-12-11 23:59:59';
  P.refund(d,o.id,1,'20.02','改期','林晓','R-2');
  o.log.at(-1).time='2026-12-12 00:00:00';
  const {registered,undated}=P.refundJournal(d);
  assert.deepEqual(registered.map(r=>[r.version,r.amount]),[[3,2002],[2,2001]]);
  assert.equal(undated.find(r=>r.order===o).amount,1210);
  assert.equal(P.sum([...registered,...undated],r=>r.amount),P.summary(d.orders).ra);
  const csv=P.parseTable(P.csv(P.refundRows(registered)));
  assert.deepEqual(csv[1].slice(1,9),['2026-12-12 00:00:00','美团','CHECK','2026-12-10','1','20.02','3','R-2']);
  delete o.log[1].qty;
  const legacy=P.refundJournal(d);
  assert.equal(legacy.undated.find(r=>r.order===o).amount,3211);
  assert.equal(legacy.registered.length,1);
  o.log[2].amount=6000;
  assert.equal(P.refundJournal(d).registered.length,0);
  assert.match(P.refundJournal(d).undated.find(r=>r.order===o).note,/不符/);
});

test('核对平台累计到全退时只记差额，导出保留问题行证据',()=>{
  const d=P.seed(date);
  const [o]=tickets(d,[row('DIFF')],'携程');
  P.refund(d,o.id,1,'31.01','改期','周宁','R-3');
  P.importRows(d,'携程',[P.templates[0],[...row('DIFF').slice(0,5),'4','120']],undefined,'林晓','退订.csv',date,true);
  const key=d.issues[0].batch+':2';
  P.resolveIssue(d,key,'林晓','核实累计全退',true);
  const {registered}=P.refundJournal(d);
  assert.deepEqual(registered.map(r=>r.amount),[8899,3101]);
  assert.equal(P.refundRows(registered)[1][10],key);
  assert.equal(P.summary([o]).net,0);
  assert.throws(()=>P.resolveIssue(d,key,'林晓','重试',true),/已处理/);
});
