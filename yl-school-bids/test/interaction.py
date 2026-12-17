"""Isolated interaction tests of the actual file:// demo. No server or saved browser data."""
import argparse
import csv
import io
from decimal import Decimal, ROUND_CEILING
from playwright.sync_api import sync_playwright
from frontdesk import start_session, state, submit, ui, OUT

EVIDENCE = False


def capture(p, name):
    if not EVIDENCE:
        return
    folder = OUT / 'checks'
    folder.mkdir(parents=True,exist_ok=True)
    p.wait_for_selector('#toast',state='hidden')
    p.mouse.move(0,0)
    p.wait_for_timeout(250)
    p.screenshot(path=str(folder / f"{p.viewport_size['width']}-{name}.png"))


def check_layout(page, label):
    issues = page.evaluate("""()=>[document.documentElement,...document.querySelectorAll(
      '#main,.summary,.sheet,.filters,.detail-panel,.quote-title,.review-banner,.bid-main,.client-row,'+
      'dialog[open] .modal-content, dialog[open] .modal-foot,#trialLine,.quote-ref,.ref-caption,.price-flow,.gauge'
    )].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+1)
    .map(e=>[e.id||e.className,e.clientWidth,e.scrollWidth])""")
    assert not issues, (label, page.viewport_size, issues)


def trigger(p, name, item=None):
    sel = f'[data-act="{name}"]' + ('' if item is None else f'[data-id="{item}"]')
    el = p.locator(sel).first
    if p.viewport_size['width'] <= 700:
        el.tap()
    else:
        el.click()
    p.wait_for_selector('html[aria-busy]', state='detached')


def repeat_submit(p):
    p.evaluate("""()=>{const b=document.getElementById('submit');b.click();b.click()}""")
    p.wait_for_selector('html[aria-busy]', state='detached')
    p.wait_for_selector('#modal', state='hidden')


