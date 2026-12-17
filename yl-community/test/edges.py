"""Offline checks for narrow layouts, local storage failures and reset in an empty temporary context."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()


def run(browser):
    ctx = browser.new_context(offline=True)
    page = ctx.new_page()
    page.set_default_timeout(4500)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.goto(URL)
    loc = page.locator

    def fits(name):
        extra = page.evaluate("""()=>[...document.querySelectorAll(
          'html,header,.top,nav,.page-title,.scroll,.alert,.shift,.insight,.chart,.legend-flow,.flow,.tools,.overview,.summary,.bar,.ratio,.repeats,.switch,#dialog[open] form,#dialog[open] .modal-content'
        )].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className||x.tagName,x.scrollWidth,x.clientWidth])""")
        assert not extra, (name, extra)

    widths = [320,344,360,370,390,411,520,560,600,768,800,801,820,880,930,931,960,961,1024,1140,1141,1280,1440]
    for width in widths:
        page.set_viewport_size({'width':width,'height':740})
        for tab in range(3):
            loc(f'nav [data-val="{tab}"]').click()
            fits(f'{width} tab={tab}')
        if width in (320, 360, 768, 931):
            loc('yl-handoff #open').click()
            assert loc('yl-handoff #list section').count()==18
            assert loc('yl-handoff dialog').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
            loc('yl-handoff #close').click()
            for action in ('import', 'patrol-review', 'manage'):
                loc(f'button[data-act="{action}"]:visible').first.click()
                fits(f'{width} {action}')
                loc('#dialog [data-act=close]').first.click()
    print('OK',len(widths),'widths × 3 pages, narrow dialogs')
    page.set_viewport_size({'width':390,'height':780})
    page.reload()
    before=page.evaluate('localStorage.getItem(Community.KEY)')
    page.evaluate("""()=>{
        const setItem=Storage.prototype.setItem;
        window.full=true;
        Storage.prototype.setItem=function(key,val){
          if (window.full && key===Community.KEY) throw new DOMException('quota','QuotaExceededError');
          return setItem.apply(this,arguments);
        }
    }""")
    loc('[data-act=report]').click()
    loc('[name=area]').select_option('永和苑')
    loc('[name=spot]').fill('演示区')
    loc('[name=text]').fill('广告 <b>只作文字</b>')
    loc('#dialog .primary').click()
    assert '未保存' in loc('#dialog .error').inner_text()
    assert page.evaluate('localStorage.getItem(Community.KEY)')==before
    page.evaluate('window.full=false')
    loc('#dialog .primary').click()
    page.reload()
    assert '<b>只作文字</b>' in loc('#table').inner_text()
    loc('#manage').click()
    loc('[data-act=reset]').click()
    loc('#dialog .primary').click()
    assert loc('#dialog').is_visible()
    loc('[name=confirm]').check()
    loc('#dialog .primary').click()
    assert page.evaluate('localStorage.getItem(Community.KEY)')==before
    page.evaluate("""()=>localStorage.setItem(Community.KEY,'{bad json')""")
    page.reload()
    assert '内存演示' in loc('#warning').inner_text()
    loc('#clock').click()
    loc('#dialog .primary').click()
    assert '10:45' in loc('#clock').inner_text()
    assert page.evaluate('localStorage.getItem(Community.KEY)')=='{bad json'
    assert not errors,errors
    print('OK quota and retry, text escaping, guarded reset, corrupt storage preserved')
    ctx.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        run(browser)
        browser.close()
