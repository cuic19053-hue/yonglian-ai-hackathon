'use strict';
const {chromium}=require('playwright');
const {session}=require('./stock.cjs');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const out=path.resolve(__dirname,'../docs/supply');
const before=process.argv.includes('--before'),capture=process.argv.includes('--capture');
const fixture={sku:'红颜草莓',date:'2026-12-15',onHand:50,committed:10,reserve:4,request:[20,20,20]};
const report={fixture,baseline:before,views:[]};
function write(name,data){
  if(!capture)return;
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,name),data,{flag:before?'wx':'w'});
}
async function screenshot(s,name){
  if(!capture)return;
  await s.q('#notice.show').waitFor({state:'hidden'});
  await s.p.evaluate(()=>document.fonts.ready);await s.p.waitForTimeout(450);
  write(name+'.png',await s.p.screenshot());
}
async function download(s,action){
  const file=s.p.waitForEvent('download');
  await action();
  return fs.readFileSync(await (await file).path());
}
async function create(browser,width){
  const s=await session(browser,width,{viewport:{width,height:width===390?844:900},hasTouch:width===390,reducedMotion:width===390?'reduce':'no-preference'});
  const {q,p,click,read}=s;
  s.tab=j=>q('nav button').nth(j).click();
  s.channel=j=>q('[data-act="channel"][data-id="'+j+'"]').click();
  s.field=k=>q('[data-field="'+k+'"]');
  s.approve=async()=>{
    await click('submit');await click('review');await q('#reviewer').fill('演示复核岗');
    await q('#confirmed').check();await click('approve');await q('#poster[data-painted]').waitFor();
  };
  const init=await read();assert.equal(init.date,fixture.date);
  assert.equal(init.products[init.selected].name,fixture.sku);
  assert.equal(await q('[data-act="supplyBoard"]').count(),before?0:1);
  if(width===1440)await screenshot(s,(before?'before':'after')+'-board');
  await click('pair');await click('create');await q('#chooseChannel').selectOption('1');await click('generate');
  await click('framePhoto');await q('#demoPack').click();await q('#backPhoto').waitFor();
  await q('#applyFrame').click();
  await s.field('body').fill((await s.field('body').inputValue())+'\n周六早上把草莓铺在热吐司上。');
  await click('sync');await click('confirmSync');
  assert.equal((await read()).draft.pair.name,'烟薯25号');
  return s;
}
async function baseline(browser){
  if(capture&&fs.existsSync(path.join(out,'before.json')))throw Error('已留存改前实测，请勿覆盖');
  const s=await create(browser,1440);
  const delivered=[];
  for(const i of [1,0,2]){
    if(i!==1)await s.channel(i);
    const line='本渠道限供'+fixture.request[i]+'斤';
    await s.field('closing').fill(line);
    await s.approve();
    const txt=(await download(s,()=>s.click('txt'))).toString('utf8');
    assert.ok(txt.includes(line));const d=(await s.read()).draft;
    delivered.push({channel:d.channel,version:d.version,closing:d.closing});
  }
  await s.p.evaluate(()=>scrollTo(0,0));await screenshot(s,'before-studio');
  report.views.push({width:1440,delivered});
  await s.close();
}
async function verify(browser,width){
  const s=await create(browser,width);
  const {p,q,read,click,tab,field,button,channel,reload}=s;
  const mobile=width===390;
  const fit=async()=>{
    const bad=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.supplyDialog,.poolLine,.poolIntro,.poolLayout,.stockEntry,.channels')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(bad,[]);
  };
  const amounts=()=>q('.poolLine output').evaluateAll(nodes=>nodes.map(n=>Number(n.textContent)));
  const enter=async el=>mobile?el.tap():el.press('Enter');
  const delivered=[];
  const original=(await read()).draft;
  await field('closing').fill('本渠道限供20斤');
  assert.ok(await button('submit').isDisabled());
  assert.match(await q('#hint-closing').textContent(),/数量/);
  await enter(button('supplyStudio'));
  assert.equal(await q('input[data-bind]:checked').count(),2);
  await click('close');await field('closing').fill(original.closing);
  await enter(button('supplyStudio'));
  assert.deepEqual(await amounts(),[12,12,12]);
  await fit();await screenshot(s,width+'-balance');
  await q('#onHand').fill('');assert.ok(await q('#savePool').isDisabled());
  await q('#onHand').fill('9');assert.match(await q('#poolCompare').innerText(),/超过/);
  await screenshot(s,width+'-conflict');
  await enter(q('#resetPool'));assert.equal(await q('#onHand').inputValue(),'50');
  await q('#poolSource').fill('  ');assert.ok(await q('#savePool').isDisabled());
  await enter(q('#resetPool'));
  await p.evaluate(()=>{window.barMoves=0;document.querySelector('.poolDemand').addEventListener('transitionrun',e=>{
    if(e.propertyName==='width'&&e.target.parentElement.classList.contains('poolBar'))window.barMoves++;
  });});
  await q('#poolMethod').selectOption('3');
  assert.deepEqual(await amounts(),[8,8,20]);
  if(!mobile)await p.waitForFunction(()=>window.barMoves>=3);
  const transitions=await p.evaluate(()=>window.barMoves);
  await screenshot(s,width+'-priority');
  if(mobile)assert.equal(await p.evaluate(()=>document.getAnimations().filter(t=>t.effect?.target?.closest('.supplyDialog')).length),0);
  await enter(q('#savePool'));await q('#dialog').waitFor({state:'hidden'});
  await reload();await tab(1);
  await fit();
  for(const j of [1,0,2]){
    if(j!==1)await channel(j);
    const d=(await read()).draft,amount=[8,8,20][j];
    assert.equal(d.closing,'本渠道限供'+amount+'斤');assert.equal(d.allot.amount,amount);
    assert.equal(d.status,'editing');assert.deepEqual(d.frame,original.frame);assert.match(d.body,/吐司/);
    await s.approve();
    const txt=(await download(s,()=>click('txt'))).toString('utf8');
    assert.ok(txt.includes(d.closing));assert.doesNotMatch(txt,/模拟选品岗|早班盘点/);
    const png=await download(s,()=>click('png'));
    const different=await p.evaluate(async src=>{
      const img=new Image();img.src=src;await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      c.getContext('2d').drawImage(img,0,0);
      const pixels=canvas=>new Uint32Array(canvas.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
      const a=pixels(c),b=pixels(document.querySelector('#poster'));
      return a.reduce((n,x,i)=>n+(x!==b[i]),0);
    },'data:image/png;base64,'+png.toString('base64'));
    assert.equal(different,0);
    if(!mobile){write('channel-'+j+'.png',png);write('channel-'+j+'.txt',txt);}
    delivered.push({version:d.version,channel:d.channel,closing:d.closing,amount,different});
  }
  assert.equal(delivered.reduce((n,x)=>n+x.amount,0),36);
  await p.evaluate(()=>scrollTo(0,0));await screenshot(s,width+'-approved');
  await p.keyboard.press('Alt+j');await q('yl-handoff select').selectOption({label:'第9行 · 渠道分货'});
  const txt=(await download(s,()=>q('yl-handoff #save').click())).toString('utf8');
  assert.match(txt,/可分 36 斤/);assert.match(txt,/社群团购 20→8斤/);
  if(!mobile)write('handoff.txt',txt);
  await q('yl-handoff #close').click();
  await tab(0);await click('supplyBoard');
  await q('#onHand').fill('49'); // 35 → [8,7,20], one channel changes.
  assert.deepEqual(await amounts(),[8,7,20]);assert.match(await q('#poolPlanNote').innerText(),/V0001/);
  assert.ok(await q('#savePool').isDisabled());
  assert.match(await q('#impactCheck').innerText(),/V0001.*8→7/);
  assert.ok(await q('#impactCheck').evaluate(el=>el.getBoundingClientRect().bottom<innerHeight));
  await screenshot(s,width+'-impact');
  await q('#impactAck').check();await q('#onHand').fill('48');
  assert.ok(await q('#savePool').isDisabled());await q('#onHand').fill('49');await q('#impactAck').check();
  await enter(q('#savePool'));await reload();await tab(1);
  const holds=Object.keys((await read()).holds);assert.deepEqual(holds,['V0001']);
  assert.equal(await button('png').count(),1);
  await channel(1);assert.equal(await button('txt').count(),0);
  assert.match(await q('.situation').innerText(),/8 → 7/);
  await p.evaluate(()=>scrollTo(0,0));await screenshot(s,width+'-stop');
  await click('repair');await click('confirmRepair');await click('supplyStudio');await enter(q('#savePool'));
  assert.equal(await field('closing').inputValue(),'本渠道限供7斤');
  assert.ok(await button('submit').isDisabled());assert.match(await q('#check').innerText(),/核销/);
  await tab(3);await click('resolve');await q('#resolution').selectOption('2');
  await q('#operator').fill('模拟渠道岗');await q('#reason').fill('合成练习，旧宣传物已撤回');
  await click('logRecall');await tab(1);await s.approve();
  const fixed=(await download(s,()=>click('txt'))).toString('utf8');
  assert.match(fixed,/本渠道限供7斤/);assert.match(fixed,/吐司/);
  const end=await read();assert.ok(end.holds.V0001);assert.equal(end.history.at(-1).draft.closing,'本渠道限供8斤');
  // Reset an isolated practice without changing the regular session.
  const work=p.url();
  await p.goto(new URL('分货演练.html',work).href);
  await p.waitForURL(work+'?practice=supply');
  await q('#savePool').waitFor();await fit();
  assert.equal(await q('[data-bind]:checked').count(),3);
  for(const w of [320,768,1024]){
    await p.setViewportSize({width:w,height:844});await fit();
    if(w===320&&!mobile){
      await screenshot(s,'final-320');
      assert.ok(await q('.poolLine label').evaluateAll(labels=>labels.every(x=>x.offsetHeight<=40)));
    }
    await q('#onHand').fill('99999');await q('#ask0').fill('99999');await fit();await q('#resetPool').click();
  }
  await p.setViewportSize({width,height:mobile?844:900});
  await q('#poolMethod').selectOption('3');await enter(q('#savePool'));
  await q('.practiceBar button').click();await q('#savePool').waitFor();assert.deepEqual(await amounts(),[12,12,12]);
  for(const [id,value] of Object.entries({committed:0,reserve:0,onHand:3,ask0:1,ask1:3,ask2:3}))
    await q('#'+id).fill(String(value));
  const initialSplit=await amounts();assert.deepEqual(initialSplit,[1,1,1]);
  await enter(q('#savePool'));await enter(button('supplyStudio'));
  await q('#onHand').fill('4');
  const rounded=await amounts();assert.deepEqual(rounded,[0,2,2]);
  assert.match(await q('#poolCompare').innerText(),/小红书从 1 斤降至 0 斤/);
  await fit();await screenshot(s,width+'-rounding');
  await enter(q('#protectShare'));
  const prioritySplit=await amounts();assert.deepEqual(prioritySplit,[1,2,1]);
  assert.equal(await q('#protectShare').count(),0);
  await click('close');await enter(button('supplyStudio'));
  assert.deepEqual(await amounts(),initialSplit);
  await q('#onHand').fill('4');await enter(q('#protectShare'));await enter(q('#savePool'));
  assert.equal(await field('closing').inputValue(),'本渠道限供2斤');
  await enter(button('supplyStudio'));assert.deepEqual(await amounts(),prioritySplit);
  for(const key of ['committed','reserve','onHand'])await q('#'+key).fill('0');
  assert.ok(await q('#savePool').isDisabled());await q('#impactAck').check();await enter(q('#savePool'));
  assert.match(await q('.situation').innerText(),/缺货/);assert.ok(await button('submit').isDisabled());
  await p.goto(work);await q('.product').first().waitFor();assert.deepEqual(await read(),end);
  report.views.push({width,delivered,holds,corrected:end.draft.closing,practiceIsolated:true,transitions,
    rounding:{request:[1,3,3],initialSplit,rounded,prioritySplit,cancelKeptOriginal:true}});
  await s.close();
  console.log(width,'分货、纠错、切换、撤稿回执、重开下载与隔离复位通过');
}
async function independent(browser){
  const {q,click,read,reload,close}=await session(browser,1024);
  const sample=require('../core.js').template().trim().split(/\r?\n/);
  const text=[sample[0],sample.find(x=>x.startsWith('冬笋,'))].join('\n');
  // Exercise the empty local-input branch with the built-in synthetic row only.
  await click('import');await q('#csvtext').fill(text);await q('#example').uncheck();
  await click('preview');await click('confirmImport');await click('supplyBoard');
  assert.equal(await q('#onHand').inputValue(),'');assert.ok(await q('#savePool').isDisabled());
  assert.equal(await q('#resetPool').count(),0);
  for(const [field,value] of Object.entries({onHand:33,committed:6,reserve:2,ask0:8,ask1:5,ask2:0,poolLot:'演示乙',poolOperator:'合成岗',poolSource:'合成试算'}))
    await q('#'+field).fill(String(value));
  assert.equal(await q('#poolResult').innerText(),'余 12 斤');
  await click('close');assert.equal((await read()).supplies,undefined);
  await click('supplyBoard');assert.equal(await q('#onHand').inputValue(),'');
  for(const [field,value] of Object.entries({onHand:13,committed:6,reserve:2,ask0:8,ask1:5,ask2:0,poolLot:'演示乙',poolOperator:'合成岗',poolSource:'合成试算'}))
    await q('#'+field).fill(String(value));
  await q('#savePool').click();await reload();
  const [plan]=(await read()).supplies;
  assert.equal(plan.name,'冬笋');assert.deepEqual(plan.allocated,[3,2,0]);
  report.independent={name:plan.name,source:'内置合成行测试无预填分支',available:plan.available,request:plan.request,allocated:plan.allocated};
  await close();console.log('冬笋独立样例，缺测、余量、取消、不足与重载通过');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  try{
    report.chrome=browser.version();
    if(before)await baseline(browser);
    else {
      for(const width of [1440,390])await verify(browser,width);
      await independent(browser);
    }
    write(before?'before.json':'after.json',JSON.stringify(report,null,2)+'\n');
    console.log(report);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
