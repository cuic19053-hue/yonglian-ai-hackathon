/* Versioned offline archive. A checksum detects damage, not who made an archive. */
(function(root){
  'use strict'
  const S=typeof module==='object'?require('./core.js'):root.Sports
  const T=typeof module==='object'?require('./timing.js'):root.Timing
  const Order=typeof module==='object'?require('./order.js'):root.FinishOrder
  const format='yl-sports/offline-1'
  const limit=16*1024*1024
  const watchSources=['现场秒表','外部秒表']
  const sources=['手工录入','文本提取','截图识别','截图补录','CSV 导入',...watchSources]
  const rowFields=[...S.FIELDS,'round','id','source','synthetic','state','student','note','receipt','finish']
  const check=(ok,msg='内容不完整或格式不符')=>{if(!ok)throw Error('存档校验未通过，'+msg)}
  const text=(v,n=120)=>typeof v==='string'&&v.length<=n
  const note=v=>text(v)&&v.trim().length>0
  const time=v=>text(v,40)&&Number.isFinite(Date.parse(v))
  const keys=(obj,allowed)=>check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>allowed.includes(k)))
  function fields(obj,keys) {
    const {errors,value}=S.validate(obj)
    check(!errors.length&&keys.every(k=>obj[k]===value[k]),'训练字段无效')
  }
  function validatePlans(plans,ids) {
    check(Array.isArray(plans))
    const active=new Map()
    for(const [i,p] of plans.entries()){
      keys(p,['id','group','student','venue','bib','date','start','end','when','reason','cancelReason','cancelled','affected','cancelAffected'])
      check(p.id==='P'+String(i+1).padStart(4,'0')&&S.person(p.student)&&Number.isInteger(p.group)&&S.SESSIONS[p.group]&&time(p.when)&&note(p.reason),'发码单无效')
      const input={...p,event:'50',score:1}
      for(const at of [p.start,p.end]) fields({...input,time:at},['date','time','venue','bib'])
      check(p.start<p.end)
      for(const list of [p.affected,p.cancelAffected]) if(list!==undefined) check(Array.isArray(list)&&list.every(id=>ids.has(id)))
      if(p.cancelled!==undefined) check(time(p.cancelled)&&note(p.cancelReason))
      else {
        check(p.cancelReason===undefined&&p.cancelAffected===undefined)
        const key=p.student+'|'+p.date
        const ranges=active.get(key)||[]
        check(!ranges.some(q=>p.start<q.end&&q.start<p.end),'同一学员发码时间重叠')
        ranges.push(p)
        active.set(key,ranges)
      }
    }
  }
  function validateRow(r,snapshot=false){
    keys(r,snapshot?[...rowFields,'reviewState']:rowFields)
    fields(r,[...S.FIELDS,'round'])
    check(text(r.id,20)&&/^R\d{5,}$/.test(r.id)&&sources.includes(r.source)&&typeof r.synthetic==='boolean'&&text(r.note),'记录号或来源无效')
    check(['pending','linked','rejected'].includes(r.state))
    check(r.state==='linked'?S.person(r.student)&&note(r.note):r.student===''&&(r.state==='pending'||note(r.note)),'学员或复核依据无效')
    if(r.receipt!==undefined) check(r.source.startsWith('截图')&&text(r.receipt,64)&&/^[a-f0-9]{64}$/.test(r.receipt))
    if(r.finish!==undefined) check(watchSources.includes(r.source)&&text(r.finish,40)&&/^H\d{4,} #\d+$/.test(r.finish))
    if(r.reviewState!==undefined) check(Object.hasOwn(S.STATES,r.reviewState)&&typeof r.reviewState==='string')
  }
  function validateHistory(log,byId){
    check(Array.isArray(log))
    const last=new Map(),imports=new Map()
    const same=(x,y)=>x&&y&&rowFields.every(k=>x[k]===y[k])
    for(let i=log.length-1;i>=0;i--){
      const l=log[i]
      keys(l,['when','actor','action','before','after','reason'])
      check(['合成示例','本机教练'].includes(l.actor)&&note(l.reason)&&time(l.when),'操作日志无效')
      const {before:b,after:a,action}=l
      validateRow(a,true)
      check(byId.has(a.id))
      if(action==='导入'){
        check(!last.has(a.id)&&b===null&&a.state==='pending'&&a.note===''&&l.reason===a.source,'导入轨迹不一致')
        imports.set(a.id,a)
      }else{
        validateRow(b,true)
        check(same(last.get(a.id),b)&&['id','source','synthetic','finish','receipt'].every(k=>a[k]===b[k])&&l.reason===a.note,'变更前后快照不一致')
        const changed=[...S.FIELDS,'round'].some(k=>a[k]!==b[k])
        check(changed===(action==='更正'),'更正内容无效')
        check((action==='关联'&&b.state==='pending'&&a.state==='linked')||
              (action==='拒配'&&b.state==='pending'&&a.state==='rejected')||
              (action==='撤回'&&b.state!=='pending'&&a.state==='pending')||
              (action==='更正'&&a.state==='pending'),'复核轨迹无效')
      }
      last.set(a.id,a)
    }
    for(const [id,row] of byId) check(same(last.get(id),row),'记录与日志不符 '+id)
    return imports
  }
  function validateHeats(heats,imports){
    check(Array.isArray(heats))
    const seen=new Set()
    for(const [i,h] of heats.entries()){
      keys(h,['id','date','time','venue','event','round','synthetic','marks','source','revisions','orders'])
      if(h.source!==undefined)check(h.source==='外部秒表'&&!h.synthetic,'秒表来源异常')
      if(h.revisions!==undefined){
        check(Array.isArray(h.revisions))
        for(const entry of h.revisions){
          keys(entry,['when','reason','fields'])
          check(time(entry.when)&&note(entry.reason),'冲线单补正原因无效')
          const names=['date','time','venue','event','round']
          keys(entry.fields,names)
          fields({...entry.fields,bib:1,score:1},names)
        }
      }
      check(h.id==='H'+String(heats.length-i).padStart(4,'0')&&Array.isArray(h.marks)&&typeof h.synthetic==='boolean')
      fields({...h,bib:1,score:1},['date','time','venue','event','round'])
      if(h.orders!==undefined) Order.validate(h)
      let last=0
      for(const [idx,m] of h.marks.entries()){
        keys(m,['n','ms','bib','discard','history','recordId','version'])
        if(m.version!==undefined)check(m.recordId&&Number.isInteger(m.version)&&m.version>0&&m.version<=h.revisions?.length,'冲线单补正版本无效')
        if(h.source)check(m.ms%10===0,'外部秒表精度异常')
        check(m.n===idx+1&&Number.isInteger(m.ms)&&m.ms>=5&&m.ms<=600000&&m.ms>=last&&text(m.bib,8),'冲线顺序或毫秒无效')
        last=m.ms
        if(m.history!==undefined) {
          check(Array.isArray(m.history))
          m.history.forEach((x,i)=>{
            keys(x,['when','action','note'])
            check(time(x.when)&&note(x.note)&&x.action===(i%2?'恢复':'划掉'))
          })
        }
        if(m.discard!==undefined) check(text(m.discard))
        check((m.discard||'')===(m.history?.length%2?m.history.at(-1).note:''))
        if(m.recordId!==undefined){
          const original=imports.get(m.recordId)
          const v=S.validate(T.fieldsFor(h,m)).value
          check(!m.discard&&original?.finish===T.stamp(h,m)&&original.source===(h.source||'现场秒表')&&original.synthetic===h.synthetic&&[...S.FIELDS,'round'].every(k=>original[k]===v[k]),'冲线单与首次入库不符')
          seen.add(m.recordId)
        }
      }
    }
    for(const r of imports.values()) check(watchSources.includes(r.source)===seen.has(r.id),'缺少原始冲线单')
  }
  function validate(state){
    keys(state,['seq','records','log','plans','heats'])
    check(Array.isArray(state.records)&&state.records.length&&state.seq===state.records.length)
    const ids=new Map(),receipts=new Set(),rounds=new Map()
    for(const row of state.records){
      validateRow(row)
      check(!ids.has(row.id)&&Number(row.id.slice(1))>0&&Number(row.id.slice(1))<=state.seq,'记录号重复或越界')
      ids.set(row.id,row)
      if(row.receipt){
        check(!receipts.has(row.receipt),'同一截图重复入库')
        receipts.add(row.receipt)
      }
      const key=S.minuteKey(row),seen=rounds.get(key)||new Set()
      check(!seen.size||(row.round&&!seen.has(undefined)&&!seen.has(row.round)),'同分钟轮次冲突')
      seen.add(row.round)
      rounds.set(key,seen)
    }
    validatePlans(state.plans===undefined?[]:state.plans,ids)
    for(const r of state.records) if(r.state==='linked') check(S.match(r,state.plans).exact.some(c=>c.student.id===r.student),'关联学员与课表不符 '+r.id)
    validateHeats(state.heats===undefined?[]:state.heats,validateHistory(state.log,ids))
    return state
  }
  async function digest(value){
    if(!globalThis.crypto?.subtle) throw Error('浏览器不支持本地摘要校验，请使用现代浏览器')
    const bytes=new TextEncoder().encode(JSON.stringify(value))
    const sum=await globalThis.crypto.subtle.digest('SHA-256',bytes)
    return Array.from(new Uint8Array(sum),x=>x.toString(16).padStart(2,'0')).join('')
  }
  async function encode(state){
    const payload={format,created:new Date().toISOString(),state:validate(state)}
    const data=JSON.stringify({...payload,sha256:await digest(payload)})
    check(new TextEncoder().encode(data).byteLength<=limit,'备份过大，请分项导出表格')
    return data
  }
  async function decode(raw){
    check(typeof raw==='string'&&new TextEncoder().encode(raw).byteLength<=limit,'文件过大')
    let doc
    try{ doc=JSON.parse(raw) }catch{ throw Error('无法读取 JSON 备份，请使用本项目下载的完整存档') }
    keys(doc,['format','created','state','sha256'])
    const {format:f,created,state,sha256}=doc
    check(f===format&&time(created)&&text(sha256,64),'版本不支持')
    check(await digest({format:f,created,state})===sha256,'文件已改变或损坏')
    return {created,state:validate(state)}
  }
  const api={limit,validate,encode,decode}
  if(typeof module==='object') module.exports=api
  else root.SportsArchive=api
})(globalThis)
