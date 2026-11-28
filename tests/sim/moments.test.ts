import { describe, expect, it } from 'vitest';
import { createWorld, release, stepWorld, DAY_LENGTH, STEP, YEAR_DAYS, type Species, type World } from '../../src/sim/world';
import { momentsSince, replayOf, thinned, MOMENT_FRAMES, REPLAY_MOST, type Mark } from '../../src/sim/moments';
import { discoverDaily } from '../../src/sim/discoveries';
import { chronicle, runFor, snapshotForChronicle } from '../../src/sim/fastForward';
import { killCreature } from '../../src/sim/population';
import { genomeOfMorphotype } from '../../src/engine/random';
import { encodeGenome } from '../../src/engine/share';
import { starterCast } from '../../src/sim/cast';

// (the species tests' way of making a split and a new name happen through the real speciation pass)
const A = genomeOfMorphotype(21, 'canid');
const B = genomeOfMorphotype(22, 'crab');
const dawn = (w: World) => {
  w.time = (Math.floor(w.time / DAY_LENGTH) + 1) * DAY_LENGTH - STEP / 2;
  stepWorld(w);
};
const members = (w: World, sp: Species) => w.creatures.filter((c) => c.alive && c.species === sp.id);
const speciesOf = (w: World, id: number) => w.species.find((s) => s.id === id)!;
function fold(w: World, from: Species, to: Species): void {
  for (const c of members(w, from)) {
    c.species = to.id;
    from.alive--;
    to.alive++;
  }
  from.extinctAt = w.time;
}
function still(w: World): void {
  for (const c of w.creatures) {
    c.energy = c.traits.maxEnergy;
    c.breedCooldown = 1e6;
  }
}
const markOf = (w: World): Mark => snapshotForChronicle(w);

