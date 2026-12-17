(function(){
'use strict'
const D=window.Dock,C=window.YL,R=window.Reports,e=R.escape,I=window.Art.icon
const btn=(action,label,css='outline',attr='')=>'<button type="button" class="'+css+'" data-dock="'+action+'" '+attr+'>'+label+'</button>'
const field=(name,label,v='',type='text',hint='')=>'<label class="field">'+label+'<input name="'+name+'" type="'+type+'" value="'+e(v)+'" placeholder="'+e(hint)+'" maxlength="120" '+(type==='number'?'min="1" max="999999" step="1" inputmode="numeric"':'')+'></label>'
const select=(name,label,values)=>'<label class="field">'+label+'<select name="'+name+'">'+values.map(v=>'<option value="'+e(v[0])+'">'+e(v[1])+'</option>').join('')+'</select></label>'
const confirm=label=>'<label class="confirm"><input type="checkbox" name="confirm">'+label+'</label>'
const identity=(role,ref)=>'<div class="dockGrid">'+field('actor',role+'代号','','text','演示代号')+field('ref',ref)+'</div>'
const tag=(text,style='gray')=>'<span class="badge '+style+'">'+e(text)+'</span>'
const fmt=d=>d?d.slice(5).replace('-',' / '):'未实到'
const routeColor=v=>v.stale?'red':v.route==='隔离'?'amber':v.route==='转待验'?'green':'gray'
const arrows=I('right',16)
// 自绘卸货月台、周转箱与到货车辆。颜色跟随所选车次的处置状态。
const bay=`<svg viewBox="0 0 264 107" class="bay" aria-hidden="true">
  <path fill="#31695f" d="M0 92V51l31-19 36 20V34L107 5l49 30v57Z"/>
  <path fill="#70aa98" d="M4 52l28-19 35 21v38H4ZM73 37l35-26 41 26v55H73Z"/>
  <path stroke="#c5e5c8" stroke-width="4" fill="none" d="M1 53l30-22 35 22m-1-16 43-31 48 31"/>
  <path fill="#133f3b" d="M15 59h40v33H15zm65-18h53v51H80z"/>
  <path stroke="#b3d5bd" stroke-width="3" d="M15 61h40m-40 6h40m-40 6h40m25-29h53m-53 6h53"/>
  <path stroke="#f0c785" stroke-width="5" d="M-2 94h263"/>
  <g fill="#ffc678" stroke="#ad7134" stroke-width="1"><rect x="46" y="76" width="20" height="15"/><rect x="67" y="76" width="20" height="15"/><rect x="56" y="61" width="20" height="15"/></g>
  <path stroke="#965329" stroke-width="2" d="M53 80h6m16 0h6M63 65h6"/>
  <g class="rig">
    <rect x="100" y="34" width="90" height="47" rx="4" fill="#ecf4dd"/>
    <path stroke="#cbdccc" stroke-width="3" d="M109 40v30m8-30v30m8-30v30m38-30v30m8-30v30m8-30v30"/>
    <path fill="currentColor" d="M101 72h89v8h-89zm92-28h25l18 21v16h-43z"/>
    <path fill="#183e40" d="M200 50h15l12 14h-27z"/>
    <path fill="#ffffcc" d="M230 72h6v4h-6z"/>
    <path stroke="#122f32" stroke-width="5" d="M97 81h144"/>
    <g fill="#173134" stroke="#accac4" stroke-width="3"><circle cx="121" cy="84" r="9"/><circle cx="169" cy="84" r="9"/><circle cx="217" cy="84" r="9"/></g>
    <path fill="#278564" d="M145 63q-17-7-12-17 13 2 12 17m1 2q-3-18 13-23-1 18-13 23"/>
  </g>
  <path stroke="#96cabc" stroke-linecap="round" stroke-width="2" d="M179 20h26m-13 6h29m4 12h22"/>
</svg>`
function seeded(incoming){
  const w=incoming||window.Transit.example()
  const s=JSON.parse(JSON.stringify(w.state||w.s))
  const source=w.source||w.src.id,plan=incoming?w.plan:{...w.plan,rows:[w.plan.rows.find(r=>r.sku==='tom'&&r.use==='拟用原证')]}
  const d=D.create(s,source,plan,{total:100,actor:'采购甲',confirm:true})
  C.settings(s,{...s.score,day:'2026-12-20',warn:s.warn})
  for(const [id,qty,day] of [['YD-01',60,'17'],['YD-02',40,'19']]){
    D.submit(s,d,-1,'add',{id,qty,arrived:'2026-12-'+day,actor:'采购甲',ref:'模拟签收 '+id})
  }
  return s
}
function balance(d,h,v){
  const {base,src,plan}=d.scope
  const delta=h.scopeGap-h.oldGap
  const bars=h.rows.map(x=>'<span class="bar-'+routeColor(x)+'" style="width:'+x.line.qty/d.total*100+'%"></span>').join('')
  return '<div class="dockHero '+(v?routeColor(v):'gray')+'">'+bay+
    '<div class="dockCaption">'+e(src.name+' · '+d.vendor)+'　'+e(base.channel)+'</div>'+
    '<div class="dockTitle">'+e(d.id)+' <span>'+e(base.product)+' · 计划 '+d.total+' 筐</span></div>'+
    '<div class="dockCaption"><span>预计 '+e(base.eta||'待补')+'</span>　<span>换证界线 '+e(plan.effective)+'（含当天）</span></div></div>'+
    '<div class="dockBalance"><div><div class="dockMeasure"><b>已记实到 '+h.known+'</b><span>未确认 '+h.missing+'</span><span>有效回执 '+h.done+'</span></div>'+
    '<div class="cargoBars" aria-hidden="true">'+bars+'</div><small>隔离（含建议）'+h.rows.reduce((n,x)=>n+(x.route==='隔离'?x.line.qty:0),0)+' 筐　暂停 '+h.stale+' 筐　待拆 '+h.remainder+' 筐</small></div>'+
    '<div class="dockCompare"><small>证件范围缺口 · 仅计已记实到（筐）</small>'+
    '<div>按预计日整批 <b>'+(h.oldGap??'待核')+'</b> '+arrows+' 按实到 <b>'+h.scopeGap+'</b> '+
    (h.comparable?tag(delta>0?'多 '+delta:delta<0?'少 '+(-delta):'数量相同',delta>0?'red':'blue'):tag(h.unclear?'另待判 '+h.unclear:'暂不比较','amber'))+'</div></div></div>'
}
function list(h,idx,demo){
  return '<div class="dockLeft"><div class="between"><h3>到货行 · '+h.rows.length+'</h3>'+btn('totalForm','改总数','link')+btn('new',I('plus',14)+'登记到货','link')+'</div>'+
    (h.rows.map((v,i)=>{
      const x=v.line
      return btn('choose','<span class="between"><strong>'+e(x.id)+'</strong>'+tag(v.route,routeColor(v))+'</span>'+
        '<span class="dockLineMeta">'+e(fmt(x.arrived))+'　<b>'+x.qty+' 筐</b>　'+e(v.check.group)+'</span>'+
        '<span class="dockState">'+I(v.state==='已回执'?'check':v.stale?'warn':'clock',14)+v.state+'</span>',
        'dockRow '+routeColor(v),'data-index="'+i+'" aria-pressed="'+(i===idx)+'"')
    }).join('')||'<p>没有到货行。请按运单逐行登记，未实到的日期留空。</p>')+
    (h.remainder?'<p class="dockRest">还有 '+h.remainder+' 筐未分配到运单行</p>':'')+
    (demo?'<p class="dockTip">试把第二车提前到 17 日。签认前仅为建议，转待验仍需人工验收。</p>':'')+'</div>'
}
function evidence(v,d){
  const {check:c,line:x}=v
  const {base,src,plan}=d.scope
  const detail=c.holds.length?c.holds.join('。'):c.group==='生效前'?'实到早于换证界线，按原证核对。':c.group==='独立用证'?'本批另证登记，独立核对。':'需人工核新证原件、期限和授权。'
  return '<div class="dockFact">'+tag(c.group,routeColor(v))+' <b>'+e(x.arrived||'未确认实到')+' · '+x.qty+' 筐</b>'+
    '<p>'+e(detail)+'</p>'+
    (x.arrived?'<small>'+e([c.doc,c.channel,c.rule,'要求 '+(c.required||'待核'),c.review?'批次'+c.review:''].filter(Boolean).join(' · '))+'</small>':'')+
    '<details><summary>查原证、规则与未结客诉</summary>'+
    '<p>收货依据 '+e((x.actor||'采购')+' · '+(x.ref||'见留痕'))+'</p>'+
    '<p>建单原证 '+e(src.no+' R'+src.revision+' · '+src.scope+' · '+src.issued+' 至 '+src.expires+' · '+src.source)+'</p>'+
    '<p>拟证 '+e((plan.no||'待补')+' · '+plan.scope+' · '+plan.effective+' 起 · '+(plan.ref||'依据待补'))+'</p>'+
    '<p>'+e(c.relation||base.relation)+' · '+e(c.ruleDate?c.ruleDate+' 起':'标准生效日未登记')+'</p>'+
    '<p>原预演 '+e(base.group+' · '+base.action)+'</p>'+
    '<p>未结客诉 '+e((c.tickets||base.tickets).join('、')||'无关联记录')+'，不据此判责。</p></details></div>'
}
function operation(v,d,view,demo){
  const x=v?.line,o=x?.order,a=x?.receipt
  if(view==='total')return '<h3>更正计划总筐数</h3><p>已分配 '+d.lines.reduce((n,r)=>n+r.qty,0)+' 筐。仅更新待拆数量，已登记的车次和回执保留。</p>'+
    field('total','本批计划总筐数',d.total,'number')+identity('采购','计划变更单号')+
    confirm('已核对采购计划和运单，保留变更前后总数')+btn('total','保存总数','primary')+btn('cancel','返回','link')
  if(view==='add'||view==='edit'){
    const edit=view==='edit',item=edit?x:{}
    return '<div class="between"><h3>'+(edit?'更正到货':'登记到货')+'</h3>'+(v?btn('cancel','返回','link'):'')+'</div>'+
      '<div class="dockGrid">'+field('id','运单行号',item.id,'text','如 YD-03-1')+field('qty','本行筐数',item.qty,'number')+
      field('arrived','实到日 · 未到留空',item.arrived,'date')+field('actor','采购代号')+'</div>'+
      field('ref',edit?'更正说明 / 复点依据':'收货记录索引')+
      (edit&&o?confirm('已有指令，我将立即通知仓库暂停，原回执需另行复点'):'')+
      '<div class="dockTools">'+btn(edit?'edit':'add',edit?'保存更正':'登记本行','primary')+(edit&&!o?btn('voidForm','作废误录','danger'):'')+'</div>'
  }
  const head='<div class="between"><h3>'+e(x.id)+' · '+v.state+'</h3>'+btn('editForm','更正到货','link')+'</div>'
  const prompt=o?'<p class="dockOrder">'+e('品控 '+o.actor+' · '+o.route+' · '+o.ref)+
    (a?'<br>'+e('仓库 '+a.actor+' · '+a.zone+' · '+a.qty+' 筐 · '+a.ref):'')+'</p>':''
  if(view==='void')return head+identity('采购','误录依据')+confirm('保留历史并退回待拆数量')+btn('void','确认作废','primary')+btn('cancel','取消','link')
  if(view==='recall'||v.stale)return head+'<p class="dockStop">暂停原指令。先查原运单 '+e(o.snapshot.id)+' 的 '+o.snapshot.qty+' 筐和实物位置，通知品控重新签认。</p>'+
    prompt+evidence(v,d)+identity('仓库','撤回联系 / 复点记录')+confirm('已停止原指令并复点实物，原回执仅留档')+btn('recall','复点后撤回','primary')
  const changeDate=demo&&!o&&x.id==='YD-02'?btn('shift',x.arrived==='2026-12-17'?'恢复 19 日到货':'试改为 17 日到货','dockShift'):''
  let html=head+changeDate+evidence(v,d)+prompt
  if(!x.arrived)return html+btn('editForm','补实到日','primary')
  if(!o){
    const choices=[['隔离','隔离 · 转隔离区']]
    if(v.check.eligible)choices.unshift(['转待验','转待验 · 仍须验收'])
    return html+select('route','品控指令',choices)+identity('品控','原件核查或隔离依据')+
      confirm('已核对本车货证、独立报告或缺件原因。此指令不放行')+btn('sign','品控签认　交仓库','primary')
  }
  if(!a)html+='<div class="dockGrid">'+field('scan','复输运单行号')+field('qty','实点筐数','','number')+
    select('zone','实物所在库区',[['','请选择'],['隔离区','隔离区'],['待验区','待验区']])+field('actor','仓库代号')+'</div>'+
    field('ref','库位与复点单号')+confirm('已对照实物、筐数和指令核实库位')+btn('ack','仓库确认回执','primary')
  return html+btn('recallForm','撤回指令 / 复点','link')
}
function history(d){
  return '<details class="dockLog"><summary>操作留痕 · '+d.log.length+' 条</summary>'+d.log.slice().reverse().map(h=>
    '<p><b>'+e([h.seq,h.date,h.line,h.action].filter(Boolean).join(' · '))+'</b>　'+e(h.actor+' / '+(h.ref||'依据待补'))+
    (h.action==='更正计划总数'?'　'+e(h.detail.before+' → '+h.detail.after+' 筐'):'')+'</p>').join('')+'</details>'
}
function open(state,modal,incoming,host){
  let demo=incoming?incoming.demo:!state.docks?.length
  const first=state=>state.docks?.find(x=>D.summary(state,x).pending)||state.docks?.[0]
  let s=demo?seeded(incoming):state,d=first(s),pending=null
  if(incoming&&!demo){
    const next=D.origin(s,incoming.source,incoming.plan)
    d=s.docks?.find(x=>x.vendor===next.src.vendor&&x.id===next.base.id)
    pending=next
  }
  const nextIndex=()=>Math.max(0,D.summary(s,d).rows.findIndex(r=>r.state!=='已回执'))
  let index=demo?1:d?nextIndex():0,view='',flash='',draft=null
  function draw(focus='',animate=false,previousColor=''){
    const h=d&&D.summary(s,d),v=h?.rows[index]
    const title='到货交接　'+tag(demo?'分车演练 · 不存档':host.exercise?'双批临时页':'当前台账',demo?'blue':'green')
    let content='<div class="dockSwitch">'
    if(incoming)content+=btn('back','← 返回预演','link')
    if(!pending){
      if(!demo)content+=select('docket','交接批次',s.docks.map((x,i)=>[i,x.id+' · '+x.vendor+' · 待办 '+D.summary(s,x).pending+' 筐']))
      if(demo)content+=btn('reset',I('reset',14)+'复位演练','outline')
      if(!demo||state.docks?.length)content+=btn('mode',demo?'当前台账':'分车演练','link')
    }
    if(!incoming)content+=btn('plan','从预演建单 →','link')
    content+='<span>核对日 '+e(s.day)+'</span></div>'
    if(pending){
      const {base,plan,src}=pending
      content+='<div class="dockCreate"><h3>'+e(base.id+' · '+base.product+' / '+base.channel)+'</h3><p>'+e(src.name+' · 原证 '+src.no+' → 拟证 '+(plan.no||'未填')+' · '+plan.scope+' · '+plan.effective+' 起')+'</p>'+
        '<p>预计 '+e(base.eta||'待补')+' · '+e(base.group)+' · '+e(base.relation)+'</p>'+
        (d?'<p class="dockStop">已建 '+d.total+' 筐。原生效日 '+e(d.scope.plan.effective)+'，更新会暂停全部已签指令并保留原记录。仅查看可直接打开旧单。</p>'+btn('existing','打开旧单','outline')+identity('品控','更新依据'):
          '<div class="dockGrid">'+field('total','本批计划总筐数','','number')+field('actor','建单人代号')+'</div>')+
        confirm('核对供方、批次与依据，保存独立交接记录。不会修改准入、库存或原预演')+
        btn(d?'refresh':'create',d?'更新本批依据':'确认建交接单','primary')+'</div>'
    }else{
      content+=balance(d,h,v)+'<div class="dockFeedback" role="status">'+e(flash)+'</div><div class="dockMain">'+
        list(h,index,demo)+'<section class="dockRight">'+operation(v,d,view||(!v?'add':''),demo)+'</section></div>'+history(d)
    }
    content+='<p class="dockLimit">合成演示 · 只做隔离与转待验交接，不核验真伪，不判定法规效力，不放行或入账。'+
      (demo?'两车日期和数量为独立演练输入，关闭后重置。':'')+'</p>'
    modal(title,content,'','','',true,!pending?btn('download','下载交接 TXT','outline'):'')
    const dialog=document.getElementById('dialog'),form=dialog.querySelector('form')
    dialog.classList.add('dock')
    const at=sel=>form.querySelector(sel)
    const error=at('#error')
    if(at('.dockRight'))at('.dockRight').append(error)
    const pick=at('[name=docket]')
    if(pick)pick.value=String(s.docks.indexOf(d))
    if(view!=='total'&&draft){
      if(draft.d===d&&draft.index===index&&draft.view===view){
        for(const k of ['id','qty','actor','ref','arrived']){
          const input=at('[name="'+k+'"]')
          if(input)input.value=draft.data[k]||''
        }
      }
      draft=null
    }
    if(focus){
      const target=at(focus)||at('.dockRight')
      if(target){
        if(!target.matches('button,input,select'))target.tabIndex=-1
        target.focus({preventScroll:true})
        target.scrollIntoView({block:'nearest'})
      }
    }else at('header button').focus({preventScroll:true})
    if(animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      at('.rig')?.animate([{transform:'translateX(24px)'},{transform:'none'}],{duration:350,easing:'ease-out'})
      if(previousColor){
        at('.dockCompare')?.animate([{background:'#ffdc94'},{background:'transparent'}],{duration:750})
        const bar=at('.cargoBars')?.children[index]
        if(bar)bar.animate([{backgroundColor:previousColor},{backgroundColor:getComputedStyle(bar).backgroundColor}],{duration:540})
      }
    }
    form.onsubmit=ev=>{ev.stopPropagation();ev.preventDefault()}
    if(pick)pick.onchange=()=>{d=s.docks[+pick.value];index=nextIndex();view='';flash='';draw('[name=docket]')}
    form.onclick=ev=>{
      const b=ev.target.closest('[data-dock]')
      if(!b||!form.isConnected)return
      const cmd=b.dataset.dock
      const data={...Object.fromEntries(new FormData(form)),token:v?.token}
      flash=''
      try{
        if(cmd==='back')return incoming.back()
        if(cmd==='plan')return host.plan()
        if(cmd==='download'){
          R.saveFile(new Blob(['\ufeff',D.text(s,d,demo?'分车演练':'本机台账')],{type:'text/plain;charset=utf-8'}),'到货交接-'+d.id+'.txt')
          return
        }
        if(cmd==='existing'){pending=null;draw();return}
        if(cmd==='mode'||cmd==='reset'){
          demo=cmd==='reset'||!demo
          s=demo?seeded(incoming?.demo?incoming:null):state
          d=first(s);pending=null;index=demo?1:nextIndex();view='';draw();return
        }
        if(cmd==='totalForm'){
          if(view==='total')return
          if(at('[name=id]'))draft={d,index,view,data}
          view='total';draw('[name=total]');return
        }
        if(cmd==='cancel'&&view==='total'){view=draft?.view||'';draw('.dockRight');return}
        if(cmd==='choose'){draft=null;index=+b.dataset.index;view='';draw('.dockRight',true);return}
        const forms={new:'add',editForm:'edit',voidForm:'void',recallForm:'recall',cancel:''}
        if(Object.hasOwn(forms,cmd)){
          view=forms[cmd];draw('.dockRight input');return
        }
        if(!demo)host.live()
        if(cmd==='total'){
          D.amendTotal(s,d,data)
          if(!demo&&!host.save())flash='未写入存档，请下载留痕并核对原档。'
          else flash='计划更新为 '+d.total+' 筐，原到货行未改。'
          view=draft?.view||'';draw('.dockRight',true);return
        }else if(cmd==='create'){
          d=D.create(s,pending.source,pending.plan,data)
          pending=null;flash='已建单。请采购按运单行登记。'
        }else if(cmd==='refresh'){
          D.refresh(s,d,pending,data.actor,data.ref,data.confirm)
          pending=null;flash='已更新，请逐车核对。'
        }else{
          const before=h.scopeGap
          if(cmd==='shift'&&demo){
            const x=v.line
            D.submit(s,d,index,'edit',{...x,arrived:x.arrived==='2026-12-17'?'2026-12-19':'2026-12-17',actor:'采购甲',ref:'演练改期',token:v.token})
          }else D.submit(s,d,index,cmd,data)
          if(cmd==='add')index=d.lines.length-1
          if(cmd==='void')index=Math.max(0,index-1)
          const after=D.summary(s,d).scopeGap
          flash=({sign:'已签认，仓库请核对本车行号、筐数和库区。',ack:'已回执，未办理放行。',recall:'旧指令已撤回，等待品控重签。',void:'已作废，数量退回待拆。'})[cmd]||'已重新核对本车。'
          if(before!==after)flash+=' 范围缺口 '+before+' → '+after+' 筐。'
        }
        if(!demo&&!host.save())flash='存档写入失败，仅在本页保留，请下载留痕并核对原档。'
        view=''
        const correction=['shift','edit'].includes(cmd)
        const bar=at('.cargoBars')?.children[index]
        draw(correction?'.dockCompare':'.dockRight',true,correction&&bar?getComputedStyle(bar).backgroundColor:'')
      }catch(err){
        error.textContent=err.message
        error.scrollIntoView({block:'nearest'})
      }
    }
  }
  draw()
}
window.DockUI={open}
})()
