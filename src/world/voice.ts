/**
 * Creatures' voices — a vocal tract made from the body, sounded by a pulse of breath.
 *
 * A call is a tube of sections between a glottis and a mouth (a Kelly-Lochbaum waveguide: a pressure wave
 * runs up and down it, part of it turned back at each change of width), driven by a train of glottal pulses.
 * The tube's length comes from the body's size: a bear's long tract sounds low, its first resonance near
 * 300 Hz; a bird's short one bright, near 1.8 kHz. The mouth comes from the mouth the body has: a maw opens
 * wide; a beak adds a narrow tube on past the throat, and whistles; a trunk a long one, and trumpets;
 * mandibles have no voice and click. A call is a few syllables, each a pitch contour and a vowel the tongue
 * moves through (an alarm's sharp bark, a hunter's rough growl, a courting warble, a yelp of hurt, a young
 * one's squeak).
 *
 * Pure: a voice and a call render the same samples for the same seed, on the page or in a test. Rendered once
 * per kind and call and kept (audio.ts); a call costs a few milliseconds to make.
 */
import { mulberry32 } from '../engine/rng';
import type { Traits } from '../sim/traits';

/** A call a creature makes. */
export type Call = 'alarm' | 'hunt' | 'court' | 'hurt' | 'young';
export const CALLS: readonly Call[] = ['alarm', 'hunt', 'court', 'hurt', 'young'];

/** A body's voice: its pitch and its tract. */
export interface Voice {
  /** its pitch (Hz) */
  f0: number;
  /** its tract's sections, glottis to mouth (each one sample's travel at the rate it is rendered at) */
  sections: number;
  /** how wide its mouth opens, against its throat */
  mouth: number;
  /** a narrow tube on past the mouth (sections; 0: none): a beak's, a trunk's */
  snout: number;
  snoutWidth: number;
  /** 0 a clean tone … 1 a growl: the pitch wanders, every other pulse is weaker, and breath rasps in it */
  rough: number;
  /** breath through the voice */
  breath: number;
  /** no voice: it clicks (mandibles) */
  click: boolean;
}

/** the rate calls are made at */
export const RATE = 44100;

/**
 * A body's voice. Its size sets the tract's length (its first resonance F1 falls with the square of its size,
 * as a tube's with its length) and its pitch; its mouth sets the rest.
 *
 * @param t - The body's traits.
 * @param fs - The sample rate.
 * @returns The voice.
 */
export function voiceOf(t: Traits, fs = RATE): Voice {
  const size = Math.cbrt(Math.max(0.05, t.mass));
  const F1 = Math.min(2600, Math.max(180, 1100 / (size * size)));
  // (a tube closed at one end resonates first at a quarter of its round trip: F1 = fs / (4 · sections))
  const sections = Math.max(4, Math.min(72, Math.round(fs / (4 * F1))));
  const pitch = Math.min(3200, Math.max(70, 900 / Math.pow(size, 2.1)));
  const v: Voice = { f0: pitch, sections, mouth: 0.8, snout: 0, snoutWidth: 0.3, rough: 0.3, breath: 0.15, click: false };
  switch (t.mouth) {
    case 'fanged':
      return { ...v, f0: pitch * 0.5, mouth: 0.95, rough: 0.7, breath: 0.3 };
    case 'maw':
      return { ...v, f0: pitch * 0.65, mouth: 1, rough: 0.45, breath: 0.2 };
    case 'herbivore':
      return { ...v, f0: pitch * 0.75, mouth: 0.6, rough: 0.2, breath: 0.12 };
    case 'beak':
      return { ...v, f0: Math.min(4200, pitch * 2.4), mouth: 0.5, snout: Math.max(2, Math.round(sections * 0.4)), snoutWidth: 0.35, rough: 0.05, breath: 0.05 };
    case 'trunk':
      return { ...v, f0: pitch * 0.9, mouth: 0.55, snout: Math.max(4, Math.round(sections * 0.9)), snoutWidth: 0.3, rough: 0.35, breath: 0.2 };
    case 'proboscis':
      return { ...v, f0: pitch * 1.6, mouth: 0.4, snout: Math.max(3, Math.round(sections * 0.6)), snoutWidth: 0.2, rough: 0.1, breath: 0.25 };
    case 'baleen':
      return { ...v, f0: pitch * 0.4, mouth: 0.8, rough: 0.1, breath: 0.1 };
    case 'sucker':
    case 'lamprey':
      return { ...v, f0: pitch * 0.6, mouth: 0.3, rough: 0.5, breath: 0.6 };
    case 'mandibles':
      return { ...v, click: true, sections: Math.max(4, Math.round(sections * 0.5)), mouth: 0.7 };
    default:
      return v;
  }
}

