import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../core.js';
import F from '../framing.js';
import W from '../workflow.js';

function sample(){
  const s=W.initialize({products:M.sampleProducts(),date:M.sampleDate,demo:true,brands:structuredClone(M.brands),assets:[],history:[]});
  const product=M.analyze(s.products[0],s.date),brand=s.brands[0],channel=M.channels[1],image='pack0';
  const frame={image,width:1440,height:540,x:1030,y:147,w:340,h:264,pad:false};
  s.draft=W.revision(s,{product,brand,brandIndex:0,channel,image,frame,demo:true,date:s.date,price:true,...M.generate(product,brand,channel,null)});
  return s;
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);

test('三渠道以实际图窗计，居中可见与落在安全区的比例不同',()=>{
  const {draft}=sample();
  const windows=[[996,788],[1080,586],[1080,851]];
  for(const [j,channel] of M.channels.entries()){
    const r=F.result({...draft,channel});
    const [w,h]=windows[j];
    assert.deepEqual([r.w,r.h],[w,h]);
    const right=(1440+540*w/h)/2;
    near(r.center.visible,(right-1030)/340);
    near(r.center.kept,(right-32*540/h-1030)/340);
    assert.equal(r.chosen.kept,1);
    near(r.chosen.src[0],1370-(w-32)*540/h);
    assert.equal(r.padded,false);
  }
});

test('满铺不可能时报告上限，留边等比缩放并完整保留',()=>{
  const {frame}=sample().draft;
  const extreme={w:540,h:960};
  const r=F.compare(frame,extreme);
  assert.equal(r.center.kept,0);
  near(r.best.kept,476*540/960/340);
  assert.match(r.reasons[0],/过宽/);
  const padded=F.compare({...frame,pad:true},extreme);
  assert.equal(padded.chosen.kept,1);
  assert.deepEqual(padded.chosen.src,[0,0,1440,540]);
  near(padded.chosen.dst[2]/padded.chosen.dst[3],1440/540);
  assert.equal(F.projected(padded),'112 × 87 px');
  assert.equal(F.pct(.9999999),'99.9%');
});

test('源图边缘、主品名贴条和社群页眉按标题动态重查，100% 可见也可能受遮挡',()=>{
  const s=sample(),d=s.draft;
  d.frame.h=300;
  assert.equal(F.result(d).chosen.kept,1);
  d.title='今日尝鲜';
  assert.equal(F.result(d).chosen.visible,1);
  assert.ok(F.result(d).chosen.kept<1);
  assert.throws(()=>W.decide(s,'submit'),/包装安全区/);
  d.frame.pad=true;
  assert.equal(F.result(d).padded,true);
  W.decide(s,'submit');
  const edge=F.compare({width:1080,height:586,x:400,y:18,w:80,h:80},F.windowFor(d));
  assert.equal(edge.best.kept,0);
  assert.match(edge.reasons[0],/边缘/);
});

test('移错黄框不等于保护合成标签，非示例与不同商品不可复用合成包装',()=>{
  const s=sample(),d=s.draft;
  d.frame.x=620;
  assert.equal(F.result(d).chosen.kept,1);
  assert.throws(()=>W.decide(s,'submit'),/黄框未覆盖/);
  assert.match(W.checkAsset(s,{...d,demo:false})[0],/非示例/);
  assert.match(W.checkAsset(s,{...d,image:'pack1'})[0],/不符/);
  assert.ok(F.issues({...d,frame:null}).length);
  for(const delta of [{w:0},{y:-1},{h:5.5},{x:1300},{image:'tile0'},{pad:1},{x:NaN}])
    assert.equal(F.valid({...d,frame:{...d.frame,...delta}}),false);
});

test('换图、授权范围、撤权与缺货独立于构图，适配时不串改起稿和审批快照',()=>{
  const s=sample(),d=s.draft;
  d.image=d.frame.image='img101';
  const a={id:d.image,url:'data:image/jpeg;base64,example',channels:M.channels.slice(0,2),brand:0};
  s.assets.push(a);
  W.adapt(s,[M.channels[0],M.channels[2]]);
  const [red,shop]=[s.variants[M.channels[0]],s.variants[M.channels[2]]];
  assert.equal(shop.image,'');assert.equal(shop.frame,undefined);
  red.frame.x=650;
  assert.equal(red.initialFrame.x,1030);assert.equal(d.frame.x,1030);
  assert.equal(W.inspect(s,{...d,image:'tile0'}).blocked,true);
  W.decide(s,'submit');W.decide(s,'approve','',true,'演示岗');
  const original=structuredClone(s.history[0].draft);
  assert.ok(W.release(s,s.draft));
  const forged=structuredClone(s.draft);forged.frame.x=1040;
  assert.throws(()=>W.release(s,forged),/归档不一致/);
  a.revoked=true;
  assert.throws(()=>W.release(s,s.draft),/撤回/);
  a.revoked=false;s.products[0].unavailable=true;
  assert.throws(()=>W.release(s,original),/缺货|暂停|供货/);
  assert.deepEqual(s.history[0].draft,original);
});

test('不同长宽、位置和边距对照逐点平移，最优解不劣于每个采样且不越界',()=>{
  // Independent intersection in source coordinates, sweeping both wide and tall inputs.
  for(const [W,H] of [[240,900],[1000,340],[800,800],[1920,320],[504,503]]){
    for(const [w,h,top,bottom] of [[996,788,32,32],[1080,586,128,120],[540,960,32,32]]){
      const k=Math.max(w/W,h/H),sw=w/k,sh=h/k;
      for(let n=0;n<40;n++){
        const x=n*179%W,y=n*137%H;
        const f={width:W,height:H,x,y,w:1+(n*211)%(W-x),h:1+(n*83)%(H-y)};
        const r=F.compare(f,{w,h,top,bottom});
        const [sx,sy]=r.best.src;
        assert.ok(sx>=0&&sx+sw<=W+1e-8&&sy>=0&&sy+sh<=H+1e-8);
        for(let i=0;i<=100;i++){
          const left=(W-sw)*i/100,upper=(H-sh)*i/100;
          const dx=Math.max(0,Math.min(x+f.w,left+sw-32/k)-Math.max(x,left+32/k));
          const dy=Math.max(0,Math.min(y+f.h,upper+sh-bottom/k)-Math.max(y,upper+top/k));
          assert.ok(r.best.kept+1e-8>=dx*dy/(f.w*f.h));
        }
      }
    }
  }
});
