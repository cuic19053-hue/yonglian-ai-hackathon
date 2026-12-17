"""Offline browser checks. Requires Playwright for Python and its Chromium."""
import csv
import io
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'index.html').as_uri()
ACTION = lambda key: f'[data-do="{key}"]'
def click(key, number=None):
    css = ACTION(key) + (f'[data-id="{number}"]' if number is not None else '')
    scope=p.locator('#modal[open]') if p.locator('#modal[open]').count() else p
    scope.locator(css).first.click()
def field(key):
    return p.locator(f'#modal [name="{key}"]')
def open_review(page):
    # Fresh sessions open on the track. Existing regression cases start in review.
    page.locator('nav [data-id=review]').click()
def submit():
    p.locator('#modal [type=submit]').click()
def store():
    return p.evaluate('JSON.parse(localStorage.getItem(Sports.STORE_KEY))')
def capture(tag):
    if os.getenv('YL_CAPTURE'):
        p.screenshot(path=ROOT / 'test' / f'check-{tag}-{width}.png', full_page=True)
def bounds():
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    bad=p.evaluate("""[...document.querySelectorAll('.panel, .modal-content, .modal-actions, .actions, .data-row, .clock-panel, .trend-choose, .decision, .utilities, .candidate, .detail-head')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.clientWidth,x.scrollWidth])""")
    assert not bad, bad
def download(action):
    with p.expect_download() as pending:
        action()
    d = pending.value
    return d.path().read_bytes()
def export(scope):
    click('export')
    field('scope').select_option(scope)
    return list(csv.DictReader(io.StringIO(download(submit).decode('utf-8-sig'))))
def decision(action, reason):
    click(action)
    field('reason').fill(reason)
    submit()
def search(q):
    p.fill('#query',q)
    return p.locator('#detail').inner_text()
def handoff(q=''):
    p.keyboard.press('Alt+j')
    p.locator('yl-handoff input').fill(q)
    txt = download(lambda: p.locator('yl-handoff #save').click()).decode('utf-8-sig')
    p.locator('yl-handoff #close').click()
    return txt

def rounds():
    assert '林子越' in search('T-017')
    assert '进阶二班' in search('T-023')
    assert p.locator('.choice').count()==2
    assert p.locator(ACTION('link')).is_disabled()
    bounds()
    # The attendance slip says class 2. Catch a tap on class 1 before writing.
    p.check('[value="YL2602"]')
    click('link')
    review=p.locator('#modal .modal-content')
    first=review.inner_text()
    assert all(s in first for s in ('陈思远','YL2602','进阶一班','16:00–17:00')), first
    expect(p.locator('#modal [type=submit]')).to_have_text('关联到陈思远')
    field('reason').fill('选错班次，应取消')
    p.locator('#modal .modal-actions [data-do=close]').click()
    assert store() is None
    p.check('[value="YL2605"]')
    click('link')
    second=review.inner_text()
    assert all(s in second for s in ('沈一航','YL2605','进阶二班','16:30–17:30')), second
    expect(p.locator('#modal [type=submit]')).to_have_text('关联到沈一航')
    assert 'YL2602' not in second and not field('reason').input_value()
    bounds()
    field('reason').fill('  ')
    submit()
    expect(p.locator('#error')).to_contain_text('依据')
    field('reason').fill('点名表二班')
    submit()
    assert store()['log'][0]['after']['student']=='YL2605'
    assert '没有此训练编号' in search('T-099')
    decision('reject','无号')
    decision('reopen','找到纸单')
    click('edit')
    field('bib').fill('15')
    field('reason').fill('发码记录')
    submit()
    click('link')
    assert store()['log'][0]['after']['student']=='YL2608'
    click('import')
    click('source',3)
    field('date').fill('2026-12-15')
    field('venue').select_option('A')
    field('event').select_option('50')
    field('bib').fill('017')
    field('time').fill('16:44')
    field('score').fill('7.88')
    field('round').fill('1')
    submit()
    click('import')
    click('source',2)
    template = download(lambda: click('template')).decode('utf-8-sig')
    assert '轮次' in template
    header='日期,时间,场地,训练编号,项目,成绩,轮次\n'
    line='2026-12-15,16:44,A,T-017,50,7.68,'
    p.set_input_files('#csv-file',{'name':'trials.csv','mimeType':'text/csv','buffer':(header+line+'1').encode()})
    expect(p.locator('#preview')).to_contain_text('重复')
    assert len(store()['records'])==19
    p.fill('#batch',header+line+'2')
    submit()
    expect(p.locator('#preview')).to_contain_text('第 2 轮')
    bounds()
    submit()
    assert len(store()['records'])==20
    txt=handoff('16:44')
    assert all(t in txt for t in ['第 2 轮','第 1 轮','7.68','7.88','50 米','R00019'])
    capture('rounds')
    bounds()
    click('link')
    field('reason').fill('计次纸单第 2 轮')
    submit()
    p.locator('.related button').first.click()
    decision('link','计次纸单第 1 轮')
    click('nav','trend')
    assert '快 0.20' in p.locator('.metrics').inner_text()
    bounds()
    assert [r['轮次'] for r in export('view')][-2:]==['1','2']
    click('jump','R00020')
    decision('reopen','末轮计时有疑问')
    p.reload()
    assert store()['records'][0]['state']=='pending'
    click('nav','trend')
    assert '7.88' in p.locator('.metrics').inner_text()
    assert len(export('view'))==7
    click('nav','review')
    logs=export('logs')
    assert any('T-099' in l['更改前'] and 'T-015' in l['更改后'] for l in logs)
    assert any('第 2 轮' in l['更改前'] and l['操作']=='撤回' for l in logs)
    assert len(export('all'))==20

