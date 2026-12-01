/**
 * Moments — the turns in a world's story worth stopping for: a species splitting in two, a line taking a new
 * name, a discovery, and the last of a line dying out. They are read off the world's own record (its species
 * and what it has found), not its journal, which keeps only its last lines: between a mark taken earlier
 * (`snapshotForChronicle`'s, fastForward.ts) and the world as it is now. The World screen marks its world as
 * it watches and stops for each moment as it comes; a pass of time is marked before it runs, and its
 * chronicle ends on the moments it held.
 *
 * Each comes with the bodies to show it by, the ancestor's first: the frames of its line's film (each
 * species' typical body as it changed: species.ts), from the ancestor's body to the descendant's.
 * Pure: it reads the world and changes nothing.
 */
import { speciesById, type FilmFrame, type Species, type World } from './model';
import { discoveryById } from './discoveries';

/** A kind of moment: a split, a new name, a discovery, or the end of a line. */
export type MomentKind = 'split' | 'renamed' | 'discovery' | 'lost';

/**
 * A moment worth showing the player: what happened, to which species, when, and the bodies it is shown by.
 */
export interface Moment {
  /** the same moment's key whenever it is read: its kind, its species and when */
  key: string;
  kind: MomentKind;
  /** when it happened (sim time) */
  t: number;
  /** the species it is of: the new one, the one that made the discovery, the last of the line */
  species: number;
  title: string;
  text: string;
  /** the bodies to show it by, the ancestor's first (none, for a discovery no species made) */
  frames: FilmFrame[];
}

/** What a mark holds of the world: when it was taken, and the species it held then (and which were gone). */
export interface Mark {
  time: number;
  species: { id: number; extinctAt: number | null }[];
}

/** the most frames a moment is shown by */
export const MOMENT_FRAMES = 6;

/**
 * `n` of a list, evenly spaced, its first and last kept.
 *
 * @param list - The list.
 * @param n - How many to keep.
 * @returns The kept items.
 */
export function thinned<T>(list: readonly T[], n: number): T[] {
  if (list.length <= n) return [...list];
  if (n <= 1) return [list[list.length - 1]];
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(list[Math.round((i * (list.length - 1)) / (n - 1))]);
  return out;
}

/**
 * a species' founding body, as a frame of its film
 *
 * @param sp - The species.
 * @returns The frame.
 */
function founding(sp: Species): FilmFrame {
  return { t: sp.firstSeen, gen: sp.film[0]?.gen ?? 0, genome: sp.founder };
}

/**
 * a species' film, or its founding body where it has none yet
 *
 * @param sp - The species.
 * @returns The frames.
 */
const filmOf = (sp: Species): FilmFrame[] => (sp.film.length ? sp.film : [founding(sp)]);

/**
 * The line from its first founder down to `sp` (root first).
 *
 * @param w - The world.
 * @param sp - The species.
 * @returns The line, root first.
 */
function lineTo(w: World, sp: Species): Species[] {
  const chain: Species[] = [sp];
  for (let s = sp; s.parent !== null && chain.length < 64; ) {
    const p = speciesById(w, s.parent);
    if (!p) break;
    chain.unshift(p);
    s = p;
  }
  return chain;
}

/**
 * The film of the line down to `sp`: each species' own frames, taken while it was itself (before the next
 * in the line branched off it or took its name), and `sp`'s to its latest.
 *
 * @param w - The world.
 * @param sp - The species.
 * @returns The frames.
 */
export function lineFilm(w: World, sp: Species): FilmFrame[] {
  const chain = lineTo(w, sp);
  const out: FilmFrame[] = [];
  chain.forEach((s, i) => {
    const next = chain[i + 1];
    for (const f of filmOf(s)) if (!next || f.t < next.firstSeen) out.push(f);
  });
  return out;
}

/**
 * The bodies a moment is shown by.
 *
 * @param w - The world.
 * @param kind - The moment's kind.
 * @param sp - Its species.
 * @returns The frames.
 */
function framesFor(w: World, kind: MomentKind, sp: Species): FilmFrame[] {
  if (kind === 'lost') return thinned(filmOf(sp), MOMENT_FRAMES - 2);
  if (kind === 'discovery') return thinned(lineFilm(w, sp), MOMENT_FRAMES);
  // a split or a new name: the ancestor's body as it changed, then the descendant's at its founding
  const p = sp.parent !== null ? speciesById(w, sp.parent) : undefined;
  const before = p ? filmOf(p).filter((f) => f.t <= sp.firstSeen) : [];
  return [...thinned(before, MOMENT_FRAMES - 1), founding(sp)];
}

