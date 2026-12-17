"""退货待检。只用隔离的 Chromium 和本机内置合成商品，按视口串行。"""
import sys
from offline import ROOT, Offline
from playwright.sync_api import sync_playwright

OUT=ROOT / "验收截图" / "第二轮"
BEFORE="--before" in sys.argv
SHOTS="--shots" in sys.argv


def shot(r,name):
    if not BEFORE:
        assert r.js("document.documentElement.scrollWidth<=innerWidth"),name
        assert not r.js("""[...document.querySelectorAll('dialog[open],.dialogBody,.dialogFoot,.heading,.qcRail,.qcCard,.qcRoute')]
        .some(n=>n.scrollWidth>n.clientWidth+2)"""),name
    if SHOTS:
        OUT.mkdir(exist_ok=True,parents=True)
        r.page.screenshot(path=OUT/f"{r.width}-{name}.png")


def put(r,qty):
    r.act("add","YL001",".products")
    r.find("[data-count]").fill(str(qty))


def run(browser,w):
    r=Offline(browser,w)
    r.page.emulate_media(reduced_motion="no-preference")
    c,act,js,ok=r.find,r.act,r.js,r.ok
    act("nav","pos")
    put(r,5)
    act("checkout")
    c("[name=request]").fill("POS-R2")
    ok()
    sale=js("db.sales[0]")
    assert [x["qty"] for x in sale["lines"]]==[3,2]
    original=sale["id"]
    act("return" if BEFORE else "holdReturn",original+"|0")
    c("#retQty").fill("2")
    c("[name=reason]").fill("两件外包装待查")
    c("[name=request]").fill("BACK-R2")
    shot(r,"改前-退货" if BEFORE else "01-退货")
    ok()
    assert js("db.moves[0].amount")==-600
    act("close",within="#dlg")
    if not BEFORE:
        # by real device date, a historic ticket filter cannot release quarantined products
        act("nav","ticket")
        c("#day").fill(js("P.shift(P.today(),-7)"))
        c("#day").press("Tab")
        assert js("day<P.today()")
        act("nav","pos")
        shot(r,"02-隔离")
    put(r,1)
    nextlot=js("P.lotOf(db,P.planSale(db,cart).lines[0].lot).batch")
    print(w,"原票",original,"账面",js("db.lots.filter(l=>l.sku==='YL001').map(l=>l.stock)"),
          "可售",js("P.stockOf(db,'YL001')"),"下一单",nextlot,flush=True)
    shot(r,"改前-下一单" if BEFORE else "02-下一单")
    if BEFORE:
        assert nextlot=="YL-01A" and js("P.stockOf(db,'YL001')")==24
    else:
        assert nextlot=="YL-01B" and js("P.stockOf(db,'YL001')")==22
        after(r,original)
    r.close()


def after(r,sale):
    c,act,js,ok=r.find,r.act,r.js,r.ok
    assert "YL-01B" in c("#allocation").inner_text()
    assert "待检禁售" in c(".products button").first.inner_text()
    assert "退货待检" in r.handoff("BACK-R2")
    act("clear")
    for method in ("return","holdReturn"):
        act("receipt",sale)
        act(method,sale+"|0")
        c("#retQty").fill("2")
        c("[name=reason]").fill("两件外包装待查")
        c("[name=request]").fill("BACK-R2")
        ok()
        if method=="return":
            assert "不一致" in c("#err").inner_text()
        else:
            assert "未重复" in c("#dlg").inner_text()
        act("close",within="#dlg")
    r.page.reload()
    act("nav","box")
    assert "隔离 2 件" in c(".qcRail").inner_text()
    rows=r.rows(r.download(lambda:act("exportStock")))
    a=next(x for x in rows if x[2]=="YL-01A")
    assert a[9:11]==["2","0"] and a[-1]=="2"
    act("inspectGoods")
    c("#qcSearch").fill("找不到")
    assert "查无记录" in c("#qcList").inner_text()
    c("#qcSearch").fill("BACK-R2")
    pending=r.rows(r.download(lambda:c("#qcExport").click()))
    assert pending[1][10:15]==["2","6.00","2","0","0"]
    act("inspectItem",within="#dlg")
    assert "不能自验" in c("#dlg").inner_text() and not c("#dlg [type=submit]").count()
    shot(r,"03-换岗")
    c('[data-switch="周宁"]').press("Enter")
    c("#qcRelease").fill("2")
    c("#qcLoss").fill("1")
    c('#dlg [name=reason]').fill("核对包装，一件破损")
    c("#qcCheck").check()
    ok()
    assert "合计须为 2" in c("#err").inner_text()
    assert js("!db.moves.some(m=>m.type==='退货验收')")
    shot(r,"04-不平")
    c("#qcRelease").fill("1")
    assert not c("#qcCheck").is_checked()
    assert "YL-01B → YL-01A" in c("#qcPreview").inner_text()
    c("#qcCheck").press("Space")
    shot(r,"05-验收")
    js("""()=>{window.r2Save=Storage.prototype.setItem;
       Storage.prototype.setItem=()=>{throw Error('模拟配额不足')}}""")
    ok()
    assert "未保存" in c("#err").inner_text()
    assert js("P.stockOf(db,'YL001')===22&&raw===localStorage.getItem(KEY)")
    js("()=>{Storage.prototype.setItem=r2Save}")
    js("""()=>{window.r2fx=[];
      document.addEventListener('animationstart',e=>{if(e.animationName=='qcFlow')r2fx.push(e.animationName)},true)}""")
    c('#dlg [type=submit]').dblclick()
    c(".qcResult").wait_for()
    r.page.wait_for_function("r2fx.length>=2")
    r.page.wait_for_timeout(850)
    assert js("r2fx.length")==2
    shot(r,"06-凭证")
    assert "账面 2 → 1 件" in c("#dlg").inner_text()
    assert js("db.moves.filter(m=>m.type==='退货验收').length")==1
    act("inspectGoods",within="#dlg")
    file=r.download(lambda:c("#qcExport").click())
    detail=r.rows(file)
    assert len(detail)==2 and detail[1][10:15]==["2","6.00","0","1","1"]
    assert detail[1][17]=="周宁" and detail[1][-1]=="0"
    if SHOTS and r.width==1440:
        (OUT/"验收交接.csv").write_bytes(file)
    act("inspectItem",within="#dlg")
    assert not c(".qcDone").count() and js("r2fx.length")==2
    act("receipt",within="#dlg")
    assert "放行 1 / 报损 1" in c("#dlg").inner_text()
    receipt=r.rows(r.download(lambda:act("exportReceipt")))
    assert sum(float(row[12]) for row in receipt[1:])==9
    assert receipt[-1][-5:]==["已验收","0","1","1",detail[1][15]]
    act("close",within="#dlg")
    r.page.reload()
    act("nav","pos")
    put(r,1)
    assert "YL-01A" in c("#allocation").inner_text()
    assert js("P.stockOf(db,'YL001')===23&&!P.auditStock(db).flagged.length")
    r.page.keyboard.press("Alt+j")
    c("yl-handoff input").fill("BACK-R2")
    assert c("yl-handoff #save").is_disabled()
    c("yl-handoff #close").click()
    act("checkout")
    ok()
    assert js("P.lotOf(db,db.sales[0].lines[0].lot).batch")=="YL-01A"
    print(r.width,"异岗/异常/配额重试/导出/重开/下一单成交通过",flush=True)


