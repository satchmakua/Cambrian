/**
 * The light of a planet's air, worked out in plain numbers (no three.js, so it runs in a Node test): how
 * thick the air is at each height, how much of the sun's light gets through it to a place, and what the air
 * between two places sends toward the first. The shaders (viewer/airShader.ts) do the same sums on the
 * graphics card, reading the air's depth from the table made here (`depthTable`).
 *
 * The air is two things, each thinning with height and gone at the air's top:
 * - a gas, which scatters blue most (as the fourth power of the light's frequency, Rayleigh's law: Earth's
 *   own ratio of red, green and blue), evenly forward and back;
 * - a haze, grey, which throws most of its light forward (Henyey–Greenstein), so the sky glows round the
 *   sun. A wet or a warm planet has more of it.
 *
 * Single scattering only: light bounced once on its way to the eye. The air is thinner than Earth's (a
 * blue optical depth of 0.055 straight up, against Earth's 0.27): the creatures are seen through tens of bu of
 * it near the ground, where Earth's air in proportion would wash them blue. About a sixth of the blue is lost
 * over 40 bu of ground, a quarter over 80; from space it is a thin blue rim.
 */
import type { Vec3 } from '../../sim/sphere';

/** A planet's air, as the light sees it. */
export interface Air {
  /** the ground's radius (the sea's level) */
  R: number;
  /** the radius of the air's top */
  top: number;
  /** the heights (bu) over which the gas and the haze thin by e */
  gasHeight: number;
  hazeHeight: number;
  /** the gas's scattering at sea level, per bu, for red, green and blue */
  gas: Vec3;
  /** the haze's scattering at sea level, per bu, and its extinction (it also absorbs a little) */
  haze: number;
  hazeExt: number;
  /** how far the haze throws its light forward (0: evenly, 1: all straight on) */
  g: number;
  /** how many times over the sunlight's own way through the air is counted (see `SUN_PATH`) */
  sunPath: number;
}

/** what a ray that meets the ground counts as: no light gets through it */
export const BLOCKED = 6e4;
/** Earth's gas scattering for red, green and blue (680, 550, 440 nm), blue 1 */
export const GAS_RATIO: Vec3 = [0.175, 0.408, 1];
/** the gas's optical depth straight up from the sea, in blue: Earth's is 0.27 */
export const GAS_DEPTH = 0.055;
/** the gas's scale height, as a share of the air's depth */
export const GAS_HEIGHT = 0.25;
/** the haze's optical depth straight up on a planet of middling wet and warmth */
export const HAZE_DEPTH = 0.015;
/** the haze's scale height, as a share of the air's depth: it lies low */
export const HAZE_HEIGHT = 0.15;
/** the haze's forward throw */
export const HAZE_G = 0.76;
/** the haze's extinction over its scattering (what it absorbs) */
export const HAZE_ABSORB = 1.11;
/**
 * The sunlight's way through the air is counted this many times over. On a planet this small a low sun's
 * light crosses too little air to redden (a quarter of the blue lost at sunset, where Earth loses nearly
 * all of it), and an evening with no colour reads as no air at all. The eye's own way is counted as it is,
 * so the haze near the ground stays as faint.
 */
export const SUN_PATH = 4;

/**
 * How far the air reaches above the sea (bu): deep enough to fly in on any size of planet.
 *
 * @param radius - The planet's radius.
 * @returns The air's radius.
 */
export function airRadius(radius: number): number {
  return radius * 1.18 + 15;
}

/**
 * A planet's air from its size, and its wet and warmth (each −1…1, as the planet's design gives them).
 *
 * @param radius - The planet's radius.
 * @param climate - Its wetness and temperature (0 when not given).
 * @param climate.wetness - How wet it is, −1…1.
 * @param climate.temperature - How warm it is, −1…1.
 * @returns The air.
 */
export function airOf(radius: number, climate: { wetness?: number; temperature?: number } = {}): Air {
  const top = airRadius(radius), depth = top - radius;
  const gasHeight = GAS_HEIGHT * depth, hazeHeight = HAZE_HEIGHT * depth;
  // (the depth straight up is the sea-level scattering times the scale height, less the share cut off at the top)
  const gasBlue = GAS_DEPTH / (gasHeight * column(depth / gasHeight));
  const hazy = Math.min(2, Math.max(0.4, 1 + 0.6 * (climate.wetness ?? 0) + 0.3 * (climate.temperature ?? 0)));
  const haze = (HAZE_DEPTH * hazy) / (hazeHeight * column(depth / hazeHeight));
  return {
    R: radius,
    top,
    gasHeight,
    hazeHeight,
    gas: [GAS_RATIO[0] * gasBlue, GAS_RATIO[1] * gasBlue, GAS_RATIO[2] * gasBlue],
    haze,
    hazeExt: haze * HAZE_ABSORB,
    g: HAZE_G,
    sunPath: SUN_PATH,
  };
}

