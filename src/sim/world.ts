/**
 * The World — a deterministic ecosystem the evolved creatures live, eat, sleep, breed and die in.
 *
 * Every creature is a grown genome with traits read off its anatomy (traits.ts). Each one carries
 * needs — energy (hunger), fatigue (sleep), health, age — and every half-second or so chooses what to
 * do from them and from what it can see:
 *
 *   flee    a predator is in sight                     (overrides everything, wakes a sleeper)
 *   sleep   tired, and it's its night (diurnal) or day (nocturnal)
 *   eat     hungry — graze the meadow, pick fruit, filter algae, scavenge a corpse, or HUNT
 *   breed   well-fed adult with a willing mate of its species nearby (some kinds bud alone)
 *   wander  otherwise — drifting, herd animals keeping close to their own kind
 *
 * Breeding copies the parent's genome — and with some probability MUTATES it with the breeder's own
 * operators. When a lineage drifts far enough in morphospace from its species' founder, it is a new
 * species. So natural selection, drift and speciation happen on screen, on the same bodies you breed.
 *
 * The plants are a grass biomass field over the meadows and woods, algae in the lake, and fruit
 * bushes in the woods; carcasses rot. Determinism: all randomness flows from the world's seeded
 * mulberry32 and the engine's seeded mutate(); a fixed step reproduces a run exactly (Pillar 3).
 */

// (the simulation is split by concern — model, species, population, behaviour, motion, fields — and this
// module steps it; every name the game reads is exported here, as it always was)
export { AIRBORNE, aName, bodyOf, climate, climateOf, COURT_TIME, DAY_LENGTH, dayNumber, dayPhase, dryNow, growthOf, isNight, leverSnow, liveCount, log, MAX_POP, nearby, seasonal, seasonOf, skyNow, SPECIATION_DIST, speciesById, SPLIT_DIST, STEP, YEAR_DAYS, yearNumber, yearPhase } from './model';
export type { Action, Corpse, Creature, DeathCause, DeathTally, Egg, FilmFrame, Forced, HistorySample, LeverEvent, LeverEventKind, Levers, Plant, Season, Species, SpreadSample, TrendSample, World, WorldEvent } from './model';
export { fitOf, lineRoot, TREND_EVERY, TREND_MAX } from './species';
export { boostSpecies, bredFromHere, breedNow, cloneCreature, killCreature, release, takeHome } from './population';
export { preysOn } from './behaviour';
export { footprintGap } from './motion';
import { makeValley } from './valley';
import { makePlanet } from './planetSurface';
import type { PlanetSpec } from './planetGround';
import type { Ground } from './surface';
import type { Biome } from './terrain';
import { droughtOf } from './weather';
import { mix32, mulberry32State } from '../engine/rng';
import { DAY_LENGTH, log, MAX_POP, rebuildBuckets, STEP, YEAR_DAYS, type Creature, type World } from './model';
import { immigrate, sampleTrends, speciateDaily, TREND_EVERY } from './species';
import { hatch } from './population';
import { live } from './behaviour';
import { keepRoom } from './motion';
import { growFields, sampleHistory } from './fields';
import { runLevers } from './levers';
import { judgeScenario } from './scenarios';
import { discoverDaily } from './discoveries';
import { spreadDaily } from './ranges';

// --- construction --------------------------------------------------------------------------------

/**
 * A new valley, from its seed.
 *
 * @param seed - The valley's seed.
 * @param cap - Its population cap.
 * @returns The world.
 */
export function createWorld(seed: number, cap: number = MAX_POP): World {
  return worldOn(seed, cap, makeValley(seed));
}

/**
 * A new planet, from its spec (its seed, size, relief and land): the same life on a ball of ground. Not
 * saved yet, and stepped on the page (the planet's later steps bring both).
 *
 * @param spec - The planet's spec.
 * @param cap - Its population cap.
 * @returns The world.
 */
export function createPlanet(spec: PlanetSpec, cap: number = MAX_POP): World {
  return worldOn(spec.seed, cap, makePlanet(spec, cap));
}

/**
 * where fruit bushes grow: the share of the throws landing on each ground that take (every one in a wood
 * or a jungle, a quarter on a meadow, fewer in the boreal forest, the marshes and the savanna; and the
 * valley's woods and meadows as they always were)
 */
const BUSH_TAKES: Partial<Record<Biome, number>> = { wood: 1, jungle: 1, meadow: 0.25, taiga: 0.3, marsh: 0.15, savanna: 0.12 };

