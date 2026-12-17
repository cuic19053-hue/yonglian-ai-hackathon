import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {apply,snapshot} from '../src/events.js'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const html=readFileSync(new URL('../dist/index.html',import.meta.url))
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
let feed,connections=0
const send=(res,state)=>res.write('data: '+JSON.stringify(state)+'\n\n')
let state=snapshot()
const srv=createServer((req,res)=>{
  if(req.url==='/api/events'){
    res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'})
    feed=res;connections++
    send(res,connections===2?snapshot(Date.now()-20000):state)
  }else{
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'})
    res.end(html)
  }
})
await new Promise(resolve=>srv.listen(0,'127.0.0.1',resolve))
const errors=[]
try{
 const p=await b.newPage({viewport:{width:1280,height:720}})
 p.setDefaultTimeout(13000)
 p.on('pageerror',err=>errors.push(err.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.goto('http://127.0.0.1:'+srv.address().port+'/?mode=ops')
 const wait=async (s,t)=>p.locator(s).filter({hasText:t}).first().waitFor()
 await wait('.source','联动模拟')
 await wait('h2','园区运行概况')
 await p.locator('.areas [data-id=play]').click()
 await p.locator('input[name=count]').fill('231')
 feed.end()
 await wait('.source','连接中断')
 assert(await p.locator('form button').isDisabled())
 assert.equal(await p.locator('input[name=count]').inputValue(),'231')
 await wait('.source','数据陈旧')
 assert(await p.locator('form button').isDisabled())
 state=apply(state,{id:'play',input:{count:215,paused:true}})
 await wait('.source','联动模拟')
 await wait('#current','215 人')
 await wait('#current','其他窗口')
 assert.equal(await p.locator('input[name=count]').inputValue(),'231')
 await p.locator('button[data-act=reloadForm]').click()
 assert.equal(await p.locator('input[name=count]').inputValue(),'215')
 assert.equal(await p.locator('[name=paused]').inputValue(),'true')
 state.data.play.at=Date.now()-601000
 state.updatedAt=Date.now()
 send(feed,state)
 await wait('.source','数据待核')
 assert(connections>=3)
 assert.deepEqual(errors,[])
 console.log('PASS: disconnected → stale → reconnected on attempt '+connections+', draft preserved, conflict detected, old entry marked')
}finally{await b.close();srv.closeAllConnections();srv.close()}
