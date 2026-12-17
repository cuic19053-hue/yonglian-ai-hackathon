"""Offline visual comparisons. Only the original version is used for 'before'."""
from pathlib import Path
import csv
import sys
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT/'index.html').as_uri()
OUT = ROOT/'test'/'visual'
BEFORE = 'before' in sys.argv
STAGE = 'before' if BEFORE else 'after'

def action(key):
    return page.locator(f'[data-do="{key}"]').first

def click(key):
    action(key).click()

def shot(label):
    if not capture: return
    file = OUT/STAGE/f'{width}-{label}.png'
    if BEFORE and file.exists(): raise RuntimeError(f'Keep original {file}')
    page.screenshot(path=file)

def seek(selector,ms):
    # Chromium's CSS timeline is independent of Playwright's simulated timing clock.
    # Seek the actual CSS animation to reproducible offsets for the filmstrip.
    length=page.locator(selector).evaluate("""(el,time)=>{
      const animations=el.getAnimations({subtree:true})
      for(const a of animations){ a.pause(); a.currentTime=time }
      return animations.length
    }""",ms)
    assert length>0, (selector,ms)

def stored():
    return page.evaluate('JSON.parse(localStorage.getItem(Sports.STORE_KEY))')

def sample():
    # Current roster is the input, never infer identity from score or round.
    rows=page.evaluate("""Sports.demo().records.filter(r=>r.state==='pending').map(r=>{
        const {kind,exact}=Sports.match(r)
        return {id:r.id,bib:r.bib,kind,n:exact.length,source:r.source}
    })""")
    cases={kind:next(row for row in rows if row['kind']==kind)
           for kind in ('conflict','ready','missing')}
    print(width,cases,flush=True)
    return cases

def review():
    if not page.locator('#query').count(): page.locator('nav [data-id=review]').click()

def select(row):
    page.fill('#query',row['bib'])
    page.locator(f'.data-row[data-id="{row["id"]}"]').click()
    page.evaluate("document.activeElement.blur()")
    assert row['bib'] in page.inner_text('#detail')
    if not BEFORE:
        page.wait_for_timeout(320)

