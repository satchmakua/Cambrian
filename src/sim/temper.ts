/**
 * Temperament (G4): a few heritable tendencies beside the body (engine/genome.ts `Temper`). Each moves a
 * behaviour the body already gives its owner one way or the other, about 0, which is that behaviour as it
 * stood before temperaments: how near it lets a hunter come, how close it keeps to its kind, when it wakes,
 * how far it ranges, how many young it has and how it keeps them, and whether a meat-eater hunts or
 * scavenges. A genome without one (any written before them) behaves exactly as it always did.
 *
 * Young inherit their parents' mean, varied a little at each birth; selection does the rest. The variation
 * is drawn from hashes of the birth, not the world's random stream.
 *
 * Boldness is a trade, as a prey animal's vigilance is: a wary body sees a stalker sooner and runs while it
 * is still out of its dash (and a stalk blown that far off is given up), but it eats more slowly with its
 * head up, and runs from more hunters that were never after it. (Measured first with wariness only seeing
 * further, the eaten were barely bolder than the living, and hunted stocks drifted bolder as often as not:
 * a rodent a cat has chosen is caught at any head start short of its dash, and in a species held at its
 * share of the valley the fast eaters breed into the gaps the hunters open.)
 */
import { TEMPER_KEYS, type Genome, type Temper } from '../engine/genome';
import { GENE_BOUNDS } from '../engine/bounds';
import { unitHash } from '../engine/rng';
import { DAY_LENGTH } from './model';

export const NEUTRAL: Readonly<Temper> = Object.freeze({ bold: 0, herd: 0, hours: 0, roam: 0, care: 0, scav: 0 });

/**
 * Whether births give their young a temperament at all. Off, no genome gains one and the world runs as
 * it did before temperaments, to the last bit (the control the tests and the fingerprint use).
 */
export const TEMPER = { on: true };

/** how much a young one's tendencies stray from its parents' mean (a normal spread, each tendency) */
export const TEMPER_SIGMA = 0.07;
/** …and how far a stock's members (a release's kin, immigrants) stray from the genome they come from */
export const TEMPER_VARIETY = 0.1;

// --- what each tendency does (0: nothing) -------------------------------------------------------

/**
 * a hunter that is hunting is fled at its distance × FLIGHT^−bold: a wary body (−1) runs at 2.5× the
 * distance, a bold one at 0.4× (inside a cat's dash: it feeds on through the stalk, and is caught more
 * often); a hunter about its own business at the square root of that
 */
export const FLIGHT = 2.5;
/** a stalker a wary body runs from while it is still this many times its dash away gives the stalk up */
export const BLOWN = 1;
/**
 * …and it pays for its watch at its meals: it eats at (1 + HEED × bold) of its rate, its head up between
 * mouthfuls (a bold one, head down, eats faster)
 */
export const HEED = 0.05;
/** a bold hunter takes on prey up to BOLD_PREY^bold times as heavy, and as dangerous, as it would */
export const BOLD_PREY = 1.3;
/** how far herding moves (its diet's 0.1 … 0.8, ± this) */
export const HERD_SHIFT = 0.4;
/** how far (in days) its waking day moves at ±1 */
export const HOURS_SHIFT = 0.35;
/** its strolls reach ROAM^roam as far, and its search for a mate or a scent ROAM_SEARCH^roam */
export const ROAM = 1.7;
export const ROAM_SEARCH = 1.3;
/** its litter is BROOD^−care as large (on average) … */
export const BROOD = 1.5;
/** …a caring one's young are born up to this share of the way to grown (at care 1) … */
export const HEAD_START = 0.25;
/** …and a hunter's score for a young one beside a caring parent falls by GUARD × its care */
export const GUARD = 14;
/** a meat-eater's score for a carcass rises by SCAV × scav, for an unguarded clutch by 0.6×, for prey falls by 0.8× */
export const SCAV = 10;

/**
 * How fast it eats for its watchfulness (1 for a temperament's 0, or none).
 *
 * @returns The rate.
 */
