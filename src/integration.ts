/** PDS 3D SVG V2.9.1 integration adapter. No framework/runtime dependency.
 * Use createIntegration(window), or the browser UMD global PDSIntegrate.
 * SVG input is SVG text from the bundled package, never a URL to fetch.
 */
export type Theme = 'light' | 'dark' | 'system';
export type MotionMode = 'system' | 'full' | 'reduced' | 'off';
export interface MountOptions { theme?: Theme; motionMode?: MotionMode; }
export interface SVGOptions extends MountOptions { animated?: boolean; }
export interface MotionOptions extends MountOptions { autoplay?: boolean; speed?: number; }
export interface BaseHandle {
  readonly element: HTMLElement;
  readonly disposed: boolean;
  setTheme(theme: Theme): void;
  dispose(): void;
}
export interface ComponentHandle extends BaseHandle { playEntry(speed?: number): readonly Animation[]; }
export interface MotionHandle extends BaseHandle {
  readonly animations: readonly Animation[];
  /** One finite review interval; infinite tracks use one cycle. */
  readonly durationMs: number;
  readonly currentTimeMs: number;
  readonly state: 'idle' | 'running' | 'paused' | 'finished' | 'cancelled' | 'disposed';
  setSpeed(speed: number): void;
  play(speed?: number): readonly Animation[];
  pause(): void;
  resume(): void;
  /** Seek in milliseconds, not a 0–1 progress fraction. */
  seek(milliseconds: number): void;
}
interface ClockHandle { readonly state?: 'running' | 'paused' | 'finished' | 'cancelled' | 'disposed'; pause(): unknown; resume(): unknown; seek(ms: number): unknown; cancel(): unknown; }
interface AnimationGroup extends Array<Animation> { pdsHandle?: ClockHandle; }
interface ComponentsRuntime {
  markup(id: string): string | undefined;
  bind(root: HTMLElement): unknown;
  dispose?(root: HTMLElement): void;
  previewDepth(root: HTMLElement, id: string, speed: number): AnimationGroup;
}
interface MotionRuntime { svg(id: string): string; items: Array<{ id: string }>; play(root: HTMLElement, id: string, speed: number): AnimationGroup; }
interface ClockRuntime {
  trackAnimations(animations: Animation[], options: { element: HTMLElement; autoplay?: boolean }): ClockHandle;
  cleanup(element: HTMLElement): void;
  getStats(): { effectiveMode: 'full' | 'reduced' | 'off' };
}
export interface RuntimeEnvironment {
  document: Document;
  DOMParser?: typeof DOMParser;
  CSSStyleSheet?: typeof CSSStyleSheet;
  MutationObserver?: typeof MutationObserver;
  matchMedia?: typeof matchMedia;
  PDSComponents?: ComponentsRuntime;
  PDSMotion?: MotionRuntime;
  PDSMotionClock?: ClockRuntime;
}
export interface IntegrationAPI {
  readonly version: '2.9.1';
  mountComponent(host: HTMLElement, id: string, options?: MountOptions): ComponentHandle;
  mountMotion(host: HTMLElement, id: string, options?: MotionOptions): MotionHandle;
  mountSVG(host: HTMLElement, svgSource: string, options?: SVGOptions): MotionHandle;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const ALLOWED_TAGS = new Set(('svg g defs title desc path rect circle ellipse line polyline polygon text tspan textPath use symbol linearGradient radialGradient stop pattern clipPath mask filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence style').toLowerCase().split(' '));
const ALLOWED_ATTRS = new Set(('id class role aria-label aria-labelledby aria-describedby aria-hidden viewbox preserveaspectratio x y x1 y1 x2 y2 width height rx ry r cx cy d points pathlength fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity color transform transform-origin transform-box gradientunits gradienttransform spreadmethod offset stop-color stop-opacity patternunits patterncontentunits patterntransform clippathunits clip-path clip-rule mask maskunits maskcontentunits filter filterunits primitiveunits in in2 result dx dy stddeviation flood-color flood-opacity lighting-color operator k1 k2 k3 k4 mode type values tablevalues slope intercept amplitude exponent scale xchannelselector ychannelselector basefrequency numoctaves seed stitchtiles kernelmatrix order kernelunitlength targetx targety divisor bias edgemode preservealpha diffuseconstant specularconstant specularexponent surfacescale azimuth elevation limitingconeangle pointsatx pointsaty pointsatz z href xlink:href xmlns xmlns:xlink font-family font-size font-weight text-anchor dominant-baseline letter-spacing textlength lengthadjust startoffset method spacing visibility display color-interpolation-filters color-interpolation pointer-events style').split(' '));
const CSS_PROPERTIES = new Set(('fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity color transform transform-origin transform-box filter clip-path mask stop-color stop-opacity flood-color flood-opacity visibility display pointer-events font-family font-size font-weight text-anchor dominant-baseline letter-spacing animation animation-name animation-duration animation-delay animation-timing-function animation-iteration-count animation-direction animation-fill-mode animation-play-state transition transition-property transition-duration transition-delay transition-timing-function d x y cx cy r rx ry width height color-interpolation-filters color-interpolation').split(' '));
let instanceSequence = 0;

function validTheme(value: unknown): Theme {
  if (value !== 'light' && value !== 'dark' && value !== 'system') throw new TypeError('theme must be light, dark or system.');
  return value;
}
function validMode(value: unknown): MotionMode {
  if (value !== 'system' && value !== 'full' && value !== 'reduced' && value !== 'off') throw new TypeError('Unknown motionMode.');
  return value as MotionMode;
}
function validSpeed(value: number): number {
  if (!Number.isFinite(value) || value <= 0 || value > 8) throw new RangeError('speed must be finite, above 0 and no greater than 8.');
  return value;
}
function escapeRE(value: string): string { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export function createIntegration(env: RuntimeEnvironment): IntegrationAPI {
  if (!env?.document) throw new TypeError('A browser document is required.');
  const doc = env.document;
  // A document observer cannot see a mount removed inside a shadow root.
  // Share one topology observer per relevant root, independent of animation state.
  type MountRecord = { seenConnected: boolean; dispose: () => void; update: () => void; roots: Set<Node> };
  const mounted = new Map<HTMLElement, MountRecord>();
  const rootObservers = new Map<Node, { observer: MutationObserver; count: number }>();
  const parent = (node: Node): Node | null =>
    (node as Element).assignedSlot || node.parentNode || (node as ShadowRoot).host || null;
  function ancestry(start: Node | null): Element[] {
    const result: Element[] = [];
    for (let node = start; node; node = parent(node)) if (node.nodeType === 1) result.push(node as Element);
    return result;
  }
  function rootsFor(element: HTMLElement): Set<Node> {
    const roots = new Set<Node>([doc.documentElement]);
    for (let node: Node | null = element; node; node = parent(node)) {
      let root = node.getRootNode?.() as ShadowRoot | undefined;
      while (root?.host && !roots.has(root)) { roots.add(root); root = root.host.getRootNode?.() as ShadowRoot; }
    }
    return roots;
  }
  function releaseRoot(root: Node) {
    const item = rootObservers.get(root);
    if (item && --item.count === 0) { item.observer.disconnect(); root.removeEventListener?.('slotchange', topologyChanged); rootObservers.delete(root); }
  }
  function refreshRoots(element: HTMLElement, record: MountRecord) {
    if (!env.MutationObserver) return;
    const roots = rootsFor(element);
    for (const root of roots) {
      if (record.roots.has(root)) continue;
      let item = rootObservers.get(root);
      if (!item) {
        const observer = new env.MutationObserver(topologyChanged);
        observer.observe(root, {childList:true,subtree:true,attributes:true,attributeFilter:['slot','name']});
        root.addEventListener?.('slotchange', topologyChanged);
        item = {observer,count:0}; rootObservers.set(root,item);
      }
      item.count++;
    }
    for (const root of record.roots) if (!roots.has(root)) releaseRoot(root);
    record.roots = roots;
  }
  function topologyChanged(records: MutationRecord[] | Event) {
    if (Array.isArray(records) && records.length && !records.some(record =>
      record.type === 'attributes' || [...Array.from(record.addedNodes),...Array.from(record.removedNodes)].some(node => node.nodeType === 1 || node.nodeType === 11))) return;
    for (const [node, record] of Array.from(mounted)) {
      if (node.isConnected) { record.seenConnected = true; refreshRoots(node,record); record.update(); }
      else if (record.seenConnected) record.dispose();
    }
  }
  function watch(element: HTMLElement, dispose: () => void, update: () => void) {
    if (!env.MutationObserver) return;
    const record: MountRecord = { seenConnected: element.isConnected, dispose, update, roots: new Set() };
    mounted.set(element, record); refreshRoots(element,record);
  }
  function unwatch(element: HTMLElement) {
    const record = mounted.get(element);
    if (!record) return;
    mounted.delete(element);
    for (const root of record.roots) releaseRoot(root);
  }

  const clock = () => {
    if (!env.PDSMotionClock) throw new Error('Load pds-motion-clock.js before PDS integrations.');
    return env.PDSMotionClock;
  };

  function makeScope(host: HTMLElement, options: MountOptions = {}) {
    if (!host || host.nodeType !== 1 || host.ownerDocument !== doc) throw new TypeError('host must be an element in the supplied document.');
    const themeMedia = env.matchMedia?.('(prefers-color-scheme: dark)');
    const motionMedia = env.matchMedia?.('(prefers-reduced-motion: reduce)');
    let theme = validTheme(options.theme ?? 'system');
    const mode = validMode(options.motionMode ?? 'system');
    let disposed = false;
    let prefix: string;
    do { prefix = `pds-instance-${++instanceSequence}`; } while (doc.querySelector(`[data-pds-instance="${prefix}"]`));
    const element = doc.createElement('div');
    element.className = 'pds-integration';
    element.setAttribute('data-pds-scope', '');
    element.setAttribute('data-pds-instance', prefix);
    const cleanups: Array<() => void> = [];
    const onMode: Array<() => void> = [];
    function active() { if (disposed) throw new Error('This PDS mount has been disposed.'); }
    function applyTheme() {
      const effective = theme === 'system' ? (themeMedia?.matches ? 'dark' : 'light') : theme;
      element.dataset.theme = effective;
      // Sanitized styles are scoped beneath this wrapper. Set the explicit
      // SVG theme selector as well: an ancestor [data-theme] selector cannot
      // treat the wrapper itself as another descendant of the same scope.
      for (const svg of Array.from(element.querySelectorAll('svg'))) svg.setAttribute('data-pds-theme', effective);
    }
    function effectiveMode(): 'full' | 'reduced' | 'off' {
      const globalMode = env.PDSMotionClock?.getStats().effectiveMode ?? 'full';
      if (globalMode === 'off' || mode === 'off') return 'off';
      let effective: 'full' | 'reduced' = globalMode === 'reduced' || mode === 'reduced' || (mode === 'system' && motionMedia?.matches) ? 'reduced' : 'full';
      for (const ancestor of ancestry(parent(element) || host)) {
        const value = ancestor.getAttribute('data-pds-motion');
        if (value === 'off') return 'off';
        if (value === 'reduced' || ancestor.classList?.contains?.('reduced')) effective = 'reduced';
      }
      return effective;
    }
    let lastMode: 'full' | 'reduced' | 'off' | undefined;
    function applyMode() {
      const effective = effectiveMode();
      if (lastMode === effective) return;
      lastMode = effective;
      element.dataset.pdsMotion = effective;
      element.classList.toggle('reduced', effective !== 'full');
      onMode.forEach(fn => fn());
      // Component preview/hover effects are decorative. Do not clean up
      // essential media subscriptions merely because motion is reduced.
      if (effective !== 'full') for (const animation of element.getAnimations?.({subtree:true}) || []) {
        if (animation.id !== 'pds-depth-preview') continue;
        (animation as Animation & {pdsHandle?: ClockHandle}).pdsHandle?.cancel();
        animation.finished.catch(() => {}); animation.cancel();
      }
    }
    let ancestorObserver: MutationObserver | undefined, observedAncestors: Element[] = [];
    function updateAncestors() {
      const next = ancestry(parent(element) || host);
      if (env.MutationObserver && (next.length !== observedAncestors.length || next.some((node,i) => node !== observedAncestors[i]))) {
        ancestorObserver?.disconnect();
        ancestorObserver = new env.MutationObserver(applyMode);
        for (const node of next) ancestorObserver.observe(node,{attributes:true,attributeFilter:['class','data-pds-motion']});
        observedAncestors = next;
      }
      applyMode();
    }
    cleanups.push(() => { ancestorObserver?.disconnect(); observedAncestors=[]; });
    function listenMedia(media: MediaQueryList | undefined, callback: () => void) {
      if (!media) return;
      if (media.addEventListener) {
        media.addEventListener('change', callback);
        cleanups.push(() => media.removeEventListener('change', callback));
      } else {
        media.addListener(callback);
        cleanups.push(() => media.removeListener(callback));
      }
    }
    listenMedia(themeMedia, applyTheme);
    listenMedia(motionMedia, applyMode);
    doc.addEventListener('pds:motionchange', applyMode);
    cleanups.push(() => doc.removeEventListener('pds:motionchange', applyMode));
    applyTheme(); applyMode();
    const scope = {
      element, prefix, active, applyTheme, effectiveMode, onMode, cleanups,
      get disposed() { return disposed; },
      attach() { host.appendChild(element); applyTheme(); updateAncestors(); watch(element, scope.dispose, updateAncestors); },
      setTheme(value: Theme) { active(); theme = validTheme(value); applyTheme(); },
      dispose() {
        if (disposed) return;
        disposed = true;
        unwatch(element);
        for (const fn of cleanups.splice(0).reverse()) { try { fn(); } catch { /* Cleanup proceeds after an individual runtime error. */ } }
        env.PDSMotionClock?.cleanup(element);
        element.remove();
      }
    };
    return scope;
  }

  /** Drop external resource references, including CSS-escaped URL attempts. */
  function safeValue(value: string, ids: Map<string, string>): string | null {
    if (/[\\<>\u0000-\u0008]/.test(value) || /(?:javascript|vbscript|data\s*:|expression\s*\(|@import|image-set\s*\()/i.test(value)) return null;
    let invalid = false;
    const result = value.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (_all, _quote, raw: string) => {
      const ref = raw.trim();
      if (!ref.startsWith('#') || !ids.has(ref.slice(1))) { invalid = true; return ''; }
      return `url(#${ids.get(ref.slice(1))})`;
    });
    if (invalid || /url\s*\(/i.test(result.replace(/url\(#[a-z0-9_-]+\)/gi, ''))) return null;
    return result;
  }

  function sanitizeSVG(source: string, prefix: string): SVGSVGElement {
    if (typeof source !== 'string' || source.length > 2_000_000) throw new TypeError('svgSource must be SVG text of at most 2 MB.');
    if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error('SVG document declarations and entities are not supported.');
    if (!env.DOMParser || !env.CSSStyleSheet) throw new Error('SVG mounting requires DOMParser and constructable CSSStyleSheet.');
    const parsed = new env.DOMParser().parseFromString(source, 'image/svg+xml');
    const original = parsed.documentElement;
    if (original.localName !== 'svg' || original.namespaceURI !== SVG_NS || parsed.getElementsByTagName('parsererror').length) throw new Error('Invalid native SVG document.');
    if (original.querySelectorAll('*').length > 4096) throw new RangeError('SVG has too many elements.');
    // Sanitize in the inert XML document BEFORE importing into the live DOM.
    // Importing unsanitized <image>/<use> can initiate a resource fetch even
    // without appending the node to the page.
    const root = original as unknown as SVGSVGElement;
    for (const el of Array.from(root.querySelectorAll('*'))) {
      if (el.namespaceURI !== SVG_NS || !ALLOWED_TAGS.has(el.localName.toLowerCase())) el.remove();
    }
    const ids = new Map<string, string>();
    let idCount = 0;
    for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
      const id = el.getAttribute('id');
      if (id) {
        const next = `${prefix}-svg-${++idCount}`;
        if (!ids.has(id)) ids.set(id, next);
        el.id = next;
      }
    }
    const sheets: CSSStyleSheet[] = [];
    const keyframes = new Map<string, string>();
    for (const style of Array.from(root.querySelectorAll('style'))) {
      const sheet = new env.CSSStyleSheet();
      try { sheet.replaceSync(style.textContent ?? ''); sheets.push(sheet); } catch { /* Unsupported style is dropped. */ }
      style.remove();
    }
    const collect = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if (rule.type === 7) {
          const name = (rule as CSSKeyframesRule).name;
          if (/^[a-z_][a-z0-9_-]*$/i.test(name)) keyframes.set(name, `${prefix}-animation-${keyframes.size + 1}`);
        } else if (rule.type === 4 || rule.type === 12) collect((rule as CSSGroupingRule).cssRules);
      }
    };
    sheets.forEach(sheet => collect(sheet.cssRules));
    function declaration(style: CSSStyleDeclaration): string {
      const output: string[] = [];
      // CSSOM expands shorthands with var() into pending-substitution
      // longhands whose values are empty. Preserve the serialized shorthand
      // (which CSSOM itself has parsed) before visiting explicit longhands.
      const preserved = new Set<string>();
      function append(property: string, raw: string, priority: string) {
        if (!raw.trim()) return;
        let value = safeValue(raw, ids);
        if (value === null) return;
        if (property === 'animation' || property === 'animation-name') {
          for (const [oldName, newName] of keyframes) value = value.replace(new RegExp(`(^|[^a-z0-9_-])${escapeRE(oldName)}(?=$|[^a-z0-9_-])`, 'g'), `$1${newName}`);
        }
        output.push(`${property}:${value}${priority === 'important' ? '!important' : ''}`);
      }
      for (const shorthand of ['animation', 'transition']) {
        const raw = style.getPropertyValue(shorthand);
        if (raw.trim()) {
          append(shorthand, raw, style.getPropertyPriority(shorthand));
          preserved.add(shorthand);
        }
      }
      for (let i = 0; i < style.length; i++) {
        const property = style.item(i);
        if ([...preserved].some(name => property === name || property.startsWith(name + '-'))) continue;
        if (!CSS_PROPERTIES.has(property) && !/^--[a-z0-9_-]+$/i.test(property)) continue;
        append(property, style.getPropertyValue(property), style.getPropertyPriority(property));
      }
      return output.join(';');
    }
    const selectorScope = `[data-pds-instance="${prefix}"]`;
    function selectors(text: string): string | null {
      if (/[\\{}<>]/.test(text)) return null;
      // Package selectors do not use selector lists inside functional pseudo classes.
      // Reject them rather than attempting an ambiguous comma split.
      if (/:(?:is|where|not|has)\([^)]*,/i.test(text)) return null;
      return text.split(',').map(selector => {
        let value = selector.trim().replace(/:root\b/g, `[data-pds-svg-root="${prefix}"]`);
        for (const [oldId, newId] of ids) value = value.replace(new RegExp(`#${escapeRE(oldId)}(?=$|[^a-zA-Z0-9_-])`, 'g'), `#${newId}`);
        return `${selectorScope} ${value}`;
      }).join(',');
    }
    function rulesText(rules: CSSRuleList): string {
      let output = '';
      for (const rule of Array.from(rules)) {
        if (rule.type === 1) {
          const r = rule as CSSStyleRule, selector = selectors(r.selectorText);
          if (selector) output += `${selector}{${declaration(r.style)}}`;
        } else if (rule.type === 7) {
          const r = rule as CSSKeyframesRule, name = keyframes.get(r.name);
          if (name) output += `@keyframes ${name}{${Array.from(r.cssRules).map(k => `${(k as CSSKeyframeRule).keyText}{${declaration((k as CSSKeyframeRule).style)}}`).join('')}}`;
        } else if (rule.type === 4) {
          const r = rule as CSSMediaRule;
          output += `@media ${r.conditionText}{${rulesText(r.cssRules)}}`;
        } else if (rule.type === 12) {
          const r = rule as CSSSupportsRule;
          output += `@supports ${r.conditionText}{${rulesText(r.cssRules)}}`;
        }
        // Import, font-face, page, counter-style and all other global rules are removed.
      }
      return output;
    }
    for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
      for (const attribute of Array.from(el.attributes)) {
        const name = attribute.name.toLowerCase(), value = attribute.value;
        if (name === 'id') continue;
        if (name.startsWith('on') || (!ALLOWED_ATTRS.has(name) && !/^data-pds-[a-z0-9-]+$/.test(name))) { el.removeAttributeNode(attribute); continue; }
        if (name === 'href' || name === 'xlink:href') {
          const target = value.startsWith('#') ? ids.get(value.slice(1)) : undefined;
          if (target) attribute.value = `#${target}`; else el.removeAttributeNode(attribute);
        } else if (name === 'aria-labelledby' || name === 'aria-describedby') {
          const mapped = value.split(/\s+/).map(id => ids.get(id)).filter(Boolean).join(' ');
          if (mapped) attribute.value = mapped; else el.removeAttributeNode(attribute);
        } else if (name === 'style') {
          const probe = doc.createElement('span');
          probe.style.cssText = value;
          const text = declaration(probe.style);
          if (text) attribute.value = text; else el.removeAttributeNode(attribute);
        } else {
          const safe = safeValue(value, ids);
          if (safe === null) el.removeAttributeNode(attribute); else attribute.value = safe;
        }
      }
    }
    root.setAttribute('data-pds-svg-root', prefix);
    root.setAttribute('focusable', 'false');
    const style = parsed.createElementNS(SVG_NS, 'style');
    style.textContent = sheets.map(sheet => rulesText(sheet.cssRules)).join('\n');
    root.prepend(style);
    return doc.importNode(root, true) as SVGSVGElement;
  }

  function playback(scope: ReturnType<typeof makeScope>, start: (speed: number) => AnimationGroup, initialSpeed = 1): MotionHandle {
    let current: AnimationGroup = [];
    let tracked: ClockHandle | undefined;
    let speed = validSpeed(initialSpeed);
    function stop() { tracked?.cancel(); tracked = undefined; current.forEach(a => a.cancel()); current = []; }
    const api: MotionHandle = {
      element: scope.element,
      get disposed() { return scope.disposed; },
      get animations() { return current; },
      get durationMs() { return Math.max(0, ...current.map(animation => {
        const timing = animation.effect?.getComputedTiming();
        if (Number.isFinite(timing?.endTime)) return Number(timing?.endTime);
        const raw = animation.effect?.getTiming();
        return Math.max(0, Number(raw?.delay) || 0) + (Number(raw?.duration) || 0);
      })); },
      get currentTimeMs() { return Math.max(0, ...current.map(a => typeof a.currentTime === 'number' ? a.currentTime : 0)); },
      get state() { return scope.disposed ? 'disposed' : tracked?.state ?? (current.length ? 'running' : 'idle'); },
      setSpeed(nextSpeed) {
        scope.active(); const next = validSpeed(nextSpeed), factor = next / speed;
        current.forEach(a => { a.playbackRate *= factor; }); speed = next;
      },
      setTheme: scope.setTheme,
      play(nextSpeed = speed) {
        scope.active(); speed = validSpeed(nextSpeed); stop();
        if (scope.effectiveMode() !== 'full') return current;
        current = start(speed);
        tracked = current.pdsHandle ?? clock().trackAnimations(current, { element: scope.element });
        return current;
      },
      pause() { scope.active(); tracked?.pause(); },
      resume() { scope.active(); if (scope.effectiveMode() === 'full') { if (tracked) tracked.resume(); else api.play(); } },
      seek(milliseconds) {
        scope.active();
        if (!Number.isFinite(milliseconds) || milliseconds < 0) throw new RangeError('seek requires non-negative finite milliseconds.');
        if (scope.effectiveMode() !== 'full') return;
        if (!tracked) { api.play(); api.pause(); }
        tracked?.seek(milliseconds);
      },
      dispose: scope.dispose
    };
    scope.cleanups.push(stop);
    scope.onMode.push(() => { if (scope.effectiveMode() !== 'full') stop(); });
    return api;
  }

  function mountComponent(host: HTMLElement, id: string, options: MountOptions = {}): ComponentHandle {
    const runtime = env.PDSComponents;
    if (!runtime) throw new Error('Load pds-components.js before mountComponent.');
    clock();
    const markup = runtime.markup(id);
    if (typeof markup !== 'string') throw new RangeError(`Unknown component: ${id}`);
    const scope = makeScope(host, options);
    scope.element.classList.add('demo', 'pds-component-instance');
    scope.element.dataset.pdsComponent = id;
    // Markup comes exclusively from the installed component catalogue, not caller HTML.
    scope.element.innerHTML = markup;
    const idMap = new Map<string, string>();
    for (const el of Array.from(scope.element.querySelectorAll('[id]'))) {
      const previous = el.id, next = `${scope.prefix}-${previous}`;
      idMap.set(previous, next); el.id = next;
    }
    for (const el of Array.from(scope.element.querySelectorAll('*'))) {
      for (const name of ['for', 'list', 'aria-labelledby', 'aria-describedby', 'aria-controls']) {
        const value = el.getAttribute(name);
        if (value) el.setAttribute(name, value.split(/\s+/).map(id => idMap.get(id) ?? id).join(' '));
      }
      if (el.matches('input[type="radio"][name]')) el.setAttribute('name', `${scope.prefix}-${el.getAttribute('name')}`);
    }
    const entry = playback(scope, speed => runtime.previewDepth(scope.element, id, speed));
    scope.cleanups.push(() => runtime.dispose?.(scope.element));
    try { scope.attach(); runtime.bind(scope.element); } catch (error) { scope.dispose(); throw error; }
    return { element: scope.element, get disposed() { return scope.disposed; }, setTheme: scope.setTheme, playEntry: entry.play, dispose: scope.dispose };
  }

  function mountMotion(host: HTMLElement, id: string, options: MotionOptions = {}): MotionHandle {
    const runtime = env.PDSMotion;
    if (!runtime) throw new Error('Load pds-motion.js before mountMotion.');
    clock(); validSpeed(options.speed ?? 1);
    if (!runtime.items.some(item => item.id === id)) throw new RangeError(`Unknown motion: ${id}`);
    const scope = makeScope(host, options);
    scope.element.classList.add('pds-motion-instance', 'motion-stage');
    try {
      scope.element.appendChild(sanitizeSVG(runtime.svg(id), scope.prefix));
      const handle = playback(scope, speed => runtime.play(scope.element, id, speed), options.speed);
      scope.attach();
      if (options.autoplay) handle.play();
      return handle;
    } catch (error) { scope.dispose(); throw error; }
  }

  function mountSVG(host: HTMLElement, source: string, options: SVGOptions = {}): MotionHandle {
    clock();
    const scope = makeScope(host, options);
    scope.element.classList.add('pds-svg-instance');
    try {
      scope.element.appendChild(sanitizeSVG(source, scope.prefix));
      const gate = doc.createElement('style');
      gate.textContent = `[data-pds-instance="${scope.prefix}"][data-pds-animate="false"] *{animation:none!important;transition:none!important}`;
      scope.element.prepend(gate);
      scope.element.dataset.pdsAnimate = 'false';
      const handle = playback(scope, speed => {
        scope.element.dataset.pdsAnimate = 'false';
        scope.element.getAnimations({ subtree: true }); // Flush the disabled state before replaying CSS keyframes.
        // Apply one uniform rate to every captured CSS animation, including 3D
        // assets whose fixed durations do not reference --py-time-scale.
        scope.element.style.setProperty('--py-time-scale', '1');
        scope.element.dataset.pdsAnimate = 'true';
        const animations = scope.element.getAnimations({ subtree: true }) as AnimationGroup;
        for (const animation of animations) animation.playbackRate = speed;
        return animations;
      });
      scope.onMode.push(() => { if (scope.effectiveMode() !== 'full') scope.element.dataset.pdsAnimate = 'false'; });
      scope.attach();
      if (options.animated) handle.play();
      return handle;
    } catch (error) { scope.dispose(); throw error; }
  }
  return { version: '2.9.1', mountComponent, mountMotion, mountSVG };
}

let defaultAPI: IntegrationAPI | undefined;
function browserAPI(): IntegrationAPI {
  if (typeof window === 'undefined') throw new Error('Call createIntegration with a browser environment.');
  return defaultAPI ??= createIntegration(window as unknown as RuntimeEnvironment);
}
export function mountComponent(host: HTMLElement, id: string, options?: MountOptions): ComponentHandle { return browserAPI().mountComponent(host, id, options); }
export function mountMotion(host: HTMLElement, id: string, options?: MotionOptions): MotionHandle { return browserAPI().mountMotion(host, id, options); }
export function mountSVG(host: HTMLElement, source: string, options?: SVGOptions): MotionHandle { return browserAPI().mountSVG(host, source, options); }
