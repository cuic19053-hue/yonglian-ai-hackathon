// Fresh contexts only. Never open a user's browser profile.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const M=require('../core.js');
const root=path.resolve(__dirname,'..');
const url=pathToFileURL(path.join(root,'index.html')).href;
const key='yl-market:workbench:v1';
const baseline=process.argv.includes('--baseline');
function csv(columns,omit=''){
  const [head,...rows]=(columns===11?M.template():M.sourceTemplate()).trim().split(/\r?\n/);
  return [head,...rows.filter(row=>!omit||!row.startsWith(omit+',')).reverse()].join('\n');
}
const lead='红颜草莓',pair='烟薯25号';
async function session(browser,width=1366,options={}){
  const p=await browser.newPage({viewport:{width,height:850},acceptDownloads:true,...options});
  p.setDefaultTimeout(12000);
  const errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(!/^(file|blob|data):/.test(req.url()))errors.push(req.url());});
  const q=x=>p.locator(x);
  const button=name=>q('[data-act="'+name+'"]:visible').last();
  const click=name=>button(name).click();
  const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const select=async name=>{await q('nav button').first().click();await q('#query').fill(name);await q('.product').first().click();};
  const adjust=async(name,value='1')=>{await select(name);await click('adjust');await q('#stock').selectOption(value);};
  const preview=async text=>{await click('import');await q('#csvtext').fill(text);await click('preview');};
  const reload=async()=>{await p.reload();await q('.product').first().waitFor();};
  const commit=async()=>{await click('confirmImport');await reload();};
  const close=async()=>{assert.deepEqual(errors,[]);await p.context().close();};
  await p.goto(url);await q('.product').first().waitFor();
  return {p,q,click,button,read,select,adjust,preview,reload,commit,close};
}
async function measure(browser,columns,name){
  const {q,click,button,read,select,adjust,preview,commit,close}=await session(browser);
  await adjust(name);await click('saveAdjustment');
  assert.ok((await read()).products.find(x=>x.name===name).unavailable);
  await preview(csv(columns));await commit();
  const products=(await read()).products;
  const blocked=!!products.find(x=>x.name===name).unavailable;
  const otherBlocks=products.filter(x=>x.name!==name&&x.unavailable).length;
  await select(name===pair?lead:name);
  const offered=name===pair?await q('.pairrow b').innerText()===pair:null;
  if(offered)await click('pair');
  await click('create');await q('#chooseChannel').selectOption('1');await click('generate');
  const draft=(await read()).draft;
  const canSubmit=await button('submit').isEnabled();
  const bypass=canSubmit&&(draft.product.name===name||draft.pair?.name===name);
  await close();
  return {columns,name,blocked,otherBlocks,offered,bypass};
}
async function lifecycle(browser){
  const {p,q,click,button,read,select,adjust,preview,reload,commit,close}=await session(browser);
  const fit=async()=>assert.deepEqual(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.supply,.modalbody,dialog[open],.footnote,.details')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth])),[]);
  const capture=async name=>{
    if(process.env.MARKET_CAPTURE!=='1')return;
    fs.mkdirSync(path.join(root,'.qa'),{recursive:true});
    await p.screenshot({path:path.join(root,'.qa',name+'.png')});
  };
  const approve=async()=>{
    await click('submit');await click('review');await q('#reviewer').fill('复核人乙');
    await q('#confirmed').check();await click('approve');
    return (await read()).draft.version;
  };
  const text=async fn=>{
    const download=p.waitForEvent('download');await fn();
    return fs.readFileSync(await (await download).path(),'utf8');
  };
  await select(lead);await click('pair');await click('create');
  await q('#chooseChannel').selectOption('1');await click('generate');
  const old=await approve(),original=await text(()=>click('txt'));
  await adjust(pair);await q('#stockNote').fill('店员乙 合成单 A-47');
  assert.match(await q('#impact').innerText(),/社群团购 · 需复审/);
  await click('saveAdjustment');
  await preview('坏表头');
  assert.match(await q('#error').innerText(),/表头/);
  await q('#csvtext').fill(csv(11,pair));await click('preview');
  assert.match(await q('#preview .supply').innerText(),/表外保留 1 条/);
  await click('close');
  assert.equal((await read()).products.length,9);
  await preview(csv(11,pair));await commit();
  await p.keyboard.press('Alt+j');await q('yl-handoff input').fill('第9行 · 供货');
  const sheet=await text(()=>q('yl-handoff #save').click());
  assert.match(sheet,/烟薯25号 · 本次表外/);assert.match(sheet,/A-47/);
  assert.doesNotMatch(sheet,/第8行/);await q('yl-handoff #close').click();
  await preview(csv(14));
  assert.match(await q('#preview .supply').innerText(),/烟薯25号 · 保留缺货/);
  await fit();await capture('stock-import');
  for(const width of [320,390]){
    await p.setViewportSize({width,height:844});await q('#preview .supply').scrollIntoViewIfNeeded();await fit();
  }
  await commit();await q('.footnote [data-id="10"]').click();
  assert.equal(await q('.product').count(),1);
  assert.match(await q('#detail .supply').innerText(),/A-47/);await fit();
  await q('#detail').scrollIntoViewIfNeeded();await capture('stock-mobile');
  await adjust(pair,'0');await q('#stockNote').fill('核实到货 A-48');
  assert.match(await q('#stockResult').innerText(),/旧版不恢复批准/);
  await q('#skuPrice').fill('0');await click('saveAdjustment');
  assert.match(await q('#error').innerText(),/售价/);assert.equal((await read()).stockLog.length,1);
  await q('#skuPrice').fill('5.5');await fit();await click('saveAdjustment');await reload();
  const restored=await read();
  assert.equal(restored.stockLog.length,2);assert.ok(restored.holds[old]);
  assert.ok(!restored.products.find(x=>x.name===pair).unavailable);
  await q('nav button').nth(3).click();await click('record');
  assert.match(await q('#dialog .situation').innerText(),/缺货/);
  assert.equal(await q('#dialog .export').count(),0);
  await click('close');await q('nav button').nth(1).click();
  assert.equal(await button('txt').count(),0);
  await click('repair');await click('confirmRepair');assert.notEqual(await approve(),old);
  assert.equal(await text(()=>click('txt')),original);
  await adjust('青菜');await click('saveAdjustment');await adjust('青菜','0');
  assert.match(await q('#stockResult').innerText(),/暂缓推广.*负面评论/);
  await click('saveAdjustment');await reload();await select('青菜');
  assert.match(await q('.reading').innerText(),/负面评论/);
  await adjust(lead);await click('saveAdjustment');
  await preview(csv(11).replace('红颜草莓,水果,江苏张家港','红颜草莓,水果,合成产地乙'));
  assert.match(await q('#preview .supply').innerText(),/同名待核/);
  await commit();await select(lead);await click('adjust');assert.equal(await q('#stock').inputValue(),'2');
  await q('#stock').selectOption('0');await click('saveAdjustment');
  await preview(csv(11));await commit();await select(lead);
  assert.match(await q('#detail .supply').innerText(),/缺货停推/);
  await close();console.log('缺货删行与回表、交接文件、核实到货、旧版停发与新版交付、负评及同名产地复核通过');
}
async function run(){
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{
    const results=[];
    for(const [columns,name] of [[11,lead],[14,lead],[11,pair],[14,pair],[11,'砂糖橘']]){
      const result=await measure(browser,columns,name);
      results.push(result);console.log(result);
      assert.equal(result.bypass,baseline);
      assert.equal(result.blocked,!baseline);
      if(name===pair)assert.equal(result.offered,baseline);
      assert.equal(result.otherBlocks,0);
    }
    if(!baseline)await lifecycle(browser);
    if(process.argv.includes('--report'))fs.writeFileSync(path.join(root,'docs',baseline?'stock-before.json':'stock-after.json'),
      JSON.stringify({fixture:'合成示例，按倒序导回，重载后新建社群稿',results},null,2)+'\n',{flag:baseline?'wx':'w'});
  }finally{await browser.close();}
}
module.exports={session,csv};
if(require.main===module)run().catch(err=>{console.error(err);process.exitCode=1;});
