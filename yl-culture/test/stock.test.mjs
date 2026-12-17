import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../core.js';
import '../export.js';
const C=globalThis.YLCulture, X=globalThis.YLExport, date='2026-12-17';
function setup(state=C.seed(date)){
  return {
    get s(){return state},
    run(op,p){
      const {next,row}=C.transact(state,op,{owner:'模拟经办',note:'核对实物',...p},date);
      state=next;
      return row.id;
    },
    balance(id){
      const {available,out,repair,incoming}=C.ledger(state,id);
      assert.equal(incoming,available+out+repair);
      assert.equal(C.get(state,'items',id).available,available);
      return [available,out,repair];
    }
  };
}
test('三副借出、两副送修、分开归库与普通归还分别回到原借单和原演出',()=>{
  const a=setup(), {run}=a;
  const itemId=a.s.items[0].id,showId=a.s.shows[0].id;
  const loanId=run('stock',{type:'出库',itemId,qty:3,showId});
  const id=run('repair',{loanId,itemId,qty:2,showId:a.s.shows[1].id});
  const account=()=>C.repairAccount(a.s,C.get(a.s,'repairs',id));
  const todo=()=>C.pending(a.s).find(x=>x.id===id)?.op;
  assert.deepEqual(a.balance(itemId),[21,1,2]);
  assert.throws(()=>run('fix',{id,qty:3,amount:1}),/待验收/);
  run('fix',{id,qty:1,amount:'8.50'});
  assert.deepEqual(a.balance(itemId),[22,1,1]);
  assert.equal(todo(),'fix');
  const p={type:'归还',itemId,loanId,qty:1};
  run('stock',p);
  assert.throws(()=>run('stock',p),/未还数/);
  run('fix',{id,qty:1,mode:'验收待归库',amount:'2.10'});
  assert.equal(todo(),'receive');
  assert.equal(account().cost,1060);
  assert.deepEqual(a.balance(itemId),[23,0,1]);
  const checkId=account().checks[1].id;
  assert.throws(()=>run('receive',{id,qty:1,checkId:account().checks[0].id}),/已归还/);
  assert.throws(()=>run('receive',{id,qty:2,checkId}),/待归库/);
  assert.throws(()=>run('fix',{id,qty:1,amount:0}),/已完成验收/);
  run('receive',{id,qty:1,checkId,owner:'接班人'});
  assert.equal(todo(),undefined);
  assert.throws(()=>run('receive',{id,qty:1,checkId}),/已归还/);
  assert.deepEqual(a.balance(itemId),[24,0,0]);
  const b=C.loanAccount(a.s,C.get(a.s,'moves',loanId));
  assert.deepEqual([b.remaining,b.inRepair,b.returned,b.repaired],[0,0,1,2]);
  assert.ok(b.moves.every(m=>m.showId===showId));
  const exports=X.data(a.s,'2026');
  assert.equal(exports['维修验收'].filter(r=>r[1]===id).length,2);
  assert.deepEqual(exports['出入库流水'][1].slice(-3),[24,0,0]);
  assert.equal(exports['维修记录'][1][9],'10.60');
});
test('库存独立报修、退回返修、两张验收单交错归库和错批重试',()=>{
  const a=setup(C.empty()),{run}=a;
  const itemId=run('item',{name:'展灯',loc:'库房',unit:'盏'});
  run('stock',{itemId,qty:11,type:'入库'});
  const id=run('repair',{itemId,qty:7});
  const receive=(checkId,qty)=>run('receive',{id,qty,checkId});
  run('fix',{id,qty:4,mode:'退回返修'});
  run('fix',{id,qty:4,mode:'验收待归库',amount:0});
  run('fix',{id,qty:3,mode:'验收待归库',amount:'0.29'});
  assert.deepEqual(a.balance(itemId),[4,0,7]);
  const [reject,one,two]=a.s.repairs[0].checks.map(c=>c.id);
  assert.throws(()=>receive(reject,1),/验收单/);
  receive(two,2);
  receive(one,4);
  const before=JSON.stringify(a.s);
  assert.throws(()=>receive(one,1),/已归还/);
  assert.throws(()=>receive(two,2),/待归库/);
  assert.equal(JSON.stringify(a.s),before);
  assert.deepEqual(a.balance(itemId),[10,0,1]);
  receive(two,1);
  assert.deepEqual(a.balance(itemId),[11,0,0]);
  assert.equal(a.s.repairs[0].cost,29);
  const bad=structuredClone(a.s);
  bad.moves[0].checkId=one;
  assert.throws(()=>C.validate(bad),/归库不符/);
});
test('旧版合成账只读升级保留库存、工单和年评，不伪造旧验收单',()=>{
  const old=JSON.parse(readFileSync(new URL('./fixtures/v1.json',import.meta.url),'utf8'));
  const before=JSON.stringify(old),s=C.validate(old);
  assert.equal(JSON.stringify(old),before);
  assert.deepEqual(s.reviews,old.reviews);
  assert.equal(s.moves.length,old.moves.length);
  assert.equal(s.repairs[1].checks[0].legacy,true);
  assert.equal(s.repairs[1].checks[0].id,s.moves.find(m=>m.type==='维修归还').id);
  const a=setup(s);
  assert.deepEqual(a.balance('W0001'),[3,1,1]);
  a.run('fix',{id:'X0007',amount:0});
  assert.deepEqual(a.balance('W0001'),[4,1,0]);
  assert.deepEqual(C.validate(JSON.parse(JSON.stringify(a.s))),a.s);
  const bad=structuredClone(old);
  bad.moves=bad.moves.filter(m=>m.type!=='维修归还');
  assert.throws(()=>C.validate(bad),/缺少归库/);
});
