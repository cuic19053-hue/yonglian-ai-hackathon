"""Offline failure injection in disposable Chrome profiles. Never opens a user profile."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = (Path(__file__).resolve().parents[1] / 'index.html').as_uri()
STATE = "JSON.parse(localStorage.getItem('yl-hotel:v1'))"


def act(page, name, value=None):
    sel = f'[data-act="{name}"]'
    if value is not None:
        sel += f'[data-val="{value}"]'
    page.locator(sel).first.click()


def block_writes(page, once=False):
    page.evaluate("""once => {
        window.originalSet = Storage.prototype.setItem
        Storage.prototype.setItem = function() {
            if (once) Storage.prototype.setItem = window.originalSet
            throw new DOMException('Injected fault', 'QuotaExceededError')
        }
    }""", once)


def snapshot(page):
    with page.expect_download() as download:
        page.locator('#notice [data-act=json]').click()
    return json.loads(download.value.path().read_text(encoding='utf-8-sig'))


def check(browser, width):
    ctx = browser.new_context(offline=True, viewport=dict(width=width, height=840))
    ctx.set_default_timeout(12000)
    errors = []
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    old = page.evaluate(STATE)
    assert old['reports'][0].startswith('五花肉 6')
    act(page, 'module', 2)
    block_writes(page, True)
    page.fill('#rawFood', '五花肉 1 千克')
    assert '仅保留在本页' in page.inner_text('#notice')
    assert page.evaluate(STATE) == old
    assert snapshot(page)['db']['reports'][0] == '五花肉 1 千克'
    act(page, 'queue')
    page.check('#dup')
    act(page, 'confirm')
    assert page.evaluate(STATE)['orders'][0]['reports'][0] == '五花肉 1 千克'
    assert not page.inner_text('#notice')

    # A sustained failure across a page switch may not create an approval or a movement.
    act(page, 'module', 1)
    previous = page.evaluate(STATE)
    block_writes(page)
    page.fill('#party', '仓储测试')
    page.fill('#rawDoc', '牙具 12 套')
    act(page, 'module', 0)
    act(page, 'module', 1)
    assert page.input_value('#rawDoc') == '牙具 12 套'
    act(page, 'submitDoc')
    act(page, 'confirm')
    assert '未入账' in page.inner_text('#dialog-error')
    assert page.evaluate(STATE) == previous
    assert page.evaluate('db.docs.length') == len(previous['docs'])
    act(page, 'dismiss')
    page.evaluate('() => { Storage.prototype.setItem = window.originalSet }')
    act(page, 'retrySave')
    page.reload()
    act(page, 'module', 1)
    assert page.input_value('#rawDoc') == '牙具 12 套'
    act(page, 'submitDoc')
    act(page, 'confirm')
    assert page.evaluate(STATE)['docs'][-1]['state'] == '待审核'

    # Even a modal draft must survive a failed write and a failed submission.
    previous = page.evaluate(STATE)
    block_writes(page)
    act(page, 'returnDoc', 'LL-001')
    page.fill('#ret1', '3')
    page.fill('#returnNote', '合成晚班 002')
    assert '仅在本页' in page.inner_text('#returnSave')
    act(page, 'confirm')
    assert '未入账' in page.inner_text('#dialog-error')
    assert page.evaluate(STATE) == previous
    act(page, 'dismiss')
    local = snapshot(page)
    assert local['db']['returnDrafts']['LL-001']['quantities']['1'] == '3'
    assert len(local['db']['docs']) == len(previous['docs'])
    page.evaluate('() => { Storage.prototype.setItem = window.originalSet }')
    act(page, 'retrySave')
    page.reload()
    act(page, 'module', 1)
    act(page, 'returnDoc', 'LL-001')
    assert page.input_value('#ret1') == '3'
    assert page.input_value('#returnNote') == '合成晚班 002'
    act(page, 'confirm')
    assert page.evaluate(STATE)['docs'][-1]['state'] == '待审核'
    assert not page.evaluate(STATE)['returnDrafts']
    assert page.evaluate('H.stock(db,6).now') == 24

    # Open two actual pages; the older one may export local edits, never overwrite the newer disk.
    other = ctx.new_page()
    other.goto(URL)
    act(other, 'register')
    act(other, 'confirm')
    newer = other.evaluate(STATE)
    page.fill('#rawDoc', '客用拖鞋 2 双')
    assert '其他页面' in page.inner_text('#notice')
    local = snapshot(page)
    assert '旧版本' in local['storageWarning']
    assert local['db']['docDrafts']['送货']['raw'] == '客用拖鞋 2 双'
    act(page, 'submitDoc')
    act(page, 'confirm')
    assert '旧版本' in page.inner_text('#dialog-error')
    assert other.evaluate(STATE) == newer
    other.close()
    page.reload()
    assert page.evaluate('db.seq') == newer['seq']

    # Simulate a v1 seed from before the new fields and an incomplete save.
    page.evaluate("""() => {
        const seed = Hotel.seed()
        for (const b of seed.laundry) for (const r of b.returns) {
            delete r.receipt; delete r.loss; delete r.correctionOf
        }
        localStorage.setItem('yl-hotel:v1',JSON.stringify(seed))
    }""")
    page.reload()
    assert not page.inner_text('#notice')
    assert page.evaluate('H.batchInfo(db.laundry[1]).problem') == 2
    assert page.evaluate('H.balance(db,"3楼",0).diff') == -2
    page.evaluate("localStorage.setItem('yl-hotel:v1',JSON.stringify({version:1,events:[]}))")
    page.reload()
    assert '临时合成数据' in page.inner_text('#notice')
    act(page, 'register')
    act(page, 'confirm')
    assert page.evaluate(STATE) == dict(version=1, events=[])
    assert not errors, errors
    ctx.close()
    print('PASS', width, 'transient failure, persistent failure, retry, stale page, v1, incomplete save')


if __name__ == '__main__':
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(headless=True, channel='chrome',
                                    args=['--disable-gpu', '--disable-background-networking', '--renderer-process-limit=2'])
        for size in (1440, 390):
            check(chrome, size)
        chrome.close()
