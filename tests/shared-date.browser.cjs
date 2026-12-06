'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path'),{chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,base:'e05cf450431f8fd25b34d0e7a38ded49616e2a80',suite:'controlled-civil-date',checks:[],errors:[],physicalPaintFpsMeasured:false,productionApiTested:false};
function check(name,pass){report.checks.push({name,passed:!!pass});assert.ok(pass,name)}
test('controlled native date and range',async()=>{
 let browser;
 try{
 browser=await chromium.launch({args:['--no-sandbox']});report.browser=browser.version();
 for(const viewport of [{width:320,height:780},{width:1280,height:800}]){
  const p=await browser.newPage({viewport,hasTouch:viewport.width===320,reducedMotion:'reduce'});
  p.setDefaultTimeout(5000);p.on('pageerror',e=>report.errors.push(String(e)));
  await p.setContent('<html data-theme="light"><main style="padding:8px"><form id="a"></form><div id="b"></div></main></html>');
  await p.addStyleTag({path:join(root,'pds.css')});
  for(const f of ['pds-motion-clock.js','pds-components.js'])await p.addScriptTag({path:join(root,f)});
  for(const theme of ['light','dark']){
   const n=viewport.width+' '+theme;
   await p.evaluate(theme=>{
    document.documentElement.dataset.theme=theme;window.events=[];window.accept=true;
    window.h=PDSComponents.mountDateField(document.querySelector('#a'),{variant:'range',label:'活動日期',start:'2024-02-29',end:'2024-03-10',min:'2024-01-01',max:'2024-12-31',hint:'日期區間',startName:'from',endName:'to',onChange(v){events.push(v);if(accept)h.setState(v)}});
    window.other=PDSComponents.mountDateField(document.querySelector('#b'),{label:'另一日期',start:'2026-12-06',onChange(){}});
    PDSComponents.enhance(document.querySelector('main'));
   },theme);
   const start=p.locator('#a input').first(),end=p.locator('#a input').last();
   check(n+' native opt-out and accessible names',await start.isVisible()&&await end.isVisible()&&await p.getByLabel('起日',{exact:true}).count()===1&&await p.getByLabel('迄日',{exact:true}).count()===1);
   check(n+' leap day and dynamic bounds',await start.inputValue()==='2024-02-29'&&await start.getAttribute('max')==='2024-03-10'&&await end.getAttribute('min')==='2024-02-29');
   check(n+' layout and touch target',await start.evaluate(e=>e.getBoundingClientRect().height>=44&&document.documentElement.scrollWidth<=innerWidth));
   await start.fill('2024-03-02');check(n+' accepted change',await p.evaluate(()=>h.state.start==='2024-03-02'&&events.length===1)&&await end.getAttribute('min')==='2024-03-02');
   await p.evaluate(()=>accept=false);await end.fill('2024-03-20');check(n+' rejected change restored',await end.inputValue()==='2024-03-10'&&await p.evaluate(()=>events.length===2));
   await start.fill('2024-03-30');check(n+' inverted range blocked',await start.inputValue()==='2024-03-02'&&await p.evaluate(()=>events.length===2)&&await start.getAttribute('aria-invalid')==='true');
   await p.evaluate(()=>{accept=true;h.setState({start:'2024-02-29',end:'2024-04-01',error:'請核對日期'});});
   check(n+' owner change and described error',await start.inputValue()==='2024-02-29'&&await end.inputValue()==='2024-04-01'&&await start.evaluate(e=>e.getAttribute('aria-describedby').split(' ').every(id=>document.getElementById(id).textContent))&&await p.evaluate(()=>events.length===2));
   check(n+' invalid patch atomic',await p.evaluate(()=>{for(const patch of [{start:'2023-02-29',disabled:true},{start:'2024-04-30'},{min:'2024-04-02'},{start:'2024-02-30'},{min:'2024-12-31',max:'2024-01-01'}]){try{h.setState(patch);return false}catch(e){if(!(e instanceof TypeError))return false}}return h.state.start==='2024-02-29'&&!h.state.disabled;}));
   await p.evaluate(()=>{h.setState({error:'',required:true,start:'',end:''});});check(n+' required empty invalid',await start.evaluate(e=>!e.checkValidity()&&e.validity.valueMissing)&&await end.evaluate(e=>e.validity.valueMissing));
   await p.evaluate(()=>h.setState({start:'2024-03-01',end:'2024-04-01',readOnly:true}));check(n+' readonly',await start.evaluate(e=>e.readOnly));
   await p.evaluate(()=>{h.startField.value='2024-03-02';h.startField.dispatchEvent(new Event('change',{bubbles:true}));});
   check(n+' readonly rejects synthetic change',await start.inputValue()==='2024-03-01'&&await p.evaluate(()=>events.length===2));
   await p.evaluate(()=>h.setState({readOnly:false,disabled:true}));check(n+' disabled form omitted',await start.isDisabled()&&await p.evaluate(()=>new FormData(document.querySelector('#a')).get('from')===null));
   await p.evaluate(()=>{h.setState({disabled:false});document.querySelector('#a').reset()});check(n+' form reset and stable local dates',await p.evaluate(()=>new FormData(document.querySelector('#a')).get('from')==='2024-03-01'&&new FormData(document.querySelector('#a')).get('to')==='2024-04-01'&&events.length===2));
   check(n+' single instance isolation',await p.evaluate(()=>other.state.start==='2026-12-06'&&other.endField===null));
   await start.focus();check(n+' focus',await start.evaluate(e=>document.activeElement===e));
   await p.emulateMedia({forcedColors:'active'});check(n+' forced colors focus and native field',await start.evaluate(e=>getComputedStyle(e).forcedColorAdjust==='auto'&&e.type==='date'));await p.emulateMedia({forcedColors:'none'});
   await p.evaluate(()=>{const old=h.startField;h.dispose();other.dispose();old.value='2024-04-01';old.dispatchEvent(new Event('change',{bubbles:true}));});
   check(n+' lifecycle and stale events',await p.evaluate(()=>h.disposed&&!h.setState({start:''})&&events.length===2&&!document.querySelector('#a').childElementCount));
  }
  await p.evaluate(()=>{window.detached=PDSComponents.mountDateField(document.querySelector('#a'),{label:'日期',start:'',onChange(){}});detached.element.remove()});
  await p.waitForFunction(()=>detached.disposed);check(viewport.width+' detached auto cleanup',await p.evaluate(()=>detached.disposed));await p.close();
 }
 check('zero JS errors',report.errors.length===0);report.status='passed';
 }catch(e){report.status='failed';report.errors.push(String(e));throw e}finally{await browser?.close();writeFileSync(join(root,'test-results/shared-date-v224.json'),JSON.stringify(report,null,2)+'\n')}
});
