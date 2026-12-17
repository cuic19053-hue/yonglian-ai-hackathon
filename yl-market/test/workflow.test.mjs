import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../core.js';
import W from '../workflow.js';

function fixture(lead=0,second=4){
  const s=W.initialize({products:M.sampleProducts(),date:M.sampleDate,demo:true,brands:structuredClone(M.brands),assets:[],history:[]});
  const product=M.analyze(s.products[lead],s.date);
  const pair=second==null?null:M.analyze(s.products[second],s.date);
  const brand=structuredClone(s.brands[1]),channel=M.channels[1];
  s.draft=W.revision(s,{product,pair,brand,brandIndex:1,channel,image:'tile'+lead,demo:true,date:s.date,price:true,...M.generate(product,brand,channel,pair)});
  return s;
}
function approve(s){
  W.decide(s,'submit');W.decide(s,'approve','已核实',true,'审稿甲');
  return s;
}

test('新渠道沿用可定位的开场和独立段落，显式取消、同稿重复适配和上限保护',()=>{
  const s=fixture(),d=s.draft;
  const {intro,scene}=M.voice(d.brand);
  d.body=d.body.replace(intro,'清晨的一篮鲜果。').replace(scene,'来和家人分享。')+'\n记得带上自己的购物袋。';
  assert.equal(W.paragraphs(d).length,3);
  const trial=W.adaptation(s,M.channels[2],false).variant;
  assert.doesNotMatch(trial.body,/清晨|购物袋/);
  W.adapt(s,[M.channels[0],M.channels[2]]);
  for(const variant of Object.values(s.variants)){
    assert.match(variant.body,/^清晨的一篮鲜果。/);
    assert.match(variant.body,/来和家人分享。/);
    assert.equal(variant.body.split('购物袋').length,2);
    assert.equal(variant.status,'editing');
    assert.ok(!W.inspect(s,variant).ready);
  }
  W.adapt(s,[M.channels[2]]);
  assert.equal(s.variants[M.channels[2]].body.split('购物袋').length,2);
  const long=fixture();
  long.draft.channel=M.channels[2];
  Object.assign(long.draft,W.templateOf(long.draft));
  long.draft.body+='\n'+'字'.repeat(400-long.draft.body.length-1);
  const target=W.adaptation(long,M.channels[0]).variant;
  assert.ok(target.body.length>400);
  assert.match(W.inspect(long,target).issues.join(''),/超出字数/);
});
test('手写价格和改写的事实行不跨渠道自动传播，移除配品只提供可单独复核的段落',()=>{
  const s=fixture(),d=s.draft;
  const base=d.body;
  d.body+='\n周末见。\n'+d.pair.name+'，¥'+M.money(d.pair.price)+'/斤。\n搭上'+d.pair.name+'吧。';
  assert.deepEqual(W.paragraphs(d,true).map(x=>x.line),['周末见。']);
  const body=W.adaptation(s,M.channels[2]).variant.body;
  assert.equal(body.split('¥').length,2);
  d.body=base.replace(d.product.point,'请逐句核实');
  assert.deepEqual(W.paragraphs(d),[]);
  d.body=base+'\n'+M.voice(d.brand).scene;
  assert.deepEqual(W.paragraphs(d),[]);
});
test('标注定位区分试算、无价搭配、主品旧价、限用词与配图撤权，不修改批准快照',()=>{
  const s=approve(fixture()),d=s.draft,copy=structuredClone(d);
  s.date=new Date((M.day(s.date)+1)*86400000).toISOString().slice(0,10);
  s.products[4].price+=1;
  assert.deepEqual(W.cues(s,d),{});
  assert.ok(W.inspect(s,d).ready);
  s.products[0].price+=1;
  assert.deepEqual(Object.keys(W.cues(s,d)).sort(),['body','price']);
  s.products[0].unavailable=true;
  assert.ok(W.cues(s,d).photo&&W.cues(s,d).title);
  assert.deepEqual(d,copy);
  const t=fixture(),x=t.draft;
  x.title='周末试吃';t.brands[1].bans+='、试吃';
  assert.deepEqual(Object.keys(W.cues(t,x)),['title']);
  x.image='img';
  t.assets=[{id:x.image,url:'data:image/jpeg;base64,YQ==',brand:1,channels:[x.channel],revoked:true}];
  assert.match(W.cues(t,x).photo.messages.join(''),/撤回/);
  assert.equal(x.initialImage,'tile0');
});
test('移到下市日标注时令说法，单独配品缺货不误标主图',()=>{
  const s=fixture(),d=s.draft;
  s.products[4].unavailable=true;
  assert.deepEqual(Object.keys(W.cues(s,d)),['body']);
  s.date=d.product.end;assert.ok(W.cues(s,d).title);
});
test('搭配品仅标出引用它的版面和组合正文，短品名不误命中主品',()=>{
  const s=fixture(),d=s.draft;
  d.title=d.product.name+'配'+d.pair.name;
  d.closing='带上'+d.pair.name;
  s.products[4].end='2026-12-17';
  const window=W.cues(s,d);
  assert.equal(window.title.label,'搭配窗口变化');
  assert.deepEqual(Object.keys(window).sort(),['body','closing','title']);
  s.products[4].unavailable=true;
  assert.match(W.cues(s,d).title.messages.join(''),/缺货/);
  d.pair.name=s.products[4].name='草莓';
  d.title='今天的红颜草莓';d.closing='带上草莓';
  assert.deepEqual(Object.keys(W.cues(s,d)).sort(),['body','closing']);
});
test('存档中断时暂缓批准和新旧稿交付，复核后只保留受影响版本的停发记录',()=>{
  for(const flag of ['pendingWrite','recovery']){
    const s=approve(fixture());
    s[flag]=true;
    assert.throws(()=>W.release(s,s.history[0].draft),/保存/);
    assert.throws(()=>W.release(s,s.draft),/保存/);
    assert.deepEqual(W.invalidate(s),[]);
    delete s[flag];assert.match(W.release(s,s.draft),/草莓/);
    s[flag]=true;s.products[4].unavailable=true;
    assert.deepEqual(W.invalidate(s),[s.draft.version]);
    assert.doesNotMatch(s.holds[s.draft.version].reasons.join(''),/保存/);
    s.products[4].unavailable=false;delete s[flag];
    assert.throws(()=>W.release(s,s.draft),/缺货/);
    const pending=fixture();W.decide(pending,'submit');pending[flag]=true;
    assert.throws(()=>W.decide(pending,'approve','核实',true,'审核甲'),/保存/);
  }
});
test('退回和再次编辑不共用对象，起稿、退回、签注均可查',()=>{
  const s=fixture(),first=s.draft.title;
  s.draft.title='新到的草莓';W.decide(s,'submit');
  assert.throws(()=>W.decide(s,'approve','',true,''),/审核人/);
  W.decide(s,'return','改为周末主题',false,'复核乙');
  s.draft.title='周末来尝';approve(s);
  assert.equal(s.history.length,2);
  assert.equal(s.history[1].draft.title,'新到的草莓');
  assert.equal(s.history[1].draft.initial.title,first);
  assert.equal(s.history[1].draft.reviewer,'复核乙');
  assert.equal(s.history[0].draft.from,s.history[1].draft.version);
  assert.match(W.release(s,s.draft),/周末来尝/);
  s.draft.title='改写过的标题';
  assert.throws(()=>W.release(s,s.draft),/归档/);
});
test('实质变化同时阻断当前版、归档、旧批准复活',()=>{
  for(const change of [
    s=>s.products[0].price=32.8, s=>s.products[4].end='2026-12-14',
    s=>s.products[4].unavailable=true, s=>s.products[0].comments=['有坏果'],
    s=>s.products[4].cost=5.5, s=>s.products[4].point='新卖点',
    s=>s.products[0].origin='不同产地',s=>s.brands[1].tone='邻里亲切',
    s=>s.brands[1].bans+='、草莓', s=>s.products.splice(4,1),
    s=>s.date='2027-02-18',s=>s.demo=false
  ]){
    const s=approve(fixture()),old=structuredClone(s);
    change(s);assert.throws(()=>W.release(s,s.draft));
    assert.deepEqual(W.invalidate(s),['V0001']);
    assert.throws(()=>W.release(s,s.history[0].draft));
    old.holds=structuredClone(s.holds);
    assert.throws(()=>W.release(old,old.draft),/首次停用/);
    assert.deepEqual(s.history,old.history);
  }
});
test('仅试算、未写入文案的配品改价、重排、其他品牌及商品改动不误拦',()=>{
  const s=approve(fixture());
  s.date='2026-12-16';s.products[4].price=6.8;s.products[2].price=22;s.brands[2].phrase='新口号';
  s.products.reverse();s.products.forEach((p,i)=>p.id=i);
  assert.deepEqual(W.invalidate(s),[]);
  const a=W.inspect(s,s.draft);
  assert.ok(a.ready);assert.match(a.warnings.join('/'),/日期.*分析日.*烟薯25号.*请核价/);
  assert.match(W.release(s,s.draft),/29.9/);
});
test('已展示配品价会失效，待审途中不能沿用旧条件通过，可以退回',()=>{
  const s=fixture();s.draft.body+='\n烟薯25号 5.50 元/斤。';W.decide(s,'submit');
  s.products[4].price=6;
  assert.throws(()=>W.decide(s,'approve','',true,'甲'),/搭配品.*售价/);
  W.decide(s,'return','重核售价',false,'甲');assert.equal(s.draft.status,'editing');
});
test('核对价格、错价、单位、全角、品名中的数字和隐藏价格',()=>{
  const {draft:d}=fixture();
  assert.deepEqual(W.priceIssues(d),[]);
  for(const text of ['２９．９元／盒','¥29.8/斤','29.9元','29.9元/公斤','烟薯25号，¥29.9/斤']){
    assert.ok(W.priceIssues({...d,sub:text}).length,text);
  }
  assert.ok(W.priceIssues({...d,body:d.body.replace('¥29.9/斤','')}).length);
  assert.ok(W.priceIssues({...d,price:false}).length);
  assert.deepEqual(W.priceIssues({...d,body:d.body+'\n烟薯25号 5.5元一斤'}),[]);
});
test('独立样本，砂糖橘退出返场即停，青菜不能送审',()=>{
  const s=approve(fixture(1,2));s.date='2026-12-22';assert.ok(W.inspect(s,s.draft).ready);
  s.date='2026-12-23';assert.throws(()=>W.release(s,s.draft),/建议返场/);
  assert.throws(()=>W.decide(fixture(5,null),'submit'),/负面/);
});
test('配图须匹配商品和授权，存档重载保留约束',()=>{
  const s=fixture();s.draft.image='tile2';
  assert.throws(()=>W.decide(s,'submit'),/配图/);
  s.draft.image='local';s.assets=[{id:'local',brand:1,url:'data:image/jpeg;base64,dGVzdA==',channels:['社群团购'],expiry:s.date}];
  const loaded=W.initialize(JSON.parse(JSON.stringify(approve(s))));
  assert.equal(W.release(loaded,loaded.draft),W.release(s,s.draft));
  for(const change of [{brand:0},{channels:['小红书']},{expiry:'2026-12-14'},{revoked:true},{url:''}]){
    loaded.assets=[{...s.assets[0],...change}];assert.throws(()=>W.release(loaded,loaded.draft));
  }
});
test('旧版缺少签注，迁移时保留原审批和内容，导出前须重新确认',()=>{
  const s=approve(fixture());
  for(const d of [s.draft,s.history[0].draft]){delete d.version;delete d.reviewer;}
  delete s.sequence;W.initialize(s);
  assert.equal(s.history[0].draft.version,s.draft.version);
  assert.throws(()=>W.release(s,s.draft),/审核人/);
});


