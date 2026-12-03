/**
 * What is heard at the place the camera looks at, worked out apart from the audio graph (audio.ts) so it runs
 * in a plain Node test: what grows round the place, and from that, the night, the cold, the rain and the
 * season, how loud each bed of the ambience is and how often each of its voices calls.
 *
 * The place is read through the world's surface alone (`Surface.biome` at the place and on two rings round
 * it), so a valley and a planet are heard by one code. The grounds near by are weighed into shares, and each
 * ground brings its own sound: woods and jungle are full of birds and of leaves in the wind; ice, tundra,
 * desert and bare rock are wind and little else; marsh and jungle sing with insects and frogs by night; and
 * where land meets water the water is heard, lapping on a lake's shore and breaking on a sea's.
 *
 * A meadow in fair weather is the measure: its wind, its birds by day and its crickets by night are the
 * levels the world's sound had before it knew its grounds apart, and every other ground is so many of them.
 */
import { yearPhase, type World } from '../sim/model';
import { localTime, swingAt } from '../sim/planetSeasons';
import type { PlanetSurface } from '../sim/planetSurface';
import type { Place, Surface } from '../sim/surface';
import type { Biome } from '../sim/terrain';
import { airAt } from './precip';

/** Every ground, in one order. */
export const BIOMES: readonly Biome[] = ['deep', 'shallow', 'sand', 'meadow', 'wood', 'rock', 'marsh', 'desert', 'savanna', 'jungle', 'taiga', 'tundra', 'ice'];

/** How much of the ground round a place is each ground: every share 0 to 1, and all of them 1 together. */
export type Shares = Record<Biome, number>;

/**
 * Shares with every ground at none, or all of it one ground's.
 *
 * @param all - The ground that has all of it, if any.
 * @returns The shares.
 */
export function sharesOf(all?: Biome): Shares {
  const out = {} as Shares;
  for (const b of BIOMES) out[b] = b === all ? 1 : 0;
  return out;
}

/**
 * the places listened at round the one looked at: how far out each ring is (bu), how many places it has, and
 * what each of them weighs (the place itself most, a far shore still heard)
 */
const RINGS: readonly (readonly [number, number, number])[] = [
  [0, 1, 3],
  [10, 6, 1.5],
  [26, 8, 1],
];

/**
 * What grows round a place: the ground at the place and on two rings round it, weighed into shares.
 *
 * @param S - The world's surface.
 * @param at - The place.
 * @returns The share of each ground.
 */
export function groundRound(S: Surface, at: Place): Shares {
  const out = sharesOf();
  let sum = 0;
  RINGS.forEach(([d, n, weight], ring) => {
    for (let i = 0; i < n; i++) {
      // (each ring turned half a place from the last, so the places do not line up along one bearing)
      const p = d === 0 ? at : S.around(at, ((i + 0.5 * ring) / n) * Math.PI * 2, d);
      out[S.biome(p)] += weight;
      sum += weight;
    }
  });
  for (const b of BIOMES) out[b] /= sum;
  return out;
}

/** The ground last listened at, kept so it is not read again every frame. */
export interface Ear {
  surface: Surface | null;
  at: Place | null;
  /** when it was read (seconds, by the caller's clock) */
  time: number;
  ground: Shares;
}

/** the ground is read again once the place has moved this far (bu), but not sooner than the first wait (s) */
export const EAR_STEP = 3;
export const EAR_WAIT = 0.2;
/** and again after this long (s) wherever the place is: the sea may have risen */
export const EAR_STALE = 5;

/**
 * An ear that has heard nothing yet.
 *
 * @returns The ear.
 */
export function makeEar(): Ear {
  return { surface: null, at: null, time: 0, ground: sharesOf('meadow') };
}

/**
 * What grows round a place, read again only when the place has moved, the world is another, or the last
 * reading is old.
 *
 * @param ear - The ear, which keeps the last reading.
 * @param S - The world's surface.
 * @param at - The place looked at.
 * @param now - The time, in seconds, by any steady clock.
 * @returns The share of each ground.
 */
