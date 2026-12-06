export type PDSMediaState = 'empty' | 'loading' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';
export interface PDSMediaStateDetail { state: PDSMediaState; label: string; currentTime: number }
export interface PDSMediaTimeDetail { currentTime: number; duration: number | null; playbackRate: number }
export interface PDSMediaErrorDetail { message: string; code: number | null }
export interface PDSMediaElement extends HTMLElement {
  /** Native media element is available after the component is connected. */
  media: HTMLMediaElement;
  state: PDSMediaState;
  label: string;
  peaks: number[];
  setMedia(source: string | Blob | null, label?: string): Promise<void>;
  setCaptions(source: string | Blob | null, label?: string): void;
  play(): Promise<void>;
  pause(): void;
  toggle(event?: MouseEvent): Promise<void>;
  jump(seconds: number): void;
}
declare global {
  interface HTMLElementTagNameMap {
    'pds-audio-player': PDSMediaElement;
    'pds-video-player': PDSMediaElement;
  }
  interface HTMLElementEventMap {
    'pds-media-state': CustomEvent<PDSMediaStateDetail>;
    'pds-media-time': CustomEvent<PDSMediaTimeDetail>;
    'pds-media-error': CustomEvent<PDSMediaErrorDetail>;
    'pds-media-source': CustomEvent<{ label: string; localFile: boolean }>;
  }
}
