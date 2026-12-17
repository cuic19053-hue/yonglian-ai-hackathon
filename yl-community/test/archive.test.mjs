import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../core.js';
import archive from '../archive.js';

const reload=db=>archive.decode('\uFEFF'+JSON.stringify(db));
function extended() {
  const db=C.seed();
  const f={source:'现场上报',area:'邻里中心',spot:'B座',type:'张贴广告',text:'商业海报',at:C.fmt(db.now)};
  const x=C.report(db,f);
  C.report(db,{...f,text:'楼门刚贴的宣传单',relation:{id:x.id,kind:'同一事件',note:'已核对',confirm:true}});
  C.change(db,x.id,{action:'指派',team:'环境组',due:C.fmt(db.now+1),note:'处理'});
  db.now+=15;
  C.change(db,x.id,{action:'提交整改',note:'完成'});
  C.duty(db,'BG-4',{action:'人工核实',result:'在岗已核实',confirm:true,note:'已核实'});
  C.duty(db,'BG-4',{action:'登记申诉',confirm:true,note:'需另查'});
  C.reviewOrder(db,'YL-018',{target:'YL-015',kind:'信息不足',note:'缺少回执',confirm:true});
  const input=C.example(db.now,true);
  C.ingest(db,input+'\n'+input.split('\r\n')[1],'批次2.csv',{skipReplays:true});
  return db;
}
test('交班副本保留重传原文、关联、申诉及复核，副本可独立推进',()=>{
  const db=extended(), other=reload(db);
  assert.deepEqual(other,db);
  other.now+=1440;
  assert.notEqual(other.now,db.now);
  assert.equal(C.shiftInfo(other.shifts[3],other.now).alarm,true);
  assert.equal(C.patrolAnalysis(other).rows[0].trace.lateRounds[0].late,14);
});

test('旧 v1 缺少新字段可打开并继续办理',()=>{
  const db=C.seed();
  delete db.replayBatches; delete db.orderReviews;
  for (const x of db.cases) {
    delete x.reporter;
    for (const l of x.log) { delete l.due; delete l.lateMinutes; }
  }
  for (const x of db.shifts) delete x.created;
  assert.deepEqual(reload(db),db);
  const legacy=reload(db);
  C.change(legacy,'XC-0008',{action:'提交整改',note:'处理完毕'});
  assert.equal(C.trace(C.byId(reload(legacy).cases,'XC-0008'),legacy.now).lateRounds[0].late,20);
});

test('逐项到场核实不能用缺少原因的记录结案，旧班次首次分项后也受保护',()=>{
  for (const legacy of [true,false]) {
    const db=C.seed(), x=db.shifts[0];
    if (legacy) {
      delete x.created;
      x.log.push({at:db.now,action:'人工核实',result:'已交主管跟进',text:'原记录'});
      assert.equal(C.shiftInfo(reload(db).shifts[0],db.now).alarm,true);
    }
    const act=(result,extra={})=>C.duty(db,x.id,{action:'人工核实',note:'核对记录',result,confirm:true,...extra});
    act('需到场复核');
    act('在岗已核实',{site:true});
    assert.deepEqual(reload(db),db);
    const checked=x.log.at(-1);
    delete checked.site;
    assert.throws(()=>reload(db),/缺少到场确认/);
    delete checked.issue;
    assert.throws(()=>reload(db),/缺少核实原因/);
    checked.issue='迟报';
    checked.site=true;
    checked.result='现场问题已处理';
    assert.throws(()=>reload(db),/核实原因与结论不符/);
    checked.result='在岗已核实';
    act('',{action:'登记申诉'});
    act('在岗已核实');
    assert.deepEqual(reload(db),db);
    x.log.at(-1).site=true;
    assert.throws(()=>reload(db),/无对应安排/);
  }
});

test('损坏、跨点位关联、缺少依据、错误时间或编号不应带入台账',()=>{
  assert.throws(()=>archive.decode('{"version":'),/无法打开副本/);
  for (const breakData of [
    d=>d.version++, d=>d.cases[0].spot='另一处',d=>d.cases[0].link.note='伪造',
    d=>d.cases[0].link.id=d.cases[0].id,d=>d.cases[1].due++,d=>d.cases[1].log.at(-1).lateMinutes++,
    d=>d.cases[1].state='已归档',d=>d.shifts[0].signed=d.now,d=>d.shifts[3].log[1].issue='巡检 #99',
    d=>d.shifts[0].post=d.shifts[1].post,d=>d.orders[0].raw='缺失',d=>d.orders[0].line=d.orders[1].line,
    d=>d.orderReviews[0].target='YL-017',d=>d.replayBatches[0].rows[0].keptLine++,
    d=>d.shifts[0].person='未知代号', d=>d.orders[0].node='已办结'
  ]) {
    const db=extended();
    breakData(db);
    assert.throws(()=>reload(db),/无法打开副本/,String(breakData));
  }
});
