// Replay the judge's route in Chrome offline mode, separate from the ordinary storage tests.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const folder=path.join(root,'docs','supply');
const capture=process.argv.includes('--capture');
async function replay(browser,width){
  const phone=width===390;
  const context=await browser.newContext({offline:true,hasTouch:phone,acceptDownloads:true,
    viewport:{width,height:phone?844:900},reducedMotion:phone?'reduce':'no-preference'});
  try{
    const p=await context.newPage(),errors=[];
    p.setDefaultTimeout(12000);
    p.on('pageerror',error=>errors.push(error.message));
    p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('Unexpected remote request');});
    // Fail on any scripted get/set of a storage key, without reading or printing its value.
    await p.addInitScript(()=>{
      for(const method of ['getItem','setItem','removeItem','clear']){
        Storage.prototype[method]=function(){window.storageAccess=true;throw Error('Storage used in practice');};
      }
    });
    const q=x=>p.locator(x),act=name=>q('[data-act="'+name+'"]:visible').last();
    const use=async el=>phone?el.tap():el.press('Enter');
    await p.goto(pathToFileURL(path.join(root,'分货演练.html')).href);
    await q('#savePool').waitFor();
    assert.equal(await p.evaluate(()=>navigator.onLine),false);
    const amounts=()=>q('.poolLine output').evaluateAll(nodes=>nodes.map(x=>Number(x.textContent)));
    assert.deepEqual(await amounts(),[12,12,12]);
    await q('#poolMethod').selectOption('3');
    assert.deepEqual(await amounts(),[8,8,20]);
    await use(q('#savePool'));
    await q('#poster[data-painted]').waitFor();
    assert.equal(await q('[data-field="closing"]').inputValue(),'本渠道限供8斤');
    await use(act('submit'));await use(act('review'));
    await q('#reviewer').fill('合成演练岗');await q('#confirmed').check();await use(act('approve'));
    await q('#poster[data-painted]').waitFor();
    const [file]=await Promise.all([p.waitForEvent('download'),use(act('txt'))]);
    const txt=fs.readFileSync(await file.path(),'utf8');
    assert.match(txt,/本渠道限供8斤/);assert.match(txt,/吐司/);
    await use(phone?q('nav button').first():q('.headActions [data-act="tab"]'));
    await use(act('supplyBoard'));
    await q('#onHand').fill('49');
    assert.deepEqual(await amounts(),[8,7,20]);
    assert.match(await q('#impactCheck').innerText(),/V0001.*8→7/);
    await q('#impactAck').check();await use(q('#savePool'));
    await use(q('nav button').nth(3));
    assert.equal(await q('.recallrow').count(),1);
    assert.match(await q('.recallrow').innerText(),/V0001.*社群团购/);
    await q('#notice.show').waitFor({state:'hidden'});
    await p.evaluate(()=>scrollTo(0,0));
    if(capture)await p.screenshot({path:path.join(folder,width+'-offline-recall.png')});
    await p.keyboard.press('Alt+j');await q('yl-handoff select').selectOption({label:'第9行 · 渠道分货'});
    assert.match(await q('yl-handoff #list').innerText(),/可分 35 斤/);
    await q('yl-handoff #close').click();
    assert.ok(!await p.evaluate(()=>window.storageAccess));
    await use(q('.practiceBar button'));await q('#savePool').waitFor();
    assert.deepEqual(await amounts(),[12,12,12]);assert.equal(await q('#impactCheck').isVisible(),false);
    assert.ok(!await p.evaluate(()=>window.storageAccess));assert.deepEqual(errors,[]);
    return {width,offline:true,txt:'本渠道限供8斤',recall:'V0001',handoffAvailable:35,reset:await amounts(),storageCalls:0};
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  try{
    const results=[];
    for(const width of [1440,390])results.push(await replay(browser,width));
    console.log(results);
    if(capture)fs.writeFileSync(path.join(folder,'offline-practice.json'),JSON.stringify(results,null,2)+'\n');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
