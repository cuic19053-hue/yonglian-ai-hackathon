'use strict';
/* 复用产品弹窗、存档检查、导出和线下回执入口。 */
window.reliefView=function({modal,dialog,escape:esc,btn,select,field,check,proof,empty,download,commit,getDb,date,selectShift}){
  const R=window.Relief,W=window.Workforce;
  const {slot,code}=R;
  const person=pid=>W.getPerson(getDb(),pid);
  const label=pid=>code(pid)+' '+person(pid).name;
  const shift=id=>W.getShift(getDb(),id);
  const records=()=>R.history(getDb(),date());
  const link=(action,text,attrs='')=>btn(action,text,'link',attrs);
  const option=(action,text,id)=>link(action,text,'data-id="'+id+'"');
  const lines=arr=>arr.map(line=>'<p>'+esc(line)+'</p>').join('');
  const hide=pid=>link('reliefExclude','排除 '+code(pid),'data-pid="'+pid+'"');
  let input,result,plan,text;
  function show(title,html,submit,fn){
    modal(title,'<section class="relief">'+html+'</section>',submit,fn,{wide:true});
    dialog.classList.add('relief-dialog');
  }
  function open(id,pid){
    input={id,pid,exclude:0,limit:3};
    preview();
  }
  function inputs(day){
    const {id,pid,exclude,limit}=input;
    const people=shift(id).people;
    const others=getDb().people.filter(p=>p.hired && p.id!==pid);
    const box=(caption,name,items,value)=>field(caption,select(name,items,value,caption));
    return '<div class="relief-inputs">'+
      box('缺席班次','absenceShift',day.map(s=>[s.id,slot(s)]),id)+
      box('缺席人员','absent',people.map(n=>[n,label(n)]),pid)+
      box('本次不找','excluded',[[0,'不排除'],...others.map(p=>[p.id,label(p.id)])],exclude)+
      box('最多撤暂排','moveLimit',[[0,'只直补'],[1,'1 人'],[2,'2 人'],[3,'3 人']],limit)+'</div>';
  }
  function change(el){
    const name=el.name,value=Number(el.value);
    if(name==='scheme') return preview(value,name);
    if(name==='absenceShift') Object.assign(input,{id:value,pid:0,exclude:0});
    if(name==='absent') Object.assign(input,{pid:value,exclude:0});
    if(name==='excluded') input.exclude=value;
    if(name==='moveLimit') input.limit=value;
    preview(0,name);
  }
  function compare(){
    const {baseline,before,risks,roster}=result;
    const row=(name,p,css)=>`<div class="relief-row ${css}"><span>${name}</span><b>${p.gap}</b><b>${p.violations}</b>
      <b>${p.disturbed.length}</b><b>${p.moves}</b><b>${p.dayGap}</b></div>`;
    const base=baseline.steps[0];
    const summary=plan.gap?(result.best.gap?'本次仍缺 1 人':'选择只记缺席，暂留 1 人缺口'):
      plan.moves?'接力补回 1 人，需撤 '+plan.moves+' 人暂排':'直接补回 1 人，无需撤班';
    return `<section class="relief-compare ${plan.gap?'open':''}" aria-live="polite">
      <div class="relief-title"><strong>${summary}</strong><span>原排 ${before.assigned} / ${before.demand} 人次</span></div>
      <div class="relief-row"><span>同一缺席</span><span>新增缺口</span><span>新违规</span><span>打扰已排</span><span>撤暂排</span><span>全日缺</span></div>
      ${row('顺序补位',baseline,'')}${row('当前方案',plan,'choice')}</section>
      <div class="relief-caption">顺序首选 ${base?code(base.pid):'无人可直补'} · 打扰 ${plan.disturbed.length} / ${roster} 名已排同事 · 存量风险 ${risks} 人次另核</div>`;
  }
  function chain(reviewing=false){
    const {target,options,best,retry}=result;
    const reason=R.blocker(result);
    if(!plan.steps.length){
      return `<div class="relief-alert"><strong>${best.gap?'当前范围未找到完整替补链':'本次仅移出 '+code(options.pid)}</strong>
        <p>${esc(reason||'仍有可选人选。仅登记缺席将保留新增缺口。')}</p>
        ${retry?'<p>'+esc(R.retryText(retry))+' '+(reviewing?'':link('reliefRetry','按此试算 →'))+'</p>':''}
        <p>如仍留缺，请联系招聘培训补充${target.role}人选或调整服务。</p></div>`;
    }
    return (reason?'<p class="relief-alert">'+esc(reason)+'</p>':'')+
      '<ol class="relief-chain">'+plan.steps.map((x,i)=>{
        const s=shift(x.id),p=person(x.pid),trip=x.trip;
        const action=x.from?'撤回 #'+x.from+' '+shift(x.from).site+' 暂排':
          plan.disturbed.includes(x.pid)?'保留原班，加接此班':'当天未排，新增此班';
        const cause=x.from?result.groups.find(g=>g.s.id===x.id).checks.find(c=>c.pid===x.pid).reasons[0]:'';
        return `<li><span class="relief-index">${i+1}</span><div>
          <strong>${esc(label(x.pid))} → #${s.id} ${s.site} · ${s.role}</strong>
          <p>${esc(action)}${cause?'（'+esc(cause.split(' · ')[0])+'）':''} · ${s.start}–${s.overnight?'次日 ':''}${s.end}</p>
          <small>${esc(p.site)} · 培训至 ${x.until} · 补后 ${x.loads.map(l=>W.hours(l.next)+' h').join(' / ')}
          ${trip?' · '+trip.route+' 余 '+(trip.gap-trip.required)+' 分钟':''}</small>
        </div>${reviewing?'':hide(x.pid)}</li>`;
      }).join('')+'</ol>';
  }
  function evidence(){
    const db=getDb(),{groups,options,nodes}=result;
    const rules=db.rules;
    const group=g=>{
      const why=c=>c.reasons.length?c.reasons.join('，'):'可直接接班';
      const checks=[...g.checks].sort((a,b)=>{
        const priority=c=>c.pid===options.exclude?0:c.routes.length?1:!c.reasons.length?2:
          W.qualifiedFor(person(c.pid),g.s)?3:4;
        return priority(a)-priority(b);
      });
      return `<details><summary>${slot(g.s)} · ${g.direct.length} 可直补 / ${g.moves.length} 个可尝试的调出安排</summary>
        ${checks.map(c=>`<p><b>${esc(label(c.pid))}</b>　${esc(why(c))}
          ${c.routes.length?'。可尝试撤 '+c.routes.map(id=>'#'+id).join('、')+'，须再补原班':''}</p>`).join('')}</details>`;
    };
    return `<details class="relief-source"><summary>核对来源与失败原因 · ${groups.length} 班 × ${db.people.length} 人</summary>
      <p>读取当前存档的班表、分岗培训、可用窗、回执、考勤与调休。转场底值 ${rules.travel} 分钟，另加方向缓冲。按 ${rules.days} 天累计，达到 ${rules.limit} 小时的 ${rules.warning}% 即退出推荐。</p>
      <p>仅补这一个席位。顺序按补后首周期工时、本点、工号取首人。预案先保覆盖，再少打扰已排同事、少撤暂排、少跨点。加班单也算打扰，同人去重，缺席者除外。</p>
      <p>原表、曾回复、已考勤、暂存打卡和工时复核等安排锁定。只撤同一开班日的暂排，不重复人或班，尝试 ${nodes} 次调出。下列单班检查基于模拟移出后原表，仍须整链复核。</p>
      ${groups.map(group).join('')}</details>`;
  }
  function preview(index=0,focus=''){
    const db=getDb(),day=db.shifts.filter(s=>s.date===date() && s.people.length);
    const top=`<div class="relief-bar"><span>${date()} · 全部点位 · 合成预览</span>
      ${records().length?link('reliefHistory','已登记 '+records().length+' 单'):''}</div>`;
    if(!day.length) return show('缺席预案',top+empty('当日没有已排人员。请选择其他开班日。'));
    if(!day.some(s=>s.id===input.id)) input.id=day[0].id;
    const s=shift(input.id);
    if(!s.people.includes(input.pid)) input.pid=s.people[0];
    const controls=top+inputs(day);
    const blocked=W.isLogged(db,s.id,input.pid)?'已登记考勤':W.punchDraft(db,s.id,input.pid)?'有暂存打卡':'';
    if(blocked){
      show('缺席预案',controls+empty(blocked+'，请先到小时考勤核实记录。本次不允许移出。'));
    }else{
      result=R.compare(db,input);
      plan=result.plans[index]||result.best;
      const choices=result.plans.map((p,i)=>[i,p.gap?'只登记缺席，保留缺口':
        (i?'备选':'推荐')+' · '+p.steps.map(x=>code(x.pid)).join(' → ')+(p===result.baseline?' · 顺序首选':'')]);
      const chooser=select('scheme',choices,index,'选择方案');
      text=['合成试算 · 未登记，未通知',...R.describe(db,result,plan),'请主管核实整链，先确认末位可补原班，再核对借调。'].join('\n');
      show('缺席预案',controls+compare()+
        `<div class="relief-inputs relief-choice">${chooser}${link('reliefExport','导出预案 TXT')}</div>`+
        chain()+evidence()+'<p class="relief-caption">仅试算。原班和回执保持不变，下一步由主管核对。</p>',
        plan.gap?'复核留缺':'复核替补链',review);
    }
    if(focus) dialog.querySelector('[name="'+focus+'"]')?.focus({preventScroll:true});
  }
  function review(){
    const db=getDb(),{options,target}=result;
    const receipt=W.receipt(db,target,options.pid);
    const verified=Object.keys(receipt.replies).map(k=>W.responseRoles[k]);
    const cmd={type:'relief',options,plan:plan.key,serial:db.serial};
    show('主管复核 · 仅本机',
      `<div class="relief-bar"><strong>${date()} · ${target.site}</strong>${link('reliefBack','返回修改')}</div>
      <p>移出 ${esc(label(options.pid))} · ${slot(target)}</p>
      <p>原状态为${receipt.status}${verified.length?'，已有 '+verified.join('、')+' 回执':''}。登记后清除本班在用回执，保留历史，限制本人重叠班次。</p>`+
      chain(true)+`<p>${R.metric(plan)}。新排须另核回执，撤回暂排须线下告知。不记考勤、不发送通知。</p>`+
      proof()+check('verified',false,'已核实本人缺席，以及'+(plan.gap?'留缺与人工接管安排':'整条替补链和撤班范围')),
      plan.gap?'仅登记缺席':'登记缺席与替补',f=>{
        commit({...cmd,verified:f.has('verified'),ref:f.get('ref')},'已登记，请继续核实回执',()=>selectShift(options.id));
        history();
      });
    dialog.querySelector('[name=ref]').addEventListener('input',()=>{dialog.querySelector('[name=verified]').checked=false;});
  }
  function history(id){
    const all=records(),event=all.find(x=>x.id===id)||all[0];
    if(!event) return show('缺席交接',empty('当日暂无缺席登记。'));
    const now=R.follow(getDb(),event);
    text=['缺席交接 #'+event.id+' · 合成记录 · 未发送','当前跟进',...now,'登记时快照',...event.cover.lines].join('\n');
    show('缺席交接 · #'+event.id,
      `<div class="relief-bar">${link('inbox','前往接单与借调 →')}${link('reliefExport','导出交接 TXT')}</div>
      ${window.relayJump(getDb(),event,btn)}
      <div class="relief-follow"><strong>当前跟进 · ${date()}</strong>${lines(now)}</div>
      <h3>登记时快照</h3>${lines(event.cover.lines)}
      <div class="relief-bar">${all.filter(x=>x!==event).map(x=>option('reliefHistory','查看 #'+x.id,x.id)).join('')}
      ${link('relief','新建预案')}</div>`);
  }
  return {open,change,history,exclude(pid){input.exclude=pid;preview(0,'excluded');},
    retry(){const {field,value}=result.retry;change({name:field,value});},
    back(){preview(result.plans.indexOf(plan));},
    exportText(){download('缺席交接-'+date()+'.txt','\ufeff'+text,'text/plain');}};
};
