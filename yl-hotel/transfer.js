'use strict'
// Each receipt belongs to a numbered return, never to a proposed match in the trial.
const transferView=(()=>{
  function sample(){
    const d=H.seed()
    H.submitDoc(d,{code:'LL-R2',type:'领料',party:'听雨厅',raw:'品名 数量 单位\n鲜鲍鱼 6 只\n\n鲍鱼 6 只',who:'制单甲',time:'16:50:00'})
    H.reviewDoc(d,{code:'LL-R2',who:'主管乙',pass:true,time:'16:55:00'})
    const code=H.submitReturn(d,{against:'LL-R2',transferNo:'J-07',shift:'夜班',who:'后厨甲',note:'交接联 J-07',quantities:{2:3,4:2},time:'19:10:00'})
    H.recordReceipt(d,{code,version:0,shift:'早班',who:'仓管乙',note:'收方联 S-07',quantities:{2:2,4:3}})
    return d
  }
  const find=code=>db.docs.find(d=>d.code===code)
  const active=d=>d.state==='待审核'
  const status=d=>d.receiptDraft?'实点未提交':H.returnMatch(d).status
  function audit(d){
    const records=d.receipts||[]
    return '<section class="xf-audit"><h3>交接联 '+esc(d.transferNo)+' · '+esc(status(d))+'</h3>'+
      (records.length?records.map((a,j)=>{
        const m=H.returnMatch(d,a)
        return '<div><strong>'+(j===records.length-1?'最近':'历史')+'实点 #'+a.id+' · '+esc(a.shift+' / '+a.who)+'</strong>'+
          '<p>'+esc(a.note)+'</p>'+m.lines.map(r=>'<small>原行 #'+r.line+' · '+H.catalog[r.i].name+
            '　退 '+r.sent+'　收 '+r.received+'　差 '+H.signed(r.delta)+H.catalog[r.i].unit+'</small>').join('')+'</div>'
      }).join(''):help('收方尚未提交实点，退料未入库。'))+
      (d.reason?'<p>审核说明 · '+esc(d.reason)+'</p>':'')+'</section>'
  }
  function linePair(r){
    const g=H.catalog[r.i],max=Math.max(r.sent,r.received)
    const side=(value,kind)=>'<div class="xf-side '+kind+'"><strong>'+(value??'未点')+'</strong>'+
      (value===null?'':'<i style="--extent:'+value/max*100+'%"></i>')+'</div>'
    return '<div class="xf-pair '+(r.delta===null?'unknown':r.delta?'unequal':'same')+'">'+
      '<div class="xf-origin"><b>#'+r.line+'　'+g.name+'</b><small>'+esc(r.source)+'</small></div>'+
      side(r.sent,'send')+side(r.received,'receive')+
      '<b class="xf-delta">'+(r.delta===null?'待点':r.delta===0?'相符':(r.delta>0?'多 ':'少 ')+Math.abs(r.delta)+g.unit)+'</b></div>'
  }
  function impact(d,m){
    return m.groups.map(r=>{
      const g=H.catalog[r.i],now=H.stock(db,r.i).now
      const move=d.state==='已通过'&&H.stockTrail(db,r.i).find(l=>l.code===d.code)
      const before=move?move.before:now
      return '<div class="xf-effect"><div><b>'+g.name+'</b><span>中心仓 · '+g.unit+'</span></div>'+
        (d.state==='已驳回'?'<p>已驳回，未入账。现存 '+now+g.unit+'</p>':
        '<div class="xf-formula"><div><small>'+(move?'入账前':'现存')+'</small>'+before+'</div><i>+</i>'+
        '<div><small>'+(move?'已退':'申报')+'</small>'+r.sent+'</div><i>=</i>'+
        '<div><small>'+(move?'入账后':'若通过')+'</small>'+(move?move.balance:H.round(now+r.sent))+'</div></div>'+
        (move?'<p>库存流水 #'+d.reviewId+' · 现在结余 '+now+g.unit+'</p>':''))+'</div>'
    }).join('')
  }
  function decide(d,m){
    if(d.state==='已通过'){
      const checks=H.transferChecks(db,d)
      return '<p>'+esc(d.reviewer)+' 已审核 · 同联勿再录。</p>'+
        (checks.length?'<div class="xf-follow"><b>当前待盘 · 点此核对</b>'+checks.map((r,j)=>
          textButton('transferCheck',esc(r.label)+icon('upRight',15),j)).join('')+'</div>':'')+
        btn('startTransfer','再办退料','outline','swap',d.against)
    }
    if(d.state==='已驳回'){
      const next=db.docs.find(n=>n.retryOf===d.code)
      return '<p>'+esc(d.reason)+'</p>'+(next?btn('openTransfer','查看更正单 '+esc(next.code),'outline','receipt',next.code):
        btn('retryDoc','更正重提','primary','pen',d.code))
    }
    const count=btn('receiveTransfer',d.receiptDraft?'继续实点':m.missing?'登记实点':'重核实收',m.matched&&!d.receiptDraft?'outline':'primary','pen',d.code)
    const review=m.matched&&!d.receiptDraft
    return '<p>'+(d.receiptDraft?'草稿未计入对照，提交或撤销后再复核。':m.missing?'仓管根据收方联逐行清点，未点请留空。':
      review?'原行已相符。复核人确认后才入账。':'先查两方原联。收方录错可重核，退方录错须驳回更正。')+'</p>'+
      (review?btn('passTransfer','复核入库','primary','check',d.code):'')+count+
      (d.receiptDraft?textButton('discardReceipt','撤销实点草稿',d.code):textButton('rejectTransfer','驳回退方',d.code))
  }
  function ticket(d){
    const m=H.returnMatch(d),last=d.receipts?.at(-1)
    const tone=d.state==='已驳回'||m.missing||d.receiptDraft?'muted':m.matched?'ok':'stop'
    const title=active(d)?d.receiptDraft?'先处理实点草稿':m.missing?'等待仓管实点':m.matched?'原行相符，等待复核':
      m.balanced?'总量相同，原行不符':'实收与退料不符':d.state==='已通过'?'退料已入库':'退单已驳回'
    const summary=m.groups.map(r=>'<span>'+H.catalog[r.i].name+'　申报 <b>'+r.sent+'</b> / 实收 <b>'+(r.received??'未点')+'</b> '+H.catalog[r.i].unit+'</span>').join('')
    return '<div class="xf-body '+tone+'"><section class="card xf-ticket">'+
      '<div class="xf-head"><div><small>'+esc(d.party)+'　→　中心仓　·　'+esc(d.shift)+'</small>'+
      '<h2>交接联 '+esc(d.transferNo)+'</h2><div class="xf-docs">'+textButton('readDoc','原领料 '+esc(d.against),d.against)+
      textButton('readDoc','退单 '+esc(d.code),d.code)+(d.retryOf?textButton('readDoc','更正自 '+esc(d.retryOf),d.retryOf):'')+'</div></div>'+
      '<img width="154" height="92" src="./transfer.svg" alt=""></div>'+
      '<div class="xf-status" role="status">'+icon(tone==='stop'?'warn':tone==='ok'?'check':'info',21)+'<div><strong>'+title+'</strong>'+
      '<div class="xf-totals">'+summary+'</div></div></div>'+
      '<div class="xf-labels"><b>原行 / 原文</b><b>退方申报</b><b>仓管实收</b><b>收 − 退</b></div>'+
      m.lines.map(linePair).join('')+
      '<div class="xf-key">按原行分别对照，条长以该行较大数量为准。'+(m.conflicts.length?'有 '+m.conflicts.length+' 行不符，不能相抵。':'')+'</div>'+
      '</section>'+
      '<aside class="card xf-next"><div class="xf-heading"><h2>库存变化</h2><b>'+(!active(d)&&d.state==='已通过'?'已入账':'未入账')+'</b></div>'+
      impact(d,m)+'<div class="xf-ops">'+decide(d,m)+'</div></aside>'+
      '<section class="card xf-tail"><div class="xf-proof"><p>退方　'+esc(d.who+' · '+d.note)+'</p><p>收方　'+(last?esc(last.who+' · '+last.shift+' · '+last.note):'未提交')+'</p></div>'+
      '<details><summary>查看实点历史与依据（'+(d.receipts?.length||0)+'）</summary>'+audit(d)+'</details></section></div>'
  }

  function page(){
    const list=db.docs.filter(d=>d.transferNo).reverse().sort((a,b)=>Number(active(b))-Number(active(a)))
    const selected=list.find(d=>d.code===desk.transferCode)||list[0]
    // Keep the chosen receipt visible even when approval re-sorts the queue.
    desk.transferCode=selected?.code
    const drill=inDrill?btn('resetDrill','复位','outline','reset'):
      '<a class="xf-drill" href="./index.html?return-drill=1">打开独立演练 '+icon('upRight',16)+'</a>'
    return '<div class="xf">'+viewTitle('退料交接','',drill+btn('newTransfer','发起退料','primary','receipt'))+
      (list.length?'<div class="xf-queue"><label for="xfPick">交接联 · '+list.filter(active).length+' 张未结</label>'+
        select('xfPick',list.map(d=>[d.code,[d.transferNo,d.code,d.party,status(d).replace('总量相同，','')].join(' · ')]),selected.code)+
        '<small>同一营业日，同一领用方按联号查重</small></div>'+ticket(selected):
        '<section class="card xf-empty"><img src="./transfer.svg" width="185" alt=""><h2>还没有编号退料</h2>'+
        '<p>从已审核的领料原单发起。退方填联号和原行，收方实点，复核通过才入库。</p>'+
        '<p>没有联号的旧退单仍在「送货领料」查询。</p>'+btn('newTransfer','选择领料原单','outline','receipt')+'</section>')+
      '</div>'
  }
  function refreshSheet(){
    if(ui.module!==1||ui.tab!==3)return
    render()
    refocus($('#xfPick'))
  }
  function receive(code){
    const d=find(code),old=d.receipts?.at(-1),draft=d.receiptDraft
    const version=d.receipts?.length||0,rows=H.returnMatch(d).lines
    const read=()=>({who:val('xfWho'),shift:val('xfShift'),note:val('xfNote'),
      quantities:Object.fromEntries(rows.map(r=>[r.line,val('xfLine'+r.line)]))})
    dialog((old?'重核实收':'登记实点')+' · '+d.transferNo,
      '<div id="xfForm"><p class="summary">'+esc(d.party+'　·　原领料 '+d.against)+'</p>'+
      help((old?'已带上次实点，请核对更正。':'按原行录收方实点，不预填申报量。')+'空白表示未点，实收为零填 0。')+
      rows.map(r=>{
        const g=H.catalog[r.i]
        return '<label class="xf-input"><span><b>原行 #'+r.line+' · '+g.name+'（'+g.unit+'）</b><small>'+esc(r.source)+'</small></span>'+
          optionalQuantity('xfLine'+r.line,draft?.quantities[r.line]??old?.quantities[r.line]??'','未点',g.unit)+'</label>'
      }).join('')+
      pair(field('清点人',input('xfWho',draft?.who??old?.who??'','与制单人分开','maxlength="64"')),
        field('收方班次',input('xfShift',draft?.shift??old?.shift??'','','maxlength="24"')))+
      field(old?'更正原因与重核依据':'收方凭据',input('xfNote',draft?.note??'',old?'填写更正原因与收方联号':'例如收方联 S-07','maxlength="120"'))+
      '<small id="xfSave"></small></div>',()=>{
        const p=read()
        try{commit(next=>H.recordReceipt(next,{...p,version,code}),()=>{refocus($('#xfPick'));window.scrollTo(0,0)})}
        catch(e){
          const source=e.message.match(/原行 #(\d+)/)
          const id=source?'xfLine'+source[1]:/清点/.test(e.message)?'xfWho':/班次/.test(e.message)?'xfShift':'xfNote'
          focusInvalid(id)
          throw e
        }
      },'保存实点')
    function saveLabel(){
      $('#xfSave').textContent=storageWarning()||(!find(code).receiptDraft?'保存实点后仍需复核。':'草稿已暂存，关闭后可继续。未入账。')
    }
    saveLabel()
    $('#xfForm').oninput=()=>{
      const receiptDraft=read()
      store({...db,docs:db.docs.map(o=>o.code===code?{...o,receiptDraft}:o)},true)
      saveLabel()
    }
    modal.addEventListener('close',()=>{
      if(!modal.open&&find(code)?.receiptDraft)refreshSheet()
    },{once:true})
  }
  function decision(code,pass){
    const d=find(code),m=H.returnMatch(d)
    dialog((pass?'复核入库':'驳回退方')+' · '+d.transferNo,
      '<p class="summary">'+esc(d.code+'　·　'+d.party+'　·　原单 '+d.against)+'</p>'+
      '<p>制单人　'+esc(d.who)+'　·　'+esc(d.note)+'</p>'+
      (pass?impact(d,m):help('整单驳回，不改库存。保留双方记录，退方可更正重提。',true))+
      audit(d)+field('复核人',input('xfReviewer',inDrill?'复核丙':'','不得与退方制单人相同','maxlength="64"'))+
      field(pass?'复核说明（选填）':'驳回原因',input('xfReason','','','maxlength="120"')),
      ()=>commit(next=>H.reviewDoc(next,{code,pass,who:val('xfReviewer'),reason:val('xfReason')}),()=>{
        window.scrollTo(0,0)
        refocus($('#xfPick'))
      }),pass?'确认入库':'确认驳回')
  }
  const actions={
    resetDrill(){
      if(!inDrill)return
      dialog('复位本次退料演练',help('只替换本标签页的演练记录，恢复两行数量互换的场景。原台账与试算快照不受影响。'),()=>{
        store(sample());modal.close();desk=freshDesk();ui={...fresh(),module:1,tab:3}
        render();window.scrollTo(0,0);refocus($('#xfPick'))
      },'复位演练')
    },
    openTransfer(code){desk.transferCode=code;showPage(1,3,false)},
    locateTransfer(code){modal.close();desk.transferCode=code;showPage(1,3,false)},
    newTransfer(){
      const choices=db.docs.filter(d=>d.type==='领料'&&d.state==='已通过').reverse()
      if(!choices.length)return dialog('无可用领料单',help('请先到仓储管理 → 送货领料，提交领料单并由另一人审核。'))
      dialog('选择领料原单',field('原单号 · 去向',select('xfIssue',choices.map(d=>[d.code,d.code+' · '+d.party+
        (db.returnDrafts?.[d.code]?' · 有草稿':'')])))+help('本入口需交接联号。单联只办一张退料单，含多行时逐行核对。'),
        ()=>returnForm(val('xfIssue'),null,true),'填写退料')
    },
    startTransfer(code){returnForm(code,null,true)},
    transferCheck(index){
      const d=find(desk.transferCode),check=H.transferChecks(db,d)[index]
      if(!check)return
      if(check.kind==='floor'){
        ui.floor=d.party
        ui.who=H.staff[H.floors.indexOf(ui.floor)]
        ui.item=check.i
        ui.kind='盘点'
        Object.assign(roomView(),{filter:'missing',open:check.i})
        showPage(0,0,false)
        refocus(findAction('expandRoom',check.i),true)
      }else{
        ui.food=check.i
        const kitchen=check.kind==='kitchen'
        if(!kitchen)ui.traceMode='仓库实盘'
        Object.assign(foodView(),{filter:kitchen?'waiting':'all',query:kitchen?d.party:'',open:kitchen?d.party:null,warehouse:!kitchen})
        showPage(2,2,false)
        refocus(kitchen?findAction('kitchenCount',d.party):findAction('expandStock',check.i),true)
      }
    },
    receiveTransfer:receive,
    discardReceipt(code){
      dialog('撤销实点草稿',help('只清除本次未提交的实点输入，保留已提交的历史和原退单。',true),()=>{
        commit(next=>{delete next.docs.find(d=>d.code===code).receiptDraft},'已撤销实点草稿')
      },'确认撤销')
    },
    passTransfer(code){decision(code,true)},
    rejectTransfer(code){decision(code,false)}
  }
  document.addEventListener('change',e=>{
    if(e.target.id==='xfPick'){desk.transferCode=e.target.value;refreshSheet()}
  })
  return {sample,page,actions,status,audit}
})()
