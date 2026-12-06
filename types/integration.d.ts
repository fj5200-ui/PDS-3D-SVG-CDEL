/** Types for pds-integrate.js and src/integration.ts. */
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
  /** Timeline position in milliseconds. */
  seek(milliseconds: number): void;
}
interface AnimationControl { readonly state?: 'running' | 'paused' | 'finished' | 'cancelled' | 'disposed'; pause(): unknown; resume(): unknown; seek(ms: number): unknown; cancel(): unknown; }
interface AnimationGroup extends Array<Animation> { pdsHandle?: AnimationControl; }
export interface RuntimeEnvironment {
  document: Document;
  DOMParser?: typeof DOMParser;
  CSSStyleSheet?: typeof CSSStyleSheet;
  MutationObserver?: typeof MutationObserver;
  matchMedia?: typeof matchMedia;
  PDSComponents?: {
    markup(id: string): string | undefined;
    bind(root: HTMLElement): unknown;
    dispose?(root: HTMLElement): void;
    previewDepth(root: HTMLElement, id: string, speed: number): AnimationGroup;
  };
  PDSMotion?: {
    svg(id: string): string;
    items: Array<{ id: string }>;
    play(root: HTMLElement, id: string, speed: number): AnimationGroup;
  };
  PDSMotionClock?: {
    trackAnimations(animations: Animation[], options: { element: HTMLElement; autoplay?: boolean }): AnimationControl;
    cleanup(element: HTMLElement): void;
    getStats(): { effectiveMode: 'full' | 'reduced' | 'off' };
  };
}
export interface IntegrationAPI {
  readonly version: '2.8.0';
  mountComponent(host: HTMLElement, id: string, options?: MountOptions): ComponentHandle;
  mountMotion(host: HTMLElement, id: string, options?: MotionOptions): MotionHandle;
  mountSVG(host: HTMLElement, svgSource: string, options?: SVGOptions): MotionHandle;
}
export function createIntegration(env: RuntimeEnvironment): IntegrationAPI;
export function mountComponent(host: HTMLElement, id: string, options?: MountOptions): ComponentHandle;
export function mountMotion(host: HTMLElement, id: string, options?: MotionOptions): MotionHandle;
export function mountSVG(host: HTMLElement, svgSource: string, options?: SVGOptions): MotionHandle;
declare global {
  const PDSIntegrate: IntegrationAPI;
  interface Window { PDSIntegrate: IntegrationAPI; }
}

export type { PDSPlaybackLayout, PDSPlaybackEntry, PDSPlaybackOptions, PDSPlaybackElement, PDSPlaybackAPI } from "./playback";

import "./business";
