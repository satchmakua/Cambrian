/**
 * The World's skin orders: which skins are waiting to be built, and for whom.
 *
 * The queue half of the "skins" notes in Actors.tsx, kept free of React so it can be run (and tested)
 * on its own: actors ask for a skin and go on wearing what they have; `buildSkins` builds what was
 * asked for, a few milliseconds' worth each frame.
 */
import type { Phenotype } from '../engine/grow';
import { prebuildSkin, prebuildWing, skinKey, wingsBuilt } from '../viewer/CreatureMesh';
import { hasGeometry, keepUnused } from '../viewer/geometryCache';
import { hasRigTemplate, rigTemplate } from '../viewer/rig';

/** A fineness of the world's skin: far, low or high. */
export type Skin = 'far' | 'low' | 'high';

/** the geometry cache's key for each fineness of the World's (uncarved, hybrid) skin */
export const SKIN_KEY: Record<Skin, string> = {
  far: skinKey(true, 'far', false),
  low: skinKey(true, 'low', false),
  high: skinKey(true, 'high', false),
};

const QUEUES: Record<Skin, Phenotype[]> = { far: [], low: [], high: [] };
const WAITING: Record<Skin, Map<Phenotype, Set<() => void>>> = { far: new Map(), low: new Map(), high: new Map() };

/**
 * Ask for a body's skin at a fineness: `onReady` is called once it is built (at once, if it already
 * is). Returns a function that withdraws the request — a skin nobody waits for is never built.
 *
 * @param p - The grown body.
 * @param q - The fineness.
 * @param onReady - Called once it is built.
 * @returns A function that withdraws the request.
 */
export function requestSkin(p: Phenotype, q: Skin, onReady: () => void): () => void {
  if (hasGeometry(p, SKIN_KEY[q])) {
    onReady();
    return () => {};
  }
  let set = WAITING[q].get(p);
  if (!set) {
    WAITING[q].set(p, (set = new Set()));
    QUEUES[q].push(p);
  }
  set.add(onReady);
  return () => set!.delete(onReady);
}

/**
 * Build the next queued skin of a fineness, if anyone still wants it. Returns whether one was built.
 *
 * @param q - The fineness.
 * @returns True when one was built.
 */
export function buildNext(q: Skin): boolean {
  while (QUEUES[q].length) {
    const p = QUEUES[q].shift()!;
    const ls = WAITING[q].get(p);
    WAITING[q].delete(p);
    if (!ls || ls.size === 0) continue; // nobody waiting any more
    prebuildSkin(p, 'hybrid', q, false, true);
    for (const f of ls) f();
    return true;
  }
  return false;
}

// --- bodies made ready before they are drawn whole ---------------------------------------------------

/** how long a skin made ahead of its body's first render is kept for it */
const AHEAD_KEEP_MS = 10_000;
/** a frame's budget for building while bodies near the camera wait to be let in (ms) */
const WAITING_MS = 10;

/**
 * Is a body ready to be drawn whole with nothing heavy built in its first render: its rig's template made,
 * its wings built, and a skin of some fineness to wear? (See admit.ts.)
 *
 * @param p - The grown body.
 * @returns True when it is.
 */
export function bodyReady(p: Phenotype): boolean {
  return hasRigTemplate(p) && wingsBuilt(p) && bestBuilt(p, 'far') !== null;
}

const AHEAD: Record<'near' | 'next', Phenotype[]> = { near: [], next: [] };

/**
 * The bodies to make ready, nearest first: `near`, those the camera has come up to (markers until they are
 * ready), and `next`, those it is on its way to. Each call replaces that list.
 *
 * @param which - Which list.
 * @param ps - The bodies, nearest first.
 */
export function prepareBodies(which: 'near' | 'next', ps: Phenotype[]): void {
  AHEAD[which] = ps;
}

/**
 * One step toward making the first body not yet ready ready: its rig's template, some of one of its wings
 * (laid to the flank a few dozen vertices at a time, until `over()`), or its distant skin. Returns whether a
 * step was taken.
 *
 * @param over - Returns true when the time is up.
 * @returns True when a step was taken.
 */
