// Synthetic provenance, asset rights, archival controls. Local file in a fresh browser.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
async function run(){
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{
    const page=await browser.newPage({acceptDownloads:true,viewport:{width:390,height:844}});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{if(!/^(file|data|blob):/.test(req.url()))errors.push(req.url());});
    const q=s=>page.locator(s);
    const action=a=>q('[data-act="'+a+'"]:visible').last();
    const click=a=>action(a).click();
    const tab=j=>q('nav button').nth(j).click();
    const err=()=>q('#dialog #error').innerText();
    const fit=async()=>{
      assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.panel,.tr,.table-title,.inset,.line,.modalfoot')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth])),[]);
    };
    const date=async d=>{await tab(0);await q('#date').fill(d);await q('#date').press('Tab');};
    const approve=async()=>{
      await click('submit');await click('review');await q('#reviewer').fill('复核丙');
      await q('#confirmed').check();await click('approve');await action('txt').waitFor();
    };
    const take=async a=>{const event=page.waitForEvent('download');await click(a);return fs.readFileSync(await (await event).path());};
    await page.goto(pathToFileURL(path.join(root,'index.html')).href);
    await click('import');const csv=(await take('sourceTemplate')).toString('utf8');
    assert.match(csv,/采集渠道,采集时间,评论样本量/);
    await q('#csvtext').fill(csv.replace('08:00,12','08:00,10'));await click('preview');
    assert.match(await err(),/样本量/);assert.equal(await q('.product').count(),9);
    await q('#csvtext').fill(csv);await click('preview');assert.match(await q('#preview').innerText(),/2 款缺测/);await fit();
    await click('confirmImport');await q('#otherfilter').selectOption('9');
    assert.equal(await q('.product').count(),2);assert.doesNotMatch(await q('#app').innerText(),/NaN|undefined|null/);
    await q('.product').last().click();await click('evidence');await fit();assert.match(await q('.modalbody').innerText(),/评论缺测/);
    await click('close');await page.keyboard.press('Alt+j');await q('yl-handoff input').fill('第9行 · 缺测');assert.equal(await q('yl-handoff #list section').count(),2);
    await q('yl-handoff #close').click();await q('#otherfilter').selectOption('0');await q('#query').fill('秋月梨');
    assert.match(await q('#detail').innerText(),/仅 1 条评论/);
    await q('#query').fill('草莓');await click('create');await q('#chooseChannel').selectOption('1');await click('generate');
    const picture=await page.evaluate(()=>UI.tiles[0]);
    const choose=async(expiry)=>{
      await click('chooseImage');await click('addHere');
      await q('#imagefile').setInputFiles({name:'合成授权测试.jpg',mimeType:'image/jpeg',buffer:Buffer.from(picture.split(',')[1],'base64')});
      await q('#imagePreview img').waitFor();await q('#rights').check();await q('#reference').fill('演示凭据 T1');
      await fit();await q('[name="permitted"][value="1"]').uncheck();await click('saveHere');assert.match(await err(),/渠道/);
      await q('[name="permitted"][value="1"]').check();
      await q('#expiry').fill('2026-12-14');await click('saveHere');assert.match(await err(),/超出授权期/);
      await q('#expiry').fill(expiry);await click('saveHere');
    };
    await choose('2026-12-16');await click('sync');assert.match(await q('.modalbody').innerText(),/未覆盖此渠道/);
    await click('confirmSync');
    await q('[data-act="channel"][data-id="0"]').click();assert.ok(await action('submit').isDisabled());
    await click('chooseImage');assert.doesNotMatch(await q('#dialog').innerText(),/合成授权测试/);await click('close');
    await q('[data-act="channel"][data-id="1"]').click();await approve();
    await date('2026-12-16');await tab(1);assert.match((await take('txt')).toString('utf8'),/红颜草莓/);
    await date('2026-12-17');await page.reload();await tab(1);
    assert.equal(await action('png').count(),0);assert.match(await q('.situation').innerText(),/授权期/);
    await tab(3);await click('record');assert.equal(await q('#dialog [data-act="txt"]').count(),0);
    await click('repair');await click('confirmRepair');assert.ok(await action('submit').isDisabled());
    await choose('2027-01-18');await approve();
    await tab(2);await q('[data-act="viewImage"]').first().click();
    assert.match(await q('#dialog').innerText(),/演示凭据 T1/);
    await click('revoke');assert.match(await q('#dialog').innerText(),/社群团购/);await click('confirmRevoke');
    await tab(1);assert.match(await q('.situation').innerText(),/授权已撤回/);assert.equal(await action('txt').count(),0);
    await page.setViewportSize({width:320,height:720});await fit();await tab(2);await fit();
    await tab(3);await fit();
    await tab(0);await click('import');await q('#csvtext').fill(csv);await q('#example').uncheck();await click('preview');
    await click('confirmImport');await click('evidence');
    assert.match(await q('.modalbody').innerText(),/自报来源，未独立核实/);await click('close');
    await click('create');await click('generate');await click('chooseImage');assert.equal(await q('#dialog [data-act="image"]').count(),0);
    await fit();assert.deepEqual(errors,[]);
    console.log('14 列来源模板、纠错、缺测与样本提示、授权范围、到期日、撤回、非示例限制和存档重开通过');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
