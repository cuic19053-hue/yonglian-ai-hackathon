'use strict'
window.MusterView=(function(M){
  const h=YL.escape
  const icon=kind=>'<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+({
    tick:'M4 12l5 5L20 6',arrow:'M5 12h14m-6-6 6 6-6 6',add:'M5 12h14M12 5v14',undo:'M8 4 3 9l5 5M4 9h11a5 5 0 0 1 0 10h-4',
    people:'M14 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M11.5 6.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M15 9l2 2 5-5'
  })[kind]+'"/></svg>'
  const button=(key,text,css='',disabled=false)=>'<button type="button" data-roll="'+key+'" class="'+css+'" '+(disabled?'disabled':'')+'>'+text+'</button>'
  const otherPending=(d,point)=>M.totals(d).pending.filter(x=>x.stop.key!==point.key)
  function entry(d,day){
    const ok=M.ready(d)
    const point=ok&&M.station(d,day)
    const s=ok&&M.status(d,point)
    const expired=ok&&d.muster&&!M.active(d)
    const other=ok&&otherPending(d,point).length
    const line=ok?(expired?'已换版 · 重新点名':point.at+' '+point.label+' · '+s.title):'确认材料后按站清点'
    return `<button type="button" class="muster-entry" data-action="muster" ${ok?'':'disabled'}>
      ${icon('people')}<b>转场点名</b><span>${h(line)}${other?'<em>另 '+other+' 站未核完</em>':''}</span>
      ${ok?' <strong>'+s.present.length+' / '+d.roster.length+'</strong>'+icon('arrow'):''}</button>`
  }
  function refresh(d,day){
    const button=document.querySelector('#work .muster-entry')
    if(button){
      const restore=button===document.activeElement
      button.outerHTML=entry(d,day)
      if(restore)document.querySelector('#work .muster-entry')?.focus({preventScroll:true})
    }
  }
  function handoff(d,paused,stopped,add){
    if(!d.muster)return
    const tag=d.id+' · '+d.muster.edition
    if(paused||!M.ready(d)||!M.active(d)){
      add('第11行 · 点名',tag,'原版记录暂停，不可作为现版人数。','核对最新名单与版号，每站重新清点。',1)
      return
    }
    const {rows}=M.totals(d)
    for(const s of rows){
      const point=s.stop
      const note=point.date+' '+point.at+' '+point.place+' · '+s.title+'。逐人 '+s.present.length+'/'+d.roster.length+
        '，待点儿童 '+s.children+'，独立复点 '+(s.count??'未填')+'，排除重复 '+s.excluded+' 次。'
      add('第11行 · 点名',tag,note,(stopped?'用车待核，暂停发放。':'')+
        (s.checked?'仅本站人员已核，下一站重数。':'领队打开转场点名核对代号，计调复核差异。')+'不代表放行。',stopped||!s.checked?1:3)
    }
  }
  // 车身与窗灯是手绘的进度图，按比例点亮，不分配座位。
  function bus(count,total){
    return `<svg class="muster-bus" viewBox="0 0 176 72" fill="none" aria-hidden="true">
      <path d="M1 56H175M12 65H57M103 65H154" stroke="#70ae9d" stroke-linecap="round"/>
      <path d="M8 53V17Q8 9 17 9H143Q154 9 159 22L166 42V53Q166 56 160 56H13Q8 56 8 53" fill="#f5f0d4"/>
      <path d="M9 35H126V53H9Z" fill="#c4e1cd"/><path d="M9 43Q45 34 77 43T128 43" stroke="#218371" stroke-width="4"/>
      <path d="M144 14H147Q154 14 157 25L160 34H144ZM128 15H140V53H128Z" fill="#164d48"/>
      ${Array.from({length:8},(_,i)=>`<rect x="${14+i*14}" y="15" width="11" height="16" rx="2" fill="${Math.floor(8*count/total)>i?'#f9bd51':'#245950'}"/>`).join('')}
      <path d="M162 42H155V47H166" stroke="#f5b341" stroke-width="3"/>
      ${[35,112,149].map(x=>`<circle cx="${x}" cy="55" r="9" fill="#0b3532"/><circle cx="${x}" cy="55" r="4" fill="#a5c2b6"/>`).join('')}
    </svg>`
  }
  function open(d,day,{pop,modal,write,stored,blocked,selected}){
    const stops=M.stops(d),stamp=M.edition(d)
    let stop=M.station(d,day),mode='list',filter=false,ask='',notice='',dirty=false
    let order=null
    const previous=d.versions.findLast(v=>v.m&&v.m<d.mRev)
    pop('转场点名 · 领队专用','<div id="rollRoot"></div>','',null,true)
    modal.classList.add('muster-window')
    const root=modal.querySelector('#rollRoot')
    // 到期可能发生在滚动清点途中，停发提示要留在可视区。
    const hold=document.createElement('div')
    hold.id='rollSignal'
    hold.setAttribute('role','alert')
    modal.querySelector('.head').after(hold)
    const find=s=>root.querySelector(s)
    const at=i=>stops[i]
    const id=()=>stops.indexOf(stop)
    stop=stops.find(x=>x.key===stop.key)
    const target=()=>({key:stop.key,edition:stamp})
    const codes=idx=>idx.slice(0,4).map(i=>h(d.roster[i].contact)).join('、')+(idx.length>4?' 等 '+idx.length+' 人':'')
    function signal(){
      const issue=blocked()
      hold.hidden=!issue
      const warning=issue?'用车待核 · 暂停发放，仅作人员清点。请计调复核。':''
      if(hold.textContent!==warning)hold.textContent=warning
      if(find('#rollVersion'))preview()
    }
    root.addEventListener('coachchange',signal)
    function draw(focus,before){
      const s=M.status(d,stop),n=d.roster.length,used=s.present.length
      const prior=id()>0?M.status(d,at(id()-1)):null
      const others=otherPending(d,stop),first=others[0]?.stop
      const last=prior?.present.filter(i=>s.missing.includes(i))||[]
      const missing=s.missing.length
      const visible=filter?s.missing:order||d.roster.map((_,i)=>i)
      const issue=s.gap!==null&&s.gap!==0
      const delta=issue?'复点比逐人'+(s.gap>0?'多 ':'少 ')+Math.abs(s.gap)+' 人':s.count===null?'请再独立数一次人数':'两次数量相同'
      const tag=s.checked?'已复点':!s.time?'尚未开始':missing?'待点 '+missing+' 人':s.title
      const demoHere=d.muster&&!M.active(d)
      const description=missing?'待点 '+missing+' 人'+(s.children?'，含儿童 '+s.children+' 人':'')+(missing<n?' · '+codes(s.missing):''):
        s.checked?'仅本站人数已人工确认':issue?delta+'，请重新核对':s.canConfirm?'两次相符，请领队确认':'名单已点完，仍须独立复点'
      const locked=d.settled
      const top=modal.querySelector('.modalbody').scrollTop
      root.innerHTML=`<div class="roll-meta"><span>${h(d.id)} · ${h(stamp)}</span><span>${locked?'已结算 · 只读':'模拟团 · 本机记录'}</span></div>
      <div class="roll-shell">
        <section class="roll-left" aria-label="本站核对">
          <div class="roll-ticket">
            <div class="roll-stamp">${stop.date}　${stop.at} ${stop.label}${stop.date!==Field.dateNow()?' · 非当天':''}</div>
            <h3>${h(stop.place)}</h3>
            <div class="roll-total"><div><span>逐人已点 / 应到</span><div><b id="rollNumber">${used}</b> / ${n}</div></div>${bus(used,n)}</div>
            <div class="roll-dots" aria-hidden="true">${d.roster.map((_,i)=>'<i class="'+(s.present.includes(i)?'lit':'')+'"></i>').join('')}</div>
            <div class="roll-tail"><span>计划用车 · ${h(stop.car)}</span><b>${tag}</b></div>
          </div>
          <div class="roll-verdict ${s.checked?'done':''}" role="status">
            <b>${description}</b>
            ${last.length?'<div>上一站已点、本站待核 '+last.length+' 人</div>':''}
            ${demoHere?'<div>旧版 '+h(d.muster.edition)+' 已隔离，须重新清点。</div>':''}
            ${s.excluded?'<div>累计排除 '+s.excluded+' 次重复报到</div>':''}
          </div>
          <div class="roll-safety">人员核对不代表放行，车辆另核。</div>
          <div class="roll-review">
            <label for="rollCount">独立复点人数</label>
            <div><input id="rollCount" autocomplete="off" inputmode="numeric" placeholder="手填" value="${s.count??''}" ${locked||mode==='batch'||ask?'disabled':''}>${button('count','记录人数','outline',locked||mode==='batch'||!!ask)}</div>
            <small class="${issue?'roll-gap':''}" id="rollGap" role="status">${delta}${issue?'，请重新核对':''}</small>
            ${button('confirm',s.checked?'本站已人工复点':s.canConfirm?'确认本站人数':'核齐两次后确认','primary full',locked||!s.canConfirm||s.checked||mode==='batch'||!!ask)}
          </div>
        </section>
        <section class="roll-right" aria-label="点名工作区">
          <div class="roll-stations"><label for="rollStop">本站</label>
            <select id="rollStop">${stops.map((v,i)=>{
              const a=M.status(d,v)
              return `<option value="${i}" ${v===stop?'selected':''}>${v.date.slice(5)}　${v.at} ${h(v.place)} · ${a.checked?'已核':a.time&&a.present.length===n?a.title:a.present.length+'/'+n}</option>`
            }).join('')}</select>
            ${button('next','下一站 '+icon('arrow'),'link',id()===stops.length-1)}
          </div>
          ${first?button('pending','另 '+others.length+' 站未核完　查看 '+first.date.slice(5)+' '+first.at+' · '+h(others[0].title)+icon('arrow'),'roll-pending'):''}
          <div class="roll-tabs">
            ${button('list','逐人点名',mode==='list'?'on':'')}
            ${button('batch','录入代号',mode==='batch'?'on':'',locked)}
            ${button('demo','试填重复样例','roll-demo',locked||n<2||used>0)}
          </div>
          <div id="rollFeedback" role="status">${h(notice)}</div>
          ${ask?'':mode==='batch'?`<div class="roll-import">
            <div class="roll-selection"><label for="rollVersion">现场纸张完整版本</label>${previous?button('previous','试填上版','link'):''}</div>
            <input id="rollVersion" autocomplete="off" placeholder="按纸面填写批次-Q版-M版" maxlength="40">
            <label for="rollCodes">本站报到代号 · 一行一人</label>
            <textarea id="rollCodes" rows="5" placeholder="只填本站模拟代号，每批最多 120 行、3600 字"></textarea>
            <div id="rollPreview" aria-live="polite"></div>
            <div class="roll-buttons">${button('discard','取消录入','outline')}${button('apply','记入本站','primary',true)}</div>
            <small>请核实站次与人员。未记入的输入关闭后不保留。</small>
          </div>`:`${s.lastBatch?'<div class="roll-last"><b>上批 '+s.lastBatch.lines+' 条 → 新增 '+s.lastBatch.added+' 人</b><span>'+(s.lastBatch.repeated.length?'重复代号　'+codes(s.lastBatch.repeated):'无重复')+'</span></div>':''}
            <div class="roll-selection"><b>${filter?'待点优先核儿童':'本版名单'} · ${visible.length}</b>
            ${button('filter',filter?'显示全部':'只看待点','link')}</div>
            <div class="roll-grid">${visible.map(i=>{
              const r=d.roster[i],done=s.present.includes(i)
              return button('person-'+i,`<span><b>${h(r.contact)}</b><small>${h(r.name)} · ${h(r.kind)}</small></span>
                <span class="roll-person-state">${icon(done?'tick':'add')}${done?'已点':'待点'}</span>`,'roll-person '+(done?'seen':r.kind==='儿童'?'kid':''),locked)
            }).join('')||'<p>没有待点成员。</p>'}</div>`}
          ${ask?`<div class="roll-question"><b>${ask==='clear'?'清空本站的点名和复点记录？':'撤回 '+h(d.roster[+ask].contact)+' 的到场记录？'}</b>
            <p>本站确认会失效，其他站、分房与报价不变。</p>
            <div class="roll-buttons">${button('cancel','保留记录','outline')}${button('yes',ask==='clear'?'仅清空本站':'确认撤回','primary')}</div></div>`:''}
        </section>
      </div>
      <div class="roll-foot">
        <small>${s.time?'本机记录 '+h(new Date(s.time).toLocaleString('zh-CN')):'逐站独立清点 · 未点不等于退团'}</small>
        ${button('clear',icon('undo')+'清空本站','link',locked||!s.time)}
        ${button('file','内部交接 TXT','outline',!s.time)}
      </div>`
      find('#rollGap').dataset.saved=find('#rollGap').textContent
      signal()
      const el=focus&&find('[data-roll="'+focus+'"]')
      if(el&&!el.disabled)el.focus({preventScroll:true})
      modal.querySelector('.modalbody').scrollTop=top
      if(before&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        if(before.present.length!==used){
          find('#rollNumber').animate?.([
            {color:'#ffffff',transform:'translateY(4px)'},
            {color:'#ffce7c',transform:'translateY(0)'}
          ],{duration:360})
          root.querySelectorAll('.roll-dots i').forEach((dot,i)=>{
            if(before.present.includes(i)!==s.present.includes(i))
              dot.animate?.([{transform:'scaleY(1.9)'},{transform:'scaleY(1)'}],{duration:360})
          })
        }else{
          find('.roll-verdict').animate?.([{boxShadow:'0 0 0 2px #bb7834'},{boxShadow:'0 0 0 0 transparent'}],{duration:360})
        }
      }
    }
    function say(msg){
      const el=find('#rollFeedback')
      el.textContent=msg
      el.scrollIntoView({block:'nearest'})
    }
    function preview(){
      const r=M.examine(d,stop,find('#rollVersion').value,find('#rollCodes').value)
      const old=M.correction(d,find('#rollVersion').value)
      find('#rollPreview').innerHTML=`<b>${r.lines} 条输入　·　新增 ${r.add.length} 人　·　重复 ${r.duplicates.length} 次</b>
        ${r.duplicates.length?'<div>同号不重计　'+codes([...new Set(r.duplicates)])+'</div>':''}
        ${r.error?'<div class="roll-gap">'+h(r.error)+'</div>':'<div>记入后待点 '+r.missed.length+' 人　'+codes(r.missed)+'</div>'}
        ${old?'<div class="roll-correction">'+h(old)+'</div>'+button('notice',blocked()?'暂停发放 · 先复核用车':'下载团员换版提示','outline',!!blocked()):''}`
      find('[data-roll=apply]').disabled=!!r.error
    }
    function focusArea(selector){
      const el=find(selector)
      el.focus({preventScroll:true})
      el.scrollIntoView({block:'nearest'})
    }
    function commit(op,msg,focus){
      const before=M.status(d,stop)
      const next=M.record(d,target(),op)
      if(next===d)return say('已经记录，未重复计入。')
      write(next)
      d=next
      ask='';dirty=false;mode='list'
      const after=M.status(d,stop)
      if(op.type==='clear')filter=false
      if(op.type==='batch'||op.type==='clear'||!after.missing.length)filter=false
      if(op.type==='batch')order=after.missing.concat(after.present)
      if(op.type==='clear')order=null
      notice=msg+(before.checked&&!after.checked?' · 本站确认已撤销':'')
      if(before.count!==null&&after.count===null&&op.type!=='clear')notice+=' · 人员有变，请重新数人'
      draw(focus,before)
      if(op.type==='batch'||op.type==='clear'||!after.missing.length&&op.type==='add'){
        modal.querySelector('.modalbody').scrollTop=0
        find('#rollNumber').setAttribute('tabindex','-1')
        find('#rollNumber').focus({preventScroll:true})
      }else if(focus&&!find('[data-roll="'+focus+'"]'))focusArea('[data-roll=filter]')
    }
    function go(i){
      if(!d.settled){
        const next=M.record(d,{key:at(i).key,edition:stamp},{type:'select'})
        write(next)
        d=next
      }
      stop=at(i);order=null;filter=false;ask='';mode='list';notice='本站单独清点，不沿用上站人数。'
      selected(stop.day)
      draw()
      find('#rollStop').focus({preventScroll:true})
      modal.querySelector('.modalbody').scrollTop=0
    }
    function pending(){
      if(dirty){say('请先记录复点人数，或恢复原值后再操作。');focusArea('#rollCount');return true}
      if(mode==='batch'&&(find('#rollVersion').value||find('#rollCodes').value)){say('请先记入或取消本批代号。');return true}
      return false
    }
    root.oninput=e=>{
      if(e.target.id==='rollCount'){
        dirty=e.target.value!==String(M.status(d,stop).count??'')
        find('[data-roll=confirm]').disabled=dirty||!M.status(d,stop).canConfirm||M.status(d,stop).checked
        const gap=find('#rollGap')
        gap.textContent=dirty?'新数尚未记录，请点「记录人数」':gap.dataset.saved
      }else if(['rollVersion','rollCodes'].includes(e.target.id))preview()
    }
    root.onchange=e=>{
      if(e.target.id!=='rollStop')return
      try{
        if(pending()||!stored())e.target.value=id()
        else go(+e.target.value)
      }catch(err){e.target.value=id();say(err.message)}
    }
    root.onkeydown=e=>{
      if(e.key==='Enter'&&e.target.id==='rollCount'){e.preventDefault();find('[data-roll=count]').click()}
    }
    root.onclick=e=>{
      const b=e.target.closest('[data-roll]')
      if(!b||!b.isConnected||b.disabled)return
      const action=b.dataset.roll
      try{
        if(!stored())return say('存档不可用，请关闭后检查本机存档。')
        if(action==='previous'&&previous){
          find('#rollVersion').value=M.edition({...d,qRev:previous.q,mRev:previous.m})
          preview()
          find('#rollPreview').scrollIntoView({block:'nearest'})
          return
        }
        if(action==='notice'){
          const correction=M.correction(d,find('#rollVersion').value)
          if(!correction||blocked()){signal();return say('暂停发放，请核对本版用车与材料。')}
          Out.download(d.id+'-'+stamp+'-团员换版提示.txt',new Blob(['\ufeff'+correction],{type:'text/plain;charset=utf-8'}))
          return say('已生成提示，仅供人工核实。仍需换发通知和行程。')
        }
        if(action==='count'){
          if(mode==='batch')return say('请先完成或取消代号录入。')
          return commit({type:'count',value:find('#rollCount').value},'复点人数已记录','count')
        }
        if(action==='apply')return commit({type:'batch',version:find('#rollVersion').value,lines:find('#rollCodes').value},'已记入有效代号，重复未计入。','list')
        if(action==='discard'){mode='list';notice='本批未记入';draw('batch');return}
        if(pending())return
        if(action==='file'){
          Out.download(d.id+'-'+stamp+'-'+stop.key.replace('/','-')+'-点名内部.txt',
            new Blob(['\ufeff'+M.report(d,stop,blocked(),new Date().toLocaleString('zh-CN'))],{type:'text/plain'}))
          return say('已生成内部交接记录，请核对站次。')
        }
        if(action==='confirm')return commit({type:'confirm'},'本站已确认 · 下一站仍需清点','next')
        if(action==='next')return go(id()+1)
        if(action==='pending'){
          const other=otherPending(d,stop)[0]
          if(other)return go(stops.findIndex(x=>x.key===other.stop.key))
          return
        }
        if(action==='yes')return commit(ask==='clear'?{type:'clear'}:{type:'undo',i:+ask},'已更正本站记录','list')
        notice='';ask=''
        if(action==='demo'||action==='batch'){
          mode='batch'
          draw(action)
          if(action==='demo'){find('#rollVersion').value=stamp;find('#rollCodes').value=M.demo(d)}
          preview()
          focusArea(action==='demo'?'[data-roll=apply]':'#rollVersion')
          return
        }
        if(action==='filter')filter=!filter
        if(action==='list')mode='list'
        if(action==='clear')ask='clear'
        if(action.startsWith('person-')){
          if(e.detail>1)return
          const i=+action.slice(7)
          if(!M.status(d,stop).present.includes(i))return commit({type:'add',i},d.roster[i].contact+' 已点',action)
          ask=String(i)
        }
        draw(ask?'cancel':action)
        if(ask)focusArea('[data-roll=cancel]')
      }catch(err){if(modal.open)say(err.message)}
    }
    draw()
  }
  return {entry,refresh,open,handoff}
})(Muster)
