/**
 * The world's ground — a deterministic heightfield with water, beaches, meadows, woods and rock.
 *
 * Pure math, seeded (the sim is held to the engine's determinism discipline): the same seed always
 * raises the same island. Height is an fbm of value noise shaped into a broad basin — a central lake
 * with rolling meadows around it and rocky highlands toward the rim — so every world has the three
 * habitats the food web needs: open water for swimmers and filter feeders, grassland for grazers,
 * and woodland where fruit grows. Moisture is a second, independent noise field that tilts meadow ↔
 * woodland.
 *
 * Units are body units (bu), +Y up, the world spans [-SIZE/2, SIZE/2] on X and Z, water level is 0.
 */
import { mulberry32 } from '../engine/rng';

export const WORLD_SIZE = 200;
export const WATER_LEVEL = 0;

/** What grows at a place: the valley's six, and the rest a planet's climate brings (planetGround.ts). */
export type Biome = 'deep' | 'shallow' | 'sand' | 'meadow' | 'wood' | 'rock' | 'marsh' | 'desert' | 'savanna' | 'jungle' | 'taiga' | 'tundra' | 'ice';

/** A valley's terrain: its seed and size, and the noise, lake and river it is made from. */
export interface Terrain {
  seed: number;
  size: number;
  /** permutation-free value-noise lattice seeds */
  hashA: number;
  hashB: number;
  /** the lake's centre (the basin is offset so worlds don't all look alike) */
  lakeX: number;
  lakeZ: number;
  lakeR: number;
  /** the river: it leaves the lake heading `riverA` (radians, 0 = +Z) and meanders to the edge */
  riverA: number;
  riverPh: [number, number];
}

/**
 * Makes a valley's terrain from a seed; the same seed always makes the same valley.
 *
 * @param seed - The seed.
 * @returns The terrain.
 */
export function makeTerrain(seed: number): Terrain {
  const rng = mulberry32(seed ^ 0x7e44a1);
  return {
    seed,
    size: WORLD_SIZE,
    hashA: (rng() * 0xffffffff) >>> 0,
    hashB: (rng() * 0xffffffff) >>> 0,
    lakeX: (rng() - 0.5) * WORLD_SIZE * 0.25,
    lakeZ: (rng() - 0.5) * WORLD_SIZE * 0.25,
    lakeR: WORLD_SIZE * (0.14 + rng() * 0.06),
    riverA: rng() * Math.PI * 2,
    riverPh: [rng() * Math.PI * 2, rng() * Math.PI * 2],
  };
}

// --- the river ---------------------------------------------------------------------------------------

/**
 * Lateral distance from (x, z) to the river's centreline, and how far down its course that is
 * (Infinity when the point is behind its mouth, i.e. back in the lake). The course runs straight out
 * of the lake along `riverA`, swinging side to side in two superposed meanders that grow downstream.
 *
 * @param t - The terrain.
 * @param x - The x, in bu.
 * @param z - The z, in bu.
 * @returns The distance from the centreline, and how far down the course.
 */
export function riverDist(t: Terrain, x: number, z: number): { d: number; s: number } {
  const ux = Math.sin(t.riverA), uz = Math.cos(t.riverA);
  const dx = x - t.lakeX, dz = z - t.lakeZ;
  const s = dx * ux + dz * uz - t.lakeR * 0.6; // distance along the course from its mouth
  if (s < 0) return { d: Infinity, s };
  const lat = dx * uz - dz * ux; // signed sideways offset from the straight course
  const grow = Math.min(1, s / 30);
  const meander = grow * (7 * Math.sin(s / 17 + t.riverPh[0]) + 3 * Math.sin(s / 7.5 + t.riverPh[1]));
  return { d: Math.abs(lat - meander), s };
}

// --- value noise -------------------------------------------------------------------------------

function hash2(ix: number, iz: number, salt: number): number {
  let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iz | 0, 0x165667b1) ^ salt;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, z: number, salt: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, salt), b = hash2(ix + 1, iz, salt);
  const c = hash2(ix, iz + 1, salt), d = hash2(ix + 1, iz + 1, salt);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, salt: number, octaves = 5): number {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * vnoise(x * f, z * f, salt + i * 1013);
    f *= 2.03;
    amp *= 0.5;
  }
  return v; // ~[0, 1)
}

// --- the shaped heightfield ------------------------------------------------------------------------

/** Ground height at (x, z), in bu. Negative = under water. */
/**
 * Height is SAMPLED: once onto a grid HEIGHT_STEP bu apart, a tile at a time as the ground is first
 * asked for there, and read back bilinearly. Fractal noise and the river's course cost microseconds
 * a sample, and the sim asks for each creature's ground several times a step: a third of a fast-
 * forward was spent here. Sim, landscape and creatures all read this one surface.
 */
const HEIGHT_STEP = 0.5;
const HEIGHT_TILE = 32; // cells along a tile's edge (its samples overlap the next tile's by one)
const HEIGHT_TILES = new WeakMap<Terrain, Map<number, Float32Array>>();

/**
 * The ground's height at (x, z): `exactHeightAt` sampled on a grid, in tiles cached per terrain, and read
 * between the samples.
 *
 * @param t - The terrain.
 * @param x - The x, in bu.
 * @param z - The z, in bu.
 * @returns The height, in bu.
 */
