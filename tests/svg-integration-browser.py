"""Verify the actual PDS adapter against all packaged vector animations in Chromium.
Tests runtime mounting and state, not physical display FPS or cultural accuracy.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, shutil, zipfile, argparse, time
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results';OUT.mkdir(exist_ok=True)
parser=argparse.ArgumentParser();parser.add_argument('--baseline',type=Path);args=parser.parse_args()
assets=json.loads((ROOT/'manifest.json').read_text())
asset_data=[{'id':x['id'],'svg':(ROOT/x['motion']['file']).read_text()} for x in assets]
report={'version':'2.8.0','kind':'Chromium DOM/CSSOM/WAAPI integration parity','errors':[]}
AUDIT='''data=>{
 const host=document.querySelector('#host'), raw=document.querySelector('#raw'), left=document.querySelector('#left'), right=document.querySelector('#right');
 const signature=aa=>aa.map(a=>({properties:[...new Set(a.effect.getKeyframes().flatMap(k=>Object.keys(k).filter(x=>!['offset','computedOffset','easing','composite'].includes(x))))].sort(),timing:(()=>{let t=a.effect.getTiming();return {duration:t.duration,delay:t.delay,iterations:String(t.iterations),direction:t.direction,fill:t.fill,easing:t.easing}})()}));
 const palette=svg=>{let s=getComputedStyle(svg);return [...new Set([...svg.querySelectorAll('style')].flatMap(n=>[...n.textContent.matchAll(/--pv[\w-]+(?=\s*:)/g)].map(m=>m[0])))].sort().map(k=>[k,s.getPropertyValue(k).trim()])};
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b), result=[];
 for(const {id,svg} of data){let a,b;try{
   const expected=[];for(const theme of ['light','dark']){raw.innerHTML=svg;raw.firstElementChild.setAttribute('data-pds-theme',theme);expected.push({sig:signature(raw.getAnimations({subtree:true})),palette:palette(raw.firstElementChild)});raw.replaceChildren();}
   a=PDSIntegrate.mountSVG(left,svg,{theme:'light'});b=PDSIntegrate.mountSVG(right,svg,{theme:'dark'});
   const pre=[a,b].map(h=>h.element.getAnimations({subtree:true}).length);
   const actual=[a,b].map(h=>signature(h.play()));a.pause();b.pause();
   const t=Math.min(350,a.durationMs,b.durationMs);a.seek(t);b.seek(t);
   const ids=[...host.querySelectorAll('[id]')].map(e=>e.id);
   const rateAndPosition=[a,b].every(h=>{h.setSpeed(2);return h.animations.every(an=>Math.abs(an.currentTime-t)<.01&&an.playbackRate===2)});
   const colors=[a,b].map(h=>palette(h.element.querySelector('svg')));
   result.push({id,expected:expected[0].sig.length,tracks:actual.map(x=>x.length),signatureParity:actual.every((sig,i)=>equal(sig,expected[i].sig)),paletteParity:colors.every((p,i)=>equal(p,expected[i].palette)),staticGate:pre.every(x=>x===0),duplicateIds:ids.length-new Set(ids).size,rateAndPosition,trackProperties:actual[0].flatMap(x=>x.properties)});
 }catch(e){result.push({id,error:e.message})}finally{a?.dispose();b?.dispose();raw.replaceChildren();}}
 return result;
}'''
# Older adapter lacks timeline getters; this captures exact pre-patch lost-track count.
BASELINE_AUDIT='''data=>{const raw=document.querySelector('#raw'),left=document.querySelector('#left');return data.map(({id,svg})=>{raw.innerHTML=svg;const expected=raw.getAnimations({subtree:true}).length;raw.replaceChildren();const h=PDSIntegrate.mountSVG(left,svg,{theme:'light'});const actual=h.play().length;h.dispose();return {id,expected,actual}})}'''
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('PDS_CHROMIUM') or shutil.which('chromium'),headless=True,args=['--no-sandbox']);report['browser']=browser.version
 def setup():
  page=browser.new_page(viewport={'width':1200,'height':900});page.on('pageerror',lambda e:report['errors'].append(str(e)));page.set_content('<!doctype html><html data-theme="dark"><body><div id="host"><div id="raw"></div><div id="left"></div><div id="right"></div></div></body></html>');page.add_style_tag(content='body{margin:0}#host{display:flex;gap:16px}#left,#right{width:360px;min-width:0}svg{width:128px;height:128px}');return page
 if args.baseline:
  page=setup()
  with zipfile.ZipFile(args.baseline) as z:
   for f in ['pds-motion-clock.js','pds-integrate.js']:
    name=next(n for n in z.namelist() if n.endswith('/'+f));page.add_script_tag(content=z.read(name).decode())
  base=page.evaluate(BASELINE_AUDIT,asset_data);report['baseline']={'assets':len(base),'expectedTracks':sum(x['expected'] for x in base),'capturedTracks':sum(x['actual'] for x in base),'assetsMissingTracks':sum(x['actual']!=x['expected'] for x in base)};page.close()
 page=setup()
 for f in ['pds-motion-clock.js','media-players.js','pds-playback.js','pds-components.js','pds-motion.js','pds-integrate.js']:page.add_script_tag(content=(ROOT/f).read_text())
 rows=page.evaluate(AUDIT,asset_data)
 report['assets']=rows;failed=[x for x in rows if x.get('error') or not (x['signatureParity'] and x['paletteParity'] and x['staticGate'] and x['rateAndPosition'] and x['duplicateIds']==0 and x['expected']>0)]
 report['svgSummary']={'assets':len(rows),'themeMounts':2*len(rows),'expectedTracksPerTheme':sum(x.get('expected',0) for x in rows),'tracksLight':sum(x.get('tracks',[0,0])[0] for x in rows),'tracksDark':sum(x.get('tracks',[0,0])[1] for x in rows),'passed':len(rows)-len(failed),'failures':failed}
 print('SVG:',json.dumps(report['svgSummary'],ensure_ascii=False)[:4000],flush=True)
 page.add_style_tag(content=(ROOT/'pds.css').read_text())
 report['motion']=page.evaluate('''()=>PDSMotion.items.map(x=>{let a,b;try{a=PDSIntegrate.mountMotion(document.querySelector('#left'),x.id,{theme:'light'});b=PDSIntegrate.mountMotion(document.querySelector('#right'),x.id,{theme:'dark'});const n=[a.play().length,b.play().length];a.pause();b.pause();a.seek(200);b.seek(200);const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return {id:x.id,tracks:n,passed:n[0]>0&&n[0]===n[1]&&[a,b].every(h=>h.animations.every(z=>Math.abs(z.currentTime-200)<.01))&&ids.length===new Set(ids).size}}catch(e){return {id:x.id,passed:false,error:e.message}}finally{a?.dispose();b?.dispose()}})''')
 report['ui']=page.evaluate('''()=>PDSComponents.items.map(x=>{let a,b;try{a=PDSIntegrate.mountComponent(document.querySelector('#left'),x.id,{theme:'light'});b=PDSIntegrate.mountComponent(document.querySelector('#right'),x.id,{theme:'dark'});const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);const colors=[a,b].map(h=>getComputedStyle(h.element).getPropertyValue('--surface').trim().toLowerCase());const n=[a.playEntry().length,b.playEntry().length];return {id:x.id,entryTracks:n,passed:a.element.childElementCount>0&&b.element.childElementCount>0&&ids.length===new Set(ids).size&&colors[0]==='#fff'&&colors[1]==='#24242e'}}catch(e){return {id:x.id,passed:false,error:e.message}}finally{a?.dispose();b?.dispose()}})''')
 report['mountCleanup']=page.evaluate('''async()=>{let mount=document.createElement('div');document.body.append(mount);const h=PDSIntegrate.mountSVG(mount,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>@keyframes motion{to{opacity:.2}}rect{animation:motion 1s infinite}</style><rect width="10" height="10"/></svg>`,{animated:true});mount.remove();await new Promise(r=>setTimeout(r,50));return {autoDisposed:h.disposed,stats:PDSMotionClock.getStats()}}''')
 # Exercise the same real DOM security regression which was skipped in the Node suite.
 requests=[];page.on('request',lambda r:requests.append(r.url));page.route('**/*',lambda route:route.abort())
 report['sanitizer']=page.evaluate('''()=>{const source=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="window.pdsAttack=1"><script>window.pdsAttack=2</script><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">unsafe</div></foreignObject><image href="https://example.invalid/track"/><defs><linearGradient id="paint"><stop stop-color="#3c59be"/></linearGradient></defs><style>@import url('https://example.invalid/style');body{color:red} @keyframes pulse{from{opacity:.2}to{opacity:1}}rect{animation:pulse calc(240ms * var(--test-speed,1)) both;fill:url(#paint)} .remote{fill:url(https://example.invalid/paint)}</style><rect id="face" x="10" y="10" width="80" height="80"/><use href="#face"/><use href="https://example.invalid/icon.svg#x"/></svg>`;const a=PDSIntegrate.mountSVG(document.querySelector('#left'),source,{theme:'light'}),b=PDSIntegrate.mountSVG(document.querySelector('#right'),source,{theme:'dark'});const host=document.querySelector('#host'),ids=[...host.querySelectorAll('[id]')].map(x=>x.id),styles=[...host.querySelectorAll('svg style')].map(x=>x.textContent);const result={attack:window.pdsAttack??null,blockedNodes:host.querySelectorAll('script,foreignObject,image,[onload]').length,uniqueIds:ids.length===new Set(ids).size,external:host.innerHTML.includes('example.invalid'),scoped:styles.every(x=>x.includes('[data-pds-instance=')),tracks:[a.play().length,b.play().length]};a.dispose();b.dispose();return result}''');page.wait_for_timeout(100);report['sanitizer']['externalRequests']=requests
 report['sanitizer']['passed']=report['sanitizer']['attack'] is None and report['sanitizer']['blockedNodes']==0 and report['sanitizer']['uniqueIds'] and not report['sanitizer']['external'] and report['sanitizer']['scoped'] and report['sanitizer']['tracks']==[1,1] and not requests
 report['motionPassed']=sum(x['passed'] for x in report['motion']);report['uiPassed']=sum(x['passed'] for x in report['ui']);report['passed']=not failed and report['motionPassed']==32 and report['uiPassed']==175 and report['mountCleanup']['autoDisposed'] and report['mountCleanup']['stats']['subscriptions']==0 and report['sanitizer']['passed'] and not report['errors'];browser.close()
(OUT/'integration-browser.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k not in ('assets','motion','ui')},ensure_ascii=False,indent=2)[:7000]);print('UI failures',[x for x in report['ui'] if not x['passed']][:20]);print('Motion failures',[x for x in report['motion'] if not x['passed']][:20]);raise SystemExit(not report['passed'])
