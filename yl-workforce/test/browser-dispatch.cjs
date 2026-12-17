// 本地、独立上下文。SHOTS 指向项目内目录时保存复测画面。
const {chromium}=require('playwright');
const W=require('../core'),P=require('../planner'),D=require('../dispatch'),demo=require('../demo');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const key='yl-workforce:v1';
const file=pathToFileURL(path.resolve(__dirname,'..','index.html')).href;
const db=demo(),date=W.demoDate, code=id=>'YR'+String(id).padStart(3,'0');
const groups=P.openings(db,date);
const source=groups.find(g=>g.s.site==='中央厨房'&&g.s.start==='08:00'&&g.s.end==='14:00')||groups[0];
const focus=D.inspect(db,source.s);
const risk=focus.links.find(l=>l.critical)||focus.links.find(l=>l.reason);
const safe=source.pool.find(c=>c.p.id===22 && !P.impact(db,groups,source.s,[22]).length)||
  source.pool.find(c=>!P.impact(db,groups,source.s,[c.p.id]).length);
assert.ok(risk && safe,'演示样例已变化，需查找含争用和安全人选的同类班次');
const id=source.s.id,pid=risk.pid;
console.log('当日样例',date,id,code(safe.p.id),code(pid),risk.s.site,risk.before,'→',risk.before-1);

