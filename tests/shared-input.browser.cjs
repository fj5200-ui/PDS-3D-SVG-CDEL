'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path');
const {chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,base:process.env.PDS_SOURCE_COMMIT||null,suite:'shared-controlled-input',checks:[],errors:[]};
function check(name,pass){report.checks.push({name,passed:!!pass});assert.ok(pass,name)}
test('controlled input variants and offline preview',async()=>{
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=browser.version();
 const page=await browser.newPage({viewport:{width:320,height:780},hasTouch:true,reducedMotion:'reduce'});
 page.on('pageerror',e=>report.errors.push(String(e)));
 await page.setContent('<html data-theme="light"><main style="padding:8px"><div id="a"></div><div id="b"></div></main></html>');
 await page.addStyleTag({path:join(root,'pds.css')});
 for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
 for(const theme of ['light','dark'])for(const variant of ['text','search','textarea']){
 const n=theme+' '+variant;
 await page.evaluate(({theme,variant})=>{
 document.documentElement.dataset.theme=theme;window.events=[];window.accept=true;
 window.h=PDSComponents.mountInput(document.querySelector('#a'),{variant,label:'<b>族語欄位</b>',value:'',hint:'說明',maxLength:20,name:'q',required:true,onChange(v){events.push(v);if(accept)h.setState({value:v});}});
 window.other=PDSComponents.mountInput(document.querySelector('#b'),{label:'另一欄位',value:'原值',onChange(){}});
 },{theme,variant});
 const field=page.locator('#a .u-input');
 check(n+' visible label literal',await page.locator('#a label').innerText()==='<b>族語欄位</b>'&&await page.locator('#a b').count()===0);
 check(n+' label association',await field.evaluate(e=>e.labels[0].htmlFor===e.id&&e.id!==other.field.id));
 check(n+' no overflow / touch',await field.evaluate(e=>e.getBoundingClientRect().height>=44&&document.documentElement.scrollWidth<=innerWidth));
 check(n+' native semantics',await field.evaluate(e=>e.required&&e.name==='q'&&e.maxLength===20&&['text','search','textarea'].includes(e.type)));
 await field.tap();await page.keyboard.type('abc');
 check(n+' accepted keyboard input',await page.evaluate(()=>h.state.value==='abc'&&events.length===3&&other.state.value==='原值'));
 await page.evaluate(()=>{accept=false});await page.keyboard.type('z');
 check(n+' rejected input restores value',await field.inputValue()==='abc'&&await page.evaluate(()=>events.at(-1)==='abcz'));
 await page.evaluate(()=>{accept=true;events=[];h.field.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));h.field.value='卑';h.field.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));h.setState({hint:'更新提示'});});
 check(n+' composing not interrupted',await page.evaluate(()=>events.length===0&&h.field.value==='卑'&&h.state.value==='abc'));
 await page.evaluate(()=>{h.field.value='卑南語';h.field.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'卑南語'}));h.field.dispatchEvent(new InputEvent('input',{bubbles:true}));});
 check(n+' composition commits once',await page.evaluate(()=>h.state.value==='卑南語'&&events.length===1));
 await page.evaluate(()=>h.setState({error:'<script>錯誤</script>'}));
 check(n+' error described and literal',await field.evaluate(e=>e.getAttribute('aria-invalid')==='true'&&e.getAttribute('aria-describedby').split(' ').length===2&&document.getElementById(e.id+'-error').textContent==='<script>錯誤</script>'));
 check(n+' invalid patch atomic',await page.evaluate(()=>{try{h.setState({value:'超'.repeat(21),error:''});return false}catch{return h.state.error.includes('錯誤')&&h.state.value==='卑南語'}}));
 await page.evaluate(()=>h.setState({readOnly:true,error:''}));await field.focus();await page.keyboard.type('x');
 check(n+' native readonly',await field.inputValue()==='卑南語'&&await page.evaluate(()=>events.length===1));
 await page.evaluate(()=>h.setState({readOnly:false,disabled:true}));
 check(n+' native disabled',await field.isDisabled());
 await page.evaluate(()=>h.setState({disabled:false,value:'',error:''}));
 check(n+' external clear',await field.inputValue()===''&&await field.getAttribute('aria-invalid')==='false');
 check(n+' reduced motion',await field.evaluate(e=>getComputedStyle(e).transitionDuration==='0s'));
 check(n+' disposal and isolation',await page.evaluate(()=>{const old=h.field;h.dispose();old.dispatchEvent(new InputEvent('input',{bubbles:true}));other.dispose();return h.disposed&&other.disposed&&!h.setState({value:'x'})&&events.length===1&&document.querySelector('#a').childElementCount===0}));
 }
 await page.evaluate(()=>{window.detached=PDSComponents.mountInput(document.querySelector('#a'),{label:'卸載',value:'',onChange(){}});detached.element.remove()});
 await page.waitForFunction(()=>detached.disposed);
 check('detached lifecycle cleanup',await page.evaluate(()=>detached.disposed&&!detached.setState({value:'x'})));
 check('no browser errors',report.errors.length===0);
 await page.close();
 const offline=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 const network=[];offline.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});offline.on('pageerror',e=>report.errors.push(String(e)));
 await offline.goto('file://'+join(root,'index.html'));
 await offline.locator('#shared-input-preview summary').click();
 const input=offline.locator('#shared-input-host .u-input');await input.fill('pinuyumayan');
 check('offline preview accepts input',await offline.locator('#shared-input-state').innerText()==='目前字數：11');
 await offline.locator('#shared-input-variant').selectOption('textarea');
 await offline.locator('#shared-input-host textarea').fill('族語\n學習');
 await offline.locator('#shared-input-variant').selectOption('search');
 check('offline multiline transition',await offline.locator('#shared-input-host input').inputValue()==='族語 學習');
 await offline.locator('#shared-input-error').check();
 check('offline error state',await offline.locator('#shared-input-host .u-input').getAttribute('aria-invalid')==='true');
 await offline.locator('#shared-input-clear').click();
 check('offline external reset',await offline.locator('#shared-input-host .u-input').inputValue()==='');
 check('offline zero HTTP and errors',network.length===0&&report.errors.length===0);
 report.status='passed';
}catch(e){report.status='failed';report.failure=String(e);throw e}
finally{await browser?.close();writeFileSync(join(root,'test-results/shared-input-v'+report.version.split('.').slice(0,2).join('')+'.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(x=>x.passed).length,errors:report.errors,failure:report.failure}))}
});
