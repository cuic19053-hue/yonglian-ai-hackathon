import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../core.js';
import P from '../planner.js';
import D from '../dispatch.js';
import demo from '../demo.js';

test('同一候选跨点冲突与可接续转场分开，查看试选不写入',()=>{
  const db=demo(),before=JSON.stringify(db);
  for(const {s,pool} of P.openings(db,W.demoDate)){
    for(const {p} of pool){
      const view=D.inspect(db,s,[p.id]);
      const withPerson=W.change(db,{type:'assign',id:s.id,pids:[p.id]});
      for(const other of view.groups.filter(g=>g.s.id!==s.id)){
        const after=W.candidates(withPerson,other.s).filter(c=>!c.reasons.length && c.alert==='正常');
        const change=view.losses.find(r=>r.s.id===other.s.id);
        assert.equal(change?.left??other.pool.length,after.length);
        if(change) assert.ok(view.links.some(r=>r.s.id===other.s.id && r.pid===p.id && r.reason));
      }
    }
  }
  const plan=P.compare(db,W.demoDate,db.shifts[0].id);
  for(const key of ['local','global']){
    for(const loss of D.effects(db,plan.groups,plan[key])){
      assert.equal(loss.unfilled,plan[key].missing.find(m=>m.s.id===loss.s.id)?.count??0);
    }
  }
  assert.equal(JSON.stringify(db),before);
});
test('午夜邻班按日期计算间隔，方向缓冲影响分钟，前夜晚走改变次日余量',()=>{
  const db=demo(),date=W.demoDate,day=W.addDays(date,1);
  const a={date,id:1,site:'中央厨房',role:'配餐打包',start:'22:00',end:'02:00',overnight:true,count:1,people:[22]};
  const b={date:day,id:2,site:'生鲜门店',role:'理货补货',start:'02:30',end:'04:00',count:1,people:[22]};
  db.shifts=[a,b];db.logs=[];
  assert.equal(D.inspect(db,b).links[0].margin,0);
  db.rules.extra={'中央厨房 → 生鲜门店':12};
  assert.equal(D.interval(db,b,a).margin,-12);
  assert.equal(D.interval(db,a,{...b,start:'01:45'}).overlap,15);
  db.logs=[{...a,kind:'work',shiftId:a.id,id:3,pid:22,rate:24,end:'02:10',rest:0,bank:0,nextRest:0,nextBank:0}];
  assert.equal(D.inspect(db,b).links[0].margin,-22);
  assert.equal(D.inspect(db,a).links[0].margin,-22);
  db.logs.push({...b,kind:'work',shiftId:b.id,id:4,pid:22,rate:23,start:'02:25',rest:0,bank:0});
  assert.equal(D.inspect(db,a).links[0].margin,-27);
  assert.equal(D.inspect(db,b).links[0].margin,-27);
  assert.equal(W.itinerary(db,22,day).active[1].trip.gap,15);
  const chart=D.scale(a,b);
  assert.ok(chart.axis.some(x=>x.midnight));
  assert.ok(chart.bars[0].x+chart.bars[0].width<chart.bars[1].x);
  assert.ok(chart.band.width>0);
});
test('转场充足仍可能因合排触发工时预警，不能标成可连排',()=>{
  const db=demo(),date=W.demoDate;
  db.shifts=[{date,id:1,site:'中央厨房',role:'配餐打包',start:'08:00',end:'12:00',people:[],count:1},
    {date,id:2,site:'生鲜门店',role:'理货补货',start:'12:31',end:'16:31',people:[],count:1}];
  db.logs=[];db.rules.limit=9;
  const view=D.inspect(db,db.shifts[0],[22]);
  const link=view.links.find(r=>r.pid===22);
  assert.equal(link.margin,1);
  assert.equal(link.reason,'合排触发工时预警');
  assert.ok(view.losses.some(r=>r.lost.some(t=>t.pid===22)));
});
