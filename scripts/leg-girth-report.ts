/**
 * Whether a body bred for size still stands on legs that could carry it: founders of several kinds, seed
 * by seed, are run through the breeder's directed evolution (engine/pressures.ts runGenerations) with only
 * the Size steer pushed, and each founder and each end of a line is grown and measured. A leg's girth is
 * the mean radius of its limb nodes (the feet left out: they spread wider than their nodes), and its
 * thinnest point the thinnest of them; the trunk's girth is the widest spine node of the section the legs
 * hang from; the body's size is the breeder's own measure (the mean of its three extents). What the
 * report looks for is the leg-to-trunk ratio falling as the body grows. Pure engine, no browser.
 *
 *   npx vite-node scripts/leg-girth-report.ts -- --seeds 50 --gens 30
 *   npx vite-node scripts/leg-girth-report.ts -- --kinds ungulate,felid --size -1
 *   npx vite-node scripts/leg-girth-report.ts -- --seed 0x52763aad --kinds ungulate --lines 8
 */
import { grow, type Phenotype } from '../src/engine/grow';
import { runGenerations, ZERO_PRESSURE } from '../src/engine/pressures';
import { genomeOfMorphotype } from '../src/engine/random';
import { mix32 } from '../src/engine/rng';

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};
const nSeeds = Number(arg('seeds', '50'));
const gens = Number(arg('gens', '30'));
const size = Number(arg('size', '1'));
const kinds = arg('kinds', 'ungulate,felid,canid,ursid,rodent,lizard,crocodilian,bird,primate,insectoid,arachnid,dragon').split(',');
/** one founder's seed, run through several lines (streams), instead of many founders */
const oneSeed = arg('seed', '');
const lines = Number(arg('lines', '1'));

/** a grown body's legs and trunk, measured */
interface Girth {
  leg: number; // mean radius of the leg nodes, feet left out (bu)
  thin: number; // the thinnest leg node (bu)
  trunk: number; // widest spine node of the section the legs hang from (bu)
  size: number; // mean of the body's three extents (bu): the Size steer's own measure
  long: number; // the body's length, nose to tail (bu)
  legLen: number; // mean reach of a leg, root to foot (bu)
}

function measure(p: Phenotype): Girth | null {
  const parent = new Map<number, number>();
  for (const [a, b] of p.edges) parent.set(b, a);
  const legNodes = p.nodes.map((n, i) => [n, i] as const).filter(([n]) => n.part?.kind === 'leg' && n.kind === 'limb');
  if (legNodes.length === 0) return null;
  // the sections the legs hang from: each leg's root node joins a spine node
  const sections = new Set<number>();
  const roots: number[] = [];
  for (const [, i] of legNodes) {
    const up = parent.get(i);
    if (up === undefined) continue;
    const u = p.nodes[up];
    if (u.kind === 'spine') {
      sections.add(u.segment ?? 0);
      roots.push(i);
    }
  }
  let trunk = 0;
  for (const n of p.nodes) if (n.kind === 'spine' && sections.has(n.segment ?? 0)) trunk = Math.max(trunk, n.radius);
  // each leg's reach: from its root down its chain to the foot
  const child = new Map<number, number[]>();
  for (const [a, b] of p.edges) child.set(a, [...(child.get(a) ?? []), b]);
  let reach = 0;
  for (const r of roots) {
    let at = r;
    let len = 0;
    for (let k = 0; k < 12; k++) {
      const next = (child.get(at) ?? []).find((c) => p.nodes[c].part?.kind === 'leg');
      if (next === undefined) break;
      const [a, b] = [p.nodes[at].pos, p.nodes[next].pos];
      len += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      at = next;
    }
    reach += len;
  }
  const [lo, hi] = [p.bounds.min, p.bounds.max];
  return {
    leg: legNodes.reduce((s, [n]) => s + n.radius, 0) / legNodes.length,
    thin: Math.min(...legNodes.map(([n]) => n.radius)),
    trunk,
    size: (hi[0] - lo[0] + hi[1] - lo[1] + hi[2] - lo[2]) / 3,
    long: hi[2] - lo[2],
    legLen: roots.length ? reach / roots.length : 0,
  };
}

