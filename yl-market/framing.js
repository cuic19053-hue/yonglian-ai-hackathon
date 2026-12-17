// Geometry is shared by file:// previews, review policy, PNG and node tests.
(function(root){
  'use strict';
  const M=typeof module!=='undefined'?require('./core.js'):root.Market;
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  // Only the local mockup has known print bounds. Other photos require a human mark.
  const sample=Object.freeze({width:1440,height:540,cx:1200,top:147,half:170,h:264});
  const sampleMark=()=>({x:sample.cx-sample.half,y:sample.top,w:sample.half*2,h:sample.h});
  function missesPrint(d){
    if(!/^pack[0-8]$/.test(d.image))return false;
    const f=d.frame;
    return !f||f.width!==sample.width||f.height!==sample.height||
      f.x>sample.cx-155||f.x+f.w<sample.cx+155||f.y>sample.top+10||f.y+f.h<sample.top+sample.h-6;
  }
  const badge=d=>!d.title.includes(d.product.name)||!!(d.pair&&d.title.includes(d.pair.name));
  function plate(d){
    const j=M.channels.indexOf(d.channel),height=[1440,1080,1620][j];
    if(d.layout!==2){
      const y=Math.round(height*.57),h=height-y;
      return {height,photo:[0,0,1080,y],title:y+h*.22,sub:y+h*.45,price:y+h*.8};
    }
    return [
      {height,photo:[42,125,996,788],title:1007,sub:1132,price:1324},
      {height,photo:[0,0,1080,586],title:683,sub:796,price:964},
      {height,photo:[0,298,1080,851],title:203,sub:1255,price:1480}
    ][j];
  }
  // Coordinates are relative to the actual photo window, not the whole poster.
  function windowFor(d){
    const [,,w,h]=plate(d).photo;
    return {w,h,top:d.channel===M.channels[1]?128:32,bottom:badge(d)?120:32};
  }
  function valid(d){
    const f=d.frame;
    if(!f||!d.image||d.layout!==2||f.image!==d.image||typeof f.pad!=='boolean')return false;
    const {width,height,x,y,w,h}=f;
    return [width,height,x,y,w,h].every(Number.isSafeInteger)&&width<=36000000&&height<=36000000&&
      x>=0&&y>=0&&w>0&&h>0&&x+w<=width&&y+h<=height;
  }
  // For a sliding interval [s+margin, s+margin+span], the two edge
  // alignments bound all maximum-overlap offsets, even for oversized marks.
  function axis(size,crop,margin,span,start,length){
    const mid=(size-crop)/2;
    const a=start-margin,b=a+length-span;
    return clamp(clamp(mid,Math.min(a,b),Math.max(a,b)),0,Math.max(0,size-crop));
  }
  const overlap=(x,w,left,width)=>Math.max(0,Math.min(x+w,left+width)-Math.max(x,left));
  const pct=n=>n===1?'100%':Math.min(99.9,Math.round(n*1000)/10)+'%';
  function compare(f,{w,h,top=32,bottom=32}){
    const {width:W,height:H}=f;
    const safe={x:32,y:top,w:w-64,h:h-top-bottom};
    const scale=Math.max(w/W,h/H),sw=w/scale,sh=h/scale;
    function measure(sx,sy,sw,sh,dx,dy,dw,dh){
      const k=dw/sw;
      const key={x:dx+(f.x-sx)*k,y:dy+(f.y-sy)*k,w:f.w*k,h:f.h*k};
      const fraction=({x,y,w,h})=>{
        const area=overlap(key.x,key.w,x,w)*overlap(key.y,key.h,y,h);
        const ratio=area/(key.w*key.h);
        return ratio>=1-1e-10?1:ratio;
      };
      return {src:[sx,sy,sw,sh],dst:[dx,dy,dw,dh],key,visible:fraction({x:0,y:0,w,h}),kept:fraction(safe)};
    }
    const center=measure((W-sw)/2,(H-sh)/2,sw,sh,0,0,w,h);
    const x=axis(W,sw,safe.x/scale,safe.w/scale,f.x,f.w);
    const y=axis(H,sh,safe.y/scale,safe.h/scale,f.y,f.h);
    const best=measure(x,y,sw,sh,0,0,w,h);
    const reasons=[];
    if(best.kept<1){
      if(best.key.w>safe.w+1e-7)reasons.push('关键区过宽');
      if(best.key.h>safe.h+1e-7)reasons.push('关键区过高');
      if(!reasons.length)reasons.push('贴近原图边缘，平移空间不足');
    }
    const padded=f.pad&&best.kept<1;
    const k=Math.min(safe.w/W,safe.h/H);
    const chosen=padded?measure(0,0,W,H,safe.x+(safe.w-W*k)/2,safe.y+(safe.h-H*k)/2,W*k,H*k):best;
    return {w,h,safe,center,best,chosen,padded,reasons};
  }
  function result(d){
    return valid(d)?compare(d.frame,windowFor(d)):null;
  }
  function issues(d){
    if(missesPrint(d))return ['黄框未覆盖合成包装文字，请复位或扩大关键区，不能凭框内比例送审'];
    if(d.frame==null)return [];
    const r=result(d);
    if(!r)return ['主图或标注已变，请重新框选包装关键区'];
    return r.chosen.kept<1?['包装安全区仅保留 '+pct(r.chosen.kept)+'，'+r.reasons.join('、')+'。请留边或换图后复核']:[];
  }
  function summary(d){
    const r=result(d);
    if(!r)return issues(d).join(' ');
    const {width,height,x,y,w,h}=d.frame;
    const nums=arr=>arr.map(n=>+n.toFixed(2)).join(',');
    return '本地图 '+width+'×'+height+' px · 关键区（左,上,宽,高）'+[x,y,w,h].join(',')+
      ' · 图窗 '+r.w+'×'+r.h+' · 安全区 '+nums(Object.values(r.safe))+
      ' · 居中 '+pct(r.center.kept)+' → 满铺上限 '+pct(r.best.kept)+' → '+(r.padded?'留边':'满铺')+' '+pct(r.chosen.kept)+
      ' · 取图 '+nums(r.chosen.src)+' · 落位 '+nums(r.chosen.dst)+' · 标注映射 '+projected(r)+(r.reasons.length?' · '+r.reasons.join('、'):'');
  }
  const projected=r=>Math.round(r.chosen.key.w)+' × '+Math.round(r.chosen.key.h)+' px';
  const api={plate,badge,windowFor,compare,result,valid,issues,summary,pct,sample,sampleMark,missesPrint,projected};
  if(typeof module!=='undefined')module.exports=api;
  else root.Framing=api;
})(globalThis);
