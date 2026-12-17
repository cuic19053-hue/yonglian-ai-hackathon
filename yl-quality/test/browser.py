"""Optional offline acceptance. Run from this folder with Python Playwright installed."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'index.html').as_uri()
KEY = 'yl-quality:workspace:v1'
TICKET = 'KS-261215-02'
BATCH = 'YR-261215-01'
NEW = 'YR-261216-09'


class Demo:
    def __init__(self, browser, width, tmp):
        self.tmp = Path(tmp)
        self.errors = []
        self.ctx = browser.new_context(offline=True, viewport={'width': width, 'height': 920},
                                       has_touch=width <= 800, is_mobile=width <= 800)
        self.p = self.ctx.new_page()
        self.p.on('pageerror', lambda e: self.errors.append(str(e)))
        self.p.on('request', lambda req: self.errors.append(req.url) if req.url.startswith('http') else None)
        self.p.set_default_timeout(4000)
        self.p.goto(URL)
        self.L = self.p.locator
        self.phone = width <= 800

    def state(self):
        return self.p.evaluate("key=>JSON.parse(localStorage.getItem(key))", KEY)

    def fits(self):
        assert self.p.evaluate('''() => [document.documentElement,...document.querySelectorAll("dialog[open],dialog[open] .body")]
            .every(el => el.scrollWidth<=el.clientWidth+1)'''), self.p.viewport_size
        assert not self.errors, self.errors

    def click(self, name, ident=None, scope=''):
        target = scope + f' [data-act="{name}"]'
        if ident is not None:
            target += f'[data-id="{ident}"]'
        self.L(target).first.click()
        self.fits()

    def field(self, key):
        return self.L(f'#dialog [name="{key}"]')

    def fill(self, **values):
        for k, v in values.items():
            field = self.field(k)
            if v is True:
                field.check()
            elif field.evaluate('el=>el.tagName') == 'SELECT':
                field.select_option(v)
            else:
                field.fill(v)

    def submit(self, error=None, **values):
        self.fill(**values)
        self.L('#dialog [type=submit]').click()
        if error:
            assert error in self.L('#error').inner_text(), self.L('#dialog').inner_text()
        else:
            assert not self.L('#error').is_visible(), self.L('#dialog').inner_text()
        self.fits()

    def hand(self, q, download=False):
        self.p.keyboard.press('Alt+j')
        self.L('yl-handoff input').fill(q)
        text = self.L('yl-handoff #list').inner_text()
        if download:
            with self.p.expect_download() as dl:
                self.L('yl-handoff #save').click()
            filename = self.tmp / 'sheet.txt'
            dl.value.save_as(filename)
            assert q in filename.read_text('utf-8-sig')
        self.L('yl-handoff #close').click()
        return text

    def report(self, act, *strings):
        with self.p.expect_download() as dl:
            self.click(act)
        target = self.tmp / dl.value.suggested_filename
        dl.value.save_as(target)
        view = self.ctx.new_page()
        view.goto(target.as_uri())
        for text in strings:
            assert text in view.locator('body').inner_text(), (target, text)
        assert not view.locator('script').count()
        assert view.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        view.close()

    def complaints(self):
        click, submit, L = self.click, self.submit, self.L
        if self.phone:
            click('choose', TICKET)
        click('prior')
        assert 'W-261202-01' in L('#dialog').inner_text()
        assert L('.compareLine').first.locator('strong').inner_text() == '仓储'
        assert L('.compareLine').first.locator('p').first.evaluate(
            'el=>el.getBoundingClientRect().bottom <= document.querySelector("#dialog .body").getBoundingClientRect().bottom')
        assert '班组交接增加签收栏' in L('#dialog').inner_text()
        click('dismiss')
        assert '运输' in self.hand(TICKET)
        click('verify', 3, '.chain')
        assert 'W-261215-01' in L('#dialog').inner_text()
        submit(actor='周晓', result='待补证', owner='冷库乙', note='温度交接单缺页')
        assert '冷库乙' in self.hand(TICKET)
        click('verify', 3, '.chain')
        self.fill(result='发现异常')
        self.fill(ref='W-261202-01')
        assert self.field('shared').is_visible()
        assert 'YR-261202-01' in L('#refIssues').inner_text()
        self.fill(ref='W-261215-01')
        assert not self.field('shared').is_visible()
        click('copyRoute')
        submit()
        assert '待补岗位依据 · 运输' in self.hand(TICKET)
        click('verify', 4, '.chain')
        click('copyRoute')
        submit(actor='姜远', result='核实正常')
        click('plan')
        click('suggest')
        assert not self.field('cause').input_value()
        submit(owner='周晓', cause='库温管理', reason='核查交接原页，夜班未签收', confirm=True)
        assert '人工确认同因 0 单' in self.hand(TICKET)
        click('prior')
        submit(actor='品控甲', verdict='异因', role='仓储', note='上次漏检，本次有测温但未签收', confirm=True)
        assert '异因' in self.hand(TICKET)
        click('close')
        submit(actor='复核乙', note='收到', confirm=True)
        assert L('#dialog').is_visible()
        submit(ref='FY-120', note='交接双签已恢复', caller='林宁', feedback='客户确认补发')
        self.p.reload()
        assert self.state()['tickets'][0]['closed']['ref']=='FY-120'
        if self.phone:
            click('choose', TICKET)
        click('section', 1)
        click('atClose')
        assert 'JC-261215-01' in L('#dialog').inner_text()
        click('dismiss')
        self.report('exportTicket', 'W-261202-01', '上次漏检', 'FY-120', '客户确认补发', '结案时的批次')
        print('verified prior receipt in 1 click, gap, draft, distinct cause, retry, reload, export')

    def admission(self):
        click, submit, L = self.click, self.submit, self.L
        click('batch', BATCH)
        click('reviewBatch')
        submit(actor='品控甲', result='模拟通过', note='已查合成凭据', confirm=True)
        click('doc', 1)
        submit(no='JC-NEW', issued='2026-12-14', expires='2027-01-20', scope='上海青苗', actor='采购', source='已核对',
               batch='YR-261202-01', vendor='GY-003')
        assert '范围应含「上海青」' in L('.dossier').inner_text()
        assert '报告列明批次不含 ' + BATCH in L('.dossier').inner_text()
        assert '报告列明供方不含 GY-001' in L('.dossier').inner_text()
        click('reviewBatch')
        assert '模拟通过' not in self.field('result').inner_text()
        click('dismiss')
        click('channel')
        assert '营养标示' in L('#dialog').inner_text()
        submit(actor='采购', note='模拟改单 O-11', confirm=True)
        assert '客户渠道 校园团餐 → 商超零售' in L('.changes').inner_text()
        assert '营养标示' in self.hand(BATCH)
        click('doc', 1)
        assert not self.field('source').input_value()
        submit(no='JC-FIX', scope='上海青、番茄', source='已核对', actor='采购',
               batch='YR-261202-01、' + BATCH, vendor='GY-001')
        self.p.reload()
        if self.phone:
            click('choose', TICKET)
        click('section', 1)
        click('atClose')
        old = L('#dialog').inner_text()
        assert '校园团餐' in old and 'JC-261215-01' in old and 'JC-FIX' not in old
        click('dismiss')
        click('batch', BATCH)
        click('versions', 1)
        text = L('#dialog').inner_text()
        for part in ['R1','R2','R3','JC-NEW','JC-FIX','JC-261215-01','上海青苗']:
            assert part in text, part
        click('dismiss')
        click('label')
        submit(nutrition='每100g 能量 60kJ', actor='品控甲')
        click('reviewBatch')
        submit(actor='品控甲', result='模拟通过', note='复核改标', confirm=True)
        click('rule')
        submit(error='新版本号', version='V1.0', effective='2026-12-16', nutrition='模拟新版标示', actor='品控甲')
        submit(version='V2.0')
        assert '待生效' in L('.queued').inner_text()
        assert '模拟通过' in L('.dossier .heading').inner_text()
        click('settings')
        submit(day='2026-12-16')
        assert '需复审' in L('.dossier .heading').inner_text()
        assert '模拟新版标示' in L('.changes').inner_text()
        click('snapshot', scope='.changes')
        assert '每100g 能量 60kJ' in L('#dialog').inner_text()
        click('dismiss')
        self.report('exportBatch','需复审','JC-NEW','JC-FIX','模拟新版标示','每100g 能量 60kJ','校园团餐')
        print('verified channel switch, revisions, scheduling, snapshots, batch export')

    def split(self):
        click, submit, L = self.click, self.submit, self.L
        click('newBatch')
        submit(id=NEW, actor='合成采购')
        click('doc', 1)
        submit(no='JC-NEW', issuer='演示检测', issued='2026-12-14', expires='2027-01-20',
               scope='上海青苗', source='已核对', metric='农残筛查', actor='采购')
        click('channel')
        submit(actor='采购', note='合成订单 O-22', confirm=True)
        click('page', 0)
        raw = '客户：云栖小学食堂，上海青叶片发黄，批次 ' + NEW
        click('new')
        submit(raw=raw)
        submit(actor='林宁', confirm=True)
        current = self.state()['tickets'][0]['id']
        text = self.hand(current)
        assert '同类历史结案 3 单' in text and '人工确认同因 0 单' in text
        for i in range(5):
            click('verify', i, '.chain')
            assert not L('[data-act=copyRoute]').count()
            submit(error='实际凭据', actor='合成甲', result='核实正常', ref=f'S-{i}',
                   note='原始记录未录入，请查证后填写单号与实际结果。')
            submit(note='核对台账和签收' if i!=3 else '交接无签收', result='核实正常' if i!=3 else '发现异常')
        click('plan')
        submit(owner='仓管', cause='库温管理', reason='已核交接未签收', fix='补签', prevent='记录复核')
        assert '人工确认同因 0 单' in self.hand(current)
        click('prior')
        submit(actor='合成品控', verdict='同因', role='仓储', note='同一交接点再次未执行签收', confirm=True)
        assert '人工确认同因 1 单' in self.hand(current)
        click('close')
        submit(actor='复验乙', note='复核次日交接通过', caller='客服', feedback='已补送', confirm=True,
               ref='FY-231', disposition='另交采购丁和品控甲查报告')
        assert '范围应含' in self.hand(NEW)
        assert self.state()['tickets'][0]['closed']['ref']=='FY-231'
        click('new')
        two = '客户：湖畔小学食堂，上海青两批发黄 ' + BATCH + '、' + NEW
        submit(raw=two)
        self.fill(actor='客服甲', batch=BATCH)
        L(f'input[name=extra][value="{NEW}"]').check()
        assert '将建 2 单' in L('#countLots').inner_text()
        submit(confirm=True)
        tickets = self.state()['tickets']
        assert len(tickets)==10 and tickets[0]['complaint']==tickets[1]['id']
        assert '2 批' in L('.siblings').inner_text()
        click('verify', 0, '.chain')
        click('copyRoute')
        submit(actor='演示人', result='核实正常')
        click('ticket', tickets[0]['id'], '.siblings')
        assert '0/5' in L('.subtabs').inner_text()
        click('addLot')
        submit(batch='YR-261202-01', actor='客服甲', confirm=True)
        assert '3 批' in L('.siblings').inner_text()
        self.p.reload()
        if self.phone:
            click('choose', self.state()['tickets'][0]['id'])
        assert '3 批' in L('.siblings').inner_text()
        self.report('exportTicket', '共 3 批', BATCH, NEW)
        text = self.hand(tickets[1]['id'], download=True)
        assert NEW in text and '同诉' in text
        click('new')
        submit(raw=two)
        self.fill(actor='客服甲', batch='YR-261121-01')
        L(f'input[name=extra][value="{NEW}"]').check()
        submit(error='重复受理', confirm=True)
        assert len(self.state()['tickets'])==11
        click('dismiss')
        click('page', 3)
        self.report('exportAll', '人工确认同因 1 单', 'FY-231', '上海青苗', '共 3 批')
        print('verified second complaint, 5 rejected placeholders, one confirmed link, 3 lots, atomic dedup, TXT + HTML')

    def follow(self):
        click, submit, L = self.click, self.submit, self.L
        tomato = 'KS-261214-01'
        click('choose', tomato)
        click('section', 1)
        click('plan')
        L('#dialog details summary').click()
        submit(owner='加工甲', cause='分拣与包装', reason='复称后错箱', fix='补发', prevent='扫码双签',
               verifier='品控丙', verifyDue='2026-12-15', caller='客服乙', callDue='2026-12-16')
        click('follow','verification')
        submit(result='未通过', ref='FR-1', note='双签栏仍漏填', next='2026-12-16', confirm=True)
        click('follow','contact')
        submit(result='待重联', note='无人接听', next='2026-12-16', confirm=True)
        assert not L('[data-act=close]').count()
        click('settings')
        submit(day='2026-12-17')
        self.p.reload()
        h = self.hand(tomato)
        for token in ['客服乙', '品控丙', '已逾期', '待重联', '未通过']:
            assert token in h
        click('page',3)
        click('handle',tomato)
        click('follow','verification')
        submit(result='通过', ref='FR-2', note='双签正常', confirm=True)
        assert '品控丙' not in self.hand(tomato)
        assert '客服乙' in self.hand(tomato)
        assert not L('[data-act=close]').count()
        click('follow','contact')
        submit(result='已回访', note='反馈补送已到', confirm=True)
        click('close')
        assert '双签正常' in L('#dialog').inner_text()
        assert not L('#dialog textarea').count()
        submit(confirm=True)
        assert self.state()['tickets'][2]['closed']['ref']=='FR-2'
        self.report('exportTicket', 'FR-1', 'FR-2', '无人接听', '反馈补送已到', '客服乙')
        print('verified failed check, missed call, overdue handoff, independent retries and closure')

    def replace_after_check(self):
        click, submit, L = self.click, self.submit, self.L
        ticket='KS-261214-01'
        click('choose',ticket)
        click('section',1)
        click('plan')
        submit(owner='加工甲', cause='分拣与包装', reason='错箱', fix='补发', prevent='双签')
        click('follow','verification')
        submit(actor='复验甲',result='通过', ref='FV-77', note='已复核', confirm=True)
        click('batch','YR-261214-03')
        click('doc',1)
        submit(no='JC-REPLACED', source='已核对', actor='采购乙')
        self.p.reload()
        assert '复验后变化' in self.hand(ticket)
        click('page',3)
        click('handle',ticket)
        expected = 'JC-261214-03 R1 → JC-REPLACED R2'
        assert expected in L('.subbody').inner_text()
        click('close')
        submit(caller='客服乙',feedback='补送已到',confirm=True)
        assert L('#dialog').is_visible()
        submit(disposition='合成报告已核对，补送签收凭据仍适用')
        self.report('exportTicket', expected, 'FV-77', '补送签收凭据仍适用')
        print('verified changed evidence after verification, final human review, frozen diff')

    def supplement(self):
        click, submit, L = self.click, self.submit, self.L
        if self.phone:
            click('choose', TICKET)
        for role in [3,4]:
            click('verify',role,'.chain')
            click('copyRoute')
            submit(actor='仓管', result='发现异常' if role==3 else '核实正常')
        click('plan')
        submit(owner='仓管',cause='库温管理',reason='交接缺页',fix='补发',prevent='交班双签')
        click('prior')
        submit(role='仓储',verdict='证据不足',owner='追查甲',due='2026-12-16',
               note='旧交接单缺原页',actor='品控乙',confirm=True)
        click('close')
        submit(actor='复验丙',ref='FY-902',note='已复核补发',caller='客服',feedback='收到补发',confirm=True)
        before = self.state()['tickets'][0]
        click('settings')
        submit(day='2026-12-17')
        self.p.reload()
        assert '已逾期' in self.hand('追查甲')
        click('page',3)
        click('track')
        assert '旧交接单缺原页' in L('#dialog').inner_text()
        submit(verdict='同因',ref='W-附页-32',actor='品控乙',note='原件与补录页均显示交班漏签',confirm=True)
        assert self.state()['tickets'][0]==before
        assert '案后复核 · 同因' in L('.subbody').inner_text()
        assert '没有匹配项' in self.hand('追查甲')
        self.report('exportTicket','人工确认同因 1 单','旧交接单缺原页','W-附页-32','追加复核')
        print('verified unresolved cause survives closure and late proof leaves original ticket intact')

    def expiry(self):
        click, submit, L = self.click, self.submit, self.L
        click('choose','KS-261214-01')
        assert 'YR-261214-03' in L('.traceTitle').inner_text()
        click('deadlines')
        for word in ['GY-001','其他批次','YR-261215-01','ZZ-261215-01','距到期 14 天','供应商管理']:
            assert word in L('#dialog').inner_text(), word
        assert 'GY-002' not in L('#dialog').inner_text()
        click('dismiss')
        self.report('exportTicket','同供方到期证明','ZZ-261215-01','距到期 14 天')
        click('batch','YR-261214-03')
        click('vendor','GY-001')
        row = L('.dossier .deadline')
        assert 'ZZ-261215-01' in row.inner_text()
        click('settings')
        submit(day='2026-12-29')
        assert '今日到期' in row.inner_text()
        click('settings')
        submit(day='2026-12-30')
        assert '已过期 1 天' in row.inner_text()
        click('dueDoc',scope='.dossier')
        assert self.field('no').input_value()=='ZZ-261215-01'
        assert BATCH in L('#dialog').inner_text()
        submit(no='ZZ-续证-01', expires='2027-12-30', source='已核对', actor='证照甲')
        self.p.reload()
        click('choose','KS-261214-01')
        click('deadlines')
        assert '当前没有符合' in L('#dialog').inner_text()
        assert self.state()['batches']['YR-261214-03']['docs'][0]['no']=='ZZ-261214-03'
        assert self.state()['batches'][BATCH]['docs'][0]['no']=='ZZ-续证-01'
        print('verified same vendor across batches, 1 click, expiry boundary, renewal and export')

    def credentials(self):
        click, submit, L = self.click, self.submit, self.L
        tomato, second, independent = 'YR-261214-03', 'YR-261202-01', 'YR-261121-01'
        audit = dict(actor='模拟品控', result='模拟通过', note='单批复核', confirm=True)
        if self.phone:
            click('choose', TICKET)
        click('batch', BATCH)
        click('share')
        assert L(f'#dialog input[value="{tomato}"]').is_disabled()
        click('dismiss')
        click('doc', 0)
        submit(scope='上海青、番茄', expires='2027-10-01', actor='模拟采购', source='已核对')
        click('share')
        submit('请勾选', actor='模拟采购', note='授权清单 C-111', confirm=True)
        assert not self.state().get('credentialEvents')
        for ident in [tomato, second]:
            L(f'#dialog input[value="{ident}"]').check()
        submit()
        assert '待首审' in self.hand(tomato)
        for ident in [BATCH, tomato, second, independent]:
            click('credentialList', scope='.dossier')
            click('batch', ident, '#dialog')
            click('reviewBatch')
            submit(**audit)
        click('credentialList', scope='.dossier')
        assert '待审 0 批' in L('#dialog').inner_text()
        click('batch', BATCH, '#dialog')
        click('doc', 0)
        submit(action='共同换证', no='ZZ-NEXT', scope='上海青苗', source='已核对', actor='证照甲', note='正式替代 C-222')
        preview = L('#dialog').inner_text()
        assert '资质异常 3 批' in preview and '所有批次均受高风险限制' in preview
        assert self.state()['batches'][BATCH]['docs'][0]['no']=='ZZ-261215-01'
        click('editRenewal')
        assert self.field('no').input_value()=='ZZ-NEXT'
        submit(scope='上海青')
        preview = L('#dialog').inner_text()
        for word in ['将替换 3 批','资质异常 1 批','不换证 1 批','范围应含「番茄」', '20 → 35', independent]:
            assert word in preview, word
        submit(confirm=True)
        self.p.reload()
        click('page', 1)
        L('#batchQuery').fill('ZZ-261215-01')
        assert L('#batchList .rowButton').count()==3
        click('batch', BATCH, '#batchList')
        click('credentialList', scope='.dossier')
        assert '待审 3 批' in L('#dialog').inner_text()
        assert '模拟通过' in L('#dialog .proof').filter(has_text=independent).inner_text()
        click('batch', tomato, '#dialog')
        click('reviewBatch')
        assert '模拟通过' not in self.field('result').inner_text()
        submit(**{**audit,'result':'退回补正'})
        click('doc', 0)
        submit(action='单批改证',no='TOM-003',scope='番茄',actor='证照乙',source='已核对',note='另附番茄证明')
        assert '将替换 1 批' in L('#dialog').inner_text()
        submit(confirm=True)
        click('reviewBatch')
        submit(**audit)
        self.p.reload()
        hand = self.hand('ZZ-NEXT', True)
        assert second in hand and BATCH in hand and tomato not in hand and independent not in hand, hand
        click('page', 2)
        click('vendor', 'GY-001')
        assert '待审 2 批' in L('.dossier').inner_text()
        click('credentialList',scope='.dossier')
        assert '正式替代 C-222' in L('#dialog').inner_text()
        click('batch', second, '#dialog')
        click('snapshot',scope='.changes')
        assert 'ZZ-261215-01' in L('#dialog').inner_text()
        assert 'ZZ-NEXT' not in L('#dialog').inner_text()
        click('dismiss')
        self.report('exportBatch','共用及换证待审 2 批','主体资质共用与换证记录','正式替代 C-222','范围应含「番茄」','ZZ-NEXT','TOM-003','未替换')
        click('reviewBatch')
        submit(**audit)
        assert second not in self.hand('ZZ-NEXT')
        assert BATCH in self.hand('ZZ-NEXT')
        print('verified explicit cross-product links, risk threshold, preview retry, 3→2→1 pending, isolated correction, history and exports')

    def unlinked(self):
        click, submit, L = self.click, self.submit, self.L
        tomato = 'YR-261214-03'
        self.p.evaluate("""key=>{
          const s=YL.seed(),[a,b]=YL.batchesOf(s,'GY-001')
          for(const x of [a,b]){
            YL.updateDoc(s,x,'主体资质',{...a.docs[0],scope:'上海青、番茄',expires:'2027-05-01',actor:'模拟采购'})
            YL.review(s,'batch',x.id,{actor:'模拟品控',note:'合成授权',result:'模拟通过',confirm:true})
          }
          localStorage.setItem(key,JSON.stringify(s))
        }""", KEY)
        self.p.reload()
        click('page',1)
        click('batch',BATCH,'#batchList')
        click('doc',0)
        assert '同号未关联' in L('#dialog').inner_text()
        submit(no='ZZ-NEW',actor='甲', source='已核对')
        self.p.reload()
        assert tomato in self.hand('待核同号',True)
        click('page',2)
        click('vendor','GY-001')
        assert '另有同号线索 1 条' in L('.dossier').inner_text()
        click('batch',tomato,'.dossier')
        assert '模拟通过' in L('.dossier .heading').inner_text()
        assert 'ZZ-NEW' in L('.checkNotice').inner_text()
        click('batch',BATCH,'.checkNotice')
        click('versions',0,'.dossier')
        assert all(no in L('#dialog').inner_text() for no in ['ZZ-NEW','ZZ-261215-01'])
        click('dismiss')
        click('credentialList',scope='.dossier')
        click('batch',tomato,'#dialog')
        click('resolveCheck')
        submit('原件索引',ref='待补',actor='乙',note='另份授权仍适用',confirm=True)
        submit(ref='AUTH-008')
        self.p.reload()
        assert tomato not in self.hand('待核同号')
        click('page',1)
        click('batch',tomato,'#batchList')
        assert self.state()['batches'][tomato]['docs'][0]['no']=='ZZ-261215-01'
        assert not L('.checkNotice').count()
        self.report('exportBatch','同号核对记录','已核实无需跟换','AUTH-008','另份授权仍适用')
        print('verified unlinked same-number warning, review unaffected, retry, resolution and reopened exports')

    def storage(self):
        p = self.p
        p.evaluate("""key=>{
            const s=YL.seed()
            for(const t of s.tickets)for(const c of t.checks)if(c)delete c.ref
            delete s.score
            localStorage.setItem(key,JSON.stringify(s))
        }""", KEY)
        p.reload()
        assert '待补岗位依据 · 仓储' in self.hand(TICKET)
        if self.phone:
            self.click('choose',TICKET)
        self.click('verify',3,'.chain')
        other=self.ctx.new_page()
        other.goto(URL)
        raw = other.evaluate("""key=>{
            const s=JSON.parse(localStorage.getItem(key))
            s.tickets[0].title='另一页已保存的合成记录'
            localStorage.setItem(key,JSON.stringify(s))
            return localStorage.getItem(key)
        }""",KEY)
        other.close()
        self.submit(actor='测试员',result='核实正常',note='本页临时查证')
        assert '其他页面' in self.L('main').inner_text()
        assert p.evaluate('key=>localStorage.getItem(key)',KEY)==raw
        self.report('exportTicket','本页临时查证')
        p.reload()
        assert '另一页已保存的合成记录' in self.L('#ticketList').inner_text()
        corrupt = p.evaluate("""key=>{
            const s=JSON.parse(localStorage.getItem(key))
            s.tickets[0].checks=null
            localStorage.setItem(key,JSON.stringify(s))
            return localStorage.getItem(key)
        }""", KEY)
        p.reload()
        assert '原存档无法读取，未覆盖' in self.L('main').inner_text()
        self.click('settings')
        self.submit(day='2026-12-16')
        assert p.evaluate('key=>localStorage.getItem(key)',KEY)==corrupt
        print('verified old format, two-page conflict, local export and corrupt archive preservation')

    def finish(self):
        self.fits()
        self.ctx.close()


def main():
    with sync_playwright() as pw, TemporaryDirectory(dir=ROOT) as tmp:
        for width in [375, 1366]:
            # This app uses DOM and inline SVG. No WebGL or Vulkan process is needed.
            browser = pw.chromium.launch(args=['--disable-gpu', '--disable-software-rasterizer'])
            print('Chromium', browser.version, 'viewport', width)
            try:
                for steps in [('unlinked',), ('credentials',), ('expiry',), ('complaints', 'admission', 'split'), ('follow',),
                              ('replace_after_check',), ('supplement',), ('storage',)]:
                    demo = Demo(browser, width, tmp)
                    for step in steps:
                        getattr(demo, step)()
                    demo.finish()
            finally:
                browser.close()


if __name__ == '__main__':
    main()