async function run(browser,width){
  const mobile=width<600, height=mobile?800:880;
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:mobile,locale:'zh-CN'});
  const errors=[];
  await ctx.route(/^https?:/,r=>{errors.push('外部请求');return r.abort();});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5200);
  const $=q=>page.locator(q);
  const button=(name,scope='')=>$(scope+' [data-action="'+name+'"]');
  const hit=locator=>mobile?locator.tap():locator.click();
  const pick=n=>$('#suggest [name=pick][value="'+n+'"]');
  const submit=()=>hit($('#modal button[type=submit]'));
  const cancel=()=>page.keyboard.press('Escape');
  const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k))?.db||workforceSample(),key);
  const seed=async(d,day,shiftId)=>{
    await page.evaluate(({k,d,day,shiftId})=>localStorage.setItem(k,JSON.stringify({db:d,date:day,shiftId,page:'board'})),{k:key,d,day,shiftId});
    await page.reload();
  };
  async function shot(name,wait=true){
    if(wait) await page.evaluate(async()=>Promise.allSettled(document.getAnimations().map(a=>a.finished)));
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#linkage,#suggest,.candidate .bio,.dialog-body,.scene-head,.scene-bottom,.lane-name,.plot-axis')]
      .filter(node=>node.scrollWidth>node.clientWidth+2).map(node=>[node.className,node.scrollWidth,node.clientWidth]));
    assert.deepEqual(overflow,[],name+' @'+width);
    if(process.env.SHOTS) await page.screenshot({path:path.join(process.env.SHOTS,name+'-'+width+'.png')});
  }
  try{
    await page.goto(file);
    if(await $('.shift-row.selected').getAttribute('data-id')!==String(id)) await hit($('.shift-row[data-id="'+id+'"] .site-cell'));
    const start=await saved();
    const top=(await pick(safe.p.id).boundingBox()).y;
    const review=await button('review').boundingBox();
    console.log(width,'首位人选与复核按钮底边',top,review.y+review.height);
    assert.ok(top<height && review.y+review.height<=height,'试选入口应在首屏');
    await shot('after');
    if(mobile) await hit($('.shift-row.selected .site-cell'));
    await hit(pick(safe.p.id));
    assert.equal(await $('.shift-row.affected').count(),0);
    await shot('safe');
    await hit(button('unpick','#suggest'));
    if(!mobile){
      await $('#suggest .drag-person[data-pid="'+pid+'"]').dragTo($('.shift-row.selected .track'));
      assert.equal(await pick(pid).isChecked(),true);
      await hit(button('unpick','#suggest'));
      await pick(pid).focus();await page.keyboard.press('Space');
    }else await hit(pick(pid));
    assert.ok(await pick(pid).isChecked());
    assert.equal(await $('.shift-row.affected[data-id="'+risk.s.id+'"]').count(),1);
    assert.ok((await $('#linkage').innerText()).includes(risk.before+' → '+(risk.before-1)));
    await shot('after-pick');
    await hit(button('review'));await hit(button('plan','#modal'));
    const result=P.compare(db,date,id);
    for(const name of ['local','global']){
      await hit($('.plan-option[data-value="'+name+'"]'));
      assert.equal(+(await $('.plan-option.chosen b').first().innerText()),result[name].gap);
      await shot('plan-'+name);
    }
    await cancel();
    await hit(button('unpick','#suggest'));
    assert.deepEqual(await saved(),start);
    assert.equal(await $('.shift-row.affected').count(),0);
    assert.equal(await pick(pid).isChecked(),false);
    // 同一事件循环内取消工池再试选，不允许迟到的关闭回调覆盖新选择。
    await button('all').click();
    await page.evaluate(([a,b])=>{
      document.querySelector('#matches [value="'+a+'"]').click();
      document.querySelector('.dialog-actions [data-action=cancel]').click();
      document.querySelector('#suggest [name=pick][value="'+b+'"]').click();
    },[safe.p.id,pid]);
    assert.ok(await pick(pid).isChecked());
    assert.equal(await pick(safe.p.id).isChecked(),false);
    await hit(button('unpick','#suggest'));
    assert.deepEqual(await saved(),start);
    // 在浏览器原生动画的同一次播放中定格，使用真实点击产生的关键帧。
    const count=await pick(pid).evaluate(el=>{
      el.click();
      window.framesToRead=document.getAnimations().filter(a=>a.effect.target.closest('#linkage,.shift-row.affected'));
      for(const a of window.framesToRead){a.pause();a.currentTime=0;}
      return window.framesToRead.length;
    });
    assert.ok(count>=3);
    for(const t of [0,95,250,510]){
      await page.evaluate(t=>window.framesToRead.forEach(a=>a.currentTime=t),t);
      await shot('frame-'+String(t).padStart(3,'0'),false);
    }
    await page.evaluate(()=>window.framesToRead.forEach(a=>a.finish()));
    await hit(button('unpick','#suggest'));
    await shot('restored');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.evaluate(pid=>{
      for(let i=0;i<11;i++) document.querySelector('#suggest [value="'+pid+'"]').click();
    },pid);
    assert.equal(await page.evaluate(()=>document.getAnimations().length),0);
    assert.ok((await $('#linkage').innerText()).includes(code(pid)));
    assert.deepEqual(await saved(),start);
    await $('main [name=site]').selectOption(source.s.site);
    await hit(button('review'));await submit();
    assert.deepEqual(await saved(),W.change(db,{type:'assign',id,pids:[pid]}));
    assert.equal(await button('locate').getAttribute('data-id'),String(risk.s.id));
    await shot('posted');
    await hit(button('locate'));
    assert.equal(await $('.shift-row.selected').getAttribute('data-id'),String(risk.s.id));
    assert.equal(await pick(pid).count(),0);
    await page.reload();
    assert.equal(await $('.shift-row.selected').getAttribute('data-id'),String(risk.s.id));
    const personal=async()=>{
      await hit(button('inbox','main'));await hit(button('personal'));
      await $('#modal [name=employee]').selectOption(String(pid));
      return $('#personal').innerText();
    };
    assert.match(await personal(),/暂排/);await shot('tentative');await cancel();
    await hit(button('inbox','main'));await hit(button('receipt','#contacts'));
    await $('#modal [name=actor]').selectOption('employee');
    await $('#modal [name=ref]').fill('模拟回复');await $('#modal [name=verified]').check();await submit();
    assert.match(await personal(),/本人已接/);await shot('accepted');await cancel();
    await hit(button('inbox','main'));await hit(button('receipt','#contacts'));
    await hit(button('unassign','#modal'));await submit();
    assert.match(await personal(),/已撤班/);
    await shot('withdrawn');await cancel();
    assert.equal(await pick(pid).isEnabled(),true);
    const night=demo(),a='2026-12-16',b=W.addDays(a,1);
    night.people=[{...W.getPerson(night,22),name:'模拟特别长姓名用于测试换行和触控',start:'20:00',end:'08:00',overnight:true}];
    night.logs=[];night.shifts=[];night.serial=300;
    const first={type:'demand',date:a,site:'中央厨房',role:'配餐打包',start:'22:00',end:'04:00',overnight:true,count:1};
    const base=W.change(night,first),nightId=base.serial;
    await seed(base,a,nightId);await shot('midnight');
    assert.match(await $('#linkage').innerText(),/午夜分段/);
    const concurrent=W.change(base,{...first,site:'生鲜门店',role:'理货补货',start:'23:30',end:'02:30'});
    await seed(concurrent,a,nightId);
    await hit(pick(22));await shot('night');
    assert.match(await $('#linkage').innerText(),/重叠 3小时/);
    await hit(button('unpick','#suggest'));
    assert.deepEqual(await saved(),concurrent);
    const linked=W.change(base,{type:'demand',date:b,site:'生鲜门店',role:'理货补货',start:'04:40',end:'06:00',count:1});
    const booked=W.change(linked,{type:'assign',id:linked.serial,pids:[22]});
    await seed(booked,a,nightId);
    assert.match(await $('#linkage').innerText(),/余 10 分钟/);
    await shot('transfer');
    await hit(pick(22));await hit(button('review'));await submit();
    const changed=await saved();
    changed.rules.travel=42;
    await seed(changed,a,nightId);
    assert.match(await $('#linkage').innerText(),/差 2 分钟/);
    await shot('short');
    const late=W.change({...changed,rules:{...changed.rules,travel:30}},{type:'work',pid:22,shiftId:nightId,date:a,
      start:'22:00',end:'04:10',overnight:true,rest:0,bank:0,nextRest:0,nextBank:0,
      segments:[{date:a,start:'22:00',end:'04:10',overnight:true}],ref:'合成晚走',verified:true,reviewDate:true});
    late.rules.travel=42;
    for(const [day,shift] of [[a,nightId],[b,linked.serial]]){
      await seed(late,day,shift);
      assert.match(await $('#linkage').innerText(),/含实际打卡.*差 12 分钟/);
      assert.equal(await $('#linkage .shortfall').count()>0,true);
    }
    await seed(changed,a,nightId);
    await hit(button('next'));await hit(button('next'));
    await shot('empty');
    assert.equal(await $('.shift-row').count(),0);
    assert.deepEqual(errors,[]);
    console.log('✓',width,'试选、定位、撤班、跨夜、转场与空状态');
  }finally{await ctx.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--disable-gpu','--disable-logging']});
  try{for(const width of [1366,360]) await run(browser,width);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