describe('moments, read off the world’s own record', () => {
  it('a split is a moment of the new species, shown from its ancestor’s body to its own', () => {
    const w = createWorld(5);
    const old = release(w, A, 6);
    const derived = release(w, B, 6);
    still(w);
    const sp = speciesOf(w, old[0].species);
    fold(w, speciesOf(w, derived[0].species), sp);
    dawn(w);
    const mark = markOf(w);
    for (let d = 0; d < 6; d++) {
      dawn(w);
      still(w);
    }
    const branch = w.species.find((s) => s.parent === sp.id)!;
    expect(branch).toBeDefined();
    const ms = momentsSince(mark, w);
    expect(ms.map((m) => m.kind)).toEqual(['split']);
    const m = ms[0];
    expect(m.species).toBe(branch.id);
    expect(m.text).toBe(`${branch.name} branched off ${sp.name}`);
    expect(m.t).toBe(branch.firstSeen);
    // (its ancestor's frames first, its own founding body last)
    expect(m.frames.length).toBeGreaterThanOrEqual(2);
    expect(m.frames.length).toBeLessThanOrEqual(MOMENT_FRAMES);
    expect(m.frames[m.frames.length - 1].genome).toBe(branch.founder);
    expect(sp.film.map((f) => f.genome)).toContain(m.frames[0].genome);
    // …and read again from a later mark, it is not raised twice
    expect(momentsSince(markOf(w), w)).toEqual([]);
  });

  it('a line that takes a new name is a moment of the name it took', () => {
    const w = createWorld(6);
    const founder = release(w, A, 1);
    const drifted = release(w, B, 10);
    still(w);
    const sp = speciesOf(w, founder[0].species);
    fold(w, speciesOf(w, drifted[0].species), sp);
    sp.extinctAt = null;
    const mark = markOf(w);
    dawn(w);
    const next = speciesOf(w, sp.evolvedInto!);
    const ms = momentsSince(mark, w);
    expect(ms.map((m) => [m.kind, m.species])).toEqual([['renamed', next.id]]);
    expect(ms[0].text).toBe(`${sp.name} has become ${next.name}`);
    // (the old name has not died out: its line became the new one)
    expect(ms.some((m) => m.kind === 'lost')).toBe(false);
  });

  it('a discovery is a moment of the species that made it, shown by its line’s film', () => {
    const w = createWorld(3);
    const ms0 = release(w, genomeOfMorphotype(3 * 31 + 7, 'rodent'), 8, undefined, 'rodent');
    dawn(w);
    const mark = markOf(w);
    ms0[1].generation = 10;
    w.time += STEP;
    discoverDaily(w);
    const ms = momentsSince(mark, w);
    expect(ms.map((m) => m.kind)).toEqual(['discovery']);
    expect(ms[0].key).toBe(`discovery:gen-10:${w.found!.list[0].t}`);
    expect(ms[0].text).toBe(w.found!.list[0].text);
    expect(ms[0].title).toBe('Ten generations');
    expect(ms[0].species).toBe(ms0[1].species);
    expect(ms[0].frames.length).toBeGreaterThan(0);
  });

  it('the last of a line dying is a moment; a species dying while its branch lives is not', () => {
    const w = createWorld(5);
    const old = release(w, A, 6);
    const derived = release(w, B, 6);
    still(w);
    const sp = speciesOf(w, old[0].species);
    fold(w, speciesOf(w, derived[0].species), sp);
    for (let d = 0; d < 7; d++) {
      dawn(w);
      still(w);
    }
    const branch = w.species.find((s) => s.parent === sp.id)!;
    // the parent dies out: its branch lives on, so its line has not ended
    let mark = markOf(w);
    w.time += STEP;
    for (const c of members(w, sp)) killCreature(w, c, true);
    expect(sp.extinctAt).not.toBeNull();
    expect(momentsSince(mark, w)).toEqual([]);
    // …then the branch: the last of the line
    mark = markOf(w);
    w.time += STEP;
    for (const c of members(w, branch)) killCreature(w, c, true);
    const ms = momentsSince(mark, w);
    expect(ms.map((m) => [m.kind, m.species])).toEqual([['lost', branch.id]]);
    expect(ms[0].text).toBe(`the last ${branch.name} has died, and its line with it`);
    expect(ms[0].frames.length).toBeGreaterThan(0);
  });

  it('a founding stock dying out in an open world is no end of a line: it wanders back in', () => {
    const w = createWorld(5);
    const ms = release(w, A, 4);
    const sp = speciesOf(w, ms[0].species);
    let mark = markOf(w);
    w.time += STEP;
    for (const c of ms) killCreature(w, c, true);
    expect(sp.extinctAt).not.toBeNull();
    expect(momentsSince(mark, w)).toEqual([]);
    // (…closed to them, it is)
    sp.extinctAt = null;
    w.god.immigration = false;
    mark = markOf(w);
    sp.extinctAt = w.time + STEP;
    w.time += STEP;
    expect(momentsSince(mark, w).map((m) => m.kind)).toEqual(['lost']);
  });

  it('a line bred in the breeder and released is no split of the world’s own', () => {
    const w = createWorld(3);
    const [a] = release(w, A, 4);
    const mark = markOf(w);
    release(w, genomeOfMorphotype(8, 'canid'), 3, undefined, undefined, speciesOf(w, a.species));
    expect(w.species.some((s) => s.bred)).toBe(true);
    expect(momentsSince(mark, w)).toEqual([]);
  });
});

describe('moments of a seeded run', () => {
  it('one for every split, new name and discovery the run made, in order, each once', () => {
    const w = createWorld(4);
    starterCast('standard').forEach(([kind, n], i) => release(w, genomeOfMorphotype((4 * 97 + i * 13) >>> 0, kind), n, undefined, kind));
    // (planted, so the run has something to show on any machine — a seed's course differs between Node's
    // versions of Math: a line drifted far from its founder, which takes a new name at the first dawn, its
    // members ten generations on. The rest of the run is its own)
    const [founder] = release(w, A, 1);
    const drifted = release(w, B, 10);
    const sp = speciesOf(w, founder.species);
    fold(w, speciesOf(w, drifted[0].species), sp);
    sp.extinctAt = null;
    for (const c of drifted) c.generation = 10;
    // (a lively run: every birth mutated four times as often, so it splits and changes within weeks)
    w.god.mutation = 4;
    const mark = markOf(w);
    const before = { speciations: w.tally.speciations };
    // marked as the World screen marks it, a few times a day, and read off at each mark
    const live: string[] = [];
    let m = mark;
    for (let k = 0; k < 18 * 4; k++) {
      runFor(w, DAY_LENGTH / 4);
      live.push(...momentsSince(m, w).map((x) => x.key));
      m = markOf(w);
    }
    const all = momentsSince(mark, w);
    const made = w.tally.speciations - before.speciations;
    expect(all.filter((x) => x.kind === 'split' || x.kind === 'renamed')).toHaveLength(made);
    expect(all.filter((x) => x.kind === 'discovery')).toHaveLength(w.found?.list.length ?? 0);
    for (let i = 1; i < all.length; i++) expect(all[i].t).toBeGreaterThanOrEqual(all[i - 1].t);
    // every speciation the journal still holds has its moment
    for (const e of w.events.filter((x) => x.kind === 'speciation')) expect(all.some((x) => x.species === e.species)).toBe(true);
    // the moments as they came are the moments of the whole run: none missed, none twice
    expect(new Set(live).size).toBe(live.length);
    expect(live.sort()).toEqual(all.map((x) => x.key).sort());
    // (something to see: the run did change, and find)
    expect(made).toBeGreaterThan(0);
    expect(w.found?.list.length ?? 0).toBeGreaterThan(0);
  }, 120_000);
});

