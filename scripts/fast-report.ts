/**
 * What a fast pass of time trades: the same worlds run on for years at the world's own step and at the fast
 * pass's (sim/fastForward.ts FAST_STEP), seed by seed, how fast each ran and what came of it: how many lived,
 * were born, killed by hunters, starved and died of old age a year, the species that arose and died out, and
 * how deep the lines ran. Pure simulation: no browser.
 *
 *   npx vite-node scripts/fast-report.ts -- --seeds 1,2,3,4 --years 5
 *   npx vite-node scripts/fast-report.ts -- --planet earthlike --cap 600 --seeds 7,8 --years 2
 *   (--steps 1,4,8: the steps to compare, as multiples of the world's own; the default 1 and the fast one)
 */
import { createPlanet, createWorld, release, stepWorld, DAY_LENGTH, STEP, YEAR_DAYS, liveCount, type World } from '../src/sim/world';
import { FAST_STEP } from '../src/sim/fastForward';
import { genomeOfMorphotype } from '../src/engine/random';
import { starterCast } from '../src/sim/cast';
import { presetById, specOf } from '../src/sim/planetDesign';

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};
const seeds = arg('seeds', '1,2,3,4').split(',').map(Number);
const years = Number(arg('years', '5'));
const planet = arg('planet', '');
const cap = Number(arg('cap', planet ? '600' : '165'));
const steps = arg('steps', `1,${FAST_STEP / STEP}`).split(',').map(Number);

function make(seed: number): World {
  const design = planet ? presetById(planet)?.design : null;
  if (planet && !design) throw new Error(`no planet preset "${planet}"`);
  const w = design ? createPlanet(specOf(seed, design), cap) : createWorld(seed * 1013, cap);
  starterCast('standard').forEach(([kind, n], i) => release(w, genomeOfMorphotype((w.seed * 97 + i * 13) >>> 0, kind), n, undefined, kind));
  return w;
}

const COLS = ['s/year', 'alive', 'births', 'kills', 'starved', 'old age', 'arose', 'died out', 'deepest'] as const;
type Row = Record<(typeof COLS)[number], number>;

function run(seed: number, k: number): Row {
  const w = make(seed);
  const t0 = Date.now();
  let alive = 0;
  for (let d = 0; d < years * YEAR_DAYS; d++) {
    for (let i = 0; i < DAY_LENGTH / (STEP * k); i++) stepWorld(w, STEP * k);
    alive += liveCount(w);
  }
  const ty = w.tally;
  return {
    's/year': (Date.now() - t0) / 1000 / years,
    alive: alive / (years * YEAR_DAYS),
    births: ty.births / years,
    kills: ty.kills / years,
    starved: ty.starvation / years,
    'old age': ty.oldAge / years,
    arose: ty.speciations,
    'died out': w.species.filter((s) => s.extinctAt !== null).length,
    deepest: Math.max(0, ...w.creatures.map((c) => c.generation)),
  };
}

const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)).padStart(8);
console.log(`${planet ? `planet ${planet}` : 'valley'}, room for ${cap}, ${years} year${years === 1 ? '' : 's'}; a year's counts, then the run's totals (one run swings widely: compare several seeds)`);
console.log(`${'step'.padEnd(6)}${'seed'.padStart(6)}${COLS.map((c) => c.padStart(9)).join('')}`);
const means = new Map<number, Row>();
for (const k of steps) {
  const sum = Object.fromEntries(COLS.map((c) => [c, 0])) as Row;
  for (const seed of seeds) {
    const r = run(seed, k);
    for (const c of COLS) sum[c] += r[c] / seeds.length;
    console.log(`${`${k}×`.padEnd(6)}${String(seed).padStart(6)}${COLS.map((c) => ` ${fmt(r[c])}`).join('')}`);
  }
  means.set(k, sum);
}
console.log('means');
for (const [k, m] of means) console.log(`${`${k}×`.padEnd(6)}${''.padStart(6)}${COLS.map((c) => ` ${fmt(m[c])}`).join('')}`);
const base = means.get(steps[0])!;
for (const [k, m] of means) {
  if (k === steps[0]) continue;
  console.log(`${k}× against ${steps[0]}×: ${(base['s/year'] / m['s/year']).toFixed(1)}× as quick; ${COLS.slice(1, 6).map((c) => `${c} ${m[c] >= base[c] ? '+' : ''}${(((m[c] - base[c]) / Math.max(1e-9, base[c])) * 100).toFixed(0)}%`).join(', ')}`);
}
