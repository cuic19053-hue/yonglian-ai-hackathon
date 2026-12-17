import test from 'node:test'
import assert from 'node:assert/strict'
import B from '../business.js'

test('共享证明按适用学校提醒，更新一份引用不替其他项目确认，归档后仍保留原版',()=>{
  const s=B.seed(),[a,b,c]=s.bids,name='营业执照'
  const read=x=>B.materialInfo(s,x,name)
  const file=B.registerFile(s,{name,scope:a.client,code:'青禾专用',expires:a.due})
  assert.equal(file.rev,2)
  assert.equal(read(a).status,'待换版')
  assert.equal(read(b).status,'可用')
  assert.throws(()=>B.verifyFile(s,b,name,{mode:'shared',ref:2}),/不适用/)
  B.verifyFile(s,a,name,{mode:'shared',ref:2})
  assert.equal(read(a).status,'已核验')
  B.registerFile(s,{name,scope:'*',code:'通用续期',expires:'2027-01-01'})
  assert.deepEqual(B.references(s,name,'*').map(x=>[x.b.id,x.doc.ref,x.doc.status]),
    [['B3',1,'待换版'],['B1',2,'待换版'],['B2',1,'待换版']])
  assert.throws(()=>B.verifyFile(s,a,name,{mode:'shared',ref:2}),/新版/)
  B.verifyFile(s,a,name,{mode:'shared',ref:3})
  assert.equal(read(a).ref,3)
  for(const x of [b,c]){
    assert.equal(read(x).status,'待换版')
    assert.match(B.checklist(s,x),/M1 .*目录 M3 通用续期/)
  }
  assert.equal(B.library(JSON.parse(JSON.stringify(s))).filter(x=>x.name===name).length,3)
})
test('同日截止有效、早一天即拒绝；到期日或范围非法、重名与报价绕过统一拒绝',()=>{
  const s=B.seed(),[b]=s.bids,name='食品经营许可证'
  const reg={name,scope:'*',code:'新证',expires:'2026-12-22'}
  for(const input of [{name:B.priceDoc},{scope:'S81'},{code:' '},{expires:'2026-02-29'}]){
    assert.throws(()=>B.registerFile(s,{...reg,...input}))
  }
  assert.equal(s.library,undefined)
  B.registerFile(s,reg)
  assert.throws(()=>B.registerFile(s,reg),/已登记/)
  assert.throws(()=>B.verifyFile(s,b,name,{mode:'shared',ref:2}),/截标/)
  assert.throws(()=>B.verifyFile(s,b,name,{mode:'ready',note:'原件',expires:'2026-12-22'}),/截标/)
  assert.equal(B.materialInfo(s,b,name).status,'已过期')
  B.registerFile(s,{...reg,code:'新证2',expires:b.due})
  B.verifyFile(s,b,name,{mode:'shared',ref:3})
  assert.equal(B.materialInfo(s,b,name).ready,true)
  b.due='2026-12-24'
  assert.equal(B.materialInfo(s,b,name).status,'已过期')
})
test('自备材料和项目缺口不随目录自动改写，手工同名字段安全',()=>{
  const s=B.seed(),b=s.bids[0],name='配送方案'
  B.verifyFile(s,b,name,{mode:'ready',note:'自备',undated:true})
  B.registerFile(s,{name,code:'新方案',scope:'*',expires:'2027-12-01'})
  assert.equal(B.materialInfo(s,b,name).status,'已核验')
  assert.equal(B.materialInfo(s,s.bids[1],name).status,'待核验')
  B.verifyFile(s,b,name,{mode:'missing',note:'待补充'})
  assert.equal(B.materialInfo(s,b,name).status,'待补齐')
  b.docs.push({name:'__proto__',group:1,source:'人工'})
  B.verifyFile(s,b,'__proto__',{mode:'missing',note:'缺件'})
  assert.equal(Object.getPrototypeOf(b.changes),Object.prototype)
})

test('改截标或同校条款保留未补备注，已核验转待核，过期优先，换校不带原校依据',()=>{
  const s=B.seed(),b=s.bids[0],name='营业执照'
  B.verifyFile(s,b,name,{mode:'missing',note:'缺盖章页'})
  B.verifyFile(s,b,'检测报告',{mode:'shared',ref:1,note:'青禾专用'})
  B.verifyFile(s,b,'配送方案',{mode:'ready',expires:'2026-12-23',note:'冷链版'})
  b.due='2026-12-24'
  b.changes=B.reviewMaterials(b,b.docs,'截标日已变更')
  assert.equal(B.materialInfo(s,b,name).status,'待补齐')
  assert.match(B.materialInfo(s,b,name).note,/缺盖章页/)
  assert.equal(B.materialInfo(s,b,'检测报告').status,'待核验')
  assert.equal(B.materialInfo(s,b,'配送方案').status,'已过期')
  B.verifyFile(s,b,'检测报告',{mode:'shared',ref:1,note:'新核验'})
  assert.equal(B.materialInfo(s,b,'检测报告').ready,true)
  b.changes=B.reviewMaterials(b,b.docs,'招标要求已变更')
  assert.equal(B.materialInfo(s,b,'检测报告').ready,false)
  assert.match(B.checklist(s,b),/缺盖章页/)
  b.changes=B.reviewMaterials(b,b.docs,'',true)
  b.client='S2'
  assert.doesNotMatch(B.checklist(s,b),/缺盖章页|新核验|青禾专用|冷链版/)
  assert.equal(B.materialInfo(s,b,name).status,'待核验')
})
