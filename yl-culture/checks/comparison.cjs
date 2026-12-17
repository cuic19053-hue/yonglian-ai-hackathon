// 首次基线用 --before 写入，后续只从现有样例重放相同动作。固定设备日保证前后可比。
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {fixture}=require('./offline.cjs');
const path=require('node:path'),fs=require('node:fs/promises');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const before=process.argv.includes('--before');
const evidence=path.join(__dirname,'../验收');
const phase=before?'before':'after';
const stamp=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
async function compare(browser,width,height,day){
  const ref=path.join(evidence,'before-'+width+'.json');
  const result={width,height,day};
  const t=await fixture(browser,width,{day,height});
  const {go,state,op,page,loc,detail,save,click,dismiss,ctx}=t;
  const shot=async key=>{
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(evidence,phase+'-'+width+'-'+key+'.png'),animations:'disabled'});
  };
  try{
    const s=await state();
    result.seed=stamp(s);
    const show=s.shows.find(x=>x.date===day);
    const meeting=s.events.find(x=>x.status==='已批准'&&x.signs.length&&x.date<=day);
    const item=s.items.find(x=>x.available>=3&&x.name.includes('球拍'))||s.items.find(x=>x.available>=3);
    const audit=s.events.find(x=>x.status==='待审核');
    assert.ok(show&&meeting&&audit&&item,'当前样例已改变，请核实当天演出、已签到活动、待审批和库存');
    const pending=()=>page.evaluate(()=>YLCulture.pending(JSON.parse(localStorage.getItem(YLCulture.key))).map(t=>t.id));
    const staff={owner:'值班甲',note:'场务交接演练'};
    result.initial=await pending();
    result.selection={show:show.id,meeting:meeting.id,audit:audit.id,item:item.id};
    await shot('home');
    await go('shows');await detail('shows',show.id);await op('stock',show.id,'#dialog');
    await save({itemId:item.id,qty:3,...staff});
    const loan=(await state()).moves[0];
    assert.equal(loan.showId,show.id);
    await dismiss();await go('items');await click('[data-value=loans]');
    await op('repair',loan.id);await save({...staff,note:'两副拍线松动，待更换',qty:2});
    const repair=(await state()).repairs[0];
    assert.equal(repair.loanId,loan.id);
    await go('events');await detail('events',meeting.id);await op('reschedule',meeting.id,'#dialog');
    await save({...staff,time:meeting.time==='15:20'?'16:15':'15:20',note:'排练厅临时调整时段'});
    await dismiss();await page.reload();await go('home');
    result.case=stamp(await state());
    await shot('case');
    await go('shows');await detail('shows',show.id);
    await shot('show');await dismiss();
    await go('events');await detail('events',meeting.id);
    await shot('activity');await dismiss();
    await go('hq');await shot('hq');
    const tasks=await pending();
    await go('home');
    await op('audit',audit.id);
    await save({...staff,amount:(audit.budget/100+1).toFixed(2)},/高于申请/);
    await save({amount:(audit.budget/100).toFixed(2)});
    result.remaining=await pending();
    assert.deepEqual(result.remaining,tasks.filter(id=>id!==audit.id));
    assert.ok(result.remaining.includes(repair.id));
    const m=(await state()).events.find(e=>e.id===meeting.id);
    assert.equal(m.waitingSigns.length,meeting.signs.length);
    assert.equal(m.signs.length,0);
    assert.deepEqual(t.errors,[]);
    if(!before)assert.deepEqual(result,JSON.parse(await fs.readFile(ref,'utf8')));
    else await fs.writeFile(ref,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
    console.log('PASS',phase,width,result);
  }finally{await ctx.close()}
}
async function main(){
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
  try{
    await fs.mkdir(evidence,{recursive:true});
    for(const [width,height] of [[1440,960],[390,844]]){
      const ref=path.join(evidence,'before-'+width+'.json');
      if(before&&await fs.stat(ref).catch(()=>null))throw Error('基线已存在，拒绝覆盖');
      const day=before?new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}):JSON.parse(await fs.readFile(ref,'utf8')).day;
      await compare(browser,width,height,day);
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
