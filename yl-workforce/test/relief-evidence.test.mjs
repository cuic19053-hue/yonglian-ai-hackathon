import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import W from '../core.js';
import R from '../relief.js';
import demo from '../demo.js';

// 在不使用预案内部的直补排序时，以原工池候选顺序独立核对基线。
function measure(db,input){
  const base=W.change(db,{type:'unassign',reason:'absent',ref:'逐席复算',id:input.id,pid:input.pid});
  const first=W.candidates(base,W.getShift(base,input.id)).find(x=>x.p.id!==input.exclude && x.alert==='正常' && !x.reasons.length);
  const r=R.compare(db,input);
  assert.equal(r.baseline.steps[0]?.pid,first?.p.id);
  assert.equal(r.limited,false);
  function verify(p){
    const out=R.apply(db,{options:r.options,plan:p.key,serial:db.serial,verified:true,ref:'合成复算'});
    const booked=d=>d.shifts.filter(s=>s.date===r.date);
    const changed=new Set();
    let withdrawn=0;
    for(const old of booked(db)){
      const now=W.getShift(out,old.id);
      assert.equal(old.people.length-now.people.length,old.id===input.id?p.gap:0);
      for(const pid of old.people.filter(n=>n!==input.pid && !now.people.includes(n))){
        assert.equal(W.movable(db,old,pid),true);
        changed.add(pid);withdrawn++;
      }
      for(const pid of now.people.filter(n=>!old.people.includes(n))){
        if(booked(db).some(s=>s.people.includes(pid))) changed.add(pid);
        assert.notEqual(pid,input.exclude);
        assert.notEqual(pid,input.pid);
      }
    }
    assert.equal(withdrawn,p.moves);
    assert.deepEqual(changed,new Set(p.disturbed));
    assert.deepEqual(out.logs,db.logs);
    const risks=W.audit(base,r.date);
    const added=W.audit(out,r.date).filter(a=>!risks.some(b=>a.s.id===b.s.id && a.p.id===b.p.id));
    assert.equal(added.length,0);
    return {gap:p.gap,violations:added.length,disturbed:changed.size,moves:withdrawn,dayGap:W.daily(out,r.date).gap,chain:p.key};
  }
  return {date:r.date,...input,baseline:verify(r.baseline),chosen:verify(r.best)};
}

function sum(rows,method){
  const totals={gap:0,violations:0,disturbed:0,moves:0};
  for(const row of rows) for(const metric of Object.keys(totals)) totals[metric]+=row[method][metric];
  return totals;
}
test('同一张 23 人次班表逐席缺席，独立按原工池排序与登记前后班表差异复算',()=>{
  const db=W.change(demo(),{type:'assign',id:101,pids:[22,23]});
  const sample=db.shifts.filter(s=>s.date===W.demoDate).flatMap(s=>s.people.map(pid=>measure(db,{id:s.id,pid})));
  const common=sample.filter(x=>!x.baseline.gap && !x.chosen.gap);
  const stats=rows=>({n:rows.length,baseline:sum(rows,'baseline'),chosen:sum(rows,'chosen')});
  const blocked=measure(db,{id:103,pid:7,exclude:20});
  const summary={all:stats(sample),bothCovered:stats(common),blocked};
  assert.equal(sample.length,23);
  assert.ok(sample.every(x=>x.chosen.gap<=x.baseline.gap));
  assert.ok(common.every(x=>x.chosen.disturbed<=x.baseline.disturbed));
  assert.equal(blocked.chosen.gap,1);
  console.log(JSON.stringify(summary));
  if(process.env.RELIEF_EVIDENCE==='1') writeFileSync(new URL('./artifacts/relief/sweep.json',import.meta.url),
    JSON.stringify({scope:'合成数据 · #101 暂排 22 和 23 后，每次仅一人缺席，各案独立还原',...summary,sample},null,2)+'\n');
});

// 算法完成后新增的合成留出样本。使用独立日期与原工池的四种技能组合。
test('留出变体，早班跨点转场刚好差五分钟，延后五分钟免撤第二班',()=>{
  const db=demo(),date='2026-12-19';
  db.people=db.people.filter(p=>[7,22,23,26].includes(p.id));
  db.logs=[];
  const slot=(id,site,role,start,end)=>({id,site,role,date,start,end,count:1,people:[]});
  db.shifts=[slot(401,'配送中心','分拣包装','11:00','14:30'),
    slot(402,'中央厨房','配餐打包','10:00','13:00'),
    slot(403,'生鲜门店','理货补货','07:00','09:35')];
  db.serial=403;
  const booked=[7,23,22].reduce((d,pid,i)=>W.change(d,{type:'assign',id:401+i,pids:[pid]}),db);
  const options={id:401,pid:7};
  const early=measure(booked,options);
  const delayed=structuredClone(booked);
  W.getShift(delayed,402).start='10:05';
  const later=measure(delayed,options);
  assert.equal(early.baseline.gap,1);
  assert.equal(early.chosen.chain,'401-23/402-22/403-26');
  assert.equal(later.chosen.chain,'401-23/402-22');
  assert.equal(early.chosen.disturbed,2);
  assert.equal(later.chosen.disturbed,2);
  console.log(JSON.stringify({early,later}));
});
