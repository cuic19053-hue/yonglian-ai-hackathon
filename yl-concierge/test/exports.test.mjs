import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import C from '../core.js'

const sandbox={window:{},YL:C,atob,Uint8Array}
runInNewContext(readFileSync(new URL('../exports.js',import.meta.url),'utf8'),sandbox)
const out=sandbox.window.Out
const r=C.parse(C.samples[0][1]).req
const plan=C.route(r),q=C.quote(r,plan,{},C.cheapest(C.pricing(r,plan)),12)
const d={r,title:'合成演示<团>',id:'YL-SAMPLE',rate:12,quoted:true,
  roster:C.assign(C.mockRoster(r),r),
  meet:{place:'虚构集合点',code:'DEMO-1',time:'08:40',guide:'虚构领队'}}
test('五份材料同时使用本次名单，按人生成应急联络卡，包装另含两张 CSV',()=>{
  const files=out.materials(d,plan,q)
  assert.equal(files.length,7)
  for(const [name,html] of files.slice(0,5)){
    assert.match(name,/\.html$/)
    assert.match(html,/合成数据演示/)
    assert.match(html,/合成演示&lt;团&gt;/)
    assert.doesNotMatch(html,/<script|https?:\/\//)
  }
  assert.match(files[0][1],/虚构集合点/)
  assert.match(files[2][1],/201/)
  assert.match(files[3][1],/南街画舫码头/)
  assert.equal(files[4][1].match(/class="contact"/g).length,12)
  assert.equal(files[5][1].trim().split('\r\n').length,13)
  assert.equal(files[6][1].trim().split('\r\n').length,7)
  d.roster.forEach(row=>assert.ok(files[4][1].includes(row.contact)))
})
test('客户报价不泄漏供应单价、成本或名单，试算稿有明确状态',()=>{
  const [[,client],[,internal]]=out.quoteFiles({...d,quoted:false},plan,q)
  assert.match(client,/9,387.39/)
  assert.match(client,/内部试算/)
  assert.doesNotMatch(client,/港城旅行车队|8381|8,381|YL-01/)
  assert.match(internal,/港城旅行车队/)
  assert.match(internal,/8381.60/)
})
test('对账包关联正确的二进制附件和费用行',()=>{
  const entries=[{cat:0,vendor:'云航',date:r.date,cost:180000,bill:180000,no:'FC-101',files:[{hash:'abc',data:'AAEC/w==',name:'../伪造名.pdf',ext:'pdf'}],note:'模拟'}]
  const result=out.settlement({...d,entries},q,C.reconciliation(entries,q))
  assert.equal(result[3][0],'附件/1-1.pdf')
  assert.match(result[2][1],/附件\/1-1.pdf/)
  assert.deepEqual([...result[3][1]],[0,1,2,255])
  assert.match(result[0][1],/尚未结算/)
})
test('CSV 处理换行、引号及公式前缀，HTML 转义特殊字符',()=>{
  const raw=C.csv([['a"b','甲\n乙','=1+2','  +1','@SUM(A1)',-2]])
  assert.equal(raw,'\ufeff"a""b","甲\n乙","\'=1+2","\'  +1","\'@SUM(A1)","-2"')
  assert.equal(C.escape('<img src="a">&'), '&lt;img src=&quot;a&quot;&gt;&amp;')
})
test('ZIP 包名、目录、CRC32 与 UTF-8 中文文件可按字节回读',async()=>{
  assert.equal(C.crc32(C.encode('123456789')),0xcbf43926)
  const files=out.materials(d,plan,q)
  const buf=Buffer.from(await C.zip(files).arrayBuffer())
  let offset=0
  for(const [name,content] of files){
    assert.equal(buf.readUInt32LE(offset),0x04034b50)
    assert.equal(buf.readUInt16LE(offset+6),0x800)
    const len=buf.readUInt16LE(offset+26),size=buf.readUInt32LE(offset+18)
    const start=offset+30+len
    assert.equal(buf.subarray(offset+30,start).toString(),name)
    const data=buf.subarray(start,start+size)
    assert.equal(data.toString(),content)
    assert.equal(buf.readUInt32LE(offset+14),C.crc32(data))
    offset=start+size
  }
  assert.equal(buf.readUInt32LE(offset),0x02014b50)
  assert.equal(buf.readUInt32LE(buf.length-22),0x06054b50)
  assert.equal(buf.readUInt16LE(buf.length-12),files.length)
  assert.equal(buf.readUInt32LE(buf.length-6),offset)
})
