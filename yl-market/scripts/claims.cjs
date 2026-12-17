// Verify what was painted into the actual downloaded PNG as well as the archived text.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
async function run(){
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{
    const p=await browser.newPage({acceptDownloads:true,viewport:{width:1366,height:920}});
    const errors=[];
    p.setDefaultTimeout(6000);
    p.on('pageerror',err=>errors.push(err.message));
    p.on('request',req=>{if(!/^(file|data|blob):/.test(req.url()))errors.push(req.url());});
    await p.addInitScript(()=>{
      const proto=CanvasRenderingContext2D.prototype,paint=proto.fillText;
      window.painted=[];
      proto.fillText=function(...args){
        if(this.canvas.hidden)window.painted.push(args[0]);
        return paint.apply(this,args);
      };
    });
    const q=s=>p.locator(s);
    const act=a=>q('[data-act="'+a+'"]:visible').last().click();
    const tab=j=>q('nav button').nth(j).click();
    const field=k=>q('[data-field="'+k+'"]');
    const take=async a=>{
      const event=p.waitForEvent('download');await act(a);
      return fs.readFileSync(await (await event).path());
    };
    await p.goto(pathToFileURL(path.join(root,'index.html')).href);
    await q('#query').fill('冬笋');await act('choosePair');await q('[data-act="pair"][data-id="1"]').click();
    await act('create');await q('#chooseBrand').selectOption('1');await q('#chooseChannel').selectOption('2');
    await q('#brief').fill('搭一碟橘子，留到饭后。');await act('generate');
    await field('title').fill('冬日家常两味');await field('sub').fill('笋片清炒，留一口脆嫩');
    const internal='仅内审-合成试吃单-9021';
    await q('#claimSource').fill(internal);
    await act('submit');await act('review');
    const summary=await q('.claimreview').innerText();
    for(const text of ['主品 · 冬笋 · ¥18.8/斤','搭配品 · 砂糖橘 · ¥6.9/斤','笋片清炒','搭一碟橘子',internal])assert.ok(summary.includes(text),text);
    await q('#reviewer').fill('品牌复核甲');await q('#confirmed').check();await act('approve');
    const png=await take('png'),txt=(await take('txt')).toString('utf8');
    const painted=await p.evaluate(()=>window.painted);
    for(const s of ['冬日家常两味','主品 · 冬笋','笋片清炒，留一口脆嫩','¥18.8 / 斤','江南田园','餐桌上的江南'])assert.ok(painted.includes(s),s);
    assert.ok(!painted.join('').includes(internal));assert.ok(!txt.includes(internal)&&!txt.includes('品牌复核甲'));
    assert.match(txt,/冬笋，¥18.8\/斤/);assert.match(txt,/砂糖橘/);
    if(process.env.MARKET_CAPTURE==='1'){
      fs.mkdirSync(path.join(root,'.qa'),{recursive:true});
      fs.writeFileSync(path.join(root,'.qa','lead-label.png'),png);
    }
    await p.reload();await tab(3);await act('record');
    assert.match(await q('.modalbody').innerText(),/品牌复核甲/);
    assert.ok((await q('.claimreview').innerText()).includes(internal));
    assert.equal((await take('txt')).toString('utf8'),txt);
    assert.deepEqual(await take('png'),png);
    await act('close');await tab(0);await q('#query').fill('冬笋');await act('adjust');
    await q('#skuPoint').fill('新批次，改为炖汤');await act('saveAdjustment');
    await tab(3);await act('record');assert.match(await q('.situation').innerText(),/卖点/);
    assert.equal(await q('#dialog .export').count(),0);
    await act('repair');await act('confirmRepair');assert.equal(await q('#claimSource').inputValue(),'');
    assert.equal(await q('[data-act="png"]').count(),0);
    await p.setViewportSize({width:320,height:760});
    await act('submit');await act('review');
    assert.equal(await p.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth),true);
    assert.deepEqual(errors,[]);
    console.log('冬笋配砂糖橘，内审依据隔离、主题标题主品标记、图文归档逐字节回读、卖点变更和窄屏审稿通过');
  }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
