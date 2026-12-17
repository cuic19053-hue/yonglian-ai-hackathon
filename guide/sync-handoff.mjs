// 让各项目可以脱离总目录独立运行。这里只同步通用界面，业务规则留在各应用。
import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import './entries.js'
const root=fileURLToPath(new URL('../',import.meta.url))
const common=await readFile(join(root,'guide','handoff.js'))
for(const project of globalThis.ylProjects) {
  if(project.key==='yonglian-park'){console.log('14 号沿用三维导览运营看板，未接通用交接单。');continue}
  const n=globalThis.ylProjects.indexOf(project)+1
  const path=join(root,project.folder,({1:'static',14:'src',16:'yl-leasing',17:'app/src',18:'src',19:'src'})[n]||'', 'handoff.js')
  if([1,7,8,9].includes(n)){
    const own=await readFile(path,'utf8')
    if(!own.includes('ylHandoff')||own.trim()===common.toString().trim())throw Error('请核对定制交接单 '+project.folder)
    console.log(n+' 号保留项目定制交接单。')
    continue
  }
  if(process.argv.includes('--check')){
    if(!common.equals(await readFile(path)))throw Error('交接界面未同步 '+project.folder)
  } else await writeFile(path,common)
}

