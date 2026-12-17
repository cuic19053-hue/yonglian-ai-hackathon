"""Verify the offline before/after and Web Animations evidence viewer."""
from playwright.sync_api import sync_playwright
from frontdesk import OUT


def check(chrome,width,height):
    ctx=chrome.new_context(viewport={'width':width,'height':height},locale='zh-CN',is_mobile=width<700,
                           has_touch=width<700,offline=True,reduced_motion='reduce')
    p=ctx.new_page()
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('requestfailed',lambda r:errors.append(r.url))
    p.goto((OUT/'replay.html').as_uri())
    assert p.get_attribute('#size [aria-pressed=true]','data-width')==str(width)
    assert p.locator('#steps button').count()==8
    for i in range(8):
        p.locator('#steps button').nth(i).click()
        p.evaluate("""async()=>{await Promise.all([...document.querySelectorAll('#still img')].map(i=>i.decode()))}""")
        assert p.evaluate("""w=>[...document.querySelectorAll('#still img')].every(i=>i.naturalWidth===w)""",width)
        assert p.evaluate("()=>document.documentElement.scrollWidth<=innerWidth")
    p.click('[data-mode=checks]')
    assert p.locator('#steps button').count()==6
    for i in range(6):
        p.locator('#steps button').nth(i).click()
        p.evaluate("()=>document.querySelector('#checks img').decode()")
        expected=1280 if width==1440 and i==5 else width
        assert p.evaluate("()=>document.querySelector('#checks img').naturalWidth")==expected
        assert p.evaluate("()=>document.documentElement.scrollWidth<=innerWidth")
    p.click('[data-mode=motion]')
    n=0
    for i in range(4):
        p.locator('#steps button').nth(i).click()
        p.evaluate('()=>Promise.all(images.map(x=>x.decode())).then(()=>true)')
        count=int(p.get_attribute('#slider','max'))+1
        n+=count
        assert p.input_value('#slider')=='0'
        p.locator('#slider').press('ArrowRight')
        assert p.input_value('#slider')=='1'
        p.click('#play')
        p.wait_for_function("()=>document.querySelector('#slider').value===document.querySelector('#slider').max")
        assert p.inner_text('#play')=='播放'
        assert p.evaluate("()=>document.documentElement.scrollWidth<=innerWidth")
    p.click('[data-step=guide]')
    p.click('#play')
    p.click('#play')
    assert p.inner_text('#play')=='播放'
    p.click('[data-width="390"]' if width==1440 else '[data-width="1440"]')
    assert p.input_value('#slider')=='0' and not errors,errors
    assert p.evaluate('()=>localStorage.length')==0
    print('PASS',width,'22 screenshot links and',n,'animation frames')
    ctx.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        chrome=pw.chromium.launch(channel='chrome',headless=True)
        for dims in [(1440,900),(390,812)]:
            check(chrome,*dims)
        chrome.close()