export function heedOf(c: { genome: Genome }): number {
  const b = temperOf(c.genome).bold;
  return b === 0 ? 1 : 1 + HEED * b;
}

/**
 * A genome's temperament (neutral when it has none).
 *
 * @param g - The genome.
 * @returns The temperament.
 */
export function temperOf(g: Genome): Readonly<Temper> {
  return g.temper ?? NEUTRAL;
}

const [LO, HI] = GENE_BOUNDS.temper;
const clampT = (v: number) => Math.min(HI, Math.max(LO, v));
/**
 * a standard normal from two hashes of a seed
 *
 * @param seed - The seed.
 * @param k - Which draw.
 * @returns The sample.
 */
function normal(seed: number, k: number): number {
  const u = Math.max(1e-12, unitHash(seed, k, 0x7e1));
  const v = unitHash(seed, k, 0x7e2);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
// (−0 kept as 0: a save writes it so)
const r4 = (v: number) => Math.round(v * 1e4) / 1e4 || 0;

/**
 * A temperament strayed from `from` by a normal spread of `sigma` per tendency (rounded: it is saved).
 *
 * @param from - The temperament.
 * @param sigma - The spread.
 * @param seed - The seed.
 * @returns The strayed temperament.
 */
export function strayed(from: Readonly<Temper>, sigma: number, seed: number): Temper {
  const out = {} as Temper;
  TEMPER_KEYS.forEach((k, i) => (out[k] = r4(clampT(from[k] + sigma * normal(seed, i)))));
  return out;
}

/**
 * A young one's temperament: its parents' mean (a budder's own), strayed a little.
 *
 * @param a - One parent's genome.
 * @param m - The other's, or null for a budder.
 * @param seed - The seed.
 * @returns The temperament.
 */
export function inherited(a: Genome, m: Genome | null, seed: number): Temper {
  const ta = temperOf(a), tm = m ? temperOf(m) : ta;
  const mid = {} as Temper;
  for (const k of TEMPER_KEYS) mid[k] = (ta[k] + tm[k]) / 2;
  return strayed(mid, TEMPER_SIGMA, seed);
}

/**
 * `g` with this temperament: in place when `g` is a new genome of its own, else a copy (never a parent's).
 *
 * @param g - The genome.
 * @param temper - The temperament.
 * @param shared - The genomes `g` must not be (its parents').
 * @returns The genome with it.
 */
export function withTemper(g: Genome, temper: Temper, shared: (Genome | null)[]): Genome {
  if (shared.includes(g)) return { ...g, temper };
  g.temper = temper;
  return g;
}

// --- the tendencies at work (each the identity at 0) --------------------------------------------

/**
 * how far, in days, its waking day is moved (later for a positive `hours`)
 *
 * @param t - The temperament.
 * @returns The shift, in days.
 */
export function hoursShift(t: Readonly<Temper>): number {
  return t.hours * HOURS_SHIFT * DAY_LENGTH;
}

/**
 * How many young a litter of `n` comes to at this care: n × BROOD^−care on average, rounded by `roll`.
 *
 * @param n - The litter's size.
 * @param care - The parents' care.
 * @param roll - The draw, 0 to 1.
 * @returns The count.
 */
export function broodOf(n: number, care: number, roll: number): number {
  if (care === 0) return n;
  const x = n * BROOD ** -care;
  return Math.max(1, Math.floor(x) + (roll < x - Math.floor(x) ? 1 : 0));
}

/**
 * The members' mean temperament and its spread (null: no member has one, so nothing to tell).
 *
 * @param gs - The members' genomes.
 * @returns The mean, the spread and the count, or null.
 */
export function meanTemper(gs: Iterable<Genome>): { mean: Temper; sd: Temper; n: number } | null {
  let n = 0, any = false;
  const s = { ...NEUTRAL }, s2 = { ...NEUTRAL };
  for (const g of gs) {
    n++;
    if (g.temper) any = true;
    const t = temperOf(g);
    for (const k of TEMPER_KEYS) {
      s[k] += t[k];
      s2[k] += t[k] * t[k];
    }
  }
  if (!any || n === 0) return null;
  const mean = {} as Temper, sd = {} as Temper;
  for (const k of TEMPER_KEYS) {
    mean[k] = s[k] / n;
    sd[k] = Math.sqrt(Math.max(0, s2[k] / n - mean[k] * mean[k]));
  }
  return { mean, sd, n };
}

// --- in words (the creature panel, the species card) ---------------------------------------------

/** Each tendency's two ends, in words: [toward −1, toward 1]. */
export const ENDS: Record<keyof Temper, [string, string]> = {
  bold: ['wary', 'bold'],
  herd: ['a loner', 'keeps together'],
  hours: ['wakes early', 'wakes late'],
  roam: ['stays near', 'ranges far'],
  care: ['many young', 'guards its young'],
  scav: ['hunts', 'scavenges'],
};
/** …and a move toward each end, since its trends began ("it is warier") */
const MOVES: Record<keyof Temper, [string, string]> = {
  bold: ['is warier', 'is bolder'],
  herd: ['keeps more to itself', 'keeps closer together'],
  hours: ['wakes earlier', 'wakes later'],
  roam: ['stays nearer home', 'ranges further'],
  care: ['has more young and keeps them less', 'has fewer young and guards them'],
  scav: ['hunts more', 'scavenges more'],
};

/**
 * Whether a tendency means anything for a body of this diet (only a meat-eater hunts or scavenges).
 *
 * @param k - The tendency.
 * @param meatEater - Whether the body eats meat.
 * @returns True when it does.
 */
export function tells(k: keyof Temper, meatEater: boolean): boolean {
  return k !== 'scav' || meatEater;
}

/**
 * Its plainest tendencies (at least `least` from 0), strongest first, in words: "bold, ranges far".
 *
 * @param t - The temperament.
 * @param meatEater - Whether the body eats meat.
 * @param least - The least strength to tell.
 * @returns The words.
 */
export function temperWords(t: Readonly<Temper>, meatEater: boolean, least = 0.2): string[] {
  return TEMPER_KEYS.filter((k) => tells(k, meatEater) && Math.abs(t[k]) >= least)
    .sort((a, b) => Math.abs(t[b]) - Math.abs(t[a]))
    .map((k) => ENDS[k][t[k] > 0 ? 1 : 0]);
}

/**
 * How a temperament has moved from `at` to `now` (by at least `least`), largest first, in words.
 *
 * @param at - The earlier temperament.
 * @param now - The later.
 * @param meatEater - Whether the body eats meat.
 * @param least - The least move to tell.
 * @returns The words.
 */
export function temperMoves(at: Readonly<Temper>, now: Readonly<Temper>, meatEater: boolean, least = 0.08): string[] {
  return TEMPER_KEYS.filter((k) => tells(k, meatEater) && Math.abs(now[k] - at[k]) >= least)
    .sort((a, b) => Math.abs(now[b] - at[b]) - Math.abs(now[a] - at[a]))
    .map((k) => MOVES[k][now[k] > at[k] ? 1 : 0]);
}

/**
 * When its waking day falls, in words: from its eyes' day (or night) and its hours.
 *
 * @param nocturnal - Whether its eyes are a night animal's.
 * @param hours - Its hours tendency.
 * @returns The words.
 */
export function wakingDay(nocturnal: boolean, hours: number): string {
  const mid = (((nocturnal ? 0.75 : 0.25) + hours * HOURS_SHIFT) % 1 + 1) % 1;
  return mid < 0.1 || mid >= 0.9 ? 'around dawn' : mid < 0.4 ? 'by day' : mid < 0.6 ? 'into the evening' : 'by night';
}

/**
 * A temperament from a trend sample's means (TEMPER_KEYS' order).
 *
 * @param v - The means.
 * @returns The temperament.
 */
export function temperFrom(v: readonly number[]): Temper {
  const out = {} as Temper;
  TEMPER_KEYS.forEach((k, i) => (out[k] = v[i] ?? 0));
  return out;
}
