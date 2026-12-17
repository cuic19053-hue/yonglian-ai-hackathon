import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import Reports from '../reports.js'

const actor='合成经办', p={actor,note:'核对模拟清单',confirm:true}
const audit=(s,b,result='模拟通过')=>C.review(s,'batch',b.id,{...p,result})
const doc=b=>b.docs.find(x=>x.type==='主体资质')
const setDoc=(s,b,fields)=>C.updateDoc(s,b,'主体资质',{...doc(b),actor,...fields})
const renew=(s,b,fields={})=>{
  const data={...doc(b),...p,action:'共同换证',...fields}
  return C.renewCredential(s,b,data,C.previewRenewal(s,b,data))
}
function scenario(){
  const s=C.seed(),lots=C.batchesOf(s,'GY-001'),[a,tom,c,d]=lots
  setDoc(s,a,{scope:'上海青、番茄',expires:'2027-10-01'})
  C.shareCredential(s,a,[tom.id,c.id],p)
  C.review(s,'vendor',a.vendor,{...p,result:'维持合作'})
  for(const x of lots)audit(s,x)
  return {s,lots,a,tom,c,d}
}

test('三批替换、一批不换，收窄范围只拦番茄，快照与版本可重开',()=>{
  const {s,lots,a,tom,c,d}=scenario()
  const original=JSON.stringify(s.reviews),old=structuredClone(d)
  const v=renew(s,a,{scope:'上海青',no:'ZZ-NEXT',note:'<原件 002>'})
  assert.deepEqual([v.before,v.after,v.rows.length,v.other.length],[20,35,3,1])
  assert.deepEqual(lots.map(x=>doc(x).no),['ZZ-NEXT','ZZ-NEXT','ZZ-NEXT',old.docs[0].no])
  assert.deepEqual(lots.map(x=>C.status(s,'batch',x.id)),['需复审','需复审','需复审','模拟通过'])
  assert.deepEqual(lots.map(x=>C.blocks(s,x).length),[0,1,0,0])
  assert.equal(C.status(s,'vendor',a.vendor),'需复审')
  assert.deepEqual(d,old)
  assert.deepEqual(C.reviewChanges(s,'batch',d.id),[])
  assert.deepEqual(C.inspect(s,tom).docs[0].problems,['范围应含「番茄」'])
  assert.throws(()=>audit(s,tom),/差异/)
  assert.equal(JSON.stringify(s.reviews),original)
  assert.match(C.reviewChanges(s,'batch',a.id).join(),/ZZ-261215-01 → ZZ-NEXT/)
  audit(s,a)
  const next=C.readWorkspace(JSON.stringify(s))
  assert.equal(C.credentialWork(next,next.batches[a.id]),undefined)
  assert.match(C.credentialWork(next,next.batches[c.id]),/共同换证/)
  assert.deepEqual(C.docVersions(next,next.batches[tom.id],'主体资质').map(x=>x.no),['ZZ-NEXT','ZZ-261215-01','ZZ-261214-03'])
  const html=Reports.html(next,'ticket',s.tickets.find(t=>t.batch===a.id).id)
  assert.match(html,/&lt;原件 002&gt;/)
  assert.match(html,/未替换/)
  assert.doesNotMatch(html,/<原件 002>/)
})

test('跨供方、重复、未生效、未核对、越范围均不复用，整组不部分写入',()=>{
  const s=C.seed(),[a,tom,c]=C.batchesOf(s,'GY-001')
  const fail=(ids,reason,data=p)=>{
    const old=JSON.stringify(s)
    assert.throws(()=>C.shareCredential(s,a,ids,data),reason)
    assert.equal(JSON.stringify(s),old)
  }
  fail([],/勾选/)
  fail([c.id,c.id],/一次/)
  fail([c.id,tom.id],/范围应含/)
  fail([c.id,'YR-261211-02'],/同一供应商/)
  fail([c.id],/请确认/,{...p,confirm:false})
  fail([c.id],/共用或替代依据/,{...p,note:'待补'})
  setDoc(s,a,{source:'待核对'})
  fail([c.id],/需核原件/)
  setDoc(s,a,{source:'已核对',issued:'2026-12-16'})
  fail([c.id],/尚未生效/)
  setDoc(s,a,{issued:'2026-12-01',expires:'2026-12-14'})
  fail([c.id],/已过期/)
  setDoc(s,a,{expires:s.day})
  audit(s,a)
  const other=structuredClone(c.docs.slice(1))
  C.shareCredential(s,a,[c.id],p)
  assert.equal(C.status(s,'batch',a.id),'模拟通过')
  assert.equal(C.credentialWork(s,a),undefined)
  assert.match(C.credentialWork(s,c),/待首审/)
  assert.deepEqual(c.docs.slice(1),other)
  assert.deepEqual(C.deadlines(s,a.vendor).map(x=>x.state),['今日到期','今日到期'])
  fail([c.id],/已共用/)
})

