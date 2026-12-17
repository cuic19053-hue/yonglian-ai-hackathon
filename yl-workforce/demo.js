(function (root) {
  'use strict';
  const W = typeof module === 'object' ? require('./core.js') : root.Workforce;
  function sample() {
    const db = {version:1, serial:100, people:[], shifts:[], logs:[],
      rules:{anchor:'2026-12-10', days:7, limit:40, warning:85, travel:30, rates:{...W.rates}}};
    const [kitchen, shop, depot, park] = Object.keys(W.sites);
    const [pack, serve, stock, cash, sort, move, greet] = W.roles;
    const names = '陈春燕 吴海涛 周美兰 孙嘉诚 朱丽萍 许建平 钱晨 林素芳 江晓雨 方明远 邹欣 徐海云 严秀芹 王柏舟 马俊杰 何秀兰 赵小满 刘海峰 张慧 唐子涵 陆晨阳 沈佳宁 高健 黄静 宋文斌 叶青 许曼 胡志强 孟婷 顾雪 袁丰 罗慧'.split(' ');
    const data = [
      [kitchen,pack,serve],[kitchen,pack,sort],[shop,stock,pack],
      [shop,stock,pack],[shop,stock,cash],[depot,sort,stock],
      [depot,sort,move],[kitchen,sort,pack],[park,greet,serve],[park,greet,sort],
      [park,greet,pack],[shop,stock,greet],[kitchen,serve,pack],[kitchen,serve,sort],
      [depot,move,sort],[depot,move,pack],[shop,cash,stock],[shop,cash,sort],
      [park,serve,greet],[park,serve,pack],[kitchen,serve,pack],
      [shop,stock,pack],[kitchen,pack,sort],[depot,sort,pack],[park,serve,pack],
      [shop,cash,stock],[depot,move,sort],[kitchen,pack,serve],[shop,stock,cash],
      [park,greet],[depot,sort],[kitchen,serve]
    ];
    data.forEach(([site,target,...extra],i) => {
      const id = i+1;
      db.people.push({id, name:names[i], site, target, skills:id >=29 ? [] : [target,...extra], hired:id<=30,
        start:id===25?'10:00':'06:00',end:id===27?'14:00':'22:00',
        expiry:id===28?'2026-12-14':id>=29?'':'2027-06-30'});
    });
    const shift = (site, role, start, end, count, people, date=W.demoDate) => {
      const s = {id:++db.serial, site, role, date, start, end, count, people};
      db.shifts.push(s);
      return s;
    };
    shift(kitchen,pack,'08:00','14:00',5,[1,2,3]);
    shift(shop,stock,'07:00','12:00',3,[4,5,6]);
    shift(depot,sort,'08:30','15:30',3,[7,8]);
    shift(park,greet,'09:00','17:00',4,[9,10,11,12]);
    shift(kitchen,serve,'11:00','15:00',3,[13,14]);
    shift(depot,move,'13:00','19:00',2,[15,16]);
    shift(shop,cash,'15:00','21:30',3,[17,18]);
    shift(park,serve,'16:00','21:00',3,[19,20,21]);
    shift(kitchen,sort,'07:00','12:00',4,[2,8],'2026-12-16');
    shift(park,greet,'09:00','16:30',3,[10,11],'2026-12-16');
    shift(shop,stock,'12:00','19:00',3,[4],'2026-12-16');
    shift(depot,move,'10:00','18:00',2,[15],'2026-12-16');
    // Synthetic history with varied loads, fractional hours and banked minutes.
    for (let i=1; i<=28; i++) {
      const p = W.getPerson(db,i);
      const blocks = ({1:5,2:4,22:1,23:2,24:5,20:3,21:4})[i] || 1 + (i % 4);
      for (let n=0; n<blocks; n++) {
        const date = W.addDays('2026-12-10',n);
        const end = i === 27 ? '14:00' : i === 22 ? '14:30' : i === 23 ? '15:30' : (i+n)%2 ? '17:00' : '16:30';
        const s = shift(p.site,p.target,p.id === 25 ? '10:00' : '09:00',end,1,[i],date);
        const rest = i === 22 ? 0 : 30;
        db.logs.push({id:++db.serial, kind:'work', pid:i, site:s.site, role:s.role, date,
          start:s.start, end:s.end, rest, bank:n===0 && i!==22 && (i%3===1 || i===23) ? 120 : 0,
          rate:db.rules.rates[s.role], shiftId:s.id});
      }
    }
    db.logs.push({id:++db.serial, kind:'leave', pid:1,date:'2026-12-14',start:'18:00',end:'18:45'});
    return db;
  }
  if (typeof module === 'object') module.exports = sample;
  else root.workforceSample = sample;
})(globalThis);
