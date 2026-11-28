import { describe, expect, it } from 'vitest';
import { createPlanet, createWorld, release, stepWorld, DAY_LENGTH, YEAR_DAYS, type Creature, type Species, type World } from '../../src/sim/world';
import { discoverDaily, DISCOVERIES, discoveryById, ESTABLISHED, type Census } from '../../src/sim/discoveries';
import { loadWorld, saveWorld } from '../../src/sim/persist';
import { applyFrame, frameOf, genomeTable, sentOf } from '../../src/sim/replica';
import { adoptWorld } from '../../src/sim/fastForward';
import { genomeOfMorphotype } from '../../src/engine/random';
import { PLANET_PRESETS, specOf } from '../../src/sim/planetDesign';
import type { PlanetSurface } from '../../src/sim/planetSurface';
import type { Traits } from '../../src/sim/traits';
import type { Place } from '../../src/sim/surface';

/** A valley with `n` founders of one kind, and their species. */
function valleyOf(kind: string, n = 8, seed = 3): { w: World; s: Species; ms: Creature[] } {
  const w = createWorld(seed);
  const ms = release(w, genomeOfMorphotype(seed * 31 + 7, kind), n, undefined, kind);
  return { w, s: w.species[w.species.length - 1], ms };
}

/** Give `k` of the members a body unlike their founder's (a copy: traits are shared by every body of a genome). */
function make(ms: Creature[], k: number, t: Partial<Traits>): void {
  for (const m of ms.slice(0, k)) m.traits = { ...m.traits, ...t };
}

function census(w: World): Census {
  const members = new Map<number, Creature[]>();
  for (const m of w.creatures) if (m.alive) members.set(m.species, [...(members.get(m.species) ?? []), m]);
  return { members };
}

const judge = (id: string, w: World) => discoveryById(id)!.judge(w, census(w));

/** a species split off `from`, with `ms` moved into it */
function branch(w: World, from: Species, ms: Creature[], kind = from.kind): Species {
  const s: Species = { ...from, id: w.nextId++, parent: from.id, kind, name: `${kind} β` };
  w.species.push(s);
  for (const m of ms) m.species = s.id;
  return s;
}

