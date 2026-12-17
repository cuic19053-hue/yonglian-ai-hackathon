// 可选验收。需要本地 Playwright 与 Chrome，使用全新无痕上下文。
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const root=resolve(__dirname,'..')
const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict')
const url=require('node:url').pathToFileURL(resolve(root,'index.html')).href
const server=http.createServer((req,res)=>{
  const name=req.url.slice('/yl-concierge/'.length)||'index.html'
  if(!req.url.startsWith('/yl-concierge/')||!['index.html','app.js','style.css','core.js','workflow.js','exports.js','handoff.js','waterside.svg','field.js','folio.js','folio.css','canal.svg','coach.js','coach-view.js','coach.css','muster.js','muster-view.js','muster.css'].includes(name)){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',({'js':'application/javascript','svg':'image/svg+xml','html':'text/html','css':'text/css'})[name.split('.').at(-1)]+'; charset=UTF-8');res.end(fs.readFileSync(resolve(root,name)))
})
;(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true})
const error=[]
try{
const page=await browser.newPage({viewport:{width:1280,height:800},acceptDownloads:true})
page.setDefaultTimeout(10000)
page.on('pageerror',err=>{console.log('ERROR',err);error.push(err)})
const act=a=>page.locator('[data-action="'+a+'"]').first().click()
const txt=s=>page.locator(s).innerText()
const has=async(s,str)=>{const actual=await txt(s);assert(actual.includes(str),s+' 缺少 '+str+'，读到 '+actual)}

const dl=async(a,path)=>{
 const p=page.waitForEvent('download');await act(a)
 let file=await p;console.log('DOWNLOAD',file.suggestedFilename())
 const bytes=fs.readFileSync(await file.path())
 assert(bytes.length>0)
 if(path.endsWith('.zip'))assert.equal(bytes.readUInt32LE(0),0x04034b50)
 return bytes
}
try{
await page.goto(url);
await act('extract');await act('confirmReq');await has('#work','江南农耕园');
await act('day:1');await has('#work','南街画舫码头')
await act('rain');await has('#work','雨天停开');await act('rain')
await act('replace:0');await page.locator('dialog [data-action^="swap"]:enabled').first().click()
await act('reroute');await act('accept')
await act('go:2');await has('.total','9,387.39')
await act('vendor:0:1');await has('.total','10,462.59')
await act('rates');await page.fill('[data-price="0-0"]','900');await act('accept');await act('cheap')
await page.fill('#rate','10');await has('.total','9,263.76')
;await act('quote');await act('accept')
const client=(await dl('clientQuote','客户报价单.html')).toString()
assert(!client.includes('港城旅行车队'))
assert(client.includes('9,263.76'))
await dl('quoteZip','报价.zip')
await act('go:3');await has('#docstate','通过')
await page.fill('[data-row="0"][data-k="room"]','202')
await has('#docstate','超员')
await act('import')
await page.fill('#bulk','虚构学员，儿童')
await act('accept')
await has('#msg','请按格式填写')
const ro=Array.from({length:12},(_,k)=>['虚构人员'+(k+1),k<8?'成人':'儿童','Z-'+k].join('\t'))
await page.fill('#bulk',ro.join('\n'))
await act('accept')
await has('#docstate','未分房')
await act('rooms')
await has('#docstate','通过')
await act('confirmDocs');
for(let i=0;i<5;i++){await act('preview:'+i);await has('#modal','YL-2601');await act('close')}
await dl('docsZip','出团.zip')
await act('go:4');await act('demoEntries');await page.getByText('票款不符',{exact:true}).waitFor();await has('#work','票款不符')
await act('clone:0');await act('accept');await has('#msg','票号与第 1 笔重复')
await page.fill('#eno','YL789');await act('accept');await has('#msg','附件与第 1 笔内容重复');await act('close')
await act('entry:2')
await page.fill('#ebill',await page.inputValue('#ecost'));await act('accept')
await act('entry')
await page.fill('#ecost','7.67');await page.fill('#ebill','7.67');await page.fill('#eno','XX-103')
await page.setInputFiles('#efiles',{name:'模拟发票.csv',mimeType:'text/csv',buffer:Buffer.from('演示,7.67')})
await act('accept');await page.locator('#modal').waitFor({state:'hidden'});await has('#work','模拟发票.csv')
await act('settle');await act('accept');await has('#banner','已结算')
await page.reload();await has('#work','模拟发票.csv');await has('#banner','已结算')
;await dl('expenseZip','台账.zip')
await act('go:5');await has('#work','2 次报价')
await page.locator('details').first().locator('summary').click()
await has('#work','江南农耕园')
await has('#work','我是林小禾');await dl('profileCsv','档案.csv')
await act('new:0');await act('accept');await has('#banner','YL-2602')
assert.equal(await page.inputValue('[data-r="name"]'),'林小禾')
await act('reset');await act('accept');await has('#banner','YL-2601')
await page.selectOption('#sample','3');await has('#intakeIssues','分项合计')
await act('confirmReq');await has('#toast','客户称呼')
await page.fill('#source','我是沈小云，2027年4月30日出发，8大2小，行程两天，预算九千元，想游船和非遗。')
await act('extract')
assert.equal(await page.inputValue('[data-r="adults"]'),'8')
await act('confirmReq');await has('#work','水乡')
await act('go:0')
await page.fill('[data-r="budget"]','100')
await act('confirmReq');await act('accept')
await act('go:2');await has('#budgetLabel','超出预算')
await act('quote');await has('#modal','超预算');await act('close')
console.log('PASS file:// main flow')
await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
await page.setViewportSize({width:390,height:844})
await page.goto('http://127.0.0.1:'+server.address().port+'/yl-concierge/')
await has('#banner','亲子研学')
await act('confirmReq');await has('#work','农耕园')
await act('go:2');await act('quote');await act('accept')
await act('go:3');await act('confirmDocs');await act('go:4');await act('demoEntries')
await page.getByText('票款不符',{exact:true}).waitFor()
for (let i=0;i<6;i++){
 await act('go:'+i)
 for(let width of [320,390,768,1024,1366]){
  await page.setViewportSize({width,height:768})
  const body=await page.evaluate(()=>document.documentElement.scrollWidth)
  assert(body<=width,'overflow '+i+' / '+width)
 }
}
console.log('PASS /yl-concierge/ mobile flow')
assert.equal(error.length,0)
}catch(e){console.log((await txt('body')).slice(-650));throw e}
}finally{server.close();await browser.close()}
})()
