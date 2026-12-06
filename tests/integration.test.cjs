'use strict';
/* Node tests validate the adapter contract with small deterministic DOM/runtime
   doubles. They do not validate browser layout, SVG CSS parsing or rendering.
   Set PDS_CHROMIUM to enable the separately labelled real-browser SVG test. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createIntegration } = require('../pds-integrate.js');

class Events {
  constructor() { this.listeners = new Map(); }
  addEventListener(type, fn) { const set = this.listeners.get(type) || new Set(); set.add(fn); this.listeners.set(type, set); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  fire(type) { for (const fn of this.listeners.get(type) || []) fn({ type }); }
  count() { return [...this.listeners.values()].reduce((sum,set)=>sum+set.size,0); }
}
class Element extends Events {
  constructor(doc, tag='div') {
    super(); this.nodeType=1; this.ownerDocument=doc;this.tagName=tag;this.localName=tag;
    this.attributes=new Map();this.dataset={};this.children=[];this.parentNode=null;this.classes=new Set();
    this.classList={add:(...names)=>names.forEach(x=>this.classes.add(x)),toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
    this.style={values:new Map(),setProperty:(name,value)=>this.style.values.set(name,value)};
  }
  setAttribute(name,value) { this.attributes.set(name,String(value)); }
  getAttribute(name) { return this.attributes.get(name)??null; }
  get id(){return this.getAttribute('id')||'';}
  set id(value){this.setAttribute('id',value);}
  set innerHTML(value){this.children=[];this.ownerDocument.fixtures[value]?.(this);}
  appendChild(child){child.parentNode=this;this.children.push(child);return child;}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null;}
  matches(selector){return selector==='input[type="radio"][name]' && this.tagName==='input'&&this.getAttribute('type')==='radio'&&this.getAttribute('name')!==null;}
  querySelectorAll(selector){const all=this.children.flatMap(x=>[x,...x.querySelectorAll('*')]);return all.filter(x=>selector==='*'||selector==='[id]'&&x.id||selector==='svg'&&x.tagName==='svg');}
}
class Document extends Events {
  constructor(){super();this.fixtures={};this.documentElement=new Element(this,'html');}
  createElement(tag){return new Element(this,tag);}
  querySelector(){return null;}
}
function setup() {
  const document=new Document();const media=new Map();const calls={bind:[],dispose:[],preview:[],cleanup:[],track:[]};
  let globalMode='full';
  const env={document,matchMedia(query){if(!media.has(query)){const q=new Events();q.matches=false;media.set(query,q);}return media.get(query);}};
  function control(){const c={paused:0,resumed:0,cancelled:0,seeks:[],pause(){this.paused++},resume(){this.resumed++},cancel(){this.cancelled++},seek(ms){this.seeks.push(ms)}};return c;}
  env.PDSMotionClock={getStats:()=>({effectiveMode:globalMode}),cleanup:el=>calls.cleanup.push(el),trackAnimations(animations,options){const h=control();calls.track.push({animations,options,handle:h});return h;}};
  env.PDSComponents={markup:id=>id==='unknown'?undefined:id==='radio'?'fixture:radio':'',bind:el=>calls.bind.push(el),dispose:el=>calls.dispose.push(el),previewDepth(el,id,speed){const a={cancelled:0,cancel(){this.cancelled++}};const array=[a];calls.preview.push({el,id,speed,array});return array;}};
  document.fixtures['fixture:radio']=root=>{const r=document.createElement('input');r.setAttribute('type','radio');r.setAttribute('name','visibility');root.appendChild(r);};
  const host=document.createElement('main');document.documentElement.appendChild(host);
  return {env,document,media,calls,host,api:createIntegration(env),setGlobal(value){globalMode=value;document.fire('pds:motionchange');},control};
}

test('mount creates an owned child, preserves host content and isolates theme',()=>{
  const s=setup(),existing=s.document.createElement('p');s.host.appendChild(existing);
  const a=s.api.mountComponent(s.host,'button-primary',{theme:'light'}),b=s.api.mountComponent(s.host,'button-primary',{theme:'dark'});
  assert.equal(a.element.dataset.theme,'light');assert.equal(b.element.dataset.theme,'dark');
  a.setTheme('dark');assert.equal(a.element.dataset.theme,'dark');assert.equal(b.element.dataset.theme,'dark');
  assert.equal(s.document.documentElement.dataset.theme,undefined);
  a.dispose();assert.deepEqual(s.host.children,[existing,b.element]);assert.equal(a.disposed,true);
  a.dispose();assert.equal(s.calls.dispose.length,1);b.dispose();assert.deepEqual(s.host.children,[existing]);
});

test('explicit SVG theme attributes follow their own scope independently',()=>{
  const s=setup();
  s.document.fixtures['fixture:svg']=root=>root.appendChild(s.document.createElement('svg'));
  s.env.PDSComponents.markup=()=> 'fixture:svg';
  const a=s.api.mountComponent(s.host,'svg',{theme:'light'}),b=s.api.mountComponent(s.host,'svg',{theme:'dark'});
  assert.equal(a.element.children[0].getAttribute('data-pds-theme'),'light');
  assert.equal(b.element.children[0].getAttribute('data-pds-theme'),'dark');
  a.setTheme('dark');b.setTheme('light');
  assert.equal(a.element.children[0].getAttribute('data-pds-theme'),'dark');
  assert.equal(b.element.children[0].getAttribute('data-pds-theme'),'light');
  a.dispose();b.dispose();
});

test('system theme follows media changes and unmount removes every subscription',()=>{
  const s=setup(),a=s.api.mountComponent(s.host,'button-primary',{theme:'system'});
  const color=s.media.get('(prefers-color-scheme: dark)');
  color.matches=true;color.fire('change');assert.equal(a.element.dataset.theme,'dark');
  a.setTheme('light');color.fire('change');assert.equal(a.element.dataset.theme,'light');
  assert.ok(s.document.count()>0);a.dispose();assert.equal(s.document.count(),0);
  for(const q of s.media.values())assert.equal(q.count(),0);
  assert.equal(s.calls.cleanup.length,1);
});

test('rapid entry replay cancels the preceding animation group',()=>{
  const s=setup(),a=s.api.mountComponent(s.host,'button-primary');
  a.playEntry();const first=s.calls.track[0];a.playEntry(2);
  assert.equal(first.handle.cancelled,1);assert.equal(first.animations[0].cancelled,1);
  assert.equal(s.calls.preview[1].speed,2);a.dispose();assert.equal(s.calls.track[1].handle.cancelled,1);
  assert.throws(()=>a.playEntry(),/disposed/);assert.throws(()=>a.setTheme('dark'),/disposed/);
});

test('existing pdsHandle is reused instead of being tracked a second time',()=>{
  const s=setup(),owned=s.control();
  s.env.PDSComponents.previewDepth=()=>{const a=[];a.pdsHandle=owned;return a;};
  const a=s.api.mountComponent(s.host,'button-primary');a.playEntry();
  assert.equal(s.calls.track.length,0);a.dispose();assert.equal(owned.cancelled,1);
});

test('per-instance reduced mode does not mutate another instance or the global clock',()=>{
  const s=setup(),a=s.api.mountComponent(s.host,'button-primary',{motionMode:'reduced'}),b=s.api.mountComponent(s.host,'button-primary',{motionMode:'full'});
  assert.equal(a.element.dataset.pdsMotion,'reduced');assert.equal(b.element.dataset.pdsMotion,'full');
  assert.equal(a.playEntry().length,0);b.playEntry();assert.equal(s.calls.preview.length,1);
  s.setGlobal('off');assert.equal(b.element.dataset.pdsMotion,'off');assert.equal(s.calls.track[0].handle.cancelled,1);
  assert.equal(b.playEntry().length,0);a.dispose();b.dispose();
});

test('radio names are unique per component instance',()=>{
  const s=setup(),a=s.api.mountComponent(s.host,'radio'),b=s.api.mountComponent(s.host,'radio');
  assert.notEqual(a.element.children[0].getAttribute('name'),b.element.children[0].getAttribute('name'));
  a.dispose();b.dispose();
});

test('invalid inputs fail explicitly and failed SVG mounts leave no subscriptions',()=>{
  const s=setup();
  assert.throws(()=>s.api.mountComponent(s.host,'unknown'),/Unknown component/);
  assert.throws(()=>s.api.mountComponent(s.host,'button-primary',{theme:'sepia'}),/theme/);
  assert.throws(()=>s.api.mountComponent(s.host,'button-primary',{motionMode:'turbo'}),/motionMode/);
  assert.throws(()=>s.api.mountComponent(null,'button-primary'),/host/);
  assert.throws(()=>s.api.mountSVG(s.host,'<!DOCTYPE svg><svg/>'),/declarations/);
  assert.throws(()=>s.api.mountSVG(s.host,'x'.repeat(2_000_001)),/2 MB/);
  assert.throws(()=>s.api.mountSVG(s.host,'<svg xmlns="http://www.w3.org/2000/svg"/>'),/DOMParser/);
  assert.equal(s.document.count(),0);assert.equal(s.host.children.length,0);
  for(const q of s.media.values())assert.equal(q.count(),0);
});

test('invalid animation speed is rejected before starting a new preview',()=>{
  const s=setup(),a=s.api.mountComponent(s.host,'button-primary');
  for(const speed of [0,-1,NaN,Infinity,9])assert.throws(()=>a.playEntry(speed),/speed/);
  assert.equal(s.calls.preview.length,0);a.dispose();
});

test('UMD exports and explicit environment support Node import without a browser',()=>{
  assert.equal(typeof createIntegration,'function');
  assert.throws(()=>createIntegration({}),/document/);
  assert.throws(()=>require('../pds-integrate.js').mountComponent(null,'x'),/browser environment/);
  const s=setup();delete s.env.PDSMotionClock;
  assert.throws(()=>s.api.mountComponent(s.host,'button-primary'),/motion-clock/);
});

test('real-browser SVG sanitization, duplicate identifiers and animation scoping', {skip:!process.env.PDS_CHROMIUM}, async()=>{
  let playwright;
  try{playwright=require('playwright');}catch{playwright=require(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'playwright'));}
  const browser=await playwright.chromium.launch({executablePath:process.env.PDS_CHROMIUM,headless:true,args:['--no-sandbox']});
  try{
    const page=await browser.newPage();const requests=[];page.on('request',r=>requests.push(r.url()));
    await page.setContent('<!doctype html><html><body><main id="mount"></main></body></html>');
    for(const file of ['pds-motion-clock.js','pds-integrate.js'])await page.addScriptTag({content:fs.readFileSync(path.join(__dirname,'..',file),'utf8')});
    const result=await page.evaluate(()=>{
      const source=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="window.pdsAttack=1"><script>window.pdsAttack=2</script><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">unsafe</div></foreignObject><image href="https://example.invalid/track"/><defs><linearGradient id="paint"><stop stop-color="#3c59be"/></linearGradient></defs><style>@import url('https://example.invalid/style');body{color:red} @keyframes pulse{from{opacity:.2}to{opacity:1}}rect{animation:pulse 240ms both;fill:url(#paint)} .remote{fill:url(https://example.invalid/paint)}</style><rect id="face" x="10" y="10" width="80" height="80"/><use href="#face"/><use href="https://example.invalid/icon.svg#x"/></svg>`;
      const host=document.querySelector('#mount');
      const a=PDSIntegrate.mountSVG(host,source,{theme:'light'}),b=PDSIntegrate.mountSVG(host,source,{theme:'dark'});
      const ids=[...host.querySelectorAll('[id]')].map(x=>x.id),styles=[...host.querySelectorAll('svg style')].map(x=>x.textContent);
      const out={attack:window.pdsAttack??null,blocked:host.querySelectorAll('script,foreignObject,image,[onload]').length,idsUnique:new Set(ids).size===ids.length,externalReferences:[...host.querySelectorAll('*')].flatMap(x=>[...x.attributes].map(a=>a.value)).filter(x=>x.includes('example.invalid')).length,styleExternal:styles.some(x=>x.includes('example.invalid')),scoped:styles.every(x=>x.includes('[data-pds-instance=')),themes:[a.element.dataset.theme,b.element.dataset.theme],svgThemes:[a.element.querySelector('svg').getAttribute('data-pds-theme'),b.element.querySelector('svg').getAttribute('data-pds-theme')],staticCount:a.element.getAnimations({subtree:true}).length};
      a.play(2);out.hasAnimation=a.animations.length>0;out.doubleSpeed=a.animations.every(animation=>animation.playbackRate===2);a.pause();a.seek(100);a.dispose();b.dispose();out.remaining=host.childElementCount;
      return out;
    });
    assert.deepEqual(result,{attack:null,blocked:0,idsUnique:true,externalReferences:0,styleExternal:false,scoped:true,themes:['light','dark'],svgThemes:['light','dark'],staticCount:0,hasAnimation:true,doubleSpeed:true,remaining:0});
    assert.deepEqual(requests,[]);
  }finally{await browser.close();}
});
