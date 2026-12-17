"""Offline interaction and motion QA for the hotel desks. Requires Playwright + Chrome."""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "index.html").as_uri()
OUT = ROOT / "test" / "visual"
TIMES = [0, 70, 150, 240, 420]


def motion(page, trigger, name, width):
    """Pause actual CSS transitions at the listed offsets. No injected animation."""
    dest = OUT / 'frames'
    dest.mkdir(exist_ok=True, parents=True)
    trigger.evaluate("""b=>{
      const anchor=innerWidth<600?b.closest('.kitchen'):document.querySelector('.view-title')
      scrollTo(0,b.dataset.act==='expandRoom'?0:scrollY+anchor.getBoundingClientRect().top-14)
      b.focus({preventScroll:true})
    }""")
    page.mouse.move(0, 0)
    panel_id = trigger.get_attribute('aria-controls')
    panel = page.locator('#'+panel_id)
    assert trigger.get_attribute('aria-expanded') == 'false'
    assert panel.evaluate("p=>p.inert")
    # Capture immediately after the native disclosure action, before the next paint.
    animations=trigger.evaluate("""b=>{
      b.click()
      const panel=document.getElementById(b.getAttribute('aria-controls'))
      window.sampled=[...panel.getAnimations({subtree:true}),...b.getAnimations({subtree:true})]
      for(const a of sampled){a.pause();a.currentTime=0}
      return sampled.map(a=>a.transitionProperty||a.animationName)
    }""")
    assert 'grid-template-rows' in animations and 'step-in' in animations, animations
    frames=[]
    for ms in TIMES:
        page.evaluate("""async ms=>{
          for (const a of sampled) a.currentTime=ms
          await new Promise(requestAnimationFrame)
        }""",ms)
        h=round(panel.evaluate('p=>p.getBoundingClientRect().height'),1)
        frames.append({'ms':ms,'height':h})
        page.screenshot(path=dest/f'{name}-{width}-{ms:03d}.png', animations='allow')
    page.evaluate("()=>{for(const a of sampled)a.finish();delete window.sampled}")
    assert panel.bounding_box()['y']+panel.bounding_box()['height']<=page.viewport_size['height']
    heights=[f['height'] for f in frames]
    assert heights==sorted(heights) and heights[0]==0 and len(set(heights))>=4, frames
    assert not panel.evaluate("p=>p.inert")
    print('FRAMES',name,width,heights,flush=True)
    return frames


