import {test} from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import W from '../workflow.js'

const sample=C.parse(C.samples[0][1]).req
function start(r=sample){
  const d=W.change({source:'模拟',roster:[],selected:[],rate:12,custom:{},rain:false,entries:[],meet:{place:'虚构'}},r)
  W.confirm(d);W.confirm(d,true)
  return d
}
test('减员不猜身份，按联络代号核实后只调整一位同房人，旧版独立',()=>{
  const d=start()
  const r={...d.r,adults:'7'}
  const unknown=W.change(d,r)
  assert.deepEqual(unknown.roster,d.roster)
  assert.match(C.rosterIssues(unknown.roster,r).join(),/名单/)
  assert.throws(()=>W.change(d,r,[0,1]),/过多/)
  const next=W.change(d,r,[0])
  assert.equal(next.quoted||next.docs,false)
  assert.deepEqual(next.roster.map(x=>x.contact),d.roster.slice(1).map(x=>x.contact))
  assert.deepEqual(C.rosterIssues(next.roster,r),[])
  assert.equal(W.members(d.roster,next.roster).length,2)
  assert.equal(W.quote(next).total,892640)
  next.custom={'0-0':960}
  assert.equal(W.quote(next).total,910560)
  next.rain=true
  const q=W.quote(next)
  assert.deepEqual([q.cost,q.fee,q.total,q.diff],[765210,91825,857035,-342965])
  assert.deepEqual(q.rows.map(x=>x.qty),[2,6,33,2109])
  W.confirm(next);W.confirm(next,true)
  assert.deepEqual(next.versions.map(W.version),['Q01','Q01 / M01','Q02','Q02 / M02'])
  assert.equal(next.versions[1].roster.length,12)
  next.roster[0].name='更名'
  assert.notEqual(next.versions[3].roster[0].name,'更名')
})
test('单日、过夜、单双数及不同成人儿童比例，逐人退出不改剩余身份',()=>{
  let cases=0
  for(const days of ['1','2'])for(let adults=1;adults<=9;adults++)for(let kids=0;kids<=adults;kids++){
    const d=start({...sample,adults:String(adults),children:String(kids),days})
    for(const [i,row] of d.roster.entries()){
      const r={...d.r},key=row.kind==='成人'?'adults':'children'
      r[key]=String(+r[key]-1)
      if(!+r.adults||days==='2'&&+r.adults<+r.children){
        assert.throws(()=>W.change(d,r,[i]),/成人/);continue
      }
      const next=W.change(d,r,[i])
      assert.deepEqual(C.rosterIssues(next.roster,r),[])
      assert.deepEqual(next.roster.map(x=>x.contact),d.roster.filter((_,j)=>i!==j).map(x=>x.contact))
      cases++
    }
  }
  assert.ok(cases>800)
})
test('仅调预算保留天气、人工费率、手动替换、非最低价选择、询价和已录费用',()=>{
  const d=start()
  d.custom={'0-1':1000};d.selected[0]=1;d.rate=9;d.rain=true
  d.manual=W.plan(d).ids;d.entries.push({no:'A001'})
  const q=W.quote(d)
  const next=W.change(d,{...d.r,budget:''})
  assert.equal(W.quote(next).diff,null)
  assert.equal(W.quote(next).total,q.total)
  assert.deepEqual(next.manual,d.manual)
  assert.equal(next.entries[0].no,'A001')
  assert.equal(next.selected[0],1)
  assert.equal(next.docs||next.quoted,false)
})
test('增员留空，原供应量超限不得静默锁价，单日游清除房号',()=>{
  const d=start()
  const next=W.change(d,{...sample,adults:'23',days:'1'})
  assert.equal(next.roster.length,27)
  assert.equal(next.roster[12].name,'')
  assert.ok(next.roster.every(x=>!x.room))
  assert.deepEqual(next.needsVendor,[0,2,3])
  assert.equal(W.quote(next).rows[1].amount,0)
  assert.throws(()=>W.confirm(next),/重新选择/)
  assert.ok(W.quote(next).rows.every(x=>!x.reason))
})
test('分房与身份校验统一前后空格，同代号全角和大小写冲突须处理',()=>{
  const d=start()
  d.roster[1].contact=' ｙｌ-01 '
  assert.match(C.rosterIssues(d.roster,d.r).join(),/代号重复/)
  d.settled=true
  assert.throws(()=>W.change(d,d.r),/结算/)
})

