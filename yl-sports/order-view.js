'use strict'
window.createOrderView=function({read,save,openDialog,button,options,esc,modal,download,render,localTime,showRecord}){
  const S=window.Sports,O=window.FinishOrder,T=window.Timing
  const $=selector=>modal.querySelector(selector)
  const fmt=h=>h.id+' · '+S.stamp(h)+' · '+h.venue+' 区 '+h.event+' 米 · '+S.roundLabel(h)
  const asFiled=(h,o)=>fmt(T.atVersion(h,o.version))
  const idTag=k=>'#'+k
  const list=ns=>ns.map(idTag).join('、')
  const group=(state,id)=>state.heats?.find(h=>h.id===id)
  let heat,demo,lanes
  const cardText=lane=>lane?'起跑表 '+lane.grid+' · 终点道次 '+lane.finish:''
  function history(h){
    if(!h.orders?.length) return ''
    return `<details class="duo-history"><summary>核对历史 · ${h.orders.length} 版</summary>
      ${h.orders.map((item,i)=>`<div><b>V${i+1}　${O.modes[item.mode]} · ${localTime(item.when)}</b>
        <p>${asFiled(h,item)}${item.voids.length?' · 划掉 '+list(item.voids):''}</p>
        <p>A　${item.a.join(' ')}</p><p>B　${item.b.join(' ')}</p>
        ${item.lane?`<p>${esc(cardText(item.lane))}</p>`:''}
        <p>${esc(item.note)}${item.sent.length?' · 转入 '+list(item.sent):''}</p></div>`).reverse().join('')}</details>`
  }
  function open(id,message='',useLanes=false,draft=null){
    const state=read()
    const groups=state.heats||[]
    demo=id==='track'?'track':id==='sample'||!groups.length?'sample':''
    const drill=demo==='track'
    heat=demo?(drill?window.LaneCheck:O).demo({heats:[...groups]}):group(state,id||groups[0].id)
    if(!heat) throw Error('原组不存在，请重新选择')
    const last=heat.orders?.at(-1)
    lanes=!!(drill||useLanes||last?.lane&&O.active(heat))
    const stale=lanes&&last&&last.version!==(heat.revisions?.length||0)
    const a=draft?.first??(stale?O.original(heat):last?last.a.join(' '):drill?'017 026 031 028':demo?'017 031 023 026 028':O.original(heat))
    const b=draft?.second??(stale?'':last?last.b.join(' '):drill?'017 026 031 028':demo?'017 023 026 026 028':'')
    const card=drill?{grid:'1=031 2=028 3=017 4=026',finish:'3 1 4 2'}:last?.version===(heat.revisions?.length||0)&&O.active(heat)?last.lane:null
    const choices=[...groups.map(h=>[h.id,fmt(T.context(h))]),['track','合成演练 · 两单同错'],['sample','试用合成样例 · 漏号与重号']]
    const extra=(lanes?button('duo-more','其他处理','btn'):'')+button('duo-file','保存交接','btn')+button('duo-send','转入复核','btn solid')
    openDialog('duo',lanes?'分道核验':'双单核对',`
      <div class="duo-top">
        <select id="duo-group" aria-label="选择核对组">${options(choices,demo||heat.id)}</select>
        ${lanes?button('duo-reset',drill?'复位演练':'新演练','link','reset'):button('duo-addlane','加验道次','link','bib')}
        ${button('duo-csv','导出对照','link','export')}
      </div>
      ${message?`<p class="duo-done" role="status">${esc(message)}</p>`:''}
      <p class="duo-context">${demo?'合成演练 · 保存或转入才新建 ':heat.synthetic?'合成课时 · ':(heat.source||'现场秒表')+' · '}${fmt(T.context(heat))}
        ${last?'<br>V'+heat.orders.length+' '+O.modes[last.mode]+' · '+esc(last.note):''}
        ${last&&last.version!==(heat.revisions?.length||0)?'<br>分组已补正，请重新确认待转轮次。已转记录沿用原分组。':''}</p>
      <div class="duo-body"><div class="duo-fields"><div class="duo-input">
        <label><b>A</b> 计时旁记 · 原序号 ${heat.marks.length} 位
          <textarea id="duo-a" rows="2" spellcheck="false" placeholder="每笔一个号码，未知写 ?">${esc(a)}</textarea></label>
        <label><b>B</b> 终点报号 · 独立顺序
          <textarea id="duo-b" rows="2" spellcheck="false" placeholder="按另一份纸单原样输入，保留重号">${esc(b)}</textarea></label>
      </div>
      ${lanes?`<div class="lane-fields">
        <label><b>起跑</b> 分道表 · 道次=编号
          <textarea id="lane-grid" rows="2" spellcheck="false" placeholder="1=031 2=028 3=017 4=026">${esc(card?.grid||'')}</textarea></label>
        <label><b>终点</b> 按原始按次记道次
          <input id="lane-finish" spellcheck="false" placeholder="如 3 1 ? 2" value="${esc(card?.finish||'')}"></label>
        <p>仅限全程固定分道。终点员独立记录，每次按表一位，看不清或划掉填 ?。漏按后无法定位的后续位都填 ?。</p>
        ${button('duo-blank','下载空白终点卡','link','export')}
        </div>`:'<p class="hint">号码用空格、逗号或换行分隔。A 与按表逐位对应，不清楚或划掉请填 ?。B 照原单录入，不要从 A 抄写。</p>'}
      </div><div id="duo-result"></div></div>
      <label class="duo-note">凭据来源或处理原因
        <input id="duo-note" value="${esc(draft?.note||'')}" placeholder="${lanes?'如 起跑卡 1 和终点道次卡 1，勿填姓名':'如 1 轮计时旁记与终点报号卡，勿填姓名'}" maxlength="120" autocomplete="off"></label>
      <label class="attest duo-check"><input type="checkbox" id="duo-check">${lanes?'已核实同组同轮、全程分道，终点道次独立记录并对应按次':'已核实两份独立记录为同组同轮，仅转到待复核'}</label>
      ${history(heat)}
      ${O.active(heat)?`<details class="duo-history"><summary>无法继续双单核对</summary>
        <p>核实原单后填写原因并勾选。退回后可在冲线单逐笔补号，保留历史及已转记录，未保存的输入会丢弃。</p>
        ${button('duo-release','退回手工核对','btn mini')}</details>`:''}
    `,'',extra,true)
    modal.classList.add('duo-modal')
    if(lanes) modal.classList.add('lane-mode')
    $('.modal-actions [data-do=close]').textContent='关闭'
    update()
  }
  function readInputs(){
    const lane=lanes?{grid:$('#lane-grid').value,finish:$('#lane-finish').value}:undefined
    return {first:$('#duo-a').value,second:$('#duo-b').value,note:$('#duo-note').value,checked:$('#duo-check').checked,lane,laneVersion:heat.revisions?.length||0}
  }
  function preview(){
    const {first,second,lane}=readInputs()
    return O.inspect(read(),heat,first,second,lane)
  }
  function rowHtml(r){
    const to=r.j?'B #'+r.j:r.possible.length?'多解':'—'
    const cls=r.issue?'hold':r.recordId?'sent':'pass'
    const msg=r.recordId?button('duo-jump',r.recordId+' ↗','link','',`data-id="${r.recordId}"`):r.issue?(r.open?'留核':'划掉'):'可转'
    return `<div class="duo-row ${cls}">
      <span>#${r.n}</span><b>${r.score}<small> 秒</small></b>
      <span>${r.x}</span><span>${to}</span><strong>${msg}</strong>
      <small>${r.issue?esc(r.issue):r.recordId?'已转入 · 原读数保留':r.candidate==='待确认'?'顺序一致 · 学员仍需确认':'顺序一致 · 学员'+r.candidate+'，需人工核实'}</small></div>`
  }
  function pairAction(v){
    const sheet=heat.orders?.at(-1)
    if(!sheet?.lane||cardText(v.lane)!==cardText(sheet.lane)||v.a.join()!==sheet.a.join()||v.b.join()!==sheet.b.join()) return ''
    const pair=S.pairPreview(read(),heat.id)
    if(!pair.length) return ''
    return `<div class="lane-repair"><b>已转号码互换 · V${heat.orders.length} 更正预览</b>
      ${pair.map(({row,n,bib})=>`<p>#${n}　${row.id}　${row.score.toFixed(2)} 秒　${row.bib} → <strong>${bib}</strong></p>`).join('')}
      <label><input id="pair-note" placeholder="写明更正依据，勿填姓名" aria-label="成对更正依据" maxlength="80"></label>
      <label class="attest"><input id="pair-check" type="checkbox">已核实两笔与独立道次卡。只改编号，读数不动，仍待复核</label>
      ${button('duo-repair','确认成对更正','btn solid','pen')}</div>`
  }
  function laneBoard(v){
    const issues=v.rows.filter(r=>r.issue&&(r.open||r.recordId))
    const sentIssues=issues.filter(r=>r.recordId)
    const repair=pairAction(v)
    const sent=v.rows.filter(r=>r.recordId).length
    const listRows=v.rows.map(r=>{
      const color=r.issue?'problem':'agree'
      const b=r.j?'B #'+r.j:r.possible.length?'B 多解':'B 缺位'
      const action=r.recordId?button('duo-jump',r.recordId+' ↗','link','',`data-id="${r.recordId}"`):r.issue?r.open?'留核':'划掉':'可转'
      return `<div class="track-pair ${color}">
        <span><small>#${r.n}</small> <b>${r.score}</b></span>
        <span><b>${r.x}</b><small>${b}</small></span>
        <span><b>${r.track.bib}</b><small>${r.track.lane==='?'?'道次未知':r.track.lane+' 道'}</small></span>
        <strong>${action}</strong></div>`
    }).join('')
    // Link a bib only to a unique observation. A crossed line is a warning,
    // never a suggestion to reassign the time at its other end.
    const strands=v.rows.map((r,i)=>{
      if(r.x==='?'||r.dualIssue||v.rows.length>12) return ''
      const hits=v.rows.filter(t=>t.track.bib===r.x&&(t.open||t.recordId))
      if(hits.length!==1) return ''
      const y=i*50+25,z=(hits[0].n-1)*50+25
      return `<path class="${y!==z?'cross':r.issue?'ambiguous':'same'}" d="M 0 ${y} C 50 ${y},50 ${z},100 ${z}" pathLength="1"/>`
    }).join('')
    const extra=v.segments.filter(g=>!g.a.length).map(g=>`<p>${esc(g.source)} · ${esc(g.reason)}</p>`).join('')
    const reasons=issues.map(r=>`<p><b>#${r.n}</b>　${esc(r.issue)}${r.recordId?' · 请打开 '+r.recordId+' 复查':''}</p>`).join('')
    return `<section class="lane-board">
      <div class="lane-score" role="status">
        ${sentIssues.length?`<div>已转 <b>${sent}</b></div><div>可新转 <b>${v.ready.length}</b></div><div>需查共 <b>${issues.length}</b></div>`:
        `<div>只看双单 <b>${v.dualReady.length}</b></div><span>→</span>
        <div>分道后可转 <b>${v.ready.length}</b></div><div>待核 <b>${v.held.length}</b></div>`}
      </div>
      <div class="track-pair lane-head"><span>按次 / 秒</span><span>旁记 A</span><span>道次对应</span><span>处理</span></div>
      <div class="lane-scroll"><div class="lane-pairs">${listRows}
      ${strands?`<svg viewBox="0 0 100 ${v.rows.length*50}" preserveAspectRatio="none" aria-hidden="true">${strands}</svg>`:''}</div></div>
      <div class="lane-why ${issues.length||extra?'attention':''}">
        <strong>${sentIssues.length?'已转记录出现矛盾，保存交接后暂停新关联。已关联需查明后撤回':issues.length?'查 '+list(issues.map(r=>r.n))+'，不要交换读数':extra?'另有报号需查':v.ready.length?'凭据相符，核实后转入人工复核':'已处理，点记录号继续复核'}</strong>
        ${reasons}${extra}
      </div>
      ${repair}
      <p class="lane-key">${sentIssues.length?'已转需查 '+sentIssues.length+' 笔，未转待核 '+v.held.length+' 笔。':'只比较未转的按次。'}${strands?'同号连线交叉表示位置不同。':''}${repair?'更正后点记录号逐条复核。':sentIssues.length?'两笔已转号互换时，先撤回原决定，再将核实后的 A、B 与道次保存交接，核对成对更正预览。':'道次只拦截疑点，已填号请回冲线单核实。'}</p>
      <details class="duo-how"><summary>展开双单依据与课表候选</summary><div class="duo-table">${v.rows.map(rowHtml).join('')}</div></details>
    </section>`
  }
  function update(){
    const send=$('[data-do=duo-send]')
    const file=$('[data-do=duo-file]')
    const csv=$('[data-do=duo-csv]')
    $('#duo-check').checked=false
    modal.classList.remove('pair-only')
    $('#error').textContent=''
    let v
    try { v=preview() } catch(err){
      $('#duo-result').innerHTML='<p class="warning" role="status">'+esc(err.message)+'</p>'
      send.disabled=file.disabled=csv.disabled=true
      send.textContent='转入复核'
      return
    }
    file.disabled=csv.disabled=false
    send.disabled=!v.ready.length
    send.textContent='转入复核 · '+v.ready.length
    if(lanes){
      $('#duo-result').innerHTML=laneBoard(v)
      if($('.lane-repair')&&!v.rows.some(r=>r.open)) modal.classList.add('pair-only')
      return
    }
    $('#duo-result').innerHTML=`
      <div class="duo-count" role="status">
        <span>可转复核 <b>${v.ready.length}</b></span>
        <span>计时待核 <b>${v.held.length}</b></span>
        <span>需查区段 <b>${v.segments.length}</b></span>
      </div>
      <div class="duo-gaps">${v.segments.map(seg=>`<div><b>${seg.label}</b><span>${esc(seg.reason)}<br>${esc(seg.source)}</span></div>`).join('')||'<p>两单逐位一致。两边同时记错仍无法识别，请核实原单独立，再按课表复核学员。</p>'}</div>
      <div class="duo-row duo-head"><span>按次</span><span>读数</span><span>旁记 A</span><span>报号 B</span><span>处理</span></div>
      <div class="duo-table">${v.rows.map(rowHtml).join('')}</div>
      <details class="duo-how"><summary>为什么留核 · A ${v.a.length} 位 / B ${v.b.length} 位</summary>
        <p>按原顺序最多能对上 ${v.length} 对，其中 ${v.fixed.length} 对在所有最长排法中位置一致。只取双方不重号且无原单冲突的位置。? 不猜号，只有报号不补秒数。重号、漏报或漏按需查纸单。</p>
        <p>候选只看课时、场地和编号。转入不会计入趋势。</p></details>`
  }
  function report(){
    const v=preview(),{note}=readInputs()
    const lines=[['组别','类别','A 原序号','原始秒数','原填号','旁记 A','B 可能位','处理','说明','记录号']]
    const add=(...values)=>lines.push([fmt(T.context(heat)),...values,''])
    const last=heat.orders?.at(-1)
    const saved=last&&v.a.join()===last.a.join()&&v.b.join()===last.b.join()&&v.voids.join()===last.voids.join()&&last.version===(heat.revisions?.length||0)&&cardText(last.lane)===cardText(v.lane)
    const label=(heat.synthetic?'合成 · ':'')+(saved?'V'+heat.orders.length+' 对照':'未保存预览')
    const recheck=v.rows.filter(r=>r.recordId&&r.issue).map(r=>r.n)
    add(label,'','','','A '+v.a.join(' '),'B '+v.b.join(' '),'待核 '+(list(v.held)||'无')+(recheck.length?' · 已转需查 '+list(recheck):''),note||(saved?last.note:''))
    if(v.lane) add('分道核验','','','','起跑 '+v.lane.grid,'终点 '+v.lane.finish,'仅双单可转 '+v.dualReady.length,'分道后可转 '+v.ready.length)
    for(const r of v.rows){
      const m=heat.marks[r.n-1]
      const current=r.recordId&&read().records.find(row=>row.id===r.recordId)
      lines.push([fmt(T.context(heat,m)),'冲线',r.n,r.score,m.bib,r.x,list(r.possible),r.recordId?r.issue?'已转需查':'已转复核':!r.open?'已划掉':r.issue?'留核':'可转复核',(r.track?r.track.source+' · ':'')+(current?'当前 '+current.bib+' · ':'')+(r.issue||r.candidate),r.recordId||''])
    }
    for(const seg of v.segments) add('查原单',list(seg.a),'','','',seg.b.map(i=>'#'+i+' '+v.b[i-1]).join(' '),seg.label,seg.reason)
    for(const [i,o] of (heat.orders||[]).entries()) lines.push([asFiled(heat,o),'V'+(i+1)+' '+localTime(o.when),list(o.sent),'','','A '+o.a.join(' '),'B '+o.b.join(' '),O.modes[o.mode],o.note+(o.voids.length?' · 划掉 '+list(o.voids):'')+(o.lane?' · '+cardText(o.lane):''),''])
    download((lanes?'分道核验-':'双单核对-')+heat.id+'.csv',S.toCSV(lines))
  }
  function activate(action,id){
    if(action==='duo-open') return open(id)
    if(action==='duo-lanes') return open(id||'track','',true)
    if(action==='duo-addlane') return open(demo||heat.id,'',true,readInputs())
    if(action==='duo-reset') return open('track')
    if(action==='duo-more'){
      modal.classList.remove('pair-only')
      $('#duo-note').focus()
      return
    }
    if(action==='duo-repair'){
      const next=structuredClone(read())
      S.correctPair(next,heat.id,{reason:$('#pair-note').value,checked:$('#pair-check').checked,version:heat.orders.length})
      save(next)
      render()
      return open(heat.id,'两笔编号已一并更正，原始读数与转入凭据保留。请点记录号逐笔复核学员。')
    }
    if(action==='duo-blank'){
      const label=(heat.synthetic?'合成 · ':'')+fmt(T.context(heat))
      return download('空白终点卡-'+heat.id+'.csv',S.toCSV([['组别','原按次','独立观察道次','未看清填 ?，不要推断号码'],...heat.marks.map(m=>[label,m.n,'',''])]))
    }
    if(action==='duo-csv') return report()
    if(action==='duo-jump'){modal.close();return showRecord(id)}
    const mode=action.slice(4)
    const next=structuredClone(read())
    const h=demo?(demo==='track'?window.LaneCheck:O).demo(next):group(next,heat.id)
    const inputs=readInputs()
    if(!inputs.note.trim()) $('#duo-note').focus()
    else if(mode!=='file'&&!inputs.checked) $('#duo-check').focus()
    const entry=O.commit(next,h.id,{...inputs,mode})
    save(next)
    render()
    open(h.id,mode==='send'?'已转入 '+entry.sent.length+' 笔待复核，尚未关联学员。':mode==='release'?'已退回手工。请回冲线单逐笔核实。':'已保存双单，下一岗可从交接单查组号。')
  }
  modal.addEventListener('input',e=>{
    if(!modal.classList.contains('duo-modal')) return
    if(e.target.matches('#pair-note,#pair-check,#duo-note,#duo-check')) $('#error').textContent=''
    if(e.target.matches('#duo-a,#duo-b,#lane-grid,#lane-finish')){
      $('.duo-done')?.remove()
      update()
    }
  })
  modal.addEventListener('change',e=>{
    if(e.target.id==='duo-group') open(e.target.value,'',lanes&&e.target.value!=='sample')
  })
  return {activate}
}
