"""Offline file:// rehearsal with a fresh Chrome context, no existing profile."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
URL = (HERE.parent / "index.html").as_uri()


def exercise(browser, width, height):
    ctx = browser.new_context(offline=True, viewport=dict(width=width, height=height),
                              is_mobile=width <= 600, has_touch=width <= 600)
    page = ctx.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.goto(URL)
    el = page.locator

    def act(name, value=None):
        selector = f'[data-act="{name}"]' + ('' if value is None else f'[data-val="{value}"]')
        el(selector).first.click()

    def open_trial():
        act('module', 1)
        act('tab', 2)
        assert el('main h1').inner_text() == '差异试算'

    def state():
        return page.evaluate("JSON.parse(localStorage.getItem('yl-hotel:v1'))")

    def check(label):
        assert not errors, errors
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), label
        assert not el('#modal').is_visible(), el('#dialog-error').text_content() if el('#modal').is_visible() else label

    def shot(name):
        page.evaluate('scrollTo(0,0)')
        page.screenshot(path=HERE/f'trial-{name}-{width}.png', full_page=True, animations='disabled')

    def change_quantity(qty):
        act('trialQuantity', 2)
        el('#trialQty').fill(qty)
        act('confirm')

    before = state()
    open_trial()
    assert el('.trial-total strong').all_text_contents() == ['13', '1']
    assert '同量法冲突 2 / 2' in el('.trial-status').inner_text()
    assert 'P3 缺盘' in el('.trial-status').inner_text()
    assert 'P4' in el('.trial-ticket').last.inner_text() and 'P5' in el('.trial-ticket').last.inner_text()
    check('normal')
    if width == 1440:
        shot('split')
    act('trialTime', 10)
    assert el('.trial-total strong').all_text_contents() == ['8', '6']
    assert '超窗 20 分' in el('.trial-ticket').last.inner_text()
    el('.trial-panel summary').click()
    assert 'T5 → P5' in el('.trial-panel details pre').inner_text()
    act('trialTime', 30)
    act('trialExclude', 0)
    assert el('.trial-total strong').all_text_contents() == ['9', '5']
    act('trialExclude', 0)
    change_quantity('2e')
    assert '数量' in el('#dialog-error').inner_text()
    el('#trialQty').fill('4')
    act('confirm')
    check('contested')
    assert '至少缺 2 · 争用 4' in el('.trial-total').inner_text()
    assert '争用 2–3套' in el('.trial-ticket').last.inner_text()
    if width == 390:
        shot('contested')
    change_quantity('5')
    act('trialEdit')
    original = el('#trialSlips').input_value()
    el('#trialSlips').fill(original.replace('P4,P5', 'P4,P9'))
    act('confirm')
    assert 'P9' in el('.trial-ticket').last.inner_text()
    assert el('.trial-total strong').all_text_contents() == ['8', '6']
    act('trialReset')
    act('confirm')
    assert before == state()
    el('#trialNote').fill('下一班补盘 P3，核对 T5 原联')
    act('trialSave')
    act('confirm')
    check('saved')
    saved = state()
    draft = saved.pop('trialHandoff')
    assert before == saved and 'P3' in draft['input']['note']
    act('trialTime', 10)
    page.reload()
    open_trial()
    assert el('.trial-total strong').all_text_contents() == ['13', '1']
    assert 'P3' in el('#trialNote').input_value()
    page.keyboard.press('Alt+j')
    page.get_by_role('searchbox', name='查找交接项').fill('换班差异试算')
    assert '下一班补盘 P3' in el('yl-handoff #list').inner_text()
    el('yl-handoff #list section button').click()
    assert 'T5 → P4 待核 3套' in el('#modal').inner_text()
    page.keyboard.press('Escape')
    with page.expect_download() as event:
        el('yl-handoff #saveProof').click()
    text = event.value.path().read_text(encoding='utf-8-sig')
    for value in ['T5 → P5 待核 2套', 'P6 少 1套，未解释 1套', 'P3 缺盘', '下一班补盘 P3', 'T3 → P1 ×', '13:40']:
        assert value in text, value
    if width == 1440:
        (HERE/'trial-handoff.txt').write_text(text, encoding='utf-8')
    el('yl-handoff #close').click()

    # Current floor records must not inherit the independent cabinet receipts.
    el('#trialSource').select_option('0')
    act('confirm')
    assert el('.trial-total strong').all_text_contents() == ['0', '2']
    act('trialEdit')
    assert not el('#trialCounts').is_editable()
    assert '#26' in el('#trialCounts').input_value() and el('#trialSlips').input_value() == ''
    el('#trialSlips').fill('纸01 牙具 套 3楼 早 13:55 退 2 #26 待核')
    act('confirm')
    assert el('.trial-total strong').all_text_contents() == ['2', '0']
    assert '班次未知' in el('.trial-edge').inner_text()
    check('live')
    act('trialReset')
    act('confirm')
    act('trialEdit')
    el('#trialCounts').fill('B1 沐浴露 瓶 5楼 晚 20:00 8 5\nB2 沐浴露 瓶 5楼 晚 20:00 10 7')
    el('#trialSlips').fill('T8 沐浴露 瓶 5楼 晚 19:59 退 3 * 待核')
    act('confirm')
    assert el('.trial-total strong').all_text_contents() == ['0', '6']
    assert '至少缺 3 · 争用 3' in el('.trial-total').inner_text()
    assert '0 对待核' in el('.trial-status').inner_text()
    check('counterexample')
    current = state()
    assert draft == current.pop('trialHandoff')
    assert before == current
    ctx.close()
    print('PASS', width, 'file:// offline; 13/1 -> 8/6; conflict 4; TXT, snapshot, #26, counterexample; ledger unchanged')


if __name__ == '__main__':
    with TemporaryDirectory(dir=HERE) as tmp:
        os.environ.update(TEMP=tmp, TMP=tmp, TMPDIR=tmp)
        with sync_playwright() as pw:
            chrome = pw.chromium.launch(channel='chrome', headless=True,
                args=['--disable-gpu', '--disable-background-networking', '--renderer-process-limit=2'])
            print('Chrome', chrome.version)
            for size in [(1440, 900), (390, 844)]:
                exercise(chrome, *size)
            chrome.close()
