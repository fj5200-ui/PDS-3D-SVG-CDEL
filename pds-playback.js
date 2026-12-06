/* PDS V2.5: data-driven media sequence UI. Reuses pds-audio-player / pds-video-player.
 * No API requests unless the caller explicitly opts into bounded next-audio prefetch.
 * No auto-play on mount. Catalog fixtures are synthetic media, not cultural records.
 */
(() => {
  'use strict';
  if (customElements.get('pds-media-sequence')) return;
  const layouts = new Set(['sentence','word','tracks','queue','album','mini','chapters']);
  let demos = null;
  const fmt = t => `${Math.floor(Math.max(0,t)/60)}:${String(Math.floor(Math.max(0,t)%60)).padStart(2,'0')}`;
  const sourceOK = source => source instanceof Blob || (typeof source === 'string' && source.trim() && /^(https?:|blob:|data:(audio|video)\/)/i.test(new URL(source, document.baseURI).href));
  const text = (node, value) => { if(node.textContent !== value) node.textContent = value; };
  const css = `
    :host{display:block;min-width:0;--sq-surface:var(--surface,#fff);--sq-sub:var(--surface2,#e8ebf2);--sq-ink:var(--ink,#1f1e24);--sq-muted:var(--muted,#515361);--sq-line:var(--line,#bfc5d4);--sq-low:var(--pds-lo,#b6bfd1);--sq-accent:var(--pds-focus,#3c59be);--sq-red:var(--red,#ae202a);color:var(--sq-ink);font:14px/1.5 system-ui,sans-serif}
    *{box-sizing:border-box} [hidden]{display:none!important} button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;min-height:44px;position:relative;border:1px solid var(--sq-line);border-radius:9px;background:var(--sq-surface);padding:8px 10px;box-shadow:0 2px 0 var(--sq-low)}button:disabled{opacity:.5;cursor:default;box-shadow:none}button:focus-visible{outline:2px solid var(--sq-accent);outline-offset:2px}button:active:not(:disabled){transform:translateY(1px);box-shadow:none}button::after{content:'';height:3px;position:absolute;left:8px;right:8px;bottom:2px;border-radius:1px;pointer-events:none;opacity:0;background:repeating-linear-gradient(135deg,var(--sq-accent) 0 1.5px,transparent 1.5px 5px)}button:not(:disabled):active::after,button[aria-current=true]::after,button[aria-pressed=true]::after{opacity:1}button:disabled::after{opacity:0}
    .shell{min-width:0;display:grid;gap:10px;padding:10px;border:1px solid var(--sq-line);border-radius:14px;background:var(--sq-surface);box-shadow:inset 0 1px 0 #ffffff28,0 3px 0 var(--sq-low),0 7px 18px #0000000e}
    .heading{display:flex;align-items:center;gap:10px;min-width:0}.heading svg{width:36px;height:36px;flex:none}.heading strong,.heading small{display:block;overflow-wrap:anywhere}.heading small,.note,.meta{font-size:11px;color:var(--sq-muted)}
    .list{display:flex;flex-direction:column;gap:8px;min-width:0}.row{display:flex;align-items:center;gap:5px;min-width:0;position:relative}.choose{flex:1;display:flex;align-items:center;gap:8px;text-align:left;min-width:0;overflow-wrap:anywhere}.choose .number{font-size:12px;font-variant-numeric:tabular-nums;color:var(--sq-muted);flex:none}.choose .title{flex:1;min-width:0}.choose .title small{display:block;font-size:11px;color:var(--sq-muted)}.choose[aria-current=true]{border-color:var(--sq-accent);background:var(--sq-sub)}.choose[aria-current=true] .number{color:var(--sq-accent);font-weight:700}.choose .marker{width:20px;height:20px;flex:none;color:var(--sq-accent)}.reorder{display:flex;flex:none;gap:4px}.reorder button{padding:4px;min-width:44px}.player-wrap{min-width:0;max-width:100%;padding:0 1px 2px}.player-wrap pds-video-player{display:block;width:100%;min-width:0}.settings{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.settings button{font-size:12px}.status{font-size:12px;color:var(--sq-muted);overflow-wrap:anywhere}.status[data-error=true]{color:var(--sq-red)}.error-tools{display:flex;gap:6px;flex-wrap:wrap}.mini-toggle{text-align:left;display:flex;justify-content:space-between;gap:8px}.mini-toggle span{font-size:12px;color:var(--sq-muted)}.mini-list{display:flex;flex-direction:column;gap:8px}.chapter .choose{min-height:44px}.current-progress{width:100%;height:3px;background:var(--sq-sub);border-radius:2px;overflow:hidden}.current-progress i{display:block;height:100%;width:0;background:var(--sq-accent);transform-origin:left center}.note{margin:0}.empty{font-size:13px;color:var(--sq-muted)}
    @container (max-width:290px){.shell{padding:7px}.row{gap:3px}.reorder{gap:2px}.reorder button{min-width:40px}.choose{padding:7px 6px}.heading svg{width:28px;height:28px}}
    :host{container-type:inline-size}
    @media(prefers-reduced-motion:reduce){button:active:not(:disabled){transform:none}}
  `;
  const badge = `<svg viewBox="0 0 36 36" aria-hidden="true"><rect x="3" y="5" width="30" height="29" rx="8" fill="var(--sq-low)"/><rect x="3" y="2" width="30" height="29" rx="8" fill="var(--sq-sub)" stroke="var(--sq-line)"/><path d="M9 22V12m5 14V8m5 14V12m5 6V16m5 6V12" stroke="var(--sq-accent)" stroke-width="2.5" stroke-linecap="round"/><path d="M7 28H29" stroke="var(--sq-red)" stroke-width="2"/></svg>`;
  const marker = `<svg class="marker" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 12H6M8 7v10m4-13v16m4-12v8m4-4h1"/></svg>`;
  function motionAllowed(host){ if(window.PDSMotionClock?.getStats().effectiveMode!=='full' && window.PDSMotionClock)return false; if(matchMedia('(prefers-reduced-motion: reduce)').matches && !window.PDSMotionClock)return false;for(let n=host;n;n=n.parentElement||n.getRootNode()?.host)if(n.matches?.('.reduced,[data-pds-motion=off],[data-pds-motion=reduced]'))return false;return true; }
  class Sequence extends HTMLElement {
    constructor(){super();this.attachShadow({mode:'open'});this.entries=[];this.currentId=null;this.revision=0;this.continuous=false;this.repeat=false;this.cache=null;this.options={};this.pendingSeek=null;}
    connectedCallback(){
      if(this.ready)return; this.ready=true;this.events=new AbortController();this.layout=layouts.has(this.getAttribute('layout'))?this.getAttribute('layout'):'tracks';if(this.expanded===undefined)this.expanded=this.layout!=='mini';
      this.shadowRoot.innerHTML=`<style>${css}</style><section class="shell" aria-label="媒體序列"><div class="heading">${badge}<div><strong class="heading-title"></strong><small class="heading-meta"></small></div></div><div class="settings"><button type="button" data-action="continuous" aria-pressed="false">連續播放</button><button type="button" data-action="repeat" aria-pressed="false">單筆循環</button></div><button class="mini-toggle" type="button" data-action="expand" aria-expanded="false" hidden>展開曲目<span>＋</span></button><div class="list"></div><div class="current-progress" aria-hidden="true"><i></i></div><div class="status" role="status"></div><div class="error-tools" hidden><button type="button" data-action="retry">重新載入</button></div><p class="note"></p></section>`;
      this.$=s=>this.shadowRoot.querySelector(s);this.list=this.$('.list');this.wrap=document.createElement('div');this.wrap.className='player-wrap';this.player=document.createElement(this.layout==='chapters'?'pds-video-player':'pds-audio-player');this.player.setAttribute('managed','');this.wrap.append(this.player);this.list.append(this.wrap);
      this.listen(this.shadowRoot,'click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const row=b.closest('.row');if(b.dataset.choose!==undefined)this.select(b.dataset.choose);else if(b.dataset.move)this.move(row.dataset.id,Number(b.dataset.move));else switch(b.dataset.action){case'continuous':this.setContinuous(!this.continuous);break;case'repeat':this.setRepeat(!this.repeat);break;case'expand':this.setExpanded(!this.expanded);break;case'retry':this.reload();break;}});
      this.listen(this.player,'pds-media-state',e=>this.onState(e.detail));this.listen(this.player,'pds-media-time',e=>this.onTime(e.detail));this.listen(this.player.media,'loadedmetadata',()=>this.applySeek());this.listen(this.player.media,'ended',()=>this.onEnded());
      this.listen(document,'visibilitychange',()=>{if(document.hidden)this.cancelPrefetch();else if(this.player.state==='playing')this.preload();});
      if(this.hasAttribute('demo')&&demos&&!this.configured){const chapter=this.layout==='chapters';this.setItems(chapter?demos.chapters:(this.layout==='word'?demos.audio.slice(0,1):demos.audio),{title:chapter?'章節示範':this.layout==='album'?'測試媒體專輯':undefined,demo:true,preloadNext:true});}
      else this.render();
    }
    listen(target,type,fn){target?.addEventListener(type,fn,{signal:this.events.signal});}
    setItems(entries,options={}){
      if(!Array.isArray(entries))throw new TypeError('items must be an array');
      const ids=new Set();const next=entries.map((x,i)=>{const id=String(x.id??i);if(ids.has(id))throw new Error('Duplicate media id: '+id);ids.add(id);const source=x.src??null;if(source!==null&&!sourceOK(source))throw new TypeError('Unsupported media source');return {id,title:String(x.title??`媒體 ${i+1}`),subtitle:String(x.subtitle??''),src:source,start:Number.isFinite(x.start)&&x.start>=0?x.start:0};});
      this.cancelPrefetch();this.revision++;this.entries=next;this.options={...options};this.configured=true;this.currentId=null;this.loadedSource=null;this.pendingSeek=null;this.continuous=!!options.continuous;this.repeat=false;this.expanded=(this.layout||this.getAttribute('layout'))!=='mini';
      if(this.ready){this.player.pause();this.player.setMedia(null);this.render();}
      return this;
    }
    render(){
      if(!this.ready)return;const title={sentence:'逐句學習',word:'詞彙音訊',tracks:'曲目清單',queue:'播放佇列',album:'專輯曲目',mini:'迷你播放器',chapters:'章節選擇器'}[this.layout];
      text(this.$('.heading-title'),this.options.title||title);text(this.$('.heading-meta'),`${this.entries.length} 筆${this.options.demo?' · 本機測試媒體（非族語）':''}`);
      text(this.$('.note'),this.options.demo?'僅使用隨附測試音訊／抽象影片；不代表族語、文化史實或正式資料。':'媒體資料由應用層提供；選取後才載入，不自動播放。');
      const controls=this.layout!=='chapters'&&this.layout!=='word'&&this.entries.length>1;
      this.$('.settings').hidden=!controls;this.$('[data-action=continuous]').setAttribute('aria-pressed',String(this.continuous));this.$('[data-action=repeat]').setAttribute('aria-pressed',String(this.repeat));
      this.$('.mini-toggle').hidden=this.layout!=='mini'||this.currentId===null;this.$('.mini-toggle').disabled=!this.entries.length;
      const existing=new Map([...this.list.querySelectorAll('.row')].map(r=>[r.dataset.id,r]));
      for(const [id,r] of existing)if(!this.entries.some(x=>x.id===id))r.remove();
      const focused=this.shadowRoot.activeElement;this.entries.forEach((x,i)=>{let row=existing.get(x.id);if(!row){row=document.createElement('div');row.className='row';row.dataset.id=x.id;const choose=document.createElement('button');choose.type='button';choose.className='choose';choose.dataset.choose=x.id;choose.innerHTML='<span class="number"></span><span class="title"><span></span><small></small></span>'+marker;row.append(choose);if(this.layout==='queue'){const tools=document.createElement('div');tools.className='reorder';tools.innerHTML='<button type="button" data-move="-1" aria-label="上移">↑</button><button type="button" data-move="1" aria-label="下移">↓</button>';row.append(tools);}this.list.append(row);}const choose=row.querySelector('.choose');choose.disabled=x.src===null;choose.setAttribute('aria-current',String(x.id===this.currentId));text(choose.querySelector('.number'),this.layout==='chapters'?fmt(x.start):String(i+1).padStart(2,'0'));text(choose.querySelector('.title>span'),x.title);text(choose.querySelector('small'),x.subtitle|| (x.src===null?'尚無授權媒體':''));row.style.order=String(i*2);row.querySelectorAll('[data-move]').forEach(b=>{b.disabled=Number(b.dataset.move)<0?i===0:i===this.entries.length-1;b.setAttribute('aria-label',`${Number(b.dataset.move)<0?'上移':'下移'} ${x.title}`);});});
      // Reorder only plain rows, never the native media element (would disconnect it).
      const rowOrder=[...this.list.querySelectorAll('.row')].map(r=>r.dataset.id);
      if(rowOrder.some((id,i)=>id!==this.entries[i]?.id)){for(const item of this.entries){const row=[...this.list.querySelectorAll('.row')].find(n=>n.dataset.id===item.id);if(row)this.list.append(row);}if(focused?.isConnected&&!focused.disabled)focused.focus({preventScroll:true});}
      this.updateSelection();this.setExpanded(this.expanded??this.layout!=='mini');if(!this.currentId)this.setStatus(this.entries.length?'選取一筆媒體後播放':'尚未提供媒體資料');
    }
    updateSelection(){const index=this.entries.findIndex(x=>x.id===this.currentId);for(const row of this.list.querySelectorAll('.row'))row.querySelector('.choose').setAttribute('aria-current',String(row.dataset.id===this.currentId));this.wrap.style.order=String(this.layout==='chapters'?-1:index*2+1);this.wrap.hidden=index<0;this.$('.current-progress').hidden=index<0;this.$('.mini-toggle').hidden=this.layout!=='mini'||index<0;}
    setExpanded(value){this.expanded=!!value;const b=this.$('.mini-toggle');if(!b)return;b.setAttribute('aria-expanded',String(this.expanded));b.firstChild.nodeValue=this.expanded?'收合曲目':'展開曲目';text(b.querySelector('span'),this.expanded?'−':'＋');for(const row of this.list.querySelectorAll('.row'))row.hidden=this.layout==='mini'&&!this.expanded&&this.currentId!==null&&row.dataset.id!==this.currentId;}
    setStatus(message,error=false){if(!this.ready)return;const el=this.$('.status');text(el,message);el.dataset.error=String(error);this.$('.error-tools').hidden=!error;}
    animateNode(node,frames,options={}){if(!node||!motionAllowed(this))return;node._sequenceMotion?.cancel();const a=node.animate(frames,{duration:180,easing:'cubic-bezier(.2,.8,.2,1)',...options});a.finished.catch(()=>{});node._sequenceMotion=window.PDSMotionClock?.trackAnimations([a],{element:this})||a;}
    async select(id,{play=false,force=false}={}){
      if(!this.ready)return false;const item=this.entries.find(x=>x.id===String(id));if(!item||item.src===null)return false;
      const same=item.id===this.currentId, sharedChapter=this.layout==='chapters'&&this.loadedSource===item.src&&!force;
      if(same&&!force&&!sharedChapter){const revision=this.revision;if(play)await this.player.play();return this.ready&&revision===this.revision&&this.currentId===item.id;}
      const prefetched=this.cache?.id===item.id&&this.cache.src===item.src&&this.cache.revision===this.revision?this.cache.blob:null;this.cancelPrefetch();this.revision++;const revision=this.revision;
      this.currentId=item.id;this.updateSelection();this.setExpanded(this.expanded);this.animateNode([...this.list.querySelectorAll('.row')].find(r=>r.dataset.id===item.id)?.querySelector('.choose'),[{opacity:.65,transform:'translateX(-5px)'},{opacity:1,transform:'none'}],{duration:140});
      if(!sharedChapter){this.loadedSource=item.src;this.pendingSeek=this.layout==='chapters'?{revision,time:item.start}:null;const source=prefetched||item.src;this.player.setAttribute('overview',source instanceof Blob||String(source).startsWith('data:')?'pcm':'live');this.player.setMedia(source,item.title);this.$('.current-progress i').style.width='0%';this.setStatus('載入中 · '+item.title);}
      else{this.player.setAttribute('label',item.title);this.pendingSeek={revision,time:item.start};this.applySeek();}
      this.dispatchEvent(new CustomEvent('pds-sequence-selection',{bubbles:true,composed:true,detail:{id:item.id,index:this.entries.indexOf(item)}}));
      if(play&&revision===this.revision)await this.player.play();return revision===this.revision;
    }
    applySeek(){const p=this.pendingSeek,a=this.player?.media;if(p&&p.revision===this.revision&&a?.readyState>=1&&Number.isFinite(a.duration)){a.currentTime=Math.min(a.duration,p.time);this.pendingSeek=null;this.player.sync();this.setStatus('已定位 '+fmt(a.currentTime));}}
    onState({state}){if(!this.ready||!this.currentId)return;const item=this.entries.find(x=>x.id===this.currentId);if(!item)return;const labels={loading:'載入中',ready:'已就緒，點擊波紋或畫面播放',playing:'播放中',paused:'已暫停',buffering:'緩衝中',ended:'播放完畢',error:'無法播放，請確認來源後重試',empty:'尚無媒體'};this.setStatus(`${labels[state]||state} · ${item.title}`,state==='error');if(state==='playing')this.preload();else if(['error','empty'].includes(state)||(state==='paused'&&!this.player.media.ended))this.cancelPrefetch();this.dispatchEvent(new CustomEvent('pds-sequence-state',{bubbles:true,composed:true,detail:{id:item.id,state}}));}
    onTime({currentTime,duration}){if(!this.currentId)return;this.$('.current-progress i').style.width=`${duration>0?Math.min(100,100*currentTime/duration):0}%`;if(this.layout==='chapters'&&!this.pendingSeek){const item=[...this.entries].filter(x=>x.src===this.loadedSource&&x.start<=currentTime+.01).sort((a,b)=>b.start-a.start)[0];if(item&&item.id!==this.currentId){this.currentId=item.id;this.player.setAttribute('label',item.title);this.updateSelection();}}}
    onEnded(){if(!this.ready||this.layout==='chapters'||!this.currentId||!this.player.media.ended)return;if(this.repeat){this.player.media.currentTime=0;this.player.play();return;}if(this.continuous){const index=this.entries.findIndex(x=>x.id===this.currentId),next=this.entries.slice(index+1).find(x=>x.src!==null);if(next)this.select(next.id,{play:true});}}
    setContinuous(value){this.continuous=!!value;if(this.continuous)this.repeat=false;this.syncOptions();if(this.continuous&&this.player?.state==='playing')this.preload();else this.cancelPrefetch();}
    setRepeat(value){this.repeat=!!value;if(this.repeat)this.continuous=false;this.syncOptions();this.cancelPrefetch();}
    syncOptions(){this.$?.('[data-action=continuous]')?.setAttribute('aria-pressed',String(this.continuous));this.$?.('[data-action=repeat]')?.setAttribute('aria-pressed',String(this.repeat));}
    reload(){if(this.currentId)return this.select(this.currentId,{force:true});}
    move(id,delta){const i=this.entries.findIndex(x=>x.id===id),j=i+delta;if(i<0||j<0||j>=this.entries.length||Math.abs(delta)!==1)return false;const before=new Map([...this.list.querySelectorAll('.row,.player-wrap')].map(n=>[n,n.getBoundingClientRect()]));[this.entries[i],this.entries[j]]=[this.entries[j],this.entries[i]];this.cancelPrefetch();this.render();for(const [node,r]of before){const next=node.getBoundingClientRect();if(next.top!==r.top&&next.height)this.animateNode(node,[{transform:`translateY(${r.top-next.top}px)`},{transform:'none'}],{duration:260});}if(this.player.state==='playing')this.preload();this.dispatchEvent(new CustomEvent('pds-sequence-order',{bubbles:true,composed:true,detail:{ids:this.entries.map(x=>x.id)}}));return true;}
    cancelPrefetch(){this.prefetchAbort?.abort();this.prefetchAbort=null;this.cache=null;}
    async preload(){
      if(!this.options.preloadNext||!this.continuous||this.repeat||document.hidden||!this.ready||!this.currentId||this.player.state!=='playing'||this.player.media.paused||navigator.connection?.saveData||['slow-2g','2g','3g'].includes(navigator.connection?.effectiveType))return;
      const index=this.entries.findIndex(x=>x.id===this.currentId),item=this.entries.slice(index+1).find(x=>x.src!==null);if(!item||item.src instanceof Blob||this.cache?.id===item.id||this.prefetchAbort)return;
      const url=new URL(item.src,document.baseURI);if(!['https:','http:'].includes(url.protocol)||url.origin!==location.origin||url.username||url.password)return; // remote/CDN prefetch remains opt-in at application layer
      const limit=2*1024*1024,controller=new AbortController();this.prefetchAbort=controller;const revision=this.revision;
      // Prefetch is speculative: fail closed on redirects, partial bodies, login/error HTML
      // and explicit no-store responses. Native playback of the original URL remains available.
      const timeout=setTimeout(()=>controller.abort(),10000);
      try{
        const response=await fetch(url,{signal:controller.signal,credentials:'same-origin',redirect:'error',cache:'no-store'});
        const mime=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
        const cacheControl=response.headers.get('cache-control')||'';
        const length=Number(response.headers.get('content-length'));
        if(response.status!==200||response.redirected||!/^audio\//.test(mime)&&mime!=='application/ogg'||/(?:^|,)\s*no-store(?:\s*(?:,|$))/i.test(cacheControl)||length>limit||!response.body){await response.body?.cancel();return;}
        const reader=response.body.getReader(),chunks=[];let size=0;
        while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();return;}chunks.push(value);}
        if(size>0&&this.ready&&!controller.signal.aborted&&revision===this.revision&&this.continuous&&!this.repeat&&!document.hidden&&this.player.state==='playing'&&!this.player.media.paused)this.cache={id:item.id,src:item.src,revision,blob:new Blob(chunks,{type:mime})};
      }catch{/* Native media playback is the fallback; speculative failures are not user-facing errors. */}
      finally{clearTimeout(timeout);if(this.prefetchAbort===controller)this.prefetchAbort=null;}
    }
    dispose(){this.disconnectedCallback();}
    disconnectedCallback(){if(!this.ready)return;this.ready=false;this.revision++;this.cancelPrefetch();this.events.abort();this.player?.pause();window.PDSMotionClock?.cleanup(this);for(const n of this.shadowRoot.querySelectorAll('*')){n._sequenceMotion?.cancel();}this.shadowRoot.replaceChildren();this.currentId=null;this.loadedSource=null;this.pendingSeek=null;}
  }
  customElements.define('pds-media-sequence',Sequence);
  window.PDSPlayback=Object.freeze({
    setDemoSources(audio,video){if(!Array.isArray(audio)||audio.length===0)return;demos={audio:audio.map((src,i)=>({id:'clip-'+(i+1),title:'測試片段 '+(i+1),subtitle:'合成華語音訊片段 · 非族語',src})),chapters:[0,1.4,2.7].map((start,i)=>({id:'chapter-'+i,title:['開場','中段','結尾'][i],subtitle:'抽象測試影片',src:video,start}))};},
    mount(host,entries,options={}){const element=document.createElement('pds-media-sequence');element.setAttribute('layout',layouts.has(options.layout)?options.layout:'tracks');element.setItems(entries,options);host.append(element);return element;}
  });
})();
