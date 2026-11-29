import { afterEach, describe, expect, it } from 'vitest';
import { createWorld, release, stepWorld, STEP, DAY_LENGTH, bodyOf, type World, type Creature } from '../../src/sim/world';
import { saveWorld, loadWorld } from '../../src/sim/persist';
import { genomeOfMorphotype } from '../../src/engine/random';
import { decodeGenome, encodeGenome } from '../../src/engine/share';
import { TEMPER_KEYS, type Genome, type Temper } from '../../src/engine/genome';
import { descriptorOf } from '../../src/sim/model';
import { spawn, spawnPoint } from '../../src/sim/population';
import { broodOf, HEAD_START, inherited, NEUTRAL, TEMPER, TEMPER_SIGMA, temperOf, temperMoves, temperWords, wakingDay } from '../../src/sim/temper';

const run = (w: World, seconds: number) => {
  for (let i = 0; i < seconds / STEP; i++) stepWorld(w);
};
function living(seed: number, temper?: Temper): World {
  const w = createWorld(seed);
  const kinds: [string, number][] = [['rodent', 8], ['ungulate', 6], ['bird', 6], ['fish', 7], ['canid', 3], ['felid', 2]];
  kinds.forEach(([kind, n], i) => {
    const g = genomeOfMorphotype(seed * 97 + i * 13, kind);
    release(w, temper ? { ...g, temper: { ...temper } } : g, n, undefined, kind);
  });
  return w;
}
const T = (o: Partial<Temper>): Temper => ({ ...NEUTRAL, ...o });
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

afterEach(() => {
  TEMPER.on = true;
});

describe('a temperament in the genome', () => {
  it('travels in a creature string; one written without it comes back without it', () => {
    const g = genomeOfMorphotype(5, 'felid');
    expect(g.temper).toBeUndefined();
    const s = encodeGenome(g);
    expect(decodeGenome(s).temper).toBeUndefined();
    expect(encodeGenome(decodeGenome(s))).toBe(s);
    const t = T({ bold: 0.31, herd: -0.2, care: 0.05 });
    const tg = { ...g, temper: t };
    expect(decodeGenome(encodeGenome(tg)).temper).toEqual(t);
    expect(encodeGenome(decodeGenome(encodeGenome(tg)))).toBe(encodeGenome(tg));
    // (a damaged one: out of bounds is brought in, a missing tendency is 0, a wrong shape refused)
    const bad = JSON.parse(JSON.stringify({ ...g, temper: { bold: 7, scav: -3 } })) as Genome;
    expect(decodeGenome(encodeGenome(bad)).temper).toEqual(T({ bold: 1, scav: -1 }));
    expect(() => decodeGenome(encodeGenome({ ...g, temper: 'brave' as unknown as Temper }))).toThrow(/temper/);
  });

  it('changes nothing that grows: genomes that differ only in it are one body', () => {
    const g = genomeOfMorphotype(8, 'ungulate');
    const tg = { ...g, temper: T({ bold: -0.6, roam: 0.4 }) };
    expect(bodyOf(tg).phenotype).toBe(bodyOf(g).phenotype);
    expect(descriptorOf(tg)).toBe(descriptorOf(g));
  });
});