test('一份人工补充句适配两份新稿，品牌、卖点一致，内容、状态、图片范围独立',()=>{
  const s=fixture();const d=s.draft;
  d.brief='周末早餐试试这两样。';Object.assign(d,W.templateOf(d));
  d.title='一起尝鲜';d.sub='晨间尝鲜';d.image='custom';
  s.assets=[{id:d.image,brand:1,channels:['社群团购','门店海报'],url:'data:image/jpeg;base64,YQ=='}];
  approve(s);W.adapt(s,['小红书','门店海报']);
  assert.equal(W.active(s).length,3);assert.equal(W.active(s).filter(x=>x.status==='approved').length,1);
  for(const x of W.active(s)){
    assert.equal(x.title,d.title);assert.equal(x.sub,d.sub);assert.equal(x.brand.tone,'自然雅致');
    assert.ok(x.body.includes(d.brief));assert.ok(!x.body.includes('有顾客说'));
  }
  assert.equal(new Set(W.active(s).map(x=>x.body)).size,3);
  assert.equal(s.variants['小红书'].image,'');
  assert.equal(s.variants['门店海报'].image,'custom');
  W.focus(s,s.variants['门店海报']);s.draft.body+='\n门店人工备注';
  W.focus(s,s.variants['社群团购']);W.adapt(s,['门店海报']);
  assert.ok(s.variants['门店海报'].body.includes('门店人工备注'));
  assert.ok(!s.draft.body.includes('门店人工备注'));
  W.focus(s,s.variants['门店海报']);W.decide(s,'submit');W.focus(s,s.variants['社群团购']);
  assert.throws(()=>W.adapt(s,['小红书','门店海报']),/审稿/);
  assert.throws(()=>W.adapt(s,[]),/至少/);
  assert.equal(s.variants['门店海报'].status,'pending');
});

