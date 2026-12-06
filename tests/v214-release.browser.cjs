'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync,writeFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os'),{join}=require('node:path'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const root=join(__dirname,'..'),version=require('../package.json').version,receipt=require('../test-results/offline-v214-build.json'),report={version,suite:'v214-offline-release',checks:[],errors:[],httpRequests:[],physicalPaintFpsMeasured:false,productionApiTested:false};
const check=(name,passed)=>{report.checks.push({name,passed:!!passed});console.log(name,!!passed)};
test('extract and navigate verified offline distribution',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'pds-v214-'));
 const browser=await chromium.launch({args:['--no-sandbox'],executablePath:process.env.PDS_CHROMIUM});report.browser=browser.version();
 try{
  const zip=join(root,receipt.file);check('archive SHA256 matches receipt',createHash('sha256').update(readFileSync(zip)).digest('hex')===receipt.sha256);
  execFileSync('python3',['-m','zipfile','-e',zip,dir]);
  for(const entry of receipt.entries)check('archive entry hash '+entry.path,createHash('sha256').update(readFileSync(join(dir,entry.path))).digest('hex')===entry.sha256);
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  p.setDefaultTimeout(7000);p.on('pageerror',e=>report.errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url()))report.httpRequests.push(r.url())});
  const catalog=pathToFileURL(join(dir,'index.html')).href;
  async function openCatalog(){await p.goto(catalog);await p.waitForFunction(()=>window.PDSCatalog&&PDSComponents.items.length===175)}
  await openCatalog();
  check('catalog version consistent',await p.title().then(x=>x.includes('V2.14.0 RC1')));
  check('459 original catalog items retained',await p.evaluate(()=>PDSCatalog.items.length+PDSCatalog.uis.length+PDSCatalog.motions.length+2===459));
  check('two PAI entries + CMS fixture visible',await p.locator('#pai-supplement a').count()===3);
  await p.getByRole('link',{name:'串流問答',exact:true}).tap();
  await p.locator('textarea').fill('本機驗證');
  await p.getByRole('button',{name:'送出',exact:true}).tap();
  await p.waitForFunction(()=>document.querySelector('.pds-answer')?.dataset.phase==='complete');
  check('standalone single-turn complete',await p.locator('.pds-answer-text').innerText().then(t=>t.includes('合成資料')));
  await p.getByRole('button',{name:'深淺模式',exact:true}).tap();
  check('standalone single-turn dark mode',await p.locator('html').getAttribute('data-theme')==='dark');
  await openCatalog();
  await p.getByRole('link',{name:'多輪會話',exact:true}).tap();
  await p.getByRole('button',{name:'查看會話測試',exact:true}).tap();
  await p.getByRole('button',{name:'送出',exact:true}).tap();
  await p.waitForFunction(()=>document.querySelectorAll('.pds-session-turn').length===2);
  check('standalone multi-turn persisted fixture',await p.locator('.pds-session-turn').count()===2);
  await p.getByRole('button',{name:'模擬配額受限',exact:true}).tap();
  check('standalone quota fallback',await p.getByRole('button',{name:'送出',exact:true}).isDisabled());
  await openCatalog();
  await p.getByRole('link',{name:'CMS 分頁補充展示',exact:true}).tap();
  await p.waitForFunction(()=>typeof handle!=='undefined'&&handle.getState().pageStatus==='ready');
  check('standalone CMS page authoritative count',await p.evaluate(()=>handle.getState().filteredCount===24));
  await p.locator('[data-biz="cms-next"]').tap();await p.waitForFunction(()=>handle.getState().pageStatus==='ready'&&handle.getState().page===1);
  check('standalone CMS next page',await p.evaluate(()=>handle.getState().rows[0].id==='fixture-5'));
  await openCatalog();await p.setViewportSize({width:1024,height:768});
  check('desktop supplemental layout fits',await p.locator('#pai-supplement').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  check('no network requests',report.httpRequests.length===0);check('no JS errors',report.errors.length===0);
 }catch(error){report.errors.push(String(error));throw error}finally{await browser.close();rmSync(dir,{recursive:true,force:true});report.passed=report.checks.length===19&&report.checks.every(c=>c.passed)&&!report.errors.length&&!report.httpRequests.length;writeFileSync(join(root,'test-results/v214-offline-browser.json'),JSON.stringify(report,null,2)+'\n')}
 assert.ok(report.passed);
});
