"""签收后的责任与回告。无网络，空白浏览器上下文串行运行。"""
import csv, io, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '验收' / '第二轮'
OUT.mkdir(parents=True, exist_ok=True)
sample = ROOT / '演练样例' / '08_签收待追办.json'
before = '--before' in sys.argv

def run(ctx, width):
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    p.set_default_timeout(4500)
    p.goto((ROOT/'index.html').as_uri())
    if before and p.evaluate("typeof CommunityReply!=='undefined'"):
        raise RuntimeError('仅可对改前程序采集基线，禁止覆盖已有改前实证')
    L = p.locator
    def click(el):
        el.tap() if width < 600 else el.click()
    def act(name, value=None):
        click(L(f'[data-act="{name}"]'+('' if value is None else f'[data-val="{value}"]')+':visible').last)
    def f(key):
        return L(f'#dialog [name="{key}"]')
    def ok(note=None, confirm=False):
        if note is not None: f('note').fill(note)
        if confirm: f('confirm').check()
        click(L('#dialog .modal-foot .primary'))
        assert not L('#dialog .error').is_visible(), L('#dialog .error').inner_text()
    def db():
        return p.evaluate("JSON.parse(sessionStorage.getItem(Community.KEY+':handover'))")
    def state(expected):
        assert expected in L('.reply-state').inner_text(),L('#dialog').inner_text()
    def load(data):
        act('manage')
        act('open-copy')
        L('#archive').set_input_files(data)
        L('#snapshot dl').wait_for()
        ok(confirm=True)
    def save():
        act('manage')
        with p.expect_download() as result:
            act('backup')
        payload = result.value.path().read_bytes()
        assert json.loads(payload)==db()
        act('close')
        return payload
    def shot(name):
        p.wait_for_timeout(400)
        overflow=p.evaluate("""()=>[...document.querySelectorAll('html,#dialog[open] form,#dialog[open] .modal-content,.reply-board,.reply-path')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth])""")
        assert not overflow, overflow
        if width in (1440,390):
            p.screenshot(path=OUT/f'{width}-{name}.png')
    pristine=p.evaluate("localStorage.getItem(Community.KEY)")
    if before:
        load(ROOT/'演练样例'/'07_跨台账待核.json')
        act('page','2')
        for suffix,when,part,note in [('01','19:40','同一部位','凭条 A · 一楼旧家具与原单相符'),
                                      ('02','20:15','同一部位','凭条 B · 原处新增座椅'),
                                      ('03','','未核实','等原始凭条，未确认时间'),
                                      ('04','09:05','不同部位','凭条 D · 三楼拐角纸箱另查')]:
            act('cross-list')
            act('cross','FK-'+suffix)
            f('subject').select_option(part)
            f('foundTime').fill(when)
            ok(note, True)
            if when:
                ok('已接手，核查'+note.split(' · ')[-1], True)
            act('close')
        act('page','0')
        act('report')
        f('area').select_option('永和苑')
        f('spot').fill('6号楼二单元')
        f('text').fill('一楼旧家具清走后又堆放座椅，凭条 B')
        f('reporter').select_option('巡查员 B')
        ok()
        assert '核对同址上报' in L('#modal-title').inner_text()
        ok()
        xid=db()['cases'][0]['id']
        act('case',xid)
        f('actor').select_option('派单员 A')
        f('recipient').select_option('组员 A')
        ok('清理一楼新堆的座椅')
        act('case',xid)
        f('actor').select_option('组员 A')
        f('recipient').select_option('复查员 A')
        ok('已移走一楼座椅，请复查')
        data=save()
        if not sample.exists():
            with sample.open('xb') as out: out.write(data)
    else:
        act('page','2')
        act('reply-list')
        assert '暂无已签收' in L('#dialog').inner_text()
        act('close')
        load(sample)
    assert db()==json.loads(sample.read_bytes())
    act('page','2')
    if '--transfer' in sys.argv:
        act('reply','FK-04')
        act('reply-create','FK-04')
        ok('三楼拐角纸箱。凭条 D 记录的物品在楼梯转角，旁边还有散落包装。与一楼凭条 B 的座椅属于不同部位。请沿三楼通道检查转角和楼梯下方，分别记录清理情况，并在复查时核实通道是否恢复畅通。',True)
        state('待指派')
        act('reply-case','FK-04')
        f('due').fill('2026-12-15T10:35')
        f('recipient').select_option('组员 B')
        ok('三楼通道清理')
        state('组员 B')
        state('剩余 5 分钟')
        act('reply-case','FK-04')
        f('note').fill('三楼转角已清理')
        click(L('#ticket-tick'))
        p.wait_for_timeout(1150)
        print(width,db()['now'],L('#clock').inner_text(),L('#case-now').inner_text(),L('.deadline-now').inner_text())
        assert '10:45' in L('#case-now').inner_text() and '逾期 10 分钟' in L('.deadline-now').inner_text()
        assert f('note').input_value()=='三楼转角已清理'
        assert '逾期 10 分钟' in L('.reply-board [data-val=FK-04]').inner_text()
        shot('转建跨期')
        ok()
        state('待复查')
        act('reply-case','FK-04')
        f('action').select_option('退回整改')
        ok('楼梯下另有一箱')
        state('整改中')
        act('reply-case','FK-04')
        ok('楼梯下已清理')
        state('待复查')
        act('reply-case','FK-04')
        f('action').select_option('复查归档')
        ok('转角和楼梯下已清空',True)
        state('待回告')
        f('result').select_option('确认收到')
        ok('模拟已收到处理结果，现场意见待听取',True)
        state('已收到')
        shot('转建复查')
        act('close')
        data=save()
        assert p.evaluate('v=>CommunityArchive.decode(v)',data.decode())==db()
        assert pristine==p.evaluate("localStorage.getItem(Community.KEY)") and not errors, errors
        print(width,'transfer PASS')
        return
    shot('改前分析' if before else '改后分析')
    act('cross-list')
    act('cross','FK-02')
    assert '已签收' in L('#modal-title').inner_text()
    if before:
        shot('改前签收')
        print(width, L('#dialog button:visible').all_inner_texts())
        act('close')
        p.keyboard.press('Alt+j')
        L('yl-handoff select').select_option(label='第18行 · 跨台账')
        print(width,L('yl-handoff #list').inner_text()[:120])
        assert L('yl-handoff #list section').count()==1
        assert 'FK-03' in L('yl-handoff #list').inner_text()
        shot('改前交接')
    else:
        def hand(key, total, jump=False):
            p.keyboard.press('Alt+j')
            L('yl-handoff input').fill(key)
            sections=L('yl-handoff #list section')
            passed=[s for s in sections.all() if '第18行 · 签收追办' in s.inner_text() or '第16行 · 巡查' in s.inner_text()]
            assert len(passed)==total,L('yl-handoff #list').inner_text()
            if jump: click(passed[0].locator('button'))
            else: click(L('yl-handoff #close'))
        def result(value, note):
            f('result').select_option(value)
            ok(note, True)
        act('reply','FK-02')
        assert L('[name=patrol][value=XC-0003]').is_disabled()
        assert '发现前归档' in L('.reply-options').inner_text()
        assert 'FK-04' in L('.reply-conflict').inner_text()
        shot('凭据对照')
        x=L('[name=patrol][value=XC-0013]')
        x.check()
        click(L('.reply-origin summary'))
        assert '第 3 行' in L('.reply-origin').inner_text()
        click(L('.reply-origin summary'))
        assert x.is_checked()
        # 只勾选巡查但缺依据，浏览器校验失败，记录不变
        click(L('#dialog .modal-foot .primary'))
        assert 'replyLog' not in db()
        ok('凭条 B 一楼座椅，核对该轮记录',True)
        state('待复查')
        assert not f('result').count()
        act('close')
        hand('FK-02',1)
        act('reply','FK-04')
        assert '已由 FK-02 选用' in L('.reply-options').inner_text()
        assert f('patrol').count()==2
        act('close')
        act('reply','FK-02')
        act('reply-case','FK-02')
        f('action').select_option('复查归档')
        f('actor').select_option('复查员 A')
        ok('一楼已清空，座椅移走，通道畅通',True)
        state('待回告')
        assert '复查员 A' in L('.reply-proof').inner_text()
        shot('归档待回告')
        f('result').select_option('未接通')
        f('minutes').select_option('30')
        assert '11:00' in L('#reply-due').inner_text()
        f('minutes').select_option('15')
        assert '10:45' in L('#reply-due').inner_text()
        ok('回告一楼处理结果，模拟未接通',True)
        state('待重试')
        assert f('result').locator('option[value=未接通]').count()==0
        shot('等待重试')
        original_time=db()['now']
        f('note').fill('核对模拟通话草稿')
        timer=L('.reply-clock button')
        timer.focus()
        # 首次写入故障必须保留表单和演示时间，再试仅推进一次
        p.evaluate("""()=>{window.originalSet=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){if(k.endsWith(':handover')) throw Error('模拟空间不足');
            return window.originalSet.call(this,k,v)}}""")
        p.keyboard.press('Enter')
        assert '存储空间' in L('#dialog .error').inner_text() and db()['now']==original_time
        p.evaluate("()=>{Storage.prototype.setItem=window.originalSet}")
        p.wait_for_timeout(440)
        if width>=600: p.keyboard.press('Enter')
        else: click(timer)
        assert f('note').input_value()=='核对模拟通话草稿' and db()['now']==original_time+15
        state('到时重试')
        assert not timer.is_visible()
        assert f('result').locator('option[value=未接通]').count()==1
        act('close')
        p.reload()
        assert '1 单到时重试' in L('.reply-strip').inner_text()
        hand('FK-02',1,True)
        state('到时重试')
        shot('到时重试')
        result('确认收到','已模拟回告座椅移走，对方复述处理结果')
        state('已收到')
        if width==320:
            assert p.evaluate("!document.querySelector('.reply-dialog').getAnimations({subtree:true}).some(a=>a.animationName?.startsWith('reply-'))")
        else:
            rect=L('.reply-path').bounding_box()
            rect['height']+=48
            for frame in range(3):
                p.screenshot(path=OUT/f'{width}-回执动效{frame}.png',clip=rect)
                p.wait_for_timeout(195)
        shot('已收到')
        act('close')
        hand('FK-02',0)
        p.keyboard.press('Escape')
        act('reply-list')
        act('reply-list','已收到')
        act('reply','FK-02')
        act('reply-undo','FK-02')
        ok('误记为确认，回查本次凭条',True)
        state('到时重试')
        result('确认收到','复核模拟登记，已收到一楼处理结果')
        state('已收到')
        act('reply-list')
        with p.expect_download() as download:
            act('reply-export')
        payload=download.value.path().read_bytes()
        lines=list(csv.DictReader(io.StringIO(payload.decode('utf-8-sig'))))
        assert len(lines)==3
        item=next(v for v in lines if v['工单号']=='FK-02')
        assert item['状态']=='已收到' and '撤回回执' in item['本轮操作与更正（模拟）']
        assert item['选定巡查']=='XC-0013' and item['原行']=='3'
        if width==1440: (OUT/'追办导出.csv').write_bytes(payload)
        act('reply','FK-04')
        act('reply-create','FK-04')
        ok('凭条 D 三楼转角纸箱，请独立清理',True)
        state('待指派')
        act('reply-release','FK-04')
        ok('核对是否选错纸箱部位，巡查单独立保留',True)
        state('待选单')
        assert db()['cases'][0]['id']=='XC-0014'
        act('close')
        act('reply-list')
        act('reply','FK-01')
        L('[name=patrol][value=XC-0003]').check()
        ok('凭条 A 对应一楼旧家具',True)
        state('待回告')
        act('close')
        saved=save()
        original=json.loads(sample.read_bytes())
        assert db()['orders']==original['orders'] and db()['crossReviews']==original['crossReviews']
        if width==1440: (OUT/'回告更正后.json').write_bytes(saved)
        act('manage')
        act('exit-copy')
        ok(confirm=True)
        act('manage')
        act('open-copy')
        wrong=json.loads(saved)
        wrong['replyLog'][0]['patrol']='XC-0003'
        L('#archive').set_input_files({'name':'依据冲突.json','mimeType':'application/json','buffer':json.dumps(wrong).encode()})
        L('#dialog .error').wait_for()
        assert '追办' in L('#dialog .error').inner_text()
        assert not db()
        L('#archive').set_input_files({'name':'更正.json','mimeType':'application/json','buffer':saved})
        L('#snapshot dl').wait_for()
        ok(confirm=True)
        p.reload()
        assert db()==json.loads(saved)
        act('page','2')
        shot('交班恢复')
        act('reply-list')
        act('reply','FK-02')
        state('已收到')
        act('close')
        act('manage')
        act('exit-copy')
        ok(confirm=True)
        load(sample)
        assert db()==original
        # 30 分钟与 15 分钟的反例，以及同一按钮连续触发
        act('reply-list')
        act('reply','FK-01')
        L('[name=patrol][value=XC-0003]').check()
        ok('原一楼家具',True)
        f('result').select_option('未接通')
        f('minutes').select_option('30')
        ok('模拟忙线',True)
        timer.evaluate('b=>{b.click();b.click()}')
        state('待重试')
        assert db()['now']==original_time+15 and '距重试 15 分钟' in L('.reply-clock').inner_text()
        act('close')
        act('clock')
        f('step').select_option('15')
        ok()
        hand('FK-01',1,True)
        state('到时重试')
        act('close')
        act('manage')
        act('exit-copy')
        ok(confirm=True)
        # 只在新建测试上下文演练重置
        assert pristine==p.evaluate("localStorage.getItem(Community.KEY)")
        p.evaluate("d=>localStorage.setItem(Community.KEY,JSON.stringify(d))",json.loads(saved))
        p.reload()
        act('manage')
        act('reset')
        ok(confirm=True)
        p.reload()
        assert not L('#warning').is_visible()
    assert pristine==p.evaluate("localStorage.getItem(Community.KEY)") and not errors, errors
    print(width,'PASS')

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    try:
        print(browser.version)
        for width in ([1440,390] if before else [1440,390,320]):
            ctx=browser.new_context(viewport={'width':width,'height':844 if width<600 else 960},
                reduced_motion='reduce' if width==320 else 'no-preference',
                is_mobile=width<600,has_touch=width<600,offline=True,accept_downloads=True)
            try: run(ctx,width)
            finally: ctx.close()
    finally: browser.close()
