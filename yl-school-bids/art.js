(function(root){
const icons={
 quote:'M5 3h14a1 1 0 0 1 1 1v17l-4-2-4 2-4-2-4 2V4a1 1 0 0 1 1-1ZM9 7l3 3 3-3M9 11h6m-6 3h6m-3-4v6',
 clients:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M9 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8Zm7 0a4 4 0 0 1 0 8m2 4a5 5 0 0 1 4 5v1',
 bids:'M3 5q0-1 1-1h5l3 3h8q1 0 1 1v11q0 1-1 1H4q-1 0-1-1ZM3 10h18',
 reset:'M3 10a9 9 0 1 1 1.7 8M3 4v6h6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.83q-1 .4-1 2.17M12 17h.01',
 calendar:'M4 5h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V6q0-1 1-1M7 3v4m10-4v4M3 10h18',
 down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',
 upload:'M12 15V3m-5 5 5-5 5 5M4 14v5q0 1 1 1h14q1 0 1-1v-5',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
 school:'M3 21h18M7 21V7l5-4 5 4v14M3 21V10l4-1m14 12V10l-4-1M10 21v-6h4v6M12 8v2m-1-1h2',
 edit:'m4 16-1 5 5-1L21 7q1-1-3-4-1-1-2 0ZM14 5l5 5',
 alert:'M10.5 4q1.5-2.5 3 0L22 19q1 2-1.5 2h-17Q1 21 2 19ZM12 10v4m0 3h.01',
 close:'m6 6 12 12M6 18 18 6',
 add:'M5 12h14M12 5v14',check:'m4 12 5 5L20 6',
 sort:'m8 9 4-5 4 5m-8 6 4 5 4-5',up:'m6 15 6-6 6 6',
 filter:'M3 5h18l-7 8v5l-4 2v-7Z',
 link:'m9 15 6-6M8 10 6 12a4.5 4.5 0 1 0 6 6l2-2m-4-8 2-2a4.5 4.5 0 1 1 6 6l-2 2',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 file:'M13 3H5v18h14V9Zm0 0v6h6M9 13h6m-6 4h6',
 spark:'M11 4q0 8 8 8-8 0-8 9 0-9-9-9 9 0 9-8ZM19 2v6m-3-3h6',
 chat:'M5 4h14q2 0 2 2v10q0 2-2 2H9l-5 3v-3q-1 0-1-2V6q0-2 2-2ZM7 9h10M7 13h6',
 copy:'M9 9h12v12H9ZM5 15H3V3h12v2',
 arrow:'M4 12h16m-6-6 6 6-6 6',
 list:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1'
}
root.icon=(key,size=18)=>'<svg class="ico" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>'
const p=(color,path)=>'<path fill="'+color+'" d="'+path+'"/>'
const oval=(x,y,w,h,fill,angle=0)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'" fill="'+fill+'" transform="rotate('+angle+' '+x+' '+y+')"/>'
const line=(color,path,w=1.5)=>'<path fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linecap="round" d="'+path+'"/>'
const shine=line('#ffddaf','M12 20q0-5 4-6',2.6)
const leaf=p('#3a8639','M21 11Q22 0 33 5Q30 11 21 11')
const meat=p('#f09a87','M4 18 14 10 36 9 33 28 24 35 4 32Z')+p('#ffd8b5','M4 22 26 24 36 14 36 19 26 29 4 27Z')+p('#d86658','M4 18 13 9 35 9 26 20Z')+line('#ffceb7','m11 15 7-4 11 1M7 30l14 1',2.4)
const greens=p('#448b26','M15 27Q-2 21 6 13Q3 2 16 8Q21-5 26 10Q38 6 34 15Q41 24 24 29Z')+p('#82b839','M16 28Q8 13 17 14Q25 6 27 17Q34 20 23 27Z')+p('#c9d96e','M15 35Q18 26 9 17Q17 21 19 25L20 11 23 23 31 16Q22 29 24 36Z')
const tomato=p('#e14326','M20 10C2 3-2 34 18 36S44 5 20 10')+oval(18,20,12,11,'#fb6030')+shine+p('#38742b','M17 10 10 7 18 8 20 3 22 8 30 7 24 11 29 15 21 12 16 16 16 12 10 12Z')
const egg=(x,y,rot,c)=>oval(x,y,8,10.8,c,rot)+oval(x-2,y-4,2.5,4,'#fff5d688',rot)
const rice=p('#d5a766','M11 4H30L27 11Q36 23 33 34Q26 38 7 35Q3 25 13 11Z')+p('#f1d594','M11 5 15 11Q4 23 9 34H26Q31 30 25 11L28 4Z')+p('#c04f29','M11 10H29V13H11ZM8 20H30V28H7Z')+line('#fff3cf','M18 21v6m-4-3h8m-6-2 5 4m-5 0 5-4',1.2)
const potato=oval(15,19,12,9,'#c58c43',-43)+oval(24,26,13,9,'#edbc65',-17)+oval(11,16,5,2.5,'#e9b767',-43)+p('#ac7335','M17 23h2v2h-2zm7 5h2v2h-2zm5-6h2v1h-2zM17 12h2v2h-2z')
const art={tomato,greens,meat,potato,rice,
  eggs:egg(20,15,-10,'#d89450')+egg(12,24,38,'#edb46f')+egg(28,24,24,'#ffda9c'),
  milk:p('#7bb9d9','M13 4h15l5 9v21H9V13Z')+p('#edf6ff','M10 13H26V34H10Z')+p('#346dad','M12 5H29V8H12ZM10 21Q18 17 26 22V34H10Z'),
  broccoli:p('#98bf57','M18 36 16 25 6 17 13 16 18 22 20 12 24 14 23 22 31 16 32 20 24 27 24 36Z')+[[11,16],[20,11],[30,16],[20,17],[8,14],[26,10],[14,10]].map(([x,y],i)=>oval(x,y,7,6,['#398034','#226e35','#59992c','#497f1f','#65a431'][i%5])).join(''),
  chicken:p('#eed3ab','m14 20-9 9q-6 1-2 6 4 4 7-2l10-8Z')+oval(24,17,14,11,'#df9560',-38)+oval(24,15,12,9,'#f3ba8c',-38)+line('#ffe1bb','M19 13q3-4 9-4',3),
  oil:p('#ebaf25','M15 4h11v7l5 5v17Q30 37 10 35V16l5-5Z')+p('#e35920','M14 3h13v6H14ZM10 20H31V29H10Z')+p('#ffefb6','M15 22H26V27H15Z')+line('#fff6ac','M14 18l3-4'),
  carrot:leaf+p('#ff8127','M20 9Q26 8 31 18L8 36Q4 37 5 33Z')+line('#b95713','m17 17 5 3m-9 2 3 2')+line('#42842f','m27 12 4-9m-1 10 8-2',4),
  cucumber:oval(19,20,6,20,'#29854b',43)+line('#77b842','M7 30 28 9',2),
  pepper:greens,eggplant:oval(18,23,10,15,'#703d91',38)+leaf,radish:oval(18,23,9,16,'#e6debe',38)+leaf,
  pumpkin:oval(20,22,17,13,'#da7827')+oval(20,22,12,13,'#ffac32')+leaf,
  corn:oval(20,19,10,16,'#ffbe2a',30)+p('#67a138','M10 37Q32 33 35 12ZM8 36Q16 14 5 14Z'),
  mushroom:p('#ecd7ac','M13 32 17 15 23 14 28 32Q21 38 13 32')+p('#ae7540','M4 21C3 1 35-3 36 20Q25 26 4 21')+line('#ffe2bb','m16 12 8 3m-6 0 4-5'),
  fish:p('#5791ae','M12 20 3 12 4 28Z')+oval(22,20,14,9,'#7cadbc',-18)+oval(29,16,2,2,'#28465d')+line('#dfeced','M15 24Q22 28 31 21',2),
  apple:oval(14,22,10,13,'#db3b29',-15)+oval(25,22,10,13,'#ed5029',15)+leaf+shine,
  banana:p('#ecb52a','M3 19Q29 33 30 6L35 7Q37 44 3 23Z')+line('#ffda42','M5 22Q27 35 33 11',4),
  orange:oval(20,22,15,14,'#ff9929')+leaf+shine,
  tofu:p('#d6af76','M4 15 15 6 36 10 35 27 24 34 5 30Z')+p('#fff2bf','M4 15 16 5 36 10 24 20Z')+p('#f1dca8','M4 15 24 20 24 34 4 30Z')
}
root.produce=item=>'<svg class="produce" aria-hidden="true" viewBox="0 0 40 40">'+oval(20,34,14,2.6,'#684b2320')+art[item.art]+'</svg>'
})(globalThis)
