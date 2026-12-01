/**
 * Ranges — where each species lives, on a map of the whole world (its surface's `mapAt`: a planet's
 * longitude and latitude) cut into cells: its range now, read off its members' places; and, on a planet,
 * its spread, its range taken twice a year and kept with it (`Species.spread`), so the way a species spread
 * over a century can be replayed on the globe. Pure, and it takes nothing from the world's random stream.
 */
import { DAY_LENGTH, type Species, type SpreadSample, type World } from './model';
import type { Place, Surface } from './surface';

/** the map the globe's ranges are drawn on now (cells across, and from pole to pole) */
export const MAP_W = 128;
export const MAP_H = 64;
/**
 * …and the coarser one a species' spread is kept on (a cell some 30 bu across at the equator of a planet
 * of 300)
 */
export const SPREAD_W = 64;
export const SPREAD_H = 32;
/** a spread is taken every this many days (twice a year)… */
export const SPREAD_DAYS = 6;
/**
 * …and holds at most this many samples, thinned to every other one as it fills (its first and its latest
 * kept): a century's spread is a sample every few years
 */
export const SPREAD_MAX = 40;

/**
 * The cell of a W × H map a place falls in (row by row, from the map's v = 0).
 *
 * @param S - The surface.
 * @param p - The place.
 * @param W - The map's width, in cells.
 * @param H - The map's height, in cells.
 * @returns The cell.
 */
export function mapCell(S: Surface, p: Place, W: number, H: number): number {
  const [u, v] = S.mapAt(p);
  const i = Math.min(W - 1, Math.max(0, Math.floor(u * W)));
  const j = Math.min(H - 1, Math.max(0, Math.floor(v * H)));
  return j * W + i;
}

/**
 * Each living species' range now: species id → its members counted by the cell of a W × H map they
 * stand in.
 *
 * @param w - The world.
 * @param W - The map's width, in cells.
 * @param H - The map's height, in cells.
 * @returns The ranges.
 */
export function rangesOf(w: World, W = MAP_W, H = MAP_H): Map<number, Map<number, number>> {
  const out = new Map<number, Map<number, number>>();
  for (const c of w.creatures) {
    if (!c.alive) continue;
    let m = out.get(c.species);
    if (!m) out.set(c.species, (m = new Map()));
    const k = mapCell(w.surface, c, W, H);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return out;
}

const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * At each dawn on a planet: each living species' range, taken into its spread at its first dawn with a
 * range of its own and every SPREAD_DAYS days after (when it has moved since the last sample). A species
 * takes its range (`Species.range`) at the dawn's speciation pass first, so its spread is always kept after
 * it: a save writes the two in that order, and reads them back so.
 *
 * @param w - The world.
 */
export function spreadDaily(w: World): void {
  if (w.surface.kind !== 'planet') return;
  const day = Math.round(w.time / DAY_LENGTH);
  const ranges = rangesOf(w, SPREAD_W, SPREAD_H);
  for (const sp of w.species) {
    const r = ranges.get(sp.id);
    if (!r || !sp.range || sp.extinctAt !== null) continue;
    if (sp.spread && day % SPREAD_DAYS !== 0) continue;
    const cells = [...r.keys()].sort((a, b) => a - b);
    const last = sp.spread?.[sp.spread.length - 1];
    if (last && same(last.cells, cells)) continue;
    if (!sp.spread) sp.spread = [];
    sp.spread.push({ t: w.time, cells });
    if (sp.spread.length > SPREAD_MAX) sp.spread = sp.spread.filter((_, i, a) => i === 0 || i % 2 === 1 || i === a.length - 1);
  }
}

/**
 * Where a species lived at a moment: the last of its spread's samples taken by then (null: none yet, or
 * it was not living then).
 *
 * @param sp - The species.
 * @param t - The moment, in sim seconds.
 * @returns The sample, or null.
 */
export function spreadAt(sp: Species, t: number): SpreadSample | null {
  if (!sp.spread?.length || t < sp.firstSeen || (sp.extinctAt !== null && t > sp.extinctAt)) return null;
  let best: SpreadSample | null = null;
  for (const s of sp.spread) {
    if (s.t > t) break;
    best = s;
  }
  return best;
}

/**
 * The first moment any species' spread was taken (null: none has one): where a replay of the planet's
 * spread can begin.
 *
 * @param w - The world.
 * @returns The moment, in sim seconds, or null.
 */
export function spreadFrom(w: World): number | null {
  let t: number | null = null;
  for (const sp of w.species) if (sp.spread?.length) t = t === null ? sp.spread[0].t : Math.min(t, sp.spread[0].t);
  return t;
}
