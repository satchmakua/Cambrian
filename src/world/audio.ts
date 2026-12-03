/**
 * The World's sound — all synthesized with Web Audio (no recordings): the ambience of the place the
 * camera looks at, a spare score over it, and creature CALLS spatialised from where they happen
 * relative to the camera.
 *
 * The ambience is beds of filtered noise (the wind, leaves in it, water on a shore, the rain's hiss
 * and patter) and voices that call now and then (birds by day, crickets by night, the day insects'
 * drone, frogs). How loud each bed is and how often each voice calls is worked out apart from this
 * file, from what grows at the place, its night, its cold, its rain and its season (soundscape.ts);
 * here the levels are only eased toward. The score is score.ts's, sounded by music.ts.
 *
 * Each creature's voice is a vocal tract made from its body (voice.ts): a long one low, a
 * short one bright, a beak's whistling, a maw's growling, mandibles clicking. Calls fire on moments
 * worth hearing — bolting in alarm, closing on prey, courting, being bitten, hatching — rate-limited
 * per creature and overall; each kind's calls are rendered once (a few variants) and kept.
 *
 * The context starts suspended until the player turns sound on (browsers require a gesture).
 */
import { ScorePlayer } from './music';
import { bedsOf, type Beds, type Chorus, type Heard } from './soundscape';
import { renderCall, voiceOf, type Call, type Voice } from './voice';

export { voiceOf, type Call, type Voice };

/** how many takes of each kind's call are kept to choose from, and the most rendered calls kept at once */
const TAKES = 3;
const KEPT = 240;

/** One bed of the ambience: looping noise through a filter, and its level. */
interface Bed {
  gain: GainNode;
  filter: BiquadFilterNode;
}

/** The voices of the ambience that call now and then. */
type Caller = 'birds' | 'crickets' | 'cicadas' | 'frogs';

