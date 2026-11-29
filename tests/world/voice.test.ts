import { describe, expect, it } from 'vitest';
import { grow } from '../../src/engine/grow';
import { genomeOfMorphotype, MORPHOTYPE_IDS } from '../../src/engine/random';
import { traitsOf } from '../../src/sim/traits';
import { CALLS, RATE, renderCall, voiceOf, type Voice } from '../../src/world/voice';

const voice = (id: string, seed = 1): Voice => voiceOf(traitsOf(grow(genomeOfMorphotype(seed, id))));

/** the root mean square of a stretch of samples */
function rms(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, x.length));
}

/** The spectral centroid (Hz) of the loudest 2048 samples, by power: where a sound's energy sits, low to bright. */
function centroid(x: Float32Array): number {
  const n = 2048;
  let best = 0, at = 0;
  for (let i = 0; i + n <= x.length; i += 512) {
    let e = 0;
    for (let j = 0; j < n; j += 4) e += x[i + j] * x[i + j];
    if (e > best) {
      best = e;
      at = i;
    }
  }
  let num = 0, den = 0;
  for (let b = 1; b < n / 2; b += 2) {
    let re = 0, im = 0;
    for (let j = 0; j < n; j++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n);
      const v = (x[at + j] ?? 0) * w;
      re += v * Math.cos((2 * Math.PI * b * j) / n);
      im -= v * Math.sin((2 * Math.PI * b * j) / n);
    }
    const m = re * re + im * im;
    num += m * ((b * RATE) / n);
    den += m;
  }
  return num / Math.max(1e-12, den);
}

describe('voices from a vocal tract', () => {
  it('every body plan calls, each of its five calls a sound of its own', () => {
    for (const id of MORPHOTYPE_IDS) {
      const v = voice(id);
      for (const call of CALLS) {
        const x = renderCall(v, call);
        expect(x.length / RATE, `${id} ${call} length`).toBeGreaterThan(0.05);
        expect(x.length / RATE, `${id} ${call} length`).toBeLessThan(1.2);
        let peak = 0;
        let finite = true;
        for (let i = 0; i < x.length; i++) {
          finite &&= Number.isFinite(x[i]);
          peak = Math.max(peak, Math.abs(x[i]));
        }
        expect(finite, `${id} ${call}`).toBe(true);
        expect(peak, `${id} ${call} peak`).toBeCloseTo(0.9, 3);
        expect(rms(x), `${id} ${call} heard`).toBeGreaterThan(0.02);
      }
    }
  }, 60_000);

  it('a bear’s tract is long and low, a bird’s short and bright', () => {
    const bear = voice('ursid'), bird = voice('bird');
    expect(bear.sections).toBeGreaterThan(2 * bird.sections);
    expect(bear.f0).toBeLessThan(bird.f0 / 4);
    expect(bird.snout).toBeGreaterThan(0); // (a beak's narrow tube)
    for (const call of ['hunt', 'court', 'alarm'] as const) {
      const lo = centroid(renderCall(bear, call)), hi = centroid(renderCall(bird, call));
      expect(lo, call).toBeLessThan(hi * 0.6);
    }
  });

  it('the bigger the body, the longer its tract and the lower its voice', () => {
    const small = voice('rodent'), large = voice('ungulate'), largest = voice('pinniped');
    expect(small.sections).toBeLessThan(large.sections);
    expect(large.sections).toBeLessThanOrEqual(largest.sections);
    expect(small.f0).toBeGreaterThan(large.f0);
  });

  it('mandibles click; a trunk trumpets through a long narrow tube', () => {
    expect(voice('insectoid').click).toBe(true);
    expect(voice('crab').click).toBe(true);
    expect(voice('canid').click).toBe(false);
    expect(voiceOf({ ...traitsOf(grow(genomeOfMorphotype(1, 'ungulate'))), mouth: 'trunk' }).snout).toBeGreaterThan(4);
  });

  it('the same seed makes the same call, another a little different; each in a few milliseconds', () => {
    const v = voice('felid');
    const a = renderCall(v, 'alarm', RATE, 3), b = renderCall(v, 'alarm', RATE, 3), c = renderCall(v, 'alarm', RATE, 4);
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(a.length === c.length && a.every((x, i) => x === c[i])).toBe(false);
    const t0 = performance.now();
    for (const id of ['ursid', 'pinniped', 'bird']) for (const call of CALLS) renderCall(voice(id), call);
    // (fifteen calls, the longest tracts among them)
    expect((performance.now() - t0) / 15).toBeLessThan(40);
  });
});
