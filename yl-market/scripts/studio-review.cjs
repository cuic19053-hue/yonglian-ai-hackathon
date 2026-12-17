// Open only the local demo and bundled validation images in disposable Chrome sessions.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {session}=require('./stock.cjs');
const docs=path.resolve(__dirname,'../docs');

async function oldPrint(browser){
  const {p,q,read,click,close}=await session(browser,1440);
  await q('#query').fill('冬笋');
  await click('choosePair');await q('[data-act="pair"][data-id="1"]').click();
  await click('create');await q('#chooseBrand').selectOption('1');await q('#chooseChannel').selectOption('2');
  await q('#brief').fill('搭一碟橘子，留到饭后。');await click('generate');
  await q('[data-field="title"]').fill('冬日家常两味');
  await q('[data-field="sub"]').fill('笋片清炒，留一口脆嫩');
  const {draft}=await read();
  assert.equal(draft.layout,2);
  delete draft.layout;
  const src='data:image/png;base64,'+fs.readFileSync(path.join(docs,'lead-label.png')).toString('base64');
  const different=await p.evaluate(async ({draft,src})=>{
    const img=new Image();img.src=src;await img.decode();
    const live=document.createElement('canvas');document.body.append(live);
    await UI.poster(live,draft,[]);
    const {width,height}=live;
    if(width!==img.width||height!==img.height)throw Error('旧版海报尺寸已经改变');
    const expected=document.createElement('canvas');expected.width=width;expected.height=height;
    expected.getContext('2d').drawImage(img,0,0);
    const pixels=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,width,height).data.buffer);
    const a=pixels(live),b=pixels(expected);
    let diff=0;
    for(let i=0;i<a.length;i++)if(a[i]!==b[i])diff++;
    live.remove();
    return diff;
  },{draft,src});
  assert.equal(different,0,'旧版冬笋海报像素变化数（需同一 Chrome 和字体环境）');
  await close();
  console.log('原有冬笋海报与旧版渲染逐像素一致');
}
async function gallery(browser,width,height){
  const {p,q,close}=await session(browser,width,{viewport:{width,height},reducedMotion:'no-preference'});
  await p.goto(pathToFileURL(path.join(docs,'studio/index.html')).href);
  await q('#size').selectOption(String(width));
  const checked=new Set();
  async function check(){
    const [w,h,overflow,file]=await q('#screen').evaluate(async img=>{
      await img.decode();
      return [img.naturalWidth,img.naturalHeight,document.documentElement.scrollWidth>innerWidth,img.src];
    });
    assert.deepEqual([w,h,overflow],[width,height,false]);checked.add(file);
  }
  for(const scene of ['selection','editor','word','price','compare','note']){
    await q('#scene').selectOption(scene);
    await check();
    if(await q('#toggle').isVisible()){await q('#toggle').click();await check();}
  }
  await q('#scene').selectOption('motion');await check();
  await q('#play').click();await p.waitForFunction(()=>document.getElementById('time').value==='8');
  await check();
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForFunction(()=>document.getElementById('play').disabled);
  for(let i=1;i<8;i++){await q('#time').press('ArrowRight');await check();}
  assert.equal(checked.size,19);
  await close();
  console.log(width,'截图与回放共 19 张全部可读，减少动态效果下可逐帧查看');
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.MARKET_BROWSER||'chrome'});
  try{
    await gallery(browser,1440,900);
    await gallery(browser,390,844);
    await oldPrint(browser);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
