import { describe, it, expect } from 'vitest';
import { genomeOfMorphotype } from '../../src/engine/random';
import { ZERO_PRESSURE } from '../../src/engine/pressures';
import { startNewGame } from '../../src/ui/game';
import { useStore } from '../../src/ui/store';

const fresh = () =>
  startNewGame({ name: 'Directed', founder: genomeOfMorphotype(11, 'canid'), symmetry: 'auto', worldSeed: 99, ecosystem: 'sparse', startIn: 'breed' });

describe("the breeder's directed run", () => {
  it('with nothing to aim for, does nothing: no copies of the creature in the lineage', () => {
    fresh();
    const before = useStore.getState();
    expect(before.pressure).toEqual(ZERO_PRESSURE);
    expect(useStore.getState().runDirected(30)).toBe(0);
    const after = useStore.getState();
    expect(after.nodes).toBe(before.nodes);
    expect(after.currentId).toBe(before.currentId);
  });

  it('adds only the generations that changed the creature, each a step from its parent, at its own generation', () => {
    fresh();
    useStore.getState().setPressure({ size: 1, limbCount: 1 });
    const start = useStore.getState();
    const from = start.nodes[start.currentId];
    const changed = useStore.getState().runDirected(30);
    const s = useStore.getState();
    expect(changed).toBeGreaterThan(0);
    expect(changed).toBeLessThanOrEqual(30);
    expect(Object.keys(s.nodes).length).toBe(Object.keys(start.nodes).length + changed);
    // walk back from the new current creature to where the run began
    let id = s.currentId;
    let steps = 0;
    let gen = Infinity;
    while (id !== from.id) {
      const n = s.nodes[id];
      const parent = s.nodes[n.parentId!];
      expect(n.genome).not.toEqual(parent.genome);
      expect(n.generation).toBeLessThan(gen);
      expect(n.generation).toBeGreaterThan(parent.generation);
      gen = n.generation;
      id = parent.id;
      steps++;
    }
    expect(steps).toBe(changed);
    expect(s.nodes[s.currentId].generation).toBeLessThanOrEqual(from.generation + 30);
  });
});
