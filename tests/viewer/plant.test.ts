import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { grow } from '../../src/engine/grow';
import { genomeOfMorphotype, MORPHOTYPE_IDS } from '../../src/engine/random';
import { createRig, poseRig, rigTemplate } from '../../src/viewer/rig';
import { createPlant, plantFeet, twoBone, type GroundFn } from '../../src/viewer/plant';

/** every body plan that goes on legs */
const LEGGED = MORPHOTYPE_IDS.filter((id) => rigTemplate(grow(genomeOfMorphotype(1, id))).legs.length > 0);

interface Walk {
  /** each foot's mean slide while it is down, against the body's speed */
  slip: number;
  /** the most a foot that is down stands off the ground (or sinks into it), against its leg's length */
  off: number;
  /** the most any part of a leg sinks into the ground at any time, against its leg's length */
  sink: number;
  /** the most a foot moves in one frame, against the body's own move in that frame (a foot in the air goes
   *  some three times the body's speed at the height of its swing) */
  jump: number;
  /** the share of the gait's stance its feet were down for */
  contact: number;
}

/**
 * Walk a body straight ahead over ground of a slope (rise per unit forward), at a speed, for some seconds,
 * placed as the World places it (its lowest point on the ground under it), its feet planted or not.
 */
function walk(id: string, seed: number, o: { speed: number; cruise?: number; slope?: number; seconds?: number; plant?: boolean; turn?: number }): Walk {
  const ph = grow(genomeOfMorphotype(seed, id));
  const r = createRig(ph);
  const fp = createPlant(r);
  const scene = new THREE.Group();
  const body = new THREE.Group();
  scene.add(body);
  body.add(r.root);
  const slope = o.slope ?? 0;
  const heightAt = (_x: number, z: number) => slope * z;
  const ground: GroundFn = (p, up) => {
    p.y = heightAt(p.x, p.z);
    up.set(0, 1, 0);
  };
  const lift = -ph.bounds.min[1];
  const dt = 1 / 60;
  const T = r.template;
  const cruise = o.cruise ?? 3;
  const turn = o.turn ?? 0;
  let x = 0, z = 0, h = 0;
  const prev = T.legs.map(() => new THREE.Vector3(NaN, NaN, NaN));
  const last = T.legs.map(() => new THREE.Vector3(NaN, NaN, NaN));
  const W = new THREE.Vector3();
  let slip = 0, n = 0, off = 0, sink = 0, jump = 0, inStance = 0, onGround = 0;
  const frames = Math.round((o.seconds ?? 4) / dt);
  for (let i = 0; i < frames; i++) {
    h += turn * dt;
    x += Math.sin(h) * o.speed * dt;
    z += Math.cos(h) * o.speed * dt;
    body.position.set(x, heightAt(x, z) + lift, z);
    body.rotation.set(0, h, 0);
    poseRig(r, { dt, speed: o.speed, cruise, sleep: 0, eat: 0, swim: false, turn });
    if (o.plant !== false) plantFeet(r, fp, dt, ground);
    scene.updateMatrixWorld(true);
    // (once the gait has settled into its stride)
    const settled = i > frames / 4;
    T.legs.forEach((leg, li) => {
      const foot = leg.nodes[leg.nodes.length - 1];
      W.setFromMatrixPosition(r.bones[foot].matrixWorld);
      const t = r.legT[li];
      // (contact: the foot pinned to the ground — or, the gait alone, its stance)
      const window = t > 0.06 && t < r.duty - 0.06;
      const down = o.plant === false ? window : fp.feet[li].down;
      if (settled && window) {
        inStance++;
        if (down) onGround++;
      }
      if (settled && down) {
        // well inside its stance: it should not move, and should stand on the ground
        if (Number.isFinite(prev[li].x)) {
          slip += Math.hypot(W.x - prev[li].x, W.z - prev[li].z) / dt;
          n++;
        }
        off = Math.max(off, Math.abs(W.y - heightAt(W.x, W.z) - leg.footUp) / leg.length);
      }
      if (settled) {
        for (const k of leg.nodes) {
          const P = new THREE.Vector3().setFromMatrixPosition(r.bones[k].matrixWorld);
          sink = Math.max(sink, (heightAt(P.x, P.z) - (P.y - ph.nodes[k].radius)) / leg.length);
        }
      }
      prev[li].copy(W);
      if (!down) prev[li].set(NaN, NaN, NaN);
      if (settled && Number.isFinite(last[li].x)) jump = Math.max(jump, W.distanceTo(last[li]) / (o.speed * dt));
      last[li].copy(W);
    });
  }
  return { slip: n ? slip / n / o.speed : 0, off, sink, jump, contact: inStance ? onGround / inStance : 0 };
}

