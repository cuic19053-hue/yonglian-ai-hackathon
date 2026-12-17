import test from 'node:test';
import assert from 'node:assert/strict';
import '../core.js';
import '../export.js';
const C=globalThis.YLCulture,X=globalThis.YLExport,day='2026-12-31';
function setup(){
  let state=C.seed(day);
  function run(op,p,today=day){
    const tx=C.transact(state,op,{owner:'模拟经办',note:'反馈',...p},today);
    state=tx.next;return tx.row.id;
  }
  const show={date:day,name:'同名演出',troupe:'模拟剧团',time:'19:00'};
  const showId=run('show',{...show,place:'甲台'}),other=run('show',{...show,place:'乙台'});
  const memberId=C.active(state)[0].id;
  return {run,get s(){return state},showId,other,memberId};
}
test('同名同时间不同地点按场次查账，收费服务不串场，未评价留空',()=>{
  const a=setup(),{run,showId,other,memberId}=a;
  const serviceId=run('service',{showId,name:'茶座'});
  const payload={serviceId,showId,name:'茶座费',qty:3,price:'10.15'};
  assert.throws(()=>run('charge',{...payload,showId:other}),/不属于本场/);
  const sourceId=run('charge',payload);
  assert.throws(()=>run('ticket',{showId:other,sourceId,memberId}),/不属于本场/);
  const id=run('ticket',{showId,sourceId,memberId});
  const rating={showId,memberId,art:5,interact:4,punctual:3};
  run('rating',rating);
  const member=C.get(a.s,'members',memberId),clubId=a.s.clubs.find(c=>c.id!==member.clubId).id;
  const alias=run('member',{clubId,name:member.name,code:member.code.toLowerCase()});
  run('admit',{id:alias,result:'通过'});
  assert.throws(()=>run('rating',{...rating,memberId:alias}),/已评价/);
  const itemId=a.s.items[0].id,loanId=run('stock',{itemId,type:'出库',qty:3,showId});
  const repair=run('repair',{itemId,loanId,qty:2});
  const one=C.showAccount(a.s,showId),two=C.showAccount(a.s,other);
  assert.deepEqual([one.services.length,one.amount,one.score,one.ratings.length,one.open[0].id],[1,3045,4,1,id]);
  assert.deepEqual([one.out[0].id,one.repairing[0].id],[loanId,repair]);
  assert.deepEqual([two.services.length,two.charges.length,two.score,two.open.length,two.out.length],[0,0,null,0,0]);
  assert.equal(C.analysis(a.s,2026).troupes.find(x=>x.troupe==='模拟剧团').score,4);
  const rows=X.data(a.s,2026)['演出记录'];
  assert.ok(rows.find(r=>r[0]===showId).includes('30.45'));
  assert.equal(rows.find(r=>r[0]===other)[10],undefined);
  run('rating',{...rating,memberId:alias,showId:other});
  assert.equal(C.showAccount(a.s,other).ratings.length,1);
});
test('跨年回访两次，未解决重开继续跟进，已解决清除待办并保留经过',()=>{
  const a=setup(),{run,showId,memberId}=a,next='2027-01-02';
  const id=run('ticket',{showId,memberId,note:'座位分配不清'});
  run('assign',{id});run('reply',{id,due:next});
  assert.throws(()=>run('visit',{id,result:'需跟进',due:day},next),/不能早于/);
  run('visit',{id,result:'需跟进',due:next},next);
  const read=()=>C.showAccount(a.s,showId);
  assert.equal(C.pending(a.s,next).find(x=>x.id===id).urgent,true);
  assert.equal(read().follow[0].id,id);
  assert.equal(C.visitResult(C.lastVisit(read().tickets[0])),'需跟进');
  assert.equal(C.analysis(a.s,2027).total,0);
  run('reply',{id},next);
  assert.equal(read().open.length,1);
  run('visit',{id,result:'已解决'},next);
  assert.equal(read().visits.length,2);
  assert.equal(read().open.length,0);
  assert.equal(read().tickets[0].due,'');
  assert.ok(!C.pending(a.s,next).some(x=>x.id===id));
  const csv=X.data(a.s,2026)['工单跟进'].filter(r=>r[0]===id);
  assert.deepEqual(csv.filter(r=>r[8]).map(r=>r[8]),['需跟进','已解决']);
});
