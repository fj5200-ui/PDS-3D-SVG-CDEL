/* V2.10: actual Chromium controlled table, selection safety and offline catalog. */
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync,writeFileSync,mkdirSync,unlinkSync}=require('node:fs');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=join(__dirname,'..'),out=join(root,'test-results');
const report={version:require('../package.json').version,suite:'cms-composite-filter',checks:[],errors:[],physicalPaintFpsMeasured:false,productionApiTested:false};
const check=(name,condition,detail)=>{report.checks.push({name,passed:!!condition,detail});console.log(name,!!condition);};
const rows=[
{id:'a',name:'文化文章 A',revision:'v1',status:'draft',value:12,allowedActions:['archive']},
{id:'b',name:'族語教材 B',revision:'v2',status:'pending',value:90,allowedActions:['archive']},
{id:'c',name:'文化影音 C',revision:'v3',status:'approved',value:20,allowedActions:['archive']},
{id:'d',name:'活動 D',revision:'v4',status:'published',value:60,allowedActions:[]},
{id:'e',name:'文化新聞 E',revision:'v5',status:'returned',value:35,allowedActions:['archive']},
{id:'f',name:'資料 F',revision:'v6',status:'archived',value:40,allowedActions:[]}
];
const scriptFiles=['pds-motion-clock.js','media-players.js','pds-playback.js','pds-components.js','pds-integrate.js'];
test('CMS composite filters, revision safety, keyboard, touch and offline artifact',async()=>{
 const b=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});
 report.browser=b.version();
 const page=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
 page.on('pageerror',e=>report.errors.push(String(e)));page.setDefaultTimeout(3000);
 try{
  await page.setContent('<!doctype html><html lang="zh-Hant" data-theme="light"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+readFileSync(join(root,'pds.css'),'utf8')+'</style><main style="padding:8px;max-width:720px;margin:auto"></main>');
  for(const file of scriptFiles)await page.addScriptTag({path:join(root,file)});
  const mount=async(data=rows,theme='light',pageSize=2)=>page.evaluate(({data,theme,pageSize})=>{
    window.H?.dispose();document.documentElement.dataset.theme=theme;window.actions=[];
    window.H=PDSCMS.mountTable(document.querySelector('main'),{rows:data,pageSize,onAction:a=>actions.push(a)});
  },{data,theme,pageSize});
  const p=page.locator('main .pds-business'),search=p.locator('input[type=search]'),archive=p.locator('[data-biz=cms-archive]'),confirm=p.locator('[data-biz=cms-confirm]'),count=p.locator('[data-cms-count]');
  const row=id=>p.locator('[data-cms-row="'+id+'"]');
  const select=async id=>row(id).check();
  await mount();await select('a');await search.fill('族語');
  check('hidden selection prevents accidental bulk archive',await archive.isDisabled());
  check('hidden selection visible in controlled state',await page.evaluate(()=>H.getState().hiddenSelected===1));
  await search.fill('');check('reset search restores visible selection',await row('a').isChecked());
  await page.evaluate(data=>H.update({rows:data}),rows.map(r=>r.id==='a'?{...r,revision:'v9'}:r));
  check('new revision requires explicit reselection',await page.evaluate(()=>!H.getState().selected.includes('a')));
  await mount();await select('a');await page.evaluate(data=>H.update({rows:data}),rows.map(r=>r.id==='a'?{...r,allowedActions:[]}:r));
  check('revoked permission clears old selection',await page.evaluate(()=>!H.getState().selected.includes('a')));
  await mount([{id:'x',name:'未提供版本',status:'draft',value:1,allowedActions:['archive']}]);await select('x');
  check('controlled archive cannot submit without revision',await archive.isDisabled());
  await mount();await select('a');await archive.click();await page.evaluate(data=>H.update({rows:data}),rows.map(r=>r.id==='a'?{...r,revision:'new'}:r));
  check('external revision invalidates pending confirmation',await p.locator('.pds-cms-confirm').isHidden());
  check('invalidated confirmation emits no request',await page.evaluate(()=>actions.length===0));
  const hasFilters=await p.locator('[data-cms-filter]').count()>0;
  check('status filter controls available',hasFilters);
  if(hasFilters){
   const filter=k=>p.locator('[data-cms-filter="'+k+'"]');
   for(const theme of ['light','dark'])for(const width of [320,390,1024]){
    await page.setViewportSize({width,height:844});await mount(rows,theme,2);
    await filter('approved').tap();
    check(theme+'/'+width+' status filter exact rows',await page.evaluate(()=>H.getState().statusFilter==='approved'&&H.getState().filteredCount===1&&H.element.querySelector('tbody tr')?.dataset.id==='c'));
    await search.fill('族語');check(theme+'/'+width+' combined filter empty',await p.locator('[data-cms-empty]').isVisible());
    await search.fill('文化');check(theme+'/'+width+' combined filter restores matching row',await row('c').isVisible());
    check(theme+'/'+width+' panel fits viewport',await p.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    check(theme+'/'+width+' filter pressed state/labels',await filter('approved').getAttribute('aria-pressed')==='true'&&await filter('all').getAttribute('aria-pressed')==='false');
    await filter('all').focus();await page.keyboard.press('Space');
    check(theme+'/'+width+' keyboard restores all status',await page.evaluate(()=>H.getState().statusFilter==='all'&&H.getState().filteredCount===3));
   }
   await page.setViewportSize({width:390,height:844});await mount();
   await select('a');await p.locator('[data-biz=cms-next]').click();await select('c');
   check('cross-page selection preserved',await page.evaluate(()=>H.getState().selected.length===2));
   await filter('approved').click();
   check('status filter reports hidden selected item',await page.evaluate(()=>H.getState().hiddenSelected===1&&H.getState().selected.length===2));
   check('archive stays blocked with hidden selected item',await archive.isDisabled());
   await p.locator('[data-biz=cms-prune]').click();
   check('explicit pruning retains only filtered selected ids',await page.evaluate(()=>H.getState().selected.join(',')==='c'&&H.getState().hiddenSelected===0));
   await archive.click();
   check('confirmation contains exact selected name and count',await p.locator('[data-cms-confirm-summary]').innerText()==='將封存 1 筆資料'&&await p.locator('[data-cms-confirm-list]').innerText()==='文化影音 C');
   await page.keyboard.press('Escape');check('Escape cancels without changing selection',await page.evaluate(()=>H.getState().selected.join(',')==='c'&&!H.getState().confirmation&&actions.length===0));
   await archive.click();await confirm.click();
   check('controlled request carries authoritative revision',await page.evaluate(()=>actions.length===1&&actions[0].records[0].id==='c'&&actions[0].records[0].revision==='v3'&&H.getState().pending===actions[0].requestId));
   check('pending state prevents double submit',await archive.isDisabled());
   check('stale receipt rejected',await page.evaluate(()=>H.resolve({requestId:'stale',ok:true})===false));
   await page.evaluate(()=>H.resolve({requestId:actions[0].requestId,ok:false,message:'重試'}));
   check('failed receipt retains selected row',await row('c').isChecked());
   await archive.click();await confirm.click();
   await page.evaluate(data=>{H.update({rows:data});H.resolve({requestId:actions.at(-1).requestId,ok:true,rows:[{id:'c',name:'舊結果',revision:'stale',status:'archived',value:0}]});},rows.map(r=>r.id==='c'?{...r,revision:'v8',status:'published'}:r));
   check('late receipt cannot overwrite newer authoritative rows',await page.evaluate(()=>H.getState().rows.find(x=>x.id==='c').revision==='v8'));
   await mount(rows,'light',2);
   await page.evaluate(()=>window.oldPageRow=H.element.querySelector('tbody tr'));
   await p.locator('[data-biz=cms-next]').click();
   await p.locator('[data-biz=cms-prev]').click();
   check('off-page DOM nodes evicted instead of retained indefinitely',await page.evaluate(()=>H.element.querySelector('tbody tr')!==oldPageRow&&!oldPageRow.isConnected));
   await p.locator('[data-biz=cms-value]').click();
   check('sort state and aria-sort agree',await page.evaluate(()=>H.getState().sortKey==='value'&&H.getState().sortDirection===1&&H.element.querySelector('th[aria-sort=ascending]')!==null));
   await mount([{...rows[0],name:'<img src=x onerror=alert(1)>'}]);
   check('record label rendered as text',await p.locator('[data-cms-name]').innerText()==='<img src=x onerror=alert(1)>'&&await p.locator('img').count()===0);
   await page.evaluate(()=>H.dispose());check('dispose removes table and subscriptions',await page.evaluate(()=>!document.querySelector('main .pds-business')&&PDSMotionClock.getStats().subscriptions===0));
  }else await page.evaluate(()=>H.dispose());
  // Existing review/publish and system-state contracts affected by shared eligibility.
  const mountReview=async(data)=>page.evaluate(data=>{
    window.H?.dispose();window.actions=[];
    window.H=PDSCMS.mountReview(document.querySelector('main'),{rows:data,onAction:a=>actions.push(a)});
  },data);
  await mountReview([{id:'r',name:'缺少版本的審核',status:'pending',value:0,allowedActions:['approve','return']}]);
  check('review without authoritative revision cannot approve or return',await p.locator('[data-biz=approve]').isHidden()&&await p.locator('[data-biz=return]').isHidden());
  await mountReview([{id:'r',name:'待審核項目',status:'pending',revision:'r1',value:0,allowedActions:['return']}]);
  check('review permission and required reason remain enforced',await p.locator('[data-biz=approve]').isHidden()&&await p.locator('[data-biz=return]').isDisabled());
  await p.locator('textarea').fill('補足來源');await p.locator('[data-biz=return]').click();
  check('controlled review preserves status until receipt',await page.evaluate(()=>H.getState().rows[0].status==='pending'&&actions.length===1&&actions[0].records[0].revision==='r1'));
  await page.evaluate(()=>H.resolve({requestId:actions[0].requestId,ok:false}));
  check('failed review preserves reason',await p.locator('textarea').inputValue()==='補足來源');
  await mountReview([{id:'r',name:'已核准項目',status:'approved',revision:'r1',value:0,allowedActions:['publish']}]);
  await p.locator('[data-biz=publish]').click();
  check('publication requires confirmation',await p.locator('.pds-cms-confirm').isVisible());
  await page.evaluate(()=>H.update({rows:[{id:'r',name:'已核准項目',status:'approved',revision:'r2',value:0,allowedActions:['publish']}]}));
  check('new publication revision cancels confirmation without action',await p.locator('.pds-cms-confirm').isHidden()&&await page.evaluate(()=>actions.length===0));
  await page.evaluate(()=>{H.dispose();window.actions=[];window.H=PDSCMS.mountState(document.querySelector('main'),{state:{status:'error',retryEnabled:true},onAction:a=>actions.push(a)});});
  await p.locator('[data-biz=state-retry]').click();
  check('error retry waits for authoritative host state',await page.evaluate(()=>H.getState().requested&&H.getState().status==='error'&&actions.length===1&&actions[0].type==='state-retry'));
  check('duplicate retry not offered while pending',await p.locator('[data-biz=state-retry]').count()===0);
  await page.evaluate(()=>H.update({status:'loading'}));
  check('loading retains skeleton until host supplies data',await p.locator('.pds-state-skeleton').count()===1&&await page.evaluate(()=>H.getState().status==='loading'));
  await page.evaluate(()=>{H.update({status:'data',items:['資料 A']});});
  check('system data uses authoritative text',await p.locator('.pds-state-row').innerText()==='資料 A');
  await page.evaluate(()=>H.dispose());
  if(process.env.PDS_OFFLINE_TEST==='1'){
   const offline=await b.newPage({viewport:{width:390,height:844},acceptDownloads:true}),network=[];
   offline.on('pageerror',e=>report.errors.push(String(e)));offline.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
   await offline.goto(pathToFileURL(join(root,'index.html')).href,{waitUntil:'load'});
   await offline.waitForFunction(()=>window.PDSCatalog&&window.PDSComponents?.items.length===175);
   check('offline HTML opens via file URL with full catalog',await offline.evaluate(()=>location.protocol==='file:'&&PDSComponents.items.length===175));
   await offline.evaluate(()=>PDSCatalog.detail('table','ui'));
   const filt=offline.locator('#detail-stage [data-cms-filter="approved"]').first();await filt.click();
   check('offline detail CMS filter works',await offline.locator('#detail-stage tbody tr').count()===1);
   const downloadPromise=offline.waitForEvent('download');await offline.locator('#download-code').click();const dl=await downloadPromise;
   const exported=join(out,'offline-table-export-v210.html');await dl.saveAs(exported);
   const sub=await b.newPage({viewport:{width:390,height:844}});sub.on('pageerror',e=>report.errors.push(String(e)));sub.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
   await sub.goto(pathToFileURL(exported).href,{waitUntil:'load'});await sub.locator('[data-cms-filter="approved"]').click();
   check('downloaded standalone component also works offline',await sub.locator('tbody tr').count()===1);
   check('offline catalog and component make no HTTP requests',network.length===0,network);
   await sub.close();await offline.close();unlinkSync(exported);
  }
  check('no browser JavaScript errors',report.errors.length===0,report.errors);
 }finally{
  await b.close();report.passed=report.checks.length>0&&report.checks.every(x=>x.passed)&&report.errors.length===0;
  mkdirSync(out,{recursive:true});writeFileSync(join(out,'cms-composite-filter.json'),JSON.stringify(report,null,2)+'\n');
 }
 assert.ok(report.passed,'CMS regression failed');
});
