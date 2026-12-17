import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

test('200 行采购表回传逐校回算，跨月、旧版本、歧义表头均整批拒绝',()=>{
  const s=B.seed(),initial=structuredClone(s)
  const template=B.costTemplate(s)
  const input=template.replace('"22.50","2026-12","C0"','"26.23","2026-12","C0"')
  const v=B.previewImport(s,input)
  assert.equal(v.versioned,true)
  assert.equal(v.changes.length,1)
  assert.equal(v.unchanged,199)
  const record=B.costImpact(s,v.changes)
  assert.deepEqual(s,initial)
  assert.deepEqual(record.schools.map(c=>c.after.profit-c.before.profit),[-231260,-189484,-152557,-120106,-64902,-305114])
  for(const c of record.schools){
    const line=B.impactLines(record,c)[0]
    assert.equal(line.profit,-373*line.qty)
    assert.equal(line.floor,Math.ceil(262300/(100-c.threshold)))
  }
  B.importCosts(s,input)
  assert.equal(B.costCode(s),'C1')
  assert.deepEqual(s.imports[0].schools,record.schools)
  const now=structuredClone(s)
  for(const content of [template,'商品编号,采购成本,新成本\nYR-001,6,7','商品编号,采购成本,成本版本\nYR-001,5,C1']){
    assert.throws(()=>B.importCosts(s,content),/版本|重复/)
    assert.deepEqual(s,now)
  }
  s.month='2027-01'
  assert.equal(B.costCode(s),'C0')
  assert.throws(()=>B.importCosts(s,input),/月份/)
  assert.equal(s.pricing[s.month],undefined)
})
test('只记录新进价，手工同时改价改量准确分解，成本历史不随档案或用量变化',()=>{
  const s=B.seed(),b=s.bids[0]
  B.linkBid(s,b.id,b.client,b.month,true)
  s.active='S2'
  B.adjust(s,'YR-001',5,0,4.8)
  assert.equal(B.costLog(s).length,0)
  s.active='S1'
  B.adjust(s,'YR-001',6.1,300,5.6)
  const rec=B.costLog(s)[0],school=rec.schools[0],line=B.impactLines(rec,school)[0]
  assert.equal(rec.schools.length,5)
  assert.equal(rec.schools.some(c=>c.id==='S2'),false)
  assert.equal(line.profit,(610-560)*300-(594-480)*860)
  assert.equal(school.after.profit-school.before.profit,line.profit)
  assert.equal(school.projects[0].state,'新增待更新')
  assert.equal(school.projects[0].reason,'对客报价有变')
  const csv=B.impactCSV(rec)
  assert.match(csv,/内部模拟测算/)
  assert.doesNotMatch(csv,/云栖/)
  B.adjust(s,'YR-001',7,310,5.6)
  B.clientOf(s).grade='C'
  assert.equal(B.costCode(s),'C1')
  B.importCosts(s,'YR-001,4.99')
  assert.equal(B.costCode(s),'C2')
  assert.equal(B.costLog(s)[0].schools[0].projects[0].state,'仍待更新')
  assert.equal(B.impactCSV(JSON.parse(JSON.stringify(rec))),csv)
})
test('整表 200 项改动，逐校逐品的毛利合计等于账面变动，回到原成本恢复一致状态',()=>{
  const s=B.seed(),b=s.bids[0]
  B.linkBid(s,b.id,b.client,b.month,true)
  const rows=B.sheet(s)
  const reprice=d=>rows.map(r=>r.id+','+B.money(r.cost+d)).join('\n')
  B.importCosts(s,reprice(100))
  const rec=s.imports[0]
  for(const c of rec.schools){
    const lines=B.impactLines(rec,c)
    assert.equal(lines.length,200)
    assert.equal(lines.reduce((n,r)=>n+r.profit,0),c.after.profit-c.before.profit)
    assert.deepEqual(B.summary(B.sheet(s,c.id)),c.after)
  }
  assert.equal(B.impactCSV(rec).split('\r\n').length,1202)
  B.importCosts(s,reprice(0))
  assert.equal(B.quoteStatus(s,b),'已关联')
  assert.equal(b.quote.data.costVersion,0)
  assert.equal(B.costCode(s),'C2')
  assert.equal(s.imports[0].schools[0].projects[0].state,'与快照一致')
})

