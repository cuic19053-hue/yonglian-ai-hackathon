/* The same policy runs at review, delivery and in the read-only handoff. */
(function(root){
  'use strict';
  const M=typeof module!=='undefined'?require('./core.js'):root.Market;
  const F=typeof module!=='undefined'?require('./framing.js'):root.Framing;
  const Q=typeof module!=='undefined'?require('./supply.js'):root.Supply;
  const fields=['title','sub','body','closing'];
  const fieldNames=['标题','海报卖点','正文','行动引导'];
  const content=d=>Object.fromEntries(fields.map(k=>[k,d[k]]));
  const find=(products,x)=>x&&products.find(p=>p.name===x.name);
  const price=n=>'¥'+M.money(n)+'/斤';
  const windowOf=p=>p.start+' 至 '+p.end;
  function localDay(){
    const d=new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  const unique=list=>[...new Set(list)];
  const normalize=s=>s.normalize('NFKC').replace(/[\p{Cf}\s]/gu,'');
  function quotedPrices(d){
    const quotes=[];
    // Restrict attribution to an explicit product in the clause. An unnamed quote is for the lead.
    for(const [i,k] of fields.entries()){
      for(const line of d[k].normalize('NFKC').split(/[\n。；;！!?？]/u)){
        const text=normalize(line);
        const amounts=/(¥)?(\d+(?:\.\d+)?)(元|块)?((?:\/|每|一)(?:公斤|千克|市斤|斤|克|箱|盒|袋|份|件|个|瓶|磅|包|kg|g|[a-z]+|\d+[a-z克斤]+)|[一每]?斤)?/giu;
        for(const m of text.matchAll(amounts)){
          const before=text.slice(0,m.index);
          const perJin=/(?:每斤|每市斤)(?:售价|价格|只要|只需|仅售|仅需)?[:为]?$/u.test(before);
          const offer=/(?:售价|单价|现价|原价|特价|只需|仅售|低至|到手价|团购价|价格)[:为]?$/u.test(before);
          if(!m[1]&&!m[3]&&!m[4]?.startsWith('/')&&!perJin&&!offer)continue;
          const lead=before.lastIndexOf(normalize(d.product.name));
          const second=d.pair?before.lastIndexOf(normalize(d.pair.name)):-1;
          const pair=second>=0&&(lead<0||second+normalize(d.pair.name).length>lead+normalize(d.product.name).length||
            (second+normalize(d.pair.name).length===lead+normalize(d.product.name).length&&second<lead));
          quotes.push({key:k,label:fieldNames[i],raw:m[0],value:Number(m[2]),unit:m[4]||(perJin?'每斤':''),pair});
        }
      }
    }
    return quotes;
  }
  function priceIssues(d,quotes=quotedPrices(d)){
    const issues=[];
    for(const q of quotes){
      const item=q.pair?d.pair:d.product;
      if(!d.price&&!q.pair)issues.push(q.label+'已选择隐藏主品价格，请删除「'+q.raw+'」或重新开启标价');
      else if(q.value!==item.price||!['/斤','每斤','一斤','/市斤'].includes(q.unit))
        issues.push(q.label+'「'+q.raw+'」与'+item.name+' '+price(item.price)+' 不一致，请标明商品和每斤单价');
    }
    if(d.price&&!quotes.some(q=>q.key==='body'&&!q.pair))issues.push('正文须与海报一致，补充主品售价 '+price(d.product.price));
    return unique(issues);
  }
  function seasonalIssues(d){
    const text=fields.map(k=>normalize(d[k])).join('\n');
    const issues=[];
    if(d.product.action!=='建议返场'&&text.includes(normalize('本季又见'+d.product.name)))
      issues.push('“本季又见”与当前返场依据不符，请修改时令说法');
    if(!d.product.closing&&text.includes(normalize(d.product.name+'的时令窗口快结束了')))
      issues.push('当前未临近下市，请修改时令窗口说法');
    return issues;
  }
  function checkAsset(s,d){
    if(!d.image)return [];
    if(/^(tile|pack)[0-8]$/.test(d.image)){
      if(!d.demo)return ['本地非示例稿请使用已授权实拍，合成配图仅限演示'];
      if(M.sampleProducts()[+d.image.slice(4)].name!==d.product.name)return ['合成配图与主品名称不符，请更换配图'];
      return [];
    }
    const asset=s.assets.find(a=>a.id===d.image);
    if(!asset?.url?.startsWith('data:image/jpeg;base64,'))return ['找不到此版的本地配图，请重新选择'];
    if(!asset.channels)return ['旧素材未记录渠道和期限，请重新核实授权后导入'];
    if(asset.brand!==-1&&asset.brand!==d.brandIndex)return ['配图未授权给这个品牌'];
    if(asset.revoked)return ['配图授权已撤回，请更换'];
    if(!asset.channels.includes(d.channel))return ['配图不在该渠道的授权范围内'];
    if(asset.expiry&&(asset.expiry<s.date||(!d.demo&&asset.expiry<localDay())))return ['配图授权截止 '+asset.expiry+'，已超出授权期'];
    return [];
  }
  const brandKeys={name:'名称',phrase:'必用语',tone:'语气',bans:'禁用词',color:'主色'};
  // A quota is shared by a channel, not by separate brand versions. Pending
  // receipts block reuse but do not permanently retire unaffected approvals.
  function supplyQueue(s,d){
    if(!d.allot)return [];
    const blockers=[];
    for(const {draft:old} of s.history){
      if(old.version===d.version||old.status!=='approved'||Q.key(old.product,old.demo)!==d.allot.key)continue;
      if(!old.allot&&!fields.some(k=>Q.claim(old[k])))continue;
      const record=task(s,old);
      // Archive order also works when several decisions share one millisecond.
      const index=s.history.findIndex(h=>h.draft.version===d.version);
      if(record.open&&(d.status!=='approved'||old.channel===d.channel||
        index<s.history.length-(record.hold.historyCount??0)))
        blockers.push(old.version+' '+old.channel+' 限供旧版待核销，请在审稿记录登记撤稿结果');
      else if(!record.hold&&old.channel===d.channel)
        blockers.push(old.version+' 已使用该渠道额度，请先在审稿记录停用旧版');
    }
    return blockers;
  }
  function inspect(s,d,products=M.rank(s.products,s.date),permanentOnly=false){
    const stops=[],warnings=[],quotes=quotedPrices(d);
    if(d.date!==s.date)warnings.push('稿件日期 '+d.date+' → 分析日 '+s.date);
    if(d.demo!==s.demo)stops.push('合成示例与本地导入的数据标记不同');
    for(const [idx,old] of [d.product,d.pair].entries()){
      if(!old)continue;
      const now=find(products,old);
      const who=(idx?'搭配品 ':'主品 ')+old.name+' · ';
      if(!now){stops.push(who+'已不在当前商品表');continue;}
      if(!now.eligible)stops.push(who+now.action+'。'+now.reason);
      if(now.unavailable&&!now.reason.includes('缺货'))stops.push(who+(now.stockPending?'同名商品缺货，供货待核':'人工标记缺货'));
      if(now.missing.length)warnings.push(who+now.missing.join('、')+'缺测，不能据此判断热度或口碑');
      if(now.comments.length===1)warnings.push(who+'仅 1 条评论，无法代表整体口碑');
      if(now.collected&&now.collected.slice(0,10)>s.date)warnings.push(who+'采集时间晚于分析日，不能用作当日行情');
      if(old.price!==now.price){
        const text=who+'售价 '+price(old.price)+' → '+price(now.price);
        const mentioned=(!idx&&d.price)||quotes.some(q=>q.pair===!!idx);
        if(mentioned)stops.push(text);
        else warnings.push(text+'，此版未标该价，请核价');
      }
      if(now.start!==old.start||now.end!==old.end)stops.push(who+'窗口 '+windowOf(old)+' → '+windowOf(now));
      if(now.action!==old.action&&now.eligible){
        const reason=who+old.action+' → '+now.action;
        if(!old.eligible||old.closing!==now.closing||[old.action,now.action].includes('建议返场'))stops.push(reason);
        else warnings.push(reason);
      }
      for(const [k,label] of Object.entries({origin:'产地',category:'品类',point:'卖点'})){
        if(now[k]!==old[k])stops.push(who+label+'「'+old[k]+'」→「'+now[k]+'」');
      }
      if(old.last!==now.last&&old.action==='建议返场')stops.push(who+'上次下市日期已变，需核对返场依据');
      if(old.comments?.some(x=>!now.comments.includes(x)&&d.body.includes('「'+x+'」')))stops.push(who+'引用评论已不在当前样本');
    }
    const brand=s.brands[d.brandIndex];
    if(!brand)stops.push('稿件品牌已不存在');
    else {
      for(const [key,label] of Object.entries(brandKeys)){
        if(d.brand[key]!==brand[key])stops.push('品牌'+label+'「'+d.brand[key]+'」→「'+brand[key]+'」');
      }
      for(const term of M.conflicts(brand,fields.map(k=>d[k]))) {
        if(!M.conflicts(d.brand,fields.map(k=>d[k])).includes(term))stops.push('现行品牌禁用词「'+term+'」');
      }
    }
    const issues=unique([...M.check(d),...priceIssues(d,quotes),...seasonalIssues(d),...checkAsset(s,d),...F.issues(d),...Q.issues(s,d).map(x=>x[1])]);
    if(!permanentOnly)issues.push(...supplyQueue(s,d));
    const hold=s.holds?.[d.version];
    if(hold)stops.push(...hold.reasons.filter(x=>!stops.includes(x)).map(x=>'首次停用 · '+x));
    if(s.pendingWrite||s.recovery)stops.push(s.pendingWrite?'本机变更尚未保存，先重试保存':'上次保存中断，须先核对存档');
    if(d.status==='approved'&&!d.reviewer)stops.push('旧版未留审核人，请按当前条件复审');
    const reasons=unique([...stops,...issues]);
    return {stops:unique(stops),issues,warnings:unique(warnings),reasons,blocked:reasons.length>0,ready:d.status==='approved'&&!reasons.length};
  }
  function cues(s,d,rows=M.rank(s.products,s.date)){
    const flags={},brand=s.brands[d.brandIndex]||d.brand;
    const flag=(key,label,detail)=>{
      flags[key]??={label,messages:[]};
      if(!flags[key].messages.includes(detail))flags[key].messages.push(detail);
    };
    const p=find(rows,d.product),q=find(rows,d.pair);
    for(const key of fields){
      const hits=unique([...M.conflicts(d.brand,[d[key]]),...M.conflicts(brand,[d[key]])]);
      if(hits.length)flag(key,'用词待改','命中「'+hits.join('、')+'」');
    }
    for(const issue of checkAsset(s,d))flag('photo','配图待核',issue);
    for(const issue of F.issues(d))flag('photo','包装待核',issue);
    for(const [k,msg] of Q.issues(s,d))flag(k,'限供待核',msg);
    if(!d.image)flag('photo','缺少配图','请选择已授权的配图');
    if(!p||!p.eligible){
      const reason=!p?'已移出选品表':p.unavailable?'缺货或供货待核':p.action;
      flag('photo','暂停推广',d.product.name+' · '+reason);
      flag('title','主品停推',reason+'，请重核标题和到货说法');
      flag('body','主品停推',reason);
    }
    const windowChanged=(old,now)=>old.closing!==now.closing||old.start!==now.start||old.end!==now.end||
      (old.action==='建议返场')!==(now.action==='建议返场')||(old.action==='建议返场'&&old.last!==now.last);
    if(d.pair){
      const pairName=normalize(d.pair.name),leadName=normalize(d.product.name);
      for(const key of fields){
        const text=normalize(d[key]);
        // A shorter name such as 草莓 inside 红颜草莓 alone refers to the lead.
        const mentions=(leadName.includes(pairName)?text.replaceAll(leadName,' '):text).includes(pairName);
        if(key!=='body'&&!mentions)continue;
        if(!q||!q.eligible)flag(key,'搭配停推',d.pair.name+' · '+(!q?'不在当前表':q.stockPending?'供货待核':q.unavailable?'缺货':q.action));
        else if(windowChanged(d.pair,q))flag(key,'搭配窗口变化',d.pair.name+' · '+windowOf(q)+' · '+q.action);
      }
    }
    for(const [old,now] of [[d.product,p],[d.pair,q]]){
      if(!now||!old.point||now.point===old.point)continue;
      for(const k of fields)if(d[k].includes(old.point))flag(k,'卖点变更',old.name+' · 表内现为「'+now.point+'」');
    }
    if(p&&windowChanged(d.product,p)){
      flag('title','窗口变化','核对标题的时令表述');
      flag('body','窗口变化',windowOf(p)+' · '+p.action);
    }
    if(d.price&&p&&p.price!==d.product.price)flag('price','旧价','稿内 '+price(d.product.price)+' → 表内 '+price(p.price));
    for(const quote of quotedPrices(d)){
      const now=quote.pair?q:p;
      if(now&&quote.value!==now.price)flag(quote.key,'价格待核','「'+quote.raw+'」与'+now.name+' '+price(now.price)+' 不符');
    }
    for(const issue of priceIssues(d)){
      const key=fields.find((k,j)=>issue.startsWith(fieldNames[j]))||'body';
      flag(key,'价格待核',issue);
    }
    if(brand.name!==d.brand.name||brand.color!==d.brand.color||brand.phrase!==d.brand.phrase)flag('brand','品牌变更','核对名称、主色和必用语');
    if(brand.tone!==d.brand.tone)flag('title','语气变更',d.brand.tone+' → '+brand.tone);
    if(brand.phrase!==d.brand.phrase)flag('body','用语变更','现行必用语「'+brand.phrase+'」');
    return flags;
  }
  const active=s=>[s.draft,...Object.values(s.variants||{})].filter(Boolean);
  const nextVersion=s=>'V'+String(++s.sequence).padStart(4,'0');
  // CSV ids are row positions. Keep manual supply decisions outside the replaceable table.
  const productKey=p=>JSON.stringify([M.nameKey(p.name),p.category,p.origin]);
  function stockEvent(p,demo,unavailable,note='',at=null){
    return {name:p.name,category:p.category,origin:p.origin,demo,unavailable,note:note.trim(),at};
  }
  function stockPlan(s,products=s.products,demo=s.demo){
    const latest=new Map();
    for(const item of s.stockLog)if(item.demo===demo)latest.set(productKey(item),item);
    const open=[...latest.values()].filter(item=>item.unavailable);
    const byName=new Map(open.map(item=>[M.nameKey(item.name),item]));
    const present=new Set(products.map(productKey));
    const absent=open.filter(item=>!present.has(productKey(item)));
    const matched=[];
    const planned=products.map(p=>{
      const exact=latest.get(productKey(p));
      const record=exact||byName.get(M.nameKey(p.name));
      const unavailable=!!record?.unavailable,stockPending=unavailable&&!exact;
      if(unavailable)matched.push({product:p,record,pending:stockPending});
      return {...p,unavailable,stockPending};
    });
    return {products:planned,matched,absent};
  }
  const editLabels={price:'售价',start:'上市日',end:'下市日',point:'卖点'};
  function adjustedRow(previous,product){
    const row={...previous},localEdits={...previous.localEdits};
    for(const k of Object.keys(editLabels)){
      if(product[k]===row[k])continue;
      const original=localEdits[k]?.original??row[k];
      if(product[k]===original)delete localEdits[k];
      else localEdits[k]={at:Date.now(),original};
      row[k]=product[k];
    }
    if(Object.keys(localEdits).length)row.localEdits=localEdits;
    else delete row.localEdits;
    return row;
  }
  // CSV rows remain authoritative except for explicit per-field choices.
  // Start each preview from the immutable incoming rows, even after a failed date combination.
  function importEdits(s,products,demo,choices=new Map()){
    const edited=new Map(s.products.filter(p=>p.localEdits).map(p=>[productKey(p),p]));
    const conflicts=[],errors=[];
    const data=products.map(p=>{
      const key=productKey(p),old=s.demo===demo&&edited.get(key);
      if(!old)return p;
      edited.delete(key);
      const row={...p};
      for(const k of Object.keys(editLabels)){
        if(!old.localEdits[k]||old[k]===p[k])continue;
        const id=p.id+'-'+k,choice=choices.get(id);
        conflicts.push({id,name:p.name,field:k,current:old[k],incoming:p[k],choice});
        if(choice==='keep'){
          row[k]=old[k];
          row.localEdits??={};
          row.localEdits[k]={...old.localEdits[k],original:p[k]};
        }
      }
      if(row.start>row.end||row.last&&row.last>=row.start)
        errors.push(p.name+' 的日期冲突。请核对上次下市日（'+(row.last||'无')+'）早于上市日（'+row.start+'），且上市日不晚于下市日（'+row.end+'）。');
      return row;
    });
    const pending=conflicts.filter(x=>x.choice!=='keep'&&x.choice!=='import').length;
    return {data,conflicts,unmatched:[...edited.values()],pending,errors};
  }
  function adjustStock(s,product,choice,note){
    const log=s.stockLog;
    const change=product.stockPending?choice!=='2':!!product.unavailable!==(choice==='1');
    const stockLog=change?[...log,stockEvent(product,s.demo,choice==='1',note,Date.now())]:log;
    const next={...s,stockLog,products:s.products.map(p=>p.id===product.id?adjustedRow(p,product):p)};
    next.products=stockPlan(next).products;
    return next;
  }
  function initialize(s){
    s.sequence??=0;s.holds??={};s.variants??={};s.deliveries??={};
    // Old saves know only the flag. Never invent a time or an operator for those records.
    s.stockLog??=(s.products||[]).filter(p=>p.unavailable).map(p=>stockEvent(p,s.demo,true));
    if(s.stockLog.length)s.products=stockPlan(s).products;
    // Legacy saves have one active draft and an array of snapshots, sometimes identical.
    if(s.draft&&!s.draft.version){
      const twin=s.history.find(r=>!r.draft.version&&JSON.stringify(r.draft)===JSON.stringify(s.draft));
      s.draft.version=nextVersion(s);
      if(twin)twin.draft.version=s.draft.version;
    }
    for(const r of s.history)r.draft.version??=nextVersion(s);
    return s;
  }
  function revision(s,d,from){
    const {previous,initialFrame,...draft}=d;
    if(!draft.image)delete draft.frame;
    if(draft.frame)draft.initialFrame=structuredClone(draft.frame);
    return {...draft,layout:2,version:nextVersion(s),from:from||'',initial:content(d),initialImage:d.image||'',status:'editing',reviewer:'',note:''};
  }
  function focus(s,d){
    if(!d)throw Error('该渠道尚未起稿');
    if(s.draft&&s.draft.channel!==d.channel)s.variants[s.draft.channel]=s.draft;
    delete s.variants[d.channel];
    s.channel=M.channels.indexOf(d.channel);s.brand=d.brandIndex;s.draft=d;
  }
  const templateOf=d=>M.generate(d.product,d.brand,d.channel,d.pair,d.price,d.brief);
  // Match unchanged facts in order. Only an isolated rewrite of a known opening or
  // scene can replace a line. Never transplant a price or guess a missing fact.
  function paragraphs(d,removing=false){
    const base=templateOf(d).body.split('\n').filter(Boolean),added=[];
    const {intro,scene}=M.voice(d.brand);
    const body=d.body.split('\n').filter(line=>line.trim());
    let index=0;
    for(const [i,line] of body.entries()){
      if(line===base[index]){index++;continue;}
      if(base.includes(line))return [];
      const source=base[index];
      const replace=(source===intro||source===scene)&&body[i+1]===base[index+1]&&base.indexOf(source)===base.lastIndexOf(source);
      if(replace)index++;
      if(removing&&d.pair&&normalize(line).includes(normalize(d.pair.name)))continue;
      if(quotedPrices({...d,title:'',sub:'',body:line,closing:''}).length)continue;
      added.push({line,replace:replace?source:null,opening:replace&&source===intro});
    }
    return index===base.length?added:[];
  }
  function appendParagraphs(body,extra){
    const lines=body.split('\n');
    for(const {line,replace,opening} of extra){
      if(lines.includes(line))continue;
      const at=replace?lines.indexOf(replace):-1;
      if(at>=0&&at===lines.lastIndexOf(replace))lines[at]=line;
      else if(opening)lines.unshift(line);
      else lines.push(line);
    }
    return lines.join('\n');
  }
  // Rebase only complete, unique template lines. Never guess how to rewrite a
  // sentence in which an editor has changed part of the factual claim.
  function reviseBody(old,template){
    const previous=templateOf(old).body;
    if(previous===old.body)return {body:template.body,exact:true};
    if(previous===template.body)return {body:old.body,exact:true};
    const before=previous.split('\n'),after=template.body.split('\n');
    const manual=old.body.split('\n'),plan=new Map();
    const fallback={body:template.body,exact:false};
    if(before.length!==after.length)return fallback;
    for(const [i,line] of before.entries()){
      if(line===after[i])continue;
      const at=manual.indexOf(line);
      if(!line||at<0||at!==manual.lastIndexOf(line)||before.indexOf(line)!==before.lastIndexOf(line))return fallback;
      plan.set(at,after[i]);
    }
    return {body:manual.map((line,j)=>plan.get(j)??line).join('\n'),exact:true};
  }
  function changes(d){
    const template=templateOf(d),diff=[];
    for(const [j,k] of fields.entries()){
      const old=Array.from(template[k]),now=Array.from(d[k]);
      if(template[k]===d[k])continue;
      let start=0,end=0;
      if(k==='body'){
        while(start<Math.min(old.length,now.length)&&old[start]===now[start])start++;
        while(end<Math.min(old.length,now.length)-start&&old[old.length-1-end]===now[now.length-1-end])end++;
      }
      diff.push({label:fieldNames[j],before:old.slice(start,old.length-end).join(''),after:now.slice(start,now.length-end).join('')});
    }
    return diff;
  }
  function adaptation(s,channel,carry=true){
    const d=s.draft,old=s.variants[channel];
    if(!M.channels.includes(channel)||channel===d.channel)throw Error('请选择其他渠道');
    if(old?.status==='pending')throw Error('该渠道正在审稿，请先完成审稿或退回');
    const shared=old&&old.brandIndex===d.brandIndex&&old.product.name===d.product.name
      &&old.pair?.name===d.pair?.name&&old.demo===d.demo;
    const variant={...structuredClone(d),channel,brief:d.brief&&d.body.includes(d.brief)?d.brief:''};
    const template=templateOf(variant);
    variant.body=template.body;variant.closing=template.closing;
    const kept=[];
    let replaced=false;
    if(shared){
      const before=templateOf(old);
      for(const k of ['body','closing']){
        if(old[k]===before[k])continue;
        if(k==='body'){
          const merged=reviseBody(old,template);
          variant.body=merged.body;
          if(!merged.exact){replaced=true;continue;}
        }else variant[k]=old[k];
        kept.push(fieldNames[fields.indexOf(k)]);
      }
    }
    if(carry&&!old)variant.body=appendParagraphs(variant.body,paragraphs(d));
    delete variant.allot;
    if(shared&&old.allot)variant.allot=structuredClone(old.allot);
    else if(d.allot&&(!shared||old.closing===templateOf(old).closing)){
      const current=Q.lookup(s,d.product,d.demo);
      if(current?.allocated[M.channels.indexOf(channel)]){
        variant.status='editing';
        Q.bind(variant,current);
      }else variant.closing='';
    }
    if(checkAsset(s,variant).length){variant.image='';delete variant.frame;}
    return {variant,kept,old,replaced};
  }
  function adapt(s,channels,carry=true){
    if(!channels.length)throw Error('请至少选择一个渠道');
    const audit=inspect(s,s.draft);
    if(audit.blocked)throw Error('请先处理当前稿的待核对项');
    const plans=unique(channels).map(c=>adaptation(s,c,carry));
    for(const {variant} of plans){
      s.variants[variant.channel]=revision(s,variant,s.draft.version);
    }
  }
  function invalidate(s){
    const products=M.rank(s.products,s.date);
    const added=[];
    // A storage outage pauses delivery, but must not retire every unaffected version.
    const facts={...s,pendingWrite:false,recovery:false};
    for(const d of [...active(s),...s.history.map(h=>h.draft)]){
      if(d.status==='editing'||s.holds[d.version])continue;
      const {reasons}=inspect(facts,d,products,true);
      if(reasons.length){
        s.holds[d.version]={time:Date.now(),date:s.date,reasons,historyCount:s.history.length};
        added.push(d.version);
      }
    }
    return added;
  }
  function decide(s,act,note,confirmed,reviewer){
    const d=s.draft;
    if(act!=='return'){
      const a=inspect(s,d);
      if(a.blocked)throw Error(a.reasons[0]);
    }
    const result=M.review(d,act,note,confirmed);
    if(act==='submit'){s.draft=result;return;}
    if(!reviewer?.trim())throw Error('请填写审核人姓名或岗位代号');
    result.reviewer=reviewer.trim();
    const time=Date.now();
    s.history.unshift({time,draft:structuredClone(result)});
    s.draft=act==='return'?{...revision(s,result,d.version),note:result.note}:result;
  }
  function release(s,d){
    const a=inspect(s,d);
    if(!a.ready)throw Error(a.reasons[0]||'请先完成人工审稿');
    const record=s.history.find(h=>h.draft.version===d.version);
    if(!record||JSON.stringify(record.draft)!==JSON.stringify(d))throw Error('与通过时的归档不一致，请重新送审');
    return M.copyText(d);
  }
  const filename=d=>[d.brand.name,d.product.name,d.channel,d.date,d.version].join('-').replace(/[\\/:*?"<>|]/g,'-');
  const dispatchTypes={png:'PNG 下载',txt:'TXT 下载',copy:'复制文案',manual:'展示手动复制框'};
  function dispatch(s,d,kind){
    if(!dispatchTypes[kind])throw Error('未知的交付方式');
    (s.deliveries[d.version]??=[]).push({kind,time:Date.now()});
  }
  const resolutions=['已通知待回复','确认未发布','已撤下','重新核查'];
  function pause(s,d,reason,operator){
    if(d.status!=='approved'||s.holds[d.version])throw Error('只能停用仍有效的通过版');
    if(!operator.trim()||!reason.trim())throw Error('请填写经办人和停发原因');
    s.holds[d.version]={time:Date.now(),date:s.date,reasons:['人工停发 · '+operator.trim()+' · '+reason.trim()],manual:true,historyCount:s.history.length};
  }
  function respond(s,d,status,operator,note){
    const hold=s.holds[d.version];
    if(!hold||d.status!=='approved'||!resolutions.includes(status))throw Error('没有对应的停发记录');
    if(!operator.trim()||!note.trim())throw Error('请填写经办人和核对依据');
    (hold.responses??=[]).push({status,operator:operator.trim(),note:note.trim(),time:Date.now()});
  }
  function task(s,d){
    const events=s.deliveries[d.version]||[],hold=s.holds[d.version];
    const last=hold?.responses?.at(-1);
    const closed=['确认未发布','已撤下'].includes(last?.status);
    const required=!!(d.status==='approved'&&hold&&(events.length||hold.manual||last));
    const status=last?.status||(required?'待核查':hold?'无导出记录':'');
    return {hold,events,closed,required,status,open:required&&!closed};
  }
  function taskText(s,d){
    const {events,hold,status}=task(s,d);
    const types=unique(events.map(x=>dispatchTypes[x.kind])).join('、')||'未记录';
    const files=unique(events.filter(x=>['png','txt'].includes(x.kind)).map(x=>filename(d)+'.'+x.kind));
    return [d.version+' · '+d.channel+' · '+d.brand.name+' · '+status,
      '请暂停使用「'+d.title+'」并核查排期及在用版本。'+(d.pair?'搭配 '+d.pair.name+'。':''),
      '停发依据（分析日 '+hold.date+'）　'+hold.reasons.join(' / '),
      '本机操作　'+types,...files,
      ...(hold.responses||[]).map(r=>r.status+' · '+r.operator+' · '+new Date(r.time).toLocaleString('zh-CN')+' · '+r.note)
    ].join('\n');
  }
  function checkpoint(s,d){
    const dates=[];
    const put=(p,day,reason)=>{
      const date=new Date(day*86400000).toISOString().slice(0,10);
      if(date>s.date)dates.push({date,reason:p+' · '+reason});
    };
    for(const p of [d.product,d.pair].filter(Boolean)){
      if(p.action==='建议返场')put(p.name,M.day(p.start)+15,'退出返场期');
      put(p.name,M.day(p.end)-7,'进入临下市期');
      put(p.name,M.day(p.end)+1,'超出在售窗口');
    }
    const asset=s.assets.find(a=>a.id===d.image);
    if(asset?.expiry)put(asset.name,M.day(asset.expiry)+1,'配图授权到期后首日');
    dates.sort((a,b)=>a.date.localeCompare(b.date));
    return dates.filter(x=>x.date===dates[0].date);
  }
  const api={fields,fieldNames,content,price,find,quotedPrices,priceIssues,checkAsset,inspect,active,initialize,revision,invalidate,decide,release,focus,adaptation,adapt,templateOf,paragraphs,appendParagraphs};
  Object.assign(api,{cues,filename,dispatchTypes,dispatch,resolutions,pause,respond,task,taskText,checkpoint,changes,reviseBody,stockPlan,adjustStock,editLabels,importEdits,supplyQueue});
  if(typeof module!=='undefined')module.exports=api;
  else root.Workflow=api;
})(globalThis);