test('只改第二天天气，不动第一天；只改第一天不会抢占未来的室内项目',()=>{
  const d=start({...sample,adults:'7'})
  d.custom={'0-0':960}
  const wet=W.weatherChange(d,1)
  assert.deepEqual(W.plan(wet).days[0],W.plan(d).days[0])
  assert.deepEqual(W.plan(wet).ids,[[0,1],[11,3]])
  assert.deepEqual(W.weather(wet),['2027-04-18'])
  assert.equal(W.quote(wet).total,858850)
  assert.equal(wet.quoted||wet.docs,false)
  assert.equal(d.docs,true)
  assert.deepEqual(W.plan(W.weatherChange(wet,1)),W.plan(d))
  d.manual=[[0,9],[7,1]]
  const first=W.weatherChange(d,0)
  assert.deepEqual(W.plan(first).days[1],W.plan(d).days[1])
  assert.ok(W.plan(first).ids[0].every(id=>id!==7&&id!==1))
})
test('按天重排不同日期、人数、偏好，不复用项目，开放时段、容量、散团时间不退化',()=>{
  for(const adults of ['7','20','26','60'])for(let i=0;i<7;i++){
    const d=start({...sample,adults,children:'0',days:'3',prefs:C.prefs.slice(0,7),date:C.day(sample.date,i)})
    for(let k=0;k<3;k++){
      const modified=W.weatherChange(d,k)
      const p=W.plan(modified),v=p.days[k]
      assert.equal(new Set(p.ids.flat()).size,p.count)
      assert.deepEqual(p.days.filter((_,j)=>k!==j),W.plan(d).days.filter((_,j)=>k!==j))
      let end=540
      for(const e of v.events){
        assert.ok(e.at>=end+e.trip)
        if(e.site!=null){
          const s=C.sites[e.site]
          assert.equal(C.block(s,d.r,v.date,true),'')
          assert.ok(s.open<=e.at&&s.close>=e.end&&s.indoor&&s.cap>=+adults)
        }
        end=e.end
      }
      assert.ok(end<=1050)
    }
  }
})

test('多轮人数或预算冲突留待核实；人均随退出重算，整团上限不变',()=>{
  const raw='我是江雨，2027年4月17日出发，8大4小，两天一晚，人均预算1000元。\n改成7大4小，其中1人过敏。'
  const {req,issues}=C.parse(raw)
  assert.equal(req.adults,'')
  assert.equal(req.budget,'')
  assert.equal(req.perHead,'1000')
  assert.match(issues.join(),/8、7/)
  assert.equal(C.validate(req).length,1)
  assert.match(W.questions(req,raw,issues).required.join(),/最终/)
  req.adults='7'
  C.syncBudget(req)
  assert.equal(req.budget,'11000')
  const next=W.change(start(req),{...req,adults:'6'},[0])
  assert.equal(next.r.budget,'10000')
  assert.equal(W.special(req),true)
  const manual=W.change(next,{...next.r,adults:'5',budgetBasis:'group',perHead:''},[0])
  assert.equal(manual.r.budget,'10000')
  const multiple=C.parse('我们预算1.2万元，后来预算改为1万元。')
  assert.equal(multiple.req.budget,'')
  assert.match(multiple.issues.join(),/多个/)
  assert.equal(C.parse('2027年5月2日改到2027年5月4日，2天').req.date,'')
  assert.equal(C.parse('11人，7大4小，1人过敏').issues.length,0)
})

