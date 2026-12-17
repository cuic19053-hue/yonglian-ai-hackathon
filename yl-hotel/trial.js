/* 换班试算只读台账。计算使用千分之一单位，分组展示，不把不同单位或方向抵消。 */
(() => {
  'use strict'
  const H=globalThis.Hotel
  const sample={
    counts:'P1 牙具 套 3楼 早 14:00 14 10\nP2 牙具 套 4楼 早 14:00 24 20\nP3 牙具 套 5楼 早 14:00 30 ?\nP4 牙具 套 3楼 早 14:00 13 10\nP5 牙具 套 3楼 早 14:00 12 10\nP6 牙具 套 6楼 早 14:00 11 10',
    slips:'T3 牙具 套 4楼 早 13:55 退 4 P2 待核\nT2 牙具 套 3楼 早 13:54 退 4 P1 待核\nT5 牙具 套 3楼 中 13:40 退 5 P4,P5 待核',
    minutes:'30',note:''
  }
  const fmt=n=>String(n/1000)
  const identity=s=>s.normalize('NFKC').toUpperCase()
  // A live floor row is one current stock position. Never add prior counts to it.
  function floorCounts(db,i) {
    const g=H.goods[i]
    return H.floors.map(floor=>{
      const b=H.floorTrail(db,floor,i)
      return [b.current?'#'+b.current.id:'待盘-'+floor,g.name,g.unit,floor,'未标',
        b.current?b.previous.time:'-',b.book,b.actual??'?'].join(' ')
    }).join('\n')
  }

  function parse(text,count) {
    const lines=text.split(/\r?\n/).filter(s=>s.trim()).map(s=>s.trim().split(/\s+/))
    if(lines.length>30)throw Error('每组最多 30 行，请分批试算')
    return lines.map((r,i)=>{
      const fail=reason=>{throw Error((count?'盘点':'凭证')+'第 '+(i+1)+' 条 · '+reason)}
      if(count&&r.length===7)r.push('?')
      if(r.length!==(count?8:10)||r.slice(0,5).some(v=>/^[?*-]$|[,，]/.test(v)))fail('请核对列数和来源，列间用空格')
      const [id,name,unit,floor,shift,stamp]=r
      const good=H.catalog.find(g=>g.name===name||g.alias.includes(name))
      const item=good?.name||name
      if(count&&good&&unit!==good.unit)fail(item+' 请用 '+good.unit+'，不自动换算')
      const missing=count&&['?','-','缺盘'].includes(r[7])
      const date=(stamp.includes('T')?'':H.day+'T')+stamp
      const time=Date.parse(date+'Z')
      if(!(missing&&stamp==='-')&&(![16,19].includes(date.length)||!Number.isFinite(time)||
        new Date(time).toISOString().slice(0,date.length)!==date))fail('时间须为 HH:mm 或 YYYY-MM-DDTHH:mm，可含秒')
      const qty=x=>{
        if(!/^\d{1,7}(\.\d{1,3})?$/.test(x)||Number(x)>999999||
          (unit!=='千克'&&!Number.isInteger(+x)))fail('数量须为 0 至 999999 的整数，千克最多三位小数')
        return Math.round(Number(x)*1000)
      }
      const row={id,item,unit,floor,shift,time,stamp,fixed:0,duplicate:lines.some((l,k)=>k!==i&&identity(l[0])===identity(id))}
      if(count){
        const book=qty(r[6]),gap=missing?null:qty(r[7])-book
        return {...row,book,actual:r[7],missing,need:Math.abs(gap??0),dir:gap<0?'退':'领'}
      }
      const [dir,q,ref,status]=r.slice(6),amount=qty(q),refs=ref.split(/[,，]/)
      if(!['退','领'].includes(dir)||!amount||!['待核','已记','排除'].includes(status))fail('核对退领方向、正数量与状态')
      if(ref!=='*'&&refs.some(v=>!v||['?','*','-'].includes(v)))fail('关联单用逗号分隔，无关联填 *')
      return {...row,dir,amount,refs,ref,status}
    })
  }

  // Breadth-first augmenting paths. The residual graph is also used to bound
  // each allocation over all maximum-coverage plans, independent of input order.
  function flow(g,s,d,limit=Infinity){
    let total=0
    while(total<limit){
      const prev=Array(g.length).fill(-1),q=[s]
      prev[s]=s
      for(const x of q){
        if(prev[d]>=0)break
        g[x].forEach((c,y)=>{if(c>0&&prev[y]<0){prev[y]=x;q.push(y)}})
      }
      if(prev[d]<0)break
      let add=limit-total
      for(let y=d;y!==s;y=prev[y])add=Math.min(add,g[prev[y]][y])
      for(let y=d;y!==s;y=prev[y]){g[prev[y]][y]-=add;g[y][prev[y]]+=add}
      total+=add
    }
    return total
  }
  function trial({counts,slips,minutes},db){
    if(!/^\d{1,3}$/.test(minutes)||+minutes>240)throw Error('时间窗限 0 至 240 整分钟')
    const P=parse(counts,true),T=parse(slips,false)
    if(!P.length)throw Error('需至少一张盘点单')
    const blocked=new Set()
    if(db){
      for(const d of db.docs)for(const id of [d.code,d.sourceNo,d.transferNo])if(id)blocked.add(identity(id).replace(/\s/g,''))
      for(const e of db.events)blocked.add('#'+e.id)
    }
    for(const t of T){
      const unknown=t.refs.filter(id=>id!=='*'&&!P.some(p=>p.id===id&&!p.duplicate&&!p.missing))
      if(t.duplicate)t.block='凭证重号'
      else if(t.status!=='待核')t.block=t.status
      else if(blocked.has(identity(t.id)))t.block='编号已在台账，先查原单'
      else if(unknown.length)t.block='关联单缺失、重号或缺盘 '+unknown.join(',')
    }
    const end=1+P.length+T.length
    const cap=Array.from({length:end+1},()=>Array(end+1).fill(0))
    const edges=[],rejected=[],baseline=[],used=new Set()
    let errors=0,known=0
    P.forEach((p,i)=>{
      if(p.duplicate||p.missing){
        rejected.push(p.id+(p.duplicate?' 重号，整组隔离':' 缺盘，补盘后再算'))
        return
      }
      if(!p.need)return
      known++
      const v=1+i
      cap[v][end]=p.need
      const j0=T.findIndex((t,j)=>!used.has(j)&&!t.duplicate&&t.status==='待核'&&t.amount===p.need)
      if(j0>=0){used.add(j0);p.oldMatch=true}
      T.forEach((t,j)=>{
        const u=P.length+1+j,seconds=(p.time-t.time)/1000,bad=[]
        if(t.block)bad.push(t.block)
        for(const [key,label] of [['item','物料'],['unit','单位'],['floor','楼层或去向'],['dir','方向']])
          if(p[key]!==t[key])bad.push(label+'不符')
        if(t.ref!=='*'&&!t.refs.includes(p.id))bad.push('关联单不符')
        if((t.shift!==p.shift||p.shift==='未标')&&!t.refs.includes(p.id))bad.push('跨班或班次未知，缺明确关联')
        if(seconds<0||seconds>minutes*60)bad.push(seconds<0?'盘后发生':'超窗 '+H.round(seconds/60)+' 分')
        const pair=t.id+' → '+p.id
        if(j===j0){
          baseline.push(pair+(bad.length?' × '+bad.join('、'):' · 条件相容'))
          if(bad.length)errors++
        }
        if(bad.length){
          rejected.push(pair+' · '+bad.join('、'))
          if(t.refs.includes(p.id)&&!t.issue)t.issue=p.id+' · '+bad.join('、')
          return
        }
        cap[0][u]=t.amount
        cap[u][v]=Math.min(p.need,t.amount)
        edges.push({p,t,u,v,pair,seconds})
      })
    })
    flow(cap,0,end)
    const candidates=[]
    let stable=0
    for(const {u,v,p,t,pair,seconds} of edges){
      // Remove this edge in both directions. A path around it can shift the
      // allocation without changing total flow, including via source or sink.
      function reroute(x,y,n){
        if(!n)return 0
        const g=cap.map(r=>r.slice())
        g[u][v]=g[v][u]=0
        return flow(g,x,y,n)
      }
      const current=cap[v][u],lo=current-reroute(u,v,current),hi=current+reroute(v,u,cap[u][v])
      if(!hi){rejected.push(pair+' · 只有减少总覆盖量才能采用，另查原联');continue}
      if(lo===hi){p.fixed+=hi;t.fixed+=hi;stable++}
      const shift=[p.shift,t.shift].includes('未标')?'班次未知':t.shift===p.shift?'同班':'跨班 '+t.shift+'→'+p.shift
      const why=[p.item,p.floor,shift,'盘前 '+H.round(seconds/60)+' 分',t.ref==='*'?'无指定单':'关联 '+t.ref].join(' · ')
      candidates.push({ticket:t.id,count:p.id,lo,hi,why,pair,amount:(lo===hi?'待核 '+fmt(hi):'争用 '+fmt(lo)+'–'+fmt(hi))+p.unit})
    }
    const groups=new Map()
    for(const [i,p] of P.entries()){
      if(p.duplicate||p.missing||!p.need)continue
      const key=[p.item,p.unit,p.dir].join(' ')
      if(!groups.has(key))groups.set(key,{item:p.item,unit:p.unit,dir:p.dir,need:0,rest:0,old:0,min:0})
      const g=groups.get(key)
      g.need+=p.need;g.rest+=p.need-p.fixed;g.min+=cap[1+i][end]
      if(!p.oldMatch)g.old+=p.need
    }
    return {known,missing:P.filter(p=>p.missing||p.duplicate).length,stable,errors,candidates,rejected,baseline,
      counts:P,slips:T,groups:[...groups.values()]}
  }
  H.trial={sample,fmt,floorCounts,trial}
})()