describe('a pass ends on its moments', () => {
  /** a world whose line split and was renamed many times over a century, and made discoveries on the way */
  function century(): { w: World; before: ReturnType<typeof snapshotForChronicle> } {
    const w = createWorld(7);
    const ms = release(w, A, 8);
    const before = snapshotForChronicle(w);
    let parent = speciesOf(w, ms[0].species);
    for (let k = 1; k <= 20; k++) {
      w.time = before.time + k * 5 * YEAR_DAYS * DAY_LENGTH;
      const s: Species = { ...parent, id: w.nextId++, parent: parent.id, name: `canid ${k}`, firstSeen: w.time, film: [{ t: w.time, gen: k * 3, genome: parent.founder }], extinctAt: null, evolvedInto: null, bred: false };
      w.species.push(s);
      if (k % 3 === 0) {
        parent.evolvedInto = s.id;
        parent.extinctAt = w.time;
      }
      for (const c of members(w, parent).slice(0, 4)) c.species = s.id;
      parent = s;
    }
    w.found = { list: [{ id: 'gen-10', t: before.time + 12 * YEAR_DAYS * DAY_LENGTH, text: 'a canid of the tenth generation', species: parent.id }, { id: 'radiation', t: before.time + 77 * YEAR_DAYS * DAY_LENGTH, text: 'five species', species: parent.id }] };
    return { w, before };
  }

  it('the chronicle holds every moment of the pass, in order', () => {
    const { w, before } = century();
    const ch = chronicle(before, w);
    expect(ch.moments).toEqual(momentsSince(before, w));
    expect(ch.moments.filter((m) => m.kind === 'split')).toHaveLength(14);
    expect(ch.moments.filter((m) => m.kind === 'renamed')).toHaveLength(6);
    expect(ch.moments.filter((m) => m.kind === 'discovery')).toHaveLength(2);
  });

  it('…and replays a few of them: every discovery, the rest spread over the century, ending on its last', () => {
    const { w, before } = century();
    const ch = chronicle(before, w);
    const r = replayOf(ch.moments);
    expect(r).toHaveLength(REPLAY_MOST);
    expect(r.filter((m) => m.kind === 'discovery')).toHaveLength(2);
    expect(r[r.length - 1]).toBe(ch.moments[ch.moments.length - 1]);
    for (let i = 1; i < r.length; i++) expect(r[i].t).toBeGreaterThanOrEqual(r[i - 1].t);
    // (a short pass replays all it has)
    expect(replayOf(ch.moments.slice(0, 3))).toEqual(ch.moments.slice(0, 3));
  });

  it('thinning keeps the first and the last, evenly between', () => {
    expect(thinned([1, 2, 3, 4, 5, 6, 7, 8, 9], 3)).toEqual([1, 5, 9]);
    expect(thinned([1, 2], 5)).toEqual([1, 2]);
    expect(thinned([1, 2, 3], 1)).toEqual([3]);
  });

  it('reading moments takes nothing from the world', () => {
    const { w, before } = century();
    const was = encodeGenome(w.species[0].founder) + JSON.stringify(w.species.map((s) => [s.id, s.extinctAt, s.film.length]));
    const rng = w.rng.state.a;
    momentsSince(before, w);
    expect(w.rng.state.a).toBe(rng);
    expect(encodeGenome(w.species[0].founder) + JSON.stringify(w.species.map((s) => [s.id, s.extinctAt, s.film.length]))).toBe(was);
  });
});
