/* All monetary values in storage and arithmetic are integer fen. */
'use strict';
const Park = (() => {
  const platforms = ['美团', '携程', '抖音', '现场窗口'];
  const people = ['林晓', '周宁', '陈晨'];
  const states = { draft: '未提交', pending: '待复核', approved: '已复核', rejected: '已退回' };
  const fields = ['平台订单号', '售票日期', '票种', '售票张数', '订单原款', '已退张数', '已退金额'];
  const templates = [
    ['订单号', '下单日期', '套餐名称', '购买数量', '订单金额', '退款数量', '退款金额'],
    ['携程订单号', '产品名称', '预订日期', '实付金额', '预订份数', '退订金额', '退订份数'],
    ['支付时间', '订单编号', '商品名称', '商品件数', '实际支付', '退款件数', '退款金额'],
    ['业务日期', '小票号', '票种', '原票款', '张数', '已退张数', '已退金额']
  ];
  const aliases = fields.map((name, i) => [name, ...templates.map((row, n) =>
    row[[[0,1,2,3,4,5,6],[0,2,1,4,3,6,5],[1,0,2,3,4,5,6],[1,0,2,4,3,5,6]][n][i]])]);
  const pad = n => String(n).padStart(2, '0');
  const today = (d = new Date()) => [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join('-');
  const now = () => {
    const d = new Date();
    return today(d)+' '+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds());
  };
  const shift = (date, n) => new Date(Date.parse(date+'T00:00:00Z') + n*86400000).toISOString().slice(0,10);
  function requireThat(ok, message) { if (!ok) throw Error(message); }
  function dateOf(input) {
    const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/.exec(String(input).trim());
    requireThat(m, '日期格式应为 YYYY-MM-DD');
    const v = [m[1], pad(+m[2]), pad(+m[3])].join('-');
    requireThat(Number.isFinite(Date.parse(v)) && shift(v,0) === v && +m[1] >= 1900, '日期无效');
    return v;
  }
  function clean(value, name, max=60) {
    const v = String(value ?? '').trim();
    requireThat(v && v.length <= max && !/[\u0000-\u001f]/.test(v), name+'需填写 1–'+max+' 个有效字符');
    return v;
  }
  function integer(value, zero=false) {
    requireThat(/^\d{1,5}$/.test(String(value)) && (zero || Number(value)>0),
      '数量须为 '+(zero?'0':'1')+'–99999 的整数');
    return Number(value);
  }
  function money(input, zero=false) {
    const v = String(input ?? '').trim().replace(/^[¥￥]/,'');
    requireThat(/^(?:\d{1,7}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(v),
      '金额须为有效数字，最多两位小数');
    const [yuan, fen=''] = v.replaceAll(',','').split('.');
    const n = Number(yuan)*100 + Number(fen.padEnd(2,'0'));
    requireThat(n <= 999999999 && (zero || n>0), '金额超出范围或为零');
    return n;
  }
  const decimal = n => (n/100).toFixed(2);
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const idOf = (db, key) => key + String(++db.seq).padStart(5,'0');
  const uniqueKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  function csv(rows) {
    return '\uFEFF' + rows.map(row => row.map(x => {
      let v = String(x ?? '');
      if (typeof x === 'string' && /^\s*[=+@\-\t\r]/.test(v)) v = "'"+v;
      return '"'+v.replaceAll('"','""')+'"';
    }).join(',')).join('\r\n');
  }
  function parseTable(input, handoverFile=false) {
    const text = input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    requireThat(text.length < (handoverFile?12000000:1000000), handoverFile?'交接表过大':'请拆分成小于 1 MB 的表格');
    const sep = text.split('\n',1)[0].includes('\t') ? '\t' : ',';
    let rows=[], row=[], val='', inQuote=false, closed=false;
    for (let i=0;i<=text.length;i++) {
      const c=text[i] ?? '\n';
      if (inQuote) {
        if (c !== '"') val+=c;
        else if (text[i+1] === '"') { val+='"'; i++; }
        else {inQuote=false; closed=true;}
      } else if (c===sep || c==='\n') {
        row.push(val.trim()); val=''; closed=false;
        if (c==='\n') { rows.push(row); row=[]; }
      } else if (c==='"' && val==='' && !closed) inQuote=true;
      else {
        requireThat(!closed && c!=='"', '第 '+(rows.length+1)+' 行引号格式错误');
        val+=c;
      }
    }
    requireThat(!inQuote, '引号未闭合，请检查粘贴内容');
    while(rows.length && rows.at(-1).every(x=>!x)) rows.pop();
    requireThat(rows.length>1 && rows[0].length>=5, '请提供表头和数据，至少 5 列，以逗号或制表符分隔');
    requireThat((handoverFile || rows.length<=1001) && rows[0].length<=50,'每次最多 1000 行、50 列');
    requireThat(rows[0].every(Boolean) && new Set(rows[0]).size===rows[0].length,'表头不可重复或留空');
    return rows;
  }
  const guess = header => aliases.map(names => header.findIndex(h=>names.includes(h.trim().replace(/[（(]元[）)]$/,''))));
  function validRefund(q,a,rq,ra) {
    requireThat(rq<=q && ra<=a, '退款超出剩余张数或票款');
    requireThat((rq===0)===(ra===0) && (q===rq)===(a===ra), '退票张数与退款金额不匹配，全退须退清剩余票款');
  }
  const orderKey = o => o.platform+'|'+o.code.toUpperCase();
  const ticketFields = ['day','ticket','qty','amount','rq','ra'];
  function preview(db, platform, rows, mapping=guess(rows[0]), day=today()) {
    requireThat(platforms.includes(platform),'请选择平台');
    const cols = mapping.filter(i=>i>=0);
    requireThat(mapping.length===7 && mapping.slice(0,5).every(i=>i>=0) && cols.every(i=>Number.isInteger(i)&&i<rows[0].length), '请补全前五项必填映射');
    requireThat(new Set(cols).size===cols.length,'同一列不能重复映射');
    requireThat((mapping[5]<0)===(mapping[6]<0),'已退张数与已退金额需同时映射');
    const seen = new Map(db.orders.map(o=>[orderKey(o),{o,row:o.source.row}]));
    return rows.slice(1).map((raw,i) => {
      const [code, date, ticket, qty, amount, rq, ra] = mapping.map(k => raw[k] ?? '');
      const entry = { row:i+2, raw, code, ticket };
      try {
        requireThat(raw.length===rows[0].length,'列数与表头不一致');
        const o = { platform, code:clean(code,'订单号'), day:dateOf(date), ticket:clean(ticket,'票种',40),
          qty:integer(qty), amount:money(amount), rq:integer(rq||0,true), ra:money(ra||0,true) };
        requireThat(o.day<=day,'售票日期晚于今天');
        validRefund(o.qty,o.amount,o.rq,o.ra);
        const prior = seen.get(orderKey(o));
        if (prior) {
          const diff=ticketFields.flatMap((k,n)=>o[k]===prior.o[k]?[]:[fields[n+1]]);
          const ref={row:prior.row,id:prior.o.id,version:prior.o.version||1,
            ...Object.fromEntries(ticketFields.map(k=>[k,prior.o[k]]))};
          return {...entry,o,prior:ref,kind:diff.length?'conflict':'duplicate',
            reason:diff.length?'同号异值 · '+diff.join('、'):'重复，已跳过'};
        }
        seen.set(orderKey(o),{o,row:entry.row});
        return {...entry,o,kind:'ok',reason:'可导入'};
      } catch(e) { return {...entry,kind:'error',reason:e.message}; }
    });
  }
  function importRows(db, platform, rows, mapping=guess(rows[0]), user, file='粘贴表格', day=today(), keepOnly=false) {
    const all=preview(db,platform,rows,mapping,day);
    const valid=all.filter(x=>x.kind==='ok'), skipped=all.filter(x=>x.kind!=='ok');
    requireThat(valid.length || keepOnly&&skipped.length,'没有可导入的新订单');
    const batch=idOf(db,'IN'), time=now();
    const added=valid.map(x=>({...x.o,id:idOf(db,'T'),state:'draft',version:1,
      source:{batch,file,header:rows[0],raw:x.raw,row:x.row,mapping},
      log:[{time,user,action:'导入',note:batch+' · 第 '+x.row+' 行'}]}));
    db.orders.unshift(...added);
    if(skipped.length){
      const newIds=new Map(added.map(o=>[o.source.row,o.id]));
      for(const x of skipped)if(x.prior && !x.prior.id)x.prior.id=newIds.get(x.prior.row);
      (db.issues??=[]).unshift({batch,time,user,platform,file,header:rows[0],mapping,skipped});
    }
    return added;
  }
  function issueDetail(db,key) {
    const [batch,row]=key.split(':');
    const group=db.issues?.find(g=>g.batch===batch), x=group?.skipped.find(s=>s.row===+row);
    requireThat(x,'未找到问题行');
    const order=x.prior&&db.orders.find(o=>o.id===x.prior.id);
    let delta=null;
    // 仅候选。原票和售票日必须相同，累计数严格增加，且预览后未发生新的退款。
    if(x.kind==='conflict' && !x.resolution && order && order.version===x.prior.version &&
       orderKey(order)===orderKey(x.o) && ticketFields.slice(0,4).every(k=>x.o[k]===order[k]) &&
       x.o.rq>order.rq && x.o.ra>order.ra){
      delta={qty:x.o.rq-order.rq,amount:x.o.ra-order.ra};
    }
    return {group,x,order,delta};
  }
  function resolveIssue(db,key,user,reason,applyRefund=false) {
    const {group,x,order,delta}=issueDetail(db,key);
    requireThat(!x.resolution && x.kind!=='duplicate','该行已处理');
    const note=clean(reason,'核对说明',100);
    if(applyRefund){
      requireThat(delta,'原单有变化或不符合累计退款条件，请重新比对');
      refund(db,order.id,delta.qty,decimal(delta.amount),note,user);
      const log=order.log.at(-1);
      log.note+=' · '+group.batch+' 第 '+x.row+' 行';
      log.evidence=key;
    }
    x.resolution={time:now(),user,note,action:applyRefund?'已登记差额':'保留原账',version:order?.version};
    return order?.id;
  }
  function summary(orders) {
    const qty=sum(orders,o=>o.qty), amount=sum(orders,o=>o.amount);
    const rq=sum(orders,o=>o.rq), ra=sum(orders,o=>o.ra);
    return {qty,amount,rq,ra,count:orders.length,net:amount-ra,sold:qty-rq,refunds:orders.filter(o=>o.rq).length};
  }
  // 跨日队列只合并可以一起办理的记录，后续操作仍使用精确订单 ID。
  function workGroups(orders,user,mode='',query='',match='code') {
    const groups=new Map();
    const term=query.trim().toUpperCase();
    for(const o of orders){
      if(term){
        const found=match==='batch'?o.source.batch.toUpperCase()===term:match==='contains'?
          [o.code,o.ticket,o.source.batch,o.source.file,o.submitter].some(v=>v?.toUpperCase().includes(term)):
          o.code.toUpperCase()===term;
        if(!found)continue;
      }
      const stage=o.handed===o.version?'done':o.state;
      if(mode==='mine' ? stage!=='pending'||o.submitter===user :
         mode==='open' ? stage==='done' : mode && stage!==mode)continue;
      const actor=o.submitter||o.log.at(-1).user;
      const key=JSON.stringify([o.day,o.platform,o.source.batch,stage,actor]);
      if(!groups.has(key))groups.set(key,{day:o.day,platform:o.platform,batch:o.source.batch,stage,actor,orders:[]});
      groups.get(key).orders.push(o);
    }
    return [...groups.values()].sort((a,b)=>a.day.localeCompare(b.day));
  }
  function orderOf(db,id) {
    const o=db.orders.find(x=>x.id===id);
    requireThat(o,'未找到订单');
    return o;
  }
  function refund(db,id,qty,amount,reason,user,request='') {
    const o=orderOf(db,id), rq=integer(qty), ra=money(amount), note=clean(reason,'退款原因',120);
    const key=request?clean(request,'平台退款单号',60):'';
    if(key)requireThat(!o.log.some(l=>l.refundKey===key),'此订单已登记该退款单号，请核对退款记录');
    validRefund(o.qty-o.rq,o.amount-o.ra,rq,ra);
    o.rq+=rq; o.ra+=ra; o.version++; o.state='draft'; o.submitter=null;
    o.log.push({time:now(),user,action:'退款后待提交',qty:rq,amount:ra,version:o.version,refundKey:key,
      note:'退 '+rq+' 张 / ¥'+decimal(ra)+' · '+note+(key?' · 退款单 '+key:'')});
    return o;
  }
  // 只采信结构化的登记记录。导入累计数和旧日志不按导入日倒推。
  function refundJournal(db){
    const registered=[],undated=[];
    for(const order of db.orders){
      const logs=order.log.filter(l=>l.action==='退款后待提交');
      const rows=logs.filter(l=>{
        if(!Number.isSafeInteger(l.qty)||l.qty<=0||!Number.isSafeInteger(l.amount)||l.amount<=0||
          !Number.isSafeInteger(l.version)||l.version<2||l.version>order.version)return false;
        try{return dateOf(l.time)===l.time.slice(0,10);}catch{return false;}
      });
      const qty=order.rq-sum(rows,l=>l.qty),amount=order.ra-sum(rows,l=>l.amount);
      if(qty<0||amount<0||(qty===0)!==(amount===0)||new Set(rows.map(l=>l.version)).size!==rows.length){
        undated.push({order,qty:order.rq,amount:order.ra,note:'登记明细与累计不符，整单待核'});
        continue;
      }
      if(qty)undated.push({order,qty,amount,note:'导入累计或旧记录，缺少逐笔登记信息'});
      for(const l of rows)registered.push({...l,order});
    }
    registered.sort((a,b)=>b.time.localeCompare(a.time)||b.version-a.version);
    return {registered,undated};
  }
  function refundRows(list){
    return [['口径','本机登记时间','来源平台','平台订单号','原售票日','退票张数','退款金额(元)','登记后版本','平台退款单号','经办人','差额证据批号及行','原单导入批号','来源文件','源行号','说明'],
      ...list.map(r=>{
        const o=r.order;
        return [r.time?'本机退款登记':'未归日累计待核',r.time,o.platform,o.code,o.day,r.qty,decimal(r.amount),r.version,
          r.refundKey,r.user,r.evidence,o.source.batch,o.source.file,o.source.row,r.note];
      })];
  }
  function review(db,ids,action,user,note='') {
    const rows=[...new Set(ids)].map(id=>orderOf(db,id));
    requireThat(rows.length,'请先勾选订单');
    requireThat(['submit','approve','reject'].includes(action),'未知操作');
    const submitting=action==='submit';
    for (const o of rows) {
      requireThat(submitting ? ['draft','rejected'].includes(o.state) : o.state==='pending', '订单状态有变化，请重新选择');
      requireThat(submitting || o.submitter!==user,'请切换经办人，提交人不能自行复核');
    }
    if (action==='reject') note=clean(note,'退回原因',120);
    const time=now();
    for (const o of rows) {
      o.state={submit:'pending',approve:'approved',reject:'rejected'}[action];
      if (submitting) o.submitter=user;
      o.log.push({time,user,action:{submit:'提交复核',approve:'通过复核',reject:'退回'}[action],note});
    }
  }
  const exportHead=['售票日期','来源平台','平台订单号','票种','原张数','原票款(元)','退票数','退款(元)','净张数','净票款(元)','复核状态','提交人','复核人','版本','导入批号','来源文件','源行号'];
  const ticketRow = o=>[o.day,o.platform,o.code,o.ticket,o.qty,decimal(o.amount),o.rq,decimal(o.ra),o.qty-o.rq,
    decimal(o.amount-o.ra),states[o.state],o.submitter||'',o.state==='approved'?o.log.findLast(l=>l.action==='通过复核')?.user:'',o.version,o.source.batch,o.source.file,o.source.row];
  function groupRows(orders, byTicket=false) {
    const map=new Map();
    for (const o of orders) {
      const key=JSON.stringify([o.day,o.platform,byTicket?o.ticket:'']);
      if(!map.has(key)) map.set(key,[]);
      map.get(key).push(o);
    }
    return [...map.values()].map(list=>({day:list[0].day,platform:list[0].platform,ticket:byTicket?list[0].ticket:'',...summary(list)}));
  }
  function handover(db,ids,user,receiver) {
    const orders=[...new Set(ids)].map(id=>orderOf(db,id));
    requireThat(orders.length && orders.every(o=>o.state==='approved'),'仅可交接已复核的订单');
    requireThat(orders.every(o=>o.handed!==o.version),'包含当前版本已交接的订单，请从交接记录核验下载');
    const record={receiver:clean(receiver,'接收方',40),user,time:now(),token:uniqueKey(), ...summary(orders),
      rows:orders.map(ticketRow), id:idOf(db,'J')};
    db.exports.unshift(record);
    for(const o of orders) {
      o.handed=o.version;
      o.log.push({time:record.time,user,action:'导出交接表',note:record.id+' · '+record.receiver+' · v'+o.version});
    }
    return record;
  }
  // 旧存档的 21 列原表保持原样。新版同时标明每行来源和整份文件的覆盖范围。
  const sheetHead=[...exportHead,'交接单','导出时间','交接人','接收方'];
  const versionHead=[...sheetHead,'核验码','覆盖原交接单','原单核验码','复用提示'];
  const reuseHint='复用前到原台账「复核交接」核验整表，按平台和订单号覆盖，禁止累加';
  const rowKey=row=>orderKey({platform:row[1],code:row[2]});
  function sheetRow(row,source,root,legacy=false) {
    const cols=[...row,source.id,source.time,source.user,source.receiver];
    return legacy?cols:[...cols,source.token||'',root.id,root.token||'',reuseHint];
  }
  function handoverRows(record) {
    return [record.token?versionHead:sheetHead,...record.rows.map(row=>sheetRow(row,record,record,!record.token))];
  }
  function sheetIndex(db) {
    const orders=new Map(db.orders.map(o=>[orderKey(o),o])), records=new Map(), latest=new Map();
    for (const record of db.exports) {
      const byKey=new Map();
      for(const row of record.rows) {
        const key=rowKey(row);
        byKey.set(key,row);
        if(!latest.has(key) && orders.get(key)?.version===row[13]) latest.set(key,{record,row});
      }
      records.set(record.id,{record,byKey});
    }
    return {orders,records,latest};
  }
  function inspectSheet(db,id,index=sheetIndex(db),sources=null) {
    const record=index.records.get(id)?.record;
    requireThat(record,'本机无此交接单，请回到原浏览器和原存档核验');
    const entries=record.rows.map((original,i)=>{
      const key=rowKey(original), o=index.orders.get(key), issued=index.latest.get(key);
      const row=sources?.[i]||original;
      const ready=!!(o && o.state==='approved' && o.handed===o.version && issued &&
        JSON.stringify(issued.row)===JSON.stringify(ticketRow(o)));
      return {original,row,o,issued,ready,stale:!ready||row[13]!==o.version,
        changed:!ready||original[13]!==o.version};
    });
    const complete=entries.every(e=>e.ready);
    const signature=complete?entries.map(e=>e.o.version).join(','):'';
    return {record,entries,complete,signature,changed:entries.filter(e=>e.changed).length,
      stale:entries.filter(e=>e.stale).length,ack:record.acks?.find(a=>a.signature===signature),
      net:sum(entries,e=>money(e.row[9],true)),sold:sum(entries,e=>e.row[8]),
      current:summary(entries.map(e=>e.o).filter(Boolean))};
  }
  function reuseRows(db,id) {
    const view=inspectSheet(db,id);
    requireThat(view.complete,'整表暂停复用，须先完成全部订单的复核与交接');
    if(!view.changed && view.record.token)return handoverRows(view.record);
    return [versionHead,...view.entries.map(e=>sheetRow(e.issued.row,e.issued.record,view.record))];
  }
  function verifySheet(db,text) {
    const rows=parseTable(text,true),legacy=rows[0].length===sheetHead.length;
    const originalId=rows[1][legacy?17:22], index=sheetIndex(db);
    const root=index.records.get(originalId)?.record;
    requireThat(root,'原台账找不到此表，请选本机交接 CSV，不可凭相似单号复用');
    const mismatch='文件与交接快照不符，请核对存档、表头、顺序、行数与内容，勿使用改写过的表格';
    requireThat(rows.length===root.rows.length+1 && (!legacy||!root.token),mismatch);
    const sources=root.rows.map((base,i)=>{
      const source=index.records.get(rows[i+1][17]), row=source?.byKey.get(rowKey(base));
      requireThat(row && row[13]>=base[13] && (!legacy||source.record===root),mismatch);
      return {record:source.record,row};
    });
    const expected=[legacy?sheetHead:versionHead,...sources.map(s=>sheetRow(s.row,s.record,root,legacy))];
    // 比对原始导出，避免电子表格改写长单号、吞前导零、重复或删行仍被当作完整文件。
    const normalize=s=>s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'');
    requireThat(normalize(text)===normalize(csv(expected)),mismatch);
    return inspectSheet(db,originalId,index,sources.map(s=>s.row));
  }
  function acknowledge(db,id,signature,contact,user) {
    const v=inspectSheet(db,id);
    requireThat(v.changed && v.complete && v.signature===signature,'版本已变或未交接完成，请重新核验');
    requireThat(!v.ack,'此范围已登记换版回执');
    const ack={signature,contact:clean(contact,'接收人',40),user,time:now()};
    (v.record.acks??=[]).unshift(ack);
    return ack;
  }
  function life(lot,day=today()) {
    const days=lot.expiry?Math.round((Date.parse(lot.expiry)-Date.parse(day))/86400000):Infinity;
    return {days,kind:days<0?'expired':days<=7?'near':'normal',
      label:days<0?'已过期':days===0?'今日到期':days<=7?'剩 '+days+' 天':lot.expiry?'正常':'无效期'};
  }
  const itemOf=(db,sku)=>db.items.find(i=>i.sku===sku);
  const lotOf=(db,id)=>db.lots.find(x=>x.id===id);
  // 以入账顺序复算，秒级时间相同或跨日时也不按显示时间重新排序。
  function auditStock(db) {
    const lots=new Map(db.lots.map(l=>[l.id,{lot:l,ledger:0,held:0,trail:[],issues:[]}]));
    // 实物已退回，未经判定的数量仍计在原批账面。按入账顺序重算隔离余额。
    const inspections=new Map();
    const receipts=new Map(), orphans=[];
    const pair=(ref,lot)=>JSON.stringify([ref,lot]);
    for(const s of db.sales){
      const total=sum(s.lines,l=>l.qty*l.price);
      for(const line of s.lines){
        const a=lots.get(line.lot), key=pair(s.id,line.lot);
        if(!a){orphans.push(s.id+' 找不到批次 '+line.lot);continue;}
        if(receipts.has(key)||line.sku!==a.lot.sku||line.returned<0||line.returned>line.qty||total!==s.amount)
          a.issues.push(s.id+' 小票批次、数量或金额异常');
        receipts.set(key,{a,s,line,sold:0,returned:0});
      }
    }
    for(let i=db.moves.length-1;i>=0;i--){
      const m=db.moves[i],a=lots.get(m.lot);
      if(!a){orphans.push(m.id+' 找不到批次 '+m.lot);continue;}
      const before=a.ledger,errors=[];
      a.ledger+=m.delta;
      if(m.sku!==a.lot.sku)errors.push('商品不符');
      if(!Number.isInteger(m.delta)||a.ledger<0||a.ledger!==m.balance)errors.push('结存不符');
      if(m.type==='销售'||m.type==='退货'){
        const r=receipts.get(pair(m.ref,m.lot));
        if(!r)errors.push('找不到原小票行');
        else{
          if(m.type==='销售'){
            r.sold-=m.delta;
            if(m.delta>=0 || life(a.lot,m.time.slice(0,10)).days<0)errors.push('售出数量或效期异常');
          }else{
            r.returned+=m.delta;
            if(m.delta<=0||r.returned>r.sold)errors.push('退货数量异常');
          }
          if(m.amount!==-m.delta*r.line.price)errors.push('收支与原价不符');
        }
      }
      if(m.type==='退货'&&m.hold){
        if(m.hold!==true||!m.key||inspections.has(m.id))errors.push('待检退货凭证异常');
        inspections.set(m.id,{source:m,decision:null});
        a.held+=m.delta;
      }
      if(m.type==='退货验收'){
        const task=inspections.get(m.source);
        const src=task?.source;
        if(!src||task.decision||src.ref!==m.ref||src.lot!==m.lot||src.key!==m.key||
           !Number.isInteger(m.release)||m.release<0||m.delta>0||m.release-m.delta!==src.delta||
           m.amount!==0||!m.user||m.user===src.user||!m.note||
           (m.release>0&&life(a.lot,m.time.slice(0,10)).days<0)){
          errors.push('验收凭证、数量、人员或效期异常');
        }else{
          task.decision=m;
          a.held-=src.delta;
        }
      }
      if(a.held<0||a.ledger<a.held)errors.push('待检库存被占用');
      if(['盘平','盘盈','盘亏'].includes(m.type)&&(m.countedHeld??0)!==a.held)
        errors.push('隔离区实盘与退货待检不符');
      if(errors.length)a.issues.push(m.id+' '+errors.join('、'));
      a.trail.push({m,before,expected:a.ledger,held:a.held,errors});
    }
    for(const {a,s,line,sold,returned} of receipts.values()){
      if(sold!==line.qty||returned!==line.returned)a.issues.push(s.id+' 售退与小票不符');
    }
    for(const a of lots.values()){
      a.diff=a.lot.stock-a.ledger;
      if(a.diff!==0)a.issues.push('账面与流水相差 '+a.diff+' 件');
    }
    const flagged=[...lots.values()].filter(a=>a.issues.length);
    return {lots,flagged,orphans,inspections};
  }
  function checkLots(db,ids) {
    const audit=auditStock(db);
    for(const id of ids){
      const a=audit.lots.get(id);
      requireThat(a && !a.issues.length,(a?.lot.batch||id)+' 流水异常，请在批次库存核对后再操作');
    }
  }
  function traceRows(db,id) {
    const a=auditStock(db).lots.get(id);
    requireThat(a,'批次不存在');
    const l=a.lot;
    return [['商品编码','批次','效期','库存流水号','时间','类型','关联单号','业务流水号','推算期初','变动','推算结存','记录结存','收支(元)','经办人','说明','逐笔核对','当前账面','当前账面减流水','批次核对','当笔后待检','关联退货凭证','验收放行','隔离区实盘','非待检实盘'],
      ...a.trail.map(({m,before,expected,held,errors})=>[l.sku,l.batch,l.expiry,m.id,m.time,m.type,m.ref,m.key||'',before,m.delta,expected,m.balance,m.amount/100,m.user,m.note,
        errors.join('、')||'一致',l.stock,a.diff,a.issues.length?'待核':'一致',held,m.source,m.release,m.countedHeld,m.countedHeld===undefined?'':m.balance-m.countedHeld])];
  }
  function move(db,lot,delta,type,user,ref,note,amount=0,time=now()) {
    lot.stock+=delta;
    const entry={id:idOf(db,'M'),lot:lot.id,sku:lot.sku,delta,balance:lot.stock,type,user,ref,note,amount,time};
    db.moves.unshift(entry);
    return entry;
  }
  function receive(db,input,user,day=today()) {
    const sku=clean(input.sku,'商品编码',24).toUpperCase();
    requireThat(/^[A-Z0-9-]+$/.test(sku),'商品编码仅支持英文字母、数字和短横线');
    const item=itemOf(db,sku);
    const name=item?.name || clean(input.name,'商品名称',24);
    const price=item?.price || money(input.price);
    const batch=clean(input.batch,'批次号',32).toUpperCase();
    const qty=integer(input.qty), cost=money(input.cost,true);
    const expiry=input.expiry ? dateOf(input.expiry) : '';
    requireThat(!expiry || expiry>=day,'已过期商品禁止进货');
    requireThat(!db.lots.some(l=>l.sku===sku&&l.batch===batch),'该商品已有同名批次，请核对批次号');
    const supplier=clean(input.supplier,'供货方',40);
    if(!item) db.items.push({sku,name,price,art:'box'});
    const lot={id:idOf(db,'B'),batch,sku,cost,stock:0,expiry,supplier,day};
    db.lots.push(lot);
    move(db,lot,qty,'进货',user,lot.id,supplier,-cost*qty,day+now().slice(10));
    return lot;
  }
  const sellable=(a,day=today())=>a.issues.length||life(a.lot,day).days<0?0:a.lot.stock-a.held;
  // 收银读到的 stock 为可分配数。实际扣库始终以批次 ID 找回账面实物。
  const available=(db,sku,day=today(),audit=auditStock(db))=>db.lots.filter(l=>l.sku===sku&&sellable(audit.lots.get(l.id),day)>0)
    .map(l=>{const {held}=audit.lots.get(l.id);return held?{...l,held,stock:l.stock-held}:l;})
    .sort((a,b)=>(a.expiry||'9999-12-31').localeCompare(b.expiry||'9999-12-31')||a.day.localeCompare(b.day)||a.id.localeCompare(b.id));
  const stockOf=(db,sku,day=today())=>sum(available(db,sku,day),l=>l.stock);
  function planSale(db,cart,day=today(),picks=null) {
    const lines=[],audit=auditStock(db);
    requireThat(Object.keys(cart).length,'请先添加商品');
    if(picks){
      for(const [id,n] of Object.entries(picks)){
        if(!integer(n,true))continue;
        const lot=lotOf(db,id);
        requireThat(lot && Object.hasOwn(cart,lot.sku),'所选批次不属于本单商品');
        requireThat(!audit.lots.get(id).issues.length,lot.batch+' 流水异常，暂停扣库');
        requireThat(life(lot,day).days>=0,lot.batch+' 已过期，禁止销售');
        const free=sellable(audit.lots.get(id),day);
        requireThat(n<=free,lot.batch+' 库存不足，扣除待检后仅余 '+free+' 件');
      }
    }
    for (const [sku,value] of Object.entries(cart)) {
      const item=itemOf(db,sku);
      requireThat(item,'未知商品编码');
      let need=integer(value);
      for (const lot of available(db,sku,day,audit)) {
        const qty=picks?integer(picks[lot.id]??0,true):Math.min(need,lot.stock);
        if(!qty)continue;
        lines.push({sku,lot:lot.id,qty,price:item.price,returned:0});
        need-=qty;
        if(!picks&&!need) break;
      }
      requireThat(!picks||!need,item.name+' 实选批次合计应为 '+value+' 件，当前 '+(Number(value)-need)+' 件');
      requireThat(!need,item.name+' 可售库存不足，还差 '+need+' 件');
    }
    const amount=sum(lines,l=>l.price*l.qty);
    requireThat(amount<=999999999,'单笔超过 9,999,999.99 元，请分单结算');
    return {lines,amount};
  }
  function businessKey(value) {
    const key=clean(value,'流水号',64);
    requireThat(/^[A-Za-z0-9][A-Za-z0-9_.:/-]*$/.test(key),'流水号需以字母或数字开头，可含 - _ . : /');
    return key;
  }
  const saleByKey=(db,key)=>db.sales.find(s=>s.key===key||s.id===key);
  const quantities=(obj,zero=false)=>JSON.stringify(Object.keys(obj).sort().map(k=>[k,integer(obj[k],zero)]).filter(a=>a[1]));
  // 先认原请求，再计算现有库存。重试时原批次可能已售罄，或已过到期日。
  function replaySale(db,cart,method,paid,key,picks=null) {
    const prior=saleByKey(db,businessKey(key));
    if(!prior)return null;
    const sold={},lots={};
    for(const l of prior.lines){
      sold[l.sku]=(sold[l.sku]||0)+l.qty;
      lots[l.lot]=l.qty;
    }
    requireThat(method===prior.method && (method!=='现金'||money(paid)===prior.cash) &&
      quantities(cart)===quantities(sold) && (!picks||quantities(picks,true)===quantities(lots)),
      '流水号已用于 '+prior.id+'，商品、批次或收款信息不一致，未扣库。请核对原小票');
    return prior;
  }
  function sell(db,cart,user,method='扫码',paid='',day=today(),request=uniqueKey(),picks=null) {
    const key=businessKey(request), prior=replaySale(db,cart,method,paid,key,picks);
    if(prior)return prior;
    requireThat(!/^S\d+$/i.test(key),'S 加纯数字为本机小票号，请使用其他收银流水号');
    const {lines,amount}=planSale(db,cart,day,picks);
    requireThat(['扫码','现金','银行卡'].includes(method),'收款方式无效');
    const cash=method==='现金'?money(paid):amount;
    requireThat(cash>=amount,'实收不足，请核对金额');
    const sale={id:idOf(db,'S'),lines,amount,time:day+now().slice(10),user,method,cash,key,manual:!!picks};
    db.sales.unshift(sale);
    for(const line of lines) {
      const m=move(db,lotOf(db,line.lot),-line.qty,'销售',user,sale.id,method+(picks?' · 按实物选批':''),line.qty*line.price,sale.time);
      m.key=key;
    }
    return sale;
  }
  function returnGoods(db,saleId,index,count,reason,user,request=uniqueKey(),hold=false) {
    const sale=db.sales.find(s=>s.id===saleId), qty=integer(count), note=clean(reason,'退货原因',100);
    const line=sale?.lines[index];
    requireThat(typeof hold==='boolean','请选择完好回库或隔离待检');
    const key=businessKey(request),prior=db.moves.find(m=>m.type==='退货'&&m.key===key);
    if(prior){
      requireThat(prior.ref===saleId && prior.lot===line?.lot && prior.delta===qty && prior.note===note && !!prior.hold===hold,
        '退货流水号已用，原小票、批次、数量、去向或说明不一致，请查原退货');
      return -prior.amount;
    }
    requireThat(line && line.qty-line.returned>=qty,'退货数量超过该批次可退数量');
    const lot=lotOf(db,line.lot);
    requireThat(lot && lot.stock+qty<=99999,'原批次库存将超过 99999，请核对');
    checkLots(db,[lot.id]);
    line.returned+=qty;
    const entry=move(db,lot,qty,'退货',user,saleId,note,-qty*line.price);
    entry.key=key;
    if(hold)entry.hold=true;
    return qty*line.price;
  }

  // 一笔待检退货只能验收一次。留在原批的合格品不再入库，只有报损品离开实物账。
  function inspectReturn(db,id,release,loss,reason,user){
    const audit=auditStock(db),task=audit.inspections.get(id);
    requireThat(task,'未找到待检退货，请按原小票核实');
    const {source:s,decision}=task,a=audit.lots.get(s.lot);
    const ok=integer(release,true),bad=integer(loss,true),note=clean(reason,'验收依据',100);
    requireThat(!a.issues.length,'批次流水异常，请在盘点核对中回查');
    if(decision){
      requireThat(decision.release===ok&&decision.delta===-bad&&decision.note===note,
        '本笔已验收且内容不一致，请查看原验收凭证，勿重复报损');
      return {entry:decision,replay:true};
    }
    requireThat(people.includes(user)&&user!==s.user,'请切换另一名经办人验收，退货人不能自验');
    requireThat(ok+bad===s.delta,'放行和报损合计须为 '+s.delta+' 件，未核实请保留待检');
    const time=now();
    requireThat(!ok||life(a.lot,time.slice(0,10)).days>=0,'原批次已过期，不可放行。请继续隔离或核实报损');
    const entry=move(db,a.lot,bad?-bad:0,'退货验收',user,s.ref,note,0,time);
    Object.assign(entry,{source:s.id,key:s.key,release:ok});
    return {entry,replay:false};
  }
  function inspectionRows(db,day=today()){
    const audit=auditStock(db);
    return [['原小票','退货流水号','退货凭证','商品编码','名称','原批次','效期','退货时间','退货人','退货说明','退回件数','退款(元)','待检件数','放行件数','验收报损件数','验收凭证','验收时间','验收人','验收依据','状态','核对日','当前批次账面','当前批次可售','验收收支(元)'],
      ...Array.from(audit.inspections.values(),({source:s,decision:m})=>{
        const a=audit.lots.get(s.lot),l=a.lot;
        return [s.ref,s.key,s.id,s.sku,itemOf(db,s.sku)?.name,l.batch,l.expiry,s.time,s.user,s.note,s.delta,
          decimal(-s.amount),m?0:s.delta,m?.release??0,m?-m.delta:0,m?.id,m?.time,m?.user,m?.note,
          a.issues.length?'流水待核':m?'已验收':'隔离待检',day,l.stock,sellable(a,day),0];
      })];
  }
  // 两班共用交班时刻，临界秒只计入下一班。消费按小票计笔，退货按每次实际回补计笔。
  function shiftReport(db,start,end,operator=''){
    const minute=value=>{
      requireThat(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value),'请选择完整的起止日期和时间');
      dateOf(value);
      return value.replace('T',' ')+':00';
    };
    const from=minute(start),until=minute(end);
    requireThat(from<until,'结束时间须晚于开始时间，跨午夜请选次日');
    const receipts=new Map(db.sales.map(s=>[s.id,s])),items=new Map(db.items.map(i=>[i.sku,i]));
    const audit=auditStock(db),entries=new Map(),methods=new Map();
    let sales=0,returns=0,saleCount=0,returnCount=0,sold=0,returned=0;
    for(const m of db.moves){
      if(!['销售','退货'].includes(m.type)||m.time<from||m.time>=until||operator&&operator!==m.user)continue;
      const isSale=m.type==='销售',s=receipts.get(m.ref),id=isSale?m.ref:m.id;
      const method=isSale?s?.method||'未记录':'退回方式未记录';
      const a=audit.lots.get(m.lot);
      if(!entries.has(id)){
        entries.set(id,{id,type:m.type,ref:m.ref,user:m.user,time:m.time,method,key:m.key||(isSale?s?.key:'')||id,
          qty:0,amount:0,lines:[],flagged:false});
        if(isSale)saleCount++;else returnCount++;
      }
      const e=entries.get(id);
      if(!s||!a||a.issues.length||isSale&&(s.time!==m.time||s.user!==m.user))e.flagged=true;
      e.qty+=Math.abs(m.delta);
      e.amount+=m.amount;
      e.lines.push({m,batch:a?.lot.batch||'缺失批次',name:items.get(m.sku)?.name||m.sku});
      if(isSale){
        sales+=m.amount;sold-=m.delta;
        methods.set(method,(methods.get(method)||0)+m.amount);
      }else{
        returns-=m.amount;returned+=m.delta;
      }
    }
    const list=[...entries.values()].sort((a,b)=>b.time.localeCompare(a.time));
    const flagged=list.some(e=>e.flagged)||!!(audit.flagged.length||audit.orphans.length);
    return {from,until,operator,list,saleCount,returnCount,sold,returned,sales,returns,methods,net:sales-returns,flagged};
  }
  function shiftRows(report){
    return [['起始(含)','结束(不含)','筛选经办人','登记时间','经办人','类型','业务流水号','原小票','方式','库存流水号','商品编码','商品','批次','销售净件数','销售净额(元)','备注','核对提示'],
      ...report.list.flatMap(e=>e.lines.map(({m,batch,name})=>[report.from,report.until,report.operator||'全部',m.time,m.user,
        m.type,e.key,m.ref,e.method,m.id,m.sku,name,batch,-m.delta,m.amount/100,m.note,
        e.flagged?'本笔待核':report.flagged?'全库存在异常，另核':'本机登记']))];
  }
  function receiptRows(db,id) {
    const sale=db.sales.find(s=>s.id===id);
    requireThat(sale,'未找到小票');
    const moves=db.moves.filter(m=>m.ref===id && ['销售','退货'].includes(m.type)).reverse();
    // 待检票的收支行数不变，验收作为对应退货行的附列，避免重复汇总退款。
    const audit=moves.some(m=>m.hold)?auditStock(db):null;
    const extra=audit?['导出时退货状态','待检件数','验收放行','验收报损','验收凭证']:[];
    return [['小票号','收银流水号','库存流水号','时间','类型','商品编码','名称','批次','到期日','原单价(元)','库存变动','批次结存','收支(元)','经办人','收款方式','退货流水号','备注',...extra],
      ...moves.map(m=>{
        const l=sale.lines.find(line=>line.lot===m.lot), lot=lotOf(db,m.lot);
        const check=audit?.inspections.get(m.id)?.decision;
        const status=m.hold?[audit.lots.get(m.lot).issues.length?'流水待核':check?'已验收':'隔离待检',
          check?0:m.delta,check?.release??0,check?-check.delta:0,check?.id]:extra.map(()=>null);
        return [id,sale.key||id,m.id,m.time,m.type,m.sku,itemOf(db,m.sku).name,lot.batch,lot.expiry,
          decimal(l.price),m.delta,m.balance,m.amount/100,m.user,sale.method,m.type==='退货'?m.key||m.id:'',m.note,...status];
      })];
  }
  function adjustLot(db,id,count,reason,user,request,loss,countedHeld) {
    const lot=lotOf(db,id), qty=integer(count,!loss), note=clean(reason,loss?'报损原因':'盘点说明',100);
    requireThat(lot,'批次不存在');
    const key=businessKey(request);
    const prior=db.moves.find(m=>m.key===key && (loss?m.type==='报损':['盘盈','盘亏','盘平'].includes(m.type)));
    if(prior){
      requireThat(prior.lot===id && (loss?-prior.delta:prior.balance)===qty && prior.note===note &&
        prior.countedHeld===countedHeld,'库存调整流水号已使用，内容不一致');
      return prior.delta;
    }
    checkLots(db,[id]);
    requireThat(!loss||lot.stock>=qty,'报损数量超过该批次库存');
    const held=auditStock(db).lots.get(id).held;
    if(!loss)requireThat((countedHeld??0)===held,'隔离区应有 '+held+' 件，请核对退货验收记录与实物，勿直接调账');
    requireThat((loss?lot.stock-qty:qty)>=held,'本批有 '+held+' 件待检。实盘请计入隔离区，待检报损请从退货验收办理');
    const diff=loss?-qty:qty-lot.stock;
    const entry=move(db,lot,diff,loss?'报损':diff>0?'盘盈':diff<0?'盘亏':'盘平',user,lot.id,note);
    entry.key=key;
    if(countedHeld!==undefined)entry.countedHeld=countedHeld;
    return diff;
  }
  const countLot=(db,id,count,reason,user,request=uniqueKey())=>adjustLot(db,id,count,reason,user,request,false);
  function countZones(db,id,shelf,isolated,reason,user,request=uniqueKey()){
    const held=integer(isolated,true);
    return adjustLot(db,id,integer(shelf,true)+held,reason,user,request,false,held);
  }
  const writeOff=(db,id,count,reason,user,request=uniqueKey())=>adjustLot(db,id,count,reason,user,request,true);
  const sample=(index,day,issues=false)=>{
    const order=['MT','XC','DY','CK'][index]+day.replaceAll('-','').slice(2);
    const h=templates[index], map=guess(h);
    const rows=[[order+'8301',day,'成人票',2,'120.00',0,0],
                [order+'8302',day,'亲子套票',1,'98.00',0,0],
                [order+'8303',day,'优待票',3,'90.00',1,'30.00']];
    if(issues) rows.push([...rows[0]],[...rows[1].slice(0,4),120,0,0],[order+'8304',day,'成人票',-1,60,0,0]);
    return [h,...rows.map(row=>h.map((_,i)=>String(row[map.indexOf(i)])))];
  };
  function seed(day=today()) {
    const db={schema:1,seq:100,orders:[],exports:[],items:[],lots:[],moves:[],sales:[],day};
    const names=['成人票','亲子套票','优待票','家庭套票','游船联票','团队票'];
    const prices=[60,98,30,158,88,45];
    for(let n=0;n<24;n++) {
      const i=[0,1,2,3,0,2,1,0,3,1,0,2][n%12], type=[0,1,0,2,3,4,5,0,1,4,2,3][n%12];
      const q=[2,1,3,2,1,2,36,4,1,2,3,2,5,2,2,6,3,4,28,3,2,2,4,1][n];
      const r=[2,10,17].includes(n)?1:0;
      const h=templates[i], m=guess(h), p=platforms[i];
      const values=[['MT','XC','DY','CK'][i]+day.slice(2).replaceAll('-','')+(3826-n*17),day,names[type],q,prices[type]*q,r,prices[type]*r];
      const [o]=importRows(db,p,[h,h.map((_,k)=>String(values[m.indexOf(k)]))],m,'林晓',p+'票务示例.csv',day);
      if(n%4>0) review(db,[o.id],'submit','周宁');
      if(n%4===3 || n%4===2) review(db,[o.id],'approve','林晓');
    }
    db.orders.reverse();
    const goods=[
      ['YL001','永联山泉水',3,1,'water',3,2],['YL002','桂花乌龙茶',8,4,'tea',18,5],
      ['YL003','海棠糕',12,7,'cake',9,1],['YL004','永联鲜牛奶',6,3.5,'milk',6,-1],
      ['YL005','水乡冰箱贴',18,8,'magnet',30,null],['YL006','桂花米酒',28,15,'wine',15,40],
      ['YL007','鱼米之乡帆布袋',35,17,'bag',12,null],['YL008','桃酥礼盒',38,23,'gift',7,18]
    ];
    for(const [sku,name,price,cost,art,qty,days] of goods) {
      receive(db,{sku,name,price,cost,batch:'YL-'+sku.slice(-2)+'A',qty,expiry:days===null?'':shift(day,days),supplier:'永联文旅供销社'},'周宁',shift(day,-12));
      itemOf(db,sku).art=art;
      if(['water','milk','cake'].includes(art))
        receive(db,{sku,cost,batch:'YL-'+sku.slice(-2)+'B',qty:24,expiry:shift(day,30),supplier:'永联文旅供销社'},'周宁',shift(day,-2));
    }
    sell(db,{YL002:2,YL005:1},'周宁','扫码','',day);
    sell(db,{YL003:1,YL007:1},'林晓','现金','50',day);
    return db;
  }
  return {platforms,people,states,fields,templates,today,now,shift,dateOf,requireThat,integer,money,decimal,sum,csv,
    parseTable,guess,preview,importRows,summary,orderOf,refund,review,exportHead,ticketRow,groupRows,handover,handoverRows,
    sheetIndex,inspectSheet,reuseRows,verifySheet,acknowledge,issueDetail,resolveIssue,workGroups,refundJournal,refundRows,
    life,itemOf,lotOf,receive,available,stockOf,planSale,uniqueKey,saleByKey,replaySale,sell,returnGoods,receiptRows,
    auditStock,traceRows,countLot,countZones,writeOff,shiftReport,shiftRows,sample,seed,sellable,inspectReturn,inspectionRows};
})();
if (typeof module!=='undefined') module.exports=Park;
