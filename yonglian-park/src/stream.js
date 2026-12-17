import {snapshot,tick,apply,freshFor} from './events.js'

export function connect(receive){
  let state=snapshot(),connected=false,last=0,health='',feed=null,retry,deadline
  const local=location.protocol==='file:'||new URLSearchParams(location.search).get('standalone')==='1'
  const push=(message,ready)=>{
    health=message;connected=ready
    receive({...state,source:message,ready,local})
  }
  function accept(next,viaStream=false){
    if(!next.data||!Number.isFinite(next.updatedAt)||!Array.isArray(next.log))throw Error('数据格式异常')
    if(next.updatedAt<state.updatedAt&&last&&!viaStream)return
    clearTimeout(deadline)
    state=next;last=Date.now()
    push('本机联动',true)
  }
  const offline=message=>{
    if(health!==message)push(message,false)
    clearTimeout(deadline)
    feed?.close()
    clearTimeout(retry)
    retry=setTimeout(open,2600)
  }
  function open(){
    if(!window.EventSource){push('不支持联动，请用单机版',false);return}
    deadline=setTimeout(()=>offline('连接超时 · 重连中'),freshFor)
    feed=new EventSource('/api/events')
    feed.onmessage=evt=>{
      try{
        const next=JSON.parse(evt.data)
        if(Date.now()-next.updatedAt>freshFor){offline('数据陈旧 · 重连中');return}
        accept(next,true)
      }catch{offline('快照异常 · 重连中')}
    }
    feed.onerror=()=>offline('连接中断 · 重连中')
  }
  if(local){
    queueMicrotask(()=>push('单机模拟',true))
    setInterval(()=>{state=tick(state);push('单机模拟',true)},6000)
  }else{
    queueMicrotask(()=>push('正在连接',false))
    last=Date.now()
    open()
    setInterval(()=>{
      if((connected||health==='正在连接')&&Date.now()-last>freshFor)offline('数据陈旧 · 重连中')
    },1000)
  }
  return async command=>{
    if(!connected)throw Error('暂时无法提交，等待重新连接')
    if(local){state=apply(state,command);push('单机模拟',true);return}
    const {id,input,revision}=command
    let res
    try{
      res=await fetch(id?'/api/areas/'+id:'/api/demo',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(id?{...input,revision}:command),signal:AbortSignal.timeout(5000)})
    }catch{
      offline('连接中断 · 重连中')
      throw Error('未收到确认，重连后请核对变更记录')
    }
    const result=await res.json()
    if(!res.ok)throw Error(result.error||'未能上报，请核对输入')
    accept(result)
  }
}
