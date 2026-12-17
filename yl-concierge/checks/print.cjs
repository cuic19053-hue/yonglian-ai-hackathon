// 只打印浏览器真实下载的模拟 HTML。可选依赖 pdfjs-dist 用于在内存中逐页回读。
const {scenario}=require('./fixtures.cjs')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

async function main(){
  const {getDocument}=await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')))
  await scenario(1280,async({page,context,act,download,state})=>{
    await page.fill('[data-r=adults]','60')
    await page.fill('[data-r=children]','0')
    await page.selectOption('[data-r=days]','3')
    await page.selectOption('[data-r=room]','1')
    await act('confirmReq','go:2','quote','accept','go:3','confirmDocs')
    const d=await state(),stamp=d.batch+'-Q01-M01'
    assert.equal(d.roster.length,60)
    assert.equal(new Set(d.roster.map(x=>x.room)).size,60)
    const docs=await download('docsZip')
    await act('checklist')
    const leader=await download('leaderFile')
    await act('close','go:2')
    const client=await download('clientQuote')
    await act('go:4','demoEntries')
    await page.waitForSelector('[data-action="entry:0"]')
    const finance=await download('expenseZip')
    const all=[...Array.from(docs.files).slice(0,5),[leader.name,leader.bytes],[client.name,client.bytes],['对账单',finance.files.get('对账单.html')]]
    const missing=[],unpaged=[]
    let total=0
    for(const [i,[name,bytes]] of all.entries()){
      const tab=await context.newPage()
      await tab.goto('data:text/html;charset=utf-8;base64,'+bytes.toString('base64'))
      const pdf=await tab.pdf({format:'A4',displayHeaderFooter:false})
      await tab.close()
      const reader=await getDocument({data:new Uint8Array(pdf),useSystemFonts:true,verbosity:0}).promise
      const pages=[]
      for(let n=1;n<=reader.numPages;n++){
        const paper=await reader.getPage(n)
        const text=(await paper.getTextContent()).items.map(v=>v.str).join('').replace(/\s/g,'')
        pages.push(text)
        const label=i<6?stamp:d.batch+'-Q01'+(i===7?'-S01':'')
        if(!text.includes(d.id)||!text.includes(label))missing.push([i,n])
        if(!text.includes(n+'/'+reader.numPages))unpaged.push([i,n])
        if(i===4)assert.equal(text.match(/YL-\d\d(?!\d)/g)?.length||0,text.match(/YL-SOS-01/g)?.length||0,'应急卡跨页')
      }
      await reader.destroy()
      if([1,2,4,5].includes(i)){
        assert.ok(pages.length>1)
        const body=pages.join('').replaceAll(d.id,'')
        for(const x of d.roster)assert.equal(body.split(x.contact).length,2,'核对 '+x.contact+' · '+name)
      }
      if([0,3,6].includes(i))assert.doesNotMatch(pages.join(''),/过敏|YL-01|资源成本|成本明细/)
      total+=pages.length
      console.log(name,pages.length+' 页')
    }
    console.log({total,missing:missing.length,unpaged:unpaged.length})
    assert.deepEqual(missing,[],'每页都须能核对团号与版本')
    assert.deepEqual(unpaged,[],'每页都须能核对页码与总页数')
  })
}
main()
