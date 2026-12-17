/* Shared by the file:// app and node --test. All quantities are in catalog units. */
(() => {
  'use strict'
  const day = '2026-12-15'
  const topics = [
    [12, '酒店', '客房物耗预领、退回与盘点\n布草送洗、回收与客耗汇总\n客房计件工资与完成房量',
      '系统逐项登记成本较高，现以纸质记录和月底差异盘点为主。\n布草清洗和客耗品主要按纸质或表格汇总，数量及去向需人工核对。\n阿姨下班前登记实际完成房号，排房数不能直接等同完成数。'],
    [13, '酒店', '送货入库、纸质领料与库存', '送货单逐项录入、领料单再转电子表格，品名多时工作量集中。'],
    [14, '酒店', '多岗位手写报菜与汇总审核\n贵重食材入库与去向核查',
      '约六个岗位分别手写报菜，由一人汇总录入、另一人审核后交采购。\n需结合入库、菜品组成、包厢或营收销售数据，人工逐表抽查。']
  ]
  const catalog = [
    ['牙具套装','套',360,'牙具|牙刷套装'],['矿泉水','瓶',480,'纯净水|瓶装水'],
    ['一次性拖鞋','双',210,'拖鞋|客用拖鞋'],['洗发水','瓶',186,'洗发液|洗发露'],
    ['沐浴露','瓶',154,'沐浴液'],['卷纸','卷',200,'卫生纸|卷筒纸'],
    ['鲜鲍鱼','只',12,'鲍鱼|大连鲍鱼|鲜鲍'],['东星斑','千克',3.5,'红东星斑'],
    ['海参','条',8,'辽参'],['上海青','千克',12,'青菜|小青菜'],
    ['西红柿','千克',5,'番茄'],['鸡蛋','枚',70,'鸡子'],['五花肉','千克',6,'猪五花'],
    ['面粉','千克',12,'小麦粉'],['小葱','千克',1.5,'香葱|葱'],['黄瓜','千克',4,'青瓜'],
    ['大米','千克',32,'粳米'],['牛里脊','千克',7,'牛柳'],['生姜','千克',2.5,'姜'],
    ['大虾','千克',3,'鲜虾|基围虾']
  ].map(([name, unit, start, alias], i) => ({name, unit, start, alias:alias.split('|'),i}))
  const goods = catalog.slice(0,6), valuable = catalog.slice(6,9)
  const staff = ['林晓梅','许文静','周秀兰','陈丽华']
  const floors = ['3楼','4楼','5楼','6楼']
  const opening = [[18,32,16,12,14,20],[20,36,22,15,20,16],[16,18,10,12,12,10],[12,20,20,16,14,12]]
  const linen = ['床单','被套','枕套','浴巾','面巾','地巾']
  const vendors = ['清泉洗涤','云锦洗涤']
  const plan = staff.map((_,i)=>Array.from({length:10},(_,n)=>String((i+3)*100+n+1)))
  const posts = ['热菜','凉菜','海鲜','面点','打荷','宴会']
  const recipes = [
    ['砂锅焗鲍鱼',6,6],['鲍鱼一品盅',6,1],['清蒸东星斑',7,0.8],
    ['葱烧海参',8,2],['海参小米粥',8,1]
  ].map(([name,i,per])=>({name,i,per}))
  const blank = () => ({version:1,day,seq:0,room:[],laundry:[],work:[],docs:[],reports:posts.map(()=>''),orders:[],sales:[],counts:[],notes:[],events:[]})
  function check(ok, message) { if(!ok) throw new Error(message) }
  const round = n=>Math.round(n*1000)/1000
  const sum = (rows,fn)=>round(rows.reduce((s,r)=>s+fn(r),0))
  const last = rows=>rows[rows.length-1]
  const amount = (i,n)=>n+catalog[i].unit
  const signed = n=>n>0?'+'+n:String(n)
  function clean(s,label='内容',limit=64){
    s=String(s??'').trim()
    check(s && s.length<=limit && !/[\r\n]/.test(s),'请填写'+label+'，限 '+limit+' 字以内')
    return s
  }
  function number(v, {zero=false,decimals=0,max=999999,label='数量'}={}){
    const str=String(v??'').trim()
    const re=decimals?new RegExp('^\\d+(?:\\.\\d{1,'+decimals+'})?$'):/^\d+$/
    check(re.test(str) && +str<=(max) && (zero?+str>=0:+str>0),label+'须为'+(zero?'非负':'正')+(decimals?'数，最多 '+decimals+' 位小数':'整数')+'，上限 '+max)
    return +str
  }
  function quantity(i,v,zero=false){
    check(catalog[i], '请选择物品')
    return number(v,{zero,decimals:catalog[i].unit==='千克'?3:0,label:catalog[i].name+'数量'})
  }
  const stamp=()=>new Date().toLocaleTimeString('zh-CN',{hour12:false})
  function event(db,area,what,detail,who,raw='',time=stamp()){
    const e={id:++db.seq,area,what,detail,who,time,raw}
    db.events.push(e)
    return e.id
  }

  // Only approved stock documents and actual floor transfers affect central stock.
  function stock(db,i){
    const docs=db.docs.filter(d=>d.state==='已通过')
    const total=type=>sum(docs.filter(d=>d.type===type),d=>sum(d.items.filter(p=>p.i===i),p=>p.qty))
    const moves=db.room.filter(r=>r.i===i&&r.kind!=='盘点'&&!r.doc)
    const into=round(total('送货')+sum(moves.filter(r=>r.kind==='退回'),r=>r.qty))
    const out=round(total('领料')+sum(moves.filter(r=>r.kind==='预领'),r=>r.qty))
    const start=catalog[i].start
    return {start,into,out,now:round(start+into-out)}
  }
  function balance(db,floor,i){
    const start=opening[floors.indexOf(floor)][i]
    const moves=db.room.filter(r=>r.floor===floor&&r.i===i)
    const take=sum(moves.filter(r=>r.kind==='预领'),r=>r.qty)
    const back=sum(moves.filter(r=>r.kind==='退回'),r=>r.qty)
    const book=start+take-back
    const current=last(moves)?.kind==='盘点'?last(moves):null
    const actual=current?.qty??null
    const diff=current?actual-book:null
    let physical=start
    for(const r of moves) physical=r.kind==='盘点'?r.qty:physical+(r.kind==='预领'?r.qty:-r.qty)
    return {start,take,back,book,actual,diff,limit:Math.min(book,physical),current}
  }
  function register(db,{floor,i,kind,qty,who,note='',time}){
    check(goods[i]&&floors.includes(floor)&&['预领','退回','盘点'].includes(kind),'请核对楼层、物品与操作')
    who=clean(who,'经办人')
    qty=quantity(i,qty,kind==='盘点')
    const b=balance(db,floor,i)
    if(kind==='预领')check(qty<=stock(db,i).now,'中心仓库存不足，可领 '+amount(i,stock(db,i).now))
    if(kind==='退回')check(qty<=b.limit,'退回超过可退数，最多 '+amount(i,b.limit))
    const diff=kind==='盘点'?qty-b.book:null
    const detail=floor+' · '+catalog[i].name+' '+amount(i,qty)+(diff===null?'':'，账面 '+b.book+'，差异 '+signed(diff))
    const id=event(db,'客房',kind,detail,who,note,time)
    db.room.push({id,floor,i,kind,who,qty,note})
    return detail
  }
  function batchInfo(b){
    const ok=sum(b.returns,r=>r.ok),damaged=sum(b.returns,r=>r.damaged)
    const left=b.qty-ok-damaged-(b.loss||0)
    return {ok,damaged,left,problem:damaged+(b.loss||0),state:left?'待回收':(damaged||b.loss?'有差异':'已对平')}
  }
  function send(db,{floor,kind,qty,vendor,who,time}){
    check(floors.includes(floor)&&linen.includes(kind)&&vendors.includes(vendor),'请核对送洗信息')
    who=clean(who,'送洗人')
    qty=number(qty)
    const code='BC-'+String(db.laundry.length+1).padStart(3,'0')
    const id=event(db,'布草','送洗',[code,floor,kind+qty+'件',vendor].join(' · '),who,'',time)
    db.laundry.push({id,code,floor,kind,qty,vendor,who,returns:[],loss:0})
    return code
  }
  function receive(db,{code,ok,damaged,close=false,who,note='',time}){
    const b=db.laundry.find(b=>b.code===code)
    check(b&&batchInfo(b).left>0,'请选择待回收批次')
    who=clean(who,'验收人')
    ok=number(ok,{zero:true,label:'合格数'})
    damaged=number(damaged,{zero:true,label:'破损数'})
    const left=batchInfo(b).left-ok-damaged
    check(left>=0,'回收合计超过待回收数量 '+batchInfo(b).left+' 件')
    check(ok+damaged>0||close,'请登记回收数量，或勾选结清短少')
    const loss=close?left:0
    if(loss||damaged)note=clean(note,'差异说明',120)
    const detail=code+' · '+b.kind+' 合格 '+ok+' 件，破损 '+damaged+' 件，短少 '+loss+' 件，待回 '+(left-loss)+' 件'
    const id=event(db,'布草','回收',detail,who,note,time)
    b.returns.push({id,ok,damaged,who,note})
    b.loss=loss
    return detail
  }

  function evaluateWork(db,who,raw,rate){
    const assigned=plan[staff.indexOf(who)]
    check(assigned,'请选择服务员')
    const rooms=String(raw).trim().split(/[\s,，、;；]+/).filter(Boolean)
    check(rooms.length,'请填写实际完成的房号')
    const invalid=rooms.filter(r=>!(/^[3-6](0[1-9]|1\d|20)$/).test(r))
    check(!invalid.length,'无效房号 '+invalid.join('、')+'。每层 01 至 20 号，限 3–6 楼')
    const dup=rooms.filter((r,i)=>rooms.indexOf(r)!==i)
    check(!dup.length,'房号重复 '+[...new Set(dup)].join('、'))
    for(const w of db.work.filter(w=>w.who!==who)){
      const clash=w.rooms.filter(r=>rooms.includes(r))
      check(!clash.length,clash.join('、')+' 已由'+w.who+'登记，请核实后更正')
    }
    const cents=Math.round(number(rate,{decimals:2,max:1000,label:'计件单价'})*100)
    return {who,raw,rooms,rate:cents/100,pay:rooms.length*cents/100,
      extra:rooms.filter(r=>!assigned.includes(r)),missing:assigned.filter(r=>!rooms.includes(r))}
  }
  function saveWork(db,{who,raw,rate,acceptExtra,time}){
    const w=evaluateWork(db,who,raw,rate)
    check(!w.extra.length||acceptExtra,'需确认临时加做房号 '+w.extra.join('、'))
    const old=db.work.find(r=>r.who===who)
    const detail='实做 '+w.rooms.length+' 间 × ¥'+w.rate+' = ¥'+w.pay.toFixed(2)+(w.extra.length?'，加做 '+w.extra.join('、'):'')
    w.id=event(db,'计件',old?'更正实做':'登记实做',detail,who,raw,time)
    db.work=db.work.filter(r=>r.who!==who).concat(w)
    return detail
  }

  // Keep every source line, including blanks, headers and invalid input.
  function parse(raw,food=false){
    const lines=String(raw).split(/\r\n?|\n/).map((source,n)=>{
      const row={line:n+1,source}
      let s=source.normalize('NFKC').trim()
      if(!s)return {...row,skip:'空行'}
      if(/^(物品名称|物品|商品名称|品名|名称|食材)(?:[\s,、]+)(数量[\s,、]+单位|单位[\s,、]+数量|数量)$/.test(s))
        return {...row,skip:'表头'}
      s=s.replace(/[,、:×*]+/g,' ').replace(/\s+/g,' ').trim()
      const m=s.match(/^([^\d\s]+)\s*(\d+(?:\.\d+)?)\s*([^\d\s]*)$/)
      const reverse=!m&&s.match(/^([^\d\s]+)\s+([^\d\s]+)\s+(\d+(?:\.\d+)?)$/)
      if(!m&&!reverse)return {...row,error:'请按「品名 数量 单位」填写'}
      const [,name,v,u]=m||[null,reverse[1],reverse[3],reverse[2]]
      const item=catalog.find(c=>c.name===name||c.alias.includes(name))
      if(!item || (food&&item.i<6))return {...row,error:'未收录的'+(food?'食材':'物品')+'「'+name+'」'}
      const unit=u==='公斤'||u.toLowerCase()==='kg'?'千克':u
      if(unit!==item.unit)return {...row,error:'请使用单位「'+item.unit+'」'}
      try{return {...row,i:item.i,qty:quantity(item.i,v)}}
      catch(e){return {...row,error:e.message}}
    })
    return {lines,errors:lines.filter(l=>l.error),valid:lines.filter(l=>l.qty!=null)}
  }
  function merge(rows){
    const groups=[]
    for(const row of rows){
      let g=groups.find(g=>g.i===row.i)
      if(!g){g={i:row.i,qty:0,sources:[]};groups.push(g)}
      g.sources.push(row)
      if(!row.duplicate)g.qty=round(g.qty+row.qty)
    }
    return groups
  }
  function validateStock(db,d){
    if(d.type!=='领料')return
    for(const {i,qty} of d.items){
      const avail=stock(db,i).now
      check(qty<=avail,catalog[i].name+'库存不足，需 '+amount(i,qty)+'，可领 '+amount(i,avail))
      check(!floors.includes(d.party)||goods[i],'客房楼层只接收客耗品，请核对领用去向')
    }
  }
  function submitDoc(db,{type,code,party,raw,who,time}){
    check(['送货','领料'].includes(type),'单据类型无效')
    code=clean(code,'单号',36).normalize('NFKC').toUpperCase()
    check(!db.docs.some(d=>d.code===code),'单号重复，请查看原单或使用新单号')
    party=clean(party,type==='送货'?'供应商':'领用去向')
    who=clean(who,'制单人')
    const parsed=parse(raw)
    check(!parsed.errors.length,'有错误行，请修正后再提交')
    check(parsed.valid.length,'没有可入账的明细')
    const d={type,code,party,raw,who,items:merge(parsed.valid),state:'待审核'}
    validateStock(db,d)
    d.id=event(db,'仓储','提交'+type,code+' · '+party+' · '+d.items.length+' 种',who,raw,time)
    db.docs.push(d)
    return code
  }
  function reviewDoc(db,{code,who,pass,reason='',time}){
    const d=db.docs.find(d=>d.code===code)
    check(d?.state==='待审核','该单据已处理或不存在')
    who=clean(who,'审核人')
    check(who!==d.who,'制单人和审核人须分开')
    if(pass)validateStock(db,d)
    else reason=clean(reason,'驳回原因',120)
    const next=pass?'已通过':'已驳回'
    const id=event(db,'仓储',pass?(d.type==='送货'?'审核入库':'审核出库'):'驳回',d.code+' · '+d.party+' · '+d.items.map(p=>catalog[p.i].name+amount(p.i,p.qty)).join('、'),who,reason,time)
    Object.assign(d,{state:next,reviewer:who,reviewId:id,reason})
    if(pass&&d.type==='领料'&&floors.includes(d.party)){
      for(const p of d.items) db.room.push({id,doc:code,floor:d.party,i:p.i,kind:'预领',qty:p.qty,who})
    }
    return code+' '+next
  }

  function combine(reports){
    const rows=[],missing=[],errors=[],duplicates=[]
    posts.forEach((post,k)=>{
      const text=reports[k]?.trim()
      if(text==='无需求')return
      const {valid,errors:bad}=parse(reports[k]||'',true)
      if(!valid.length&&!bad.length)missing.push(post)
      for(const r of bad)errors.push({...r,post})
      const seen=new Set()
      for(const r of valid){
        const key=r.i+'-'+r.qty
        const item={...r,post,duplicate:seen.has(key)}
        seen.add(key)
        if(item.duplicate)duplicates.push(item)
        rows.push(item)
      }
    })
    return {items:merge(rows),missing,errors,duplicates}
  }
  function queue(db,{who,confirmDuplicates,time}){
    who=clean(who,'汇总人')
    check(!db.orders.some(o=>o.state==='待复核'),'请先处理待复核清单')
    const c=combine(db.reports)
    check(!c.missing.length,'请补齐六岗报菜，空岗填「无需求」')
    check(!c.errors.length&&c.items.length,'请核对错误行，至少保留一条有效需求')
    check(!c.duplicates.length||confirmDuplicates,'请确认同岗重复行')
    const code='CG-'+String(db.orders.length+1).padStart(3,'0')
    const raw=db.reports.map((s,i)=>posts[i]+'\n'+s).join('\n')
    const id=event(db,'采购','提交复核',code+' · '+c.items.length+' 种，同岗去重 '+c.duplicates.length+' 行',who,raw,time)
    db.orders.push({code,id,who,reports:[...db.reports],items:c.items,state:'待复核'})
    db.reports=posts.map(()=>'')
    return code
  }
  function reviewOrder(db,{code,who,pass,reason='',quantities,time}){
    const o=db.orders.find(o=>o.code===code)
    check(o?.state==='待复核','清单已处理或不存在')
    who=clean(who,'复核人')
    check(who!==o.who,'汇总人和复核人须分开')
    const lines=pass?o.items.map(p=>({...p,buy:quantity(p.i,quantities?.[p.i],true)})):o.items
    if(pass)check(lines.some(p=>p.buy>0),'至少保留一项采购数量')
    if(!pass||lines.some(p=>p.qty!==p.buy))reason=clean(reason,pass?'调整说明':'退回原因',120)
    if(!pass){
      check(!db.reports.some(s=>s.trim()),'请先保存当前各岗草稿')
      db.reports=[...o.reports]
    }
    const state=pass?'已交采购':'已退回'
    const detail=code+(pass?' · '+lines.map(p=>catalog[p.i].name+amount(p.i,p.buy)).join('、'):'')
    const id=event(db,'采购',state,detail,who,reason,time)
    Object.assign(o,{state,items:lines,reviewer:who,reviewId:id,reason})
    return code+' '+state
  }

  function sale(db,{dish,qty,party,who,time}){
    const recipe=recipes.find(r=>r.name===dish)
    check(recipe,'未配置该菜品的配方')
    party=clean(party,'销售去向')
    who=clean(who,'登记人')
    qty=number(qty,{label:'销售份数'})
    const used=round(qty*recipe.per)
    const id=event(db,'食材','销售登记',party+' · '+dish+' '+qty+' 份，折合 '+catalog[recipe.i].name+amount(recipe.i,used),who,'',time)
    db.sales.push({id,party,dish,qty,who,i:recipe.i,per:recipe.per,used})
  }
  function countFood(db,{i,qty,who,time}){
    check(valuable.includes(catalog[i]),'请选择贵重食材')
    who=clean(who,'盘点人')
    qty=quantity(i,qty,true)
    const id=event(db,'食材','仓库实盘',catalog[i].name+' '+amount(i,qty),who,'',time)
    db.counts.push({id,i,qty,who})
  }
  function trace(db,i){
    const s=stock(db,i)
    const rows=new Map()
    const get=party=>{
      if(!rows.has(party))rows.set(party,{party,issued:0,expected:0,sales:[],docs:[]})
      return rows.get(party)
    }
    const incoming=[]
    let latest=0
    for(const d of db.docs.filter(d=>d.state==='已通过')){
      const p=d.items.find(p=>p.i===i)
      if(!p)continue
      latest=Math.max(latest,d.reviewId)
      const ref={code:d.code,party:d.party,qty:p.qty}
      if(d.type==='送货')incoming.push(ref)
      else {
        const r=get(d.party)
        r.issued=round(r.issued+p.qty)
        r.docs.push(ref)
      }
    }
    const lastStockChange=latest
    for(const sale of db.sales.filter(t=>t.i===i)){
      const r=get(sale.party)
      r.expected=round(r.expected+sale.used)
      r.sales.push(sale)
      latest=Math.max(latest,sale.id)
    }
    const destinations=Array.from(rows.values()).map(r=>({...r,diff:round(r.issued-r.expected)}))
    const expected=sum(destinations,r=>r.expected)
    const count=last(db.counts.filter(c=>c.i===i))
    const actual=count && count.id>lastStockChange?count.qty:null
    const consumed=actual===null?null:round(s.start+s.into-actual)
    const key='food-'+i+'-'+Math.max(latest,count?.id||0)
    return {...s,expected,actual,consumed,issuedDiff:round(s.out-expected),stockDiff:actual===null?null:round(s.now-actual),
      diff:actual===null?null:round(consumed-expected),destinations,incoming,key}
  }
  function explain(db,{key,subject,who,note}){
    who=clean(who,'复核人')
    note=clean(note,'核查说明',160)
    const id=event(db,key.startsWith('food')?'食材':'客房','差异复核',subject,who,note)
    db.notes.push({id,key,who,note})
  }

  const demos={
    送货:'品名 数量 单位\n牙具 60 套\n矿泉水 96 瓶\n拖鞋 40 双',
    领料:'品名 数量 单位\n鲍鱼 6 只\n东星斑 1.6 千克\n海参 2 条',
    报菜:['五花肉 6 千克\n番茄 3 千克\n小葱 0.5 千克','青瓜 4 千克\n西红柿 2 千克\n黄瓜 4 千克','鲜鲍鱼 18 只\n东星斑 3.2 千克','面粉 10 千克\n鸡蛋 30 枚','香葱 1 千克\n生姜 1.5 千克','鲍鱼 12 只\n鸡蛋 24 枚\n上海青 6 千克']
  }
  function seed(){
    const db=blank()
    function approved(type,code,party,raw,time){
      submitDoc(db,{type,code,party,raw,who:'仓管 01',time})
      reviewDoc(db,{code,who:'主管 02',pass:true,time})
    }
    approved('送货','SH-001','湖畔水产','鲍鱼 48 只\n东星斑 6.4 千克\n海参 16 条','07:12:00')
    approved('领料','LL-001','听雨厅','鲜鲍鱼 20 只\n东星斑 2.4 千克\n海参 8 条','07:25:00')
    approved('领料','LL-002','云水厅','鲜鲍鱼 16 只\n东星斑 1.6 千克','07:32:00')
    const wash=(floor,kind,qty,vendor,who,time)=>send(db,{floor,kind,qty,vendor,who,time})
    wash('3楼','床单',42,vendors[0],staff[0],'07:40:00')
    wash('4楼','浴巾',50,vendors[1],staff[1],'07:50:00')
    wash('5楼','被套',36,vendors[0],staff[2],'08:00:00')
    wash('3楼','枕套',64,vendors[0],staff[0],'08:05:00')
    receive(db,{code:'BC-001',ok:36,damaged:0,who:staff[0],time:'11:00:00'})
    receive(db,{code:'BC-002',ok:48,damaged:1,who:staff[1],close:true,note:'洗涤厂确认短少一件、破损一件',time:'11:04:00'})
    receive(db,{code:'BC-003',ok:36,damaged:0,who:staff[2],time:'11:10:00'})
    saveWork(db,{who:staff[1],raw:'401 402 403 405 406 407 410 411',rate:12,acceptExtra:true,time:'13:00:00'})
    saveWork(db,{who:staff[2],raw:'501 502 503 504 505 506 507 508 509',rate:12,time:'13:05:00'})
    db.reports=[...demos.报菜]
    ;[[0,3,'听雨厅'],[1,16,'云水厅'],[2,3,'听雨厅'],[2,2,'云水厅'],[3,3,'听雨厅']].forEach(([idx,qty,party])=>
      sale(db,{dish:recipes[idx].name,qty,party,who:'前台 01',time:'13:15:00'}))
    ;[23,5.9,16].forEach((qty,k)=>countFood(db,{i:k+6,qty,who:'仓管 01',time:'13:20:00'}))
    ;[[30,4,42],[48,6,74],[24,2,38],[20,3,30],[20,2],[24,4]].forEach(([take,back,actual],i)=>{
      const base={floor:floors[0],who:staff[0],i}
      register(db,{...base,kind:'预领',qty:take,time:'08:1'+i+':00'})
      register(db,{...base,kind:'退回',qty:back,time:'13:3'+i+':00'})
      if(actual!=null)register(db,{...base,kind:'盘点',qty:actual,time:'14:0'+i+':00'})
    })
    db.events.sort((a,b)=>a.time.localeCompare(b.time))
    return db
  }

  function csv(rows){
    const cell=v=>{
      const s=String(v??'')
      const safe=typeof v==='string'&&/^\s*[=+@\-\t\r]/.test(s)?"'"+s:s
      return '"'+safe.replace(/"/g,'""')+'"'
    }
    return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')
  }
  function purchaseRows(order){
    return [['合成数据',day,order.code,order.state,'汇总人',order.who,'复核人',order.reviewer,'说明',order.reason],
      ['食材','单位','合并需求','核准采购','岗位','原行号','原文','处理'],
      ...order.items.flatMap(p=>p.sources.map((s,n)=>[catalog[p.i].name,catalog[p.i].unit,n?'':p.qty,n?'':p.buy,s.post,s.line,s.source,s.duplicate?'同岗重复剔除':'计入']))]
  }
  function report(db){
    const rows=[['永联酒店','合成演示数据',day],[],['Excel 行号','行业','场景','原始描述'],...topics,
      [],['楼层','物品','单位','期初','预领','退回','账面','实盘','实盘减账面','估算耗用','复核说明']]
    for(const floor of floors)for(const g of goods){
      const b=balance(db,floor,g.i)
      rows.push([floor,g.name,g.unit,b.start,b.take,b.back,b.book,b.actual,b.diff,b.diff===null?'':-b.diff,db.notes.find(n=>n.key==='room-'+b.current?.id)?.note])
    }
    rows.push([],['批号','楼层','洗涤厂','种类','送洗','合格','破损','待回','短少','状态'])
    for(const b of db.laundry){
      const r=batchInfo(b)
      rows.push([b.code,b.floor,b.vendor,b.kind,b.qty,r.ok,r.damaged,r.left,b.loss,r.state])
    }
    rows.push([],['服务员','排房','实际原文','加做','实做间数','单价','计件工资'])
    staff.forEach((who,k)=>{
      const w=db.work.find(w=>w.who===who)
      rows.push([who,plan[k].join(' '),w?.raw,w?.extra.join(' '),w?.rooms.length,w?.rate,w?.pay])
    })
    rows.push([],['仓库','单位','期初','累计入','累计出','结存'])
    for(const g of catalog){const s=stock(db,g.i);rows.push([g.name,g.unit,s.start,s.into,s.out,s.now])}
    rows.push([],['单号','类型','往来方','制单','审核','状态','原行号','原行文本','标准品名','数量','单位','说明'])
    for(const d of db.docs)for(const r of parse(d.raw).lines)rows.push([d.code,d.type,d.party,d.who,d.reviewer,d.state,r.line,r.source,catalog[r.i]?.name,r.qty,catalog[r.i]?.unit,d.reason])
    rows.push([],['报菜草稿','原行号','原文'])
    db.reports.forEach((s,k)=>parse(s,true).lines.forEach(r=>rows.push([posts[k],r.line,r.source])))
    for(const o of db.orders)rows.push([], ...purchaseRows(o),...o.reports.map((s,k)=>[posts[k],s]))
    rows.push([],['贵重食材','单位','期初','入库','领出','实盘','推算耗用','配方理论','总差异','领用偏差','仓库缺口'])
    for(const g of valuable){const t=trace(db,g.i);rows.push([g.name,g.unit,t.start,t.into,t.out,t.actual,t.consumed,t.expected,t.diff,t.issuedDiff,t.stockDiff])}
    rows.push([],['食材','去向','领料','理论','领用偏差','领料单','菜品及配方'])
    for(const g of valuable)for(const d of trace(db,g.i).destinations)rows.push([g.name,d.party,d.issued,d.expected,d.diff,d.docs.map(r=>r.code).join(' '),d.sales.map(r=>r.dish+' '+r.qty+'×'+r.per).join('、')])
    rows.push([],['流水号','时间','业务','操作','详情','经办人','原文或说明'],...db.events.map(e=>[e.id,e.time,e.area,e.what,e.detail,e.who,e.raw]))
    return rows
  }
  globalThis.Hotel={day,topics,catalog,goods,valuable,staff,floors,linen,vendors,plan,posts,recipes,blank,seed,demos,
    sum,round,signed,amount,stock,balance,register,batchInfo,send,receive,evaluateWork,saveWork,parse,merge,validateStock,
    submitDoc,reviewDoc,combine,queue,reviewOrder,sale,countFood,trace,explain,csv,purchaseRows,report}
})()
