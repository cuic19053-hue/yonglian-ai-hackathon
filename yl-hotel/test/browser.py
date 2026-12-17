"""Optional browser walk-through. Run from the project with Playwright and Chrome."""
from pathlib import Path
import csv
import io
import json
import os
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def exercise(browser, width):
    errors = []
    context = browser.new_context(viewport=dict(width=width, height=900), offline=True,
                                  has_touch=width < 600, is_mobile=width < 600)
    page = context.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.goto((ROOT / "index.html").as_uri())
    el = page.locator

    def act(a, v=None):
        el('[data-act="' + a + '"]' + ('' if v is None else '[data-val="' + str(v) + '"]')).first.click()

    def hand(key):
        page.keyboard.press("Alt+j")
        page.get_by_role('searchbox', name='查找交接项').fill(key)
        return el('yl-handoff #list').inner_text()

    def close_hand():
        el('yl-handoff #close').click()

    def proof():
        el("yl-handoff #list section button").first.click()
        assert el("#modal").is_visible()
        return el("#modal").inner_text()

    def fill(k, v):
        page.fill('#' + k, str(v))

    def ok(a, v=None):
        act(a, v)
        act('confirm')
        assert not el("#modal").is_visible(), el("#dialog-error").text_content()

    def download(trigger):
        with page.expect_download() as event:
            trigger()
        return event.value.path().read_text(encoding="utf-8-sig")

    def check(label):
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), label
        if os.environ.get('HOTEL_QA_SHOTS'):
            page.screenshot(path=ROOT / "test" / f"qa-{label}-{width}.png")

    def state():
        return page.evaluate("JSON.parse(localStorage.getItem('yl-hotel:v1'))")

    check('room')
    assert '净领减理论 +2' in hand('鲜鲍鱼')
    short = download(lambda: el("yl-handoff #save").click())
    assert 'LL-001' in short and 'LL-002' not in short
    long = download(lambda: el("yl-handoff #saveProof").click())
    for token in ['营业日 2026-12-15', '筛选结果 1 条', 'SH-001', 'LL-001', 'LL-002',
                  '仓库推算流出 37', '配方理论 34', '砂锅焗鲍鱼 3 份 × 6 = 18只']:
        assert token in long, (token, long)
    assert not any(item in long for item in ('牙具','东星斑','海参','¥'))
    assert el('yl-handoff #saveProof').evaluate('(b)=>b.getBoundingClientRect().right<=innerWidth')
    page.get_by_role('searchbox', name='查找交接项').fill('不存在的单据')
    assert el('yl-handoff #saveProof').is_disabled()
    close_hand()
    assert '差异 -2' in hand('3楼 · 牙具')
    assert '账面 44' in proof()
    act('dismiss')
    assert '差异 -2' in el("yl-handoff #list").inner_text()
    close_hand()
    act('roomAudit', 0)
    fill('auditNote', '待回查')
    act('confirm')
    assert '待回查' in hand('3楼 · 牙具')
    close_hand()
    ok('register')
    act('kind', '退回')
    ok('register')
    page.reload()
    line = hand('3楼 · 牙具')
    assert all(s in line for s in ['尚待盘点', '44', '42', '-2', '净变动 +8', '预领10', '退回2']), line
    txt = download(lambda: el("yl-handoff #save").click())
    assert '待回查' in txt and '净变动 +8' in txt and '鲜鲍鱼' not in txt
    detail = download(lambda: el('yl-handoff #saveProof').click())
    assert '期初 18套' in detail and '盘点 42套' in detail and '预领 10套' in detail
    assert '鲜鲍鱼' not in detail and '矿泉水' not in detail
    assert '待回查' in proof()
    check('proof')
    act('dismiss')
    close_hand()
    act('kind', '盘点')
    assert page.input_value("#qty") == ''
    seq = state()['seq']
    act('register')
    assert state()['seq'] == seq and not el("#modal").is_visible()
    fill('qty', 50)
    ok('register')
    assert '差额变化 0' in hand('3楼 · 牙具')
    close_hand()
    assert '旧凭据待跟进' in hand('待回查')
    assert '实盘 42' in proof()
    act('dismiss')
    close_hand()
    act('reviewLog', '客房')
    act('continueReview', state()['notes'][0]['key'])
    page.select_option('#auditStatus', '已核实')
    fill('auditor', '当班第二复核人')
    fill('auditNote', '核对原盘点单')
    act('confirm')
    assert '核实凭据' in el('#dialog-error').inner_text()
    fill('auditProof', '复查凭据 JC-28')
    check('followup')
    act('confirm')
    page.reload()
    assert '旧凭据待跟进' not in hand('待回查')
    close_hand()
    assert '差异 -2' in hand('3楼 · 牙具')
    close_hand()
    act('module', 2)
    assert '凉菜岗 #3' in hand('报菜')
    close_hand()
    act('separateLine', '1-3')
    act('confirm')
    assert '独立需求依据' in el('#dialog-error').inner_text()
    fill('separateWhy', '晚餐厅补单 A-27')
    act('confirm')
    page.reload()
    act('module', 2)
    assert '已另计' in el('#foodPreview').inner_text()
    assert '8千克' in el('#foodPreview').inner_text()
    check('distinct')
    ok('queue')
    assert page.input_value('#buy15') == '8'
    assert '晚餐厅补单' in el('#main').inner_text()
    act('orderReview', 'CG-001')
    page.select_option('#verdict', 'no')
    fill('why', '确认是重复抄写')
    act('confirm')
    assert '已另计' in el('#foodPreview').inner_text()
    ok('undoSeparate', '1-3')
    assert '4千克' in el('#foodPreview').inner_text()
    act('queue')
    act('confirm')
    assert '重复行' in el('#dialog-error').inner_text()
    page.check('#dup')
    act('confirm')
    assert '未填' not in hand('报菜')
    close_hand()
    fill('buy6', 26)
    page.reload()
    act('module', 2)
    act('tab', 1)
    assert page.input_value('#buy6') == '26'
    act('orderReview', 'CG-002')
    act('confirm')
    assert '调整说明' in el('#dialog-error').inner_text()
    fill('why', '另有备料 4 只')
    act('confirm')
    assert '未填' not in hand('报菜')
    close_hand()
    order = download(lambda: act('exportOrder', 'CG-002'))
    assert any(row[4:8] == ['凉菜', '3', '黄瓜 4 千克', '同岗重复剔除'] for row in csv.reader(io.StringIO(order)))
    act('module', 1)
    act('doc', '领料')
    fill('rawDoc', '鲍鱼 2 只')
    fill('party', '露台')
    ok('submitDoc')
    assert '净领减理论 +2' in hand('鲜鲍鱼')
    close_hand()
    assert 'LL-003' in hand('露台')
    assert '鲍鱼 2 只' in proof()
    act('dismiss')
    close_hand()
    ok('reviewDoc', 'LL-003')
    assert '待盘' in hand('鲜鲍鱼')
    close_hand()
    act('module', 2)
    act('tab', 2)
    act('traceMode', '仓库实盘')
    assert page.input_value('#actual') == ''
    fill('actual', 22)
    ok('recordFood')
    act('traceMode', '销售登记')
    page.select_option('#dish', '鲍鱼一品盅')
    fill('saleQty', 4)
    ok('recordFood')
    check('food')
    line = hand('鲜鲍鱼')
    assert '听雨厅 -2' in line and '露台 +2' in line and 'LL-003' in line, line
    assert '鲍鱼一品盅' in proof()
    check('trace')
    act('dismiss')
    close_hand()
    # Recovery after a rejected three-item receipt.
    act('module', 1)
    act('doc', '送货')
    fill('code', 'SH-R1')
    fill('party', '晨光')
    fill('sourceNo', 'CGH-１１')
    initial = '\n牙? 5 套\n拖鞋 7 双\n矿泉水 8 瓶'
    fill('rawDoc', initial)
    page.reload()
    act('module', 1)
    assert page.input_value('#rawDoc') == initial
    check('warehouse')
    act('submitDoc')
    assert '错误行' in el('#toast').inner_text()
    act('fixDocLine', 2)
    act('confirm')
    assert '品名' in el('#dialog-error').inner_text()
    page.select_option('#fixedItem', '0')
    fill('fixedQty', 5)
    act('confirm')
    assert page.input_value('#rawDoc') == initial.replace('牙?', '牙具套装')
    ok('submitDoc')
    act('reviewDoc', 'SH-R1')
    page.select_option('#verdict', 'no')
    fill('why', '牙具应为4')
    act('confirm')
    act('retryDoc', 'SH-R1')
    new_code = page.input_value('#code')
    assert page.input_value('#party') == '晨光' and page.input_value('#sourceNo') == 'CGH-１１'
    assert page.input_value('#rawDoc').startswith('\n牙具套装 5')
    page.locator('#rawDoc').focus()
    page.keyboard.press('Control+Home')
    page.keyboard.press('ArrowDown')
    page.keyboard.press('Home')
    for _ in range(5):
        page.keyboard.press('ArrowRight')
    page.keyboard.press('Shift+ArrowRight')
    page.keyboard.type('4')
    assert page.input_value('#rawDoc') == '\n牙具套装 4 套\n拖鞋 7 双\n矿泉水 8 瓶'
    ok('submitDoc')
    act('reviewDoc', new_code)
    fill('reviewer', '仓管０１')
    act('confirm')
    assert '分开' in el('#dialog-error').inner_text()
    fill('reviewer', '二审')
    act('confirm')
    fill('code', 'SH-R3')
    fill('party', '晨光')
    fill('sourceNo', 'cgh-11')
    fill('rawDoc', '纯净水 8 瓶\n牙刷套装 4 套\n一次性拖鞋 7 双')
    act('submitDoc')
    assert '原单号' in el('#toast').inner_text()
    fill('sourceNo', '')
    act('submitDoc')
    assert '数量相同' in el('#toast').inner_text()
    assert page.evaluate('[0,2,1].map(i=>H.stock(db,i).now)') == [330, 195, 446]
    assert state()['docs'][-1]['retryOf'] == 'SH-R1'
    ok('clearDraft')
    act('module', 2)
    act('post', 2)
    fill('rawFood', '\n鲍? 18 只')
    act('post', 1)
    act('fixFoodLine', '2-2')
    page.select_option('#fixedItem', '6')
    fill('fixedQty', 18)
    act('confirm')
    assert state()['reports'][2] == '\n鲜鲍鱼 18 只'
    assert state()['reportOriginals']['2'] == '\n鲍? 18 只'

    # A late shift returns part of an approved issue, another partial return goes to supplier.
    act('module', 1)
    act('returnDoc', 'LL-001')
    fill('ret1', 21)
    fill('returnShift', '晚班')
    fill('returnNote', '余料交接 17')
    act('confirm')
    assert '最多可退' in el('#dialog-error').inner_text()
    fill('ret1', 2)
    check('return')
    act('confirm')
    assert '退自 LL-001' in hand('TL-001')
    close_hand()
    assert page.evaluate('H.trace(db,6).actual') == 22
    ok('reviewDoc', 'TL-001')
    assert page.evaluate('H.trace(db,6).actual') is None
    act('returnDoc', 'SH-001')
    fill('ret2', '0.125')
    fill('returnNote', '供应商签收 12')
    act('confirm')
    ok('reviewDoc', 'TH-001')
    page.reload()
    assert page.evaluate('H.stock(db,7).now') == 5.775
    assert '待盘' in hand('鲜鲍鱼')
    info = proof()
    assert '余料交接 17' in info and '晚班' in info and 'LL-001' in info
    act('dismiss')
    close_hand()
    act('module', 2)
    act('tab', 2)
    act('traceMode', '仓库实盘')
    fill('actual', 24)
    ok('recordFood')
    assert page.evaluate('[H.trace(db,6).issued,H.trace(db,6).diff]') == [36, -2]

    act('kitchenCount', '听雨厅')
    fill('kStart', 2)
    fill('kEnd', 1)
    fill('kNote', '厨房单 CJ-9')
    act('confirm')
    assert '非负' in el('#dialog-error').inner_text()
    fill('kWaste', 1)
    check('kitchen')
    act('confirm')
    act('kitchenCount', '云水厅')
    for key in ['kStart', 'kEnd', 'kWaste']:
        fill(key, 0)
    fill('kNote', '厨房单 CJ-10')
    act('confirm')
    last_sale = state()['sales'][-1]['id']
    act('correctSale', last_sale)
    fill('reQty', 0)
    act('confirm')
    assert '更正原因' in el('#dialog-error').inner_text()
    fill('reReason', '重复抄录，核对销售小票')
    act('confirm')
    assert page.evaluate('H.trace(db,6).expected') == 34
    assert page.evaluate('H.trace(db,6).actual') == 24
    act('kitchenCount', '露台')
    fill('kStart', 0)
    fill('kEnd', 2)
    fill('kWaste', 0)
    fill('kNote', '厨房单 CJ-11')
    act('confirm')
    assert page.evaluate('H.trace(db,6).kitchenDiff') == 0
    assert '报损 1' in hand('鲜鲍鱼')
    info = proof()
    assert '重复抄录' in info and 'CJ-9' in info
    act('dismiss')
    close_hand()
    el('.kitchen').scroll_into_view_if_needed()
    check('kitchen-ledger')

    # Laundry, close and reopen an accidental shortage.
    act('module', 0)
    act('tab', 1)
    act('pickBatch', 'BC-001')
    fill('receipt', 'XS-1')
    fill('ok', 2)
    fill('damaged', 1)
    act('receive')
    assert '说明' in el('#toast').inner_text()
    fill('washNote', '破损 1 件')
    ok('receive')
    assert '待回 3' in hand('BC-001')
    close_hand()
    fill('ok', 2)
    fill('receipt', 'ＸＳ-１')
    page.check('#short')
    fill('washNote', '暂结少 1 件')
    act('receive')
    assert '回单号已登记' in el('#toast').inner_text()
    fill('receipt', 'XS-2')
    ok('receive')
    assert '短少 1' in hand('BC-001')
    assert 'XS-2' in proof()
    assert not el('#modal [data-act=correctWash]').count()
    act('dismiss')
    close_hand()
    act('batchDetail', 'BC-001')
    act('correctWash')
    page.uncheck('#fixClose')
    act('confirm')
    assert '更正说明' in el('#dialog-error').inner_text()
    fill('fixWhy', '实为分批回收')
    act('confirm')
    assert '待回 1' in hand('BC-001')
    assert '已被更正' in proof()
    check('wash')
    act('dismiss')
    close_hand()
    # Shift change while a room claim is disputed.
    act('tab', 2)
    assert not page.input_value('#rooms')
    act('toggleRoom', '301')
    act('toggleRoom', '302')
    assert page.input_value('#rooms') == '301 302'
    fill('rooms', '301 302 401')
    act('saveWork')
    assert '许文静' in el('#work-result').inner_text()
    act('pickWorker', 1)
    page.reload()
    act('tab', 2)
    assert page.input_value('#rooms') == '301 302 401'
    assert '未提交草稿' in hand('林晓梅')
    close_hand()
    fill('rooms', '301 302 404')
    act('saveWork')
    act('confirm')
    assert '加做' in el('#dialog-error').inner_text()
    page.check('#extra')
    act('confirm')
    assert state()['work'][-1]['pay'] == 36
    assert '他人代做 404 林晓梅' in hand('许文静')
    close_hand()
    act('pickWorker', 1)
    check('work')

    act('module', 2)
    act('tab', 1)
    act('receiveOrder', 'CG-002')
    assert page.input_value('#arrive6') == ''
    fill('party', '湖湾供货')
    fill('sourceNo', 'PO-7')
    fill('arrive6', 3)
    fill('arrive7', 1.7)
    page.reload()
    act('module', 1)
    check('from-order')
    assert page.input_value('#arrive6') == '3'
    assert page.input_value('#arrive7') == '1.7'
    code = page.input_value('#code')
    before = page.evaluate('H.stock(db,6).now')
    ok('submitDoc')
    assert page.evaluate('H.stock(db,6).now') == before
    act('reviewDoc', code)
    detail = el('#modal').inner_text()
    assert 'CG-002' in detail and '海鲜 #1' in detail and '宴会 #1' in detail, detail
    act('confirm')
    assert page.evaluate('H.stock(db,6).now') == before + 3
    assert '核准 26 净收 3' in hand('收货核对')
    close_hand()
    assert '待盘' in hand('鲜鲍鱼')
    detail = proof()
    assert '宴会 #1' in detail and '海鲜 #1' in detail, detail
    act('dismiss')
    close_hand()

    act('module', 1)
    fill('docTerm', 'ＰＯ-７')
    page.select_option('#docState', '已通过')
    assert el('#docRows tbody tr').count() == 1
    assert code in el('#docRows').inner_text()
    page.select_option('#docState', '待审核')
    assert '没有匹配' in el('#docRows').inner_text()
    page.select_option('#docState', '已驳回')
    fill('docTerm', '晨光')
    assert el('#docRows tbody tr').count() == 1
    assert not el('#docRows [data-act=retryDoc]').count()
    act('tab', 1)
    fill('search', '牙刷套装')
    act('stockProof', 0)
    proof_text = el('#modal').inner_text()
    assert '期初 360' in proof_text and '330套' in proof_text and 'CGH-１１' in proof_text
    assert 'SH-R1' not in proof_text
    check('stock')
    act('readDoc', new_code)
    assert '更正自' in el('#modal').inner_text()
    act('dismiss')
    fill('search', '鲜鲍')
    act('stockProof', 6)
    assert '退自 LL-001' in el('#modal').inner_text()
    assert 'CG-002' in el('#modal').inner_text()
    act('dismiss')
    act('module', 0)
    page.select_option('#floor', '4楼')
    act('floorSheet')
    act('confirm')
    assert '至少一项' in el('#dialog-error').inner_text()
    for idx, amount in enumerate([20, 36, 22, 15, 20, 16]):
        fill('sheetQty'+str(idx), amount)
    fill('sheetQty5', '1.2')
    act('confirm')
    assert '整数' in el('#dialog-error').inner_text()
    fill('sheetQty5', 16)
    check('floor-sheet')
    act('confirm')
    act('confirm')
    assert page.evaluate("H.goods.every(g=>H.balance(db,'4楼',g.i).diff===0)")
    act('floorSheet')
    fill('sheetQty0', 18)
    fill('sheetQty2', 0)
    act('dismiss')
    page.reload()
    page.select_option('#floor', '4楼')
    fill('qty', 1)
    ok('register')
    assert '须重盘' in hand('整层草稿')
    close_hand()
    act('floorSheet')
    act('confirm')
    assert '重盘' in el('#dialog-error').inner_text()
    fill('sheetQty0', 20)
    act('confirm')
    act('confirm')
    assert page.evaluate("H.balance(db,'4楼',0).diff") == -1
    assert page.evaluate("H.balance(db,'4楼',1).actual") == 36
    assert page.evaluate("H.balance(db,'4楼',2).actual") == 0
    assert 'PD-' in hand('4楼 · 一次性拖鞋')
    close_hand()
    act('export')
    report = list(csv.reader(io.StringIO(download(lambda: act('csv')))))
    assert any(row[:3] == ['SH-R1', '2', '牙? 5 套'] for row in report)
    assert any(row[:6] == ['TL-001','已通过','退料','LL-001','1','鲜鲍鱼 20 只'] for row in report)
    assert any('厨房单 CJ-9' in row and '18' in row for row in report)
    assert any('撤销' in row and '重复抄录，核对销售小票' in row for row in report)
    assert any('已被更正' in row or '被更正' in row for row in report if 'XS-2' in row)
    assert any('404 林晓梅' in row for row in report)
    assert any(row[:6] == ['CG-002', '鲜鲍鱼', '只', '26', '3', '0'] for row in report)
    assert any('独立需求 · 晚餐厅补单 A-27' in row for row in report)
    assert any(len(row)>9 and row[6:10] == ['326','4','330',new_code] for row in report)
    assert any('楼层凭据' in row for row in report)
    assert any('待回查' in row and '历史' in row for row in report)
    assert any('复查凭据 JC-28' in row and '实盘 42' in row[8] for row in report)
    act('export')
    snapshot = json.loads(download(lambda: act('json')))
    page.reload()
    assert snapshot['db'] == state()
    assert not errors, errors
    context.close()
    print('PASS', width, len(report), 'CSV rows,', snapshot['db']['seq'], 'events')


if __name__ == "__main__":
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(headless=True, channel=os.environ.get("HOTEL_BROWSER", "chrome") or None,
                                    args=['--disable-gpu', '--disable-background-networking', '--renderer-process-limit=2'])
        for size in map(int, os.environ.get('HOTEL_WIDTHS', '1440,390').split(',')):
            exercise(chrome, size)
        chrome.close()

