import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../core.js';
import demo from '../demo.js';

const date = W.demoDate;
const demand = {type:'demand', site:'中央厨房',role:'配餐打包',date,start:'14:00',end:'15:00',count:2};
const assign = (pids,id=101)=>({type:'assign',id,pids});
const work = {type:'work',shiftId:101,date,pid:22,start:'08:05',end:'14:05',rest:15,bank:60};
const leave = {type:'leave',pid:22,date,start:'14:30',end:'15:30'};
const post = (db,...ops)=>ops.reduce(W.change, db);
function cleanWorker() {
  const db=demo();
  db.logs=db.logs.filter(l=>l.pid!==22);
  db.shifts=db.shifts.filter(s=>!s.people.includes(22));
  return post(db,assign([22]));
}

test('示例需求与逐时段供需由排班记录计算，全部初始班次资格有效',()=>{
  const db=demo(), result=W.daily(db,date);
  assert.deepEqual([result.demand,result.assigned,result.gap],[26,21,5]);
  assert.deepEqual(result.bins[11],{hour:11,demand:18,assigned:14});
  assert.equal(result.bins[14].demand,12);
  for(const s of db.shifts) for(const pid of s.people) {
    const p=W.getPerson(db,pid);
    assert.ok(p.skills.includes(s.role) && p.hired && p.expiry>=s.date);
    assert.ok(p.start<=s.start && p.end>=s.end);
    assert.ok(s.people.length<=s.count);
  }
  for(const log of db.logs.filter(l=>l.kind==='work')) assert.ok(W.getShift(db,log.shiftId).people.includes(log.pid));
});

test('新增需求校验岗位、日期、人数、时间、重复班次和已排下限',()=>{
  const db=demo();
  for(const patch of [{date:'2026-02-29'},{date:'2026-13-40'},{start:'25:00'},{start:'16:00'},{count:1.5},{count:0},{role:'游客接待'},{site:'constructor'}]) {
    assert.throws(()=>W.change(db,{...demand,...patch}));
  }
  const x=W.change(db,demand);
  assert.throws(()=>W.change(x,demand),/已经存在/);
  assert.throws(()=>W.change(x,{type:'resize',id:101,count:2}),/已排人数/);
  assert.throws(()=>W.change(x,{type:'removeShift',id:101}),/移除/);
  assert.equal(W.change(x,{type:'removeShift',id:x.serial}).shifts.length,db.shifts.length);
});

test('规则推荐按补位后工时排序，跨点位、已过期及超额复核提示正确',()=>{
  const db=demo(), c=W.candidates(db,db.shifts[0]);
  assert.equal(c[0].p.id,22);
  assert.equal(c[0].local,false);
  assert.deepEqual([c[0].current,c[0].next],[330,690]);
  assert.ok(c.find(x=>x.p.id===28).reasons.some(s=>s.includes('过期')));
  assert.ok(c.find(x=>x.p.id===25).reasons.some(s=>s.includes('可用时段')));
  assert.ok(c.find(x=>x.p.id===31).reasons.some(s=>s.includes('入职')));
  assert.equal(c.find(x=>x.p.id===24).alert,'已达上限');
  assert.equal(db.shifts[0].people.length,3);
});

test('批量确认原子执行，拦截重复、超员及跨点位同一时段冲突',()=>{
  const db=demo();
  assert.throws(()=>W.change(db,assign([22,4])),/冲突/);
  assert.throws(()=>W.change(db,assign([22,22])),/已在本班/);
  assert.throws(()=>W.change(db,assign([22,23,24])),/超过/);
  assert.throws(()=>W.change(db,assign([28])),/过期/);
  assert.deepEqual(db.shifts[0].people,[1,2,3]);
  const x=W.change(db,assign([22,23]));
  assert.equal(W.daily(x,date).gap,3);
  assert.equal(W.pending(x,22).length,1);
  assert.equal(W.daily(W.change(x,{type:'unassign',id:101,pid:22}),date).gap,4);
});

test('同点位允许相邻班次，跨点位转场分钟数按可调阈值判断',()=>{
  const db=cleanWorker();
  const same=W.change(db,demand);
  assert.doesNotThrow(()=>W.change(same,assign([22],same.serial)));
  const other={...demand,site:'生鲜门店',role:'理货补货'};
  const x=W.change(db,{...other,start:'14:29'});
  assert.throws(()=>W.change(x,assign([22],x.serial)),/转场不足/);
  const y=W.change(db,{...other,start:'14:30'});
  assert.doesNotThrow(()=>W.change(y,assign([22],y.serial)));
  const z=W.change(x,{type:'rules',rules:{...x.rules,travel:29}});
  assert.doesNotThrow(()=>W.change(z,assign([22],z.serial)));
});

