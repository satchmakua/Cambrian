/**
 * Discoveries — the firsts a world reaches by its own evolution: a line that began on the ground takes to the
 * air, fish come ashore, a body plan none of the founders had, a hundred generations, a line a century old.
 * Each is judged at dawn by a pure function of the world (no randomness taken), told in the journal, and kept
 * in the world (`w.found`), so it is made once a game and carried through saves, the worker and every pass of
 * time. The game counts them into the player's codex (ui/profile.ts); the simulation knows nothing of that.
 *
 * "Its own evolution": a capability counts against the founder its line began from (`lineRoot`), so a bird
 * released into a valley is no discovery, and a grazer's line that learns to glide is. And it counts once it
 * is a kind's, not one creature's (ESTABLISHED).
 */
import { aName, bodyOf, DAY_LENGTH, log, speciesById, YEAR_DAYS, type Creature, type Species, type World } from './model';
import { lineRoot } from './species';
import type { PlanetSurface } from './planetSurface';
import type { Traits } from './traits';

/** A discovery made: which, when (sim time), what it was, and the species that made it. */
export interface Found {
  id: string;
  t: number;
  text: string;
  species?: number;
}

/** What a world keeps of its discoveries: those made, and (a planet's) the lands its first animals stood on. */
export interface FoundState {
  list: Found[];
  lands?: number[];
}

/** What a dawn's judging sees: each species' living members (worked out once for all of them). */
export interface Census {
  members: Map<number, Creature[]>;
}

/**
 * A discovery the player can make: its title, the hint said before it is made, its worth in the codex, and
 * the test that judges it.
 */
export interface Discovery {
  id: string;
  title: string;
  /** what it takes, said before it is made */
  hint: string;
  /** what it is worth in the codex */
  insight: number;
  /** judged only on a planet */
  planet?: boolean;
  /** made now? what to say of it, and by which species */
  judge: (w: World, c: Census) => { text: string; species?: number } | null;
}

const YEAR = DAY_LENGTH * YEAR_DAYS;

/**
 * A trait is a species' own once this many of its members have it, and at least half of them: one mutant
 * with wings is a mutant, not a flying kind (a single ungulate "flew" on a valley's sixth day).
 */
export const ESTABLISHED = 4;

/**
 * the body its line's first founder had, whatever its line has become since
 *
 * @param w - The world.
 * @param s - The species.
 * @returns The founder's traits.
 */
const rootTraits = (w: World, s: Species): Traits => bodyOf(lineRoot(w, s).founder).traits;

/**
 * The first species (in the order they arose) of whose living members `test` holds for an established
 * share — given its line's first founder's body, to judge against.
 *
 * @param w - The world.
 * @param c - The census.
 * @param test - The test, given a member and its line's founder's traits.
 * @returns The species, or null.
 */
function establishedWhere(w: World, c: Census, test: (m: Creature, root: Traits) => boolean): Species | null {
  for (const s of w.species) {
    const ms = c.members.get(s.id);
    if (!ms || ms.length < ESTABLISHED) continue;
    const root = rootTraits(w, s);
    let n = 0;
    for (const m of ms) if (test(m, root)) n++;
    if (n >= ESTABLISHED && n * 2 >= ms.length) return s;
  }
  return null;
}

/**
 * the middle value of a list of numbers
 *
 * @param v - The numbers.
 * @returns The median.
 */
function median(v: number[]): number {
  const a = [...v].sort((x, y) => x - y);
  if (!a.length) return 0;
  const h = a.length >> 1;
  return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2;
}

const isPlanet = (w: World) => w.surface.kind === 'planet';
/**
 * a land animal that goes on foot: no wings to carry it, and not of the water
 *
 * @param m - The creature.
 * @returns True for a walker.
 */
const walker = (m: Creature) => m.traits.habitat !== 'water' && !m.traits.flies && !m.traits.glides;
/**
 * "a rodent α of the tenth generation"
 *
 * @param w - The world.
 * @param m - The creature.
 * @param nth - The generation, as an ordinal word.
 * @returns The phrase.
 */
const ofGeneration = (w: World, m: Creature, nth: string) => `${aName(speciesById(w, m.species)?.name ?? 'creature')} of the ${nth} generation`;

