import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../core.js';

const data=M.sampleProducts(), date=M.sampleDate;
const rank=M.rank(data,date);
const sku=(i,fields={})=>({...data[i],...fields});
const draft=(brand=0,channel=0,product=rank[0],pair=rank[2])=>({
  ...M.generate(product,M.brands[brand],M.channels[channel],pair),
  brand:M.brands[brand],product,pair,image:'tile0',status:'editing',demo:true
});
const row=M.template().split('\r\n')[1];
const csv=r=>'\ufeff'+M.columns.join(',')+'\n'+r;

test('模板 CSV 可回读，支持 BOM、CRLF、带逗号与双引号的字段和重排表头',()=>{
  assert.equal(M.parse(M.template()).length,9);
  const [p]=M.parse(csv(row.replace('江苏张家港','"江,苏""产地"')));
  assert.equal(p.origin,'江,苏"产地');
  assert.equal(p.heat.length,7);
  const [reordered]=M.parse(csv(row).replace('商品,品类','品类,商品').replace('红颜草莓,水果','水果,红颜草莓'));
  assert.equal(reordered.name,'红颜草莓');
});
test('拒绝乱码、重复、空表格、错行和不闭合引号，坏行不会返回部分结果',()=>{
  assert.throws(()=>M.parse('  '),/先选择/);
  assert.throws(()=>M.parse('坏表头'),/表头/);
  assert.throws(()=>M.parse(csv('')),/1 到 100/);
  assert.throws(()=>M.parse(csv(row+'\n'+row)),/第 3 行.*重复/);
  assert.throws(()=>M.parse(csv(row+'\n1,2')),/第 3 行.*列数/);
  assert.throws(()=>M.parse(csv('"未完')),/引号/);
  assert.throws(()=>M.parse(csv(row.replace('草莓','�'))),/乱码/);
  assert.throws(()=>M.parse(csv(Array(101).fill(row).join('\n'))),/100/);
});
test('拒绝无效价格、热度、日期、空评论及越界历史日期',()=>{
  for(const [old,v,reason] of [
    ['29.9','0',/售价/],['17.5','-2',/成本/],['29.9','NaN',/售价/],
    ['55 62','55',/七日/],['55 62','55 101',/七日/],['2027-03-20','2027-02-29',/无效/],
    ['2027-03-20','2026-05-20',/上市日/],['2026-05-01','2026-11-20',/上次/]
  ])assert.throws(()=>M.parse(csv(row.replace(old,v))),reason);
  assert.throws(()=>M.parse(csv(row.slice(0,row.lastIndexOf(',')+1))),/评论/);
  assert.equal(M.day('2028-03-01')-M.day('2028-02-28'),2);
});
test('评论负面优先、中性折半，好评率只计正面，预警按样本数判断',()=>{
  const s=M.sentiment(['很好吃','新鲜但有坏果','未开箱','不新鲜','很甜']);
  assert.deepEqual(s.minus,['新鲜但有坏果','不新鲜']);
  assert.equal(s.rate,40);
  assert.equal(s.value,50);
  assert.equal(s.risk,true);
  assert.equal(M.sentiment(['很甜','好吃','失望']).risk,false);
  assert.equal(M.sentiment([...Array(7).fill('差评'),...Array(13).fill('很甜')]).risk,true);
});
test('七日热度、窗口、毛利与口碑加权计算，分数有上下界',()=>{
  const hot=M.analyze(sku(0,{heat:[0,0,0,0,0,0,100],cost:0,comments:['好吃']}),date);
  assert.deepEqual(hot.parts,[35,30,20,15]);
  assert.equal(hot.score,100);
  const cold=M.analyze(sku(0,{heat:[100,0,0,0,0,0,0],price:.01,cost:100,comments:['坏果']}),'2028-01-01');
  assert.equal(cold.score,0);
  assert.equal(rank[0].score,97);
  assert.equal(rank[0].action,'当季主推');
  assert.equal(rank[0].echo.rate,92);
  assert.equal(rank[0].left,95);
});
test('窗口首尾含当天，7 天临下市，14 天预热，返场时间与历史间隔双门槛',()=>{
  const check=(d,other={})=>M.analyze(sku(1,other),d).action;
  assert.equal(check('2026-11-23'),'待上市');
  assert.equal(check('2026-11-24'),'即将上市');
  assert.equal(check('2026-12-08'),'建议返场');
  assert.equal(check('2026-12-22'),'建议返场');
  assert.equal(check('2026-12-23'),'当季主推');
  assert.equal(check(date,{last:'2026-11-09'}),'当季主推');
  assert.equal(check(date,{last:'2026-11-08'}),'建议返场');
  assert.equal(check('2027-02-11'),'临近下市');
  assert.equal(check('2027-02-18'),'临近下市');
  assert.equal(check('2027-02-19'),'已下市');
});
test('毛利与舆情闸门优先于主推，搭配排除自身、预警、临近下市与未上市',()=>{
  assert.equal(M.analyze(sku(0,{cost:29.9}),date).action,'暂缓推广');
  const risk=M.analyze(data[5],date);
  assert.equal(risk.eligible,false);
  assert.equal(M.pairWith(rank,rank[0]).name,'烟薯25号');
  assert.equal(M.pairWith([rank[0],risk,M.analyze(data[3],date),M.analyze(data[6],date)],rank[0]),undefined);
});
test('三套品牌与三种渠道均会写入商品、搭配和品牌必用语，支持不展示价格',()=>{
  const bodies=new Set();
  for(let b=0;b<3;b++)for(let c=0;c<3;c++){
    const d=draft(b,c);
    assert.deepEqual(M.check(d),[]);
    assert.ok(d.body.includes(d.brand.phrase)&&d.body.includes(d.pair.name));
    bodies.add(d.body);
  }
  assert.equal(bodies.size,9);
  assert.doesNotMatch(M.generate(rank[0],M.brands[0],'小红书',null,false).body,/¥/);
});
test('限制词检查跨标题、正文、引导与海报，支持全角和插入标点',()=>{
  const d=draft();
  assert.ok(M.check({...d,title:'最　佳'}).some(s=>s.includes('最佳')));
  assert.ok(M.check({...d,closing:'疯！抢'}).some(s=>s.includes('疯抢')));
  assert.ok(M.check({...d,sub:'１００％新鲜'}).some(s=>s.includes('100%')));
  assert.ok(M.check({...d,body:'文案'}).length>=3);
  assert.throws(()=>M.review({...d,image:''},'submit'),/配图/);
  assert.throws(()=>M.review(draft(0,0,M.analyze(data[7],date)),'submit'),/窗口/);
});
test('未审不能导出，不可直接通过，退回需意见，确认归档后导出合成标记',()=>{
  const d=draft();
  assert.throws(()=>M.copyText(d),/审稿/);
  assert.throws(()=>M.review(d,'approve','',true),/确认/);
  const pending=M.review(d,'submit');
  assert.throws(()=>M.review(pending,'approve','',false),/确认/);
  assert.throws(()=>M.review(pending,'return','  '),/退回/);
  const edit=M.review(pending,'return','核对价格');
  assert.equal(edit.note,'核对价格');
  assert.equal(edit.status,'editing');
  const done=M.review(M.review(edit,'submit'),'approve','通过',true);
  assert.equal(done.status,'approved');
  assert.ok(M.copyText(done).includes('合成示例'));
  assert.ok(!M.copyText({...done,demo:false}).includes('合成示例'));
  assert.throws(()=>M.copyText({...done,body:'无效'}),/审稿/);
  assert.equal(d.status,'editing');
});


test('扩展来源模板区分缺测与真实零值，不将缺测变成低分或误作好评',()=>{
  const csv=M.sourceTemplate();
  const data=M.parse(csv),r=M.rank(data,date);
  assert.equal(r.length,9);assert.equal(r[0].score,97);
  assert.equal(r.find(p=>p.name==='冬笋').trend,null);
  assert.equal(r.find(p=>p.name==='塘藕').echo.rate,null);
  assert.deepEqual(r.slice(-2).map(p=>p.score),[null,null]);
  assert.equal(r[0].collected,'2026-12-15 08:00');
  assert.equal(M.analyze({...data[0],heat:Array(7).fill(0)},date).delta,0);
  assert.throws(()=>M.parse(csv.replace('08:00,12','08:00,4')),/样本量/);
  assert.throws(()=>M.parse(csv.replace('08:00','25:00')),/采集时间/);
  assert.throws(()=>M.parse(csv.replace('2026-12-15 08:00','2026-02-29 08:00')),/无效日期/);
  assert.ok(!JSON.stringify(r).includes('NaN'));
});
