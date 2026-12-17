"""按启动说明导入仓库内三份合成 CSV，验证同一存档的连贯操作。"""
from decimal import Decimal
from playwright.sync_api import sync_playwright
from offline import ROOT, Offline


def scenario(browser, width):
    run = Offline(browser, width)
    c, act, ok = run.find, run.act, run.ok

    def import_file(prefix, channel):
        source = next((ROOT / "合成样例").glob(prefix + "_*.csv"))
        act("import")
        c("#source").select_option(channel)
        c("#file").set_input_files(source)
        run.page.wait_for_function("file=>document.querySelector('#fileTitle').textContent===file", arg=source.name)
        ok()
        if prefix == "01":
            assert "重复 1 笔，冲突或异常 1 笔" in c("#preview").inner_text()
        if prefix == "03":
            assert "仅留存" in c("#dlg [type=submit]").inner_text()
        ok()

    def approve_and_export():
        act("submit")
        ok()
        act("nav", "check")
        act("account")
        act("user", "周宁")
        c("#search").fill("SAME-08")
        act("approve")
        ok()
        act("tab", "approved")
        c("#search").fill("SAME-08")
        act("handover")
        return run.download(ok)

    import_file("01", "0")
    import_file("02", "1")
    act("tab", "issues")
    assert len(run.rows(run.download(lambda: act("exportIssues")))) == 3
    c("#state").select_option("pending")
    act("issue")
    assert "125.00" in c("#dlg").inner_text() and "120.00" in c("#dlg").inner_text()
    c("[name=reason]").fill("按合成题面，原款 120 元")
    ok()
    act("tab", "list")
    c("#search").fill("SAME-08")
    assert run.js("P.summary(orders()).net") == 24000
    old = approve_and_export()
    act("account")
    act("user", "林晓")
    act("nav", "ticket")
    import_file("03", "0")
    c("#state").select_option("pending")
    act("issue")
    assert "60.01" in c("#dlg").inner_text()
    c("#applyDiff").check()
    c("[name=reason]").fill("累计退 60.01")
    ok()
    act("nav", "check")
    assert "暂停复用" in run.verify(old)
    act("resolveOrder")
    reissued = approve_and_export()
    assert len(run.rows(reissued)) == 2
    assert "179.99" in run.verify(old)
    new = run.download(lambda: act("reuse"))
    lines = run.rows(new)[1:]
    assert sum(Decimal(line[9]) for line in lines) == Decimal("179.99")
    assert {line[1]:line[9] for line in lines} == {"美团":"59.99", "携程":"120.00"}
    act("close")
    assert "当前有效" in run.verify(new)
    run.capture("demo")
    act("close")
    assert run.js("day") == "2026-12-14"
    assert "已过期" in run.handoff("YL-04A")
    act("nav", "pos")
    act("add", "YL001", ".products")
    c("[data-count]").fill("5")
    act("checkout")
    c("[name=request]").fill("POS-8")
    ok()
    act("return")
    c("[name=reason]").fill("合成完好退货")
    ok()
    act("close")
    act("nav", "box")
    c("#search").fill("YL-01A")
    act("count")
    assert c("[data-act=traceReceipt]").count() == 2
    run.page.reload()
    assert run.js("db.lots.filter(l=>l.sku==='YL001').map(l=>l.stock)") == [1, 22]
    assert run.js("P.auditStock(db).flagged.length") == 0
    run.close()
    print(width, "三份合成文件 240.00 → 179.99，过期 04A，跨批售退余额 1、22", flush=True)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--disable-gpu", "--renderer-process-limit=2"])
        for width in (1440, 390):
            scenario(browser, width)
        browser.close()
