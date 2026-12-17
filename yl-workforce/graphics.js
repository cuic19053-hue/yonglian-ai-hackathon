(function () {
  'use strict';
  const shapes = {
    board:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 10h18M8 2v4m8-4v4m-9 8h4m3 3h3"/>',
    users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1c0-3 3-5 7-5s7 2 7 5v1m0-15c4 0 4 6 0 6m2 3c3 .6 4 2.3 4 5"/>',
    train:'<path d="M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7"/>',
    clock:'<circle cx="12" cy="12" r="9.25"/><path d="M12 6.5V12l4 2.25"/>',
    wallet:'<rect x="3" y="6" width="18" height="15" rx="2.5"/><path d="M3 9V6q0-2 2-2l11-2q1.5 0 1.5 1.6V6M21 11h-5a2.5 2.5 0 0 0 0 5h5"/>',
    gear:'<path d="M10.1 2h3.8l.6 2.5 2.6 1.4 2.5-.7 1.9 3.4-1.8 1.9v3l1.8 2-1.9 3.3-2.5-.7-2.6 1.4-.6 2.5h-3.8l-.6-2.5-2.6-1.4-2.5.7-1.9-3.3 1.8-2v-3l-1.8-1.9 1.9-3.4 2.5.7 2.6-1.4z"/><circle cx="12" cy="12" r="3.2"/>',
    down:'<path d="m6 9 6 6 6-6"/>', left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
    export:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
    plus:'<path d="M12 4v16M4 12h16"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
    check:'<path d="m4 12 5 5L20 6"/>',
    done:'<path d="M2 20c0-4 3-6 7-6 1 0 2 .1 3 .4M14 18l2.6 2.6L22 14"/><circle cx="9" cy="7.5" r="4"/>',
    gap:'<path d="M2 20v-.6C2 16 5 14 9 14s7 2 7 5.4v.6M19 6v7m0 3v.3"/><circle cx="9" cy="7.5" r="4"/>',
    kitchen:'<path d="M6 14c-5 0-6-9 1.5-8.5 1.2-5 8-5 9 0C24 5 23 14 18 14v7H6zM6 17h12m-9-6 1 3m5-3-1 3"/>',
    shop:'<path d="M4 11v10h16V11M5 3h14l3 6a3.3 3.3 0 0 1-6.7 0 3.3 3.3 0 0 1-6.6 0A3.3 3.3 0 0 1 2 9zM10 21v-6h4v6M10 3 8.7 9M14 3l1.3 6"/>',
    depot:'<path d="M2 17V5h12v12H8m-4 0H2m12-9h4l4 5v4h-2m-4 0h-2m0-4h8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    park:'<path d="M12 21v-9m0 5C5 18 2 14 2 8c5 0 9 1 10 9zm0-3C11 6 16 3 22 3c.4 6-2 11-10 11zM6 21h12"/>',
    spark:'<path fill="currentColor" stroke="none" d="M10.7 3c1.7 6.2 2.9 7.2 8.2 8.7q1 .4 0 .9c-5.4 1.5-6.6 2.7-8.2 8.7q-.4 1.1-1 0c-1.4-6-2.9-7.3-8-8.7q-1.1-.5 0-.9C7 10 8.2 9.2 9.7 3q.5-1 1 0zm8.7-2 1 3 3 1-3 1.1-1 3.1-1.2-3.1L15 5l3.2-1z"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>',
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
    timeline:'<path d="M3 4v16h18M7 6h7m-3 5h9m-13 5h8"/>',
    list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>',
    reset:'<path d="M3 5v6h6M3 11a9 9 0 1 1 2 7"/>',
    search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
    switch:'<path d="M3 8h17l-4-4M21 16H4l4 4"/>',
    pin:'<path d="M19.5 10q0 5-7.5 12Q4.5 15 4.5 10a7.5 7.5 0 0 1 15 0z"/><circle cx="12" cy="10" r="2.6"/>',
    alert:'<path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v4m0 4v.1"/>',
    money:'<circle cx="12" cy="12" r="9"/><path d="m8 7 4 5 4-5m-7 5h6m-6 3h6m-3-3v6"/>',
    brief:'<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V4q0-1 1-1h6q1 0 1 1v3M2 12q10 4 20 0M12 13v3"/>',
    shield:'<path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6"/>',
    sliders:'<path d="M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="10" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>'
  };
  function icon(name,size=18) {
    return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+shapes[name]+'</svg>';
  }
  // Original illustrated avatars are generated locally from a synthetic numeric ID.
  function portrait(id) {
    const palettes = [
      ['#d7e6fb','#4777b3'],['#f5ddc9','#b66351'],['#d5ede8','#438778'],['#e8e0fe','#7261be'],
      ['#f9dfdd','#c86b73'],['#cde4f0','#2f577b'],['#f5e7c6','#b6874f'],['#d8defa','#455c9a']
    ];
    const [bg,shirt] = palettes[(id*5+1)%8];
    const skin = ['#f3bc94','#ffd1a8','#f8c29b','#e5a578'][id%4];
    const hair = ['#35313a','#343345','#51372e','#272b3d'][id%4];
    const style = [3,2,0,1,3,2,0,3,1,2,0,2,1,1,0,0,3,2,0,1,3,0,2,0,1,0,3,2,0,1,1,0,2][id%33];
    const back = ['M8 32Q4 10 13 6Q20 1 28 6Q36 12 32 32Z','M8 24Q4 5 20 5Q36 5 32 24Z','M9 20V12Q9 5 19 5Q33 5 31 20Z','M9 20Q6 8 15 6Q31 0 31 19Z'][style];
    const front = ['M9 19Q7 5 20 5Q33 5 31 19Q25 15 22 10Q19 16 9 19Z','M9 20Q5 5 20 5Q34 6 31 18Q23 16 18 10Q17 16 9 20Z','M9 17Q6 10 11 8L10 5Q15 7 22 4Q34 4 31 17L28 12Q21 15 13 12Z','M9 18Q4 6 19 4Q34 4 31 18L28 12Q19 16 12 12Z'][style];
    return `<svg class="avatar" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="${bg}"/><path d="${back}" fill="${hair}"/>${style===1?'<circle cx="20" cy="6" r="5" fill="'+hair+'"/>':''}<path d="M3 42Q4 30 20 30Q36 30 37 42" fill="${shirt}"/><path d="M16.5 26v5q3.5 6 7 0v-5" fill="${skin}"/><g fill="${skin}"><ellipse cx="20" cy="19" rx="10" ry="11"/><circle cx="10" cy="20" r="2"/><circle cx="30" cy="20" r="2"/></g><path d="${front}" fill="${hair}"/><g fill="#37313a"><ellipse cx="16" cy="20" rx="1" ry="1.25"/><ellipse cx="24" cy="20" rx="1" ry="1.25"/></g><path d="M18 24q2 1.8 4 0" fill="none" stroke="#aa5849" stroke-width="1.2" stroke-linecap="round"/>${id%5===0?'<path d="M12 18h7v3q-3.5 4-7 0zM21 18h7v3q-3.5 4-7 0zM19 19h2" fill="none" stroke="#413843"/>':''}<path d="m12 31 8 4-4 3-5-6m17-1-8 4 4 3 5-6" fill="#fff" opacity=".85"/></svg>`;
  }
  window.Art = {icon,portrait};
})();