test('导出操作区别于发布，人工停发和回执不恢复批准',()=>{
  const s=approve(fixture());
  const d=s.draft;
  assert.equal(W.task(s,d).open,false);
  W.dispatch(s,d,'txt');W.dispatch(s,d,'png');
  assert.equal(W.task(s,d).open,false);
  assert.throws(()=>W.pause(s,d,'','甲'),/原因/);
  W.pause(s,d,'图片标示需核实','操作甲');
  assert.ok(W.task(s,d).open);
  assert.match(W.taskText(s,d),/V0001\.txt[\s\S]*V0001\.png/);
  assert.throws(()=>W.respond(s,d,'已撤下','乙',''),/依据/);
  W.respond(s,d,'确认未发布','乙','排期空白');assert.ok(W.task(s,d).closed);
  W.respond(s,d,'重新核查','丙','另有门店展架');assert.ok(W.task(s,d).open);
  assert.throws(()=>W.release(s,d),/人工停发/);
});
test('复核日取返场、搭配品临下市和授权的最早节点',()=>{
  const s=fixture(),d=s.draft;
  assert.equal(W.checkpoint(s,d)[0].date,'2027-02-15');
  const t=fixture(1,2);assert.equal(W.checkpoint(t,t.draft)[0].date,'2026-12-23');
  t.assets=[{id:'abc',name:'演示',expiry:'2026-12-21'}];t.draft.image='abc';
  assert.equal(W.checkpoint(t,t.draft)[0].date,'2026-12-22');
});

