// 临时在途清单与正式登记分开。弹窗重开沿用本页输入，刷新或更换来源版本后重新核对。
(function(){
'use strict'
const C=window.YL,R=window.Reports,e=R.escape
const drafts=new WeakMap()
const modes=['当前台账','六批演练']
const button=(cmd,text,cls='outline',attr='')=>'<button type="button" class="'+cls+'" data-trip="'+cmd+'" '+attr+'>'+text+'</button>'
const field=(name,label,value='',placeholder='')=>'<label class="field"><span>'+label+'</span><input name="'+name+'" value="'+e(value)+'" maxlength="120" placeholder="'+e(placeholder)+'"></label>'
const options=entries=>entries.map(([k,v])=>'<option value="'+e(k)+'">'+e(v)+'</option>').join('')
const colors={'拟核新证':'green','范围缺口':'red','待核实':'amber','生效前':'blue','独立用证':'gray'}
function work(s,b){
  const src=C.transitSource(s,b)
  return {s,b,src,base:s.day,plan:{effective:s.day,scope:src.scope,no:'',ref:'',rows:[]}}
}
function example(){
  // 独立种子。模拟运单也使用可手动添加的临时记录，不预填任何判断结果。
  const s=C.seed(),b=s.batches['YR-261215-01']
  C.updateDoc(s,b,'主体资质',{...b.docs.find(x=>x.type==='主体资质'),scope:'上海青、番茄',actor:'合成经办'})
  const w=work(s,b)
  w.base='2026-12-18'
  w.plan={effective:w.base,scope:'上海青',no:'ZZ-NEXT',ref:'模拟运单 YD-06 / 换证函 H-18',
    rows:[['veg','17'],['veg','18'],['veg','20'],['tom','19'],['veg',''],['tom','20','独立用证']]
      .map(([sku,date,use],i)=>({id:'ZT-0'+(i+1),temporary:true,sku,channel:C.channels[0],use:use||'拟用原证',eta:date?'2026-12-'+date:''}))}
  return w
}
function open(state,batch,modal,receive){
  let current
  try{current=work(state,batch)}catch(err){modal('无法预演',e(err.message));return}
  if(!drafts.has(state))drafts.set(state,new Map())
  const map=drafts.get(state),key=batch.id
  let session=map.get(key)
  if(!session||session.current.base!==state.day||JSON.stringify(current.src)!==JSON.stringify(session.current.src)){
    session={current,mode:0}
    map.set(key,session)
  }
  function draw(){
    const mode=session.mode,{s,src,plan,base}=mode?(session.demo??=example()):session.current
    const candidates=C.batchesOf(s,src.vendor)
    const unselected=candidates.filter(x=>!plan.rows.some(r=>r.id===x.id))
    const tabs=modes.map((name,i)=>button('mode',name,'','aria-pressed="'+(mode===i)+'" data-index="'+i+'"')).join('')
    const source='<div class="tripSource"><div><strong>'+e(src.name)+' · '+e(src.vendor)+'</strong>　'+e(src.id)+
      '　原证 '+e(src.no)+' R'+e(src.revision)+' · '+e(src.scope)+(src.group?' · '+e(src.group)+' 第'+src.edition+'版':' · 单批登记')+
      '<small>'+e(src.issuer)+' · '+e(src.issued)+' 至 '+e(src.expires)+' · '+e(src.source)+'　演示日 '+e(s.day)+'</small></div>'+
      '<div class="tripModes" aria-label="预演数据">'+tabs+'</div></div>'
    const inputs='<div class="tripInputs"><div class="field"><span><label for="tripDate">拟生效日（含当天）</label></span><div class="tripDate">'+
      button('prev','−','', 'aria-label="提前一天"')+'<input id="tripDate" name="effective" type="date" value="'+e(plan.effective)+'">'+
      button('next','＋','', 'aria-label="推迟一天"')+'</div></div>'+
      field('scope','拟证适用范围',plan.scope,'多项用顿号分隔')+field('no','拟证编号',plan.no,'未填则待核')+
      field('ref','运单 / 替代依据',plan.ref,'限模拟索引')+'</div>'
    const chooser='<details class="tripEditor" '+(!plan.rows.length?'open':'')+'><summary>选择台账批次或添加临时在途批次</summary>'+
      '<p>仅选入本轮要核对的批次。入库登记日不作到货日，临时批次不建档。</p>'+
      (unselected.length?'<div class="tripPick"><select aria-label="同供方批次" name="registered">'+
        options(unselected.map(x=>[x.id,C.product(x)+' · '+x.id+' · '+(x.docs.find(d=>d.type==='主体资质')?.no||'缺证')]))+
        '</select>'+button('pick','选入')+button('all','选入全部 '+unselected.length+' 批')+'</div>':'<p>同供方台账已全部选入。</p>')+
      '<div class="tripPick tripAdd">'+field('newId','临时批号','','如 ZT-07')+
      '<label class="field">商品<select name="sku">'+options(Object.entries(C.crops).map(([id,v])=>[id,v[0]]))+'</select></label>'+
      '<label class="field">渠道<select name="channel">'+options(C.channels.map(v=>[v,v]))+'</select></label>'+
      '<label class="field">用证假设<select name="use">'+options(C.transitUses.map(v=>[v,v]))+'</select></label>'+
      button('add','添加')+'</div><div role="alert" id="tripAddError"></div></details>'
    const rows=plan.rows.map((r,i)=>{
      const x=r.temporary?r:s.batches[r.id]
      const use=r.temporary?'<select data-use="'+i+'" aria-label="'+e(r.id)+' 用证假设">'+
        C.transitUses.map(v=>'<option '+(v===r.use?'selected':'')+'>'+v+'</option>').join('')+'</select>':''
      return '<div class="tripRow" data-lot="'+e(r.id)+'"><div class="tripLot"><strong>'+e(r.id)+'</strong> '+C.product(x)+use+'</div>'+
        '<div class="tripArrival"><input aria-label="'+e(r.id)+' 预计到货日" data-eta="'+i+'" type="date" value="'+e(r.eta)+'"><small class="tripTiming"></small></div>'+
        '<div class="tripDecision"></div><div class="tripReason"></div>'+
        button('remove','移出','smallText','data-index="'+i+'" aria-label="移出 '+e(r.id)+'"')+'</div>'
    }).join('')
    modal('换证预演　<span class="badge gray">只读</span>',
      source+'<p class="tripHint">'+(mode?'独立合成样例，点击 ＋ 推迟一天，观察 ZT-02。':'同供方台账只提供候选，预计到货日单独填。也可切到「六批演练」。')+'</p>'+
      inputs+'<div id="tripSummary" aria-live="polite"></div>'+chooser+
      (rows?'<div class="tripRow tripHead"><span>批号 / 商品</span><span>预计到货日 · 可改</span><span>分流</span><span>处理建议与依据</span></div>'+rows:'')+
      '<p class="tripLimit">按日期查仅取生效日及之后。仅比较所列批次，实际漏查未知。证件效力、期限、授权和实到日须人工核实。仅本页保留，刷新清空。</p>',
      '','','',true,'<span class="tripStatus" role="status"></span>'+button('download','下载交接单 TXT','primary'))
    const dialog=document.getElementById('dialog'),form=dialog.querySelector('form')
    dialog.classList.add('transit')
    form.onsubmit=ev=>{ev.preventDefault();ev.stopPropagation()}
    const at=sel=>form.querySelector(sel),input=name=>form.elements.namedItem(name)
    const summary=at('#tripSummary'),download=at('[data-trip=download]'),status=at('.tripStatus')
    const lines=[...form.querySelectorAll('.tripRow[data-lot]')]
    function calculate(){
      return C.previewTransit(s,s.batches[src.id],plan)
    }
    function update(){
      status.textContent=''
      download.disabled=true
      let p
      try{p=calculate()}catch(err){
        summary.innerHTML='<p class="'+(plan.rows.length?'tripError':'tripCompare')+'">'+e(err.message)+'</p>'
        for(const line of lines)line.classList.remove('tripChanged')
        for(const el of form.querySelectorAll('.tripDecision,.tripTiming,.tripReason'))el.replaceChildren()
        return
      }
      let delta=''
      for(const line of lines)line.classList.remove('tripChanged')
      if(p.effective!==base){
        const original=C.previewTransit(s,s.batches[src.id],{...plan,effective:base})
        const changes=p.rows.flatMap((r,i)=>{
          if(r.group===original.rows[i].group)return []
          lines[i].classList.add('tripChanged')
          return [r.id+' '+original.rows[i].group+' → '+r.group]
        })
        delta='<p class="tripDelta">与 '+base+' 相比，'+(changes.length?e(changes.join('，')):'分流未变')+'</p>'
      }
      summary.innerHTML='<div class="tripStats"><div class="tripQueue"><b>转交 '+p.queue+' / '+p.total+' 批</b><span>含待核实</span></div>'+
        Object.entries(p.counts).map(([k,n])=>'<div class="tripCount"><span>'+k+'</span><strong>'+n+'</strong></div>').join('')+'</div>'+
        '<p class="tripCompare">按本轮转交范围对照　'+e(R.transitComparison('同供方全查',p.all))+'　/　'+e(R.transitComparison('仅按日期查',p.byDate))+'</p>'+delta
      p.rows.forEach((r,i)=>{
        const el=lines[i]
        el.querySelector('.tripTiming').textContent=r.timing
        el.querySelector('.tripDecision').innerHTML='<span class="badge '+colors[r.group]+'">'+r.group+'</span>'
        el.querySelector('.tripReason').innerHTML='<b>'+e(r.action)+'</b><small>'+e(R.transitBasis(r))+'</small>'+
          (receive?'<a href="#dialog" data-trip="dock" data-index="'+i+'" aria-label="'+e(r.id)+' 按车交接">按车交接 →</a>':'')
      })
      download.disabled=false
    }
    form.oninput=ev=>{
      const el=ev.target
      if(el.hasAttribute('data-eta'))plan.rows[+el.dataset.eta].eta=el.value
      else if(el.hasAttribute('data-use'))plan.rows[+el.dataset.use].use=el.value
      else if(['scope','no','ref','effective'].includes(el.name))plan[el.name]=el.value
      else return
      update()
    }
    form.onclick=ev=>{
      const btn=ev.target.closest('[data-trip]')
      if(!btn)return
      const cmd=btn.dataset.trip
      if(cmd==='dock'){
        ev.preventDefault()
        const row=plan.rows[+btn.dataset.index]
        receive(s,src.id,{...plan,rows:[{...row}]},mode===1,draw)
        return
      }
      if(cmd==='mode'){
        session.mode=+btn.dataset.index
      }else if(cmd==='prev'||cmd==='next'){
        const date=input('effective')
        if(!C.validDate(date.value)){date.focus();return}
        if(cmd==='prev')date.stepDown()
        else date.stepUp()
        plan.effective=date.value
        update()
        return
      }else if(cmd==='download'){
        R.downloadTransit(calculate(),modes[mode])
        status.textContent='已发起下载，请按批号交接'
        return
      }else if(cmd==='remove'){
        plan.rows.splice(+btn.dataset.index,1)
      }else if(cmd==='pick'||cmd==='all'){
        for(const x of unselected)if(cmd==='all'||x.id===input('registered').value)plan.rows.push({id:x.id,eta:''})
      }else if(cmd==='add'){
        const row={id:input('newId').value.normalize('NFKC').trim().toUpperCase(),temporary:true,eta:'',
          sku:input('sku').value,channel:input('channel').value,use:input('use').value}
        try{C.previewTransit(s,s.batches[src.id],{...plan,rows:[...plan.rows,row]})}
        catch(err){at('#tripAddError').textContent=err.message;return}
        plan.rows.push(row)
      }
      draw()
      if(cmd==='add'||cmd==='pick')dialog.querySelector('[data-eta="'+(plan.rows.length-1)+'"]')?.focus()
    }
    update()
  }
  draw()
}
window.Transit={open,example}
})()
