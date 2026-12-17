import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import W from '../core.js';
import R from '../relief.js';
import B from '../relay.js';
import demo from '../demo.js';

const date=W.demoDate;
const evidence={verified:true,ref:'S-20'};
const read=db=>B.inspect(db,B.roots(db,date)[0]);
const cmd=(db,r)=>({...evidence,serial:db.serial,options:r.options,plan:r.best.key});
const confirm=(db,r)=>R.apply(db,cmd(db,r));
const eta=(x,delay=45)=>({...evidence,type:'eta',id:x.shiftId,pid:x.pid,source:x.id,delay});

test('厨房先开班，拒接不会从配送偷人，留缺后原交接仍能定位厨房',()=>{
  const db=B.rehearsal('chain'),copy=structuredClone(db),s=read(db);
  assert.deepEqual([s.tested,s.exposed,s.pending,s.dayGap],[2,2,7,3]);
  assert.deepEqual(s.rows.map(t=>t.p.id),[20,23]);
  const {x,test:r}=s.rows[0];
  assert.equal(r.best.gap,1);
  const d=confirm(db,r);
  assert.deepEqual(db,copy);
  assert.deepEqual(d.logs,db.logs);
  assert.deepEqual(W.getShift(d,103),W.getShift(db,103));
  assert.equal(B.roots(d,date).length,1);
  assert.equal(read(d).cases[1].cover.source,x.id);
  assert.deepEqual(read(d).seats.map(t=>[t.id,t.gap]),[[103,1],[101,1]]);
  assert.match(B.brief(d,read(d)),/#101 中央厨房 缺 1 人次[\s\S]*续单 .*YR020 本班拒单/);
  assert.equal(read(d).dayGap,4);
  assert.deepEqual(read(d).root,s.root);
  assert.throws(()=>B.probe(d,x),/指派已变化/);
});

test('收银重排只补拒接的一席，排除后备则留缺，凭据和过期方案拦截',()=>{
  const d=B.rehearsal('direct'),{x,test:r}=read(d).rows[0];
  const alt=B.probe(d,x,'decline',0,5);
  assert.equal(alt.best.dayGap,6);
  assert.equal(r.best.steps[0].pid,5);
  assert.throws(()=>B.probe(d,x,'denied'),/本点位/);
  for(const extra of [{verified:false},{ref:' '},{serial:0},{plan:'old'},{options:{...r.options,source:0}}]){
    assert.throws(()=>R.apply(d,{...cmd(d,r),...extra}));
  }
  const out=confirm(d,r),state=read(out);
  assert.equal(state.dayGap,5);
  assert.equal(state.rows[0].p.id,5);
  assert.deepEqual(state.rows[0].receipt.missing,['employee','manager']);
  assert.equal(W.exclusions(out).at(-1).reason,'decline');
  assert.throws(()=>confirm(out,r));
  const again=confirm(out,state.rows[0].test);
  assert.equal(read(again).cases.length,3);
  assert.equal(read(again).active.length,0);
  assert.equal(read(again).dayGap,6);
  const fixed=W.change(again,{type:'restoreCandidate',id:read(again).cases[1].id,ref:'S-correct'});
  assert.equal(read(fixed).dayGap,6);
  assert.match(B.brief(fixed,read(fixed)),/限制已解除/);
});

test('借出方拒绝与本人拒接作用域不同，原回执仅留历史',()=>{
  let d=B.rehearsal('chain');
  const {x,s}=read(d).rows[0];
  d=W.change(d,{type:'reply',id:s.id,pid:x.pid,role:'employee',...evidence});
  const elsewhere={...s,id:910,site:'配送中心',role:'分拣包装',people:[]};
  const local={...s,id:911,site:'农耕园区',people:[]};
  for(const reason of ['decline','denied']){
    const out=confirm(d,B.probe(d,x,reason));
    const person=W.getPerson(out,x.pid);
    const bad=t=>W.issues(out,person,t).some(r=>r.includes(W.releaseReasons[reason]));
    assert.equal(bad(W.getShift(out,s.id)),true);
    assert.equal(bad(elsewhere),reason==='denied');
    assert.equal(bad(local),false);
    assert.equal(W.getShift(out,101).replies[x.pid],undefined);
    assert.ok(out.events.some(e=>e.kind==='reply' && e.pid===x.pid));
  }
});

test('预报不改工时，撤回恢复可调，二次指派不继承旧预报',()=>{
  const db=B.rehearsal('chain'),{x}=read(db).rows[0];
  for(const extra of [{delay:1.2},{delay:-1},{delay:1441},{ref:''},{verified:false},{source:1}])
    assert.throws(()=>W.change(db,{...eta(x),...extra}));
  const d=W.change(db,eta(x));
  const total=db=>W.summary(db,x.pid,W.periodOf(db,date));
  assert.deepEqual(total(d),total(db));
  assert.deepEqual(d.logs,db.logs);
  assert.equal(W.movable(d,W.getShift(d,101),20),false);
  assert.throws(()=>W.change(d,eta(x)),/重复/);
  const clear=W.change(d,eta(x,0));
  assert.equal(W.movable(clear,W.getShift(clear,101),20),true);
  const dropped=W.change(d,{type:'unassign',id:101,pid:20,reason:'mistake'});
  const rebook=W.change(dropped,{type:'assign',id:101,pids:[20]});
  assert.throws(()=>W.change(rebook,eta(x,8)),/原指派/);
  assert.equal(W.forecastFor(rebook,W.activeBook(rebook,101,20).id),0);
  assert.equal(read(rebook).active.length,1);
  assert.doesNotMatch(B.brief(rebook,read(rebook)),/08:45/);
});

test('暂存漏卡和实勤覆盖预报，实际 08:38 代替整班计划且只入账一次',()=>{
  const db=B.rehearsal('chain'),{x}=read(db).rows[0];
  const d=W.change(db,eta(x));
  const save={type:'savePunch',shiftId:101,pid:20,segments:[{date,start:'08:38',end:''}],rest:0,bank:0,...evidence};
  const draft=W.change(d,save);
  const work=W.change(draft,{...save,type:'work',segments:[{date,start:'08:38',end:'14:00'}]});
  for(const state of [draft,work]){
    assert.equal(read(state).tested,1);
    assert.throws(()=>W.change(state,eta(x,60)),/考勤/);
    assert.throws(()=>B.probe(state,x),/考勤/);
    assert.doesNotMatch(B.brief(state,read(state)),/08:45/);
  }
  const total=db=>W.summary(db,20,W.periodOf(db,date));
  assert.equal(total(work).actual-total(d).actual,322);
  assert.equal(total(work).planned-total(d).planned,-360);
  assert.equal(total(work).total-total(d).total,-38);
  assert.match(B.brief(work,read(work)),/08:38 到 · 322 分钟/);
});

test('独立合成夜班，预报跨午夜，过班末时封顶，拒接重算要求培训覆盖次日',()=>{
  const seed=demo();
  seed.logs=[];
  seed.shifts=[{id:99,people:[1],start:'23:30',end:'02:00',overnight:true,date,site:'中央厨房',role:'配餐打包',count:1}];
  seed.people=[1,2,3].map(id=>({...seed.people[0],id,start:'20:00',end:'04:00',overnight:true,expiry:id===3?date:'2027-01-01'}));
  const base=confirm(seed,R.compare(seed,{id:99,pid:1}));
  const {x,test:r}=read(base).rows[0];
  assert.equal(r.best.gap,1);
  assert.match(r.groups[0].checks[2].reasons.join(''),/须覆盖/);
  const d=W.change(base,eta(x));
  assert.equal(read(d).rows[0].eta.at,'次日 00:15');
  assert.equal(read(W.change(d,eta(x,400))).rows[0].eta.risk,150);
  const renewed=structuredClone(base);
  renewed.people[2].expiry=W.addDays(date,1);
  assert.equal(read(renewed).rows[0].test.best.steps[0].pid,3);
});

test('逐席证据：每次还原首轮 23 人次，逐个拒接并独立核对实际写入差集',()=>{
  const seed=W.change(demo(),{type:'assign',id:101,pids:[22,23]});
  const cases=[];
  for(const s of seed.shifts.filter(s=>s.date===date)) for(const pid of s.people){
    const db=confirm(seed,R.compare(seed,{id:s.id,pid}));
    const list=[];
    for(const {x,test:r} of read(db).rows){
      const old=W.change(db,{type:'unassign',id:x.shiftId,pid:x.pid,reason:'decline',...evidence});
      const after=confirm(db,r);
      const gap=d=>d.shifts.filter(s=>s.date===date).reduce((n,s)=>n+s.count-s.people.length,0);
      assert.equal(gap(old),gap(db)+1);
      assert.equal(gap(after),gap(db)+r.best.gap);
      assert.deepEqual(after.logs,db.logs);
      const risks=W.audit(old,date);
      assert.ok(W.audit(after,date).every(y=>risks.some(z=>y.s.id===z.s.id && y.p.id===z.p.id)));
      for(const a of db.shifts){
        const b=W.getShift(after,a.id);
        assert.equal(b.people.length,a.people.length-(a.id===x.shiftId?r.best.gap:0));
        for(const who of a.people.filter(who=>!b.people.includes(who)))
          assert.ok((a.id===x.shiftId && who===x.pid)||W.movable(db,a,who));
      }
      list.push({id:x.shiftId,declined:x.pid,plan:r.best.key,before:gap(db),removeOnly:gap(old),after:gap(after),
        disturbed:r.best.disturbed.length,cross:r.best.cross,limited:r.limited});
    }
    cases.push({id:s.id,absent:pid,list});
  }
  assert.equal(cases.length,23);
  assert.equal(cases.filter(c=>c.list.length).length,17);
  const tests=cases.flatMap(c=>c.list);
  const totals={cases:cases.length,probes:tests.length,rescued:tests.filter(t=>t.before===t.after).length,
    secondary:cases.flatMap(c=>c.list.filter(t=>t.id!==c.id)).length,limited:tests.filter(t=>t.limited).length,
    disturbed:tests.reduce((n,t)=>n+t.disturbed,0),cross:tests.reduce((n,t)=>n+t.cross,0)};
  console.log('relay sweep',JSON.stringify(totals));
  assert.deepEqual(totals,{cases:23,probes:19,rescued:10,secondary:2,limited:0,disturbed:10,cross:5});
  if(process.env.RELAY_EVIDENCE==='1')
    writeFileSync(new URL('./artifacts/round2/probes.json',import.meta.url),JSON.stringify({totals,cases},null,2)+'\n');
});
