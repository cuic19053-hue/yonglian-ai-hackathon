import {initial,advance,change,lookup} from './park.js'
export const sources={auto:'自动模拟',manual:'手工上报',import:'样例导入',reset:'重置演示',restore:'恢复模拟'}
export const sample='area,count,paused\nplay,219,1\nwater,86,0\npet,102,0\n'
export const freshFor=18000
export const fixedFor=600000
export function parseCSV(text){
  if(typeof text!=='string'||text.length>2048)throw Error('文件过大，请使用不超过 2 KB 的样例')
  const [header,...lines]=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/)
  if(header!=='area,count,paused')throw Error('表头应为 area,count,paused，请下载样例')
  if(!lines.length||lines.length>6)throw Error('只接受 1 至 6 行分区数据')
  const seen=new Set()
  return lines.map((line,index)=>{
    const fields=line.split(',').map(x=>x.trim())
    const [id,count,pause]=fields
    const fail=why=>{throw Error('第 '+(index+2)+' 行'+why)}
    if(fields.length!==3)fail('应有 3 列')
    if(!Object.hasOwn(lookup,id))fail('分区代码无效')
    if(seen.has(id))fail('分区重复')
    if(!/^\d{1,5}$/.test(count))fail('人数须为 0 至 99999 的整数')
    if(!/^[01]$/.test(pause))fail('暂停状态只接受 0 或 1')
    seen.add(id)
    return {id,count:Number(count),paused:pause==='1'}
  })
}
export const snapshot=(now=Date.now())=>({data:initial(),updatedAt:now,revision:0,log:[]})
export function tick(state,now=Date.now(),random=Math.random){
  return {...state,data:advance(state.data,random),updatedAt:now}
}
export function apply(state,command,now=Date.now()){
  if(!command||typeof command!=='object')throw Error('缺少操作参数')
  const {id,input,csv,resetAll,revision}=command
  if(revision!==undefined&&revision!==state.revision)throw Error('其他窗口已修改数据，请重新核对后上报')
  const source=resetAll===true?'reset':csv!==undefined?'import':input?.reset===true?'restore':'manual'
  const list=source==='reset'?Object.keys(lookup).map(id=>({id,reset:true})):
    source==='import'?parseCSV(csv):[{...input,id}]
  let data=state.data
  const changes=list.map(row=>{
    const before=data[row.id]
    data=change(data,row.id,row)
    const after=data[row.id]
    if(after.manual)Object.assign(after,{source,at:now})
    return {id:row.id,before,after}
  })
  const event={at:now,seq:state.revision+1,source,changes}
  return {data,updatedAt:now,revision:event.seq,log:[event,...state.log].slice(0,60)}
}
export function isOld(s,now=Date.now()){
  return s.manual&&Number.isFinite(s.at)&&now-s.at>=fixedFor
}
