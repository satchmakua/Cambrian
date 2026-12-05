/**
 * A turntable's framing (viewer/turntable.ts): where the bodies of one line stand, where the one camera stands
 * that shows any of them, and where their floor is drawn on a picture of it.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Framing } from '../../src/viewer/framing';
import { STAGE_FOV, STAGE_VIEW, floorOf, stageOf } from '../../src/viewer/turntable';

/** a body's framing: its middle, and how wide, tall and long it is */
const framing = (center: [number, number, number], ext: [number, number, number]): Framing => ({
  center,
  ext,
  size: Math.max(ext[0], ext[1], ext[2], 0.6),
  groundY: -ext[1] / 2,
  face: null,
  radial: false,
});

describe('the stage set for a line’s bodies', () => {
  it('one body stands at its own size, its middle over the floor’s and its feet on it', () => {
    const body = framing([0.2, 1.5, -0.4], [1, 2, 3]);
    const stage = stageOf([body]);
    expect(stage.bodies).toHaveLength(1);
    expect(stage.bodies[0].scale).toBe(1);
    // its middle is moved onto the floor’s, and its lowest point (1.5 - 2/2 = 0.5 up) down onto the floor
    expect(stage.bodies[0].offset).toEqual([-0.2, -0.5, 0.4]);
    // it stands as wide as the longer of its width and its length
    expect(stage.bodies[0].span).toBe(3);
    // the camera looks at the middle of its height, from further off than the body is long
    expect(stage.lookY).toBe(1);
    expect(stage.distance).toBeGreaterThan(3);
  });

  it('the camera is set by the largest body, so a line that grew is seen to grow', () => {
    const small = framing([0, 0.5, 0], [0.6, 1, 1.2]);
    const large = framing([0, 1, 0], [1, 2, 2.4]);
    const alone = stageOf([large]);
    const both = stageOf([small, large]);
    expect(both.distance).toBe(alone.distance);
    expect(both.lookY).toBe(alone.lookY);
    // both are drawn at their own size: half as large stays half as large
    expect(both.bodies.map((b) => b.scale)).toEqual([1, 1]);
    expect(both.bodies[0].span).toBe(1.2);
    expect(both.bodies[1].span).toBe(2.4);
    // the order they are given in is the order they come back in
    expect(stageOf([large, small]).bodies.map((b) => b.span)).toEqual([2.4, 1.2]);
  });

  it('the camera stands off in proportion to the largest body', () => {
    const one = stageOf([framing([0, 1, 0], [1, 2, 3])]);
    const two = stageOf([framing([0, 2, 0], [2, 4, 6])]);
    expect(two.distance).toBeCloseTo(one.distance * 2, 9);
    expect(two.lookY).toBeCloseTo(one.lookY * 2, 9);
  });

  it('a body far smaller than the largest is drawn up, to be seen at all; one a little smaller is not', () => {
    const large = framing([0, 5, 0], [4, 10, 6]);
    const tiny = framing([0, 0.5, 0], [0.4, 1, 0.6]);
    const lesser = framing([0, 3, 0], [2.4, 6, 3.6]);
    const stage = stageOf([tiny, lesser, large]);
    const [t, l, g] = stage.bodies;
    expect(g.scale).toBe(1);
    expect(l.scale).toBe(1);
    expect(t.scale).toBeGreaterThan(1);
    // drawn up, it is still the smallest on the stage, and its footprint grows with it
    expect(tiny.size * t.scale).toBeLessThan(lesser.size);
    expect(tiny.size * t.scale).toBeGreaterThan(large.size * 0.3);
    expect(t.span).toBeCloseTo(0.6 * t.scale, 9);
    // the camera is still set by the largest
    expect(stage.distance).toBe(stageOf([large]).distance);
    expect(stage.lookY).toBe(5);
  });

  it('a stage with no bodies still has a camera', () => {
    expect(stageOf([])).toEqual({ distance: 1, lookY: 0, bodies: [] });
  });
});

describe('where the stage’s floor is drawn', () => {
  it('the line of sight is one unit long', () => {
    expect(Math.hypot(...STAGE_VIEW)).toBeCloseTo(1, 12);
  });

  it('agrees with a camera set up as the stage’s is', () => {
    for (const [w, h] of [[960, 720], [480, 360], [800, 800]] as const) {
      for (const set of [{ distance: 6, lookY: 1 }, { distance: 2.2, lookY: 0.3 }, { distance: 30, lookY: 9 }]) {
        const cam = new THREE.PerspectiveCamera(STAGE_FOV, w / h, 0.01, 1000);
        cam.position.set(STAGE_VIEW[0] * set.distance, set.lookY + STAGE_VIEW[1] * set.distance, STAGE_VIEW[2] * set.distance);
        cam.lookAt(0, set.lookY, 0);
        cam.updateMatrixWorld(true);
        const px = (v: THREE.Vector3): [number, number] => {
          const n = v.clone().project(cam);
          return [((n.x + 1) / 2) * w, ((1 - n.y) / 2) * h];
        };
        const floor = floorOf(set, w, h);
        const mid = px(new THREE.Vector3(0, 0, 0));
        expect(floor.x).toBeCloseTo(mid[0], 6);
        expect(floor.y).toBeCloseTo(mid[1], 6);
        // a unit across the view, at the floor’s middle, is `unit` pixels on the picture
        const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
        const side = px(right);
        expect(Math.hypot(side[0] - mid[0], side[1] - mid[1])).toBeCloseTo(floor.unit, 6);
      }
    }
  });

  it('the floor’s middle is under the picture’s, and a circle on it is seen flattened', () => {
    const floor = floorOf({ distance: 6, lookY: 1 }, 960, 720);
    expect(floor.x).toBe(480);
    expect(floor.y).toBeGreaterThan(360);
    expect(floor.y).toBeLessThan(720);
    expect(floor.squash).toBeGreaterThan(0);
    expect(floor.squash).toBeLessThan(1);
    // a line of bodies that lie flat puts the floor at the picture’s middle
    expect(floorOf({ distance: 6, lookY: 0 }, 960, 720).y).toBe(360);
  });

  it('the largest body stands inside the picture, turned any way', () => {
    // (a body as long as it is tall, and one twice as long: its length swung round to lie across the view)
    for (const ext of [[1, 3, 3], [1, 1.5, 3], [3, 1, 1]] as [number, number, number][]) {
      const stage = stageOf([framing([0, ext[1] / 2, 0], ext)]);
      const floor = floorOf(stage, 960, 720);
      // half its span, in pixels at the floor, is well inside half the picture’s width
      expect((stage.bodies[0].span / 2) * floor.unit).toBeLessThan(480 * 0.75);
      // and its height, seen at the floor’s scale, is inside the picture’s
      expect(ext[1] * floor.unit).toBeLessThan(720 * 0.95);
    }
  });
});
