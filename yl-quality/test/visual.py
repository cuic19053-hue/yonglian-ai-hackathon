"""Offline visual acceptance. Run with Python Playwright from this directory's parent."""
from tempfile import TemporaryDirectory
import sys
from browser import Demo, ROOT, KEY, sync_playwright

OUT = ROOT / '验收' / '证据追溯'
SIZES = [(1440, 960), (390, 844)]
# Use existing business rules for the isolated fixture. Pick two lots from the live seed.
SETUP = """key=>{
  const C=YL,s=C.seed()
  const t=s.tickets.find(x=>!x.closed && C.gaps(x).length && C.recurrence(s,x).latest)
  const a=s.batches[t.batch], prior=C.recurrence(s,t).latest
  const b=C.batchesOf(s,a.vendor).find(x=>x!==a && x.sku===a.sku && x.id!==prior.batch && !C.inspect(s,x).errors)
  const p={actor:'演示品控',note:'模拟授权清单 AZ-28',confirm:true}
  const next=C.addToComplaint(s,t,{...p,batch:b.id},'10:12')
  C.verify(s,next,0,{actor:'演示采购',result:'核实正常',note:b.route[0]})
  C.verify(s,next,1,{actor:'演示品控',result:'待补证',note:'核对报告所列批号',owner:'品控值班员'})
  C.shareCredential(s,a,[b.id],p)
  const report=x=>x.docs.find(d=>d.type==='检测报告')
  C.updateDoc(s,b,'检测报告',{...report(b),actor:p.actor,batch:a.id})
  for(const x of [a,b])C.review(s,'batch',x.id,{...p,result:C.blocks(s,x).length?'退回补正':'模拟通过'})
  localStorage.setItem(key,JSON.stringify(s))
  return {a:a.id,b:b.id,first:t.id,second:next.id,old:a.docs.find(d=>d.type==='主体资质').no,
    reports:[report(a),report(b)],gap:C.gaps(t)[0].i,previous:prior.plan.prevent,
    same:C.recurrence(s,t).same.length,similar:C.recurrence(s,t).prior.length}
}"""


def shot(d, name):
    d.fits()
    d.p.screenshot(path=OUT / f'{name}-{d.p.viewport_size["width"]}.png')


def setup(d):
    info = d.p.evaluate(SETUP, KEY)
    print(info['a'], info['b'], info['old'], info['similar'], info['same'])
    d.p.reload()
    d.click('choose',info['first'])
    d.p.wait_for_timeout(420)
    return info


def before(d, info):
    d.click('ticket',info['second'],'.siblings')
    assert info['b'] in d.L('.traceTitle').inner_text()
    d.click('ticket',info['first'],'.siblings')
    d.click('verify',info['gap'],'.chain')
    d.click('copyRoute')
    d.submit(actor='仓储甲',result='核实正常')
    d.click('batch',info['a'])
    d.click('doc',0)
    d.submit(action='共同换证',no='ZZ-NEW-28',expires='2027-12-28',source='已核对',actor='证照甲',note='授权续期 AZ-29')
    d.submit(confirm=True)
    assert '需复审' in d.L('.dossier').inner_text()
    assert '共同换证' in d.hand(info['b'])
    d.click('ticket',info['first'],'.dossier')
    d.p.evaluate('window.scrollTo(0,0)')
    shot(d,'before-renewed')


def frames(d, trigger, area, name, times):
    # Sample the actual Web Animations timeline at fixed offsets, independently of host rendering speed.
    count=d.p.evaluate("""selector=>{
      document.querySelector(selector).click()
      window.samples=document.getAnimations().filter(a=>!(a instanceof CSSTransition))
      for (const a of samples)a.pause()
      return samples.length
    }""",trigger)
    assert count>0, name
    for ms in times:
        d.p.evaluate("t=>samples.forEach(a=>a.currentTime=t)",ms)
        d.L(area).screenshot(path=OUT / f'{name}-{d.p.viewport_size["width"]}-{ms:03}.png')
        if name in ('flow','renew'):
            offsets=d.L('.flowWire').evaluate_all("els=>els.map(x=>parseFloat(getComputedStyle(x).strokeDashoffset))")
            assert len(offsets)==2 and all((x>.99 if ms==0 else x==0 if ms>=440 else 0<x<1) for x in offsets), (ms,offsets)
    d.p.evaluate("samples.forEach(a=>a.finish())")


