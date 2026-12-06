'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path'),{chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,base:'9f3a80541954985d8098e105bec9815ccf42b501',suite:'controlled-multi-select',checks:[],errors:[],physicalPaintFpsMeasured:false,productionApiTested:false};
function check(name,pass){report.checks.push({name,passed:!!pass});assert.ok(pass,name)}
test('controlled checkbox disclosure and lifecycle',async()=>{
 let browser;
 try{
 browser=await chromium.launch({args:['--no-sandbox']});report.browser=browser.version();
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
    window.items=[{id:'a',label:'<b>文化</b>'},{id:'b',label:'影音'},{id:'c',label:'停用',disabled:true},{id:'d',label:'收藏'}];
    window.h=PDSComponents.mountMultiSelect(document.querySelector('#a'),{label:'分類',items,selectedIds:['c'],hint:'選擇分類',name:'scope',onChange(ids){events.push([...ids]);if(accept)h.setState({selectedIds:ids});}});
    window.other=PDSComponents.mountMultiSelect(document.querySelector('#b'),{label:'其他',items,selectedIds:[],onChange(){}});
   },theme);
   const summary=page.locator('#a summary'),group=page.locator('#a fieldset'),a=group.locator('input[value=a]'),b=group.locator('input[value=b]'),c=group.locator('input[value=c]'),clear=group.getByRole('button',{name:'清除可選項目'});
   check(n+' collapsed and count',await summary.textContent()==='分類 · 1 項'&&!await group.isVisible());
   await summary.focus();await page.keyboard.press('Enter');check(n+' native keyboard disclosure',await group.isVisible());
   check(n+' literal label and disabled checked',await group.getByText('<b>文化</b>',{exact:true}).count()===1&&await group.locator('b').count()===0&&await c.isChecked()&&await c.isDisabled());
   check(n+' fit and touch size',await a.evaluate(e=>e.closest('label').getBoundingClientRect().height>=44&&document.documentElement.scrollWidth<=innerWidth));
   await a.focus();await page.keyboard.press('Space');
   check(n+' keyboard intent accepted',await a.isChecked()&&await page.evaluate(()=>h.state.selectedIds.join(',')==='a,c'&&events.length===1));
   if(viewport.width===320)await b.tap();else await b.click();
   check(n+' second intent accepted',await b.isChecked()&&await page.evaluate(()=>h.state.selectedIds.join(',')==='a,b,c'&&events.length===2));
   await page.evaluate(()=>accept=false);await a.click();
   check(n+' rejected intent restores',await a.isChecked()&&await page.evaluate(()=>events.length===3));
   await page.evaluate(()=>{const f=h.element.querySelector('[value=c]');f.checked=false;f.dispatchEvent(new Event('change',{bubbles:true}));});
   check(n+' disabled intent ignored',await c.isChecked()&&await page.evaluate(()=>events.length===3));
   await page.evaluate(()=>{accept=true;h.setState({selectedIds:['c','d'],error:'錯誤'});const copy=h.state;copy.selectedIds.push('a');});
   check(n+' owner update defensive copy and error',await page.evaluate(()=>h.state.selectedIds.join(',')==='c,d'&&events.length===3)&&await group.getAttribute('aria-invalid')==='true'&&await group.evaluate(e=>e.getAttribute('aria-describedby').split(' ').every(id=>document.getElementById(id).textContent)));
   await page.evaluate(()=>{try{h.setState({selectedIds:['a','a'],disabled:true})}catch(e){}});
   check(n+' atomic invalid update',await page.evaluate(()=>!h.state.disabled&&h.state.selectedIds.join(',')==='c,d'));
   await clear.click();check(n+' clear preserves locked value',await c.isChecked()&&await page.evaluate(()=>h.state.selectedIds.join(',')==='c'&&events.length===4));
   await page.evaluate(()=>{h.setState({selectedIds:['a','c']});document.querySelector('#a').reset()});
   check(n+' reset owner state and form data',await a.isChecked()&&await c.isChecked()&&await page.evaluate(()=>new FormData(document.querySelector('#a')).getAll('scope').join(',')==='a'&&events.length===4));
   check(n+' mount isolation',await page.evaluate(()=>other.state.selectedIds.length===0&&!other.element.querySelector('input').checked));
   await page.evaluate(()=>h.setState({disabled:true}));check(n+' disabled group',await a.isDisabled()&&await clear.isDisabled());
   await page.evaluate(()=>h.setState({disabled:false,error:''}));await a.focus();check(n+' native focus',await a.evaluate(e=>document.activeElement===e&&getComputedStyle(e).appearance==='auto'));
   await page.emulateMedia({forcedColors:'active'});check(n+' high contrast native',await a.evaluate(e=>getComputedStyle(e).appearance==='auto'));await page.emulateMedia({forcedColors:'none'});
   await page.evaluate(()=>{let old=h.element.querySelector('input');h.dispose();other.dispose();old.checked=false;old.dispatchEvent(new Event('change',{bubbles:true}));});
   check(n+' disposal and stale event',await page.evaluate(()=>h.disposed&&!h.setState({selectedIds:[]})&&events.length===4&&!document.querySelector('#a').childElementCount));
  }
  await page.evaluate(()=>{window.detached=PDSComponents.mountMultiSelect(document.querySelector('#a'),{label:'移除',items:[{id:'a',label:'A'}],selectedIds:[],onChange(){}});detached.element.remove()});
  await page.waitForFunction(()=>detached.disposed);check(viewport.width+' auto cleanup',await page.evaluate(()=>detached.disposed));await page.close();
 }
 check('zero page errors',report.errors.length===0);report.status='passed';
 }catch(e){report.status='failed';report.errors.push(String(e));throw e}finally{await browser?.close();writeFileSync(join(root,'test-results/shared-multi-v223.json'),JSON.stringify(report,null,2)+'\n')}
});