def compare():
    cases=sample()
    assert stored() is None
    shot('home')
    page.clock.install(time='2026-12-15T16:47:57+08:00')
    page.clock.pause_at('2026-12-15T16:48:00+08:00')
    if BEFORE: click('clock')
    page.check('#use-demo')
    page.fill('[name=round]','1')
    click('clock-start')
    def mark():
        target=action('clock-mark')
        if width<800: target.tap()
        else: target.click()
    target=action('clock-mark').bounding_box()
    page.clock.fast_forward(7710)
    if not BEFORE: shot('run-0')
    page.clock.fast_forward(150)
    mark()
    if not BEFORE:
        seek('#frozen',0)
        shot('run-1')
    page.clock.fast_forward(190)
    mark()
    page.clock.fast_forward(120)
    if not BEFORE:
        seek('#frozen',120)
        assert '8.05' in page.inner_text('#frozen') and '7.86' in page.inner_text('#last-marks')
    shot('finish')
    assert [x['ms'] for x in stored()['heats'][0]['marks']]==[7860,8050]
    assert target==action('clock-mark').bounding_box()
    page.clock.fast_forward(530)
    if not BEFORE:
        seek('#frozen',650)
        shot('run-3')
    page.clock.fast_forward(720)
    if not BEFORE:
        seek('#frozen',1370)
        shot('run-4')
    assert page.locator('#running-time').inner_text()=='9.42'
    click('clock-stop')
    page.clock.resume()
    shot('slip')
    page.keyboard.press('Escape')
    if not BEFORE:
        assert not page.is_checked('#use-demo')
        assert '7.86' in page.inner_text('.recent')
        shot('recent')
        link=page.locator('.recent [data-place="2"]')
        link.click()
        assert page.evaluate("document.activeElement.dataset.mark")=='2'
        page.fill('[data-mark="2"]','17')
        page.keyboard.press('Escape')
        assert '待核号' in link.inner_text()
        link.click()
        page.fill('[data-mark="2"]','')
        page.keyboard.press('Escape')
        assert '待补号' in link.inner_text()
        page.evaluate('window.scrollTo(0,0)')
    review()
    if not BEFORE:
        # Pause CSS immediately at animation start, before selecting the actual row.
        page.evaluate("""window.sampling=true;document.addEventListener('animationstart',function freeze(e){
            if(window.sampling && e.target.matches('.comparisons')){
                e.target.getAnimations().forEach(a=>a.pause())
            }
        })""")
    select(cases['conflict'])
    assert page.locator('.choice').count()==cases['conflict']['n']
    assert action('link').is_disabled() and page.locator('.choice :checked').count()==0
    if not BEFORE:
        for i,ms in enumerate((0,60,140,280)):
            seek('.comparisons',ms)
            shot('proof-'+str(i) if i!=3 else 'conflict')
        page.evaluate("window.sampling=false")
    else: shot('conflict')
    select(cases['missing'])
    assert action('link').count()==0
    shot('missing')
    select(cases['ready'])
    assert action('link').is_enabled()
    shot('ready')
    click('link')
    assert cases['ready']['source'] in page.inner_text('#detail')
    for row in cases.values():
        actual=next(r for r in stored()['records'] if r['id']==row['id'])
        assert actual['state']==('linked' if row['kind']=='ready' else 'pending')
    shot('linked')
    if not BEFORE:
        click('trace')
        trace=page.inner_text('.modal-content')
        assert cases['ready']['id'] in trace and cases['ready']['source'] in trace and '关联' in trace
        shot('trace')
        page.keyboard.press('Escape')
    page.keyboard.press('Alt+j')
    assert page.locator('yl-handoff dialog').is_visible()
    assert cases['missing']['bib'] in page.locator('yl-handoff dialog').inner_text()
    page.keyboard.press('Escape')
    if not BEFORE: check_queue(cases)
    print('OK',STAGE,width,target,flush=True)

def check_queue(cases):
    page.fill('#query','')
    page.locator('[data-do=tab][data-id=pending]').click()
    r=cases['conflict']
    row=page.locator(f'.data-row[data-id="{r["id"]}"]')
    row.click()
    page.locator('.choice input').last.check()
    def coords():
        return page.locator('.data-row').evaluate_all(
            '(els)=>els.map(e=>[e.dataset.id,e.offsetTop,e.offsetHeight])')
    positions=coords()
    click('link')
    page.fill('[name=reason]','模拟点名表核对候选班次')
    page.locator('#modal button[type=submit]').click()
    assert coords()==positions,(positions,coords())
    assert '已关联' in row.inner_text() and action('refresh-queue').is_visible()
    assert page.locator('[data-do=tab][data-id=pending]').get_attribute('aria-pressed')=='true'
    click('export')
    page.select_option('#modal [name=scope]','view')
    with page.expect_download() as saved:
        page.locator('#modal button[type=submit]').click()
    with saved.value.path().open(encoding='utf-8-sig',newline='') as f:
        exported={entry['记录号'] for entry in csv.DictReader(f)}
    assert exported=={entry['id'] for entry in stored()['records'] if entry['state']=='pending'}
    assert r['id'] not in exported
    click('refresh-queue')
    assert not row.count()
    assert cases['missing']['bib'] in page.inner_text('.queue')
    page.fill('#query','无此编号')
    assert '没有符合条件' in page.inner_text('.queue') and action('link').count()==0

def check_layout():
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    bad=page.evaluate("""Array.from(document.querySelectorAll(
        '.track-face,.clock-panel,.live-top,.dial,.race,.modal-content,.race-actions,'+
        '.split,#last-marks,.recent,.slip-link,.preview-facts,.proof,.origin,.candidate,.trace-list,.match-title,nav'
    )).filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth])""")
    assert not bad,(width,bad)

