"""Offline acceptance for the installed file:// entry, with fresh synthetic contexts."""
import csv
import io
import os
import sys
import tempfile

from playwright.sync_api import sync_playwright
from frontdesk import start_session, act, submit, state, ROOT
from interaction import check_layout

OUT = ROOT / 'test' / 'pack-evidence'
CAPTURE = '--evidence' in sys.argv


def verify(browser, width):
    p, errors = start_session(browser, width)
    assert p.url == (ROOT / 'index.html').as_uri()

    def capture(name):
        check_layout(p, name)
        if CAPTURE:
            p.mouse.move(0, 0)
            p.evaluate('() => document.fonts.ready')
            p.screenshot(path=OUT / f'{width}-{name}.png')

    def read_export(name=None):
        with p.expect_download() as event:
            act('pack-export')
        dl = event.value
        assert '内部勿外发-2026-12-YR-001' in dl.suggested_filename
        raw = dl.path().read_bytes()
        if CAPTURE and name and width == 1440:
            (OUT / (name + '.csv')).write_bytes(raw)
        rows = list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))))
        assert len(rows) == 7 and all(None not in r and None not in r.values() for r in rows)
        assert all(r['报价月'] == '2026-12' and r['编号'] == 'YR-001' for r in rows)
        assert [r['项目编号'] for r in rows if r['项目编号']] == ['B1']
        return next(r for r in rows if r['项目编号'] == 'B1')

    # Start from a real unlinked project. Create V1 through the existing confirmation UI.
    if width == 1440:
        capture('entry')
    act('pack')
    assert '无引用本品的快照' in p.inner_text('#packResults')
    assert '待关联 · B1' in p.inner_text('#packResults')
    p.keyboard.press('Escape')
    assert state() is None
    act('review-project', 'B1')
    submit()
    original = state()
    assert original['bids'][0]['quote']['rev'] == 1
    act('pack')
    assert '折算后涨价' in p.inner_text('#packDecision')
    assert '-51.60' in p.inner_text('#packDecision')
    assert '119,784.53' in p.inner_text('.pack-result[data-bid="B1"]')
    assert '本品亏损 1 份 · 整标亏损 0 份' in p.inner_text('#packResults')
    if width == 1440:
        capture('loss')
    bid = read_export('loss')
    assert (bid['取值依据'], bid['本品毛利元'], bid['毛利变动元'], bid['试算整单毛利元']) == (
        'V1 · C0', '-51.6', '-1032', '119784.53')

    # Keep the school quote fixed and force the whole bid below zero.
    p.fill('#offernet', '0.25')
    assert '整标亏损 1 份' in p.inner_text('#packResults')
    assert '-19,535.47' in p.inner_text('.pack-result[data-bid="B1"]')
    if width == 1440:
        capture('bid-loss')
    p.fill('#offernet', '10')
    assert p.is_disabled('#packDownload') and '1,496.40' in p.inner_text('#packDecision')
    p.fill('#offernet', '7.1')
    assert '盈亏反转' in p.inner_text('#packDecision')
    assert '21.08' in p.inner_text('.pack-own')
    p.check('#packWhole')
    assert '-15.60' in p.inner_text('.pack-own') and '7.108' in p.inner_text('.pack-own')
    assert '122 箱' in p.inner_text('.pack-compare')
    assert p.locator('.pack-line strong').first.evaluate('e=>e.offsetHeight<=40')
    assert p.evaluate("""() => document.querySelector('.pack-compare').getBoundingClientRect().bottom
        <= document.querySelector('.pack-dialog .modal-foot').getBoundingClientRect().top""")
    capture('whole')
    bid = read_export('whole')
    assert [bid[f] for f in ('整箱数','整箱余量kg','本品毛利元','另一口径本品毛利元')] == [
        '122','6.2','-15.6','21.08']
    assert state() == original
    p.reload()
    act('pack')
    assert p.is_checked('#packWhole') and p.input_value('#offernet') == '7.1'
    p.fill('#offernet', '999.9999')
    assert '净重' in p.inner_text('.pack-hold')
    p.fill('#offerprice', '99999.999')
    assert '单价' in p.inner_text('.pack-hold')
    p.fill('#offerprice', '42.00')
    p.fill('#offernet', '')
    assert '每箱净重' in p.inner_text('.pack-hold')
    assert not p.locator('.pack-figures').count()
    if width == 390:
        capture('blocked')
    bid = read_export('blocked')
    assert not bid['本品毛利元'] and not bid['新折元/公斤'] and '净重' in bid['重核原因与动作']
    p.fill('#offerunit', '筐')
    assert '无法换算' in p.inner_text('.pack-hold') and p.is_disabled('#packWhole')
    p.fill('#offerunit', '公斤')
    p.fill('#offerprice', '6')
    assert '-51.60' in p.inner_text('.pack-own') and p.is_disabled('#offernet')
    p.fill('#packTo', '2027-02')
    p.fill('#packFrom', '2027-01')
    assert '未覆盖报价月' in p.inner_text('.pack-hold')
    p.click('#packExample')
    assert p.input_value('#offernet') == '7' and not p.is_checked('#packWhole')
    p.fill('#offersource', '=1+1,"样例"')
    assert read_export()['新单来源'] == '\'=1+1,"样例"'
    assert state() == original
    p.keyboard.press('Escape')
    act('import')
    p.fill('#data', '商品编号,采购成本,单位\nYR-001,42,筐')
    assert '单位“筐”' in p.inner_text('#preview') and p.is_disabled('#submit')
    p.keyboard.press('Escape')
    act('pack')
    p.locator('.pack-result[data-bid="B1"] [data-act="inspect-project"]').click()
    assert '青禾实验学校食材配送项目' in p.inner_text('.bid-main')
    assert state() == original and not errors, errors
    p.context.close()
    print('PASS', width, 'file:// index.html, V1, cartons, reload, missing/unknown, month, CSV, no writes, project')


if __name__ == '__main__':
    if CAPTURE:
        OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / 'test') as scratch:
        os.environ.update(TMP=scratch, TEMP=scratch, TMPDIR=scratch)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome', headless=True, downloads_path=scratch,
                                         args=['--disable-background-networking'])
            print('Chrome', browser.version)
            for width in (1440, 390, 320):
                verify(browser, width)
            browser.close()
