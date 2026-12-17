import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'
import W from '../workbench.js'

const row=(s,id)=>B.sheet(s).find(r=>r.id===id)
const reopen=s=>B.validateArchive(JSON.parse(JSON.stringify(s)))

test('逐行保留原始行号，空行、无变化行、表头和 BOM 均计入；手工改价不改变来源',()=>{
  const s=B.seed(),before=structuredClone(s)
  const [a,b,c]=B.sheet(s)
  const text=['\ufeff商品编号,采购成本','',a.id+','+B.money(a.cost),b.id+','+B.money(b.cost+11),'',c.id+','+B.money(c.cost+34)].join('\r\n')
  const v=B.previewImport(s,text)
  assert.deepEqual(v.changes.map(x=>x.sourceRow),[4,6])
  assert.equal(v.unchanged,1)
  assert.deepEqual(s,before)
  B.importCosts(s,text)
  const archived=reopen(s)
  assert.deepEqual(archived.imports[0].sourceRows,[4,6])
  assert.equal(W.lineSource(archived,row(archived,c.id)).label,'采购表第 6 行')
  assert.equal(W.lineSource(archived,row(archived,a.id)).label,'模拟基准')
  B.adjust(archived,c.id,B.money(c.price+49),c.qty,B.money(c.cost+34))
  const origin=W.lineSource(archived,row(archived,c.id))
  assert.deepEqual(origin.from,{price:c.price,cost:c.cost+34,label:'调价时'})
  assert.equal(origin.oldCost,c.cost)
  assert.equal(origin.code,'C1')
  assert.equal(W.monthSource(archived).code,'C1')
})

test('整月 C2 与本品 C1 分开显示，切换客户以该校原报价计算，切换月份不串记录',()=>{
  const s=B.seed(),a=B.sheet(s)[0],peer=B.sheet(s,'S2')[0]
  B.importCosts(s,a.id+',5.85')
  B.adjust(s,'YR-003',5.10,123,3.75)
  assert.equal(W.monthSource(s).kind,'单品调整')
  assert.equal(W.monthSource(s).code,'C2')
  assert.equal(W.lineSource(s,row(s,a.id)).code,'C1')
  assert.equal(W.lineSource(s,row(s,'YR-003')).label,'单品调整')
  s.active='S2'
  const source=W.lineSource(s,row(s,a.id))
  assert.equal(source.from.price,peer.price)
  assert.equal(source.index,1)
  s.month=W.adjacent(s.month,1)
  assert.deepEqual(W.monthSource(s),{code:'C0',kind:'模拟基准',entries:[]})
  assert.equal(W.lineSource(s,row(s,a.id)).oldCost,undefined)
  assert.equal(W.references(s,row(s,a.id)).length,0)
})

test('不同版本对同一商品改动时，冲突选择后位置变化仍指向旧表物理行',()=>{
  const s=B.seed()
  const old=B.costTemplate(s).replace('"4.80","2026-12","C0"','"5.20","2026-12","C0"')
    .replace('"3.20","2026-12","C0"','"3.55","2026-12","C0"')
  B.importCosts(s,'YR-001,5.30')
  const v=B.prepareCosts(s,old,{'YR-001':'incoming'})
  assert.deepEqual(v.sourceRows,[4,2])
  B.importCosts(s,v.content,v)
  const fresh=reopen(s)
  const a=W.lineSource(fresh,row(fresh,'YR-001'))
  assert.equal(a.code,'C2')
  assert.equal(a.label,'C0 原表第 2 行')
  assert.equal(a.oldCost,530)
  assert.equal(a.cost,520)
  assert.equal(W.lineSource(fresh,row(fresh,'YR-003')).label,'C0 原表第 4 行')
  assert.equal(JSON.stringify(s).includes('制表时成本（勿改）'),false)
})

test('旧档不猜行号，缺失历史不冒充基准；损坏行号拒绝载入',()=>{
  const s=B.seed()
  B.importCosts(s,'YR-001,5.22\nYR-002,26.54')
  for(const sourceRows of [[1],[0,3],[1,1],[1,1001],[2,3.1],null]){
    s.imports[0].sourceRows=sourceRows
    assert.throws(()=>reopen(s),/成本变更/)
  }
  delete s.imports[0].sourceRows
  const prior=reopen(s)
  assert.equal(W.lineSource(prior,B.sheet(prior)[0]).label,'批量导入')
  prior.imports=[]
  assert.equal(W.monthSource(prior).kind,'记录已截断')
  assert.equal(W.lineSource(prior,B.sheet(prior)[0]).label,'更早记录未保留')
})

