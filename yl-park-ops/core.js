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
  function csv(rows) {
    return '\uFEFF' + rows.map(row => row.map(x => {
      let v = String(x ?? '');
      if (typeof x === 'string' && /^\s*[=+@\-\t\r]/.test(v)) v = "'"+v;
      return '"'+v.replaceAll('"','""')+'"';
    }).join(',')).join('\r\n');
  }
  function parseTable(input) {
    const text = input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    requireThat(text.length < 1000000, '请拆分成小于 1 MB 的表格');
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
    requireThat(rows.length<=1001 && rows[0].length<=50,'每次最多 1000 行、50 列');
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
    const seen = new Map(db.orders.map(o=>[orderKey(o),o]));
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
          const same=ticketFields.every(k=>o[k]===prior[k]);
          return {...entry,o,kind:same?'duplicate':'conflict', reason:same?'重复，已跳过':'同号异值，需人工核对'};
        }
        seen.set(orderKey(o),o);
        return {...entry,o,kind:'ok',reason:'可导入'};
      } catch(e) { return {...entry,kind:'error',reason:e.message}; }
    });
  }
  function importRows(db, platform, rows, mapping, user, file='粘贴表格', day=today()) {
    const valid=preview(db,platform,rows,mapping,day).filter(x=>x.kind==='ok');
    requireThat(valid.length,'没有可导入的新订单');
    const batch=idOf(db,'IN'), time=now();
    const added=valid.map(x=>({...x.o,id:idOf(db,'T'),state:'draft',version:1,
      source:{batch,file,header:rows[0],raw:x.raw,row:x.row,mapping},
      log:[{time,user,action:'导入',note:batch+' · 第 '+x.row+' 行'}]}));
    db.orders.unshift(...added);
    return added;
  }
  function summary(orders) {
    const qty=sum(orders,o=>o.qty), amount=sum(orders,o=>o.amount);
    const rq=sum(orders,o=>o.rq), ra=sum(orders,o=>o.ra);
    return {qty,amount,rq,ra,count:orders.length,net:amount-ra,sold:qty-rq,refunds:orders.filter(o=>o.rq).length};
  }
  function orderOf(db,id) {
    const o=db.orders.find(x=>x.id===id);
    requireThat(o,'未找到订单');
    return o;
  }
  function refund(db,id,qty,amount,reason,user) {
    const o=orderOf(db,id), rq=integer(qty), ra=money(amount), note=clean(reason,'退款原因',120);
    validRefund(o.qty-o.rq,o.amount-o.ra,rq,ra);
    o.rq+=rq; o.ra+=ra; o.version++; o.state='draft'; o.submitter=null;
    o.log.push({time:now(),user,action:'退款后待提交',note:'退 '+rq+' 张 / ¥'+decimal(ra)+' · '+note});
    return o;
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
    const record={receiver:clean(receiver,'接收方',40),user,time:now(), ...summary(orders),
      rows:orders.map(ticketRow), id:idOf(db,'J')};
    db.exports.unshift(record);
    for(const o of orders) {
      o.handed=o.version;
      o.log.push({time:record.time,user,action:'导出交接表',note:record.id+' · '+record.receiver+' · v'+o.version});
    }
    return record;
  }
  function handoverRows(record) {
    return [[...exportHead,'交接单','导出时间','交接人','接收方'],...record.rows.map(row=>
      [...row,record.id,record.time,record.user,record.receiver])];
  }
  function life(lot,day=today()) {
    const days=lot.expiry?Math.round((Date.parse(lot.expiry)-Date.parse(day))/86400000):Infinity;
    return {days,kind:days<0?'expired':days<=7?'near':'normal',
      label:days<0?'已过期':days===0?'今日到期':days<=7?'剩 '+days+' 天':lot.expiry?'正常':'无效期'};
  }
  const itemOf=(db,sku)=>db.items.find(i=>i.sku===sku);
  const lotOf=(db,id)=>db.lots.find(x=>x.id===id);
  function move(db,lot,delta,type,user,ref,note,amount=0,time=now()) {
    lot.stock+=delta;
    db.moves.unshift({id:idOf(db,'M'),lot:lot.id,sku:lot.sku,delta,balance:lot.stock,type,user,ref,note,amount,time});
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
  const available=(db,sku,day=today())=>db.lots.filter(l=>l.sku===sku && l.stock>0 && life(l,day).days>=0)
    .sort((a,b)=>(a.expiry||'9999-12-31').localeCompare(b.expiry||'9999-12-31')||a.day.localeCompare(b.day)||a.id.localeCompare(b.id));
  const stockOf=(db,sku,day=today())=>sum(available(db,sku,day),l=>l.stock);
  function planSale(db,cart,day=today()) {
    const lines=[];
    requireThat(Object.keys(cart).length,'请先添加商品');
    for (const [sku,value] of Object.entries(cart)) {
      const item=itemOf(db,sku);
      requireThat(item,'未知商品编码');
      let need=integer(value);
      for (const lot of available(db,sku,day)) {
        const qty=Math.min(need,lot.stock);
        lines.push({sku,lot:lot.id,qty,price:item.price,returned:0});
        need-=qty;
        if(!need) break;
      }
      requireThat(!need,item.name+' 可售库存不足，还差 '+need+' 件');
    }
    const amount=sum(lines,l=>l.price*l.qty);
    requireThat(amount<=999999999,'单笔超过 9,999,999.99 元，请分单结算');
    return {lines,amount};
  }
  function sell(db,cart,user,method='扫码',paid='',day=today()) {
    const {lines,amount}=planSale(db,cart,day);
    requireThat(['扫码','现金','银行卡'].includes(method),'收款方式无效');
    const cash=method==='现金'?money(paid):amount;
    requireThat(cash>=amount,'实收不足，请核对金额');
    const sale={id:idOf(db,'S'),lines,amount,time:now(),user,method,cash};
    db.sales.unshift(sale);
    for(const line of lines) move(db,lotOf(db,line.lot),-line.qty,'销售',user,sale.id,method,line.qty*line.price,sale.time);
    return sale;
  }
  function returnGoods(db,saleId,index,count,reason,user) {
    const sale=db.sales.find(s=>s.id===saleId), qty=integer(count), note=clean(reason,'退货原因',100);
    const line=sale?.lines[index];
    requireThat(line && line.qty-line.returned>=qty,'退货数量超过该批次可退数量');
    const lot=lotOf(db,line.lot);
    requireThat(lot && lot.stock+qty<=99999,'原批次库存将超过 99999，请核对');
    line.returned+=qty;
    move(db,lot,qty,'退货',user,saleId,note,-qty*line.price);
    return qty*line.price;
  }
  function countLot(db,id,count,reason,user) {
    const lot=lotOf(db,id), stock=integer(count,true), note=clean(reason,'盘点说明',100);
    requireThat(lot,'批次不存在');
    const diff=stock-lot.stock;
    move(db,lot,diff,diff>0?'盘盈':diff<0?'盘亏':'盘平',user,lot.id,note);
    return diff;
  }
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
    life,itemOf,lotOf,receive,available,stockOf,planSale,sell,returnGoods,countLot,sample,seed};
})();
if (typeof module!=='undefined') module.exports=Park;
