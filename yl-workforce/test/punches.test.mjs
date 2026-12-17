import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../core.js';
import demo from '../demo.js';

const date=W.demoDate, pid=22, shiftId=101;
const part=(start,end,day=date,overnight=false)=>({date:day,start,end,overnight});
const segments=[part('08:00','10:00'),part('10:30','14:00')];
const work={type:'work',pid,shiftId,segments,rest:15,bank:60,ref:'合成补卡',verified:true};
const save={...work,type:'savePunch',segments:[segments[0],part('10:30','')]};
const span={type:'work',pid,shiftId,date,start:'08:00',end:'14:00',rest:15,bank:60};
const post=(db,...cmds)=>cmds.reduce(W.change,db);
function single(day=date,patch={}) {
  const db=demo();
  db.people=[{...W.getPerson(db,pid),...(patch.overnight?{start:'20:00',end:'08:00',overnight:true}:{})}];
  db.logs=[];db.shifts=[];db.serial=100;
  return post(db,{type:'demand',date:day,start:'08:00',end:'14:00',site:'中央厨房',role:'配餐打包',count:1,...patch},
    {type:'assign',id:shiftId,pids:[pid]});
}
function totals(db,day=date){
  const {actual,planned,paid,balance,cents}=W.statement(db,pid,W.periodOf(db,day));
  return [actual,planned,paid,balance,cents];
}
test('缺上班、缺下班和整班无卡均可暂存，不改工时、余额、计薪或回执，不能被试排或普通考勤覆盖',()=>{
  const initial=single();
  let db=initial;
  for(const rows of [[part('','')],[part('','10:00')],save.segments]){
    db=W.change(db,{...save,segments:rows});
    db=JSON.parse(JSON.stringify(db));
    assert.deepEqual(W.punchDraft(db,shiftId,pid).segments,rows);
    assert.deepEqual(totals(db),[0,360,0,0,0]);
    assert.equal(W.movable(db,db.shifts[0],pid),false);
    assert.deepEqual(db.shifts,initial.shifts);
    assert.throws(()=>W.change(db,{type:'unassign',id:shiftId,pid}),/暂存/);
    assert.throws(()=>W.change(db,span),/补卡/);
    assert.throws(()=>W.change(db,{...work,segments:rows}),/缺/);
  }
  assert.equal(db.punchDrafts.length,1);
  assert.equal(db.punchNotes.length,3);
  const x=W.change(db,{type:'voidPunch',pid,shiftId,ref:'误录'});
  assert.equal(W.movable(x,x.shifts[0],pid),true);
  assert.equal(x.punchNotes.at(-1).voided,db.punchDrafts[0].id);
  assert.deepEqual(totals(x),totals(initial));
});
test('同输入首末跨度和实际分段相差 30 分钟，整班补卡只结转一次，纠错保留原价，撤销恢复计划',()=>{
  assert.deepEqual(totals(W.change(single(),span)),[345,0,285,60,11400]);
  const draft=W.change(single(),save);
  assert.throws(()=>W.change(draft,{...work,verified:false}),/核对/);
  assert.throws(()=>W.change(draft,{...work,ref:' '}),/凭据/);
  const db=W.change(draft,work);
  assert.equal(db.punchDrafts.length,0);
  assert.equal(db.logs[0].draftId,draft.punchDrafts[0].id);
  assert.deepEqual(totals(db),[315,0,255,60,10200]);
  assert.equal(W.duration(db.logs[0]),315);
  assert.equal(W.ledger(db).length,1);
  assert.throws(()=>W.change(db,work),/重复/);
  assert.throws(()=>W.change(db,save),/待考勤/);
  const id=db.logs[0].id;
  assert.throws(()=>W.change(db,{...span,type:'correct',id,ref:'错'}),/分段/);
  db.rules.rates['配餐打包']=50;
  const corrected=W.change(db,{...work,type:'correct',id,reviewRest:true,segments:[segments[0],part('10:45','14:00')]});
  assert.deepEqual(totals(corrected),[300,0,240,60,9600]);
  assert.equal(corrected.logs.length,1);
  assert.equal(corrected.logs[0].id,id);
  assert.deepEqual(corrected.revisions[0].before.segments,segments);
  assert.deepEqual(totals(W.change(corrected,{type:'undo',id})),[0,360,0,0,0]);
  const old=W.change(single(),span);
  assert.deepEqual(totals(W.change(old,{...work,type:'correct',id:old.logs[0].id,reviewRest:true})),totals(db));
});
test('交叉、重复、倒序、跨班拼接、虚增扣休和转休均拒绝，后续兑付不能透支',()=>{
  const db=W.change(single(),save);
  for(const rows of [[],segments.slice().reverse(),[segments[0],segments[0]],
    [segments[0],part('09:59','11:00')],[segments[0],part('15:00','16:00')],
    [segments[0],part('09:00','10:00','2026-12-16')]]){
    assert.throws(()=>W.change(db,{...work,segments:rows}));
  }
  assert.throws(()=>W.change(db,{...work,rest:330}),/休息/);
  assert.throws(()=>W.change(db,{...work,bank:316}),/转调休/);
  const used=post(db,work,{type:'leave',pid,date,start:'15:00',end:'16:00'});
  assert.deepEqual(totals(used),[315,0,315,0,12600]);
  assert.throws(()=>W.change(used,{...work,type:'correct',id:used.logs[0].id,bank:59}),/不足/);
  assert.equal(used.logs.length,2);
  assert.equal(db.punchDrafts.length,1);
});
test('跨周期三段含一段过午夜，每日只扣一次，空档跨午夜不借用另一日的转休',()=>{
  const a='2026-12-16',b='2026-12-17';
  const db=single(a,{start:'22:00',end:'04:00',overnight:true});
  const night={...work,rest:5,bank:10,nextRest:10,nextBank:50,
    segments:[part('22:00','23:00',a),part('23:30','01:00',a,true),part('01:30','04:00',b)]};
  const x=W.change(db,night);
  assert.deepEqual(totals(x,a),[85,0,75,10,3000]);
  assert.deepEqual(totals(x,b),[200,0,150,60,6000]);
  assert.equal(W.duration(x.logs[0]),285);
  assert.equal(W.parts(x.logs[0])[0].pieces.at(-1).end,'24:00');
  assert.throws(()=>W.change(db,{...night,bank:86}),/2026-12-16/);
  assert.throws(()=>W.change(db,{...night,nextRest:210}),/2026-12-17/);
  const gap={...night,segments:[part('22:00','23:30',a),part('00:30','04:00',b)]};
  const y=W.change(db,gap);
  assert.deepEqual(totals(y,a),totals(x,a));
  assert.deepEqual(totals(y,b),totals(x,b));
  const late={...night,segments:[part('00:30','04:00',b)]};
  assert.throws(()=>W.change(db,late),/开班日/);
  const z=W.change(db,{...late,rest:0,bank:0});
  assert.deepEqual(totals(z,a),[0,0,0,0,0]);
  assert.deepEqual(totals(z,b),[200,0,150,50,6000]);
});
test('独立样本每小时 23 元，两次各一分钟按同班同日合计到分，避免逐段少一分',()=>{
  const db=single(date,{site:'生鲜门店',role:'理货补货'});
  const x=W.change(db,{...work,rest:0,bank:0,segments:[part('08:00','08:01'),part('09:00','09:01')]});
  assert.deepEqual(totals(x),[2,0,2,0,77]);
});
test('同来源调休分次兑付的取整差异仅作对照，不跨来源日或周期拼接，不调金额',()=>{
  const leave=(start,end,day=date)=>({type:'leave',pid,date:day,start,end});
  for(const [rate,each,combined] of [[23,38,77],[25,42,83],[24,40,80]]){
    const db=single(date,{site:'生鲜门店',role:'理货补货'});
    db.rules.rates['理货补货']=rate;
    const x=W.change(db,{...work,rest:0,bank:2,segments:[part('08:00','08:01'),part('09:00','09:01')]});
    const statement=n=>W.statement(n,pid,W.periodOf(n,date));
    const once=statement(W.change(x,leave('15:00','15:02')));
    const twice=statement(post(x,leave('15:00','15:01'),leave('16:00','16:01')));
    assert.deepEqual([once.cents,once.paid,once.balance,once.rounding],[combined,2,0,[]]);
    assert.deepEqual([twice.cents,twice.paid,twice.balance],[2*each,2,0]);
    if(2*each!==combined){
      assert.equal(twice.rounding[0].combined,combined);
      assert.equal(twice.rounding[0].source,x.logs[0].id);
      assert.equal(twice.rounding[0].items.length,2);
    } else assert.deepEqual(twice.rounding,[]);
    const split=post(x,leave('15:00','15:01'),leave('16:00','16:01','2026-12-17'));
    assert.deepEqual(statement(split).rounding,[]);
    assert.deepEqual(W.statement(split,pid,W.periodOf(split,'2026-12-17')).rounding,[]);
  }
  const night=single(date,{start:'22:00',end:'04:00',overnight:true});
  night.rules.rates['配餐打包']=23;
  const next=W.addDays(date,1);
  const used=post(night,{...work,segments:[part('23:59','00:01',date,true)],rest:0,bank:1,nextRest:0,nextBank:1},
    leave('09:00','09:02',next));
  assert.deepEqual(W.statement(used,pid,W.periodOf(used,date)).rounding,[]);
});
test('已把离岗合并填入休息的旧单拆段，明确核对后不重复扣休，原兑付金额不变',()=>{
  const db=post(single(),{...span,rest:45},{type:'leave',pid,date,start:'16:00',end:'17:00'});
  const update={...work,type:'correct',id:db.logs[0].id};
  assert.throws(()=>W.change(db,{...update,rest:45}),/重复扣除/);
  const x=W.change(db,{...update,reviewRest:true});
  assert.deepEqual(totals(x),[315,0,315,0,12600]);
  assert.deepEqual(totals(x),totals(db));
  assert.equal(x.reallocations,undefined);
  const risk=W.punchReview(x.shifts[0],x.logs.find(l=>l.kind==='work'),db.logs[0]);
  assert.deepEqual([risk.span,risk.gap,risk.gross,risk.oldRest,risk.rest],[360,30,330,45,15]);
});
test('跨日错配必须核实，下班时刻修正后无额外分钟。重叠和转场不可用复核跳过',()=>{
  const db=single();
  const wrong={...work,segments:[part('08:00','07:59',date,true)],nextRest:0,nextBank:0};
  assert.throws(()=>W.change(db,{...span,end:'07:59',overnight:true,nextRest:0,nextBank:0}),/分段与补卡/);
  assert.throws(()=>W.change(db,wrong),/跨日下班卡/);
  assert.deepEqual(totals(db),[0,360,0,0,0]);
  const draft=W.change(db,{...wrong,type:'savePunch'});
  const corrected=W.change(draft,{...work,segments:[part('08:00','14:00')]});
  assert.deepEqual(totals(corrected),totals(W.change(db,span)));
  const second=W.change(db,{type:'demand',date,site:'生鲜门店',role:'理货补货',start:'14:30',end:'15:30',count:1});
  const x=W.change(second,{type:'assign',id:second.serial,pids:[pid]});
  assert.throws(()=>W.change(x,{...wrong,reviewDate:true}),/冲突/);
  assert.throws(()=>W.change(x,{...work,segments:[segments[0],part('10:30','14:01')]}),/转场/);
});
test('独立逐格核算午夜前后 255 种打卡组合，含只到次日、恰好午夜、空档和相邻日',()=>{
  const a='2026-12-16',b='2026-12-17';
  const db=single(a,{start:'22:00',end:'04:00',overnight:true});
  db.rules.rates['配餐打包']=23.15;
  // 每格 15 分钟，逐格计数为独立预期。输入则将相邻格合并为一个打卡对。
  const clocks=['23:00','23:15','23:30','23:45','00:00','00:15','00:30','00:45','01:00'];
  for(let mask=1;mask<256;mask++){
    const bits=Array.from({length:8},(_,i)=>(mask>>i)&1);
    const counts=[bits.slice(0,4),bits.slice(4)].map(day=>day.filter(Boolean).length);
    const rows=[];
    for(let i=0;i<8;){
      if(!bits[i]){i++;continue;}
      const first=i;
      while(bits[i]) i++;
      rows.push(part(clocks[first],clocks[i],first<4?a:b,first<4 && i>=4));
    }
    const rest=counts[0]?3:0,bank=counts[0]?7:0,nextRest=counts[1]?4:0,nextBank=counts[1]?8:0;
    const result=W.change(db,{...work,segments:rows,rest,bank,nextRest,nextBank});
    for(const day of [0,1]){
      const actual=counts[day]*15-(day?nextRest:rest),paid=actual-(day?nextBank:bank);
      const cents=Math.floor((paid*2315+30)/60);
      assert.deepEqual(totals(result,day?b:a),[actual,0,paid,bank+(day?nextBank:0),cents],String(mask));
    }
    assert.equal(W.duration(result.logs[0]),15*(counts[0]+counts[1])-rest-nextRest);
  }
});
