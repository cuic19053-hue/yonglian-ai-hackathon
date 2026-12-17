import test from 'node:test'
import assert from 'node:assert/strict'
import S from '../core.js'

const row={date:'2026-12-15',time:'16:42',venue:'A',bib:'T-017',event:'50',score:7.86}
const empty=()=>({records:[],log:[],seq:0})
const at='2026-12-15T10:00:00.000Z'

test('示例含四类复核结果及待确认数据，记录和日志相互独立',()=>{
  const a=S.demo(),b=S.demo()
  assert.equal(a.records.length,18)
  assert.deepEqual([...new Set(a.records.map(S.status))].sort(),Object.keys(S.STATES).sort())
  assert.equal(a.records.filter(r=>r.state==='linked').length,12)
  assert.equal(new Set(a.records.map(S.signature)).size,18)
  assert.equal(new Set(a.records.map(r=>r.id)).size,18)
  a.records[0].score=6
  assert.equal(a.log[0].after.score,7.86)
  assert.deepEqual(S.demo(),b)
  assert.match(S.STORE_KEY,/^yl-sports:/)
})

test('结构化两类文本、中文全角标点和英语单行读数',()=>{
  const lines=[
    '日期：2026年12月15日 时间：16:42 场地：田径场A区 训练编号：T-017 项目：50米 成绩：7.86秒',
    '2026-12-15 16:42 A T-017 50m 7.86s',
    '2026/12/15 16:42 田径场A区 17 50 7.86',
    '2026-12-15,16:42,a,017,50,7.86',
    '训练编号 T017　项目 50米 成绩 7.86秒 日期 2026.12.15 时间 16:42 场地 A'
  ]
  for(const line of lines){
    const t=S.preview(line)[0]
    assert.deepEqual(t.errors,[],line)
    assert.deepEqual(t.value,row)
  }
})

test('CSV 读入 UTF-8 BOM、乱序表头、引号、空行和 Excel 制表符',()=>{
  const csv='\ufeff"项目（米）","成绩（秒）",场地,时间,日期,编号\r\n\r\n"50米",7.86,A,16:42,2026-12-15,17'
  assert.deepEqual(S.preview(csv,[],true)[0],{line:3,raw:csv.split('\n')[2],value:row,errors:[]})
  assert.deepEqual(S.preview(S.values(row).join('\t'))[0].value,row)
  const template=S.toCSV([S.LABELS,S.values(row)])
  assert.deepEqual(S.preview(template,[],true)[0].value,row)
})

