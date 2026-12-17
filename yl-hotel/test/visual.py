"""Compare the two roles from a clean, offline file:// browser context."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'index.html').as_uri()
OUT = ROOT / 'test' / 'visual'


def capture(browser, width, height):
    ctx = browser.new_context(offline=True, viewport={'width':width,'height':height},
                              has_touch=width<600, is_mobile=width<600)
    page = ctx.new_page()
    page.set_default_timeout(6500)
    errors = []
    page.on('pageerror',lambda exc: errors.append(str(exc)))
    page.on('request',lambda r: errors.append(r.url) if r.url.startswith('http') else None)
    page.goto(URL)
    before = not page.locator('[data-desk]').count()
    stage = 'before' if before else 'after'
    dest = OUT / stage
    dest.mkdir(exist_ok=True,parents=True)
    if before and (dest/f'rooms-{width}.png').exists():
        raise AssertionError('Current UI did not start. Keeping the recorded baseline.')
    results = {'day': page.evaluate('db.day'),'viewport':[width,height]}

    def shot(label):
        page.evaluate('document.fonts.ready')
        page.screenshot(path=dest / f'{label}-{width}.png', animations='disabled')

    def locate(a,v=None):
        return page.locator(f'[data-act="{a}"]'+('' if v is None else f'[data-val="{v}"]')).first

    def act(a,v=None):
        locate(a,v).click()

    def top(selector):
        return round(page.locator(selector).first.evaluate('el=>el.getBoundingClientRect().top+scrollY'))

    def data():
        return page.evaluate("""() => {
          const b=H.balance(db,ui.floor,0),t=H.trace(db,6)
          return {floor:ui.floor,book:b.book,actual:b.actual,diff:b.diff,uncounted:t.uncounted.map(d=>d.party),
            pending:db.docs.filter(d=>d.state==='待审核').length}
        }""")

    results['initial'] = data()
    shot('rooms')
    results['toothY'] = top('[data-act=roomProof][data-val="0"]')
    results['filterY'] = top('#onlyDiff')
    page.check('#onlyDiff')
    if before:
        act('roomProof',0)
    else:
        act('expandRoom',0)
    shot('room-proof')
    if before:
        act('dismiss')
    page.fill('#qty','7')
    page.fill('#note','楼层交班 A')
    act('module',2)
    act('tab',2)
    results['countY']=top('[data-act=kitchenCount]')
    shot('kitchen')
    party=results['initial']['uncounted'][0]
    act('kitchenCount',party)
    for k,v in [('kStart','0'),('kEnd','1'),('kNote','验收单 K-07')]:
        page.fill('#'+k,v)
    act('confirm')
    assert page.inner_text('#dialog-error')
    if not before:
        assert '累计报损' in page.inner_text('#dialog-error')
        assert page.evaluate("document.activeElement.id")=='kWaste'
        assert not page.inner_text('#kPreview')
        page.wait_for_function(r"""()=>{
          const field=document.getElementById('kWaste')
          const rgb=getComputedStyle(field).borderColor.match(/\d+/g).map(Number)
          return field.getAttribute('aria-invalid')==='true'&&rgb[0]>rgb[1]+50
        }""")
    shot('missing')
    page.fill('#kWaste','1')
    assert not page.locator('#kWaste').get_attribute('aria-invalid')
    act('confirm')
    assert not page.locator('#modal').is_visible()
    results['afterCount']=data()
    act('module',0)
    results['returned']={'filter':page.is_checked('#onlyDiff'),'qty':page.input_value('#qty'),
                         'note':page.input_value('#note'),'scroll':page.evaluate('scrollY')}
    if not before:
        baseline=json.loads((OUT/'before'/f'checks-{width}.json').read_text(encoding='utf8'))
        assert baseline['viewport']==results['viewport'] and baseline['initial']==results['initial']
        assert results['afterCount']==baseline['afterCount']
        assert results['returned']['filter'] and results['returned']['qty']=='7'
        assert results['returned']['note']=='楼层交班 A'
        assert locate('expandRoom',0).get_attribute('aria-expanded')=='true'
        assert max(results['toothY'],results['countY'],results['filterY'])+40<=height
    assert not errors,errors
    print(stage,width,results)
    (dest/f'checks-{width}.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
    ctx.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True,
                        args=['--disable-gpu','--disable-background-networking','--renderer-process-limit=2'])
        for size in [(1440,900),(390,844)]:
            capture(browser,*size)
        browser.close()
