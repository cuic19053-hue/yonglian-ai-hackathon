import test from 'node:test'
import assert from 'node:assert/strict'
import '../core.js'
import '../sheets.js'

const F=globalThis.YLFinance, X=globalThis.YLSheets, m='2026-11'
const base={day:m+'-01',shop:'甲店',sku:'001',start:'14',incoming:'2',units:'5',end:'11',price:'3.33',sales:'16.65',cost:'1.23'}
const row=(id,fields={})=>{
  const raw={...base,...fields}
  return {id,raw,data:{...raw},line:id+1,file:'合成.csv'}
}
const make=(...rows)=>({...F.blank(),rows,next:rows.length+1})
const fee=(basis,amount=101)=>({id:'F001',name:'合成费用',amount,basis,reason:''})
const amounts=parts=>Object.fromEntries(parts.map(p=>[p.shop,p.value]))
const resolveExample=()=>{
  const b=F.sample()
  const c=F.calculate(b,m)
  for (const r of c.pending) Object.assign(r.row.data,r.fix)
  b.rows.find(x=>x.id===175).ignored='重复，保留 #174'
  return b
}

test('人民币解析按字符串构造分，拒绝隐式四舍五入、负数、指数、非法分组与越界',()=>{
  for(const [value,n] of [['0',0],['0.1',10],['0.29',29],['￥ 1,234.56',123456],['999999999.99',99999999999]]){
    assert.equal(F.money(value),n)
    assert.equal(F.money(F.decimal(n)),n)
  }
  for(const value of ['',null,NaN,'0.009','12..01','-1','1e2','1234,000','1000000000','1,2','12元']) assert.equal(F.money(value),null)
  assert.equal(F.decimal(-5),'-0.05')
  assert.equal(F.ratio(1,32),'3.13%')
  assert.equal(F.ratio(-1,32),'−3.13%')
  assert.equal(F.ratio(1,0),'—')
  assert.equal(F.ratio(499999999995000,1),'49999999999500000.00%')
})

test('日期归一、闰月、Excel 日期序号与越月判断',()=>{
  for(const date of ['2026/11/1','2026.11.01','20261101','2026年11月1日','2026-11-01']) assert.equal(F.normalizeDate(date),m+'-01')
  assert.equal(F.normalizeDate('45292'),'2024-01-01')
  assert.ok(F.validDate('2024-02-29','2024-02'))
  for(const day of ['2026-11-00','2026-11-31','2026-12-01','2025-11-01','bad']) assert.equal(F.validDate(day,m),false)
  assert.equal(F.validPeriod('2026-13'),false)
})

test('CSV/TSV 兼容 BOM、换行、引号、逗号、空行，保留物理行号',()=>{
  const csv='\uFEFF日期,门店,数值\r\n"2026-11-01","湖,畔""店\n二层","1,000.00"\r\n\r\n11,乙,22'
  const a=F.parseTable(csv)
  assert.equal(a.length,3)
  assert.deepEqual(a[1],{line:2,cells:['2026-11-01','湖,畔"店\n二层','1,000.00']})
  assert.equal(a[2].line,5)
  assert.deepEqual(F.parseTable('a\tb\nc\td')[1].cells,['c','d'])
  assert.throws(()=>F.parseTable('a,b\n"c,d'),/未闭合/)
  assert.throws(()=>F.parseTable('a,b\n"c"X,d'),/多余字符/)
  assert.throws(()=>F.sourceFile('a',F.parseTable('a,b\n1,2,3')),/多余列/)
})

test('列顺序、别名和单位自动识别，歧义和复用列要求人工映射',()=>{
  const table=F.parseTable('店名,日期,SKU,入库,销售数,期末,期初,单价（元）,实收金额,进价\n甲店,2026/11/1,001,2,5,11,14,3.33,16.65,1.23')
  const file=F.sourceFile('甲.csv',table)
  const [r]=F.convert(file)
  assert.deepEqual(r.data,base)
  assert.equal(r.raw.day,'2026/11/1')
  assert.equal(r.line,2)
  table[0].cells.push('净销售额')
  const ambiguous=F.sourceFile('歧义',table)
  assert.equal(ambiguous.map.sales,-1)
  assert.throws(()=>F.convert(ambiguous),/补齐/)
  ambiguous.map.sales=ambiguous.map.cost
  assert.throws(()=>F.convert(ambiguous),/一次/)
  ambiguous.map.sales=8
  assert.deepEqual(F.convert(ambiguous)[0].data,base)
})

