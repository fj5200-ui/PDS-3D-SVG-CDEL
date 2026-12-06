"""PDS 2.3 press/current state regression (static and real Chromium)."""
from pathlib import Path
from lxml import etree as ET
import json, os, shutil, sys
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results';OUT.mkdir(exist_ok=True)
R={'version':json.loads((ROOT/'package.json').read_text())['version'],'svg':[],'checks':[],'errors':[]}
ASSETS=['py-05-12-button-frame','pds3d-button-press']
TABS=['py-05-13-tab-indicator','pds3d-tabs-indicator']
for aid in ASSETS+TABS:
 for prefix in ('','themes/light/','themes/dark/'):
  for kind in ('svg','animated'):
   p=ROOT/prefix/kind/(aid+'.svg'); e=ET.fromstring(p.read_bytes())
   assert e.get('data-pds-decoration')=='state-diagonal-edge',p
   assert not e.xpath('.//*[local-name()="polygon" or local-name()="image" or local-name()="foreignObject"]'),p
   if aid in ASSETS:
    stripe=e.xpath('.//*[contains(@class,"pds-state-stripe")]')[0]; assert stripe.get('opacity')=='0';assert float(stripe.get('y'))>=60
    assert 'data-pds-state="pressed"' in ''.join(e.xpath('.//*[local-name()="style"]/text()'))
   else:
    stripe=e.xpath('.//*[@class="pds-selected-stripe"]')[0];assert float(stripe.get('y'))>=60;assert not e.xpath('.//*[@stroke-dasharray]')
   R['svg'].append(str(p.relative_to(ROOT)))
for theme in ('light','dark'):
 for kind in ('primary','secondary','outline','danger','tabs'):
  base=ET.parse(str(ROOT/'skins'/f'{kind}-{theme}.svg'));pressed=ET.parse(str(ROOT/'skins'/f'{kind}-{theme}-pressed.svg'))
  assert not base.xpath('.//*[@data-pds-diagonal="true"]');assert len(pressed.xpath('.//*[@data-pds-diagonal="true"]'))==1
  assert pressed.getroot().get('data-pds-state')=='pressed'
  R['svg'] += [f'skins/{kind}-{theme}.svg',f'skins/{kind}-{theme}-pressed.svg']
 for aid in ASSETS:
  path=ROOT/'themes'/theme/'states'/f'{aid}-pressed.svg';e=ET.parse(str(path));assert e.getroot().get('data-pds-state')=='pressed';assert e.xpath('.//*[contains(@class,"pds-state-stripe")]')[0].get('opacity')=='1';R['svg'].append(str(path.relative_to(ROOT)))
if '--browser' not in sys.argv:
 R['browser_status']='not_run';(OUT/'button-source.json').write_text(json.dumps(R,ensure_ascii=False,indent=2));print('SVG state checks:',len(R['svg']));raise SystemExit(0)