def target_in_reach(key):
    node=action(key)
    box=node.bounding_box()
    assert box and box['y']>=0 and box['y']+box['height']<=height,(key,box,height)
    assert node.evaluate("""e=>{
      const r=e.getBoundingClientRect()
      return [.06,.5,.94].every(x=>[.08,.5,.92].every(y=>
        e.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height*y))))
    }"""),(key,box)
    return box

def edge():
    check_layout()
    if height>=640: target_in_reach('clock-start')
    page.locator('yl-handoff #open').click()
    assert page.locator('yl-handoff dialog').is_visible()
    page.keyboard.press('Escape')
    page.fill('#track-setup [name=round]','0')
    click('clock-start')
    assert '轮次' in page.inner_text('#track-error') and not stored()
    page.fill('#track-setup [name=round]','999')
    page.select_option('#track-setup [name=event]','400')
    page.check('#use-demo')
    page.clock.install(time='2026-12-15T16:47:57+08:00')
    page.clock.pause_at('2026-12-15T16:48:00+08:00')
    action('clock-start').focus()
    page.keyboard.press('Enter')
    box=target_in_reach('clock-mark')
    target_in_reach('clock-stop')
    assert box['height']>=72 and box['width']>=200
    # A zero-duration tap must not add a time. Holding Enter must not duplicate one.
    page.keyboard.press('Enter')
    assert not stored() and page.inner_text('#error')
    page.clock.fast_forward(129030)
    page.keyboard.down('Enter')
    page.keyboard.down('Enter')
    page.keyboard.up('Enter')
    assert len(stored()['heats'][0]['marks'])==1
    assert not page.inner_text('#error')
    page.clock.fast_forward(20)
    page.keyboard.press('Space')
    for i in range(10):
        page.clock.fast_forward(20)
        if width<=810: action('clock-mark').tap()
        else: click('clock-mark')
    marks=stored()['heats'][0]['marks']
    assert [m['ms'] for m in marks]==list(range(129030,129270,20))
    assert not any(m['bib'] or m.get('recordId') for m in marks)
    assert '129.25' in page.inner_text('#frozen') and '#12' in page.inner_text('#frozen')
    assert page.locator('#last-marks span').count()==3
    assert page.evaluate("document.querySelector('#frozen').getAnimations({subtree:true}).length")==0
    check_layout()
    assert box==target_in_reach('clock-mark')
    target_in_reach('clock-stop')
    if width in (320,667,375): shot('reduced')
    click('clock-stop')
    page.clock.resume()
    assert page.locator('[data-mark]').count()==12
    assert not page.locator('#modal [data-do=clock-start]').count()
    page.fill('[data-mark="1"]','23')
    page.fill('[data-mark="2"]','17')
    click('clock-submit')
    assert '选择学员' in page.inner_text('#detail')
    assert action('link').is_disabled()
    assert page.evaluate("document.querySelector('.comparisons').getAnimations({subtree:true}).length")==0
    check_layout()
    page.locator('.choice input').first.focus()
    page.keyboard.press('ArrowRight')
    assert page.locator('.choice :checked').count()==1
    action('link').press('Enter')
    page.fill('[name=reason]','合成点名凭据'*20)
    page.locator('#modal button[type=submit]').click()
    assert '已关联学员' in page.inner_text('#detail')
    click('trace')
    assert '合成点名凭据'*20 in page.inner_text('.trace-list')
    check_layout()
    click('clock-heat')
    assert page.locator('.prior-bib').count()==2
    page.keyboard.press('Escape')
    click('reopen')
    page.fill('[name=reason]','顺序有疑问')
    page.locator('#modal button[type=submit]').click()
    assert action('link').is_disabled() and not page.locator('.choice :checked').count()
    assert all(r['state']=='pending' for r in stored()['records'][:2])
    assert '顺序有疑问' in page.inner_text('#detail')
    check_layout()
    print('OK reduced',width,height,box,flush=True)

