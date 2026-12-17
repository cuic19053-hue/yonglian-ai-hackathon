"""Synthetic, offline, one browser and one storage context at a time."""
import os
from tempfile import TemporaryDirectory
from browser import ROOT, Demo, KEY, TICKET, BATCH, sync_playwright

OUT = ROOT / '验收' / '第二轮'


def scenario(d, width, height):
    p, L = d.p, d.L
    p.set_viewport_size(dict(width=width, height=height))
    p.set_default_timeout(12000)
    p.emulate_media(reduced_motion='reduce' if width == 320 else 'no-preference')
    assert d.state() is None

    def shoot(name):
        d.fits()
        if width != 320 or name in ('首页','交接'):
            p.screenshot(path=OUT/f'{name}-{width}.png')

    def hit(cmd, error=None, **fields):
        d.fill(**fields)
        el = L(f'#dialog [data-dock="{cmd}"]').first
        if d.phone:
            el.tap()
        else:
            el.click()
        d.fits()
        text = L('#error').inner_text()
        assert (error in text if error else not text), (cmd, text, L('#dialog').inner_text()[-240:])

    def txt(*strings):
        with p.expect_download() as result:
            hit('download')
        target = d.tmp / result.value.suggested_filename
        result.value.save_as(target)
        content = target.read_text('utf-8-sig')
        for text in strings:
            assert text in content, text
        if width==1440 and 'H-21' in strings:
            (OUT/'换证后待复点.txt').write_bytes(target.read_bytes())

    def compare(before, after):
        assert L('.dockCompare b').all_inner_texts()==[str(before),str(after)]
        d.fits()

    shoot('首页')
    d.click('dock')
    compare(100,40)
    shoot('交接')
    assert L('.dockHero').evaluate("""el=>{
      const bay=el.querySelector('.bay').getBoundingClientRect()
      const dates=el.lastElementChild.getBoundingClientRect()
      return bay.bottom<=dates.top+1 || dates.right<=bay.left+1
    }""")
    assert '转待验' in L('.dockRow').first.inner_text()
    assert '隔离' in L('.dockRow').last.inner_text()
    L('.dockFact summary').click()
    assert 'ZZ-261215-01 R2' in L('.dockFact').inner_text()
    L('.dockFact summary').click()
    if width == 1440:
        # Sample actual WAAPI animations at fixed timeline positions.
        count=p.evaluate("""()=>{
          document.querySelector('[data-dock=shift]').click()
          window.framesDock=document.getAnimations().filter(a=>a.effect.target.closest('.dockHero,.dockBalance'))
          for (const a of framesDock)a.pause()
          return framesDock.length
        }""")
        assert count>=3
        colors=[]
        for ms in (0,175,780):
            p.evaluate('t=>framesDock.forEach(a=>a.currentTime=t)',ms)
            L('#dialog').screenshot(path=OUT/f'改期-{ms:03}.png')
            colors.append(L('.cargoBars span').last.evaluate('el=>getComputedStyle(el).backgroundColor'))
        assert len(set(colors))==3, colors
        assert L('[data-dock=sign]').evaluate('el=>el.getBoundingClientRect().bottom<=document.querySelector("#dialog footer").getBoundingClientRect().top')
        p.evaluate('framesDock.forEach(a=>a.finish())')
    else:
        hit('shift')
    compare(100,0)
    if width==320:
        assert p.evaluate("document.querySelector('.dockHero').getAnimations({subtree:true}).length===0")
    assert '转待验' in L('.dockRow').last.inner_text()
    p.wait_for_timeout(800)
    shoot('改为17日')
    hit('shift')
    compare(100,40)
    hit('sign','岗位代号')
    hit('sign','人工确认',actor='Q2',ref='H-18')
    assert d.field('route').locator('option').all_text_contents()==['隔离 · 转隔离区']
    hit('sign',confirm=True)
    assert '待仓库回执' in L('.dockRight').inner_text()
    hit('ack','行号不符',actor='W2',ref='G-01',qty='40',scan='YD-01',zone='隔离区',confirm=True)
    hit('ack','筐数不符',scan='YD-02',qty='39')
    shoot('少一筐')
    hit('ack','库区',qty='40',zone='待验区')
    hit('ack','另一名',actor='Q2',zone='隔离区')
    d.fill(actor='W2')
    if d.phone:
        hit('ack')
    else:
        L('[data-dock=ack]').evaluate('el=>{el.click();el.click()}')
        assert '操作留痕 · 7 条' in L('.dockLog summary').inner_text()
        d.fits()
    assert '有效回执 40' in L('.dockBalance').inner_text()
    assert not L('[data-dock=ack]').count()
    txt('YD-02','隔离区','已回执','G-01','有效回执 40')
    hit('editForm')
    hit('edit','核对日',arrived='2026-12-21',actor='P1',ref='G-02',confirm=True)
    hit('edit',arrived='2026-12-17')
    compare(100,0)
    assert '已回执待复点' in L('.dockMain').inner_text()
    assert '有效回执 0' in L('.dockBalance').inner_text()
    p.wait_for_timeout(800)
    shoot('复点')
    hit('recall',actor='W2',ref='RF-01',confirm=True)
    assert d.field('route').input_value()=='转待验'
    txt('仓库复点撤回','更正到货','G-01','RF-01','有效回执 0')
    hit('reset')
    compare(100,40)
    L('.dockRow').first.press('Enter')
    assert 'YD-01' in L('.dockRight').inner_text()
    hit('reset')
    assert d.state() is None
    d.click('dismiss')
    if d.phone:
        d.click('choose',TICKET)
    d.click('transit',BATCH,'.detail')
    L('[data-trip=mode]').last.click()
    decision=L('.tripRow[data-lot=ZT-04]')
    assert '范围缺口' in decision.inner_text()
    if d.phone:
        decision.scroll_into_view_if_needed()
    shoot('改后预演')
    decision.locator('a').press('Enter')
    compare(100,40)
    hit('back')
    L('.tripRow[data-lot=ZT-06] a').click()
    assert '临时独立证未登记' in L('.dockFact').inner_text()
    hit('back')
    L('[data-trip=mode]').first.click()
    d.fill(registered=BATCH,scope='上海青',no='ZZ-NEW',ref='H-20',effective='2026-12-16')
    L('[data-trip=pick]').click()
    L('[data-eta]').fill('2026-12-15')
    L('[data-trip=dock]').click()
    hit('create','整数',total='0',actor='P1',confirm=True)
    hit('create',total='23')
    assert '没有到货行' in L('.dockLeft').inner_text()
    hit('add','最多 23',id='REC-A',qty='24',actor='P1',ref='收货 C1')
    hit('totalForm')
    hit('total',total='24',actor='P1',ref='计划 C2',confirm=True)
    assert d.field('id').input_value()=='REC-A' and d.field('qty').input_value()=='24'
    hit('add')
    hit('totalForm')
    hit('total','已分配 24',total='20',actor='P1',ref='计划 C3',confirm=True)
    hit('cancel')
    assert '待补实到' in L('.dockRight').inner_text()
    hit('new')
    hit('add','行号重复',id='rec-a',qty='1',actor='P1',ref='收货 C1')
    hit('cancel')
    hit('editForm')
    hit('edit',arrived='2026-12-15',actor='P1',ref='补签收 C1')
    hit('sign',route='转待验',actor='Q1',ref='单独核验 JC1',confirm=True)
    assert d.state()['docks'][0]['lines'][0]['order']['actor']=='Q1'
    d.click('dismiss')
    assert '待仓库回执' in d.hand('REC-A',True)
    p.reload()
    assert '1 批待办' in L('[data-act=dock]').inner_text()
    d.click('dock')
    assert 'Q1' in L('.dockOrder').inner_text()
    hit('ack',scan='REC-A',qty='24',zone='待验区',actor='W1',ref='D-7',confirm=True)
    txt('REC-A','待验区','有效回执 24',TICKET,'D-7')
    p.reload()
    d.click('dock')
    assert '有效回执 24' in L('.dockMeasure').inner_text()
    assert 'D-7' in L('.dockOrder').inner_text()
    shoot('台账回执')
    hit('plan')
    d.fill(registered=BATCH,scope='仅限新商品',no='ZZ-NEW2',ref='H-21',effective='2026-12-15')
    L('[data-trip=pick]').click()
    L('[data-eta]').fill('2026-12-15')
    L('[data-trip=dock]').click()
    assert '打开旧单' in L('#dialog').inner_text()
    hit('refresh',actor='Q2',ref='换证 H-21',confirm=True)
    assert len(d.state()['docks'])==1
    assert '已回执待复点' in L('.dockRight').inner_text()
    txt('更新核对依据','H-21','H-20','暂停执行','待复点或撤回 24')
    p.reload()
    d.click('dock')
    assert '已回执待复点' in L('.dockRight').inner_text()
    # Simulate another editor saving a different copy. Never overwrite that copy.
    external=d.state()
    external['warn']+=1
    p.evaluate('([k,v])=>localStorage.setItem(k,JSON.stringify(v))',[KEY,external])
    hit('recall','另一页修改',actor='W1',ref='RF-02',confirm=True)
    assert d.state()==external
    p.reload()
    d.click('dock')
    hit('recall',actor='W1',ref='RF-02',confirm=True)
    assert d.state()['docks'][0]['log'][-1]['action']=='仓库复点撤回'
    d.click('dismiss')
    assert '待品控签认' in d.hand('REC-A')
    # A long synthetic identifier must not displace the controls on narrow screens.
    d.click('dock')
    hit('editForm')
    hit('edit',id='R-'+'A'*38,actor='P1',ref='模拟补录'+'X'*108)
    L('.dockFact summary').click()
    L('.dockLog summary').click()
    d.fits()
    p.reload()
    d.click('dock')
    assert 'R-'+'A'*38 in L('.dockRow').inner_text()
    print('PASS',width,'offline split, correction, reset, actual docket, reload, TXT, handoff, update, conflict')


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(dir=ROOT) as tmp:
        for k in ('TMPDIR','TMP','TEMP'):
            os.environ[k]=tmp
        with sync_playwright() as pw:
            browser=pw.chromium.launch(args=['--disable-gpu','--disable-software-rasterizer'])
            try:
                print('Chromium',browser.version)
                for width,height in [(1440,960),(390,844),(320,844)]:
                    d=Demo(browser,width,tmp)
                    try:
                        scenario(d,width,height)
                    finally:
                        d.finish()
            finally:
                browser.close()


if __name__=='__main__':
    main()