export function heightAt(t: Terrain, x: number, z: number): number {
  const gx = x / HEIGHT_STEP, gz = z / HEIGHT_STEP;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const tx = Math.floor(ix / HEIGHT_TILE), tz = Math.floor(iz / HEIGHT_TILE);
  let tiles = HEIGHT_TILES.get(t);
  if (!tiles) HEIGHT_TILES.set(t, (tiles = new Map()));
  const key = (tx + 4096) * 8192 + (tz + 4096);
  let tile = tiles.get(key);
  const W = HEIGHT_TILE + 1;
  if (!tile) {
    tile = new Float32Array(W * W);
    for (let a = 0; a < W; a++)
      for (let b = 0; b < W; b++) tile[a * W + b] = exactHeightAt(t, (tx * HEIGHT_TILE + a) * HEIGHT_STEP, (tz * HEIGHT_TILE + b) * HEIGHT_STEP);
    tiles.set(key, tile);
  }
  const i = (ix - tx * HEIGHT_TILE) * W + (iz - tz * HEIGHT_TILE);
  const fx = gx - ix, fz = gz - iz;
  return (tile[i] * (1 - fz) + tile[i + 1] * fz) * (1 - fx) + (tile[i + W] * (1 - fz) + tile[i + W + 1] * fz) * fx;
}

/**
 * The height itself, from the noise and the river (what the sampled surface is made of).
 *
 * @param t - The terrain.
 * @param x - The x, in bu.
 * @param z - The z, in bu.
 * @returns The height, in bu.
 */
export function exactHeightAt(t: Terrain, x: number, z: number): number {
  const s = 1 / 38; // feature scale: rolling hills a few dozen bu across
  const n = fbm(x * s, z * s, t.hashA); // 0..1
  // the basin: low toward the lake centre, rising to highlands at the rim
  const dl = Math.hypot(x - t.lakeX, z - t.lakeZ) / t.lakeR;
  const basin = smooth(0.55, 1.35, dl); // 0 in the lake → 1 on the land
  const rim = Math.max(0, Math.hypot(x, z) / (t.size * 0.5) - 0.62) * 2.6; // highlands near the edge
  const hills = (n - 0.45) * 7;
  let h = -3.2 + basin * 4.6 + hills * (0.35 + 0.65 * basin) + rim * rim * 9;
  // the river: a broad valley lowered toward meadow height, and a channel cut into its floor that
  // widens downstream (it runs on out past the world's edge)
  const r = riverDist(t, x, z);
  if (r.d < 40) {
    const w = 2.2 + Math.min(1.6, r.s / 60);
    const valley = 1 - smooth(w * 1.5, w * 7, r.d);
    if (h > 0.9) h -= (h - 0.9) * 0.85 * valley;
    const channel = 1 - smooth(w * 0.55, w * 1.35, r.d);
    // (the channel only ever lowers the ground: where the course starts inside the lake it would
    // otherwise RAISE the deep bed into a ridge with a cliff at its mouth)
    if (h > -1.05) h += (-1.05 - h) * channel;
  }
  return h;
}

/**
 * Moisture ∈ [0,1] — tilts dry meadow ↔ damp woodland.
 *
 * @param t - The terrain.
 * @param x - The x, in bu.
 * @param z - The z, in bu.
 * @returns The moisture.
 */
export function moistureAt(t: Terrain, x: number, z: number): number {
  const near = Math.max(0, 1 - Math.hypot(x - t.lakeX, z - t.lakeZ) / (t.lakeR * 2.4));
  return Math.min(1, fbm(x / 30, z / 30, t.hashB, 4) * 0.85 + near * 0.35);
}

/**
 * The biome at (x, z), by its height and moisture.
 *
 * @param t - The terrain.
 * @param x - The x, in bu.
 * @param z - The z, in bu.
 * @returns The biome.
 */
export function biomeAt(t: Terrain, x: number, z: number): Biome {
  const h = heightAt(t, x, z);
  if (h < -1.2) return 'deep';
  if (h < WATER_LEVEL) return 'shallow';
  if (h < 0.45) return 'sand';
  if (h > 7.5) return 'rock';
  return moistureAt(t, x, z) > 0.58 ? 'wood' : 'meadow';
}

/**
 * Whether (x, z) is under the lake or the river.
 *
 * @param t - The terrain.
 * @param x - The x, in bu.
 * @param z - The z, in bu.
 * @returns True under water.
 */
export function isWater(t: Terrain, x: number, z: number): boolean {
  return heightAt(t, x, z) < WATER_LEVEL;
}

/**
 * Surface normal (unit) of the ground at (x, z).
 *
 * @param t - The terrain.
 * @param x - The x, in bu.
 * @param z - The z, in bu.
 * @returns The normal.
 */
export function normalAt(t: Terrain, x: number, z: number): [number, number, number] {
  const e = 0.5;
  const hx = heightAt(t, x + e, z) - heightAt(t, x - e, z);
  const hz = heightAt(t, x, z + e) - heightAt(t, x, z - e);
  const nx = -hx, ny = 2 * e, nz = -hz;
  const l = Math.hypot(nx, ny, nz);
  return [nx / l, ny / l, nz / l];
}

/**
 * Is (x, z) inside the playable world (with a margin)?
 *
 * @param t - The terrain.
 * @param x - The x, in bu.
 * @param z - The z, in bu.
 * @param margin - The margin, in bu.
 * @returns True when it is.
 */
export function inBounds(t: Terrain, x: number, z: number, margin = 4): boolean {
  const h = t.size / 2 - margin;
  return x > -h && x < h && z > -h && z < h;
}

function smooth(a: number, b: number, x: number): number {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}
