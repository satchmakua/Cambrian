/**
 * What is heard at the place the camera looks at (soundscape.ts): what grows round it, read through the
 * world's surface; the air over it; and from them how loud each bed of the ambience is and how its voices call.
 */
import { describe, expect, it } from 'vitest';
import { BIOMES, BIRDS, bedsOf, CRICKETS, EAR_STALE, EAR_STEP, EAR_WAIT, groundRound, heardAt, LAKE_WAVES, listen, makeEar, seasonsAt, sharesOf, type Beds, type Heard, type Shares } from '../../src/world/soundscape';
import { mulberry32 } from '../../src/engine/rng';
import { climateOf, createPlanet, createWorld, DAY_LENGTH, isNight, YEAR_DAYS, yearPhase } from '../../src/sim/world';
import type { PlanetSurface } from '../../src/sim/planetSurface';
import type { Place, Surface } from '../../src/sim/surface';
import type { Biome } from '../../src/sim/terrain';

const sum = (g: Shares): number => BIOMES.reduce((s, b) => s + g[b], 0);
/** the middle of summer, by day, mild and dry, down on the ground, in a place with the valley's year */
const FAIR: Omit<Heard, 'ground'> = { night: false, cold: 0, rain: 0, near: 1, orbit: 0, year: 0.375, swing: 1, waves: 1 };
const on = (b: Biome, more: Partial<Heard> = {}): Heard => ({ ground: sharesOf(b), ...FAIR, ...more });
/** half one ground and half another */
const half = (a: Biome, b: Biome): Shares => {
  const g = sharesOf();
  g[a] += 0.5;
  g[b] += 0.5;
  return g;
};
const levels = (B: Beds): number[] => [B.wind, B.gust, B.windTone, B.leaves, B.water, B.swell, B.hiss, B.patter, B.song[0], B.song[1], ...[B.birds, B.crickets, B.cicadas, B.frogs].flatMap((c) => [c.rate, c.level])];

describe('what grows round a place', () => {
  it('reads the place through the surface’s biome and around alone, and weighs what it finds into shares of 1', () => {
    // a surface that is wood to the east of x = 0 and deep water to the west, and answers nothing else
    const asked = new Set<string>();
    const S = new Proxy({} as Surface, {
      get(_t, key: string) {
        asked.add(key);
        if (key === 'biome') return (p: Place): Biome => (p.x >= 0 ? 'wood' : 'deep');
        if (key === 'around') return (p: Place, b: number, d: number): Place => ({ x: p.x + Math.sin(b) * d, z: p.z + Math.cos(b) * d });
        throw new Error(`the ground was asked for ${key}`);
      },
    });
    const inland = groundRound(S, { x: 60, z: 0 });
    expect(inland.wood).toBe(1);
    expect(sum(inland)).toBeCloseTo(1, 12);
    const shore = groundRound(S, { x: 0, z: 0 });
    expect(sum(shore)).toBeCloseTo(1, 12);
    // (the place itself is wood, and so weighs most; the water is still a good part of it)
    expect(shore.wood).toBeGreaterThan(shore.deep);
    expect(shore.deep).toBeGreaterThan(0.25);
    // a shore 20 bu off is heard, a little; one 40 bu off is not
    expect(groundRound(S, { x: 20, z: 0 }).deep).toBeGreaterThan(0);
    expect(groundRound(S, { x: 20, z: 0 }).deep).toBeLessThan(0.2);
    expect(groundRound(S, { x: 40, z: 0 }).deep).toBe(0);
    expect([...asked].sort()).toEqual(['around', 'biome']);
  });

  it('a valley has its lake, its meadows, its woods and its heights, each heard as itself', () => {
    const S = createWorld(3).surface;
    const most = new Set<Biome>();
    for (let x = -90; x <= 90; x += 6) {
      for (let z = -90; z <= 90; z += 6) {
        const g = groundRound(S, { x, z });
        expect(sum(g)).toBeCloseTo(1, 12);
        for (const b of BIOMES) if (g[b] > 0.6) most.add(b);
      }
    }
    for (const b of ['deep', 'meadow', 'wood', 'rock'] as const) expect(most.has(b)).toBe(true);
  });

  it('a planet has every ground somewhere, read the same way', () => {
    const S = createPlanet({ seed: 7, radius: 160, relief: 30, land: 0.6, tilt: 0.5 }).surface;
    const seen = new Set<Biome>();
    for (let k = 0; k < S.cells; k += 3) {
      const g = groundRound(S, S.cellCenter(k));
      expect(sum(g)).toBeCloseTo(1, 12);
      // (a marsh is a strip along a shore: heard, never most of what is near)
      for (const b of BIOMES) if (g[b] > 0.1) seen.add(b);
    }
    expect([...seen].sort()).toEqual([...BIOMES].sort());
  });

  it('is read again only when the place has moved, the world is another, or the reading is old', () => {
    const S = createWorld(3).surface, other = createWorld(4).surface;
    const ear = makeEar();
    const first = listen(ear, S, { x: 10, z: 10 }, 100);
    // (a step too small, and one too soon after the last reading)
    expect(listen(ear, S, { x: 10 + EAR_STEP * 0.5, z: 10 }, 100 + 2 * EAR_WAIT)).toBe(first);
    expect(listen(ear, S, { x: 10 + EAR_STEP * 2, z: 10 }, 100 + EAR_WAIT * 0.5)).toBe(first);
    const moved = listen(ear, S, { x: 10 + EAR_STEP * 2, z: 10 }, 100 + 2 * EAR_WAIT);
    expect(moved).not.toBe(first);
    expect(listen(ear, S, { x: 10 + EAR_STEP * 2, z: 10 }, 101)).toBe(moved);
    const stale = listen(ear, S, { x: 10 + EAR_STEP * 2, z: 10 }, 101 + EAR_STALE);
    expect(stale).not.toBe(moved);
    expect(stale).toEqual(moved);
    expect(listen(ear, other, { x: 10 + EAR_STEP * 2, z: 10 }, 101 + EAR_STALE)).not.toBe(stale);
  });
});

