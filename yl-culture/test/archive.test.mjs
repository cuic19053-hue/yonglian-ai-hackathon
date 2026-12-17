import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../core.js';
import '../archive.js';
const C=globalThis.YLCulture,A=globalThis.YLArchive;
const today='2026-12-17';
const parse=s=>A.parse(JSON.stringify(s));
test('全量存档格式兼容旧版和带 BOM 导出，原文件未被修改',()=>{
  const file=readFileSync(new URL('./fixtures/v1.json',import.meta.url),'utf8');
  const original=A.parse(file);
  assert.deepEqual(original,C.validate(JSON.parse(file)));
  assert.deepEqual(parse(original),original);
  for(const date of ['2026-01-01','2026-12-30','2028-02-29']){
    const s=C.seed(date);
    assert.deepEqual(A.parse('\uFEFF'+JSON.stringify(s)),s);
  }
  assert.throws(()=>A.parse('{"broken"'),/JSON/);
});
test('导入拒绝损坏的库存、跨社重复评分、金额、活动、回访与快照',()=>{
  function reject(change,pattern){
    const s=C.seed(today);
    change(s);
    assert.throws(()=>parse(s),pattern);
  }
  reject(s=>{s.items[0].available++},/库存/);
  reject(s=>{s.charges[0].amount++},/收费/);
  reject(s=>{s.charges[0].serviceId=s.services.at(-1).id},/场次/);
  reject(s=>{s.ratings[0].memberId='H0000'},/未找到/);
  reject(s=>{s.ratings.push({...s.ratings[0],id:'P'+String(++s.seq).padStart(4,'0')})},/重复评价/);
  reject(s=>{s.tickets.find(t=>t.status==='已办结').history.at(-1).result='需跟进'},/回访结论/);
  reject(s=>{s.clubs[0].limit=0},/年度额度/);
  reject(s=>{s.events.find(e=>e.signs.length).signs.pop()},/签到/);
  reject(s=>{s.events.find(e=>e.settlement).settlement.spent++},/结项凭据/);
  reject(s=>{s.reviews[0].score++},/年评/);
  reject(s=>{s.reviews[0].basis.events[0].signs=[]},/年评/);
  reject(s=>{s.shows[0].id='invalid'},/单据编号/);
  reject(s=>{s.seq=2},/流水号/);
});