function worldOn(seed: number, cap: number, ground: Ground): World {
  const { terrain, surface, gridN, bushes, food } = ground;
  const rng = mulberry32State(mix32(seed, 0x3c0105));
  const cells = surface.cells;
  const grass = new Float32Array(cells);
  const grassCap = new Float32Array(cells);
  const algae = new Float32Array(cells);
  const algaeCap = new Float32Array(cells);
  // (each cell by what grows at its middle, in the fields' own order: the valley's by its ground, a planet's
  // by its climate too)
  for (let k = 0; k < cells; k++) {
    const at = surface.cellCenter(k);
    if (food) {
      const f = food(at);
      grassCap[k] = f.grass;
      algaeCap[k] = f.algae;
    } else {
      const b = surface.biome(at);
      grassCap[k] = b === 'meadow' ? 0.6 : b === 'wood' ? 0.32 : b === 'sand' ? 0.05 : 0;
      algaeCap[k] = b === 'shallow' ? 1.25 : b === 'deep' ? 0.8 : 0;
    }
    grass[k] = grassCap[k] * (0.6 + 0.4 * rng());
    algae[k] = algaeCap[k] * (0.6 + 0.4 * rng());
  }
  const world: World = {
    seed,
    rng,
    time: DAY_LENGTH * 0.08, // start just after dawn
    terrain,
    surface,
    gridN,
    grass,
    grassCap,
    algae,
    algaeCap,
    plants: [],
    creatures: [],
    corpses: [],
    eggs: [],
    species: [],
    nextId: 1,
    events: [],
    homes: [],
    god: { on: false, mutation: 1, immigration: true, forced: null },
    cap,
    adopted: [],
    levers: { warmth: 0, rain: 1, events: [] },
    scenario: null,
    history: [],
    historyTimer: 0,
    fieldTimer: 0,
    stepCount: 0,
    tally: { births: 0, kills: 0, starvation: 0, oldAge: 0, mutations: 0, speciations: 0, stillborn: 0 },
    buckets: new Map(),
  };
  // fruit bushes: dense in the woods, scattered across the meadows
  let tries = 0;
  while (world.plants.length < bushes.most && tries++ < bushes.tries) {
    const p = bushes.place(rng);
    const takes = BUSH_TAKES[surface.biome(p)] ?? 0;
    if (takes <= 0 || (takes < 1 && !(rng() < takes))) continue;
    const max = 3 + Math.floor(rng() * 5);
    world.plants.push({ id: world.nextId++, ...p, fruit: max * rng(), max, size: 0.8 + rng() * 0.9 });
  }
  return world;
}

// --- the step ------------------------------------------------------------------------------------

/**
 * A step coarser than the world's own (a fast pass of time: fastForward.ts FAST_STEP) still steps the animals in
 * close quarters at the world's own, as many times over: a hunter on the hunt, the one it is after, and whatever
 * is fleeing. Reckoned coarsely, a chase goes wrong both ways: a brief touch at the throat counts as a whole
 * coarse step's biting, and a lunge carries the hunter past. A hungry cat among rodents made its first kill a
 * third later by the median of thirty valleys (21.2 s against 16.1); with the chase stepped finely, 16.6 s. It
 * costs a fast pass about a twentieth of its speed. `CLOSE.fine` false steps them coarsely with the rest (to
 * measure what it changes).
 */
export const CLOSE = { fine: true };

/**
 * Steps the world on by `dt`: each dawn's passes (speciation, immigration, ranges, the scenario,
 * discoveries), then the weather, the fields, the levers and every creature's life.
 *
 * @param w - The world.
 * @param dt - The step, in seconds.
 */
export function stepWorld(w: World, dt = STEP): void {
  const day = Math.floor(w.time / DAY_LENGTH);
  w.time += dt;
  w.stepCount++;
  if (Math.floor(w.time / DAY_LENGTH) !== day) {
    speciateDaily(w);
    immigrate(w);
    // (on a planet: where each species lives, kept twice a year)
    spreadDaily(w);
    judgeScenario(w);
    // a dry year is told at its first dawn
    const d = day + 1;
    if (d % YEAR_DAYS === 0 && droughtOf(w.seed, w.time) > 0) log(w, 'climate', droughtOf(w.seed, w.time) > 0.8 ? 'a hard drought: the rains have failed' : 'a dry year: the rains are failing');
    // the firsts the world has reached since yesterday
    discoverDaily(w);
  }
  // the species' trends, every quarter day (before the step: a new species' first sample is its founders)
  if (Math.floor(w.time / TREND_EVERY) !== Math.floor((w.time - dt) / TREND_EVERY)) sampleTrends(w);
  runLevers(w, dt);
  rebuildBuckets(w);
  // (at the world's own step, every one alike; at a coarser one, the close quarters finely, after the rest)
  const fine = CLOSE.fine && dt > STEP * 1.5 ? Math.round(dt / STEP) : 1;
  const close = fine > 1 ? closeQuarters(w) : null;
  for (const c of w.creatures) if (c.alive && !close?.has(c)) live(w, c, dt);
  if (close) for (let i = 0; i < fine; i++) for (const c of close) if (c.alive) live(w, c, dt / fine);
  keepRoom(w, dt);
  // the dead are kept one step for the viewer's fade, then culled
  w.creatures = w.creatures.filter((c) => c.alive);
  // eggs hatch
  if (w.eggs.length) hatch(w);
  // carcasses rot
  for (const k of w.corpses) k.rot -= dt;
  w.corpses = w.corpses.filter((k) => k.rot > 0 && k.meat > 0.5);
  // plants grow (the fields are slow — update them once a second)
  w.fieldTimer += dt;
  if (w.fieldTimer >= 1) {
    growFields(w, w.fieldTimer);
    w.fieldTimer = 0;
  }
  // a population sample every 5 s
  w.historyTimer += dt;
  if (w.historyTimer >= 5) {
    w.historyTimer = 0;
    sampleHistory(w);
  }
}

/**
 * The animals in close quarters: each hunter on the hunt, the one it is after, and each one fleeing.
 *
 * @param w - The world.
 * @returns The animals.
 */
function closeQuarters(w: World): Set<Creature> {
  const hunted = new Set<number>();
  for (const c of w.creatures) if (c.alive && c.action === 'hunt') hunted.add(c.target);
  const out = new Set<Creature>();
  for (const c of w.creatures) if (c.alive && (c.action === 'hunt' || c.action === 'flee' || hunted.has(c.id))) out.add(c);
  return out;
}

/**
 * A cheap deterministic fingerprint of the world state (for replay tests).
 *
 * @param w - The world.
 * @returns The fingerprint.
 */
export function worldHash(w: World): number {
  let h = mix32(w.stepCount, w.creatures.length, w.corpses.length, w.species.length, w.eggs.length);
  for (const c of w.creatures) h = mix32(h, c.id, ...w.surface.key(c), Math.round(c.energy * 10));
  return h >>> 0;
}
