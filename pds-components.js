/* PDS component catalogue: isolated, real client-side demos. No backend. */
(()=>{

// V2.1: each mounted example owns its events, timers, recorders and motion.
const lifetimes = new WeakMap(), activeRoots = new Set(), capturedAnimations = new WeakSet();
let detachObserver, tabSequence=0;
const controlledTabs=new WeakMap();
function tabSemantics(root){
  for(const group of root.querySelectorAll('[data-tab-demo]')){
    const list=group.querySelector('[role=tablist]'),panel=group.querySelector('[role=tabpanel]');if(!list||!panel)continue;
    const tabs=[...list.querySelectorAll('[role=tab]')];if(!tabs.length)continue;
    let prefix;do{prefix='pds-tab-'+(++tabSequence)}while(document.getElementById(prefix+'-panel'));
    panel.id=panel.id||prefix+'-panel';panel.tabIndex=0;
    list.setAttribute('aria-label',list.getAttribute('aria-label')||'內容分類');list.setAttribute('aria-orientation',group.classList.contains('vertical')?'vertical':'horizontal');
    const enabled=tabs.filter(t=>!t.disabled&&t.getAttribute('aria-disabled')!=='true');
    const selected=enabled.find(t=>t.getAttribute('aria-selected')==='true')||enabled[0];
    tabs.forEach((t,i)=>{t.id=t.id||prefix+'-'+i;t.setAttribute('aria-controls',panel.id);t.setAttribute('aria-selected',String(t===selected));t.tabIndex=t===selected?0:-1;});
    if(selected)panel.setAttribute('aria-labelledby',selected.id);
  }
}
// One selection implementation for the catalogue variants and the product-facing controlled tabs.
function applyTabSelection(group,tab,{demo=false,motion=true}={}){
  const list=group.querySelector('[role=tablist]'),panel=group.querySelector('[role=tabpanel]');
  if(!list||!panel||!list.contains(tab)||tab.disabled||tab.getAttribute('aria-disabled')==='true')return false;
  const all=[...list.querySelectorAll('[role=tab]')];
  all.forEach(t=>{t.setAttribute('aria-selected',String(t===tab));t.tabIndex=t===tab?0:-1;});
  if(demo)panel.textContent=tab.textContent.trim()+' · 內容預覽';
  panel.setAttribute('aria-labelledby',tab.id);
  if(motion)animate(panel,[{opacity:.2,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:220});
  return true;
}
// Both demo and controlled tabs use the same input handling. Only the demo
// root installs demonstration actions; a product panel remains caller-owned.
function tabClick(root,event,onlyGroup){
  const tab=event.target.closest('[data-tab]'),group=tab?.closest('[data-tab-demo]');
  if(!tab||!group||(onlyGroup&&group!==onlyGroup)||!root.contains(group)||tab.disabled||tab.getAttribute('aria-disabled')==='true')return;
  const owner=controlledTabs.get(group);
  if(owner){if(owner.root===root)owner.request(tab);}
  else applyTabSelection(group,tab,{demo:true});
}
function tabKey(root,event,onlyGroup){
  if(!event.target.matches('[data-tab]'))return;
  const group=event.target.closest('[data-tab-demo]'),owner=controlledTabs.get(group);
  if(!group||(onlyGroup&&group!==onlyGroup)||!root.contains(group)||(owner&&owner.root!==root))return;
  const list=event.target.closest('[role=tablist]'),vertical=list?.getAttribute('aria-orientation')==='vertical';
  const keys=vertical?['ArrowUp','ArrowDown','Home','End']:['ArrowLeft','ArrowRight','Home','End'];
  if(!list||!keys.includes(event.key))return;
  const tabs=[...list.querySelectorAll('[role=tab]')].filter(t=>!t.disabled&&t.getAttribute('aria-disabled')!=='true');
  if(!tabs.length)return;
  event.preventDefault();const i=tabs.indexOf(event.target),n=event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+(['ArrowLeft','ArrowUp'].includes(event.key)?tabs.length-1:1))%tabs.length;
  tabs[n].click();tabs[n].focus();
}
function wireTabGeometry(root,group){
  const refresh=()=>{const t=group.querySelector('[aria-selected=true]');if(t&&group.isConnected)tabMotion(group,t,true)};
  queueFrame(root,refresh);
  if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(refresh);ro.observe(group.querySelector('.u-tabs'));group.querySelectorAll('[role=tab]').forEach(t=>ro.observe(t));onDispose(root,()=>ro.disconnect());}
}
function listen(root,type,handler,options={}) {
  return listenOn(root,root,type,handler,options);
}
function listenOn(root,target,type,handler,options={}) {
  const life=lifetimes.get(root), opts=typeof options==='boolean'?{capture:options}:{...options};
  if(life)opts.signal=life.abort.signal;
  target.addEventListener(type,handler,opts);
}
function onDispose(root,callback) {
  lifetimes.get(root)?.disposers.add(callback);return callback;
}
function later(root,callback,ms) {
  const life=lifetimes.get(root);
  const id=setTimeout(()=>{life?.timers.delete(id);if(root.isConnected&&(!life||life.active))callback()},ms);
  life?.timers.add(id);return id;
}
function queueFrame(root,callback) {
  const life=lifetimes.get(root);
  const id=requestAnimationFrame(time=>{life?.frames.delete(id);if(root.isConnected&&(!life||life.active))callback(time)});
  life?.frames.add(id);return id;
}
function captureMotion(root) {
  if(!window.PDSMotionClock||!root.isConnected||reduced(root))return;
  const groups=new Map(),result=[];
  for(const animation of root.getAnimations({subtree:true})){
    if(capturedAnimations.has(animation)||animation.playState==='idle'||animation.playState==='finished')continue;
    const raw=animation.effect?.target;
    const target=raw?.nodeType===1?raw:raw?.element?.nodeType===1?raw.element:root;
    if(!groups.has(target))groups.set(target,[]);
    groups.get(target).push(animation);capturedAnimations.add(animation);
  }
  for(const [target,animations] of groups){
    const handle=PDSMotionClock.trackAnimations(animations,{element:target});
    animations.forEach(a=>a.pdsHandle=handle);
    if(target.closest?.('.paused'))handle.pause();
    handle.finished.then(()=>animations.forEach(a=>capturedAnimations.delete(a)));
    result.push(handle);
  }
  return result;
}
function resetScopeMotion(root) {
  const animations=root.getAnimations({subtree:true});
  window.PDSMotionClock?.cleanup(root);
  root._pdsPreviewHandle?.cancel();root._pdsPreviewHandle=null;
  root._pdsMotionHandle?.cancel();root._pdsMotionHandle=null;
  for(const animation of animations){
    capturedAnimations.delete(animation);animation.finished.catch(()=>{});animation.cancel();
  }
}
function dispose(root) {
  const life=lifetimes.get(root); if(!life)return;
  life.active=false;life.abort.abort();life.timers.forEach(clearTimeout);life.frames.forEach(cancelAnimationFrame);
  resetScopeMotion(root);
  for(const cleanup of life.disposers)cleanup();
  life.disposers.clear();life.urls.forEach(url=>URL.revokeObjectURL(url));life.urls.clear();
  document.querySelectorAll('.pds-picker').forEach(d=>{if(d._pdsOwner&&composedElements(d._pdsOwner).includes(root)){if(d._pdsClose)d._pdsClose(false);else{if(d.open)d.close();d.remove()}}});
  if(root.rec){root.rec.onstop=null;root.rec.ondataavailable=null;if(root.rec.state!=='inactive')root.rec.stop();root.rec.stream?.getTracks().forEach(t=>t.stop());root.rec=null;}
  if(root.recURL){URL.revokeObjectURL(root.recURL);root.recURL=null;}
  root.querySelectorAll('audio,video').forEach(m=>m.pause());
  root.querySelectorAll('pds-media-sequence').forEach(x=>x.dispose?.());
  for(const node of root.querySelectorAll('*'))for(const property of ['onclick','oninput','onchange','onpointerdown','onpointerup','onpointerleave','onpointercancel','onkeydown','onkeyup','ondragover','ondragleave','ondrop','onscroll'])if(node[property])node[property]=null;
  activeRoots.delete(root);lifetimes.delete(root);
  if(!activeRoots.size){detachObserver?.disconnect();detachObserver=null;}
}
function registerRoot(root) {
  if(lifetimes.has(root))return false;
  lifetimes.set(root,{active:true,bound:false,abort:new AbortController(),timers:new Set(),frames:new Set(),urls:new Set(),disposers:new Set()});activeRoots.add(root);
  if(!detachObserver&&typeof MutationObserver==='function'){
    detachObserver=new MutationObserver(()=>{for(const r of activeRoots)if(!r.isConnected)dispose(r)});
    detachObserver.observe(document.documentElement,{childList:true,subtree:true});
  }
  return true;
}

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico=(d)=>`<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const diamond=`<svg viewBox="0 0 20 20" class="ui-icon" aria-hidden="true"><path d="M10 1 19 10 10 19 1 10Z" fill="#BC3338"/><path d="M10 4 16 10 10 16 4 10Z" fill="#F2BD46"/><path d="M10 7 13 10 10 13 7 10Z" fill="#3C59BE"/></svg>`;
const check=ico('M4 12l5 5L20 6'),plus=ico('M12 4v16M4 12h16'),search=ico('M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14 M15 15l6 6');
const buttonMarkup=(content,cls='',attrs='')=>`<button type="button" class="u-btn ${cls}" ${attrs}>${content}</button>`;
const btn=(label,cls='',action='feedback')=>buttonMarkup(label,cls,`data-act="${action}"`);
const tabs=(names=['文化','祭儀','歌謠'],variant='underline')=>`<div class="tab-demo ${variant}" data-tab-demo><div role="tablist" class="u-tabs">${names.map((n,i)=>`<button role="tab" type="button" aria-selected="${i===0}" tabindex="${i===0?0:-1}" data-tab="${i}">${variant==='icon'?ico(['M3 11 12 3l9 8v10H3Z','M4 5h16v14H4Z M10 9l5 3-5 3Z','M5 5h5v5H5z M14 5h5v5h-5z M5 14h5v5H5z M14 14h5v5h-5z'][i%3]):''}${esc(n)}</button>`).join('')}</div><div class="u-tabpanel" role="tabpanel">${esc(names[0])} · 內容預覽</div></div>`;
const rows=(names=['文化資料 A','文化資料 B','文化資料 C'])=>`<div class="u-rows">${names.map((n,i)=>`<div class="u-row"><span class="mini-avatar">${diamond}</span><span>${esc(n)}<small>示範資料 ${i+1}</small></span>${btn('查看','ghost')}</div>`).join('')}</div>`;
const chart=(kind='bars')=>kind==='line'?`<svg class="u-chart" viewBox="0 0 240 80" role="img" aria-label="合成資料走勢"><path d="M10 70H230 M10 40H230 M10 10H230" stroke="var(--line)" fill="none"/><path class="trace" pathLength="1" d="M10 62 45 48 80 56 116 30 150 39 185 20 230 12" fill="none" stroke="#3C59BE" stroke-width="3" stroke-linejoin="round"/></svg>`:kind==='ring'?`<div class="u-ring" style="--p:68%"><span>68%</span></div>`:`<div class="u-bars">${[36,66,49,82,60,94,73].map((h,i)=>`<span style="--h:${h}%;--delay:${i*45}ms" title="示範值 ${h}"></span>`).join('')}</div>`;
const edgeCorner=(side)=>`<svg class="pds-corner pds-corner-${side}" viewBox="0 0 84 72" aria-hidden="true" focusable="false"><g class="pds-corner-body" transform="translate(-49 -48)"><path d="M50 52H131V59H57V119H50Z" fill="var(--pds-lo)"/><path d="M50 49H131V56H57V116H50Z" fill="var(--red)"/><path d="M57 56H113V65H91V81H74V99H65V65H57Z" fill="var(--pds-thread-dark)"/><path d="M53 52H127 M53 56V112" stroke="var(--pds-thread-light)" stroke-width="1.6" stroke-dasharray="2 3" fill="none"/><polygon points="72,61 81,70 72,79 63,70" fill="var(--pds-thread-light)"/><polygon points="72,64 78,70 72,76 66,70" fill="var(--red)"/><polygon points="72,67 75,70 72,73 69,70" fill="#F2BD46"/></g></svg>`;
const avatarTrim=()=>`<svg class="pds-avatar-trim" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="52" r="43" fill="none" stroke="var(--pds-lo)" stroke-width="10"/><circle class="pds-avatar-ring" cx="50" cy="49" r="43" fill="none" stroke="var(--red)" stroke-width="9"/><circle cx="50" cy="49" r="44" fill="none" stroke="var(--pds-thread-light)" stroke-width="1.5" stroke-dasharray="2 4"/>${Array.from({length:8},(_,i)=>{let a=i*Math.PI/4,x=50+43*Math.cos(a),y=49+43*Math.sin(a);return `<g class="pds-avatar-bead" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><path d="M0 -6 6 0 0 6 -6 0Z" fill="var(--pds-thread-dark)"/><path d="M0 -4 4 0 0 4 -4 0Z" fill="var(--pds-thread-light)"/><path d="M0 -2 2 0 0 2 -2 0Z" fill="${i%2?'#F2BD46':'#3C59BE'}"/></g>`}).join('')}</svg>`;
const avatar=(label,cls='mini-avatar')=>`<span class="${cls} pds-framed-avatar"><span class="pds-avatar-face">${label}</span>${avatarTrim()}</span>`;
const cardFrame=(style,media,copy,tag='div')=>`<${tag} class="u-content-card pds-cultural-card ${style}"><div class="thumb">${edgeCorner('tl')}${media}</div><div class="copy">${copy}${edgeCorner('br')}</div></${tag}>`;
const tile=(title='文化探索',sub='文化內容 · 示範',style='')=>cardFrame(style,`<span class="motif">${diamond}</span><span class="thumb-caption">PINUYUMAYAN</span>`,`<strong>${title}</strong><small>${sub}</small>${btn('探索內容','ghost')}`);
const label=(t,c)=>`<label class="u-field"><span>${t}</span>${c}</label>`;
const input=(type='text',placeholder='輸入文字')=>`<input class="u-input" type="${type}" placeholder="${placeholder}">`;
const select=(opts=['全部','文化','族語'])=>`<select class="u-input">${opts.map(n=>`<option>${n}</option>`).join('')}</select>`;
const toggle=(t='接收通知',on=true)=>`<label class="u-switch"><input type="checkbox" ${on?'checked':''}><i></i><span>${t}</span></label>`;
const progress=(v=64)=>`<div class="u-progress"><i style="--p:${v}%"></i></div><small class="u-muted">${v}% · 示範進度</small>`;
const stage=(msg='尚未操作')=>`<div class="demo-status" role="status">${msg}</div>`;
const items=[];
function add(cat,id,name,term,description,render,motion='weave'){items.push({cat,id,name,term,description,render,motion})}
const A='按鈕與選擇';
add(A,'button-primary','主按鈕','Primary button','預設乾淨底色；按下顯示底緣斜紋色、放開消失，目前頁面維持斜紋。文字區無裝飾。',()=>btn('開始探索','primary'));
add(A,'button-secondary','次按鈕','Secondary button','使用次級容器色與按壓回饋。',()=>btn('查看典藏','secondary'));
add(A,'button-outline','外框按鈕','Outline button','外框筆線描繪，滑過時文化紅填入。',()=>btn('查看更多','outline'));
add(A,'button-text','文字按鈕','Text button','底線沿按鈕下緣展開，文字區保持清楚。',()=>btn('了解更多 →','ghost'));
add(A,'button-icon','圖示按鈕','Icon button','圖示單獨操作，提供可讀標籤。',()=>buttonMarkup(search,'square','aria-label="搜尋" data-act="feedback"'));
add(A,'button-fab','浮動按鈕','Floating action button','操作選單逐項展開，支援收合。',()=>`<details class="fab-demo"><summary aria-label="新增操作">${plus}</summary>${btn('新增內容','primary')}${btn('上傳檔案','secondary')}</details>`,'fan');
add(A,'button-hold','長按確認','Hold to confirm','連續長按達 900 毫秒才完成，提前放開歸零。',()=>`<button class="u-btn primary hold" data-hold>長按確認<span></span></button>${stage()}`,'fill');
add(A,'button-loading','載入按鈕','Loading button','送出後顯示載入指示，鎖定按鈕，完成後勾記。',()=>btn('儲存變更','primary','loading')+stage(),'pulse');
add(A,'button-split','分割按鈕','Split button','主要動作與其他選項分開。',()=>`<div class="u-inline">${btn('發布','primary')}<details><summary class="u-btn secondary">▾</summary>${btn('另存草稿','ghost')}${btn('排程發布','ghost')}</details></div>`);
add(A,'button-danger','危險操作按鈕','Destructive button','確認前不執行刪除，使用警示色與清楚標籤。',()=>btn('刪除示範項目','danger','dialog')+`<dialog><h3>刪除示範項目？</h3><p>這是本機示範，不會刪除正式資料。</p>${btn('取消','secondary','close-dialog')}${btn('確認刪除','danger','confirm-dialog')}</dialog>`,'shake');
add(A,'segmented','分段切換','Segmented control','選取底板滑動；切換內容不改變容器高度。',()=>tabs(['列表','網格','地圖'],'segmented'),'slide');
add(A,'select','下拉選擇','Select','PDS 自訂選擇面板，選項與功能箭頭選取狀態。',()=>label('分類',select()));
add(A,'multi-select','多選選單','Multi-select','選項獨立勾選，可清除選取。',()=>`<details><summary class="u-btn outline">選擇分類</summary><div class="u-stack">${['文化','祭儀','歌謠'].map(n=>`<label><input type="checkbox"> ${n}</label>`).join('')}${btn('清除','ghost','clear')}</div></details>`);
add(A,'radio','單選按鈕','Radio group','同群組只能選一個。',()=>['全部','公開','已收藏'].map((n,i)=>`<label><input type="radio" name="visibility" ${!i?'checked':''}> ${n}</label>`).join(' '));
add(A,'checkbox','核取方塊','Checkbox','勾選時使用描線與紋樣填色。',()=>`<label><input type="checkbox" checked> 顯示公開內容</label>`);
add(A,'switch','開關','Switch','滑塊使用彈性形變，狀態可辨識。',()=>toggle());
const B='頁籤與導覽';
for(const [id,n,v] of [['tabs-underline','底線式 Tabs','underline'],['tabs-pill','膠囊式 Tabs','pill'],['tabs-card','卡片式 Tabs','cardtabs'],['tabs-icon','圖示式 Tabs','icon'],['tabs-scroll','橫向捲動 Tabs','scrolltabs'],['tabs-vertical','垂直 Tabs','vertical']])add(B,id,n,'Tabs / '+v,'目前頁籤底緣斜紋持續顯色，其他頁籤不顯紋；鍵盤切換與面板連續轉場。',()=>tabs(v==='scrolltabs'?['全部','文化','歷史','祭儀','歌謠','工藝','部落']:['文化','祭儀','歌謠'],v),'slide');
add(B,'navbar','網站導覽列','Navbar','品牌標誌與主要分類入口，僅目前頁面底緣保留斜紋。',()=>`<div class="u-nav">${diamond}<strong>卑南族</strong><nav class="u-inline" aria-label="示範頁面">${['文化','地圖','搜尋'].map((name,i)=>`<button type="button" class="u-btn ghost" data-act="nav-page" aria-current="${i===0?'page':'false'}">${name}</button>`).join('')}</nav></div>${stage('目前：文化（本機示範）')}`);
add(B,'sidebar','可收合側欄','Sidebar','側欄分組、收合後保留圖示。',()=>`<div class="layout-demo"><aside><button class="u-btn ghost" data-act="collapse-side" aria-label="收合側欄">☰</button><span>內容</span><span>設定</span></aside><div><strong>內容區域</strong><p>側欄可收合</p></div></div>`,'slide');
add(B,'mega-menu','大型選單','Mega menu','多欄分類選單由上方展開。',()=>`<details><summary class="u-btn primary">文化探索 ▾</summary><div class="u-menu-grid">${['歷史','祭儀','歌謠','工藝','部落','族語'].map(n=>btn(n,'ghost')).join('')}</div></details>`,'fan');
add(B,'bottom-nav','底部導覽','Bottom navigation','行動端固定導覽，選取圖示回饋。',()=>tabs(['首頁','地圖','族語','會員'],'icon'),'pop');
add(B,'breadcrumb','麵包屑','Breadcrumb','各層可返回，最後一層為目前頁面。',()=>`<nav aria-label="麵包屑">${btn('首頁','ghost')} › ${btn('文化','ghost')} › <strong>內容</strong></nav>`);
add(B,'toc','頁內目錄','Table of contents','定位至指定章節。',()=>`<div class="u-inline">${['簡介','資料','來源'].map((n,i)=>`<button class="u-btn ghost" data-act="toc" data-value="${n}">${i+1}. ${n}</button>`).join('')}</div>${stage('目前：簡介')}`);
add(B,'pagination','分頁','Pagination','切換頁碼更新內容摘要。',()=>tabs(['1','2','3','4'],'segmented'));
add(B,'stepper','步驟條','Stepper','步驟完成後連線依序填色。',()=>`<div class="steps"><b class="done">1</b><i></i><b>2</b><i></i><b>3</b></div>${btn('下一步','primary','step')}${stage('第 1 步，共 3 步')}`,'fill');
add(B,'language-switch','語言切換','Language switcher','自訂語言選單；僅切換選取值，不宣稱全站翻譯，卑南語字串待授權。',()=>label('介面語言',select(['繁體中文','English','卑南語（待授權字串）'])));
const C='表單與輸入';
add(C,'input-text','文字輸入','Text input','輸入聚焦顯示清楚焦點。',()=>label('標題',input()));
add(C,'search-box','搜尋框','Search field','搜尋內容並顯示符合的清單。',()=>`<div class="u-inline">${search}<input class="u-input" data-search-local placeholder="搜尋文化或族語"></div><div class="local-results">${['文化探索','族語學習','影音典藏'].map(n=>`<p>${n}</p>`).join('')}</div>`);
add(C,'autocomplete','自動完成','Autocomplete','使用輸入建議，保留鍵盤操作。',()=>`<input class="u-input" list="culture-options" placeholder="輸入分類"><datalist id="culture-options"><option value="文化探索"><option value="族語學習"><option value="部落地圖"></datalist>`);
add(C,'password-input','密碼輸入','Password input','在欄位內切換顯示密碼。',()=>`<div class="u-inline">${input('password','輸入測試密碼')}${btn('顯示','ghost','password')}</div>`);
add(C,'otp-input','OTP 驗證碼','OTP input','六格輸入，自動前進並支援貼上。',()=>`<div class="otp">${Array.from({length:6},()=>'<input aria-label="驗證碼數字" inputmode="numeric" maxlength="1" pattern="[0-9]">').join('')}</div>${stage('示範，不會送出驗證')}`);
add(C,'number-input','數字加減','Number stepper','數值上下調整，限制範圍。',()=>`<div class="u-inline">${btn('−','secondary','minus')}<input class="u-input number" type="number" min="1" max="20" value="1">${btn('+','primary','plus')}</div>`);
add(C,'tag-input','標籤輸入','Tag input','輸入後加入標籤，點擊移除。',()=>`<div class="tags"></div><div class="u-inline"><input class="u-input" placeholder="輸入標籤">${btn('加入','primary','tag')}</div>`);
add(C,'textarea','多行輸入','Textarea','即時計算字數，清楚提示上限。',()=>`<textarea class="u-input" maxlength="120" data-count placeholder="輸入回饋"></textarea><small class="u-muted">0 / 120</small>`);
add(C,'date','日期選擇','Date picker','使用 PDS 自訂月曆、年月切換、今天、清除、取消與確認。',()=>label('活動日期',input('date','')));
add(C,'time','時間選擇','Time picker','使用 PDS 自訂 24 小時時分選擇面板，不呼叫裝置原生選單。',()=>label('開始時間',input('time','')));
add(C,'datetime','日期與時間選擇','Date time picker','PDS 自訂日期與時間雙頁籤，選擇後確認或取消。',()=>label('日期與時間',input('datetime-local','')));
add(C,'date-range','日期區間','Date range picker','兩個 PDS 自訂日期面板，確認後驗證起訖順序。',()=>`<div class="u-stack">${label('起日',input('date',''))}${label('迄日',input('date',''))}${btn('套用區間','primary','date-range')}${stage()}</div>`);
add(C,'file-upload','檔案上傳','File upload / dropzone','支援拖放與選擇，顯示本機檔名及大小。',()=>`<label class="dropzone">${plus}<strong>選擇或拖入檔案</strong><input type="file" data-file multiple></label>${stage('未選擇檔案')}`,'rise');
add(C,'range','滑桿','Range slider','拖曳即時更新數值。',()=>`<input type="range" min="0" max="100" value="45" data-range><strong class="range-value">45%</strong>`);
add(C,'multistep','多步驟表單','Multi-step form','逐步填寫，前一步資料保留。',()=>`<form data-wizard><div class="steps"><b class="done">1</b><i></i><b>2</b><i></i><b>3</b></div><section data-page="0">${label('名稱',input())}</section><section data-page="1" hidden>${label('電子信箱',input('email','name@example.com'))}</section><section data-page="2" hidden><p>確認示範資料</p></section>${btn('上一步','secondary','wizard-back')}${btn('下一步','primary','wizard-next')}</form>`);
add(C,'validation','欄位驗證','Inline validation','不使用假成功，直接檢查電子信箱格式。',()=>`<form data-validate>${label('電子信箱','<input class="u-input" type="email" required placeholder="name@example.com">')}<button class="u-btn primary" type="submit">驗證格式</button>${stage()}</form>`);
const D='卡片與內容';
for(const [id,n,s] of [['card-image','圖文卡片',''],['card-horizontal','橫向卡片','horizontal'],['card-feature','精選卡片','feature'],['card-person','人物資料卡','person'],['card-media','媒體卡片','media-tile'],['card-event','活動卡片','event-tile']])add(D,id,n,'Content card','對角刺繡框只佔縮圖及內容保留角落；滑過／鍵盤聚焦浮起，細節依序展伸。',()=>tile(n,'示範內容 · 非真實資料',s),'lift');
add(D,'accordion','手風琴','Accordion','使用原生可鍵盤展開的內容區。',()=>['資料摘要','相關來源','延伸閱讀'].map(n=>`<details class="u-detail"><summary>${n}</summary><p>此處為示範內容。</p></details>`).join(''),'unfold');
add(D,'carousel','輪播','Carousel','上一張／下一張切換，避免自動搶焦點。',()=>`<div data-carousel>${tile('文化探索','第 1 張 / 3')}<div class="u-inline">${btn('←','secondary','car-prev')}${btn('→','secondary','car-next')}</div></div>`,'slide');
add(D,'lightbox','燈箱','Lightbox','點擊縮圖開啟可關閉的預覽。',()=>`${btn('展開圖像','outline','dialog')}<dialog><h3>圖像預覽</h3><div class="large-motif">${diamond}</div>${btn('關閉','primary','close-dialog')}</dialog>`,'zoom');
add(D,'timeline','時間軸','Timeline','節點與內容依序展開。',()=>`<div class="u-timeline">${['資料建立','文化審查','公開發布'].map((n,i)=>`<div><b>${i+1}</b><span>${n}<small>示意步驟</small></span></div>`).join('')}</div>`,'stagger');
add(D,'bento','便當格','Bento grid','多尺寸格子組合，響應式排列。',()=>`<div class="u-bento"><span>文化</span><span>族語</span><span>影音</span><span>部落</span></div>`,'split');
add(D,'masonry','瀑布流','Masonry','不同高度的圖文格，依可用空間排列。',()=>`<div class="u-masonry">${['文化','歌謠','族語','典藏','活動','資料'].map((n,i)=>`<span style="height:${34+i%3*20}px">${n}</span>`).join('')}</div>`,'stagger');
add(D,'quote','引用區塊','Blockquote','文化紅邊線與來源欄位。',()=>`<blockquote>示範引文：資料應保留來源與脈絡。<footer>來源：待填入核實來源</footer></blockquote>`);
const E='資料呈現與回饋';
add(E,'table','資料表格','Data table','排序、列選取與批次操作。',()=>`<table class="u-table"><thead><tr><th>選取</th><th>名稱</th><th>${btn('數值 ↕','ghost','sort')}</th></tr></thead><tbody>${[36,82,54].map((v,i)=>`<tr><td><input type="checkbox" aria-label="選取第${i+1}列"></td><td>資料 ${i+1}</td><td>${v}</td></tr>`).join('')}</tbody></table>${btn('批次選取','secondary','select-all')}`);
add(E,'chip','篩選標籤','Filter chip','複選狀態以填色及勾記呈現。',()=>`<div class="u-inline chips">${['文化','族語','影音'].map(n=>`<button class="u-chip" aria-pressed="false" data-act="chip">${n}</button>`).join('')}</div>`);
add(E,'badge','狀態徽章','Status badge','狀態文字與語意色並存。',()=>`<div class="u-inline"><span class="u-badge good">已發布</span><span class="u-badge warn">待審核</span><span class="u-badge bad">失敗</span></div>`);
add(E,'avatar-group','頭像群組','Avatar group','立體向量頭像外圈保留中央辨識區，細節依序隆起；使用抽象姓名示意。',()=>`<div class="avatars">${['甲','乙','丙','+2'].map(n=>avatar(n,'avatar-member')).join('')}</div>`,'merge');
add(E,'tree','樹狀清單','Tree view','分類階層支援收合。',()=>`<details open><summary>文化資料</summary><details class="indent"><summary>歷史</summary><p>資料一</p></details><details class="indent"><summary>歌謠</summary><p>資料二</p></details></details>`);
add(E,'kpi','數字卡','KPI card','指標與趨勢使用清楚標示的合成資料。',()=>`<div class="kpi"><small>示範資料量</small><strong>1,280</strong>${chart('line')}</div>`,'trace');
add(E,'bar-chart','長條圖','Bar chart','合成資料柱形圖，依序成長。',()=>chart(),'stagger');
add(E,'line-chart','折線圖','Line chart','依序描線呈現合成趨勢。',()=>chart('line'),'trace');
add(E,'ring-chart','環形圖','Donut chart','以數字表示合成比例。',()=>chart('ring'),'spin');
add(E,'progress','織紋進度條','Progress bar','進度取自輸入，紋帶連續填入。',()=>`<input type="range" value="64" min="0" max="100" data-progress>${progress(64)}`,'fill');
add(E,'progress-ring','圓環進度','Progress ring','依照輸入值更新百分比及圓環。',()=>`<input type="range" value="68" data-ring>${chart('ring')}`,'spin');
add(E,'skeleton','骨架畫面','Skeleton screen','保留內容尺寸；織線輕掃，載入後換內容。',()=>`<div class="skeleton"><i></i><i></i><i></i></div>${btn('模擬載入完成','secondary','skeleton')}`,'shimmer');
add(E,'spinner','菱紋載入環','Diamond loader','可暫停的循環載入指示。',()=>`<div class="loader" aria-label="載入示範">${diamond}</div>${btn('停止／繼續','secondary','pause-loader')}`,'spin');
add(E,'toast','提示訊息','Toast','短暫非阻塞通知，提供清楚文字。',()=>btn('觸發提示','primary','toast')+stage(),'rise');
add(E,'snackbar','復原提示','Snackbar undo','移除示範資料後可復原。',()=>`<div class="undo-row">示範收藏資料 ${btn('移除','ghost','undo-remove')}</div><div class="undo-message" hidden>已移除 ${btn('復原','ghost','undo')}</div>`,'slide');
add(E,'alert','警示區塊','Alert','圖示、文字與關閉操作。',()=>`<div class="u-alert"><span>示範：資料需重新載入</span>${btn('關閉','ghost','dismiss')}</div>`,'shake');
add(E,'banner','公告橫幅','Announcement banner','維護公告使用文化色條與可關閉控制。',()=>`<div class="u-banner">${diamond}<span>平台公告示範</span>${btn('關閉','ghost','dismiss')}</div>`,'slide');
add(E,'empty-state','空狀態','Empty state','顯示原因與下一步。',()=>`<div class="state-demo">${diamond}<strong>還沒有收藏</strong><small>可前往文化探索加入收藏</small>${btn('探索','primary')}</div>`,'pop');
add(E,'error-state','錯誤狀態','Error state','說明錯誤並提供重試。',()=>`<div class="state-demo"><strong>內容未載入</strong><small>這是本機錯誤狀態示範</small>${btn('再試一次','primary','loading')}${stage()}</div>`,'shake');
const F='浮層與系統控制';
for(const [id,n,v] of [['modal','置中對話框','modal'],['drawer','側邊抽屜','drawer'],['bottom-sheet','底部面板','sheet']])add(F,id,n,v,'浮層進場與退出具連續動效，鍵盤 Esc 可關閉。',()=>`${btn('開啟'+n,'primary','dialog')}<dialog class="${v}"><h3>${n}</h3><p>內容與操作保留在同一個浮層。</p>${btn('關閉','secondary','close-dialog')}</dialog>`,'unfold');
add(F,'popover','氣泡選單','Popover','點擊展開選項，再次點擊關閉。',()=>`<details class="popover-demo"><summary class="u-btn secondary">更多選項 ▾</summary><div class="u-stack">${btn('複製','ghost')}${btn('分享','ghost')}</div></details>`,'pop');
add(F,'tooltip','工具提示','Tooltip','滑過或鍵盤聚焦顯示補充文字。',()=>`<div class="tooltip-demo"><button class="u-btn outline" aria-describedby="tip">資訊</button><span id="tip" role="tooltip">檢視資料來源</span></div>`,'rise');
add(F,'context-menu','右鍵選單','Context menu','右鍵或按鈕均可開啟操作清單。',()=>`<div class="context-target" data-context>右鍵操作區 ${btn('更多','ghost','context')}<div class="context-list" hidden>${btn('複製','ghost')}${btn('關閉','ghost','context')}</div></div>`);
add(F,'theme-toggle','深淺色切換','Theme switch','切換元件示範局部深淺色。',()=>`<div class="theme-demo"><span>目前顯示模式</span>${btn('切換模式','outline','theme')}</div>`);
add(F,'font-scale','字級調整','Font size control','可調整閱讀字級而不截斷內容。',()=>`<input type="range" min="12" max="26" value="16" data-font><p class="font-demo">卑南族文化綜合平台</p>`);
add(F,'reduced-motion','降低動態','Reduced motion','關閉非必要動畫，保留操作狀態。',()=>`<label class="u-switch"><input type="checkbox" data-reduce><i></i><span>降低動態</span></label><div class="loader">${diamond}</div>`);
add(F,'command-palette','指令搜尋面板','Command palette','以搜尋快速查找本機示範功能。',()=>`${btn('開啟指令面板','outline','dialog')}<dialog><input class="u-input" data-search-local placeholder="搜尋功能"><div class="local-results"><p>文化探索</p><p>系統設定</p><p>影音典藏</p></div>${btn('關閉','secondary','close-dialog')}</dialog>`);
// Platform-specific UI samples. Shared UI primitives; each template has a separate explicit purpose and data/interaction.
const P='平台業務元件';
const domain=(id,name,term,desc,fn,m='weave')=>add(P,id,name,term,desc,fn,m);
domain('hero','首頁主視覺','Hero section','文化標題、策展摘要與主要入口。',()=>`<div class="hero-demo"><small>PINUYUMAYAN.TW</small><h2>探索卑南族文化</h2>${btn('開始探索','primary')}</div>`,'wipe');
domain('curation','文化策展卡','Curation','專題內容分組、明確來源及延伸閱讀。',()=>tile('文化專題','示範策展 · 待核實來源','feature'));
domain('calendar-entry','日曆入口','Calendar entry','選取日期連動活動摘要。',()=>`<div class="calendar-mini">${Array.from({length:21},(_,i)=>`<button data-act="calendar" aria-pressed="false">${i+1}</button>`).join('')}</div>${stage('尚未選取日期')}`,'stagger');
domain('partner-carousel','友站輪播','Partner carousel','切換示範連結卡，不虛構正式合作對象。',()=>`<div data-carousel>${tile('友站入口 A','示範連結，尚未接入')}<div>${btn('上一張','secondary','car-prev')}${btn('下一張','secondary','car-next')}</div></div>`,'slide');
domain('announcement','排程公告','Scheduled banner','顯示開始及結束時間；時間為示範。',()=>`<div class="u-banner">公告預覽</div>${label('起始',input('datetime-local',''))}${label('結束',input('datetime-local',''))}`);
domain('citation','文化資料來源','Source citation','明確標記資料來源與驗收狀態。',()=>`<div class="source-box"><strong>來源紀錄</strong><small>原始來源：待填入</small><span class="u-badge warn">尚未驗收</span>${btn('查看來源欄位','ghost','feedback')}</div>`);
domain('culture-compare','文化比較','Culture comparison','比較兩個資料來源，不自動合併部落差異。',()=>`<div class="u-grid2"><div>${label('來源 A',select(['待選擇','示範 A']))}</div><div>${label('來源 B',select(['待選擇','示範 B']))}</div></div>${stage('選擇兩個來源後進行比較')}`);
domain('map-marker','部落地圖標記','Map marker','立體圖釘落地回彈、定位波紋、點位摘要；地圖為非地理示意。',()=>`<div data-pds-business="map-marker"></div>`,'map-pin-land');
domain('map-cluster','地圖聚合','Map cluster','聚合數量、展開與收合示範；正式聚合由地圖引擎提供。',()=>`<div data-pds-business="map-cluster"></div>`,'map-cluster-spread');
domain('map-toolbar','地圖工具列','Map tools','示意縮放、圖層切換與定位；正式控制以事件接至既有地圖。',()=>`<div data-pds-business="map-toolbar"></div>`,'map-zoom');
domain('tribe-select','部落選擇器','Community selector','搜尋部落資料；正式清單須由平台資料提供。',()=>label('選擇部落',select(['全部公開部落','示範部落 A','示範部落 B'])));
domain('map-sheet','地圖底部面板','Map bottom sheet','選取點位後展開或收合摘要，支援觸控與鍵盤；正式資料由應用層提供。',()=>`<div data-pds-business="map-sheet"></div>`,'map-sheet');
domain('album','專輯卡','Album card','同一播放核心的專輯曲目選取、連播及循環；資料為本機測試媒體。',()=>`<pds-media-sequence layout="album" demo></pds-media-sequence>`);
domain('track-list','曲目清單','Track list','選取曲目後可直接點音紋播放，真實媒體事件驅動目前狀態。',()=>`<pds-media-sequence layout="tracks" demo></pds-media-sequence>`);
domain('mini-player','跨頁迷你播放器','Mini player','展開收合保持同一媒體節點；正式跨頁持久化由應用層掛載。',()=>`<pds-media-sequence layout="mini" demo></pds-media-sequence>`);
domain('queue','播放佇列','Playback queue','調整實際連播順序；目前曲目與播放位置維持不變。',()=>`<pds-media-sequence layout="queue" demo></pds-media-sequence>`);
domain('chapter-select','章節選擇器','Chapter selector','選取合成章節跳轉真實影片時間，播放事件同步高亮目前章節。',()=>`<pds-media-sequence layout="chapters" demo></pds-media-sequence>`);
domain('word-card','族語詞彙卡','Vocabulary card','保留待核實族語欄位；播放器僅使用測試媒體。',()=>`<div class="word-card"><small>詞彙欄位</small><strong>待匯入核實族語</strong><span>中文釋義 · 待填入</span><pds-media-sequence layout="word" demo></pds-media-sequence></div>`);
domain('dialect-compare','四方言對照','Dialect comparison','不同方言資料獨立呈現，不假造翻譯。',()=>`<div class="u-grid2">${['方言 1','方言 2','方言 3','方言 4'].map(n=>`<div class="source-box"><strong>${n}</strong><small>待接入核實語料</small></div>`).join('')}</div>`);
domain('sentence-player','逐句播放器','Sentence player','逐筆選取後於對應句子下顯示共用音紋播放器；支援連播及循環。',()=>`<pds-media-sequence layout="sentence" demo></pds-media-sequence>`);
domain('recording','跟讀錄音器','Local recording','明確請求麥克風權限；錄音只留本機。',()=>`<div class="u-stack"><div class="record-orb">${diamond}</div><div class="u-inline">${btn('開始錄音','primary','record')}${btn('停止','secondary','record-stop')}</div><audio class="record-audio" controls hidden></audio>${stage('未錄音')}</div>`,'pulse');
domain('flash-card','記憶卡','Flashcard','點擊翻面；使用非族語的測試文字。',()=>`<button class="flashcard" data-act="flip" aria-pressed="false"><span>示範詞彙</span><small>點擊翻面</small></button>`,'flip');
domain('quiz','聽力測驗','Quiz','選擇示範答案並立即回饋，非族語評分。',()=>`<div class="u-stack"><strong>示範題：選擇「文化」</strong>${['文化','地圖','影音'].map(n=>`<button class="u-btn outline" data-act="quiz" data-value="${n}">${n}</button>`).join('')}${stage()}</div>`);
domain('spelling','拼寫練習','Spelling practice','示範拼寫驗證；正式詞彙需從語料庫取得。',()=>`<div>測試字串：PDS</div><input class="u-input" placeholder="輸入測試字串">${btn('檢查','primary','spelling')}${stage()}`);
domain('match','配對練習','Matching exercise','選擇分類與對應標籤的示範。',()=>`<div class="u-grid2">${label('左側',select(['文化','影音','地圖']))}${label('右側',select(['文化','地圖','影音']))}</div>${btn('核對','primary','match')}${stage()}`);
domain('event-calendar','活動月曆','Event calendar','日期選取連動活動清單。',()=>`<div class="calendar-mini">${Array.from({length:31},(_,i)=>`<button data-act="calendar" aria-pressed="false">${i+1}</button>`).join('')}</div>${stage('示範月份，沒有真實活動')}`,'stagger');
domain('registration','報名表單','Event registration','本機填寫與欄位驗證，不送出報名。',()=>`<form data-validate>${label('姓名','<input class="u-input" required>')}${label('信箱','<input class="u-input" required type="email">')}<button class="u-btn primary">驗證報名表</button>${stage()}</form>`);
domain('news-card','精選新聞卡','News card','標題、摘要、日期及類型。',()=>tile('新聞標題示範','2026-12-04 · 合成示例','feature'));
domain('reading-progress','閱讀進度','Reading progress','拖曳內容高度控制閱讀進度。',()=>`<div class="read-scroll" data-read><p>文化資料閱讀區</p>${Array.from({length:8},()=>'<p>示範段落，用於觀察閱讀進度。</p>').join('')}</div>${progress(0)}`,'fill');
domain('search-history','搜尋歷史','Search history','刪除及清除本機示範歷史。',()=>`<div class="u-rows">${['文化','族語','部落'].map(n=>`<div class="u-row"><span>${n}</span>${btn('×','ghost','remove-row')}</div>`).join('')}</div>${btn('全部清除','secondary','clear-rows')}`);
domain('post','社群貼文卡','Social post','按讚、收藏及留言入口採本機示範。',()=>`<div class="post"><strong>示範會員</strong><p>文化交流示範內容</p>${btn('♡ 0','outline','like')}${btn('留言','ghost','comment')}${stage()}</div>`,'pop');
domain('comment-thread','留言串','Comment thread','本機留言新增、字數限制及安全文字輸出；正式發送由應用層處理。',()=>`<div data-pds-business="comment"></div>`,'comment-rise');
domain('reaction','表情回應','Reaction picker','單一表情選取、取消及回應數；正式數值由應用層回填。',()=>`<div data-pds-business="reaction"></div>`,'reaction-rebound');
domain('story','限時動態','Story ring','實際時間驅動多段進度、上一則／下一則、暫停及長按暫停；無自動播放。',()=>`<div data-pds-business="story"></div>`,'story-progress');
domain('post-editor','貼文編輯器','Post editor','輸入文字並預覽本機貼文。',()=>`<textarea class="u-input" placeholder="分享想法"></textarea>${btn('預覽','primary','preview-post')}${stage()}`);
domain('chat','訊息氣泡與輸入','Chat composer','本機送出訊息，沒有實際連線。',()=>`<div class="chat-log"><p>示範對話</p><p class="mine">你好</p></div><div class="u-inline"><input class="u-input" placeholder="輸入訊息">${btn('送出','primary','chat')}</div>`,'rise');
domain('conversation-list','對話列表','Conversation list','選取聯絡人後更新摘要。',()=>tabs(['示範甲','示範乙','示範丙'],'vertical'));
domain('attachment-preview','附件預覽','Attachment preview','選擇本機檔案後顯示資料。',()=>`<label class="dropzone">選擇附件<input type="file" data-file></label>${stage('未選擇附件')}`);
domain('notification-center','通知中心','Notification center','分類與未讀狀態，點擊可標為已讀。',()=>tabs(['全部','未讀','系統'],'pill')+`<div class="u-row"><span>● 示範通知</span>${btn('標為已讀','ghost','read')}</div>`);
domain('profile','會員公開檔案','Member profile','立體向量頭像框、名稱、簡介與追蹤按鈕；頭像中央不旋轉。',()=>`<div class="profile-demo">${avatar('甲')}<strong>示範會員</strong>${btn('追蹤','primary','follow')}</div>`);
domain('favorites','收藏清單','Favorites','本機移除收藏與復原。',()=>`<div class="undo-row">文化內容 ${btn('取消收藏','ghost','undo-remove')}</div><div class="undo-message" hidden>已取消 ${btn('復原','ghost','undo')}</div>`);
domain('passkey','Passkey 登入狀態','Passkey status','只展示啟動及完成前的介面；不偽造真實認證。',()=>`<div class="state-demo">${diamond}<strong>使用通行金鑰登入</strong>${btn('查看驗證流程','primary','mock-auth')}${stage()}</div>`);
domain('device-approval','裝置核准','Device approval','核准或拒絕的本機流程示範。',()=>`<div class="source-box"><strong>新裝置 · 示範</strong><div>${btn('核准','primary','mock-auth')}${btn('拒絕','outline','mock-auth')}</div>${stage()}</div>`);
domain('session-expired','工作階段逾時','Session expired','保留原畫面與登入入口。',()=>`<div class="u-alert">登入已逾時（示範）${btn('重新登入','primary','mock-auth')}</div>`);
domain('faq','FAQ','FAQ accordion','問題與答案可展開。',()=>`<details><summary>如何使用平台？</summary><p>可從文化探索、部落地圖或族語學習開始。</p></details><details><summary>如何回報錯誤？</summary><p>使用聯絡與回饋入口。</p></details>`);
domain('feedback-form','問題回報','Feedback form','本機驗證回報描述，不會實際傳送。',()=>`<form data-validate>${label('問題類型',select(['內容','操作','其他']))}<textarea class="u-input" required placeholder="描述問題"></textarea><button class="u-btn primary">驗證回報</button>${stage()}</form>`);
domain('system-status','系統狀態卡','System status card','狀態明確標記未連線。',()=>`<div class="u-rows">${['API','媒體儲存','身分驗證'].map(n=>`<div class="u-row"><span>${n}</span><span class="u-badge">未連線</span></div>`).join('')}</div>`);
const G='CMS 管理元件';
const cms=(id,name,term,desc,fn,m='weave')=>add(G,id,name,term,desc,fn,m);
cms('workspace','工作區切換','Workspace switcher','內容與系統管理分開，選取工作區。',()=>tabs(['內容協作','系統管理'],'segmented'));
cms('dashboard','管理儀表板','Dashboard','示範指標與合成圖表，非 VPS 即時數據。',()=>`<div class="u-grid2"><div class="kpi"><small>示範數值</small><strong>128</strong></div><div class="kpi"><small>示範數值</small><strong>64</strong></div></div>${chart('line')}`,'trace');
cms('rich-text','富文字編輯','Rich text editor','本機可編輯內容及格式。',()=>`<div class="u-inline">${btn('B','secondary','bold')}${btn('I','secondary','italic')}</div><div contenteditable="true" class="editor" aria-label="編輯內容">示範內容</div>`);
cms('block-editor','區塊編輯','Block editor','新增、移除示範區塊。',()=>`<div class="blocks"><div class="u-row">文字區塊 ${btn('×','ghost','remove-row')}</div></div>${btn('新增區塊','primary','block')}`);
cms('media-picker','媒體選擇器','Media picker','選擇本機媒體並顯示檔案資訊。',()=>`<label class="dropzone">匯入媒體<input type="file" accept="image/*,audio/*,video/*" data-file></label>${stage()}`);
cms('crop','圖片裁切介面','Crop preview','調整示意框比例；沒有輸出真實裁切圖。',()=>`<div class="crop-demo"><div class="crop-box"></div></div><input type="range" min="30" max="95" value="70" data-crop>`);
cms('reorder','排序控制','Reorder list','使用可鍵盤操作的上下排序。',()=>`<div class="queue">${['專題一','專題二','專題三'].map(n=>`<div class="u-row"><span>${n}</span>${btn('↑','ghost','move-up')}${btn('↓','ghost','move-down')}</div>`).join('')}</div>`);
cms('layout-picker','版型選擇','Layout picker','切換圖文排列方式。',()=>tabs(['單欄','雙欄','便當格'],'cardtabs'));
cms('preview-device','響應式預覽','Responsive preview','切換桌機與手機示意寬度。',()=>`${btn('手機／桌機','outline','preview-size')}<div class="device-preview">${tile('內容預覽','示範資料')}</div>`,'split');
cms('review-queue','審核佇列','Review queue','逐筆選取，示範核准或退回。',()=>`<div class="u-row"><span>內容 A</span><span class="u-badge warn">待審核</span></div>${btn('核准','primary','review')}${btn('退回','outline','review')}${stage('未連線')}`);
cms('publish-flow','發布流程','Publishing workflow','步驟由草稿、審核、發布組成；不實際發布。',()=>`<div class="steps"><b class="done">1</b><i></i><b>2</b><i></i><b>3</b></div>${btn('推進示範','primary','step')}${stage('第 1 步，共 3 步')}`,'fill');
cms('schedule','排程發布','Scheduled publishing','PDS 日期與時間雙頁籤選擇；確認本機欄位，不執行發布。',()=>label('發布時間',input('datetime-local',''))+btn('確認排程欄位','primary','feedback'));
cms('version-diff','版本比較','Version diff','新增、刪除與未變更段落用文字和顏色區分。',()=>`<div class="diff"><p>− 舊版示範內容</p><p>＋ 新版示範內容</p></div>`);
cms('rbac','權限矩陣','RBAC matrix','角色與權限對照，本機勾選不影響真實權限。',()=>`<table class="u-table"><tr><th>角色</th><th>檢視</th><th>編輯</th></tr>${['編輯者','審核者'].map(n=>`<tr><td>${n}</td><td><input aria-label="${n}檢視" type="checkbox" checked></td><td><input aria-label="${n}編輯" type="checkbox"></td></tr>`).join('')}</table>`);
cms('role','角色選擇','Role selector','選擇測試角色，不調整正式權限。',()=>label('角色',select(['訪客','內容編輯者','系統管理員'])));
cms('batch','批次操作','Bulk action','勾選資料後顯示選取數。',()=>`<div class="batch">${['資料 A','資料 B','資料 C'].map(n=>`<label><input type="checkbox" data-batch> ${n}</label>`).join('')}</div>${stage('已選 0 筆')}`);
cms('import','匯入與驗證','Import validator','接受本機 CSV / JSON，顯示格式與大小。',()=>`<label class="dropzone">選擇 CSV / JSON<input type="file" accept=".csv,.json" data-file></label>${stage()}`);
cms('export','匯出資料','Export data','下載本機合成示範 JSON。',()=>btn('匯出示範 JSON','primary','export'));
cms('duplicate','重複資料比較','Duplicate comparison','兩份示範資料並排，保留來源。',()=>`<div class="u-grid2">${['原資料','比對資料'].map(n=>`<div class="source-box"><strong>${n}</strong><small>示範名稱</small></div>`).join('')}</div>${btn('選取保留項','secondary')}`);
cms('audio-text','音文對照','Audio-text alignment','保留時間碼與文字欄位，待接核實語料。',()=>`<table class="u-table"><tr><th>時間</th><th>文字</th></tr><tr><td>00:00</td><td><input class="u-input" placeholder="待核實文字"></td></tr><tr><td>00:02</td><td><input class="u-input" placeholder="待核實文字"></td></tr></table>`);
cms('jobs','任務佇列','Job queue','進度僅採合成示範，正式資料未連線。',()=>`<strong>測試任務</strong>${progress(64)}${btn('模擬完成','primary','job')}${stage('未連線')}`,'fill');
cms('resource-monitor','資源監控','Resource monitor','CPU/RAM/磁碟合成數值，未接實際主機。',()=>`<small>合成資料 · 未連線</small>${chart()}<div>CPU · RAM · Storage</div>`,'stagger');
cms('service-health','服務健康度','Service health','未知狀態不顯示成功。',()=>`<div class="u-rows">${['API','資料庫','S3'].map(n=>`<div class="u-row"><span>${n}</span><span class="u-badge">未知</span></div>`).join('')}</div>`);
cms('provider','供應商與金鑰','Provider credentials','遮蔽敏感欄位，不嵌入實際金鑰。',()=>label('供應商',select(['測試供應商']))+label('金鑰',input('password','未設定')));
cms('quota','額度儀表','Quota gauge','合成額度可調整檢視，不代表真實餘額。',()=>chart('ring')+'<small>測試比例，非實際用量</small>','spin');
cms('deployment','部署時間軸','Deployment timeline','顯示測試流程與回滾入口，未連線。',()=>`<div class="u-timeline"><div><b>1</b><span>建置</span></div><div><b>2</b><span>測試</span></div><div><b>3</b><span>部署（未連線）</span></div></div>${btn('檢視回滾','outline','dialog')}<dialog><p>僅回滾流程示範，不執行部署。</p>${btn('關閉','secondary','close-dialog')}</dialog>`,'trace');
cms('logs','日誌檢視','Log viewer','搜尋測試日誌。',()=>`<input class="u-input" data-search-local placeholder="搜尋日誌"><div class="local-results log"><p>INFO — demo started</p><p>WARN — not connected</p><p>INFO — demo ended</p></div>`);
cms('audit','稽核紀錄','Audit trail','標記時間、行為與示範身分。',()=>rows(['建立內容','送交審核','版本檢視']));
cms('conflict','編輯衝突','Edit conflict','明確比較兩份版本並選擇。',()=>`<div class="u-alert">版本不同（本機示範）</div>${btn('保留我的','primary','feedback')}${btn('使用對方','secondary','feedback')}`);
const H='Android 介面樣式';
add(H,'android-top','App 頂部導覽','Top app bar','原生 Android 樣式的 Web 預覽，並非 Kotlin 元件。',()=>`<div class="u-nav">${btn('←','ghost')}<strong>文化探索</strong>${btn('⋮','ghost')}</div>`);
add(H,'android-bottom','App 底部分頁列','Navigation bar','可選取分頁，Web 示範。',()=>tabs(['首頁','地圖','族語','會員'],'icon'));
add(H,'android-sheet','App 底部抽屜','Modal bottom sheet','Web 互動示範；支援鍵盤關閉。',()=>`${btn('展開面板','primary','dialog')}<dialog class="sheet"><h3>選取內容</h3>${btn('關閉','secondary','close-dialog')}</dialog>`);
add(H,'android-permission','權限請求畫面','Permission priming','先說明用途；示範不會申請權限。',()=>`<div class="state-demo"><strong>開啟定位</strong><small>用於顯示附近公開點位</small>${btn('查看流程','primary','mock-auth')}${btn('先不要','secondary')}</div>`);
add(H,'android-settings','App 設定清單','Settings list','群組化設定與開關。',()=>`<div class="u-stack">${toggle('通知')}${toggle('降低動態',false)}${toggle('深色模式',false)}</div>`);
add(H,'android-onboarding','新手引導','Onboarding','可切換步驟，保留略過。',()=>tabs(['認識文化','學習族語','開始探索'],'pill')+btn('略過','ghost'));
add(H,'android-offline','離線提示','Offline banner','本機離線狀態示例，未偵測真實網路。',()=>`<div class="u-alert">離線示範 · 已載入內容可檢視</div>${btn('重試','primary','loading')}${stage()}`);
add(H,'android-pull','下拉重新整理','Pull to refresh','滑動或按鈕觸發本機重新整理回饋。',()=>`<div class="pull-area" data-pull>向下拖曳刷新${btn('重新整理','ghost','loading')}</div>${stage()}`,'down');
add(H,'android-snackbar','App Snackbar','Snackbar','短暫狀態回饋。',()=>btn('顯示 Snackbar','primary','toast')+stage());
add(H,'android-splash','App 啟動識別','Splash','文化圖形聚合；不取代指定正式 Logo。',()=>`<div class="splash-demo">${diamond}<strong>PINUYUMAYAN</strong><small>概念啟動畫面</small></div>`,'assemble');
// Real interaction handlers scoped to each example.
function bind(root){if(!root)throw new TypeError("A mount root is required");registerRoot(root);const life=lifetimes.get(root);if(life.bound)return ()=>dispose(root);life.bound=true;enhance(root);root.querySelectorAll('pds-media-sequence').forEach(x=>{if(x.isConnected&&!x.ready)x.connectedCallback?.()});tabSemantics(root);const stateControls='.u-btn,.tool,.u-tabs > button,.picker-tabs > button,.fab-demo summary,.rail button';const clearKeyPress=()=>root.querySelectorAll('[data-pds-key-pressed]').forEach(el=>el.removeAttribute('data-pds-key-pressed'));listen(root,'keydown',e=>{if((e.key===' '||e.key==='Enter')&&e.target.matches(stateControls)&&!e.target.disabled&&e.target.getAttribute('aria-disabled')!=='true'&&e.target.getAttribute('aria-busy')!=='true')e.target.setAttribute('data-pds-key-pressed','true')},true);listen(root,'keyup',clearKeyPress,true);listen(root,'focusout',clearKeyPress,true);listenOn(root,window,'blur',clearKeyPress);onDispose(root,clearKeyPress);const status=(msg)=>{if(!root.isConnected||!lifetimes.get(root)?.active)return;let s=root.querySelector('.demo-status');if(!s){s=document.createElement('div');s.className='demo-status';s.setAttribute('role','status');root.append(s)}s.textContent=msg};const act=(a,b)=>{let v=b.dataset.value;switch(a){case'nav-page':{b.closest('nav').querySelectorAll('[data-act=nav-page]').forEach(el=>el.setAttribute('aria-current',el===b?'page':'false'));status('目前：'+b.textContent+'（本機示範）');break}case'feedback':status('已觸發示範操作');break;case'loading':{if(b.disabled)return;let t=b.innerHTML;b.disabled=true;b.textContent='處理中…';later(root,()=>{b.disabled=false;b.innerHTML=t;status('本機示範完成')},700);break}case'dialog':showDialog(root,dialogTarget(root,b),b);break;case'close-dialog':closeDialog(dialogTarget(root,b,true));break;case'confirm-dialog':if(closeDialog(dialogTarget(root,b,true)))status('已完成本機示範');break;case'clear':root.querySelectorAll('input[type=checkbox]').forEach(x=>x.checked=false);break;case'collapse-side':root.querySelector('.layout-demo').classList.toggle('collapsed');break;case'toc':status('目前：'+v);break;case'step':{let q=[...root.querySelectorAll('.steps b')],i=q.filter(x=>x.classList.contains('done')).length;i=i>=q.length?0:i;q.forEach((x,j)=>x.classList.toggle('done',j<=i));status('第 '+(i+1)+' 步，共 '+q.length+' 步');break}case'password':{let x=root.querySelector('input');x.type=x.type==='password'?'text':'password';b.textContent=x.type==='password'?'顯示':'隱藏';break}case'minus':case'plus':{let x=root.querySelector('input[type=number]');x.value=Math.max(+x.min,Math.min(+x.max,+x.value+(a==='plus'?1:-1)));break}case'tag':{let i=root.querySelector('input');if(i.value.trim()){let t=document.createElement('button');t.className='u-chip';t.type='button';t.textContent=i.value.trim()+' ×';t.onclick=()=>t.remove();root.querySelector('.tags').append(t);i.value=''}break}case'date-range':{let [x,y]=root.querySelectorAll('input');status(!x.value||!y.value?'請選擇兩個日期':x.value>y.value?'起日不能晚於迄日':'日期區間已設定');break}case'wizard-back':case'wizard-next':{let form=root.querySelector('[data-wizard]'),n=+(form.dataset.step||0);n=Math.max(0,Math.min(2,n+(a==='wizard-next'?1:-1)));form.dataset.step=n;form.querySelectorAll('[data-page]').forEach((x,i)=>x.hidden=i!==n);form.querySelectorAll('.steps b').forEach((x,i)=>x.classList.toggle('done',i<=n));break}case'car-prev':case'car-next':{let box=root.querySelector('[data-carousel]');let n=+(box.dataset.slide||0);n=(n+(a==='car-next'?1:2))%3;box.dataset.slide=n;box.querySelector('.copy strong').textContent=['文化探索','族語學習','影音典藏'][n];box.querySelector('.copy small').textContent=`第 ${n+1} 張 / 3`;animate(box.querySelector('.u-content-card'),[{opacity:.4,transform:'translateX(12px)'},{opacity:1,transform:'none'}],{duration:260});break}case'sort':{let before=captureRects(root);let t=root.querySelector('tbody'),rows=[...t.rows];let dir=+(t.dataset.dir||1);rows.sort((x,y)=>dir*(+x.cells[2].textContent-+y.cells[2].textContent));rows.forEach(r=>t.append(r));t.dataset.dir=-dir;runFlip(before);break}case'select-all':{let xs=[...root.querySelectorAll('tbody input')],on=!xs.every(x=>x.checked);xs.forEach(x=>x.checked=on);break}case'chip':b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');break;case'skeleton':{root.querySelector('.skeleton').outerHTML='<div class="source-box">示範內容已載入</div>';b.disabled=true;break}case'pause-loader':{const loader=root.querySelector('.loader'),paused=loader.classList.toggle('paused'),animations=loader.getAnimations({subtree:true}),handles=new Set(animations.map(a=>a.pdsHandle).filter(Boolean));for(const handle of handles){if(paused)handle.pause();else{handle.animations.forEach(a=>a.pause());handle.resume()}}if(!handles.size){animations.forEach(a=>paused?a.pause():a.play());if(!paused)queueFrame(root,()=>captureMotion(root))}break;}case'toast':status('本機操作已完成');root.querySelector('.demo-status').classList.add('toast-show');later(root,()=>root.querySelector('.demo-status')?.classList.remove('toast-show'),2500);break;case'undo-remove':root.querySelector('.undo-row').hidden=true;root.querySelector('.undo-message').hidden=false;break;case'undo':root.querySelector('.undo-row').hidden=false;root.querySelector('.undo-message').hidden=true;break;case'dismiss':b.parentElement.hidden=true;break;case'context':root.querySelector('.context-list').hidden=!root.querySelector('.context-list').hidden;break;case'theme':root.querySelector('.theme-demo').classList.toggle('local-dark');break;case'calendar':root.querySelectorAll('.calendar-mini button').forEach(x=>x.setAttribute('aria-pressed',x===b));status('選取日期：'+b.textContent+' 日（示範）');break;case'map':status(v+' · 非真實座標');break;case'cluster':b.hidden=true;root.querySelector('.cluster-pins').hidden=false;break;case'map-zoom-in':case'map-zoom-out':{let g=root.querySelector('.map-grid');let scale=Math.min(2,Math.max(.7,+(g.dataset.scale||1)+(a==='map-zoom-in'?.15:-.15)));g.dataset.scale=scale;g.style.transform=`scale(${scale})`;break}case'map-layer':root.querySelector('.map-grid').classList.toggle('alt');break;case'track':root.querySelectorAll('.track-list button').forEach(x=>x.classList.toggle('active',x===b));status('已選取 '+b.textContent.trim());break;case'move-up':case'move-down':{let before=captureRects(root);let row=b.closest('.u-row');if(a==='move-up'&&row.previousElementSibling)row.parentElement.insertBefore(row,row.previousElementSibling);if(a==='move-down'&&row.nextElementSibling)row.parentElement.insertBefore(row.nextElementSibling,row);runFlip(before);break}case'media':document.querySelector('[data-section="media"]')?.click();break;case'record':(async()=>{try{if(root.rec?.state==='recording')return;if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('not supported');const stream=await navigator.mediaDevices.getUserMedia({audio:true});if(!root.isConnected||!lifetimes.get(root)?.active){stream.getTracks().forEach(t=>t.stop());return}let chunks=[];const rec=new MediaRecorder(stream);root.rec=rec;rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());if(!root.isConnected||!lifetimes.get(root)?.active)return;const aud=root.querySelector('.record-audio');if(root.recURL)URL.revokeObjectURL(root.recURL);root.recURL=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType}));aud.src=root.recURL;aud.hidden=false;stream.getTracks().forEach(t=>t.stop());status('本機錄音完成')};rec.start();status('錄音中（本機）')}catch{status('麥克風未授權或瀏覽器不支援')}})();break;case'record-stop':if(root.rec?.state==='recording')root.rec.stop();break;case'flip':{let on=b.getAttribute('aria-pressed')==='true';b.setAttribute('aria-pressed',!on);b.querySelector('span').textContent=on?'示範詞彙':'示範釋義';animate(b,[{transform:'rotateY(90deg)'},{transform:'rotateY(0deg)'}],{duration:300});break}case'quiz':status(v==='文化'?'答對了（測試題）':'再試一次');break;case'spelling':status(root.querySelector('input').value.toUpperCase()==='PDS'?'測試字串正確':'請再試一次');break;case'match':{let [x,y]=root.querySelectorAll('select');status(x.value===y.value?'配對成功':'尚未配對');break}case'remove-row':b.closest('.u-row')?.remove();break;case'clear-rows':root.querySelector('.u-rows').replaceChildren();break;case'like':{let on=b.dataset.on==='1';b.dataset.on=on?'0':'1';b.textContent=on?'♡ 0':'♥ 1';break}case'comment':status('留言入口示範');break;case'comment-add':case'chat':{let inp=root.querySelector('input');if(!inp.value.trim())return;let p=document.createElement('p');p.textContent=inp.value;p.className=a==='chat'?'mine':'';root.querySelector(a==='chat'?'.chat-log':'.comments').append(p);inp.value='';break}case'reaction':status('已選取：'+b.textContent);break;case'story':{let i=root.querySelector('.u-progress i');i.style.transition='none';i.style.setProperty('--p','0%');queueFrame(root,()=>queueFrame(root,()=>{i.style.transition='width 3s linear';i.style.setProperty('--p','100%')}));status('本機動態試播');break}case'preview-post':status(root.querySelector('textarea').value||'尚未輸入內容');break;case'read':b.parentElement.querySelector('span').textContent='已讀 · 示範通知';b.disabled=true;break;case'follow':b.textContent=b.textContent==='追蹤'?'追蹤中':'追蹤';break;case'mock-auth':status('本機介面示範，未接真實身分服務');break;case'bold':case'italic':root.querySelector('.editor')?.focus();document.execCommand(a);break;case'block':{let x=document.createElement('div');x.className='u-row';x.innerHTML='新文字區塊 '+btn('×','ghost','remove-row');root.querySelector('.blocks').append(x);break}case'preview-size':root.querySelector('.device-preview').classList.toggle('narrow');break;case'review':status('本機選擇：'+b.textContent+'，未送出');break;case'export':{let blob=new Blob([JSON.stringify({demo:true,items:[1,2,3]},null,2)],{type:'application/json'});let u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='pds-demo.json';lifetimes.get(root)?.urls.add(u);a.click();later(root,()=>{URL.revokeObjectURL(u);lifetimes.get(root)?.urls.delete(u)},500);break}case'job':root.querySelector('.u-progress i').style.setProperty('--p','100%');status('示範完成，未連線');break}};
listen(root,'click',e=>{let b=e.target.closest('[data-act]');if(b&&root.contains(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&b.getAttribute('aria-busy')!=='true')act(b.dataset.act,b);tabClick(root,e);});
listen(root,'keydown',e=>{tabKey(root,e);if(e.target.closest('.otp')&&e.key==='Backspace'&&!e.target.value)e.target.previousElementSibling?.focus();});
listen(root,'input',e=>{let x=e.target;if(x.matches('[data-search-local]'))root.querySelectorAll('.local-results p').forEach(p=>p.hidden=!p.textContent.toLowerCase().includes(x.value.toLowerCase()));if(x.closest('.otp')&&x.value){x.value=x.value.replace(/\D/g,'').slice(0,1);if(x.value)x.nextElementSibling?.focus()}if(x.matches('[data-range]'))root.querySelector('.range-value').textContent=x.value+'%';if(x.matches('[data-count]'))x.nextElementSibling.textContent=x.value.length+' / 120';if(x.matches('[data-progress]')){root.querySelector('.u-progress i').style.setProperty('--p',x.value+'%');root.querySelector('.u-progress + small').textContent=x.value+'% · 示範進度'}if(x.matches('[data-ring]')){let r=root.querySelector('.u-ring');r.style.setProperty('--p',x.value+'%');r.querySelector('span').textContent=x.value+'%'}if(x.matches('[data-font]'))root.querySelector('.font-demo').style.fontSize=x.value+'px';if(x.matches('[data-crop]'))root.querySelector('.crop-box').style.width=x.value+'%';if(x.matches('[data-batch]'))status('已選 '+root.querySelectorAll('[data-batch]:checked').length+' 筆');if(x.matches('[data-reduce]')){resetScopeMotion(root);root.classList.toggle('reduced',x.checked);if(!x.checked)queueFrame(root,()=>captureMotion(root));}});
listen(root,'paste',e=>{if(!e.target.closest('.otp'))return;e.preventDefault();let a=[...root.querySelectorAll('.otp input')];e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6).split('').forEach((n,i)=>a[i].value=n);});listen(root,'change',e=>{if(e.target.matches('[data-file]'))status([...e.target.files].map(f=>f.name+' · '+Math.ceil(f.size/1024)+' KB').join('，')||'未選擇檔案')});listen(root,'submit',e=>{e.preventDefault();if(e.target.checkValidity())status('欄位驗證通過；沒有送往伺服器')});listen(root,'contextmenu',e=>{if(e.target.closest('[data-context]')){e.preventDefault();root.querySelector('.context-list').hidden=false}});
root.querySelectorAll('.dropzone').forEach(z=>{z.ondragover=e=>{e.preventDefault();z.classList.add('dragover')};z.ondragleave=()=>z.classList.remove('dragover');z.ondrop=e=>{e.preventDefault();z.classList.remove('dragover');status([...e.dataTransfer.files].map(f=>f.name+' · '+Math.ceil(f.size/1024)+' KB').join('，'))}});
root.querySelectorAll('[data-read]').forEach(x=>x.onscroll=()=>{let p=x.scrollTop/Math.max(1,x.scrollHeight-x.clientHeight)*100;root.querySelector('.u-progress i').style.setProperty('--p',p+'%');root.querySelector('.u-progress + small').textContent=Math.round(p)+'% · 閱讀進度'});
root.querySelectorAll('[data-hold]').forEach(b=>{let timer;const start=()=>{if(timer)return;b.classList.add('holding');timer=later(root,()=>{status('長按確認完成');b.classList.remove('holding');timer=null},900)};const end=()=>{if(timer){clearTimeout(timer);lifetimes.get(root)?.timers.delete(timer)}timer=null;b.classList.remove('holding')};b.onpointerdown=start;b.onpointerup=end;b.onpointerleave=end;b.onpointercancel=end;b.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();start()}};b.onkeyup=end});
bindBusiness(root);bindCMS(root);bindCommunication(root);wireMotion(root);root.querySelectorAll('[data-pull]').forEach(x=>{let y;x.onpointerdown=e=>y=e.clientY;x.onpointerup=e=>{if(e.clientY-y>30)status('本機刷新完成')}});
const scheduleCapture=()=>{if(!life.active||life.captureQueued)return;life.captureQueued=true;queueFrame(root,()=>{life.captureQueued=false;captureMotion(root)});};
listen(root,'animationstart',scheduleCapture,true);listen(root,'transitionrun',scheduleCapture,true);queueMicrotask(()=>{if(life.active&&root.isConnected)captureMotion(root)});return ()=>dispose(root);
}
// PDS 3.1 custom fields: visible controls never delegate selection to native pickers.
function composedElements(el){const list=[];for(let node=el;node;node=node.assignedSlot||node.parentNode||node.host||null)if(node.nodeType===1)list.push(node);return list;}
function scopedMotion(el){
  let mode=window.PDSMotionClock?.getStats().effectiveMode||(matchMedia('(prefers-reduced-motion: reduce)').matches?'reduced':'full');
  for(const node of composedElements(el)){const value=node.getAttribute('data-pds-motion');if(value==='off')return 'off';if(value==='reduced'||node.classList.contains('reduced'))mode=mode==='off'?'off':'reduced';}
  return mode;
}
const reduced=el=>scopedMotion(el)!=='full';
const animate=(el,frames,options={})=>{if(!el)return;el._pdsMotionHandle?.cancel();if(reduced(el))return;const a=el.animate(frames,{duration:220,easing:'cubic-bezier(.2,.85,.25,1)',...options});capturedAnimations.add(a);if(window.PDSMotionClock){el._pdsMotionHandle=PDSMotionClock.trackAnimations([a],{element:el});a.pdsHandle=el._pdsMotionHandle;}return a;};
const chevron=ico('M6 9l6 6 6-6'),calIcon=ico('M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5'),clockIcon=ico('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 6v6l4 2');
const pad=n=>String(n).padStart(2,'0'),iso=(y,m,d)=>`${y}-${pad(m)}-${pad(d)}`;
function fieldLabel(x){return x.getAttribute('aria-label')||x.closest('label')?.querySelector('span')?.textContent||x.closest('label')?.textContent.trim()||(x.tagName==='SELECT'?'選擇項目':'選擇日期與時間')}
function pretty(x){if(x.tagName==='SELECT')return x.selectedOptions[0]?.textContent||'請選擇';if(!x.value)return x.type==='time'?'選擇時間':x.type==='datetime-local'?'選擇日期與時間':'選擇日期';return x.value.replace('T',' ').replace(/^(\d{4})-(\d{2})-(\d{2})/,(_,y,m,d)=>`${y}年${+m}月${+d}日`)}
// V2.4: direction-specific native-dialog lifecycle, including external picker panels.
const dialogRuns=new WeakMap(),dialogSessions=new Map();
function dialogTarget(root,trigger,closing=false){
  const target=trigger.dataset.dialogTarget;
  if(target)return [...root.querySelectorAll('dialog')].find(d=>d.id===target.replace(/^#/,''));
  if(closing){const own=trigger.closest('dialog');return own&&root.contains(own)?own:root.querySelector('dialog[open]');}
  return root.querySelector('dialog');
}
function topDialog(){return [...dialogSessions.keys()].reverse().find(d=>d.isConnected&&d.open);}
function containsComposed(root,node){return !!node&&composedElements(node).includes(root);}
function focusWithin(dialog,node){return !dialog||containsComposed(dialog,node);}
function canRestoreFocus(node){
  if(!node?.isConnected||node.matches(':disabled,[aria-disabled=true]'))return false;
  return !composedElements(node).some(el=>el.hidden||el.inert||(el.tagName==='DIALOG'&&!el.open));
}
function closeDescendants(d){
  for(const [child,session] of [...dialogSessions].reverse()){
    let parent=session.parent;
    while(parent&&parent!==d)parent=dialogSessions.get(parent)?.parent;
    if(parent===d){if(child._pdsClose)child._pdsClose(false);else completeDialog(child,false);}
  }
}
function completeDialog(d,restore=true){
  if(!d)return;
  const session=dialogSessions.get(d);
  closeDescendants(d);
  dialogSessions.delete(d);session?.observer?.disconnect();session?.motionAbort?.abort();
  clearDialogRun(d);delete d.dataset.pdsDialogPhase;
  if(d.open)d.close();
  if(!restore||!session)return;
  const top=topDialog(),trigger=session.trigger;
  if(canRestoreFocus(trigger)&&focusWithin(top,trigger))trigger.focus({preventScroll:true});
  else if(session.parent?.open&&top===session.parent)session.parent.focus({preventScroll:true});
}
function startDialogSession(owner,d,trigger){
  const parent=[...dialogSessions.keys()].reverse().find(other=>other!==d&&other.open&&containsComposed(other,trigger));
  const session={owner,trigger,parent,observer:null,motionAbort:new AbortController()};dialogSessions.set(d,session);
  const syncMotion=()=>{
    if(dialogSessions.get(d)!==session||!d.open||!reduced(d))return;
    const run=dialogRuns.get(d);if(!run)return;
    clearDialogRun(d);delete d.dataset.pdsDialogPhase;
    if(run.closing)completeDialog(d);
  };
  d.ownerDocument.addEventListener('pds:motionchange',syncMotion,{signal:session.motionAbort.signal});
  if(typeof MutationObserver!=='function')return;
  const observer=new MutationObserver(()=>{
    if(dialogSessions.get(d)!==session)return;
    if(!d.isConnected||!owner.isConnected||(trigger&&!trigger.isConnected)){
      const restore=!!session.parent?.open&&session.parent.isConnected;
      if(d._pdsClose)d._pdsClose(restore);else completeDialog(d,restore);
      return;
    }
    if(!d.open||session.parent&&!session.parent.open){if(d._pdsClose)d._pdsClose(!d.open);else completeDialog(d);return;}
    syncMotion();
  });
  session.observer=observer;
  observer.observe(d,{attributes:true,attributeFilter:['open','data-pds-motion','class']});
  for(const el of composedElements(d).slice(1))observer.observe(el,{attributes:true,attributeFilter:['data-pds-motion','class']});
  // Portaled and closed-shadow descendants require observation of their logical roots too.
  const roots=new Set([d,owner,trigger].filter(Boolean).flatMap(node=>composedElements(node).map(el=>el.getRootNode())));
  for(const root of roots)observer.observe(root,{childList:true,subtree:true});
}

function dialogKind(d){return d.classList.contains('drawer')?'drawer':d.classList.contains('sheet')||(d.classList.contains('pds-picker')&&matchMedia('(max-width: 600px)').matches)?'sheet':'modal'}
function clearDialogRun(d){const r=dialogRuns.get(d);if(!r)return;dialogRuns.delete(d);if(r.timer)clearTimeout(r.timer);r.handle?.cancel();r.anim?.finished.catch(()=>{});r.anim?.cancel();}
function runDialog(d,closing=false){
  if(!d?.open)return;const old=dialogRuns.get(d);if(closing&&old?.closing)return;
  // Sample current transform before cancelling, so interruption does not jump.
  const current=getComputedStyle(d),start={transform:current.transform,opacity:+current.opacity};clearDialogRun(d);
  if(reduced(d)){delete d.dataset.pdsDialogPhase;if(closing)completeDialog(d);return;}
  const kind=dialogKind(d),offset=kind==='drawer'?'translateX(96%)':kind==='sheet'?'translateY(96%)':'translateY(16px) scale(.96)';
  const frames=closing?[start,{transform:offset,opacity:kind==='modal'?.0:.65}]:[{transform:offset,opacity:kind==='modal'?.0:.8},{transform:'none',opacity:1}];
  const duration=closing?190:kind==='modal'?300:360;
  const a=d.animate(frames,{duration,easing:closing?'cubic-bezier(.4,0,1,1)':'cubic-bezier(.16,1,.3,1)',fill:'both'});a.id='pds-dialog-'+kind+(closing?'-exit':'-enter');capturedAnimations.add(a);
  const r={anim:a,closing,handle:null,timer:null};dialogRuns.set(d,r);d.dataset.pdsDialogPhase=closing?'closing':'opening';
  const settle=()=>{if(dialogRuns.get(d)!==r)return;clearDialogRun(d);delete d.dataset.pdsDialogPhase;if(closing&&d.open)completeDialog(d);};
  if(window.PDSMotionClock){r.handle=PDSMotionClock.trackAnimations([a],{element:d});r.handle.finished.then(settle);}else a.finished.then(settle,settle);
  // Native modal cannot get stuck if an animation is suspended or the document goes into the background.
  r.timer=setTimeout(settle,duration+200);
}
function wireDialog(owner,d){if(d.dataset.pdsDialogBound)return;d.dataset.pdsDialogBound='true';
  listenOn(owner,d,'cancel',e=>{e.preventDefault();if(topDialog()===d)closeDialog(d)});
  listenOn(owner,d,'close',()=>{if(!d.open&&dialogSessions.has(d))completeDialog(d);});
  onDispose(owner,()=>{completeDialog(d,false);delete d.dataset.pdsDialogBound;});
}
function showDialog(owner,d,trigger){
  if(!d||d.open||!d.isConnected)return;
  if(dialogSessions.has(d))completeDialog(d,false);
  // An already closing parent must not create a new child during its exit.
  const top=topDialog();if(top&&(top.dataset.pdsDialogPhase==='closing'||trigger&&!focusWithin(top,trigger)))return;
  wireDialog(owner,d);startDialogSession(owner,d,trigger||d.getRootNode().activeElement);
  try{d.showModal();}catch(error){completeDialog(d,false);throw error;}
  runDialog(d);
}
function closeDialog(d){if(!d?.open||d.dataset.pdsDialogPhase==='closing')return false;closeDescendants(d);runDialog(d,true);return true;}

function pickerChangeMotion(d,kind,dir=1){if(reduced(d))return;const target=d.querySelector(kind==='select'?'.picker-options':'.picker-body');if(!target)return;animate(target,[{opacity:.25,transform:`translateX(${dir*14}px)`},{opacity:1,transform:'none'}],{duration:220});}
function optionUnavailable(o){return !o||o.disabled||!!o.closest('optgroup[disabled]');}
function pickerDialog(control,trigger){
  const existing=document.querySelector('.pds-picker[open]');if(existing?._pdsClose)existing._pdsClose(false);else existing?.close();
  const d=document.createElement('dialog');d.className='pds-picker';d.setAttribute('aria-label',fieldLabel(control));d._pdsOwner=control;
  document.body.append(d);registerRoot(d);wireDialog(d,d);trigger.setAttribute('aria-expanded','true');
  let closed=false;
  const finish=(restore=true)=>{
    if(closed)return;closed=true;clearDialogRun(d);
    completeDialog(d,restore);trigger.setAttribute('aria-expanded','false');
    dispose(d);d.remove();d._pdsOwner=null;d._pdsClose=null;
  };
  d._pdsClose=finish;
  function syncScope(){
    if(closed)return;
    if(!control.isConnected){finish(false);return;}
    const scope=composedElements(control).find(node=>['light','dark'].includes(node.getAttribute('data-theme')));
    if(scope){d.dataset.theme=scope.dataset.theme;d.setAttribute('data-pds-scope','');}
    else{delete d.dataset.theme;d.removeAttribute('data-pds-scope');}
    const mode=scopedMotion(control);
    if(d.dataset.pdsMotion!==mode){
      d.dataset.pdsMotion=mode;
      if(mode!=='full'){
        const run=dialogRuns.get(d);clearDialogRun(d);delete d.dataset.pdsDialogPhase;
        window.PDSMotionClock?.cleanup(d);
        if(run?.closing&&d.open)completeDialog(d);
      }
    }
  }
  const observer=typeof MutationObserver==='function'?new MutationObserver(syncScope):null;
  for(const node of composedElements(control))observer?.observe(node,{attributes:true,attributeFilter:['data-theme','data-pds-motion','class']});
  onDispose(d,()=>observer?.disconnect());listenOn(d,document,'pds:motionchange',syncScope);
  syncScope();listenOn(d,d,'close',()=>finish(),{once:true});
  listenOn(d,d,'click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog(d)}});
  const commit=(v,index)=>{if(!control.isConnected||control.matches(':disabled')){finish(false);return;}if(index===undefined)control.value=v;else control.selectedIndex=index;control.dispatchEvent(new Event('input',{bubbles:true}));control.dispatchEvent(new Event('change',{bubbles:true}));closeDialog(d);};
  return {d,commit,show:()=>{if(closed)return;showDialog(d,d,trigger);if(!d.open){finish(false);return;}d.querySelector('[data-autofocus]')?.focus();queueFrame(d,()=>captureMotion(d));}};
}
function pickerHead(title,sub){return `<header class="picker-head"><div class="picker-brand">${diamond}<small>PDS · SELECT</small></div><div class="picker-title"><div><h3>${esc(title)}</h3><p>${esc(sub)}</p></div><button type="button" class="picker-x" data-pick="cancel" aria-label="關閉">${ico('M6 6l12 12M18 6 6 18')}</button></div></header>`}
function openSelect(x,trigger){
  if(x.matches(':disabled')||x.multiple||x.size>1)return;
  const {d,commit,show}=pickerDialog(x,trigger);
  const options=[...x.options],snapshot=options.map(o=>({o,value:o.value,label:o.textContent}));
  const first=options.findIndex(o=>o.selected&&!optionUnavailable(o));
  const focusIndex=first>=0?first:options.findIndex(o=>!optionUnavailable(o));
  d.innerHTML=pickerHead(fieldLabel(x),'選擇一個項目')+`<div class="picker-options" role="group" aria-label="選項">${options.map((o,i)=>`<button type="button" class="picker-option" data-index="${i}" ${optionUnavailable(o)?'disabled':''} aria-pressed="${o.selected}" ${i===focusIndex?'data-autofocus':''}><span class="pick-gem" aria-hidden="true"></span><span>${esc(o.textContent)}</span><span class="pick-check">${o.selected?check:''}</span></button>`).join('')}</div>`;
  d.onclick=e=>{
    const b=e.target.closest('button');if(!b||d.dataset.pdsDialogPhase==='closing')return;
    if(b.dataset.pick==='cancel'){closeDialog(d);return;}
    if(b.dataset.index===undefined||b.disabled)return;
    const i=+b.dataset.index,old=snapshot[i],current=x.options[i];
    // A previously rendered button cannot select a changed, removed or disabled option.
    if(x.matches(':disabled')||x.multiple||x.size>1||!old||current!==old.o||optionUnavailable(current)||current.value!==old.value||current.textContent!==old.label){d._pdsClose?.(true);return;}
    commit(current.value,i);
  };
  d.addEventListener('keydown',e=>{
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    const a=[...d.querySelectorAll('.picker-option:not(:disabled)')],i=a.indexOf(document.activeElement);
    if(i<0)return;e.preventDefault();
    a[e.key==='Home'?0:e.key==='End'?a.length-1:(i+(e.key==='ArrowDown'?1:a.length-1))%a.length]?.focus();
  });show();
}
function openTemporal(x,trigger){const {d,commit,show}=pickerDialog(x,trigger);let now=new Date(),v=x.value,dm=v.match(/^(\d{4})-(\d{2})-(\d{2})/),tm=v.match(/(?:T|^)(\d{2}):(\d{2})/),y=dm?+dm[1]:now.getFullYear(),m=dm?+dm[2]:now.getMonth()+1,day=dm?+dm[3]:now.getDate(),hour=tm?+tm[1]:now.getHours(),minute=tm?+tm[2]:now.getMinutes();let cy=y,cm=m;const hasDate=x.type!=='time',hasTime=x.type!=='date';let phase=hasDate?'date':'time';const nDays=(yy,mm)=>new Date(yy,mm,0).getDate();const validDay=(yy,mm,dd)=>{let s=iso(yy,mm,dd);return (!x.min||s>=x.min.slice(0,10))&&(!x.max||s<=x.max.slice(0,10))};const value=()=>hasDate?iso(y,m,day)+(hasTime?`T${pad(hour)}:${pad(minute)}`:''):`${pad(hour)}:${pad(minute)}`;
const draw=()=>{let first=new Date(cy,cm-1,1).getDay(),days=nDays(cy,cm);d.innerHTML=pickerHead(fieldLabel(x),hasDate?`${y} 年 ${m} 月 ${day} 日${hasTime?' · '+pad(hour)+':'+pad(minute):''}`:`${pad(hour)}:${pad(minute)} · 24 小時制`)+(hasDate&&hasTime?`<div class="picker-tabs"><button data-phase="date" aria-pressed="${phase==='date'}">日期</button><button data-phase="time" aria-pressed="${phase==='time'}">時間</button></div>`:'')+(phase==='date'?`<div class="picker-body"><div class="cal-head"><button data-pick="prev" aria-label="上個月">‹</button><button data-pick="year-prev" aria-label="上一年">«</button><strong>${cy} 年 ${cm} 月</strong><button data-pick="year-next" aria-label="下一年">»</button><button data-pick="next" aria-label="下個月">›</button></div><div class="calendar-grid" role="group" aria-label="日期">${['日','一','二','三','四','五','六'].map(s=>`<span class="weekday">${s}</span>`).join('')}${Array.from({length:first},()=>'<span></span>').join('')}${Array.from({length:days},(_,i)=>`<button type="button" data-day="${i+1}" aria-label="${cy}年${cm}月${i+1}日" aria-pressed="${cy===y&&cm===m&&day===i+1}" ${validDay(cy,cm,i+1)?'':'disabled'} ${cy===now.getFullYear()&&cm===now.getMonth()+1&&i+1===now.getDate()?'data-today':''}>${i+1}</button>`).join('')}</div><button type="button" class="picker-today" data-pick="today">今天</button></div>`:`<div class="picker-body"><div class="clock-readout"><strong>${pad(hour)}</strong><span>:</span><strong>${pad(minute)}</strong></div><div class="time-grid"><div><label>小時（00–23）</label><div class="time-scroll" data-unit="hour" role="group">${Array.from({length:24},(_,i)=>`<button type="button" data-hour="${i}" aria-pressed="${i===hour}">${pad(i)}</button>`).join('')}</div></div><div><label>分鐘（00–59）</label><div class="time-scroll" data-unit="minute" role="group">${Array.from({length:60},(_,i)=>`<button type="button" data-minute="${i}" aria-pressed="${i===minute}">${pad(i)}</button>`).join('')}</div></div></div></div>`)+`<div class="picker-foot"><button type="button" data-pick="clear" class="picker-clear" ${x.required?'disabled':''}>清除</button><button type="button" data-pick="cancel" class="u-btn secondary">取消</button><button type="button" data-pick="confirm" class="u-btn primary">確認</button></div><div class="picker-error" role="status"></div>`;if(phase==='time')queueFrame(d,()=>d.querySelectorAll('.time-scroll').forEach(g=>{const b=g.querySelector('[aria-pressed=true]');if(b)g.scrollTop+=b.getBoundingClientRect().top-g.getBoundingClientRect().top-(g.clientHeight-b.clientHeight)/2}));};
const shift=n=>{let nd=new Date(cy,cm-1+n,1);cy=nd.getFullYear();cm=nd.getMonth()+1};draw();d.onclick=e=>{let b=e.target.closest('button');if(!b||b.disabled||d.dataset.pdsDialogPhase==='closing')return;if(b.dataset.phase){if(phase===b.dataset.phase)return;phase=b.dataset.phase;draw();pickerChangeMotion(d,'body',phase==='time'?1:-1);d.querySelector(`[data-phase="${phase}"]`)?.focus();return}if(b.dataset.day){y=cy;m=cm;day=+b.dataset.day;draw();d.querySelector(`[data-day="${day}"]`)?.focus();return}if(b.dataset.hour!==undefined||b.dataset.minute!==undefined){let g=b.parentElement;g.querySelectorAll('button').forEach(a=>a.setAttribute('aria-pressed',a===b));if(b.dataset.hour!==undefined)hour=+b.dataset.hour;else minute=+b.dataset.minute;let strong=d.querySelectorAll('.clock-readout strong');strong[0].textContent=pad(hour);strong[1].textContent=pad(minute);d.querySelector('.picker-title p').textContent=hasDate?`${y} 年 ${m} 月 ${day} 日 · ${pad(hour)}:${pad(minute)}`:`${pad(hour)}:${pad(minute)} · 24 小時制`;return}switch(b.dataset.pick){case'prev':shift(-1);draw();pickerChangeMotion(d,'body',-1);d.querySelector('[data-pick=prev]')?.focus();break;case'next':shift(1);draw();pickerChangeMotion(d,'body',1);d.querySelector('[data-pick=next]')?.focus();break;case'year-prev':shift(-12);draw();pickerChangeMotion(d,'body',-1);d.querySelector('[data-pick=year-prev]')?.focus();break;case'year-next':shift(12);draw();pickerChangeMotion(d,'body',1);d.querySelector('[data-pick=year-next]')?.focus();break;case'today':if(validDay(now.getFullYear(),now.getMonth()+1,now.getDate())){y=cy=now.getFullYear();m=cm=now.getMonth()+1;day=now.getDate();draw()}break;case'clear':commit('');break;case'cancel':closeDialog(d);break;case'confirm':{let val=value(),probe=x.cloneNode();probe.value=val;if(!probe.checkValidity()){d.querySelector('.picker-error').textContent='日期或時間不在允許範圍內';return}commit(val);break}}};show()}
function enhance(root){registerRoot(root);for(const x of root.querySelectorAll('select,input[type=date],input[type=time],input[type=datetime-local]')){if(x.dataset.pdsNative==='true'||x.dataset.pdsEnhanced||(x.tagName==='SELECT'&&(x.multiple||x.size>1)))continue;const previous={hidden:x.hidden,tabIndex:x.tabIndex,ariaHidden:x.getAttribute('aria-hidden')};x.dataset.pdsEnhanced='true';x.hidden=true;x.tabIndex=-1;x.setAttribute('aria-hidden','true');let b=document.createElement('button');b.type='button';b.className='pds-field-trigger '+(x.classList.contains('tool')?'tool':'');b.dataset.pdsField=x.tagName==='SELECT'?'select':x.type;b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-expanded','false');b.setAttribute('aria-label',fieldLabel(x));b.innerHTML=`${x.tagName==='SELECT'?'':x.type==='time'?clockIcon:calIcon}<span></span>${chevron}`;let refresh=()=>{const nativeList=x.tagName==='SELECT'&&(x.multiple||x.size>1);b.querySelector('span').textContent=pretty(x);b.disabled=nativeList||x.matches(':disabled');b.style.display=nativeList?'none':'';x.hidden=nativeList?previous.hidden:true;x.tabIndex=nativeList?previous.tabIndex:-1;if(nativeList){if(previous.ariaHidden===null)x.removeAttribute('aria-hidden');else x.setAttribute('aria-hidden',previous.ariaHidden);}else x.setAttribute('aria-hidden','true');};refresh();x.after(b);listenOn(root,x,'change',refresh);listenOn(root,x,'input',refresh);const observer=typeof MutationObserver==='function'?new MutationObserver(()=>{refresh();const d=[...document.querySelectorAll('.pds-picker')].find(el=>el._pdsOwner===x);if(d)d._pdsClose?.(!b.disabled);}):null;observer?.observe(x,{attributes:true,childList:true,characterData:true,subtree:true,attributeFilter:['disabled','selected','value','label','multiple','size','min','max','step','required']});for(const ancestor of composedElements(x))if(ancestor.tagName==='FIELDSET')observer?.observe(ancestor,{attributes:true,attributeFilter:['disabled']});onDispose(root,()=>{observer?.disconnect();b.onclick=null;b.remove();x.hidden=previous.hidden;x.tabIndex=previous.tabIndex;if(previous.ariaHidden===null)x.removeAttribute('aria-hidden');else x.setAttribute('aria-hidden',previous.ariaHidden);delete x.dataset.pdsEnhanced;});b.onclick=e=>{e.preventDefault();const top=topDialog();if(x.matches(':disabled')||top&&(top.dataset.pdsDialogPhase==='closing'||!focusWithin(top,b)))return;x.tagName==='SELECT'?openSelect(x,b):openTemporal(x,b)};}
for(const x of root.querySelectorAll('input[list]')){const id=x.getAttribute('list'),list=root.querySelector(`#${CSS.escape(id)}`);if(!list)continue;let opts=[...list.options].map(o=>o.value);const listParent=list.parentNode,listNext=list.nextSibling,previousAutocomplete=x.getAttribute('aria-autocomplete');x.removeAttribute('list');list.remove();let panel=document.createElement('div');panel.className='pds-suggest';panel.hidden=true;x.after(panel);x.setAttribute('aria-autocomplete','list');onDispose(root,()=>{panel.remove();x.setAttribute('list',id);if(previousAutocomplete===null)x.removeAttribute('aria-autocomplete');else x.setAttribute('aria-autocomplete',previousAutocomplete);if(listParent)listParent.insertBefore(list,listNext?.parentNode===listParent?listNext:null)});function refresh(){const a=opts.filter(o=>o.toLowerCase().includes(x.value.toLowerCase()));panel.replaceChildren();a.forEach(v=>{let b=document.createElement('button');b.type='button';b.textContent=v;b.onpointerdown=e=>e.preventDefault();b.onclick=()=>{x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}));panel.hidden=true;x.focus()};panel.append(b)});panel.hidden=!a.length;}listenOn(root,x,'input',refresh);listenOn(root,x,'focus',refresh);listenOn(root,x,'blur',()=>{later(root,()=>{if(!panel.contains(document.activeElement))panel.hidden=true},150)});listenOn(root,x,'keydown',e=>{if(e.key==='Escape')panel.hidden=true;if(e.key==='ArrowDown'&&!panel.hidden){e.preventDefault();panel.querySelector('button')?.focus()}});listenOn(root,panel,'keydown',e=>{if(e.key==='Escape'){panel.hidden=true;x.focus()}})} }

// Real component motion mappings; do not advertise a motion if the example has no such trigger.
const motionById={
'button-primary':['press-depth','立體面板下壓；斜紋僅按下或選取時顯色'], 'button-secondary':['press','按壓與回彈'], 'button-outline':['fill','滑過或聚焦回饋；按下才出現底緣斜紋'], 'button-text':['underline','按下顯示斜紋；鍵盤聚焦保留外框延展'], 'button-icon':['press','圖示按壓回彈'], 'button-fab':['fan','展開操作時逐項扇出'], 'button-hold':['fill','依長按時間填滿'], 'button-loading':['loading','處理時顯示載入，完成後回到按鈕'], 'button-split':['unfold','選單展開'], 'button-danger':['modal','確認對話框進場'], 'segmented':['indicator','選取底板沿原位置滑移'], 'select':['picker','自訂選項面板進場'], 'multi-select':['unfold','複選選單展開'], 'radio':['select-pulse','選取圓點彈入'], 'checkbox':['check','選取勾記描繪'], 'switch':['toggle','滑塊平移'], 'navbar':['press','導覽按壓回饋'], 'sidebar':['collapse','側欄寬度過渡'], 'mega-menu':['fan','選單分項進場'], 'bottom-nav':['indicator','選取圖示回饋'], 'breadcrumb':['press','連結按壓'], 'toc':['press','定位選取回饋'], 'pagination':['indicator','頁碼選取底板滑移'], 'stepper':['fill','步驟節點更新'], 'language-switch':['picker','自訂語言選項面板'], 'input-text':['focus','焦點外框過渡'], 'search-box':['filter','搜尋結果更新'], 'autocomplete':['picker','自訂搜尋建議面板'], 'password-input':['press','切換顯示狀態'], 'otp-input':['focus','逐格輸入與焦點移動'], 'number-input':['press','加減操作回饋'], 'tag-input':['chip','標籤加入與移除'], 'textarea':['focus','焦點外框過渡'], 'date':['calendar','自訂月曆切換、日期選取'], 'time':['clock','自訂時分選擇'], 'datetime':['calendar','日期與時間雙頁籤面板'], 'date-range':['calendar','起訖日期選取與驗證'], 'file-upload':['focus','拖放目標強調'], 'range':['progress','滑桿數值跟隨'], 'multistep':['slide','步驟切換'], 'validation':['validation','成功／錯誤狀態'], 'accordion':['unfold','內容展開'], 'carousel':['slide','內容按方向切換'], 'lightbox':['modal','預覽浮層進場'], 'table':['reorder','排序列連續位移'], 'chip':['select-pulse','選取填色'], 'tree':['unfold','階層展開'], 'progress':['fill','真實輸入驅動進度'], 'progress-ring':['progress','輸入驅動圓環'], 'skeleton':['shimmer','載入紋理與內容替換'], 'spinner':['spin','可停止的載入循環'], 'toast':['rise','提示進場'], 'snackbar':['rise','復原提示進場'], 'alert':['dismiss','關閉狀態'], 'banner':['dismiss','公告關閉'], 'error-state':['loading','重試狀態'], 'modal':['modal','置中浮層進場'], 'drawer':['drawer','右側滑入'], 'bottom-sheet':['sheet','底部滑入'], 'popover':['unfold','氣泡選單展開'], 'tooltip':['focus','提示顯現'], 'context-menu':['unfold','操作選單展開'], 'theme-toggle':['theme','局部色彩過渡'], 'font-scale':['progress','字級即時更新'], 'reduced-motion':['reduce','切換降低動態'], 'command-palette':['modal','指令面板進場'],
'calendar-entry':['select-pulse','日期選取回饋'], 'partner-carousel':['slide','輪播內容切換'], 'announcement':['calendar','排程時間自訂選取'], 'culture-compare':['picker','來源自訂選取'], 'map-marker':['select-pulse','部落標記選取'], 'map-cluster':['fan','聚合點分散'], 'map-toolbar':['zoom','地圖縮放'], 'tribe-select':['picker','部落自訂選取'], 'map-sheet':['sheet','地圖面板展開'], 'track-list':['select-pulse','曲目選取'], 'queue':['reorder','曲目排序'], 'chapter-select':['indicator','章節選取'], 'dialect-compare':['press','方言操作回饋'], 'recording':['record','真實錄音開始／停止狀態'], 'flash-card':['flip','記憶卡翻面'], 'quiz':['validation','答題回饋'], 'spelling':['validation','拼寫回饋'], 'match':['picker','配對選取'], 'event-calendar':['select-pulse','日期選取回饋'], 'reading-progress':['fill','捲動位置驅動進度'], 'search-history':['dismiss','清除紀錄'], 'post':['like','按讚回彈'], 'comment-thread':['rise','新增留言進場'], 'reaction':['select-pulse','表情選取'], 'story':['fill','示範時間驅動進度'], 'chat':['rise','新訊息進場'], 'notification-center':['read','已讀狀態更新'], 'favorites':['dismiss','移除收藏'], 'faq':['unfold','問答展開'], 'feedback-form':['picker','表單選項'],
'workspace':['indicator','工作區選取'], 'block-editor':['rise','新區塊進場'], 'reorder':['reorder','項目位置過渡'], 'layout-picker':['indicator','版型切換'], 'preview-device':['resize','預覽尺寸過渡'], 'schedule':['calendar','排程時間選取'], 'role':['picker','角色自訂選取'], 'provider':['picker','供應商選取'], 'android-bottom':['indicator','底部頁籤切換'], 'android-sheet':['sheet','底部抽屜滑入'], 'android-pull':['refresh','手勢回饋'], 'android-snackbar':['rise','通知進場']};
const idsWithTabs=new Set(['tabs-underline','tabs-pill','tabs-card','tabs-icon','tabs-scroll','tabs-vertical']);
for(const x of items){let spec=idsWithTabs.has(x.id)?['indicator','頁籤指示器沿選取位置連續移動']:motionById[x.id];if(x.id.startsWith('card-'))spec=['corner-rise','卡片浮起；對角 SVG 局部依序展伸，文字保持固定於卡片內'];x.motion=spec?.[0]||null;x.motionNote=spec?.[1]||'靜態外觀或狀態示意；不宣稱專屬動效';}
function tabMotion(d,t,immediate=false){if(!d||!t||!t.isConnected)return;const tablist=t.closest('.u-tabs'),vertical=d.classList.contains('vertical');let indicator=tablist.querySelector('.pds-tab-indicator');if(!indicator){indicator=document.createElement('i');indicator.className='pds-tab-indicator';indicator.setAttribute('aria-hidden','true');tablist.prepend(indicator)}const r=t.getBoundingClientRect(),p=tablist.getBoundingClientRect(),top=r.top-p.top+tablist.scrollTop,left=r.left-p.left+tablist.scrollLeft;const next=vertical?{x:0,y:top,w:3,h:r.height}:{x:left+4,y:r.bottom-p.top+tablist.scrollTop-2,w:Math.max(8,r.width-8),h:2};const current=indicator.getBoundingClientRect(),previous=indicator._geometry?{x:current.left-p.left+tablist.scrollLeft,y:current.top-p.top+tablist.scrollTop,w:current.width,h:current.height}:null;indicator._pdsMotionHandle?.cancel();indicator.getAnimations().forEach(a=>{a.finished.catch(()=>{});a.cancel()});indicator.style.cssText=`left:${next.x}px;top:${next.y}px;width:${next.w}px;height:${next.h}px`;indicator._geometry=next;if(previous&&!immediate&&!reduced(d)&&previous.w>0&&previous.h>0)animate(indicator,[{transform:`translate(${previous.x-next.x}px,${previous.y-next.y}px) scale(${previous.w/next.w},${previous.h/next.h})`},{transform:'none'}],{duration:200});tablist._last=t;}
function captureRects(root){return new Map([...root.querySelectorAll('.u-row, tbody tr')].map(x=>[x,x.getBoundingClientRect()]))}
function runFlip(before){for(let [el,old] of before){if(!el.isConnected)continue;const r=el.getBoundingClientRect();if(old.x!==r.x||old.y!==r.y)animate(el,[{transform:`translate(${old.x-r.x}px,${old.y-r.y}px)`},{transform:'none'}],{duration:340})}}
function wireMotion(root){for(const frame of root.querySelectorAll('.pds-cultural-card,.pds-framed-avatar')){
  let handle;
  const play=()=>{
    if(reduced(frame))return;
    // A focus or hover must not restart an active explicit preview or its pause.
    const active=frame.getAnimations({subtree:true}).some(a=>a.id==='pds-depth-preview'&&(a.pdsHandle?['running','paused'].includes(a.pdsHandle.state):['running','paused','pending'].includes(a.playState)));
    if(active)return;
    handle?.cancel();const tracks=frameTracks(frame);
    if(tracks.length&&window.PDSMotionClock){handle=PDSMotionClock.trackAnimations(tracks,{element:frame});tracks.forEach(a=>a.pdsHandle=handle);}
  };
  listenOn(root,frame,'pointerenter',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')play();});
  listenOn(root,frame,'focusin',e=>{if(!e.relatedTarget||!frame.contains(e.relatedTarget))play();});
  onDispose(root,()=>handle?.cancel());
}root.querySelectorAll('[data-tab-demo]').forEach(d=>wireTabGeometry(root,d));listen(root,'click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.classList.contains('u-btn')&&!b.classList.contains('hold')&&b.dataset.act!=='dialog')animate(b,[{transform:'translateY(3px)'},{transform:'translateY(-1px)'},{transform:'none'}],{duration:240});if(b.dataset.tab!==undefined&&b.getAttribute('aria-selected')==='true'&&b.getAttribute('aria-disabled')!=='true'&&!controlledTabs.has(b.closest('[data-tab-demo]')))tabMotion(b.closest('[data-tab-demo]'),b);if(b.matches('[data-act=calendar],[data-act=chip],[data-act=quiz],[data-act=reaction],[data-act=like],[data-act=map],[data-act=track]'))animate(b,[{transform:'scale(.93)'},{transform:'scale(1.1)'},{transform:'none'}]);if(b.matches('[data-act=chat],[data-act=comment-add],[data-act=tag],[data-act=block]')){const el=root.querySelector('.chat-log > :last-child,.comments > :last-child,.tags > :last-child,.blocks > :last-child');animate(el,[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:340})}if(b.matches('[data-act=cluster]'))root.querySelectorAll('.cluster-pins span').forEach((x,i)=>animate(x,[{opacity:0,transform:'scale(.2)'},{opacity:1,transform:'none'}],{duration:350,delay:35*i}));if(b.matches('[data-act=undo-remove],[data-act=toast]'))animate(root.querySelector('.undo-message,.demo-status'),[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}]);});listen(root,'toggle',e=>{const el=e.target;if(el.tagName==='DETAILS'&&el.open){const ch=[...el.children].filter(x=>x.tagName!=='SUMMARY');ch.forEach((x,i)=>animate(x,[{opacity:0,transform:'translateY(-8px) scale(.97)'},{opacity:1,transform:'none'}],{duration:260,delay:Math.min(i,4)*35}))}},true);listen(root,'change',e=>{if(e.target.matches('input[type=checkbox], input[type=radio]'))animate(e.target,[{transform:'scale(.9)'},{transform:'scale(1.12)'},{transform:'none'}],{duration:220})});}

// Shared controlled tabs: the application owns selectedId and the panel's content.
const sharedTabVariants=new Set(['underline','pill','cardtabs','scrolltabs','vertical','segmented']);
function mountTabs(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {items:input,selectedId,variant='underline',label='內容分類',onSelect}=options||{};
  if(!Array.isArray(input)||input.length===0||input.length>100||!sharedTabVariants.has(variant)||typeof label!=='string'||typeof onSelect!=='function')throw new TypeError('Invalid shared tab options');
  const entries=input.map(x=>{
    if(!x||typeof x.id!=='string'||!x.id||typeof x.label!=='string'||!x.label.trim()||(x.disabled!==undefined&&typeof x.disabled!=='boolean'))throw new TypeError('Invalid tab entry');
    return {id:x.id,label:x.label,disabled:x.disabled===true};
  });
  if(new Set(entries.map(x=>x.id)).size!==entries.length)throw new RangeError('Duplicate tab ID');
  const index=entries.findIndex(x=>x.id===selectedId&&!x.disabled);
  if(index<0)throw new RangeError('Selected tab must be enabled');
  const root=document.createElement('div');root.className='pds-shared-tabs';root.dataset.pdsScope='';
  root.innerHTML=tabs(entries.map(x=>x.label),variant);
  const group=root.querySelector('[data-tab-demo]'),list=group.querySelector('[role=tablist]'),panel=group.querySelector('[role=tabpanel]');
  const buttons=[...list.querySelectorAll('[role=tab]')];
  list.setAttribute('aria-label',label);panel.replaceChildren();
  buttons.forEach((button,i)=>{button.disabled=entries[i].disabled;button.setAttribute('aria-selected',String(i===index));button.tabIndex=i===index?0:-1;});
  let selected=index,dead=false;
  controlledTabs.set(group,{root,request(tab){
    const next=buttons.indexOf(tab);
    if(!dead&&next>=0&&next!==selected&&!entries[next].disabled)onSelect(entries[next].id);
  }});
  host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    tabSemantics(root);wireTabGeometry(root,group);
    listenOn(root,list,'click',e=>tabClick(root,e,group));
    listenOn(root,list,'keydown',e=>tabKey(root,e,group));
    onDispose(root,()=>{dead=true;controlledTabs.delete(group);root.remove();});
  }
  catch(error){dispose(root);controlledTabs.delete(group);root.remove();throw error;}
  return {element:root,panel,get selectedId(){return entries[selected].id;},get disposed(){return dead;},
    setSelected(id){
      if(dead)return false;
      const next=entries.findIndex(x=>x.id===id&&!x.disabled);
      if(next<0)return false;if(next===selected)return true;
      if(!applyTabSelection(group,buttons[next]))return false;
      selected=next;tabMotion(group,buttons[next]);return true;
    },
    dispose(){if(!dead)dispose(root);}
  };
}
// Shared native button: application owns all asynchronous and toggle state.
const sharedButtonVariants=new Set(['primary','secondary','outline','ghost','danger','square']);
const sharedButtonIcons={search,plus,check};
function mountButton(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {variant='primary',icon,onAction}=options||{};
  if(!sharedButtonVariants.has(variant)||typeof onAction!=='function'||(variant==='square'?!Object.hasOwn(sharedButtonIcons,icon):icon!==undefined))throw new TypeError('Invalid button options');
  const toggled=options.pressed!==undefined;
  const fields=new Set(['label','disabled','busy',...(toggled?['pressed']:[])]);
  function validate(state){
    if(typeof state.label!=='string'||!state.label.trim()||typeof state.disabled!=='boolean'||typeof state.busy!=='boolean'||(toggled&&typeof state.pressed!=='boolean'))throw new TypeError('Invalid button state');
    return state;
  }
  let state=validate({label:options.label,disabled:options.disabled===undefined?false:options.disabled,busy:options.busy===undefined?false:options.busy,...(toggled?{pressed:options.pressed}:{})}),dead=false;
  const root=document.createElement('span');root.className='pds-shared-button';root.dataset.pdsScope='';
  root.innerHTML=buttonMarkup(variant==='square'?sharedButtonIcons[icon]:'',variant);
  const button=root.firstElementChild;
  function refresh(){
    button.setAttribute('aria-label',state.label);
    if(variant==='square')button.innerHTML=state.busy?'<span aria-hidden="true">…</span>':sharedButtonIcons[icon];
    else button.textContent=state.label+(state.busy?' …':'');
    button.disabled=state.disabled||state.busy;
    button.setAttribute('aria-busy',String(state.busy));
    if(toggled)button.setAttribute('aria-pressed',String(state.pressed));
    if(button.disabled)button.removeAttribute('data-pds-key-pressed');
  }
  refresh();host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    const clear=()=>button.removeAttribute('data-pds-key-pressed');
    listenOn(root,button,'click',e=>{if(!dead&&!button.matches(':disabled'))onAction(e);});
    listenOn(root,button,'keydown',e=>{if((e.key===' '||e.key==='Enter')&&!button.matches(':disabled'))button.setAttribute('data-pds-key-pressed','true');});
    listenOn(root,button,'keyup',clear);listenOn(root,button,'blur',clear);listenOn(root,window,'blur',clear);
    onDispose(root,()=>{dead=true;clear();root.remove();});
  }catch(error){dispose(root);root.remove();throw error;}
  return {element:root,button,get state(){return {...state};},get disposed(){return dead;},
    setState(patch){
      if(dead)return false;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!fields.has(k)))throw new TypeError('Invalid button patch');
      state=validate({...state,...patch});refresh();return true;
    },
    dispose(){if(!dead)dispose(root);}
  };
}
// Shared native text fields: the caller owns committed values, validation and network requests.
const sharedInputVariants=new Set(['text','search','textarea']);
let sharedInputSerial=0;
function mountInput(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {variant='text',onChange,maxLength,name,autocomplete}=options||{};
  if(!sharedInputVariants.has(variant)||typeof onChange!=='function'||(maxLength!==undefined&&(!Number.isSafeInteger(maxLength)||maxLength<1))||(name!==undefined&&typeof name!=='string')||(autocomplete!==undefined&&typeof autocomplete!=='string'))throw new TypeError('Invalid shared input options');
  const fields=new Set(['label','value','placeholder','hint','error','disabled','readOnly','required']);
  function validate(x){
    if(typeof x.label!=='string'||!x.label.trim()||['value','placeholder','hint','error'].some(k=>typeof x[k]!=='string')||['disabled','readOnly','required'].some(k=>typeof x[k]!=='boolean')||(maxLength!==undefined&&x.value.length>maxLength)||(/\r/.test(x.value)||(variant!=='textarea'&&/\n/.test(x.value))))throw new TypeError('Invalid shared input state');
    return x;
  }
  let state=validate({label:options.label,value:options.value,placeholder:options.placeholder??'',hint:options.hint??'',error:options.error??'',disabled:options.disabled??false,readOnly:options.readOnly??false,required:options.required??false}),dead=false,composing=false;
  const root=document.createElement('div');root.className='pds-shared-input u-field';root.dataset.pdsScope='';
  const title=document.createElement('label'),wrap=document.createElement('div'),field=document.createElement(variant==='textarea'?'textarea':'input'),hint=document.createElement('small'),error=document.createElement('small');
  let id;do{id='pds-shared-input-'+(++sharedInputSerial);}while(document.getElementById(id)||document.getElementById(id+'-hint')||document.getElementById(id+'-error'));
  title.htmlFor=id;field.id=id;field.className='u-input';wrap.className='pds-shared-input-control';hint.id=id+'-hint';error.id=id+'-error';hint.className='u-muted';error.className='pds-shared-input-error';
  if(variant==='textarea')field.rows=3;else field.type=variant;
  if(maxLength!==undefined)field.maxLength=maxLength;
  if(name!==undefined)field.name=name;
  if(autocomplete!==undefined)field.autocomplete=autocomplete;
  if(variant==='search'){const glyph=document.createElement('span');glyph.className='pds-shared-input-icon';glyph.setAttribute('aria-hidden','true');glyph.innerHTML=search;wrap.append(glyph);}
  wrap.append(field);root.append(title,wrap,hint,error);
  function refresh(){
    title.textContent=state.label;field.placeholder=state.placeholder;field.disabled=state.disabled;field.readOnly=state.readOnly;field.required=state.required;
    hint.textContent=state.hint;hint.hidden=!state.hint;error.textContent=state.error;error.hidden=!state.error;
    field.setAttribute('aria-invalid',String(!!state.error));
    const described=[state.hint&&hint.id,state.error&&error.id].filter(Boolean).join(' ');
    if(described)field.setAttribute('aria-describedby',described);else field.removeAttribute('aria-describedby');
    if(state.disabled||state.readOnly)composing=false;
    if(!composing&&field.value!==state.value)field.value=state.value;
  }
  function request(){
    if(dead||composing)return;
    const next=field.value;
    if(!state.disabled&&!state.readOnly&&next!==state.value&&(maxLength===undefined||next.length<=maxLength)){
      try{onChange(next);}finally{if(!dead)refresh();}
    }else refresh();
  }
  refresh();host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    listenOn(root,field,'compositionstart',()=>{if(!state.disabled&&!state.readOnly)composing=true;});
    listenOn(root,field,'compositionend',()=>{if(composing){composing=false;request();}});
    listenOn(root,field,'input',event=>{if(!event.isComposing)request();});
    listenOn(root,field,'blur',()=>{if(composing){composing=false;request();}});
    onDispose(root,()=>{dead=true;composing=false;root.remove();});
  }catch(error){dispose(root);root.remove();throw error;}
  return {element:root,field,get state(){return {...state};},get disposed(){return dead;},
    setState(patch){
      if(dead)return false;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!fields.has(k)))throw new TypeError('Invalid input patch');
      state=validate({...state,...patch});refresh();return true;
    },
    dispose(){if(!dead)dispose(root);}
  };
}
// Shared content card: application owns media, action, data, navigation and permissions.
const sharedCardVariants={image:'',horizontal:'horizontal',feature:'feature',person:'person',media:'media-tile',event:'event-tile'};
let sharedCardSerial=0;
function mountCard(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {variant='image',onAction}=options||{}, actionable=onAction!==undefined;
  if(!Object.hasOwn(sharedCardVariants,variant)||(actionable&&typeof onAction!=='function'))throw new TypeError('Invalid card options');
  const fields=new Set(['title','description',...(actionable?['actionLabel','busy','disabled']:[])]);
  function validate(x){
    if(typeof x.title!=='string'||!x.title.trim()||typeof x.description!=='string'||(actionable&&(typeof x.actionLabel!=='string'||!x.actionLabel.trim()||typeof x.busy!=='boolean'||typeof x.disabled!=='boolean')))throw new TypeError('Invalid card state');
    return x;
  }
  if(!actionable&&['actionLabel','busy','disabled'].some(k=>options[k]!==undefined))throw new TypeError('Action state requires onAction');
  let state=validate({title:options.title,description:options.description??'',...(actionable?{actionLabel:options.actionLabel,busy:options.busy??false,disabled:options.disabled??false}:{})}),dead=false;
  const template=document.createElement('template');
  template.innerHTML=cardFrame(sharedCardVariants[variant],'<div class="pds-card-media"></div>','<strong class="pds-card-title"></strong><small class="pds-card-description"></small>'+(actionable?buttonMarkup('','ghost'):''),'article');
  const root=template.content.firstElementChild;
  root.classList.add('pds-shared-card');root.dataset.pdsScope='';root.dataset.cardVariant=variant;
  const media=root.querySelector('.pds-card-media'),title=root.querySelector('.pds-card-title'),description=root.querySelector('.pds-card-description'),button=root.querySelector('button');
  let id;do{id='pds-shared-card-'+(++sharedCardSerial);}while(document.getElementById(id));
  title.id=id;root.setAttribute('aria-labelledby',id);
  function refresh(){
    title.textContent=state.title;description.textContent=state.description;description.hidden=!state.description;
    if(button){button.textContent=state.actionLabel+(state.busy?' …':'');button.setAttribute('aria-label',state.actionLabel);button.setAttribute('aria-busy',String(state.busy));button.disabled=state.busy||state.disabled;}
  }
  refresh();host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    if(button)listenOn(root,button,'click',event=>{if(!dead&&!button.disabled)onAction(event);});
    // Finite visual transitions use the existing scope and respect reduced motion.
    listenOn(root,root,'transitionrun',()=>captureMotion(root));
    onDispose(root,()=>{dead=true;root.remove();});
  }catch(error){dispose(root);root.remove();throw error;}
  return {element:root,media,button,get state(){return {...state};},get disposed(){return dead;},
    setState(patch){
      if(dead)return false;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!fields.has(k)))throw new TypeError('Invalid card patch');
      state=validate({...state,...patch});refresh();return true;
    },
    dispose(){if(!dead)dispose(root);}
  };
}
// Controlled native boolean selection: app owns accepted values and business effects.
const sharedSelectionVariants=new Set(['checkbox','switch']);
function mountSelection(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {variant='checkbox',onChange}=options||{};
  if(!sharedSelectionVariants.has(variant)||typeof onChange!=='function')throw new TypeError('Invalid selection options');
  const fields=new Set(['label','checked','disabled']);
  function validate(x){
    if(typeof x.label!=='string'||!x.label.trim()||typeof x.checked!=='boolean'||typeof x.disabled!=='boolean')throw new TypeError('Invalid selection state');
    return x;
  }
  let state=validate({label:options.label,checked:options.checked,disabled:options.disabled===undefined?false:options.disabled}),dead=false;
  const root=document.createElement('label'),field=document.createElement('input'),text=document.createElement('span');
  root.className='pds-shared-selection'+(variant==='switch'?' u-switch':'');
  root.dataset.pdsScope='';root.dataset.selectionVariant=variant;field.type='checkbox';
  root.append(field);
  if(variant==='switch'){
    field.setAttribute('role','switch');
    const track=document.createElement('i');track.setAttribute('aria-hidden','true');root.append(track);
  }
  root.append(text);
  function refresh(){
    text.textContent=state.label;field.disabled=state.disabled;
    field.defaultChecked=state.checked;field.checked=state.checked;
    root.dataset.disabled=String(state.disabled);
  }
  refresh();host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    listenOn(root,field,'change',()=>{
      if(dead)return;
      try{if(!field.matches(':disabled')&&field.checked!==state.checked)onChange(field.checked);}
      finally{if(!dead)refresh();}
    });
    onDispose(root,()=>{dead=true;root.remove();});
  }catch(error){dispose(root);root.remove();throw error;}
  return {element:root,field,get state(){return {...state};},get disposed(){return dead;},
    setState(patch){
      if(dead)return false;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!fields.has(k)))throw new TypeError('Invalid selection patch');
      state=validate({...state,...patch});refresh();return true;
    },
    dispose(){if(!dead)dispose(root);}
  };
}
// Controlled native radio group. Distinct semantics from boolean selection.
let sharedRadioSerial=0;
function mountRadioGroup(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {items,onChange}=options||{};
  if(!Array.isArray(items)||!items.length||typeof onChange!=='function')throw new TypeError('Invalid radio group options');
  const ids=new Set();
  const choices=items.map(item=>{
    if(!item||typeof item.id!=='string'||!item.id.trim()||ids.has(item.id)||typeof item.label!=='string'||!item.label.trim()||(item.disabled!==undefined&&typeof item.disabled!=='boolean'))throw new TypeError('Invalid radio item');
    ids.add(item.id);return {id:item.id,label:item.label,disabled:item.disabled??false};
  });
  const fields=new Set(['label','selectedId','disabled']);
  function validate(x){
    if(typeof x.label!=='string'||!x.label.trim()||(x.selectedId!==null&&!ids.has(x.selectedId))||typeof x.disabled!=='boolean')throw new TypeError('Invalid radio group state');
    return x;
  }
  let state=validate({label:options.label,selectedId:options.selectedId,disabled:options.disabled===undefined?false:options.disabled}),dead=false;
  const root=document.createElement('fieldset'),legend=document.createElement('legend');
  root.className='pds-shared-radio';root.dataset.pdsScope='';root.append(legend);
  let name;do{name='pds-shared-radio-'+(++sharedRadioSerial);}while(document.getElementsByName(name).length);
  const inputs=new Map();
  for(const item of choices){
    const row=document.createElement('label'),field=document.createElement('input'),text=document.createElement('span');
    row.className='pds-shared-selection';row.dataset.selectionVariant='radio';
    field.type='radio';field.name=name;field.value=item.id;field.disabled=item.disabled;
    text.textContent=item.label;row.append(field,text);root.append(row);inputs.set(item.id,field);
  }
  function refresh(){
    legend.textContent=state.label;root.disabled=state.disabled;
    for(const [id,field] of inputs){field.defaultChecked=id===state.selectedId;field.checked=id===state.selectedId;}
  }
  refresh();host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    for(const [id,field] of inputs)listenOn(root,field,'change',()=>{
      if(dead)return;
      try{if(!field.matches(':disabled')&&field.checked&&id!==state.selectedId)onChange(id);}
      finally{if(!dead)refresh();}
    });
    onDispose(root,()=>{dead=true;root.remove();});
  }catch(error){dispose(root);root.remove();throw error;}
  return {element:root,get state(){return {...state};},get disposed(){return dead;},
    setState(patch){
      if(dead)return false;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!fields.has(k)))throw new TypeError('Invalid radio group patch');
      state=validate({...state,...patch});refresh();return true;
    },
    dispose(){if(!dead)dispose(root);}
  };
}
// Native single-select: application owns accepted ID, validation and effects.
let sharedSelectSerial=0;
function mountSelect(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {items,onChange,name}=options||{};
  if(!Array.isArray(items)||!items.length||typeof onChange!=='function'||(name!==undefined&&typeof name!=='string'))throw new TypeError('Invalid select options');
  const ids=new Set();
  const choices=items.map(item=>{
    if(!item||typeof item.id!=='string'||!item.id.trim()||ids.has(item.id)||typeof item.label!=='string'||!item.label.trim()||(item.disabled!==undefined&&typeof item.disabled!=='boolean'))throw new TypeError('Invalid select item');
    ids.add(item.id);return {id:item.id,label:item.label,disabled:item.disabled??false};
  });
  const fields=new Set(['label','selectedId','placeholder','hint','error','required','disabled']);
  function validate(x){
    if(typeof x.label!=='string'||!x.label.trim()||(x.selectedId!==null&&!ids.has(x.selectedId))||['placeholder','hint','error'].some(k=>typeof x[k]!=='string')||!x.placeholder.trim()||['required','disabled'].some(k=>typeof x[k]!=='boolean'))throw new TypeError('Invalid select state');
    return x;
  }
  let state=validate({label:options.label,selectedId:options.selectedId,placeholder:options.placeholder??'請選擇',hint:options.hint??'',error:options.error??'',required:options.required??false,disabled:options.disabled??false}),dead=false;
  const root=document.createElement('div'),title=document.createElement('label'),field=document.createElement('select'),placeholder=document.createElement('option'),hint=document.createElement('small'),error=document.createElement('small');
  root.className='pds-shared-input pds-shared-select u-field';root.dataset.pdsScope='';
  let id;do{id='pds-shared-select-'+(++sharedSelectSerial);}while(document.getElementById(id)||document.getElementById(id+'-hint')||document.getElementById(id+'-error'));
  title.htmlFor=id;field.id=id;field.className='u-input';hint.id=id+'-hint';error.id=id+'-error';hint.className='u-muted';error.className='pds-shared-input-error';
  if(name!==undefined)field.name=name;
  placeholder.value='';field.append(placeholder);
  for(const item of choices){const opt=document.createElement('option');opt.value=item.id;opt.textContent=item.label;opt.disabled=item.disabled;field.append(opt);}
  root.append(title,field,hint,error);
  function refresh(){
    title.textContent=state.label;placeholder.textContent=state.placeholder;placeholder.disabled=state.required;
    field.required=state.required;field.disabled=state.disabled;
    hint.textContent=state.hint;hint.hidden=!state.hint;error.textContent=state.error;error.hidden=!state.error;
    field.setAttribute('aria-invalid',String(!!state.error));
    const described=[state.hint&&hint.id,state.error&&error.id].filter(Boolean).join(' ');
    if(described)field.setAttribute('aria-describedby',described);else field.removeAttribute('aria-describedby');
    const value=state.selectedId??'';
    for(const opt of field.options)opt.defaultSelected=opt.value===value;
    field.value=value;
  }
  refresh();host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    listenOn(root,field,'change',()=>{
      if(dead)return;
      const next=field.value===''?null:field.value;
      try{if(!field.matches(':disabled')&&field.selectedOptions.length===1&&!field.selectedOptions[0].disabled&&next!==state.selectedId)onChange(next);}
      finally{if(!dead)refresh();}
    });
    onDispose(root,()=>{dead=true;root.remove();});
  }catch(error){dispose(root);root.remove();throw error;}
  return {element:root,field,get state(){return {...state};},get disposed(){return dead;},
    setState(patch){
      if(dead)return false;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!fields.has(k)))throw new TypeError('Invalid select patch');
      state=validate({...state,...patch});refresh();return true;
    },
    dispose(){if(!dead)dispose(root);}
  };
}
// Controlled checkbox disclosure. Application owns accepted selection and validation.
function mountMultiSelect(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {items,onChange,name}=options||{};
  if(!Array.isArray(items)||!items.length||typeof onChange!=='function'||(name!==undefined&&typeof name!=='string'))throw new TypeError('Invalid multi-select options');
  const ids=new Set(),choices=items.map(item=>{
    if(!item||typeof item.id!=='string'||!item.id.trim()||ids.has(item.id)||typeof item.label!=='string'||!item.label.trim()||(item.disabled!==undefined&&typeof item.disabled!=='boolean'))throw new TypeError('Invalid multi-select item');
    ids.add(item.id);return {id:item.id,label:item.label,disabled:item.disabled??false};
  });
  const keys=new Set(['label','selectedIds','disabled','hint','error']);
  function validate(x){
    if(typeof x.label!=='string'||!x.label.trim()||!Array.isArray(x.selectedIds)||new Set(x.selectedIds).size!==x.selectedIds.length||x.selectedIds.some(id=>!ids.has(id))||typeof x.disabled!=='boolean'||typeof x.hint!=='string'||typeof x.error!=='string')throw new TypeError('Invalid multi-select state');
    return {...x,selectedIds:choices.filter(c=>x.selectedIds.includes(c.id)).map(c=>c.id)};
  }
  let state=validate({label:options.label,selectedIds:options.selectedIds,disabled:options.disabled??false,hint:options.hint??'',error:options.error??''}),dead=false;
  const root=document.createElement('details'),summary=document.createElement('summary'),group=document.createElement('fieldset'),legend=document.createElement('legend'),hint=document.createElement('small'),error=document.createElement('small'),clear=document.createElement('button');
  root.className='pds-shared-multi';root.dataset.pdsScope='';
  let id;do{id='pds-shared-multi-'+(++sharedSelectSerial);}while(document.getElementById(id+'-hint')||document.getElementById(id+'-error'));
  summary.className='u-btn outline';group.className='pds-shared-radio';group.append(legend);
  hint.id=id+'-hint';hint.className='u-muted';error.id=id+'-error';error.className='pds-shared-input-error';
  clear.type='button';clear.className='u-btn ghost';clear.textContent='清除可選項目';
  const inputs=new Map();
  for(const item of choices){
    const row=document.createElement('label'),field=document.createElement('input'),text=document.createElement('span');
    row.className='pds-shared-selection';row.dataset.selectionVariant='checkbox';
    field.type='checkbox';field.value=item.id;field.disabled=item.disabled;if(name!==undefined)field.name=name;
    text.textContent=item.label;row.append(field,text);group.append(row);inputs.set(item.id,field);
  }
  group.append(clear);root.append(summary,hint,error,group);
  function refresh(){
    summary.textContent=state.label+' · '+state.selectedIds.length+' 項';legend.textContent=state.label;group.disabled=state.disabled;
    root.dataset.disabled=String(state.disabled);
    hint.textContent=state.hint;hint.hidden=!state.hint;error.textContent=state.error;error.hidden=!state.error;
    const described=[state.hint&&hint.id,state.error&&error.id].filter(Boolean).join(' ');
    if(described){summary.setAttribute('aria-describedby',described);group.setAttribute('aria-describedby',described);}else{summary.removeAttribute('aria-describedby');group.removeAttribute('aria-describedby');}
    group.setAttribute('aria-invalid',String(!!state.error));
    for(const [id,field] of inputs){field.defaultChecked=state.selectedIds.includes(id);field.checked=field.defaultChecked;}
    clear.disabled=state.disabled||!choices.some(c=>!c.disabled&&state.selectedIds.includes(c.id));
  }
  function intent(next){try{if(!state.disabled&&!dead&&(next.length!==state.selectedIds.length||next.some((id,i)=>id!==state.selectedIds[i])))onChange([...next]);}finally{if(!dead)refresh();}}
  refresh();host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    for(const [id,field] of inputs)listenOn(root,field,'change',()=>{
      if(dead)return;
      if(field.matches(':disabled')){refresh();return;}
      const next=choices.filter(c=>c.id===id?field.checked:state.selectedIds.includes(c.id)).map(c=>c.id);
      intent(next);
    });
    listenOn(root,clear,'click',()=>{if(!clear.disabled)intent(choices.filter(c=>c.disabled&&state.selectedIds.includes(c.id)).map(c=>c.id));});
    onDispose(root,()=>{dead=true;root.remove();});
  }catch(error){dispose(root);root.remove();throw error;}
  return {element:root,get state(){return {...state,selectedIds:[...state.selectedIds]};},get disposed(){return dead;},
    setState(patch){
      if(dead)return false;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!keys.has(k)))throw new TypeError('Invalid multi-select patch');
      state=validate({...state,...patch});refresh();return true;
    },dispose(){if(!dead)dispose(root);}
  };
}

