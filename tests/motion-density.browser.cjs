'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const root=join(__dirname,'..');
const report={suite:'motion-density',version:require('../package.json').version,checks:[],errors:[],physicalPaintFpsMeasured:false,productionApiTested:false};
const check=(name,ok,detail)=>{report.checks.push({name,passed:!!ok,detail});console.log(name,!!ok,detail??'');};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=browser.version();
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});page.on('pageerror',e=>report.errors.push(String(e)));page.setDefaultTimeout(4000);
 const css=readFileSync(join(root,'pds.css'),'utf8')+'\n@keyframes density-probe{from{transform:translateX(0)}to{transform:translateX(4px)}}.density-probe{width:80px;height:48px;animation:density-probe 1s linear infinite}.density-row{height:140px;padding:8px}body{margin:0}.density-root{width:100%;max-width:340px}.density-probe.halt{animation:none}';
 const setup=async(theme,width,n=120)=>{
  await page.setViewportSize({width,height:844});await page.setContent('<!doctype html><html lang="zh-Hant" data-theme="'+theme+'"><style>'+css+'</style><main class="density-root"></main>');
  for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
  await page.evaluate(n=>{PDSMotionClock.setMode('full');window.R=document.querySelector('main');window.scans=0;const old=R.getAnimations.bind(R);R.getAnimations=(...a)=>{scans++;return old(...a)};for(let i=0;i<n;i++){const row=document.createElement('div');row.className='density-row';row.innerHTML='<div class="density-probe" data-i="'+i+'"></div>';R.append(row);}window.cells=[...R.querySelectorAll('.density-probe')];PDSComponents.bind(R);},n);
  await page.waitForFunction(n=>PDSMotionClock.getStats().trackedGroups===n,n);
  await page.waitForTimeout(220);
 };
 const state=()=>page.evaluate(()=>{const s=PDSMotionClock.getStats();return {tracked:s.trackedGroups,subscriptions:s.subscriptions,active:s.activeSubscriptions,watched:s.watchedElements,roots:s.lifecycleRoots,scans,raf:s.rafPending,times:cells.map(el=>el.getAnimations()[0]?.currentTime??null)};});
 for(const [theme,width] of [['light',390],['dark',1200]]){
  const label=theme+'/'+width+' ';await setup(theme,width);
  let a=await state();await page.waitForTimeout(220);let b=await state();
  const visibleCount=await page.evaluate(()=>cells.filter(el=>{const r=el.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight}).length);
  check(label+' individual targets tracked, active only visible',b.tracked===120&&b.watched===120&&b.active===visibleCount,{tracked:b.tracked,watched:b.watched,active:b.active,visibleCount});
  check(label+' visible animation advances, offscreen animation freezes',b.times[0]>a.times[0]&&b.times[100]===a.times[100],{visibleDelta:b.times[0]-a.times[0],offscreenDelta:b.times[100]-a.times[100]});
  check(label+' initial animationstart batch avoids repeated full scans',b.scans<=8,b.scans);
  await page.evaluate(()=>cells[100].scrollIntoView({block:'center',behavior:'instant'}));await page.waitForTimeout(250);a=await state();await page.waitForTimeout(220);b=await state();
  check(label+' scroll reverses active target ownership',b.times[100]>a.times[100]&&b.times[0]===a.times[0],{firstDelta:b.times[0]-a.times[0],visibleDelta:b.times[100]-a.times[100]});
  const measurement=await page.evaluate(()=>PDSMotionClock.measure(5000));report[theme+'Measurement']=measurement;
  check(label+' 120 mounted animation groups cadence within 55–65 Hz',measurement.completed&&measurement.withinTarget,{schedulerFps:measurement.schedulerUpdateFps,p95Interval:measurement.p95UpdateIntervalMs,p95Cost:measurement.schedulerCost.p95Ms});
  await page.evaluate(()=>cells[0].remove());await page.waitForTimeout(120);b=await state();check(label+' removing offscreen target releases only its group',b.tracked===119&&b.watched===119,{tracked:b.tracked,watched:b.watched});
  await page.evaluate(()=>PDSComponents.dispose(R));await page.waitForTimeout(100);b=await state();check(label+' disposal leaves no tracked resources',b.tracked===0&&b.subscriptions===0&&b.watched===0&&b.roots===0&&!b.raf,b);
 }
 check('no browser JavaScript errors',report.errors.length===0,report.errors);
 }finally{await browser.close();report.passed=report.checks.length>0&&report.checks.every(x=>x.passed)&&report.errors.length===0;mkdirSync(join(root,'test-results'),{recursive:true});writeFileSync(join(root,'test-results/motion-density.json'),JSON.stringify(report,null,2)+'\n');}
 assert.ok(report.passed);
})().catch(e=>{console.error(e);process.exitCode=1});
