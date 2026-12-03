/**
 * The score: a spare music that follows the place, the season and the night, worked out apart from the audio
 * graph (music.ts) so it runs in a plain Node test.
 *
 * It is made a phrase at a time. What is heard at the place the camera looks at (soundscape.ts) gives a mood:
 * the scale the phrase is drawn from and the note it stands on, how many notes it has, how far apart they
 * fall, how long the silence after it is, and how much of it is struck like glass or blown like a reed. Each
 * kind of country has its own: grassland an open minor, woods a darker one, jungle and marsh low and close
 * with a flat second in them, dry ground and bare heights a few notes far apart, the cold high and glassy
 * over whole tones, the sea slow over a long drone, and from orbit a note or two over the drone alone. Night
 * lowers it a fourth, thins it and slows it; spring adds a note and leans its phrases upward, autumn
 * downward; winter, cold and rain thin it. Then a phrase's notes are a walk on that scale from a seed: the world's seed and the
 * phrase's number, so a world has a music of its own, and the same phrase is the same notes every time.
 *
 * It is meant to be sparse and a little uneasy, never bright or bouncing: there is no pulse (no two notes
 * are the same time apart), no note follows another by less than two seconds, a phrase has six notes at
 * most, and some phrases end a semitone off their scale and are left there.
 */
import { mix32, mulberry32 } from '../engine/rng';
import type { Biome } from '../sim/terrain';
import { BIOMES, seasonsAt, type Heard, type Shares } from './soundscape';

/** A kind of country, by its music. */
export type Realm = 'grass' | 'woods' | 'jungle' | 'marsh' | 'dry' | 'cold' | 'heights' | 'sea' | 'orbit';

/** Every realm, in the order ties go by. */
export const REALMS: readonly Realm[] = ['grass', 'woods', 'jungle', 'marsh', 'dry', 'cold', 'heights', 'sea', 'orbit'];

/** The realm each ground belongs to. */
export const REALM_OF: Record<Biome, Realm> = {
  meadow: 'grass',
  savanna: 'grass',
  wood: 'woods',
  taiga: 'woods',
  jungle: 'jungle',
  marsh: 'marsh',
  desert: 'dry',
  sand: 'dry',
  rock: 'heights',
  tundra: 'cold',
  ice: 'cold',
  deep: 'sea',
  shallow: 'sea',
};

/** drawn back into space past this share, the music is the planet's from orbit, whatever lies below */
export const ORBIT_FROM = 0.5;

/**
 * The realm a place belongs to: the one most of the ground round it is, or orbit's once the camera has drawn
 * back into space.
 *
 * @param ground - The share of each ground round the place.
 * @param orbit - How far the camera has drawn back into space, 0 to 1.
 * @returns The realm.
 */
export function realmOf(ground: Shares, orbit = 0): Realm {
  if (orbit > ORBIT_FROM) return 'orbit';
  const sum = new Map<Realm, number>();
  for (const b of BIOMES) sum.set(REALM_OF[b], (sum.get(REALM_OF[b]) ?? 0) + ground[b]);
  let best: Realm = 'grass', most = -1;
  for (const r of REALMS) {
    const s = sum.get(r) ?? 0;
    if (s > most) {
      most = s;
      best = r;
    }
  }
  return best;
}

/** A realm's music by day in fair, mild weather, before the night, the season and the weather move it. */
interface RealmScore {
  /** its scale: semitones above its root, within an octave, rising */
  scale: readonly number[];
  /** its root, in semitones from the world's key */
  root: number;
  /** how many octaves above the root its melody starts */
  register: number;
  /** the fewest and the most notes in a phrase */
  notes: readonly [number, number];
  /** seconds from one note's start to the next, about; and of silence after a phrase, about */
  beat: number;
  rest: number;
  /** the share of its notes that are struck, the chance of a drone, the chance of ending off the scale */
  struck: number;
  drone: number;
  unease: number;
  /** 0 dark … 1 bright */
  bright: number;
}

/**
 * Each realm's music. The scales: grass a minor with a raised sixth; woods a minor with a flat sixth; jungle
 * and marsh with a flat second (and marsh a flat fifth); dry ground a flat second and a flat seventh; the
 * cold four notes of the whole-tone scale; the heights bare fourths and fifths; the sea a raised fourth and a
 * major seventh; orbit a second and a fifth.
 */