const quantile = (xs: number[], q: number): number => {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
};
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '—').padStart(6);
const pct = (v: number) => `${(v * 100).toFixed(0)}%`.padStart(5);

const pressure = { ...ZERO_PRESSURE, size };
console.log(`Size ${size >= 0 ? '+' : ''}${size}, ${gens} generations, litter 12; leg = mean leg-node radius, trunk = widest spine node of the legs' section`);
console.log('kind'.padEnd(13) + ['lines', 'size0', 'size1', 'trunk0', 'trunk1', 'leg0', 'leg1', 'L/T 0', 'L/T 1', 'L/T×', 'p10×', 'L/S 0', 'L/S 1', '<0.6×', '<0.4×', 'thin1'].map((c) => c.padStart(6)).join(' '));
const all: number[] = [];
for (const kind of kinds) {
  const rows: { a: Girth; b: Girth }[] = [];
  const runs: [number, number][] = oneSeed
    ? Array.from({ length: lines }, (_, k) => [Number(oneSeed) >>> 0, mix32(Number(oneSeed) >>> 0, 1000 + k)])
    : Array.from({ length: nSeeds }, (_, s) => [mix32(0x1e9, s), mix32(s + 1, 7)]);
  for (const [seed, stream] of runs) {
    const root = genomeOfMorphotype(seed, kind);
    const path = runGenerations(root, pressure, gens, stream);
    const a = measure(grow(root));
    const b = measure(grow(path[path.length - 1]));
    if (a && b) rows.push({ a, b });
  }
  const lt0 = rows.map((r) => r.a.leg / r.a.trunk);
  const lt1 = rows.map((r) => r.b.leg / r.b.trunk);
  const change = rows.map((r) => r.b.leg / r.b.trunk / (r.a.leg / r.a.trunk));
  all.push(...change);
  const med = (pick: (r: { a: Girth; b: Girth }) => number) => quantile(rows.map(pick), 0.5);
  console.log(
    kind.padEnd(13) +
      [
        String(rows.length).padStart(6),
        f2(med((r) => r.a.size)),
        f2(med((r) => r.b.size)),
        f2(med((r) => r.a.trunk)),
        f2(med((r) => r.b.trunk)),
        f2(med((r) => r.a.leg)),
        f2(med((r) => r.b.leg)),
        f2(quantile(lt0, 0.5)),
        f2(quantile(lt1, 0.5)),
        f2(quantile(change, 0.5)),
        f2(quantile(change, 0.1)),
        f2(med((r) => r.a.leg / r.a.size)),
        f2(med((r) => r.b.leg / r.b.size)),
        pct(change.filter((c) => c < 0.6).length / Math.max(change.length, 1)),
        pct(change.filter((c) => c < 0.4).length / Math.max(change.length, 1)),
        f2(med((r) => r.b.thin / r.b.trunk)),
      ].join(' '),
  );
  if (oneSeed)
    for (const r of rows)
      console.log(`  size ${f2(r.a.size)} → ${f2(r.b.size)}  long ${f2(r.a.long)} → ${f2(r.b.long)}  trunk ${f2(r.a.trunk)} → ${f2(r.b.trunk)}  leg ${f2(r.a.leg)} → ${f2(r.b.leg)}  thin ${f2(r.a.thin)} → ${f2(r.b.thin)}  reach ${f2(r.a.legLen)} → ${f2(r.b.legLen)}`);
}
console.log(`all lines: ${all.length}; leg-to-trunk ratio, end over founder: median ${f2(quantile(all, 0.5))}, p10 ${f2(quantile(all, 0.1))}, p90 ${f2(quantile(all, 0.9))}; below 0.6× ${pct(all.filter((c) => c < 0.6).length / all.length)}, below 0.4× ${pct(all.filter((c) => c < 0.4).length / all.length)}`);
console.log('columns: 0 = founder, 1 = end of line (medians); L/T leg over trunk; L/T× its change, end over founder (p10× its 10th percentile); L/S leg over size; <0.6× and <0.4× the share of lines whose L/T fell that far; thin1 the end\'s thinnest leg node over its trunk');
