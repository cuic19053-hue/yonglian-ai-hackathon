import test from 'node:test'
import assert from 'node:assert/strict'
import '../core.js'
import '../sheets.js'
const F=YLFinance,X=YLSheets,m='2026-11'
function fixed(){
  const b=F.sample()
  for(const r of F.calculate(b,m).pending) Object.assign(r.row.data,r.fix)
  b.rows.find(x=>x.id===175).ignored='重复，保留 #174'
  return b
}
const get=(c,shop,day)=>c.coverage.days.find(x=>x.day===day&&x.shop===shop)

test('11 月固定基线 · 有效行不等于收齐，移走店、日、商品均阻止确认',()=>{
  const v=F.calculate(F.sample(),m).coverage
  assert.deepEqual([v.expected,v.available,v.complete,v.pending,v.missing],[120,120,117,3,0])
  for(const [scenario,ok,book,report,complete,missing] of [
    ['full',240,24381382,25641462,120,0],
    ['shop',180,17778462,19038542,90,30],
    ['day',238,24099592,25359672,119,1],
    ['sku',239,24235522,25495602,119,0]]){
    const b=fixed()
    b.rows=b.rows.filter(({data:d})=>d.shop!=='科创园店'||scenario==='full'||(scenario!=='shop'&&
      (d.day!==m+'-09'||(scenario==='sku'&&d.sku!=='YL-101'))))
    const c=F.calculate(b,m)
    assert.deepEqual([c.ok.length,c.pending.length,c.ignored,c.total.bookProfit,c.total.profit,c.total.add],
      [ok,0,1,book,report,1260080])
    assert.deepEqual([c.coverage.complete,c.coverage.missing,c.canConfirm],[complete,missing,scenario==='full'])
    assert.equal(c.coverage.absent.length,scenario==='shop'?1:0)
    if(scenario==='sku')assert.deepEqual(get(c,'科创园店',m+'-09').missingSkus,['YL-101'])
    for(const f of c.fees)assert.equal(F.sum(f.parts,'value'),f.amount)
  }
})
test('旧存档无日历、错月、损坏日历一律试算，不把未知当零或继承已确认',()=>{
  const b=fixed()
  F.record(b,'已确认','2026-12-01T00:00:00.000Z',true)
  const calendar=b.calendar
  for(const entry of [undefined,null,{...calendar,month:'2026-12'},{...calendar,shops:[]},{...calendar,source:''}]){
    b.calendar=entry
    const c=F.calculate(b,m)
    assert.equal(c.total.profit,25641462)
    assert.deepEqual([c.coverage.expected,c.coverage.missing,c.gaps,c.canConfirm,c.confirmed],[null,null,null,false,''])
    const report=X.report(b,m)
    assert.match(report.月报说明[0][1],/试算草稿/)
    assert.equal(Object.fromEntries(report.月报说明)['应交店日'],'待核')
    assert.equal(report.店日核对[1][3],'待核')
  }
})
test('营业日历校验与规范化，拒绝日期重叠、不可能日期、重复门店及重复商品',()=>{
  const cal=(open='全月',skus='')=>F.calendarFor(m,'排班',[{shop:' A ',open,skus}])
  assert.equal(cal('3，1-2,5').shops[0].open,'1-3,5')
  assert.equal(cal('1-30').shops[0].open,'全月')
  assert.equal(cal('停业').shops[0].open,'停业')
  for(const v of ['1-31','1-3,3','','0','12-9','1;4','03,','99'])assert.throws(()=>cal(v))
  assert.throws(()=>cal('1','1，1'))
  assert.throws(()=>F.calendarFor(m,'排班',[...cal().shops,{shop:'A',open:'1'}]),/重复门店/)
  assert.throws(()=>F.calendarFor(m,' ',cal().shops),/依据/)
  assert.throws(()=>F.openDays('29','2027-02'))
  assert.deepEqual(F.openDays('28-29','2028-02'),[28,29])
})
const feb='2028-02'
const day=(shop,day,units=0)=>({data:{shop,day,sku:'01',start:'10',incoming:String(units),units:String(units),end:'10',price:'0.11',sales:F.decimal(units*11),cost:'0.02'}})
function independent(){
  const b=F.blank()
  b.calendar=F.calendarFor(feb,'闰月合成排班',[{shop:'A',open:'28-29',skus:'01'},{shop:'B',open:'停业'},{shop:'C',open:'1'}])
  return F.merge(b,[day('A',feb+'-28',3),day('A',feb+'-29'),day('C',feb+'-01',1)].map(r=>({...r,raw:{...r.data},file:'模拟.csv',line:2})),'append',feb).book
}
test('闰月独立样例 · 停业免交、零销售有结存、全忽略及全待核的天不能冒充未交',()=>{
  const b=independent(),c=F.calculate(b,feb)
  assert.deepEqual([c.coverage.expected,c.coverage.available,c.coverage.complete,c.coverage.zero,c.total.sales,c.total.stock,c.canConfirm],[3,3,3,1,44,20,true])
  assert.equal(get(c,'A',feb+'-29').state,'zero')
  assert.equal(get(c,'B',feb+'-29').state,'closed')
  b.rows[1].ignored='已忽略'
  b.rows[2].data.sales='1'
  const x=F.calculate(b,feb)
  assert.equal(x.coverage.missing,0)
  assert.equal(x.coverage.ignored,1)
  assert.equal(x.coverage.pending,1)
  assert.equal(x.canConfirm,false)
  assert.equal(get(x,'A',feb+'-29').state,'ignored')
  assert.equal(get(x,'C',feb+'-01').state,'pending')
  b.rows=[]
  const z=F.calculate(b,feb)
  assert.deepEqual([z.coverage.absent.length,z.coverage.missing,z.canConfirm],[2,3,false])
})
test('名册外、停业冲突与跨月追加隔离，替换失败不改原账，忽略后可重新核对',()=>{
  const b=independent(),extra=[day('B',feb+'-01',8),day('D',feb+'-07',9),day('A','2028-03-01',6)]
  const saved=JSON.stringify(b)
  for(const mode of ['daily','month'])assert.throws(()=>F.merge(b,extra,mode,feb),/替换前/)
  const next=F.merge(b,extra,'append',feb).book,c=F.calculate(next,feb)
  assert.deepEqual([c.pending.length,c.coverage.unplaced.length,c.total.sales,c.canConfirm],[3,1,44,false])
  assert.equal(get(c,'B',feb+'-01').state,'conflict')
  assert.equal(get(c,'D',feb+'-07').state,'outside')
  assert.equal(JSON.stringify(b),saved)
  for(const r of c.pending)r.row.ignored='核实误报'
  assert.equal(F.calculate(next,feb).canConfirm,true)
})
test('无流水也能导出独立门店排班，零元与未交空白分开',async()=>{
  const b=independent()
  b.rows.pop()
  const tables=X.report(b,feb),list=tables.店日核对.slice(1)
  assert.equal(list.length,87)
  assert.equal(list.find(r=>r[4]==='未交')[8],'')
  assert.equal(list.find(r=>r[4]==='零销售')[8].fen,0)
  assert.equal(Object.fromEntries(tables.月报说明)['整店未交'],'C')
  const xml=await X.unzip(await X.xlsx(tables).arrayBuffer())
  assert.match(xml.get('xl/worksheets/sheet7.xml'),/2028-02-29/)
})

