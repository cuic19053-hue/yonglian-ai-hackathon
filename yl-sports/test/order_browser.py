"""Use only an isolated file:// page and synthetic finish slips."""
import csv
import io
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

sys.dont_write_bytecode=True
import browser as ui

OUT=Path(__file__).resolve().parent/'order'
OUT.mkdir(exist_ok=True)
click=ui.click
store=ui.store

def check():
    ui.bounds()
    bad=p.evaluate("""[...document.querySelectorAll('.duo-row,.duo-input,.duo-count,.order-entry,.duo-gaps,.duo-table')]
        .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth])""")
    assert not bad,bad

def shot(key):
    check()
    p.screenshot(path=OUT/f'{key}-{width}.png')

def close():
    p.keyboard.press('Escape')

def stats(passable,held,gaps):
    assert p.locator('.duo-count b').all_inner_texts()==list(map(str,[passable,held,gaps])),p.inner_text('#duo-result')

def challenge():
    click('duo-open')
    stats(3,2,2)
    assert '等价' in p.inner_text('.duo-gaps')
    assert '第 1 轮' in p.inner_text('.duo-context')
    shot('compare')
    click('duo-send')
    expect(p.locator('#error')).to_contain_text('凭据')
    assert store() is None
    p.fill('#duo-note','模拟一轮 · 计时员与报号员')
    p.check('#duo-check')
    p.fill('#duo-b','17 23 错号 28')
    assert p.is_disabled('[data-do=duo-send]') and not p.is_checked('#duo-check')
    p.fill('#duo-b','17 31 23 26 28')
    stats(5,0,0)
    assert '同时记错' in p.inner_text('.duo-gaps')
    p.fill('#duo-b','17 23 26 26 28')
    click('duo-send')
    expect(p.locator('#error')).to_contain_text('勾选')
    assert store() is None
    click('duo-file')
    assert len(store()['records'])==18
    p.reload()
    assert 'A #4' in ui.handoff('双单')
    click('duo-open')
    stats(3,2,2)
    p.fill('#duo-note','合成双单 V2 现场对照')
    p.check('#duo-check')
    click('duo-send')
    stats(0,2,2)
    shot('sent')
    data=store()
    assert len(data['records'])==21 and all(r['state']=='pending' and not r['student'] for r in data['records'][:3])
    assert [r['finish'] for r in data['records'][:3]]==['H0001 #1','H0001 #3','H0001 #5']
    assert data['heats'][0]['orders'][-1]['sent']==[1,3,5]
    assert p.is_disabled('[data-do=duo-send]')
    raw=ui.download(lambda:click('duo-csv'))
    lines=list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))))
    assert all(x['记录号'] is not None and None not in x for x in lines)
    assert '合成' in lines[0]['类别'] and lines[0]['说明']=='合成双单 V2 现场对照'
    assert [x['A 原序号'] for x in lines if x['处理']=='留核']==['2','4']
    assert '等价' in str(lines) and 'H0001' in str(lines)
    close()
    handoff=ui.handoff('双单')
    assert all(s in handoff for s in ['A #2','A #4','B #3','V2'])
    if width==1366:
        (OUT/'handoff.txt').write_bytes(handoff.encode('utf-8'))
        (OUT/'comparison.csv').write_bytes(raw)
    click('vault')
    archive=ui.download(lambda:click('vault-save'))
    assert json.loads(archive)['state']==data
    p.set_input_files('#restore-file',{'name':'order.json','mimeType':'application/json','buffer':archive})
    click('vault-open')
    p.wait_for_selector('.copy-banner')
    click('duo-open')
    stats(0,2,2)
    p.locator('.duo-table [data-do=duo-jump]').nth(1).click()
    assert p.locator('.choice').count()==2 and p.is_disabled('[data-do=link]')
    click('trace')
    assert '双单 V2' in p.inner_text('#modal') and 'B #2' in p.inner_text('#modal')
    click('clock-heat')
    assert p.locator('#modal [data-do=clock-submit]').count()==0
    click('duo-open')
    p.fill('#duo-b','17 31 23 26 28')
    stats(2,0,0)
    p.fill('#duo-note','复核后查清漏号、重号')
    p.check('#duo-check')
    click('duo-send')
    stats(0,0,0)
    assert len(store()['records'])==21 # Local copy did not change the main workspace.
    close()
    click('vault')
    copy=json.loads(ui.download(lambda:click('vault-save')))['state']
    assert len(copy['records'])==23 and copy['heats'][0]['orders'][-1]['sent']==[2,4]

