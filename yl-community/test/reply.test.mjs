import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import C from '../core.js';
import R from '../reply.js';
import A from '../archive.js';

const sample=()=>A.decode(readFileSync(new URL('../演练样例/08_签收待追办.json',import.meta.url),'utf8'));
const row=(d,id)=>R.rows(d,id).find(r=>r.id===id);
const save=(d,id,action,f={})=>{
  const r=row(d,id);
  return R.record(d,id,{action,sign:r?.sign,step:r?.log.length,note:'合成依据',confirm:true,...f});
};
const pick=(d,id='FK-02',patrol='XC-0013')=>save(d,id,'选定巡查',{patrol});
const reopen=d=>A.decode(JSON.stringify(d));
const multi=d=>pick(d,'FK-01','XC-0003');
const review=d=>C.change(d,'XC-0013',{action:'复查归档',actor:'复查员 A',confirm:true,note:'座椅移走'});

test('旧存档自动还原三轮签收，待补证不追办，不改导入节点',()=>{
  const d=sample(), raw=JSON.stringify(d);
  assert.deepEqual(R.rows(d).map(r=>[r.id,r.owner,r.state]),[
    ['FK-01','整改岗','待选单'],['FK-02','复查岗','待选单'],['FK-04','派单岗','待选单']]);
  assert.equal(raw,JSON.stringify(d));
  assert.throws(()=>pick(d,'FK-03'),/签收/);
  assert.deepEqual(R.rows(C.seed()),[]);
  assert.equal(C.analyze(d).stuck.length,6);
  assert.equal(row(d,'FK-04').options.find(o=>o.x.id==='XC-0013').other.id,'FK-02');
  assert.equal(row(d,'FK-02').options.find(o=>o.x.id==='XC-0013').other.id,'FK-04');
});

test('原单只能用于同次多报，复发、不同部位与别处归档不能套用',()=>{
  const d=sample(), original=structuredClone(d);
  assert.throws(()=>pick(d,'FK-02','XC-0003'),/发现前/);
  assert.throws(()=>pick(d,'FK-04','XC-0003'),/另一部位/);
  assert.throws(()=>pick(d,'FK-01'),/原单/);
  assert.throws(()=>pick(d,'FK-02','XC-0002'),/点位/);
  assert.throws(()=>save(d,'FK-01','转建巡查'),/原单/);
  assert.deepEqual(d,original);
  multi(d);
  assert.equal(row(d,'FK-01').state,'待回告');
  assert.equal(row(d,'FK-01').proof.action,'复查归档');
});

test('退回整改、再反馈、复查归档才转回告岗，另部位不能抢用同单',()=>{
  const d=sample(), base=C.analyze(d);
  pick(d);
  const current=()=>row(d,'FK-02');
  assert.match(current().owner,/复查员 A/);
  assert.throws(()=>pick(d,'FK-04'),/FK-02/);
  assert.throws(()=>save(d,'FK-02','确认收到'),/复查归档/);
  C.change(d,'XC-0013',{action:'退回整改',note:'座椅未清',due:C.fmt(d.now+10),recipient:'组员 B'});
  d.now+=15;
  assert.match(current().owner,/组员 B/);
  assert.equal(C.overdue(current().ticket,d.now),true);
  C.change(d,'XC-0013',{action:'提交整改',note:'已清',recipient:'复查员 B'});
  assert.throws(()=>save(d,'FK-02','未接通',{minutes:15}),/复查归档/);
  review(d);
  assert.equal(current().owner,'回告岗');
  save(d,'FK-02','确认收到');
  assert.equal(current().done,true);
  assert.deepEqual(C.analyze({...d,now:d.now-15}).stuck,base.stuck);
  assert.deepEqual(reopen(d),d);
});

test('重试预约从本次未接通算起，支持改错，撤回后恢复原预约',()=>{
  for (const minutes of [15,30,60]) {
    const d=sample(), id='FK-01';
    multi(d);
    assert.throws(()=>save(d,id,'未接通',{minutes:16}),/重试/);
    save(d,id,'未接通',{minutes});
    d.now+=minutes-1;
    assert.equal(row(d,id).state,'待重试');
    assert.throws(()=>save(d,id,'未接通',{minutes}),/预约/);
    d.now++;
    assert.equal(row(d,id).state,'到时重试');
    save(d,id,'确认收到');
    assert.throws(()=>save(d,id,'确认收到'),/重复/);
    assert.throws(()=>save(d,id,'解除选单'),/撤回/);
    save(d,id,'撤回回执');
    assert.equal(row(d,id).due,d.now);
    save(d,id,'未接通',{minutes:30});
    assert.equal(row(d,id).due,d.now+30);
    save(d,id,'撤回回执');
    save(d,id,'撤回回执');
    assert.throws(()=>save(d,id,'撤回回执'),/没有可撤回/);
    save(d,id,'解除选单');
    assert.equal(row(d,id).state,'待选单');
    assert.deepEqual(reopen(d),d);
  }
});

