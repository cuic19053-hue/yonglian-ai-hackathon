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
test('打印续页重复团号、标题和版本，外部输入不能进入页眉样式',()=>{
  const group={...d,docs:true,batch:'C890FF01',qRev:2,mRev:3}
  const files=out.materials(group,plan,q)
  for(const [i,[,html]] of files.slice(0,5).entries()){
    const header=html.split('@page')[1].split('@media')[0]
    assert.ok(header.includes(out.names[i]))
    assert.match(header,/YL-SAMPLE.*C890FF01-Q02-M03/)
    assert.match(header,/counter\(page\).*counter\(pages\)/)
    assert.doesNotMatch(header,/合成演示|林小禾|花生/)
  }
  const [[,html]]=out.quoteFiles({...group,id:'YL</style><script>"'},plan,q)
  assert.equal(html.match(/<\/style>/g).length,1)
  assert.doesNotMatch(html,/<script>|Q02-M03/)
})

test('团员包仅含两份同版正文，禁止混入名单、接待备注、内部价格或试算稿',()=>{
  const group={...d,docs:true,batch:'ABCED001',qRev:1,mRev:1}
  const all=out.materials(group,plan,q),visible=out.guestFiles(group,plan,q)
  assert.equal(visible.length,2)
  assert.equal(visible[0][1],all[0][1])
  assert.equal(visible[1][1],all[3][1])
  for(const [file,body] of visible){
    assert.match(file,/ABCED001-Q01-M01/)
    assert.doesNotMatch(body,/花生|林小禾|YL-01|9387|成本|预算|¥/)
  }
  assert.throws(()=>out.guestFiles({...group,docs:false},plan,q),/确认/)
})
test('本地材料核对按内容区分接收人、旧版、替换、重复、缺件和多余文件',async()=>{
  const group={...d,docs:true,batch:'ABCED001',qRev:1,mRev:1,versions:[{q:1,m:1,time:'2026-12-17T02:31:19Z'}]}
  const all=out.materials(group,plan,q),guest=out.guestFiles(group,plan,q)
  const pack=list=>new File([out.materialZip(group,list)],'人工改名.zip')
  const files=all.map(([name,value])=>new File([value],name))
  const verify=(items,scope='internal')=>out.verifyFiles(group,plan,q,scope,items)
  assert.ok((await verify([pack(all)])).ok)
  assert.ok((await verify([pack(guest)],'guest')).ok)
  assert.match((await verify([pack(all)],'guest')).issues.join(),/勿转给团员/)
  assert.match((await verify([pack(guest)])).issues.join(),/缺少内部/)
  assert.ok((await verify(files)).ok)
  assert.ok((await verify([files[3],files[0]],'guest')).ok)
  const wrong=await verify([...files.slice(0,4),files[0],new File(['内容已变'],files[4].name),...files.slice(5)])
  assert.equal(wrong.matched,6)
  assert.equal(wrong.missing.join(),'应急联络卡')
  assert.equal(wrong.issues.length,2)
  assert.match(wrong.issues.join(),/重复.*不符/)
  assert.equal((await verify([...files],'guest')).issues.length,5)
  const other={...group,batch:'ABCED002'}
  assert.equal((await verify([pack(out.materials(other,plan,q))])).ok,false)
  await assert.rejects(verify([pack(guest),files[0]]),/一个/)
  await assert.rejects(verify([new File(['空'],'其他.pdf')]),/ZIP/)
  assert.throws(()=>out.materialZip({...group,mRev:2},all),/本版/)
})