def after(d,info):
    p,L,click,submit=d.p,d.L,d.click,d.submit
    a,b,idx=info['a'],info['b'],info['gap']
    if d.phone:
        L('.source').filter(has_text='检测报告').tap()
    else:
        L('.source').filter(has_text='检测报告').press('Enter')
    assert L('.target.hit').count()==1 and L('.target.hit').get_attribute('data-lot')==a
    assert '独立登记' in L('.focusText').inner_text()
    source=L('.source').filter(has_text='主体资质')
    trigger=f'.source[data-id="{source.get_attribute("data-id")}"]'
    frames(d,trigger,'.evidence','flow',[0,215,435,610,820])
    assert L('.flowWire').count()==2
    assert set(L('.target.hit').evaluate_all('els=>els.map(x=>x.dataset.lot)'))=={a,b}
    click('ticket',info['second'],'.siblings')
    assert info['previous'] in L('.lastAction').inner_text()
    assert '品控值班员' in L('.taskLine').inner_text()
    assert '批号' in L('.taskLine').inner_text()
    click('ticket',info['first'],'.siblings')
    assert info['previous'] in L('.lastAction').inner_text()
    assert L('.recap b').all_inner_texts()==[str(info['similar']),str(info['same'])]
    p.evaluate("window.originalNodes=[...document.querySelectorAll('.chain .node')]")
    old=d.state()
    click('verify',idx,'.chain')
    submit('实际凭据',actor='仓储甲',result='核实正常',note='待补')
    assert old==d.state()
    click('copyRoute')
    frames(d,'#dialog [type=submit]','.trace','role',[0,190,650])
    assert p.evaluate("""i=>originalNodes.every((node,j)=>
       (node===document.querySelectorAll('.chain .node')[j])===(i!==j))""",idx)
    now=d.state()
    for t,other in zip(old['tickets'],now['tickets']):
        if t['id']==info['first']:
            assert [i for i,(x,y) in enumerate(zip(t['checks'],other['checks'])) if x!=y]==[idx]
        else:
            assert t==other
    assert old['batches']==now['batches']
    assert L('.node.todo').count()==p.evaluate("key=>YL.gaps(JSON.parse(localStorage.getItem(key)).tickets.find(x=>x.id===document.querySelector('.target.selected').dataset.id)).length",KEY)
    click('quickDoc')
    submit(action='共同换证',no='ZZ-NEW-28',expires='2027-12-28',source='已核对',actor='证照甲',note='授权续期 AZ-29')
    assert a in L('#dialog').inner_text() and b in L('#dialog').inner_text()
    assert L('#dialog .proof').count()==2
    assert now==d.state()
    frames_trigger='#dialog [type=submit]'
    d.fill(confirm=True)
    frames(d,frames_trigger,'.evidence','renew',[0,250,510,820])
    renewed=d.state()
    assert renewed['tickets']==now['tickets']
    for k,v in now['batches'].items():
        if k not in [a,b]:
            assert v==renewed['batches'][k]
    assert L('.target.hit').count()==2 and L('.target .badge').all_inner_texts()==['需复审','需复审']
    for key in [a,b]:
        previous=next(r['result'] for r in now['reviews'] if r['type']=='batch' and r['id']==key)
        assert previous in L(f'.target[data-lot="{key}"] .verdict small').inner_text()
    assert '待审 2 批' in L('.focusText').inner_text()
    p.wait_for_function("getComputedStyle(document.getElementById('toast')).opacity==='0'")
    p.evaluate('window.scrollTo(0,0)')
    shot(d,'after-renewed')
    click('openProof')
    for word in [info['old'],'ZZ-NEW-28']:
        assert word in L('#dialog').inner_text()
    click('dismiss')
    for n,key in enumerate([a,b]):
        if L('.target.selected').get_attribute('data-lot')!=key:
            click('ticket',info['second' if n else 'first'],'.siblings')
        L('.source').filter(has_text='检测报告').click()
        assert L('.target.hit').count()==1 and L('.target.hit').get_attribute('data-lot')==key
        assert info['reports'][n]==next(x for x in renewed['batches'][key]['docs'] if x['type']=='检测报告')
        assert ('批次不含' in L('.focusText').inner_text())==bool(n)
        assert '共同换证' in L('.mapWarning').inner_text()
    assert '共同换证' in d.hand(b,True)
    d.report('exportTicket',b,info['old'],'ZZ-NEW-28','报告列明批次不含')
    p.reload()
    click('choose',info['second'])
    assert '待审 2 批' in L('.focusText').inner_text()
    L('.source').filter(has_text='检测报告').click()
    p.wait_for_timeout(920)
    shot(d,'independent')
    click('batch',b,'.trace')
    click('reviewBatch')
    assert '模拟通过' not in d.field('result').inner_text()
    click('dismiss')
    click('ticket',info['second'],'.dossier')
    assert L('.target.selected').get_attribute('data-lot')==b
    p.emulate_media(reduced_motion='reduce')
    p.evaluate("""()=>{for(let i=0;i<15;i++){
      const sources=document.querySelectorAll('.source')
      sources[i%sources.length].click()
      const other=document.querySelector('.target:not(.selected)')
      other.click()
    }}""")
    source.press('Space')
    assert L('.target.selected').get_attribute('data-lot')==a
    assert L('.flowWire').count()==2
    assert p.evaluate("document.querySelector('.evidence').getAnimations({subtree:true}).length")==0
    assert p.evaluate("document.activeElement.matches('.source[aria-pressed=true]')")
    d.fits()
    if d.phone:
        click('list')
    L('#query').fill('ZZ-NEW-28')
    assert L('#ticketList .rowButton').count()>=2
    L('#query').fill('无此投诉-x123')
    assert '没有匹配' in L('#ticketList').inner_text()
    L('#query').fill('')
    p.evaluate("""key=>{
      const s=JSON.parse(localStorage.getItem(key))
      const t=s.tickets[0],b=s.batches[t.batch]
      t.title='原始问题很长'.repeat(15)
      t.customer='长客户名'.repeat(20)
      t.raw='原文'.repeat(400)
      s.vendors[b.vendor]='供应商'.repeat(30)
      b.docs.find(x=>x.type==='检测报告').no='LONG'.repeat(30)
      b.docs=b.docs.filter(x=>x.type!=='批次合格证')
      t.checks[1].note='待核对签收证明'.repeat(40)
      localStorage.setItem(key,JSON.stringify(s))
    }""",KEY)
    p.reload()
    click('choose',info['second'])
    L('.source').filter(has_text='批次合格证').click()
    assert not L('.target.hit').count() and '缺件' in L('.proofFocus').inner_text()
    d.fits()
    click('quote')
    assert len(L('.rawText').inner_text())==800
    click('dismiss')
    print('verified source, partial update, unchanged reports, two reviews, retry, old versions, exports, rapid switches, reduced motion and edge cases')


