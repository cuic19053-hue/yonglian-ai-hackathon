import test from 'node:test'
import assert from 'node:assert/strict'
import '../hotel.js'
import '../trial.js'

const H=globalThis.Hotel
const {trial,sample,floorCounts}=H.trial
const run=(d={})=>trial({...sample,...d})
const labels=r=>r.candidates.map(c=>[c.ticket,c.count,c.lo,c.hi])

test('独立分柜标签，盲配两对串楼、拆单守恒、缺盘不算零',()=>{
  const r=run()
  assert.deepEqual(labels(r),[['T2','P1',4000,4000],['T3','P2',4000,4000],['T5','P4',3000,3000],['T5','P5',2000,2000]])
  assert.deepEqual([r.known,r.missing,r.baseline.length,r.errors,r.stable],[5,1,2,2,4])
  assert.deepEqual(r.groups,[{item:'牙具套装',unit:'套',dir:'退',need:14000,rest:1000,old:6000,min:1000}])
  assert.ok(r.baseline.every(s=>s.includes('楼层或去向不符')))
  assert.ok(r.slips.every(t=>t.amount===t.fixed))
  const reverse=run({slips:sample.slips.split('\n').reverse().join('\n')})
  assert.equal(reverse.errors,0)
  assert.deepEqual(labels(reverse),labels(r))
})

test('同日时间边界、盘后、跨班、排除和重号拦截',()=>{
  const change=s=>run({slips:s})
  assert.equal(run({minutes:20}).stable,4)
  assert.equal(run({minutes:10}).groups[0].rest,6000)
  assert.match(run({minutes:10}).slips[2].issue,/超窗 20 分/)
  for(const ref of ['*','P4,P9','P3,P5'])assert.equal(change(sample.slips.replace('P4,P5',ref)).stable,2)
  for(const v of ['14:00:01','13:29:59'])assert.equal(change(sample.slips.replace('13:40',v)).stable,2)
  for(const s of ['排除','已记'])assert.equal(change(sample.slips.replaceAll('待核',s)).stable,0)
  for(const [a,b] of [['退','领'],['牙具','拖鞋'],['套','箱']])assert.equal(change(sample.slips.replaceAll(a,b)).stable,0)
  assert.equal(change(sample.slips+'\n'+sample.slips.split('\n')[2].replace('T5','ｔ５')).stable,2)
  assert.equal(run({counts:sample.counts+'\n'+sample.counts.split('\n')[0]}).stable,3)
})

test('不足 1 套不能任选一种分法，争用量和至少缺口分列',()=>{
  const r=run({slips:sample.slips.replace('退 5','退 4')})
  assert.deepEqual(labels(r).slice(-2),[['T5','P4',2000,3000],['T5','P5',1000,2000]])
  assert.deepEqual([r.stable,r.groups[0].rest,r.groups[0].min],[2,6000,2000])
})

test('留出变体 · 跨午夜面粉，按接收方视角查漏记领料，袋不能顶千克',()=>{
  const r=run({counts:'D7 面粉 千克 西厨 夜 2026-12-16T00:06 5 6.125\nD8 面粉 千克 西厨 夜 2026-12-16T00:06 7 7.875\nD9 面粉 千克 西厨 夜 2026-12-16T00:06 3 3.375',
    slips:'L9 面粉 袋 西厨 夜 23:54 领 1 D7 待核\nL6 面粉 千克 西厨 晚 23:55 领 2 D7,D8 待核'})
  assert.deepEqual(labels(r),[['L6','D7',1125,1125],['L6','D8',875,875]])
  assert.deepEqual([r.known,r.errors,r.baseline.length,r.groups[0].rest,r.groups[0].old],[3,0,0,375,2375])
  assert.ok(r.rejected.some(s=>s.includes('单位不符')))
  assert.ok(r.candidates.every(c=>c.why.includes('盘前 11 分')))
})

