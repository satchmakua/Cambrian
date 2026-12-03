/**
 * The score (score.ts): the realm a place belongs to, the mood it calls for by the night, the season and the
 * weather, and a phrase's notes from a seed.
 */
import { describe, expect, it } from 'vitest';
import { CEILING, FLOOR, GAP, hzOf, keyOf, ladderOf, moodOf, MOST_NOTES, NIGHT_DROP, onScale, ORBIT_FROM, phraseOf, REALM_OF, REALM_SCORE, realmOf, REALMS, type Mood, type Phrase, type Realm } from '../../src/world/score';
import { BIOMES, sharesOf, type Heard } from '../../src/world/soundscape';
import { mulberry32 } from '../../src/engine/rng';
import type { Biome } from '../../src/sim/terrain';

/** the middle of summer, by day, mild and dry, down on the ground, in a place with the valley's year */
const FAIR: Omit<Heard, 'ground'> = { night: false, cold: 0, rain: 0, near: 1, orbit: 0, year: 0.375, swing: 1, waves: 1 };
const on = (b: Biome, more: Partial<Heard> = {}): Heard => ({ ground: sharesOf(b), ...FAIR, ...more });
/** a ground of each realm but orbit's */
const GROUND: Record<Exclude<Realm, 'orbit'>, Biome> = { grass: 'meadow', woods: 'wood', jungle: 'jungle', marsh: 'marsh', dry: 'desert', cold: 'ice', heights: 'rock', sea: 'deep' };
const LANDS = Object.keys(GROUND) as Exclude<Realm, 'orbit'>[];
/** every realm's mood at a time of year, by day or night */
const moods = (more: Partial<Heard> = {}, seed = 3): Mood[] => [...LANDS.map((r) => moodOf(on(GROUND[r], more), seed)), moodOf(on('meadow', { ...more, orbit: 1 }), seed)];
const SEED = 20261202;
const phrases = (m: Mood, n: number, seed = SEED): Phrase[] => Array.from({ length: n }, (_, i) => phraseOf(m, seed, i));

describe('the realm a place belongs to', () => {
  it('is the one most of its ground is: every ground has one, and orbit’s is its own', () => {
    for (const b of BIOMES) expect(realmOf(sharesOf(b))).toBe(REALM_OF[b]);
    expect(new Set(BIOMES.map((b) => REALM_OF[b]))).toEqual(new Set(LANDS));
    // a wood by a lake is still the woods; a lake with a wood on its shore the sea
    const g = sharesOf();
    g.wood = 0.4;
    g.taiga = 0.15;
    g.shallow = 0.25;
    g.deep = 0.2;
    expect(realmOf(g)).toBe('woods');
    g.deep = 0.35;
    g.taiga = 0;
    expect(realmOf(g)).toBe('sea');
  });

  it('is orbit’s once the camera has drawn back into space, whatever lies below; a region’s height is still the place', () => {
    expect(realmOf(sharesOf('jungle'), 1)).toBe('orbit');
    expect(realmOf(sharesOf('jungle'), ORBIT_FROM + 0.01)).toBe('orbit');
    expect(realmOf(sharesOf('jungle'), 0.17)).toBe('jungle');
    // (how near the ground the camera is does not choose the music: only how far out in space)
    expect(moodOf(on('jungle', { near: 0, orbit: 0.17 }), 3).realm).toBe('jungle');
    expect(moodOf(on('jungle', { near: 0, orbit: 1 }), 3).realm).toBe('orbit');
  });
});