export const REALM_SCORE: Record<Realm, RealmScore> = {
  grass: { scale: [0, 2, 3, 7, 9], root: 0, register: 1, notes: [2, 5], beat: 3.2, rest: 14, struck: 0.35, drone: 0.35, unease: 0.2, bright: 0.6 },
  woods: { scale: [0, 2, 3, 7, 8], root: -2, register: 1, notes: [2, 5], beat: 3.6, rest: 13, struck: 0.2, drone: 0.5, unease: 0.25, bright: 0.4 },
  jungle: { scale: [0, 1, 5, 7, 8], root: -4, register: 1, notes: [3, 6], beat: 2.8, rest: 11, struck: 0.3, drone: 0.6, unease: 0.4, bright: 0.35 },
  marsh: { scale: [0, 1, 3, 6, 7], root: -5, register: 1, notes: [2, 4], beat: 4.2, rest: 15, struck: 0.15, drone: 0.7, unease: 0.45, bright: 0.25 },
  dry: { scale: [0, 1, 5, 7, 10], root: 0, register: 1, notes: [1, 3], beat: 5, rest: 22, struck: 0.5, drone: 0.3, unease: 0.3, bright: 0.7 },
  cold: { scale: [0, 2, 6, 8], root: 3, register: 2, notes: [1, 3], beat: 5.5, rest: 24, struck: 0.85, drone: 0.25, unease: 0.3, bright: 0.9 },
  heights: { scale: [0, 5, 7, 10], root: -2, register: 1, notes: [1, 3], beat: 5, rest: 20, struck: 0.4, drone: 0.45, unease: 0.2, bright: 0.55 },
  sea: { scale: [0, 2, 6, 7, 11], root: -5, register: 1, notes: [2, 4], beat: 4.5, rest: 16, struck: 0.25, drone: 0.8, unease: 0.25, bright: 0.5 },
  orbit: { scale: [0, 2, 7], root: -7, register: 2, notes: [1, 2], beat: 7, rest: 26, struck: 0.6, drone: 1, unease: 0.3, bright: 0.5 },
};

/** the most notes any phrase has */
export const MOST_NOTES = 6;
/** the highest pitch any note has, and the lowest a drone has (MIDI numbers: C7, and A1) */
export const CEILING = 96;
export const FLOOR = 33;
/** by night the music stands this many semitones lower: a fourth */
export const NIGHT_DROP = 5;
/** a note starts no sooner after the last than this share of the beat, and no later than the second */
export const GAP: readonly [number, number] = [0.75, 1.5];

/** The music a place calls for now. */
export interface Mood {
  realm: Realm;
  /** the pitch its scale stands on (a MIDI note number) */
  root: number;
  /** its scale: semitones above the root, within an octave, rising */
  scale: readonly number[];
  /** how many octaves above the root its melody starts */
  register: number;
  /** the fewest and the most notes in a phrase */
  notes: [number, number];
  /** seconds from one note's start to the next, about */
  beat: number;
  /** seconds of silence after a phrase, about */
  rest: number;
  /** the share of its notes that are struck (a bell's, a glass's) and not blown */
  struck: number;
  /** the chance a phrase lies over a drone */
  drone: number;
  /** the chance a phrase ends a semitone off its scale */
  unease: number;
  /** the way its phrases lean: −1 falling … 1 rising */
  lean: number;
  /** 0 dark … 1 bright */
  bright: number;
  /** how loud it is, 0 to 1 */
  level: number;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/**
 * A world's key: the note its music is reckoned from (a MIDI number, C3 to F♯3), by its seed. With the
 * realms' own roots and the night's drop, no melody goes under D3: a small speaker still sounds it.
 *
 * @param seed - The world's seed.
 * @returns The key.
 */
export function keyOf(seed: number): number {
  return 48 + (mix32(seed, 0x6b6579) % 7);
}

/**
 * The music a place calls for now: its realm's, moved by the night, the season, the cold and the rain.
 *
 * @param h - What is heard at the place.
 * @param seed - The world's seed.
 * @returns The mood.
 */
export function moodOf(h: Heard, seed: number): Mood {
  const realm = realmOf(h.ground, h.orbit);
  const R = REALM_SCORE[realm];
  const S = seasonsAt(h.year, clamp(h.swing, 0, 1));
  const dark = h.night ? 1 : 0, cold = clamp(h.cold, 0, 1), rain = clamp(h.rain, 0, 1);
  const most = clamp(Math.round(R.notes[1] + 0.9 * S.spring - 0.9 * S.winter - dark - 1.2 * rain - 0.6 * cold), 1, MOST_NOTES);
  return {
    realm,
    root: keyOf(seed) + R.root - NIGHT_DROP * dark,
    scale: R.scale,
    register: R.register,
    notes: [clamp(R.notes[0] - dark, 1, most), most],
    beat: R.beat * (1 + 0.25 * dark + 0.15 * cold + 0.1 * S.summer),
    rest: R.rest * (1 + 0.3 * dark + 0.4 * S.winter + 0.6 * rain + 0.2 * cold - 0.2 * S.spring),
    struck: clamp(R.struck + 0.25 * cold + 0.15 * S.winter - 0.1 * dark, 0, 1),
    drone: clamp(R.drone + 0.2 * dark + 0.1 * S.summer, 0, 1),
    unease: clamp(R.unease + 0.12 * dark + 0.08 * S.autumn, 0, 1),
    lean: clamp(S.spring - S.autumn - 0.2 * dark, -1, 1),
    bright: clamp(R.bright * (1 - 0.4 * dark) + 0.15 * cold - 0.1 * S.autumn, 0, 1),
    level: clamp(1 - 0.35 * rain - 0.15 * dark, 0, 1),
  };
}

/** One note of a phrase. */
export interface Note {
  /** when it starts, in seconds from the phrase's start */
  at: number;
  /** its pitch (a MIDI note number) */
  pitch: number;
  /** how long it sounds, in seconds */
  length: number;
  /** how loud it is, 0 to 1 */
  level: number;
  /** struck like glass (it rings and dies away), or blown (it swells and fades) */
  struck: boolean;
}

/** A phrase: a few notes, the drone under them if there is one, and the silence after. */
export interface Phrase {
  notes: Note[];
  /** the drone under it: its pitch and how long it lasts (null: none) */
  drone: { pitch: number; length: number } | null;
  /** from its first note's start to its last sound's end, in seconds */
  length: number;
  /** the silence after it, in seconds */
  rest: number;
  /** whether its last note is a semitone off the scale */
  stray: boolean;
}

/**
 * Is a pitch on a mood's scale, in any octave?
 *
 * @param m - The mood.
 * @param pitch - The pitch (a MIDI note number).
 * @returns True when it is.
 */
export function onScale(m: Mood, pitch: number): boolean {
  return m.scale.includes((((pitch - m.root) % 12) + 12) % 12);
}

/**
 * The pitches a mood's melody may use, rising: its scale over two octaves from where its melody starts, and
 * the root above them, none past the ceiling.
 *
 * @param m - The mood.
 * @returns The pitches (MIDI note numbers).
 */
export function ladderOf(m: Mood): number[] {
  const n = m.scale.length;
  const out: number[] = [];
  for (let d = 0; d <= 2 * n; d++) {
    const pitch = m.root + 12 * (m.register + Math.floor(d / n)) + m.scale[d % n];
    if (pitch <= CEILING) out.push(pitch);
  }
  return out;
}

/**
 * A pitch as a frequency (Hz), in equal temperament from A4 = 440.
 *
 * @param pitch - The pitch (a MIDI note number).
 * @returns The frequency.
 */
export function hzOf(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12);
}