test('批次按单品反查有用量学校，区分项目既有差异并保留确认时的结果',()=>{
  const s=B.seed(),b=s.bids[0]
  s.active='S2'
  B.adjust(s,'YR-001',7,0,4.8)
  s.active='S1'
  B.linkBid(s,b.id,b.client,b.month,true)
  B.importCosts(s,'YR-001,4.56')
  B.importCosts(s,'YR-001,4.80\nYR-002,26.23')
  const record=s.imports[0]
  const [group]=B.impactByProduct(record,' yr-001 ')
  assert.equal(group.rows.length,5)
  assert.equal(group.rows.some(x=>x.school.id==='S2'),false)
  assert.deepEqual(group.rows.find(x=>x.school.id==='S1').school.projects[0].changedIds,['YR-002'])
  assert.equal(group.profit,group.rows.reduce((n,r)=>n-24*r.line.qty,0))
  assert.equal(B.impactByProduct(record,'猪后腿肉')[0].rows.length,6)
  assert.deepEqual(B.impactByProduct(record,'未改品'),[])
  B.adjust(s,'YR-001',7,999,6)
  assert.deepEqual(B.impactByProduct(record,'西红柿')[0],group)
})

test('两部门填同版 200 行表，不重叠的差异只生成待核行，原表不写入',()=>{
  const s=B.seed(),base=B.costTemplate(s)
  const incoming=base.replace('"猪后腿肉","22.50"','"猪后腿肉","27.12"')
  B.importCosts(s,'YR-001,5.85')
  B.adjust(s,'YR-003',4.01,580,3.68)
  const original=structuredClone(s)
  const comparison=B.previewImport(s,incoming).comparison
  assert.equal(comparison.preserved.length,2)
  assert.equal(comparison.proposed.length,1)
  assert.throws(()=>B.importCosts(s,incoming),/版本/)
  const pack=B.prepareCosts(s,incoming,{})
  assert.deepEqual(s,original)
  assert.equal(pack.content.split('\r\n').length,2)
  assert.match(pack.content,/YR-002.*27.12.*C2/)
  B.importCosts(s,pack.content,pack)
  assert.equal(B.costCode(s),'C3')
  assert.deepEqual(B.sheet(s).slice(0,3).map(r=>r.cost),[585,2712,368])
  assert.deepEqual(s.imports[0].items,[['YR-002',2250,2712]])
  assert.equal(s.imports[0].origin,'C0')
})
test('同品不同价必须逐项处理，版本混写、错月、缺失历史、损坏记录均不可生成差异预览',()=>{
  const s=B.seed(),base=B.costTemplate(s)
  const incoming=base.replace('"西红柿","4.80"','"西红柿","6.17"').replace('"猪后腿肉","22.50"','"猪后腿肉","24.00"')
  B.importCosts(s,'YR-001,5.85\nYR-002,26')
  const before=structuredClone(s)
  const choices={'YR-001':'current','YR-002':'incoming'}
  assert.throws(()=>B.prepareCosts(s,incoming,{'YR-001':'incoming'}),/猪后腿肉/)
  assert.throws(()=>B.prepareCosts(s,incoming,{'YR-001':'current','YR-002':'current'}),/无需/)
  for(const bad of [incoming.replace('"C0"','"C1"'),incoming.replace('"2026-12"','"2027-01"'),incoming.replace('"C0"','"C77"'),incoming.replace('6.17','-1')]){
    assert.throws(()=>B.prepareCosts(s,bad,choices))
  }
  assert.deepEqual(s,before)
  const pack=B.prepareCosts(s,incoming,choices)
  B.importCosts(s,pack.content,pack)
  assert.deepEqual(B.sheet(s).slice(0,2).map(r=>r.cost),[585,2400])
  assert.deepEqual(s.imports[0].decisions,[['YR-001',480,585,617,'current'],['YR-002',2250,2600,2400,'incoming']])
  s.imports[1].items[0][2]=1234
  assert.throws(()=>B.prepareCosts(s,incoming,choices))
  s.imports.pop()
  assert.throws(()=>B.prepareCosts(s,incoming,choices))
})

