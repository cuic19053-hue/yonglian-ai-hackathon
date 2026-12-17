import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../core.js';
import W from '../workflow.js';
import Q from '../supply.js';

const raw={onHand:50,committed:10,reserve:4,request:[20,20,20],priority:-1,lot:'演示 A 盘',source:'合成实盘',operator:'模拟选品岗'};
function fixture(id=0){
  const s=W.initialize({products:M.sampleProducts(),date:M.sampleDate,brands:structuredClone(M.brands),demo:true,assets:[],history:[]});
  const product=M.analyze(s.products[id],s.date),brand={...s.brands[0]},channel=M.channels[1];
  s.draft=W.revision(s,{product,pair:null,brand,brandIndex:0,channel,image:'tile'+id,demo:true,price:true,date:s.date,...M.generate(product,brand,channel,null)});
  return s;
}
function apply(s,change={}){
  return Q.replace(s,Q.plan(s,s.draft.product,{...raw,...change}));
}
function approve(s){
  W.decide(s,'submit');W.decide(s,'approve','模拟核对',true,'模拟岗');
  return s.draft;
}

test('同批 50 − 10 − 4，优先保门店，三渠道不分出第 37 斤',()=>{
  assert.deepEqual(Q.calculate(raw).allocated,[12,12,12]);
  assert.deepEqual(Q.calculate({...raw,priority:2}).allocated,[8,8,20]);
  assert.deepEqual(Q.calculate({...raw,onHand:49,priority:2}).allocated,[8,7,20]);
  const excess=Q.calculate({...raw,onHand:90});
  assert.equal(excess.free,16);assert.deepEqual(excess.allocated,[20,20,20]);
});
test('同一批次补货后按整斤分配反而减量，可试算替代方案，不能替用户改规则',()=>{
  const s=fixture(),p=s.draft.product;
  const input={...raw,onHand:3,committed:0,reserve:0,request:[1,3,3]};
  const original=apply(s,input);
  const increased=Q.plan(s,p,{...input,onHand:4});
  assert.deepEqual(original.allocated,[1,1,1]);
  assert.deepEqual(increased.allocated,[0,2,2]);
  assert.deepEqual(Q.roundingLoss(original,increased),{index:0,from:1,to:0,alternative:[1,2,1]});
  for(const diff of [{lot:'新批'},{key:'不同主品'},{request:[1,3,4]},{priority:2},{available:3}])
    assert.equal(Q.roundingLoss(original,{...increased,...diff}),null);
  assert.equal(Q.lookup(s,p),original);
  assert.equal(original.priority,-1);
});
test('逐项穷举小样本，整斤守恒、不超过申请、优先项先满足',()=>{
  for(let a=0;a<5;a++)for(let b=0;b<5;b++)for(let c=0;c<5;c++)
    for(let n=0;n<14;n++)for(let j=-1;j<3;j++){
      const request=[a,b,c];
      const x=Q.calculate({request,onHand:n,committed:0,reserve:0,priority:j});
      assert.equal(x.allocated.reduce((sum,m)=>sum+m,0),Math.min(a+b+c,n));
      assert.ok(x.allocated.every((m,i)=>Number.isInteger(m)&&m>=0&&m<=request[i]));
      if(j>=0)assert.equal(x.allocated[j],Math.min(n,request[j]));
    }
});
test('缺测、冲突、非整斤、超上限与缺凭据拒绝登记，零值可记录但不能写进限供稿',()=>{
  const s=fixture();
  for(const x of ['',null,undefined,' ',1.5,'1e3','2.0',-2,100000])assert.throws(()=>apply(s,{onHand:x}));
  for(const bad of [{request:[2]},{request:[3,'',4]},{committed:47},{source:''},{operator:' '},{lot:''},{priority:3}])assert.throws(()=>apply(s,bad));
  assert.equal(s.supplies,undefined);
  assert.throws(()=>Q.bind(s.draft,apply(s,{onHand:14})),/0 斤/);
});
test('主品身份隔离，重复保存幂等，未改承诺仅调整预留不误拦',()=>{
  const s=fixture(2),p=s.draft.product;
  const record=apply(s,{onHand:99});
  assert.equal(apply(s,{onHand:99}),record);
  assert.equal(Q.lookup(s,p,false),undefined);
  assert.equal(Q.lookup(s,{...p,origin:'合成另一产地'}),undefined);
  Q.bind(s.draft,record);const d=approve(s);
  apply(s,{onHand:99,reserve:5});s.date='2026-12-16';
  assert.deepEqual(W.invalidate(s),[]);assert.match(W.release(s,d),/限供20斤/);
  apply(s,{lot:'演示 B 盘',onHand:99});
  assert.deepEqual(W.invalidate(s),[d.version]);
  apply(s,{onHand:99});
  assert.throws(()=>W.release(s,d),/批次/);
});
test('显式手写限供、错单位及冲突字段被定位，价格、每人限购、时间不误判',()=>{
  for(const x of ['本渠道限供20斤','限量 ２０ 份','仅剩两箱','限售5公斤','限量：30盒'])assert.ok(Q.claim(x),x);
  for(const x of ['售价 ¥29.9/斤','每人限购2斤','周五17:30','今日到店','限时20元/斤'])assert.ok(!Q.claim(x),x);
  const s=fixture();s.draft.closing='本渠道限供20斤';
  assert.throws(()=>W.decide(s,'submit'),/分货/);
  Q.bind(s.draft,apply(s));s.draft.body+='\n仅剩10斤';
  assert.equal(W.cues(s,s.draft).body.label,'限供待核');
  assert.throws(()=>W.decide(s,'submit'),/分货/);
  Q.unbind(s.draft);assert.equal(s.draft.closing,W.templateOf(s.draft).closing);
});
test('限供按目标渠道重算，缺货与品牌规则仍有效；0 斤不复用原渠道',()=>{
  const s=fixture(),old=s.draft.closing;
  Q.bind(s.draft,apply(s,{priority:2,request:[0,20,20]}));
  W.adapt(s,[M.channels[0],M.channels[2]]);
  assert.equal(s.variants[M.channels[2]].closing,'本渠道限供20斤');
  assert.ok(W.inspect(s,s.variants[M.channels[0]]).blocked);
  assert.equal(s.variants[M.channels[0]].allot,undefined);
  assert.equal(s.draft.closing,'本渠道限供16斤');
  s.brands[0].bans+='、限供';assert.ok(W.inspect(s,s.draft).blocked);
  Q.unbind(s.draft);assert.equal(s.draft.closing,old);
  s.products[0].unavailable=true;assert.ok(W.inspect(s,s.draft).blocked);
});
test('只有改量的批准版停发，重载不会复活，已交付的旧额度必须先核销',()=>{
  let s=fixture();
  Q.bind(s.draft,apply(s,{priority:2}));W.adapt(s,[M.channels[2]]);
  const d=approve(s);W.dispatch(s,d,'txt');
  W.focus(s,s.variants[M.channels[2]]);const store=approve(s);
  apply(s,{onHand:49,priority:2});
  assert.deepEqual(W.invalidate(s),[d.version]);
  assert.match(W.release(s,store),/20斤/);
  s=JSON.parse(JSON.stringify(s));assert.throws(()=>W.release(s,d),/分货/);
  W.focus(s,W.revision(s,d,d.version));Q.bind(s.draft,Q.lookup(s,d.product));
  W.respond(s,d,'已通知待回复','渠道岗','模拟未完结');
  assert.throws(()=>W.decide(s,'submit'),/核销/);
  W.respond(s,d,'已撤下','渠道岗','模拟归档');const fixed=approve(s);
  assert.match(W.release(s,fixed),/7斤/);
  W.respond(s,d,'重新核查','渠道岗','模拟重开');assert.throws(()=>W.release(s,fixed),/核销/);
  assert.deepEqual(W.invalidate(s),[]);
  W.respond(s,d,'确认未发布','渠道岗','演练结束');assert.match(W.release(s,fixed),/7斤/);
});
test('同渠道重复制稿不能多占一份额度，人工停发并回执后再送审',()=>{
  const s=fixture();
  Q.bind(s.draft,apply(s));const old=approve(s);
  assert.throws(()=>Q.bind(old,s.supplies[0]),/修订/);
  s.draft=W.revision(s,old,old.version);
  assert.throws(()=>W.decide(s,'submit'),/已使用/);
  W.pause(s,old,'模拟换版','演示岗');
  assert.throws(()=>W.decide(s,'submit'),/核销/);
  W.respond(s,old,'确认未发布','演示岗','演练');
  const d=approve(s);assert.ok(W.release(s,d));
});
