/* 当前团的变更与确认。快照只保留核对所需内容，不复制沟通原文和票据文件。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory(require('./core.js'),require('./coach.js'))
  else root.Flow=factory(root.YL,root.Coach)
})(globalThis,function(C,Coach){
  'use strict'
  const {people,day,clock,route,cats}=C
  const dates=r=>Array.from({length:+r.days},(_,i)=>day(r.date,i))
  const weather=d=>d.rain?dates(d.r):d.rainDates||[]
  const plan=d=>route(d.r,weather(d),d.manual)
  function localDate(){
    const now=new Date()
    return [now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
  }
  function spec(d,k,p=plan(d)){
    const r=d.r
    const schedule=p.days.map(v=>v.date+' '+(v.events.filter(e=>e.site!=null).map(x=>clock(x.at)+' '+x.name).join('、')||'暂无体验，暂作自由活动')+
      '，'+clock(v.events.at(-1).at)+' 结束').join('\n')
    const detail=[r.days+' 车天，每天 1 辆，09:00 出发。\n'+schedule,roomLabel(r),
      people(r)*(2*r.days-1)+' 人餐，含每天午餐与非末日晚餐。',schedule][k]
    return [cats[k]+'询价 · 模拟',r.date+' 至 '+day(r.date,+r.days-1),
      r.adults+' 名成人、'+r.children+' 名儿童',detail,'请说明可供量、'+['每车天价格','每间夜价格','每人餐价格','票面折扣'][k]+'、报价有效期和变更条件。'].join('\n')
  }
  function offers(d,p=plan(d),today=localDate()){
    return C.pricing(d.r,p,d.custom).map((g,k)=>g.map(row=>{
      const key=k+'-'+row.j,a=d.responses?.[key],limit=row.cap
      const cap=a?.cap??limit, unit=k===1?' 间':' 人'
      const need=k===1?rooms(d.r):people(d.r)
      const status=a?.status||'sample'
      const label=({sample:'样例',pending:'待回价',manual:'人工回价',none:'无供应'})[status]
      const priceChanged=status==='manual'&&a.price!=null&&a.price!==row.val
      const outdated=status==='manual'&&(priceChanged||a.spec!==spec(d,k,p))
      const reason=!row.qty?'':status==='pending'||status==='none'?label:
        cap<need?'可供 '+cap+unit+'，需 '+need+unit:
        status==='manual'&&a.until&&a.until<today?'回价已过期':
        priceChanged?'单价与回价记录不符，需复询':outdated?'需求已变，需复询':row.reason
      return {...row,cap,limit,need,status,label:status==='sample'&&row.val!==C.vendors[k][row.j][1]?'手填价 · 样例量':label,outdated,until:a?.until||'',reason}
    }))
  }
  function quote(d,p=plan(d)){
    const q=C.quote(d.r,p,d.custom,d.selected,d.rate)
    q.groups=offers(d,p)
    q.rows=q.groups.map((g,k)=>g[d.selected[k]])
    if(d.coach)Object.assign(q,Coach.price(d,p,q))
    q.blocked=q.rows.filter(x=>x.qty&&x.reason)
    // 只复核受影响类别。服务费率或预算调整本身不改变供应商支出。
    q.bases=q.rows.map((row,k)=>JSON.stringify([
      d.r.date,d.r.days,people(d.r),row.name,row.qty,row.val,
      k===1?d.r.room:null,k===3?[d.r.adults,d.r.children,p.ids,weather(d)]:null
    ]))
    if(d.coach)q.bases[0]=JSON.stringify([q.bases[0],q.rows[0].services.map(x=>[x.date,x.name,x.price])])
    return q
  }
  const expenseRef=n=>'F'+String(n).padStart(4,'0')
  function prepareEntries(d){
    const ids=new Set()
    d.sRev??=d.entries.length?1:0
    d.nextEntry=Math.max(d.nextEntry||1,...d.entries.map(e=>/^F\d+$/.test(e.ref)?+e.ref.slice(1)+1:1))
    for(const e of d.entries){
      if(!/^F\d+$/.test(e.ref)||ids.has(e.ref))e.ref=expenseRef(d.nextEntry++)
      ids.add(e.ref)
    }
  }
  function linkEntry(d,item,old,number=d.nextEntry){
    return {...item,ref:old?.ref||expenseRef(number),originQ:old?old.originQ||0:d.qRev,
      original:old?old.original||null:{cost:item.cost,bill:item.bill,s:(d.sRev||0)+1},
      reviewQ:d.qRev,basis:quote(d).bases[item.cat]}
  }
  function ledgerChange(d,entries,settled=false){
    if(!d.quoted)throw Error('请先确认报价')
    if(d.settled&&(entries!==d.entries||settled))throw Error('请先撤销结算')
    if(settled&&!C.reconciliation(entries,quote(d)).ok)throw Error('请先核实所有费用')
    const next={...d,entries,settled,sRev:(d.sRev||0)+1}
    prepareEntries(next)
    return next
  }
  function weatherChange(d,i){
    if(d.settled)throw Error('请先撤销结算')
    const all=dates(d.r),before=weather(d),on=before.includes(all[i])
    const next={...d,docs:false,quoted:false,keptSchedule:false}
    const affected=i==null?(before.length===all.length?[]:all):all.filter((date,j)=>j===i?!on:before.includes(date))
    next.rain=affected.length===all.length
    next.rainDates=next.rain?[]:affected
    next.manual=i==null?null:route(d.r,affected,plan(d).ids,i).ids
    plan(next)
    return next
  }
  // 最多三天，每天至多三个项目。只从项目较多的一天移到较少的一天，保留每项且逐次复核原约束。
  function redistribute(d,current=plan(d)){
    const empty=ids=>ids.filter(day=>!day.length).length
    const initial=empty(current.ids)
    if(!initial||d.settled)return null
    const seen=new Set(),originalDay=new Map()
    current.ids.forEach((list,i)=>list.forEach(id=>originalDay.set(id,i)))
    let best,score
    const earlier=(a,b)=>{
      const k=a.findIndex((v,i)=>v!==b[i])
      return k>=0&&a[k]<b[k]
    }
    function explore(ids){
      for(const [from,busy] of ids.entries())for(const [to,light] of ids.entries()){
        if(busy.length-light.length<2)continue
        for(let j=0;j<busy.length;j++)for(let k=0;k<=light.length;k++){
          const next=ids.map(row=>row.slice())
          next[to].splice(k,0,next[from].splice(j,1)[0])
          const key=JSON.stringify(next)
          if(seen.has(key))continue
          seen.add(key)
          let candidate
          try{candidate=route(d.r,weather(d),next)}catch{continue}
          if(candidate.count!==current.count||candidate.tickets!==current.tickets)continue
          const n=empty(next),load=next.reduce((sum,list)=>sum+list.length**2,0)
          const moves=next.reduce((sum,list,i)=>sum+list.filter(x=>originalDay.get(x)!==i).length,0)
          const rank=[n,load,moves,candidate.totalDrive,candidate.days.at(-1).events.at(-1).at]
          if(n<initial&&(!best||earlier(rank,score))){best=next;score=rank}
          // 每次移动都会减少每日项目数的平方和，故搜索必然终止。
          explore(next)
        }
      }
    }
    explore(current.ids)
    return best?{...d,manual:best,keptSchedule:false,quoted:false,docs:false}:null
  }
  const count=(rows,kind)=>rows.filter(x=>x.kind===kind).length
  const rooms=r=>+r.days===1?0:Math.ceil(people(r)/+r.room)
  const roomLabel=r=>!rooms(r)?'当天往返':rooms(r)+' 间'+(r.room==='1'?'单人间':'双床房')+' × '+(+r.days-1)+' 晚'
  const id=(v,n)=>v+String(n).padStart(2,'0')
  const version=v=>id('Q',v.q)+(v.m?' / '+id('M',v.m):'')
  const contact=x=>x.contact.normalize('NFKC').trim().toUpperCase()
  const special=r=>C.specialText(r.notes)
  function questions(r,source,issues=[]){
    const required=[],check=[]
    if(!r.name.trim())required.push('这次行程的联系人怎么称呼？')
    if(!C.validDate(r.date)||issues.some(x=>x.includes('年份')))required.push('请确认出发日期，含年份。')
    if(![1,2,3].includes(+r.days))required.push('计划几天几晚，是否当天往返？')
    if(!r.adults||r.children===''||+r.adults<1||people(r)>60||issues.some(x=>/未区分|分项合计|请填写最终人数|人员变化/.test(x)))
      required.push('最终有多少位成人和儿童？请分别确认人数。')
    if(+r.days>1&&!/双床|标间|单人间|单间|单住/.test(source))check.push('过夜是否接受双床房，还是需要其他房型？')
    if(+r.days>1&&+r.children)check.push('请确认每位儿童的同住成人和分房安排。')
    if(r.budgetUnclear)required.push('请确认预算上限的具体金额，按整团还是按每人计算？也可以明确暂不设预算。')
    else if(!r.budget&&!r.perHead)check.push('有预算上限吗？请注明整团或人均，暂未确定也可以。')
    if(r.budgetBasis==='head')check.push('人均预算是否也适用于儿童，人数变化后仍按人均计算吗？')
    if(!r.prefs.length)check.push('最期待哪些活动？有哪些项目希望避开？')
    if(r.prefs.includes('水乡游船'))check.push('雨天游船停开时是否接受室内替代？')
    check.push(special(r)?'请单独确认饮食禁忌、过敏或无障碍要求及接待安排。':'是否有饮食禁忌、过敏或无障碍需求？')
    if(/接送|接驳|大巴/.test(r.notes))check.push('请确认上车时间、集合点及送返地点。')
    return {required,check}
  }
  function reductions(d,r){
    return ['成人','儿童'].map((kind,i)=>({kind,need:count(d.roster,kind)-Number(i?r.children:r.adults)})).filter(x=>x.need>0)
  }
  function pendingDepartures(d){
    if(!d.r||d.docs||d.settled)return []
    const groups=reductions(d,d.r)
    return groups.reduce((n,x)=>n+x.need,0)===d.roster.length-people(d.r)?groups:[]
  }
  function resolveDepartures(d,indices){
    const groups=pendingDepartures(d)
    if(!groups.length)throw Error('没有可单独处理的退出人员，请先核对名单')
    const selected=new Set(indices)
    const leaving=d.roster.filter((_,i)=>selected.has(i))
    for(const {kind,need} of groups){
      if(count(leaving,kind)!==need)throw Error('请勾选恰好 '+need+' 名退出的'+kind)
    }
    if(leaving.length!==d.roster.length-people(d.r)||leaving.length!==indices.length)throw Error('请重新核对退出者')
    if(leaving.some(x=>!x.name.trim()||!x.contact.trim()))throw Error('请先补齐所选人员姓名和联络代号')
    // 人数已经在需求里扣过，只处理名单。原同住关系有问题时留给人工调整。
    const prior={...d.r,adults:String(count(d.roster,'成人')),children:String(count(d.roster,'儿童'))}
    const rows=d.roster.filter((_,i)=>!selected.has(i)).map(x=>({...x,room:x.room.trim()}))
    return {...d,roster:C.rosterIssues(d.roster,prior).length?rows:repair(rows,d.r)}
  }
  // 新消息中的默认值不是客户变更。只叠加明确出现的字段，身份、否定和冲突仍需人工核实。
  function supplement(base,text){
    const {req,issues,specified:s}=C.parse(text)
    const r=structuredClone(base)
    const uncertain=issues.some(x=>/人员变化|请填写最终人数|分项合计/.test(x))
    if(req.name&&base.name.trim()&&base.name.trim()!==req.name)throw Error('称呼与当前团不同，请先核实身份。其他客户请在档案中新建团。')
    if(s.name)r.name=req.name
    if(s.date)r.date=req.date
    if(s.days)r.days=req.days
    if(uncertain||s.total&&!s.adults&&!s.children&&!s.allAdults){
      r.adults='';r.children=''
      issues.push('补充消息人数不明确，请在表单核实成人、儿童最终人数')
    }else{
      if(s.adults||s.total&&s.allAdults)r.adults=req.adults
      if(s.children||s.allAdults)r.children=req.children
      if(s.total&&s.adults!==s.children){
        r.adults=req.adults;r.children=req.children
        issues.push('人数分项由原文总数推算，请核对')
      }
    }
    if(s.budget){
      r.budgetBasis=req.budgetBasis;r.perHead=req.perHead;r.budget=req.budget
      if(req.budgetUnclear)r.budgetUnclear=true
      else delete r.budgetUnclear
    }else if(/(?:预算|经费)(?:取消|待定|未定|不确定)|不设预算|取消预算/.test(text)){
      r.budgetBasis='group';r.perHead='';r.budget=''
      delete r.budgetUnclear
    }
    if(s.room&&!/不要|不用|不住|不想|取消/.test(text))r.room=req.room
    const added=req.notes.split('，').filter(x=>x&&!r.notes.split('，').includes(x))
    if(added.length)r.notes=[r.notes,...added].filter(Boolean).join('，')
    if(!s.ordinal){
      r.prefs=[...new Set([...r.prefs,...req.prefs])]
      if(/(?:取消|不坐|不要|不想坐)(?:水乡)?游船|游船(?:取消|不坐了)/.test(text))
        r.prefs=r.prefs.filter(p=>p!=='水乡游船')
    }
    C.syncBudget(r)
    if(r.notes.length>300)throw Error('合并后的备注超过 300 字，请精简后再补充')
    if(C.specialText(text))issues.push('补充内容涉及特殊需求，请核对旧备注并人工落实')
    return {r,issues:[...new Set(issues)]}
  }
  // 仅在原分房有效时尝试修补。保留所有完整亲子房，不推断监护关系。
  function repair(rows,r){
    if(+r.days===1)return rows.map(x=>({...x,room:''}))
    if(r.room!=='2')return rows
    const occupied=new Map()
    for(const x of rows){
      if(!occupied.has(x.room))occupied.set(x.room,[])
      occupied.get(x.room).push(x)
    }
    const occupants=[...occupied.values()]
    const singles=occupants.filter(a=>a.length===1)
    const alone=singles.filter(a=>a[0].kind==='成人').flat()
    const doubles=occupants.filter(a=>a.length===2&&a.every(x=>x.kind==='成人'))
    for(const [child] of singles.filter(a=>a[0].kind==='儿童')){
      if(!alone.length){
        const pair=doubles.pop()
        if(!pair)return rows
        alone.push(...pair)
      }
      alone.pop().room=child.room
    }
    while(alone.length>1)alone.pop().room=alone.pop().room
    return rows
  }
  function change(d,input,leaving=[],sameCustomer=false){
    const r=C.syncBudget(structuredClone(input))
    r.name=r.name.trim()
    if(d.r&&r.name!==d.r.name&&!sameCustomer)throw Error('客户称呼不同。请新建团或确认是同团更正。')
    const errors=C.validate(r)
    if(errors.length)throw Error(errors[0])
    if(+r.days>1&&+r.children&&(+r.room===1||+r.children>+r.adults))throw Error('请调整房型或成人数，确保每名儿童都有成人同房')
    if(d.settled)throw Error('请先撤销结算')
    const next={...d,r,draft:structuredClone(r),chat:d.source,extracted:d.source,issues:[],quoted:false,docs:false,
      title:d.named?d.title:C.title(r),manual:null,keptSchedule:false,needsVendor:[],rainDates:(d.rainDates||[]).filter(x=>dates(r).includes(x))}
    if(!d.r)next.roster=C.assign(C.mockRoster(r),r)
    else{
      const removed=new Set(leaving)
      const rows=d.roster.filter((_,i)=>!removed.has(i)).map(x=>({...x,room:+r.days===1?'':x.room.trim()}))
      for(const [kind,n] of [['成人',+r.adults],['儿童',+r.children]]){
        const delta=n-count(rows,kind)
        if(delta>0&&leaving.some(i=>d.roster[i]?.kind===kind))throw Error('退出的'+kind+'人数过多')
        // 新增仅给空位，不虚构姓名或联络方式。
        for(let i=0;i<delta&&rows.length<60;i++)rows.push({kind,name:'',contact:'',room:''})
      }
      next.roster=leaving.length&&!C.rosterIssues(d.roster,d.r).length&&rows.length===people(r)&&rows.every(x=>x.name)&&r.room===d.r.room&&r.days===d.r.days
        ?repair(rows,r):rows
      // 减员可能恰好解锁另一景点。已沟通过且可执行的安排优先，另给重新编排的选择。
      if((d.manual||d.qRev)&&r.days===d.r.days&&r.date===d.r.date&&JSON.stringify(r.prefs)===JSON.stringify(d.r.prefs)){
        const prev=d.manual||plan(d).ids
        const different=JSON.stringify(prev)!==JSON.stringify(plan(next).ids)
        if(d.manual||different){
          try{
            route(r,weather(next),prev)
            next.manual=prev
            next.keptSchedule=different&&(!d.manual||!!d.keptSchedule)
          }catch{/* 超量、关闭或被排除的旧项目不能继续使用 */}
        }
      }
    }
    const groups=C.pricing(r,plan(next),next.custom), low=C.cheapest(groups)
    next.selected=groups.map((g,k)=>{
      const prior=g[d.selected[k]]
      if(!d.r)return low[k]
      if(g[0].qty&&(prior?.reason||!prior||d.needsVendor?.includes(k)))next.needsVendor.push(k)
      return prior&&!prior.reason?prior.j:low[k]
    })
    if(d.coach&&(r.date!==d.r.date||+r.days!==+d.r.days)){
      delete next.coach
      if(!next.needsVendor.includes(0))next.needsVendor.push(0)
    }
    return next
  }
  function snapshot(d,materials=false){
    const p=plan(d),q=quote(d,p),r=d.r
    const snap={
      q:d.qRev||0,m:materials?d.mRev||0:0,title:d.title,name:r.name,date:r.date,adults:r.adults,children:r.children,
      room:roomLabel(r),budget:r.budget,rate:d.rate,fee:q.fee,total:q.total,cost:q.cost,rain:weather(d).slice(),
      drive:p.totalDrive,unmet:p.unmet,notes:r.notes,
      days:p.days.map((v,i)=>({date:v.date,stops:v.events.filter(x=>x.site!=null).map(x=>clock(x.at)+'–'+clock(x.end)+' '+x.name),
        end:clock(v.events.at(-1).at),drive:v.drive})),
      rows:q.rows.map(({name,val,qty,cap,amount,unit,label,until})=>({name,val,qty,cap,amount,unit,label,until}))
    }
    if(d.coach)snap.rows[0].services=q.rows[0].services.map(({date,name,price,cap,until,arrival,source})=>({date,name,price,cap,until,arrival,source}))
    if(materials)Object.assign(snap,{roster:structuredClone(d.roster),meet:{...d.meet}})
    return snap
  }
  function confirm(d,materials=false){
    if(materials&&!d.quoted)throw Error('请先确认报价')
    if(d.coach&&quote(d).rows[0].reason)throw Error('逐日用车须复核，不能确认')
    if(materials){
      const [issue]=C.rosterIssues(d.roster,d.r)
      if(issue)throw Error(issue)
    }
    if(d.needsVendor?.length)throw Error('请重新选择供应商')
    if(!materials&&quote(d).blocked.length)throw Error('所选询价无效，请先复询或更换供应商')
    if(materials){
      d.mRev=(d.mRev||0)+1
      d.docs=true
      // 已发的原件须能逐字节复核。仅在确认新版本时切换逐日集合版式。
      d.materialLayout=2
      d.delivery=nextDelivery(d)
    }
    else{d.qRev=(d.qRev||0)+1;d.quoted=true;d.docs=false}
    const snap=snapshot(d,materials)
    snap.time=new Date().toISOString()
    // 报价轮次多时，最近两版材料也必须能对照。尤其不能丢掉上次发卡的名单。
    const versions=[...(d.versions||[]),snap]
    const keep=new Set(versions.filter(v=>v.m).slice(-2))
    while(versions.length>30)versions.splice(versions.findIndex(v=>!keep.has(v)),1)
    d.versions=versions
    return snap
  }
  // 每次确认都换版，旧卡待收项跨版保留。勾选记录仅表示本机人工核对。
  function nextDelivery(d){
    const prior=d.versions?.findLast(v=>v.m&&v.m<d.mRev)
    const delivery=d.delivery
    const removed=(delivery?.removed||[]).filter((x,i)=>!delivery.checked.includes('old-'+i))
    const live=new Map(d.roster.map(x=>[contact(x),x]))
    for(const x of prior?.roster||[]){
      const member=live.get(contact(x))
      if(!member||member.name!==x.name||member.kind!==x.kind)
        removed.push({from:version(prior),name:x.name,kind:x.kind,contact:x.contact})
    }
    return {m:d.mRev,previous:prior?version(prior):'',checked:[],removed}
  }
  function checklist(d,names){
    if(!d.docs||!d.quoted||d.delivery?.m!==d.mRev)return null
    const {previous,checked,removed}=d.delivery
    const item=(key,label,hint)=>({key,label,hint,done:checked.includes(key)})
    const files=names.map((name,i)=>item('file-'+i,name,
      ['集合和交通餐宿','含名单 CSV','含分房 CSV','逐日时间及天气','逐人核对下方卡片'][i]))
    const cards=d.roster.map((x,i)=>item('person-'+i,x.name+' · '+x.contact,x.kind+(x.room?' · '+x.room.trim()+' 房':'')))
    const old=removed.map((x,i)=>item('old-'+i,x.name+' · '+x.contact,'停用 '+x.from))
    const tasks=[...files,...old,...cards]
    return {files,cards,old,tasks,previous,left:tasks.filter(t=>!t.done).length}
  }
  function members(before,after){
    const old=new Map(before.map(x=>[contact(x),x])), now=new Map(after.map(x=>[contact(x),x]))
    const rows=[]
    for(const [key,x] of old){
      const y=now.get(key)
      if(!y)rows.push('移出 '+x.name+' · '+x.contact)
      else{
        if(x.name!==y.name||x.kind!==y.kind)rows.push(x.contact+' '+x.name+'（'+x.kind+'）→ '+y.name+'（'+y.kind+'）')
        if(x.room!==y.room)rows.push(y.name+' · '+x.contact+'　'+(x.room||'未分房')+' → '+(y.room||'无房号'))
      }
    }
    for(const [key,x] of now)if(!old.has(key))rows.push('新增 '+(x.name||'待填姓名')+' · '+(x.contact||'待填代号'))
    return rows
  }
  // 暂存一个独立工作团，避免把历史、其他工作团或本次新询单嵌套进旧团。
  function park(d,restoreConfirmed=false){
    const {history,parked,...one}=d
    if(restoreConfirmed&&d.r){
      one.draft=structuredClone(d.r)
      one.source=one.extracted=d.chat||''
      one.issues=[]
    }
    return one
  }
  return {dates,weather,weatherChange,redistribute,plan,quote,roomLabel,reductions,pendingDepartures,resolveDepartures,supplement,change,version,snapshot,confirm,members,special,questions,prepareEntries,linkEntry,ledgerChange,spec,offers,nextDelivery,checklist,park}
})
