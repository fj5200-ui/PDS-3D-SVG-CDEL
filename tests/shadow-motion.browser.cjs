/* Real Chromium regressions: nested shadow roots and motion ownership. */
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const root = join(__dirname,'..');
const report = {suite:'shadow-motion',checks:[],errors:[],physicalPaintFpsMeasured:false};
const check=(name,value,details)=>{report.checks.push({name,passed:!!value,details});console.log(name,!!value);};
test('composed-tree ownership and lifecycle in Chromium',async()=>{
  const browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});
  report.browser=browser.version();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.on('pageerror',e=>report.errors.push(String(e)));
    await page.setContent('<!doctype html><main></main>');
    await page.addScriptTag({path:join(root,'pds-motion-clock.js')});
    const reset=async()=>page.evaluate(()=>{
      PDSMotionClock.cleanup(document.querySelector('main'));
      document.querySelector('main').replaceChildren();
    });
    const setup=async()=>page.evaluate(()=>{
      const main=document.querySelector('main');
      const outer=document.createElement('section');main.append(outer);
      const r=outer.attachShadow({mode:'open'});const inner=document.createElement('article');r.append(inner);
      const innerRoot=inner.attachShadow({mode:'closed'});
      const target=document.createElement('div');target.style.cssText='width:80px;height:40px;background:teal';innerRoot.append(target);
      const sibling=document.createElement('div');sibling.style.cssText='width:80px;height:40px;background:blue';main.append(sibling);
      const a=target.animate([{transform:'translateX(0px)'},{transform:'translateX(20px)'}],{duration:1000,iterations:Infinity});
      const b=sibling.animate([{opacity:.4},{opacity:1}],{duration:1000,iterations:Infinity});
      const h=PDSMotionClock.trackAnimations([a],{element:target});
      const other=PDSMotionClock.trackAnimations([b],{element:sibling});
      window.fixture={main,outer,r,inner,innerRoot,target,sibling,a,b,h,other,before:[]};
    });
    await setup();
    await page.waitForFunction(()=>fixture.a.currentTime>=40&&fixture.b.currentTime>=40);
    await page.evaluate(()=>{const f=fixture;f.release1=PDSMotionClock.suspend(f.outer);f.release2=PDSMotionClock.suspend(f.outer);f.before=[f.a.currentTime,f.b.currentTime];});
    await page.waitForTimeout(180);
    check('nested closed shadow motion suspended, sibling still running',await page.evaluate(()=>fixture.a.currentTime===fixture.before[0]&&fixture.b.currentTime>fixture.before[1]));
    await page.evaluate(()=>fixture.release1());await page.waitForTimeout(120);
    check('nested reference count keeps first scope suspended',await page.evaluate(()=>fixture.a.currentTime===fixture.before[0]));
    await page.evaluate(()=>fixture.release2());await page.waitForTimeout(140);
    check('last release resumes scope',await page.evaluate(()=>fixture.a.currentTime>fixture.before[0]));
    await page.evaluate(()=>{fixture.h.pause();fixture.before[0]=fixture.a.currentTime;const release=PDSMotionClock.suspend(fixture.outer);release();});
    await page.waitForTimeout(120);
    check('scope release preserves explicit pause',await page.evaluate(()=>fixture.h.state==='paused'&&fixture.a.currentTime===fixture.before[0]));
    await page.evaluate(()=>PDSMotionClock.cleanup(fixture.outer));
    check('cleanup host cancels composed descendants only',await page.evaluate(()=>fixture.h.state==='cancelled'&&fixture.other.state==='running'));
    await page.evaluate(()=>{fixture.h.cancel();fixture.other.cancel();});await reset();

    await setup();await page.waitForFunction(()=>fixture.a.currentTime>=40);
    await page.evaluate(()=>{fixture.h.pause();fixture.other.cancel();fixture.target.remove();});await page.waitForTimeout(150);
    check('paused descendant removed inside closed shadow releases ownership',await page.evaluate(()=>fixture.h.state==='cancelled'&&PDSMotionClock.getStats().subscriptions===0));
    await page.evaluate(()=>fixture.h.cancel());await reset();

    await setup();await page.waitForFunction(()=>fixture.a.currentTime>=40);
    await page.evaluate(()=>{fixture.other.cancel();fixture.release1=PDSMotionClock.suspend(fixture.outer);fixture.before[0]=fixture.a.currentTime;});
    await page.waitForTimeout(100);
    check('fully suspended scheduler stops rAF',await page.evaluate(()=>fixture.a.currentTime===fixture.before[0]&&!PDSMotionClock.getStats().rafPending));
    await page.evaluate(()=>{fixture.main.append(fixture.target);});
    await page.waitForTimeout(180);
    check('reparent out of suspended scope rearms idle scheduler',await page.evaluate(()=>fixture.a.currentTime>fixture.before[0]));
    await page.evaluate(()=>{fixture.h.cancel();fixture.release1();});await reset();

    await page.evaluate(()=>{const el=document.createElement('div');document.querySelector('main').append(el);window.lockEl=el;window.oldRelease=PDSMotionClock.suspend(el);el.remove();});
    await page.waitForTimeout(100);
    check('detached suspension without subscribers pruned',await page.evaluate(()=>PDSMotionClock.getStats().suspendedScopes===0));
    await page.evaluate(()=>{document.querySelector('main').append(lockEl);window.newRelease=PDSMotionClock.suspend(lockEl);oldRelease();});
    check('stale release cannot release a new lock generation',await page.evaluate(()=>PDSMotionClock.getStats().suspendedScopes===1));
    await page.evaluate(()=>newRelease());
    check('new lock releases exactly once',await page.evaluate(()=>PDSMotionClock.getStats().suspendedScopes===0));await reset();

    await page.evaluate(()=>{
      const main=document.querySelector('main');const host=document.createElement('section');main.append(host);
      const r=host.attachShadow({mode:'open'});const wrapper=document.createElement('div');const slot=document.createElement('slot');slot.name='inside';wrapper.append(slot);const outside=document.createElement('slot');outside.name='outside';r.append(wrapper,outside);
      const el=document.createElement('div');el.slot='inside';el.style.cssText='width:60px;height:30px;background:red';host.append(el);
      const a=el.animate([{opacity:.5},{opacity:1}],{duration:1000,iterations:Infinity});
      window.slotFixture={host,wrapper,el,a,h:PDSMotionClock.trackAnimations([a],{element:el})};
    });
    await page.waitForFunction(()=>slotFixture.a.currentTime>=40);
    await page.evaluate(()=>{const f=slotFixture;f.release=PDSMotionClock.suspend(f.wrapper);f.before=f.a.currentTime;});
    await page.waitForTimeout(120);
    check('slotted light DOM follows shadow wrapper suspension',await page.evaluate(()=>slotFixture.a.currentTime===slotFixture.before));
    await page.evaluate(()=>{slotFixture.el.slot='outside';});await page.waitForTimeout(150);
    check('slot reassignment rearms without releasing scope',await page.evaluate(()=>slotFixture.a.currentTime>slotFixture.before&&PDSMotionClock.getStats().suspendedScopes===1));
    await page.evaluate(()=>{slotFixture.release();slotFixture.h.cancel();});await reset();

    await setup();await page.waitForFunction(()=>fixture.a.currentTime>=40);
    report.scheduler=await page.evaluate(()=>PDSMotionClock.measure(5000));
    check('scheduler cadence measured against unchanged 55–65 Hz bounds',report.scheduler.completed&&report.scheduler.withinTarget,report.scheduler.schedulerUpdateFps);
    await page.evaluate(()=>{fixture.h.cancel();fixture.other.cancel();PDSMotionClock.cleanup(fixture.main);});await reset();
    await page.evaluate(()=>{
      const main=document.querySelector('main');const host=document.createElement('section');main.append(host);
      const shadow=host.attachShadow({mode:'open'});const grid=document.createElement('div');
      grid.style.cssText='display:grid;grid-template-columns:repeat(8,30px);gap:2px';shadow.append(grid);
      for(let i=0;i<48;i++){
        const cell=document.createElement('div');cell.style.cssText='width:28px;height:28px;background:#345';grid.append(cell);
        const a=cell.animate([{opacity:.7,transform:'translateY(0px)'},{opacity:1,transform:'translateY(2px)'}],{duration:1000,iterations:Infinity});
        PDSMotionClock.trackAnimations([a],{element:cell});
        PDSMotionClock.subscribe(frame=>{cell.textContent=String(Math.floor(frame.activeElapsedMs));},{element:cell,maxFps:30});
      }
      window.stressHost=host;
    });
    await page.waitForFunction(()=>PDSMotionClock.getStats().activeSubscriptions===96);
    check('48 shadow cells share only two lifecycle observers',await page.evaluate(()=>PDSMotionClock.getStats().lifecycleRoots===2));
    report.stress=await page.evaluate(()=>PDSMotionClock.measure(5000));
    check('48 animation groups and 48 text-update subscribers retain cadence',report.stress.completed&&report.stress.withinTarget,report.stress.schedulerUpdateFps);
    await page.evaluate(()=>stressHost.remove());await page.waitForTimeout(150);
    check('all tracked resources released',await page.evaluate(()=>{const s=PDSMotionClock.getStats();return s.subscriptions===0&&s.watchedElements===0&&s.trackedGroups===0&&s.suspendedScopes===0&&!s.rafPending&&s.lifecycleRoots===0;}));
    check('no browser JavaScript errors',report.errors.length===0,report.errors);
  }finally{
    await browser.close();
    report.passed=report.checks.length>0&&report.checks.every(c=>c.passed)&&report.errors.length===0;
    mkdirSync(join(root,'test-results'),{recursive:true});
    writeFileSync(join(root,'test-results/shadow-motion.json'),JSON.stringify(report,null,2)+'\n');
  }
  assert.ok(report.passed,'one or more real-browser regressions failed');
});
