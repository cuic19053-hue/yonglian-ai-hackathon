'use strict'
const H=globalThis.Hotel
const $=s=>document.querySelector(s)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const paths={
  upRight:'M6 18 18 6H7m11 0v11',
  arrow:'M20 12H4m7-7-7 7 7 7',
  down:'M6 9l6 6 6-6',
  sheets:'M5 4h14a1 1 0 011 1v15a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8 2v4m8-4v4m-8 5 2 2 5-5M8 17h8',
  join:'M4 4h7v16H4zM13 4h7v16h-7M7 9h1m-1 4h1m8-4h1m-1 4h1',
  floor:'M3 20h18M6 20V4h12v16M10 8h.1m4 0h.1M10 12h.1m4 0h.1M11 20v-4h2v4',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0116 0zm-5 0a3 3 0 11-6 0 3 3 0 016 0',
  dish:'M2 18h20M4 15h16a8 8 0 00-16 0zM12 7V4m-2 0h4',
  hotel:'M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5M9 9h1m4 0h1m-6 3h1m4 0h1',
  bed:'M3 18v3m18-3v3M3 12V6a2 2 0 012-2h14a2 2 0 012 2v6M2 18v-4a3 3 0 013-3h14a3 3 0 013 3v4zM6 11V9a1 1 0 011-1h4a1 1 0 011 1v2m0-2a1 1 0 011-1h4a1 1 0 011 1v2',
  store:'M3 21V8l9-5 9 5v13h-4V10H7v11zm4-7h10M7 18h10',
  meal:'M3 4v5a4 4 0 008 0V4M7 4v17M20 21V3c-3 1-5 6-5 11h5',
  calendar:'M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2M7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  sun:'M17 12a5 5 0 11-10 0 5 5 0 1110 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  reset:'M3 11a9 9 0 119 10 9 9 0 01-8-5M3 4v7h7',
  export:'M12 3v12m-5-5 5 5 5-5M4 14v5a2 2 0 002 2h12a2 2 0 002-2v-5',
  swap:'M3 8h17l-5-5M21 16H4l5 5',
  linen:'M3 7a3 3 0 013-3h14v6H6a3 3 0 010-6m0 6h14v5H6a2.5 2.5 0 010-5m0 5h14v5H6a2.5 2.5 0 010-5m1-8h10m-4 3v7l2-1 2 1v-7',
  bill:'M6 3h12a1 1 0 011 1v17l-4-2-3 2-3-2-4 2V4a1 1 0 011-1M9 7l3 4 3-4m-6 4h6m-6 3h6m-3-3v5',
  pen:'M12 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-7M10 15l1-4 8-8a2.1 2.1 0 013 3l-8 8-4 1z',
  ledger:'M5 4h14a1 1 0 011 1v16H6a2 2 0 01-2-2V6a2 2 0 012-2m-2 15a2 2 0 012-2h14M9 8h7m-7 4h5',
  box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  done:'M18 5a9 9 0 11-5-2M8 11l4 4 9-10',
  check:'M5 12l5 5L20 6',close:'M6 6l12 12M6 18 18 6',
  warn:'M10.5 4a1.8 1.8 0 013 0l8 14a2 2 0 01-1.5 3H4a2 2 0 01-1.5-3zM12 9v5m0 3h.01',
  history:'M3 10a9 9 0 119 11 9 9 0 01-8-5M3 4v6h6m3-3v6l3 2',
  info:'M22 12a10 10 0 11-20 0 10 10 0 1120 0m-10 0v5m0-10h.01',
  list:'M8 5h12M8 12h12M8 19h12M3 5h.5M3 12h.5M3 19h.5',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  receipt:'M6 2h8l5 5v15H5V2h1m8 0v6h5M9 12h6m-6 4h4',
  search:'M17 10a7 7 0 11-14 0 7 7 0 1114 0m-2 5 6 6',
  chevron:'M9 6l6 6-6 6',
  people:'M15 21v-2a6 6 0 00-12 0v2m10-14a4 4 0 11-8 0 4 4 0 118 0m4-3a4 4 0 010 7m4 10v-3a5 5 0 00-4-5',
  filter:'M3 5h18l-7 8v6l-4 2v-8z',
  cart:'M2 4h3l3 12h11l3-9H6M10 20a1 1 0 11-2 0 1 1 0 112 0m9 0a1 1 0 11-2 0 1 1 0 112 0'
}
const icon=(name,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
const logo=`<svg width="40" height="40" viewBox="0 0 42 42" aria-hidden="true"><rect width="42" height="42" rx="12" fill="#08776b"/><path fill="#fff" d="M8 27a13 13 0 0126 0zM6 29h30a3 3 0 01-3 3H9a3 3 0 01-3-3"/><path stroke="#fff" stroke-linecap="round" stroke-width="2.6" d="M18.5 11h5m-2.5 1v3"/><path d="M13 23q1-4 6-5" stroke="#08776b" stroke-linecap="round" stroke-width="2" fill="none"/><path fill="#ffda83" d="M32 5q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5"/></svg>`
const drawings=[
  '<rect x="6" y="4" width="12" height="25" rx="2" fill="#67b9b0"/><path d="M6 7h12v2H6zm0 17h12v2H6z" fill="#d7f0ec"/><path d="M11 13h2v7h-2z" fill="#fff"/><path d="M23 9v18" stroke="#579592" stroke-width="3" stroke-linecap="round"/><rect x="20" y="4" width="5" height="9" rx="2" fill="#fff" stroke="#519e96"/><path d="M20 7h4m-4 3h4" stroke="#519e96"/>',
  '<path fill="#54a7db" d="M12 2h8v5h-8z"/><path d="M13 7q0 2-4 5v15q0 3 3 3h8q3 0 3-3V12q-4-3-4-5Z" fill="#cbecfa" stroke="#62a9d5"/><path fill="#529fd3" d="M9 14h14v9H9z"/><path fill="#fff" d="M16 15q5 6 0 7-5-1 0-7"/><path d="M12 26h8" stroke="#87c6dd"/>',
  '<g transform="rotate(15 15 16)" stroke="#be905c" fill="#fae4b9"><rect x="4" y="5" rx="5" width="10" height="23"/><rect x="17" y="3" rx="5" width="10" height="23"/><path fill="#fff6e3" d="M4 12q5-3 10 0v6q-5-3-10 0zm13-2q5-3 10 0v6q-5-3-10 0z"/></g>',
  ...['#7c93c4','#65af86'].map(c=>`<path stroke="${c}" fill="none" stroke-width="2.5" d="M16 9V3h7"/><path fill="${c}" d="M12 6h8v5h-8z"/><rect x="8" y="9" width="16" height="21" rx="4" fill="${c}"/><path d="M11 15h10v9H11z" fill="white" opacity=".85"/><path d="M14 18h4m-4 3h4" stroke="${c}" stroke-width="1.2"/>`),
  '<path fill="#fff" stroke="#9caebc" d="M5 10v13c0 7 22 7 22 0V10Z"/><ellipse cx="16" cy="10" rx="11" ry="6" fill="#e5edf6" stroke="#94abba"/><ellipse cx="16" cy="10" rx="4" ry="2" fill="#96aab8"/><path d="M15 16v12l12 1V11q-3 5-12 5Z" fill="#f4f8fb" stroke="#9caebc"/>'
]
const itemIcon=i=>`<span class="product p${i}"><svg width="27" height="27" viewBox="0 0 32 32" aria-hidden="true">${drawings[i]}</svg></span>`
const btn=(act,label,cl='',ico='',arg='')=>`<button type="button" data-act="${act}" data-val="${esc(arg)}" class="${cl}">${ico?icon(ico):''}${label}</button>`
const primary=(act,label,ico='check',arg='')=>btn(act,label,'primary full',ico,arg)
const choices=(values,val)=>values.map(v=>{const [k,n]=Array.isArray(v)?v:[v,v];return `<option value="${esc(k)}" ${String(val)===String(k)?'selected':''}>${esc(n)}</option>`}).join('')
const select=(id,values,val,extra='')=>`<select id="${id}" ${extra}>${choices(values,val)}</select>`
const input=(id,v='',ph='',extra='')=>`<input id="${id}" value="${esc(v)}" placeholder="${esc(ph)}" ${extra}>`
const numeric=(id,v='',ph='请输入数量',max=999999,step='1')=>input(id,v,ph,`type="number" min="0" max="${max}" step="${step}" inputmode="${step==='1'?'numeric':'decimal'}"`)
// Number inputs expose an unfinished value such as "2e" as an empty string.
// Optional receipt rows must distinguish this from a deliberately blank row.
const optionalQuantity=(id,value,ph,unit)=>input(id,value,ph,'inputmode="'+(unit==='千克'?'decimal':'numeric')+'" autocomplete="off"')
const area=(id,v,ph='',rows=4)=>`<textarea id="${id}" rows="${rows}" placeholder="${esc(ph)}" spellcheck="false" maxlength="12000">\n${esc(v)}</textarea>`
const field=(label,control,right='')=>`<label class="field"><span>${label}${right?`<small>${right}</small>`:''}</span>${control}</label>`
const pair=(a,b)=>`<div class="pair">${a}${b}</div>`
const segment=(act,values,selected)=>`<div class="seg">${values.map(v=>`<button type="button" data-act="${act}" data-val="${v}" aria-pressed="${v===selected}">${v}</button>`).join('')}</div>`
const badge=(txt,tone='')=>`<span class="badge ${tone}">${esc(txt)}</span>`
const help=(s,warning=false)=>`<div class="hint ${warning?'warning':''}">${icon(warning?'warn':'info',16)}<span>${esc(s)}</span></div>`
const title=(ico,name,right='')=>`<div class="heading"><h2>${icon(ico,21)}${name}</h2><div class="actions">${right}</div></div>`
const card=(head,content,cl='')=>`<section class="card ${cl}">${head}${content}</section>`
const split=(left,right)=>`<div class="split">${left}${right}</div>`
const empty=msg=>`<div class="empty">${esc(msg)}</div>`
const table=(heads,rows,cl='',msg='暂无记录')=>`<div class="scroll"><table class="${cl}"><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map((c,i)=>'<td data-label="'+esc(heads[i])+'">'+(c??'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div>${rows.length?'':empty(msg)}`
const stats=items=>`<div class="stats">${items.map(([ico,key,num,unit,tone=''])=>`<div class="stat ${tone}"><i>${icon(ico,21)}</i><div><span>${key}</span><strong>${num}</strong><small>${unit}</small></div></div>`).join('')}</div>`
const signed=(n,zero='持平')=>n===null?badge('待盘点','muted'):n===0?badge(zero):badge(H.signed(n),'amber')
const money=n=>'¥'+n.toFixed(2)
const textButton=(act,txt,val='')=>btn(act,txt,'link','',val)
const product=g=>`<span class="item">${itemIcon(g.i)}<b>${g.name}</b><small>${g.unit}</small></span>`