describe('the air over the place', () => {
  it('the valley’s is one over all of it: its night, its cold, its time of year; its lake laps', () => {
    const w = createWorld(3);
    const g = sharesOf('meadow');
    for (const t of [0, DAY_LENGTH * 0.75, DAY_LENGTH * 4.3, DAY_LENGTH * (YEAR_DAYS - 1)]) {
      w.time = t;
      const h = heardAt(w, { x: 5, z: -20 }, g, { rain: 0.6, snow: false, near: 1, orbit: 0.9 });
      expect(h).toEqual({ ground: g, night: isNight(t), cold: Math.min(1, climateOf(w).cold), rain: 0.6, near: 1, orbit: 0, year: yearPhase(t), swing: 1, waves: LAKE_WAVES });
    }
    // snow is not heard falling
    expect(heardAt(w, { x: 5, z: -20 }, g, { rain: 0.6, snow: true, near: 1, orbit: 0 }).rain).toBe(0);
  });

  it('a planet’s is the place’s own: night where its sun is down, a year half a year on in the south, none at the equator', () => {
    const w = createPlanet({ seed: 7, radius: 160, relief: 30, land: 0.6, tilt: 0.5 });
    const S = w.surface as PlanetSurface;
    const R = S.ground.radius;
    const g = sharesOf('meadow');
    const sky = { rain: 0.8, snow: false, near: 0.5, orbit: 0.3 };
    const at = (lat: number, lon: number): Place => ({ x: R * Math.cos(lat) * Math.cos(lon), y: R * Math.sin(lat), z: -R * Math.cos(lat) * Math.sin(lon) });
    w.time = DAY_LENGTH * 2.3;
    const north = heardAt(w, at(0.8, 1), g, sky), south = heardAt(w, at(-0.8, 1), g, sky), equator = heardAt(w, at(0, 1), g, sky);
    expect(north.year).toBeCloseTo(yearPhase(w.time), 12);
    expect((south.year - north.year + 1) % 1).toBeCloseTo(0.5, 12);
    expect(north.swing).toBe(1);
    expect(equator.swing).toBe(0);
    expect(heardAt(w, at(0.3, 1), g, sky).swing).toBeGreaterThan(0);
    expect(heardAt(w, at(0.3, 1), g, sky).swing).toBeLessThan(1);
    // (the rain is heard as much as the camera is in it; the sea breaks; the camera's draw back into space is kept)
    expect(north.rain).toBeCloseTo(0.4, 12);
    expect([north.waves, north.orbit, north.near]).toEqual([1, 0.3, 0.5]);
    // night and cold are the place's cell's, wherever on the planet it is
    const sun = S.sunAt(w.time);
    const now = S.seasonsNow!(w);
    let lit = 0, dark = 0;
    for (let k = 0; k < S.cells; k += 11) {
      const c = S.cellCenter(k) as { x: number; y: number; z: number };
      const h = heardAt(w, c, g, sky);
      const up = (c.x * sun[0] + c.y * sun[1] + c.z * sun[2]) / Math.hypot(c.x, c.y, c.z);
      if (up > 0.3) {
        expect(h.night).toBe(false);
        lit++;
      }
      if (up < -0.3) {
        expect(h.night).toBe(true);
        dark++;
      }
      expect(h.cold).toBe(Math.min(1, now.cold[S.cellOf(c)]));
    }
    expect(Math.min(lit, dark)).toBeGreaterThan(100);
  });

  it('a time of year is all of one season at its middle, and none of any where there is no year', () => {
    expect(seasonsAt(0.125, 1)).toEqual({ spring: 1, summer: expect.closeTo(0, 12), autumn: 0, winter: expect.closeTo(0, 12) });
    expect(seasonsAt(0.875, 1).winter).toBe(1);
    const between = seasonsAt(0.25, 1);
    expect(between.spring).toBeCloseTo(between.summer, 12);
    expect(between.spring).toBeGreaterThan(0.5);
    expect(seasonsAt(0.4, 0)).toEqual({ spring: 0, summer: 0, autumn: 0, winter: 0 });
    expect(seasonsAt(0.375, 0.5).summer).toBe(0.5);
  });
});

