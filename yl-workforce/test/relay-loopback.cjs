// 附加核验相对路径。仅监听系统分配的回环端口，仅提供演示入口引用的静态文件。
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(base,'index.html'),'utf8');
const assets=new Set(['index.html',...Array.from(html.matchAll(/(?:href|src)="\.\/([\w.-]+)"/g),m=>m[1])]);
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const file=req.url.slice('/demo/'.length);
  if(!req.url.startsWith('/demo/') || !assets.has(file)) return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]+'; charset=utf-8'});
  res.end(fs.readFileSync(path.join(base,file)));
});
(async()=>{
  let browser;
  try{
    await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--disable-logging','--disable-gpu']});
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
    const errors=[];
    await ctx.route('**/*',r=>{
      if(new URL(r.request().url()).origin===origin) return r.continue();
      errors.push('非本机请求');return r.abort();
    });
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(4500);
    await p.goto(origin+'/demo/index.html');
    await ctx.setOffline(true);
    const archive=()=>p.evaluate(()=>localStorage.getItem('yl-workforce:v1'));
    const before=await archive();
    await p.locator('.relay-entry').tap();
    await p.locator('#modal [data-value=direct]').tap();
    await p.locator('#modal [data-value=refuse]').tap();
    assert.match(await p.locator('.relay-verdict').innerText(),/YR005/);
    await p.locator('#modal [name=ref]').fill('L-01');
    await p.locator('#modal [name=verified]').check();
    await p.locator('#modal [type=submit]').tap();
    assert.match(await p.locator('.relay-route').innerText(),/YR005/);
    await p.locator('#modal [data-value=reset]').tap();
    assert.match(await p.locator('.relay-route').innerText(),/YR026/);
    assert.equal(await archive(),before);
    assert.deepEqual(errors,[]);
    console.log('PASS',origin,'390 × 844，加载后断网，改派与复位不写存档，Chromium',browser.version());
    await ctx.close();
  } finally {
    try{await browser?.close();}finally{server.close();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