test('同号独立登记不继承，单批退出后不被下一轮换证覆盖，可重新人工加入',()=>{
  const {s,a,tom,c,d}=scenario()
  setDoc(s,d,{...doc(a)})
  audit(s,d)
  const first=renew(s,c,{expires:'2027-12-31'})
  assert.ok(first.other[0].sameNo)
  assert.equal(doc(d).expires,'2027-10-01')
  assert.equal(C.status(s,'batch',d.id),'模拟通过')
  assert.match(C.reviewChanges(s,'batch',a.id).join(),/到期日/)
  assert.throws(()=>setDoc(s,tom,{no:'跳过确认'}),/预览/)
  renew(s,tom,{action:'单批改证',no:'T-独立',scope:'番茄'})
  assert.equal(C.credentialLink(s,tom),undefined)
  audit(s,tom)
  const third=renew(s,a,{no:'Z-3'})
  assert.equal(third.edition,3)
  assert.deepEqual(third.rows.map(x=>x.id),[a.id,c.id])
  assert.equal(doc(tom).no,'T-独立')
  assert.equal(C.status(s,'batch',tom.id),'模拟通过')
  C.shareCredential(s,c,[tom.id],p)
  assert.equal(C.credentialLink(s,tom).edition,3)
  assert.equal(C.credentialLink(s,tom).group,third.group)
  assert.equal(renew(s,tom,{no:'Z-4'}).rows.length,3)
  C.readWorkspace(JSON.stringify(s))
})

test('独立批次照常执行高风险、预警和暂停合作限制',()=>{
  const {s,a,d}=scenario()
  const event=renew(s,a,{scope:'上海青苗'})
  assert.deepEqual([event.before,event.after,event.other[0].next],[20,65,'需复审'])
  assert.match(C.reviewChanges(s,'batch',d.id).join(),/进入高风险/)
  const rows=C.credentialRows(s,d.vendor)
  assert.equal(rows.filter(x=>x.work).length,3)
  assert.match(rows.find(x=>x.b===d).text,/供应商高风险/)
  assert.equal(rows.filter(x=>x.state==='需复审').length,4)
  assert.throws(()=>audit(s,d),/供应商高风险/)
  renew(s,a,{scope:'上海青、番茄'})
  C.addAlert(s,{query:d.vendor,type:'合成线索',note:'供方待核'})
  assert.throws(()=>audit(s,d),/预警/)
  C.review(s,'vendor',d.vendor,{...p,result:'暂停合作'})
  assert.throws(()=>audit(s,d),/暂停合作/)
})

test('预览无写入，未确认或预览后渠道、证明或成员改变，需要重试',()=>{
  const {s,a,c,d}=scenario()
  const data={...doc(a),action:'共同换证',...p,no:'ZZ-TRY'}
  const before=JSON.stringify(s),view=C.previewRenewal(s,a,data)
  assert.throws(()=>C.renewCredential(s,a,{...data,confirm:false},view),/请确认/)
  assert.throws(()=>C.renewCredential(s,a,{...data,no:'换件'},view),/重新预览/)
  assert.equal(JSON.stringify(s),before)
  C.changeChannel(s,c,{...p,channel:'商超零售'})
  assert.throws(()=>C.renewCredential(s,a,data,view),/重新预览/)
  const next=C.previewRenewal(s,a,data)
  const row=next.rows.find(r=>r.id===c.id)
  assert.equal(row.channel,'商超零售')
  assert.ok(row.blocks.length)
  C.shareCredential(s,a,[d.id],p)
  assert.throws(()=>C.renewCredential(s,a,data,next),/重新预览/)
  assert.equal(doc(a).no,'ZZ-261215-01')
})

