'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const root=join(__dirname,'..');
const report={suite:'picker-safety',checks:[],errors:[],productionApiTested:false};
const check=(name,ok)=>{report.checks.push({name,passed:!!ok});console.log(name,!!ok)};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=browser.version();
 try {
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 page.on('pageerror',e=>report.errors.push(String(e)));
 const setup=async(theme='light',disabled=false)=>{
 await page.setContent('<html data-theme="'+theme+'" data-pds-motion="reduced"><style>'+readFileSync(join(root,'pds.css'),'utf8')+'</style><main><form><fieldset '+(disabled?'disabled':'')+'><label><span>文化類別</span><select name="category"><option value="a">A</option><optgroup label="停用群組" disabled><option value="b">B</option></optgroup><option value="c" disabled>C</option><option value="d">D</option></select></label></fieldset><select multiple name="multi"><option>A</option><option>B</option></select><select size="3" name="list"><option>A</option><option>B</option></select></form></main>');
 for(const f of ['pds-motion-clock.js','pds-components.js']) await page.addScriptTag({path:join(root,f)});
 await page.evaluate(()=>{window.events=[];const x=document.querySelector('[name=category]');x.addEventListener('change',()=>events.push(x.value));PDSComponents.enhance(document.querySelector('main'))});
 };
 const trigger=page.locator('[name=category] + button'),dialog=page.locator('.pds-picker[open]');
 for(const theme of ['light','dark']){
 await setup(theme);
 check(theme+' native multi/list preserved',await page.evaluate(()=>!document.querySelector('[name=multi]').hidden&&!document.querySelector('[name=list]').hidden));
 await trigger.click();
 check(theme+' optgroup option disabled',await dialog.locator('[data-index="1"]').isDisabled());
 check(theme+' individually disabled option disabled',await dialog.locator('[data-index="2"]').isDisabled());
 await page.keyboard.press('End');
 check(theme+' End focuses last eligible option',await dialog.locator('[data-index="3"]').evaluate(e=>e===document.activeElement));
 await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.querySelector('.pds-picker')&&document.querySelector('[name=category] + button').getAttribute('aria-expanded')==='false');
 check(theme+' selected value submitted once and focus restored',await page.evaluate(()=>document.querySelector('[name=category]').value==='d'&&events.join()==='d'&&document.activeElement===document.querySelector('[name=category] + button')));
 await trigger.click();
 await page.evaluate(()=>{const x=document.querySelector('[name=category]');x.options[0].disabled=true;const b=document.querySelector('.pds-picker [data-index="0"]');b?.click()});
 await page.waitForTimeout(80);
 check(theme+' live revoked option cannot commit',await page.evaluate(()=>document.querySelector('[name=category]').value==='d'&&events.length===1));
 await setup(theme);
 await trigger.click();
 await page.evaluate(()=>{const x=document.querySelector('[name=category]');x.prepend(new Option('插入項目','new'));document.querySelector('.pds-picker [data-index="3"]')?.click()});
 await page.waitForTimeout(80);
 check(theme+' stale option index cannot commit',await page.evaluate(()=>document.querySelector('[name=category]').value==='a'&&events.length===0));
 await setup(theme,true);
 check(theme+' disabled fieldset blocks custom trigger',await trigger.isDisabled());
 await page.evaluate(()=>document.querySelector('fieldset').disabled=false);
 await page.waitForTimeout(80);
 check(theme+' fieldset enabled restores trigger',await trigger.isEnabled());
 await trigger.tap();
 await page.evaluate(()=>document.querySelector('fieldset').disabled=true);
 await page.waitForTimeout(80);
 check(theme+' disabling open control closes picker',await dialog.count()===0);
 await setup(theme);
 await page.evaluate(()=>{const x=document.querySelector('[name=category]');x.selectedIndex=1;x.dispatchEvent(new Event('change',{bubbles:true}));});
 await trigger.click();
 check(theme+' disabled selected option falls back to eligible focus',await dialog.locator('[data-index="0"]').evaluate(e=>e===document.activeElement));
 await page.keyboard.press('Escape');await page.waitForTimeout(80);
 check(theme+' cancel does not change value or emit',await page.evaluate(()=>document.querySelector('[name=category]').value==='b'&&events.length===1));
 await setup(theme);
 await page.evaluate(()=>{const x=document.querySelector('[name=category]');x.options[3].value='a';});await trigger.click();await dialog.locator('[data-index=\"3\"]').click();await page.waitForFunction(()=>!document.querySelector('.pds-picker'));
 check(theme+' duplicate values preserve selected index',await page.evaluate(()=>document.querySelector('[name=category]').selectedIndex===3&&events.length===1));
 await page.evaluate(()=>document.querySelector('[name=category]').multiple=true);await page.waitForTimeout(80);
 check(theme+' changing to multiple restores native field',await page.evaluate(()=>!document.querySelector('[name=category]').hidden&&getComputedStyle(document.querySelector('[name=category] + button')).display==='none'));
 await page.evaluate(()=>document.querySelector('[name=category]').multiple=false);await page.waitForTimeout(80);
 check(theme+' changing back restores custom field',await trigger.isVisible());
 await setup(theme);
 await trigger.click();await page.evaluate(()=>PDSComponents.dispose(document.querySelector('main')));
 await page.waitForTimeout(80);
 check(theme+' dispose closes picker and restores native control',await page.evaluate(()=>!document.querySelector('.pds-picker')&&!document.querySelector('[name=category]').hidden&&!document.querySelector('[name=category] + button')));
 }
 check('no browser errors',report.errors.length===0);
 }finally{await browser.close();report.passed=report.checks.length>0&&report.checks.every(c=>c.passed);mkdirSync(join(root,'test-results'),{recursive:true});writeFileSync(join(root,'test-results/picker-safety.json'),JSON.stringify(report,null,2)+'\n');}
 assert.ok(report.passed);
})().catch(e=>{console.error(e);process.exitCode=1});
