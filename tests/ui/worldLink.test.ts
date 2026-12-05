import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../src/engine/rng';
import { genomeOfMorphotype, MORPHOTYPE_IDS } from '../../src/engine/random';
import { decodeGenome, encodeGenome, toBase64Url } from '../../src/engine/share';
import { CAST_COUNT, castOf, type CastEntry } from '../../src/sim/cast';
import { CAPACITIES } from '../../src/sim/model';
import { saveWorld } from '../../src/sim/persist';
import { DESIGN_KEYS, DESIGN_RANGES, EARTHLIKE, PLANET_CAPS, PLANET_PRESETS, onStep } from '../../src/sim/planetDesign';
import { SCENARIOS } from '../../src/sim/scenarios';
import { thisWeek } from '../../src/ui/challenge';
import { checkSetup, type GameSetup } from '../../src/ui/saves';
import { LINK_KEY, WORLD_PREFIX, findWorldCode, onlyHere, readWorldCode, readWorldLink, worldCode, worldFacts, worldLink, worldOf } from '../../src/ui/worldLink';
import { populate, worldFromSetup } from '../../src/world/worldStore';

/** A code written by hand from the wire's own shape, as someone editing a link would. */
const codeOf = (wire: unknown): string => WORLD_PREFIX + toBase64Url(JSON.stringify(wire));

const PASTED = encodeGenome(genomeOfMorphotype(11, 'otter'));
const OWN_CAST: CastEntry[] = [
  { kind: 'rodent', count: 12, look: 0 },
  { kind: 'felid', count: 3, look: 412345 },
  { kind: 'otter', count: 4, look: 0, genome: PASTED },
];
const OWN_PLANET = { ...EARTHLIKE, radius: 225, land: 0.35, temperature: -0.45, shelf: 0.8 };

const SETUPS: [string, GameSetup][] = [
  ['the plain valley', { worldSeed: 48213, ecosystem: 'standard' }],
  ['a sparse valley', { worldSeed: 7, ecosystem: 'sparse' }],
  ['an empty valley with room for more', { worldSeed: 0, ecosystem: 'empty', capacity: 600 }],
  ['a valley with a cast of its own', { worldSeed: 4294967295, ecosystem: 'standard', cast: OWN_CAST, capacity: 330 }],
  ['a planet of a kind', { worldSeed: 99, ecosystem: 'sparse', planet: { ...PLANET_PRESETS[1].design }, capacity: 1200 }],
  ['a planet of its own design', { worldSeed: 31, ecosystem: 'standard', planet: OWN_PLANET, capacity: 600 }],
  ...SCENARIOS.map((sc): [string, GameSetup] => [`the scenario ${sc.id}`, { worldSeed: 5, ecosystem: 'standard', scenario: sc.id, ...(sc.planet ? { planet: { ...sc.planet }, capacity: 600 } : {}) }]),
];

