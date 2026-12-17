"""Serial, file-only acceptance with disposable Chrome profiles."""
import csv
import io
import os
import sys
import tempfile
from playwright.sync_api import sync_playwright
from frontdesk import ROOT, start_session, act, submit, state, ui
from interaction import check_layout, repeat_submit

OUT = ROOT / 'test' / 'round2'
BEFORE = '--before' in sys.argv
CAPTURE = '--evidence' in sys.argv


def verify(browser, width):
    p, errors = start_session(browser, width, reduced=width == 320)

    def shot(label):
        check_layout(p, label)
        if CAPTURE:
            p.mouse.move(0, 0)
            p.evaluate('() => document.fonts.ready')
            p.screenshot(path=OUT / f'{width}-{label}.png')

    act('review-project', 'B1')
    submit()
    initial = state()
    v1 = initial['bids'][0]['quote']
    print(width, v1['rev'], {k:v1['data'][k] for k in ['count','revenue','profit','cost','margin','low']})
    act('pack')
    p.fill('#offernet', '7.15')
    p.check('#packWhole')
    print(p.inner_text('.pack-result[data-bid="B1"]'))
    assert '26.40' in p.inner_text('.pack-own') and '121 箱' in p.inner_text('.pack-compare')
    if BEFORE:
        assert not p.locator('[data-act="drop-pack"]').count(), 'Baseline requires the original application'
        shot('before')
        act('inspect-project', 'B1')
        act('assembly')
        shot('before-assembly')
        print(p.inner_text('#modal'))
        assert state() == initial and not errors
    else:
        after(p, width, shot, initial)
        assert not errors, errors
    p.context.close()
    print('PASS', width)


