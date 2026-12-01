/**
 * Who of the bodies near enough to be drawn whole is drawn whole now: the valley's cast and the planet's.
 *
 * A body coming near is a marker until it is ready (skinQueue.ts bodyReady): its rig's template made, its
 * wings built, and a skin to wear. The World's build queue makes it ready meanwhile, nearest first, a few
 * milliseconds a frame. Let in the moment it came near, a body built all of that in its first render, and a
 * camera coming down to the ground among fifty of them held the page for a second (on the laptop's best
 * graphics card: three frames of 965, 544 and 74 ms).
 */
import type { Phenotype } from '../engine/grow';
import { bodyReady, prepareBodies } from './skinQueue';

/**
 * the most let in a frame (each first render still costs a little, about 15 ms on the laptop: its features,
 * its
 * rig; at six a frame a camera coming back down to sixteen ready bodies drew a 103 ms frame)
 */
export const ADMIT_MOST = 3;

/** a body near enough to be drawn whole, and the body it wears */
export interface Near {
  id: number;
  p: Phenotype;
}

/**
 * The bodies drawn whole now, from those near enough (`near`, nearest first): each drawn whole already stays,
 * the one `selected` comes in at once, and the others as they are ready, at most ADMIT_MOST a call. Those not
 * yet ready are queued to be made ready. Returns `shown` itself when nothing changed.
 *
 * @param near - Those near enough, nearest first.
 * @param shown - Those drawn whole now.
 * @param selected - The selected creature's id, or null.
 * @returns The bodies to draw whole.
 */
export function admit(near: readonly Near[], shown: ReadonlySet<number>, selected: number | null): ReadonlySet<number> {
  const next = new Set<number>();
  const waiting = new Set<Phenotype>();
  let admitted = 0;
  for (const { id, p } of near) {
    if (shown.has(id) || id === selected) next.add(id);
    else if (admitted < ADMIT_MOST && bodyReady(p)) {
      next.add(id);
      admitted++;
    } else waiting.add(p);
  }
  prepareBodies('near', [...waiting]);
  if (next.size === shown.size && [...next].every((id) => shown.has(id))) return shown;
  return next;
}
