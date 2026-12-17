// One local stock pool per lead SKU. All amounts are whole jin, never currency.
(function(root){
  'use strict';
  const M=typeof module!=='undefined'?require('./core.js'):root.Market;
  const key=(p,demo)=>JSON.stringify([!!demo,M.nameKey(p.name),p.category,p.origin]);
  const lookup=(s,p,demo=s.demo)=>s.supplies?.find(a=>a.key===key(p,demo));
  const line=n=>'本渠道限供'+n+'斤';
  const methods=['按需求比例',...M.channels.map(x=>'优先保'+x)];
  function whole(x,label){
    if(!/^\d{1,5}$/.test(String(x).trim()))throw Error(label+'请填 0–99999 的整数斤数，未知请先核实');
    return Number(x);
  }
  // Hamilton's largest remainders, ties follow the displayed channel order.
  function split(request,capacity,priority=-1){
    const pool=request.slice(),result=request.map(()=>0);
    if(priority>=0){
      result[priority]=Math.min(capacity,pool[priority]);
      capacity-=result[priority];pool[priority]=0;
    }
    const total=pool.reduce((a,b)=>a+b,0),budget=Math.min(total,capacity);
    if(!total)return result;
    const order=pool.map((v,j)=>{
      result[j]+=Math.floor(v*budget/total);
      return {j,remainder:(v*budget)%total};
    }).sort((a,b)=>b.remainder-a.remainder||a.j-b.j);
    const left=budget-pool.reduce((n,v)=>n+Math.floor(v*budget/total),0);
    for(const {j} of order.slice(0,left))result[j]++;
    return result;
  }
  function calculate(raw){
    const onHand=whole(raw.onHand,'实盘'),committed=whole(raw.committed,'已占用'),reserve=whole(raw.reserve,'预留');
    if(committed+reserve>onHand)throw Error('占用与预留合计超过实盘 '+(committed+reserve-onHand)+' 斤，请查重或更正。若实物已缺货，立即回「调整行情」标记缺货。');
    if(!Array.isArray(raw.request)||raw.request.length!==M.channels.length)throw Error('请逐渠道填写需求');
    const request=M.channels.map((name,j)=>whole(raw.request[j],name));
    const priority=raw.priority;
    if(!Number.isInteger(priority)||!methods[priority+1])throw Error('请选择分货规则');
    const available=onHand-committed-reserve,total=request.reduce((a,b)=>a+b,0);
    const allocated=split(request,available,priority);
    return {onHand,committed,reserve,request,priority,allocated,available,total,gap:Math.max(0,total-available),free:Math.max(0,available-total)};
  }
  function plan(s,p,raw){
    const result=calculate(raw);
    const lot=String(raw.lot??'').trim(),source=String(raw.source??'').trim(),operator=String(raw.operator??'').trim();
    if(!lot||!source||!operator||lot.length>32||source.length>64||operator.length>24)throw Error('请填写批次、盘点依据和经办岗位，勿填写个人信息');
    return {...result,key:key(p,s.demo),name:p.name,demo:s.demo,lot,source,operator,date:s.date};
  }
  // More stock can still reduce a channel's share after rounding. Only compare
  // the same lot, requests and rule. A preview never changes the saved plan.
  function roundingLoss(previous,next){
    if(!previous||previous.key!==next.key||previous.lot!==next.lot||
      previous.priority!==next.priority||previous.available>=next.available||
      previous.request.some((n,j)=>n!==next.request[j]))return null;
    const index=next.allocated.findIndex((n,j)=>n<previous.allocated[j]);
    if(index<0)return null;
    return {index,from:previous.allocated[index],to:next.allocated[index],
      alternative:split(next.request,next.available,index)};
  }
  function replace(s,plan){
    const existing=s.supplies||[];
    const prev=existing.find(x=>x.key===plan.key);
    if(prev&&JSON.stringify({...prev,time:undefined})===JSON.stringify(plan))return prev;
    const saved={...plan,time:Date.now()};
    s.supplies=[saved,...existing.filter(x=>x.key!==plan.key)];
    return saved;
  }
  // Limit parsing to explicit inventory promises. A per-customer limit isn't inventory.
  const claim=txt=>/(?:限供|限售|限量|仅剩|仅余|仅有|仅备|共备|备货|剩余)(?:供应|供应量|发售|销售|提供|销售量|共|约|为|至|[:：])*[零一二三四五六七八九十百千万两\d.,]+(?:公?斤|千克|盒|份|袋|箱|件|包|个|kg)/i.test(String(txt).normalize('NFKC').replace(/[\s\p{Cf}]/gu,''));
  const fields=['title','sub','body','closing'];
  function issues(s,d){
    const found=[];
    for(const k of fields){
      if(k==='closing'&&d.allot&&d.closing===line(d.allot.amount))continue;
      if(claim(d[k]))found.push([k,'手写供货数量缺少分货绑定，请移除该数量并用「渠道分货」写入行动引导']);
    }
    const a=d.allot;if(!a)return found;
    const current=lookup(s,d.product,d.demo),idx=M.channels.indexOf(d.channel);
    const fail=message=>found.push(['closing',message]);
    if(!current||a.key!==current.key||a.channel!==d.channel||a.lot!==current.lot)fail('限供批次、主品或渠道已变，请按现有分货单修订');
    else if(!current.allocated[idx]||a.amount!==current.allocated[idx])
      fail(d.channel+'分货 '+a.amount+' → '+current.allocated[idx]+' 斤，请更正限供量或取消限供');
    if(d.closing!==line(a.amount))fail('限供文字已改动，请重新写入或取消本稿限供');
    return found;
  }
  function bind(d,plan){
    if(d.status!=='editing')throw Error('请先建立可编辑的修订稿');
    if(!plan||plan.key!==key(d.product,d.demo))throw Error('请先核对同一主品的分货单');
    const amount=plan.allocated[M.channels.indexOf(d.channel)];
    if(!amount)throw Error('该渠道分得 0 斤，请调整分货或取消本稿限供');
    const original=d.allot?.original??d.closing;
    d.allot={key:plan.key,lot:plan.lot,channel:d.channel,amount,original,plan:structuredClone(plan)};
    d.closing=line(amount);
  }
  function unbind(d){
    if(!d.allot||d.status!=='editing')throw Error('请先建立可编辑的限供稿');
    d.closing=claim(d.allot.original)?M.generate(d.product,d.brand,d.channel,d.pair,d.price,d.brief).closing:d.allot.original;
    delete d.allot;
  }
  function summary(a){
    return a.name+' · '+a.lot+' · 实盘 '+a.onHand+' − 已占 '+a.committed+' − 预留 '+a.reserve+' = 可分 '+a.available+' 斤 · '+methods[a.priority+1]+' · '+
      M.channels.map((c,j)=>c+' '+a.request[j]+'→'+a.allocated[j]+'斤').join(' / ')+' · '+a.date+' 分析 · '+a.source+' · '+a.operator;
  }
  const api={calculate,plan,replace,key,lookup,line,claim,issues,bind,unbind,summary,methods,roundingLoss};
  if(typeof module!=='undefined')module.exports=api;
  else root.Supply=api;
})(globalThis);