describe('inheriting and varying it', () => {
  it("a young one's is its parents' mean, strayed a little, the same for the same birth", () => {
    const a = { ...genomeOfMorphotype(1, 'rodent'), temper: T({ bold: 0.4, herd: -0.2, scav: 0.9 }) };
    const m = { ...genomeOfMorphotype(2, 'rodent'), temper: T({ bold: -0.2, herd: 0.4, scav: 0.9 }) };
    const kids = Array.from({ length: 4000 }, (_, i) => inherited(a, m, i));
    expect(inherited(a, m, 17)).toEqual(inherited(a, m, 17));
    const bold = kids.map((k) => k.bold), herd = kids.map((k) => k.herd);
    expect(mean(bold)).toBeCloseTo(0.1, 2);
    expect(mean(herd)).toBeCloseTo(0.1, 2);
    const sd = Math.sqrt(mean(bold.map((b) => (b - 0.1) ** 2)));
    expect(sd).toBeGreaterThan(TEMPER_SIGMA * 0.95);
    expect(sd).toBeLessThan(TEMPER_SIGMA * 1.05);
    // (held within its bounds: two parents at 0.9 have young up to 1, never past)
    for (const k of kids) for (const key of TEMPER_KEYS) expect(Math.abs(k[key])).toBeLessThanOrEqual(1);
    expect(Math.max(...kids.map((k) => k.scav))).toBeLessThanOrEqual(1);
    // a budder's young stray from its own
    expect(mean(Array.from({ length: 2000 }, (_, i) => inherited(a, null, i).bold))).toBeCloseTo(0.4, 2);
  });

  it('every birth in a running world gives its young one, and a stock its variety', () => {
    const w = living(6);
    // (the first of a release is the genome itself, the rest its kin, varied)
    expect(w.creatures.filter((c) => !c.genome.temper).length).toBe(6);
    run(w, DAY_LENGTH * 2);
    const born = w.creatures.filter((c) => c.alive && c.generation > 0);
    expect(born.length).toBeGreaterThan(10);
    for (const c of born) expect(c.genome.temper).toBeDefined();
    const bold = w.creatures.filter((c) => c.alive).map((c) => temperOf(c.genome).bold);
    expect(Math.abs(mean(bold))).toBeLessThan(0.1);
    expect(Math.max(...bold) - Math.min(...bold)).toBeGreaterThan(0.15);
  });
});

