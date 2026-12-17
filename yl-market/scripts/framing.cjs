// Run the actual file:// application against synthetic data in fresh Chrome contexts.
'use strict';
const {chromium}=require('playwright');
const {session}=require('./stock.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const F=require('../framing.js');
const M=require('../core.js');
const out=path.resolve(__dirname,'../docs/framing');
const capture=process.argv.includes('--capture');
const report={source:'本机合成图，Chrome file://，无外部请求',posters:[]};
function record(name,data){
  if(!capture)return;
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,name),data);
}
async function shot(p,name){
  if(capture){
    await p.evaluate(()=>document.fonts.ready);
    await p.waitForTimeout(240);
    record(name+'.png',await p.screenshot());
  }
}
async function take(p,trigger){
  const event=p.waitForEvent('download');
  await trigger();
  return fs.readFileSync(await (await event).path());
}
async function init(browser,lead='红颜草莓'){
  const s=await session(browser,1440,{viewport:{width:1440,height:930},reducedMotion:'reduce'});
  assert.equal(new URL(s.p.url()).protocol,'file:');
  await s.select(lead);
  await s.click('create');await s.q('#chooseChannel').selectOption('1');await s.click('generate');
  s.tab=j=>s.q('nav button').nth(j).click();
  s.rect=k=>s.q('[data-rect="'+k+'"]');
  s.open=async()=>{await s.click('framePhoto');await s.q('#keyRect').waitFor();};
  return s;
}
async function exportCheck(s,name,expectedPadded=false){
  const {p,q,click,read}=s;
  await click('submit');await click('review');
  assert.match(await q('.claimreview').innerText(),/包装安全区.*|标注映射/);
  await q('#reviewer').fill('合成复核岗');await q('#confirmed').check();await click('approve');
  const d=(await read()).draft,r=F.result(d);
  assert.equal(d.status,'approved');assert.equal(r.padded,expectedPadded);
  assert.equal(r.chosen.kept,1);
  await q('#poster[data-painted]').waitFor();
  const png=await take(p,()=>click('png'));
  // Decode the exported file. Compare with the live canvas and the same (unmarked) center crop.
  const proof=await p.evaluate(async url=>{
    const img=new Image();img.src=url;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    c.getContext('2d').drawImage(img,0,0);
    const old=document.createElement('canvas');old.hidden=true;document.body.append(old);
    await UI.poster(old,{...state.draft,frame:undefined},state.assets);
    const pix=el=>new Uint32Array(el.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
    const a=pix(c),b=pix(document.querySelector('#poster')),base=pix(old);
    let diff=0,changed=0;
    for(let i=0;i<a.length;i++){if(a[i]!==b[i])diff++;if(a[i]!==base[i])changed++;}
    old.remove();
    return {width:img.width,height:img.height,diff,changed};
  },'data:image/png;base64,'+png.toString('base64'));
  assert.equal(proof.diff,0);assert.ok(proof.changed>0);
  assert.equal(proof.width,1080);
  assert.equal(proof.height,[1440,1080,1620][M.channels.indexOf(d.channel)]);
  report.posters.push({name,version:d.version,channel:d.channel,...proof,plan:F.summary(d)});
  if(name==='social')record('poster.png',png);
}
function matrix(frame,draft){
  return M.channels.map(channel=>{
    const d={...draft,channel,frame};
    const r=F.result(d);
    return {channel,window:[r.w,r.h],safe:r.safe,sourceArea:frame.w*frame.h,
      visibleCenter:r.center.visible,safeCenter:r.center.kept,visibleShift:r.best.visible,safeShift:r.best.kept,
      sourceRect:r.best.src};
  });
}
async function regular(browser){
  const s=await init(browser),{p,q,click,button,read,rect,open,reload,adjust,tab,close}=s;
  await open();await q('#demoPack').click();await q('#backPhoto').waitFor();
  const scores=()=>q('.frameRow figcaption').allTextContents();
  assert.deepEqual(await scores(),['2.7%','满铺 100%','46.5%','满铺 100%','3.6%','满铺 100%']);
  await shot(p,'channels');
  for(const width of [320,390,1024,1440]){
    await p.setViewportSize({width,height:width<600?844:930});
    const overflow=await p.evaluate(()=>[...document.querySelectorAll('#dialog,.frameDesk,.frameRow,.frameInput,.frameOutput,.modalbody')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
    assert.deepEqual(overflow,[]);
  }
  await q('#ratioTest').click();
  assert.match(await q('#frameResults').innerText(),/不可兼得.*78.8%/);
  await shot(p,'extreme');
  await q('#padKey').check();
  assert.match(await q('#frameResults').innerText(),/112 × 87 px/);
  await shot(p,'padding');
  await q('#padKey').uncheck();await q('#channelsTest').click();
  await rect('x').fill('1350');assert.ok(await q('#applyFrame').isDisabled());
  await rect('x').fill('');assert.ok(await q('#applyFrame').isDisabled());
  await q('#resetKey').click();
  const drag=async(selector,dx,dy)=>{
    const {x,y,width,height}=await q(selector).boundingBox();
    await p.mouse.move(x+width/2,y+height/2);await p.mouse.down();
    await p.mouse.move(x+width/2+dx,y+height/2+dy,{steps:5});await p.mouse.up();
  };
  await drag('#keyRect span',10,3);assert.ok(+await rect('w').inputValue()>340);
  await q('#resetKey').click();
  await drag('#keyRect',-140,0);
  assert.ok(+await rect('x').inputValue()<700);
  report.misplaced=await q('#frameDecision').innerText();
  assert.match(report.misplaced,/100% → 100%.*未覆盖/);
  await shot(p,'misplaced');
  await q('#applyFrame').click();assert.ok(await button('submit').isDisabled());
  await open();await q('#allKey').click();await q('#applyFrame').click();
  assert.ok(await button('submit').isDisabled());
  assert.match(await q('#pictureNote').innerText(),/过宽/);
  await open();await q('#resetKey').click();await q('#applyFrame').click();
  const draft=(await read()).draft;
  report.sample=matrix(draft.frame,draft);
  report.extreme=F.compare({...draft.frame,pad:true},{w:540,h:960});
  await click('sync');assert.match(await q('#dialog').innerText(),/满铺上限/);await click('confirmSync');
  await reload();await tab(1);
  assert.deepEqual((await read()).draft.frame,draft.frame);
  for(const [j,name] of [[1,'social'],[0,'note'],[2,'store']]){
    if(j!==1)await q('[data-act="channel"][data-id="'+j+'"]').click();
    assert.deepEqual((await read()).draft.frame,draft.frame);
    await exportCheck(s,name);
  }
  await open();assert.equal(await q('#applyFrame').count(),0);await click('close');
  await p.keyboard.press('Alt+j');
  await q('yl-handoff select').selectOption({label:'第19行 · 包装安全区'});
  const handoff=await take(p,()=>q('yl-handoff #save').click());
  const content=handoff.toString('utf8');
  for(const channel of M.channels)assert.ok(content.includes(channel));
  assert.equal((content.match(/1030,147,340,264/g)||[]).length,3);
  record('handoff.txt',handoff);
  await q('yl-handoff #close').click();
  await adjust('红颜草莓');await click('saveAdjustment');await reload();await tab(1);
  assert.equal(await button('png').count(),0);
  assert.match(await q('.situation').innerText(),/缺货/);
  const held=await read();
  report.stockHeld=held.history.filter(h=>held.holds[h.draft.version]).length;
  assert.equal(report.stockHeld,3);
  await tab(3);await click('record');assert.equal(await q('#dialog [data-act="png"]').count(),0);
  await close();
}
async function restricted(browser){
  const s=await init(browser),{p,q,click,button,open,tab,read,close}=s;
  const data=await p.evaluate(()=>UI.imgSrc('pack0',[]).split(',')[1]);
  await click('chooseImage');await click('addHere');
  await q('#imagefile').setInputFiles({name:'单渠道合成样图.jpg',mimeType:'image/jpeg',buffer:Buffer.from(data,'base64')});
  await q('#imagePreview img').waitFor();
  await click('saveHere');assert.match(await q('#error').innerText(),/授权/);
  await q('#rights').check();await click('saveHere');
  await open();
  assert.equal(await q('.frameRow canvas').count(),2);
  assert.equal(await q('.frameRow>span.warn').count(),2);
  await q('#allKey').click();await q('#padKey').check();await q('#applyFrame').click();
  await click('sync');await click('confirmSync');
  report.denied=Object.values((await read()).variants).filter(v=>!v.image&&!v.frame).length;
  assert.equal(report.denied,2);
  await exportCheck(s,'padded-social',true);
  await tab(2);await q('[data-act="viewImage"]').first().click();await click('revoke');await click('confirmRevoke');
  await tab(1);assert.match(await q('.situation').innerText(),/授权已撤回/);
  assert.equal(await button('png').count(),0);
  await tab(3);await click('record');assert.equal(await q('#dialog [data-act="png"]').count(),0);
  report.revokeHeld=true;
  await close();
}
// Separate synthetic portrait, introduced after the geometry and the packaging example were fixed.
async function portrait(browser){
  const s=await init(browser,'冬笋'),{p,q,click,rect,open,read,close}=s;
  const data=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=716;c.height=1196;
    const t=c.getContext('2d');
    t.fillStyle='#456254';t.fillRect(0,0,716,1196);
    t.fillStyle='#d2b375';t.fillRect(36,39,644,1118);
    t.fillStyle='#feeecd';t.fillRect(75,790,271,178);
    t.fillStyle='#194236';t.font='bold 48px sans-serif';t.fillText('冬笋',99,863);
    t.font='26px sans-serif';t.fillText('合成试样  350 g',99,923);
    return c.toDataURL().split(',')[1];
  });
  await click('chooseImage');await click('addHere');
  await q('#imagefile').setInputFiles({name:'竖向冬笋合成样图.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
  await q('#imagePreview img').waitFor();
  for(const input of await q('[name=permitted]').all())await input.check();
  await q('#rights').check();await click('saveHere');await open();
  for(const [k,v] of Object.entries({w:271,h:178,x:75,y:790}))await rect(k).fill(String(v));
  await shot(p,'portrait');
  await q('#applyFrame').click();
  const d=(await read()).draft;
  report.heldOut=matrix(d.frame,d);
  assert.deepEqual(report.heldOut.map(v=>v.safeShift),[1,1,1]);
  await click('sync');await click('confirmSync');
  for(const j of [1,0,2]){
    if(j!==1)await q('[data-act="channel"][data-id="'+j+'"]').click();
    await exportCheck(s,'portrait-'+j);
  }
  await click('duplicate');await open();await q('#clearFrame').click();
  assert.equal((await read()).draft.frame,undefined);
  assert.ok((await read()).history[0].draft.frame);
  await click('chooseImage');await q('[data-key="tile2"]').click();
  assert.equal((await read()).draft.image,'tile2');
  await close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
  try{
    report.browser=browser.version();
    await regular(browser);console.log('合成包装、拖动、极端比例、三版交接与缺货通过');
    await restricted(browser);console.log('单渠道授权、留边导出及撤权通过');
    await portrait(browser);console.log('独立竖图、三版导出与旧版保护通过');
    record('report.json',JSON.stringify(report,null,2)+'\n');
    console.log('PNG 逐像素对照',report.posters.length);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
