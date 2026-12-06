'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs'),{join}=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=join(__dirname,'..'),report={version:require('../package.json').version,base:process.env.PDS_SOURCE_COMMIT||null,suite:'shared-controlled-card',checks:[],errors:[],physicalPaintFpsMeasured:false,productionApiTested:false};
const check=(name,pass)=>{report.checks.push({name,passed:!!pass});assert.ok(pass,name)};
test('six controlled 3D card variants, both themes and offline preview',async()=>{
 let browser;
 try{
 browser=await chromium.launch({args:['--no-sandbox'],executablePath:process.env.PDS_CHROMIUM});report.browser=browser.version();
 const page=await browser.newPage({viewport:{width:320,height:780},hasTouch:true,reducedMotion:'reduce'});
 page.on('pageerror',e=>report.errors.push(String(e)));
 await page.setContent('<html data-theme="light"><main style="padding:8px"><div id="a"></div><div id="b"></div></main></html>');
 await page.addStyleTag({path:join(root,'pds.css')});
 for(const f of ['pds-motion-clock.js','pds-components.js'])await page.addScriptTag({path:join(root,f)});
 const surface={};
 for(const theme of ['light','dark'])for(const variant of ['image','horizontal','feature','person','media','event']){
 const n=theme+' '+variant;
 await page.evaluate(({theme,variant})=>{
   document.documentElement.dataset.theme=theme;window.events=0;
   window.h=PDSComponents.mountCard(document.querySelector('#a'),{variant,title:'<b>卑南族文化內容</b>很長的標題測試',description:'<script>測試文字</script>\n描述內容',actionLabel:'查看內容',onAction(){events++}});
   window.other=PDSComponents.mountCard(document.querySelector('#b'),{title:'另一個獨立卡片'});
   const caption=document.createElement('span');caption.textContent='合成媒體';h.media.append(caption);
 },{theme,variant});
 const card=page.locator('#a article'),button=card.locator('button');
 check(n+' safe content and media',await card.evaluate(e=>e.querySelector('strong').textContent.startsWith('<b>')&&e.querySelector('small').textContent.startsWith('<script>')&&!e.querySelector('b,script')&&e.querySelector('.pds-card-media').textContent==='合成媒體'));
 check(n+' semantic association',await card.evaluate(e=>e.getAttribute('aria-labelledby')===e.querySelector('strong').id&&e.querySelector('strong').id!==other.element.querySelector('strong').id));
 check(n+' independent passive card',await page.evaluate(()=>other.button===null&&other.element.querySelectorAll('button').length===0&&other.state.title==='另一個獨立卡片'));
 check(n+' reserved corner trim',await card.evaluate(e=>{
  const cs=[...e.querySelectorAll('.pds-corner')],copy=e.querySelector('.copy'),trim=copy.querySelector('.pds-corner').getBoundingClientRect();
  return cs.length===2&&cs.every(c=>getComputedStyle(c).display!=='none'&&getComputedStyle(c).pointerEvents==='none')&&[...copy.children].filter(c=>!c.classList.contains('pds-corner')).every(c=>c.getBoundingClientRect().right<=trim.left+1);
 }));
 check(n+' narrow layout and touch target',await card.evaluate(e=>document.documentElement.scrollWidth<=innerWidth&&e.scrollWidth<=e.clientWidth+1&&e.querySelector('button').getBoundingClientRect().height>=44));
 const visual=await card.evaluate(e=>({bg:getComputedStyle(e).backgroundImage,shadow:getComputedStyle(e).boxShadow}));
 check(n+' layered visual depth',visual.bg.includes('linear-gradient')&&visual.shadow!=='none');
 if(variant==='image')surface[theme]=visual;
 check(n+' reduced motion',await card.evaluate(e=>getComputedStyle(e).transitionDuration==='0s'));
 await card.locator('.pds-card-media').tap();
 check(n+' passive surface has no action',await page.evaluate(()=>events===0));
 await button.tap();
 check(n+' touch intent once',await page.evaluate(()=>events===1));
 await button.focus();await page.keyboard.press('Enter');
 check(n+' keyboard intent once',await page.evaluate(()=>events===2));
 await page.evaluate(()=>h.setState({busy:true}));
 check(n+' controlled loading',await button.isDisabled()&&await button.getAttribute('aria-busy')==='true');
 await button.evaluate(b=>b.click());
 check(n+' busy prevents action',await page.evaluate(()=>events===2));
 await page.evaluate(()=>h.setState({busy:false,disabled:true,title:'更新標題',description:''}));
 check(n+' external update and disabled',await button.isDisabled()&&await card.locator('strong').innerText()==='更新標題'&&!(await card.locator('small').isVisible()));
 check(n+' invalid patch atomic',await page.evaluate(()=>{try{h.setState({title:'',disabled:false});return false}catch{return h.state.title==='更新標題'&&h.state.disabled}}));
 await page.evaluate(()=>h.setState({disabled:false}));
 check(n+' restores action',!(await button.isDisabled()));
 check(n+' disposal and isolation',await page.evaluate(()=>{const old=h.button;h.dispose();old.click();const ok=h.disposed&&!h.setState({title:'x'})&&events===2&&other.element.isConnected&&other.state.title==='另一個獨立卡片';other.dispose();return ok&&document.querySelector('#a').childElementCount===0;}));
 }
 check('dark and light material distinct',surface.light.bg!==surface.dark.bg&&surface.light.shadow!==surface.dark.shadow);
 await page.evaluate(()=>{window.detached=PDSComponents.mountCard(document.querySelector('#a'),{title:'卸載'});detached.element.remove()});
 await page.waitForFunction(()=>detached.disposed);
 check('detached lifecycle cleanup',await page.evaluate(()=>detached.disposed&&!detached.setState({title:'x'})));
 check('no runtime errors',report.errors.length===0);await page.close();
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
 const network=[];p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});p.on('pageerror',e=>report.errors.push(String(e)));
 await p.goto(pathToFileURL(join(root,'index.html')).href);
 await p.locator('#shared-card-preview summary').tap();
 const card=p.locator('#shared-card-host article');
 await card.waitFor();check('offline preview mounted',await card.getAttribute('data-card-variant')==='image');
 await card.locator('button').tap();check('offline action',await p.locator('#shared-card-state').innerText().then(x=>x.includes('1 次')));
 await p.locator('#shared-card-busy').check();
 await p.locator('#shared-card-variant').selectOption('horizontal');
 check('offline variant keeps busy',await card.getAttribute('data-card-variant')==='horizontal'&&await card.locator('button').isDisabled());
 await p.locator('#shared-card-busy').uncheck();await p.locator('#shared-card-disabled').check();
 check('offline controlled disabled',await card.locator('button').isDisabled());
 await p.locator('#shared-card-preview summary').tap();await card.waitFor({state:'detached'});
 check('offline preview disposal',await card.count()===0);
 check('offline zero HTTP and errors',network.length===0&&report.errors.length===0);
 report.status='passed';
 }catch(e){report.status='failed';report.failure=String(e);throw e}
 finally{await browser?.close();writeFileSync(join(root,'test-results/shared-card-v218.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(x=>x.passed).length,errors:report.errors,failure:report.failure}))}
});