test('定向补交限店限日，缺编码、库存不平、误传和破坏原有效行均保留原账',()=>{
  const b=fixed(),target={shop:'科创园店',day:m+'-09'}
  const [a,z]=b.rows.filter(x=>x.data.shop===target.shop&&x.data.day===target.day)
  b.rows=b.rows.filter(x=>x!==a)
  const saved=JSON.stringify(b)
  const plan=(rows,mode='append')=>F.importPlan(b,rows,mode,m,target)
  assert.throws(()=>plan([b.rows[0]]),/不符/)
  assert.throws(()=>plan([a],'month'),/不能替换全月/)
  assert.throws(()=>plan([a],'daily'),/失去有效行/)
  assert.throws(()=>plan([{...a,data:{...a.data,end:'0'}}]),/库存|期末/)
  assert.throws(()=>plan([{...a,data:{...a.data,sku:'other'}}]),/必交|应交商品/)
  assert.throws(()=>plan([z]),/失去有效行/)
  assert.equal(JSON.stringify(b),saved)
  const res=plan([a])
  assert.equal(res.result.canConfirm,true)
  assert.equal(res.result.total.profit,25641462)
  assert.equal(res.book.rows.at(-1).batch,m+'-0242')
  assert.equal(X.report(res.book,m).日表追溯.at(-1).at(-2),m+'-0242')
  const generic=F.importPlan(b,[a],'daily',m)
  assert.equal(generic.losses.length,1)
  assert.equal(generic.losses[0].row.id,z.id)
})
test('逐店核对单定位异常、未交和重复编号，不导出别店、成本、费用和内部备注',()=>{
  const b=F.sample()
  b.rows=b.rows.filter(x=>x.data.shop!=='城南广场店'||x.data.day!==m+'-08')
  b.fees[0].reason='内部政策'
  const tables=X.storeTasks(b,m,'城南广场店')
  assert.equal(tables.补交清单.length,3)
  assert.equal(tables.待核原行.length,3)
  assert.equal(tables.待核原行[1].at(-1),'#175')
  assert.doesNotMatch(JSON.stringify(tables),/永联中心店|科创园店|滨江路店|单位成本|利润|租金|内部政策/)
  assert.match(JSON.stringify(tables),/2026-11-08/)
})

