const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const root = join(__dirname, '..');
const wav = readFileSync(join(root, 'media/demo-clip-1.wav'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const checks = [];
const requests = [];
const errors = [];
const report = {version:'2.8.1-candidate', checks, errors, syntheticMedia:true, productionApiTested:false, physicalPaintFpsMeasured:false};
const check = (name, condition) => { checks.push({name, passed:!!condition}); assert.ok(condition,name); console.log(name); };
const wait = async (fn, name) => { for(let i=0;i<100;i++){if(await fn())return;await sleep(50);}throw Error('timeout: '+name); };
test('real same-origin HTTP prefetch and session lifecycle', async () => {
  const server = createServer((req,res)=>{
    requests.push(req.url);
    if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta charset="utf-8"><script src="/media-players.js"></script><script src="/pds-playback.js"></script><main></main>');}
    if(['/media-players.js','/pds-playback.js'].includes(req.url)){res.setHeader('Content-Type','text/javascript');return res.end(readFileSync(join(root,req.url.slice(1))));}
    if(req.url==='/redirect'){res.writeHead(302,{Location:'/redirect-target'});return res.end();}
    if(req.url==='/html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<html>login</html>');}
    if(req.url==='/partial'){res.writeHead(206,{'Content-Type':'audio/wav'});return res.end(wav);}
    if(req.url==='/private'){res.writeHead(200,{'Content-Type':'audio/wav','Cache-Control':'no-store'});return res.end(wav);}
    if(req.url==='/large'){res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':3*1024*1024});return res.end(Buffer.alloc(3*1024*1024));}
    if(req.url==='/stream-large'){res.writeHead(200,{'Content-Type':'audio/wav'});res.write(Buffer.alloc(1024*1024));res.write(Buffer.alloc(1024*1024));return res.end(Buffer.alloc(1024*1024));}
    if(req.url==='/delayed'){res.writeHead(200,{'Content-Type':'audio/wav'});res.flushHeaders();const timer=setTimeout(()=>res.end(wav),2000);res.on('close',()=>clearTimeout(timer));return;}
    res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':wav.length});res.end(wav);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
    report.browser=browser.version();
    const p=await browser.newPage({viewport:{width:390,height:844}});
    p.on('pageerror',e=>errors.push(String(e)));
    await p.goto('http://127.0.0.1:'+server.address().port);
    const mount=async(next,options={})=>{
      await p.evaluate(async ({next,options,bytes})=>{
        document.querySelector('main').replaceChildren();
        const first=new Blob([new Uint8Array(bytes)],{type:'audio/wav'});
        window.seq=PDSPlayback.mount(document.querySelector('main'),[{id:'a',title:'Synthetic A',src:first},{id:'b',title:'Synthetic B',src:next}],{layout:'sentence',continuous:true,preloadNext:true,...options});
        await seq.select('a');
      },{next,options,bytes:[...wav]});
    };
    const play=async()=>{await p.locator('pds-media-sequence #waveButton').click();await p.waitForFunction(()=>seq.player.state==='playing');};
    const complete=async(path)=>{await wait(()=>requests.includes(path),path);await p.waitForFunction(()=>!seq.prefetchAbort);};
    await mount('/valid');
    check('no eager request before play',!requests.includes('/valid'));
    await play();await complete('/valid');
    check('valid HTTP audio prefetched into memory',await p.evaluate(()=>seq.cache?.id==='b'&&seq.cache.blob.size>0));
    await p.evaluate(()=>{seq.player.media.currentTime=seq.player.media.duration-.08;});
    await p.waitForFunction(()=>seq.currentId==='b'&&!seq.player.media.paused);
    check('continuous playback consumes Blob, no second HTTP request',await p.evaluate(()=>seq.player.media.src.startsWith('blob:'))&&requests.filter(x=>x==='/valid').length===1);
    for(const path of ['/html','/partial','/private','/large','/stream-large','/redirect']){
      await mount(path);await play();await complete(path);
      check('reject prefetch '+path,await p.evaluate(()=>seq.cache===null));
    }
    check('redirect target not fetched',!requests.includes('/redirect-target'));
    await mount('/delayed');await play();await wait(()=>requests.includes('/delayed'),'delayed request');
    await p.evaluate(()=>seq.player.pause());await p.waitForFunction(()=>!seq.prefetchAbort);await sleep(2100);
    check('pause aborts outstanding request and clears cache',await p.evaluate(()=>seq.cache===null));
    await mount('/delayed');await play();await p.waitForFunction(()=>!!seq.prefetchAbort);
    await p.evaluate(()=>seq.setItems([{id:'c',title:'New source',src:null}],{}));await sleep(200);
    check('replacement invalidates in-flight prefetch',await p.evaluate(()=>!seq.cache&&!seq.prefetchAbort&&seq.currentId===null));
    await mount('/disabled',{preloadNext:false});await play();await sleep(250);
    check('preload is opt-in',!requests.includes('/disabled'));
    await mount('/stale-ended');await p.evaluate(()=>seq.player.media.dispatchEvent(new Event('ended')));
    check('stale ended event cannot advance new selection',await p.evaluate(()=>seq.currentId==='a'));
    await mount('/remove');await play();await complete('/remove');
    await p.evaluate(()=>{window.saved=seq;seq.remove();});
    check('unmount clears memory and abort handle',await p.evaluate(()=>!saved.ready&&!saved.cache&&!saved.prefetchAbort));
    check('no browser JS errors',errors.length===0);
  }finally{
    await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));
    report.passed=checks.length>0&&checks.every(c=>c.passed)&&errors.length===0;
    mkdirSync(join(root,'test-results'),{recursive:true});writeFileSync(join(root,'test-results/prefetch-http.json'),JSON.stringify(report,null,2)+'\n');
  }
});

