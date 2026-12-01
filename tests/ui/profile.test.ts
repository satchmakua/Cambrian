import { describe, expect, it } from 'vitest';
import { buy, checkProfile, countKey, earn, emptyProfile, FREE, insightOf, isOpen, parseProfile, recordResult, serializeProfile, UNLOCKS, type Profile } from '../../src/ui/profile';
import { DISCOVERIES, discoveryById } from '../../src/sim/discoveries';
import { MORPHOTYPE_IDS } from '../../src/engine/random';
import { PLANET_PRESETS } from '../../src/sim/planetDesign';
import { SCENARIOS } from '../../src/sim/scenarios';
import { challengeOf, readResult, resultCode, weekOf, better, thisWeek } from '../../src/ui/challenge';
import { checkSetup } from '../../src/ui/saves';

const flight = { id: 'flight', t: 4321.25, text: 'the ungulate α flies: its line never could' };
const at = (seed = 7, extra: Partial<{ doubled: boolean; god: boolean }> = {}) => ({ seed, doubled: false, god: false, now: 1000, ...extra });

describe('the profile’s unlocks', () => {
  it('names everything once, and every kind, planet and scenario is either free or for sale', () => {
    const ids = UNLOCKS.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of MORPHOTYPE_IDS) expect(FREE.kind.includes(k) !== UNLOCKS.some((u) => u.kind === 'kind' && u.ref === k)).toBe(true);
    for (const p of PLANET_PRESETS) expect(FREE.planet.includes(p.id) !== UNLOCKS.some((u) => u.kind === 'planet' && u.ref === p.id)).toBe(true);
    for (const s of SCENARIOS) expect(FREE.scenario.includes(s.id) !== UNLOCKS.some((u) => u.kind === 'scenario' && u.ref === s.id)).toBe(true);
  });

  it('a fresh profile sees only the starting kinds, the Earthlike planet and the first scenario', () => {
    const p = emptyProfile();
    expect(MORPHOTYPE_IDS.filter((k) => isOpen(p, 'kind', k))).toEqual(MORPHOTYPE_IDS.filter((k) => FREE.kind.includes(k)));
    expect(MORPHOTYPE_IDS.filter((k) => isOpen(p, 'kind', k))).toHaveLength(10);
    expect(PLANET_PRESETS.filter((d) => isOpen(p, 'planet', d.id)).map((d) => d.id)).toEqual(['earthlike']);
    expect(SCENARIOS.filter((s) => isOpen(p, 'scenario', s.id)).map((s) => s.id)).toEqual(['three-levels']);
    expect(isOpen(p, 'extremes', 'extremes')).toBe(false);
    // (…and the sandbox opens it all)
    const sb = { ...p, sandbox: true };
    expect(MORPHOTYPE_IDS.every((k) => isOpen(sb, 'kind', k))).toBe(true);
  });

  it('insight is spent on an unlock once, and never below nothing', () => {
    const p: Profile = { ...emptyProfile(), earned: 3 };
    expect(buy(p, 'kind:dragon')).not.toBeNull();
    expect(buy(p, 'kind:nonesuch')).toBeNull();
    const q = buy(p, 'kind:ursid')!;
    expect(insightOf(q)).toBe(2);
    expect(isOpen(q, 'kind', 'ursid')).toBe(true);
    expect(buy(q, 'kind:ursid')).toBeNull();
    const r = buy(buy(q, 'kind:lizard')!, 'kind:primate')!;
    expect(insightOf(r)).toBe(0);
    expect(buy(r, 'kind:raptor')).toBeNull();
  });
});

describe('earning insight', () => {
  it('a discovery earns its worth the first time, half after, double in a challenge, nothing in god mode', () => {
    const worth = discoveryById('flight')!.insight;
    const a = earn(emptyProfile(), flight, at())!;
    expect(a.first).toBe(true);
    expect(a.gained).toBe(worth);
    expect(a.profile.codex.flight).toEqual({ first: 1000, text: flight.text, times: 1 });
    const b = earn(a.profile, { ...flight, t: 9000 }, at(8, { doubled: true }))!;
    expect(b.first).toBe(false);
    expect(b.gained).toBe(2 * Math.ceil(worth / 2));
    expect(b.profile.codex.flight.times).toBe(2);
    const c = earn(b.profile, { ...flight, t: 12000 }, at(9, { god: true }))!;
    expect(c.gained).toBe(0);
    expect(c.profile.codex.flight.times).toBe(3);
  });

  it('counts a discovery once: a game played back, or a valley replayed from its seed, earns nothing twice', () => {
    const a = earn(emptyProfile(), flight, at())!;
    expect(earn(a.profile, flight, at())).toBeNull();
    expect(earn(a.profile, { ...flight, t: flight.t + 0.2 }, at())).toBeNull();
    expect(earn(a.profile, flight, at(8))).not.toBeNull();
    expect(a.profile.counted).toEqual([countKey(7, flight)]);
    expect(earn(emptyProfile(), { ...flight, id: 'nonesuch' }, at())).toBeNull();
  });

  it('every discovery is worth something to the codex', () => {
    let p = emptyProfile();
    DISCOVERIES.forEach((d, i) => (p = earn(p, { id: d.id, t: i, text: d.title }, at())!.profile));
    expect(p.earned).toBe(DISCOVERIES.reduce((n, d) => n + d.insight, 0));
    expect(Object.keys(p.codex)).toHaveLength(DISCOVERIES.length);
  });
});