def after(p, width, shot, initial):
    def readback(name):
        with p.expect_download() as event:
            submit()
        data = event.value.path().read_bytes()
        if width == 1440 and CAPTURE:
            (OUT / (name + '.csv')).write_bytes(data)
        return list(csv.reader(io.StringIO(data.decode('utf-8-sig'))))

    if width <= 700:
        p.locator('[data-act="drop-pack"][data-id="B1"]').tap()
    else:
        p.locator('[data-act="drop-pack"][data-id="B1"]').focus()
        p.keyboard.press('Enter')
    p.wait_for_selector('#dropResult')
    assert '7.15' == p.input_value('#drop-net')
    assert '分批后由盈转亏' in p.inner_text('#dropResult')
    assert '119,064.53' in p.inner_text('#dropResult')
    p.wait_for_timeout(600)
    shot('after')
    bounds = p.evaluate("""() => [document.getElementById('dropResult').getBoundingClientRect().bottom,
        document.querySelector('#modal .modal-foot').getBoundingClientRect().top]""")
    print('result_bottom, footer_top', bounds)
    assert bounds[0] <= bounds[1]
    assert '7.167' in p.inner_text('#dropMore') and '36.48' in p.inner_text('#dropMore')
    p.click('#dropTry')
    assert '68.40' in p.inner_text('#dropResult')
    p.check('#ack')
    ui.click_submit()
    assert '新依据' in p.inner_text('#error') and state() == initial
    p.click('#dropReset')
    assert not p.is_checked('#ack') and '7.15' == p.input_value('#drop-net')
    p.check('#ack')
    p.fill('#drop-loads','1')
    assert '两种买法箱数相同' in p.inner_text('#dropResult') and not p.is_checked('#ack')
    p.fill('#drop-loads','20')
    if width == 320:
        assert not p.evaluate("document.querySelector('#dropResult').getAnimations({subtree:true}).length")
    elif CAPTURE and width == 1440:
        # Seek the actual animations for repeatable frames, without changing rendered data.
        p.evaluate("""() => {for(const a of document.querySelector('#dropResult').getAnimations({subtree:true})){
          a.pause();a.currentTime=0}}""")
        for ms in (0,140,360,550):
            p.evaluate("""t=>{for(const a of document.querySelector('#dropResult').getAnimations({subtree:true}))a.currentTime=t}""", ms)
            p.locator('#dropResult').screenshot(path=OUT / f'motion-{ms}.png')
    p.select_option('#drop-method','list')
    assert len(p.input_value('#drop-loads').split(',')) == 20
    p.fill('#drop-loads','430,429.999')
    assert p.is_disabled('#submit') and '还差 0.001 公斤' in p.inner_text('#dropResult')
    assert not p.locator('.drop-plot').count()
    shot('invalid')
    p.fill('#drop-loads','430,430')
    assert '122 箱' in p.inner_text('#dropResult') and '-15.60' in p.inner_text('#dropResult')
    p.fill('#drop-to','2026-11')
    assert p.is_disabled('#submit')
    p.click('#dropReset')
    p.fill('#drop-source','')
    assert p.is_disabled('#submit') and '供货单号' in p.inner_text('#dropResult')
    p.fill('#drop-source','模拟新单 · 第 2 行')
    ui.click_submit()
    assert '核对' in p.inner_text('#error')
    assert state() == initial
    p.check('#ack')
    repeat_submit(p)
    assert len(state()['bids'][0]['deliveries']) == 1
    assert state()['bids'][1:] == initial['bids'][1:]
    assert state()['bids'][0]['quote'] == initial['bids'][0]['quote']
    assert state()['pricing'] == initial['pricing']
    p.reload()
    act('drop-quote','B1')
    assert p.input_value('#drop-net') == '7.15'
    p.check('#ack')
    ui.click_submit()
    assert '已交接' in p.inner_text('#error')
    p.keyboard.press('Escape')
    act('nav','bids')
    panel = p.locator('.bid-main .drop-panel')
    assert '待投标复核' in panel.inner_text()
    act('assembly')
    assert '待投标复核' in p.inner_text('#modal')
    raw = ui.download()
    assert 'D1 · 逐批整箱' in str(raw) and '-771.6' in str(raw)
    act('drop-reply', '1')
    assert '模拟配送计划' in p.inner_text('#modal')
    p.check('#ack')
    ui.click_submit()
    assert '处理意见' in p.inner_text('#error')
    p.fill('#dropNote','内部试单：退回询价，暂缓定稿')
    assert not p.is_checked('#ack')
    submit()
    assert '退回采购重询' in panel.inner_text() and '内容已变化' in p.inner_text('.assembly-status')
    assert '1 项待处理' in panel.inner_text()
    assert '退回采购重询' in ui.hand('分批核价', True)
    act('assembly')
    shot('assembly')
    sheet = readback('internal-demo')
    assert '退回询价' in str(sheet) and '退回采购重询' in str(sheet)
    row = next(r for r in sheet if r[0].startswith('D1 ·'))
    assert row[-7:] == ['B1','C0','4.80','15','7.167','36.48','8.05']
    assert state()['bids'][0]['assembly']['edition'] == 2
    act('bid-quote')
    assert '退回采购重询' in p.inner_text('[data-act="drop-quote"]')
    act('export')
    customer = readback('customer-demo')
    assert len(customer) == 203 and customer[-1][-1] == '564429.35'
    assert not any(k in str(customer) for k in ['模拟新单','配送计划','退回询价','成本','毛利','云栖','澄湾','林晓','分批'])
    act('choose')
    act('pick','S2')
    act('step-month','1')
    assert state()['month'] == '2027-01' and state()['active'] == 'S2'
    assert not p.locator('[data-act="drop-quote"]').count()
    assert '原 V1' in ui.hand('分批核价')
    act('nav','bids')
    act('bid','B1')
    act('bid-quote')
    assert state()['month'] == '2026-12' and state()['active'] == 'S1'
    act('adjust', 'YR-001')
    p.fill('#cost','5.85')
    submit()
    act('nav','bids')
    assert '报价变动' in panel.inner_text()
    act('drop-again','YR-001')
    assert p.is_disabled('#submit')
    p.keyboard.press('Escape')
    act('link')
    p.check('#replaceAck')
    submit()
    assert '已换版，重算' in panel.inner_text() and '已失效' in panel.inner_text()
    panel.scroll_into_view_if_needed()
    p.wait_for_selector('#toast',state='hidden')
    shot('stale')
    act('drop-again','YR-001')
    submit()
    assert 'D2 · V2 · 待投标复核' in panel.inner_text()
    act('drop-reply','2')
    p.select_option('#dropAction','reply')
    p.fill('#dropNote','按最新计划完成内部核价，送标另审')
    submit()
    assert '已回签' in panel.inner_text() and '0 项待处理' in panel.inner_text()
    assert '没有匹配' in ui.hand('分批核价')
    act('drop-reply','2')
    p.select_option('#dropAction','withdraw')
    p.fill('#dropNote','更换交货计划，待重新询价')
    submit()
    assert '历史核价 2 份' in panel.inner_text()
    assert not p.locator('.drop-item').count()
    p.reload()
    act('nav','bids')
    assert '历史核价 2 份' in panel.inner_text() and p.is_hidden('#warning')
    assert state()['bids'][0]['history'][0] == initial['bids'][0]['quote']


if __name__ == '__main__':
    if CAPTURE:
        OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / 'test') as scratch:
        os.environ.update(TMP=scratch, TEMP=scratch, TMPDIR=scratch)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome', headless=True, downloads_path=scratch,
                                          args=['--disable-background-networking'])
            try:
                print('Chrome', browser.version)
                for w in ((1440, 390) if BEFORE else (1440, 390, 320)):
                    verify(browser, w)
            finally:
                browser.close()
