'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=join(__dirname,'..'),report={suite:'controlled-answer-file-preview',checks:[],errors:[],httpRequests:[],productionApiTested:false,physicalPaintFpsMeasured:false};
const check=(name,ok)=>{report.checks.push({name,passed:!!ok});console.log(name,!!ok)};
test('interactive offline fixture',async()=>{
 const b=await chromium.launch({args:['--no-sandbox'],executablePath:process.env.PDS_CHROMIUM});report.browser=b.version();
 try{
  const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
  p.on('pageerror',e=>report.errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url()))report.httpRequests.push(r.url())});
  await p.goto(pathToFileURL(join(root,'examples/controlled-answer.html')).href);
  const btn=name=>p.getByRole('button',{name,exact:true}),input=p.locator('textarea'),phase=()=>p.locator('.pds-answer').getAttribute('data-phase');
  await input.fill('測試問題');await btn('送出').tap();
  await p.waitForFunction(()=>document.querySelector('.pds-answer').dataset.phase==='complete');
  check('offline fixture reaches completion',await p.locator('.pds-answer-text').innerText().then(s=>s.includes('合成資料')));
  await btn('本機測試來源（非文化資料）').tap();check('source callback visible',await p.locator('#event').innerText().then(s=>s.includes('fixture-v1')));
  await btn('深淺模式').tap();check('touch toggles dark',await p.locator('html').getAttribute('data-theme')==='dark');
  await btn('動效開關').tap();check('motion off',await p.locator('html').getAttribute('data-pds-motion')==='off');
  await btn('下次模擬失敗').tap();await btn('送出').tap();await p.waitForFunction(()=>document.querySelector('.pds-answer').dataset.phase==='failed');
  check('fixture failure clears response',await p.locator('.pds-answer-output').isHidden());
  await btn('重試').tap();await btn('停止').tap();check('touch stops response',await phase()==='cancelled');
  await btn('切換生成權限').tap();await input.fill('查詢');check('disabled generation',await btn('送出').isDisabled());
  await btn('改用站內搜尋').tap();check('search fallback callback visible',await p.locator('#event').innerText().then(s=>s.includes('查詢')));
  check('mobile layout fits',await p.locator('main').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  check('zero external requests',report.httpRequests.length===0);check('zero browser errors',report.errors.length===0);
 }finally{await b.close();report.passed=report.checks.every(x=>x.passed)&&!report.errors.length&&!report.httpRequests.length;writeFileSync(join(root,'test-results/answer-preview.json'),JSON.stringify(report,null,2)+'\n')}
 assert.ok(report.passed);
});
