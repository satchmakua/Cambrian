/**
 * Rain and snow round the camera (precip.ts): the frame the drops fall in, carried with the camera over the
 * valley's flat ground and round a planet, how much of the weather a camera at a height is in, and the
 * weather at one of a planet's places.
 */
import { describe, expect, it } from 'vitest';
import { airAt, carryFlat, carryRound, dropAt, nearGround, precipFrame, skyAt, WEATHER_HIGH, WEATHER_LOW, type PrecipFrame } from '../../src/world/precip';
import { cross, dot, normalize, rotate, type Vec3 } from '../../src/sim/sphere';
import { climateOf, createPlanet, createWorld, DAY_LENGTH, isNight, YEAR_DAYS } from '../../src/sim/world';
import { startEvent } from '../../src/sim/levers';
import { weatherWord } from '../../src/sim/weather';
import type { PlanetSurface } from '../../src/sim/planetSurface';

const BOX = 56, TALL = 30;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
/** some drops' seeds, the same every run */
const SEEDS: Vec3[] = Array.from({ length: 60 }, (_, i) => [(i * 0.6180339887) % 1, (i * 0.7548776662) % 1, (i * 0.5698402909) % 1]);
/** whole boxes: is `x` a whole number of `size`, near enough? */
const wholeBoxes = (x: number, size: number): boolean => Math.abs(x / size - Math.round(x / size)) < 1e-6;

function orthonormal(f: PrecipFrame): void {
  expect(len(f.east)).toBeCloseTo(1, 9);
  expect(len(f.up)).toBeCloseTo(1, 9);
  expect(dot(f.east, f.up)).toBeCloseTo(0, 9);
  expect(len(sub(f.north, cross(f.east, f.up)))).toBeCloseTo(0, 9);
}

