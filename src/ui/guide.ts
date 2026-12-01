/**
 * The guided first game (G5): a new player's first ten minutes, walked through in order. Breed three
 * generations; take the creature to the valley and let it in; watch it meet a hunter; pass a year; read
 * what the year did. A step that waits on chance (the hunter) can be moved past, and the guide can be left
 * at any step. Once it is finished or left it is not offered again (the profile's `guide`, kept across
 * games) unless it is asked for in the settings.
 *
 * Here: the steps and what moves each on, as pure functions of what the game shows (the tests walk them),
 * what the guide looks for in the world, and the run in progress. The run is kept in the browser beside the
 * session, so a page reloaded mid-guide picks it up where it was. GuideCard.tsx is the card that shows it.
 */
import { create } from 'zustand';
import type { Genome } from '../engine/genome';
import { encodeGenome } from '../engine/share';
import { DAY_LENGTH, YEAR_DAYS, type World } from '../sim/model';

/** A step of the guided first game. */
export type GuideStep = 'breed' | 'world' | 'release' | 'hunter' | 'pass' | 'chronicle' | 'end';
export const GUIDE_STEPS: readonly GuideStep[] = ['breed', 'world', 'release', 'hunter', 'pass', 'chronicle', 'end'];

/** how many generations are bred before the creature goes to the valley */
export const GUIDE_GENERATIONS = 3;
/** a pass of time this long (sim s) or longer is the year the guide asks for (a pass stopped short is not) */
export const GUIDE_YEAR = DAY_LENGTH * YEAR_DAYS;
/** how long (sim s) the guide looks for a hunter before it offers to go on without one */
export const HUNT_PATIENCE = 3 * DAY_LENGTH;
/** how fast time runs while the guide looks for a hunter */
export const LOOK_SPEED = 16;
/** how long a hunt is watched (sim s) before the guide offers to go on, if it has not ended */
export const WATCH_LONG = 40;
/** how long (sim s) a hunt must have stopped for it to be over (a hunter's choice flickers as it thinks) */
const OVER_AFTER = 2;
/** a hunter that lets its prey be within this long (sim s) was never on the hunt: the guide looks on */
const QUICK = 5;

/** A guided game under way. */
export interface GuideRun {
  step: GuideStep;
  /** the generation the breeding began at */
  gen0: number;
  /** the game it guides, by its world's seed (in another game it waits, unseen) */
  seed: number;
  /** the species the player's creature was let into the valley as (null: not yet) */
  line: number | null;
}

/** What the game shows now, as far as the steps go. */
export interface GuideSeen {
  view: 'menu' | 'breed' | 'studio' | 'world';
  /** the generation of the creature being bred */
  generation: number;
  /** the species the bred creature was let in as, if it has been (lineOf) */
  line: number | null;
  /** the chronicle of a pass of time, while it is up: how long the pass was (sim s); null: none up */
  chronicle: number | null;
}

/**
 * A new guided game, at its first step.
 *
 * @param seed - The world's seed.
 * @param gen0 - The lineage's generation at the start.
 * @returns The run.
 */
export function beginRun(seed: number, gen0 = 0): GuideRun {
  return { step: 'breed', gen0, seed: seed >>> 0, line: null };
}

/**
 * The run moved on by what the game shows: as many steps as are already done (the same run, if none).
 *
 * @param run - The run.
 * @param seen - What the game shows.
 * @returns The run, moved on.
 */
export function advance(run: GuideRun, seen: GuideSeen): GuideRun {
  for (let i = 0; i < GUIDE_STEPS.length; i++) {
    const next = stepOn(run, seen);
    if (next === run) return run;
    run = next;
  }
  return run;
}

function stepOn(run: GuideRun, seen: GuideSeen): GuideRun {
  switch (run.step) {
    case 'breed':
      return seen.generation - run.gen0 >= GUIDE_GENERATIONS ? { ...run, step: 'world' } : run;
    case 'world':
      return seen.view === 'world' ? { ...run, step: 'release' } : run;
    case 'release':
      return seen.line !== null ? { ...run, step: 'hunter', line: seen.line } : run;
    case 'pass':
      return seen.chronicle !== null && seen.chronicle >= GUIDE_YEAR * 0.99 ? { ...run, step: 'chronicle' } : run;
    case 'chronicle':
      // (read, and put away)
      return seen.chronicle === null ? { ...run, step: 'end' } : run;
    default:
      // (the hunter is moved past by the card, once one is seen, or by the player; the end, by the player)
      return run;
  }
}

