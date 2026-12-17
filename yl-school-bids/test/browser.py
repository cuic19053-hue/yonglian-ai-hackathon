"""Optional Chrome + Python Playwright acceptance checks. Isolated, offline, synthetic only."""
import csv
import io
import os
import sys
from decimal import Decimal
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KEY = 'yl-school-bids:v1'


def act(name, item=None):
    selector = f'[data-act="{name}"]'
    if item is not None:
        selector += f'[data-id="{item}"]'
    p.locator(selector).first.click()
    p.wait_for_selector('html[aria-busy]', state='detached')


def click_submit():
    p.click('#submit')
    p.wait_for_selector('html[aria-busy]', state='detached')


def submit(ack=True):
    if ack and p.locator('#ack').count():
        p.check('#ack')
    click_submit()
    p.wait_for_selector('#modal', state='hidden')


def state():
    return p.evaluate('k=>JSON.parse(localStorage.getItem(k))', KEY)


def check_layout(label):
    widths = p.evaluate("""()=>[document.documentElement,...document.querySelectorAll(
        'dialog[open] .modal-content, .review-card, .review-banner, .bid-main'
    )].filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1)
    .map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
    assert not widths, (label, widths)
    if os.getenv('BID_SCREENSHOTS') or '--screenshots' in sys.argv:
        p.wait_for_selector('#toast', state='hidden')
        p.screenshot(path=str(ROOT / 'test' / 'screenshots' / f"{p.viewport_size['width']}-{label}.png"))


def hand(term, save=False):
    p.keyboard.press('Alt+j')
    p.locator('yl-handoff input').fill(term)
    msg = p.locator('yl-handoff #list').inner_text()
    if save:
        with p.expect_download() as dl:
            p.locator('yl-handoff #save').click()
        assert term in dl.value.path().read_text(encoding='utf-8-sig')
    p.locator('yl-handoff #close').click()
    return msg


def download(action=submit):
    with p.expect_download() as dl:
        action()
    data = dl.value.path().read_text(encoding='utf-8-sig')
    return list(csv.reader(io.StringIO(data)))


def quote_flow():
    assert '26.48' in hand('猪后腿肉')
    assert '没有匹配' in hand('西红柿')
    act('import')
    act('sample')
    sample = p.input_value('#data')
    p.fill('#data', sample + '\nYR-001,-1')
    assert p.is_disabled('#submit') and '重复' in p.inner_text('#preview')
    p.fill('#data', sample)
    click_submit()
    assert '确认' in p.inner_text('#error')
    submit()
    assert '6.89' in hand('西红柿', True)
    p.fill('#search', '西红柿')
    act('adjust', 'YR-001')
    assert '6.89' in p.inner_text('#calc')
    act('suggest')
    submit()
    assert '没有匹配' in hand('西红柿')
    act('export')
    p.select_option('#linkProject', 'B1')
    with p.expect_download() as dl:
        submit()
    attachment = dl.value.path()
    rows = list(csv.reader(io.StringIO(attachment.read_text(encoding='utf-8-sig'))))
    assert len(rows) == 203 and rows[2][-2:] == ['6.89', '5925.40']
    assert rows[-1][-1] == '565246.35'
    assert len(rows[1]) == 8 and all(len(row) == 8 for row in rows[2:])
    assert not any(key in str(rows) for key in ['成本', '毛利', '警戒线', '分级', '周老师', '天天鲜', '云栖', '澄湾', '启明', '松林', '栖湖', '林晓'])
    frozen = state()['bids'][0]['quote']
    assert rows[0] == ['合成示例 · 请勿用于真实交易', '永润智配', '青禾实验学校', '2026-12 食材月度报价单']
    assert rows[1] == ['商品编号', '商品名称', '类别', '规格', '单位', '月用量', '报价单价（元）', '金额（元）']
    assert len(frozen['data']['lines']) == 200
    for actual, line in zip(rows[2:-1], frozen['data']['lines'], strict=True):
        sku, price, qty, _, name, category, pack, unit = line
        assert actual[:6] == [sku, name, category, pack, unit, str(qty)]
        assert Decimal(actual[6])*100 == price and Decimal(actual[7])*100 == price*qty
    assert sum(Decimal(r[7]) for r in rows[2:-1]) == Decimal(rows[-1][-1])
    act('adjust', 'YR-001')
    p.fill('#cost', '6.20')
    submit()
    check_layout('quote')
    low = hand('西红柿')
    assert '7.30' in low and '352.60' in low
    assert 'C2' in p.inner_text('[data-act="cost-report"]')
    act('cost-report')
    p.fill('#impactFind', '西红柿')
    assert p.locator('.product-school').count() == 6
    affected = p.locator('.product-school').filter(has_text='青禾实验学校').inner_text()
    assert all(term in affected for term in ['-301.00', '7.30', '352.60', 'V1', '本品有差异'])
    act('close')
    assert '1 份标书待更新' in p.inner_text('.review-banner')
    act('pending')
    assert '仅内部复核' in p.inner_text('#modal') and '-301.00' in p.inner_text('#modal')
    check_layout('pending')
    act('close')
    act('export')
    assert rows == download()
    assert '对客文件未变' in hand('青禾实验学校食材配送项目')
    act('choose')
    act('pick', 'S2')
    assert '467,747.94' in p.inner_text('.summary')
    act('month')
    p.fill('#monthInput', '2027-01')
    submit()
    assert '466,431.76' in p.inner_text('.summary')
    act('pending')
    act('open-bid', 'B1')
    assert 'V1' in p.inner_text('.linked')
    assert '已过期' in p.inner_text('.materials')
    assert '排期冲突' in p.inner_text('.bid-main')
    act('check-file')
    p.set_input_files('#attachment', attachment)
    p.wait_for_function("()=>document.querySelector('#fileResult').innerText.includes('内部变化')")
    assert p.locator('#fileResult .green-tag').count() == 2 and p.is_disabled('#submit')
    act('close')
    act('link')
    p.check('#ack')
    click_submit()
    assert '新版本' in p.inner_text('#error')
    assert state()['bids'][0]['quote'] == frozen
    p.check('#replaceAck')
    submit()
    act('check-file')
    p.set_input_files('#attachment', attachment)
    p.wait_for_selector('#ack')
    submit()
    p.reload()
    bid = state()['bids'][0]
    assert bid['quote']['rev'] == 2 and bid['history'] == [frozen]
    assert bid['quoteFileProof']['rev'] == 2
    assert state()['active'] == 'S2' and state()['month'] == '2027-01'
    act('nav', 'bids')
    act('bid', 'B1')
    act('versions')
    assert '已归档' in p.inner_text('#modal')
    p.locator('#modal details summary').last.click()
    assert '5.85' in p.locator('#modal details').last.inner_text()
    check_layout('versions')
    act('close')
    act('assembly')
    checklist = download()
    assert 'V2' in str(checklist) and '食品经营许可证' in str(checklist)
    assert '云栖' in str(checklist) and '已过期' in str(checklist)
    assert '客版曾与 V2 相符' in str(checklist)
    act('plan')
    p.fill('#planDate', '2026-12-22')
    assert p.locator('[data-act="use-slot"]').count() == 0
    p.fill('#planDate', '2026-12-17')
    act('use-slot', 'B2')
    assert p.input_value('#owner') == '方宁'
    submit()
    p.reload()
    assert state()['month'] == '2027-01' and state()['active'] == 'S2'
    reminder = hand('青禾实验学校食材配送项目', True)
    assert '冲突' not in reminder and '已过期' in reminder and '待补齐' in reminder
    act('nav', 'bids')
    act('bid', 'B1')
    assert '重新导出' in p.inner_text('.assembly-status')
    act('assembly')
    revised = str(download())
    assert '未发现同人重叠' in revised and '食品经营许可证' in revised and '已过期' in revised
    assert '客版曾与 V2 相符' in revised and '云栖' not in revised
    assert state()['bids'][0]['history'] == [frozen]
    if p.viewport_size['width'] < 700:
        p.locator('.bid-main').evaluate("el=>el.scrollIntoView({block:'start'})")
    check_layout('handover')


def cost_flow():
    act('import')
    with p.expect_download() as dl:
        act('template')
    assert '内部模拟' in dl.value.suggested_filename
    old = dl.value.path().read_bytes()
    rows = list(csv.reader(io.StringIO(old.decode('utf-8-sig'))))
    assert len(rows) == 201 and rows[2][3:] == ['2026-12', 'C0', '22.50']
    assert rows[0][-1] == '制表时成本（勿改）' and all(r[2] == r[5] for r in rows[1:])

    def upload(data):
        p.set_input_files('#file', {'name': '模拟成本.csv', 'mimeType': 'text/csv', 'buffer': data})

    upload(old.replace(b'"22.50","2026-12","C0"', b'"26.23","2026-12","C0"'))
    p.wait_for_selector('#ack')
    assert '未变 199' in p.inner_text('#preview')
    assert len(p.locator('.school-impact').all()) == 6
    p.locator('.school-impact summary').first.click()
    assert '-2,312.60' in p.inner_text('#preview')
    check_layout('cost-preview')
    submit()
    p.reload()
    act('cost-report')
    p.locator('.school-impact summary').first.click()
    check_layout('cost-report')
    internal = download(lambda: act('impact-export'))
    assert len(internal) == 8 and float(internal[2][14]) == -2312.60
    assert '内部' in internal[0][0] and '云栖' in str(internal)
    act('close')
    act('import')
    upload(old)
    p.wait_for_selector('#preview .warn')
    assert p.is_disabled('#submit') and '成本版本' in p.inner_text('#preview')
    act('close')
    act('month')
    p.fill('#monthInput', '2027-01')
    submit()
    act('import')
    upload(old)
    p.wait_for_selector('#preview .warn')
    assert p.is_disabled('#submit') and '月份' in p.inner_text('#preview')
    p.fill('#data', 'YR-002,25')
    submit()
    assert state()['pricing']['2027-01']['costs']['YR-002'] == 2500
    act('history')
    act('cost-report', '1')
    p.locator('.school-impact summary').nth(1).click()
    act('impact-school', 'S2')
    assert state()['month'] == '2026-12' and state()['active'] == 'S2'
    assert state()['pricing']['2026-12']['costs']['YR-002'] == 2623



def plan_flow():
    act('nav', 'bids')
    assert '澄湾' in p.inner_text('.plan-bar')
    act('plan')
    assert '澄湾' in p.locator('#workPlan h3').first.inner_text()
    assert '零缓冲' in p.inner_text('#workPlan')
    check_layout('plan')
    p.fill('#planDate', '2026-12-22')
    assert '青禾' in p.locator('#workPlan h3').first.inner_text()
    assert p.locator('[data-act="use-slot"]').count() == 0
    p.fill('#planDate', '2026-12-17')
    act('use-slot', 'B2')
    assert p.input_value('#owner') == '方宁'
    assert p.input_value('#end') == '2026-12-25'
    act('close')
    assert state() is None
    act('plan')
    act('use-slot', 'B2')
    p.fill('#owner', '林晓')
    click_submit()
    assert '冲突' in p.inner_text('#error')
    p.fill('#owner', '方宁')
    submit()
    p.reload()
    assert state()['bids'][1]['owner'] == '方宁'
    act('nav', 'bids')
    act('bid', 'B1')
    assert '未发现同一负责人' in p.inner_text('.bid-main')
    assert '已过期' in p.inner_text('.materials') and '待补齐' in p.inner_text('.materials')
    assert '冲突' not in hand('青禾实验学校食材配送项目')
    act('bid', 'B2')
    act('edit-bid', 'B2')
    p.fill('#owner', '林晓')
    p.fill('#start', '2026-12-19')
    p.check('#keepConflict')
    submit()
    assert '2026-12-19 至 2026-12-21' in hand('青禾实验学校食材配送项目')
    act('edit-bid', 'B2')
    p.fill('#start', '2026-12-22')
    submit()
    assert '冲突' not in hand('云栖一中食堂生鲜供应项目')
    check_layout('bid')



def library_flow():
    def verify(name):
        p.locator('.material').filter(has_text=name).locator('button').click()

    def register(name, scope, code, expiry):
        act('library')
        p.select_option('#fileName', name)
        act('register-file')
        p.select_option('#fileScope', scope)
        p.fill('#fileCode', code)
        p.fill('#fileExpires', expiry)
        click_submit()
        assert '核实' in p.inner_text('#error')
        p.check('#ack')
        click_submit()
        assert '共享资料目录' in p.inner_text('#modal-title')

    act('nav', 'bids')
    act('bid', 'B1')
    register('食品经营许可证', 'S1', '短期模拟证', '2026-12-22')
    act('close')
    verify('食品经营许可证')
    p.select_option('#verified', 'shared')
    p.check('#ack')
    click_submit()
    assert '截标日' in p.inner_text('#error')
    act('close')
    register('食品经营许可证', 'S1', '同日到期模拟证', '2026-12-23')
    act('close')
    verify('食品经营许可证')
    check_layout('proof')
    submit()
    register('营业执照', '*', '三校通用模拟件', '2027-01-01')
    assert p.inner_text('#fileList').count('待换版') == 3
    check_layout('library')
    act('close')
    verify('营业执照')
    submit()
    p.reload()
    act('nav', 'bids')
    act('bid', 'B1')
    assert 'M3 同日到期模拟证' in p.inner_text('.materials')
    assert '待换版' not in p.inner_text('.materials')
    output = download(lambda: (act('assembly'), submit()))
    assert 'M2 三校通用模拟件' in str(output) and 'M3 同日到期模拟证' in str(output)
    assert '已核验' in str(output)
    act('bid', 'B2')
    assert '待换版' in p.inner_text('.materials')
    assert '三校通用模拟件' in hand('待换版', True)
    verify('信用报告')
    p.select_option('#verified', 'ready')
    p.fill('#evidence', '项目自备')
    p.fill('#expires', '2026-12-24')
    click_submit()
    assert '有效期' in p.inner_text('#error')
    p.fill('#expires', '2026-12-25')
    submit()
    assert '项目自备' in p.inner_text('.materials')



def draft_flow():
    act('nav', 'clients')
    act('edit-client', 'S1')
    p.fill('#manager', '模拟经理甲')
    submit()
    act('draft', 'S1')
    assert '模拟经理甲' not in p.input_value('#draft')
    original = p.input_value('#draft')
    p.fill('#draft', original + '云栖第一中学')
    click_submit()
    assert '其他学校' in p.inner_text('#error')
    p.fill('#draft', original)
    submit()
    act('open-quote', 'S1')
    act('import')
    act('sample')
    submit()
    assert not p.locator('.draft-alert').count()
    act('cost-report')
    p.locator('.school-impact summary').first.click()
    assert '模拟经理甲' in p.inner_text('#modal')
    act('close')
    act('adjust', 'YR-001')
    act('suggest')
    submit()
    assert '草稿待更新' in p.inner_text('.draft-alert')
    assert '模拟经理甲' in hand('旧稿')
    act('month')
    p.fill('#monthInput', '2027-01')
    submit()
    assert not p.locator('.draft-alert').count()
    act('nav', 'clients')
    act('draft', 'S1')
    p.locator('#modal summary').click()
    act('load-draft', '0')
    assert '报价合计' in p.inner_text('#modal')
    assert not p.locator('#modal [data-act="copy"],#submit').count()
    check_layout('stale')
    act('refresh-draft')
    act('brand', '天天鲜')
    assert '2026年12月' in p.input_value('#draft') and '565246.35' in p.input_value('#draft')
    click_submit()
    assert '品牌选择' in p.inner_text('#error')
    submit()
    p.reload()
    log = state()['follow']
    assert len(log) == 2 and log[1]['text'] == original
    assert log[0]['month'] == '2026-12' and log[0]['brand'] == '天天鲜'
    assert state()['month'] == '2027-01'



def storage_flow():
    ctx = p.context
    second = ctx.new_page()
    second.goto(p.url)
    second.click('[data-act="export"]')
    second.check('#ack')
    downloads = []
    second.on('download', lambda dl: downloads.append(dl))
    act('import')
    act('sample')
    submit()
    expected = state()
    assert len(expected['imports']) == 1
    second.click('#submit')
    second.wait_for_selector('#error:not([hidden])', timeout=2000)
    assert '其他页面' in second.inner_text('#error') and not downloads
    second.click('#modal [data-act="close"]')
    second.click('[data-act="choose"]')
    second.click('[data-act="pick"][data-id="S2"]')
    assert state() == expected
    second.reload()
    second.click('[data-act="choose"]')
    second.click('[data-act="pick"][data-id="S2"]')
    second.wait_for_selector('#modal', state='hidden')
    assert state()['active'] == 'S2' and len(state()['imports']) == 1
    second.close()
    p.reload()
    # Fail one write in this isolated context only. No file or real browser profile is changed.
    p.evaluate("""()=>{const write=Storage.prototype.setItem;Storage.prototype.setItem=function(){
        Storage.prototype.setItem=write;throw new DOMException('test','QuotaExceededError')}}""")
    act('export')
    p.select_option('#linkProject', 'B2')
    p.check('#ack')
    p.on('download', lambda dl: downloads.append(dl))
    click_submit()
    p.wait_for_selector('#warning:not([hidden])')
    assert '已撤回' in p.inner_text('#warning') and not downloads
    assert state()['bids'][1]['quote'] is None
    act('export')
    p.select_option('#linkProject', 'B2')
    download()
    assert state()['bids'][1]['quote']['rev'] == 1
    p.evaluate("k=>localStorage.setItem(k,'{corrupt')", KEY)
    p.reload()
    assert '临时合成示例' in p.inner_text('#warning')
    act('import')
    act('sample')
    submit()
    assert p.evaluate("k=>localStorage.getItem(k)", KEY) == '{corrupt'
    raw = p.evaluate("""k=>{
        const s=Biz.seed()
        s.customerFiles=[{client:'S1',month:'2026-12'}]
        const raw=JSON.stringify(s)
        localStorage.setItem(k,raw)
        return raw
    }""", KEY)
    p.reload()
    assert '临时合成示例' in p.inner_text('#warning') and '564,429.35' in p.inner_text('.summary')
    act('choose')
    act('pick', 'S2')
    assert '云栖' in p.inner_text('.summary')
    assert p.evaluate("k=>localStorage.getItem(k)", KEY) == raw
    p.evaluate('k=>localStorage.setItem(k,JSON.stringify(Biz.seed()))', KEY)
    p.reload()
    assert p.is_hidden('#warning') and '青禾' in p.inner_text('.summary')



def files_flow():
    def take():
        with p.expect_download() as dl:
            submit()
        return dl.value.suggested_filename, dl.value.path().read_text(encoding='utf-8-sig')

    act('export')
    p.select_option('#linkProject', 'B1')
    first = take()
    assert '第1版' in first[0]
    act('nav', 'bids')
    act('bid', 'B1')
    act('assembly')
    old = take()
    assert '第1版' in old[0] and 'V1' in old[1]
    act('nav', 'quote')
    act('import')
    p.fill('#data', 'YR-001,5.80')
    submit()
    assert not p.locator('[data-act="files"]').count()
    act('pending')
    act('open-bid', 'B1')
    act('link')
    p.check('#replaceAck')
    submit()
    assert '重新导出' in p.inner_text('.assembly-status')
    act('assembly')
    fresh = take()
    assert '第2版' in fresh[0] and 'V2' in fresh[1]
    act('nav', 'quote')
    act('export')
    assert take() == first
    act('adjust', 'YR-001')
    p.fill('#price', '7.30')
    submit()
    p.reload()
    act('files')
    assert '西红柿' in p.inner_text('#modal')
    check_layout('files')
    act('impact-school', 'S1')
    act('export')
    second = take()
    assert '第2版' in second[0] and '7.30' in second[1]
    assert not any(x in second[1] for x in ['成本', '毛利', '警戒线', '周老师', '云栖', '林晓'])
    assert not p.locator('[data-act="files"]').count()
    assert '1 份标书待更新' in p.inner_text('.review-banner')
    assert '组卷清单' in hand('组卷清单')



def months_flow():
    from decimal import Decimal as D
    act('profit')
    act('compare-months')
    p.fill('#compareFrom', '2026-12')
    assert '不同月份' in p.inner_text('#monthly')
    assert p.is_disabled('[data-act="month-csv"]')
    p.fill('#compareTo', '2027-01')
    assert '-275.19' in p.inner_text('#monthly')
    act('close')
    act('month')
    p.fill('#monthInput', '2027-01')
    submit()
    act('adjust', 'YR-001')
    p.fill('#qty', '400')
    p.fill('#price', '6.29')
    p.fill('#cost', '5.99')
    submit()
    p.reload()
    act('nav', 'clients')
    act('compare-months', 'S1')
    p.fill('#compareSearch', '西红柿')
    p.select_option('#compareFilter', 'low')
    assert p.locator('#monthlyItems details').count() == 1
    p.locator('#monthlyItems summary').click()
    assert '860 → 400' in p.inner_text('#monthlyItems')
    check_layout('months')
    rows = download(lambda: act('month-csv'))
    assert len(rows) == 206
    assert '青禾' in rows[0][1] and '内部' in rows[0][0]
    assert rows[2][0:2] == ['2026-12', 'C0'] and rows[3][0:2] == ['2027-01', 'C1']
    for i in [0, 1]:
        revenue = sum(D(r[3 + i])*D(r[7 + i]) for r in rows[5:-1])
        cost = sum(D(r[5 + i])*D(r[7 + i]) for r in rows[5:-1])
        low = sum(D(r[5 + i]) > D('0.85')*D(r[3 + i]) and D(r[7 + i]) > 0 for r in rows[5:-1])
        assert revenue == D(rows[2 + i][2]) and cost == D(rows[2 + i][3])
        assert abs(100*(revenue-cost)/revenue - D(rows[2 + i][5])) < D('0.000001')
        assert low == int(rows[2 + i][-1])
    for r in rows[5:-1]:
        assert sum(D(v) for v in r[9:12]) == D(r[12])
    assert sum(D(r[12]) for r in rows[5:-1]) == D(rows[-1][12]) == D(rows[3][4])-D(rows[2][4])



def multibid_flow():
    act('nav', 'bids')
    act('bid', 'B1')
    act('link')
    submit()
    act('new-bid')
    p.fill('#bidName', '青禾第二包')
    p.fill('#owner', '模拟制作人乙')
    p.fill('#due', '2026-12-19')
    p.fill('#start', '2026-12-17')
    p.fill('#end', '2026-12-18')
    submit()
    act('link')
    submit()
    old = state()['bids'][3]['quote']
    act('nav', 'quote')
    act('import')
    act('sample')
    submit()
    assert '2 份标书待更新' in p.inner_text('.review-banner')
    act('pending')
    assert p.locator('.review-card h3').first.inner_text() == '青禾第二包'
    act('open-bid', 'B4')
    act('link')
    p.check('#replaceAck')
    submit()
    p.reload()
    assert '1 份标书待更新' in p.inner_text('.review-banner')
    act('nav', 'bids')
    act('bid', 'B4')
    check_layout('second-bid')
    act('edit-bid', 'B4')
    p.select_option('#bidClient', 'S3')
    p.fill('#bidMonth', '2027-01')
    submit()
    assert '待关联' in p.inner_text('.linked')
    act('link')
    submit()
    p.reload()
    b = state()['bids'][3]
    assert b['quote']['rev'] == 3 and b['quote']['data']['client'] == 'S3'
    assert b['history'][1] == old and b['history'][0]['rev'] == 2
    act('pending')
    assert p.locator('.review-card').count() == 1
    act('open-bid', 'B1')
    act('extract')
    p.fill('#terms', '附营业执照、配送方案。无需投标函。另附自有农场证明。提供报价表。')
    assert p.is_disabled('#submit')
    act('parse')
    assert '无需投标函' in p.inner_text('#proposed')
    p.fill('#additional', '自有农场证明')
    act('append')
    p.check('#reviewed')
    submit()
    assert '自有农场证明' in p.inner_text('.materials')
    assert '待更新' in p.inner_text('.linked')
    act('assembly')
    rows = download()
    assert '自有农场证明' in str(rows) and 'V1' in str(rows) and '待更新' in str(rows)



def products_flow():
    from decimal import Decimal as D
    act('nav', 'bids')
    act('bid', 'B1')
    act('link')
    submit()
    act('nav', 'quote')
    act('import')
    rows = download(lambda: act('template'))
    for row in rows[1:]:
        row[2] = str(D(row[2]) + D('1.05'))
    data = io.StringIO()
    csv.writer(data).writerows(rows)
    p.set_input_files('#file', {'name': '整表模拟.csv', 'mimeType': 'text/csv',
                               'buffer': data.getvalue().encode('utf-8-sig')})
    p.wait_for_selector('#impactFind')
    assert '变更 200 项' in p.inner_text('#preview')
    p.fill('#impactFind', '西红柿')
    assert p.locator('.product-school').count() == 6
    assert 'V1 · 本品有差异' in p.inner_text('#productResults')
    p.check('#ack')
    p.press('#impactFind', 'Enter')
    assert state()['imports'] == []
    p.fill('#impactFind', 'YR-999')
    assert '未找到' in p.inner_text('#productResults')
    p.fill('#impactFind', '')
    assert p.locator('.school-impact:visible').count() == 6
    submit()
    p.reload()
    act('cost-report')
    p.fill('#impactFind', 'yr-001')
    assert '6.89' in p.inner_text('#productResults')
    assert '天天鲜' in p.inner_text('#productResults') and '永润智配' in p.inner_text('#productResults')
    assert p.locator('.product-school').count() == 6
    check_layout('products')
    act('impact-product', 'S2')
    assert state()['active'] == 'S2'
    assert p.input_value('#search') == 'YR-001'
    assert '西红柿' in p.inner_text('#table-area') and '猪后腿肉' not in p.inner_text('#table-area')
    assert p.locator('.quote-table tbody tr').count() == 1


def proof_change_flow():
    act('nav', 'bids')
    act('bid', 'B1')
    license_row = p.locator('.material').filter(has_text='营业执照')
    report = p.locator('.material').filter(has_text='检测报告')
    license_row.locator('button').click()
    p.select_option('#verified', 'missing')
    p.fill('#evidence', '缺盖章页')
    submit()
    report.locator('button').click()
    submit()
    act('edit-bid', 'B1')
    p.fill('#due', '2026-12-24')
    p.check('#keepConflict')
    submit(False)
    p.reload()
    act('nav', 'bids')
    act('bid', 'B1')
    assert '缺盖章页' in license_row.inner_text() and '待补齐' in license_row.inner_text()
    assert '截标日已变更' in report.inner_text() and '待核验' in report.inner_text()
    assert '缺盖章页' in hand('缺盖章页', True)
    act('plan')
    assert '缺盖章页' in p.inner_text('#workPlan')
    act('close')
    act('assembly')
    assert '缺盖章页' in str(download())
    report.locator('button').click()
    submit()
    assert '已核验' in report.inner_text()
    act('edit-bid', 'B1')
    p.select_option('#bidClient', 'S3')
    p.check('#keepConflict')
    submit(False)
    assert '缺盖章页' not in p.inner_text('.materials')
    assert '待核验' in report.inner_text()
    act('plan')
    assert '缺盖章页' not in p.inner_text('#workPlan')
    act('close')



def legacy_flow():
    # Recreate the four-field stored lines, unversioned import and plain draft of the original v1.
    p.evaluate("""key=>{
      const s=Biz.seed()
      s.pricing[s.month]={costs:{'YR-001':585}}
      s.imports=[{month:s.month,at:'2026-12-10T00:00:00Z',items:[['YR-001',480,585]]}]
      const data=Biz.snapshot(s)
      delete data.grade
      delete data.costVersion
      data.lines=data.lines.map(row=>row.slice(0,4))
      s.bids[0].quote={data,rev:7,at:'2026-12-11T00:00:00Z'}
      s.follow=[{client:'S1',month:'2026-12',brand:'永润',text:'永润智配旧稿',at:'2026-12-12T00:00:00Z'}]
      localStorage.setItem(key,JSON.stringify(s))
    }""", KEY)
    p.reload()
    old = state()['bids'][0]['quote']
    assert p.locator('#warning').is_hidden()
    assert not p.locator('.review-banner').count()
    act('cost-report')
    assert '旧记录未保存逐校影响' in p.inner_text('#modal')
    act('close')
    act('load-draft', '0')
    assert '旧稿未记录报价依据' in p.inner_text('#modal')
    act('refresh-draft')
    assert '2026年12月' in p.input_value('#draft')
    act('close')
    act('adjust', 'YR-001')
    act('suggest')
    submit()
    act('pending')
    act('open-bid', 'B1')
    act('link')
    p.check('#replaceAck')
    submit()
    p.reload()
    assert state()['bids'][0]['quote']['rev'] == 8
    assert state()['bids'][0]['history'][0] == old
    assert state()['follow'][0]['text'] == '永润智配旧稿'


def batch_flow():
    act('import')
    act('sample')
    submit()
    before = state()
    act('low')
    act('batch')
    assert p.locator('.floor-option:checked').count() == 15
    p.check('#ack')
    p.locator('.floor-option').first.uncheck()
    assert not p.is_checked('#ack')
    act('close')
    assert state() == before
    act('batch')
    click_submit()
    assert '确认' in p.inner_text('#error')
    submit()
    assert state()['pricing']['2026-12']['costs'] == before['pricing']['2026-12']['costs']
    assert '568,088.20' in p.inner_text('.amount') and '0' in p.inner_text('.low-stat')
    act('import')
    p.fill('#data', 'YR-001,99999.99')
    submit()
    assert '超过可填上限' in hand('西红柿')
    act('low')
    act('batch')
    assert '超出范围' in p.inner_text('#modal') and p.is_disabled('#submit')
    act('close')
    act('adjust', 'YR-001')
    assert p.locator('[data-act="suggest"]').is_disabled()
    assert '超过可填上限' in p.inner_text('#calc')
    p.fill('#cost', '5.85')
    submit()
    p.reload()
    assert '568,088.20' in p.inner_text('.amount') and '0' in p.inner_text('.low-stat')



def departments_flow():
    act('import')
    rows = download(lambda: act('template'))
    rows[1][2] = '6.17'
    rows[2][2] = '24.00'
    data = io.StringIO()
    csv.writer(data).writerows(rows)
    p.fill('#data', 'YR-001,5.85\nYR-003,3.68')
    submit()
    saved = state()
    act('import')
    p.set_input_files('#file', {'name': '第二部门C0.csv', 'mimeType': 'text/csv',
                               'buffer': data.getvalue().encode('utf-8-sig')})
    p.wait_for_selector('#originAck')
    assert '保留本机 1 项' in p.inner_text('#preview')
    assert '表内新改 1 项' in p.inner_text('#preview')
    assert '冲突 1 项' in p.inner_text('#preview')
    assert p.is_disabled('#submit')
    p.check('#originAck')
    act('prepare-costs')
    assert '西红柿' in p.inner_text('#error')
    p.select_option('.cost-choice', 'incoming')
    assert not p.is_checked('#originAck')
    p.check('#originAck')
    act('prepare-costs')
    assert '变更 2 项' in p.inner_text('#preview')
    assert state() == saved
    act('restore-costs')
    assert len(p.input_value('#data').splitlines()) == 201
    assert p.is_disabled('#submit')
    p.select_option('.cost-choice', 'current')
    p.check('#originAck')
    check_layout('departments')
    act('prepare-costs')
    assert '变更 1 项' in p.inner_text('#preview')
    assert 'YR-001' not in p.input_value('#data') and 'YR-002' in p.input_value('#data')
    click_submit()
    assert '确认' in p.inner_text('#error') and state() == saved
    submit()
    p.reload()
    assert state()['pricing']['2026-12']['costs'] == {'YR-001':585, 'YR-002':2400, 'YR-003':368}
    assert state()['imports'][0]['origin'] == 'C0'
    act('cost-report')
    assert '1 项冲突已人工处理' in p.inner_text('#modal')
    p.locator('#modal details summary').first.click()
    assert '保留本机' in p.inner_text('#modal')



def baseline_flow():
    def template_after(value):
        act('import')
        p.fill('#data', 'YR-001,' + value)
        submit()
        act('import')
        rows = download(lambda: act('template'))
        assert len(rows) == 201 and rows[1][-2:] == ['C1', value]
        rows[2][2] = '25.84'
        return rows

    def upload(rows):
        data = io.StringIO()
        csv.writer(data).writerows(rows)
        p.set_input_files('#file', {'name': '部门回传C1.csv', 'mimeType': 'text/csv',
                                   'buffer': data.getvalue().encode('utf-8-sig')})

    previous = template_after('6.02')
    act('close')
    act('reset')
    submit()
    current = template_after('5.85')
    saved = state()
    upload(previous)
    p.wait_for_selector('#preview .warn')
    assert p.is_disabled('#submit') and state() == saved
    assert '制表时成本 6.02 与本机 C1 的 5.85 不符' in p.inner_text('#preview')
    assert p.locator('#preview .warn').evaluate("""el =>
        el.getBoundingClientRect().bottom <= document.querySelector('.modal-foot').getBoundingClientRect().top+1
    """)
    check_layout('baseline')
    upload([r[:-1] for r in current])
    p.wait_for_selector('#ack')
    assert '旧模板未带制表时成本' in p.inner_text('#preview')
    p.check('#ack')
    upload(current)
    p.wait_for_selector('#ack')
    assert '已核对 200 项' in p.inner_text('#preview') and not p.is_checked('#ack')
    submit()
    p.reload()
    assert state()['pricing']['2026-12']['costs'] == {'YR-001':585, 'YR-002':2584}
    act('adjust', 'YR-001')
    p.fill('#cost', '6.02')
    p.check('#ack')
    act('suggest')
    assert not p.is_checked('#ack')
    click_submit()
    assert '确认调价影响' in p.inner_text('#error')
    p.check('#ack')
    act('baseline')
    assert not p.is_checked('#ack') and state()['pricing']['2026-12']['version'] == 2
    submit()
    p.reload()
    assert state()['pricing']['2026-12']['costs']['YR-001'] == 480


def attachment_flow():
    def export(bid=None):
        act('export')
        if bid:
            p.select_option('#linkProject', bid)
        with p.expect_download() as dl:
            submit()
        return dl.value.path()

    def choose(source, expected, eligible=False):
        if isinstance(source, bytes):
            source = {'name': '模拟待验证客版.csv', 'mimeType': 'text/csv', 'buffer': source}
        p.set_input_files('#attachment', source)
        p.wait_for_function('(s)=>document.querySelector("#fileResult").innerText.includes(s)', arg=expected)
        assert p.is_enabled('#submit') == eligible

    first = export('B1')
    assert '核对下载' in p.inner_text('#toast')
    act('choose')
    act('pick', 'S2')
    wrong = export()
    act('nav', 'bids')
    act('bid', 'B1')
    act('assembly')
    p.click('#modal [data-act="check-file"]')
    original = state()
    choose(wrong, '标题不符')
    assert '云栖' not in p.inner_text('#fileResult')
    choose(b'\xff\xfe', '无法读取')
    choose(b'0' * 250001, '250 KB')
    choose(first.read_bytes().replace(b'"YR-001"', b'"YR-999"'), 'YR-001')
    check_layout('attachment-error')
    choose(first, '逐行相符', True)
    click_submit()
    assert '请确认' in p.inner_text('#error') and state() == original
    p.check('#ack')
    choose(wrong, '标题不符')
    assert not p.locator('#ack').count()
    choose(first.read_bytes(), '逐行相符', True)
    assert not p.is_checked('#ack')
    check_layout('attachment')
    submit()
    p.reload()
    changed = state()['bids'][0]
    assert changed['quote'] == original['bids'][0]['quote']
    assert set(changed['quoteFileProof']) == {'rev', 'at'}
    assert changed['quoteFileProof']['rev'] == 1
    act('nav', 'bids')
    act('bid', 'B1')
    act('assembly')
    assert '客版曾与 V1 相符' in str(download())
    act('bid-quote')
    act('adjust', 'YR-001')
    p.fill('#price', '6.35')
    submit()
    latest = export()
    act('pending')
    act('open-bid', 'B1')
    act('check-file')
    choose(first, '文件对应项目旧报价')
    choose(latest, '项目仍关联旧版')
    act('close')
    act('link')
    p.check('#replaceAck')
    submit()
    assert '客版尚未与 V2 比对' in p.inner_text('.materials')
    act('check-file')
    choose(first, '明细不符')
    choose(latest, '逐行相符', True)
    submit()
    p.reload()
    assert state()['bids'][0]['quoteFileProof']['rev'] == 2
    assert state()['bids'][0]['history'] == [original['bids'][0]['quote']]


def run(flow, width):
    global p
    errors = []
    ctx = browser.new_context(offline=True, locale='zh-CN', accept_downloads=True,
                              viewport={'width': width, 'height': 900 if width > 700 else 812},
                              is_mobile=width <= 700, has_touch=width <= 700)
    p = ctx.new_page()
    p.set_default_timeout(5000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('request', lambda req: errors.append(req.url) if req.url.startswith('http') else None)
    p.goto((ROOT / 'index.html').as_uri())
    assert state() is None
    flow()
    assert p.is_hidden('#warning'), (flow.__name__, p.inner_text('#warning'))
    if state() is not None:
        p.evaluate('k=>{Biz.validateArchive(JSON.parse(localStorage.getItem(k)))}', KEY)
    assert not errors, errors
    ctx.close()
    print('PASS', width, flow.__name__)


if __name__ == '__main__':
    with sync_playwright() as pw:
        channel = os.getenv('BID_BROWSER', 'chrome')
        browser = pw.chromium.launch(channel=None if channel == 'chromium' else channel, headless=True)
        print(channel, browser.version)
        flows = [quote_flow, cost_flow, plan_flow, library_flow, draft_flow, storage_flow,
                 files_flow, months_flow, multibid_flow, products_flow, proof_change_flow, legacy_flow,
                 batch_flow, departments_flow, baseline_flow, attachment_flow]
        chosen = set(sys.argv[1:]) - {'--screenshots'}
        unknown = chosen - {f.__name__ for f in flows}
        if unknown:
            raise ValueError(f"Unknown browser checks {unknown}")
        for view in [1440, 390]:
            for flow in flows:
                if not chosen or flow.__name__ in chosen:
                    run(flow, view)
        browser.close()
