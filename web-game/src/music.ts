/**
 * The run soundtrack: an Indian-electronic track synthesised live with Web Audio (no files).
 *
 * Layers: a tanpura-style drone pad, a punchy kick that side-chains (pumps) the music bus, a
 * bhangra dhol groove (low "dagga" + high "tilli"), claps and hats, a gliding sub-bass, and a
 * sitar-like hook with a ping-pong echo. Everything sits in one shared reverb. `intensity` (0–1)
 * pushes the tempo from 128 to 150 BPM and brings in layers, so the music climbs as The Melt
 * closes in; every 8 bars a noise riser lifts into the next phrase.
 */
type Note = number | null;

// Scale degrees in semitones from the root (Bhairav: S r G m P d N), root on D.
const SCALE = [0, 1, 4, 5, 7, 8, 11];
const ROOT = 73.42; // D2
const HOOK: Note[] = [0, null, 2, 3, 4, null, 3, 2, 4, 5, 4, 3, 2, null, 1, 0, 0, null, 2, 3, 4, null, 6, 7, 6, 4, 5, 4, 3, 2, 1, null];
const BASS: Note[] = [0, null, null, 0, null, null, 0, null, 3, null, null, 3, null, 4, null, 2];
// Bhangra dhol: D = dagga (low), t = tilli (high), per 16th.
const DHOL = 'D..tD.t.D..tD.tt';

export class Music {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: GainNode; // music bus (ducked by the kick)
  private duck!: GainNode;
  private verb!: ConvolverNode;
  private verbSend!: GainNode;
  private echo!: DelayNode;
  private echoSend!: GainNode;
  private noise!: AudioBuffer;
  private sfxBus!: GainNode;
  private buffers: Record<string, AudioBuffer> = {};
  private loading = false;
  private drone: { stop: () => void } | null = null;
  private step = 0;
  private nextAt = 0;
  private timer = 0;
  intensity = 0;
  playing = false;

