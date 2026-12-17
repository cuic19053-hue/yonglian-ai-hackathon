// Pause the application's own Web Animations for deterministic consecutive frames.
const {chromium}=require('playwright');
const {session}=require('./stock.cjs');
const M=require('../core.js');
const path=require('node:path'),fs=require('node:fs');
const assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'../docs/studio/motion');
const capture=process.argv.includes('--capture');
async function run(browser,width){
  const mobile=width<600,height=mobile?844:900;
  const {q,p,click,button,read,adjust,close}=await session(browser,width,{hasTouch:mobile,reducedMotion:'no-preference'});
  await p.setViewportSize({width,height});
  const touch=async a=>mobile?button(a).tap():button(a).press('Enter');
  const field=k=>q('[data-field="'+k+'"]');
  const channel=j=>q('[data-act="channel"][data-id="'+j+'"]');
  const done=()=>q('#poster[data-painted]').waitFor();
  const fit=async()=>{
    const bad=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.line,.printFrame,.channels,.studio,.studioHead,.headActions,.basis,.writing,.artwork,.filterbar,#dialog[open]')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(bad,[]);
  };
  const initial=await read();
  await touch('browse');assert.notEqual((await read()).selected,initial.selected);
  if(mobile)await q('.back').tap();else await q('.back').press('Enter');
  assert.equal((await read()).selected,initial.selected);
  await touch('pair');await touch('create');await q('#chooseBrand').selectOption('1');await q('#chooseChannel').selectOption('1');await touch('generate');
  const d=(await read()).draft;
  await field('title').fill('周末尝鲜｜'+d.product.name);
  const custom='把十二月的清甜带到早餐桌上。';
  await field('body').fill(d.body.replace(M.voice(d.brand).intro,custom)+'\n周六早上，把洗好的草莓铺在一片热吐司上。');
  if(mobile){
    await touch('jumpCopy');assert.equal(await field('title').evaluate(el=>el===document.activeElement),true);
    await touch('jumpPoster');assert.ok(await button('contrast').evaluate(el=>el===document.activeElement));
  }
  await touch('startChannel');
  assert.equal(await q('[data-target]:checked').count(),1);
  await q('#carryText').uncheck();assert.doesNotMatch(await q('[data-preview-channel]').last().textContent(),/吐司/);
  await touch('close');assert.equal(Object.keys((await read()).variants).length,0);
  await touch('sync');await touch('confirmSync');await done();await fit();
  await p.evaluate(()=>scrollTo(0,0));
  await q('#notice.show').waitFor({state:'hidden'});
  const snap=async key=>{if(capture){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,width+'-'+key+'.png')});}};
  await snap('00');
  const times=[0,70,140,210,280,350,419];
  const tracks=await channel(2).evaluate(button=>{
    button.click();
    window.tracks=document.getAnimations().filter(x=>x.effect?.target?.matches('.oldPrint,.printFrame,.activeInk,.writing,.photoSlide,.canvasbox'));
    for(const a of window.tracks){a.pause();a.currentTime=0;}
    return window.tracks.map(x=>x.effect.target.className);
  });
  for(const item of ['oldPrint','printFrame','activeInk','panel writing','photoSlide'])assert.ok(tracks.includes(item),item);
  await done();
  for(const [i,t] of times.entries()){
    await p.evaluate(ms=>window.tracks.forEach(a=>a.currentTime=Math.min(ms,a.effect.getComputedTiming().endTime-.01)),t);
    await snap('0'+(i+1));
  }
  await p.evaluate(()=>window.tracks.forEach(a=>a.finish()));await p.waitForTimeout(120);await snap('08');
  assert.ok((await field('body').inputValue()).includes('吐司'));
  assert.ok((await field('body').inputValue()).startsWith(custom));
  assert.equal(await q('#poster').getAttribute('height'),'1620');
  assert.equal(await q('.oldPrint').count(),0);
  if(mobile)await channel(0).tap();else await channel(0).press('Enter');
  await done();await p.waitForTimeout(500);await snap('09');
  assert.equal((await read()).draft.channel,M.channels[0]);
  assert.equal(await q('#poster').getAttribute('height'),'1440');
  await p.evaluate(()=>{
    for(const j of [1,0,2,0,2,1])document.querySelector('[data-act=channel][data-id="'+j+'"]').click();
  });
  await done();await p.waitForTimeout(500);
  assert.equal(await q('.oldPrint, .rendering, .activeInk, .photoSlide').count(),0);
  assert.equal((await read()).draft.channel,M.channels[1]);assert.equal(await q('#poster').getAttribute('height'),'1080');
  assert.equal(await channel(1).evaluate(el=>el===document.activeElement),true);
  await p.emulateMedia({reducedMotion:'reduce'});
  await channel(2).press('Enter');await done();
  assert.equal(await q('.oldPrint,.activeInk').count(),0);
  assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
  const rule=d.brand.bans.split('、')[0];await field('title').fill(rule+d.product.name);
  assert.ok(await button('submit').isDisabled());assert.match(await q('#hint-title').textContent(),new RegExp(rule));
  await q('.pinMark.title').press('Enter');assert.ok(await field('title').evaluate(el=>el===document.activeElement));
  await field('title').fill('周末一起去尝鲜，看看今天到店的'+d.product.name);
  await field('sub').fill('这个季节，把果香留给清晨的餐桌，和家人一起分享甜蜜的好味道。');
  await field('body').fill((await field('body').inputValue()+'\n'+'长文'.repeat(180)).slice(0,400));
  await done();assert.equal(await q('.pinMark.title').count(),0);
  for(const w of [320,375,575,710,768,900,980,1130,1366]){await p.setViewportSize({width:w,height});await fit();}
  await p.setViewportSize({width,height});
  const nextDate=new Date((M.day(d.date)+1)*86400000).toISOString().slice(0,10);
  await q('#date').fill(nextDate);await q('#date').press('Tab');
  assert.equal((await read()).date,nextDate);assert.equal(await q('.pinMark').count(),0);
  await q('#date').fill(d.product.end);await q('#date').press('Tab');
  assert.equal(await q('.pinMark.title').count(),1);assert.equal(await button('submit').isDisabled(),true);
  assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
  await q('#date').fill(d.date);await q('#date').press('Tab');
  await p.evaluate(()=>{
    const draw=UI.poster;
    UI.poster=()=>{UI.poster=draw;return Promise.reject(new Error('synthetic decode failure'));};
  });
  await field('title').fill('新一天的'+d.product.name);
  await button('retryPaint').waitFor();assert.match(await q('#paintError').innerText(),/无法读取/);
  assert.ok(await button('submit').isDisabled());
  await touch('retryPaint');await done();assert.equal(await q('#paintError').innerText(),'');
  assert.ok(await button('submit').isEnabled());
  await field('title').fill(d.product.name+'配'+d.pair.name);
  await adjust(d.pair.name);await touch('saveAdjustment');await q('nav button').nth(1).click();
  assert.match(await q('#hint-title').innerText(),/缺货/);
  assert.equal(await q('.pinMark.photo, .pinMark.price').count(),0);
  await field('title').fill('新一天的'+d.product.name);
  assert.equal(await q('.pinMark.title').count(),0);
  assert.match(await q('#hint-body').innerText(),/缺货/);
  await q('nav button').nth(2).click();await q('[data-act="brand"][data-id="1"]').click();await touch('editBrand');
  await q('#bbans').fill('新一天');await touch('saveBrand');await q('nav button').nth(1).click();
  assert.equal(await q('.pinMark.title').count(),1);assert.match(await q('.situation').innerText(),/品牌禁用词/);
  await p.keyboard.press('Alt+j');await q('yl-handoff #list section').first().waitFor();
  assert.match(await q('yl-handoff #list').innerText(),/品牌/);await q('yl-handoff #close').click();
  await close();console.log(width,'channel frames, fast switching, touch or keyboard, reduced motion, long text, date, retry, live brand rule and handoff passed');
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{for(const width of [1440,390])await run(browser,width);}
  finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