// Controlled civil dates: no UTC conversion or implicit network/validation policy.
let sharedDateSerial=0;
function mountDateField(host,options){
  if(!host||host.nodeType!==1||!host.isConnected)throw new TypeError('A connected mount element is required');
  const {variant='single',onChange,startName,endName}=options||{};
  if(!['single','range'].includes(variant)||typeof onChange!=='function'||[startName,endName].some(x=>x!==undefined&&typeof x!=='string'))throw new TypeError('Invalid date options');
  const keys=new Set(['label','startLabel','endLabel','start','end','min','max','hint','error','disabled','required','readOnly']);
  const validDate=s=>{
    if(s==='')return true;
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const [y,m,d]=s.split('-').map(Number);
    const leap=y%4===0&&(y%100!==0||y%400===0);
    return y>=1&&m>=1&&m<=12&&d>=1&&d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
  };
  const allowed=(v,x)=>validDate(v)&&(!v||((!x.min||v>=x.min)&&(!x.max||v<=x.max)));
  const validRange=x=>allowed(x.start,x)&&allowed(x.end,x)&&(!x.start||!x.end||x.start<=x.end)&&(variant==='range'||x.end==='');
  function validate(x){
    if(['label','startLabel','endLabel'].some(k=>typeof x[k]!=='string'||!x[k].trim())||['hint','error'].some(k=>typeof x[k]!=='string')||['disabled','required','readOnly'].some(k=>typeof x[k]!=='boolean')||!validDate(x.min)||!validDate(x.max)||(x.min&&x.max&&x.min>x.max)||!validRange(x))throw new TypeError('Invalid date state');
    return x;
  }
  let state=validate({label:options.label,startLabel:options.startLabel??'起日',endLabel:options.endLabel??'迄日',start:options.start,end:options.end??'',min:options.min??'',max:options.max??'',hint:options.hint??'',error:options.error??'',disabled:options.disabled??false,required:options.required??false,readOnly:options.readOnly??false}),dead=false,localError='';
  const root=document.createElement('fieldset'),legend=document.createElement('legend'),wrap=document.createElement('div'),hint=document.createElement('small'),error=document.createElement('small');
  root.className='pds-shared-date';root.dataset.pdsScope='';wrap.className='pds-shared-date-fields';
  let id;do{id='pds-shared-date-'+(++sharedDateSerial);}while(['-start','-end','-hint','-error'].some(s=>document.getElementById(id+s)));
  hint.id=id+'-hint';hint.className='u-muted';error.id=id+'-error';error.className='pds-shared-input-error';error.setAttribute('role','status');
  const fields={};
  for(const key of variant==='range'?['start','end']:['start']){
    const row=document.createElement('div'),label=document.createElement('label'),field=document.createElement('input');
    row.className='u-field';label.htmlFor=field.id=id+'-'+key;field.type='date';field.dataset.pdsNative='true';field.className='u-input';
    const name=key==='start'?startName:endName;if(name!==undefined)field.name=name;
    row.append(label,field);wrap.append(row);fields[key]={field,label};
  }
  root.append(legend,wrap,hint,error);
  function refresh(){
    legend.textContent=state.label;root.disabled=state.disabled;
    const msg=state.error||localError;
    hint.textContent=state.hint;hint.hidden=!state.hint;error.textContent=msg;error.hidden=!msg;
    const described=[state.hint&&hint.id,msg&&error.id].filter(Boolean).join(' ');
    for(const [key,{field,label}] of Object.entries(fields)){
      label.textContent=variant==='single'?state.label:key==='start'?state.startLabel:state.endLabel;
      field.min=key==='end'&&state.start?state.start:state.min;
      field.max=key==='start'&&state.end?state.end:state.max;
      field.required=state.required;field.readOnly=state.readOnly;
      field.defaultValue=state[key];field.value=state[key];field.setAttribute('aria-invalid',String(!!msg));
      if(described)field.setAttribute('aria-describedby',described);else field.removeAttribute('aria-describedby');
    }
  }
  refresh();host.append(root);
  try{
    registerRoot(root);lifetimes.get(root).bound=true;
    for(const [key,{field}] of Object.entries(fields))listenOn(root,field,'change',()=>{
      if(dead)return;
      const next={...state,[key]:field.value};localError='';
      try{
        if(field.matches(':disabled')||state.readOnly)return;
        if(field.validity.badInput||!validRange(next)){localError='日期不合法或超出允許的起訖範圍';return;}
        if(next[key]!==state[key])onChange({start:next.start,end:next.end});
      }finally{if(!dead)refresh();}
    });
    onDispose(root,()=>{dead=true;root.remove();});
  }catch(e){dispose(root);root.remove();throw e;}
  return {element:root,startField:fields.start.field,endField:fields.end?.field??null,get state(){return {...state};},get disposed(){return dead;},
    setState(patch){
      if(dead)return false;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!keys.has(k)))throw new TypeError('Invalid date patch');
      state=validate({...state,...patch});localError='';refresh();return true;
    },dispose(){if(!dead)dispose(root);}
  };
}
window.PDSComponents={items,bind,enhance,dispose,mountTabs,mountButton,mountInput,mountCard,mountSelection,mountRadioGroup,mountSelect,mountMultiSelect,mountDateField,markup:(id)=>items.find(x=>x.id===id)?.render()};
const entryTypes={"timeline": "sequence", "bento": "panel", "masonry": "panel", "quote": "panel", "badge": "panel", "avatar-group": "sequence", "kpi": "panel", "bar-chart": "chart", "line-chart": "chart", "ring-chart": "chart", "empty-state": "panel", "hero": "panel", "curation": "panel", "citation": "panel", "album": "panel", "mini-player": "panel", "word-card": "panel", "sentence-player": "panel", "registration": "panel", "news-card": "panel", "post-editor": "panel", "conversation-list": "sequence", "attachment-preview": "panel", "profile": "panel", "passkey": "panel", "device-approval": "panel", "session-expired": "panel", "system-status": "panel", "dashboard": "chart", "rich-text": "panel", "media-picker": "panel", "crop": "panel", "review-queue": "sequence", "publish-flow": "sequence", "version-diff": "panel", "rbac": "panel", "batch": "sequence", "import": "panel", "export": "panel", "duplicate": "panel", "audio-text": "panel", "jobs": "sequence", "resource-monitor": "chart", "service-health": "panel", "quota": "chart", "deployment": "sequence", "logs": "sequence", "audit": "sequence", "conflict": "panel", "android-top": "panel", "android-permission": "panel", "android-settings": "panel", "android-onboarding": "panel", "android-offline": "panel", "android-splash": "panel"};
function frameTracks(root,speed=1){const result=[];const nodes=[...root.querySelectorAll('.pds-corner,.pds-avatar-bead')];for(let i=0;i<nodes.length;i++){const n=nodes[i];let frames=n.matches('.pds-corner')?[{opacity:.15,scale:'.55'},{opacity:1,scale:'1.08',offset:.68},{opacity:1,scale:'1'}]:[{opacity:.35,scale:'.55'},{opacity:1,scale:'1.22',offset:.62},{opacity:1,scale:'1'}];const a=n.animate(frames,{duration:Math.round((n.matches('.pds-corner')?420:320)/speed),delay:Math.min(i,18)*30/speed,easing:'cubic-bezier(.22,.8,.25,1)'});a.id='pds-depth-preview';capturedAnimations.add(a);result.push(a);}return result;}
function previewDepth(root,id,speed=1){if(!root||!Number.isFinite(speed)||speed<=0)return [];root._pdsPreviewHandle?.cancel();root._pdsPreviewHandle=null;const previous=root.getAnimations({subtree:true}).filter(a=>a.id==='pds-depth-preview');new Set(previous.map(a=>a.pdsHandle).filter(Boolean)).forEach(h=>h.cancel());previous.forEach(a=>{capturedAnimations.delete(a);a.finished.catch(()=>{});a.cancel()});if(reduced(root))return [];const frames=frameTracks(root,speed);if(frames.length){if(window.PDSMotionClock){frames.pdsHandle=PDSMotionClock.trackAnimations(frames,{element:root});root._pdsPreviewHandle=frames.pdsHandle;frames.forEach(a=>a.pdsHandle=frames.pdsHandle);}return frames;}let nodes=[];const t=entryTypes[id];if(t==='chart'){nodes=[...root.querySelectorAll('.u-bars span,.u-ring,.u-chart path.trace')];}else if(t==='sequence'){nodes=[...root.querySelectorAll('.u-row,.timeline > *,tr,.u-content-card,.stepper > *, .mini-avatar')].filter(x=>x.getBoundingClientRect().height).slice(0,10);}else if(t==='panel'){nodes=[...root.children].filter(x=>!x.matches('script,style,dialog,[hidden]')).slice(0,6);}if(!nodes.length)nodes=[...root.children].filter(x=>!x.matches('script,style,dialog,[hidden]')).slice(0,6);const result=[];for(let i=0;i<nodes.length;i++){const n=nodes[i];if(!n.getBoundingClientRect().height)continue;let frames=n.matches('.u-bars span')?[{transform:'scaleY(.08)'},{transform:'scaleY(1)'}]:n.matches('.trace')?[{strokeDasharray:'1',strokeDashoffset:'1'},{strokeDasharray:'1',strokeDashoffset:'0'}]:[{opacity:.15,transform:'translateY(8px)'},{opacity:1,transform:'translateY(-1px)'},{opacity:1,transform:'none'}];const a=n.animate(frames,{duration:Math.round(420/speed),delay:Math.min(i,6)*35/speed,easing:'cubic-bezier(.22,.8,.25,1)'});a.id='pds-depth-preview';capturedAnimations.add(a);result.push(a)}if(window.PDSMotionClock&&result.length){result.pdsHandle=PDSMotionClock.trackAnimations(result,{element:root});root._pdsPreviewHandle=result.pdsHandle;result.forEach(a=>a.pdsHandle=result.pdsHandle);}return result;}
window.PDSComponents.previewDepth=previewDepth;
for(const id of ['avatar-group','profile']){const x=items.find(x=>x.id===id);x.motion='avatar-rim';x.motionNote='頭像外圈 SVG 結粒依序隆起；中心頭像固定。';}
for(const x of items){if(entryTypes[x.id]&&!['avatar-group','profile'].includes(x.id)){x.motionNote='立體呈現：'+(entryTypes[x.id]==='chart'?'圖表填充／描線':entryTypes[x.id]==='sequence'?'內容列依序進場':'面板由低位浮起')+'；僅本機展示，不等於正式服務。';x.motion='depth-entry';}}

