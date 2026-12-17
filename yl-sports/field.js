/* UI adapter for the group stopwatch. Keep the finish target stationary during a run. */
'use strict'
window.createFieldClock = function({read,save,saved,openDialog,button,options,esc,icon,download,showRecord,notify,render,venues,events,modal,fail,match}) {
  const S=window.Sports,T=window.Timing
  const $=q=>modal.querySelector(q)
  let run=null, frame, selected='', rescue, touch, defaults
  const current=()=>rescue||read()
  const get=(s=current())=>s.heats?.find(h=>h.id===selected)
  const count=()=>T.pending(current()).length
  const label=h=>h.id+' · '+S.stamp(h)+' · '+h.venue+' 区 '+h.event+' 米 · '+S.roundLabel(h)
  const clockTime=()=>{
    const today=new Date()
    const pad=n=>String(n).padStart(2,'0')
    return {date:[today.getFullYear(),pad(today.getMonth()+1),pad(today.getDate())].join('-'),time:pad(today.getHours())+':'+pad(today.getMinutes())}
  }
  function selectHeat(){
    if(!get()) selected=(T.pending(current())[0]?.h||current().heats?.[0])?.id
  }
  function liveInfo() {
    const h=get()
    if(!h) return ''
    const active=T.context(h)
    const list=current().heats.map(group=>[group.id,label(T.context(group))+' · 待办 '+group.marks.filter(T.open).length])
    return `<section class="finish-list">
      <div class="input-head"><h3>冲线单 · 待办 ${count()} 条</h3>${button('clock-export','导出原始计时','link','export')}</div>
      <select id="choose-heat" aria-label="选择冲线组">${options(list,h.id)}</select>
      ${rescue?'':`<div class="order-entry"><span>${window.FinishOrder.active(h)?'已存双单 · V'+h.orders.length:'按冲线凭据核对'}</span>
        ${button('duo-open','双单核对','btn mini','review',`data-id="${h.id}"`)}
        ${button('duo-lanes','分道核验','btn mini','bib',`data-id="${h.id}"`)}</div>`}
      <div class="group-tools"><b>${active.venue} 区 · ${active.event} 米 · ${S.roundLabel(active)}</b>
        ${h.marks.some(T.open)&&!rescue?button('clock-revise','补正待办','link','pen'):''}</div>
      <p class="hint">${h.source||(h.synthetic?'合成课时':'本机起跑时间')} · ${S.stamp(active)} · 依次核对原始顺序。未知编号留空，误触可划掉并恢复。</p>
      ${h.revisions?.length?'<p class="note">原始分组 · '+label(h)+'<br>最近补正 · '+esc(h.revisions.at(-1).reason)+'</p>':''}
      <div class="finish-marks">${h.marks.map(m=>markRow(h,m)).join('')}</div>
      ${h.marks.some(T.open)?window.FinishOrder.active(h)?
        button('duo-open','核对双单后转入复核','btn solid send-marks','review',`data-id="${h.id}" ${rescue?'disabled':''}`):
        button('clock-submit','将已填编号转入复核','btn solid send-marks','review'):''}
      </section>`
  }
  function candidate(h,m){
    if(!m.bib) return '待补编号'
    const {errors,value}=S.validate(T.fieldsFor(h,m))
    if(errors.length) return '编号无效'
    const result=match(value)
    return value.bib+' · '+(result.kind==='missing'?result.reason:result.kind==='conflict'?result.exact.length+' 名候选，需核实班次':result.exact[0].student.name+' 待确认')
  }
  function markRow(h,m){
    const clock=`<span class="place">#${m.n}</span><b>${T.score(m).toFixed(2)}<small> 秒</small></b>`
    const ref='data-id="'+m.n+'"'
    return `<div class="finish-row ${m.discard?'struck':''}">${clock}${m.recordId?
      `<span class="prior-bib">原填 ${esc(m.bib)}</span>${button('clock-jump',m.recordId,'link','',`data-id="${m.recordId}"`)}<small>转入时 · ${label(T.context(h,m))}</small>`:
      m.discard?`<span>已划掉</span>${button('clock-void','恢复','link','',ref)}<small>${esc(m.discard)}</small>`:
      `<input aria-label="第 ${m.n} 个冲线编号" maxlength="8" inputmode="numeric" autocomplete="off" placeholder="填编号" data-mark="${m.n}" value="${esc(m.bib)}">
      ${button('clock-void','划掉','link','',ref)}<small data-info="${m.n}">${esc(candidate(h,m))}</small>`}</div>`
  }
  function controls(inPage=false){
    const setup=defaults||{venue:'A',event:'50'}
    const demoId=!inPage&&document.querySelector('#track-setup')?'dialog-demo':'use-demo'
    return `<div class="clock-panel">
      <div class="clock-settings">
      <label>场地<select name="venue">${options(venues,setup.venue)}</select></label>
      <label>项目<select name="event">${options(events,setup.event)}</select></label>
      <label>轮次<input name="round" inputmode="numeric" maxlength="3" value="${esc(setup.round)}" placeholder="可空"></label></div>
      <label class="attest"><input type="checkbox" name="demo" id="${demoId}">试用模拟课时 · 12 月 15 日 16:48</label>
      ${button('clock-start',icon('play',23)+' 开始计时','btn solid big-clock')}
      <p class="hint"><span class="real-time">按本机起跑时间登记</span><span class="sample-time">按模拟课时登记</span>，计时期间请保持页面在前台。</p>
      ${inPage?'<p role="alert" id="track-error"></p>':button('clock-manual','补录外部秒表','btn transcribe','pen')}</div>`
  }
  function home(){
    return `<div class="field-deck">
      <form id="track-setup" class="panel">
        <div class="track-face">
          <div class="face-status"><div class="signal">${rescue?'读数待保存':'等待起跑'}</div><small>合成学员</small></div>
          <div class="dial">00<span>.</span>00 <small>秒</small></div>
          <div class="track-scale"></div>
        </div>
        ${rescue?'<p class="warning">冲线读数未写入。请先备份，再重试保存。</p>'+button('clock','检查冲线单','btn'):controls(true)}
      </form>
      <section class="panel recent">${recentHtml()}</section>
    </div>`
  }
  function recentHtml(){
    const h=current().heats?.[0]
    const recent=h?.marks.slice(-4).reverse()||[]
    return `<div class="recent-head"><h2>${icon('flag',20)} 最近冲线</h2>${h?button('clock-heat','打开冲线单 '+icon('right',15),'link','',`data-id="${h.id}"`):'<span>按冲线顺序记录</span>'}</div>
        ${h?`<p class="heat-stamp">${h.revisions?.length?h.id+' · 分组有补正，请逐笔查看冲线单':label(h)}</p>
          <div class="finish-history">${recent.map(m=>`<div class="past-mark"><span>#${String(m.n).padStart(2,'0')}</span>
          <b>${T.score(m).toFixed(2)} <small>秒</small></b>
          ${m.recordId?button('jump',m.recordId+icon('right',14),'link','',`data-id="${m.recordId}"`):m.discard?'已划掉':button('clock-heat',m.bib?'待核号':'待补号','link','',`data-id="${h.id}" data-place="${m.n}"`)}</div>`).join('')}</div>`:
          `<div class="track-empty"><img src="./finish.svg" alt=""><h3>还没有冲线记录</h3><p>每人冲线按一次，结束后再补编号</p></div>`}
        ${rescue?'':`<div class="order-entry"><span>${h?'比对计时旁记和报号单':'试用漏号、重号样例'}</span>${button('duo-open','双单核对','btn mini','review',h?`data-id="${h.id}"`:'')}</div>
          <div class="lane-entry"><svg viewBox="0 0 48 40" width="43" height="36" aria-hidden="true"><path d="M3 5H45M3 35H45" stroke="#829ab3" stroke-dasharray="4 3"/><path d="M3 11C25 11 23 29 45 29" stroke="#ff784a" stroke-width="3" fill="none"/><path d="M3 29C25 29 23 11 45 11" stroke="#519fce" stroke-width="3" fill="none"/><g fill="#163956"><circle cx="4" cy="11" r="3"/><circle cx="4" cy="29" r="3"/><circle cx="44" cy="11" r="3"/><circle cx="44" cy="29" r="3"/></g></svg>
            <span>${h?.orders?.at(-1)?.lane&&window.FinishOrder.active(h)?h.id+' · 已存分道凭据':h?'固定分道 · 查道次':'试用两单同错样例'}<a class="lane-paper" href="./lane-paper.html" target="_blank" rel="noopener">课前打印空卡 ↗</a></span>
            ${button('duo-lanes','分道核验','btn mini','right',h?`data-id="${h.id}"`:'')}</div>`}
        <div class="recent-foot">${h?button('clock-export','导出原始计时','link','export'):'<span>没有现场计时？</span>'}${button('import','导入成绩','btn mini','plus')}</div>`
  }
  function open(message='',focusList=false){
    if(run) return
    selectHeat()
    const sheet=focusList&&get()
    const warning=!saved()?'<p class="warning">浏览器不能保存，离开前请先导出原始计时。</p>':''
    const emergency=rescue?`<p class="warning">本次读数未能写入，只保留在此页面。先导出原始计时或完整备份，再检查存储空间。</p>
      ${button('clock-retry','重试保存本组','btn','reset')}`:''
    openDialog('clock',sheet?'核对冲线顺序':'现场计时',warning+emergency+(message?'<p class="warning">'+esc(message)+'</p>':'')+
      (rescue||sheet?'':controls())+liveInfo(),'',sheet&&!rescue?button('clock-next','再计一组','link','watch'):'',true)
    modal.classList.add('clock-modal')
    if(rescue) modal.querySelectorAll('.finish-list input,[data-do=clock-submit],[data-do=clock-void]').forEach(el=>el.disabled=true)
    if(sheet) modal.classList.add('review-marks')
  }
  function groupDialog(kind){
    const edit=kind==='clock-revise'
    const d=edit?T.context(get()):{date:clockTime().date,...Object.fromEntries(new FormData(modal.open?$('#modal-form'):document.querySelector('#track-setup')))}
    const instructions=edit?
      `<p class="warning">${d.id} · 仅修改尚未转入的分组信息，包括日后恢复的划掉项。读数不变，已转入的记录须在复核页逐条更正。</p>`:
      '<p class="hint">同一起跑的读数抄在一组。只保存冲线单，核对后再转入复核。</p>'
    openDialog(kind,edit?'补正冲线待办':'补录外部秒表',instructions+`
      <div class="form-grid group-fields">
        <label>训练日期<input name="date" type="date" required value="${esc(d.date)}"></label>
        <label>起跑分钟<input name="time" type="time" required value="${esc(d.time)}"></label>
        <label>场地<select name="venue">${options(venues,d.venue)}</select></label>
        <label>项目<select name="event">${options(events,d.event)}</select></label>
        <label>轮次（可空）<input name="round" inputmode="numeric" maxlength="3" value="${esc(d.round)}"></label>
      </div>`+(edit?
        '<label>补正依据<textarea name="reason" maxlength="120" required></textarea></label>':
        '<label>冲线读数（秒）及可选编号<textarea name="times" maxlength="5200" required rows="4" placeholder="7.86 017&#10;8.05&#10;8.05 023"></textarea></label><p class="hint">每行一位，按冲线顺序填写秒数，可空格后加编号。未知编号只填秒数。最多两位小数，最多 200 行。</p>'),
      edit?'保存补正':'保存冲线单','',true)
  }
  function saveGroup(kind,data){
    const next=structuredClone(read())
    const edit=kind==='clock-revise'
    const h=edit?get(next):T.transcribe(next,data)
    if(edit)T.revise(h,data)
    save(next)
    selected=h.id
    render()
    open('',true)
  }
  function start(now,form) {
    if(run||rescue) return
    const data=Object.fromEntries(new FormData(form))
    const demo=!!data.demo
    const settings=T.setup({...data,...(demo?{date:S.DATES.at(-1),time:'16:48'}:clockTime())})
    defaults={venue:settings.venue,event:settings.event}
    run={settings,synthetic:demo,started:now,wall:Date.now(),count:0}
    openDialog('clock','现场计时',`<div class="race">
      <div class="live-face">
        <div class="live-top"><div class="signal">计时中</div><span>${settings.venue} 区 · ${settings.event} 米 · ${S.roundLabel(settings)}</span></div>
        <div class="dial"><output role="timer" aria-live="off" id="running-time">0.00</output> <small>秒</small></div>
        <div class="race-caption">${demo?'合成课时 · ':''}${S.stamp(settings)} 起跑</div>
      </div>
      <div class="split-area">
        <div class="live-top"><b>冲线顺序</b><span id="finish-count">已记 0 人</span></div>
        <div id="frozen" role="status" aria-atomic="true">等待第一位冲线</div>
        <div id="last-marks"></div>
      </div>
      <div class="race-actions">
        ${button('clock-mark',icon('flag',30)+'记一次冲线','btn solid big-clock')}
        <span class="race-note">每人按一次，结束后再补编号<span class="key-note"> · 聚焦冲线按钮后按空格</span></span>
        ${button('clock-stop','结束本组','btn','stop')}
      </div>
    </div>`,'','',true)
    modal.classList.add('clock-modal','running')
    $('[data-do=clock-mark]').focus({preventScroll:true})
    const update=()=>{
      if(!run) return
      const elapsed=performance.now()-run.started
      if(elapsed>600000) return stop('计时达到上限。请核对已记冲线，未记部分用外部秒表补录。')
      $('#running-time').value=(elapsed/1000).toFixed(2)
      frame=requestAnimationFrame(update)
    }
    update()
  }
  function record(now) {
    if(!run) return
    const elapsed=now-run.started
    if(Math.abs(elapsed-(Date.now()-run.wall))>1500) return stop('时钟出现异常，已停止。请核对已记冲线。')
    const source=current()
    // Only copy the active heat on the finish path.
    const next={...source,heats:[...(source.heats||[])]}
    if(!run.count){
      selected=T.begin(next,run.settings,run.synthetic).id
    } else {
      const h=get(next)
      next.heats[0]={...h,marks:[...h.marks]}
    }
    const h=get(next)
    const m=T.mark(h,elapsed)
    try { save(next) } catch(e) {
      rescue=next
      return stop(e.message)
    }
    run.count=h.marks.length
    $('#error').textContent=''
    $('#finish-count').textContent='已记 '+m.n+' 人'
    const number=k=>'#'+String(k.n).padStart(2,'0')
    $('#frozen').innerHTML=`<div class="split"><span>${number(m)}</span> 最近冲线 <b>${T.score(m).toFixed(2)}</b> 秒</div>`
    $('#last-marks').innerHTML=h.marks.slice(-4,-1).reverse().map(k=>`<span>${number(k)} <b>${T.score(k).toFixed(2)}</b> 秒</span>`).join('')
  }
  function stop(message=''){
    if(!run) return
    cancelAnimationFrame(frame)
    const n=run.count
    run=null
    render()
    open(message||(!n?'本组未记录冲线，没有新增成绩。':''),!!n)
  }
  function activate(action,id,b) {
    const now=touch?.target===b&&performance.now()-touch.at<1000?touch.at:performance.now()
    touch=null
    if(action==='clock'){
      if(!get()?.marks.some(T.open)) selected=T.pending(current())[0]?.h.id||selected
      return open('',!!count())
    }
    if(action==='clock-next') return open()
    if(action==='clock-retry'&&rescue){
      save(rescue)
      rescue=null
      render()
      open('',true)
      return
    }
    if(action==='clock-heat'){
      selected=id
      open('',true)
      const place=b.dataset.place
      if(place) $('[data-mark="'+place+'"]')?.focus()
      return
    }
    if(action==='clock-manual'||action==='clock-revise')return groupDialog(action)
    if(action==='clock-start'){
      const error=b.form.querySelector('#track-error')
      if(!error) return start(now,b.form)
      try { start(now,b.form) }
      catch(err) { error.textContent=err.message; b.form.elements.round.focus() }
      return
    }
    if(action==='clock-mark') return record(now)
    if(action==='clock-stop') return stop()
    if(action==='clock-export') return download('冲线单.csv',T.report(current()))
    if(action==='clock-jump'){modal.close();showRecord(id);return}
    if(action==='clock-void'){
      const m=get().marks[Number(id)-1]
      const hint=m.discard?'恢复':'划掉'
      openDialog('clock-reason',hint+'冲线 #'+m.n,`<p>${get().id} · ${T.score(m).toFixed(2)} 秒。保留原始顺序及操作原因。</p>
        <input type="hidden" name="mark" value="${m.n}"><label>原因<textarea required name="reason" maxlength="120"></textarea></label>`,hint)
    }
    if(action==='clock-submit'){
      const next=structuredClone(read())
      const rows=T.submit(next,selected)
      save(next)
      modal.close()
      showRecord(rows[0].id)
      notify('已转入待复核 '+rows.length+' 条，冲线单待办 '+count()+' 条')
    }
  }
  function reason(data){
    const next=structuredClone(read())
    T.discard(get(next),Number(data.mark),data.reason)
    save(next);render();open('',true)
  }
  document.addEventListener('pointerdown',e=>{
    const target=e.target.closest('[data-do="clock-start"],[data-do="clock-mark"]')
    touch=target?{target,at:performance.now()}:null
  })
  document.addEventListener('pointercancel',()=>{touch=null})
  document.addEventListener('keydown',e=>{
    touch=null
    if(e.repeat&&(e.key==='Enter'||e.key===' ')&&e.target.closest('[data-do^="clock-"]')) e.preventDefault()
  })
  document.addEventListener('submit',e=>{
    if(e.target.id==='track-setup') e.preventDefault()
  })
  modal.addEventListener('change',e=>{
    if(e.target.id==='choose-heat'){selected=e.target.value;open('',true)}
  })
  modal.addEventListener('input',e=>{
    const n=e.target.dataset.mark
    if(!n) return
    const next=structuredClone(read())
    try {
      const h=get(next)
      T.edit(h,Number(n),e.target.value)
      save(next)
      $('[data-info="'+n+'"]').textContent=candidate(h,h.marks[n-1])
      const recent=document.querySelector('.recent')
      if(recent&&h.id===next.heats[0].id) recent.innerHTML=recentHtml()
      $('#error').textContent=''
    } catch(err) {
      e.target.value=get().marks[n-1].bib
      fail(err.message)
    }
  })
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&run) stop('页面离开前台，已停止计时。只保留按过的冲线，请核对后补录。')
  })
  modal.addEventListener('cancel',e=>{
    if(run){e.preventDefault();stop('已中止本组。只保留按过的冲线。')}
  })
  return {activate,home,reason,count,stop,current,saveGroup,running:()=>!!run,hasRecovery:()=>!!rescue}
}
