import { describe, expect, it } from 'vitest';
import { createPlanet, createWorld, release, stepWorld, DAY_LENGTH, STEP, type World } from '../../src/sim/world';
import { mapCell, MAP_H, MAP_W, rangesOf, spreadAt, spreadDaily, spreadFrom, SPREAD_DAYS, SPREAD_H, SPREAD_MAX, SPREAD_W } from '../../src/sim/ranges';
import { loadWorld, saveWorld } from '../../src/sim/persist';
import { applyFrame, frameOf, genomeTable, sentOf } from '../../src/sim/replica';
import { runFor } from '../../src/sim/fastForward';
import { genomeOfMorphotype } from '../../src/engine/random';
import { PLANET_PRESETS, specOf } from '../../src/sim/planetDesign';
import { hueRgb, liveLayers, paintRanges, spreadLayers } from '../../src/world/planet/rangeMap';

const EARTHLIKE = { ...PLANET_PRESETS.find((p) => p.id === 'earthlike')!.design, radius: 200 };
const dawn = (w: World) => {
  w.time = (Math.floor(w.time / DAY_LENGTH) + 1) * DAY_LENGTH - STEP / 2;
  stepWorld(w);
};

/** a planet with a few kinds let go on it */
function planet(seed = 5): World {
  const w = createPlanet(specOf(seed, EARTHLIKE));
  release(w, genomeOfMorphotype(41, 'rodent'), 10, undefined, 'rodent');
  release(w, genomeOfMorphotype(42, 'ungulate'), 8, undefined, 'ungulate');
  release(w, genomeOfMorphotype(43, 'fish'), 8, undefined, 'fish');
  return w;
}

describe('the world’s map', () => {
  it('a planet’s is its longitude and latitude', () => {
    const w = createPlanet(specOf(5, EARTHLIKE));
    const R = 200;
    const near = (a: [number, number], b: [number, number]) => {
      expect(a[0]).toBeCloseTo(b[0], 6);
      expect(a[1]).toBeCloseTo(b[1], 6);
    };
    near(w.surface.mapAt({ x: R, y: 0, z: 0 }), [0, 0.5]);
    // (east is −z: the dev view's ?at=lon,lat)
    near(w.surface.mapAt({ x: 0, y: 0, z: -R }), [0.25, 0.5]);
    near(w.surface.mapAt({ x: -R, y: 0, z: 1e-9 }), [0.5, 0.5]);
    expect(w.surface.mapAt({ x: 0, y: R, z: 0 })[1]).toBeCloseTo(1, 6);
    expect(w.surface.mapAt({ x: 0, y: -R, z: 0 })[1]).toBeCloseTo(0, 6);
  });

  it('a valley’s runs across and along it', () => {
    const w = createWorld(3);
    const [a, b] = [w.surface.mapAt({ x: -1e6, z: -1e6 }), w.surface.mapAt({ x: 1e6, z: 1e6 })];
    expect(a).toEqual([0, 0]);
    expect(b).toEqual([1, 1]);
    expect(w.surface.mapAt({ x: 0, z: 0 })).toEqual([0.5, 0.5]);
  });
});

describe('a range map', () => {
  it('matches the members’ places: each in its species’ cell, and no cell without one', () => {
    for (const w of [planet(), (() => {
      const v = createWorld(4);
      release(v, genomeOfMorphotype(7, 'canid'), 6, undefined, 'canid');
      release(v, genomeOfMorphotype(8, 'bird'), 6, undefined, 'bird');
      return v;
    })()]) {
      runFor(w, DAY_LENGTH / 2);
      const ranges = rangesOf(w);
      const alive = w.creatures.filter((c) => c.alive);
      for (const c of alive) expect(ranges.get(c.species)?.get(mapCell(w.surface, c, MAP_W, MAP_H)) ?? 0).toBeGreaterThan(0);
      for (const [id, cells] of ranges) {
        const ms = alive.filter((c) => c.species === id);
        expect([...cells.values()].reduce((a, b) => a + b, 0)).toBe(ms.length);
        for (const k of cells.keys()) expect(ms.some((c) => mapCell(w.surface, c, MAP_W, MAP_H) === k)).toBe(true);
      }
      expect([...ranges.keys()].sort()).toEqual([...new Set(alive.map((c) => c.species))].sort());
    }
  }, 60_000);

  it('is painted where the members stand, in their species’ colour, and nowhere far from them', () => {
    const w = planet();
    const only = w.species[0];
    const px = new Uint8Array(MAP_W * MAP_H * 4);
    paintRanges(px, liveLayers(w, only.id));
    const mine = w.creatures.filter((c) => c.alive && c.species === only.id);
    const [r, g, b] = hueRgb(only.hue);
    for (const c of mine) {
      const k = mapCell(w.surface, c, MAP_W, MAP_H);
      expect(px[k * 4 + 3]).toBeGreaterThan(40);
      expect(Math.abs(px[k * 4] - r) + Math.abs(px[k * 4 + 1] - g) + Math.abs(px[k * 4 + 2] - b)).toBeLessThan(6);
    }
    // (two cells from any member, nothing: the softening reaches one)
    const near = new Set<number>();
    for (const c of mine) {
      const k = mapCell(w.surface, c, MAP_W, MAP_H), i = k % MAP_W, j = Math.floor(k / MAP_W);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) near.add(Math.min(MAP_H - 1, Math.max(0, j + dj)) * MAP_W + ((i + di + MAP_W) % MAP_W));
    }
    for (let k = 0; k < MAP_W * MAP_H; k++) if (!near.has(k)) expect(px[k * 4 + 3]).toBe(0);
    // every species: as many coloured patches as there are ranges, the census's colours mixed where they meet
    paintRanges(px, liveLayers(w));
    for (const c of w.creatures.filter((x) => x.alive)) expect(px[mapCell(w.surface, c, MAP_W, MAP_H) * 4 + 3]).toBeGreaterThan(40);
  });

  it('the census’s colour: hsl(h, 62%, 58%)', () => {
    expect(hueRgb(0)).toEqual([214, 81, 81]);
    expect(hueRgb(1 / 3)).toEqual([81, 214, 81]);
    expect(hueRgb(2 / 3)).toEqual([81, 81, 214]);
  });
});

