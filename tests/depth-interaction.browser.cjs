/* Real browser regression: depth ownership, scoped dialogs, touch and focus. */
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
const root=join(__dirname,'..');
const report={version:require('../package.json').version,suite:'depth-interaction',checks:[],errors:[],physicalPaintFpsMeasured:false};
const check=(name,condition,detail)=>{report.checks.push({name,passed:!!condition,detail});console.log(name,!!condition);};
const scripts=['pds-motion-clock.js','media-players.js','pds-playback.js','pds-components.js','pds-integrate.js'];
test('scoped depth, dialog and touch lifecycle',async()=>{
 const browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});
 report.browser=browser.version();
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 page.on('pageerror',e=>report.errors.push(String(e)));
 try{
  await page.setContent('<!doctype html><html lang="zh-Hant" data-theme="light"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+readFileSync(join(root,'pds.css'),'utf8')+'</style><main style="padding:12px"></main>');
  for(const file of scripts)await page.addScriptTag({path:join(root,file)});
  await page.evaluate(()=>{PDSMotionClock.setMode('full');window.h=PDSIntegrate.mountComponent(document.querySelector('main'),'card-image',{theme:'light'});});
  await page.waitForTimeout(120);
  await page.evaluate(()=>{window.frame=h.element.querySelector('.pds-cultural-card');frame.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));});
  check('mouse entrance starts two decorative tracks',await page.evaluate(()=>frame.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview').length===2));
  await page.evaluate(()=>{frame.querySelector('button').focus();});
  check('focus transfer does not stack frame tracks',await page.evaluate(()=>frame.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview').length===2));
  await page.evaluate(()=>{window.oldDepth=frame.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview');window.oldHandles=oldDepth.map(a=>a.pdsHandle);window.depthBefore=PDSMotionClock.getStats();h.playEntry();});
  const depth=await page.evaluate(()=>({old:oldDepth.map(a=>({state:a.playState,owner:a.pdsHandle?.state})),active:frame.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview').map(a=>({id:a.id,state:a.playState,owner:a.pdsHandle?.state})),newOwnerCount:new Set(frame.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview').map(a=>a.pdsHandle)).size}));
  // Count decorative ownership, not unrelated CSS focus-transition groups.
  check('explicit preview cancels the previous frame owner and owns exactly two new tracks',depth.old.length===2&&depth.old.every(a=>a.state==='idle'&&a.owner==='cancelled')&&depth.active.length===2&&depth.active.every(a=>a.owner==='running')&&depth.newOwnerCount===1,depth);
  await page.evaluate(()=>{window.firstTracks=frame.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview');frame.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'touch'}));});
  check('touch entrance cannot restart decorative preview',await page.evaluate(()=>frame.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview').length===firstTracks.length&&firstTracks.every(a=>frame.getAnimations({subtree:true}).includes(a))));
  await page.evaluate(()=>{h.dispose();});
  await page.waitForTimeout(80);
  check('card disposal releases all motion groups',await page.evaluate(()=>PDSMotionClock.getStats().trackedGroups===0));
  for(const theme of ['light','dark']){
   await page.evaluate(t=>{window.h=PDSIntegrate.mountComponent(document.querySelector('main'),'card-image',{theme:t});},theme);
   const button=page.locator('.pds-cultural-card button');
   await button.focus();
   check(theme+' card focus indicator remains inside clipping bounds',await button.evaluate(b=>{const c=b.closest('.pds-cultural-card'),r=b.getBoundingClientRect(),cr=c.getBoundingClientRect(),s=getComputedStyle(b),extent=parseFloat(s.outlineWidth)+parseFloat(s.outlineOffset);return s.outlineStyle!=='none'&&r.left-extent>=cr.left&&r.right+extent<=cr.right&&r.bottom+extent<=cr.bottom;}));
   await page.evaluate(()=>{h.dispose();});
  }
  await page.evaluate(()=>{window.h=PDSIntegrate.mountComponent(document.querySelector('main'),'profile',{theme:'dark'});h.playEntry();});
  check('avatar preview animates trim only',await page.evaluate(()=>h.element.querySelector('.pds-avatar-face').getAnimations().length===0&&h.element.querySelectorAll('.pds-avatar-bead').length===8&&h.element.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview').length===8));
  await page.evaluate(()=>h.dispose());
  // A closed shadow root exposes its element reference to the integrator.
  // Author CSS is explicitly adopted inside the test root; it does not pierce shadow boundaries.
  await page.evaluate(css=>{
    const ancestor=document.createElement('section');document.querySelector('main').append(ancestor);
    ancestor.dataset.pdsMotion='off';
    const sr=ancestor.attachShadow({mode:'closed'}),style=document.createElement('style');style.textContent=css;sr.append(style);
    const host=document.createElement('div');sr.append(host);
    window.fixture={ancestor,sr,host};
    window.h=PDSIntegrate.mountComponent(host,'date',{theme:'dark',motionMode:'full'});
    h.element.querySelector('button.pds-field-trigger').click();
  },readFileSync(join(root,'pds.css'),'utf8'));
  await page.waitForTimeout(80);
  check('outer off wins across closed shadow and portaled picker',await page.evaluate(()=>{const d=document.querySelector('.pds-picker[open]');return h.element.dataset.pdsMotion==='off'&&d?.dataset.pdsMotion==='off'&&!d.getAnimations().some(a=>a.id.startsWith('pds-dialog'));}));
  check('picker initially matches scoped dark theme',await page.evaluate(()=>{const d=document.querySelector('.pds-picker[open]');return d?.dataset.theme==='dark'&&getComputedStyle(d).getPropertyValue('--surface').trim()==='#24242e';}));
  await page.evaluate(()=>{window.selectedDay=document.querySelector('.pds-picker [data-day][aria-pressed=true]')?.dataset.day;h.setTheme('light');});await page.waitForTimeout(100);
  check('open picker follows theme changes without closing or losing selection',await page.evaluate(()=>{const d=document.querySelector('.pds-picker[open]');return d?.dataset.theme==='light'&&getComputedStyle(d).getPropertyValue('--surface').trim()==='#fff'&&d.querySelector('[data-day][aria-pressed=true]')?.dataset.day===selectedDay;}));
  await page.evaluate(()=>fixture.ancestor.removeAttribute('data-pds-motion'));await page.waitForTimeout(100);
  check('removing ancestor restriction restores scoped full policy',await page.evaluate(()=>h.element.dataset.pdsMotion==='full'&&document.querySelector('.pds-picker[open]')?.dataset.pdsMotion==='full'));
  await page.evaluate(()=>{fixture.ancestor.dataset.pdsMotion='reduced';});await page.waitForTimeout(100);
  check('dynamic ancestor reduced policy reaches open portal',await page.evaluate(()=>h.element.dataset.pdsMotion==='reduced'&&document.querySelector('.pds-picker[open]')?.dataset.pdsMotion==='reduced'));
  await page.keyboard.press('Escape');await page.waitForTimeout(100);
  check('reduced dialog closes with focus restored inside closed shadow',await page.evaluate(()=>!document.querySelector('.pds-picker[open]')&&fixture.sr.activeElement===h.element.querySelector('.pds-field-trigger')));
  await page.evaluate(()=>h.element.querySelector('.pds-field-trigger').click());
  await page.evaluate(()=>{fixture.host.remove();});await page.waitForTimeout(150);
  check('shadow removal automatically disposes mount and portal',await page.evaluate(()=>h.disposed&&!document.querySelector('.pds-picker[open]')&&!document.querySelector('.pds-picker')));
  await page.evaluate(()=>{h.dispose();fixture.ancestor.remove();});
  // Repeated modal entry/exit and focus restore at both sizes and themes.
  for(const theme of ['light','dark'])for(const width of [320,1200]){
   await page.setViewportSize({width,height:844});
   await page.evaluate(t=>{window.h=PDSIntegrate.mountComponent(document.querySelector('main'),'drawer',{theme:t});},theme);
   const trigger=page.locator('main .pds-integration button').first();
   await trigger.click();
   const d=page.locator('dialog[open]');
   await d.waitFor();
   check(theme+' '+width+' drawer entry uses native motion',await d.evaluate(x=>x.getAnimations().some(a=>a.id==='pds-dialog-drawer-enter')));
   await page.waitForTimeout(420);
   check(theme+' '+width+' drawer fits viewport',await d.evaluate(x=>{const r=x.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&x.scrollWidth<=x.clientWidth+1;}));
   await page.keyboard.press('Escape');
   await d.waitFor({state:'hidden'});
   check(theme+' '+width+' drawer restores trigger focus',await trigger.evaluate(x=>document.activeElement===x));
   await page.evaluate(()=>h.dispose());
  }
  const stripe=loc=>loc.evaluate(el=>{const c=getComputedStyle(el,'::after');return {opacity:Number(c.opacity),diagonal:c.backgroundImage.includes('repeating-linear-gradient'),pointerEvents:c.pointerEvents};});
  for(const theme of ['light','dark']){
   await page.setViewportSize({width:320,height:844});
   for(const id of ['card-image','card-horizontal']){
    await page.evaluate(([id,theme])=>{
     window.h=PDSIntegrate.mountComponent(document.querySelector('main'),id,{theme});
     const card=h.element.querySelector('.pds-cultural-card');
     card.querySelector('strong').textContent='卑南族文化探索｜長標題與跨語系展示';
     card.querySelector('small').textContent='LongUnbrokenLabelForResponsiveValidation';
     h.playEntry().forEach(a=>{a.currentTime=285;});
    },[id,theme]);
    check(theme+' '+id+' narrow long labels clear scaled corner',await page.evaluate(()=>{
     const card=h.element.querySelector('.pds-cultural-card'),corner=card.querySelector('.pds-corner-br').getBoundingClientRect();
     const items=[...card.querySelectorAll('.copy strong,.copy small,.copy button')];
     return card.scrollWidth<=card.clientWidth+1&&items.every(el=>{const r=el.getBoundingClientRect();return r.right<=corner.left+1||r.bottom<=corner.top+1;});
    }));
    await page.evaluate(()=>h.dispose());
   }
   for(const id of ['button-primary','button-secondary','button-outline','button-danger']){
    await page.evaluate(([id,theme])=>{window.h=PDSIntegrate.mountComponent(document.querySelector('main'),id,{theme});},[id,theme]);
    const button=page.locator('main .pds-integration > button').first();
    const initial=await stripe(button);
    check(theme+' '+id+' idle stripe hidden and non-intercepting',initial.opacity===0&&initial.diagonal&&initial.pointerEvents==='none');
    await button.focus();await page.keyboard.down('Space');
    check(theme+' '+id+' keyboard press stripe', (await stripe(button)).opacity===1);
    await page.keyboard.up('Space');
    if(id==='button-danger'){await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'hidden'});}
    check(theme+' '+id+' key release clears stripe',(await stripe(button)).opacity===0);
    await page.evaluate(()=>h.dispose());
   }
   for(const id of ['tabs-underline','tabs-pill','tabs-card','tabs-icon','tabs-scroll','tabs-vertical']){
    await page.evaluate(([id,theme])=>{window.h=PDSIntegrate.mountComponent(document.querySelector('main'),id,{theme});},[id,theme]);
    const tabs=page.locator('main [role=tab]');
    const verify=idx=>tabs.evaluateAll((els,idx)=>els.every((el,i)=>el.getAttribute('aria-selected')===String(i===idx)&&el.tabIndex===(i===idx?0:-1)&&Number(getComputedStyle(el,'::after').opacity)===(i===idx?1:0)),idx);
    check(theme+' '+id+' initial selected stripe only',await verify(0));
    await tabs.first().focus();await page.keyboard.press(id==='tabs-vertical'?'ArrowDown':'ArrowRight');
    check(theme+' '+id+' keyboard selection and roving focus',await verify(1)&&await tabs.nth(1).evaluate(el=>document.activeElement===el));
    await tabs.nth(2).tap();
    check(theme+' '+id+' real touch selection no stale stripe',await verify(2));
    await page.keyboard.press('Home');check(theme+' '+id+' Home returns first tab',await verify(0));
    await page.evaluate(()=>h.dispose());
   }
  }
  await page.evaluate(()=>PDSMotionClock.setMode('reduced'));
  await page.evaluate(()=>{window.h=PDSIntegrate.mountComponent(document.querySelector('main'),'tabs-pill',{theme:'dark'});});
  await page.locator('main [role=tab]').nth(1).tap();
  check('reduced mode retains tab state without depth animation',await page.evaluate(()=>h.element.querySelectorAll('[role=tab][aria-selected=true]').length===1&&h.element.querySelector('[data-tab="1"]').getAttribute('aria-selected')==='true'&&h.element.getAnimations({subtree:true}).length===0));
  await page.evaluate(()=>h.dispose());
  check('no browser errors',report.errors.length===0,report.errors);
 }finally{
  await browser.close();
  report.passed=report.checks.length>0&&report.checks.every(x=>x.passed)&&!report.errors.length;
  mkdirSync(join(root,'test-results'),{recursive:true});writeFileSync(join(root,'test-results/depth-interaction.json'),JSON.stringify(report,null,2)+'\n');
 }
 assert.ok(report.passed,'one or more depth interactions failed');
});
