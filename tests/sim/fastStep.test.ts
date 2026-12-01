import { describe, expect, it } from 'vitest';
import { createPlanet, createWorld, release, stepWorld, DAY_LENGTH, STEP, type World } from '../../src/sim/world';
import { loadWorld, saveWorld } from '../../src/sim/persist';
import { FAST_STEP, runFor } from '../../src/sim/fastForward';
import { setSea } from '../../src/sim/levers';
import { populateCast } from '../../src/sim/cast';
import { preysOn } from '../../src/sim/behaviour';
import { genomeOfMorphotype } from '../../src/engine/random';

const g = (kind: string, seed = 5) => genomeOfMorphotype(seed, kind);
const run = (w: World, seconds: number, dt: number) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) stepWorld(w, dt);
};

describe('a fast pass of time', () => {
  it('covers the span asked for, in a quarter of the steps, and comes out the same each time', () => {
    const w = createWorld(8);
    populateCast(w, 'sparse');
    const saved = saveWorld(w);
    const a = loadWorld(saved), b = loadWorld(saved);
    const t0 = a.time, n0 = a.stepCount;
    runFor(a, DAY_LENGTH, undefined, undefined, undefined, FAST_STEP);
    expect(a.time - t0).toBeCloseTo(DAY_LENGTH, 6);
    expect(a.stepCount - n0).toBe(DAY_LENGTH / FAST_STEP);
    runFor(b, DAY_LENGTH, undefined, undefined, undefined, FAST_STEP);
    expect(saveWorld(b)).toBe(saveWorld(a));
    // (and it is not the full pass: it is less exact)
    const c = loadWorld(saved);
    runFor(c, DAY_LENGTH);
    expect(saveWorld(c)).not.toBe(saveWorld(a));
  });

  it('keeps the world’s rates by its own clock: a body ages, burns and tires as fast a second', () => {
    for (const kind of ['rodent', 'ungulate', 'felid']) {
      const at = (dt: number) => {
        const w = createWorld(12);
        const [c] = release(w, g(kind), 1);
        // (asleep, and left so: the same body, doing the same thing, at either step)
        c.action = 'sleep';
        c.decideIn = 1e9;
        const e0 = c.energy, f0 = c.fatigue, a0 = c.age;
        run(w, 60, dt);
        return { age: c.age - a0, burn: e0 - c.energy, rest: f0 - c.fatigue };
      };
      const full = at(STEP), fast = at(FAST_STEP);
      expect(fast.age).toBeCloseTo(full.age, 6);
      expect(fast.burn).toBeCloseTo(full.burn, 3);
      expect(fast.rest).toBeCloseTo(full.rest, 4);
    }
  });

  it('still hunts: a hungry cat among rodents kills at either step, in about the same time', () => {
    const firstKill = (seed: number, dt: number) => {
      const w = createWorld(seed);
      const [cat] = release(w, g('felid', seed), 1);
      const prey = release(w, g('rodent', seed), 5, { x: cat.x, z: cat.z });
      expect(preysOn(cat, prey[0])).toBe(true);
      cat.energy = cat.traits.maxEnergy * 0.3;
      cat.fatigue = 0;
      for (const p of prey) p.fatigue = 0;
      for (let t = 0; t < 240; t += dt) {
        stepWorld(w, dt);
        if (w.tally.kills > 0) return t;
      }
      return Infinity;
    };
    const seeds = [3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
    const full = seeds.map((s) => firstKill(s, STEP));
    const fast = seeds.map((s) => firstKill(s, FAST_STEP));
    // Every cat made its kill at both steps, the fast ones as soon (by the median) as the full ones, near
    // enough. (Reckoned coarsely, without the chase stepped finely, the median kill came a third later; on
    // thirty seeds, 16.1 s at full detail, 16.6 fast, 21.2 fast and coarse.)
    expect(full.every(Number.isFinite)).toBe(true);
    expect(fast.every(Number.isFinite)).toBe(true);
    expect(median(fast)).toBeLessThan(median(full) * 1.35);
    expect(median(fast)).toBeGreaterThan(median(full) * 0.65);
  });

  it('moves a planet’s sea as far a second as the full step does', () => {
    const sea = (dt: number) => {
      const w = createPlanet({ seed: 23, radius: 120, relief: 20, land: 0.5 }, 165);
      setSea(w, -1);
      run(w, DAY_LENGTH / 2, dt);
      return w.levers.seaNow!;
    };
    const full = sea(STEP), fast = sea(FAST_STEP);
    expect(full).toBeLessThan(0);
    expect(fast).toBeCloseTo(full, 6);
  });

  it('a valley’s days come out about the same: as many alive, born and dead, on several seeds', () => {
    const day = (seed: number, dt: number) => {
      const w = createWorld(seed);
      populateCast(w, 'standard');
      run(w, 2 * DAY_LENGTH, dt);
      return { alive: w.creatures.length, born: w.tally.births, died: w.tally.kills + w.tally.starvation + w.tally.oldAge };
    };
    const seeds = [21, 22, 23];
    const sum = (dt: number) => seeds.map((s) => day(s, dt)).reduce((a, b) => ({ alive: a.alive + b.alive, born: a.born + b.born, died: a.died + b.died }));
    const full = sum(STEP), fast = sum(FAST_STEP);
    for (const k of ['alive', 'born', 'died'] as const) {
      expect(fast[k]).toBeGreaterThan(full[k] * 0.8);
      expect(fast[k]).toBeLessThan(full[k] * 1.25);
    }
  }, 60_000);
});