describe('discoveries, each judged by the world alone', () => {
  it('names every one once, each worth something and with a hint', () => {
    const ids = DISCOVERIES.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of DISCOVERIES) {
      expect(d.insight).toBeGreaterThan(0);
      expect(d.hint.length).toBeGreaterThan(10);
    }
  });

  it('a line on the ground that becomes a gliding kind took to the air; one mutant did not', () => {
    const { w, ms } = valleyOf('rodent');
    make(ms, 1, { glides: true });
    expect(judge('glide', w)).toBeNull();
    make(ms, ESTABLISHED, { glides: true });
    expect(judge('glide', w)?.text).toMatch(/glides: its line began on the ground/);
  });

  it('powered flight counts against the line’s founder: released birds are no discovery', () => {
    const birds = valleyOf('bird');
    expect(judge('flight', birds.w)).toBeNull();
    const { w, ms } = valleyOf('ungulate');
    make(ms, ESTABLISHED - 1, { flies: true });
    expect(judge('flight', w)).toBeNull();
    // (four of eight: half the kind is enough)
    make(ms, ESTABLISHED, { flies: true });
    expect(judge('flight', w)?.species).toBe(ms[0].species);
    // …but not a fifth of a big one
    release(w, ms[0].genome, 12);
    expect(judge('flight', w)).toBeNull();
  });

  it('a line from the water comes ashore, and one from the land goes back', () => {
    const fish = valleyOf('fish');
    expect(judge('ashore', fish.w)).toBeNull();
    make(fish.ms, 6, { habitat: 'amphibious' });
    expect(judge('ashore', fish.w)?.text).toMatch(/lives ashore/);
    const land = valleyOf('rodent');
    expect(judge('to-sea', land.w)).toBeNull();
    make(land.ms, 6, { habitat: 'water' });
    expect(judge('to-sea', land.w)?.text).toMatch(/back to the water/);
  });

  it('grazers turned hunters: a line that began on plants becomes a hunting kind', () => {
    const { w, ms } = valleyOf('ungulate');
    expect(ms[0].traits.diet).not.toBe('carnivore');
    expect(judge('hunter', w)).toBeNull();
    make(ms, 6, { diet: 'carnivore' });
    expect(judge('hunter', w)?.text).toMatch(/hunts: its line began grazing/);
    const cats = valleyOf('felid');
    expect(judge('hunter', cats.w)).toBeNull();
  });

  it('a new body plan is a species of a kind no founder was', () => {
    const { w, s, ms } = valleyOf('rodent');
    branch(w, s, ms.slice(0, ESTABLISHED), 'rodent');
    expect(judge('new-plan', w)).toBeNull();
    const { w: w2, s: s2, ms: ms2 } = valleyOf('rodent');
    branch(w2, s2, ms2.slice(0, ESTABLISHED), 'mustelid');
    expect(judge('new-plan', w2)?.text).toMatch(/is a mustelid: no founder was/);
  });

  it('a giant is three times its founder and bigger than any founder', () => {
    const { w, ms } = valleyOf('rodent');
    const m0 = ms[0].traits.mass;
    make(ms, 8, { mass: m0 * 3.2 });
    expect(judge('giant', w)?.text).toMatch(/three times/);
    // (…but not while a founder of the valley is bigger still)
    release(w, genomeOfMorphotype(99, 'ungulate'), 2, undefined, 'ungulate');
    const big = w.species[w.species.length - 1];
    if (big.alive > 0 && w.creatures.find((c) => c.species === big.id)!.traits.mass > m0 * 3.2) expect(judge('giant', w)).toBeNull();
  });

  it('a radiation is five living species from one founding stock', () => {
    const { w, s, ms } = valleyOf('rodent', 10);
    for (let i = 0; i < 3; i++) branch(w, s, [ms[i]]);
    expect(judge('radiation', w)).toBeNull();
    branch(w, s, [ms[3]]);
    expect(judge('radiation', w)?.text).toMatch(/five living species/);
  });

  it('generations and a century are counted from the founders', () => {
    const { w, s, ms } = valleyOf('rodent');
    expect(judge('gen-10', w)).toBeNull();
    ms[2].generation = 10;
    expect(judge('gen-10', w)?.text).toMatch(/^a rodent .* of the tenth generation$/);
    expect(judge('gen-100', w)).toBeNull();
    ms[3].generation = 100;
    expect(judge('gen-100', w)).not.toBeNull();
    expect(judge('century', w)).toBeNull();
    w.time = s.firstSeen + 100 * YEAR_DAYS * DAY_LENGTH;
    expect(judge('century', w)?.text).toMatch(/lived a hundred years/);
  });
});

describe('discoveries at dawn', () => {
  it('are made once a game, told in the journal, and judged without the world’s randomness', () => {
    const { w, ms } = valleyOf('rodent');
    ms[0].generation = 12;
    const rng = w.rng.state.a;
    discoverDaily(w);
    expect(w.rng.state.a).toBe(rng);
    expect(w.found?.list.map((f) => f.id)).toEqual(['gen-10']);
    const told = w.events.filter((e) => e.kind === 'discovery');
    expect(told).toHaveLength(1);
    expect(told[0].text).toMatch(/^discovery: ten generations — /);
    discoverDaily(w);
    discoverDaily(w);
    expect(w.found?.list).toHaveLength(1);
    expect(w.events.filter((e) => e.kind === 'discovery')).toHaveLength(1);
  });

  it('a world that has made none saves as it always did; one that has keeps them through a save', () => {
    const { w, ms } = valleyOf('rodent');
    discoverDaily(w);
    expect(w.found).toBeUndefined();
    expect(saveWorld(w)).not.toContain('"found"');
    ms[0].generation = 10;
    discoverDaily(w);
    const back = loadWorld(saveWorld(w));
    expect(back.found).toEqual(w.found);
    expect(saveWorld(back)).toBe(saveWorld(w));
  });

  it('cross to the page with each frame, and back from a pass of time', () => {
    const { w, ms } = valleyOf('rodent');
    const r = loadWorld(saveWorld(w));
    const sent = sentOf(w);
    const table = genomeTable(r);
    ms[0].generation = 10;
    stepWorld(w);
    discoverDaily(w);
    applyFrame(r, structuredClone(frameOf(w, sent)), table);
    expect(r.found).toEqual(w.found);
    const home = loadWorld(saveWorld(createWorld(3)));
    adoptWorld(home, w);
    expect(home.found).toBe(w.found);
  });
});