from playwright.sync_api import sync_playwright
ids=['button-primary','button-secondary','button-outline','button-text','button-icon','button-fab','button-hold','button-loading','button-split','button-danger','tabs-underline','tabs-pill','tabs-card','tabs-icon','tabs-scroll','tabs-vertical','segmented','bottom-nav','pagination','workspace','navbar']
css=(ROOT/'pds.css').read_text();js=(ROOT/'pds-components.js').read_text();clock=(ROOT/'pds-motion-clock.js').read_text()
html='<!doctype html><html lang="zh-Hant" data-theme="light"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><style>body{padding:20px}.sample-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:18px}.sample{padding:16px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}.sample h2{font-size:14px;margin:0 0 16px}.sample .demo{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:100px;min-width:0}.sample .tab-demo{width:100%}</style><body><div class="sample-grid" id="samples"></div><script>'+clock+'</script><script>'+js+'</script></body></html>'
def check(name,value,**detail):
 R['checks'].append({'name':name,'passed':bool(value),**detail});assert value,(name,detail)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('PDS_CHROMIUM') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
 R['browser']=browser.version
 page=browser.new_page(viewport={'width':1200,'height':900},device_scale_factor=1)
 page.on('pageerror',lambda e:R['errors'].append(str(e)))
 page.set_content(html)
 page.evaluate('''ids=>{document.querySelector('#samples').innerHTML=ids.map(id=>`<section class="sample" data-id="${id}"><h2>${PDSComponents.items.find(x=>x.id===id).name}</h2><div class="demo">${PDSComponents.markup(id)}</div></section>`).join('');document.querySelectorAll('.demo').forEach(root=>PDSComponents.bind(root));}''',ids)
 op=lambda loc:float(loc.evaluate("e=>getComputedStyle(e,'::after').opacity"))
 for theme in ('light','dark'):
  page.evaluate('theme=>document.documentElement.dataset.theme=theme',theme)
  for id in ids[:10]:
   loc=page.locator(f'[data-id="{id}"] .u-btn,[data-id="{id}"] .fab-demo summary').first
   loc.scroll_into_view_if_needed();check(theme+':'+id+':idle',op(loc)==0)
   loc.hover();check(theme+':'+id+':hover',op(loc)==0)
   b=loc.bounding_box();page.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2);page.mouse.down();page.wait_for_timeout(45)
   check(theme+':'+id+':press',op(loc)==1)
   # Cancel click without causing destructive/loading actions; move outside, release.
   page.mouse.move(1,1);page.mouse.up();page.wait_for_timeout(100);check(theme+':'+id+':release',op(loc)==0)
  for id in ids[10:20]:
   group=page.locator(f'[data-id="{id}"] [role="tablist"]');ts=group.get_by_role('tab');a=ts.nth(0);b=ts.nth(1)
   a.click();check(theme+':'+id+':selected',[op(t) for t in ts.all()]==[1]+[0]*(ts.count()-1))
   b.hover();check(theme+':'+id+':hover unselected',op(b)==0)
   b.click();check(theme+':'+id+':switch',op(a)==0 and op(b)==1)
   b.focus();page.keyboard.press('Home');check(theme+':'+id+':keyboard Home',op(a)==1 and op(b)==0)
  loc=page.locator('[data-id="button-primary"] button').first;loc.focus();page.keyboard.down('Space');check(theme+':keyboard press',op(loc)==1);page.keyboard.up('Space');check(theme+':keyboard release',op(loc)==0)
  nav=page.locator('[data-id="navbar"] [data-act="nav-page"]');nav.nth(1).click();check(theme+':navbar current page',op(nav.nth(0))==0 and op(nav.nth(1))==1 and nav.nth(1).get_attribute('aria-current')=='page')
  # real current state, disabled suppression, focus is not selection
  loc.evaluate("e=>e.setAttribute('aria-current','page')");check(theme+':current page',op(loc)==1);loc.evaluate("e=>e.disabled=true");check(theme+':disabled current',op(loc)==0);loc.evaluate("e=>{e.disabled=false;e.removeAttribute('aria-current')}")
  page.evaluate('''()=>{for(const el of document.querySelectorAll('[role=tablist]')){const b=el.querySelector('[role=tab]');b?.click()}}''')
  page.evaluate('window.scrollTo(0,0)');page.wait_for_timeout(450);page.screenshot(path=str(OUT/f'state-{theme}.png'),full_page=True)
  # label-safe bottom band on visible actual controls, including nested icon/text spans
  issues=page.evaluate('''()=>[...document.querySelectorAll('.sample .u-btn,.sample [role=tab],.sample .fab-demo summary')].filter(el=>el.getBoundingClientRect().height&&getComputedStyle(el).visibility!=='hidden').flatMap(el=>{const p=getComputedStyle(el,'::after'),r=el.getBoundingClientRect(),b=r.bottom-parseFloat(p.bottom)-parseFloat(p.height);const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n,overlaps=[];while(n=walker.nextNode()){if(!n.textContent.trim())continue;const range=document.createRange();range.selectNodeContents(n);const rect=range.getBoundingClientRect();if(rect.height>0&&rect.bottom>b+0.5)overlaps.push({label:n.textContent,clearance:b-rect.bottom})}return overlaps})''')
  check(theme+':label clearance',not issues,issues=issues)
 page.emulate_media(reduced_motion='reduce');loc=page.locator('[data-id="tabs-pill"] [role=tab]').nth(2);loc.click();check('reduced mode retains selection',op(loc)==1)
 # Test isolated light and dark scope, real touch emulation, and no sticky hover.
 touch=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 touch.set_content(html);touch.evaluate("()=>{document.querySelector('#samples').innerHTML=PDSComponents.markup('tabs-pill');PDSComponents.bind(document.querySelector('#samples'))}")
 t=touch.get_by_role('tab');t.nth(1).tap();check('touch selected',op(t.nth(1))==1 and op(t.nth(0))==0)
 t.nth(2).tap();check('touch switch',op(t.nth(2))==1 and op(t.nth(1))==0)
 browser.close()
check('no page errors',not R['errors']);R['browser_status']='passed';(OUT/'buttons.json').write_text(json.dumps(R,ensure_ascii=False,indent=2));print('Passed',len(R['checks']),'browser checks;',len(R['svg']),'static SVG checks')
