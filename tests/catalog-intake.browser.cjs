/* Verify every registered UI/motion ID against the actual integration runtime.
 * This is a mount/dispose smoke test, not per-control functional acceptance. */
'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const ui = JSON.parse(read('ui-manifest.json'));
const motion = JSON.parse(read('ui-motion-manifest.json'));
const svg = JSON.parse(read('manifest.json'));
const report = {
  version: require('../package.json').version,
  suite: 'catalog-intake',
  source: process.env.PDS_SOURCE_COMMIT || null,
  counts: {ui:ui.length,motion:motion.length,svg:svg.length,media:2,pai:2},
  checks: [], errors: [], requests: []
};
test('complete catalogue intake smoke regression', async () => {
  let browser;
  try {
    for (const [kind, entries] of [['ui',ui],['motion',motion],['svg',svg]]) {
      assert.equal(new Set(entries.map(x=>x.id)).size,entries.length,kind+' duplicate IDs');
      for (const entry of entries) assert.ok(fs.statSync(path.join(root,entry.file)).isFile(), entry.file);
    }
    browser = await chromium.launch({executablePath:process.env.PDS_CHROMIUM,args:['--no-sandbox']});
    report.browser = browser.version();
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
    page.on('pageerror',e=>report.errors.push(String(e)));
    await page.route(/^https?:/,route=>{report.requests.push(route.request().url());return route.abort();});
    await page.setContent('<!doctype html><html lang="zh-Hant" data-theme="light"><meta name="viewport" content="width=device-width,initial-scale=1"><main></main></html>');
    await page.addStyleTag({content:read('pds.css')});
    for(const f of ['pds-motion-clock.js','media-players.js','pds-playback.js','pds-components.js','pds-motion.js','pds-integrate.js','pds-answer.js','pds-answer-session.js']) await page.addScriptTag({path:path.join(root,f)});
    const runtime = await page.evaluate(()=>({ui:PDSComponents.items.map(x=>x.id),motion:PDSMotion.items.map(x=>x.id)}));
    assert.deepEqual(runtime.ui.slice().sort(),ui.map(x=>x.id).sort(),'UI registry differs from manifest');
    assert.deepEqual(runtime.motion.slice().sort(),motion.map(x=>x.id).sort(),'motion registry differs from manifest');
    for (const theme of ['light','dark']) {
      for(const [kind,entries] of [['ui',ui],['motion',motion],['svg',svg],['media',[{id:'pds-audio-player'},{id:'pds-video-player'}]],['pai',[{id:'PDSAnswer'},{id:'PDSAnswerSession'}]]]) {
        for(const entry of entries) {
          const {id}=entry;
          const source=kind==='svg'?read(entry[theme]):null;
          const result = await page.evaluate(({kind,id,theme,source})=>{
            const host=document.createElement('div');document.querySelector('main').append(host);
            let h;
            try {
              if(kind==='media'){
                const player=document.createElement(id);
                player.setAttribute('theme',theme);
                host.append(player);
                if(!player.media||!player.isConnected)throw Error('Native media element missing');
                player.remove();
                if(host.childElementCount)throw Error('Player removal failed');
                return {passed:true};
              }
              if(kind==='pai'){
                host.dataset.theme=theme;
                h=window[id].mount(host,{});
                if(!h.element.isConnected||!h.element.firstElementChild)throw Error('PAI mount failed');
                h.dispose();
                if(host.childElementCount)throw Error('PAI disposal failed');
                return {passed:true};
              }
              h=kind==='ui'?PDSIntegrate.mountComponent(host,id,{theme,motionMode:'off'}):kind==='motion'?PDSIntegrate.mountMotion(host,id,{theme,motionMode:'off',autoplay:false}):PDSIntegrate.mountSVG(host,source,{theme,motionMode:'off',animated:false});
              if(!h.element.isConnected||!h.element.firstElementChild||h.element.dataset.theme!==theme)throw Error('Invalid mounted element/theme');
              if(kind==='svg'&&!h.element.querySelector('svg'))throw Error('SVG missing');
              h.dispose();
              if(!h.disposed||host.childElementCount!==0)throw Error('Disposal did not release host');
              return {passed:true};
            }catch(e){return {passed:false,error:String(e)};}
            finally {h?.dispose();host.remove();}
          },{kind,id,theme,source});
          report.checks.push({kind,id,theme,...result});
        }
      }
    }
    await page.waitForTimeout(250);
    assert.equal(report.checks.filter(x=>!x.passed).length,0,JSON.stringify(report.checks.filter(x=>!x.passed)));
    assert.deepEqual(report.errors,[]);
    assert.deepEqual(report.requests,[]);
    assert.equal(await page.evaluate(()=>document.querySelector('main').childElementCount),0);
    report.status='passed';
  }catch(error){report.status='failed';report.failure=String(error);throw error;}
  finally {
    await browser?.close();
    fs.mkdirSync(path.join(root,'test-results'),{recursive:true});
    fs.writeFileSync(path.join(root,'test-results/catalog-intake-v'+report.version.split('.').slice(0,2).join('')+'.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({status:report.status,counts:report.counts,checks:report.checks.length,passed:report.checks.filter(x=>x.passed).length,errors:report.errors,requests:report.requests,failures:report.checks.filter(x=>!x.passed).slice(0,20)}));
  }
});
