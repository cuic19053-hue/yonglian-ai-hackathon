"""可选浏览器回归。使用独立的 Playwright Chromium 上下文与内置合成数据。"""
import csv
import io
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Offline:
    def __init__(self, browser, width):
        self.width = width
        self.errors = []
        self.ctx = browser.new_context(
            offline=True, timezone_id="Asia/Shanghai",
            viewport={"width": width, "height": 844 if width <= 760 else 960},
            is_mobile=width <= 760, has_touch=width <= 760)
        self.page = self.ctx.new_page()
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.set_default_timeout(8000)
        self.find = self.page.locator
        self.js = self.page.evaluate
        self.page.goto((ROOT / "index.html").as_uri())
        assert not self.errors, self.errors
        self.find(".banner").wait_for()
        assert self.js("db.orders.length") == 24
        assert self.js("storage") == "local"

    def act(self, action, key="", within=""):
        if action == "nav" and self.width <= 960:
            self.act("toggleNav", within="#bar")
        k = f'[data-key="{key}"]' if key else ""
        self.find(f'{within} [data-act="{action}"]{k}').first.click()

    def ok(self):
        self.find("#dlg [type=submit]").click()

    def download(self, click):
        with self.page.expect_download() as event:
            click()
        file = event.value
        data = file.path().read_bytes()
        assert data.startswith(b"\xef\xbb\xbf")
        return data

    def rows(self, data):
        return list(csv.reader(io.StringIO(data.decode("utf-8-sig"))))

    def json_file(self, click):
        with self.page.expect_download() as event:
            click()
        data = event.value.path().read_bytes()
        assert json.loads(data)["checksum"]
        return data

    def remote(self, sheet, ref, blocked=False):
        self.act("verify")
        for selector, name, mime, data in [
            ("#sheetFile","票单.csv","text/csv",sheet),
            ("#referenceFile","核验单.json","application/json",ref)]:
            self.find(selector).set_input_files({"name":name, "mimeType":mime, "buffer":data})
        self.ok()
        self.find("#err:not([hidden])" if blocked else "#dialogTitle:has-text('异机核验')").wait_for()
        return self.find("#dlg").inner_text()

    def capture(self, name):
        assert self.js("document.documentElement.scrollWidth <= innerWidth"), name
        assert not self.js("""() => [...document.querySelectorAll('dialog[open], .dialogBody, .dialogFoot, .heading, .tabBar')]
                          .some(el=>el.scrollWidth>el.clientWidth+2)"""), name
        if "--shots" in sys.argv:
            self.page.screenshot(path=ROOT / "test" / f"{name}-{self.width}.png")

    def handoff(self, term):
        self.page.keyboard.press("Alt+j")
        self.find("yl-handoff input").fill(term)
        data = self.download(lambda: self.find("yl-handoff #save").click())
        self.find("yl-handoff #close").click()
        return data.decode("utf-8-sig")

    def verify(self, data, valid=True):
        self.act("verify")
        self.find("#sheetFile").set_input_files(
            {"name": "核对.csv", "mimeType": "text/csv", "buffer": data})
        self.ok()
        self.find(".sheetLines" if valid else "#err:not([hidden])").wait_for()
        return self.find("#dlg").inner_text()

    def finance(self):
        c, act, ok = self.find, self.act, self.ok
        day = self.js("P.today()")
        for i in (0, 1):
            act("import")
            c("#source").select_option(str(i))
            data = f"订单号,下单日期,套餐名称,购买数量,订单金额,退款数量,退款金额\nSAME-08,{day},成人票,2,120,0,0"
            if not i:
                data += f"\nsame-08,{day},成人票,2,120,0,0\nSAME-08,{day},成人票,2,125,0,0"
            c("#paste").fill(data)
            ok()
            if not i:
                assert "重复 1 笔，冲突或异常 1 笔" in c("#preview").inner_text()
                assert len(self.rows(self.download(lambda: act("exceptions")))) == 3
            ok()
        assert self.js("db.orders.length") == 26
        c("#search").fill("SAME-08")
        act("submit")
        assert "携程" in c("#dlg").inner_text() and "美团" in c("#dlg").inner_text()
        ok()
        act("nav", "check")
        c("#search").fill("SAME-08")
        act("approve")
        assert "包含本人" in c("#dlg").inner_text()
        ok()
        act("user", "周宁")
        act("approve")
        ok()
        act("tab", "approved")
        c("#search").fill("SAME-08")
        act("handover")
        old = self.download(ok)
        assert c("[data-order]").count() == 0 and c("[data-act=handover]").is_disabled()
        root = self.rows(old)[1][17]
        assert "当前有效" in self.verify(old)
        first_ref = self.json_file(lambda: act("reference"))
        other = Offline(self.ctx.browser, self.width)
        other.act("nav", "check")
        assert "找不到" in other.verify(old, False)
        other.act("close")
        assert "快照匹配" in other.remote(old, first_ref)
        other.act("close")
        act("close")
        act("nav", "ticket")
        c("#search").fill("SAME-08")
        c("#channel").select_option("美团")
        act("refund")
        c("[name=reason]").fill("部分退票")
        ok()
        self.page.reload()
        assert "暂停原表" in self.handoff(root)
        act("nav", "check")
        assert "不符" in self.verify(old.replace(b"120.00", b"125.00"), False)
        act("close")
        check = self.verify(old)
        assert "1 笔失效" in check and "180.00" in check and "240.00" in check
        assert c("[data-act=reuse]").is_disabled()
        hold = self.json_file(lambda: act("reference"))
        assert "暂停整表" in other.remote(old, hold)
        other.capture("remote-blocked")
        other.page.reload()
        other.act("nav", "check")
        assert "落后" in other.remote(old, first_ref, True)
        other.act("close")
        self.capture("ticket-blocked")
        act("resolveOrder")
        act("submit")
        ok()
        act("nav", "check")
        act("account")
        act("user", "周宁")
        c("#search").fill("SAME-08")
        act("approve")
        ok()
        assert "暂停复用" in self.verify(old)
        act("resolveOrder")
        act("handover")
        assert len(self.rows(self.download(ok))) == 2
        assert "下载整表换版" in self.verify(old)
        self.capture("replacement")
        new = self.download(lambda: act("reuse"))
        current = self.json_file(lambda: act("reference"))
        assert "版本不一致" in other.remote(old, current)
        other.act("close")
        assert "摘要不符" in other.remote(new.replace(b"60.00", b"66.00"), current)
        other.act("close")
        assert "180.00" in other.remote(new, current)
        other.find("[name=contact]").fill("接收甲")
        other.find("#dlg input[type=checkbox]").check()
        other.capture("remote-ack")
        ack = other.json_file(other.ok)
        assert other.js("db.orders.length===24 && db.exports.length===0 && db.checkpoints.length===1")
        other.close()
        assert [(r[1], r[9], r[13]) for r in self.rows(new)[1:]] == [
            ("携程", "120.00", "1"), ("美团", "60.00", "2")]
        act("close")
        assert "当前有效" in self.verify(new)
        act("ack")
        c("#ackFile").set_input_files({"name":"回执.json","mimeType":"application/json","buffer":ack})
        self.page.wait_for_function("document.querySelector('[name=contact]').value==='接收甲'")
        c("#dlg input[type=checkbox]").check()
        ok()
        self.page.reload()
        act("nav", "check")
        act("tab", "history")
        self.capture("history")
        act("inspect", root)
        assert "接收甲" in c("#dlg").inner_text()
        act("close")
        assert "停用" in self.verify(old)
        act("close")
        assert "当前有效" in self.verify(new)
        act("close")
        assert self.js("db.exports.length") == 2
        print(self.width, "同号/双审/核验/换版/回执 240 -> 180 元，未改行保留", flush=True)

    def problems(self):
        c, act, ok = self.find, self.act, self.ok
        act("nav", "ticket")
        day = self.js("P.shift(P.today(),-3)")
        def send(n, amount):
            act("import")
            body = f"订单号,下单日期,套餐名称,购买数量,订单金额,退款数量,退款金额\n001-X,{day},折扣票,3,30.04,{n},{amount}"
            c("#file").set_input_files({"name":"合成累计.csv", "mimeType":"text/csv", "buffer":body.encode()})
            self.page.wait_for_function("document.querySelector('#paste').value.includes('001-X')")
            ok()
            ok()
        send(1, "10.01")
        send(2, "20.02")
        self.page.reload()
        act("tab", "issues")
        c("#search").fill("001-X")
        self.capture("issue-list")
        act("issue")
        assert "累计差额 · 退 1 张，¥10.01" in c("#dlg").inner_text()
        c("#applyDiff").check()
        self.capture("issue-diff")
        c("[name=reason]").fill("已按累计核实")
        ok()
        assert self.js("day") == day
        assert c("[data-order]:checked").count() == 1
        assert self.js("db.orders[0].ra") == 2002
        send(2, "20.02")
        c("#search").fill("001-X")
        data = self.rows(self.download(lambda: act("exportIssues")))
        assert len(data) == 3 and data[1][6] == "已跳过" and data[2][6] == "已登记差额"
        assert "20.02" in data[2][8] and data[2][-1] == "已按累计核实"
        self.page.reload()
        assert self.js("db.orders[0].version") == 2
        assert self.js("db.orders[0].amount-db.orders[0].ra") == 1002
        assert "YL-04A" in self.handoff("YL-04A")
        print(self.width, "跨日累计退款 10.01→20.02，重复上传未重复退款，原行回读通过", flush=True)

    def retail(self):
        c, act, ok = self.find, self.act, self.ok
        act("nav", "ticket")
        act("stepDay", "-1")
        assert self.js("day < P.today()")
        assert "过期" in self.handoff("YL-04A")
        act("nav", "pos")
        assert self.js("P.today()") in c(".posInfo").inner_text()
        def cart(qty):
            act("add", "YL001", ".products")
            c("[data-count]").fill("40")
            assert c("[data-act=checkout]").is_disabled()
            assert "可售库存只有" in c(".cartError").inner_text()
            assert "—" in c("#basket .total").inner_text()
            c("[data-count]").fill("")
            assert c("[data-act=checkout]").is_disabled()
            c("[data-count]").fill(str(qty))
            assert c("[data-act=checkout]").is_enabled() and f"{qty} 件" in c("#basket .total").inner_text()
            act("checkout")
            assert c("#modal").is_visible()
            c("#method").select_option("现金")
            c("#cash").fill("20")
            c("[name=request]").fill("POS-8")
        cart(5)
        text = c("#recommended").inner_text()
        assert "YL-01A" in text and "3 件" in text and "YL-01B" in text and "2 件" in text
        self.capture("checkout")
        c("#cash").fill("10")
        ok()
        assert "实收不足" in c("#err").inner_text() and self.js("db.sales.length") == 2
        c("#cash").fill("20")
        ok()
        sale = self.js("db.sales[0].id")
        assert "¥5.00" in c("#dlg").inner_text()
        act("close")
        self.page.reload()
        act("nav", "pos")
        cart(4)
        ok()
        assert "不一致" in c("#err").inner_text()
        act("close")
        act("clear")
        cart(5)
        ok()
        assert "找回原小票" in c("#dlg").inner_text()
        assert self.js("P.stockOf(db,'YL001')") == 22
        for _ in range(2):
            act("return", sale+"|0")
            c("[name=reason]").fill("完好退回")
            c("[name=request]").fill("RETURN-8")
            ok()
        assert "未重复" in c("#dlg").inner_text()
        self.capture("receipt")
        detail = self.rows(self.download(lambda: act("exportReceipt")))
        assert [r[7] for r in detail[1:]] == ["YL-01A", "YL-01B", "YL-01A"]
        assert sum(float(r[12]) for r in detail[1:]) == 12
        assert self.js("db.lots.filter(l=>l.sku==='YL001').map(l=>l.stock)") == [1, 22]
        act("close")
        act("receipts")
        c("#billSearch").fill("RETURN-8")
        assert sale in c("#bills").inner_text()
        act("close")
        act("add", "YL003", ".products")
        c("[data-count]").fill("4")
        act("checkout")
        c("#manualPick").check()
        c("#picks input").first.fill("1")
        ok()
        assert "合计" in c("#err").inner_text()
        c("#picks input").last.fill("3")
        assert c("#err").is_hidden() and "已分配 4 件" in c("#picks").inner_text()
        self.capture("picks")
        ok()
        assert self.js("db.sales[0].lines.map(l=>l.qty)") == [1, 3]
        act("close")
        act("add", "YL004", ".products")
        act("checkout")
        assert "YL-04A" not in c("#dlg").inner_text() and "YL-04B" in c("#dlg").inner_text()
        act("close")
        self.page.reload()
        assert self.js("db.sales.length") == 4
        assert self.js("db.lots.every(l=>P.sum(db.moves.filter(m=>m.lot===l.id),m=>m.delta)===l.stock)")
        print(self.width, "收银跨批及重试 3+2，退1，余额 1/22；海棠糕改为 1+3", flush=True)

    def inventory(self):
        c, act, ok = self.find, self.act, self.ok
        act("nav", "box")
        c("#search").fill("YL-01A")
        self.capture("inventory")
        act("count")
        assert c('[data-act=traceReceipt]').count() == 2
        c("#actual").fill("0")
        c("[name=reason]").fill("合成盘点少一件")
        self.capture("trace")
        act("traceReceipt")
        assert "POS-8" in c("#dlg").inner_text()
        act("resumeCount")
        assert c("#actual").input_value() == "0" and "少一件" in c("[name=reason]").input_value()
        ok()
        act("count")
        detail = self.rows(self.download(lambda: act("traceExport")))
        assert [r[5] for r in detail[1:]] == ["进货", "销售", "退货", "盘亏"]
        assert detail[-1][10:12] == ["0", "0"]
        act("close")
        c("#search").fill("YL-04A")
        act("count")
        act("loss")
        c("[name=qty]").fill("2")
        c("[name=reason]").fill("过期隔离样例")
        c("[name=request]").fill("LOSS-88")
        ok()
        stock = self.rows(self.download(lambda: act("exportStock")))
        assert stock[1][9:14] == ["4", "0", "4", "0", "一致"]
        act("nav", "ledger")
        c("#search").fill("POS-8")
        assert len(self.rows(self.download(lambda: act("exportMoves")))) == 3
        c("#search").fill("RETURN-8")
        assert self.rows(self.download(lambda: act("exportMoves")))[1][9] == "-3"
        self.page.reload()
        assert "在库 4" in self.handoff("YL-04A")
        # 本隔离上下文中故意破坏中间结存，验证不能用盘平覆盖。
        self.js("""()=>{const d=JSON.parse(localStorage.getItem(KEY));
           d.moves.find(m=>m.key==='POS-8').balance++;
           localStorage.setItem(KEY,JSON.stringify(d))}""")
        self.page.reload()
        act("nav", "box")
        act("tab", "audit")
        assert "流水异常" in c("#results").inner_text()
        act("count")
        assert "结存不符" in c("#dlg").inner_text() and not c("#actual").count()
        self.capture("audit")
        act("close")
        assert "结存不符" in self.handoff("结存不符")
        print(self.width, "盘点回查、报损、流水导出和异常拦截通过", flush=True)

    def close(self):
        self.ctx.close()
        assert not self.errors, self.errors


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--disable-gpu", "--renderer-process-limit=2"])
        for width in (1440, 390):
            run = Offline(browser, width)
            if "--retail" not in sys.argv:
                run.finance()
                run.problems()
            run.retail()
            run.inventory()
            run.close()
        browser.close()