describe('the frame over the valley’s flat ground', () => {
  it('stands as the world does, and a drop moves only by whole boxes as the camera goes', () => {
    const f = precipFrame(BOX, BOX);
    carryFlat(f, [12.5, 9, -40]);
    expect([f.east, f.up, f.north]).toEqual([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    const before = SEEDS.map((s) => dropAt(f, [12.5, 9, -40], s, TALL, 3));
    carryFlat(f, [19.75, 9, -77.25]);
    const after = SEEDS.map((s) => dropAt(f, [19.75, 9, -77.25], s, TALL, 3));
    let wrapped = 0;
    before.forEach((b, i) => {
      const d = sub(after[i], b);
      expect(wholeBoxes(d[0], BOX) && wholeBoxes(d[2], BOX)).toBe(true);
      expect(d[1]).toBeCloseTo(0, 9);
      if (len(d) > 1) wrapped++;
    });
    // (some left the box and came in on the far side; most stayed where they were)
    expect(wrapped).toBeGreaterThan(0);
    expect(wrapped).toBeLessThan(SEEDS.length);
  });

  it('keeps every drop in the box about the camera, a little more of it below than above', () => {
    const f = precipFrame(BOX, BOX);
    const cam: Vec3 = [-3, 20, 150];
    carryFlat(f, cam);
    for (const s of SEEDS) {
      for (const fallen of [0, 7, 29.9, 1234]) {
        const d = sub(dropAt(f, cam, s, TALL, fallen), cam);
        expect(Math.abs(d[0])).toBeLessThanOrEqual(BOX / 2);
        expect(Math.abs(d[2])).toBeLessThanOrEqual(BOX / 2);
        expect(d[1]).toBeGreaterThanOrEqual(-0.55 * TALL);
        expect(d[1]).toBeLessThanOrEqual(0.45 * TALL);
      }
    }
  });

  it('a drop falls straight down, and comes in again at the top', () => {
    const f = precipFrame(BOX, BOX);
    const cam: Vec3 = [0, 10, 0];
    carryFlat(f, cam);
    const a = dropAt(f, cam, [0.3, 0.9, 0.6], TALL, 0), b = dropAt(f, cam, [0.3, 0.9, 0.6], TALL, 5);
    expect(sub(b, a)).toEqual([0, expect.closeTo(-5, 9), 0]);
    const c = dropAt(f, cam, [0.3, 0.9, 0.6], TALL, 5 + TALL);
    expect(len(sub(c, b))).toBeCloseTo(0, 9);
  });
});

describe('the frame carried round a planet', () => {
  const R = 220;
  /** a camera `h` above the ground at the unit vector u */
  const over = (u: Vec3, h = 12): Vec3 => [u[0] * (R + h), u[1] * (R + h), u[2] * (R + h)];

  it('falls toward the planet’s centre wherever the camera is, its axes square to one another', () => {
    const f = precipFrame(BOX, BOX);
    for (const u of [[0, 1, 0], [1, 0, 0], [0, 0, -1], normalize([1, 1, 1]), [0, -1, 0], normalize([-0.2, -0.9, 0.4])] as Vec3[]) {
      const cam = over(u);
      carryRound(f, cam);
      orthonormal(f);
      expect(len(sub(f.up, u))).toBeCloseTo(0, 9);
      // a drop that falls 4 bu comes 4 bu nearer the centre, along the camera's own down
      const a = dropAt(f, cam, [0.5, 0.9, 0.5], TALL, 0), b = dropAt(f, cam, [0.5, 0.9, 0.5], TALL, 4);
      expect(len(sub(sub(b, a), [-4 * u[0], -4 * u[1], -4 * u[2]]))).toBeCloseTo(0, 9);
    }
  });

  it('a drop stays where it was in the world as the camera goes over the ground', () => {
    const f = precipFrame(BOX, BOX);
    let u: Vec3 = normalize([0.3, 0.8, 0.5]);
    const axis: Vec3 = normalize(cross(u, [0, 0, 1]));
    carryRound(f, over(u));
    let stayed = 0, seen = 0;
    // forty steps of half a bu along a great circle
    for (let i = 0; i < 40; i++) {
      const cam0 = over(u);
      const before = SEEDS.map((s) => dropAt(f, cam0, s, TALL, 2));
      u = rotate(u, axis, 0.5 / R);
      const cam1 = over(u);
      carryRound(f, cam1);
      orthonormal(f);
      const moved = len(sub(cam1, cam0));
      SEEDS.forEach((s, k) => {
        const d = len(sub(dropAt(f, cam1, s, TALL, 2), before[k]));
        seen++;
        // (a drop that did not leave the box has moved far less than the camera: only by the ground's curve)
        if (d < BOX / 2) {
          expect(d).toBeLessThan(0.25 * moved);
          stayed++;
        }
      });
    }
    expect(stayed / seen).toBeGreaterThan(0.95);
  });

  it('the box does not spin about its up as the camera goes: once round the planet, east is east again', () => {
    const f = precipFrame(BOX, BOX);
    let u: Vec3 = [1, 0, 0];
    carryRound(f, over(u));
    const east0 = [...f.east] as Vec3;
    // (round the equator, the long way over nothing special: 720 steps)
    for (let i = 0; i < 720; i++) {
      u = rotate(u, [0, 1, 0], (2 * Math.PI) / 720);
      carryRound(f, over(u));
    }
    orthonormal(f);
    expect(len(sub(f.east, east0))).toBeLessThan(1e-6);
  });

  it('goes over a pole and takes a jump across the planet without losing its axes', () => {
    const f = precipFrame(BOX, BOX);
    let u: Vec3 = normalize([0.02, 1, 0]);
    carryRound(f, over(u));
    for (let i = 0; i < 60; i++) {
      u = rotate(u, [0, 0, 1], 0.002); // (through the pole itself)
      carryRound(f, over(u));
      orthonormal(f);
    }
    // a flight to the far side, and one a quarter of the way round, straight along the frame's east
    carryRound(f, over([-u[0], -u[1], -u[2]]));
    orthonormal(f);
    carryRound(f, over([...f.east] as Vec3));
    orthonormal(f);
    expect(f.shift.every((x) => x >= 0 && x < 1)).toBe(true);
  });
});

describe('how much of the weather a camera is in', () => {
  it('all of it near the ground, none from high in the air, less and less between', () => {
    expect(nearGround(0)).toBe(1);
    expect(nearGround(WEATHER_LOW)).toBe(1);
    expect(nearGround(WEATHER_HIGH)).toBe(0);
    expect(nearGround(5000)).toBe(0);
    let last = 1;
    for (let h = WEATHER_LOW; h <= WEATHER_HIGH; h += 2) {
      const n = nearGround(h);
      expect(n).toBeLessThanOrEqual(last);
      last = n;
    }
    expect(nearGround((WEATHER_LOW + WEATHER_HIGH) / 2)).toBeCloseTo(0.5, 9);
  });
});

describe('the weather at one of a planet’s places', () => {
  it('is the simulation’s own there: its cloud, its rain, and snow where it is cold enough', () => {
    const w = createPlanet({ seed: 7, radius: 160, relief: 30, land: 0.6, tilt: 0.5 });
    const S = w.surface as PlanetSurface;
    let rained = false, snowed = false, fair = false;
    // (over a year of half-days a planet has all three: rain on its wet belts, snow toward a pole, fair between)
    for (let half = 0; half < 2 * YEAR_DAYS && !(rained && snowed && fair); half++) {
      w.time = (half * DAY_LENGTH) / 2;
      const now = S.seasonsNow!(w);
      for (let k = 0; k < S.cells; k++) {
        const sky = skyAt(now, k);
        expect(sky).toEqual({ cloud: now.cloud[k], rain: now.rain[k], snow: now.snowing[k] === 1 });
        const word = weatherWord(sky);
        if (word.includes('snow')) snowed = true;
        else if (word === 'rain' || word === 'downpour') rained = true;
        else if (word === '') fair = true;
      }
    }
    expect(rained && snowed && fair).toBe(true);
  });
});

describe('the night and the cold the camera hears', () => {
  it('the valley’s are one over all of it, the cold never past a hard frost', () => {
    const w = createWorld(3);
    for (const t of [0, DAY_LENGTH * 0.25, DAY_LENGTH * 0.75, DAY_LENGTH * (YEAR_DAYS - 1)]) {
      w.time = t;
      expect(airAt(w, null)).toEqual({ night: isNight(t), cold: Math.min(1, climateOf(w).cold) });
    }
    // an ice age in the depth of winter is colder than a hard frost: still 1 (a bird's song has no volume below none)
    w.time = DAY_LENGTH * (YEAR_DAYS - 1);
    startEvent(w, 'ice-age');
    expect(climateOf(w).cold).toBeGreaterThan(1);
    expect(airAt(w, null).cold).toBe(1);
  });

  it('a planet’s are those of the place looked at: night where its sun is down, that place’s own cold', () => {
    const w = createPlanet({ seed: 7, radius: 160, relief: 30, land: 0.6, tilt: 0.5 });
    const S = w.surface as PlanetSurface;
    const now = S.seasonsNow!(w);
    const sun = S.sunAt(w.time);
    let day = -1, night = -1, warm = -1, cold = -1;
    for (let k = 0; k < S.cells; k++) {
      const c = S.cellCenter(k) as { x: number; y: number; z: number };
      const lit = (c.x * sun[0] + c.y * sun[1] + c.z * sun[2]) / Math.hypot(c.x, c.y, c.z);
      if (lit > 0.5) day = k;
      if (lit < -0.5) night = k;
      if (now.cold[k] === 0) warm = k;
      if (now.cold[k] > 1) cold = k;
    }
    expect(Math.min(day, night, warm, cold)).toBeGreaterThanOrEqual(0);
    expect(airAt(w, day).night).toBe(false);
    expect(airAt(w, night).night).toBe(true);
    expect(airAt(w, warm).cold).toBe(0);
    expect(airAt(w, cold).cold).toBe(1);
    // (high over the planet no place is looked at: the world's own clock and season, as the valley's)
    expect(airAt(w, null)).toEqual({ night: isNight(w.time), cold: Math.min(1, climateOf(w).cold) });
  });
});