test('跨年名册仅取紧邻上月的店名，包含从未提交的店，不带入依据、营业日或必交编码',()=>{
  const b=F.blank()
  b.calendar=F.calendarFor('2026-12','临时营业',[{shop:'南店',open:'30-31',skus:'A'},{shop:'北店',open:'停业'}])
  const db={'2026-12':b}
  assert.deepEqual(F.previousRoster(db,'2027-01'),{month:'2026-12',sample:false,names:['南店','北店']})
  assert.equal(F.previousRoster(db,'2027-02'),null)
  b.calendar.month='2026-11'
  assert.equal(F.previousRoster(db,'2027-01'),null)
})
test('模板仅保留表头和映射，列序、同名不同映射、重复表头不得静默复用',()=>{
  const file=F.sourceFile('测试.csv',F.parseTable('日期,门店,商品编码,期初,入库,销量,期末,成交单价,收银小计,单位成本\n2026-12-01,测试店,X,3,1,2,2,1,2,1'))
  file.saveAs='品牌 v1'
  assert.throws(()=>F.templatePlan([file]),/补齐字段/)
  file.map.sales=8
  const templates=F.templatePlan([file])
  assert.deepEqual(Object.keys(templates[0]),['name','headers','map'])
  assert.doesNotMatch(JSON.stringify(templates),/测试店|测试.csv/)
  assert.equal(F.templatePlan([file],templates).length,1)
  const swapped={...file,headers:file.headers.toReversed()}
  assert.equal(F.sameHeader(file,swapped),false)
  assert.throws(()=>F.templatePlan([swapped],templates),/不会覆盖/)
  assert.throws(()=>F.templatePlan([{...file,map:{...file.map,cost:8,sales:9}}],templates),/已有不同/)
  assert.throws(()=>F.templateFrom({...file,headers:[...file.headers,'门店']},'重名'),/逐份映射/)
  assert.equal(templates[0].map.sales,8)
})
