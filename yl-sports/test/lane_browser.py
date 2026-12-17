"""Serial offline checks. Use disposable contexts and synthetic numbers only."""
import csv, io, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
sys.dont_write_bytecode=True
import browser as ui

OUT=Path(__file__).resolve().parent/'lane'
OUT.mkdir(exist_ok=True)
click,store=ui.click,ui.store
wrong='17 26 31 28'
right='17 31 26 28'

def shot(label):
    ui.bounds()
    p.screenshot(path=OUT/f'{label}-{width}.png',animations='disabled')

def old_group():
    click('clock-manual')
    ui.field('date').fill('2026-12-15')
    ui.field('time').fill('16:49')
    ui.field('venue').select_option('A')
    ui.field('event').select_option('50')
    ui.field('round').fill('1')
    ui.field('times').fill('7.86\n8.05\n8.44\n8.72')
    ui.submit()
    click('duo-open')
    p.fill('#duo-a',wrong)
    p.fill('#duo-b',wrong)

def baseline():
    old_group()
    assert p.locator('.duo-count b').all_inner_texts()==['4','0','0']
    if not (OUT/f'before-{width}.png').exists():
        shot('before')
    p.fill('#duo-note','合成旁记与报号')
    p.check('#duo-check')
    click('duo-send')
    marks=store()['records'][:4]
    assert all(not r['student'] for r in marks)
    print('before',[(r['finish'],r['score'],r['bib']) for r in marks])
    p.locator('.duo-table [data-do=duo-jump]').nth(1).click()
    click('link')
    assert store()['records'][1]['state']=='linked'

def counts(dual,ready,held):
    assert p.locator('.lane-score b').all_text_contents()==list(map(str,[dual,ready,held])),p.inner_text('#duo-result')
    ui.bounds()
    assert not p.evaluate("""[...document.querySelectorAll('.lane-entry,.lane-score,.track-pair,.duo-top,.duo-body,.lane-fields,.lane-board')]
        .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className)""")

def chart_shot(label):
    p.evaluate("""() => {
      if(innerWidth<840){
        const area=document.querySelector('.modal-content')
        area.scrollTop+=document.querySelector('.lane-score').getBoundingClientRect().top-area.getBoundingClientRect().top-6
      }
    }""")
    shot(label)

def exercise():
    shot('home')
    p.locator('[data-do=duo-lanes]').focus()
    p.keyboard.press('Enter')
    counts(4,2,2)
    assert p.locator('path.cross').count()==2
    if width==320: assert p.locator('path.cross').first.evaluate("e=>getComputedStyle(e).animationName")=='none'
    shot('entry')
    chart_shot('cross')
    p.fill('#duo-a',right)
    p.fill('#duo-b',right)
    counts(4,4,0)
    chart_shot('clear')
    click('duo-reset')
    counts(4,2,2)
    assert store() is None

def send(note='模拟起跑表与独立道次卡'):
    p.fill('#duo-note',note)
    p.check('#duo-check')
    click('duo-send')

def close():
    p.keyboard.press('Escape')

def handover():
    old_group()
    click('duo-addlane')
    assert p.is_disabled('[data-do=duo-send]')
    p.fill('#lane-grid','1=031 2=028 3=017 4=026')
    p.fill('#lane-finish','3 1 4 2')
    counts(4,2,2)
    chart_shot('after')
    raw=ui.download(lambda:click('duo-blank'))
    assert 'T-' not in raw.decode('utf-8-sig') and b'031' not in raw
    assert len(raw.decode('utf-8-sig').splitlines())==5
    if width==1366: (OUT/'observer.csv').write_bytes(raw)
    p.fill('#duo-note','合成待交接')
    click('duo-file')
    assert len(store()['records'])==18
    close()
    p.reload()
    click('duo-open')
    counts(4,2,2)
    send()
    counts(2,0,2)
    assert p.is_disabled('[data-do=duo-send]')
    data=store()
    assert data['heats'][0]['orders'][-1]['sent']==[1,4]
    assert all(r['state']=='pending' and not r['student'] for r in data['records'][:2])
    raw=ui.download(lambda:click('duo-csv'))
    rows=list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))))
    assert all(None not in r and r['记录号'] is not None for r in rows)
    assert [r['A 原序号'] for r in rows if r['处理']=='留核']==['2','3']
    assert '1 道 → T-031' in str(rows)
    chart_shot('saved')
    close()
    hand=ui.handoff('分道')
    assert all(t in hand for t in ('#2','T-031','1 道','8.05','8.44','4 道','V2'))
    if width==1366:
        (OUT/'handover.txt').write_bytes(hand.encode('utf-8'))
        (OUT/'review.csv').write_bytes(raw)
    click('vault')
    archive=ui.download(lambda:click('vault-save'))
    assert json.loads(archive)['state']==data
    p.set_input_files('#restore-file',dict(name='lane.json',mimeType='application/json',buffer=archive))
    click('vault-open')
    p.wait_for_selector('.copy-banner')
    click('duo-lanes')
    counts(2,0,2)
    p.fill('#duo-a',right)
    p.fill('#duo-b',right)
    counts(2,2,0)
    send('模拟回查原卡，改正两张单')
    counts(0,0,0)
    p.locator('.lane-pairs [data-do=duo-jump]').nth(1).click()
    click('trace')
    expect(p.locator('#modal')).to_contain_text('分道核验 · 转入时 #2 1 道 → T-031')
    close()
    click('vault')
    copy=json.loads(ui.download(lambda:click('vault-save')))['state']
    assert len(copy['records'])==22 and copy['heats'][0]['orders'][-1]['sent']==[2,3]
    assert store()==data