def exercise(d,info):
    stored=d.state()
    with d.ctx.expect_page() as opened:
        d.L('a.exercise').click()
    tab=opened.value
    tab.wait_for_load_state()
    assert tab.url.endswith('?demo=paired')
    assert tab.locator('.target.hit').count()==2
    assert tab.locator('.target.selected').get_attribute('data-lot')==info['a']
    gaps=tab.locator('.node.todo').count()
    assert gaps>0
    tab.locator('.taskLine button').click()
    tab.fill('#dialog [name=actor]','隔离测试')
    tab.select_option('#dialog [name=result]','核实正常')
    tab.locator('[data-act=copyRoute]').click()
    tab.locator('#dialog [type=submit]').click()
    assert tab.locator('.node.todo').count()==gaps-1
    tab.reload()
    assert tab.locator('.node.todo').count()==gaps
    tab.close()
    assert d.state()==stored
    print('verified isolated exercise from normal tab, save and reload')


def main():
    mode=sys.argv[1] if len(sys.argv)>1 else 'after'
    if mode!='after':
        raise SystemExit('Old captures belong to the original build. Use the default mode for this version.')
    OUT.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw, TemporaryDirectory(dir=ROOT) as tmp:
        browser=pw.chromium.launch(args=['--disable-gpu','--disable-software-rasterizer'])
        try:
            for w,h in SIZES:
                d=Demo(browser,w,tmp)
                d.p.set_viewport_size({'width':w,'height':h})
                shot(d, mode+'-home')
                info=setup(d)
                shot(d, mode+'-case')
                exercise(d,info)
                after(d,info)
                d.finish()
                print('verified',mode,w,h)
        finally:
            browser.close()


if __name__=='__main__':
    main()
