import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'
import P from '../pack-trial.js'
const D=B.delivery,sku='YR-001'
function fixture(){
  const s=B.seed(),b=s.bids[0]
  const v={source:'模拟新单 · 第 2 行',price:'42.00',net:'7.15',from:s.month,to:s.month,
    plan:'模拟配送计划',method:'even',loads:'20'}
  const link=()=>B.linkBid(s,b.id,b.client,b.month,true)
  link()
  const calc=(patch={},id=sku)=>D.calculate(b.quote.data,id,{...v,...patch})
  const save=(patch={},id=sku)=>D.hand(s,b,id,{...v,...patch},true)
  const current=()=>D.list(s,b)[0]
  return {s,b,v,link,calc,save,current}
}

test('同一份 200 品 V1，对照首轮整月整箱，逐批多 19 箱转亏，整标仍有毛利',()=>{
  const {s,b,calc}=fixture(),before=structuredClone(s)
  const base=P.scope(s,sku),input=P.example(base.item,s.month)
  input.offer.net='7.15'
  input.whole=true
  const old=P.analyze(base,input).rows.find(r=>r.bid===b.id)
  const x=calc()
  const {count,revenue,cost,profit,low,margin}=b.quote.data
  assert.deepEqual([count,revenue,cost,profit,low,margin.toFixed(2)],[200,56442935,44361282,12081653,12,'21.41'])
  assert.deepEqual([old.boxes,old.lineProfit,old.total],[121,2640,11986253])
  assert.deepEqual([x.pool,x.pooled,x.boxes,x.profit,x.flip,x.total,x.rest,x.floor],[old.boxes,old.lineProfit,140,-77160,true,11906453,141,805])
  assert.equal(x.extra*x.boxPrice,79800)
  assert.deepEqual(x.batches[0],{weight:43,boxes:7,rest:7.05,spend:29400})
  assert.deepEqual(s,before)
})

test('保本净重与最高箱价按克、分逆推，边界前后一格，达标和保本独立',()=>{
  const {calc}=fixture()
  assert.equal(calc().minNet,7167)
  assert.equal(calc().maxPrice,3648)
  assert.equal(calc({net:'7.166'}).profit,-77160)
  const ok=calc({net:'7.167'})
  assert.deepEqual([ok.boxes,ok.profit,ok.flag],[120,6840,'低于警戒线'])
  assert.equal(calc({price:'36.48'}).profit,120)
  assert.equal(calc({price:'36.49'}).profit,-20)
  const high=calc({price:'99999.99',net:'0.001'})
  assert.equal(high.minNet,null)
  assert.equal(high.maxPrice,0)
  assert.ok(Number.isSafeInteger(high.spend))
  assert.equal(high.total<0,true)
})

test('反例与独立商品，整除时无增量，同样两批不一定同价',()=>{
  const {calc}=fixture()
  assert.equal(calc({loads:'1'}).profit,2640)
  const x=calc({net:'10',price:'32.00',loads:'29'},'YR-003')
  assert.deepEqual([x.qty,x.pool,x.boxes,x.profit,x.pooled,x.flag],[580,58,58,46980,46980,'本品达标'])
  assert.equal(calc({method:'list',loads:'430，430'}).profit,-1560)
  assert.equal(calc({method:'list',loads:'429\n431'}).profit,2640)
  assert.equal(calc({method:'list',loads:'429.999,430.001'}).boxes,122)
})

test('均分到克守恒，逆推净重对非均分与极端情况仍最小',()=>{
  const {calc}=fixture()
  for(const loads of ['1','3','17','20','31','62','860','1,859','0.001,858.999,1']){
    const method=+loads<=62?'even':'list'
    for(const price of ['0.01','4.2','42','75.88','9999']){
      const p={method,loads,price},x=calc(p)
      assert.equal(x.batches.reduce((n,l)=>n+Math.round(l.weight*1000),0),860000)
      assert.ok(x.extra>=0)
      if(x.minNet===null)assert.ok(calc({...p,net:'999.999'}).profit<0)
      else{
        assert.ok(calc({...p,net:String(x.minNet/1000)}).profit>=0)
        if(x.minNet>1)assert.ok(calc({...p,net:String((x.minNet-1)/1000)}).profit<0)
      }
    }
  }
  assert.deepEqual(calc({loads:'3'}).batches.map(r=>r.weight),[286.667,286.667,286.666])
})

test('缺件、异常月份、错单位、批量差一克等都不允许写入',()=>{
  const {b,save}=fixture()
  for(const patch of [{net:''},{price:'0'},{price:'5.012'},{net:'0.0001'},{plan:''},{source:' '},
    {from:'2027-01',to:'2027-01'},{from:'2026-11',to:'2026-10'},{loads:'0'},{loads:'63'},{loads:'4.2'},
    ...['430,429.999','860.001','430,,430','-1,861','1.0001,859','0,860'].map(loads=>({method:'list',loads}))]){
    assert.throws(()=>save(patch))
  }
  b.quote.data.lines[0][7]='筐'
  assert.throws(()=>save(),/公斤|关联/)
  assert.equal(b.deliveries,undefined)
})