def walkthrough(chrome, width):
    p, errors = start_session(chrome, width)
    def go(name, item=None):
        trigger(p, name, item)
    data = p.evaluate("""()=>{const s=Biz.seed(),c=Biz.clientOf(s),row=Biz.sheet(s).find(r=>r.name==='西红柿')
      return {sku:row.id,price:row.price,threshold:c.threshold,month:s.month,client:c.id,
        peer:s.clients[1].id,peerPrice:Biz.sheet(s,s.clients[1].id).find(r=>r.id===row.id).price,
        bid:s.bids.find(b=>b.client===c.id&&b.month===s.month).id}}""")
    sku, bid = data['sku'], data['bid']
    assert '待关联' in p.inner_text('.ref-list')
    go('review-project', bid)
    ui.click_submit()
    assert '低毛利' in p.inner_text('#error') and state() is None
    submit()
    frozen = state()['bids'][0]['quote']
    go('import')
    # Malformed and oversized local files must not leave a previous batch ready to submit.
    for sample, expected in [(b'\xff\xfe', 'UTF-8'), (b'x' * 250001, '过大')]:
        p.set_input_files('#file', {'name': 'invalid.csv', 'mimeType': 'text/csv', 'buffer': sample})
        p.wait_for_selector('#error', state='visible')
        assert expected in p.inner_text('#error') and p.is_disabled('#submit')
    go('sample')
    lines = list(csv.reader(io.StringIO(p.input_value('#data'))))
    assert p.evaluate("""()=>document.querySelector('#trialLine .gauge-scale').getBoundingClientRect().bottom<=
      document.querySelector('.modal-foot').getBoundingClientRect().top""")
    incoming = dict(lines[1:])
    assert len(incoming) > 1 and sku in incoming
    ordered = [r for r in lines[1:] if r[0] != sku] + [[sku, incoming[sku]]]
    content = ','.join(lines[0])+'\n\n'+'\n'.join(','.join(r) for r in ordered)
    p.check('#ack')
    p.fill('#data', content+'\n'+sku+',3.21')
    assert '重复' in p.inner_text('#preview') and p.is_disabled('#submit') and not p.locator('#ack').count()
    capture(p,'duplicate')
    p.evaluate("""()=>{
      const fn=Biz.costImpact
      Biz.costImpact=(...args)=>{Biz.costImpact=fn;throw new Error('synthetic preview failure')}
    }""")
    p.set_input_files('#file',{'name':'valid.csv','mimeType':'text/csv','buffer':content.encode('utf-8')})
    p.wait_for_selector('#error',state='visible')
    assert '无法试算' in p.inner_text('#error') and 'UTF-8' not in p.inner_text('#error')
    assert p.is_disabled('#submit') and not state()['imports']
    p.fill('#data','')
    p.fill('#data', content)
    assert not p.is_checked('#ack') and not state()['imports']
    # Rapid changes leave just the final selection, with one meter and no extra writes.
    p.evaluate("""()=>{const a=[...document.querySelectorAll('.pick-cost')];for(let i=0;i<12;i++)a[i%a.length].click();a[0].click()}""")
    pick = p.locator('.pick-cost').last
    if width <= 700:
        pick.tap()
    else:
        pick.focus()
        p.keyboard.press('Enter')
    assert pick.get_attribute('aria-pressed') == 'true'
    assert p.locator('.pick-cost[aria-pressed=true]').count() == 1
    assert p.locator('.pick-cost .raw-rate').count()==len(ordered)
    assert all('→' in text for text in p.locator('.pick-cost .raw-rate').all_inner_texts())
    assert p.evaluate("""()=>document.querySelector('#trialLine').getBoundingClientRect().bottom<=
      document.querySelector('.modal-foot').getBoundingClientRect().top+1""")
    floor = (Decimal(incoming[sku])/(1-Decimal(str(data['threshold']))/100)).quantize(Decimal('0.01'), rounding=ROUND_CEILING)
    trial = p.inner_text('#trialLine')
    assert all(k in trial for k in ['西红柿', '跌破警戒线', str(floor), '1 份标书'])
    check_layout(p, 'selected raw row')
    p.check('#ack')
    repeat_submit(p)
    assert len(state()['imports']) == 1 and state()['bids'][0]['quote'] == frozen
    assert p.get_attribute('.detail-body','data-sku') == sku
    assert f'第 {len(ordered)+2} 行' in p.inner_text('.line-source')
    assert '成本复核' in p.inner_text('.quote-ref.affected')
    go('line-source')
    assert p.input_value('#impactFind') == sku
    assert p.locator('.product-school').count() == len(state()['clients'])
    go('impact-product', data['peer'])
    assert p.get_attribute('.detail-body','data-client') == data['peer']
    assert p.get_attribute('.detail-body','data-sku') == sku
    assert Decimal(p.locator('.price-flow dd').nth(1).inner_text())*100 == data['peerPrice']
    go('choose')
    go('pick', data['client'])
    go('low')
    p.fill('#search', sku)
    go('try-floor', sku)
    assert Decimal(p.input_value('#price')) == floor
    assert '恢复达标' in p.inner_text('#calc')
    p.fill('#price',str(floor-Decimal('0.01')))
    assert p.locator('#calc .gauge.under').count()==1 and p.locator('#ack').count()==1
    go('suggest')
    assert Decimal(p.input_value('#price'))==floor and '恢复达标' in p.inner_text('#calc')
    assert p.locator('#ack').count()==0
    p.keyboard.press('Escape')
    assert state()['bids'][0]['quote'] == frozen
    assert '跌破警戒线' in p.inner_text('#lineDetail')
    go('adjust',sku)
    p.fill('#price', '1.234')
    ui.click_submit()
    assert p.is_visible('#error') and state()['bids'][0]['quote'] == frozen
    p.fill('#price', str(Decimal(data['price'])/100))
    p.fill('#qty','0')
    assert '移出' in p.inner_text('#calc')
    p.keyboard.press('Escape')
    go('try-floor',sku)
    repeat_submit(p)
    assert state()['bids'][0]['quote'] == frozen and '恢复达标' in p.inner_text('#lineDetail')
    assert p.locator('.line-pinned').count() == 1 and p.locator('#table-area .empty').count() == 1
    capture(p,'pinned')
    assert '本品换版' in p.inner_text('.quote-ref.affected')
    assert p.evaluate("()=>document.activeElement.classList.contains('next-step')")
    go('export')
    p.check('#ack')
    p.select_option('#linkProject',bid)
    assert not p.is_checked('#ack') and not p.is_checked('#replaceAck')
    p.check('#ack')
    p.check('#replaceAck')
    p.select_option('#linkProject','')
    assert not p.is_checked('#ack') and not p.locator('#replaceAck').count()
    p.select_option('#linkProject',bid)
    assert not p.is_checked('#ack') and not p.is_checked('#replaceAck')
    p.keyboard.press('Escape')
    assert state()['bids'][0]['quote']==frozen and not state().get('customerFiles')
    go('review-project',bid)
    assert '西红柿' in p.locator('#versionPreview .change-row').first.inner_text()
    assert p.locator('#versionPreview .review-focus').count() == 1
    assert p.locator('#versionPreview .change-row').count() == len(incoming)
    p.locator('#versionPreview .review-focus').scroll_into_view_if_needed()
    assert p.locator('.modal-foot input[type=checkbox]:not(:checked)').count()==2
    assert p.evaluate("""()=>['ack','replaceAck','submit'].every(id=>{
      const r=document.getElementById(id).getBoundingClientRect()
      return r.top>=0&&r.bottom<=innerHeight
    })""")
    capture(p,'review')
    p.check('#ack')
    ui.click_submit()
    assert '确认新版本' in p.inner_text('#error') and state()['bids'][0]['quote'] == frozen
    check_layout(p, 'manual review')
    p.check('#replaceAck')
    repeat_submit(p)
    assert state()['bids'][0]['history'] == [frozen]
    assert 'V2' in p.inner_text('.quote-ref') and '一致' in p.inner_text('.quote-ref')
    capture(p,'version')
    go('locate-line',sku)
    go('step-month','1')
    assert 'C0' in p.inner_text('.source-button') and '模拟基准' in p.inner_text('.line-source')
    assert state()['month'] != data['month'] and state()['month'] not in state()['pricing']
    assert '没有在册标书' in p.inner_text('.ref-list')
    go('step-month','-1')
    assert 'C1' in p.inner_text('.source-button') and state()['month'] == data['month']
    p.reload()
    assert state()['bids'][0]['history'] == [frozen] and state()['bids'][0]['quote']['rev'] == frozen['rev']+1
    assert f'第 {len(ordered)+2} 行' in p.inner_text('.line-source')
    assert '没有匹配' in ui.hand('西红柿')
    assert not errors, errors
    p.context.close()
    print('PASS', width, 'walkthrough')


