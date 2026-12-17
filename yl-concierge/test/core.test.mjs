import {test} from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'

const sample=i=>C.parse(C.samples[i][1])
const r=sample(0).req
const plan=C.route(r)
const picks=C.cheapest(C.pricing(r,plan))
const quote=C.quote(r,plan,{},picks,12)
const entries=quote.rows.map((x,i)=>({date:r.date,cat:i,no:'MOCK-'+i,vendor:x.name,cost:x.amount,bill:x.amount,files:[{hash:'abc'+i}],checked:false}))

test('亲子询单识别日期、两类人数、整团预算、偏好与饮食提醒',()=>{
  assert.equal(r.name,'林小禾')
  assert.deepEqual([r.adults,r.children,r.days,r.budget,r.date],['8','4','2','12000','2027-04-17'])
  assert.deepEqual(r.prefs,['农耕体验','非遗手作','水乡游船','轻松慢游'])
  assert.match(r.notes,/花生过敏/)
  assert.equal(C.validate(r).length,0)
})
test('混合日期、中文数字、短写、预算与常见否定',()=>{
  const {req}=C.parse('我是云小舟，2027-05-19 2天1晚，十二人，八大四小，人均预算 800 元。不坐游船，要非遗手工。')
  assert.deepEqual([req.date,req.days,req.adults,req.children,req.budget],['2027-05-19','2','8','4','9600'])
  assert.deepEqual(req.prefs,['非遗手作'])
  assert.equal(sample(1).req.budget,'22100')
  assert.equal(sample(2).req.days,'1')
  assert.equal(C.parse('客户：江小熊，2027/05/31 至 2027/06/02，5个人').req.days,'3')
})
test('信息缺失、矛盾和假日期不得被自动补成有效订单',()=>{
  const {req,issues}=sample(3)
  assert.match(issues.join(),/20 人.*18 人/)
  assert.equal(C.validate(req).length,3)
  const x=C.parse('5个人，预算 1.2 万元，日期待定')
  assert.deepEqual([x.req.adults,x.req.date,x.req.budget],['5','','12000'])
  assert.equal(C.parse('2027年2月29日').req.date,'')
  assert.equal(C.validDate('2028-02-29'),true)
  assert.equal(C.day('2028-02-29',1),'2028-03-01')
})
test('人数和天数约束拒绝小数、无成人、超载、负值',()=>{
  for(const delta of [{adults:'0'},{adults:'57'},{children:'2.5'},{days:'0'},{days:'4'},{budget:'-1'},{room:'0'}]){
    assert.throws(()=>C.route({...r,...delta}),/核对需求/)
  }
  assert.deepEqual(C.validate({...r,adults:'56',budget:''}),[])
})
test('含成员分项和总数时推算另一分项',()=>{
  assert.equal(C.parse('共十二人，其中三个孩子').req.adults,'9')
  assert.equal(C.parse('总共9人，其中6名成人').req.children,'3')
  assert.equal(C.parse('预算人均 500，人数待定').req.budget,'')
})
test('预算的万元简写和区间须核实，明确的万、千、逗号与十万元不能截断',()=>{
  for(const value of ['1万2','一万二','1万2元','8千5','8000到12000元','1.2万–1.5万','1万元至1.2万元']){
    const {req,issues}=C.parse('预算不超过'+value)
    assert.equal(req.budget,'',value)
    assert.ok(req.budgetUnclear,value)
    assert.match(issues.join(),/预算有简写或区间/)
    assert.match(C.validate(req).join(),/暂不设预算/)
  }
  for(const value of ['1.2万元','12000元','12,000 元','1万2千元','一万二千元']){
    assert.equal(C.parse('预算上限'+value).req.budget,'12000',value)
  }
  assert.equal(C.parse('预算十二万元').req.budget,'120000')
  assert.equal(C.parse('预算1万，2天1晚').req.budget,'10000')
  assert.equal(C.parse('预算1万 2天1晚').req.budget,'10000')
  assert.equal(C.parse('预算待定').req.budgetUnclear,undefined)
})
test('第几天、总天数、个别团员需求分开识别，冲突信息要求人工核实',()=>{
  assert.equal(C.parse('第二天游船停开').req.days,'')
  assert.equal(C.parse('三天两晚，第2天下雨').req.days,'3')
  assert.equal(C.parse('玩2天，18:30晚餐。').req.days,'2')
  assert.equal(C.parse('三天，晚上18:30晚饭。').req.days,'3')
  for(const s of ['2天1晚改成1天不住','2天2晚','2天1晚，当天往返']){
    const x=C.parse(s)
    assert.equal(x.req.days,'')
    assert.match(x.issues.join(),/晚数冲突/)
  }
  const x=C.parse('共7个人，其中1位儿童过敏，另外1位成人不能走楼梯')
  assert.deepEqual([x.req.adults,x.req.children],['',''])
  assert.match(x.req.notes,/不能走楼梯/)
  assert.match(x.issues.join(),/接待人数/)
  const first={...r,notes:'第一天的游船先取消'}
  assert.equal(C.block(C.sites[2],first,first.date,false),'备注已排除')
  assert.equal(C.block(C.sites[2],first,C.day(first.date,1),false),'')
})
test('默认亲子慢游每天两项，票价按成人、儿童分开计算',()=>{
  assert.deepEqual(plan.ids,[[0,1],[2,4]])
  assert.deepEqual(plan.unmet,[])
  assert.equal(plan.tickets,2904)
  assert.equal(plan.totalDrive,115)
  assert.equal(plan.days[0].events[1].cost,68*8+35*4)
})
test('不同日期、人数和天气下逐项满足开放时间、接驳、容量及闭馆规则',()=>{
  for(const adults of [1,12,26,60])for(const rain of [false,true])for(let i=0;i<7;i++){
    const req={...r,adults:String(adults),children:'0',date:C.day('2027-04-19',i),days:'3',prefs:C.prefs.slice(0,7)}
    const p=C.route(req,rain)
    assert.equal(new Set(p.ids.flat()).size,p.count)
    assert.equal(p.days.length,3)
    for(const d of p.days){
      assert.ok(d.events.at(-1).at<=1050)
      assert.equal(d.events.filter(x=>x.at===705&&x.end===780).length,1)
      assert.equal(d.drive,d.events.reduce((s,e)=>s+e.trip,0))
      let end=540
      for(const e of d.events){
        assert.ok(e.at>=end+e.trip)
        if(e.site!==undefined){
          const spot=C.sites[e.site]
          assert.equal(C.block(spot,req,d.date,rain),'')
          assert.ok(e.at>=spot.open && e.end<=spot.close)
          assert.equal(e.end-e.at,spot.len)
          if(rain) assert.ok(spot.indoor)
        }
        end=e.end
      }
    }
  }
})
test('不可用偏好给出未满足提示，替换重新核对全程',()=>{
  assert.ok(C.route(r,true).unmet.includes('水乡游船'))
  assert.ok(C.route(sample(1).req).unmet.includes('水乡游船'))
  assert.throws(()=>C.route(r,true,plan.ids),/雨天/)
  assert.throws(()=>C.route(r,false,[[0,0],[2,3]]),/已安排/)
  assert.throws(()=>C.route({...r,date:'2027-04-19'},false,plan.ids),/闭馆/)
  assert.throws(()=>C.route({...r,adults:'20'},false,plan.ids),/限 20 人/)
  assert.notEqual(C.route(r,false,[[0,1],[5,4]]).tickets,plan.tickets)
})
test('计费使用车天、间夜、人餐与实际门票基数，金额四舍五入到分',()=>{
  assert.deepEqual(picks,[0,0,0,2])
  assert.deepEqual(quote.rows.map(x=>x.qty),[2,6,36,2904])
  assert.deepEqual([quote.cost,quote.fee,quote.total,quote.each,quote.diff],[838160,100579,938739,78228,-261261])
  assert.equal(C.quote(r,plan,{},[1,0,0,2],12).total,1046259)
  assert.equal(C.quote(r,plan,{'0-0':1000},picks,12).cost,quote.cost+24000)
  assert.equal(C.cheapest(C.pricing(r,plan,{'0-0':1500}))[0],1)
  assert.ok(C.quote({...r,budget:'9000'},plan,{},picks,12).diff>0)
})
test('大团容量、无住宿和非法单价、费率',()=>{
  const large=sample(1).req,p=C.route(large)
  assert.deepEqual(C.cheapest(C.pricing(large,p)),[1,1,1,0])
  assert.throws(()=>C.quote(large,p,{},picks,12),/供应量/)
  const short=sample(2).req
  assert.equal(C.quote(short,C.route(short),{},picks,0).rows[1].amount,0)
  for(const rate of [-1,'',101,5.6]) assert.throws(()=>C.quote(r,plan,{},picks,rate),/费率/)
  assert.throws(()=>C.quote(r,plan,{'3-2':101},picks,0),/折扣/)
})
test('模拟名单、粘贴名单与自动分房',()=>{
  const rows=C.assign(C.mockRoster(r),r)
  assert.deepEqual(C.rosterIssues(rows,r),[])
  assert.equal(new Set(rows.map(x=>x.room)).size,6)
  for(const x of rows.filter(x=>x.kind==='儿童')){
    assert.ok(rows.some(y=>x.room===y.room&&y.kind==='成人'))
  }
  const small={...r,adults:'1',children:'1'}
  const list=C.readRows('小禾，成人，YL01，201\n小风\t儿童\tYL02\t201')
  assert.deepEqual(C.rosterIssues(list,small),[])
  list[0].contact='YL02';list[0].room='202'
  assert.match(C.rosterIssues(list,small).join(),/重复.*同房成人.*超过报价/)
  assert.match(C.rosterIssues([...list,list[0]],small).join(),/名单应有/)
  rows[0].room=rows[1].room
  assert.match(C.rosterIssues(rows,r).join(),/超员/)
})
test('单日游无需房号，过夜时缺房号须补齐',()=>{
  const short=sample(2).req
  assert.deepEqual(C.rosterIssues(C.mockRoster(short),short),[])
  assert.match(C.rosterIssues(C.mockRoster(r),r).join(),/未分房/)
})
test('费用仅允许正金额、最多两位小数',()=>{
  assert.equal(C.cents('12.34'),1234)
  assert.equal(C.cents('0.01'),1)
  for(const s of ['-1','2.001','0','1e3','','10000000'])assert.throws(()=>C.cents(s))
})
test('票号统一全半角、大小写及空格，附件按内容去重',()=>{
  const x={...entries[0],no:' ｍＯcK 0 '}
  assert.match(C.checkEntry(x,entries).join(),/票号.*重复.*附件.*重复/)
  assert.deepEqual(C.checkEntry(x,entries,0),[])
  assert.match(C.checkEntry({...x,no:'NEW123',files:[{hash:'z'},{hash:'z'}]},entries).join(),/本次附件重复/)
})
test('缺类别、缺附件、票款差异、同额待核实阻止结算',()=>{
  assert.equal(C.reconciliation([],quote).ok,false)
  assert.deepEqual(C.reconciliation(entries.slice(1),quote).missing,['交通'])
  const changed=structuredClone(entries)
  changed[1].no='';changed[1].files=[];changed[1].bill-=6000
  const a=C.reconciliation(changed,quote)
  assert.equal(a.ok,false)
  assert.deepEqual(a.issues[1],['缺票号','缺附件','票款不符'])
  assert.equal(a.cost-a.bill,6000)
  const similar={...entries[1],no:'MOCK50',files:[{hash:'unique'}]}
  assert.equal(C.reconciliation([...entries,similar],quote).ok,false)
  assert.equal(C.reconciliation([...entries,{...similar,checked:true,note:'分开订车'}],quote).ok,true)
  assert.equal(C.reconciliation(entries,quote).margin,quote.fee)
})
test('备注明确排除游船时，即使有余量也不选用',()=>{
  const req={...r,notes:'客人不坐游船'}
  assert.equal(C.block(C.sites[2],req,r.date,false),'备注已排除')
  assert.ok(C.route(req).unmet.includes('水乡游船'))
  assert.equal(C.route(req).ids.flat().includes(2),false)
})
