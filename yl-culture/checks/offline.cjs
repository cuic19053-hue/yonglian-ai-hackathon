// 断网直开 file://，使用临时浏览器上下文。运行时页面不依赖 Playwright。
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.join(__dirname,'..','index.html')).href;
const staff={owner:'操作员甲',note:'演示复核'};
const key='yl-culture:v1';
async function fixture(browser,width,options={}){
  const mobile=width<=720;
  const ctx=await browser.newContext({viewport:{width,height:options.height||(mobile?844:940)},isMobile:mobile,hasTouch:mobile,
    reducedMotion:options.motion||'reduce',offline:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',...options.context});
  const page=await ctx.newPage();
  await page.clock.setFixedTime(new Date((options.day||'2026-12-17')+'T16:35:00+08:00'));
  page.setDefaultTimeout(4500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  const loc=selector=>page.locator(selector);
  const click=selector=>loc(selector).first().click();
  const body=()=>loc('#dialog .modalbody').innerText();
  const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const op=(k,id='',scope='main')=>click(scope+' [data-op="'+k+'"]'+(id?'[data-id="'+id+'"]':''));
  const detail=(k,id,scope='main')=>click(scope+' [data-type="'+k+'"][data-id="'+id+'"]');
  const dismiss=()=>click('#dialog [data-action=dismiss]');
  const act=k=>click('#dialog [data-action="'+k+'"]');
  const go=async k=>{
    if(await loc('.hamb').isVisible())await click('.hamb');
    await click('nav [data-page="'+k+'"]');
    assert.equal(await loc('nav [aria-current]').getAttribute('data-page'),k);
  };
  const fill=async values=>{
    for(const [k,v] of Object.entries(values)){
      const el=loc('#business [name="'+k+'"]');
      if(await el.evaluate(x=>x.tagName)==='SELECT')await el.selectOption(String(v));
      else await el.fill(String(v));
    }
  };
  const preview=async values=>{await fill(values);await click('[form=business]')};
  const save=async (values,fail)=>{
    const before=fail&&await state();
    await preview(values);
    if(fail){
      assert.match(await loc('#error').innerText(),fail);
      assert.deepEqual(await state(),before);
      return;
    }
    if(!await loc('#dialog [data-action=commit]').count())throw Error('不能确认 '+await body());
    await act('commit');
    if(await loc('#dialog[open] #error').count())throw Error('不能保存 '+await body());
  };
  const download=async selector=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click(selector)]);
    return fs.readFile(await file.path(),'utf8');
  };
  const output=async kind=>{
    await click('header [data-action=export]');
    await loc('#dataset').selectOption(kind);
    const data=await download('#dialog [data-action=save]');
    if(kind!=='all'&&kind!=='original')assert.ok(data.startsWith('\uFEFF"'),kind);
    return data;
  };
  const handoff=async (needle='',file=false)=>{
    await page.keyboard.press('Alt+j');
    await loc('yl-handoff input').fill(needle);
    const result=file?await download('yl-handoff #save'):await loc('yl-handoff #list').innerText();
    await click('yl-handoff #close');
    return result;
  };
  const layout=async label=>{
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open] .modalbody,header,main,.modalfoot,.formgrid')]
      .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className||el.tagName,el.scrollWidth,el.clientWidth]));
    assert.deepEqual(overflow,[],label+' 页面溢出 '+JSON.stringify(overflow));
    if(process.env.YL_SHOTS){
      const dir=path.join(__dirname,'.views');
      await fs.mkdir(dir,{recursive:true});
      await page.screenshot({path:path.join(dir,width+'-'+label+'.png')});
    }
  };
  await page.goto(url);
  assert.equal(await loc('.todo').count(),await page.evaluate(()=>YLCulture.pending(JSON.parse(localStorage.getItem(YLCulture.key))).length));
  assert.equal(errors.length,0,errors.join(' '));
  return {page,ctx,width,loc,click,body,state,op,detail,dismiss,act,go,fill,preview,save,output,handoff,layout,errors};
}
async function stock(t){
  const {page,loc,click,state,op,go,save,body,layout,handoff,output,preview,act,detail,dismiss}=t;
  const first=await state(), itemId=first.items.find(i=>i.name==='羽毛球拍').id,showId=first.shows[0].id;
  await go('items');
  await op('stock',itemId);
  await save({type:'出库',qty:999,showId,...staff},/可用库存不足/);
  await save({qty:3});
  const loanId=(await state()).moves[0].id;
  await op('repair',loanId);
  assert.equal(await loc('[name=loanId]').inputValue(),loanId);
  await save({qty:2,...staff});
  const id=(await state()).repairs[0].id;
  await op('fix',id);
  await save({qty:3,amount:'8.50',...staff},/超过待验收/);
  await preview({qty:1});
  assert.match(await body(),/待验收 1 · 待归库 0 · 已归库 1/);
  await act('edit');
  assert.equal(await loc('[name=qty]').inputValue(),'1');
  await save({});
  assert.equal((await state()).items[0].available,22);
  assert.match(await handoff(loanId),/待验收 1/);
  await op('fix',id);
  await save({mode:'验收待归库',qty:1,amount:'2.10',...staff});
  const checkId=(await state()).repairs[0].checks[1].id;
  const text=await handoff(checkId,true);
  assert.ok(text.includes(loanId)&&text.includes(showId)&&text.includes('待归库 1'));
  await layout('repairs');
  await click('[data-value=loans]');
  await op('stock',loanId);
  await save({qty:2,...staff},/未还数/);
  await save({qty:1});
  await page.reload();
  assert.equal((await state()).items[0].available,23);
  await op('receive',id);
  await save({qty:2,...staff},/超过该批/);
  await save({qty:1,owner:'接班人'});
  assert.equal((await state()).items[0].available,24);
  assert.doesNotMatch(await handoff(id),/待归库/);
  await go('items');
  await click('[data-value=repairs]');
  await detail('repairs',id);
  assert.match(await body(),/已归库 2/);
  assert.match(await body(),/接班人/);
  await layout('receipts');
  await detail('moves',loanId,'#dialog');
  assert.match(await body(),/直接归还 1 · 维修归库 2/);
  await dismiss();
  for(const name of ['维修记录','维修验收','出入库流水']){
    const csv=await output(name);
    assert.ok(csv.includes(id)&&csv.includes(checkId)&&csv.includes(loanId),name);
  }
  const archive=JSON.parse(await output('all'));
  delete archive.说明;
  assert.deepEqual(archive,await state());
  console.log('PASS',t.width,'分批归库、超量纠错、换手、交接 TXT、3 类 CSV 和 JSON 回读');
}
async function yearly(t){
  const {page,loc,click,state,op,go,save,body,layout,output,detail,dismiss}=t;
  const s=await state(),e=s.events.find(v=>v.name==='越剧唱腔研习');
  const person=s.members.find(m=>m.clubId===e.clubId && m.status==='已入会'&&!s.events.some(a=>a.signs.some(x=>x.memberId===m.id)));
  await go('events');await op('check',e.id);await save({memberId:person.id});
  const added=(await state()).events.find(a=>a.id===e.id).signs.at(-1);
  await dismiss();await go('reviews');
  await loc('[data-filter=club]').selectOption(e.clubId);
  assert.match(await loc('main').innerText(),/4 \/ 4 · 100%/);
  await op('review',e.clubId);
  await save({manual:5,...staff});
  const r=(await state()).reviews[0];
  assert.equal(r.score,75);
  await detail('reviews',r.id);
  assert.match(await body(),/3 \/ 4 × 40 = 30.00/);
  assert.match(await body(),/不计入/);
  await layout('review');
  await dismiss();
  await go('events');await detail('events',e.id);
  await click('#dialog [data-sign="'+added.id+'"]');
  await save({note:'   '},/请填写/);
  await save({note:'模拟取消到场'});
  assert.doesNotMatch(await loc('#dialog .modalbody').innerText(),new RegExp(person.code));
  await dismiss();await page.reload();await go('hq');
  assert.equal((await state()).reviews[0].score,75);
  assert.match(await loc('main').innerText(),/依据有变/);
  await layout('hq');
  const rows=await output('年评依据');
  assert.ok(rows.includes(r.id)&&rows.includes(e.id)&&!rows.includes(added.id));
  assert.ok((await output('签到变更')).includes('模拟取消到场'));
  assert.ok(!(await output('签到明细')).includes(added.id));
  assert.ok((await output('总部汇总')).includes('依据有变'));
  assert.ok((await output('年度评价')).includes('已结项有效签到'));
  console.log('PASS',t.width,'现场参与和年评样本分列、取消重试、复算、快照、5 类导出回读');
}
async function changes(t){
  const {page,loc,click,state,op,go,save,body,layout,output,handoff,detail,dismiss}=t;
  const s=await state(),e=s.events.find(v=>v.name==='越剧唱腔研习'),id=e.id;
  const person=s.members.find(m=>m.clubId===e.clubId&&m.status==='已入会'&&!e.signs.some(x=>x.memberId===m.id));
  const current=async()=> (await state()).events.find(a=>a.id===id);
  await go('events');await op('check',id);await save({memberId:person.id});
  await op('reschedule',id,'#dialog');
  await save({note:'换时段'},/请修改/);
  await save({time:'15:20'});
  assert.equal((await current()).waitingSigns.length,2);
  await op('transfer',id,'#dialog');
  await save({successor:e.owner,note:'通知值班人'},/相同/);
  await save({successor:'接手人乙'});
  await layout('change');
  await dismiss();
  const text=await handoff(id,true);
  assert.ok(text.includes('接手人乙')&&text.includes('待复核 2')&&text.includes('1,350'));
  assert.ok(!s.members.some(m=>text.includes(m.name)||text.includes(m.code)));
  await page.reload();await go('events');await detail('events',id);
  await op('close',id,'#dialog');await save({note:'测试未复核'},/逐人复核/);
  await dismiss();await detail('events',id);
  const [one,two]=(await current()).waitingSigns;
  await click('#dialog [data-op=uncheck][data-sign="'+two.id+'"]');
  assert.equal(await loc('[name=owner]').inputValue(),'接手人乙');
  await save({note:'改期后无法参加'});
  await click('#dialog [data-op=confirmSign][data-sign="'+one.id+'"]');
  await save({note:'新场次现场确认'});
  assert.equal((await current()).signs.length,1);
  await op('reschedule',id,'#dialog');
  await save({date:'2027-01-06',note:'检测原年支出'});
  await dismiss();await go('hq');
  assert.match(await loc('main').innerText(),/跨年改期 · 未生效/);
  await op('changeAudit',id);
  assert.match(await body(),/已有支出/);
  assert.equal(await loc('[name=result]').inputValue(),'驳回');
  await save(staff);
  assert.equal((await current()).date,e.date);
  await op('close',id,'#dialog');await save({note:'核对完毕'});
  assert.equal((await current()).settlement.spent,135000);
  await dismiss();await go('events');
  const other=s.events.find(x=>x.name==='羽毛球友谊赛');
  await detail('events',other.id);
  await op('reschedule',other.id,'#dialog');await save({date:'2027-01-10',note:'场馆调整'});
  await dismiss();
  await go('home');await op('changeAudit',other.id);
  await save({...staff,amount:'2201'},/高于申请/);
  await save({amount:'2100.25'});
  assert.match(await body(),/2027-01-10/);
  await dismiss();
  assert.equal(await loc('main [data-op=changeAudit]').count(),0);
  assert.ok((await output('活动变更')).includes('场馆调整'));
  assert.ok((await output('活动台账')).includes('2100.25'));
  assert.ok((await output('签到变更')).includes('改期后无法参加'));
  console.log('PASS',t.width,'换手、改期签到逐人复核、已支出跨年退回、独立跨年重批、交接脱敏');
}
async function theatre(t){
  const {page,loc,click,state,op,go,save,body,layout,output,handoff,detail,dismiss,preview,act}=t;
  await go('clubs');
  const s=await state(),member=s.members.find(m=>m.status==='已入会');
  const club=s.clubs.find(c=>c.id!==member.clubId);
  await op('member',club.id);
  await save({name:member.name,code:member.code.toLowerCase()});
  const alias=(await state()).members[0].id;
  await op('admit',alias);await save(staff);
  await go('shows');
  await op('show');
  await save({name:'双台记',place:'甲厅',troupe:'戏曲团甲'});
  const id=(await state()).shows[0].id;
  await op('show');
  await save({name:'双台记',place:'甲厅',troupe:'戏曲团甲'},/已有演出/);
  await save({place:'乙厅'});
  const other=(await state()).shows[0].id;
  await detail('shows',id);
  await op('stock',id,'#dialog');
  assert.equal(await loc('[name=type]').inputValue(),'出库');
  assert.equal(await loc('[name=showId]').inputValue(),id);
  await save({...staff,qty:1});
  const loan=(await state()).moves[0].id;
  assert.match(await body(),new RegExp(loan));
  await op('service',id,'#dialog');await save({...staff,name:'茶座'});
  const service=(await state()).services[0].id;
  await click('#dialog [data-op=charge][data-source="'+service+'"]');
  assert.equal(await loc('[name=serviceId]').inputValue(),service);
  await preview({price:'10.15',qty:3,owner:staff.owner});
  await act('edit');
  assert.equal(await loc('[name=serviceId]').inputValue(),service);
  await save({});
  const charge=(await state()).charges[0].id;
  await op('rating',id,'#dialog');
  const marks={art:5,interact:4,punctual:3,note:'演示评价'};
  await save({...marks,memberId:member.id});
  await op('rating',id,'#dialog');
  await save({...marks,memberId:alias},/跨俱乐部/);
  await dismiss();
  await detail('shows',id);
  await click('#dialog [data-op=ticket][data-source="'+charge+'"]');
  assert.equal(await loc('[name=sourceId]').inputValue(),charge);
  await save({memberId:alias,note:'收费票据模糊'});
  const ticket=(await state()).tickets[0].id;
  await op('assign',ticket);await save(staff);
  await op('reply',ticket);await save(staff);
  await op('visit',ticket);
  await save({...staff,result:'需跟进',due:'2026-12-16'},/不能早于/);
  await save({due:'2026-12-17'});
  await page.reload();await go('hq');
  await loc('[data-filter=scope]').selectOption('open');
  assert.equal(await loc('main [data-id="'+other+'"]').count(),0);
  await detail('shows',id);
  for(const text of [ticket,'需跟进','30.45',service,charge,loan,'1 条评价','4.00'])assert.ok((await body()).includes(text),text);
  await layout('show');
  await detail('tickets',ticket,'#dialog');
  assert.match(await body(),/需跟进/);
  await detail('shows',id,'#dialog');await dismiss();
  const sheet=await handoff(id,true);
  assert.ok(sheet.includes(ticket)&&sheet.includes('30.45')&&sheet.includes(loan)&&!sheet.includes(member.name)&&!sheet.includes(member.code));
  const shows=await output('演出记录');
  const check=shows.split('\r\n').find(line=>line.includes(id));
  assert.ok(check.includes(ticket)&&check.includes('30.45')&&check.includes('4.00'));
  assert.ok(!shows.split('\r\n').find(line=>line.includes(other)).includes('0.00'));
  assert.ok((await output('收费记录')).includes(service));
  assert.ok((await output('反馈工单')).includes(charge));
  await go('tickets');
  await op('reply',ticket);await save(staff);
  await op('visit',ticket);await save({...staff,result:'已解决'});
  const visits=await output('工单跟进');
  assert.ok(visits.includes('需跟进')&&visits.includes('已解决')&&visits.includes(ticket));
  assert.ok(!(await handoff(id)).includes(ticket));
  await go('shows');
  await detail('shows',other);
  assert.match(await body(),/未评价/);
  assert.ok(!(await body()).includes(loan));
  await dismiss();
  console.log('PASS',t.width,'同名场次分账、借用、服务收费、跨社重复评价、回访重开、跟踪和导出');
}
async function restore(t){
  const file=await t.output('all');
  const other=await fixture(t.ctx.browser(),t.width);
  const {page,loc,click,state,op,save,layout,output,errors}=other;
  const upload=buffer=>loc('#archiveFile').setInputFiles({name:'离线交接.json',mimeType:'application/json',buffer:Buffer.from(buffer)});
  const reload=selector=>Promise.all([page.waitForEvent('load'),click(selector)]);
  const primary=await state();
  try{
    await click('header [data-action=archive]');
    const broken=JSON.parse(file);broken.items[0].available++;
    await upload(JSON.stringify(broken));
    await loc('#error:not(:empty)').waitFor();
    assert.match(await loc('#error').innerText(),/库存/);
    assert.ok(await loc('[data-action=import-copy]').isDisabled());
    assert.deepEqual(await state(),primary);
    await upload(file);
    await loc('#archivePreview .hint, #error:not(:empty)').first().waitFor();
    assert.equal(await loc('#error').innerText(),'');
    await layout('import');
    await reload('[data-action=import-copy]');
    assert.match(await loc('main').innerText(),/接手副本/);
    assert.deepEqual(JSON.parse(await output('all')),JSON.parse(file));
    await op('event');
    await save({name:'换班新活动',place:'西场',budget:'0',...staff});
    await page.reload();
    assert.equal(JSON.parse(await output('all')).events[0].name,'换班新活动');
    assert.deepEqual(await state(),primary);
    await reload('main [data-action=switch-book]');
    assert.deepEqual(await state(),primary);
    assert.doesNotMatch(await loc('main').innerText(),/接手副本/);
    await click('header [data-action=archive]');
    await reload('#dialog [data-action=switch-book]');
    assert.equal(JSON.parse(await output('all')).events[0].name,'换班新活动');
    await click('header [data-action=archive]');
    await upload(await fs.readFile(path.join(__dirname,'../test/fixtures/v1.json')));
    await reload('[data-action=import-copy]');
    assert.match(await loc('main').innerText(),/旧版球拍/);
    assert.equal(JSON.parse(await output('all')).reviews[0].score,94);
    assert.deepEqual(await state(),primary);
    assert.deepEqual(errors,[]);
    console.log('PASS',t.width,'另一隔离窗口拒绝坏账后接手全量 JSON、继续操作、刷新、原账切换和 v1 升级');
  }finally{await other.ctx.close()}
}
async function main(){
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
  try{
    for(const width of [1366,390]){
      const t=await fixture(browser,width);
      try{
        for(const run of [stock,yearly,changes,theatre,restore]){
          if(!process.env.YL_CASE||process.env.YL_CASE===run.name)await run(t);
        }
        assert.deepEqual(t.errors,[]);
      }catch(e){
        console.error('FAIL',width,t.errors,(await t.loc('body').innerText()).slice(-1050));
        throw e;
      }finally{await t.ctx.close()}
    }
  }finally{await browser.close()}
}
module.exports={fixture,staff,url};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