/**
 * A phrase for a mood: a walk on its scale, the same for the same seed and number every time.
 *
 * It starts on the root or the fifth, where a phrase stands firm, and steps a degree or two at a time (now
 * and then three), more often the way the mood leans. Its notes start irregularly, never close together, and
 * overlap as they ring on. Some phrases lie over a drone an octave under the root, and some end a semitone
 * off the scale.
 *
 * @param m - The mood.
 * @param seed - The world's seed.
 * @param index - The phrase's number.
 * @returns The phrase.
 */
export function phraseOf(m: Mood, seed: number, index: number): Phrase {
  const rng = mulberry32(mix32(seed, index, 0x5c02e));
  const ladder = ladderOf(m);
  const top = ladder.length - 1;
  const n = m.scale.length;
  // (the degree nearest a fifth above the root)
  let fifth = 0;
  for (let i = 1; i < n; i++) if (Math.abs(m.scale[i] - 7) < Math.abs(m.scale[fifth] - 7)) fifth = i;
  const firm = [0, fifth, n, n + fifth].filter((d) => d <= top);
  const count = m.notes[0] + Math.floor(rng() * (m.notes[1] - m.notes[0] + 1));
  let d = firm[Math.floor(rng() * firm.length)];
  let at = 0;
  const notes: Note[] = [];
  for (let i = 0; i < count; i++) {
    if (i > 0) {
      const up = rng() < 0.5 + 0.35 * m.lean;
      const u = rng();
      const size = u < 0.7 ? 1 : u < 0.94 ? 2 : 3;
      let next = d + (up ? size : -size);
      // (off the end of the ladder: the other way)
      if (next < 0 || next > top) next = d + (up ? -size : size);
      d = clamp(next, 0, top);
      at += m.beat * (GAP[0] + (GAP[1] - GAP[0]) * rng());
    }
    const struck = rng() < m.struck;
    const length = m.beat * (struck ? 1.8 + 1.6 * rng() : 1.3 + 1.2 * rng());
    notes.push({ at, pitch: ladder[d], length, level: Math.max(0.35, (0.6 + 0.4 * rng()) * (1 - 0.12 * i)), struck });
  }
  // a phrase left a semitone off its scale, on whichever side is off it
  let stray = false;
  if (rng() < m.unease) {
    const last = notes[notes.length - 1];
    const side = rng() < 0.5 ? -1 : 1;
    const off = [side, -side].find((s) => !onScale(m, last.pitch + s) && last.pitch + s <= CEILING);
    if (off !== undefined) {
      last.pitch += off;
      stray = true;
    }
  }
  let length = 0;
  for (const note of notes) length = Math.max(length, note.at + note.length);
  let drone: Phrase['drone'] = null;
  if (rng() < m.drone) {
    let pitch = m.root - 12;
    while (pitch < FLOOR) pitch += 12;
    drone = { pitch, length: length + 2 * m.beat };
    length = drone.length;
  }
  return { notes, drone, length, rest: m.rest * (0.7 + 0.8 * rng()), stray };
}
