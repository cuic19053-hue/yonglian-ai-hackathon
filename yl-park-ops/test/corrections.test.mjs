import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../core.js';
import E from '../exchange.js';
import C from '../corrections.js';

const day='2026-12-17';
function fixture(){
  const d=P.seed(day), receiver=P.seed(day);
  function pass(list){
    const ids=list.map(o=>o.id);
    P.review(d,ids,'submit','林晓');
    P.review(d,ids,'approve','周宁');
    return P.handover(d,ids,'周宁','财务早班');
  }
  const [a,b]=P.importRows(d,'美团',[P.templates[0],['WORK-A','2026-12-14','成人','4','120','0','0'],
    ['WORK-AA','2026-12-14','成人','2','60','0','0']],undefined,'林晓','04.csv',day);
  const first=pass([a,b]),csv=P.csv(P.handoverRows(first));
  const refund=(amount,qty=1)=>P.refund(d,a.id,qty,amount,'改期','林晓','R-'+a.version);
  const issue=()=>C.issue(d,first.id);
  return {d,a,b,first,csv,receiver,pass,refund,issue};
}

test('两次部分退款再全退，重放、跳版、刷新后回退均不多扣，整表及回执可核验',async()=>{
  const {d,a,b,first,csv,receiver,pass,refund,issue}=fixture();
  const before=structuredClone(receiver);
  await assert.rejects(issue(),/没有变更/);
  const packets=[],results=[];
  for(const [i,amount] of ['30.01','29.98','60.01'].entries()){
    refund(amount,i===2?2:1);
    await assert.rejects(issue(),/待复核/);
    pass([a]);
    const packet=await issue(),plan=await C.preview(receiver,csv,packet);
    packets.push(packet);results.push(plan.result);
    assert.equal(plan.lines.length,1);
    assert.equal(plan.affected,1);
    assert.equal(plan.lines[0].steps.length,i+1);
    assert.equal(plan.lines[0].line,2);
    assert.equal(packet.includes(b.code),false);
    assert.equal(plan.result,P.csv(P.reuseRows(d,first.id)));
    assert.equal(plan.after,[14999,12001,6000][i]);
    assert.equal(P.verifySheet(d,plan.result).stale,0);
  }
  assert.deepEqual(receiver,before);
  const plan=await C.preview(receiver,csv,packets[0]);
  assert.equal(C.receive(receiver,plan,'财务').delta,-3001);
  assert.equal(C.receive(receiver,plan,'财务').delta,0);
  const reopened=JSON.parse(JSON.stringify(receiver));
  const replay=await C.preview(reopened,csv,packets[0]);
  assert.equal(replay.already,true);
  assert.equal(replay.delta,0);
  const jump=await C.preview(reopened,csv,packets[2]);
  assert.deepEqual([jump.before,jump.delta,jump.after],[14999,-8999,6000]);
  assert.match(jump.lines[0].action,/撤回旧行/);
  const alt=await C.preview(reopened,results[0],packets[2]);
  assert.equal(alt.delta,jump.delta);
  assert.equal(C.receive(reopened,jump,'财务').delta,-8999);
  assert.equal(C.receive(reopened,alt,'财务').delta,0);
  assert.equal(reopened.correctionHistory.length,2);
  assert.equal(P.sum(reopened.correctionHistory,x=>x.delta),-12000);
  await assert.rejects(C.preview(reopened,csv,packets[1]),/回退|落后/);
  assert.equal((await C.preview(reopened,csv,packets[2])).delta,0);
  const replay4=await C.preview(reopened,results[0],packets[2]);
  const copy=C.receiptReport(replay4,reopened.correctionHistory[0]);
  assert.equal(copy[1][14],-89.99);
  assert.deepEqual(copy,C.receiptReport(jump,reopened.correctionHistory[0]));
  assert.throws(()=>C.receiptReport(replay4,reopened.correctionHistory[1]),/不符/);
  const ack=await E.receipt(jump.view,'复核乙');
  assert.equal((await E.readReceipt(d,first.id,ack)).contact,'复核乙');
  for(const k of ['orders','sales','lots','moves','exports'])assert.deepEqual(reopened[k],before[k]);
});

test('独立变体：跨平台同号、前导零和已含退款的原件，逐行合并两笔，漏看过的中间版不视为接收',async()=>{
  const {d,pass,receiver}=fixture();
  const [m,other]=P.importRows(d,'美团',[P.templates[0],['0007',day,'半日','4','92.01','1','20'],
    ['00070',day,'半日','1','18.76','0','0']],undefined,'林晓','美团甲.csv',day);
  const [x]=P.importRows(d,'携程',[P.templates[1],['0007','双人',day,'66','2','0','0']],undefined,'林晓','携程乙.csv',day);
  const root=pass([m,other,x]),file=P.csv(P.handoverRows(root));
  P.refund(d,x.id,1,'31','跨渠道同号','林晓','X1');
  pass([x]);
  const stage=await C.preview(receiver,file,await C.issue(d,root.id));
  E.remember(receiver,stage.view.ref);
  P.refund(d,m.id,3,'72.01','取消','林晓','M1');
  pass([m]);
  const p=await C.preview(receiver,file,await C.issue(d,root.id));
  assert.deepEqual([p.before,p.delta,p.after,p.affected],[15677,-10301,5376,2]);
  assert.deepEqual(p.lines.map(l=>[l.line,l.target[1],l.target[2],l.delta]),[[2,'美团','0007',-7201],[4,'携程','0007',-3100]]);
  assert.equal(p.result,P.csv(P.reuseRows(d,root.id)));
  assert.deepEqual(P.parseTable(p.result,true)[2].slice(0,22),P.parseTable(file,true)[2].slice(0,22));
  C.receive(receiver,stage,'乙');
  assert.throws(()=>C.receive(receiver,p,'乙'),/记录已变化/);
  const fresh=await C.preview(receiver,file,await C.issue(d,root.id));
  assert.deepEqual([fresh.before,fresh.delta,fresh.after,fresh.affected],[12577,-7201,5376,1]);
  C.receive(receiver,fresh,'乙');
  assert.equal(P.sum(receiver.correctionHistory,h=>h.delta),-10301);
});

