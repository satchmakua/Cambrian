/**
 * Weather — showers and snowfalls, as a pure function of the world's seed and the time.
 *
 * The sky is cut into half-day spells. Each spell is wet or dry by a hash of (seed, spell), with the
 * odds set by the season (a wet spring and autumn, a dry summer); a wet spell has its own strength
 * and clouds over, rains (or, in the cold, snows) through its middle and clears again. Because it is
 * a function and not state, a saved world needs nothing extra and every replay sees the same skies.
 */
import { unitHash } from '../engine/rng';
import { DAY_LENGTH, YEAR_DAYS, climate, seasonal } from './world';

/**
 * a spell lasts half a day (a function, not a constant: world.ts imports this module, so its values
 * can only be read once both have loaded)
 *
 * @returns The spell's length, in seconds.
 */
export const spell = (): number => DAY_LENGTH / 2;

/** The weather at a moment: its cloud, its rain, whether the rain is snow, and its wind. */
export interface Weather {
  /** 0 clear … 1 heavy overcast */
  cloud: number;
  /** 0 dry … 1 a downpour (or a heavy snowfall, when `snow`) */
  rain: number;
  /** cold enough that it falls as snow */
  snow: boolean;
}

const smooth = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** how often a year runs dry */
export const DROUGHT_ODDS = 0.25;

/**
 * A DROUGHT year: one in four by a hash of (seed, year), never a valley's first. How dry, 0 (an
 * ordinary year) or 0.5 … 1: its wet spells come that much less often (half, at worst) and the grass
 * and the fruit come back slower. Pure, like the weather — a saved world needs nothing more. (Every
 * year was the same year: the valley settled into one balance and stayed there.)
 *
 * @param seed - The world's seed.
 * @param time - The time, in sim seconds.
 * @returns How dry the year is.
 */
export function droughtOf(seed: number, time: number): number {
  const year = Math.floor(time / (DAY_LENGTH * YEAR_DAYS));
  if (year < 1 || unitHash(seed, year, 0xd7) >= DROUGHT_ODDS) return 0;
  return 0.5 + 0.5 * unitHash(seed, year, 0xd8);
}

/**
 * The weather at a moment: a wet or a dry spell each half day, by a hash of the seed, the season's odds and
 * the year's drought. Pure: a saved world needs nothing more.
 *
 * @param seed - The world's seed.
 * @param time - The time, in sim seconds.
 * @returns The weather.
 */
export function weatherAt(seed: number, time: number): Weather {
  const S = spell();
  const k = Math.floor(time / S);
  const f = time / S - k; // 0..1 through the spell
  const odds = seasonal((k + 0.5) * S, [0.38, 0.16, 0.42, 0.4]) * (1 - 0.5 * droughtOf(seed, (k + 0.5) * S));
  const wet = unitHash(seed, k, 0x7e7) < odds;
  const snow = climate(time).cold > 0.62;
  if (!wet) return { cloud: 0, rain: 0, snow };
  const peak = 0.35 + 0.65 * unitHash(seed, k, 0x7e8);
  const cloud = peak * smooth(0, 0.12, f) * (1 - smooth(0.88, 1, f));
  const rain = peak * smooth(0.12, 0.3, f) * (1 - smooth(0.7, 0.88, f));
  return { cloud: Math.min(1, cloud * 1.25), rain, snow };
}

/**
 * A word for the HUD: '' when fair.
 *
 * @param w - The weather.
 * @returns The word.
 */
export function weatherWord(w: Weather): string {
  if (w.rain > 0.08) return w.snow ? (w.rain > 0.6 ? 'heavy snow' : 'snow') : w.rain > 0.6 ? 'downpour' : 'rain';
  if (w.cloud > 0.25) return 'overcast';
  return '';
}
