// Run one disposable Chrome context group at a time. Preserve the original gallery and baseline.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const cwd=path.resolve(__dirname,'..');
const capture=process.argv.includes('--capture');
const scripts=['supply','framing','browser-check','compare','claims','motion','visual','studio-review','lifecycle','evidence','stock','import-edits','conflict','storage'];
const log=path.join(cwd,'docs/supply/checks.json');
const report={node:process.version,scripts:scripts.map(name=>({name,status:'pending'}))};
function save(){
  if(capture)fs.writeFileSync(log,JSON.stringify(report,null,2)+'\n');
}
save();
for(const item of report.scripts){
  const args=['scripts/'+item.name+'.cjs'];
  if(capture&&item.name==='supply')args.push('--capture');
  item.command='node '+args.join(' ');
  console.log(item.command);
  const run=spawnSync(process.execPath,args,{cwd,encoding:'utf8',windowsHide:true});
  item.status=run.status===0?'passed':'failed';
  console.log(item.status,item.name);
  if(run.status!==0){
    console.error(run.error?.message||run.stderr||run.stdout);
    process.exitCode=1;
  }else if(['supply','framing'].includes(item.name))console.log(run.stdout);
  save();
}
console.log(report.scripts.filter(x=>x.status==='passed').length+'/'+scripts.length+' passed');