describe('each tendency at work', () => {
  it('care: a caring line has fewer young, born further along; a careless one more', () => {
    for (const r of [0, 0.3, 0.99]) expect(broodOf(3, 0, r)).toBe(3);
    const rolls = Array.from({ length: 1000 }, (_, i) => (i + 0.5) / 1000);
    expect(mean(rolls.map((r) => broodOf(3, 1, r)))).toBeCloseTo(2, 1);
    expect(mean(rolls.map((r) => broodOf(2, -1, r)))).toBeCloseTo(3, 1);
    expect(Math.min(...rolls.map((r) => broodOf(1, 1, r)))).toBe(1);
    const w = createWorld(3);
    const g = genomeOfMorphotype(4, 'ungulate');
    const [sp] = [release(w, g, 1)[0]].map((c) => w.species.find((s) => s.id === c.species)!);
    const kind = { ...g, temper: T({ care: 1 }) }, careless = { ...g, temper: T({ care: -1 }) };
    const t = bodyOf(g).traits;
    const a = spawn(w, kind, sp, spawnPoint(w, t), false, null);
    const b = spawn(w, careless, sp, spawnPoint(w, t), false, null);
    expect(a.age).toBeCloseTo(HEAD_START * t.maturity, 6);
    expect(a.breedCooldown).toBeCloseTo(t.maturity * (1 - HEAD_START), 6);
    expect(b.age).toBe(0);
  });

  /** A grazer within an idle hunter's sight at half its own sight away, in daylight: does it run? */
  function meets(bold: number): Creature {
    const w = createWorld(11);
    const prey = release(w, { ...genomeOfMorphotype(3, 'rodent'), temper: T({ bold }) }, 1)[0];
    const cat = release(w, genomeOfMorphotype(5, 'felid'), 1)[0];
    w.time = DAY_LENGTH * 0.2;
    cat.energy = cat.traits.maxEnergy; // (fed: it is about its own business)
    cat.action = 'wander';
    cat.decideIn = 99;
    prey.energy = prey.traits.maxEnergy;
    prey.fatigue = 0;
    const sight = prey.traits.vision;
    cat.x = prey.x + sight * 0.5;
    cat.z = prey.z;
    cat.y = prey.y;
    prey.decideIn = 0;
    prey.action = 'wander';
    stepWorld(w);
    return prey;
  }
  it('boldness: a wary body runs from a hunter that a bold one, or one without a temperament, lets come nearer', () => {
    expect(meets(-1).action).toBe('flee');
    expect(meets(0).action).not.toBe('flee');
    expect(meets(1).action).not.toBe('flee');
  });

  /** A hungry hunter with a carcass and a sleeping rodent the same distance off: which does it go for? */
  function choice(scav: number): string {
    const w = createWorld(12);
    const cat = release(w, { ...genomeOfMorphotype(5, 'felid'), temper: T({ scav }) }, 1)[0];
    const prey = release(w, genomeOfMorphotype(3, 'rodent'), 1)[0];
    w.time = DAY_LENGTH * 0.2;
    cat.energy = cat.traits.maxEnergy * 0.3;
    cat.fatigue = 0;
    cat.action = 'wander';
    const d = cat.traits.vision * 0.4;
    Object.assign(prey, { x: cat.x + d, z: cat.z, y: cat.y, action: 'wander', decideIn: 99, energy: prey.traits.maxEnergy });
    w.corpses.push({ id: w.nextId++, x: cat.x - d, z: cat.z, y: cat.y, heading: 0, meat: 40, maxMeat: 40, rot: 100, genome: prey.genome, growth: 1, species: prey.species });
    cat.decideIn = 0;
    stepWorld(w);
    return cat.action;
  }
  it('scavenging against hunting: a scavenger takes the carcass, a hunter the live prey', () => {
    expect(choice(1)).toBe('scavenge');
    expect(choice(-1)).toBe('hunt');
  });

  /** A tired grazer in the late morning: does it go to sleep? */
  function sleepsAt(hours: number, phase: number): boolean {
    const w = createWorld(13);
    const c = release(w, { ...genomeOfMorphotype(3, 'ungulate'), temper: T({ hours }) }, 1)[0];
    w.time = DAY_LENGTH * phase;
    c.energy = c.traits.maxEnergy;
    c.fatigue = 0.7;
    c.decideIn = 0;
    stepWorld(w);
    return c.action === 'sleep';
  }
  it('hours: its waking day moves, earlier or later', () => {
    // (a diurnal body sleeps from dusk, 0.52 of the day, to dawn; its hours move that by up to 0.35 of a day)
    expect(sleepsAt(0, 0.6)).toBe(true);
    expect(sleepsAt(1, 0.6)).toBe(false); // a late riser is still up in the evening…
    expect(sleepsAt(1, 0.05)).toBe(true); // …and asleep after dawn
    expect(sleepsAt(0, 0.05)).toBe(false);
    expect(sleepsAt(-1, 0.45)).toBe(true); // an early riser is abed by the afternoon
    expect(sleepsAt(0, 0.45)).toBe(false);
  });

  it('a temperament of all zeros behaves exactly as none', () => {
    TEMPER.on = false; // (no birth adds one, so the zeros are all there is to differ)
    const a = living(21), b = living(21, NEUTRAL);
    expect(b.creatures.every((c) => !!c.genome.temper)).toBe(true);
    run(a, DAY_LENGTH * 1.5);
    run(b, DAY_LENGTH * 1.5);
    const state = (w: World) => w.creatures.map((c) => [c.id, c.alive, c.action, c.x, c.z, c.energy, c.age].join());
    expect(state(b)).toEqual(state(a));
    expect(b.tally).toEqual(a.tally);
  });
});

