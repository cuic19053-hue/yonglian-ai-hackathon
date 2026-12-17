"""R2 local, serial, offline UI checks. Baseline is the retained unnumbered flow."""
import csv, io, json, os, sys
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test' / 'r2'
URL = (ROOT/'index.html').as_uri()

def exercise(browser, w, h, baseline):
    mobile=w<600
    ctx=browser.new_context(offline=True,viewport={'width':w,'height':h},
        is_mobile=mobile,has_touch=mobile,reduced_motion='reduce' if mobile else 'no-preference')
    page=ctx.new_page()
    page.set_default_timeout(15000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    page.goto(URL)
    el=page.locator
    def b(a,v=None):
        return el('[data-act="'+a+'"]'+('' if v is None else '[data-val="'+str(v)+'"]')).first
    def act(*args):
        button=b(*args)
        if mobile:button.tap()
        else:button.click()
    def fill(k,v):
        page.fill('#'+k,str(v))
    def state():
        return page.evaluate('structuredClone(db)')
    def stock():
        return page.evaluate('H.stock(db,6).now')
    def snap(label):
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        path=OUT/f'{label}-{w}.png'
        if label.startswith('before') and path.exists():
            return
        page.screenshot(path=path,animations='disabled')
    def submit():
        act('submitDoc')
        act('confirm')
    def approve(code):
        act('reviewDoc',code)
        act('confirm')
    def original():
        act('module',1)
        act('doc','领料')
        fill('code','LL-R2')
        fill('party','听雨厅')
        fill('rawDoc','品名 数量 单位\n鲜鲍鱼 6 只\n\n鲍鱼 6 只')
        submit()
        approve('LL-R2')
        assert stock()==12
    def send(shift,with_number=False):
        act('returnDoc','LL-R2')
        fill('ret2',3)
        fill('ret4',2)
        fill('returnShift',shift)
        fill('returnMaker','后厨甲')
        fill('returnNote','交接联 J-07')
        if with_number:fill('transferNo','J-07')
        act('confirm')
    if baseline:
        act('module',1)
        act('tab',2)
        assert 'T5' in page.inner_text('main')
        original()
        send('夜班')
        assert stock()==12
        act('reviewDoc','TL-001')
        snap('before')
        act('confirm')
        assert stock()==17
        send('早班')
        approve('TL-002')
        assert stock()==22
        print('BEFORE',w,'12 -> 17 ->', stock(), 'same slip, two approvals')
    else:
        act('module',1)
        act('tab',3)
        el('.xf-drill').click()
        page.wait_for_url('**/index.html?return-drill=1')
        assert '总量相同' in el('main').inner_text(),errors
        snap('conflict')
        assert b('receiveTransfer').bounding_box()['y']+40<h
        def download(selector):
            with page.expect_download() as item:
                selector.click()
            return item.value.path().read_text(encoding='utf-8-sig')
        normal=page.evaluate("localStorage.getItem('yl-hotel:v1')")
        assert stock()==12 and not b('passTransfer').count()
        assert el('.xf-delta').all_text_contents()==['少 1只','多 1只']
        assert page.evaluate("""()=>getComputedStyle(document.querySelector('.xf-side i')).animationName""")==('none' if mobile else 'xf-count')
        # Sample the actual CSS timeline, including the delayed receipt bar.
        if not mobile:
            ticket=el('.xf-ticket')
            widths=[]
            for ms in (60,190,440):
                widths.append(ticket.evaluate("""(node,ms)=>{
                    const animations=node.getAnimations({subtree:true})
                    for(const a of animations) {a.pause();a.currentTime=ms}
                    return [...node.querySelectorAll('.xf-pair .xf-side i')]
                        .slice(0,2).map(bar=>bar.getBoundingClientRect().width)
                }""",ms))
                ticket.screenshot(path=OUT/f'motion-{ms}.png',animations='allow')
            assert widths[0][0]>0 and widths[0][1]==0 and 0<widths[1][1]<widths[2][1],widths
            assert widths[2][0]>widths[2][1],widths
        page.keyboard.press('Alt+j')
        page.get_by_role('searchbox',name='查找交接项').fill('J-07')
        pending=download(el('yl-handoff #saveProof'))
        assert '差 -1只' in pending and '差 +1只' in pending and '未入账' in pending,pending
        el('yl-handoff #close').click()
        if mobile:
            act('receiveTransfer')
        else:
            b('receiveTransfer').focus()
            page.keyboard.press('Enter')
        assert page.input_value('#xfLine2')=='2'
        fill('xfLine2','3')
        fill('xfLine4','')
        fill('xfNote','仓联 S-07 重核行号')
        act('confirm')
        assert '尚未实点' in el('#dialog-error').inner_text()
        assert page.evaluate("document.activeElement.id")=='xfLine4'
        assert stock()==12
        snap('missing')
        fill('xfLine4','2e')
        act('confirm')
        assert '#4' in el('#dialog-error').inner_text()
        page.keyboard.press('Escape')
        page.reload()
        assert not b('passTransfer').count()
        act('receiveTransfer')
        assert page.input_value('#xfLine4')=='2e'
        assert page.input_value('#xfLine2')=='3'
        fill('xfLine4','2')
        fill('xfWho','后厨甲')
        act('confirm')
        assert '分开' in el('#dialog-error').inner_text()
        fill('xfWho','仓管乙')
        page.evaluate("""()=>{
          window.originalWrite=Storage.prototype.setItem
          Storage.prototype.setItem=function(){throw new Error('simulated')}
        }""")
        act('confirm')
        assert '未入账' in el('#dialog-error').inner_text()
        assert stock()==12 and len(state()['docs'][-1]['receipts'])==1
        page.evaluate('()=>{Storage.prototype.setItem=window.originalWrite}')
        act('confirm')
        assert stock()==12
        assert b('passTransfer').count() and el('.xf-delta').all_text_contents()==['相符','相符']
        snap('matched')
        act('receiveTransfer')
        fill('xfLine4',0)
        act('dismiss')
        page.wait_for_selector('[data-act=discardReceipt]')
        assert not b('passTransfer').count()
        act('discardReceipt')
        act('confirm')
        act('passTransfer')
        fill('xfReviewer','后厨甲')
        act('confirm')
        assert '分开' in el('#dialog-error').inner_text() and stock()==12
        fill('xfReviewer','复核丙')
        seq=state()['seq']
        b('confirm').evaluate("b=>{b.click();b.click()}")
        assert stock()==17 and state()['seq']==seq+1
        snap('posted')
        act('startTransfer')
        fill('transferNo','ｊ-０７')
        assert 'TL-001' in el('#xfCheck').inner_text()
        for k,v in [('ret2',3),('ret4',2),('returnMaker','早班丁'),('returnShift','早班'),
                    ('returnNote','交接联 J-07'),('transferNo','ｊ-０７')]:
            fill(k,v)
        act('confirm')
        assert 'TL-001' in el('#dialog-error').inner_text() and stock()==17
        snap('duplicate')
        act('dismiss')
        page.reload()
        assert stock()==17
        assert len(state()['docs'][-1]['receipts'])==2
        page.keyboard.press('Alt+j')
        page.get_by_role('searchbox',name='查找交接项').fill('J-07')
        proof=download(el('yl-handoff #saveProof'))
        for label in ['S-07','重核行号','J-07','已通过','原行 #4','复核丙','同联草稿待核']:
            assert label in proof,label
        if not mobile:(OUT/'handoff.txt').write_text(proof,encoding='utf8')
        el('yl-handoff #close').click()
        act('export')
        report=list(csv.reader(io.StringIO(download(b('csv')))))
        assert [r[11] for r in report if r and r[0]=='J-07']==['-1','1','0','0']
        act('export')
        snapshot=json.loads(download(b('json')))
        assert snapshot['db']==state()
        act('resetDrill')
        act('confirm')
        assert stock()==12 and el('.unequal').count()==2
        assert page.evaluate("localStorage.getItem('yl-hotel:v1')")==normal
        # Instead of re-entering the warehouse quantities, correct the sender.
        act('rejectTransfer')
        act('confirm')
        assert '驳回原因' in el('#dialog-error').inner_text()
        fill('xfReason','原联两行写反，请退方确认')
        act('confirm')
        assert stock()==12
        act('retryDoc','TL-001')
        assert page.input_value('#transferNo')=='J-07'
        fill('ret2',2)
        fill('ret4',3)
        act('confirm')
        assert page.input_value('#xfPick')=='TL-002'
        act('receiveTransfer')
        assert not page.input_value('#xfLine2') and not page.input_value('#xfLine4')
        for k,v in [('xfWho','仓管乙'),('xfShift','早班'),('xfNote','S-08'),('xfLine2',2),('xfLine4',3)]:fill(k,v)
        act('confirm')
        act('passTransfer')
        act('confirm')
        assert stock()==17
        page.select_option('#xfPick','TL-001')
        assert '原联两行写反' in el('.xf-next').inner_text()
        act('openTransfer','TL-002')
        assert '更正自 TL-001' in el('.xf-ticket').inner_text()
        assert page.evaluate("localStorage.getItem('yl-hotel:v1')")==normal

        # Ordinary file entry starts empty. Build a real return from a source order.
        page.goto(URL)
        act('module',1)
        act('tab',3)
        assert el('.xf-empty').count()
        original()
        send('夜班',True)
        assert page.input_value('#xfPick')=='TL-001'
        assert stock()==12 and '等待仓管实点' in el('.xf-status').inner_text()
        act('receiveTransfer')
        for k,v in [('xfLine2',2),('xfLine4',3),('xfWho','仓管乙'),('xfShift','早班'),('xfNote','收方联 S-07')]:fill(k,v)
        act('confirm')
        assert stock()==12 and el('.unequal').count()==2
        page.reload()
        act('module',1)
        fill('docTerm','J-07')
        act('openTransfer','TL-001')
        act('receiveTransfer')
        fill('xfLine2',3)
        fill('xfLine4',2)
        fill('xfNote','S-07 重核行号')
        act('confirm')
        act('passTransfer')
        fill('xfReviewer','复核丙')
        act('confirm')
        assert stock()==17
        act('tab',0)
        fill('docTerm','')
        send('早班',True)
        assert 'TL-001' in el('#dialog-error').inner_text() and stock()==17
        act('dismiss')
        before=page.evaluate("localStorage.getItem('yl-hotel:v1')")
        assert json.loads(before)==page.evaluate('JSON.parse(JSON.stringify(db))')
        page.goto(URL+'?return-drill=1')
        act('resetDrill')
        act('confirm')
        assert stock()==12
        el('.drill-strip a').click()
        page.wait_for_selector('#room-entry')
        assert page.evaluate("localStorage.getItem('yl-hotel:v1')")==before
        assert state()==json.loads(before) and stock()==17
        # A second shift can have more than one outstanding handover. The
        # result must describe the just-approved return even after resorting.
        page.goto(URL+'?return-drill=1')
        act('newTransfer')
        page.select_option('#xfIssue','LL-001')
        act('confirm')
        for k,v in [('transferNo','J-08'),('ret1','1'),('returnMaker','厨房丁'),
                    ('returnShift','早班'),('returnNote','另一联')]:
            fill(k,v)
        act('confirm')
        act('receiveTransfer')
        for k,v in [('xfLine1','1'),('xfWho','仓管乙'),('xfShift','早班'),('xfNote','收方联 S-08')]:
            fill(k,v)
        act('confirm')
        page.reload()
        assert page.input_value('#xfPick')=='TL-002'
        act('passTransfer')
        act('confirm')
        assert stock()==13 and state()['docs'][-2]['state']=='待审核'
        assert page.input_value('#xfPick')=='TL-002',page.input_value('#xfPick')
        assert '退料已入库' in el('.xf-status').inner_text()
        assert '中心仓 鲜鲍鱼待重盘' in el('.xf-follow').inner_text()
        assert '听雨厅 鲜鲍鱼待盘' in el('.xf-follow').inner_text()
        snap('queue-posted')
        act('transferCheck',0)
        assert page.input_value('#actual')==''
        fill('actual',13)
        act('recordFood')
        act('confirm')
        act('module',1)
        act('tab',3)
        assert '中心仓' not in el('.xf-follow').inner_text()
        act('transferCheck',0)
        assert page.input_value('#partySearch')=='听雨厅'
        act('kitchenCount','听雨厅')
        for key,v in [('kStart',0),('kEnd',1),('kWaste',0),('kNote','盘存记录 K08')]:
            fill(key,v)
        act('confirm')
        act('module',1)
        act('tab',3)
        assert not el('.xf-follow').count()
        assert stock()==13 and state()['docs'][-2]['state']=='待审核'
        # Independent room use. A return to the centre must not copy the book
        # balance into a count, or alter the 3F discrepancy.
        three=page.evaluate("H.balance(db,'3楼',0)")
        assert (three['book'],three['actual'])==(44,42)
        act('tab',0)
        act('doc','领料')
        fill('party','4楼')
        fill('code','LL-F4')
        fill('rawDoc','纯净水 5 瓶\n矿泉水 6 瓶')
        submit()
        approve('LL-F4')
        four=page.evaluate("H.balance(db,'4楼',1).book")
        act('returnDoc','LL-F4')
        for k,v in [('transferNo','J-09'),('ret1',3),('ret2',2),('returnMaker','客房丁'),
                    ('returnShift','早班'),('returnNote','退回联 J-09')]:
            fill(k,v)
        act('confirm')
        act('receiveTransfer')
        for k,v in [('xfLine1',3),('xfLine2',2),('xfWho','仓管乙'),('xfShift','早班'),('xfNote','收方联 S-09')]:
            fill(k,v)
        act('confirm')
        act('passTransfer')
        act('confirm')
        assert page.evaluate("H.balance(db,'4楼',1).book")==four-5
        act('transferCheck',0)
        assert page.input_value('#floor')=='4楼' and page.input_value('#item')=='1'
        assert page.input_value('#qty')==''
        assert b('expandRoom',1).get_attribute('aria-expanded')=='true'
        fill('qty',0)
        act('register')
        act('confirm')
        assert page.evaluate("H.balance(db,'4楼',1).actual")==0
        act('module',1)
        act('tab',3)
        assert page.input_value('#xfPick')=='TL-003' and not el('.xf-follow').count()
        assert page.evaluate("H.balance(db,'3楼',0)")==three and stock()==13
        assert page.evaluate("localStorage.getItem('yl-hotel:v1')")==before
        print('PASS',w,'12 -> hold at 12 -> 17 -> 17; reject/retry, draft, write failure, TXT/CSV/JSON, isolated reset')
    assert not errors,errors
    ctx.close()

if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=OUT) as tmp:
        os.environ.update(TEMP=tmp,TMP=tmp,TMPDIR=tmp)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel='chrome',headless=True,
                args=['--disable-gpu','--disable-background-networking','--renderer-process-limit=2'])
            print('Chrome',browser.version)
            try:
                for w,h in [(1440,900),(390,844)]:
                    exercise(browser,w,h,'--baseline' in sys.argv)
            finally:
                browser.close()