test('按分判断跨线、达标、相等和四舍五入边界，0 用量不显示试算',()=>{
  const before={price:594,cost:480,label:'调整前'}
  const lost=W.meter(594,585,860,15,before)
  assert.equal(lost.status,'跌破警戒线')
  assert.equal(lost.crossed,true)
  assert.equal(lost.delta,81700)
  assert.equal(lost.floor,689)
  assert.ok(lost.start>lost.mark&&lost.mark>lost.point)
  const back=W.meter(lost.floor,585,860,15,{price:594,cost:585,label:'当前'})
  assert.ok(back.start<back.mark&&back.mark<back.point)
  assert.equal(back.status,'恢复达标')
  assert.equal(W.meter(100,85,1,15).low,false)
  assert.equal(W.meter(100,85,1,15).point,W.meter(100,85,1,15).mark)
  const rounded=W.meter(100000,85001,1,15)
  assert.equal(rounded.rate.toFixed(2),'15.00')
  assert.equal(rounded.low,true)
  assert.equal(W.meter(594,480,860,15,before).previous,null)
  assert.equal(W.meter(594,585,0,15,before).empty,true)
  const loss=W.meter(1,9999999,10,38.25,before)
  assert.equal(loss.low,true)
  assert.ok([loss.start,loss.point,loss.mark].every(n=>Number.isFinite(n)&&n>=0&&n<=100))
  assert.ok(loss.floor>9999999)
})

test('200 项独立虚拟调价，毛利线、低毛利数和金额与逐行整数算法一致',()=>{
  const s=B.seed(),list=B.sheet(s),c=B.clientOf(s)
  c.threshold=17.35
  const file=list.map((r,i)=>r.id+','+B.money(r.cost+(i%13+1)*17)).join('\n')
  B.importCosts(s,file)
  const saved=reopen(s),actual=B.sheet(saved)
  const totals={revenue:0,cost:0,low:0}
  for(const [i,a] of list.entries()){
    const r=actual[i],cost=a.cost+(i%13+1)*17
    const isLow=(a.price-cost)*10000<a.price*1735
    const m=W.meter(r.price,r.cost,r.qty,c.threshold,W.lineSource(saved,r).from)
    assert.equal(m.low,isLow)
    assert.equal(m.floor,Math.ceil(cost*10000/8265))
    assert.equal(m.delta,(m.floor-a.price)*a.qty)
    assert.equal(saved.imports[0].sourceRows[i],i+1)
    totals.revenue+=a.price*a.qty
    totals.cost+=cost*a.qty
    totals.low+=Number(isLow)
  }
  const {revenue,cost,low,margin}=B.summary(actual)
  assert.deepEqual({revenue,cost,low},totals)
  assert.equal(margin,100*(revenue-cost)/revenue)
})

test('只列同校同月标书，当前商品差异优先且按截标日排序，区分其他变更',()=>{
  const s=B.seed(),b=s.bids[0]
  const other={...structuredClone(b),id:'X',due:'2026-12-22'}
  const waiting={...structuredClone(b),id:'Y',due:'2026-12-21'}
  const unrelated={...structuredClone(b),id:'Z',month:'2027-01'}
  s.bids.push(other,waiting,unrelated)
  for(const bid of [b,other,unrelated])B.linkBid(s,bid.id,bid.client,bid.month,true)
  const first=structuredClone(b.quote)
  B.importCosts(s,'YR-001,5.85')
  const refs=()=>W.references(s,B.sheet(s)[0])
  assert.deepEqual(refs().map(x=>x.b.id),['X',b.id,'Y'])
  assert.deepEqual(refs().map(x=>x.state),['成本复核','成本复核','待关联'])
  assert.deepEqual(W.references(s,B.sheet(s)[1]).map(x=>[x.b.id,x.state]),
    [['Y','待关联'],['X','其他变更'],[b.id,'其他变更']])
  B.floorPrices(s,['YR-001'])
  const copy=structuredClone(s)
  assert.equal(refs()[0].external,true)
  assert.equal(refs()[0].state,'本品换版')
  assert.deepEqual(s,copy)
  assert.deepEqual(b.quote,first)
  B.linkBid(s,'X',s.active,s.month,true)
  assert.deepEqual(refs().map(x=>x.b.id),[b.id,'Y','X'])
  assert.equal(refs()[2].state,'一致')
  assert.deepEqual(b.quote,first)
  assert.equal(unrelated.quote.rev,1)
  assert.equal(B.quoteStatus(s,unrelated),'已关联')
})

test('月历步进跨年且不越过应用支持范围',()=>{
  assert.equal(W.adjacent('2026-12',1),'2027-01')
  assert.equal(W.adjacent('2027-01',-1),'2026-12')
  assert.equal(W.adjacent('2020-01',-1),null)
  assert.equal(W.adjacent('2099-12',1),null)
})

test('同日截标的调价记录按完稿日和编号排序，旧档缺完稿日仍可打开',()=>{
  const s=B.seed()
  for(const [i,b] of s.bids.entries()){
    b.due='2026-12-28'
    b.end=['2026-12-24','2026-12-21','2026-12-22'][i]
  }
  B.importCosts(s,'YR-008,4.56')
  const projects=s.imports[0].schools.flatMap(c=>c.projects)
  assert.deepEqual(projects.slice().sort(B.byDeadline).map(p=>p.id),['B2','B3','B1'])
  const [a,b,c]=projects
  delete a.end
  delete c.end
  assert.deepEqual([c,b,a].sort(B.byDeadline).map(p=>p.id),['B2','B1','B3'])
  delete b.end
  const old=reopen(s).imports[0].schools.flatMap(c=>c.projects)
  assert.deepEqual(old.reverse().sort(B.byDeadline).map(p=>p.id),['B1','B2','B3'])
})
