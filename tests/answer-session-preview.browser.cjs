'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=join(__dirname,'..'),report={suite:'answer-session-file-preview',checks:[],errors:[],httpRequests:[],productionApiTested:false,physicalPaintFpsMeasured:false};
const check=(name,ok)=>{report.checks.push({name,passed:!!ok});console.log(name,!!ok)};
test('offline multi-turn fixture with touch',async()=>{
 const browser=await chromium.launch({args:['--no-sandbox'],executablePath:process.env.PDS_CHROMIUM});report.browser=browser.version();
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});p.setDefaultTimeout(5000);
  p.on('pageerror',e=>report.errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url()))report.httpRequests.push(r.url())});
  await p.goto(pathToFileURL(join(root,'examples/controlled-answer-session.html')).href);
  const btn=name=>p.getByRole('button',{name,exact:true}),input=p.locator('textarea'),history=p.locator('.pds-session-turn');
  check('initial fixture one history turn',await history.count()===1);
  await btn('查看會話測試').tap();check('suggestion only fills draft',await input.inputValue()==='查看會話測試'&&await p.locator('.pds-answer').getAttribute('data-phase')==='idle');
  await btn('送出').tap();await p.waitForFunction(()=>document.querySelector('.pds-answer').dataset.phase==='complete');
  check('complete answer awaits authoritative history',await btn('送出').isDisabled()&&(await p.locator('.pds-session-quota').innerText()).includes('等待會話資料確認'));
  await p.waitForFunction(()=>document.querySelectorAll('.pds-session-turn').length===2);
  check('next turn reconciled once and quota refreshed',await history.count()===2&&(await p.locator('.pds-session-quota').innerText()).includes('剩餘提問次數：2')&&await p.locator('.pds-answer-output').isHidden());
  const helpful=history.last().getByRole('button',{name:'有幫助',exact:true});
  await helpful.tap();await p.waitForFunction(()=>document.querySelectorAll('.pds-session-turn')[1].querySelector('[aria-pressed=true]')!==null);
  check('fixture feedback authoritative',await helpful.getAttribute('aria-pressed')==='true');
  await btn('深淺模式').tap();check('touch theme',await p.locator('html').getAttribute('data-theme')==='dark');
  await btn('動效開關').tap();check('touch motion mode',await p.locator('html').getAttribute('data-pds-motion')==='off');
  await btn('模擬配額受限').tap();check('quota limited history retained',await history.count()===2&&await btn('送出').isDisabled());
  await input.fill('測試搜尋');await btn('改用站內搜尋').tap();check('fallback search event',(await p.locator('#event').innerText()).includes('測試搜尋'));
  await btn('切換測試會話').tap();check('switch removes previous content',await history.count()===1&&(await history.innerText()).includes('測試會話 2')&&await input.inputValue()==='');
  await btn('撤銷會話').tap();check('revoke no visible history',await history.count()===0&&await btn('送出').isDisabled());
  check('mobile layout fits',await p.locator('main').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  check('zero HTTP requests',report.httpRequests.length===0);check('zero JS errors',report.errors.length===0);
 }finally{await browser.close();report.passed=report.checks.every(c=>c.passed)&&!report.errors.length&&!report.httpRequests.length;writeFileSync(join(root,'test-results/answer-session-preview.json'),JSON.stringify(report,null,2)+'\n')}
 assert.ok(report.passed);
});
