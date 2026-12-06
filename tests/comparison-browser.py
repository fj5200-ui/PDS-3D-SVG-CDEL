"""Real catalogue comparison, controls, layout and lifecycle regressions."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, shutil
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results';OUT.mkdir(exist_ok=True)
report={'version':'2.8.0','checks':[],'errors':[],'performance':[]}
def check(name,condition,**evidence):
 report['checks'].append({'name':name,'passed':bool(condition),**evidence});assert condition,(name,evidence)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('PDS_CHROMIUM') or shutil.which('chromium'),headless=True,args=['--no-sandbox']);report['browser']=browser.version
 page=browser.new_page(viewport={'width':1200,'height':900});page.on('pageerror',lambda e:report['errors'].append(str(e)))
 page.set_content((ROOT/'index.html').read_text(),wait_until='load');page.select_option('#motion-mode','full')
 for section in ('ui','domain','cms','android','icons','assets','extension','motion','media'):
  page.evaluate('s=>PDSCatalog.selectSection(s)',section)
  ids=page.evaluate("[...document.querySelectorAll('[id]')].map(x=>x.id)")
  check('unique gallery IDs '+section,len(ids)==len(set(ids)))
 page.evaluate("PDSCatalog.selectSection('icons')");page.evaluate("PDSCatalog.detail('py-06-01-book','svg')");page.locator('#dcompare').click();page.locator('#dplay').click();page.wait_for_timeout(260)
 panes=page.evaluate('''()=>[...document.querySelectorAll('#detail-stage .detail-pane')].map(p=>({theme:p.dataset.theme,tracks:p.getAnimations({subtree:true}).length,time:Math.max(0,...p.getAnimations({subtree:true}).map(a=>a.currentTime||0))}))''')
 check('book dual playback',panes[0]['tracks']==15 and panes[1]['tracks']==15 and abs(panes[0]['time']-panes[1]['time'])<1,panes=panes)
 page.locator('#dpause').click();page.locator('#timeline').fill('350');page.wait_for_timeout(100)
 times=page.evaluate('''()=>[...document.querySelectorAll('#detail-stage svg')].map(svg=>svg.getAnimations({subtree:true}).map(a=>a.currentTime))''')
 check('same 350 ms frame',all(abs(t-350)<.01 for row in times for t in row),times=times)
 page.locator('#detail-speed').evaluate("e=>{e.value='2';e.dispatchEvent(new Event('change',{bubbles:true}))}")
 check('speed updates without restart',page.evaluate("[...document.querySelectorAll('#detail-stage svg')].every(s=>s.getAnimations({subtree:true}).every(a=>a.playbackRate===2&&Math.abs(a.currentTime-350)<.01))"))
 page.screenshot(path=str(OUT/'compare-svg.png'))
 page.locator('#close-detail').click();page.wait_for_timeout(80);check('background suspension released',page.evaluate('PDSMotionClock.getStats().suspendedScopes')==0)
 for theme in ('light','dark'):
  page.evaluate('t=>document.documentElement.dataset.theme=t',theme)
  for width in (320,390,768,1200):
   page.set_viewport_size({'width':width,'height':900})
   for id,kind in [('tabs-pill','ui'),('py-06-01-book','svg'),('flip','motion')]:
    page.evaluate('([id,k])=>PDSCatalog.detail(id,k)',[id,kind]);page.locator('#dcompare').click();page.wait_for_timeout(40)
    g=page.locator('#detail').evaluate('e=>({scroll:e.scrollWidth,client:e.clientWidth,doc:document.documentElement.scrollWidth,width:innerWidth})')
    check(f'{theme} {width} {kind} no horizontal overflow',g['scroll']<=g['client']+1 and g['doc']<=g['width']+1,geometry=g)
    ids=page.evaluate("[...document.querySelectorAll('[id]')].map(x=>x.id)");check(f'{theme} {width} {kind} unique IDs',len(ids)==len(set(ids)))
    page.locator('#close-detail').click();page.wait_for_timeout(25)
 page.set_viewport_size({'width':1200,'height':900});page.evaluate("document.documentElement.dataset.theme='dark'")
 page.evaluate("PDSCatalog.detail('tabs-pill','ui')");page.locator('#dcompare').click();d=page.locator('#detail-stage [data-pane-theme=dark]');l=page.locator('#detail-stage [data-pane-theme=light]')
 d.get_by_role('tab').nth(1).click();d.get_by_role('tab').nth(1).focus();page.keyboard.press('ArrowRight');page.wait_for_timeout(260)
 check('independent selection',l.get_by_role('tab').nth(0).get_attribute('aria-selected')=='true' and d.get_by_role('tab').nth(2).get_attribute('aria-selected')=='true')
 check('selected hatch only',page.evaluate("[...document.querySelectorAll('#detail-stage [role=tab]')].every(t=>Number(getComputedStyle(t,'::after').opacity)===(t.getAttribute('aria-selected')==='true'?1:0))"))
 check('accessible tab relationships',page.evaluate("[...document.querySelectorAll('#detail-stage [role=tabpanel]')].every(p=>{const t=document.getElementById(p.getAttribute('aria-labelledby'));return t?.getAttribute('aria-selected')==='true'&&t.getAttribute('aria-controls')===p.id&&p.tabIndex===0})"))
 check('nested light/dark surface',l.evaluate("e=>getComputedStyle(e.querySelector('.pds-integration')).getPropertyValue('--surface').trim()")=='#fff' and d.evaluate("e=>getComputedStyle(e.querySelector('.pds-integration')).getPropertyValue('--surface').trim()")=='#24242e')
 page.screenshot(path=str(OUT/'compare-ui.png'));page.set_viewport_size({'width':390,'height':900});page.screenshot(path=str(OUT/'compare-mobile.png'));page.locator('#close-detail').click();page.wait_for_timeout(80)
 page.set_viewport_size({'width':1200,'height':900});page.evaluate("PDSCatalog.detail('tabs-vertical','ui')");t=page.locator('#detail-stage [role=tab]');t.nth(0).focus();page.keyboard.press('ArrowRight');check('vertical tabs ignore horizontal arrows',t.nth(0).get_attribute('aria-selected')=='true');t.nth(1).evaluate("e=>e.setAttribute('aria-disabled','true')");page.keyboard.press('ArrowDown');check('vertical arrow skips disabled tab',t.nth(2).get_attribute('aria-selected')=='true');page.locator('#close-detail').click();page.wait_for_timeout(80)
 page.evaluate("PDSCatalog.selectSection('extension');PDSCatalog.detail('pds3d-diamond-loader','svg')");page.locator('#dcompare').click();page.locator('#dplay').click();page.wait_for_timeout(200)
 # Real shared-clock sample with both loop animations running; no screenshots during measurement.
 result=page.evaluate('PDSMotionClock.measure(5000)');report['performance'].append({'scenario':'dual-theme looping SVG, modal background suspended',**result});print('Comparison cadence',result['schedulerUpdateFps'],result['p95UpdateIntervalMs'],flush=True)
 page.select_option('#motion-mode','off',force=True) if False else page.evaluate("PDSMotionClock.setMode('off')");page.wait_for_timeout(100);check('off stops comparison subscriptions',page.evaluate('PDSMotionClock.getStats().activeSubscriptions')==0);page.locator('#close-detail').click();page.wait_for_timeout(100);page.evaluate("PDSMotionClock.setMode('full')")
 # A suspended gallery animation does not advance while the overlay is open.
 page.evaluate("PDSCatalog.selectSection('extension');PDSCatalog.playIcon('pds3d-diamond-loader')");stage=page.locator('[data-art="pds3d-diamond-loader"]');stage.scroll_into_view_if_needed();page.wait_for_timeout(100);page.evaluate("PDSCatalog.detail('pds3d-diamond-loader','svg')");before=stage.evaluate('e=>Math.max(0,...e.getAnimations({subtree:true}).map(a=>a.currentTime||0))');page.wait_for_timeout(180);after=stage.evaluate('e=>Math.max(0,...e.getAnimations({subtree:true}).map(a=>a.currentTime||0))');check('covered gallery paused',abs(after-before)<.1,before=before,after=after);page.locator('#close-detail').click();page.wait_for_timeout(140);now=stage.evaluate('e=>Math.max(0,...e.getAnimations({subtree:true}).map(a=>a.currentTime||0))');check('gallery resumes after close',now>after,after=after,resumed=now)
 page.evaluate("PDSCatalog.selectSection('media')");page.evaluate("document.querySelector('#voice').play()");page.wait_for_timeout(150);page.locator('#search').fill('搜尋');page.wait_for_timeout(80);check('global search pauses media',page.evaluate("document.querySelector('#voice').media.paused"))
 check('no page errors',not report['errors'],errors=report['errors']);browser.close()
report['passed']=all(x['passed'] for x in report['checks']);(OUT/'comparison-browser.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('Passed',len(report['checks']),'comparison browser checks')