for(const x of items){const spec={album:['media-selection','專輯選取與真實播放狀態'], 'track-list':['media-selection','選取底緣斜紋與實際音紋'], 'mini-player':['media-selection','展開收合保留媒體節點'],queue:['queue-flip','實際排序位移與連播'], 'chapter-select':['chapter-seek','章節跳轉與真實時間高亮'], 'word-card':['audio-wave','核實音源由應用層提供，示範播放真實 PCM'], 'sentence-player':['sentence-active','逐筆高亮、連播、循環與音紋']}[x.id];if(spec){x.motion=spec[0];x.motionNote=spec[1]+'；深淺模式、降低動態。'}}
// V2.6: controlled presentation adapters; no map engine, network or account writes.
const businessInstances=new WeakMap();
const samplePoints=[{id:'a',name:'示範點位 A',description:'示意資料 · 無真實座標',x:24,y:44},{id:'b',name:'示範點位 B',description:'示意資料 · 無真實座標',x:55,y:65},{id:'c',name:'示範點位 C',description:'示意資料 · 無真實座標',x:79,y:40}];
const sampleGroup=[{id:'d',name:'示範群組 D',description:'示意資料',x:40,y:38},{id:'e',name:'示範群組 E',description:'示意資料',x:61,y:37},{id:'f',name:'示範群組 F',description:'示意資料',x:52,y:70}];
const bounded=(x,lo,hi,otherwise=lo)=>typeof x==='number'&&Number.isFinite(x)?Math.max(lo,Math.min(hi,x)):otherwise;
const actionButton=(text,action,extra='')=>`<button type="button" class="u-btn secondary pds-biz-action" data-biz="${action}" ${extra}>${text}</button>`;
function createBusiness(host,kind,markup){
 if(!host||!host.isConnected)throw new TypeError('Mount host must be connected');businessInstances.get(host)?.dispose();
 const panel=document.createElement('section');panel.className='pds-business pds-business-'+kind;panel.innerHTML=markup;host.replaceChildren(panel);registerRoot(panel);
 const clear=()=>panel.querySelectorAll('[data-pds-key-pressed]').forEach(b=>b.removeAttribute('data-pds-key-pressed'));listen(panel,'keydown',e=>{if((e.key===' '||e.key==='Enter')&&e.target.matches('.u-btn:not(:disabled)'))e.target.setAttribute('data-pds-key-pressed','true')},true);listen(panel,'keyup',clear,true);listen(panel,'focusout',clear,true);listenOn(panel,window,'blur',clear);onDispose(panel,clear);
 let disposed=false;const api={element:panel,dispose(){if(disposed)return;disposed=true;dispose(panel);panel.remove();if(businessInstances.get(host)===api)businessInstances.delete(host)}};businessInstances.set(host,api);onDispose(panel,()=>{if(businessInstances.get(host)===api)businessInstances.delete(host)});return api;
}
function notifyBusiness(panel,callback,detail){panel.dispatchEvent(new CustomEvent('pds:business-action',{detail,bubbles:true,composed:true}));callback?.(detail);}
// Retain the previous pin's red/blue/gold palette and teardrop silhouette at UI scale.
// No extra motif or external SVG ID is introduced, avoiding ID collisions in a map.
const uiPin=`<svg class="pds-pin-vector" viewBox="0 0 44 50" aria-hidden="true"><ellipse cx="22" cy="44" rx="13" ry="3.5" fill="currentColor" opacity=".21"/><ellipse class="pds-pin-ripple" cx="22" cy="44" rx="11" ry="3.5" fill="none" stroke="#3c59be" stroke-width="1.5" opacity="0"/><g class="pds-pin-body"><path d="M22 43C11 31 5 23 5 17a17 17 0 1 1 34 0C39 26 32 34 22 43Z" fill="#74232d" transform="translate(1.5 2)"/><path d="M22 43C11 31 5 23 5 17a17 17 0 1 1 34 0C39 26 32 34 22 43Z" fill="#BC3338" stroke="#8e2430"/><path d="M8 17a14 14 0 0 1 25-9" fill="none" stroke="#ffd3bd" stroke-width="1.8" stroke-linecap="round"/><circle cx="22" cy="17" r="11" fill="#24242e"/><circle cx="22" cy="17" r="7.5" fill="#f2bd46"/><circle cx="22" cy="17" r="4" fill="#3c59be"/><path d="M11 25l4 5M29 30l4-5" stroke="#fff7e8" stroke-linecap="round" stroke-dasharray="1 3" stroke-width="1.4"/></g></svg>`;
const demoBasemap=`<svg class="pds-demo-basemap" viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="360" height="220" fill="var(--pds-demo-land)"/><path d="M0 0H130L100 48 42 69 0 125ZM360 80L284 95 251 157 285 220H360Z" fill="var(--pds-demo-park)"/><g fill="none" stroke="var(--pds-demo-water)" stroke-width="8"><path d="M-15 161Q75 96 150 143T375 50"/></g><g fill="none" stroke="var(--pds-demo-road-edge)" stroke-width="12" stroke-linecap="round"><path d="M-10 55Q107 60 170 112T370 139M70 -10Q95 80 65 115T93 230M275 -5Q215 75 247 120T210 235"/></g><g fill="none" stroke="var(--pds-demo-road)" stroke-width="8" stroke-linecap="round"><path d="M-10 55Q107 60 170 112T370 139M70 -10Q95 80 65 115T93 230M275 -5Q215 75 247 120T210 235"/></g><g stroke="var(--pds-demo-road)" stroke-width="3" fill="none"><path d="M0 191L70 178 174 201 280 188 360 195M133 0L143 46 211 61 235 20M160 111L176 197M249 126L350 104"/></g></svg>`;
function mountMapUI(host,options={}){
 const demo=options.demo===true,layout=options.layout||'marker';
 const api=createBusiness(host,'map',`<div class="pds-biz-kicker">${demo?'抽象地圖・非實際地理位置':'地圖介面圖層'}</div><div class="pds-map-surface ${demo?'is-demo':''}">${demo?demoBasemap:''}<div class="pds-map-markers" aria-label="地圖標記"></div><div class="pds-map-tools">${actionButton('＋','zoom-in','aria-label="放大地圖"')}${actionButton('−','zoom-out','aria-label="縮小地圖"')}${actionButton('圖層','layer','aria-label="切換地圖圖層" aria-expanded="false"')}${actionButton('定位','locate','aria-label="回到定位"')}</div><div class="pds-map-layers" hidden role="group" aria-label="地圖圖層">${actionButton('一般','normal','aria-pressed="true"')}${actionButton('地形示意','terrain','aria-pressed="false"')}</div><div class="pds-map-caption"></div></div><div class="pds-map-summary"><button class="pds-map-grip" data-biz="sheet" type="button" aria-expanded="false" aria-label="展開點位資訊"><span></span></button><div class="pds-map-summary-title"><strong data-map-title>選取地圖標記</strong>${actionButton('關閉','clear','aria-label="清除選取" hidden')}</div><p data-map-desc hidden></p></div><small class="pds-biz-status" role="status"></small>`);
 const p=api.element,canvas=p.querySelector('.pds-map-surface'),layer=p.querySelector('.pds-map-markers'),summary=p.querySelector('.pds-map-summary'),status=p.querySelector('[role=status]'),layers=p.querySelector('.pds-map-layers');
 let state={points:demo?(layout==='cluster'?[]:samplePoints):[],clusters:demo&&layout==='cluster'?[{id:'group',count:3,x:51,y:52}]:[],selectedId:null,zoom:1,layer:'normal',...options.state},expanded=layout==='sheet',layerOpen=false,dragY=null;
 const controls=new Map();const announce=s=>status.textContent=s;
 function valid(items,cluster){return (Array.isArray(items)?items:[]).filter(x=>x&&typeof x.id==='string'&&typeof x.x==='number'&&Number.isFinite(x.x)&&typeof x.y==='number'&&Number.isFinite(x.y)&&x.x>=0&&x.x<=100&&x.y>=0&&x.y<=100&&(!cluster||Number.isInteger(x.count)&&x.count>0)).slice(0,250)}
 function projected(v,axis){return demo?bounded(50+(v-50)*state.zoom,axis==='y'?27:13,axis==='y'?88:86):v}
 function panelUpdate(){const entry=valid(state.points,false).find(x=>x.id===state.selectedId);p.querySelector('[data-map-title]').textContent=entry?String(entry.name||entry.id):'選取地圖標記';const d=p.querySelector('[data-map-desc]');d.textContent=entry?String(entry.description||''):'';d.hidden=!entry||!expanded;p.querySelector('[data-biz=clear]').hidden=!entry;p.querySelector('[data-biz=sheet]').setAttribute('aria-expanded',String(!!entry&&expanded));summary.dataset.expanded=String(!!entry&&expanded);p.querySelector('[data-biz=sheet]').disabled=!entry;}
 function render(from=null){
  state.zoom=bounded(state.zoom,.75,2,1);const wanted=new Set();
  const data=[...valid(state.points,false).map(x=>({kind:'point',x})),...valid(state.clusters,true).map(x=>({kind:'cluster',x}))];
  data.forEach(({kind,x},i)=>{const key=kind+':'+x.id;if(wanted.has(key))return;wanted.add(key);let b=controls.get(key);const fresh=!b;if(fresh){b=document.createElement('button');b.type='button';b.className=kind==='point'?'pds-map-point':'pds-map-cluster';b.dataset.biz=kind;b.dataset.id=x.id;b.innerHTML=kind==='point'?uiPin:'<span></span>';layer.append(b);controls.set(key,b)}b.style.left=projected(x.x)+'%';b.style.top=projected(x.y,'y')+'%';b.setAttribute('aria-label',kind==='point'?String(x.name||x.id):`${x.count} 個點位，展開聚合`);if(kind==='point')b.setAttribute('aria-pressed',String(x.id===state.selectedId));else b.firstElementChild.textContent=String(x.count);if(fresh&&from){const dx=(from.x-projected(x.x))*layer.clientWidth/100,dy=(from.y-projected(x.y,'y'))*layer.clientHeight/100;animate(b,[{translate:`${dx}px ${dy}px`,opacity:.25,scale:'.5'},{translate:'0px 0px',opacity:1,scale:'1.12',offset:.72},{translate:'0px 0px',scale:'1'}],{duration:390,delay:i*30})}});
  for(const [key,b] of controls)if(!wanted.has(key)){window.PDSMotionClock?.cleanup(b);b.remove();controls.delete(key)}
  canvas.dataset.layer=state.layer==='terrain'?'terrain':'normal';layers.hidden=!layerOpen;p.querySelector('[data-biz=layer]').setAttribute('aria-expanded',String(layerOpen));p.querySelector('[data-biz=normal]').setAttribute('aria-pressed',String(canvas.dataset.layer==='normal'));p.querySelector('[data-biz=terrain]').setAttribute('aria-pressed',String(canvas.dataset.layer==='terrain'));p.querySelector('.pds-map-caption').textContent=demo?`示意比例 ${state.zoom.toFixed(2)}×`:'位置由應用層提供';p.querySelector('[data-biz=zoom-in]').disabled=demo&&state.zoom>=2;p.querySelector('[data-biz=zoom-out]').disabled=demo&&state.zoom<=.75;panelUpdate();
 }
 function selectPoint(id,b){const detail={type:'map-select',id};if(demo){state.selectedId=id;expanded=true;panelUpdate();for(const x of controls.values())if(x.dataset.biz==='point')x.setAttribute('aria-pressed',String(x.dataset.id===id));announce('已選取 '+(valid(state.points,false).find(x=>x.id===id)?.name||id));}animate(b.querySelector('.pds-pin-body'),[{transform:'translateY(-15px)'},{transform:'translateY(2px)',offset:.58},{transform:'translateY(-4px)',offset:.78},{transform:'none'}],{duration:440});animate(b.querySelector('.pds-pin-ripple'),[{opacity:.85,scale:'.7'},{opacity:0,scale:'1.7'}],{duration:520});if(demo)animate(summary,[{transform:'translateY(9px)',opacity:.7},{transform:'none',opacity:1}],{duration:220});notifyBusiness(p,options.onAction,detail);}
 listen(p,'click',e=>{const b=e.target.closest('[data-biz]');if(!b||b.disabled)return;const a=b.dataset.biz,id=b.dataset.id;if(a==='point'){selectPoint(id,b);return}if(a==='cluster'){if(demo){const x=valid(state.clusters,true).find(x=>x.id===id);if(x){state.clusters=[];state.points=sampleGroup;render({x:projected(x.x),y:projected(x.y,'y')});controls.values().next().value?.focus({preventScroll:true});announce('示範群組已展開，共 3 個點位')}}notifyBusiness(p,options.onAction,{type:'map-expand',id});return}if(a==='layer'){layerOpen=!layerOpen;render();if(layerOpen){animate(layers,[{opacity:0,translate:'0px -5px'},{opacity:1,translate:'0px 0px'}],{duration:180});layers.querySelector('button')?.focus()}return}if(a==='normal'||a==='terrain'){if(demo)state.layer=a;layerOpen=false;render();p.querySelector('[data-biz=layer]').focus();notifyBusiness(p,options.onAction,{type:'map-layer',layer:a});return}if(a==='sheet'){expanded=!expanded;panelUpdate();if(expanded)animate(summary,[{translate:'0px 8px',opacity:.7},{translate:'0px 0px',opacity:1}],{duration:220});return}if(a==='clear'){if(demo){const old=state.selectedId;state.selectedId=null;render();controls.get('point:'+old)?.focus({preventScroll:true})}notifyBusiness(p,options.onAction,{type:'map-clear'});return}if(a==='locate'){if(demo){state.zoom=1;state.selectedId=null;state.points=layout==='cluster'?[]:samplePoints;state.clusters=layout==='cluster'?[{id:'group',count:3,x:51,y:52}]:[];render();announce('已回到示意初始位置，未請求定位權限')}notifyBusiness(p,options.onAction,{type:'map-locate'});return}if(a==='zoom-in'||a==='zoom-out'){if(demo){const old=state.zoom;state.zoom=bounded(old+(a==='zoom-in'?.25:-.25),.75,2);const rects=new Map([...controls.values()].map(x=>[x,x.getBoundingClientRect()]));render();for(const [node,r]of rects){const n=node.getBoundingClientRect();animate(node,[{translate:`${r.x-n.x}px ${r.y-n.y}px`},{translate:'0px 0px'}],{duration:250})}}notifyBusiness(p,options.onAction,{type:'map-zoom',direction:a==='zoom-in'?1:-1});}});
 listen(p,'keydown',e=>{if(e.key==='Escape'&&layerOpen){layerOpen=false;render();p.querySelector('[data-biz=layer]').focus();e.preventDefault();e.stopPropagation()}});
 const grip=p.querySelector('[data-biz=sheet]');listenOn(p,grip,'pointerdown',e=>{dragY=e.clientY;grip.setPointerCapture?.(e.pointerId)});listenOn(p,grip,'pointercancel',()=>dragY=null);listenOn(p,grip,'pointerup',e=>{if(dragY!==null&&Math.abs(e.clientY-dragY)>24){expanded=e.clientY<dragY;panelUpdate();grip.dataset.dragged='true';later(p,()=>delete grip.dataset.dragged,80)}dragY=null});listenOn(p,grip,'click',e=>{if(grip.dataset.dragged){e.stopPropagation();delete grip.dataset.dragged}});
 api.update=next=>{state={...state,...next};if(!valid(state.points,false).some(x=>x.id===state.selectedId))state.selectedId=null;else expanded=true;render()};api.getState=()=>({...state});render();return api;
}
const reactionDefs=[['support','支持','M5 12l4 4L19 6'],['thanks','感謝','M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4'],['like','喜歡','M12 21C6 17 2 13 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 5-4 9-10 13Z'],['fun','有趣','M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M7 14q5 6 10 0M8 8v1M16 8v1']];
function mountReactionUI(host,options={}){
 const demo=options.demo===true,api=createBusiness(host,'reaction',`<div class="pds-biz-kicker">${demo?'本機表情示範':'表情回應'}</div><div class="pds-reaction-grid">${reactionDefs.map(([id,label,path])=>`<button type="button" class="u-btn secondary pds-react" data-react="${id}" aria-pressed="false"><span class="pds-react-icon">${ico(path)}</span><span>${label}</span><b>0</b></button>`).join('')}</div><div class="pds-biz-status" role="status">尚未回應</div>`),p=api.element;let selected=null,counts={};
 function render(){for(const [id,label]of reactionDefs){const b=p.querySelector('[data-react='+id+']'),n=bounded(counts[id],0,Number.MAX_SAFE_INTEGER,0);b.setAttribute('aria-pressed',String(id===selected));b.querySelector('b').textContent=String(Math.floor(n));b.setAttribute('aria-label',`${label}，${Math.floor(n)} 則回應${id===selected?'，已選取':''}`)}p.querySelector('[role=status]').textContent=selected?'目前回應：'+reactionDefs.find(x=>x[0]===selected)[1]:'尚未回應'}
 api.update=next=>{if('counts'in next)counts={...next.counts};if('selected'in next)selected=reactionDefs.some(x=>x[0]===next.selected)?next.selected:null;render()};api.getState=()=>({counts:{...counts},selected});
 listen(p,'click',e=>{const b=e.target.closest('[data-react]');if(!b)return;const next=b.dataset.react===selected?null:b.dataset.react;if(demo){if(selected)counts[selected]=Math.max(0,(counts[selected]||0)-1);if(next)counts[next]=(counts[next]||0)+1;selected=next;render()}animate(b.querySelector('.pds-react-icon'),[{scale:'.72',rotate:'-7deg'},{scale:'1.25',rotate:'5deg',offset:.55},{scale:'1',rotate:'0deg'}],{duration:350});notifyBusiness(p,options.onAction,{type:'reaction-change',selected:next})});api.update(options.state||{});return api;
}
function mountStoryUI(host,options={}){
 const demo=options.demo===true;const stories=(Array.isArray(options.stories)?options.stories:demo?[{id:'s1',title:'文化內容預覽',body:'本機示範，非文化事實或正式貼文。',durationMs:4000},{id:'s2',title:'活動資訊預覽',body:'可切換、暫停及重新播放。',durationMs:4000},{id:'s3',title:'影音典藏預覽',body:'僅展示限時動態操作。',durationMs:4000}]:[]).filter(s=>s&&typeof s.id==='string').slice(0,50).map(s=>({id:s.id,title:String(s.title||''),body:String(s.body||''),durationMs:bounded(s.durationMs,1000,60000,4000)}));
 const api=createBusiness(host,'story',`<div class="pds-biz-kicker">${demo?'限時動態・本機示範':'限時動態'}</div><div class="pds-story-rings" aria-label="限時動態列表"></div><div class="pds-story-frame"><div class="pds-story-progress" role="group" aria-label="動態進度"></div><div class="pds-story-content"><small>PINUYUMAYAN.TW</small><strong></strong><p></p></div><div class="pds-story-controls">${actionButton('上一則','prev')}${actionButton('播放','play')}${actionButton('下一則','next')}</div></div><small class="pds-biz-status" role="status"></small>`),p=api.element,frame=p.querySelector('.pds-story-frame'),content=p.querySelector('.pds-story-content'),rings=p.querySelector('.pds-story-rings'),bars=p.querySelector('.pds-story-progress'),status=p.querySelector('[role=status]'),playButton=p.querySelector('[data-biz=play]');let idx=0,elapsed=0,playing=false,stop=null,held=false,seen=new Set(),lastPaint=-1;
 stories.forEach((s,i)=>{let b=document.createElement('button');b.type='button';b.className='pds-story-ring';b.dataset.story=String(i);b.innerHTML=`<span class="pds-story-rim" aria-hidden="true"><i></i></span><span>${esc(s.title||`動態 ${i+1}`)}</span>`;rings.append(b);let bar=document.createElement('div');bar.className='pds-story-segment';bar.innerHTML='<i></i>';bars.append(bar)});
 function progress(force=false){if(!stories.length)return;const fraction=Math.min(1,elapsed/stories[idx].durationMs),reducedNow=reduced(p);if(!force&&reducedNow&&Math.floor(fraction*10)===lastPaint)return;lastPaint=Math.floor(fraction*10);[...bars.children].forEach((b,i)=>b.firstElementChild.style.transform=`scaleX(${i<idx?1:i===idx?fraction:0})`)}
 function stopClock(){if(stop){stop();stop=null}}function setPlaying(v){playing=!!v&&stories.length>0&&!!window.PDSMotionClock;stopClock();playButton.textContent=playing?'暫停':'播放';playButton.setAttribute('aria-pressed',String(playing));status.textContent=stories.length?`第 ${idx+1}／${stories.length} 則 · ${playing?'播放中':'已暫停'}`:'尚無動態';if(playing)stop=PDSMotionClock.subscribe(f=>{if(!held){elapsed+=f.deltaMs;if(elapsed>=stories[idx].durationMs){seen.add(stories[idx].id);notifyBusiness(p,options.onAction,{type:'story-complete',id:stories[idx].id});if(idx+1<stories.length){idx++;elapsed=0;render(true);notifyBusiness(p,options.onAction,{type:'story-select',id:stories[idx].id})}else{elapsed=stories[idx].durationMs;setPlaying(false);render(false)}}progress()}},{element:frame,essential:true,maxFps:60})}
 function render(motion){const s=stories[idx];content.querySelector('strong').textContent=s?.title||'尚無限時動態';content.querySelector('p').textContent=s?.body||'有公開資料時才會顯示。';frame.dataset.story=String(idx%3);[...rings.children].forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===idx));b.dataset.seen=String(seen.has(stories[i].id))});playButton.disabled=!s||!window.PDSMotionClock;p.querySelector('[data-biz=prev]').disabled=!s||idx===0;p.querySelector('[data-biz=next]').disabled=!s||idx===stories.length-1;progress(true);status.textContent=s?`第 ${idx+1}／${stories.length} 則 · ${playing?'播放中':'已暫停'}`:'尚無動態';if(motion)animate(content,[{opacity:.3,translate:'14px 0px'},{opacity:1,translate:'0px 0px'}],{duration:260});}
 function choose(n){if(!stories[n])return;idx=n;elapsed=0;held=false;render(true);notifyBusiness(p,options.onAction,{type:'story-select',id:stories[idx].id})}
 listen(p,'click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.story!==undefined){choose(+b.dataset.story);return}if(b.dataset.biz==='play'){if(!playing&&elapsed>=stories[idx].durationMs)elapsed=0;setPlaying(!playing);progress(true)}else if(b.dataset.biz==='prev')choose(idx-1);else if(b.dataset.biz==='next')choose(idx+1)});
 listenOn(p,content,'pointerdown',e=>{held=true;content.setPointerCapture?.(e.pointerId)});for(const name of ['pointerup','pointercancel','lostpointercapture'])listenOn(p,content,name,()=>held=false);listen(p,'keydown',e=>{if(e.key==='ArrowLeft'&&idx>0){choose(idx-1);e.preventDefault()}if(e.key==='ArrowRight'&&idx<stories.length-1){choose(idx+1);e.preventDefault()}});onDispose(p,stopClock);api.getState=()=>({index:idx,id:stories[idx]?.id,elapsedMs:elapsed,playing,seen:[...seen]});api.pause=()=>setPlaying(false);render(false);return api;
}
function mountCommentUI(host,options={}){
 const demo=options.demo===true,api=createBusiness(host,'comment',`<div class="pds-biz-kicker">${demo?'留言串・本機示範':'留言串'}</div><div class="pds-comment-list" aria-label="留言"></div><form class="pds-comment-form"><label>留言內容<textarea class="u-input" rows="2" maxlength="300" required placeholder="輸入留言"></textarea></label><div class="pds-comment-actions"><small>0 / 300</small><button type="submit" class="u-btn primary" disabled>送出留言</button></div></form><small class="pds-biz-status" role="status"></small>`),p=api.element,list=p.querySelector('.pds-comment-list'),form=p.querySelector('form'),input=form.querySelector('textarea'),send=form.querySelector('button'),status=p.querySelector('[role=status]');let entries=demo?[{id:'c1',author:'示範帳號',body:'這裡可以新增本機留言。'}]:[],seq=0,pending=false;
 const refresh=()=>{form.querySelector('small').textContent=`${input.value.length} / 300`;send.disabled=pending||!input.value.trim();send.setAttribute('aria-busy',String(pending));send.textContent=pending?'處理中…':'送出留言'};
 function append(entry){const row=document.createElement('article');row.className='pds-comment-row';row.dataset.commentId=String(entry.id);const strong=document.createElement('strong'),body=document.createElement('p');strong.textContent=String(entry.author||'');body.textContent=String(entry.body||'');row.append(strong,body);list.append(row);return row}
 function render(){list.replaceChildren();entries.forEach(append);if(!entries.length){const n=document.createElement('p');n.textContent='尚無留言';n.className='pds-biz-status';list.append(n)}refresh()}
 api.update=next=>{if(Array.isArray(next.entries))entries=next.entries.filter(x=>x&&typeof x.id==='string').slice(0,200);if('pending'in next)pending=!!next.pending;if(next.clearDraft)input.value='';if('message'in next)status.textContent=String(next.message||'');render()};api.getState=()=>({entries:[...entries],draft:input.value,pending});function closeVoice(){voice?.dispose();voice=null;voiceArea.hidden=true;refresh()}listen(p,'click',e=>{const b=e.target.closest('[data-biz]');if(!b||b.disabled)return;if(b.dataset.biz==='voice-open'&&permitted()&&!pending&&!voice){voiceArea.hidden=false;voice=mountPractice(voiceArea.querySelector('[data-voice-mount]'),{voiceOnly:true,onState:s=>voiceArea.querySelector('[data-biz=voice-attach]').disabled=!s.hasRecording});refresh()}else if(b.dataset.biz==='voice-close'){closeVoice()}else if(b.dataset.biz==='voice-attach'&&voice&&permitted()&&!pending){const recording=voice.getRecording();if(recording){const ext=recording.type.includes('ogg')?'ogg':recording.type.includes('mp4')?'m4a':'webm';if(box.add([new File([recording],'語音訊息.'+ext,{type:recording.type})]))closeVoice()}}});listenOn(p,input,'input',refresh);listenOn(p,form,'submit',e=>{e.preventDefault();e.stopPropagation();const body=input.value.trim();if(!body||pending||body.length>300)return;if(demo){const item={id:'local-'+(++seq),author:'本機示範',body};entries.push(item);const row=append(item);animate(row,[{opacity:0,translate:'0px 12px'},{opacity:1,translate:'0px 0px'}],{duration:270});input.value='';refresh();status.textContent='已新增本機留言，未傳送至伺服器'}else{pending=true;refresh();status.textContent='等待應用程式回覆'}notifyBusiness(p,options.onAction,{type:'comment-submit',body})});api.update(options.state||{});return api;
}
function bindBusiness(root){for(const host of root.querySelectorAll('[data-pds-business]')){if(businessInstances.has(host))continue;const kind=host.dataset.pdsBusiness;const api=kind.startsWith('map-')?mountMapUI(host,{demo:true,layout:kind.slice(4)}):kind==='reaction'?mountReactionUI(host,{demo:true}):kind==='story'?mountStoryUI(host,{demo:true}):kind==='comment'?mountCommentUI(host,{demo:true}):null;if(api)onDispose(root,()=>api.dispose())}}
window.PDSBusiness={mountMap:mountMapUI,mountReaction:mountReactionUI,mountStory:mountStoryUI,mountComment:mountCommentUI};

