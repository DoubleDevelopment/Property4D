import { Injectable, computed, signal } from '@angular/core';

export type Cue = 'tink' | 'chime' | 'sweep';

const KEY = 'property4d_sound';
const HALL = '/assets/sound/hall.mp3';
const CUES: Record<Cue, { url: string; gain: number }> = {
  tink: { url: '/assets/sound/tink.mp3', gain: 0.16 },
  chime: { url: '/assets/sound/chime.mp3', gain: 0.32 },
  sweep: { url: '/assets/sound/sweep.mp3', gain: 0.22 }
};

/**
 * The museum's sound: the hall's ambience, small porcelain and gold cues, and the audio guide.
 * Every sound was made with ElevenLabs (sound effects + a narrator voice) and ships as a static file.
 * Off until the visitor turns it on (browsers block sound before a click anyway); the choice is remembered.
 */
@Injectable({ providedIn: 'root' })
export class SoundService {
  readonly enabled = signal<boolean>(this.read());

  /** The exhibit whose audio guide is loaded, and whether it is playing. */
  readonly guideId = signal<string | null>(null);
  readonly guidePlaying = signal(false);
  readonly guideProgress = signal(0);
  readonly guideAvailable = signal<Record<string, boolean>>({});
  readonly anyGuidePlaying = computed(() => this.guidePlaying());

  private ctx?: AudioContext;
  private buffers = new Map<Cue, AudioBuffer | null>();
  private hall?: HTMLAudioElement;
  private guide?: HTMLAudioElement;
  private lastCue = 0;

