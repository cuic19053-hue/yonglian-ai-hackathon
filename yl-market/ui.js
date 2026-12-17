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
  const tiles=[],packs=[];
  // A local packaging mockup for the same synthetic SKU. No new upload or rights record.
  function packShot(tile,name){
    const canvas=document.createElement('canvas');
    const {width,height,cx,half,top}=Framing.sample;
    canvas.width=width;canvas.height=height;
    const t=canvas.getContext('2d');
    const paper='#fff5d9',ink='#153f34',gold='#e5bd6c';
    const box=(x,y,w,h,r,fill)=>{
      t.fillStyle=fill;t.beginPath();t.roundRect(x,y,w,h,r);t.fill();
    };
    t.drawImage(tile,0,(tile.height-tile.width*.54)/2,tile.width,tile.width*.54,0,0,1000,540);
    const shadow=t.createLinearGradient(750,0,980,0);
    shadow.addColorStop(0,'#17382700');shadow.addColorStop(1,'#102a1cd9');
    box(750,0,235,540,0,shadow);
    box(951,0,489,540,0,ink);
    box(956,0,12,540,0,'#34604b');
    box(973,0,3,540,0,gold);
    for(let k=-2;k<10;k++){
      t.strokeStyle='#48705a';t.lineWidth=1.6;t.beginPath();
      t.ellipse(1200,70*k,257,112,-.28,0,Math.PI*2);t.stroke();
    }
    box(1004,72,392,417,80,gold);box(1009,77,382,407,76,ink);
    box(1016,84,368,393,70,paper);
    const line=(s,y,font,color=ink)=>{
      t.textAlign='center';t.textBaseline='middle';t.font=font;t.fillStyle=color;t.fillText(s,cx,y,2*half-34);
    };
    line('✦',122,'bold 38px serif','#966331');
    line('时 令 鲜 选',top+30,'bold 31px "Microsoft YaHei"');
    line(name,254,'bold 70px "SimSun",serif');
    box(1060,305,280,2,0,'#ba9154');
    line('净含量  500 g',346,'bold 37px "Microsoft YaHei"');
    line('合成包装  ·  仅供演示',390,'24px "Microsoft YaHei"','#92512c');
    for(let k=0;k<58;k++)box(1085+4*k,419,k%3?1:3,22,0,ink);
    return canvas.toDataURL('image/jpeg',.94);
  }
  async function load(){
    const img=new Image();
    img.src=window.YL_MARKET_IMAGE;
    await img.decode();
    const w=img.naturalWidth/3,h=img.naturalHeight/3;
    const tile=document.createElement('canvas');
    tile.width=Math.floor(w)-6;tile.height=Math.floor(h)-6;
    for(let i=0;i<9;i++){
      const dx=-Math.round(w*(i%3))-3,dy=-Math.round(h*Math.floor(i/3))-3;
      tile.getContext('2d').drawImage(img,dx,dy);
      tiles.push(tile.toDataURL('image/jpeg',.94));
      let url;
      packs.push(()=>{
        if(!url){
          tile.getContext('2d').drawImage(img,dx,dy);
          url=packShot(tile,Market.sampleProducts()[i].name);
        }
        return url;
      });
    }
  }
  const imgSrc=(id,assets)=>id?.startsWith('tile')?tiles[+id.slice(4)]:
    id?.startsWith('pack')?packs[+id.slice(4)]?.():assets.find(a=>a.id===id)?.url;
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
  const seasonIndex=date=>Math.floor((+date.slice(5,7)%12)/3);
  const season=date=>['冬日','春日','盛夏','金秋'][seasonIndex(date)];
  // Four original seasonal vignettes. Kept separate from product photography.
  function fruitPrint(date){
    const leaf=(x,y,r,s=1)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">
      <path fill="#42725a" d="M0 0Q12-28 55-12Q26 13 0 0"/>
      <path d="M0 0Q24-9 48-11M15-5l7-8M24-7l10 3M31-9l6-5" stroke="#e7edd0" fill="none" stroke-width="1.3"/></g>`;
    const berry=(x,y,r,s=1)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">
      <path fill="#d94b3b" d="M0 2C-32-5-28 24-6 46Q0 53 7 47C32 21 31-5 0 2"/>
      <path fill="#ba3529" d="M22 7Q33 19 7 47Q0 53-6 46Q21 23 22 7"/>
      ${Array.from({length:5},(_,j)=>Array.from({length:5-Math.floor(j*.78)},(_,k)=>`<path d="M${(k-(4-Math.floor(j*.78))/2)*8} ${10+j*7}l1 2" stroke="#ffe3a6" stroke-width="2" stroke-linecap="round"/>`).join('')).join('')}
      <path d="M0 1Q-3-10-10-12M0 0Q-12-7-21 5Q-9 4-4 2L-6 11L3 3L15 9L10 1L19 0Q6-6 0 0" stroke="#315b3f" fill="#315b3f" stroke-width="2"/></g>`;
    const citrus=`<g transform="translate(98 63) rotate(-18)"><circle r="30" fill="#ee8b32"/><circle r="27" fill="#fff4c7"/>
      ${Array.from({length:9},(_,i)=>`<path transform="rotate(${40*i})" d="M0-4L-6-20Q-7-26 1-25Q9-25 7-20L2-4Z" fill="${i%2?'#ffb742':'#ffa233'}"/>`).join('')}</g>`;
    const seasons=[
      citrus+berry(35,48,26,.68)+berry(64,39,-14,1.12),
      leaf(18,77,-44,1.22)+leaf(18,77,-8,1.6)+leaf(22,77,15,1.1)+berry(102,39,12,.92),
      '<path fill="#ef9481" d="M80 31C25 9 26 80 78 94C138 80 120 12 80 31"/><path d="M80 32Q102 55 78 92" fill="none" stroke="#cb5947" stroke-width="3"/>'+leaf(80,33,-155,.7),
      '<path fill="#e1a635" d="M66 23C44 24 59 40 36 58C1 93 98 112 93 69C90 48 75 53 75 32Q74 21 66 23"/>'+leaf(72,29,-15,.77)+leaf(73,28,-143,.67)
    ];
    return `<svg viewBox="0 0 150 100" aria-hidden="true" class="harvest"><path d="M9 79Q40 16 102 22L137 5M65 25L68 55" fill="none" stroke="#345f42" stroke-width="2"/>
      ${leaf(49,34,-148,.8)}${leaf(63,30,-35,.73)}${leaf(93,22,26,.92)}${leaf(94,23,-14,.85)}
      ${seasons[seasonIndex(date)]}
      <g transform="translate(120 37)">${[0,72,144,216,288].map(r=>`<ellipse cy="-7" ry="7" rx="4.7" fill="#fffdf2" stroke="#d0d3af" stroke-width=".75" transform="rotate(${r})"/>`).join('')}<circle r="4" fill="#eca63b"/></g></svg>`;
  }
  // Layout coordinates double as anchors for non-printing review notes.
  const plate=Framing.plate;
  function drawPhoto(t,img,plan,x=0,y=0){
    const [dx,dy,dw,dh]=plan.dst;
    t.drawImage(img,...plan.src,x+dx,y+dy,dw,dh);
  }
  function printLayout(t,d,j,img,rect,write){
    const {height:H,photo:[x,y,w,h],title,sub,price}=plate(d);
    const color=d.brand.color,paper='#fffdf3',ink='#193d31';
    const rgb=[1,3,5].map(n=>parseInt(color.slice(n,n+2),16)/255);
    const lum=rgb.reduce((v,q,i)=>v+[.2126,.7152,.0722][i]*(q<=.04045?q/12.92:((q+.055)/1.055)**2.4),0);
    const onColor=lum>.22?'#122f27':paper,onPaper=lum>.22?ink:color;
    rect(0,0,1080,H,0,paper);
    if(j===2)rect(0,0,1080,300,0,color);
    t.save();t.beginPath();t.roundRect(x,y,w,h,j===0?32:0);t.clip();
    if(img&&d.frame){
      const result=Framing.result(d);
      if(!result||img.width!==d.frame.width||img.height!==d.frame.height)throw Error('配图尺寸与标注不符，请重新框选');
      drawPhoto(t,img,result.chosen,x,y);
    }else if(img){
      const scale=Math.max(w/img.width,h/img.height),sw=w/scale,sh=h/scale;
      t.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,x,y,w,h);
    }else{
      rect(x,y,w,h,0,'#e2e6d6');write('请为商品选择配图',540,y+h/2,48,840,ink,600,'center');
    }
    if(j===1){
      const shade=t.createLinearGradient(0,0,0,206);shade.addColorStop(0,'#15271fde');shade.addColorStop(1,'#15271f00');
      rect(0,0,1080,207,0,shade);
    }
    t.restore();
    const headerInk=j===0?onPaper:j===2?onColor:'#ffffff',headerY=j===0?64:76;
    t.save();t.translate(85,headerY);t.fillStyle=headerInk;
    t.fill(new Path2D('M-2 22Q-34 22 -31 -14Q0 -11 -2 22M3 16Q-1 -25 34 -26Q34 11 3 16'));
    t.beginPath();t.arc(-8,-22,7,0,Math.PI*2);t.fill();t.restore();
    write(d.brand.name,138,headerY,43,310,headerInk,720);
    write(d.brand.phrase,1020,headerY,34,545,headerInk,550,'right');
    if(Framing.badge(d)){
      const label='主品 · '+d.product.name;
      t.font='600 35px "Microsoft YaHei",sans-serif';
      const width=Math.min(920,Math.ceil(t.measureText(label).width)+60);
      rect(64,y+h-107,width,72,36,'#142d24e8');
      write(label,94,y+h-70,35,width-60,'white');
    }
    const centered=j!==1,align=centered?'center':'left';
    write(d.title,centered?540:58,title,[94,82,103][j],966,j===2?onColor:onPaper,800,align);
    const copy=Array.from(d.sub),two=copy.length>18,cut=Math.ceil(copy.length/2);
    const lines=two?[copy.slice(0,cut).join(''),copy.slice(cut).join('')]:[d.sub];
    lines.forEach((line,k)=>write(line,centered?540:60,sub+(two?k*54-27:0),j===1?40:47,960,ink,500,align));
    rect(60,price-(j===1?88:112),960,2,1,'#d9decf');
    write(d.price?'¥'+Market.money(d.product.price)+' / 斤':d.product.origin,60,price,j===2?86:70,475,d.price?'#b63929':onPaper,750);
    rect(560,price-54,460,108,j===2?12:54,color);
    write(d.closing,790,price,41,398,onColor,680,'center');
    if(d.demo||d.image?.startsWith('tile'))write(d.demo?'合成示例  ·  仅供演示':'AI 配图  ·  仅供示意',1020,H-29,23,500,'#526556',400,'right');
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
    if(d.layout===2){
      const src=imgSrc(d.image,assets);
      if(d.image&&!src)throw Error('配图不可用，请更换后重新送审');
      const img=src?new Image():null;
      if(img){img.src=src;await img.decode();if(!canvas.isConnected)return;}
      printLayout(t,d,c,img,rect,write);
      return;
    }
    // Keep existing approved canvases unchanged.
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
    }else if(d.image)throw Error('配图不可用，请更换后重新送审');
    else write('请为商品选择配图',W/2,photoH/2,50,850,'white',600,'center');
    const grad=t.createLinearGradient(0,0,0,215);grad.addColorStop(0,'#13201280');grad.addColorStop(1,'#13201200');
    rect(0,0,W,215,0,grad);
    rect(48,46,300,80,40,'#fffffff5');
    write(d.brand.name,198,87,40,248,color,800,'center');
    write(d.brand.phrase,1027,87,32,630,'white',600,'right');
    // The offer below belongs to the lead even when the headline is only a theme.
    if(!d.title.includes(d.product.name)||(d.pair&&d.title.includes(d.pair.name))){
      const label='主品 · '+d.product.name;
      t.font='600 34px "PingFang SC","Microsoft YaHei",sans-serif';
      const width=Math.min(940,Math.ceil(t.measureText(label).width)+58);
      rect(50,photoH-113,width,72,36,'#102f29ed');
      write(label,79,photoH-77,34,width-58,'white');
    }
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
  return {icon,esc,spark,load,tiles,pic,imgSrc,compress,poster,plate,drawPhoto,fruitPrint,season};
})();
