// Local schematic coordinates, relative to an arbitrary origin. Not surveying data.
export const coord=(x,y)=>[(x-350)/5,(y-305)/5]
const pin=(x,y,h)=>({x:coord(x,y)[0],z:coord(x,y)[1],h})
export const places = [
  {id:'craft',name:'传统作坊区',short:'传统作坊',...pin(470,359,5.8),color:'#a56740',icon:'Landmark',entry:'work',capacity:200,count:87,minutes:20,keywords:'陶艺 手工 豆腐坊 陶瓷艺坊 作坊 文化',text:'豆腐坊、酒坊和粉条坊，藏在白墙灰瓦的作坊街里。先看看一粒黄豆如何变成豆腐，再到陶瓷艺坊了解泥坯成器的过程。',device:'陶艺体验'},
  {id:'farm',name:'农家乐园区',short:'农家乐园',...pin(345,174,1.3),color:'#d59521',icon:'Wheat',entry:'farm',capacity:260,count:76,minutes:15,keywords:'稻田 农田 田畦 农耕 拍照',text:'沿小桥来到临水的农园，看田畦和水道如何相互依存。沿岸走一走，隔水就能看见游乐场的摩天轮。',device:'农事体验'},
  {id:'play',name:'儿童游乐场',short:'儿童游乐场',...pin(293,97,10.0),color:'#ed7850',icon:'FerrisWheel',entry:'play',capacity:240,count:119,minutes:25,keywords:'摩天轮 旋转木马 亲子 小孩 儿童 游乐场',text:'白色支架托着一圈彩色座舱。登上摩天轮俯瞰园区，沿河寻找旋转木马，再回到林荫道上。',device:'摩天轮'},
  {id:'cabin',name:'休闲木屋区',short:'休闲木屋',...pin(250,300,3.2),color:'#378e62',icon:'House',entry:'cabin',capacity:140,count:48,minutes:10,keywords:'休息 湖畔 湖边 木屋 茶室 休闲',text:'木屋架在低矮的基座上，屋前是石板路。沿着林间的弯道走到水边，可以换个角度看看园区。',device:'木屋休憩点'},
  {id:'pet',name:'肥米粒萌宠乐园',short:'萌宠乐园',...pin(268,476,5.6),color:'#de7586',icon:'PawPrint',entry:'pet',capacity:220,count:130,minutes:20,keywords:'动物 小羊 萌宠 跑马场 鸟笼 亲子 牧场',text:'沿着河岸寻找穹顶鸟笼和椭圆形跑马场。这里能看到小马和其他动物，互动方式请听从现场工作人员的指引。',device:'萌宠互动'},
  {id:'water',name:'永联水世界',short:'永联水世界',...pin(547,222,5.9),color:'#258fc4',icon:'Waves',entry:'water',capacity:300,count:109,minutes:25,keywords:'泳池 滑梯 玩水 水上 水世界 夏日',text:'从高处看，蓝色滑道绕着水池盘旋，漂流河沿水岸展开。水上体验有季节性，出发前请确认园方公告。',device:'戏水滑道'}
]
export const lookup = Object.fromEntries(places.map(p=>[p.id,p]))
export const plans = [
  {id:'all',name:'全园漫游',desc:'从北入口出发，串起沿河六个分区。',icon:'Map',ids:['play','farm','water','craft','pet','cabin']},
  {id:'kids',name:'亲子欢乐游',desc:'坐摩天轮、玩水，再去看小马。',icon:'PawPrint',ids:['play','water','pet']},
  {id:'rural',name:'田园慢行',desc:'沿河走访农园和作坊，在木屋歇脚。',icon:'Wheat',ids:['farm','craft','cabin']}
]
export function traffic(s) {
  return s.paused ? '暂停体验' : s.count >= s.capacity*.8 ? '人流密集' : s.count>=s.capacity*.55 ? '较热闹' : '舒适'
}
export function suggest(plan,state,quiet=false){
  return plan.ids.filter(id=>!state[id].paused && (!quiet||state[id].count<state[id].capacity*.8))
}
export function initial(){
  return Object.fromEntries(places.map(({id,count,capacity})=>[id,{count,capacity,paused:false,manual:false}]))
}
export function advance(data,rand=Math.random){
  return Object.fromEntries(Object.entries(data).map(([id,s])=>[id,s.manual ? s : {...s,count:Math.max(lookup[id].count-14,Math.min(lookup[id].count+14,s.count+Math.floor(rand()*7)-3))}]))
}
export function change(data,id,input){
  if(!Object.hasOwn(data,id)||!input||typeof input!=='object')throw Error('无效的分区或数据')
  if(input.reset===true)return {...data,[id]:initial()[id]}
  const {count,paused}=input
  if(!Number.isSafeInteger(count)||count<0||count>99999||typeof paused!=='boolean')throw Error('请填写 0 至 99999 的整数人数及设施状态')
  return {...data,[id]:{...data[id],count,paused,manual:true}}
}
// Route nodes and shorelines are hand-drawn approximations.
export const nodes={
  gate:[379,65],n:[348,56],play:[267,87],west:[224,150],p:[306,149],farm:[366,189],j:[407,169],
  water:[475,204],work:[467,348],m:[429,410],d:[369,419],pet:[272,432],v:[199,461],
  south:[279,536],s:[327,526],k:[303,333],cabin:[241,318],c:[262,252],u:[153,415]
}
export const ways=[
 ['gate','n'],['n','play',[329,26],[295,32],[279,56]],['play','west',[263,118],[262,145]],
 ['play','p',[268,109],[282,137]],['p','c'],['c','cabin',[260,280],[258,302]],['cabin','u'],
 ['gate','j',[379,97]],['j','farm'],['j','water',[429,182]],['water','work',[463,263],[474,307],[476,331]],
 ['work','m',[455,365],[451,390],[435,406]],['m','d'],['d','pet',[319,421]],['pet','v',[249,442],[222,467]],['d','s',[365,474],[345,515]],
 ['s','south'],['v','south',[199,508],[238,531]],['d','k'],['k','cabin',[273,335]]
]
export const bridges=['pc','jfarm','md','dk','cabinu']
const edges=ways.map(([a,b,...via])=>{
  const pts=[nodes[a],...via,nodes[b]]
  const length=pts.slice(1).reduce((sum,[x,z],i)=>sum+Math.hypot(x-pts[i][0],z-pts[i][1]),0)
  return {a,b,length}
})
export function path(start,end){
  if(!Object.hasOwn(nodes,start)||!Object.hasOwn(nodes,end))throw Error('未知路线节点')
  const open=new Set(Object.keys(nodes)),cost={[start]:0},prev={}
  while(open.size){
    let u=[...open].sort((a,b)=>(cost[a]??Infinity)-(cost[b]??Infinity))[0]
    open.delete(u)
    if(u===end)break
    for(const {a,b,length} of edges){
      if(u!==a&&u!==b)continue
      const v=u===a?b:a,ds=cost[u]+length
      if(ds<(cost[v]??Infinity)){cost[v]=ds;prev[v]=u}
    }
  }
  let r=[end]
  while(r[0]!==start){if(!prev[r[0]])throw Error('步道未连通');r.unshift(prev[r[0]])}
  return r
}