describe('a world as a code', () => {
  it.each(SETUPS)('%s comes back as it went out', (_name, setup) => {
    const code = worldCode(setup);
    expect(code.startsWith(WORLD_PREFIX)).toBe(true);
    expect(code).toMatch(/^CAMW1:[A-Za-z0-9_-]+$/); // nothing a link's fragment or a chat message would mangle
    const back = readWorldCode(code);
    expect(back).toEqual(worldOf(setup));
    // what comes back is a set-up the game takes as it is, and writes as the same code
    expect(checkSetup(back)).toEqual(back);
    expect(worldCode(back)).toBe(code);
  });

  it('is short: a plain world is a couple of dozen characters, a planet of a kind a few more', () => {
    expect(worldCode({ worldSeed: 48213, ecosystem: 'standard' }).length).toBeLessThan(30);
    expect(worldCode({ worldSeed: 48213, ecosystem: 'sparse', planet: { ...PLANET_PRESETS[1].design }, capacity: 600, scenario: 'across' }).length).toBeLessThan(90);
  });

  it('carries the world and nothing else', () => {
    // a scenario brings its own cast: one chosen beside it is not the world's
    expect(worldOf({ worldSeed: 3, ecosystem: 'sparse', cast: OWN_CAST, scenario: 'ice-age' })).toEqual({ worldSeed: 3, ecosystem: 'standard', scenario: 'ice-age' });
    // a cast that is an ecosystem's own is that ecosystem
    expect(worldOf({ worldSeed: 3, ecosystem: 'standard', cast: castOf('sparse') })).toEqual({ worldSeed: 3, ecosystem: 'sparse' });
    expect(worldOf({ worldSeed: 3, ecosystem: 'standard', cast: [] })).toEqual({ worldSeed: 3, ecosystem: 'empty' });
    // the week's challenge is the same world, sent as a game of one's own
    const c = thisWeek(new Date(Date.UTC(2026, 11, 4)));
    const sent = readWorldCode(worldCode({ worldSeed: c.seed, ecosystem: 'standard', scenario: c.scenario, challenge: c.week, ...(c.planet ? { planet: c.planet } : {}) }));
    expect(sent.challenge).toBeUndefined();
    expect(sent.scenario).toBe(c.scenario);
    expect(sent.worldSeed).toBe(c.seed);
  });

  it('a pasted founder travels whole, in the one form this build writes', () => {
    const back = readWorldCode(worldCode({ worldSeed: 9, ecosystem: 'standard', cast: OWN_CAST }));
    expect(back.cast![2].genome).toBe(PASTED);
    expect(decodeGenome(back.cast![2].genome!)).toEqual(genomeOfMorphotype(11, 'otter'));
    // a label that is no kind at all is worked out again from the body, never sent on as it is
    const odd = worldOf({ worldSeed: 9, ecosystem: 'standard', cast: [{ kind: 'not a kind', count: 2, look: 0, genome: PASTED }] });
    expect(MORPHOTYPE_IDS).toContain(odd.cast![0].kind);
  });

  it('makes the same world: the valley a code opens holds the same life as the one it was made from', () => {
    const setup: GameSetup = { worldSeed: 777, ecosystem: 'standard', cast: OWN_CAST, capacity: 330 };
    const a = worldFromSetup(setup);
    populate(a, null, setup);
    const sent = readWorldCode(worldCode(setup));
    const b = worldFromSetup(sent);
    populate(b, null, sent);
    expect(a.creatures.length).toBe(19);
    expect(saveWorld(b)).toBe(saveWorld(a));
  });
});

