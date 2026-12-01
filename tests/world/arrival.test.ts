/**
 * Coming down to the ground among animals: their bodies made ready before they are drawn whole (admit.ts,
 * skinQueue.ts), a wing laid to its flank a slice at a time, and a planet's seasons worked out once for each
 * change in them.
 */
import { describe, expect, it } from 'vitest';
import { grow, type Phenotype } from '../../src/engine/grow';
import { genomeOfMorphotype } from '../../src/engine/random';
import { admit, ADMIT_MOST, type Near } from '../../src/world/admit';
import { bodyReady, prepareBodies, prepareNext } from '../../src/world/skinQueue';
import { builtWings, prebuildWing, wingsBuilt } from '../../src/viewer/CreatureMesh';
import { hasRigTemplate } from '../../src/viewer/rig';
import { createPlanet } from '../../src/sim/world';
import { startEvent } from '../../src/sim/levers';
import type { PlanetSurface } from '../../src/sim/planetSurface';

const body = (kind: string, seed: number) => grow(genomeOfMorphotype(seed, kind));
/** take steps toward making them ready, each as small as it comes (`over` says the time is up at once) */
function readyAll(ps: Phenotype[], most = 2000): number {
  prepareBodies('near', [...ps]);
  let steps = 0;
  while (!ps.every(bodyReady) && steps < most && prepareNext(() => true)) steps++;
  return steps;
}

describe('bodies made ready before they are drawn whole', () => {
  it('a body is ready once its rig’s template, its wings and a skin are made; the queue makes them a step at a time, nearest first', () => {
    const a = body('bird', 301), b = body('bird', 302);
    expect(bodyReady(a)).toBe(false);
    prepareBodies('near', [a, b]);
    let steps = 0;
    while (!bodyReady(a) && steps < 2000) {
      prepareNext(() => true);
      steps++;
    }
    expect(bodyReady(a)).toBe(true);
    expect(hasRigTemplate(a) && wingsBuilt(a)).toBe(true);
    // (not in one go: the template, each wing in slices, then the skin)
    expect(steps).toBeGreaterThan(4);
    // the nearer first: the second waits its turn
    expect(bodyReady(b)).toBe(false);
    while (!bodyReady(b) && steps < 4000) {
      prepareNext(() => true);
      steps++;
    }
    expect(bodyReady(b)).toBe(true);
    expect(prepareNext()).toBe(false); // (nothing left to make)
  });

  it('a wing laid to its flank in slices is the very wing laid all at once', () => {
    const g = genomeOfMorphotype(303, 'bird');
    const sliced = grow(g), whole = grow(g); // (the same body twice: each its own wings)
    let slices = 0;
    while (!wingsBuilt(sliced) && prebuildWing(sliced, () => true)) slices++;
    while (!wingsBuilt(whole) && prebuildWing(whole, () => false));
    const a = builtWings(sliced), b = builtWings(whole);
    expect(a.length).toBeGreaterThan(0);
    expect(slices).toBeGreaterThan(a.length); // (each wing took more than one slice)
    expect(a.length).toBe(b.length);
    a.forEach((geo, i) => expect(Array.from(geo.getAttribute('position').array)).toEqual(Array.from(b[i].getAttribute('position').array)));
  });

  it('a wingless body is ready without wings to make', () => {
    const r = body('rodent', 304);
    expect(wingsBuilt(r)).toBe(true);
    readyAll([r]);
    expect(bodyReady(r)).toBe(true);
  });
});

describe('who is drawn whole', () => {
  it('those drawn whole stay; the one selected comes at once; the ready a few at a time; the rest wait, queued', () => {
    const ready = Array.from({ length: ADMIT_MOST + 2 }, (_, i) => body('rodent', 320 + i));
    readyAll(ready);
    const waiting = body('ungulate', 340), picked = body('ungulate', 341), already = body('ungulate', 342);
    const near: Near[] = [
      { id: 1, p: already },
      ...ready.map((p, i) => ({ id: 10 + i, p })),
      { id: 2, p: waiting },
      { id: 3, p: picked },
    ];
    const shown = new Set([1]);
    const first = admit(near, shown, 3);
    // the one drawn whole stays (ready or not), the one selected comes in unready, and ADMIT_MOST of the ready
    expect(first.has(1)).toBe(true);
    expect(first.has(3)).toBe(true);
    expect(ready.filter((_, i) => first.has(10 + i)).length).toBe(ADMIT_MOST);
    expect(first.has(2)).toBe(false);
    // the next frame, the rest of the ready
    const second = admit(near, first, 3);
    expect(ready.every((_, i) => second.has(10 + i))).toBe(true);
    expect(second.has(2)).toBe(false);
    // …and the unready one is being made ready: once it is, it comes in
    readyAll([waiting]);
    const third = admit(near, second, 3);
    expect(third.has(2)).toBe(true);
    // nothing changed: the same set back
    expect(admit(near, third, 3)).toBe(third);
    // one gone out of reach is a marker again
    expect(admit(near.filter((x) => x.id !== 1), third, 3).has(1)).toBe(false);
  });
});

describe('a planet’s seasons', () => {
  it('are worked out again for a change in the levers, not for a copy of the levers (the page gets one with every frame)', () => {
    const w = createPlanet({ seed: 23, radius: 120, relief: 20, land: 0.5 }, 165);
    const S = w.surface as PlanetSurface;
    const now = S.seasonsNow!(w);
    now.grass[0] = -1; // (a mark: worked out again, it is overwritten)
    w.levers = { ...w.levers, events: w.levers.events.map((e) => ({ ...e })) };
    expect(S.seasonsNow!(w).grass[0]).toBe(-1);
    startEvent(w, 'ice-age');
    w.levers = { ...w.levers, events: w.levers.events.map((e) => ({ ...e })) };
    expect(S.seasonsNow!(w).grass[0]).not.toBe(-1);
  });
});
