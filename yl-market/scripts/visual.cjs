// File-mode comparison on clean, disposable Chrome profiles.
const {chromium}=require('playwright');
const {session}=require('./stock.cjs');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const M=require('../core.js');
const before=process.argv.includes('--before');
const dir=path.resolve(__dirname,'../docs/studio',before?'before':'after');
const save=process.argv.includes('--capture');
const note='周六早上，把洗好的草莓铺在一片热吐司上。';
async function scenario(browser,width){
  const s=await session(browser,width),{p,q,click,button,read,select,adjust,reload,close}=s;
  const height=width===390?844:900;
  await p.setViewportSize({width,height});
  const tab=j=>q('nav button').nth(j).click();
  const field=k=>q('[data-field="'+k+'"]');
  const stable=async()=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(560);};
  const fit=async()=>{const bad=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.studio,.writing,.artwork,.channels,dialog[open],.situation,.modalbody,.detail,.hero,.leaderboard')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth]));assert.deepEqual(bad,[]);};
  const shot=async name=>{
    await p.evaluate(()=>scrollTo(0,0));await stable();await fit();
    if(!before&&save)await q('#notice.show').waitFor({state:'hidden'});
    if(save){fs.mkdirSync(dir,{recursive:true});
      const file=path.join(dir,width+'-'+name+'.png');
      if(before&&fs.existsSync(file))throw Error('Do not overwrite baseline');
      await p.screenshot({path:file});
    }
  };
  const switchTo=async j=>q('[data-act="channel"][data-id="'+j+'"]').click();
  const date=async d=>{await tab(0);await q('#date').fill(d);await q('#date').press('Tab');await tab(1);};
  const init=await read(),lead=init.products.find(x=>x.name==='红颜草莓');
  assert.ok(lead);
  const ranked=M.rank(init.products,init.date),pair=M.pairWith(ranked,ranked.find(x=>x.name===lead.name));
  await shot('selection');await select(lead.name);
  await click('pair');await click('create');await q('#chooseBrand').selectOption('1');
  await q('#chooseChannel').selectOption('1');await click('generate');
  const d=(await read()).draft;assert.equal(d.pair.name,pair.name);
  const title='周末尝鲜｜'+lead.name;
  await field('title').fill(title);await field('body').fill(d.body+'\n'+note);
  await shot('editor');await click('sync');await click('confirmSync');
  await switchTo(2);const transferred=(await field('body').inputValue()).includes(note);
  await switchTo(1);assert.ok((await field('body').inputValue()).includes(note));
  const term=d.brand.bans.split('、')[0];
  await field('title').fill(term+title);assert.ok(await button('submit').isDisabled());
  await shot('word');await field('title').fill(title);
  await click('submit');await click('review');await q('#reviewer').fill('演示复核甲');await q('#confirmed').check();await click('approve');
  const approved=(await read()).draft;
  const tomorrow=new Date(M.day(init.date)*86400000+86400000).toISOString().slice(0,10);
  await date(tomorrow);assert.equal(await button('txt').count(),1);
  await adjust(lead.name);await q('#skuPrice').fill(String(lead.price+3));await click('saveAdjustment');await tab(1);
  await shot('price');assert.equal(await button('txt').count(),0);
  if(!before){
    for(const key of ['price','photo','title'])assert.equal(await q('.pinMark.'+key).count(),1);
    assert.ok(await q('.pinMark.price').evaluate(el=>{
      const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }));
  }
  await click('repair');await click('confirmRepair');
  assert.ok((await field('body').inputValue()).includes(note));
  const fixed=(await read()).draft;
  if(!before){
    await click('contrast');
    assert.ok((await q('.compareGrid').innerText()).includes(approved.version));await fit();
    await shot('compare');await click('close');
  }
  await adjust(pair.name);await click('saveAdjustment');await tab(1);
  if(!before){
    await click('repair');assert.ok(!await q('#keepParagraphs').isChecked());await q('#keepParagraphs').check();
    await click('confirmRepair');await click('contrast');
    assert.ok((await q('.copyDelta').textContent()).includes(note));await fit();
    await click('close');await reload();await tab(1);
  }else{await click('repair');await click('confirmRepair');}
  const retained=(await field('body').inputValue()).includes(note);
  if(!before)assert.ok(transferred&&retained);
  const report={width,height,date:init.date,name:lead.name,price:lead.price,pair:pair.name,transferred,retained,approved:approved.version,fixed:fixed.version};
  console.log(report);
  await close();return report;
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{const runs=[];for(const width of [1440,390])runs.push(await scenario(browser,width));
    if(save)fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(runs,null,2)+'\n',{flag:before?'wx':'w'});
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
