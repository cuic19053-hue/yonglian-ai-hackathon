"use strict";
const UI=(()=>{
  const paths={
    board:'M3 3h7v9H3zM14 3h7v5h-7zM3 16h7v5H3zM14 12h7v9h-7z',
    edit:'M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M10 14l1-4 8-8 3 3-8 8z',
    photo:'M4 3h16q2 0 2 2v14q0 2-2 2H4q-2 0-2-2V5q0-2 2-2M2 17l6-6 4 4 3-3 7 7M16 8a1.5 1.5 0 1 0 0-.01',
    history:'M8 5H5v16h14V5h-3M9 3h6v4H9zM8 14l3 3 5-6',
    check:'M4 12l5 5L20 6', next:'M9 5l7 7-7 7', pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    help:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.1 2.8Q12 12.4 12 14m0 3v.1',
    info:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 11v6m0-10v.1',
    reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
    upload:'M12 16V3M7 8l5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
    download:'M12 3v13M7 11l5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
    date:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 11h18M8 15h2m4 0h2',
    down:'M6 9l6 6 6-6',close:'M5 5l14 14M19 5 5 19',plus:'M4 12h16M12 4v16',
    search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5.5 5.5',
    trend:'M3 18l7-7 4 4 7-9m-6 0h6v6',
    spark:'M10 4c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9ZM19 2v6m-3-3h6m-3 13v4m-2-2h4',
    leaf:'M4 19Q1 6 12 6q6-.5 9-4 1 21-15 17M3 22l12-11',
    bag:'M5 7h14l2 14H3ZM9 10V6a3 3 0 1 1 6 0v4',
    copy:'M9 8h12v13H9zM5 16H3V3h12v2',
    local:'M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2M12 17v4m-4 0h8M8 10l3 3 5-6',
    sort:'M8 4v16M4 8l4-4 4 4M16 20V4m-4 12 4 4 4-4',
    flag:'M5 22V4q4-4 9-1t7 0v11q-3 3-8 0t-8 1'
  };
  const icon=(id,n=18)=>'<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" height="'+n+'" width="'+n+'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
  const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const spark=p=>{
    const lo=Math.min(...p.heat),span=Math.max(20,Math.max(...p.heat)-lo);
    const coords=p.heat.map((v,i)=>[i*12+2,+(25-(v-lo)*20/span).toFixed(2)]);
    const id='spark'+p.id, color=p.delta>=0?'#13996a':'#dc7958';
    const last=coords[6][1],line='M'+coords.join(' L');
    return '<svg class="spark" width="77" height="30" viewBox="0 0 78 30" aria-label="热度 '+p.heat.join(' ')+'"><defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".23"/><stop offset="1" stop-color="'+color+'" stop-opacity=".01"/></linearGradient></defs><path d="'+line+'V29H2Z" fill="url(#'+id+')"/><path d="'+line+'" stroke="'+color+'" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="74" cy="'+last+'" r="2.7" fill="'+color+'"/></svg>';
  };
  const tiles=[];
  async function load(){
    const img=new Image();
    img.src=window.YL_MARKET_IMAGE;
    await img.decode();
    const w=img.naturalWidth/3,h=img.naturalHeight/3;
    const tile=document.createElement('canvas');
    tile.width=Math.floor(w)-6;tile.height=Math.floor(h)-6;
    for(let i=0;i<9;i++){
      tile.getContext('2d').drawImage(img,-Math.round(w*(i%3))-3,-Math.round(h*Math.floor(i/3))-3);
      tiles.push(tile.toDataURL('image/jpeg',.94));
    }
  }
  const imgSrc=(id,assets)=>id?.startsWith('tile')?tiles[+id.slice(4)]:assets.find(a=>a.id===id)?.url;
  const pic=(id,name,assets=[],cls='thumb')=>{
    const src=imgSrc(id,assets);
    return src?'<img class="'+cls+'" alt="'+esc(name)+'" src="'+src+'">':'<span class="'+cls+' placeholder">'+icon('leaf',24)+'</span>';
  };
  // Decode and re-encode on the device. No external references or file metadata are kept.
  async function compress(file){
    if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>6*1024*1024) throw Error('请选择 6 MB 以内的 JPG、PNG 或 WebP 图片');
    const url=URL.createObjectURL(file);
    try{
      const img=new Image();img.src=url;
      try{await img.decode();}catch{throw Error('图片解码失败，请更换文件');}
      if(img.width<120||img.height<120||img.width*img.height>36000000) throw Error('图片短边至少 120 像素，总像素不超过 3600 万');
      const canvas=document.createElement('canvas'),scale=Math.min(1,1280/Math.max(img.width,img.height));
      canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
      const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/jpeg',.85);
    }finally{URL.revokeObjectURL(url);}
  }
  async function poster(canvas,d,assets) {
    if(!canvas)return;
    const c=Market.channels.indexOf(d.channel),W=1080,H=[1440,1080,1620][c];
    canvas.width=W;canvas.height=H;
    const t=canvas.getContext('2d'),color=d.brand.color;
    const rect=(x,y,w,h,r,fill)=>{t.fillStyle=fill;t.beginPath();t.roundRect(x,y,w,h,r);t.fill();};
    const write=(s,x,y,size,max,ink,weight=600,align='left')=>{
      t.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';t.textAlign=align;t.textBaseline='middle';t.fillStyle=ink;
      t.fillText(s,x,y,max);
    };
    const photoH=Math.round(H*.57);
    rect(0,0,W,H,0,'#fffdf5');
    rect(0,0,W,photoH,0,color);
    const src=imgSrc(d.image,assets);
    if(src){
      const img=new Image();img.src=src;
      await img.decode();
      if(!canvas.isConnected)return;
      const scale=Math.max(W/img.width,photoH/img.height),sw=W/scale,sh=photoH/scale;
      t.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,0,0,W,photoH);
    }else write('请为商品选择配图',W/2,photoH/2,50,850,'white',600,'center');
    const grad=t.createLinearGradient(0,0,0,215);grad.addColorStop(0,'#13201280');grad.addColorStop(1,'#13201200');
    rect(0,0,W,215,0,grad);
    rect(48,46,300,80,40,'#fffffff5');
    write(d.brand.name,198,87,40,248,color,800,'center');
    write(d.brand.phrase,1027,87,32,630,'white',600,'right');
    const band=H-photoH;
    rect(0,photoH-9,W,10,0,color);
    write(d.title,54,photoH+band*.22,c===1?75:92,973,color,850);
    const split=d.sub.length>18;
    const lines=split?[Array.from(d.sub).slice(0,17).join(''),Array.from(d.sub).slice(17).join('')]:[d.sub];
    lines.forEach((s,i)=>write(s,58,photoH+band*.45+(split?i*50-18:0),c===1?38:44,960,'#38433c',500));
    t.strokeStyle='#dadfd1';t.lineWidth=2;t.beginPath();t.moveTo(58,photoH+band*.65);t.lineTo(W-58,photoH+band*.65);t.stroke();
    write(d.price?'¥'+Market.money(d.product.price)+' / 斤':d.product.origin,56,photoH+band*.8,c===1?58:64,480,d.price?'#c04b30':color,750);
    rect(565,photoH+band*.8-49,455,98,49,color);
    write(d.closing,792,photoH+band*.8,40,393,'white',700,'center');
    if(d.demo||d.image?.startsWith('tile'))write(d.demo?'合成示例  ·  仅供演示':'AI 配图  ·  仅供示意',W-58,H-25,22,440,'#69776e',400,'right');
  }
  return {icon,esc,spark,load,tiles,pic,imgSrc,compress,poster};
})();
