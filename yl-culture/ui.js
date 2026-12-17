(function(root){
'use strict';
const paths={
  home:'M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z',
  box:'m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  stage:'M2 6q4 0 7-3h6q3 3 7 3l-2 3H4zM6 9v11m12-11v11M3 20h18M9 9v4l-3 3m9-7v4l3 3',
  chat:'M21 13a5 5 0 0 1-5 5h-6l-6 4v-5q-2-1-2-4V8a5 5 0 0 1 5-5h9a5 5 0 0 1 5 5zM7 9h9m-9 4h6',
  people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2m10-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 4a4 4 0 0 1 0 7m1 3q5 1 5 7',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5',
  award:'M19 9a7 7 0 1 1-14 0 7 7 0 0 1 14 0M8 15l-1 7 5-3 5 3-1-7M9 9l2 2 4-4',
  chart:'M3 3v18h18M8 16v-5m5 5V6m5 10V9',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  archive:'M3 5q0-2 2-2h5l3 3h6q2 0 2 2v10q0 2-2 2H5q-2 0-2-2zM12 9v8m-3-5 3-3 3 3',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3h.01',
  menu:'M3 6h18M3 12h18M3 18h18',close:'M6 6l12 12M18 6 6 18',plus:'M5 12h14M12 5v14',
  right:'M9 6l6 6-6 6',back:'M15 6l-6 6 6 6',swap:'M3 8h17l-4-4m5 12H4l4 4',
  money:'m8 4 4 5 4-5M6 10h12m-12 5h12m-6-5v10',tick:'m4 12 5 5L20 6',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  repair:'M21 5a6 6 0 0 1-8 8l-7 8a3 3 0 0 1-4-4l8-7a6 6 0 0 1 8-8l-4 4 3 3z',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  local:'M3 4h18v13H3zM7 21h10m-5-4v4M8 10l3 3 5-5',
  list:'M8 4H4v17h16V4h-4M8 2h8v5H8zm0 10h8m-8 4h6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  arrow:'M4 12h16m-6-6 6 6-6 6',spark:'M12 2q1 8 8 10-7 2-8 10-1-8-8-10 7-2 8-10M20 2v5m-2-2h5'
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(key,size=18)=>`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
const logo=`<svg viewBox="0 0 48 48" width="43" height="43" fill="none" aria-hidden="true"><circle cx="24" cy="21" r="17.5" fill="#f5bf70"/><path fill="#123d42" d="M0 15q10 7 19-3h10q9 10 19 3l-3 12-7 11H9L0 23Z"/><g stroke="#fff6df" stroke-width="2.5" stroke-linejoin="round"><path d="M2 15q10 7 17-3h10q7 10 17 3-5 10-14 8H16Q7 25 2 15Z"/><path d="M9 24q2 8 15 3 13 5 15-3M14 28v8m20-8v8M5 37q5 3 12 0t13 0 13 0M12 43q12-4 24 0"/></g></svg>`;
const money=n=>'¥'+(n/100).toLocaleString('zh-CN',{maximumFractionDigits:2,minimumFractionDigits:n%100?2:0});
const pct=r=>Math.round(r*100)+'%';
const attrs=(obj={})=>Object.entries(obj).map(([k,v])=>' data-'+k+'="'+esc(v)+'"').join('');
function btn(title,action,data={},cls='line',ic=''){
  return `<button type="button" class="${cls}" data-action="${action}"${attrs(data)}>${ic?icon(ic):''}${esc(title)}</button>`;
}
const pill=(label,tone='')=>`<span class="pill ${tone || ({'已驳回':'red','待回访':'blue','待审核':'gold','待受理':'gold','维修中':'gold','处理中':'blue','已结项':'gray','已办结':'gray'}[label]||'')}">${esc(label)}</span>`;
function table(head,rows,empty='暂无记录'){
  return rows.length?`<div class="scroll"><table><thead><tr>${head.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-title="'+esc(head[i])+'">'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:`<div class="empty">${icon('list',28)}${esc(empty)}</div>`;
}
const pair=(top,sub='')=>`<strong>${esc(top)}</strong>${sub?'<small>'+esc(sub)+'</small>':''}`;
const actions=(...buttons)=>'<div class="actions">'+buttons.join('')+'</div>';
const panel=(title,body,side='',cls='')=>`<section class="panel ${cls}">${title?`<div class="panelhead"><h2>${title}</h2>${side}</div>`:''}${body}</section>`;
function options(rows,value=''){
  return rows.map(o=>{const [v,t]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(v)+'"'+(String(v)===String(value)?' selected':'')+'>'+esc(t)+'</option>'}).join('');
}
function select(name,rows,value,label){
  return `<select aria-label="${esc(label)}" data-filter="${name}">${options(rows,value)}</select>`;
}
function metrics(data){
  return '<div class="metrics">'+data.map(([ic,label,value,sub,tone,go])=>`<${go?'button':'div'} class="metric"${go?attrs({action:'go',page:go}):''}><span class="badge ${tone}">${icon(ic,24)}</span><span><span class="mlabel">${esc(label)}${go?icon('right',14):''}</span><b>${esc(value)}</b><small>${esc(sub)}</small></span></${go?'button':'div'}>`).join('')+'</div>';
}
root.YLUI={esc,icon,logo,money,pct,attrs,btn,pill,table,pair,actions,panel,options,select,metrics};
})(globalThis);
