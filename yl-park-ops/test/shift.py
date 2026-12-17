"""早班、财务与夜班，均用离线隔离存档。"""
from datetime import datetime, timezone
from decimal import Decimal
from playwright.sync_api import sync_playwright
from offline import Offline, ROOT


def morning(run):
    c, act, ok, js = run.find, run.act, run.ok, run.js
    act("import")
    source = ROOT / "合成样例" / "04_美团_跨日接班.csv"
    c("#file").set_input_files(source)
    run.page.wait_for_function("file=>document.querySelector('#fileTitle').textContent===file", arg=source.name)
    ok()
    ok()
    assert "2 个售票日 · 3 笔" in c("#results").inner_text()
    batch = c("#search").input_value()
    assert c("#workMatch").input_value() == "batch"
    c("#workMatch").select_option("code")
    c("#search").fill("work-a")
    assert "1 笔订单" in c("#results").inner_text()
    act("locate")
    assert "本组净票款" in c(".banner").inner_text() and "120.00" in c(".banner").inner_text()
    act("tab", "list", "main>.note")
    assert "本组" not in c(".banner").inner_text() and "180.00" in c(".banner").inner_text()
    act("tab", "work")
    c("#search").fill("work-a")
    c("#workMatch").select_option("contains")
    assert "2 笔订单" in c("#results").inner_text()
    c("#workMatch").select_option("code")
    for code in ("WORK-AA", "WORK-A", "WORK-B"):
        if code == "WORK-A":
            act("account")
            act("user", "周宁")
        c("#search").fill(code)
        act("locate")
        assert js("chosen().map(o=>o.code)") == [code]
        act("submit")
        ok()
        act("backWork")
    text = run.handoff(batch)
    assert all(part in text for part in ["WORK-A", "WORK-B", "售票日 2026-12-14", batch, "提交人 周宁", "提交人 林晓"])
    run.page.reload()
    act("nav", "check")
    assert js("orders().length") == 6
    act("tab", "work")
    assert "9 笔订单" in c("#results").inner_text()
    c("#workMatch").select_option("batch")
    c("#search").fill(batch)
    assert "需换人" in c("#results").inner_text()
    c("#state").select_option("mine")
    assert "2 笔订单" in c("#results").inner_text()
    run.capture("work")
    act("locate")
    assert js("orders().map(o=>o.code)") == ["WORK-A"]
    c("[data-order]").uncheck()
    assert c("[data-act=approve]").is_disabled()
    c("#markAll").check()
    act("approve")
    ok()
    act("handover")
    data = run.download(ok)
    rows = run.rows(data)
    assert len(rows) == 2 and rows[1][2] == "WORK-A" and rows[1][9] == "120.00"
    assert c("[data-act=handover]").is_disabled()
    act("backWork")
    assert c("#search").input_value() == batch and "1 笔订单" in c("#results").inner_text()
    assert js("db.orders[1].state") == "pending"
    run.page.reload()
    assert "WORK-AA" in run.handoff("WORK-AA")
    print(run.width, "跨日 9 笔，按人定位，取消勾选不扩围，交接 1 笔，存档与 CSV 回读通过")
    return data


def refunds(run, original):
    c, act, ok, js = run.find, run.act, run.ok, run.js
    act("tab", "work")
    c("#state").select_option("done")
    c("#search").fill("WORK-A")
    act("locate")
    for key, amount in (("R1", "30.01"), ("R2", "29.98")):
        act("refund")
        c("#refundAmount").fill(amount)
        c("[name=reason]").fill("退票")
        c("[name=refundKey]").fill("R1")
        ok()
        if key == "R2":
            assert "已登记" in c("#err").inner_text()
            c("[name=refundKey]").fill(key)
            ok()
    assert js("P.summary(orders()).net") == 6001
    assert "60.01" in c(".banner").inner_text()
    run.page.reload()
    act("tab", "refunds")
    assert "2 笔 · 2 张 · ¥59.99" in c(".reportLine").inner_text()
    run.capture("refunds")
    rows = run.rows(run.download(lambda: act("exportRefunds")))
    assert [r[6:9] for r in rows[1:]] == [["29.98","3","R2"],["30.01","2","R1"]]
    assert rows[1][1][:10] == js("P.today()") and rows[1][4] == "2026-12-14"
    c("#search").fill("R1")
    assert "¥30.01" in c(".reportLine").inner_text()
    c("#channel").select_option("携程")
    assert c("[data-act=exportRefunds]").is_disabled()
    c("#channel").select_option("")
    c("#search").fill("")
    act("undated")
    rows = run.rows(run.download(lambda: act("exportRefunds")))
    assert len(rows) == 4 and all(not r[1] and r[0] == "未归日累计待核" for r in rows[1:])
    act("nav", "check")
    assert "暂停复用" in run.verify(original)
    act("resolveOrder")
    assert js("orders().map(o=>o.code)") == ["WORK-A"]
    c("[data-order]").uncheck()
    assert c("[data-act=submit]").is_disabled()
    c("[data-order]").check()
    act("submit")
    ok()
    act("approve")
    assert "本人" in c("#dlg").inner_text()
    ok()
    act("user","周宁")
    act("approve")
    ok()
    act("handover")
    latest = run.rows(run.download(ok))
    assert len(latest) == 2 and latest[1][9] == "60.01" and latest[1][13] == "3"
    print(run.width, "退款单重试拦截、登记 59.99、未归日独立回读、旧表暂停和 v3 交接 60.01 通过")