test('相抵仍逐笔拦截；复核绑定受影响类别，费用编号删除后不回收',()=>{
  const d=start(),q=W.quote(d)
  W.prepareEntries(d)
  const entries=q.rows.map((row,i)=>W.linkEntry(d,{cat:i,vendor:row.name,date:d.r.date,cost:row.amount,bill:row.amount,
    no:'TEST'+i,files:[{hash:'FILE'+i}],checked:false,note:''},null,d.nextEntry+i))
  d.entries=entries
  W.prepareEntries(d)
  const rec=()=>C.reconciliation(entries,W.quote(d))
  assert.ok(rec().ok)
  entries[0].bill+=6000;entries[2].bill-=6000
  const a=rec()
  assert.deepEqual([a.cost-a.bill,a.short,a.excess,a.ok],[0,6000,6000,false])
  assert.deepEqual(a.gaps,[-6000,0,6000,0])
  assert.deepEqual(a.issues,[['票款不符'],[],['票款不符'],[]])
  entries[0].bill-=6000;entries[2].bill+=6000
  d.selected=[1,0,0,2];W.confirm(d)
  assert.deepEqual(rec().issues,[['报价条件已变，待复核'],[],[],[]])
  entries[0]=W.linkEntry(d,entries[0],entries[0])
  assert.deepEqual([entries[0].originQ,entries[0].reviewQ],[1,2])
  assert.ok(rec().ok)
  d.rate=20;d.r.budget='12345'
  assert.ok(rec().ok)
  entries.splice(0,1);W.prepareEntries(d)
  assert.equal(entries[0].ref,'F0002')
  assert.equal(W.linkEntry(d,entries[0]).ref,'F0005')
  assert.deepEqual(rec().missing,['交通'])
})
test('旧账单分配独立 ID，无法证明报价条件的须人工复核',()=>{
  const d=start()
  d.entries=[{cat:0,date:d.r.date,cost:100,bill:100,vendor:'合成',no:'ABC',files:[{hash:'a'}]}]
  W.prepareEntries(d)
  assert.equal(d.entries[0].ref,'F0001')
  assert.equal(d.sRev,1)
  assert.equal(W.linkEntry(d,d.entries[0],d.entries[0]).original,null)
  assert.match(C.reconciliation(d.entries,W.quote(d)).issues[0].join(),/版本不明/)
})
test('先报 11 人，后补认退出者，只修补一间亲子房，不重复减员或重置确认',()=>{
  const base=start()
  const next=W.change(base,{...base.r,adults:'7'})
  W.confirm(next)
  assert.deepEqual(W.pendingDepartures(next),[{kind:'成人',need:1}])
  assert.throws(()=>W.confirm(next,true),/名单/)
  assert.throws(()=>W.resolveDepartures(next,[10]),/成人/)
  assert.throws(()=>W.resolveDepartures(next,[0,1]),/恰好/)
  const resolved=W.resolveDepartures(next,[0])
  assert.deepEqual(resolved.roster,W.change(base,next.r,[0]).roster)
  assert.deepEqual(resolved,{...next,roster:resolved.roster})
  assert.equal(W.quote(resolved).total,892640)
  assert.throws(()=>W.resolveDepartures(resolved,[1]),/没有/)
  W.confirm(resolved,true)
  assert.equal(resolved.delivery.removed[0].contact,'YL-01')
  assert.deepEqual([resolved.qRev,resolved.mRev],[2,2])
  const both=W.change(base,{...base.r,adults:'7',children:'3'})
  assert.throws(()=>W.resolveDepartures(both,[0]),/儿童/)
  const pair=W.resolveDepartures(both,[0,8])
  assert.equal(pair.roster.length,10)
  assert.deepEqual(C.rosterIssues(pair.roster,pair.r),[])
  const single=start({...sample,days:'1'})
  const less=W.resolveDepartures(W.change(single,{...single.r,children:'2'}),[9,11])
  assert.equal(less.roster.length,10)
  assert.ok(less.roster.every(x=>!x.room))
})
test('同一报价下费用保存、确认、撤销生成不同 S 版，首录金额与 F 编号不随更正而改',()=>{
  const d=start()
  W.prepareEntries(d)
  const entries=W.quote(d).rows.map((row,i)=>W.linkEntry(d,{cat:i,vendor:row.name,date:d.r.date,cost:row.amount,bill:row.amount,
    no:'TEST'+i,files:[{hash:'a'+i}]},null,i+1))
  const first=W.ledgerChange(d,entries)
  const fixed=W.linkEntry(first,{...entries[0],bill:1},entries[0])
  const changed=W.ledgerChange(first,[fixed,...entries.slice(1)])
  assert.deepEqual(fixed.original,{cost:176000,bill:176000,s:1})
  assert.throws(()=>W.ledgerChange(changed,changed.entries,true),/核实/)
  const paid=W.ledgerChange(first,first.entries,true)
  assert.throws(()=>W.ledgerChange(paid,[]),/撤销/)
  const reopened=W.ledgerChange(paid,paid.entries)
  assert.deepEqual([d.sRev,first.sRev,paid.sRev,reopened.sRev],[0,1,2,3])
  assert.equal(reopened.qRev,1)
  assert.equal(reopened.mRev,1)
  assert.equal(reopened.entries[0].ref,'F0001')
  assert.equal(reopened.settled,false)
})

