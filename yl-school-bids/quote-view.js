// 本地报价工作台。这里只负责展示，写入仍经主页面的人工核对和存档检查。
(function(root){
'use strict'
root.createQuoteView=function({B,W,I,h,fmt,pct,signed,btn,ctl,tag}){
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)')
  const running=new Set()
  const tween=(el,frames,duration,delay=0,easing='cubic-bezier(.23,.72,.25,1)')=>{
    if(!el?.animate||reduce.matches)return
    const effect=el.animate(frames,{duration,delay,easing,fill:'backwards'})
    running.add(effect)
    effect.onfinish=effect.oncancel=()=>running.delete(effect)
  }
  const stop=()=>{for(const motion of running)motion.cancel();running.clear()}
  reduce.addEventListener?.('change',stop)

  function animateMeter(container){
    const rail=container?.querySelector('.gauge-track')
    if(!rail||reduce.matches)return
    const start=rail.dataset.start+'%',end=rail.dataset.end+'%'
    if(start===end)return
    const pin=rail.querySelector('.gauge-pin'),duration=580
    const gauge=rail.closest('.gauge')
    // 位移和变色共用同一进度，颜色在实际越过警戒线时切换。
    const ratio=(parseFloat(rail.style.getPropertyValue('--limit'))-parseFloat(start))/(parseFloat(end)-parseFloat(start))
    const at=Math.max(0,Math.min(1,ratio))
    if(gauge.dataset.crossed==='true'){
      const old=gauge.dataset.low==='true'?'var(--green)':'var(--risk)'
      tween(pin,[{color:old},{color:old,offset:Math.max(0,at-.015)},
        {color:'var(--tone)',offset:Math.min(1,at+.015)},{color:'var(--tone)'}],duration,0,'ease-in-out')
    }
    tween(pin,[{left:start},{left:end}],duration,0,'ease-in-out')
    tween(rail.querySelector('.gauge-travel'),[{transform:'scaleX(0)'},{transform:'scaleX(1)'}],duration,0,'ease-in-out')
    tween(container.querySelector('.crossing'),[{transform:'translateY(2px)'},{transform:'none'}],180,80+at*355)
  }
  function reveal(panel,mode){
    stop()
    if(!mode||reduce.matches)return
    if(mode==='month' || mode==='previous'){
      const distance=mode==='previous'?'-10px':'10px'
      tween(document.querySelector('.source-button'),[{opacity:.78,transform:'translateX('+distance+')'},{opacity:1,transform:'none'}],290)
      tween(document.querySelector('.summary .amount strong'),[{opacity:.78},{opacity:1}],300)
    }
    if(!panel)return
    if(mode==='line'||mode==='import')tween(panel.querySelector('.product-portrait'),[{transform:'translateX(-7px)',opacity:.7},{transform:'none',opacity:1}],250)
    animateMeter(panel)
    if(mode==='adjust'||mode==='import'){
      const row=panel.querySelector('.quote-ref.affected')
      tween(row,[{backgroundColor:'#fff6e6'},{backgroundColor:'#ffdfa7',offset:.4},{backgroundColor:'#fff6e6'}],520,510,'ease-in-out')
      tween(row?.querySelector('.next-step .ico'),[{transform:'none'},{transform:'translateX(4px)'},{transform:'none'}],410,540,'ease-in-out')
    }
  }
  const portrait=r=>r.art==='tomato'?'<img class="product-portrait" src="tomatoes.svg" alt="">':
    `<span class="product-portrait">${produce(r)}</span>`
  const number=n=>n.toLocaleString('zh-CN')
  function meterHTML(m,label='单品毛利率'){
    if(m.empty)return '<div class="removed-note">本月用量为 0，已移出报价，不计算低毛利。</div>'
    const change=m.previous!==null
    const tone=m.low?'under':'over'
    const rounded=m.low&&pct(m.rate)===pct(m.threshold)
    const axis=v=>v.toLocaleString('zh-CN',{maximumFractionDigits:2})+'%'
    return `<div class="gauge ${tone}" data-crossed="${m.crossed}" data-low="${m.low}">
      <div class="gauge-heading"><span>${label}</span><b class="crossing">${I(m.low?'alert':'check',14)}${m.status}</b></div>
      <div class="gauge-number">${change?`<span>${m.fromLabel} ${pct(m.previous)}</span>${I('arrow',18)}`:''}<strong>${pct(m.rate)}</strong></div>
      <div class="gauge-plot">
        <div class="gauge-track" data-start="${m.start}" data-end="${m.point}" style="--limit:${m.mark}%;--now:${m.point}%">
          <i class="gauge-limit"></i>
          ${change?`<i class="gauge-travel" style="left:${Math.min(m.start,m.point)}%;width:${Math.abs(m.start-m.point)}%;transform-origin:${m.point>m.start?'left':'right'}"></i><i class="gauge-was" style="left:${m.start}%"></i>`:''}
          <i class="gauge-pin"></i>
        </div>
        <div class="gauge-scale"><span>${axis(m.left)}</span><b style="left:${Math.min(74,Math.max(26,m.mark))}%">${m.threshold}% 警戒线</b><span>${axis(m.right)}</span></div>
      </div>
      ${rounded?'<small>显示值已四舍五入，按未舍入毛利率仍低于警戒线。</small>':''}
    </div>`
  }

  function refLine({b,original,state,review,change,external},r,s){
    const ticket=B.delivery.list(s,b).find(x=>x.r.sku===r.id)
    const price=original?'快照 ¥'+fmt(original[1]):'快照无本品'
    const note=!review?'尚无报价快照':!change?price:
      !original?'快照无本品 → 新增 ¥'+fmt(r.price):!r.qty?price+' → 已移出':
      original[1]!==r.price?price+' → ¥'+fmt(r.price)+' · '+change.reasons.join('、'):
      original[2]!==r.qty?'用量 '+number(original[2])+' → '+number(r.qty)+' '+r.unit:
      original[3]!==r.cost?'进价 ¥'+fmt(original[3])+' → ¥'+fmt(r.cost):price+' · '+change.reasons.join('、')
    const action=!review?'关联报价':external?'复核换版':review.changed?'复核差异':'查看项目'
    return `<div class="quote-ref ${change?'affected':!review?'unlinked':''}" data-project="${h(b.id)}">
      <div class="ref-caption">${btn('inspect-project',h(b.name),'','text',b.id)}
      ${tag((b.quote?'V'+b.quote.rev+' · ':'')+state,review?.changed?'amber':review?'green-tag':'')}</div>
      <small>${h(b.owner)} · ${b.due} 截标</small>
      <div class="ref-detail"><span>${note}</span>${btn(review&&!review.changed?'inspect-project':'review-project',action+I('right',14),'','text next-step',b.id,'aria-label="'+action+' · '+h(b.name)+'"')}</div>
      ${original&&r.unit==='公斤'?btn('drop-quote','分批核价 · '+(ticket?'D'+ticket.r.no+' '+ticket.state:'整月与逐批对照')+I('right',14),'','text drop-launch',b.id):''}
    </div>`
  }
  function detail(s,r,{from,pinned}={}){
    if(!r)return `<div class="empty-detail">${I('search',28)}<b>暂无所选商品</b><span>更换品类或清空搜索后，再查看毛利和标书。</span></div>`
    const c=B.clientOf(s),source=W.lineSource(s,r),refs=W.references(s,r)
    const m=W.meter(r.price,r.cost,r.qty,c.threshold,from||source.from)
    const ceiling=m.floor>9999999
    const sourceName=[source.code,source.label].filter(Boolean).join(' · ')
    const origin=source.index!=null?btn('line-source',h(sourceName)+I('right',13),'','text line-source',source.index):
      `<span class="line-source">${h(sourceName)}</span>`
    const prompt=ceiling?'底价超过可填上限，请核实进价和单位':!r.qty?'填入用量可恢复报价':
      r.low?'按当前用量，达标需增加报价 ¥'+fmt(m.delta):'现价已达标 · 预计毛利 ¥'+fmt((r.price-r.cost)*r.qty)
    const related=refs.filter(x=>x.change).length
    return `<div class="detail-body" data-sku="${r.id}" data-month="${s.month}" data-client="${h(c.id)}">
      <div class="detail-title"><div class="row">${I('list',18)}<h2>单品核价</h2><small>${h(c.name)} · ${s.month}</small></div>
        <div class="detail-arrows">${btn('sheet-focus','商品清单','list','text sheet-focus')}${btn('step-line',I('left',17),'','icon-btn',-1,'aria-label="上一项商品"')}${btn('step-line',I('right',17),'','icon-btn',1,'aria-label="下一项商品"')}</div>
      </div>
      ${pinned?`<div class="line-pinned">本品已退出当前筛选${btn('locate-line','定位商品','','text',r.id)}</div>`:''}
      <div class="product-caption">
        <div><h3>${h(r.name)}</h3><small>${r.id} · ${r.category} · ${r.pack} / ${r.unit}</small>${origin}</div>${portrait(r)}
      </div>
      <dl class="price-flow">
        <div><dt>采购进价</dt><dd>${source.oldCost!=null?`<del>${fmt(source.oldCost)}</del>`:''}${fmt(r.cost)}</dd></div>
        <div><dt>对客单价</dt><dd>${fmt(r.price)}</dd></div>
        <div><dt>月用量<em>（${r.unit}）</em></dt><dd>${number(r.qty)}</dd></div>
      </dl>
      ${meterHTML(m)}
      <div class="floor-line"><div><span>内部底价</span> <b>¥${fmt(m.floor)}</b><span> / ${r.unit}</span></div>
        ${btn(m.low&&!ceiling?'try-floor':'desk-adjust',m.low&&!ceiling?'按底价试算':'调整报价','edit','primary',r.id)}
      </div>
      <small class="line-note">${prompt}</small>
      <div class="ref-heading">${I('bids',17)}<h3>标书快照</h3> <span>${related?'本品影响 '+related+' 份':s.month+' · 同校 '+refs.length+' 份'}</span></div>
      <div class="ref-list" ${refs.length>1?'role="region" tabindex="0" aria-label="同校同月标书，当前商品差异优先，然后按截标日排序"':''}>${refs.map(x=>refLine(x,r,s)).join('')||'<small>该校本月没有在册标书。</small>'}</div>
    </div>`
  }

  return {portrait,meterHTML,animateMeter,reveal,stop,detail}
}
})(globalThis)
