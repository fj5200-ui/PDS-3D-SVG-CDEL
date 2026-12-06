'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const root=join(__dirname,'..');
const report={suite:'overlay-stack',version:require('../package.json').version,checks:[],errors:[],physicalPaintFpsMeasured:false,productionApiTested:false};
const check=(name,ok,detail)=>{report.checks.push({name,passed:!!ok,detail});console.log(name,!!ok);};
const css=readFileSync(join(root,'pds.css'),'utf8');
const html='<button id="open-parent" class="u-btn" data-act="dialog" data-dialog-target="parent">開啟抽屜</button><button id="open-other" class="u-btn" data-act="dialog" data-dialog-target="other">開啟說明</button><dialog id="parent" class="drawer" aria-label="編輯"><button id="close-parent" class="u-btn" data-act="close-dialog">關閉抽屜</button><button id="open-child" class="u-btn" data-act="dialog" data-dialog-target="child">開啟確認</button><label><span>分類</span><select name="kind"><option value="a">文化</option><option value="b">語言</option></select></label><dialog id="child" class="sheet" aria-label="確認"><button id="close-child" class="u-btn" data-act="close-dialog">取消</button><button id="confirm-child" class="u-btn" data-act="confirm-dialog">確認</button></dialog></dialog><dialog id="other" aria-label="說明"><button id="close-other" class="u-btn" data-act="close-dialog">關閉說明</button></dialog>';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=b.version();
 try{
 const page=await b.newPage({viewport:{width:390,height:844},hasTouch:true});page.on('pageerror',e=>report.errors.push(String(e)));page.setDefaultTimeout(3000);
 const setup=async(theme,width,mode='reduced',shadow=false)=>{
  await page.setViewportSize({width,height:844});await page.setContent('<!doctype html><html lang="zh-Hant" data-theme="'+theme+'"><style>'+css+'</style><main></main>');
  for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
  await page.evaluate(({html,css,mode,shadow})=>{PDSMotionClock.setMode(mode);window.host=document.querySelector('main');window.sr=shadow?host.attachShadow({mode:'closed'}):null;if(sr){const s=document.createElement('style');s.textContent=css;sr.append(s);}window.R=document.createElement('section');(sr||host).append(R);R.innerHTML=html;window.$=id=>R.querySelector('#'+id);window.active=()=>sr?sr.activeElement:document.activeElement;PDSComponents.bind(R);},{html,css,mode,shadow});
 };
 const state=()=>page.evaluate(()=>({parent:$('parent').open,child:$('child').open,other:$('other').open,picker:!!document.querySelector('.pds-picker'),focus:active()?.id||active()?.className||'',status:R.querySelector('.demo-status')?.textContent||''}));
 const click=id=>page.evaluate(id=>$(id).click(),id);
 const wait=ms=>page.waitForTimeout(ms);
 for(const theme of ['light','dark'])for(const width of [320,1200]){
  const label=theme+'/'+width+' ';
  await setup(theme,width);
  await page.locator('#open-other').click();await wait(90);
  let s=await state();check(label+' explicit target opens other only',s.other&&!s.parent&&!s.child,s);
  if(s.other){await page.locator('#close-other').click();await wait(90);s=await state();check(label+' close button closes own dialog and restores opener',!s.other&&s.focus==='open-other',s);}else check(label+' close button closes own dialog and restores opener',false,s);
  await setup(theme,width);await page.locator('#open-parent').click();await page.locator('#open-child').click();await wait(90);
  s=await state();check(label+' nested target opens child above parent',s.parent&&s.child&&!s.other,s);
  if(s.child){await page.keyboard.press('Escape');await wait(90);s=await state();check(label+' Escape closes top only and restores child trigger',s.parent&&!s.child&&s.focus==='open-child',s);await page.keyboard.press('Escape');await wait(90);s=await state();check(label+' second Escape closes parent and restores opener',!s.parent&&!s.child&&s.focus==='open-parent',s);}else{check(label+' Escape closes top only and restores child trigger',false,s);check(label+' second Escape closes parent and restores opener',false,s);}
  await setup(theme,width);await page.locator('#open-parent').click();await page.locator('#open-child').click();s=await state();if(s.child)await page.locator('#confirm-child').click();await wait(90);s=await state();check(label+' nested confirm keeps parent open',s.parent&&!s.child&&s.status.includes('已完成'),s);
  await setup(theme,width);await page.locator('#open-parent').click();await page.locator('[name=kind] + button').tap();await wait(90);s=await state();check(label+' portaled picker opens above parent',s.parent&&s.picker,s);await page.keyboard.press('Escape');await wait(90);s=await state();check(label+' picker Escape returns focus inside parent',s.parent&&!s.picker&&String(s.focus).includes('pds-field-trigger'),s);
  await page.locator('[name=kind] + button').click();await page.evaluate(()=>$('parent').close());await wait(120);s=await state();check(label+' external parent close removes picker and restores opener',!s.parent&&!s.picker&&s.focus==='open-parent',s);
  await setup(theme,width);await page.locator('#open-parent').click();await page.locator('#open-child').click();const childWasOpen=(await state()).child;await click('close-parent');await wait(90);s=await state();check(label+' explicit parent close clears descendants',childWasOpen&&!s.parent&&!s.child,s);
 }
 await setup('dark',390,'reduced',true);await click('open-parent');await page.evaluate(()=>R.querySelector('[name=kind] + button').click());await wait(90);await page.evaluate(()=>$('parent').remove());await wait(130);check('closed shadow parent removal clears portal',!await page.evaluate(()=>document.querySelector('.pds-picker')!==null));
 await setup('light',390,'full');await page.locator('#open-parent').click();await page.waitForTimeout(420);await page.locator('#open-child').click();await page.waitForTimeout(420);let s=await state();check('full motion nested dialog opened',s.parent&&s.child,s);await page.keyboard.press('Escape');await wait(400);s=await state();check('full motion child exits, focus returns to parent',s.parent&&!s.child&&s.focus==='open-child',s);await page.keyboard.press('Escape');await wait(400);s=await state();check('full motion parent exits, no stale animation',!s.parent&&!s.child&&s.focus==='open-parent'&&await page.evaluate(()=>[...R.querySelectorAll('dialog')].every(d=>!d.dataset.pdsDialogPhase)),s);
 await setup('light',390);await page.locator('#open-parent').click();await page.locator('#open-child').click();await page.evaluate(()=>R.querySelector('[name=kind] + button').click());s=await state();check('background control cannot replace top dialog',s.parent&&s.child&&!s.picker,s);
 await page.locator('#close-child').focus();await page.keyboard.press('Tab');check('Tab stays inside top dialog',await page.evaluate(()=>$('child').contains(active())),await state());
 await page.evaluate(()=>{$('child').close();$('open-child').click()});await wait(120);s=await state();check('same-turn close/reopen keeps new dialog session',s.parent&&s.child,s);
 await page.keyboard.press('Escape');await wait(120);s=await state();check('reopened dialog Escape restores opener',s.parent&&!s.child&&s.focus==='open-child',s);
 await page.locator('[name=kind] + button').click();await page.evaluate(()=>R.querySelector('[name=kind] + button').remove());await wait(120);s=await state();check('removed picker trigger closes portal and retains parent focus',s.parent&&!s.picker&&await page.evaluate(()=>active()===$('parent')||$('parent').contains(active())),s);
 await setup('dark',390,'full');await page.locator('#open-parent').click();await page.waitForTimeout(420);await page.locator('#open-child').click();await page.waitForTimeout(420);await page.keyboard.press('Escape');await page.evaluate(()=>R.dataset.pdsMotion='off');await page.waitForFunction(()=>!$('child').open,{},{timeout:1000});s=await state();check('scoped motion-off settles child exit and restores focus',s.parent&&!s.child&&s.focus==='open-child'&&await page.evaluate(()=>!$('child').dataset.pdsDialogPhase),s);
 await page.keyboard.press('Escape');await wait(120);s=await state();check('scoped motion-off closes parent without stale phase',!s.parent&&!s.child&&s.focus==='open-parent',s);
 await setup('dark',390);await page.locator('#open-parent').click();await page.locator('[name=kind] + button').click();await page.evaluate(()=>PDSComponents.dispose(R));await wait(120);s=await state();check('owner disposal closes all layers and frees motion',!s.parent&&!s.child&&!s.picker&&await page.evaluate(()=>PDSMotionClock.getStats().trackedGroups===0),s);
 check('no JavaScript errors',report.errors.length===0,report.errors);
 }finally{await b.close();report.passed=report.checks.length>0&&report.checks.every(c=>c.passed)&&report.errors.length===0;mkdirSync(join(root,'test-results'),{recursive:true});writeFileSync(join(root,'test-results/overlay-stack.json'),JSON.stringify(report,null,2)+'\n');}
 assert.ok(report.passed);
})().catch(e=>{console.error(e);process.exitCode=1});