class Engine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  /** master volume, 0 … 1 (a setting) */
  private volume = 0.7;

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  }

  /** the music's volume, 0 … 1 (a setting; at none there is no score) */
  private music = 0.5;

  setMusic(v: number): void {
    this.music = Math.min(1, Math.max(0, v));
    this.score?.setLevel(this.music);
  }

  /** the score's player (null until the sound first starts) */
  score: ScorePlayer | null = null;
  /** what was heard at the last tick, and the beds it called for (for the HUD and a headless check) */
  playing: { heard: Heard; beds: Beds } | null = null;

  private noise: AudioBuffer | null = null;
  private beds: Record<'wind' | 'leaves' | 'wash' | 'foam' | 'hiss' | 'patter', Bed> | null = null;
  private recent = 0; // calls in the last second (global limiter)
  private lastTick = 0;
  private lastFrame = 0;
  /** each caller's wait: how far through it, and how long it is (in calls at the chorus's own rate) */
  private waited: Record<Caller, number> = { birds: 0, crickets: 0, cicadas: 0, frogs: 0 };
  private wait: Record<Caller, number> = { birds: 1, crickets: 1, cicadas: 1, frogs: 1 };

  start(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise();
      // (each bed plays the one stretch of noise at its own speed, so no two are the same sound)
      const rainRate = 0.7 + Math.random() * 0.3;
      this.beds = {
        wind: this.bed('bandpass', 420, 0.6, 1),
        leaves: this.bed('bandpass', 5200, 0.7, 1.37),
        // water: the wash of it, low, and the hiss of foam where a wave breaks
        wash: this.bed('lowpass', 520, 0.4, 0.61),
        foam: this.bed('highpass', 2600, 0.4, 1.19),
        // rain: a broad high hiss (the shower on the leaves) over a softer low patter
        hiss: this.bed('highpass', 2400, 0.4, rainRate),
        patter: this.bed('bandpass', 700, 0.8, rainRate + 0.31),
      };
      this.beds.wind.gain.gain.value = 0.05;
      this.score = new ScorePlayer(this.ctx, this.master);
      this.score.setLevel(this.music);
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

  /**
   * A bed of the ambience: the noise, looping, through a filter, silent until it is turned up.
   *
   * @param type - The filter's kind.
   * @param f - The filter's frequency, in Hz.
   * @param q - The filter's Q.
   * @param rate - The speed the noise is played at.
   * @returns The bed.
   */
  private bed(type: BiquadFilterType, f: number, q: number, rate: number): Bed {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = f;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master!);
    src.start();
    return { gain, filter };
  }

  /**
   * Per-frame: move the listener with the camera, ease each bed toward the level the place calls for, let
   * the voices of the place call, and keep the score going.
   *
   * @param cam - The camera's position and facing.
   * @param h - What is heard at the place the camera looks at (soundscape.ts's `heardAt`).
   * @param seed - The world's seed (its score's key and phrases come from it).
   */
  tick(cam: { x: number; y: number; z: number; fx: number; fy: number; fz: number }, h: Heard, seed = 0): void {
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
    const beds = bedsOf(h);
    this.playing = { heard: h, beds };
    const dt = Math.min(0.25, Math.max(0, now - this.lastFrame));
    this.lastFrame = now;
    const B = this.beds;
    if (B && now - this.lastTick > 0.25) {
      this.lastTick = now;
      this.recent = Math.max(0, this.recent - 1);
      // the wind gusts, and the leaves with it
      const gust = 0.5 + 0.5 * Math.sin(now * 0.31) * Math.sin(now * 0.17);
      B.wind.gain.gain.setTargetAtTime(beds.wind + beds.gust * gust, now, 0.8);
      B.wind.filter.frequency.setTargetAtTime(beds.windTone + 260 * Math.sin(now * 0.23) ** 2, now, 1);
      B.leaves.gain.gain.setTargetAtTime(beds.leaves * (0.3 + 0.7 * gust), now, 0.6);
      // a wave every eight seconds or so, no two alike: the wash rises with it, and the foam hisses as it breaks
      const wave = 0.5 + 0.5 * Math.sin(now * 0.74 + 1.3 * Math.sin(now * 0.11));
      B.wash.gain.gain.setTargetAtTime(beds.water * (1 - beds.swell * (1 - wave)), now, 0.4);
      B.foam.gain.gain.setTargetAtTime(beds.water * (0.08 + 0.45 * beds.swell * wave ** 3), now, 0.3);
      B.hiss.gain.gain.setTargetAtTime(beds.hiss, now, 1.2);
      B.patter.gain.gain.setTargetAtTime(beds.patter * (0.8 + 0.2 * Math.sin(now * 0.7)), now, 1.2);
    }
    if (this.due('birds', beds.birds, dt)) this.chirp(beds.song[0] + Math.random() * (beds.song[1] - beds.song[0]), beds.birds.level);
    if (this.due('crickets', beds.crickets, dt)) this.cricket(beds.crickets.level);
    if (this.due('cicadas', beds.cicadas, dt)) this.cicada(beds.cicadas.level);
    if (this.due('frogs', beds.frogs, dt)) this.frog(beds.frogs.level);
    this.score?.tick(now, h, seed);
  }

  /**
   * Is it time one of a chorus called? Each waits its turn at the chorus's own rate (so a chorus that
   * quickens is heard sooner), a different wait each time about a mean of one call.
   *
   * @param who - The caller.
   * @param c - Its chorus now.
   * @param dt - The time since the last frame, in seconds.
   * @returns True when one calls now.
   */
  private due(who: Caller, c: Chorus, dt: number): boolean {
    if (c.rate <= 0) return false;
    this.waited[who] += c.rate * dt;
    if (this.waited[who] < this.wait[who]) return false;
    this.waited[who] = 0;
    this.wait[who] = 0.4 + 1.2 * Math.random();
    return true;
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

  /**
   * A day insect's drone: a thin high buzz, rattled some eighty times a second, that swells and dies away.
   *
   * @param vol - Its volume.
   */
  private cicada(vol: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const len = 0.9 + Math.random() * 1.6;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 4600 + Math.random() * 1500;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = o.frequency.value;
    bp.Q.value = 3;
    const rattle = ctx.createGain();
    rattle.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 60 + Math.random() * 50;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(rattle.gain);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + len * 0.35);
    g.gain.setValueAtTime(vol, t + len * 0.7);
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(bp).connect(rattle).connect(g).connect(this.master!);
    o.start(t);
    lfo.start(t);
    o.stop(t + len + 0.05);
    lfo.stop(t + len + 0.05);
  }

  /**
   * A frog: most often a croak (a low rasp let out in a few short pulses through the hollow of a throat),
   * now and then a peeper's thin rising whistles.
   *
   * @param vol - Its volume.
   */
  private frog(vol: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    if (Math.random() < 0.3) {
      const f = 2500 + Math.random() * 600;
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const t0 = t + i * 0.26;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.setValueAtTime(f, t0);
        o.frequency.linearRampToValueAtTime(f * 1.09, t0 + 0.11);
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(vol * 0.6, t0 + 0.02);
        g.gain.linearRampToValueAtTime(0, t0 + 0.13);
        o.connect(g).connect(this.master!);
        o.start(t0);
        o.stop(t0 + 0.15);
      }
      return;
    }
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 150 + Math.random() * 230;
    const throat = ctx.createBiquadFilter();
    throat.type = 'bandpass';
    throat.frequency.value = 650 + Math.random() * 500;
    throat.Q.value = 4;
    const g = ctx.createGain();
    g.gain.value = 0;
    const n = 2 + Math.floor(Math.random() * 4);
    const every = 0.1 + Math.random() * 0.04;
    // (the throat passes a third of the rasp: the pulses are that much louder going in)
    for (let i = 0; i < n; i++) {
      g.gain.setValueAtTime(0, t + i * every);
      g.gain.linearRampToValueAtTime(vol * 3, t + i * every + 0.012);
      g.gain.linearRampToValueAtTime(0, t + i * every + 0.07);
    }
    o.connect(throat).connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + n * every + 0.05);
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
