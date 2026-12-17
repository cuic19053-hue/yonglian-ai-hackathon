import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

test('草稿按同校同月检查，成本、负责人和内部分级不误报，换品牌和等额调价仍提示',()=>{
  const s=B.seed(),c=B.clientOf(s)
  const f={client:c.id,month:s.month,brand:c.brand,basis:B.draftBasis(s,c,s.month)}
  s.follow.push(f)
  B.importCosts(s,'YR-001,6.66')
  c.grade='C';c.manager='模拟甲'
  assert.deepEqual(B.draftIssues(s,f),[])
  s.month='2027-01'
  B.adjust(s,'YR-001','8',860,'5')
  assert.equal(B.latestDraft(s,c.id),undefined)
  assert.deepEqual(B.draftIssues(s,f),[])
  assert.deepEqual(B.draftIssues(s,{...f,basis:null}),['旧稿未记录报价依据'])
  s.month=f.month
  B.adjust(s,'YR-001','6.25',860,'6.66')
  B.adjust(s,'YR-002','24.49',620,'22.50')
  assert.equal(B.summary(B.sheet(s)).revenue,f.basis.revenue)
  assert.deepEqual(B.draftIssues(s,f),['品项、售价或用量'])
  c.brand='天天鲜';c.contact='李老师'
  assert.deepEqual(B.draftIssues(s,f),['档案品牌','对接人','品项、售价或用量'])
})
