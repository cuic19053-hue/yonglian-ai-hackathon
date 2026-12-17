import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

function populated(){
  const s=B.seed(),b=s.bids[0],c=s.clients[0]
  const file=B.prepareCustomerFile(s)
  B.linkBid(s,b.id,b.client,b.month,true)
  B.recordQuoteFile(s,b,file.content)
  B.importCosts(s,'YR-001,5.85')
  B.linkBid(s,b.id,b.client,b.month,true)
  B.prepareAssembly(s,b)
  B.adjust(s,'YR-001',7,860,5.93)
  s.follow.push({client:c.id,brand:c.brand,month:s.month,text:B.draft(s,c,c.brand),basis:B.draftBasis(s,c,s.month)})
  return JSON.parse(JSON.stringify(s))
}

test('完整存档和四列旧快照原样读取，不补写历史或更改记录',()=>{
  const s=populated()
  const check=()=>{
    const before=structuredClone(s)
    assert.equal(B.validateArchive(s),s)
    assert.deepEqual(s,before)
  }
  check()
  for(const quote of [s.bids[0].quote,...s.bids[0].history]){
    quote.data.lines=quote.data.lines.map(l=>l.slice(0,4))
    delete quote.data.grade
    delete quote.data.costVersion
  }
  delete s.imports[0].schools
  delete s.follow[0].basis
  check()
})
test('正确 JSON 中缺失客版、报价总额异常、错校、坏成本记录或草稿无对应客户，均在渲染前拒绝',()=>{
  const original=populated()
  for(const corrupt of [
    s=>delete s.customerFiles[0].data,
    s=>s.customerFiles[0].data.lines[0][3]=480,
    s=>s.customerFiles[0].data.lines[0][2]++,
    s=>s.bids[0].quote.data.client='S2',
    s=>s.bids[0].quote.data.month='2027-01',
    s=>s.bids[0].history[0].data.lines.pop(),
    s=>s.bids[0].history[0].data.lines[0][3]++,
    s=>s.bids[0].quote.data.lines[1][0]='YR-001',
    s=>s.bids[0].history[0].rev=2,
    s=>s.pricing[s.month].costs['YR-001']=0,
    s=>s.follow[0].client='S100',
    s=>s.imports[0].schools[0].lines[0][0]=999,
    s=>s.library=[{}]
  ]){
    const s=structuredClone(original)
    corrupt(s)
    const before=JSON.stringify(s)
    assert.throws(()=>B.validateArchive(s),/记录不完整/)
    assert.equal(JSON.stringify(s),before)
  }
})
