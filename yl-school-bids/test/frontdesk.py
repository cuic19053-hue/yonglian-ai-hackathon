"""Compare identical offline quotation interactions in fresh contexts, with evidence kept in test/visual."""
import argparse
import csv
import io
import json
from decimal import Decimal, ROUND_CEILING
from pathlib import Path

from playwright.sync_api import sync_playwright
import browser as ui

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test' / 'visual'
act, submit, state = ui.act, ui.submit, ui.state


def start_session(browser, width, reduced=False):
    height = 900 if width > 700 else 812
    ctx = browser.new_context(offline=True, locale='zh-CN', accept_downloads=True,
                              viewport={'width': width, 'height': height}, has_touch=width <= 700,
                              is_mobile=width <= 700, reduced_motion='reduce' if reduced else 'no-preference')
    page = ui.p = ctx.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append(r.url) if r.url.startswith('http') else None)
    page.goto((ROOT / 'index.html').as_uri())
    assert state() is None
    return page, errors


def scenario(browser, width, before):
    p, errors = start_session(browser, width)
    out = OUT / ('before' if before else 'after')
    out.mkdir(parents=True, exist_ok=True)
    observations = {}

    def shot(label):
        p.wait_for_selector('#toast', state='hidden')
        p.mouse.move(0, 0)
        p.evaluate("()=>document.fonts.ready")
        p.wait_for_timeout(850)
        issues = p.evaluate("""()=>[document.documentElement,...document.querySelectorAll(
            '.summary,.review-card,.review-banner,.bid-main,dialog[open] .modal-content, .detail-panel'
        )].filter(el=>el.clientWidth>0 && el.scrollWidth>el.clientWidth+1)
        .map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
        assert not issues, (width, label, issues)
        p.screenshot(path=str(out / f'{width}-{label}.png'))

    def inspect(label):
        entry = p.evaluate("""key=>{
          const s=JSON.parse(localStorage.getItem(key))||Biz.seed()
          const c=Biz.clientOf(s), sheet=Biz.sheet(s), r=sheet.find(x=>x.name==='西红柿')
          const b=s.bids.find(x=>x.client===s.active&&x.month===s.month)
          return {school:c.name,month:s.month,threshold:c.threshold,sku:r.id,price:r.price,cost:r.cost,qty:r.qty,
            margin:r.margin,low:r.low,summary:Biz.summary(sheet),code:Biz.costCode(s),project:b?.id,
            status:b&&Biz.quoteStatus(s,b),revision:b?.quote?.rev,pending:Biz.pendingQuotes(s).map(x=>x.bid.id),
            peer:Biz.sheet(s,'S2',s.month).find(x=>x.id===r.id).price}
        }""", ui.KEY)
        observations[label] = entry
        print(width, label, entry['school'], entry['month'], entry['code'], entry['price'], entry['cost'],
              round(entry['margin'], 2), entry['low'], entry.get('status'), entry.get('revision'))
        return entry

    initial = inspect('home')
    sku, project = initial['sku'], initial['project']
    shot('home')
    act('nav', 'bids')
    act('bid', project)
    act('link')
    submit()
    frozen = state()['bids'][0]['quote']
    act('nav', 'quote')
    act('import')
    act('sample')
    data = p.input_value('#data')
    incoming = dict(list(csv.reader(io.StringIO(data)))[1:])
    assert sku in incoming
    p.fill('#data', data + '\n' + sku + ',-1')
    assert p.is_disabled('#submit') and '重复' in p.inner_text('#preview')
    act('sample')
    assert state()['imports'] == []
    shot('preview')
    submit()
    changed = inspect('impact')
    assert changed['cost'] == Decimal(incoming[sku])*100
    assert changed['low'] and not initial['low'] and changed['price'] == initial['price']
    assert state()['bids'][0]['quote'] == frozen
    shot('impact')
    floor = (Decimal(incoming[sku])/(1-Decimal(str(changed['threshold']))/100)).quantize(
        Decimal('0.01'), rounding=ROUND_CEILING)
    act('adjust', sku)
    assert str(floor) in p.inner_text('#calc')
    act('suggest')
    assert Decimal(p.input_value('#price')) == floor
    shot('price')
    submit()
    ready = inspect('ready')
    assert not ready['low'] and ready['price'] == floor*100 and ready['peer'] == initial['peer']
    assert ready['pending'] == [project] and state()['bids'][0]['quote'] == frozen
    shot('ready')
    act('pending')
    shot('pending')
    act('close')
    act('month')
    p.fill('#monthInput', '2027-01')
    submit()
    new_month = inspect('month')
    assert new_month['pending'] == [project]
    shot('month')
    act('pending')
    act('open-bid', project)
    shot('bid')
    act('link')
    p.check('#replaceAck')
    submit()
    p.reload()
    saved = state()
    assert saved['bids'][0]['history'] == [frozen]
    assert saved['bids'][0]['quote']['rev'] == frozen['rev']+1
    assert saved['month'] == new_month['month']
    assert not errors, errors
    source = OUT / 'before' / f'{width}-data.json'
    if not before:
        assert observations == json.loads(source.read_text(encoding='utf-8'))
    (out / source.name).write_text(json.dumps(observations, ensure_ascii=False, indent=2), encoding='utf-8')
    p.context.close()
    print('PASS', width, out.name)


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('--before', action='store_true', help='only against the unmodified original')
    cli.add_argument('--width', nargs='+', type=int, default=[1440, 390])
    args = cli.parse_args()
    if args.before and (ROOT / 'workbench.js').exists():
        raise RuntimeError('Refusing to overwrite the original screenshots with the new application')
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(channel='chrome', headless=True)
        print('Chrome', chrome.version)
        for width in args.width:
            scenario(chrome, width, args.before)
        chrome.close()
