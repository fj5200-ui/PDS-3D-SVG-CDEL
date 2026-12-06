from pathlib import Path
from playwright.sync_api import sync_playwright
import json,shutil,os
R=Path(__file__).resolve().parents[1];O=R/'test-results';O.mkdir(exist_ok=True)
report={'version':'2.8.0','checks':[],'errors':[]}
def check(name,value,**evidence):
 report['checks'].append({'name':name,'passed':bool(value),**evidence}); print(name, bool(value),flush=True)
 assert value,(name,evidence)
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('PDS_CHROMIUM') or shutil.which('chromium'),headless=True,args=['--no-sandbox']);report['browser']=browser.version
  page=browser.new_page(viewport={'width':1100,'height':900});page.on('pageerror',lambda e:report['errors'].append(str(e)));page.set_default_timeout(5000)
  page.set_content('<!doctype html><html lang="zh-Hant" data-theme="light"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+ (R/'pds.css').read_text() + '</style><style>body{padding:16px}#lab{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:20px;max-width:1100px;margin:auto}.lab-card{min-width:0;padding:14px;border:1px solid var(--line);background:var(--surface);border-radius:12px}.lab-card h3{font-size:14px;margin-bottom:12px}</style><h1 style="font-size:20px;margin:0 0 20px">PDS 3D SVG · V2.6</h1><div id="lab"></div>')
  for f in ('pds-motion-clock.js','pds-components.js','pds-integrate.js'):page.add_script_tag(content=(R/f).read_text())
  page.evaluate('''()=>{PDSMotionClock.setMode('full');window.mountLab=(id,theme)=>{const h=document.createElement('div');h.className='lab-card';document.querySelector('#lab').append(h);let title=document.createElement('h3');title.textContent=PDSComponents.items.find(x=>x.id===id).name+' · '+theme;h.append(title);let target=document.createElement('div');h.append(target);return PDSIntegrate.mountComponent(target,id,{theme})};window.clearLab=()=>{(window.handles||[]).forEach(h=>h.dispose());document.querySelector('#lab').replaceChildren()}}''')
  for theme in ('light','dark'):
   page.evaluate('t=>{document.documentElement.dataset.theme=t;window.handles=[...Array.from(["card-image","card-horizontal","card-feature","card-person","card-media","card-event","avatar-group","profile"],id=>mountLab(id,t))]}',theme)
   check(theme+' 12 card corners',page.locator('#lab .pds-corner').count()==12)
   check(theme+' 5 avatar frames',page.locator('#lab .pds-avatar-trim').count()==5)
   check(theme+' card clear text',page.evaluate('''()=>[...document.querySelectorAll('#lab .pds-cultural-card')].every(c=>{let r=c.querySelector('.pds-corner-br').getBoundingClientRect();return [...c.querySelectorAll('.copy strong,.copy small,.copy button')].every(e=>e.getBoundingClientRect().right<=r.left+1||e.getBoundingClientRect().bottom<=r.top+1)})'''))
   page.evaluate('handles[0].playEntry()');check(theme+' card local tracks',page.evaluate("handles[0].element.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview').length===2"))
   page.evaluate('handles[6].playEntry()');check(theme+' avatar local tracks',page.evaluate("handles[6].element.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview').length===32 && handles[6].element.querySelector('.pds-avatar-face').getAnimations().length===0"))
   page.wait_for_timeout(1100);page.locator('#lab').screenshot(path=str(O/f'depth-{theme}.png'));page.evaluate('clearLab()')
   for width in (320,1200):
    page.set_viewport_size({'width':width,'height':900})
    for id,kind in [('modal','modal'),('drawer','drawer'),('bottom-sheet','sheet'),('language-switch','picker'),('date','picker'),('time','picker'),('datetime','picker')]:
     page.evaluate('([id,t])=>window.handles=[mountLab(id,t)]',[id,theme]);b=page.locator('#lab .pds-integration button').first;b.click();d=page.locator('dialog[open]');d.wait_for();k=kind if kind!='picker' else ('sheet' if width<=600 else 'modal')
     check(f'{theme} {width} {id} entry',d.evaluate('(d,k)=>d.getAnimations().some(a=>a.id==="pds-dialog-"+k+"-enter")',k));page.wait_for_timeout(400)
     check(f'{theme} {width} {id} geometry',d.evaluate('d=>{let r=d.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&d.scrollWidth<=d.clientWidth+1}'))
     check(f'{theme} {width} {id} theme',d.evaluate('d=>getComputedStyle(d).getPropertyValue("--surface").trim()')==('#fff' if theme=='light' else '#24242e'))
     if id=='date':
      d.locator('[data-pick=next]').click();check(f'{theme} {width} month transition',d.locator('.picker-body').evaluate('e=>e.getAnimations().length>0'));page.wait_for_timeout(250)
     if id=='datetime':
      d.locator('[data-phase=time]').click();check(f'{theme} {width} phase transition',d.locator('.picker-body').evaluate('e=>e.getAnimations().length>0'));page.wait_for_timeout(250)
     if width==320 and id in ('drawer','date','datetime'):page.screenshot(path=str(O/f'{id}-{theme}-320.png'))
     page.keyboard.press('Escape');check(f'{theme} {width} {id} exit',d.evaluate('(d,k)=>d.getAnimations().some(a=>a.id==="pds-dialog-"+k+"-exit")',k));d.wait_for(state='hidden',timeout=1500)
     check(f'{theme} {width} {id} focus restored',b.evaluate('e=>document.activeElement===e'));page.evaluate('clearLab()')
    check(f'{theme} {width} cleanup',page.locator('.pds-picker').count()==0)
   page.set_viewport_size({'width':1100,'height':900})
  page.evaluate("window.handles=[mountLab('datetime','dark')];PDSMotionClock.setMode('reduced')");b=page.locator('#lab button').first;b.click();d=page.locator('dialog[open]');check('reduced picker no motion',d.evaluate('d=>d.getAnimations().length===0'));page.keyboard.press('Escape');d.wait_for(state='hidden');page.evaluate('clearLab()')
  page.evaluate("PDSMotionClock.setMode('full');window.handles=[mountLab('drawer','light')]");page.locator('#lab button').first.click();page.keyboard.press('Escape');page.evaluate('clearLab()');page.wait_for_timeout(450);check('unmount during exit',page.locator('dialog[open]').count()==0)
  page.evaluate("window.handles=[mountLab('date','light')]");page.locator('#lab button').first.click();page.evaluate('clearLab()');page.wait_for_timeout(450);check('unmount picker cleanup',page.locator('.pds-picker').count()==0)
  check('no page errors',not report['errors'],errors=report['errors']);browser.close()
finally:
 report['passed']=bool(report['checks']) and all(x['passed'] for x in report['checks']) and not report['errors'];(O/'depth-ui-browser.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('Checks:',len(report['checks']),flush=True)