test('改写矩阵可定位补充句，删除旧承诺再适配不得复活，内部依据不外发',()=>{
  const s=fixture(),d=s.draft;
  d.brief='今晚七点在柜台自提';Object.assign(d,W.templateOf(d));
  d.claimSource='内部交接号123';
  d.body=d.body.replace(d.brief,'先到柜台咨询');
  d.sub='试吃后记录的卖点';
  assert.deepEqual(W.changes(d).map(x=>x.label),['海报卖点','正文']);
  W.adapt(s,['小红书']);
  assert.ok(!s.variants['小红书'].body.includes('今晚七点'));
  approve(s);
  assert.doesNotMatch(W.release(s,s.draft),/内部交接号/);
});
test('补充价格写法、单位缺失和嵌套商品名称',()=>{
  const d=fixture().draft;
  for(const sub of ['售价19.9','低至29.9','每斤28元','单价：18.9','29.9元/盒'])assert.ok(W.priceIssues({...d,sub}).length,sub);
  for(const sub of ['每斤29.90元','每斤售价29.9元','29.9元/斤'])assert.deepEqual(W.priceIssues({...d,sub}),[],sub);
  const pair={...d.pair,name:'草莓'};
  assert.deepEqual(W.priceIssues({...d,pair,body:d.body+'\n草莓 5.5 元/斤'}),[]);
});
test('手写尾句不锁住旧返场话术，手改事实行默认重建且不得沿用旧模板',()=>{
  const s=fixture(1,2),old=s.draft;
  old.body+='\n周末见。';
  W.adapt(s,['小红书']);
  s.variants['小红书'].body+='\n各自的结语。';
  s.date='2026-12-23';
  const fresh={...old,product:M.analyze(s.products[1],s.date),date:s.date};
  const template=W.templateOf(fresh),result=W.reviseBody(old,template);
  assert.ok(result.exact);
  assert.equal(result.body,template.body+'\n周末见。');
  assert.doesNotMatch(result.body,/本季又见/);
  const conflict=W.reviseBody({...old,body:old.body.replace('本季又见','本季又见  ')},template);
  assert.equal(conflict.exact,false);
  assert.equal(conflict.body,template.body);
  s.draft=fresh;
  assert.throws(()=>W.decide(s,'submit'),/返场依据/);
  s.draft.body=result.body;
  W.adapt(s,['小红书']);
  assert.doesNotMatch(s.variants['小红书'].body,/本季又见/);
  assert.match(s.variants['小红书'].body,/各自的结语。/);
});
test('改价时只更新精确匹配的模板行，不改其他手写数字，重复行需人工重核',()=>{
  const s=fixture(),d=s.draft;
  d.body+='\n每周五 17:30 见。';
  const template=W.templateOf({...d,product:{...d.product,price:32.8}});
  const result=W.reviseBody(d,template);
  assert.ok(result.exact);assert.match(result.body,/32.8\/斤/);assert.match(result.body,/17:30/);
  assert.equal(W.reviseBody({...d,body:d.body+'\n'+d.body},template).exact,false);
});
