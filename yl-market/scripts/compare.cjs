// Same local sample and checkpoints for baseline and current version. New, isolated profile only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const M=require('../core.js');
const root=path.resolve(__dirname,'..');
const K='yl-market:workbench:v1';
const sample=fs.readFileSync(path.join(root,'assets/sample.csv'),'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/);
const title='周末尝鲜｜红颜草莓';
const run=async()=>{
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try {
    const p=await browser.newPage({acceptDownloads:true,viewport:{width:1366,height:768}});
    const errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url());});
    p.setDefaultTimeout(15000);
    const find=s=>p.locator(s), act=a=>find('[data-act="'+a+'"]:visible').last(), click=a=>act(a).click();
    const tab=i=>find('nav button').nth(i).click();
    const field=k=>find('[data-field="'+k+'"]');
    const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),K);
    const restore=async s=>{
      await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[K,s]);
      await p.reload();await find('#detail').waitFor();
    };
    const reviewer=async()=>{if(await find('#reviewer').count())await find('#reviewer').fill('复核甲');};
    async function take(a){
      const event=p.waitForEvent('download');await click(a);
      const item=await event;
      return fs.readFileSync(await item.path());
    }
    await p.goto(pathToFileURL(path.join(root,'index.html')).href);
    await find('.product').first().waitFor();
    await click('pair');
    const report={browser:browser.version(),manualTitleEdits:0,normal:[],archiveExports:{},errors};
    for(const [n,c] of [1,0,2].entries()){
      if(n && await act('channel').count()){
        await find('[data-act="channel"][data-id="'+c+'"]').click();
      }else{
        if(n)await tab(0);
        await click('create');await find('#chooseBrand').selectOption('1');await find('#chooseChannel').selectOption(String(c));await click('generate');
      }
      if(n===0){
        await field('title').fill('这周尝鲜｜红颜草莓');
        await click('submit');await click('review');await reviewer();await find('#dialog #note').fill('改为周末主题');await click('return');
      }
      if(await field('title').inputValue()!==title){
        await field('title').fill(title);report.manualTitleEdits++;
      }
      if(!n&&await act('sync').count()){await click('sync');await click('confirmSync');}
      await click('submit');await click('review');await reviewer();await find('#confirmed').check();await click('approve');
      const d=(await read()).draft;
      assert.equal(d.channel,M.channels[c]);assert.equal(d.brand.name,'江南田园');
      const txt=(await take('txt')).toString('utf8').replace(/^\uFEFF/,'');
      const png=await take('png');
      const result=await p.evaluate(async src=>{
        const img=new Image();img.src=src;await img.decode();
        const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
        const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
        const px=c=>new Uint32Array(c.getImageData(0,0,img.width,img.height).data.buffer);
        const a=px(ctx),b=px(document.querySelector('#poster').getContext('2d'));
        return {size:[img.width,img.height],pixels:a.every((v,i)=>v===b[i])};
      },'data:image/png;base64,'+png.toString('base64'));
      assert.deepEqual(result.size,[1080,[1440,1080,1620][c]]);assert.ok(result.pixels);
      assert.equal(txt,M.copyText(d));for(const word of [title,'¥29.9/斤','餐桌上的江南','烟薯25号','合成示例'])assert.ok(txt.includes(word));
      report.normal.push({channel:d.channel,...result,txt:true});
    }
    const original=await read();
    report.returnSnapshot=original.history.find(h=>h.draft.status==='editing').draft.title;
    const date=async d=>{await find('#date').fill(d);await find('#date').press('Tab');};
    await tab(0);await date('2027-02-23');
    await p.keyboard.press('Alt+j');
    const sheet=find('yl-handoff dialog[open]');
    await sheet.waitFor({state:'visible'});
    await sheet.locator('#list section').first().waitFor();
    report.dateWarning=await sheet.locator('#list').innerText();
    await sheet.locator('#close').click();
    await sheet.waitFor({state:'hidden'});
    await tab(1);report.currentDateExport=!!await act('txt').count()&&await act('txt').isEnabled();
    const cases={
      mainPrice:s=>s.replace(',29.9,',',32.8,'),
      pairOnlyClosed:s=>s.replace('2027-02-22','2026-12-14'),
      same:s=>s,
      otherPrice:s=>s.replace(',3.9,',',4.1,'),
      reorder:s=>[sample[0],...sample.slice(1).reverse()].join('\n')
    };
    for(const [name,mutate] of Object.entries(cases)){
      await restore(original);
      await click('import');await find('#csvtext').fill(mutate(sample.join('\n')));await click('preview');await click('confirmImport');
      await p.reload();await tab(3);
      report.archiveExports[name]=[];
      const hist=(await read()).history;
      for(const [j,h] of hist.entries()){
        if(h.draft.status!=='approved')continue;
        await find('[data-act="record"][data-id="'+j+'"]').click();
        if(await find('#dialog [data-act="txt"]:enabled').count()){
          const txt=(await take('txt')).toString('utf8');
          assert.ok(txt.includes('¥29.9/斤'));report.archiveExports[name].push(h.draft.channel);
        }
        await click('close');
      }
    }
    await restore(original);
    await find('#query').fill('青菜');await click('evidence');report.greens=await find('.modalbody').innerText();await click('close');
    await find('#query').fill('砂糖橘');await click('evidence');report.returning=await find('.modalbody').innerText();await click('close');
    assert.deepEqual(errors,[]);
    if(!process.argv.includes('--baseline')){
      assert.equal(report.manualTitleEdits,1);assert.equal(report.currentDateExport,false);
      assert.equal(report.returnSnapshot,'这周尝鲜｜红颜草莓');
      for(const [key,list] of Object.entries(report.archiveExports))assert.equal(list.length,['mainPrice','pairOnlyClosed'].includes(key)?0:3,key);
      assert.match(report.greens,/5\/7/);assert.match(report.returning,/278 天.*92 分/);
      for(const channel of M.channels)assert.ok(report.dateWarning.includes('红颜草莓 · '+channel));
      if(process.argv.includes('--report'))fs.writeFileSync(path.join(root,'docs','after.json'),JSON.stringify(report,null,2)+'\n');
    }
    console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
};
run().catch(err=>{console.error(err);process.exitCode=1;});
