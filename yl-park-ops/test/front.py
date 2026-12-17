"""岗位工作区验收。所有输入均在独立断网 Chromium 上下文，直接打开 index.html。"""
import sys
from decimal import Decimal
from playwright.sync_api import sync_playwright
from offline import Offline, ROOT

BEFORE = "--before" in sys.argv
SHOTS = "--shots" in sys.argv
OUT = ROOT / "验收截图" / "岗位工作区"


def scenario(browser, width, reduced=False):
    run = Offline(browser, width)
    p, c, act, ok, js = run.page, run.find, run.act, run.ok, run.js
    p.emulate_media(reduced_motion="reduce" if reduced else "no-preference")
    folder = OUT / ("改前" if BEFORE else "改后")
    js("""()=>{
      window.fx=[];
      document.addEventListener('animationstart',event=>{
        if(event.target.closest("tr.revised,.receiptLines.justSold"))window.fx.push(event.animationName);
      },true)
    }""")

    def frames(selector, name, animation, expected):
        if BEFORE:
            return
        root = c(selector)
        assert root.count()==1
        if reduced:
            assert root.evaluate("el=>!el.getAnimations({subtree:true}).length")
            return
        if SHOTS:
            # 对同一次真实提交的浏览器 CSS 动画定点采帧，不改业务数据。
            out = OUT / "连续帧"
            out.mkdir(parents=True,exist_ok=True)
            names = root.evaluate("""el=>{
              window.sampled=el.getAnimations({subtree:true});
              for(const a of sampled)a.pause();
              return sampled.map(a=>a.animationName)
            }""")
            assert names.count(animation)==expected,names
            for ms in (40,310,940):
                p.evaluate("ms=>{for(const a of sampled)a.currentTime=ms}",ms)
                p.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))")
                root.screenshot(path=out / f"{width}-{name}-{ms:03}.png")
            js("sampled.forEach(a=>a.finish())")
        else:
            p.wait_for_function("fx.filter(x=>x==='"+animation+"').length>="+str(expected))
            p.wait_for_timeout(100)
            assert js("fx.filter(x=>x==='"+animation+"').length")==expected

    def shot(name):
        if not BEFORE:
            assert js("document.documentElement.scrollWidth <= innerWidth"), name
            assert not js("[...document.querySelectorAll('.dialogBody,.heading,.tabBar,.dialogFoot')].some(el=>el.scrollWidth>el.clientWidth+2)"), name
        if SHOTS and not reduced:
            folder.mkdir(parents=True, exist_ok=True)
            p.screenshot(path=folder / f"{width}-{name}.png")

    def change_user(name):
        act("account", within="#bar")
        act("user", name)

    shot("01-票务")
    source = next((ROOT / "合成样例").glob("04_*.csv"))
    act("import")
    c("#file").set_input_files(source)
    p.wait_for_function("name=>document.querySelector('#fileTitle').textContent===name", arg=source.name)
    ok()
    ok()
    act("locate")
    orders = js("orders().map(o=>({id:o.id,code:o.code,net:o.amount-o.ra,v:o.version,day:o.day}))")
    first = orders[0]
    assert len(orders) > 1 and orders[1]["code"].startswith(first["code"])
    act("submit")
    ok()
    act("approve")
    assert "本人" in c("#dlg").inner_text()
    ok()
    act("user","周宁")
    act("approve")
    ok()
    act("handover")
    c("[name=receiver]").fill("财务早班")
    original = run.download(ok)
    sheet = run.rows(original)
    sheet_id = sheet[1][17]
    assert len(sheet) == len(orders)+1
    change_user("林晓")
    act("nav","ticket")
    c("#search").fill(first["code"])
    shot("02-同前缀")
    if not BEFORE:
        assert "只看完整单号" in c("#exactOrders").inner_text()
        c(".orderCode").last.press("Enter")
        if width>=1200:
            assert c(".passId").inner_text()==orders[1]["code"]
            c(".orderCode").first.press("Enter")
        else:
            assert c("#dlg .passId").inner_text()==orders[1]["code"]
            p.keyboard.press("Escape")
    act("refund", first["id"])
    c("#refundAmount").fill(str(first["net"]/100+1))
    c("[name=reason]").fill("一位游客改期")
    c("[name=refundKey]").fill("RF-04")
    ok()
    assert c("#err").is_visible()
    assert js("db.orders[0].version")==first["v"]
    assert not js("fx.length")
    c("#refundAmount").fill("30.01")
    ok()
    frames("tr.revised","退款","changeIn",2)
    p.wait_for_timeout(1000)
    assert js("db.orders[0].version")==first["v"]+1
    assert js("db.orders[0].amount-db.orders[0].ra")==first["net"]-3001
    shot("03-退款")
    if not BEFORE:
        assert js("chosen().map(o=>o.id)")==[first["id"]]
        row=c("tr.revised")
        assert "财务早班" in row.inner_text() and "旧表失效" in row.inner_text()
        assert "30.01" in row.inner_text() and "本单未变" in c("#results").inner_text()
        assert "v"+str(first["v"]+1) in row.inner_text()
        act("exact")
        assert js("orders().length")==1 and f"{(first['net']-3001)/100:.2f}" in c(".banner").inner_text()
        act("outstanding")
        assert sheet_id in c("#results").inner_text()
    act("nav","check")
    assert "暂停复用" in run.verify(original)
    assert c("#dlg [data-act=reuse]").is_disabled()
    shot("04-旧表")
    act("resolveOrder")
    act("submit")
    ok()
    change_user("周宁")
    act("approve")
    ok()
    act("handover")
    issued = run.rows(run.download(ok))
    assert len(issued)==2
    assert "下载整表换版" in run.verify(original)
    latest = run.download(lambda:act("reuse"))
    assert sum(Decimal(r[9]) for r in run.rows(latest)[1:]) == sum(Decimal(r[9]) for r in sheet[1:])-Decimal("30.01")
    act("close")
    assert "当前有效" in run.verify(latest)
    act("close")
    assert js("day")==first["day"] and js("day<P.today()")
    expired = js("db.lots.find(l=>l.stock>0&&P.life(l).days<0)")
    assert expired and "已过期" in run.handoff(expired["batch"])
    act("nav","pos")
    assert js("!P.available(db,'"+expired["sku"]+"').some(l=>l.id==='"+expired["id"]+"')")
    sku, n = js("""()=>{const sku=db.items.find(i=>P.available(db,i.sku).length>1).sku;
      return [sku,P.available(db,sku)[0].stock+2]}""")
    before = js("db.lots.map(l=>l.stock)")
    shot("05-收银")
    if not BEFORE:
        assert expired["batch"] in c(".lotChip.locked").first.inner_text()
        assert "禁售" in c(".lotChip.locked").first.inner_text()
        c("#search").fill("不存在的商品")
        assert c("#results .empty").is_visible()
        c("#search").fill("")
    def checkout():
        card=c('.products [data-key="'+sku+'"]')
        if width<760:
            card.tap()
        else:
            card.press("Enter")
            if not BEFORE:
                assert card.evaluate("el=>el===document.activeElement")
        c("[data-count]").fill(str(n))
        if not BEFORE and js("db.sales.every(s=>s.key!=='F-04')"):
            assert c(".planRow").count()==2
        act("checkout")
        c("[name=request]").fill("F-04")
        c("#method").select_option("现金")
        c("#cash").fill("100")
    checkout()
    c("#cash").fill("0.01")
    ok()
    assert "实收不足" in c("#err").inner_text()
    assert js("db.lots.map(l=>l.stock)")==before
    assert "deduct" not in js("fx")
    c("#cash").fill("100")
    ok()
    frames(".receiptLines.justSold","扣库","deduct",2)
    p.wait_for_timeout(1050)
    after = js("db.lots.map(l=>l.stock)")
    assert sum(before)-sum(after)==n and sum(a!=b for a,b in zip(before,after))==2
    shot("06-批次小票")
    counts = js("fx.filter(x=>x==='deduct').length")
    if not BEFORE:
        assert counts==(0 if reduced else 2)
        assert c("#dlg .stockStep").count()==2
        assert c("#dlg [data-act=close]").last.evaluate("el=>el.getBoundingClientRect().bottom<=innerHeight")
    act("close")
    checkout()
    ok()
    assert "找回原小票" in c("#dlg").inner_text()
    assert js("db.lots.map(l=>l.stock)")==after and js("db.sales.filter(s=>s.key==='F-04').length")==1
    assert not c(".justSold").count() and "结算成功" not in c("#dlg").inner_text()
    assert js("fx.filter(x=>x==='deduct').length")==counts
    assert not reduced or not js("fx.length")
    shot("07-重试")
    p.reload()
    assert js("db.lots.map(l=>l.stock)")==after and js("P.auditStock(db).flagged.length")==0
    assert js("P.inspectSheet(db,'"+sheet_id+"').changed")==1
    print(width,"reduce" if reduced else "motion",first, "原表",sheet_id, "过期",expired["batch"], "扣库",[a-b for a,b in zip(before,after) if a!=b],"重试差 0",flush=True)
    run.close()


