'use strict'
const $=s=>document.querySelector(s)
const scene=$('#scene'),size=$('#size'),play=$('#play'),steps=$('.steps')
const times=[0,70,150,240,420]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const notes={
  rooms:'3 楼牙具套装，同一份期初和领退单。改后可从账面、实盘旁直接点差额。',
  'room-proof':'筛选有差额的物品，核对牙具领退与盘点。改前点品名，改后点差额就地展开。',
  kitchen:'查鲜鲍鱼。对照中心仓收发存与包厢领用，定位第一处待盘。',
  missing:'听雨厅填厨房期初 0 只、余料 1 只，写入盘存依据，漏填报损后尝试保存。',
  'frames-rooms':'点牙具差额，沿期初、预领、退回、盘点四条记录复算。',
  'frames-kitchen':'听雨厅补报损 1 只后，按 LL-001 查领料、销售和盘存。'
}
let timer
function show(figure,path,label){
  figure.querySelector('a').href=path
  const img=figure.querySelector('img')
  img.alt=label
  img.src=path
}
function stop(){
  clearInterval(timer)
  timer=null
  play.textContent='慢放一次'
}
function frame(i){
  const ms=times[i]
  const path='frames/'+scene.value.slice(7)+'-'+size.value+'-'+String(ms).padStart(3,'0')+'.png'
  const label=scene.selectedOptions[0].textContent+' · '+ms+' 毫秒'
  show($('#motion figure'),path,label)
  $('#stamp').textContent=label
  for(const [n,b] of [...steps.children].entries())b.setAttribute('aria-pressed',String(n===i))
}
for(const [i,time] of times.entries()){
  const step=document.createElement('button')
  step.textContent=time+' ms'
  step.addEventListener('click',()=>{stop();frame(i)})
  steps.append(step)
}
function display(){
  stop()
  const motion=scene.value.startsWith('frames-')
  document.body.classList.toggle('phone',size.value==='390')
  $('#pair').hidden=motion
  $('#motion').hidden=!motion
  $('#description').textContent=notes[scene.value]+(motion?
    ' 实际 CSS 过渡在指定毫秒暂停取帧，按时间按钮逐帧看。慢放按每帧半秒展示。':'')
  if(motion){
    $('#metrics').href='frames/timings-'+size.value+'.json'
    frame(0)
  }else{
    document.querySelectorAll('#pair figure').forEach((fig,i)=>{
      show(fig,(i?'after/':'before/')+scene.value+'-'+size.value+'.png',
        (i?'改后 · ':'改前 · ')+scene.selectedOptions[0].textContent)
    })
  }
}
play.addEventListener('click',()=>{
  if(timer||reduced.matches){stop();return}
  let i=0
  frame(i)
  play.textContent='暂停回放'
  timer=setInterval(()=>{
    frame(++i)
    if(i===times.length-1)stop()
  },500)
})
for(const picker of [scene,size])picker.addEventListener('change',display)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
reduced.addEventListener('change',stop)
if(innerWidth<740)size.value='390'
display()