describe('a code that is not a world', () => {
  const refused = (code: string): string => {
    try {
      readWorldCode(code);
    } catch (e) {
      return e instanceof Error ? e.message : 'not an Error';
    }
    return 'read';
  };

  it('says what is wrong, in words a player can read', () => {
    expect(refused('hello')).toMatch(/not a world link/);
    expect(refused(PASTED)).toMatch(/not a world link/); // a creature is not a world
    expect(refused('CAMW2:eyJzIjoxfQ')).toMatch(/another version/);
    expect(refused('CAMW1:')).toMatch(/cut short or mistyped/);
    expect(refused('CAMW1:eyJzIjox')).toMatch(/cut short or mistyped/);
    expect(refused(codeOf([1, 2, 3]))).toMatch(/holds no world/);
    expect(refused(codeOf({ e: 'sparse' }))).toMatch(/holds no world/);
    expect(refused(codeOf({ s: 1, e: 'crowded' }))).toMatch(/wildlife/);
  });

  it('refuses what this build does not have, rather than opening some other world', () => {
    expect(refused(codeOf({ s: 1, g: 'the-flood' }))).toMatch(/a scenario this version of the game does not have/);
    expect(refused(codeOf({ s: 1, g: 7 }))).toMatch(/a scenario/);
    expect(refused(codeOf({ s: 1, p: 'ringworld' }))).toMatch(/a kind of planet/);
    expect(refused(codeOf({ s: 1, c: [['gryphon', 4, 0]] }))).toMatch(/a kind of animal/);
    // a planet's scenario with no planet under it
    expect(refused(codeOf({ s: 1, g: 'across' }))).toMatch(/played on a planet/);
  });

  it('refuses a damaged cast, founder, planet or size', () => {
    expect(refused(codeOf({ s: 1, c: 'everyone' }))).toMatch(/cast/);
    expect(refused(codeOf({ s: 1, c: [['rodent', 4]] }))).toMatch(/cast/);
    expect(refused(codeOf({ s: 1, c: [{ kind: 'rodent', count: 4, look: 0 }] }))).toMatch(/cast/);
    expect(refused(codeOf({ s: 1, c: Array.from({ length: 25 }, () => ['rodent', 1, 0]) }))).toMatch(/cast/);
    expect(refused(codeOf({ s: 1, c: [['otter', 4, 0, { version: 2 }]] }))).toMatch(/founders is unreadable/);
    expect(refused(codeOf({ s: 1, p: [300, 30, 0.6] }))).toMatch(/planet is unreadable/);
    expect(refused(codeOf({ s: 1, p: [300, 30, 0.6, 0.45, 0.5, 0, 0, 0.5, 'wide'] }))).toMatch(/planet is unreadable/);
    expect(refused(codeOf({ s: 1, n: 200 }))).toMatch(/no valley holds 200 animals/);
    expect(refused(codeOf({ s: 1, n: 1200 }))).toMatch(/no valley holds 1200 animals/); // a planet's size, in a valley
    expect(refused(codeOf({ s: 1, n: 'many' }))).toMatch(/size is unreadable/);
    expect(refused(`CAMW1:${'A'.repeat(600_001)}`)).toMatch(/far too long/);
  });

  it('brings numbers out of range inside it, as a creature string’s are', () => {
    expect(readWorldCode(codeOf({ s: -5.7 })).worldSeed).toBe(5);
    expect(readWorldCode(codeOf({ s: 1e300 })).worldSeed).toBeLessThanOrEqual(0xffffffff);
    const cast = readWorldCode(codeOf({ s: 1, c: [['rodent', 1e9, -3.2], ['felid', -4, 2]] })).cast!;
    expect(cast).toEqual([{ kind: 'rodent', count: CAST_COUNT, look: 3 }, { kind: 'felid', count: 1, look: 2 }]);
    const planet = readWorldCode(codeOf({ s: 1, p: [1e9, -1e9, 0.612, 0.45, 0.5, 0, 0, 0.5, 0.25] })).planet!;
    expect(planet.radius).toBe(DESIGN_RANGES.radius.max);
    expect(planet.relief).toBe(DESIGN_RANGES.relief.min);
    expect(planet.land).toBe(0.6);
    // the fewest a world holds is what one holds unsaid
    expect(readWorldCode(codeOf({ s: 1, n: CAPACITIES[0] })).capacity).toBeUndefined();
    expect(readWorldCode(codeOf({ s: 1, p: 'earthlike', n: PLANET_CAPS[3] })).capacity).toBe(1200);
  });

  it('survives anything typed: only ever a world or a readable refusal', () => {
    const rnd = mulberry32(20261204);
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
    const junk = (depth: number): unknown => {
      const r = rnd();
      if (depth > 3 || r < 0.3) return pick([0, -1, 1e21, NaN, null, true, '', 'rodent', 'across', 'earthlike', 165, 600, 1200, 0.5, '__proto__']);
      if (r < 0.65) return Array.from({ length: Math.floor(rnd() * 5) }, () => junk(depth + 1));
      return Object.fromEntries(Array.from({ length: Math.floor(rnd() * 5) }, () => [pick(['s', 'e', 'c', 'n', 'g', 'p', 'x', '__proto__']), junk(depth + 1)]));
    };
    let read = 0;
    for (let i = 0; i < 3000; i++) {
      const wire = rnd() < 0.5 ? { s: Math.floor(rnd() * 1e6), ...(junk(1) as object) } : junk(0);
      let back: GameSetup;
      try {
        back = readWorldCode(codeOf(wire));
      } catch (e) {
        expect(e).toBeInstanceOf(Error);
        expect((e as Error).message).toMatch(/^(This world|That is not a world link)/);
        continue;
      }
      read++;
      expect(checkSetup(back)).toEqual(back);
      expect(readWorldCode(worldCode(back))).toEqual(back);
    }
    expect(read).toBeGreaterThan(100);
    // and raw characters, never decoded as anything
    for (let i = 0; i < 500; i++) {
      const text = Array.from({ length: Math.floor(rnd() * 60) }, () => String.fromCharCode(32 + Math.floor(rnd() * 95))).join('');
      expect(() => {
        try {
          readWorldCode(`CAMW1:${text}`);
        } catch (e) {
          if (!(e instanceof Error) || !/^(This world|That is not a world link)/.test(e.message)) throw e;
        }
      }).not.toThrow();
    }
  });

  it('holds every slider of a design to its step, so a hand-written planet is one the designer could make', () => {
    const rnd = mulberry32(8);
    for (let i = 0; i < 200; i++) {
      const values = DESIGN_KEYS.map((k) => DESIGN_RANGES[k].min + (rnd() * 1.4 - 0.2) * (DESIGN_RANGES[k].max - DESIGN_RANGES[k].min));
      const planet = readWorldCode(codeOf({ s: i, p: values })).planet!;
      DESIGN_KEYS.forEach((k, j) => expect(planet[k]).toBe(onStep(k, values[j])));
    }
  });
});