/** A vowel: where along the tract (0 glottis … 1 mouth) the tongue narrows it, to how wide, and the lips. */
interface Vowel {
  at: number;
  width: number;
  lips: number;
}
const V: Record<'a' | 'i' | 'u' | 'o' | 'e', Vowel> = {
  a: { at: 0.25, width: 0.45, lips: 1 },
  e: { at: 0.7, width: 0.45, lips: 0.85 },
  i: { at: 0.8, width: 0.22, lips: 0.7 },
  o: { at: 0.45, width: 0.5, lips: 0.5 },
  u: { at: 0.55, width: 0.35, lips: 0.3 },
};

/** One syllable of a call: from when (s), for how long, its pitch from and to (× the voice's), its vowel from and to, how loud. */
interface Syllable {
  at: number;
  dur: number;
  f: [number, number];
  v: [Vowel, Vowel];
  amp: number;
  /** quick onset (a bark, a yelp) */
  sharp?: boolean;
  /** vibrato depth (×) and rate (Hz) */
  vib?: [number, number];
}

/**
 * Each call as its syllables.
 *
 * @param call - The call.
 * @param rnd - The random source.
 * @returns The syllables.
 */
function syllablesOf(call: Call, rnd: () => number): Syllable[] {
  const j = (x: number) => x * (0.92 + 0.16 * rnd());
  switch (call) {
    case 'alarm':
      return [0, 0.22].map((at) => ({ at: j(at), dur: j(0.16), f: [1.4, 1.75], v: [V.e, V.a], amp: 1, sharp: true }));
    case 'hunt':
      return [{ at: 0, dur: j(0.72), f: [0.55, 0.5], v: [V.o, V.u], amp: 0.9 }];
    case 'court':
      return [0, 0.42].map((at, k) => ({ at: j(at), dur: j(0.34), f: [1.05 + 0.1 * k, 1.2 - 0.05 * k], v: [V.i, V.a], amp: 0.7, vib: [0.06, 7] as [number, number] }));
    case 'hurt':
      return [{ at: 0, dur: j(0.26), f: [1.9, 1.15], v: [V.a, V.u], amp: 1, sharp: true }];
    case 'young':
      return [0, 0.13, 0.26].map((at) => ({ at: j(at), dur: j(0.09), f: [2.3, 2.6], v: [V.i, V.e], amp: 0.5 }));
  }
}

const smooth01 = (x: number) => {
  const t = x < 0 ? 0 : x > 1 ? 1 : x;
  return t * t * (3 - 2 * t);
};

/**
 * The tract's areas for a vowel, glottis first, then the snout's narrow tube: `os` sections to each of the
 * voice's own (see OVERSAMPLE).
 *
 * @param v - The voice.
 * @param vow - The vowel.
 * @param out - Filled with the areas.
 * @param os - The sections to each of the voice's own.
 */
function shape(v: Voice, vow: Vowel, out: Float64Array, os: number): void {
  const N = v.sections * os;
  for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N;
    let d = 1 - (1 - vow.width) * Math.exp(-(((x - vow.at) / 0.14) ** 2));
    // the last sixth of the tract opens to the mouth, as wide as the mouth and the lips let it
    const m = smooth01((x - 5 / 6) * 6);
    d *= 1 - m + m * Math.max(0.12, v.mouth * vow.lips);
    out[i] = d * d;
  }
  for (let i = 0; i < v.snout * os; i++) out[N + i] = v.snoutWidth * v.snoutWidth;
}

