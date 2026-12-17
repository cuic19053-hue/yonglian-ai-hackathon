"""Synthetic, offline browser checks for long paperwork, returns and compact screens."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WIDTHS = (320, 360, 379, 380, 390, 540, 600, 620, 621, 768, 865, 866,
          1024, 1080, 1081, 1194, 1280, 1311, 1440, 1600)
OUT = ROOT / 'test' / 'visual' / 'after'


def run(browser):
    ctx = browser.new_context(offline=True,reduced_motion='reduce',viewport={'width':390,'height':844})
    page = ctx.new_page()
    page.set_default_timeout(7000)
    problems = []
    page.on('pageerror',lambda error:problems.append(str(error)))
    page.on('request',lambda r:problems.append(r.url) if r.url.startswith('http') else None)
    page.goto((ROOT/'index.html').as_uri())
    el = page.locator

    def button(act,val=None):
        return el('[data-act="'+act+'"]'+('' if val is None else '[data-val="'+str(val)+'"]')).first

    def act(*args):
        button(*args).click()

    def scan(view):
        for w in WIDTHS:
            page.set_viewport_size({'width':w,'height':844 if w<621 else 800})
            bad = page.evaluate("""()=>{
              const errors=[]
              if(document.documentElement.scrollWidth>innerWidth)errors.push('window')
              const tools=document.querySelector('.tools .outline')
              if(![...tools.children].some(c=>c.offsetWidth||c.getBoundingClientRect().width)) errors.push('export hidden')
              const sel='#top,.tools,.view-title,.view-actions,.nav-pages,.card,.room-columns,.ledger-tools,.fig,.expand,.stock-line,.dest-main,.dest-id,.order-tags,.dest-amt,.track.shown,.trace-box,.step,.pending-shortcut,.dialog-head,.dialog-body,.dialog-foot,.doc-filter'
              for(const n of document.querySelectorAll(sel)){
                if(!n.clientWidth||n.scrollWidth-n.clientWidth<=2)continue
                errors.push((n.id||n.className)+':'+(n.scrollWidth-n.clientWidth))
              }
              return [...new Set(errors)]
            }""")
            if bad:
                problems.append((view,w,bad))

    def shot(label,w=390):
        page.set_viewport_size({'width':w,'height':844 if w<621 else 900})
        OUT.mkdir(exist_ok=True,parents=True)
        page.screenshot(path=OUT/f'{label}-{w}.png')

    # A second set of counts on a different floor: explicit zero and a later issue.
    page.select_option('#floor','4楼')
    prev = page.evaluate('H.balance(db,"3楼",0)')
    page.evaluate("""()=>{
      const d=structuredClone(db)
      H.register(d,{floor:'4楼',i:4,kind:'盘点',qty:0,who:'模拟 A'})
      H.register(d,{floor:'4楼',i:5,kind:'盘点',qty:999999,who:'模拟 B'})
      store(d);render()
    }""")
    act('expandRoom',4)
    assert page.evaluate('H.balance(db,"4楼",4).actual')==0
    assert '实盘 0' in el('#room-track-4').inner_text()
    scan('room')
    act('expandRoom',4)
    page.fill('#qty','12')
    page.fill('#note','物耗试记')
    page.evaluate("""()=>{
      const d=structuredClone(db)
      H.register(d,{floor:'4楼',i:0,kind:'预领',qty:1,who:'模拟 A'})
      H.register(d,{floor:'4楼',i:4,kind:'预领',qty:5,who:'模拟 B'})
      store(d);render()
    }""")
    assert not page.input_value('#qty') and page.input_value('#note')=='物耗试记'
    act('expandRoom',4)
    assert '上盘差额' in el('#room-track-4').inner_text()
    assert '待盘' in button('expandRoom',4).inner_text()
    assert page.evaluate('H.balance(db,"3楼",0)')==prev

    # A long source number and a literal mark-up-like party go through the real engine.
    page.set_viewport_size({'width':390,'height':844})
    act('goKitchen')
    code,party,ret = page.evaluate("""()=>{
      const d=structuredClone(db),party='<模拟>'+ 'AA12345678'.repeat(6)
      const code=H.submitDoc(d,{type:'领料',party,raw:'鲜鲍鱼 2 只\\n鲍鱼 1 只',
        code:'A1'.repeat(18),who:'合成收货员'})
      H.reviewDoc(d,{code,who:'合成复核员',pass:true})
      H.sale(d,{dish:'砂锅焗鲍鱼',party,qty:1,who:'合成销售岗'})
      H.countKitchen(d,{i:6,party,opening:5,remaining:0,waste:2,who:'合成后厨',note:'K'.repeat(120)})
      const ret=H.submitReturn(d,{against:code,quantities:{1:1},who:'模拟制单',note:'R'.repeat(120),shift:'夜班转早班'})
      store(d);render()
      return [code,party,ret]
    }""")
    assert page.evaluate('H.trace(db,6).destinations.at(-1).issued')==3
    assert page.evaluate('H.trace(db,6).destinations.at(-1).kitchen.used')==6
    page.fill('#partySearch',code)
    assert el('.destination').count()==1 and party in el('.dest-id').text_content()
    assert el('.dest-id').locator('h3').evaluate('e=>e.childElementCount')==1
    el('.destination .expand').click()
    assert '#2' in el('.track.shown').inner_text()
    scan('long')
    act('kitchenCount',party)
    scan('dialog')
    act('dismiss')
    act('toReview')
    assert el('#docRows tr').count()==2
    scan('review')
    act('reviewDoc',ret)
    act('confirm')
    assert el('#docRows .empty').count()==1
    assert el('#pending-count').inner_text()=='0 张待审'
    assert page.evaluate('H.trace(db,6).destinations.at(-1).issued')==2
    act('backKitchen')
    assert page.input_value('#partySearch')==code
    assert '待重盘' in el('.dest-status').inner_text()
    detail=el('.track.shown').inner_text()
    for part in ['退料 -1只','退自',code,'夜班转早班','上次厨房盘存 · 已失效','厨房待盘']:
        assert part in detail,part
    assert page.evaluate('H.trace(db,6).destinations.at(-1).kitchen') is None
    assert page.evaluate('H.trace(db,6).actual') is None
    scan('return')
    page.set_viewport_size({'width':390,'height':844})
    el('.track.shown').evaluate("n=>n.scrollIntoView({block:'start'})")
    shot('long-return')
    act('backRoom')
    assert page.input_value('#floor')=='4楼'
    assert page.evaluate('H.balance(db,"3楼",0)')==prev
    # With a long first history the second toggle must stay reachable after
    # the first one collapses, even with transitions disabled.
    page.evaluate("""()=>{
      const next=structuredClone(db)
      for(let n=0;n<18;n++)H.register(next,{floor:'4楼',i:0,kind:'盘点',qty:22+n,
        who:'模拟复盘员',note:'试算独立盘点记录 '+n})
      store(next);render()
    }""")
    for w,h in [(390,844),(1440,900)]:
        page.set_viewport_size({'width':w,'height':h})
        for preference in ['reduce','no-preference']:
            page.emulate_media(reduced_motion=preference)
            act('expandRoom',0)
            page.evaluate('Promise.allSettled(document.getAnimations().map(a=>a.finished))')
            other=button('expandRoom',1)
            other.evaluate("b=>b.scrollIntoView({block:'center'})")
            y=other.bounding_box()['y']
            other.click()
            assert other.get_attribute('aria-expanded')=='true'
            page.evaluate('Promise.allSettled(document.getAnimations().map(a=>a.finished))')
            assert other.evaluate('b=>b.getBoundingClientRect().top>=0&&b.getBoundingClientRect().bottom<=innerHeight'),other.bounding_box()
            print('Long switch',w,preference,round(y,1),'to',round(other.bounding_box()['y'],1))
    assert not problems,problems
    ctx.close()
    print('PASS edge cases',len(WIDTHS),'widths')


def gallery(browser, width, height, reduced):
    ctx=browser.new_context(offline=True,viewport={'width':width,'height':height},
                            reduced_motion='reduce' if reduced else 'no-preference')
    page=ctx.new_page()
    problems=[]
    page.on('pageerror',lambda e:problems.append(str(e)))
    page.on('request',lambda r:problems.append(r.url) if r.url.startswith('http') else None)
    page.set_default_timeout(5500)
    page.goto((ROOT/'test'/'visual'/'index.html').as_uri())
    def validate(selector, file_width, file_height):
        images=page.locator(selector)
        assert images.count() and images.first.is_visible()
        assert images.evaluate_all("""async(images,[w,h])=>{
          await Promise.all(images.map(i=>i.decode()))
          return document.documentElement.scrollWidth<=innerWidth&&images.every(i=>
            i.naturalWidth===w&&i.naturalHeight===h&&i.closest('figure').querySelector('a').href===i.src)
        }""",[file_width,file_height])
    for w,h in [(1440,900),(390,844)]:
        page.select_option('#size',str(w))
        for scene in ('rooms','room-proof','kitchen','missing'):
            page.select_option('#scene',scene)
            validate('#pair img',w,h)
        for scene in ('rooms','kitchen'):
            page.select_option('#scene','frames-'+scene)
            for x in [0,70,150,240,420]:
                page.get_by_role('button',name=str(x)+' ms',exact=True).click()
                validate('#motion img',w,h)
                assert page.locator('#motion img').get_attribute('src')==f'frames/{scene}-{w}-{x:03d}.png'
    if reduced:
        assert page.locator('#play').is_hidden()
    else:
        page.click('#play')
        page.wait_for_function('document.querySelector("#play").textContent==="慢放一次"')
        assert '420 毫秒' in page.inner_text('#stamp')
    assert not problems,problems
    ctx.close()
    print('PASS preview',width,'36 screenshots')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True,
            args=['--disable-gpu','--disable-background-networking','--renderer-process-limit=2'])
        run(browser)
        gallery(browser,1440,900,False)
        gallery(browser,390,844,True)
        browser.close()
