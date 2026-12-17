"""Offline file acceptance using only synthetic data. Run with python -B -X utf8 test/transit_browser.py."""
import os
from tempfile import TemporaryDirectory
from browser import Demo, ROOT, KEY, TICKET, BATCH, sync_playwright

OUT = ROOT / '验收' / '换证预演'


def run_case(d, width):
    page, L = d.p, d.L
    page.set_default_timeout(20000)
    page.set_viewport_size({'width': width, 'height': 1000 if width > 800 else 844})
    assert page.url == (ROOT / 'index.html').as_uri()
    assert d.state() is None
    if d.phone:
        d.click('choose', TICKET)
    entry = '[data-act=transit]'
    d.click('transit', BATCH, '.detail')
    trip = lambda cmd: L(f'#dialog [data-trip="{cmd}"]')
    row = lambda lot: L(f'.tripRow[data-lot="{lot}"]')
    summary = L('#tripSummary')
    assert trip('download').is_disabled()
    trip('mode').last.click()
    assert '转交 4 / 6 批' in summary.inner_text()
    assert '多查 2 批（ZT-01、ZT-06），漏查 0 批' in summary.inner_text()
    assert '多查 1 批（ZT-06），漏查 1 批（ZT-05）' in summary.inner_text()
    assert L('.tripDecision').all_inner_texts() == ['生效前','拟核新证','拟核新证','范围缺口','待核实','独立用证']
    assert '番茄' in row('ZT-04').inner_text() and '采购补' in row('ZT-05').inner_text()
    d.fits()
    if width > 800:
        page.screenshot(path=OUT / '12-18.png')
    trip('next').click()
    assert '转交 3 / 6 批' in summary.inner_text()
    assert 'ZT-02 拟核新证 → 生效前' in summary.inner_text()
    assert L('.tripChanged').get_attribute('data-lot') == 'ZT-02'
    assert L('.tripRow[data-lot]').evaluate_all("""rows=>rows.every(row=>{
        const a=row.querySelector('.tripArrival input').getBoundingClientRect()
        const b=row.querySelector('button').getBoundingClientRect()
        return row.children.length===5 && (a.right<=b.left || a.left>=b.right || a.bottom<=b.top || a.top>=b.bottom)
    })""")
    d.fits()
    if width > 800:
        page.screenshot(path=OUT / '12-19.png')
    elif width == 375:
        row('ZT-04').scroll_into_view_if_needed()
        page.screenshot(path=OUT / '375.png')
    with page.expect_download() as dl:
        trip('download').click()
    path = (OUT if width > 800 else d.tmp) / '交接单-12-19.txt'
    dl.value.save_as(path)
    txt = path.read_text('utf-8-sig')
    for value in ['六批演练','ZZ-NEXT','ZZ-261215-01 R2','转交 3 批','ZT-02','ZT-05','供应商管理补证','2026-12-19','授权','不认定法规效力']:
        assert value in txt, value
    assert txt.count('人工意见') == 6
    assert d.state() is None
    d.click('dismiss')
    d.click('transit', BATCH, '.detail')
    assert d.field('effective').input_value() == '2026-12-19'
    trip('prev').click()
    d.fill(effective='')
    assert trip('download').is_disabled() and '有效的拟生效日' in summary.inner_text()
    assert not any(L('.tripDecision').all_inner_texts())
    d.fill(effective='2026-12-18', scope='、 ')
    assert trip('download').is_disabled() and '适用范围' in summary.inner_text()
    d.fill(scope='上海青、番茄')
    assert row('ZT-04').locator('.tripDecision').inner_text() == '拟核新证'
    row('ZT-05').locator('input').fill('2026-12-17')
    assert row('ZT-05').locator('.tripDecision').inner_text() == '生效前'
    row('ZT-06').locator('select').select_option('关系待核')
    assert '核实原件与引用关系' in row('ZT-06').inner_text()
    assert d.state() is None
    d.click('dismiss')
    # Build a real shared group through the existing UI in the isolated browser.
    d.click('batch', BATCH)
    d.click('doc', 0)
    d.submit(scope='上海青、番茄', actor='模拟经办', source='已核对')
    d.click('share')
    for lot in ['YR-261214-03','YR-261202-01']:
        L(f'#dialog input[value="{lot}"]').check()
    d.submit(actor='模拟采购', note='模拟台账 A-2', confirm=True)
    stored = page.evaluate('key=>localStorage.getItem(key)', KEY)
    assert stored and len(d.state()['credentialEvents']) == 1
    d.click('transit', BATCH, '.dossier')
    assert 'GZ-1' in L('.tripSource').inner_text()
    assert d.field('registered').locator('option').count() == 4
    trip('all').click()
    assert L('.tripArrival input').evaluate_all("els=>els.every(el=>!el.value)")
    assert '转交 3 / 4 批' in summary.inner_text()
    assert TICKET in row(BATCH).inner_text()
    assert '独立用证' in row('YR-261121-01').inner_text()
    d.fill(effective='2026-12-18', scope='上海青', ref='模拟运单 W-55', no='NEW-19')
    for ident, eta in [(BATCH,'2026-12-17'),('YR-261214-03','2026-12-18'),('YR-261202-01','2026-12-20')]:
        row(ident).locator('input').fill(eta)
    assert '转交 2 / 4 批' in summary.inner_text()
    assert '登记共用' in row('YR-261214-03').inner_text() and '补证' in row('YR-261214-03').inner_text()
    L('.tripEditor summary').click()
    d.fill(newId=BATCH.lower())
    trip('add').click()
    assert '重复' in L('#tripAddError').inner_text()
    d.fill(newId='arr-9', sku='tom', use='拟用原证')
    trip('add').click()
    assert '待核实' in row('ARR-9').inner_text()
    row('ARR-9').locator('input').fill('2026-12-22')
    assert '范围缺口' in row('ARR-9').inner_text()
    if width > 800:
        page.screenshot(path=OUT / '台账与临时批次.png')
    row('ARR-9').locator('button').click()
    assert '转交 2 / 4 批' in summary.inner_text()
    assert page.evaluate('key=>localStorage.getItem(key)', KEY) == stored
    page.keyboard.press('Escape')
    d.click('transit', BATCH, '.dossier')
    assert '转交 2 / 4 批' in summary.inner_text()
    page.reload()
    if d.phone:
        d.click('choose', TICKET)
    L('.detail '+entry).click()
    assert trip('download').is_disabled() and not L('.tripRow').count()
    assert page.evaluate('key=>localStorage.getItem(key)', KEY) == stored
    d.fits()
    print('PASS', width, 'file://, both entries, 4/6 -> 3/6, TXT, invalid input, group + temporary, unchanged storage, reload')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=ROOT) as tmp:
        for key in ('TMPDIR','TMP','TEMP'):
            os.environ[key] = tmp
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=['--disable-gpu','--disable-software-rasterizer'])
            try:
                print('Chromium', browser.version)
                for width in (1440,375,320):
                    d = Demo(browser, width, tmp)
                    run_case(d, width)
                    d.finish()
            finally:
                browser.close()


if __name__ == '__main__':
    main()
