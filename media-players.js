/* PDS 3D SVG 2.3 — compact native media components. No simulated audio signal. */
(() => {
  'use strict';
  // One audible media session across gallery, standalone and detail instances.
  let activePlayer = null;
  const claim = player => { if (activePlayer && activePlayer !== player) activePlayer.pause(); activePlayer = player; };
  const release = player => { if (activePlayer === player) activePlayer = null; };
  const icon = d => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const icons = {
    back: icon('M10 4 3 12l7 8z M21 4l-7 8 7 8z'),
    forward: icon('M3 4l7 8-7 8z M14 4l7 8-7 8z'),
    volume: icon('M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14'),
    mute: icon('M3 9h4l5-5v16l-5-5H3z M16 9l5 6 M21 9l-5 6'),
    full: icon('M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6'),
    pip: icon('M3 4h18v16H3z M12 12h7v6h-7z'),
    file: icon('M12 16V4 M7 9l5-5 5 5 M4 16v4h16v-4'),
    cc: icon('M3 5h18v14H3z M10 9H7v6h3 M17 9h-3v6h3')
  };
  const playIcon = playing => `<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path fill="currentColor" d="${playing ? 'M6 4h4v16H6z M14 4h4v16h-4z' : 'M7 4l13 8L7 20Z'}"/></svg>`;
  const fmt = t => !Number.isFinite(t) ? '0:00' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const css = `
    :host{display:block;container-type:inline-size;min-width:0;color:var(--mp-ink);font:14px/1.4 system-ui,sans-serif;--mp-bg:var(--surface,#fff);--mp-sub:var(--surface2,#e8ebf2);--mp-ink:var(--ink,#1f1e24);--mp-muted:var(--muted,#515361);--mp-line:var(--line,#bfc5d4);--mp-accent:var(--pds-focus,#3c59be);--mp-error:var(--red,#ae202a);--mp-shadow:var(--pds-lo,#b6bfd1)}
    :host([theme=dark]){--mp-bg:#24242e;--mp-sub:#30303b;--mp-ink:#f1f3f8;--mp-muted:#bec4d4;--mp-line:#636a7c;--mp-accent:#a9baff;--mp-error:#ffb4bc;--mp-shadow:#101018}
    :host([theme=light]){--mp-bg:#fff;--mp-sub:#e8ebf2;--mp-ink:#1f1e24;--mp-muted:#515361;--mp-line:#bfc5d4;--mp-accent:#3c59be;--mp-error:#ae202a;--mp-shadow:#b6bfd1}
    @media(prefers-color-scheme:dark){:host(:not([theme])){--mp-bg:var(--surface,#24242e);--mp-sub:var(--surface2,#30303b);--mp-ink:var(--ink,#f1f3f8);--mp-muted:var(--muted,#bec4d4);--mp-line:var(--line,#636a7c);--mp-accent:var(--pds-focus,#a9baff);--mp-error:var(--red,#ffb4bc);--mp-shadow:var(--pds-lo,#101018)}}
    *{box-sizing:border-box}button,input{font:inherit}button,.file{position:relative;color:inherit;min-width:44px;min-height:44px;border:1px solid transparent;border-radius:9px;display:grid;place-items:center;padding:7px;background:transparent;cursor:pointer;touch-action:manipulation}
    button::after,.file::after{content:"";position:absolute;height:3px;left:8px;right:8px;bottom:2px;border-radius:1px;background:repeating-linear-gradient(135deg,currentColor 0 1px,transparent 1px 5px);opacity:0;pointer-events:none}button:active::after,button[aria-pressed="true"]::after,.file:active::after{opacity:1}button:disabled::after{opacity:0!important}
    button:hover,.file:hover{background:var(--mp-sub)}button:active{transform:translateY(1px)}button{transition:background-color 140ms,transform 100ms}button:disabled{opacity:.42;cursor:default}button:disabled:active{transform:none}
    button:focus-visible,input:focus-visible,.file:focus-within,video:focus-visible{outline:2px solid var(--mp-accent);outline-offset:2px}svg{display:block}button svg{flex:none}[hidden]{display:none!important}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
    .player{position:relative;isolation:isolate;border:1px solid var(--mp-line);border-radius:14px;background:var(--mp-bg);box-shadow:inset 0 1px 0 #ffffff35,0 3px 0 var(--mp-shadow),0 7px 16px #00000014;min-width:0}
    .voice{padding:8px 10px 7px;display:grid;grid-template-rows:20px 44px 16px;gap:3px;min-height:103px;overflow:visible}.voice .top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}.title{font-size:12px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.time{font-size:10px;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--mp-muted)}
    .voice-main{display:flex;gap:5px;min-width:0;align-items:center}.wave-button{display:flex;gap:6px;flex:1;min-width:44px;width:auto;padding:4px 7px;background:var(--mp-sub);border-color:var(--mp-line);color:var(--mp-accent);overflow:hidden}.wave-button #playMark{flex:none}.wave{width:100%;min-width:0;height:32px;flex:1}.wave path{fill:none;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}.signal{stroke:currentColor;stroke-width:1.6}.echo{stroke:currentColor;stroke-width:1;opacity:.32}.baseline{stroke:currentColor;opacity:.25;stroke-width:.8}.overview{fill:currentColor;opacity:.32}.progress{fill:currentColor;opacity:.12}
    .file{flex:none;border-color:var(--mp-line)}.file input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}.file svg{pointer-events:none}.rate-wrap{flex:none}.rate-button{min-width:44px;border-color:var(--mp-line);font-size:12px;font-variant-numeric:tabular-nums}.rate-menu{position:absolute;right:4px;bottom:4px;z-index:20;display:grid;grid-template-columns:repeat(3,minmax(44px,1fr));gap:3px;width:min(230px,calc(100% - 8px));padding:5px;border:1px solid var(--mp-line);border-radius:10px;background:var(--mp-bg);color:var(--mp-ink);box-shadow:0 5px 18px #0004}.rate-menu button{border:1px solid var(--mp-line);font-size:12px}.rate-menu [aria-pressed=true]{color:#fff;background:#3c59be}.status{font-size:10px;line-height:16px;color:var(--mp-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.status.error{color:var(--mp-error)}
    .video{width:100%;max-width:100%;aspect-ratio:16/9;min-height:210px;overflow:hidden;color:#fff;--mp-bg:#20222e;--mp-sub:#ffffff22;--mp-ink:#fff;--mp-muted:#e1e5f1;--mp-line:#ffffff55;--mp-accent:#ffe499;--mp-error:#ffb4bc}.video video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#11131b;cursor:pointer}.video .top,.video .transport{position:absolute;left:0;right:0;z-index:3;transition:opacity 160ms,transform 160ms}.video .top{top:0;padding:8px 10px;display:flex;align-items:center;gap:6px;background:linear-gradient(#10121bec,transparent)}.video .title{flex:1;font-size:13px}.video .file{border:0}.video .transport{bottom:0;padding:8px 10px 6px;background:linear-gradient(transparent,#10121bf5 18%);display:grid;gap:1px}.video .controls{display:flex;flex-wrap:wrap;align-items:center;gap:0;min-width:0}.video .controls .time{flex:1;padding:0 4px;font-size:11px}.video .volume{width:48px;max-width:12vw;accent-color:#ffe499}.video .status{color:#e1e5f1}.video .status.error{color:#ffb4bc}.scrub{display:flex;align-items:center;height:28px;position:relative}.scrub input{width:100%;margin:0;height:28px;accent-color:#e5bb69;cursor:ew-resize}.video .play{background:#bc3338;color:#fff;border-color:#e88b92}.video .rate-menu{background:#20222e;color:#fff;bottom:8px;right:8px;max-width:calc(100% - 16px)}.video .rate-menu button{background:transparent}.video .rate-menu [aria-pressed=true]{background:#3c59be}.bigplay{position:absolute;left:50%;top:43%;transform:translate(-50%,-50%);z-index:2;width:58px;height:58px;border-radius:50%;background:#a72b33e8;border:1px solid #f7bac0;color:#fff}.bigplay svg{width:30px;height:30px}.bigplay:hover{background:#bc3338}.bigplay:active{transform:translate(-50%,-50%) translateY(1px)}.playing .bigplay{display:none}.video.controls-hidden .top,.video.controls-hidden .transport{opacity:0;pointer-events:none;transform:translateY(5px)}.video.controls-hidden .top{transform:translateY(-5px)}
    .player:fullscreen{width:100vw;height:100vh;max-width:none;max-height:none;border:0;border-radius:0}.player:fullscreen video{object-fit:contain}
    .voice .rate-menu{bottom:0}
    @container(max-width:360px){.video .volume,.video .bigplay{display:none}.video{min-height:250px}.video .top,.video .transport{padding-left:6px;padding-right:6px}}
    @media(max-width:360px){.voice{padding-left:7px;padding-right:7px}.voice-main{gap:3px}.video .top,.video .transport{padding-left:6px;padding-right:6px}.video .volume,.video .bigplay{display:none}.video .controls{gap:0}.video .controls .time{flex-basis:48px}.video{min-height:250px}}
    @media(prefers-reduced-motion:reduce){button,.video .top,.video .transport{transition:none!important}}
    :host([data-motion=reduced]) button,:host([data-motion=off]) button,:host([data-motion=reduced]) .top,:host([data-motion=off]) .top,:host([data-motion=reduced]) .transport,:host([data-motion=off]) .transport{transition:none!important}
  `;
  class PdsMedia extends HTMLElement {
    static get observedAttributes() { return ['src', 'label', 'poster', 'muted', 'loop', 'captions-src']; }
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this.token = 0; this.raf = 0; this.ctx = null; this.url = null; this.captionURL = null;
      this.peaks = []; this.state = 'empty'; this.label = ''; this._visible = true;
      this._sourceInput = null; this._sourceLabel = ''; this._lastSyncEvent = -Infinity; this._toggleToken = 0; this._playPending = false; this._globalMotionMode = null;
      this.$ = id => this.shadowRoot.getElementById(id);
    }
    connectedCallback() {
      if (this.ready) return;
      this.ready = true; this._visible = true;
      this.video = this.localName === 'pds-video-player';
      this._events = new AbortController();
      this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
      this.shadowRoot.innerHTML = `<style>${css}</style>${this.markup()}`;
      this.media = this.$('media');
      this.media.crossOrigin = this.getAttribute('crossorigin') || 'anonymous';
      this.media.muted = this.hasAttribute('muted'); this.media.loop = this.hasAttribute('loop');
      if (this.video && this.hasAttribute('poster')) this.media.poster = this.getAttribute('poster');
      this.bind();
      this._observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
        this._visible = entries.some(entry => entry.isIntersecting);
        if (!this._visible) this.resetSignal();
        this.refreshLoop();
      }, { threshold: 0 }) : null;
      this._observer?.observe(this);
      this.listen(document, 'visibilitychange', () => { this.refreshLoop(); if (document.hidden) this.resetSignal(); });
      this.listen(this.reduce, 'change', () => { this.applyMotionMode(window.PDSMotionClock?.getStats().effectiveMode || (this.reduce.matches ? 'reduced' : 'full')); this.sync(); });
      this.listen(document, 'pds:motionchange', event => {
        this.applyMotionMode(event.detail?.effectiveMode);
      });
      this._scopeObserver = typeof MutationObserver === 'function' ? new MutationObserver(() => this.applyMotionMode()) : null;
      for (const ancestor of this.motionAncestors()) this._scopeObserver?.observe(ancestor, { attributes: true, attributeFilter: ['class', 'data-pds-motion'] });
      this.applyMotionMode(window.PDSMotionClock?.getStats().effectiveMode || (this.reduce.matches ? 'reduced' : 'full'));
      this.sync();
      const src = this._sourceInput ?? this.getAttribute('src');
      if (src) this.setMedia(src, this._sourceLabel || this.getAttribute('label') || (this.video ? '影音典藏' : '動效語音'));
      if (this.video && this.hasAttribute('captions-src')) this.setCaptions(this.getAttribute('captions-src'), '字幕');
    }
    markup() {
      const rate = `<div class="rate-wrap"><button id="rateButton" class="rate-button" type="button" aria-label="播放速度" aria-expanded="false" aria-controls="rateMenu">1×</button><div id="rateMenu" class="rate-menu" role="group" aria-label="播放速度選項" hidden>${[.5, .75, 1, 1.25, 1.5, 2].map(n => `<button type="button" data-rate="${n}" aria-pressed="${n === 1}">${n}×</button>`).join('')}</div><input type="hidden" id="rate" value="1"></div>`;
      const file = this.hasAttribute('managed') ? '' : `<label class="file" title="匯入${this.video ? '影片' : '音訊'}">${icons.file}<input id="file" type="file" accept="${this.video ? 'video/*' : 'audio/*'}" aria-label="匯入${this.video ? '影片' : '音訊'}"></label>`;
      if (!this.video) return `<section id="player" class="player voice" aria-label="動效語音播放器"><audio id="media" preload="metadata"></audio><div class="top"><strong class="title" id="title">動效語音</strong><span class="time" id="time">0:00 / 0:00</span></div><div class="voice-main"><button id="waveButton" class="wave-button" type="button" aria-label="播放語音" aria-pressed="false" aria-describedby="voiceHint"><span id="playMark">${playIcon(false)}</span><svg class="wave" viewBox="0 0 320 40" preserveAspectRatio="none" aria-hidden="true"><path class="baseline" d="M0 20H320"/><g id="peaks" class="overview"></g><rect id="progress" class="progress" x="0" y="0" width="0" height="40"/><path id="echo" class="echo" d="M0 20H320"/><path id="wave" class="signal" d="M0 20H320"/></svg></button>${rate}${file}</div><div id="status" class="status" aria-live="polite">點擊波紋播放；可調整速度</div><span class="sr-only" id="voiceHint">點擊波紋或按空白鍵播放與暫停。左右方向鍵跳轉十秒。</span></section>`;
      return `<section id="player" class="player video" aria-label="影音播放器"><video id="media" tabindex="0" aria-label="影片畫面，空白鍵播放或暫停" playsinline preload="metadata"></video><div class="top"><strong id="title" class="title">影音典藏</strong>${file}<label class="file" title="匯入 WebVTT 字幕">${icons.cc}<input id="captionFile" type="file" accept=".vtt,text/vtt" aria-label="匯入字幕"></label></div><button id="center" class="bigplay" type="button" aria-label="播放影片">${playIcon(false)}</button><div class="transport"><label class="scrub"><span class="sr-only">播放進度</span><input id="seek" aria-label="播放進度" type="range" min="0" max="1000" step="1" value="0"></label><div class="controls"><button id="play" class="play" type="button" aria-label="播放影片">${playIcon(false)}</button><button id="back" type="button" aria-label="倒退十秒">${icons.back}</button><button id="forward" type="button" aria-label="快轉十秒">${icons.forward}</button><span class="time" id="time">0:00 / 0:00</span><button id="mute" type="button" aria-label="靜音">${icons.volume}</button><input id="volume" class="volume" aria-label="音量" type="range" min="0" max="1" step=".05" value="1">${rate}<button id="cc" type="button" aria-label="顯示字幕" aria-pressed="false" disabled>${icons.cc}</button><button id="pip" type="button" aria-label="子母畫面">${icons.pip}</button><button id="full" type="button" aria-label="全螢幕">${icons.full}</button></div><div id="status" class="status" aria-live="polite">請匯入影片</div></div></section>`;
    }
    listen(target, type, callback, options = {}) { target?.addEventListener(type, callback, { ...options, signal: this._events.signal }); }
    motionAncestors() {
      // Follow the composed ancestry as an adapter may itself live inside Shadow DOM.
      const ancestors = [];
      let node = this;
      while (node) {
        ancestors.push(node);
        node = node.parentElement || node.getRootNode?.().host || null;
      }
      return ancestors;
    }
    resolveMotionMode(globalMode) {
      let mode = globalMode || this._globalMotionMode || window.PDSMotionClock?.getStats().effectiveMode || (this.reduce?.matches ? 'reduced' : 'full');
      if (mode === 'off') return 'off';
      // A local full value never overrides a stricter ancestor or global preference.
      for (const ancestor of this.motionAncestors()) {
        const scope = ancestor.getAttribute('data-pds-motion');
        if (scope === 'off') return 'off';
        if (scope === 'reduced' || ancestor.classList.contains('reduced')) mode = 'reduced';
      }
      return mode === 'reduced' ? 'reduced' : 'full';
    }
    applyMotionMode(globalMode) {
      if (globalMode) this._globalMotionMode = globalMode;
      const mode = this.resolveMotionMode(globalMode);
      if (this.dataset.motion !== mode) this.dataset.motion = mode;
      if (mode !== 'full') this.resetSignal();
      return mode;
    }
    bind() {
      const a = this.media;
      this.listen(this.$('file'), 'change', event => { const f = event.target.files[0]; if (f) this.setMedia(f, f.name); });
      this.listen(this.$('rateButton'), 'click', () => this.toggleRate());
      this.listen(this.$('rateMenu'), 'click', event => {
        const b = event.target.closest('[data-rate]'); if (!b) return;
        a.playbackRate = Number(b.dataset.rate); this.closeRate(true); this.sync();
      });
      this.listen(this.$('rate'), 'change', event => { const n = Number(event.target.value); if (n >= .25 && n <= 4) a.playbackRate = n; });
      this.listen(this.shadowRoot, 'click', event => { if (!event.composedPath().some(n => n?.classList?.contains('rate-wrap'))) this.closeRate(); });
      this.listen(this.shadowRoot, 'keydown', event => this.onKey(event));
      this.listen(this.shadowRoot, 'focusin', () => this.revealControls(false));
      this.listen(this.shadowRoot, 'focusout', () => { queueMicrotask(() => { if (this.ready) this.scheduleHide(); }); });
      if (!this.video) this.listen(this.$('waveButton'), 'click', event => this.toggle(event));
      else {
        for (const id of ['center', 'play']) this.listen(this.$(id), 'click', event => this.toggle(event));
        this.listen(a, 'pointerdown', event => {
          if (event.pointerType === 'touch' || event.pointerType === 'pen') {
            this._suppressVideoClick = this.$('player').classList.contains('controls-hidden'); this.revealControls();
          }
        });
        this.listen(a, 'click', event => { if (this._suppressVideoClick) { this._suppressVideoClick = false; return; } this.toggle(event); });
        this.listen(this.$('player'), 'pointerenter', event => { if (event.pointerType === 'mouse') this.revealControls(); });
        this.listen(this.$('player'), 'pointermove', event => { if (event.pointerType === 'mouse') this.revealControls(); });
        this.listen(this.$('player'), 'pointerleave', () => this.scheduleHide(120));
        this.listen(this.$('back'), 'click', () => this.jump(-10));
        this.listen(this.$('forward'), 'click', () => this.jump(10));
        this.listen(this.$('seek'), 'input', event => { if (Number.isFinite(a.duration)) a.currentTime = a.duration * Number(event.target.value) / 1000; this.sync(); });
        this.listen(this.$('volume'), 'input', event => { a.volume = Number(event.target.value); a.muted = false; });
        this.listen(this.$('mute'), 'click', () => { a.muted = !a.muted; });
        this.listen(this.$('captionFile'), 'change', event => { const f = event.target.files[0]; if (f) this.setCaptions(f, f.name); });
        this.listen(this.$('cc'), 'click', () => {
          const tracks = [...a.textTracks], show = !tracks.some(t => t.mode === 'showing');
          tracks.forEach(t => { t.mode = show ? 'showing' : 'hidden'; });
          this.$('cc').setAttribute('aria-pressed', String(show)); this.$('cc').setAttribute('aria-label', show ? '隱藏字幕' : '顯示字幕');
        });
        this.listen(this.$('full'), 'click', async () => {
          try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else if (this.$('player').requestFullscreen) await this.$('player').requestFullscreen();
            else if (a.webkitEnterFullscreen) a.webkitEnterFullscreen();
            else this.setStatus('此瀏覽器不支援全螢幕');
          } catch { this.setStatus('全螢幕目前不可用'); }
        });
        this.$('pip').hidden = !(document.pictureInPictureEnabled && a.requestPictureInPicture);
        this.listen(this.$('pip'), 'click', async () => {
          try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await a.requestPictureInPicture(); }
          catch { this.setStatus('子母畫面目前不可用'); }
        });
      }
      for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'volumechange', 'ratechange', 'seeked']) this.listen(a, event, () => this.sync());
      this.listen(a, 'loadedmetadata', () => { if (this.state !== 'playing') this.setState('ready', '已就緒 · ' + this.label); });
      this.listen(a, 'play', () => { if (!a.paused) claim(this); this.setState('playing', '播放中 · ' + this.label); this.start(); this.sync(); this.scheduleHide(); });
      this.listen(a, 'playing', () => { this.setState('playing', '播放中 · ' + this.label); this.scheduleHide(); });
      this.listen(a, 'pause', () => { if(!a.paused)return; if(a.paused&&!this._playPending) release(this); this.stop(); if (!a.ended && !['empty', 'error', 'loading'].includes(this.state)) this.setState('paused', '已暫停 · ' + this.label); this.sync(); this.revealControls(false); });
      this.listen(a, 'ended', () => { release(this); this.stop(); this.setState('ended', '播放完畢'); this.sync(); this.revealControls(false); });
      this.listen(a, 'waiting', () => { if (!a.paused) { this.setState('buffering', '緩衝中…'); this.revealControls(false); } });
      this.listen(a, 'error', () => { if (a.getAttribute('src')) { release(this); this.stop(); this.setState('error', '媒體無法播放，請確認檔案格式與來源'); a.pause(); this.sync(); this.revealControls(false); } });
    }
    onKey(event) {
      const target = event.target;
      if (event.key === 'Escape') { this.closeRate(true); return; }
      if (!this.$('rateMenu').hidden && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        const buttons = [...this.$('rateMenu').querySelectorAll('button')], index = buttons.indexOf(this.shadowRoot.activeElement);
        const delta = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + delta + buttons.length) % buttons.length;
        buttons[next].focus(); event.preventDefault(); return;
      }
      if (target === this.media && (event.key === ' ' || event.key === 'Enter')) { event.preventDefault(); this.toggle(); }
      if (target === this.media || target === this.$('waveButton')) {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); this.jump(event.key === 'ArrowLeft' ? -10 : 10); }
      }
    }
    toggleRate() {
      const menu = this.$('rateMenu'); menu.hidden = !menu.hidden;
      this.$('rateButton').setAttribute('aria-expanded', String(!menu.hidden));
      if (!menu.hidden) { this.revealControls(false); menu.querySelector('[aria-pressed=true]')?.focus(); }
    }
    closeRate(restoreFocus = false) {
      const menu = this.$('rateMenu'); if (!menu || menu.hidden) return;
      menu.hidden = true; this.$('rateButton').setAttribute('aria-expanded', 'false');
      if (restoreFocus) this.$('rateButton').focus(); this.scheduleHide();
    }
    revealControls(autoHide = true) {
      if (!this.video || !this.ready) return;
      clearTimeout(this._hideTimer); this.$('player').classList.remove('controls-hidden');
      if (autoHide) this.scheduleHide();
    }
    scheduleHide(delay = 1600) {
      clearTimeout(this._hideTimer);
      if (!this.video || !this.ready || this.media.paused || this.media.ended || this.state === 'error' || this.state === 'buffering') return;
      this._hideTimer = setTimeout(() => {
        if (!this.ready || this.media.paused || this.media.ended) return;
        const focus = this.shadowRoot.activeElement;
        const focusInControls = focus && (focus.closest('.transport') || focus.closest('.top') || focus === this.$('center'));
        if (focusInControls || !this.$('rateMenu').hidden) return;
        this.$('player').classList.add('controls-hidden');
      }, delay);
    }
    setStatus(text, error = false) {
      if (!this.ready) return;
      this.$('status').textContent = text; this.$('status').classList.toggle('error', error);
    }
    emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true })); }
    setState(state, message) {
      const changed = this.state !== state; this.state = state; this.dataset.state = state; this.setStatus(message, state === 'error');
      if (changed) this.emit('pds-media-state', { state, label: this.label, currentTime: this.media?.currentTime || 0 });
      if (state === 'error') this.emit('pds-media-error', { message, code: this.media?.error?.code || null });
    }
    async setMedia(src, label = '媒體') {
      this._sourceInput = src || null; this._sourceLabel = String(label);
      if (!this.ready) return;
      const a = this.media, token = ++this.token;
      ++this._toggleToken; this._playPending = false;
      this._fetchAbort?.abort(); this._fetchAbort = new AbortController();
      release(this); const previousRate=a.playbackRate; a.pause(); this.stop(); this.closeRate(); this._suppressVideoClick = false;
      if (this.url) URL.revokeObjectURL(this.url); this.url = null;
      this.peaks = []; this.drawOverview(); this.label = String(label); this.$('title').textContent = this.label;
      if (!src) { a.removeAttribute('src'); a.load(); this.setState('empty', '請匯入媒體'); this.sync(); return; }
      this.url = src instanceof Blob ? URL.createObjectURL(src) : null;
      this.setState('loading', '載入中 · ' + this.label); a.src = this.url || String(src); a.defaultPlaybackRate=previousRate; a.load(); a.playbackRate=previousRate; this.revealControls(false);
      this.emit('pds-media-source', { label: this.label, localFile: src instanceof Blob });
      if (this.video || this.getAttribute('overview')==='live') return;
      // Overview is decoded from the supplied audio only. Large/streaming sources use live analysis.
      try {
        const limit = 32 * 1024 * 1024; let bytes;
        if (src instanceof Blob) { if (src.size > limit) return; bytes = await src.arrayBuffer(); }
        else {
          const response = await fetch(String(src), { signal: this._fetchAbort.signal });
          if (!response.ok || Number(response.headers.get('content-length')) > limit) { response.body?.cancel(); return; }
          if (response.body?.getReader) {
            const reader = response.body.getReader(), chunks = []; let length = 0;
            while (true) {
              const { done, value } = await reader.read(); if (done) break;
              length += value.byteLength;
              if (length > limit) { await reader.cancel(); return; }
              chunks.push(value);
            }
            const joined = new Uint8Array(length); let offset = 0;
            for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
            bytes = joined.buffer;
          } else { bytes = await response.arrayBuffer(); if (bytes.byteLength > limit) return; }
        }
        if (token !== this.token || !this.ready) return;
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        if (!this.ctx || this.ctx.state === 'closed') this.ctx = new AC();
        const decoded = await this.ctx.decodeAudioData(bytes);
        if (token !== this.token || !this.ready) return;
        const channel = decoded.getChannelData(0), bins = 96, step = Math.ceil(channel.length / bins);
        this.peaks = Array.from({ length: bins }, (_, i) => {
          let max = 0;
          for (let j = i * step, end = Math.min(channel.length, (i + 1) * step); j < end; j++) max = Math.max(max, Math.abs(channel[j]));
          return max;
        });
        this.drawOverview();
      } catch (error) {
        if (error.name !== 'AbortError' && token === this.token && this.ready && this.state !== 'error') this.setStatus('波形預覽不可用；仍可嘗試播放');
      }
    }
    setCaptions(src, label = '字幕') {
      if (!this.video || !this.ready) return;
      if (this.captionURL) URL.revokeObjectURL(this.captionURL);
      this.captionURL = src instanceof Blob ? URL.createObjectURL(src) : null;
      this.media.querySelectorAll('track').forEach(track => track.remove()); this.$('cc').disabled = true;
      if (!src) return;
      const track = document.createElement('track');
      track.kind = 'subtitles'; track.label = String(label); track.srclang = this.getAttribute('caption-lang') || 'zh-Hant';
      track.src = this.captionURL || String(src); track.default = true;
      this.listen(track, 'load', () => { track.track.mode = 'showing'; this.$('cc').disabled = false; this.$('cc').setAttribute('aria-pressed', 'true'); this.$('cc').setAttribute('aria-label', '隱藏字幕'); this.setStatus('已載入字幕'); });
      this.listen(track, 'error', () => this.setStatus('字幕無法載入，請檢查 WebVTT 格式'));
      this.media.append(track); track.track.mode = 'showing';
    }
    drawOverview() {
      if (this.video || !this.ready) return;
      this.$('peaks').innerHTML = this.peaks.map((value, i) => {
        const h = Math.max(1, Math.sqrt(value) * 32);
        return `<rect x="${(i * 320 / this.peaks.length).toFixed(2)}" y="${(20 - h / 2).toFixed(2)}" width="2" height="${h.toFixed(2)}" rx="1"/>`;
      }).join('');
    }
    async toggle(event) {
      if (!this.ready) return;
      const a = this.media;
      if (!a.getAttribute('src')) { this.setStatus('請先匯入媒體'); return; }
      if (!a.paused || this._playPending) { this.pause(); return; }
      const token = this.token, request = ++this._toggleToken;
      this._playPending = true; claim(this);
      try {
        if (!this.video) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            if (!this.ctx || this.ctx.state === 'closed') this.ctx = new AC();
            if (!this.analyser) {
              this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 1024; this.analyser.smoothingTimeConstant = .65;
              this.source = this.ctx.createMediaElementSource(a); this.source.connect(this.analyser); this.analyser.connect(this.ctx.destination);
              this.buf = new Float32Array(this.analyser.fftSize);
            }
            await this.ctx.resume();
          }
        }
        if (!this.ready || token !== this.token || request !== this._toggleToken) return;
        if (a.ended) a.currentTime = 0;
        await a.play();
        if (this.video && event?.detail > 0) { a.focus({ preventScroll: true }); this.scheduleHide(); }
      } catch (error) {
        if (this.ready && token === this.token && request === this._toggleToken && error.name !== 'AbortError') { release(this); this.setState('error', '播放失敗，請確認格式與來源權限'); this.revealControls(false); }
      } finally { if (request === this._toggleToken) this._playPending = false; }
    }
    play() { if (this.media?.paused && !this._playPending) return this.toggle(); return Promise.resolve(); }
    pause() { release(this); ++this._toggleToken; this._playPending = false; this.media?.pause(); this.stop(); this.sync(); if(this.ready) this.revealControls(false); }
    jump(seconds) {
      if (this.ready && Number.isFinite(this.media.duration)) this.media.currentTime = Math.min(this.media.duration, Math.max(0, this.media.currentTime + seconds));
      this.sync();
    }
    sync() {
      if (!this.ready || !this.media) return;
      const a = this.media, playing = !a.paused && !a.ended, t = a.currentTime || 0, duration = a.duration;
      const ratio = Number.isFinite(duration) && duration > 0 ? t / duration : 0;
      const time = `${fmt(t)} / ${fmt(duration)}`;
      if (this.$('time').textContent !== time) this.$('time').textContent = time;
      if (this.video) {
        this.$('seek').value = String(Math.round(ratio * 1000)); this.$('seek').setAttribute('aria-valuetext', time); this.$('volume').value = String(a.volume);
        if (this._lastMuted !== a.muted) { this._lastMuted = a.muted; this.$('mute').innerHTML = a.muted ? icons.mute : icons.volume; this.$('mute').setAttribute('aria-label', a.muted ? '取消靜音' : '靜音'); }
      } else this.$('progress').setAttribute('width', String(320 * ratio));
      this.$('player').classList.toggle('playing', playing);
      if (playing !== this._lastPlaying) {
        this._lastPlaying = playing;
        if (this.video) for (const id of ['play', 'center']) { this.$(id).innerHTML = playIcon(playing); this.$(id).setAttribute('aria-label', playing ? '暫停影片' : '播放影片'); }
        else { this.$('playMark').innerHTML = playIcon(playing); this.$('waveButton').setAttribute('aria-label', playing ? '暫停語音' : '播放語音'); this.$('waveButton').setAttribute('aria-pressed', String(playing)); }
      }
      if (a.playbackRate !== this._lastRate) {
        this._lastRate = a.playbackRate; this.$('rateButton').textContent = `${a.playbackRate}×`; this.$('rate').value = String(a.playbackRate);
        this.$('rateMenu').querySelectorAll('[data-rate]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === a.playbackRate)));
      }
      const now = performance.now();
      if (now - this._lastSyncEvent >= 250) { this._lastSyncEvent = now; this.emit('pds-media-time', { currentTime: t, duration: Number.isFinite(duration) ? duration : null, playbackRate: a.playbackRate }); }
    }
    refreshLoop() {
      if (!this.ready || this.media.paused || this.media.ended || document.hidden || !this._visible) this.stop(false);
      else this.start();
    }
    start() {
      if (this._unsubscribe || this.raf || !this.ready || document.hidden || !this._visible) return;
      let lastSync = 0;
      const update = frame => {
        if (!this.ready || this.media.paused || this.media.ended) { this.stop(); return; }
        const now = frame.now ?? performance.now(), mode = this.applyMotionMode(frame.effectiveMode);
        if (!this.video && this.analyser && mode === 'full') this.drawLive(mode); else this.resetSignal();
        if (now - lastSync >= 32) { lastSync = now; this.sync(); }
      };
      if (window.PDSMotionClock) this._unsubscribe = window.PDSMotionClock.subscribe(update, { element: this, maxFps: 60, essential: true });
      else {
        let previous = -Infinity;
        const frame = now => {
          this.raf = 0;
          if (!this.ready || this.media.paused || this.media.ended || document.hidden || !this._visible) return;
          if (now - previous >= 1000 / 60 - .5) { previous = now - (Number.isFinite(previous) ? (now - previous) % (1000 / 60) : 0); update({ now }); }
          this.raf = requestAnimationFrame(frame);
        };
        this.raf = requestAnimationFrame(frame);
      }
    }
    drawLive(effectiveMode = this.resolveMotionMode(this._globalMotionMode)) {
      if (!this.analyser || !this.ready || this.video || document.hidden || !this._visible || effectiveMode !== 'full') return;
      this.analyser.getFloatTimeDomainData(this.buf);
      let sum = 0; for (const value of this.buf) sum += value * value;
      const rms = Math.sqrt(sum / this.buf.length), n = 64, gain = 28;
      const points = Array.from({ length: n }, (_, i) => [i * 320 / (n - 1), 20 - Math.max(-17, Math.min(17, this.buf[Math.floor(i * this.buf.length / n)] * gain))]);
      let path = `M${points[0][0]} ${points[0][1].toFixed(2)}`;
      for (let i = 1; i < points.length - 1; i++) { const a = points[i], b = points[i + 1]; path += `Q${a[0].toFixed(1)} ${a[1].toFixed(2)} ${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(2)}`; }
      const last = points[points.length - 1]; path += `L${last[0]} ${last[1].toFixed(2)}`;
      this.$('wave').setAttribute('d', path); this.$('echo').setAttribute('d', path); this.$('echo').setAttribute('transform', `translate(0 ${Math.min(3, rms * 8).toFixed(2)})`); this._signalReset = false;
    }
    resetSignal() {
      if (this.video || !this.ready || this._signalReset) return;
      this.$('wave').setAttribute('d', 'M0 20H320'); this.$('echo').setAttribute('d', 'M0 20H320'); this.$('echo').removeAttribute('transform'); this._signalReset = true;
    }
    stop(reset = true) { this._unsubscribe?.(); this._unsubscribe = null; cancelAnimationFrame(this.raf); this.raf = 0; if (reset) this.resetSignal(); }
    attributeChangedCallback(name, oldValue, value) {
      if (oldValue === value || !this.ready) return;
      if (name === 'src') this.setMedia(value, this.getAttribute('label') || (this.video ? '影音典藏' : '動效語音'));
      else if (name === 'label') { this.label = value || ''; this._sourceLabel = this.label; this.$('title').textContent = this.label; }
      else if (name === 'poster' && this.video) this.media.poster = value || '';
      else if (name === 'muted') this.media.muted = value !== null;
      else if (name === 'loop') this.media.loop = value !== null;
      else if (name === 'captions-src' && this.video) this.setCaptions(value, '字幕');
    }
    disconnectedCallback() {
      if (!this.ready) return;
      release(this); ++this.token; ++this._toggleToken; this._playPending = false; this._fetchAbort?.abort(); this._events.abort(); this._observer?.disconnect(); this._scopeObserver?.disconnect(); clearTimeout(this._hideTimer);
      this.media.pause(); this.stop(); this.media.removeAttribute('src'); this.media.load();
      this.source?.disconnect(); this.analyser?.disconnect(); this.ctx?.close().catch(() => {});
      this.ctx = null; this.source = null; this.analyser = null; this.buf = null;
      if (this.url) URL.revokeObjectURL(this.url); if (this.captionURL) URL.revokeObjectURL(this.captionURL);
      this.url = null; this.captionURL = null; this.ready = false;
      this._lastPlaying = undefined; this._lastRate = undefined; this._lastMuted = undefined; this._signalReset = false;
    }
  }
  if (!customElements.get('pds-audio-player')) customElements.define('pds-audio-player', class extends PdsMedia {});
  if (!customElements.get('pds-video-player')) customElements.define('pds-video-player', class extends PdsMedia {});
})();
