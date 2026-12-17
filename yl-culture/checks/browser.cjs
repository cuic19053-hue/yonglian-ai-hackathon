// 可选浏览器回归。应用本身不加载 Puppeteer。
const pp=require(process.env.PUPPETEER_MODULE || 'puppeteer');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const http=require('node:http');
const assert=require('node:assert/strict');
process.chdir(path.resolve(__dirname,'..'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const files={'index.html':'text/html','app.js':'text/javascript','core.js':'text/javascript','archive.js':'text/javascript','ui.js':'text/javascript','export.js':'text/javascript','handoff.js':'text/javascript','style.css':'text/css','theatre.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const file=(req.url.split('?')[0]||'').replace(/^\/yl-culture\//,'')||'index.html';
  if(Object.hasOwn(files,file)){res.writeHead(200,{'Content-Type':files[file]+'; charset=utf-8'});res.end(fs.readFileSync(file))}
  else{res.writeHead(404);res.end()}
});
(async()=>{
  const profile=fs.mkdtempSync(path.resolve('.yl-browser-'));
  process.on('exit',()=>fs.rmSync(profile,{force:true,recursive:true,maxRetries:3}));
  const browser=await pp.launch({executablePath:process.env.CHROME_PATH,headless:true,pipe:true,userDataDir:profile,args:['--disable-background-networking','--disable-sync','--no-first-run']});
  process.on('SIGINT',()=>{browser.close().finally(()=>process.exit(130))});
  const page=await browser.newPage();
  const errors=[];
  page.on('response',response=>{if(response.status()>=400)errors.push(response.url())});
  page.on('pageerror',e=>{console.error('PAGE ERROR',e);errors.push(e.message)});
  page.on('console',m=>{if(m.type()==='error')console.log(m.text())});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  const client=await page.createCDPSession();
  const downloads=path.join(profile,'downloads');
  fs.mkdirSync(downloads,{recursive:true});
  await client.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  const click=async selector=>{
    const el=await page.$(selector);
    assert.ok(el,'Missing '+selector);
    await el.click();
  };
  const act=(key,more='')=>`[data-action="${key}"]${more}`;
  const op=(key,id='')=>click(`[data-op="${key}"]`+(id?`[data-id="${id}"]`:''));
  const go=async key=>{await click(`nav [data-page="${key}"]`);assert.equal(await page.$eval('nav [aria-current]',el=>el.dataset.page),key)};
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('yl-culture:v1')));
  const fill=async values=>page.evaluate(values=>{
    const form=document.querySelector('#business');
    for(const [k,v] of Object.entries(values)){
      const el=form.elements.namedItem(k);
      if(!el)throw Error('Field not found '+k);
      el.value=v;
      el.dispatchEvent(new Event('input',{bubbles:true}));
      el.dispatchEvent(new Event('change',{bubbles:true}));
    }
  },values);
  const save=async (values,fail='')=>{
    await fill(values);
    await click('button[form="business"]');
    if(fail){assert.match(await page.$eval('#error',e=>e.textContent),new RegExp(fail));return}
    await click(act('commit'));
    if(await page.$('#dialog[open] #error'))throw Error('未能提交');
  };
  const close=()=>click('#dialog[open] [data-action="dismiss"]');
  const staff={owner:'演示人',note:'执行说明'};
  const snapshot=key=>page.screenshot({path:path.join(profile,key+'.png')});
  const noOverflow=async()=>{
    const dims=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth,document.querySelector('h1').textContent]);
    assert.equal(dims[0],dims[1],dims.join(','));
  };
  try{
    await page.setViewport({width:1280,height:830});
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    await click(act('reset'));await click(act('reset-now'));
    assert.equal(await page.$$eval('.todo',x=>x.length),9);
    await op('stock');
    const itemId=(await state()).items[0].id;
    await save({type:'出库',qty:999,...staff},'可用库存不足');
    await save({qty:3});
    const loanId=(await state()).moves[0].id;
    await op('repair');
    await save({...staff,loanId,qty:2});
    const repair=(await state()).repairs[0];
    assert.equal(repair.loanId,loanId);
    await op('fix',repair.id);await save({...staff,amount:'20.5'});
    await click('[data-value="loans"]');await op('stock',loanId);
    await save({...staff,qty:1});
    assert.equal((await state()).items[0].available,24);
    console.log('PASS 物资出库校验、报修、验收、部分借用归还');
    await go('home');await op('show');
    await save({name:'试演 <水乡>',troupe:'示例戏班',time:'12:00',place:'西台'});
    const showId=(await state()).shows[0].id;
    await op('service',showId);await save({...staff,name:'领座'});
    await click('#dialog[open] [data-op="charge"]');await save({owner:'甲',name:'茶点',price:'10.15',qty:3});
    assert.equal((await state()).charges[0].amount,3045);
    await click('#dialog[open] [data-op="rating"]');await save({art:5,interact:4,punctual:3,note:'表现出色'});
    await snapshot('show');
    await click('#dialog[open] [data-op="ticket"]');await fill({note:'话筒有杂音'});
    assert.match(await page.$eval('#live',el=>el.textContent),/设施设备/);
    await save({});
    const ticketId=(await state()).tickets[0].id;
    for(const k of ['assign','reply','visit','reply','visit']){
      await op(k,ticketId);
      await save(k==='visit'?{...staff,result:(await state()).tickets[0].history.length===2?'需跟进':'已解决'}:staff);
    }
    assert.equal((await state()).tickets[0].status,'已办结');
    assert.equal((await state()).tickets[0].history.length,5);
    console.log('PASS 演出、现场服务、收费分账、评价、工单受理回复回访和重开');
    await go('clubs');await op('club');
    await save({name:'夜读社',owner:'甲',limit:'1300'});
    const clubId=(await state()).clubs[0].id;
    await op('member',clubId);await save({name:'模拟乙',code:'T001'});
    const memberId=(await state()).members[0].id;
    await op('admit',memberId);await save(staff);
    await go('home');await op('event');
    await fill({clubId,name:'共读',owner:'戴可',place:'文化馆',time:'20:00',budget:'1600',note:'书籍购置'});
    await click('button[form="business"]');await click(act('edit'));
    assert.equal(await page.$eval('[name="name"]',el=>el.value),'共读');
    await save({});
    const id=(await state()).events[0].id;
    await snapshot('events');
    await op('audit',id);await save(staff,'年度余额');
    await save({amount:'1200'});
    await op('check',id);await save({memberId});
    await click('#dialog[open] [data-op="cost"]');await save({...staff,name:'图书',amount:'1210'},'核准余额');
    await save({amount:'952.10'});
    await click('#dialog[open] [data-op="close"]');await save(staff);await close();
    await go('reviews');await op('review',clubId);await save({...staff,manual:5});
    assert.equal((await state()).reviews[0].score,100);
    await go('hq');await snapshot('hq');
    await click(`main [data-page="hq"][data-club="${clubId}"]`);
    assert.match(await page.$eval('main',el=>el.innerText),/952.10/);
    await click(`main [data-id="${id}"]`);await close();
    await click('main [data-category="设施设备"]');
    assert.ok(await page.$(`[data-id="${ticketId}"]`));
    await page.reload();
    assert.equal((await state()).reviews[0].score,100);
    console.log('PASS 俱乐部、申请入会、预算拦截、审核、签到、费用、结项、年评、总部下钻、刷新恢复');
    await go('hq');await click('main [data-action="export"]');await click(act('save'));
    for(let i=0;i<30 && !fs.readdirSync(downloads).some(x=>x.endsWith('.csv'));i++)await wait(100);
    const file=fs.readdirSync(downloads).find(x=>x.endsWith('.csv'));
    assert.ok(file,'CSV download');
    assert.match(fs.readFileSync(path.join(downloads,file),'utf8'),/夜读社/);
    await click(act('reset'));await click(act('reset-now'));
    assert.equal((await state()).clubs.length,4);
    console.log('PASS 下载 CSV 和重置');
    await new Promise((res,rej)=>server.once('error',rej).listen(8521,'127.0.0.1',res));
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await page.goto('http://127.0.0.1:8521/yl-culture/');
    await click(act('reset'));await click(act('reset-now'));
    assert.equal(await page.$$eval('.slot',x=>x.length),5);
    for(const key of ['items','shows','tickets','clubs','events','reviews','hq','home']){
      await click('.hamb');await go(key);await noOverflow();
      if(key==='events'||key==='hq')await snapshot('mobile'+key);
    }
    await op('event');await noOverflow();
    await save({...staff,place:'移动端测试',budget:0,name:'公益课'});
    assert.equal((await state()).events[0].name,'公益课');
    await page.reload();assert.equal((await state()).events[0].name,'公益课');
    console.log('PASS 回环子路径加载、手机全页导航、填写和持久化');
    assert.deepEqual(errors,[]);
  }catch(e){
    console.error(e);console.log(await page.evaluate(()=>document.querySelector('dialog[open]')?.innerText||document.querySelector('main')?.innerText.slice(0,600)));
    await snapshot('failure');process.exitCode=1;
  }finally{
    if(server.listening){server.close();server.closeAllConnections()}
    await browser.close();
  }
})();