test('按店日替换所有 SKU，不动其他门店和日期，错误替换原子失败',()=>{
  const b=make(row(1),row(2,{sku:'002'}),row(3,{shop:'乙'}),row(4,{day:m+'-02'}))
  b.confirmed='2026-12-01'
  const incoming=[row(1,{sku:'003',day:'2026/11/1'})]
  const daily=F.merge(b,incoming,'daily',m)
  assert.equal(daily.removed,2)
  assert.deepEqual(daily.book.rows.map(r=>r.id),[3,4,5])
  assert.equal(daily.book.confirmed,'')
  assert.equal(F.merge(b,incoming,'month',m).removed,4)
  assert.equal(F.merge(b,incoming,'append',m).removed,0)
  assert.throws(()=>F.merge(b,[row(2,{shop:''})],'daily',m),/替换前/)
  assert.throws(()=>F.merge(b,[row(2,{day:'2025-11-01'})],'month',m),/替换前/)
  assert.throws(()=>F.merge(b,Array(5000).fill(incoming[0]),'append',m),/5000/)
  assert.equal(b.rows.length,4)
  assert.ok(b.confirmed)
})

test('查重以店、日和商品为键，跨文件重复全隔离，忽略和恢复可逆',()=>{
  const b=make(row(1),row(2,{day:'2026/11/1',shop:' 甲店 '}),row(3,{shop:'乙店'}),row(4,{sku:'002'}))
  b.rows[1].file='补录.csv'
  const c=F.calculate(b,m)
  assert.equal(c.pending.length,2)
  assert.deepEqual(c.pending[0].peers,[2])
  assert.equal(c.ok.length,2)
  assert.equal(c.total.sales,3330)
  assert.equal(c.canConfirm,false)
  b.rows[1].ignored='重复'
  assert.equal(F.calculate(b,m).total.sales,4995)
  delete b.rows[1].ignored
  assert.deepEqual(F.calculate(b,m).total,c.total)
})

test('销售、库存双重冲突会同时报告，修正不改原始值',()=>{
  const b=make(row(1,{sales:'0.01',end:'0'}))
  const c=F.calculate(b,m)
  assert.equal(c.total.sales,0)
  assert.deepEqual(c.pending[0].fix,{sales:'16.65',end:'11'})
  Object.assign(b.rows[0].data,c.pending[0].fix)
  const result=F.calculate(b,m)
  assert.equal(result.total.sales,1665)
  assert.equal(result.total.cogs,615)
  assert.equal(result.total.stock,11)
  assert.equal(b.rows[0].raw.sales,'0.01')
})

test('连续日核对衔接，跨日缺口不伪造库存，月末取每店每商品最后有效值',()=>{
  const b=make(row(1,{day:m+'-02'}),row(2),row(3,{sku:'002'}))
  const a=F.calculate(b,m)
  assert.deepEqual(a.pending[0].fix,{start:'11',end:'8'})
  assert.equal(a.pending[0].issues[0].kind,'衔接')
  Object.assign(b.rows[0].data,a.pending[0].fix)
  assert.equal(F.calculate(b,m).total.stock,19)
  b.rows[0].data={...base,day:m+'-30'}
  b.calendar=F.calendarFor(m,'合成排班',[{shop:'甲店',open:'全月'}])
  const c=F.calculate(b,m)
  assert.equal(c.pending.length,0)
  assert.equal(c.early,1)
  assert.equal(c.gaps,28)
  assert.equal(c.total.stock,22)
})

