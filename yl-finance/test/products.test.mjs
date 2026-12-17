import test from 'node:test'
import assert from 'node:assert/strict'
import '../core.js'
import '../sheets.js'

const F=YLFinance,X=YLSheets,m='2026-11',shop='南店'
const row=(day,sku,units=0,name=shop)=>[day,name,sku,5,units,units,5,10,units*10,4].join(',')
const load=(month,shops,lines)=>{
  const b=F.blank()
  b.calendar=F.calendarFor(month,'合成名册',shops)
  const csv=[F.keys.map(k=>F.fields[k][0]).join(','),...lines].join('\n')
  return F.merge(b,F.convert(F.sourceFile('合成.csv',F.parseTable(csv))),'append',month).book
}
const dates=Array.from({length:30},(_,i)=>F.dateAt(m,i+1))
const monthRule={shop,open:'全月',skus:'米,茶',periods:'糕,2026-11-01,2026-11-30'}
const complete=()=>load(m,[monthRule],dates.flatMap(d=>[row(d,'米',2),row(d,'茶'),row(d,'糕')]))
const gaps=calc=>calc.coverage.days.flatMap(d=>d.products.filter(p=>p.status==='缺品').map(p=>[d.shop,d.day,p.sku]))
const stats=c=>F.productStats(c.coverage.days)

test('30 店日同总额，原行抽去整月零值商品，清单与日报同时漏配则无法识别',()=>{
  const b=complete(),before=F.calculate(b,m)
  assert.equal(before.canConfirm,true)
  assert.equal(stats(before).zero,60)
  b.rows=b.rows.filter(r=>r.data.sku!=='糕')
  const after=F.calculate(b,m)
  for(const calc of [before,after]){
    assert.deepEqual(calc.coverage.days.map(d=>d.sales),Array(30).fill(2000))
    assert.equal(calc.coverage.missing,0)
    assert.equal(calc.coverage.available,30)
    assert.equal(calc.total.sales,60000)
    assert.equal(calc.total.profit,36000)
  }
  assert.deepEqual([stats(after).required,stats(after).zero,after.canConfirm],[90,30,false])
  assert.deepEqual(gaps(after),dates.map(d=>[shop,d,'糕']))
  b.calendar.shops[0].periods=''
  const blind=F.calculate(b,m)
  assert.deepEqual([stats(blind).required,gaps(blind).length,blind.canConfirm],[60,0,true])
  b.calendar.shops[0].skus=''
  const unknown=F.calculate(b,m)
  assert.deepEqual([stats(unknown).noList,stats(unknown).required,gaps(unknown).length],[30,0,0])
  assert(unknown.coverage.days.every(d=>d.products.every(p=>p.status==='未配置')))
})

test('清单按营业日取交集，整店只按店日追，闭店免交，模板使用当日范围',()=>{
  const b=complete()
  b.calendar.shops[0].periods='糕,2026-11-16,2026-11-29'
  b.rows=[]
  const c=F.calculate(b,m)
  assert.deepEqual([c.coverage.absent.length,c.coverage.missing,gaps(c).length,stats(c).required],[1,30,0,0])
  const tasks=X.storeTasks(b,m,shop)
  assert.equal(tasks.商品核验.length,1)
  assert.equal(tasks.补交清单[15][5],'米、茶')
  assert.equal(tasks.补交清单[16][5],'米、茶、糕')
  assert.equal(tasks.补交清单[30][5],'米、茶')
  b.calendar.shops[0].open='停业'
  assert.equal(F.calculate(b,m).coverage.expected,0)
})

