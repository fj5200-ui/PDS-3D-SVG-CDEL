const $=id=>document.getElementById(id);const uis=PDSComponents.items,motions=PDSMotion.items;const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const uniq=a=>[...new Set(a)];let section='ui',cat='全部',query='',page=1,variant='color',speed=1,current=null,timer,detailViews=[],detailTimer=null,detailCompare=false,detailPlaying=false,releaseBackground=null;const pageSize=48;
let fav=new Set();try{fav=new Set(JSON.parse(localStorage.getItem('pds3-fav')||'[]'));if(localStorage.getItem('pds3-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{};function store(){try{localStorage.setItem('pds3-fav',JSON.stringify([...fav]))}catch{}}function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,2200)}function dl(s,name,type='text/plain'){let u=URL.createObjectURL(new Blob([s],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}async function copy(s){try{if(navigator.clipboard&&isSecureContext)await navigator.clipboard.writeText(s);else{let el=document.createElement('textarea');el.value=s;el.style.position='fixed';el.style.opacity=0;document.body.append(el);el.select();if(!document.execCommand('copy'))throw Error();el.remove()}toast('已複製')}catch{toast('瀏覽器限制複製，請使用下載')}}
function demoBlob(s,t){const a=Uint8Array.from(atob(s),c=>c.charCodeAt(0));return new Blob([a],{type:t})} PDSPlayback.setDemoSources(demoClips.map(s=>demoBlob(s,'audio/wav')),demoBlob(demoVideo,'video/mp4')); PDSCommunication.setPracticeDemo(demoBlob(demoVoice,'audio/wav'),practiceCues); $('voice').setMedia(demoBlob(demoVoice,'audio/wav'),'測試語音（非族語）');$('video').setMedia(demoBlob(demoVideo,'video/mp4'),'文化圖形測試影片');$('media-code').onclick=()=>copy(playerSource);$('media-download').onclick=()=>dl(playerSource,'media-players.js','text/javascript');

function disposeStage(container){
 if(!container)return;
 container.querySelectorAll('[data-ui],.ui-detail.demo').forEach(node=>PDSComponents.dispose(node));
 PDSMotionClock.cleanup(container);
 container.querySelectorAll('[data-art],[data-motion-stage],.big-stage').forEach(node=>{node._pdsMotionHandle?.cancel();delete node._pdsMotionHandle});
}
function galleryHandles(){return [...new Set([...$('grid').querySelectorAll('[data-art],[data-motion-stage]')].map(n=>n._pdsMotionHandle).filter(Boolean))]}
function initialiseMotionTools(){
 let saved='system';try{saved=localStorage.getItem('pds3-motion-mode')||'system'}catch{}
 if(!['system','full','reduced','off'].includes(saved))saved='system';PDSMotionClock.setMode(saved);$('motion-mode').value=saved;
 document.addEventListener('pds:motionchange',()=>{
   for(const target of [$('grid'),$('detail-stage')]){
     if(PDSMotionClock.getStats().effectiveMode!=='full')target?.getAnimations({subtree:true}).forEach(a=>{a.finished.catch(()=>{});a.cancel()});
   }
 });
 let report=null;
 const format=n=>typeof n==='number'?n.toFixed(2):'不支援／無樣本';
 $('perf-measure').onclick=async()=>{
   const b=$('perf-measure');b.disabled=true;$('perf-state').textContent='正在量測 5 秒，請保持分頁可見…';
   try{
     const result=await PDSMotionClock.measure(5000);
     report={version:catalogVersion,section,theme:document.documentElement.dataset.theme,motionMode:PDSMotionClock.getStats().mode,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},userAgent:navigator.userAgent,measuredAt:new Date().toISOString(),...result};
     $('fps-summary').textContent=`更新 ${format(result.schedulerUpdateFps)} FPS · ${result.completed?(result.withinTarget?'落在目標範圍':'未達目標範圍'):'量測中斷'}`;
     const entries=[['rAF 回呼 FPS',format(result.rafCallbackFps)],['排程更新 FPS',format(result.schedulerUpdateFps)],['更新間隔 p95',format(result.p95UpdateIntervalMs)+' ms'],['排程成本 p95',format(result.schedulerCost?.p95Ms)+' ms'],['長任務',result.longTasks?.supported?result.longTasks.count+' 次':'瀏覽器未支援'],['採樣時間',format(result.durationMs)+' ms']];
     $('perf-result').innerHTML=entries.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
     $('perf-state').textContent=result.completed?'量測完成；更新頻率不等於螢幕實際繪製幀率。':'分頁可見性變更，請重新量測。';$('perf-export').disabled=false;
   }catch(error){$('perf-state').textContent='無法量測：'+error.message}finally{b.disabled=false}
 };
 $('perf-export').onclick=()=>report&&dl(JSON.stringify(report,null,2),'PDS-3D-V'+catalogVersion+'-performance.json','application/json');
 let cacheRunning=[];
 addEventListener('pagehide',event=>{
   document.querySelectorAll('pds-audio-player,pds-video-player').forEach(p=>p.media?.pause());
   if(event.persisted){cacheRunning=[...galleryHandles(),...detailViews.map(v=>v.handle)].filter(h=>h?.state==='running');cacheRunning.forEach(h=>h.pause());return}
   disposeStage($('grid'));clearDetailViews();releaseBackground?.();releaseBackground=null;PDSComponents.dispose($('tools'));PDSComponents.dispose($('detail-controls'));
 });
 addEventListener('pageshow',event=>{if(event.persisted){cacheRunning.forEach(h=>h.resume());cacheRunning=[]}});
}

const mainnav=[['media','媒體播放器',2],['ui','通用 UI',uis.filter(x=>!['平台業務元件','CMS 管理元件','Android 介面樣式'].includes(x.cat)).length],['domain','平台業務元件',uis.filter(x=>x.cat==='平台業務元件').length],['cms','CMS 管理元件',uis.filter(x=>x.cat==='CMS 管理元件').length],['android','Android 介面樣式',uis.filter(x=>x.cat==='Android 介面樣式').length],['icons','功能 SVG 圖示',items.filter(x=>x.isIcon&&x.origin==='PDS V3.1').length],['assets','文化與裝飾 SVG',items.filter(x=>!x.isIcon&&x.origin==='PDS V3.1').length],['extension','原創 3D 擴充元件',items.filter(x=>x.origin==='3D V1.0').length],['motion','動效圖鑑',motions.length],...(pages.length?[['pages','設計視圖對照',pages.length]]:[]),['favorites','我的收藏',fav.size]];
$('stats').innerHTML=[[items.length,'原生 SVG'],[Object.keys(anim).length,'圖示動效'],[uis.length,'UI 示範'],[motions.length,'動效原型']].map(([n,t])=>`<div class="stat"><b>${n}</b><span>${t}</span></div>`).join('');const introHandle=PDSIntegrate.mountSVG($('intro-art'),PDSMotion.svg('assemble'),{theme:document.documentElement.dataset.theme||'light'});
function nav(){let h='<h4>元件庫</h4>'+mainnav.map(([id,n,k])=>`<button data-section="${id}" aria-current="${section===id}">${esc(n)}<small>${id==='favorites'?fav.size:k}</small></button>`).join('');$('rail').innerHTML=h}
function selectSection(s){disposeStage($('grid'));if(section==='media'&&s!=='media'){for(const e of [$('voice'),$('video')])e.media?.pause()}section=s;cat='全部';query='';page=1;$('search').value='';nav();render();window.scrollTo({top:0,behavior:'instant'})}
$('rail').onclick=e=>{let b=e.target.closest('[data-section]');if(b)selectSection(b.dataset.section)};document.addEventListener('click',e=>{let a=e.target.closest('[data-nav]');if(a){e.preventDefault();selectSection(a.dataset.nav)}});$('search').oninput=e=>{query=e.target.value.trim().toLowerCase();page=1;if(query&&section!=='all-search'){if(section==='media')for(const player of [$('voice'),$('video')])player.pause();section='all-search';cat='全部';nav()}if(section==='all-search'&&!query){section='ui';nav()}render()};$('theme').onclick=()=>{let dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';$('theme').textContent=dark?'淺色':'深色';try{localStorage.setItem('pds3-theme',dark?'dark':'light')}catch{}};if(!document.documentElement.dataset.theme)document.documentElement.dataset.theme='light';$('theme').textContent=document.documentElement.dataset.theme==='dark'?'淺色':'深色';$('motion-mode').value=PDSMotionClock.getStats().mode;$('motion-mode').onchange=e=>{PDSMotionClock.setMode(e.target.value);try{localStorage.setItem('pds3-motion-mode',e.target.value)}catch{}};
function sourceOf(x){return variant==='line'&&line[x.id]?line[x.id]:assets[x.id]}function themedSource(s){return s.replace('<svg ','<svg data-pds-theme="'+(document.documentElement.dataset.theme==='dark'?'dark':'light')+'" ')}
function matches(x){return !query||[x.name,x.id,x.term,x.category,x.cat,x.description,x['頁面'],x['設計識別'],x['模組'],x['介面'],x.motion?.name,x.motion?.description].join(' ').toLowerCase().includes(query)}
function favorites(x){fav.has(x)?fav.delete(x):fav.add(x);store();nav();if(section==='favorites')render();else document.querySelectorAll(`[data-fav="${x}"]`).forEach(b=>b.textContent=fav.has(x)?'★':'☆')}
function art(x){return `<article class="tile-card" data-key="${x.id}"><div class="icon-art ${x.isIcon?'':'asset'} ${x.id.startsWith('pds-')?'new':''}" data-art="${x.id}">${sourceOf(x)}</div><div class="icon-info"><h3>${esc(x.name)}</h3><small>${esc(x.category)}</small><div class="card-tools">${x.motion?`<button class="tool" data-play="${x.id}">▶ 動效</button>`:''}<button class="tool" data-detail="${x.id}" data-kind="svg">詳情</button><button class="tool" data-fav="${x.id}" aria-label="收藏">${fav.has(x.id)?'★':'☆'}</button></div></div></article>`}
function uiCard(x){return `<article class="tile-card" data-key="${x.id}"><div class="demo" data-ui="${x.id}">${x.render()}</div><div class="info"><h3>${esc(x.name)}</h3><div class="term">${esc(x.term)}</div><div class="desc">${esc(x.description)}</div><div class="motion-note">${esc(x.motionNote||"靜態／操作狀態")}</div><div class="card-tools"><button class="tool" data-detail="${x.id}" data-kind="ui">詳情 / 原始碼</button><button class="tool" data-depth-play="${x.id}">立體進場</button><button class="tool" data-reset="${x.id}">重置</button><button class="tool" data-fav="ui:${x.id}" aria-label="收藏">${fav.has('ui:'+x.id)?'★':'☆'}</button></div></div></article>`}
function motionCard(x){return `<article class="tile-card" data-key="${x.id}"><div class="motion-stage" data-motion-stage="${x.id}">${PDSMotion.svg(x.id)}</div><div class="motion-meta"><h3>${x.name}</h3><small>${x.term}</small><div class="desc">${x.description}</div><div class="card-tools"><button class="tool" data-motion-play="${x.id}">▶ 播放</button><button class="tool" data-detail="${x.id}" data-kind="motion">詳情</button><button class="tool" data-fav="motion:${x.id}" aria-label="收藏">${fav.has('motion:'+x.id)?'★':'☆'}</button></div></div></article>`}
function filterData(){let a=[],kind='ui';switch(section){case'icons':a=items.filter(x=>x.isIcon&&x.origin==='PDS V3.1');kind='svg';break;case'assets':a=items.filter(x=>!x.isIcon&&x.origin==='PDS V3.1');kind='svg';break;case'extension':a=items.filter(x=>x.origin==='3D V1.0');kind='svg';break;case'ui':a=uis.filter(x=>!['平台業務元件','CMS 管理元件','Android 介面樣式'].includes(x.cat));break;case'domain':a=uis.filter(x=>x.cat==='平台業務元件');break;case'cms':a=uis.filter(x=>x.cat==='CMS 管理元件');break;case'android':a=uis.filter(x=>x.cat==='Android 介面樣式');break;case'motion':a=motions;kind='motion';break;case'pages':a=pages;kind='pages';break;case'favorites':a=[...items.filter(x=>fav.has(x.id)).map(x=>({...x,k:'svg'})),...uis.filter(x=>fav.has('ui:'+x.id)).map(x=>({...x,k:'ui'})),...motions.filter(x=>fav.has('motion:'+x.id)).map(x=>({...x,k:'motion'}))];kind='mixed';break;case'all-search':a=[...items.map(x=>({...x,k:'svg'})),...uis.map(x=>({...x,k:'ui'})),...motions.map(x=>({...x,k:'motion'}))];kind='mixed';break}return{a,kind}}
function render(){disposeStage($('grid'));PDSComponents.dispose($('tools'));PDSMotionClock.cleanup($('tools'));const media=section==='media';$('media').hidden=!media;$('catalog').hidden=media;if(media){$('grid').replaceChildren();return;}let {a,kind}=filterData();let categories=uniq(a.map(x=>x.category||x.cat||x['介面']).filter(Boolean));if(!categories.includes(cat))cat='全部';let filtered=a.filter(x=>(cat==='全部'||(x.category||x.cat||x['介面'])===cat)&&matches(x));let n=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(page,n);let shown=filtered.slice((page-1)*pageSize,page*pageSize);$('heading').textContent=mainnav.find(x=>x[0]===section)?.[1]||'全庫搜尋';$('subheading').textContent=kind==='svg'?'真正 SVG 路徑，可選取、重播與下載；新增圖示另有單色版。':kind==='motion'?'連續時間插值。每個效果可播放、暫停、調速。':kind==='pages'?'2026-12-04 設計視圖索引；作為需求追溯，非完整實作狀態。':section==='android'?'Web 互動設計樣式，不是 Android Kotlin 原生程式。':'以本機示範資料呈現功能與狀態；不連線至正式服務。';$('count').textContent=`${filtered.length} / ${a.length} 項`;let ct=categories.length>1?`<select id="category" aria-label="分類"><option>全部</option>${categories.map(c=>`<option ${c===cat?'selected':''}>${esc(c)}</option>`).join('')}</select>`:'';let controls=ct;if(kind==='svg'){controls+=`<button class="tool ${variant==='color'?'active':''}" data-variant="color">彩色</button><button class="tool ${variant==='line'?'active':''}" data-variant="line">單色（新增圖示）</button>`}if(kind==='svg'||kind==='motion'){controls+=`<button class="tool" id="play-all">試播此頁</button><button class="tool" id="pause-all">暫停／續播</button><select id="speed" aria-label="動效速度">${[.25,.5,1,1.5,2].map(n=>`<option value="${n}" ${n===speed?'selected':''}>${n}×</option>`).join('')}</select>`}$('tools').innerHTML=controls;if($('category'))$('category').onchange=e=>{cat=e.target.value;page=1;render()};if($('speed'))$('speed').onchange=e=>{const previous=speed;speed=+e.target.value;$('grid').getAnimations({subtree:true}).forEach(a=>a.playbackRate*=speed/previous)};if($('play-all'))$('play-all').onclick=()=>{if(kind==='svg')shown.filter(x=>x.motion).forEach(x=>playIcon(x.id));else shown.forEach(x=>PDSMotion.play(document.querySelector(`[data-motion-stage="${x.id}"]`),x.id,speed))};if($('pause-all'))$('pause-all').onclick=()=>{const handles=galleryHandles();const running=handles.some(h=>h.state==='running');handles.forEach(h=>running?h.pause():h.resume())};PDSComponents.enhance($('tools'));$('tools').querySelectorAll('[data-variant]').forEach(b=>b.onclick=()=>{variant=b.dataset.variant;render()});$('grid').className=kind==='svg'?'grid icons-grid':kind==='motion'?'grid motion-grid':kind==='pages'?'table-scroll':'grid ui-grid';if(!shown.length)$('grid').innerHTML='<div class="empty">找不到相符項目</div>';else if(kind==='pages')$('grid').innerHTML=`<table class="page-table"><thead><tr><th>介面</th><th>模組</th><th>頁面</th><th>設計識別</th></tr></thead><tbody>${shown.map(x=>`<tr><td>${esc(x['介面'])}</td><td>${esc(x['模組'])}</td><td>${esc(x['頁面'])}</td><td>${esc(x['設計識別'])}</td></tr>`).join('')}</tbody></table>`;else $('grid').innerHTML=shown.map(x=>{let k=x.k||kind;return k==='svg'?art(x):k==='motion'?motionCard(x):uiCard(x)}).join('');$('grid').querySelectorAll('[data-ui]').forEach(x=>PDSComponents.bind(x));$('pager').innerHTML=n>1?`<button class="tool" id="prev" ${page===1?'disabled':''}>上一頁</button><span>${page} / ${n}</span><button class="tool" id="next" ${page===n?'disabled':''}>下一頁</button>`:'';if($('prev'))$('prev').onclick=()=>{page--;render();$('catalog').scrollIntoView({block:'start'})};if($('next'))$('next').onclick=()=>{page++;render();$('catalog').scrollIntoView({block:'start'})};}
function playIcon(id,el=null){
 const x=items.find(a=>a.id===id),stage=el||document.querySelector(`[data-art="${id}"]`);
 if(!stage||!x)return [];stage._pdsMotionHandle?.cancel();PDSMotionClock.cleanup(stage);
 if(PDSMotionClock.getStats().effectiveMode!=='full'){stage.innerHTML=sourceOf(x);return []}
 stage.innerHTML=anim[id]||sourceOf(x);const svg=stage.querySelector('svg');
 if(svg){svg.style.setProperty('--py-time-scale','1');svg.classList.add('py-run')}
 const animations=stage.getAnimations({subtree:true});animations.forEach(a=>{a.playbackRate=speed});
 if(animations.length){animations.pdsHandle=PDSMotionClock.trackAnimations(animations,{element:stage});stage._pdsMotionHandle=animations.pdsHandle}
 return animations;
}

// Details are actual independent runtime mounts. Fixed per-instance SVG IDs,
// colors and keyframes keep the comparison isolated from the gallery and each other.
function activeTheme(){return document.documentElement.dataset.theme==='dark'?'dark':'light'}
function stopDetailTimer(){detailTimer?.();detailTimer=null;}
function clearDetailViews(){stopDetailTimer();detailViews.forEach(v=>v.handle?.dispose());detailViews=[];detailPlaying=false;$('detail-stage').replaceChildren();}
function renderDetailViews(){
  clearDetailViews();if(!current)return;
  const {x,k}=current;
  const stage=$('detail-stage');stage.classList.toggle('compare-mode',detailCompare);
  for(const theme of detailCompare?['light','dark']:[activeTheme()]){
    const pane=document.createElement('section');pane.className='detail-pane';pane.setAttribute('data-pane-theme',theme);pane.setAttribute('data-theme',theme);pane.setAttribute('data-pds-scope','');
    const label=document.createElement('div');label.className='detail-pane-label';label.textContent=theme==='dark'?'深色模式':'淺色模式';pane.append(label);
    const mount=document.createElement('div');mount.className=k==='ui'?'detail-mount detail-mount-ui':'detail-mount detail-mount-art';pane.append(mount);stage.append(pane);
    let handle=k==='ui'?PDSIntegrate.mountComponent(mount,x.id,{theme}):k==='motion'?PDSIntegrate.mountMotion(mount,x.id,{theme}):PDSIntegrate.mountSVG(mount,sourceOf(x),{theme});
    detailViews.push({theme,pane,mount,handle,animated:false});
  }
  if($('timeline')){$('timeline').value='0';$('timeline-label').textContent='0 ms';}
  if($('dpause'))$('dpause').textContent='暫停';
  $('dcompare')?.setAttribute('aria-pressed',String(detailCompare));
}
function updateDetailTime(){
  if(!current||!$('timeline'))return;
  const handles=detailViews.map(v=>v.handle),duration=Math.max(0,...handles.map(h=>h.durationMs||0));
  const elapsed=Math.max(0,...handles.map(h=>h.currentTimeMs||0));
  const looping=handles.some(h=>h.animations?.some(a=>a.effect?.getComputedTiming().endTime===Infinity));
  const t=duration?(looping&&detailPlaying?elapsed%duration:Math.min(duration,elapsed)):0;
  $('timeline').max=String(Math.max(1,Math.round(duration)));$('timeline').value=String(Math.round(t));$('timeline-label').textContent=`${Math.round(t)} / ${Math.round(duration)} ms${looping?' · 單循環':''}`;
  if(detailPlaying&&!handles.some(h=>h.state==='running')){detailPlaying=false;stopDetailTimer();$('dpause').textContent='續播';}
}
function startDetailTimer(){stopDetailTimer();if(detailPlaying)detailTimer=PDSMotionClock.subscribe(updateDetailTime,{element:$('detail-stage'),maxFps:30});}
function playDetail(){
  if(!current||PDSMotionClock.getStats().effectiveMode!=='full')return;
  const {x,k}=current,nextSpeed=Number($('detail-speed')?.value||speed);
  if(k==='ui'){detailViews.forEach(v=>v.handle.playEntry(nextSpeed));return;}
  for(const v of detailViews){
    if(k==='svg'&&!v.animated){v.handle.dispose();v.handle=PDSIntegrate.mountSVG(v.mount,anim[x.id]||sourceOf(x),{theme:v.theme});v.animated=true;}
    v.handle.play(nextSpeed);v.handle.seek(0);
  }
  detailPlaying=true; if($('dpause'))$('dpause').textContent='暫停';updateDetailTime();startDetailTimer();
}
function detail(id,k){
  let x=k==='svg'?items.find(a=>a.id===id):k==='motion'?motions.find(a=>a.id===id):uis.find(a=>a.id===id);if(!x)return;
  clearDetailViews();PDSComponents.dispose($('detail-controls'));current={x,k};detailCompare=false;$('dt').textContent=x.name;$('dd').textContent=x.term||x.category||x.cat;
  const motionControls=k!=='ui'?'<button class="tool" id="dpause">暫停</button><div class="detail-timeline"><label for="timeline">時間軸 <span id="timeline-label">0 ms</span></label><input id="timeline" type="range" min="0" max="1000" value="0" aria-label="動畫時間軸（毫秒）"></div>':'';
  $('detail-controls').innerHTML=`<button class="tool" id="dcompare" aria-pressed="false">深淺並列</button><button class="tool" id="dplay">${k==='ui'?'立體進場':'重播'}</button>${motionControls}<label class="detail-speed-label">倍速 <select id="detail-speed" aria-label="詳情動效速度">${[.25,.5,1,1.5,2].map(n=>`<option value="${n}" ${n===speed?'selected':''}>${n}×</option>`).join('')}</select></label>`;
  $('dcompare').onclick=()=>{detailCompare=!detailCompare;renderDetailViews()};$('dplay').onclick=playDetail;
  $('detail-speed').onchange=e=>detailViews.forEach(v=>v.handle.setSpeed?.(+e.target.value));
  if($('dpause'))$('dpause').onclick=()=>{if(!detailViews.some(v=>v.handle.animations?.length)){playDetail();return;}detailPlaying=!detailPlaying;detailViews.forEach(v=>detailPlaying?v.handle.resume():v.handle.pause());$('dpause').textContent=detailPlaying?'暫停':'續播';startDetailTimer();updateDetailTime()};
  if($('timeline'))$('timeline').oninput=e=>{if(PDSMotionClock.getStats().effectiveMode!=='full')return;const requested=+e.target.value;if(!detailViews.some(v=>v.handle.animations?.length))playDetail();detailPlaying=false;stopDetailTimer();detailViews.forEach(v=>{v.handle.pause();v.handle.seek(requested)});$('dpause').textContent='續播';updateDetailTime()};
  let s=k==='svg'?(x.motion?anim[x.id]:sourceOf(x)):k==='motion'?PDSMotion.svg(id):x.render();$('code').textContent=s;
  if(k==='svg'&&x.motion){let select=document.createElement('select');select.className='tool';select.setAttribute('aria-label','SVG 下載版本');select.innerHTML='<option value=animated>動畫 SVG</option><option value=static>靜態 SVG</option>'+(line[id]?'<option value=line>單色 SVG</option>':'');select.onchange=()=>{s=select.value==='animated'?anim[id]:select.value==='line'?line[id]:assets[id];$('code').textContent=s};$('detail-controls').append(select);}
  PDSComponents.enhance($('detail-controls'));
  $('copy-code').onclick=()=>copy(k==='svg'?themedSource(s):s);
  $('download-code').onclick=()=>{if(k==='svg'){dl(themedSource(s),`${id}-${activeTheme()}.svg`,'image/svg+xml');return}const closing='</'+'script>';let standalone='<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(x.name)+'</title><style>'+cssSource+'</style><body style="padding:20px;max-width:760px;margin:auto"><button class="tool" onclick="document.documentElement.dataset.theme=document.documentElement.dataset.theme===&quot;dark&quot;?&quot;light&quot;:&quot;dark&quot;">深／淺色</button><h2>'+esc(x.name)+'</h2><p>'+esc(x.description)+'</p><div id="single" class="demo ui-detail" style="margin-top:16px">'+s+'</div>';standalone+='<script>'+clockSource+closing;if(k==='ui'){if(s.includes('<pds-media-sequence')||s.includes('data-pds-comm')){standalone+='<script>'+playerSource+closing+'<script>'+sequenceSource+closing+'<script>const blob=(s,t)=>new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:t});PDSPlayback.setDemoSources('+JSON.stringify(demoClips)+'.map(s=>blob(s,"audio/wav")),blob('+JSON.stringify(demoVideo)+',"video/mp4"));document.querySelectorAll("pds-media-sequence[demo]").forEach(n=>{const copy=n.cloneNode();n.replaceWith(copy)});'+closing;}standalone+='<script>'+uiSource+closing+'<script>'+(s.includes('data-pds-comm')?'PDSCommunication.setPracticeDemo(blob('+JSON.stringify(demoVoice)+',"audio/wav"),'+JSON.stringify(practiceCues)+');':'')+'PDSComponents.bind(document.getElementById("single"));'+closing}else{standalone+='<button class="tool" id="replay">重播</button><script>'+motionSource+closing+'<script>document.getElementById("single").classList.add("motion-stage");document.getElementById("replay").onclick=()=>PDSMotion.play(document.getElementById("single"),'+JSON.stringify(id)+');'+closing}dl(standalone+'</body></html>',`${id}.html`,'text/html')};
  releaseBackground?.();releaseBackground=PDSMotionClock.suspend($('grid'));
  try{$('detail').showModal();renderDetailViews();}catch(error){releaseBackground?.();releaseBackground=null;clearDetailViews();throw error;}
}
$('close-detail').onclick=()=>$('detail').close();$('detail').onclose=()=>{releaseBackground?.();releaseBackground=null;clearDetailViews();PDSComponents.dispose($('detail-controls'));$('detail-controls').replaceChildren();current=null;};
new MutationObserver(()=>{introHandle.setTheme(activeTheme());if(!detailCompare)detailViews.forEach(v=>{v.theme=activeTheme();v.pane.dataset.theme=v.theme;v.pane.dataset.paneTheme=v.theme;v.pane.querySelector('.detail-pane-label').textContent=v.theme==='dark'?'深色模式':'淺色模式';v.handle.setTheme(v.theme)});}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
document.addEventListener('pds:motionchange',()=>{if(PDSMotionClock.getStats().effectiveMode!=='full'){stopDetailTimer();detailPlaying=false;if($('dpause'))$('dpause').textContent='續播';}});
$('grid').onclick=e=>{let b=e.target.closest('button');if(!b)return;let d=b.dataset;if(d.play)playIcon(d.play);else if(d.motionPlay)PDSMotion.play(document.querySelector(`[data-motion-stage="${d.motionPlay}"]`),d.motionPlay,speed);else if(d.detail)detail(d.detail,d.kind);else if(d.fav)favorites(d.fav);else if(d.depthPlay){PDSComponents.previewDepth(document.querySelector(`[data-ui="${d.depthPlay}"]`),d.depthPlay,speed)}else if(d.reset){let stage=document.querySelector(`[data-ui="${d.reset}"]`),clone=stage.cloneNode(false);clone.innerHTML=PDSComponents.markup(d.reset);PDSComponents.dispose(stage);PDSMotionClock.cleanup(stage);stage.replaceWith(clone);PDSComponents.bind(clone)}};
// Esc and focus remain native; avoid unbounded background visual work when leaving catalog.
initialiseMotionTools();nav();render();window.PDSCatalog={items,uis,motions,pages,selectSection,playIcon,detail};
