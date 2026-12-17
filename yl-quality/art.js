/* 自绘批次流转图与商品小图。 */
(function(){
const paths={
leaf:'M20.5 3C4 4 2 9 5 17c8 5 16 0 15.5-14ZM3 21l12-12',
ticket:'M6 4h12a2 2 0 0 1 2 2v14H4V6a2 2 0 0 1 2-2ZM8 4V2m8 2V2M8 10h8m-8 5h5',
trace:'M5 3h10l4 4v5m-9 9H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm9 0v6h5M7 9h3m-3 4h2m10.5 6.5L22 22m-1-5a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
shield:'m12 2 8.5 3v6c0 5-3.5 9-8.5 11-5-2-8.5-6-8.5-11V5ZM8 12l3 3 5-6',
vendor:'M2 21h20M4 21V4l9-2v19m0-12 7 2v10M8 7h1m-1 4h1m-1 4h1m8 0h.2',
archive:'M2 5h20v4H2zM4 9v12h16V9M10 13h4',
settings:'M4 6h7m4 0h5M4 12h2m4 0h10M4 18h10m4 0h2M15 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM18 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
plus:'M5 12h14m-7-7v14',search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5',
calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
arrow:'M9 5l7 7-7 7',right:'M3 12h17m-6-6 6 6-6 6',
back:'M20 12H4m6-6-6 6 6 6',check:'M5 12l4.5 4.5L19 7',
clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
x:'M6 6l12 12M6 18 18 6',
user:'M5 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
box:'m3 7 9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10M7.5 4.5l9 5',
qr:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M7 8v8m3-8v8m4-8v8m3-8v8',
chat:'M4 4h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-5 4v-4H3V5a1 1 0 0 1 1-1Zm3 5h10m-10 4h6',
edit:'m15 5 4 4M4 20l5-1L21 7l-4-4L5 15Zm9 0h8',
warn:'M12 3 2 20h20L12 3Zm0 6v5m0 3v.1',
info:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM12 11v5m0-9v.2',
reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
spark:'M10 4q0 9 8 9-8 0-8 9 0-9-8-9 8 0 8-9Zm9-2v6m-3-3h6',
filter:'M3 5h18l-7 8v6l-4 2v-8Z',list:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
swap:'M4 7h16l-4-4m4 14H4l4 4',
pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
}
function icon(key,size=18){return '<svg aria-hidden="true" class="icon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>'}
const logo='<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#008566"/><path fill="#b1f373" d="M8 9c9 0 13 4 13 12C13 21 9 18 8 9"/><path fill="white" d="M32 8c-8 1-11 6-11 15l-8-3c4 4 5 8 6 13h4c0-12 10-12 9-25Z"/></svg>'
const vegs={
  veg:'<g transform="rotate(34 28 29)"><path d="M25 34Q3 34 9 23Q4 13 15 13Q18 6 25 15Q23 4 33 6Q43 5 42 16Q53 18 47 26Q48 34 33 35" fill="#258244"/><path d="M17 25Q11 18 22 17Q24 9 30 14Q39 10 38 21Q48 23 37 31L26 39" fill="#74b637"/><path d="M24 46Q15 43 17 35L14 23Q21 34 26 34L29 19L33 34L43 24Q38 33 38 38Q37 47 24 46" fill="#d5ec92"/><path d="M19 26Q8 15 8 26Q3 32 17 34L28 42Q27 26 19 26" fill="#58a72b"/><path d="M27 48Q18 43 15 30L25 38L31 26L30 41L40 34Q35 51 27 48" fill="#f3ffcc"/><path d="M23 44q6 2 10-1" stroke="#abc866" stroke-width="2" fill="none"/></g>',
  tom:'<circle cx="35" cy="25" r="15" fill="#d43924"/><circle cx="22" cy="33" r="15" fill="#fa5638"/><path fill="#4a8b31" d="M32 13l-6-6 9 4 7-3-3 5 6 4-10-1-4 5v-5l-8 1ZM20 22l-6-7 8 4 6-4-2 6 6 4-9-1-5 5 1-6-8-1Z"/><ellipse cx="15" cy="30" rx="4" ry="2" transform="rotate(-45 15 30)" fill="#ff9d78"/>',
  egg:'<ellipse cx="28" cy="44" rx="22" ry="4" fill="#edd6bd"/><path d="M31 27C28 10 40 4 45 13C56 30 41 41 31 27" fill="#c98246"/><path d="M11 40C-1 28 15 8 21 13C35 24 28 49 11 40" fill="#e7ac70"/><path d="M22 40C19 31 33 17 40 24C57 41 29 55 22 40" fill="#f4c68b"/><path d="M12 23l4-5m12 16 4-4" stroke="#ffe3c2" stroke-width="3" stroke-linecap="round"/>',
  sauce:'<rect x="13" y="13" width="30" height="35" rx="7" fill="#aa622d"/><rect x="14" y="7" width="28" height="9" rx="3" fill="#365c46"/><path d="M14 23h28v17H14Z" fill="#ffe4ae"/><path d="M19 21v-3m0 26V25" stroke="#fff" opacity=".45" stroke-width="3"/><path fill="#ad6731" d="M25 33q-4-6 4-6 2 5-4 6m5 3q-3-5 4-6 2 5-4 6"/>',
  berry:'<g transform="rotate(25 28 28)"><path d="M11 27Q6 12 28 13Q51 12 45 29Q35 52 28 50Q21 50 11 27" fill="#ed4550"/><path d="M26 13Q8 7 17 15L9 19L23 18L26 24L30 17L41 20L37 14L43 10L31 12L29 5Z" fill="#368c46"/><path stroke="#ffd699" stroke-linecap="round" stroke-width="2" d="M16 24v2m7 2v2m11-6v2m-6 9v2m8-5v1m-14 3v1m7 5v1"/></g>'
}
function food(sku){return '<svg class="food '+sku+'" aria-hidden="true" viewBox="0 0 56 56">'+vegs[sku]+'</svg>'}
const scenes=[
`<circle fill="#ffca5d" cx="79" cy="20" r="10"/><path fill="#b1dfb6" d="M7 60Q20 33 39 52Q66 30 94 58L50 78Z"/>
<path d="M6 59 41 44l52 16-37 21z" fill="#89c358"/><path fill="#4aa868" d="m6 59 50 16 37-15v5L56 82 6 64"/>
<path d="M17 44h32v18H17Z" fill="#fff5d5"/><path d="m45 40 12-11 13 14v15L45 63" fill="#f6d093"/><path d="M13 44 26 27h33L46 45Z" fill="#159579"/><path d="M46 44 58 28l15 15" stroke="#086852" fill="none" stroke-width="4"/>
<path d="M53 60V47h10v12M21 49h7v7h-7m12-7h7v7h-7" fill="#538278"/>
<path stroke="#baf078" stroke-width="3" d="M21 62 51 73M35 61l29 10m-15-9 23 6"/>
<path d="M81 60V40M12 59V43" stroke="#785331" stroke-width="3"/><path d="M73 47q9-39 17 0 0 11-17 0M5 47q7-33 14 0 0 9-14 0" fill="#399762"/>`,
`<path fill="#197768" d="M24 71h55v6H24z"/><path fill="#37aa90" d="m24 71 9-9h36l10 9"/><path d="M42 27c45-7 40 44 2 39" stroke="#248c7c" stroke-width="11" fill="none"/><path d="M43 24c42-7 40 39 7 40" stroke="#73d4ad" stroke-width="4" fill="none"/>
<g transform="rotate(34 40 29)"><path d="M34 9h12v9H34M34 39h12v10H34" fill="#285960"/><rect fill="#159577" x="29" y="16" width="22" height="26" rx="3"/><path fill="#6adcb2" d="M29 18h7v22h-7"/><rect fill="#274851" x="31" y="5" width="18" height="6" rx="1"/></g>
<rect fill="#2f6868" x="15" y="51" width="39" height="5" rx="2"/><path fill="#70c9b5" d="M22 48h21v3H22"/><circle fill="#255458" cx="66" cy="48" r="9"/><circle fill="#c3efe2" cx="66" cy="48" r="5"/><path d="m80 30 4-11m-1 15 9-4" stroke="#f5bc4e" stroke-width="3" stroke-linecap="round"/>`,
`<path stroke="#27645b" stroke-width="5" d="M17 57v17m65-17v17"/><rect x="5" y="48" width="90" height="18" rx="8" fill="#367572"/><rect x="7" y="47" width="86" height="15" rx="7" fill="#7ac5af"/><path stroke="#e1f7ef" stroke-width="8" stroke-linecap="round" stroke-dasharray=".1 14" d="M15 55h71"/>
<path fill="#e59641" d="M17 22h33v25H17zM59 29h26v18H59z"/><path fill="#fec36b" d="M17 22h23v25H17zM59 29h19v18H59z"/><path fill="#ffe2ac" d="M17 22l11-8h24l-12 8M59 29l8-7h19l-8 7"/><path fill="#ad6b35" opacity=".55" d="M26 22h5v10h-5M66 29h5v8h-5"/><path stroke="white" stroke-width="3" d="M21 41h10m32 1h7"/><path d="M40 22 52 14v25l-12 8M78 29l8-7v18l-8 7" fill="#df8f3e"/>`,
`<path d="M11 35 42 17l43 17v32L50 76 11 62Z" fill="#87b9ac"/><path d="M10 36 35 19l27 16v37H10" fill="#fffefa"/><path d="M62 36 91 31v33l-29 8" fill="#a0d4c4"/><path d="m5 35 29-21 33 20  -4 6-28-17L8 41" fill="#0b765f"/><path d="m34 14 29-5 33 19-29 6" fill="#31af8e"/><path d="m67 34 29-6-1 6-32 6" fill="#1a8872"/>
<path fill="#267066" d="M19 43h34v29H19"/><path fill="#68bcac" d="M21 45h30v14H21"/><path stroke="#cff8ec" d="M21 48h30m-30 4h30m-30 4h30"/>
<path d="M25 63h12v9H25m14-13h10v13H39" fill="#efa342"/><path fill="#4f9284" d="M68 44l6-1v10l-6 1m10-12 6-1v10l-6 1"/><circle cx="35" cy="34" r="5" fill="#53b5a2"/>`,
`<path fill="#bed9d8" d="M8 24h54v42H8z"/><path fill="#fdffff" d="M6 23h53v35H6z"/><path d="m6 23 12-6h51l-10 6" fill="#daecea"/><path d="m59 23 10-6v39l-10 5" fill="#91bbb6"/><path fill="#228774" d="M4 55h62v8H4z"/>
<path d="M60 34h19l13 15v17H60z" fill="#1ba481"/><path d="M79 34h5l12 15v14l-4 3V49" fill="#117761"/><path d="M66 38h12l9 12H66" fill="#224956"/><path d="M68 39h8l8 9H68" fill="#a4e4e5"/><path stroke="#3c5755" stroke-width="5" d="M7 66h87"/><path fill="#ffcf58" d="M86 57h7v5h-7"/>
<g fill="#263d44"><circle cx="23" cy="66" r="10"/><circle cx="76" cy="66" r="10"/></g><g fill="#a9c2c1"><circle cx="23" cy="66" r="5"/><circle cx="76" cy="66" r="5"/></g>
<path d="M33 30v18m-8-14 16 10m0-10L25 44m5-12 3 3 3-3m-6 14 3-3 3 3m-11-8 4-1-1-4m13 7-4 1 1 4m-13-5 4 1-1 4m13-7-4-1 1-4" fill="none" stroke="#27ad96" stroke-width="2" stroke-linecap="round"/>`]
function scene(i){return '<svg class="scene" aria-hidden="true" viewBox="0 0 100 86"><ellipse cx="50" cy="75" rx="43" ry="6" fill="#26725e" opacity=".11"/>'+scenes[i]+'</svg>'}
// 田垄、温室与带批签的周转筐。筐内图形来自当前工单的商品。
function harvest(sku){
  const leaf=(x,y,angle,scale,color)=>'<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+scale+')">'+
    '<path d="M0 0C-7-14-25-19-20-33Q-26-45-13-50C-14-67 12-69 15-53Q29-45 20-30C25-18 6-15 0 0" fill="'+color+'"/>'+
    '<path d="M0 6Q-4-21 1-52M-1-26l-13-12m13 5 14-10M-1-18l10-7" fill="none" stroke="#e7ffad" stroke-width="1.6" opacity=".78" stroke-linecap="round"/>'+
    '<path d="M-6 6Q-3-15-14-26Q-5-21-2-16L0-32 2-17 12-25Q4-14 7 6" fill="#e1f69d"/></g>'
  const contents=sku==='veg'?
    [[315,79,-45,.94,'#39a776'],[341,75,-14,.96,'#6dbe52'],[377,76,12,1,'#239360'],[404,71,42,.9,'#93cd59'],
     [341,83,24,.86,'#9bd95f'],[388,82,-20,.88,'#54b857'],[315,87,-11,.74,'#b1dd59'],[357,90,-26,.67,'#379956'],[386,90,31,.72,'#83cb4c']].map(x=>leaf(...x)).join(''):
    [[277,23,-12],[321,9,3],[369,18,14],[307,31,-4],[345,33,5]].map(([x,y,a])=>'<g transform="translate('+x+' '+y+') rotate('+a+' 32 32) scale(1.26)">'+vegs[sku]+'</g>').join('')
  return `<svg class="harvest" viewBox="0 0 500 150" aria-hidden="true" fill="none">
    <defs>
      <linearGradient id="sky"><stop stop-color="#0d493f"/><stop offset=".56" stop-color="#529686"/><stop offset="1" stop-color="#abd6ab"/></linearGradient>
      <linearGradient id="fade"><stop stop-color="#0d493f"/><stop offset=".55" stop-color="#0d493f" stop-opacity="0"/></linearGradient>
      <linearGradient id="timber" x2=".15" y2="1"><stop stop-color="#ffd798"/><stop offset="1" stop-color="#ea9750"/></linearGradient>
    </defs>
    <path d="M0 0h500v150H0z" fill="url(#sky)"/>
    <circle cx="218" cy="48" r="41" fill="#ffedac" opacity=".14"/><circle cx="218" cy="48" r="29" fill="#ffe59a"/>
    <path d="M63 57h70q6-10 18-8 12-23 33-4 10-2 16 8h57M368 29h66q5-7 17-6 8-15 25-4 10-3 16 7h8" fill="#e6f4d3" opacity=".55"/>
    <path d="M205 29l6 2 5-4m14-11 4 2 4-3m-61 17 4 1 4-3" stroke="#205f51" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M0 92Q77 73 126 79C214 90 217 21 314 67Q411 92 500 41V150H0" fill="#478673"/>
    <path d="M0 83Q85 50 219 83T500 67V150H0Z" fill="#277362"/>
    <path d="M0 99Q184 63 310 90Q388 95 500 75V150H0Z" fill="#87b45d"/>
    <path d="M20 133Q120 90 264 86Q141 94 65 150H0M98 150Q163 99 269 88Q174 106 134 150M162 150Q211 101 276 91Q227 108 209 150M389 102l111 37v11h-17M400 96l100 18v10M423 90l77 6v8" fill="#377f55"/>
    <g fill="#c3e7c3" stroke="#bce6d5" stroke-width="1.5"><path d="M97 85V72q12-29 25 0v13zM124 85V72q12-29 25 0v13z"/><path fill="#76b2a2" d="M124 85V72Q112 43 97 72l32-11q17-4 20 11v13zM149 85V72q-13-29-25 0l34-12q13-2 18 10v14z"/></g>
    <path d="M462 81q-11-17 0-42 11 30 0 42m16-3q-9-14 0-31 8 18 0 31M186 84q-9-18 0-34 9 25 0 34" fill="#195b49"/>
    <path d="M0 0h500v150H0z" fill="url(#fade)"/>
    <ellipse cx="351" cy="137" rx="121" ry="10" fill="#0c4039" opacity=".49"/>
    <path d="M270 72l57-16 115 6-16 51-143 4z" fill="#925329"/>
    ${contents}
    <path d="M274 73l129 6-7 60-116-7z" fill="#994f25"/>
    <path d="M403 79l39-16-7 59-39 17z" fill="#b36430"/>
    <path d="M405 84l37-15m-40 35 37-16m-40 35 38-16" stroke="#e69446" stroke-width="13"/>
    <path d="M269 70l136 6-1 19-132-6zm5 22 129 6-2 17-125-6zm3 21 124 6-2 20-120-7" fill="url(#timber)"/>
    <path d="M269 70l136 6 39-16m-170 32 129 6m-126 15 124 6" stroke="#ffecb8" stroke-width="2.6"/>
    <path d="M284 72l6 61m101-56-5 60" stroke="#ffd38a" stroke-width="11"/>
    <path d="M284 79l.1 1m5 44 .1 1m101-40 .1 1m-4 43 .1 1" stroke="#94532b" stroke-linecap="round" stroke-width="3"/>
    <rect x="321" y="83" width="39" height="7" rx="3.5" fill="#98552b"/>
    <g transform="translate(311 93) rotate(4)"><rect width="57" height="34" rx="3" fill="#fff8da"/>
      <path d="M6 7h20m-20 4h12M6 28h39" stroke="#84a78d" stroke-width="2"/>
      <path d="M7 16v9m4-9v9m7-9v9m6-9v9m3-9v9m6-9v9m9-9v9m4-9v9" stroke="#14493c" stroke-width="1.6"/>
      <path d="M14 16v9m15-9v9m9-9v9m12-9v9" stroke="#14493c" stroke-width="3"/>
      <path d="M40 10q-2-8 11-6-4 9-11 6" fill="#2b9158"/>
    </g></svg>`
}
window.Art={icon,logo,food,scene,harvest}
})()
