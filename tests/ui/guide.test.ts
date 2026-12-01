import { describe, expect, it } from 'vitest';
import {
  advance, beginRun, checkRun, encounterIn, encounterNow, holdsRelease, lineOf, lineSpecies, moveOn, watchHunt,
  GUIDE_GENERATIONS, GUIDE_YEAR, HUNT_PATIENCE, LOOK_SPEED, type GuideRun, type GuideSeen, type Watch,
} from '../../src/ui/guide';
import { checkProfile, emptyProfile, parseProfile, profileFrom, serializeProfile } from '../../src/ui/profile';
import { startNewGame } from '../../src/ui/game';
import { useGuide } from '../../src/ui/guide';
import { createWorld, release, stepWorld, DAY_LENGTH, STEP, type World } from '../../src/sim/world';
import { populateCast } from '../../src/sim/cast';
import { speciesFor } from '../../src/sim/species';
import { killCreature } from '../../src/sim/population';
import { genomeOfMorphotype, randomGenome } from '../../src/engine/random';

const seen = (o: Partial<GuideSeen> = {}): GuideSeen => ({ view: 'breed', generation: 0, line: null, chronicle: null, ...o });

describe('who is offered the guided first game', () => {
  it('a new player: no profile, and nothing played in this browser', () => {
    expect(profileFrom(null, false).guide).toBe('fresh');
    expect(emptyProfile().guide).toBe('fresh');
  });

  it('never a returning one: a game kept in this browser, or a profile kept from before the guide', () => {
    // (a profile is kept only once something is earned, bought or set: a player who has only played has none)
    expect(profileFrom(null, true).guide).toBe('done');
    expect(profileFrom(JSON.stringify({ earned: 4, spent: 1, codex: {}, counted: [], unlocked: [], sandbox: false, results: {} }), false).guide).toBe('done');
    // (…and a profile imported from a file made before it)
    expect(checkProfile({ earned: 2 }).guide).toBe('done');
  });

  it('kept as it was left: finished or left is done for good, in the browser and in an exported profile', () => {
    const done = { ...emptyProfile(), guide: 'done' as const };
    expect(profileFrom(JSON.stringify(done), false).guide).toBe('done');
    expect(parseProfile(serializeProfile(done)).guide).toBe('done');
    // (offered again from the settings: fresh until it is had)
    expect(profileFrom(JSON.stringify({ ...done, guide: 'fresh' }), true).guide).toBe('fresh');
    expect(profileFrom('{not json', false).guide).toBe('fresh');
  });

  it('a guided new game begins a run at the first step; an unguided one leaves none behind', () => {
    const founder = genomeOfMorphotype(7, 'rodent');
    startNewGame({ name: 'First', founder, symmetry: 'auto', worldSeed: 4321, ecosystem: 'standard', startIn: 'breed', guided: true });
    expect(useGuide.getState().run).toEqual({ step: 'breed', gen0: 0, seed: 4321, line: null });
    startNewGame({ name: 'Second', founder, symmetry: 'auto', worldSeed: 99, ecosystem: 'standard', startIn: 'breed' });
    expect(useGuide.getState().run).toBeNull();
  });
});

