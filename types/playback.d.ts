import type { PDSMediaElement, PDSMediaState } from './media-players';
export type PDSPlaybackLayout = 'sentence' | 'word' | 'tracks' | 'queue' | 'album' | 'mini' | 'chapters';
export interface PDSPlaybackEntry {
  id?: string | number;
  title?: string;
  subtitle?: string;
  src?: string | Blob | null;
  start?: number;
}
export interface PDSPlaybackOptions {
  layout?: PDSPlaybackLayout;
  title?: string;
  continuous?: boolean;
  preloadNext?: boolean;
  demo?: boolean;
}
export interface PDSPlaybackElement extends HTMLElement {
  readonly player: PDSMediaElement;
  readonly entries: ReadonlyArray<Required<PDSPlaybackEntry>>;
  readonly currentId: string | null;
  setItems(entries: PDSPlaybackEntry[], options?: PDSPlaybackOptions): this;
  select(id: string | number, options?: { play?: boolean; force?: boolean }): Promise<boolean>;
  setContinuous(value: boolean): void;
  setRepeat(value: boolean): void;
  setExpanded(value: boolean): void;
  move(id: string, delta: -1 | 1): boolean;
  reload(): Promise<boolean> | undefined;
  dispose(): void;
}
export interface PDSPlaybackAPI {
  mount(host: HTMLElement, entries: PDSPlaybackEntry[], options?: PDSPlaybackOptions): PDSPlaybackElement;
  setDemoSources(audio: Array<string | Blob>, video: string | Blob): void;
}
declare global {
  interface Window { PDSPlayback: PDSPlaybackAPI }
  interface HTMLElementTagNameMap { 'pds-media-sequence': PDSPlaybackElement }
  interface HTMLElementEventMap {
    'pds-sequence-selection': CustomEvent<{ id: string; index: number }>;
    'pds-sequence-state': CustomEvent<{ id: string; state: PDSMediaState }>;
    'pds-sequence-order': CustomEvent<{ ids: string[] }>;
  }
}