export function listen(ear: Ear, S: Surface, at: Place, now: number): Shares {
  const waited = now - ear.time;
  if (ear.surface !== S || !ear.at || waited > EAR_STALE || waited < 0 || (waited > EAR_WAIT && S.dist(ear.at, at) > EAR_STEP)) {
    ear.surface = S;
    ear.at = { x: at.x, y: at.y, z: at.z };
    ear.time = now;
    ear.ground = groundRound(S, at);
  }
  return ear.ground;
}

/** What the camera hears of a place: what grows there, and the air over it. */
export interface Heard {
  /** the share of each ground round the place */
  ground: Shares;
  night: boolean;
  /** how cold it is, 0 mild … 1 a hard frost */
  cold: number;
  /** the rain heard, 0 dry … 1 a downpour (none where it falls as snow, and less from up in the air) */
  rain: number;
  /** how much of the ground's life and weather the camera is among: all of it near the ground, none from high up */
  near: number;
  /** how far the camera has drawn back into space: 0 on the ground … 1 in orbit (the valley's never has) */
  orbit: number;
  /** where the place is in its year: 0 the start of spring, a quarter the start of summer, and so round */
  year: number;
  /** how much of a year the place has: 1 the valley's, none at a planet's equator */
  swing: number;
  /** how hard its waters break: 1 a planet's sea, less a valley's lake, which laps */
  waves: number;
}

/** how hard the valley's lake breaks on its shore, against a sea */
export const LAKE_WAVES = 0.4;

/**
 * What the camera hears of the place it looks at. A planet's night, cold and season are that place's own (its
 * sun down there, its hemisphere's time of year); the valley's are one over all of it.
 *
 * @param w - The world.
 * @param at - The place looked at.
 * @param ground - What grows round it (`listen`).
 * @param sky - The weather on screen (how hard it rains, whether it falls as snow, how much of it the camera
 *   is in), and how far the camera has drawn back into space.
 * @returns What is heard.
 */
export function heardAt(w: World, at: Place, ground: Shares, sky: { rain: number; snow: boolean; near: number; orbit: number }): Heard {
  const S = w.surface;
  const rain = sky.snow ? 0 : sky.rain * sky.near;
  if (S.kind !== 'planet') {
    const air = airAt(w, null);
    return { ground, night: air.night, cold: air.cold, rain, near: sky.near, orbit: 0, year: yearPhase(w.time), swing: 1, waves: LAKE_WAVES };
  }
  const air = airAt(w, S.cellOf(at));
  // (the sine of the place's latitude: a planet's places are points on its sphere, its poles along y)
  const y = (at.y ?? 0) / (Math.hypot(at.x, at.y ?? 0, at.z) || 1);
  return { ground, night: air.night, cold: air.cold, rain, near: sky.near, orbit: sky.orbit, year: yearPhase(localTime(w.time, y)), swing: Math.min(1, swingAt((S as PlanetSurface).tilt, y)), waves: 1 };
}

/** How much of each season a moment is, each 0 to 1. */
export interface Seasons {
  spring: number;
  summer: number;
  autumn: number;
  winter: number;
}

/**
 * How much of each season a time of year is: all of one at its middle, shared with the next between them, and
 * the less of any the less of a year the place has.
 *
 * @param year - Where in the year, 0 the start of spring … 1.
 * @param swing - How much of a year the place has, 0 to 1.
 * @returns The share of each season.
 */
export function seasonsAt(year: number, swing: number): Seasons {
  const of = (middle: number): number => swing * Math.max(0, Math.cos(2 * Math.PI * (year - middle)));
  return { spring: of(0.125), summer: of(0.375), autumn: of(0.625), winter: of(0.875) };
}

/** What one ground sounds like, a meadow's being 1 of each. */
interface GroundSound {
  /** how hard the wind is heard over it, and the pitch of its moan (Hz) */
  wind: number;
  tone: number;
  /** leaves for the wind to move, 0 none … 1 a forest's */
  leaves: number;
  /** its birds by day, and the range their songs are pitched in (Hz) */
  birds: number;
  song: readonly [number, number];
  /** its crickets by night, its day insects' drone, and its frogs */
  crickets: number;
  cicadas: number;
  frogs: number;
}