describe('the guide’s steps', () => {
  it('walk in order, each moved on by what the player does', () => {
    let run = beginRun(77);
    expect(run.step).toBe('breed');
    // three generations bred (and only three)
    for (let g = 0; g < GUIDE_GENERATIONS; g++) {
      expect(advance(run, seen({ generation: g }))).toBe(run);
    }
    run = advance(run, seen({ generation: GUIDE_GENERATIONS }));
    expect(run.step).toBe('world');
    // the World opened
    expect(advance(run, seen({ generation: 3, view: 'studio' }))).toBe(run);
    run = advance(run, seen({ generation: 3, view: 'world' }));
    expect(run.step).toBe('release');
    // the line let in: the guide knows it by its species
    expect(advance(run, seen({ generation: 3, view: 'world' }))).toBe(run);
    run = advance(run, seen({ generation: 3, view: 'world', line: 12 }));
    expect(run).toMatchObject({ step: 'hunter', line: 12 });
    // the hunter is moved past by the card (once one is seen) or the player
    expect(advance(run, seen({ view: 'world', line: 12 }))).toBe(run);
    run = moveOn(run);
    expect(run.step).toBe('pass');
    // a pass stopped short of a year is not the year asked for
    expect(advance(run, seen({ view: 'world', chronicle: GUIDE_YEAR / 3 }))).toBe(run);
    run = advance(run, seen({ view: 'world', chronicle: GUIDE_YEAR }));
    expect(run.step).toBe('chronicle');
    // read, then put away (or moved on from)
    expect(advance(run, seen({ view: 'world', chronicle: GUIDE_YEAR }))).toBe(run);
    expect(moveOn(run).step).toBe('end');
    run = advance(run, seen({ view: 'world', chronicle: null }));
    expect(run.step).toBe('end');
    expect(moveOn(run)).toBe(run);
  });

  it('several steps done at once are all moved past', () => {
    // (bred on to the third generation in the Studio, say, and straight into the valley)
    const run = advance(beginRun(5, 2), seen({ generation: 2 + GUIDE_GENERATIONS, view: 'world' }));
    expect(run.step).toBe('release');
  });

  it('holds the bred creature back from the valley until the player lets it in, in its own game only', () => {
    const run = beginRun(31);
    expect(holdsRelease(run, 31)).toBe(true);
    expect(holdsRelease({ ...run, step: 'release' }, 31)).toBe(true);
    expect(holdsRelease({ ...run, step: 'hunter', line: 3 }, 31)).toBe(false);
    expect(holdsRelease(run, 32)).toBe(false);
    expect(holdsRelease(null, 31)).toBe(false);
  });

  it('a run kept in the browser reads back as it was, and anything else as none', () => {
    const run: GuideRun = { step: 'hunter', gen0: 0, seed: 4000000000, line: 9 };
    expect(checkRun(JSON.parse(JSON.stringify(run)))).toEqual(run);
    expect(checkRun({ ...run, step: 'nap' })).toBeNull();
    expect(checkRun({ ...run, seed: -1 })).toBeNull();
    expect(checkRun({ ...run, line: 'x' })).toEqual({ ...run, line: null });
    expect(checkRun(null)).toBeNull();
  });
});

/** a starter valley with six of `g` let in, and the line they founded */
function valley(seed: number, g = genomeOfMorphotype(seed, 'rodent')): { w: World; root: number } {
  const w = createWorld(seed);
  populateCast(w, 'standard');
  const root = release(w, g, 6)[0].species;
  return { w, root };
}

