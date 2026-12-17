// 纯业务层。金额一律按分存储，日期使用本地日历日。
(function (root) {
  'use strict';
  const key = 'yl-culture:v1';
  const tables = ['items','moves','repairs','shows','services','charges','ratings','tickets','clubs','members','events','costs','reviews','logs'];
  const labels = {
    item:'新建物资', stock:'物资出入库', repair:'登记报修', fix:'维修验收', receive:'验收后归库',
    show:'登记演出', service:'现场服务', charge:'收费登记', rating:'戏班评价',
    ticket:'登记反馈', assign:'受理工单', reply:'提交处理结果', visit:'会员回访',
    club:'新建俱乐部', member:'申请入会', admit:'审核入会', event:'活动申请', audit:'预算审核',
    reschedule:'活动改期',changeAudit:'跨年复核',transfer:'交接负责人',
    check:'会员签到', uncheck:'取消签到', confirmSign:'复核到场', cost:'登记费用', close:'活动结项', review:'年度评价'
  };
  const rules = {
    '现场服务':['服务','座位','排队','引导','秩序','入场','检票','指引'],
    '设施设备':['灯','音响','话筒','空调','屏幕','设施','设备','漏水','椅'],
    '收费问题':['收费','退款','票价','金额','价格','小票','费用','发票'],
    '演出内容':['戏班','唱腔','节目','曲目','剧情','表演','演出','剧目']
  };
  const categories = [...Object.keys(rules),'其他'];
  const urgent = ['受伤','危险','安全隐患','漏电','摔倒','火灾','紧急'];
  function classify(value) {
    const text = String(value || '');
    const hits = Object.entries(rules).map(([category, words]) => ({
      category, words: words.filter(w => text.includes(w))
    })).sort((a,b) => b.words.length - a.words.length)[0];
    return {category:hits.words.length ? hits.category : '其他', words:hits.words, alerts:urgent.filter(w => text.includes(w))};
  }
  const pad = n => String(n).padStart(2,'0');
  function localDay(d=new Date()) {
    return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  }
  function shift(day,n) {
    const d = new Date(day+'T12:00:00');
    d.setDate(d.getDate()+n);
    return localDay(d);
  }
  function must(ok,msg) { if (!ok) throw new Error(msg); }
  function str(value,field='内容',max=200) {
    const s = String(value ?? '').trim();
    must(s && s.length<=max, '请填写'+field+'，最多 '+max+' 个字');
    return s;
  }
  function qty(v, max=99999) {
    must(/^[1-9]\d*$/.test(String(v)) && Number(v)<=max, '请输入 1 至 '+max+' 的正整数');
    return Number(v);
  }
  function money(v,allowZero=false) {
    const s = String(v ?? '').trim();
    must(/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(s),'金额需为非负数，最多 8 位整数、2 位小数');
    const [yuan,fen=''] = s.split('.');
    const cents = Number(yuan)*100 + Number(fen.padEnd(2,'0'));
    must(allowZero || cents>0,'金额必须大于零');
    return cents;
  }
  function day(v) {
    must(/^20\d\d-\d\d-\d\d$/.test(v) && shift(v,0)===v,'请填写 2000 至 2099 年内的有效日期');
    return v;
  }
  function time(v) {
    must(/^([01]\d|2[0-3]):[0-5]\d$/.test(v),'请填写有效的开始时间');
    return v;
  }
  function get(s,table,id) {
    const row = s[table].find(x=>x.id===id);
    must(row,'未找到对应记录，请重新选择');
    return row;
  }
  const sum = (rows,k) => rows.reduce((a,r)=>a+r[k],0);
  const used = (s,id) => sum(s.costs.filter(r=>r.eventId===id),'amount');
  const approved = e => ['已批准','已结项'].includes(e.status);
  const inYear = (rows,y) => rows.filter(r=>r.date.startsWith(String(y)));
  const active = (s,clubId) => s.members.filter(m=>m.status==='已入会' && (!clubId || m.clubId===clubId));
  const loans = (s,itemId) => s.moves.filter(m=>m.itemId===itemId && m.type==='出库' && m.remaining>0);
  // 在修包含已经验收、尚未实物入库的数量。原单数量始终不变。
  function repairAccount(s,r) {
    const returns=s.moves.filter(m=>m.type==='维修归还' && m.repairId===r.id);
    const checks=r.checks.map(c=>{
      const moves=returns.filter(m=>m.checkId===c.id);
      const left=(c.result==='通过'?c.qty:0)-sum(moves,'qty');
      return {...c,moves,left};
    });
    const accepted=sum(checks.filter(c=>c.result==='通过'),'qty');
    const returned=sum(returns,'qty');
    const waiting=accepted-returned, pending=r.qty-accepted, remaining=r.qty-returned;
    return {checks,accepted,returned,waiting,pending,remaining,cost:sum(checks,'cost'),
      status:!remaining?'已归还':!pending?'待归库':waiting||returned?'分批处理中':'维修中'};
  }
  const repairing = (s,itemId) => s.repairs.filter(r=>r.itemId===itemId && !r.fixed)
    .map(r=>({...r,originalQty:r.qty,qty:repairAccount(s,r).remaining}));
  function loanAccount(s,loan) {
    const moves=s.moves.filter(m=>m.loanId===loan.id);
    const returned=sum(moves.filter(m=>m.type==='归还'),'qty');
    const sent=sum(moves.filter(m=>m.type==='报修'),'qty');
    const repaired=sum(moves.filter(m=>m.type==='维修归还'),'qty');
    return {returned,sent,repaired,remaining:loan.qty-sent-returned,inRepair:sent-repaired,moves};
  }
  // 按记账顺序重放，日期相同或后补登记时也能核对每一步的余额。
  function ledger(s,itemId) {
    const records=[];
    let available=0,out=0,repair=0,incoming=0;
    for(const m of s.moves.filter(m=>m.itemId===itemId).reverse()){
      const n=qty(m.qty);
      switch(m.type){
        case '入库': incoming+=n;available+=n;break;
        case '出库': available-=n;out+=n;break;
        case '归还': out-=n;available+=n;break;
        case '报修': if(m.loanId)out-=n;else available-=n;repair+=n;break;
        case '维修归还': repair-=n;available+=n;break;
        default:throw new Error('库存流水类型异常');
      }
      must(Math.min(available,out,repair)>=0,'库存流水出现负数，请检查 '+m.id);
      records.push({move:m,available,out,repair});
    }
    return {incoming,available,out,repair,records:records.reverse()};
  }
  const ratingScore = r => (r.art+r.interact+r.punctual)/3;
  function visitResult(step){
    if(!step||step.action!==labels.visit)return '';
    if(step.result)return step.result;
    // 旧版未存结论字段，展示当时状态，避免补写未记录的结论。
    return '旧记录 · '+step.status;
  }
  const lastVisit=t=>t.history.findLast(x=>x.action===labels.visit);
  const showEntries=(s,showId)=>[...s.services,...s.charges].filter(x=>x.showId===showId);
  function showAccount(s,showId){
    const show=get(s,'shows',showId);
    const rows=table=>s[table].filter(x=>x.showId===showId);
    const services=rows('services'),charges=rows('charges'),tickets=rows('tickets'),ratings=rows('ratings');
    const open=tickets.filter(t=>t.status!=='已办结');
    const visits=tickets.flatMap(t=>t.history.filter(x=>x.action===labels.visit));
    const follow=open.filter(t=>lastVisit(t)?.status==='处理中');
    const loans=rows('moves').filter(m=>m.type==='出库'),repairs=rows('repairs');
    return {show,services,charges,amount:sum(charges,'amount'),tickets,open,visits,follow,ratings,
      score:ratings.length?ratings.reduce((n,r)=>n+ratingScore(r),0)/ratings.length:null,
      loans,repairs,out:loans.filter(m=>m.remaining>0),repairing:repairs.filter(r=>!r.fixed)};
  }
  function rated(s,showId,memberId){
    const code=get(s,'members',memberId).code;
    return s.ratings.some(r=>r.showId===showId && get(s,'members',r.memberId).code===code);
  }
  const waitingSigns=e=>e.waitingSigns||[];
  const signId=(e,x)=>x.id||e.id+'/'+x.memberId;
  const signHistory=e=>e.signHistory||e.signs.map(x=>({...x,id:signId(e,x),action:'签到',scheduled:e.date,legacy:true}));
  const ownerOf=e=>e.organizer||e.owner;
  function signAction(s,e,action,memberId,today,owner,note='',source=''){
    e.signHistory??=signHistory(e);
    const entry={id:'D'+String(++s.seq).padStart(4,'0'),action,date:today,scheduled:e.date,memberId,owner,note,source};
    e.signHistory.push(entry);
    return entry;
  }
  const scheduleOf=e=>({date:e.date,time:e.time,place:e.place});
  const scheduleLabel=e=>e.date+' '+e.time+' · '+e.place;
  function checkSchedule(s,p,id){
    const date=day(p.date),at=time(p.time),place=str(p.place,'活动地点',40);
    must(!s.events.some(e=>e.id!==id && e.date===date && e.time===at && e.place===place && e.status!=='已驳回'),'该时间地点已有活动申请，请调整安排');
    return {date,time:at,place};
  }
  function applySchedule(s,e,to,today,owner,note){
    e.signHistory??=signHistory(e);
    e.waitingSigns??=[];
    for(const x of e.signs){
      signAction(s,e,'改期待复核',x.memberId,today,owner,note,signId(e,x));
      e.waitingSigns.push(x);
    }
    e.signs=[];
    Object.assign(e,to);
  }
  function approveAmount(s,e,date,amount){
    const club=get(s,'clubs',e.clubId);
    const left=club.limit-stats(s,date.slice(0,4),club.id).budget;
    const n=money(amount,true);
    must(n<=e.budget,'核准金额不能高于申请金额');
    must(n<=left,'超出俱乐部年度余额，最多可批 '+(left/100).toFixed(2)+' 元');
    return n;
  }
  function eventStep(s,e,today=localDay()){
    const spent=used(s,e.id),waiting=waitingSigns(e).length;
    if(e.changeRequest)return spent?'原年已有支出，交总部人工核实':'等待总部核准新年度预算';
    if(waiting)return '复核改期前签到 '+waiting+' 人';
    if(e.date>today)return '等待活动当日签到';
    if(!e.signs.length)return '核实实际到场并签到';
    if(e.approved&&!spent)return '核对是否有支出，再确认结项';
    return '核对签到和支出，填写结项总结';
  }
  function stats(s,year,clubId='') {
    const events = inYear(s.events,year).filter(e=>!clubId || e.clubId===clubId);
    const pass = events.filter(approved);
    const members = active(s,clubId);
    const people = pass.flatMap(e=>e.signs.map(x=>x.memberId));
    const unique = new Set(people).size;
    const closed=pass.filter(e=>e.status==='已结项');
    const eligible=closed.flatMap(e=>e.signs.map(x=>x.memberId));
    const eligibleUnique=new Set(eligible).size;
    return {
      events, total:events.length, approved:pass.length, pending:events.filter(e=>e.status==='待审核').length,
      done:closed.length, members:members.length, waiting:pass.reduce((n,e)=>n+waitingSigns(e).length,0),
      budget:sum(pass,'approved'), spent:pass.reduce((a,e)=>a+used(s,e.id),0),
      attendance:people.length, unique, rate:members.length ? unique/members.length : 0,
      eligibleAttendance:eligible.length,eligibleUnique,eligibleRate:members.length?eligibleUnique/members.length:0
    };
  }
  // 计分依据随评价冻结，只引用模拟会员关系与凭据编号，不保存另一份姓名名单。
  function reviewBasis(s,year,clubId) {
    const roster=active(s,clubId).map(m=>m.id);
    const events=inYear(s.events,year).filter(e=>e.clubId===clubId&&approved(e)).map(e=>({
      id:e.id,date:e.date,name:e.name,status:e.status,auditDate:e.auditDate,auditor:e.auditor,approved:e.approved,
      spent:used(s,e.id),costs:s.costs.filter(c=>c.eventId===e.id).map(c=>c.id),
      attendance:e.signs.length,waiting:waitingSigns(e).length,closed:e.closed||'',
      signs:e.status==='已结项'?e.signs.map(x=>({id:signId(e,x),memberId:x.memberId})):[]
    }));
    return {roster,events};
  }
  function reviewStatus(s,r){
    if(!r?.basis)return r?'旧版快照':'未评价';
    const now=reviewBasis(s,r.year,r.clubId);
    return JSON.stringify(now)===JSON.stringify(r.basis)?'依据一致':'依据有变';
  }
  function evaluate(s,year,clubId,manual) {
    const data = stats(s,year,clubId);
    const completion = data.approved ? data.done / data.approved : 0;
    const score = Math.round(40*data.eligibleRate + 30*completion + 6*qty(manual,5));
    const {events,attendance:liveAttendance,unique:liveUnique,rate:liveRate,eligibleAttendance:attendance,eligibleUnique:unique,eligibleRate:rate,...rest}=data;
    const metrics={...rest,liveAttendance,liveUnique,liveRate,attendance,unique,rate};
    return {metrics,completion,score};
  }
  function analysis(s,year) {
    const rows = inYear(s.tickets,year);
    const groups = categories.map(category=>{
      const group=rows.filter(t=>t.category===category);
      return {category,count:group.length,open:group.filter(t=>t.status!=='已办结').length};
    }).sort((a,b)=>b.count-a.count);
    const ratings=inYear(s.ratings,year);
    const troupes = [...new Set(ratings.map(r=>get(s,'shows',r.showId).troupe))].map(troupe=>{
      const list=ratings.filter(r=>get(s,'shows',r.showId).troupe===troupe);
      return {troupe,count:list.length,score:list.reduce((a,r)=>a+ratingScore(r),0)/list.length};
    }).sort((a,b)=>b.score-a.score);
    return {groups,total:rows.length,closed:rows.filter(t=>t.status==='已办结').length,
      urgent:rows.filter(t=>t.status!=='已办结' && t.alerts.length).length,troupes};
  }
  function empty() {
    return {version:2,seq:0, ...Object.fromEntries(tables.map(k=>[k,[]]))};
  }
  function upgrade(s) {
    must(s && [1,2].includes(s.version) && Number.isSafeInteger(s.seq) && s.seq>=0 && tables.every(k=>Array.isArray(s[k])),'本地数据格式异常');
    if(s.version===2)return s;
    // 旧版只有整单归库。以真实存在的归库流水作旧验收依据，不制造第二笔库存流水。
    const next=JSON.parse(JSON.stringify(s));
    for(const r of next.repairs){
      r.checks=[];
      if(!r.fixed)continue;
      const m=next.moves.find(m=>m.type==='维修归还' && m.repairId===r.id);
      must(m && m.qty===r.qty,'旧维修单缺少归库凭据');
      m.checkId=m.id;
      if(r.loanId)m.loanId=r.loanId;
      r.checks.push({id:m.id,date:r.fixDate,owner:r.receiver,note:r.result,qty:r.qty,cost:r.cost,result:'通过',legacy:true});
    }
    next.version=2;
    return next;
  }
  function validateStock(s) {
    const ids=new Set();
    for(const m of s.moves){
      must(!ids.has(m.id),'库存流水编号重复');
      ids.add(m.id);
      get(s,'items',m.itemId);
      if(m.showId)get(s,'shows',m.showId);
      if(m.type==='出库'){
        const a=loanAccount(s,m);
        must(a.remaining===m.remaining && a.remaining>=0 && a.inRepair>=0,'出库单未还数异常 '+m.id);
      }
      if(m.loanId || m.type==='归还'){
        const loan=get(s,'moves',m.loanId);
        must(loan.type==='出库' && loan.itemId===m.itemId && loan.showId===m.showId &&
          ['归还','报修','维修归还'].includes(m.type),'出库单关联异常 '+m.id);
      }
      if(m.repairId || ['报修','维修归还'].includes(m.type)){
        const r=get(s,'repairs',m.repairId);
        must(r.itemId===m.itemId && r.loanId===m.loanId && r.showId===m.showId &&
          (m.type==='报修' || (m.type==='维修归还' && r.checks.some(c=>c.id===m.checkId && c.result==='通过'))),'维修流水关联异常 '+m.id);
      }
    }
    for(const r of s.repairs){
      const sent=s.moves.filter(m=>m.repairId===r.id && m.type==='报修');
      must(sent.length===1 && sent[0].qty===r.qty && Array.isArray(r.checks),'报修单据异常 '+r.id);
      let pending=r.qty;
      for(const c of r.checks){
        must(c.id && !ids.has('check:'+c.id) && ['通过','返修'].includes(c.result) &&
          Number.isSafeInteger(c.cost) && c.cost>=0 && qty(c.qty)<=pending,'验收记录异常 '+r.id);
        ids.add('check:'+c.id);
        if(c.result==='通过')pending-=c.qty;
      }
      const a=repairAccount(s,r);
      must(a.checks.every(c=>c.left>=0) && r.fixed===(a.remaining===0) && a.cost===(r.cost??0),'验收与归库不符 '+r.id);
    }
    for(const i of s.items) {
      const a=ledger(s,i.id);
      must(i.available===a.available && a.out===sum(loans(s,i.id),'remaining') && a.repair===sum(repairing(s,i.id),'qty') &&
        a.incoming===i.available+a.out+a.repair,'库存账实不平，请检查流水');
    }
  }
  function validate(state) {
    const s=upgrade(state);
    validateStock(s);
    for(const e of s.events) {
      const signs=[...e.signs,...waitingSigns(e)];
      must(used(s,e.id)<=e.approved && e.approved<=e.budget && new Set(signs.map(x=>x.memberId)).size===signs.length &&
        e.signs.length<=e.cap && (!signs.length||approved(e)) && (e.status!=='已结项'||(e.signs.length>0&&!waitingSigns(e).length)),'活动记录异常，请检查费用或签到');
      for(const x of signs){
        const m=get(s,'members',x.memberId);
        must(m.status==='已入会' && m.clubId===e.clubId,'签到会员不属于本俱乐部');
      }
      must(e.signs.every(x=>x.date>=e.date),'签到日期早于活动，请核对改期记录');
    }
    return s;
  }
  // 只向副本写入。调用方可预览同一次提交，失败不会污染原记录。
  function transact(s,op,p={},today=localDay()) {
    day(today);
    const next=upgrade(JSON.parse(JSON.stringify(s)));
    const row = apply(next,op,p,today);
    validate(next);
    return {next,row};
  }
  function apply(s,op,p,today) {
    must(Object.hasOwn(labels,op),'未知操作');
    const add = (table,prefix,fields) => {
      const row={id:prefix+String(++s.seq).padStart(4,'0'),date:today,...fields};
      s[table].unshift(row);
      return row;
    };
    const name=()=>str(p.name,'名称',40);
    const owner=()=>str(p.owner,'经办人',24);
    const note=()=>str(p.note,'说明');
    const person=()=>{
      const m=get(s,'members',p.memberId);
      must(m.status==='已入会','请先完成入会审核');
      return m;
    };
    let row;
    switch(op) {
      case 'item': {
        must(!s.items.some(i=>i.name===name()),'物资名称已存在，请在原记录入库');
        row=add('items','W',{name:name(),unit:str(p.unit,'单位',6),loc:str(p.loc,'存放位置',36),available:0});
        break;
      }
      case 'stock':
      case 'repair': {
        const item=get(s,'items',p.itemId), n=qty(p.qty);
        const type=op==='repair'?'报修':p.type;
        must(op==='repair' || ['入库','出库','归还'].includes(type),'请选择出入库类型');
        const fromLoan=type==='归还' || (op==='repair' && p.loanId);
        const fields={type,itemId:item.id,qty:n,owner:owner(),note:note()};
        if(fromLoan){
          const loan=get(s,'moves',p.loanId);
          must(loan.itemId===item.id && loan.type==='出库' && n<=loan.remaining,'数量超过该笔出库的未还数，或出库单不匹配');
          loan.remaining-=n;
          fields.loanId=loan.id;
          if(loan.showId)fields.showId=loan.showId;
        } else if(type!=='入库'){
          must(n<=item.available,'可用库存不足，当前仅有 '+item.available+' '+item.unit);
          if(p.showId)fields.showId=get(s,'shows',p.showId).id;
          item.available-=n;
        }
        if(['入库','归还'].includes(type)) item.available+=n;
        if(type==='出库') fields.remaining=n;
        if(type==='报修'){
          row=add('repairs','X',{...fields,fixed:false,checks:[]});
          fields.repairId=row.id;
        }
        const movement=add('moves','L',fields);
        if(!row) row=movement;
        break;
      }
      case 'fix':
      case 'receive': {
        row=get(s,'repairs',p.id);
        must(!row.fixed,'该笔维修已归还');
        const account=repairAccount(s,row);
        let check,n;
        if(op==='fix'){
          const mode=p.mode??'验收并归库';
          must(['验收并归库','验收待归库','退回返修'].includes(mode),'请选择验收结论');
          must(account.pending>0,'已完成验收，请按验收单归库');
          n=qty(p.qty??account.pending);
          must(n<=account.pending,'超过待验收数量，最多可验收 '+account.pending);
          check={id:'V'+String(++s.seq).padStart(4,'0'),date:today,qty:n,owner:owner(),note:note(),
            cost:mode==='退回返修'?0:money(p.amount,true),result:mode==='退回返修'?'返修':'通过'};
          row.checks.push(check);
          row.cost=account.cost+check.cost;
          if(mode!=='验收并归库')break;
        }else{
          check=account.checks.find(c=>c.id===p.checkId && c.left>0);
          must(check,'未找到待归库验收单，或该批已归还');
          n=qty(p.qty);
          must(n<=check.left,'超过该批待归库数量，最多可归库 '+check.left);
        }
        get(s,'items',row.itemId).available+=n;
        add('moves','L',{type:'维修归还',repairId:row.id,itemId:row.itemId,checkId:check.id,
          ...(row.loanId?{loanId:row.loanId}:{}),...(row.showId?{showId:row.showId}:{}),
          qty:n,owner:owner(),note:note()});
        if(n===account.remaining)Object.assign(row,{fixed:true,fixDate:today,result:note(),receiver:owner()});
        break;
      }
      case 'show': {
        const date=day(p.date), at=time(p.time), place=str(p.place,'演出地点',40);
        must(!s.shows.some(v=>v.date===date && v.time===at && v.place===place),'该时间地点已有演出');
        row=add('shows','Y',{name:name(),troupe:str(p.troupe,'戏班名称',40),date,time:at,place});
        break;
      }
      case 'service':
      case 'charge':
      case 'rating': {
        const show=get(s,'shows',p.showId);
        const showId=show.id;
        if(op==='service') row=add('services','F',{showId,name:name(),owner:owner(),note:note()});
        if(op==='charge'){
          const price=money(p.price), n=qty(p.qty);
          if(p.serviceId)must(get(s,'services',p.serviceId).showId===showId,'收费项目关联的服务不属于本场');
          row=add('charges','S',{showId,name:name(),owner:owner(),price,qty:n,amount:price*n,serviceId:p.serviceId||''});
        }
        if(op==='rating'){
          must(today>=show.date,'演出当日及之后才能评价');
          const memberId=person().id;
          must(!rated(s,showId,memberId),'该会员已评价本场演出，跨俱乐部只计一次');
          row=add('ratings','P',{showId,memberId,art:qty(p.art,5),interact:qty(p.interact,5),punctual:qty(p.punctual,5),note:note()});
        }
        break;
      }
      case 'ticket': {
        const showId=p.showId ? get(s,'shows',p.showId).id : '';
        if(p.sourceId)must(showId&&showEntries(s,showId).some(x=>x.id===p.sourceId),'反馈关联的服务或收费不属于本场');
        const detail=note(), result=classify(detail);
        const category=p.category||result.category;
        must(categories.includes(category),'请选择反馈分类');
        row=add('tickets','G',{showId,sourceId:p.sourceId||'',memberId:person().id,note:detail,category,alerts:result.alerts,
          status:'待受理',history:[]});
        break;
      }
      case 'assign':
      case 'reply':
      case 'visit': {
        row=get(s,'tickets',p.id);
        const prev={assign:'待受理',reply:'处理中',visit:'待回访'}[op];
        must(row.status===prev,'工单状态已变化，请刷新后再操作');
        if(op==='assign') row.owner=owner();
        if(op==='visit') must(['已解决','需跟进'].includes(p.result),'请选择回访结果');
        row.status=op==='assign'?'处理中':op==='reply'?'待回访':p.result==='已解决'?'已办结':'处理中';
        const due=p.due&&row.status!=='已办结'?day(p.due):'';
        must(!due||due>=today,'下次跟进日不能早于本次操作');
        row.due=due;
        row.history.push({date:today,action:labels[op],owner:owner(),note:note(),status:row.status,due,
          ...(op==='visit'?{result:p.result}:{})});
        break;
      }
      case 'club':
        must(!s.clubs.some(c=>c.name===name()),'已有同名俱乐部');
        row=add('clubs','C',{name:name(),leader:owner(),limit:money(p.limit,true)});
        break;
      case 'member': {
        const clubId=get(s,'clubs',p.clubId).id;
        const code=str(p.code,'会员编号',16).toUpperCase();
        must(/^[A-Z0-9-]{2,16}$/.test(code),'会员编号请用 2 至 16 位字母、数字或短横线');
        must(!s.members.some(m=>m.clubId===clubId && m.code===code && m.status!=='已驳回'),'该编号已在本俱乐部申请或入会');
        must(!s.members.some(m=>m.code===code && m.name!==name() && m.status!=='已驳回'),'该编号对应其他姓名，请核对');
        row=add('members','H',{clubId,name:name(),code,status:'待审核'});
        break;
      }
      case 'admit':
      case 'audit': {
        row=get(s,op==='admit'?'members':'events',p.id);
        must(row.status==='待审核','该申请已处理');
        must(['通过','驳回'].includes(p.result),'请选择审核结论');
        const ok=p.result==='通过';
        if(op==='audit' && ok)row.approved=approveAmount(s,row,row.date,p.amount);
        Object.assign(row,{status:ok?(op==='admit'?'已入会':'已批准'):'已驳回',auditor:owner(),auditDate:today,reason:note()});
        break;
      }
      case 'event': {
        const clubId=get(s,'clubs',p.clubId).id;
        row=add('events','A',{clubId,name:name(),...checkSchedule(s,p),cap:qty(p.cap),budget:money(p.budget,true),
          note:note(),owner:owner(),status:'待审核',approved:0,signs:[],applied:today});
        break;
      }
      case 'reschedule':
      case 'transfer':
      case 'changeAudit': {
        const e=get(s,'events',p.id);
        must(['待审核','已批准'].includes(e.status),'仅可调整待审核或已批准且未结项的活动');
        const change={id:'B'+String(++s.seq).padStart(4,'0'),date:today,action:labels[op],owner:owner(),note:note(),
          from:scheduleOf(e),organizer:ownerOf(e),approved:e.approved,spent:used(s,e.id),attendance:e.signs.length};
        if(op==='transfer'){
          change.successor=str(p.successor,'接手人',24);
          must(change.successor!==ownerOf(e),'接手人与当前负责人相同');
          e.organizer=change.successor;
        }else if(op==='reschedule'){
          must(!e.changeRequest,'已有待复核的跨年申请，请先处理');
          const to=checkSchedule(s,p,e.id);
          must(scheduleLabel(to)!==scheduleLabel(e),'请修改日期、时间或地点');
          change.to=to;
          if(approved(e)&&e.date.slice(0,4)!==to.date.slice(0,4)){
            // 先保留原安排、原年额度和凭据。新年度只在复核通过时占用。
            change.action='申请跨年';
            e.changeRequest={id:change.id,date:today,owner:change.owner,note:change.note,to};
          }else applySchedule(s,e,to,today,change.owner,change.note);
        }else{
          const request=e.changeRequest;
          must(request&&e.status==='已批准'&&(!p.requestId||p.requestId===request.id),'跨年申请已处理或已变化');
          must(['通过','驳回'].includes(p.result),'请选择复核结论');
          Object.assign(change,{requestId:request.id,to:request.to,result:p.result,originalAudit:{
            date:e.auditDate,owner:e.auditor,note:e.reason,approved:e.approved}});
          if(p.result==='通过'){
            must(!change.spent,'原年已有支出，请保留原年账并人工核实，不能自动跨年');
            const to=checkSchedule(s,request.to,e.id);
            change.newAmount=approveAmount(s,e,to.date,p.amount);
            applySchedule(s,e,to,today,change.owner,change.note);
            Object.assign(e,{approved:change.newAmount,auditDate:today,auditor:change.owner,reason:change.note});
          }
          delete e.changeRequest;
        }
        (e.changes??=[]).push(change);
        row=e;
        break;
      }
      case 'check':
      case 'uncheck':
      case 'confirmSign':
      case 'cost':
      case 'close': {
        const e=get(s,'events',p.id);
        must(e.status==='已批准','仅已批准且未结项的活动可执行此操作');
        must(!e.changeRequest || op==='uncheck','跨年申请待复核，请先处理改期再执行活动');
        row=e;
        if(op==='uncheck'||op==='confirmSign'){
          const find=x=>p.signId?signId(e,x)===p.signId:x.memberId===p.memberId;
          const list=waitingSigns(e).some(find)?waitingSigns(e):e.signs;
          const x=list.find(find);
          must(x && (!p.memberId||p.memberId===x.memberId),'签到不存在或已处理，请核对最新名单');
          if(op==='confirmSign'){
            must(list!==e.signs,'该签到已生效，请勿重复复核');
            must(today>=e.date,'活动当天及以后才能复核到场');
            must(e.signs.length<e.cap,'签到人数已达到活动上限');
          }
          const entry=signAction(s,e,labels[op],x.memberId,today,owner(),note(),signId(e,x));
          list.splice(list.indexOf(x),1);
          if(op==='confirmSign')e.signs.push({id:entry.id,memberId:x.memberId,date:today,owner:entry.owner});
        } else if(op==='check'){
          must(today>=e.date,'活动当天及以后才能签到');
          const m=person();
          must(m.clubId===e.clubId,'仅限本俱乐部已入会的会员签到');
          must(!e.signs.some(x=>x.memberId===m.id),'该会员已签到，请勿重复');
          must(!waitingSigns(e).some(x=>x.memberId===m.id),'该会员改期前已签到，请先复核到场或取消签到');
          must(e.signs.length<e.cap,'签到人数已达到活动上限');
          const entry=signAction(s,e,'签到',m.id,today,p.owner?owner():ownerOf(e));
          e.signs.push({id:entry.id,date:today,memberId:m.id,owner:entry.owner});
        } else if(op==='cost'){
          const amount=money(p.amount), left=e.approved-used(s,e.id);
          must(amount<=left,'费用超过核准余额，剩余 '+(left/100).toFixed(2)+' 元');
          row=add('costs','Z',{eventId:e.id,name:name(),amount,owner:owner(),note:note()});
        } else {
          must(!waitingSigns(e).length,'改期前签到尚未逐人复核，请先确认到场或取消签到');
          must(today>=e.date && e.signs.length>0,'活动开始且至少一人签到后才能结项');
          Object.assign(e,{status:'已结项',summary:note(),closer:owner(),closed:today,
            settlement:{signs:e.signs.map(x=>signId(e,x)),costs:s.costs.filter(c=>c.eventId===e.id).map(c=>c.id),spent:used(s,e.id),approved:e.approved}});
        }
        break;
      }
      case 'review': {
        const clubId=get(s,'clubs',p.clubId).id, year=String(p.year);
        must(/^20\d\d$/.test(year) && year<=today.slice(0,4),'年度需在 2000 年至本年之间');
        const data=evaluate(s,year,clubId,p.manual);
        must(data.metrics.done>0,'当年至少一项活动结项后才能评价');
        row=add('reviews','N',{clubId,year,manual:Number(p.manual),owner:owner(),note:note(),...data,basis:reviewBasis(s,year,clubId)});
        break;
      }
    }
    s.logs.unshift({date:today,action:labels[op],target:row.id,owner:p.owner || (op==='check'?ownerOf(row):''),state:row.status || ''});
    return row;
  }
  function seed(today=localDay()) {
    const s=empty(), d=n=>shift(today,n);
    const run=(op,p,n=0)=>apply(s,op,p,d(n));
    const clubs=['水乡戏曲社','春晖羽毛球俱乐部','永联摄影社','青禾舞蹈队'].map((name,i)=>
      run('club',{name,owner:['沈清','张远','周湘','曹宁'][i],limit:[25000,18000,12000,15000][i]},-90));
    const people=['叶小禾','陈晓川','袁星','柳明','顾江','吴秋','苏云','许墨','顾圆','李晴','夏迎','丁舟','程春','董庆','何欢','苗青','许嘉','韩夏','周好','杨晓'];
    function join(i,j,admit=true){
      const m=run('member',{clubId:clubs[i].id,name:people[j],code:'YL'+(101+j)},admit?-84:0);
      if(admit) run('admit',{id:m.id,result:'通过',owner:'陈岚',note:'申请信息完整'},-83);
      return m.id;
    }
    const ms=clubs.map((_,i)=>[0,1,2,3].map(j=>join(i,i*4+j)));
    join(2,16,false);join(0,17,false);
    const items=[['无线手持话筒','支','戏楼音控室',12],['越剧水袖服','套','后台服装间',28],['折叠座椅','把','东侧仓库',120],['便携音箱','台','戏楼音控室',6],['舞台面光灯','盏','灯光间',18],['羽毛球拍','副','文体中心',24]];
    items.forEach(([name,unit,loc,n],i)=>{
      const itemId=run('item',{name,unit,loc},-48).id;
      run('stock',{itemId,type:'入库',qty:n,owner:'王晴',note:'盘点建账'},-48);
      if(i<3) run('stock',{itemId,type:'出库',qty:[4,8,20][i],owner:'沈清',note:'戏曲社排练借用'},-3);
      if(i===0 || i===4) run('repair',{itemId,qty:1,note:i===0?'话筒间歇断音，排查接收器':'亮度异常，送检灯组',owner:'陆斌'},-2);
    });
    const shows=['梁祝·十八相送','沙家浜·智斗','珍珠塔','牡丹亭·游园','天仙配','红楼梦·选段'].map((name,i)=>{
      const n=[-16,-8,-4,0,2,6][i];
      const showId=run('show',{name,troupe:['江南越剧团','春华京剧社','水袖锡剧团','江南昆曲社','新禾黄梅剧团','江南越剧团'][i],place:'永联戏楼',date:d(n),time:i%2?'19:00':'14:00'},-24).id;
      if(n<=0){
        run('service',{showId,name:'入场引导',owner:'陶然',note:'安排志愿者协助老人就座，保留无障碍通道。'},n);
        run('charge',{showId,name:'茶座服务费',price:10,qty:[72,56,84,62][i],owner:'苏瑾'},n);
        run('rating',{showId,memberId:ms[0][i],art:[5,4,5,5][i],interact:4,punctual:5,note:['身段优美，期待下场。','节奏紧凑，互动可以再多些。','乡音亲切，长辈喜欢。','唱腔细腻，昆曲韵味足。'][i]},n);
      }
      return showId;
    });
    ['引导有序，希望增加指引牌','节目很好，建议增加传统曲目','茶座收费小票不清楚','西侧音响偶尔有杂音','后排座位引导不够清晰','东区话筒声音偏小'].forEach((note,i)=>{
      const n=[-15,-7,-4,-3,-1,0][i];
      const id=run('ticket',{note,memberId:ms[i%4][0],showId:shows[[0,1,2,2,2,3][i]]},n).id;
      if(i<5)run('assign',{id,owner:'陶然',note:'已联系值班人员核实'},n);
      if(i<4)run('reply',{id,owner:'陶然',note:['入口已加指引牌','已交戏班编排','补开明细小票','现场已调试，安排复听'][i]},n);
      if(i<3)run('visit',{id,owner:'陶然',note:'会员确认已解决',result:'已解决'},n+1);
    });
    ['戏曲身段体验课','双打交流赛','水乡光影采风','民族舞展演','越剧唱腔研习','羽毛球友谊赛','冬日古镇摄影采风','广场舞交流展演'].forEach((name,i)=>{
      const j=i%4, c=clubs[j], n=[-34,-21,-10,-6,0,1,3,5][i], budget=[1200,2600,1100,3600,1800,2200,1600,3200][i];
      const id=run('event',{clubId:c.id,name,date:d(n),time:['14:30','09:00','08:30','16:00'][j],
        place:['文体中心排练厅','永联体育馆','水乡街区','文化广场'][j],budget,cap:20,owner:c.leader,
        note:['讲师课酬及资料印刷','场地租用、用球与饮水','交通及作品冲印','服装租赁和音响保障'][j]},Math.min(-1,n-7)).id;
      if(i<6)run('audit',{id,owner:'陈岚',note:'同意按计划执行',amount:budget,result:'通过'},Math.min(-1,n-6));
      if(i<5){
        ms[j].slice(0,[3,4,2,3,1][i]).forEach(memberId=>run('check',{id,memberId},n));
        run('cost',{id,name:['课程费','场地费','交通费','服装租赁'][j],amount:Math.floor(budget*0.75),owner:c.leader,note:'合成票据 '+id},n);
        if(i<4)run('close',{id,owner:c.leader,note:'活动按计划完成，参与反馈良好'},n);
      }
    });
    run('review',{year:d(-10).slice(0,4),clubId:clubs[2].id,manual:4,owner:'陈岚',note:'鼓励更多新会员参加采风。'},-1);
    return validate(s);
  }
  function pending(s,today=localDay()){
    return [
      ...s.events.filter(e=>e.changeRequest).map(e=>({kind:used(s,e.id)?'原年支出核实':'跨年复核',title:e.name,sub:get(s,'clubs',e.clubId).name+' · '+e.date+' → '+e.changeRequest.to.date,op:'changeAudit',id:e.id,date:e.changeRequest.date,urgent:!!used(s,e.id)})),
      ...s.events.filter(e=>e.status==='待审核').map(e=>({kind:'预算审核',title:e.name,sub:get(s,'clubs',e.clubId).name,op:'audit',id:e.id,date:e.applied})),
      ...s.tickets.filter(t=>t.status!=='已办结').map(t=>({kind:t.status,title:t.note,
        sub:[t.id,t.showId,t.category,t.due?'跟进 '+t.due:''].filter(Boolean).join(' · '),
        op:({'待受理':'assign','处理中':'reply','待回访':'visit'})[t.status],id:t.id,date:t.date,
        urgent:!!t.alerts.length||!!(t.due&&t.due<=today)})),
      ...s.repairs.filter(r=>!r.fixed).map(r=>{
        const a=repairAccount(s,r),i=get(s,'items',r.itemId);
        return {kind:a.waiting?'待归库':'维修验收',title:i.name+' · '+r.id,
          sub:'待验收 '+a.pending+' · 待归库 '+a.waiting+' '+i.unit,op:a.waiting?'receive':'fix',id:r.id,date:r.date};
      }),
      ...s.members.filter(m=>m.status==='待审核').map(m=>({kind:'入会审核',title:m.name+' 申请入会',sub:get(s,'clubs',m.clubId).name,op:'admit',id:m.id,date:m.date}))
    ].sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent));
  }
  root.YLCulture={key,tables,labels,rules,categories,urgent,classify,localDay,shift,qty,money,get,sum,used,approved,inYear,
    active,loans,repairing,repairAccount,loanAccount,ledger,ratingScore,stats,evaluate,reviewBasis,reviewStatus,
    showAccount,lastVisit,visitResult,showEntries,rated,ownerOf,signId,signHistory,waitingSigns,scheduleLabel,eventStep,analysis,empty,validate,transact,seed,pending};
})(globalThis);
