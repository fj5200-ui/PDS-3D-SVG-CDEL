'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path'),{chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,base:'f3fd0865c0541bfa4b63a89c1e7e7f9e5732c16a',suite:'controlled-select',checks:[],errors:[],physicalPaintFpsMeasured:false,productionApiTested:false};
function check(name,pass){report.checks.push({name,passed:!!pass});assert.ok(pass,name)}
test('native controlled select states and lifecycle',async()=>{
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=browser.version();
 for(const viewport of [{width:320,height:780},{width:1280,height:800}]){
  const page=await browser.newPage({viewport,hasTouch:viewport.width===320,reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);page.on('pageerror',e=>report.errors.push(String(e)));
  await page.setContent('<html data-theme="light"><main style="padding:8px"><form id="a"></form></main></html>');
  await page.addStyleTag({path:join(root,'pds.css')});
  for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
  for(const theme of ['light','dark']){
   const n=viewport.width+' '+theme;
   await page.evaluate(theme=>{
    document.documentElement.dataset.theme=theme;window.events=[];window.accept=true;
    const items=[{id:'a',label:'<b>全部</b>'},{id:'b',label:'公開'},{id:'c',label:'停用',disabled:true},{id:'d',label:'收藏'}];
    window.h=PDSComponents.mountSelect(document.querySelector('#a'),{label:'顯示範圍',items,selectedId:null,required:true,hint:'請選擇',name:'scope',onChange(id){events.push(id);if(accept)h.setState({selectedId:id});}});
   },theme);
   const field=page.getByRole('combobox',{name:'顯示範圍'});
   check(n+' native label, null and required',await field.count()===1&&await field.inputValue()===''&&await field.evaluate(e=>!e.validity.valid&&e.required&&e.name==='scope'&&e.options[0].disabled));
   check(n+' literal label and disabled option',await field.locator('option').nth(1).textContent()==='<b>全部</b>'&&await field.locator('option[value=c]').isDisabled()&&await field.locator('b').count()===0);
   check(n+' size and fit',await field.evaluate(e=>e.getBoundingClientRect().height>=44&&document.documentElement.scrollWidth<=innerWidth&&getComputedStyle(e).colorScheme===document.documentElement.dataset.theme));
   await field.selectOption('b');
   check(n+' selected intent accepted',await field.inputValue()==='b'&&await page.evaluate(()=>events.join(',')==='b'&&h.state.selectedId==='b'));
   await page.evaluate(()=>accept=false);await field.selectOption('d');
   check(n+' rejection restores owner value',await field.inputValue()==='b'&&await page.evaluate(()=>events.join(',')==='b,d'));
   await page.evaluate(()=>{h.field.value='c';h.field.dispatchEvent(new Event('change',{bubbles:true}));});
   check(n+' disabled selection cannot emit',await field.inputValue()==='b'&&await page.evaluate(()=>events.length===2));
   await page.evaluate(()=>h.setState({selectedId:'a',required:false,error:'未獲授權',hint:'選擇資料範圍'}));
   check(n+' external value and accessible error',await field.inputValue()==='a'&&await field.getAttribute('aria-invalid')==='true'&&await field.evaluate(e=>e.getAttribute('aria-describedby').split(' ').every(id=>document.getElementById(id).textContent))&&await page.evaluate(()=>events.length===2));
   await page.evaluate(()=>{accept=true});await field.selectOption('');
   check(n+' optional clear accepted',await field.inputValue()===''&&await page.evaluate(()=>events[2]===null&&h.state.selectedId===null));
   await page.evaluate(()=>{h.setState({selectedId:'d'});document.querySelector('#a').reset()});
   check(n+' reset preserves owner state',await field.inputValue()==='d'&&await page.evaluate(()=>events.length===3));
   await page.evaluate(()=>{try{h.setState({selectedId:'unknown',disabled:true})}catch(e){}});
   check(n+' invalid update atomic',await page.evaluate(()=>h.state.selectedId==='d'&&!h.state.disabled));
   await page.evaluate(()=>h.setState({disabled:true}));check(n+' disabled state',await field.isDisabled());
   await page.evaluate(()=>h.setState({disabled:false,error:''}));await page.keyboard.press('Tab');await field.focus();
   check(n+' focus and native control',await field.evaluate(e=>document.activeElement===e&&getComputedStyle(e).appearance==='auto'));
   await page.emulateMedia({forcedColors:'active'});check(n+' forced colors',await field.evaluate(e=>getComputedStyle(e).forcedColorAdjust==='auto'&&getComputedStyle(e).appearance==='auto'));await page.emulateMedia({forcedColors:'none'});
   await page.evaluate(()=>{let old=h.field;h.dispose();old.value='b';old.dispatchEvent(new Event('change',{bubbles:true}));});
   check(n+' disposal and stale event ignored',await page.evaluate(()=>h.disposed&&!h.setState({selectedId:null})&&events.length===3&&!document.querySelector('#a').childElementCount));
  }
  await page.evaluate(()=>{window.detached=PDSComponents.mountSelect(document.querySelector('#a'),{label:'移除',items:[{id:'a',label:'A'}],selectedId:null,onChange(){}});detached.element.remove()});
  await page.waitForFunction(()=>detached.disposed);check(viewport.width+' auto cleanup',await page.evaluate(()=>detached.disposed));await page.close();
 }
 check('zero page errors',report.errors.length===0);
 report.status='passed';
 }catch(e){report.status='failed';report.errors.push(String(e));throw e}finally{await browser?.close();writeFileSync(join(root,'test-results/shared-select-v222.json'),JSON.stringify(report,null,2)+'\n')}
});
