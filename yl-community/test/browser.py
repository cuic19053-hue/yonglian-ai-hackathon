"""Optional end-to-end check. Run from this project with Python Playwright and Chromium."""
import csv
import io
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()


def run(browser, width, scenario):
    ctx = browser.new_context(viewport={'width': width, 'height': 844}, is_mobile=width < 600,
                              has_touch=width < 600, offline=True, accept_downloads=True)
    p = ctx.new_page()
    p.set_default_timeout(4000)
    errors = []
    p.on('pageerror', lambda exc: errors.append(str(exc)))
    p.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    p.goto(URL)
    L = p.locator

    def layout(name):
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), name
        assert not p.evaluate("""()=>[...document.querySelectorAll('dialog[open] .modal-content, dialog[open] form, nav')]
                             .some(x=>x.scrollWidth>x.clientWidth+1)"""), name
        if '--screens' in sys.argv:
            p.screenshot(path=str(ROOT / 'test' / f'{width}-{name}.png'))

    def act(a, val=None):
        return L('[data-act="'+a+'"]'+('' if val is None else '[data-val="'+val+'"]')+':visible').last

    def click(a, val=None):
        act(a, val).click()

    def f(n):
        return L('#dialog [name="'+n+'"]')

    def submit():
        L('#dialog .modal-foot .primary').click()

    def db():
        return p.evaluate('JSON.parse(localStorage.getItem(Community.KEY))')

    def download(target):
        with p.expect_download() as d:
            target.click()
        return d.value.path().read_text(encoding='utf-8-sig')

    def rows(a):
        return list(csv.DictReader(io.StringIO(download(act(a)))))

    def hand(q, count, save=False):
        p.keyboard.press('Alt+j')
        L('yl-handoff input').fill(q)
        L('yl-handoff #refresh').click()
        assert L('yl-handoff #list section').count() == count, L('yl-handoff #list').inner_text()
        text = L('yl-handoff #list').inner_text()
        if save:
            text = download(L('yl-handoff #save'))
        L('yl-handoff #close').click()
        return text

    def tick(step='15'):
        click('clock')
        f('step').select_option(step)
        submit()

    def verify(result, note, index=0):
        click('verify', 'BG-4')
        f('issue').nth(index).check()
        f('result').select_option(result)
        f('note').fill(note)
        f('confirm').check()
        submit()

    if scenario == 'duty':
        assert L('.nav-count').inner_text() == '2'
        tick('6')
        assert '10:36' in hand('BG-4', 1)
        assert L('.nav-count').inner_text() == '3'
        click('page', '1')
        click('signin', 'BG-4')
        f('note').fill('补签')
        submit()
        click('inspect', 'BG-4')
        f('result').select_option('需核实')
        f('note').fill('交接册缺页')
        submit()
        click('alarm')
        layout('duty')
        click('verify', 'BG-4')
        layout('verify')
        f('note').fill('未指定原因')
        f('result').select_option('信息不足')
        f('confirm').check()
        submit()
        assert L('#dialog').is_visible()
        click('close')
        verify('已交主管跟进', '请核对缺页', 1)
        p.reload()
        t = hand('BG-4', 1, True)
        assert all(v in t for v in ['交接册缺页', '已补签', '请核对缺页', '主管跟进中'])
        click('page', '1')
        verify('在岗已核实', '操场现场已确认')
        assert '迟报 · 签到' not in hand('BG-4', 1)
        verify('现场问题已处理', '主管确认交接册已补齐')
        hand('BG-4', 0)
        for a, note in [('undo-check', '误填需更正'), ('appeal', '补充交接凭据')]:
            click('shift-detail', 'BG-4')
            click(a, 'BG-4')
            f('issue').first.check()
            f('note').fill(note)
            f('confirm').check()
            submit()
            assert note in hand('BG-4', 1)
            verify('在岗已核实', '再次确认在岗')
        p.reload()
        hand('BG-4', 0)
        click('page', '1')
        row = next(r for r in rows('shift-export') if r['班次']=='BG-4')
        assert (row['迟报'], row['待核实'], row['待核实项数']) == ('是','否','0')
        assert all(v in row['现场记录'] for v in ['补充交接凭据', '误填需更正', '主管确认交接册已补齐'])
        tick('1440')
        click('other-day')
        assert '南门' in L('.shifts').inner_text()
    if scenario == 'patrol':
        def expect(counts, late=2):
            r=p.evaluate("""()=>{const d=JSON.parse(localStorage.getItem(Community.KEY));
                            return Community.stats(d.cases,d.now)}""")
            assert r['counts']==counts and r['late']==late, r

        def confirm_relation(note):
            f('candidate').last.check()
            f('note').fill(note)
            f('confirm').check()
            submit()

        def feedback(note):
            click('case', 'XC-0013')
            f('note').fill(note)
            submit()

        expect([3,4,2,3])
        click('report')
        f('area').select_option('锦溪苑')
        f('spot').fill('9号楼一层')
        f('text').fill('一楼楼道堆放纸箱')
        assert f('type').input_value()=='楼道堆物'
        layout('report')
        submit()
        expect([4,4,2,3])
        click('case', 'XC-0013')
        f('due').fill('2026-12-15T10:30')
        submit()
        assert L('#dialog').is_visible()
        f('due').fill('2026-12-15T10:35')
        submit()
        expect([3,5,2,3])
        click('report')
        L('#recent').click()
        f('reporter').select_option('巡查员 B')
        f('text').fill('一楼楼梯口有纸箱挡路')
        p.reload()
        click('report')
        assert f('text').input_value()=='一楼楼梯口有纸箱挡路'
        assert f('reporter').input_value()=='巡查员 B'
        submit()
        layout('compare')
        submit()  # 未做判定，默认独立
        hand('9号楼', 2)
        click('case', 'XC-0014')
        click('compare', 'XC-0014')
        confirm_relation('同一楼梯口同一批纸箱')
        assert 'XC-0014' in hand('9号楼', 1)
        tick()
        expect([3,5,2,3],3)
        assert '逾期 10 分钟' in hand('XC-0014',1,True)
        feedback('已清走入口纸箱')
        expect([3,4,3,3])
        click('case', 'XC-0013')
        assert '巡查员 B' in L('#dialog').inner_text()
        layout('review')
        f('action').select_option('退回整改')
        f('note').fill('转角仍有纸箱')
        submit()
        expect([3,5,2,3])
        feedback('转角已清')
        expect([3,4,3,3])
        click('case','XC-0013')
        f('action').select_option('复查归档')
        f('note').fill('核对两份记录，现场通道畅通')
        submit()
        assert L('#dialog').is_visible()
        f('confirm').check()
        submit()
        p.reload()
        expect([3,4,2,4])
        hand('9号楼',0)
        L('.search input').fill('XC-0014')
        row=rows('cases-export')[0]
        assert row['编号']=='XC-0013' and row['随单上报数']=='1'
        assert '一楼楼梯口有纸箱挡路' in row['随单上报依据'] and '转角仍有纸箱' in row['处理记录']
        tick()
        click('report')
        L('#recent').click()
        f('text').fill('又有一堆纸箱')
        submit()
        assert '整改后复发' in L('#dialog').inner_text()
        confirm_relation('复查清空以后再堆放')
        assert '复发自 XC-0013' in hand('9号楼',1)
        click('case','XC-0015')
        click('case','XC-0013')
        click('unlink','XC-0014')
        f('note').fill('核对后发现是另一处')
        f('confirm').check()
        submit()
        hand('9号楼',2)
        assert db()['cases'][1]['state']=='待指派'
        click('report')
        f('text').fill('未登记车辆乱停')
        assert not f('type').input_value()
        f('type').select_option('陌生车辆')
        f('text').fill('停车场未登记车辆')
        assert f('type').input_value()=='陌生车辆'
        click('close')
        click('report')
        click('discard')
        assert f('text').input_value()==''
        f('source').select_option('日常巡查')
        f('area').select_option('永联学校')
        f('spot').fill('校园外')
        f('text').fill('现场正常')
        f('type').select_option('巡查正常')
        f('confirm').check()
        submit()
        assert db()['cases'][0]['state']=='已归档'
    if scenario == 'import':
        click('page', '2')
        click('import')
        L('#retry-sample').click()
        raw=L('#paste').input_value()
        assert '待新增 3 单' in L('#preview').inner_text()
        assert '第 5 行 · EX-02 · 重传' in L('#preview').inner_text()
        assert L('#dialog .primary').is_disabled()
        audit=list(csv.DictReader(io.StringIO(download(L('#audit')))))
        assert audit[-1]['对照位置']=='本批 第 3 行'
        layout('import')
        f('skip').check()
        submit()
        assert '共 21 单' in L('.insight').inner_text()
        assert '积压 8 单' in L('.insight').inner_text()
        before=db()
        assert len(before['orders'])==21 and before['batch']==2
        click('import')
        L('#paste').fill(raw)
        assert L('#dialog .primary').is_disabled() and '无需再次导入' in L('#preview').inner_text()
        new=raw.splitlines()[2].replace('EX-02','EX-04')
        bad=raw+'\n'+new+'\n'+raw.splitlines()[2].replace('处理中','待验收')
        L('#paste').fill(bad)
        assert '当前节点不同' in L('#preview').inner_text()
        assert L('#dialog .primary').is_disabled() and db()==before
        layout('conflict')
        L('#paste').fill(raw+'\n'+new)
        f('skip').check()
        L('#paste').fill(raw+'\n'+new+'\n')
        assert not f('skip').is_checked() and L('#dialog .primary').is_disabled()
        f('skip').check()
        submit()
        assert '积压 9 单' in L('.insight').inner_text()
        click('import')
        testfile={'name':'换行样例.csv','mimeType':'text/csv','buffer':b'\xff\xff'}
        L('#file').set_input_files(testfile)
        L('#dialog .error').wait_for()
        assert 'UTF-8' in L('#dialog .error').inner_text()
        a='N-01,2026-12-13 10:00,绿地,广告,待验收,2026-12-14 10:30,"北侧,\r\n有广告"'
        b=a.replace('N-01','N-02').replace('待验收','已办结')
        testfile['buffer']=('\ufeff'+raw.splitlines()[0]+'\r\n'+a+'\r\n'+a+'\r\n'+b).encode()
        L('#file').set_input_files(testfile)
        f('skip').check()
        submit()
        p.reload()
        click('page', '2')
        assert '共 24 单' in L('.insight').inner_text()
        assert '积压 10 单' in L('.insight').inner_text()
        click('receipts')
        receipt=rows('receipt-export')
        assert len(receipt)==30, len(receipt)
        assert sum(r['处理']=='重传跳过' for r in receipt)==6
        assert receipt[1]['源行']=='4' and receipt[1]['保留原行']=='2'
        assert '北侧,\n有广告' in receipt[1]['源行内容']
        layout('receipts')
        click('batch','4')
        assert L('#count').inner_text()=='2'
        click('order','N-02')
        assert '原文件第 6 行' in L('#dialog').inner_text()
        click('close')
        click('stuck')
        stuck=rows('orders-export')
        assert len(stuck)==10 and stuck[0]['工单号']=='N-01'
        assert stuck[0]['停留分钟']=='1440'
        click('order','N-01')
        assert '换行样例.csv 第 4 行' in L('#dialog').inner_text() and '1440 分钟' in L('#dialog').inner_text()
        click('close')
        flow=rows('analysis-export')
        assert sum(int(r['积压数']) for r in flow if r['积压数'])==10
    if scenario == 'review':
        click('page','2')
        layout('analysis')
        click('repeat','0')
        initial=db()['orders']
        assert L('#count').inner_text()=='4'
        assert '待核 3 单' in hand('永和苑东门',1)
        for id, other, kind in [('YL-018','YL-015','信息不足'),('YL-010','YL-007','同一事件多报'),
                                ('YL-015','YL-010','整改后复发'),('YL-018','YL-015','不同事件')]:
            click('order-review',id)
            f('target').select_option(other)
            assert other in L('#prior').inner_text()
            if kind=='信息不足':
                assert '整改后复发' not in f('kind').inner_text()
                layout('relation')
                f('note').fill('待换单核对')
                f('confirm').check()
                f('target').select_option('YL-007')
                assert not f('confirm').is_checked() and f('note').input_value()==''
                f('target').select_option(other)
            f('kind').select_option(kind)
            f('note').fill('演示复核 '+kind)
            f('confirm').check()
            submit()
            if kind=='信息不足':
                assert '待核 3 单' in hand('永和苑东门',1)
        assert db()['orders']==initial
        hand('永和苑东门',0)
        p.reload()
        click('page','2')
        assert '积压 6 单' in L('.insight').inner_text()
        summary=next(r for r in rows('analysis-export') if r['节点或点位']=='永和苑东门')
        assert (summary['同一事件多报编号'],summary['整改后复发编号'],summary['不同事件编号'])==('YL-010','YL-015','YL-018')
        click('repeat','0')
        click('order','YL-018')
        assert '演示复核 不同事件' in L('#dialog').inner_text()
        click('review-undo','YL-018')
        f('note').fill('需要重新查看回执')
        f('confirm').check()
        submit()
        assert '待核 1 单' in hand('永和苑东门',1)
        row=next(r for r in rows('orders-export') if r['工单号']=='YL-018')
        assert row['当前同点同类复核']=='待核对'
        assert all(v in row['历次复核'] for v in ['需要重新查看回执','信息不足','不同事件'])
    if scenario == 'volume':
        p.set_default_timeout(20000)
        click('page','2')
        header='工单号,受理时间,点位,问题类型,当前节点,进入节点时间,问题描述'
        for batch in range(3):
            start=batch*994
            values=[f'ZD-{i:04d},2026-12-14 09:30,演示区{i//2:04d},门牌,处理中,2026-12-14 10:{30+i%2},门牌核对{i}'
                    for i in range(start,start+994)]
            content='\r\n'.join([header,*values,*values[:6]])
            click('import')
            L('#file').set_input_files({'name':f'范围{batch}.csv','mimeType':'text/csv','buffer':content.encode()})
            f('skip').wait_for()
            assert '待新增 994 单' in L('#preview').inner_text()
            f('skip').check()
            submit()
        assert L('#count').inner_text()=='3000'
        assert '积压 1497 单' in L('.insight').inner_text()
        cell=lambda id:L(f'tr[data-val=ZD-{id}] td').nth(4).inner_text()
        assert '24小时' in cell('1988') and '已积压' in cell('1988')
        assert '23小时59分' in cell('1989') and '未积压' in cell('1989')
        L('#ledger').scroll_into_view_if_needed()
        layout('volume')
        click('import')
        L('#paste').wait_for()
        L('#file').set_input_files({'name':'重传.csv','mimeType':'text/csv','buffer':content.encode()})
        L('#preview .preview-totals').wait_for()
        assert '全部为历史重传' in L('#preview').inner_text()
        assert L('#dialog .primary').is_disabled()
        # 文件重选和文本粘贴走两条读取路径，均须保持累计单数和批次。
        click('close')
        click('import')
        L('#paste').wait_for()
        try:
            L('#paste').fill(content)
        except Exception as exc:
            raise AssertionError(str(exc)[:350]) from None
        assert '全部为历史重传' in L('#preview').inner_text()
        assert L('#dialog .primary').is_disabled()
        L('#paste').fill(header+'\n'+values[0].replace('ZD-1988','ZD-3001'))
        assert '最多 3000' in L('#dialog .error').inner_text()
        click('close')
        click('receipts')
        report=rows('receipt-export')
        assert len(report)==3018 and sum(r['处理']=='重传跳过' for r in report)==18
        click('close')
        p.reload()
        click('page','2')
        assert L('#count').inner_text()=='3000'
        click('stuck')
        detail=rows('orders-export')
        assert len(detail)==1497 and all(int(r['停留分钟'])>=1440 for r in detail)
        assert all(int(r['工单号'][-1])%2==0 for r in detail if r['工单号'].startswith('ZD-'))
        report=rows('analysis-export')
        assert len(report)==1499 and sum(int(r['积压数']) for r in report if r['积压数'])==1497
        p.keyboard.press('Alt+j')
        L('yl-handoff input').fill('ZD-2981')
        assert L('yl-handoff #list section').count()==1
        L('yl-handoff #list button').click()
        assert L('#count').inner_text()=='2'
        click('order','ZD-2981')
        assert '原文件第 995 行' in L('#dialog').inner_text()
        click('close')
        tick()
        assert '积压 2988 单' in L('.insight').inner_text()
        assert len(db()['orders'])==3000
        for w in [320,390,931,1366]:
            p.set_viewport_size({'width':w,'height':844})
            assert p.evaluate("""()=>![...document.querySelectorAll(
              'html,.flow,.legend-flow,.review-filters,.chart,.repeats button,.repeats i,.scroll'
            )].some(x=>x.scrollWidth>x.clientWidth+1)"""),f'volume width {w}'
        p.set_viewport_size({'width':width,'height':844})
    if scenario == 'earliest':
        p.evaluate("""()=>{
          const d=Community.seed(), C=Community;
          const f={source:'现场上报',area:'锦溪苑',spot:'11号楼',type:'楼道堆物',text:'信箱旁的纸箱',at:C.fmt(d.now)};
          const x=C.report(d,f);
          C.change(d,x.id,{action:'指派',team:'楼宇组',due:C.fmt(d.now+30),note:'请清理'});
          d.now+=5;
          C.change(d,x.id,{action:'提交整改',note:'已清'});
          C.change(d,x.id,{action:'复查归档',confirm:true,note:'核实清空'});
          d.now+=10;
          C.report(d,{...f,at:C.fmt(d.now),text:'又有一只纸箱',
            relation:{id:x.id,kind:'整改后复发',note:'清理后再发生',confirm:true}});
          localStorage.setItem(C.KEY,JSON.stringify(d));
        }""")
        p.reload()
        click('report')
        L('#recent').click()
        f('reporter').select_option('巡查员 B')
        f('text').fill('11号楼信箱旁还有纸箱')
        f('at').fill('2026-12-15T10:30')
        submit()
        assert '不能随复发单跟进' in L('#dialog').inner_text() and f('candidate').count()==1
        assert len(db()['cases'])==14
        layout('barrier')
        click('report','')
        assert f('text').input_value()=='11号楼信箱旁还有纸箱'
        f('at').fill('2026-12-15T10:36')
        submit()
        L('[name=candidate][value=XC-0014]').check()
        f('note').fill('核准清运后发现的是同一只纸箱')
        f('confirm').check()
        submit()
        p.reload()
        assert '最早发现 2026-12-15 10:36' in hand('XC-0015',1,True)
        row=next(r for r in rows('cases-export') if r['编号']=='XC-0014')
        assert row['最早发现依据编号']=='XC-0015' and row['最早发现'].endswith('10:36')
        assert row['发现时间'].endswith('10:45') and row['该依据登记时间'].endswith('10:45')
        click('page','2')
        click('patrol-review')
        row=next(r for r in rows('trace-export') if r['主单号']=='XC-0014')
        assert row['最早发现依据编号']=='XC-0015' and row['停留分钟']=='0'
        click('case','XC-0014')
        assert '最早发现 · 2026-12-15 10:36' in L('#dialog').inner_text()
        click('unlink','XC-0015')
        f('note').fill('对象不同，拆开处理')
        f('confirm').check()
        submit()
        assert '最早发现' not in hand('11号楼',2)
    if scenario == 'scope':
        click('page','2')
        click('stuck')
        click('review-filter','待核对')
        assert L('#count').inner_text()=='3'
        assert [r['工单号'] for r in rows('orders-export')]==['YL-015','YL-014','YL-013']
        L('.filters select[data-filter=state]').select_option('处理中')
        assert L('#count').inner_text()=='3'
        for id,kind in [('YL-014','信息不足'),('YL-015','整改后复发'),('YL-013','不同事件')]:
            click('order-review',id)
            f('kind').select_option(kind)
            f('note').fill('演练复核 '+kind)
            f('confirm').check()
            submit()
        assert '1 张信息不足' in L('.review-filters').inner_text()
        assert L('#count').inner_text()=='1' and rows('orders-export')[0]['工单号']=='YL-014'
        L('#ledger').scroll_into_view_if_needed()
        layout('scope')
        click('review-filter','整改后复发')
        assert [r['工单号'] for r in rows('orders-export')]==['YL-015']
        click('order','YL-015')
        L('.paired > summary').click()
        assert 'YL-010 · 已办结' in L('.paired').inner_text()
        L('.paired .comparison summary').click()
        assert '车辆停在入口' in L('.paired pre').inner_text()
        click('review-undo','YL-015')
        f('note').fill('复核误选，需重查')
        f('confirm').check()
        submit()
        assert L('#count').inner_text()=='0'
        click('review-filter','待核对')
        assert L('#count').inner_text()=='2'
        assert '积压 6 单' in L('.insight').inner_text()
        # 单独构造跨页队列，最后一单待核，前 10 个结论和首条对照不应一起出现。
        p.evaluate("""()=>{
          const d=Community.seed();
          const records=Array.from({length:12},(_,i)=>['SP-'+i,Community.fmt(d.now-180+i),'合成地库','标线',
                    '处理中',Community.fmt(d.now-150+i),'标线需核验'+i]);
          Community.ingest(d,Community.csv([Community.columns,...records]),'标线.csv');
          for(let i=1;i<11;i++)Community.reviewOrder(d,'SP-'+i,
            {target:'SP-0',kind:'不同事件',note:'已确认不同划线位置',confirm:true});
          localStorage.setItem(Community.KEY,JSON.stringify(d));
        }""")
        p.reload()
        p.keyboard.press('Alt+j')
        L('yl-handoff input').fill('合成地库')
        L('yl-handoff #list button').click()
        assert L('#count').inner_text()=='12' and act('order-review','SP-11').count()==0
        click('review-filter','待核对')
        assert L('#count').inner_text()=='1' and act('order-review','SP-11').is_visible()
        assert [r['工单号'] for r in rows('orders-export')]==['SP-11']
        click('review-filter','不同事件')
        assert L('#count').inner_text()=='10' and len(rows('orders-export'))==10
    if scenario == 'delayed':
        click('page','2')
        click('import')
        L('#file').set_input_files(ROOT / '演练样例' / '04_延后受理.csv')
        L('#preview b').first.wait_for()
        submit()
        original=db()['orders']
        assert len(original)==21 and '积压 6 单' in L('.insight').inner_text()
        assert '待核 2 单' in hand('同山路',1)
        click('order-review','JT2')
        assert '同一事件多报' not in f('kind').inner_text()
        f('kind').select_option('整改后复发')
        f('confirm').check()
        f('discovered').fill('2026-12-15T09:51')
        assert not f('confirm').is_checked() and not f('kind').input_value()
        assert '不能晚于' in L('#time-rule').inner_text()
        submit()
        assert db()['orderReviews']==[]
        f('discovered').fill('2026-12-15T09:10')
        assert '40 分钟' in L('#time-rule').inner_text() and '整改后复发' not in f('kind').inner_text()
        f('kind').select_option('同一事件多报')
        f('note').fill('核对同一纸箱及09:10演示凭条')
        f('confirm').check()
        layout('delayed')
        submit()
        click('order-review','JT3')
        f('target').select_option('JT1')
        f('discovered').fill('2026-12-15T10:10')
        f('kind').select_option('整改后复发')
        f('note').fill('确认清运后新放一箱')
        f('confirm').check()
        submit()
        p.reload()
        click('page','2')
        assert db()['orders']==original and '积压 6 单' in L('.insight').inner_text()
        hand('同山路',0)
        result=next(r for r in rows('analysis-export') if r['节点或点位']=='同山路3号楼')
        assert (result['同一事件多报编号'],result['整改后复发编号'])==('JT2','JT3')
        detail=rows('orders-export')
        for key,amount in [('JT2','40'),('JT3','5')]:
            item=next(r for r in detail if r['工单号']==key)
            assert item['当前对照号']=='JT1' and item['发现至受理分钟']==amount
            assert item['核实发现时间'] in item['历次复核']
        click('order','JT2')
        assert '核实发现时间 2026-12-15 09:10' in L('#dialog').inner_text()
        click('review-undo','JT2')
        f('note').fill('查找第二份凭据')
        f('confirm').check()
        submit()
        assert '待核 1 单' in hand('同山路',1)
        item=next(r for r in rows('orders-export') if r['工单号']=='JT2')
        assert not item['核实发现时间'] and not item['当前对照号'] and '09:10' in item['历次复核']
    if scenario == 'handoff':
        def jump(q):
            p.keyboard.press('Alt+j')
            L('yl-handoff input').fill(q)
            assert '演示截至 2026-12-15 10:30' in L('yl-handoff #stamp').inner_text()
            assert L('yl-handoff #list section').count()==1
            L('yl-handoff #list button').click()

        before=db()
        layout('patrol')
        p.keyboard.press('Alt+j')
        layout('handoff')
        assert 'XC-0006' in L('yl-handoff #list section').first.inner_text()
        L('yl-handoff #close').click()
        assert '演示截至 2026-12-15 10:30' in hand('XC-0004',1,True)
        jump('XC-0004')
        assert '现场复查' in L('#modal-title').inner_text()
        assert '已等 309 分钟' in L('#dialog').inner_text()
        click('close')
        jump('BG-2')
        assert '交接记录缺少一项' in L('.issues').inner_text()
        click('close')
        jump('永和苑东门')
        assert L('#count').inner_text()=='4'
        jump('处理中')
        assert L('#count').inner_text()=='3'
        assert all(row['积压']=='是' and row['当前节点']=='处理中' for row in rows('orders-export'))
        assert before==db()
        click('patrol-review')
        f('scope').select_option('待复查')
        assert '309 分钟' in L('.wait-list button').first.inner_text()
        layout('trace')
        f('scope').select_option('当前逾期')
        click('case','XC-0006')
        f('note').fill('模拟处置车辆，等待现场复查')
        submit()
        click('patrol-review')
        f('scope').select_option('已反馈曾逾期')
        assert L('.wait-list button').count()==1
        export=rows('trace-export')
        detail=[r for r in export if r['主单号']=='XC-0006']
        assert len(detail)==3 and detail[1]['已反馈逾期分钟']=='110'
        assert detail[2]['当前环节']=='是' and not detail[2]['当前逾期分钟']
        assert sum(r['当前环节']=='是' for r in export)==9
        click('case','XC-0006')
        L('.step-log summary').click()
        assert '逾期 110 分钟' in L('.step-log').inner_text()
        click('close')
    if scenario == 'samples':
        folder=ROOT / '演练样例'
        initial=db()
        click('manage')
        click('open-copy')
        L('#archive').set_input_files(folder / '01_交班待复查.json')
        L('#snapshot dl').wait_for()
        f('confirm').check()
        submit()
        p.keyboard.press('Alt+j')
        L('yl-handoff input').fill('XC-0014')
        assert L('yl-handoff #list section').count()==1
        L('yl-handoff #list button').click()
        body=L('#dialog').inner_text()
        assert '转角还放了一箱' in body and '转角待复核' in body and 'XC-0013' in body
        layout('sample-review')
        f('action').select_option('退回整改')
        f('note').fill('核实转角还有一箱')
        submit()
        click('case','XC-0013')
        f('note').fill('已再次清走转角物品')
        submit()
        click('case','XC-0013')
        f('action').select_option('复查归档')
        f('note').fill('现场无遗留')
        f('confirm').check()
        submit()
        hand('XC-0014',0)
        click('page','1')
        click('duty-filter','需到场')
        assert L('.shift').count()==1 and '北门' in L('.shift').inner_text()
        click('page','2')
        click('import')
        L('#file').set_input_files(folder / '02_同号冲突.csv')
        L('.import-errors').wait_for()
        assert '当前节点不同' in L('.import-errors').inner_text()
        assert L('#dialog .primary').is_disabled()
        L('#file').set_input_files(folder / '03_含重传.csv')
        f('skip').check()
        submit()
        assert '积压 8 单' in L('.insight').inner_text()
        click('import')
        L('#file').set_input_files(folder / '03_含重传.csv')
        L('#preview').get_by_text('全部为历史重传', exact=False).wait_for()
        assert L('#dialog .primary').is_disabled()
        click('close')
        click('manage')
        snapshot=download(act('backup'))
        restored=p.evaluate('raw=>CommunityArchive.decode(raw)',snapshot)
        assert restored['cases'][1]['state']=='已归档' and len(restored['orders'])==21
        click('exit-copy')
        f('confirm').check()
        submit()
        assert db()==initial
    if scenario == 'visit':
        tick()
        click('page','1')
        click('duty-filter','需到场')
        assert L('.shift').count()==0
        click('alarm')
        click('signin','BG-4')
        f('note').fill('补签')
        submit()
        verify('需到场复核','联系后仍需到场核对移交物品')
        click('duty-filter','需到场')
        assert L('.shift').count()==1
        assert '到场复核' in hand('BG-4',1,True)
        click('shift-detail','BG-4')
        L('.simulate summary').click()
        before=db()
        for at, v in [('10:35','提醒触发晚 1 分钟'),('10:36','提醒触发同一分钟'),
                      ('10:40','首次核实记录晚 5 分钟'),('10:50','不能晚于')]:
            L('#reference').fill('2026-12-15T'+at)
            assert v in L('#delta').inner_text()
        L('#reference').fill('2026-12-15T10:40')
        assert '提醒触发早 4 分钟' in L('#delta').inner_text()
        assert db()==before
        layout('comparison')
        click('close')
        verify('撤销到场安排','修正先前误选')
        assert L('.shift').count()==0
        hand('BG-4',1)
        click('alarm')
        verify('需到场复核','仍需现场核对移交品')
        click('verify','BG-4')
        f('result').select_option('在岗已核实')
        f('note').fill('现场交叉查验并确认在岗')
        f('confirm').check()
        submit()
        assert L('#dialog').is_visible()
        f('site').check()
        submit()
        p.reload()
        hand('BG-4',0)
        click('page','1')
        row=next(r for r in rows('shift-export') if r['班次']=='BG-4')
        assert '已到场' in row['现场记录'] and '距触发 9 分钟' in row['逐项依据']
        click('manage')
        valid=download(act('backup'))
        bad=json.loads(valid)
        record=bad['shifts'][3]['log'][-1]
        del record['issue'],record['site']
        click('open-copy')
        for content in [json.dumps(bad), valid]:
            L('#archive').set_input_files({'name':'接班.json','mimeType':'application/json','buffer':content.encode()})
            if content!=valid:
                L('#dialog .error').wait_for()
                assert '缺少核实原因' in L('#dialog .error').inner_text()
                assert L('#dialog .primary').is_disabled()
                assert db()==json.loads(valid)
            else:
                L('#snapshot dl').wait_for()
                f('confirm').check()
                submit()
        hand('BG-4',0)
        click('manage')
        click('exit-copy')
        f('confirm').check()
        submit()
    if scenario == 'tabs':
        writer=ctx.new_page()
        writer.goto(URL)
        writer.set_default_timeout(4000)
        def advance():
            writer.click('#clock')
            writer.click('#dialog .primary')
        p.keyboard.press('Alt+j')
        L('yl-handoff input').fill('BG-4')
        assert L('yl-handoff #list section').count()==0
        advance()
        L('yl-handoff #list section').wait_for()
        assert '10:45' in L('yl-handoff #stamp').inner_text()
        assert '未签到' in L('yl-handoff #list').inner_text()
        L('yl-handoff #refresh').click()
        assert '10:45' in L('#clock').inner_text()
        L('yl-handoff #close').click()
        click('report')
        f('area').select_option('邻里中心')
        f('spot').fill('走廊A')
        f('text').fill('上报楼道堆物')
        advance()
        L('#dialog .error').wait_for()
        assert f('text').input_value()=='上报楼道堆物'
        submit()
        assert L('#dialog').is_visible() and len(db()['cases'])==12
        click('close')
        p.wait_for_function("document.querySelector('#clock').innerText.includes('11:00')")
        click('report')
        assert f('text').input_value()=='上报楼道堆物'
        submit()
        writer.locator('tr[data-val=XC-0013]').wait_for()
        assert len(db()['cases'])==13
        writer.close()
    if scenario == 'transfer':
        # 两个隔离浏览器，手动下载、选择文件。没有任何跨端同步。
        other=390 if width>600 else 1366
        src=browser.new_context(offline=True, viewport={'width':other,'height':844},
                                has_touch=other<600, is_mobile=other<600)
        mobile=src.new_page()
        mobile.on('pageerror',lambda e:errors.append(str(e)))
        mobile.set_default_timeout(4000)
        mobile.goto(URL)
        m=mobile.locator
        send=m('#dialog .modal-foot .primary')
        m('[data-act=report]').click()
        m('[name=area]').select_option('锦溪苑')
        m('[name=spot]').fill('9号楼一层')
        m('[name=text]').fill('一楼楼道堆放纸箱')
        send.click()
        m('[data-act=report]').click()
        m('#recent').click()
        m('[name=reporter]').select_option('巡查员 B')
        m('[name=text]').fill('一楼楼梯口有纸箱挡路')
        send.click()
        m('[name=candidate]').last.check()
        m('[name=note]').fill('现场核对为同一批纸箱')
        m('[name=confirm]').check()
        send.click()
        mobile.click('#manage')
        with mobile.expect_download() as d:
            mobile.click('[data-act=backup]')
        transfer=d.value.path().read_bytes()
        sender=json.loads(transfer)
        assert len(sender['cases'])==14 and len(db()['cases'])==12
        before=db()
        click('report')
        f('spot').fill('本机自己的草稿')
        click('close')
        click('manage')
        click('open-copy')
        def upload(data):
            L('#archive').set_input_files({'name':'交班.json','mimeType':'application/json','buffer':data})
        invalid=json.loads(transfer)
        invalid['orders'][0]['node']='已办结'
        upload(json.dumps(invalid).encode())
        L('#dialog .error').wait_for()
        assert '原行不一致' in L('#dialog .error').inner_text()
        assert db()==before and L('#dialog .primary').is_disabled()
        upload(transfer)
        L('#snapshot dl').wait_for()
        assert '13 条 · 另有 1 份随单' in L('#snapshot').inner_text()
        layout('copy')
        f('confirm').check()
        submit()
        assert '交班副本' in L('#warning').inner_text()
        assert db()==before
        click('report')
        assert f('spot').input_value()==''
        click('close')
        assert '随单 XC-0014' in hand('9号楼',1)
        click('case','XC-0013')
        f('due').fill('2026-12-15T10:35')
        submit()
        tick()
        p.reload()
        assert '逾期 10 分钟' in hand('XC-0013',1,True)
        click('page','1')
        click('signin','BG-4')
        f('note').fill('补签确认')
        submit()
        verify('在岗已核实','操场已核实')
        hand('BG-4',0)
        click('page','0')
        for again in [True,False]:
            click('case','XC-0013')
            f('note').fill('已移走纸箱' if again else '转角也已清理')
            submit()
            click('case','XC-0013')
            assert '巡查员 B' in L('#dialog').inner_text()
            f('action').select_option('退回整改' if again else '复查归档')
            f('note').fill('转角仍有一箱' if again else '现场复查通过')
            if not again:
                f('confirm').check()
            submit()
        hand('9号楼',0)
        tick()
        click('report')
        L('#recent').click()
        f('text').fill('又有纸箱放在原处')
        submit()
        f('candidate').last.check()
        f('note').fill('确认通道清空后又有纸箱')
        f('confirm').check()
        submit()
        assert '复发自 XC-0013' in hand('9号楼',1)
        click('page','2')
        click('import')
        L('#retry-sample').click()
        f('skip').check()
        submit()
        assert '积压 8 单' in L('.insight').inner_text()
        click('patrol-review')
        record=rows('trace-export')
        assert [r['已反馈逾期分钟'] for r in record if r['主单号']=='XC-0013' and r['环节']=='整改中']==['10','0']
        click('close')
        click('manage')
        click('exit-copy')
        saved=download(act('backup'))
        snapshot=json.loads(saved)
        assert snapshot['cases'][0]['link']['kind']=='整改后复发'
        assert snapshot['cases'][2]['state']=='已归档'
        assert len(snapshot['orders'])==21 and len(snapshot['replayBatches'][0]['rows'])==1
        assert snapshot['shifts'][3]['verified']
        submit()
        assert L('#dialog').is_visible()
        f('confirm').check()
        submit()
        assert db()==before
        assert L('#warning').is_hidden()
        click('report')
        assert f('spot').input_value()=='本机自己的草稿'
        click('close')
        assert mobile.evaluate('JSON.parse(localStorage.getItem(Community.KEY))')==sender
        src.close()
        click('manage')
        click('open-copy')
        upload(saved.encode())
        L('#snapshot dl').wait_for()
        f('confirm').check()
        submit()
        p.reload()
        assert '复发自 XC-0013' in hand('9号楼',1)
        click('manage')
        assert json.loads(download(act('backup')))==snapshot
        click('exit-copy')
        f('confirm').check()
        submit()
        assert db()==before
    click('manage')
    saved=download(act('backup'))
    assert json.loads(saved)==db()
    assert p.evaluate('raw=>CommunityArchive.decode(raw)',saved)==db()
    click('close')
    assert not errors, errors
    print(f'OK {width} {scenario}')
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        b = playwright.chromium.launch()
        print('Chromium', b.version)
        for scenario in ['duty', 'review', 'import', 'patrol', 'handoff', 'transfer', 'tabs', 'visit', 'samples', 'delayed', 'scope', 'earliest', 'volume']:
            if '--only' in sys.argv and scenario != sys.argv[sys.argv.index('--only')+1]:
                continue
            for width in [390, 1366]:
                run(b, width, scenario)
        b.close()