describe('a planet species’ spread', () => {
  it('is taken at its first dawn, then twice a year where it has moved, and matches its range then', () => {
    const w = planet();
    dawn(w); // (its range is first taken at this dawn's speciation pass…)
    dawn(w); // (…and its spread at the next)
    for (const sp of w.species.filter((s) => s.alive > 0)) {
      expect(sp.spread?.length).toBe(1);
      const r = rangesOf(w, SPREAD_W, SPREAD_H).get(sp.id)!;
      expect(sp.spread![0].cells).toEqual([...r.keys()].sort((a, b) => a - b));
    }
    const day = () => Math.round(w.time / DAY_LENGTH);
    while (day() % SPREAD_DAYS !== SPREAD_DAYS - 1) dawn(w);
    const n = w.species.map((s) => s.spread?.length ?? 0);
    dawn(w);
    // (at the sixth dawn, each that moved has a sample more; none has two)
    w.species.forEach((s, i) => expect((s.spread?.length ?? 0) - n[i]).toBeLessThanOrEqual(1));
    for (const s of w.species) for (let i = 1; i < (s.spread?.length ?? 0); i++) expect(s.spread![i].t).toBeGreaterThan(s.spread![i - 1].t);
    expect(spreadFrom(w)).toBe(Math.min(...w.species.filter((s) => s.spread).map((s) => s.spread![0].t)));
  }, 60_000);

  it('holds at most SPREAD_MAX samples, its first kept, and is read back as it stood at any moment', () => {
    const w = planet();
    dawn(w);
    dawn(w);
    const sp = w.species[0];
    const first = sp.spread![0];
    // (as if it had moved each time: the last sample in a cell of its own, so the next is always taken)
    sp.spread!.push({ t: first.t + 1, cells: [-1] });
    for (let k = 0; k < 3 * SPREAD_MAX; k++) {
      sp.spread![sp.spread!.length - 1] = { ...sp.spread![sp.spread!.length - 1], cells: [-2 - k] };
      w.time += SPREAD_DAYS * DAY_LENGTH;
      w.time = Math.round(w.time / DAY_LENGTH) * DAY_LENGTH + STEP / 2;
      spreadDaily(w);
    }
    expect(sp.spread!.length).toBeLessThanOrEqual(SPREAD_MAX);
    expect(sp.spread![0]).toBe(first);
    const mid = sp.spread![Math.floor(sp.spread!.length / 2)];
    expect(spreadAt(sp, mid.t + 1)).toBe(mid);
    expect(spreadAt(sp, first.t - 1)).toBeNull();
    // the layers a replay paints at a moment are each living species' sample then
    const layers = spreadLayers(w, mid.t + 1, sp.id);
    expect(layers).toHaveLength(1);
    expect(layers[0].cells.size).toBe(mid.cells.length * (MAP_W / SPREAD_W) * (MAP_H / SPREAD_H));
  }, 60_000);

  it('is kept in a save, and crosses to the page only when it has changed, the page’s copy saving as the worker’s', () => {
    const w = planet();
    dawn(w);
    dawn(w);
    const back = loadWorld(saveWorld(w));
    expect(back.species.map((s) => s.spread)).toEqual(w.species.map((s) => s.spread));
    expect(saveWorld(back)).toBe(saveWorld(w));
    // the worker's frames: a spread sent once, then not again until it grows
    const r = loadWorld(saveWorld(w));
    const sent = sentOf(w);
    const table = genomeTable(r);
    const f1 = frameOf(w, sent);
    expect(f1.species.filter((s) => s.spread).length).toBeGreaterThan(0);
    applyFrame(r, structuredClone(f1), table);
    stepWorld(w);
    const f2 = frameOf(w, sent);
    expect(f2.species.every((s) => s.spread === undefined || s.spread === null)).toBe(true);
    applyFrame(r, structuredClone(f2), table);
    expect(saveWorld(r)).toBe(saveWorld(w));
    while (Math.round(w.time / DAY_LENGTH) % SPREAD_DAYS !== 0 || !w.species.some((s) => (s.spread?.length ?? 0) > 1)) {
      dawn(w);
      applyFrame(r, structuredClone(frameOf(w, sent)), table);
    }
    expect(saveWorld(r)).toBe(saveWorld(w));
  }, 120_000);

  it('a valley keeps none: its saves are as they were', () => {
    const w = createWorld(3);
    release(w, genomeOfMorphotype(7, 'canid'), 6, undefined, 'canid');
    dawn(w);
    dawn(w);
    expect(w.species.every((s) => s.spread === undefined)).toBe(true);
    expect(saveWorld(w)).not.toContain('"spread"');
  });
});
