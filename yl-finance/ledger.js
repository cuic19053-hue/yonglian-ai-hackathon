/* The calendar is a projection of the current calculation, never a second set of books. */
(() => {
'use strict'
const badges={
  ready:['','有销售'],zero:['0','零销售'],closed:['','闭店'],missing:['缺','缺报'],
  duplicate:['重','重传'],sale:['销','销售差异'],stock:['存','库存差异'],pending:['核','待核'],
  partial:['少','缺商品'],ignored:['忽','仅忽略'],conflict:['冲','停业有报'],outside:['外','名册外'],unknown:['?','日历待核']
}
const stateOf=d=>{
  const issues=new Set(d.rows.flatMap(r=>r.issues.map(i=>i.kind)))
  const duplicate=issues.has('重复')
  let kind=d.state
  if(duplicate) kind='duplicate'
  else if(kind==='pending'||kind==='unknown'&&issues.size) {
    const stock=issues.has('库存')||issues.has('衔接')
    kind=issues.has('销售')&&!stock?'sale':stock&&!issues.has('销售')?'stock':'pending'
  }
  const [mark,label]=badges[kind]
  const qualifiers=[label]
  if(kind!==d.state&&['unknown','outside','conflict'].includes(d.state)) qualifiers.push(d.label)
  if(duplicate&&issues.size>1) qualifiers.push('另有差异')
  if(d.ignored&&d.state!=='ignored') qualifiers.push(d.ignored+' 行已忽略')
  return {kind,mark,label,detail:qualifiers.join(' · ')}
}
const stamp=d=>d.day.slice(5,7)+' 月 '+d.day.slice(-2)+' 日'
const dayKey=d=>JSON.stringify([d.shop,d.day])
const needs=d=>d.problem&&!['missing','duplicate'].includes(stateOf(d).kind)
const modes={
  all:()=>true,issues:d=>d.problem,missing:d=>d.state==='missing',
  pending:needs,duplicate:d=>stateOf(d).kind==='duplicate',zero:d=>d.state==='zero',
  closed:d=>d.state==='closed',ready:d=>d.state==='ready',unknown:d=>d.state==='unknown'
}
const pendingOrder=(a,b)=>Number(b.state==='missing')-Number(a.state==='missing')||a.day.localeCompare(b.day)
const priority=days=>days.filter(d=>d.problem).sort(pendingOrder)
const width=()=>window.innerWidth
const columns=()=>{
  const w=width()
  const touch=matchMedia('(pointer:coarse)').matches
  return w>=1170&&!touch||w>=1610?31:w>=840?14:w>=600?10:w>=368?7:5
}
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const animate=(el,frames,options)=>{
  if(!el||!el.animate||reduce())return
  el.getAnimations().forEach(x=>x.cancel())
  return el.animate(frames,{duration:310,easing:'cubic-bezier(.18,.8,.21,1)',...options})
}
// Only attributes, text and genuinely changed branches are written back. A targeted
// upload keeps the roster order, button identity, active filter and scroll position.
function updateNode(node,next){
  if(node.isEqualNode(next))return
  if(node.nodeType!==next.nodeType||node.nodeName!==next.nodeName){node.replaceWith(next.cloneNode(true));return}
  if(node.nodeType===Node.TEXT_NODE){node.data=next.data;return}
  for(const a of Array.from(node.attributes)) {
    if(!next.hasAttribute(a.name)&&!(a.name==='open'&&node.tagName==='DETAILS'))node.removeAttribute(a.name)
  }
  for(const a of next.attributes)if(node.getAttribute(a.name)!==a.value)node.setAttribute(a.name,a.value)
  // A resolved entry drops out of a pending-only list. Never reassign the
  // following store's data to its button and leave focus on the wrong day.
  if(node.classList.contains('dayQueue')&&next.firstElementChild?.dataset.key&&node.firstElementChild?.dataset.key){
    const linked=new Map([...node.children].map(button=>[button.dataset.key,button]))
    const entries=[...next.children]
    const keys=new Set(entries.map(n=>n.dataset.key))
    for(const [key,button] of linked)if(!keys.has(key))button.remove()
    for(const [i,child] of entries.entries()){
      const target=linked.get(child.dataset.key)||child.cloneNode(true)
      if(node.children[i]!==target)node.insertBefore(target,node.children[i]||null)
      updateNode(target,child)
    }
    return
  }
  const old=[...node.childNodes]
  const children=[...next.childNodes]
  for(let i=0;i<Math.max(old.length,children.length);i++){
    if(!children[i])old[i].remove()
    else if(!old[i])node.append(children[i].cloneNode(true))
    else updateNode(old[i],children[i])
  }
}
function toolkit({esc,icon,btn,cash,option,note,tag,empty,practice,skuDemo}){
  const F=YLFinance
  let start=0,focusKey='',currentSegment=0
  const state={mode:'all',shop:''}
  const reset=(shop='')=>{state.mode='all';state.shop=shop;start=0;focusKey=''}
  const choose=(mode='all')=>{state.mode=mode;start=0;focusKey=''}
  const range=(step,days)=>{start=Math.max(1,Math.min(1+Math.floor((days-1)/columns())*columns(),(start||1)+step*columns()));focusKey=''}
  const cellSelector='[data-a="day"]'
  const findDay=key=>[...document.querySelectorAll('.dates '+cellSelector)].find(n=>n.dataset.key===key)
  const symbol=kind=>`<i class="seal mark-${kind}" aria-hidden="true">${badges[kind][0]}</i>`
  const title=d=>d.shop+' '+d.day+' · '+stateOf(d).detail+' · 有效 '+d.valid+' 行，待核 '+d.pending+' 行'
  const listNote=d=>stateOf(d).label
  function banner(c,top,index,selected){
    const v=c.coverage,unplaced=v.unplaced.filter(r=>!r.row.ignored)
    const progress=v.expected===null?'应交待核':!v.expected?'本月无应交店日':`<strong>${v.complete}</strong><span> / ${v.expected}</span> ${selected?'全店已齐':'店日已齐'}`
    let focus,title,sub,action
    if(v.error){
      title='还没有可核对的营业日历'
      sub='已导入数据仅供试算，无法判断缺报范围。'
      action=btn('calendar','设置日历','paperBtn','calendar')
    }else if(top){
      focus=stateOf(top)
      title=`<b>${esc(top.shop)}</b> <span>${stamp(top)} · ${focus.label}</span>`
      const r=top.rows.find(r=>r.issues.length)
      sub=top.state==='missing'?'未收到日表，需按门店和日期补交':r?'#'+r.row.id+' · '+esc(r.row.file)+' 第 '+r.row.line+' 行':esc(top.action)
      action=btn('locate',(top.state==='missing'?'查看缺报':top.pending?'核对原行':'核对店日')+icon('right',16),'paperBtn','',index.get(top))
    }else if(selected){
      const listed=v.calendar.shops.some(row=>row.shop===selected.shop)
      const state=!listed?'名册外':selected.expected?'应交已齐':'整月闭店'
      title=`<b>${esc(selected.shop)}</b><span>${state}</span>`
      sub=selected.expected?'本店已齐 '+selected.complete+' / '+selected.expected+' · 零销售 '+selected.zero+' 天':'请核实本店排班和应交范围'
      action=selected.available?btn('shop','门店利润','paperBtn','shop',selected.shop):btn('calendar','核对日历','paperBtn','calendar',selected.shop)
    }else if(unplaced.length){
      title=unplaced.length+' 行未能定位到本月店日'
      sub='请检查日期、归属月份和门店名称。'
      action=btn('issues','核对原行','paperBtn','clipboard')
    }else if(!c.ok.length){
      title='本月暂时没有有效日表'
      sub='请核对营业范围及上报记录。'
      action=btn('calendar','核对日历','paperBtn','calendar')
    }else if(c.blocked.length){
      title=c.blocked.length+' 笔尚未分摊'
      sub=cash(c.unallocated)+' 元保留在账面，暂未计入管报。'
      action=btn('nav','检查费用','paperBtn','split','fees')
    }else {
      title=c.confirmed?'本机月结试算已确认':c.canConfirm?'应交范围内的店日已收齐':'本月仍有待核事项'
      sub=c.confirmed?'调整日表或费用后需重新核对。':c.canConfirm?'请核实分摊依据、剔除范围和利润。':esc(c.blockers[0])
      action=btn('nav','查看桥接','paperBtn','scale','bridge')
    }
    return `<div class="bookHead">
      <div class="bookNumbers"><div class="bookCount">${progress}</div>
      <span class="bookSub"><span>${v.calendar?v.calendar.shops.length+' 家门店 · ':''}有效 ${c.ok.length} 行</span><span>待核 ${c.pending.length} 行 · 忽略 ${c.ignored} 行</span></span></div>
      <div class="bookTarget"><div><div class="cueTitle" title="${esc(top&&!v.error?titleText(top):'')}">${title}</div>
      <span class="bookSub">${sub}</span></div>${action}</div>
    </div>`
  }
  const titleText=d=>d.shop+' '+stamp(d)+' · '+listNote(d)
  function productBar(ds,calendar){
    const a=F.productStats(ds)
    const scope=!calendar?'先设置日历核实必交范围':a.noList&&a.noList===ds.filter(d=>d.expected).length?
      '未配置清单 · 仅核到店日':[
      '缺品 '+a.missing+' 项','零售出 '+a.zero+' 项',
      a.pending?'有原行待查 '+a.pending+' 项':'',a.noList?'未配置 '+a.noList+' 店日':'',
      a.outside?'期外有报 '+a.outside+' 项':'',a.unlisted&&!a.noList?'未列编码 '+a.unlisted+' 行':''
    ].filter(Boolean).join('　')
    return `<div class="skuBar">
      <div><b>${icon('layers')} 商品核验</b><span class="${a.missing?'skuWarn':''}">${scope}</span></div>
      <div>${!practice?'<a href="./index.html?exercise=sku" target="_blank" rel="noopener">缺品演练 ↗</a>':''}
      ${calendar?btn('skuAudit','按商品查看','soft small','search',state.shop):''}</div>
      ${skuDemo?'<small>演练 · 编辑营业日历，将糕的起日改为 2026-11-30。预览保存后，点 30 日定向补交。</small>':''}
    </div>`
  }
  function sheet(c,m,expanded,receipt){
    const v=c.coverage,nd=F.days(m)
    if(!v.shops.some(s=>s.shop===state.shop))state.shop=''
    const shops=v.shops.filter(s=>!state.shop||s.shop===state.shop)
    const ds=shops.flatMap(s=>s.days)
    const tasks=priority(ds)
    const index=new Map(v.days.map((x,i)=>[x,i]))
    const count=mode=>ds.filter(modes[mode]).length
    const span=currentSegment=columns()
    const isList=state.mode!=='all'
    const full=span>=nd
    const first=ds.find(d=>dayKey(d)===focusKey)||tasks[0]||ds.find(d=>d.state==='zero')||ds[0]
    if(!start||start>nd||full)start=1+Math.floor((+(first?.day.slice(-2)||1)-1)/span)*span
    const end=Math.min(start+span-1,nd)
    const ids=Array.from({length:nd},(_,i)=>i+1)
    const visible=n=>n>=start&&n<=end
    const visibleDays=ds.filter(d=>visible(+d.day.slice(-2)))
    const visibleFocus=visibleDays.find(d=>dayKey(d)===focusKey)||priority(visibleDays)[0]||visibleDays[0]
    const name=v.calendar?'门店收表日历':'本月已报记录'
    const confirmed=c.confirmed?'已确认':'试算'
    const tab=(mode,name,number=false)=>`<button data-a="coverageMode" data-id="${mode}" aria-pressed="${state.mode===mode}">${name}${number?' '+count(mode):''}</button>`
    const legend=(mode,name)=>`<button type="button" data-a="coverageMode" data-id="${mode}" aria-pressed="${state.mode===mode}" title="筛选${name}店日">${symbol(mode)}${name} <b>${count(mode)}</b></button>`
    const matrixRow=s=>{
      const lookup=new Map(s.days.map(d=>[+d.day.slice(-2),d]))
      const hint=s.expected==null?'待核':v.absent.includes(s)?'整店缺报':s.expected===0?(v.calendar?.shops.some(r=>r.shop===s.shop)?'整月闭店':'名册外'):s.complete+' / '+s.expected
      const actions=`<div class="shopOps">
        <button type="button" data-a="storeTasks" data-id="${esc(s.shop)}" title="${esc(s.shop)} · 下载门店核对单" aria-label="${esc(s.shop)} 下载核对单">${icon('download',15)}<span>核对单</span></button>
      </div>`
      const shopName=s.available?`<button type="button" data-a="shop" data-id="${esc(s.shop)}" aria-label="${esc(s.shop)} 月报" title="查看${esc(s.shop)}月报">${esc(s.shop)}${icon('right',13)}</button>`:`<b title="${esc(s.shop)}">${esc(s.shop)}</b>`
      return `<div class="matrixRow" role="row">
        <div class="matrixShop" role="rowheader"><div>${shopName}</div><span class="${s.problems?'need':''}">${hint}</span></div>
        <div class="dates" role="presentation">${ids.map(n=>{
          const d=lookup.get(n)
          const attr=visible(n)?'':' hidden'
          if(!d)return `<div class="blankCell" role="gridcell"${attr} aria-label="无记录，范围待核">·</div>`
          const {kind}=stateOf(d)
          const label=esc(title(d))
          return `<div role="gridcell"${attr}><button type="button" class="dayTile mark-${kind}" title="${label}" aria-label="${label}" aria-haspopup="dialog" data-a="day" data-id="${index.get(d)}" data-key="${esc(dayKey(d))}" data-state="${d.state}" data-kind="${kind}" tabindex="${visibleFocus===d?'0':'-1'}">${symbol(kind)}</button></div>`
        }).join('')}</div>
        <div role="gridcell" class="matrixEnd">${actions}</div>
      </div>`
    }
    const matrix=isList?'':`<div class="matrix" style="--cols:${Math.min(nd,span)}" role="grid" aria-label="按门店和日期核对，方向键移动，回车查看原行" aria-readonly="true">
      <div class="matrixRow matrixAxis" role="row"><div class="matrixShop" role="columnheader">门店 <span>已齐 / 应交</span></div>
        <div class="dates" role="presentation">${ids.map(n=>{
          const weekend=[0,6].includes(new Date(m+'-'+F.pad(n)+'T00:00:00Z').getUTCDay())
          return `<div role="columnheader" data-col="${n}" class="${weekend?'weekend':''}"${visible(n)?'':' hidden'}>${F.pad(n)}</div>`
        }).join('')}</div><span class="matrixEnd" role="columnheader">核对单</span></div>
      ${shops.map(matrixRow).join('')}
    </div>`
    const match=isList?ds.filter(modes[state.mode]):[]
    const filterList=`<div class="dates dayQueue">${match.map(d=>queueDay(d,index.get(d))).join('')||empty('当前筛选下没有相符店日。'+btn('coverageMode','查看全部','link','','all'))}</div>`
    const unplaced=v.unplaced.filter(r=>!r.row.ignored)
    return `<section data-ledger class="bookSheet" aria-label="店日完整性">
      ${banner(c,tasks[0],index,state.shop?shops[0]:null)}
      <div class="sheetTools">
        <h2>${name} ${tag(confirmed,c.confirmed?'good':'amber')}</h2>
        <select id="calendarShop" aria-label="筛选日历门店">${option('','全部门店',state.shop)}${v.shops.map(s=>option(s.shop,s.shop,state.shop)).join('')}</select>
        <div class="bookModes">${tab('all','全部')}${tab('issues','待办',true)}${v.error?'':tab('missing','缺报',true)}</div>
        ${btn('calendar',v.error?'设置营业日历':'编辑营业日历','editPlan','calendar')}
      </div>
      <div class="ledgerNotices">
        ${v.error?note(esc(v.error)+'。未出现的店和日期不计为零。','warn'):''}
        ${v.absent.length?note('整店未交 · '+esc(v.absent.map(s=>s.shop+'（'+s.missing+' 天）').join('、')),'warn'):''}
        ${unplaced.length?note(unplaced.length+' 行跨月或缺少有效日期、门店，未归入本月店日。'+btn('issues','核对原行','link'),'warn'):''}
      </div>
      <div class="segment"${isList||full||!shops.length?' hidden':''}>
        <button data-a="segment" data-id="-1" aria-label="上一段日期"${start===1?' disabled':''}>${icon('right')}</button>
        <b>${F.pad(start)} – ${F.pad(end)} 日</b>
        <button data-a="segment" data-id="1" aria-label="下一段日期"${end===nd?' disabled':''}>${icon('right')}</button>
      </div>
      <div class="ledgerBody">${!shops.length?empty('请先设置本月应交门店和营业日，或导入日表。'):isList?filterList:matrix}</div>
      <div class="legendBar"><div class="statusKey">${v.error?legend('unknown','范围待核'):[['ready','有销售'],['missing','缺报'],['pending','待核'],['duplicate','重传'],['zero','零销售'],['closed','闭店']].map(([k,t])=>legend(k,t)).join('')}</div>
      ${btn('sourceInfo','日历依据','bare','info')}</div>
      <div class="receiptSlot">${receipt||''}</div>
      ${productBar(ds,v.calendar)}
      <div class="nextTasks">${!isList&&tasks.length?`<b>定位待办</b><div>${tasks.slice(0,4).map(d=>queueDay(d,index.get(d),true)).join('')}${tasks.length>4?btn('coverageMode','其余 '+(tasks.length-4)+' 项','link','','issues'):''}</div>`:''}</div>
      ${expanded?`<div class="ledgerScope"><span>${esc(v.calendar?.source||v.error)}</span><span>有有效行的店日 ${v.available} · 仅按本月导入记录试算，未接总账</span></div>`:''}
    </section>`
  }

  function queueDay(d,id,small=false){
    const s=stateOf(d),r=d.rows.find(x=>x.issues.length)||d.rows[0]
    const desc=r?'#'+r.row.id+' · '+esc(r.row.file)+' 第 '+r.row.line+' 行':esc(d.action)
    return `<button type="button" data-a="${small?'locate':'day'}" data-id="${id}" data-key="${esc(dayKey(d))}" aria-haspopup="dialog" aria-label="${esc(title(d))}" title="${esc(title(d))}"${small?'':` data-state="${d.state}" data-kind="${s.kind}"`}>${symbol(s.kind)}<span>${esc(d.shop)}</span><b>${d.day.slice(-2)} 日</b><span>${s.label}</span>${small?'':`<small>${desc}</small>`}${icon('right',14)}</button>`
  }
  function info(c){
    const v=c.coverage
    return `<div class="stack">
    ${note(esc(v.calendar?.source||v.error),v.error?'warn':'')}
    <p>有有效行的店日 ${v.available}，应交 ${v.expected??'待核'}，已齐 ${v.complete??'待核'}，未交 ${v.missing??'待核'}。仅按当月导入记录试算，未连接总账。请另行核实名册和营业日历。</p>
    <div class="keyGuide">${Object.keys(badges).map(k=>`<span>${symbol(k)} ${badges[k][1]}</span>`).join('')}</div>
    <p>店日有有效行，且无待核行、已交齐指定商品才算已齐。零销售有对应原行，仍计库存。闭店日免交，遇上报请先核实。重传标记表示同店、同日、同商品存在多条未忽略记录，须人工选定。</p>
    <p>待办含缺报、重传及其他待核店日。未设必交商品时只核到店日。没有营业日历时无法判断应交与缺报。</p>
    <small>点图例筛选店日。用方向键在日期格间移动，Home / End 跳到当段首尾，回车查看原行，Esc 关闭。</small></div>`
  }
  // A store and date, not the array index, are the selection identity across a recalculation.
  function locate(d,openRange=true){
    focusKey=dayKey(d)
    const n=+d.day.slice(-2)
    if(openRange)start=1+Math.floor((n-1)/columns())*columns()
  }
  function paintKey(button){
    const grid=button?.closest('.matrix')
    if(!grid)return
    const old=grid.querySelector('.dayTile[tabindex="0"]')
    if(old&&old!==button)old.tabIndex=-1
    button.tabIndex=0
    focusKey=button.dataset.key
    const previous=grid.querySelector('.markedDate')
    previous?.classList.remove('markedDate')
    const n=+JSON.parse(focusKey)[1].slice(-2)
    grid.querySelector('[data-col="'+n+'"]')?.classList.add('markedDate')
  }
  function move(e,m,redraw){
    const key=e.key
    if(e.altKey||e.metaKey||e.shiftKey||!e.target.matches('.dayTile')||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(key))return
    e.preventDefault()
    const rows=[...e.target.closest('.matrix').querySelectorAll('.matrixRow:not(.matrixAxis)')]
    const i=rows.indexOf(e.target.closest('.matrixRow')),n=+JSON.parse(e.target.dataset.key)[1].slice(-2)
    const delta=key==='ArrowUp'?-1:key==='ArrowDown'?1:0
    const min=e.ctrlKey?1:start,max=e.ctrlKey?F.days(m):Math.min(F.days(m),start+columns()-1)
    const step=key==='ArrowLeft'||key==='End'?-1:1
    let row=delta?i+delta:key==='Home'&&e.ctrlKey?0:key==='End'&&e.ctrlKey?rows.length-1:i
    let col=key==='Home'?min:key==='End'?max:delta?n:n+step
    while(rows[row]&&col>=1&&col<=F.days(m)){
      const dest=rows[row].querySelector('.dates').children[col-1]?.querySelector(cellSelector)
      if(dest){
        const [shop,day]=JSON.parse(dest.dataset.key)
        const old=start;locate({shop,day})
        if(start!==old)redraw()
        const target=findDay(focusKey)
        target?.focus()
        return
      }
      if(delta)row+=delta
      else col+=step
    }
  }
  function lead(origin,dialog){
    const chip=dialog.querySelector('.stamp')
    const from=origin?.getBoundingClientRect(),to=chip?.getBoundingClientRect()
    if(!to||reduce())return
    const visible=from&&from.width&&from.bottom>0&&from.top<innerHeight
    const x=visible?from.left+from.width/2-to.left-to.width/2:0
    const y=visible?from.top+from.height/2-to.top-to.height/2:10
    // Approach from the pressed day without flying text across the source names.
    const length=Math.max(1,Math.hypot(x,y))
    const offset='translate('+Math.round(16*x/length)+'px,'+Math.round(16*y/length)+'px)'
    animate(dialog,[{transform:offset},{transform:'none'}],{duration:190})
    animate(chip,[{transform:'scale(.76)',boxShadow:'0 0 0 5px #12776640'},{transform:'none',boxShadow:'0 0 0 0 transparent'}],{duration:265})
    animate(dialog.querySelector('.traceLine'),[{transform:'scaleY(0)'},{transform:'scaleY(1)'}],{duration:330,delay:60,fill:'backwards'})
    for(const [i,el] of [...dialog.querySelectorAll('.daySource,.noRows')].slice(0,5).entries()){
      animate(el,[{opacity:.60,transform:'translateX(-5px)'},{opacity:1,transform:'none'}],{duration:210,delay:80+i*47,fill:'backwards'})
    }
  }
  function focusDay(key){
    const button=findDay(key)
    if(!button||!button.getClientRects().length)return false
    button.focus({preventScroll:true})
    button.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
    return true
  }
  return {sheet,info,state,reset,choose,range,move,paintKey,locate,findDay,focusDay,lead,symbol,
    resized:()=>currentSegment!==columns(), get focusKey(){return focusKey}}
}
globalThis.YLLedger={toolkit,stateOf,dayKey,priority,stamp,animate,updateNode}
})()
