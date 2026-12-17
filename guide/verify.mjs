import {strict as assert} from 'node:assert'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readdir, readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {server} from './server.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const items=globalThis.ylProjects
const rows=items.flatMap(p=>p.rows.map(r=>r.id)).filter(Number.isInteger).sort((a,b)=>a-b)
assert.deepEqual(rows,Array.from({length:27},(_,n)=>n+2))
assert.equal(items.length,19)
assert.equal(new Set(items.map(p=>p.key)).size,items.length)
assert(items.every(p=>p.scope&&p.roles&&p.boundary&&p.rows.length&&p.rows.every(r=>r.short&&r.card&&r.detail&&r.dept&&r.pain&&r.added&&r.check&&r.plan)))
const app=server()
await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+app.address().port
let failed=0,count=0,total=0
const catalog=process.argv.includes('--catalog')

if(process.platform==='win32')process.env.PYTHONUTF8='1'
const execute=promisify(execFile)
async function run(cwd,bin,args){
  try{
    const {stdout,stderr}=await execute(bin,args,{cwd,encoding:'utf8',timeout:240000})
    return stdout+'\n'+stderr
  }catch(e){
    const problem=e.stdout?.match(/(?:Cannot find package|not ok ).+/)?.[0]
    throw Error(problem || e.message.slice(0,1500))
  }
}
async function testProject({key,folder,launch}){
  const cwd=resolve(root,folder,launch?.cwd||(key==='yonglian-leasing'?'yl-leasing':''))
  if(key==='yonglian-order-desk'){
    const out=await run(cwd,process.platform==='win32'?'python':'python3',['-m','unittest','discover','-s','tests'])
    await run(cwd,process.execPath,['tests/warehouse_bridge.mjs'])
    const skipped=Number(out.match(/skipped=(\d+)/)?.[1]||0)
    if(skipped)console.log(key+'  Python 跳过 '+skipped+' 项，请用 unittest -v 查看原因。')
    return Number(out.match(/^Ran (\d+) tests?/m)?.[1])-skipped
  }
  const dir=launch?'tests':'test'
  const tests=(await readdir(resolve(cwd,dir))).filter(n=>n.endsWith('.test.mjs')).map(n=>dir+'/'+n)
  assert(tests.length,'没有找到业务测试')
  const out=await run(cwd,process.execPath,['--test','--test-reporter=tap',...tests])
  return Number(out.match(/^# pass (\d+)/m)?.[1])
}

try {
  const entries=await (await fetch(url+'/__entries')).json()
  assert.deepEqual(entries,items.map(p=>p.key),'目录入口或依赖缺失')
  for(const path of ['/','/guide/main.js','/guide/entries.js','/guide/start.js','/guide/guide.css','/guide/bridge.svg','/guide/village.svg']){
    assert.equal((await fetch(url+path)).status,200,path)
  }
  for(const path of ['/.git/config','/guide/server.mjs','/guide/%2e%2e%2f.git/config','/missing',
    '/yonglian-order-desk/server.py','/yonglian-park/node_modules/three/package.json','/yonglian-park/src/park.js']){
    assert.equal((await fetch(url+path)).status,404,path)
  }
  assert.equal((await fetch(url+'/',{method:'POST'})).status,405)
  for(const p of items){
    try{
      const page=await fetch(new URL(p.href,url))
      assert(page.ok&&/text\/html/.test(page.headers.get('content-type')),'入口不可用')
      assert(/<title[\s>]/i.test(await page.text()),'页面没有标题')
      const readme=await readFile(resolve(root,p.folder,'README.md'),'utf8')
      assert(readme.trim().length>50,'缺少演示说明')
      for(const row of p.rows){
        for(const field of ['pain','added','check','plan'])assert(readme.includes(row[field]),'README 与目录不一致 '+row.id+' '+field)
        if(Number.isInteger(row.id))assert(readme.includes('B'+row.id+'–C'+row.id)&&readme.includes(row.card),'原表映射缺失')
      }
      if(!catalog){
        const n=await testProject(p)
        assert(n>0,'未找到测试结果')
        count+=n
        console.log('✓ '+p.key+'  '+p.title+'  '+n+' 项测试通过')
      }
      total++
    }catch(e){failed++;console.error('✗ '+p.key+'  '+e.message)}
  }
  console.log('原表 '+rows.length+' 个场景，'+total+' / '+items.length+' 个项目通过。'+(catalog?'':'业务测试共通过 '+count+' 项。'))
}finally{app.close()}
if(failed)process.exitCode=1