def controls(chrome, width):
    p, errors = start_session(chrome, width, reduced=True)
    def go(name, item=None):
        trigger(p, name, item)
    def assert_selected(sku):
        assert p.get_attribute('.detail-body','data-sku') == sku
        assert p.locator('.line-button[aria-pressed="true"]').count() == 1
        assert p.get_attribute('.current-line','data-sku') == sku
    ids = p.evaluate("()=>Biz.sheet(Biz.seed()).map(r=>r.id)")
    p.locator('.line-button').first.focus()
    p.keyboard.press('ArrowDown')
    assert_selected(ids[1])
    p.locator('.line-button').first.focus()
    p.keyboard.press('ArrowUp')
    assert_selected(ids[1])
    p.locator('.line-button').last.focus()
    p.keyboard.press('ArrowDown')
    assert_selected(ids[10])
    p.keyboard.press('ArrowRight')
    assert p.evaluate("()=>document.activeElement.id") == 'lineDetail'
    p.keyboard.press('ArrowLeft')
    assert p.evaluate("()=>document.activeElement.dataset.id") == ids[10]
    p.keyboard.press('ArrowUp')
    assert_selected(ids[9])
    go('step-line',1)
    assert_selected(ids[10])
    go('step-line',-1)
    assert_selected(ids[9])
    go('select-line',ids[5])
    if width<=959:
        go('sheet-focus')
    else:
        p.keyboard.press('ArrowRight')
        p.keyboard.press('ArrowLeft')
    assert p.evaluate("()=>document.activeElement.dataset.id") == ids[5]
    p.fill('#search','this term is absent')
    assert p.locator('.empty-detail').count() == 1
    assert not p.locator('[data-act=review-project]').count()
    assert p.locator('#table-area .empty').count() == 1
    check_layout(p,'empty')
    go('clear')
    assert_selected(ids[0])
    go('import')
    go('sample')
    p.locator('.pick-cost').first.focus()
    p.keyboard.press('ArrowDown')
    assert p.locator('.pick-cost').nth(1).get_attribute('aria-pressed') == 'true'
    p.keyboard.press('ArrowUp')
    assert p.locator('.pick-cost').first.get_attribute('aria-pressed') == 'true'
    motion_count = p.evaluate("""()=>{const el=document.querySelector('.pick-cost');el.click()
      return document.getAnimations().filter(a=>a.effect.target.closest('#trialLine')).length}""")
    assert not motion_count and '跌破警戒线' in p.inner_text('#trialLine')
    submit()
    go('try-floor',ids[0])
    assert '恢复达标' in p.inner_text('#calc')
    assert not p.evaluate("()=>document.getAnimations().length")
    p.keyboard.press('Escape')
    go('import')
    go('sample')
    assert not p.locator('#ack').count() and p.is_disabled('#submit')
    assert '无需再次导入' in p.inner_text('#preview')
    p.fill('#data',ids[0]+',4.60')
    assert '恢复达标' in p.inner_text('#trialLine')
    p.emulate_media(reduced_motion='no-preference')
    p.wait_for_function("()=>!matchMedia('(prefers-reduced-motion: reduce)').matches")
    live = p.evaluate("""()=>{document.querySelector('.pick-cost').click()
      return document.querySelector('#trialLine .gauge-pin').getAnimations()
        .filter(x=>x.effect.getKeyframes().some(f=>f.left!=null)).length}""")
    assert live == 1
    p.emulate_media(reduced_motion='reduce')
    p.wait_for_function("()=>!document.getAnimations().length")
    assert '恢复达标' in p.inner_text('#trialLine')
    p.keyboard.press('Escape')
    go('month')
    p.fill('#monthInput','2020-01')
    submit()
    assert p.locator('[data-act=step-month][data-id="-1"]').is_disabled()
    go('month')
    p.fill('#monthInput','2099-12')
    submit()
    assert p.locator('[data-act=step-month][data-id="1"]').is_disabled()
    assert not errors, errors
    p.context.close()
    print('PASS',width,'controls')