test('反例 · 两单均可用唯一一张 3 瓶退料，真因不可辨',()=>{
  const r=run({counts:'B1 沐浴露 瓶 5楼 晚 20:00 8 5\nB2 沐浴露 瓶 5楼 晚 20:00 10 7',
    slips:'T8 沐浴露 瓶 5楼 晚 19:59 退 3 * 待核'})
  assert.deepEqual(labels(r),[['T8','B1',0,3000],['T8','B2',0,3000]])
  assert.deepEqual([r.stable,r.errors,r.baseline.length,r.groups[0].rest,r.groups[0].min],[0,0,1,6000,3000])
})

test('接入楼层上盘，已记内部单及流水不可重用，新领退使原实盘失效',()=>{
  const db=H.seed(),before=structuredClone(db)
  const live=id=>trial({counts:floorCounts(db,0),minutes:10,slips:id+' 牙具 套 3楼 早 13:52 退 2 #26 待核'},db)
  assert.deepEqual([live('纸01').stable,live('纸01').missing,live('纸01').groups[0].rest],[1,3,0])
  assert.equal(live('LL-001').stable,0)
  assert.equal(live('#25').stable,0)
  assert.deepEqual(db,before)
  H.register(db,{i:0,kind:'退回',qty:1,floor:'3楼',who:'模拟'})
  assert.equal(live('纸01').missing,4)
  assert.equal(live('纸01').groups.length,0)
})

test('错误数量、非法时间、空值、未盘和零，对冲禁止跨组',()=>{
  for(const row of ['','短行',...['14:00 14 -1','24:25 0 0','14:00 1.5 3','14:00 14 2e','2026-02-30T12:32 1 2'].map(v=>'P1 牙具 套 3楼 早 '+v)])
    assert.throws(()=>run({counts:row}))
  assert.throws(()=>run({slips:sample.slips.replace('退 5','退 0')}))
  assert.throws(()=>run({minutes:-1}))
  const r=run({counts:'A 牙具 套 3楼 早 12:30 2 0\nB 牙具 套 3楼 早 12:30 0 2\nC 牙具 套 3楼 早 12:30 7',slips:''})
  assert.equal(r.missing,1)
  assert.deepEqual(r.groups.map(g=>[g.dir,g.rest]),[['退',2000],['领',2000]])
})

test('穷举 1215 个两单两凭证网络，独立核验最大覆盖、每对范围和保守余额',()=>{
  const common=' 卷纸 卷 4楼 晚 12:00 '
  let checks=0
  for(let mask=1;mask<16;mask++)for(let a=1;a<=3;a++)for(let b=1;b<=3;b++)
    for(let c=1;c<=3;c++)for(let d=1;d<=3;d++){
      const counts='甲'+common+a+' 0\n乙'+common+b+' 0'
      const slips=[c,d].flatMap((qty,j)=>{
        const refs=['甲','乙'].filter((x,i)=>mask&(1<<(i+2*j)))
        return refs.length?['T'+j+common+'退 '+qty+' '+refs.join(',')+' 待核']:[]
      }).join('\n')
      const r=run({counts,slips})
      let best=-1,all=[]
      for(let i=0;i<=Math.min(a,c);i++)for(let j=0;j<=Math.min(b,c-i);j++)
        for(let k=0;k<=Math.min(a-i,d);k++)for(let l=0;l<=Math.min(b-j,d-k);l++){
          const v=[i,j,k,l]
          if(v.some((x,q)=>x&&!(mask&(1<<q))))continue
          const n=i+j+k+l
          if(n>best){best=n;all=[]}
          if(n===best)all.push(v)
        }
      assert.equal(r.groups[0].min,(a+b-best)*1000)
      let fixed=0
      for(let q=0;q<4;q++){
        const lo=Math.min(...all.map(v=>v[q])),hi=Math.max(...all.map(v=>v[q]))
        const edge=r.candidates.find(t=>t.ticket==='T'+(q>>1)&&t.count===['甲','乙'][q%2])
        assert.equal(edge?.lo??0,lo*1000)
        assert.equal(edge?.hi??0,hi*1000)
        if(lo===hi)fixed+=hi
      }
      assert.equal(r.groups[0].rest,(a+b-fixed)*1000)
      checks++
    }
  assert.equal(checks,1215)
})
