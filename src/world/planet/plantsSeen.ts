/**
 * Which of a planet's plants are worth drawing from where the camera is.
 *
 * Every tree and bush on a planet lives in a handful of instanced meshes, each holding the whole globe's.
 * Sent whole, they cost a small graphics card seven million vertices a frame, most of them round the
 * planet's curve where nothing of them shows. A few times a second, and whenever the camera has moved a
 * good way, the plants the curve doesn't hide are picked out and only they are sent: the near ones in their
 * full shape, the far ones (a few pixels across) in a coarse one.
 *
 * The pick is a little generous at the horizon, since it is made only now and then; the air's shader makes
 * the exact cut each frame (viewer/airShader.ts `airHidden`).
 */
import type * as THREE from 'three';

/** within this many bu of the camera a plant is drawn in its full shape; past it, in a coarse one */
export const PLANT_NEAR = 100;
/** how far under the sea's round a sightline must dip before the pick leaves a plant out (a share of R) */
export const PICK_MARGIN = 0.04;
/** how often the pick is made while the camera stays put (s) */
export const PICK_EVERY = 0.15;
/** how far the camera may move between picks (bu) */
export const PICK_MOVE = 3;

/** The plants picked to draw: indices into the full list, the near and the far, and how many of each. */
export interface Picked {
  /** the near plants' indices (the first `nNear` count) */
  near: Uint32Array;
  /** the far plants' indices (the first `nFar` count) */
  far: Uint32Array;
  /** how many near */
  nNear: number;
  /** how many far */
  nFar: number;
}

/**
 * Room for a pick among `n` plants.
 *
 * @param n - How many plants there are.
 * @returns An empty pick.
 */
export function picked(n: number): Picked {
  return { near: new Uint32Array(n), far: new Uint32Array(n), nNear: 0, nFar: 0 };
}

/**
 * Pick the plants the planet's curve doesn't hide from the camera: those whose sightline from the camera
 * stays above a sphere `PICK_MARGIN` under the sea's round, split by distance into near and far.
 *
 * @param cam - The camera's position (x, y, z).
 * @param at - Each plant's middle (x, y, z per plant).
 * @param R - The planet's radius (its sea's round).
 * @param near - Within this distance a plant is near.
 * @param skip - Plants never to draw (1), or null.
 * @param out - The pick, filled in.
 * @returns Whether the pick differs from what `out` held before.
 */
export function pickPlants(cam: readonly [number, number, number], at: Float32Array, R: number, near: number, skip: Uint8Array | null, out: Picked): boolean {
  const [ax, ay, az] = cam;
  const r = R * (1 - PICK_MARGIN);
  const r2 = r * r, n2 = near * near;
  const n = Math.floor(at.length / 3);
  let nn = 0, nf = 0, changed = false;
  for (let k = 0; k < n; k++) {
    if (skip && skip[k]) continue;
    const dx = at[k * 3] - ax, dy = at[k * 3 + 1] - ay, dz = at[k * 3 + 2] - az;
    const dd = dx * dx + dy * dy + dz * dz;
    // the point of the sightline nearest the planet's middle: under the sphere, the curve hides the plant
    const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy + az * dz) / (dd || 1)));
    const qx = ax + dx * t, qy = ay + dy * t, qz = az + dz * t;
    if (qx * qx + qy * qy + qz * qz < r2) continue;
    if (dd < n2) {
      if (out.near[nn] !== k) changed = true;
      out.near[nn++] = k;
    } else {
      if (out.far[nf] !== k) changed = true;
      out.far[nf++] = k;
    }
  }
  if (nn !== out.nNear || nf !== out.nFar) changed = true;
  out.nNear = nn;
  out.nFar = nf;
  return changed;
}

/**
 * Send a mesh only the picked instances: their matrices (and colours) copied from the full lists to the
 * front of its buffers, its count set, and only that much uploaded.
 *
 * @param mesh - The instanced mesh, or null.
 * @param matrices - Every plant's matrix (16 per plant).
 * @param colours - Every plant's colour (3 per plant), or null.
 * @param lists - The picked indices, each list with how many of it to send, in order.
 */
export function sendPicked(mesh: THREE.InstancedMesh | null, matrices: Float32Array, colours: Float32Array | null, lists: readonly (readonly [Uint32Array, number])[]): void {
  if (!mesh) return;
  const m = mesh.instanceMatrix.array as Float32Array;
  const c = colours && mesh.instanceColor ? (mesh.instanceColor.array as Float32Array) : null;
  let i = 0;
  for (const [idx, n] of lists) {
    for (let j = 0; j < n; j++, i++) {
      const k = idx[j];
      for (let e = 0; e < 16; e++) m[i * 16 + e] = matrices[k * 16 + e];
      if (c && colours) {
        c[i * 3] = colours[k * 3];
        c[i * 3 + 1] = colours[k * 3 + 1];
        c[i * 3 + 2] = colours[k * 3 + 2];
      }
    }
  }
  mesh.count = i;
  mesh.instanceMatrix.clearUpdateRanges();
  mesh.instanceMatrix.addUpdateRange(0, Math.max(1, i) * 16);
  mesh.instanceMatrix.needsUpdate = true;
  if (c && mesh.instanceColor) {
    mesh.instanceColor.clearUpdateRanges();
    mesh.instanceColor.addUpdateRange(0, Math.max(1, i) * 3);
    mesh.instanceColor.needsUpdate = true;
  }
}
