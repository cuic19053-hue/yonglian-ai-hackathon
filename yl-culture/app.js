(function(C,U){

  'use strict';
  const {esc:h,icon,logo,money:yen,pct,attrs,btn,pill,table,pair,actions,panel,options,select,metrics}=U;
  const $=id=>document.getElementById(id);
  const modal=$('dialog');
  const pages={
    home:['运营总览','home'],items:['物资台账','box'],shows:['演出管理','stage'],tickets:['反馈工单','chat'],
    clubs:['俱乐部与会员','people'],events:['活动与经费','calendar'],reviews:['年度评价','award'],hq:['总部看板','chart']
  };
  const archive=globalThis.YLArchive;
  const isCopy=key=>typeof key==='string'&&key.startsWith(archive.prefix)&&/^\d{13}-[a-f0-9]{8}$/.test(key.slice(archive.prefix.length));
  const copyLabel=key=>{
    if(!isCopy(key))return '本机原账';
    const when=new Date(Number(key.slice(archive.prefix.length,archive.prefix.length+13)));
    return '接手副本 '+when.toLocaleString('zh-CN',{hour12:false})+' · '+key.slice(-4);
  };
  let s,raw,storageOK=true,badData=false,timer,storageKey=C.key,importDraft=null;
  try{
    const key=sessionStorage.getItem(archive.activeKey);
    if(isCopy(key)&&localStorage.getItem(key)!==null)storageKey=key;
  }catch{}
  try {
    raw=localStorage.getItem(storageKey);
    s=raw!==null?archive.parse(raw):C.seed();
    if(raw===null){raw=JSON.stringify(s);localStorage.setItem(storageKey,raw)}
  } catch(err) {
    storageOK=false;badData=raw!=null && !s;
    s=C.seed();
  }
  let page='home', f={}, context=null, staged=null;
  const today=()=>C.localDay(), year=()=>today().slice(0,4);
  const row=(type,id)=>C.get(s,type,id);
  const name=(type,id)=>id ? row(type,id).name : '未关联';
  const who=id=>name('members',id);
  const memberCode=id=>row('members',id).code;
  const club=id=>name('clubs',id);
  const related=(type,id)=>s[type].filter(r=>r.showId===id);
  const showLabel=id=>id?id+' · '+name('shows',id):'未关联场次';
  const showList=()=>[...s.shows].sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time))
    .map(e=>[e.id,e.id+' · '+e.name+' · '+e.date+' '+e.time+' · '+e.place]);
  const clubList=()=>s.clubs.map(c=>[c.id,c.name]);
  const yearList=()=>[...new Set([year(),...s.events.filter(e=>e.changeRequest).map(e=>e.changeRequest.to.date.slice(0,4)),...['events','shows','tickets','ratings','charges','reviews'].flatMap(k=>s[k].map(r=>r.year||r.date.slice(0,4)))])].sort().reverse();
  const oper=(op,id='',label=C.labels[op],cls='text',ic='')=>btn(label,'op',{op,id},cls,ic);
  const primary=(op,label,id='')=>oper(op,id,label,'primary','plus');
  const detail=(type,id,label='查看',cls='text')=>btn(label,'detail',{type,id},cls);
  const jump=(page,label,data={},cls='text')=>btn(label,'go',{page,...data},cls);
  const tabs=(key,items,v)=>'<div class="tabs">'+items.map(([id,text])=>btn(text,'tab',{key,value:id},v===id?'chosen':'')).join('')+'</div>';
  const toolbar=(left,right='')=>`<div class="tools">${left}${right}</div>`;
  const filters=(...parts)=>`<div class="filters">${parts.join('')}</div>`;
  const clubFilter=()=>select('club',[['','全部俱乐部'],...clubList()],f.club,'筛选俱乐部');
  const yearFilter=()=>select('year',yearList().map(y=>[y,y+' 年']),f.year||year(),'统计年度');
  const allYear=()=>select('year',[['','全部年份'],...yearList()],f.year,'筛选年度');
  const search=label=>`<form id="search" class="search"><input type="search" name="q" placeholder="${h(label)}" aria-label="${h(label)}" value="${h(f.q)}"><button aria-label="搜索">${icon('search',16)}</button></form>`;
  const matches=(...args)=>!f.q||args.join(' ').toLowerCase().includes(f.q.toLowerCase());
  const sameClub=r=>!f.club||r.clubId===f.club;
  const sameYear=r=>!f.year||r.date.startsWith(f.year);
  const info=txt=>`<div class="notice">${txt}</div>`;
  const hint=(title,html)=>`<div class="hint"><b>${icon('spark',17)}${title}</b><div>${html}</div></div>`;
  const noResults='暂无匹配记录，请更换筛选条件或新增记录';
  const empty=text=>`<div class="empty">${icon('tick',26)}${h(text)}</div>`;
  function message(text){
    clearTimeout(timer);$('toast').textContent=text;$('toast').classList.add('visible');
    timer=setTimeout(()=>$('toast').classList.remove('visible'),3200);
  }
  function render(){
    const todo=C.pending(s),open=todo.filter(t=>['assign','reply','visit'].includes(t.op)).length;
    $('sidebar').innerHTML=`<div class="brand">${logo}<div>永联文体<small>戏楼与俱乐部运营</small></div></div>
      <nav>${Object.entries(pages).map(([k,[title,ic]])=>{
        const group=({items:'戏楼运营',clubs:'俱乐部运营',hq:'数据分析'})[k];
        return `${group?`<div class="group">${group}</div>`:''}<button data-action="go" data-page="${k}" ${page===k?'aria-current="page"':''}>${icon(ic,20)}${title}${k==='tickets'&&open?`<span class="count">${open}</span>`:''}</button>`;
      }).join('')}</nav><div class="bottom">${btn('演示指南','help',{},'','help')}<div class="status">${icon('local',17)}${storageOK?'数据已存于本机':'临时会话模式'}</div></div>`;
    $('header').innerHTML=`<button class="hamb" data-action="menu" aria-label="打开导航">${icon('menu',23)}</button>
      <h1>${pages[page][0]}</h1><span class="demo">合成数据</span>
      <div class="headtools"><button data-action="reset" title="重置示例" aria-label="重置示例">${icon('reset')}<span>重置示例</span></button>
      <button data-action="archive" title="接手存档" aria-label="接手存档">${icon('archive')}<span>接手存档</span></button>
      <button class="line" data-action="export" aria-label="导出记录">${icon('download')}<span>导出记录</span></button></div>`;
    const views={home,items,shows,tickets,clubs,events,reviews,hq};
    const banner=storageKey===C.key?'':`<div class="current-work">${pair(copyLabel(storageKey),'仅更新此副本。交给下一班前请导出最新 JSON。')}${btn('切回原账','switch-book',{book:C.key},'mini')}</div>`;
    $('main').innerHTML=banner+(!storageOK?info(badData?'原数据格式异常，已保护原件。当前为临时示例，可导出原件或手动重置。':'浏览器未开放本地存储，数据仅保留至关闭或刷新，请及时导出。'):'')+views[page]();
    document.title=pages[page][0]+' · 永联文体';
  }
  function go(dest,params={}){
    if(!Object.hasOwn(pages,dest))return;
    page=dest;f={...params};if(modal.open)modal.close();
    menu(false);render();window.scrollTo(0,0);
  }
  function menu(open){document.body.classList.toggle('nav-open',open);document.querySelector('.shade').hidden=!open}
  function home(){
    const list=C.pending(s),date=today(),d=new Date(date+'T12:00:00');
    const groups={all:'全部',audit:'审批',tickets:'反馈',fix:'维修'};
    const group=t=>['audit','admit','changeAudit'].includes(t.op)?'audit':['fix','receive'].includes(t.op)?'fix':'tickets';
    const filtered=list.filter(t=>!f.todo||f.todo==='all'||group(t)===f.todo);
    const pending=filtered.map(t=>{
      const [ic,color,action]=({audit:['money','gold','审核'],changeAudit:['calendar','gold','复核'],admit:['people','blue','审核'],fix:['repair','purple','验收'],receive:['box','teal','归库'],reply:['chat','teal','处理'],assign:['chat','teal','受理'],visit:['chat','teal','回访']})[t.op];
      return `<div class="todo"><span class="badge ${color}">${icon(ic,20)}</span><div class="grow">${pair(t.title,t.sub+' · '+t.date.slice(5).replace('-','/'))}</div>${pill(t.urgent?'优先跟进':t.kind,t.urgent?'red':color)}${oper(t.op,t.id,action,'mini')}</div>`;
    }).join('');
    const agenda=[...s.events.filter(C.approved).filter(e=>e.status!=='已结项').map(e=>({...e,type:'events'})),...s.shows.map(e=>({...e,type:'shows'}))].filter(e=>e.date>=date).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    const events=agenda.slice(0,6).map(e=>`<button class="slot" data-action="detail" data-type="${e.type}" data-id="${e.id}">
      <span class="when ${date===e.date?'now':''}">${e.date===date?'今天':e.date.slice(5).replace('-','/')}<small>${e.time}</small></span>
      <span class="stem ${e.type}"></span><span class="grow">${pair(e.name,e.place)}</span>${pill(e.type==='shows'?'演出':'活动',e.type==='shows'?'gold':'')}</button>`).join('');
    const monthly=k=>s[k].filter(r=>r.date.startsWith(date.slice(0,7)));
    const n=C.sum(s.items,'available'),inFix=s.items.reduce((t,i)=>t+C.ledger(s,i.id).repair,0);
    return `<section class="hero"><div class="art"></div><div class="hero-inner">
      <div class="date">${icon('calendar',17)}${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日　星期${'日一二三四五六'[d.getDay()]}</div>
      <h2>${list.length?`您有 <em>${list.length}</em> 项待办`:'全部待办已完成'}</h2>
      <div class="shortcuts">${primary('event','申请活动')}${oper('stock','','物资出入库','line','swap')}${oper('show','','登记演出','line','stage')}</div>
      </div></section>`+
    metrics([
      ['box','可用物资',n,'共 '+s.items.length+' 类，维修中 '+inFix+' 件','teal','items'],
      ['stage','本月演出',monthly('shows').length+' 场','已收 '+yen(C.sum(monthly('charges'),'amount')),'gold','shows'],
      ['people','在册会员',C.active(s).length+' 人次',s.clubs.length+' 个俱乐部','blue','clubs'],
      ['calendar','本月活动',monthly('events').filter(C.approved).length+' 场',monthly('events').filter(e=>e.status==='待审核').length+' 场待审核','purple','events']
    ])+`<div class="columns">
      ${panel('待办清单 <span class="number">'+filtered.length+'</span>',pending||empty('此类待办已全部处理'),tabs('todo',Object.entries(groups),f.todo||'all'),'inbox')}
      ${panel('近期日程',events||empty('暂无后续安排'),`<span class="muted">共 ${agenda.length} 项${agenda.length>6?' · 显示前 6 项':''}</span>`,'agenda')}
      </div>`;
  }
  function repairActions(r,a=C.repairAccount(s,r),cls='text'){
    return actions(a.pending?oper('fix',r.id,'验收',cls):'',a.waiting?oper('receive',r.id,'归库',cls):'');
  }
  function movementActions(m){
    return actions(m.type==='出库'?detail('moves',m.id,'查借单'):'',
      m.remaining>0?oper('stock',m.id,'归还 ('+m.remaining+')'):'',
      m.remaining>0?oper('repair',m.id,'转报修'):'',
      m.repairId?detail('repairs',m.repairId,m.repairId):'',
      m.loanId?detail('moves',m.loanId,m.loanId):'');
  }
  function items(){
    const tab=f.tab||'list';
    const head=toolbar(filters(search('物资名或单号')),actions(oper('item','','新建物资','line','plus'),oper('repair','','报修','line','repair'),oper('stock','','物资出入库','primary','swap')));
    const tabsBar=tabs('tab',[['list','物资库存'],['moves','出入库流水'],['repairs','维修记录'],['loans','在借明细']],tab);
    let body;
    if(tab==='list')body=table(['物资 / 编号','存放位置','可用','在借','维修中','操作'],s.items.filter(i=>matches(i.id,i.name,i.loc)).map(i=>{
      const fix=C.sum(C.repairing(s,i.id),'qty'),out=C.sum(C.loans(s,i.id),'remaining');
      return [pair(i.name,i.id),h(i.loc),`<b>${i.available}</b> ${h(i.unit)}`,out,fix?pill(fix,'gold'):0,
        actions(oper('stock',i.id,'出入库'),oper('repair',i.id,'报修'),detail('items',i.id,'明细'),btn('周转试算','turnover',{id:i.id},'text'))];
    }),noResults);
    if(tab==='repairs')body=table(['物资 / 报修单','故障 / 来源','已归库 / 报修','进度','累计费用','操作'],s.repairs.filter(r=>
      matches(r.id,r.itemId,r.loanId,r.showId,r.note,name('items',r.itemId),...r.checks.map(c=>c.id))).map(r=>{
        const a=C.repairAccount(s,r);
        return [pair(name('items',r.itemId),r.id+' · '+r.date),pair(r.note,(r.loanId||'可用库存')+(r.showId?' · '+r.showId:'')),
          a.returned+' / '+r.qty,pill(a.status,r.fixed?'':'gold')+(!r.fixed?'<small>待验收 '+a.pending+' · 待归库 '+a.waiting+'</small>':''),
          a.accepted?yen(a.cost):'—',actions(repairActions(r,a),detail('repairs',r.id,'凭据'))];
      }),noResults);
    if(tab==='loans'||tab==='moves')body=table(['物资 / 流水号','日期 / 经办','业务','数量','说明 / 场次','关联单 / 操作'],
      s.moves.filter(m=>(tab!=='loans'||m.remaining>0)&&matches(m.id,m.itemId,name('items',m.itemId),m.loanId,m.repairId,m.checkId,m.showId,m.owner)).map(m=>[
        pair(name('items',m.itemId),m.id),pair(m.date,m.owner),pill(m.type,['报修','出库'].includes(m.type)?'gold':''),m.qty,
        pair(m.note,[m.showId,m.checkId].filter(Boolean).join(' · ')),movementActions(m)
      ]),noResults);
    return head+panel(tabsBar,body);
  }
  const scoreText=a=>a.score===null?'未评价':'★ '+a.score.toFixed(2);
  const chargeText=a=>a.charges.length?yen(a.amount):'无收费记录';
  const showFilter=()=>select('scope',[['','全部场次'],['open','有未结反馈'],['unrated','已到场日未评价'],['out','物资未归库']],f.scope,'筛选场次');
  function showTable(list,manage=false){
    const accounts=list.map(r=>C.showAccount(s,r.id)).filter(a=>!f.scope||({
      open:a.open.length,unrated:a.show.date<=today()&&!a.ratings.length,out:a.out.length||a.repairing.length})[f.scope]);
    return table(['剧目 / 场次','时间 / 地点','服务 / 已登记收费','评价 / 样本','未结反馈','物资单','操作'],accounts.map(a=>{
      const r=a.show;
      return [pair(r.name,r.id+' · '+r.troupe),pair(r.date+' '+r.time,r.place),pair(a.services.length+' 条服务',chargeText(a)),
        pair(scoreText(a),a.ratings.length+' 条'),a.open.length?pair(a.open.length+' 单',a.open.map(x=>x.id).join('、')):'—',
        a.loans.length||a.repairs.length?pair('在借 '+a.out.length+' 单','在修 '+a.repairing.length+' 单'):'—',
        actions(detail('shows',r.id,manage?'详情':'对账'),manage?actions(oper('service',r.id,'服务'),oper('charge',r.id,'收费'),oper('rating',r.id,'评价'),oper('ticket',r.id,'反馈')):'')];
    }),noResults);
  }
  function shows(){
    const list=s.shows.filter(r=>sameYear(r)&&matches(r.name,r.troupe,r.place,r.id,...['tickets','services','charges','moves','repairs'].flatMap(k=>related(k,r.id).map(x=>x.id)))).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
    return toolbar(filters(search('剧目、场次或关联单号'),allYear(),showFilter()),actions(oper('ticket','','登记反馈','line','chat'),primary('show')))+
      panel('演出场次',showTable(list,true),btn('导出场次账','export',{set:'演出记录'},'text','download'));
  }
  function tickets(){
    const list=s.tickets.filter(t=>sameYear(t)&&(!f.category||t.category===f.category)&&(!f.status||t.status===f.status)&&matches(t.id,t.note,who(t.memberId),memberCode(t.memberId),t.owner,t.showId,t.sourceId,name('shows',t.showId)));
    return toolbar(filters(search('工单、内容或会员'),allYear(),select('category',[['','全部分类'],...C.categories],f.category,'分类'),
      select('status',[['','全部状态'],'待受理','处理中','待回访','已办结'],f.status,'状态')),primary('ticket'))+
      panel('会员反馈',table(['反馈内容 / 工单','会员 / 演出','分类','负责人','状态','操作'],list.map(t=>{
        const op=({'待受理':'assign','处理中':'reply','待回访':'visit'})[t.status];
          return [pair(t.note,t.id+' · '+t.date),pair(memberCode(t.memberId),showLabel(t.showId)),h(t.category)+(t.alerts.length?pill('优先','red'):''),pair(t.owner||'未分配',t.due?'跟进 '+t.due:''),pill(t.status),
          actions(detail('tickets',t.id,'跟踪'),op?oper(op,t.id,op==='reply'?'处理':op==='assign'?'受理':'回访'):'')];
      }),noResults),jump('hq','反馈分析',{year:f.year||year()}));
  }


  function clubs(){
    const members=f.tab==='members';
    const head=toolbar(filters(search(members?'会员姓名或编号':'俱乐部名称'),members?clubFilter():''),
      actions(oper('club','','新建俱乐部','line','plus'),primary('member','申请入会',f.club||'')));
    const bar=tabs('tab',[['clubs','俱乐部名录'],['members','会员与申请']],members?'members':'clubs');
    if(members)return head+panel(bar,table(['会员 / 编号','俱乐部','申请日','状态','审核意见','操作'],
      s.members.filter(m=>sameClub(m)&&matches(m.name,m.code)).map(m=>[pair(m.name,m.code),h(club(m.clubId)),m.date,pill(m.status),
        pair(m.reason||'—',m.auditor),m.status==='待审核'?oper('admit',m.id):detail('members',m.id)]),noResults));
    return head+panel(bar,table(['俱乐部','负责人','在册 / 待审','年度额度','今年已核准','操作'],s.clubs.filter(c=>matches(c.name,c.leader)).map(c=>{
      const data=C.stats(s,year(),c.id);
      return [pair(c.name,c.id),h(c.leader),data.members+' / '+s.members.filter(m=>m.clubId===c.id&&m.status==='待审核').length,
        yen(c.limit),yen(data.budget),actions(jump('clubs','会员',{tab:'members',club:c.id}),oper('member',c.id,'入会'),oper('event',c.id,'申请活动'),jump('hq','统计',{club:c.id}))];
    }),noResults));
  }
  function eventButtons(e,cls='text'){
    if(e.changeRequest)return oper('changeAudit',e.id,'跨年复核',cls);
    if(e.status==='待审核')return oper('audit',e.id,'审核',cls);
    if(e.status==='已驳回')return oper('event',e.id,'重新申请',cls);
    if(e.status!=='已批准')return '';
    return actions(oper('check',e.id,'签到',cls),oper('cost',e.id,'费用',cls),oper('close',e.id,'结项',cls));
  }
  function eventTable(list){
    return table(['活动 / 俱乐部','开始时间','申请 / 核准','已支出','签到 / 上限','状态','操作'],list.map(e=>[
      pair(e.name,e.id+' · '+club(e.clubId)),pair(e.date,e.time+' '+e.place),pair(yen(e.budget),C.approved(e)?yen(e.approved):e.status==='已驳回'?'未核准':'待核准'),
      yen(C.used(s,e.id)),pair(e.signs.length+' / '+e.cap,C.waitingSigns(e).length?'待复核 '+C.waitingSigns(e).length:''),
      e.changeRequest?pill('跨年待核','gold'):pill(e.status),actions(detail('events',e.id,'详情'),eventButtons(e))
    ]),noResults);
  }
  function events(){
    const list=s.events.filter(e=>sameYear(e)&&sameClub(e)&&(!f.status||e.status===f.status)&&matches(e.name,e.place,e.owner,e.id,C.ownerOf(e),...((e.changes||[]).map(c=>c.id))));
    return toolbar(filters(search('活动名、地点或单号'),allYear(),clubFilter(),select('status',[['','全部状态'],'待审核','已批准','已结项','已驳回'],f.status,'审核状态')),
      primary('event','申请活动',f.club||''))+panel('活动台账',eventTable(list),`<span class="muted">${list.length} 条记录</span>`);
  }
  const reviewRule='已结项活动有效签到的去重会员数 ÷ 评价时在册数 × 40 ＋ 结项数 ÷ 已批准数 × 30 ＋ 人工星级 × 6。最后四舍五入，满分 100。';
  const fraction=(n,d)=>d?n+' / '+d+' · '+pct(n/d):'—';
  function breakdown(r){
    const d=r.metrics;
    return dl([['参与分',d.unique+' / '+d.members+' × 40 = '+(d.rate*40).toFixed(2)],
      ['结项分',d.done+' / '+d.approved+' × 30 = '+(r.completion*30).toFixed(2)],
      ['人工评价',r.manual+' 星 × 6 = '+r.manual*6],['综合分',r.score+' 分']]);
  }
  function reviewMark(r){
    if(!r)return '<span class="muted">未评价</span>';
    const status=C.reviewStatus(s,r);
    return detail('reviews',r.id,r.score+' 分')+'<small class="'+(status==='依据有变'?'changed':'')+'">'+status+'</small>';
  }
  function reviews(){
    const y=f.year||year();
    return toolbar(filters(yearFilter(),clubFilter()),primary('review','新增评价',f.club||''))+
      panel('年度评价概览',table(['俱乐部','现场参与 / 在册','计分参与 / 在册','结项 / 批准','支出 / 核准','最新评价','操作'],s.clubs.filter(c=>!f.club||c.id===f.club).map(c=>{
        const d=C.stats(s,y,c.id), r=s.reviews.find(r=>r.year===y&&r.clubId===c.id);
        return [h(c.name),fraction(d.unique,d.members),d.done?fraction(d.eligibleUnique,d.members):'无结项样本',d.done+' / '+d.approved, yen(d.spent)+' / '+yen(d.budget),reviewMark(r),
          actions(oper('review',c.id,'评价'),jump('hq','下钻',{club:c.id,year:y}))];
      })))+hint('计分规则',reviewRule+' 现场参与含未结项活动，取消和待复核签到都不计。批准数含已结项。点击分数查看当时的凭据，依据有变时请人工复核。')+
      panel('评价记录',table(['俱乐部 / 单号','评价日','参与率','结项率','人工评分','综合分 / 凭据','评语 / 评价人'],
      s.reviews.filter(r=>sameClub(r)&&r.year===y).map(r=>[pair(club(r.clubId),r.id),r.date,pct(r.metrics.rate),pct(r.completion),r.manual+' 星',reviewMark(r),pair(r.note,r.owner)])));
  }
  function hq(){
    const y=f.year||year(), d=C.stats(s,y,f.club), a=C.analysis(s,y);
    const selected=f.club&&row('clubs',f.club), charges=C.inYear(s.charges,y);
    const changes=s.events.filter(e=>sameClub(e)&&e.changeRequest&&[e.date,e.changeRequest.to.date].some(day=>day.startsWith(y)));
    const changePanel=changes.length?panel('跨年改期 · 未生效',table(['活动 / 原单','现行安排','申请调整至','原年支出','处理'],changes.map(e=>[
      pair(e.name,e.id+' · '+club(e.clubId)),h(C.scheduleLabel(e)),h(C.scheduleLabel(e.changeRequest.to)),yen(C.used(s,e.id)),actions(detail('events',e.id,'原单'),eventButtons(e))
    ])),pill('暂占原年额度','gold')):'';
    const bar=toolbar(filters(yearFilter(),clubFilter()),actions(btn('分析口径','rules',{},'line','help'),btn('导出年度汇总','export',{set:'总部汇总'},'primary','download')));
    const group=selected?panel(h(selected.name)+' · 活动明细',eventTable(d.events),jump('hq','返回全部俱乐部',{year:y})):
      panel('俱乐部运营汇总',table(['俱乐部','申请 / 待审','结项 / 批准','现场 / 结项人次','核准 / 支出','年评','操作'],s.clubs.map(c=>{
        const r=C.stats(s,y,c.id);
        const review=s.reviews.find(v=>v.clubId===c.id&&v.year===y);
        return [h(c.name),r.total+' / '+r.pending,r.done+' / '+r.approved,
          pair(r.attendance+' / '+r.eligibleAttendance,'现场参与 '+fraction(r.unique,r.members)),
          pair(yen(r.budget),yen(r.spent)),reviewMark(review),actions(jump('hq','下钻',{year:y,club:c.id}),jump('reviews','年评',{year:y,club:c.id}))];
      })));
    const groups=a.groups.map(g=>`<button class="barrow" data-action="go" data-page="tickets" data-year="${y}" data-category="${g.category}">
      <span>${g.category}</span><span class="track"><i style="width:${pct(a.total?g.count/a.total:0)}"></i></span><b>${g.count}</b><span>${g.open} 未结</span>${icon('right',14)}</button>`).join('');
    const top=a.groups[0], backlog=Math.max(...a.groups.map(g=>g.open));
    const focus=a.groups.filter(g=>g.open===backlog).map(g=>g.category).join('、');
    const suggestion=backlog?'建议先核查'+focus+'（每类 '+backlog+' 单未结）。':'所有反馈均已办结。';
    return bar+metrics([
      ['calendar','活动申请',d.total+' 场','待审核 '+d.pending+' 场','teal'],
      ['people','有效签到',d.attendance+' 人次','已结项 '+d.eligibleAttendance+' · 待复核 '+d.waiting,'blue'],
      ['money','核准预算',yen(d.budget),'已支出 '+yen(d.spent),'gold'],
      ['chart','预算执行率',pct(d.budget?d.spent/d.budget:0),'结项 '+d.done+' 场','purple']
    ])+changePanel+(selected?panel('年度样本',`<div class="sample-line">现场参与 ${fraction(d.unique,d.members)}　计分参与 ${d.done?fraction(d.eligibleUnique,d.members):'无结项样本'}　${reviewMark(s.reviews.find(r=>r.year===y&&r.clubId===selected.id))}</div>`,
      jump('reviews','核对年评',{year:y,club:selected.id})):'' )+group+
      panel('全场馆 · 场次对账',showTable(C.inYear(s.shows,y).sort((a,b)=>b.date.localeCompare(a.date))),
        filters('<span class="muted">按演出年，含跨年跟进</span>',showFilter()))+
      `<div class="subhead"><h2>全场馆 · 戏楼与反馈</h2><span>按登记年份统计，覆盖全部俱乐部</span></div><div class="columns equal">`+
      panel('反馈分布',`<div class="pad">${groups}</div>`+hint('规则分析',a.total?`共 ${a.total} 单，办结率 ${pct(a.closed/a.total)}。${top.category}占 ${pct(top.count/a.total)}。${a.urgent?'先核查 '+a.urgent+' 单有风险关键词的未结工单。':suggestion}点击分类查看工单。`:'本年度暂无反馈。'),jump('tickets','查看工单',{year:y}),'analysis')+
      panel('戏班评价',table(['戏班','评价数','平均分 / 5'],a.troupes.map(t=>[h(t.troupe),t.count,pill('★ '+t.score.toFixed(2),'gold')]))+
        `<div class="receipts">共 ${charges.length} 笔收费 <b>${yen(C.sum(charges,'amount'))}</b></div>`,jump('shows','查看演出'))+'</div>';
  }
  function open(title,content,foot='',wide=false){
    modal.className=wide?'wide':'';
    modal.innerHTML=`<div class="modalhead"><h2 id="dialogTitle">${h(title)}</h2><button aria-label="关闭" data-action="dismiss">${icon('close',22)}</button></div><div class="modalbody">${content}</div>${foot?`<div class="modalfoot">${foot}</div>`:''}`;
    if(!modal.open)modal.showModal();
    modal.querySelector('.modalbody').scrollTop=0;
  }
  const dl=entries=>`<dl>${entries.map(([k,v])=>`<div><dt>${h(k)}</dt><dd>${h(v??'—')}</dd></div>`).join('')}</dl>`;
  const sub=(title,content)=>`<h3>${title}</h3>${content}`;
  function ticketHistory(t){
    const source=C.showEntries(s,t.showId).find(x=>x.id===t.sourceId);
    return dl([['会员编号',memberCode(t.memberId)],['关联演出',showLabel(t.showId)],
      ...(source?[['关联凭据',source.id+' · '+source.name+(source.amount?' · '+yen(source.amount):'')]]:[]),
      ['反馈',t.note],['分类',t.category],['当前状态',t.status],['受理人',t.owner],...(t.due?[['下次跟进',t.due]]:[])])+
      (t.alerts.length?info('建议优先核查，命中“'+h(t.alerts.join('、'))+'”'):'')+
      (t.history.length?sub('跟进记录',table(['日期','操作 / 经办','说明 / 回访结论','状态'],t.history.map(x=>[pair(x.date,x.due?'约 '+x.due:''),pair(x.action,x.owner),pair(x.note,C.visitResult(x)),pill(x.status)]))):'');
  }
  function eventChanges(r){
    const list=r.changes||[],waiting=C.waitingSigns(r),canAdjust=['待审核','已批准'].includes(r.status);
    const controls=actions(!r.changeRequest?oper('reschedule',r.id,'改期','mini'):'',oper('transfer',r.id,'换负责人','mini'));
    const next=r.changeRequest?'申请 '+r.changeRequest.id+' · '+C.scheduleLabel(r.changeRequest.to)+'。':'';
    return (canAdjust?`<div class="current-work"><div>${pair('当前负责人 · '+C.ownerOf(r),next+(r.status==='待审核'?'等待预算审核':C.eventStep(s,r)))}</div>${controls}</div>`:'')+
      (waiting.length?sub('改期前签到 · 待复核 '+waiting.length+' 人',table(['会员编号','原签到 / 凭据','逐人确认'],waiting.map(x=>{
        const sign=C.signId(r,x);
        return [h(memberCode(x.memberId)),pair(x.date,sign),actions(!r.changeRequest?btn('确认到场','op',{op:'confirmSign',id:r.id,sign},'text'):'',
          btn('取消签到','op',{op:'uncheck',id:r.id,sign},'text'))];
      }))):'')+
      (list.length?`<details class="trail"><summary>改期与交接记录 · ${list.length} 条</summary>${table(['单号 / 日期','变更','原安排 / 经费','调整后 / 接手人','经办 / 说明'],list.slice().reverse().map(c=>[
        pair(c.id,c.date),pair(c.action,c.result||c.requestId),pair(C.scheduleLabel(c.from),'核准 '+yen(c.approved)+' · 支出 '+yen(c.spent)),
        c.successor?pair(c.successor,'原负责人 '+c.organizer):pair(C.scheduleLabel(c.to),c.newAmount!=null?'新核准 '+yen(c.newAmount):c.requestId||''),pair(c.owner,c.note)]))}</details>`:'');
  }
  function details(type,id){
    const r=row(type,id);
    let title=r.name||r.id,body='',foot='';
    if(type==='items'){
      const a=C.ledger(s,id);
      body=dl([['存放位置',r.loc],['累计入库',a.incoming+' '+r.unit],['当前余额','可用 '+a.available+' · 在借 '+a.out+' · 在修 '+a.repair]])+
        sub('库存流水 · 每笔操作后的余额',table(['流水 / 日期','类型 / 经办','数量','可用 / 借 / 修','摘要','追溯'],
          a.records.map(({move:m,available,out,repair})=>[pair(m.id,m.date),pair(m.type,m.owner),m.qty,[available,out,repair].join(' / '),pair(m.note,m.checkId),movementActions(m)])));
      foot=actions(oper('repair',id,'报修','line'),oper('stock',id,'物资出入库','primary'));
    }
    if(type==='moves'&&r.type==='出库'){
      const a=C.loanAccount(s,r);
      title='借单 '+r.id+' · '+name('items',r.itemId);
      body=dl([['借用记录',r.date+' · '+r.owner+' · '+r.note],['关联演出',showLabel(r.showId)],['借出数量',r.qty],
        ['尚未归库','在借 '+a.remaining+' · 在修 '+a.inRepair],['已经归库','直接归还 '+a.returned+' · 维修归库 '+a.repaired]])+
        sub('归还与转修凭据',table(['日期 / 单号','业务 / 验收单','数量','经办 / 摘要','维修单'],a.moves.map(m=>[
          pair(m.date,m.id),pair(m.type,m.checkId),m.qty,pair(m.owner,m.note),m.repairId?detail('repairs',m.repairId,m.repairId):'—'])));
      foot=actions(r.showId?detail('shows',r.showId,'场次详情'):'',r.remaining?oper('repair',id,'转报修','line'):'',r.remaining?oper('stock',id,'归还 ('+r.remaining+')','primary'):'');
    }
    if(type==='repairs'){
      const a=C.repairAccount(s,r);
      title='维修单 '+id;body=dl([['物资',name('items',r.itemId)+' × '+r.qty],['来源',r.loanId||'可用库存'],['场次',showLabel(r.showId)],
        ['报修',r.date+' · '+r.owner+' · '+r.note],['状态',a.status+' · 已归库 '+a.returned+' · 待归库 '+a.waiting+' · 待验收 '+a.pending],
        ['累计费用',a.accepted?yen(a.cost):'待验收']])+
        sub('验收凭据',table(['验收单 / 日期','结论 / 数量','本批费用','验收人 / 结果','待归库'],
          a.checks.map(c=>[pair(c.id,c.date+(c.legacy?' · 旧归库单':'')),c.result+' × '+c.qty,c.result==='通过'?yen(c.cost):'—',pair(c.owner,c.note),c.left])))+
        sub('归库流水',table(['流水 / 日期','验收单','数量','经办人 / 说明'],a.checks.flatMap(c=>c.moves.map(m=>[pair(m.id,m.date),h(c.id),m.qty,pair(m.owner,m.note)]))));
      foot=actions(r.loanId?detail('moves',r.loanId,'原借单'):'',r.showId?detail('shows',r.showId,'场次详情'):'',repairActions(r,a,'primary'));
    }
    if(type==='shows'){
      title=id+' · '+r.name;
      const a=C.showAccount(s,id);
      const follow=x=>btn('反馈','op',{op:'ticket',id,source:x.id},'text');
      body=`<div class="current-work">${pair(r.troupe+' · '+C.scheduleLabel(r),'服务 '+a.services.length+' 条 · '+chargeText(a)+' · '+a.ratings.length+' 条评价 · '+scoreText(a))}${pill(a.open.length+' 单未结',a.open.length?'gold':'gray')}</div>`+
        sub('会员反馈 · 回访 '+a.visits.length+' 次',table(['工单 / 凭据','反馈','最近回访','状态','操作'],a.tickets.map(t=>[
          pair(t.id,t.sourceId),pair(t.note,memberCode(t.memberId)),pair(C.visitResult(C.lastVisit(t))||'未回访',t.due?'约 '+t.due:''),pill(t.status),detail('tickets',t.id,'跟踪')])))+
        sub('物资借还与维修',table(['物资 / 单号','业务','数量','待归库情况','追溯'],[
          ...a.loans.map(m=>[pair(name('items',m.itemId),m.id),'借出',m.qty,'在借 '+m.remaining,detail('moves',m.id,'查借单')]),
          ...a.repairs.map(x=>[pair(name('items',x.itemId),x.id),pair('报修',x.loanId||'库存'),x.qty,'在修 '+C.repairAccount(s,x).remaining,detail('repairs',x.id,'查维修')])
        ]))+
        sub('现场服务',table(['日期 / 单号','服务 / 经办','记录','操作'],a.services.map(x=>[pair(x.date,x.id),pair(x.name,x.owner),h(x.note),
          actions(btn('收费','op',{op:'charge',id,source:x.id},'text'),follow(x))])))+
        sub('收费明细 · '+chargeText(a),table(['日期 / 单号','项目 / 服务单','单价 × 数量','金额 / 经办','操作'],a.charges.map(x=>[
          pair(x.date,x.id),pair(x.name,x.serviceId),yen(x.price)+' × '+x.qty,pair(yen(x.amount),x.owner),follow(x)])))+
        sub('戏班评价 · '+scoreText(a),table(['会员编号 / 单号','艺术 / 互动 / 履约','均分','评价'],a.ratings.map(x=>[pair(memberCode(x.memberId),x.id),[x.art,x.interact,x.punctual].join(' / '),C.ratingScore(x).toFixed(2),h(x.note)])));
      foot=actions(oper('stock',id,'借物资','line'),...['service','charge','rating','ticket'].map(k=>oper(k,id,({service:'服务',charge:'收费',rating:'评价',ticket:'反馈'})[k],'line')));
    }
    if(type==='tickets'){
      title='工单 '+id;body=ticketHistory(r);
      const op=({'待受理':'assign','处理中':'reply','待回访':'visit'})[r.status];
      foot=actions(r.showId?detail('shows',r.showId,'回到场次','line'):'',op?oper(op,id,C.labels[op],'primary'):'');
    }
    if(type==='members'){
      body=dl([['俱乐部',club(r.clubId)],['会员编号',r.code],['状态',r.status],['审核人',r.auditor],['审核日',r.auditDate],['审核意见',r.reason]])+
        sub('参加活动',table(['活动','日期','操作'],s.events.filter(e=>e.signs.some(x=>x.memberId===id)).map(e=>[h(e.name),e.date,detail('events',e.id)])));
    }
    if(type==='events'){
      const running=r.status==='已批准';
      title=id+' · '+r.name;
      body=eventChanges(r)+dl([['俱乐部',club(r.clubId)],['状态',r.status],['活动安排',r.date+' '+r.time+' '+r.place],['申请记录',r.applied+' · '+r.owner],['活动与预算说明',r.note],
        ['申请金额',yen(r.budget)],['核准金额',C.approved(r)?yen(r.approved):'—'],['审核记录',r.auditor?r.auditDate+' · '+r.auditor:'—'],['审核意见',r.reason],['已执行费用',yen(C.used(s,id))],
        ...(r.summary?[['结项记录',r.closed+' '+r.closer+' · '+r.summary]]:[])])+
        sub('有效签到 · '+r.signs.length+' / '+r.cap,table(['会员编号','签到日 / 凭据','经办','操作'],r.signs.map(x=>[h(memberCode(x.memberId)),pair(x.date,C.signId(r,x)),h(x.owner||'旧记录'),
          running?btn('取消签到','op',{op:'uncheck',id,sign:C.signId(r,x)},'text'):'已锁定'])))+
        (C.signHistory(r).length?`<details class="trail"><summary>签到变更记录 · ${C.signHistory(r).length} 条</summary>${table(['会员编号','操作 / 凭据','登记 / 活动日','经办 / 说明'],C.signHistory(r).slice().reverse().map(x=>[
          h(memberCode(x.memberId)),pair(x.action,x.id),pair(x.date,x.scheduled),pair(x.owner||'旧记录',x.note)]))}</details>`:'')+
        sub('执行费用',table(['日期 / 凭据','项目','金额','经办','凭证说明'],s.costs.filter(x=>x.eventId===id).map(x=>[pair(x.date,x.id),h(x.name),yen(x.amount),h(x.owner),h(x.note)])));
      foot=eventButtons(r,'line');
    }
    if(type==='reviews'){
      title=club(r.clubId)+' · '+r.year+' 年评价 '+r.id;
      const status=C.reviewStatus(s,r);
      body=dl([['评价记录',r.date+' · '+r.owner],['人工意见',r.note]])+
        (status==='依据有变'?info('评价后样本或经费有变。下方为当时快照，打开活动可核对现状。'):!r.basis?info('旧版按全部有效签到计分，仅保留当时汇总，未记录逐场样本。'):'')+
        sub('当时计分',breakdown(r))+
        (r.basis?sub('计分依据 · 当时已批准 '+r.basis.events.length+' 场',
          table(['活动 / 单号','审批 / 结项','核准 / 支出','计分签到','支出凭据','现场'],r.basis.events.map(x=>[
            pair(x.name,x.id),pair(x.auditor+' · '+x.auditDate,x.closed||'未结项'),pair(yen(x.approved),yen(x.spent)),
            x.closed?x.signs.length+' 人次':'不计入',h(x.costs.join('、')||'无支出'),detail('events',x.id,'原单')]))+
          `<details class="trail"><summary>当时在册及计分签到凭据</summary><p>在册编号　${h(r.basis.roster.map(memberCode).join('、'))}</p>${table(['活动','会员编号','签到凭据'],r.basis.events.flatMap(e=>e.signs.map(x=>[h(e.id),h(memberCode(x.memberId)),h(x.id)])))}</details>`):'');
      foot=jump('hq','查看当前活动',{year:r.year,club:r.clubId},'line');
    }
    open(title,body,foot,true);
  }


  function form(op,id='',draft={}){
    context={op,id};staged=null;
    const value=(key,initial)=>draft[key]??initial;
    const field=(key,title,control,full=false)=>`<label class="field ${full?'full':''}" data-field="${key}"><span>${title}</span>${control}</label>`;
    const input=(key,title,placeholder='',initial='',type='text',extra='',full=false)=>
      field(key,title,`<input name="${key}" type="${type}" value="${h(value(key,initial))}" placeholder="${h(placeholder)}" required ${extra}>`,full);
    const text=(key,title,placeholder='',initial='',full=false)=>input(key,title,placeholder,initial,'text','maxlength="40"',full);
    const note=(title,placeholder='',initial='')=>field('note',title,`<textarea name="note" rows="3" placeholder="${h(placeholder)}" maxlength="200" required>${h(value('note',initial))}</textarea>`,true);
    const pick=(key,title,list,initial='',full=false,optional=false)=>field(key,title,`<select name="${key}" ${optional?'':'required'}>${options(list,value(key,initial))}</select>`,full);
    const count=(title='数量',key='qty',initial=1)=>input(key,title,'',initial,'number','min="1" max="99999" step="1"');
    const amount=(title='金额（元）',key='amount',initial='')=>input(key,title,'0.00',initial,'text','inputmode="decimal" maxlength="11"');
    const owner=(title='经办人',initial='')=>text('owner',title,'填写演示姓名',initial);
    const clubPick=(initial=id)=>pick('clubId','俱乐部',clubList(),initial,true);
    const members=list=>list.map(m=>[m.id,m.name+' / '+m.code+' · '+club(m.clubId)]);
    const memberPick=(list=C.active(s))=>pick('memberId','会员',members(list),'',true);
    const result=()=>pick('result','审核结论',['通过','驳回']);
    const star=(key,title)=>pick(key,title,[5,4,3,2,1].map(n=>[n,n+' 星']),4);
    const schedule=(record={})=>input('date','日期','',record.date||today(),'date')+input('time','开始时间','',record.time||'14:00','time');
    const summary=(label,text)=>`<div class="full context">${pair(label,text)}</div>`;
    let fields='',title=C.labels[op],before='',block='';
    if(op==='item')fields=text('name','物资名称','例：舞台返听音箱')+text('unit','计量单位','例：台')+text('loc','存放位置','例：音控室','',true);
    if(op==='stock'||op==='repair'){
      const loan=s.moves.find(m=>m.id===id);
      const fromShow=s.shows.find(m=>m.id===id);
      const itemId=loan?loan.itemId:fromShow?'':id;
      fields=pick('itemId','物资',s.items.map(i=>[i.id,i.name+' · 可用 '+i.available+' '+i.unit]),itemId,true)+
        (op==='stock'?pick('type','操作类型',['入库','出库','归还'],loan?'归还':fromShow?'出库':'入库'):'')+count()+
        pick('loanId',op==='repair'?'报修来源':'对应出库单',[],null,true,true)+
        pick('showId','关联演出（选填）',[['','未关联演出'],...showList()],fromShow?.id,true,true)+owner(op==='repair'?'报修人':'经办人 / 借用人')+
        note(op==='repair'?'故障描述':'用途 / 摘要',op==='repair'?'请描述故障及送修安排':'请记录来源、去向或归还情况');
    }
    if(op==='fix'||op==='receive'){
      const r=row('repairs',id), a=C.repairAccount(s,r);
      before=dl([['物资 / 维修单',name('items',r.itemId)+' · '+r.id],['来源',(r.loanId||'可用库存')+' · '+showLabel(r.showId)],['故障',r.note],
        ['本单进度','待验收 '+a.pending+' · 待归库 '+a.waiting+' · 已归库 '+a.returned]]);
      if(op==='fix')fields=pick('mode','本次人工结论',['验收并归库','验收待归库','退回返修'],'验收并归库',true)+
        count('本次数量','qty',a.pending)+amount('本批费用（元）','amount','0')+owner('验收人')+note('验收说明','填写本批维修结果或退回原因');
      else fields=pick('checkId','待归库验收单',a.checks.filter(c=>c.left).map(c=>[c.id,c.id+' · '+c.owner+' · '+c.date+' · 待归库 '+c.left]),'',true)+
        count('本次归库数量')+owner('收货人')+note('收货说明','记录实收位置与数量核对情况');
    }
    if(op==='show')fields=text('name','剧目名称','例：牡丹亭')+text('troupe','戏班名称')+schedule()+text('place','演出地点','','永联戏楼',true);
    if(['service','charge','rating','ticket'].includes(op)){
      const list=showList();
      if(op==='ticket')list.unshift(['','不关联演出']);
      fields=pick('showId','关联演出',list,id,true,op==='ticket');
      if(op==='service')fields+=text('name','服务项目','例：入场引导')+owner()+note('服务记录','记录现场情况及处理过程');
      if(op==='charge')fields+=pick('serviceId','关联服务（选填）',[],null,true,true)+
        text('name','收费项目','例：茶座服务费',s.services.find(x=>x.id===draft.serviceId)?.name)+owner('收费人')+amount('单价（元）','price')+count();
      if(op==='rating')fields+=memberPick()+star('art','艺术表现')+star('interact','现场互动')+star('punctual','按约履演')+note('评价内容');
      if(op==='ticket')fields+=pick('sourceId','服务或收费凭据（选填）',[],null,true,true)+memberPick()+note('反馈内容','输入后会按关键词建议分类，可人工调整')+pick('category','反馈分类',[['','采用规则建议'],...C.categories],'',true,true);
    }
    if(['assign','reply','visit'].includes(op)){
      const t=row('tickets',id);
      before=ticketHistory(t);
      fields=owner(op==='assign'?'指派负责人':op==='reply'?'处理人':'回访人',t.owner)+(op==='visit'?pick('result','回访结论',[['','请选择'],'已解决','需跟进']):'')+
        field('due','下次跟进日（选填）',`<input name="due" type="date" value="${h(value('due',''))}">`)+
        note(({assign:'跟进安排',reply:'处理结果',visit:'回访记录'})[op],op==='visit'?'需跟进将转回处理中；已解决才办结':'');
    }
    if(op==='club')fields=text('name','俱乐部名称','','',true)+owner('负责人')+amount('年度经费额度（元）','limit');
    if(op==='member')fields=clubPick()+text('name','申请人姓名')+text('code','会员编号','例：YL208');
    if(op==='admit'){
      const m=row('members',id);
      fields=summary(m.name+' · '+m.code,club(m.clubId)+' 入会申请')+result()+owner('审核人')+note('审核意见');
    }
    if(op==='event'){
      const e=s.events.find(e=>e.id===id)||{};
      fields=clubPick(e.clubId||id)+text('name','活动名称','例：戏曲体验课',e.name)+owner('申请人',e.owner||s.clubs.find(c=>c.id===id)?.leader)+
        schedule(e)+text('place','活动地点','',e.place)+count('人数上限','cap',e.cap||20)+
        amount('申请预算（元）','budget',e.budget===undefined?'':e.budget/100)+note('活动与预算说明','活动内容、各项费用及用途，零预算也可申请',e.note);
    }
    if(['reschedule','transfer','changeAudit'].includes(op)){
      const e=row('events',id),current=C.ownerOf(e),request=e.changeRequest,spent=C.used(s,e.id);
      before=dl([['活动',e.id+' · '+e.name],['现行安排',C.scheduleLabel(e)],['负责人',current],['支出 / 核准',yen(spent)+' / '+yen(e.approved)],
        ['签到',e.signs.length+' 人生效 · '+C.waitingSigns(e).length+' 人待复核']]);
      if(op==='reschedule')fields=schedule(e)+text('place','调整后地点','',e.place,true)+owner('经办人',current)+note('改期原因','说明原因及已通知情况，系统不代发通知');
      if(op==='transfer')fields=text('successor','新负责人','填写模拟经办人')+owner('交接经办',current)+note('交接说明','记录下一步和未交付凭据，原申请人保留');
      if(op==='changeAudit'){
        const left=row('clubs',e.clubId).limit-C.stats(s,request.to.date.slice(0,4),e.clubId).budget;
        before+=dl([['跨年申请',request.id+' · '+request.owner+' · '+request.note],['拟调整至',C.scheduleLabel(request.to)],
          ['原申请预算',yen(e.budget)],['目标年度余额',yen(left)]]);
        if(spent)before+=info('原年已有支出。保留原年账并人工核实后，可退回本次改期申请。不会迁移费用或冲销凭据。');
        fields=pick('result','总部结论',spent?[['驳回','保留原安排']]:[['通过','通过并重新核准'],['驳回','保留原安排']])+
          amount('新核准（元）','amount',e.approved/100)+owner('复核人')+note('复核意见');
      }
    }
    if(['audit','check','uncheck','confirmSign','cost','close'].includes(op)){
      const e=row('events',id), c=row('clubs',e.clubId);
      before=dl([['活动',e.name+' · '+c.name],['安排',e.date+' '+e.time+' '+e.place],
        ...(op==='audit'?[['申请人',e.owner],['说明',e.note],['申请预算',yen(e.budget)],['本年度可核准余额',yen(c.limit-C.stats(s,e.date.slice(0,4),c.id).budget)]]:
        [['签到',e.signs.length+' / '+e.cap],['支出 / 核准',yen(C.used(s,id))+' / '+yen(e.approved)]])]);
      if(op==='audit')fields=result()+amount('核准金额（元）','amount',e.budget/100)+owner('审核人')+note('审核意见');
      if(op==='check'){
        const list=C.active(s,e.clubId).filter(m=>![...e.signs,...C.waitingSigns(e)].some(x=>x.memberId===m.id));
        if(e.date>today())block='活动尚未开始，活动当天起可签到。';
        else if(e.signs.length>=e.cap)block='签到人数已达上限。';
        else if(!list.length)block=C.waitingSigns(e).length?'请从活动详情逐人复核改期前的签到。':'没有尚未签到的在册会员，请检查入会审核记录。';
        fields=memberPick(list)+owner('签到经办',C.ownerOf(e));
      }
      if(op==='uncheck'||op==='confirmSign'){
        const list=[...C.waitingSigns(e),...(op==='uncheck'?e.signs:[])];
        fields=pick('signId','原签到凭据',list.map(x=>[C.signId(e,x),memberCode(x.memberId)+' · '+C.signId(e,x)+' · '+x.date]),'',true)+
          owner('复核经办',C.ownerOf(e))+note(op==='uncheck'?'取消原因':'到场依据');
      }
      if(op==='cost')fields=text('name','费用项目','例：场地租用')+amount('执行金额（元）')+owner('经办人',C.ownerOf(e))+note('凭证号 / 说明','输入模拟凭证编号及用途');
      if(op==='close')fields=owner('结项人',C.ownerOf(e))+note('执行总结','确认结项后，将锁定签到及执行费用');
    }
    if(op==='review')fields=clubPick()+input('year','评价年度','',f.year||year(),'number',`min="2000" max="${year()}"`)+star('manual','人工评分')+owner('评价人')+note('评价意见');
    open(title,before+(block?info(block):`<form id="business" class="formgrid">${fields}<div class="full" id="live"></div><div class="error full" id="error" role="alert"></div></form>`),
      btn(block?'关闭':'取消','dismiss')+(block?'':'<button class="primary" form="business" type="submit">核对信息'+icon('right',15)+'</button>'));
    if(!block) updateLive(draft.loanId??id,draft.serviceId||draft.sourceId);
  }
  function updateLive(loanId,source){
    const form=$('business'), data=Object.fromEntries(new FormData(form)), {op,id}=context;
    const show=(key,visible)=>{
      const field=form.querySelector('[data-field="'+key+'"]');
      field.hidden=!visible;field.querySelector('select,input').disabled=!visible;
    };
    let body='';
    if(op==='repair'||op==='stock'){
      const select=form.elements.loanId;
      const list=C.loans(s,data.itemId).map(m=>[m.id,m.id+' · '+m.owner+' · 未还 '+m.remaining+' · '+m.date+(m.showId?' · '+m.showId:'')]);
      if(op==='repair')list.unshift(['','从可用库存报修']);
      const visible=op==='repair'||data.type==='归还';
      select.innerHTML=options(list,loanId??data.loanId);
      show('loanId',visible);
      const loan=visible && select.value && row('moves',select.value);
      show('showId',!loan && (data.type==='出库'||op==='repair'));
      if(visible&&!list.length)body=info('此物资没有未归还的出库单，请选择其他物资。');
      if(loan)body+=hint('沿用借单 '+h(loan.id),h(showLabel(loan.showId))+' · 未还 '+loan.remaining+'。归还和报修共用这笔余量。');
      else if(op==='repair')body+=info('本次从可用库存扣减。借出物资请在报修来源选择原出库单。');
    }
    if(op==='fix'||op==='receive'){
      const r=row('repairs',id),a=C.repairAccount(s,r);
      if(op==='fix')show('amount',data.mode!=='退回返修');
      const check=a.checks.find(c=>c.id===data.checkId);
      const add=op==='receive'||data.mode==='验收并归库';
      const max=check?check.left:a.pending;
      const count=Number(data.qty);
      body=hint(add?'本次实物归库':'本次库存不变',
        (check?h(check.note)+' · ':'')+'本批最多 '+max+'。'+
        (add?'收货后才可再次借出。':data.mode==='退回返修'?'保留退回记录，仍待验收，不记费用。':'计入待归库，收货时按验收单登记。')+
        (Number.isInteger(count)&&count>0&&count<=max?'操作后仍在修 '+(a.remaining-(add?count:0))+'。':''));
    }
    if(op==='visit')show('due',data.result==='需跟进');
    if(op==='charge'||op==='ticket'){
      const key=op==='charge'?'serviceId':'sourceId';
      const list=op==='charge'?related('services',data.showId):C.showEntries(s,data.showId);
      form.elements[key].innerHTML=options([['','不指定凭据'],...list.map(x=>[x.id,x.id+' · '+x.name+(x.amount?' · '+yen(x.amount):'')])],source||data[key]);
      show(key,!!list.length);
    }
    if(op==='rating'&&data.memberId&&C.rated(s,data.showId,data.memberId))body=info('该会员已评价本场演出，跨俱乐部也只计一次。请换一个模拟会员编号。');
    if(op==='ticket'){
      const c=C.classify(data.note);
      body=hint('关键词建议 · '+c.category,(c.words.length?'命中 '+c.words.join('、'):'未命中分类词')+(c.alerts.length?'。优先核查 '+c.alerts.join('、'):'')+'。规则仅供参考，请人工核实。');
    }
    if(op==='review'&&data.clubId){
      const r=C.evaluate(s,data.year,data.clubId,data.manual);
      body=r.metrics.done?hint('试算 '+r.score+' 分',breakdown({...r,manual:data.manual})+reviewRule):info('当年暂无结项样本，暂不能评价。');
    }
    if(op==='audit'||op==='changeAudit')show('amount',data.result==='通过');
    if(op==='reschedule'){
      const e=row('events',id);
      const cross=C.approved(e)&&data.date&&data.date.slice(0,4)!==e.date.slice(0,4);
      body=info((cross?(C.used(s,e.id)?'已有支出，提交后原年账保留，需总部人工核实。':'跨年需总部复核，批准前仍占用原年额度。')+
        '待复核期间暂停新签到、支出与结项。':e.status==='已批准'?'同年改期保留原审批与已登记支出。':'调整后仍需审核。')+
        (e.signs.length?'生效后 '+e.signs.length+' 人转待复核，确认到场前不计人次。':''));
    }
    if(op==='charge'){
      try{body=info('本次收费合计 '+yen(C.money(data.price)*C.qty(data.qty))+'，仅登记，不发起支付。')}catch{body=info('仅登记收费，不发起支付。')}
    }
    if(op==='cost'||op==='close'){
      const e=row('events',id);
      body=info(op==='cost'?'当前剩余可用预算 '+yen(e.approved-C.used(s,id)):'结项将锁定签到和支出。请核对实到 '+e.signs.length+' 人，支出凭据 '+h(s.costs.filter(c=>c.eventId===id).map(c=>c.id).join('、')||'无')+'。');
    }
    $('live').innerHTML=body;
  }
  function preview(form){
    const data=Object.fromEntries(new FormData(form)),{op,id}=context;
    try{
      const {next,row:r}=C.transact(s,op,{...data,id});
      staged={next,data};
      const entries=Array.from(form.querySelectorAll('.field:not([hidden])')).map(el=>{
        const control=el.querySelector('input,select,textarea');
        return [el.querySelector('span').textContent,control.selectedOptions?control.selectedOptions[0]?.text:control.value];
      });
      if(r.itemId)entries.push(['操作后可用库存',C.get(next,'items',r.itemId).available]);
      if(['repair','fix','receive'].includes(op)){
        const a=C.repairAccount(next,r);
        entries.push(['维修单',r.id],['操作后进度','待验收 '+a.pending+' · 待归库 '+a.waiting+' · 已归库 '+a.returned]);
        if(op==='fix')entries.push(['验收单',r.checks.at(-1).id]);
        if(op==='receive'||data.mode==='验收并归库')entries.push(['归库流水',next.moves[0].id]);
      }
      if(r.loanId)entries.push(['来源借单',r.loanId],['沿用场次',showLabel(r.showId)]);
      if(r.status)entries.push(['操作后状态',r.status]);
      if(op==='ticket')entries.push(['最终分类',r.category]);
      if(op==='review')entries.push(['综合分',r.score]);
      if(['check','uncheck','confirmSign','close'].includes(op))entries.push(['生效签到',r.signs.length+' / '+r.cap],['待复核',C.waitingSigns(r).length]);
      if(['reschedule','transfer','changeAudit'].includes(op))entries.push(['活动原单',r.id+' · '+r.name],['变更凭据',r.changes.at(-1).id],['现行安排',C.scheduleLabel(r)],
        ['负责人',C.ownerOf(r)],['核准 / 支出',yen(r.approved)+' / '+yen(C.used(next,id))],['后续',r.status==='待审核'?'等待预算审核':C.eventStep(next,r)]);
      if(op==='charge')entries.push(['合计',yen(r.amount)]);
      if(op==='cost')entries.push(['登记后余额',yen(row('events',id).approved-C.used(next,id))]);
      if(op==='rating')entries.push(['平均分',C.ratingScore(r).toFixed(2)]);
      const target=({assign:'tickets',visit:'tickets',reply:'tickets',fix:'repairs',receive:'repairs',audit:'events',check:'events',uncheck:'events',confirmSign:'events',cost:'events',close:'events',admit:'members'})[op];
      if(target){
        const old=row(target,id);
        entries.unshift(['对应记录',id+' · '+(old.name||old.note)]);
      }
      open('确认'+C.labels[op],dl(entries)+'<p class="error" id="error" role="alert"></p>',
        btn('返回修改','edit')+btn('确认提交','commit',{},'primary','tick'));
    }catch(err){$('error').textContent=err.message;$('error').scrollIntoView({block:'nearest'})}
  }
  function persist(next,force=false){
    if(storageOK||force){
      try{
        if(!force && localStorage.getItem(storageKey)!==raw){
          $('error').textContent='其他页面已更新数据，请刷新后重新操作，避免覆盖。';return false;
        }
        const value=JSON.stringify(next);
        localStorage.setItem(storageKey,value);raw=value;storageOK=true;badData=false;
      }catch(err){
        if(storageOK||badData){$('error').textContent='本地存储写入失败。请导出备份后检查浏览器权限或剩余空间。';return false}
      }
    }
    s=next;modal.close();return true;
  }
  function commit(){
    if(!staged||!persist(staged.next))return;
    const {op,id}=context, submitted=staged.data;
    if(page!=='home'){
      if(op==='member'||op==='admit')f={tab:'members'};
      else if(op==='club')f={};
      else if(['repair','fix','receive'].includes(op))f={tab:'repairs'};
      else if(op==='stock')f={tab:'moves'};
      else if(op==='item'||op==='show'||op==='event')f={};
      else if(op==='review')f={year:staged.data.year,club:staged.data.clubId};
      else if(op==='ticket'&&page==='shows'){staged=null;return go('tickets')}
      else if(f.status)delete f.status;
    }
    staged=null;render();
    if(['check','uncheck','confirmSign','cost','close','reschedule','transfer','changeAudit'].includes(op))details('events',id);
    if(['service','charge','rating'].includes(op))details('shows',submitted.showId);
    if(op==='stock'&&submitted.showId&&['shows','hq'].includes(page))details('shows',submitted.showId);
    if(op==='event'&&page==='home')go('events');
    if(op==='stock'&&page==='home')go('items',{tab:'moves'});
    if(op==='show'&&page==='home')go('shows');
    message(C.labels[op]+'已保存'+(storageOK?'':'（仅本次会话）'));
  }


  function rules(){
    open('分析口径与规则',sub('年度统计',`<p>活动按举办年，费用、签到随活动归属。核准预算含结项。现场参与按年内有效签到会员去重，除以当前在册数。跨社按不同会员关系分别计入。年评参与只取已结项场次，待复核与已取消均不计。预算执行率为支出除以核准预算。</p>`)+
      sub('反馈分类',`<p>按登记年统计，以人工确认的分类为准。建议分类取命中不同关键词最多的一类，同数按下列顺序，无命中归入其他。命中 ${C.urgent.join('、')} 的未结单提示优先核查。</p>`)+
      dl(Object.entries(C.rules).map(([k,v])=>[k,v.join('、')]))+
      sub('戏班与俱乐部评价',`<p>戏班评分为登记年内每条评价的艺术表现、现场互动和按约履演三项等权均分的平均值，满分 5 分。${reviewRule}</p><p>空分母按 0 计。所有分析均在本地按规则计算，无大模型调用，不理解语境、否定词或反讽，需人工复核。</p>`));
  }
  function help(){
    open('演示指南',info('场馆、人员、金额及业务记录均为合成示例。请仅输入演示信息。')+
      sub('戏楼运营','<p>在物资台账出库一件物资，选择对应借用单报修，在维修记录中验收归还。从演出管理分别登记服务和收费，记录会员评价与反馈。工单依次受理、处理、回访，未解决可继续处理。</p>')+
      sub('俱乐部运营','<p>新建俱乐部或选用已有俱乐部，申请入会并通过审核。申请当日活动并审核预算，选择在册会员签到、登记费用、结项。在年度评价中核对自动试算结果。</p>')+
      sub('总部看板','<p>按年度汇总，点击俱乐部下钻，点击反馈分类查看明细。导出记录可下载各类 CSV 或全部 JSON。数据只留在当前浏览器，重置前请自行导出。</p>'),
      btn('分析口径','rules')+btn('开始演示','dismiss',{},'primary'));
  }
  function archivePanel(){
    importDraft=null;
    const books=[C.key];
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(isCopy(key))books.push(key);
      }
    }catch{}
    const list=books.map(key=>`<div class="book"><div>${h(copyLabel(key))}</div>${key===storageKey?pill('当前'):actions(
      btn('打开','switch-book',{book:key},'mini'),isCopy(key)?btn('移除','remove-book',{book:key},'text'):'')}</div>`).join('');
    open('接手存档',`<p>选择本应用导出的「全部数据（JSON）」。仅使用模拟或获授权的脱敏数据。文件在本机校验，确认后会新建独立副本，原账保持不变。</p>
      <label class="field"><span>本机 JSON 文件</span><input id="archiveFile" type="file" accept=".json,application/json"></label>
      <div id="archivePreview" aria-live="polite"></div><p class="error" role="alert" id="error"></p>`+sub('本机账本',list),
      btn('关闭','dismiss')+btn('导出当前 JSON','export',{set:'all'},'line')+btn('打开独立副本','import-copy',{},'primary'));
    modal.querySelector('[data-action=import-copy]').disabled=true;
  }
  async function inspectFile(input){
    const file=input.files[0],preview=$('archivePreview'),submit=modal.querySelector('[data-action=import-copy]');
    importDraft=null;submit.disabled=true;
    $('error').textContent='';
    preview.textContent=file?'正在核对存档…':'';
    if(!file)return;
    try{
      const candidate=archive.parse(await file.text());
      if(input!==$('archiveFile')||file!==input.files[0])return;
      const {version,seq}=candidate;
      importDraft={version,seq,...Object.fromEntries(C.tables.map(k=>[k,candidate[k]]))};
      preview.innerHTML=hint('基本校验通过 · 请核对范围',
        dl([['场馆',candidate.items.length+' 类物资 · '+candidate.shows.length+' 场演出'],['俱乐部',candidate.clubs.length+' 个 · '+candidate.events.length+' 场活动'],
          ['记录',candidate.logs.length+' 条操作 · '+candidate.reviews.length+' 次年评'],['待办',C.pending(candidate).length+' 项']])+
        '校验覆盖单据关联和主要汇总。请人工确认来源，副本与原账各自保存。');
      submit.disabled=false;
    }catch(err){
      if(input!==$('archiveFile')||file!==input.files[0])return;
      preview.textContent='';
      $('error').textContent='未打开文件，当前记录未变。'+(err instanceof TypeError?'缺少必要记录，请重新导出。':err.message);
    }
  }
  function switchBook(key){
    if(key!==C.key&&!isCopy(key))return;
    try{
      if(localStorage.getItem(key)===null)throw Error('记录已被移除');
      sessionStorage.setItem(archive.activeKey,key);
      location.reload();
    }catch{
      const text='无法切换，请检查存档是否仍在本机、浏览器是否允许存储。';
      if($('error'))$('error').textContent=text;else message(text);
    }
  }
  function importBook(){
    if(!importDraft||!$('archiveFile'))return;
    try{
      const suffix=crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0');
      const key=archive.prefix+Date.now()+'-'+suffix;
      if(localStorage.getItem(key)!==null)throw Error('冲突');
      localStorage.setItem(key,JSON.stringify(importDraft));
      importDraft=null;
      switchBook(key);
    }catch{
      $('error').textContent='副本未写入，请检查本机剩余空间和浏览器存储权限。当前账本未被覆盖。';
    }
  }
  function removeBook(key,confirmed=false){
    if(!isCopy(key)||key===storageKey)return;
    if(!confirmed){
      open('移除接手副本',info(h(copyLabel(key)))+'<p>只移除这个副本。尚未导出的变更无法恢复。请先确认不再需要，或返回打开并导出。</p><p id="error" class="error" role="alert"></p>',
        btn('返回','archive')+btn('确认移除副本','remove-now',{book:key},'danger'));
      return;
    }
    try{localStorage.removeItem(key);archivePanel()}catch{$('error').textContent='无法移除该副本。'}
  }
  function exportPanel(set){
    const y=f.year||year();
    const datasets=globalThis.YLExport.data(s,y);
    const choices=[['all','全部数据（JSON）'],...Object.keys(datasets).map(k=>[k,`${k}（CSV · ${datasets[k].length-1} 条）`])];
    if(badData)choices.unshift(['original','原始数据（未解析）']);
    const defaults={items:'物资库存',shows:'演出记录',tickets:'反馈工单',clubs:'俱乐部',events:'活动台账',reviews:'年度评价',hq:'总部汇总'};
    open('导出记录',`<label class="field"><span>导出内容</span><select id="dataset">${options(choices,set||defaults[page]||'all')}</select></label>
      <p>总部汇总按 ${h(y)} 年导出全部俱乐部。其他类别包含本机该类所有记录，不受页面筛选影响。均含合成示例。</p><p class="error" id="error" role="alert"></p>`,
      btn('取消','dismiss')+btn('下载文件','save',{},'primary','download'));
  }
  function download(){
    const k=$('dataset').value,y=f.year||year();
    const csv=k!=='all' && k!=='original';
    const content=csv?globalThis.YLExport.csv(globalThis.YLExport.data(s,y)[k]):k==='original'?raw:JSON.stringify({说明:'永联文体 · 含合成示例数据',...s},null,2);
    const a=document.createElement('a');
    a.download='永联文体-合成演示-'+(k==='all'?'全部数据':k==='original'?'原始数据':k==='总部汇总'?y+'年'+k:k)+'-'+today()+(csv?'.csv':'.json');
    a.href=URL.createObjectURL(new Blob([content],{type:csv?'text/csv;charset=utf-8':'application/json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);modal.close();message('已请求下载，请查看浏览器下载记录');
  }
  document.addEventListener('click',event=>{
    const el=event.target.closest('[data-action]');
    if(!el)return;
    const {action,page:dest,op,type,id,key,value,set,...extra}=el.dataset;
    switch(action){
      case 'turnover':{
        const a=C.ledger(s,id);
        window.ylOpenTrial({stock:a.available+a.out+a.repair,out:a.out,repair:a.repair,events:'540-660/5,630-720/6',gap:0},
          '带入当前物资数量。在借按全天占用。使用时段、活动用量和整备时间为样例，请按场次改填。');
        break;
      }
      case 'go': go(dest,extra);break;
      case 'tab': f[key]=value;delete f.q;render();break;
      case 'menu': menu(!document.body.classList.contains('nav-open'));break;
      case 'op': form(op,id,extra.sign?{signId:extra.sign}:extra.source?{[op==='charge'?'serviceId':'sourceId']:extra.source}:{});break;
      case 'detail':details(type,id);break;
      case 'dismiss':modal.close();break;
      case 'edit':form(context.op,context.id,staged.data);break;
      case 'commit':commit();break;
      case 'help':help();break;
      case 'rules':rules();break;
      case 'archive':archivePanel();break;
      case 'switch-book':switchBook(extra.book);break;
      case 'import-copy':importBook();break;
      case 'remove-book':removeBook(extra.book);break;
      case 'remove-now':removeBook(extra.book,true);break;
      case 'export':exportPanel(set);break;
      case 'save':download();break;
      case 'reset':
        open('重置示例数据','<p>将清除「'+h(copyLabel(storageKey))+'」的全部修改，重新生成相对今天的合成数据。其他账本保留。此操作无法撤销。</p><p class="error" id="error" role="alert"></p>',
          btn('取消','dismiss')+btn('确认重置','reset-now',{},'danger'));break;
      case 'reset-now':
        if(persist(C.seed(),true)){go('home');message('示例数据已重置')}break;
    }
  });
  document.addEventListener('submit',event=>{
    event.preventDefault();
    if(event.target.id==='business')preview(event.target);
    if(event.target.id==='search'){f.q=event.target.elements.q.value.trim();render()}
  });
  document.addEventListener('change',event=>{
    if(event.target.id==='archiveFile'){inspectFile(event.target);return}
    const key=event.target.dataset.filter;
    if(key){f[key]=event.target.value;render()}
  });
  document.addEventListener('input',event=>{
    if(event.target.form?.id==='business'){
      $('error').textContent='';
      updateLive();
    } else if(event.target.type==='search'&&!event.target.value&&f.q){delete f.q;render()}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.open)menu(false)});
  render();


  window.ylHandoff("12 · 戏楼与俱乐部", (add) => {
    const next={fix:'按本批核实维修数量、费用与验收结论。',receive:'按验收单实收归库，未验收部分继续跟进。',audit:'核准预算后开放活动。',changeAudit:'复核目标年度余额和场地。已有支出保留原年账，人工核实。',admit:'核对会员资格与名额。',assign:'指派责任人。',reply:'记录处理意见并约定回访。',visit:'回访后决定办结或继续跟进。'}
    for(const item of C.pending(s)) {
      const club=['admit','audit','changeAudit'].includes(item.op)
      const e=s.events.find(x=>x.id===item.id)
      const ticket=s.tickets.find(x=>x.id===item.id)
      const r=s.repairs.find(x=>x.id===item.id)
      const detail=r?[item.title,item.sub,r.loanId||'可用库存',r.showId,...C.repairAccount(s,r).checks.filter(c=>c.left).map(c=>c.id+' 余 '+c.left)].filter(Boolean).join(' · '):
        e?.changeRequest?[item.sub,e.name,e.changeRequest.id,'原核准 '+yen(e.approved),'已支出 '+yen(C.used(s,e.id))].join(' · '):
        e?`${name('clubs',e.clubId)} · ${e.name} · ${e.cap} 人 · 申请 ${(e.budget/100).toFixed(2)} 元`:ticket?
        ['关联场次 '+(ticket.showId||'未指定'),ticket.category,ticket.sourceId,C.visitResult(C.lastVisit(ticket)),ticket.due?'跟进 '+ticket.due:''].filter(Boolean).join(' · '):item.op==='admit'?item.sub:item.title
      add(club?'第23行 · 俱乐部':'第22行 · 戏楼',item.id+' · '+item.kind,`${item.date} · ${detail}`,next[item.op],item.urgent?1:2)
    }
    for(const e of s.events.filter(e=>e.status==='已批准'&&!e.changeRequest)){
      const vouchers=s.costs.filter(c=>c.eventId===e.id).map(c=>c.id);
      const waiting=C.waitingSigns(e).length;
      add('第23行 · 活动执行',e.id+' · '+e.name,[club(e.clubId),C.scheduleLabel(e),'负责人 '+C.ownerOf(e),
        '签到 '+e.signs.length+'/'+e.cap,'待复核 '+waiting,'核准 '+yen(e.approved),'支出 '+yen(C.used(s,e.id)),
        '凭据 '+(vouchers.join('、')||'无'),e.changes?.at(-1)?.id].filter(Boolean).join(' · '),C.eventStep(s,e),e.date<=today()||waiting?2:3)
    }
    for(const show of s.shows.filter(x=>x.date<=C.localDay())) {
      const a=C.showAccount(s,show.id)
      const waiting=[...a.out,...a.repairing].map(x=>x.id)
      if(a.open.length||!a.ratings.length||waiting.length)
        add('第22行 · 演出',show.id+' · '+show.name,[C.scheduleLabel(show),a.services.length+' 条服务',chargeText(a),
          a.ratings.length+' 条评价','未结反馈 '+(a.open.map(t=>t.id).join('、')||'无'),'回访 '+a.visits.length+' 次',
          waiting.length?'物资未清 '+waiting.join('、'):''].filter(Boolean).join(' · '),
          [waiting.length?'核对借单和实收。':'',a.open.length?'跟进未结反馈。':'',!a.ratings.length?'核实场次是否结束，未评不记零分。':''].join(''))
    }
  })
})(globalThis.YLCulture,globalThis.YLUI);
