/**
 * Fast-forward: run a world on for a stretch of sim time as fast as the machine allows (the World
 * view does it in a worker — see src/world/ffWorker.ts — shipping the world over as a save), then
 * fold the result back into the live world object and say what happened while you were away.
 */
import { stepWorld, STEP, type World } from './world';
import { applySea } from './levers';
import { discoveryById } from './discoveries';
import { momentsSince, type Moment } from './moments';

/**
 * A fast pass's step: four times the world's own. A pass of a year or more is offered at it, labelled as less
 * exact (the pass card says beforehand what it trades). Everything the world does is reckoned per second of its
 * time, so at the coarser step it eats, tires, ages, breeds, grows and moves its sea at the same rates; a body's
 * speed eases as the world's own steps would ease it (motion.ts `eased`); and the animals in close quarters, a
 * hunt's two and anything fleeing, are still stepped at the world's own (world.ts CLOSE). What it loses is the
 * rest of close quarters: a crowd keeps its room four times as coarsely.
 *
 * Measured (scripts/fast-report.ts), each against the same worlds at full detail:
 * - **Five valley years, four seeds:** as many alive (+3%) and born (−1%), and as many lines died out. Hunters
 *   killed 7% fewer, a quarter fewer starved, 6% more died of old age, and the deepest line was a tenth
 *   shallower.
 * - **Two years on four Earthlike planets with room for 600:** births +2%, kills −5%, alive +8%, a quarter
 *   fewer starved, 7% more died of old age, the lines 7% shallower.
 * - **At eight times the step,** hunting fell apart (about 40% fewer kills), so it stops at four.
 *
 * A fast pass is as deterministic as any: the same world passed the same span fast comes out the same.
 */
export const FAST_STEP = STEP * 4;
/**
 * how much quicker a fast pass runs, measured (a valley 2.2–2.9× in the browser's worker, a crowded planet
 * 2.5–3× headless): for the estimate before one has been run
 */
export const FAST_GAIN = 2.5;

/**
 * Step `w` on by `seconds` of sim time, in steps of `dt` (FAST_STEP for a fast pass). `onProgress(fraction)`
 * is called every `every` steps; `stop()` returning true ends the run early (the world is left at a clean
 * step boundary).
 *
 * @param w - The world.
 * @param seconds - How long, in sim seconds.
 * @param onProgress - Called with the fraction done.
 * @param stop - Ends the run early when it returns true.
 * @param every - How many steps between progress calls.
 * @param dt - The step, in seconds.
 */
export function runFor(w: World, seconds: number, onProgress?: (f: number) => void, stop?: () => boolean, every = 2000, dt = STEP): void {
  const n = Math.max(0, Math.round(seconds / dt));
  for (let i = 0; i < n; i++) {
    stepWorld(w, dt);
    if (i % every === every - 1) {
      onProgress?.((i + 1) / n);
      if (stop?.()) return;
    }
  }
  onProgress?.(1);
}

/**
 * Move `from`'s dynamic state into `into` (same seed — same terrain), keeping `into`'s identity so
 * a view holding it (and its landscape) carries on without rebuilding.
 *
 * @param into - The world to keep.
 * @param from - The world whose state it takes.
 */
export function adoptWorld(into: World, from: World): void {
  if (into.seed !== from.seed) throw new Error('adoptWorld: worlds with different seeds');
  into.time = from.time;
  into.stepCount = from.stepCount;
  into.nextId = from.nextId;
  into.rng.state.a = from.rng.state.a;
  into.historyTimer = from.historyTimer;
  into.fieldTimer = from.fieldTimer;
  into.grass.set(from.grass);
  into.algae.set(from.algae);
  into.plants = from.plants;
  into.species = from.species;
  into.creatures = from.creatures;
  into.corpses = from.corpses;
  into.eggs = from.eggs;
  into.events = from.events;
  into.history = from.history;
  into.tally = from.tally;
  // (and what the run moved besides the living: the levers' events run their course, a scenario is won or
  // lost, a forced sky passes, a planet's sea moves — with its ground following it)
  into.homes = from.homes;
  into.god = from.god;
  into.cap = from.cap;
  into.adopted = from.adopted;
  into.levers = from.levers;
  into.scenario = from.scenario;
  if (from.found) into.found = from.found;
  else delete into.found;
  applySea(into, false);
  into.buckets = new Map();
}

/**
 * What happened over a pass of time: births and deaths by cause, species that arose and died out, and the
 * rest the chronicle card shows.
 */
export interface Chronicle {
  seconds: number;
  born: number;
  died: number;
  killed: number;
  starved: number;
  aged: number;
  /** names of species that arose */
  arose: string[];
  /** …and their ids (for portraits of their founders) */
  aroseIds: number[];
  /** names of species that died out (not those whose line became another: see `became`) */
  lost: string[];
  /** lines that took a new name: "ursid α → ursid β" */
  became: string[];
  /** young never born: bodies too far gone to live */
  stillborn: number;
  population: [number, number];
  /** the discoveries the world made meanwhile (their titles) */
  found: string[];
  /** the turns its story took meanwhile, in order (moments.ts): what the chronicle ends on */
  moments: Moment[];
  /** passed at the fast step (FAST_STEP) */
  fast?: boolean;
}

/**
 * What changed between two snapshots of a world's tallies and species list.
 *
 * @param after - The later snapshot.
 * @returns The chronicle.
 */
export function chronicle(before: { time: number; tally: World['tally']; species: { id: number; name: string; extinctAt: number | null }[]; pop: number }, after: World): Chronicle {
  const known = new Set(before.species.map((s) => s.id));
  const extinctBefore = new Set(before.species.filter((s) => s.extinctAt !== null).map((s) => s.id));
  const t0 = before.tally, t1 = after.tally;
  const deaths = (t: World['tally']) => t.kills + t.starvation + t.oldAge;
  return {
    seconds: after.time - before.time,
    born: t1.births - t0.births,
    died: deaths(t1) - deaths(t0),
    killed: t1.kills - t0.kills,
    starved: t1.starvation - t0.starvation,
    aged: t1.oldAge - t0.oldAge,
    arose: after.species.filter((s) => !known.has(s.id)).map((s) => s.name),
    aroseIds: after.species.filter((s) => !known.has(s.id)).map((s) => s.id),
    lost: after.species.filter((s) => s.extinctAt !== null && s.evolvedInto === null && !extinctBefore.has(s.id)).map((s) => s.name),
    became: after.species
      .filter((s) => s.evolvedInto !== null && !extinctBefore.has(s.id))
      .map((s) => `${s.name} → ${after.species.find((x) => x.id === s.evolvedInto)?.name ?? '?'}`),
    stillborn: (t1.stillborn ?? 0) - (t0.stillborn ?? 0),
    population: [before.pop, after.creatures.length],
    found: (after.found?.list ?? []).filter((f) => f.t > before.time).map((f) => discoveryById(f.id)?.title ?? f.id),
    moments: momentsSince(before, after),
  };
}

/**
 * A snapshot `chronicle` can compare against later.
 *
 * @param w - The world.
 * @returns The snapshot.
 */
export function snapshotForChronicle(w: World): Parameters<typeof chronicle>[0] {
  return {
    time: w.time,
    tally: { ...w.tally },
    species: w.species.map((s) => ({ id: s.id, name: s.name, extinctAt: s.extinctAt })),
    pop: w.creatures.length,
  };
}