/**
 * The next step, asked for (the hunter seen, the chronicle read).
 *
 * @param run - The run.
 * @returns The run, at its next step.
 */
export function moveOn(run: GuideRun): GuideRun {
  const i = GUIDE_STEPS.indexOf(run.step);
  return i < 0 || i >= GUIDE_STEPS.length - 1 ? run : { ...run, step: GUIDE_STEPS[i + 1] };
}

/**
 * Whether the run keeps the valley from letting the bred creature in by itself on its first visit (the
 * release is a step of the guide's: the player makes it).
 *
 * @param run - The run, or null.
 * @param seed - The world's seed.
 * @returns True when it does.
 */
export function holdsRelease(run: GuideRun | null, seed: number): boolean {
  return !!run && run.seed === seed >>> 0 && (run.step === 'breed' || run.step === 'world' || run.step === 'release');
}

// --- what it looks for in the world ---------------------------------------------------------------------

/**
 * The species a genome was let into the world as (the newest still living that it founded; null: none).
 *
 * @param w - The world.
 * @param g - The genome.
 * @returns The species' id, or null.
 */
export function lineOf(w: World, g: Genome): number | null {
  const key = encodeGenome(g);
  for (let i = w.species.length - 1; i >= 0; i--) {
    const s = w.species[i];
    if (s.extinctAt === null && s.alive > 0 && (s.founder === g || encodeGenome(s.founder) === key)) return s.id;
  }
  return null;
}

/**
 * A line: its first species and every species descended from it.
 *
 * @param w - The world.
 * @param root - The first species' id.
 * @returns The species' ids.
 */
export function lineSpecies(w: World, root: number): Set<number> {
  const out = new Set([root]);
  // (a species is listed after its parent: one pass finds every descendant)
  for (const s of w.species) if (s.parent !== null && out.has(s.parent)) out.add(s.id);
  return out;
}

/** A hunt the line is in: a hunter after one of the line (`ours: 'prey'`), or one of the line hunting. */
export interface Encounter {
  hunter: number;
  prey: number;
  ours: 'prey' | 'hunter';
}

/**
 * The hunt the line is in now, if any: one where the line is the prey first (the lowest hunter first, so
 * the same world gives the same answer).
 *
 * @param w - The world.
 * @param line - The line's species' ids.
 * @returns The hunt, or null.
 */
export function encounterIn(w: World, line: ReadonlySet<number>): Encounter | null {
  const byId = new Map(w.creatures.map((c) => [c.id, c]));
  let theirs: Encounter | null = null;
  for (const c of w.creatures) {
    if (!c.alive || c.action !== 'hunt') continue;
    const o = byId.get(c.target);
    if (!o || !o.alive || o === c) continue;
    if (line.has(o.species)) return { hunter: c.id, prey: o.id, ours: 'prey' };
    if (!theirs && line.has(c.species)) theirs = { hunter: c.id, prey: o.id, ours: 'hunter' };
  }
  return theirs;
}

/**
 * How a hunt stands: still on (the same hunt, or the hunter now after another of the line, as the
 * encounter it has become), or over, the prey caught or got away.
 *
 * @param w - The world.
 * @param e - The hunt.
 * @param line - The line's species' ids.
 * @returns The hunt as it now is, or how it ended.
 */
export function encounterNow(w: World, e: Encounter, line: ReadonlySet<number>): { on: Encounter } | { over: 'caught' | 'escaped' } {
  const prey = w.creatures.find((c) => c.id === e.prey);
  if (!prey || !prey.alive) return { over: 'caught' };
  const h = w.creatures.find((c) => c.id === e.hunter);
  if (!h || !h.alive || h.action !== 'hunt') return { over: 'escaped' };
  if (h.target === e.prey) return { on: e };
  const o = w.creatures.find((c) => c.id === h.target);
  // (a hunter of the line turned on another of it: the same hunter, still in the hunt)
  if (e.ours === 'prey' && o && o.alive && line.has(o.species)) return { on: { ...e, prey: o.id } };
  return { over: 'escaped' };
}

