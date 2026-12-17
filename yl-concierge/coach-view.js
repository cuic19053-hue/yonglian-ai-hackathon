'use strict'
window.CoachView=(function(){
  const {escape:h,clock,people}=YL
  const {money,edition}=Out
  const car=j=>YL.vendors[0][j][0]
  const delta=n=>(n>0?'+':n<0?'−':'')+money(Math.abs(n))
  const stamp=t=>t.replace('T',' ')
  const date=t=>t.slice(5).replace('-','/')
  const focus=x=>x.errors.length?x.errors.join('、'):'可选'
  const changes=(list,prior)=>list.filter((x,i)=>x.j!==prior[i]).map(x=>date(x.date))
  const circulation='团员换通知和行程，领队换 5 份材料和 2 张表、逐人核卡。'
  const next=d=>(d.docs?'核对 '+edition(d,true)+'。':d.quoted?'材料待确认。':'先确认报价和材料。')+'核实供车后，'+circulation
  function handoff(d,q){
    const row=q.rows[0],{base,when}=d.coach
    const days=changes(row.services,base.prior)
    return '逐日用车 · 未预订 · '+stamp(when)+' 核价。'+(days.length?days.join('、')+' 换车队，重点查通知单':'原车队保留')+
      '。'+row.services.map(x=>date(x.date)+' '+x.name+' '+x.arrival+' 到，'+x.cap+' 座，至 '+stamp(x.until)+' '+x.source).join(' / ')+
      '。较采用前整团 '+delta(q.total-base.total)+'。'+row.reason
  }
  function summary(d,q){
    const {base,when}=d.coach
    return `<div class="supplier" id="supplier0" tabindex="-1">
      <div class="between"><h3>交通 · 逐日用车</h3><button class="link" data-action="wholeCar" ${d.settled?'disabled':''}>恢复整团比价</button></div>
      <small>${h(stamp(when))} 复核 · 回执不等于预订</small>
      ${q.rows[0].services.map((x,i)=>`<div class="coach-leg">
        <span>${date(x.date)}　${base.prior[i]===x.j?'保留 ':h(car(base.prior[i]))+' → '}<b>${h(x.name)}</b></span><b>${money(x.price*100)}</b>
        <small class="${x.errors.length?'error':''}">${h(x.source)} · ${h(x.arrival)} 到车 · ${x.cap} 座 · 截止 ${h(stamp(x.until))} ${h(x.errors.join('、'))}</small></div>`).join('')}
    </div>`
  }
  function detail(option){
    if(!option)return '无完整组合'
    const bad=option.invalid.map(x=>date(x.date)+' '+x.name+' '+focus(x))
    if(option.mixed)bad.push('未满足全程同车队')
    return option.list.map(x=>x.name).join(' / ')+' · 换 '+option.changes.length+' 天 · 车费 '+money(option.amount)+
      (bad.length?' · 不可行，'+bad.join('，'):' · 可行')
  }
  function stations(day){
    return day.events.filter(x=>x.site!=null).map(x=>clock(x.at)+'–'+clock(x.end)+' '+x.name).join(' / ')||'无体验'
  }
  function figures(q,b){
    return '资源 '+money(q.cost)+' → '+money(b.cost)+'（'+delta(b.cost-q.cost)+'） · 服务费 '+delta(b.fee-q.fee)+
      ' · 整团 '+money(q.total)+' → '+money(b.total)+'（'+delta(b.total-q.total)+'）'
  }
  function packet(d,p,q,w,r){
    const lines=['计调 → 顾问 / 领队 · 内部用车试算 · 合成回执，未预订，勿直接发团员',
      d.id+' · '+edition(d,true)+' · 本机 '+stamp(r.now)+' · '+people(d.r)+' 人',
      (w.same?'须同一车队':'允许逐日用车')+' · 可行 '+r.feasible+' / '+r.count,
      '只看标价　'+detail(r.blind),'可行最低　'+detail(r.cheap),'少换优先　'+detail(r.best)]
    if(r.stop)lines.push('停止采用 · '+r.stop+'。计调复询、人工核对其他交通或延期，暂停发放。')
    else lines.push(figures(q,r.best),'原定 '+p.count+' 场不改。确认前复核余位、截止、接驳和差额，重核报价及材料，停用旧版，重点查通知单。'+circulation)
    r.rows.forEach((g,i)=>{
      lines.push('',g[0].date+' 原车队 '+car(r.prior[i])+' · '+w.days[i].pickup+' 集合 · '+stations(p.days[i]))
      for(const x of g)lines.push([x.name,x.source,(w.days[i].offers[x.j].price||'待补')+' 元',
        (w.days[i].offers[x.j].cap===''?'待补':x.cap)+' 座',x.arrival+' 到车','截止 '+stamp(x.until),focus(x)].join(' · '))
    })
    return lines.join('\r\n')
  }
  function open(d,{pop,modal,fail,check,apply}){
    const p=Flow.plan(d),q=Flow.quote(d,p)
    let work=Coach.prepare(d,p,q),index=Math.min(1,p.days.length-1),result
    const find=s=>modal.querySelector(s)
    pop('用车替代预案 · 内部试算',`<div class="coach-work">
      <div class="coach-tools">
        <span>${h(d.id)} · ${h(edition(d,true))} · ${people(d.r)} 人</span>
        <button id="rescueDemo" class="outline">模拟${index?'次':'首'}日失效</button>
        <button id="rescueReset" class="link">还原输入</button>
      </div>
      <div class="coach-grid"><section>
        <div id="rescueDays" class="coach-days"></div>
        <div id="rescueEditor"></div>
        <small>参考值来自本团询价。按本次逐日回执填表，勾选「已回」表示各项均有依据。截止按设备本地时间，到点即失效。</small>
      </section><section class="coach-read">
        <div class="between"><b>整团比较</b><label class="check"><input type="checkbox" id="sameCar" ${work.same?'checked':''}>须全程同车队</label></div>
        <div id="rescueDecision" aria-live="polite"></div>
        <button class="link" id="rescueFile">下载内部核对单 TXT ↓</button>
      </section></div>
      <label class="check coach-ack"><input type="checkbox" id="rescueReview">已按模拟回执核对每日车价、余位、到车与截止。采用将撤销原报价及材料确认，未预订。</label>
    </div>`,'采用为试算',()=>{
      if(!check())return
      try{apply(Coach.adopt(d,p,Flow.quote(d),work,result,ack.checked))}
      catch(err){update(true);fail(err.message)}
    },true)
    modal.classList.add('coach-dialog')
    const ack=find('#rescueReview'),accept=find('[data-action=accept]'),editor=find('#rescueEditor')
    const enable=()=>{accept.disabled=!ack.checked||!!result.stop}
    function edit(){
      const day=work.days[index]
      editor.innerHTML=`<div class="coach-pick">${h(day.place)} · 最晚 ${h(day.pickup)} 到车</div>`+day.offers.map((x,j)=>{
        const input=(label,key,type,attrs='')=>`<label>${label}<input data-offer="${j}" data-part="${key}" type="${type}" ${attrs} value="${h(x[key])}"></label>`
        return `<div class="coach-bid"><div class="between"><b>${h(car(j))}${j===(q.rows[0].services?.[index].j??d.selected[0])?' · 原选':''}</b>
          <label class="check"><input type="checkbox" data-offer="${j}" data-part="checked" ${x.checked?'checked':''}>已回</label></div>
          <div class="coach-fields">
            ${input('车价 / 元','price','number','min="1" max="99999"')}
            ${input('余座 ≤ '+YL.vendors[0][j][2],'cap','number','min="0"')}
            ${input('到车','arrival','time')}
            ${input('留位截止','until','datetime-local')}
          </div>
          <small id="rescueRow${j}"></small></div>`
      }).join('')
    }
    function update(reset=false){
      const before=result
      result=Coach.evaluate(d,p,Flow.quote(d),work)
      const {best:b,cheap,blind,stop,rows}=result
      if(reset||before&&Coach.fingerprint(before)!==Coach.fingerprint(result))ack.checked=false
      ack.disabled=!!stop
      enable()
      find('#rescueDays').innerHTML=rows.map((g,i)=>`<button class="outline" aria-pressed="${i===index}" data-coach-day="${i}">${date(g[0].date)} · ${g.filter(x=>!x.errors.length).length} 可选</button>`).join('')
      for(const x of rows[index]){
        const line=find('#rescueRow'+x.j)
        line.className=x.errors.length?'error':''
        line.textContent=x.source+' · '+focus(x)
      }
      const extra=b&&d.r.budget?b.total-d.r.budget*100:0
      const gap=stop?'暂停采用 · '+stop:''
      const same=blind&&!blind.invalid.length&&!blind.mixed
      find('#rescueDecision').innerHTML=`<small>本机 ${stamp(result.now)} · ${result.feasible} / ${result.count} 组可行</small>
        <div class="coach-verdict ${stop?'halt':''}"><strong>${gap?h(gap):'换车队 '+b.changes.length+' / '+rows.length+' 天 · 保留 '+p.count+' 场'}</strong>
          ${stop?'<p>原单未改，暂停发放。复询缺额或核实其他交通、延期。</p>':`<p>整团 ${money(b.total)}　${delta(b.total-q.total)}</p>
          资源成本 ${delta(b.cost-q.cost)}　·　服务费 ${delta(b.fee-q.fee)}
          ${extra>0?'<div class="error">超预算 '+money(extra)+'，须取得客户同意</div>':''}`}</div>
        ${b?b.list.map((x,i)=>`<div class="coach-leg"><span>${date(x.date)}　${x.j===result.prior[i]?'保留 ':h(car(result.prior[i]))+' → '}<b>${h(x.name)}</b></span><b>${money(x.price*100)}</b><small>${h(stations(p.days[i]))}</small></div>`).join(''):''}
        <div class="coach-compare"><b>只看标价</b><span class="${same?'':'error'}">${h(detail(blind))}</span>
        <b>可行最低</b><span>${h(detail(cheap))}</span>
        ${b?`<b>少换优先</b><span>${money(b.amount)} · 比可行最低多 ${money(b.amount-cheap.amount)}，少换 ${cheap.changes.length-b.changes.length} 天</span>`:''}</div>
        <small>先少换车队，再比车费。${stop?'':(b.changes.length?'重点核对用车通知。':'核对新版号。')+circulation}</small>`
    }
    function load(sim){
      work=sim?Coach.simulate(d,p,q):Coach.prepare(d,p,q)
      index=Math.min(1,p.days.length-1)
      find('#sameCar').checked=work.same
      edit();update(true)
    }
    find('#rescueDemo').onclick=()=>load(true)
    find('#rescueReset').onclick=()=>load(false)
    find('#rescueDays').onclick=e=>{
      if(!e.target.hasAttribute('data-coach-day'))return
      index=+e.target.dataset.coachDay;edit();update()
      find('[data-coach-day="'+index+'"]').focus({preventScroll:true})
    }
    editor.oninput=e=>{
      const {offer,part}=e.target.dataset,x=work.days[index].offers[+offer]
      x[part]=part==='checked'?e.target.checked:e.target.value
      x.source='手填回执 D'+(index+1)+'-'+(+offer+1)
      update(true)
    }
    find('#sameCar').onchange=e=>{work.same=e.target.checked;update(true)}
    ack.onchange=()=>update()
    find('#rescueFile').onclick=()=>{
      if(!check())return
      update()
      Out.download(d.id+'-'+edition(d,true)+'-用车核对-内部.txt',new Blob(['\ufeff',packet(d,p,q,work,result)],{type:'text/plain;charset=utf-8'}))
    }
    edit();update()
    const timer=setInterval(()=>{if(result.now!==Coach.minute())update()},1000)
    modal.addEventListener('close',()=>clearInterval(timer),{once:true})
  }
  return {open,summary,handoff,next}
})()