def demo(browser,w):
    r=Offline(browser,w)
    c,act,js,ok=r.find,r.act,r.js,r.ok
    r.page.emulate_media(reduced_motion="reduce")
    act("nav","pos")
    original=js("raw")
    act("inspectGoods")
    assert c("#qcExport").is_disabled()
    act("inspectLab",within="#dlg")
    assert "YL-01B → YL-01A" in c("#qcPreview").inner_text()
    c("#qcRelease").fill("0")
    c("#qcLoss").fill("2")
    assert "YL-01B → YL-01B" in c("#qcPreview").inner_text()
    c("#qcCheck").check()
    ok()
    assert c(".qcDone").evaluate("n=>!n.getAnimations({subtree:true}).length")
    assert "账面 2 → 0 件" in c("#dlg").inner_text()
    shot(r,"07-全损")
    act("inspectLab",within="#dlg")
    assert c("#qcRelease").input_value()=="1"
    assert js("raw===localStorage.getItem(KEY)") and js("raw")==original
    shot(r,"08-演练复位")
    r.close()
    print(w,"减少动态、空队列、独立演练和复位通过",flush=True)


def zones(browser,w):
    r=Offline(browser,w)
    act,c,js,ok=r.act,r.find,r.js,r.ok
    act("nav","pos")
    put(r,5)
    act("checkout")
    ok()
    sale=js("db.sales[0].id")
    act("holdReturn",sale+"|1")
    c("#retQty").fill("2")
    c("[name=reason]").fill("原批有待检品")
    c("[name=request]").fill("RETURN-B2")
    ok()
    act("close",within="#dlg")
    act("nav","box")
    c("#search").fill("YL-01B")
    act("count")
    c("#actual").fill("22")
    c("[name=reason]").fill("分区实盘")
    c("#isolated").fill("1")
    ok()
    assert "隔离区应有 2 件" in c("#err").inner_text()
    assert js("db.moves[0].type")=="退货"
    c("#isolated").fill("2")
    assert "合计 24 件" in c("#diff").inner_text()
    act("traceReceipt",sale)
    act("resumeCount")
    assert c("#actual").input_value()=="22" and c("#isolated").input_value()=="2"
    c("#isolated").scroll_into_view_if_needed()
    shot(r,"09-分区盘点")
    ok()
    assert js("db.moves[0].type==='盘平'&&db.moves[0].delta===0&&P.stockOf(db,'YL001')===22")
    act("count")
    file=r.download(lambda:act("traceExport"))
    assert r.rows(file)[-1][-2:]==["2","22"]
    if SHOTS and w==1440:
        (OUT/"分区盘点.csv").write_bytes(file)
    r.close()
    print(w,"盘点错区阻止、查票恢复、盘平 22+2=24、CSV 回读通过",flush=True)


if __name__=="__main__":
    if BEFORE and SHOTS and (OUT/"1440-改前-下一单.png").exists():
        raise SystemExit("已留存改前基线")
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=["--disable-gpu","--renderer-process-limit=1"])
        try:
            for width in (1440,390):
                run(b,width)
                if not BEFORE:
                    demo(b,width)
                    zones(b,width)
            if not BEFORE:
                demo(b,360)
        finally:
            b.close()
