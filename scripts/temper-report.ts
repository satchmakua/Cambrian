/**
 * Temperaments over the years (G4): seeded starter valleys run headless, each beside the same valley with its
 * hunters (the canids and felids) left out, and the mean of each temperament among the lines of its land
 * grazers and small omnivores — and among its hunters' — year by year. Selection shows as the difference
 * between the two: the hunted lines grow warier, the unhunted ones only drift. Pure simulation, no browser;
 * a few minutes a seed.
 *
 *   npx vite-node scripts/temper-report.ts -- --seeds 1,2,3 --years 6
 */
import { createWorld, release, stepWorld, STEP, DAY_LENGTH, YEAR_DAYS, type World, type Species } from '../src/sim/world';
import { genomeOfMorphotype } from '../src/engine/random';
import { starterCast } from '../src/sim/cast';
import { TEMPER_KEYS, type Temper } from '../src/engine/genome';
import { temperOf } from '../src/sim/temper';

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};
const seeds = arg('seeds', '1,2,3').split(',').map(Number);
const years = Number(arg('years', '6'));

/** the starter valley's hunters, and the kinds they hunt on land */
const HUNTERS = new Set(['canid', 'felid']);
const PREY = new Set(['rodent', 'ungulate', 'insectoid', 'bird', 'anuran']);

function rootOf(w: World, sp: Species): Species {
  let s = sp;
  for (let i = 0; i < 64 && s.parent !== null; i++) s = w.species.find((x) => x.id === s.parent) ?? s;
  return s;
}

/**
 * Each year's mean temperament, lines of a kind weighed alike: [year][prey | hunters] → Temper (null: none
 * alive).
 *
 * @param seed - The world's seed.
 * @param hunted - Whether the hunters are released too.
 * @returns Each year's means, prey first, then hunters.
 */
function runValley(seed: number, hunted: boolean): (Temper | null)[][] {
  const w = createWorld(seed);
  // (populated as a new game's standard valley is, and as the fingerprint does)
  starterCast('standard').forEach(([kind, n], i) => {
    if (!hunted && HUNTERS.has(kind)) return;
    release(w, genomeOfMorphotype((w.seed * 97 + i * 13) >>> 0, kind), n, undefined, kind);
  });
  const out: (Temper | null)[][] = [];
  for (let y = 1; y <= years; y++) {
    for (let i = 0; i < (DAY_LENGTH * YEAR_DAYS) / STEP; i++) stepWorld(w);
    const by = new Map<string, Temper[]>();
    for (const c of w.creatures) {
      if (!c.alive) continue;
      // (the kind its line was released as: a founding species is named for it, 'rodent α')
      const kind = rootOf(w, w.species.find((s) => s.id === c.species)!).name.split(' ')[0];
      (by.get(kind) ?? by.set(kind, []).get(kind)!).push(temperOf(c.genome));
    }
    const meanOf = (kinds: Set<string>): Temper | null => {
      const lines = [...by].filter(([k]) => kinds.has(k)).map(([, ts]) => ts);
      if (lines.length === 0) return null;
      const m = {} as Temper;
      for (const k of TEMPER_KEYS) m[k] = lines.reduce((a, ts) => a + ts.reduce((b, t) => b + t[k], 0) / ts.length, 0) / lines.length;
      return m;
    };
    out.push([meanOf(PREY), meanOf(HUNTERS)]);
  }
  return out;
}

const f = (v: number | undefined) => (v === undefined ? '    -' : (v >= 0 ? '+' : '') + v.toFixed(2));
const all: { hunted: (Temper | null)[][]; alone: (Temper | null)[][] }[] = [];
for (const seed of seeds) {
  const t0 = Date.now();
  const hunted = runValley(seed, true), alone = runValley(seed, false);
  all.push({ hunted, alone });
  console.log(`seed ${seed} (${((Date.now() - t0) / 1000).toFixed(0)} s): prey boldness, hunted | alone; the hunters' scavenging`);
  for (let y = 0; y < years; y++) console.log(`  year ${y + 1}: ${f(hunted[y][0]?.bold)} | ${f(alone[y][0]?.bold)}   hunters ${f(hunted[y][1]?.scav)}`);
}
console.log(`\nacross ${seeds.length} seeds, the prey lines' mean temperament (hunted | alone):`);
for (let y = 0; y < years; y++) {
  const avg = (pick: (r: { hunted: (Temper | null)[][]; alone: (Temper | null)[][] }) => Temper | null, k: keyof Temper) => {
    const vs = all.map(pick).filter((t): t is Temper => !!t).map((t) => t[k]);
    return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : undefined;
  };
  console.log(`  year ${y + 1}: ` + TEMPER_KEYS.map((k) => `${k} ${f(avg((r) => r.hunted[y][0], k))} | ${f(avg((r) => r.alone[y][0], k))}`).join('   '));
}