test('空内容、超量、缺列、未闭合引号和多余信息有明确错误',()=>{
  assert.throws(()=>S.preview('  '),/先输入/)
  assert.throws(()=>S.preview(S.LABELS.join(',')),/还没有/)
  assert.throws(()=>S.preview('时间,训练编号\n16:10,T-017',[],true),/六列/)
  assert.throws(()=>S.preview('1\n'.repeat(201)),/200/)
  assert.match(S.preview('2026-12-15,16:58,A',[],true)[0].errors.join(),/6 列/)
  assert.match(S.preview('日期,时间,场地,训练编号,项目,成绩\n2026-12-15,16:58,"A,T-031,50,7.92',[],true)[0].errors.join(),/引号/)
  assert.ok(S.preview(S.SAMPLE.split('\n')[0]+' 另一条')[0].errors.length)
})
test('校验日历真实日期、24 小时时间、场地、编号和计时范围',()=>{
  const bad={date:['2026-02-29','2026-11-31','2026-14-01',''],time:['24:00','16:60','6:5','18:20:00'],venue:['D','A1',''],bib:['T-000','T-1000','X-017',''],event:['25','800',''],score:['1.002','NaN','Infinity','-1','0','601','1e2','=1+1','']}
  for(const [field,values] of Object.entries(bad)) for(const v of values) {
    assert.ok(S.validate({...row,[field]:v}).errors.length,field+'='+v)
  }
  assert.equal(S.validate({...row,date:'2024-2-29',time:'9:02',bib:'#17',score:'7.86秒'}).errors.length,0)
})
test('三项规则按半开区间生效，不依据成绩或姓名推断',()=>{
  const check=(props)=>S.match({...row,...props})
  assert.equal(check({time:'16:00'}).kind,'ready')
  assert.equal(check({time:'16:59'}).exact[0].student.name,'林子越')
  assert.equal(check({score:42}).exact[0].student.name,'林子越')
  assert.match(check({time:'17:00'}).reason,/时间/)
  assert.match(check({venue:'C'}).reason,/场地/)
  assert.deepEqual(check({date:'2026-12-16'}).closest.checks,[false,true,true])
  assert.match(check({bib:'T-999'}).reason,/编号/)
  assert.equal(check({bib:'T-023',time:'16:29'}).exact.length,1)
  assert.equal(check({bib:'T-023',time:'16:30'}).exact.length,2)
  assert.equal(check({bib:'T-023',time:'17:00'}).exact[0].student.name,'沈一航')
})
test('预览同时标记库内和批次内重复，整批失败时不改状态',()=>{
  const data=empty()
  S.add(data,[row],'手工录入')
  const orig=structuredClone(data)
  const second={...row,time:'16:50'}
  const entries=[row,second,{...second,score:9.1}]
  const result=S.preview(S.toCSV(entries.map(S.values)),data.records,true)
  assert.deepEqual(result.map(r=>r.errors.length),[1,0,1])
  assert.throws(()=>S.add(data,[second,row],'CSV 导入'),/重复/)
  assert.throws(()=>S.add(data,[second,{...row,score:0}],'CSV 导入'),/成绩/)
  assert.throws(()=>S.add(data,[second,second],'CSV 导入'),/重复/)
  assert.deepEqual(data,orig)
})
test('多人冲突必须指定候选人和依据，记录人工决策',()=>{
  const data=empty()
  const [r]=S.add(data,[{...row,bib:'T-023'}],'截图识别')
  assert.equal(S.status(r),'conflict')
  assert.throws(()=>S.decide(data,r.id,'关联',{student:'YL2602'}),/依据/)
  assert.throws(()=>S.decide(data,r.id,'关联',{student:'YL2601',reason:'核对名单'}),/候选人/)
  assert.equal(data.log.length,1)
  S.decide(data,r.id,'关联',{student:'YL2605',reason:'现场签名为二班'},at)
  assert.equal(r.student,'YL2605')
  assert.equal(data.log[0].when,at)
  assert.equal(data.log[0].before.student,'')
  assert.equal(data.log[0].after.note,'现场签名为二班')
  assert.throws(()=>S.decide(data,r.id,'拒配',{reason:'重复操作'}),/先撤回/)
})
test('未匹配不能强制关联，拒配、撤回均留痕并可重新核对',()=>{
  const data=empty()
  const [r]=S.add(data,[{...row,venue:'B'}],'文本提取')
  assert.throws(()=>S.decide(data,r.id,'关联',{student:'YL2601'}),/候选人/)
  assert.throws(()=>S.decide(data,r.id,'拒配',{reason:'  '}),/原因/)
  S.decide(data,r.id,'拒配',{reason:'未在场地出现'})
  assert.equal(r.state,'rejected')
  S.decide(data,r.id,'撤回',{reason:'重新检查原始成绩'})
  assert.equal(r.state,'pending')
  assert.deepEqual(data.log.map(l=>l.action),['撤回','拒配','导入'])
  assert.equal(data.log[1].after.state,'rejected')
  assert.throws(()=>S.decide(data,r.id,'撤回',{reason:'再次撤回'}),/仍在复核/)
})
test('更正撤销旧关联，原值和新值分别留痕，禁止无变化、无理由和撞号',()=>{
  const data=empty()
  const [r]=S.add(data,[row,{...row,time:'16:50'}],'手工录入')
  S.decide(data,r.id,'关联',{student:'YL2601'})
  assert.throws(()=>S.decide(data,r.id,'更正',{fields:{...row,score:8}}),/原因/)
  assert.throws(()=>S.decide(data,r.id,'更正',{fields:row,reason:'核查'}),/修改/)
  assert.throws(()=>S.decide(data,r.id,'更正',{fields:{...row,time:'16:50'},reason:'误录'}),/重复/)
  assert.equal(r.state,'linked')
  S.decide(data,r.id,'更正',{fields:{...row,bib:'T-031'},reason:'纸单误读'})
  assert.equal(r.state,'pending')
  assert.equal(r.student,'')
  assert.equal(data.log[0].before.bib,'T-017')
  assert.equal(data.log[0].after.bib,'T-031')
  assert.equal(S.trend(data.records,'YL2601','50').rows.length,0)
  S.decide(data,r.id,'关联',{student:'YL2603'})
  assert.equal(S.trend(data.records,'YL2603','50').best,7.86)
})
test('趋势按同一学员与项目统计，顺序、最佳、均值、上次差值及空态正确',()=>{
  const data=S.demo()
  const before=S.trend(data.records,'YL2601','50')
  assert.equal(before.rows.length,6)
  assert.equal(before.best,7.97)
  assert.equal(before.delta,-.06)
  S.decide(data,data.records[0].id,'关联',{student:'YL2601'})
  const trend=S.trend(data.records,'YL2601','50')
  assert.equal(trend.rows.length,7)
  assert.equal(trend.best,7.86)
  assert.equal(trend.avg.toFixed(2),'8.14')
  assert.equal(trend.delta,-.11)
  assert.equal(S.trend(data.records,'YL2601','100').avg,null)
  assert.equal(S.trend(data.records,'YL2603','50').delta,null)
})
test('导出含合成学员、匹配状态和依据，含特殊字符的内容不会被当成表格公式',()=>{
  const csv=S.exportRecords(S.demo().records)
  assert.equal(csv[0],'\ufeff')
  assert.match(csv,/林子越/)
  assert.match(csv,/未匹配/)
  assert.match(csv,/现场名单/)
  assert.equal(S.toCSV([['=SUM(A1:A3)','"测试",换行\n后','  @X']]),'\ufeff"\'=SUM(A1:A3)","""测试"",换行\n后","\'  @X"')
})
test('区分合成样例与本机输入，在更正、审计快照和导出时保留原始来源',()=>{
  const state=S.demo()
  assert.ok(state.records.every(r=>r.synthetic))
  assert.ok(state.log.every(l=>l.actor==='合成示例'))
  const [input]=S.add(state,[{...row,time:'16:57'}],'手工录入')
  assert.equal(input.synthetic,false)
  S.decide(state,input.id,'更正',{reason:'确认计时',fields:{...input,score:7.90}})
  assert.equal(state.log[0].before.synthetic,false)
  assert.equal(state.log[0].after.source,'手工录入')
  const csv=S.exportRecords(state.records)
  assert.match(csv,/本机导入/)
  assert.match(csv,/合成示例/)
})