test('招聘入职、培训、资格有效期和排班后变更时段',()=>{
  const db=W.change(demo(),{type:'recruit',site:'农耕园区',target:'配餐打包',name:'测试甲',start:'06:00',end:'19:00'});
  const pid=db.serial;
  const train={type:'train',pid,skills:['配餐打包'],expiry:date};
  assert.throws(()=>W.change(db,train),/入职/);
  assert.throws(()=>W.change(db,assign([pid])),/入职/);
  const hired=W.change(db,{type:'hire',pid});
  assert.throws(()=>W.change(hired,assign([pid])),/培训/);
  const ready=post(hired,train,assign([pid]));
  assert.throws(()=>W.change(ready,{type:'availability',pid,start:'09:00',end:'16:00'}),/覆盖/);
  assert.throws(()=>W.change(ready,{...train,expiry:'2026-12-14'}),/有效期/);
});

test('周期起算日可前后推算，临界值与上限预警只基于实际和待考勤',()=>{
  const db=cleanWorker();
  assert.deepEqual(W.periodOf(db,'2026-12-09'),{start:'2026-12-03',end:'2026-12-09'});
  assert.deepEqual(W.periodOf(db,date),{start:'2026-12-10',end:'2026-12-16'});
  assert.equal(W.alertFor(db,34*60-1),'正常');
  assert.equal(W.alertFor(db,34*60),'临近上限');
  assert.equal(W.alertFor(db,40*60),'已达上限');
  const next=post(db,work,leave);
  const sum=W.summary(next,22,W.periodOf(next,date));
  assert.deepEqual(sum,{actual:345,planned:0,leave:60,total:345,balance:0,alert:'正常'});
});

test('考勤须关联班次，拒绝重复、无效休息、超转、已考勤移出和跨班出勤',()=>{
  const db=cleanWorker();
  for(const patch of [{pid:26},{rest:-1},{rest:360},{bank:346},{bank:-30},{end:'08:04'},{date:'2026-12-16'}])
    assert.throws(()=>W.change(db,{...work,...patch}));
  const x=W.change(db,work);
  assert.throws(()=>W.change(x,work),/重复计薪/);
  assert.throws(()=>W.change(x,{type:'unassign',id:101,pid:22}),/已登记/);
  const another=W.change(db,demand);
  assert.throws(()=>post(another,assign([22],another.serial),work),/冲突/);
  assert.equal(W.pending(W.change(x,{type:'undo',id:x.serial}),22).length,1);
});

test('调休冲突、透支、先使用未来余额及撤销已消费的出勤均被拦截',()=>{
  const db=W.change(cleanWorker(),work);
  assert.throws(()=>W.change(db,{...leave,start:'13:30'}),/冲突/);
  assert.throws(()=>W.change(db,{...leave,end:'15:31'}),/余额不足/);
  assert.throws(()=>W.change(db,{...leave,date:'2026-12-14'}),/余额不足/);
  const x=W.change(db,leave);
  assert.throws(()=>W.change(x,{type:'undo',id:db.serial}),/余额不足/);
  assert.throws(()=>W.change(x,leave),/冲突/);
  const y=W.change(x,{...demand,start:'14:30'});
  assert.throws(()=>W.change(y,assign([22],y.serial)),/调休/);
});

test('多次转休按最早来源拆分计薪，时薪快照与跨周期兑付不重复',()=>{
  const db=W.change(cleanWorker(),work);
  let x=W.change(db,{type:'rules',rules:{...db.rules,rates:{...db.rules.rates,配餐打包:33.33}}});
  x=W.change(x,{...demand,start:'16:00',end:'18:00'});
  const id=x.serial;
  x=post(x,assign([22],id),{...work,shiftId:id,start:'16:00',end:'18:00',rest:0,bank:60},
    {...leave,date:'2026-12-17',end:'16:00'});
  const rows=W.ledger(x).filter(r=>r.pid===22);
  assert.deepEqual(rows.map(r=>[r.rate,r.paid,r.cents]),[[24,285,11400],[33.33,60,3333],[24,60,2400],[33.33,30,1667]]);
  assert.equal(W.summary(x,22,W.periodOf(x,date)).balance,120);
  assert.equal(W.summary(x,22,W.periodOf(x,'2026-12-17')).balance,30);
  assert.equal(rows.reduce((a,r)=>a+r.paid,0),435);
});

test('规则边界与 CSV 中文转义、公式防护',()=>{
  const db=demo();
  for(const patch of [{days:8},{warning:101},{limit:0},{travel:-1},{anchor:'bad'},{rates:{...db.rules.rates,配餐打包:1.234}}])
    assert.throws(()=>W.change(db,{type:'rules',rules:{...db.rules,...patch}}));
  assert.equal(W.csv([['a"b','李,明','=1+2',' @1',-1]]),'\ufeff"a""b","李,明","\'=1+2","\' @1","-1"');
});
