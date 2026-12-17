import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../core.js';
import W from '../workflow.js';
const fresh=()=>W.initialize({products:M.sampleProducts(),demo:true,date:M.sampleDate,history:[]});
const byName=(s,name)=>s.products.find(p=>p.name===name);
const change=(s,name,choice)=>W.adjustStock(s,byName(s,name),choice,' 店员甲 ');
const reimport=(s,products,demo=s.demo)=>({...s,demo,products:W.stockPlan(s,products,demo).products});
const reread=s=>W.initialize(JSON.parse(JSON.stringify(s)));

test('旧版缺货标记迁移一次，行情表删行、换序、再加入不会解除暂停',()=>{
  const s=fresh();delete s.stockLog;
  s.products[4].unavailable=true;
  const t=reread(reread(s));
  assert.equal(t.stockLog.length,1);
  assert.equal(t.stockLog[0].at,null);
  const without=reimport(t,M.parse(M.template()).filter(p=>p.id!==4));
  assert.equal(W.stockPlan(without).absent[0].name,'烟薯25号');
  const back=reimport(reread(without),M.parse(M.sourceTemplate()).reverse());
  assert.deepEqual(back.products.filter(p=>p.unavailable).map(p=>p.name),['烟薯25号']);
  assert.notEqual(M.pairWith(M.rank(back.products,back.date),back.products.at(-1)).name,'烟薯25号');
});
test('供货记录按合成或本地分开，预览不写入，未变更供货的调价不重复登记',()=>{
  const s=fresh(),held=change(s,'红颜草莓','1');
  assert.equal(s.stockLog.length,0);assert.equal(held.stockLog[0].note,'店员甲');
  const products=M.parse(M.template());
  const local=reimport(held,products,false);
  assert.ok(!local.products[0].unavailable);
  const withLocal=change(local,'砂糖橘','1');
  const demo=reimport(reread(withLocal),products,true);
  assert.deepEqual(demo.products.filter(p=>p.unavailable).map(p=>p.name),['红颜草莓']);
  assert.equal(products[0].unavailable,undefined);
  const edited=W.adjustStock(demo,{...demo.products[0],price:33},'1','');
  assert.equal(edited.stockLog.length,2);assert.equal(edited.products[0].price,33);
  assert.ok(edited.products[0].unavailable);
});
test('全半角同名，切换产地或品类须核实，到货仅解除新产地',()=>{
  const s=change(fresh(),'烟薯25号','1');
  const input=M.sampleProducts(),x=input[4];
  x.name='烟薯２５号';
  assert.ok(W.stockPlan(s,input).products[4].unavailable);
  for(const k of ['origin','category']){
    const products=input.map(p=>p.id===4?{...p,[k]:'另一批'}:p);
    const t=reimport(s,products);
    assert.equal(t.products[4].stockPending,true);
    const unchanged=change(t,x.name,'2');
    assert.equal(unchanged.stockLog.length,1);
    assert.match(M.analyze(unchanged.products[4],s.date).reason,/同名/);
    const released=reread(change(t,x.name,'0'));
    assert.equal(released.products[4].unavailable,false);
    assert.equal(W.stockPlan(released,input).products[4].unavailable,true);
    assert.equal(change(t,x.name,'1').products[4].stockPending,false);
  }
});
test('解除供货限制仍检查负评、在售时间、成本及返场条件',()=>{
  for(const [name,action] of [['青菜','暂缓推广'],['水蜜桃','已下市'],['砂糖橘','建议返场'],['冬笋','暂缓推广']]){
    const s=fresh();
    if(name==='冬笋')byName(s,name).price=byName(s,name).cost;
    const hold=change(s,name,'1'),blocked=M.analyze(byName(hold,name),s.date);
    assert.equal(blocked.eligible,false);
    if(name==='青菜')assert.match(blocked.reason,/^负面评论/);
    const released=reread(change(hold,name,'0'));
    assert.equal(M.analyze(byName(released,name),s.date).action,action);
    assert.equal(W.stockPlan(released).matched.length,0);
  }
});
