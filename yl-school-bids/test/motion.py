"""Sample real DOM animations on the browser timeline. No network, video library or app test mode."""
import json
from playwright.sync_api import sync_playwright
from frontdesk import start_session, OUT, submit, state
from interaction import trigger

TARGET = OUT / 'motion'
TIMES = {
    'select': list(range(0, 651, 50)),
    'adopt': list(range(0, 651, 50)),
    'guide': list(range(0, 1051, 50)),
    'month': list(range(0, 351, 50)),
}


def arm(p):
    p.evaluate("""()=>{window.sampling=true;window.clips=[]}""")


def frames(p, width, scene, selector):
    target = p.locator(selector)
    target.scroll_into_view_if_needed()
    p.evaluate("""async sel=>{
      await document.fonts.ready
      for (const a of document.querySelector(sel).getAnimations({subtree:true})) {
        if(!window.clips.includes(a)){
          a.pause()
          a.currentTime=0
          window.clips.push(a)
        }
      }
      window.sampling=false
    }""",selector)
    track = p.evaluate("""()=>clips.map(a=>[a.effect.target.classList.value,a.effect.getComputedTiming().endTime])""")
    assert track and max(t for _,t in track) <= TIMES[scene][-1], (scene,track)
    trace=[]
    for i,t in enumerate(TIMES[scene]):
        data=p.evaluate("""async ([sel,t])=>{
          for(const a of clips)a.currentTime=t
          await new Promise(done=>requestAnimationFrame(done))
          const root=document.querySelector(sel)
          const rail=root.querySelector('.gauge-track')
          if(!rail)return {time:t,opacity:getComputedStyle(root.querySelector('.source-button')).opacity}
          const rect=el=>el.getBoundingClientRect()
          const pin=rect(rail.querySelector('.gauge-pin')),box=rect(rail)
          const row=root.querySelector('.quote-ref.affected')
          return {time:t,start:Number(rail.dataset.start),finish:Number(rail.dataset.end),
            position:Number((100*(pin.x+pin.width/2-box.x)/box.width).toFixed(3)),
            line:parseFloat(rail.style.getPropertyValue('--limit')),
            status:root.querySelector('.crossing').innerText,
            color:getComputedStyle(rail.querySelector('.gauge-pin')).color,
            background:row?getComputedStyle(row).backgroundColor:''}
        }""",[selector,t])
        trace.append(data)
        filename=str(TARGET / f'{width}-{scene}-{i:02d}.png')
        if scene=='month':
            top=target.bounding_box()['y']-8
            summary=p.locator('.summary').bounding_box()
            p.screenshot(path=filename,clip={'x':0,'y':top,'width':width,
                         'height':summary['y']+summary['height']-top+8},animations='allow')
        else:
            target.screenshot(path=filename,animations='allow',caret='hide',timeout=8000)
    p.evaluate("""()=>{for(const a of clips)a.finish();window.clips=[]}""")
    if scene=='month':
        assert float(trace[0]['opacity'])<1 and float(trace[-1]['opacity'])==1
    else:
        first,last=trace[0],trace[-1]
        assert abs(first['start']-first['position'])<.08 and abs(last['finish']-last['position'])<.08
        assert (first['start']-first['line'])*(first['finish']-first['line'])<0
        assert first['color']!=last['color']
        values=[x['position'] for x in trace]
        assert values==sorted(values,reverse=scene=='select') and len(set(values))>=8
        if scene=='guide':
            assert len(set(x['background'] for x in trace))>=4
            assert trace[0]['background']==trace[9]['background']==trace[-1]['background']
    print(width,scene,len(trace),[x.get('position',x.get('opacity')) for x in trace])
    return trace


def collect(chrome,width):
    p,errors=start_session(chrome,width)
    # Freeze the native animations at creation, including those started after an async Web Lock.
    p.evaluate("""()=>{
      const animate=Element.prototype.animate
      Element.prototype.animate=function(...args){
        const a=animate.apply(this,args)
        if(window.sampling){
          a.pause()
          a.currentTime=0
          window.clips.push(a)
        }
        return a
      }
    }""")
    trace={}
    sku=p.evaluate("()=>Biz.sheet(Biz.seed()).find(r=>r.name==='西红柿').id")
    trigger(p,'review-project','B1')
    submit()
    old=state()['bids'][0]['quote']
    trigger(p,'import')
    trigger(p,'sample')
    p.locator('.pick-cost').nth(1).click()
    p.wait_for_timeout(650)
    arm(p)
    p.locator('.pick-cost').filter(has_text='西红柿').click()
    p.mouse.move(0,0)
    trace['select']=frames(p,width,'select','.import-compare')
    submit()
    trigger(p,'adjust',sku)
    arm(p)
    trigger(p,'suggest')
    p.mouse.move(0,0)
    trace['adopt']=frames(p,width,'adopt','#calc')
    arm(p)
    submit()
    p.wait_for_selector('#toast',state='hidden')
    p.mouse.move(0,0)
    trace['guide']=frames(p,width,'guide','#lineDetail')
    assert state()['bids'][0]['quote']==old
    arm(p)
    trigger(p,'step-month',1)
    p.wait_for_selector('#toast',state='hidden')
    p.mouse.move(0,0)
    trace['month']=frames(p,width,'month','.quote-title')
    assert not errors,errors
    p.context.close()
    return trace


if __name__=='__main__':
    TARGET.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        chrome=pw.chromium.launch(channel='chrome',headless=True)
        all_traces={width:collect(chrome,width) for width in [1440,390]}
        (TARGET/'timeline.js').write_text('window.timeline='+json.dumps(all_traces,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print('PASS',chrome.version,'frames',sum(len(t) for t in TIMES.values())*len(all_traces))
        chrome.close()
