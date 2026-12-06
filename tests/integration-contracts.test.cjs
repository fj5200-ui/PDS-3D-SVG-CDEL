/* Executes the actual component and motion modules with deterministic,
 * minimal DOM/Animation doubles. No rendering or browser-FPS claims. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createMotionClock } = require('../pds-motion-clock.js');

function fixture() {
  let time = 0, serial = 0;
  const raf = new Map(), timers = new Map(), all = [], revoked = [];
  const listeners = () => ({
    handlers: new Map(),
    addEventListener(type, handler, options = {}) {
      if (!this.handlers.has(type)) this.handlers.set(type, new Set());
      this.handlers.get(type).add(handler);
      options.signal?.addEventListener('abort', () => this.handlers.get(type).delete(handler), { once: true });
    },
    removeEventListener(type, handler) { this.handlers.get(type)?.delete(handler); },
    dispatchEvent(event) { for (const fn of this.handlers.get(event.type) || []) fn(event); }
  });
  const classList = () => ({
    values: new Set(), contains(value) { return this.values.has(value); },
    add(value) { this.values.add(value); }, remove(value) { this.values.delete(value); },
    toggle(value, force) { const on = force === undefined ? !this.values.has(value) : !!force; if (on) this.values.add(value); else this.values.delete(value); return on; }
  });
  function animation(target, timing = {}) {
    let state = 'running', current = 0, resolve, reject;
    const end = timing.iterations === Infinity ? Infinity : (Number(timing.duration) || 100) + (timing.delay || 0);
    const a = {
      effect: { target, getComputedTiming: () => ({ endTime: end }) },
      playbackRate: 1, id: '',
      finished: new Promise((yes, no) => { resolve = yes; reject = no; }),
      get playState() { return state; },
      get currentTime() { return current; }, set currentTime(v) { current = v; },
      pause() { state = 'paused'; }, play() { state = 'running'; },
      finish() { if (end === Infinity) throw Error('InvalidState'); current = end; state = 'finished'; resolve(a); },
      cancel() { state = 'idle'; current = null; reject(Error('AbortError')); }
    };
    all.push(a); return a;
  }
  function node(parent = null) {
    const n = Object.assign(listeners(), {
      nodeType: 1, isConnected: true, visible: true, parentElement: parent,
      classList: classList(), dataset: {}, children: [], style: {}, attrs: {},
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
      matches() { return false; },
      closest(selector) {
        if (selector.includes('.reduced') && this.classList.contains('reduced')) return this;
        if (selector.includes('.paused') && this.classList.contains('paused')) return this;
        return this.parentElement?.closest(selector) || null;
      },
      contains(child) { for (let n = child; n; n = n.parentElement) if (n === this) return true; return false; },
      getBoundingClientRect() { return { x: 0, y: 0, left: 0, right: 100, top: this.visible ? 0 : 10000, bottom: this.visible ? 40 : 10040, width: 100, height: 40 }; },
      getAnimations({ subtree = false } = {}) { return all.filter(a => a.playState !== 'idle' && (a.effect.target === this || subtree && this.contains(a.effect.target))); },
      animate(keyframes, timing) { return animation(this, timing); },
      querySelectorAll(selector) { return selector === '*' ? this.children : []; }, querySelector() { return null; }
    });
    if (parent) parent.children.push(n);
    return n;
  }
  const document = Object.assign(listeners(), { hidden: false, documentElement: node(), querySelectorAll: () => [],
    createElement(tag) { if (tag === 'a') return { click() {} }; return node(); }
  });
  const query = Object.assign(listeners(), { matches: false });
  const env = Object.assign(listeners(), { document, performance: { now: () => time },
    innerWidth: 1440, innerHeight: 900, matchMedia: () => query,
    requestAnimationFrame(callback) { raf.set(++serial, callback); return serial; },
    cancelAnimationFrame(id) { raf.delete(id); },
    setTimeout(callback, ms) { timers.set(++serial, { callback, due: time + ms }); return serial; },
    clearTimeout(id) { timers.delete(id); },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    console, MutationObserver: class { observe() {} disconnect() {} }
  });
  env.PDSMotionClock = createMotionClock(env);
  const context = vm.createContext({ window: env, document, PDSMotionClock: env.PDSMotionClock,
    matchMedia: env.matchMedia, requestAnimationFrame: env.requestAnimationFrame,
    cancelAnimationFrame: env.cancelAnimationFrame, setTimeout: env.setTimeout, clearTimeout: env.clearTimeout,
    MutationObserver: env.MutationObserver, AbortController, queueMicrotask,
    URL: { createObjectURL: () => 'blob:fixture-' + ++serial, revokeObjectURL: url => revoked.push(url) },
    Blob, console
  });
  for (const file of ['pds-components.js', 'pds-motion.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  function frame(t) {
    time = t; const pending = [...raf.values()]; raf.clear(); pending.forEach(fn => fn(t));
    for (const [id, timer] of [...timers]) if (timer.due <= t) { timers.delete(id); timer.callback(); }
  }
  function action(root, name) {
    const button = node(root); button.dataset.act = name;
    button.closest = selector => selector === '[data-act]' || selector === 'button' ? button : null;
    root.dispatchEvent({ type: 'click', target: button });
  }
  function stage() {
    const root = node(), mark = node(root);
    const svg = { querySelector: selector => selector === '.motion-mark' ? mark : null, querySelectorAll: () => [] };
    root.querySelector = selector => selector === 'svg' ? svg : null;
    return root;
  }
  return { env, document, frame, action, node, stage, animation, raf, timers, revoked,
    clock: env.PDSMotionClock, components: env.PDSComponents, motion: env.PDSMotion };
}

test('spinner pause/resume controls the captured timeline, not only a CSS class', async () => {
  const f = fixture(), root = f.node(), loader = f.node(root);
  root.querySelector = selector => selector === '.loader' ? loader : null;
  const a = f.animation(loader, { iterations: Infinity });
  const dispose = f.components.bind(root); await Promise.resolve();
  assert.ok(a.pdsHandle); f.frame(0); f.frame(20); assert.equal(a.currentTime, 20);
  f.action(root, 'pause-loader'); assert.equal(a.pdsHandle.state, 'paused');
  f.frame(100); assert.equal(a.currentTime, 20);
  f.action(root, 'pause-loader'); f.frame(120); f.frame(140); assert.equal(a.currentTime, 40);
  dispose(); assert.equal(f.clock.getStats().subscriptions, 0); f.clock.destroy();
});
test('local reduced-motion cancels already captured infinite decoration', async () => {
  const f = fixture(), root = f.node(), loader = f.node(root);
  const a = f.animation(loader, { iterations: Infinity });
  f.components.bind(root); await Promise.resolve(); f.frame(0);
  const input = f.node(root); input.checked = true; input.matches = selector => selector === '[data-reduce]';
  root.dispatchEvent({ type: 'input', target: input });
  assert.equal(a.playState, 'idle'); assert.equal(root.classList.contains('reduced'), true);
  assert.equal(f.clock.getStats().trackedGroups, 0);
  f.components.dispose(root); f.clock.destroy();
});
test('disposing an export before its timeout revokes the blob URL', async () => {
  const f = fixture(), root = f.node(); f.components.bind(root); await Promise.resolve();
  f.action(root, 'export'); assert.equal(f.revoked.length, 0); assert.equal(f.timers.size, 1);
  f.components.dispose(root); assert.equal(f.revoked.length, 1); assert.equal(f.timers.size, 0); f.clock.destroy();
});
test('motion replays cancel previous ownership, including local reduced-mode early return', () => {
  const f = fixture(), root = f.stage();
  const first = f.motion.play(root, 'spring'), second = f.motion.play(root, 'spring');
  assert.equal(first.pdsHandle.state, 'cancelled'); assert.equal(f.clock.getStats().trackedGroups, 1);
  root.classList.add('reduced'); const reduced = f.motion.play(root, 'spring');
  assert.equal(reduced.length, 0); assert.equal(second.pdsHandle.state, 'cancelled');
  assert.equal(f.clock.getStats().trackedGroups, 0); f.clock.destroy();
});
test('motion handle remains compatible with array returns and timeline controls', () => {
  const f = fixture(), root = f.stage(), result = f.motion.play(root, 'spring');
  assert.ok(Array.isArray(result)); assert.ok(result[0].finished instanceof Promise);
  result.pdsHandle.seek(300).pause(); f.frame(100); assert.equal(result[0].currentTime, 300);
  result.pdsHandle.resume(); f.frame(120); f.frame(140); assert.equal(result[0].currentTime, 320);
  f.clock.cleanup(root); assert.equal(result.pdsHandle.state, 'cancelled'); f.clock.destroy();
});
test('offscreen preview replay does not accumulate idle animation groups', () => {
  const f = fixture(), root = f.node(); root.visible = false; f.node(root);
  let previous;
  for (let n = 0; n < 20; n++) {
    const result = f.components.previewDepth(root, 'empty-state');
    if (previous) assert.equal(previous.pdsHandle.state, 'cancelled');
    assert.equal(f.clock.getStats().trackedGroups, 1); previous = result;
  }
  assert.equal(f.raf.size, 0); f.clock.cleanup(root); f.clock.destroy();
});
test('invalid motion identifiers and preview speeds are safely rejected', () => {
  const f = fixture(), root = f.stage();
  assert.equal(f.motion.play(root, 'unknown').length, 0);
  assert.equal(f.motion.play(root, 'spring', 0).length, 0);
  assert.equal(f.components.previewDepth(root, 'empty-state', 0).length, 0);
  assert.equal(f.components.previewDepth(root, 'empty-state', Infinity).length, 0);
  f.clock.destroy();
});