def missing():
    click('duo-lanes')
    p.check('#duo-check')
    p.fill('#lane-finish','3 4 2')
    assert p.is_disabled('[data-do=duo-file]') and not p.is_checked('#duo-check')
    expect(p.locator('#duo-result')).to_contain_text('不可顺移')
    p.fill('#lane-finish','3 ? 4 2')
    counts(4,2,2)
    expect(p.locator('.lane-why')).to_contain_text('道次不明')
    p.fill('#lane-finish','3 4 4 2')
    counts(4,2,2)
    expect(p.locator('.lane-why')).to_contain_text('重复冲线')
    p.fill('#lane-grid','1=17 1=31')
    assert p.is_disabled('[data-do=duo-send]')
    expect(p.locator('#duo-result')).to_contain_text('出现两次')
    click('duo-reset')
    p.evaluate("""() => {
        window.realSet=Storage.prototype.setItem
        Storage.prototype.setItem=function(){throw new DOMException('test','QuotaExceededError')}
    }""")
    send()
    expect(p.locator('#error')).to_contain_text('无法写入')
    assert store() is None
    p.evaluate("() => {Storage.prototype.setItem=window.realSet}")
    click('duo-send')
    assert len(store()['records'])==20
    click('duo-reset')
    counts(4,2,2)
    assert '第 2 轮' in p.inner_text('.duo-context')
    assert len(store()['heats'])==1

def revised():
    click('duo-lanes')
    p.fill('#duo-note','演练同组分道')
    click('duo-file')
    close()
    click('clock-heat')
    click('clock-revise')
    ui.field('round').fill('3')
    ui.field('reason').fill('录错轮次')
    ui.submit()
    close()
    p.reload()
    txt=ui.handoff('分道')
    assert '不能沿用' in txt and '双单待转' not in txt and '第 3 轮' in txt
    click('duo-open')
    assert not p.input_value('#lane-grid') and not p.input_value('#lane-finish')
    assert p.is_disabled('[data-do=duo-send]')
    p.fill('#duo-a',right)
    p.fill('#duo-b',right)
    p.fill('#lane-grid','1=031 2=028 3=017 4=026')
    p.fill('#lane-finish','3 1 4 2')
    send()
    counts(0,0,0)
    assert all(r['round']==3 for r in store()['records'][:4])

