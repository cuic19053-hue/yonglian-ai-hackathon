// Optional development check. Requires Playwright and a local Chromium browser.
// Chrome starts with a new disposable browser context. No browser profile is read.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const M=require('../core.js');
const root=path.resolve(__dirname,'..');
const files=['index.html','style.css','core.js','framing.js','workflow.js','ui.js','app.js','desk.js','frame-editor.js','handoff.js','assets/catalog.js','assets/mark.svg','assets/field.svg'];
files.push('supply.js','supply-editor.js','supply.css');
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const file=req.url==='/yl-market/'?'index.html':req.url.slice('/yl-market/'.length);
  if(!req.url.startsWith('/yl-market/')||!files.includes(file)){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=UTF-8'});
  res.end(fs.readFileSync(path.join(root,file)));
});
const screenshot=async(p,name)=>{
  if(process.env.MARKET_CAPTURE==='1'){
    fs.mkdirSync(path.join(root,'.qa'),{recursive:true});
    await p.screenshot({path:path.join(root,'.qa',name+'.png')});
  }
};
const act=name=>'[data-act="'+name+'"]';
async function run(){
  const browser=await chromium.launch({headless:true,channel:process.env.MARKET_BROWSER||'chrome'});
  try{
    const p=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});
    const errors=[],remote=[];
    p.setDefaultTimeout(5000);
    p.on('pageerror',err=>errors.push(err.message));
    let loopback='';
    p.on('request',req=>{if(!/^(file:|data:|blob:)/.test(req.url())&&!(loopback&&req.url().startsWith(loopback)))remote.push(req.url());});
    const find=s=>p.locator(s);
    const click=name=>find(act(name)+':visible').last().click();
    const tab=j=>find('nav button').nth(j).click();
    const err=()=>find('#error').textContent();
    const checkFit=async()=>{
      assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
    };
    await p.goto(pathToFileURL(path.join(root,'index.html')).href);
    await find('.product').first().waitFor();
    assert.equal(await find('.product').count(),9);
    const box=await find(act('create')).boundingBox();
    console.log('1366×768 创作按钮底部',box.y+box.height);
    await screenshot(p,'fit');
    await click('evidence');
    assert.match(await find('.modalbody').textContent(),/奶香很足/);
    await click('close');
    await find('#date').fill('2027-04-10');
    await find('#date').press('Tab');
    assert.match(await find('.product').first().textContent(),/已下市/);
    await find('#date').fill(M.sampleDate);
    await find('#date').press('Tab');
    await find('#query').fill('不存在');
    assert.equal(await find('.product').count(),0);
    await click('clear');
    await find('.product').first().click();
    await click('pair');await click('create');
    await find('#chooseBrand').selectOption('1');
    await find('#chooseChannel').selectOption('1');
    await click('generate');
    const field=k=>find('[data-field="'+k+'"]');
    assert.match(await field('body').inputValue(),/烟薯25号/);
    assert.match(await field('body').inputValue(),/餐桌上的江南/);
    await field('title').fill('最 佳 秒杀');
    assert.equal(await find(act('submit')).isDisabled(),true);
    assert.match(await find('#check').textContent(),/秒杀/);
    await field('title').fill('这周尝鲜｜红颜草莓');
    await screenshot(p,'studio');
    await click('submit');await click('review');await click('return');
    assert.match(await err(),/退回原因/);
    await find('#dialog #note').fill('改为周末主题');
    await find('#reviewer').fill('复核甲');
    await click('return');
    await field('title').fill('周末尝鲜｜红颜草莓');
    await p.reload();await tab(1);
    assert.equal(await field('title').inputValue(),'周末尝鲜｜红颜草莓');
    await click('submit');await click('review');await click('approve');
    assert.match(await err(),/确认/);
    await find('#reviewer').fill('复核甲');await find('#confirmed').check();await click('approve');
    const take=async(name)=>{
      const event=p.waitForEvent('download');await click(name);
      const item=await event;
      const data=fs.readFileSync(await item.path());
      console.log(item.suggestedFilename(),data.length,'bytes');
      return data;
    };
    const png=await take('png');
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1080,1080]);
    if(process.env.MARKET_CAPTURE==='1')fs.writeFileSync(path.join(root,'.qa','export.png'),png);
    const txt=await take('txt');
    assert.match(txt.toString(),/周末尝鲜.*红颜草莓/s);
    await tab(3);assert.equal(await find('.record').count(),2);
    await find(act('record')).first().click();await click('close');
    console.log('file:// 选品、组合、切换品牌渠道、精修、退审、重载、归档与下载通过');
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
    loopback='http://127.0.0.1:'+server.address().port+'/';
    await p.goto(loopback+'yl-market/');
    await click('import');
    await find('#csvtext').fill('x,y\n1,2');
    await click('preview');assert.match(await err(),/表头/);
    assert.equal(await find('.product').count(),9);
    const csv=M.template().split('\r\n').slice(0,2).join('\n').replace('红颜草莓','示范草莓');
    await find('#csvfile').setInputFiles({name:'行情.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
    await p.waitForFunction(()=>document.querySelector('#csvtext').value.includes('示范草莓'));
    await click('preview');
    await click('confirmImport');
    assert.equal(await find('.product').count(),1);
    await tab(2);await click('editBrand');
    await find('#bphrase').fill('新鲜每一天');await click('saveBrand');
    await tab(0);await click('create');await click('generate');
    assert.match(await field('body').inputValue(),/新鲜每一天/);
    assert.equal(await find(act('submit')).isDisabled(),true);
    await click('chooseImage');await click('addHere');
    await find('#imagefile').setInputFiles({name:'坏图.png',mimeType:'image/png',buffer:Buffer.from('bad')});
    await p.waitForFunction(()=>document.querySelector('#error').textContent.includes('解码'));
    await find('#imagefile').setInputFiles({name:'测试图.png',mimeType:'image/png',buffer:png});
    await find('#imagePreview img').waitFor();
    await click('saveHere');assert.match(await err(),/授权/);
    await find('#rights').check();await click('saveHere');
    assert.equal(await find(act('submit')).isEnabled(),true);
    await p.reload();await tab(1);
    assert.match(await find('.artwork').textContent(),/本地授权/);
    await click('reset');await click('doReset');
    assert.equal(await find('.product').count(),9);
    console.log('/yl-market/ 文件导入、坏数据、品牌编辑、图片授权、持久化与重置通过');
    for(const width of [320,390,480,768,920,1024,1440]){
      await p.setViewportSize({width,height:844});
      for(const k of [0,2,3,1]){await tab(k);await checkFit();}
    }
    await p.setViewportSize({width:390,height:844});
    await tab(0);
    await find('.product').nth(1).click();
    await screenshot(p,'mobileDetail');
    await click('create');await find('#chooseChannel').selectOption('2');await click('generate');
    await checkFit();
    await click('submit');await click('review');await find('#reviewer').fill('复核乙');await find('#confirmed').check();await click('approve');
    const poster=await take('png');
    assert.equal(poster.readUInt32BE(20),1620);
    console.log('320–1440 px 宽度与手机端返场选品、门店海报导出通过');
    await p.addInitScript(()=>{
      Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage denied')}});
    });
    await p.reload();
    await find('.product').first().waitFor();
    assert.match(await find('#store').textContent(),/仅本次有效/);
    await click('create');await click('generate');await click('submit');await click('review');
    await find('#reviewer').fill('复核丙');await find('#confirmed').check();await click('approve');
    assert.equal((await take('png')).readUInt32BE(20),1440);
    console.log('禁用浏览器存储后仍可在临时会话审稿并导出小红书海报');
    assert.deepEqual(errors,[]);
    assert.deepEqual(remote,[]);
    console.log('未捕获脚本错误或外部请求');
  }finally{
    if(server.listening)await new Promise(resolve=>server.close(resolve));
    await browser.close();
  }
}
run().catch(err=>{console.error(err);process.exitCode=1;});

