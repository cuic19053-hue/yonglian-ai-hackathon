"""Fresh-day journeys with independent input, action counts and exported values."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
import csv
import io

URL = (Path(__file__).resolve().parents[1] / "index.html").as_uri()


def exercise(browser, width, height):
    errors, online_requests = [], []
    ctx = browser.new_context(offline=True, viewport=dict(width=width, height=height),
                              is_mobile=width < 600, has_touch=width < 600)
    ctx.set_default_timeout(12000)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: online_requests.append(r.url) if r.url.startswith('http') else None)
    page.goto(URL)
    actions = []

    def act(name, value=None):
        selector = f'[data-act="{name}"]'
        if value is not None:
            selector += f'[data-val="{value}"]'
        page.locator(selector).first.click()
        actions.append(name)

    def fill(key, value):
        page.fill('#' + key, str(value))
        actions.append(key)

    def confirm(name, value=None):
        act(name, value)
        act('confirm')
        assert not page.locator('#modal').is_visible(), page.inner_text('#dialog-error')

    def state():
        return page.evaluate("JSON.parse(localStorage.getItem('yl-hotel:v1'))")

    def view():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors

    def download(name):
        act('export')
        with page.expect_download() as event:
            act(name)
        return event.value.path().read_text(encoding='utf-8-sig')

    # A fully prepared draft must be distinguishable from a submitted order.
    act('module', 2)
    act('post', 1)
    fill('rawFood', '黄瓜 4 千克')
    assert '未提交' in page.inner_text('#foodPreview')
    page.reload()
    page.keyboard.press('Alt+j')
    page.get_by_role('searchbox', name='查找交接项').fill('六岗已齐')
    assert '草稿 10 种' in page.locator('yl-handoff #list').inner_text()
    page.locator('yl-handoff #close').click()
    act('module', 2)
    act('post', 1)
    act('none')
    act('dismiss')
    assert page.input_value('#rawFood') == '黄瓜 4 千克'
    confirm('none')
    assert page.input_value('#rawFood') == '无需求'
    assert state()['reportOriginals']['1'] == '黄瓜 4 千克'
    for k in (0,2,3,4,5):
        act('post', k)
        confirm('none')
    assert '六岗均无需求' in page.inner_text('#foodPreview')
    page.keyboard.press('Alt+j')
    page.get_by_role('searchbox', name='查找交接项').fill('六岗均无需求')
    page.locator('yl-handoff #list section button').click()
    page.locator('#modal summary').filter(has_text='凉菜岗').click()
    assert '黄瓜 4 千克' in page.inner_text('#modal')
    act('dismiss')
    page.locator('yl-handoff #close').click()
    assert not state()['orders']
    assert ['草稿核对前','凉菜','1','黄瓜 4 千克'] in list(csv.reader(io.StringIO(download('csv'))))
    assert not page.locator('#modal').is_visible()
    confirm('reset')

    # Compare identical six-item input using both paths in an isolated browser.
    page.select_option('#floor', '4楼')
    counts = [20, 36, 22, 15, 20, 16]
    actions.clear()
    for i, qty in enumerate(counts):
        act('countItem', i)
        fill('qty', qty)
        confirm('register')
    single = len(actions)
    stored = state()
    assert [r['qty'] for r in stored['room'] if r['floor'] == '4楼'] == counts
    confirm('reset')
    page.select_option('#floor', '4楼')
    actions.clear()
    act('floorSheet')
    for i, qty in enumerate(counts):
        fill('sheetQty'+str(i), qty)
    act('confirm')
    act('confirm')
    sheet = len(actions)
    assert (single, sheet) == (24, 9)
    assert [r['qty'] for r in state()['room'] if r['floor'] == '4楼'] == counts
    view()

    # Rejected receipt on a separate supplier. Only correct the one disputed count.
    act('module', 1)
    fill('party', '莲池纸品')
    fill('sourceNo', 'Z01')
    fill('rawDoc', '卷纸 7 卷\n矿泉水 2 瓶')
    confirm('submitDoc')
    act('reviewDoc', 'SH-002')
    page.select_option('#verdict', 'no')
    fill('why', '卷纸实际为 8 卷')
    act('confirm')
    actions.clear()
    act('retryDoc', 'SH-002')
    assert page.input_value('#party') == '莲池纸品'
    assert page.input_value('#sourceNo') == 'Z01'
    field = page.locator('#rawDoc')
    field.evaluate('t => {t.focus();t.setSelectionRange(3,4)}')
    field.press('8')
    actions.append('correct')
    confirm('submitDoc')
    retry = len(actions)
    assert retry == 4
    assert state()['docs'][-1]['raw'] == '卷纸 8 卷\n矿泉水 2 瓶'
    confirm('reviewDoc', 'SH-003')

    # Entirely new post text, including a duplicate alias separated by a blank line.
    act('module', 2)
    for k, raw in enumerate(['番茄 3 千克', '黄瓜 1 千克', '品名 数量 单位\n红东星斑 2.4 kg\n\n东星斑 2.4 千克',
                             '面粉 4 千克', '葱 1 千克', '生姜 0.2 千克']):
        act('post', k)
        fill('rawFood', raw)
    view()
    act('queue')
    page.check('#dup')
    act('confirm')
    assert page.input_value('#buy7') == '2.4'
    confirm('orderReview', 'CG-001')
    act('receiveOrder', 'CG-001')
    fill('party', '新湖食品')
    fill('sourceNo', 'D-0001')
    fill('arrive7', '2.4')
    fill('arrive15', '2e')
    act('submitDoc')
    assert '错误行' in page.inner_text('#toast')
    assert len(state()['docs']) == 5
    fill('arrive15', '2*')
    act('submitDoc')
    assert '实收数量只能' in page.inner_text('#parsed')
    assert not page.locator('#modal').is_visible() and len(state()['docs']) == 5
    fill('arrive15', '')
    confirm('submitDoc')
    assert page.evaluate('H.stock(db,7).now') == 5.9
    confirm('reviewDoc', 'SH-004')
    assert page.evaluate('H.stock(db,7).now') == 8.3
    act('doc', '领料')
    fill('party', '湖心阁')
    fill('rawDoc', '东星斑 1.8 千克\n黄瓜 0.1 千克')
    confirm('submitDoc')
    confirm('reviewDoc', 'LL-003')
    assert page.evaluate('H.stock(db,7).now') == 6.5
    act('returnDoc', 'LL-003')
    fill('ret1', '0.2')
    page.locator('#ret2').press_sequentially('2e')
    fill('returnNote', '晚宴退回 T09')
    fill('returnShift', '夜班')
    act('confirm')
    assert '黄瓜' in page.inner_text('#dialog-error')
    assert len(state()['docs']) == 7
    page.reload()
    page.keyboard.press('Alt+j')
    page.get_by_role('searchbox', name='查找交接项').fill('LL-003 · 退料草稿')
    info = page.locator('yl-handoff #list').inner_text()
    assert all(s in info for s in ['未提交','夜班','晚宴退回 T09','输入「2e」']), info
    page.locator('yl-handoff #close').click()
    report = list(csv.reader(io.StringIO(download('csv'))))
    assert any(r[:6]==['未提交','LL-003','','2','黄瓜 0.1 千克','2e'] for r in report)
    act('module', 1)
    assert '继续退料' in page.inner_text('#docRows')
    act('returnDoc', 'LL-003')
    restored = [page.input_value('#'+k) for k in ('ret1','ret2','returnNote','returnShift')]
    assert restored == ['0.2','2e','晚宴退回 T09','夜班'], restored
    fill('ret2', '')
    act('confirm')
    assert not state()['returnDrafts']
    assert page.evaluate('H.stock(db,7).now') == 6.5
    confirm('reviewDoc', 'TL-001')
    assert page.evaluate('H.stock(db,7).now') == 6.7
    act('module', 2)
    act('tab', 2)
    page.select_option('#food', '7')
    fill('saleParty', '湖心阁')
    fill('saleQty', 2)
    confirm('recordFood')
    assert page.evaluate('H.trace(db,7).diff') is None
    act('traceMode', '仓库实盘')
    fill('actual', '6.65')
    confirm('recordFood')
    view()
    t = page.evaluate('H.trace(db,7)')
    assert [t[key] for key in ['issued', 'expected', 'stockDiff', 'issuedDiff', 'diff']] == [5.6,5.6,0.05,0,0.05]
    page.keyboard.press('Alt+j')
    page.get_by_role('searchbox', name='查找交接项').fill('东星斑')
    food = page.locator('yl-handoff #list section').filter(has_text='仓库推算流出')
    assert '0.05' in food.inner_text()
    page.get_by_role('combobox', name='筛选交接环节').select_option(label='第14行 · 食材')
    with page.expect_download() as event:
        page.locator('yl-handoff #saveProof').click()
    text = event.value.path().read_text(encoding='utf-8-sig')
    for token in ['筛选结果 1 条', '湖心阁', '海鲜岗 #4', '重复未计', 'TL-001', '本次退 0.2千克', '流出减理论 0.05']:
        assert token in text, (token,text)
    assert '鲍鱼' not in text and '黄瓜' not in text
    food.locator('button').click()
    detail = page.inner_text('#modal')
    for s in ['湖心阁', '清蒸东星斑', 'SH-004', 'CG-001', '海鲜 #2', '海鲜 #4', 'LL-003', 'TL-001', '夜班']:
        assert s in detail, (s, detail)
    act('dismiss')
    page.locator('yl-handoff #close').click()
    report = list(csv.reader(io.StringIO(download('csv'))))
    assert any(row[:11] == ['东星斑','千克','3.5','8.8','0','5.8','0.2','5.6','6.7','6.65','5.65'] for row in report)
    assert any('海鲜' in row and '4' in row and '同岗重复剔除' in row for row in report)
    saved = json.loads(download('json'))
    page.reload()
    assert state() == saved['db']
    # Paper issue to a floor and the linked return both belong in the room history.
    act('module', 1)
    act('doc', '领料')
    fill('party', '4楼')
    fill('rawDoc', '品名 数量 单位\n纯净水 2 瓶\n\n矿泉水 3 瓶')
    confirm('submitDoc')
    confirm('reviewDoc', 'LL-004')
    act('returnDoc', 'LL-004')
    fill('ret4', '2')
    fill('returnNote', '晚班剩余')
    act('confirm')
    confirm('reviewDoc', 'TL-002')
    act('module', 0)
    history = page.inner_text('.history')
    assert 'LL-004' in history and 'TL-002' in history
    assert page.evaluate("H.balance(db,'4楼',1).book") == 39
    page.keyboard.press('Alt+j')
    page.get_by_role('searchbox', name='查找交接项').fill('4楼 · 矿泉水')
    page.locator('yl-handoff #list section button').click()
    detail = page.inner_text('#modal')
    for text in ('退自 LL-004','原行 #4','矿泉水 3 瓶','本次退 2瓶','晚班剩余'):
        assert text in detail, (text, detail)
    act('readDoc', 'LL-004')
    assert '纯净水 2 瓶' in page.inner_text('#modal')
    act('dismiss')
    page.locator('yl-handoff #close').click()
    report = list(csv.reader(io.StringIO(download('csv'))))
    assert any(r[16:18] == ['LL-004','#4 退 2瓶'] for r in report)
    act('module', 1)
    act('returnDoc', 'SH-001')
    fill('ret2', '0.5')
    act('dismiss')
    act('returnDoc', 'SH-001')
    assert page.input_value('#ret2') == '0.5'
    confirm('discardReturn', 'SH-001')
    assert not state()['returnDrafts']
    assert page.evaluate('H.stock(db,7).now') == 6.7
    view()
    assert not online_requests, online_requests
    assert not errors, errors
    ctx.close()
    print('PASS',width,'actions',single,sheet,retry,'trace 5.6/5.6/+0.05, no remote requests')


if __name__ == '__main__':
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(headless=True, channel='chrome',
                                    args=['--disable-gpu', '--disable-background-networking', '--renderer-process-limit=2'])
        for width, height in [(1280, 720), (360, 800)]:
            exercise(chrome, width, height)
        chrome.close()
