'use strict';
const $=id=>document.getElementById(id)
const offline=typeof globalThis.ylOffline==='function'
const roster=offline?globalThis.ylField:globalThis.ylArena
const hasSecond=roster.every(p=>p.round2)
let second=false,third=false,all=roster
const server=!offline&&location.protocol==='http:'
const query=document.querySelector('[type=search]')
let filter='all',show=all,selected,online=new Map()
const isService=n=>['01','18','19'].includes(n)
const root=p=>'./'+p.folder+'/'+(p.entry??(p.no==='17'?'交期预演/':''))
function go(no){
  const item=show.find(p=>p.no===no)
  if(!item)return
  if(item!==selected){
    reset()
    $('hero').classList.remove('reveal')
    void $('hero').offsetWidth
    $('hero').classList.add('reveal')
  }
  selected=item
  history.replaceState(null,'','#'+(third?'r3-':second?'r2-':'')+item.no)
  $('mobile').value=item.no
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.value===item.no))
  $('cap').textContent=item.no+'　/　'+item.title+(Number(item.no)>=16?'　·　扩展':'')
  $('headline').textContent=item.name
  $('question').textContent=item.question
  $('way').textContent=item.way||'从'+item.job+'岗位进入「'+item.title+'」，使用内置演示样例。'
  $('move').textContent=item.doit
  $('prove').textContent=item.verify
  $('paper').textContent='核验重点　'+item.artifact
  const repo=$('repository')
  repo.hidden=offline
  if(!offline){
    repo.href='https://github.com/cuic19053-hue/'+item.folder
    repo.textContent=item.no==='01'?'私有仓库 ↗':'项目仓库 ↗'
  }
  const state=online.get(item.no)
  const launch=$('launch')
  const localService=!offline&&!server&&isService(item.no)
  const disabled=state?.entry===false
  launch.textContent=disabled?'入口准备中':localService?'打开启动说明　↗':third?'打开试算　↗':'打开项目　↗'
  launch.setAttribute('aria-disabled',disabled)
  if(offline){
    $('way').textContent='点「打开试算」，在本页修改样例并查看前后差异。'
    launch.textContent='打开试算'
    launch.href='#r3-'+item.no
    launch.removeAttribute('target')
    launch.setAttribute('aria-haspopup','dialog')
    launch.onclick=e=>{e.preventDefault();globalThis.ylOffline(item.no)}
  }else if(disabled)launch.removeAttribute('href')
  else if(third&&!localService)launch.href=(server?'/demo/'+item.no:root(item)+'index.html')+'#yl-trial'
  else if(item.no==='10')launch.href=(server?'/demo/10/':root(item))+'index.html?exercise='+(second?'review':'sku')
  else launch.href=server?'/demo/'+item.no:root(item)+(localService?'启动说明.md':'index.html')
  const sample=second&&item.no==='09'
  const sources=sample?['08_签收待追办.json']:!third&&!second&&item.no==='13'?['01-原交接表.csv','04-更正-v4.json']:[]
  $('samples').hidden=!sources.length
  $('samples').querySelectorAll('a').forEach((a,i)=>{
    a.hidden=!sources[i]
    if(a.hidden){a.removeAttribute('href');return}
    a.textContent=sample?'下载 08 号交班副本 ↓':['① 原交接表 CSV ↓','② 累计更正 JSON ↓'][i]
    a.href=(server?'/samples/'+item.no+'/':root(item)+(sample?'演练样例/':'合成样例/更正清单/'))+sources[i]
  })
  $('notes').hidden=third||!(second?(state?.second??item.ready):(state?.ready??item.ready))
  $('notes').textContent=second?'第二轮实证 ↗':'首轮实证 ↗'
  if(!$('notes').hidden)$('notes').href=second
    ?(server?'/proof2/'+item.no:'./'+item.folder+'/第二轮五维实证.md')
    :(server?'/proof/'+item.no:root(item)+'五维实证.md')
  $('notice').textContent=localService?'从根目录运行启动黑客松现场.command（Mac）或 .cmd（Windows）打开完整演示。':'仅用演示数据。结果由经办人复核，未连接生产系统。'
  $('next').hidden=show.length<2
}
function render(no){
  const term=query.value.trim().toLowerCase()
  show=all.filter(p=>(filter==='all'||(filter==='ext')===(Number(p.no)>=16))&&Object.values(p).join(' ').toLowerCase().includes(term))
  $('menu').replaceChildren()
  $('mobile').replaceChildren()
  $('show').hidden=!show.length
  $('empty').hidden=!!show.length
  $('mobile').disabled=!show.length
  if(!show.length){reset();return}
  for(const p of show){
    const button=document.createElement('button')
    button.value=p.no
    const number=document.createElement('small')
    number.textContent=p.no
    button.append(number,p.name)
    button.onclick=()=>go(p.no)
    $('menu').append(button)
    $('mobile').add(new Option(p.no+' · '+p.name,p.no))
  }
  go(show.find(p=>p.no===no)?.no||show[0].no)
}
let stopAt=0,remain=90000,interval
function draw(){
  const s=Math.max(0,Math.ceil(remain/1000))
  $('clock').textContent=(interval?'Ⅱ':'▷')+'　'+String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
  $('clock').classList.toggle('done',s===0)
}
function stop(){clearInterval(interval);interval=null}
function reset(){stop();remain=90000;draw()}
function tick(){remain=stopAt-performance.now();if(remain<=0)stop();draw()}
$('clock').onclick=()=>{
  if(interval){tick();stop();draw();return}
  if(remain<=0)remain=90000
  stopAt=performance.now()+remain
  interval=setInterval(tick,200)
  draw()
}
$('reset').onclick=reset
$('mobile').onchange=e=>go(e.target.value)
$('next').onclick=()=>{
  go(show[(show.indexOf(selected)+1)%show.length].no)
  document.querySelector('nav [aria-current=true]')?.scrollIntoView({block:'nearest'})
  window.scrollTo(0,0)
}
query.oninput=()=>render(selected?.no)
function choose(kind){
  filter=kind
  document.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.kind===filter))
  render(selected?.no)
}
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>choose(b.dataset.kind))
$('clear').onclick=()=>{query.value='';choose('all')}
function setRound(round,no){
  second=round==='2'&&hasSecond
  third=round==='3'
  all=third?globalThis.ylField:roster.map(({round2,...item})=>second?{...item,...round2}:item)
  document.querySelectorAll('[data-round]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.round===round))
  const stamp=document.querySelector('.stamp')
  stamp.textContent='业务场景演示　/　'+all.length+' 项'
  stamp.dataset.total=all.length+' 项演示'
  query.value=''
  filter='all'
  document.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.kind===filter))
  render(no)
  document.querySelector('nav [aria-current=true]')?.scrollIntoView({block:'nearest'})
}
$('rounds').hidden=!hasSecond
document.querySelectorAll('[data-round]').forEach(btn=>btn.onclick=()=>setRound(btn.dataset.round,selected?.no))
function followLink(){
  const hash=location.hash.slice(1)
  const round=offline||!hash||hash.startsWith('r3-')?'3':hash.startsWith('r2-')?'2':'1'
  setRound(round,hash.replace(/^r[23]-/,''))
}
window.addEventListener('hashchange',followLink)
followLink()
async function refresh(){
  if(!server)return
  try{
    const meta=await (await fetch('/status',{cache:'no-store'})).json()
    online=new Map(meta.map(row=>[row.no,row]))
    if(selected)go(selected.no)
  }catch{}
}
window.addEventListener('focus',refresh)
refresh()