test('重复操作、缺确认、长输入均不产生半条转建记录，解除后原巡查保留',()=>{
  const d=sample(), id='FK-04', raw=JSON.stringify(d);
  const transfer=f=>save(d,id,'转建巡查',f);
  assert.throws(()=>transfer({note:' '}),/现场描述/);
  assert.throws(()=>transfer({confirm:false}),/人工/);
  assert.throws(()=>transfer({note:'物'.repeat(121)}),/120/);
  assert.equal(raw,JSON.stringify(d));
  const e=transfer({note:'三楼纸箱'});
  assert.throws(()=>transfer({step:e.step}),/重复/);
  assert.throws(()=>transfer({}),/解除/);
  const x=d.cases[0];
  assert.equal(x.at,row(d,id).active.found);
  assert.equal(x.reporter,'主管转录');
  assert.equal(x.log[0].at,d.now);
  assert.equal(d.cases.length,14);
  save(d,id,'解除选单');
  pick(d,id,x.id);
  assert.equal(row(d,id).owner,'派单岗');
  assert.deepEqual(reopen(d),d);
});

test('撤销签收关联后同一分钟重签，不继承上一次回执和重试',()=>{
  const d=sample(), id='FK-02';
  pick(d);
  review(d);
  save(d,id,'未接通',{minutes:15});
  const old=row(d,id);
  const change=(action,f={})=>C.crossReview(d,id,{action,confirm:true,note:'重新查证',...f});
  change('撤销');
  assert.equal(row(d,id),undefined);
  change('交接',{patrol:old.old.id,subject:'同一部位',kind:'整改后复发',discovered:C.fmt(old.active.found)});
  change('签收');
  assert.throws(()=>save(d,id,'选定巡查',{sign:old.sign,patrol:'XC-0013'}),/轮次/);
  assert.equal(row(d,id).state,'待选单');
  pick(d);
  assert.equal(row(d,id).state,'待回告');
  assert.deepEqual(reopen(d),d);
});

test('交班拒绝错误岗位、时间、证据、轮次及伪造的重复回执',()=>{
  const d=sample();
  multi(d);
  save(d,'FK-01','未接通',{minutes:15});
  for (const patch of [{role:'复查岗'},{at:d.now-1},{due:d.now+6},{step:0},{sign:4},
    {action:'确认收到'},{crossCount:0},{patrol:'XC-0013'},{note:' '}]) {
    const bad=structuredClone(d);
    Object.assign(bad.replyLog[1],patch);
    assert.throws(()=>reopen(bad),/追办/);
  }
  assert.throws(()=>reopen({...d,replyLog:null}),/追办/);
  assert.deepEqual(reopen(d),d);
});

test('独立样例，西侧宣传栏跨日转建，跨年重试，实际归档晚于尝试则拒收',()=>{
  const d=C.seed(), x=C.byId(d.cases,'XC-0001'), id='AL-9';
  d.now=C.parse('2026-12-31 23:45');
  const at=C.fmt(d.now-10);
  C.ingest(d,C.csv([C.columns,[id,at,x.area+x.spot,x.type,'处理中',at,'再次张贴']]),'独立合成.csv');
  C.crossReview(d,id,{action:'交接',patrol:x.id,kind:'整改后复发',subject:'同一部位',
    discovered:'2026-12-30 20:00',confirm:true,note:'又贴海报'});
  C.crossReview(d,id,{action:'签收',confirm:true,note:'另行查验'});
  const {patrol}=save(d,id,'转建巡查',{note:'宣传栏又有新海报'});
  C.change(d,patrol,{action:'指派',team:'环境组',note:'清理',due:C.fmt(d.now+60)});
  C.change(d,patrol,{action:'提交整改',note:'清理完成'});
  d.now+=5;
  C.change(d,patrol,{action:'复查归档',note:'无残留',confirm:true});
  save(d,id,'未接通',{minutes:30});
  const bad=structuredClone(d);
  bad.replyLog[1].at--;
  bad.replyLog[1].due--;
  assert.throws(()=>reopen(bad),/先完成/);
  assert.equal(C.fmt(row(d,id).due),'2027-01-01 00:20');
  d.now+=31;
  assert.equal(row(reopen(d),id).state,'到时重试');
});
