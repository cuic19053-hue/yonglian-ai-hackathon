import {execFile} from 'node:child_process'
import {parkServer} from './server.mjs'
const requested=Number(process.env.PORT||4367)
if(!Number.isInteger(requested)||requested<0||requested>65535)throw Error('PORT 必须为 0 至 65535 的整数')
const openPage=url=>{
  if(process.argv.includes('--no-open'))return
  const [tool,args]=process.platform==='darwin'?['open',[url]]:process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',url]]:['xdg-open',[url]]
  execFile(tool,args,err=>{if(err)console.log('请在浏览器打开 '+url)})
}
const show=port=>{
  const main='http://127.0.0.1:'+port+'/'
  console.log('游客窗口  '+main+'\n运营窗口  '+main+'?mode=ops')
  openPage(main+'?mode=ops')
  setTimeout(()=>openPage(main),420)
}
let existing=false
if(requested){
  try{
    const res=await fetch('http://127.0.0.1:'+requested+'/api/park',{signal:AbortSignal.timeout(950),redirect:'error'})
    existing=res.headers.get('X-YL-Park')==='27-2'
  }catch{}
}
if(existing)show(requested)
else{
  const serve=port=>{
    const server=parkServer()
    server.once('error',err=>{
      server.close()
      if(err.code==='EADDRINUSE'&&port)serve(0)
      else{console.error(err.message);process.exitCode=1}
    })
    server.listen(port,'127.0.0.1',()=>{
      show(server.address().port)
      console.log('请保留此窗口，结束演示时按 Ctrl+C。')
    })
  }
  serve(requested)
}
