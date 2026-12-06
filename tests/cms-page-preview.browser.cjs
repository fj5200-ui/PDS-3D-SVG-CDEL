'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,checks:[],httpRequests:[],errors:[],productionApiTested:false};
const check=(name,passed)=>{report.checks.push({name,passed:!!passed});console.log(name,!!passed)};
test('standalone CMS page fixture file:// preview',async()=>{
 const b=await chromium.launch({args:['--no-sandbox'],executablePath:process.env.PDS_CHROMIUM});report.browser=b.version();
 const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
 p.on('request',r=>{if(/^https?:/.test(r.url()))report.httpRequests.push(r.url())});p.on('pageerror',e=>report.errors.push(String(e)));
 try{
  await p.goto(pathToFileURL(join(root,'offline/PDS-3D-SVG-CDEL-V2.13.0-RC1-cms-page.html')).href);
  const table=p.locator('#cms'),btn=k=>table.locator('[data-biz="'+k+'"]');
  const ready=()=>p.waitForFunction(()=>handle.getState().pageStatus==='ready');
  await ready();
  check('first page has four rows and 24 total',await p.evaluate(()=>handle.getState().rows.length===4&&handle.getState().filteredCount===24));
  await btn('cms-next').tap();await ready();
  check('touch next page',await p.evaluate(()=>handle.getState().page===1&&handle.getState().rows[0].id==='fixture-5'));
  await p.locator('#theme').tap();check('dark mode',await p.locator('html').getAttribute('data-theme')==='dark');
  await p.locator('#motion').tap();check('reduced motion',await p.locator('html').getAttribute('data-pds-motion')==='reduced');
  await p.locator('#fail').tap();await btn('cms-refresh').tap();await p.waitForFunction(()=>handle.getState().pageStatus==='error');
  check('explicit failed response',await table.locator('[data-cms-page-state]').innerText().then(s=>s.includes('模擬網路錯誤')));
  await btn('cms-refresh').tap();await ready();
  check('retry restores same page',await p.evaluate(()=>handle.getState().page===1));
  await btn('cms-first').tap();await ready();
  await table.locator('[data-cms-row="fixture-1"]').check();
  await btn('cms-archive').tap();await btn('cms-confirm').tap();
  await p.waitForFunction(()=>handle.getState().pageStatus==='refresh-required');
  check('fixture mutation requires refresh',await table.locator('[data-cms-result-summary]').innerText()==='成功 1 筆 · 失敗 0 筆 · 版本衝突 0 筆');
  await btn('cms-refresh').tap();await ready();
  check('fixture revision authoritative on refresh',await p.evaluate(()=>handle.getState().rows[0].revision==='fixture-v2'));
  check('mobile layout fits',await table.locator('.pds-business').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  check('zero HTTP requests',report.httpRequests.length===0);check('no JS errors',report.errors.length===0);
 }finally{await b.close();report.passed=report.checks.every(x=>x.passed)&&report.errors.length===0&&report.httpRequests.length===0;writeFileSync(join(root,'test-results/cms-page-preview.json'),JSON.stringify(report,null,2)+'\n')}
 assert.ok(report.passed);
});
