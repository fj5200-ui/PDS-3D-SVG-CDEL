/* PDS Motion Clock 2.6.0 — dependency-free, opt-in 60 Hz animation ownership.
 * Measures JavaScript callbacks/updates, NOT compositor or painted-frame FPS.
 * Native Animation objects are never patched. Use the returned handle for
 * pause/resume/seek after capture; Animation.currentTime remains read/write.
 * https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame
 * https://developer.mozilla.org/en-US/docs/Web/API/Animation/finish
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = { createMotionClock: factory };
  } else if (!root.PDSMotionClock) {
    root.PDSMotionClock = factory(root);
  }
}(typeof window !== 'undefined' ? window : globalThis, function createMotionClock(env) {
  'use strict';
  var doc = env.document;
  var perf = env.performance;
  var now = function () { return perf && perf.now ? perf.now() : Date.now(); };
  if (!env.requestAnimationFrame || !env.cancelAnimationFrame) {
    throw new Error('PDS Motion Clock requires requestAnimationFrame.');
  }
  var TARGET = 60, STEP = 1000 / TARGET, EPSILON = 0.5;
  var subscriptions = new Set(), handles = new Set(), watched = new Map(), suspended = new Map();
  var measurements = new Set(), rafSamples = [], updateSamples = [], costs = [];
  var rafId = null, nextUpdate = null, destroyed = false, mode = 'system';
  var rafCount = 0, updateCount = 0, subscriberCalls = 0, errorCount = 0;
  var longTaskCount = 0, longTaskDuration = 0, longTaskObserver = null;
  var lifecycleOwners = new Map(), lifecycleObservers = new Map();
  var intersectionObserver = null;
  var mediaQuery = env.matchMedia ? env.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var longTasksSupported = !!(env.PerformanceObserver &&
    env.PerformanceObserver.supportedEntryTypes &&
    env.PerformanceObserver.supportedEntryTypes.indexOf('longtask') !== -1);

  function effectiveMode() { return mode === 'system' ? (mediaQuery && mediaQuery.matches ? 'reduced' : 'full') : mode; }
  function hidden() { return !!(doc && doc.hidden); }
  function connected(element) { return !element || element.isConnected !== false; }
  function visible(element) {
    if (!element) return true;
    var value = watched.get(element);
    return value ? value.visible : true;
  }
  // DOM contains() stops at a shadow boundary and does not follow slots.
  // Walk the composed ancestry as well, including nested closed shadow roots
  // when the caller provides a descendant reference.
  function composedParent(node) { return node && (node.assignedSlot || node.parentNode || node.host || null); }
  function inScope(scope, element) {
    if (!scope || !element) return false;
    if (scope === element || scope.contains?.(element)) return true;
    for (var node = composedParent(element); node; node = composedParent(node)) {
      if (node === scope) return true;
    }
    return false;
  }
  function suspendedElement(element) {
    if (!element || !suspended.size) return false;
    for (var scope of suspended.keys()) if (inScope(scope, element)) return true;
    return false;
  }
  function syncScopeRecords() {
    subscriptions.forEach(function (record) {
      var blocked = suspendedElement(record.element);
      if (record.scopeBlocked !== blocked) {
        record.scopeBlocked = blocked; resetRecord(record);
      }
    });
  }
  // A suspension generation is independent of user pause/seek state. A stale
  // release from a removed scope cannot affect a later lock on the same node.
  function suspend(scope) {
    if (destroyed || !scope || typeof scope.contains !== 'function') throw new TypeError('suspend requires a live element scope.');
    if (!connected(scope)) return function () {};
    var lock = suspended.get(scope);
    if (!lock) { lock = { count: 0 }; suspended.set(scope, lock); refreshLifecycle(scope); }
    lock.count++;
    syncScopeRecords(); stopTickIfIdle();
    var released = false;
    return function release() {
      if (released) return; released = true;
      if (suspended.get(scope) !== lock) return;
      if (--lock.count <= 0) { suspended.delete(scope); dropLifecycle(scope); }
      syncScopeRecords(); requestTick();
    };
  }
  function eligible(record) {
    return !record.paused && !suspendedElement(record.element) && connected(record.element) && visible(record.element) &&
      (record.essential || effectiveMode() === 'full');
  }
  function hasWork() {
    if (measurements.size) return true;
    return Array.from(subscriptions).some(eligible);
  }
  function resetRecord(record) { record.last = null; record.next = null; }
  function resetTiming() { nextUpdate = null; subscriptions.forEach(resetRecord); }
  function requestTick() {
    if (!destroyed && !hidden() && rafId === null && hasWork()) rafId = env.requestAnimationFrame(tick);
  }
  function stopTickIfIdle() {
    if ((destroyed || hidden() || !hasWork()) && rafId !== null) {
      env.cancelAnimationFrame(rafId); rafId = null; nextUpdate = null;
    }
  }
  function boundedPush(array, value) { array.push(value); if (array.length > 600) array.shift(); }
  function initialVisibility(element) {
    if (!connected(element)) return false;
    if (!element || typeof element.getBoundingClientRect !== 'function') return true;
    var box = element.getBoundingClientRect();
    var width = env.innerWidth || (doc && doc.documentElement.clientWidth) || Infinity;
    var height = env.innerHeight || (doc && doc.documentElement.clientHeight) || Infinity;
    return box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 && box.top < height && box.left < width;
  }
  // A document MutationObserver cannot see mutations inside shadow trees.
  // Share one observer per relevant physical root (not one per subscriber).
  // Observe both physical and composed ancestry so slot reassignment/reparenting
  // can rearm a fully idle clock, and paused/offscreen removal still cleans up.
  function lifecycleRoots(element) {
    var roots = new Set();
    if (doc && doc.documentElement) roots.add(doc.documentElement);
    function collectPhysical(node) {
      var root = node && node.getRootNode?.();
      while (root && root.host && !roots.has(root)) {
        roots.add(root); root = root.host.getRootNode?.();
      }
    }
    collectPhysical(element);
    for (var node = element; node; node = composedParent(node)) {
      if (node.assignedSlot) collectPhysical(node.assignedSlot);
    }
    return roots;
  }
  function releaseRoot(root) {
    var entry = lifecycleObservers.get(root);
    if (!entry || --entry.count > 0) return;
    entry.observer.disconnect();
    root.removeEventListener?.('slotchange', detachRemoved);
    lifecycleObservers.delete(root);
  }
  function refreshLifecycle(element) {
    if (!env.MutationObserver || !element) return;
    var old = lifecycleOwners.get(element) || new Set(), roots = lifecycleRoots(element);
    roots.forEach(function (root) {
      if (old.has(root)) return;
      var entry = lifecycleObservers.get(root);
      if (!entry) {
        var observer = new env.MutationObserver(detachRemoved);
        observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['slot','name'] });
        root.addEventListener?.('slotchange', detachRemoved);
        entry = { observer: observer, count: 0 }; lifecycleObservers.set(root, entry);
      }
      entry.count++;
    });
    old.forEach(function (root) { if (!roots.has(root)) releaseRoot(root); });
    lifecycleOwners.set(element, roots);
  }
  function dropLifecycle(element) {
    if (watched.has(element) || suspended.has(element)) return;
    var roots = lifecycleOwners.get(element);
    if (!roots) return;
    lifecycleOwners.delete(element); roots.forEach(releaseRoot);
  }
  function detachRemoved(records) {
    if (destroyed) return;
    // Media counters and live labels replace text nodes frequently. Their
    // text-only mutations cannot change scope ancestry or remove an element.
    if (Array.isArray(records) && records.length && !records.some(function (record) {
      if (record.type === 'attributes') return record.attributeName === 'slot' || record.target.localName === 'slot';
      return Array.from(record.addedNodes || []).concat(Array.from(record.removedNodes || [])).some(function (node) {
        return node.nodeType === 1 || node.nodeType === 11;
      });
    })) return;
    Array.from(subscriptions).forEach(function (record) {
      if (subscriptions.has(record) && record.element && !connected(record.element)) {
        record.unsubscribe();
        if (record.onDetach) record.onDetach();
      }
    });
    Array.from(suspended.keys()).forEach(function (scope) {
      if (!connected(scope)) { suspended.delete(scope); dropLifecycle(scope); }
    });
    // A connected node may have moved into or out of a shadow tree.
    Array.from(lifecycleOwners.keys()).forEach(refreshLifecycle);
    syncScopeRecords(); stopTickIfIdle(); requestTick();
  }
  function observeElement(element) {
    if (!element) return;
    var current = watched.get(element);
    if (current) { current.count++; return; }
    watched.set(element, { count: 1, visible: initialVisibility(element) });
    if (intersectionObserver) intersectionObserver.observe(element);
    refreshLifecycle(element);
  }
  function unobserveElement(element) {
    if (!element) return;
    var current = watched.get(element);
    if (!current || --current.count > 0) return;
    watched.delete(element);
    if (intersectionObserver) intersectionObserver.unobserve(element);
    dropLifecycle(element);
  }
  if (env.IntersectionObserver) {
    intersectionObserver = new env.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var current = watched.get(entry.target);
        if (!current) return;
        var inView = !!entry.isIntersecting && entry.intersectionRatio > 0;
        if (current.visible !== inView) {
          current.visible = inView;
          subscriptions.forEach(function (record) { if (record.element === entry.target) resetRecord(record); });
        }
      });
      stopTickIfIdle(); requestTick();
    }, { threshold: 0 });
  }
  function viewportChanged() {
    if (intersectionObserver) return;
    watched.forEach(function (state, element) {
      var value = initialVisibility(element);
      if (state.visible !== value) {
        state.visible = value;
        subscriptions.forEach(function (record) { if (record.element === element) resetRecord(record); });
      }
    });
    detachRemoved(); requestTick();
  }
  function subscribe(callback, options, onDetach) {
    if (destroyed) throw new Error('PDS Motion Clock has been destroyed.');
    if (typeof callback !== 'function') throw new TypeError('callback must be a function.');
    options = options || {};
    var requested = options.maxFps === undefined ? TARGET : Number(options.maxFps);
    if (!Number.isFinite(requested) || requested <= 0) throw new RangeError('maxFps must be positive and finite.');
    var record = { callback: callback, element: options.element || null,
      essential: !!options.essential, interval: 1000 / Math.min(TARGET, requested),
      created: now(), activeElapsed: 0, last: null, next: null, paused: false,
      onDetach: onDetach || null, unsubscribe: null, scopeBlocked: suspendedElement(options.element) };
    var removed = false;
    function unsubscribe() {
      if (removed) return;
      removed = true; subscriptions.delete(record); unobserveElement(record.element); stopTickIfIdle();
    }
    unsubscribe.pause = function () { if (!removed) { record.paused = true; resetRecord(record); stopTickIfIdle(); } };
    unsubscribe.resume = function () { if (!removed) { record.paused = false; resetRecord(record); requestTick(); } };
    record.unsubscribe = unsubscribe;
    subscriptions.add(record); observeElement(record.element); requestTick();
    return unsubscribe;
  }
  function tick(timestamp) {
    rafId = null;
    if (destroyed || hidden()) { resetTiming(); return; }
    var tickStart = now();
    rafCount++; boundedPush(rafSamples, timestamp);
    measurements.forEach(function (measurement) { measurement.raf.push(timestamp); });
    // One update at most per rAF. Missed time is represented by deltaMs;
    // there is never an unbounded catch-up loop after a slow frame.
    if (nextUpdate === null || timestamp + EPSILON >= nextUpdate) {
      if (nextUpdate === null) nextUpdate = timestamp;
      nextUpdate += (Math.floor(Math.max(0, timestamp + EPSILON - nextUpdate) / STEP) + 1) * STEP;
      updateCount++; boundedPush(updateSamples, timestamp);
      measurements.forEach(function (measurement) { measurement.updates.push(timestamp); });
      Array.from(subscriptions).forEach(function (record) {
        if (!subscriptions.has(record)) return;
        if (record.element && !connected(record.element)) {
          record.unsubscribe(); if (record.onDetach) record.onDetach(); return;
        }
        if (!eligible(record)) { resetRecord(record); return; }
        if (record.next !== null && timestamp + EPSILON < record.next) return;
        if (record.next === null) record.next = timestamp;
        record.next += (Math.floor(Math.max(0, timestamp + EPSILON - record.next) / record.interval) + 1) * record.interval;
        var delta = record.last === null ? 0 : Math.max(0, timestamp - record.last);
        record.last = timestamp; record.activeElapsed += delta;
        try {
          subscriberCalls++;
          record.callback({ now: timestamp, deltaMs: delta,
            elapsedMs: Math.max(0, timestamp - record.created), activeElapsedMs: record.activeElapsed,
            effectiveMode: effectiveMode(), targetFps: TARGET });
        } catch (error) {
          errorCount++;
          if (env.console && env.console.error) env.console.error('PDS Motion Clock subscriber failed:', error);
        }
      });
    }
    var cost = Math.max(0, now() - tickStart);
    boundedPush(costs, cost);
    measurements.forEach(function (measurement) { measurement.costs.push(cost); });
    requestTick();
  }
  function emitMode() {
    var detail = { mode: mode, effectiveMode: effectiveMode() };
    if (doc && doc.documentElement) doc.documentElement.setAttribute('data-pds-motion', detail.effectiveMode);
    if (doc && doc.dispatchEvent && env.CustomEvent) doc.dispatchEvent(new env.CustomEvent('pds:motionchange', { detail: detail }));
  }
  function modeChanged() {
    resetTiming();
    Array.from(handles).forEach(function (handle) { handle._modeChanged(); });
    emitMode(); stopTickIfIdle(); requestTick();
  }
  function setMode(value) {
    if (['system', 'full', 'reduced', 'off'].indexOf(value) === -1) throw new TypeError('Unknown motion mode: ' + value);
    if (destroyed) throw new Error('PDS Motion Clock has been destroyed.');
    mode = value; modeChanged(); return effectiveMode();
  }
  function visibilityChanged() {
    resetTiming();
    if (hidden()) {
      stopTickIfIdle();
      Array.from(measurements).forEach(function (measurement) { measurement.finish('visibility-changed'); });
    } else requestTick();
  }
  function animationEnd(animation) {
    var timing = animation.effect && animation.effect.getComputedTiming();
    return timing && typeof timing.endTime === 'number' ? timing.endTime : Infinity;
  }
  function cancelAnimation(animation) {
    // A replay creates a fresh native finished promise. Observe its rejection
    // before cancel so our cleanup cannot create an unhandled rejection.
    animation.finished.catch(function () {});
    animation.cancel();
  }
  function resolveElement(source, options, animations) {
    if (options.element) return options.element.host || options.element;
    if (source && !Array.isArray(source) && source.nodeType) return source.host || (source.nodeType === 9 ? null : source);
    var target = animations[0] && animations[0].effect && animations[0].effect.target;
    return target || null;
  }
  function trackAnimations(source, options) {
    if (destroyed) throw new Error('PDS Motion Clock has been destroyed.');
    options = options || {};
    var sourceAnimations = Array.isArray(source) ? source :
      (source && typeof source.getAnimations === 'function' ? source.getAnimations({ subtree: true }) : []);
    var animations = Array.from(new Set(sourceAnimations)).filter(function (animation) {
      // Time-based animations only. Scroll/ViewTimeline percentage times are
      // deliberately excluded instead of coercing CSSNumericValue to a number.
      return animation && typeof animation.pause === 'function' &&
        (animation.currentTime === null || typeof animation.currentTime === 'number');
    });
    var element = resolveElement(source, options, animations);
    var state = options.autoplay === false ? 'paused' : 'running', closed = false;
    var done = new Set(), stop = null, resolveFinished;
    var finished = new Promise(function (resolve) { resolveFinished = resolve; });
    animations.forEach(function (animation) {
      // Register cancellation rejection handling without replacing the promise.
      animation.finished.catch(function () {});
      var time = animation.currentTime === null ? 0 : animation.currentTime;
      animation.pause(); animation.currentTime = time;
    });
    function finishHandle(status) {
      state = status; if (stop) { stop(); stop = null; }
      handles.delete(handle); resolveFinished({ status: status, count: animations.length });
    }
    function applyReducedState() {
      if (options.essential || effectiveMode() === 'full' || closed) return false;
      animations.forEach(function (animation) {
        if (done.has(animation)) return;
        var end = animationEnd(animation), rate = animation.playbackRate;
        if (Number.isFinite(end) && rate !== 0) {
          try { animation.finish(); } catch (_) { cancelAnimation(animation); }
        } else cancelAnimation(animation); // Infinite decoration returns to its base state.
        done.add(animation);
      });
      finishHandle('finished'); return true;
    }
    function drive(frame) {
      if (state !== 'running' || closed) return;
      animations.forEach(function (animation) {
        if (done.has(animation)) return;
        if (animation.playState === 'idle') { done.add(animation); return; }
        // An explicit native seek is respected by reading currentTime each tick.
        if (animation.playState === 'running') animation.pause();
        var time = typeof animation.currentTime === 'number' ? animation.currentTime : 0;
        var rate = animation.playbackRate, end = animationEnd(animation);
        var next = time + frame.deltaMs * rate;
        if (rate > 0 && Number.isFinite(end) && next >= end || rate < 0 && next <= 0) {
          animation.currentTime = rate < 0 ? 0 : end;
          try { animation.finish(); } catch (_) { /* Zero-rate animations stay paused. */ }
          done.add(animation);
        } else animation.currentTime = Math.max(0, next);
      });
      if (done.size === animations.length) finishHandle('finished');
    }
    function arm() {
      if (closed || applyReducedState()) return;
      handles.add(handle);
      if (!stop) stop = subscribe(drive, { element: element, essential: options.essential, maxFps: TARGET }, function () { handle.cancel(); });
      if (state === 'paused') stop.pause(); else stop.resume();
    }
    var handle = {
      animations: animations, finished: finished,
      get state() { return state; },
      pause: function () {
        if (!closed && state !== 'finished') { state = 'paused'; if (stop) stop.pause(); }
        return handle;
      },
      resume: function () {
        if (closed) return handle;
        if (state === 'finished') {
          done.clear();
          animations.forEach(function (animation) {
            animation.pause();
            animation.currentTime = animation.playbackRate < 0 && Number.isFinite(animationEnd(animation)) ? animationEnd(animation) : 0;
            animation.finished.catch(function () {});
          });
        }
        state = 'running'; arm(); return handle;
      },
      seek: function (milliseconds) {
        if (closed) return handle;
        if (!Number.isFinite(milliseconds)) throw new TypeError('seek requires finite milliseconds.');
        done.clear();
        animations.forEach(function (animation) {
          animation.pause(); animation.currentTime = Math.max(0, milliseconds);
          animation.finished.catch(function () {});
        });
        if (state === 'finished') state = 'paused';
        arm(); return handle;
      },
      cancel: function () {
        if (closed) return;
        closed = true; animations.forEach(cancelAnimation); finishHandle('cancelled');
      },
      dispose: function (disposeOptions) {
        if (closed) return;
        closed = true; finishHandle('disposed');
        if (disposeOptions && disposeOptions.resumeNative && !hidden() && effectiveMode() === 'full') {
          animations.forEach(function (animation) { if (animation.playState !== 'idle' && animation.playState !== 'finished') animation.play(); });
        }
      },
      _modeChanged: applyReducedState,
      _element: element
    };
    if (!animations.length) finishHandle('finished');
    else arm();
    return handle;
  }
  function cleanup(element) {
    Array.from(handles).forEach(function (handle) {
      if (handle._element === element || inScope(element, handle._element)) handle.cancel();
    });
    Array.from(subscriptions).forEach(function (record) {
      if (record.element === element || inScope(element, record.element)) record.unsubscribe();
    });
    Array.from(suspended.keys()).forEach(function (scope) {
      if (inScope(element, scope)) { suspended.delete(scope); dropLifecycle(scope); }
    });
    syncScopeRecords(); stopTickIfIdle(); requestTick();
  }
  function percentile(values, fraction) {
    if (!values.length) return null;
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
  }
  function intervals(timestamps) { return timestamps.slice(1).map(function (t, i) { return t - timestamps[i]; }); }
  function fps(timestamps) { return timestamps.length < 2 ? null : (timestamps.length - 1) * 1000 / (timestamps[timestamps.length - 1] - timestamps[0]); }
  function summary(raf, updates, work) {
    return { rafCallbackFps: fps(raf), schedulerUpdateFps: fps(updates),
      p95FrameIntervalMs: percentile(intervals(raf), .95), p95UpdateIntervalMs: percentile(intervals(updates), .95),
      schedulerCost: { meanMs: work.length ? work.reduce(function (sum, value) { return sum + value; }, 0) / work.length : null,
        p95Ms: percentile(work, .95), maxMs: work.length ? Math.max.apply(Math, work) : null } };
  }
  function getStats() {
    var after = now() - 2000;
    return Object.assign({ version: '2.6.0', targetFps: TARGET, acceptableRange: [55, 65],
      mode: mode, effectiveMode: effectiveMode(), hidden: hidden(), destroyed: destroyed,
      subscriptions: subscriptions.size, activeSubscriptions: hidden() ? 0 : Array.from(subscriptions).filter(eligible).length,
      trackedGroups: handles.size, watchedElements: watched.size, suspendedScopes: suspended.size, lifecycleRoots: lifecycleObservers.size, rafPending: rafId !== null,
      totalRafCallbacks: rafCount, totalSchedulerUpdates: updateCount, totalSubscriberCalls: subscriberCalls,
      subscriberErrors: errorCount, longTasks: { supported: longTasksSupported, count: longTasksSupported ? longTaskCount : null,
        totalDurationMs: longTasksSupported ? longTaskDuration : null },
      limitation: 'JavaScript callback/update cadence only; painted/compositor frame rate is not measured.'
    }, summary(rafSamples.filter(function (t) { return t >= after; }), updateSamples.filter(function (t) { return t >= after; }), costs));
  }
  function measure(durationMs) {
    durationMs = durationMs === undefined ? 5000 : Number(durationMs);
    if (!Number.isFinite(durationMs) || durationMs < 250 || durationMs > 60000) return Promise.reject(new RangeError('Measurement duration must be 250–60000 ms.'));
    if (destroyed || hidden()) return Promise.reject(new Error('Measurement requires a live, visible document.'));
    return new Promise(function (resolve) {
      var start = now(), timer;
      var measurement = { startTime: start, raf: [], updates: [], costs: [], tasks: [], finish: null };
      measurement.finish = function (reason) {
        if (longTaskObserver && longTaskObserver.takeRecords) processLongTasks(longTaskObserver.takeRecords());
        if (!measurements.delete(measurement)) return;
        if (timer !== undefined) env.clearTimeout(timer);
        var result = summary(measurement.raf, measurement.updates, measurement.costs);
        var measuredFps = result.schedulerUpdateFps;
        resolve(Object.assign({ requestedDurationMs: durationMs, durationMs: now() - start,
          completed: !reason, interruptedBy: reason || null, targetFps: TARGET, acceptableRange: [55, 65],
          withinTarget: reason || measuredFps === null ? false : measuredFps >= 55 && measuredFps <= 65,
          samples: { raf: measurement.raf.length, updates: measurement.updates.length },
          longTasks: { supported: longTasksSupported, count: longTasksSupported ? measurement.tasks.length : null,
            totalDurationMs: longTasksSupported ? measurement.tasks.reduce(function (sum, task) { return sum + task; }, 0) : null,
            maxDurationMs: longTasksSupported ? Math.max.apply(Math, [0].concat(measurement.tasks)) : null },
          limitation: 'Measures rAF callback and scheduler update cadence, not painted/compositor FPS. Hardware, browser load and display refresh rate can prevent 55–65 FPS.'
        }, result));
        stopTickIfIdle();
      };
      measurements.add(measurement);
      // This timer ends measurement only; animation updates never use a timer.
      timer = env.setTimeout(function () { measurement.finish(null); }, durationMs);
      requestTick();
    });
  }
  function processLongTasks(entries) {
    entries.forEach(function (entry) {
      longTaskCount++; longTaskDuration += entry.duration;
      measurements.forEach(function (measurement) {
        if (entry.startTime >= measurement.startTime) measurement.tasks.push(entry.duration);
      });
    });
  }
  if (longTasksSupported) {
    try {
      longTaskObserver = new env.PerformanceObserver(function (list) {
        processLongTasks(list.getEntries());
      });
      longTaskObserver.observe({ type: 'longtask', buffered: false });
    } catch (_) { longTasksSupported = false; longTaskObserver = null; }
  }
  if (doc) doc.addEventListener('visibilitychange', visibilityChanged);
  if (mediaQuery) {
    if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', modeChanged);
    else if (mediaQuery.addListener) mediaQuery.addListener(modeChanged);
  }
  if (!intersectionObserver && env.addEventListener) {
    env.addEventListener('scroll', viewportChanged, { passive: true, capture: true });
    env.addEventListener('resize', viewportChanged, { passive: true });
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true; suspended.clear();
    Array.from(handles).forEach(function (handle) { handle.cancel(); });
    Array.from(subscriptions).forEach(function (record) { record.unsubscribe(); });
    Array.from(measurements).forEach(function (measurement) { measurement.finish('destroyed'); });
    stopTickIfIdle();
    if (intersectionObserver) intersectionObserver.disconnect();
    lifecycleObservers.forEach(function (entry, root) {
      entry.observer.disconnect(); root.removeEventListener?.('slotchange', detachRemoved);
    });
    lifecycleObservers.clear(); lifecycleOwners.clear();
    if (longTaskObserver) longTaskObserver.disconnect();
    if (doc) doc.removeEventListener('visibilitychange', visibilityChanged);
    if (mediaQuery) {
      if (mediaQuery.removeEventListener) mediaQuery.removeEventListener('change', modeChanged);
      else if (mediaQuery.removeListener) mediaQuery.removeListener(modeChanged);
    }
    if (!intersectionObserver && env.removeEventListener) {
      env.removeEventListener('scroll', viewportChanged, true);
      env.removeEventListener('resize', viewportChanged);
    }
  }
  emitMode();
  return { subscribe: subscribe, trackAnimations: trackAnimations,
    play: function (element, keyframes, timing, options) {
      return trackAnimations([element.animate(keyframes, timing)], Object.assign({ element: element }, options || {}));
    }, setMode: setMode, cleanup: cleanup, suspend: suspend, getStats: getStats, measure: measure, destroy: destroy };
}));
