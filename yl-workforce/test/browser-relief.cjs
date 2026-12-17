// 双击本地文件的等价入口。每个宽度均启用独立、断网的合成存档。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const W=require('../core'),R=require('../relief'),demo=require('../demo');
const url=pathToFileURL(path.resolve(__dirname,'..','index.html')).href;
const key='yl-workforce:v1';
async function run(browser,width){
  const height=width===360?800:880;
  const context=await browser.newContext({viewport:{width,height},hasTouch:width===360,locale:'zh-CN',offline:true});
  const errors=[];
  await context.route(/^https?:/,route=>{errors.push('外部请求');return route.abort();});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4200);
  const $=q=>page.locator(q);
  const button=a=>$('#modal [data-action="'+a+'"]');
  const field=n=>$('#modal [name="'+n+'"]');
  const choose=(n,v)=>field(n).selectOption(String(v));
  const enter=()=>width===360?$('main .relief-btn').tap():$('main .relief-btn').click();
  const submit=()=>$('#modal [type=submit]').click();
  const cancel=()=>page.keyboard.press('Escape');
  const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key))?.db,key);
  const seed=async(db,id=101)=>{
    await page.evaluate(({key,db,id})=>localStorage.setItem(key,JSON.stringify({date:db.shifts[0].date,db,shiftId:id,page:'board'})),{key,db,id});
    await page.reload();
  };
  async function shot(name){
    await page.waitForTimeout(250);
    const bad=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#modal[open],.dialog-body,.relief,.relief-row,.relief-chain,.page-head')]
      .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.scrollWidth,n.clientWidth]));
    assert.deepEqual(bad,[],width+name);
    if(process.env.RELIEF_SHOTS==='1'){
      await page.screenshot({path:path.join(__dirname,'artifacts','relief',name+'-'+width+'.png')});
    }
  }
  async function read(loc){
    const [file]=await Promise.all([page.waitForEvent('download'),loc.click()]);
    return fs.readFile(await file.path(),'utf8');
  }
  const score=()=>$('.relief-row.choice b').allTextContents().then(a=>a.map(Number));
  const confirm=async()=>{
    await field('ref').fill('合成-07');
    await field('verified').check();
    await submit();
  };
  try{
    await page.goto(url);
    await enter();await choose('absenceShift',107);
    assert.deepEqual(await score(),[0,0,0,0,5]);
    assert.match(await $('.relief-chain').innerText(),/YR026/);
    await shot('direct');
    await choose('scheme',1);
    assert.deepEqual(await score(),[0,0,1,0,5]);
    await cancel();
    await $('#suggest input[value="22"]').check();
    await $('#suggest input[value="23"]').check();
    await $('main [data-action=review]').click();await submit();
    const original=await saved();
    assert.deepEqual(W.getShift(original,101).people,[1,2,3,22,23]);
    await enter();await choose('absenceShift',103);
    assert.deepEqual(await score(),[0,0,2,1,3]);
    await shot('chain');
    const trip=await $('.relief-chain li:last-child small').boundingBox();
    const footer=await $('#modal .dialog-actions').boundingBox();
    assert.ok(trip.y+trip.height<=footer.y,'第二人的转场余量在首屏可见');
    const txt=await read(button('reliefExport'));
    assert.match(txt,/未登记[\s\S]*YR023.*#103[\s\S]*YR020.*#101/);
    await choose('moveLimit',0);
    assert.deepEqual(await score(),[1,0,0,0,4]);
    await button('reliefRetry').click();
    assert.equal(await field('moveLimit').inputValue(),'1');
    assert.deepEqual(await score(),[0,0,2,1,3]);
    await choose('moveLimit',3);
    await $('#modal [data-action=reliefExclude][data-pid="20"]').click();
    assert.deepEqual(await score(),[1,0,0,0,4]);
    assert.match(await $('.relief-alert').innerText(),/#101/);
    assert.match(await $('.relief-alert').innerText(),/恢复 YR020 后可补回/);
    await shot('blocked');
    await $('.relief-source>summary').click();
    await $('.relief-source details>summary').last().click();
    assert.match(await $('.relief-source').innerText(),/YR020.*主管本次排除/);
    await submit();await button('reliefBack').click();
    await button('reliefRetry').click();
    assert.equal(await field('excluded').inputValue(),'0');
    await submit();await field('ref').fill('合成');
    await submit();assert.match(await $('#error').innerText(),/人工核实/);
    await field('verified').check();await field('ref').fill('更正');
    assert.equal(await field('verified').isChecked(),false);
    await cancel();
    assert.deepEqual(await saved(),original);
    await enter();await choose('absenceShift',103);
    await submit();await confirm();
    const after=await saved();
    assert.deepEqual(W.getShift(after,103).people,[8,23]);
    assert.deepEqual(W.getShift(after,101).people,[1,2,3,22,20]);
    assert.deepEqual(after.logs,original.logs);
    await shot('handoff');
    const report=await read(button('reliefExport'));
    assert.match(report,/撤班待告知[\s\S]*员工接单、借出点位、现场主管/);
    assert.doesNotMatch(report,/合成-07/);
    await button('inbox').click();
    assert.match(await $('#modal-title').innerText(),/接单与借调/);
    await cancel();await page.reload();
    assert.deepEqual(await saved(),after);
    await enter();await button('reliefHistory').click();
    assert.equal(await read(button('reliefExport')),report);
    await cancel();await page.keyboard.press('Alt+j');
    assert.match(await read($('yl-handoff #save')),/缺席交接[\s\S]*YR023.*撤班待告知/);
    await $('yl-handoff #close').click();
    await enter();await button('reliefHistory').click();
    await button('inbox').click();await button('notice').click();
    await confirm();
    await $('main [data-action=inbox]').click();
    await $('#contacts [data-action=receipt][data-pid="23"][data-id="103"]').click();
    await choose('actor','employee');await confirm();
    await page.reload();await enter();await button('reliefHistory').click();
    const update=await read(button('reliefExport'));
    assert.match(update,/YR023 · #101 撤班告知已核/);
    assert.match(update,/YR023 · #103 待核 借出点位、现场主管/);
    assert.equal(update.split('登记时快照')[1],report.split('登记时快照')[1]);
    await cancel();
    await $('main [data-action=inbox]').click();
    await $('#contacts [data-action=receipt][data-pid="23"][data-id="103"]').click();
    await button('unassign').click();await button('relief').click();
    assert.equal(await field('absent').inputValue(),'23');
    await cancel();
    await seed(original,103);
    await enter();await choose('excluded',20);
    await submit();await confirm();
    assert.equal(W.daily(await saved(),W.demoDate).gap,4);
    assert.equal(R.history(await saved(),W.demoDate)[0].cover.gap,1);
    await seed(original,103);
    await enter();await submit();
    const locked=W.change(original,{type:'reply',id:101,pid:23,role:'employee',verified:true,ref:'合成回复'});
    const other=await context.newPage();await other.goto(url);
    await other.evaluate(({key,db})=>localStorage.setItem(key,JSON.stringify({db,date:'2026-12-15',shiftId:103})),{key,db:locked});
    await confirm();
    assert.match(await $('#error').innerText(),/刷新/);
    assert.deepEqual(await saved(),locked);
    await page.reload();await enter();
    assert.deepEqual(await score(),[1,0,0,0,4]);
    assert.match(await $('.relief-source').textContent(),/已有回执/);
    const worked=W.change(demo(),{type:'work',shiftId:103,pid:7,date:W.demoDate,start:'08:30',end:'15:30',rest:0,bank:0});
    await seed(worked,103);await enter();
    assert.match(await $('#modal').innerText(),/已登记考勤/);
    assert.equal(await $('#modal button[type=submit]').count(),0);
    await choose('absent',8);assert.equal(await field('scheme').count(),1);
    assert.deepEqual(errors,[]);
    console.log('✓',width,'直补择人、连锁、留缺、撤回预览、双窗拒绝、锁定、已考勤、交接回执、移出入口、TXT 与刷新，转场行底边',trip.y+trip.height,'按钮栏上沿',footer.y);
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--disable-gpu','--disable-logging']});
  try{for(const width of [1366,360]) await run(browser,width);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
