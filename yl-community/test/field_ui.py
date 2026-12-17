"""Offline visual acceptance. python -X utf8 test/field_ui.py [--capture]"""
import argparse
import csv
import io
import json
from time import perf_counter
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'index.html').as_uri()
OUT = ROOT / '验收'
SIZES = ((1440, 960), (390, 844))
FIXTURE = ROOT/'演练样例'/'05_临界整改.json'

def advance_in_place(p, press, id, initial, due, capture, reduced, prefix):
    """Capture a real click and its rendered frames. The browser clock is not patched."""
    tick=p.locator('#ticket-tick')
    note=p.locator('#dialog [name=note]')
    area=p.locator('#dialog .modal-content')
    saved=note.input_value()
    position=area.evaluate('e=>e.scrollTop')
    p.evaluate("""()=>{
      const form=document.querySelector('#dialog form');
      window.testCaseForm=form;
      window.reading=[];
      function sample(t) {
        const live=form.querySelector('.ticket-clock');
        if (!form.isConnected) return;
        reading.push([t,live.dataset.phase,live.querySelector('strong').innerText,
          live.querySelector('#case-now').innerText,form.querySelector('.modal-content').scrollTop,
          +form.querySelector('[data-step-duration]').textContent]);
        if (reading.length<190 && t-reading[0][0]<1600) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }""")
    frames=[]
    folder=OUT/'动效'/prefix
    clip=p.locator('#dialog').bounding_box()
    clip['height']=min(clip['height'],610)
    def frame():
        if capture and not reduced:
            folder.mkdir(parents=True,exist_ok=True)
            name=f'{len(frames):02d}.png'
            p.screenshot(path=str(folder/name),clip=clip)
            frames.append({'name':name,'ms':round((perf_counter()-began)*1000) if frames else 0})
    frame()
    began=perf_counter()
    press(tick)
    if capture and not reduced:
        while tick.get_attribute('aria-disabled')=='true' and len(frames)<45:
            frame()
    p.wait_for_function("!document.querySelector('#ticket-tick').hasAttribute('aria-disabled')")
    frame()
    if frames:
        print('captured',prefix,len(frames))
    samples=p.evaluate('reading')
    assert p.evaluate("testCaseForm===document.querySelector('#dialog form')")
    assert id in p.locator('#modal-title').inner_text()
    assert note.input_value()==saved
    assert abs(area.evaluate('el=>el.scrollTop')-position)<2,(position,samples[-1])
    assert p.evaluate("JSON.parse(localStorage.getItem(Community.KEY)).now")==initial+15
    assert p.locator('.deadline-now').inner_text()==f'逾期 {initial+15-due} 分钟'
    if not reduced:
        assert any(a[1]=='open' for a in samples) and any(a[1]=='late' for a in samples)
        assert all(a[3]==p.evaluate('t=>Community.fmt(t).slice(-5)', initial+a[5]) for a in
                   {a[5]:a for a in samples}.values())
        assert all(abs(a[4]-position)<2 for a in samples)
    else:
        assert all(a[5] in (0,15) for a in samples)
    print('phases',sorted(set(r[1] for r in samples)),'scroll',position,'retained')
    return frames


