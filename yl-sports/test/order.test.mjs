import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
import T from '../timing.js'
import A from '../archive.js'
import O from '../order.js'

const first='17 31 23 26 28',second='17 23 26 26 28'
function group(){
  const s=S.demo(),h=O.demo(s)
  const save=(patch={})=>O.commit(s,h.id,{first,second,mode:'send',note:'合成双单',checked:true,...patch})
  return {s,h,save}
}

// Independent oracle: enumerate all strictly increasing equal-number pairs.
test('双单 · 1521 对短单枚举所有最长排法，与固定对、可能位置、可跳过位逐一核对',()=>{
  const sequences=[]
  function build(prefix){
    if(prefix.length) sequences.push(prefix)
    if(prefix.length<3) for(const bib of ['T-001','T-002','?']) build([...prefix,bib])
  }
  build([])
  assert.equal(sequences.length**2,1521)
  for(const a of sequences) for(const b of sequences){
    let best=[[]]
    function visit(i,j,path){
      if(path.length>best[0].length) best=[path]
      else if(path.length===best[0].length&&path.length) best.push(path)
      for(let x=i;x<a.length;x++) for(let y=j;y<b.length;y++){
        if(a[x]!=='?'&&a[x]===b[y]) visit(x+1,y+1,[...path,[x+1,y+1]])
      }
    }
    visit(0,0,[])
    const result=O.align(a,b)
    assert.equal(result.length,best[0].length)
    assert.deepEqual(result.fixed,best[0].filter(([i,j])=>best.every(path=>path.some(([x,y])=>x===i&&y===j))))
    for(let i=1;i<=a.length;i++){
      const choices=best.map(path=>path.find(([x])=>x===i)?.[1])
      assert.equal(result.canSkip[i-1],choices.includes(undefined))
      assert.deepEqual(result.possible[i-1],[...new Set(choices.filter(Boolean))].sort())
    }
  }
})

test('双单 · 漏一重一，仅转固定位置，保留原读数与同号候选，修正只补两笔',()=>{
  const {s,h,save}=group()
  const t=h.marks.map(m=>m.ms)
  const v=O.inspect(s,h,first,second)
  assert.deepEqual(v.segments.map(g=>[g.a,g.b]),[[[2],[]],[[4],[3,4]]])
  assert.match(v.rows[3].issue,/等价/)
  assert.doesNotMatch(v.rows[3].issue,/跳过/)
  assert.deepEqual(save().sent,[1,3,5])
  assert.ok(s.records.slice(0,3).every(r=>r.state==='pending'&&!r.student))
  assert.equal(S.match(s.records[1]).exact.length,2)
  assert.throws(()=>save(),/没有可转/)
  assert.throws(()=>T.submit(s,h.id),/双单/)
  assert.deepEqual(save({second:first}).sent,[2,4])
  assert.deepEqual(h.marks.map(m=>m.ms),t)
  assert.equal(A.validate(s).records.length,23)
})

test('双单 · 等长换位、两边重复、无旁记及只有报号的四种不确定性',()=>{
  const {s,h}=group()
  const v=O.inspect(s,h,first,'31 17 23 26 28')
  assert.deepEqual(v.held,[1,2])
  assert.match(v.rows[0].issue,/跳过/)
  assert.deepEqual(O.inspect(s,h,'17 31 17 26 28','17 31 17 26 28').held,[1,3])
  assert.equal(O.inspect(s,h,'? ? ? ? ?',first).ready.length,0)
  const extra=O.inspect(s,h,first,'17 31 99 23 26 28')
  assert.deepEqual(extra.ready,[1,2,3,4,5])
  assert.equal(extra.segments[0].source,'B #3 T-099')
  assert.equal(h.marks.length,5)
})

test('双单 · 原号冲突、同分钟同轮、划掉恢复、手工退回及不覆盖草稿',()=>{
  const {s,h,save}=group()
  T.edit(h,2,'9')
  T.discard(h,4,'多按')
  S.add(s,[{...h,bib:17,score:7.86}],'手工录入')
  const v=O.inspect(s,h,first,first)
  assert.deepEqual(v.held,[1,2])
  assert.match(v.rows[0].issue,/重复/)
  assert.match(v.rows[1].issue,/已有号码/)
  assert.deepEqual(save({second:first}).sent,[3,5])
  assert.equal(h.marks[1].bib,'9')
  T.discard(h,4,'原单有效')
  assert.match(S.orderIssue(s,s.records[0]),/划掉/)
  save({mode:'release',first:'',second:''})
  assert.equal(S.orderIssue(s,s.records[0]),'')
  assert.equal(O.active(h),false)
  assert.equal(T.submit(s,h.id).length,1)
})

test('双单 · 复核前冲突拦截，已关联后只提示，人工撤回才修正趋势',()=>{
  const {s,h,save}=group()
  save()
  const row=s.records[0],student=S.match(row).exact[0].student.id
  const count=()=>S.trend(s.records,student,row.event).rows.length
  const before=count()
  const conflict={mode:'file',second:'31 17 23 26 28'}
  save(conflict)
  assert.throws(()=>S.decide(s,row.id,'关联',{student}),/双单/)
  assert.equal(count(),before)
  save({mode:'file',second:first})
  S.decide(s,row.id,'关联',{student})
  save(conflict)
  assert.match(S.orderIssue(s,row),/双单/)
  assert.equal(count(),before+1)
  S.decide(s,row.id,'撤回',{reason:'顺序互换待查'})
  assert.equal(count(),before)
  assert.equal(A.validate(s).heats[0],h)
})

test('双单 · 无效输入、空位和上限，未确认时零写入',()=>{
  const {s,h,save}=group()
  assert.deepEqual(O.parse('Ｔ-０１７，３１、? #23','A'),['T-017','T-031','?','T-023'])
  const initial=structuredClone(s)
  for(const patch of [{first:'1 2'},{second:'1,,2'},{second:'0'},{first:'17 31 23 26 x'},
    {second:'17 '.repeat(201)},{note:'  '},{checked:false},{mode:'release'}]) assert.throws(()=>save(patch))
  assert.deepEqual(s,initial)
  assert.equal(O.align(Array(200).fill('a'),Array(200).fill('a')).fixed.length,200)
  assert.equal(O.original(h),'? ? ? ? ?')
})

test('双单 · 旧档可读，双单分次与课时补正可恢复，篡改共识或已转位拒收',async()=>{
  assert.equal(A.validate(S.demo()).records.length,18)
  const {s,h,save}=group()
  save()
  T.revise(h,{...h,round:2,reason:'合成补正'})
  save({second:first})
  assert.equal(T.context(h,h.marks[0]).round,1)
  assert.equal(T.context(h,h.marks[1]).round,2)
  assert.deepEqual((await A.decode(await A.encode(s))).state,s)
  for(const patch of [{consensus:[1,2,3,4,5]},{sent:[1,2,3]},{b:['T-000']},{version:1}]){
    const bad=structuredClone(s)
    Object.assign(bad.heats[0].orders[0],patch)
    assert.throws(()=>A.validate(bad),/双单/)
  }
})