describe('what the guide looks for in the valley', () => {
  it('the line it let in, by its creature, and every species descended from it', () => {
    const g = genomeOfMorphotype(41, 'ungulate');
    const { w, root } = valley(41, g);
    expect(lineOf(w, g)).toBe(root);
    // (by what it is, not by which object: a world through the worker holds copies)
    expect(lineOf(w, JSON.parse(JSON.stringify(g)))).toBe(root);
    expect(lineOf(w, genomeOfMorphotype(42, 'ungulate'))).toBeNull();
    const child = speciesFor(w, g, root);
    const grandchild = speciesFor(w, g, child.id);
    expect([...lineSpecies(w, root)].sort((a, b) => a - b)).toEqual([root, child.id, grandchild.id]);
  });

  it('a hunt the line is in: a hunter after one of it first, else one of it hunting', () => {
    const { w, root } = valley(43);
    const line = lineSpecies(w, root);
    const ours = w.creatures.filter((c) => c.species === root);
    const others = w.creatures.filter((c) => c.species !== root);
    for (const c of w.creatures) c.action = 'wander';
    expect(encounterIn(w, line)).toBeNull();
    // one of the line hunting another animal
    ours[0].action = 'hunt';
    ours[0].target = others[3].id;
    expect(encounterIn(w, line)).toEqual({ hunter: ours[0].id, prey: others[3].id, ours: 'hunter' });
    // a hunter after one of the line is the meeting the guide wants
    others[5].action = 'hunt';
    others[5].target = ours[2].id;
    const e = encounterIn(w, line)!;
    expect(e).toEqual({ hunter: others[5].id, prey: ours[2].id, ours: 'prey' });
    // it goes on while the hunter hunts; turned on another of the line, it is the same hunt
    expect(encounterNow(w, e, line)).toEqual({ on: e });
    others[5].target = ours[4].id;
    expect(encounterNow(w, e, line)).toEqual({ on: { ...e, prey: ours[4].id } });
    // over: let be, or caught
    others[5].action = 'wander';
    expect(encounterNow(w, e, line)).toEqual({ over: 'escaped' });
    others[5].action = 'hunt';
    others[5].target = ours[2].id;
    killCreature(w, ours[2], true);
    expect(encounterNow(w, e, line)).toEqual({ over: 'caught' });
  });

  it('the hunter step meets a hunter in every starter valley, as the card looks at it, well inside its patience', () => {
    // As the card looks: four times a second, at 16× while looking (4 s of the valley a look) and 1× while
    // watching. A rodent, a grazer, a bird and anything at all, on three valleys each.
    const kinds = [(s: number) => genomeOfMorphotype(s, 'rodent'), (s: number) => genomeOfMorphotype(s, 'ungulate'), (s: number) => genomeOfMorphotype(s, 'bird'), (s: number) => randomGenome(s)];
    const met: { kind: number; how: string; looked: number; watched: number }[] = [];
    kinds.forEach((kind, k) => {
      for (const seed of [3, 4, 5]) {
        const { w, root } = valley(seed * 101 + k, kind(seed * 7 + k));
        let x: Watch | null = null;
        const t0 = w.time;
        let lookedUntil = 0, watchedFrom = 0;
        for (let looks = 0; looks < 4000; looks++) {
          const per = x?.kind === 'watching' ? 1 : LOOK_SPEED;
          for (let i = 0; i < per / 4 / STEP; i++) stepWorld(w);
          const r = watchHunt(x, w, lineSpecies(w, root));
          if (looks === 0) expect(r.speed).toBe(LOOK_SPEED);
          if (r.watch.kind === 'watching' && x?.kind !== 'watching') {
            expect(r.speed).toBe(1);
            lookedUntil = w.time - t0;
            watchedFrom = w.time;
          }
          x = r.watch;
          if (x.kind === 'over' || x.kind === 'gone') break;
        }
        expect(x?.kind).toBe('over');
        if (x?.kind === 'over') met.push({ kind: k, how: x.how, looked: lookedUntil / DAY_LENGTH, watched: w.time - watchedFrom });
      }
    });
    // The rodents, grazers and birds all met one within the patience (after which the card offers to go on
    // without one), most within a day; of anything at all, two of three did (the third, a big omnivore, was let
    // be for eleven days: the patience is for it). Each hunt was watched to its end within a minute.
    const within = (m: (typeof met)[number]) => m.looked < HUNT_PATIENCE / DAY_LENGTH;
    expect(met.filter((m) => m.kind < 3).every(within)).toBe(true);
    expect(met.filter((m) => m.kind === 3 && within(m)).length).toBeGreaterThanOrEqual(2);
    expect(met.filter((m) => m.looked < 1).length).toBeGreaterThanOrEqual(7);
    for (const m of met) {
      expect(m.watched).toBeGreaterThan(0);
      expect(m.watched).toBeLessThan(60);
    }
    // (some caught, some got away)
    expect(new Set(met.map((m) => m.how)).size).toBe(2);
  }, 120_000);
});
