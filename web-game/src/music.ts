/**
 * Adrenaline soundtrack, synthesised live with Web Audio (no files): four-on-the-floor kick,
 * snare and hats, a driving bassline, and a sitar-like plucked hook in an Indian scale
 * (Bhairav-ish), plus a tabla-style tom fill. `intensity` (0–1) pushes the tempo from 138 to
 * 162 BPM and brings in the extra layers, so the music climbs as The Melt closes in.
 */
type Note = number | null;

// Scale degrees in semitones from the root (Bhairav: S r G m P d N).
const SCALE = [0, 1, 4, 5, 7, 8, 11];
const HOOK: Note[] = [0, null, 2, 3, 4, null, 3, 2, 4, 5, 4, 3, 2, null, 1, 0, 0, null, 2, 3, 4, null, 6, 7, 6, 4, 5, 4, 3, 2, 1, null];
const BASS: Note[] = [0, 0, null, 0, 3, null, 3, null, 4, 4, null, 4, 3, null, 2, null];

export class Music {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private comp!: DynamicsCompressorNode;
  private step = 0;
  private nextAt = 0;
  private timer = 0;
  private noise!: AudioBuffer;
  intensity = 0;
  playing = false;

  private ensure() {
    if (this.ctx) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 4;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  start() {
    this.ensure();
    const ctx = this.ctx!;
    void ctx.resume();
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextAt = ctx.currentTime + 0.05;
    this.master.gain.setTargetAtTime(0.55, ctx.currentTime, 0.05);
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (!this.ctx || !this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }

  /** A short rising whoosh + hit (boost, bank). */
  sting() {
    if (!this.ctx || !this.playing) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(6000, t + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.5);
  }

  private schedule() {
    const ctx = this.ctx!;
    const bpm = 138 + this.intensity * 24;
    const sixteenth = 60 / bpm / 4;
    while (this.nextAt < ctx.currentTime + 0.12) {
      this.play(this.step, this.nextAt, sixteenth);
      this.nextAt += sixteenth;
      this.step = (this.step + 1) % 64;
    }
  }

  private play(i: number, t: number, len: number) {
    const s = i % 16;
    const hot = this.intensity;
    // Drums.
    if (s % 4 === 0) this.kick(t);
    if (s === 4 || s === 12) this.snare(t);
    this.hat(t, s % 2 === 0 ? 0.08 : 0.045 + hot * 0.03, s % 4 === 2);
    if (hot > 0.5 && (s === 7 || s === 15)) this.snare(t, 0.12);
    // Tabla-ish fill on the last bar of every phrase.
    if (i >= 56 && s % 2 === 1) this.tom(t, 180 + (i % 4) * 40);
    // Bass (driving 16ths with octave jumps).
    const b = BASS[s];
    if (b !== null) this.bass(t, this.freq(b, 1) * (s % 4 === 3 ? 2 : 1), len * 0.9);
    // Hook: every other phrase, or always once things get hot.
    const h = HOOK[i % 32];
    if (h !== null && (i >= 32 || hot > 0.35)) this.pluck(t, this.freq(h, 3), len * 1.8);
    // Rising arpeggio layer when The Melt is close.
    if (hot > 0.65 && s % 2 === 0) this.pluck(t, this.freq((s / 2) % 7, 4), len, 0.05);
  }

  private freq(degree: number, octave: number) {
    const d = ((degree % 7) + 7) % 7;
    const o = octave + Math.floor(degree / 7);
    return 110 * Math.pow(2, (SCALE[d] + (o - 2) * 12 - 0) / 12);
  }

  private env(t: number, peak: number, decay: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(this.master);
    return g;
  }

  private kick(t: number) {
    const o = this.ctx!.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    o.connect(this.env(t, 0.9, 0.28));
    o.start(t);
    o.stop(t + 0.3);
  }

  private snare(t: number, vol = 0.3) {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx!.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1500;
    src.connect(f).connect(this.env(t, vol, 0.16));
    src.start(t);
    src.stop(t + 0.2);
  }

  private hat(t: number, vol: number, open: boolean) {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx!.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7500;
    src.connect(f).connect(this.env(t, vol, open ? 0.12 : 0.035));
    src.start(t);
    src.stop(t + 0.15);
  }

  private tom(t: number, hz: number) {
    const o = this.ctx!.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(hz * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.06);
    o.connect(this.env(t, 0.35, 0.18));
    o.start(t);
    o.stop(t + 0.2);
  }

  private bass(t: number, hz: number, len: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = hz;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(300 + this.intensity * 900, t);
    f.frequency.exponentialRampToValueAtTime(140, t + len);
    f.Q.value = 6;
    o.connect(f).connect(this.env(t, 0.32, len));
    o.start(t);
    o.stop(t + len + 0.02);
  }

  /** Sitar-ish pluck: a bright sawtooth with a quick pitch bend (meend) and a resonant filter. */
  private pluck(t: number, hz: number, len: number, vol = 0.12) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz * 0.985, t);
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.05);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = hz * 3;
    f.Q.value = 2.5;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = hz * 2.005;
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    o2.connect(g2).connect(f);
    o.connect(f).connect(this.env(t, vol, len));
    o.start(t);
    o2.start(t);
    o.stop(t + len + 0.05);
    o2.stop(t + len + 0.05);
  }
}
