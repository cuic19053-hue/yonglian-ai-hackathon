/* Each restored archive owns a separate key. The default archive is never replaced. */
window.createVault=function({read,openDialog,modal,button,download,fail,localTime,invalidRaw}){
  const S=window.Sports,A=window.SportsArchive,T=window.Timing
  const prefix=S.STORE_KEY+':copy-'
  const valid=id=>/^\d{13}-[a-z0-9]{6,12}$/.test(id)
  const hash=location.hash.slice(1)
  const current=valid(hash)?hash:''
  const key=current?prefix+current:S.STORE_KEY
  const $=q=>modal.querySelector(q)
  let restore,seq=0
  const name=id=>id?'副本 '+localTime(Number(id.split('-')[0]))+' · '+id.slice(-4):'原工作台'
  const summary=state=>`<div class="summary">成绩 ${state.records.length} 条 · 已关联 ${state.records.filter(r=>r.state==='linked').length} 条 · 待核 ${state.records.filter(r=>r.state==='pending').length} 条<br>冲线待办 ${T.pending(state).length} 条 · 发码 ${state.plans?.length||0} 条 · 日志 ${state.log.length} 条</div>`
  function open(){
    restore=null
    seq++
    let copies=[]
    try {copies=Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)).filter(valid).sort().reverse()}catch{}
    const broken=invalidRaw()
    openDialog('vault','本机存档',`<h3>${name(current)}</h3>
      ${broken?'<p class="warning">当前显示临时示例，原存档异常，已禁止覆盖。可先保留原始内容。</p>'+button('vault-original','下载异常原档','btn','export'):''}
      ${summary(read())}
      <div class="vault-actions">${button('vault-save','下载完整备份','btn solid','export')}
        <label class="btn">选择备份<input type="file" id="restore-file" class="visually-hidden" accept="application/json,.json"></label></div>
      <p class="hint">备份为本地 JSON，含合成学员和历次变更依据，无原图。请妥善保管。仅打开可信文件，恢复将新建独立副本。</p>
      <div id="restore-preview"></div>
      ${copies.length||current?`<div class="copy-list"><h3>切换工作台</h3>${['',...copies].map(id=>id===current?'':button('vault-switch',name(id),'link','right','data-id="'+id+'"')).join('')}</div>`:''}
      ${button('reset','重置当前工作台的示例','link reset-here','reset')}`)
  }
  function switchTo(id){
    if(id&&!valid(id)) throw Error('副本编号无效')
    if(id&&!localStorage.getItem(prefix+id)) throw Error('该副本在本机已不可用')
    // A hash stays in this same file storage area even when opened by double-click.
    location.hash=id||'main'
    location.reload()
  }
  function activate(action,id){
    if(action==='vault') return open()
    if(action==='vault-switch') return switchTo(id)
    if(action==='vault-original') return download('异常原档.txt',invalidRaw(),'text/plain;charset=utf-8')
    if(action==='vault-save'){
      const el=$('[data-do=vault-save]'),version=seq
      el.disabled=true
      A.encode(read()).then(json=>{
        if(version===seq&&el.isConnected) download('完整存档-'+Date.now()+'.json',json,'application/json')
      }).catch(e=>{if(version===seq&&el.isConnected)fail(e.message)}).finally(()=>{el.disabled=false})
    }
    if(action==='vault-open'){
      if(!restore) throw Error('请先选择有效备份')
      const newId=Date.now()+'-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36).padStart(7,'0')
      try {
        if(localStorage.getItem(prefix+newId)!==null) throw Error()
        localStorage.setItem(prefix+newId,JSON.stringify(restore))
      }catch{throw Error('无法建立副本。请检查本地存储空间和权限，当前数据未更改')}
      switchTo(newId)
    }
  }
  modal.addEventListener('change',async e=>{
    if(e.target.id!=='restore-file')return
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    const version=++seq
    restore=null
    const box=$('#restore-preview')
    box.textContent='校验备份中…'
    $('#error').textContent=''
    try{
      if(file.size>A.limit)throw Error('仅接受 16 MB 以内的完整备份')
      const {state,created}=await A.decode(await file.text())
      if(version!==seq||!box.isConnected)return
      restore=state
      box.innerHTML=`<p class="yes">校验通过 · 北京时间 ${localTime(created)}</p>${summary(state)}
        ${button('vault-open','打开为独立副本','btn solid','plus')}`
      box.scrollIntoView({block:'nearest'})
    }catch(err){
      if(version!==seq||!box.isConnected)return
      box.textContent=''
      fail(err.message)
    }
  })
  return {key,current,activate}
}