def bulk(chrome, width):
    p, errors = start_session(chrome, width)
    def go(name, item=None):
        trigger(p, name, item)
    # Synthetic extra projects, no modification to the catalogue or the user's archive.
    case=p.evaluate("""key=>{
      const s=Biz.seed(),b=s.bids[0],rows=Biz.sheet(s)
      const sibling=Biz.createBid('WB-2','模拟二期采购',b.client,'乙','2026-12-18','2026-12-20','2026-12-21','',b.month)
      const future=Biz.createBid('WB-3','模拟次月采购',b.client,'丙','2027-01-18','2027-01-19','2027-01-20','','2027-01')
      s.bids.push(sibling,future)
      for(const x of [b,sibling,future])Biz.linkBid(s,x.id,x.client,x.month,true)
      localStorage.setItem(key,JSON.stringify(s))
      const target=rows.at(-3)
      const csv=rows.map((r,i)=>r.id+','+Biz.money(r.id===target.id?r.price+21:r.cost+1+i%29)).join('\\n')
      return {csv,sku:target.id,name:target.name,n:rows.length,month:b.month,first:b.id,second:sibling.id,future:future.id}
    }""",ui.KEY)
    p.reload()
    original=state()
    go('import')
    p.set_input_files('#file',{'name':'200.csv','mimeType':'text/csv','buffer':case['csv'].encode('utf-8')})
    p.wait_for_selector('#ack')
    buttons=p.locator('.pick-cost')
    assert buttons.count()==case['n']
    target=buttons.nth(case['n']-3)
    if width<=700:
        target.tap()
    else:
        target.click()
    assert case['name'] in p.inner_text('#trialLine') and '2 份标书' in p.inner_text('#trialLine')
    submit()
    assert p.get_attribute('.detail-body','data-sku')==case['sku']==p.get_attribute('.current-line','data-sku')
    assert p.locator('.quote-ref.affected').count()==2 and p.get_attribute('.quote-ref.affected','data-project')==case['second']
    capture(p,'bulk')
    assert state()['bids']==original['bids']
    go('try-floor',case['sku'])
    submit()
    go('review-project',case['second'])
    assert p.locator('.diff .change-row').count()==case['n']
    assert case['sku'] in p.locator('.diff .change-row').first.inner_text()
    p.check('#replaceAck')
    submit()
    assert p.locator('.quote-ref.affected').count()==1
    assert p.get_attribute('.quote-ref.affected','data-project')==case['first']
    assert state()['bids'][-1]==original['bids'][-1] and state()['bids'][0]==original['bids'][0]
    go('step-month',1)
    assert p.get_attribute('.detail-body','data-sku')==case['sku']
    assert p.locator('.quote-ref').count()==1 and p.get_attribute('.quote-ref','data-project')==case['future']
    assert case['month'] in p.inner_text('.review-banner') and 'V1' in p.inner_text('.review-banner')
    go('inspect-project',case['future'])
    assert '已关联' in p.inner_text('.linked')
    earliest=p.get_attribute('[data-act=first-due]','data-id')
    go('first-due')
    assert earliest==p.get_attribute('.bid-item.chosen','data-id')
    assert p.evaluate('()=>document.activeElement.classList.contains("bid-main")')
    check_layout(p,'first due')
    p.reload()
    assert state()['bids'][-2]['history']==[original['bids'][-2]['quote']]
    assert state()['bids'][-1]==original['bids'][-1]
    assert not errors, errors
    p.context.close()
    print('PASS',width,'bulk',case['sku'],case['n'])


