import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
const header='日期,时间,场地,训练编号,项目,成绩,轮次'
const clean='2026-12-15,16:43,A,T-017,50,8.05,2'
test('粘贴保留分隔位置，不能借用轮次补成绩或借项目补编号',()=>{
  for(const raw of [
    '2026-12-15,16:43,A,T-017,50,,2',
    '2026-12-15，16:43，A，，50，100，2',
    '2026-12-15 16:43 A 50米 17 1',
    '2026-12-15 16:43 A T-017 50米 第2轮',
    '2026-12-15\t16:43\tA\tT-017\t50\t\t2'
  ]) assert.ok(S.batchReview(raw).rows[0].errors.length,raw)
  assert.equal(S.batchReview(header.replaceAll(',','\t')+'\n'+clean.slice(0,-1).replaceAll(',','\t')).rows[0].errors.length,0)
})
test('同批撞号双方都保留原行，已通过项目可单独重试，保留表头和缺失值',()=>{
  const repeated=clean.replace('16:43','16:45')
  const diff=repeated.replace('8.05','7.12')
  const missing=clean.replace('8.05','')
  const raw=[header,clean,repeated,diff,missing].join('\n')
  const v=S.batchReview(raw)
  assert.deepEqual(v.rows.map(t=>t.errors.length>0),[false,true,true,true])
  assert.equal(v.remaining,[header,repeated,diff,missing].join('\n'))
  const state=S.demo()
  S.add(state,v.rows.filter(t=>!t.errors.length).map(t=>t.value),'CSV 导入')
  assert.equal(state.records.length,19)
  assert.equal(state.records[0].student,'')
  const r=S.batchReview(v.remaining,state.records)
  assert.ok(r.rows.every(t=>t.errors.length))
  const fixed=r.remaining.replace('7.12,2','7.12,1').replace('50,,2','50,8.12,1')
  assert.ok(S.batchReview(fixed,state.records).rows.every(t=>!t.errors.length))
})
test('同分钟两条明确轮次遇到一条缺轮次，不能按文件先后擅自保留',()=>{
  for(const list of [[clean,clean.slice(0,-1),clean.slice(0,-1)+'3'],[clean.slice(0,-1),clean,clean.slice(0,-1)+'3']]){
    const v=S.batchReview(list.join('\n'))
    assert.ok(v.rows.every(r=>r.errors.length))
  }
})
