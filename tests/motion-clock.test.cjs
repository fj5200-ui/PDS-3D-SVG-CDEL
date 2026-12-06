/* Deterministic scheduler contracts. These tests simulate rAF timestamps;
 * they are NOT a real browser, physical-display, or paint-FPS benchmark.
 * Run: node --test tests/motion-clock.test.cjs
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMotionClock } = require('../pds-motion-clock.js');

function eventTarget(extra = {}) {
  const listeners = new Map();
  return Object.assign({
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatchEvent(event) { for (const fn of listeners.get(event.type) || []) fn(event); },
    emit(type) { this.dispatchEvent({ type }); },
    listenerCount() { return [...listeners.values()].reduce((n, s) => n + s.size, 0); }
  }, extra);
}
function harness({ observer = true, reduced = false } = {}) {
  let time = 0, id = 0;
  const frames = new Map(), timers = new Map(), io = [], mo = [];
  const element = (visible = true) => ({
    isConnected: true, nodeType: 1, attrs: {}, visible,
    setAttribute(k, v) { this.attrs[k] = v; },
    getBoundingClientRect() { return { width: 100, height: 40, left: 0, right: 100, top: this.visible ? 0 : 10000, bottom: this.visible ? 40 : 10040 }; },
    contains(other) { return other === this; }
  });
  const doc = eventTarget({ hidden: false, documentElement: element() });
  const query = eventTarget({ matches: reduced });
  const env = eventTarget({ document: doc, performance: { now: () => time },
    innerWidth: 1440, innerHeight: 900, matchMedia: () => query,
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(token) { frames.delete(token); },
    setTimeout(fn, delay) { timers.set(++id, { fn, due: time + delay }); return id; },
    clearTimeout(token) { timers.delete(token); },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
    MutationObserver: class { constructor(cb) { this.cb = cb; mo.push(this); } observe() {} disconnect() {} },
    console: { error() {} }
  });
  if (observer) env.IntersectionObserver = class {
    constructor(cb) { this.cb = cb; io.push(this); }
    observe() {} unobserve() {} disconnect() {}
  };
  function frame(t) {
    time = t;
    const callbacks = [...frames.values()]; frames.clear();
    callbacks.forEach(fn => fn(t));
    for (const [token, task] of [...timers]) if (task.due <= time) { timers.delete(token); task.fn(); }
  }
  function run(hz, duration, start = time) {
    for (let n = 0; n <= Math.floor(duration * hz / 1000); n++) frame(start + n * 1000 / hz);
  }
  return { env, doc, query, element, frame, run, frames, timers,
    clock: createMotionClock(env),
    intersect(el, visible) { el.visible = visible; io[0].cb([{ target: el, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 }]); },
    detach(el) { el.isConnected = false; for (const observer of mo) observer.cb([]); }
  };
}
function fakeAnimation({ duration = 100, rate = 1, time = 0 } = {}) {
  let state = 'running', current = time, resolve, reject;
  const finished = new Promise((yes, no) => { resolve = yes; reject = no; });
  const animation = {
    effect: { getComputedTiming: () => ({ endTime: duration }) }, playbackRate: rate,
    finished, finishCalls: 0, cancelCalls: 0,
    get currentTime() { return current; }, set currentTime(value) { current = value; },
    get playState() { return state; },
    pause() { state = 'paused'; }, play() { state = 'running'; },
    finish() { if (!rate || duration === Infinity && rate > 0) throw new Error('InvalidState'); state = 'finished'; current = rate < 0 ? 0 : duration; this.finishCalls++; resolve(this); },
    cancel() { state = 'idle'; current = null; this.cancelCalls++; reject(new Error('AbortError')); }
  };
  return animation;
}

test('single global rAF; 120 Hz source dispatches 60 Hz and lower subscribers', () => {
  const h = harness();
  assert.equal(h.frames.size, 0);
  const values = [], lower = [], capped = [];
  const a = h.clock.subscribe(f => values.push(f));
  const b = h.clock.subscribe(f => lower.push(f), { maxFps: 30 });
  const c = h.clock.subscribe(f => capped.push(f), { maxFps: 120 });
  assert.equal(h.frames.size, 1);
  h.run(120, 1000);
  assert.equal(values.length, 61);
  assert.equal(lower.length, 31);
  assert.equal(capped.length, 61);
  assert.equal(values.at(-1).activeElapsedMs, 1000);
  assert.equal(h.clock.getStats().rafCallbackFps, 120);
  assert.equal(h.clock.getStats().schedulerUpdateFps, 60);
  assert.equal(h.frames.size, 1);
  a(); b(); c(); assert.equal(h.frames.size, 0); h.clock.destroy();
});
test('144 Hz and 59.94 Hz sources do not alter elapsed animation time', () => {
  for (const hz of [144, 59.94]) {
    const h = harness(), values = [];
    h.clock.subscribe(f => values.push(f)); h.run(hz, 5000);
    const stats = h.clock.getStats();
    assert.ok(stats.schedulerUpdateFps >= 55 && stats.schedulerUpdateFps <= 65);
    assert.ok(Math.abs(values.at(-1).activeElapsedMs - values.at(-1).elapsedMs) < 1e-8);
    h.clock.destroy();
  }
});
test('slow frame delivers actual delta once, never a catch-up burst', () => {
  const h = harness(), values = [];
  h.clock.subscribe(f => values.push(f)); h.frame(0); h.frame(250);
  assert.equal(values.length, 2); assert.equal(values[1].deltaMs, 250);
  h.frame(258); assert.equal(values.length, 2); h.clock.destroy();
});
test('reduced/off suspend decoration, retain essential sync and emit mode events', () => {
  const h = harness(), decoration = [], essential = [], events = [];
  h.doc.addEventListener('pds:motionchange', event => events.push(event.detail));
  h.clock.subscribe(f => decoration.push(f)); h.clock.subscribe(f => essential.push(f), { essential: true });
  h.frame(0); h.clock.setMode('reduced'); h.frame(100);
  assert.equal(decoration.length, 1); assert.equal(essential.length, 2);
  assert.equal(essential[1].effectiveMode, 'reduced');
  h.clock.setMode('off'); h.frame(200); assert.equal(essential.length, 3);
  h.clock.setMode('system'); h.query.matches = true; h.query.emit('change');
  assert.equal(h.clock.getStats().effectiveMode, 'reduced');
  assert.deepEqual(events.at(-1), { mode: 'system', effectiveMode: 'reduced' });
  h.clock.destroy();
});
test('hidden page suspends; resume preserves wall time without decorative jump', () => {
  const h = harness(), values = [];
  h.clock.subscribe(f => values.push(f), { essential: true }); h.frame(0); h.frame(20);
  h.doc.hidden = true; h.doc.emit('visibilitychange'); assert.equal(h.frames.size, 0);
  h.frame(1000); assert.equal(values.length, 2);
  h.doc.hidden = false; h.doc.emit('visibilitychange'); h.frame(1100);
  assert.equal(values[2].deltaMs, 0); assert.equal(values[2].elapsedMs, 1100);
  assert.equal(values[2].activeElapsedMs, 20); h.clock.destroy();
});
test('offscreen elements stop scheduling; removal releases subscriptions', () => {
  const h = harness(), el = h.element(), values = [];
  h.clock.subscribe(f => values.push(f), { element: el }); h.frame(0); h.frame(20);
  h.intersect(el, false); assert.equal(h.frames.size, 0);
  h.intersect(el, true); h.frame(500); assert.equal(values.at(-1).deltaMs, 0);
  h.detach(el); assert.equal(h.clock.getStats().subscriptions, 0);
  assert.equal(h.clock.getStats().watchedElements, 0); assert.equal(h.frames.size, 0); h.clock.destroy();
});
test('no IntersectionObserver uses scroll/resize visibility fallback', () => {
  const h = harness({ observer: false }), el = h.element(false);
  let count = 0; h.clock.subscribe(() => count++, { element: el });
  assert.equal(h.frames.size, 0); el.visible = true; h.env.emit('scroll'); h.frame(0);
  assert.equal(count, 1); h.clock.destroy(); assert.equal(h.env.listenerCount(), 0);
});
test('captured animation supports pause, seek, native currentTime and finish promise', async () => {
  const h = harness(), el = h.element(), a = fakeAnimation({ duration: 150 });
  const originalFinished = a.finished, handle = h.clock.trackAnimations([a], { element: el });
  assert.equal(a.finished, originalFinished); h.frame(0); h.frame(20);
  assert.equal(a.currentTime, 20); handle.pause(); h.frame(100); assert.equal(a.currentTime, 20);
  handle.seek(40); handle.resume(); h.frame(120); h.frame(140); assert.equal(a.currentTime, 60);
  a.currentTime = 100; h.frame(160); assert.equal(a.currentTime, 120);
  h.frame(200); assert.equal(a.currentTime, 150); assert.equal(a.finishCalls, 1);
  await a.finished; assert.equal(handle.state, 'finished');
  assert.deepEqual(await handle.finished, { status: 'finished', count: 1 });
  assert.equal(h.clock.getStats().subscriptions, 0); h.clock.destroy();
});
test('reduced capture finishes finite transitions and cancels infinite decoration', async () => {
  const h = harness({ reduced: true }), finite = fakeAnimation(), infinite = fakeAnimation({ duration: Infinity });
  const handle = h.clock.trackAnimations([finite, infinite]);
  assert.equal(finite.finishCalls, 1); assert.equal(infinite.cancelCalls, 1);
  assert.equal(handle.state, 'finished'); assert.equal(h.frames.size, 0);
  await handle.finished; h.clock.destroy();
});
test('detached captured element cancels animations and releases the clock', () => {
  const h = harness(), el = h.element(), a = fakeAnimation({ duration: Infinity });
  const handle = h.clock.trackAnimations([a], { element: el }); h.frame(0); h.detach(el);
  assert.equal(handle.state, 'cancelled'); assert.equal(a.cancelCalls, 1);
  assert.equal(h.clock.getStats().trackedGroups, 0); assert.equal(h.frames.size, 0); h.clock.destroy();
});
test('measurement labels simulated callback cadence and reports unsupported long tasks', async () => {
  const h = harness(); const pending = h.clock.measure(1000); h.run(120, 1000);
  const result = await pending;
  assert.equal(result.rafCallbackFps, 120); assert.equal(result.schedulerUpdateFps, 60);
  assert.equal(result.completed, true); assert.equal(result.withinTarget, true);
  assert.equal(result.longTasks.supported, false); assert.equal(result.longTasks.count, null);
  assert.match(result.limitation, /not painted/); assert.equal(h.frames.size, 0); h.clock.destroy();
});
test('measurement interrupted by hiding is not an FPS pass', async () => {
  const h = harness(); const pending = h.clock.measure(1000); h.frame(0); h.frame(17);
  h.doc.hidden = true; h.doc.emit('visibilitychange');
  const result = await pending; assert.equal(result.completed, false);
  assert.equal(result.withinTarget, false); assert.equal(result.interruptedBy, 'visibility-changed'); h.clock.destroy();
});
test('destroy releases active work, timers and event listeners', async () => {
  const h = harness(); const pending = h.clock.measure(1000);
  h.clock.subscribe(() => {}); h.clock.destroy();
  assert.equal((await pending).interruptedBy, 'destroyed');
  assert.equal(h.frames.size, 0); assert.equal(h.timers.size, 0); assert.equal(h.doc.listenerCount(), 0);
  assert.equal(h.query.listenerCount(), 0); assert.throws(() => h.clock.subscribe(() => {}), /destroyed/);
});


test('nested overlay suspension preserves user pause state and skips covered frames', () => {
  const h=harness(), covered=h.element(), other=h.element(), one=fakeAnimation({duration:1000}),two=fakeAnimation({duration:1000});
  const a=h.clock.trackAnimations([one],{element:covered}), b=h.clock.trackAnimations([two],{element:other});
  h.frame(0);h.frame(20);assert.equal(one.currentTime,20);
  const release1=h.clock.suspend(covered),release2=h.clock.suspend(covered);
  h.frame(40);assert.equal(one.currentTime,20);assert.equal(a.state,'running');assert.equal(two.currentTime,40);
  release1();h.frame(60);assert.equal(one.currentTime,20);
  release2();h.frame(80);assert.equal(one.currentTime,20);h.frame(100);assert.equal(one.currentTime,40);
  a.pause();const release3=h.clock.suspend(covered);release3();h.frame(120);assert.equal(one.currentTime,40);assert.equal(a.state,'paused');
  release3();assert.equal(h.clock.getStats().suspendedScopes,0);a.cancel();b.cancel();h.clock.destroy();
});
