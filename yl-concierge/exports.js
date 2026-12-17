/* 仅生成静态文件。打印稿没有脚本或远程引用。 */
window.Out = (function(){
  const {escape:h,csv,clock,cats,people,day}=YL
  const money=v=>'¥'+(v/100).toLocaleString('zh-CN',{minimumFractionDigits:v%100?2:0,maximumFractionDigits:2})
  const num=v=>(v/100).toFixed(2)
  const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.map(x=>`<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(x=>`<tr>${x.map(v=>`<td>${h(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  const p=v=>`<p>${h(v)}</p>`
  const names=['出团通知单','人员名单','分房表','行程单','应急联络卡']
  function edition(d,materials=false){
    const part=(k,v)=>k+String(v).padStart(2,'0')
    const q=d.quoted&&d.qRev?part('Q',d.qRev):'试算'
    const m=d.docs&&d.mRev?part('M',d.mRev):'待核'
    return [d.batch,q,materials&&m].filter(Boolean).join('-')
  }
  const ledgerNo=n=>n?'S'+String(n).padStart(2,'0'):'未记录'
  const ledgerEdition=d=>edition(d)+'-'+ledgerNo(d.sRev)
  function heading(d,materials=false,stamp=edition(d,materials)){
    const r=d.r
    return `<div class="dochead"><b>${h(d.title)}</b>　${h(d.id)} · <strong>${h(stamp)}</strong><br>${r.date} 至 ${day(r.date,+r.days-1)}　${people(r)} 人 · ${r.adults} 成人 / ${r.children} 儿童</div>`
  }
  function weatherNote(d,plan){
    const dates=d.rain?plan.days.map(x=>x.date):d.rainDates||[]
    return dates.length?p('雨天日期 '+dates.join('、')+'，当日户外项目停开，请按本版行程参加。'):''
  }
  function revisionNote(d,plan,q){
    if(!d.docs||!d.mRev||d.mRev===1)return ''
    const before=d.versions?.findLast(x=>x.m&&x.m<d.mRev)
    const items=[]
    if(before){
      if(before.date!==d.r.date||before.days.length!==plan.days.length)items.push('出发日期及天数')
      if(before.adults!==d.r.adults||before.children!==d.r.children)items.push('出行人数')
      if(before.meet.time!==d.meet.time||before.meet.place!==d.meet.place)items.push('集合时间地点')
      if(before.meet.guide!==d.meet.guide||before.meet.code!==d.meet.code)items.push('领队及应急联系')
      if(before.room!==d.versions.at(-1).room||before.rows[1].name!==q.rows[1].name)items.push('住宿安排')
      if(plan.days.some((_,i)=>(before.rows[0].services?.[i]?.name||before.rows[0].name)!==(q.rows[0].services?.[i].name||q.rows[0].name))||before.rows[2].name!==q.rows[2].name)items.push('交通餐饮')
      const current=d.versions.at(-1)
      if(JSON.stringify(before.days)!==JSON.stringify(current.days)||JSON.stringify(before.rain)!==JSON.stringify(current.rain))items.push('每日活动和结束时间')
    }
    return p('请停用旧版通知与行程。'+(items.length?'本次请重点核对'+items.join('、')+'。':'请以本次版号为准。'))
  }
  function paper(title,body,d,materials=false,stamp=edition(d,materials)){
    // 纸张拆开也能核版。打印页眉只取固定标题、团号与版本，不拼接客户原文。
    const label=[title,d.id,stamp].join('　·　').replace(/[^A-Za-z0-9\u4e00-\u9fff·　 -]/g,'')
    return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${h(title)}</title>
    <style>body{margin:32px auto;max-width:860px;padding:0 20px;font:15px/1.7 "PingFang SC","Microsoft YaHei",sans-serif;color:#193834;overflow-wrap:anywhere}
    h1,h3{color:#006c5a;margin:1em 0 .5em}h1{font-size:26px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{border:1px solid #adc4c2;padding:6px;text-align:left}th{background:#f2f8f6}tr,.contact,section{break-inside:avoid}.contact{border:1px dashed #687977;margin:12px 0;padding:14px}.dochead{border-bottom:2px solid #198576;padding-bottom:1em}footer{margin-top:28px;font-size:12px;color:#64736e}
    @page{margin:16mm 13mm 14mm;
      @top-left{content:"${label}";font:600 10pt "Microsoft YaHei",sans-serif;color:#154c41}
      @top-right{content:"第 " counter(page) " / " counter(pages) " 页";font:10pt sans-serif}
    }
    @media print{
      body{margin:0;padding:0;font-size:10pt;line-height:1.45}h1{margin-top:0;font-size:16pt}
      table{font-size:10pt}th,td{padding:4px 6px}h3{break-after:avoid}
      p{margin:.6em 0}.contact{margin:8px 0;padding:12px}footer{margin-top:14px}
    }</style><body>
    <h1>永联私享 · ${h(title)}</h1>${body}<footer>合成数据演示 · 无实际预订、支付或联络效力 · 可使用浏览器打印或另存为 PDF</footer></body></html>`
  }
  function hotelDeparture(hotel){
    return hotel+' 集合出发（具体点位请与领队核实）'
  }
  function itinerary(plan,hotel=''){
    return plan.days.map((d,i)=>`<h3>第 ${i+1} 天　${d.date} · 预计车程 ${d.drive} 分钟</h3>`+
      (!d.visits.length?p('当天未安排体验，暂作自由活动。请核实午餐及接驳时间。'):'')+
      table(['时间','活动','抵达前车程'],d.events.map((x,j)=>[clock(x.at)+(x.end>x.at?'–'+clock(x.end):''),
        i&&j===0&&hotel?hotelDeparture(hotel):x.name,x.trip?x.trip+' 分钟':'集合']))).join('')
  }
  function roomRows(d){
    const rooms=new Map()
    for(const x of d.roster){
      const room=x.room.trim()
      if(!rooms.has(room)) rooms.set(room,[])
      rooms.get(room).push(x.name+'（'+x.kind+' · '+x.contact+'）')
    }
    return [...rooms].sort(([a],[b])=>a.localeCompare(b,'zh-CN',{numeric:true})).map(([id,list])=>[id,list.join('、'),list.length])
  }
  const rosterRows=d=>[['姓名','类型','联络代号','房号'],...d.roster.map(x=>[x.name,x.kind,x.contact,+d.r.days>1?x.room.trim():'无住宿'])]
  function doc(d,plan,q,i){
    const r=d.r,m=d.meet,room=+r.days>1
    const meet=r.date+' '+m.time+'　'+m.place+'集合，09:00 从游客中心出发。'
    const contact='领队 '+m.guide+'　应急联络代号 '+m.code+'（模拟）'
    const stay=room?q.rows[1].name+' · '+(r.room==='2'?'双床房':'单人间')+' · '+(+r.days-1)+' 晚':'当天往返，无需分房。'
    const rain=d.rain?plan.days.map(x=>x.date):d.rainDates||[]
    const hotel=room&&(!d.docs||d.materialLayout===2)?q.rows[1].name:''
    const overview=plan.days.map((v,k)=>p('第 '+(k+1)+' 天 · '+(rain.includes(v.date)?(v.visits.length?'雨天室内方案 · ':'雨天 · '):'')+
      (hotel&&k?v.date+' '+clock(v.events[0].at)+' '+hotelDeparture(hotel)+' · ':'')+
      (v.events.filter(x=>x.site!=null).map(x=>clock(x.at)+' '+x.name).join('、')||'当天未安排体验，暂作自由活动')+' · '+clock(v.events.at(-1).at)+(k===plan.days.length-1?' 散团':' 抵达酒店'))).join('')
    const changes=revisionNote(d,plan,q)+weatherNote(d,plan)
    const reminder=r.notes?p('接送、食宿和特殊需求请与领队单独核实。'):''
    const content=[
      ()=>p('各位团员，请按以下安排准时集合。')+p(meet)+p('用车　'+q.rows[0].name)+p('住宿　'+stay)+p('用餐　'+q.rows[2].name)+changes+overview+reminder+p(contact)+p('请照看同行儿童，出发前与领队确认饮食禁忌及变更。'),
      ()=>table(rosterRows(d)[0],rosterRows(d).slice(1)),
      ()=>p(stay)+(room?table(['房号','同住人员','人数'],roomRows(d)):''),
      ()=>p(meet)+changes+itinerary(plan,hotel)+p('根据模拟车程及开放时段编排，活动与接驳以领队通知为准。'),
      ()=>d.roster.map(x=>`<div class="contact"><b>${h(x.name)}　${h(x.kind)} · ${h(x.contact)}</b><br>${h(d.id)} · ${h(edition(d,true))}　${h(meet)}<br>${h(contact)}<br>走散时请留在安全位置，向园区服务点出示此卡联系领队。</div>`).join('')
    ]
    return heading(d,true)+content[i]()
  }
  function materials(d,plan,q){
    const withVersion=rows=>csv(rows.map((row,i)=>[...row,...(i?[d.id,edition(d,true)]:['团号','版本'])]))
    return [...names.map((s,i)=>['0'+(i+1)+'-'+s+'.html',paper(s,doc(d,plan,q,i),d,true)]),
      ['人员名单.csv',withVersion(rosterRows(d))],['分房表.csv',withVersion(+d.r.days>1?[['房号','同住人员','人数'],...roomRows(d)]:[['住宿'],['当天往返，无需分房']])]]
  }
  function guestFiles(d,plan,q){
    if(!d.quoted||!d.docs)throw Error('请先确认材料')
    // 只生成允许交给团员的两页。无需构造包含全团身份的文件再筛选。
    return [0,3].map(i=>[d.id+'-'+edition(d,true)+'-'+names[i]+'.html',paper(names[i],doc(d,plan,q,i),d,true)])
  }
  function materialZip(d,files){
    const last=d.versions?.at(-1)
    if(!d.quoted||!d.docs||!last?.time||last.q!==d.qRev||last.m!==d.mRev)throw Error('请先确认本版材料')
    return YL.zip(files,last.time)
  }
  // 只与当前团导出的原件比较，不解压或执行选入的文件，也不将文件读入本机存档。
  async function verifyFiles(d,plan,q,scope,files){
    if(!['guest','internal'].includes(scope))throw Error('请选择材料用途')
    if(!files.length||files.length>14)throw Error('每次请选择 1–14 个原件')
    if(files.some(f=>!(/\.(zip|csv|html)$/i.test(f.name))||!f.size||f.size>2*1024*1024))
      throw Error('请选择本应用导出的 ZIP、HTML 或 CSV，每份非空且不超过 2 MB')
    const zip=files.some(f=>/\.zip$/i.test(f.name))
    if(zip&&files.length!==1)throw Error('一次只核对一个原始 ZIP，或多选解压后的 HTML、CSV')
    const guest=scope==='guest'
    const all=materials(d,plan,q),visible=guestFiles(d,plan,q)
    const labels=[...names,'人员名单 CSV','分房表 CSV']
    const target=guest?[0,3]:all.map((_,i)=>i)
    const match=new Set(),issues=[]
    const same=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i])
    if(zip){
      const bytes=new Uint8Array(await files[0].arrayBuffer())
      const matches=async rows=>same(bytes,new Uint8Array(await materialZip(d,rows).arrayBuffer()))
      if(await matches(guest?visible:all))target.forEach(i=>match.add(i))
      else if(await matches(guest?all:visible))issues.push(guest?'选中的是内部整包，含全团个人资料，请勿转给团员':'选中的是团员包，缺少内部材料')
      else issues.push('与当前版原包不符。请检查团号、版本及是否重新压缩')
    }else{
      const originals=all.map(([,s])=>YL.encode(s))
      for(const file of files){
        const bytes=new Uint8Array(await file.arrayBuffer())
        const i=originals.findIndex(b=>same(bytes,b))
        if(i<0)issues.push(file.name+' 与本版原件不符')
        else if(!target.includes(i))issues.push(file.name+' 是内部资料，请勿转给团员')
        else if(!file.name.toLowerCase().endsWith(i<5?'.html':'.csv'))issues.push(file.name+' 的扩展名与内容不符')
        else if(match.has(i))issues.push(file.name+' 重复选入了'+labels[i])
        else match.add(i)
      }
    }
    const missing=target.filter(i=>!match.has(i)).map(i=>labels[i])
    return {matched:match.size,count:target.length,missing,issues,ok:!missing.length&&!issues.length}
  }
  function fieldSheet(d,plan,q,list){
    if(!d.docs||!list)throw Error('本版材料未确认')
    const group=(label,rows)=>rows.length?
      '<h3>'+h(label)+' · '+rows.filter(x=>!x.done).length+' 项待核</h3>'+
      table(['核对','项目','提示'],rows.map(x=>[x.done?'已核':'□',x.label,x.hint])):''
    const body=heading(d,true)+p('限领队内部使用 · 手工核对快照，合计待核 '+list.left+' 项。纸面勾选请另行在本机更新。')+
      (list.previous?p('本次替换 '+list.previous+'。请停用所有早期材料，未按新版本核过的卡不要继续使用。'):'')+
      p(d.meet.time+'　'+d.meet.place+'集合 · 领队 '+d.meet.guide+' · '+d.meet.code)+
      p('用车 '+q.rows[0].name+' · 用餐 '+q.rows[2].name+(+d.r.days>1?' · 住宿 '+q.rows[1].name:' · 当日往返'))+
      (d.r.notes?p('另有接待备注。请与顾问私下核实，勿在公开场合宣读。'):'')+
      group('本版材料',list.files)+group('已移出或更改身份 · 仅核停用旧卡',list.old)+
      group('本版在团人员 · 核对应急卡',list.cards)+itinerary(plan,d.materialLayout===2?q.rows[1].name:'')
    return paper('领队核对单 · 内部',body,d,true)
  }
  function quoteFiles(d,plan,q){
    const body=heading(d)+p('致 '+d.r.name+'　'+(d.quoted?'已确认报价':'内部试算，尚未确认'))+
      `<h3>整团报价　${money(q.total)}　·　人均约 ${money(q.each)}</h3>`+
      p('已含 '+d.rate+'% 服务费。包含 '+q.rows.filter(x=>x.qty).map(x=>cats[x.k]).join('、')+'。')+
      p('住宿　'+(+d.r.days>1?Math.ceil(people(d.r)/+d.r.room)+' 间'+(d.r.room==='2'?'双床房':'单人间')+' · '+(+d.r.days-1)+' 晚':'当天往返'))+
      weatherNote(d,plan)+(d.r.notes?p('特殊需求请单独与顾问核实。'):'')+
      (plan.days.some(day=>!day.visits.length)?p('部分日期没有可用项目，暂作自由活动，请核实。'):'')+
      (plan.unmet.length?p('未安排的偏好　'+plan.unmet.join('、')):'')+itinerary(plan)
    const costs=q.rows.filter(x=>x.qty).flatMap(x=>x.services?
      x.services.map(t=>['交通 '+t.date,t.name,1,'元 / 车天',t.price,num(t.price*100),t.source+' · '+t.arrival+' 到车 · 未预订',t.cap,t.until]):
      [[cats[x.k],x.name,x.qty,x.unit,x.val,num(x.amount),x.label||'样例',x.cap,x.until||'未提供']])
    return [['客户报价单.html',paper('行程报价单',body,d)],
      ['内部成本明细.csv',csv([['项目','供应商','计费基数','单位','单价或折扣','成本（元）','来源','可供量','有效至'],...costs,['总成本',num(q.cost)],['服务费',num(q.fee)],['整团报价',num(q.total)],['人均约',num(q.each)],['团号',d.id],['版本',edition(d)]])]]
  }
  const bytes=f=>Uint8Array.from(atob(f.data),c=>c.charCodeAt(0))
  const ref=(e,i)=>/^F\d+$/.test(e.ref)?e.ref:String(i+1)
  const filePath=(e,f,i,j)=>'附件/'+ref(e,i)+'-'+(j+1)+'.'+(['jpg','jpeg','png','csv','pdf'].includes(f.ext)?f.ext:'bin')
  const qId=n=>n?'Q'+String(n).padStart(2,'0'):'未记录'
  function settlement(d,q,rec){
    const stamp=ledgerEdition(d),status=d.settled?'已结算':'草稿'
    const list=[['费用编号','发生日期','类别','供应方','实付（元）','票号','票面（元）','实付减票面（元）','核验','附件路径','备注','团号','本次版本','录入报价','最近复核','结算状态','首录费用版','首录实付（元）','首录票面（元）'],
      ...d.entries.map((e,i)=>[ref(e,i),e.date,cats[e.cat],e.vendor,num(e.cost),e.no,num(e.bill),rec.gaps[i]/100,rec.issues[i].join('、')||(e.checked?'人工复核':'相符'),e.files.map((f,j)=>filePath(e,f,i,j)).join('、'),e.note,d.id,stamp,qId(e.originQ),qId(e.reviewQ),status,ledgerNo(e.original?.s),e.original?num(e.original.cost):'',e.original?num(e.original.bill):''])]
    const sums=[['类别','预算成本（元）','实付（元）','票面（元）','超支（元）'],...rec.rows.map((x,i)=>[cats[i],num(x.budget),num(x.cost),num(x.bill),(x.cost-x.budget)/100]),['合计',num(q.cost),num(rec.cost),num(rec.bill),(rec.cost-q.cost)/100]]
    const lines=d.entries.map((e,i)=>{
      const links=e.files.map((f,j)=>{
        const path=filePath(e,f,i,j)
        return '<a href="'+h(path)+'">'+h(path)+'</a>'
      }).join(' · ')
      const gap=rec.gaps[i],issues=rec.issues[i]
      return '<section><h3>'+h(ref(e,i)+' · '+cats[e.cat]+' · '+e.vendor)+'</h3>'+
        p(e.date+'　票号 '+(e.no||'未填')+'　录入 '+qId(e.originQ)+' / 最近复核 '+qId(e.reviewQ))+
        p(e.original?'首录 '+ledgerNo(e.original.s)+'　实付 '+money(e.original.cost)+'　票面 '+money(e.original.bill):'首录金额未记录')+
        p('实付 '+money(e.cost)+'　票面 '+money(e.bill)+'　实付减票面 '+(gap>0?'+':'')+num(gap)+' 元')+
        p(issues.join('、')||(e.checked?'人工复核':'票款相符'))+
        (e.note?p('备注　'+e.note):'')+(links?'<p>原附件　'+links+'</p>':'')+'</section>'
    }).join('')
    const body=heading(d,false,stamp)+p(d.settled?'人工已确认结算':'核对草稿 · 尚未结算')+p('报价 '+money(q.total)+'　实付 '+money(rec.cost)+'　报价减实付 '+money(rec.margin))+table(sums[0],sums.slice(1))+
      p('票款差额 '+money(rec.cost-rec.bill)+'　问题笔数 '+rec.issues.filter(x=>x.length).length+'　未录类别 '+(rec.missing.join('、')||'无'))+
      p('逐笔票面少于实付 '+money(rec.short)+'，多于实付 '+money(rec.excess)+'。解压后可按费用编号打开相对路径中的模拟附件。')+lines
    return [['对账单.html',paper('费用对账单 · '+status,body,d,false,stamp)],['核对汇总.csv',csv([...sums,['团号',d.id],['版本',stamp],['结算状态',status],['逐笔票面少于实付',num(rec.short)],['逐笔票面多于实付',num(rec.excess)]])],['费用台账.csv',csv(list)],
      ...d.entries.flatMap((e,i)=>e.files.map((f,j)=>[filePath(e,f,i,j),bytes(f)]))]
  }
  function download(name,blob){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name;document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  return {edition,ledgerNo,ledgerEdition,money,num,table,names,doc,materials,guestFiles,materialZip,verifyFiles,fieldSheet,quoteFiles,settlement,download,bytes}
})()
