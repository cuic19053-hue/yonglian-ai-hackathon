import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {snapshot as createSnapshot,tick as refresh,apply} from './src/events.js'

export function parkServer(tick=6000){
  let state=createSnapshot()
  const clients=new Set()
  const snapshot=()=>JSON.stringify(state)
  const send=res=>res.write('data: '+snapshot()+'\n\n')
  const publish=()=>{clients.forEach(send)}
  const timer=setInterval(()=>{state=refresh(state);publish()},tick)
  timer.unref()
  const server=createServer(async(req,res)=>{
    const answer=(status,content,type='application/json')=>{res.writeHead(status,{'content-type':type+'; charset=utf-8','cache-control':'no-store','X-Content-Type-Options':'nosniff','X-YL-Park':'27-2'});res.end(content)}
    const url=req.url.split('?')[0]
    const host=req.headers.host
    if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)||req.headers.origin&&req.headers.origin!=='http://'+host)return answer(403,'{}')
    if(req.method==='GET'){
      if(url==='/'||url==='/index.html')return answer(200,readFileSync(new URL('dist/index.html',import.meta.url)),'text/html')
      if(url==='/api/park')return answer(200,snapshot())
      if(url==='/api/events'){
        res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','connection':'keep-alive'})
        send(res);clients.add(res);res.on('close',()=>clients.delete(res));return
      }
    }
    const match=url.match(/^\/api\/areas\/([a-z]+)$/)
    if((match||url==='/api/demo')&&req.method==='POST'){
      if(req.headers['content-type']?.split(';')[0]!=='application/json')return answer(415,'{}')
      let body=''
      try{
        for await(const chunk of req){body+=chunk;if(body.length>4096)return answer(413,'{}')}
        const payload=JSON.parse(body)
        const command=match?{id:match[1],input:payload,revision:payload?.revision}:payload
        if(!match&&!command?.resetAll&&typeof command?.csv!=='string')return answer(400,'{}')
        state=apply(state,command);publish()
        return answer(200,snapshot())
      }catch(err){return answer(400,JSON.stringify({error:err instanceof SyntaxError?'无效的 JSON':err.message}))}
    }
    answer(404,'{}')
  })
  server.once('close',()=>clearInterval(timer))
  return server
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||4367)
  parkServer().listen(port,'127.0.0.1',()=>console.log('永联云游  http://127.0.0.1:'+port))
}