describe('the profile read back', () => {
  it('a profile survives its own file, and a damaged one is mended field by field', () => {
    const p = buy({ ...earn(emptyProfile(), flight, at())!.profile, sandbox: true }, 'kind:ursid')!;
    expect(parseProfile(serializeProfile(p))).toEqual(p);
    expect(() => parseProfile('{nope')).toThrow(/valid JSON/);
    expect(() => parseProfile('{"format":"other"}')).toThrow(/Not a Cambrian profile/);
    const bad = checkProfile({ earned: -5, spent: 99, codex: { flight: 'x', nonesuch: { first: 1, text: 'a', times: 1 } }, unlocked: ['kind:ursid', 'kind:ursid', 'bogus', 4], counted: [1, 'a'], sandbox: 'yes' });
    // (a profile from before the guided game was, is a player's who has played: theirs is done)
    expect(bad).toEqual({ earned: 0, spent: 0, codex: {}, counted: ['a'], unlocked: ['kind:ursid'], sandbox: false, results: {}, guide: 'done' });
    expect(checkProfile(null)).toEqual(emptyProfile());
  });
});

describe('the weekly challenge', () => {
  it('reads the ISO week from the date', () => {
    expect(weekOf(new Date(Date.UTC(2026, 10, 28)))).toBe('2026-W48');
    expect(weekOf(new Date(Date.UTC(2021, 0, 3)))).toBe('2020-W53');
    expect(weekOf(new Date(Date.UTC(2024, 11, 30)))).toBe('2025-W01');
  });

  it('is the same for everyone that week, a scenario on a seed, and a different one the next', () => {
    const a = challengeOf('2026-W48')!;
    expect(challengeOf('2026-W48')).toEqual(a);
    expect(a.seed).toBeGreaterThan(0);
    expect(SCENARIOS.some((s) => s.id === a.scenario)).toBe(true);
    const b = challengeOf('2026-W49')!;
    expect(b.scenario).not.toBe(a.scenario);
    expect(challengeOf('soon')).toBeNull();
    // (a planet's scenario comes with its planet; and a week's set-up reads back as itself)
    for (let w = 40; w < 50; w++) {
      const c = challengeOf(`2026-W${w}`)!;
      const planetOnly = SCENARIOS.find((s) => s.id === c.scenario)!.planetOnly === true;
      expect(!!c.planet).toBe(planetOnly);
      const setup = { worldSeed: c.seed, ecosystem: 'standard' as const, scenario: c.scenario, challenge: c.week, ...(c.planet ? { planet: c.planet } : {}) };
      expect(checkSetup(setup)).toEqual(setup);
    }
    expect(thisWeek(new Date(Date.UTC(2026, 10, 28))).week).toBe('2026-W48');
  });

  it('gives a result code two players can compare, which a typo spoils', () => {
    const r = { week: '2026-W48', scenario: 'three-levels', won: true, day: 1212, found: 7 };
    const code = resultCode(r);
    expect(readResult(code)).toEqual(r);
    expect(readResult(code.replace('1212', '1211'))).toBeNull();
    expect(readResult('hello')).toBeNull();
    const sooner = { ...r, day: 1100 }, lost = { ...r, won: false, day: 2000 };
    expect(better(sooner, r)).toBe(1);
    expect(better(lost, r)).toBe(-1);
    expect(better(r, r)).toBe(0);
    // (the profile keeps each week's best)
    let p = recordResult(emptyProfile(), resultCode(r));
    p = recordResult(p, resultCode(lost));
    expect(p.results['2026-W48']).toBe(resultCode(r));
    p = recordResult(p, resultCode(sooner));
    expect(p.results['2026-W48']).toBe(resultCode(sooner));
    expect(checkProfile(JSON.parse(serializeProfile(p))).results).toEqual(p.results);
    expect(checkProfile({ results: { '2026-W47': resultCode(r), x: 'y' } }).results).toEqual({});
  });

  it('a set-up only claims a week with a scenario to play', () => {
    expect(checkSetup({ worldSeed: 4, ecosystem: 'standard', challenge: '2026-W48' }).challenge).toBeUndefined();
    expect(checkSetup({ worldSeed: 4, ecosystem: 'standard', scenario: 'three-levels', challenge: 'W48' }).challenge).toBeUndefined();
  });
});
