import {test} from 'node:test'
import assert from 'node:assert/strict'
import C from '../core.js'
import W from '../workflow.js'

const family=C.parse(C.samples[0][1]).req
const start=r=>W.change({roster:[],selected:[],rate:12,custom:{},rain:false,entries:[]},r)

test('跨日建议只调整原项目，无法满足闭馆或已结算时不提供建议',()=>{
  const r={...C.parse(C.samples[1][1]).req,adults:'60'}
  const d=W.weatherChange(start(r),null)
  W.confirm(d);W.confirm(d,true)
  const before=structuredClone(d)
  const next=W.redistribute(d)
  assert.deepEqual(d,before)
  assert.deepEqual(W.plan(d).ids.map(a=>a.length),[3,3,0])
  assert.deepEqual(W.plan(next).ids.map(a=>a.length),[2,2,2])
  assert.equal(W.quote(next).total,7085232)
  assert.equal(W.plan(next).totalDrive,170)
  assert.equal(next.docs||next.quoted,false)
  assert.equal(W.redistribute(next),null)
  assert.equal(W.redistribute({...d,settled:true}),null)
  assert.match(W.spec(d,0),/暂无体验/)
  assert.doesNotMatch(W.spec(next,0),/暂无体验/)
  const closed=start({...family,adults:'20',children:'0',date:'2027-04-18'})
  closed.manual=[[1,3],[]] // 两项周一都闭馆
  assert.equal(W.redistribute(closed),null)
})
test('覆盖 1–60 人、七个出发星期和 1–3 天，逐次核对金额、分房、天气与跨日建议',t=>{
  let cases=0,empty=0,proposals=0
  for(let n=1;n<=60;n++)for(let dow=0;dow<7;dow++)for(const days of ['1','2','3']){
    const children=(dow+n)%2?Math.floor(n/3):0
    const r={...family,children:String(children),adults:String(n-children),days,
      room:children?'2':n%3?'1':'2',date:C.day('2027-04-17',dow),prefs:n%2?C.prefs.slice(0,7):family.prefs}
    const d=start(r),original=W.plan(d)
    for(let change=-1;change<+days;change++){
      const wet=W.weatherChange(d,change<0?null:change)
      const p=W.plan(wet),q=W.quote(wet,p)
      const tickets=p.ids.flat().reduce((v,j)=>v+C.sites[j].a*(n-children)+C.sites[j].c*children,0)
      const rooms=days==='1'?0:Math.ceil(n/+r.room)
      const cost=(q.rows[0].val*days+q.rows[1].val*rooms*(days-1)+q.rows[2].val*n*(days*2-1))*100+tickets*q.rows[3].val
      assert.deepEqual([q.cost,q.total,p.tickets],[cost,cost+Math.round(cost*.12),tickets])
      assert.deepEqual(C.rosterIssues(wet.roster,r),[])
      assert.equal(q.blocked.length,0)
      assert.ok(q.rows.every((x,k)=>!x.qty||x.cap>=(k===1?rooms:n)))
      if(change>=0)p.days.forEach((day,i)=>{if(i!==change)assert.deepEqual(day,original.days[i])})
      cases++
      const blanks=p.days.filter(v=>!v.visits.length).length
      if(!blanks)continue
      empty+=blanks
      const alt=W.redistribute(wet,p)
      if(!alt)continue
      const other=W.plan(alt)
      assert.ok(other.days.filter(day=>!day.visits.length).length<blanks)
      assert.deepEqual(other.ids.flat().sort(),p.ids.flat().sort())
      assert.equal(W.quote(alt,other).total,q.total)
      for(const day of other.days){
        let end=540
        for(const e of day.events){
          assert.ok(e.at>=end+e.trip)
          if(e.site!=null){
            const s=C.sites[e.site]
            assert.equal(C.block(s,r,day.date,W.weather(alt).includes(day.date)),'')
            assert.ok(s.open<=e.at&&s.close>=e.end)
          }
          end=e.end
        }
        assert.ok(end<=1050)
      }
      proposals++
    }
  }
  assert.equal(cases,3780)
  assert.ok(proposals>0)
  t.diagnostic('组合 '+cases+'，未安排体验的模拟日 '+empty+'，可减少空白日的方案 '+proposals)
})
