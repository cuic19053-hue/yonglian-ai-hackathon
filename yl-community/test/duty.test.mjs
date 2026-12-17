import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../core.js';

const check = {action:'人工核实',confirm:true,result:'在岗已核实',note:'已现场核对'};
const inspect = {action:'巡检',result:'需核实',note:'交接册缺页'};
const info = db=>C.shiftInfo(db.shifts[3],db.now);
const act = (db,f)=>C.duty(db,'BG-4',f);

test('同一班次逐条核实，转交不结案，撤销与申诉均保留原记录',()=>{
  const db=C.seed();
  assert.equal(C.nextAlert(db),db.now+6);
  db.now+=15;
  act(db,{action:'签到',note:'补签'});
  act(db,inspect);
  assert.deepEqual(info(db).outstanding.map(i=>i.key),['迟报','巡检 #2']);
  for(const f of [check,{...check,issue:'巡检 #3'},{...check,issue:'迟报',result:'现场问题已处理'}])
    assert.throws(()=>act(db,f));
  act(db,{...check,issue:'巡检 #2',result:'已交主管跟进'});
  act(db,{...check,issue:'迟报'});
  assert.equal(info(db).outstanding.length,1);
  assert.equal(info(db).outstanding[0].escalated,true);
  act(db,{...check,result:'信息不足'});
  assert.match(info(db).reason,/主管跟进中/);
  act(db,{...check,result:'现场问题已处理'});
  assert.equal(info(db).alarm,false);
  const copy=JSON.parse(JSON.stringify(db));
  act(copy,{...check,action:'撤销核实',issue:'迟报',note:'记录需更正'});
  act(copy,{...check,action:'登记申诉',issue:'巡检 #2',note:'提供补充凭据'});
  assert.equal(info(copy).outstanding.length,2);
  assert.equal(copy.shifts[3].log.length,db.shifts[3].log.length+2);
  assert.equal(copy.shifts[3].signed,db.now);
  assert.throws(()=>act(copy,{...check,action:'撤销核实',issue:'迟报'}));
});

test('多次同分钟巡检独立留痕，正常巡检不抵销，跨日仍可答复',()=>{
  const db=C.seed();
  act(db,inspect);
  act(db,{...inspect,note:'通道待核实'});
  act(db,{...inspect,result:'现场正常'});
  act(db,{...check,issue:'巡检 #1'});
  assert.equal(info(db).outstanding[0].text,'通道待核实');
  db.now+=1440;
  assert.equal(info(db).outstanding.length,2);
  assert.equal(C.nextAlert(db),null);
  act(db,{...check,issue:'巡检 #2'});
  act(db,check);
  assert.equal(info(db).alarm,false);
});

test('旧日志兼容与短班次、追补排班的首次可见时间',()=>{
  const db=C.seed(), x=db.shifts[3];
  delete x.created;
  act(db,inspect);
  x.log.push({at:db.now,action:'人工核实',result:'在岗已核实',text:'旧结论'});
  db.now+=6;
  assert.deepEqual(info(db).outstanding.map(i=>i.key),['迟报']);
  x.log.push({at:db.now,action:'人工核实',result:'已交主管跟进',text:'旧转交'});
  assert.equal(info(db).outstanding[0].escalated,true);
  const schedule=(start,end)=>C.schedule({now:db.now,shifts:[]},{post:C.posts[0],person:C.staff[0],day:'2026-12-15',start,end});
  const y=schedule('10:36','10:39'), z=schedule('09:00','10:39');
  assert.equal(C.alertAt(y),y.end);
  assert.equal(C.alertAt(z),db.now);
  assert.equal(C.shiftInfo(z,db.now).alarm,true);
  assert.equal(C.shiftInfo(y,y.end-1).alarm,false);
});

test('迟报与补签不产生到场任务；人工安排、撤回、转交与现场回执分开',()=>{
  const db=C.seed();
  db.now+=15;
  act(db,{action:'签到',note:'迟报补签'});
  assert.equal(info(db).visits.length,0);
  assert.equal(info(db).outstanding[0].firstAt,undefined);
  assert.throws(()=>act(db,{...check,result:'撤销到场安排'}));
  const visit={...check,result:'需到场复核',note:'电话未核实，准备到场'};
  act(db,visit);
  assert.throws(()=>act(db,visit));
  db.now+=15;
  act(db,{...check,result:'已交主管跟进'});
  assert.equal(info(db).visits.length,1);
  assert.equal(info(db).visits[0].firstAt-info(db).visits[0].at,9);
  assert.equal(info(db).visits[0].visit.text,visit.note);
  assert.throws(()=>act(db,check),/到场/);
  act(db,{...check,result:'撤销到场安排',note:'纠正误选'});
  assert.equal(info(db).visits.length,0);
  assert.equal(info(db).alarm,true);
  act(db,visit);
  act(db,{...check,site:true});
  assert.equal(info(db).alarm,false);
  assert.equal(info(db).visits.length,0);
  assert.equal(db.shifts[3].log.at(-1).site,true);
  db.now+=60;
  act(db,{...check,action:'登记申诉'});
  assert.equal(info(db).outstanding[0].reopened,db.now);
  assert.equal(info(db).visits.length,0);
});
