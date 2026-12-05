/**
 * A world as a link.
 *
 * A world is made from its game's set-up and nothing else: the seed and the design (a valley's wildlife and
 * size, or a planet's nine sliders, and the scenario either is played as). So a set-up written small is the
 * world: whoever opens it starts in the same valley or on the same planet, with the same founders let into it.
 * What comes after is each player's own (the creature they breed and release is theirs, not the world's).
 *
 *   worldCode(setup)       "CAMW1:" + base64url(the set-up as JSON: short keys, defaults left out)
 *   readWorldCode(code)    the set-up, every field checked as a save's is (saves.ts checkSetup)
 *   worldLink(setup, at)   the page's address + "#w=" + the code
 *   findWorldCode(text)    the code inside a pasted link, an address's fragment or a message
 *
 * A code that names something this build does not have (a scenario, a kind of animal, a kind of planet) is
 * refused with a reason, never opened as some other world: a link is a promise of the same world. Its numbers
 * are held to their ranges, as a creature string's are.
 *
 * Plain functions over plain data (no React, no browser): tested headlessly.
 */
import { grow } from '../engine/grow';
import { coherence } from '../engine/morphospace';
import { MORPHOTYPE_IDS } from '../engine/random';
import { checkGenome, decodeGenome, encodeGenome, fromBase64Url, toBase64Url } from '../engine/share';
import { CAST_KINDS, castOf, type CastEntry, type Ecosystem } from '../sim/cast';
import { CAPACITIES } from '../sim/model';
import { DESIGN_KEYS, presetById, presetOf, type PlanetDesign } from '../sim/planetDesign';
import { scenarioById } from '../sim/scenarios';
import { ECOSYSTEMS, checkSetup, type GameSetup } from './saves';

/** What a world's code starts with: the format and its version. */
export const WORLD_PREFIX = 'CAMW1:';

/** The name a link's fragment carries the code under: `#w=CAMW1:…`. */
export const LINK_KEY = 'w';

/**
 * The longest code that is read. A world of two dozen pasted founders is a third of this; anything longer is
 * not a world, and is refused before it is decoded.
 */
const CODE_MAX = 600_000;

/** A cast entry as a code writes it: the kind, how many, the look and, for a pasted founder, its genome. */
type WireEntry = [kind: string, count: number, look: number, genome?: unknown];

/** A set-up as a code writes it: short keys, and nothing that is the default. */
interface Wire {
  /** the seed */
  s: number;
  /** the wildlife, where it is not the lively valley's */
  e?: Ecosystem;
  /** the cast, where it is one the player chose */
  c?: WireEntry[];
  /** how many the world holds, where it is not the fewest */
  n?: number;
  /** the scenario's id */
  g?: string;
  /** a planet: a kind's id, or its nine sliders in DESIGN_KEYS order */
  p?: string | number[];
}

const sameCast = (a: readonly CastEntry[], b: readonly CastEntry[]): boolean => a.length === b.length && a.every((e, i) => e.kind === b[i].kind && e.count === b[i].count && e.look === b[i].look && e.genome === b[i].genome);

/**
 * A pasted founder as a code carries it: its string in the one form this build writes, under the kind it
 * reads as (a label that is no kind at all is worked out again from the body).
 *
 * @param e - The entry.
 * @returns The entry, in that form.
 */
function pastedOf(e: CastEntry): CastEntry {
  const g = decodeGenome(e.genome!);
  return { kind: MORPHOTYPE_IDS.includes(e.kind) ? e.kind : coherence(grow(g)).nearest, count: e.count, look: e.look, genome: encodeGenome(g) };
}

/**
 * A checked set-up, down to what makes its world.
 *
 * @param s - The set-up, already checked.
 * @returns The world's part of it.
 */
function worldPart(s: GameSetup): GameSetup {
  const out: GameSetup = { worldSeed: s.worldSeed, ecosystem: 'standard' };
  if (s.scenario) out.scenario = s.scenario;
  else if (s.cast) {
    const cast = s.cast.map((e) => (e.genome ? pastedOf(e) : { kind: e.kind, count: e.count, look: e.look }));
    const eco = ECOSYSTEMS.find((e) => sameCast(castOf(e), cast));
    if (eco) out.ecosystem = eco;
    else out.cast = cast;
  } else out.ecosystem = s.ecosystem;
  if (s.capacity !== undefined) out.capacity = s.capacity;
  if (s.planet) out.planet = { ...s.planet };
  return out;
}

