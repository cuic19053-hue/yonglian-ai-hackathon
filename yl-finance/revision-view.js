// The review is a read-only projection. All source edits use the existing editors.
(() => {
'use strict'
const R=YLRevision,F=YLFinance
const explanations={
  enter:'本版新增的有效行。先看留版有无待核行，再判断是否补报。',
  leave:'留版计入、本版未计入。核实替换、重传、忽略或日历变化。',
  edit:'两版都有效，按门店、日期和商品匹配。这里比较修订前后的毛利。',
  share:'把本版日报按留版费用、权重设置和剔除重算。销售占比变动也会影响其他门店。',
  policy:'保持原剔除选择，换用本版费用池、分摊规则和权重。新费用先按计入处理。',
  exclude:'最后只切换剔除选择。正数为加回，负数为恢复计入，原始账面不变。'
}
const moneyTone=n=>n<0?'loss':n>0?'gain':''
const brief=c=>c.coverage.calendar?c.coverage.complete+' / '+c.coverage.expected+' 店日已齐':'日历待核'
const stamp=ref=>new Date(ref.time).toLocaleString('zh-CN',{hour12:false})
const switchName=held=>held?'沿用原费用':'本版管报'
const hint='相同门店、日期、商品为一组。版本差额不表示经营增长。'
const exerciseLink='<a class="r-demo" href="./index.html?exercise=review" target="_blank" rel="noopener">打开两店演练 ↗</a>'
function toolkit({esc,cash,btn,tag,icon,option,signed}){
  let store='',held=false,step='',limit=8
  const reset=()=>{store='';held=false;step='';limit=8}
  const toggle=(key,id)=>{if(key==='store'){store=id;step=''}
    if(key==='mode'){
      held=id==='held'
      if(held&&['policy','exclude'].includes(step))step='share'
    }
    if(key==='step')step=id
    limit=key==='more'?limit+16:8
  }
  const show=(n,name='')=>`<b class="${moneyTone(n)}">${name?`<span class="r-item-name">${name}</span>`:''}${signed(n)}</b>`
  const select=(action,id,active,content,cls='')=>`<button type="button" data-a="${action}" data-id="${esc(id)}" aria-pressed="${active}" class="${cls}">${content}</button>`
  const link=practice=>practice?'':exerciseLink
  const version=(c,title)=>`<div><strong>${title}</strong> · ${brief(c)} · 有效 ${c.ok.length} 行 · 待核 ${c.pending.length} 行 · 忽略 ${c.ignored} 行
    <small>账面 ${cash(c.originalBookProfit)} ＋ 未摊 ${cash(c.unallocated)} ＋ 剔除 ${cash(c.total.add)} ＝ 管报 ${cash(c.total.profit)} 元</small>
    <small>${esc(R.status(c))} · ${esc(c.coverage.calendar?.source||'未见日历依据')}</small></div>`
  function start(c,practice,error=''){
    return `<div class="rev"><section class="panel r-start">
      <div class="r-intro"><span>同月两版　/　区域复核</span><h2>${error?'请重新核对留版':'补报之后，哪家店的利润也变了？'}</h2>
      <p>${error?esc(error):'在收补单或调整费用前留下本月试算。下次打开，从门店利润追到同一天的原行。'}</p>
      <div class="r-tools">${btn('pinReview','留作对照','primary','plus')}${link(practice)}</div></div>
      <div class="r-plan">${version(c,'本月现状')}
        <ol><li>保存一份对照　<span>保留有效行和待核依据</span></li><li>导入补单或更正成本　<span>照常核对日表</span></li><li>返回版本复核　<span>分开看补报、修订与费用</span></li></ol>
        ${!c.records.length?btn('import','导入首份日报','link','upload'):btn('nav','核对本月日表','link','right','rows')}</div>
    </section></div>`
  }
  function guide(s,difference){
    if(s.shop&&(!s.initial||!s.current))return '一版或两版没有有效行。按零贡献对账，不能视作零销售。'
    if(!s.shared)return '缺少两版都有效的同店同日商品，不能比较原有行。'
    const edit=s.amount.edit
    if(!s.lines.some(x=>x.type!=='same'))return difference?'日报数值未变，差额全部来自费用。':'两版有效行数值相同，管报净额未变。'
    const opposite=edit*difference<0
    return `${s.shared} 组原有行中 ${s.lines.filter(x=>x.type==='edit').length} 组有修订，毛利合计变动 ${show(edit)} 元。${opposite?'与管报变动方向相反。':''}`
  }
  function chart(s){
    const end=held?s.fixed:s.end,delta=end-s.start
    const amounts={...s.amount}
    if(held){amounts.policy=0;amounts.exclude=0}
    const cumulative=[0]
    for(const k of R.stages)cumulative.push(cumulative.at(-1)+amounts[k])
    // Both modes share one domain so identical monetary contributions never change length.
    const low=Math.min(...cumulative,s.fixed-s.start+s.amount.policy,s.end-s.start)
    const high=Math.max(...cumulative,s.fixed-s.start+s.amount.policy,s.end-s.start)
    const pos=x=>high===low?50:3+94*(x-low)/(high-low)
    const waterfall=R.stages.map((k,i)=>{
      const x=pos(cumulative[i]),y=pos(cumulative[i+1]),n=amounts[k]
      const paused=held&&i>=4
      const bar=`<span class="r-track" aria-hidden="true" style="--zero:${pos(0)}%;--x:${x}%;--y:${y}%">
        <i class="${n<0?'debit':n?'credit':'flat'}" style="left:${Math.min(x,y)}%;width:${Math.abs(x-y)}%"></i></span>`
      return select('reviewStep',k,k===step,`<span>${R.labels[k]}</span>${bar}<strong>${paused?'未套用':signed(n)}</strong>${icon('right',15)}`,'r-step '+moneyTone(n))
    }).join('')
    return `<section class="r-chart"><div class="r-eyebrow"><span>${esc(s.shop||'全部门店')} · 管报变动</span><span>单位　元</span></div>
      <div class="r-sum" aria-live="polite"><strong data-result>${signed(delta)}</strong><span>留版 ${cash(s.start)} → ${held?'模拟':'本版'} ${cash(end)}</span></div>
      <div class="r-guide">${guide(s,delta)}</div>
      <div class="r-scale">从零累计变动额<span>选择一项查依据</span></div>
      <div class="r-steps">${waterfall}</div>
      <div class="r-audit">${icon('check',15)} 六项净额与管报变化相符 <span>${held?'只模拟，不改存档':'按分核算'}</span></div></section>`
  }
  function rawLine(x,r,name,live){
    if(!r)return `<div class="r-raw"><em>${name}</em><div>${esc(x.status)}${x.others.length?`<small>${esc(R.source(x.others[0]))} · 共 ${x.others.length} 行</small>`:''}</div></div>`
    return `<div class="r-raw"><em>${name}</em><div>
      <b>毛利 ${cash(R.gross(r))}</b>　${r.units} 件 ×（${cash(r.price)} − ${cash(r.cost)}）
      <small>${esc(R.source(r))}</small>${live&&!held?btn('row','核对本版原行 #'+r.row.id,'link','right',r.row.id):''}</div></div>`
  }
  function lineCard(x){
    return `<article><div class="r-line"><strong>${esc(x.shop)} · ${esc(x.day.slice(5))} · ${esc(x.sku)}</strong>${show(x.delta)}</div>
      ${rawLine(x,x.from,'留版',false)}${rawLine(x,x.to,'本版',true)}
      ${!held&&!x.to&&x.others.length?btn('row','核对未计入原行','link','right',x.others[0].row.id):''}</article>`
  }
  function feeSide(f,title,prior){
    if(!f)return `<div class="r-raw"><em>${title}</em>无此费用</div>`
    const p=f.byShop.get(store)
    const weight=!f.parts?' · 缺有效权重':store?(p?' · 权重 '+p.weight+' / '+f.weightTotal+(p.extra?'，补 1 分':''):' · 无有效行'):''
    return `<div class="r-raw"><em>${title}</em><div>
      <b>分摊 ${cash(R.charge(f,store))}</b> · ${F.policies[f.basis]}${weight}
      <small>账面 ${cash(f.amount)} · ${!f.parts?'未分摊':prior?'已剔除':'计入管报'}${f.policy?' · '+esc(f.policy):''}</small>
      ${prior?`<small>剔除依据　${esc(prior)}</small>`:''}</div></div>`
  }
  function feeCard(f){
    const {id,before,held:fixed,now}=f
    const old=step==='share'?before:step==='policy'?fixed:now
    const next=step==='share'?fixed:now
    return `<article><div class="r-line"><strong>${esc(id)} · ${esc((next||old||before).name)}</strong>${show(R.feeImpact(f,store)[step])}</div>
    ${feeSide(old,step==='share'?'留版':step==='policy'?'重摊':'原选择',before?.reason)}
    ${feeSide(next,step==='share'?'重摊':step==='policy'?'换规则':'本版',step==='exclude'?now?.reason:before?.reason)}
    ${now&&!held?`<div class="r-tools">${btn('parts','本版分摊明细','link','right',id)}${btn('exclude',now.reason?'恢复计入':'从管报剔除','soft small','',id)}</div>`:''}</article>`
  }
  function evidence(r,s){
    const isFee=R.stages.indexOf(step)>2
    const dim=held&&['policy','exclude'].includes(step)
    const list=isFee?r.fees.filter(f=>step==='share'?f.before:step==='exclude'?f.now:true).sort((a,b)=>Math.abs(R.feeImpact(b,store)[step])-Math.abs(R.feeImpact(a,store)[step])):s.lines.filter(x=>x.type===step)
    const sorted=list.slice(0,limit)
    return `<section class="r-proof" tabindex="-1" aria-label="变化依据">
      <div class="r-line"><h2>${R.labels[step]}　${tag(list.length+(isFee?' 笔费用':' 行'))}</h2>${show(s.amount[step])}</div>
      <p>${dim?'<b>模拟未套用，以下是本版影响。</b>':''}${explanations[step]}${held?' 切回本版可核对原单。':''}${isFee?' 销售权重按分。':''}</p>
      <div class="r-stack">${sorted.map(isFee?feeCard:lineCard).join('')||`<div class="r-blank">${isFee?'此步骤没有适用费用。':'所选范围没有该类变化。'}${btn('nav',isFee?'核对费用':'查看日表','link','right',isFee?'fees':'rows')}</div>`}
      ${limit<list.length?btn('reviewMore','继续查看 · 剩余 '+(list.length-limit)+' 项','soft'):''}</div>
    </section>`
  }


  function crossCheck(r,s){
    const impacted=r.stores.filter(x=>x.amount.share!==0).sort((a,b)=>Math.abs(b.amount.share)-Math.abs(a.amount.share))
    const offsets=r.total.amount.share===0&&impacted.length
    if(!impacted.length)return ''
    const sample=impacted.filter(x=>x.shop!==s.shop).sort((a,b)=>Number(a.lines.some(y=>y.type!=='same'))-Number(b.lines.some(y=>y.type!=='same')))[0]
    if(!sample)return ''
    const title=offsets?'合计抵消，'+impacted.length+' 家店按原规则重摊后有变动':'原规则重摊影响 '+impacted.length+' 家店'
    return `<aside class="r-next"><div><strong>${title}</strong>
      <small>${sample.lines.length&&sample.lines.every(y=>y.type==='same')?'这家店有效行数值没变，重摊仍影响利润。':'点店名查原规则重摊对利润的影响。'}</small></div>
      ${btn('reviewPeer',esc(sample.shop)+' '+show(sample.amount.share)+' '+icon('right',15),'','',sample.shop)}</aside>`
  }
  function shops(r){
    const member=s=>{
      const delta=(held?s.fixed:s.end)-s.start
      const {enter,leave,edit,share,policy,exclude}=s.amount
      return select('reviewStore',s.shop,s.shop===store,
        `<strong>${esc(s.shop||'全部门店')}</strong><span>${!s.initial||!s.current?'缺有效行':s.shared+' 组均有效'}</span>${show(enter+leave,'计入范围')}${show(edit,'原有行修订')}${show(share,'原规则重摊')}${show(held?0:policy+exclude,'规则与剔除')}${show(delta,'管报变动')}${icon('right',16)}`,'r-member')
    }
    return `<section class="panel r-shops"><div class="r-line"><h2>逐店核对</h2><small>点店名查看原因 · ${switchName(held)}（元）</small></div>
      <div class="r-member r-head"><span>门店</span><span>同店日商品</span><span>计入范围</span><span>原有行修订</span><span>原规则重摊</span><span>规则与剔除</span><span>管报变动</span></div>
      ${[r.total,...r.stores].map(member).join('')}</section>`
  }
  function render(r,practice){
    if(!r.stores.some(x=>x.shop===store))store=''
    const {ref,before,now,total}=r
    const s=r.stores.find(x=>x.shop===store)||total
    if(!step)step=['edit','enter','leave','share','exclude','policy'].find(k=>s.amount[k]&&(!held||!['exclude','policy'].includes(k)))||s.lines.find(x=>x.type!=='same')?.type||'edit'
    const choices=[total,...r.stores].map(x=>option(x.shop,x.shop||'全部门店',store)).join('')
    const warn=!now.canConfirm||before.blocked.length||r.held.blocked.length||!before.coverage.calendar
    const caution=total.scope.length?`<div class="r-warn">应交条件变动 ${total.scope.length} 个店日，请先查范围。减少应交不代表补报。${btn('reviewScope','查看变动','link','right')}</div>`:''
    return `<div class="rev"><div class="r-top"><div class="r-tools">
        <label><span class="sr">复核范围</span><select id="reviewStore">${choices}</select></label>
        <div class="r-switch">${['now','held'].map(k=>select('reviewMode',k,held===(k==='held'),k==='now'?'本版管报':'沿用原费用')).join('')}</div>
      </div><div class="r-tools">${link(practice)}${btn('pinReview','更换留版','','reset')+btn('reviewExport','导出复核单','','download')}</div></div>
      <div class="r-context"><details><summary>${tag(held?'模拟':now.confirmed?'本机已确认':'试算',warn?'amber':'good')}
        <b>${store?'全部门店 · ':''}${esc(ref.label)} · ${brief(before)}</b> → <b>本版 · ${brief(now)}</b> <span>两版依据</span></summary>
        <div><small>留版时间　${esc(stamp(ref))}　本机时间</small>${version(before,'留版')+version(now,'本版')+version(r.held,'本版日报沿用原费用模拟')}
        <small>${hint} 先按本版有效行重摊留版费用，再换金额、规则和权重，最后换剔除选择。</small></div>
      </details>${warn?`<div class="r-warn">${esc(now.blockers.join('。'))}${!before.coverage.calendar?' 留版缺营业日历。':''}${before.blocked.length?' 留版有 '+before.blocked.length+' 笔未分摊。':''}${r.held.blocked.length?' 沿用原费用模拟有 '+r.held.blocked.length+' 笔未分摊。':''} 请先核实，不能按利润改善解读。${btn('nav','查阻断项','link','right','bridge')}</div>`:''}
      ${caution}</div>
      <div class="r-board">${chart(s)}<div class="r-paper">${evidence(r,s)+crossCheck(r,s)}</div></div>
      <div class="r-foot">${held?'模拟使用留版费用、权重和剔除，按本版有效行重新分摊。':hint} ${btn('history','操作记录','link','log')}</div>
      ${shops(r)}</div>`
  }
  return {reset,toggle,start,render,stamp}
}
globalThis.YLRevisionView={toolkit}
})()
