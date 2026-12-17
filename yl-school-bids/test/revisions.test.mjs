import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

const sample='商品编号,采购成本\nYR-001,5.85\nYR-003,3.68\nYR-006,7.18\nYR-008,4.13'
function totals(s,id,month){
  const t=B.summary(B.sheet(s,id,month))
  return [t.count,t.revenue,t.cost,t.profit,t.margin.toFixed(2),t.low]
}
function link(s,b){
  return B.linkBid(s,b.id,b.client,b.month,true)
}
test('青禾 200 项同输入前后对照，进价单改 35 分需要复核但不改变对客文件',()=>{
  const s=B.seed(),b=s.bids[0]
  assert.deepEqual(totals(s),[200,56442935,44361282,12081653,'21.41',12])
  B.importCosts(s,sample)
  assert.deepEqual(totals(s),[200,56442935,44516382,11926553,'21.13',15])
  assert.equal(B.target(B.sheet(s)[0].cost,15),689)
  B.floorPrices(s,['YR-001'])
  assert.deepEqual(totals(s),[200,56524635,44516382,12008253,'21.24',14])
  link(s,b)
  const v1=structuredClone(b.quote),csv=B.quoteCSV(s)
  B.adjust(s,'YR-001','6.89',860,'6.20')
  assert.deepEqual(totals(s),[200,56524635,44546482,11978153,'21.19',15])
  assert.deepEqual(totals(s,'S2'),[200,46774794,36522525,10252269,'21.92',14])
  assert.deepEqual(totals(s,'S2','2027-01'),[200,46643176,36267108,10376068,'22.25',11])
  assert.equal(B.quoteCSV(s),csv)
  assert.deepEqual(b.quote,v1)
  assert.throws(()=>B.linkBid(s,b.id,b.client,b.month,false),/低毛利/)
  const diff=B.quoteReview(s,b)
  assert.equal(diff.external,false)
  assert.equal(diff.profit,-30100)
  assert.deepEqual(diff.items.map(r=>r.name),['西红柿'])
  assert.match(B.checklist(s,b),/仅内部复核/)
  assert.equal(link(s,b),true)
  assert.deepEqual(b.history[0],v1)
  assert.equal(link(s,b),false)
  assert.equal(b.quote.rev,2)
  B.archiveQuote(b)
  assert.equal(B.quoteStatus(s,b),'待关联')
  b.month='2027-01'
  link(s,b)
  const loaded=JSON.parse(JSON.stringify(s)).bids[0]
  assert.deepEqual(loaded.history[1],v1)
  assert.equal(loaded.quote.rev,3)
  assert.throws(()=>B.compareQuotes(v1.data,loaded.quote.data),/同校同月/)
})
test('同校多项目只更新选中的一份，其他旧引用继续按截标顺序提醒，跨月和移出商品不误报',()=>{
  const s=B.seed(),[one,two,three]=s.bids
  s.bids.push({...one,id:'B4',due:'2026-12-22'},{...one,id:'B5',month:'2027-01'})
  s.active=three.client
  B.adjust(s,'YR-002','25',0,'22.50')
  for(const b of s.bids)link(s,b)
  B.importCosts(s,'YR-002,27.77')
  s.active='S2';s.month='2027-01'
  const stale=()=>B.pendingQuotes(s).map(r=>r.bid.id)
  assert.deepEqual(stale(),['B4','B1','B2'])
  link(s,one)
  assert.deepEqual(stale(),['B4','B2'])
  assert.equal(B.quoteReview(s,two).items[0].name,'猪后腿肉')
  assert.equal(B.quoteStatus(s,three),'已关联')
})
test('总额相同的单价对调也要重做客版，分级和底线只影响内部，品牌和品项增减逐一说明',()=>{
  const s=B.seed(),c=B.clientOf(s),b=s.bids[0]
  B.adjust(s,'YR-005','150',100,'132')
  B.adjust(s,'YR-010','20',100,'15.80')
  link(s,b)
  B.adjust(s,'YR-005','149',100,'132')
  B.adjust(s,'YR-010','21',100,'15.80')
  const d=B.quoteReview(s,b)
  assert.equal(d.revenue,0)
  assert.equal(d.external,true)
  assert.equal(d.items.length,2)
  link(s,b)
  c.grade='B';c.threshold=16
  assert.equal(B.quoteReview(s,b).external,false)
  assert.match(B.quoteReview(s,b).reasons,/分级、警戒线/)
  c.brand='天天鲜'
  assert.equal(B.quoteReview(s,b).external,true)
  B.adjust(s,'YR-010','21',0,'15.80')
  assert.match(B.quoteReview(s,b).reasons,/移出/)
  link(s,b)
  B.adjust(s,'YR-010','21',5,'15.80')
  assert.match(B.quoteReview(s,b).reasons,/新增/)
})
test('无分级、无规格的旧版快照仍可核对，不补写历史数据',()=>{
  const s=B.seed(),b=s.bids[0]
  link(s,b)
  const data=b.quote.data
  delete data.grade
  delete data.costVersion
  data.lines=data.lines.map(line=>line.slice(0,4))
  const raw=JSON.stringify(data)
  assert.equal(B.quoteStatus(s,b),'已关联')
  B.importCosts(s,'YR-005,158')
  assert.equal(B.quoteReview(s,b).external,false)
  link(s,b)
  assert.equal(JSON.stringify(b.history[0].data),raw)
})
