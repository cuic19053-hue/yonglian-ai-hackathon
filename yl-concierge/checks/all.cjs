// 每个脚本使用独立浏览器，按顺序退出以免多个 Chrome 实例争用资源或本机端口。
const {spawnSync}=require('node:child_process')
const {join}=require('node:path')
const scripts=['browser','changes','deferred','corporate','intake','supplement','clarify','weather','field','field-versions','spread','rfq','leader','packet','finance','groups','storage','handoff']
scripts.push('coach','muster')
if(process.argv.includes('--print'))scripts.push('print')
const failures=[]
for(const [i,name] of scripts.entries()){
  console.log('\n['+(i+1)+'/'+scripts.length+'] '+name)
  const run=spawnSync(process.execPath,[join(__dirname,name+'.cjs')],{stdio:'inherit',windowsHide:true})
  if(run.error)console.error(run.error.message)
  if(run.status!==0)failures.push(name)
}
console.log('\n浏览器验收通过 '+(scripts.length-failures.length)+' / '+scripts.length)
if(failures.length){
  console.error('需重查 '+failures.join('、'))
  process.exitCode=1
}