test('人工交接，重复提交，改来源重交，退回保持待办，回签后撤回不复活旧单',()=>{
  const {s,b,v,save,current}=fixture()
  assert.throws(()=>D.hand(s,b,sku,v,false),/核对/)
  const a=save()
  v.net='7.15'
  assert.throws(()=>save(),/已交接/)
  assert.throws(()=>save({price:'42',net:'7.150',method:'list',loads:Array(20).fill('43').join('，')}),/已交接/)
  assert.throws(()=>save({net:'8'}),/修订/)
  assert.equal(a.input.net,'7.15')
  assert.throws(()=>D.respond(s,b,1,'return','',true),/填写/)
  D.respond(s,b,1,'return','退回重询',true)
  assert.equal(current().state,'退回采购重询')
  assert.throws(()=>D.respond(s,b,1,'reply','通过',true),/重复/)
  const next=save({source:'重询单 · 3 行',net:'7.167'})
  assert.equal(current().state,'待投标复核')
  assert.throws(()=>D.respond(s,b,1,'withdraw','旧单撤销',true),/变动/)
  D.respond(s,b,next.no,'reply','已核新单',true)
  assert.equal(current().state,'已回签')
  D.respond(s,b,next.no,'withdraw','依据有误',true)
  assert.equal(D.list(s,b).length,0)
  assert.equal(b.deliveries.length,2)
  assert.doesNotThrow(()=>B.validateArchive(JSON.parse(JSON.stringify(s))))
})

test('成本或版本、排期、经办人变化不继承意见。整标只替换当前品项',()=>{
  const {s,b,save,current,link}=fixture()
  save()
  D.respond(s,b,1,'reply','按单核对',true)
  const old=structuredClone(b.quote)
  b.due='2026-12-24'
  assert.match(current().state,/截标日/)
  b.due='2026-12-23'
  b.owner='模拟经办乙'
  assert.match(current().state,/负责人/)
  b.owner='林晓'
  B.adjust(s,sku,'5.94',860,'5.85')
  assert.match(current().state,/报价变动/)
  assert.throws(()=>save(),/复核/)
  link()
  assert.deepEqual(old,b.history[0])
  assert.match(current().state,/已换版/)
  save()
  assert.equal(current().r.rev,2)
  assert.equal(current().result.total,11906453)
  B.adjust(s,sku,'5.94',0,'5.85')
  link()
  assert.match(current().state,/未列本品/)
  assert.throws(()=>save(),/未列/)
  assert.doesNotThrow(()=>B.validateArchive(s))
})

test('核价跟随标书，切校月不串单，多品多标隔离，存档重新打开按原 V 核算',()=>{
  const {s,b,save,current}=fixture()
  save()
  save({net:'10',price:'32',loads:'29'},'YR-003')
  assert.equal(D.list(s,b).length,2)
  s.active='S2';s.month='2027-01'
  assert.equal(current().result.profit,46980)
  assert.equal(D.list(s,s.bids[1]).length,0)
  const fresh=B.validateArchive(JSON.parse(JSON.stringify(s)))
  assert.deepEqual(D.list(fresh,fresh.bids[0]),D.list(s,b))
  B.archiveQuote(b)
  b.client='S2'
  assert.deepEqual(D.list(s,b),[])
  b.client='S1';b.month='2027-01'
  assert.deepEqual(D.csvRows(s,b),[])
  assert.doesNotThrow(()=>B.validateArchive(s))
})

test('原版客版不变，内部组卷带批量、来源和状态，回签后须重导且防表格公式',()=>{
  const {s,b,save}=fixture(),before=B.quoteCSV(s)
  B.prepareAssembly(s,b)
  save({source:'=原行',plan:'+交货计划'})
  assert.equal(B.assemblyChanged(s,b),true)
  const file=B.prepareAssembly(s,b)
  assert.match(file.content,/'=原行/)
  assert.match(file.content,/'\+交货计划/)
  assert.match(file.content,/待投标复核/)
  assert.equal(D.csvRows(s,b)[0].length,D.csvRows(s,b)[1].length)
  assert.equal(B.assemblyChanged(s,b),false)
  D.respond(s,b,1,'return','退回询价',true)
  assert.equal(B.assemblyChanged(s,b),true)
  assert.match(B.checklist(s,b),/退回采购重询/)
  assert.equal(B.quoteCSV(s),before)
})

test('拒绝存档中缺失版本、伪造结论及不守恒的批次，兼容旧存档',()=>{
  const {s,save}=fixture()
  assert.doesNotThrow(()=>B.validateArchive(s))
  save()
  for(const change of [r=>r.rev=9,r=>r.input={...r.input,method:'list',loads:'859'},
    r=>r.reply={action:'pass',at:new Date().toISOString(),note:'模拟'},r=>r.no=44]){
    const swapped=structuredClone(s)
    change(swapped.bids[0].deliveries[0])
    assert.throws(()=>B.validateArchive(swapped))
  }
})