describe('the mood a place calls for', () => {
  it('a world has a key of its own, between C3 and F♯3, the same every time', () => {
    const keys = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      const k = keyOf(seed);
      expect(k).toBe(keyOf(seed));
      expect(k).toBeGreaterThanOrEqual(48);
      expect(k).toBeLessThanOrEqual(54);
      keys.add(k);
    }
    expect(keys.size).toBe(7);
  });

  it('by day in fair weather it is the realm’s own: its scale on its root, its pace, its notes', () => {
    for (const r of REALMS) {
      const m = r === 'orbit' ? moodOf(on('meadow', { orbit: 1 }), 3) : moodOf(on(GROUND[r]), 3);
      const R = REALM_SCORE[r];
      expect(m.realm).toBe(r);
      expect(m.root).toBe(keyOf(3) + R.root);
      expect(m.scale).toBe(R.scale);
      expect(m.notes).toEqual([R.notes[0], R.notes[1]]);
      expect(m.rest).toBeCloseTo(R.rest, 9);
      expect(m.level).toBe(1);
      // (summer is a little slower, and a drone a little likelier)
      expect(m.beat).toBeCloseTo(1.1 * R.beat, 9);
      expect(m.lean).toBeCloseTo(0, 9);
    }
  });

  it('every scale rises from its root within an octave, and none is a plain major or a major pentatonic', () => {
    const cheerful = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 4, 7, 9]];
    for (const r of REALMS) {
      const s = REALM_SCORE[r].scale;
      expect(s[0]).toBe(0);
      for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]);
      expect(s[s.length - 1]).toBeLessThan(12);
      expect(s.length).toBeGreaterThanOrEqual(3);
      for (const c of cheerful) expect(s).not.toEqual(c);
      // (no realm has the major third over its root with the fifth: nothing is in a major key)
      expect(s.includes(4) && s.includes(7)).toBe(false);
    }
  });

  it('night lowers it a fourth, thins it, slows it, darkens it and leaves more of it uneasy', () => {
    const day = moods(), night = moods({ night: true });
    day.forEach((d, i) => {
      const n = night[i];
      expect(n.root).toBe(d.root - NIGHT_DROP);
      expect(n.notes[1]).toBeLessThanOrEqual(Math.max(1, d.notes[1] - 1));
      expect(n.notes[0]).toBeLessThanOrEqual(d.notes[0]);
      expect(n.beat).toBeGreaterThan(d.beat);
      expect(n.rest).toBeGreaterThan(d.rest);
      expect(n.bright).toBeLessThan(d.bright);
      expect(n.unease).toBeGreaterThan(d.unease);
      expect(n.drone).toBeGreaterThanOrEqual(d.drone);
      expect(n.level).toBeLessThan(d.level);
      expect(n.lean).toBeLessThan(d.lean);
    });
  });

  it('spring adds a note and leans upward, autumn leans downward, winter thins and slows it; none of it where there is no year', () => {
    const summer = moods(), spring = moods({ year: 0.125 }), autumn = moods({ year: 0.625 }), winter = moods({ year: 0.875 });
    summer.forEach((s, i) => {
      expect(spring[i].notes[1]).toBe(Math.min(MOST_NOTES, s.notes[1] + 1));
      expect(spring[i].lean).toBeCloseTo(1, 9);
      expect(spring[i].rest).toBeLessThan(s.rest);
      expect(autumn[i].lean).toBeCloseTo(-1, 9);
      expect(autumn[i].unease).toBeGreaterThan(s.unease);
      expect(winter[i].notes[1]).toBeLessThanOrEqual(Math.max(1, s.notes[1] - 1));
      expect(winter[i].rest).toBeGreaterThan(s.rest);
      expect(winter[i].struck).toBeGreaterThanOrEqual(s.struck);
    });
    // at a planet's equator the year does not turn the music
    const still = moods({ year: 0.125, swing: 0 }), also = moods({ year: 0.875, swing: 0 });
    still.forEach((m, i) => expect(m).toEqual(also[i]));
  });

  it('cold and rain thin it, and rain quiets it', () => {
    const fair = moods(), cold = moods({ cold: 1 }), rain = moods({ rain: 1 });
    fair.forEach((f, i) => {
      expect(cold[i].notes[1]).toBeLessThanOrEqual(f.notes[1]);
      expect(cold[i].rest).toBeGreaterThan(f.rest);
      expect(cold[i].struck).toBeGreaterThanOrEqual(f.struck);
      expect(rain[i].notes[1]).toBeLessThanOrEqual(Math.max(1, f.notes[1] - 1));
      expect(rain[i].rest).toBeGreaterThan(1.5 * f.rest);
      expect(rain[i].level).toBeLessThan(f.level);
    });
  });

  it('the busy realms are the living ones: jungle has the most notes, the cold, the dry and orbit the fewest and the longest silences', () => {
    const [grass, woods, jungle, , dry, cold, heights, , orbit] = moods();
    expect(jungle.notes[1]).toBeGreaterThan(grass.notes[1]);
    expect(jungle.beat).toBeLessThan(woods.beat);
    for (const sparse of [dry, cold, heights, orbit]) {
      expect(sparse.notes[1]).toBeLessThanOrEqual(3);
      expect(sparse.rest).toBeGreaterThan(1.3 * grass.rest);
      expect(sparse.beat).toBeGreaterThan(1.4 * grass.beat);
    }
    // the cold is the glassiest and the highest; marsh the darkest
    expect(cold.struck).toBeGreaterThan(0.8);
    expect(ladderOf(cold)[0]).toBeGreaterThan(ladderOf(grass)[0] + 7);
    expect(Math.min(...moods().map((m) => m.bright))).toBe(moods()[3].bright);
  });

  it('whatever is heard, a mood stays within its bounds', () => {
    const rng = mulberry32(77);
    for (let i = 0; i < 3000; i++) {
      const b = BIOMES[Math.floor(rng() * BIOMES.length)];
      const m = moodOf(on(b, { night: rng() < 0.5, cold: rng() * 1.6 - 0.1, rain: rng() * 1.2 - 0.1, near: rng(), orbit: rng(), year: rng(), swing: rng() * 1.2 - 0.1 }), Math.floor(rng() * 1e9));
      expect(m.notes[0]).toBeGreaterThanOrEqual(1);
      expect(m.notes[1]).toBeGreaterThanOrEqual(m.notes[0]);
      expect(m.notes[1]).toBeLessThanOrEqual(MOST_NOTES);
      for (const x of [m.struck, m.drone, m.unease, m.bright, m.level]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(m.lean)).toBeLessThanOrEqual(1);
      expect(m.beat).toBeGreaterThanOrEqual(2.8);
      expect(m.rest).toBeGreaterThanOrEqual(0.8 * 11);
      expect(m.level).toBeGreaterThan(0.4);
    }
  });
});