/** The hunter step's watch: looking for a hunt, watching one, the hunt over, or the line gone. */
export type Watch =
  | { kind: 'looking'; since: number }
  | { kind: 'watching'; e: Encounter; since: number; stopped: number | null; looked: number }
  | { kind: 'over'; e: Encounter; how: 'caught' | 'escaped' }
  | { kind: 'gone' };

/**
 * What a look asks of the clock and the camera: a pace for time, a creature to follow (and open the
 * panel of), and one of the line to follow if the one followed has died.
 */
export interface WatchAsk {
  speed?: number;
  follow?: number;
  refollow?: number;
}

/**
 * One look at the world for the hunter step (the card takes one each time the world's frame changes): the
 * watch as it now stands, and what it asks. First it looks, time at LOOK_SPEED and the camera on one of the
 * line; a hunt the line is in is followed at 1× until it has stopped for OVER_AFTER (or the prey is caught);
 * one given up within QUICK was never a hunt, and the looking goes on.
 *
 * @param x - The watch so far, or null.
 * @param w - The world.
 * @param line - The line's species' ids.
 * @returns The watch, and what it asks of the clock and the camera.
 */
export function watchHunt(x: Watch | null, w: World, line: ReadonlySet<number>): { watch: Watch } & WatchAsk {
  const oldest = () => w.creatures.filter((c) => c.alive && line.has(c.species)).sort((a, b) => a.id - b.id)[0]?.id;
  if (!x) return { watch: { kind: 'looking', since: w.time }, speed: LOOK_SPEED, follow: oldest() };
  if (x.kind === 'looking') {
    const first = oldest();
    if (first === undefined) return { watch: { kind: 'gone' } };
    const e = encounterIn(w, line);
    if (!e) return { watch: x, refollow: first };
    return { watch: { kind: 'watching', e, since: w.time, stopped: null, looked: x.since }, speed: 1, follow: e.ours === 'prey' ? e.prey : e.hunter };
  }
  if (x.kind !== 'watching') return { watch: x };
  const now = encounterNow(w, x.e, line);
  if ('on' in now) {
    const moved = now.on.prey !== x.e.prey;
    return { watch: moved || x.stopped !== null ? { ...x, e: now.on, stopped: null } : x, ...(moved && x.e.ours === 'prey' ? { follow: now.on.prey } : {}) };
  }
  if (now.over === 'escaped' && (x.stopped === null || w.time - x.stopped < OVER_AFTER)) return { watch: x.stopped === null ? { ...x, stopped: w.time } : x };
  if (now.over === 'escaped' && x.stopped !== null && x.stopped - x.since < QUICK) return { watch: { kind: 'looking', since: x.looked }, speed: LOOK_SPEED };
  return { watch: { kind: 'over', e: x.e, how: now.over } };
}

// --- the run in progress ----------------------------------------------------------------------------------

export const RUN_KEY = 'cambrian.guide.v1';

/**
 * A run read back (null: none, or nothing that reads as one).
 *
 * @param v - The value read.
 * @returns The run, or null.
 */
export function checkRun(v: unknown): GuideRun | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!GUIDE_STEPS.includes(o.step as GuideStep)) return null;
  const int = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x : null);
  const gen0 = int(o.gen0), seed = int(o.seed);
  if (gen0 === null || seed === null) return null;
  return { step: o.step as GuideStep, gen0, seed: seed >>> 0, line: int(o.line) };
}

function loadRun(): GuideRun | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(RUN_KEY) : null;
    return raw ? checkRun(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function keepRun(run: GuideRun | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run));
    else localStorage.removeItem(RUN_KEY);
  } catch {
    /* storage full or blocked: the run lasts until the page closes */
  }
}

interface GuideStore {
  run: GuideRun | null;
  /** a guided game begun (a new game, of this world seed) */
  begin: (seed: number) => void;
  /** the run as it now stands */
  set: (run: GuideRun) => void;
  /** no run: a new game begun without the guide, or the guide over */
  clear: () => void;
}

export const useGuide = create<GuideStore>((set) => ({
  run: loadRun(),
  begin: (seed) => {
    const run = beginRun(seed);
    keepRun(run);
    set({ run });
  },
  set: (run) => {
    keepRun(run);
    set({ run });
  },
  clear: () => {
    keepRun(null);
    set({ run: null });
  },
}));
