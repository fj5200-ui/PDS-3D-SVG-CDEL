'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path');
const {chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,base:'886e4cdf8b917131fdc7829212bf697b5571cb65',suite:'controlled-selection',checks:[],errors:[]};
function check(name,pass){report.checks.push({name,passed:!!pass});assert.ok(pass,name)}
test('controlled checkbox and switch',async()=>{
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=browser.version();
 for(const viewport of [{width:320,height:780},{width:1280,height:800}]){
 const page=await browser.newPage({viewport,hasTouch:viewport.width===320,reducedMotion:'reduce'});
 page.setDefaultTimeout(5000);page.on('pageerror',e=>report.errors.push(String(e)));
 await page.setContent('<html data-theme="light"><main style="padding:8px"><form id="a"></form><div id="b"></div></main></html>');
 await page.addStyleTag({path:join(root,'pds.css')});
 for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
 for(const theme of ['light','dark'])for(const variant of ['checkbox','switch']){
 const n=viewport.width+' '+theme+' '+variant,role=variant==='switch'?'switch':'checkbox';
 await page.evaluate(({theme,variant})=>{
 document.documentElement.dataset.theme=theme;window.events=[];window.accept=true;
 window.h=PDSComponents.mountSelection(document.querySelector('#a'),{variant,label:'<b>通知設定</b>',checked:false,onChange(v){events.push(v);if(accept)h.setState({checked:v});}});
 window.other=PDSComponents.mountSelection(document.querySelector('#b'),{label:'另一設定',checked:true,onChange(){}});
 },{theme,variant});
 const field=page.getByRole(role,{name:'<b>通知設定</b>',exact:true});
 check(n+' native accessible role and literal text',await field.count()===1&&await page.locator('#a b').count()===0);
 check(n+' hit area and overflow',await field.evaluate(e=>e.parentElement.getBoundingClientRect().height>=44&&document.documentElement.scrollWidth<=innerWidth));
 await page.locator('#a label span').click();
 check(n+' label click accepted exactly once',await field.isChecked()&&await page.evaluate(()=>h.state.checked&&events.length===1&&other.state.checked));
 await field.focus();await page.keyboard.press('Space');
 check(n+' keyboard Space and isolation',!await field.isChecked()&&await page.evaluate(()=>!h.state.checked&&events.length===2&&other.state.checked));
 check(n+' visible focus outline',await field.evaluate(e=>getComputedStyle(e.parentElement).outlineStyle!=='none'));
 await page.evaluate(()=>{accept=false});await page.locator('#a label span').click();
 check(n+' rejected request restored',!await field.isChecked()&&await page.evaluate(()=>!h.state.checked&&events.length===3&&events[2]===true));
 await page.evaluate(()=>h.setState({checked:true}));
 check(n+' external state without event',await field.isChecked()&&await page.evaluate(()=>events.length===3));
 await page.evaluate(()=>document.querySelector('#a').reset());
 check(n+' form reset does not lose accepted state',await field.isChecked()&&await page.evaluate(()=>h.state.checked&&events.length===3));
 await page.evaluate(()=>{try{h.setState({checked:'yes',disabled:true})}catch(e){}});
 check(n+' atomic invalid patch',await page.evaluate(()=>h.state.checked&&!h.state.disabled));
 await page.evaluate(()=>h.setState({disabled:true}));
 const box=await page.locator('#a label span').boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
 check(n+' disabled input blocks intent',await field.isDisabled()&&await page.evaluate(()=>events.length===3));
 if(variant==='switch'){
 check(n+' reduced motion',await page.locator('#a i').evaluate(e=>getComputedStyle(e).transitionDuration==='0s'&&getComputedStyle(e,'::after').transitionDuration==='0s'));
 await page.emulateMedia({forcedColors:'active'});
 check(n+' forced color fallback',await field.evaluate(e=>getComputedStyle(e).opacity==='1'&&getComputedStyle(e.nextElementSibling).display==='none'));
 await page.emulateMedia({forcedColors:'none'});
 }
 await page.evaluate(()=>{const old=h.field;h.dispose();old.checked=false;old.dispatchEvent(new Event('change',{bubbles:true}));other.dispose()});
 check(n+' disposal blocks stale events',await page.evaluate(()=>h.disposed&&other.disposed&&!h.setState({checked:false})&&events.length===3&&document.querySelector('#a').childElementCount===0));
 }
 await page.evaluate(()=>{window.detached=PDSComponents.mountSelection(document.querySelector('#a'),{label:'移除',checked:false,onChange(){}});detached.element.remove()});
 await page.waitForFunction(()=>detached.disposed);
 check(viewport.width+' auto cleanup',await page.evaluate(()=>detached.disposed));
 await page.close();
 }
 const offline=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
 const network=[];offline.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});offline.on('pageerror',e=>report.errors.push(String(e)));
 await offline.goto('file://'+join(root,'index.html'));
 await offline.locator('#shared-selection-preview summary').click();
 await offline.locator('#shared-selection-host label span').tap();
 check('offline touch accepts',await offline.locator('#shared-selection-state').innerText()==='目前：已啟用');
 await offline.locator('#shared-selection-variant').selectOption('switch');
 check('offline variant preserves state',await offline.getByRole('switch',{name:'示範通知設定'}).isChecked());
 await offline.locator('#shared-selection-reject').check();await offline.locator('#shared-selection-host label span').tap();
 check('offline reject',await offline.getByRole('switch',{name:'示範通知設定'}).isChecked());
 await offline.locator('#shared-selection-reset').click();
 check('offline reset',!await offline.getByRole('switch',{name:'示範通知設定'}).isChecked());
 check('offline no HTTP or page errors',network.length===0&&report.errors.length===0);
 report.status='passed';
 }catch(e){report.status='failed';report.failure=String(e);throw e}
 finally{await browser?.close();writeFileSync(join(root,'test-results/shared-selection-v220.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(x=>x.passed).length,errors:report.errors,failure:report.failure}))}
});