export const DISCOVERIES: readonly Discovery[] = [
  {
    id: 'gen-10',
    title: 'Ten generations',
    hint: 'A creature ten generations from the founders.',
    insight: 1,
    judge: (w) => {
      const m = w.creatures.find((x) => x.alive && x.generation >= 10);
      return m ? { text: ofGeneration(w, m, 'tenth'), species: m.species } : null;
    },
  },
  {
    id: 'glide',
    title: 'Took to the air',
    hint: 'A line that began on the ground becomes a kind that glides.',
    insight: 2,
    judge: (w, c) => {
      const s = establishedWhere(w, c, (m, r) => m.traits.glides && !r.glides && !r.flies);
      return s ? { text: `the ${s.name} glides: its line began on the ground`, species: s.id } : null;
    },
  },
  {
    id: 'flight',
    title: 'Powered flight',
    hint: 'A line that could not fly becomes a kind that flies.',
    insight: 3,
    judge: (w, c) => {
      const s = establishedWhere(w, c, (m, r) => m.traits.flies && !r.flies);
      return s ? { text: `the ${s.name} flies: its line never could`, species: s.id } : null;
    },
  },
  {
    id: 'ashore',
    title: 'Out of the water',
    hint: 'A line that began in the water becomes a kind that lives on land.',
    insight: 3,
    judge: (w, c) => {
      const s = establishedWhere(w, c, (m, r) => m.traits.habitat !== 'water' && r.habitat === 'water');
      return s ? { text: `the ${s.name} lives ashore: its line began in the water`, species: s.id } : null;
    },
  },
  {
    id: 'to-sea',
    title: 'Back to the water',
    hint: 'A line that began on land becomes a kind that lives in the water.',
    insight: 2,
    judge: (w, c) => {
      const s = establishedWhere(w, c, (m, r) => m.traits.habitat === 'water' && r.habitat === 'land');
      return s ? { text: `the ${s.name} has gone back to the water`, species: s.id } : null;
    },
  },
  {
    id: 'hunter',
    title: 'Grazers turned hunters',
    hint: 'A line that began eating plants becomes a kind that hunts.',
    insight: 3,
    judge: (w, c) => {
      const s = establishedWhere(w, c, (m, r) => m.traits.diet === 'carnivore' && r.diet !== 'carnivore');
      return s ? { text: `the ${s.name} hunts: its line began grazing`, species: s.id } : null;
    },
  },
  {
    id: 'new-plan',
    title: 'A new body plan',
    hint: 'A species evolves into a kind none of the founders were.',
    insight: 2,
    judge: (w, c) => {
      const founded = new Set(w.species.filter((s) => s.parent === null).map((s) => s.kind));
      const s = w.species.find((x) => x.parent !== null && (c.members.get(x.id)?.length ?? 0) >= ESTABLISHED && !founded.has(x.kind));
      return s ? { text: `the ${s.name} is ${aName(s.kind)}: no founder was`, species: s.id } : null;
    },
  },
  {
    id: 'giant',
    title: 'A giant',
    hint: 'A line grows to three times its founder’s size, and bigger than any founder was.',
    insight: 2,
    judge: (w, c) => {
      let biggest = 0;
      for (const s of w.species) if (s.parent === null) biggest = Math.max(biggest, bodyOf(s.founder).traits.mass);
      for (const s of w.species) {
        const ms = c.members.get(s.id);
        if (!ms || ms.length < ESTABLISHED) continue;
        const mass = median(ms.map((m) => m.traits.mass));
        if (mass >= 3 * rootTraits(w, s).mass && mass > biggest) return { text: `the ${s.name} has grown to three times its founder’s size`, species: s.id };
      }
      return null;
    },
  },
  {
    id: 'radiation',
    title: 'A radiation',
    hint: 'One founding stock gives rise to five living species.',
    insight: 2,
    judge: (w, c) => {
      const lines = new Map<number, number>();
      for (const s of w.species) {
        if (!c.members.get(s.id)?.length) continue;
        const r = lineRoot(w, s).id;
        const n = (lines.get(r) ?? 0) + 1;
        lines.set(r, n);
        if (n >= 5) return { text: `the ${speciesById(w, r)?.name ?? 'founding'} line has become five living species`, species: r };
      }
      return null;
    },
  },
  {
    id: 'gen-100',
    title: 'A hundred generations',
    hint: 'A creature a hundred generations from the founders.',
    insight: 3,
    judge: (w) => {
      const m = w.creatures.find((x) => x.alive && x.generation >= 100);
      return m ? { text: ofGeneration(w, m, 'hundredth'), species: m.species } : null;
    },
  },
  {
    id: 'century',
    title: 'A line a century old',
    hint: 'A line that lives on a hundred years after it was founded.',
    insight: 3,
    judge: (w, c) => {
      const s = w.species.find((x) => (c.members.get(x.id)?.length ?? 0) > 0 && w.time - lineRoot(w, x).firstSeen >= 100 * YEAR);
      return s ? { text: `the ${lineRoot(w, s).name} line has lived a hundred years`, species: s.id } : null;
    },
  },
  {
    id: 'ice',
    title: 'Life on the ice',
    hint: 'On a planet: a land kind living where the year is below −6°.',
    insight: 3,
    planet: true,
    judge: (w, c) => {
      const S = w.surface as PlanetSurface;
      const s = establishedWhere(w, c, (m) => m.traits.habitat !== 'water' && S.warmthAt(m) < -6);
      return s ? { text: `the ${s.name} lives on the ice`, species: s.id } : null;
    },
  },
  {
    id: 'desert',
    title: 'Life in the desert',
    hint: 'On a planet: a land kind living out on desert ground.',
    insight: 2,
    planet: true,
    judge: (w, c) => {
      const S = w.surface;
      const s = establishedWhere(w, c, (m) => m.traits.habitat !== 'water' && S.biome(m) === 'desert');
      return s ? { text: `the ${s.name} lives in the desert`, species: s.id } : null;
    },
  },
  {
    id: 'crossing',
    title: 'Across the water',
    hint: 'On a planet: walkers settle a land none of the first animals stood on.',
    insight: 3,
    planet: true,
    judge: (w, c) => {
      const S = w.surface as PlanetSurface;
      const from = new Set(w.found?.lands ?? []);
      for (const s of w.species) {
        const ms = c.members.get(s.id);
        if (!ms || ms.length < ESTABLISHED) continue;
        const on = new Map<number, number>();
        for (const m of ms) {
          if (!walker(m)) continue;
          const l = S.landOf(m);
          if (l < 0 || from.has(l)) continue;
          const n = (on.get(l) ?? 0) + 1;
          on.set(l, n);
          if (n >= ESTABLISHED) return { text: `the ${s.name} has settled another land`, species: s.id };
        }
      }
      return null;
    },
  },
];

