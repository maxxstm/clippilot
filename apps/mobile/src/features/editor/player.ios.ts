/**
 * Fernsteuerung der nativen Vorschau mit derselben Schnittstelle wie der Player im Browser (`player.ts`),
 * damit Studio und Zeitleiste nichts davon merken.
 */
import type { PreviewHandle, PreviewState } from '../../../modules/clip-render';
import type { Box } from './compose';
import { nativePlan, playable } from './nativePlan';
import { clipLength, clipOffset, emptyTimeline, totalDuration, type Timeline } from './timeline';

export class Player {
  time = 0;
  playing = false;
  /** Flächen der gerade sichtbaren Texte (1080 × 1920) */
  boxes = new Map<string, Box>();

  private t: Timeline = emptyTimeline();
  private view: PreviewHandle | null = null;
  private planJson = '';
  private size: { width: number; height: number } | null = null;
  /** Beim Kürzen zeigt das Bild die Schnittkante, ohne dass die Zeitleiste springt */
  private edge: { id: string; side: 'start' | 'end' } | null = null;
  private listeners = new Set<() => void>();
  private planListeners = new Set<() => void>();

  attach(view: PreviewHandle | null) {
    this.view = view;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Für `useSyncExternalStore` in der Vorschau */
  readonly subscribePlan = (fn: () => void): (() => void) => {
    this.planListeners.add(fn);
    return () => this.planListeners.delete(fn);
  };
  readonly plan = (): string => this.planJson;

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  update(t: Timeline, files: Map<string, File>) {
    this.t = t;
    this.pause();
    this.time = Math.min(this.time, totalDuration(t));
    this.planJson = nativePlan(playable(t, files), files);
    this.planListeners.forEach((fn) => fn());
    this.emit();
  }

  /** Meldung der Vorschau */
  readonly report = (state: PreviewState) => {
    this.boxes = new Map(Object.entries(state.boxes).map(([id, [x, y, w, h]]) => [id, { x, y, w, h }]));
    this.size = state.width ? { width: state.width, height: state.height } : null;
    // Auch die letzte Meldung nach dem Abspielen zählt, sonst bliebe die Zeit kurz vor dem Ende stehen
    if (state.playing || this.playing) this.time = state.time;
    this.playing = state.playing;
    this.emit();
  };

  showEdge(edge: { id: string; side: 'start' | 'end' } | null) {
    this.edge = edge;
    const index = this.t.clips.findIndex((c) => c.id === edge?.id);
    const held = this.t.clips[index];
    if (!edge || !held) return void this.view?.seek(this.time);
    const at = clipOffset(this.t, index) + (edge.side === 'end' ? clipLength(held) - 0.04 : 0);
    void this.view?.seek(at);
  }

  seek(time: number) {
    this.time = Math.min(Math.max(0, time), totalDuration(this.t));
    if (!this.edge) void this.view?.seek(this.time);
    this.emit();
  }

  play() {
    if (this.playing || !this.t.clips.length || !this.view) return;
    if (this.time >= totalDuration(this.t) - 0.05) this.time = 0;
    this.playing = true;
    void this.view.seek(this.time).then(() => this.view?.play());
    this.emit();
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    void this.view?.pause();
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  frameSize(): { width: number; height: number } | null {
    return this.size;
  }

  destroy() {
    this.pause();
    this.view = null;
    this.listeners.clear();
    this.planListeners.clear();
  }
}
