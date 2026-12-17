"""Offline cross-ledger acceptance. Uses empty Chromium contexts, never the operator's profile."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '验收' / '跨台账'
OUT.mkdir(exist_ok=True, parents=True)


def run(browser, width):
    ctx = browser.new_context(viewport={'width': width, 'height': 844 if width < 600 else 960},
                              offline=True, is_mobile=width < 600, has_touch=width < 600,
                              accept_downloads=True)
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    p.set_default_timeout(5000)
    p.goto((ROOT / 'index.html').as_uri())
    loc = p.locator

    def act(a, val=None):
        loc('[data-act="'+a+'"]'+('' if val is None else '[data-val="'+val+'"]')+':visible').last.click()

    def field(key):
        return loc('#dialog [name="'+key+'"]')

    def ok():
        loc('#dialog .modal-foot .primary').click()

    def submit(note):
        field('note').fill(note)
        field('confirm').check()
        ok()
        assert not loc('#dialog .error').is_visible(), loc('#dialog .error').inner_text()

    def db():
        return p.evaluate('JSON.parse(localStorage.getItem(Community.KEY))')

    def check(text):
        assert text in loc('#cross-result').inner_text(),loc('#cross-result').inner_text()
        overflow = p.evaluate("""()=>[...document.querySelectorAll(
        'html,#dialog[open] form,#dialog[open] .modal-content,.cross-fields,.cross-banner'
        )].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth])""")
        assert not overflow,overflow

    def shot(name):
        if width in (390, 1440):
            p.screenshot(path=str(OUT / f'{width}-{name}.png'))

    def hand(id, text, jump=False):
        p.keyboard.press('Alt+j')
        loc('yl-handoff select').select_option(label='第18行 · 跨台账')
        loc('yl-handoff input').fill(id)
        box = loc('yl-handoff #list')
        assert box.locator('section').count()==int(bool(text)), box.inner_text()
        assert text in box.inner_text(), box.inner_text()
        if jump:
            with p.expect_download() as download:
                loc('yl-handoff #save').click()
            txt = download.value.path().read_text(encoding='utf-8-sig')
            assert all(v in txt for v in (id,'XC-0003',text,'20:07'))
            if width==1440:
                (OUT / '待签收交接单.txt').write_text(txt,encoding='utf-8')
            shot('交接')
            box.locator('button').click()
        else:
            loc('yl-handoff #close').click()

    act('page','2')
    act('order','YL-018')
    assert '跨台账未匹配' in loc('#dialog').inner_text()
    act('close')
    act('cross-list')
    act('import')
    loc('#file').set_input_files(ROOT / '演练样例' / '06_跨台账复查.csv')
    loc('#preview b').first.wait_for()
    ok()
    original = db()
    assert len(original['orders'])==22 and '4 待核对' in loc('.cross-banner').inner_text()
    start = ROOT / '演练样例' / '07_跨台账待核.json'
    if not start.exists():
        act('manage')
        with p.expect_download() as d:
            act('backup')
        payload = d.value.path().read_bytes()
        assert json.loads(payload)==original
        with start.open('xb') as out:
            out.write(payload)
        act('close')
    assert json.loads(start.read_bytes())==original
    act('cross-list')
    act('cross','FK-01')
    check('缺原始发现时间')
    loc('#cross-patrol summary').click()
    field('subject').select_option('同一部位')
    field('foundTime').fill('19:40')
    assert loc('#cross-patrol details').get_attribute('open') is not None
    loc('#cross-patrol summary').click()
    check('同一事件多报')
    check('早 15 分钟')
    check('55 分钟')
    shot('补录')
    field('confirm').check()
    field('foundTime').fill('20:15')
    check('整改后复发')
    check('后 8 分钟')
    assert not field('confirm').is_checked()
    field('foundTime').fill('20:36')
    check('不能晚于受理')
    assert loc('#dialog .modal-foot .primary').is_disabled() and db()==original
    field('foundTime').fill('20:07')
    check('同一分钟')
    field('foundTime').fill('19:40')
    submit('凭条 A 与一楼旧家具照片相符，补录 55 分钟')
    assert '待签收' in loc('#modal-title').inner_text()
    act('close')
    act('cross-list')
    act('cross','FK-02')
    field('subject').select_option('同一部位')
    field('foundTime').fill('20:15')
    check('整改后复发')
    shot('复发')
    submit('凭条 B 同处新增座椅，复查通过后 8 分钟发现')
    act('close')
    p.reload()
    hand('FK-02','新增座椅',True)
    assert '复查岗' in loc('#modal-title').inner_text()
    submit('复查岗接手，单独到场核实座椅')
    assert '已签收' in loc('#modal-title').inner_text()
    act('close')
    hand('FK-02','')
    act('cross-list')
    act('cross','FK-03')
    check('缺原始发现时间')
    submit('回查原始登记凭条')
    act('close')
    hand('FK-03','原时缺失')
    act('cross-list')
    act('cross','FK-04')
    field('foundTime').fill('09:05')
    field('subject').select_option('不同部位')
    check('独立事件')
    submit('同楼不同层，三楼拐角另查')
    act('close')
    act('order','FK-02')
    act('cross','FK-02')
    act('cross-undo')
    submit('重看照片，座椅编号待查，撤销复发关联')
    assert '工单分析岗撤销' in loc('#dialog .timeline').inner_text()
    act('close')
    hand('FK-02','待核对')
    current = db()
    assert current['cases']==original['cases'] and current['orders']==original['orders']
    assert [r['action'] for r in current['crossReviews']]==['交接','交接','签收','交接','交接','撤销']
    act('manage')
    with p.expect_download() as d:
        act('backup')
    result = d.value.path().read_bytes()
    assert json.loads(result)==current
    if width==1440:
        (OUT / '撤销后副本.json').write_bytes(result)
    act('open-copy')
    loc('#archive').set_input_files({'name':'重新核验.json','mimeType':'application/json','buffer':result})
    loc('#snapshot dl').wait_for()
    field('confirm').check()
    ok()
    p.reload()
    assert '交班副本' in loc('#warning').inner_text()
    act('page','2')
    act('cross-list')
    act('cross','FK-03')
    check('缺原始发现时间')
    field('foundTime').fill('08:45')
    field('subject').select_option('同一部位')
    check('整改后复发')
    submit('演练补得原始登记 08:45，重新核对')
    assert db()==current
    assert '待签收' in loc('#modal-title').inner_text()
    # 在独立标签页副本构造同址第二轮。随后全部通过页面选单、确认。
    p.evaluate("""() => {
      const C=Community, key=C.KEY+':handover', d=JSON.parse(sessionStorage.getItem(key));
      const x=C.report(d,{area:'永和苑',spot:'6号楼二单元',type:'楼道堆物',text:'第二轮楼道堆物',
        source:'现场上报',at:C.fmt(d.now)});
      d.now++;
      C.change(d,x.id,{action:'指派',team:'楼宇组',note:'二轮',due:C.fmt(d.now+60)});
      d.now+=12; C.change(d,x.id,{action:'提交整改',note:'已清走'});
      d.now+=6; C.change(d,x.id,{action:'复查归档',note:'现场确认',confirm:true});
      d.now+=5;
      C.ingest(d,C.csv([C.columns,['Z2',C.fmt(d.now),'永和苑6号楼二单元','楼道堆物','待派单',
        C.fmt(d.now),'第二轮整改前 10:36 发现']]),'多轮模拟.csv');
      sessionStorage.setItem(key, JSON.stringify(d));
    }""")
    p.reload()
    act('page','2')
    act('cross-list')
    act('cross','Z2')
    field('patrol').select_option('XC-0003')
    field('foundTime').fill('10:36')
    field('subject').select_option('同一部位')
    check('请改选 XC-0013')
    assert loc('#dialog .modal-foot .primary').is_disabled()
    shot('错轮拦截')
    field('patrol').select_option('XC-0013')
    check('待补证')
    field('subject').select_option('同一部位')
    check('同一事件多报')
    submit('改为同一轮上报，回查清运回执')
    assert p.evaluate("CommunityArchive.decode(sessionStorage.getItem(Community.KEY+':handover')).crossReviews.at(-1).patrol")=='XC-0013'
    assert db()==current
    act('close')
    act('manage')
    act('exit-copy')
    field('confirm').check()
    ok()
    act('manage')
    act('open-copy')
    loc('#archive').set_input_files(start)
    loc('#snapshot dl').wait_for()
    assert '未签收 4 单' in loc('#snapshot').inner_text()
    field('confirm').check()
    ok()
    act('page','2')
    assert '4 待核对' in loc('.cross-banner').inner_text()
    shot('入口')
    act('cross-list')
    act('cross','FK-01')
    check('缺原始发现时间')
    assert db()==current
    assert not errors,errors
    print(f'OK {width} file:// offline · delayed / recurrence / hold / distinct / sign / undo / reload copy')
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        print('Chromium',browser.version)
        for w in [1440,390,320]:
            run(browser,w)
        browser.close()