def exercise(browser, width, height, before=False, capture=False, reduced=False, make_sample=False):
    mobile = width < 600
    ctx = browser.new_context(viewport={'width':width,'height':height}, has_touch=mobile,
        is_mobile=mobile, offline=True, accept_downloads=True, locale='zh-CN',
        reduced_motion='reduce' if reduced else 'no-preference')
    p=ctx.new_page()
    errors=[]
    p.on('pageerror', lambda e:errors.append(str(e)))
    p.on('request', lambda r:errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    p.set_default_timeout(6500)
    p.goto(URL)
    L=p.locator
    if before and L('#time-list').count():
        raise RuntimeError('改前截图仅允许在旧版程序采集，当前版本请使用 --capture')
    folder=OUT/('改前' if before else '改后')
    prefix='手机' if mobile else '桌面'
    frames=[]

    def shot(name):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), name
        if capture and not reduced:
            folder.mkdir(parents=True,exist_ok=True)
            target=folder/f'{prefix}-{name}.png'
            if before and target.exists():
                return
            p.screenshot(path=str(target),animations='disabled')

    def press(el):
        el.tap() if mobile else el.click()

    def act(k,v=None):
        press(L(f'[data-act="{k}"]'+('' if v is None else f'[data-val="{v}"]')+':visible').last)

    def field(k):
        return L(f'#dialog [name="{k}"]')

    def submit():
        press(L('#dialog .modal-foot .primary'))

    def data():
        return p.evaluate('JSON.parse(localStorage.getItem(Community.KEY))')

    def stamp(minute):
        return p.evaluate('v=>Community.fmt(v)',minute)

    def read_csv(action):
        with p.expect_download() as wait:
            act(action)
        return list(csv.DictReader(io.StringIO(wait.value.path().read_text(encoding='utf-8-sig'))))

    facts=p.evaluate("""()=>{
      const C=Community,d=JSON.parse(localStorage.getItem(C.KEY));
      const late=d.shifts.find(x=>C.shiftInfo(x,d.now).outstanding.some(i=>i.key==='迟报'));
      return {now:d.now, late:late.id, stats:C.stats(d.cases,d.now),
        deadlines:d.cases.filter(x=>x.state==='整改中').map(x=>x.due-d.now)};
    }""")
    initial=facts['now']
    print(prefix, 'seed',stamp(initial),facts['deadlines'],facts['stats'])
    shot('01-首页')
    act('report')
    field('area').select_option('锦溪苑')
    spot='9号楼东侧楼梯'
    field('spot').fill(spot)
    field('text').fill('一层转角堆放纸箱，通道变窄')
    field('reporter').select_option('巡查员 A')
    shot('02-上报')
    submit()
    id=data()['cases'][0]['id']
    act('case',id)
    due=initial+5
    field('due').fill(stamp(due).replace(' ','T'))
    field('note').fill('移走转角纸箱，清理后确认楼梯通道畅通。')
    if not before:
        field('actor').select_option('派单员 A')
        field('recipient').select_option('组员 A')
    submit()
    assert data()['cases'][0]['due']==due
    if make_sample:
        act('manage')
        with p.expect_download() as download:
            act('backup')
        raw=download.value.path().read_bytes()
        assert json.loads(raw)==data()
        with FIXTURE.open('xb') as out:
            out.write(raw)
        act('close')
    L('.search input').fill(id)
    assert L('#count').inner_text()=='1'
    act('case',id)
    if not before:
        field('actor').select_option('组员 B')
        field('recipient').select_option('复查员 A')
    field('note').fill('已移走入口和转角处纸箱，通道已清理。')
    shot('03-临界工单')
    if before:
        act('close')
        act('clock')
        field('step').select_option('15')
        submit()
        assert data()['now']==initial+15
        print('clock reset',L('.search input').input_value(),L('#count').inner_text())
        act('case',id)
        print('reopen feedback',repr(field('note').input_value()))
        field('note').fill('已移走入口和转角处纸箱，通道已清理。')
    else:
        frames=advance_in_place(p,press,id,initial,due,capture,reduced,prefix)
    shot('04-跨期')
    submit()
    assert data()['cases'][0]['state']=='待复查'
    act('case',id)
    if not before:
        assert '组员 B' in L('#dialog .last-record').inner_text()
        assert '复查员 A' in L('#dialog .owner-line').inner_text()
        assert not L('#ticket-tick').count()
    shot('05-待复查')
    field('action').select_option('复查归档')
    if not before:
        field('actor').select_option('复查员 A')
    field('note').fill('复查一层转角和入口，现场通道已畅通。')
    field('confirm').check()
    submit()
    assert data()['cases'][0]['state']=='已归档'
    act('case',id)
    if not before:
        assert '复查员 A' in L('#dialog .owner-line').inner_text()
        assert '反馈逾期' in L('#dialog .case-history').inner_text()
    shot('06-归档')
    act('close')
    act('page','2')
    act('stuck')
    flows=p.evaluate('Community.analyze(JSON.parse(localStorage.getItem(Community.KEY))).flow')
    flow=max(flows,key=lambda f:len(f['stuck']))
    L('.filters select[data-filter=state]').select_option(flow['node'])
    old=read_csv('orders-export')
    print('scope before',flow['node'],[r['工单号'] for r in old])
    act('page','1')
    act('alarm')
    shot('07-迟报')
    act('verify',facts['late'])
    shot('08-人工核实')
    act('close')
    act('page','2')
    again=read_csv('orders-export')
    print('scope on return',L('.filters select[data-filter=state]').input_value(),len(again))
    if not before:
        assert old==again
        assert L('.filters select[data-filter=state]').input_value()==flow['node']
        assert [r['工单号'] for r in old]==flow['stuck']
        assert [r.split()[0] for r in L('tr[data-act=order] td:first-child b').all_inner_texts()]==flow['stuck'][:8]
        if capture and not reduced:
            L('#toast.show').wait_for(state='hidden')
    else:
        act('stuck')
        L('.filters select[data-filter=state]').select_option(flow['node'])
    L('#ledger').evaluate("el=>el.scrollIntoView({block:'start'})")
    shot('09-积压')
    act('order',old[0]['工单号'])
    shot('10-原行')
    act('close')
    if not before and FIXTURE.is_file():
        local=data()
        act('manage')
        act('open-copy')
        L('#archive').set_input_files(FIXTURE)
        L('#snapshot dl').wait_for()
        field('confirm').check()
        submit()
        p.reload()
        assert '交班副本' in L('#warning').inner_text()
        copy=json.loads(FIXTURE.read_text(encoding='utf-8-sig'))
        critical=next(x for x in copy['cases'] if x['state']=='整改中' and 0<x['due']-copy['now']<15)
        act('track',critical['id'])
        assert critical['id'] in L('#modal-title').inner_text()
        field('note').fill('已移走入口纸箱')
        press(L('.step-log summary'))
        press(L('#ticket-tick'))
        late=copy['now']+15-critical['due']
        p.wait_for_function("v=>document.querySelector('.deadline-now').textContent==='逾期 '+v+' 分钟'",arg=late)
        assert data()==local
        assert p.evaluate("JSON.parse(sessionStorage.getItem(Community.KEY+':handover')).now")==copy['now']+15
        assert field('note').input_value()=='已移走入口纸箱' and L('.step-log[open]').count()==1
        field('actor').select_option('组员 B')
        field('recipient').select_option('复查员 A')
        submit()
        act('follow',critical['id'])
        field('action').select_option('退回整改')
        field('actor').select_option('复查员 A')
        field('note').fill('转角仍有一箱')
        second=copy['now']+30-int(reduced)
        field('due').fill(stamp(second).replace(' ','T'))
        submit()
        act('follow',critical['id'])
        press(L('.previous-round summary'))
        assert '已移走入口纸箱' in L('.previous-round').inner_text()
        assert '转角仍有一箱' in L('.last-record').inner_text()
        press(L('#ticket-tick'))
        p.wait_for_function("!document.querySelector('#ticket-tick').hasAttribute('aria-disabled')")
        expected='逾期 1 分钟' if reduced else '刚到期'
        assert L('.deadline-now').inner_text()==expected
        assert L('.previous-round[open]').count()==1
        field('note').fill('入口和转角均已清理')
        submit()
        act('follow',critical['id'])
        field('action').select_option('复查归档')
        field('actor').select_option('复查员 A')
        field('note').fill('已查看入口与转角，现场通道畅通')
        field('confirm').check()
        submit()
        p.reload()
        act('case',critical['id'])
        assert '已归档' in L('.ticket-dock').inner_text()
        assert not L('#ticket-tick').count()
        close_history=L('.case-history').inner_text()
        assert close_history.count('反馈逾期')==1+int(reduced)
        assert '复查员 A' in close_history and '已查看入口与转角' in close_history
        act('close')
        p.keyboard.press('Alt+j')
        L('yl-handoff input').fill(critical['id'])
        assert L('yl-handoff #list section').count()==0
        press(L('yl-handoff #close'))
        assert data()==local
        print('sample 05',stamp(second),expected,'archived, original data unchanged')
    assert not errors, errors
    print('PASS',prefix,id,stamp(due),reduced)
    ctx.close()
    return prefix,frames


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--before',action='store_true')
    parser.add_argument('--capture',action='store_true')
    parser.add_argument('--make-sample',action='store_true',help='只在演练样例 05 尚不存在时创建')
    args=parser.parse_args()
    if args.make_sample and (FIXTURE.exists() or args.before):
        parser.error('只允许用当前版本新建样例 05，不覆盖已有文件')
    captured={}
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        print('Chromium',browser.version)
        for i,size in enumerate(SIZES):
            label,frames=exercise(browser,*size,before=args.before,capture=args.capture,
                make_sample=args.make_sample and i==0)
            if frames:
                captured[label]=frames
            if not args.before:
                exercise(browser,*size,reduced=True)
        browser.close()
    if captured:
        (OUT/'动效'/'帧序.js').write_text('window.patrolFrames='+json.dumps(captured,ensure_ascii=False,indent=2)+';\n',encoding='utf-8')
