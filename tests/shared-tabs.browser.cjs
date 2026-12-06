'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
const root=join(__dirname,'..');
const report={version:require('../package.json').version,suite:'controlled-shared-tabs',source:process.env.PDS_SOURCE_COMMIT||null,checks:[],errors:[]};
const check=(name,passed)=>{report.checks.push({name,passed:!!passed});assert.ok(passed,name);};
test('existing tab variants use one controlled selection mechanism',async()=>{
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  page.on('pageerror',e=>report.errors.push(String(e)));
  await page.setContent('<html data-theme="light"><main><div id="a"></div><div id="b"></div></main></html>');
  await page.addStyleTag({content:readFileSync(join(root,'pds.css'),'utf8')});
  for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
  await page.evaluate(()=>{window.entries=[{id:'culture',label:'文化'},{id:'disabled',label:'停用',disabled:true},{id:'language',label:'族語'},{id:'archive',label:'<b>影音</b>'}];window.requests=[];});
  for(const theme of ['light','dark'])for(const variant of ['underline','pill','cardtabs','scrolltabs','vertical','segmented']){
   await page.evaluate(({theme,variant})=>{
    document.documentElement.dataset.theme=theme;
    window.h=PDSComponents.mountTabs(document.querySelector('#a'),{items:entries,selectedId:'culture',variant,onSelect:id=>requests.push(id)});
    window.other=PDSComponents.mountTabs(document.querySelector('#b'),{items:entries,selectedId:'language',variant,onSelect:id=>requests.push('other:'+id)});
    h.panel.textContent='owner content';requests.length=0;
   },{theme,variant});
   const tag=theme+' '+variant, a=page.locator('#a'), b=page.locator('#b'),t=a.getByRole('tab');
   check(tag+' initial selected',await t.nth(0).getAttribute('aria-selected')==='true');
   check(tag+' literal labels',await t.nth(3).innerText()==='<b>影音</b>'&&await t.nth(3).locator('b').count()===0);
   await t.nth(2).tap();
   check(tag+' request without optimistic selection',await page.evaluate(()=>requests.join(',')==='language'&&h.selectedId==='culture'));
   check(tag+' external commit',await page.evaluate(()=>h.setSelected('language')&&h.selectedId==='language'&&h.panel.textContent==='owner content'));
   check(tag+' single selected and roving focus',await a.locator('[role=tab][aria-selected=true]').count()===1&&await t.nth(2).getAttribute('tabindex')==='0');
   check(tag+' disabled and invalid rejected',await page.evaluate(()=>!h.setSelected('disabled')&&!h.setSelected('missing')));
   check(tag+' instance isolation',await page.evaluate(()=>other.selectedId==='language'&&h.panel.id!==other.panel.id&&h.panel.getAttribute('aria-labelledby')!==other.panel.getAttribute('aria-labelledby')));
   await page.evaluate(()=>{h.setSelected('culture');requests.length=0;});
   await t.nth(0).focus();await page.keyboard.press(variant==='vertical'?'ArrowDown':'ArrowRight');
   check(tag+' keyboard skips disabled',await page.evaluate(()=>requests.join(',')==='language'));
   check(tag+' proper accessible panel relation',await page.evaluate(()=>h.panel.getAttribute('aria-labelledby')===h.element.querySelector('[aria-selected=true]').id));
   await page.evaluate(()=>{const button=document.createElement('button');button.dataset.act='loading';button.textContent='正式應用動作';window.ownerClicks=0;button.onclick=()=>ownerClicks++;h.panel.append(button);});
   await a.getByRole('button',{name:'正式應用動作'}).tap();
   check(tag+' caller-owned panel cannot trigger demo actions',await page.evaluate(()=>ownerClicks===1&&h.panel.querySelector('button').textContent==='正式應用動作'&&!h.panel.querySelector('button').disabled&&!h.element.querySelector('.demo-status')));

   check(tag+' disposal clears owners',await page.evaluate(()=>{h.dispose();other.dispose();return h.disposed&&other.disposed&&!h.setSelected('archive')&&document.querySelector('#a').childElementCount===0&&document.querySelector('#b').childElementCount===0;}));
  }
  check('duplicate IDs rejected before mounting',await page.evaluate(()=>{try{PDSComponents.mountTabs(document.querySelector('#a'),{items:[entries[0],entries[0]],selectedId:'culture',onSelect:()=>{}});return false;}catch{return document.querySelector('#a').childElementCount===0;}}));
  check('no browser errors',report.errors.length===0);
  report.status='passed';
 }catch(e){report.status='failed';report.failure=String(e);throw e;}finally{
  await browser?.close();
  writeFileSync(join(root,'test-results/shared-tabs-v'+report.version.split('.').slice(0,2).join('')+'.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(x=>x.passed).length,errors:report.errors,failure:report.failure}));
 }
});