{const x=items.find(x=>x.id==='map-marker');x.motion='map-pin-land';x.motionNote='圖釘局部落地回彈與定位波紋；深淺模式、降低動態。';}
{const x=items.find(x=>x.id==='map-cluster');x.motion='map-cluster-spread';x.motionNote='既有聚合位置向個別標記分散，正式點位由應用層提供；深淺模式、降低動態。';}
{const x=items.find(x=>x.id==='map-toolbar');x.motion='map-zoom';x.motionNote='縮放時圖釘連續位移、圖層面板展開；深淺模式、降低動態。';}
{const x=items.find(x=>x.id==='map-sheet');x.motion='map-sheet';x.motionNote='摘要面板局部浮入，拖動握把或點擊收展；深淺模式、降低動態。';}
{const x=items.find(x=>x.id==='reaction');x.motion='reaction-rebound';x.motionNote='圖示局部回彈、選取狀態同步；深淺模式、降低動態。';}
{const x=items.find(x=>x.id==='story');x.motion='story-progress';x.motionNote='共用時脈驅動進度，切換內容滑入；深淺模式、降低動態。';}
{const x=items.find(x=>x.id==='comment-thread');x.motion='comment-rise';x.motionNote='新增留言局部進場、保留輸入及處理中狀態；深淺模式、降低動態。';}
// V2.7: controlled CMS and system-state presentation. No remote requests or RBAC decisions.
const cmsStates={draft:'草稿',pending:'待審核',approved:'已核准',returned:'退回補正',published:'已發布',archived:'已封存'};
const cmsLabels={submit:'送交審核',approve:'核准',return:'退回補正',publish:'發布',archive:'封存選取'};
const transitions={draft:{submit:'pending'},returned:{submit:'pending'},pending:{approve:'approved',return:'returned'},approved:{publish:'published'}};
const demoRecords=[{id:'a',name:'示範文化文章 A',status:'draft',revision:'v1',value:36},{id:'b',name:'示範族語內容 B',status:'pending',revision:'v2',value:82},{id:'c',name:'示範影音內容 C',status:'approved',revision:'v3',value:54},{id:'d',name:'示範活動內容 D',status:'returned',revision:'v1',value:20},{id:'e',name:'示範新聞內容 E',status:'published',revision:'v4',value:67}];
const cloneRecord=r=>({...r,allowedActions:Array.isArray(r.allowedActions)?[...r.allowedActions]:[]});
function normalizeCMSRows(rows){const found=new Set();return (Array.isArray(rows)?rows:[]).filter(r=>r&&typeof r.id==='string'&&r.id.length&&!found.has(r.id)&&(found.add(r.id),true)).map(r=>({id:r.id,name:String(r.name??'未命名'),revision:String(r.revision??''),status:Object.hasOwn(cmsStates,r.status)?r.status:'unknown',value:Number.isFinite(r.value)?r.value:0,allowedActions:Array.isArray(r.allowedActions)?r.allowedActions.filter(a=>Object.hasOwn(cmsLabels,a)):[]}))}
let cmsRequestSeq=0;
function cmsRequest(kind,records,reason=''){return {type:'cms-action',requestId:'pds-cms-'+(++cmsRequestSeq),action:kind,records:records.map(r=>({id:r.id,revision:r.revision})),reason}}
const cmsFingerprint=r=>r?JSON.stringify([r.id,r.revision,r.status,r.name,r.value,[...new Set(r.allowedActions)].sort()]):null;
// Explicit outcomes are accepted only as a complete, exact receipt for this request.
// Legacy whole-batch receipts remain compatible. No optimistic state transitions.
function cmsOutcomes(result,request){
 if(!Object.hasOwn(result,'outcomes'))return null;
 if(!Array.isArray(result.outcomes)||result.outcomes.length!==request.records.length)return false;
 const expected=new Map(request.records.map(r=>[r.id,r.revision])),seen=new Set(),out=[];
 for(const row of result.outcomes){
  if(!row||!expected.has(row.id)||seen.has(row.id)||row.revision!==expected.get(row.id)||!['succeeded','failed','conflict'].includes(row.status))return false;
  seen.add(row.id);out.push({id:row.id,revision:row.revision,status:row.status,message:typeof row.message==='string'?row.message:''});
 }
 return out;
}
function cmsBadge(n,status){n.className='u-badge '+({approved:'good',published:'good',pending:'warn',returned:'bad'}[status]||'');n.textContent=cmsStates[status]||'未知'}
function cmsNotice(panel,callback,detail){try{notifyBusiness(panel,callback,detail)}catch(e){return false}return true}
function cmsEligible(record,action,demo){return !!record&&(action==='archive'?Object.hasOwn(cmsStates,record.status)&&record.status!=='archived':!!transitions[record.status]?.[action])&&(demo||(record.revision.trim().length>0&&record.allowedActions.includes(action)))}
function mountCMSList(host,options={}){
 const demo=options.demo===true,remote=!demo&&typeof options.onPageRequest==='function',filterLabels={all:'全部',...cmsStates,unknown:'未知'};
 const api=createBusiness(host,'cms-list',`<div class="pds-biz-kicker">${demo?'本機示範 · 非正式管理資料':remote?'CMS · 伺服器分頁':'CMS · 應用層提供資料'}</div>
 <label class="pds-cms-search">搜尋名稱<input class="u-input" type="search" placeholder="搜尋資料" autocomplete="off"></label>
 <fieldset class="pds-cms-filters"><legend>資料狀態</legend><div class="pds-cms-filter-grid">${Object.entries(filterLabels).map(([id,label])=>`<button type="button" class="u-btn secondary pds-biz-action" data-cms-filter="${id}" aria-pressed="false"><span>${label}</span><small data-cms-filter-count>0</small></button>`).join('')}</div></fieldset>
 <details class="pds-cms-results" hidden><summary data-cms-result-summary></summary><ul data-cms-result-list></ul></details><div class="pds-cms-toolbar"><span data-cms-count aria-live="polite"></span>${actionButton('封存選取','cms-archive')} ${actionButton('清除選取','cms-clear')}</div>
 <div class="pds-cms-selection-note" hidden><span data-cms-hidden></span>${actionButton('清除篩選外選取','cms-prune')}</div>
 <div class="pds-cms-table-wrap"><table class="u-table pds-cms-table"><thead><tr><th scope="col"><label class="pds-cms-check-hit"><input type="checkbox" data-cms-all aria-label="選取本頁全部資料"></label></th><th scope="col" aria-sort="none">${actionButton('名稱 ↕','cms-name')}</th><th scope="col" aria-sort="none">${actionButton('數值 ↕','cms-value')}</th><th scope="col">狀態</th></tr></thead><tbody></tbody></table></div><div data-cms-empty hidden>沒有符合的資料</div>${remote?`<div class="pds-cms-page-state" data-cms-page-state role="status" aria-live="polite"><span></span></div><div class="pds-cms-toolbar pds-cms-remote-tools">${actionButton('重新整理','cms-refresh')}${actionButton('回第一頁','cms-first')}</div>`:''}
 <div class="pds-cms-toolbar">${actionButton('上一頁','cms-prev')}<span data-cms-page></span>${actionButton('下一頁','cms-next')}</div>
 <div class="pds-cms-confirm" hidden><strong>確認封存選取資料？</strong><span data-cms-confirm-summary></span><ul data-cms-confirm-list></ul><p>確認後交由既有應用程式核對權限與版本，不直接操作伺服器。</p>${actionButton('確認封存','cms-confirm')}${actionButton('取消','cms-cancel')}</div><div class="pds-biz-status" role="status" aria-live="polite"></div>`),p=api.element;
 const q=p.querySelector('input[type=search]'),body=p.querySelector('tbody'),all=p.querySelector('[data-cms-all]'),status=p.querySelector('.pds-biz-status'),confirm=p.querySelector('.pds-cms-confirm');
 const filters=[...p.querySelectorAll('[data-cms-filter]')],note=p.querySelector('.pds-cms-selection-note'),pageState=p.querySelector('[data-cms-page-state]');
 let rows=remote?[]:normalizeCMSRows(options.rows??(demo?demoRecords:[])),selected=new Set(),sort='value',direction=0,page=0,pending=null,proposed=null,alive=true,rowsEpoch=0,pendingEpoch=0,lastOutcomes=[];
 let pageRequest=null,pageTotal=null,pagePhase=remote?'loading':'local',pageMessage='',composing=false,lastQuery=null;
 const blockedRevisions=new Map(),results=p.querySelector('.pds-cms-results');
 const isBlocked=r=>blockedRevisions.get(r.id)===r.revision;
 function showOutcomes(outcomes,names){
  lastOutcomes=outcomes.map(r=>({...r}));results.hidden=!outcomes.length;results.open=!!outcomes.length;
  const counts={succeeded:0,failed:0,conflict:0};
  const list=results.querySelector('[data-cms-result-list]');list.replaceChildren();
  for(const row of outcomes){
   counts[row.status]++;const n=document.createElement('li');
   n.textContent=(names.get(row.id)||row.id)+'：'+({succeeded:'成功',failed:'失敗',conflict:'版本衝突'}[row.status])+(row.message?' · '+row.message:'');list.append(n);
  }
  results.querySelector('[data-cms-result-summary]').textContent='成功 '+counts.succeeded+' 筆 · 失敗 '+counts.failed+' 筆 · 版本衝突 '+counts.conflict+' 筆';
 }
 let statusFilter=Object.hasOwn(filterLabels,options.statusFilter)?options.statusFilter:'all';
 const size=Number.isInteger(options.pageSize)?Math.max(1,Math.min(50,options.pageSize)):3,nodes=new Map();
 const buttons=Object.fromEntries([...p.querySelectorAll('[data-biz]')].map(b=>[b.dataset.biz,b]));
 const focus=()=>p.getRootNode()?.activeElement||document.activeElement;
 const matchingNames=()=>{if(remote)return rows;const value=q.value.trim().toLocaleLowerCase();return rows.filter(r=>r.name.toLocaleLowerCase().includes(value));};
 function filtered(named=matchingNames()){
  if(remote)return [...named];
  let arr=statusFilter==='all'?[...named]:named.filter(r=>r.status===statusFilter);
  if(direction)arr.sort((a,b)=>direction*(sort==='value'?a.value-b.value:a.name.localeCompare(b.name,'zh-Hant')));
  return arr;
 }
 function selection(arr=filtered()){
  const ids=new Set(arr.map(r=>r.id)),pick=rows.filter(r=>selected.has(r.id)),hidden=pick.filter(r=>!ids.has(r.id)).length;
  return {ids,pick,hidden,allowed:(!remote||!composing)&&!!pick.length&&!hidden&&pick.every(r=>!isBlocked(r)&&cmsEligible(r,'archive',demo))&&(demo||!!options.onAction)};
 }
 function render(motion=false){
  const named=matchingNames(),arr=filtered(named),sel=selection(arr),counts={all:named.length};
  for(const r of named)counts[r.status]=(counts[r.status]||0)+1;
  if(!remote)page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(arr.length/size)-1)));
  const visible=remote?arr:arr.slice(page*size,page*size+size),visibleIds=new Set(visible.map(r=>r.id)),old=new Map([...body.children].map(n=>[n.dataset.id,n.getBoundingClientRect()])),focused=focus()?.dataset?.cmsRow;
  // Keep only the mounted page's DOM. Selection and data are independent of rows' DOM identity.
  for(const [id,node] of nodes)if(!visibleIds.has(id)){node._pdsMotionHandle?.cancel();node.remove();nodes.delete(id);}
  for(const [i,r] of visible.entries()){
   let n=nodes.get(r.id);
   if(!n){n=document.createElement('tr');n.dataset.id=r.id;n.innerHTML='<td><label class="pds-cms-check-hit"><input type="checkbox"></label></td><td><span data-cms-name></span><small data-cms-revision></small></td><td data-cms-value></td><td><span></span></td>';nodes.set(r.id,n);}
   const box=n.querySelector('input');box.dataset.cmsRow=r.id;box.setAttribute('aria-label','選取 '+r.name);box.checked=selected.has(r.id);box.disabled=!!pending||!!proposed||(remote&&composing)||isBlocked(r);n.dataset.selected=String(box.checked);
   n.querySelector('[data-cms-name]').textContent=r.name;n.querySelector('[data-cms-revision]').textContent=r.revision;n.querySelector('[data-cms-value]').textContent=r.value;cmsBadge(n.lastElementChild.firstElementChild,r.status);
   if(body.children[i]!==n)body.insertBefore(n,body.children[i]||null);
  }
  if(motion)for(const n of body.children){const a=old.get(n.dataset.id),b=n.getBoundingClientRect();if(a&&Math.abs(a.top-b.top)>1)animate(n,[{transform:`translateY(${a.top-b.top}px)`},{transform:'translateY(0px)'}],{duration:260});else if(!a)animate(n,[{opacity:0,translate:'0px 6px'},{opacity:1,translate:'0px 0px'}],{duration:210});}
  if(focused&&focus()===document.body)nodes.get(focused)?.querySelector('input')?.focus({preventScroll:true});
  const selectable=visible.filter(r=>!isBlocked(r)),count=selectable.filter(r=>selected.has(r.id)).length;all.checked=!!selectable.length&&count===selectable.length;all.indeterminate=count>0&&count<selectable.length;all.disabled=!!pending||!!proposed||(remote&&composing)||!selectable.length;
  buttons['cms-archive'].disabled=!!pending||!!proposed||!sel.allowed;buttons['cms-clear'].disabled=!!pending||!!proposed||!selected.size;
  buttons['cms-prune'].disabled=!!pending||!!proposed||!sel.hidden;note.hidden=!sel.hidden;
  note.querySelector('[data-cms-hidden]').textContent=`有 ${sel.hidden} 筆選取不在目前篩選結果；先清除或恢復篩選，才能批次封存。`;
  for(const button of filters){const id=button.dataset.cmsFilter;button.setAttribute('aria-pressed',String(id===statusFilter));button.disabled=!!proposed||(remote&&!!pending);const n=button.querySelector('[data-cms-filter-count]');n.hidden=remote;n.textContent=remote?'':String(counts[id]||0);button.setAttribute('aria-label',remote?filterLabels[id]:filterLabels[id]+'，'+(counts[id]||0)+' 筆');}
  buttons['cms-prev'].disabled=page===0||!!proposed||(remote&&(!!pending||pagePhase!=='ready'));buttons['cms-next'].disabled=(page+1)*size>=(remote?(pageTotal??0):arr.length)||!!proposed||(remote&&(!!pending||pagePhase!=='ready'));q.disabled=!!proposed||(remote&&!!pending);
  for(const k of ['name','value']){buttons['cms-'+k].disabled=!!proposed||(remote&&!!pending);buttons['cms-'+k].closest('th').setAttribute('aria-sort',sort===k&&direction?(direction===1?'ascending':'descending'):'none');}
  if(remote){
   p.querySelector('[data-cms-count]').textContent='已選 '+selected.size+' 筆'+(pageTotal===null?'':' · 共 '+pageTotal+' 筆');
   p.querySelector('[data-cms-page]').textContent=pageTotal===null?'第 '+(page+1)+' 頁':(page+1)+' / '+Math.max(1,Math.ceil(pageTotal/size));
   p.querySelector('[data-cms-empty]').hidden=pagePhase!=='ready'||arr.length>0;
   const phaseChanged=pageState.dataset.phase!==pagePhase;pageState.hidden=pagePhase==='ready';pageState.dataset.phase=pagePhase;pageState.firstElementChild.textContent=pageMessage;
   if(phaseChanged&&!pageState.hidden){pageState._pdsMotionHandle?.cancel();animate(pageState,[{opacity:.65,translate:'0px 4px'},{opacity:1,translate:'0px 0px'}],{duration:180});}
   buttons['cms-refresh'].disabled=!!pending||!!proposed;buttons['cms-refresh'].textContent=pagePhase==='error'?'再試一次':'重新整理';
   buttons['cms-first'].disabled=page===0||!!pending||!!proposed;
  }else{
   p.querySelector('[data-cms-count]').textContent='已選 '+selected.size+' 筆 · 共 '+arr.length+' 筆';p.querySelector('[data-cms-page]').textContent=(page+1)+' / '+Math.max(1,Math.ceil(arr.length/size));p.querySelector('[data-cms-empty]').hidden=arr.length>0;
  }
  confirm.hidden=!proposed;const list=confirm.querySelector('[data-cms-confirm-list]');list.replaceChildren();
  if(proposed){
   confirm.querySelector('[data-cms-confirm-summary]').textContent=`將封存 ${proposed.records.length} 筆資料`;
   const byId=new Map(rows.map(r=>[r.id,r]));
   for(const record of proposed.records.slice(0,5)){const item=document.createElement('li');item.textContent=byId.get(record.id)?.name||record.id;list.append(item);}
   if(proposed.records.length>5){const item=document.createElement('li');item.textContent=`另有 ${proposed.records.length-5} 筆`;list.append(item);}
  }
  p.setAttribute('aria-busy',String(!!pending||(remote&&pagePhase==='loading')));
 }
 // A new authoritative revision, status, identity label, value or action set
 // invalidates the user's previous selection; identical rows preserve it.
 function replaceRows(next){
  const previous=new Map(rows.map(r=>[r.id,cmsFingerprint(r)]));rows=normalizeCMSRows(next);const current=new Map(rows.map(r=>[r.id,cmsFingerprint(r)])),before=selected.size;
  for(const r of rows)if(blockedRevisions.has(r.id)&&!isBlocked(r))blockedRevisions.delete(r.id);
  selected=new Set([...selected].filter(id=>current.has(id)&&current.get(id)===previous.get(id)));
  return before-selected.size;
 }
 function issuePage(nextPage){
  if(!remote||!alive||pending||proposed||!Number.isSafeInteger(nextPage)||nextPage<0||!Number.isSafeInteger(nextPage*size))return false;
  // The current page is the only actionable set. Old records and selection are
  // removed before the caller sees the request. Only the newest ID may resolve.
  const request={type:'cms-page-request',requestId:'pds-cms-page-'+(++cmsRequestSeq),page:nextPage,pageSize:size,query:q.value.trim(),statusFilter,sortKey:sort,sortDirection:direction};
  page=nextPage;lastQuery=request.query;pageRequest=request;pageTotal=null;pagePhase='loading';pageMessage='正在載入第 '+(page+1)+' 頁';rowsEpoch++;replaceRows([]);selected.clear();render();
  const fail=()=>{if(alive&&pageRequest===request){pageRequest=null;pagePhase='error';pageMessage='接線處理失敗，可重新整理';render();}};
  try{Promise.resolve(options.onPageRequest({...request})).catch(fail);}catch{fail();}
  return true;
 }
 if(remote){
  api.requestPage=(nextPage=page)=>issuePage(nextPage);
  api.resolvePage=result=>{
   if(!alive||!pageRequest||result?.requestId!==pageRequest.requestId||typeof result.ok!=='boolean')return false;
   if(!result.ok){pageRequest=null;pagePhase='error';pageMessage=String(result.message??'資料載入失敗，可重新整理');render();return true;}
   const data=result.rows,total=result.total,offset=pageRequest.page*size;
   if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(total)||total<0||!Array.isArray(data)||data.length!==Math.max(0,Math.min(size,total-offset))||data.some(r=>!r||typeof r.id!=='string'||!r.id||typeof r.revision!=='string'||!r.revision.trim()||typeof r.name!=='string'||!Number.isFinite(r.value)||(!Object.hasOwn(cmsStates,r.status)&&r.status!=='unknown')||!Array.isArray(r.allowedActions)||r.allowedActions.some(a=>!Object.hasOwn(cmsLabels,a)))||new Set(data.map(r=>r.id)).size!==data.length){
    pageMessage='分頁回覆格式不符，等待正確回覆或重新整理';render();return false;
   }
   pageRequest=null;
   if(page>0&&offset>=total){pagePhase='error';pageMessage='資料筆數已變更，請回第一頁';render();return true;}
   pageTotal=total;pagePhase='ready';pageMessage='';rowsEpoch++;replaceRows(data);render(true);return true;
  };
 }
 api.getState=()=>{const arr=filtered(),sel=selection(arr);return {rows:rows.map(cloneRecord),selected:[...selected],page,query:q.value,statusFilter,filteredCount:remote?pageTotal:arr.length,...(remote?{pageStatus:pagePhase,pageRequestId:pageRequest?.requestId??null,pageSize:size}:{}),hiddenSelected:sel.hidden,sortKey:sort,sortDirection:direction,pending:pending?.requestId??null,confirmation:!!proposed,outcomes:lastOutcomes.map(r=>({...r}))};};
 api.update=next=>{if(!alive)return;let restore=false;if(!remote&&Array.isArray(next.rows)){rowsEpoch++;const invalidated=replaceRows(next.rows);if(proposed){restore=confirm.contains(focus());proposed=null;status.textContent='資料已更新，請重新確認';}else if(invalidated)status.textContent=`有 ${invalidated} 筆資料已變更，請重新選取。`;}if('message'in next)status.textContent=String(next.message??'');render();if(restore)q.focus({preventScroll:true});};
 api.resolve=result=>{
  if(!alive||!pending||result?.requestId!==pending.requestId||(remote&&typeof result.ok!=='boolean'))return false;
  const completed=pending,outcomes=cmsOutcomes(result,completed);
  if(outcomes===false){status.textContent='逐筆回覆不完整或版本不符，等待正確回覆';return false;}
  pending=null;
  if(outcomes!==null){
   const names=new Map(rows.map(r=>[r.id,r.name]));
   for(const r of outcomes)if(r.status!=='failed'){
    selected.delete(r.id);blockedRevisions.set(r.id,r.revision);
   }
   // Mixed receipts may contain authoritative rows even if overall ok is false.
   // A newer caller update always wins. Unchanged success/conflict revisions
   // cannot be selected again until an authoritative new revision is supplied.
   if(!remote&&Array.isArray(result.rows)&&pendingEpoch===rowsEpoch)replaceRows(result.rows);
   for(const r of rows)if(blockedRevisions.has(r.id)&&!isBlocked(r))blockedRevisions.delete(r.id);
   showOutcomes(outcomes,names);
   status.textContent=String(result.message??'逐筆結果已收到；失敗項目可重試，成功及版本衝突須等待最新資料。');
  }else{
   showOutcomes([],new Map());
   if(result.ok===true){if(!remote&&Array.isArray(result.rows)&&pendingEpoch===rowsEpoch)replaceRows(result.rows);for(const r of completed.records){selected.delete(r.id);if(remote)blockedRevisions.set(r.id,r.revision);}}
   status.textContent=String(result.message??(result.ok?'應用程式已回覆':'操作未完成，可重試'));
  }
  if(remote&&(Array.isArray(result.rows)||(outcomes!==null?outcomes.some(r=>r.status!=='failed'):result.ok===true))){
   // A mutation can change page membership and total. Never infer a new count or
   // treat a mutation receipt as an authoritative page response.
   rowsEpoch++;replaceRows([]);selected.clear();pageTotal=null;pagePhase='refresh-required';pageMessage='資料可能已變更，請重新整理後再操作';
  }
  render(true);if(focus()===document.body||confirm.contains(focus()))q.focus({preventScroll:true});return true;
 };
 const searchChanged=()=>{if(proposed||pending&&remote)return;if(remote){if(!composing&&q.value.trim()!==lastQuery)issuePage(0);}else{page=0;render(true);}};
 if(remote){listenOn(p,q,'compositionstart',()=>{composing=true;render();});listenOn(p,q,'compositionend',()=>{composing=false;searchChanged();render();});}
 listenOn(p,q,'input',searchChanged);
 listen(p,'change',e=>{if(pending||proposed||(remote&&composing))return;if(e.target===all){for(const r of (remote?filtered():filtered().slice(page*size,page*size+size))){if(isBlocked(r))continue;if(all.checked)selected.add(r.id);else selected.delete(r.id);}}else if(e.target.dataset.cmsRow){const r=rows.find(r=>r.id===e.target.dataset.cmsRow);if(!r||isBlocked(r)){render();return;}if(e.target.checked)selected.add(r.id);else selected.delete(r.id);}else return;render();});
 listen(p,'click',e=>{
  const b=e.target.closest('[data-biz],[data-cms-filter]');if(!b||b.disabled)return;e.stopPropagation();
  if(b.dataset.cmsFilter!==undefined){if(!proposed&&Object.hasOwn(filterLabels,b.dataset.cmsFilter)){statusFilter=b.dataset.cmsFilter;if(remote)issuePage(0);else{page=0;render(true);}}return;}
  const a=b.dataset.biz;
  if(a==='cms-name'||a==='cms-value'){const k=a.slice(4);direction=sort===k&&direction===1?-1:1;sort=k;if(remote)issuePage(0);else{page=0;render(true);}}
  else if(a==='cms-prev'||a==='cms-next'){const next=page+(a==='cms-prev'?-1:1);if(remote)issuePage(next);else{page=next;render(true);}}
  else if(a==='cms-refresh'&&remote)issuePage(page);
  else if(a==='cms-first'&&remote)issuePage(0);
  else if(a==='cms-clear'){if(!pending&&!proposed){selected.clear();render();}}
  else if(a==='cms-prune'){if(!pending&&!proposed){const ids=selection().ids;selected=new Set([...selected].filter(id=>ids.has(id)));render();q.focus({preventScroll:true});}}
  else if(a==='cms-archive'&&!pending&&!proposed){const sel=selection();if(!sel.allowed)return;proposed=cmsRequest('archive',sel.pick);render();buttons['cms-cancel'].focus();}
  else if(a==='cms-cancel'){proposed=null;render();(buttons['cms-archive'].disabled?q:buttons['cms-archive']).focus();}
  else if(a==='cms-confirm'&&proposed&&!pending){
   const sel=selection(),current=new Map(sel.pick.map(r=>[r.id,r.revision]));
   if(!sel.allowed||current.size!==proposed.records.length||proposed.records.some(r=>!current.has(r.id)||current.get(r.id)!==r.revision)){proposed=null;status.textContent='選取或版本已變更，請重新確認';render();q.focus();return;}
   pending=proposed;pendingEpoch=rowsEpoch;proposed=null;const request=pending;status.textContent=demo?'本機模擬處理':'等待應用程式回覆';render();
   if(demo)api.resolve({requestId:request.requestId,ok:true,rows:rows.map(r=>request.records.some(k=>k.id===r.id)?{...r,status:'archived'}:r),message:'本機示範已封存，未寫入正式服務'});
   else if(!cmsNotice(p,options.onAction,request))api.resolve({requestId:request.requestId,ok:false,message:'接線處理失敗，可重試'});
  }
 });
 listen(p,'keydown',e=>{if(e.key==='Escape'&&proposed){e.preventDefault();e.stopPropagation();proposed=null;render();(buttons['cms-archive'].disabled?q:buttons['cms-archive']).focus();}});
 onDispose(p,()=>{alive=false;pending=null;pageRequest=null;nodes.clear();blockedRevisions.clear();lastOutcomes=[];});if(remote)issuePage(0);else render();return api;
}
function mountCMSReview(host,options={}){
 const demo=options.demo===true,flow=options.layout==='flow',api=createBusiness(host,'cms-review',`<div class="pds-biz-kicker">${demo?'本機流程示範 · 非正式核定':'審核與發布 · 應用層權限'}</div><div class="pds-review-items" aria-label="選取內容"></div><div class="pds-review-card"><div class="pds-review-top"><strong data-review-name></strong><span data-review-badge></span></div><small data-review-revision></small><ol class="pds-review-steps">${['草稿','審核','已核准','發布'].map((s,i)=>`<li><span>${i+1}</span><small>${s}</small></li>`).join('')}</ol><label class="pds-cms-search">處理理由<textarea class="u-input" maxlength="500" rows="2" placeholder="退回時必填"></textarea></label><div class="pds-review-actions">${['submit','approve','return','publish'].map(a=>actionButton(cmsLabels[a],a)).join('')}</div><div class="pds-cms-confirm" hidden><strong>確認發布這份資料？</strong>${actionButton('確認發布','publish-confirm')}${actionButton('取消','publish-cancel')}</div></div><div class="pds-biz-status" role="status" aria-live="polite"></div>`),p=api.element;
 let rows=normalizeCMSRows(options.rows??(demo?(flow?[demoRecords[0]]:demoRecords.slice(0,4)):[])),selectedId=rows[0]?.id??null,pending=null,proposed=null,alive=true,rowsEpoch=0,pendingEpoch=0;const list=p.querySelector('.pds-review-items'),reason=p.querySelector('textarea'),status=p.querySelector('[role=status]'),actions=[...p.querySelectorAll('.pds-review-actions button')],confirm=p.querySelector('.pds-cms-confirm');const current=()=>rows.find(r=>r.id===selectedId);
 function render(motion=false){let r=current();if(!r){selectedId=rows[0]?.id??null;r=current()}const focused=document.activeElement?.dataset?.reviewId;for(const n of [...list.children])if(!rows.some(r=>r.id===n.dataset.reviewId))n.remove();for(const item of rows){let n=[...list.children].find(n=>n.dataset.reviewId===item.id);if(!n){n=document.createElement('button');n.type='button';n.className='u-btn secondary';n.dataset.reviewId=item.id;list.append(n)}n.textContent=item.name;n.setAttribute('aria-pressed',String(item.id===selectedId));n.disabled=!!pending||!!proposed}if(focused&&document.activeElement===document.body)[...list.children].find(n=>n.dataset.reviewId===focused)?.focus();p.querySelector('[data-review-name]').textContent=r?.name??'沒有待處理內容';p.querySelector('[data-review-revision]').textContent=r?.revision??'';cmsBadge(p.querySelector('[data-review-badge]'),r?.status);const step={draft:0,pending:1,returned:1,approved:2,published:3}[r?.status]??-1;for(const [i,n] of [...p.querySelectorAll('.pds-review-steps li')].entries()){const was=n.dataset.step;n.dataset.step=i===step?'current':i<step?'done':'future';if(i===step)n.setAttribute('aria-current','step');else n.removeAttribute('aria-current');if(motion&&i===step&&was!=='current')animate(n.firstElementChild,[{scale:'.7'},{scale:'1.16'},{scale:'1'}],{duration:320})}for(const b of actions){b.hidden=!cmsEligible(r,b.dataset.biz,demo);b.disabled=!!pending||!!proposed||(!demo&&!options.onAction)||(b.dataset.biz==='return'&&!reason.value.trim())}reason.disabled=!!pending||!!proposed||!r;confirm.hidden=!proposed;p.setAttribute('aria-busy',String(!!pending))}
 const reviewFocus=()=>p.getRootNode()?.activeElement||document.activeElement;
 function updateRows(next){
  const before=cmsFingerprint(current());rows=normalizeCMSRows(next);if(!current())selectedId=rows[0]?.id??null;
  const changed=before!==cmsFingerprint(current());if(changed)reason.value='';return changed;
 }
 api.getState=()=>({rows:rows.map(cloneRecord),selectedId,reason:reason.value,pending:pending?.requestId??null,confirmation:!!proposed});api.update=next=>{if(!alive)return;let restore=false;
  if(Array.isArray(next.rows)){rowsEpoch++;const changed=updateRows(next.rows);
   if(proposed){restore=confirm.contains(reviewFocus());proposed=null;status.textContent='資料已更新，請重新確認';}
   else if(changed)status.textContent='審核資料已變更，請重新確認並輸入處理理由';
  }
  if('message'in next)status.textContent=String(next.message??'');render();
  if(restore){const target=[...list.children].find(n=>n.dataset.reviewId===selectedId);(target||reason).focus({preventScroll:true});}
 };
 api.resolve=result=>{if(!alive||!pending||result?.requestId!==pending.requestId)return false;pending=null;if(result.ok===true){if(Array.isArray(result.rows)&&pendingEpoch===rowsEpoch)updateRows(result.rows);reason.value=''}status.textContent=String(result.message??(result.ok?'應用程式已回覆':'處理未完成，可重試'));render(true);if(document.activeElement===document.body||confirm.contains(document.activeElement)||document.activeElement?.hidden){const target=[...list.children].find(n=>n.dataset.reviewId===selectedId);target?.focus({preventScroll:true})}return true};
 function send(req){pending=req;pendingEpoch=rowsEpoch;proposed=null;status.textContent=demo?'本機模擬處理':'等待應用程式回覆';render();if(demo){api.resolve({requestId:req.requestId,ok:true,rows:rows.map(r=>r.id===req.records[0].id?{...r,status:transitions[r.status][req.action]}:r),message:'本機流程已更新，未核定或發布正式內容'})}else if(!cmsNotice(p,options.onAction,req))api.resolve({requestId:req.requestId,ok:false,message:'接線處理失敗，可重試'})}
 listenOn(p,reason,'input',()=>render());listen(p,'click',e=>{let b=e.target.closest('button');if(!b||b.disabled)return;e.stopPropagation();if(b.dataset.reviewId&&!pending&&!proposed){selectedId=b.dataset.reviewId;reason.value='';status.textContent='';render(true);return}const a=b.dataset.biz;if(a==='publish-cancel'){proposed=null;render();actions.find(b=>b.dataset.biz==='publish')?.focus();return}if(a==='publish-confirm'&&proposed){send(proposed);return}const r=current();if(pending||proposed||!cmsEligible(r,a,demo)||(!demo&&!options.onAction)||a==='return'&&!reason.value.trim())return;const request=cmsRequest(a,[r],reason.value.trim());if(a==='publish'){proposed=request;render();confirm.querySelector('[data-biz=publish-cancel]').focus()}else send(request)});
 listen(p,'keydown',e=>{if(e.key==='Escape'&&proposed){e.preventDefault();e.stopPropagation();proposed=null;render();actions.find(b=>b.dataset.biz==='publish')?.focus()}});onDispose(p,()=>{alive=false;pending=null});render();return api;
}
// System feedback is driven by explicit caller status. No false progress or auto success.
const stateArt=(kind)=>`<svg class="pds-state-art" viewBox="0 0 100 76" aria-hidden="true" focusable="false"><path d="M19 18 78 18 85 25V66H19Z" fill="var(--pds-lo)"/><path d="M14 11H73L80 18V59H14Z" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/><path d="M14 11H73L80 18H14Z" fill="var(--pds-hi)"/><path d="M22 27H58M22 35H64M22 43H48" stroke="var(--muted)" opacity=".45" stroke-width="3" stroke-linecap="round"/><path d="M14 54H80V59H14Z" fill="var(--pds-lo)"/><path d="M19 56H75" stroke="var(--red)" stroke-dasharray="2 4" stroke-width="1.6"/>${kind==='error'?'<g class="pds-state-accent"><circle cx="76" cy="49" r="13" fill="#BC3338" stroke="#8e2430"/><path d="M76 41V50M76 55V56" stroke="white" stroke-width="3" stroke-linecap="round"/></g>':kind==='data'?'<g class="pds-state-accent"><circle cx="76" cy="49" r="13" fill="#37835A"/><path d="M70 49l4 4 8-9" stroke="white" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>':'<g class="pds-state-accent"><circle cx="76" cy="49" r="13" fill="#3C59BE"/><path d="M70 49H82M76 43V55" stroke="white" stroke-width="2.5" stroke-linecap="round"/></g>'}</svg>`;
function mountSystemState(host,options={}){
 const demo=options.demo===true,api=createBusiness(host,'system-state',`<div class="pds-biz-kicker">${demo?'本機狀態示範 · 無網路請求':'資料狀態'}</div><div class="pds-state-stage" aria-live="polite"></div>${demo?`<div class="pds-cms-toolbar pds-state-demo-controls">${['loading','empty','error','data'].map((s,i)=>actionButton(['載入','空資料','錯誤','有資料'][i],s)).join('')}</div>`:''}`),p=api.element,stage=p.querySelector('.pds-state-stage');let model={status:'loading',title:'',message:'',items:[],retryEnabled:false,emptyAction:false},alive=true,requested=false;let skeletonTracks=[];
 function stop(){for(const a of skeletonTracks){a.pdsHandle?.cancel();a.finished.catch(()=>{});a.cancel()}skeletonTracks=[];window.PDSMotionClock?.cleanup(stage)}
 function render(){const hadFocus=stage.contains(document.activeElement);stop();stage.replaceChildren();const s=model.status;p.setAttribute('aria-busy',String(s==='loading'));if(s==='loading'){stage.innerHTML=`<div class="pds-state-skeleton" aria-hidden="true"><div class="pds-skel-face"><i></i></div><div class="pds-skel-lines"><b></b><b></b><b></b></div></div><strong></strong><small></small>`;stage.querySelector('strong').textContent=model.title||'正在載入內容';stage.querySelector('small').textContent=model.message||'保留內容位置，等待實際資料';const sweep=stage.querySelector('.pds-skel-face i');if(!reduced(stage)){const a=animate(sweep,[{transform:'translateX(-110%)'},{transform:'translateX(110%)'}],{duration:1350,iterations:Infinity,easing:'linear'});if(a)skeletonTracks.push(a)}}else{stage.innerHTML=stateArt(s)+'<strong></strong><small></small><div class="pds-state-items"></div>';stage.querySelector('strong').textContent=model.title||({empty:'目前沒有資料',error:'內容未能載入',data:'已取得內容'}[s]);stage.querySelector('small').textContent=model.message||({empty:'可調整篩選或返回內容入口',error:'可以重新嘗試',data:'以下為應用層提供的資料'}[s]);if(s==='data'){for(const item of model.items){const n=document.createElement('div');n.className='pds-state-row';n.textContent=String(item);stage.querySelector('.pds-state-items').append(n)}}if(s==='error'&&(demo||(model.retryEnabled&&options.onAction))&&!requested){stage.insertAdjacentHTML('beforeend',actionButton('再試一次','state-retry'))}if(s==='empty'&&(demo||(model.emptyAction&&options.onAction))&&!requested){stage.insertAdjacentHTML('beforeend',actionButton('查看內容','state-explore'))}if(requested){const n=document.createElement('small');n.textContent='等待應用程式回覆';stage.append(n)}animate(stage.querySelector('.pds-state-accent'),[{scale:'.8',opacity:.4},{scale:'1.09',opacity:1},{scale:'1',opacity:1}],{duration:290})}for(const b of p.querySelectorAll('.pds-state-demo-controls button'))b.setAttribute('aria-pressed',String(b.dataset.biz===s));if(hadFocus){stage.tabIndex=-1;stage.focus({preventScroll:true})}}
 api.update=next=>{if(!alive)return;if(['loading','empty','error','data'].includes(next.status))model.status=next.status;for(const k of ['title','message'])if(k in next)model[k]=String(next[k]??'');if(Array.isArray(next.items))model.items=next.items.map(String);for(const k of ['retryEnabled','emptyAction'])if(k in next)model[k]=next[k]===true;requested=false;render()};api.getState=()=>({...model,items:[...model.items],requested});
 listen(p,'click',e=>{const b=e.target.closest('[data-biz]');if(!b||b.disabled)return;e.stopPropagation();const a=b.dataset.biz;if(demo){if(a==='state-retry')api.update({status:'loading',title:'',message:'本機示範：請切換「有資料」確認載入完成'});else if(a==='state-explore')api.update({status:'data',title:'',message:'本機示範資料',items:['文化內容 A','文化內容 B']});else api.update({status:a,title:'',message:'',items:a==='data'?['文化內容 A','文化內容 B']:[]})}else if(!requested&&options.onAction&&(a==='state-retry'||a==='state-explore')){requested=true;render();if(!cmsNotice(p,options.onAction,{type:a})){requested=false;model.message='接線處理失敗，可重試';render()}}});onDispose(p,()=>{alive=false;stop()});api.update(options.state??{});return api;
}
function bindCMS(root){for(const host of root.querySelectorAll('[data-pds-cms]')){if(businessInstances.has(host))continue;const kind=host.dataset.pdsCms;const api=kind==='table'||kind==='batch'?mountCMSList(host,{demo:true}):kind==='review'||kind==='flow'?mountCMSReview(host,{demo:true,layout:kind}):mountSystemState(host,{demo:true,state:{status:kind}});onDispose(root,()=>api.dispose())}}
window.PDSCMS={mountTable:mountCMSList,mountReview:mountCMSReview,mountState:mountSystemState};
for(const [id,kind,desc,motion,note] of [
 ['table','table','名稱與狀態複合篩選、穩定排序、跨頁選取、篩選外提示及版本核對；正式資料由應用層提供。','table-flip','列排序連續位移、選取狀態'],
 ['batch','batch','跨頁選取、半選、篩選外選取處置、批次名稱確認與版本變更重新選取；不直接操作伺服器。','batch-selection','批次選取及確認回饋'],
 ['review-queue','review','依實際資料與應用層權限顯示核准、退回；理由及失敗保留。','review-step','目前審核階段局部隆起'],
 ['publish-flow','flow','草稿、送審、核准、發布依序推進；發布需確認，正式狀態由應用層回覆。','review-step','進度節點連續回彈'],
 ['skeleton','loading','固定內容高度、局部掃掠；有資料時依實際狀態替換。','state-sweep','骨架連續掃掠，降低動態時停止'],
 ['empty-state','empty','明確空狀態及下一步；示例可切換實際資料狀態。','state-reveal','固定 SVG 文件與局部圖示浮起'],
 ['error-state','error','錯誤與重試狀態分開，重試不宣告成功；等待應用層回覆。','state-retry','錯誤圖示局部回饋及重新載入']]){const x=items.find(x=>x.id===id);x.description=desc;x.render=()=>`<div data-pds-cms="${kind}"></div>`;x.motion=motion;x.motionNote=note+'；深淺模式、降低動態。'}