def gallery():
    page.goto((OUT/'index.html').as_uri())
    def pictures(count):
        page.wait_for_function("""n=>document.images.length===n &&
            [...document.images].every(img=>img.complete&&img.naturalWidth>0)""",arg=count)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    size='375' if width<800 else '1366'
    page.select_option('#size',size)
    for option in page.locator('#state option').all():
        page.select_option('#state',option.get_attribute('value'))
        pictures(2)
    for mode in ('run','proof'):
        page.click('#'+mode)
        frames=int(page.locator('#step').get_attribute('max'))+1
        for i in range(frames):
            page.fill('#step',str(i))
            pictures(1)
        page.click('#play')
        expect(page.locator('#play')).to_have_text('慢放本段',timeout=6000)
        assert int(page.input_value('#step'))==frames-1
    page.click('#pair')
    pictures(2)
    page.locator('header a').click()
    assert page.url==URL and page.locator('#track-setup').is_visible()
    print('OK gallery',width,flush=True)

def from_home():
    # Start without any data in this context. The second heat must not inherit demo mode.
    for w in (320,360,375,390,430,590,720,721,768,810,811,900,1000,1001,1121,1366):
        page.set_viewport_size({'width':w,'height':height})
        check_layout()
    page.set_viewport_size({'width':width,'height':height})
    click('plan-open')
    assert page.locator('#modal [name=student]').is_visible()
    page.keyboard.press('Escape')
    page.fill('#track-setup [name=round]','3')
    click('clock-manual')
    assert page.input_value('#modal [name=round]')=='3'
    page.fill('#modal [name=date]','2026-12-15')
    page.fill('#modal [name=time]','16:48')
    page.fill('#modal [name=times]','8.20 23\n8.04')
    page.locator('#modal button[type=submit]').click()
    assert page.inner_text('#error') and stored() is None
    page.fill('#modal [name=times]','8.04 23\n8.20')
    page.locator('#modal button[type=submit]').click()
    click('clock-next')
    assert not page.locator('#modal [name=demo]').is_checked()
    page.locator('#modal [data-do=clock-start]').click()
    page.wait_for_timeout(100)
    click('clock-mark')
    click('clock-stop')
    page.keyboard.press('Escape')
    heats=stored()['heats']
    assert len(heats)==2 and not heats[0]['synthetic']
    assert [m['ms'] for m in heats[1]['marks']]==[8040,8200]
    assert '3 条' in page.inner_text('.clock-alert')
    click('pending')
    assert page.locator('.tabs .active').get_attribute('data-id')=='pending'
    page.locator('.data-row').first.press('Enter')
    assert page.evaluate('document.activeElement.matches(".detail-head h2")')
    print('OK home',width,flush=True)

if __name__=='__main__':
    if BEFORE and (OUT/'before'/'1366-home.png').exists(): raise RuntimeError('Baseline already saved')
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        stress='edge' in sys.argv
        sizes=((320,640),(375,812),(667,375),(1366,900)) if stress else ((1366,900),(375,812))
        for width,height in sizes:
            capture=True
            ctx=browser.new_context(viewport={'width':width,'height':height},offline=True,
                 is_mobile=width<800,has_touch=width<800,timezone_id='Asia/Shanghai')
            page=ctx.new_page()
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('request',lambda req:errors.append(req.url) if req.url.startswith('http') else None)
            page.set_default_timeout(4000)
            page.goto(URL)
            if 'gallery' in sys.argv:
                gallery()
            elif 'home' in sys.argv:
                from_home()
            elif stress:
                page.emulate_media(reduced_motion='reduce')
                edge()
            else: compare()
            assert not errors,errors
            ctx.close()
        browser.close()
