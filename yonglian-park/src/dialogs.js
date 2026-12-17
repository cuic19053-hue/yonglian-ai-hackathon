import {sample,parseCSV,sources} from './events.js'
import {lookup} from './park.js'

const date=value=>new Date(value).toLocaleTimeString('zh-CN',{hour12:false})
export const label=s=>s.count+' 人 · '+(s.paused?'暂停':'开放')
export const sourceLabel=s=>sources[s.source]||sources.auto
const format=changes=>changes.map(({id,before,after})=>`<div class="diff"><b>${lookup[id].device}</b><span>${label(before)} → ${label(after)}</span></div>`).join('')
export function download(csv,file){
  const link=document.createElement('a')
  link.download=file
  link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
export function exportLog(log){
  const lines=['序号,时间,操作来源,分区,体验,原人数,原状态,原数据来源,现人数,现状态,现数据来源']
  for(const entry of log)for(const {id,before,after} of entry.changes){
    lines.push([entry.seq,new Date(entry.at).toISOString(),sources[entry.source],lookup[id].name,lookup[id].device,
      before.count,before.paused?'暂停':'开放',sourceLabel(before),after.count,after.paused?'暂停':'开放',sourceLabel(after)].join(','))
  }
  download(lines.join('\r\n'),'永联云游-演示变更记录.csv')
}

export function openDialog(kind,state,submit){
  const modal=document.createElement('dialog')
  const title={history:'变更记录',import:'导入模拟数据',resetAll:'恢复初始演示'}[kind]
  const log=state.log
  const body={
    history:`<p>本次会话最近 60 次操作。自动模拟的周期波动不计入记录。</p>
      ${log.length?log.map(e=>`<article><div class="row"><b>#${e.seq}　${sources[e.source]}</b><small>${date(e.at)}</small></div>${format(e.changes)}</article>`).join(''):'<p class="empty">尚无上报或导入记录。</p>'}`,
    import:`<p>只读取分区代码、人数和暂停状态。1 表示暂停，0 表示开放。请勿导入个人信息。</p>
      <div class="dialogBtns"><button class="light" id="getSample">下载样例</button><label class="light browse">选择 CSV<input type="file" id="csvFile" accept=".csv,text/csv" aria-label="选择 CSV"></label></div>
      <textarea aria-label="样例内容" rows="5" spellcheck="false">${sample.trim()}</textarea>
      <div id="preview"></div>`,
    resetAll:`<p>将六个分区恢复到初始人数和开放状态，解除所有手动及导入值，结束当前漫游并重置偏好。${state.local?'仅影响本窗口。':'所有接入本机演示的窗口将同步更新。'}变更记录会保留。</p>`
  }
  modal.innerHTML=`<div class="row"><h2 id="dialogTitle">${title}</h2><button class="tool" id="dismiss" aria-label="关闭对话框">×</button></div>
     <div class="dialogBody">${body[kind]}</div>
     <div class="error" role="alert"></div><div class="dialogBtns"><button class="light" id="cancel">${kind==='history'?'返回':'取消'}</button>
     <button class="primary" id="confirm">${kind==='history'?'导出 CSV':kind==='import'?'确认导入':'确认重置'}</button></div>`
  modal.setAttribute('aria-labelledby','dialogTitle')
  document.body.append(modal)
  const el=s=>modal.querySelector(s)
  const submitBtn=el('#confirm')
  const error=msg=>{el('.error').textContent=msg}
  let csv
  function preview(){
    csv=el('textarea').value
    error('')
    try{
      const rows=parseCSV(csv)
      el('#preview').innerHTML='<h3>确认以下 '+rows.length+' 处变化</h3>'+format(rows.map(row=>({id:row.id,before:state.data[row.id],after:row})))
      submitBtn.disabled=false
    }catch(e){error(e.message);el('#preview').innerHTML='';submitBtn.disabled=true}
  }
  if(kind==='import'){
    el('#getSample').onclick=()=>download(sample,'永联云游-三分区样例.csv')
    el('textarea').oninput=preview
    el('#csvFile').onchange=async e=>{
      const file=e.target.files[0]
      if(!file)return
      try{
        if(file.size>2048)throw Error('文件超过 2 KB')
        el('textarea').value=await file.text()
        preview()
      }catch(err){error(err.message);submitBtn.disabled=true;el('#preview').innerHTML=''}
    }
    preview()
  }
  if(kind==='history')submitBtn.disabled=!log.length
  el('#cancel').onclick=el('#dismiss').onclick=()=>modal.close()
  modal.onclose=()=>modal.remove()
  submitBtn.onclick=async()=>{
    if(kind==='history'){exportLog(log);return}
    submitBtn.disabled=true
    try{
      await submit(kind==='import'?{csv,revision:state.revision}:{resetAll:true,revision:state.revision})
      modal.close()
    }catch(err){error(err.message);submitBtn.disabled=false}
  }
  modal.showModal()
}