def exercise(browser,width,height,reduce=False,capture=False):
    mobile=width<=600
    ctx=browser.new_context(viewport={'width':width,'height':height},offline=True,
                            has_touch=mobile,is_mobile=mobile,
                            reduced_motion='reduce' if reduce else 'no-preference')
    page=ctx.new_page()
    page.set_default_timeout(9000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    page.goto(URL)
    el=page.locator
    marks={}

    def entry(name,value=None,scope=None):
        return (scope or page).locator(f'[data-act="{name}"]'+
            ('' if value is None else f'[data-val="{value}"]')).first

    def use(node):
        if mobile:
            node.tap()
        else:
            node.click()

    def act(name,value=None):
        use(entry(name,value))

    def fill(k,v):
        page.fill('#'+k,str(v))

    def state():
        return page.evaluate("JSON.parse(localStorage.getItem('yl-hotel:v1'))")

    def check():
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert page.evaluate("Array.from(document.querySelectorAll('[aria-controls]')).every(b=>!!document.getElementById(b.getAttribute('aria-controls')))")
        assert not el('#notice').inner_text()

    def settle():
        page.evaluate("""async()=>{await Promise.allSettled(document.getAnimations().map(a=>a.finished))}""")

    def snap(label):
        check()
        if capture:
            settle()
            page.screenshot(path=OUT/'after'/f'{label}-{width}.png',animations='disabled')

    def count():
        return page.evaluate('H.balance(db,ui.floor,0)')

    def original():
        return page.evaluate("""() => ({
          floor3:H.balance(db,'3楼',0),
          other:db.room.filter(r=>r.floor!=='3楼'),
          room:db.room, work:db.work, laundry:db.laundry})""")

    if reduce:
        # A non-empty control floor makes a reset or a stray overwrite observable.
        page.evaluate("""()=>{
          const next=structuredClone(db)
          H.register(next,{floor:'5楼',i:0,kind:'盘点',qty:11,who:'独立楼层样例',note:'保留原记录'})
          store(next);render()
        }""")
    start=original()
    if reduce:
        assert start['other'] and start['other'][-1]['qty']==11
    current=state()
    b=count()
    assert b['actual'] is not None and b['book']>b['actual']
    trigger=entry('expandRoom',0)
    assert str(abs(b['diff'])) in trigger.inner_text()
    assert el('#room-rows [data-row="4"] .fig.major').last.inner_text().endswith('—')
    check()
    use(el('#onlyDiff'))
    assert el('[data-row]').count()==page.evaluate("H.goods.filter(g=>H.balance(db,ui.floor,g.i).diff).length")
    if capture:
        marks['rooms']=motion(page,trigger,'rooms',width)
    else:
        trigger.focus()
        page.keyboard.press('Enter')
    assert trigger.get_attribute('aria-expanded')=='true'
    assert '账面 '+str(b['book']) in el('#room-track-0').inner_text()
    assert el('#room-track-0 .step').count()==1+page.evaluate("H.floorTrail(db,ui.floor,0).entries.length")
    if reduce:
        assert not page.evaluate('document.getAnimations().length')
    entry('roomProof',0,el('#room-track-0')).focus()
    page.keyboard.press('Enter')
    assert el('#modal').is_visible()
    page.keyboard.press('Escape')
    assert not el('#modal').is_visible()
    assert trigger.get_attribute('aria-expanded')=='true'
    page.keyboard.press('Escape')
    assert trigger.get_attribute('aria-expanded')=='false'
    assert trigger.evaluate('b=>document.activeElement===b')
    page.keyboard.press('Space')
    settle()
    assert el('.track.shown').count()==1
    page.evaluate("""()=>{
      const rows=[...document.querySelectorAll('[data-act=expandRoom]')]
      for(let i=0;i<11;i++)rows[i%2].click()
    }""")
    settle()
    assert el('.track.shown').count()==1
    assert trigger.get_attribute('aria-expanded')=='true'
    assert state()==current
    act('roomAudit',0)
    page.select_option('#auditStatus','已核实')
    fill('auditNote','核对本班盘单，差额仍待查因')
    act('confirm')
    assert '核实凭据' in el('#dialog-error').inner_text()
    assert page.evaluate('document.activeElement.id')=='auditProof'
    assert state()==current
    fill('auditProof','合成盘点 A07')
    act('confirm')
    assert original()==start
    assert '合成盘点 A07' in el('#room-track-0').inner_text()
    assert el('#onlyDiff').is_checked()
    assert page.evaluate("H.stock(db,0).now")==page.evaluate("H.stock(H.seed(),0).now")

    # Per-floor filters and drafts must remain separate.
    page.select_option('#floor','4楼')
    use(el('#onlyDiff'))
    assert '暂无已盘差额' in el('#room-rows').inner_text()
    act('roomFilter','missing')
    assert el('.inventory-row .expand.waiting').count()==page.evaluate('H.goods.length')
    fill('qty','8')
    page.select_option('#floor','3楼')
    assert el('#onlyDiff').is_checked() and trigger.get_attribute('aria-expanded')=='true'
    fill('qty','7')
    fill('note','楼层交班 A')
    page.select_option('#floor','4楼')
    assert page.input_value('#qty')=='8'
    page.select_option('#floor','3楼')
    act('goKitchen')
    check()
    assert el('[data-act=expandStock]').inner_text().startswith('少')
    act('expandStock')
    settle()
    assert 'SH-001' in el('#stock-trace').inner_text() and 'LL-001' in el('#stock-trace').inner_text()
    use(entry('readDoc','SH-001',el('#stock-trace')))
    assert '鲍鱼 48 只' in el('#modal').inner_text()
    act('dismiss')
    act('expandStock')
    settle()
    act('traceMode','仓库实盘')
    fill('actual','21')
    act('traceMode','销售登记')
    fill('partySearch','不存在的包厢')
    assert '没有符合条件' in el('#party-rows').inner_text()
    act('clearParty')
    act('partyFilter','waiting')
    fill('partySearch','ＬＬ-００１')
    assert el('.destination').count()==1
    act('kitchenCount','听雨厅')
    kitchen_state=state()
    for k,v in [('kStart','0'),('kEnd','1'),('kNote','模拟余料单 K-07')]:
        fill(k,v)
    act('confirm')
    assert state()==kitchen_state
    assert page.evaluate("document.activeElement.id")=='kWaste'
    assert el('#kWaste').get_attribute('aria-invalid')=='true'
    fill('kWaste','1')
    act('confirm')
    assert not el('#modal').is_visible()
    assert '没有符合条件' in el('#party-rows').inner_text()
    assert state()['docs']==kitchen_state['docs']
    assert state()['counts']==kitchen_state['counts']
    assert original()==start
    assert page.evaluate('H.trace(db,6).uncounted.map(d=>d.party)')==['云水厅']
    assert '仓库不变' in el('.count-receipt').inner_text()
    assert page.evaluate('document.activeElement.dataset.act')=='showCount'
    el('.kitchen').evaluate("e=>e.scrollIntoView({block:'center'})")
    snap('count-receipt')
    act('showCount','听雨厅')
    assert entry('expandParty',0).get_attribute('aria-expanded')=='true'
    assert page.input_value('#partySearch')=='ＬＬ-００１'
    act('expandParty',0)
    act('traceMode','仓库实盘')
    assert page.input_value('#actual')=='21'
    act('traceMode','销售登记')
    act('partyFilter','all')
    assert '报损 1只' in el('#party-rows').inner_text()
    proof=entry('expandParty',0)
    settle()
    if capture:
        marks['kitchen']=motion(page,proof,'kitchen',width)
    else:
        use(proof)
        settle()
    assert '厨房盘存' in el('#party-0').inner_text()
    assert '报损 1只' in el('#party-0').inner_text()
    assert 'LL-001' in el('#party-0').inner_text()
    assert '砂锅焗鲍鱼' in el('#party-0').inner_text()
    use(entry('readDoc','LL-001',el('#party-0')))
    assert '听雨厅' in el('#modal').inner_text()
    act('dismiss')
    assert proof.get_attribute('aria-expanded')=='true'
    assert page.input_value('#partySearch')=='ＬＬ-００１'
    act('backRoom')
    assert el('#onlyDiff').is_checked() and page.input_value('#floor')=='3楼'
    assert trigger.get_attribute('aria-expanded')=='true'
    assert page.input_value('#qty')=='7' and page.input_value('#note')=='楼层交班 A'
    assert original()==start
    assert el('#room-track-0').is_visible()
    check()
    if capture:
        (OUT/'frames'/f'timings-{width}.json').write_text(json.dumps(marks,indent=2),encoding='utf8')

    # Two new receipts. One fails its first review, then passes once.
    act('module',1)
    new=[]
    for k,raw in [(1,'鲜鲍鱼 3 只'),(2,'矿泉水 6 瓶')]:
        fill('party','本地模拟供应组')
        fill('sourceNo','HS-'+str(k))
        fill('rawDoc',raw)
        new.append(page.input_value('#code'))
        act('submitDoc')
        act('confirm')
    wait=state()['docs'][-2:]
    assert all(d['state']=='待审核' for d in wait)
    act('module',0)
    act('goKitchen')
    assert '2' in el('.pending-shortcut').inner_text()
    act('toReview')
    fill('docTerm','本地模拟供应组')
    assert page.input_value('#docState')=='待审核'
    assert el('#docRows tbody tr').count()==2
    entry('reviewDoc',new[1]).evaluate("b=>window.otherRow=b.closest('tr')")
    before=state()
    oldstock=page.evaluate('H.stock(db,6).now')
    act('reviewDoc',new[0])
    fill('reviewer',wait[0]['who'])
    act('confirm')
    assert '须分开' in el('#dialog-error').inner_text()
    assert state()==before
    fill('reviewer','仓库复核 A')
    entry('confirm').evaluate("b=>{b.click();b.click()}")
    after=state()
    assert after['docs'][-1]==wait[1]
    assert after['docs'][-2]['state']=='已通过'
    assert after['seq']==before['seq']+1
    assert page.evaluate('H.stock(db,6).now')==oldstock+3
    assert page.evaluate('H.trace(db,6).actual') is None
    assert page.evaluate('otherRow.isConnected')
    assert el('#docRows tbody tr').count()==1
    assert page.input_value('#docTerm')=='本地模拟供应组'
    assert el('#pending-count').inner_text()=='1 张待审'
    el('.doc-review-list').evaluate("e=>e.scrollIntoView({block:'start'})")
    snap('review')
    act('backKitchen')
    assert page.input_value('#partySearch')=='ＬＬ-００１'
    assert proof.get_attribute('aria-expanded')=='true'
    assert '待盘' in entry('expandStock').inner_text()
    act('traceMode','仓库实盘')
    assert page.input_value('#actual')==''
    assert '重新核对库存' in el('#food-entry').inner_text()
    act('recordFood')
    assert not el('#modal').is_visible()
    assert '请填 0' in el('#entry-error').inner_text()
    assert page.evaluate('document.activeElement.id')=='actual'
    assert not el('#toast.visible').count()
    fill('actual',0)
    assert not el('#entry-error').count()
    act('recordFood')
    assert '0只' in el('#modal .summary').inner_text()
    act('dismiss')
    assert state()==after
    act('backRoom')
    assert not el('#entry-error,#toast.visible').count()
    assert original()==start
    assert count()['diff']==b['diff']
    assert el('#onlyDiff').is_checked()
    assert trigger.get_attribute('aria-expanded')=='true'
    act('handoff')
    page.get_by_role('searchbox',name='查找交接项').fill('3楼 · 牙具')
    assert '合成盘点 A07' in el('yl-handoff #list').inner_text()
    use(el('yl-handoff #close'))
    assert el('#onlyDiff').is_checked()
    check()
    # A new issue removes a formerly counted item from the difference filter.
    # Its receipt must still lead back to the original discrepancy.
    act('register')
    act('confirm')
    assert el('#onlyDiff').is_checked()
    assert trigger.count()==0
    assert count()['actual'] is None and count()['book']==b['book']+7
    assert '上盘差额 '+str(b['diff']) in el('#room-entry .count-receipt').inner_text()
    use(entry('roomProof',0,el('#room-entry')))
    assert '楼层交班 A' in el('#modal').inner_text()
    act('dismiss')
    assert el('#onlyDiff').is_checked()
    act('kind','退回')
    fill('qty','3')
    act('register')
    act('confirm')
    assert count()['book']==b['book']+4 and count()['actual'] is None
    assert original()['other']==start['other']
    act('roomFilter','missing')
    if trigger.get_attribute('aria-expanded')!='true':
        use(trigger)
    settle()
    assert '盘后净变动 +4套' in el('#room-track-0').inner_text()
    assert '合成盘点 A07' in el('#room-track-0').inner_text()
    el('[data-row="0"]').evaluate("e=>e.scrollIntoView({block:'center'})")
    snap('recheck')
    act('countItem',0)
    before=state()
    act('register')
    assert not el('#modal').is_visible() and '尚未清点' in el('#entry-error').inner_text()
    assert page.evaluate('document.activeElement.id')=='qty'
    fill('qty',0)
    act('register')
    assert '0套' in el('#modal .summary').inner_text()
    page.keyboard.press('Escape')
    assert state()==before and count()['actual'] is None
    check()
    ctx.close()
    print('PASS desk',width,height,'touch' if mobile else 'keyboard','reduce' if reduce else 'motion',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True,
            args=['--disable-gpu','--disable-background-networking','--renderer-process-limit=2'])
        for w,h in [(1440,900),(390,844),(1280,720),(360,800)]:
            if len(sys.argv)>1 and str(w) not in sys.argv[1:]:
                continue
            exercise(browser,w,h,reduce=w in (1280,360),capture=w in (1440,390))
        browser.close()
