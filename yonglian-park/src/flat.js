import {islands} from './shore.js'
import {places,ways,path,nodes,lookup} from './park.js'

// Local plan mode uses the same shore polygons and graph as WebGL.
// Buttons live in HTML, so they remain keyboard accessible.
export function flatView(canvas,onPick){
  const ctx=canvas.getContext('2d')
  let active,side=false,markers=[],ids=[],origin='gate'
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    const narrow=w<=720
    const left=side&&!narrow?Math.min(w*.32,354)+28:0
    const usable=side&&narrow?h*.50:h
    const scale=Math.min((w-left-55)/625,(usable-38)/635)
    const cx=left+(w-left)/2-(narrow&&side?18:0),cy=usable/2+18
    const xy=([x,y])=>[(x-358)*scale+cx,(y-290)*scale+cy]
    canvas.width=w*2;canvas.height=h*2;ctx.scale(2,2)
    ctx.fillStyle='#bbe1dc';ctx.fillRect(0,0,w,h)
    function line(points,color,width,fill=false){
      ctx.beginPath()
      for(const pt of points)ctx.lineTo(...xy(pt))
      ctx.lineJoin='round';ctx.lineCap='round'
      if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
    }
    islands.forEach(arr=>line(arr,'#92b092',2,'#d6e6b6'))
    for(const [a,b,...via] of ways)line([nodes[a],...via,nodes[b]],'#fff9df',5)
    let start=origin
    for(const id of ids){
      const target=lookup[id].entry,hops=path(start,target)
      for(let i=1;i<hops.length;i++){
        const [a,b,...via]=ways.find(([u,v])=>u===hops[i-1]&&v===hops[i]||u===hops[i]&&v===hops[i-1])
        line([nodes[a],...via,nodes[b]],'#08765f',3)
      }
      start=target
    }
    for(const p of places){
      const [x,y]=xy([p.x*5+350,p.z*5+305])
      ctx.beginPath();ctx.arc(x,y,active===p.id?12:6,0,Math.PI*2)
      ctx.fillStyle=p.color;ctx.fill()
      ctx.fillStyle='#264637';ctx.font='bold 12px sans-serif';ctx.textAlign='center'
      if(!markers.length||active&&active!==p.id)ctx.fillText(p.short,x,y+22)
    }
    const used=[]
    for(const el of [...markers].sort((a,b)=>lookup[a.dataset.id].z-lookup[b.dataset.id].z)){
      const p=lookup[el.dataset.id]
      el.hidden=Boolean(active&&el.dataset.id!==active)
      if(el.hidden)continue
      let [x,y]=xy([p.x*5+350,p.z*5+305])
      const r=el.offsetWidth/2,tall=el.offsetHeight+5
      const anchorX=x,pad=narrow?Math.max(0,r-14):0
      if(narrow&&!active){
        if(p.id==='play')x-=pad
        if(p.id==='farm')x+=pad
        if(p.id==='water')x+=pad*.67
      }
      const tools=narrow&&side&&y<157?62:7
      x=Math.max(left+r+6,Math.min(w-r-tools,x))
      y=Math.max(y,side?(narrow?101:64):122)
      for(let j=0;j<6;j++){
        const hit=used.find(m=>Math.abs(x-m.x)<r+m.r+4&&Math.abs(y-m.y)<Math.max(m.tall,tall))
        if(!hit)break
        y=hit.y+Math.max(hit.tall,tall)
      }
      used.push({x,y,r,tall})
      el.style.setProperty('--stem-x',Math.max(-pad,Math.min(pad,anchorX-x))+'px')
      Object.assign(el.style,{left:x+'px',top:y+'px'})
    }
  }
  canvas.onclick=()=>onPick(null)
  new ResizeObserver(draw).observe(canvas)
  return {flat:true,aim(id,withPanel){side=withPanel;active=id;draw()},markers(list){markers=list;draw()},route(list,from='gate'){ids=list;origin=from;draw()},facility(){},zoom(){},north(){},snapshot(){draw();return canvas}}
}
