const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'..','index.html')).href;
const run=async()=>{
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{
    const context=await browser.newContext({acceptDownloads:true});
    const open=async()=>{
      const p=await context.newPage();
      p.setDefaultTimeout(4500);
      await p.goto(url);await p.waitForSelector('.product');return p;
    };
    const act=(page,a)=>page.locator('[data-act="'+a+'"]:visible').last().click();
    const tab=(page,j)=>page.locator('nav button').nth(j).click();
    const edit=async(p,price)=>{
      await act(p,'adjust');await p.locator('#skuPrice').fill(price);await act(p,'saveAdjustment');
    };
    const a=await open();
    await act(a,'create');await act(a,'generate');
    await a.locator('[data-field="title"]').fill('我的手写内容');
    const b=await open();await edit(b,'32.8');
    await a.waitForSelector('#storageConflict');
    assert.match(await a.locator('#storageConflict').innerText(),/我的手写内容/);
    await a.locator('#reloadLocal').click();await a.waitForSelector('.product');await tab(a,1);
    await act(a,'repair');await act(a,'confirmRepair');await act(a,'submit');await act(a,'review');
    await a.locator('#reviewer').fill('测试审核');await a.locator('#confirmed').check();await act(a,'approve');
    assert.equal(await a.locator('[data-act="txt"]').count(),1);
    const c=await open();let downloads=0;a.on('download',()=>downloads++);
    await edit(c,'35.4');
    await a.waitForSelector('#storageConflict');
    await a.evaluate(async()=>{
      await output('txt','');await output('png','');await output('copy','');
      save();
    });
    const disk=await a.evaluate(()=>JSON.parse(localStorage.getItem('yl-market:workbench:v1')));
    assert.equal(disk.products[0].price,35.4);assert.equal(downloads,0);
    assert.deepEqual(disk.deliveries,{});
    await a.locator('#reloadLocal').click();await a.waitForSelector('.product');await tab(a,1);
    assert.equal(await a.locator('[data-act="txt"]').count(),0);
    assert.match(await a.locator('.situation').innerText(),/35.4/);
    console.log('共享同一隔离存档的多个标签页：手写内容可对照，失效页不能导出、复制或覆盖新价，重新读取后仍停发');
  }finally{await browser.close();}
};
run().catch(err=>{console.error(err);process.exitCode=1;});
