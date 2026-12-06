'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync,writeFileSync}=require('node:fs'),{join}=require('node:path'),{chromium}=require('playwright');
const root=join(__dirname,'..'),items=require('../manifest.json').filter(x=>x.isIcon),source=id=>readFileSync(join(root,id),'utf8');
const report={version:require('../package.json').version,suite:'functional-flat-icons-and-component-focus',checks:[],errors:[],physicalPaintFpsMeasured:false,productionApiTested:false};
function check(name,ok){report.checks.push({name,passed:!!ok});assert.ok(ok,name)}
test('all 190 functional icons: both themes, sprite rendering, adapter and UI state',async()=>{
 let browser;
 try{
  browser=await chromium.launch({args:['--no-sandbox'],executablePath:process.env.PDS_CHROMIUM});
  report.browser=browser.version();
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  p.on('pageerror',e=>report.errors.push(String(e)));
  await p.setContent('<html data-theme="light"><main id="host" style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px"></main><div id="card"></div><div id="input"></div></html>');
  await p.addStyleTag({path:join(root,'pds.css')});
  for(const f of ['pds-motion-clock.js','pds-components.js','pds-motion.js','pds-integrate.js'])await p.addScriptTag({path:join(root,f)});
  for(const theme of ['light','dark']){
   const data=items.map(x=>({id:x.id,svg:source(x[theme])}));
   const result=await p.evaluate(({theme,data})=>{
    document.documentElement.dataset.theme=theme;
    const host=document.querySelector('#host');host.innerHTML='';
    return data.map(({id,svg})=>{
     const d=document.createElement('div');d.innerHTML=svg;d.style.cssText='display:grid;place-items:center;width:48px;height:48px';host.append(d);
     const e=d.firstElementChild;e.setAttribute('width','40');e.setAttribute('height','40');
     const box=e.getBBox(),paths=[...e.querySelectorAll('path,circle,rect,ellipse,polygon,line,polyline')];
     const painted=paths.some(n=>{const s=getComputedStyle(n);return (s.stroke!=='none'||s.fill!=='none')&&s.opacity!=='0'&&s.visibility!=='hidden'});
     const flat=!e.querySelector('filter,linearGradient,radialGradient')&&[...e.querySelectorAll('*')].every(n=>getComputedStyle(n).filter==='none');
     return {id,ok:(box.width>0||box.height>0)&&painted&&flat&&e.dataset.pdsDimensional==='2d'};
    });
   },{theme,data});
   for(const x of result)check(theme+' '+x.id+' painted flat shape',x.ok);
   const sprite=source(theme==='dark'?'sprite-dark.svg':'sprite-light.svg');
   const sprites=await p.evaluate(({theme,sprite,ids})=>{
    const host=document.querySelector('#host');host.innerHTML=sprite;
    const defs=host.firstElementChild;defs.style.cssText='position:absolute;width:0;height:0;overflow:hidden';
    return ids.map(id=>{
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
     svg.setAttribute('viewBox',defs.querySelector('[id="'+id+'"]').getAttribute('viewBox'));
     svg.setAttribute('width','32');svg.setAttribute('height','32');
     const use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href','#'+id);svg.append(use);host.append(svg);
     const b=svg.getBBox();return {id,ok:(b.width>0||b.height>0)};
    });
   },{theme,sprite,ids:items.map(x=>x.id)});
   for(const x of sprites)check(theme+' '+x.id+' sprite visible',x.ok);
   await p.evaluate(()=>document.querySelector('#host').replaceChildren());
   for(const id of ['py-06-10-search','pds3d-search-lens','pds-home','pds-advanced-search','py-06-01-book']){
    const x=items.find(v=>v.id===id);const ok=await p.evaluate(({svg,theme})=>{
     const host=document.querySelector('#host');const h=PDSIntegrate.mountSVG(host,svg,{theme,animated:false});
     const e=host.querySelector('svg')||host.shadowRoot?.querySelector('svg');
     const b=e?.getBBox();const good=!!b&&(b.width>0||b.height>0)&&e.getAttribute('data-pds-dimensional')==='2d';h.dispose();return good;
    },{svg:source(x.file),theme});
    check(theme+' '+id+' real adapter mount',ok);
   }
   await p.evaluate(()=>{
    window.card=PDSComponents.mountCard(document.querySelector('#card'),{title:'測試卡片',description:'說明',actionLabel:'開啟',onAction(){}});
    window.input=PDSComponents.mountInput(document.querySelector('#input'),{variant:'search',label:'搜尋',value:'',onChange(){}});
   });
   const input=p.locator('#input input');await input.focus();await p.keyboard.press('Tab');await input.focus();
   check(theme+' input keyboard focus',await input.evaluate(e=>e.matches(':focus-visible')&&getComputedStyle(e).outlineStyle==='solid'));
   const button=p.locator('#card button');await button.focus();
   check(theme+' card keyboard focus',await button.evaluate(e=>e.matches(':focus-visible')&&getComputedStyle(e).outlineStyle==='solid'));
   check(theme+' card retains UI material',await p.locator('#card article').evaluate(e=>getComputedStyle(e).backgroundImage.includes('linear-gradient')&&getComputedStyle(e).boxShadow!=='none'));
   await p.evaluate(()=>{card.dispose();input.dispose()});
  }
  // Culture and decorative material remain rendered with depth.
  const culture=source('svg/py-01-01-pattern-grid.svg');
  check('cultural SVG gradient preserved',await p.evaluate(svg=>{const h=document.querySelector('#host');h.innerHTML=svg;return h.querySelectorAll('linearGradient').length>0&&h.querySelector('svg').getBBox().width>0},culture));
  const full=await browser.newPage({reducedMotion:'no-preference'});
  await full.setContent('<div id="stage"></div>');
  for(const id of ['py-06-10-search','pds3d-search-lens','pds-home']){
   const x=items.find(v=>v.id===id);
   check(id+' animation retained',await full.evaluate(svg=>{const s=document.querySelector('#stage');s.innerHTML=svg;return s.getAnimations({subtree:true}).length>0},source(x.motion.file)));
  }
  await full.close();
  check('no page errors',report.errors.length===0);report.status='passed';
 }catch(e){report.status='failed';report.failure=String(e);throw e}
 finally{await browser?.close();writeFileSync(join(root,'test-results/flat-icons-browser-v219.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(x=>x.passed).length,failure:report.failure,errors:report.errors}))}
});
