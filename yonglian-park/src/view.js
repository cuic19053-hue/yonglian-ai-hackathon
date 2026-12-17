import * as T from 'three'
import {world} from './world.js'
import {places,lookup} from './park.js'

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
export function viewport(canvas,onPick,interact,context){
  const scene=new T.Scene()
  scene.background=new T.Color(0xdce8db)
  scene.fog=new T.Fog(0xe4ecda,150,450)
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false})
  renderer.setPixelRatio(Math.min(innerWidth<=720?1.45:1.75,devicePixelRatio))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const light=new T.DirectionalLight(0xfff4de,2.1)
  light.position.set(-66,88,32);light.castShadow=true
  Object.assign(light.shadow.camera,{left:-91,right:91,bottom:-91,top:91,near:1,far:240})
  light.shadow.mapSize.set(2048,2048);light.shadow.bias=-.00032;light.shadow.normalBias=.06
  scene.add(light,new T.HemisphereLight(0xfffaff,0xd2dbeb,1.82))
  const model=world(scene)
  // The sun and park are static, so a camera change needs no shadow pass.
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  let lost=false,routeKey=''
  canvas.addEventListener('webglcontextlost',()=>{lost=true})
  const camera=new T.PerspectiveCamera(24,1,1,1700)
  let worldWidth=170
  const home={x:0,y:0,z:-1,a:.86,b:.704,zoom:1}
  let now={...home},to={...home},panel=false,panelPos=0,width,height,ratio,last=-100,lastAnim=0,dirty=true
  let points=[],compass,active=null,markers=[],pointers=new Map(),moved=false
  const resize=()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;ratio=width/height
    if(!width||!height)return
    renderer.setSize(width,height,false)
    dirty=true
  }
  new ResizeObserver(resize).observe(canvas);resize()
  const project=(x,y,z)=>{
    const v=new T.Vector3(x,y,z).project(camera)
    return {x:(v.x+1)*width/2,y:(1-v.y)*height/2}
  }
  function draw(layout=true){
    const narrow=width<=720
    const shift=narrow?0:panelPos*(clamp(width*.32,300,354)+26)
    const span=Math.max((narrow?(panel&&!active?137:121):151)*width/(width-shift),ratio*87)
    worldWidth=span/now.zoom;const worldHeight=worldWidth/ratio
    const dist=worldHeight/(2*Math.tan(camera.fov*Math.PI/360))
    scene.fog.near=dist+worldHeight*.20;scene.fog.far=dist+worldHeight*2.5
    const offsetY=narrow?(panelPos*Math.min(height*.475,400)*.45+height*.012):0
    camera.setViewOffset(width,height,-shift*.5,offsetY,width,height)
    camera.updateProjectionMatrix()
    const r=dist*Math.cos(now.b)
    camera.position.set(now.x+Math.sin(now.a)*r,now.y+dist*Math.sin(now.b),now.z+Math.cos(now.a)*r)
    camera.lookAt(now.x,now.y,now.z);camera.updateMatrixWorld()
    renderer.render(scene,camera)
    if(!layout)return
    if(compass)compass.style.transform='rotate('+(now.a)+'rad)'
    points=places.map(p=>({...project(p.x,2.1,p.z),id:p.id}))
    const taken=[]
    const top=narrow?(panel?33:64):0
    const reserve=narrow&&panel?height*.47:0
    const avoid=narrow?60:85
    const ordered=markers.map(marker=>{
      const p=lookup[marker.dataset.id]
      return {marker,p,pt:project(p.x,p.h,p.z)}
    }).sort((a,b)=>a.pt.y-b.pt.y)
    for(const {marker,p,pt} of ordered){
      let x=pt.x,y=pt.y
      if(active===p.id)y-=p.id==='pet'?(narrow?43:92):p.id==='craft'?24:12
      if(narrow&&!active&&p.id==='play')y-=20
      const hide=x<shift||x>width||y<0||y>height||active&&active!==p.id
      marker.hidden=!!hide
      if(hide)continue
      const spanX=marker.offsetWidth/2
      const tall=marker.offsetHeight+(narrow?10:18)
      const tools=panel&&narrow?y<332:y>height-265
      const right=width-spanX-(tools||y<90?avoid:6)
      x=clamp(x,shift+spanX+6,right)
      const minY=top+tall+3,maxY=height-reserve-10
      y=clamp(y,minY,maxY)
      for(let k=0;k<6;k++){
        const collision=taken.find(o=>Math.abs(x-o.x)<spanX+o.spanX+5&&Math.abs(y-o.y)<Math.max(o.tall,tall)-4)
        if(!collision)break
        const lo=collision.y+Math.max(collision.tall,tall)
        y=lo<=maxY?lo:collision.y-Math.max(collision.tall,tall)
      }
      taken.push({x,y,spanX,tall})
      if(marker.hidden)continue
      marker.style.left=x+'px';marker.style.top=y+'px'
      marker.style.setProperty('--stem-x',clamp(pt.x-x,-spanX+14,spanX-14)+'px')
    }
  }
  function frame(t){
    if(lost)return
    requestAnimationFrame(frame)
    const dt=t-last
    if(document.hidden||dt<16)return
    const factor=reduced.matches?1:1-Math.exp(-Math.min(110,dt)/159)
    let changed=dirty
    for(const key in to){
      if(Math.abs(to[key]-now[key])>.0001){changed=true;now[key]+=(to[key]-now[key])*factor}
      else now[key]=to[key]
    }
    if(Math.abs(panelPos-Number(panel))>.001){panelPos+=(Number(panel)-panelPos)*factor;changed=true}
    else panelPos=Number(panel)
    if(!changed&&(reduced.matches||t-lastAnim<50))return
    last=t
    if(!reduced.matches&&t-lastAnim>48){lastAnim=t;model.tick(t*.001)}
    draw(changed);dirty=false
  }
  if(width<=720){now.a=to.a=-.26}model.tick(0);draw();requestAnimationFrame(frame)
  function aim(id,withPanel){
    panel=withPanel;active=id
    const p=lookup[id]
    const angle=id?({craft:.48,play:.43,water:.39,cabin:.32,farm:.31,pet:.57}[id]||0):(width<=720?-.26:home.a)
    const a=angle+Math.round((now.a-angle)/(Math.PI*2))*Math.PI*2
    to=p?{x:p.x,y:p.h*.32,z:p.z,a,b:id==="pet"?.75:.52,zoom:({pet:2.78,water:3.55,cabin:4.62,farm:5.2,play:4.62,craft:4.48})[id]}:{...home,a}
    dirty=true
  }
  function zoom(factor){
    to.zoom=clamp(to.zoom*factor,.79,8.7)
    interact()
  }
  function pan(dx,dy){
    const r=worldWidth/width
    to.x=clamp(to.x-r*(dx*Math.cos(to.a)+dy*Math.sin(to.a)/Math.sin(to.b)),-58,60)
    to.z=clamp(to.z+r*(dx*Math.sin(to.a)-dy*Math.cos(to.a)/Math.sin(to.b)),-62,61)
  }
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-125,125)*.0025))},{passive:false})
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])
    moved=pointers.size>1
  }
  canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return
    const [x,y]=pointers.get(e.pointerId),dx=e.clientX-x,dy=e.clientY-y
    if(!moved&&Math.hypot(dx,dy)<3)return
    moved=true
    if(pointers.size===2){
      const [u,v]=[...pointers].find(([key])=>key!==e.pointerId)[1]
      zoom(Math.hypot(e.clientX-u,e.clientY-v)/Math.max(1,Math.hypot(x-u,y-v)))
      pan(dx/2,dy/2)
    }else if(e.buttons===2||e.shiftKey)pan(dx,dy)
    else{to.a-=dx*.006;to.b=clamp(to.b+dy*.005,.31,1.43)}
    interact();pointers.set(e.pointerId,[e.clientX,e.clientY])
  }
  canvas.onlostpointercapture=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
  canvas.onpointerup=e=>{
    pointers.delete(e.pointerId)
    if(moved||e.button!==0)return
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
    const options=points.map(p=>({...p,d:Math.hypot(p.x-x,p.y-y)})).sort((a,b)=>a.d-b.d)
    onPick(options[0].d<9*width/worldWidth?options[0].id:null)
  }
  canvas.onkeydown=e=>{
    if(e.key.startsWith('Arrow'))e.preventDefault()
    if(e.shiftKey&&e.key.startsWith('Arrow')){
      pan((e.key==='ArrowRight'?-1:e.key==='ArrowLeft'?1:0)*55,(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)*55)
      interact();return
    }
    if(e.key==='+'||e.key==='=')zoom(1.2)
    if(e.key==='-')zoom(.83)
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){to.a+=e.key==='ArrowLeft'?.25:-.25;interact()}
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){to.b=clamp(to.b+(e.key==='ArrowUp'?.1:-.1),.31,1.43);interact()}
  }
  return {aim,zoom,north(){to.a=Math.round(to.a/(Math.PI*2))*Math.PI*2;interact()},
    markers(list,arrow){markers=[...list];compass=arrow;dirty=true},
    facility(stopped){model.facility(stopped)},
    route(ids,from='gate'){const key=from+ids.join('/');if(key===routeKey)return;routeKey=key;model.route(ids,from);dirty=true},
    snapshot(){
      const shift=panelPos
      panelPos=0;draw(false);panelPos=shift;dirty=true
      return canvas
    }
  }
}
