/* 仅生成静态文件。打印稿没有脚本或远程引用。 */
window.Out = (function(){
  const {escape:h,csv,clock,cats,people,day}=YL
  const money=v=>'¥'+(v/100).toLocaleString('zh-CN',{minimumFractionDigits:v%100?2:0,maximumFractionDigits:2})
  const num=v=>(v/100).toFixed(2)
  const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.map(x=>`<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(x=>`<tr>${x.map(v=>`<td>${h(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  const p=v=>`<p>${h(v)}</p>`
  const names=['出团通知单','人员名单','分房表','行程单','应急联络卡']
  function heading(d){
    const r=d.r
    return `<div class="dochead"><b>${h(d.title)}</b>　${h(d.id)}<br>${r.date} 至 ${day(r.date,+r.days-1)}　${people(r)} 人 · ${r.adults} 成人 / ${r.children} 儿童</div>`
  }
  function paper(title,body){
    return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${h(title)}</title>
    <style>body{margin:32px auto;max-width:860px;padding:0 20px;font:15px/1.7 "PingFang SC","Microsoft YaHei",sans-serif;color:#193834;overflow-wrap:anywhere}
    h1,h3{color:#006c5a;margin:1em 0 .5em}h1{font-size:26px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{border:1px solid #adc4c2;padding:6px;text-align:left}th{background:#f2f8f6}tr,.contact{break-inside:avoid}.contact{border:1px dashed #687977;margin:12px 0;padding:14px}.dochead{border-bottom:2px solid #198576;padding-bottom:1em}footer{margin-top:28px;font-size:12px;color:#64736e}@media print{body{margin:0}h3{break-after:avoid}}</style><body>
    <h1>永联私享 · ${h(title)}</h1>${body}<footer>合成数据演示 · 无实际预订、支付或联络效力 · 可使用浏览器打印或另存为 PDF</footer></body></html>`
  }
  function itinerary(plan){
    return plan.days.map((d,i)=>`<h3>第 ${i+1} 天　${d.date} · 预计车程 ${d.drive} 分钟</h3>`+
      table(['时间','活动','抵达前车程'],d.events.map(x=>[clock(x.at)+(x.end>x.at?'–'+clock(x.end):''),x.name,x.trip?x.trip+' 分钟':'集合']))).join('')
  }
  function roomRows(d){
    const rooms=new Map()
    for(const x of d.roster){
      if(!rooms.has(x.room)) rooms.set(x.room,[])
      rooms.get(x.room).push(x.name+'（'+x.kind+'）')
    }
    return [...rooms].sort(([a],[b])=>a.localeCompare(b,'zh-CN',{numeric:true})).map(([id,list])=>[id,list.join('、'),list.length])
  }
  const rosterRows=d=>[['姓名','类型','联络代号','房号'],...d.roster.map(x=>[x.name,x.kind,x.contact,+d.r.days>1?x.room:'无住宿'])]
  function doc(d,plan,q,i){
    const r=d.r,m=d.meet,room=+r.days>1
    const meet=r.date+' '+m.time+'　'+m.place+'集合，09:00 从游客中心出发。'
    const contact='领队 '+m.guide+'　应急联络代号 '+m.code+'（模拟）'
    const stay=room?q.rows[1].name+' · '+(r.room==='2'?'双床房':'单人间')+' · '+(+r.days-1)+' 晚':'当天往返，无需分房。'
    const content=[
      ()=>p('各位团员，请按以下安排准时集合。')+p(meet)+p('用车　'+q.rows[0].name)+p('住宿　'+stay)+p('用餐　'+q.rows[2].name)+p('特别需求　'+(r.notes||'暂无，请与领队核实'))+p(contact)+p('请照看同行儿童，出发前与领队确认饮食禁忌及变更。'),
      ()=>table(rosterRows(d)[0],rosterRows(d).slice(1)),
      ()=>p(stay)+(room?table(['房号','同住人员','人数'],roomRows(d)):''),
      ()=>p(meet)+itinerary(plan)+p('根据模拟车程及开放时段编排，活动与接驳以领队通知为准。'),
      ()=>d.roster.map(x=>`<div class="contact"><b>${h(x.name)}　${h(x.kind)} · ${h(x.contact)}</b><br>${h(d.id)}　${h(meet)}<br>${h(contact)}<br>走散时请留在安全位置，向园区服务点出示此卡联系领队。</div>`).join('')
    ]
    return heading(d)+content[i]()
  }
  function materials(d,plan,q){
    return [...names.map((s,i)=>['0'+(i+1)+'-'+s+'.html',paper(s,doc(d,plan,q,i))]),
      ['人员名单.csv',csv(rosterRows(d))],['分房表.csv',csv(+d.r.days>1?[['房号','同住人员','人数'],...roomRows(d)]:[['当天往返，无需分房']])]]
  }
  function quoteFiles(d,plan,q){
    const body=heading(d)+p('致 '+d.r.name+'　'+(d.quoted?'已确认报价':'内部试算，尚未确认'))+
      `<h3>整团报价　${money(q.total)}　·　人均约 ${money(q.each)}</h3>`+
      p('已含 '+d.rate+'% 服务费。包含 '+q.rows.filter(x=>x.qty).map(x=>cats[x.k]).join('、')+'。')+
      p('特别需求　'+(d.r.notes||'暂无'))+
      (plan.days.some(day=>!day.visits.length)?p('部分日期没有可用项目，暂作自由活动，请核实。'):'')+
      (plan.unmet.length?p('未安排的偏好　'+plan.unmet.join('、')):'')+itinerary(plan)
    return [['客户报价单.html',paper('行程报价单',body)],
      ['内部成本明细.csv',csv([['项目','供应商','计费基数','单位','单价或折扣','成本（元）'],...q.rows.filter(x=>x.qty).map(x=>[cats[x.k],x.name,x.qty,x.unit,x.val,num(x.amount)]),['总成本',num(q.cost)],['服务费',num(q.fee)],['整团报价',num(q.total)],['人均约',num(q.each)]])]]
  }
  const bytes=f=>Uint8Array.from(atob(f.data),c=>c.charCodeAt(0))
  const filePath=(f,i,j)=>'附件/'+(i+1)+'-'+(j+1)+'.'+f.ext
  function settlement(d,q,rec){
    const list=[['序号','发生日期','类别','供应方','实付（元）','票号','票面（元）','差额（元）','核验','附件路径','备注'],
      ...d.entries.map((e,i)=>[i+1,e.date,cats[e.cat],e.vendor,num(e.cost),e.no,num(e.bill),num(e.cost-e.bill),rec.issues[i].join('、')||(e.checked?'人工复核':'相符'),e.files.map((f,j)=>filePath(f,i,j)).join('、'),e.note])]
    const sums=[['类别','预算成本（元）','实付（元）','票面（元）','超支（元）'],...rec.rows.map((x,i)=>[cats[i],num(x.budget),num(x.cost),num(x.bill),num(x.cost-x.budget)]),['合计',num(q.cost),num(rec.cost),num(rec.bill),num(rec.cost-q.cost)]]
    const body=heading(d)+p(d.settled?'人工已确认结算':'核对草稿 · 尚未结算')+p('报价 '+money(q.total)+'　实付 '+money(rec.cost)+'　报价减实付 '+money(rec.margin))+table(sums[0],sums.slice(1))+p('票款差额 '+money(rec.cost-rec.bill)+'　问题笔数 '+rec.issues.filter(x=>x.length).length+'　未录类别 '+(rec.missing.join('、')||'无'))
    return [['对账单.html',paper('费用对账单',body)],['核对汇总.csv',csv(sums)],['费用台账.csv',csv(list)],
      ...d.entries.flatMap((e,i)=>e.files.map((f,j)=>[filePath(f,i,j),bytes(f)]))]
  }
  function download(name,blob){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name;document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  return {money,num,table,names,doc,materials,quoteFiles,settlement,download,bytes}
})()
