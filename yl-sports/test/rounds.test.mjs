import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'
import {slips,replay} from './replay.mjs'
const next=()=>({seq:0,records:[],log:[]})
const row={date:'2026-12-15',time:'16:43',venue:'A',bib:'T-017',event:'50',score:8.11}
const link={student:'YL2601',reason:'赛次凭据'}
test('手工预核不使用也不生成成绩、项目或轮次',()=>{
  const {value,errors}=S.identityFields({...row,bib:23,score:'?',event:'',round:2})
  assert.deepEqual(errors,[])
  assert.deepEqual(value,{date:row.date,time:row.time,venue:'A',bib:'T-023'})
  assert.equal(S.match(value).exact.length,2)
  assert.throws(()=>S.add(next(),[value],'手工录入'),/成绩/)
})
test('两组事先写定归属的试跑，重复不入库，缺证保留',()=>{
  for(const [i,group] of slips.entries()){
    const ops=i?[1,1,1,null,1,1,1,2,0]:[1,1,1,2,1,null,0,1,1]
    assert.deepEqual(replay(group),{stats:{correct:6,wrong:0,missed:0,pending:1,rejected:1,blocked:1,unexpected:0,ops},initial:{ready:4,conflict:2,missing:2}})
  }
})
test('轮次兼容旧模板，支持乱序、全角和标签，越界/错列拒收',()=>{
  const r={...row,round:2}
  for(const line of [
    S.toCSV([S.ROUND_LABELS,S.roundValues(r)]),
    '轮次,项目,日期,时间,场地,编号,成绩\n02,50,2026-12-15,16:43,A,17,8.11',
    S.values(row).join(' ')+' 第２轮',
    S.values(row).join(' ')+' 2',
    '轮次：2 '+S.values(row).join(' '),
    S.roundValues(r).join('\t')
  ]) assert.deepEqual(S.preview(line)[0].value,r,line)
  for(const round of ['-1','1.5','0','1000','e','2x']) assert.ok(S.validate({...row,round}).errors.length)
  assert.ok(S.preview(S.LABELS.join(',')+'\n'+S.roundValues(r).join(','))[0].errors.length)
  assert.throws(()=>S.preview('日期,时间,场地,训练编号,项目,成绩,成绩\n1'),/表头/)
  assert.deepEqual(S.preview(S.toCSV([S.ROUND_LABELS,S.roundValues(row)]))[0].value,row)
})
test('轮次只消歧成绩，不参与身份匹配，先后顺序按轮次，撤回回滚均值和变化',()=>{
  const state=next()
  const [a,b,c]=S.add(state,[{...row,round:2,score:7.92},{...row,round:1},{...row,round:1,event:100}],'手工录入')
  assert.deepEqual(S.match(a),S.match(c))
  assert.deepEqual(S.peers(state.records,b),[a])
  assert.throws(()=>S.decide(state,b.id,'关联',{student:'YL2601'}),/依据/)
  for(const x of [a,b,c]) S.decide(state,x.id,'关联',link)
  const stats=()=>S.trend(state.records,link.student,'50')
  assert.deepEqual(stats().rows,[b,a])
  assert.equal(stats().delta,-.19)
  assert.equal(stats().avg,(7.92+8.11)/2)
  assert.throws(()=>S.decide(state,b.id,'更正',{fields:row,reason:'删轮次'}),/重复/)
  S.decide(state,a.id,'撤回',{reason:'回看'})
  assert.deepEqual(stats(),{rows:[b],best:8.11,avg:8.11,delta:null})
  assert.match(S.exportRecords(state.records),/轮次/)
})
test('任意一方轮次为空或同轮不因不同读数、来源或拒配绕过去重',()=>{
  for(const [a,b] of [[null,2],[2,null],[1,1],[null,null]]){
    const state=next()
    const [r]=S.add(state,[{...row,round:a}],'手工录入')
    S.decide(state,r.id,'拒配',{reason:'未核实'})
    const input={...row,round:b,score:8.4}
    const before=structuredClone(state)
    assert.match(S.preview(S.toCSV([S.roundValues(input)]),state.records,true)[0].errors.join(),/R00001/)
    assert.throws(()=>S.add(state,[input],'CSV 导入'),/重复/)
    assert.deepEqual(state,before)
  }
})
test('同一张截图更正编号后重导仍拦截，保留原关联与更正轨迹',()=>{
  const state=next(), hash='9'.repeat(64)
  const [r]=S.add(state,[row],'截图识别',undefined,false,hash)
  S.decide(state,r.id,'关联',link)
  S.decide(state,r.id,'更正',{reason:'纸单',fields:{...row,bib:31}})
  assert.equal(r.receipt,hash)
  assert.throws(()=>S.add(state,[row],'截图补录',undefined,false,hash),/重复截图.*R00001/)
  assert.throws(()=>S.add(state,[row,row],'截图识别',undefined,false,hash),/单行/)
  assert.equal(state.log[0].before.student,link.student)
  assert.equal(r.student,'')
  assert.equal(state.records.length,1)
})

test('纠错前旧值换图重放受阻，另有纸单可手工保留并填写依据',()=>{
  const s=next()
  const [r]=S.add(s,[row],'截图识别',undefined,true,'1'.repeat(64))
  S.decide(s,r.id,'更正',{reason:'纠错',fields:{...row,bib:31}})
  for(const source of ['截图识别','截图补录'])
    assert.throws(()=>S.add(s,[row],source,undefined,true,'2'.repeat(64)),/重复截图.*R00001/)
  const [manual]=S.add(s,[row],'手工录入')
  assert.deepEqual(S.historical(s,manual),[r.id])
  assert.throws(()=>S.decide(s,manual.id,'关联',{student:'YL2601'}),/依据/)
  S.decide(s,manual.id,'关联',link)
  assert.equal(manual.student,'YL2601')
  assert.deepEqual(S.historical(s,{...row,event:100}),[])
})
