/**
 * A planet's trees drawn: the simulation's own (planetGround.ts's planetStands — the broadleaves its fliers
 * roost in), in the valley's broadleaf and conifer shapes, sizes and greens (world/Landscape.tsx), each
 * standing up the planet's own up. The broadleaves of the temperate lands keep their hemisphere's seasons:
 * they turn gold as it cools and stand bare through its winter (planetSeasons.ts's warmth now); the
 * jungle's and the conifers stay green. No wind yet.
 *
 * Only the trees the planet's curve doesn't hide are sent to be drawn, the far ones in a coarser shape
 * (plantsSeen.ts).
 */
import { type ReactElement, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { withAir } from '../../viewer/airShader';
import { coniferGeometry, crownGeometry } from '../../world/foliage';
import { anyTangent, cross, turn, type Vec3 } from '../../sim/sphere';
import { planetStands, tempOn, type PlanetGround, type PlanetStand } from '../../sim/planetGround';
import { swingAt, warmthNow } from '../../sim/planetSeasons';
import type { World } from '../../sim/world';
import type { PlanetSurface } from '../../sim/planetSurface';
import { LOOK } from './GlobeCamera';
import { PICK_EVERY, PICK_MOVE, PLANT_NEAR, pickPlants, picked, sendPicked, type Picked } from './plantsSeen';

type Stand = PlanetStand;

const O = new THREE.Object3D();
const BASIS = new THREE.Matrix4();
const VX = new THREE.Vector3();
const VY = new THREE.Vector3();
const VZ = new THREE.Vector3();

/**
 * A tree's matrix: standing at t on the planet's ground, `rise` bu up its own up, turned t.r about its
 * trunk, scaled (sx, sy, sz).
 *
 * @param R - The planet's radius.
 * @param t - The tree.
 * @param rise - How far up its own up.
 * @param sx - Its scale across.
 * @param sy - Its scale up.
 * @param sz - Its scale along.
 */
function placeOn(R: number, t: Stand, rise: number, sx: number, sy: number, sz: number): THREE.Matrix4 {
  const p: Vec3 = [t.x / R, t.y / R, t.z / R];
  const f = turn(p, anyTangent(p), t.r);
  const x = cross(p, f);
  BASIS.makeBasis(VX.set(x[0], x[1], x[2]), VY.set(p[0], p[1], p[2]), VZ.set(f[0], f[1], f[2]));
  O.quaternion.setFromRotationMatrix(BASIS);
  O.position.set(p[0], p[1], p[2]).multiplyScalar(R + t.h + rise);
  O.scale.set(sx, sy, sz);
  O.updateMatrix();
  return O.matrix;
}

/** the valley's broadleaf crown: its lumpy lobes (middle x, y, z and radius) */
const LOBES: readonly (readonly [number, number, number, number])[] = [
  [0, 0.1, 0, 1],
  [0.62, -0.22, 0.2, 0.74],
  [-0.5, -0.18, -0.36, 0.7],
  [0.05, -0.3, 0.6, 0.62],
  [-0.15, 0.55, -0.1, 0.62],
  [0.4, 0.32, -0.42, 0.55],
];

/** a broadleaf's colours: its summer's own (set per tree below), its autumn's gold, and bare */
const GOLD = new THREE.Color().setHSL(0.11, 0.6, 0.32);
const BARE = new THREE.Color(0x4d4036);
const SUMMER = new THREE.Color();
const NOW = new THREE.Color();

/** every tree's matrices, colours and middle, kept whole: the meshes are sent only those picked */
interface Kept {
  trunk: Float32Array;
  crown: Float32Array;
  pineTrunk: Float32Array;
  pine: Float32Array;
  crownColour: Float32Array;
  pineColour: Float32Array;
  /** each crown's middle (broadleaves, then conifers), how far round it reaches, and its ground's height */
  at: Float32Array;
  reach: Float32Array;
  under: Float32Array;
  /** trees not to draw now (1): on the camera's sightline, or drowned */
  skip: Uint8Array;
}

/** A planet's trees, by what grows where. */
export function Trees({ ground, world, tilt }: { ground: PlanetGround; world: World; tilt: number }): ReactElement {
  const shape = ground;
  const { trees, pines } = useMemo(() => planetStands(ground), [ground]);
  const T = trees.length, P = pines.length;
  const geos = useMemo(
    () => ({
      trunk: new THREE.CylinderGeometry(0.22, 0.34, 1, 6),
      // the valley's broadleaf crown, a step coarser (there are thousands here), and coarser again far off
      crown: crownGeometry(LOBES, 0.18, 1),
      crownFar: crownGeometry(LOBES, 0.18, 0),
      pine: coniferGeometry(),
      pineFar: coniferGeometry(8),
    }),
    [],
  );
  const mats = useMemo(
    () => ({
      // (each seen through the air: viewer/airShader.ts)
      crown: withAir(new THREE.MeshStandardMaterial({ roughness: 0.85 }), 3),
      pine: withAir(new THREE.MeshStandardMaterial({ roughness: 0.85 }), 3),
      trunk: withAir(new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 }), 3),
    }),
    [],
  );
  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geos, mats],
  );
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const crownFarRef = useRef<THREE.InstancedMesh>(null);
  const pineTrunkRef = useRef<THREE.InstancedMesh>(null);
  const pineRef = useRef<THREE.InstancedMesh>(null);
  const pineFarRef = useRef<THREE.InstancedMesh>(null);
  const kept = useRef<Kept | null>(null);
  const pickT = useRef<Picked>(picked(0));
  const pickP = useRef<Picked>(picked(0));
  // when the last pick was made and from where, and whether the crowns' colours have changed since
  const since = useRef(PICK_EVERY);
  const from = useRef(new THREE.Vector3(1e9, 0, 0));
  const fresh = useRef(true);
  // each broadleaf's summer green, and its year's mean warmth (a jungle's never drops its leaves)
  const leaves = useMemo(() => {
    const green = trees.map((_, i) => ((i * 7) % 23 === 0 ? new THREE.Color().setHSL(0.13, 0.55, 0.3) : new THREE.Color().setHSL(0.24 + (i % 7) * 0.014, 0.45, 0.17 + (i % 5) * 0.018)));
    const R = ground.radius;
    const warm = trees.map((t) => tempOn(ground, [t.x / R, t.y / R, t.z / R]));
    return { green, warm };
  }, [trees, ground]);
  const turned = useRef(0);
  useLayoutEffect(() => {
    const R = shape.radius;
    const c = new THREE.Color();
    const k: Kept = {
      trunk: new Float32Array(T * 16),
      crown: new Float32Array(T * 16),
      pineTrunk: new Float32Array(P * 16),
      pine: new Float32Array(P * 16),
      crownColour: new Float32Array(T * 3),
      pineColour: new Float32Array(P * 3),
      at: new Float32Array((T + P) * 3),
      reach: new Float32Array(T + P),
      under: new Float32Array(T + P),
      skip: new Uint8Array(T + P),
    };
    const mark = (j: number, t: Stand & { h: number }, rise: number, r: number) => {
      const p = [t.x / R, t.y / R, t.z / R];
      for (let a = 0; a < 3; a++) k.at[j * 3 + a] = p[a] * (R + t.h + rise);
      k.reach[j] = r;
      k.under[j] = t.h;
    };
    trees.forEach((t, i) => {
      const H = 3.2 * t.s;
      placeOn(R, t, H / 2, t.s, H, t.s).toArray(k.trunk, i * 16);
      placeOn(R, t, H + 0.9 * t.s, 1.9 * t.s, 1.75 * t.s, 1.9 * t.s).toArray(k.crown, i * 16);
      leaves.green[i].toArray(k.crownColour, i * 3);
      mark(i, t, H + 0.9 * t.s, 2.2 * t.s);
    });
    pines.forEach((t, i) => {
      const H = 1.4 * t.s;
      placeOn(R, t, H / 2, t.s * 0.8, H, t.s * 0.8).toArray(k.pineTrunk, i * 16);
      placeOn(R, t, H * 0.7, 1.3 * t.s, 1.6 * t.s, 1.3 * t.s).toArray(k.pine, i * 16);
      c.setHSL(0.36 + (i % 5) * 0.01, 0.38, 0.13 + (i % 4) * 0.015).toArray(k.pineColour, i * 3);
      mark(T + i, t, H * 0.7 + 0.8 * t.s, 1.6 * t.s);
    });
    kept.current = k;
    pickT.current = picked(T);
    pickP.current = picked(P);
    // (nothing drawn until the first pick; the coloured meshes given their colours' buffer from the start)
    for (const [m, coloured, n] of [
      [trunkRef.current, false, T],
      [crownRef.current, true, T],
      [crownFarRef.current, true, T],
      [pineTrunkRef.current, false, P],
      [pineRef.current, true, P],
      [pineFarRef.current, true, P],
    ] as const) {
      if (!m) continue;
      m.count = 0;
      if (coloured && !m.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
    }
    since.current = PICK_EVERY;
    from.current.set(1e9, 0, 0);
    fresh.current = true;
    turned.current = 0;
  }, [shape, trees, pines, T, P, leaves]);

  useFrame((st, dt) => {
    const k = kept.current;
    if (!k) return;
    // the broadleaves' seasons, a couple of times a second: gold as their hemisphere cools, bare in its cold
    turned.current -= dt;
    if (turned.current <= 0) {
      turned.current = 0.5;
      const R = ground.radius;
      trees.forEach((t, i) => {
        const mean = leaves.warm[i];
        const y = t.y / R;
        const now = mean >= 18 ? mean : warmthNow(mean, swingAt(tilt, y), world.time, y);
        SUMMER.copy(leaves.green[i]);
        NOW.copy(SUMMER).lerp(GOLD, 1 - smoothstep(6, 11, now)).lerp(BARE, 1 - smoothstep(1, 5, now));
        const j = i * 3;
        if (Math.abs(k.crownColour[j] - NOW.r) + Math.abs(k.crownColour[j + 1] - NOW.g) + Math.abs(k.crownColour[j + 2] - NOW.b) > 1e-4) {
          NOW.toArray(k.crownColour, j);
          fresh.current = true;
        }
      });
    }
    // the pick: a few times a second, at once when the camera has moved a good way or the leaves turned
    since.current += dt;
    const cam = st.camera.position;
    if (since.current < PICK_EVERY && cam.distanceToSquared(from.current) < PICK_MOVE * PICK_MOVE && !fresh.current) return;
    since.current = 0;
    from.current.copy(cam);
    // The trees between the camera and what it looks at are left out, as the valley's follow camera sees
    // through the leaves on its sightline: a crown a few bu off the lens filled the whole view. And those
    // the sea has risen over: drowned, not drawn.
    const sea = (world.surface as Partial<PlanetSurface>).seaLevel?.() ?? 0;
    const ox = cam.x, oy = cam.y, oz = cam.z;
    const [tx, ty, tz] = LOOK.at;
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const L2 = dx * dx + dy * dy + dz * dz || 1;
    for (let j = 0; j < k.reach.length; j++) {
      // the distance from the crown's middle to the sightline (the segment from the lens to the point)
      const px = k.at[j * 3] - ox, py = k.at[j * 3 + 1] - oy, pz = k.at[j * 3 + 2] - oz;
      const u = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / L2));
      const ex = px - dx * u, ey = py - dy * u, ez = pz - dz * u;
      k.skip[j] = ex * ex + ey * ey + ez * ez < (k.reach[j] + 0.6) ** 2 || (sea > 0 && k.under[j] < sea + 0.2) ? 1 : 0;
    }
    const c = [ox, oy, oz] as const;
    const R = ground.radius;
    const pt = pickT.current, pp = pickP.current;
    const movedT = pickPlants(c, k.at.subarray(0, T * 3), R, PLANT_NEAR, k.skip.subarray(0, T), pt);
    const movedP = pickPlants(c, k.at.subarray(T * 3), R, PLANT_NEAR, k.skip.subarray(T), pp);
    if (movedT || fresh.current) {
      sendPicked(trunkRef.current, k.trunk, null, [
        [pt.near, pt.nNear],
        [pt.far, pt.nFar],
      ]);
      sendPicked(crownRef.current, k.crown, k.crownColour, [[pt.near, pt.nNear]]);
      sendPicked(crownFarRef.current, k.crown, k.crownColour, [[pt.far, pt.nFar]]);
    }
    if (movedP || fresh.current) {
      sendPicked(pineTrunkRef.current, k.pineTrunk, null, [
        [pp.near, pp.nNear],
        [pp.far, pp.nFar],
      ]);
      sendPicked(pineRef.current, k.pine, k.pineColour, [[pp.near, pp.nNear]]);
      sendPicked(pineFarRef.current, k.pine, k.pineColour, [[pp.far, pp.nFar]]);
    }
    fresh.current = false;
  });
  const t = Math.max(1, T), p = Math.max(1, P);
  return (
    <group key={`${shape.seed}:${shape.radius}:${shape.relief}:${shape.land}:${shape.continents}:${shape.rugged}:${shape.temperature}:${shape.wetness}`}>
      <instancedMesh ref={trunkRef} args={[geos.trunk, mats.trunk, t]} frustumCulled={false} />
      <instancedMesh ref={crownRef} args={[geos.crown, mats.crown, t]} frustumCulled={false} />
      <instancedMesh ref={crownFarRef} args={[geos.crownFar, mats.crown, t]} frustumCulled={false} />
      <instancedMesh ref={pineTrunkRef} args={[geos.trunk, mats.trunk, p]} frustumCulled={false} />
      <instancedMesh ref={pineRef} args={[geos.pine, mats.pine, p]} frustumCulled={false} />
      <instancedMesh ref={pineFarRef} args={[geos.pineFar, mats.pine, p]} frustumCulled={false} />
    </group>
  );
}

function smoothstep(a: number, b: number, x: number): number {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}
