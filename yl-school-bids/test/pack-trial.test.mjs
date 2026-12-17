import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'
import P from '../pack-trial.js'

function fixture(s=B.seed(),sku='YR-001'){
  const base=P.scope(s,sku)
  const input=P.example(base.item,s.month)
  const run=()=>P.analyze(base,input)
  return {s,base,input,run}
}

test('采购单原价下降但公斤价上升，已关联的本品亏损不等于整标亏损，试算无写入',()=>{
  const s=B.seed()
  B.linkBid(s,'B1',s.active,s.month,true)
  const before=structuredClone(s)
  const {run}=fixture(s)
  const report=run()
  assert.deepEqual(report.result,{prior:'4.80',offer:'6.00',raw:'降价',actual:'涨价',vsBook:'涨价',different:false})
  assert.equal(report.rows.length,7)
  const row=report.rows.find(r=>r.bid==='B1')
  assert.equal(row.lineProfit,-5160)
  assert.equal(row.total,11978453)
  assert.equal(row.delta,-103200)
  assert.equal(row.totalLoss,false)
  assert.equal(row.status,'本品亏损')
  assert.equal(row.floor,706)
  assert.equal(row.minNet,7.071)
  assert.match(P.reviewCSV(report),/V1 · C0/)
  assert.deepEqual(s,before)
})

test('整箱余量改变盈亏，两种保本净重分别向上到克，低于一克时仍亏',()=>{
  const {input,run}=fixture()
  input.offer.net='7.1'
  const a=run().rows[0]
  assert.equal(B.money(a.lineProfit),'21.08')
  assert.equal(a.flip,true)
  assert.equal(a.alternate,-1560)
  input.whole=true
  const b=run().rows[0]
  assert.deepEqual([b.boxes,b.remainder,b.lineProfit,b.minNet,b.floor],[122,6.2,-1560,7.108,701])
  assert.equal(b.alternate,a.lineProfit)
  assert.match(P.reviewCSV(run()),/各校整箱余量不抵扣/)
  for(const whole of [true,false]){
    input.whole=whole
    const threshold=run().rows[0].minNet
    input.offer.net=String(threshold)
    assert.equal(run().rows[0].loss,false)
    input.offer.net=(threshold-.001).toFixed(3)
    assert.equal(run().rows[0].loss,true)
  }
})

test('同商品改用公斤，换算等价，未知单位、残余箱重和漏填来源均不沿用前一次结果',()=>{
  const {input,run}=fixture()
  const a=run().rows.map(r=>r.lineProfit)
  input.offer={unit:'公斤',price:'6.00',net:'',source:'单据甲'}
  input.whole=true
  assert.deepEqual(run().rows.map(r=>r.lineProfit),a)
  assert.equal(run().whole,false)
  for(const patch of [{unit:'筐'},{unit:''},{unit:'KG'},{net:'1'},{source:' '},{price:'40.005'},{price:'0'}]){
    const previous=input.offer
    input.offer={...previous,...patch}
    const r=run()
    assert.ok(r.issues.length)
    assert.equal(r.result,undefined)
    assert.ok(r.rows.every(row=>row.review&&row.lineProfit===undefined&&row.status==='暂停试算'))
    input.offer=previous
  }
  input.prior.unit='件'
  assert.match(run().issues.join(''),/旧单单位/)
})

test('克精度、非法净重、起止月、含端点与跨年，错月仍能交接原行',()=>{
  const {input,run}=fixture()
  for(const net of ['','0','-1','1.2345','1e2','1000','10kg']){
    input.offer.net=net
    assert.match(run().issues.join(''),/净重/)
  }
  input.offer.net='7.001'
  input.offer.price='41.59'
  assert.equal(run().rows[0].loss,true)
  input.offer.price='41.58'
  input.offer.net='7'
  assert.equal(run().rows[0].lineProfit,0)
  assert.equal(run().rows[0].loss,false)
  input.from='2026-11'
  assert.equal(run().issues.length,0)
  input.from='2026-12'
  input.to='2027-02'
  assert.equal(run().issues.length,0)
  input.from='2027-01'
  assert.equal(run().result,undefined)
  assert.match(P.reviewCSV(run()),/新单未覆盖报价月 2026-12/)
  for(const from of ['2027-03','2026-13','2026-1','']){
    input.from=from
    assert.match(run().issues.join(''),/起止月/)
  }
})

test('正用量月表、旧标书各自计价，排除跨月、未列品和未关联项目',()=>{
  const s=B.seed()
  const b=s.bids[0]
  B.linkBid(s,b.id,b.client,b.month,true)
  B.adjust(s,'YR-001','7.40',10,5)
  s.bids.push({...structuredClone(b),id:'B4',quote:null},{...structuredClone(b),id:'B5',month:'2027-01',quote:null})
  B.linkBid(s,'B4','S1',s.month,true)
  B.linkBid(s,'B5','S1','2027-01',true)
  const {input,base}=fixture(s)
  input.offer={price:'6',unit:'公斤',net:'',source:'新报价'}
  const report=P.analyze(base,input)
  assert.equal(base.otherMonths,1)
  assert.equal(report.rows.filter(r=>r.bid).length,2)
  assert.equal(report.rows.find(r=>r.bid==='B1').lineProfit,-5160)
  assert.equal(report.rows.find(r=>r.bid==='B4').lineProfit,1400)
  assert.equal(report.rows[0].delta,-1000)
  assert.match(report.origin,/C1 · 单品调整/)
  assert.ok(!report.review.some(r=>r.bid==='B4'))
  assert.equal(report.rows.find(r=>r.client==='S2').pending.length,1)
  B.adjust(s,'YR-001','7.40',0,5)
  B.linkBid(s,'B4','S1',s.month,true)
  const later=fixture(s).run()
  assert.match(later.absent[0],/B4/)
  assert.deepEqual(later.rows.filter(r=>r.client==='S1').map(r=>r.bid),['B1'])
})