describe('discoveries of a planet', () => {
  const ARCHIPELAGO = { ...PLANET_PRESETS.find((p) => p.id === 'archipelago')!.design, radius: 200 };

  function placeWhere(w: World, ok: (p: Place) => boolean): Place | null {
    const S = w.surface as PlanetSurface;
    for (let k = 0; k < S.cells; k += 3) {
      const p = S.cellCenter(k);
      if (S.height(p) > S.level(p) + 0.8 && ok(p)) return p;
    }
    return null;
  }

  it('walkers that settle a land none of the first animals stood on have crossed the water', () => {
    const w = createPlanet(specOf(5, ARCHIPELAGO));
    const S = w.surface as PlanetSurface;
    const ms = release(w, genomeOfMorphotype(41, 'rodent'), 8, undefined, 'rodent');
    expect(ms.length).toBe(8);
    discoverDaily(w);
    const from = w.found?.lands ?? [];
    expect(from.length).toBeGreaterThan(0);
    expect(judge('crossing', w)).toBeNull();
    const far = placeWhere(w, (p) => S.landOf(p) >= 0 && !from.includes(S.landOf(p)));
    expect(far).not.toBeNull();
    for (const m of ms.slice(0, ESTABLISHED)) {
      S.moveTo(m, far!);
      S.settle(m);
    }
    expect(judge('crossing', w)?.text).toMatch(/settled another land/);
  });

  it('a land kind living where the year is below −6° lives on the ice', () => {
    const w = createPlanet(specOf(5, ARCHIPELAGO));
    const S = w.surface as PlanetSurface;
    const ms = release(w, genomeOfMorphotype(41, 'rodent'), 8, undefined, 'rodent');
    expect(judge('ice', w)).toBeNull();
    const cold = placeWhere(w, (p) => S.warmthAt(p) < -8);
    expect(cold).not.toBeNull();
    for (const m of ms.slice(0, 5)) {
      S.moveTo(m, cold!);
      S.settle(m);
    }
    expect(judge('ice', w)?.text).toMatch(/lives on the ice/);
  });

  it('a land kind out on desert ground lives in the desert', () => {
    const DESERT = { ...PLANET_PRESETS.find((p) => p.id === 'desert')!.design, radius: 200 };
    const w = createPlanet(specOf(5, DESERT));
    const S = w.surface as PlanetSurface;
    const ms = release(w, genomeOfMorphotype(41, 'rodent'), 8, undefined, 'rodent');
    expect(judge('desert', w)).toBeNull();
    const dry = placeWhere(w, (p) => S.biome(p) === 'desert');
    expect(dry).not.toBeNull();
    for (const m of ms.slice(0, 4)) {
      S.moveTo(m, dry!);
      S.settle(m);
    }
    expect(judge('desert', w)?.text).toMatch(/lives in the desert/);
  });

  it('a valley is never judged for a planet’s', () => {
    const { w, ms } = valleyOf('rodent');
    make(ms, 8, { habitat: 'land' });
    discoverDaily(w);
    expect(w.found?.lands).toBeUndefined();
  });
});
