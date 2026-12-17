(function(root){
'use strict'
root.createPackView=function({h,fmt,pct,signed,btn,modal,download,checkCurrent}){
  const P=root.PackTrial,$=id=>document.getElementById(id)
  const key='yl-school-bids:pack-inputs:v1'
  // 仅保留当前标签的最后一份输入。每次打开都重新读取同月月表及项目，绝不把结果写回调价表。
  let memory,base
  const fields=['price','unit','net','source']
  function recalled(fallback){
    let value=memory
    try{value=JSON.parse(sessionStorage.getItem(key))||value}catch{}
    if(value?.month!==base.month||value?.sku!==base.item.id)return fallback
    if(!['from','to'].every(k=>typeof value[k]==='string')||
      !['prior','offer'].every(id=>fields.every(k=>typeof value[id]?.[k]==='string')))return fallback
    return value
  }
  function clear(){
    memory=null
    try{sessionStorage.removeItem(key)}catch{}
  }
  function read(){
    const line=id=>Object.fromEntries(fields.map(k=>[k,$(id+k).value.trim()]))
    return {sku:base.item.id,month:base.month,prior:line('prior'),offer:line('offer'),
      from:$('packFrom').value,to:$('packTo').value,whole:$('packWhole').checked}
  }
  function entry(id,label,line){
    const input=(k,name,attr)=>`<label>${name}<input id="${id+k}" aria-label="${label+name}" value="${h(line[k])}" ${attr}></label>`
    return `<div class="pack-line"><strong>${label}</strong>
      ${input('price','原价（元）','inputmode="decimal" maxlength="32"')}
      ${input('unit','计价单位','list="packUnits" maxlength="12" placeholder="箱或公斤"')}
      ${input('net','净重（公斤/箱）','inputmode="decimal" maxlength="32" placeholder="必填"')}
      ${input('source','来源 / 原行','maxlength="60" placeholder="单号及行号"')}
      </div>`
  }
  function formula(line,value){
    return h(line.price)+' 元/'+h(line.unit)+(line.unit==='箱'?' ÷ '+h(line.net)+' 公斤/箱':'')+' = '+value+' 元/公斤'
  }
  function decision(report){
    const {result:r,issues,rows,input}=report
    if(!r)return `<section class="pack-hold"><strong>暂停试算 · 不采用新单</strong>
      ${issues.map(issue=>`<div>${h(issue)}</div>`).join('')}</section>`
    const own=rows.find(row=>!row.bid&&row.client===base.active)
    const tone=r.actual==='涨价'?'up':''
    const mode=report.whole?'整箱':'分摊'
    const bound=own?.minNet==null?'一箱已超收入':'保本至少 '+own.minNet+' 公斤/箱'
    return `<section class="pack-decision ${tone}">
      <div><div class="pack-kicker">只看原价会判${r.raw} · 折算后${r.actual}</div>
      <div class="pack-value">${r.prior} <span>→</span> ${r.offer} <small>元/公斤</small></div>
      <div class="pack-math">${formula(input.offer,r.offer)}</div></div>
      <div class="pack-own">${own?.total!=null?`
        <div class="pack-kicker">${h(own.school)} · ${own.status} · ${mode}毛利</div>
        <div class="pack-value ${own.loss?'negative':''}">${fmt(own.lineProfit)} <small>元 / 月</small></div>
        <div class="pack-math">售价 ${fmt(own.price)} × ${own.qty} 公斤${input.offer.unit==='箱'?' · '+bound:''}</div>`:
        h(own?.reason||'本校本月无用量，请查看仍有引用的标书。')}</div>
      </section>
      ${own?.boxes?`<div class="pack-compare ${own.flip?'flip':''}"><b>${own.flip?'盈亏反转 · ':''}整箱需 ${own.boxes} 箱，余 ${own.remainder} 公斤</b>
        <span>若按${report.whole?'用量分摊':'整箱买入'}，本品毛利 ${fmt(own.alternate)} 元</span></div>`:''}
      <small class="pack-note">旧单 ${formula(input.prior,r.prior)}。${r.different?'旧单与月表进价不同，新单对月表为'+r.vsBook+'。':''}毛利变化对照各行原进价，判定用未舍入值。</small>`
  }
  function rowHTML(row){
    const {bid,title,school,origin,qty,price,unit,cost,reason,status,review}=row
    const label=bid?btn('inspect-project',h(bid+' · '+title),'','text',bid):`<strong>${h(school)}</strong>`
    const who=(bid?h(school)+' · '+h(row.due)+' 截标 · ':'')+h(row.owner)
    const value=row.total==null?'':`<div class="pack-figures">
      <span>本品毛利 <b>${fmt(row.lineProfit)}</b>（${pct(row.margin)}）</span>
      <span>毛利变化 <b>${signed(row.delta)}</b></span>
      <span class="${row.totalLoss?'negative':''}">${bid?'整标':'整单'}毛利 <b>${fmt(row.total)}</b></span>
      </div>`
    return `<article class="pack-result" data-client="${h(row.client)}" data-bid="${h(bid)}">
      <div class="pack-title">${label}<small>${h(origin)} · ${who}</small>
        ${bid&&row.boxes?btn('drop-pack','按交货批次核价 →','','soft drop-pack',bid):''}
        <small>原进价 ${fmt(cost)} · 售价 ${fmt(price)} × ${qty} ${h(unit||'单位未知')} · 警戒线 ${row.threshold==null?'未知':h(row.threshold)+'%'}</small>
      </div><div class="pack-call"><b class="${review?'negative':'green'}">${status}${row.totalLoss?(bid?' · 整标亏损':' · 整单亏损'):''}</b>
        ${value}${row.boxes?`<small>整箱需 ${row.boxes} 箱 · 余 ${row.remainder} 公斤 · 另一口径毛利 ${fmt(row.alternate)} 元</small>`:''}
        ${reason?`<small>${h(reason)}</small>`:''}</div>
      ${row.pending.length?`<small class="pack-pending">待关联 · ${row.pending.map(h).join(' / ')}</small>`:''}
    </article>`
  }
  function render(remember=true){
    $('packDownload').disabled=true
    $('packResults').replaceChildren()
    $('packDecision').replaceChildren()
    for(const id of ['prior','offer']){
      const perKg=$(id+'unit').value.trim()==='公斤',net=$(id+'net')
      net.disabled=perKg&&!net.value.trim()
      net.placeholder=perKg?'无需填写':'必填'
    }
    const boxed=$('offerunit').value.trim()==='箱'
    $('packWhole').disabled=!boxed
    if(!boxed)$('packWhole').checked=false
    const input=read()
    if(remember){
      memory=input
      try{sessionStorage.setItem(key,JSON.stringify(input))}
      catch{$('packStorage').textContent='输入仅本页有效'}
    }
    const report=P.analyze(base,input)
    const bids=report.rows.filter(r=>r.bid),schools=report.rows.filter(r=>!r.bid)
    const count=report.review.length
    $('packDecision').innerHTML=decision(report)
    const checked=bids.filter(r=>r.total!=null)
    const outcome=checked.length?`<span>已算 ${checked.length} 份 · 本品亏损 ${checked.filter(r=>r.loss).length} 份 · 整标亏损 ${checked.filter(r=>r.totalLoss).length} 份</span>`:''
    const group=(title,rows,summary='')=>`<h3>${title} <span>${rows.filter(r=>r.review).length} / ${rows.length} 待重核</span>${summary}</h3>${rows.map(rowHTML).join('')}`
    $('packResults').innerHTML=`
      ${group('已关联标书',bids,outcome)}
      ${bids.length?'':'<small>本月无引用本品的快照。可在单品核价中人工关联，待关联项目见学校行。</small>'}
      ${base.absent.length?`<small>快照未列本品 · ${base.absent.map(h).join(' / ')}</small>`:''}
      ${group('学校月表',schools)}
      <small class="pack-note">月表与快照分开核对，请勿相加。另有 ${base.otherMonths} 份其他报价月项目未计入。只替换本品进价，未计损耗、配送和税费。导出低毛利、整单亏损、盈亏反转及暂停试算行，仅供内部重核。</small>`
    $('packDownload').textContent=count?'导出重核 '+count+' 行':'暂无重核行'
    $('packDownload').disabled=!count
  }
  function open(s,sku){
    checkCurrent()
    base={...P.scope(s,sku),active:s.active}
    const {month,item,origin}=base
    const demo=P.example(item,month),v=recalled(demo)
    const period=(id,name,value)=>`<label>${name}<input id="${id}" type="month" min="2020-01" max="2099-12" value="${h(value)}"></label>`
    modal('箱价试算 · '+item.name+'  '+item.id,`
      <div id="packInputs">
        <div class="pack-context"><div><strong>${month} 报价 · 进价 ${fmt(item.cost)} 元/${h(item.unit)}</strong>
        <small>${h(origin)} · ${h(item.pack)}</small></div>
        ${period('packFrom','新单起月',v.from)}${period('packTo','截止月（含）',v.to)}</div>
        <datalist id="packUnits"><option value="箱"></option><option value="公斤"></option></datalist>
        ${entry('prior','旧单',v.prior)}${entry('offer','新单',v.offer)}
        <div class="pack-mode"><label class="ack"><input type="checkbox" id="packWhole" ${v.whole===true?'checked':''}>各校整月整箱买入，余量不抵成本</label>
          <small>未勾选按用量分摊 · 仅试算，不改报价</small></div>
      </div>
      <div id="packDecision" aria-live="polite"></div>
      <div id="packResults"></div>`,null,'',`
      <small id="packStorage">模拟 · 仅本标签记住最近一组输入</small>
      <button type="button" id="packExample">恢复算例</button>
      ${btn('pack-export','导出重核行','','primary','','id="packDownload" disabled')}`,true)
    $('modal').classList.add('pack-dialog')
    $('packInputs').oninput=render
    $('packExample').onclick=()=>{
      for(const id of ['prior','offer'])for(const k of fields)$(id+k).value=demo[id][k]
      $('packFrom').value=$('packTo').value=month
      $('packWhole').checked=false
      render()
      $('modal').querySelector('.modal-content').scrollTop=0
    }
    render(false)
  }
  function exportReview(){
    if(!$('packDownload')||$('packDownload').disabled)return
    const report=P.analyze(base,read())
    if(!report.review.length)return
    download('内部勿外发-'+base.month+'-'+base.item.id+'-箱价重核',P.reviewCSV(report))
  }
  function offerFor(bid){
    const input=read()
    const report=P.analyze(base,input)
    if(!report.rows.some(r=>r.bid===bid&&r.boxes))throw Error('请先核对本月箱价与快照')
    return {sku:input.sku,source:input.offer.source,price:input.offer.price,net:input.offer.net,from:input.from,to:input.to}
  }
  return {open,clear,exportReview,offerFor}
}
})(globalThis)