describe('feet that plant', () => {
  it('two links reach their mark, bending the way the pose already bends', () => {
    const [a, b] = twoBone(-1, 0, -1, 0, -1.2, 0.8, 0, 0.4);
    const ey = -Math.cos(a) - Math.cos(a + b), ez = -Math.sin(a) - Math.sin(a + b);
    expect(ey).toBeCloseTo(-1.2, 6);
    expect(ez).toBeCloseTo(0.8, 6);
    expect(b).toBeGreaterThan(0);
    // (asked from the other bend, it keeps that one)
    const [, b2] = twoBone(-1, 0, -1, 0, -1.2, 0.8, 0, -0.4);
    expect(b2).toBeLessThan(0);
  });

  it('a foot that is down stays put: on the level every body plan’s feet hold where they came down', () => {
    for (const id of LEGGED) {
      for (const seed of [1, 2]) {
        const planted = walk(id, seed, { speed: 2 });
        expect(planted.slip, `${id} #${seed} slip`).toBeLessThan(0.03);
        expect(planted.off, `${id} #${seed} off the ground`).toBeLessThan(0.04);
        expect(planted.contact, `${id} #${seed} down for most of its stance`).toBeGreaterThan(0.8);
      }
    }
  }, 120_000);

  it('…at a trot and at a run as well as at a walk, and through a turn', () => {
    for (const id of ['canid', 'felid', 'ungulate', 'rodent', 'bird', 'ratite', 'insectoid', 'crab', 'lizard']) {
      for (const speed of [1.2, 3, 4.5]) {
        const w = walk(id, 1, { speed });
        expect(w.slip, `${id} at ${speed}`).toBeLessThan(0.03);
        // (at a run a foot leaves the ground earlier: still down for most of its stance)
        expect(w.contact, `${id} at ${speed} down`).toBeGreaterThan(speed > 4 ? 0.6 : 0.8);
      }
      expect(walk(id, 1, { speed: 2, turn: 0.6 }).slip, `${id} turning`).toBeLessThan(0.06);
    }
  }, 120_000);

  it('on a hillside the feet stand on the hill, where the gait alone left them in the air or in the ground', () => {
    for (const id of ['canid', 'ungulate', 'ursid', 'bird', 'ratite', 'insectoid', 'arachnid']) {
      const planted = walk(id, 1, { speed: 2, slope: 0.2 });
      const gait = walk(id, 1, { speed: 2, slope: 0.2, plant: false });
      expect(planted.off, `${id} planted`).toBeLessThan(0.05);
      expect(planted.off, `${id} better than the gait alone`).toBeLessThan(gait.off * 0.5);
      expect(planted.sink, `${id} sinks`).toBeLessThan(0.08);
    }
  }, 120_000);

  it('no foot jumps from frame to frame as it is pinned and let go', () => {
    for (const id of LEGGED) {
      // (a foot pinned behind has farther to swing in the same time as the gait's own: a little quicker, never
      // a jump)
      const planted = walk(id, 1, { speed: 2 }).jump, gait = walk(id, 1, { speed: 2, plant: false }).jump;
      expect(planted, id).toBeLessThan(1.7 * gait);
      expect(planted, id).toBeLessThan(6);
    }
  }, 120_000);

  it('standing still, the pose is the gait’s own: nothing is planted', () => {
    const ph = grow(genomeOfMorphotype(1, 'felid'));
    const r = createRig(ph);
    const fp = createPlant(r);
    const body = new THREE.Group();
    body.add(r.root);
    poseRig(r, { dt: 1 / 60, speed: 0, cruise: 3, sleep: 0, eat: 0, swim: false, turn: 0 });
    const before = r.bones.map((b) => b.quaternion.clone());
    plantFeet(r, fp, 1 / 60, (p, up) => (p.setY(0), up.set(0, 1, 0)));
    r.bones.forEach((b, i) => expect(b.quaternion.angleTo(before[i])).toBeLessThan(1e-6));
    expect(r.plantW).toBe(0);
  });
});

describe('a gait by build', () => {
  const gait = (id: string, seed = 1) => rigTemplate(grow(genomeOfMorphotype(seed, id))).gait;
  it('trot, bound, stride, waddle, scuttle and sprawl, by the body', () => {
    for (const id of ['canid', 'felid', 'ungulate', 'ursid']) expect(gait(id), id).toBe('trot');
    for (const id of ['rodent', 'mustelid', 'otter']) expect(gait(id), id).toBe('bound');
    for (const id of ['ratite', 'biped', 'primate']) expect(gait(id), id).toBe('stride');
    for (const id of ['raptor', 'chelonian']) expect(gait(id), id).toBe('waddle');
    for (const id of ['insectoid', 'arachnid', 'crab', 'arthro-alien']) expect(gait(id), id).toBe('scuttle');
    for (const id of ['lizard', 'crocodilian']) expect(gait(id), id).toBe('sprawl');
    for (const id of ['fish', 'serpent']) expect(gait(id), id).toBe('legless');
  });

  it('a bounder at a run strikes with its forelegs together and its hind legs together, half a cycle on', () => {
    const T = rigTemplate(grow(genomeOfMorphotype(1, 'rodent')));
    const leg = (pair: number, side: number) => T.legs.find((l) => l.pair === pair && l.side === side)!;
    const gap = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
    expect(gap(leg(0, 1).gallop, leg(0, -1).gallop)).toBeLessThan(0.06);
    expect(gap(leg(1, 1).gallop, leg(1, -1).gallop)).toBeLessThan(0.06);
    expect(gap(leg(0, 1).gallop, leg(1, 1).gallop)).toBeCloseTo(0.5, 6);
  });

  it('a waddler rocks over each foot as it takes the weight; a strider does not', () => {
    const rockOf = (id: string) => {
      const r = createRig(grow(genomeOfMorphotype(1, id)));
      let most = 0;
      for (let i = 0; i < 90; i++) {
        poseRig(r, { dt: 1 / 60, speed: 1.5, cruise: 3, sleep: 0, eat: 0, swim: false, turn: 0 });
        most = Math.max(most, Math.abs(new THREE.Euler().setFromQuaternion(r.bones[r.template.trunk[0]].quaternion, 'YXZ').z));
      }
      return most;
    };
    expect(rockOf('raptor')).toBeGreaterThan(0.05);
    expect(rockOf('ratite')).toBeLessThan(1e-9);
  });

  it('a scuttler takes quicker, shorter steps than a trotter of its leg', () => {
    const step = (id: string) => {
      const T = rigTemplate(grow(genomeOfMorphotype(1, id)));
      return T.stride / (T.legs.reduce((a, l) => a + l.length, 0) / T.legs.length);
    };
    expect(step('insectoid')).toBeLessThan(step('canid') * 0.7);
  });
});