/**
 * The discovery with an id.
 *
 * @param id - The id.
 * @returns The discovery, or undefined.
 */
export function discoveryById(id: string): Discovery | undefined {
  return DISCOVERIES.find((d) => d.id === id);
}

/**
 * At each dawn: every discovery not yet made is judged; one made is kept, and told in the journal.
 *
 * @param w - The world.
 */
export function discoverDaily(w: World): void {
  // (no world to speak of yet: nothing is discovered in an empty valley)
  if (w.creatures.length === 0) return;
  // (a planet's first animals' lands are noted at its first dawn: crossing is from those)
  if (isPlanet(w) && !w.found?.lands) {
    const S = w.surface as PlanetSurface;
    const lands = [...new Set(w.creatures.filter((m) => m.alive).map((m) => S.landOf(m)).filter((l) => l >= 0))].sort((a, b) => a - b);
    w.found = { list: w.found?.list ?? [], lands };
  }
  const census: Census = { members: new Map() };
  for (const m of w.creatures) {
    if (!m.alive) continue;
    const l = census.members.get(m.species);
    if (l) l.push(m);
    else census.members.set(m.species, [m]);
  }
  for (const d of DISCOVERIES) {
    if (d.planet && !isPlanet(w)) continue;
    if (w.found?.list.some((f) => f.id === d.id)) continue;
    const made = d.judge(w, census);
    if (!made) continue;
    if (!w.found) w.found = { list: [] };
    w.found.list.push({ id: d.id, t: w.time, text: made.text, ...(made.species !== undefined ? { species: made.species } : {}) });
    log(w, 'discovery', `discovery: ${d.title.toLowerCase()} — ${made.text}`, made.species);
  }
}
