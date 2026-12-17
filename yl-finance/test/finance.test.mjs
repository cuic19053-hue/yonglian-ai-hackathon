import test from 'node:test'
import assert from 'node:assert/strict'
import '../core.js'
import '../sheets.js'
const F=YLFinance,m='2026-11'
function resolved(){
  const b=F.sample()
  for (const r of F.calculate(b,m).pending) Object.assign(r.row.data,r.fix)
  b.rows.find(x=>x.id===175).ignored='重复，保留 #174'
  return b
}
test('无权重时原始账面仍扣全部费用，未分摊不冒充剔除，恢复可逆',()=>{
  const b=resolved(),start=F.calculate(b,m)
  b.weights.forEach(w=>w.area=0)
  const c=F.calculate(b,m)
  assert.equal(start.originalBookProfit,24381382)
  assert.equal(c.originalBookProfit,24381382)
  assert.equal(c.pool,17139948)
  assert.equal(c.total.bookProfit,32061382)
  assert.equal(c.total.profit,33321462)
  assert.equal(c.unallocated,7680000)
  assert.equal(c.profitDelta,8940080)
  assert.equal(c.residual,0)
  assert.equal(c.canConfirm,false)
  b.fees[0].reason='暂拟剔除'
  const z=F.calculate(b,m)
  assert.equal(z.fees[0].add,0)
  assert.equal(z.total.add,1260080)
  assert.deepEqual(z.total,c.total)
  assert.equal(z.canConfirm,false)
  const x=YLSheets.report(b,m),meta=Object.fromEntries(x.月报说明)
  assert.equal(meta.原始账面利润.fen,24381382)
  assert.equal(meta.管报减原始账面.fen,8940080)
  assert.equal(x.账管桥接.filter(r=>r[0].includes('F001')).length,1)
  assert.equal(x.费用分摊[1][10],'暂拟剔除')
  b.weights=resolved().weights
  const resumed=F.calculate(b,m)
  assert.equal(resumed.unallocated,0)
  assert.equal(resumed.total.add,8940080)
  assert.equal(resumed.originalBookProfit,c.originalBookProfit)
  b.fees[0].reason=''
  assert.deepEqual(F.calculate(b,m).total,start.total)
})
test('4 店同余加 1 分，按店名字序，换权重同总额仍记逐店差异',()=>{
  const b=resolved(),before=F.calculate(b,m)
  b.fees[1].basis='custom'
  b.weights.forEach(w=>w.custom=1)
  const after=F.calculate(b,m),f=after.fees[1]
  assert.equal(f.amount,4236817);assert.equal(f.weightTotal,4);assert.equal(f.extraCount,1)
  assert.equal(f.allocated,4236817)
  assert.deepEqual(f.parts.map(p=>p.floor),[1059204,1059204,1059204,1059204])
  assert.equal(f.parts.find(x=>x.rank===1).shop,'城南广场店')
  assert.equal(f.parts.find(x=>x.extra).value,1059205)
  assert.deepEqual(after.total,before.total)
  const event=F.movement(before,after)
  assert.equal(event.stores.length,4)
  assert.equal(event.stores.reduce((n,[,a,z])=>n+z-a,0),0)
  F.record(b,'调整分摊',undefined,false,event)
  const tables=YLSheets.report(JSON.parse(JSON.stringify(b)),m)
  assert.equal(tables.利润变动.length,6)
  assert.equal(tables.利润变动[1][5].fen,0)
  assert.equal(tables.费用分摊.find(r=>r[0]==='F002'&&r[4]==='城南广场店')[14],1059204)
})
test('剔除变动同时勾稽各店与总额，前后原始账面不变，重新剔除等于原结果',()=>{
  const b=resolved(),before=F.calculate(b,m)
  b.fees[4].reason=''
  const after=F.calculate(b,m),event=F.movement(before,after)
  assert.deepEqual(event.from,[24381382,0,1260080,25641462])
  assert.deepEqual(event.to,[24381382,0,0,24381382])
  for(const [shop,a,z] of event.stores){
    const part=before.fees[4].parts.find(x=>x.shop===shop)
    assert.equal(a-z,part.value)
    assert.equal(before.stores.find(x=>x.shop===shop).bookProfit,after.stores.find(x=>x.shop===shop).bookProfit)
  }
  b.fees[4].reason='合成政策复核'
  assert.deepEqual(F.calculate(b,m).total,before.total)
  assert.equal(F.movement(before,F.calculate(b,m)),null)
})
test('独立金额和权重序列，商余与排序复算，费用池逐项守恒',()=>{
  const b=resolved()
  for(let k=0;k<80;k++){
    b.fees[0].amount=99999999999-k*317
    b.weights.forEach((w,i)=>w.area=k%9===0?0:(i+17)*k%53)
    const c=F.calculate(b,m)
    assert.equal(c.originalBookProfit+c.profitDelta,c.total.profit)
    assert.equal(c.residual,0)
    for(const f of c.fees){
      assert.equal(f.amount,f.allocated+f.unallocated)
      if(!f.parts) continue
      const total=BigInt(f.weightTotal)
      for(const p of f.parts){
        assert.equal(BigInt(f.amount)*BigInt(p.weight),BigInt(p.floor)*total+BigInt(p.remainder))
        assert.equal(p.value,p.floor+Number(p.rank<=f.extraCount))
      }
    }
  }
})

test('九表工作簿两种粒度均按分可求和，不随门店数重复累计原始费用',()=>{
  for(const mode of ['normal','blocked','empty','initial']){
    const b=mode==='initial'?F.sample():resolved()
    if(mode==='blocked')b.weights.forEach(w=>w.area=0)
    if(mode==='empty')b.rows=[]
    const x=YLSheets.report(b,m),c=F.calculate(b,m)
    assert.equal(x.费用核对.length,b.fees.length+1)
    const total=(rows,i)=>rows.reduce((n,row)=>n+row[i].fen,0)
    assert.equal(total(x.费用核对.slice(1),2),17139948)
    assert.equal(total(x.费用分摊.slice(1),2),17139948)
    assert.equal(total(x.费用核对.slice(1),4),c.unallocated)
    for(const row of x.费用核对.slice(1)){
      const details=x.费用分摊.slice(1).filter(d=>d[0]===row[0])
      assert.equal(row[7].fen,0)
      for(const [i,j] of [[2,2],[3,7],[4,17],[5,8],[6,9]])assert.equal(total(details,j),row[i].fen)
    }
  }
})
