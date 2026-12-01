/**
 * The range map's picture: each species' cells (sim/ranges.ts) painted in its colour, softened, into the
 * RGBA bytes of a MAP_W × MAP_H map of the globe (the texture Ranges.tsx lays over it). Where species
 * overlap, their colours mix by how many of each stand there. Pure: no three.js, so it is tested headless.
 */
import { MAP_H, MAP_W, rangesOf, spreadAt, SPREAD_H, SPREAD_W } from '../../sim/ranges';
import type { World } from '../../sim/world';

/** One species' layer: its colour (a hue, 0 … 1: the census's swatch) and its weight in each cell. */
export interface RangeLayer {
  hue: number;
  cells: Map<number, number>;
}

/**
 * the census's colour of a hue (its hsl(h, 62%, 58%)), as bytes
 *
 * @param h - The hue.
 * @returns The color, as bytes.
 */
export function hueRgb(h: number): [number, number, number] {
  const s = 0.62, l = 0.58;
  const k = (n: number) => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/**
 * how much a cell holding `n` of a species shows it
 *
 * @param n - How many there.
 * @returns The weight.
 */
const weightOf = (n: number) => Math.min(1, 0.55 + 0.15 * n);

/**
 * Each living species' layer now, from where its members stand (only `only`'s, if given).
 *
 * @param w - The world.
 * @param only - The one species, or null for all.
 * @returns The layers.
 */
export function liveLayers(w: World, only: number | null = null): RangeLayer[] {
  const out: RangeLayer[] = [];
  for (const [id, cells] of rangesOf(w, MAP_W, MAP_H)) {
    if (only !== null && id !== only) continue;
    const sp = w.species.find((s) => s.id === id);
    if (!sp) continue;
    const m = new Map<number, number>();
    for (const [k, n] of cells) m.set(k, weightOf(n));
    out.push({ hue: sp.hue, cells: m });
  }
  return out;
}

/**
 * Each species' layer as its spread stood at a moment `t` (only `only`'s, if given): its kept samples, on
 * the coarser map, each cell laid over the four of the picture's under it.
 *
 * @param w - The world.
 * @param t - The moment, in sim seconds.
 * @param only - The one species, or null for all.
 * @returns The layers.
 */
export function spreadLayers(w: World, t: number, only: number | null = null): RangeLayer[] {
  const out: RangeLayer[] = [];
  const fx = MAP_W / SPREAD_W, fy = MAP_H / SPREAD_H;
  for (const sp of w.species) {
    if (only !== null && sp.id !== only) continue;
    const s = spreadAt(sp, t);
    if (!s) continue;
    const m = new Map<number, number>();
    for (const k of s.cells) {
      const i = k % SPREAD_W, j = Math.floor(k / SPREAD_W);
      for (let dj = 0; dj < fy; dj++) for (let di = 0; di < fx; di++) m.set((j * fy + dj) * MAP_W + i * fx + di, 0.8);
    }
    out.push({ hue: sp.hue, cells: m });
  }
  return out;
}

/**
 * the softening of a range's edge: a cell into its neighbours (wider, from orbit a herd of a few cells read
 * as a glow, not a range)
 */
const BLUR = [1, 2, 1].map((x) => x / 4);
const REACH = (BLUR.length - 1) / 2;

/**
 * Blur four channels of a W × H map, across (wrapping round: longitude) and up (stopping at the poles).
 *
 * @param src - The map.
 * @param W - Its width.
 * @param H - Its height.
 * @returns The blurred map.
 */
function blur(src: Float32Array, W: number, H: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++)
      for (let c = 0; c < 4; c++) {
        let v = 0;
        for (let d = -REACH; d <= REACH; d++) v += BLUR[d + REACH] * src[(j * W + ((i + d + W) % W)) * 4 + c];
        tmp[(j * W + i) * 4 + c] = v;
      }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++)
      for (let c = 0; c < 4; c++) {
        let v = 0;
        for (let d = -REACH; d <= REACH; d++) v += BLUR[d + REACH] * tmp[(Math.min(H - 1, Math.max(0, j + d)) * W + i) * 4 + c];
        out[(j * W + i) * 4 + c] = v;
      }
  return out;
}

/** the most a range covers the ground under it */
export const RANGE_ALPHA = 0.8;

/**
 * Paint the layers into `out` (RGBA bytes, W × H, row by row from the south pole), softened `passes`
 * times (a spread's coarser cells want two, or they read as squares).
 *
 * @param out - The bytes to paint into.
 * @param layers - The layers.
 * @param W - The width.
 * @param H - The height.
 * @param passes - How many times to soften.
 */
export function paintRanges(out: Uint8Array, layers: readonly RangeLayer[], W = MAP_W, H = MAP_H, passes = 1): void {
  // each cell's colours summed by weight, and the weights summed (then softened, and divided out)
  const acc = new Float32Array(W * H * 4);
  for (const L of layers) {
    const [r, g, b] = hueRgb(L.hue);
    for (const [k, wt] of L.cells) {
      acc[k * 4] += r * wt;
      acc[k * 4 + 1] += g * wt;
      acc[k * 4 + 2] += b * wt;
      acc[k * 4 + 3] += wt;
    }
  }
  let soft = acc;
  for (let i = 0; i < passes; i++) soft = blur(soft, W, H);
  for (let k = 0; k < W * H; k++) {
    const wt = soft[k * 4 + 3];
    // (where the softening reaches, the colour is the mix under it; it fades out over its edge)
    const a = Math.min(RANGE_ALPHA, wt * 4);
    if (a < 0.02) {
      out[k * 4 + 3] = 0;
      continue;
    }
    out[k * 4] = Math.round(soft[k * 4] / wt);
    out[k * 4 + 1] = Math.round(soft[k * 4 + 1] / wt);
    out[k * 4 + 2] = Math.round(soft[k * 4 + 2] / wt);
    out[k * 4 + 3] = Math.round(a * 255);
  }
}
