/**
 * The score's sound: plays the phrases score.ts composes, on Web Audio and nothing else. All that decides
 * what is played (the scale, the pace, the notes) is there; here are only the three voices and the room they
 * sound in.
 *
 * - A blown note is two soft tones a few cents apart that drift further apart as they sound, so it is never
 *   quite still; it swells and fades.
 * - A struck note is a glass's: a tone and two partials above it that are not whole multiples, the upper ones
 *   dying first.
 * - A drone is two buzzing tones beating slowly against each other under a low-pass, let in and out over
 *   seconds.
 *
 * All of it goes through a long, dark hall (a convolver whose impulse is noise dying away, made here), which
 * is what lets so few notes fill the silence between them.
 */
import { mulberry32 } from '../engine/rng';
import { hzOf, moodOf, phraseOf, type Mood, type Note, type Phrase } from './score';
import type { Heard } from './soundscape';

/** a note's gain at its loudest, and a drone's */
const NOTE = 0.05;
const DRONE = 0.028;
/** how much of the hall is mixed in with the notes themselves */
const HALL = 0.6;
/** the hall rings this long (s) */
const HALL_SECONDS = 3.4;
/** the place is heard alone this long (s) before the first phrase, and a phrase is made this long before it starts */
const FIRST = 5;
const AHEAD = 0.3;

/**
 * The hall's impulse: noise dying away over a few seconds, darker as it goes, different in each ear.
 *
 * @param ctx - The audio context.
 * @returns The impulse.
 */
function hallOf(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * HALL_SECONDS);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  const rng = mulberry32(0x4a11);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      // (a low-pass that closes as the sound dies: the last of it is a murmur)
      low += (rng() * 2 - 1 - low) * (0.5 - 0.42 * t);
      d[i] = low * Math.exp(-6.5 * t);
    }
  }
  return buf;
}

/** Plays the score: asks for a phrase when the last one and its silence are over, and sounds it. */
export class ScorePlayer {
  /** everything the score plays, before the hall (its gain is the music's volume) */
  readonly bus: GainNode;
  /** the mood of the phrase last made, and how many phrases have been made */
  mood: Mood | null = null;
  count = 0;
  private level = 0.5;
  /** when the next phrase starts, by the context's clock (−1: not yet set) */
  private next = -1;

  /**
   * @param ctx - The audio context.
   * @param out - Where the score is sent.
   */
  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode,
  ) {
    this.bus = ctx.createGain();
    this.bus.gain.value = this.level;
    const hall = ctx.createConvolver();
    hall.buffer = hallOf(ctx);
    const wet = ctx.createGain();
    wet.gain.value = HALL;
    this.bus.connect(out);
    this.bus.connect(hall).connect(wet).connect(out);
  }

  /**
   * Sets the music's volume; at none, no phrase is made.
   *
   * @param v - The volume, 0 to 1.
   */
  setLevel(v: number): void {
    this.level = Math.min(1, Math.max(0, v));
    this.bus.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.3);
  }

  /**
   * Call often: makes and sounds the next phrase when it is due.
   *
   * @param now - The context's time.
   * @param h - What is heard at the place the camera looks at.
   * @param seed - The world's seed.
   */
  tick(now: number, h: Heard, seed: number): void {
    if (this.level <= 0) {
      this.next = -1;
      return;
    }
    if (this.next < 0) this.next = now + FIRST;
    if (now < this.next - AHEAD) return;
    const mood = moodOf(h, seed);
    const phrase = phraseOf(mood, seed, this.count++);
    const t0 = Math.max(now + 0.05, this.next);
    this.play(phrase, mood, t0);
    this.mood = mood;
    this.next = t0 + phrase.length + phrase.rest;
  }

  /**
   * Sounds a phrase.
   *
   * @param phrase - The phrase.
   * @param mood - The mood it was made for.
   * @param t0 - When it starts, by the context's clock.
   */
  play(phrase: Phrase, mood: Mood, t0: number): void {
    if (phrase.drone) this.drone(phrase.drone, mood, t0);
    for (const note of phrase.notes) {
      if (note.struck) this.struck(note, mood, t0);
      else this.blown(note, mood, t0);
    }
  }

  private blown(note: Note, mood: Mood, t0: number): void {
    const ctx = this.ctx;
    const f = hzOf(note.pitch), t = t0 + note.at, L = note.length;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    // (never so closed that a low note loses the overtones a small speaker sounds it by)
    lp.frequency.value = Math.min(9000, Math.max(700, f * (1.6 + 3.4 * mood.bright)));
    lp.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(NOTE * note.level * mood.level, t + Math.min(L * 0.4, 2.2));
    g.gain.setTargetAtTime(0, t + L * 0.55, L * 0.16);
    const voices: [OscillatorType, number, number, number][] = [
      ['triangle', -4, -11, 0.6],
      ['sine', 5, 14, 0.36],
    ];
    for (const [type, from, to, vol] of voices) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      // (the two drift apart as it sounds)
      o.detune.setValueAtTime(from, t);
      o.detune.linearRampToValueAtTime(to, t + L);
      const v = ctx.createGain();
      v.gain.value = vol;
      o.connect(v).connect(lp);
      o.start(t);
      o.stop(t + L * 1.5 + 0.1);
    }
    lp.connect(g).connect(this.bus);
  }

  private struck(note: Note, mood: Mood, t0: number): void {
    const ctx = this.ctx;
    const f = hzOf(note.pitch), t = t0 + note.at, L = note.length;
    const peak = NOTE * note.level * mood.level;
    const upper = 0.4 + mood.bright;
    // each partial: how far above the note, how loud against it, and how long it lives against it
    const partials: [number, number, number][] = [
      [1, 1, 1],
      [2.76, 0.32 * upper, 0.45],
      [5.4, 0.14 * upper, 0.25],
    ];
    for (const [ratio, vol, life] of partials) {
      if (f * ratio > 12000) continue;
      const o = ctx.createOscillator();
      o.frequency.value = f * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak * vol, t + 0.012);
      g.gain.setTargetAtTime(0, t + 0.012, L * 0.22 * life);
      o.connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + L * 1.5 + 0.1);
    }
  }

  private drone(d: { pitch: number; length: number }, mood: Mood, t0: number): void {
    const ctx = this.ctx;
    const f = hzOf(d.pitch), L = d.length;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140 + 420 * mood.bright;
    lp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(DRONE * mood.level, t0 + Math.min(4, L * 0.3));
    g.gain.setTargetAtTime(0, t0 + L * 0.7, L * 0.12);
    const voices: [OscillatorType, number, number, number][] = [
      ['sawtooth', 1, -6, 0.5],
      ['sawtooth', 1, 7, 0.5],
      ['sine', 2, 3, 0.3],
    ];
    for (const [type, ratio, detune, vol] of voices) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * ratio;
      o.detune.value = detune;
      const v = ctx.createGain();
      v.gain.value = vol;
      o.connect(v).connect(lp);
      o.start(t0);
      o.stop(t0 + L * 1.4 + 0.1);
    }
    lp.connect(g).connect(this.bus);
  }
}
