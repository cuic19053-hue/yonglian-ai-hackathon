// 只读复查已拍摄的本地画面、连续帧、打印件与离线跳转。
const {withBrowser}=require('./fixtures.cjs')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const root=resolve(__dirname,'field')

async function checkGallery(width,scenario){
  await scenario(width,async({page,layout,url})=>{
    await page.goto(pathToFileURL(resolve(root,'index.html')).href)
    const opened=new Set()
    async function check(){
      const sources=await page.locator('figure img').evaluateAll(async images=>{
        if(!images.length)throw Error('缺少复看图片')
        for(const image of images){
          await image.decode()
          if(!image.alt||!image.naturalWidth||image.src!==image.parentNode.href)throw Error('图片加载失败')
        }
        return images.map(image=>image.src)
      })
      sources.forEach(src=>opened.add(src))
      await layout()
    }
    for(const mode of ['pair','detail','frames']){
      await page.click('[data-mode='+mode+']')
      if(mode==='frames'){
        for(const example of ['','-first']){
          await page.selectOption('#dateTest',example)
          for(const t of [0,80,200,560]){
            await page.click('[data-time="'+t+'"]')
            await check()
            const src=await page.locator('figure img').getAttribute('src')
            assert.equal(src,'motion/'+(width<700?390:1366)+example+'-'+t+'.png')
          }
        }
        await page.click('#play')
        await page.waitForSelector('[data-time="560"][aria-pressed=true]')
        await page.click('#play')
        await page.selectOption('#dateTest','')
        await page.waitForTimeout(600)
        assert.ok(await page.isVisible('[data-time="0"][aria-pressed=true]'))
        await page.emulateMedia({reducedMotion:'reduce'})
        // 浏览器在下一次渲染时分发 MediaQueryList 事件。
        await page.waitForSelector('#play:disabled')
        assert.ok(await page.isDisabled('#play'))
        await page.click('[data-time="200"]')
        assert.ok(await page.isVisible('[data-time="200"][aria-pressed=true]'))
        await check()
        await page.emulateMedia({reducedMotion:'no-preference'})
        await page.waitForSelector('#play:enabled')
      }else{
        const values=await page.locator('#'+mode+' option').evaluateAll(options=>options.map(o=>o.value))
        for(const value of values){
          await page.selectOption('#'+mode+' select',value)
          await check()
        }
      }
    }
    await page.click('header a')
    assert.equal(page.url(),url)
    console.log('PASS gallery',width,'px:',opened.size,'local images, original links, motion controls and opening app')
  })
}
async function readPaper(){
  const {getDocument}=await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')))
  const versions=[]
  for(const name of ['01','04']){
    const data=new Uint8Array(readFileSync(resolve(root,'after',name+'-A4.pdf')))
    const doc=await getDocument({data,verbosity:0,useSystemFonts:true}).promise
    for(let n=1;n<=doc.numPages;n++){
      const sheet=await doc.getPage(n)
      const body=(await sheet.getTextContent()).items.map(x=>x.str).join('').replace(/\s/g,'')
      const edition=body.match(/[A-F0-9]{8}-Q\d+-M\d+/)
      assert.ok(edition&&body.includes(n+'/'+doc.numPages)&&body.includes('YL-2601'))
      versions.push(edition[0])
      if(n===1){
        for(const word of ['11人','2027-04-18','09:00','稻香庭院集合出发','09:15','自然探索馆','14:35'])assert.ok(body.includes(word),word)
      }
      assert.doesNotMatch(body,/南街画舫码头|花生|YL-01|资源成本|预算|¥/)
    }
    await doc.destroy()
  }
  assert.equal(new Set(versions).size,1)
  console.log('PASS paper',versions[0],versions.length,'pages incl. hotel, time, headcount and page numbers')
}
;(async()=>{
  await readPaper()
  await withBrowser(async scenario=>{
    for(const w of [1366,390,320])await checkGallery(w,scenario)
  })
})()
