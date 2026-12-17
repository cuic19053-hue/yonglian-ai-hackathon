import test from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import R from '../reports.js'

const actor='模拟经办',consent={actor,note:'模拟清单 H-07',confirm:true}
const subject=x=>x.docs.find(d=>d.type==='主体资质')
const edit=(s,x,patch)=>C.updateDoc(s,x,'主体资质',{...subject(x),...patch,actor})
const trip=(id,eta,sku='veg',use='拟用原证',channel=C.channels[0])=>({id,eta,sku,channel,use,temporary:true})
function setup(){
  const s=C.seed(),[b,tom,c,d]=C.batchesOf(s,'GY-001')
  edit(s,b,{scope:'上海青、番茄'})
  const plan={scope:'上海青',effective:'2026-12-18',rows:[
    trip('ZT-01','2026-12-17'),trip('ZT-02','2026-12-18'),trip('ZT-03','2026-12-20'),
    trip('ZT-04','2026-12-19','tom'),trip('ZT-05',''),trip('ZT-06','2026-12-20','tom','独立用证')
  ]}
  return {s,b,tom,c,d,plan}
}
// 先独立列出应交批号，再比较各方法的集合。总量相等不能代替逐批命中。
function checkSets(out,expected,all,dateOnly){
  const actual=out.rows.filter(r=>['拟核新证','范围缺口','待核实'].includes(r.group)).map(r=>r.id)
  assert.deepEqual(actual,expected)
  assert.equal(out.queue,expected.length)
  for(const [ids,summary] of [[all,out.all],[dateOnly,out.byDate]]){
    assert.equal(summary.total,ids.length)
    assert.deepEqual(summary.extra,ids.filter(id=>!expected.includes(id)))
    assert.deepEqual(summary.missed,expected.filter(id=>!ids.includes(id)))
  }
}
test('六批核对生效前、当天、之后、缩范围、日期缺口、独立证明，改一天仅变一批',()=>{
  const {s,b,plan}=setup(),initial=JSON.stringify({s,plan})
  const out=C.previewTransit(s,b,plan)
  const ids=['ZT-01','ZT-02','ZT-03','ZT-04','ZT-05','ZT-06']
  checkSets(out,['ZT-02','ZT-03','ZT-04','ZT-05'],ids,['ZT-02','ZT-03','ZT-04','ZT-06'])
  assert.deepEqual(out.rows.map(r=>r.group),['生效前','拟核新证','拟核新证','范围缺口','待核实','独立用证'])
  assert.deepEqual(out.rows.map(r=>r.timing),['生效前','生效日','生效后','生效后','缺日期','生效后'])
  assert.match(out.rows[3].action,/番茄.*补证/)
  assert.match(out.rows[4].action,/采购补/)
  const later=C.previewTransit(s,b,{...plan,effective:'2026-12-19'})
  checkSets(later,['ZT-03','ZT-04','ZT-05'],ids,['ZT-03','ZT-04','ZT-06'])
  assert.deepEqual(later.rows.filter((r,i)=>r.group!==out.rows[i].group).map(r=>r.id),['ZT-02'])
  assert.equal(JSON.stringify({s,plan}),initial)
})
test('来源按登记关系，未列入批次不进分母，无预计日不能借用入库日，保留未结客诉',()=>{
  const {s,b,tom,c,d,plan}=setup()
  C.shareCredential(s,b,[tom.id,c.id],consent)
  const before=JSON.stringify(s)
  const result=C.previewTransit(s,c,{...plan,rows:[{id:b.id},{id:tom.id,eta:plan.effective},{id:d.id,eta:plan.effective}]})
  assert.deepEqual(result.rows.map(r=>r.group),['待核实','范围缺口','独立用证'])
  assert.equal(result.total,3)
  assert.equal(result.rows[0].eta,'')
  assert.deepEqual(result.rows[0].tickets,['KS-261215-02'])
  assert.match(result.rows[0].relation,/登记共用.*GZ-1/)
  assert.equal(result.src.group,'GZ-1')
  assert.equal(JSON.stringify(s),before)
})
test('单批退出组后按现证重算，旧同号变更线索未处理时留人工判断',()=>{
  const {s,b,tom,c,d,plan}=setup()
  C.shareCredential(s,b,[tom.id,c.id],consent)
  edit(s,d,{no:subject(b).no})
  const rows=[b,tom,c,d].map(x=>({id:x.id,eta:plan.effective}))
  for(const [action,x,no] of [['单批改证',tom,'TOM-NEW'],['共同换证',b,'ZZ-NEW']]){
    const data={...subject(x),...consent,action,no}
    C.renewCredential(s,x,data,C.previewRenewal(s,x,data))
  }
  const result=C.previewTransit(s,b,{...plan,rows})
  assert.deepEqual(result.rows.map(r=>r.group),['拟核新证','独立用证','拟核新证','待核实'])
  assert.match(result.rows[3].relation,/HZ-/)
  assert.equal(result.src.edition,2)
})
test('旧证截止当天与到期空档分列，错误日、过期计划、原证未核、缺件均不静默排除',()=>{
  const {s,b,plan}=setup()
  const empty=C.addBatch(s,{id:'YR-261215-09',vendor:b.vendor,sku:b.sku,channel:b.channel,actor})
  const rows=[trip('A','2026-12-29'),trip('B','2026-12-30'),trip('C','2026-02-29'),trip('D','2026-12-14'),{id:empty.id,eta:'2027-01-02'}]
  const result=C.previewTransit(s,b,{...plan,effective:'2027-01-01',rows})
  assert.deepEqual(result.rows.map(r=>r.group),['生效前','待核实','待核实','待核实','待核实'])
  assert.match(result.rows[1].action,/起止日外/)
  assert.match(result.rows[2].timing,/日期无效/)
  assert.match(result.rows[3].action,/预计日已过/)
  assert.match(result.rows[4].relation,/缺主体证号/)
  edit(s,b,{source:'来源存疑'})
  assert.equal(C.previewTransit(s,b,plan).rows[0].group,'待核实')
  assert.throws(()=>C.previewTransit(s,empty,plan),/来源批次/)
})
test('拒绝非法输入、跨供方、伪造登记关系、归一化重复和临时号撞台账，完全只读',()=>{
  const {s,b,tom,plan}=setup(),before=JSON.stringify(s)
  for(const [patch,re] of [
    [{effective:'2026-02-29'},/拟生效日/],[{scope:'、,  '},/适用范围/],[{rows:[]},/选入/],
    [{rows:[{id:'YR-261215-02'}]},/供方/],[{rows:[trip('A',''),trip('ａ','')]},/重复/],
    [{rows:[trip(tom.id,'')]},/已有台账/],[{rows:[trip('A','','bad')]},/核对商品/],
    [{rows:[trip('<img>','')]},/批号须/],[{rows:[{id:'NO-LOT'}]},/未登记/]
  ])assert.throws(()=>C.previewTransit(s,b,{...plan,...patch}),re)
  const out=C.previewTransit(s,b,{...plan,rows:[{id:tom.id,eta:plan.effective,sku:'veg',use:'拟用原证'}]})
  assert.equal(out.rows[0].group,'独立用证')
  assert.equal(out.rows[0].product,'番茄')
  assert.equal(JSON.stringify(s),before)
})
test('不将近似词视为覆盖，临时关系不明留待核，TXT 可按清单回溯且不注入额外行',()=>{
  const {s,b,plan}=setup()
  plan.scope='上海青苗、番茄'
  plan.ref='合成 H17\n错误分行'
  plan.rows.push(trip('UNKNOWN','2026-12-17','veg','关系待核'))
  const out=C.previewTransit(s,b,plan)
  assert.equal(out.rows[1].group,'范围缺口')
  assert.equal(out.rows[3].group,'拟核新证')
  assert.equal(out.rows[6].group,'待核实')
  const text=R.transitText(out,'模拟')
  assert.match(text,/合成 H17 错误分行/)
  assert.match(text,/ZZ-261215-01 R2/)
  assert.match(text,/ZT-05.*待补/)
  assert.match(text,/清单.*7 批/)
  assert.equal(text.match(/人工意见/g).length,7)
  assert.match(text,/不认定法规效力/)
})