def long_labels(chrome, width):
    p, errors = start_session(chrome, width)
    p.evaluate("""key=>{
      const s=Biz.seed(),b=s.bids[0]
      s.clients[0].name='合成学校东校区与产业园联合办学采购供应示例学校后勤中心'
      b.name='合成学校后勤保障中心第一学期食堂蔬菜、鲜肉与粮油配送及应急保障服务采购项目第二标段'
      b.owner='演示负责人ABCDEFGHIJKLMN'
      Biz.linkBid(s,b.id,b.client,b.month,true)
      Biz.adjust(s,'YR-001','0.01',10000,'99999.99')
      localStorage.setItem(key,JSON.stringify(s))
    }""",ui.KEY)
    p.reload()
    assert not p.is_visible('#warning')
    assert '超过可填上限' in p.inner_text('#lineDetail')
    assert not p.locator('[data-act=try-floor]').count()
    assert 'ABC' in p.inner_text('.ref-list')
    check_layout(p,'long labels')
    trigger(p,'desk-adjust','YR-001')
    assert p.locator('[data-act=suggest]').is_disabled()
    check_layout(p,'price limit')
    trigger(p,'close')
    trigger(p,'review-project','B1')
    check_layout(p,'long project')
    trigger(p,'close')
    trigger(p,'nav','clients')
    check_layout(p,'long customer')
    trigger(p,'nav','bids')
    check_layout(p,'long bid')
    assert not errors, errors
    p.context.close()
    print('PASS',width,'long_labels')


def many_projects(chrome, width):
    p,errors=start_session(chrome,width)
    if width>700:
        p.set_viewport_size({'width':1280,'height':720})
    p.evaluate("""key=>{
      const s=Biz.seed(),b=s.bids[0]
      for(let i=1;i<=7;i++)s.bids.push({...structuredClone(b),name:'模拟食材采购第 '+(i+1)+' 标段',id:'P'+i})
      for(const x of s.bids.filter(x=>x.client===s.active))Biz.linkBid(s,x.id,x.client,x.month,true)
      Biz.importCosts(s,'YR-001,5.85')
      localStorage.setItem(key,JSON.stringify(s))
    }""",ui.KEY)
    p.reload()
    p.select_option('#limit','200')
    p.locator('.line-button').nth(80).scroll_into_view_if_needed()
    rows=p.locator('.quote-ref .next-step')
    assert rows.count()==8
    rows.last.focus()
    box=rows.last.bounding_box()
    assert 0<=box['y']<=p.viewport_size['height']-box['height'],box
    assert p.locator('.ref-list').evaluate('e=>e.scrollTop>0')
    capture(p,'projects')
    p.keyboard.press('Enter')
    assert '第 8 标段' in p.inner_text('.review-project')
    p.keyboard.press('Escape')
    assert state()['bids'][-1]['quote']['rev']==1
    trigger(p,'select-line','YR-002')
    assert p.locator('.ref-list').evaluate('e=>e.scrollTop===0')
    check_layout(p,'many visible projects')
    assert not errors, errors
    p.context.close()
    print('PASS',p.viewport_size,'many_projects')


def resize(chrome, width):
    p,errors=start_session(chrome,width)
    trigger(p,'select-line','YR-002')
    sizes=[(1440,900),(1280,720),(1100,768),(960,720),(959,920),(820,1050),
           (768,1024),(701,850),(700,750),(568,320),(414,896),(390,812),
           (375,667),(360,740),(320,568),(1440,900)]
    for w,h in sizes:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_function("""()=>document.querySelector('.desk-body').firstElementChild.matches(
          innerWidth<=959?'.detail-panel':'.sheet')""")
        assert p.get_attribute('.detail-body','data-sku')=='YR-002'
        check_layout(p,'resize')
        table=p.locator('#table-area .scroll')
        assert table.evaluate('el=>el.scrollWidth<=el.clientWidth+1'), (w,h,'normal table')
    p.context.close()
    assert not errors, errors
    print('PASS resize',len(sizes),'viewports')


if __name__=='__main__':
    scenarios=[walkthrough,controls,bulk,long_labels,many_projects,resize]
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true',help='save extra interaction checks under test/visual/checks')
    parser.add_argument('checks',nargs='*',help='optional test name(s)')
    args=parser.parse_args()
    EVIDENCE=args.evidence
    if set(args.checks)-{f.__name__ for f in scenarios}:
        parser.error('unknown scenario')
    with sync_playwright() as pw:
        chrome=pw.chromium.launch(channel='chrome',headless=True)
        print('Chrome',chrome.version)
        for scenario in scenarios:
            if args.checks and scenario.__name__ not in args.checks:
                continue
            for width in ([1440] if scenario==resize else [1440,390,320] if scenario==long_labels else [1440,390]):
                scenario(chrome,width)
        chrome.close()
