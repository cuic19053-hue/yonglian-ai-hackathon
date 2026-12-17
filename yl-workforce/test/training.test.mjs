import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../core.js';
import demo from '../demo.js';
const date=W.demoDate;
const train={type:'train',pid:28,from:date,expiry:'2026-12-16',skills:['配餐打包']};
test('旧存档按岗位继承，延长一个资格不复活另一过期岗位或补填过去日期',()=>{
  const db=W.change(demo(),train),p=W.getPerson(db,28);
  assert.equal(W.validity(p,'餐饮服务',date).until,'2026-12-14');
  assert.equal(W.validity(p,'配餐打包',date).status,'即将到期');
  assert.equal(W.validity(p,'配餐打包','2026-12-16').valid,true);
  assert.equal(W.validity(p,'配餐打包','2026-12-17').valid,false);
  assert.match(W.issues(db,p,W.getShift(db,105)).join(),/过期/);
  assert.deepEqual(W.issues(db,p,W.getShift(db,101)),[]);
  const renewed=W.change(db,{...train,from:'2026-12-18',expiry:'2027-06-30'});
  assert.equal(W.validity(W.getPerson(renewed,28),'配餐打包','2026-12-17').valid,false);
  assert.equal(W.validity(W.getPerson(renewed,28),'配餐打包','2026-12-18').valid,true);
  assert.throws(()=>W.change(db,{...train,from:'2026-12-19'}),/生效日/);
});
test('新培训不能倒推，补另一岗位不更改已排资格，缩短已排有效期需先处理班次',()=>{
  let db=W.change(demo(),{...train,pid:30,from:'2026-12-16'});
  assert.throws(()=>W.change(db,{type:'assign',id:101,pids:[30]}),/尚未生效/);
  db=W.change(db,{...train,pid:30});
  db=W.change(db,{type:'assign',id:101,pids:[30]});
  assert.throws(()=>W.change(db,{...train,pid:30,from:'2026-12-14',expiry:'2026-12-13'}),/有效期/);
  db=W.change(db,{...train,pid:30,skills:['游客接待'],expiry:date});
  assert.equal(W.validity(W.getPerson(db,30),'配餐打包',date).until,'2026-12-16');
  assert.throws(()=>W.change(db,{...train,pid:4,skills:['理货补货'],expiry:date}),/待考勤/);
});
