import test from 'node:test'
import assert from 'node:assert/strict'
import core from '../core.js'
globalThis.TourCore=core
globalThis.window={}
await import('../map.js')
await import('../lesson.js')
const {html}=window.Lesson

test('standalone offline output includes group rotations, budget, safety, fallback and all task cards',()=>{
  const d=core.examples()
  const r=core.plan(d)
  const out=html(d,r,core.rainPlan(d))
  assert.match(out,/合成示例.*须现场核验/)
  assert.match(out,/5904 元/)
  assert.match(out,/A 组路线示意图/)
  assert.doesNotMatch(out,/role="button"/)
  assert.match(out,/C 组 · 24 人/)
  assert.match(out,/雨天可改用/)
  assert.equal(out.match(/class="task"/g).length,r.order.length)
  for(const id of r.order)assert.ok(out.includes(d.sites.find(s=>s.id===id).task))
  assert.doesNotMatch(out,/https?:|<script|<link/)
})
test('user-entered markup is escaped and impossible rain alternatives explicitly marked',()=>{
  const d=core.examples()
  d.input.count=105
  d.ideas[0].method='<img src=x onerror=alert(1)>'
  d.cases[0].title='试验 & "记录"'
  const out=html(d,core.plan(d),core.rainPlan(d))
  assert.match(out,/&lt;img/)
  assert.match(out,/&amp; &quot;/)
  assert.match(out,/暂无可行雨案/)
  assert.doesNotMatch(out,/<img/)
})
test('rain-only stations receive extra cards, shared ones are printed once',()=>{
  const d=core.examples()
  d.input.budget=68
  const r=core.plan(d),rain=core.rainPlan(d)
  assert.ok(r.ok&&rain.result.ok)
  const out=html(d,r,rain)
  const ids=new Set([...r.order,...rain.result.order])
  assert.ok(ids.size>r.order.length)
  assert.match(out,/任务卡 雨备/)
  assert.equal(out.match(/class="task"/g).length,ids.size)
  for(const id of ids) assert.ok(out.includes(d.sites.find(s=>s.id===id).task))
})