test('坏日期、负数、空字段、小数件数、负结存和越界金额均隔离',()=>{
  for (const invalid of [{day:'2026-12-01'},{sku:''},{units:'-1'},{incoming:'3.1'},{end:'-1'},{start:' '},{price:'5.555'},{sales:'abc'},{cost:'999999999.99'}]){
    const c=F.calculate(make(row(1,invalid)),m)
    assert.equal(c.ok.length,0);assert.equal(c.canConfirm,false);assert.equal(c.total.sales,0)
  }
  const impossible=F.calculate(make(row(1,{start:'0'})),m)
  assert.equal(impossible.pending[0].fix.end,undefined)
  assert.equal(F.calculate(F.blank(),m).canConfirm,false)
})

test('最大余数法逐分守恒，同余按店名字序，输入顺序不影响分配',()=>{
  const entries=['C','B','A'].map(shop=>({shop,weight:1}))
  assert.deepEqual(amounts(F.split(100,entries)),{A:34,B:33,C:33})
  assert.deepEqual(amounts(F.split(2,entries.reverse())),{A:1,B:1,C:0})
  assert.deepEqual(amounts(F.split(2,[{shop:'A',weight:0},{shop:'B',weight:999}])),{A:0,B:2})
  assert.equal(F.split(1,[{shop:'A',weight:0}]),null)
  assert.throws(()=>F.split(-10,entries),/非负/)
  assert.throws(()=>F.split(10,[{shop:'A',weight:1.1}]),/安全整数/)
})

test('金额乘权重远超 Number 安全范围仍按精确余数分配',()=>{
  const entries=[{shop:'A',weight:300000000000001},{shop:'B',weight:300000000000002},{shop:'C',weight:300000000000003}]
  assert.deepEqual(amounts(F.split(99999999998,entries)),{A:33333333332,B:33333333333,C:33333333333})
  for(let n=1;n<150;n++){
    const amount=99999999999-n
    const stores=Array.from({length:n%13+1},(_,i)=>({shop:String(i),weight:(i+1)*13453*n}))
    const parts=F.split(amount,stores)
    assert.equal(F.sum(parts,'value'),amount)
    const total=BigInt(F.sum(stores,'weight'))
    for(const p of parts){
      const floor=Number(BigInt(p.weight)*BigInt(amount)/total)
      assert.equal(p.value,floor+(p.extra?1:0))
    }
  }
})

test('五种分摊依据各自生效，零权重不回退，阻止月结',()=>{
  const b=make(row(1,{shop:'A'}),row(2,{shop:'B',units:'10',end:'6',price:'6.66',sales:'66.60'}))
  b.calendar=F.calendarFor(m,'合成排班',['A','B'].map(shop=>({shop,open:'1'})))
  b.weights=[{shop:'A',area:3,custom:0},{shop:'B',area:1,custom:1}]
  for(const [basis,expected] of Object.entries({sales:20,area:75,units:33,equal:50,custom:0})){
    b.fees=[fee(basis,100)]
    const c=F.calculate(b,m)
    assert.equal(c.stores.find(s=>s.shop==='A').fee,expected)
    assert.equal(c.total.bookFee,100);assert.equal(c.unallocated,0);assert.ok(c.canConfirm)
  }
  b.weights=[]
  const c=F.calculate(b,m)
  assert.equal(c.unallocated,100);assert.equal(c.total.bookFee,0)
  assert.equal(c.blocked.length,1);assert.equal(c.canConfirm,false)
})

test('剔除可逆，账面不变，亏损和零销售仍能桥接到分',()=>{
  const b=make(row(1,{price:'0',sales:'0'}))
  b.fees=[fee('equal')]
  const before=F.calculate(b,m)
  assert.equal(before.total.profit,-716)
  b.fees[0].reason='一次性活动'
  const after=F.calculate(b,m)
  assert.equal(after.total.bookProfit,before.total.bookProfit)
  assert.equal(after.total.profit,-615)
  assert.equal(after.total.add,101)
  assert.equal(after.bridge,true)
  b.fees[0].reason=''
  assert.deepEqual(F.calculate(b,m).total,before.total)
})