// V2.8: local practice, message drafts and controlled notification UI.
// Never calls application APIs. The caller owns authorization and persistence.
let commSeq=0, practiceFixture=null;
const validId=x=>typeof x==='string'&&x.length>0;
const sourceAllowed=x=>x instanceof Blob||(typeof x==='string'&&/^(https?:\/\/|blob:|data:audio\/)/i.test(x));
const stopTracks=s=>s?.getTracks().forEach(t=>t.stop());
const commText=(tag,cls,value)=>{const el=document.createElement(tag);el.className=cls;el.textContent=String(value??'');return el};
function rowsOf(input,fn){const seen=new Set();return (Array.isArray(input)?input:[]).filter(x=>x&&validId(x.id)&&!seen.has(x.id)&&(seen.add(x.id),true)).slice(0,200).map(fn)}
function commAction(p,callback,request){try{notifyBusiness(p,callback,request);return true}catch{return false}}
function setPracticeDemo(src,cues){practiceFixture={src,cues};}
function mountPractice(host,options={}){
 const demo=options.demo===true, api=createBusiness(host,'practice',`<div class="pds-biz-kicker">${demo?'跟讀練習 · 測試音訊（非族語）':'本機跟讀練習'}</div><div class="pds-practice-reference"><strong>參考音訊</strong><pds-audio-player managed></pds-audio-player><div class="pds-cue-list" role="group" aria-label="音文同步段落"></div></div><div class="pds-record-panel"><div class="pds-rec-head"><strong>我的錄音</strong><span class="pds-rec-time">0:00</span></div><svg class="pds-record-wave" viewBox="0 0 240 40" aria-hidden="true">${Array.from({length:40},(_,i)=>`<rect x="${i*6+1}" y="19" width="3.5" height="2" rx="1.75" fill="currentColor"/>`).join('')}</svg><div class="pds-comm-controls">${actionButton('開始錄音','rec-start')}${actionButton('停止','rec-stop','disabled')}${actionButton('清除錄音','rec-clear','disabled')}</div><pds-audio-player managed hidden></pds-audio-player><small>錄音只留在此元件記憶體，離開即清除；不執行語音辨識、不上傳。</small></div><p class="pds-biz-status" role="status">尚未錄音</p>`);
 const p=api.element,players=p.querySelectorAll('pds-audio-player'),ref=players[0],review=players[1],list=p.querySelector('.pds-cue-list'),status=p.querySelector('[role=status]'),clock=p.querySelector('.pds-rec-time'),bars=[...p.querySelectorAll('.pds-record-wave rect')];
 let alive=true,phase='idle',source=null,cues=[],active=-1,blob=null,stream=null,rec=null,chunks=[],bytes=0,ctx=null,stopVisual=null,limitTimer=null,tickTimer=null,started=0,gen=0;const MAX_BYTES=5*1024*1024,MAX_MS=60000;
 const setStatus=s=>status.textContent=s;
 function resetBars(){bars.forEach(n=>{n.setAttribute('height','2');n.setAttribute('y','19')})}
 function updateControls(){p.dataset.recordState=phase;p.querySelector('[data-biz=rec-start]').disabled=['requesting','recording','stopping'].includes(phase)||!!blob;p.querySelector('[data-biz=rec-stop]').disabled=phase!=='recording';p.querySelector('[data-biz=rec-clear]').disabled=!blob||phase==='recording';p.querySelector('[data-biz=rec-start]').textContent=phase==='requesting'?'等待權限…':'開始錄音';review.hidden=!blob;p.querySelector('[data-biz=rec-stop]').disabled=!['requesting','recording'].includes(phase);p.querySelector('[data-biz=rec-stop]').textContent=phase==='requesting'?'取消':'停止';options.onState?.({phase,hasRecording:!!blob});}
 function showTime(){const s=Math.min(60,Math.floor(Math.max(0,performance.now()-started)/1000));clock.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}
 function cleanupCapture(){clearTimeout(limitTimer);clearInterval(tickTimer);limitTimer=tickTimer=null;stopVisual?.();stopVisual=null;stopTracks(stream);stream=null;if(ctx){ctx.close().catch(()=>{});ctx=null}resetBars();}
 function stop(){if(phase==='requesting'){++gen;phase='idle';updateControls();setStatus('已取消錄音請求');return}if(phase!=='recording'||!rec)return;showTime();phase='stopping';updateControls();try{rec.stop()}catch{cleanupCapture();phase='error';updateControls();setStatus('錄音停止失敗，請重新開始')}}
 async function start(){if(!alive||!['idle','error'].includes(phase)||blob)return;const token=++gen;phase='requesting';updateControls();setStatus('正在請求麥克風權限');ref.pause();review.pause();try{
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder!=='function')throw new Error('此環境不支援安全錄音');const obtained=await navigator.mediaDevices.getUserMedia({audio:true});if(!alive||token!==gen||document.hidden){stopTracks(obtained);if(alive&&token===gen){phase='idle';updateControls();setStatus('頁面不可見，已取消錄音')}return}stream=obtained;rec=new MediaRecorder(stream);chunks=[];bytes=0;
  rec.ondataavailable=e=>{if(!alive||token!==gen||!e.data.size)return;bytes+=e.data.size;if(bytes<=MAX_BYTES)chunks.push(e.data);else{chunks=[];if(phase==='recording')stop()}};
  rec.onerror=()=>{if(!alive||token!==gen)return;++gen;rec.onstop=rec.onerror=rec.ondataavailable=null;cleanupCapture();rec=null;phase='error';chunks=[];updateControls();setStatus('錄音失敗，請重新開始')};
  rec.onstop=()=>{if(!alive||token!==gen)return;cleanupCapture();const result=new Blob(chunks,{type:rec.mimeType||'audio/webm'});chunks=[];rec=null;if(bytes>MAX_BYTES||!result.size){phase='error';setStatus('錄音未完成或超過 5 MB，請重新錄音')}else{blob=result;phase='ready';review.setMedia(blob,'我的本機錄音');setStatus('錄音已保留於本機，可點擊音紋回聽')}updateControls()};
  rec.start(200);phase='recording';started=performance.now();clock.textContent='0:00';updateControls();setStatus('錄音中 · 最長 60 秒');limitTimer=setTimeout(stop,MAX_MS);tickTimer=setInterval(showTime,250);
  try{const AC=window.AudioContext||window.webkitAudioContext;if(AC&&window.PDSMotionClock){ctx=new AC();const analyser=ctx.createAnalyser();analyser.fftSize=256;ctx.createMediaStreamSource(stream).connect(analyser);const buf=new Float32Array(analyser.fftSize);ctx.resume().catch(()=>{});stopVisual=PDSMotionClock.subscribe(()=>{if(phase!=='recording'||reduced(p))return;analyser.getFloatTimeDomainData(buf);bars.forEach((n,i)=>{let peak=0;for(let j=0;j<6;j++)peak=Math.max(peak,Math.abs(buf[i*6+j]||0));const h=Math.max(2,Math.min(36,peak*90));n.setAttribute('height',h.toFixed(2));n.setAttribute('y',(20-h/2).toFixed(2))})},{element:p,maxFps:60})}}catch{/* recording still works if live waveform is unavailable */}
 }catch(e){if(!alive||token!==gen)return;cleanupCapture();phase='error';updateControls();setStatus(e.name==='NotAllowedError'?'未取得麥克風權限；可重新授權後再試':'無法開始錄音，請檢查 HTTPS、麥克風及瀏覽器支援')}}
 function clear(){if(!alive||['requesting','recording','stopping'].includes(phase))return false;review.pause();review.setMedia(null);blob=null;clock.textContent='0:00';phase='idle';updateControls();setStatus('本機錄音已清除');return true}
 function sync(t){const idx=cues.findIndex(c=>t>=c.start&&t<c.end);if(active===idx)return;active=idx;[...list.children].forEach((b,i)=>b.setAttribute('aria-current',String(i===idx)));if(idx>=0)animate(list.children[idx],[{translate:'0px 3px',opacity:.7},{translate:'0px 0px',opacity:1}],{duration:180})}
 function setReference(next){ref.pause();source=sourceAllowed(next?.src)?next.src:null;cues=(Array.isArray(next?.cues)?next.cues:[]).filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start).slice(0,200).sort((a,b)=>a.start-b.start).filter((c,i,a)=>!i||c.start>=a[i-1].end).map(c=>({start:c.start,end:c.end,text:String(c.text??'')}));active=-1;list.replaceChildren();for(const [i,c] of cues.entries()){const b=document.createElement('button');b.type='button';b.className='u-btn secondary pds-cue';b.dataset.cue=String(i);b.disabled=!source;b.setAttribute('aria-current','false');b.append(commText('small','',`${c.start.toFixed(1)}s`),commText('span','',c.text));list.append(b)}ref.setMedia(source,source?String(next?.label??'參考音訊'):'尚未提供參考音訊');sync(0)}
 listenOn(p,ref,'pds-media-time',()=>sync(ref.media.currentTime));for(const name of ['timeupdate','seeked','loadedmetadata'])listenOn(p,ref.media,name,()=>sync(ref.media.currentTime));listenOn(p,ref,'pds-media-state',e=>{if(e.detail.state==='playing'&&phase==='recording')stop()});listenOn(p,review,'pds-media-state',e=>{if(e.detail.state==='playing'&&phase==='recording')stop()});
 listen(p,'click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.cue!==undefined){const c=cues[+b.dataset.cue];if(c&&Number.isFinite(ref.media.duration)){ref.media.currentTime=Math.min(c.start,ref.media.duration);sync(ref.media.currentTime)}return}if(b.dataset.biz==='rec-start')start();if(b.dataset.biz==='rec-stop')stop();if(b.dataset.biz==='rec-clear')clear()});
 listenOn(p,document,'visibilitychange',()=>{if(document.hidden){if(phase==='recording')stop();else if(phase==='requesting'){++gen;phase='idle';updateControls();setStatus('頁面不可見，已取消錄音')}}});
 api.setReference=setReference;api.getState=()=>({phase,activeCue:active,hasRecording:!!blob,recordingBytes:blob?.size||0});api.getRecording=()=>blob;api.clear=clear;onDispose(p,()=>{alive=false;++gen;if(rec){rec.onstop=rec.onerror=rec.ondataavailable=null;if(rec.state!=='inactive')try{rec.stop()}catch{}}cleanupCapture();chunks=[];blob=null;ref.pause();review.pause();ref.setMedia(null);review.setMedia(null)});if(options.voiceOnly)p.querySelector('.pds-practice-reference').hidden=true;setReference(options.reference??(!options.voiceOnly&&demo&&practiceFixture?{...practiceFixture,label:'測試音段 A／B／C（非族語）'}:null));updateControls();return api;
}
function mountConversation(host,options={}){
 const demo=options.demo===true,api=createBusiness(host,'conversations',`<div class="pds-biz-kicker">${demo?'本機示範對話':'對話列表'}</div><label>搜尋對話<input class="u-input" type="search" placeholder="姓名或訊息"></label><div class="pds-comm-list" role="group" aria-label="對話"></div><p class="pds-biz-status" role="status"></p>`),p=api.element,list=p.querySelector('.pds-comm-list'),query=p.querySelector('input'),status=p.querySelector('[role=status]');let rows=[],selectedId=null;
 function render(){const q=query.value.trim().toLowerCase();const focused=document.activeElement?.dataset?.conversation;list.replaceChildren();for(const x of rows.filter(r=>`${r.name} ${r.preview}`.toLowerCase().includes(q))){const b=document.createElement('button');b.type='button';b.className='u-btn secondary pds-comm-row';b.dataset.conversation=x.id;b.setAttribute('aria-current',String(x.id===selectedId));b.append(commText('span','pds-comm-avatar',x.name.slice(0,1)),commText('span','pds-comm-title',x.name));b.lastChild.append(commText('small','',x.preview));if(x.unread)b.append(commText('span','u-badge',`${x.unread} 未讀`));list.append(b)}if(!list.children.length)list.append(commText('p','muted','沒有符合的對話'));if(focused)[...list.querySelectorAll('button')].find(b=>b.dataset.conversation===focused)?.focus({preventScroll:true})}
 api.update=next=>{if(Array.isArray(next.rows))rows=rowsOf(next.rows,x=>({id:x.id,name:String(x.name??''),preview:String(x.preview??''),unread:Math.max(0,Math.floor(Number(x.unread)||0))}));if('selectedId'in next)selectedId=rows.some(r=>r.id===next.selectedId)?next.selectedId:null;if(!rows.some(r=>r.id===selectedId))selectedId=null;render()};api.getState=()=>({rows:rows.map(x=>({...x})),selectedId});listenOn(p,query,'input',render);listen(p,'click',e=>{const b=e.target.closest('[data-conversation]');if(!b)return;if(demo){api.update({selectedId:b.dataset.conversation});status.textContent='本機已切換對話'}else if(options.onAction)commAction(p,options.onAction,{type:'conversation-select',id:b.dataset.conversation})});api.update(options.state??(demo?{rows:[{id:'a',name:'示範甲',preview:'文化交流訊息',unread:2},{id:'b',name:'示範乙',preview:'活動資訊',unread:0},{id:'c',name:'示範丙',preview:'影音典藏連結',unread:1}],selectedId:'a'}:{}));return api;
}
// Attachment objects never execute HTML/SVG. Preview only local, explicitly chosen files.
const previewImages=new Set(['image/png','image/jpeg','image/webp','image/gif']);
function attachmentBox(p,host,change,allow=true){let files=[],urls=[];const input=host.querySelector('input[type=file]'),list=host.querySelector('.pds-attachment-list'),status=host.querySelector('.pds-attachment-status');const cap=10*1024*1024;
 const revoke=()=>{urls.forEach(URL.revokeObjectURL);urls=[]};function render(){revoke();list.replaceChildren();files.forEach((f,i)=>{const row=document.createElement('div');row.className='pds-attachment-row';const details=document.createElement('div');details.append(commText('strong','',f.name),commText('small','',`${(f.size/1024).toFixed(1)} KB · ${f.type||'未知格式'}`));row.append(details);if(previewImages.has(f.type)){const img=document.createElement('img');const url=URL.createObjectURL(f);urls.push(url);img.src=url;img.alt='本機圖片預覽';row.prepend(img)}else if(f.type.startsWith('audio/')){const player=document.createElement('pds-audio-player');player.setAttribute('managed','');row.append(player);player._pdsLocalAttachment=f}
  const b=document.createElement('button');b.type='button';b.className='u-btn secondary';b.dataset.removeAttachment=String(i);b.textContent='移除';row.append(b);list.append(row);const player=row.querySelector('pds-audio-player');if(player)player.setMedia(player._pdsLocalAttachment,'本機音訊附件')});change?.()}
 function add(next){let rejected=0;for(const f of next){if(!(f instanceof File)||f.size===0||f.size>cap||files.length>=3||files.reduce((sum,x)=>sum+x.size,0)+f.size>cap){rejected++;continue}files.push(f)}status.textContent=rejected?'部分附件未加入：最多 3 件、合計 10 MB，不接受空檔。':files.length?'本機附件就緒，尚未傳送':'尚未選擇附件';render();return !rejected}
 listenOn(p,input,'change',()=>{if(!input.disabled)add([...input.files]);input.value=''});listenOn(p,host,'click',e=>{const b=e.target.closest('[data-remove-attachment]');if(!b||input.disabled)return;files.splice(+b.dataset.removeAttachment,1);status.textContent=files.length?'本機附件就緒，尚未傳送':'尚未選擇附件';render()});input.disabled=!allow;onDispose(p,()=>{revoke();files=[];list.replaceChildren()});return {files:()=>[...files],clear(){files=[];render();status.textContent='尚未選擇附件'},lock(v){input.disabled=v;list.querySelectorAll('button').forEach(b=>b.disabled=v)},add};}
