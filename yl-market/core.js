/* Both the plain file:// app and node --test load this same dependency-free engine. */
(function (root) {
  "use strict";
  const sampleDate = '2026-12-15';
  const columns = ['商品','品类','产地','售价','成本','七日热度','上市日','下市日','上次下市日','卖点','评论'];
  const extended = [...columns,'采集渠道','采集时间','评论样本量'];
  const rows = [
    ['红颜草莓','水果','江苏张家港',29.9,17.5,'55 62 60 78 74 88 96','2026-11-20','2027-03-20','2026-05-01','果香浓郁，咬开是细嫩多汁的果肉','奶香很足|颜色好看|又大又甜|果香浓郁|很新鲜|果肉细嫩|价格偏贵|甜度刚好|口感好|包装很满意|香气十足|水分足'],
    ['砂糖橘','水果','广西桂林',6.9,4.6,'51 66 62 69 82 78 90','2026-12-08','2027-02-18','2026-03-05','薄皮好剥，一瓣一口清甜','清甜|很新鲜|甜度高|渣少|很好剥|水分足|口感好|有点干|好吃'],
    ['冬笋','蔬菜','浙江临安',18.8,12.4,'34 44 59 50 61 65 78','2026-12-10','2027-02-28','','笋肉细密，切片和咸肉同炒很鲜','很嫩|鲜美|口感好|价格偏贵|清脆|很新鲜|脆嫩'],
    ['车厘子','水果','智利',49.9,32.8,'42 45 39 52 67 60 76','2026-12-21','2027-02-10','2026-02-20','果肉紧实，适合作为聚会果盘','果肉紧实|很新鲜|爱吃|很甜|有点贵|有坏果|清脆'],
    ['烟薯25号','粮薯','山东烟台',5.5,3.8,'45 65 59 75 69 82 86','2026-10-03','2027-02-22','2026-04-10','烤过后绵密流蜜，带着焦糖香','软糯|绵密|好吃|很甜|有点小|甜度好|还会回购|很香'],
    ['青菜','蔬菜','江苏张家港',3.9,3.1,'61 64 51 56 43 46 35','2026-11-01','2027-03-01','','短梗小叶，适合快炒','有黄叶|口感好|不新鲜|有烂叶|太老|有点蔫|很嫩'],
    ['塘藕','蔬菜','江苏苏州',7.8,5.4,'68 57 64 52 59 43 46','2026-09-01','2026-12-20','','清脆爽口，凉拌、清炒都合适','脆嫩|好吃|很新鲜|水分足|有点老|清脆|很嫩'],
    ['水蜜桃','水果','江苏无锡',13.8,9.9,'33 29 35 23 27 21 17','2026-06-01','2026-08-31','','汁水丰盈，桃香柔和','好吃|有磕碰|清甜|水分足|很软糯'],
    ['秋月梨','水果','山东莱阳',8.9,6.2,'41 50 49 59 48 57 52','2026-08-05','2027-01-07','','细腻少渣，适合切块分享','汁多|很甜|好吃|很新鲜|有点贵|清脆|有磕碰']
  ];
  const brands = [
    {name:'永联鲜市',tone:'邻里亲切',color:'#087454',phrase:'把时令带回家',bans:'疯抢、全网最低、限量秒杀'},
    {name:'江南田园',tone:'自然雅致',color:'#485c3d',phrase:'餐桌上的江南',bans:'爆款、抢购、宝子、冲鸭、秒杀'},
    {name:'鲜趣集',tone:'轻快活泼',color:'#ac4226',phrase:'今天吃点鲜的',bans:'尊享、奢华、钜惠、抄底'}
  ];
  const channels = ['小红书','社群团购','门店海报'];
  const tones = ['邻里亲切','自然雅致','轻快活泼'];
  const restrictions = ['最好','最佳','顶级','第一','百分百','100%','绝对','全网最低','零风险','包治','治愈','药效','无农残','有机认证','纯天然','零添加'];
  const positives = ['好吃','清甜','很甜','又甜','甜度','果香','新鲜','脆嫩','很嫩','细嫩','清脆','满意','很香','好看','好剥','软糯','绵密','水分足','奶香','渣少','口感好','香气','回购','紧实','爱吃','汁多','鲜美'];
  const negatives = ['难吃','不好吃','不甜','不新鲜','不满意','不回购','不好剥','烂','坏','蔫','不值','贵','黄叶','偏酸','太酸','磕碰','太老','有点老','有点干','发霉','有虫','失望','差评','投诉','破损','退款'];
  const clamp = x=>Math.min(100,Math.max(0,x));
  function day(s) {
    if (typeof s!=='string'||!/^20\d\d-\d\d-\d\d$/.test(s)) throw Error('日期请用 2000 至 2099 年的 YYYY-MM-DD');
    const n=Date.parse(s+'T00:00:00Z');
    if (!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s) throw Error('无效日期 '+s);
    return n/86400000;
  }
  // CSV quotes, escaped quotes and CRLF. Reject ambiguous cells rather than silently shifting columns.
  function csv(text) {
    const result=[];
    let row=[], v='', quoted=false, closed=false;
    for (let i=0;i<=text.length;i++){
      const c=i===text.length?'\n':text[i];
      if (quoted) {
        if(c!=='"') v+=c;
        else if(text[i+1]==='"'){v+='"';i++;}
        else {quoted=false;closed=true;}
      } else if (c===',' || c==='\r'||c==='\n') {
        row.push(v.trim()); v='';closed=false;
        if(c!==','){
          if(row.some(Boolean)) result.push(row);
          row=[];
          if(c==='\r'&&text[i+1]==='\n') i++;
        }
      } else if (!v&&!closed&&c==='"') quoted=true;
      else if (c==='"'||closed) throw Error('CSV 引号格式错误，请检查第 '+(result.length+1)+' 条记录');
      else v+=c;
    }
    if(quoted) throw Error('CSV 中有未闭合的引号');
    return result;
  }
  const nameKey=name=>name.normalize('NFKC').toLowerCase();
  function parse(text) {
    if(typeof text!=='string'||!text.trim()) throw Error('请先选择文件或粘贴数据');
    if(text.length>500000) throw Error('数据太大，限 50 万字符');
    const [head,...records]=csv(text.replace(/^\uFEFF/,''));
    const schema=head?.length===extended.length?extended:columns;
    if(!head||head.length!==schema.length||!schema.every(key=>head.includes(key))) throw Error('表头不匹配，请使用 11 列模板或 14 列带来源模板');
    if(!records.length||records.length>100) throw Error('一次请导入 1 到 100 款商品');
    const names=new Set();
    return records.map((r,i)=>{
      try{
        if(r.length!==schema.length) throw Error('列数错误，含英文逗号的字段须用双引号包裹');
        const [name,category,origin,price,cost,heat,start,end,last,point,comment,source='',collected='',count]=schema.map(k=>r[head.indexOf(k)]);
        if(r.some(s=>/[\u0000-\u001f\ufffd]/.test(s))) throw Error('含换行、控制符或乱码，请用 UTF-8');
        if(!name||name.length>14||!category||category.length>8||!origin||origin.length>16||!point||point.length>32)
          throw Error('商品、品类、产地、卖点必填，分别限 14、8、16、32 字');
        const key=nameKey(name);
        if(names.has(key)) throw Error('商品重复「'+name+'」');
        names.add(key);
        if(![price,cost].every(t=>/^\d{1,5}(\.\d{1,2})?$/.test(t))||+price<=0) throw Error('售价须大于 0，成本不得为负，均限 5 位整数和 2 位小数');
        const series=!heat&&schema===extended?[]:heat.split(/\s+/);
        if(series.length&&(series.length!==7||series.some(t=>!/^\d{1,3}$/.test(t)||+t>100))) throw Error('七日热度须为 7 个以空格分隔的 0–100 整数');
        if(day(start)>day(end)) throw Error('上市日不能晚于下市日');
        if(last&&day(last)>=day(start)) throw Error('上次下市日必须早于本次上市日');
        const comments=comment.split('|').map(s=>s.trim()).filter(Boolean);
        if((!comments.length&&(schema===columns||comment))||comments.length>50||comments.some(x=>x.length>100)) throw Error('评论需 1–50 条，用 | 分隔，每条限 100 字');
        if(schema===extended){
          if(source.length>40)throw Error('采集渠道限 40 字');
          if(collected){
            if(!/^20\d\d-\d\d-\d\d (?:[01]\d|2[0-3]):[0-5]\d$/.test(collected))throw Error('采集时间须为 YYYY-MM-DD HH:mm（北京时间）');
            day(collected.slice(0,10));
          }
          if(!/^\d{1,2}$/.test(count)||+count!==comments.length)throw Error('评论样本量需等于本行可核读条数，当前为 '+comments.length+' 条');
        }
        return {id:i,name,category,origin,price:+price,cost:+cost,heat:series.map(Number),start,end,last,point,comments,source,collected};
      }catch(e){throw Error('第 '+(i+2)+' 行 · '+e.message);}
    });
  }
  const template=()=>[columns,...rows].map(r=>r.map(x=>/[",\r\n]/.test(x)?'"'+x.replaceAll('"','""')+'"':x).join(',')).join('\r\n');
  const sampleProducts=()=>parse(template()).map(p=>({...p,tile:p.id}));
  function sourceTemplate(){
    const sample=rows.map((row,i)=>{
      const r=row.slice();
      if(i===2)r[5]='';
      if(i===6)r[10]='';
      if(i===8)r[10]='汁多';
      return [...r,'示例门店（合成）','2026-12-15 08:00',r[10]?r[10].split('|').length:0].join(',');
    });
    return [extended.join(','),...sample].join('\r\n');
  }
  function sentiment(comments){
    const plus=[],minus=[],neutral=[],words=new Map();
    for(const s of comments){
      const neg=negatives.find(k=>s.includes(k));
      const hit=neg||positives.find(k=>s.includes(k));
      (neg?minus:hit?plus:neutral).push(s);
      if(hit) words.set(hit,1+(words.get(hit)||0));
    }
    const n=comments.length;
    return {plus,minus,neutral,words:[...words].sort((a,b)=>b[1]-a[1]),rate:n?Math.round(100*plus.length/n):null,value:n?100*(plus.length+0.5*neutral.length)/n:null,risk:n>0&&minus.length/n>=0.35};
  }
  function analyze(p,date){
    const today=day(date),toStart=day(p.start)-today,left=day(p.end)-today;
    const active=toStart<=0 && left>=0, closing=active&&left<=7, soon=toStart>0&&toStart<=14;
    const echo=sentiment(p.comments);
    const delta=p.heat.length?p.heat[6]-p.heat[0]:null,trend=delta===null?null:clamp(p.heat[6]*.7+clamp(50+delta)*.3);
    const margin=(p.price-p.cost)/p.price*100;
    const window=closing?55:active?100:soon?45:0;
    const parts=[window*.35,trend===null?null:trend*.30,echo.value===null?null:echo.value*.2,clamp(margin*2.5)*.15];
    const missing=[...(!p.heat.length?['热度']:[]),...(!p.comments.length?['评论']:[])];
    const score=missing.length?null:Math.round(parts.reduce((a,b)=>a+b,0));
    const caution=echo.risk||p.cost>=p.price||p.unavailable;
    const gap=p.last?day(p.start)-day(p.last):null;
    const back=gap>=30&&today-day(p.start)<=14;
    const action=left<0?'已下市':toStart>0?(soon?'即将上市':'待上市'):caution?'暂缓推广':closing?'临近下市':back&&score>=75?'建议返场':score>=80?'当季主推':'常规在售';
    const reason={
      '已下市':'窗口已结束，暂停投放，等待下一季到货。','待上市':'尚未进入备货期，先核对供应计划。','即将上市':'可提前备素材，开售前确认库存和价格。',
      '暂缓推广':echo.risk?'负面评论 '+echo.minus.length+'/'+p.comments.length+'（'+(echo.minus.length*100/p.comments.length).toFixed(1)+'%），达到 35%，先复核品质。':p.stockPending?'同名商品有缺货记录，品类或产地不同，先核对供货。':p.unavailable?'已标记缺货，先核实到货。':'售价未高于成本，先复核定价。',
      '临近下市':'控制补货，优先消化存量，及时撤下物料。','建议返场':'两季间隔 '+gap+' 天（至少 30 天），上市已过 '+(-toStart)+' 天（0–14 天），'+score+' 分（至少 75 分）。',
      '当季主推':'在售窗口充足，适合作为本期主推。','常规在售':missing.length?'缺少'+missing.join('和')+'，仅显示在售情况，不计算总分。':'可维持常规陈列，结合热销商品搭配推广。'
    }[action];
    return {...p,echo,margin,delta,trend,left,toStart,closing,active,parts,score,missing,action,reason,eligible:active&&!caution};
  }
  const rank=(products,date)=>products.map(p=>analyze(p,date)).sort((a,b)=>(b.score??-1)-(a.score??-1)||a.id-b.id);
  const pairWith=(products,p)=>products.filter(q=>q.id!==p.id&&q.eligible&&!q.closing&&q.score!==null).sort((a,b)=>(b.category!==p.category)-(a.category!==p.category)||b.score-a.score)[0];
  const money=n=>n.toFixed(2).replace(/0$/,'');
  function voice(brand){
    const tone=tones.indexOf(brand.tone);
    const intro=['街坊们，今天的菜篮子里多了一份时令好味。','把这一季的风物，端上日常餐桌。','今天的鲜味搭子，有着落了！'][tone];
    const scene=['一家人坐下来，一起尝尝。','尝一口，也就记住了这个时节。','约上饭搭子，来试试这口鲜！'][tone];
    return {intro,scene};
  }
  function generate(p,brand,channel,pair,withPrice=true,brief=''){
    const tone=tones.indexOf(brand.tone),c=channels.indexOf(channel);
    if(c<0||tone<0) throw Error('请先选择品牌风格和渠道');
    const {intro,scene}=voice(brand);
    const tag=['今日尝鲜','时令小记','尝鲜清单'][tone];
    const title=[tag+'｜'+p.name,p.name+'到店啦',p.name+'正当季'][c].slice(0,20);
    const sub=p.point;
    const offer=withPrice?'，¥'+money(p.price)+'/斤':'';
    const joint=pair?'\n搭配推荐　'+pair.name+'，'+pair.point+'。':'';
    const hook=p.action==='建议返场'?'本季又见'+p.name+'。':p.closing?p.name+'的时令窗口快结束了。':'';
    const closing=['收藏这份时令清单','到店选购，欢迎留言','来店里尝鲜'][c];
    const info=p.origin+'的'+p.name+offer+'。'+sub+'。';
    // A review sample isn't permission to quote a customer in an advert.
    const note=brief?'\n'+brief:'';
    const body=[
      intro+'\n'+hook+info+joint+'\n'+scene+note+'\n\n'+brand.phrase+'\n#'+brand.name+' #'+p.name+' #时令好物',
      intro+'\n'+hook+info+joint+note+'\n'+scene+'\n到货和余量以门店为准。\n'+brand.name+' · '+brand.phrase,
      hook+info+joint+note+'\n'+scene+'\n'+brand.name+' · '+brand.phrase
    ][c];
    return {title,sub,body,closing};
  }
  const clean=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu,c=>c==='%'?c:'');
  function conflicts(brand,fields){
    const terms=new Set([...restrictions,...brand.bans.split(/[，,、\s]+/).filter(Boolean)]);
    const values=fields.map(clean);
    return [...terms].filter(term=>clean(term)&&values.some(s=>s.includes(clean(term))));
  }
  function check(d){
    const issues=[];
    const all=[d.title,d.sub,d.body,d.closing,d.brand.name,d.brand.phrase,d.product.name,d.product.origin,d.pair?.name||''];
    const fields=['标题','海报卖点','正文','行动引导'];
    fields.forEach((f,i)=>{if(!all[i].trim()||all[i].length>[20,32,400,16][i]) issues.push(f+'为空或超出字数');});
    for(const term of conflicts(d.brand,all)){
      issues.push('请替换'+(restrictions.includes(term)?'通用限制词':'品牌禁用词')+'「'+term+'」');
    }
    if(!d.body.includes(d.brand.phrase)) issues.push('正文需保留品牌用语「'+d.brand.phrase+'」');
    if(!d.body.includes(d.product.name)) issues.push('正文缺少商品名「'+d.product.name+'」');
    if(d.pair&&!d.body.includes(d.pair.name)) issues.push('正文缺少搭配商品「'+d.pair.name+'」');
    if(!d.product.eligible||d.pair&&!d.pair.eligible) issues.push('窗口外、供货待核、负面预警或无正毛利商品仅可预拟，请核实数据后重新选品');
    if(!d.image) issues.push('请选择已授权的配图');
    return issues;
  }
  function review(d,decision,note,confirmed=false){
    if(!d) throw Error('没有待处理的初稿');
    if(decision==='return'){
      if(d.status!=='pending'||!note.trim()) throw Error('请填写退回原因');
      return {...d,status:'editing',note:note.trim()};
    }
    const errors=check(d);
    if(errors.length) throw Error(errors[0]);
    if(decision==='submit'&&d.status==='editing') return {...d,status:'pending'};
    if(decision==='approve'&&d.status==='pending'&&confirmed) return {...d,status:'approved',note:note.trim()};
    throw Error('请先提交，并由人工完成核对确认');
  }
  function copyText(d){
    if(d.status!=='approved'||check(d).length) throw Error('请先完成审稿');
    return [d.title,d.body,d.closing,d.demo?'（合成示例，仅供演示）':''].filter(Boolean).join('\n\n');
  }
  const api={sampleDate,sampleProducts,template,sourceTemplate,columns,day,parse,nameKey,sentiment,analyze,rank,pairWith,generate,voice,conflicts,check,review,copyText,brands,tones,channels,restrictions,money};
  if(typeof module!=='undefined') module.exports=api;
  else root.Market=api;
})(globalThis);