def field():
    p.check('#use-demo')
    p.fill('[name=round]','1')
    click('clock-start')
    p.wait_for_timeout(90)
    for _ in range(3):
        if width<800: p.tap('[data-do=clock-mark]')
        else: click('clock-mark')
    click('clock-stop')
    click('duo-open')
    p.fill('#duo-b','17 31 23')
    stats(0,3,1)
    p.fill('#duo-a','17 23 31')
    stats(1,2,1)
    shot('swap')
    p.fill('#duo-note','反例 · 确认顺序未查明')
    click('duo-file')
    close()
    click('clock')
    click('duo-open')
    p.locator('.duo-history summary').last.click()
    p.fill('#duo-note','改由教务核实纸质单')
    p.check('#duo-check')
    click('duo-release')
    assert store()['heats'][0]['orders'][-1]['mode']=='release'
    close()
    click('clock')
    assert p.locator('#modal [data-do=clock-submit]').count()==1

def revision():
    click('duo-open')
    p.fill('#duo-note','合成双单初核')
    p.check('#duo-check')
    click('duo-send')
    p.fill('#duo-b','31 17 23 26 28')
    p.fill('#duo-note','收到矛盾的报号顺序')
    click('duo-file')
    close()
    p.reload()
    click('duo-open')
    p.locator('.duo-table [data-do=duo-jump]').first.click()
    assert p.locator('#detail [data-do=link]').count()==0
    expect(p.locator('#detail')).to_contain_text('先核对双单')
    assert store()['records'][0]['state']=='pending'
    check()
    click('duo-open')
    p.fill('#duo-b','17 31 23 26 28')
    p.fill('#duo-note','已核对计时纸单与原始报号卡')
    click('duo-file')
    p.locator('.duo-table [data-do=duo-jump]').first.click()
    click('link')
    assert store()['records'][0]['state']=='linked'

def orphan():
    click('clock-manual')
    ui.field('date').fill('2026-12-11')
    ui.field('time').fill('17:08')
    ui.field('venue').select_option('C')
    ui.field('event').select_option('100')
    ui.field('round').fill('2')
    ui.field('times').fill('15.11 41\n15.28 36\n15.28 18\n16.14 9')
    ui.submit()
    click('duo-open')
    p.fill('#duo-b','041 099 036 018 009')
    stats(4,0,1)
    expect(p.locator('.duo-gaps')).to_contain_text('#2 T-099')
    p.fill('#duo-note','合成外部读数与报号卡，多报或漏按待查')
    p.check('#duo-check')
    click('duo-send')
    stats(0,0,1)
    assert '第 2 轮' in p.inner_text('.duo-context')
    shot('extra')
    close()
    p.reload()
    text=ui.handoff('双单')
    assert all(x in text for x in ['#2 T-099','不能补造秒数','C 区 100 米','第 2 轮'])
    assert len(store()['heats'][0]['marks'])==4 and len(store()['records'])==22
    if width==1366: (OUT/'extra.txt').write_bytes(text.encode('utf-8'))

def recovery():
    click('duo-open')
    p.fill('#duo-b','17 31 23 26 28 '+'099 '*195)
    stats(5,0,1)
    check()
    p.fill('#duo-note','模拟纸单'*30)
    p.check('#duo-check')
    p.evaluate("""() => {
        window.realSet=Storage.prototype.setItem
        Storage.prototype.setItem=function(){throw new DOMException('test','QuotaExceededError')}
    }""")
    click('duo-send')
    expect(p.locator('#error')).to_contain_text('无法写入')
    assert store() is None
    stats(5,0,1)
    p.evaluate("() => {Storage.prototype.setItem=window.realSet}")
    click('duo-send')
    stats(0,0,1)
    check()
    assert len(store()['records'])==23
    assert len(store()['heats'][0]['orders'][0]['b'])==200
    close()
    p.reload()
    click('duo-open')
    stats(0,0,1)
    check()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width,height in ((1366,900),(375,812),(320,640)):
            for test in (challenge,field,revision,orphan,recovery):
                ctx=browser.new_context(viewport={'width':width,'height':height},offline=True,
                    is_mobile=width<800,has_touch=width<800,timezone_id='Asia/Shanghai')
                ui.p=p=ctx.new_page()
                errors=[]
                p.on('pageerror',lambda e:errors.append(str(e)))
                p.on('request',lambda req:errors.append(req.url) if req.url.startswith('http') else None)
                p.set_default_timeout(4500)
                p.goto(ui.URL)
                try:
                    test()
                    assert not errors,errors
                    print('OK',width,test.__name__,flush=True)
                except Exception:
                    print(p.inner_text('body')[-850:],errors)
                    raise
                finally: ctx.close()
        browser.close()