test('样例异常预演仅计算不落账，与逐行人工修正后的全店和各店一致',()=>{
  const b=F.sample(), saved=JSON.stringify(b)
  const {before,after,edits,excluded}=F.impact(b,m)
  assert.equal(JSON.stringify(b),saved)
  assert.equal(before.records.length,241);assert.equal(before.pending.length,4)
  assert.equal(before.total.profit,25071072)
  assert.equal(edits,2);assert.equal(excluded,1)
  const c=F.calculate(resolveExample(),m)
  assert.deepEqual(c.total,after.total)
  assert.deepEqual(c.stores,after.stores)
  assert.equal(c.total.sales,127635050)
  assert.equal(c.total.profit,25641462)
  assert.equal(c.total.bookProfit,24381382)
  assert.equal(c.total.add,1260080)
  assert.equal(c.ok.length,240)
  assert.ok(c.canConfirm)
  for (const s of c.stores) assert.equal(s.bookProfit+s.add,s.profit)
  for (const f of c.fees) assert.equal(f.amount,F.sum(f.parts,'value'))
})

test('重复键有事实冲突时不自动选边，仍隔离',()=>{
  const b=make(row(1),row(2,{price:'4.00',sales:'20.00'}))
  const v=F.impact(b,m)
  assert.equal(v.excluded,0);assert.equal(v.after.pending.length,2)
  assert.equal(v.after.total.sales,0)
})

test('确认时间与撤销记录持久化，任何再编辑都会撤销确认',()=>{
  const b=resolveExample()
  F.record(b,'月结','2026-12-01T00:00:00.000Z',true)
  const resume=JSON.parse(JSON.stringify(b))
  assert.equal(resume.confirmed,b.confirmed)
  F.record(resume,'修改费用')
  assert.equal(resume.confirmed,'')
  assert.match(resume.history.at(-1).text,/撤销月结/)
})

test('工作簿含九张表，追溯到原行和改前值，导入字符串不会写成 Excel 公式',async()=>{
  const b=resolveExample()
  b.rows[0].file='=1+2 & <test>.csv'
  const tables=X.report(b,m)
  assert.equal(Object.keys(tables).length,9)
  assert.equal(tables.日表追溯.length,242)
  assert.ok(tables.日表追溯[36].includes('8703.10'))
  assert.ok(tables.日表追溯[36].includes('8375.00'))
  assert.equal(tables.账管桥接.at(-1)[1].fen,0)
  const blob=X.xlsx(tables)
  const decoded=await X.unzip(await blob.arrayBuffer())
  assert.equal(decoded.size,11)
  const trace=decoded.get('xl/worksheets/sheet5.xml')
  assert.match(trace,/=1\+2 &amp; &lt;test&gt;/)
  assert.doesNotMatch(trace,/<f[ >]/)
  assert.match(decoded.get('xl/worksheets/sheet2.xml'),/<v>256414.62<\/v>/)
  assert.match(decoded.get('xl/worksheets/sheet1.xml'),/试算草稿/)
  await assert.rejects(X.unzip(new ArrayBuffer(30)),/XLSX/)
})

test('三份不同列序的演示更正表按店日批量替换，结果等同人工逐行修复',async()=>{
  const {readFile,readdir}=await import('node:fs/promises')
  const dir=new URL('../examples/',import.meta.url)
  const rows=[]
  for(const name of (await readdir(dir)).filter(n=>n.endsWith('.csv')).sort()){
    const file=F.sourceFile(name,F.parseTable(await readFile(new URL(name,dir),'utf8')))
    if(name.startsWith('02')){
      assert.equal(file.map.sales,-1)
      file.map.sales=file.headers.indexOf('收银小计')
    }
    rows.push(...F.convert(file))
  }
  assert.equal(rows.length,6)
  const {book,removed}=F.merge(F.sample(),rows,'daily',m)
  assert.equal(removed,7)
  const c=F.calculate(book,m)
  assert.equal(c.pending.length,0)
  assert.equal(c.records.length,240)
  assert.deepEqual(c.total,F.calculate(resolveExample(),m).total)
})
