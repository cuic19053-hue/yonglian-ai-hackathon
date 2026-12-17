import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../core.js';
import '../export.js';
const C=globalThis.YLCulture, X=globalThis.YLExport;
const day='2026-12-17';
const staff={owner:'模拟负责人',note:'核对演示凭据'};
function setup(state=C.empty()){
  return {
    get s(){return state},
    get(id){return C.get(state,'events',id)},
    run(op,p,today=day){
      const {next,row}=C.transact(state,op,{...staff,...p},today);
      state=next;
      return row.id;
    }
  };
}
function social(){
  const a=setup(),{run}=a;
  const clubId=run('club',{name:'手作社',limit:'100.05'});
  const members=['K01','K02','K03'].map(code=>{
    const id=run('member',{clubId,name:'模拟'+code,code});
    run('admit',{id,result:'通过'});return id;
  });
  const event=(time,amount=0,date=day,cap=3)=>{
    const id=run('event',{clubId,time,place:'工坊',name:time+'体验课',date,cap,budget:amount});
    run('audit',{id,result:'通过',amount});
    return id;
  };
  return {a,run,clubId,members,event};
}
test('水乡戏曲社原输入复算，未结项新增参与使现场 75% → 100%，年评仍为 75 分',()=>{
  const a=setup(C.seed(day)),{run}=a;
  const {id,clubId}=a.s.events.find(e=>e.name==='越剧唱腔研习');
  const memberId=C.active(a.s,clubId).find(m=>!a.s.events.some(e=>e.status==='已结项'&&e.signs.some(x=>x.memberId===m.id))).id;
  const metrics=()=>{
    const d=C.stats(a.s,'2026',clubId);
    return [d.attendance,d.rate,d.eligibleAttendance,d.eligibleRate,C.evaluate(a.s,'2026',clubId,5).score];
  };
  assert.deepEqual(metrics(),[4,.75,3,.75,75]);
  run('check',{id,memberId});
  assert.deepEqual(metrics(),[5,1,3,.75,75]);
  const signId=a.get(id).signs.at(-1).id;
  run('uncheck',{id,signId});
  assert.deepEqual(metrics(),[4,.75,3,.75,75]);
  assert.throws(()=>run('uncheck',{id,signId}),/已处理/);
  run('check',{id,memberId});
  assert.throws(()=>run('uncheck',{id,signId}),/已处理/);
  assert.equal(C.signHistory(a.get(id)).at(-2).source,signId);
});
test('两场结项一场未结项，去重签到与取消、费用、年评快照可独立复算',()=>{
  const {a,run,clubId,members,event}=social();
  const one=event('09:00','56.20'),two=event('10:00'),three=event('11:00',0,day,1);
  run('check',{id:one,memberId:members[0]});
  run('check',{id:two,memberId:members[0]});
  run('check',{id:three,memberId:members[1]});
  const cost=run('cost',{id:one,name:'手工纸',amount:'46.01'});
  const review={clubId,year:'2026',manual:3};
  assert.throws(()=>run('review',review),/至少一项/);
  run('close',{id:one});run('close',{id:two});
  assert.throws(()=>run('uncheck',{id:one,memberId:members[0]}),/未结项/);
  run('review',review);
  const r=a.s.reviews[0], before=structuredClone(r);
  assert.equal(r.score,51);
  assert.equal(r.metrics.unique,1);
  assert.equal(r.metrics.attendance,2);
  assert.equal(r.metrics.liveAttendance,3);
  assert.deepEqual(r.basis.events.find(e=>e.id===one).costs,[cost]);
  assert.equal(r.basis.events.find(e=>e.id===three).signs.length,0);
  assert.equal(r.metrics.spent,4601);
  assert.equal(r.metrics.budget,5620);
  assert.equal(C.reviewStatus(a.s,r),'依据一致');
  run('uncheck',{id:three,memberId:members[1]});
  assert.throws(()=>run('close',{id:three}),/至少一人/);
  run('check',{id:three,memberId:members[2]});
  run('close',{id:three});
  assert.deepEqual(before,a.s.reviews[0]);
  assert.equal(C.reviewStatus(a.s,r),'依据有变');
  run('review',review);
  assert.deepEqual(a.s.reviews.map(r=>r.score),[75,51]);
  const csv=X.data(a.s,2026);
  assert.equal(csv['年评依据'].length,7);
  assert.equal(csv['签到明细'].length,4);
  assert.ok(!csv['签到明细'].some(r=>r.includes('K02')));
  assert.ok(csv['签到变更'].some(r=>r.includes('K02')&&r.includes('取消签到')));
  assert.equal(csv['总部汇总'][1][12],75);
});
test('v1 年评不按新会员或当前状态回填，旧签到能撤销并追溯',()=>{
  const s=C.validate(JSON.parse(readFileSync(new URL('./fixtures/v1.json',import.meta.url),'utf8')));
  const a=setup(s),e=s.events.find(x=>x.status==='已批准');
  a.run('uncheck',{id:e.id,signId:C.signId(e,e.signs[0])});
  assert.equal(C.reviewStatus(a.s,s.reviews[0]),'旧版快照');
  assert.deepEqual(a.s.reviews,s.reviews);
  assert.ok(X.data(a.s,2026)['年评依据'][1].includes('旧版仅有汇总'));
  assert.ok(C.signHistory(a.get(e.id))[0].legacy);
});
test('同年改期保持原审与费用，有效签到先归零再逐人确认。换手不改申请人',()=>{
  const {a,run,clubId,members,event}=social();
  const id=event('09:00','65.80');
  run('check',{id,memberId:members[0]});
  run('check',{id,memberId:members[1]});
  const ids=a.get(id).signs.map(x=>x.id);
  const voucher=run('cost',{id,amount:'23.15',name:'绳线'});
  const old=structuredClone(a.get(id));
  const reschedule={id,date:'2026-12-18',time:'10:30',place:'临时厅'};
  assert.throws(()=>run('reschedule',{id,date:day,time:'09:00',place:'工坊'}),/请修改/);
  run('reschedule',reschedule);
  const live=()=>C.stats(a.s,2026,clubId);
  assert.deepEqual([live().attendance,live().waiting,live().budget,live().spent],[0,2,6580,2315]);
  assert.equal(a.get(id).auditor,old.auditor);
  assert.throws(()=>run('confirmSign',{id,signId:ids[0]}),/活动当天/);
  assert.throws(()=>run('check',{id,memberId:members[0]},reschedule.date),/复核/);
  run('transfer',{id,successor:'模拟乙'});
  assert.equal(a.get(id).owner,old.owner);
  assert.equal(C.ownerOf(a.get(id)),'模拟乙');
  assert.throws(()=>run('transfer',{id,successor:'模拟乙'}),/相同/);
  run('uncheck',{id,signId:ids[1]});
  assert.throws(()=>run('uncheck',{id,signId:ids[1]}),/已处理/);
  assert.throws(()=>run('close',{id},reschedule.date),/逐人/);
  run('confirmSign',{id,signId:ids[0]},reschedule.date);
  assert.throws(()=>run('confirmSign',{id,signId:ids[0]},reschedule.date),/已处理/);
  assert.deepEqual([live().attendance,live().waiting,live().eligibleAttendance],[1,0,0]);
  run('close',{id},reschedule.date);
  assert.equal(live().eligibleAttendance,1);
  assert.deepEqual(a.get(id).settlement.costs,[voucher]);
  assert.throws(()=>run('reschedule',reschedule),/未结项/);
  assert.throws(()=>run('transfer',{id,successor:'模拟丙'}),/未结项/);
});
test('跨年复核按审核时余额控制，未通过前只占原年，审批后原年释放且签到待复核',()=>{
  const {a,run,clubId,members,event}=social();
  const id=event('09:00','100.05'),date='2027-01-03';
  const amounts=()=>[2026,2027].map(y=>C.stats(a.s,y,clubId).budget);
  run('check',{id,memberId:members[1]});
  run('reschedule',{id,date,time:'09:00',place:'甲厅'});
  const requestId=a.get(id).changeRequest.id;
  assert.deepEqual(amounts(),[10005,0]);
  assert.equal(a.get(id).date,day);
  assert.equal(C.pending(a.s).filter(t=>t.op==='changeAudit').length,1);
  assert.throws(()=>run('cost',{id,name:'用纸',amount:1}),/跨年/);
  assert.throws(()=>run('close',{id}),/跨年/);
  event('11:00','13.01',date);
  const approve={id,result:'通过',requestId,amount:'87.05'};
  assert.throws(()=>run('changeAudit',approve),/年度余额/);
  assert.deepEqual(amounts(),[10005,1301]);
  run('changeAudit',{...approve,amount:'87.04',owner:'总部乙'});
  assert.deepEqual(amounts(),[0,10005]);
  assert.equal(a.get(id).date,date);
  assert.equal(a.get(id).changes[1].originalAudit.approved,10005);
  assert.equal(a.get(id).auditor,'总部乙');
  assert.equal(C.stats(a.s,2027,clubId).waiting,1);
  assert.equal(C.stats(a.s,2027,clubId).attendance,0);
  assert.equal(C.pending(a.s).length,0);
  assert.throws(()=>run('changeAudit',approve),/已处理/);
});
test('跨年目标被占用或原年已支出时不自动迁移，保留原审批与凭据',()=>{
  const {a,run,event}=social();
  const id=event('09:00',80),date='2027-01-03';
  const next={id,date,time:'11:00',place:'工坊'};
  run('reschedule',next);
  const requestId=a.get(id).changeRequest.id;
  event('11:00',0,date);
  assert.throws(()=>run('changeAudit',{id,result:'通过',amount:80}),/已有活动/);
  run('changeAudit',{id,result:'驳回'});
  run('cost',{id,name:'线材',amount:'0.01'});
  run('reschedule',{...next,place:'新工坊'});
  assert.throws(()=>run('changeAudit',{id,requestId,result:'驳回'}),/已变化/);
  assert.throws(()=>run('changeAudit',{id,result:'通过',amount:80}),/原年已有支出/);
  assert.equal(C.pending(a.s)[0].urgent,true);
  run('changeAudit',{id,result:'驳回'});
  assert.equal(C.stats(a.s,2026).spent,1);
  assert.equal(C.stats(a.s,2027).spent,0);
  assert.equal(a.get(id).date,day);
  assert.equal(a.get(id).approved,8000);
});
