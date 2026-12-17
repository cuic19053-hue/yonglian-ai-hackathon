import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

test('要求提取按关键词归卷去重，保留出处、否定句及未识别内容',()=>{
  const result=B.extract('营业执照和配送方案。另附配送计划；无需投标函。\n自有菜地证明。另附分项报价表。')
  assert.deepEqual(result.docs.map(d=>d.name),['营业执照','配送方案','报价明细表'])
  assert.match(result.docs[1].source,/另附配送计划/)
  assert.deepEqual(result.unknown,['无需投标函','自有菜地证明'])
  assert.equal(result.docs[2].group,3)
})
test('跨项目同人排期含首尾日，区间相交能正确解开',()=>{
  const s=B.seed(),[a,b,c]=s.bids
  assert.equal(B.conflicts(s,c).length,0)
  assert.equal(B.conflicts(s,a).length,1)
  assert.equal(B.conflicts(s,a)[0].from,'2026-12-19')
  assert.equal(B.conflicts(s,a)[0].to,'2026-12-21')
  b.start=a.end
  assert.equal(B.conflicts(s,b).length,1)
  b.start='2026-12-22'
  assert.equal(B.conflicts(s,a).length,0)
  b.start='2026-12-19';b.owner='方霖'
  assert.equal(B.conflicts(s,a).length,0)
})
test('拒绝空负责人、非法日期、完稿晚于截标和倒序日期',()=>{
  const b=B.seed().bids[0]
  B.checkBid(b)
  for(const patch of [{owner:' '},{due:'2026-02-30'},{due:'2026-12-19'},{start:'2026-12-25'},{end:''}]){
    assert.throws(()=>B.checkBid({...b,...patch}))
  }
})
test('资料以截标日判定过期，手工核验按项目隔离',()=>{
  const s=B.seed(),[b]=s.bids
  const status=()=>B.materials(s,b).find(d=>d.name==='食品经营许可证').status
  assert.equal(status(),'已过期')
  b.due='2026-12-20'
  assert.equal(status(),'可用')
  b.due='2026-12-23'
  b.changes['食品经营许可证']={ready:true,note:'核对新版'}
  assert.equal(status(),'已核验')
  assert.equal(B.materials(s,b).find(d=>d.name==='配送方案').status,'待补齐')
  assert.equal(B.materials(s,b).at(-1).name,'报价明细表')
})
test('关联强制匹配学校和月份，拦截未确认的低毛利，成本变化后保留旧快照并提示更新',()=>{
  const s=B.seed(),b=s.bids[0]
  assert.throws(()=>B.linkBid(s,b.id,'S2',s.month,true),/不符/)
  assert.throws(()=>B.linkBid(s,b.id,'S1','2027-01',true),/不符/)
  assert.throws(()=>B.linkBid(s,b.id,'S1',s.month,false),/低毛利/)
  assert.equal(B.quoteStatus(s,b),'待关联')
  B.linkBid(s,b.id,'S1',s.month,true)
  assert.equal(B.quoteStatus(s,b),'已关联')
  const old=b.quote.data.lines[0][3]
  B.importCosts(s,'YR-001,8.50')
  assert.equal(b.quote.data.lines[0][3],old)
  assert.equal(B.quoteStatus(s,b),'待更新')
  assert.equal(B.materials(s,b).at(-1).ready,false)
  B.linkBid(s,b.id,'S1',s.month,true)
  assert.equal(b.quote.rev,2)
  assert.equal(B.quoteStatus(s,b),'已关联')
  B.clientOf(s).brand='天天鲜'
  assert.equal(B.quoteStatus(s,b),'待更新')
})
test('导出清单包含缺口、原文、排期和关联版本，避免公式执行',()=>{
  const s=B.seed(),b=s.bids[0]
  b.name='@模拟项目'
  B.linkBid(s,b.id,b.client,b.month,true)
  const csv=B.checklist(s,b)
  for(const token of ["'@模拟项目",'V1','564429.35','食品经营许可证','已过期','待补齐','云栖一中','2026-12-19','原文','资格文件','报价文件'])assert.ok(csv.includes(token),token)
  assert.ok(csv.indexOf('资格文件')<csv.indexOf('技术文件'))
})

