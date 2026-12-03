/**
 * A planet's air in plain numbers (world/planet/scattering.ts): how thick it is at each height, how much of
 * the sun's light reaches a place, and what the air between two places sends toward the first. The shaders
 * make the same sums from the table checked here.
 */
import { describe, expect, it } from 'vitest';
import { airOf, airRadius, BLOCKED, density, depthTable, depthUp, GAS_DEPTH, HAZE_DEPTH, lightBetween, phaseGas, phaseHaze, sunlightAt, TABLE_H, TABLE_W } from '../../src/world/planet/scattering';
import type { Vec3 } from '../../src/sim/sphere';

const R = 300;
const air = airOf(R);
const NOON: Vec3 = [0, 1, 0];
const blue = (v: Vec3): number => v[2];

describe('the air’s thickness', () => {
  it('is whole at the sea, thins with height, and is gone at the top', () => {
    expect(density(air, 0)).toEqual([1, 1]);
    expect(density(air, -5)).toEqual([1, 1]);
    expect(density(air, air.top - air.R)).toEqual([0, 0]);
    const [g10, h10] = density(air, 10), [g30, h30] = density(air, 30);
    expect(g30).toBeLessThan(g10);
    expect(h30).toBeLessThan(h10);
    // (the haze lies lower than the gas)
    expect(h10).toBeLessThan(g10);
  });

  it('straight up from the sea is as deep as the design asks: thin, a fifth of Earth’s in blue', () => {
    const [g, h] = depthUp(air, 0, 1);
    expect(g * air.gas[2]).toBeCloseTo(GAS_DEPTH, 3);
    expect(h * air.haze).toBeCloseTo(HAZE_DEPTH, 3);
  });

  it('reaches over every planet, in proportion', () => {
    for (const r of [250, 300, 400]) expect(airOf(r).top).toBe(airRadius(r));
  });

  it('is hazier on a wet or warm planet, within bounds', () => {
    expect(airOf(R, { wetness: 1 }).haze).toBeGreaterThan(air.haze);
    expect(airOf(R, { wetness: -1, temperature: -1 }).haze).toBeLessThan(air.haze);
    expect(airOf(R, { wetness: 5, temperature: 5 }).haze / air.haze).toBeCloseTo(2, 6);
    // (the gas is the same however wet)
    expect(airOf(R, { wetness: 1 }).gas).toEqual(air.gas);
  });
});

describe('the depth to the top', () => {
  it('is deeper along the ground than straight up, and blocked below the horizon', () => {
    expect(depthUp(air, 0, 0.001)[0]).toBeGreaterThan(5 * depthUp(air, 0, 1)[0]);
    expect(depthUp(air, 0, -0.01)).toEqual([BLOCKED, BLOCKED]);
    // (from a height, a way a little down still clears the ground)
    expect(depthUp(air, 20, -0.05)[0]).toBeLessThan(BLOCKED);
  });

  it('fills a table of every height and way, blocked straight down and empty straight up from the top', () => {
    const t = depthTable(air);
    expect(t.length).toBe(TABLE_W * TABLE_H * 2);
    for (let i = 0; i < TABLE_W; i++) expect(t[i * 2]).toBe(BLOCKED);
    const top = ((TABLE_H - 1) * TABLE_W + TABLE_W - 1) * 2;
    expect(t[top]).toBe(0);
    expect(t[top + 1]).toBe(0);
    // (every entry a number, none below nothing)
    expect(t.every((x) => Number.isFinite(x) && x >= 0)).toBe(true);
  });
});

describe('the sunlight that reaches a place', () => {
  it('is most of it at noon, bluish white', () => {
    const lit = sunlightAt(air, [0, R, 0], NOON);
    expect(lit[0]).toBeGreaterThan(0.85);
    expect(blue(lit)).toBeGreaterThan(0.7);
    expect(lit[0]).toBeGreaterThan(lit[1]);
    expect(lit[1]).toBeGreaterThan(lit[2]);
  });

  it('reddens as the sun sets, and is none on the night side', () => {
    const low = sunlightAt(air, [0, R, 0], [Math.sqrt(1 - 0.05 ** 2), 0.05, 0]);
    const noon = sunlightAt(air, [0, R, 0], NOON);
    expect(low[0] / low[2]).toBeGreaterThan(2);
    expect(low[0] / low[2]).toBeGreaterThan(noon[0] / noon[2]);
    expect(sunlightAt(air, [0, R, 0], [0, -1, 0]).every((x) => x < 1e-9)).toBe(true);
  });
});

describe('the light between two places', () => {
  const eye: Vec3 = [0, R + 2, 0];
  const sun: Vec3 = [Math.sin(0.6), Math.cos(0.6), 0];

  it('is nothing between a place and itself', () => {
    expect(lightBetween(air, eye, eye, NOON)).toEqual({ light: [0, 0, 0], through: [1, 1, 1] });
  });

  it('dims the far ground a little, blue first: a sixth of the blue over 40 bu, a quarter over 80', () => {
    const at = (L: number) => lightBetween(air, eye, [L, R + 2, 0], NOON);
    expect(blue(at(20).through)).toBeGreaterThan(0.9);
    expect(blue(at(40).through)).toBeGreaterThan(0.8);
    expect(blue(at(40).through)).toBeLessThan(0.88);
    expect(blue(at(80).through)).toBeGreaterThan(0.7);
    expect(blue(at(80).through)).toBeLessThan(0.8);
    const t = at(80).through;
    expect(t[0]).toBeGreaterThan(t[2]);
    // (and lays more of its own light, bluish, the farther it is)
    expect(blue(at(80).light)).toBeGreaterThan(blue(at(20).light));
    expect(blue(at(80).light)).toBeGreaterThan(at(80).light[0]);
  });

  it('makes the sky overhead blue, and brightest round the sun', () => {
    const zenith = lightBetween(air, eye, [0, air.top + 1, 0], sun).light;
    expect(zenith[2]).toBeGreaterThan(zenith[1]);
    expect(zenith[1]).toBeGreaterThan(zenith[0]);
    const toward = lightBetween(air, eye, [200 * Math.sin(0.5), R + 2 + 200 * Math.cos(0.5), 0], sun).light;
    const away = lightBetween(air, eye, [-200 * Math.sin(0.5), R + 2 + 200 * Math.cos(0.5), 0], sun).light;
    expect(blue(toward)).toBeGreaterThan(5 * blue(away));
  });

  it('is a thin veil from orbit, and dark on the night side', () => {
    const down = lightBetween(air, [0, R + 810, 0], [0, R, 0], NOON);
    expect(blue(down.through)).toBeGreaterThan(0.9);
    expect(blue(down.light)).toBeGreaterThan(0);
    expect(lightBetween(air, eye, [0, air.top + 1, 0], [0, -1, 0]).light.every((x) => x < 1e-9)).toBe(true);
  });

  it('scatters as the gas and the haze do: the gas evenly, the haze forward', () => {
    expect(phaseGas(1)).toBeCloseTo(phaseGas(-1), 12);
    expect(phaseHaze(air.g, 1)).toBeGreaterThan(50 * phaseHaze(air.g, -1));
  });
});