describe('the beds of the ambience', () => {
  it('a meadow in fair weather is the measure: the wind, the birds by day and the crickets by night the sound had before', () => {
    const day = bedsOf(on('meadow'));
    expect(day.wind).toBeCloseTo(0.035, 12);
    expect(day.gust).toBeCloseTo(0.03, 12);
    expect(day.windTone).toBeCloseTo(320, 9);
    expect(day.birds).toEqual({ rate: expect.closeTo(BIRDS.rate, 12), level: expect.closeTo(BIRDS.level, 12) });
    expect(day.song).toEqual([expect.closeTo(1700, 9), expect.closeTo(3300, 9)]);
    expect(day.crickets).toEqual({ rate: 0, level: 0 });
    expect([day.water, day.hiss, day.patter]).toEqual([0, 0, 0]);
    const night = bedsOf(on('meadow', { night: true }));
    expect(night.birds).toEqual({ rate: 0, level: 0 });
    expect(night.crickets).toEqual({ rate: expect.closeTo(CRICKETS.rate, 12), level: expect.closeTo(CRICKETS.level, 12) });
    // a hard frost: the wind up by as much as it was, the birds silent, the crickets a fifth as loud
    const frost = bedsOf(on('meadow', { cold: 1 }));
    expect(frost.wind).toBeCloseTo(0.065, 12);
    expect(frost.birds).toEqual({ rate: 0, level: 0 });
    expect(bedsOf(on('meadow', { cold: 1, night: true })).crickets.level).toBeCloseTo(0.004, 12);
    // a downpour: its hiss and patter as they were
    const pour = bedsOf(on('meadow', { rain: 1 }));
    expect(pour.hiss).toBeCloseTo(0.09, 12);
    expect(pour.patter).toBeCloseTo(0.06, 12);
  });

  it('woods and jungle are full of birds and leaves; ice, tundra, desert and rock are wind and little else', () => {
    const meadow = bedsOf(on('meadow')), wood = bedsOf(on('wood')), jungle = bedsOf(on('jungle'));
    expect(wood.birds.rate).toBeGreaterThan(1.5 * meadow.birds.rate);
    expect(jungle.birds.rate).toBeGreaterThan(wood.birds.rate);
    expect(wood.leaves).toBeGreaterThan(5 * meadow.leaves);
    expect(jungle.wind).toBeLessThan(0.5 * meadow.wind);
    // (a jungle's birds are pitched lower than a boreal forest's)
    expect(jungle.song[0]).toBeLessThan(bedsOf(on('taiga')).song[0]);
    for (const b of ['ice', 'tundra', 'desert', 'rock'] as const) {
      const bare = bedsOf(on(b));
      expect(bare.wind).toBeGreaterThan(1.2 * meadow.wind);
      expect(bare.windTone).toBeGreaterThan(meadow.windTone);
      expect(bare.leaves).toBe(0);
      expect(bare.birds.rate).toBeLessThan(0.2 * meadow.birds.rate);
      const dark = bedsOf(on(b, { night: true }));
      expect(dark.crickets.rate).toBeLessThan(0.3 * CRICKETS.rate);
      expect(dark.frogs.rate).toBe(0);
    }
    const ice = bedsOf(on('ice'));
    expect([ice.birds.rate, ice.cicadas.rate, ice.frogs.rate, bedsOf(on('ice', { night: true })).crickets.rate]).toEqual([0, 0, 0, 0]);
  });

  it('insects and frogs sing in jungle and marsh by night, and the day insects drone in the heat', () => {
    const meadow = bedsOf(on('meadow', { night: true }));
    for (const b of ['jungle', 'marsh'] as const) {
      const dark = bedsOf(on(b, { night: true })), day = bedsOf(on(b));
      expect(dark.crickets.rate).toBeGreaterThan(meadow.crickets.rate);
      expect(dark.frogs.rate).toBeGreaterThan(5 * meadow.frogs.rate);
      expect(dark.frogs.rate).toBeGreaterThan(4 * day.frogs.rate);
      expect(dark.cicadas.rate).toBe(0);
      expect(day.crickets.rate).toBe(0);
    }
    const jungle = bedsOf(on('jungle'));
    expect(jungle.cicadas.rate).toBeGreaterThan(3 * bedsOf(on('meadow')).cicadas.rate);
    // (they are summer's: fewer in a spring's day, but all year where there is no year)
    expect(bedsOf(on('jungle', { year: 0.125 })).cicadas.rate).toBeLessThan(0.5 * jungle.cicadas.rate);
    expect(bedsOf(on('jungle', { year: 0.125, swing: 0 })).cicadas.rate).toBeCloseTo(jungle.cicadas.rate, 12);
    // frogs call on in the rain, louder; and by day in it
    expect(bedsOf(on('marsh', { night: true, rain: 1 })).frogs.level).toBeGreaterThan(bedsOf(on('marsh', { night: true })).frogs.level);
    expect(bedsOf(on('marsh', { rain: 1 })).frogs.rate).toBeGreaterThan(3 * bedsOf(on('marsh')).frogs.rate);
  });

  it('water is heard where land meets it: surf on a sea’s shore, a swell out on the deep, a lake lapping, a stream’s steady run', () => {
    const inland = bedsOf(on('meadow'));
    const coast = bedsOf({ ...on('meadow'), ground: half('sand', 'deep') });
    const open = bedsOf(on('deep'));
    expect(inland.water).toBe(0);
    expect(coast.water).toBeGreaterThan(1.5 * open.water);
    expect(open.water).toBeGreaterThan(0);
    expect([coast.swell, open.swell]).toEqual([1, 1]);
    // a far shore is still heard, less
    const far = sharesOf();
    far.meadow = 0.85;
    far.deep = 0.15;
    const heard = bedsOf({ ...on('meadow'), ground: far }).water;
    expect(heard).toBeGreaterThan(0);
    expect(heard).toBeLessThan(coast.water);
    // the valley's lake breaks less than a sea, and comes and goes less
    const lake = bedsOf({ ...on('meadow', { waves: LAKE_WAVES }), ground: half('sand', 'deep') });
    expect(lake.water).toBeLessThan(coast.water);
    expect(lake.water).toBeGreaterThan(0);
    expect(lake.swell).toBeCloseTo(LAKE_WAVES, 12);
    // a stream through a wood (shallow water, none of it deep): quieter than a shore, and steady
    const stream = sharesOf();
    stream.wood = 0.85;
    stream.shallow = 0.15;
    const run = bedsOf({ ...on('wood'), ground: stream });
    expect(run.water).toBeGreaterThan(0);
    expect(run.water).toBeLessThan(0.5 * coast.water);
    expect(run.swell).toBe(0);
  });

  it('the life of the place falls quiet in a downpour and in the cold, and more of it sings in spring', () => {
    const fair = bedsOf(on('wood')), pour = bedsOf(on('wood', { rain: 1 })), shower = bedsOf(on('wood', { rain: 0.2 }));
    expect(pour.birds).toEqual({ rate: 0, level: 0 });
    expect(pour.cicadas).toEqual({ rate: 0, level: 0 });
    expect(bedsOf(on('wood', { rain: 1, night: true })).crickets).toEqual({ rate: 0, level: 0 });
    expect(shower.birds.level).toBeCloseTo(fair.birds.level, 12);
    // (rain is louder on leaves than on open ground)
    expect(pour.hiss).toBeGreaterThan(bedsOf(on('meadow', { rain: 1 })).hiss);
    expect(bedsOf(on('wood', { cold: 0.5 })).birds.level).toBeCloseTo(0.5 * fair.birds.level, 12);
    expect(bedsOf(on('marsh', { cold: 1, night: true })).frogs).toEqual({ rate: 0, level: 0 });
    const spring = bedsOf(on('wood', { year: 0.125 })), autumn = bedsOf(on('wood', { year: 0.625 }));
    expect(spring.birds.rate).toBeGreaterThan(fair.birds.rate);
    expect(autumn.birds.rate).toBeLessThan(fair.birds.rate);
    // where there is no year there is no spring
    expect(bedsOf(on('wood', { year: 0.125, swing: 0 })).birds.rate).toBeCloseTo(fair.birds.rate, 12);
  });

  it('from high in the air: a thin wind, and none of the ground’s life, leaves or water', () => {
    const up = bedsOf({ ...on('jungle', { near: 0 }), ground: half('jungle', 'deep') });
    const down = bedsOf({ ...on('jungle'), ground: half('jungle', 'deep') });
    // (the air's own wind: a meadow's, a third as loud, whatever lies below)
    expect(up.wind).toBeCloseTo(0.35 * 0.035, 12);
    expect(bedsOf(on('ice', { near: 0 })).wind).toBeCloseTo(up.wind, 12);
    expect(bedsOf(on('ice', { near: 0 })).windTone).toBeCloseTo(320, 9);
    expect(down.wind).toBeLessThan(0.035);
    expect(bedsOf(on('ice')).wind).toBeGreaterThan(4 * up.wind);
    expect([up.leaves, up.water, up.birds.rate, up.cicadas.rate, up.frogs.rate]).toEqual([0, 0, 0, 0, 0]);
    expect(Math.min(down.leaves, down.water, down.birds.rate, down.cicadas.rate)).toBeGreaterThan(0);
    // half way down, half of it
    expect(bedsOf(on('wood', { near: 0.5 })).birds.level).toBeCloseTo(0.5 * bedsOf(on('wood')).birds.level, 12);
    expect(bedsOf(on('wood', { near: 0.5 })).birds.rate).toBeCloseTo(bedsOf(on('wood')).birds.rate, 12);
  });

  it('whatever is heard, no level is negative or not a number (a gain below none still sounds)', () => {
    const rng = mulberry32(20261202);
    for (let i = 0; i < 4000; i++) {
      const g = sharesOf();
      let total = 0;
      for (const b of BIOMES) {
        g[b] = rng() < 0.4 ? rng() : 0;
        total += g[b];
      }
      for (const b of BIOMES) g[b] = total > 0 ? g[b] / total : b === 'meadow' ? 1 : 0;
      // (past their ends too: an ice age's cold runs to 1.5)
      const h: Heard = { ground: g, night: rng() < 0.5, cold: rng() * 1.6 - 0.1, rain: rng() * 1.2 - 0.1, near: rng() * 1.2 - 0.1, orbit: rng(), year: rng(), swing: rng() * 1.2 - 0.1, waves: rng() };
      for (const x of levels(bedsOf(h))) {
        expect(Number.isFinite(x)).toBe(true);
        expect(x).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('a real planet, place by place', () => {
  it('its jungle is loud with life, its ice bare, and its coast breaks', () => {
    const w = createPlanet({ seed: 7, radius: 160, relief: 30, land: 0.6, tilt: 0.5 });
    const S = w.surface;
    w.time = DAY_LENGTH * 3.25;
    const sky = { rain: 0, snow: false, near: 1, orbit: 0 };
    const best = new Map<string, { g: Shares; at: Place; score: number }>();
    const keep = (name: string, g: Shares, at: Place, score: number): void => {
      if (score > (best.get(name)?.score ?? 0)) best.set(name, { g, at, score });
    };
    for (let k = 0; k < S.cells; k += 3) {
      const at = S.cellCenter(k);
      const g = groundRound(S, at);
      keep('jungle', g, at, g.jungle);
      keep('ice', g, at, g.ice);
      keep('coast', g, at, 4 * (g.deep + g.shallow) * (1 - g.deep - g.shallow) * (g.deep > 0.2 ? 1 : 0));
    }
    const beds = (name: string, night: boolean): Beds => {
      const p = best.get(name)!;
      return bedsOf({ ...heardAt(w, p.at, p.g, sky), night, cold: name === 'ice' ? 1 : 0, year: 0.375 });
    };
    const jungle = beds('jungle', false), ice = beds('ice', false), coast = beds('coast', false);
    expect(jungle.birds.rate).toBeGreaterThan(0.5);
    expect(beds('jungle', true).frogs.rate).toBeGreaterThan(0.2);
    expect(ice.birds.rate + ice.cicadas.rate + ice.frogs.rate + beds('ice', true).crickets.rate).toBeLessThan(0.02);
    expect(ice.wind).toBeGreaterThan(4 * jungle.wind);
    expect(coast.water).toBeGreaterThan(0.04);
    expect(jungle.water).toBeLessThan(coast.water);
  });
});
