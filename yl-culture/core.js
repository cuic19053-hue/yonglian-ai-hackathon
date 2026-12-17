// 纯业务层。金额一律按分存储，日期使用本地日历日。
(function (root) {
  'use strict';
  const key = 'yl-culture:v1';
  const tables = ['items','moves','repairs','shows','services','charges','ratings','tickets','clubs','members','events','costs','reviews','logs'];
  const labels = {
    item:'新建物资', stock:'物资出入库', repair:'登记报修', fix:'维修归还',
    show:'登记演出', service:'现场服务', charge:'收费登记', rating:'戏班评价',
    ticket:'登记反馈', assign:'受理工单', reply:'提交处理结果', visit:'会员回访',
    club:'新建俱乐部', member:'申请入会', admit:'审核入会', event:'活动申请', audit:'预算审核',
    check:'会员签到', cost:'登记费用', close:'活动结项', review:'年度评价'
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
  const repairing = (s,itemId) => s.repairs.filter(r=>r.itemId===itemId && !r.fixed);
  const ratingScore = r => (r.art+r.interact+r.punctual)/3;
  function stats(s,year,clubId='') {
    const events = inYear(s.events,year).filter(e=>!clubId || e.clubId===clubId);
    const pass = events.filter(approved);
    const members = active(s,clubId);
    const people = pass.flatMap(e=>e.signs.map(x=>x.memberId));
    const unique = new Set(people).size;
    return {
      events, total:events.length, approved:pass.length, pending:events.filter(e=>e.status==='待审核').length,
      done:pass.filter(e=>e.status==='已结项').length, members:members.length,
      budget:sum(pass,'approved'), spent:pass.reduce((a,e)=>a+used(s,e.id),0),
      attendance:people.length, unique, rate:members.length ? unique/members.length : 0
    };
  }
  function evaluate(s,year,clubId,manual) {
    const data = stats(s,year,clubId);
    const completion = data.approved ? data.done / data.approved : 0;
    const score = Math.round(40*data.rate + 30*completion + 6*qty(manual,5));
    const {events,...metrics} = data;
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
    return {version:1,seq:0, ...Object.fromEntries(tables.map(k=>[k,[]]))};
  }
  function validate(s) {
    must(s && s.version===1 && Number.isSafeInteger(s.seq) && tables.every(k=>Array.isArray(s[k])),'本地数据格式异常');
    for(const i of s.items) {
      const incoming = sum(s.moves.filter(m=>m.type==='入库' && m.itemId===i.id),'qty');
      must(i.available>=0 && incoming===i.available + sum(loans(s,i.id),'remaining') + sum(repairing(s,i.id),'qty'),'库存账实不平，请检查流水');
    }
    for(const e of s.events) {
      must(used(s,e.id)<=e.approved && e.approved<=e.budget && new Set(e.signs.map(x=>x.memberId)).size===e.signs.length,'活动记录异常，请检查费用或签到');
    }
    return s;
  }
  // 只向副本写入。调用方可预览同一次提交，失败不会污染原记录。
  function transact(s,op,p={},today=localDay()) {
    day(today);
    const next=JSON.parse(JSON.stringify(s));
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
        } else if(type!=='入库'){
          must(n<=item.available,'可用库存不足，当前仅有 '+item.available+' '+item.unit);
          item.available-=n;
        }
        if(['入库','归还'].includes(type)) item.available+=n;
        if(type==='出库') fields.remaining=n;
        if(type==='报修'){
          row=add('repairs','X',{...fields,fixed:false});
          fields.repairId=row.id;
        }
        const movement=add('moves','L',fields);
        if(!row) row=movement;
        break;
      }
      case 'fix': {
        row=get(s,'repairs',p.id);
        must(!row.fixed,'该笔维修已归还');
        Object.assign(row,{fixed:true,fixDate:today,cost:money(p.amount,true),result:note(),receiver:owner()});
        get(s,'items',row.itemId).available+=row.qty;
        add('moves','L',{type:'维修归还',repairId:row.id,itemId:row.itemId,qty:row.qty,owner:owner(),note:note()});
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
          row=add('charges','S',{showId,name:name(),owner:owner(),price,qty:n,amount:price*n});
        }
        if(op==='rating'){
          must(today>=show.date,'演出当日及之后才能评价');
          const memberId=person().id;
          const code=get(s,'members',memberId).code;
          must(!s.ratings.some(r=>r.showId===showId && get(s,'members',r.memberId).code===code),'该会员已评价本场演出');
          row=add('ratings','P',{showId,memberId,art:qty(p.art,5),interact:qty(p.interact,5),punctual:qty(p.punctual,5),note:note()});
        }
        break;
      }
      case 'ticket': {
        const showId=p.showId ? get(s,'shows',p.showId).id : '';
        const detail=note(), result=classify(detail);
        const category=p.category||result.category;
        must(categories.includes(category),'请选择反馈分类');
        row=add('tickets','G',{showId,memberId:person().id,note:detail,category,alerts:result.alerts,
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
        row.history.push({date:today,action:labels[op],owner:owner(),note:note(),status:row.status});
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
        if(op==='audit' && ok){
          const club=get(s,'clubs',row.clubId);
          const left=club.limit-stats(s,row.date.slice(0,4),club.id).budget;
          const n=money(p.amount,true);
          must(n<=row.budget,'核准金额不能高于申请金额');
          must(n<=left,'超出俱乐部年度余额，最多可批 '+(left/100).toFixed(2)+' 元');
          row.approved=n;
        }
        Object.assign(row,{status:ok?(op==='admit'?'已入会':'已批准'):'已驳回',auditor:owner(),auditDate:today,reason:note()});
        break;
      }
      case 'event': {
        const clubId=get(s,'clubs',p.clubId).id;
        const date=day(p.date), at=time(p.time), place=str(p.place,'活动地点',40);
        must(!s.events.some(e=>e.date===date && e.time===at && e.place===place && e.status!=='已驳回'),'该时间地点已有活动申请，请调整安排');
        row=add('events','A',{clubId,name:name(),date,time:at,place,cap:qty(p.cap),budget:money(p.budget,true),
          note:note(),owner:owner(),status:'待审核',approved:0,signs:[],applied:today});
        break;
      }
      case 'check':
      case 'cost':
      case 'close': {
        const e=get(s,'events',p.id);
        must(e.status==='已批准','仅已批准且未结项的活动可执行此操作');
        row=e;
        if(op==='check'){
          must(today>=e.date,'活动当天及以后才能签到');
          const m=person();
          must(m.clubId===e.clubId,'仅限本俱乐部已入会的会员签到');
          must(!e.signs.some(x=>x.memberId===m.id),'该会员已签到，请勿重复');
          must(e.signs.length<e.cap,'签到人数已达到活动上限');
          e.signs.push({date:today,memberId:m.id});
        } else if(op==='cost'){
          const amount=money(p.amount), left=e.approved-used(s,e.id);
          must(amount<=left,'费用超过核准余额，剩余 '+(left/100).toFixed(2)+' 元');
          row=add('costs','Z',{eventId:e.id,name:name(),amount,owner:owner(),note:note()});
        } else {
          must(today>=e.date && e.signs.length>0,'活动开始且至少一人签到后才能结项');
          Object.assign(e,{status:'已结项',summary:note(),closer:owner(),closed:today});
        }
        break;
      }
      case 'review': {
        const clubId=get(s,'clubs',p.clubId).id, year=String(p.year);
        must(/^20\d\d$/.test(year) && year<=today.slice(0,4),'年度需在 2000 年至本年之间');
        const data=evaluate(s,year,clubId,p.manual);
        must(data.metrics.done>0,'当年至少一项活动结项后才能评价');
        row=add('reviews','N',{clubId,year,manual:Number(p.manual),owner:owner(),note:note(),...data});
        break;
      }
    }
    s.logs.unshift({date:today,action:labels[op],target:row.id,owner:p.owner || '',state:row.status || ''});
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
  function pending(s){
    return [
      ...s.events.filter(e=>e.status==='待审核').map(e=>({kind:'预算审核',title:e.name,sub:get(s,'clubs',e.clubId).name,op:'audit',id:e.id,date:e.applied})),
      ...s.tickets.filter(t=>t.status!=='已办结').map(t=>({kind:t.status,title:t.note,sub:t.category,op:({'待受理':'assign','处理中':'reply','待回访':'visit'})[t.status],id:t.id,date:t.date,urgent:!!t.alerts.length})),
      ...s.repairs.filter(r=>!r.fixed).map(r=>({kind:'维修归还',title:get(s,'items',r.itemId).name,sub:r.note,op:'fix',id:r.id,date:r.date})),
      ...s.members.filter(m=>m.status==='待审核').map(m=>({kind:'入会审核',title:m.name+' 申请入会',sub:get(s,'clubs',m.clubId).name,op:'admit',id:m.id,date:m.date}))
    ].sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent));
  }
  root.YLCulture={key,tables,labels,rules,categories,urgent,classify,localDay,shift,qty,money,get,sum,used,approved,inYear,
    active,loans,repairing,ratingScore,stats,evaluate,analysis,empty,validate,transact,seed,pending};
})(globalThis);