test('以近期覆盖表为起点，只减尚未体现在文件里的部分，不依赖金额相等猜重',async()=>{
  const {a,csv,receiver,pass,refund,issue}=fixture();
  refund('15');pass([a]);
  const base=(await C.preview(receiver,csv,await issue())).result;
  refund('15');refund('15');pass([a]);
  const next=await issue(),plan=await C.preview(receiver,base,next);
  assert.deepEqual([plan.before,plan.delta,plan.after],[16500,-3000,13500]);
  assert.equal(plan.lines[0].basis,2);
  const line=P.parseTable(P.csv(C.report(plan)))[1];
  assert.equal(line[14],'-30');
  assert.doesNotMatch(line[18],/R-1/);
  assert.match(line[18],/R-2/);
  C.receive(receiver,plan,'乙');
  assert.equal((await C.preview(receiver,csv,next)).delta,0);
});

test('错档、删行、改动未变行、交换同前缀单号、篡改包及缺证据全都拦截',async()=>{
  const {d,a,csv,receiver,pass,refund,issue}=fixture();
  refund('30.01');pass([a]);
  const packet=await issue();
  for(const file of [fixture().csv,csv.split('\r\n').slice(0,2).join('\n'),csv.replace('WORK-AA','OTHER'),csv.replace('WORK-A','WORK-X')]){
    await assert.rejects(C.preview(receiver,file,packet));
  }
  await assert.rejects(C.preview(receiver,csv,packet.replace('3001','3101')),/摘要/);
  const {data}=JSON.parse(packet);
  data.changes[0].steps[0].amount++;
  await assert.rejects(C.preview(receiver,csv,await E.encode(data)),/净额/);
  assert.equal(receiver.correctionHeads,undefined);
  const log=a.log.find(l=>l.version===2);
  delete log.amount;
  await assert.rejects(issue(),/不完整/);
  assert.equal(P.auditStock(d).flagged.length,0);
});

test('换用新交接号也按同一业务行防重，已知旧范围版本不能回退',async()=>{
  const {d,a,csv,receiver,pass,refund,issue}=fixture();
  refund('30.01');
  const second=pass([a]),otherFile=P.csv(P.handoverRows(second));
  const p2=await issue();
  const old=await C.preview(receiver,csv,p2);
  C.receive(receiver,old,'乙');
  refund('29.98');pass([a]);
  const otherPacket=await C.issue(d,second.id);
  const p3=await issue(),a3=await C.preview(receiver,csv,p3),b3=await C.preview(receiver,otherFile,otherPacket);
  assert.equal(a3.delta,b3.delta);
  C.receive(receiver,b3,'乙');
  await assert.rejects(E.verify(receiver,old.result,old.reference),/落后于已接收/);
  assert.ok((await E.verify(receiver,a3.result,a3.reference)).match);
  assert.equal(C.receive(receiver,a3,'乙').delta,0);
  assert.equal((await C.preview(receiver,csv,p3)).delta,0);
  await assert.rejects(C.preview(receiver,csv,p2),/回退/);
});

test('另一交接范围中的未变行已覆盖该退款时，回到原范围不二次扣减',async()=>{
  const {d,a,csv,receiver,pass,refund,issue}=fixture();
  refund('30.01');
  const [x]=P.importRows(d,'美团',[P.templates[0],['ROW-NEW',day,'成人','2','45','0','0']],undefined,'林晓','n.csv',day);
  const second=pass([a,x]),original2=P.csv(P.handoverRows(second)),packet=await issue();
  await assert.rejects(C.preview(receiver,csv.replace('禁止累加','请累加'),packet),/复用提示/);
  P.refund(d,x.id,1,'20','调整','林晓','RX');
  pass([x]);
  const combined=await C.preview(receiver,original2,await C.issue(d,second.id));
  assert.equal(combined.lines[0].target[2],'ROW-NEW');
  C.receive(receiver,combined,'乙');
  const back=await C.preview(receiver,csv,packet);
  assert.deepEqual([back.before,back.delta,back.after,back.affected],[14999,0,14999,0]);
  assert.equal(C.receive(receiver,back,'乙').delta,0);
  assert.equal((await C.preview(receiver,csv,packet)).already,true);
  assert.equal(P.sum(receiver.correctionHistory,x=>x.delta),-2000);
});