  private ensure() {
    if (this.ctx) return;
    // iOS: play like media ("playback"), so the ring/silent switch doesn't mute the game (iOS 16.4+).
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) {
      try {
        session.type = 'playback';
      } catch {
        /* older iOS */
      }
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = (this.ctx = new Ctx());
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp).connect(ctx.destination);
    // Sound effects share the engine (one audio session: phones don't cut it off), not the music fade.
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(comp);
    // Music bus -> duck (side-chain pump) -> master.
    this.bus = ctx.createGain();
    this.duck = ctx.createGain();
    this.bus.connect(this.duck).connect(this.master);
    // Shared reverb: a decaying stereo noise impulse (warm, ~1.8 s).
    this.verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.verb.buffer = ir;
    const verbTone = ctx.createBiquadFilter();
    verbTone.type = 'lowpass';
    verbTone.frequency.value = 5200;
    this.verbSend = ctx.createGain();
    this.verbSend.gain.value = 0.32;
    this.verbSend.connect(this.verb).connect(verbTone).connect(this.duck);
    // Ping-pong-ish echo (dotted eighth), fed back softly.
    this.echo = ctx.createDelay(1.5);
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const pan = ctx.createStereoPanner();
    pan.pan.value = 0.45;
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 0.28;
    this.echoSend.connect(this.echo);
    this.echo.connect(fb).connect(this.echo);
    this.echo.connect(pan).connect(this.bus);
    const nlen = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, nlen, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
  }

  start() {
    this.ensure();
    const ctx = this.ctx!;
    void ctx.resume();
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextAt = ctx.currentTime + 0.08;
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(0.6, ctx.currentTime, 0.25); // fade in, no click
    this.drone = this.startDrone();
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (!this.ctx || !this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    const d = this.drone;
    this.drone = null;
    window.setTimeout(() => d?.stop(), 800);
  }

  /** Create/resume the engine inside a tap (phones require it) and decode the effect sounds once. */
  unlock(names: string[]) {
    this.ensure();
    void this.ctx!.resume();
    if (this.loading) return;
    this.loading = true;
    for (const n of names)
      fetch(`${n}.mp3`)
        .then((r) => r.arrayBuffer())
        .then((b) => this.ctx!.decodeAudioData(b))
        .then((buf) => (this.buffers[n] = buf))
        .catch(() => {});
  }

  /** Play a decoded effect; false if it isn't ready (the caller then falls back to <audio>). */
  sfx(name: string, vol = 1): boolean {
    const buf = this.buffers[name];
    if (!this.ctx || !buf) return false;
    if (this.ctx.state !== 'running') void this.ctx.resume();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.sfxBus);
    src.start();
    return true;
  }

  /** iOS can suspend or "interrupt" audio (calls, the story video, switching apps): wake it. */
  resume() {
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
  }

  /** Near-miss whoosh, panned to the side the vehicle passes on (same audio engine: iOS-safe). */
  whoosh(pan: number) {
    if (!this.ctx || !this.playing) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime, len = 0.42;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(500, t0);
    f.frequency.exponentialRampToValueAtTime(2600, t0 + len * 0.45);
    f.frequency.exponentialRampToValueAtTime(700, t0 + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.4, t0 + len * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(this.master);
    src.start(t0);
    src.stop(t0 + len + 0.05);
  }

  /** Sandworm breach: a deep rolling rumble, louder when it's closer (0..1). */
  rumble(near = 1) {
    if (!this.ctx || !this.playing) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime, len = 2.8;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(90, t0);
    f.frequency.linearRampToValueAtTime(220, t0 + 0.5);
    f.frequency.exponentialRampToValueAtTime(60, t0 + len);
    const g = ctx.createGain();
    const peak = 0.25 + 0.55 * Math.max(0, Math.min(1, near));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + len + 0.05);
  }

  /** A short rising whoosh + shimmer (boost, bank). */
  sting() {
    if (!this.ctx || !this.playing) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(7000, t + 0.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    src.connect(f).connect(g);
    g.connect(this.master);
    g.connect(this.verbSend);
    src.start(t);
    src.stop(t + 0.6);
    for (const [k, deg] of [[0, 4], [0.07, 6], [0.14, 7]] as const) this.pluck(t + k, this.freq(deg, 3), 0.35, 0.1);
  }

  // ---- scheduling -----------------------------------------------------------------------
  private schedule() {
    const ctx = this.ctx!;
    const bpm = 128 + this.intensity * 22;
    const sixteenth = 60 / bpm / 4;
    while (this.nextAt < ctx.currentTime + 0.12) {
      this.play(this.step, this.nextAt, sixteenth);
      this.nextAt += sixteenth;
      this.step = (this.step + 1) % 128;
    }
  }

  private play(i: number, t: number, len: number) {
    const s = i % 16;
    const bar = Math.floor(i / 16);
    const hot = this.intensity;
    const phraseEnd = bar % 8 === 7;
    // Kick on the beat, side-chaining the music bus.
    if (s % 4 === 0 && !(phraseEnd && s === 12)) {
      this.kick(t);
      this.pump(t, len * 3.2);
    }
    // Claps on 2 and 4, hats on the off-beats (open hat on the "and").
    if (s === 4 || s === 12) this.clap(t);
    if (s % 2 === 1) this.hat(t, 0.05 + hot * 0.03, s % 4 === 3);
    else if (hot > 0.3) this.hat(t, 0.025, false);
    // Dhol groove (comes in from the second bar).
    const d = DHOL[s];
    if (bar > 0 && d === 'D') this.dagga(t);
    if (bar > 0 && d === 't') this.tilli(t, 0.16 + hot * 0.06);
    // Sub-bass with a little glide.
    const b = BASS[s];
    if (b !== null) this.bass(t, this.freq(b, 1), len * (s === 15 ? 1.5 : 2.6));
    // Hook: from bar 4, or right away once things get hot.
    const h = HOOK[i % 32];
    if (h !== null && (bar >= 4 || hot > 0.35)) this.pluck(t, this.freq(h, 3), len * 2.2, 0.11, true);
    // Rising arpeggio when The Melt is close.
    if (hot > 0.6 && s % 2 === 0) this.pluck(t, this.freq((s / 2) % 7, 4), len * 1.2, 0.04);
    // Riser into the next phrase; a tabla-style fill on the last half bar.
    if (phraseEnd && s === 0) this.riser(t, len * 16);
    if (phraseEnd && s >= 8 && s % 2 === 0) this.tom(t, 170 + (s - 8) * 22);
  }

  private freq(degree: number, octave: number) {
    const d = ((degree % 7) + 7) % 7;
    const o = octave + Math.floor(degree / 7);
    return ROOT * Math.pow(2, (SCALE[d] + (o - 1) * 12) / 12);
  }

  private env(t: number, peak: number, decay: number, dest: AudioNode, attack = 0.004) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(dest);
    return g;
  }

  /** Side-chain pump: the music bus dips on each kick and swells back. */
  private pump(t: number, len: number) {
    const g = this.duck.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.38, t);
    g.linearRampToValueAtTime(1, t + Math.min(len, 0.3));
  }

  // ---- instruments ------------------------------------------------------------------------
  private startDrone() {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 2.5);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 500;
    lfo.connect(lfoAmt).connect(f.frequency);
    out.connect(f);
    f.connect(this.bus);
    f.connect(this.verbSend);
    const oscs: OscillatorNode[] = [lfo];
    // Tanpura-like: Pa (fifth), Sa, Sa, low Sa, slightly detuned for a shimmering chorus.
    for (const [mult, det, type] of [[1.5, 4, 'sawtooth'], [2, -5, 'sawtooth'], [2, 6, 'triangle'], [1, 0, 'triangle']] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = ROOT * 2 * mult;
      o.detune.value = det;
      o.connect(out);
      oscs.push(o);
    }
    for (const o of oscs) o.start();
    return {
      stop: () => {
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(0.0001, now, 0.2);
        for (const o of oscs) o.stop(now + 1);
      },
    };
  }

  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.11);
    o.connect(this.env(t, 1.0, 0.32, this.master));
    o.start(t);
    o.stop(t + 0.34);
    // Click on top for punch on phone speakers.
    const c = ctx.createBufferSource();
    c.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    c.connect(hp).connect(this.env(t, 0.12, 0.012, this.master));
    c.start(t);
    c.stop(t + 0.02);
  }

  private clap(t: number) {
    const ctx = this.ctx!;
    for (const k of [0, 0.011, 0.022]) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1500;
      f.Q.value = 0.9;
      const g = this.env(t + k, k === 0.022 ? 0.34 : 0.2, k === 0.022 ? 0.18 : 0.02, this.master);
      g.connect(this.verbSend);
      src.connect(f).connect(g);
      src.start(t + k);
      src.stop(t + k + 0.2);
    }
  }

  private hat(t: number, vol: number, open: boolean) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 8000;
    const p = ctx.createStereoPanner();
    p.pan.value = open ? -0.25 : 0.2;
    src.connect(f).connect(p).connect(this.env(t, vol, open ? 0.14 : 0.03, this.master));
    src.start(t);
    src.stop(t + 0.16);
  }

  /** Dhol bass head: a deep pitched thump. */
  private dagga(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    const g = this.env(t, 0.42, 0.22, this.bus);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.25);
  }

  /** Dhol treble head (stick): a bright, short crack. */
  private tilli(t: number, vol: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2400;
    f.Q.value = 3;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(620, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.05);
    const g = this.env(t, vol, 0.07, this.bus);
    g.connect(this.verbSend);
    src.connect(f).connect(g);
    o.connect(this.env(t, vol * 0.6, 0.06, this.bus));
    src.start(t);
    src.stop(t + 0.08);
    o.start(t);
    o.stop(t + 0.08);
  }

  private tom(t: number, hz: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(hz * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.06);
    const g = this.env(t, 0.3, 0.2, this.bus);
    g.connect(this.verbSend);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.22);
  }

  private bass(t: number, hz: number, len: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz * 0.97, t);
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.04);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = hz / 2;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(380 + this.intensity * 1100, t);
    f.frequency.exponentialRampToValueAtTime(160, t + len);
    f.Q.value = 5;
    const g = this.env(t, 0.26, len, this.bus, 0.01);
    o.connect(f).connect(g);
    sub.connect(this.env(t, 0.32, len, this.bus, 0.01));
    o.start(t);
    sub.start(t);
    o.stop(t + len + 0.02);
    sub.stop(t + len + 0.02);
  }

  /** Sitar-ish pluck: bright saw + octave square with a quick pitch bend (meend). */
  private pluck(t: number, hz: number, len: number, vol = 0.1, echo = false) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz * 0.982, t);
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.06);
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = hz * 2.004;
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(hz * 4, t);
    f.frequency.exponentialRampToValueAtTime(hz * 2, t + len);
    f.Q.value = 2.2;
    const g = this.env(t, vol, len, this.bus);
    g.connect(this.verbSend);
    if (echo) g.connect(this.echoSend);
    o2.connect(g2).connect(f);
    o.connect(f).connect(g);
    this.echo.delayTime.setValueAtTime((60 / (128 + this.intensity * 22)) * 0.75, t);
    o.start(t);
    o2.start(t);
    o.stop(t + len + 0.05);
    o2.stop(t + len + 0.05);
  }

  /** White-noise riser with a climbing filter, into the next phrase. */
  private riser(t: number, len: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.8;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(6000, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + len * 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.05);
    src.connect(f).connect(g);
    g.connect(this.master);
    g.connect(this.verbSend);
    src.start(t);
    src.stop(t + len + 0.1);
  }
}
