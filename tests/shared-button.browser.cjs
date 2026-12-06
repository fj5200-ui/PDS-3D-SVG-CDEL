'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync,readFileSync}=require('node:fs'),{join}=require('node:path');
const {chromium}=require('playwright');
const root=join(__dirname,'..'), report={version:require('../package.json').version,source:process.env.PDS_SOURCE_COMMIT||null,suite:'shared-controlled-button',checks:[],errors:[]};
function check(name,pass){report.checks.push({name,passed:!!pass});assert.ok(pass,name);}
test('shared controlled button variants',async()=>{
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  page.on('pageerror',e=>report.errors.push(String(e)));
  await page.setContent('<html data-theme="light"><form><div id="a"></div><div id="b"></div></form></html>');
  await page.addStyleTag({content:readFileSync(join(root,'pds.css'),'utf8')});
  for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
  await page.evaluate(()=>{window.actions=0;window.submits=0;document.querySelector('form').onsubmit=e=>{e.preventDefault();submits++}});
  for(const theme of ['light','dark'])for(const variant of ['primary','secondary','outline','ghost','danger','square']){
   const prefix=theme+' '+variant;
   await page.evaluate(({theme,variant})=>{
    document.documentElement.dataset.theme=theme;actions=0;
    window.h=PDSComponents.mountButton(document.querySelector('#a'),{label:'<b>操作</b>',variant,...(variant==='square'?{icon:'search'}:{}),pressed:false,onAction:()=>actions++});
    window.other=PDSComponents.mountButton(document.querySelector('#b'),{label:'其他',onAction:()=>actions+=100});
   },{theme,variant});
   const button=page.locator('#a button');
   check(prefix+' literal accessible label',await button.getAttribute('aria-label')==='<b>操作</b>'&&await button.locator('b').count()===0);
   check(prefix+' native action only',await button.getAttribute('type')==='button'&&await button.getAttribute('data-act')===null);
   const size=await button.boundingBox();check(prefix+' touch target',size.width>=44&&size.height>=44);
   check(prefix+' initial stripe hidden',await button.evaluate(b=>getComputedStyle(b,'::after').opacity)==='0');
   await button.tap();
   check(prefix+' tap requests only',await page.evaluate(()=>actions===1&&h.state.pressed===false&&submits===0));
   await button.focus();await page.keyboard.down('Space');
   check(prefix+' keyboard stripe',await button.getAttribute('data-pds-key-pressed')==='true');
   await page.keyboard.up('Space');
   check(prefix+' keyboard click and release',await page.evaluate(()=>actions===2&&!h.button.hasAttribute('data-pds-key-pressed')));
   check(prefix+' caller commit toggle',await page.evaluate(()=>h.setState({pressed:true})&&h.state.pressed&&h.button.getAttribute('aria-pressed')==='true'));
   check(prefix+' selected stripe shown',await button.evaluate(b=>getComputedStyle(b,'::after').opacity)==='1');
   await page.evaluate(()=>h.setState({busy:true}));await button.evaluate(b=>b.click());
   check(prefix+' busy blocks action and hides stripe',await page.evaluate(()=>actions===2&&h.button.disabled&&h.button.getAttribute('aria-busy')==='true'&&getComputedStyle(h.button,'::after').opacity==='0'));
   check(prefix+' busy visibly indicated',await button.innerText().then(v=>v.includes('…')));
   await page.evaluate(()=>h.setState({busy:false,disabled:true}));await button.evaluate(b=>b.click());
   check(prefix+' disabled blocks action',await page.evaluate(()=>actions===2&&h.button.disabled));
   check(prefix+' malformed patch atomic',await page.evaluate(()=>{try{h.setState({label:'changed',busy:'yes'});return false}catch{return h.state.label==='<b>操作</b>'&&h.state.busy===false}}));
   await page.evaluate(()=>h.setState({disabled:false,label:'新標籤'}));
   check(prefix+' label and state restored',await button.getAttribute('aria-label')==='新標籤'&&!(await button.isDisabled()));
   check(prefix+' other instance unchanged',await page.evaluate(()=>other.state.label==='其他'&&!other.button.disabled));
   check(prefix+' disposal',await page.evaluate(()=>{const old=h.button;h.dispose();old.click();other.dispose();return h.disposed&&other.disposed&&!h.setState({busy:true})&&actions===2&&document.querySelector('#a').childElementCount===0;}));
  }
  check('invalid icon rejected',await page.evaluate(()=>{try{PDSComponents.mountButton(document.querySelector('#a'),{label:'X',variant:'square',icon:'<svg>',onAction:()=>{}});return false}catch{return !document.querySelector('#a').children.length;}}));
  check('plain action cannot become toggle',await page.evaluate(()=>{const a=PDSComponents.mountButton(document.querySelector('#a'),{label:'X',onAction:()=>{}});try{a.setState({pressed:true});return false}catch{return a.button.getAttribute('aria-pressed')===null}finally{a.dispose();}}));
  await page.evaluate(()=>{window.detached=PDSComponents.mountButton(document.querySelector('#a'),{label:'X',onAction:()=>actions++});detached.element.remove()});
  await page.waitForFunction(()=>detached.disposed);
  check('automatic detached cleanup',await page.evaluate(()=>detached.disposed&&!detached.setState({busy:true})));
  check('no browser errors',report.errors.length===0);
  report.status='passed';
 }catch(e){report.status='failed';report.failure=String(e);throw e;}
 finally{await browser?.close();writeFileSync(join(root,'test-results/shared-button-v'+report.version.split('.').slice(0,2).join('')+'.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(x=>x.passed).length,errors:report.errors,failure:report.failure}));}
});