def photo():
    click('import')
    click('source',1)
    png=download(lambda:click('sample-png'))
    def read():
        p.set_input_files('#image-file',{'name':'clip.png','mimeType':'image/png','buffer':png})
        p.wait_for_selector('#scan img')
    read()
    assert p.input_value('#batch')=='2026-12-15 16:58 A T-031 50m 7.92s'
    submit()
    submit()
    expect(p.locator('#error')).to_contain_text('勾选')
    p.check('#verified')
    submit()
    click('edit')
    field('bib').fill('26')
    field('reason').fill('合成纸单纠错')
    submit()
    p.reload()
    click('import')
    click('source',1)
    read()
    submit()
    expect(p.locator('#error')).to_contain_text('重复截图')
    jpeg=p.evaluate("""async()=>{
      const img=await createImageBitmap(await Optical.sample())
      const c=document.createElement('canvas')
      c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0)
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.95))
      return Array.from(new Uint8Array(await blob.arrayBuffer()))
    }""")
    p.set_input_files('#image-file',{'name':'clip2.jpg','mimeType':'image/jpeg','buffer':bytes(jpeg)})
    expect(p.locator('#batch')).to_have_value('2026-12-15 16:58 A T-031 50m 7.92s')
    submit()
    expect(p.locator('#preview')).to_contain_text('更正前一致')
    assert 'data:image' not in json.dumps(store())
    assert len(store()['records'])==19
    blank=p.evaluate("async()=>Array.from(new Uint8Array(await (await new Promise(resolve=>document.createElement('canvas').toBlob(resolve))).arrayBuffer()))")
    p.set_input_files('#image-file',{'name':'blank.png','mimeType':'image/png','buffer':bytes(blank)})
    expect(p.locator('#scan-status')).to_contain_text('未能可靠')
    assert p.input_value('#batch')==''
    submit()
    expect(p.locator('#error')).to_contain_text('先输入')
    p.fill('#batch','2026-12-15 16:57 A T-031 50m 7.92s')
    p.check('#verified')
    submit()
    bounds()
    submit()
    assert store()['records'][0]['source']=='截图补录'

