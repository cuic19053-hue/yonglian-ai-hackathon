(function(root){
'use strict'
root.createDeliveryView=function({B,h,btn,fmt,signed,modal,checkCurrent,finish,goBid}){
  const D=B.delivery,$=id=>document.getElementById(id)
  const stamp=r=>'D'+r.no+' · V'+r.rev
  const at=t=>new Date(t).toLocaleString('zh-CN',{hour12:false})
  const kg=v=>v/1000
  const truck=`<svg viewBox="0 0 110 62" class="drop-truck" aria-hidden="true">
    <path fill="#164e44" d="M6 49h98v5H6z"/><path fill="#73d5af" d="M6 8h61v38H6z"/>
    <path d="M70 17h17l13 14v15H70z" fill="#ffcd88"/><path d="M77 22h8l9 10H77z" fill="#215c52"/>
    <path fill="#154b41" d="M16 19h39v20H16z"/><path stroke="#a9ebcf" stroke-width="3" d="M11 15h50m-50 10h50M11 35h50M22 11v32m24-32v32"/>
    <g fill="#123831" stroke="#e7fff3" stroke-width="3"><circle cx="23" cy="48" r="8"/><circle cx="83" cy="48" r="8"/></g>
    <path stroke="#ffedc9" stroke-width="3" d="M94 40h6"/>
  </svg>`
  function lotTable(x){
    const batch=x.batches[0],same=x.batches.every(b=>b.weight===batch.weight)
    return `<details class="drop-proof"><summary>逐批复算 · ${same?x.batches.length+' × '+batch.weight+' 公斤':x.batches.length+' 批，合计 '+x.qty+' 公斤'} · 余 ${x.rest} 公斤</summary>
      <small>各批公斤数 ÷ ${kg(x.net)}，分别向上取整。合计 ${x.boxes} 箱 × ${fmt(x.boxPrice)} 元 = ${fmt(x.spend)} 元。均分时，多出的克从第一批起每批加一克。</small>
      <div class="drop-lots"><b>批次</b><b>公斤</b><b>整箱</b><b>余公斤</b><b>成本元</b>
        ${x.batches.map((b,i)=>`<span>${i+1}</span><span>${b.weight}</span><span>${b.boxes}</span><span>${b.rest}</span><span>${fmt(b.spend)}</span>`).join('')}</div></details>`
  }
  function compare(x){
    const pool=x.pool/x.boxes*100
    const outcome=x.flip?(x.pooled?'分批后由盈转亏':'保本变亏损'):x.flag
    const lead=x.extra?'多买 '+x.extra+' 箱 · 多付 '+fmt(x.extra*x.boxPrice)+' 元':'两种买法箱数相同'
    return `<div class="drop-plot ${x.profit<0?'drop-negative':''}">
      <div class="drop-verdict"><strong>${outcome}</strong><span>${lead}</span></div>
      <div class="drop-compare">
        <div><span>整月合购 · ${x.pool} 箱</span><b>${signed(x.pooled)}</b></div>
        <div><span>逐批买入 · ${x.boxes} 箱</span><b>${signed(x.profit)}</b></div>
      </div>
      <div class="drop-load" aria-hidden="true" style="--pooled:${pool}%"><i></i><i></i></div>
      <div class="drop-legend"><span>整月所需</span><span>分批增量</span><span>本品月毛利 / 元</span></div>
      <div class="drop-totals">本品收入 ${fmt(x.revenue)} − 采购 ${fmt(x.spend)} 元<br>
      <b>整标试算毛利 ${signed(x.total)} 元${x.total<0?' · 整标亏损':''}</b>（仅替换本品）</div></div>`
  }
  function targets(x){
    const testable=x.minNet&&x.minNet!==x.net
    return `<div class="drop-target">
      <div>保本净重至少 <b>${x.minNet?kg(x.minNet)+' 公斤/箱':'超过可填上限'}</b>
      ${testable?`<button type="button" class="text" id="dropTry">试这个净重 →</button>`:''}</div>
      <span>按现净重，箱价至多 ${x.maxPrice?fmt(x.maxPrice)+' 元可保本':'0 元，正价无法保本'}</span>
      <small>逐批毛利达 ${x.threshold}% 需售 ${x.floor>9999999?'超出填报上限':fmt(x.floor)+' 元/公斤'}，保本仍可能低于警戒线。</small>
    </div>`
  }
  const ack=label=>`<label class="ack"><input id="ack" type="checkbox">${label}</label>`
  function open(s,b,sku,offer){
    checkCurrent()
    const q=b?.quote, data=q?.data, line=data?.lines.find(l=>l[0]===sku)
    if(!line||line[7]!=='公斤')throw Error('请先关联含公斤规格的商品，再从单品核价进入')
    const prev=D.list(s,b).find(x=>x.r.sku===sku)?.r
    const item=B.catalog.find(x=>x.id===sku)
    const sample=PackTrial.example({...item,cost:line[3]},b.month).offer
    const initial={source:sample.source,price:sample.unit==='箱'?sample.price:'',net:sample.net,from:b.month,to:b.month,
      method:'even',loads:'20',plan:'模拟配送计划',...prev?.input,...offer}
    const key=prev?stamp(prev):''
    const stale=B.quoteStatus(s,b)!=='已关联'
    const text=(id,name,value,attr='maxlength="60"')=>`<label>${name}<input id="drop-${id}" value="${h(value)}" ${attr}></label>`
    const amount='maxlength="32" inputmode="decimal"'
    const period='type="month" min="2020-01" max="2099-12"'
    const input=()=>Object.fromEntries(['price','net','source','from','to','plan','method','loads'].map(k=>[k,$('drop-'+k).value.trim()]))
    modal('分批核价 · '+line[4]+'  '+sku,`
      <div class="drop-identity">${truck}<div><strong>${h(b.name)}</strong><small>${h(b.id)} · ${data.month} · V${q.rev} · ${Number.isSafeInteger(data.costVersion)?'C'+data.costVersion:'成本版未知'} · ${h(data.name)} · ${h(line[6])}</small></div>
      <div class="drop-basis">${fmt(line[1])} 元 × ${line[2]} 公斤<small>${h(b.owner)} · ${b.due} 截标</small></div></div>
      ${stale?'<div class="pack-hold">当前报价已变动。仅试算原快照，请先在投标项目复核报价。</div>':''}
      <div class="drop-work" id="dropFields"><div class="drop-controls">
        <h3>供货条件 <small>${offer?'来自箱价试算':prev?'沿用 '+key+'，请重核':'模拟箱价，可修改'}</small></h3>
        <div class="drop-two">${text('price','箱价（元）',initial.price,amount)}${text('net','净重（公斤/箱）',initial.net,amount)}</div>
        <h3>交货计划 <small>各批整箱，余量不跨批抵扣</small></h3>
        <div class="drop-two"><label>分配方式<select id="drop-method"><option value="even">按批均分</option><option value="list">逐批填写</option></select></label>
          <div id="dropCount"></div></div><div id="dropList"></div>
      </div>
      <div class="drop-answer"><div id="dropResult" aria-live="polite" aria-atomic="true"></div><div id="dropMore"></div></div>
      <div class="drop-sources"><h3>交接依据 <small>请核对快照月与来源</small></h3>
        <div class="drop-two">${text('from','生效月',initial.from,period)}${text('to','截止月（含）',initial.to,period)}</div>
        ${text('source','供货单号 / 原行',initial.source)}
        ${text('plan','交货依据',initial.plan)}
        <small id="dropSourceWarning" role="status"></small>
      </div></div>
      <div class="drop-consent">${prev?`<small>${key} 已登记。改条件后重新交接，旧单留档，原意见不沿用。</small>`:''}
      ${ack('已核对供货单、配送批量和独立整箱假设，仅交接内部试算，不改报价。')}</div>`,()=>{
        if($('dropSourceWarning').textContent)throw Error($('dropSourceWarning').textContent)
        D.hand(s,b,sku,input(),$('ack').checked)
        finish('分批核价已登记，待投标负责人复核')
        goBid(b.id)
      },'交给投标复核','<button type="button" id="dropReset">还原输入</button>',true)
    $('modal').classList.add('drop-dialog')
    function batches(value){
      const even=$('drop-method').value==='even'
      $('dropCount').innerHTML=''
      $('dropList').innerHTML=''
      if(even)$('dropCount').innerHTML=text('loads','批数（1–62）',value,'inputmode="numeric" maxlength="12"')
      else $('dropList').innerHTML=`<label>逐批公斤 · 逗号或换行分隔，最多 62 批<textarea id="drop-loads" rows="2" maxlength="1200">${h(value)}</textarea></label>`
    }
    let last
    function draw(){
      $('ack').checked=false
      $('submit').disabled=true
      $('error').hidden=true
      $('dropMore').replaceChildren()
      const v=input()
      const edited=initial.source===v.source&&(+initial.net!==+v.net||+initial.price!==+v.price||
        initial.from!==v.from||initial.to!==v.to)
      $('dropSourceWarning').textContent=edited?'供货条件已修改。请填写新依据，或还原输入再交接。':''
      try{
        const x=D.calculate(data,sku,v)
        last=x
        $('dropResult').innerHTML=compare(x)
        $('dropMore').innerHTML=targets(x)+lotTable(x)+'<button type="button" class="text" id="drop-pool">比较跨批合购</button>'
        $('drop-pool').onclick=()=>window.ylOpenTrial({
          loads:x.batches.map(b=>Math.round(b.weight*1000)).join(','),count:x.batches.length,
          window:1,net:x.net,cost:x.boxPrice,sales:x.revenue
        },'按当前交货批次与报价，初始逐批购买。')
        if($('dropTry'))$('dropTry').onclick=()=>{
          $('drop-net').value=kg(x.minNet)
          draw()
          $('drop-net').focus()
        }
        $('submit').disabled=stale
      }catch(e){
        last=null
        $('dropResult').innerHTML=`<div class="pack-hold"><strong>暂停核价</strong><br>${h(e.message)}</div>`
      }
    }
    function reset(){
      for(const k of ['price','net','plan','source','from','to','method'])$('drop-'+k).value=initial[k]
      batches(initial.loads)
      draw()
      $('modal').querySelector('.modal-content').scrollTop=0
    }
    $('dropReset').onclick=reset
    $('dropFields').oninput=e=>{
      if(e.target.id==='drop-method'){
        const values=last?.batches.map(t=>t.weight)
        batches($('drop-method').value==='even'?String(values?.length||20):values?.join(', ')||'')
      }
      draw()
    }
    reset()
  }
  function details(b,r,x){
    const v=r.input
    return `<div class="drop-record"><strong>${stamp(r)} · ${h(x.name)} · ${h(x.sku)} · ${x.flag}</strong>
      <small>${h(v.source)} · ${v.from} 至 ${v.to} · ${fmt(x.boxPrice)} 元 / ${kg(x.net)} 公斤</small>
      <small>${h(v.plan)} · ${v.method==='even'?'均分':'逐批'} ${x.batches.length} 批 · 各批整箱，余量不抵扣</small>
      <small>${x.costCode} 原进价 ${fmt(x.cost)} 元/公斤 · 原售价 ${fmt(x.price)} × ${x.qty} 公斤</small>
      <small>本品毛利 ${signed(x.pooled)} → ${signed(x.profit)} 元 · ${x.threshold}% 达标价 ${x.floor>9999999?'超上限':fmt(x.floor)+' 元/公斤'}</small>
      <small>${h(r.owner)} · 原截标 ${r.due} · 登记于 ${at(r.at)}</small>
      ${r.reply?`<small>${r.reply.action==='return'?'退回重询':'复核完成'} · ${h(r.reply.note)} · ${at(r.reply.at)}</small>`:''}
      ${r.withdrawn?`<small>已撤回 · ${h(r.withdrawn.note)} · ${at(r.withdrawn.at)}</small>`:''}
      ${lotTable(x)}</div>`
  }
  function panel(s,b,compact=false){
    const rows=D.list(s,b)
    const all=(b.deliveries||[]).filter(r=>{
      const d=D.quoteFor(b,r).data
      return d.month===b.month&&d.client===b.client
    })
    if(!rows.length&&(!all.length||compact))return ''
    const history=compact?[]:all.filter(r=>!rows.some(x=>x.r===r))
    const pending=rows.filter(x=>x.state!=='已回签').length
    return `<section class="drop-panel" tabindex="-1" aria-label="分批核价">
      <h3>分批核价 <small>内部 · ${pending} 项待处理，独立于材料核验</small></h3>
      ${rows.map(({r,result:x,state})=>`<div class="drop-item">
        <div><strong>${h(x.name)} · ${stamp(r)} · ${state}</strong>
        <small>${h(r.input.source)} · ${x.batches.length} 批 · ${x.pool} → ${x.boxes} 箱</small>
        <small class="${x.profit<0?'drop-loss':''}">${x.flag} · ${signed(x.pooled)} → ${signed(x.profit)} 元${x.total<0?' · 整标亏损':''}</small>
        ${r.reply?`<small>${state==='已回签'?'意见':state==='退回采购重询'?'请补依据后重算':'原意见，已失效'} · ${h(r.reply.note)}</small>`:''}</div>
        ${compact?'':`<div class="row">
          ${b.quote?.data.lines.some(l=>l[0]===r.sku)?btn('drop-again','重算','','text',r.sku):''}
          ${btn('drop-reply',state==='待投标复核'?'复核回签':'查看依据','','soft',r.no)}
        </div>`}</div>`).join('')}
      ${history.length?`<details><summary>历史核价 ${history.length} 份 · 不计入当前清单</summary>
        ${history.map(r=>details(b,r,D.calculate(D.quoteFor(b,r).data,r.sku,r.input,true))).join('')}</details>`:''}
      </section>`
  }
  function reply(s,b,no){
    checkCurrent()
    const {r,result:x,state}=D.list(s,b).find(item=>item.r.no===Number(no))
    const review=state==='待投标复核'
    modal('投标复核 · '+state,`<strong>${h(b.name)} · ${b.month}</strong>
      ${details(b,r,x)}
      ${review?compare(x):'<small>仅供追溯。可返回项目重算，或说明原因后撤回此单。</small>'}
      <label>处理方式<select id="dropAction">${review?'<option value="return">退回采购重询，保留待办</option><option value="reply">复核完成，记录意见</option>':''}<option value="withdraw">撤回本单，保留历史</option></select></label>
      <label>处理意见或撤回原因<input id="dropNote" maxlength="120" placeholder="请写明核对依据及下一步"></label>
      ${ack('已人工核对。回签仅记录意见，撤回后不自动恢复旧单。')}`,()=>{
        D.respond(s,b,r.no,$('dropAction').value,$('dropNote').value.trim(),$('ack').checked)
        finish('分批核价记录已更新，请复核组卷清单')
      },review?'确认退回':'确认撤回')
    for(const id of ['dropAction','dropNote'])$(id).oninput=()=>{
      $('ack').checked=false
      $('submit').textContent={reply:'确认回签',return:'确认退回',withdraw:'确认撤回'}[$('dropAction').value]
    }
  }
  return {open,panel,reply}
}
})(globalThis)
