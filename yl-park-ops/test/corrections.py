"""原件、连续更正与回执。两份独立本地存档，完全通过 file:// 页面操作。"""
import json
import sys
from decimal import Decimal
from playwright.sync_api import sync_playwright
from offline import Offline, ROOT

SHOTS = "--shots" in sys.argv
OUT = ROOT / "验收截图" / "更正清单"
SAMPLES = ROOT / "合成样例" / "更正清单"


def shot(run, name):
    assert run.js("document.documentElement.scrollWidth<=innerWidth"), name
    assert not run.js("""[...document.querySelectorAll('dialog[open],.dialogBody,.dialogFoot,.heading,.adjSummary,.adjustLine')]
        .some(el=>el.scrollWidth>el.clientWidth+2)"""), name
    if SHOTS:
        OUT.mkdir(parents=True, exist_ok=True)
        run.page.screenshot(path=OUT/f"{run.width}-{name}.png")


def read_plan(r, csv, packet, error=False, retry=False):
    if not retry:
        r.act("corrections")
    for sel, name, mime, data in [
        ("#basisCSV","交接.csv","text/csv",csv),
        ("#changeJSON","更正.json","application/json",packet)]:
        r.find(sel).set_input_files({"name":name, "mimeType":mime, "buffer":data})
    r.ok()
    r.find("#err:not([hidden]),.adjSummary").wait_for()
    assert r.find("#err").is_visible()==error, r.find("#dlg").inner_text()
    return r.find("#dlg").inner_text()


def accept(r):
    r.find("#confirmChange").check()
    r.ok()
    assert "已登记本次接收" in r.find("#dlg").inner_text()
    return r.download(lambda:r.find("#saveCovered").click())


