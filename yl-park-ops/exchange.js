/* 离线交接只传原范围的版本序列与文件摘要。摘要用于发现文件错配，不作身份认证。 */
'use strict';
const ParkExchange=(P=>{
  const check=P.requireThat;
  const normalize=text=>text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'');
  async function digest(text){
    check(globalThis.crypto?.subtle,'此浏览器无法计算文件摘要，请在原存档核验');
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  }
  // 同一业务行可出现在不同范围的覆盖表中，末三列为覆盖范围，不计入订单凭证。
  const orderKey=row=>JSON.stringify([row[1],row[2].toUpperCase()]);
  const rowStamp=row=>digest(JSON.stringify(row.slice(0,22)));
  async function encode(data){
    const checksum=await digest(JSON.stringify(data));
    return JSON.stringify({data,checksum},null,2);
  }
  async function decode(text,format){
    check(typeof text==='string' && text.length<2000000,'核验文件过大');
    let envelope;
    try{envelope=JSON.parse(text.replace(/^\uFEFF/,''));}catch{}
    const data=envelope?.data;
    check(data?.format===format && envelope.checksum===await digest(JSON.stringify(data)),
      '文件格式或摘要不符，请选择未经修改的核验文件或回执');
    check(/^J\d+$/.test(data.id) && /^[a-f0-9]{32}$/.test(data.token) &&
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(data.time),'交接标识或时间不正确');
    return data;
  }
  const versionMarks=view=>view.entries.map(e=>2*e.o.version+Number(e.ready));
  async function issue(db,id){
    const v=P.inspectSheet(db,id);
    check(v.record.token && v.entries.every(e=>e.o),'旧存档无核验码或缺少原单，请仅在原存档核验');
    return encode({format:'yl-reference-1',id,token:v.record.token,time:P.now(),marks:versionMarks(v),
      replacement:!!v.changed,hash:v.complete?await digest(normalize(P.csv(P.reuseRows(db,id)))):''});
  }
  function compareMarks(known,marks){
    check(!known || known.length===marks.length&&known.every((n,i)=>n<=marks[i]),
      '此核验单落后于本机已知版本，暂停复用，请索取更新的核验单');
  }
  async function verify(db,csv,reference){
    const ref=await decode(reference,'yl-reference-1'),rows=P.parseTable(csv,true).slice(1);
    check(Array.isArray(ref.marks)&&ref.marks.length===rows.length &&
      ref.marks.every(n=>Number.isSafeInteger(n)&&n>=2) &&
      rows.every(r=>r.length===25 && r[22]===ref.id && r[23]===ref.token && /^[1-9]\d*$/.test(r[13])),
      '交接单、核验码、版本或行数不匹配，不能复用');
    const local=db.exports.find(r=>r.token===ref.token);
    if(local){
      const current=P.inspectSheet(db,local.id);
      compareMarks(versionMarks(current),ref.marks);
      compareMarks(ref.marks,versionMarks(current));
      P.verifySheet(db,csv);
    }
    const saved=db.checkpoints?.find(x=>x.token===ref.token);
    compareMarks(saved?.marks,ref.marks);
    const pending=ref.marks.some(n=>n%2===0);
    check(pending?ref.hash==='':/^[a-f0-9]{64}$/.test(ref.hash),'核验单状态异常');
    const differences=rows.flatMap((row,i)=>{
      const target=Math.floor(ref.marks[i]/2);
      return target===Number(row[13])?[]:[{platform:row[1],code:row[2],file:Number(row[13]),target}];
    });
    const match=!pending&&!differences.length&&ref.hash===await digest(normalize(csv));
    if(match&&db.correctionHeads){
      for(const row of rows){
        const head=db.correctionHeads[await digest(orderKey(row))];
        if(head)check(head.version<+row[13]||head.version===+row[13]&&head.hash===await rowStamp(row),
          '此表包含落后于已接收更正或凭证冲突的订单，暂停复用，请索取最新整表');
      }
    }
    const net=match?P.sum(rows,r=>P.money(r[9],true)):null;
    return {ref,pending,differences,match,net,count:rows.length};
  }
  function remember(db,ref){
    const list=db.checkpoints??=[];
    const old=list.find(x=>x.token===ref.token);
    compareMarks(old?.marks,ref.marks);
    const stamp={token:ref.token,marks:ref.marks.slice(),time:ref.time};
    if(old)Object.assign(old,stamp);
    else list.push(stamp);
  }
  async function receipt(view,name){
    const r=view.ref,contact=String(name||'').trim();
    check(view.match&&r.replacement,'只能对与换版核验单一致的覆盖表生成回执');
    check(contact && contact.length<=40 && !/[\u0000-\u001f]/.test(contact),'请填写接收人代号');
    return encode({format:'yl-ack-1',id:r.id,token:r.token,hash:r.hash,time:P.now(),contact});
  }
  async function readReceipt(db,id,text){
    const data=await decode(text,'yl-ack-1'),v=P.inspectSheet(db,id);
    check(data.id===id && data.token===v.record.token && typeof data.contact==='string' &&
      data.contact.trim() && data.contact.length<=40,'回执不属于此表或接收人缺失');
    check(v.complete && v.changed && !v.ack &&
      data.hash===await digest(normalize(P.csv(P.reuseRows(db,id)))),'回执已登记、版本过旧或换版未完成');
    return {contact:data.contact,time:data.time,signature:v.signature};
  }
  return {issue,verify,remember,receipt,readReceipt,encode,decode,digest,normalize,orderKey,rowStamp};
})(typeof module!=='undefined'?require('./core.js'):Park);
if(typeof module!=='undefined')module.exports=ParkExchange;