def night(browser, width):
    run = Offline(browser, width)
    c, act, ok, js, p = run.find, run.act, run.ok, run.js, run.page
    p.clock.install(time=datetime(2026, 12, 16, 4, tzinfo=timezone.utc))
    p.evaluate("localStorage.clear()")
    p.reload()
    p.clock.fast_forward((11 * 60 + 59) * 60000)
    act("stepDay", "-1")
    act("nav", "pos")
    act("add", "YL001", ".products")
    c("[data-count]").fill("5")
    act("checkout")
    c("#method").select_option("现金")
    c("#cash").fill("20")
    c("[name=request]").fill("NIGHT")
    ok()
    sale = js("db.sales[0].id")
    act("close")
    p.clock.fast_forward(120000)
    assert js("day") == "2026-12-15" and js("P.today()") == "2026-12-17"
    act("account")
    act("user", "陈晨")
    act("receipts")
    act("receipt",sale,"#bills")
    for _ in range(2):
        act("return",sale+"|0")
        c("[name=reason]").fill("退货")
        c("[name=request]").fill("NEXT")
        ok()
    assert "未重复" in c("#dlg").inner_text()
    act("close")
    assert "过期" in run.handoff("YL-04A")
    act("nav","ledger")
    assert "¥93.00" in c(".metrics").inner_text()
    c("#search").fill("NEXT")
    assert "¥-3.00" in c(".metrics").inner_text()
    p.reload()
    act("nav","ledger")
    act("tab","shift")
    assert "¥-3.00" in c(".metrics").inner_text()
    c("#shiftEnd").fill("2026-12-16T06:00")
    assert "须晚于" in c("#results").inner_text() and c("[data-act=exportShift]").is_disabled()
    c("#shiftEnd").fill("2026-12-17T06:00")
    c("#shiftStart").fill("2026-12-16T22:00")
    assert "销售 1 笔 / 5 件" in c(".metrics").inner_text()
    assert "¥12.00" in c(".metrics").inner_text() and "现金 ¥15.00" in c("#results").inner_text()
    run.capture("shift")
    rows = run.rows(run.download(lambda: act("exportShift")))[1:]
    assert len(rows) == 3 and all(row[7] == sale for row in rows)
    assert sum(Decimal(row[14]) for row in rows) == Decimal("12")
    assert sum(int(row[13]) for row in rows) == 4
    assert sorted(row[12] for row in rows) == ["YL-01A","YL-01A","YL-01B"]
    assert js("P.auditStock(db).flagged.length") == 0
    c("#state").select_option("周宁")
    assert c("[data-act=exportShift]").is_disabled()
    c("#state").select_option("陈晨")
    assert "¥-3.00" in c(".metrics").inner_text()
    act("receipt",sale)
    assert "退货流水号 NEXT" in c("#dlg").inner_text()
    act("close")
    c("#state").select_option("林晓")
    assert "¥15.00" in c(".metrics").inner_text()
    act("shiftToday")
    assert c("[data-act=exportShift]").is_disabled()
    run.close()
    print(width, "夜班跨日、筛选、原小票回查与三行 CSV 通过，5 件退 1，净额 12.00，批次差 0")


def scenario(browser, width):
    run = Offline(browser, width)
    original = morning(run)
    refunds(run, original)
    run.close()
    night(browser, width)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--disable-gpu", "--renderer-process-limit=2"])
        for width in (1440, 390, 360):
            scenario(browser, width)
        browser.close()
