"""Run from yl-leasing with Python Playwright and its bundled Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
root=Path('index.html').resolve().as_uri()
out=Path('examples/review')
phase=sys.argv[1] if len(sys.argv)>1 else 'after'
def review(browser,phone,flat):
    name=('mobile' if phone else 'desktop')+('-flat' if flat else '')
    ctx=browser.new_context(viewport=dict(width=390,height=844) if phone else dict(width=1440,height=900),has_touch=phone,is_mobile=phone,reduced_motion='reduce' if flat else 'no-preference')
    ctx.set_offline(True)
    if flat: ctx.add_init_script("""const native=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...a){return type==='webgl2'?null:native.call(this,type,...a)}""")
    p=ctx.new_page()
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:print(m.type,m.text[:120]) if m.type=='error' else None)
    loc=p.locator
    def click(sel):
        if phone: loc(sel).first.tap()
        else: loc(sel).first.click()
    def sp(k,v=None):click('[data-sp="'+k+'"]'+('[data-v="'+v+'"]' if v else ''))
    def shot(key):
        p.wait_for_timeout(2300 if key=='home' else 1350)
        p.screenshot(path=out/(phase+'-'+name+'-'+key+'.png'))
    def find(q):
        sp('find')
        loc('.sp-lookup').fill(q)
        return loc('#sp-results [data-hit]').evaluate_all('els=>els.map(b=>b.dataset.hit)')
    p.goto(root)
    print(name,loc('.sp-viewport').get_attribute('class'),errors,flush=True)
    loc('.sp-flat .shop' if flat else '.sp-pin.chosen').first.wait_for()
    if not flat:shot('home')
    sp('zone','南街')
    print(find('南街 1 幢 2、3 号'),flush=True)
    loc('.sp-lookup').fill('南街1幢3号')
    click('[data-hit="S-002"]')
    shot('joint')
    sp('zone','北街')
    sp('zone','南街')
    print('return',loc('#sp-shop').input_value(),errors,flush=True)
    if phase=='before':
        assert find('南街1-2号')[0]=='S-002'
        loc('.sp-lookup').press('Enter')
        sp('history')
        assert '168' in loc('#dialog').inner_text()
    else:
        verify(p,ctx,flat,phone,loc,click,sp,shot,find)
    assert not errors,errors
    ctx.close()
def run():
    with sync_playwright() as engine:
        b=engine.chromium.launch(args=['--enable-unsafe-swiftshader'])
        for flat in [False,True]:
            for phone in [False,True]:
                if len(sys.argv)<3 or sys.argv[2]==str(int(flat)*2+int(phone)):
                    review(b,phone,flat)
        b.close()
if phase=='before':run()