/**
 * the depth of a column of air whose density falls as `density` gives, in scale heights (it is 1 for an air
 * with no top)
 *
 * @param depth - The air's depth, in scale heights.
 * @returns The column's depth.
 */
function column(depth: number): number {
  const fade = Math.exp(-depth);
  return (1 - fade - depth * fade) / (1 - fade);
}

/**
 * How dense the gas and the haze are at a height, as a share of their density at sea level: thinning by e
 * every scale height, and falling to nothing at the air's top (so the air has no hard edge seen from
 * space). Below the sea it is as at the sea.
 *
 * @param air - The air.
 * @param h - The height over the sea (bu).
 * @returns The gas's density and the haze's.
 */
export function density(air: Air, h: number): [number, number] {
  const depth = air.top - air.R;
  const y = Math.max(0, h);
  if (y >= depth) return [0, 0];
  const one = (H: number) => {
    const fade = Math.exp(-depth / H);
    return (Math.exp(-y / H) - fade) / (1 - fade);
  };
  return [one(air.gasHeight), one(air.hazeHeight)];
}

/**
 * where a ray crosses a sphere about the origin
 *
 * @param o - The ray's start.
 * @param d - Its way (a unit vector).
 * @param r - The sphere's radius.
 * @returns How far along the ray it goes in and comes out, or null if it misses.
 */
function crossing(o: Vec3, d: Vec3, r: number): [number, number] | null {
  const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
  const c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  return [-b - s, -b + s];
}

/**
 * The air a ray passes through from a height to the top, along a way `mu` (the cosine of its angle from
 * straight up): the gas's and the haze's density summed along it (bu at sea-level density). A ray that meets
 * the ground first counts as `BLOCKED`.
 *
 * @param air - The air.
 * @param h - The height it starts at (bu over the sea; below the sea counts as at it).
 * @param mu - The cosine of its angle from straight up.
 * @param steps - The points it is summed at.
 * @returns The gas's depth and the haze's.
 */
export function depthUp(air: Air, h: number, mu: number, steps = 64): [number, number] {
  const depth = air.top - air.R;
  const r = air.R + Math.max(0, Math.min(h, depth));
  const s = Math.sqrt(Math.max(0, 1 - mu * mu));
  // (heading down, and passing nearer the middle than the ground: it meets the ground)
  if (mu < 0 && r * s < air.R) return [BLOCKED, BLOCKED];
  const out = crossing([0, r, 0], [s, mu, 0], air.top);
  const len = out ? Math.max(0, out[1]) : 0;
  if (len <= 0) return [0, 0];
  // (density's sums inlined: the table makes this call thousands of times as a planet opens)
  const fG = Math.exp(-depth / air.gasHeight), fH = Math.exp(-depth / air.hazeHeight);
  const ds = len / steps;
  let gas = 0, haze = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * ds;
    const x = s * t, y = r + mu * t;
    const above = Math.sqrt(x * x + y * y) - air.R;
    if (above >= depth) continue;
    const z = Math.max(0, above);
    gas += Math.max(0, Math.exp(-z / air.gasHeight) - fG) / (1 - fG);
    haze += Math.max(0, Math.exp(-z / air.hazeHeight) - fH) / (1 - fH);
  }
  return [gas * ds, haze * ds];
}

/** the table's width: the heights across it, the sea to the top */
export const TABLE_W = 32;
/** the table's height: the ways up it, straight down to straight up */
export const TABLE_H = 128;

/**
 * The air's depth to the top from every height and every way, as the shaders read it: `TABLE_W` heights
 * (the sea to the top) by `TABLE_H` ways (straight down to straight up), two numbers each (the gas's depth,
 * the haze's), row by row.
 *
 * @param air - The air.
 * @returns The table.
 */
