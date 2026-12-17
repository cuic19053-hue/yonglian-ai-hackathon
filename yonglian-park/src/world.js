import {islands} from './shore.js'
import * as T from 'three'
import {nodes,ways,path,lookup,coord,bridges} from './park.js'

const tau=Math.PI*2, sin=Math.sin, cos=Math.cos
const V=(...args)=>new T.Vector3(...args)
const grass='#8eab66',white='#fff8df',wood='#a25c32',iron='#394956',red='#e75437',gold='#ffc647',dark='#623932'
export function world(scene){
  let seed=12307
  const rng=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const pick=a=>a[Math.floor(rng()*a.length)]
  const cache=new Map(),batches=new Map(),moves=[]
  const mat=new T.MeshLambertMaterial({flatShading:true,side:T.DoubleSide})
  const geo=(key,fn)=>{if(!cache.has(key))cache.set(key,fn());return cache.get(key)}
  const boxGeo=new T.BoxGeometry(),roundGeo=new T.IcosahedronGeometry(1,1),rockGeo=new T.DodecahedronGeometry(1,0)
  const cylinder=(n,k)=>geo('c'+n+':'+k,()=>new T.CylinderGeometry(k,1,1,n))
  let parent=new T.Matrix4(),batch=batches
  const dummy=new T.Object3D()
  function matrix(x,y,z,w,h,d,r=0){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d)
    if(r?.isQuaternion)dummy.quaternion.copy(r)
    else if(Array.isArray(r))dummy.rotation.set(...r)
    else dummy.rotation.set(0,r,0)
    dummy.updateMatrix()
    return new T.Matrix4().multiplyMatrices(parent,dummy.matrix)
  }
  function group(x,y,z,r,fn,s=1){
    const old=parent;parent=matrix(x,y,z,s,s,s,r);fn();parent=old
  }
  function put(g,m,c){
    if(!batch.has(g))batch.set(g,[])
    batch.get(g).push([m,new T.Color(c)])
  }
  function flush(b,root){
    for(const [g,list] of b){
      const mesh=new T.InstancedMesh(g,mat,list.length)
      list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
      mesh.castShadow=true;mesh.receiveShadow=true
      root.add(mesh)
    }
  }
  function moving(x,y,z,fn,animate){
    const save=parent,saveBatch=batch,base=new T.Group(),obj=new T.Group()
    matrix(x,y,z,1,1,1).decompose(base.position,base.quaternion,base.scale)
    batch=new Map();parent=new T.Matrix4();fn();flush(batch,obj)
    base.add(obj);scene.add(base);moves.push(t=>animate(obj,t));parent=save;batch=saveBatch
  }
  const box=(x,y,z,w,h,d,c,r)=>put(boxGeo,matrix(x,y,z,w,h,d,r),c)
  const puff=(x,y,z,w,h,d,c,r)=>put(roundGeo,matrix(x,y,z,w,h,d,r),c)
  const rock=(x,y,z,w,h,d,c,r)=>put(rockGeo,matrix(x,y,z,w,h,d,r),c)
  const cyl=(x,y,z,r,h,c,n=12,k=1,rot)=>put(cylinder(n,k),matrix(x,y,z,r,h,r,rot),c)
  const beam=(a,b,r,c,n=7)=>{const u=V(...a),v=V(...b),p=u.clone().lerp(v,.5),dir=v.sub(u)
    cyl(p.x,p.y,p.z,r,dir.length(),c,n,1,new T.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize()))}
  const ring=(x,y,z,r,th,c,rot=0,n=48)=>put(geo('r'+th/r+'n'+n,()=>new T.TorusGeometry(1,th/r,6,n)),matrix(x,y,z,r,r,r,rot),c)
  function tube(points,r,c,n=18,closed=false){
    const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)),closed)
    put(new T.TubeGeometry(curve,n,r,7,closed),parent.clone(),c)
  }
  const ellipse=(x,z,w,d,n=15)=>Array.from({length:n},(_,i)=>[x+w*cos(i*tau/n),z+d*sin(i*tau/n)])
  function solid(shape,top,bottom,c){
    const g=new T.ExtrudeGeometry(shape,{depth:top-bottom,bevelEnabled:false})
    g.rotateX(-Math.PI/2);g.translate(0,bottom,0)
    const m=new T.Mesh(g,new T.MeshLambertMaterial({color:c,map:top>=0?soil:null}));m.receiveShadow=true;scene.add(m)
  }
  const sea=-.38
  const land=[]
  let waterBoundary=[]
  // Reject decoration points that land on a canal or a walking path.
  const contains=(pts,x,z)=>{
    let inside=false
    for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      const [a,b]=pts[i],[c,d]=pts[j]
      if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a)inside=!inside
    }
    return inside
  }
  const onLand=(x,z)=>land.some((l,i)=>contains(l,x,z)&&(i!==0||!contains(waterBoundary,x,z)))
  const clearWay=(x,z,r)=>{
    const tx=x*5+350,tz=z*5+305
    return ways.every(([u,v,...mid])=>{
      const pts=[nodes[u],...mid,nodes[v]]
      for(let i=0;i<pts.length-1;i++){
        const [a,b]=pts[i],dx=pts[i+1][0]-a,dz=pts[i+1][1]-b
        const t=Math.max(0,Math.min(1,((tx-a)*dx+(tz-b)*dz)/(dx*dx+dz*dz)))
        if((tx-a-t*dx)**2+(tz-b-t*dz)**2<(3.6+r*4)**2)return false
      }
      return true
    })
  }

  const tx=document.createElement('canvas');tx.width=tx.height=512
  const paint=tx.getContext('2d')
  paint.fillStyle='#e6e6e6';paint.fillRect(0,0,512,512)
  for(let i=0;i<70000;i++){
    paint.fillStyle=rng()<.55?'#ffffff42':'#394e341e'
    const n=i<1250?14:1.8
    paint.fillRect(rng()*512,rng()*512,n*rng(),n*rng())
  }
  const soil=new T.CanvasTexture(tx)
  soil.wrapT=soil.wrapS=T.RepeatWrapping;soil.repeat.set(.06,.06);soil.anisotropy=4
  const at=(x,z,fn,s=1,r=0)=>{const [u,v]=coord(x,z);group(u,0,v,r,fn,s)}
  const mapPoints=arr=>arr.map(p=>coord(...p))
  function shore(arr,trees=1,base=grass,soft=true){
    let q=mapPoints(arr)
    const curve=new T.CatmullRomCurve3(q.map(([x,z])=>V(x,0,z)),true)
    const n=Math.round(curve.getLength()*1.3)
    const ps=soft?curve.getSpacedPoints(n).slice(0,-1).map(v=>[v.x,v.z]):q
    land.push(ps)
    const contour=new T.Shape(ps.map(([x,z])=>new T.Vector2(x,-z)))
    if(arr[0][0]===-800){
      const cut=mapPoints([[240,-38],[679,251],[525,393],[412,500],[322,641],[94,566],[124,370],[175,183]])
      waterBoundary=cut;contour.holes.push(new T.Path(cut.map(([x,z])=>new T.Vector2(x,-z))))
      solid(contour,-.04,-.82,base)
    }else solid(contour,0,-.8,base)
    if(!trees)return
    const bank=ps.map(([x,z])=>[x,-.16,z])
    tube(bank,.153,'#b0a790',ps.length,true)
    for(const [x,z]of ps){
      if(rng()<.65)bush(x,z,rng()*.31+.22)
      if(rng()<trees*.37)tree(x,z,.29+rng()*.36)
    }
  }
  const coast=document.createElement('canvas')
  coast.width=coast.height=1024
  const shoreMap=new T.CanvasTexture(coast)
  shoreMap.flipY=false
  const ocean=new T.Mesh(new T.PlaneGeometry(650,650),new T.ShaderMaterial({
    uniforms:{clock:{value:0},shoreMap:{value:shoreMap}},vertexShader:`varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 p;uniform float clock;uniform sampler2D shoreMap;
    float hash(vec2 uv){return fract(sin(dot(uv,vec2(12.89,48.7)))*8412.81);}
    float noise(vec2 uv){vec2 a=floor(uv),b=smoothstep(vec2(0.),vec2(1.),fract(uv));return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1)),b.x),b.y);}
    void main(){vec2 uv=p.xz;float grain=noise(uv*.12)+.5*noise(uv*vec2(.7,1.65)+clock*.17);
    float ripple=noise(uv*vec2(3.,9.)-vec2(clock*.2,clock*.11));float far=smoothstep(32.,95.,length(uv));
    vec3 col=mix(vec3(.038,.168,.138),vec3(.122,.44,.40),grain*.58+ripple*.16);
    col=mix(col,vec3(.80,.963,.96),smoothstep(.86,1.02,ripple)*.28);
    col=mix(col,vec3(.78,.93,.96),smoothstep(80.,160.,length(uv))*.54);
    vec2 tc=uv/180.+.5+vec2(.0012,.0026)*(ripple-.5);
    float shade=texture2D(shoreMap,tc).r;
    col*=mix(1.,.47,shade);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    }`
  }))
  ocean.rotation.x=-Math.PI/2;ocean.position.y=sea;scene.add(ocean);moves.push(t=>ocean.material.uniforms.clock.value=t)

  const greens=['#335f48','#548340','#366a42','#527838','#89a34d','#799740','#4a824a','#3e774b','#4d7433','#659055']
  const canopy=[]
  const patches=[]
  function shadow(x,z,w,d,rot=0,y=.027){
    patches.push(matrix(x,y,z,w,1,d,rot))
  }
  function bush(x,z,s){rock(x,s*.38,z,s,s*.79,s*.88,pick(greens),rng()*4)}
  function tree(x,z,s=1,col){
    const v=V(x,0,z).applyMatrix4(parent)
    const px=v.x*5+350,pz=v.z*5+305
    if(!onLand(v.x,v.z)||!clearWay(v.x,v.z,s))return
    if(px>198&&px<300&&pz>268&&pz<366)return
    if(px>479&&px<596&&pz>170&&pz<265)return
    if(px>197&&px<260&&pz>514&&pz<565)return
    if(px>425&&px<516&&pz>309&&pz<406)return
    if(px>282&&px<308&&pz>82&&pz<129)return
    shadow(x,z,2.45*s,2.06*s)
    const c=col||pick(greens),species=rng()
    cyl(x,s*.86,z,.2*s,1.82*s,'#835336',7,.69)

    canopy.push([matrix(x,s*2.43,z,s*4.59,s*4.49,s*4.59),new T.Color(c)])
    if(species<.135){
      puff(x,2.48*s,z,s*.63,s*1.68,s*.62,c,rng()*5)
    }else{
      const radius=s*(.61+rng()*.39)
      for(let i=0;i<4;i++){
        let a=i*2.4,k=i===5?0:.52
        let leaf=new T.Color(c).multiplyScalar(.72+i*.093)
        rock(x+cos(a)*radius*k,s*(1.97+i*.16),z+sin(a)*radius*k,radius*.78,radius*.84,radius*.71,leaf,rng()*5)
      }
    }
    if(rng()<.44)bush(x+.41*s,z,s*.97)
  }
  function grove(x,z,w,d,num,s=1){
    for(let i=0;i<num;i++){
      let a=rng()*tau,r=Math.sqrt(rng())
      tree(x+w*cos(a)*r,z+d*sin(a)*r,(.56+rng()*.85)*s,rng()<.13?pick(['#cbaf48','#bb692d','#c79934']):null)
    }
  }
  function flower(x,z,w,d,n=20){
    if(!onLand(x,z))return
    const c=pick(['#fff6bf','#ff886d','#ffba15','#fff6df','#f28aa4'])
    for(let i=0;i<n;i++){
      let a=tau*rng(),s=rng()**.5
      const xx=x+cos(a)*s*w,zz=z+sin(a)*s*d,high=.18+rng()*.18
      if(onLand(xx,zz)&&clearWay(xx,zz,.24))rock(xx,high,zz,.21,.25,.21,i%4?c:'#86ac38')
    }
  }
  // A ribbon follows each walking path. The route overlay reuses its exact curve.
  const walk=new Map()
  function ribbon(pts,width,c,y=.056){
    const curve=new T.CatmullRomCurve3(pts.map(([x,z])=>V(x,y,z)))
    const positions=[],idx=[]
    for(let i=0;i<=32;i++){
      const p=curve.getPoint(i/32),v=curve.getTangent(i/32)
      for(const q of [-1,1])positions.push(p.x+v.z*q*width/2,y,p.z-v.x*q*width/2)
      let j=i*2
      if(i>0)idx.push(j-2,j-1,j,j,j-1,j+1)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setIndex(idx);geo.computeVertexNormals()
    const m=new T.Mesh(geo,new T.MeshLambertMaterial({color:c,side:T.DoubleSide}));m.receiveShadow=true;scene.add(m)
    return curve
  }

  const ribbonM=(arr,w,c='#c9bb9c',y=.042)=>ribbon(mapPoints(arr),w,c,y)
  const makeRoad=(arr,width)=>{
    ribbonM(arr,width+.97,'#b4b8ac',.052)
    const c=ribbonM(arr,width,'#797f81',.06)
    const line=c.getSpacedPoints(Math.ceil(c.getLength()/2.5))
    line.forEach((p,i)=>{
      if(i===0)return
      const h=line[i-1],ang=Math.atan2(p.x-h.x,p.z-h.z)
      group(p.x,.085,p.z,ang,()=>{
        box(0,0,0,.075,.015,2.6,'#f8d780')
        for(let d of [-1,1]){
          box(width*d*.24,0,0,.07,.02,1.17,'#e1e4d9')
          if(i%6===0)group(d*width*.37,0,0,d===1?Math.PI:0,()=>{
            const body=pick(['#f8f7ec','#3e4b55','#a29f94'])
            box(0,.14,0,.39,.15,.89,body)
            box(0,.24,-.035,.345,.12,.54,'#55636a')
            box(0,.31,-.045,.35,.035,.36,body)
            for(const k of [-1,1]){
              box(.134*k,.168,.446,.084,.04,.018,white)
              box(.134*k,.168,-.446,.084,.04,.018,red)
              for(const a of [-1,1])cyl(.184*k,.068,.275*a,.075,.05,'#313634',8,1,[0,0,Math.PI/2])
            }
          })
          tree(d*width*.7,0,.38+rng()*.23)
        }
      })
    })
  }
  // Peripheral roads, the river to the east, and the town opposite the park.
  shore([[-800,-600],[1500,-600],[1400,700],[745,268],[527,430],[426,525],[342,676],[39,588],[-8,750],[-640,960]],0,'#9baf7d',false)
  shore([[829,304],[753,378],[617,471],[543,555],[422,754],[739,1090],[1222,730]],0,'#9eae78',false)
  shore([[-430,620],[80,630],[335,734],[270,1200],[-490,1230]],0,'#a1b86c',false)

  makeRoad([[275,-224],[206,100],[126,350],[52,592],[-25,860]],6)
  makeRoad([[-135,-290],[248,-85],[463,70],[782,278],[951,418]],6)
  makeRoad([[725,257],[582,362],[454,486],[341,661],[240,904]],2.6)
  makeRoad([[42,575],[225,630],[334,662]],2.25)
  for(let i=0;i<12;i++){
    for(let j=0;j<9;j++){
      at(536+i*54-j*14,582+j*36-i*22,()=>{
        box(0,.046,0,10.23,.09,5.68,pick(['#77995c','#96ad61','#869f49','#b3ad5b']))
        for(let z=-2.65;z<2.7;z+=.54)box(0,.099,z,10.19,.028,.17,'#8f974f')
      },1,.37)
    }
  }
  for(let j=0;j<6;j++)ribbonM([[-300,91+j*68],[126-j*12,91+j*68]],1.36,'#aaa99d')
  for(let i=0;i<8;i++)for(let j=0;j<7;j++){
    const x=-236+i*49-j*8,z=42+j*68
    at(x,z,()=>{
      const h=3+rng()*2.6
      box(0,h/2,0,6,h,2.73,'#dddacd')
      for(const a of [-1,1]){
        box(0,h+.48,a*.76,6.6,.22,1.91,'#535d61',[a*.54,0,0])
        for(let k=.5;k<h-.2;k+=.86)box(0,k,a*1.38,5.75,.33,.07,'#758588')
        for(let u=-2.7;u<3;u+=.81)box(u,h/2,a*1.453,.26,h,.09,'#d0d2c9')
      }
      grove(.24,2.85,4,.9,6,.86);grove(.24,-3,4,.9,5,.78)
    },1,.16)
  }
  for(let j=0;j<8;j++){
    ribbonM([[110+j*49,-60],[110+j*49,-580]],1.52,'#929d92',.035)
    for(let i=0;i<9;i++)at(123+j*52,-110-i*47,()=>{
      box(0,.002,0,8.6,.08,8.69,pick(['#799057','#9eaf66','#8d9d54']))
      grove(-4,0,.75,3.6,5,.6)
    })
  }
  for(let i=0;i<7;i++)for(let j=0;j<5;j++){
    at(469+i*60, -207+j*41+i*24,()=>{
      box(0,1,0,9.6,1.96,5.2,'#e7e6db');box(0,2,0,9.97,.19,5.51,'#b4bdbb')
    },1,-.29)
  }
  for(const [x,z,w,d,n]of [[568,68,115,32,115],[393,-72,107,31,94],[678,177,53,44,74],[682,539,56,71,72],[170,694,140,30,99],[531,629,85,33,71],[366,572,8,46,44],[464,387,5,15,20],[82,402,6,163,63]]){const [a,b]=coord(x,z);grove(a,b,w/5,d/5,n,.8)}
  shore(islands[0],.86)
  shore(islands[1],.5)
  shore(islands[2],.45)
  shore(islands[3],1.26)
  shore(islands[4],1.03)
  shore(islands[5],.4,'#c5b383')
  shore(islands[6],1.2)
  const bankPen=coast.getContext('2d')
  bankPen.fillStyle='black';bankPen.fillRect(0,0,1024,1024)
  bankPen.translate(512,512);bankPen.scale(1024/180,1024/180)
  bankPen.strokeStyle='#ffffff';bankPen.lineWidth=1.25;bankPen.shadowColor='#fff';bankPen.shadowBlur=21
  for(const ps of [...land,waterBoundary]){
    bankPen.beginPath()
    for(const p of ps)bankPen.lineTo(...p)
    bankPen.closePath();bankPen.stroke()
  }
  shoreMap.needsUpdate=true
  // Smaller paths suggested by the south aerial view.
  for(const arr of [
    [[199,461],[183,490],[193,515],[206,521]],
    [[279,536],[322,510],[371,480],[360,495],[327,526]],
    [[350,419],[340,397],[330,372],[356,349],[381,358],[372,390],[369,419]],
    [[241,318],[218,306],[227,298],[253,295],[275,305],[300,320],[303,333]],
    [[295,32],[312,72],[338,68],[339,108],[314,134],[306,149]],[[475,204],[482,215],[491,245],[517,285],[563,282],[582,274]]
  ])ribbonM(arr,.73)
  const sand='#c7bca8'
  for(const [a,b,...mid]of ways){
    const ps=[nodes[a],...mid,nodes[b]],key=a+b
    const bridge=bridges.includes(key)
    ribbonM(ps,1.29,'#a49d8e',.077)
    const curve=ribbonM(ps,1.13,sand,.094)
    const line=curve.getSpacedPoints(28)
    if(bridge){
      // The path spans two junctions, but the deck and handrails only
      // cover the portion between the two banks, plus a short abutment.
      const samples=curve.getSpacedPoints(120)
      const spans=samples.filter(p=>!onLand(p.x,p.z))
      if(spans.length){
        const u=spans[0],v=spans.at(-1),l=u.distanceTo(v)+.91
        group((u.x+v.x)/2,0,(u.z+v.z)/2,Math.atan2(v.x-u.x,v.z-u.z),()=>{
          box(0,.034,0,1.35,.18,l,'#987058')
          for(let z=-l/2+.09;z<l/2;z+=.32)box(0,.134,z,1.32,.028,.28,'#ae8666')
          for(const sign of [-1,1]){
            const n=Math.ceil(l/1.04)
            for(let i=0;i<=n;i++)box(sign*.607,.32,i*l/n-l/2,.08,.59,.08,dark)
            for(const y of [.34,.58])box(sign*.607,y,0,.069,.06,l,dark)
            for(let z=-l/2+1;z<l/2;z+=3.1)box(sign*.45,-.27,z,.18,.67,.29,'#6b6050')
          }
        })
      }
    }
    walk.set(key,line);walk.set(b+a,line.slice().reverse())
  }
  function fence(x,z,l,angle=0,c=white){
    group(x,0,z,angle,()=>{
      const n=Math.ceil(l/1.62)
      for(let i=0;i<=n;i++)box(l*i/n-l/2,.58,0,.17,1.12,.18,c)
      for(const y of [.36,.84])box(0,y,0,l,.12,.1,c)
    })
  }
  function roof(x,y,z,w,d,c,style=false){
    group(x,y,z,0,()=>{
      const slope=style?.42:.54,h=d*.5*Math.tan(slope),l=d*.5/cos(slope)
      for(const a of [-1,1]){
        box(0,h/2,d*.25*a,w,.24,l,c,[a*slope,0,0])
        for(let i=-w/2;i<=w/2+.01;i+=.45)beam([i,h+.1,0],[i,.1,d*a/2],.065,style?'#525961':'#4d4034',5)
        if(style){
          box(0,.045,d*a/2,w+.3,.21,.17,'#394351')
          for(const j of [-1,1])beam([j*(w/2-.68),.03,d*a/2],[j*(w/2+.42),.38,d*a/2],.17,c)
        }
      }
      beam([-w/2-.22,h+.1,0],[w/2+.22,h+.1,0],.156,c)
      for(const a of [-1,1])cyl(a*(w/2-.75),h/3-.05,0,1,.2,style?white:wood,3,1,[0,0,Math.PI/2])
    })
  }
  function house(x,z,w,d,r=0,style=true,h=3.25){
    group(x,0,z,r,()=>{
      shadow(0,0,w*.99,d*1.14,0,.083)
      const wall=style?'#fff7e1':'#96613e'
      box(0,.31,0,w+.7,.58,d+.7,style?'#cbbba1':'#98552e')
      box(0,h/2+.28,0,w,h-.35,d,wall)
      if(!style)for(let i=.6;i<h;i+=.42)box(0,i,0,w+.08,.08,d+.08,'#6c422e')
      for(const s of [-1,1]){
        const dz=s*(d/2+.04)
        box(0,1.5,dz,1.32,2.1,.15,dark)
        for(const k of [-1,1]){
          box(k*w*.31,1.88,dz,1.3,1.32,.13,wood)
          box(k*w*.31,1.88,dz*1.047,1.04,1.06,.13,iron)
          box(k*w*.31,1.88,dz*1.09,.085,1.08,.07,white)
          box(k*w*.31,1.88,dz*1.09,1.14,.089,.07,white)
          box(k*(w/2-.13),h/2,dz,.2,h,.21,wood)
          if(style)puff(k*1,h-.64,dz+s*.43,.32,.48,.32,'#ef4326')
        }
        box(w*.501*s,1.91,0,.13,1.3,d*.58,dark)
        for(let j=-1;j<=1;j++)box((w/2+.07)*s,1.91,j*.5,.13,1.23,.1,wood)
      }
      box(0,.22,d/2+.55,2.2,.44,1,style?'#fff0cd':wood)
      roof(0,h,0,w+1.55,d+1.74,style?'#353f50':'#554a43',style)
    })
  }
  function pavilion(x,z,scale=1){
    group(x,0,z,.24,()=>{
      shadow(0,0,4.8,4.8,0,.1)
      cyl(0,.27,0,3.05,.54,'#f6e2c1',8)
      for(let i=0;i<8;i++){
        const a=i*tau/8,b=a+tau/8
        cyl(2.15*cos(a),2.02,2.15*sin(a),.16,3.34,'#bf4025',8)
        if(i%2)beam([2.13*cos(a),1.29,2.13*sin(a)],[2.13*cos(b),1.29,2.13*sin(b)],.13,red)
        puff(2.3*cos(a),3,2.3*sin(a),.26,.4,.26,red)
      }
      for(let i=0;i<2;i++){
        const w=i?2.43:3.88,y=i?5.16:3.66
        cyl(0,y-.14,0,w*.87,.35,'#b84826',8)
        cyl(0,y+.8,0,w,1.62,iron,8,i?.08:.31)
        for(let j=0;j<8;j++){
          const a=j*tau/8
          beam([0,y+1.9,0],[w*1.09*cos(a),y+.18,w*1.09*sin(a)],.12,'#67747d')
          beam([w*.85*cos(a),y+.41,w*.85*sin(a)],[w*1.16*cos(a),y+.53,w*1.16*sin(a)],.12,iron)
        }
      }
      cyl(0,6.98,0,.18,.96,gold,10,.14)
    },scale)
  }

  function plaque(title,w,y,z){
    const panel=document.createElement('canvas')
    panel.width=512;panel.height=128
    const c=panel.getContext('2d')
    c.fillStyle='#41251e';c.fillRect(0,0,512,128)
    c.strokeStyle='#daac65';c.lineWidth=6;c.strokeRect(9,9,494,110)
    c.fillStyle='#ffe498';c.font='bold 85px Songti SC, STSong, serif'
    c.textAlign='center';c.textBaseline='middle';c.fillText(title,256,66,452)
    const map=new T.CanvasTexture(panel)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
    const face=new T.Mesh(new T.PlaneGeometry(w,w/4),new T.MeshBasicMaterial({map}))
    matrix(0,y,z,1,1,1).decompose(face.position,face.quaternion,face.scale)
    scene.add(face)
  }
  // White gables, dark rafters, open corridors and courtyard walls
  for(const [x,z,w,d,a] of [[437,350,14.5,6,1.24],[458,333,13,7,.33],[493,319,13,7,.33],[494,347,9,6,.33],[479,373,14,7,.34],[435,391,9,5,.34],[510,330,12,6,1.9],[416,125,16,8,.66],[451,148,11,6,.66]]){
    at(x,z,()=>{house(0,0,w,d,a,true,3.29);group(0,0,0,a,()=>{
      for(let dir of [-1,1]){
        box(w*dir/2,2.43,0,.34,4.86,d+.74,white)
        box(w*dir/2,4.9,0,.48,.18,d+.94,iron)
        box(w*dir/2,5.14,0,.34,.57,d*.53,white)
        box(w*dir/2,5.46,0,.5,.16,d*.58,iron)
      }
      box(0,2.83,d/2+.41,2.83,.52,.19,dark)
      const name={458:'酒坊',479:'陶瓷艺坊',435:'豆腐坊'}[x]
      if(name){
        box(0,2.88,d/2+.837,3.02,.82,.16,dark)
        plaque(name,2.95,2.88,d/2+.93)
      }
      for(const dir of [-1,1]){
        const dz=dir*(d/2+.69)
        box(0,.24,dz,w,.35,1.27,'#b0a797')
        for(let j=-w/2+.78;j<w/2;j+=2.55){
          box(j,1.72,dz,.21,3.13,.2,'#603527')
          box(j,.52,dz,.31,.32,.31,'#bcb49a')
          box(j,2.96,dz,.97,.15,.19,'#633c32')
        }
        box(0,3.06,dz,w,.19,.17,'#4f342b')
      }
    })},.39)
  }
  for(const [x,z,a]of [[212,294,.4],[229,286,.27],[247,282,.14],[270,276,-.19],[286,296,-.72],[213,320,-.3],[236,359,.38],[261,353,-.19]]){
    at(x,z,()=>{
      house(0,0,6.78,5.45,0,false,3.36)
      for(let i=0;i<4;i++)box(0,.47-i*.109,3.12+i*.27,1.85,.24,.33,'#705039')
    },.35,a)
  }
  // Slatted porches and a connected stone path at the cabins.
  for(const [x,z] of [[212,294],[229,286],[247,282],[270,276],[286,296],[213,320],[236,359],[261,353]]){
    const south=z>335
    ribbonM([[x,z+5],[x+2,south?366:z+10],[south?233:x<226?222:x<260?251:276,south?364:x===213?336:x<260?295:305]],.39,'#bda98a',.034)
    at(x,z,()=>{
      box(0,.14,1.14,2.17,.14,.54,'#715037')
      for(const dir of [-1,1])box(dir*.97,.34,1.25,.064,.42,.066,'#9a633a')
    },.93)
  }
  ribbonM([[233,364],[219,351],[222,339]],.45,'#bda98a',.034)
  for(let i=0;i<6;i++){
    at(330+i*6,175,()=>{
      box(0,.09,0,.97,.16,6.32,i%2?'#adab55':'#99b95d')
      for(let j=0;j<18;j++){
        box(0,.17,j*.34-3,.92,.078,.16,i%2?'#d4c05c':'#7d923d')
        for(let k=-2;k<=2;k++)rock(k*.18,.225+(j%3)*.011,j*.34-3,.089,.105,.071,i%2?'#d8bf56':'#95b65b')
      }
    },1,.16)
  }
  ribbonM([[366,189],[365,175],[365,154],[334,154],[323,163],[323,188],[338,193]],.59)
  ribbonM([[366,189],[359,192],[356,197]],.53)
  at(350,197,()=>house(0,0,6,4,.17),.36)
  ribbonM([[209,162],[221,159],[232,156],[241,148]],1.28,'#b6a990',.047)
  at(221,159,()=>{
    for(const k of [-1,1]){
      box(k*3.56,2.99,0,2.16,6.06,1.93,white)
      box(k*3.56,6.11,0,2.27,.19,2.04,iron)
      box(k*5.4,2.16,0,1.54,4.32,1.56,white)
      box(k*5.4,4.3,0,1.66,.19,1.7,iron)
      for(const dir of [-1,1]){
        box(k*1.96,1.96,dir*.87,.43,3.92,.51,'#665442')
        box(k*3.55,3.92,dir*.99,1.52,.09,.08,iron)
        box(k*3.55,2.02,dir*.99,1.52,.09,.08,iron)
        for(const side of [-1,1])box(k*3.55+side*.73,2.97,dir*.99,.08,1.94,.08,iron)
        box(k*3.55,.35,dir*.99,2.21,.68,.12,'#aca797')
        puff(k*1.54,3.11,dir*1.1,.32,.47,.32,'#bf3722')
        beam([k*1.54,2.5,dir*1.1],[k*1.54,4,dir*1.1],.048,gold)
      }
    }
    roof(0,4.02,0,5.9,3.42,iron,true)
    for(const k of [-1,1])cyl(k*3.57,.86,1.23,.71,.46,'#c2b293',28,1,[Math.PI/2,0,0])
  },.65,-1.31)
  at(362,72,()=>house(0,0,12,5,-.52,true,3.18),.42)
  at(277,347,()=>pavilion(0,0,.42))
  // Rows of pavers, benches and shade trees in the craft courtyard
  at(468,359,()=>{
    for(let i=-6;i<7;i++){
      box(i,.028,0,.02,.012,12.8,'#a69b88')
      box(0,.028,i,12.8,.012,.023,'#ac9f89')
    }
    for(let dir of [-1,1]){
      group(1.7*dir,0,.74,0,()=>{
        cyl(0,.13,0,.42,.26,'#706555',12)
        cyl(0,.55,0,.046,.91,wood)
        for(let k=0;k<5;k++)rock(cos(k*2.3)*.23,.86+k*.137,sin(k*2.3)*.24,.46,.25,.4,'#4e753b')
        box(.12,.28,.74,1.38,.095,.38,wood)
        for(let j of [-.42,.65])box(j,.14,.74,.094,.27,.26,iron)
      })
    }
  },1,.33)
  const carnival=[red,gold,'#34a9ba','#ec7492','#f39927']
  const wheelStart=moves.length
  at(292,101,()=>{
    cyl(0,.19,0,6.8,.33,'#c9c5b7',40)
    for(const z of [-1.16,1.16])for(const s of [-1,1]){
      beam([s*3.61,.39,z*1.27],[0,8.14,z],.33,white)
      beam([s*2.31,3.02,z*1.17],[0,3.02,z*1.17],.21,white)
      box(s*3.62,.62,z*1.27,1.64,.62,1.5,'#5aa5ac')
    }
    cyl(0,8.14,0,1.04,3.2,gold,18,1,[Math.PI/2,0,0])
    moving(0,8.14,0,()=>{
      for(const z of [-.52,.52]){
        ring(0,0,z,6.48,.145,'#fff9e8')
        ring(0,0,z,5.72,.11,white)
        ring(0,0,z,1.9,.1,gold)
        for(let i=0;i<16;i++){
          const a=i*tau/16
          for(const da of [-.098,.098])beam([0,0,z],[6.49*cos(a+da),6.49*sin(a+da),z],.057,white)
          beam([5.72*cos(a),5.72*sin(a),z],[6.48*cos(a+.196),6.48*sin(a+.196),z],.07,white)
        }
      }
      for(let i=0;i<8;i++)group(0,0,0,[0,0,i*tau/8],()=>box(0,1.19,1.79,.17,1.77,.13,'#22865f'))
      puff(0,0,1.81,.79,.79,.22,'#32a66f')
    },(o,t)=>o.rotation.z=t*.064)
    for(let i=0;i<16;i++){
      const a=tau*i/16,c=carnival[i%5]
      moving(0,8.14,0,()=>{
        cyl(0,-.64,0,.74,.62,c,9,.97)
        cyl(0,-.06,0,.67,.61,'#486678',9,.91)
        cyl(0,.36,0,.81,.31,c,9,.63)
        for(const k of [-1,1])box(k*.36,-.035,.546,.074,.68,.084,white)
      },(o,t)=>o.position.set(cos(a+t*.064)*6.48,sin(a+t*.064)*6.48,0))
    }
  },.637,.58)
  const wheel=moves.splice(wheelStart)
  let wheelStopped=false,previous=0,wheelTime=0
  moves.push(t=>{
    if(!wheelStopped)wheelTime+=Math.min(.35,t-previous)
    previous=t
    wheel.forEach(m=>m(wheelTime))
  })
  function tent(x,z,s,c){
    group(x,0,z,0,()=>{
      shadow(0,0,5,5)
      cyl(0,.27,0,3.45,.48,red,24)
      cyl(0,2.21,0,.44,4.05,gold)
      for(let i=0;i<12;i++)group(0,0,0,tau*i/12,()=>{
        cyl(0,2,2.53,.07,3.83,white)
        const y=1.37+.18*sin(i*2),coat=i%2?white:gold
        puff(0,y,2.53,.49,.236,.195,coat)
        puff(0,y+.15,2.53,.23,.13,.21,c)
        beam([.25,y,2.53],[.43,y+.39,2.53],.123,coat)
        puff(.53,y+.39,2.53,.228,.128,.118,coat)
        for(const q of [-1,1])for(const leg of [-1,1])beam([q*.27,y-.04,2.53+leg*.085],[q*.41,y-.39,2.53+leg*.12],.048,coat)
        cyl(0,3.67,3.2,.91,.72,i%2?c:white,10,.97)
        put(geo('tent',()=>new T.CylinderGeometry(.21,4.04,2.68,3,1,true,-tau/24,tau/12)),matrix(0,5.22,0,1,1,1),i%2?c:white)
      })
      cyl(0,6.87,0,.08,1.52,wood)
      box(.67,7.28,0,1.34,.72,.1,c)
    },s)
  }

  ribbonM([[267,87],[264,103],[284,127],[308,129],[330,116],[341,91],[330,66]],.79)
  at(318,48,()=>tent(0,0,.73,'#e15e48'),1)
  at(292,101,()=>{
    for(const z of [-3,3]){
      fence(0,z,8.7,0,'#696c6c')
      for(let j=-4;j<5;j+=1.24)box(j,.16,z-.49,.84,.29,.54,'#6b893b')
    }
    box(0,.18,1.47,7,.31,1.52,'#d2c6b0')
    for(let x of [-3.4,3.4])box(x,.47,1.55,1.25,.89,1.2,'#f8eacd')
  },.86,.58)
  at(356,94,()=>tent(0,0,.45,'#2c9daf'),1)
  at(301,17,()=>house(0,0,9,4,-.54,false),.47)
  // Pool and two curving slides
  at(560,216,()=>{
    for(const [y,r,c] of [[.1,1.09,'#ecccc0'],[.28,1.04,white],[.39,1,'#3db3c8']])
      group(0,y,0,0,()=>put(cylinder(52,1),matrix(0,0,0,8.34*r,.24,5.84*r),c))
    for(let i=0;i<4;i++)cyl(1+i%2*2,3.09,-4+Math.floor(i/2)*2,.17,6,white)
    box(2,6,-3,3.46,.43,3.34,'#ee6f2f')
    // The two slides share a landing with a separate stair on the back.
    box(2,6.07,-5.38,1.75,.26,1.58,'#f1e1bf')
    for(const side of [-1,1]){
      const z=-5.38+side*.71
      beam([-5.51,.28,z],[1.3,6.05,z],.103,iron)
      beam([-5.51,1.31,z],[1.3,7.08,z],.075,white)
      for(let j=0;j<=6;j++)cyl(-5.51+6.81*j/6,.80+5.77*j/6,z,.061,1.07,white,8)
      cyl(2+side*.72,3.1,-6.06,.116,6.1,white)
      for(let j=0;j<=3;j++)cyl(2+side*1.65,6.65,-4.62+j,.045,.92,white)
      box(2+side*1.65,7.08,-3.115,.115,.116,3.1,white)
    }
    for(let i=0;i<22;i++)box(-5.38+i*.31,.41+i*.27,-5.38,.36,.19,1.45,i%2?'#d6e7e6':'#ffedcc')
    for(const s of [-1,1]){
      const pts=[[2+.85*s,6.33,-2.6],[2+3.2*s,5.93,-1.94],[2+4.23*s,4.41,-.48],[2+3.65*s,3.24,1.09],[.97+2.47*s,2.52,1.76],[.19+1.37*s,1.84,2.74],[s*1.16,.78,4.49]]
      tube(pts,.69,s>0?gold:'#278aea',30)
      const axis=V(...pts.at(-1)).sub(V(...pts.at(-2))).normalize()
      const orient=new T.Quaternion().setFromUnitVectors(V(0,0,1),axis)
      ring(...pts.at(-1),.679,.055,white,orient,24)
      const opening=new T.Mesh(new T.CircleGeometry(.64,24),new T.MeshBasicMaterial({color:s>0?'#a7671b':'#134172',side:T.DoubleSide}))
      matrix(...pts.at(-1),1,1,1,orient).decompose(opening.position,opening.quaternion,opening.scale)
      scene.add(opening)
      for(const i of [1,3])beam([pts[i][0],.46,pts[i][2]],pts[i],.135,white)
      for(let i=0;i<8;i++)puff(s*1.16+rng()*1.71-.8,.58,4+rng()*1.06,.34,rng()*.53,.31,white)
    }
    for(let j=0;j<7;j++)ring(-6+rng()*4,.56,rng()*3-1,.46,.135,pick(carnival),[Math.PI/2,0,0],18)
  },.86,-.61)
  function umbrella(x,z,c){
    cyl(x,1.22,z,.064,2.47,white)
    cyl(x,2.57,z,1.42,.74,c,10,.11)
    cyl(x,2.22,z,1.44,.13,white,10)
    box(x-.9,.19,z+.63,.74,.26,2.11,white)
  }

  // The walkway joins the pool platform to the service path.
  ribbonM([[475,204],[485,204],[504,216],[515,224]],1.12,'#e6d9b7',.163)
  at(535,245,()=>{
    for(let k=0;k<7;k++){
      const a=k*.82
      ring(3.61*cos(a),.345,3.3*sin(a),.39,.12,k%2?white:gold,[Math.PI/2,0,0],14)
    }
    for(let k=0;k<3;k++){
      cyl(-3.1+k*2.68,.79,.4,.1,1.34,white)
      cyl(-3.1+k*2.68,1.47,.4,.86,.35,k%2?red:gold,14,.12)
    }
    for(const [r,c] of [[1.09,'#e1d5ac'],[1,'#35aec5']])put(cylinder(40,1),matrix(0,r===1?.19:.08,0,7.8*r,.18,5.4*r),c)
  })
  // Paved service courtyards
  for(const [x,z,w,d,angle]of [[468,359,13.6,13,.33],[318,50,6,6,0],[294,101,12,9,.41],[230,154,6,5,.1]]){
    at(x,z,()=>box(0,.012,0,w,.02,d,'#c6bfa9'),1,angle)
  }
  at(514,191,()=>{
    box(0,.18,0,14,.32,7.2,'#a6d8d4')
    box(0,.39,0,13,.22,6.3,'#57c6d8')
    for(let i=0;i<6;i++)umbrella(i*2.55-6.4,-4.9,i%2?'#5c9fc3':'#fff8de')
  },.69,-.61)
  const lazy=[[507,167],[489,198],[487,228],[504,253],[531,279],[584,263],[606,236],[571,192],[546,182],[507,167]]
  ribbonM(lazy,3.56,'#c2cbbb',.12);ribbonM(lazy,2.8,'#5bb2bf',.137)
  // Racetrack and aviary
  at(267,479,()=>{
    const ground=(y,r,c)=>{
      box(0,y,0,21,.09,r*2,c)
      for(const s of [-1,1])cyl(10.5*s,y,0,r,.09,c,32)
    }
    ground(.075,7.1,'#8d7156');ground(.14,6.5,'#d0b891');ground(.21,4.9,'#b4b47d')
    for(const k of [-1,1])for(const r of [4.8,6.8]){
      box(0,.54,k*r,21,.07,.06,white)
      for(let x=-10;x<11;x+=1.6)box(x,.36,k*r,.06,.56,.06,white)
      let pt=null
      for(let j=0;j<=20;j++){
        const a=j*Math.PI/20,q=[k*(10.5+sin(a)*r),.54,r*cos(a)]
        if(pt)beam(pt,q,.041,white)
        pt=q
      }
    }
    for(let i=0;i<6;i++)group(-8+i*3,.25,rng()*4-2,rng()*5,()=>{
      const c=i%2?'#67402b':'#aa6b38'
      puff(0,.52,0,.58,.29,.21,c)
      beam([.35,.55,0],[.53,.93,0],.136,c);puff(.62,.92,0,.22,.13,.13,c)
      for(let a of [-1,1])for(let k of [-1,1]){
        beam([a*.31,.47,k*.12],[a*.34+.07*k,.06,k*.125],.047,c)
        box(a*.34+.07*k,.046,k*.125,.109,.093,.086,dark)
        if(a>0)beam([.46,1,k*.076],[.445,1.119,k*.109],.038,dark)
      }
      beam([-.48,.56,0],[-.72,.25,.03],.058,dark)
      beam([.22,.74,0],[.42,1.018,0],.064,dark)
    })
  },.94,.395)
  at(217,440,()=>{
    cyl(0,.26,0,4.07,.52,'#9b846b',36)
    for(let j=0;j<24;j++){
      let a=j*tau/24
      const pts=Array.from({length:9},(_,k)=>[cos(a)*4*cos(k*.196),.34+sin(k*.196)*5.16,sin(a)*4*cos(k*.196)])
      tube(pts,.044,'#456661',12)
    }
    for(let j=1;j<8;j++)ring(0,.33+sin(j*.19)*5.16,0,4*cos(j*.19),.033,'#74877e',[Math.PI/2,0,0])
    grove(0,0,2.65,2.14,7,.63)
  })
  at(225,541,()=>{house(0,0,16,6,.1,true,3);house(4,6,8,4,.16)},.51)
  // Wooded ribbons on the canals and avenues
  for(const [x,z,w,d,n,k]of [
    [270,55,9,72,28,.63],[345,62,13,9,8,.6],[243,107,7,60,24,.72],[325,127,12,8,7,.47],
    [252,162,12,4,10,.63],[376,114,9,30,14,.58],[403,119,12,56,23,.72],[451,213,20,34,33,.68],
    [431,212,10,24,16,.73],[475,287,17,24,11,.7],[519,297,34,10,19,.64],[460,397,31,7,16,.47],
    [431,362,4,29,10,.56],[219,265,27,21,24,.72],[283,252,37,15,26,.65],[311,299,20,22,22,.74],
    [340,289,19,14,16,.71],[193,313,8,27,14,.69],[236,365,32,7,13,.61],[265,315,17,8,10,.58],
    [366,365,15,23,21,.64],[378,410,12,33,15,.58],[293,430,44,7,18,.6],[331,503,32,13,24,.74],
    [215,523,28,5,12,.57],[255,535,13,8,12,.71],[184,483,5,19,12,.62],[303,587,25,22,18,.69],
    [184,574,29,9,12,.6],[600,255,20,11,15,.74],[636,241,6,8,8,.53],[376,477,13,19,23,.6]
  ]){const [a,b]=coord(x,z);grove(a,b,w/5,d/5,n,k)}
  for(const [x,z]of [[240,136],[306,60],[327,100],[360,71],[255,273],[262,326],[453,295],[370,433],[225,549],[303,420],[453,186],[237,136],[451,353],[429,405],[329,158]]){
    const [a,b]=coord(x,z);flower(a,b,1.46,.56,20)
  }
  for(const [x,z,r,s]of [[-11,-18,-.08,.45],[2,-14,-.31,.38],[-12,14,.25,.49],[9,-16,-.75,.46],[-32,-20,.8,.4],[-24,-20,.29,.34]])group(x,sea+.11,z,r,()=>{
    if(onLand(x,z))return
    moving(0,0,0,()=>{
      puff(0,0,0,3.06,.54,1.06,'#633c23');box(0,.38,0,4.86,.28,1.63,'#cc8541')
      for(const i of [-1,1])for(const j of [-1,1])box(i*1.11,.96,j*.72,.12,1.36,.12,wood)
      for(let i=0;i<7;i++){
        const a=(i-3)*.34
        box(0,1.34+.63*cos(a),1.06*sin(a),2.97,.17,.39,i%2?'#b06a34':'#cc8a40',[a*.76,0,0])
      }
      beam([-1.69,1.23,.56],[-3.45,-.26,1.75],.064,wood)
      for(const j of [-1,1])puff(-2,.01,j*1.14,1.3,.036,.083,'#eefff6',j*.22)
    },(o,t)=>{o.position.y=.053*sin(1.7*t+x);o.position.x=1.14*sin(t*.24+x)})
  },s)
  // A procedurally lit leafy canopy wraps the solid tree cores.
  const crown=document.createElement('canvas');crown.height=crown.width=256
  const pen=crown.getContext('2d')
  for(let j=0;j<190;j++){
    const a=rng()*tau,r=Math.sqrt(1-j/190)*(78+10*sin(6*a)+6*sin(9*a)+11*rng())
    const x=128+cos(a)*r,y=128+sin(a)*r
    const base=(.12+.37*(j/190)+.43*(1-y/256)+.18*rng()+.14*(1-x/256))
    for(let k=0;k<90;k++){
      const b=tau*rng(),d=rng()**.5*22
      const xx=x+d*cos(b),yy=y+d*sin(b),val=255*(base-(yy-y)*.012+rng()*.23)
      pen.fillStyle='rgb('+Math.floor(val)+','+Math.floor(val)+','+Math.floor(val)+')'
      pen.beginPath();pen.ellipse(xx,yy,2+rng()*2,2.1,rng()*tau,0,tau);pen.fill()
    }
  }
  const leafAtlas=new T.CanvasTexture(crown)
  const leafShader=new T.ShaderMaterial({uniforms:{leafAtlas:{value:leafAtlas}},
    vertexShader:`varying vec2 v;varying vec3 tint;
    void main(){v=uv;tint=instanceColor;
    vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
    p.xy+=position.xy*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
    p.z+=length(instanceMatrix[0].xyz)*.298;
    gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform sampler2D leafAtlas;varying vec2 v;varying vec3 tint;
    void main(){vec4 t=texture2D(leafAtlas,v);if(t.a<.52) discard;
    float shade=pow(t.r,2.)*1.02+.18;
    gl_FragColor=vec4(tint*shade*vec3(1.27,1.26,1.21),1.);
    #include <colorspace_fragment>
    }`})
  const leaves=new T.InstancedMesh(new T.PlaneGeometry(),leafShader,canopy.length)
  canopy.forEach(([m,c],i)=>{leaves.setMatrixAt(i,m);leaves.setColorAt(i,c)});scene.add(leaves)
  const shadowPlane=new T.PlaneGeometry(2,2);shadowPlane.rotateX(-Math.PI/2)
  const shade=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;void main(){float a=length(v-.5)*2.;gl_FragColor=vec4(.074,.173,.096,.43*(1.-smoothstep(.13,1.,a)));}`})
  const ambient=new T.InstancedMesh(shadowPlane,shade,patches.length)
  patches.forEach((m,i)=>ambient.setMatrixAt(i,m));scene.add(ambient)
  flush(batches,scene)
  const lineGroup=new T.Group();scene.add(lineGroup)
  function route(ids,origin='gate'){
    for(const child of lineGroup.children){child.geometry.dispose();child.material.dispose()}
    lineGroup.clear()
    const used=new Set()
    let from=origin
    for(const id of ids){
      const to=lookup[id].entry,legs=path(from,to)
      from=to
      for(let j=1;j<legs.length;j++){
        const [a,b]=legs.slice(j-1,j+1)
        if(used.has(a+b)||used.has(b+a))continue
        used.add(a+b)
        const points=walk.get(a+b).map(p=>p.clone().add(V(0,.19,0)))
        for(const [r,color] of [[.413,'#fffbdc'],[.269,'#078066']]){
          const geom=new T.TubeGeometry(new T.CatmullRomCurve3(points),28,r,8)
          const m=new T.Mesh(geom,new T.MeshBasicMaterial({color,depthTest:true,depthWrite:false,transparent:true}));m.renderOrder=r>.4?2:3
          
          lineGroup.add(m)
        }
      }
    }
  }
  return {route,facility(stopped){wheelStopped=stopped},tick(t){for(const fn of moves)fn(t)}}
}
