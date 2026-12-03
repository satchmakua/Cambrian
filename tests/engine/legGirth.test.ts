import { describe, it, expect } from 'vitest';
import { grow, legLoad, loadedLegGirth, bodyGirth, developBauplan, expressForm, type Phenotype } from '../../src/engine/grow';
import { runGenerations, ZERO_PRESSURE } from '../../src/engine/pressures';
import { genomeOfMorphotype, MORPHOTYPE_IDS } from '../../src/engine/random';
import { mix32 } from '../../src/engine/rng';
import type { SegmentGene } from '../../src/engine/genome';

/** a body's mean leg radius (feet left out) over the widest spine node of the section the legs hang from */
function legToTrunk(p: Phenotype): number {
  const parent = new Map<number, number>();
  for (const [a, b] of p.edges) parent.set(b, a);
  const legs = p.nodes.map((n, i) => [n, i] as const).filter(([n]) => n.part?.kind === 'leg' && n.kind === 'limb');
  const sections = new Set<number>();
  for (const [, i] of legs) {
    const up = p.nodes[parent.get(i) ?? -1];
    if (up?.kind === 'spine') sections.add(up.segment ?? 0);
  }
  let trunk = 0;
  for (const n of p.nodes) if (n.kind === 'spine' && sections.has(n.segment ?? 0)) trunk = Math.max(trunk, n.radius);
  return legs.reduce((s, [n]) => s + n.radius, 0) / legs.length / trunk;
}

describe('leg girth under a growing body', () => {
  it('leaves a leg its genes under an ordinary body, and thickens it faster than the body under a big one', () => {
    for (const g of [0.15, 0.4, 0.75]) {
      expect(legLoad(g)).toBe(1);
      for (const t of [0.01, 0.2, 0.6]) expect(loadedLegGirth(t, g, g)).toBe(t);
    }
    expect(legLoad(1.5)).toBeCloseTo(Math.pow(2, 1.5));
    let floor = 0;
    for (let g = 0.8; g <= 2.5; g += 0.1) {
      expect(legLoad(g + 0.1)).toBeGreaterThan(legLoad(g) * ((g + 0.1) / g)); // girth outpaces the body's
      for (const section of [0.3, g]) {
        for (const t of [0.01, 0.05, 0.2, 0.6]) {
          const r = loadedLegGirth(t, section, g);
          expect(r).toBeGreaterThanOrEqual(t); // never thinner than its genes
          expect(r).toBeLessThanOrEqual(Math.max(t, 0.6 * section) + 1e-12); // never past 0.6 ×its section by thickening
        }
      }
      // (a thread of a joint is raised to a floor that rises with the load)
      expect(loadedLegGirth(0.01, g, g)).toBeGreaterThan(floor);
      floor = loadedLegGirth(0.01, g, g);
    }
    expect(loadedLegGirth(0.01, 2.5, 2.5)).toBeGreaterThan(0.25 * 2.5);
  });

  it('touches no founder: every legged body of the library is under the threshold', () => {
    for (const id of MORPHOTYPE_IDS) {
      for (let s = 0; s < 40; s++) {
        const dev = developBauplan(expressForm(genomeOfMorphotype(s * 7919 + 3, id)));
        let legged = false;
        for (let seg: SegmentGene | undefined = dev.body; seg; seg = seg.child) legged ||= seg.appendages.some((a) => a.kind === 'leg');
        if (legged) expect(legLoad(bodyGirth(dev))).toBe(1);
      }
    }
  });

  it("keeps lines bred for size on legs in proportion to their founders'", () => {
    // (the case that showed it: an ungulate founder bred for Size +1 for 30 generations grew sixty units long,
    // its trunk three times its founder's girth, on legs a fifteenth of it — a tube on threads; with it, the
    // first line of each kind scripts/leg-girth-report.ts runs. Left at their genes, these lines kept a
    // median 0.22 of their founders' leg-to-trunk ratio, the tube 0.22 and the worst 0.12)
    const lines: [string, number, number][] = [
      ['ungulate', 0x52763aad, mix32(0x52763aad, 1000)],
      ...['ungulate', 'felid', 'canid', 'ursid', 'lizard', 'bird', 'insectoid', 'primate'].map((k): [string, number, number] => [k, mix32(0x1e9, 0), mix32(1, 7)]),
    ];
    const kept: number[] = [];
    for (const [kind, seed, stream] of lines) {
      const root = genomeOfMorphotype(seed, kind);
      const end = runGenerations(root, { ...ZERO_PRESSURE, size: 1 }, 30, stream).at(-1)!;
      const [a, b] = [grow(root), grow(end)];
      const span = (p: Phenotype) => p.bounds.max[2] - p.bounds.min[2];
      expect(span(b)).toBeGreaterThan(2.5 * span(a)); // the line did grow
      const k = legToTrunk(b) / legToTrunk(a);
      if (Number.isNaN(k)) continue; // (a line that lost its legs: the bird's, here)
      kept.push(k);
    }
    expect(kept.length).toBeGreaterThanOrEqual(8);
    expect(kept[0]).toBeGreaterThan(0.6); // the tube stands on legs
    // (the least is the bear's: it grew ten pairs of legs, and a section with three or more pairs walks on an
    // arthropod's slender rods)
    for (const k of kept) {
      expect(k).toBeGreaterThan(0.3);
      expect(k).toBeLessThan(3); // a giant's legs outgrow its trunk's share, within reason
    }
    const median = [...kept].sort((x, y) => x - y)[Math.floor(kept.length / 2)];
    expect(median).toBeGreaterThan(0.6);
    expect(median).toBeLessThan(1.8);
  }, 60000);
});
