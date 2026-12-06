/** PDS Motion Clock 2.3: JavaScript update cadence, not measured paint FPS. */
export type MotionMode = 'system' | 'full' | 'reduced' | 'off';
export type EffectiveMotionMode = Exclude<MotionMode, 'system'>;
export interface MotionFrame {
  /** Browser rAF timestamp, milliseconds. */
  now: number;
  /** Actual elapsed time since the previous delivered callback; 0 on resume. */
  deltaMs: number;
  /** Wall elapsed time since subscription, including suspended time. */
  elapsedMs: number;
  /** Sum of delivered deltas; excludes intentional suspension. */
  activeElapsedMs: number;
  effectiveMode: EffectiveMotionMode;
  targetFps: 60;
}
export interface SubscriptionOptions {
  /** Stable, attached visibility container. Omit for a page-level subscription. */
  element?: Element;
  /** Requested maximum, clamped to 60. Must be positive and finite. */
  maxFps?: number;
  /** Necessary UI synchronization continues in reduced/off mode. Hidden pages
   * and offscreen elements still suspend visual callbacks. */
  essential?: boolean;
}
export interface MotionSubscription {
  (): void;
  pause(): void;
  resume(): void;
}
export interface AnimationTrackOptions extends Omit<SubscriptionOptions, 'maxFps'> {
  autoplay?: boolean;
}
export type AnimationTrackState = 'running' | 'paused' | 'finished' | 'cancelled' | 'disposed';
export interface AnimationTrackHandle {
  /** The actual original Animation objects, never monkey-patched. */
  readonly animations: Animation[];
  readonly state: AnimationTrackState;
  /** Resolves on the first terminal state of this handle. Native Animation.finished
   * promises keep their native finish/cancel behavior for every replay. */
  readonly finished: Promise<{ status: AnimationTrackState; count: number }>;
  pause(): this;
  resume(): this;
  /** Absolute currentTime shared across captured animations, including delays. */
  seek(milliseconds: number): this;
  /** Resets animations to the unanimated base state and releases ownership. */
  cancel(): void;
  /** Releases ownership, leaves the current visual frame paused by default.
   * resumeNative hands animation back to browser playback when allowed. */
  dispose(options?: { resumeNative?: boolean }): void;
}
export interface CadenceSummary {
  rafCallbackFps: number | null;
  schedulerUpdateFps: number | null;
  p95FrameIntervalMs: number | null;
  p95UpdateIntervalMs: number | null;
  schedulerCost: { meanMs: number | null; p95Ms: number | null; maxMs: number | null };
}
export interface MotionStats extends CadenceSummary {
  version: string;
  targetFps: 60;
  acceptableRange: [55, 65];
  mode: MotionMode;
  effectiveMode: EffectiveMotionMode;
  hidden: boolean;
  destroyed: boolean;
  subscriptions: number;
  activeSubscriptions: number;
  trackedGroups: number;
  watchedElements: number;
  suspendedScopes: number;
  /** Number of shared document/shadow-root lifecycle observers. */
  lifecycleRoots: number;
  rafPending: boolean;
  totalRafCallbacks: number;
  totalSchedulerUpdates: number;
  totalSubscriberCalls: number;
  subscriberErrors: number;
  longTasks: { supported: boolean; count: number | null; totalDurationMs: number | null };
  limitation: string;
}
export interface MotionMeasurement extends CadenceSummary {
  requestedDurationMs: number;
  durationMs: number;
  completed: boolean;
  interruptedBy: 'visibility-changed' | 'destroyed' | null;
  targetFps: 60;
  acceptableRange: [55, 65];
  withinTarget: boolean;
  samples: { raf: number; updates: number };
  longTasks: {
    supported: boolean;
    count: number | null;
    totalDurationMs: number | null;
    maxDurationMs: number | null;
  };
  limitation: string;
}
export interface MotionClock {
  subscribe(callback: (frame: MotionFrame) => void, options?: SubscriptionOptions): MotionSubscription;
  /** Explicitly takes playback ownership. Use handle.pause/resume/seek, not native
   * play/pause while captured: a captured native Animation is paused internally.
   * Direct currentTime assignment and playbackRate changes are respected.
   * Root capture is a one-time snapshot; newly created animations need capture.
   * Time-based animations only; scroll-driven percentage timelines are excluded. */
  trackAnimations(source: Element | Document | ShadowRoot | Animation[], options?: AnimationTrackOptions): AnimationTrackHandle;
  play(element: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    timing?: number | KeyframeAnimationOptions, options?: AnimationTrackOptions): AnimationTrackHandle;
  setMode(mode: MotionMode): EffectiveMotionMode;
  /** Cancels tracked groups and removes subscriptions for this element/subtree. */
  suspend(scope: HTMLElement): () => void;
  cleanup(element: Element): void;
  /** Temporary, reference-counted suspension of an overlay-covered subtree. */
  suspend(scope: Element): () => void;
  getStats(): MotionStats;
  /** 250–60000 ms. Must begin in a visible document. Results measure callbacks
   * and update dispatches, not compositor/presented-frame FPS. */
  measure(durationMs?: number): Promise<MotionMeasurement>;
  destroy(): void;
}
declare global {
  interface Window { PDSMotionClock: MotionClock; }
  interface DocumentEventMap {
    'pds:motionchange': CustomEvent<{ mode: MotionMode; effectiveMode: EffectiveMotionMode }>;
  }
}
export declare const PDSMotionClock: MotionClock;