def scenario(browser, width):
    s = Offline(browser, width)
    r = Offline(browser, width)
    c, act, ok = s.find, s.act, s.ok
    def switch(name):
        act("account",within="#bar")
        act("user",name)

    source = next((ROOT/"合成样例").glob("04_*.csv"))
    act("import")
    c("#file").set_input_files(source)
    s.page.wait_for_function("name=>document.querySelector('#fileTitle').textContent===name",arg=source.name)
    ok()
    ok()
    act("locate")
    a, b = s.js("orders()")
    assert b["code"].startswith(a["code"])
    act("submit")
    ok()
    switch("周宁")
    act("approve")
    ok()
    act("handover")
    c("[name=receiver]").fill("财务早班")
    old = s.download(ok)
    original = s.rows(old)
    root = original[1][17]
    assert len(original)==3
    packets, entire = [], []
    for i,(qty,amount) in enumerate([(1,"30.01"),(1,"29.98"),(2,"60.01")]):
        switch("林晓")
        act("nav","ticket")
        act("refund",a["id"])
        c("#refundQty").fill(str(qty))
        c("#refundAmount").fill(amount)
        c("[name=reason]").fill("合成改期")
        c("[name=refundKey]").fill(f"RF-04-{i+1}")
        ok()
        act("nav","check")
        assert "暂停复用" in s.verify(old)
        if i==0:
            act("correctionSource",root)
            ok()
            c("#err:not([hidden])").wait_for()
            assert "待复核" in c("#err").inner_text()
            shot(s,"01-待复核")
            act("inspect",root,within="#dlg")
        act("resolveOrder",within="#dlg")
        act("submit")
        ok()
        switch("周宁")
        act("approve")
        ok()
        act("handover")
        c("[name=receiver]").fill("财务早班")
        issued = s.download(ok)
        assert len(s.rows(issued))==2
        assert "下载整表换版" in s.verify(old)
        entire.append(s.download(lambda:act("reuse")))
        act("correctionSource",root)
        ok()
        c("#saveChange,#err:not([hidden])").wait_for()
        assert c("#saveChange").count(), c("#dlg").inner_text()
        packet = s.json_file(lambda:c("#saveChange").click())
        sizes=c("#transferChoices summary").inner_text()
        assert f"{len(packet):,}" in sizes and f"{len(entire[-1]):,}" in sizes
        assert b["code"] not in packet.decode()
        assert len(json.loads(packet)["data"]["changes"])==1
        packets.append(packet)
        if i==2:
            c("#dlg .dialogBody").evaluate("el=>el.scrollTop=0")
            shot(s,"02-累计更正")
            c("#transferChoices summary").click()
            act("inspect",root,within="#transferChoices")
            assert s.download(lambda:act("reuse",root,within="#dlg"))==entire[-1]
        act("close", within="#dlg")
        print(width,"source",i+2,len(entire[-1]),len(packet),flush=True)

    r.act("nav","check")
    shot(r,"03-入口")
    before = r.js("[db.orders,db.lots,db.moves,db.sales]")
    bad = old.replace(b["code"].encode(),b"WRONG")
    assert "摘要" in read_plan(r,bad,packets[0],True)
    shot(r,"04-原件错配")
    assert "30.01" in read_plan(r,old,packets[0],retry=True)
    r.act("close",within="#dlg")
    assert not r.js("db.correctionHistory")
    assert "30.01" in read_plan(r,old,packets[0])
    first = accept(r)
    assert first==entire[0]
    r.page.reload()
    r.act("nav","check")
    assert "本次不再抵扣" in read_plan(r,old,packets[0])
    assert r.find("#confirmChange").count()==0 and r.js("db.correctionHistory.length")==1
    shot(r,"05-重放")
    r.act("close",within="#dlg")
    msg = read_plan(r,old,packets[2])
    assert "89.99" in msg and "149.99" in msg and "60.00" in msg and "已包含" in msg
    assert r.find("#dlg [type=submit]").is_disabled()
    assert r.find("#confirmChange").evaluate("el=>el.getBoundingClientRect().bottom<=innerHeight")
    shot(r,"06-跳版")
    result = accept(r)
    assert result==entire[2]
    audit = r.download(lambda:r.find("#saveAudit").click())
    rows = r.rows(audit)
    assert len(rows)==2 and rows[1][4]==a["code"] and Decimal(rows[1][14])==Decimal("-89.99")
    assert "RF-04-1" not in rows[1][18] and "RF-04-3" in rows[1][18]
    assert "当前有效" in s.verify(result)
    act("close",within="#dlg")
    r.find("#changeAck").click()
    r.find("#dlg [name=contact]").fill("财务乙")
    r.find("#dlg input[type=checkbox]").check()
    ack=r.json_file(r.ok)
    assert s.js("async ([id,ack])=>(await ParkExchange.readReceipt(db,id,ack)).contact",[root,ack.decode()])=="财务乙"
    r.act("close",within="#dlg")
    assert "回退" in read_plan(r,old,packets[1],True)
    shot(r,"07-迟到退回")
    assert "本次不再抵扣" in read_plan(r,first,packets[2],retry=True)
    assert r.download(lambda:r.find("#pastAudit").click())==audit
    assert Decimal(r.rows(r.download(lambda:r.find("#saveAudit").click()))[1][14])==0
    assert r.js("db.correctionHistory.map(h=>h.delta)")==[-8999,-3001]
    assert r.js("[db.orders,db.lots,db.moves,db.sales]")==before
    if SHOTS and width==1440:
        SAMPLES.mkdir(parents=True,exist_ok=True)
        (SAMPLES/"01-原交接表.csv").write_bytes(old)
        for i,packet in enumerate(packets):
            (SAMPLES/f"0{i+2}-更正-v{i+2}.json").write_bytes(packet)
        (OUT/"跳版核对清单.csv").write_bytes(audit)
        (OUT/"重建整表.csv").write_bytes(result)
    s.close()
    r.close()
    print(width,"逐版出具、跳版接收、整表逐字节相同、重放、迟到、错档、回执通过")


