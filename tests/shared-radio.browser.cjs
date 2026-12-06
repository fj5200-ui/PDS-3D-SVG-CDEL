'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path'),{chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,base:'6acbcc63cc0c05755b776ff6e94853db47b3e18b',suite:'controlled-radio-group',checks:[],errors:[]};
function check(name,pass){report.checks.push({name,passed:!!pass});assert.ok(pass,name)}
test('controlled native radio group and catalog',async()=>{
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=browser.version();
 for(const viewport of [{width:320,height:780},{width:1280,height:800}]){
  const page=await browser.newPage({viewport,hasTouch:viewport.width===320,reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);page.on('pageerror',e=>report.errors.push(String(e)));
  await page.setContent('<html data-theme="light"><main style="padding:8px"><form id="a"></form><div id="b"></div></main></html>');
  await page.addStyleTag({path:join(root,'pds.css')});
  for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
  for(const theme of ['light','dark']){
   const n=viewport.width+' '+theme;
   await page.evaluate(theme=>{
    document.documentElement.dataset.theme=theme;window.events=[];window.accept=true;
    const items=[{id:'a',label:'<b>全部</b>'},{id:'b',label:'公開'},{id:'c',label:'禁用',disabled:true},{id:'d',label:'收藏'}];
    window.h=PDSComponents.mountRadioGroup(document.querySelector('#a'),{label:'顯示範圍',items,selectedId:'a',onChange(id){events.push(id);if(accept)h.setState({selectedId:id});}});
    window.other=PDSComponents.mountRadioGroup(document.querySelector('#b'),{label:'另一群組',items,selectedId:'b',onChange(){}});
   },theme);
   const group=page.getByRole('group',{name:'顯示範圍'}),a=group.getByRole('radio',{name:'<b>全部</b>',exact:true}),b=group.getByRole('radio',{name:'公開'}),c=group.getByRole('radio',{name:'禁用'}),d=group.getByRole('radio',{name:'收藏'});
   check(n+' native group, name, literal labels',await group.count()===1&&await a.isChecked()&&await group.locator('b').count()===0);
   check(n+' group isolation and 44px hit targets',await page.evaluate(()=>h.element.querySelector('input').name!==other.element.querySelector('input').name&&[...h.element.querySelectorAll('label')].every(e=>e.getBoundingClientRect().height>=44)&&document.documentElement.scrollWidth<=innerWidth));
   if(viewport.width===320)await group.getByText('公開',{exact:true}).tap();else await group.getByText('公開',{exact:true}).click();
   check(n+' real label selection',await b.isChecked()&&!await a.isChecked()&&await page.evaluate(()=>events.join(',')==='b'&&other.state.selectedId==='b'));
   await b.focus();await page.keyboard.press('ArrowDown');
   check(n+' arrow skips disabled',await d.isChecked()&&await c.isDisabled()&&await page.evaluate(()=>events.join(',')==='b,d'));
   check(n+' focus visible',await d.evaluate(e=>getComputedStyle(e.parentElement).outlineStyle!=='none'));
   await page.evaluate(()=>accept=false);await group.getByText('<b>全部</b>',{exact:true}).click();
   check(n+' reject restores state',await d.isChecked()&&!await a.isChecked()&&await page.evaluate(()=>events.join(',')==='b,d,a'));
   await page.evaluate(()=>h.setState({selectedId:null}));
   check(n+' external clear is silent',await group.locator('input:checked').count()===0&&await page.evaluate(()=>events.length===3));
   await page.evaluate(()=>h.setState({selectedId:'a'}));await page.evaluate(()=>document.querySelector('#a').reset());
   check(n+' form reset retains owner value',await a.isChecked()&&await page.evaluate(()=>events.length===3));
   await page.evaluate(()=>{try{h.setState({selectedId:'invalid',disabled:true})}catch(e){}});
   check(n+' invalid state patch atomic',await page.evaluate(()=>h.state.selectedId==='a'&&!h.state.disabled));
   await page.evaluate(()=>h.setState({disabled:true}));
   check(n+' group disabled',await b.isDisabled()&&await a.isDisabled());
   await page.evaluate(()=>h.setState({disabled:false}));
   await page.emulateMedia({forcedColors:'active'});
   check(n+' forced colors native radio',await a.evaluate(e=>getComputedStyle(e).appearance==='auto'&&getComputedStyle(e).opacity==='1'));
   await page.emulateMedia({forcedColors:'none'});
   await page.evaluate(()=>{const old=h.element.querySelector('input');h.dispose();old.checked=true;old.dispatchEvent(new Event('change',{bubbles:true}));other.dispose()});
   check(n+' disposed and stale events ignored',await page.evaluate(()=>h.disposed&&other.disposed&&!h.setState({selectedId:null})&&events.length===3&&!document.querySelector('#a').childElementCount));
  }
  await page.evaluate(()=>{window.detached=PDSComponents.mountRadioGroup(document.querySelector('#a'),{label:'移除',items:[{id:'a',label:'A'}],selectedId:null,onChange(){}});detached.element.remove()});
  await page.waitForFunction(()=>detached.disposed);check(viewport.width+' auto cleanup',await page.evaluate(()=>detached.disposed));await page.close();
 }
 const offline=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),network=[];
 offline.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});offline.on('pageerror',e=>report.errors.push(String(e)));
 await offline.goto('file://'+join(root,'index.html'));
 await offline.locator('#shared-radio-preview summary').tap();
 await offline.locator('#shared-radio-host').getByText('公開',{exact:true}).tap();
 check('offline touch accepted',await offline.locator('#shared-radio-state').innerText()==='目前：公開');
 await offline.locator('#shared-radio-reject').check();await offline.locator('#shared-radio-host').getByText('全部',{exact:true}).tap();
 check('offline rejected',await offline.locator('#shared-radio-host').getByRole('radio',{name:'公開'}).isChecked());
 await offline.locator('#shared-radio-reset').tap();
 check('offline external reset',await offline.locator('#shared-radio-host').getByRole('radio',{name:'全部'}).isChecked());
 await offline.locator('#shared-radio-preview summary').tap();await offline.locator('#shared-radio-host fieldset').waitFor({state:'detached'});
 check('offline disposed',await offline.locator('#shared-radio-host fieldset').count()===0);
 check('offline zero HTTP requests and page errors',network.length===0&&report.errors.length===0);
 report.status='passed';
 }catch(e){report.status='failed';report.failure=String(e);throw e}
 finally{await browser?.close();writeFileSync(join(root,'test-results/shared-radio-v221.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(x=>x.passed).length,errors:report.errors,failure:report.failure}))}
});
