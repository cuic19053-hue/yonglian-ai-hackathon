// Only fill a disposable browser context. Never connect to an existing profile.
const {chromium}=require('playwright');
const {session}=require('./stock.cjs');
const M=require('../core.js');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const baseline=process.argv.includes('--baseline');
async function fill(p){
  return p.evaluate(()=>{
    let size=0,reason='';
    const key='isolated-fixture-only';
    for(let step=2**22;step>=1;step=Math.floor(step/2)){
      try{localStorage.setItem(key,'x'.repeat(size+step));size+=step;}
      catch(e){reason=e.name;}
    }
    return {size,reason};
  });
}
async function approve(session){
  const {q,click}=session;
  await click('pair');await click('create');await q('#chooseChannel').selectOption('1');await click('generate');
  await click('submit');await click('review');await q('#confirmed').check();await q('#reviewer').fill('演示审核甲');
  await click('approve');
}
async function largeImport(browser,leave,changed){
  const s=await session(browser,leave?390:1366);
  const {q,p,click,read,button,preview,reload,close}=s;
  await approve(s);
  const id=(await read()).draft.version;
  await q('nav button').first().click();
  const base=changed?M.template().replace(',29.9,',',34.6,'):M.template();
  const lead=base.split('\n')[1].trim();
  const rows=Array.from({length:65},(_,i)=>lead.replace('红颜草莓','合成样品'+i));
  await preview([base.trim(),...rows].join('\n'));
  assert.equal((await fill(p)).reason,'QuotaExceededError');
  await click('confirmImport');
  await q('#saveAlert').waitFor();
  assert.match(await q('#saveAlert').innerText(),/保存失败/);
  assert.match(await q('#notice').innerText(),/尚未保存/);
  assert.equal((await read()).products.length,9);
  await q('nav button').nth(1).click();
  assert.equal(await button('txt').count(),0);
  await click('retrySave');assert.match(await q('#saveAlert').innerText(),/保存失败/);
  if(leave){
    p.on('dialog',d=>d.accept());
    await reload();
    assert.match(await q('#saveAlert').innerText(),/上次保存中断/);
    assert.match(await q('#store').textContent(),/存档待核/);
    assert.equal(await q('#saveAlert').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    if(process.env.MARKET_CAPTURE==='1'){
      const dir=path.resolve(__dirname,'../.qa');fs.mkdirSync(dir,{recursive:true});
      await p.screenshot({path:path.join(dir,'storage-recovery.png')});
    }
    await q('nav button').nth(1).click();
    assert.equal(await button('txt').count(),0);
    await q('nav button').nth(3).click();await click('record');
    assert.equal(await q('#dialog .export').count(),0);await click('close');
    await click('reviewStorage');await click('close');assert.ok(await q('#saveAlert').isVisible());
  }
  // Free only the synthetic filler in this test's disposable context.
  await p.evaluate(()=>localStorage.setItem('isolated-fixture-only',''));
  if(!leave)await click('retrySave');
  else{
    if(changed){
      await s.adjust('红颜草莓','0');await q('#skuPrice').fill('34.6');await click('saveAdjustment');
    }
    await click('reviewStorage');await click('finishRecovery');
  }
  await reload();await q('nav button').nth(1).click();
  const disk=await read();
  assert.equal(disk.products.length,leave?9:74);
  assert.equal(disk.products[0].price,changed?34.6:29.9);
  assert.equal(!!disk.holds[id],changed);
  assert.equal(await button('txt').count(),changed?0:1);
  assert.ok(await q('#saveAlert').isHidden());
  await close();
  console.log({leave,changed,rows:disk.products.length,held:!!disk.holds[id]});
}
async function run(){
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{
    const s=await session(browser),{adjust,click,q,p,read,reload,button,close}=s;
    await approve(s);
    const old=(await read()).draft.version;
    await adjust('烟薯25号');await q('#stockNote').fill('合成限额试验');
    const capacity=await fill(p);
    assert.equal(capacity.reason,'QuotaExceededError');
    await click('saveAdjustment');
    const notice=await q('#notice').innerText();
    const beforeReload=await q('#store').innerText();
    await reload();await q('nav button').nth(1).click();
    const disk=await read();
    const approvedTxt=!!await button('txt').count();
    const result={capacity,notice,beforeReload,heldAfterReload:!!disk.holds[old],stockAfterReload:!!disk.products[4].unavailable,approvedTxt};
    console.log(result);
    assert.equal(result.heldAfterReload,!baseline);
    assert.equal(result.stockAfterReload,!baseline);
    assert.equal(approvedTxt,baseline);
    await close();
    if(!baseline){
      await largeImport(browser,false,true);
      await largeImport(browser,true,true);
      await largeImport(browser,true,false);
    }
    if(process.argv.includes('--report'))fs.writeFileSync(path.resolve(__dirname,'../docs',baseline?'storage-before.json':'storage-after.json'),
      JSON.stringify(result,null,2)+'\n',{flag:baseline?'wx':'w'});
  }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
