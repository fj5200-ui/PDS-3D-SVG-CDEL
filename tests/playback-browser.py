"""Browser integration tests for PDS V2.6. All media are bundled synthetic fixtures."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright
import json, os, shutil
R=Path(__file__).resolve().parents[1]; O=R/'test-results'; O.mkdir(exist_ok=True)
requests=[]
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
 def do_GET(self): requests.append(self.path); super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(R)))
Thread(target=server.serve_forever,daemon=True).start()
report={'version':'2.8.0','checks':[],'errors':[],'physicalPaintFpsMeasured':False}
def check(name,condition,details=None):
 report['checks'].append(dict(name=name,passed=bool(condition),details=details));print(name, bool(condition),flush=True)
 if not condition: raise AssertionError(name)
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('PDS_CHROMIUM') or shutil.which('chromium'),headless=True,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required']);report['browser']=b.version
  p=b.new_page(viewport={'width':390,'height':844},has_touch=True,accept_downloads=True);p.set_default_timeout(9000)
  p.on('pageerror',lambda e:report['errors'].append(str(e)))
  p.set_content((R/'index.html').read_text(),wait_until='load',timeout=60000)
  p.wait_for_function('window.PDSCatalog&&window.PDSPlayback');p.evaluate("PDSCatalog.selectSection('domain');PDSMotionClock.setMode('full')")
  p.wait_for_function("document.querySelectorAll('pds-media-sequence').length===7")
  def expr(n): return f'document.querySelector(\'[data-ui="{n}"] pds-media-sequence\')'
  def loc(n): return p.locator(f'[data-ui="{n}"] pds-media-sequence')
  def ev(n,body):return p.evaluate(f'(()=>{{const s={expr(n)},a=s.player.media;return {body}}})()')
  def wait(n,body):return p.wait_for_function(f'(()=>{{const s={expr(n)},a=s.player.media;return {body}}})()')
  check('7 media modules mounted',p.evaluate("[...document.querySelectorAll('pds-media-sequence')].every(x=>x.ready&&x.entries.length>0)"))
  check('no eager sequence requests/play',p.evaluate("[...document.querySelectorAll('pds-media-sequence')].every(x=>x.player.media.paused&&!x.player.media.getAttribute('src'))"))
  for theme in ['light','dark']:
   for width in [320,390,1024]:
    p.set_viewport_size({'width':width,'height':900});p.evaluate('t=>document.documentElement.dataset.theme=t',theme)
    check(f'{theme} {width} page fits',p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
    for name in ['sentence-player','queue','chapter-select']:
     loc(name).locator('.choose').first.click();wait(name,'a.readyState>=1');check(f'{theme} {width} {name} fits',ev(name,"s.player.getBoundingClientRect().width<=s.getBoundingClientRect().width+1&&s.shadowRoot.querySelector('.shell').scrollWidth<=s.shadowRoot.querySelector('.shell').clientWidth+1"))
    if width==390: loc('sentence-player').screenshot(path=str(O/f'playback-{theme}.png'))
  p.set_viewport_size({'width':390,'height':844});p.evaluate("document.documentElement.dataset.theme='light'")
  n='sentence-player';s=loc(n);s.locator('[data-choose=clip-1]').click();wait(n,'s.player.peaks.length===96')
  check('managed voice only wave and speed',ev(n,"!!s.player.$('waveButton')&&!!s.player.$('rateButton')&&!s.player.$('file')"))
  s.locator('#rateButton').click();s.locator('[data-rate="1.5"]').click();s.locator('#waveButton').click();wait(n,"!a.paused&&a.currentTime>.12&&s.player.$('wave').getAttribute('d').includes('Q')");check('real waveform',True)
  s.locator('#waveButton').click();t=ev(n,'a.currentTime');p.wait_for_timeout(150);check('pause freezes playback and wave',ev(n,f"a.paused&&Math.abs(a.currentTime-{t})<.04&&s.player.$('wave').getAttribute('d')==='M0 20H320'"))
  s.locator('#waveButton').click();wait(n,f'!a.paused&&a.currentTime>{t}+.07');check('resume retains position',True)
  s.locator('[data-action=continuous]').click();p.evaluate(f'{expr(n)}.player.media.currentTime={expr(n)}.player.media.duration-.18');wait(n,'s.currentId==="clip-2"&&!a.paused');check('ended advances and speed retained',ev(n,'a.playbackRate===1.5'))
  check('one selected stripe and inline waveform',ev(n,"s.shadowRoot.querySelectorAll('.choose[aria-current=true]').length===1&&s.shadowRoot.querySelector('[data-choose=clip-2]').getAttribute('aria-current')==='true'&&s.wrap.style.order==='3'"))
  s.locator('[data-action=repeat]').click();p.evaluate(f'{expr(n)}.player.media.currentTime={expr(n)}.player.media.duration-.15');wait(n,'s.currentId==="clip-2"&&!a.paused&&a.currentTime<.5');check('single repeat',True)
  q=loc('queue');q.locator('[data-choose=clip-2]').click();q.locator('#waveButton').click();wait('queue','!a.paused&&a.currentTime>.08');check('exclusive playback',ev(n,'a.paused'))
  p.evaluate(f'window.queuePlayer={expr("queue")}.player;window.before=queuePlayer.media.currentTime');q.locator('.row[data-id="clip-2"] [data-move="-1"]').click();check('reorder without restarting',ev('queue',"s.entries[0].id==='clip-2'&&s.currentId==='clip-2'&&s.player===queuePlayer&&!a.paused&&a.currentTime>=before"))
  q.locator('#waveButton').click()
  m=loc('mini-player');m.locator('[data-choose=clip-1]').click();m.locator('#waveButton').click();wait('mini-player','!a.paused');p.evaluate(f'window.miniPlayer={expr("mini-player")}.player');m.locator('[data-action=expand]').click();m.locator('[data-action=expand]').click();check('mini expand/collapse preserves session',ev('mini-player','s.player===miniPlayer&&!a.paused'))
  c=loc('chapter-select');c.locator('[data-choose=chapter-1]').click();wait('chapter-select','Math.abs(a.currentTime-1.4)<.1');check('chapter seeks',True)
  c.locator('[data-choose=chapter-2]').click();wait('chapter-select','Math.abs(a.currentTime-2.7)<.1');check('chapter same-source seeks',True)
  c.locator('#play').click();wait('chapter-select','!a.paused');check('video exclusive playback',p.evaluate('miniPlayer.media.paused'));p.evaluate(f'{expr("chapter-select")}.player.pause();PDSMotionClock.setMode("off")')
  s.locator('[data-choose=clip-1]').click();s.locator('#waveButton').click();wait(n,'!a.paused&&a.currentTime>.1');check('off mode keeps media, no signal animation',ev(n,"s.player.$('wave').getAttribute('d')==='M0 20H320'"));p.evaluate(f'{expr(n)}.player.pause();PDSMotionClock.setMode("full")')
  # This sandbox blocks HTTP navigation; exercise the invalid local source and lifecycle instead.
  report['skipped']=['Same-origin HTTP prefetch: Chromium navigation blocked by administrator; no network acceptance claim.']
  p.evaluate("""()=>{let host=document.createElement('div');host.id='session-test';host.style.cssText='position:fixed;inset:4px auto auto 4px;width:300px;z-index:99999;background:white';document.body.append(host);window.session=PDSPlayback.mount(host,[{id:'bad',title:'錯誤示範',src:new Blob(['invalid'],{type:'audio/wav'})}],{layout:'queue'});session.select('bad');}""");p.wait_for_function('session.player.state==="error"');check('source failure exposes retry',p.evaluate('!session.shadowRoot.querySelector(".error-tools").hidden'))
  p.locator('#session-test pds-media-sequence [data-action=retry]').click();p.wait_for_function('session.player.state==="error"');check('retry does not claim success',True)
  p.evaluate('window.saved=session;window.savedPlayer=session.player;session.remove()');p.wait_for_function('!saved.ready&&!savedPlayer.ready&&!savedPlayer.ctx&&!savedPlayer.url');check('unmount releases media and context',True)
  p.evaluate("PDSCatalog.detail('sentence-player','ui')");p.locator('#dcompare').click();check('dual theme instances',p.evaluate("document.querySelectorAll('#detail-stage pds-media-sequence').length===2"))
  with p.expect_download() as dl:p.locator('#download-code').click()
  path=O/'sequence-export-test.html';dl.value.save_as(path);ex=b.new_page(viewport={'width':390,'height':844});ex.on('pageerror',lambda e:report['errors'].append(str(e)));ex.set_content(path.read_text(),wait_until='load');ex.wait_for_function('document.querySelector("pds-media-sequence")?.entries.length===3');ex.locator('pds-media-sequence [data-choose=clip-1]').click();ex.locator('pds-media-sequence #waveButton').click();ex.wait_for_function('!document.querySelector("pds-media-sequence").player.media.paused');check('standalone downloaded component plays',True);ex.close();path.unlink()
  p.locator('#close-detail').click();p.evaluate("PDSCatalog.selectSection('motion')");p.locator('#play-all').click();report['schedulerMeasurement']=p.evaluate('PDSMotionClock.measure(5000)');check('scheduler sample completed',report['schedulerMeasurement'].get('completed'));check('no JS errors',not report['errors'],report['errors']);b.close()
except Exception as e:report['failure']=str(e);raise
finally:
 server.shutdown();report['passed']=not report.get('failure') and not report['errors'] and bool(report['checks']) and all(c['passed'] for c in report['checks']);(O/'playback-browser.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('Checks',len(report['checks']),'passed',report['passed'],flush=True)
