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
  function stockMoves(db,i){
    const moves=[]
    for(const d of db.docs){
      if(d.state!=='已通过')continue
      const p=d.items.find(p=>p.i===i)
      if(!p)continue
      moves.push({id:d.reviewId,change:isInbound(d)?p.qty:-p.qty,type:d.type,party:d.party,
        who:d.who,reviewer:d.reviewer,code:d.code,against:d.against,sourceNo:d.sourceNo,
        shift:d.shift,note:d.note,orderCode:d.orderCode,sources:p.sources})
    }
    for(const r of db.room){
      if(r.i!==i||r.kind==='盘点'||r.doc)continue
      moves.push({id:r.id,change:r.kind==='退回'?r.qty:-r.qty,type:r.kind,party:r.floor,
        who:r.who,note:r.note,sources:[]})
    }
    return moves
  }
  function stock(db,i){
    const moves=stockMoves(db,i)
    const into=sum(moves,r=>Math.max(r.change,0))
    const out=sum(moves,r=>Math.max(-r.change,0))
    const start=catalog[i].start
    return {start,into,out,now:round(start+into-out)}
  }
  function stockTrail(db,i){
    let balance=catalog[i].start
    const times=new Map(db.events.map(e=>[e.id,e.time]))
    return stockMoves(db,i).sort((a,b)=>a.id-b.id).map(r=>{
      const before=balance
      balance=round(before+r.change)
      return {...r,time:times.get(r.id),before,balance}
    })
  }
  function findDocs(db,term='',state='全部'){
    const needle=identity(term)
    return db.docs.filter(d=>{
      if(state!=='全部'&&state!==d.state)return false
      if(!needle)return true
      return [d.code,d.sourceNo,d.transferNo,d.orderCode,d.against,d.retryOf,d.party,d.type,d.who,d.reviewer,d.shift,d.raw,d.originalRaw,
        ...d.items.flatMap(p=>[catalog[p.i].name,...catalog[p.i].alias])]
        .some(value=>value&&identity(value).includes(needle))
    }).reverse()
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
  // The sequence, not the device clock, defines what was known at each count.
  function floorTrail(db,floor,i){
    const b=balance(db,floor,i)
    let book=b.start,previous=null
    const entries=db.room.filter(r=>r.floor===floor&&r.i===i).map(r=>{
      const change=r.kind==='盘点'?0:r.kind==='预领'?r.qty:-r.qty
      book+=change
      const diff=r.kind==='盘点'?r.qty-book:null
      const doc=r.doc&&db.docs.find(d=>d.code===r.doc)
      const entry={...r,book,change,diff,
        delta:diff!==null&&previous?diff-previous.diff:null,
        time:db.events.find(e=>e.id===r.id)?.time,
        review:latestReview(db,'room-'+r.id),
        against:doc?.against,shift:doc?.shift,returnNote:doc?.note,
        sources:doc?.items.find(p=>p.i===i)?.sources||[]}
      if(diff!==null)previous=entry
      return entry
    })
    const since=previous?entries.filter(r=>r.id>previous.id):entries
    return {...b,entries,previous,since,net:sum(since,r=>r.change)}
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
  function sheetVersion(db,floor,i){
    return db.room.findLast(r=>r.floor===floor&&r.i===i)?.id??0
  }
  function sheetRows(db,floor){
    check(floors.includes(floor),'请选择盘点楼层')
    const draft=db.floorDrafts?.[floor]
    return goods.map(g=>{
      const v=draft?.lines[g.i]
      const b=balance(db,floor,g.i)
      return {...g,book:b.book,actual:b.actual,value:v?.value??'',
        changed:!!v&&v.version!==sheetVersion(db,floor,g.i)}
    })
  }
  function prepareSheet(db,floor){
    const draft=db.floorDrafts?.[floor]
    const rows=sheetRows(db,floor).filter(r=>String(r.value).trim()!=='')
    check(rows.length,'请填写至少一项实盘，未盘品种留空')
    const who=clean(draft.who,'盘点人')
    const code='PD-'+String(db.seq+1).padStart(4,'0')
    const entries=rows.map(r=>{
      check(!r.changed,r.name+'已有新领退或盘点，请重盘并重新填写')
      const qty=quantity(r.i,r.value,true)
      return {i:r.i,qty,book:r.book,diff:qty-r.book}
    })
    return {code,who,floor,note:draft.note||'',entries}
  }
  function countFloor(db,floor){
    const sheet=prepareSheet(db,floor)
    const time=stamp()
    for(const {i,qty} of sheet.entries){
      register(db,{i,qty,kind:'盘点',floor,who:sheet.who,note:sheet.code+' '+sheet.note,time})
      last(db.room).sheet=sheet.code
    }
    delete db.floorDrafts[floor]
    return sheet.code+' 已盘 '+sheet.entries.length+' 项'
  }
  function activeReturns(b){
    const replaced=new Set(b.returns.map(r=>r.correctionOf))
    return b.returns.filter(r=>!replaced.has(r.id))
  }
  function batchInfo(b){
    const rows=activeReturns(b)
    const ok=sum(rows,r=>r.ok),damaged=sum(rows,r=>r.damaged)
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
  function receive(db,{code,ok,damaged,close=false,who,note='',receipt='',correctionOf,time}){
    const b=db.laundry.find(b=>b.code===code)
    check(b,'批次不存在')
    const rows=activeReturns(b)
    const prev=correctionOf!=null?last(rows):null
    if(correctionOf!=null)check(prev&&prev.id===correctionOf,'只能更正最近一次有效回收')
    const available=batchInfo(b).left+(prev?prev.ok+prev.damaged+(b.loss||0):0)
    check(available>0,'请选择待回收批次')
    if(receipt.trim()){
      receipt=clean(receipt,'洗涤方回单号',48)
      check(!rows.some(r=>r!==prev&&identity(r.receipt)===identity(receipt)),'本批回单号已登记，请核对或更正原回收')
    }else receipt=''
    who=clean(who,'验收人')
    ok=number(ok,{zero:true,label:'合格数'})
    damaged=number(damaged,{zero:true,label:'破损数'})
    const left=available-ok-damaged
    check(left>=0,'回收合计超过待回收数量 '+available+' 件')
    check(ok+damaged>0||close,'请登记回收数量，或勾选结清短少')
    const loss=close?left:0
    if(loss||damaged||prev)note=clean(note,prev?'更正说明':'差异说明',120)
    const detail=code+' · '+b.kind+' 合格 '+ok+' 件，破损 '+damaged+' 件，短少 '+loss+' 件，待回 '+(left-loss)+' 件'
    const id=event(db,'布草',prev?'更正回收':'回收',detail+(receipt?' · 回单 '+receipt:'')+(prev?' · 原 #'+prev.id:''),who,note,time)
    if(prev&&prev.loss==null)prev.loss=b.loss||0
    b.returns.push({id,ok,damaged,who,note,receipt,loss,correctionOf:prev?.id??null})
    b.loss=loss
    return detail
  }

  function roomTokens(raw){
    return String(raw??'').normalize('NFKC').trim().split(/[\s,，、;；]+/).filter(Boolean)
  }
  function coverage(db,who){
    const assigned=plan[staff.indexOf(who)]
    const byOthers=[],unclaimed=[]
    for(const room of assigned){
      const owner=db.work.find(w=>w.rooms.includes(room))
      if(!owner)unclaimed.push(room)
      else if(owner.who!==who)byOthers.push(room+' '+owner.who)
    }
    return {byOthers,unclaimed}
  }
  function evaluateWork(db,who,raw,rate){
    const assigned=plan[staff.indexOf(who)]
    check(assigned,'请选择服务员')
    const rooms=roomTokens(raw)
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
    if(db.workDrafts)delete db.workDrafts[who]
    return detail
  }

  // Keep every source line, including blanks, headers and invalid input.
  function parse(raw,food=false,structured=false){
    const lines=String(raw).split(/\r\n?|\n/).map((source,n)=>{
      const row={line:n+1,source}
      let s=source.normalize('NFKC').trim()
      if(!s)return {...row,skip:'空行'}
      if(/^(物品名称|物品|商品名称|品名|名称|食材)(?:[\s,、]+)(数量[\s,、]+单位|单位[\s,、]+数量|数量)$/.test(s))
        return {...row,skip:'表头'}
      // Order receipts already have separate numeric inputs. A trailing
      // separator there is unfinished input, not a pasted column boundary.
      if(structured&&/[,、:×*]/.test(s))return {...row,error:'实收数量只能填写数字和适用的小数点'}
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
  const parseDoc=({raw,orderCode})=>parse(raw,false,!!orderCode)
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
  function orderBalance(db,code){
    const o=db.orders.find(o=>o.code===code)
    check(o?.state==='已交采购','请选择已经复核通过的采购单')
    const deliveries=db.docs.filter(d=>d.orderCode===code)
    const passed=deliveries.filter(d=>d.state==='已通过')
    const pending=deliveries.filter(d=>d.state==='待审核')
    const returns=db.docs.filter(d=>d.type==='退货'&&d.state==='已通过'&&passed.some(p=>p.code===d.against))
    return o.items.filter(p=>p.buy>0).map(p=>{
      const total=docs=>sum(docs,d=>d.items.find(r=>r.i===p.i)?.qty??0)
      const delivered=total(passed),returned=total(returns),received=round(delivered-returned)
      return {...p,delivered,returned,received,pending:total(pending),left:round(p.buy-received),
        codes:[...passed,...returns].filter(d=>d.items.some(r=>r.i===p.i)).map(d=>d.code)}
    })
  }
  function receiptDraft(db,orderCode){
    orderBalance(db,orderCode)
    return {type:'送货',code:nextCode(db,'送货'),who:'仓管 01',party:'',orderCode,raw:'',amounts:{}}
  }
  function receiptRaw(db,orderCode,amounts){
    return orderBalance(db,orderCode).filter(r=>String(amounts[r.i]??'').trim())
      .map(r=>catalog[r.i].name+' '+amounts[r.i]+' '+catalog[r.i].unit).join('\n')
  }
  function overOrder(db,d){
    if(!d.orderCode)return []
    check(d.type==='送货','仅送货可关联采购清单')
    const rows=orderBalance(db,d.orderCode)
    const extra=[]
    for(const p of d.items){
      const r=rows.find(r=>r.i===p.i)
      check(r,'含本单未核准品名，请核对采购来源')
      if(p.qty>r.left)extra.push(catalog[p.i].name+' 超核准 '+amount(p.i,round(p.qty-r.left)))
    }
    return extra
  }
  function validateStock(db,d){
    if(d.orderCode)overOrder(db,d)
    if(d.against)return validateReturn(db,d)
    if(d.type!=='领料')return
    for(const {i,qty} of d.items){
      const avail=stock(db,i).now
      check(qty<=avail,catalog[i].name+'库存不足，需 '+amount(i,qty)+'，可领 '+amount(i,avail))
      check(!floors.includes(d.party)||goods[i],'客房楼层只接收客耗品，请核对领用去向')
    }
  }
  const identity=s=>String(s??'').normalize('NFKC').replace(/\s/g,'').toUpperCase()
  function nextCode(db,type){
    const prefix={送货:'SH-',领料:'LL-',退货:'TH-',退料:'TL-'}[type]
    let n=db.docs.filter(d=>d.type===type).length,code
    do{code=prefix+String(++n).padStart(3,'0')}while(db.docs.some(d=>identity(d.code)===code))
    return code
  }
  function duplicateDoc(db,d){
    const signature=items=>items.map(p=>p.i+'='+p.qty).sort().join('|')
    const sameParty=db.docs.filter(o=>o.code!==d.code&&(!d.id||o.id<d.id)&&o.state!=='已驳回'&&
      o.type===d.type&&identity(o.party)===identity(d.party))
    const exact=d.sourceNo&&sameParty.find(o=>identity(o.sourceNo)===identity(d.sourceNo))
    if(exact)return {code:exact.code,exact:true}
    const similar=sameParty.find(o=>signature(o.items)===signature(d.items))
    return similar?{code:similar.code,exact:false}:null
  }
  function validateSource(db,d){
    const dup=d.against?null:duplicateDoc(db,d)
    check(!dup?.exact,'该供应商原单号已登记在 '+dup?.code+'，请核对原单，不能重复入库')
    if(dup)clean(d.repeatReason,'与 '+dup.code+' 数量相同，确认另一次收发的说明',120)
    if(d.retryOf){
      const old=db.docs.find(o=>o.code===d.retryOf)
      check(old?.state==='已驳回'&&old.type===d.type,'只能更正同类型驳回单')
      check(!db.docs.some(o=>o.retryOf===old.code&&o.code!==d.code),'该驳回单已重提，请查看后续单据')
    }
  }
  function retryDraft(db,code){
    const d=db.docs.find(o=>o.code===code)
    check(d?.state==='已驳回'&&!db.docs.some(o=>o.retryOf===code),'请选择尚未重提的驳回单')
    return {code:nextCode(db,d.type),type:d.type,party:d.party,who:d.who,raw:d.raw,
      originalRaw:d.raw,sourceNo:d.sourceNo||'',retryOf:code,
      ...(d.orderCode?{orderCode:d.orderCode,amounts:Object.fromEntries(d.items.map(p=>[p.i,p.qty]))}:{})}
  }
  function correctLine(raw,line,replacement){
    const rows=raw.split(/(\r\n?|\n)/)
    check(Number.isInteger(line)&&line>0&&(line-1)*2<rows.length,'原行不存在')
    check(!/[\r\n]/.test(replacement)&&parse(replacement).valid.length===1,'请核对品名、数量与单位')
    rows[(line-1)*2]=replacement
    return rows.join('')
  }
  function submitDoc(db,{type,code,party,raw,who,time,sourceNo='',repeatReason='',originalRaw,retryOf,orderCode}){
    check(['送货','领料'].includes(type),'单据类型无效')
    code=clean(code,'单号',36).normalize('NFKC').toUpperCase()
    check(!db.docs.some(d=>identity(d.code)===identity(code)),'单号重复，请查看原单或使用新单号')
    party=clean(party,type==='送货'?'供应商':'领用去向')
    if(type==='领料')party=party.normalize('NFKC').trim().replace(/^([3-6])\s*楼$/,'$1楼')
    who=clean(who,'制单人')
    if(String(sourceNo).trim())sourceNo=clean(sourceNo,'供应商原单号',48)
    else sourceNo=''
    const parsed=parseDoc({raw,orderCode})
    check(!parsed.errors.length,'有错误行，请修正后再提交')
    check(parsed.valid.length,'没有可入账的明细')
    const d={type,code,party,raw,who,items:merge(parsed.valid),state:'待审核'}
    if(orderCode)d.orderCode=orderCode
    if(sourceNo&&type==='送货')d.sourceNo=sourceNo
    if(retryOf)d.retryOf=retryOf
    if(originalRaw!=null&&originalRaw!==raw)d.originalRaw=originalRaw
    if(repeatReason.trim())d.repeatReason=clean(repeatReason,'另一次收发的说明',120)
    validateSource(db,d)
    validateStock(db,d)
    d.id=event(db,'仓储','提交'+type,code+' · '+party+' · '+d.items.length+' 种',who,raw,time)
    db.docs.push(d)
    if(db.docDrafts)delete db.docDrafts[type]
    return code
  }
  const isInbound=d=>d.type==='送货'||d.type==='退料'
  function returnLines(db,code){
    const source=db.docs.find(d=>d.code===code)
    check(source?.state==='已通过'&&['送货','领料'].includes(source.type),'请从已审核的送货或领料原单办理退回')
    const returns=db.docs.filter(d=>d.against===code&&d.state!=='已驳回')
    return source.items.flatMap(p=>p.sources).sort((a,b)=>a.line-b.line).map(s=>{
      const total=state=>sum(returns.filter(d=>d.state===state),d=>sum(d.items.flatMap(p=>p.sources)
        .filter(r=>r.originLine===s.line),r=>r.qty))
      const returned=total('已通过')
      return {...s,returned,pending:total('待审核'),available:round(s.qty-returned)}
    })
  }
  // Originals and rejected returns have distinct document numbers. A retry
  // must never replace a second shift's in-progress return of the original.
  function returnDraft(db,against,retryOf){
    const saved=db.returnDrafts?.[retryOf||against]
    if(saved)return saved
    const rejected=retryOf&&db.docs.find(d=>d.code===retryOf)
    if(retryOf)check(rejected?.against===against&&rejected.state==='已驳回','请选择对应的驳回退单')
    const sources=rejected?.items.flatMap(p=>p.sources)||[]
    return {against,retryOf,who:rejected?.who??'仓管 01',shift:rejected?.shift??'日班',note:rejected?.note??'',
      ...(rejected?.transferNo?{transferNo:rejected.transferNo,linked:true}:{}),
      quantities:Object.fromEntries(sources.map(s=>[s.originLine,String(s.qty)]))}
  }
  function returnDraftRows(db,d){
    return returnLines(db,d.against).map(r=>({...r,value:d.quantities[r.line]??''}))
  }
  function validateReturn(db,d){
    const rows=returnLines(db,d.against)
    const seen=new Set()
    for(const p of d.items){
      for(const r of p.sources){
        const row=rows.find(s=>s.line===r.originLine&&s.i===p.i)
        check(row&&!seen.has(row.line),'请核对退回来源行')
        seen.add(row.line)
        check(r.qty<=row.available,d.against+' 第 '+row.line+' 行最多可退 '+amount(p.i,row.available))
      }
      if(d.type==='退货')check(p.qty<=stock(db,p.i).now,catalog[p.i].name+'库存不足，不能退货')
      else if(floors.includes(d.party))check(p.qty<=balance(db,d.party,p.i).limit,'退料超过楼层可退数')
    }
  }
  // A numbered return represents one physical handover, even across shifts.
  // A single db covers one operating day. A party may have many issue notes.
  function linkedOrigin(db,against){
    return db.docs.some(d=>d.against===against&&d.transferNo)
  }
  // Current open counts, not a claim that this particular transfer caused every gap.
  function transferChecks(db,d){
    if(!d.transferNo||d.state!=='已通过')return []
    const pending=[]
    for(const {i} of d.items){
      const name=catalog[i].name
      if(goods[i]&&floors.includes(d.party)){
        const b=floorTrail(db,d.party,i)
        if(b.actual===null)pending.push({kind:'floor',i,label:d.party+' '+name+(b.previous?'待重盘':'待盘')})
      }
      if(!valuable.includes(catalog[i]))continue
      const t=trace(db,i),dest=t.destinations.find(o=>o.party===d.party)
      if(t.actual===null)pending.push({kind:'warehouse',i,label:'中心仓 '+name+(t.count?'待重盘':'待盘')})
      if(dest&&!dest.kitchen)pending.push({kind:'kitchen',i,label:d.party+' '+name+(dest.lastKitchen?'待重盘':'待盘')})
    }
    return pending
  }
  function transferConflict(db,d){
    if(!d.transferNo)return
    return db.docs.find(o=>o.code!==d.code&&o.transferNo&&o.state!=='已驳回'&&
      identity(o.party)===identity(d.party)&&identity(o.transferNo)===identity(d.transferNo))
  }
  function checkTransfer(db,d){
    if(!d.transferNo)return
    check(d.type==='退料','只有领料退回可使用交接联')
    const other=transferConflict(db,d)
    check(!other,'此交接联已登记在 '+other?.code+'，请到退料交接查原单，勿重复入账')
  }
  function returnMatch(d,receipt=last(d.receipts||[])){
    const lines=d.items.flatMap(p=>p.sources.map(s=>{
      const received=receipt?.quantities?.[s.originLine]??null
      return {i:p.i,line:s.originLine,source:s.originText,sent:s.qty,received,
        delta:received===null?null:round(received-s.qty)}
    })).sort((a,b)=>a.line-b.line)
    const groups=d.items.map(p=>{
      const rows=lines.filter(r=>r.i===p.i)
      const received=rows.some(r=>r.received===null)?null:sum(rows,r=>r.received)
      return {i:p.i,sent:p.qty,received,delta:received===null?null:round(received-p.qty)}
    })
    const missing=lines.some(r=>r.received===null)
    const conflicts=lines.filter(r=>r.delta!==null&&r.delta!==0)
    const balanced=!missing&&groups.every(g=>g.delta===0)
    const matched=balanced&&!conflicts.length
    const status=d.state!=='待审核'?d.state:missing?'待实点':matched?'待复核':balanced?'总量相同，原行不符':'实收不符'
    return {lines,groups,missing,conflicts,balanced,matched,status}
  }
  function receiptData(d,{who,shift,note,quantities}){
    who=clean(who,'收方清点人')
    check(identity(who)!==identity(d.who),'退料制单和收方清点须分开')
    shift=clean(shift,'收方班次',24)
    note=clean(note,d.receipts?.length?'重核依据及更正原因':'收方凭据',120)
    const {lines}=returnMatch(d)
    const values={}
    for(const r of lines){
      const v=quantities?.[r.line]
      check(String(v??'').trim(),'原行 #'+r.line+' 尚未实点。确实没收到请填 0')
      try{values[r.line]=quantity(r.i,v,true)}
      catch(e){throw new Error('原行 #'+r.line+' · '+e.message)}
    }
    check(Object.keys(quantities).length===lines.length,'存在额外原行，请退回制单人核对')
    return {who,shift,note,quantities:values}
  }
  function recordReceipt(db,{code,version,...data}){
    const d=db.docs.find(o=>o.code===code)
    check(d?.transferNo&&d.state==='待审核','请从待审的编号退料单登记实点')
    check((d.receipts?.length||0)===version,'实点版本已更新，请重开原单')
    checkTransfer(db,d)
    const receipt=receiptData(d,data)
    const prev=last(d.receipts||[])
    check(!prev||receipt.note!==prev.note||JSON.stringify(receipt.quantities)!==JSON.stringify(prev.quantities),
      '与上次实点相同，请勿重复登记')
    const m=returnMatch(d,receipt)
    receipt.id=event(db,'仓储',prev?'退料重核':'退料实点',code+' · '+d.transferNo+' · '+m.status,receipt.who,receipt.note)
    ;(d.receipts??=[]).push(receipt)
    delete d.receiptDraft
    return m.status
  }
  function submitReturn(db,{against,quantities,who,note,shift,time,retryOf,transferNo='',linked=false}){
    const rows=returnLines(db,against)
    const origin=db.docs.find(d=>d.code===against)
    const type=origin.type==='送货'?'退货':'退料'
    who=clean(who,'制单人')
    note=clean(note,'退回依据',120)
    shift=clean(shift,'交接班次',24)
    const sources=[]
    for(const [line,value] of Object.entries(quantities||{})){
      if(value==null||String(value).trim()==='')continue
      const r=rows.find(r=>String(r.line)===line)
      check(r,'请核对来源行号')
      const qty=quantity(r.i,value)
      sources.push({line:sources.length+1,originLine:r.line,originText:r.source,i:r.i,qty,
        source:catalog[r.i].name+' '+qty+' '+catalog[r.i].unit})
    }
    check(sources.length,'请至少填写一行退回数量')
    const raw=sources.map(r=>r.source).join('\n')
    const code=nextCode(db,type)
    const d={code,type,against,who,party:origin.party,shift,note,raw,items:merge(sources),state:'待审核'}
    if(linked||transferNo.trim()||linkedOrigin(db,against)){
      d.transferNo=clean(transferNo,'交接联号（编号退料须逐行实点）',40)
      checkTransfer(db,d)
    }
    if(retryOf){
      check(db.docs.find(o=>o.code===retryOf)?.against===against,'请从对应的驳回单重提')
      d.retryOf=retryOf
    }
    validateSource(db,d)
    validateStock(db,d)
    d.id=event(db,'仓储','提交'+type,code+' · 原单 '+against+' · '+shift,who,note,time)
    db.docs.push(d)
    if(db.returnDrafts)delete db.returnDrafts[retryOf||against]
    return code
  }
  function reviewDoc(db,{code,who,pass,reason='',time}){
    const d=db.docs.find(d=>d.code===code)
    check(d?.state==='待审核','该单据已处理或不存在')
    who=clean(who,'审核人')
    check(identity(who)!==identity(d.who),'制单人和审核人须分开')
    check(!d.receiptDraft,'收方有未提交的实点草稿，请先完成或撤销草稿')
    if(pass){
      validateSource(db,d)
      if(d.transferNo){
        checkTransfer(db,d)
        const m=returnMatch(d)
        check(!m.missing,'尚未实点，请到退料交接逐行登记')
        check(m.matched,'原行不符，请收方重核或驳回更正。整单未入账')
        // Recheck the latest evidence against the immutable issue lines at posting.
        receiptData(d,last(d.receipts))
      }
      validateStock(db,d)
      const over=overOrder(db,d)
      if(over.length)reason=clean(reason,over.join('、')+'，请填写审核说明',120)
    }
    else reason=clean(reason,'驳回原因',120)
    const next=pass?'已通过':'已驳回'
    const id=event(db,'仓储',pass?(isInbound(d)?'审核入库':'审核出库'):'驳回',d.code+' · '+d.party+' · '+d.items.map(p=>catalog[p.i].name+amount(p.i,p.qty)).join('、'),who,reason,time)
    Object.assign(d,{state:next,reviewer:who,reviewId:id,reason})
    if(pass&&['领料','退料'].includes(d.type)&&floors.includes(d.party)){
      for(const p of d.items) db.room.push({id,doc:code,floor:d.party,i:p.i,kind:d.type==='领料'?'预领':'退回',qty:p.qty,who})
    }
    return code+' '+next
  }

  function combine(reports,separateLines={}){
    const rows=[],missing=[],errors=[],duplicates=[],separate=[]
    posts.forEach((post,k)=>{
      const text=reports[k]?.trim()
      if(text==='无需求')return
      const {valid,errors:bad}=parse(reports[k]||'',true)
      if(!valid.length&&!bad.length)missing.push(post)
      for(const r of bad)errors.push({...r,post})
      const seen=new Set()
      for(const r of valid){
        const key=r.i+'-'+r.qty
        const decision=separateLines[k]
        const evidence=seen.has(key)&&decision?.raw===reports[k]?decision.reasons[r.line]:null
        const item={...r,post,duplicate:seen.has(key)&&!evidence}
        if(evidence){
          item.evidence=evidence
          separate.push(item)
        }
        seen.add(key)
        if(item.duplicate)duplicates.push(item)
        rows.push(item)
      }
    })
    return {items:merge(rows),missing,errors,duplicates,separate}
  }
  function separateLine(db,{k,line,reason,undo=false}){
    const raw=db.reports[k]
    const post=posts[k]
    const c=combine(db.reports,db.separateLines)
    const row=(undo?c.separate:c.duplicates).find(r=>r.post===post&&r.line===line)
    check(row,'该行已变化，请重新核对')
    if(!undo)reason=clean(reason,'独立需求依据',120)
    const old=db.separateLines?.[k]
    const reasons=old?.raw===raw?{...old.reasons}:{}
    if(undo)delete reasons[line]
    else reasons[line]=reason
    db.separateLines={...db.separateLines,[k]:{raw,reasons}}
  }
  function queue(db,{who,confirmDuplicates,time}){
    who=clean(who,'汇总人')
    check(!db.orders.some(o=>o.state==='待复核'),'请先处理待复核清单')
    const c=combine(db.reports,db.separateLines)
    check(!c.missing.length,'请补齐六岗报菜，空岗填「无需求」')
    check(!c.errors.length&&c.items.length,'请核对错误行，至少保留一条有效需求')
    check(!c.duplicates.length||confirmDuplicates,'请确认同岗重复行')
    const code='CG-'+String(db.orders.length+1).padStart(3,'0')
    const raw=db.reports.map((s,i)=>posts[i]+'\n'+s).join('\n')
    const id=event(db,'采购','提交复核',code+' · '+c.items.length+' 种，同岗去重 '+c.duplicates.length+' 行',who,raw,time)
    db.orders.push({code,id,who,reports:[...db.reports],originals:{...db.reportOriginals},separateLines:{...db.separateLines},items:c.items,state:'待复核'})
    db.reportOriginals={}
    db.separateLines={}
    db.reports=posts.map(()=>'')
    return code
  }
  function reviewOrder(db,{code,who,pass,reason='',quantities,time}){
    const o=db.orders.find(o=>o.code===code)
    check(o?.state==='待复核','清单已处理或不存在')
    who=clean(who,'复核人')
    check(identity(who)!==identity(o.who),'汇总人和复核人须分开')
    const lines=pass?o.items.map(p=>({...p,buy:quantity(p.i,quantities?.[p.i],true)})):o.items
    if(pass)check(lines.some(p=>p.buy>0),'至少保留一项采购数量')
    if(!pass||lines.some(p=>p.qty!==p.buy))reason=clean(reason,pass?'调整说明':'退回原因',120)
    if(!pass){
      check(!db.reports.some(s=>s.trim()),'请先保存当前各岗草稿')
      db.reports=[...o.reports]
      db.reportOriginals={...o.originals}
      db.separateLines={...o.separateLines}
    }
    const state=pass?'已交采购':'已退回'
    const detail=code+(pass?' · '+lines.map(p=>catalog[p.i].name+amount(p.i,p.buy)).join('、'):'')
    const id=event(db,'采购',state,detail,who,reason,time)
    Object.assign(o,{state,items:lines,reviewer:who,reviewId:id,reason})
    if(db.orderDrafts)delete db.orderDrafts[code]
    return code+' '+state
  }

  function activeSales(db,i){
    const replaced=new Set(db.sales.map(s=>s.correctionOf))
    return db.sales.filter(s=>s.i===i&&!replaced.has(s.id)&&s.qty>0)
  }
  function sale(db,{dish,qty,party,who,time,correctionOf,reason}){
    const recipe=recipes.find(r=>r.name===dish)
    check(recipe,'未配置该菜品的配方')
    party=clean(party,'销售去向')
    who=clean(who,'登记人')
    let original
    if(correctionOf!=null){
      original=activeSales(db,recipe.i).find(s=>s.id===correctionOf)
      check(original,'只能从同品当前有效销售更正')
      reason=clean(reason,'更正原因',120)
    }
    qty=number(qty,{label:'销售份数',zero:!!original})
    if(qty===0){
      check(original.dish===dish&&original.party===party,'撤销请保留原菜品和包厢')
    }
    const used=round(qty*recipe.per)
    const what=!original?'销售登记':qty?'更正销售':'撤销销售'
    const detail=(original?'原 #'+original.id+' → ':'')+party+' · '+dish+' '+qty+' 份，折合 '+catalog[recipe.i].name+amount(recipe.i,used)
    const id=event(db,'食材',what,detail,who,reason||'',time)
    db.sales.push({id,party,dish,qty,who,i:recipe.i,per:recipe.per,used,...(original?{correctionOf,reason}:{})})
  }
  function countKitchen(db,{i,party,opening,remaining,waste,who,note,time}){
    check(valuable.includes(catalog[i]),'请选择贵重食材')
    const row=trace(db,i).destinations.find(d=>d.party===party)
    check(row,'请核对领料或销售去向')
    who=clean(who,'清点人')
    opening=quantity(i,opening,true)
    remaining=quantity(i,remaining,true)
    waste=quantity(i,waste,true)
    note=clean(note,waste?'报损凭据与盘存说明':'盘存依据',120)
    const used=round(opening+row.issued-remaining-waste)
    check(used>=0,'余料和报损之和超过期初加净领，请核对漏登的领料或期初')
    const detail=party+' · '+catalog[i].name+' 期初 '+opening+'，净领 '+row.issued+'，余料 '+remaining+'，报损 '+waste+'，推算用量 '+amount(i,used)
    const id=event(db,'食材','厨房盘存',detail,who,note,time)
    ;(db.kitchen??=[]).push({id,i,party,opening,issued:row.issued,remaining,waste,used,who,note})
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
      if(!rows.has(party))rows.set(party,{party,issued:0,taken:0,returned:0,expected:0,sales:[],docs:[]})
      return rows.get(party)
    }
    const incoming=[]
    let latest=0
    for(const d of db.docs.filter(d=>d.state==='已通过')){
      const p=d.items.find(p=>p.i===i)
      if(!p)continue
      latest=Math.max(latest,d.reviewId)
      const ref={code:d.code,party:d.party,qty:p.qty,type:d.type,against:d.against,shift:d.shift,reviewId:d.reviewId}
      if(d.type==='送货'||d.type==='退货')incoming.push(ref)
      else {
        const r=get(d.party)
        if(d.type==='退料')r.returned=round(r.returned+p.qty)
        else r.taken=round(r.taken+p.qty)
        r.issued=round(r.taken-r.returned)
        r.docs.push(ref)
      }
    }
    const lastStockChange=latest
    for(const s of db.sales)if(s.i===i)latest=Math.max(latest,s.id)
    for(const sale of activeSales(db,i)){
      const r=get(sale.party)
      r.expected=round(r.expected+sale.used)
      r.sales.push(sale)
    }
    for(const c of db.kitchen||[])if(c.i===i){
      get(c.party).lastKitchen=c
      latest=Math.max(latest,c.id)
    }
    const destinations=Array.from(rows.values()).map(r=>{
      const kitchen=r.lastKitchen&&r.docs.every(d=>d.reviewId<r.lastKitchen.id)?r.lastKitchen:null
      return {...r,kitchen,diff:round(r.issued-r.expected),
        kitchenDiff:kitchen?round(kitchen.used-r.expected):null}
    })
    const uncounted=destinations.filter(d=>!d.kitchen)
    const covered=destinations.length>0&&!uncounted.length
    const kitchenUsed=covered?sum(destinations,d=>d.kitchen.used):null
    const expected=sum(destinations,r=>r.expected)
    const count=last(db.counts.filter(c=>c.i===i))
    const actual=count && count.id>lastStockChange?count.qty:null
    const taken=sum(destinations,r=>r.taken),returned=sum(destinations,r=>r.returned)
    const issued=round(taken-returned)
    const received=round(s.into-returned),sentBack=round(s.out-taken)
    const consumed=actual===null?null:round(s.start+received-sentBack-actual)
    const key='food-'+i+'-'+Math.max(latest,count?.id||0)
    return {...s,taken,returned,received,sentBack,issued,expected,actual,consumed,count,
      uncounted,kitchenUsed,kitchenDiff:covered?round(kitchenUsed-expected):null,
      exceptions:destinations.filter(d=>d.diff!==0||d.kitchenDiff||d.kitchen?.waste),issuedDiff:round(issued-expected),stockDiff:actual===null?null:round(s.now-actual),
      diff:actual===null?null:round(consumed-expected),destinations,incoming,key}
  }
  function latestReview(db,key){
    return db.notes.findLast(n=>n.key===key)
  }
  function reviewHistory(db,area){
    const prefix=area==='食材'?'food-':'room-'
    const seen=new Set(),records=[]
    for(const n of db.notes.slice().reverse()){
      if(!n.key.startsWith(prefix)||seen.has(n.key))continue
      seen.add(n.key)
      const e=db.events.find(e=>e.id===n.id)
      records.push({...n,subject:n.subject||e?.detail||n.key,status:n.status||'仅说明'})
    }
    return records.sort((a,b)=>Number(b.status==='待跟进')-Number(a.status==='待跟进'))
  }
  function reviewEvidence(db,key){
    if(key.startsWith('room-')){
      const id=Number(key.slice(5))
      const r=db.room.find(e=>e.id===id&&e.kind==='盘点')
      check(r,'未找到该实盘凭据')
      const row=floorTrail(db,r.floor,r.i).entries.find(e=>e.id===id)
      return '盘点 #'+id+' · '+r.floor+' '+catalog[r.i].name+' · '+r.who+' · 账面 '+row.book+' 实盘 '+row.qty+' 差异 '+signed(row.diff)
    }
    const i=Number(key.split('-')[1])
    check(valuable.includes(catalog[i]),'请核对食材')
    const t=trace(db,i)
    check(t.key===key,'记录已变化，请核对最新凭据')
    return [catalog[i].name+'（'+catalog[i].unit+'）· 账存 '+t.now+' 实盘 '+(t.actual??'待盘')+
      ' 推算流出减理论 '+(t.diff??'待盘')+' · 收退单 '+t.incoming.map(d=>d.code).join('、'),
      ...t.destinations.map(d=>d.party+' 净领 '+d.issued+' 理论 '+d.expected+
        ' · '+d.docs.map(p=>p.code).join('、')+' · '+d.sales.map(s=>'#'+s.id+' '+s.dish+'×'+s.qty).join('、')+
        (d.kitchen?' · 厨房 #'+d.kitchen.id+' 余料 '+d.kitchen.remaining+' 报损 '+d.kitchen.waste:' · 厨房待盘'))].join('\n')
  }
  function explain(db,{key,subject,who,note,status='仅说明',owner='',proof=''}){
    who=clean(who,'复核人')
    note=clean(note,'核查说明',160)
    const old=latestReview(db,key)
    check(['待跟进','已核实','仅说明'].includes(status),'请核对跟进状态')
    check(!old||status!=='仅说明','追记时请选择跟进状态')
    if(status==='待跟进')owner=clean(owner,'跟进岗位',48)
    if(status==='已核实'||proof.trim())proof=clean(proof,'核实凭据',120)
    const facts=old?.facts??(old?db.events.find(e=>e.id===old.id)?.detail:reviewEvidence(db,key))
    subject=old?.subject||subject
    const id=event(db,key.startsWith('food')?'食材':'客房',old?'复核追记':'差异复核',subject,who,note)
    db.notes.push({id,key,subject,who,note,status,owner,proof,facts})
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
      ...order.items.flatMap(p=>p.sources.map((s,n)=>[catalog[p.i].name,catalog[p.i].unit,n?'':p.qty,n?'':p.buy,s.post,s.line,s.source,s.duplicate?'同岗重复剔除':s.evidence?'独立需求 · '+s.evidence:'计入'])),
      ...Object.entries(order.originals||{}).flatMap(([k,raw])=>parse(raw,true).lines.map(r=>['核对前',posts[k],r.line,r.source]))]
  }
  function report(db){
    const rows=[['永联酒店','合成演示数据',day],[],['Excel 行号','行业','场景','原始描述'],...topics,
      [],['楼层','物品','单位','期初','预领','退回','账面','实盘','实盘减账面','估算耗用','复核说明']]
    for(const floor of floors)for(const g of goods){
      const b=balance(db,floor,g.i)
      rows.push([floor,g.name,g.unit,b.start,b.take,b.back,b.book,b.actual,b.diff,b.diff===null?'':-b.diff,latestReview(db,'room-'+b.current?.id)?.note])
    }
    rows.push([],['楼层凭据','物品','单位','流水号','时间','操作','数量','当时账面','实盘减账面','较上盘差额变化','经办人','领退单','单内行号','备注','核查人','核查说明','退自','原领料行号与本次退量','交接班次','退回依据'])
    for(const floor of floors)for(const g of goods)for(const r of floorTrail(db,floor,g.i).entries){
      rows.push([floor,g.name,g.unit,r.id,r.time,r.kind,r.qty,r.book,r.diff,r.delta,r.who,r.doc,r.sources.map(s=>s.line).join('、'),r.note,r.review?.who,r.review?.note,
        r.against,r.against?r.sources.map(s=>'#'+s.originLine+' 退 '+amount(g.i,s.qty)).join('、'):'',r.shift,r.returnNote])
    }
    rows.push([],['整层待提交草稿','楼层','品名','实盘输入','状态','备注'])
    for(const floor of floors)for(const r of sheetRows(db,floor)){
      if(r.value!=='')rows.push([db.floorDrafts[floor].who,floor,r.name,r.value,r.changed?'须重盘':'未提交',db.floorDrafts[floor].note])
    }
    rows.push([],['批号','楼层','洗涤厂','种类','送洗','合格','破损','待回','短少','状态'])
    for(const b of db.laundry){
      const r=batchInfo(b)
      rows.push([b.code,b.floor,b.vendor,b.kind,b.qty,r.ok,r.damaged,r.left,b.loss,r.state])
    }
    rows.push([],['洗涤批次','回收流水','回单号','验收人','合格','破损','短少','说明','更正自','状态'])
    for(const b of db.laundry)for(const r of b.returns){
      rows.push([b.code,r.id,r.receipt,r.who,r.ok,r.damaged,r.loss??(r===last(b.returns)?b.loss:0),r.note,r.correctionOf,activeReturns(b).includes(r)?'有效':'被更正'])
    }
    rows.push([],['服务员','排房','实际原文','加做','实做间数','单价','计件试算','他人代做','排房无人登记','未提交草稿'])
    staff.forEach((who,k)=>{
      const w=db.work.find(w=>w.who===who)
      rows.push([who,plan[k].join(' '),w?.raw,w?.extra.join(' '),w?.rooms.length,w?.rate,w?.pay,coverage(db,who).byOthers.join('、'),coverage(db,who).unclaimed.join('、'),db.workDrafts?.[who]?.raw])
    })
    rows.push([],['仓库','单位','期初','累计入','累计出','结存'])
    for(const g of catalog){const s=stock(db,g.i);rows.push([g.name,g.unit,s.start,s.into,s.out,s.now])}
    rows.push([],['中心仓逐笔结存','单位','流水号','时间','类型','往来方 / 楼层','变动前','变动量','变动后','单号','供应商原单号','采购单','退自','来源行号','经办人','审核人','班次','备注'])
    for(const g of catalog)for(const r of stockTrail(db,g.i))
      rows.push([g.name,g.unit,r.id,r.time,r.type,r.party,r.before,r.change,r.balance,r.code,r.sourceNo,r.orderCode,r.against,
        r.sources.map(s=>s.originLine??s.line).join('、'),r.who,r.reviewer,r.shift,r.note])
    rows.push([],['单号','类型','往来方','制单','审核','状态','原行号','原行文本','标准品名','数量','单位','说明','供应商原单号','更正自','另次收发说明','采购单'])
    for(const d of db.docs)for(const r of parse(d.raw).lines)rows.push([d.code,d.type,d.party,d.who,d.reviewer,d.state,r.line,r.source,catalog[r.i]?.name,r.qty,catalog[r.i]?.unit,d.reason,d.sourceNo,d.retryOf,d.repeatReason,d.orderCode])
    rows.push([],['退回单','状态','种类','原单','原行号','原行文本','班次','往来方','品名','数量','单位','退回依据','制单人','审核人'])
    for(const d of db.docs.filter(d=>d.against))for(const p of d.items)for(const r of p.sources)
      rows.push([d.code,d.state,d.type,d.against,r.originLine,r.originText,d.shift,d.party,catalog[p.i].name,r.qty,catalog[p.i].unit,d.note,d.who,d.reviewer])
    rows.push([],['单据纠正前','原行号','原文'])
    for(const d of db.docs)if(d.originalRaw!=null)for(const r of parse(d.originalRaw).lines)rows.push([d.code,r.line,r.source])
    rows.push([],['仓储草稿（未入账）','类型','供应商 / 去向','原行号','当前行','供应商原单号'])
    for(const d of Object.values(db.docDrafts||{}))for(const r of parse(d.raw).lines)rows.push([d.code,d.type,d.party,r.line,r.source,d.sourceNo])
    const drafts=Object.values(db.returnDrafts||{})
    if(drafts.length)rows.push([],['退回草稿（未提交）','原单','更正自','原行号','原行文本','退量输入','当前可退','交接班次','退回依据','制单人','交接联'])
    for(const d of drafts)for(const r of returnDraftRows(db,d)){
      rows.push(['未提交',d.against,d.retryOf,r.line,r.source,r.value,r.available,d.shift,d.note,d.who,d.transferNo])
    }
    rows.push([],['报菜草稿','原行号','原文','独立需求依据'])
    db.reports.forEach((s,k)=>parse(s,true).lines.forEach(r=>rows.push([posts[k],r.line,r.source,db.separateLines?.[k]?.raw===s?db.separateLines[k].reasons[r.line]:''])))
    for(const [k,raw] of Object.entries(db.reportOriginals||{})){
      if(raw!==db.reports[k])for(const r of parse(raw,true).lines)rows.push(['草稿核对前',posts[k],r.line,r.source])
    }
    for(const o of db.orders)rows.push([], ...purchaseRows(o),...o.reports.map((s,k)=>[posts[k],s]))
    rows.push([],['采购单','核准品名','单位','核准数量','已审收货','已审退货','净收','待审送货','核准减净收','关联单据','岗位原行'])
    for(const o of db.orders.filter(o=>o.state==='已交采购'))for(const r of orderBalance(db,o.code)){
      rows.push([o.code,catalog[r.i].name,catalog[r.i].unit,r.buy,r.delivered,r.returned,r.received,r.pending,r.left,r.codes.join('、'),r.sources.map(s=>s.post+' #'+s.line+(s.duplicate?' 重复':'')).join('、')])
    }
    rows.push([],['贵重食材','单位','期初','送货','退货','领料','退料','净领','账面','实盘','仓库推算流出','配方理论','总差异','领用偏差','仓库缺口'])
    for(const g of valuable){const t=trace(db,g.i);rows.push([g.name,g.unit,t.start,t.received,t.sentBack,t.taken,t.returned,t.issued,t.now,t.actual,t.consumed,t.expected,t.diff,t.issuedDiff,t.stockDiff])}
    rows.push([],['食材','去向','领料','退料','净领','理论','领用偏差','领退单','菜品及配方'])
    for(const g of valuable)for(const d of trace(db,g.i).destinations)rows.push([g.name,d.party,d.taken,d.returned,d.issued,d.expected,d.diff,d.docs.map(r=>r.code).join(' '),d.sales.map(r=>r.dish+' '+r.qty+'×'+r.per).join('、')])
    rows.push([],['厨房盘存','包厢 / 去向','流水号','状态','期初','当时净领','实盘余料','报损','推算用量','当前菜谱理论','用量减理论','清点人','依据'])
    for(const g of valuable){
      const t=trace(db,g.i)
      for(const d of t.destinations){
        if(!d.kitchen)rows.push([g.name,d.party,'','待盘','','','','','',d.expected,''])
        for(const k of (db.kitchen||[]).filter(k=>k.i===g.i&&k.party===d.party)){
          const live=d.kitchen?.id===k.id
          rows.push([g.name,k.party,k.id,live?'当前':'历史',k.opening,k.issued,k.remaining,k.waste,k.used,live?d.expected:'',live?d.kitchenDiff:'',k.who,k.note])
        }
      }
    }
    rows.push([],['销售流水','菜品','单位配方','份数','理论','包厢 / 去向','经办人','状态','更正自','原因'])
    for(const s of db.sales)rows.push([s.id,s.dish,s.per,s.qty,s.used,s.party,s.who,s.qty===0?'撤销':activeSales(db,s.i).includes(s)?'有效':'被更正',s.correctionOf,s.reason])
    rows.push([],['复核对象','依据版本','复核流水','状态','跟进岗位','复核人','说明','核实凭据','当时记录','当前进展'])
    for(const n of db.notes){
      const e=db.events.find(e=>e.id===n.id)
      rows.push([n.subject||e?.detail,n.key,n.id,n.status||'仅说明',n.owner,n.who,n.note,n.proof,n.facts,latestReview(db,n.key)===n?'最新':'历史'])
    }
    const transfers=db.docs.filter(d=>d.transferNo)
    if(transfers.length){
      rows.push([],['退料交接联','退单','状态','原领料单','原行','原文','物料','单位','退方申报','实点版本','收方实点','实收减申报','收方','班次','依据','审核人','审核流水'])
      for(const d of transfers){
        const receipts=d.receipts?.length?d.receipts:[null]
        for(const a of receipts)for(const r of returnMatch(d,a).lines){
          rows.push([d.transferNo,d.code,returnMatch(d).status,d.against,r.line,r.source,catalog[r.i].name,catalog[r.i].unit,
            r.sent,a?.id,r.received??'未点',r.delta??'',a?.who,a?.shift,a?.note,d.reviewer,d.reviewId])
        }
      }
    }
    rows.push([],['流水号','时间','业务','操作','详情','经办人','原文或说明'],...db.events.map(e=>[e.id,e.time,e.area,e.what,e.detail,e.who,e.raw]))
    return rows
  }
  globalThis.Hotel={day,topics,catalog,goods,valuable,staff,floors,linen,vendors,plan,posts,recipes,blank,seed,demos,
    returnMatch,linkedOrigin,recordReceipt,transferConflict,transferChecks,
    sheetVersion,sheetRows,prepareSheet,countFloor,
    sum,round,signed,amount,stock,stockTrail,findDocs,balance,floorTrail,register,activeReturns,batchInfo,send,receive,roomTokens,coverage,evaluateWork,saveWork,parse,parseDoc,merge,validateStock,
    orderBalance,receiptDraft,receiptRaw,overOrder,isInbound,returnLines,returnDraft,returnDraftRows,submitReturn,nextCode,duplicateDoc,retryDraft,correctLine,submitDoc,reviewDoc,combine,separateLine,queue,reviewOrder,activeSales,sale,countKitchen,countFood,trace,latestReview,reviewHistory,explain,csv,purchaseRows,report}
})()
