// A controlled variation of the bundled month. No data from the user's browser.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import '../core.js'
const F=globalThis.YLFinance
export const month='2026-11'
export const coverageScene=()=>{
  const b=F.sample(month)
  const missing=b.rows.filter(x=>x.data.shop==='科创园店'&&x.data.day===month+'-09')
  assert(missing.length>0)
  b.rows=b.rows.filter(x=>!missing.includes(x))
  const filename='03-零销售正确.csv'
  const source=F.sourceFile(filename,F.parseTable(readFileSync(new URL('../examples/补交演练/'+filename,import.meta.url),'utf8')))
  const rows=F.convert(source)
  const {shop,day,sku}=rows[0].data
  b.calendar={...F.calendarFor(month,'合成排班 · 原四店全月营业，北岸店仅 9 日营业',[
    ...b.calendar.shops,{shop,open:day.slice(-2),skus:sku}]),sample:true}
  const book=F.importPlan(b,rows,'append',month).book
  const calc=F.calculate(book,month)
  assert.equal(calc.coverage.missing,1)
  assert.equal(calc.coverage.zero,1)
  assert(calc.pending.some(r=>r.peers.length))
  const replacement=[F.keys.map(k=>F.fields[k][0]),...missing.map(r=>F.keys.map(k=>r.data[k]))].map(a=>a.join(',')).join('\n')
  return {book,calc,replacement,missing:missing[0].data,zero:rows[0].data}
}