  toggle(): void {
    const on = !this.enabled();
    this.enabled.set(on);
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ }
    if (on) { this.unlock(); this.startHall(); this.cue('chime', true); }
    else { this.stopHall(); }
  }

  /** Call from any user gesture: browsers only allow audio after one. Resumes the hall if sound was left on. */
  unlock(): void {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      (Object.keys(CUES) as Cue[]).forEach(c => this.load(c));
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.enabled() && !this.hall) this.startHall();
  }

  cue(name: Cue, force = false): void {
    if (!this.enabled() || !this.ctx) return;
    const now = performance.now();
    if (!force && name === 'tink' && now - this.lastCue < 120) return; // a sweep of the mouse is not a xylophone
    this.lastCue = now;
    const buf = this.buffers.get(name);
    const level = CUES[name].gain * (this.guidePlaying() ? 0.4 : 1);
    if (!buf) { this.synth(name, level); return; } // no ElevenLabs file yet: a synthesized stand-in
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = name === 'tink' ? 0.94 + Math.random() * 0.12 : 1; // no two taps quite alike
    g.gain.value = level;
    src.connect(g).connect(this.ctx.destination);
    src.start();
  }

  // ---------- audio guide ----------
  /** Probe once whether an exhibit has a narrated guide (a file may not exist for new listings). */
  async checkGuide(id: string): Promise<boolean> {
    const known = this.guideAvailable()[id];
    if (known !== undefined) return known;
    let ok = false;
    try {
      const r = await fetch(this.guideUrl(id), { method: 'HEAD' });
      ok = r.ok && (r.headers.get('content-type') || '').includes('audio');
    } catch { ok = false; }
    this.guideAvailable.update(m => ({ ...m, [id]: ok }));
    return ok;
  }

  toggleGuide(id: string): void {
    this.unlock();
    if (this.guideId() === id && this.guide) {
      if (this.guide.paused) { this.guide.play(); } else { this.guide.pause(); }
      return;
    }
    this.stopGuide();
    const a = new Audio(this.guideUrl(id));
    a.addEventListener('play', () => { this.guidePlaying.set(true); this.duckHall(true); });
    a.addEventListener('pause', () => { this.guidePlaying.set(false); this.duckHall(false); });
    a.addEventListener('ended', () => { this.guidePlaying.set(false); this.guideProgress.set(1); this.duckHall(false); });
    a.addEventListener('timeupdate', () => this.guideProgress.set(a.duration ? a.currentTime / a.duration : 0));
    this.guide = a;
    this.guideId.set(id);
    this.guideProgress.set(0);
    a.play().catch(() => this.guidePlaying.set(false));
  }

  stopGuide(): void {
    if (this.guide) { this.guide.pause(); this.guide.src = ''; }
    this.guide = undefined;
    this.guideId.set(null);
    this.guidePlaying.set(false);
    this.guideProgress.set(0);
  }

  guideUrl(id: string): string { return `/assets/guide/${encodeURIComponent(id)}.mp3`; }

  // ---------- internals ----------
  private read(): boolean {
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  }

  private async load(name: Cue): Promise<void> {
    if (!this.ctx) return;
    try {
      const r = await fetch(CUES[name].url);
      if (!r.ok) { this.buffers.set(name, null); return; }
      this.buffers.set(name, await this.ctx.decodeAudioData(await r.arrayBuffer()));
    } catch { this.buffers.set(name, null); }
  }

  private startHall(): void {
    if (this.hall || this.synthHall) return;
    const a = new Audio(HALL);
    a.loop = true;
    a.volume = 0;
    this.hall = a;
    a.play().then(() => this.fade(a, this.guidePlaying() ? 0.08 : 0.28, 2400))
      .catch(() => { this.hall = undefined; if (this.enabled()) this.startSynthHall(); });
  }

  private stopHall(): void {
    const a = this.hall;
    this.hall = undefined;
    if (a) this.fade(a, 0, 900, () => a.pause());
    if (this.synthHall && this.ctx) {
      const g = this.synthHall;
      g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      setTimeout(() => g.disconnect(), 1500);
      this.synthHall = undefined;
    }
    this.stopGuide();
  }

  private duckHall(down: boolean): void {
    if (this.hall) this.fade(this.hall, down ? 0.08 : 0.28, 700);
    if (this.synthHall && this.ctx) this.synthHall.gain.setTargetAtTime(down ? 0.012 : 0.04, this.ctx.currentTime, 0.4);
  }

  // ---------- synthesized stand-ins (used until the ElevenLabs files exist) ----------
  private synthHall?: GainNode;

  /** The hall's air: deep brown noise, a little airy hiss, breathing slowly. */
  private startSynthHall(): void {
    const ctx = this.ctx;
    if (!ctx || this.synthHall) return;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const out = ctx.createGain(); out.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 140;
    lfo.connect(lfoAmt).connect(lp.frequency);
    src.connect(lp).connect(out).connect(ctx.destination);
    src.start(); lfo.start();
    out.gain.setTargetAtTime(this.guidePlaying() ? 0.012 : 0.04, ctx.currentTime, 1.2);
    this.synthHall = out;
  }

  private synth(name: Cue, level: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = level; out.connect(ctx.destination);
    const partial = (freq: number, amp: number, decay: number, delay = 0) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t + delay);
      g.gain.linearRampToValueAtTime(amp, t + delay + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + decay);
      o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + decay + 0.05);
    };
    if (name === 'tink') {
      // porcelain: a high inharmonic cluster that dies almost at once
      const f = 2350 + Math.random() * 300;
      partial(f, 0.5, 0.22); partial(f * 2.71, 0.22, 0.12); partial(f * 4.16, 0.1, 0.07);
    } else if (name === 'chime') {
      // a gold bowl: warm fundamental, bell partials, long tail
      const f = 392;
      partial(f, 0.42, 2.6); partial(f * 2.0, 0.16, 1.9); partial(f * 2.76, 0.2, 1.5); partial(f * 4.07, 0.08, 0.9); partial(f * 1.003, 0.2, 2.4);
    } else {
      // sweep: a breath of filtered noise rising
      const len = Math.floor(ctx.sampleRate * 0.9);
      const b = ctx.createBuffer(1, len, ctx.sampleRate); const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len) ** 2;
      const src = ctx.createBufferSource(); src.buffer = b;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
      bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(4200, t + 0.85);
      src.connect(bp).connect(out); src.start(t);
    }
  }

  private fade(a: HTMLAudioElement, to: number, ms: number, done?: () => void): void {
    const from = a.volume;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step); else done?.();
    };
    requestAnimationFrame(step);
  }
}
