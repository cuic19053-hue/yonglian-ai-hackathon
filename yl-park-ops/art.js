'use strict';
const symbols={
 ticket:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M15 5v2m0 4v2m0 4v2',
 check:'M9 5H6a2 2 0 0 0-2 2v13a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7a2 2 0 0 0-2-2h-3 M9 3h6v4H9z M8 14l3 3 5-6',
 pos:'M4 10h15l3 10H2z M8 10V6 M4 3h8v3H4z M6 16h5m3-3h2m-1 3h2',
 box:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4',
 ledger:'M5 3h14a1 1 0 0 1 1 1v17H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M4 19a2 2 0 0 1 2-2h14M8 8h8M8 12h5',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3M12 17h.01',
 reset:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
 panel:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M9 3v18',
 down:'M6 9l6 6 6-6',next:'M9 6l6 6-6 6',prev:'M15 6l-6 6 6 6',
 date:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M7 3v4m10-4v4M3 10h18',
 upload:'M4 15v4q0 1 2 1h12q2 0 2-1v-4M12 15V3m-5 5 5-5 5 5',
 download:'M4 15v4q0 1 2 1h12q2 0 2-1v-4M12 3v12m-5-5 5 5 5-5',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 send:'M21 3L2 11l8 3 3 8zM10 14L21 3',
 arrow:'M4 12h16m-6-6 6 6-6 6',
 close:'M6 6l12 12M18 6L6 18',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 tick:'M20 6L9 17l-5-5',save:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M8 12l3 3 5-6',
 cart:'M2 4h3l3 12h11l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0M19 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 store:'M3 10l2-6h14l2 6q-2 4-6 1-3 3-6 0-4 3-6-1M5 13v7h14v-7M10 20v-5h4v5',
 history:'M3 12a9 9 0 1 0 2-6L3 9M3 4v5h5M12 7v5l4 2',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6M12 7h.01',
 coins:'M19 7a7 3 0 1 0-14 0 7 3 0 1 0 14 0M5 7v10a7 3 0 0 0 14 0V7M5 12a7 3 0 0 0 14 0',
 refund:'M3 8h12a6 6 0 0 1 0 12h-4M8 3 3 8l5 5',
};
const icon=(name,size=18)=>'<svg class="ico" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+symbols[name]+'"/></svg>';
const logo=`<svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
<path d="M5 27a19 19 0 1 1 38 0" stroke="#e5f6e8" stroke-width="2.7"/>
<circle cx="28" cy="16" r="5" fill="#ffce78"/>
<path fill="#ecf8ea" d="M2 28Q10 27 15 22T24 19Q31 19 36 24L46 28V31H35A11.5 11.5 0 0 0 13 31H2Z"/>
<path d="M5 35Q12 32 22 35T43 35M12 40Q18 39 24 41T36 40" stroke="#92dfbd" stroke-linecap="round" stroke-width="2.7"/></svg>`;
const landscape=`<svg class="sideArt" viewBox="0 0 220 145" fill="none" stroke="currentColor" stroke-width=".9" aria-hidden="true">
<path d="M0 69Q25 29 53 70Q64 51 83 62Q98 74 115 47Q131 19 158 56Q178 70 201 38L220 18 M0 78Q25 61 59 80Q111 50 130 73Q150 78 168 60Q187 43 220 70M0 98H220M0 102H51M94 109H210M2 121H107M159 116H220M76 132H194M31 127H71"/>
<circle cx="140" cy="32" r="15"/>
<path d="M0 99L15 91Q62 38 115 89L145 98M0 96L15 88Q62 35 115 86L145 95M23 83V74M35 76V66M49 68V59M63 66V56M78 68V59M93 73V64M107 82V72M17 79Q66 34 115 79M22 98Q32 81 32 98M37 98C42 62 88 62 93 98M40 98C46 65 86 65 90 98M98 98Q100 80 111 98M39 104Q64 133 93 104M41 104Q66 129 90 104M130 97V76H171V97M123 76Q144 72 145 63H164L179 76ZM151 76L145 64M135 85H141V92H135ZM157 84H162V95H157ZM165 96V62H211V95M154 62Q173 59 181 47H201Q211 60 220 62ZM190 62L181 47M177 69H184V77H177ZM198 69H205V77H198ZM173 82H218M187 82V97M122 39q-4-6-9-5 5-3 9 5 2-9 9-10M84 31q-4-6-9-5 5-3 9 5 2-9 9-10"/>
</svg>`;
const artPaths={
 water:'<path fill="#b6dfee" d="M44 16h12v8q8 10 8 15v43q0 6-6 6H42q-6 0-6-6V39q0-4 8-15z"/><path fill="#2388ad" d="M42 12h16v8H42zM36 42h28v27H36z"/><path fill="white" d="M37 59l8-9 6 6 5-7 8 10z"/>',
 tea:'<path fill="#ba7330" d="M43 17h14v9l9 10v47q0 5-5 5H39q-5 0-5-5V36l9-10z"/><path fill="#3b7041" d="M41 12h18v9H41z"/><path fill="#f4eac2" d="M34 43h32v31H34z"/><path fill="#598657" d="M42 68Q36 53 59 49Q58 64 42 68"/>',
 milk:'<path fill="#fbfffc" d="M28 86V33l12-16h27l7 16v53z"/><path fill="#75aac6" d="M28 33l12-16h27L56 33zM28 71q10-7 28 2v13H28z"/><path fill="#c1dbe9" d="M56 33l11-16 7 16v53H56z"/><circle cx="42" cy="51" r="8" fill="#68a2c3"/>',
 cake:'<ellipse cx="50" cy="72" rx="40" ry="11" fill="white"/><path fill="#ac572d" d="M18 46h64l-8 22q-23 12-48 0z"/><ellipse cx="50" cy="45" rx="32" ry="16" fill="#e4a350"/><ellipse cx="50" cy="44" rx="25" ry="11" fill="#ffc36b"/><path d="M34 43l5 1m6-8 4 4m8 4 8-3m-22 7 9 3" stroke="#994626" stroke-width="3"/>',
 magnet:'<rect x="18" y="19" width="64" height="64" rx="12" fill="#deae60"/><rect x="22" y="23" width="56" height="56" rx="10" fill="#d6eee3"/><circle cx="59" cy="40" r="9" fill="#ffb450"/><path d="M22 59q34-31 56 0v7H22" fill="#367969"/><path d="M22 70h54M23 74h50" stroke="#68b7ab" stroke-width="2"/>',
 wine:'<path fill="#7d4230" d="M39 23h22q-3 8 10 22 11 15-5 40H34Q18 57 31 43q11-13 8-20"/><path fill="#bd4937" d="M33 25h34l-6-9H39zM31 59l19-19 19 19-19 19z"/><circle fill="#f2bc69" cx="50" cy="59" r="8"/>',
 bag:'<path d="M35 44V27a15 15 0 0 1 30 0v17" stroke="#b68848" fill="none" stroke-width="5"/><path fill="#f7e7c5" d="M23 33h54l4 53H19z"/><circle cx="50" cy="58" r="14" fill="#397965"/><path fill="white" d="M36 60l10-8 5 6 5-5 8 7z"/>',
 gift:'<rect x="13" y="31" width="74" height="47" rx="5" fill="#bb4b32"/><path d="M10 29h80v11H10z" fill="#da6144"/><path stroke="#ffcd79" d="M50 29q-23-18-24-6t49 0q-1-11-25 6v50" fill="none" stroke-width="5"/>',
 box:'<path fill="#c19c6e" d="M17 33L50 13l33 20v38L50 89 17 71z"/><path fill="#f3ce9b" d="M17 33L50 13l33 20-33 18z"/><path d="M50 51v38" stroke="#eed2ac" stroke-width="3"/>'
};
const productArt=type=>'<svg viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="88" rx="32" ry="5" fill="#375e5920"/>'+artPaths[type]+'</svg>';
