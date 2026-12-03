/**
 * Which of a planet's plants are sent to be drawn (world/planet/plantsSeen.ts): those the planet's curve
 * doesn't hide from the camera, near ones apart from far ones, and only they copied to a mesh's buffers.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PICK_MARGIN, PLANT_NEAR, pickPlants, picked, sendPicked } from '../../src/world/planet/plantsSeen';

const R = 300;
/** a plant standing on the ground at a turn `a` (radians) round the planet from the north pole */
const on = (a: number, rise = 1): [number, number, number] => [Math.sin(a) * (R + rise), Math.cos(a) * (R + rise), 0];
const spots = (...ps: [number, number, number][]): Float32Array => Float32Array.from(ps.flat());
const list = (idx: Uint32Array, n: number): number[] => Array.from(idx.subarray(0, n));

describe('the pick', () => {
  // the camera 10 bu over the north pole: its horizon lies about 0.26 rad round
  const cam: [number, number, number] = [0, R + 10, 0];

  it('keeps the near plants and the far ones in view, and leaves out those round the curve', () => {
    const at = spots(on(0.05), on(1), on(Math.PI));
    const p = picked(3);
    pickPlants(cam, at, R, PLANT_NEAR, null, p);
    // (0.05 rad is 15 bu off: near; 1 rad is well past the horizon, and the far side is far past it)
    expect(list(p.near, p.nNear)).toEqual([0]);
    expect(list(p.far, p.nFar)).toEqual([]);
  });

  it('splits by distance: past PLANT_NEAR a plant is far', () => {
    const high: [number, number, number] = [0, R + 200, 0];
    const at = spots(on(0.0), on(0.5));
    const p = picked(2);
    pickPlants(high, at, R, PLANT_NEAR, null, p);
    expect(list(p.near, p.nNear)).toEqual([]);
    expect(list(p.far, p.nFar)).toEqual([0, 1]);
  });

  it('is generous at the horizon: a plant just past it is still sent', () => {
    // (the turn round at which a plant 1 bu up drops behind a sphere of radius r, seen from 10 bu up)
    const behind = (r: number) => Math.acos(r / (R + 10)) + Math.acos(r / (R + 1));
    const p = picked(1);
    pickPlants(cam, spots(on(behind(R) + 0.05)), R, PLANT_NEAR, null, p);
    expect(p.nNear + p.nFar).toBe(1);
    // (but not one the margin's sphere hides)
    pickPlants(cam, spots(on(behind(R * (1 - PICK_MARGIN)) + 0.05)), R, PLANT_NEAR, null, p);
    expect(p.nNear + p.nFar).toBe(0);
  });

  it('leaves out the plants it is told to skip', () => {
    const at = spots(on(0.01), on(0.02), on(0.03));
    const p = picked(3);
    pickPlants(cam, at, R, PLANT_NEAR, Uint8Array.from([0, 1, 0]), p);
    expect(list(p.near, p.nNear)).toEqual([0, 2]);
  });

  it('says whether the pick changed', () => {
    const at = spots(on(0.01), on(1.2));
    const p = picked(2);
    expect(pickPlants(cam, at, R, PLANT_NEAR, null, p)).toBe(true);
    expect(pickPlants(cam, at, R, PLANT_NEAR, null, p)).toBe(false);
    // (the camera flown over the second plant: now the first is round the curve)
    expect(pickPlants([Math.sin(1.2) * (R + 10), Math.cos(1.2) * (R + 10), 0], at, R, PLANT_NEAR, null, p)).toBe(true);
    expect(list(p.near, p.nNear)).toEqual([1]);
  });
});

describe('sending the pick', () => {
  it('copies only the picked matrices and colours, in order, and counts them', () => {
    const n = 4;
    const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), n);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    const matrices = new Float32Array(n * 16).map((_, i) => Math.floor(i / 16) + 1);
    const colours = new Float32Array(n * 3).map((_, i) => (Math.floor(i / 3) + 1) / 10);
    sendPicked(mesh, matrices, colours, [
      [Uint32Array.from([3]), 1],
      [Uint32Array.from([1, 0]), 1],
    ]);
    expect(mesh.count).toBe(2);
    const m = mesh.instanceMatrix.array as Float32Array;
    expect(m[0]).toBe(4);
    expect(m[16]).toBe(2);
    const c = mesh.instanceColor.array as Float32Array;
    expect(c[0]).toBeCloseTo(0.4, 6);
    expect(c[3]).toBeCloseTo(0.2, 6);
    expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 32 }]);
  });
});