test('留出变体 · 另一供方草莓跨年到货，采用各自预计日适用的零售标准，预约队列仍在',()=>{
  const s=C.seed(),[b]=C.batchesOf(s,'GY-004')
  edit(s,b,{scope:'草莓、冷藏草莓'})
  const key=C.ruleKey(b)
  C.updateRule(s,b,{...s.rules[key],scope:'冷藏草莓',version:'V2.0',effective:'2027-01-01',actor})
  const dates=['2026-12-30','2026-12-31','','2027-01-01','2027-01-02']
  const rows=dates.map((date,i)=>trip('R-'+(i+1),date,'berry',i===4?'独立用证':'拟用原证',b.channel))
  const before=JSON.stringify(s)
  const out=C.previewTransit(s,b,{scope:'草莓',effective:'2026-12-31',rows})
  checkSets(out,['R-2','R-3','R-4'],['R-1','R-2','R-3','R-4','R-5'],['R-2','R-4','R-5'])
  assert.deepEqual(out.rows.map(r=>r.group),['生效前','拟核新证','待核实','范围缺口','独立用证'])
  assert.equal(out.rows[1].rule,'V1.0')
  assert.equal(out.rows[3].rule,'V2.0')
  assert.match(R.transitBasis(out.rows[3]),/预约.*2027-01-01.*冷藏草莓/)
  assert.equal(JSON.stringify(s),before)
})

test('反例 · 三批均需核对，全查不多查，同号未关联仍不能跟换',()=>{
  const s=C.seed(),[b,tom,c]=C.batchesOf(s,'GY-001')
  C.shareCredential(s,b,[c.id],consent)
  edit(s,tom,{no:'ｚｚ－２６１２１５－０１'})
  const ids=[b.id,tom.id,c.id],before=JSON.stringify(s)
  const rows=ids.map(id=>({id,eta:'2026-12-21'}))
  const out=C.previewTransit(s,b,{scope:'上海青',effective:'2026-12-21',rows})
  checkSets(out,ids,ids,ids)
  assert.deepEqual(out.rows.map(r=>r.group),['拟核新证','待核实','拟核新证'])
  assert.match(out.rows[1].relation,/同号未关联/)
  assert.equal(C.credentialLink(s,tom),undefined)
  assert.equal(JSON.stringify(s),before)
})
