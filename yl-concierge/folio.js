/* 值团视图。成本与成员变动只在内部页面显示，导出仍由 Out 创建。 */
'use strict'
window.createFolio=function({ic,btn,note,head,tag,primary,signed,budgetLabel,supplyAlert}){
  const {escape:h,people,clock,cats}=YL
  const {money,names}=Out
  const dateText=date=>date.slice(5).replace('-','/')
  const nights=(d,i)=>+d.r.days>1?(i===+d.r.days-1?'酒店集合':i?'今晚续住':'今晚住宿'):'当天往返'
  const dayScope=(days,count)=>!days.length?'整团':days.length===count&&count>1?'全程 '+count+' 天':
    '第 '+days.map(i=>i+1).join('、')+' 天'
  const label=(k,count)=>count===1?'当天':k===1?'第 1'+(count>2?'–'+(count-1):'')+' 晚':'全程 '+count+' 天'
  const list=items=>items.map(h).join('、')
  function changeBase(d){
    const a=Field.reference(d)
    if(!a)return null
    const b=Flow.snapshot(d,true)
    return {a,b,...Field.impact(a,b)}
  }
  function revision(d,held,ready){
    const old=d.versions.findLast(x=>x.m&&(held||!d.docs||x.m<d.mRev))
    const prev=d.versions.at(-1)
    const expired=d.coach&&Flow.quote(d).rows[0].reason
    const valid=d.docs&&!held&&!expired
    const paused=!ready||held||expired||!!old&&!valid
    const pending=Flow.pendingDepartures(d).reduce((n,x)=>n+x.need,0)
    const stamp=d.docs&&!held?Out.edition(d,true):held?d.batch:d.quoted?Out.edition(d):d.batch
    const state=!ready?'暂停使用':held?'原版暂停':expired?'用车待复核':valid?'有效团单':d.quoted?'材料待核':'待确认报价'
    const alert=old?Flow.version(old).replace(' / ','-')+(old.m>1&&!held?' 及更早版':'')+(held?' 暂停':' 停用'):
      prev&&(held||!d.quoted)?Flow.version(prev)+(held?' 原报价暂停':' 原报价已撤销'):''
    const hint=expired?'暂停发放，请复核逐日用车':!held&&old?'旧版 5 份材料及 2 张表全部停用，含已剪下的应急卡。':
      valid?'核对团号和版本，含已剪下的应急卡。':prev?'上次确认 '+Flow.version(prev):'尚无有效团单'
    return `<section class="revision ${paused?'paused':valid?'valid':'draft'}" aria-label="团单版本">
      <div class="revstamp" title="${h(hint)}">
        <div class="now">${ic(paused?'alert':valid?'check':'time',16)}<span>${state}</span><b>${h(stamp)}</b></div>
        ${alert?`<strong class="superseded">${h(alert)}</strong>`:''}
      </div>
      ${held||!ready?'':`<div class="buttons">
        ${valid?btn('checklist','领队核对 · '+Flow.checklist(d,names).left,'clipboard','link'):
          !d.quoted&&prev?btn('impact','查看影响','route','link'):''}
        ${prev?btn('compare','版本对照','history','link'):''}
        ${pending?btn('resolve','核对退出者 · '+pending+' 人','users','outline'):d.quoted&&!d.settled?btn('leave','团员退出','users','outline'):
          !d.quoted&&prev?btn('reviewQuote','核对报价','money','outline'):''}
      </div>`}
    </section>`
  }
  function distribution(diff){
    const affected=names.filter((_,i)=>diff.docs[i].length)
    const others=names.filter((_,i)=>!diff.docs[i].length)
    return `<div class="distribution">
      ${affected.length?`<p><b>重点核对</b>${list(affected)}</p>`:''}
      ${others.length?`<p><b>随版更新</b>${list(others)}</p>`:''}
    </div>`
  }
  function audience(d,diff,preview=false){
    const issued=d.versions.some(v=>v.m)
    return `<div class="reissue">
      <b>${issued?(preview&&d.docs?'应用后停用旧版':'旧版全部停用'):'确认后发放'}</b>
      <p>团员收通知和行程。领队${issued?'换用':'领取'}全套 5 份材料、2 张表，逐人核对应急卡。${diff.people?'退出者旧卡单独收回。':''}</p>
      ${distribution(diff)}
    </div>`
  }
  function priceChanges(diff){
    return diff.prices.map(({k,old,row,renamed,delta})=>{
      const detail=renamed?old.name+' → '+row.name:row.name
      return `<div class="moneydiff"><span>${cats[k]}</span><span>${h(detail)}<small>${money(old.amount)} → ${money(row.amount)}</small></span><b>${signed(delta)}</b></div>`
    }).join('')+((diff.fee||diff.prices.length)?`<div class="moneydiff"><span>服务费</span><span>${money(diff.a.fee)} → ${money(diff.b.fee)}</span><b>${signed(diff.fee)}</b></div>`:'')
  }
  function roomChanges(diff){
    const {a,b,room,changes,assignment}=diff
    return `<div class="roomdiff">${ic('bed',17)}<div>${room?h(a.room)+' → ':''}${h(b.room)}
      ${!room&&!assignment&&a.roster?' · 名单与分房不变':''}
      ${changes.length?`<small>${changes.map(h).join('<br>')}</small>`:''}
    </div></div>`
  }
  function preview(d,next){
    const a=Flow.snapshot(d,true),b=Flow.snapshot(next,true)
    // 已改报价但未重发材料时，工作稿的 Q 与上一版 M 可能从未成套发出。
    const issued=d.versions.findLast(x=>x.m)
    const diff={a,b,...Field.impact(a,b)}
    const old=Flow.plan(d),current=Flow.plan(next)
    const changes=Field.changedNodes(old,current)
    const markup=current.days.map((v,i)=>{
      const rows=changes.filter(x=>x.key.startsWith(v.date+'/'))
      const weather=a.rain.includes(v.date)!==b.rain.includes(v.date)
      const show=(node,trip)=>{
        if(!node)return '未安排'
        const [time,...rest]=node.text.split(' ')
        const name=rest.join(' ')
        return `<time>${h(time)}</time> ${h(name)}${trip?' <em>车程 '+node.trip+' 分</em>':''}`
      }
      if(!weather&&!rows.length)return ''
      return `<section class="stopdiff"><div class="diffday"><b>第 ${i+1} 天 · ${dateText(v.date)}</b>
        ${weather?(b.rain.includes(v.date)?'晴转雨':'雨转晴'):''}<span>${rows.length?'变动 '+rows.length+' 处':'站点与时间不变'}</span></div>
        ${rows.map(({from,to})=>`<div class="diffpair"><span>${show(from,from?.trip!==to?.trip)}</span>${ic('arrow',16)}<b>${show(to,from?.trip!==to?.trip)}</b></div>`).join('')}
      </section>`
    }).join('')
    const q=Flow.quote(next)
    return `<div class="impact-preview">
      <div class="delta"><span>${q.blocked.length?'参考金额':'整团报价'}　${money(a.total)} → ${money(b.total)}</span><b>${signed(diff.total)}</b></div>
      ${issued?`<div class="dispatch">${ic('folder',16)}<span>领队换全套 · 团员换通知和行程<br><span>${d.docs?'应用后停用':'已停用'} ${h(Flow.version(issued))}${issued.m>1?' 及更早版':''}</span></span></div>`:''}
      ${markup}${supplyAlert(q,false)}
      ${!sameLabels(a.unmet,b.unmet)?`<div class="unmet">未安排偏好　${list(b.unmet)||'无'}</div>`:''}
      <div class="costdiff">${priceChanges(diff)}${roomChanges(diff)}</div>
      ${issued?distribution(Field.impact(issued,b)):audience(d,diff)}
    </div>`
  }
  function sameLabels(a,b){return a.length===b.length&&a.every(x=>b.includes(x))}
  function changeSummary(d,diff,origin='plan'){
    if(!diff)return ''
    const {a,b}=diff,scope=dayScope(diff.days,Math.max(a.days.length,b.days.length))
    const title=diff.routes.length?'行程有变化':diff.head?'人数变更':diff.prices.length?'供方变更':diff.assignment?'名单变更':diff.meet?'集合变更':'版本核对'
    const items=diff.docs.flatMap((arr,i)=>arr.length?[names[i]]:[])
    const any=diff.head||diff.routes.length||diff.prices.length||diff.assignment||diff.room||items.length||diff.total||a.budget!==b.budget
    const tip=items.length?'核对 '+items.join('、'):'按新版核对 5 份材料'
    if(!any&&(!a.m||!d.docs))return ''
    return `<section class="change-summary ${origin}">
      <div class="between"><b>${ic('history',16)} ${scope} · ${title}</b><button class="link" data-action="impact" type="button">查看影响 ${ic('right',14)}</button></div>
      <div class="change-cost"><span>较 ${h(Flow.version(a))}</span><strong>${diff.total?'整团 '+signed(diff.total):'整团同价'}</strong></div>
      ${diff.prices.length?`<p>${diff.prices.map(x=>cats[x.k]+(x.delta?' '+signed(x.delta):' 同价')).join('　')}${diff.fee?'　服务费 '+signed(diff.fee):''}</p>`:''}
      ${diff.head?`<p>${+a.adults+ +a.children} 人 → ${+b.adults+ +b.children} 人 · ${h(b.room)}</p>`:''}
      ${a.m?`<p class="which-docs">${h(tip)}</p>`:''}
    </section>`
  }
  function impactDetails(d){
    const diff=changeBase(d)
    if(!diff)return '当前团还没有可对照的旧版。'
    const {a,b}=diff
    return `<p>对照 ${h(Flow.version(a))}　·　${d.docs?'当前 '+h(Out.edition(d,true)):'工作稿'}</p>
      <div class="delta"><span>整团 ${money(a.total)} → ${money(b.total)}</span><b>${signed(diff.total)}</b></div>
      ${diff.routes.map(i=>`<p><b>第 ${i+1} 天</b>　${h(b.days[i]?.date||'已取消')}<br>${h(b.days[i]?.stops.join('、')||'无体验')}${b.days[i]?' · '+b.days[i].end+' 结束':''}</p>`).join('')}
      ${priceChanges(diff)}${roomChanges(diff)}
      ${a.m?audience(d,diff):'<p>报价快照不含名单，请核对本团实际分房。</p>'}`
  }
  function vendorPreview(d,next,k){
    const a=Flow.snapshot(d,true),b=Flow.snapshot(next,true)
    const diff={a,b,...Field.impact(a,b)}
    const q=Flow.quote(next),current=Flow.quote(d).rows[k],option=q.rows[k],unit=k===1?' 间':' 人'
    const selected=d.versions.findLast(v=>v.m)
    const affected=d.entries.filter(x=>+x.cat===k)
    const where=[dayScope(diff.days,b.days.length)+' 用车',
      label(1,b.days.length)+'与次日酒店集合',dayScope(diff.days,b.days.length)+' 用餐','整团票面结算'][k]
    function card(row,caption){
      return `<div><small>${caption}</small><b>${h(row.name)}</b>
        <span>${h(row.val+' '+row.unit)}</span><span>需 ${row.need} / 可供 ${row.cap}${unit}</span>
        <small>${h(row.label)}${row.until?' · 至 '+h(row.until):''}</small>
        ${row.reason?`<small class="error">${h(row.reason)}</small>`:''}</div>`
    }
    return `<div class="vendor-compare"><p>${h(where)} · 场次和时刻不变</p>
      <div class="compare-pair">${card(current,'当前方案')}${ic('arrow',18)}${card(option,'备选方案')}</div>
      <div class="delta"><span>整团 ${money(a.total)} → ${money(b.total)}</span><b>${signed(diff.total)}</b></div>
      ${priceChanges(diff)}<p class="${q.diff>0?'error':''}">${h(budgetLabel(q,false))}</p>${supplyAlert(q,false)}
      ${roomChanges(diff)}
      ${affected.length?note('需复核原费用 '+list(affected.map(x=>x.ref))+'。已有凭证和实付金额不自动修改。'):''}
      ${selected?audience(d,Field.impact(selected,b),true):'<p>尚未发出材料，换用后须重新确认报价。</p>'}
      ${note('取消保留当前版。确认换用后撤销原报价'+(d.docs?'和材料确认':'')+'，需重新核对。未进行预订。','warn')}
    </div>`
  }

  function dayChoices(d,p,i){
    const wet=Flow.weather(d),today=Field.dateNow()
    return `<div class="dayrow" role="group" aria-label="按天查看行程">
      ${p.days.map((v,j)=>{
        const rain=wet.includes(v.date)
        const label=(v.date===today?'今天':'第 '+(j+1)+' 天')
        return `<button type="button" class="daypick ${rain?'wet':''}" data-key="day-${v.date}" aria-pressed="${i===j}" data-action="day:${j}" aria-label="${v.date} ${label} ${rain?'雨天':'晴天'}">
          <b>${label}</b><span>${dateText(v.date)}</span>${ic(rain?'rain':'sun',18)}</button>`
      }).join('')}
    </div>`
  }
  function daily(d,p,q,i,diff){
    const r=d.r,dd=p.days[i],meet=Field.meeting(d,p,q,i)
    const wet=Flow.weather(d).includes(dd.date)
    const invalid=q.blocked.length||d.needsVendor?.length
    const scope=invalid?'仅参考':d.quoted?'整团报价':'整团试算'
    return `<div class="boarding" data-key="meeting-${dd.date}">
      <div class="where"><span>${ic('pin',16)} ${i?'酒店集合':'首日集合'}</span><b>${h(meet.place)}</b><small class="${meet.uncertain?'error':''}">${h(meet.info)}</small></div>
      <div class="when"><span>${meet.label}</span><b>${h(meet.time)}</b></div>
      <div class="count"><span>全团人数</span><b>${people(r)}<em> 人</em></b><small>${h(r.adults)} 成人 · ${h(r.children)} 儿童</small></div>
    </div>
    ${MusterView.entry(d,i)}
    <div class="daytools">
      <div><h2>${dateText(dd.date)} <span>${wet?'雨天':'晴天'}行程</span></h2><small>${dd.visits.length} 项体验　车程 ${dd.drive} 分钟　${clock(dd.events.at(-1).at)} 结束</small></div>
      ${btn('dayWeather',wet?'改为晴天':'改为雨天',wet?'sun':'rain','outline weather-btn',d.settled)}
    </div>
    <button type="button" class="phone-price" data-action="${diff&&!invalid?'impact':'dailyCosts'}">
      <span>${scope} <b data-key="phone-amount">${money(q.total)}</b></span>
      <span>${invalid?'复核回价':diff?.total?'较上版 '+signed(diff.total):h(budgetLabel(q))} ${ic('right',14)}</span>
    </button>`
  }
  function timeline(d,p,q,i){
    const dd=p.days[i],r=d.r
    return `<div class="timeline" aria-label="第 ${i+1} 天时间线">${Field.nodes(dd).map(({key,event:x},idx)=>{
      const spot=YL.sites[x.site],end=idx===dd.events.length-1
      const mark=spot?['rice','art','boat','hall','leaf','leaf','flag'][spot.tag]||'cup':!idx?'pin':end?(i===p.days.length-1?'flag':'bed'):'meal'
      const desc=spot?`${x.end-x.at} 分钟　·　${spot.indoor?'室内':'户外'}　·　限 ${spot.cap} 人　·　票面 ${money(x.cost*100)}`:
        !idx?'用车 · '+(q.rows[0].services?.[i].name||q.rows[0].name):end?(i===p.days.length-1?'当日行程结束':q.rows[1].name+' · '+Flow.roomLabel(r)):q.rows[2].name+' · '+people(r)+' 人'
      const name=spot?x.name:!idx?x.name:end&&i<p.days.length-1?'抵达酒店 · 17:30 晚餐':x.name
      const trip=x.trip?`<span class="drive">${ic('car',14)} 到站前车程 ${x.trip} 分钟</span>`:''
      return `<div class="event ${spot?'spot':''}" data-key="${key}" data-content="${h([x.at,x.end,x.name,x.trip,x.cost,desc].join('/'))}">
        <time>${clock(x.at)}${x.end>x.at?' <small>'+clock(x.end)+'</small>':''}</time>
        <div class="waypoint">${ic(mark,20)}</div>
        <div class="evcontent"><div class="evtitle"><b>${h(name)}</b>${r.prefs.includes(x.tag)?tag('偏好匹配'):''}</div>
          <small>${h(desc)}</small>${trip}</div>
        ${spot?`<button type="button" data-action="replace:${x.index}" aria-label="替换${h(x.name)}" class="subtle replace" ${d.quoted?'disabled title="行程已锁定，撤销报价确认后可替换"':''}>${ic(d.quoted?'lock':'swap',15)}替换</button>`:''}
      </div>`
    }).join('')}</div>`
  }

  function occupancy(d,i){
    const rooms=Field.lodging(d)
    const summary=rooms.overnight?rooms.occupied+' / '+rooms.expected+' 间已分'+(rooms.single&&d.r.room==='2'?'，'+rooms.single+' 间住 1 人':''):'无需分房'
    return `<button type="button" class="lodging" data-action="dayRooms">
      ${ic('users',19)}<span><b>名单 ${d.roster.length} / ${people(d.r)} 人</b>　${nights(d,i)}
      <small>${h(summary)}${rooms.unassigned?' · '+rooms.unassigned+' 人未分房':''}</small>
      ${rooms.errors.length?`<small class="error">${h(rooms.errors[0])}</small>`:''}</span>${ic('right',17)}</button>`
  }
  function roomSummary(d){
    const m=Field.lodging(d)
    const head=d.roster.length+' / '+people(d.r)+' 人 · '
    if(!m.overnight)return head+'当天往返'
    return head+'已分 '+m.occupied+' / '+m.expected+' 间'+(d.r.room==='1'?'单人间':'双床房')+
      (m.unassigned?' · '+m.unassigned+' 人未分房':m.single&&d.r.room==='2'?' · '+m.single+' 间住 1 人':'')
  }
  function docQuick(d,i){
    const p=Flow.plan(d),m=Field.meeting(d,p,Flow.quote(d,p),i)
    const now=Field.dateNow(),today=p.days.findIndex(day=>day.date===now)
    const label=today===-1?'':i===today?'今天 ':'所选日 '
    return `<button class="dispatch-date" data-action="viewDay" type="button">
      <span>${label}${dateText(p.days[i].date)}<b>${h(m.time)}</b></span>
      <span><b>${h(m.place)}</b><small>${h(m.info)}</small></span>
      <span>看行程 ${ic('right',16)}</span></button>
      <div class="doc-jumps">${btn('docJump:0','名单分房','users')+btn('docJump:1','集合信息','pin')+btn('docJump:2','五份材料','folder')}</div>`
  }
  function costSheet(d,p,q,i){
    const r=d.r,wet=Flow.weather(d).includes(p.days[i].date)
    const tickets=p.days[i].events.reduce((s,x)=>s+(x.cost||0),0)
    const slots=['全天用车',nights(d,i),i===p.days.length-1?'午餐':'午餐、晚餐','当日票面 '+money(tickets*100)]
    const calc=q.blocked.length||d.needsVendor?.length
    const budget=r.budget?'预算 '+money(+r.budget*100):''
    const pct=budget?Math.min(q.total/(r.budget*100)*100,100):0
    const mark=['car','bed','meal','ticket']
    return `<section class="panel cost-sheet" tabindex="-1">
      <div class="estimate ${q.diff>0?'over':''}">
        <div class="between"><span>${calc?'参考金额':d.quoted?'已确认整团价':'整团试算'}</span><small>含 ${d.rate}% 服务费 ${money(q.fee)}</small></div>
        <strong data-key="amount">${money(q.total)}</strong>
        ${budget?`<div class="meter"><i style="width:${pct}%"></i></div>`:''}
        <div class="between"><span>${h(budgetLabel(q))}</span><span>${budget}</span></div>
      </div>
      ${supplyAlert(q)}
      <div class="resource-title"><h3>${dateText(p.days[i].date)} 用到的资源</h3><span>全团费用</span></div>
      <div class="resources">${q.rows.map(x=>{
        const leg=x.services?.[i]
        if(leg)x={...x,name:leg.name,cap:leg.cap,until:leg.until,reason:leg.errors.join('、')}
        const k=x.k,unit=k===1?' 间':' 人'
        const need=d.needsVendor?.includes(k)
        const reason=x.reason||(need?'需重新点选':'')
        const source=reason===x.label?reason:x.label+' · '+(reason||'需 '+x.need+' / 可供 '+x.cap+unit)
        if(!x.qty||k===3&&!tickets)return ''
        return `<button type="button" class="resource" data-action="supplier:${k}" data-key="cost-${k}">
          ${ic(mark[k],19)}
          <span><b>${h(x.name)}</b>　${h(slots[k])}<small class="${reason?'error':''}">${h(source)}${x.until?' · 至 '+h(x.until):''}</small></span>
          <strong>${money(x.amount)}</strong>${ic('right',15)}</button>`
      }).join('')}</div>
      <small class="resource-tip">样例或人工回价，未预订。右侧为全程金额。</small>
      ${primary('go:2',calc?'检查供应量与回价':d.quoted?'查看报价与成本':'供应商比价与报价')}
      ${occupancy(d,i)}
    </section>`
  }
  function schedule(d,i,{empty,exclusions,matched}){
    const p=Flow.plan(d),q=Flow.quote(d,p),r=d.r
    const wet=Flow.weather(d).includes(p.days[i].date),diff=changeBase(d)
    return `<div class="columns wideleft daybook">
      <section class="panel route-sheet">
        ${dayChoices(d,p,i)}${daily(d,p,q,i,diff)}
        ${empty?note(empty+' 未安排体验，暂作自由活动。请核实午餐及接驳时间。'+
          (Flow.redistribute(d,p)?btn('spread','比较跨日调整','calendar','outline full'):''),'warn'):''}
        ${timeline(d,p,q,i)}
        <div class="route-total"><span>全程 ${p.count} 项 · 车程 ${p.totalDrive} 分钟</span><span>票面合计 ${money(p.tickets*100)}</span></div>
      </section>
      <div class="stack companion">
        ${changeSummary(d,diff)}
        ${costSheet(d,p,q,i)}
        <section class="panel condition">${head('sparkle','编排条件',btn('rules','规则说明','help','subtle'))}
          <div class="between setting"><b>全程雨天</b><button class="toggle" data-action="rain" role="switch" aria-label="全程雨天模式" aria-checked="${d.rain}" ${d.settled?'disabled':''}><i></i></button></div>
          <div class="muted">${wet?'当天仅安排室内项目':'当天晴天，室内外均可'} · 每天至多 ${r.prefs.includes(YL.prefs[7])?2:3} 项</div>
          <div class="chips compact">${matched.map(x=>tag(ic('check',14)+h(x))).join('')||'暂未匹配偏好'}</div>
          ${exclusions.length?note('未安排　'+h(exclusions.join('、')),'warn'):''}
          ${r.notes?note('接待备注需人工落实<br>'+h(r.notes)):''}
          ${d.keptSchedule&&!d.quoted?note('保留了原版可执行场次。重新编排会改变项目或时间，请先比较。'):''}
          ${d.quoted?note('行程已随报价锁定。'+btn('unlockQuote','撤销报价确认','','link',d.settled)):btn('reroute',d.keptSchedule?'比较备选行程':'按偏好重新编排','reset','outline full')}
        </section>
      </div>
    </div>`
  }
  function exitPreview(d,next){
    const diff=Field.impact(Flow.snapshot(d,true),Flow.snapshot(next,true))
    const rooms=Field.lodging(next)
    return `<div class="leave-impact"><b>${dayScope(diff.days,+d.r.days)} · ${people(d.r)} 人 → ${people(next.r)} 人</b>
      <p>${h(Flow.roomLabel(next.r))}${rooms.overnight&&next.r.room==='2'?' · '+rooms.single+' 间住 1 人':''}。${!diff.routes.length?'各站时间不变。':''}</p>
      ${rooms.errors.length?note(rooms.errors.map(h).join('、'),'warn'):''}
      ${supplyAlert(Flow.quote(next),false)}${audience(d,diff,true)}</div>`
  }
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const effects=new Set()
  function stopEffects(){
    for(const effect of effects)effect.cancel()
    effects.clear()
  }
  motion.addEventListener?.('change',stopEffects)
  function highlight(node,change){
    // 色条和“有变”标记由 CSS 保留，动画本身不承载任何状态。
    node.dataset.edited='true'
    if(node.matches('.event')){
      const badge=document.createElement('span')
      badge.className='event-change'
      badge.textContent=change?Field.nodeLabel(change):'有变'
      if(change?.from)badge.title='原安排 '+change.from.text+' · 到站前车程 '+change.from.trip+' 分钟'
      node.querySelector('.evtitle').append(badge)
    }
    if(motion.matches||!node.animate)return
    function play(target,frames){
      const effect=target.animate(frames,{duration:560,easing:'cubic-bezier(.18,.68,.26,1)'})
      effects.add(effect)
      effect.onfinish=effect.oncancel=()=>effects.delete(effect)
    }
    play(node,[{backgroundColor:'#f5cf90'},{backgroundColor:'#ffedc7',offset:.58},{backgroundColor:'#fff8ec'}])
    const content=node.querySelector('.evtitle,strong')
    // 仅变动标题相对原位滑入，避免整条时间线切换合成层时相邻站文字闪动。
    if(content)play(content,[{left:'-6px'},{left:'0px'}])
    const dot=node.querySelector('.waypoint')
    if(dot)play(dot,[{boxShadow:'0 0 0 0 #c67a32a8'},{boxShadow:'0 0 0 10px #c67a3200'}])
  }
  function mount(container,html,operation){
    stopEffects()
    if(!operation){container.innerHTML=html;return}
    const selector='[data-action="'+CSS.escape(operation.focus)+'"]'
    const anchor=container.querySelector(selector)
    const top=anchor?.getBoundingClientRect().top,y=scrollY
    const template=document.createElement('template')
    template.innerHTML=html
    const old=new Map([...container.querySelectorAll('[data-key]')].map(x=>[x.dataset.key,x]))
    const updates=[]
    for(const el of template.content.querySelectorAll('[data-key]')){
      const before=old.get(el.dataset.key)
      if(before){
        delete before.dataset.edited
        before.querySelector('.event-change')?.remove()
        // 确认解除时，只放开原站的替换按钮，站名和时刻继续留在相同的节点。
        if(el.classList.contains('spot')&&before.dataset.content===el.dataset.content){
          const oldButton=before.querySelector('.replace'),newButton=el.querySelector('.replace')
          if(!oldButton.isEqualNode(newButton))oldButton.replaceWith(newButton.cloneNode(true))
        }
      }
      if(before&&el.isEqualNode(before))el.replaceWith(before)
      else if(operation.highlight&&el.matches('.resource,.event,[data-key$="amount"],[data-key^="category-"]')&&(!before||el.dataset.content!==before.dataset.content||
        (!el.dataset.content&&el.textContent!==before.textContent)))updates.push(el)
    }
    container.replaceChildren(template.content)
    const focus=container.querySelector(selector)
    if(focus){
      focus.focus({preventScroll:true})
      if(y&&top!=null)window.scrollBy({top:focus.getBoundingClientRect().top-top,behavior:'instant'})
    }
    if(operation.highlight){
      for(const el of updates)highlight(el,operation.changes?.find(x=>x.key===el.dataset.key))
      const count=updates.filter(x=>x.classList.contains('event')).length
      const total=container.querySelector('[data-key=amount]')?.textContent
      document.querySelector('#liveChange').textContent=[operation.reason,count?count+' 处日程变动':'',total?'整团 '+total:'',
        container.querySelector('.superseded')?.textContent].filter(Boolean).join('。')
    }
  }
  return {revision,preview,schedule,impactDetails,changeSummary,changeBase,label,exitPreview,mount,docQuick,roomSummary,vendorPreview}
}
