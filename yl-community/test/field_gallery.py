"""Verify offline before/after pairs, captured frame sizes, playback and keyboard seeking."""
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = (Path(__file__).resolve().parents[1]/'验收'/'对照.html').as_uri()


def run(browser):
    for w,h in ((1440,960),(390,844),(320,640)):
        ctx=browser.new_context(offline=True,viewport={'width':w,'height':h},
            is_mobile=w<600,has_touch=w<600,reduced_motion='reduce' if w==320 else 'no-preference')
        p=ctx.new_page()
        errors=[]
        p.on('requestfailed',lambda r:errors.append(r.url))
        p.on('request',lambda r:errors.append(r.url) if not r.url.startswith('file:') else None)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(5000)
        p.goto(URL)
        def fits():
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def ready(sel):
            p.wait_for_function("""s=>{
              const img=document.querySelector(s);
              return img.complete && img.naturalWidth>0 && img.currentSrc===img.src;
            }""",arg=sel)
            return p.locator(sel).evaluate("""async img=>{
              await img.decode();
              return [img.naturalWidth,img.naturalHeight];
            }""")
        L=p.locator
        press=lambda el: el.tap() if w<600 else el.click()
        for name,size in (('桌面',[1440,960]),('手机',[390,844])):
            press(L('#compare'))
            ready('#before img')
            ready('#after img')
            press(L('[data-size="'+name+'"]'))
            ready('#before img')
            ready('#after img')
            assert L('#scene option').count()==10
            for i in range(10):
                L('#scene').select_option(str(i))
                assert ready('#before img')==ready('#after img')==size
                assert L('#before img').get_attribute('src')[3:]==L('#after img').get_attribute('src')[3:]
                fits()
            press(L('#motion'))
            frames=p.evaluate('n=>window.patrolFrames[n]',name)
            assert len(frames)>2 and frames[0]['ms']==0
            assert all(b['ms']>=a['ms'] for a,b in zip(frames,frames[1:]))
            dims=[390 if name=='手机' else 616,610]
            assert ready('#still img')==dims
            p.wait_for_function("getComputedStyle(document.querySelector('#still img')).visibility==='visible'")
            fits()
            assert L('#frame').input_value()=='0'
            for i,row in enumerate(frames):
                if i:
                    L('#frame').press('ArrowRight')
                assert ready('#still img')==dims
                assert L('#still img').get_attribute('src')=='动效/'+name+'/'+row['name']
            press(L('#prevFrame'))
            assert L('#frame').input_value()==str(len(frames)-2)
            press(L('#nextFrame'))
            L('#speed').select_option('1')
            press(L('#play'))
            assert L('#play').inner_text()=='暂停'
            p.wait_for_function("document.querySelector('#play').innerText==='播放'")
            assert L('#frame').input_value()==str(len(frames)-1)
            assert not errors,errors
            print('OK',w,name,'10 pairs,',len(frames),'frames, keyboard and playback')
        press(L('.edges summary'))
        fits()
        assert p.evaluate("""async ()=>{
          const sources=document.querySelectorAll('.edges a');
          for (const link of sources) {
            const img=new Image(); img.src=link.href;
            await img.decode();
          }
          return sources.length;
        }""")==6
        assert not errors,errors
        ctx.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch()
        run(b)
        b.close()