test('草莓 · 新批缺件可复用，其他凭证维持缺件，另一供方同号不参与',()=>{
  const s=C.seed(),berry=C.batchesOf(s,'GY-004')[0]
  const other=C.batchesOf(s,'GY-001')[0]
  setDoc(s,other,{no:doc(berry).no})
  const fresh=C.addBatch(s,{vendor:berry.vendor,sku:'berry',id:'YR-261215-99',channel:'校园团餐',actor})
  C.shareCredential(s,berry,[fresh.id],p)
  assert.equal(fresh.docs.length,1)
  assert.match(C.credentialWork(s,fresh),/待首审/)
  assert.throws(()=>audit(s,fresh),/差异/)
  const event=renew(s,fresh,{no:'B-7',source:'来源存疑'})
  assert.equal(event.rows.length,2)
  assert.equal(event.other.length,0)
  assert.ok(event.rows.every(x=>x.problems.join().includes('来源存疑')))
  assert.equal(doc(other).no,'ZZ-261211-02')
  assert.equal(doc(berry).no,'B-7')
  assert.equal(C.credentialLink(s,other),undefined)
  const corrupt=structuredClone(s)
  doc(corrupt.batches[berry.id]).scope='伪造不一致'
  assert.throws(()=>C.readWorkspace(JSON.stringify(corrupt)),/存档结构/)
  assert.throws(()=>C.readWorkspace(JSON.stringify({...s,credentialEvents:[{rows:null}]})),/存档结构/)
})

function legacy(){
  const s=C.seed(),[a,b]=C.batchesOf(s,'GY-001')
  for(const x of [a,b]){
    setDoc(s,x,{...doc(a),scope:'上海青、番茄',expires:'2027-05-01'})
    audit(s,x)
  }
  return {s,a,b}
}

test('同号未关联 · 不猜测授权、不误拦，线索能单独核实，排除后留下原件索引',()=>{
  const {s,a,b}=legacy()
  const old=structuredClone(b)
  assert.deepEqual(C.sameNumber(s,a).map(x=>x.id),[b.id])
  setDoc(s,a,{no:'ZZ-NEW'})
  const [c]=C.pendingChecks(s,b)
  assert.equal(c.oldNo,'ZZ-261215-01')
  assert.deepEqual(b,old)
  assert.equal(C.status(s,'batch',b.id),'模拟通过')
  assert.deepEqual(C.blocks(s,b),[])
  assert.deepEqual(C.reviewChanges(s,'batch',b.id),[])
  assert.throws(()=>C.resolveCredentialCheck(s,c.id,{...p,ref:'待补'}),/原件索引/)
  C.resolveCredentialCheck(s,c.id,{...p,ref:'核对 <AUTH-8>'})
  assert.throws(()=>C.resolveCredentialCheck(s,c.id,{...p,ref:'重复'}),/刷新/)
  const next=C.readWorkspace(JSON.stringify(s))
  assert.deepEqual(C.pendingChecks(next,next.batches[b.id]),[])
  assert.match(Reports.html(next,'all'),/核对 &lt;AUTH-8&gt;/)
  assert.equal(C.status(next,'batch',b.id),'模拟通过')
  next.credentialChecks[0].target='YR-261211-02'
  assert.throws(()=>C.readWorkspace(JSON.stringify(next)),/存档结构/)
})

test('同号再保存不会消掉线索，加入同一组或目标改号后结束，过往变更不重新打开',()=>{
  for(const join of [true,false]){
    const {s,a,b}=legacy()
    setDoc(s,a,{expires:'2027-07-07'})
    setDoc(s,a,{expires:'2027-08-08'})
    const [c]=C.pendingChecks(s,b)
    assert.equal(C.pendingChecks(s,b).length,1)
    assert.equal(C.checkState(s,s.credentialChecks[1]),'已有后续提示')
    setDoc(s,b,{})
    assert.equal(C.pendingChecks(s,b).length,1)
    if(join)C.shareCredential(s,a,[b.id],p)
    else setDoc(s,b,{no:'TOM-NEW'})
    assert.equal(C.checkState(s,c),join?'已登记共用':'目标已改号')
    assert.equal(C.pendingChecks(s,b).length,0)
    C.readWorkspace(JSON.stringify(s))
  }
})

test('共同换证时仅提示同供方同旧号未关联者，兼容全角和大小写',()=>{
  const {s,a,tom,c,d}=scenario(),other=C.batchesOf(s,'GY-004')[0]
  setDoc(s,d,{no:'ｚｚ-261215-01'})
  setDoc(s,other,{no:doc(a).no})
  renew(s,tom,{no:'ZZ-NEXT'})
  assert.deepEqual(s.credentialChecks.map(x=>x.target),[d.id])
  for(const x of [a,tom,c,other])assert.deepEqual(C.pendingChecks(s,x),[])
  assert.equal(doc(other).no,'ZZ-261215-01')
  assert.equal(doc(d).no,'ｚｚ-261215-01')
})