describe('selected', () => {
  /** A stock of rodents half wary, half bold (none breeding, so the living are its survivors), a day and a
   *  half among two cats and two dogs or alone: how many of each half are left? */
  function stock(seed: number, hunted: boolean): { wary: number; bold: number } {
    const w = createWorld(seed);
    const them = release(w, genomeOfMorphotype(seed * 31 + 7, 'rodent'), 24, undefined, 'rodent');
    them.forEach((c, i) => {
      c.genome = { ...c.genome, temper: T({ bold: i % 2 ? 1 : -1 }) };
      c.breedCooldown = 1e9;
    });
    if (hunted) (['felid', 'canid'] as const).forEach((k, i) => release(w, genomeOfMorphotype(seed * 53 + i, k), 2, undefined, k));
    run(w, DAY_LENGTH * 1.5);
    const left = them.filter((c) => c.alive);
    const wary = left.filter((c) => temperOf(c.genome).bold < 0).length;
    return { wary, bold: left.length - wary };
  }
  it('a hunted kind grows warier: the hunters take its bold, and its wary are left', () => {
    let wary = 0, bold = 0, killing = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const s = stock(seed, true);
      // (in every valley where the hunters killed at all, fewer of the wary half were taken)
      expect(s.wary).toBeGreaterThanOrEqual(s.bold);
      if (s.wary + s.bold < 24) killing++;
      wary += s.wary;
      bold += s.bold;
    }
    expect(killing).toBeGreaterThanOrEqual(5);
    // (the survivors' mean boldness, from 0 at the start)
    expect((bold - wary) / (bold + wary)).toBeLessThan(-0.1);
    // …and unhunted, nothing takes either half
    for (const seed of [1, 3]) expect(stock(seed, false)).toEqual({ wary: 12, bold: 12 });
  }, 120_000);
});

describe('saved, and loaded', () => {
  it('saves carry every temperament, and its species trends', () => {
    const a = living(7);
    run(a, DAY_LENGTH * 1.5);
    const saved = saveWorld(a);
    const b = loadWorld(saved);
    expect(saveWorld(b)).toBe(saved);
    for (let i = 0; i < a.creatures.length; i++) expect(b.creatures[i].genome.temper).toEqual(a.creatures[i].genome.temper);
    const sp = b.species.find((s) => s.trend.length > 2)!;
    expect(sp.trend.at(-1)!.temper).toHaveLength(TEMPER_KEYS.length);
    run(a, 120);
    run(b, 120);
    expect(saveWorld(b)).toBe(saveWorld(a));
  });

  it("an old save loads with today's behaviour as its genes, and its young take it from there", () => {
    // (a world run with no temperaments saves as one written before there were any)
    TEMPER.on = false;
    const a = living(9);
    run(a, DAY_LENGTH);
    const old = saveWorld(a);
    expect(old).not.toMatch(/temper/);
    TEMPER.on = true;
    const b = loadWorld(old);
    expect(saveWorld(b)).toBe(old);
    for (const c of b.creatures) expect(temperOf(c.genome)).toEqual(NEUTRAL);
    const before = new Set(b.creatures.map((c) => c.id));
    // (eggs laid before the save hatch with the genomes they were laid with: none)
    const laid = new Set(b.eggs.map((e) => e.genome));
    run(b, DAY_LENGTH * 2);
    const young = b.creatures.filter((c) => c.alive && !before.has(c.id) && !laid.has(c.genome));
    expect(young.length).toBeGreaterThan(5);
    for (const c of young) expect(c.genome.temper).toBeDefined();
    for (const k of TEMPER_KEYS) expect(Math.abs(mean(young.map((c) => temperOf(c.genome)[k])))).toBeLessThan(0.1);
  });
});

describe('in words', () => {
  it('names the plain tendencies and the moves since founding', () => {
    expect(temperWords(T({ bold: -0.5, roam: 0.3, scav: 0.8 }), false)).toEqual(['wary', 'ranges far']);
    expect(temperWords(T({ bold: -0.5, roam: 0.3, scav: 0.8 }), true)).toEqual(['scavenges', 'wary', 'ranges far']);
    expect(temperWords(NEUTRAL, true)).toEqual([]);
    expect(temperMoves(NEUTRAL, T({ bold: -0.3, herd: 0.1 }), false)).toEqual(['is warier', 'keeps closer together']);
    expect(wakingDay(false, 0)).toBe('by day');
    expect(wakingDay(true, 0)).toBe('by night');
    expect(wakingDay(false, -1)).toBe('around dawn');
    expect(wakingDay(false, 0.6)).toBe('into the evening');
  });
});