/**
 * Has `sp`, or any species descended from it, a living member?
 *
 * @param w - The world.
 * @param sp - The species.
 * @returns True when it has.
 */
function lineLives(w: World, sp: Species): boolean {
  const line = new Set<number>([sp.id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of w.species) {
      if (s.parent !== null && line.has(s.parent) && !line.has(s.id)) {
        line.add(s.id);
        grew = true;
      }
    }
  }
  return w.species.some((s) => line.has(s.id) && s.alive > 0);
}

const ORDER: Record<MomentKind, number> = { renamed: 0, split: 1, discovery: 2, lost: 3 };

/**
 * The moments since a mark, in the order they happened:
 *   - a split: a species founded since, branched off another by the world's own evolution (not a line bred
 *     in the breeder and released);
 *   - a new name: …founded since as what its whole line became;
 *   - a discovery made since;
 *   - the last of a line: a species that has died out since (not taken a new name), none of whose
 *     descendants lives — one that arose here, or any in a world closed to the stocks that wander in.
 *
 * @param mark - The mark.
 * @param w - The world.
 * @returns The moments.
 */
export function momentsSince(mark: Mark, w: World): Moment[] {
  const known = new Map(mark.species.map((s) => [s.id, s]));
  const out: Moment[] = [];
  const add = (kind: MomentKind, t: number, sp: Species | undefined, title: string, text: string, key: string) =>
    out.push({ key, kind, t, species: sp?.id ?? -1, title, text, frames: sp ? framesFor(w, kind, sp) : [] });
  for (const sp of w.species) {
    if (known.has(sp.id) || sp.parent === null || sp.bred) continue;
    const p = speciesById(w, sp.parent);
    if (!p) continue;
    // (one key for either: a stock that took a new name, died out, wandered back in and changed again names
    // its later form as what it became, and the first reads as a branch then)
    if (p.evolvedInto === sp.id) add('renamed', sp.firstSeen, sp, 'A line changed', `${p.name} has become ${sp.name}`, `new:${sp.id}`);
    else add('split', sp.firstSeen, sp, 'A new species', `${sp.name} branched off ${p.name}`, `new:${sp.id}`);
  }
  for (const f of w.found?.list ?? []) {
    if (f.t <= mark.time) continue;
    const sp = f.species !== undefined ? speciesById(w, f.species) : undefined;
    add('discovery', f.t, sp, discoveryById(f.id)?.title ?? 'A discovery', f.text, `discovery:${f.id}:${f.t}`);
  }
  for (const sp of w.species) {
    if (sp.extinctAt === null || sp.evolvedInto !== null || sp.extinctAt <= mark.time || lineLives(w, sp)) continue;
    // (a founding stock lost from an open world wanders back in from the wider country: species.ts's
    // immigrate. Only a line that arose here, or one in a world closed to them, ends when it dies out)
    if (sp.parent === null && w.god.immigration) continue;
    add('lost', sp.extinctAt, sp, 'The end of a line', `the last ${sp.name} has died, and its line with it`, `lost:${sp.id}:${sp.extinctAt}`);
  }
  return out.sort((a, b) => a.t - b.t || ORDER[a.kind] - ORDER[b.kind]);
}

/** the most moments a chronicle replays */
export const REPLAY_MOST = 8;

/**
 * The moments a pass's chronicle replays, in order: every discovery (up to the most), and the others spread
 * evenly over the pass, its first and its last kept — so a replay ends where the pass ended.
 *
 * @param ms - The pass's moments.
 * @param most - The most to replay.
 * @returns The moments to replay.
 */
export function replayOf(ms: readonly Moment[], most = REPLAY_MOST): Moment[] {
  if (ms.length <= most) return [...ms];
  const found = ms.filter((m) => m.kind === 'discovery').slice(0, most);
  const rest = thinned(ms.filter((m) => m.kind !== 'discovery'), most - found.length);
  return [...found, ...rest].sort((a, b) => a.t - b.t || ORDER[a.kind] - ORDER[b.kind]);
}