/** Each ground's sound. Open water's own (surf, a swell) comes from where it lies, not from this table. */
export const GROUND_SOUND: Record<Biome, GroundSound> = {
  deep: { wind: 0.9, tone: 300, leaves: 0, birds: 0.05, song: [1100, 1900], crickets: 0, cicadas: 0, frogs: 0 },
  shallow: { wind: 0.8, tone: 310, leaves: 0, birds: 0.3, song: [1100, 1900], crickets: 0.15, cicadas: 0, frogs: 0.5 },
  sand: { wind: 0.9, tone: 380, leaves: 0, birds: 0.3, song: [1300, 2300], crickets: 0.2, cicadas: 0.1, frogs: 0.05 },
  meadow: { wind: 1, tone: 320, leaves: 0.1, birds: 1, song: [1700, 3300], crickets: 1, cicadas: 0.25, frogs: 0.1 },
  wood: { wind: 0.6, tone: 300, leaves: 0.9, birds: 1.8, song: [1500, 3300], crickets: 0.7, cicadas: 0.3, frogs: 0.15 },
  rock: { wind: 1.35, tone: 460, leaves: 0, birds: 0.15, song: [1900, 3000], crickets: 0.05, cicadas: 0, frogs: 0 },
  marsh: { wind: 0.75, tone: 320, leaves: 0.3, birds: 1.1, song: [1200, 2400], crickets: 1.1, cicadas: 0.4, frogs: 1 },
  desert: { wind: 1.25, tone: 440, leaves: 0, birds: 0.04, song: [2000, 3000], crickets: 0.25, cicadas: 0.15, frogs: 0 },
  savanna: { wind: 1.05, tone: 350, leaves: 0.15, birds: 0.7, song: [1500, 2900], crickets: 1.2, cicadas: 0.8, frogs: 0.05 },
  jungle: { wind: 0.4, tone: 280, leaves: 1, birds: 2.4, song: [700, 2600], crickets: 1.4, cicadas: 1, frogs: 0.8 },
  taiga: { wind: 0.85, tone: 340, leaves: 0.6, birds: 0.5, song: [2600, 4000], crickets: 0.15, cicadas: 0, frogs: 0.05 },
  tundra: { wind: 1.4, tone: 480, leaves: 0, birds: 0.1, song: [2200, 3400], crickets: 0.05, cicadas: 0, frogs: 0 },
  ice: { wind: 1.6, tone: 520, leaves: 0, birds: 0, song: [2200, 3400], crickets: 0, cicadas: 0, frogs: 0 },
};

/** A voice of the ambience that calls now and then: how often, and how loud. */
export interface Chorus {
  /** calls a second (0: silent) */
  rate: number;
  /** each call's volume (a gain) */
  level: number;
}

/** How loud each bed of the ambience is at a place, and how its voices call. Every level is a gain. */
export interface Beds {
  /** the wind in still air, how much more a gust brings, and the pitch its moan starts from (Hz) */
  wind: number;
  gust: number;
  windTone: number;
  /** leaves in the wind (it comes and goes with the gusts) */
  leaves: number;
  /** water on a shore or the open sea, and how much it comes and goes: 0 a stream's steady run … 1 a sea's swell */
  water: number;
  swell: number;
  /** the rain: its hiss on leaves and ground, and its patter under that */
  hiss: number;
  patter: number;
  /** birds by day, and the range their songs are pitched in (Hz) */
  birds: Chorus;
  song: [number, number];
  /** crickets by night, the day insects' drone, and frogs */
  crickets: Chorus;
  cicadas: Chorus;
  frogs: Chorus;
}

/** a meadow's wind in still air and at a gust's height, and what a hard frost adds (gains) */
const WIND = 0.035;
const GUST = 0.03;
const WIND_COLD = 0.03;
/** how much of the wind is still heard from high in the air, where none of the ground's life is */
const WIND_ALOFT = 0.35;
/** a forest's leaves in a gust, and water breaking on a sea's shore (gains) */
const LEAVES = 0.022;
const WATER = 0.06;
/** a downpour's hiss and patter (gains) */
const HISS = 0.09;
const PATTER = 0.06;
/** a meadow's birds and crickets: calls a second, and a call's gain */
export const BIRDS = { rate: 0.34, level: 0.025 };
export const CRICKETS = { rate: 1.55, level: 0.02 };
/** a jungle's day insects and a marsh's frogs */
export const CICADAS = { rate: 0.2, level: 0.011 };
export const FROGS = { rate: 0.5, level: 0.026 };
/** from higher than this share of the weather, none of the ground's life is heard at all */
const LIFE_FROM = 0.05;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number): number => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