def field_clock():
    click('clock')
    p.check('#use-demo')
    field('round').fill('1')
    bounds()
    p.tap(ACTION('clock-start')) if width<800 else click('clock-start')
    bounds()
    p.wait_for_timeout(130)
    before=p.locator(ACTION('clock-mark')).bounding_box()
    for n in range(3):
        if width<800: p.tap(ACTION('clock-mark'))
        else: click('clock-mark')
        now=p.locator(ACTION('clock-mark')).bounding_box()
        assert now['width']>=200 and now['height']>=72
        assert abs(now['y']-before['y'])<4, (before,now)
        assert now['y']>=0 and now['y']+now['height']<=p.viewport_size['height']
    capture('timing')
    marks=store()['heats'][0]['marks']
    assert len(marks)==3 and [m['n'] for m in marks]==[1,2,3]
    assert 0<marks[0]['ms']<=marks[1]['ms']<=marks[2]['ms']
    click('clock-stop')
    bounds()
    p.fill('[data-mark="1"]','17')
    p.fill('[data-mark="2"]','23')
    p.fill('[data-mark="3"]','17')
    click('clock-submit')
    expect(p.locator('#error')).to_contain_text('重复')
    assert len(store()['records'])==18
    p.fill('[data-mark="3"]','')
    click('clock-void',3)
    field('reason').fill('误触检查')
    submit()
    click('clock-void',3)
    field('reason').fill('纸单显示第三位')
    submit()
    assert [x['action'] for x in store()['heats'][0]['marks'][2]['history']]==['划掉','恢复']
    p.reload()
    assert '3 条' in p.inner_text('.clock-alert')
    txt=handoff('H0001')
    assert all(t in txt for t in ['#1','#2','#3','未填编号'])
    click('clock')
    assert p.input_value('[data-mark="2"]')=='23'
    capture('marks')
    bounds()
    click('clock-submit')
    assert len(store()['records'])==20
    assert all(r['state']=='pending' for r in store()['records'][:2])
    assert '1 条' in p.inner_text('.clock-alert')
    assert 'H0001 #1' in p.inner_text('#detail')
    assert '未填编号' in handoff('H0001 #3')
    click('clock')
    p.fill('[data-mark="3"]','99')
    click('clock-submit')
    assert '未找到匹配学员' in p.inner_text('#detail')
    assert p.locator('.clock-alert').count()==0
    click('clock')
    report=list(csv.DictReader(io.StringIO(download(lambda: click('clock-export')).decode('utf-8-sig'))))
    assert len(report)==3
    assert all(int(r['按表毫秒'])==m['ms'] and int(round(float(r['用时(秒)'])*100))==(m['ms']+5)//10 for r,m in zip(report,marks))
    assert '恢复' in report[-1]['划掉与恢复']
    assert report[-1]['记录号']=='R00021'
    click('clock-start')
    p.wait_for_timeout(60)
    click('clock-mark')
    p.reload()
    assert '1 条' in p.inner_text('.clock-alert')
    assert len(store()['heats'])==2
    assert store()['heats'][0]['id']=='H0002'
    assert p.locator('#running-time').count()==0

def roster():
    click('link')
    click('plan-open')
    field('date').fill('2026-12-15')
    field('start').fill('16:40')
    field('end').fill('16:50')
    field('student').select_option('YL2605')
    field('bib').fill('17')
    field('reason').fill('换班签字')
    bounds()
    submit()
    expect(p.locator('.plan-impact')).to_contain_text('R00018')
    capture('plan')
    bounds()
    submit()
    assert not store().get('plans')
    click('plan-back')
    assert field('bib').input_value()=='17'
    submit()
    field('confirmed').check()
    submit()
    assert '选择学员' in p.inner_text('#detail')
    assert store()['records'][0]['state']=='pending'
    assert 'P0001' in handoff('R00018')
    p.reload()
    open_review(p)
    assert p.locator('.choice').count()==2
    p.check('[value="YL2605"]')
    decision('link','发码卡 P0001')
    click('plan-open')
    click('plan-cancel')
    field('reason').fill('撤销发码')
    submit()
    field('confirmed').check()
    submit()
    assert '林子越' in p.inner_text('#detail')
    assert '待确认' in p.inner_text('.data-row.selected')
    click('schedule')
    report=list(csv.DictReader(io.StringIO(download(lambda:click('plan-export')).decode('utf-8-sig'))))
    assert report[0]['状态']=='已撤销'
    assert report[0]['撤销影响']=='R00018'
    click('plan-open')
    field('student').select_option('class')
    field('date').fill('2026-12-17')
    field('start').fill('09:30')
    field('end').fill('10:00')
    field('venue').select_option('B')
    field('reason').fill('当堂纸单')
    submit()
    submit()
    click('import')
    p.fill('#batch','2026-12-17 09:30 B T-017 100m 15.88s')
    submit()
    expect(p.locator('#preview')).to_contain_text('待确认')
    submit()
    expect(p.locator('#detail')).to_contain_text('当堂发码')
    decision('link','当堂发码核对')
    assert store()['records'][0]['student']=='YL2601'
    assert 'P0002' in p.inner_text('#detail')

def vault():
    click('link')
    click('clock')
    p.check('#use-demo')
    click('clock-start')
    p.wait_for_timeout(100)
    click('clock-mark')
    click('clock-stop')
    p.keyboard.press('Escape')
    before=store()
    click('vault')
    data=download(lambda:click('vault-save'))
    assert json.loads(data)['state']==before
    p.set_input_files('#restore-file',{'name':'bad.json','mimeType':'application/json','buffer':data.replace(b'7.86',b'7.12')})
    expect(p.locator('#error')).to_contain_text('改变')
    assert store()==before and p.locator(ACTION('vault-open')).count()==0
    p.set_input_files('#restore-file',{'name':'ok.json','mimeType':'application/json','buffer':data})
    expect(p.locator('#restore-preview')).to_contain_text('校验通过')
    bounds()
    capture('vault')
    click('vault-open')
    p.wait_for_selector('.copy-banner')
    assert '1 条' in p.inner_text('.clock-alert')
    p.reload()
    assert '1 条' in p.inner_text('.clock-alert')
    open_review(p)
    decision('reopen','仅在副本撤回')
    assert store()==before
    assert '待确认' in p.inner_text('.data-row.selected')
    click('vault')
    copy=json.loads(download(lambda: click('vault-save')))['state']
    assert copy['log'][0]['reason']=='仅在副本撤回'
    assert copy['heats']==before['heats']
    click('vault-switch','')
    p.wait_for_selector('.copy-banner',state='detached')
    open_review(p)
    expect(p.locator('.data-row.selected')).to_contain_text('已关联')
    assert store()==before

def invalid_archive():
    p.evaluate("localStorage.setItem(Sports.STORE_KEY,'{broken')")
    p.reload()
    expect(p.locator('.warning').first).to_contain_text('校验失败')
    click('vault')
    assert download(lambda:click('vault-original'))==b'{broken'
    p.keyboard.press('Escape')
    open_review(p)
    click('link')
    assert p.evaluate("localStorage.getItem(Sports.STORE_KEY)")=='{broken'

def mixed_sheet():
    click('import')
    header='日期,时间,场地,训练编号,项目,成绩,轮次'
    line='2026-12-15,16:43,A,T-017,50,8.05,2'
    missing=line.replace('8.05','')
    p.fill('#batch',missing)
    submit()
    expect(p.locator('#preview')).to_contain_text('成绩需')
    peer=line.replace('16:43','16:45')
    other=peer.replace('8.05','7.12')
    p.fill('#batch','\n'.join([header,line,missing,peer,other]))
    submit()
    expect(p.locator('#preview')).to_contain_text('需修正 3 条')
    bounds()
    capture('mixed')
    expected='\n'.join([header,missing,peer,other])
    assert download(lambda:click('exceptions')).decode('utf-8-sig')==expected
    submit()
    assert store() is None
    click('partial')
    assert len(store()['records'])==19
    assert p.input_value('#batch')==expected
    assert not p.locator(ACTION('partial')).count()
    assert '7.12' not in json.dumps(store())
    p.fill('#batch',expected.replace('7.12,2','7.12,1').replace('50,,2','50,8.12,1'))
    submit()
    submit()
    p.reload()
    assert len(store()['records'])==22
    assert len([r for r in store()['records'] if r['time']=='16:45' and r['date']=='2026-12-15'])==2
    assert all(not r['student'] for r in store()['records'][:4])

def reconcile():
    click('nav','list')
    expect(p.locator('.check-summary')).to_contain_text('唯一候选 6')
    click('jump','R00016')
    click('edit')
    field('bib').fill('015')
    field('reason').fill('合成发码纠错')
    submit()
    click('link')
    click('nav','list')
    click('check-mode','fixed')
    expect(p.locator('.check-line').first).to_contain_text('原 T-099')
    assert '复核 2 次' in p.inner_text('.check-columns')
    click('plan-open')
    field('date').fill('2026-12-17')
    field('student').select_option('class')
    field('reason').fill('课前点名')
    submit()
    submit()
    p.select_option('[data-scope=date]','2026-12-17')
    assert p.locator('.unresolved').count()==4
    assert '未见成绩' in handoff('P0001')
    click('nav','review')
    click('clock')
    p.check('#use-demo')
    click('clock-start')
    p.wait_for_timeout(100)
    click('clock-mark')
    click('clock-stop')
    p.keyboard.press('Escape')
    click('nav','list')
    p.select_option('[data-scope=date]','2026-12-15')
    click('check-mode','pending')
    expect(p.locator('.check-columns')).to_contain_text('H0001 #1')
    capture('reconcile')
    bounds()
    rows=list(csv.DictReader(io.StringIO(download(lambda:click('check-export')).decode('utf-8-sig'))))
    assert len(rows)==10
    assert all(None not in r and None not in r.values() for r in rows)
    row=next(r for r in rows if r['序号']=='R00016')
    assert row['复核操作数']=='2' and row['原始编号']=='T-099' and row['当前处理']=='已关联'
    assert row['首次候选']=='无候选' and row['当前候选']=='唯一候选'
    p.select_option('[data-scope=venue]','B')
    assert 'H0001' not in p.inner_text('.check-columns')
    p.select_option('[data-scope=venue]','A')
    click('clock-heat','H0001')
    p.fill('[data-mark="1"]','17')
    click('clock-submit')
    click('nav','list')
    assert '没有待转冲线' in p.inner_text('.check-columns')

def external():
    click('clock')
    click('clock-manual')
    field('date').fill('2026-12-15')
    field('time').fill('16:51')
    field('times').fill('8.05\n7.86 017')
    submit()
    expect(p.locator('#error')).to_contain_text('顺序')
    assert store() is None
    field('times').fill('7.86 017\n8.05\n8.05 023')
    bounds()
    submit()
    expect(p.locator('.finish-list')).to_contain_text('外部秒表')
    assert len(store()['records'])==18
    click('clock-submit')
    click('link')
    original=store()['records'][:2]
    assert original[0]['student']=='YL2601'
    assert original[1]['state']=='pending'
    click('clock')
    click('clock-revise')
    field('round').fill('2')
    field('time').fill('16:52')
    field('reason').fill('合成轮次凭据')
    submit()
    bounds()
    p.reload()
    assert '第 2 轮' in handoff('H0001 #2')
    assert store()['records'][:2]==original
    click('clock')
    p.fill('[data-mark="2"]','031')
    click('clock-submit')
    assert '第 2 轮' in p.inner_text('#detail')
    assert store()['records'][0]['time']=='16:52'
    p.reload()
    open_review(p)
    assert '外部秒表' in p.inner_text('#detail')
    click('clock')
    data=download(lambda:click('clock-export'))
    rows=list(csv.DictReader(io.StringIO(data.decode('utf-8-sig'))))
    assert [r['按表毫秒'] for r in rows]==['','','']
    assert [r['用时(秒)'] for r in rows]==['7.86','8.05','8.05']
    assert [r['轮次'] for r in rows]==['','2','']
    assert '合成轮次凭据' in rows[1]['补正轨迹']
    assert rows[0]['补正轨迹']==''
    p.keyboard.press('Escape')
    click('vault')
    doc=json.loads(download(lambda:click('vault-save')))
    assert doc['state']==store()

def same_slip(source):
    # Record UI activations before review. Text entry is counted separately from clicks.
    p.evaluate("""() => {
      window.slipSteps=[]
      document.addEventListener('click', e=>{
        const button=e.target.closest('button,input[type=checkbox]')
        if(button) slipSteps.push(button.dataset.do||button.type)
      },true)
    }""")
    if source=='现场秒表':
        # Only this scenario controls the browser clock. field_clock uses real touch timings.
        p.clock.install(time='2026-12-15T16:57:57+08:00')
        p.clock.pause_at('2026-12-15T16:58:00+08:00')
        click('clock')
        click('clock-start')
        p.clock.fast_forward(7920)
        click('clock-mark')
        p.clock.resume()
        click('clock-stop')
        p.fill('[data-mark="1"]','031')
        click('clock-submit')
    elif source=='外部秒表':
        click('clock')
        click('clock-manual')
        field('date').fill('2026-12-15')
        field('time').fill('16:58')
        field('times').fill('7.92 031')
        submit()
        click('clock-submit')
    elif source=='截图识别':
        click('import')
        click('source',1)
        click('sample')
        expect(p.locator('#batch')).to_have_value('2026-12-15 16:58 A T-031 50m 7.92s')
        p.check('#verified')
        submit()
        submit()
    else:
        click('import')
        p.fill('#batch','2026-12-15 16:58 A T-031 50m 7.92s')
        submit()
        submit()
    steps=p.evaluate('slipSteps')
    record=store()['records'][0]
    assert [record[k] for k in ['date','time','venue','bib','event','score','source','state','student']]==[
        '2026-12-15','16:58','A','T-031','50',7.92,source,'pending','']
    assert '苏雨桐' in p.inner_text('#detail')
    click('link')
    assert len(p.evaluate('slipSteps'))==len(steps)+1
    assert store()['records'][0]['student']=='YL2603'
    click('nav','trend')
    assert '快 0.21' in p.inner_text('.metrics')
    assert [item['成绩'] for item in export('view')]==['8.13','7.92']
    click('jump','R00019')
    decision('reopen','核查纸单')
    p.reload()
    assert store()['records'][0]['state']=='pending'
    assert [x['action'] for x in store()['log'][:3]]==['撤回','关联','导入']
    open_review(p)
    click('trend','YL2603')
    assert [item['成绩'] for item in export('view')]==['8.13']
    print(source,'intake',steps,'review=1 undo=1',flush=True)

def same_stopwatch(): same_slip('现场秒表')
def same_external(): same_slip('外部秒表')
def same_photo(): same_slip('截图识别')
def same_batch(): same_slip('文本提取')

def manual_safety():
    click('import')
    click('source',3)
    field('bib').fill('017')
    field('score').fill('7.92')
    print('Manual presets', [field(k).input_value() for k in ('date','time','venue','event')])
    submit()
    assert store() is None, 'Partial entry should never create a plausible student record'
    field('date').fill('2026-12-15')
    field('time').fill('16:50')
    field('venue').select_option('B')
    field('event').select_option('50')
    expect(p.locator('#manual-check')).to_contain_text('场地不符')
    field('venue').select_option('A')
    expect(p.locator('#manual-check')).to_contain_text('林子越')
    field('bib').fill('023')
    expect(p.locator('#manual-check')).to_contain_text('2 名候选')
    field('bib').fill('099')
    expect(p.locator('#manual-check')).to_contain_text('没有此训练编号')
    submit()
    assert store()['records'][0]['bib']=='T-099'
    assert store()['records'][0]['state']=='pending'
    assert p.locator(ACTION('link')).count()==0

def second_tab():
    # Actual second file:// page sharing this isolated context's storage.
    other=p.context.new_page()
    other.goto(URL)
    open_review(other)
    other.locator(ACTION('link')).click()
    expect(other.locator('.data-row.selected')).to_contain_text('已关联')
    assert store()['records'][0]['student']=='YL2601'
    click('reject')
    field('reason').fill('旧页面尝试拒配')
    submit()
    expect(p.locator('#error')).to_contain_text('其他页面')
    assert store()['records'][0]['state']=='linked'
    p.keyboard.press('Escape')
    expect(p.locator('#storage-state')).to_contain_text('其他页面')
    p.reload()
    open_review(p)
    expect(p.locator('.data-row.selected')).to_contain_text('已关联')
    assert not p.locator('#storage-state').inner_text()
    other.close()

def quota():
    # Inject a failed local write without filling or touching real browser storage.
    click('clock')
    p.check('#use-demo')
    click('clock-start')
    p.wait_for_timeout(90)
    click('clock-mark')
    p.evaluate("""() => {
      window.realSet=Storage.prototype.setItem
      Storage.prototype.setItem=function(){throw new DOMException('test','QuotaExceededError')}
    }""")
    click('clock-mark')
    expect(p.locator('#modal')).to_contain_text('未能写入')
    assert len(store()['heats'][0]['marks'])==1
    report=list(csv.DictReader(io.StringIO(download(lambda: click('clock-export')).decode('utf-8-sig'))))
    assert len(report)==2
    p.keyboard.press('Escape')
    click('vault')
    archive=json.loads(download(lambda:click('vault-save')))
    assert len(archive['state']['heats'][0]['marks'])==2, 'Backup lost the unsaved mark'
    p.keyboard.press('Escape')
    expect(p.locator('#storage-state')).to_contain_text('未写入')
    click('clock')
    click('clock-retry')
    expect(p.locator('#error')).to_contain_text('无法写入')
    p.evaluate('() => { Storage.prototype.setItem=window.realSet }')
    click('clock-retry')
    assert store()==archive['state']
    p.reload()
    assert '2 条' in p.inner_text('.clock-alert')
    assert not p.locator('#storage-state').inner_text()

def responsive():
    for w in (320,375,390,430,431,520,590,591,680,720,721,768,900,1000,1001,1121,1280,1366,1920):
        p.set_viewport_size({'width':w,'height':740})
        bounds()
        boxes=[p.locator(selector).bounding_box() for selector in ['.brand','nav','.utilities','yl-handoff #open']]
        for i,a in enumerate(boxes):
            for b in boxes[i+1:]:
                dx=min(a['x']+a['width'],b['x']+b['width'])-max(a['x'],b['x'])
                dy=min(a['y']+a['height'],b['y']+b['height'])-max(a['y'],b['y'])
                assert dx<2 or dy<2, (w,a,b)

def run():
    global p, width
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch()
        print('Chromium',browser.version,flush=True)
        for width in map(int,os.getenv('YL_WIDTHS','1366 375 320').split()):
            for case in [rounds,photo,field_clock,roster,vault,invalid_archive,mixed_sheet,reconcile,external,
                         same_stopwatch,same_external,same_photo,same_batch,manual_safety,quota,second_tab,responsive]:
                if case is responsive and width!=1366: continue
                if len(sys.argv)>1 and case.__name__ not in sys.argv[1:]: continue
                context=browser.new_context(offline=True,has_touch=width<800,is_mobile=width<800,timezone_id='Asia/Shanghai',
                    viewport={'width':width,'height':820 if width>350 else 640})
                p=context.new_page()
                errors=[]
                p.on('pageerror',lambda err:errors.append(str(err)))
                p.on('request',lambda req:errors.append(req.url) if req.url.startswith('http') else None)
                p.set_default_timeout(4000)
                p.goto(URL)
                assert store() is None
                try:
                    open_review(p)
                    case()
                    bounds()
                    assert not errors,errors
                except Exception:
                    print(p.locator('body').inner_text()[-1000:],errors)
                    capture('failure')
                    raise
                finally:
                    context.close()
                print('OK',width,case.__name__,flush=True)
        browser.close()

def previews():
    """Capture two synthetic README examples, separate from timed tests."""
    global p
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch()
        for w,h in ((1366,920),(375,812)):
            mobile=w<800
            context=browser.new_context(offline=True,viewport={'width':w,'height':h},
                has_touch=mobile,is_mobile=mobile,timezone_id='Asia/Shanghai')
            p=context.new_page()
            p.goto(URL)
            assert store() is None
            open_review(p)
            if mobile:
                p.clock.install(time='2026-12-15T16:47:56+08:00')
                p.clock.pause_at('2026-12-15T16:48:00+08:00')
                click('clock')
                p.check('#use-demo')
                field('round').fill('1')
                click('clock-start')
                for ms in (7860,190,110):
                    p.clock.fast_forward(ms)
                    p.tap(ACTION('clock-mark'))
                p.clock.fast_forward(240)
                assert [m['ms'] for m in store()['heats'][0]['marks']]==[7860,8050,8160]
            else:
                search('T-023')
                p.locator('#query').blur()
                assert p.locator('.choice').count()==2
            bounds()
            p.screenshot(path=ROOT / ('preview-timer.png' if mobile else 'preview-review.png'),
                animations='disabled',full_page=not mobile)
            context.close()
        browser.close()

if __name__=='__main__':
    if sys.argv[1:]==['previews']: previews()
    else: run()