/**
 * The tract is run at twice the rate a call is made at, each section half a sample's travel, and each pair
 * of its outputs averaged into one sample. (A tube of whole-sample sections answers the same every half the
 * rate: a bear's low resonances came back mirrored up near 22 kHz, as loud — its growl the brightest call of
 * all. Run twice as fine, the mirror stands at the rate itself, where the averaging cancels it.)
 */
const OVERSAMPLE = 2;

/**
 * Render a call: mono samples at `fs`, peaking near 0.9. `seed` varies it a little (the same seed, the same
 * call).
 *
 * @param v - The voice.
 * @param call - The call.
 * @param fs - The sample rate.
 * @param seed - The seed.
 * @returns The samples.
 */
export function renderCall(v: Voice, call: Call, fs = RATE, seed = 1): Float32Array {
  const rnd = mulberry32(seed >>> 0);
  const syl = syllablesOf(call, rnd);
  const c = CLICKS[call];
  const end = v.click ? c.n * c.gap * 1.15 + 0.03 : Math.max(...syl.map((s) => s.at + s.dur)) + 0.06;
  const out = new Float32Array(Math.ceil(end * fs));
  if (v.click) clicks(v, call, out, fs, rnd);
  else voiced(v, syl, out, fs, rnd);
  // (normalised: each call's loudness is the player's to set, by its distance and the call's own weight)
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 1e-9) for (let i = 0; i < out.length; i++) out[i] *= 0.9 / peak;
  return out;
}

/**
 * A voiced call: glottal pulses through the tract, the tongue moving through each syllable's vowels. The
 * waves scatter at each junction of two sections as pressure waves do between tubes of areas A₁ and A₂: of a
 * wave arriving, r = (A₁ − A₂)/(A₁ + A₂) is turned back and 1 + r goes on. Closed at the glottis (most turned
 * back) and open at the mouth (turned back inverted, the rest radiated: its low end weakened).
 *
 * @param v - The voice.
 * @param syl - The syllables.
 * @param out - The samples to fill.
 * @param fs - The sample rate.
 * @param rnd - The random source.
 */