/**
 * How loud each bed of the ambience is for what is heard, and how its voices call.
 *
 * - The wind is each ground's own, harder in the cold; from high in the air it is thin, and the air's own
 *   whatever lies below.
 * - Leaves, water, birds, insects and frogs are heard only near the ground.
 * - Birds sing by day, more of them in spring; crickets sing by night; the day insects drone in the heat of a
 *   summer's day; frogs call by night and in the rain. All but the frogs fall quiet in a downpour, and all of
 *   them in the cold.
 * - Water is heard where land and water meet, and a little out on the open sea.
 *
 * @param h - What is heard.
 * @returns The beds.
 */
export function bedsOf(h: Heard): Beds {
  const g = h.ground;
  let wind = 0, tone = 0, leaves = 0, birds = 0, low = 0, high = 0, crickets = 0, cicadas = 0, frogs = 0;
  for (const b of BIOMES) {
    const s = g[b];
    if (s === 0) continue;
    const G = GROUND_SOUND[b];
    wind += s * G.wind;
    tone += s * G.tone;
    leaves += s * G.leaves;
    birds += s * G.birds;
    low += s * G.birds * G.song[0];
    high += s * G.birds * G.song[1];
    crickets += s * G.crickets;
    cicadas += s * G.cicadas;
    frogs += s * G.frogs;
  }
  const near = clamp01(h.near), cold = clamp01(h.cold), rain = clamp01(h.rain);
  const life = near >= LIFE_FROM ? near : 0;
  const S = seasonsAt(h.year, clamp01(h.swing));
  // (how much of a year the place has not: where there are no seasons, summer's insects sing all year)
  const still = 1 - clamp01(h.swing);
  const day = h.night ? 0 : 1;
  const hush = 1 - smooth(0.3, 0.6, rain);
  const aloft = WIND_ALOFT + (1 - WIND_ALOFT) * near;
  // (the ground gives the wind its strength and its pitch only as far as the camera is down on it)
  wind = 1 + (wind - 1) * near;
  tone = GROUND_SOUND.meadow.tone + (tone - GROUND_SOUND.meadow.tone) * near;

  // water: a shore is loudest where half of what is near is water; out on the deep there is its swell alone
  const wet = g.deep + g.shallow;
  const open = wet > 0 ? clamp01((2 * g.deep) / wet) : 0;
  const shore = 4 * wet * (1 - wet) * (0.45 + 0.55 * open);
  const water = clamp01(shore + 0.5 * g.deep * wet) * (0.5 + 0.5 * h.waves);

  const chorus = (of: { rate: number; level: number }, much: number, rate: number, level: number): Chorus => {
    const r = of.rate * much * rate, l = of.level * (0.6 + 0.4 * Math.min(1, much)) * level * life;
    return r > 0 && l > 0 ? { rate: r, level: l } : { rate: 0, level: 0 };
  };
  return {
    wind: (WIND + WIND_COLD * cold) * wind * aloft,
    gust: GUST * wind * aloft,
    windTone: tone,
    leaves: LEAVES * leaves * life * (1 - 0.5 * cold),
    water: WATER * water * life,
    swell: open * h.waves,
    hiss: HISS * rain * (0.95 + 0.5 * leaves),
    patter: PATTER * rain,
    birds: chorus(BIRDS, birds, day * (1 + 0.6 * S.spring - 0.3 * S.autumn), (1 - cold) * hush),
    song: birds > 0 ? [low / birds, high / birds] : [...GROUND_SOUND.meadow.song],
    crickets: chorus(CRICKETS, crickets, (1 - day) * (1 - 0.3 * S.spring), (1 - 0.8 * cold) * hush),
    cicadas: chorus(CICADAS, cicadas, day * (0.3 + 0.7 * Math.min(1, still + S.summer)), (1 - cold) ** 2 * hush),
    frogs: chorus(FROGS, frogs, ((1 - day) + day * (0.15 + 0.5 * rain)) * (1 + 0.5 * S.spring), (1 - cold) ** 2 * (1 + 0.6 * rain)),
  };
}
