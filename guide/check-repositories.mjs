// Verify only local metadata. A project may have newer commits than the version pinned here.
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import './entries.js'
import './arena-field.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const git=(dir,...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8'}).trim()
const moduleValue=key=>git(root,'config','-f','.gitmodules','--get',key)
const readme=readFileSync(join(root,'README.md'),'utf8')
const projects=globalThis.ylProjects
const pins=new Map()
for(const line of git(root,'ls-files','--stage').split('\n')){
  const match=line.match(/^160000 ([0-9a-f]+) 0\t(.+)$/)
  if(match)pins.set(match[2],match[1])
}
const paths=projects.map(p=>p.folder)
assert.equal(projects.length,19)
assert.equal(new Set(paths).size,19)
assert.deepEqual([...pins.keys()].sort(),[...paths].sort(),'总仓库应只引用目录中的 19 个子模块')
assert.deepEqual(globalThis.ylField.map(p=>p.folder),paths,'演示顺序与目录不一致')
const rows=readme.split('\n').filter(line=>/^\| \d{2} \| /.test(line))
assert.equal(rows.length,projects.length)
for(const [i,{folder,title}] of projects.entries()){
  const no=String(i+1).padStart(2,'0')
  const url='https://github.com/cuic19053-hue/'+folder
  const dir=join(root,folder)
  assert(rows[i].startsWith('| '+no+' | ['+title)&&rows[i].includes(']('+url+')'),no+' 首页仓库链接不一致')
  assert.equal(moduleValue('submodule.'+folder+'.path'),folder)
  assert.equal(moduleValue('submodule.'+folder+'.url'),url+'.git')
  assert.equal(moduleValue('submodule.'+folder+'.branch'),'main')
  assert.equal(git(dir,'rev-parse','HEAD'),pins.get(folder),folder+' 需要检出总仓库指定版本')
  const project=readFileSync(join(dir,'README.md'),'utf8')
  assert(project.includes('https://github.com/cuic19053-hue/yonglian-ai-hackathon#projects'),folder+' 缺少返回目录的链接')
  console.log(no,folder,pins.get(folder).slice(0,10))
}
console.log('19 项首页链接、子模块、项目版本和返回目录链接一致。')
