/* Plain text and stable references for the dialog, TXT export and tests. */
(() => {
  'use strict'
  const H=globalThis.Hotel
  const names=a=>a.join('、')||'无'
  const note=n=>n?' · '+(n.status||'仅说明')+' #'+n.id+' '+n.who+'「'+n.note+'」'+(n.owner?' · '+n.owner:'')+(n.proof?' · '+n.proof:''):''
  function handoffRows(db){
    const rows=[]
    function add(group,key,evidence,next,level,ref){
      rows.push({group,key,evidence,next,level,ref})
    }
    for(const floor of H.floors){
      const draft=H.sheetRows(db,floor).filter(r=>r.value!=='')
      if(draft.length)add('第12行 · 客房',floor+' · 整层草稿未提交',
        db.floorDrafts[floor].who+' · '+names(draft.map(r=>r.name+(r.changed?'（须重盘）':''))),
        '请在整层盘点继续核对。草稿未计入实盘。',draft.some(r=>r.changed)?1:2)
    }
    for(const floor of H.floors)for(const g of H.goods){
      const b=H.floorTrail(db,floor,g.i),p=b.previous
      if(b.diff===0)continue
      let detail='账面 '+b.book+' '+g.unit
      if(b.current){
        detail+='，实盘 '+b.actual+'，差异 '+H.signed(b.diff)+' · #'+p.id+' '+p.who+(p.sheet?' · '+p.sheet:'')+
          (p.delta===null?'':'，较上盘差额变化 '+H.signed(p.delta))+note(p.review)
      }else{
        detail+='，尚待盘点'
        if(p)detail+='。上次 #'+p.id+' 账面 '+p.book+'，实盘 '+p.qty+'，当时差异 '+H.signed(p.diff)+note(p.review)
        if(b.since.length)detail+='。'+(p?'盘后':'期初后')+'净变动 '+H.signed(b.net)+' · '+
          names(b.since.map(r=>(r.doc||'#'+r.id)+' '+r.kind+r.qty))
      }
      add('第12行 · 客房',floor+' · '+g.name,detail,
        b.current?'对照实盘和领退凭据，复核说明不冲销差异。':'请实地清点，旧数不作本次实盘。',
        b.current?(p.review&&p.review.status!=='待跟进'?3:1):2,{kind:'room',floor,i:g.i})
    }
    for(const b of db.laundry){
      const r=H.batchInfo(b)
      if(r.left||r.problem)add('第12行 · 送洗',b.code+' · '+b.floor+' '+b.kind+' · '+b.vendor,
        '送洗 '+b.qty+'，合格 '+r.ok+'，破损 '+r.damaged+'，短少 '+b.loss+'，待回 '+r.left+
        ' · 回单 '+names(H.activeReturns(b).map(rec=>rec.receipt||'#'+rec.id)),
        r.left?'向洗涤方逐批追收。':'保留已结差异。',r.left?2:3,{kind:'batch',code:b.code})
    }
    for(const [k,who] of H.staff.entries()){
      const w=db.work.find(w=>w.who===who)
      const c=H.coverage(db,who)
      const note=' · 他人代做 '+names(c.byOthers)+' · 无人登记 '+names(c.unclaimed)
      const draft=db.workDrafts?.[who]
      add('第12行 · 计件',who+(w?' · 登记 #'+w.id:' · 待登记'),
        (w?'实做 '+w.rooms.length+' 间（'+names(w.rooms)+'），本人排房未做 '+w.missing.length+'（'+names(w.missing)+'），加做 '+w.extra.length+'（'+names(w.extra)+'）':'本人尚未登记，不能按排房数计件。')+note+(draft?' · 有未提交草稿':'') ,
        '按实际完成的房号逐间核实。',w&&!draft?3:2,{kind:'work',k})
    }
    for(const d of Object.values(db.docDrafts||{})){
      if(d.raw.trim()||d.retryOf||d.sourceNo)add('第13行 · 仓库',d.code+' · '+d.type+'草稿',
        d.party+' · 未提交，错误 '+H.parseDoc(d).errors.length+' 行','在送货领料页继续核对，尚未入账。',2)
    }
    for(const d of Object.values(db.returnDrafts||{})){
      const src=db.docs.find(o=>o.code===d.against)
      const type=src.type==='送货'?'退货':'退料'
      const lines=H.returnDraftRows(db,d).filter(r=>String(r.value).trim())
      const duplicate=H.transferConflict(db,{party:src.party,transferNo:d.transferNo})
      if(duplicate){
        add('第13行 · 仓库',d.against+' · 同联草稿待核',src.party+' · 输入「'+d.transferNo+'」匹配 '+duplicate.transferNo+'，已登记在 '+duplicate.code+' · '+duplicate.state,
          '勿重录。联号填错请更正，否则查原单后清除重复草稿。',2,{kind:'doc',code:duplicate.code})
        continue
      }
      add('第13行 · 仓库',(d.retryOf||d.against)+' · '+type+'草稿未提交',
        [d.shift,d.who,src.party,d.transferNo&&'交接联 '+d.transferNo,d.retryOf?'更正自 '+d.retryOf+' · 原单 '+d.against:'',d.note,
          ...lines.map(r=>'#'+r.line+' '+H.catalog[r.i].name+' 输入「'+r.value+'」· 可退 '+H.amount(r.i,r.available))].filter(Boolean).join(' · '),
        '在单据审核列表继续填写。草稿不占用退量，请核对原行。',2,{kind:'doc',code:d.against})
    }
    for(const d of db.docs.filter(d=>!d.transferNo&&d.state==='已驳回'&&!db.returnDrafts?.[d.code]&&!db.docs.some(n=>n.retryOf===d.code)))
      add('第13行 · 仓库',d.code+' · 已驳回',d.party+' · '+d.reason,'如需更正，请在送货领料页点「更正重提」。',2,{kind:'doc',code:d.code})
    for(const d of db.docs.filter(d=>d.transferNo)){
      const m=H.returnMatch(d)
      const waiting=d.state==='待审核'
      const next=db.docs.find(o=>o.retryOf===d.code)
      const remaining=H.transferChecks(db,d).map(r=>r.label)
      const action=!waiting?d.state==='已通过'?'已入账，勿重录。'+(remaining.length?'当前待办 · '+names(remaining):'请保留双方凭据。'):
        next?'已更正为 '+next.code:'原单未入账，退方核对后更正重提。':
        d.receiptDraft?'仓管继续实点或撤销草稿，暂不入账。':m.missing?'收方按原行清点，空白不能当零。':
        !m.matched?'仓管重核或请退方更正，暂不入账。':'复核人核对原联后审批，暂未入账。'
      add('第13行 · 仓库',d.code+' · 交接联 '+d.transferNo+' · '+d.party,
        [d.against,d.shift,d.who,d.state==='已通过'?'已入账':'未入账',d.receiptDraft?'实点草稿未提交':m.status,
          ...m.lines.map(r=>'#'+r.line+' '+H.catalog[r.i].name+' 退 '+r.sent+' / 收 '+(r.received??'未点')+
            (r.delta===null?'':' / 差 '+H.signed(r.delta)+H.catalog[r.i].unit))].join(' · '),
        action,!waiting?3:m.conflicts.length?1:2,{kind:'doc',code:d.code})
    }
    for(const d of db.docs.filter(d=>d.state==='待审核'&&!d.transferNo))
      add('第13行 · 仓库',d.code+' · '+d.party,d.type+' · '+d.items.length+' 种待审 · 制单 '+d.who+(d.orderCode?' · 采购 '+d.orderCode:'')+(d.against?' · '+d.shift+' 退自 '+d.against:'')+(d.sourceNo?' · 原单 '+d.sourceNo:'')+(d.retryOf?' · 更正自 '+d.retryOf:''),
        '对照单据原行和库存后审批。',2,{kind:'doc',code:d.code})
    add('第13行 · 仓库',db.day,'已通过 '+db.docs.filter(d=>d.state==='已通过').length+' 张，已驳回 '+db.docs.filter(d=>d.state==='已驳回').length+' 张','核实驳回单是否已重提。',3)
    for(const o of db.orders.filter(o=>o.state==='已交采购')){
      const rows=H.orderBalance(db,o.code).filter(r=>r.left!==0||r.pending)
      if(rows.length)add('第14行 · 收货',o.code+' · 收货核对',
        names(rows.map(r=>H.catalog[r.i].name+' 核准 '+r.buy+' 净收 '+r.received+' 待审 '+r.pending)),
        '仅比较关联单据，差额需对照实收和退货。',rows.some(r=>r.left<0)?1:2,{kind:'order',code:o.code})
    }
    const pending=db.orders.find(d=>d.state==='待复核')
    const last=db.orders.at(-1)
    if(pending||(!db.reports.some(s=>s.trim())&&last?.state==='已交采购')){
      const o=pending||last
      add('第14行 · 报菜',o.code+' · '+o.state,o.who+' 汇总 '+o.items.length+' 种，已确认重复 '+H.combine(o.reports,o.separateLines).duplicates.length+' 行，另笔 '+H.combine(o.reports,o.separateLines).separate.length+' 行',
        pending?'由另一人核实再交采购。':'尚未开始下一批。',pending?2:3,{kind:'order',code:o.code})
    }else{
      const c=H.combine(db.reports,db.separateLines)
      const issues=[...c.errors,...c.duplicates].map(r=>r.post+'岗 #'+r.line+' '+r.source+' '+(r.error||'重复'))
      if(c.missing.length||issues.length||last?.state==='已退回'){
        add('第14行 · 报菜','六岗汇总','未填 '+names(c.missing)+'，错误 '+c.errors.length+' 行，同岗重复 '+c.duplicates.length+' 行'+
          (issues.length?' · '+names(issues):'')+(last?.state==='已退回'?' · '+last.code+' 退回 '+last.reason:''),
          '核对原行后汇总，空岗确认无需求。',1,{kind:'posts'})
      }else if(c.items.length){
        add('第14行 · 报菜','六岗已齐 · 未提交',
          '草稿 '+c.items.length+' 种 · '+names(c.items.map(p=>H.catalog[p.i].name+' '+H.amount(p.i,p.qty))),
          '汇总人在「六岗报菜」核对原行后提交采购复核。',2,{kind:'posts'})
      }else{
        add('第14行 · 报菜','六岗均无需求','六岗已逐岗填报无需求，未生成采购单。',
          '如有变化，在「六岗报菜」更新。',3,{kind:'posts'})
      }
    }
    for(const g of H.valuable){
      const t=H.trace(db,g.i),n=H.latestReview(db,t.key)
      const balanced=t.diff===0&&!t.issuedDiff&&!t.stockDiff&&!t.exceptions.length
      if(balanced&&!t.uncounted.length)continue
      const details=t.exceptions.map(r=>r.party+' '+H.signed(r.diff)+'（'+
        (r.docs.map(p=>p.code).join('、')||'无领料')+' / '+(r.sales.map(s=>s.dish+'×'+s.qty).join('、')||'无销量')+'）'+(r.kitchen?' 余料 '+r.kitchen.remaining+'，报损 '+r.kitchen.waste+'，厨房用量减理论 '+H.signed(r.kitchenDiff):''))
      add('第14行 · 食材',g.name+'（'+g.unit+'）',
        '净领减理论 '+H.signed(t.issuedDiff)+'，账存减实盘 '+(t.stockDiff??'待盘')+'，仓库推算流出减理论 '+(t.diff??'待盘')+
        (details.length?' · '+names(details):'')+
        (t.uncounted.length?' · 厨房待盘 '+names(t.uncounted.map(d=>d.party)):' · 厨房用量减理论 '+H.signed(t.kitchenDiff))+note(n),
        t.actual===null?'重新盘点仓库，分去向核对领料与销售。':'核对配方、余料和损耗，合计为零也需逐项检查。',
        t.actual===null||n?.status==='待跟进'?1:balanced?2:n?3:1,{kind:'food',i:g.i})
    }
    for(const area of ['客房','食材']){
      for(const n of H.reviewHistory(db,area).filter(r=>r.status==='待跟进')){
        // Keep the old assignment open even when a new count is balanced.
        const active=rows.find(r=>{
          if(area==='客房'&&r.ref?.kind==='room')return 'room-'+H.balance(db,r.ref.floor,r.ref.i).current?.id===n.key
          if(area==='食材'&&r.ref?.kind==='food')return H.trace(db,r.ref.i).key===n.key
          return false
        })
        if(active){
          active.next='请 '+n.owner+' 在「复核记录」追记处理结果。'
        }else add((area==='客房'?'第12行':'第14行')+' · 跟进',n.subject+' · 旧凭据待跟进',
          n.owner+' · '+n.note+' · #'+n.id+'（非当前差额）','回到'+area+'的「复核记录」追记处理结果。',1,{kind:'review',key:n.key})
      }
    }
    return rows
  }
  // Build a text attachment only on explicit download. Scope the sources to
  // the selected entity, especially when a receipt contains other products.
  function handoffProof(db,ref){
    const lines=[]
    const line=(...parts)=>lines.push(parts.filter(v=>v!==undefined&&v!==null&&v!=='').join(' · '))
    const event=id=>db.events.find(e=>e.id===id)
    const movement=code=>db.docs.find(d=>d.code===code)
    const review=key=>{
      for(const n of db.notes.filter(n=>n.key===key))line('复核 #'+n.id,n.status||'仅说明',n.who,n.owner,n.note,n.proof)
    }
    function documentLines(d,i){
      line(d.code+' '+d.type,d.party,d.state,d.sourceNo&&'供货原单 '+d.sourceNo,d.shift,d.against&&'退自 '+d.against,
        d.retryOf&&'更正自 '+d.retryOf,'制单 '+d.who,d.reviewer&&'审核 #'+d.reviewId+' '+d.reviewer,d.note)
      if(d.transferNo){
        line('交接联 '+d.transferNo,H.returnMatch(d).status,d.receiptDraft&&'另有未提交实点草稿')
        for(const a of d.receipts||[]){
          const rows=H.returnMatch(d,a).lines.filter(r=>i==null||r.i===i)
          line('实点 #'+a.id,a.shift,a.who,a.note,...rows.map(r=>'原行 #'+r.line+' 退 '+r.sent+' 收 '+r.received+' 差 '+H.signed(r.delta)+H.catalog[r.i].unit))
        }
      }
      for(const p of d.items){
        if(i!=null&&p.i!==i)continue
        for(const s of p.sources){
          if(s.originLine!=null)line('原行 #'+s.originLine,s.originText,'本次退 '+H.amount(p.i,s.qty))
          else line('#'+s.line,s.source,'核对量 '+H.amount(p.i,s.qty))
        }
        if(!d.orderCode)continue
        const o=db.orders.find(o=>o.code===d.orderCode),item=o.items.find(r=>r.i===p.i)
        line(o.code,H.catalog[p.i].name+' 核准 '+H.amount(p.i,item.buy),'复核 '+o.reviewer)
        for(const s of item.sources)line(s.post+'岗 #'+s.line,s.source,s.duplicate?'重复未计':s.evidence?'另计 '+s.evidence:'计入')
      }
      if(i==null){
        if(d.originalRaw!=null)for(const s of H.parse(d.originalRaw).lines)line('核对前 #'+s.line,s.source)
        if(d.reason||d.repeatReason)line('单据说明',d.reason,d.repeatReason)
      }
    }
    if(ref.kind==='room'){
      const b=H.floorTrail(db,ref.floor,ref.i)
      line('期初 '+H.amount(ref.i,b.start),'按流水顺序，差异为实盘减账面')
      for(const r of b.entries){
        line('#'+r.id,r.time,r.who,r.kind+' '+H.amount(ref.i,r.qty),'账面 '+r.book,
          r.diff===null?'':'差异 '+H.signed(r.diff),r.note)
        if(r.doc)documentLines(movement(r.doc),ref.i)
        if(r.review)review('room-'+r.id)
      }
    }else if(ref.kind==='food'){
      const t=H.trace(db,ref.i)
      line('期初 '+t.start+' + 送货 '+t.received+' − 退货 '+t.sentBack+' − 净领 '+t.issued+' = 账存 '+t.now)
      line(t.actual===null?'仓库待盘':'实盘 #'+t.count.id+' '+t.count.who+' '+t.actual,
        '仓库推算流出 '+(t.consumed??'待盘'),'配方理论 '+t.expected,'流出减理论 '+(t.diff??'待盘'))
      for(const r of t.incoming)documentLines(movement(r.code),ref.i)
      for(const d of t.destinations){
        line(d.party,'领料 '+d.taken+' − 退料 '+d.returned+' = 净领 '+d.issued,'理论 '+d.expected,'净领减理论 '+H.signed(d.diff))
        for(const r of d.docs)documentLines(movement(r.code),ref.i)
        for(const s of d.sales)line('销售 #'+s.id,s.party,s.dish+' '+s.qty+' 份 × '+s.per+' = '+H.amount(ref.i,s.used),s.who)
        const k=d.kitchen
        if(k)line('厨房 #'+k.id,k.who,'期初 '+k.opening+' + 净领 '+k.issued+' − 余料 '+k.remaining+' − 报损 '+k.waste+' = 推算用量 '+k.used,
          '用量减理论 '+H.signed(d.kitchenDiff),k.note)
        else line(d.party,'厨房待盘，无法推算厨房用量')
      }
      for(const s of db.sales.filter(s=>s.i===ref.i&&s.correctionOf)){
        const prev=db.sales.find(p=>p.id===s.correctionOf)
        line('原销售 #'+prev.id,prev.party,prev.dish+' '+prev.qty+' 份','更正为 #'+s.id,s.party,s.dish+' '+s.qty+' 份',s.reason)
      }
      review(t.key)
      line('请核实菜谱、余料和报损。单据关联不证明实物批次或差异责任。')
    }else if(ref.kind==='doc'){
      documentLines(movement(ref.code))
    }else if(ref.kind==='batch'){
      const b=db.laundry.find(b=>b.code===ref.code),active=H.activeReturns(b)
      line('送洗 #'+b.id,b.who,b.kind+' '+b.qty+' 件')
      for(const r of b.returns)line('回收 #'+r.id,active.includes(r)?'有效':'被更正',r.who,r.receipt,
        '合格 '+r.ok,'破损 '+r.damaged,'短少 '+(r.loss??(r===b.returns.at(-1)?b.loss:0)),r.note,r.correctionOf&&'更正自 #'+r.correctionOf)
    }else if(ref.kind==='work'){
      const who=H.staff[ref.k],w=db.work.find(w=>w.who===who)
      line('排房 '+names(H.plan[ref.k]),w?'本次登记 #'+w.id+' '+event(w.id)?.time:'尚未登记')
      line(w?'实做原文 '+w.raw:'草稿不计件','仅核对实际登记，不作为发薪凭证')
    }else if(ref.kind==='review'){
      for(const s of (H.latestReview(db,ref.key).facts||'早期凭据请核对原流水').split('\n'))line('原记录',s)
      review(ref.key)
    }else if(ref.kind==='posts'||ref.kind==='order'){
      const o=ref.code?db.orders.find(o=>o.code===ref.code):db
      const c=H.combine(o.reports,o.separateLines)
      if(o.code)line(o.code,o.state,o.who,o.reviewer,o.reason)
      H.posts.forEach((post,k)=>{
        const before=(o.originals||o.reportOriginals)?.[k]
        if(before!=null&&before!==o.reports[k])
          for(const r of H.parse(before,true).lines)line(post+'岗 核对前 #'+r.line,r.source)
        for(const r of H.parse(o.reports[k],true).lines){
          const s=c.items.find(p=>p.i===r.i)?.sources.find(s=>s.post===post&&s.line===r.line)
          const status=s?(s.duplicate?(o.code?'重复未计':'重复待确认'):s.evidence?'另计 '+s.evidence:'计入'):
            r.source.trim()==='无需求'?'无需求':r.error||r.skip
          line(post+'岗 #'+r.line,r.source,status)
        }
      })
      if(o.state==='已交采购')for(const p of H.orderBalance(db,o.code)){
        line(H.catalog[p.i].name,'核准 '+H.amount(p.i,p.buy),'净收 '+p.received,'待审 '+p.pending,'收退单 '+names(p.codes))
      }
    }
    return lines
  }
  Object.assign(H,{handoffRows,handoffProof})
})()

