(function(C,U){

  'use strict';
  const {esc:h,icon,logo,money:yen,pct,attrs,btn,pill,table,pair,actions,panel,options,select,metrics}=U;
  const $=id=>document.getElementById(id);
  const modal=$('dialog');
  const pages={
    home:['运营总览','home'],items:['物资台账','box'],shows:['演出管理','stage'],tickets:['反馈工单','chat'],
    clubs:['俱乐部与会员','people'],events:['活动与经费','calendar'],reviews:['年度评价','award'],hq:['总部看板','chart']
  };
  let s,raw,storageOK=true,badData=false,timer;
  try {
    raw=localStorage.getItem(C.key);
    s=raw?C.validate(JSON.parse(raw)):C.seed();
    if(!raw){raw=JSON.stringify(s);localStorage.setItem(C.key,raw)}
  } catch(err) {
    storageOK=false;badData=!!raw && !s;
    s=C.seed();
  }
  let page='home', f={}, context=null, staged=null;
  const today=()=>C.localDay(), year=()=>today().slice(0,4);
  const row=(type,id)=>C.get(s,type,id);
  const name=(type,id)=>id ? row(type,id).name : '未关联';
  const who=id=>name('members',id);
  const club=id=>name('clubs',id);
  const related=(type,id)=>s[type].filter(r=>r.showId===id);
  const clubList=()=>s.clubs.map(c=>[c.id,c.name]);
  const yearList=()=>[...new Set([year(),...['events','shows','tickets','ratings','charges','reviews'].flatMap(k=>s[k].map(r=>r.year||r.date.slice(0,4)))])].sort().reverse();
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
      <button class="line" data-action="export" aria-label="导出记录">${icon('download')}<span>导出记录</span></button></div>`;
    const views={home,items,shows,tickets,clubs,events,reviews,hq};
    $('main').innerHTML=(!storageOK?info(badData?'原数据格式异常，已保护原件。当前为临时示例，可导出原件或手动重置。':'浏览器未开放本地存储，数据仅保留至关闭或刷新，请及时导出。'):'')+views[page]();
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
    const group=t=>['audit','admit'].includes(t.op)?'audit':t.op==='fix'?'fix':'tickets';
    const filtered=list.filter(t=>!f.todo||f.todo==='all'||group(t)===f.todo);
    const pending=filtered.map(t=>{
      const [ic,color,action]=({audit:['money','gold','审核'],admit:['people','blue','审核'],fix:['repair','purple','归还'],reply:['chat','teal','处理'],assign:['chat','teal','受理'],visit:['chat','teal','回访']})[t.op];
      return `<div class="todo"><span class="badge ${color}">${icon(ic,20)}</span><div class="grow">${pair(t.title,t.sub+' · '+t.date.slice(5).replace('-','/'))}</div>${pill(t.urgent?'优先跟进':t.kind,t.urgent?'red':color)}${oper(t.op,t.id,action,'mini')}</div>`;
    }).join('');
    const agenda=[...s.events.filter(C.approved).filter(e=>e.status!=='已结项').map(e=>({...e,type:'events'})),...s.shows.map(e=>({...e,type:'shows'}))].filter(e=>e.date>=date).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    const events=agenda.slice(0,6).map(e=>`<button class="slot" data-action="detail" data-type="${e.type}" data-id="${e.id}">
      <span class="when ${date===e.date?'now':''}">${e.date===date?'今天':e.date.slice(5).replace('-','/')}<small>${e.time}</small></span>
      <span class="stem ${e.type}"></span><span class="grow">${pair(e.name,e.place)}</span>${pill(e.type==='shows'?'演出':'活动',e.type==='shows'?'gold':'')}</button>`).join('');
    const monthly=k=>s[k].filter(r=>r.date.startsWith(date.slice(0,7)));
    const n=C.sum(s.items,'available'),inFix=C.sum(s.repairs.filter(r=>!r.fixed),'qty');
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
  function items(){
    const tab=f.tab||'list';
    const head=toolbar(filters(search('物资名或单号')),actions(oper('item','','新建物资','line','plus'),oper('repair','','报修','line','repair'),oper('stock','','物资出入库','primary','swap')));
    const tabsBar=tabs('tab',[['list','物资库存'],['moves','出入库流水'],['repairs','维修记录'],['loans','在借明细']],tab);
    let body;
    if(tab==='list')body=table(['物资 / 编号','存放位置','可用','在借','维修中','操作'],s.items.filter(i=>matches(i.id,i.name,i.loc)).map(i=>{
      const fix=C.sum(C.repairing(s,i.id),'qty'),out=C.sum(C.loans(s,i.id),'remaining');
      return [pair(i.name,i.id),h(i.loc),`<b>${i.available}</b> ${h(i.unit)}`,out,fix?pill(fix,'gold'):0,
        actions(oper('stock',i.id,'出入库'),oper('repair',i.id,'报修'),detail('items',i.id,'明细'))];
    }),noResults);
    if(tab==='repairs')body=table(['物资 / 报修单','报修日期','故障说明','数量','状态','费用','操作'],s.repairs.filter(r=>matches(r.id,name('items',r.itemId))).map(r=>[
      pair(name('items',r.itemId),r.id),pair(r.date,r.owner),h(r.note),r.qty,pill(r.fixed?'已归还':'维修中'),r.fixed?yen(r.cost):'—',
      actions(!r.fixed?oper('fix',r.id):'',detail('repairs',r.id))
    ]),noResults);
    if(tab==='loans'||tab==='moves')body=table(['物资 / 流水号','日期','业务','数量','经办人','说明','关联单 / 操作'],
      s.moves.filter(m=>(tab!=='loans'||m.remaining>0)&&matches(m.id,name('items',m.itemId),m.loanId,m.repairId)).map(m=>[
        pair(name('items',m.itemId),m.id),m.date,pill(m.type,['报修','出库'].includes(m.type)?'gold':''),m.qty,h(m.owner),h(m.note),
        m.remaining>0?oper('stock',m.id,'归还 ('+m.remaining+')'):(m.repairId?detail('repairs',m.repairId,m.repairId):m.loanId||'—')
      ]),noResults);
    return head+panel(tabsBar,body);
  }
  function shows(){
    const list=s.shows.filter(r=>sameYear(r)&&matches(r.name,r.troupe,r.place,r.id)).sort((a,b)=>b.date.localeCompare(a.date));
    return toolbar(filters(search('剧目、地点或戏班'),allYear()),actions(oper('ticket','','登记反馈','line','chat'),primary('show')))+
      panel('演出场次',table(['剧目 / 戏班','时间 / 地点','现场服务','已收费用','戏班评分','操作'],list.map(r=>{
        const ratings=related('ratings',r.id);
        return [pair(r.name,r.troupe),pair(r.date+' '+r.time,r.place),related('services',r.id).length+' 条',yen(C.sum(related('charges',r.id),'amount')),
          ratings.length?pill('★ '+(ratings.reduce((t,x)=>t+C.ratingScore(x),0)/ratings.length).toFixed(1),'gold'):'待评价',
          actions(detail('shows',r.id,'详情'),oper('service',r.id,'服务'),oper('charge',r.id,'收费'),oper('rating',r.id,'评价'),oper('ticket',r.id,'反馈'))];
      }),noResults),`<span class="muted">${list.length} 场</span>`);
  }
  function tickets(){
    const list=s.tickets.filter(t=>sameYear(t)&&(!f.category||t.category===f.category)&&(!f.status||t.status===f.status)&&matches(t.id,t.note,who(t.memberId),t.owner));
    return toolbar(filters(search('工单、内容或会员'),allYear(),select('category',[['','全部分类'],...C.categories],f.category,'分类'),
      select('status',[['','全部状态'],'待受理','处理中','待回访','已办结'],f.status,'状态')),primary('ticket'))+
      panel('会员反馈',table(['反馈内容 / 工单','会员 / 演出','分类','负责人','状态','操作'],list.map(t=>{
        const op=({'待受理':'assign','处理中':'reply','待回访':'visit'})[t.status];
        return [pair(t.note,t.id+' · '+t.date),pair(who(t.memberId),name('shows',t.showId)),h(t.category)+(t.alerts.length?pill('优先','red'):''),h(t.owner||'未分配'),pill(t.status),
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
  function eventTable(list){
    return table(['活动 / 俱乐部','开始时间','申请 / 核准','已支出','签到 / 上限','状态','操作'],list.map(e=>[
      pair(e.name,club(e.clubId)),pair(e.date,e.time+' '+e.place),pair(yen(e.budget),C.approved(e)?yen(e.approved):e.status==='已驳回'?'未核准':'待核准'),
      yen(C.used(s,e.id)),e.signs.length+' / '+e.cap,pill(e.status),actions(detail('events',e.id,'详情'),
        e.status==='待审核'?oper('audit',e.id,'审核'):e.status==='已批准'?actions(oper('check',e.id,'签到'),oper('cost',e.id,'费用'),oper('close',e.id,'结项')):e.status==='已驳回'?oper('event',e.id,'重新申请'):'')
    ]),noResults);
  }
  function events(){
    const list=s.events.filter(e=>sameYear(e)&&sameClub(e)&&(!f.status||e.status===f.status)&&matches(e.name,e.place,e.owner,e.id));
    return toolbar(filters(search('活动名、地点或单号'),allYear(),clubFilter(),select('status',[['','全部状态'],'待审核','已批准','已结项','已驳回'],f.status,'审核状态')),
      primary('event','申请活动',f.club||''))+panel('活动台账',eventTable(list),`<span class="muted">${list.length} 条记录</span>`);
  }
  const reviewRule='会员参与率 × 40 分 + 已批准活动结项率 × 30 分 + 人工评分（1–5 星）× 6 分，四舍五入取整。分母为零按 0 计。';
  function reviews(){
    const y=f.year||year();
    return toolbar(filters(yearFilter(),clubFilter()),primary('review','新增评价',f.club||''))+
      panel('年度评价概览',table(['俱乐部','参与会员 / 在册','结项 / 批准','支出 / 核准','最新评价','操作'],s.clubs.filter(c=>!f.club||c.id===f.club).map(c=>{
        const d=C.stats(s,y,c.id), r=s.reviews.find(r=>r.year===y&&r.clubId===c.id);
        return [h(c.name),d.unique+' / '+d.members,d.done+' / '+d.approved, yen(d.spent)+' / '+yen(d.budget),r?pill(r.score+' 分'):'暂无',
          actions(oper('review',c.id,'评价'),jump('hq','下钻',{club:c.id,year:y}))];
      })))+hint('计分规则',reviewRule+' 仅已产生结项的俱乐部可评价。上表展示实时数据，历次评价保留当时快照。')+
      panel('评价记录',table(['俱乐部','评价日','参与率','结项率','人工评分','综合分','评语 / 评价人'],
      s.reviews.filter(r=>sameClub(r)&&r.year===y).map(r=>[h(club(r.clubId)),r.date,pct(r.metrics.rate),pct(r.completion),r.manual+' 星',pill(r.score+' 分'),pair(r.note,r.owner)])));
  }
  function hq(){
    const y=f.year||year(), d=C.stats(s,y,f.club), a=C.analysis(s,y);
    const selected=f.club&&row('clubs',f.club), charges=C.inYear(s.charges,y);
    const bar=toolbar(filters(yearFilter(),clubFilter()),actions(btn('分析口径','rules',{},'line','help'),btn('导出年度汇总','export',{set:'总部汇总'},'primary','download')));
    const group=selected?panel(h(selected.name)+' · 活动明细',eventTable(d.events),jump('hq','返回全部俱乐部',{year:y})):
      panel('俱乐部运营汇总',table(['俱乐部','申请 / 待审','结项 / 批准','签到人次','会员参与率','核准预算','执行费用','年评','操作'],s.clubs.map(c=>{
        const r=C.stats(s,y,c.id);
        const review=s.reviews.find(v=>v.clubId===c.id&&v.year===y);
        return [h(c.name),r.total+' / '+r.pending,r.done+' / '+r.approved,r.attendance,pct(r.rate),yen(r.budget),yen(r.spent),review?jump('reviews',review.score+' 分',{year:y,club:c.id}):'—',jump('hq','下钻',{year:y,club:c.id})];
      })));
    const groups=a.groups.map(g=>`<button class="barrow" data-action="go" data-page="tickets" data-year="${y}" data-category="${g.category}">
      <span>${g.category}</span><span class="track"><i style="width:${pct(a.total?g.count/a.total:0)}"></i></span><b>${g.count}</b><span>${g.open} 未结</span>${icon('right',14)}</button>`).join('');
    const top=a.groups[0], backlog=Math.max(...a.groups.map(g=>g.open));
    const focus=a.groups.filter(g=>g.open===backlog).map(g=>g.category).join('、');
    const suggestion=backlog?'建议先核查'+focus+'（每类 '+backlog+' 单未结）。':'所有反馈均已办结。';
    return bar+metrics([
      ['calendar','活动申请',d.total+' 场','待审核 '+d.pending+' 场','teal'],
      ['people','累计签到',d.attendance+' 人次','会员参与率 '+pct(d.rate),'blue'],
      ['money','核准预算',yen(d.budget),'已支出 '+yen(d.spent),'gold'],
      ['chart','预算执行率',pct(d.budget?d.spent/d.budget:0),'结项 '+d.done+' 场','purple']
    ])+group+`<div class="subhead"><h2>全场馆 · 戏楼与反馈</h2><span>按登记年份统计，覆盖全部俱乐部</span></div><div class="columns equal">`+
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
    return dl([['会员',who(t.memberId)],['关联演出',name('shows',t.showId)],['反馈',t.note],['分类',t.category],['当前状态',t.status],['受理人',t.owner]])+
      (t.alerts.length?info('建议优先核查，命中“'+h(t.alerts.join('、'))+'”'):'')+
      (t.history.length?sub('跟进记录',table(['日期','操作 / 经办','结果','状态'],t.history.map(x=>[x.date,pair(x.action,x.owner),h(x.note),pill(x.status)]))):'');
  }
  function details(type,id){
    const r=row(type,id);
    let title=r.name||r.id,body='',foot='';
    if(type==='items'){
      body=dl([['存放位置',r.loc],['可用库存',r.available+' '+r.unit]])+sub('库存流水',table(['日期','类型','数量','经办人','说明'],
        s.moves.filter(m=>m.itemId===id).map(m=>[m.date,m.type,m.qty,h(m.owner),h(m.note)])));
      foot=actions(oper('repair',id,'报修','line'),oper('stock',id,'物资出入库','primary'));
    }
    if(type==='repairs'){
      title='维修单 '+id;body=dl([['物资',name('items',r.itemId)],['数量',r.qty],['来源',r.loanId||'可用库存'],['报修人',r.owner],['报修日期',r.date],['故障',r.note],
        ['状态',r.fixed?'已归还':'维修中'],...(r.fixed?[['归还日期',r.fixDate],['验收人',r.receiver],['费用',yen(r.cost)],['维修结果',r.result]]:[])]);
      if(!r.fixed)foot=oper('fix',id,'维修归还','primary');
    }
    if(type==='shows'){
      body=dl([['戏班',r.troupe],['场次',r.date+' '+r.time+' '+r.place]])+
        sub('现场服务',table(['日期','服务','经办人','记录'],related('services',id).map(x=>[x.date,h(x.name),h(x.owner),h(x.note)])))+
        sub('收费明细 · '+yen(C.sum(related('charges',id),'amount')),table(['日期','收费项目','单价 × 数量','金额','经办人'],related('charges',id).map(x=>[x.date,h(x.name),yen(x.price)+' × '+x.qty,yen(x.amount),h(x.owner)])))+
        sub('戏班评价',table(['会员','艺术 / 互动 / 履约','均分','评价'],related('ratings',id).map(x=>[h(who(x.memberId)),[x.art,x.interact,x.punctual].join(' / '),C.ratingScore(x).toFixed(2),h(x.note)])))+
        sub('会员反馈',table(['会员','反馈','状态','操作'],related('tickets',id).map(t=>[h(who(t.memberId)),h(t.note),pill(t.status),detail('tickets',t.id,'跟踪')])));
      foot=actions(...['service','charge','rating','ticket'].map(k=>oper(k,id,C.labels[k],'line')));
    }
    if(type==='tickets'){
      title='工单 '+id;body=ticketHistory(r);
      const op=({'待受理':'assign','处理中':'reply','待回访':'visit'})[r.status];
      if(op)foot=oper(op,id,C.labels[op],'primary');
    }
    if(type==='members'){
      body=dl([['俱乐部',club(r.clubId)],['会员编号',r.code],['状态',r.status],['审核人',r.auditor],['审核日',r.auditDate],['审核意见',r.reason]])+
        sub('参加活动',table(['活动','日期','操作'],s.events.filter(e=>e.signs.some(x=>x.memberId===id)).map(e=>[h(e.name),e.date,detail('events',e.id)])));
    }
    if(type==='events'){
      body=dl([['俱乐部',club(r.clubId)],['状态',r.status],['活动安排',r.date+' '+r.time+' '+r.place],['申请人',r.owner],['活动与预算说明',r.note],
        ['申请金额',yen(r.budget)],['核准金额',C.approved(r)?yen(r.approved):'—'],['审核人',r.auditor],['审核意见',r.reason],['已执行费用',yen(C.used(s,id))],
        ...(r.summary?[['结项记录',r.closed+' '+r.closer+' · '+r.summary]]:[])])+
        sub('签到名单 · '+r.signs.length+' / '+r.cap,table(['会员','编号','签到日'],r.signs.map(x=>[h(who(x.memberId)),h(row('members',x.memberId).code),x.date])))+
        sub('执行费用',table(['日期','项目','金额','经办','凭证说明'],s.costs.filter(x=>x.eventId===id).map(x=>[x.date,h(x.name),yen(x.amount),h(x.owner),h(x.note)])));
      foot=r.status==='已批准'?actions(...['check','cost','close'].map(k=>oper(k,id,C.labels[k],'line'))):r.status==='待审核'?oper('audit',id,'审核预算','primary'):r.status==='已驳回'?oper('event',id,'重新申请','primary'):'';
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
      const itemId=loan?loan.itemId:id;
      fields=pick('itemId','物资',s.items.map(i=>[i.id,i.name+' · 可用 '+i.available+' '+i.unit]),itemId,true)+
        (op==='stock'?pick('type','操作类型',['入库','出库','归还'],loan?'归还':'入库'):'')+count()+
        pick('loanId',op==='repair'?'报修来源':'对应出库单',[],null,true,true)+owner(op==='repair'?'报修人':'经办人 / 借用人')+
        note(op==='repair'?'故障描述':'用途 / 摘要',op==='repair'?'请描述故障及送修安排':'请记录来源、去向或归还情况');
    }
    if(op==='fix'){
      const r=row('repairs',id);
      before=dl([['物资',name('items',r.itemId)+' × '+r.qty],['故障',r.note]]);
      fields=amount('维修费用（元）','amount','0')+owner('验收人')+note('维修及验收结果','验收通过后将整单归还至可用库存');
    }
    if(op==='show')fields=text('name','剧目名称','例：牡丹亭')+text('troupe','戏班名称')+schedule()+text('place','演出地点','','永联戏楼',true);
    if(['service','charge','rating','ticket'].includes(op)){
      const list=[...s.shows].sort((a,b)=>b.date.localeCompare(a.date)).map(e=>[e.id,e.name+' · '+e.date+' '+e.time]);
      if(op==='ticket')list.unshift(['','不关联演出']);
      fields=pick('showId','关联演出',list,id,true,op==='ticket');
      if(op==='service')fields+=text('name','服务项目','例：入场引导')+owner()+note('服务记录','记录现场情况及处理过程');
      if(op==='charge')fields+=text('name','收费项目','例：茶座服务费')+owner('收费人')+amount('单价（元）','price')+count();
      if(op==='rating')fields+=memberPick()+star('art','艺术表现')+star('interact','现场互动')+star('punctual','按约履演')+note('评价内容');
      if(op==='ticket')fields+=memberPick()+note('反馈内容','输入后会按关键词建议分类，可人工调整')+pick('category','反馈分类',[['','采用规则建议'],...C.categories],'',true,true);
    }
    if(['assign','reply','visit'].includes(op)){
      const t=row('tickets',id);
      before=ticketHistory(t);
      fields=owner(op==='assign'?'指派负责人':op==='reply'?'处理人':'回访人',t.owner)+(op==='visit'?pick('result','回访结论',['已解决','需跟进']):'')+
        note(({assign:'跟进安排',reply:'处理结果',visit:'回访记录'})[op],op==='visit'?'选择需跟进后工单将转回处理中':'');
    }
    if(op==='club')fields=text('name','俱乐部名称','','',true)+owner('负责人')+amount('年度经费额度（元）','limit');
    if(op==='member')fields=clubPick()+text('name','申请人姓名')+text('code','会员编号','例：YL208');
    if(op==='admit'){
      const m=row('members',id);
      fields=summary(m.name+' · '+m.code,club(m.clubId)+' 入会申请')+result()+owner('审核人')+note('审核意见');
    }
    if(op==='event'){
      const e=s.events.find(e=>e.id===id)||{};
      fields=clubPick(e.clubId||id)+text('name','活动名称','例：戏曲体验课',e.name)+owner('申请人',e.owner)+
        schedule(e)+text('place','活动地点','',e.place)+count('人数上限','cap',e.cap||20)+
        amount('申请预算（元）','budget',e.budget===undefined?'':e.budget/100)+note('活动与预算说明','活动内容、各项费用及用途，零预算也可申请',e.note);
    }
    if(['audit','check','cost','close'].includes(op)){
      const e=row('events',id), c=row('clubs',e.clubId);
      before=dl([['活动',e.name+' · '+c.name],['安排',e.date+' '+e.time+' '+e.place],
        ...(op==='audit'?[['申请人',e.owner],['说明',e.note],['申请预算',yen(e.budget)],['本年度可核准余额',yen(c.limit-C.stats(s,e.date.slice(0,4),c.id).budget)]]:
        [['签到',e.signs.length+' / '+e.cap],['支出 / 核准',yen(C.used(s,id))+' / '+yen(e.approved)]])]);
      if(op==='audit')fields=result()+amount('核准金额（元）','amount',e.budget/100)+owner('审核人')+note('审核意见');
      if(op==='check'){
        const list=C.active(s,e.clubId).filter(m=>!e.signs.some(x=>x.memberId===m.id));
        if(e.date>today())block='活动尚未开始，活动当天起可签到。';
        else if(e.signs.length>=e.cap)block='签到人数已达上限。';
        else if(!list.length)block='没有尚未签到的在册会员，请检查入会审核记录。';
        fields=memberPick(list);
      }
      if(op==='cost')fields=text('name','费用项目','例：场地租用')+amount('执行金额（元）')+owner()+note('凭证号 / 说明','输入模拟凭证编号及用途');
      if(op==='close')fields=owner('结项人')+note('执行总结','确认结项后，将锁定签到及执行费用');
    }
    if(op==='review')fields=clubPick()+input('year','评价年度','',f.year||year(),'number',`min="2000" max="${year()}"`)+star('manual','人工评分')+owner('评价人')+note('评价意见');
    open(title,before+(block?info(block):`<form id="business" class="formgrid">${fields}<div class="full" id="live"></div><div class="error full" id="error" role="alert"></div></form>`),
      btn(block?'关闭':'取消','dismiss')+(block?'':'<button class="primary" form="business" type="submit">核对信息'+icon('right',15)+'</button>'));
    if(!block) updateLive(draft.loanId||id);
  }
  function updateLive(loanId){
    const form=$('business'), data=Object.fromEntries(new FormData(form)), {op,id}=context;
    const show=(key,visible)=>{
      const field=form.querySelector('[data-field="'+key+'"]');
      field.hidden=!visible;field.querySelector('select,input').disabled=!visible;
    };
    let body='';
    if(op==='repair'||op==='stock'){
      const select=form.elements.loanId;
      const list=C.loans(s,data.itemId).map(m=>[m.id,m.id+' · '+m.owner+' · 未还 '+m.remaining+' · '+m.date]);
      if(op==='repair')list.unshift(['','从可用库存报修']);
      const visible=op==='repair'||data.type==='归还';
      select.innerHTML=options(list,loanId||data.loanId);
      show('loanId',visible);
      if(visible&&!list.length)body=info('此物资没有未归还的出库单，请选择其他物资。');
      if(op==='repair')body+=info('可从库存或未归还的出库单报修。维修验收后直接归入可用库存。');
    }
    if(op==='ticket'){
      const c=C.classify(data.note);
      body=hint('关键词建议 · '+c.category,(c.words.length?'命中 '+c.words.join('、'):'未命中分类词')+(c.alerts.length?'。优先核查 '+c.alerts.join('、'):'')+'。规则仅供参考，请人工核实。');
    }
    if(op==='review'&&data.clubId){
      const r=C.evaluate(s,data.year,data.clubId,data.manual);
      body=hint('试算 '+r.score+' 分','参与率 '+pct(r.metrics.rate)+'，结项率 '+pct(r.completion)+'。'+reviewRule);
    }
    if(op==='audit')show('amount',data.result==='通过');
    if(op==='charge'){
      try{body=info('本次收费合计 '+yen(C.money(data.price)*C.qty(data.qty))+'，仅登记，不发起支付。')}catch{body=info('仅登记收费，不发起支付。')}
    }
    if(op==='cost'||op==='close'){
      const e=row('events',id);
      body=info(op==='cost'?'当前剩余可用预算 '+yen(e.approved-C.used(s,id)):'结项后无法继续签到和登记支出。');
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
      if(r.status)entries.push(['操作后状态',r.status]);
      if(op==='ticket')entries.push(['最终分类',r.category]);
      if(op==='review')entries.push(['综合分',r.score]);
      if(op==='charge')entries.push(['合计',yen(r.amount)]);
      if(op==='cost')entries.push(['登记后余额',yen(row('events',id).approved-C.used(next,id))]);
      if(op==='rating')entries.push(['平均分',C.ratingScore(r).toFixed(2)]);
      const target=({assign:'tickets',visit:'tickets',reply:'tickets',fix:'repairs',audit:'events',check:'events',cost:'events',close:'events',admit:'members'})[op];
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
        if(!force && localStorage.getItem(C.key)!==raw){
          $('error').textContent='其他页面已更新数据，请刷新后重新操作，避免覆盖。';return false;
        }
        const value=JSON.stringify(next);
        localStorage.setItem(C.key,value);raw=value;storageOK=true;badData=false;
      }catch(err){
        if(storageOK||badData){$('error').textContent='本地存储写入失败。请导出备份后检查浏览器权限或剩余空间。';return false}
      }
    }
    s=next;modal.close();return true;
  }
  function commit(){
    if(!staged||!persist(staged.next))return;
    const {op,id}=context;
    if(page!=='home'){
      if(op==='member'||op==='admit')f={tab:'members'};
      else if(op==='club')f={};
      else if(op==='repair'||op==='fix')f={tab:'repairs'};
      else if(op==='stock')f={tab:'moves'};
      else if(op==='item'||op==='show'||op==='event')f={};
      else if(op==='review')f={year:staged.data.year};
      else if(op==='ticket'&&page==='shows')return go('tickets');
      else if(f.status)delete f.status;
    }
    staged=null;render();
    if(['check','cost','close'].includes(op))details('events',id);
    if(['service','charge','rating'].includes(op))details('shows',id);
    if(op==='event'&&page==='home')go('events');
    if(op==='stock'&&page==='home')go('items',{tab:'moves'});
    if(op==='show'&&page==='home')go('shows');
    message(C.labels[op]+'已保存'+(storageOK?'':'（仅本次会话）'));
  }


  function rules(){
    open('分析口径与规则',sub('年度统计',`<p>活动按举办年，费用、签到随活动归属。核准预算含已结项活动。会员按俱乐部在册人次统计，同一人在不同俱乐部分别计入。参与率为年内签到过的会员数除以当前在册数。预算执行率为执行费用除以核准预算。</p>`)+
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
      case 'go': go(dest,extra);break;
      case 'tab': f[key]=value;delete f.q;render();break;
      case 'menu': menu(!document.body.classList.contains('nav-open'));break;
      case 'op': form(op,id);break;
      case 'detail':details(type,id);break;
      case 'dismiss':modal.close();break;
      case 'edit':form(context.op,context.id,staged.data);break;
      case 'commit':commit();break;
      case 'help':help();break;
      case 'rules':rules();break;
      case 'export':exportPanel(set);break;
      case 'save':download();break;
      case 'reset':
        open('重置示例数据','<p>将清除本应用在当前浏览器保存的全部修改，重新生成相对今天的合成数据。此操作无法撤销。</p><p class="error" id="error" role="alert"></p>',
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

})(globalThis.YLCulture,globalThis.YLUI);
