import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../core.js';
import W from '../workflow.js';

function setup(){
  const s=W.initialize({products:M.sampleProducts(),demo:true,date:M.sampleDate,brands:structuredClone(M.brands),assets:[],history:[]});
  return W.adjustStock(s,{...s.products[0],price:32.8,point:'试吃批次，酸甜清爽'},'0','');
}
test('忽略行号，据本机改动提示冲突，保留售价并采用新卖点，旧存档和原表不变',()=>{
  const s=setup(),raw=M.parse(M.sourceTemplate()).reverse();
  const p=raw.at(-1);p.id=87;p.price=30;
  const before=JSON.stringify([s,raw]);
  const plan=W.importEdits(s,raw,true);
  assert.equal(plan.pending,2);
  const choices=new Map([['87-price','keep'],['87-point','import']]);
  const result=W.importEdits(s,raw,true,choices);
  const row=result.data.at(-1);
  assert.equal(row.price,32.8);assert.deepEqual(row.point,p.point);
  assert.equal(row.localEdits.price.original,30);
  assert.equal(row.localEdits.price.at,s.products[0].localEdits.price.at);
  assert.ok(!row.localEdits.point);assert.equal(result.pending,0);
  assert.equal(JSON.stringify([s,raw]),before);
  choices.set('87-price','import');
  assert.ok(!W.importEdits(s,raw,true,choices).data.at(-1).localEdits);
  assert.equal(W.importEdits(s,raw,true,new Map([['87-price','unknown']])).pending,2);
});
test('调回表值或新表与手改一致时清除提示，不跨数据标记、产地、品类或改名迁移',()=>{
  const s=setup(),raw=M.parse(M.template());
  const revert=W.adjustStock(s,raw[0],'0','');
  assert.ok(!revert.products[0].localEdits);
  const same=W.importEdits(s,[{...raw[0],price:32.8,point:s.products[0].point}],true);
  assert.equal(same.pending,0);assert.ok(!same.data[0].localEdits);
  for(const [demo,delta] of [[false,{}],[true,{origin:'测试'}],[true,{category:'其他'}],[true,{name:'草莓'}]]){
    const result=W.importEdits(s,[{...raw[0],...delta}],demo,new Map([['0-price','keep']]));
    assert.equal(result.data[0].price,29.9);
    assert.equal(result.unmatched.length,1);
    assert.equal(result.conflicts.length,0);
  }
});
test('窗口按单项合并后再次检查两季顺序和上下市日期，纠错不丢失缺货记录',()=>{
  const initial=setup(),s=W.adjustStock(initial,{...initial.products[4],end:'2026-12-14',start:'2026-11-01'},'1','');
  const incoming=M.parse(M.template());
  incoming[4].start='2027-01-01';incoming[4].last='2026-11-01';
  const raw=W.stockPlan(s,incoming).products;
  const choose=(a,b)=>W.importEdits(s,raw,true,new Map([['4-start',a],['4-end',b]]));
  assert.match(choose('keep','keep').errors[0],/上次下市日/);
  assert.match(choose('import','keep').errors[0],/日期冲突/);
  const corrected=choose('import','import');
  assert.equal(corrected.errors.length,0);
  assert.ok(corrected.data[4].unavailable);
  assert.ok(!corrected.data[4].localEdits);
});
test('三渠道同批已审稿按实际选择复查，保留本机价不误拦，换新价后三版停发',()=>{
  const s=setup();
  const product=M.analyze(s.products[0],s.date),brand=s.brands[1];
  for(const channel of M.channels){
    W.focus(s,W.revision(s,{product,channel,brand,brandIndex:1,demo:true,image:'tile0',date:s.date,price:true,...M.generate(product,brand,channel,null,true)}));
    W.decide(s,'submit');W.decide(s,'approve','',true,'人工复核甲');
  }
  const raw=M.parse(M.template());
  const plan=choice=>W.importEdits(s,raw,true,new Map([['0-price',choice],['0-point','keep']]));
  s.products=plan('keep').data;
  assert.deepEqual(W.invalidate(s),[]);
  for(const d of W.active(s))assert.match(W.release(s,d),/32\.8/);
  s.products=plan('import').data;
  assert.equal(W.invalidate(s).length,3);
  for(const d of W.active(s))assert.throws(()=>W.release(s,d));
});