function voiced(v: Voice, syl: Syllable[], out: Float32Array, fs: number, rnd: () => number): void {
  const os = OVERSAMPLE;
  const N = (v.sections + v.snout) * os;
  const A = new Float64Array(N), A0 = new Float64Array(N), A1 = new Float64Array(N);
  const k = new Float64Array(N);
  let R = new Float64Array(N), L = new Float64Array(N), Rn = new Float64Array(N), Ln = new Float64Array(N);
  const GLOTTIS = 0.75, MOUTH = -0.85, DAMP = 0.998;
  let phase = 0, pulse = 0, wander = 0, lipPrev = 0, hiss = 0, hiss2 = 0;
  // (breath is turbulence in a throat of the tract's size, filtered twice: as dark as the tract is long — a
  // bear's breath a low rush, a bird's a bright hiss. Filtered once, its shelf of highs, lifted again by the
  // mouth, outweighed the bear's whole voice.)
  const hissK = 1 - Math.exp((-2 * Math.PI * Math.min(0.4 * fs, 3 * (fs / (4 * v.sections)))) / fs);
  for (const s of syl) {
    shape(v, s.v[0], A0, os);
    shape(v, s.v[1], A1, os);
    const i0 = Math.floor(s.at * fs), n = Math.floor(s.dur * fs);
    const attack = (s.sharp ? 0.004 : 0.02) * fs;
    for (let t = 0; t < n && i0 + t < out.length; t++) {
      const u = t / n;
      // the tongue moves (every 32 samples)
      if (t % 32 === 0) {
        const m = smooth01(u);
        for (let i = 0; i < N; i++) A[i] = A0[i] + (A1[i] - A0[i]) * m;
        for (let i = 1; i < N; i++) k[i] = (A[i - 1] - A[i]) / (A[i - 1] + A[i] + 1e-12);
      }
      // the pitch: its contour, a wander (rough), a vibrato
      wander += (rnd() - 0.5) * 0.02 * v.rough - wander * 0.01;
      const vib = s.vib ? 1 + s.vib[0] * Math.sin((2 * Math.PI * s.vib[1] * t) / fs) : 1;
      phase += (v.f0 * (s.f[0] + (s.f[1] - s.f[0]) * u) * vib * (1 + wander)) / fs;
      if (phase >= 1) {
        phase -= 1;
        pulse++;
      }
      // a glottal pulse of flow (opening, closing, shut), every other one weaker in a growl; breath through the
      // open glottis
      // (a quick closure, a voice rich in overtones)
      const g = phase < 0.4 ? 0.5 - 0.5 * Math.cos((Math.PI * phase) / 0.4) : phase < 0.5 ? Math.cos((Math.PI / 2) * ((phase - 0.4) / 0.1)) : 0;
      const sub = pulse % 2 === 1 ? 1 - 0.55 * v.rough : 1;
      const env = Math.min(1, t / attack) * (u < 0.7 ? 1 : Math.pow(1 - (u - 0.7) / 0.3, 2)) * s.amp;
      hiss += (rnd() * 2 - 1 - hiss) * hissK;
      hiss2 += (hiss - hiss2) * hissK;
      const src = (g * sub + hiss2 * v.breath * (0.2 + g) * 3) * env;
      let lip = 0;
      for (let o = 0; o < os; o++) {
        Rn[0] = L[0] * GLOTTIS + src;
        Ln[N - 1] = R[N - 1] * MOUTH;
        for (let i = 1; i < N; i++) {
          const w = k[i] * (R[i - 1] - L[i]);
          Rn[i] = R[i - 1] + w;
          Ln[i - 1] = L[i] + w;
        }
        [R, Rn] = [Rn, R];
        [L, Ln] = [Ln, L];
        for (let i = 0; i < N; i++) {
          R[i] *= DAMP;
          L[i] *= DAMP;
        }
        lip += (R[N - 1] * (1 + MOUTH)) / os;
      }
      out[i0 + t] += lip - lipPrev * 0.97;
      lipPrev = lip;
    }
  }
}

/** each call's clicks, for a body that clicks: how many, how far apart (s), how loud */
const CLICKS: Record<Call, { n: number; gap: number; amp: number }> = {
  alarm: { n: 7, gap: 0.035, amp: 1 },
  hunt: { n: 4, gap: 0.12, amp: 0.8 },
  court: { n: 9, gap: 0.05, amp: 0.6 },
  hurt: { n: 3, gap: 0.03, amp: 1 },
  young: { n: 4, gap: 0.06, amp: 0.4 },
};

/**
 * Mandibles: clicks, each a crack of noise ringing briefly in the short tube of its mouthparts.
 *
 * @param v - The voice.
 * @param call - The call.
 * @param out - The samples to fill.
 * @param fs - The sample rate.
 * @param rnd - The random source.
 */
function clicks(v: Voice, call: Call, out: Float32Array, fs: number, rnd: () => number): void {
  const p = CLICKS[call];
  // the click rings at the tube's own resonance
  const f = fs / (4 * v.sections);
  for (let c = 0; c < p.n; c++) {
    const i0 = Math.floor((c * p.gap * (0.9 + 0.2 * rnd()) + 0.005) * fs);
    const len = Math.floor(0.012 * fs);
    for (let t = 0; t < len && i0 + t < out.length; t++) {
      const e = Math.exp(-t / (0.0018 * fs));
      out[i0 + t] += p.amp * e * ((rnd() * 2 - 1) * 0.6 + Math.sin((2 * Math.PI * f * t) / fs));
    }
  }
}
