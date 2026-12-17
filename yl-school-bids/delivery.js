// 分批核价只读报价快照。保存的是可复算的采购和交货条件，不向报价表回填模拟价。
(function(root){
'use strict'
function createDelivery({catalog, cents, money, validDate, quoteStatus}){
  const month=/^20[2-9]\d-(0[1-9]|1[0-2])$/
  const items=new Map(catalog.map(i=>[i.id,i]))
  const kg=grams=>grams/1000
  const need=(ok,message)=>{if(!ok)throw Error(message)}
  const text=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[\r\n]/.test(v)
  const fields=['source','from','to','price','net','method','loads','plan']
  const copy=v=>Object.fromEntries(fields.map(k=>[k,v[k]]))
  function split(qty,method,loads){
    const total=qty*1000
    need(typeof loads==='string'&&loads.length<=1200,'请填写交货批次')
    if(method==='even'){
      need(/^\d{1,2}$/.test(loads)&&+loads>0&&+loads<=62,'均分批数须为 1 至 62 的整数')
      const count=Number(loads)
      // 余下的克依次分给前几批，不能每批独立四舍五入。
      return Array.from({length:count},(_,i)=>Math.floor(total/count)+Number(i<total%count))
    }
    need(method==='list','请选择均分或逐批填写')
    const chunks=loads.split(/[,，、\n]/)
    need(chunks.length<=62,'逐批最多填写 62 批')
    const weights=chunks.map((v,i)=>{
      need(/^\d{1,5}(\.\d{1,3})?$/.test(v.trim())&&+v>0&&+v<=10000,
        '第 '+(i+1)+' 批请填正数，最多三位小数，用逗号或换行分隔')
      return Math.round(+v*1000)
    })
    const sum=weights.reduce((a,b)=>a+b,0)
    need(sum===total,'已填 '+kg(sum)+' 公斤，快照 '+qty+' 公斤，'+(sum<total?'还差 ':'多出 ')+kg(Math.abs(sum-total))+' 公斤，请核对批量')
    return weights
  }
  function calculate(data,sku,input,archive=false){
    const line=data.lines.find(x=>x[0]===sku)
    need(line,'快照未列本品，请核对项目与版本')
    const [,price,qty,cost,name,,pack,unit]=line
    const item=items.get(sku)
    need(unit==='公斤'&&name&&pack,'请核对快照，需有品名、规格且按公斤报价')
    need(archive||item?.unit===unit&&item.name===name&&item.pack===pack,'目录规格或单位已变化，请先复核关联报价')
    const limit=10000-Math.round(data.threshold*100)
    need(limit>0&&limit<10000,'请补齐快照警戒线')
    need(text(input?.source,60),'请填写供货单号或原行，最多 60 字')
    need(text(input.plan,60),'请标明交货计划依据，最多 60 字')
    need([input.from,input.to].every(m=>typeof m==='string'&&month.test(m))&&input.from<=input.to,'请按先后顺序填写供货起止月')
    need(input.from<=data.month&&input.to>=data.month,'供货单未覆盖快照月 '+data.month+'，请核对原单')
    need(typeof input.price==='string'&&input.price.length<=32,'请填写箱价')
    const boxPrice=cents(input.price)
    need(typeof input.net==='string'&&/^\d{1,3}(\.\d{1,3})?$/.test(input.net)&&+input.net>0,
      '请填写每箱净重 0.001 至 999.999 公斤')
    const net=Math.round(+input.net*1000)
    const weights=split(qty,input.method,input.loads)
    const revenue=price*qty
    const count=g=>weights.reduce((n,w)=>n+Math.ceil(w/g),0)
    const boxes=count(net),pool=Math.ceil(qty*1000/net)
    const spend=boxes*boxPrice,pooled=revenue-pool*boxPrice
    const profit=revenue-spend,total=data.profit+cost*qty-spend
    // 以分、克判断，不将近似公斤价用于采购或反推。
    const divisor=BigInt(qty*limit)
    const floor=Number((BigInt(spend)*10000n+divisor-1n)/divisor)
    const maxPrice=Math.floor(revenue/boxes)
    let minNet=null
    if(count(999999)*boxPrice<=revenue){
      let lo=1,hi=999999
      while(lo<hi){
        const mid=Math.floor((lo+hi)/2)
        if(count(mid)*boxPrice<=revenue)hi=mid
        else lo=mid+1
      }
      minNet=lo
    }
    const batches=weights.map(w=>{
      const n=Math.ceil(w/net)
      return {weight:kg(w),boxes:n,rest:kg(n*net-w),spend:n*boxPrice}
    })
    const flag=profit<0?'本品亏损':price<floor?'低于警戒线':'本品达标'
    const costCode=Number.isSafeInteger(data.costVersion)?'C'+data.costVersion:'成本版未知'
    return {name,sku,qty,price,costCode,cost,net,boxPrice,boxes,pool,profit,total,spend,pooled,revenue,batches,maxPrice,minNet,floor,
      extra:boxes-pool,rest:kg(boxes*net-qty*1000),flip:pooled>=0&&profit<0,flag,threshold:data.threshold}
  }
  // 版本只在本项目内有意义。旧单永远按原 V 重算，换校换月不带入新项目范围。
  function quoteFor(b,r){
    return b.quote?.rev===r.rev?b.quote:b.history?.find(q=>q.rev===r.rev)
  }
  function entries(b){
    const seen=new Set(),out=[]
    for(const r of b.deliveries||[]){
      const q=quoteFor(b,r)
      if(q.data.client!==b.client||q.data.month!==b.month||seen.has(r.sku))continue
      seen.add(r.sku)
      if(!r.withdrawn)out.push(r)
    }
    return out
  }
  function status(b,r,quoteState){
    if(!b.quote)return '待关联报价'
    if(b.quote.rev!==r.rev)return b.quote.data.lines.some(l=>l[0]===r.sku)?'已换版，重算':'新版未列本品'
    if(quoteState!=='已关联')return '报价变动，先复核'
    if(b.due!==r.due)return '截标日变动，重算'
    if(b.owner!==r.owner)return '负责人变动，重交'
    return r.reply?.action==='return'?'退回采购重询':r.reply?'已回签':'待投标复核'
  }
  function list(s,b){
    const records=entries(b)
    if(!records.length)return []
    const state=quoteStatus(s,b)
    return records.map(r=>({r,state:status(b,r,state),result:calculate(quoteFor(b,r).data,r.sku,r.input,true)}))
  }
  function hand(s,b,sku,input,ack){
    need(ack,'请先核对两项来源、独立整箱条件和原报价')
    need(quoteStatus(s,b)==='已关联','请先复核并关联当前报价，再按新快照重算')
    const x=calculate(b.quote.data,sku,input)
    const prev=entries(b).find(r=>r.sku===sku)
    if(prev&&prev.input.source===input.source){
      const old=prev.input
      need(cents(old.price)===x.boxPrice&&+old.net===+input.net&&old.from===input.from&&old.to===input.to,
        '供货条件已变，请更新供货单号或补充原行的修订版次')
    }
    // 仅改金额补零、列表分隔符或切换成同一组逐批值，都不能顶掉原回签。
    if(prev&&prev.rev===b.quote.rev&&prev.due===b.due&&prev.owner===b.owner&&
      prev.input.source===input.source&&prev.input.plan===input.plan){
      const prior=split(x.qty,prev.input.method,prev.input.loads)
      need(prior.length!==x.batches.length||prior.some((g,i)=>kg(g)!==x.batches[i].weight),
        '本版条件已交接，请到投标项目复核')
    }
    const r={no:(b.deliveries?.length||0)+1,rev:b.quote.rev,due:b.due,owner:b.owner,sku,
      input:copy(input),at:new Date().toISOString()}
    ;(b.deliveries??=[]).unshift(r)
    return r
  }
  function respond(s,b,no,action,note,ack){
    const item=list(s,b).find(x=>x.r.no===no)
    need(item,'核价单已变动，请重新打开项目')
    need(ack&&text(note,120),'请填写处理意见并勾选确认')
    const entry={note,action,at:new Date().toISOString()}
    if(action==='withdraw'){item.r.withdrawn=entry;return}
    need(['reply','return'].includes(action)&&item.state==='待投标复核','请先核对版本、负责人和日期，不能重复回签')
    item.r.reply=entry
  }
  function validate(b){
    if(b.deliveries===undefined)return
    need(Array.isArray(b.deliveries),'分批核价记录不完整')
    const dated=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))
    const ok=(v,actions)=>v===undefined||text(v?.note,120)&&dated(v.at)&&actions.includes(v.action)
    b.deliveries.forEach((r,i)=>{
      const q=r&&quoteFor(b,r)
      need(q&&r.no===b.deliveries.length-i&&validDate(r.due)&&text(r.owner,100)&&dated(r.at)
        &&ok(r.reply,['reply','return'])&&ok(r.withdrawn,['withdraw']),'分批核价依据不完整')
      calculate(q.data,r.sku,r.input,true)
    })
  }
  function csvRows(s,b){
    const rows=list(s,b)
    if(!rows.length)return []
    return [['分批核价 · 内部模拟','原报价','状态','商品编号','品名','原单','起月','止月','元/箱','公斤/箱','交货依据','逐批公斤','原售价','月量','整月箱数','逐批箱数','余量公斤','整月毛利元','逐批毛利元','仅替换本品的整标毛利元','结论','原截标日','交接对象','原回签意见','登记时间','回签时间',
      '项目编号','快照成本版','原进价元/公斤','警戒线%','最低保本公斤/箱','最高保本元/箱','逐批达标售价元/公斤'],
      ...rows.map(({r,state,result:x})=>['D'+r.no+' · 逐批整箱，余量不抵扣','V'+r.rev,state,r.sku,x.name,
        r.input.source,r.input.from,r.input.to,money(x.boxPrice),kg(x.net),r.input.plan,
        x.batches.map(a=>a.weight).join(' / '),money(x.price),x.qty,x.pool,x.boxes,x.rest,x.pooled/100,x.profit/100,
        x.total/100,x.flag,r.due,r.owner,r.reply?(r.reply.action==='return'?'退回重询 · ':'复核完成 · ')+r.reply.note:'',r.at,r.reply?.at,
        b.id,x.costCode,money(x.cost),x.threshold,x.minNet?kg(x.minNet):'超上限',money(x.maxPrice),x.floor>9999999?'超上限':money(x.floor)])]
  }
  return {calculate,hand,respond,list,validate,csvRows,quoteFor}
}
if(typeof module==='object')module.exports=createDelivery
else root.createDelivery=createDelivery
})(globalThis)
