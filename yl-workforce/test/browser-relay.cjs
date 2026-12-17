// 单个 Chromium，逐个打开断网的临时上下文。改前截图仅在旧版应用生成。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const W=require('../core'),R=require('../relief'),demo=require('../demo');
const url=pathToFileURL(path.resolve(__dirname,'..','index.html')).href;
const key='yl-workforce:v1';
async function run(browser,width){
  const context=await browser.newContext({viewport:{width,height:width===360?800:880},hasTouch:width===360,locale:'zh-CN',offline:true});
  const errors=[];
  await context.route(/^https?:/,r=>{errors.push('外部请求');return r.abort();});
  try{
    const p=await context.newPage();
    p.setDefaultTimeout(4200);
    p.on('pageerror',e=>errors.push(e.message));
    const $=s=>p.locator(s), action=a=>$('[data-action="'+a+'"]'), field=n=>$('#modal [name="'+n+'"]');
    const click=loc=>width===360?loc.tap():loc.click();
    const submit=()=>click($('#modal [type=submit]'));
    const close=()=>p.keyboard.press('Escape');
    const db=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k))?.db,key);
    const seed=async d=>{
      await p.evaluate(({d,key})=>localStorage.setItem(key,JSON.stringify({db:d,date:d.shifts[0].date,shiftId:103,page:'board'})),{d,key});
      await p.reload();
    };
    await p.goto(url);
    const before=!(await p.evaluate(()=>!!window.Relay));
    const shot=async name=>{
      await p.waitForTimeout(340);
      const bad=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#modal[open],.dialog-body,.relay,.relay-route,.relay-rail,.page-head')]
        .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.scrollWidth,n.clientWidth]));
      assert.deepEqual(bad,[],width+name);
      if(process.env.RELAY_SHOTS==='1') await p.screenshot({path:path.join(__dirname,'artifacts','round2',name+'-'+width+'.png')});
    };
    await $('#suggest input[value="22"]').check();await $('#suggest input[value="23"]').check();
    await click($('main [data-action=review]'));await submit();
    await click($('main .relief-btn'));await field('absenceShift').selectOption('103');
    await submit();await field('ref').fill('S-07');await field('verified').check();await submit();
    const origin=await db();
    assert.deepEqual(W.getShift(origin,101).people,[1,2,3,22,20]);
    assert.deepEqual(W.getShift(origin,103).people,[8,23]);
    await shot(before?'before':'after');
    const lost=W.change(origin,{type:'unassign',id:101,pid:20,reason:'decline',ref:'S-20'});
    await seed(lost);await click($('main .relief-btn'));await click($('#modal [data-action=reliefHistory]'));
    console.log(width,W.daily(lost,W.demoDate).gap,await $('.relief-follow').innerText());
    await shot(before?'before-lost':'after-lost');
    await close();
    if(!before) await exercise({p,width,origin,seed,shot,$,click,close,db,submit,field});
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}
async function exercise({p,width,origin,seed,shot,$,click,close,db,submit,field}){
  const step=v=>$('#modal [data-value="'+v+'"]');
  const hit=v=>click(step(v));
  const signal=()=>$('.relay-signal').innerText();
  const confirm=async(ref='SIM')=>{
    await field('ref').fill(ref);await field('verified').check();await submit();
  };
  const enter=()=>click($('main .relay-entry'));
  const download=async(target=step('export'))=>{
    const [file]=await Promise.all([p.waitForEvent('download'),click(target)]);
    return fs.readFile(await file.path(),'utf8');
  };
  await seed(origin);await shot('board');await enter();
  assert.match(await signal(),/2 \/ 2 席[\s\S]*待核 7 项/);
  assert.match(await $('.relay-route').innerText(),/YR020/);
  await shot('relay');
  const bounds=await step('refuse').boundingBox();
  assert.ok(bounds.y+bounds.height<=p.viewportSize().height,'拒接按钮完整可见');
  await click(step('lane').last());assert.match(await $('.relay-route').innerText(),/YR023/);
  await click(step('lane').first());
  await hit('notice');await confirm();assert.match(await signal(),/待核 6 项/);
  await hit('loan');await confirm();assert.match(await signal(),/待核 5 项/);
  await hit('loan');await confirm();assert.match(await signal(),/待核 6 项/);
  await hit('eta');await field('delay').fill('1441');await confirm();
  assert.match(await $('#estimate').innerText(),/整数分钟/);
  await field('delay').fill('45');assert.equal(await field('verified').isChecked(),false);
  await submit();assert.match(await $('#error').innerText(),/人工核实/);
  await confirm('S-ETA');assert.match(await $('.relay-route').innerText(),/08:45.*45 分钟/);
  await shot('eta');
  const late=await db();
  assert.deepEqual(late.logs,origin.logs);
  assert.deepEqual(late.shifts,origin.shifts);
  const txt=await download();
  assert.match(txt,/借出点位待核（农耕园区）[\s\S]*人事考勤｜预报 08:45/);
  assert.doesNotMatch(txt,/S-ETA/);
  await p.reload();await enter();assert.equal(await download(),txt);
  await close();await click($('main [data-action=inbox]'));
  assert.match(await download($('#modal [data-action=eventCsv]')),/预报晚到 45 分钟.*S-ETA/);
  await click($('#modal [data-action=personal]'));await field('employee').selectOption('20');
  assert.match(await $('#personal').innerText(),/预计 08:45/);
  assert.match(await download($('#personal [data-action=itinerary]')),/预报晚到 45.*08:45/);
  await shot('personal');await close();await enter();
  await click($('.relay [data-action=work]'));
  assert.equal(await field('start').inputValue(),'');
  assert.match(await $('#eta-hint').innerText(),/预报晚到 45/);
  await submit();assert.deepEqual(await db(),late);
  await field('start').fill('08:38');
  assert.match(await $('#calc').innerText(),/实勤 322/);
  await shot('work');await submit();
  const actual=await db();
  assert.equal(actual.logs.length,late.logs.length+1);
  assert.equal(actual.logs.at(-1).start,'08:38');
  await enter();await click(step('lane').filter({hasText:'YR020'}));
  assert.match(await $('.relay-route').innerText(),/08:38 到 · 322 分钟/);
  assert.equal(await step('refuse').count(),0);
  await seed(late);await enter();
  await hit('eta');await confirm();assert.match(await $('#error').innerText(),/重复/);
  await field('delay').fill('0');await confirm();assert.equal(await $('.relay-clock').count(),0);
  await hit('refuse');await field('failure').selectOption('denied');
  assert.match(await $('.relay').innerText(),/重叠时段跨点/);
  await field('verified').check();await field('failure').selectOption('decline');
  assert.equal(await field('verified').isChecked(),false);
  assert.match(await $('.relay-verdict').innerText(),/原 3 → 拒接 4 → 本案 4/);
  await shot('gap');
  await confirm('S-20');
  const failed=await db();
  assert.equal(W.daily(failed,W.demoDate).gap,4);
  assert.equal(W.getShift(failed,101).people.includes(20),false);
  assert.deepEqual(W.getShift(failed,103).people,[8,23]);
  assert.deepEqual(failed.logs,origin.logs);
  assert.match(await $('.relay-seats').innerText(),/中央厨房 缺 1/);
  await shot('changed');
  await click($('.relay [data-action=relayLocate][data-id="101"]'));
  assert.match(await $('#suggest').innerText(),/中央厨房/);
  await p.reload();await enter();
  assert.match(await download(),/续单 .*YR020 本班拒单/);
  await close();await p.keyboard.press('Alt+j');
  const handoff=await download($('yl-handoff #save'));
  assert.match(handoff,/续单 .*YR020 本班拒单.*借出方（农耕园区）/);
  assert.equal((handoff.match(/续单 #/g)||[]).length,1);
  await click($('yl-handoff #close'));await enter();
  await hit('chain');await hit('eta');await field('delay').fill('120');
  if(process.env.RELAY_SHOTS==='1'){
    const bar=$('.relay-clock i');
    for(const ms of [0,140,320]){
      await bar.evaluate((el,ms)=>{
        const anim=el.getAnimations()[0]||window.etaMotion;
        window.etaMotion=anim;anim.pause();anim.currentTime=ms;
      },ms);
      await p.screenshot({path:path.join(__dirname,'artifacts','round2','frame-'+ms+'-'+width+'.png')});
    }
  }
  await confirm();await hit('reset');
  assert.equal(await $('.relay-clock').count(),0);
  await hit('direct');await hit('refuse');await field('exclude').selectOption('5');
  assert.match(await $('.relay-verdict').innerText(),/本案 6/);
  await field('exclude').selectOption('0');
  assert.match(await $('.relay-verdict').innerText(),/本案 5[\s\S]*YR005/);
  await shot('rescue');await confirm();
  assert.match(await $('.relay-route').innerText(),/YR005/);
  await hit('reset');assert.match(await $('.relay-route').innerText(),/YR026/);
  await hit('live');await close();
  assert.deepEqual(await db(),failed);
  const direct=require('../relay').rehearsal('direct');
  await seed(direct);await p.emulateMedia({reducedMotion:'reduce'});
  await $('main .relay-entry').focus();await p.keyboard.press('Enter');
  assert.equal(await $('.relay').evaluate(el=>el.getAnimations({subtree:true}).length),0);
  await step('refuse').press('Space');await confirm();
  const after=await db();
  assert.ok(W.getShift(after,107).people.includes(5));
  assert.equal(W.daily(after,W.demoDate).gap,5);
  assert.deepEqual(W.receipt(after,W.getShift(after,107),5).missing,['employee','manager']);
  await hit('employee');await confirm();
  assert.match(await download(),/员工接单已录 \/ 现场主管待核/);
  await p.reload();await enter();
  assert.match(await signal(),/待核 1 项/);
  await hit('eta');
  const changed=W.change(await db(),{type:'resize',id:107,count:6});
  await p.evaluate(({key,changed})=>{
    const d=JSON.parse(localStorage.getItem(key));d.db=changed;localStorage.setItem(key,JSON.stringify(d));
  },{key,changed});
  await confirm();assert.match(await $('#error').innerText(),/存档已变化/);
  assert.deepEqual(await db(),changed);
  await seed(demo());await enter();assert.match(await $('#modal-title').innerText(),/演练/);
  await close();await $('input[name=viewDate]').fill('2026-11-01');
  await click($('main [data-action=relay]'));assert.match(await $('#modal').innerText(),/暂无/);
  await hit('chain');await close();
  const night=demo();
  night.logs=[];
  night.shifts=[{id:99,people:[1],start:'23:30',end:'02:00',overnight:true,date:W.demoDate,site:'中央厨房',role:'配餐打包',count:1}];
  night.people=[1,2,3].map(id=>({...night.people[0],id,start:'20:00',end:'04:00',overnight:true,expiry:id===3?W.demoDate:'2027-01-01'}));
  const r=R.compare(night,{id:99,pid:1});
  await seed(R.apply(night,{options:r.options,plan:r.best.key,serial:night.serial,verified:true,ref:'S-night'}));
  await enter();await hit('eta');await field('delay').fill('45');await confirm();
  assert.match(await $('.relay-route').innerText(),/次日 00:15/);
  assert.match(await signal(),/未找到后备 1/);
  await shot('night');await hit('refuse');
  await click($('.relay details summary'));
  assert.match(await $('.relay details').innerText(),/须覆盖 2026-12-16/);
  console.log('PASS',width,'拒接按钮底边',bounds.y+bounds.height);
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--disable-logging','--disable-gpu']});
  try { for(const width of [1366,360]) await run(browser,width); }
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
