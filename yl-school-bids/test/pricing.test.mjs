import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

test('采购目录有 200 个独立编号和名称，计价单位明确，分为八类',()=>{
  const rows=B.catalog
  assert.equal(rows.length,200)
  assert.equal(new Set(rows.map(r=>r.id)).size,200)
  assert.equal(new Set(rows.map(r=>r.name)).size,200)
  assert.equal(new Set(rows.map(r=>r.category)).size,8)
  assert.ok(rows.every(r=>r.cost>0&&r.qty>0&&r.unit&&r.pack))
})
test('首月青禾的综合毛利按金额加权，单价以分为单位',()=>{
  const rows=B.sheet(B.seed())
  const r=B.summary(rows)
  assert.deepEqual([r.revenue,r.cost,r.profit,r.count,r.low],[56442935,44361282,12081653,200,12])
  assert.equal(r.margin.toFixed(2),'21.41')
  assert.notEqual(r.margin,rows.reduce((v,r)=>v+r.margin,0)/200)
})
test('分级警戒线采用严格小于，达标底价向上取整到分',()=>{
  const s=B.seed()
  assert.equal(B.target(480,15),565)
  B.adjust(s,'YR-001','5.64','1','4.80')
  assert.equal(B.sheet(s)[0].low,true)
  B.adjust(s,'YR-001','5.65','1','4.80')
  assert.equal(B.sheet(s)[0].low,false)
  B.adjust(s,'YR-001','1.00','1','0.85')
  assert.equal(B.sheet(s)[0].low,false)
  B.clientOf(s).threshold=15.1
  assert.equal(B.sheet(s)[0].low,true)
})
test('调价按月隔离，成本对全部学校共享，单价和数量按学校隔离',()=>{
  const s=B.seed(),before=B.sheet(s,'S2')[0],next=B.sheet(s,'S1','2027-01')[0]
  B.adjust(s,'YR-001','6.99','300','6.80')
  const changed=B.sheet(s,'S2')[0]
  assert.equal(changed.cost,680)
  assert.equal(changed.price,before.price)
  assert.equal(changed.qty,before.qty)
  assert.equal(B.sheet(s)[0].price,699)
  assert.equal(B.sheet(s)[0].qty,300)
  assert.deepEqual(B.sheet(s,'S1','2027-01')[0],next)
  assert.deepEqual(B.sheet(JSON.parse(JSON.stringify(s))),B.sheet(s))
})
test('移出月用量的商品不纳入低毛利或对客文件，空集合无综合毛利',()=>{
  const s=B.seed()
  B.adjust(s,'YR-001','0.01','0','4.80')
  assert.equal(B.summary(B.sheet(s)).count,199)
  assert.equal(B.sheet(s)[0].low,false)
  assert.equal(B.summary([B.sheet(s)[0]]).margin,null)
  assert.doesNotMatch(B.quoteCSV(s),/YR-001/)
  s.pricing[s.month].S1=Object.fromEntries(B.catalog.map(r=>[r.id,{qty:0}]))
  assert.throws(()=>B.quoteCSV(s),/没有可报价/)
})
test('非法单价、数量、编号拒绝写入，允许负毛利并标红',()=>{
  const s=B.seed()
  for(const p of ['1.333','1e4','0','-1','','100000','1.0a','NaN'])assert.throws(()=>B.adjust(s,'YR-001',p,10,1))
  for(const n of ['-1','1.2','',10001])assert.throws(()=>B.adjust(s,'YR-001',1,n,1))
  assert.throws(()=>B.adjust(s,'unknown',1,1,1))
  assert.deepEqual(s.pricing,{})
  B.adjust(s,'YR-001','1',1,'2')
  assert.equal(B.sheet(s)[0].margin,-100)
  assert.equal(B.sheet(s)[0].low,true)
})
test('模板带 BOM 和双引号可往返，预览绝不写入，确认后有导入记录',()=>{
  const s=B.seed()
  const source=B.csv([['商品编号','商品名称','采购成本'],...B.catalog.map((r,i)=>[r.id,r.name,i?B.money(r.cost):'5.85'])])
  const result=B.previewImport(s,source)
  assert.equal(result.errors.length,0)
  assert.equal(result.unchanged,199)
  assert.equal(result.changes.length,1)
  assert.equal(B.sheet(s)[0].cost,480)
  B.importCosts(s,source)
  assert.deepEqual(s.imports[0].items,[['YR-001',480,585]])
  assert.equal(B.sheet(s)[0].low,true)
  assert.throws(()=>B.importCosts(s,source),/未变化/)
})
test('可粘贴 TSV、无表头与中文逗号，含无效行时整批拒绝',()=>{
  const s=B.seed()
  B.importCosts(s,'yr-001\t5.40\nYR-002，20.5')
  assert.equal(B.sheet(s)[1].cost,2050)
  const prior=JSON.stringify(s)
  for(const bad of ['YR-404,1','YR-001,0','YR-001,NaN','YR-001,1\nYR-001,2','YR-001,"1','YR-002,3,4','YR-001,2.999']){
    assert.throws(()=>B.importCosts(s,'YR-003,3.99\n'+bad),/第/)
    assert.equal(JSON.stringify(s),prior)
  }
  assert.throws(()=>B.importCosts(s,'商品编号,商品名称,采购成本\nYR-001,黄瓜,5'),/名称/)
  assert.throws(()=>B.importCosts(s,'商品编号,采购成本\n'),/没有数据/)
  assert.throws(()=>B.importCosts(s,'1'.repeat(250001)),/最多/)
})
test('对外报价只保留品项、数量和售价，转义客户名和表格公式',()=>{
  const s=B.seed()
  B.clientOf(s).name='=1+2,"青禾"'
  const content=B.quoteCSV(s)
  assert.ok(content.startsWith('\uFEFF'))
  assert.match(content,/'=1\+2,""青禾""/)
  assert.doesNotMatch(content,/毛利|采购成本|警戒线|周老师/)
  assert.match(content,/564429.35/)
  assert.equal(content.split('\r\n').length,203)
})
test('两个品牌各自生成跟进文本，并随报价变动',()=>{
  const s=B.seed(),c=B.clientOf(s)
  const one=B.draft(s,c,'永润'),two=B.draft(s,c,'天天鲜')
  assert.match(one,/永润智配/)
  assert.doesNotMatch(one,/天天鲜/)
  assert.match(two,/天天鲜/)
  assert.doesNotMatch(two,/永润/)
  B.adjust(s,'YR-001','2','0','4')
  assert.match(B.draft(s,c,'天天鲜'),/199 个品项/)
})


test('批量试算只更改选中的低毛利报价，其他学校与所有成本不变',()=>{
  const s=B.seed(),before=B.sheet(s),other=B.sheet(s,'S2')
  const ids=before.filter(r=>r.low).slice(0,4).map(r=>r.id)
  B.floorPrices(s,ids)
  const rows=B.sheet(s)
  assert.equal(B.summary(rows).low,8)
  for(const [i,row] of rows.entries()){
    if(ids.includes(row.id)){
      assert.equal(row.cost,before[i].cost)
      assert.equal(row.price,B.target(row.cost,15))
      assert.equal(row.qty,before[i].qty)
    }else assert.deepEqual(row,before[i])
  }
  assert.deepEqual(B.sheet(s,'S2'),other)
})
test('拒绝重复、非低毛利、超价和空批次，失败时整批不写入',()=>{
  const s=B.seed()
  for(const ids of [[],['YR-002','YR-002'],['YR-002','YR-001'],['YR-002','unknown']]){
    assert.throws(()=>B.floorPrices(s,ids))
    assert.deepEqual(s.pricing,{})
  }
  B.importCosts(s,'YR-001,99999.99')
  const previous=JSON.stringify(s)
  assert.throws(()=>B.floorPrices(s,['YR-002','YR-001']),/超出/)
  assert.equal(JSON.stringify(s),previous)
})
test('双品牌草稿在复制或保存前校验品牌一致性与跨品牌确认',()=>{
  assert.throws(()=>B.checkDraft('永润','永润','永润、天天鲜',true),/混用/)
  assert.throws(()=>B.checkDraft('天天鲜','永润','天天鲜提供服务',false),/确认/)
  assert.doesNotThrow(()=>B.checkDraft('天天鲜','永润','天天鲜提供服务',true))
})