test('询价按整团人数和每晚房间数判断，过期、待回价、行程变化不得确认',()=>{
  const d=start()
  d.quoted=d.docs=false
  const traffic=W.spec(d,0)
  assert.match(traffic,/09:00/)
  assert.doesNotMatch(traffic,/林小禾|花生|预算|12000|880|成本/)
  d.responses={
    '0-0':{status:'manual',cap:11,until:'',spec:traffic},
    '0-1':{status:'pending'},'0-2':{status:'none'},
    '1-0':{status:'manual',cap:6,until:'2027-02-01',spec:W.spec(d,1)}
  }
  const g=W.offers(d,W.plan(d),'2027-02-01')
  assert.equal(C.cheapest(g)[0],-1)
  assert.equal(g[1][0].reason,'')
  assert.match(g[0][0].reason,/可供 11 人，需 12 人/)
  assert.throws(()=>W.confirm(d),/询价无效/)
  assert.equal(W.offers(d,W.plan(d),'2027-02-02')[1][0].reason,'回价已过期')
  d.responses['0-0'].cap=12
  d.responses['1-0'].until=''
  assert.equal(W.quote(d).blocked.length,0)
  W.confirm(d)
  const wet=W.weatherChange(d,1)
  assert.equal(W.quote(wet).blocked.length,1)
  assert.equal(W.quote(wet).blocked[0].reason,'需求已变，需复询')
  assert.equal(W.quote(wet).rows[1].reason,'')
  assert.equal(W.offers(d)[0][1].status,'pending')
})
test('人工回价的价格不能与供量、有效期脱开，价差未核实前不允许确认',()=>{
  const d=start()
  d.quoted=d.docs=false
  d.responses={'0-0':{status:'manual',price:960,cap:12,until:'2099-01-01',spec:W.spec(d,0)}}
  d.custom['0-0']=740
  assert.equal(W.quote(d).blocked[0].reason,'单价与回价记录不符，需复询')
  assert.throws(()=>W.confirm(d),/询价无效/)
  d.responses['0-0'].price=740
  W.confirm(d)
  assert.equal(W.quote(d).total,907379)
})