def from_disk(browser, width):
    """只用交付的四份文件，换包试算，模拟接收写入失败、恢复和刷新。"""
    r = Offline(browser,width)
    r.act("nav","check")
    def check(version):
        r.act("corrections")
        r.find("#basisCSV").set_input_files(SAMPLES/"01-原交接表.csv")
        r.find("#changeJSON").set_input_files(SAMPLES/f"0{version}-更正-v{version}.json")
        r.ok()
        r.find(".adjSummary").wait_for()
        return r.find(".adjSummary b").all_text_contents()
    assert check(2)==["¥180.00","−¥30.01","¥149.99"]
    r.find("#confirmChange").press("Space")
    r.js("""()=>{window.restoreSave=Storage.prototype.setItem;
        Storage.prototype.setItem=()=>{throw Error('模拟配额不足')}}""")
    r.ok()
    assert "未保存" in r.find("#err").inner_text()
    assert r.js("!db.correctionHistory&&!db.correctionHeads&&raw===localStorage.getItem(KEY)")
    r.js("()=>{Storage.prototype.setItem=restoreSave}")
    r.ok()
    assert r.js("db.correctionHistory.length")==1
    r.page.reload()
    r.act("nav","check")
    assert check(2)==["¥149.99","¥0.00","¥149.99"]
    r.page.keyboard.press("Escape")
    assert check(3)==["¥149.99","−¥29.98","¥120.01"]
    r.page.keyboard.press("Escape")
    assert check(4)==["¥149.99","−¥89.99","¥60.00"]
    assert accept(r)==(OUT/"重建整表.csv").read_bytes()
    assert r.js("db.correctionHistory.length")==2
    r.close()
    print(width,"四个交付文件读回、配额恢复、v3 仅试算后 v4 接收通过",flush=True)


def sparse(browser, width):
    """独立留出样本，用既有业务方法生成一百笔新订单，随后通过界面验收。"""
    r = Offline(browser,width)
    data=r.js("""async()=>{
      const d=P.seed(),day=P.today(),who='周宁',head=P.templates[0];
      const list=Array.from({length:100},(_,i)=>['GATE-'+(i+1),day,'联票','3','99','0','0']);
      const batch=P.importRows(d,'美团',[head,...list],undefined,'林晓','百笔.csv',day);
      function pass(rows){
        const ids=rows.map(o=>o.id);
        P.review(d,ids,'submit','林晓');P.review(d,ids,'approve',who);
        return P.handover(d,ids,who,'财务');
      }
      const root=pass(batch);
      P.importRows(d,'美团',[head,[...list[0].slice(0,5),'1','25.01']],undefined,'林晓','累计.csv',day,true);
      const key=d.issues[0].batch+':2';
      P.resolveIssue(d,key,'林晓','合成累计差额',true);
      P.refund(d,batch[99].id,3,'99','合成全退','林晓','LAST-100');
      pass([batch[0],batch[99]]);
      return [P.csv(P.handoverRows(root)),await ParkCorrections.issue(d,root.id),P.csv(P.reuseRows(d,root.id)),key]
    }""")
    old,packet,target=[x.encode() for x in data[:3]]
    r.act("nav","check")
    message=read_plan(r,old,packet)
    assert "124.01" in message and "9,775.99" in message and data[3] in message, message
    assert r.find(".adjustLine").count()==2
    f=r.find("#findChange")
    f.fill("GATE-1")
    assert r.find(".adjustLine").count()==1 and "GATE-100" not in r.find("#changeLines").inner_text()
    r.find("#confirmChange").check()
    assert r.find("#dlg [type=submit]").is_disabled()
    f.fill("LAST-100")
    assert r.find(".adjustLine").count()==1 and "GATE-100" in r.find("#changeLines").inner_text()
    f.fill("")
    assert accept(r)==target
    r.close()
    print(width,"100 行改 2 行，净额 9900.00 → 9775.99，整表/包字节",len(target),len(packet),flush=True)


if __name__=="__main__":
    with sync_playwright() as driver:
        browser=driver.chromium.launch(args=["--disable-gpu","--renderer-process-limit=2"])
        for w in (1440,390):
            if "--samples-only" not in sys.argv:
                scenario(browser,w)
            from_disk(browser,w)
            sparse(browser,w)
        browser.close()
