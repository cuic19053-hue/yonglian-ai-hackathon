import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../core.js';
import P from '../planner.js';
import demo from '../demo.js';

const date=W.demoDate;
function tiny() {
  const db=demo();
  db.logs=[];
  db.people=[{id:61,name:'甲',site:'中央厨房',hired:true,skills:['配餐打包','理货补货'],expiry:date,start:'06:00',end:'22:00'},
    {id:62,name:'乙',site:'中央厨房',hired:true,skills:['配餐打包'],expiry:date,start:'06:00',end:'22:00'}];
  db.shifts=[{id:201,site:'中央厨房',role:'配餐打包',date,start:'08:00',end:'12:00',count:1,people:[]},
    {id:202,site:'生鲜门店',role:'理货补货',date,start:'12:29',end:'16:00',count:1,people:[]}];
  return db;
}
const assign=(id,pid,reviewed=false)=>({type:'assign',id,pids:[pid],reviewed});
const measures=p=>[p.gap,p.conflicts,p.cross,p.moved];
test('原表对照：全日补齐，标出额外跨点代价，原班保持不变',()=>{
  const db=demo(), before=JSON.stringify(db);
  const {local,global,groups,limited}=P.compare(db,date,101);
  assert.deepEqual(measures(local),[1,0,2,0]);
  assert.deepEqual(measures(global),[0,0,4,0]);
  assert.equal(limited,false);
  assert.deepEqual(P.impact(db,groups,db.shifts[0],[22]),[]);
  const losses=P.impact(db,groups,db.shifts[0],[22,23]);
  assert.deepEqual(losses.map(x=>[x.s.id,x.before,x.left]),[[103,1,0]]);
  assert.equal(JSON.stringify(db),before);
  const x=W.change(db,{type:'applyPlan',date,rows:global.rows});
  assert.equal(W.daily(x,date).gap,0);
  for(const s of db.shifts) assert.ok(s.people.every(pid=>W.getShift(x,s.id).people.includes(pid)));
  assert.deepEqual(W.getShift(x,103).people,[7,8,23]);
  assert.equal(P.compare(x,date).needed,0);
  const next=P.compare(db,'2026-12-16');
  assert.deepEqual(measures(next.local),[0,0,2,0]);
  assert.deepEqual(measures(next.global),[0,0,0,0]);
});
test('独立样本：29 分钟转场造成争用，改为 30 分钟可连排，合排还要重算工时',()=>{
  const db=tiny();
  let x=P.compare(db,date,201);
  assert.deepEqual([x.local.gap,x.global.gap],[1,0]);
  assert.match(P.impact(db,x.groups,db.shifts[0],[61])[0].lost[0].reason,/仅 29/);
  db.shifts[1].start='12:30';
  x=P.compare(db,date,201);
  assert.equal(x.local.gap,0);
  assert.deepEqual(x.local.rows.map(x=>x.pid),[61,61]);
  db.rules.limit=8;
  x=P.compare(db,date,201);
  assert.deepEqual([x.local.gap,x.global.gap],[1,0]);
  assert.match(P.impact(db,x.groups,db.shifts[0],[61])[0].lost[0].reason,/合排/);
  assert.ok(P.compare(db,date,201,1).limited);
  db.people.pop();
  assert.equal(P.compare(db,date).global.gap,1);
});
test('超限禁止，临近和恰好达到须复核，过期待审或变更后的方案整批拒绝',()=>{
  const db=tiny();
  db.rules.limit=4;
  assert.throws(()=>W.change(db,assign(201,61)),/复核/);
  assert.throws(()=>W.change(db,assign(202,61)),/复核/);
  assert.doesNotThrow(()=>W.change(db,assign(201,61,true)));
  assert.equal(P.compare(db,date).global.gap,2);
  db.rules.limit=3;
  assert.throws(()=>W.change(db,assign(201,61,true)),/超过周期上限/);
  db.rules.limit=40;
  const cmd={type:'applyPlan',date,rows:P.compare(db,date).global.rows};
  const last=cmd.rows.at(-1);
  W.getPerson(db,last.pid).expiry='2026-12-14';
  assert.throws(()=>W.change(db,cmd),/过期/);
  assert.ok(db.shifts.every(s=>!s.people.length));
  assert.throws(()=>W.change(db,{...cmd,date:'2026-12-16'}),/其他日期/);
});
test('小规模组合穷举作为独立对照，允许空岗和一人多个相邻班',()=>{
  for(let t=0;t<24;t++){
    const db=tiny();
    db.shifts[0].count=1+t%2;
    db.shifts[1].start=['11:30','12:10','12:30'][t%3];
    db.shifts.push({...db.shifts[0],people:[],id:203,start:'16:30',end:'18:00',count:1});
    db.rules.limit=[6,8,12,40][t%4];
    if(t%5===0) db.people[1].skills.push('理货补货');
    const edges=db.shifts.flatMap(s=>db.people.map(p=>[s.id,p.id]));
    let best=[0,Infinity];
    for(let mask=0;mask<2**edges.length;mask++){
      let testDb=db,count=0,cross=0,ok=true;
      for(const [i,[id,pid]] of edges.entries()) if(mask & (1<<i)){
        try {testDb=W.change(testDb,assign(id,pid));}
        catch {ok=false;break;}
        count++;
        if(W.getShift(db,id).site!==W.getPerson(db,pid).site) cross++;
      }
      if(ok && (count>best[0] || (count===best[0] && cross<best[1]))) best=[count,cross];
    }
    const {global,limited}=P.compare(db,date);
    assert.equal(limited,false);
    assert.deepEqual([global.rows.length,global.cross],best);
  }
});

test('存量超限与新增风险分列，点位转场按方向与最早到达时刻复核',()=>{
  const db=demo();
  assert.deepEqual(W.audit(db,date).map(x=>x.p.id).sort((a,b)=>a-b),[1,11,15]);
  const a=tiny();
  a.shifts[1].start='12:30';
  const scheduled=[assign(201,61),assign(202,61)].reduce(W.change,a);
  const route='中央厨房 → 生鲜门店';
  assert.deepEqual(W.audit(scheduled,date),[]);
  const rule=(db,extra)=>W.change(db,{type:'rules',rules:{...db.rules,extra}});
  const changed=rule(scheduled,{[route]:10});
  const rows=W.audit(changed,date);
  assert.equal(rows.length,2);
  for(const x of rows) assert.match(x.reasons.join(),/40 分钟.*仅 30.*12:40/);
  assert.equal(W.audit(rule(changed,{'生鲜门店 → 中央厨房':10}),date).length,0);
  assert.equal(W.daily(changed,date).gap,0);
  assert.throws(()=>rule(a,{[route]:-1}),/额外转场/);
  assert.throws(()=>rule(a,{'未知':80}),/额外转场/);
  const now=P.compare(rule(a,{[route]:10}),date,201);
  assert.deepEqual([now.local.gap,now.global.gap],[1,0]);
  assert.equal(now.global.rows.find(r=>r.id===201).pid,62);
});