describe('a world as a link', () => {
  const setup: GameSetup = { worldSeed: 48213, ecosystem: 'sparse', capacity: 330 };
  const code = worldCode(setup);

  it('is the page’s address with the code as its fragment, whatever the page was opened with', () => {
    expect(worldLink(setup, 'https://example.org/cambrian/')).toBe(`https://example.org/cambrian/#${LINK_KEY}=${code}`);
    expect(worldLink(setup, 'http://localhost:5180/?world=1&seed=7#w=CAMW1:old')).toBe(`http://localhost:5180/#w=${code}`);
    expect(worldLink(setup, 'https://example.org/play/index.html#top')).toBe(`https://example.org/play/index.html#w=${code}`);
  });

  it('is found in a link, a fragment, a bare code or a message', () => {
    expect(findWorldCode(`https://example.org/cambrian/#w=${code}`)).toBe(code);
    expect(findWorldCode(`#w=${code}`)).toBe(code);
    expect(findWorldCode(`  ${code}\n`)).toBe(code);
    expect(findWorldCode(`try this one: https://example.org/#w=${code} (it has otters)`)).toBe(code);
    expect(findWorldCode(`https://example.org/#w=${code.replace(':', '%3A')}`)).toBe(code);
    expect(findWorldCode('https://example.org/cambrian/')).toBeNull();
    expect(findWorldCode('')).toBeNull();
    expect(findWorldCode(PASTED)).toBeNull();
  });

  it('reads the world out of whatever was pasted: null for no code at all, a refusal for a bad one', () => {
    expect(readWorldLink(`https://example.org/cambrian/#w=${code}`)).toEqual(worldOf(setup));
    expect(readWorldLink('https://example.org/cambrian/')).toBeNull();
    expect(() => readWorldLink('https://example.org/#w=CAMW1:eyJzIjox')).toThrow(/damaged/);
  });

  it('knows an address only this computer can open', () => {
    for (const at of ['http://localhost:5180/', 'http://localhost/', 'https://127.0.0.1:8443/play/', 'http://[::1]:5173/', 'file:///C:/games/cambrian/index.html', 'http://cambrian.localhost:3000/']) expect(onlyHere(at)).toBe(true);
    for (const at of ['https://example.org/cambrian/', 'http://192.168.1.20:5180/', 'https://localhost.example.org/', 'https://example.org/localhost/']) expect(onlyHere(at)).toBe(false);
  });
});

describe('a world in words', () => {
  it('says the place first, then the seed, the wildlife and the room', () => {
    expect(worldFacts({ worldSeed: 48213, ecosystem: 'standard' })).toEqual(['A valley', 'seed 48213', 'lively wildlife', 'room for 165']);
    expect(worldFacts({ worldSeed: 7, ecosystem: 'empty', capacity: 600 })).toEqual(['A valley', 'seed 7', 'no wildlife of its own', 'room for 600']);
    expect(worldFacts({ worldSeed: 7, ecosystem: 'standard', cast: OWN_CAST })).toEqual(['A valley', 'seed 7', 'a cast of its own (3 kinds, 19 animals)', 'room for 165']);
    expect(worldFacts({ worldSeed: 7, ecosystem: 'standard', cast: [{ kind: 'rodent', count: 2, look: 0 }] })[2]).toBe('a cast of its own (1 kind, 2 animals)');
    expect(worldFacts({ worldSeed: 99, ecosystem: 'sparse', planet: { ...PLANET_PRESETS[1].design }, capacity: 1200 })).toEqual(['A planet (Archipelago)', 'seed 99', 'sparse wildlife', 'room for 1200']);
    expect(worldFacts({ worldSeed: 31, ecosystem: 'standard', planet: OWN_PLANET })[0]).toBe('A planet of its own design');
  });

  it('names a scenario, which brings its own cast', () => {
    expect(worldFacts({ worldSeed: 5, ecosystem: 'sparse', scenario: 'ice-age' })).toEqual(['“Through the ice age”, in a valley', 'seed 5', 'room for 165']);
    expect(worldFacts({ worldSeed: 5, ecosystem: 'standard', scenario: 'across', planet: { ...PLANET_PRESETS[1].design }, capacity: 600 })[0]).toBe('“Across the water”, on a planet (Archipelago)');
  });
});