def late_card():
    old_group()
    send()
    p.locator('.duo-table [data-do=duo-jump]').nth(1).click()
    click('link')
    click('nav','field')
    click('duo-lanes')
    p.fill('#lane-grid','1=031 2=028 3=017 4=026')
    p.fill('#lane-finish','3 1 4 2')
    p.fill('#duo-note','补交终点卡')
    click('duo-file')
    close()
    assert '仍计入趋势' in ui.handoff('分道')
    p.reload()
    click('duo-lanes')
    p.locator('.lane-pairs [data-do=duo-jump]').nth(2).click()
    assert not p.locator('#detail [data-do=link]').count()
    expect(p.locator('#detail')).to_contain_text('分道核验')
    click('duo-open')
    p.locator('.lane-pairs [data-do=duo-jump]').nth(1).click()
    ui.decision('reopen','复查道次')
    assert store()['records'][1]['state']=='pending'
    assert not p.locator('#detail [data-do=link]').count()
    click('duo-open')
    p.fill('#duo-a',right)
    p.fill('#duo-b',right)
    assert not p.locator('[data-do=duo-repair]').count()
    p.fill('#duo-note','两单查清，两笔已撤回复核')
    click('duo-file')
    expect(p.locator('.lane-repair')).to_contain_text('T-026 → T-031')
    close()
    assert '成对更正' in ui.handoff('分道')
    click('duo-open')
    counts(4,0,2)
    before=store()
    click('duo-repair')
    expect(p.locator('#error')).to_contain_text('成对更正依据')
    assert store()==before
    p.fill('#pair-note','核实道次与两份修正单')
    p.check('#pair-check')
    assert p.inner_text('#error')==''
    p.locator('.lane-repair').scroll_into_view_if_needed()
    shot('repair')
    click('duo-repair')
    expect(p.locator('.duo-done')).to_contain_text('一并更正')
    assert not p.locator('[data-do=duo-repair]').count()
    close()
    p.reload()
    data=store()
    assert [r['bib'] for r in data['records'][:4]]==['T-017','T-031','T-026','T-028']
    assert [r['score'] for r in data['records'][:4]]==[7.86,8.05,8.44,8.72]
    assert all(r['state']=='pending' and not r['student'] for r in data['records'][:4])
    assert all(x['action']=='更正' for x in data['log'][:2])
    if width==1366:
        trail=[dict(id=x['after']['id'],original=x['before']['bib'],corrected=x['after']['bib'],
                    score=x['after']['score'],state=x['after']['state'],reason=x['reason']) for x in data['log'][:2]]
        (OUT/'repair.json').write_text(json.dumps(trail,ensure_ascii=False,indent=2),encoding='utf-8')
    click('duo-lanes')
    p.locator('.lane-pairs [data-do=duo-jump]').nth(1).click()
    click('trace')
    expect(p.locator('#modal')).to_contain_text('成对更正')
    expect(p.locator('#modal')).to_contain_text('补充分道卡')

def printable():
    with p.expect_popup() as new_tab:
        p.locator('.lane-paper').click()
    card=new_tab.value
    try:
        card.wait_for_load_state()
        assert card.url.endswith('/lane-paper.html')
        assert card.locator('section').count()==2 and card.locator('td').count()==24
        assert card.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert 'T-' not in card.inner_text('main')
        if width==1366:
            pdf=card.pdf(prefer_css_page_size=True,print_background=True)
            import re
            assert len(re.findall(rb'/Type\s*/Page\b',pdf))==1
            (OUT/'cards.pdf').write_bytes(pdf)
    finally:
        card.close()
    assert store() is None

if __name__=='__main__':
    tests=(baseline,) if sys.argv[1:]==['baseline'] else (exercise,handover,missing,revised,late_card,printable)
    previous=sys.argv[1:]==['previous']
    if previous:
        import order_browser as old
        import tempfile
        # Preserve first-round screenshots and exports.
        temp=tempfile.TemporaryDirectory(dir=OUT)
        old.OUT=Path(temp.name)
        tests=(old.challenge,old.field,old.revision,old.orphan,old.recovery)
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        try:
            for width,height in ((1366,900),(375,812),(320,640)):
                for test in tests:
                    if not previous and len(sys.argv)>1 and test.__name__ not in sys.argv[1:]: continue
                    ctx=browser.new_context(viewport=dict(width=width,height=height),offline=True,
                        is_mobile=width<800,has_touch=width<800,timezone_id='Asia/Shanghai',
                        reduced_motion='reduce' if width==320 else 'no-preference')
                    ui.p=p=ctx.new_page()
                    if previous: old.p,old.width=p,width
                    errors=[]
                    p.on('pageerror',lambda e:errors.append(str(e)))
                    p.on('request',lambda req:errors.append(req.url) if req.url.startswith('http') else None)
                    p.set_default_timeout(7500)
                    try:
                        p.goto(ui.URL)
                        assert store() is None
                        test()
                        assert not errors,errors
                        print('OK',width,test.__name__,flush=True)
                    except Exception:
                        print(p.inner_text('body')[-700:],errors)
                        raise
                    finally:
                        ctx.close()
        finally:
            browser.close()
            if previous: temp.cleanup()
