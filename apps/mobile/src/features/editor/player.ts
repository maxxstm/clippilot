import { duckAt } from './autocut';
import { drawFrame, OUT_H, OUT_W, type Box, type Frame } from './compose';
import {
  audioLength,
  audioSourceOf,
  brollAt,
  clipLength,
  clipOffset,
  locate,
  sourceOf,
  totalDuration,
  type Clip,
  type Timeline,
} from './timeline';

type Slot = { el: HTMLVideoElement; clipId: string | null; src: string | null };

const urls = new WeakMap<File, string>();
function urlOf(file: File): string {
  let url = urls.get(file);
  if (!url) {
    url = URL.createObjectURL(file);
    urls.set(file, url);
  }
  return url;
}

/**
 * Spielt den Schnitt live ab, ohne ihn vorher zu berechnen: Zwei Videoelemente wechseln sich ab, das zweite
 * steht schon am Anfang des nächsten Clips bereit. Jedes Bild geht durch `drawFrame`, genau wie beim Export.
 */
export class Player {
  time = 0;
  playing = false;
  /** Flächen der gerade sichtbaren Texte (1080 × 1920) */
  boxes = new Map<string, Box>();

  /** Beim Kürzen zeigt das Bild die Schnittkante, ohne dass die Zeitleiste springt */
  private edge: { id: string; side: 'start' | 'end' } | null = null;
  private t: Timeline;
  private files = new Map<string, File>();
  private slots: [Slot, Slot];
  private active = 0;
  private audio = new Map<string, HTMLAudioElement>();
  /** Eigenes, stummes Element für die B-Roll über dem Schnitt */
  private cover: Slot;
  private listeners = new Set<() => void>();
  private raf = 0;
  private dead = false;
  private readonly ctx: CanvasRenderingContext2D | null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    timeline: Timeline,
  ) {
    this.t = timeline;
    canvas.width = OUT_W / 2;
    canvas.height = OUT_H / 2;
    this.ctx = canvas.getContext('2d');
    this.ctx?.scale(0.5, 0.5);
    this.slots = [this.slot(), this.slot()];
    this.cover = this.slot();
    this.cover.el.muted = true;
  }

  private slot(): Slot {
    const el = document.createElement('video');
    el.playsInline = true;
    el.preload = 'auto';
    const draw = () => {
      if (!this.playing) this.draw();
    };
    el.addEventListener('seeked', draw);
    el.addEventListener('loadeddata', draw);
    return { el, clipId: null, src: null };
  }

  /** Meldet jede Änderung von Zeit oder Abspielzustand. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  update(t: Timeline, files: Map<string, File>) {
    this.t = t;
    this.files = files;
    if (this.playing) this.pause();
    for (const [id, el] of this.audio)
      if (!t.audio.some((a) => a.id === id)) {
        el.pause();
        this.audio.delete(id);
      }
    this.seek(Math.min(this.time, totalDuration(t)));
  }

  private load(slot: Slot, clip: Clip, sourceTime: number) {
    const file = this.files.get(sourceOf(clip));
    if (!file) {
      slot.clipId = null;
      return;
    }
    const url = urlOf(file);
    if (slot.src !== url) {
      slot.el.src = url;
      slot.src = url;
    }
    slot.clipId = clip.id;
    slot.el.playbackRate = clip.speed;
    slot.el.volume = clip.volume;
    // Genau auf dem letzten Bild liegt oft nichts mehr
    const at = Math.min(sourceTime, Math.max(clip.start, clip.end - 0.04));
    if (Math.abs(slot.el.currentTime - at) > 0.01) slot.el.currentTime = at;
  }

  /** Schnittkante eines Clips zeigen; null = zurück zur aktuellen Stelle. */
  showEdge(edge: { id: string; side: 'start' | 'end' } | null) {
    this.edge = edge;
    this.seek(this.time);
  }

  /** Clip und Quellstelle, die gerade zu sehen sein sollen. */
  private shown(): { clip: Clip; sourceTime: number; time: number } | null {
    const index = this.edge ? this.t.clips.findIndex((c) => c.id === this.edge?.id) : -1;
    const held = this.t.clips[index];
    if (held) {
      const end = this.edge?.side === 'end';
      return {
        clip: held,
        sourceTime: end ? held.end : held.start,
        time: clipOffset(this.t, index) + (end ? clipLength(held) - 0.01 : 0),
      };
    }
    const at = locate(this.t, this.time);
    const clip = at && this.t.clips[at.index];
    return clip ? { clip, sourceTime: at.sourceTime, time: this.time } : null;
  }

  seek(time: number) {
    const total = totalDuration(this.t);
    this.time = Math.min(Math.max(0, time), total);
    const shown = this.shown();
    if (shown) {
      const { clip, sourceTime } = shown;
      // Steht der Clip schon im anderen Element bereit, einfach umschalten
      const ready = this.slots.findIndex((s) => s.clipId === clip.id);
      if (ready >= 0) this.active = ready;
      this.load(this.slots[this.active] as Slot, clip, sourceTime);
    }
    this.syncCover();
    this.draw();
    this.emit();
  }

  private prepareNext(index: number) {
    const next = this.t.clips[index + 1];
    if (next) this.load(this.slots[1 - this.active] as Slot, next, next.start);
  }

  play() {
    if (this.playing || !this.t.clips.length) return;
    if (this.t.clips.some((c) => !this.files.has(sourceOf(c)))) return;
    if (this.time >= totalDuration(this.t) - 0.05) this.seek(0);
    const index = locate(this.t, this.time)?.index ?? 0;
    this.playing = true;
    this.prepareNext(index);
    const slot = this.slots[this.active] as Slot;
    // iOS erlaubt Ton nur für Elemente, die in diesem Tipp einmal gestartet wurden
    const other = this.slots[1 - this.active] as Slot;
    if (other.clipId) void other.el.play().then(() => other !== this.slots[this.active] && other.el.pause(), noop);
    void slot.el.play().catch(noop);
    this.syncCover();
    this.syncAudio();
    this.emit();
    this.raf = requestAnimationFrame(this.tick);
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.slots.forEach((s) => s.el.pause());
    this.cover.el.pause();
    this.audio.forEach((el) => el.pause());
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  private readonly tick = () => {
    if (!this.playing || this.dead) return;
    const slot = this.slots[this.active] as Slot;
    const index = this.t.clips.findIndex((c) => c.id === slot.clipId);
    const clip = this.t.clips[index];
    if (!clip) return this.pause();
    const at = slot.el.currentTime;
    if (at >= clip.end - 0.015 || slot.el.ended) {
      const next = this.t.clips[index + 1];
      if (!next) {
        this.pause();
        this.time = totalDuration(this.t);
        this.emit();
        return;
      }
      slot.el.pause();
      this.active = 1 - this.active;
      const fresh = this.slots[this.active] as Slot;
      if (fresh.clipId !== next.id) this.load(fresh, next, next.start);
      void fresh.el.play().catch(noop);
      this.time = clipOffset(this.t, index + 1);
      this.prepareNext(index + 1);
    } else {
      this.time = clipOffset(this.t, index) + Math.min(clipLength(clip), Math.max(0, at - clip.start) / clip.speed);
    }
    this.syncCover();
    this.draw();
    this.syncAudio();
    this.emit();
    this.raf = requestAnimationFrame(this.tick);
  };

  /** Hält die B-Roll zur Stelle passend; vorher lädt schon die nächste. */
  private syncCover() {
    const now = brollAt(this.t, this.time);
    const item = now ?? this.t.broll.find((b) => b.start > this.time);
    const file = item && this.files.get(item.src);
    const { cover } = this;
    if (!item || !file) {
      cover.clipId = null;
      cover.el.pause();
      return;
    }
    const url = urlOf(file);
    if (cover.src !== url) {
      cover.el.src = url;
      cover.src = url;
    }
    const at = item.from + (now ? this.time - item.start : 0);
    // Beim Abspielen läuft das Element selbst, nachgestellt wird nur bei echtem Versatz
    if (cover.clipId !== item.id || Math.abs(cover.el.currentTime - at) > (this.playing ? 0.3 : 0.01))
      cover.el.currentTime = at;
    cover.clipId = item.id;
    if (now && this.playing) {
      if (cover.el.paused) void cover.el.play().catch(noop);
    } else cover.el.pause();
  }

  private syncAudio() {
    for (const a of this.t.audio) {
      const file = this.files.get(audioSourceOf(a));
      if (!file) continue;
      let el = this.audio.get(a.id);
      if (!el) {
        el = new Audio(urlOf(file));
        this.audio.set(a.id, el);
      }
      el.volume = a.volume * (a.duck ? duckAt(this.t, this.time) : 1);
      const since = this.time - a.at;
      const at = since + (a.from ?? 0);
      if (since < 0 || since >= audioLength(this.t, a)) {
        el.pause();
        continue;
      }
      if (Math.abs(el.currentTime - at) > 0.25) el.currentTime = at;
      if (el.paused) void el.play().catch(noop);
    }
  }

  private draw() {
    if (!this.ctx || this.dead) return;
    const shown = this.shown();
    const clip = shown?.clip;
    const el = this.slots[this.active]?.el;
    const ok = !!clip && !!el && el.readyState >= 2 && this.slots[this.active]?.clipId === clip.id;
    // Beim Springen steht kurz kein Bild bereit: altes Bild stehen lassen statt schwarz zu blitzen
    if (clip && !ok && this.files.has(sourceOf(clip))) return;
    const frame: Frame | null = ok ? { image: el, width: el.videoWidth, height: el.videoHeight } : null;
    const time = shown?.time ?? this.time;
    const over = this.edge ? undefined : brollAt(this.t, time);
    const { el: cover, clipId } = this.cover;
    const above =
      over && clipId === over.id && cover.readyState >= 2
        ? { image: cover, width: cover.videoWidth, height: cover.videoHeight }
        : null;
    this.boxes = drawFrame(this.ctx, frame, clip, this.t, time, above);
  }

  /** Größe des Quellbilds unter dem Abspielkopf. */
  frameSize(): { width: number; height: number } | null {
    const el = this.slots[this.active]?.el;
    return el?.videoWidth ? { width: el.videoWidth, height: el.videoHeight } : null;
  }

  destroy() {
    this.pause();
    this.dead = true;
    [...this.slots, this.cover].forEach((s) => {
      s.el.removeAttribute('src');
      s.el.load();
    });
    this.audio.forEach((el) => el.removeAttribute('src'));
    this.listeners.clear();
  }
}

function noop() {}