test('同店同日既有金额异常又缺另一品，单店文件分开追补与核原单，不泄露别店',()=>{
  const b=F.sample()
  b.calendar.shops[0].periods='\n糕-试点,2026-11-17,2026-11-18'
  const c=F.calculate(b,m)
  assert.equal(stats(c).missing,2)
  const t=X.storeTasks(b,m,'永联中心店')
  const mixed=t.补交清单.find(x=>x[2]==='2026-11-18')
  assert.equal(mixed[5],'糕-试点')
  assert.equal(mixed[7],'YL-208')
  const item=t.商品核验.find(x=>x[1]==='2026-11-18'&&x[2]==='糕-试点')
  assert.match(item[4],/分期第 2 行/)
  assert.equal(item[5],'')
  assert.match(item[6],/#35 .*第 2 行/)
  assert.doesNotMatch(JSON.stringify(t),/科创园店|单位成本|利润|租金/)
  const main=X.report(b,m).店日核对
  assert.equal(main[16][9],'YL-101,YL-208')
  assert.equal(main[17][9],'YL-101,YL-208,糕-试点')
  assert.match(main[17][12],/糕-试点 缺品/)
  assert.equal(main[0].length,15)
  assert.equal(main[0].at(-1),'月结状态')
})

test('仅末日需要糕，同样日报下按全月追 30 天，按分期只追 1 天，补对应行后核平',()=>{
  const b=complete(),last=b.rows.at(-1)
  b.rows=b.rows.filter(r=>r.data.sku!=='糕')
  const expectations=['米,茶,糕','米,茶']
  for(const [i,skus] of expectations.entries()){
    b.calendar.shops[0]={shop,open:'全月',skus,periods:i?'糕,2026-11-30,2026-11-30':''}
    const c=F.calculate(b,m),reported=gaps(c)
    assert.equal(c.coverage.missing,0)
    assert.equal(reported.filter(x=>x[1]===dates.at(-1)).length,1)
    assert.equal(reported.filter(x=>x[1]!==dates.at(-1)).length,i?0:29)
    assert.equal(stats(c).required,i?61:90)
    assert.equal(c.canConfirm,false)
  }
  const target={shop,day:dates.at(-1)}
  const fixed=F.importPlan(b,[last],'append',m,target)
  assert.equal(fixed.result.canConfirm,true)
  assert.equal(stats(fixed.result).zero,31)
  assert.equal(fixed.result.total.sales,60000)
})

test('分期与固定冲突、边界相交、错日、逆序及缺列拒绝，损坏旧档不沿用确认',()=>{
  const b=complete()
  b.confirmed='曾经确认'
  for(const [periods,re] of [
    ['米,2026-11-01,2026-11-30',/已列为每日/],
    ['糕,2026-11-10,2026-11-30\n糕,2026-10-28,2026-11-10',/重叠/],
    ['糕,2026-11-01,2026-11-31',/日期/],
    ['糕,2026-11-03,2026-11-02',/起日/],
    ['糕,2026-11-03',/编码/]
  ]){
    b.calendar.shops[0].periods=periods
    assert.throws(()=>F.calendarFor(m,'排班',b.calendar.shops),re)
    const c=F.calculate(b,m)
    assert.match(c.coverage.error,re)
    assert.equal(c.confirmed,'')
  }
})

test('有效零售出、零价正销量、销售冲突、忽略、期外有报和分期中断分开',()=>{
  const b=load(m,[{shop,open:'1-8',skus:'米',periods:'糕\t2026-11-02\t2026-11-05\n糕,2026-11-07,2026-11-07'}],
    [...dates.slice(0,8).map(d=>row(d,'米',1)),...dates.slice(0,5).map(d=>row(d,'糕'))])
  Object.assign(b.rows[10].data,{price:'0',units:'1',incoming:'1'})
  b.rows[11].data.sales='5'
  b.rows[12].ignored='错误录入'
  const c=F.calculate(b,m)
  assert.deepEqual(c.coverage.days.slice(0,8).map(d=>d.products.find(p=>p.sku==='糕').status),
    ['期外有报','零售出','已报','待核','已忽略','期间停报','缺品','停售'])
  assert.deepEqual(gaps(c),[[shop,'2026-11-07','糕']])
  assert.equal(c.pending.length,1)
  assert.equal(c.canConfirm,false)
  assert.equal(stats(c).outside,1)
})

test('独立变体 · 跨年分期、同编码不同店、年初休店与停售，不让乙店的零值抵销甲店缺行',()=>{
  const month='2027-01',ds=[1,2,3,4,5].map(i=>F.dateAt(month,i))
  const b=load(month,[
    {shop:'甲',open:'1,3-5',skus:'水',periods:'001,2026-12-29,2027-01-03'},
    {shop:'乙',open:'1-5',skus:'水',periods:'001,2027-01-03,2027-02-02'}
  ],[...ds.filter((_,i)=>i!==1).map(d=>row(d,'水',1,'甲')),row(ds[0],'001',0,'甲'),
    ...ds.map(d=>row(d,'水',1,'乙')),...ds.slice(2).map(d=>row(d,'001',0,'乙'))])
  const c=F.calculate(b,month)
  assert.deepEqual([c.coverage.available,c.coverage.expected,c.coverage.missing],[9,9,0])
  assert.deepEqual(gaps(c),[['甲',ds[2],'001']])
  assert.deepEqual([stats(c).required,stats(c).zero],[14,4])
  const products=c.coverage.days.flatMap(d=>d.products)
  assert.equal(products.filter(p=>p.status==='未上架').length,2)
  assert.equal(products.filter(p=>p.status==='停售').length,2)
  const fixed=structuredClone(b)
  for(const s of fixed.calendar.shops){s.periods='';s.skus='水,001'}
  assert.equal(gaps(F.calculate(fixed,month)).length,5)
})