test('旧档无单位或规格变动仅拦截对应标书，不拿月表填补',()=>{
  const s=B.seed()
  B.linkBid(s,'B1',s.active,s.month,true)
  const row=s.bids[0].quote.data.lines[0]
  for(const value of ['箱','斤',undefined]){
    row[7]=value
    const report=fixture(s).run()
    const bid=report.rows.find(r=>r.bid)
    assert.equal(bid.total,undefined)
    assert.match(bid.reason,/规格/)
    assert.equal(report.rows[0].lineProfit,-5160)
  }
  row.length=4
  assert.equal(fixture(s).run().rows.find(r=>r.bid).status,'暂停试算')
  const other=B.catalog.find(r=>r.unit==='袋')
  assert.match(fixture(s,other.id).run().issues[0],/目录按“袋”/)
})

test('单箱已超收入与大额整标亏损，达标价不截成可填上限',()=>{
  const {input,run}=fixture()
  input.whole=true
  input.offer.price='99999.99'
  input.offer.net='0.001'
  const row=run().rows[0]
  assert.equal(row.minNet,null)
  assert.equal(row.totalLoss,true)
  assert.equal(row.floor,Math.ceil(9999999*1000*100/85))
  assert.match(row.reason,/超上限/)
})

test('CSV 只收重核行，保留来源并转义公式，安全变更无待办',()=>{
  const {input,run}=fixture()
  input.offer.source='=2+3,"合成"'
  assert.match(P.reviewCSV(run()),/"'=2\+3,""合成"""/)
  input.offer.net='10'
  assert.equal(run().review.length,0)
  assert.equal(P.reviewCSV(run()).split('\r\n').length,1)
  input.offer.price='52'
  const report=run()
  assert.ok(report.review.length>0&&report.review.length<report.rows.length)
  assert.equal(P.reviewCSV(report).split('\r\n').length,report.review.length+1)
})

test('原采购导入对未知单位或规格列整批拒绝，保留同单位与旧模板',()=>{
  const s=B.seed(),before=structuredClone(s)
  for(const header of ['单位','计价单位','净重','生效月','备注']){
    for(const unit of ['箱','筐','']){
      const content='商品编号,采购成本,'+header+'\nYR-001,5,公斤\nYR-003,42,'+unit
      assert.throws(()=>B.importCosts(s,content),/箱价试算/)
      assert.deepEqual(s,before)
    }
  }
  B.importCosts(s,'商品编号,采购成本,单位\nYR-001,5,公斤')
  assert.equal(B.sheet(s)[0].cost,500)
  assert.deepEqual(B.previewImport(s,B.costTemplate(s)).errors,[])
})

test('同八对模拟采购行对照原价直比与折算，独立核对 V1 毛利，含上海青留出变体',()=>{
  // 每对样本只算一次，不把同样本扩展为六校。空净重在本组表示按公斤计价。
  // 参照方向和按用量分摊的毛利为独立手算值（分），不从试算结果生成。
  const pairs=[
    ['YR-001','48','10','42','7','涨价',-5160],
    ['YR-001','48','10','42','10','降价',149640],
    ['YR-001','4.80','','24','5','持平',98040],
    ['YR-001','48','10','6','','涨价',-5160],
    ['YR-001','4.80','','4.50','','降价',123840],
    ['YR-001','4.80','','4.20','0.7','涨价',-5160],
    ['YR-001','48','10','47.52','8','涨价',0],
    ['YR-003','3.20','','21.60','6.75','持平',46980]
  ]
  const s=B.seed()
  B.linkBid(s,'B1',s.active,s.month,true)
  let rawDirection=0,rawLoss=0
  const line=(price,net)=>({price,net,unit:net?'箱':'公斤',source:'对照样本'})
  for(const [sku,old,oldNet,price,net,expected,profit] of pairs){
    const {input,run}=fixture(s,sku)
    input.prior=line(old,oldNet)
    input.offer=line(price,net)
    const report=run()
    const bid=report.rows.find(row=>row.bid==='B1')
    const raw=+old===+price?'持平':+price>+old?'涨价':'降价'
    rawDirection+=Number(raw!==expected)
    rawLoss+=Number((Math.round(+price*100)>bid.price)!==(profit<0))
    assert.equal(report.result.raw,raw)
    assert.equal(report.result.actual,expected)
    assert.equal(bid.loss,profit<0)
    assert.equal(bid.lineProfit,profit)
  }
  assert.deepEqual([pairs.length,rawDirection,rawLoss],[8,6,5])
})
