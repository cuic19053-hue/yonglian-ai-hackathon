const {session,csv}=require('./stock.cjs');
const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const baseline=process.argv.includes('--baseline');
const root=path.resolve(__dirname,'..');
const cases=[
  {columns:14,edits:[['红颜草莓','price','32.8'],['红颜草莓','point','试吃批次，酸甜清爽'],['烟薯25号','end','2026-12-14']]},
  {columns:11,edits:[['砂糖橘','price','7.6'],['冬笋','start','2026-12-11']]}
];
const control={price:'#skuPrice',point:'#skuPoint',start:'#startDate',end:'#endDate'};
async function trial(browser,{columns,edits}){
  const {p,q,click,button,read,adjust,preview,reload,commit,close}=await session(browser,columns===11?390:1366);
  async function edit(entries){
    for(const name of new Set(entries.map(x=>x[0]))){
      await adjust(name,'0');
      for(const [,field,value] of entries.filter(x=>x[0]===name))await q(control[field]).fill(value);
      await click('saveAdjustment');
    }
  }
  await edit(edits);await reload();
  const lost=s=>edits.filter(([name,k,value])=>String(s.products.find(x=>x.name===name)[k])!==value);
  assert.equal(lost(await read()).length,0);
  await preview(csv(columns).replace('奶香很足','试验批次样本'));
  const choices=q('#localReview input[value="keep"]');
  const count=await choices.count();
  assert.equal(count,baseline?0:edits.length);
  if(!baseline){
    assert.ok(await button('confirmImport').isDisabled());
    for(let i=0;i<count;i++)await choices.nth(i).check();
    assert.ok(await button('confirmImport').isEnabled());
    assert.equal(await p.evaluate(()=>document.querySelector('dialog').scrollWidth>document.querySelector('dialog').clientWidth+1),false);
    if(process.env.MARKET_CAPTURE==='1'){
      fs.mkdirSync(path.join(root,'.qa'),{recursive:true});
      await q('#localReview').scrollIntoViewIfNeeded();
      await p.screenshot({path:path.join(root,'.qa','import-edits-'+columns+'.png')});
    }
  }
  await commit();
  const s=await read(),missing=lost(s);
  assert.equal(s.products.find(x=>x.name==='红颜草莓').comments[0],'试验批次样本');
  assert.equal(missing.length,baseline?edits.length:0);
  await edit(missing);await reload();assert.deepEqual(lost(await read()),[]);
  await close();
  return {columns,edits,choices:count,manualRefills:missing.length,newCommentLoaded:true};
}
async function review(browser){
  const {p,q,click,button,select,adjust,preview,read,reload,commit,close}=await session(browser,320);
  const tab=j=>q('nav button').nth(j).click();
  const choose=(k,v)=>q('[data-edit-choice$="-'+k+'"][value="'+v+'"]').check();
  const download=async fn=>{
    const pending=p.waitForEvent('download');await fn();
    return fs.readFileSync(await (await pending).path(),'utf8');
  };
  await adjust('红颜草莓','0');await q('#skuPrice').fill('32.8');await click('saveAdjustment');
  await click('create');await q('#chooseChannel').selectOption('1');await click('generate');
  await click('submit');await click('review');await q('#reviewer').fill('模拟审核乙');
  await q('#confirmed').check();await click('approve');
  const old=(await read()).draft.version;
  const txt=await download(()=>click('txt'));
  assert.match(txt,/32\.8/);assert.doesNotMatch(txt,/本机调整|29\.9/);
  await adjust('烟薯25号','1');await q('#endDate').fill('2026-12-14');await click('saveAdjustment');
  const next=csv(11).replace('2026-10-03','2027-01-01');
  await preview(next);await choose('price','keep');await choose('end','keep');
  assert.ok(await button('confirmImport').isDisabled());
  assert.match(await q('#importResult').innerText(),/烟薯25号 的日期冲突/);
  assert.equal((await read()).products[4].end,'2026-12-14');
  await choose('end','import');
  assert.match(await q('#importResult').innerText(),/未发现新增/);
  await choose('price','import');
  assert.match(await q('#importResult').innerText(),/社群团购 · 需复审/);
  assert.equal(await q('#dialog').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
  await choose('price','keep');await commit();
  const retained=await read();
  assert.ok(!retained.holds[old]);assert.equal(retained.products.find(x=>x.name==='红颜草莓').price,32.8);
  assert.ok(retained.products.find(x=>x.name==='烟薯25号').unavailable);
  await tab(1);assert.equal(await download(()=>click('txt')),txt);
  await select('红颜草莓');await click('evidence');assert.match(await q('#dialog').innerText(),/本机调整.*29\.9.*32\.8/);
  await click('close');await p.keyboard.press('Alt+j');await q('yl-handoff input').fill('第9行 · 本机调整');
  const sheet=await download(()=>q('yl-handoff #save').click());
  assert.match(sheet,/红颜草莓/);assert.match(sheet,/29\.9.*32\.8/);await q('yl-handoff #close').click();
  await preview(next);await choose('price','import');await q('#example').uncheck();
  assert.equal(await button('confirmImport').count(),0);
  await click('preview');assert.match(await q('#preview').innerText(),/无法带入/);
  assert.equal(await q('#localReview').count(),0);
  await q('#example').check();await click('preview');assert.ok(await button('confirmImport').isDisabled());
  await choose('price','import');await commit();
  assert.ok((await read()).holds[old]);
  await tab(3);await click('record');
  assert.match(await q('#dialog .situation').innerText(),/32\.8.*29\.9/);
  assert.equal(await q('#dialog .export').count(),0);
  await click('close');await reload();await tab(1);assert.equal(await button('txt').count(),0);
  await close();console.log('320 宽度混选日期纠错、供货保留、调整依据和文案回读、切换来源、采用新价后当前与历史停发通过');
}
async function run(){
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{
    const report=[];
    for(const item of cases){const r=await trial(browser,item);console.log(r);report.push(r);}
    if(!baseline)await review(browser);
    if(process.argv.includes('--report'))fs.writeFileSync(path.join(root,'docs',baseline?'edits-before.json':'edits-after.json'),
      JSON.stringify(report,null,2)+'\n',{flag:baseline?'wx':'w'});
  }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