describe('a phrase', () => {
  it('is the same notes for the same seed and number, and others for another', () => {
    const m = moodOf(on('wood'), 3);
    expect(phraseOf(m, 3, 12)).toEqual(phraseOf(m, 3, 12));
    const distinct = new Set(phrases(m, 40, 3).map((p) => JSON.stringify(p)));
    expect(distinct.size).toBe(40);
    expect(JSON.stringify(phraseOf(m, 4, 12))).not.toBe(JSON.stringify(phraseOf(m, 3, 12)));
  });

  it('a pitch is a frequency in equal temperament, and a mood’s ladder is its scale over two octaves', () => {
    expect(hzOf(69)).toBeCloseTo(440, 9);
    expect(hzOf(57)).toBeCloseTo(220, 9);
    expect(hzOf(60)).toBeCloseTo(261.6256, 3);
    const m = moodOf(on('meadow'), 3);
    const ladder = ladderOf(m);
    expect(ladder[0]).toBe(m.root + 12);
    expect(ladder.length).toBe(2 * m.scale.length + 1);
    expect(ladder[ladder.length - 1]).toBe(m.root + 36);
    for (let i = 1; i < ladder.length; i++) expect(ladder[i]).toBeGreaterThan(ladder[i - 1]);
    for (const p of ladder) expect(onScale(m, p)).toBe(true);
    expect(onScale(m, m.root + 1)).toBe(false);
    // the cold's stops at the ceiling
    for (let seed = 0; seed < 20; seed++) for (const p of ladderOf(moodOf(on('ice'), seed))) expect(p).toBeLessThanOrEqual(CEILING);
  });

  it('keeps to its mood: its notes on the scale, as many as the mood allows, within the range a speaker sounds', () => {
    for (const more of [{}, { night: true }, { year: 0.125 }, { year: 0.875, cold: 1 }, { rain: 1, night: true }]) {
      for (const m of moods(more, 11)) {
        for (const p of phrases(m, 150)) {
          expect(p.notes.length).toBeGreaterThanOrEqual(m.notes[0]);
          expect(p.notes.length).toBeLessThanOrEqual(m.notes[1]);
          p.notes.forEach((note, i) => {
            const last = i === p.notes.length - 1;
            // (only a phrase's last note may be off the scale, and then by a semitone: a neighbour is on it)
            if (!(last && p.stray)) expect(onScale(m, note.pitch)).toBe(true);
            else {
              expect(onScale(m, note.pitch)).toBe(false);
              expect(onScale(m, note.pitch - 1) || onScale(m, note.pitch + 1)).toBe(true);
            }
            // from C3 (a semitone under it, strayed) to C7
            expect(note.pitch).toBeGreaterThanOrEqual(48);
            expect(note.pitch).toBeLessThanOrEqual(CEILING);
            expect(note.level).toBeGreaterThanOrEqual(0.35);
            expect(note.level).toBeLessThanOrEqual(1);
            expect(note.length).toBeGreaterThanOrEqual(1.3 * m.beat - 1e-9);
            expect(note.at + note.length).toBeLessThanOrEqual(p.length + 1e-9);
          });
          if (p.drone) {
            expect(p.drone.pitch).toBeGreaterThanOrEqual(FLOOR);
            expect(p.drone.pitch).toBeLessThan(FLOOR + 12 + 7);
            expect((((p.drone.pitch - m.root) % 12) + 12) % 12).toBe(0);
            expect(p.drone.length).toBeCloseTo(p.length, 9);
          }
          expect(p.rest).toBeGreaterThanOrEqual(0.7 * m.rest - 1e-9);
          expect(p.rest).toBeLessThanOrEqual(1.5 * m.rest + 1e-9);
        }
      }
    }
  });

  it('is sparse and has no pulse: no note within two seconds of the last, no two gaps alike, few notes a minute', () => {
    for (const more of [{}, { night: true }, { year: 0.125 }, { year: 0.625, rain: 0.5 }]) {
      for (const m of moods(more, 5)) {
        let notes = 0, seconds = 0;
        for (const p of phrases(m, 200)) {
          const gaps: number[] = [];
          for (let i = 1; i < p.notes.length; i++) {
            const gap = p.notes[i].at - p.notes[i - 1].at;
            expect(gap).toBeGreaterThanOrEqual(GAP[0] * m.beat - 1e-9);
            expect(gap).toBeLessThanOrEqual(GAP[1] * m.beat + 1e-9);
            expect(gap).toBeGreaterThan(2);
            gaps.push(gap);
          }
          expect(new Set(gaps.map((x) => x.toFixed(3))).size).toBe(gaps.length);
          // (a step, never the same note twice running)
          for (let i = 1; i < p.notes.length; i++) expect(p.notes[i].pitch).not.toBe(p.notes[i - 1].pitch);
          notes += p.notes.length;
          seconds += p.length + p.rest;
        }
        // the busiest (a jungle in spring) under fifteen notes a minute; the bare realms under five
        const aMinute = (60 * notes) / seconds;
        expect(aMinute).toBeLessThan(15);
        if (['dry', 'cold', 'heights', 'orbit'].includes(m.realm)) expect(aMinute).toBeLessThan(5);
      }
    }
  });

  it('moves by step: most moves a degree or two of its scale, none a leap of more than three', () => {
    for (const m of moods({}, 9)) {
      const ladder = ladderOf(m);
      let moves = 0, small = 0;
      for (const p of phrases(m, 300)) {
        const d = p.notes.map((note, i) => (p.stray && i === p.notes.length - 1 ? -1 : ladder.indexOf(note.pitch)));
        for (let i = 1; i < d.length; i++) {
          if (d[i] < 0 || d[i - 1] < 0) continue;
          const step = Math.abs(d[i] - d[i - 1]);
          expect(step).toBeGreaterThanOrEqual(1);
          expect(step).toBeLessThanOrEqual(3);
          moves++;
          if (step <= 2) small++;
        }
      }
      if (moves > 50) expect(small / moves).toBeGreaterThan(0.85);
    }
  });

  it('leans the way its mood does: upward in spring, downward in autumn', () => {
    const rise = (m: Mood): number => {
      let up = 0, down = 0;
      for (const p of phrases(m, 600)) {
        for (let i = 1; i < p.notes.length - (p.stray ? 1 : 0); i++) {
          if (p.notes[i].pitch > p.notes[i - 1].pitch) up++;
          else down++;
        }
      }
      return up / (up + down);
    };
    const spring = rise(moodOf(on('wood', { year: 0.125 }), 3)), summer = rise(moodOf(on('wood'), 3)), autumn = rise(moodOf(on('wood', { year: 0.625 }), 3));
    expect(spring).toBeGreaterThan(0.6);
    expect(autumn).toBeLessThan(0.4);
    expect(Math.abs(summer - 0.5)).toBeLessThan(0.08);
  });

  it('ends off its scale, and lies over a drone, about as often as its mood says', () => {
    for (const m of [moodOf(on('marsh', { night: true }), 3), moodOf(on('meadow'), 3), moodOf(on('ice', { cold: 1 }), 3), moodOf(on('deep'), 3)]) {
      const all = phrases(m, 3000);
      const stray = all.filter((p) => p.stray).length / all.length;
      const drone = all.filter((p) => p.drone).length / all.length;
      expect(Math.abs(stray - m.unease)).toBeLessThan(0.04);
      expect(Math.abs(drone - m.drone)).toBeLessThan(0.04);
    }
    // from orbit there is always the drone
    expect(phrases(moodOf(on('meadow', { orbit: 1 }), 3), 200).every((p) => p.drone !== null)).toBe(true);
  });
});
