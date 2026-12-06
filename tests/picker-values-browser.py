"""Picker value, cancellation and scroll regression for V2.6."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,os,shutil
R=Path(__file__).resolve().parents[1];O=R/'test-results';checks=[];errors=[]
def check(name,ok):
 checks.append({'name':name,'passed':bool(ok)});assert ok,name
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('PDS_CHROMIUM') or shutil.which('chromium'),headless=True,args=['--no-sandbox']);page=browser.new_page(viewport={'width':320,'height':900});page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content('<html data-theme="light"><style>'+ (R/'pds.css').read_text()+'</style><div id="x" style="padding:12px"></div>');
  for f in ('pds-motion-clock.js','pds-components.js','pds-integrate.js'):page.add_script_tag(content=(R/f).read_text())
  for theme in ('light','dark'):
   page.evaluate('t=>{window.h=PDSIntegrate.mountComponent(document.querySelector("#x"),"datetime",{theme:t});let x=h.element.querySelector("input[type=datetime-local]");x.value="2026-12-04T21:37";x.dispatchEvent(new Event("change",{bubbles:true}));}',theme)
   page.locator('#x button').first.click();d=page.locator('dialog[open]');d.locator('[data-phase=time]').click();page.wait_for_timeout(400)
   check(theme+' selected time visible',d.evaluate('''d=>[...d.querySelectorAll('.time-scroll')].every(g=>{const b=g.querySelector('[aria-pressed=true]'),r=g.getBoundingClientRect(),s=b.getBoundingClientRect();return s.top>=r.top-1&&s.bottom<=r.bottom+1})'''))
   d.locator('[data-hour="22"]').click();d.locator('[data-minute="42"]').click();d.locator('[data-pick=confirm]').click();d.wait_for(state='hidden');check(theme+' confirm value',page.evaluate("h.element.querySelector('input[type=datetime-local]').value")=="2026-12-04T22:42")
   page.locator('#x button').first.click();d=page.locator('dialog[open]');d.locator('[data-day="9"]').click();page.keyboard.press('Escape');d.wait_for(state='hidden');check(theme+' cancel preserves value',page.evaluate("h.element.querySelector('input[type=datetime-local]').value")=="2026-12-04T22:42")
   page.evaluate('h.dispose()');page.evaluate('t=>{window.h=PDSIntegrate.mountComponent(document.querySelector("#x"),"language-switch",{theme:t})}',theme);page.locator('#x button').first.click();d=page.locator('dialog[open]');d.locator('[data-index="1"]').click();d.wait_for(state='hidden');check(theme+' language selection',page.evaluate("h.element.querySelector('select').selectedIndex")==1);page.evaluate('h.dispose()')
  check('no errors',not errors);browser.close()
finally:
 (O/'picker-values-browser.json').write_text(json.dumps({'version':'2.8.0','checks':checks,'errors':errors,'passed':bool(checks) and all(x['passed'] for x in checks) and not errors},ensure_ascii=False,indent=2));print('Picker checks:',len(checks))