export function prepareNext(over: () => boolean = () => true): boolean {
  for (const list of [AHEAD.near, AHEAD.next]) {
    while (list.length) {
      const p = list[0];
      if (!hasRigTemplate(p)) {
        rigTemplate(p);
        return true;
      }
      if (prebuildWing(p, over)) return true;
      if (bestBuilt(p, 'far') === null) {
        prebuildSkin(p, 'hybrid', 'far', false, true);
        keepUnused(p, SKIN_KEY.far, AHEAD_KEEP_MS);
        return true;
      }
      list.shift(); // (ready)
    }
  }
  return false;
}

/**
 * One frame's builds: a time budget (always at least one build), so a burst of new genomes drains
 * quickly on a fast machine without ever stalling a frame for long on a slow one. Bodies waiting to be let
 * in go first (see prepareNext); then the distant skins: the cheapest, and they get a newcomer out of its
 * capsule kit. Then, on a frame with nothing else to build, at most one fine skin (3–4x a plain one's cost).
 *
 * @param budgetMs - The frame's budget, in ms.
 * @param clock - The clock, in ms.
 */
export function buildSkins(budgetMs = 6, clock: () => number = () => performance.now()): void {
  const t0 = clock();
  let built = false;
  // (more of the frame while bodies near the camera wait as markers: on a laptop's built-in graphics, at 30
  // frames a second, ten bodies came in over eight seconds at the plain budget)
  const budget = AHEAD.near.length ? Math.max(budgetMs, WAITING_MS) : budgetMs;
  const over = () => clock() - t0 >= budget;
  while (!over() && (prepareNext(over) || buildNext('far') || buildNext('low'))) built = true;
  if (!built) buildNext('high');
}

/**
 * The fineness nearest the wanted one that is already built (null: none — the capsule kit).
 *
 * @param p - The grown body.
 * @param want - The fineness wanted.
 * @returns The fineness, or null.
 */
export function bestBuilt(p: Phenotype, want: Skin): Skin | null {
  if (hasGeometry(p, SKIN_KEY[want])) return want;
  const others = want === 'far' ? (['low', 'high'] as const) : want === 'low' ? (['far', 'high'] as const) : (['low', 'far'] as const);
  return others.find((q) => hasGeometry(p, SKIN_KEY[q])) ?? null;
}

/**
 * The skin a body's distance calls for when nothing asks for the fine one.
 *
 * @param distant - Whether the body is far off.
 * @returns The skin.
 */
export const plainSkin = (distant: boolean): Skin => (distant ? 'far' : 'low');

/** A standing order for a body that is not being worn yet (a youngster's adult shape): see `skinOrder`. */
export interface SkinOrder {
  /** say (again) which fineness is wanted now */
  ask(q: Skin): void;
  /** withdraw it: nothing is built for it, and `onReady` is never called */
  cancel(): void;
}

/**
 * An order for a body's first skin that follows what is wanted. `onReady` is called once, as soon as
 * the body has ANY skin built (it can then be mounted without building in a render, and orders the
 * one it wants like every other body). Asking at another fineness withdraws the earlier request:
 * the order was once pinned to the fineness wanted when it was made, and a fine skin asked for while
 * the camera sat on a youngster was still built — a tenth of a second in one frame — after the camera
 * had left, for an animal that then wore thirty thousand triangles a field away.
 *
 * @param p - The grown body.
 * @param onReady - Called once it has a skin.
 * @returns The order.
 */
export function skinOrder(p: Phenotype, onReady: () => void): SkinOrder {
  let at: Skin | null = null;
  let withdraw: (() => void) | null = null;
  let done = false;
  const ready = () => {
    if (done) return;
    done = true;
    withdraw?.();
    withdraw = null;
    onReady();
  };
  return {
    ask(q) {
      if (done) return;
      if (bestBuilt(p, q)) return ready();
      if (q === at) return;
      withdraw?.();
      at = q;
      withdraw = requestSkin(p, q, ready);
    },
    cancel() {
      withdraw?.();
      withdraw = null;
      at = null;
      done = true;
    },
  };
}
