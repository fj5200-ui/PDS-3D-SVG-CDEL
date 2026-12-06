'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path'),{chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,suite:'cms-receipts',checks:[],errors:[],productionApiTested:false,physicalPaintFpsMeasured:false};
const check=(name,condition)=>{report.checks.push({name,passed:!!condition});console.log(name,!!condition)};
const rows=['a','b','c'].map((id,i)=>({id,name:'測試資料 '+id,revision:'v'+i,status:'draft',value:i,allowedActions:['archive']}));
test('controlled per-record receipts and review revision safety',async()=>{
 const b=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});report.browser=b.version();
 const page=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
 page.on('pageerror',e=>report.errors.push(String(e)));page.setDefaultTimeout(3000);
 try{
  await page.setContent('<!doctype html><html lang="zh-Hant" data-theme="light"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+readFileSync(join(root,'pds.css'),'utf8')+'</style><main style="padding:8px;max-width:720px;margin:auto"></main>');
  for(const file of ['pds-motion-clock.js','media-players.js','pds-playback.js','pds-components.js','pds-integrate.js'])await page.addScriptTag({path:join(root,file)});
  const mount=async(data=rows,theme='light',review=false)=>page.evaluate(({data,theme,review})=>{
   window.H?.dispose();document.documentElement.dataset.theme=theme;window.actions=[];
   H=(review?PDSCMS.mountReview:PDSCMS.mountTable)(document.querySelector('main'),{rows:data,pageSize:3,onAction:a=>actions.push(a)});
  },{data,theme,review});
  const p=page.locator('main .pds-business'),row=id=>p.locator('[data-cms-row="'+id+'"]'),button=id=>p.locator('[data-biz="'+id+'"]');
  const send=async()=>{await button('cms-archive').click();await button('cms-confirm').click()};
  const receipt=async(outcomes,extra={})=>page.evaluate(({outcomes,extra})=>H.resolve({requestId:actions.at(-1).requestId,ok:false,outcomes,...extra}),{outcomes,extra});
  const outcomes=[{id:'a',revision:'v0',status:'succeeded'},{id:'b',revision:'v1',status:'failed',message:'<img src=x onerror=alert(1)>'},{id:'c',revision:'v2',status:'conflict',message:'請重新讀取版本'}];
  for(const [theme,width] of [['light',320],['dark',390],['dark',1024]]){
   await page.setViewportSize({width,height:844});await mount(rows,theme);await p.locator('[data-cms-all]').check();await send();
   check(theme+'/'+width+' partial or missing IDs rejected',!(await receipt(outcomes.slice(0,2))));
   check(theme+'/'+width+' duplicate IDs rejected',!(await receipt([outcomes[0],outcomes[0],outcomes[2]])));
   check(theme+'/'+width+' wrong revision rejected',!(await receipt(outcomes.map(r=>r.id==='b'?{...r,revision:'wrong'}:r))));
   check(theme+'/'+width+' unknown outcome rejected',!(await receipt(outcomes.map(r=>r.id==='b'?{...r,status:'unknown'}:r))));
   check(theme+'/'+width+' malformed receipt keeps pending',await page.evaluate(()=>H.getState().pending===actions[0].requestId));
   check(theme+'/'+width+' valid mixed receipt accepted',await receipt(outcomes));
   check(theme+'/'+width+' only failed unchanged item stays selected',await page.evaluate(()=>H.getState().selected.join(',')==='b'&&H.getState().pending===null));
   check(theme+'/'+width+' successful/conflicting revisions blocked',await row('a').isDisabled()&&await row('c').isDisabled());
   check(theme+'/'+width+' no optimistic record changes',await page.evaluate(()=>H.getState().rows.every(r=>r.status==='draft')));
   check(theme+'/'+width+' result summary and literal HTML',await p.locator('[data-cms-result-summary]').innerText()==='成功 1 筆 · 失敗 1 筆 · 版本衝突 1 筆'&&await p.locator('[data-cms-result-list]').innerText().then(s=>s.includes('<img src=x onerror=alert(1)>'))&&await p.locator('img').count()===0);
   check(theme+'/'+width+' result panel fits viewport',await p.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await p.locator('[data-cms-all]').uncheck();await p.locator('[data-cms-all]').check();
   check(theme+'/'+width+' select all cannot reselect blocked records',await page.evaluate(()=>H.getState().selected.join(',')==='b'));
   await send();check(theme+'/'+width+' retry sends failed ID only',await page.evaluate(()=>actions.at(-1).records.length===1&&actions.at(-1).records[0].id==='b'));
   check(theme+'/'+width+' successful retry accepted',await receipt([{...outcomes[1],status:'succeeded'}],{rows:rows.map(r=>r.id==='b'?{...r,revision:'v9',status:'archived',allowedActions:[]}:r)}));
   check(theme+'/'+width+' caller rows update but previous blocked versions stay blocked',await page.evaluate(()=>H.getState().rows.find(r=>r.id==='b').revision==='v9')&&await row('a').isDisabled()&&await row('c').isDisabled());
   await page.evaluate(data=>H.update({rows:data}),rows.map(r=>r.id==='c'?{...r,revision:'v3'}:r));
   check(theme+'/'+width+' fresh revision unlocks conflict, without implicit selection',!(await row('c').isDisabled())&&!(await row('c').isChecked()));
  }
  await mount();await p.locator('[data-cms-all]').check();await send();
  await page.evaluate(data=>H.update({rows:data}),rows.map(r=>r.id==='a'?{...r,revision:'new',name:'最新資料'}:r));
  await receipt(outcomes,{rows:rows.map(r=>({...r,name:'舊回覆'}))});
  check('late mixed result cannot replace caller newer revision',await page.evaluate(()=>H.getState().rows[0].revision==='new'&&H.getState().rows[0].name==='最新資料')&&!(await row('a').isDisabled()));
  check('duplicate receipt after completion rejected',!(await receipt(outcomes)));
  const r={id:'r',name:'審核資料 R',revision:'r1',status:'pending',value:0,allowedActions:['return']};
  await mount([r],'light',true);await p.locator('textarea').fill('舊版處理理由');
  await page.evaluate(data=>H.update({rows:data}),[r]);
  check('identical authoritative review refresh preserves reason',await p.locator('textarea').inputValue()==='舊版處理理由');
  await page.evaluate(data=>H.update({rows:data}),[{...r,revision:'r2'}]);
  check('review revision change clears obsolete reason',await p.locator('textarea').inputValue()===''&&await button('return').isDisabled());
  await p.locator('textarea').fill('新理由');await button('return').click();
  await page.evaluate(()=>H.resolve({requestId:actions[0].requestId,ok:false}));
  check('same revision failure preserves reason',await p.locator('textarea').inputValue()==='新理由');
  await page.evaluate(data=>H.update({rows:data}),[{...r,id:'s',name:'另一項資料'}]);
  check('selected record removal clears old reason',await p.locator('textarea').inputValue()===''&&await page.evaluate(()=>H.getState().selectedId==='s'));
  const pub={...r,status:'approved',allowedActions:['publish']};
  await mount([pub],'dark',true);await button('publish').click();
  await page.evaluate(data=>H.update({rows:data}),[{...pub,revision:'r2'}]);
  check('external update cancels publication confirmation without action',await p.locator('.pds-cms-confirm').isHidden()&&await page.evaluate(()=>actions.length===0));
  check('cancelled publication confirmation restores focus',await p.locator('[data-review-id=r]').evaluate(e=>document.activeElement===e));
  await page.evaluate(()=>H.dispose());
  check('dispose releases DOM',await page.locator('main .pds-business').count()===0);
  check('no browser JavaScript errors',report.errors.length===0);
 }finally{
  await b.close();report.passed=report.checks.length>0&&report.checks.every(x=>x.passed)&&report.errors.length===0;mkdirSync(join(root,'test-results'),{recursive:true});writeFileSync(join(root,'test-results/cms-receipts.json'),JSON.stringify(report,null,2)+'\n');
 }
 assert.ok(report.passed,'CMS receipt regression failed');
});
