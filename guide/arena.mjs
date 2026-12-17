// A local, allow-listed launcher for this round. No proxy to an existing workspace.
import './arena-data.js'
import './arena-field.js'
import {createServer} from 'node:http'
import {readFile, realpath, mkdtemp, stat} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {join,resolve,sep,extname} from 'node:path'
const base=fileURLToPath(new URL('../',import.meta.url))
const host='127.0.0.1'
const roster=new Map(globalThis.ylField.map(p=>[p.no,p.folder]))
const config={'01':['demo.py','/dispatch.html?tab=link'],'18':['server.mjs','/'],'19':['server.mjs','/']}
const wait=ms=>new Promise(ok=>setTimeout(ok,ms))
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.csv':'text/csv','.md':'text/plain','.woff2':'font/woff2'}
const rootOf=no=>join(base,roster.get(no),globalThis.ylField.find(p=>p.no===no).entry)
const listen=(s,p=0)=>new Promise((ok,no)=>{
  s.once('error',no)
  s.listen(p,host,()=>ok('http://'+host+':'+s.address().port))
})
async function freshPort(){
  const probe=createServer()
  await listen(probe)
  const port=probe.address().port
  await new Promise(r=>probe.close(r))
  return String(port)
}
async function launch(no,temp,kids){
  const port=await freshPort()
  const [cmd,entry]=config[no]
  const url='http://'+host+':'+port+entry
  const child=spawn(no==='01'?(process.platform==='win32'?'python':'python3'):process.execPath,[cmd],{
    stdio:'ignore',windowsHide:true,cwd:rootOf(no),
    env:{...process.env,PORT:port,WORKSPACE_DATA_DIR:join(temp,no),YR_DEMO_DIR:join(temp,'01'),WECHAT_CLI_PYTHON:'',PYTHONUTF8:'1',YL_NO_BROWSER:'1',MODEL_API_KEY:'',OPENAI_API_KEY:''}
  })
  kids.add(child)
  let failed=false
  child.once('error',()=>{failed=true})
  child.once('exit',()=>{kids.delete(child);failed=true})
  for(let n=0;n<90 && !failed;n++){
    const ok=await fetch(url,{signal:AbortSignal.timeout(850),redirect:'error'}).then(r=>{r.body?.cancel();return r.ok}).catch(()=>false)
    if(ok&&!failed)return {url,child}
    await wait(120)
  }
  if(!failed)child.kill()
  throw Error(no+' 启动失败，请检查 '+(no==='01'?'Python 3.11+':'Node.js 22.13+')+' 和项目依赖。')
}
async function asset(root,rel,send){
  const type=mime[extname(rel).toLowerCase()]
  if(!type)return send(404,'未列入演示')
  const path=await realpath(resolve(root,rel))
  if(!path.startsWith(resolve(root)+sep))return send(404,'未列入演示')
  return send(200,await readFile(path),type)
}
export async function start(port=0){
  const temp=await mkdtemp(join(tmpdir(),'yl-arena-'))
  const kids=new Set(),services=new Map()
  const site=createServer(async(req,res)=>{
    const send=(code,content,type='text/plain',headers={})=>{
      res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...headers})
      res.end(req.method==='HEAD'?undefined:content)
    }
    try{
      if(req.headers.host!==host+':'+site.address().port)return send(403,'仅本机')
      if(!['GET','HEAD'].includes(req.method))return send(405,'只读')
      const path=decodeURIComponent(req.url.split('?')[0])
      if(path==='/favicon.ico')return send(204,'')
      if(path==='/')return await asset(base,'黑客松现场.html',send)
      if(/^\/guide\/arena(?:-data\.js|-field\.js|\.js|\.css)$/.test(path))return await asset(base,path.slice(1),send)
      if(path==='/status'){
        const list=await Promise.all([...roster.keys()].map(async no=>({
          no,ready:await stat(join(rootOf(no),'五维实证.md')).then(s=>s.size>100).catch(()=>false),
          second:await stat(join(base,roster.get(no),'第二轮五维实证.md')).then(s=>s.size>100).catch(()=>false),
          entry:await stat(join(rootOf(no),config[no]?.[0]||'index.html')).then(s=>s.size>0).catch(()=>false)
        })))
        return send(200,JSON.stringify(list),'application/json')
      }
      const [,action,no,...parts]=path.split('/')
      if(!roster.has(no))return send(404,'本轮无此项目')
      if(action==='samples'&&no==='13'&&parts.length===1&&['01-原交接表.csv','04-更正-v4.json'].includes(parts[0])){
        return await asset(rootOf(no),join('合成样例','更正清单',parts[0]),send)
      }
      if(action==='proof'&&!parts.length)return await asset(rootOf(no),'五维实证.md',send)
      if(action==='proof2'&&!parts.length)return await asset(join(base,roster.get(no)),'第二轮五维实证.md',send)
      if(action==='samples'&&no==='09'&&parts.length===1&&parts[0]==='08_签收待追办.json'){
        return await asset(rootOf(no),join('演练样例',parts[0]),send)
      }
      if(action!=='demo')return send(404,'未列入演示')
      if(config[no]&&!parts.length){
        if(req.headers['sec-fetch-site']==='cross-site')return send(403,'请从现场页打开')
        if(!services.has(no))services.set(no,launch(no,temp,kids))
        try{
          const server=await services.get(no)
          if(!kids.has(server.child)){services.delete(no);return send(503,'项目已退出，请刷新重试')}
          return send(302,'','text/plain',{Location:server.url})
        }catch(e){services.delete(no);return send(503,e.message)}
      }
      if(config[no])return send(404,'项目使用独立端口')
      if(!parts.length)return send(302,'','text/plain',{Location:'/demo/'+no+'/index.html'+(no==='14'?'?standalone=1':'')})
      if(no==='14'&&parts.join('/')!=='index.html')return send(404,'仅提供单页导览')
      if(['11','16'].includes(no)&&parts.join('/')==='vendor/three.min.js')return await asset(rootOf(no),'vendor/three.min.js',send)
      if(parts.some(x=>!x||x.startsWith('.')||/[\\:\0]/.test(x))||parts.length>2||
         (parts.length===2&&!['assets','examples','合成样例','演练样例'].includes(parts[0]))||
         !/\.(html|css|js|svg|png|jpg|webp|woff2|json|csv)$/i.test(parts.at(-1)))return send(404,'未列入演示')
      return await asset(rootOf(no),parts.join('/'),send)
    }catch{return send(404,'演示材料还未就绪，请回到目录。')}
  })
  const url=await listen(site,port)
  const cleanup=()=>{for(const p of kids)p.kill()}
  process.once('exit',cleanup)
  return {url,temp,close:()=>{cleanup();site.closeAllConnections();site.close();process.removeListener('exit',cleanup)}}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {url,temp,close}=await start(Number(process.env.YL_STAGE_PORT||0))
  console.log('永联黑客松 · 现场演示  '+url+'/\n仅限本机合成数据，独立临时目录 '+temp+'\n演示期间请保留窗口，Ctrl+C 关闭。')
  process.once('SIGINT',close)
  process.once('SIGTERM',close)
  if(process.argv.includes('--open')&&process.platform==='darwin'){
    spawn('open',[url+'/'],{stdio:'ignore'}).on('error',()=>console.log('请在浏览器打开上方地址。'))
  }
  if(process.argv.includes('--open')&&process.platform==='win32'){
    spawn('rundll32.exe',['url.dll,FileProtocolHandler',url+'/'],{stdio:'ignore',windowsHide:true}).on('error',()=>console.log('请在浏览器打开上方地址。'))
  }
}
