/**
 * The World's sound — all synthesized with Web Audio (no recordings): a bed of wind, birdsong by
 * day and crickets by night, and creature CALLS spatialised from where they happen relative to the
 * camera. Each creature's voice is a vocal tract made from its body (voice.ts): a long one low, a
 * short one bright, a beak's whistling, a maw's growling, mandibles clicking. Calls fire on moments
 * worth hearing — bolting in alarm, closing on prey, courting, being bitten, hatching — rate-limited
 * per creature and overall; each kind's calls are rendered once (a few variants) and kept.
 *
 * The context starts suspended until the player turns sound on (browsers require a gesture).
 */
import { renderCall, voiceOf, type Call, type Voice } from './voice';

export { voiceOf, type Call, type Voice };

/** how many takes of each kind's call are kept to choose from, and the most rendered calls kept at once */
const TAKES = 3;
const KEPT = 240;

class Engine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  /** master volume, 0 … 1 (a setting) */
  private volume = 0.7;

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  }

  private noise: AudioBuffer | null = null;
  private wind: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private rain: { hiss: GainNode; patter: GainNode } | null = null;
  private night = 0;
  private recent = 0; // calls in the last second (global limiter)
  private lastTick = 0;
  private nextAmbient = 0;

  start(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise();
      this.startWind();
      this.startRain();
    }
    void this.ctx.resume();
  }

  stop(): void {
    if (this.ctx) void this.ctx.suspend();
  }

  get running(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  private makeNoise(): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private startWind(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    src.connect(filter).connect(gain).connect(this.master!);
    src.start();
    this.wind = { gain, filter };
  }

  /**
   * Rain: a broad high hiss (the shower on the leaves) over a softer low patter — two filtered
   * noise beds, silent until a shower turns them up.
   */
  private startRain(): void {
    const ctx = this.ctx!;
    const bed = (type: BiquadFilterType, f: number, q: number): GainNode => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      src.playbackRate.value = 0.7 + Math.random() * 0.6; // decorrelate the two beds
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = f;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.master!);
      src.start();
      return gain;
    };
    this.rain = { hiss: bed('highpass', 2400, 0.4), patter: bed('bandpass', 700, 0.8) };
  }

  /**
   * Per-frame: move the listener with the camera, breathe the wind, sprinkle ambient voices.
   *
   * @param cam - The camera's position and facing.
   * @param night - Whether it is night.
   * @param cold - How cold it is, 0 to 1.
   * @param rain - How hard it rains, 0 to 1.
   * @param near - How much of the ground's life and wind is heard, 0 to 1 (a planet's camera high in the air
   *   hears a thin wind and no birds).
   */
  tick(cam: { x: number; y: number; z: number; fx: number; fy: number; fz: number }, night: boolean, cold: number, rain = 0, near = 1): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const L = ctx.listener;
    if (L.positionX) {
      L.positionX.setTargetAtTime(cam.x, now, 0.05);
      L.positionY.setTargetAtTime(cam.y, now, 0.05);
      L.positionZ.setTargetAtTime(cam.z, now, 0.05);
      L.forwardX.setTargetAtTime(cam.fx, now, 0.05);
      L.forwardY.setTargetAtTime(cam.fy, now, 0.05);
      L.forwardZ.setTargetAtTime(cam.fz, now, 0.05);
    }
    if (now - this.lastTick > 0.25) {
      this.lastTick = now;
      this.recent = Math.max(0, this.recent - 1);
      // gusting wind, stronger in winter
      if (this.wind) {
        const gust = 0.035 + 0.03 * (0.5 + 0.5 * Math.sin(now * 0.31) * Math.sin(now * 0.17)) + 0.03 * cold;
        this.wind.gain.gain.setTargetAtTime(gust * (0.35 + 0.65 * near), now, 0.8);
        this.wind.filter.frequency.setTargetAtTime(320 + 260 * Math.sin(now * 0.23) ** 2, now, 1);
      }
      this.night += ((night ? 1 : 0) - this.night) * 0.1;
      if (this.rain) {
        this.rain.hiss.gain.setTargetAtTime(0.09 * rain, now, 1.2);
        this.rain.patter.gain.setTargetAtTime(0.06 * rain * (0.8 + 0.2 * Math.sin(now * 0.7)), now, 1.2);
      }
    }
    // the birds fall quiet in a downpour
    if (now > this.nextAmbient && rain > 0.5) this.nextAmbient = now + 2;
    if (now > this.nextAmbient) {
      // a far-off bird by day, a cricket chorus by night (fewer in the cold, none heard from high in the air)
      if (near >= 0.05) {
        if (this.night < 0.5) this.chirp(1700 + Math.random() * 1600, 0.025 * (1 - cold) * near);
        else this.cricket(0.02 * (1 - cold * 0.8) * near);
      }
      this.nextAmbient = now + (this.night < 0.5 ? 1.2 + Math.random() * 3.5 : 0.35 + Math.random() * 0.6);
    }
  }

  private chirp(f: number, vol: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = t + i * 0.13;
      o.frequency.setValueAtTime(f, t0);
      o.frequency.exponentialRampToValueAtTime(f * (1.3 + Math.random() * 0.4), t0 + 0.07);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      o.connect(g).connect(this.master!);
      o.start(t0);
      o.stop(t0 + 0.12);
    }
  }

  private cricket(vol: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 4200 + Math.random() * 600;
    const am = ctx.createGain();
    const g = ctx.createGain();
    g.gain.value = 0;
    for (let i = 0; i < 4; i++) {
      g.gain.setValueAtTime(vol, t + i * 0.045);
      g.gain.setValueAtTime(0, t + i * 0.045 + 0.022);
    }
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    o.connect(hp).connect(am).connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.2);
  }

  /** the calls rendered so far, by voice and call (each a few takes) */
  private calls = new Map<string, AudioBuffer[]>();

  /**
   * One take of a voice's call, rendered the first time it is wanted and kept.
   *
   * @param kind - The call.
   * @param v - The voice.
   * @returns The take.
   */
  private take(kind: Call, v: Voice): AudioBuffer {
    const ctx = this.ctx!;
    const key = `${kind}:${v.f0.toFixed(1)}:${v.sections}:${v.mouth}:${v.snout}:${v.snoutWidth}:${v.rough}:${v.breath}:${v.click}`;
    let takes = this.calls.get(key);
    if (!takes) {
      takes = [];
      this.calls.set(key, takes);
      if (this.calls.size > KEPT) this.calls.delete(this.calls.keys().next().value as string);
    }
    const i = Math.floor(Math.random() * TAKES);
    if (!takes[i]) {
      const data = renderCall(v, kind, ctx.sampleRate, i + 1);
      const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buf.copyToChannel(data, 0);
      takes[i] = buf;
    }
    return takes[i];
  }

  /**
   * A creature's call at a world position (respecting the per-second limiter).
   *
   * @param kind - The call.
   * @param v - The voice.
   * @param pos - Where, in world space.
   */
  call(kind: Call, v: Voice, pos: { x: number; y: number; z: number }): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.recent > 4) return;
    this.recent++;
    const t = ctx.currentTime;
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF';
    pan.distanceModel = 'inverse';
    pan.refDistance = 6;
    pan.rolloffFactor = 1.2;
    pan.maxDistance = 200;
    if (pan.positionX) {
      pan.positionX.value = pos.x;
      pan.positionY.value = pos.y;
      pan.positionZ.value = pos.z;
    }
    const out = ctx.createGain();
    out.connect(pan).connect(this.master!);
    // each call its own weight (a bitten animal's yelp loudest, a young one's squeak softest)
    const vol: Record<Call, number> = { alarm: 0.5, hunt: 0.45, court: 0.32, hurt: 0.55, young: 0.25 };
    const src = ctx.createBufferSource();
    src.buffer = this.take(kind, v);
    // (no two quite alike)
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    out.gain.value = vol[kind];
    src.connect(out);
    src.start(t);
    const dur = src.buffer.duration / src.playbackRate.value;
    setTimeout(() => out.disconnect(), (dur + 0.5) * 1000);
  }
}

export const SOUND = new Engine();