/**
 * The part of a set-up that makes its world, in one form: what a code carries, and what reading one gives
 * back. A scenario brings its own cast, so a cast chosen beside one is dropped; a cast that is an ecosystem's
 * own is that ecosystem; and the weekly challenge is left out (a sent world is the same world, played as a
 * game of one's own, not as that week's entry).
 *
 * @param setup - The set-up.
 * @returns The world's part of it.
 */
export function worldOf(setup: GameSetup): GameSetup {
  return worldPart(checkSetup(setup));
}

/**
 * Writes a set-up's world as a code: `CAMW1:` and the world, small, in base64url.
 *
 * @param setup - The set-up.
 * @returns The code.
 */
export function worldCode(setup: GameSetup): string {
  const s = worldOf(setup);
  const wire: Wire = { s: s.worldSeed };
  if (s.ecosystem !== 'standard') wire.e = s.ecosystem;
  if (s.cast) wire.c = s.cast.map((e): WireEntry => (e.genome ? [e.kind, e.count, e.look, decodeGenome(e.genome)] : [e.kind, e.count, e.look]));
  if (s.capacity !== undefined) wire.n = s.capacity;
  if (s.scenario) wire.g = s.scenario;
  if (s.planet) wire.p = presetOf(s.planet)?.id ?? DESIGN_KEYS.map((k) => s.planet![k]);
  return WORLD_PREFIX + toBase64Url(JSON.stringify(wire));
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const damaged = (why: string): Error => new Error(`This world link is damaged (${why}).`);
const missing = (what: string): Error => new Error(`This world has ${what} this version of the game does not have.`);

function entryOf(x: unknown): CastEntry {
  if (!Array.isArray(x) || x.length < 3 || x.length > 4 || typeof x[0] !== 'string' || !finite(x[1]) || !finite(x[2])) throw damaged('its cast is unreadable');
  if (!MORPHOTYPE_IDS.includes(x[0])) throw missing('a kind of animal');
  const entry: CastEntry = { kind: x[0], count: x[1], look: x[2] };
  if (x.length === 4) {
    try {
      entry.genome = encodeGenome(checkGenome(x[3]));
    } catch {
      throw damaged('one of its founders is unreadable');
    }
  }
  return entry;
}

function designOf(p: unknown): PlanetDesign {
  if (typeof p === 'string') {
    const preset = presetById(p);
    if (!preset) throw missing('a kind of planet');
    return { ...preset.design };
  }
  if (!Array.isArray(p) || p.length !== DESIGN_KEYS.length || !p.every(finite)) throw damaged('its planet is unreadable');
  // (each slider is held to its range and step when the set-up is checked)
  return Object.fromEntries(DESIGN_KEYS.map((k, i) => [k, p[i]])) as unknown as PlanetDesign;
}

/**
 * Reads a world's code back into a set-up, checked field by field. Numbers out of range are brought inside
 * it (a seed of −5 is 5, forty of a kind is thirty, a slider past its end stops at its end).
 *
 * @param code - The code: `CAMW1:…`, with nothing around it but spaces.
 * @returns The set-up, as {@link worldOf} gives one.
 * @throws Error with a line a player can read when the text is no world code, was written by another version,
 *   is damaged, or names a scenario, a kind of animal or a kind of planet this build does not have.
 */
export function readWorldCode(code: string): GameSetup {
  const text = code.trim();
  if (text.length > CODE_MAX) throw damaged('it is far too long to be a world');
  const m = /^CAMW(\d{1,4}):([A-Za-z0-9_-]*)$/.exec(text);
  if (!m) throw new Error('That is not a world link (a world’s code starts with “CAMW1:”).');
  if (`CAMW${m[1]}:` !== WORLD_PREFIX) throw new Error('This world was shared from another version of the game, and this one cannot read it.');
  let wire: unknown;
  try {
    wire = JSON.parse(fromBase64Url(m[2]));
  } catch {
    throw damaged('it was cut short or mistyped');
  }
  if (!isObj(wire) || !finite(wire.s)) throw damaged('it holds no world');
  const ask: { worldSeed: number; ecosystem?: Ecosystem; cast?: CastEntry[]; capacity?: number; scenario?: string; planet?: PlanetDesign } = { worldSeed: wire.s };
  if (wire.e !== undefined) {
    if (!ECOSYSTEMS.includes(wire.e as Ecosystem)) throw damaged('its wildlife is unreadable');
    ask.ecosystem = wire.e as Ecosystem;
  }
  if (wire.c !== undefined) {
    if (!Array.isArray(wire.c) || wire.c.length > CAST_KINDS) throw damaged('its cast is unreadable');
    ask.cast = wire.c.map(entryOf);
  }
  if (wire.p !== undefined) ask.planet = designOf(wire.p);
  if (wire.g !== undefined) {
    const sc = typeof wire.g === 'string' ? scenarioById(wire.g) : null;
    if (!sc) throw missing('a scenario');
    if (sc.planetOnly && !ask.planet) throw damaged('its scenario is played on a planet, and it has none');
    ask.scenario = sc.id;
  }
  // (the fewest a world holds is what one holds unsaid)
  if (wire.n !== undefined && wire.n !== CAPACITIES[0]) {
    if (!finite(wire.n)) throw damaged('its size is unreadable');
    ask.capacity = wire.n;
  }
  const setup = checkSetup(ask);
  if (ask.capacity !== undefined && setup.capacity !== ask.capacity) throw damaged(`no ${ask.planet ? 'planet' : 'valley'} holds ${Math.round(ask.capacity)} animals`);
  if ((setup.cast?.length ?? 0) !== (ask.cast?.length ?? 0)) throw damaged('its cast is unreadable');
  return worldPart(setup);
}

/**
 * Finds a world's code in whatever was pasted or opened: a whole link, an address's fragment (`#w=CAMW1:…`),
 * a bare code, or a message with one in it.
 *
 * @param text - The text.
 * @returns The code, or null where the text holds none.
 */
export function findWorldCode(text: string): string | null {
  // (a messenger may have written the colon as %3A)
  const m = /CAMW\d{1,4}:[A-Za-z0-9_-]*/.exec(text.slice(0, CODE_MAX * 2).replace(/%3A/gi, ':'));
  return m ? m[0] : null;
}

/**
 * Reads the world in whatever was pasted or opened (see {@link findWorldCode}).
 *
 * @param text - The text.
 * @returns The set-up, or null where the text holds no world code at all.
 * @throws Error as {@link readWorldCode} does, where it holds one that cannot be read.
 */
export function readWorldLink(text: string): GameSetup | null {
  const code = findWorldCode(text);
  return code === null ? null : readWorldCode(code);
}

/**
 * A link that opens a world: the page's address, with the code as its fragment. (The fragment never leaves
 * the browser: no server is sent it.)
 *
 * @param setup - The set-up.
 * @param at - The page's address (`location.href`); any query or fragment on it is dropped.
 * @returns The link.
 */
export function worldLink(setup: GameSetup, at: string): string {
  return `${at.replace(/[?#].*$/, '')}#${LINK_KEY}=${worldCode(setup)}`;
}

/**
 * Whether an address is one only this computer can open (a file, or a server on the machine itself): a link
 * to it opens nowhere else, though its code can still be pasted into another copy of the game.
 *
 * @param at - The page's address.
 * @returns True for an address of this computer's own.
 */
export function onlyHere(at: string): boolean {
  return /^file:/i.test(at) || /^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|\[::1\]|[^/:]+\.localhost)(:\d+)?(\/|$)/i.test(at);
}

const WILDLIFE: Record<Ecosystem, string> = { standard: 'lively wildlife', sparse: 'sparse wildlife', empty: 'no wildlife of its own' };

/**
 * A world in a few plain facts, the place first: "A valley", "seed 48213", "lively wildlife", "room for 165".
 *
 * @param setup - The set-up.
 * @returns The facts, in the order they are said.
 */
export function worldFacts(setup: GameSetup): string[] {
  const s = worldOf(setup);
  const preset = s.planet ? presetOf(s.planet) : null;
  const place = s.planet ? (preset ? `A planet (${preset.title})` : 'A planet of its own design') : 'A valley';
  const sc = scenarioById(s.scenario);
  const out = [sc ? `“${sc.title}”, ${s.planet ? 'on' : 'in'} ${place.charAt(0).toLowerCase()}${place.slice(1)}` : place, `seed ${s.worldSeed}`];
  if (!sc) out.push(s.cast ? `a cast of its own (${s.cast.length} ${s.cast.length === 1 ? 'kind' : 'kinds'}, ${s.cast.reduce((n, e) => n + e.count, 0)} animals)` : WILDLIFE[s.ecosystem]);
  out.push(`room for ${s.capacity ?? CAPACITIES[0]}`);
  return out;
}
