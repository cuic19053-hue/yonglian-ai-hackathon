"""Offline tests for interactive clock, recovery and evidence, including real tap / key events."""
import argparse
import csv
import io
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'index.html').as_uri()


def exercise(browser, width, height, capture=False):
    mobile = width < 600
    context = browser.new_context(
        offline=True, viewport={'width':width, 'height':height}, locale='zh-CN',
        has_touch=mobile, is_mobile=mobile, accept_downloads=True)
    errors = []
    def open_page():
        page = context.new_page()
        page.on('pageerror', lambda e:errors.append(str(e)))
        page.on('request',lambda r:errors.append(r.url) if r.url.startswith(('https:', 'http:')) else None)
        page.set_default_timeout(7000)
        page.goto(URL)
        return page

    p = open_page()
    loc = p.locator
    field = lambda key:loc('#dialog [name="'+key+'"]')
    def press(el):
        el.tap() if mobile else el.click()
    def act(action,value=None):
        sel = '[data-act="'+action+'"]'+('' if value is None else '[data-val="'+value+'"]')
        press(loc(sel+':visible').last)
    def save():
        press(loc('#dialog .modal-foot .primary'))
    def close():
        p.keyboard.press('Escape')
        loc('#dialog').wait_for(state='hidden')
    def database():
        return p.evaluate('JSON.parse(localStorage.getItem(Community.KEY))')
    def stamp(t):
        return p.evaluate("t=>Community.fmt(t).replace(' ','T')", t)
    def download(action):
        with p.expect_download() as info:
            act(action)
        return info.value.path().read_bytes()
    def exported(action):
        return list(csv.DictReader(io.StringIO(download(action).decode('utf-8-sig'))))
    def fits(name):
        extra = p.evaluate("""()=>[...document.querySelectorAll(
          'html,.overview,.deadlines,.time-row,.case-stages,.ledger,.shift,.page-title,dialog[open] form,dialog[open] .modal-content,.ticket-dock,.ticket-clock,.where,.phase-steps,.case-trail,.case-history,.clock-line,.owner-line,.last-record,.issue,.source-heading,.insight,.chart'
        )].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className||x.tagName,x.scrollWidth,x.clientWidth])""")
        assert not extra,(width,name,extra)
        if capture:
            folder=ROOT/'验收'/'边界'
            folder.mkdir(parents=True,exist_ok=True)
            p.screenshot(path=str(folder/f"{p.viewport_size['width']}-{name}.png"),animations='disabled')

    # Different synthetic example. Keep a full-length spot, description and dispatch note.
    start, identifier, due = p.evaluate("""()=>{
      const C=Community,d=C.seed();
      const x=C.report(d,{source:'现场上报',reporter:'巡查员 B',area:C.places[1],spot:'出入口'+ 'Z'.repeat(33),
        type:'张贴广告',text:'广告'+ 'A'.repeat(118),at:C.fmt(d.now)});
      C.change(d,x.id,{action:'指派',note:'已联系'+'甲'.repeat(197),team:C.teams[1],actor:'派单员 B',
        recipient:'组员 B',due:C.fmt(d.now+15)});
      localStorage.setItem(C.KEY,JSON.stringify(d));
      return [d.now,x.id,x.due];
    }""")
    p.reload()
    assert not loc('#warning').is_visible()
    assert p.evaluate("""()=>[...document.querySelectorAll('.overview .map .pin')].every(e=>{
      const r=e.getBoundingClientRect();
      return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2).closest('button')===e;
    })""")
    act('more-deadlines')
    assert loc('.more-deadlines').get_attribute('aria-expanded')=='true'
    search=loc('.search input')
    search.fill('组员 B')
    assert loc('#count').inner_text()=='1' and loc('.case-stages [data-val="整改中"] b').inner_text()=='1'
    fits('长点位')
    row=loc(f'.time-row[data-val="{identifier}"]')
    if mobile:
        row.tap()
    else:
        row.focus()
        p.keyboard.press('Enter')
    assert identifier in loc('#modal-title').inner_text()
    tick=loc('#ticket-tick')
    if width==390:
        for w,h in [(320,460),(375,568),(640,320),(844,390),(390,844)]:
            p.set_viewport_size({'width':w,'height':h})
            assert tick.evaluate("""e=>{
              const box=e.getBoundingClientRect();
              return box.top>=0 && box.bottom<=innerHeight && box.left>=0 && box.right<=innerWidth &&
                [[.15,.5],[.85,.5],[.5,.5]].every(([x,y])=>e.contains(
                  document.elementFromPoint(box.left+box.width*x,box.top+box.height*y)));
            }"""),(w,h,'tick button out of bounds')
            assert loc('.where b').evaluate('el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1')
            if capture and w==640:
                fits('横屏长点位')
    note='第二人复查所需的现场依据'+'W'*180
    field('note').fill(note)
    field('actor').select_option('组员 A')
    field('recipient').select_option('复查员 B')
    loc('.step-log summary').click()
    area=loc('#dialog .modal-content')
    pos=area.evaluate('e=>{e.scrollTop=(e.scrollHeight-e.clientHeight)/2;return e.scrollTop}')
    assert pos>0
    p.evaluate("""()=>{
        window.full=true; window.writes=0; window.activeForm=document.querySelector('#dialog form');
        const raw=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v) {
            if(k===Community.KEY) {
              if(window.full) throw new DOMException('quota','QuotaExceededError');
              window.writes++;
            }
            return raw.apply(this,arguments);
        };
    }""")
    press(tick)
    assert '未保存' in loc('#dialog .error').inner_text()
    assert database()['now']==start and field('note').input_value()==note
    fits('时钟保存失败')
    p.evaluate('window.full=false')
    if mobile:
        tick.tap()
    else:
        tick.focus()
        p.keyboard.press('Space')
    # Native simultaneous attempts, without Playwright waiting for the control to re-enable.
    tick.evaluate('e=>{for(let i=0;i<6;i++) e.click()}')
    p.wait_for_function("!document.querySelector('#ticket-tick').hasAttribute('aria-disabled')")
    assert database()['now']==due and p.evaluate('window.writes')==1
    assert loc('.deadline-now').inner_text()=='刚到期'
    assert row.get_attribute('data-phase')=='due'
    assert not loc('.error').is_visible()
    assert abs(area.evaluate('e=>e.scrollTop')-pos)<2
    assert field('note').input_value()==note and loc('.step-log[open]').count()==1
    fits('刚到期')
    other=open_page()
    other.locator('#clock').click()
    other.locator('[name=step]').select_option('15')
    other.locator('#dialog .primary').click()
    p.wait_for_function("document.querySelector('.deadline-now').textContent==='逾期 15 分钟'")
    assert p.evaluate("window.activeForm===document.querySelector('#dialog form')")
    assert loc('#dialog [data-step-duration]').inner_text()=='30'
    assert abs(area.evaluate('e=>e.scrollTop')-pos)<2
    assert field('note').input_value()==note and loc('.step-log[open]').count()==1
    assert row.get_attribute('data-phase')=='late'
    other.close()
    save()
    record=database()['cases'][0]
    assert record['state']=='待复查' and record['log'][-1]['lateMinutes']==15
    print('clock OK',width,'scroll',pos,'quota, retry, repeat, exact deadline, second tab')
    # The responsible person changed. Leave the filter intact, even when it now matches no cases.
    assert search.input_value()=='组员 B' and loc('#count').inner_text()=='0'
    assert identifier in loc('#saved-case').inner_text()
    assert '组员 A' in loc('#saved-case').inner_text()
    fits('移出筛选后继续跟进')
    act('follow',identifier)
    assert '复查员 B' in loc('.owner-line').inner_text()
    field('action').select_option('退回整改')
    field('actor').select_option('复查员 B')
    field('recipient').select_option('组员 B')
    # The current minute is invalid. Do not drop the review text on failure.
    field('due').fill(stamp(database()['now']))
    field('note').fill('请确认入口背面的残留广告')
    save()
    assert loc('#dialog').is_visible() and database()['cases'][0]['state']=='待复查'
    assert field('note').input_value()=='请确认入口背面的残留广告'
    field('due').fill(stamp(database()['now']+6))
    save()
    assert loc('#count').inner_text()=='1'
    act('follow',identifier)
    assert '退回原因' in loc('.last-record').inner_text()
    assert '复查员 B' in loc('.last-record').inner_text()
    assert '组员 B' in loc('.owner-line').inner_text()
    assert loc('.deadline-now').inner_text()=='剩余 6 分钟'
    press(loc('.previous-round summary'))
    assert '上轮整改反馈逾期 15 分钟' in loc('.previous-round').inner_text()
    assert note in loc('.previous-round').text_content()
    field('note').fill('已清理入口背面')
    field('actor').select_option('组员 B')
    field('recipient').select_option('复查员 A')
    save()
    act('follow',identifier)
    assert '入口背面' in loc('.last-record').inner_text() and '逾期' not in loc('.last-record').inner_text()
    press(loc('.previous-round summary'))
    assert '退回原因' in loc('.previous-round').inner_text()
    assert '上轮整改反馈逾期 15 分钟' in loc('.previous-round').inner_text()
    field('action').select_option('复查归档')
    field('actor').select_option('复查员 A')
    field('note').fill('现场复查无残留')
    save()
    assert loc('#dialog').is_visible() and database()['cases'][0]['state']=='待复查'
    field('confirm').check()
    save()
    act('follow',identifier)
    assert '确认人' in loc('.owner-line').inner_text()
    history=loc('.case-history').inner_text()
    assert history.count('提交整改回执')==2 and history.count('反馈逾期')==1
    assert all(t in history for t in ('组员 A','组员 B','复查员 B','复查员 A','现场复查无残留','入口背面'))
    assert not tick.count()
    close()
    search.fill(identifier)
    rows=exported('cases-export')
    assert len(rows)==1 and rows[0]['编号']==identifier
    assert all(t in rows[0]['处理记录'] for t in ('组员 A','组员 B','复查员 B','复查员 A','现场复查无残留'))
    act('manage')
    payload=download('backup')
    assert json.loads(payload)['cases'][0]['log'][-1]['actor']=='复查员 A'
    act('open-copy')
    loc('#archive').set_input_files({'name':'复查记录.json','mimeType':'application/json','buffer':payload})
    loc('#snapshot dl').wait_for()
    field('confirm').check()
    save()
    p.reload()
    assert '交班副本' in loc('#warning').inner_text()
    search.fill(identifier)
    act('case',identifier)
    assert history==loc('.case-history').inner_text()
    close()
    act('manage')
    act('exit-copy')
    field('confirm').check()
    save()
    print('evidence OK',width,'filtered follow-up, return/rework, CSV and JSON round trip')

    # A scheduled shift just passed its grace period. A late sign-in must not close the alert.
    shift=p.evaluate("""()=>{
      const C=Community,d=JSON.parse(localStorage.getItem(C.KEY));
      return d.shifts.filter(x=>C.shiftInfo(x,d.now).live && x.signed==null &&
        C.shiftInfo(x,d.now).outstanding.some(i=>i.key==='迟报')).sort((a,b)=>b.start-a.start)[0].id;
    }""")
    act('page','1')
    act('alarm')
    act('signin',shift)
    field('note').fill('迟补登记，待交接核对')
    save()
    block=loc(f'.shift[data-shift="{shift}"]')
    assert '补签' in block.locator('.sign-fact').inner_text()
    assert '待核实' in block.locator('.attention').inner_text()
    act('verify',shift)
    assert '不能判定离岗' in loc('.duty-caution').inner_text()
    assert '已补签' in loc('.issue').inner_text()
    assert field('result').locator('option',has_text='现场问题已处理').evaluate("o=>o.disabled && o.matches(':disabled')")
    field('result').select_option('在岗已核实')
    field('note').fill('已与点位核对交接登记')
    save()
    assert loc('#dialog').is_visible()
    field('confirm').check()
    save()
    assert not block.count()
    act('clear')
    assert '在岗已核实' in block.inner_text() and '已签到' in block.inner_text()
    act('shift-detail',shift)
    fits('迟报已核实')
    act('appeal',shift)
    field('note').fill('补充核对交接本')
    field('confirm').check()
    save()
    assert block.locator('.attention').is_visible()
    act('verify',shift)
    field('result').select_option('在岗已核实')
    field('note').fill('复核交接本')
    field('confirm').check()
    save()
    act('shift-detail',shift)
    act('undo-check',shift)
    field('note').fill('时间需再次核对')
    field('confirm').check()
    save()
    row=next(r for r in exported('shift-export') if r['班次']==shift)
    assert row['迟报']==row['待核实']=='是' and row['签到状态']=='已签到'
    assert all(t in row['现场记录'] for t in ('迟补登记','在岗已核实','登记申诉','撤销核实','时间需再次核对'))
    print('duty OK',width,shift,'late sign-in, human confirmation, appeal and undo')

    act('page','2')
    slow=p.evaluate("Community.analyze(JSON.parse(localStorage.getItem(Community.KEY))).slow")
    fits('节点积压')
    act('node-stuck')
    current=loc('.filters select[data-filter=state]')
    assert current.input_value()==slow['node']
    assert [r['工单号'] for r in exported('orders-export')]==slow['stuck']
    act('page','0')
    today=loc('.page-title .date').text_content()
    act('clock')
    field('step').select_option('1440')
    save()
    assert loc('.page-title .date').text_content()!=today
    act('page','2')
    assert current.input_value()==slow['node']
    assert [r['工单号'] for r in exported('orders-export')]==slow['ids']
    print('scope OK',width,slow['node'],len(slow['stuck']),'->',len(slow['ids']))

    # Resolve every live deadline using the real transition. Check the empty and no-match states.
    p.evaluate("""()=>{
      const C=Community,d=JSON.parse(localStorage.getItem(C.KEY));
      for (const x of d.cases.filter(x=>x.state==='整改中')) C.change(d,x.id,{action:'提交整改',note:'已完成'});
      localStorage.setItem(C.KEY,JSON.stringify(d));
    }""")
    p.reload()
    assert loc('.quiet').is_visible() and not loc('.time-row').count()
    act('clock')
    save()
    assert loc('.quiet').is_visible() and not loc('.late-link').count()
    press(loc('.quiet button'))
    assert loc('.case-stages [data-val="待复查"]').get_attribute('aria-pressed')=='true'
    search.fill('不存在的编号')
    assert loc('#count').inner_text()=='0' and loc('.empty').is_visible()
    assert all(t=='0' for t in loc('.case-stages b').all_text_contents())
    act('clear')
    assert int(loc('#count').inner_text())>0
    print('empty OK',width)
    # A business update must still block a stale form, even with the new clock-only sync.
    p.evaluate('localStorage.setItem(Community.KEY,JSON.stringify(Community.seed()))')
    p.reload()
    current=loc('.time-row').first.get_attribute('data-val')
    act('track',current)
    field('note').fill('尚未保存的现场说明')
    second=open_page()
    second.locator(f'.time-row[data-val="{current}"]').click()
    second.locator('#dialog [name=note]').fill('另一位已提交回执')
    second.locator('#dialog .primary').click()
    loc('#dialog .error').wait_for()
    previous=database()
    press(tick)
    assert loc('#dialog .error').is_visible()
    assert field('note').input_value()=='尚未保存的现场说明'
    save()
    assert database()==previous and loc('#dialog').is_visible()
    close()
    assert next(x for x in database()['cases'] if x['id']==current)['log'][-1]['text']=='另一位已提交回执'
    second.close()
    print('business update conflict OK',width)
    context.close()
    assert not errors,errors


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--capture',action='store_true')
    capture=args.parse_args().capture
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width,height in [(390,844),(1440,960),(320,640)]:
            exercise(browser,width,height,capture)
        browser.close()