export function depthTable(air: Air): Float32Array {
  const out = new Float32Array(TABLE_W * TABLE_H * 2);
  const depth = air.top - air.R;
  for (let j = 0; j < TABLE_H; j++) {
    const mu = -1 + (2 * j) / (TABLE_H - 1);
    for (let i = 0; i < TABLE_W; i++) {
      const [a, b] = depthUp(air, (depth * i) / (TABLE_W - 1), mu, 32);
      out[(j * TABLE_W + i) * 2] = a;
      out[(j * TABLE_W + i) * 2 + 1] = b;
    }
  }
  return out;
}

/**
 * How much of each colour of light gets through a depth of air.
 *
 * @param air - The air.
 * @param d - The gas's depth and the haze's.
 * @returns The share of red, green and blue that gets through.
 */
export function through(air: Air, d: readonly [number, number]): Vec3 {
  return [0, 1, 2].map((k) => Math.exp(-(air.gas[k] * d[0] + air.hazeExt * d[1]))) as Vec3;
}

/**
 * The share of the sun's light (red, green, blue) that reaches a place through the air (its way counted
 * `SUN_PATH` times over): none on the night side, reddened at the day's edge.
 *
 * @param air - The air.
 * @param at - The place.
 * @param sun - The sun's way (a unit vector).
 * @returns The share of each colour.
 */
export function sunlightAt(air: Air, at: Vec3, sun: Vec3): Vec3 {
  const r = Math.hypot(at[0], at[1], at[2]);
  const mu = (at[0] * sun[0] + at[1] * sun[1] + at[2] * sun[2]) / r;
  const [g, h] = depthUp(air, r - air.R, mu);
  return through(air, [g * air.sunPath, h * air.sunPath]);
}

/**
 * the gas's scattering by angle: as much back as forward
 *
 * @param c - The cosine between the light's way and the ray's.
 * @returns The phase.
 */
export const phaseGas = (c: number): number => (3 / (16 * Math.PI)) * (1 + c * c);
/**
 * the haze's: thrown forward
 *
 * @param g - The haze's forward throw.
 * @param c - The cosine between the light's way and the ray's.
 * @returns The phase.
 */
export const phaseHaze = (g: number, c: number): number => (1 - g * g) / (4 * Math.PI * Math.pow(1 + g * g - 2 * g * c, 1.5));

/**
 * What the air between `a` and `b` sends toward `a` from a light along `sun` of strength 1 (red, green,
 * blue), and the share of `b`'s own light that reaches `a` — the sums the shaders make, here at more points
 * and with the depths to the top worked out rather than read from the table.
 *
 * @param air - The air.
 * @param a - Where it is seen from.
 * @param b - What is seen.
 * @param sun - The light's way (a unit vector).
 * @param steps - The points along the way.
 * @returns The light the air sends, and the share that gets through.
 */
export function lightBetween(air: Air, a: Vec3, b: Vec3, sun: Vec3, steps = 32): { light: Vec3; through: Vec3 } {
  const v: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(v[0], v[1], v[2]);
  const none = { light: [0, 0, 0] as Vec3, through: [1, 1, 1] as Vec3 };
  if (L < 1e-6) return none;
  const d: Vec3 = [v[0] / L, v[1] / L, v[2] / L];
  const top = crossing(a, d, air.top);
  if (!top) return none;
  const t0 = Math.max(0, top[0]), t1 = Math.min(L, top[1]);
  if (t1 <= t0) return none;
  const ds = (t1 - t0) / steps;
  let odG = 0, odH = 0;
  const sumG: Vec3 = [0, 0, 0], sumH: Vec3 = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = t0 + (i + 0.5) * ds;
    const x: Vec3 = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
    const [g, h] = density(air, Math.hypot(x[0], x[1], x[2]) - air.R);
    const seen = through(air, [odG + 0.5 * g * ds, odH + 0.5 * h * ds]);
    const lit = sunlightAt(air, x, sun);
    for (let k = 0; k < 3; k++) {
      sumG[k] += seen[k] * lit[k] * g * ds;
      sumH[k] += seen[k] * lit[k] * h * ds;
    }
    odG += g * ds;
    odH += h * ds;
  }
  const c = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2];
  const pg = phaseGas(c), ph = phaseHaze(air.g, c);
  return {
    light: [0, 1, 2].map((k) => air.gas[k] * sumG[k] * pg + air.haze * sumH[k] * ph) as Vec3,
    through: through(air, [odG, odH]),
  };
}
