import http from 'node:http'
import {readFile, realpath, stat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve, extname, sep} from 'node:path'
import {execFile} from 'node:child_process'
import './entries.js'

const base=fileURLToPath(new URL('../',import.meta.url))
const projects=globalThis.ylProjects
const dirs=projects.filter(p=>!p.launch).map(p=>p.folder)
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.ico':'image/x-icon','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.wasm':'application/wasm','.gz':'application/gzip','.traineddata':'application/octet-stream','.csv':'text/csv; charset=utf-8','.txt':'text/plain; charset=utf-8','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.pdf':'application/pdf','.wav':'audio/wav','.map':'application/json','.webmanifest':'application/manifest+json'}
async function entries(){
  const result=await Promise.all(projects.map(async ({key,folder:dir,entry,launch})=>{
    try{
      if(launch){
        const startup=key==='yonglian-order-desk'?'demo.py':'server.mjs'
        await stat(resolve(base,dir,launch.cwd||'.',startup))
        return key
      }
      const page=resolve(base,dir,(entry||'index.html').split('?')[0])
      const index=await readFile(page,'utf8')
      const assets=[...index.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)=["']([^"']+)["']/gi)]
      if(!/<\/html>/i.test(index))return null
      for(const [,href] of assets){
        if(/^(?:data:|https?:|#)/.test(href))continue
        const file=resolve(page,'..',decodeURIComponent(href.split(/[?#]/)[0]))
        if(!file.startsWith(resolve(base,dir)+sep)||!(await stat(file)).size)return null
      }
      return key
    }
    catch{return null}
  }))
  return result.filter(Boolean)
}
export function server(){
  return http.createServer(async(req,res)=>{
    const reply=(status,msg,type='text/plain; charset=utf-8')=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-YL-Guide':'1'})
      res.end(req.method==='HEAD'?undefined:msg)
    }
    try{
      if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.host||''))return reply(403,'仅允许本机访问')
      if(!['GET','HEAD'].includes(req.method))return reply(405,'只读演示')
      let pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)
      if(pathname==='/__entries')return reply(200,JSON.stringify(await entries()),mime['.json'])
      if(pathname.endsWith('/'))pathname+='index.html'
      const parts=pathname.slice(1).split('/')
      if(parts.some(p=>!p||p.startsWith('.')||p==='node_modules'||p.includes('\\')||p.includes('\0')))return reply(404,'找不到此文件')
      if(parts[0]===projects.find(p=>p.key==='yonglian-park').folder && parts.slice(1).join('/')!=='dist/index.html')return reply(404,'找不到此文件')
      if((pathname!=='/index.html' && !dirs.includes(parts[0]) && parts[0]!=='guide') ||
        parts[0]==='guide' && parts[1].endsWith('.mjs'))return reply(404,'找不到此文件')
      const type=mime[extname(pathname).toLowerCase()]
      if(!type)return reply(404,'不支持的资源类型')
      const target=await realpath(resolve(base,...parts))
      const authorized=parts.length>1?target.startsWith(resolve(base,parts[0])+sep):target===resolve(base,'index.html')
      if(!authorized)return reply(404,'找不到此文件')
      return reply(200,await readFile(target),type)
    }catch{return reply(404,'未找到演示页面。请返回目录检查项目文件。')}
  })
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.YL_PORT||8500)
  const url='http://127.0.0.1:'+port+'/'
  const open=()=>{if(process.argv.includes('--open')&&process.platform==='darwin')execFile('/usr/bin/open',[url])}
  const app=server()
  app.on('error',async err=>{
    if(err.code==='EADDRINUSE'){
      try{
        const r=await fetch(url+'__entries',{signal:AbortSignal.timeout(1500),redirect:'error'})
        if(r.headers.get('X-YL-Guide')==='1'){console.log('目录正在运行 '+url);open();return}
      }catch{}
    }
    console.error('演示目录未能启动。请更改 YL_PORT 后重试。',err.message)
    process.exitCode=1
  })
  app.listen(port,'127.0.0.1',()=>{
    console.log('永联业务场景演示目录  '+url+'\n演示期间请保留此窗口，按 Control + C 停止。')
    open()
  })
}