test('领队核对随版生效，移出者旧卡待办跨版，收回后才消失',()=>{
  const names=['通知','名单','分房','行程','卡']
  const d=start()
  const list=x=>W.checklist(x,names)
  assert.equal(list(d).left,17)
  d.delivery.checked=['person-0','file-0']
  assert.equal(list(d).left,15)
  const next=W.change(d,{...d.r,adults:'7'},[0])
  assert.equal(list(next),null)
  W.confirm(next);W.confirm(next,true)
  assert.equal(list(next).cards.length,11)
  assert.equal(list(next).old.length,1)
  assert.match(list(next).old[0].label,/YL-01/)
  assert.ok(!list(next).cards.some(x=>x.label.includes('YL-01')))
  assert.equal(list(next).left,17)
  W.confirm(next,true)
  assert.equal(list(next).old.length,1)
  next.delivery.checked.push('old-0')
  W.confirm(next,true)
  assert.equal(list(next).old.length,0)
  assert.equal(list(next).left,16)
})
test('报价连续换版后仍保留最近两版材料、退出者和换房记录，快照总数受限',()=>{
  const d=start()
  const next=W.change(d,{...d.r,adults:'7'},[0])
  for(let i=0;i<35;i++){
    next.quoted=false
    next.custom['0-0']=880+i
    W.confirm(next)
  }
  assert.equal(next.versions.length,30)
  assert.deepEqual(next.versions.findLast(x=>x.m),d.versions.at(-1))
  W.confirm(next,true)
  assert.equal(next.delivery.previous,'Q01 / M01')
  assert.equal(next.delivery.removed[0].contact,'YL-01')
  assert.equal(next.versions.length,30)
  assert.deepEqual(next.versions.filter(x=>x.m).map(x=>x.m),[1,2])
  assert.equal(W.members(next.versions[0].roster,next.roster).length,2)
  W.confirm(next,true)
  assert.deepEqual(next.versions.filter(x=>x.m).map(x=>x.m),[2,3])
  assert.equal(next.delivery.removed.length,1)
})
test('补充沟通不会把未提字段改为默认值，未核实减员不猜身份或人数',()=>{
  const base={...sample,room:'1',children:'0'}
  const v=W.supplement(base,'预算调到11000元，其他不变。').r
  assert.deepEqual(v,{...base,budget:'11000'})
  assert.deepEqual(W.supplement(base,'出发日期改成2027-05-06。').r,{...base,date:'2027-05-06'})
  assert.deepEqual(W.supplement(base,'房型改成双床房。').r.room,'2')
  const byHead=W.supplement(sample,'500元一人。').r
  assert.deepEqual([byHead.adults,byHead.children,byHead.perHead,byHead.budget],['8','4','500','6000'])
  const next=W.supplement(byHead,'改成7大4小，游船取消。').r
  assert.deepEqual([next.adults,next.children,next.budget],['7','4','5500'])
  assert.ok(!next.prefs.includes('水乡游船'))
  assert.ok(!C.route(next).ids.flat().includes(2))
  assert.match(next.notes,/花生过敏/)
  assert.equal(W.supplement(next,'预算待定。').r.budget,'')
  assert.ok(C.validate(W.supplement(next,'又有1人退出。').r).length)
  assert.throws(()=>W.supplement(next,'我是沈小云，改成5人。'),/其他客户/)
})
test('补充指定日期或接待人数不应改变团规模、天数或全程活动，预算歧义有退路',()=>{
  const base={...sample,days:'3',notes:''}
  for(const text of ['第二天下雨，游船换室内吧','第1天有3名小朋友需要清真餐','1位成人不能走楼梯','1个小孩需要轮椅','其中1人花生过敏','2位儿童要无麸质餐']){
    const patch=W.supplement(base,text)
    assert.deepEqual([patch.r.days,patch.r.adults,patch.r.children,patch.r.budget],['3','8','4','12000'],text)
    assert.deepEqual(patch.r.prefs,base.prefs)
    if(!text.includes('下雨'))assert.ok(W.special(patch.r))
  }
  const bad=W.supplement(base,'预算1万2')
  assert.match(W.questions(bad.r,'',bad.issues).required.join(),/预算上限/)
  assert.throws(()=>W.change(start(base),bad.r),/已核实的预算/)
  assert.equal(W.supplement(bad.r,'预算待定').r.budgetUnclear,undefined)
  const good=W.supplement(bad.r,'预算1.1万元').r
  assert.equal(good.budget,'11000')
  assert.deepEqual(C.validate(good),[])
  assert.equal(W.supplement(base,'2天1晚改成1天').r.days,'')
})
test('同团改称呼须显式核实，新团暂存不嵌套其他团，不携带错客户的草稿',()=>{
  const d=start()
  const incoming=C.parse(C.samples[1][1]).req
  assert.throws(()=>W.change(d,incoming),/同团更正/)
  d.source='不同客户的资料';d.draft=incoming;d.parked={id:'OLDER'}
  const parked=W.park(d,true)
  assert.equal(parked.source,d.chat)
  assert.deepEqual(parked.draft,d.r)
  assert.equal(parked.parked,undefined)
  assert.equal(parked.history,undefined)
  const same=W.change(d,{...d.r,name:'林小禾老师'},[],true)
  assert.deepEqual(same.roster,d.roster)
  assert.ok(!same.docs&&!same.quoted)
})
test('26→24 人开放新场次时保留已确认的可行行程；反向超量不沿用旧项目',()=>{
  const d=start(C.parse(C.samples[1][1]).req)
  const x=W.change(d,{...d.r,adults:'24'},[0,1])
  assert.ok(x.keptSchedule)
  assert.equal(x.r.budget,'20400')
  assert.deepEqual(W.plan(x).ids,W.plan(d).ids)
  assert.equal(W.quote(x).total,3462278)
  x.selected=C.cheapest(W.quote(x).groups)
  const q=W.quote(x)
  assert.deepEqual(q.rows.map(v=>v.qty),[3,24,120,10056])
  assert.deepEqual(q.rows.map(v=>v.cap),[39,32,24,60])
  const cost=(3*1360+12*2*380+24*5*58)*100+419*24*95
  assert.equal(q.cost,cost)
  assert.equal(q.fee,Math.round(cost*.12))
  assert.deepEqual([q.total,q.diff],[3327878,1287878])
  const alt={...x,manual:null}
  assert.equal(W.quote(alt).total-q.total,84269)
  assert.equal(W.plan(alt).days[2].events.at(-1).at-W.plan(x).days[2].events.at(-1).at,10)
  W.confirm(alt)
  const back=W.change(alt,d.r)
  assert.ok(!W.plan(back).ids.flat().includes(1))
  assert.ok(back.needsVendor.includes(2))
  assert.ok(!back.keptSchedule)
})