test('旧表预览跨 CSV 和文本框换行保留来源，手改一分后不再沿用原冲突记录',()=>{
  const s=B.seed(),base=B.costTemplate(s)
  B.importCosts(s,'YR-001,5.80')
  const incoming=base.replace('"西红柿","4.80"','"西红柿","6.01"')
  const plan=B.prepareCosts(s,incoming,{'YR-001':'incoming'})
  const preview=plan.content.trim().replaceAll('\r\n','\n')
  assert.equal(B.matchesResolution(plan,preview),true)
  const manual=preview.replace('6.01','6.02')
  assert.equal(B.matchesResolution(plan,manual),false)
  B.importCosts(s,manual,plan)
  assert.equal(s.imports[0].origin,undefined)
  assert.equal(s.pricing[s.month].costs['YR-001'],602)
})

test('两份同月同号的不同底表不能混用，进价与本机相同的行和旧版也须核对',()=>{
  const a=B.seed(),b=B.seed()
  B.importCosts(a,'YR-001,5.85')
  B.importCosts(b,'YR-001,6.02')
  assert.equal(B.costCode(a),B.costCode(b))
  const porkOnly=s=>B.costTemplate(s).replace('"猪后腿肉","22.50"','"猪后腿肉","25.84"')
  const foreign=porkOnly(b)
  for(const raw of [foreign,foreign.replace('"西红柿","6.02"','"西红柿","5.85"')]){
    const before=structuredClone(a),v=B.previewImport(a,raw)
    assert.match(v.errors[0],/YR-001.*制表时成本 6.02.*C1.*5.85/)
    assert.equal(v.changes.length,0)
    assert.throws(()=>B.importCosts(a,raw),/制表时成本/)
    assert.deepEqual(a,before)
  }
  const good=porkOnly(a)
  assert.equal(B.previewImport(a,good).checked,200)
  B.importCosts(a,'YR-003,3.68')
  assert.equal(B.previewImport(a,foreign).comparison,undefined)
  assert.throws(()=>B.prepareCosts(a,foreign,{}),/比对/)
  const v=B.previewImport(a,good)
  assert.equal(v.comparison.checked,200)
  const plan=B.prepareCosts(a,good,{})
  B.importCosts(a,plan.content,plan)
  assert.deepEqual(B.sheet(a).slice(0,3).map(r=>r.cost),[585,2584,368])
})
test('制表时成本缺失或列名被改阻止整批写入，旧五列表保留人工复核入口',()=>{
  const s=B.seed(),raw=B.costTemplate(s).replace('"西红柿","4.80"','"西红柿","5.71"')
  for(const bad of [raw.replace('制表时成本（勿改）','空白列'),raw.replace('"C0","4.80"','"C0",""')]){
    assert.throws(()=>B.importCosts(s,bad))
    assert.equal(B.costCode(s),'C0')
  }
  const legacy=raw.split('\r\n').map(l=>l.slice(0,l.lastIndexOf(','))).join('\r\n')
  const v=B.previewImport(s,legacy)
  assert.deepEqual(v.errors,[])
  assert.equal(v.checked,0)
  assert.equal(v.changes[0].newCost,571)
  B.importCosts(s,'YR-002,24')
  assert.equal(B.previewImport(s,legacy).comparison.checked,0)
})
