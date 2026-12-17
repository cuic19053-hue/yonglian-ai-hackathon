import test from 'node:test'
import assert from 'node:assert/strict'
import '../core.js'
import '../ledger.js'
import {coverageScene,month} from '../checks/scene.mjs'
const F=YLFinance,L=YLLedger
const at=(c,shop,date)=>c.coverage.days.find(d=>d.shop===shop&&d.day===date)

test('日历将同日缺报、零销售、闭店及三类差异分开，排序不改动原账',()=>{
  const {book,calc,missing,zero}=coverageScene()
  const initial=JSON.stringify(book)
  const pair=at(calc,missing.shop,missing.day)
  const reported=at(calc,zero.shop,zero.day)
  assert.equal(pair.day,reported.day)
  assert.notEqual(L.dayKey(pair),L.dayKey(reported))
  assert.equal(L.stateOf(pair).kind,'missing')
  assert.equal(L.stateOf(reported).kind,'zero')
  assert.equal(L.stateOf(calc.coverage.days.find(d=>d.state==='closed')).kind,'closed')
  const tasks=L.priority(calc.coverage.days)
  assert.equal(tasks[0],pair)
  const kinds=new Set(tasks.map(d=>L.stateOf(d).kind))
  assert.deepEqual(kinds,new Set(['sale','stock','duplicate','missing']))
  assert.equal(JSON.stringify(book),initial)
})

test('独立门店日 · 同一商品重传同时销售不平，保留重传和额外问题提示',()=>{
  const m='2028-02',day=m+'-29',shop='B · 甲'
  const b=F.blank()
  b.calendar=F.calendarFor(m,'闰月排班',[{shop,open:'29',skus:'袋,箱'}])
  const incoming=F.convert(F.sourceFile('原件.csv',F.parseTable([
    F.keys.map(k=>F.fields[k][0]).join(','),[day,shop,'袋',2,0,1,1,8,8,3].join(','),
    [day,shop,'袋',2,0,1,1,8,9,3].join(',')
  ].join('\n'))))
  const book=F.merge(b,incoming,'append',m).book
  const current=()=>at(F.calculate(book,m),shop,day)
  assert.equal(L.stateOf(current()).kind,'duplicate')
  assert.match(L.stateOf(current()).detail,/另有差异/)
  book.rows[1].ignored='核实重传'
  assert.equal(L.stateOf(current()).kind,'partial')
  assert.match(L.stateOf(current()).detail,/已忽略/)
  book.rows[0].ignored='待补证'
  assert.equal(L.stateOf(current()).kind,'ignored')
  assert.equal(current().problem,true)
  assert.equal(F.calculate(book,m).canConfirm,false)
})

test('未给日历不推定缺报或零值，仍可辨识同日重传',()=>{
  const {book,zero,missing}=coverageScene()
  delete book.calendar
  const c=F.calculate(book,month)
  assert.equal(c.coverage.missing,null)
  assert.equal(at(c,missing.shop,missing.day),undefined)
  assert.equal(L.stateOf(at(c,zero.shop,zero.day)).kind,'unknown')
  const repeated=c.coverage.days.find(d=>d.rows.some(r=>r.peers.length))
  assert.equal(L.stateOf(repeated).kind,'duplicate')
  assert.match(L.stateOf(repeated).detail,/日历待核/)
  assert.equal(c.canConfirm,false)
})
