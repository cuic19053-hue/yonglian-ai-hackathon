"""断网环境下跨日、多窗口和存储异常。仅修改独立测试上下文。"""
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
from offline import Offline, ROOT


def midnight(browser, width):
    run = Offline(browser, width)
    p, c, act = run.page, run.find, run.act
    p.clock.install(time=datetime(2026, 12, 17, 15, 59, 0, tzinfo=timezone.utc))
    p.evaluate("localStorage.clear()")
    p.reload()
    assert run.js("P.today()==='2026-12-17'")
    act("stepDay", "-1")
    act("nav", "pos")
    act("add", "YL001", ".products")
    act("checkout")
    assert "YL-01A" in c("#recommended").inner_text()
    p.clock.fast_forward(3 * 86400000)
    assert "2026-12-20" in c(".posInfo").inner_text()
    assert "2026-12-20" in c("#dateNotice").inner_text()
    assert c("#dlg [type=submit]").is_disabled()
    assert run.js("day==='2026-12-16' && db.sales.length===2")
    run.capture("midnight")
    act("close")
    act("checkout")
    assert "YL-01A" not in c("#recommended").inner_text()
    assert "YL-01B" in c("#recommended").inner_text()
    run.ok()
    act("close")
    assert "已过期" in run.handoff("YL-01A")
    p.keyboard.press("Alt+j")
    c("yl-handoff input").fill("YL-02A")
    assert "剩 2 天" in c("yl-handoff #list").inner_text()
    p.clock.fast_forward(3 * 86400000)
    assert "已过期" in c("yl-handoff #list").inner_text()
    run.close()
    print(width, "跨日重算、保留历史票日、过期批次重排、交接单更新通过", flush=True)


def windows(browser, width):
    run = Offline(browser, width)
    act, c = run.act, run.find
    other = run.ctx.new_page()
    other.goto((ROOT / "index.html").as_uri())
    act("nav", "pos")
    act("add", "YL001", ".products")
    act("checkout")
    other.evaluate("commit(d=>P.sell(d,{YL001:5},user,'扫码','',P.today(),'WINDOW-2'))")
    c("#outdated").wait_for()
    run.page.keyboard.press("Escape")
    assert c("#outdated").is_visible()
    run.capture("outdated")
    c("#refreshData").click()
    run.page.wait_for_load_state()
    c(".banner").wait_for()
    assert run.js("P.stockOf(db,'YL001')===22 && db.sales.length===3")
    run.close()
    print(width, "两窗口共享存档：旧窗口暂停并重读 22 件", flush=True)


def quota(browser, width):
    run = Offline(browser, width)
    act, c, js = run.act, run.find, run.js
    act("nav", "pos")
    act("add", "YL001", ".products")
    act("checkout")
    js("""()=>{window.restoreSave=Storage.prototype.setItem;
       Storage.prototype.setItem=()=>{throw Error('模拟配额不足')}}""")
    run.ok()
    assert "未保存" in c("#err").inner_text()
    assert js("db.sales.length===2 && cart.YL001===1 && raw===localStorage.getItem(KEY)")
    js("()=>{Storage.prototype.setItem=restoreSave}")
    run.ok()
    run.page.reload()
    assert js("db.sales.length===3 && P.stockOf(db,'YL001')===26")
    run.close()
    print(width, "配额不足未写入，重试只扣 1 件", flush=True)


def legacy(browser, width):
    run = Offline(browser, width)
    c, act, js = run.find, run.act, run.js
    # 用合成数据还原没有核验码、问题行、业务流水号的 schema 1 存档。
    old = js("""()=>{const d=P.seed();
      for(const s of d.sales){delete s.key;delete s.manual;}
      for(const m of d.moves)delete m.key;
      const o=d.orders.find(o=>o.state==='approved' && o.qty-o.rq>=2);
      const r=P.handover(d,[o.id],'周宁','财务');
      delete r.token;
      localStorage.setItem(KEY,JSON.stringify(d));
      return {csv:P.csv(P.handoverRows(r)),code:o.code,net:r.net,id:o.id};}""")
    run.page.reload()
    act("nav", "check")
    assert "当前有效" in run.verify(old["csv"].encode())
    assert not c("[data-act=reference]").count()
    run.capture("legacy")
    act("close")
    act("nav", "ticket")
    c("#search").fill(old["code"])
    act("refund")
    c("#refundAmount").fill("12.34")
    c("[name=reason]").fill("历史存档复核")
    c("[name=refundKey]").fill("L-01")
    run.ok()
    assert js("P.inspectSheet(db,db.exports[0].id).current.net") == old["net"]-1234
    run.page.reload()
    act("nav", "check")
    assert "1 笔失效" in run.verify(old["csv"].encode())
    act("close")
    act("nav", "pos")
    act("receipts")
    act("receipt", within="#bills")
    assert len(run.rows(run.download(lambda: act("exportReceipt")))) > 1
    act("close")
    act("add", "YL001", ".products")
    c("[data-count]").fill("40")
    assert c("[data-act=checkout]").is_disabled()
    run.capture("quantity-error")
    c("[data-count]").fill("5")
    act("checkout")
    assert "¥15.00" in c("#dlg").inner_text()
    run.capture("quantity-ready")
    run.close()
    print(width, "旧存档 21 列、退 12.34 元、旧小票回读、直接改量通过", flush=True)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(args=["--disable-gpu", "--renderer-process-limit=2"])
        for n in (1440, 390):
            midnight(chromium, n)
            windows(chromium, n)
            quota(chromium, n)
        legacy(chromium, 360)
        chromium.close()
