/* 原件 + 已复核差异 → 受原核验单约束的等价覆盖表。所有金额都用整数分。 */
'use strict';
const ParkCorrections=((P,E)=>{
  const check=P.requireThat, format='yl-correction-1';
  const {orderKey:key,rowStamp:stamp}=E;
  const wire=row=>P.parseTable(P.csv([P.exportHead,row]),true)[1];
  const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
  const timeOK=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(t);
  const net=row=>P.money(row[9],true);
  const total=rows=>P.sum(rows,net);

  function checkRow(row){
    check(row?.length===25&&row.every(v=>typeof v==='string')&&P.platforms.includes(row[1])&&row[2]&&
      /^J\d+$/.test(row[17])&&/^[a-f0-9]{32}$/.test(row[21])&&row[10]===P.states.approved&&
      row[11]&&row[12]&&row[11]!==row[12],'交接行缺少可核验的双人复核记录或核验码');
    const sold=P.integer(row[8],true);
    check(P.integer(row[4])-P.integer(row[6],true)===sold&&P.money(row[5])-P.money(row[7],true)===net(row)&&
      (sold===0)===(net(row)===0),'交接行张数、原款与净额无法勾稽');
    check(Number.isSafeInteger(+row[13])&&+row[13]>0,'交接版本无效');
  }

  // 每一步都从原交接时的净数重放。没有逐笔证据的版本不能靠平均值补齐。
  function chain(change){
    const {from,steps,target,proofs}=change;
    checkRow(target);
    check(from&&Number.isSafeInteger(from.version)&&from.version>=1&&nonnegative(from.qty)&&nonnegative(from.net)&&
      Array.isArray(steps)&&steps.length>0&&steps.length===+target[13]-from.version&&Array.isArray(proofs),
      '退款流水缺失或版本不连续，请从原台账复核');
    let {qty,net:amount,version}=from;
    const states=new Map([[version,{qty,net:amount}]]),seen=new Set();
    for(const s of steps){
      check(s.version===++version&&timeOK(s.time)&&s.user&&typeof s.user==='string'&&typeof s.key==='string'&&
        typeof s.evidence==='string'&&Number.isSafeInteger(s.qty)&&s.qty>0&&Number.isSafeInteger(s.amount)&&s.amount>0,
        '退款版本或登记明细不完整，不能自动补正');
      if(s.key){
        check(!seen.has(s.key),'同一订单存在重复退款单号');
        seen.add(s.key);
      }
      qty-=s.qty;amount-=s.amount;
      check(qty>=0&&amount>=0&&(qty===0)===(amount===0),'退款流水超过原净额或全退未结清');
      states.set(version,{qty,net:amount});
    }
    check(qty===+target[8]&&amount===net(target),'逐笔退款与最新交接净额不符');
    for(const [v,hash] of proofs){
      const state=states.get(v);
      check(state&&!state.hash&&/^[a-f0-9]{64}$/.test(hash),'交接凭证重复或不在退款版本范围内');
      state.hash=hash;
    }
    check(states.get(from.version).hash&&states.get(version).hash,'缺少起止版本凭证');
    return states;
  }

  async function issue(db,id){
    const v=P.inspectSheet(db,id),r=v.record;
    check(r.token,'旧格式无核验码，请回原存档人工核对');
    check(v.complete,'仍有订单待复核或交接。先停用原表，全部重新交接后再出更正');
    check(v.changed,'当前交接表没有变更行');
    const current=P.reuseRows(db,id),byOrder=new Map(),changes=[];
    for(const record of db.exports){
      for(const row of record.rows){
        const k=key(row);
        if(!byOrder.has(k))byOrder.set(k,[]);
        byOrder.get(k).push({record,row});
      }
    }
    for(const [i,e] of v.entries.entries()){
      if(!e.changed)continue;
      const from={version:e.original[13],qty:e.original[8],net:net(e.original)};
      const target=wire(current[i+1]);
      const proofs=[];
      for(const {record,row} of byOrder.get(key(e.original))){
        if(row[13]<from.version||row[13]>e.o.version)continue;
        const line=wire([...row,record.id,record.time,record.user,record.receiver,record.token]);
        proofs.push([row[13],await stamp(line)]);
      }
      const steps=e.o.log.filter(l=>l.action==='退款后待提交'&&l.version>from.version).map(l=>({
        version:l.version,time:l.time,user:l.user,qty:l.qty,amount:l.amount,key:l.refundKey||'',evidence:l.evidence||''
      }));
      const change={line:i+2,from,target,proofs,steps};
      chain(change);
      changes.push(change);
    }
    const reference=await E.issue(db,id);
    const text=await E.encode({format,id,token:r.token,time:P.now(),receiver:r.receiver,count:r.rows.length,
      startNet:r.net,startSold:r.sold,reference,changes});
    check(text.length<2000000,'更正文件超过核验容量，请改用原流程核验整表');
    return text;
  }

  async function preview(db,csv,packet){
    const data=await E.decode(packet,format);
    const [header,...rows]=P.parseTable(csv,true);
    const {changes,id,token,count,reference}=data;
    check(typeof data.receiver==='string'&&count===rows.length&&header.length===25&&
      rows.every(r=>r.length===25&&r[22]===id&&r[23]===token),'原交接单、核验码或行数不匹配，请提供同一原范围的 CSV');
    check(E.normalize(csv)===E.normalize(P.csv([header,...rows])),'请使用未另存、未改写的 CSV 原件');
    check(Array.isArray(changes)&&changes.length>0&&changes.length<=count,'更正清单缺失或行数异常');
    const byLine=new Map(changes.map(c=>[c.line,c]));
    check(byLine.size===changes.length&&changes.every(c=>Number.isInteger(c.line)&&c.line>=2&&c.line<=count+1),
      '更正行号重复或越界');
    const targetRows=[],lines=[],guard=[],coverage=[],keys=new Set();
    let original=0,originalSold=0;
    for(const [i,row] of rows.entries()){
      checkRow(row);
      const k=key(row),line=i+2,change=byLine.get(line);
      check(!keys.has(k),'交接表内渠道和订单号重复');
      keys.add(k);
      const order=await E.digest(k),head=db.correctionHeads?.[order];
      guard.push({order,hash:head?.hash});
      if(!change){
        const hash=await stamp(row);
        if(head)check(head.version<+row[13]||head.version===+row[13]&&head.hash===hash,
          '未变行与本机确认记录冲突，请索取最新整表');
        coverage.push({order,hash,version:+row[13]});
        targetRows.push(row);
        original+=net(row);originalSold+=+row[8];
        continue;
      }
      const states=chain(change),{from,target,steps}=change,version=+target[13],fileVersion=+row[13];
      original+=from.net;originalSold+=from.qty;
      check(key(target)===k&&target[22]===id&&target[23]===token&&
        [0,1,2,3,4,5,14,15,16,24].every(j=>row[j]===target[j]),'第 '+line+' 行订单、来源或复用提示不符，请使用同一原件');
      const file=states.get(fileVersion);
      check(file?.hash===await stamp(row)&&file.net===net(row)&&file.qty===+row[8],
        '第 '+line+' 行旧版金额、版本或凭证不符，请找回原交接文件');
      const hash=await stamp(target);
      check(hash===states.get(version).hash,'目标行与最新版本凭证不符');
      if(head){
        check(head.version<=version,'本机已接收更新版本，不可回退');
        check(states.get(head.version)?.hash===head.hash,'与本机已确认的凭证断开或同号异档，请从更早的原交接单重新出具');
      }
      const basis=Math.max(fileVersion,head?.version||0),before=states.get(basis);
      const after=states.get(version);
      coverage.push({order,hash,version});
      lines.push({line,target,order,hash,version,basis,fileVersion,before,after,steps,
        delta:after.net-before.net,qty:after.qty-before.qty,
        action:basis===version?'已覆盖，无需再扣':after.qty===0?'撤回旧行，保留零值':'撤回旧版，补发新行'});
      targetRows.push(target);
    }
    check(original===data.startNet&&originalSold===data.startSold,'原交接合计与更正起点不一致');
    const result=P.csv([header,...targetRows]);
    const view=await E.verify(db,result,reference);
    check(view.match&&view.ref.token===token&&view.ref.id===id&&view.ref.replacement,
      '重建整表摘要或目标版本不符，未变行也必须与原件一致');
    const delta=P.sum(lines,l=>l.delta),after=total(targetRows),before=after-delta;
    check(before===total(rows)+P.sum(lines,l=>l.before.net-net(rows[l.line-2]))&&view.net===after,
      '本次差额无法与整表净额勾稽');
    return {id,token,count,receiver:data.receiver,time:data.time,lines,guard,coverage,view,reference,result,
      original,before,delta,after,affected:lines.filter(l=>l.delta!==0).length,
      already:coverage.every(l=>db.correctionHeads?.[l.order]?.hash===l.hash)};
  }

  // 仅登记模拟接收。由外层 commit 将版本、复算结果和历史一次性写入同一浏览器存档。
  function receive(db,plan,user){
    check(plan.view.match,'未通过核验');
    const heads=db.correctionHeads||{};
    if(plan.coverage.every(l=>heads[l.order]?.hash===l.hash)){
      E.remember(db,plan.view.ref);
      return {duplicate:true,delta:0};
    }
    check(plan.guard.every(g=>heads[g.order]?.hash===g.hash),'预览后接收记录已变化，请重新核验');
    if(db.exports.some(r=>r.token===plan.token)){
      const v=P.inspectSheet(db,plan.id);
      check(v.complete&&P.csv(P.reuseRows(db,plan.id))===plan.result,'预览后票单有变化，请重新核验');
    }
    E.remember(db,plan.view.ref);
    // 另一范围的未变行可能已是旧范围的目标版。确认整表时一并记住它，避免交叉重扣。
    for(const l of plan.coverage)heads[l.order]={version:l.version,hash:l.hash};
    db.correctionHeads=heads;
    const log={id:plan.id,hash:plan.view.ref.hash,user,time:P.now(),before:plan.before,delta:plan.delta,after:plan.after,
      count:plan.count,affected:plan.affected,lines:plan.lines.map(l=>[l.line,l.basis,l.version,l.delta,l.fileVersion])};
    (db.correctionHistory??=[]).unshift(log);
    return log;
  }
  function report(plan,scope='核验试算'){
    return [['原交接单','原接收方','原表行','渠道','平台订单号','处理','文件版本','已用版本','目标版本','已用净张数','目标净张数','净张差','已用净额(元)','目标净额(元)','净额差(元)','目标交接单','原文件','源行','本次退款依据','口径','清单来源','已用整表净额(元)','目标整表净额(元)','目标表SHA256'],
      ...plan.lines.map(l=>[plan.id,plan.receiver,l.line,l.target[1],l.target[2],l.action,l.fileVersion,l.basis,l.version,
        l.before.qty,l.after.qty,l.qty,P.decimal(l.before.net),P.decimal(l.after.net),l.delta/100,l.target[17],l.target[15],l.target[16],
        l.steps.filter(s=>s.version>l.basis).map(s=>'v'+s.version+' '+s.time+' '+(s.key||s.evidence||'本机登记')+' '+s.qty+'张 '+P.decimal(s.amount)+'元').join(' / '),
        '仅核对，按目标值覆盖，勿与整表重复抵扣',scope,P.decimal(plan.before),P.decimal(plan.after),plan.view.ref.hash])];
  }
  // 关闭页面后，可用同一目标的原件和更正包补打当时的清单。存档无需复制整份订单或流水。
  function receiptReport(plan,log){
    check(log?.hash===plan.view.ref.hash&&log.id===plan.id&&log.lines.length===plan.lines.length,
      '该接收记录与目标表不符，请重新核验');
    const lines=plan.lines.map((l,i)=>{
      const [line,basis,version,delta,fileVersion]=log.lines[i];
      const steps=l.steps.filter(s=>s.version>basis);
      check(line===l.line&&version===l.version&&version-basis===steps.length&&delta===-P.sum(steps,s=>s.amount),
        '退款流水与接收记录不一致，无法补打');
      const qty=-P.sum(steps,s=>s.qty);
      return {...l,basis,delta,qty,fileVersion,before:{qty:l.after.qty-qty,net:l.after.net-delta},
        action:!delta?'已覆盖，无需再扣':l.after.qty?'撤回旧版，补发新行':'撤回旧行，保留零值'};
    });
    return report({...plan,lines,before:log.before},'模拟接收记录 '+log.time+' '+log.user+' · 勿二次使用');
  }
  return {issue,preview,receive,report,receiptReport};
})(typeof module!=='undefined'?require('./core.js'):Park,typeof module!=='undefined'?require('./exchange.js'):ParkExchange);
if(typeof module!=='undefined')module.exports=ParkCorrections;
