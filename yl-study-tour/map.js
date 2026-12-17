/* Original offline illustrated park. The path overlay uses the planner's own graph. */
(function(){
'use strict'
const {nodes,roads,routes}=TourCore
const shape=(d,fill,more='')=>'<path d="'+d+'" fill="'+fill+'" '+more+'/>'
const line=(d,stroke,w=2,more='')=>shape(d,'none','stroke="'+stroke+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" '+more)
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const circle=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const oval=(x,y,rx,ry,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+c+'"/>'
const group=(x,y,s,art)=>'<g transform="translate('+x+','+y+') scale('+s+')">'+art+'</g>'
const use=(id,x,y,s=1)=>group(x,y,s,'<use href="#'+id+'"/>')
const symbol=(id,art)=>'<g id="'+id+'">'+art+'</g>'
const colors=['#f07a53','#fbb745','#26a7b2','#f39f8c']
const ink='#735339',leaf='#70b766',pale='#f9ffec',deep='#438a54',water='#83d4dc'
const tree=(bright,middle,dark)=>oval(3,0,15,5,'#508d4738')+
  line('M0 -19L0 0M0 -7L-6 -14','#876637',3)+
  oval(0,-21,13,16,dark)+oval(-4,-23,10,13,middle)+oval(-4,-28,8,8,bright)+oval(-7,-28,3,2,'#ffffcf77')
const pine=oval(4,0,13,4,'#558b4640')+line('M0 0V-16',ink,3)+shape('M0 -44L-13 -8Q-2 -4 13 -8Z',deep)+shape('M0 -44L-13 -8L0 -11Z','#7abb67')+shape('M0 -44L-11 -20Q0 -16 10 -20Z','#4c9e62')+shape('M0 -44L-11 -20L0 -21Z','#a4cf61')
function fence(n) {
  return line('M0 -3H'+(n*12)+'M0 -10H'+(n*12),'#c29b62',4)+
    line('M0 -4H'+(n*12)+'M0 -11H'+(n*12),'#fff0c5',3)+
    repeat(n+1,i=>group(i*12,0,1,shape('M-2 0V-14L0 -17L3 -14V0Z','#b78a4f')+shape('M-2 0V-14L0 -17L2 -14V0Z','#fff9da')))
}
function roof(w) {
  return shape('M-'+(w/2-12)+' -53H'+(w/2-12)+'Q'+(w/2-11)+' -40 '+w/2+' -36Q0 -31 -'+w/2+' -36Q-'+(w/2-11)+' -40 -'+(w/2-12)+' -53Z','#3f5964')+
    line('M-'+(w/2-11)+' -54H'+(w/2-11),'#617d85',4)+
    repeat(11,i=>line('M'+(i-5)*(w-27)/10+' -52L'+(i-5)*(w-9)/10+' -37','#789296',1.4))+
    line('M-'+w/2+' -37Q0 -32 '+w/2+' -37','#2d484e',3)
}
const lattice=shape('M-6 -28H6V-13H-6Z','#875538')+shape('M-4 -26H4V-16H-4Z','#ffdb88')+line('M0 -26V-15M-4 -21H4',ink,1.5)
const house=shape('M-42 -36H42V-3H-42Z','#fff9e6')+shape('M-42 -36H42V-30H-42Z','#e4dbc5')+
  line('M-43 -3H43','#868678',5)+roof(99)+group(-27,0,1,lattice)+group(27,0,1,lattice)+
  shape('M-14 -3V-32H14V-3Z','#844c31')+line('M0 -29V-4M-9 -26V-6M10 -26V-6','#bd7845')+
  group(0,4,.78,roof(59))+shape('M-10 -27H10V-20H-10Z','#5d3926')+line('M-7 -23H7','#fce4a4')+
  [-17,17].map(x=>line('M'+x+' -24v11','#b14728')+oval(x,-17,4,5,'#ef7745')).join('')
const craft=oval(0,-1,90,13,'#55894540')+group(-36,-11,.92,house)+group(46,-8,.84,house)+group(3,4,1.1,house)+
  group(-67,-2,1,'<circle cy="-16" r="17" fill="none" stroke="#915936" stroke-width="4"/>'+
    repeat(10,i=>line('M0 -16V-34','#a56b36',2,'transform="rotate('+i*36+' 0 -16)"'))+circle(0,-16,4,'#71492f'))
const farm=oval(-9,0,111,13,'#7ca64845')+
  shape('M-110 -20Q-17 -88 99 -51L105 -10Q-5 21 -110 -6Z','#fcdf67')+
  repeat(7,i=>line('M'+(-100+i*28)+' -9q16 -19 40 -38','#cfad34',3))+
  line('M-111 -6Q-27 19 107 -10','#8eb540',4)+
  group(53,-2,.9,shape('M-31 0V-33L-9 -48H31V0Z','#ffeece')+shape('M-23 -51H23L41 -29H-6Z','#e78144')+
  shape('M-34 -30L-22 -49L-7 -30V0H-34Z','#fad187')+line('M-37 -29L-22 -52L-6 -29H39','#aa5836',4)+group(-19,7,.9,lattice)+group(9,6,.96,lattice))+
  shape('M-45 -1L-35 -67H-13L-4 -1Z','#fff7da')+shape('M-23 -66L-13 -67L-4 -1H-17Z','#edd3a6')+
  shape('M-44 -60L-24 -83L-3 -60Z','#d65d2f')+line('M-43 -59H-3','#a7512f',4)+
  shape('M-31 -2V-18Q-25 -25 -19 -18V-2Z',ink)+
  group(-24,-56,1,repeat(4,i=>'<g transform="rotate('+(i*90+32)+')">'+shape('M-1 -9V-44H10L6 -10Z','#fffcda','stroke="#bf7c3e" stroke-width="2"')+line('M-1 0V-45','#976437',3)+line('M1 -19H7M0 -26H9M0 -33H9','#d8a871',1.5)+'</g>')+circle(0,0,6,'#834529')+circle(-1,-1,3,'#ffc851'))+
  group(15,1,1,fence(6))
const play=oval(0,0,67,9,'#76a04a45')+
  line('M-26 0L0 -47L26 0M-24 -4H26','#597e8a',5)+
  '<circle cy="-46" r="40" fill="#fcf5ce77" stroke="#db694e" stroke-width="4"/>'+
  repeat(12,i=>line('M0 -46V-85','#fff8de',2.7,'transform="rotate('+i*30+' 0 -46)"'))+
  repeat(12,i=>group(40*Math.sin(i*Math.PI/6),-46-40*Math.cos(i*Math.PI/6),1,
    shape('M-6 -4Q0 -11 6 -4V4Q0 9 -6 4Z',colors[i%4])+shape('M-4 -3H4V1H-4Z','#fff5d4')))+
  circle(0,-46,10,'#f59b46')+circle(0,-46,6,'#fff3b4')+
  [-59,59].map(x=>group(x,0,.8,shape('M-16 0V-20H16V0Z','#fff3ce')+shape('M-24 -19L0 -45L24 -19Z','#e87950')+shape('M-8 -19L0 -45L8 -19Z','#ffdf8a')+line('M0 -42V-59',ink)+shape('M0 -58L16 -53L0 -48Z','#e6614a'))).join('')
const sheep=oval(1,0,15,3,'#60854055')+line('M-6 -9V-1M7 -8V-1','#6f543e',3)+
  oval(0,-11,13,9,'#fffdf1')+circle(-6,-14,7,'#fffdf1')+circle(3,-15,7,'#fffdf1')+
  oval(11,-12,7,8,'#74503d')+oval(6,-16,4,3,ink)+oval(17,-16,4,3,ink)+circle(13,-14,1.2,'#fff')+oval(11,-19,5,3,'#fff')
const pet=oval(0,-2,99,14,'#87b84d70')+group(-90,-13,1,fence(13))+
  shape('M-52 -8V-54L-25 -76L6 -57H35V-8Z','#df7047')+shape('M3 -52H37V-8H3Z','#b64630')+
  line('M-52 -53V-9H36V-53M4 -54V-9','#fff4d4',4)+
  shape('M-25 -80H19L39 -61L46 -43H5L-5 -60Z','#566e71')+line('M-61 -44L-51 -63L-25 -80L-5 -61L5 -43H46','#faf4db',5)+
  shape('M-40 -9V-39H-10V-9Z','#b54b30','stroke="#fffce3" stroke-width="3"')+
  line('M-39 -38L-10 -9M-10 -38L-40 -9','#fff8d9',2.5)+circle(-25,-55,7,'#fff7d9')+circle(-25,-55,4,'#7f4732')+
  group(40,-4,1.2,sheep)+group(71,3,.91,sheep)+group(-55,0,.96,sheep)+group(-95,5,.7,fence(5))
const chalet=shape('M-40 -44H36V-3H-40Z','#bb7341')+
  repeat(7,i=>line('M-39 '+(-5-i*5)+'H35','#e79c52',3))+
  shape('M-35 -45L-21 -68H18L43 -34H0Z','#a45028')+shape('M-21 -68L-44 -34H1Z','#dc8a45')+
  line('M-47 -33L-21 -70L6 -33H44','#753f27',5)+line('M-48 -36L-21 -73L6 -36H44','#ffd08a',2)+
  repeat(5,i=>line('M'+(-13+i*7)+' -64l20 25','#c26b38',3))+
  shape('M-30 -4V-30H-14V-4Z',ink)+circle(-17,-16,1.5,'#fff2ac')+group(7,2,1,lattice)+group(24,2,1,lattice)+
  line('M-48 -2H42','#64391f',5)+group(0,-2,.82,fence(4))+circle(-21,-46,5,'#ffebad')
const cabin=oval(3,0,90,12,'#44844449')+use('pine',-13,-12,1.9)+group(39,-13,.92,chalet)+group(-25,3,1.13,chalet)+use('pine',88,3,1.2)+use('tree',-86,2,.92)
const waves=(x,y)=>group(x,y,1,line('M-11 0q6 4 12 0q6 4 12 0','#dff8ec',2))
const slide=oval(0,-5,85,15,'#73d4e3')+line('M-38 -3V-53H-12V-6M-43 -39H-9','#52869a',4)+
  shape('M-53 -51L-25 -76L2 -51Z','#fd9046')+shape('M-33 -51L-25 -76L-16 -51Z','#fff5c5')+
  line('M-15 -45C72 -53 55 -25 3 -27S-15 0 37 -6','#fff2c1',17)+line('M-15 -45C72 -53 55 -25 3 -27S-15 0 37 -6','#269ed0',12)+line('M-15 -47C72 -55 55 -27 3 -29S-15 -2 37 -8','#68d0ef',6)+
  line('M-38 -41Q-45 -5 -69 -8','#f8b02b',11)+line('M-38 -43Q-45 -7 -69 -10','#fff39b',4)+waves(0,5)+waves(59,0)
const badges={craft,farm,play,pet,cabin,water:slide}
let seed=777
const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647}
const defs='<defs>'+
  symbol('tree',tree('#cce675','#93ca54','#65ab49'))+symbol('lime',tree('#e8ed85','#b5d959','#84b54b'))+symbol('elm',tree('#94d28b','#60b47b','#489965'))+symbol('pine',pine)+
  symbol('bush',circle(-6,-5,6,'#79bb56')+circle(2,-8,8,'#98cb55')+circle(9,-4,5,'#75b953')+circle(0,-10,2,'#fcf1a2'))+
  symbol('grass',line('M0 0l-3 -3M0 0l1 -6M0 0l5 -3','#97c769',1.8))+
  Object.entries(badges).map(([id,art])=>symbol('art-'+id,art)).join('')+
  '<filter id="lift" x="-40%" y="-60%" width="180%" height="240%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#275930" flood-opacity=".22"/></filter>'+
  '</defs>'
const background=()=>{
  const river='M-45 322C65 297 10 464 302 409C439 383 400 234 494 247C580 260 524 203 624 200C724 197 606 6 721 -30'
  const pond='M415 281C402 231 496 196 566 206S694 253 641 295S458 364 415 281Z'
  const bend='M990 -49C865 66 1104 214 971 309Q906 366 899 481'
  const flora=(cx,cy,n,r=42)=>Array.from({length:n},()=>[Math.round(cx+(rand()-.5)*r*2),Math.round(cy+(rand()-.5)*r)])
    .sort((a,b)=>a[1]-b[1]).map(([x,y])=>use(['tree','tree','lime','pine','elm','bush'][Math.floor(rand()*6)],x,y,(.63+rand()*.67).toFixed(2))).join('')
  const fields=(x,y,deg,fill)=>'<g transform="translate('+x+' '+y+') rotate('+deg+')">'+shape('M0 0H133V86H0Z',fill)+repeat(8,i=>line('M2 '+(i*11+4)+'H131','#fff8b866',4))+'</g>'
  let b=shape('M-5 -5H1010V432H-5Z','#dcefc0')+
    shape('M0 0H340L333 111Q77 171 101 425H0Z','#c1e4a5')+
    shape('M1000 0H820Q873 135 761 180T703 425H1000Z','#cbe8a4')+
    shape('M150 254Q284 201 365 295T700 385V430H115Z','#cde8aa')+
    fields(-14,31,-19,'#bddf72')+fields(17,118,-19,'#efd66b')+fields(276,-25,15,'#b4da65')+fields(805,-53,18,'#f5dd77')+fields(865,47,18,'#bad96a')+fields(196,381,-11,'#f4dd80')+fields(724,397,-16,'#a8d869')+
    repeat(295,()=>use('grass',Math.floor(rand()*1000),Math.floor(rand()*420),(.6+rand()*.7).toFixed(2)))+
    repeat(95,()=>{const x=rand()*1000,y=rand()*420;return circle(x,y,2,pale)+circle(x-4,y-2,1.8,'#ffcf54')})+
    [river,bend].map((p,i)=>line(p,'#a6cf85',i?75:54)+line(p,'#eff0b8',i?65:45)+line(p,water,i?58:38)).join('')+
    shape(pond,water,'stroke="#f6edb4" stroke-width="5"')+
    [[490,252],[519,308],[435,265],[603,231],[621,286],[595,319],[665,51],[654,112],[472,223],[663,158],[434,317],[37,327],[942,341],[958,85],[176,405],[362,385],[978,286],[699,11]].map(p=>waves(...p)).join('')+
    line('M-10 236Q43 180 137 199M51 -30C52 105 220 73 274 144M511 113Q431 61 398 -10M748 146Q961 131 946 -5M878 229Q986 204 1020 255M844 295Q872 363 858 430M395 357L365 440M158 296L-15 257M573 365Q633 381 643 441','#fff3cd',13)
  const roadsD=roads.map(([a,,,d])=>'M'+nodes[a]+' '+d).join(' ')
  b+=line(roadsD,'#ebd7a1',22)+line(roadsD,'#fff4d6',18)
  function bridge(x,y,deg,len) {
    return '<g transform="translate('+x+' '+y+') rotate('+deg+')">'+
      line('M-'+len+' 2H'+len,'#9f7448',27)+line('M-'+len+' 0H'+len,'#ecc288',23)+
      repeat(Math.floor(len/3),i=>line('M'+(-len+i*6)+' -11v22','#c08e5f',1))+
      [-13,13].map(y=>line('M-'+len+' '+y+'H'+len,'#996338',3)+repeat(5,i=>circle(-len+i*len/2,y,2.8,'#b57c45'))).join('')+'</g>'
  }
  b+=bridge(656,136,-2,28)+bridge(481,269,19,47)+bridge(573,323,80,18)+bridge(368,419,-74,27)+bridge(973,217,8,30)
  b += [[9,20,15],[45,90,8],[18,183,12],[105,135,8],[58,243,15],[10,365,8],[119,398,12],[227,371,6],[355,65,7],[440,22,8],[585,21,8],[595,89,6],[738,32,8],[859,93,8],[914,139,8],[971,189,6],[988,367,14],[883,406,7],[798,390,5],[731,320,6],[648,413,6],[484,411,8],[261,222,7],[307,265,4],[372,166,5],[434,201,6],[700,196,4],[669,324,4],[49,318,5],[269,317,6],[338,352,3]].map(a=>flora(...a)).join('')
  b+=group(452,285,.7,shape('M-17 -2H17L10 5H-10Z','#bf7546')+shape('M-12 -6L1 -29V-6Z','#fffce7')+shape('M5 -21L13 -6H5Z','#ff994e'))
  for(const [id,scale] of Object.entries({craft:1.08,farm:1.07,play:.94,pet:1.06,cabin:1.08,water:.96})){
    const [x,y]=nodes[id]
    b+=use('art-'+id,x,y-19,scale)
  }
  return b
}
const base=background()
const path=idx=>'M'+nodes[roads[idx][0]]+' '+roads[idx][3]
function scene(data,plan,index,print=false) {
  const group=plan.ok&&plan.groups[index]
  const order=group?group.visits.map(v=>v.id):[]
  const trail=['gate',...order,'gate']
  const edges=new Map()
  trail.slice(1).forEach((to,i)=>routes[trail[i]][to].edges.forEach(e=>edges.set(e.idx,(edges.get(e.idx)||0)|(e.reverse?2:1))))
  const d=[...edges.keys()].map(path).join(' ')
  const route=line(d,'#ffffff',9)+line(d,'#007d67',5,'stroke-dasharray="10 9"')
  const arrows=[...edges].map(([idx,direction])=>{
    const [a,b,length,curve]=roads[idx]
    if(length<95)return ''
    const pts=[...nodes[a],...curve.slice(1).split(' ').map(Number)]
    const mid=(x,y)=>x.map((v,i)=>(v+y[i])/2)
    let arr=[]
    for(let i=0;i<pts.length;i+=2)arr.push(pts.slice(i,i+2))
    while(arr.length>2)arr=arr.slice(1).map((p,i)=>mid(arr[i],p))
    const [x,y]=mid(arr[0],arr[1])
    const angle=Math.atan2(arr[1][1]-arr[0][1],arr[1][0]-arr[0][0])*180/Math.PI+(direction===2?180:0)
    return '<g transform="translate('+x+' '+y+') rotate('+angle+')">'+shape(direction===3?'M3 -8L18 0L3 8L6 0Z M-3 -8L-18 0L-3 8L-6 0Z':'M-7 -8L9 0L-7 8L-4 0Z','#00765f','stroke="white" stroke-width="1.8" stroke-linejoin="round"')+'</g>'
  }).join('')
  const labels=data.sites.map(s=>{
    const [x,y]=nodes[s.id], index=order.indexOf(s.id), active=index>=0
    const fs=active?17:15, w=s.name.length*fs+(active?54:26), h=active?38:30
    const attrs=print?'':'role="button" tabindex="0" class="map-site" aria-label="查看'+s.name+'" data-site="'+s.id+'"'
    return '<g '+attrs+' transform="translate('+x+' '+y+')"><g><rect x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" rx="'+h/2+'" fill="white" filter="url(#lift)"/>'+
      (active?circle(-w/2+19,0,15,'#087e66')+'<text x="'+(-w/2+19)+'" y="6" font-size="18" fill="white">'+(index+1)+'</text>':'')+
      '<text x="'+(active?12:0)+'" y="'+(active?6:5)+'" font-size="'+fs+'" fill="'+(active?'#183e32':'#536661')+'">'+s.name+'</text></g></g>'
  }).join('')
  return '<svg class="park" viewBox="0 0 1000 420" role="group" aria-label="六区路线示意图">'+defs+base+route+arrows+
    '<g text-anchor="middle" font-weight="650">'+labels+'<g transform="translate(395 357)"><rect x="-47" y="-17" width="94" height="34" rx="17" fill="#244b3f" stroke="white" stroke-width="2"/>'+line('M-30 -8V9','#fff',2)+shape('M-28 -8Q-21 -11 -15 -7V2Q-20 -2 -28 1Z','#ffce68')+'<text x="9" y="5.5" font-size="15" fill="white">出入口</text></g></g></svg>'
}
const thumbnail=id=>'<svg viewBox="-110 -104 220 122" aria-hidden="true"><use href="#art-'+id+'" y="-5"/></svg>'
window.TourMap={scene,thumbnail}
})()