const attachmentMarkup=`<div class="pds-attachment-box"><label class="pds-file-label">選擇本機附件<input type="file" multiple aria-label="選擇本機附件"></label><small>最多 3 件，合計 10 MB；音訊及安全圖片可預覽。</small><div class="pds-attachment-list"></div><p class="pds-attachment-status" role="status">尚未選擇附件</p></div>`;
function mountAttachment(host){const api=createBusiness(host,'attachment',`<div class="pds-biz-kicker">本機附件 · 不上傳</div>${attachmentMarkup}`);const box=attachmentBox(api.element,api.element.querySelector('.pds-attachment-box'));api.getState=()=>({files:box.files().map(f=>({name:f.name,size:f.size,type:f.type}))});api.getFiles=box.files;api.clear=box.clear;return api}
function mountChat(host,options={}){
 const demo=options.demo===true,api=createBusiness(host,'chat',`<div class="pds-biz-kicker">${demo?'私訊 · 本機模擬，不實際傳送':'私人訊息'}</div><div class="pds-chat-log" role="log" aria-label="訊息紀錄"></div><form class="pds-chat-compose"><label>訊息<textarea class="u-input" rows="2" maxlength="1000" placeholder="輸入訊息"></textarea></label>${attachmentMarkup}<div class="pds-comm-controls">${actionButton('錄製語音','voice-open')}</div><div class="pds-chat-voice" hidden><div data-voice-mount></div><div class="pds-comm-controls">${actionButton('加入語音附件','voice-attach','disabled')}${actionButton('關閉錄音','voice-close')}</div></div><button type="submit" class="u-btn primary">送出</button></form><p class="pds-biz-status" role="status"></p>`),p=api.element,log=p.querySelector('.pds-chat-log'),form=p.querySelector('form'),input=form.querySelector('textarea'),submit=form.querySelector('[type=submit]'),status=p.querySelector('.pds-biz-status');let alive=true,rows=[],pending=null,epoch=0,conversationId=options.conversationId??null,canSend=demo||options.canSend===true,voice=null;const voiceArea=form.querySelector('.pds-chat-voice');const box=attachmentBox(p,form.querySelector('.pds-attachment-box'),refresh,canSend);
 function permitted(){return canSend&&(demo||validId(conversationId))}function refresh(){input.disabled=!!pending||!permitted();submit.disabled=!!pending||!permitted()||!!voice||(!input.value.trim()&&!box.files().length);form.querySelector('[data-biz=voice-open]').disabled=!!pending||!permitted()||!!voice;submit.textContent=pending?'等待回覆…':'送出';box.lock(!!pending||!permitted())}
 function render(motion=false){const old=new Set([...log.children].map(n=>n.dataset.msg));log.replaceChildren();for(const x of rows){const n=document.createElement('article');n.className='pds-chat-bubble '+(x.mine?'mine':'');n.dataset.msg=x.id;n.append(commText('small','',x.mine?'我':x.author),commText('p','',x.body));for(const a of x.attachments)n.append(commText('small','pds-chat-file',a));if(x.mine)n.append(commText('small','pds-chat-delivery',demo?'本機示範':({sent:'已送達伺服器',read:'已讀',failed:'未送出'}[x.status]||'狀態未提供')));log.append(n);if(motion&&!old.has(x.id))animate(n,[{opacity:0,translate:'0px 10px',scale:'.97'},{opacity:1,translate:'0px 0px',scale:'1'}],{duration:260})}if(!rows.length)log.append(commText('p','muted','尚無訊息'));refresh()}
 const normalize=entries=>rowsOf(entries,x=>({id:x.id,author:String(x.author??''),body:String(x.body??''),mine:x.mine===true,status:String(x.status??''),attachments:(Array.isArray(x.attachments)?x.attachments:[]).slice(0,3).map(String)}));
 api.update=next=>{if(!alive)return;if('conversationId'in next&&next.conversationId!==conversationId){if(pending||((input.value.trim()||box.files().length||voice)&&next.discardDraft!==true))return false;closeVoice();conversationId=next.conversationId;rows=[];input.value='';box.clear();epoch++}if('canSend'in next){canSend=demo||next.canSend===true;if(!canSend&&voice)closeVoice()}if(Array.isArray(next.rows)){rows=normalize(next.rows);epoch++}if('message'in next)status.textContent=String(next.message??'');render();return true};
 api.getState=()=>({conversationId,rows:rows.map(r=>({...r,attachments:[...r.attachments]})),draft:input.value,attachments:box.files().map(f=>f.name),pending:pending?.requestId??null});api.resolve=result=>{if(!alive||!pending||result?.requestId!==pending.requestId)return false;const prev=pending;pending=null;if(result.ok===true){if(prev.epoch===epoch&&Array.isArray(result.rows))rows=normalize(result.rows);input.value='';box.clear()}status.textContent=String(result.message??(result.ok?'應用層已回覆':'傳送失敗，草稿及附件仍保留'));render(true);input.focus({preventScroll:true});return true};
 function closeVoice(){voice?.dispose();voice=null;voiceArea.hidden=true;refresh()}listen(p,'click',e=>{const b=e.target.closest('[data-biz]');if(!b||b.disabled)return;if(b.dataset.biz==='voice-open'&&permitted()&&!pending&&!voice){voiceArea.hidden=false;voice=mountPractice(voiceArea.querySelector('[data-voice-mount]'),{voiceOnly:true,onState:s=>voiceArea.querySelector('[data-biz=voice-attach]').disabled=!s.hasRecording});refresh()}else if(b.dataset.biz==='voice-close'){closeVoice()}else if(b.dataset.biz==='voice-attach'&&voice&&permitted()&&!pending){const recording=voice.getRecording();if(recording){const ext=recording.type.includes('ogg')?'ogg':recording.type.includes('mp4')?'m4a':'webm';if(box.add([new File([recording],'語音訊息.'+ext,{type:recording.type})]))closeVoice()}}});listenOn(p,input,'input',refresh);listenOn(p,form,'submit',e=>{e.preventDefault();if(pending||!permitted()||voice||(!input.value.trim()&&!box.files().length))return;const req={type:'message-send',requestId:'pds-message-'+(++commSeq),conversationId,body:input.value.trim(),files:box.files()};pending={...req,epoch};refresh();status.textContent=demo?'本機模擬':'等待應用層回覆';if(demo)api.resolve({requestId:req.requestId,ok:true,rows:[...rows,{id:req.requestId,body:req.body,mine:true,attachments:req.files.map(f=>f.name)}],message:'僅新增本機示範訊息'});else if(!options.onAction||!commAction(p,options.onAction,req))api.resolve({requestId:req.requestId,ok:false,message:'尚未接入傳送服務，草稿已保留'})});onDispose(p,()=>{alive=false;voice?.dispose();voice=null;pending=null;rows=[];input.value=''});api.update(options.state??(demo?{rows:[{id:'a',author:'示範會員',body:'這是一則本機測試訊息。'}]}:{}));return api;
}
function mountNotifications(host,options={}){
 const demo=options.demo===true,api=createBusiness(host,'notifications',`<div class="pds-biz-kicker">${demo?'通知中心 · 本機示範':'通知中心'}</div><div class="pds-notify-head"><strong data-unread></strong>${actionButton('全部標為已讀','notify-all')}</div><div class="pds-comm-controls" role="group" aria-label="通知篩選">${['全部','未讀','系統','社群'].map((n,i)=>actionButton(n,'notify-filter',`data-filter="${['all','unread','system','social'][i]}" aria-pressed="${i===0}"`)).join('')}</div><div class="pds-comm-list"></div><p class="pds-biz-status" role="status"></p>`),p=api.element,list=p.querySelector('.pds-comm-list'),status=p.querySelector('[role=status]');let rows=[],filter='all',pending=null,epoch=0,alive=true,canMark=demo||options.canMark===true;
 const normalize=entries=>rowsOf(entries,x=>({id:x.id,title:String(x.title??''),body:String(x.body??''),kind:x.kind==='system'?'system':'social',read:x.read===true}));
 function render(motion=false){p.querySelector('[data-unread]').textContent=`${rows.filter(x=>!x.read).length} 則未讀`;p.querySelector('[data-biz=notify-all]').disabled=!!pending||!canMark||!rows.some(x=>!x.read);p.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));const focused=document.activeElement?.dataset?.notification;list.replaceChildren();let group=null;for(const r of rows.filter(x=>filter==='all'||(filter==='unread'?!x.read:x.kind===filter)).sort((a,b)=>a.kind.localeCompare(b.kind))){if(group!==r.kind){group=r.kind;list.append(commText('h4','pds-comm-group',group==='system'?'系統通知':'社群通知'))}const n=document.createElement('article');n.className='pds-notify-row';n.dataset.read=String(r.read);const content=document.createElement('div');content.append(commText('strong','',r.title),commText('p','',r.body),commText('small','',r.read?'已讀':'未讀'));const b=document.createElement('button');b.type='button';b.className='u-btn secondary';b.dataset.notification=r.id;b.textContent='標為已讀';b.disabled=!!pending||r.read||!canMark;n.append(content,b);list.append(n);if(motion)animate(n,[{opacity:.5,translate:'0px 5px'},{opacity:1,translate:'0px 0px'}],{duration:180})}if(!list.children.length)list.append(commText('p','muted','沒有符合的通知'));if(focused){const next=[...list.querySelectorAll('button')].find(b=>b.dataset.notification===focused&&!b.disabled);(next||p.querySelector('[data-filter="'+filter+'"]'))?.focus({preventScroll:true})}}
 api.update=next=>{if(!alive)return;if(Array.isArray(next.rows)){rows=normalize(next.rows);epoch++}if('canMark'in next)canMark=demo||next.canMark===true;if('message'in next)status.textContent=String(next.message??'');render()};api.getState=()=>({rows:rows.map(x=>({...x})),filter,pending:pending?.requestId??null});api.resolve=result=>{if(!alive||!pending||result?.requestId!==pending.requestId)return false;const prev=pending;pending=null;if(result.ok===true&&prev.epoch===epoch&&Array.isArray(result.rows))rows=normalize(result.rows);status.textContent=String(result.message??(result.ok?'應用層已回覆':'操作未完成，可重試'));render(true);if(!p.contains(document.activeElement))p.querySelector('[data-filter="'+filter+'"]')?.focus({preventScroll:true});return true};
 function mark(ids){if(pending||!canMark||!ids.length)return;const req={type:'notification-read',requestId:'pds-notify-'+(++commSeq),ids};pending={...req,epoch};render();status.textContent='等待回覆';if(demo)api.resolve({requestId:req.requestId,ok:true,rows:rows.map(x=>ids.includes(x.id)?{...x,read:true}:x),message:'本機通知狀態已更新'});else if(!options.onAction||!commAction(p,options.onAction,req))api.resolve({requestId:req.requestId,ok:false,message:'尚未接入通知服務'})}
 listen(p,'click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.filter){filter=b.dataset.filter;render(true)}else if(b.dataset.notification)mark([b.dataset.notification]);else if(b.dataset.biz==='notify-all')mark(rows.filter(x=>!x.read).map(x=>x.id))});onDispose(p,()=>{alive=false;pending=null});api.update(options.state??(demo?{rows:[{id:'a',title:'系統公告示範',body:'這是一筆本機系統通知。',kind:'system',read:false},{id:'b',title:'留言回覆示範',body:'這是一筆本機社群通知。',kind:'social',read:false},{id:'c',title:'已讀通知示範',body:'已讀狀態來自本機示例。',kind:'system',read:true}]}:{}));return api;
}
function bindCommunication(root){for(const host of root.querySelectorAll('[data-pds-comm]')){if(businessInstances.has(host))continue;const kind=host.dataset.pdsComm;const mounts={practice:mountPractice,conversations:mountConversation,attachment:mountAttachment,chat:mountChat,notifications:mountNotifications};const api=mounts[kind]?.(host,{demo:true});if(api)onDispose(root,()=>api.dispose())}}
window.PDSCommunication={mountPractice,mountConversation,mountAttachment,mountChat,mountNotifications,setPracticeDemo};
for(const [id,kind,description,motion,note] of [
 ['recording','practice','本機錄音、即時音紋、參考音訊時間段同步、回聽與清除；不執行 STT、不上傳。','record-live','真實音量驅動波形、目前音段短距離轉場'],
 ['conversation-list','conversations','搜尋、選取及未讀數；正式選取由應用層回填。','conversation-selection','選取斜紋及清楚文字狀態'],
 ['attachment-preview','attachment','本機附件數量容量限制、圖片與音訊預覽、移除及資源清理。','attachment-preview','既有按鈕按壓及清楚附件狀態'],
 ['chat','chat','文字及本機語音錄製、附件草稿、傳送回覆配對、失敗保留；不自動上傳。','message-rise','新訊息局部滑入，真實等待狀態'],
 ['notification-center','notifications','通知分類、分組、未讀計數與已讀回覆配對。','notification-filter','分類切換短距離浮入及選取斜紋']]){const x=items.find(x=>x.id===id);x.description=description;x.render=()=>`<div data-pds-comm="${kind}"></div>`;x.motion=motion;x.motionNote=note+'；深淺模式、降低動態。';}
})();