def boundaries(browser,width):
    run=Offline(browser,width)
    c,js,act,p=run.find,run.js,run.act,run.page
    prefix="T"*59
    values=js("""()=>{
      const o=orders().find(x=>x.state==='approved'&&x.qty-x.rq>=2);
      return [o.id,o.version,chosen().length];
    }""")
    target,version,other=values
    assert other>0
    if width>=1200:
        check=c("[data-order]").last
        check.check()
        assert js("document.querySelector('.orderCode[aria-pressed=true]').dataset.key")==check.get_attribute("data-order")
        check.uncheck()
        assert c("[data-act=submit]").is_disabled()
    act("refund",target)
    c("#refundAmount").fill("12.10")
    c("[name=reason]").fill("检查同日待提交范围")
    c("#dlg [type=submit]").dblclick()
    assert js("chosen().map(o=>[o.id,o.version])")==[[target,version+1]]
    assert js("document.querySelectorAll('tr.revised').length")==1
    if c("#modal").is_visible():
        p.keyboard.press("Escape")
    act("submit")
    assert c("#dlg tbody tr").count()==1
    p.keyboard.press("Escape")
    js("""()=>{commit(d=>{
        const rows=['A','B'].map(x=>['T'.repeat(59)+x,P.today(),'多'.repeat(40),'4','55.12','0','0']);
        const [a,b]=P.importRows(d,'携程',[P.templates[0],...rows],undefined,'林晓','F'.repeat(120)+'.csv');
        P.review(d,[a.id,b.id],'submit','林晓');
        P.review(d,[a.id,b.id],'approve','周宁');
        P.handover(d,[a.id,b.id],'周宁','长'.repeat(40));
        P.refund(d,a.id,1,'11.01','部分退','林晓');
      });nav('ticket')}""")
    c("#search").fill(prefix)
    assert c(".codeText").all_text_contents()==[prefix+"A",prefix+"B"]
    assert js("""[...document.querySelectorAll('.codeText,.passId,.oldProof,.stub,.proof,.ticketLedger .scroll,.voucher,.tabBar,.heading,#bar')]
            .every(el=>el.clientWidth+2>=el.scrollWidth&&el.clientHeight+2>=el.scrollHeight)""")
    act("detail",within=".orderRows")
    assert c("#dlg .passId").inner_text().endswith("A")
    assert js("$('.dialogBody').clientWidth+2>=$('.dialogBody').scrollWidth")
    p.keyboard.press("Escape")
    c("#search").fill("zz-no-such-ticket")
    assert c("#results .empty").is_visible()
    assert c("[data-act=submit]").is_disabled() and c("[data-act=ticketExport]").is_disabled()
    act("desk","pos")
    sku=js("db.items.find(i=>P.available(db,i.sku).length>1).sku")
    act("add",sku,".products")
    act("checkout")
    c("[name=request]").fill("QUICK-A")
    before=js("db.sales.length")
    c("#dlg [type=submit]").dblclick()
    assert js("db.sales.length")==before+1
    assert js("P.auditStock(db).flagged.length")==0
    run.close()
    print(width,"双击只登记一次，其他待提交",other,"笔未夹带，长号尾字、空状态通过",flush=True)


if __name__ == "__main__":
    if BEFORE and SHOTS and (OUT/"改前").exists():
        raise SystemExit("改前截图已归档，请用 --shots 仅更新改后截图与连续帧。")
    with sync_playwright() as playwright:
        b=playwright.chromium.launch(args=["--disable-gpu","--renderer-process-limit=2"])
        for w in (1440,390):
            scenario(b,w)
        if not BEFORE:
            scenario(b,360,True)
            for w in (1440,390):
                boundaries(b,w)
        b.close()
