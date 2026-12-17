// 从实际“试换”入口连续操作。每一版都重开下载件，金额、时刻和分房从当前团读取。
const {withBrowser}=require('./fixtures.cjs')
const assert=require('node:assert/strict')
const C=require('../core.js'),W=require('../workflow.js')
const amount=v=>(v/100).toFixed(2)
const part=(s,n)=>s+String(n).padStart(2,'0')
const compact=s=>s.replace(/\s/g,'')
function contains(value,expected){
  assert.ok(compact(value).includes(compact(expected)),'缺少 '+expected)
}
async function run({page,act,download,state,layout,text,open}){
  await act('confirmReq','go:2')
  const seed=await state()
  const vendor=W.quote(seed).groups[0].find(row=>row.j!==seed.selected[0]&&!row.reason)
  const departing=seed.roster.find(row=>row.kind==='成人')
  const versions=[]
  async function confirmAndCheck(){
    await act('quote','accept')
    const quote=(await download('quoteZip')).files
    await act('go:3','confirmDocs')
    const d=await state(),q=W.quote(d),p=W.plan(d)
    const n=C.people(d.r),rooms=new Set(d.roster.map(row=>row.room))
    const priceRev=d.batch+'-'+part('Q',d.qRev),edition=priceRev+'-'+part('M',d.mRev)
    assert.equal(d.batch,seed.batch)
    assert.equal(d.qRev,versions.length+1)
    assert.equal(d.mRev,versions.length+1)
    assert.ok(d.docs&&d.quoted)
    assert.equal(n,d.roster.length)
    assert.equal(rooms.size,Math.ceil(n/+d.r.room))
    assert.deepEqual(C.rosterIssues(d.roster,d.r),[])
    assert.equal(q.cost,q.rows.reduce((total,x)=>total+x.amount,0))
    assert.equal(q.fee,Math.round(q.cost*d.rate/100))
    assert.equal(q.total,q.cost+q.fee)
    const client=await open(quote.get('客户报价单.html'))
    const costs=quote.get('内部成本明细.csv').toString()
    contains(client,priceRev)
    contains(client.replaceAll(',',''),amount(q.total).replace(/\.00$/,''))
    assert.doesNotMatch(client,/花生|资源成本|预算|YL-\d{2}\b/)
    for(const value of [priceRev,...[q.cost,q.fee,q.total].map(amount)])contains(costs,value)
    for(const row of q.rows){
      assert.ok(row.cap>=row.need&&!row.reason)
      contains(costs,row.name)
      assert.ok(!client.includes(row.name))
    }
    const files=(await download('docsZip')).files
    const guests=(await download('guestZip')).files
    assert.equal(files.size,7)
    assert.equal(guests.size,2)
    const texts=[]
    for(const [name,bytes] of files){
      const html=name.endsWith('.html'),body=html?await open(bytes):bytes.toString()
      contains(body,edition)
      contains(body,d.id)
      if(html)contains(body,n+' 人')
      else assert.ok(body.split('\r\n').slice(1).every(line=>line.includes(edition)))
      assert.doesNotMatch(body,/花生|资源成本|预算|¥/)
      texts.push(body)
    }
    const [notice,people,roomsheet,plan,cards,list,roomList]=texts
    for(const [name,bytes] of guests){
      const match=[...files].find(([key])=>key.endsWith('-'+name.split('-').at(-1)))
      assert.ok(match&&bytes.equals(match[1])&&/^(01|04)-/.test(match[0]))
    }
    contains(notice,q.rows[0].name)
    for(const body of [notice,plan]){
      contains(body,d.meet.place)
      contains(body,q.rows[1].name+' 集合出发')
      assert.doesNotMatch(body,/YL-\d{2}\b/)
      if(versions.length)contains(body,'请停用旧版通知与行程')
      for(const day of p.days){
        contains(body,C.clock(day.events.at(-1).at))
        for(const ev of day.events.filter(e=>e.site!=null)){
          contains(body,ev.name)
          contains(body,C.clock(ev.at))
        }
      }
    }
    assert.equal(cards.split(edition).length-1,n+1)
    assert.equal(list.split('\r\n').length,n+1)
    assert.equal(roomList.split('\r\n').length,rooms.size+1)
    for(const x of d.roster){
      for(const body of [people,roomsheet,cards,list,roomList])contains(body,x.contact)
      contains(people,x.contact+x.room)
      contains(list,'"'+x.contact+'","'+x.room+'"')
      const room=roomList.split('\r\n').find(line=>line.startsWith('"'+x.room+'",'))
      assert.ok(room&&room.includes(x.contact))
    }
    if(versions.length>=2)for(const body of texts)assert.ok(!body.includes(departing.contact))
    await page.reload()
    contains(await text('.revstamp'),edition)
    if(versions.length)contains(await text('.superseded'),versions.at(-1).edition.slice(d.batch.length+1))
    await layout()
    versions.push({d,p,q,edition,notice,plan})
  }
  await confirmAndCheck()
  await act('go:2','vendor:0:'+vendor.j)
  contains(await text('#modal'),vendor.name)
  await act('accept')
  assert.ok(!(await state()).docs)
  await confirmAndCheck()
  const [v1,v2]=versions
  assert.deepEqual(v1.p,v2.p)
  assert.ok(!v2.notice.includes(v1.q.rows[0].name))
  assert.equal(v2.q.cost-v1.q.cost,v2.q.rows[0].amount-v1.q.rows[0].amount)
  await act('leave')
  await page.selectOption('#who',String(v2.d.roster.findIndex(row=>row.contact===departing.contact)))
  await act('accept')
  await confirmAndCheck()
  await act('go:1','day:1','dayWeather','accept','go:2')
  await confirmAndCheck()
  const [,,v3,v4]=versions
  assert.deepEqual(v3.p.days[0],v4.p.days[0])
  assert.deepEqual(v3.d.roster,v4.d.roster)
  for(const event of v3.p.days[1].events.filter(e=>e.site!=null)){
    if(v4.p.days.some(day=>day.events.some(e=>e.site===event.site)))continue
    assert.ok(!v4.notice.includes(event.name)&&!v4.plan.includes(event.name))
  }
  console.log('PASS reissue',page.viewportSize().width,'px: 4 editions x (5 HTML + 2 CSV + guest pair + quote & costs)',versions.map(v=>amount(v.q.total)).join(' → '))
}
withBrowser(async scenario=>{
  for(const width of [1366,390])await scenario(width,run)
})
