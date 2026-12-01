/**
 * The mandibles mouth (mouth overhaul) — paired arthropod shear-blades hinged at the mouth
 * corners, replacing the legacy pair of floating cones.
 *
 * Real mandibles articulate at the SIDES of the head and swing inward across each other — they are
 * tools in FRONT of a mouth, not the mouth itself. So the hinge points are the mouth line's two
 * corners (on the true skin by construction), each blade is a chitin sweep along a caliper arc —
 * leaving the hinge purely forward, arriving at the tip purely inward, drooping a touch — with the
 * tips stopping just short of meeting by the gape. Serrations root ON the blade centerline's inner
 * rim (a saw edge raking toward the opposing blade), and behind the pair sits the actual mouth:
 * a dark recessed-aware interior sheet between the upper and lower lines (no lips).
 *
 * Geometry is authored NODE-RELATIVE (world minus the mouth node's rest position, no rotation), so
 * the feature group's per-frame translation carries the whole assembly with the animated head.
 */
import { type ReactElement, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { pointedLegs, type Phenotype } from '../../engine/grow';
import type { Vec3 } from '../../engine/genome';
import { basisToQuat, cross3, dot3, norm3, type Carve } from '../bodyField';
import type { MeshFeature } from '../meshData';
import { buildMouthLine, hash01, mouthSpec, type MouthSpec, type SkinSurface } from '../mouthLine';
import { sweepTube, type SweepPoint } from '../sweep';
import { fangGeometry, setToothInstances, type ToothXform } from '../teeth';
import { jig } from './palette';
import { interiorSheet, relRow } from './shared';

const PATH_PTS = 8; // centerline samples per blade
const SERR_FROM = 2; // serrations root at path points 2..5 — the mid-blade shear edge
const SERR_TO = 5;

/** Everything a mandibled mouth draws, node-relative: its blades and its lips. */
export interface MandiblesBuild {
  spec: MouthSpec;
  r: number;
  /** node-relative blade centerlines, [t=−1 corner, t=+1 corner]; index 0 is the on-skin hinge */
  bladePaths: [Vec3[], Vec3[]];
  blades: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** serration fangs, node-relative — the first 4 belong to bladePaths[0], the last 4 to [1] */
  serrations: ToothXform[];
  interior: THREE.BufferGeometry;
}

/**
 * A blade's radius along it (×the mouth's radius): stout at the hinge, down to a point. (At a third of
 * this the jaws were two hairs hanging off the face — the mouth line behind them did the reading,
 * and read as a human smile.)
 *
 * @param u - How far along the blade, 0 to 1.
 */
const bladeRadius = (u: number): number => 0.26 - 0.215 * u;

/**
 * Pure build — everything derives from the mouth line; null if the node isn't a mouth.
 *
 * @param phenotype - The grown body.
 * @param idx - The mouth's node.
 * @param carves - The cavities.
 * @param recessed - Whether the skin carved the mouth's cavity.
 * @param surface - The skin.
 */
export function buildMandibles(
  phenotype: Phenotype,
  idx: number,
  carves: readonly Carve[],
  recessed: boolean,
  surface: SkinSurface = 'kit',
): MandiblesBuild | null {
  const spec = mouthSpec(phenotype, idx);
  if (!spec) return null;
  const r = spec.r;
  const seed = phenotype.genomeRef.seed;
  const line = buildMouthLine(phenotype, spec, carves, 17, surface);
  const o = spec.node.pos; // node-relative frame origin

  const upper = relRow(line.upper, o);
  const lower = relRow(line.lower, o);
  const last = upper.length - 1;

  // blade arc: forward reach + tip clearance — seeded once, shared by both sides (M18). Reach
  // stays under the 1.3r protrusion cap (1.2r centerline + the 0.025r tip radius).
  // (a CRAB's mouthparts are folded flat under the front of its shell, between its claws: reached out
  // like an ant's jaws, the pair stood out ahead of the shell's rim as a loop — a handle from above)
  const folded = shellMouth(phenotype, idx);
  // (a MYRIAPOD's forcipules close level under the front of its head, a pincer: drooped as an ant's jaws, a
  // centipede's hung below its face, a walrus's tusks)
  const forcipule = !folded && pointedLegs(phenotype.genomeRef);
  const reach = r * (folded ? FOLDED_REACH : 0.95 + 0.25 * hash01(seed, idx + 41));
  const droop = r * (folded ? FOLDED_DROOP : forcipule ? FORCIPULE_DROOP : 0.12 + 0.12 * hash01(seed, idx + 59));
  const gap = r * (0.12 + 0.2 * spec.gape); // tip-to-tip clearance — nearly meeting, never touching
  const latMax = Math.max(0, (line.width - gap) / 2);

  const buildBlade = (side: -1 | 1) => {
    const hinge = upper[side < 0 ? 0 : last]; // the corner sample — ON the skin by construction
    // inward lateral = toward the midline, derived from the shared frame via the corner's sign so
    // the pair is an exact mirror on a midline mouth
    const L: Vec3 = [-side * spec.right[0], -side * spec.right[1], -side * spec.right[2]];
    const path: Vec3[] = [];
    for (let k = 0; k < PATH_PTS; k++) {
      const u = k / (PATH_PTS - 1);
      // a caliper arc: leaves the hinge purely forward, arrives at the tip purely inward
      const fwd = reach * Math.sin((u * Math.PI) / 2);
      const lat = latMax * (1 - Math.cos((u * Math.PI) / 2));
      const drop = droop * u * u; // accelerating downward droop — heavy, not perky
      path.push([
        hinge.p[0] + spec.aim[0] * fwd + L[0] * lat - spec.up[0] * drop,
        hinge.p[1] + spec.aim[1] * fwd + L[1] * lat - spec.up[1] * drop,
        hinge.p[2] + spec.aim[2] * fwd + L[2] * lat - spec.up[2] * drop,
      ]);
    }
    // the blade: flattened against the horizontal shear plane, stout at the hinge, tapering to a
    // near-point (the stag-beetle read — the pair scissors past each other, edge to edge)
    const pts: SweepPoint[] = path.map((p) => ({ p, n: spec.up }));
    const geo = sweepTube(pts, { radius: (u) => r * bladeRadius(u), flatten: 0.5, radialSegments: 10 });

    // serrations — 4 per blade, rooted on the path's inner rim, raking toward the opposing blade
    const teeth: ToothXform[] = [];
    for (let k = SERR_FROM; k <= SERR_TO; k++) {
      const u = k / (PATH_PTS - 1);
      const bladeR = r * bladeRadius(u);
      const root: Vec3 = [
        path[k][0] + L[0] * bladeR * 0.85,
        path[k][1] + L[1] * bladeR * 0.85,
        path[k][2] + L[2] * bladeR * 0.85,
      ];
      // emerge = inward + slightly forward; Z ⊥ the path tangent, pinned up-face so both sides
      // curl the same way (mirror-true)
      const Y = norm3([L[0] + spec.aim[0] * 0.3, L[1] + spec.aim[1] * 0.3, L[2] + spec.aim[2] * 0.3]);
      const tan = norm3([
        path[k + 1][0] - path[k - 1][0],
        path[k + 1][1] - path[k - 1][1],
        path[k + 1][2] - path[k - 1][2],
      ]);
      let Z = cross3(tan, Y);
      if (Math.hypot(Z[0], Z[1], Z[2]) < 1e-6) Z = cross3(spec.up, Y); // degenerate tangent
      Z = norm3(Z);
      if (dot3(Z, spec.up) < 0) Z = [-Z[0], -Z[1], -Z[2]];
      const X = cross3(Y, Z);
      const len = r * 0.1 * (1 + 0.3 * jig(k, 7)); // keyed on the path index — twins match (M18)
      teeth.push({
        pos: [root[0] - Y[0] * len * 0.3, root[1] - Y[1] * len * 0.3, root[2] - Y[2] * len * 0.3],
        quat: basisToQuat(X, Y, Z),
        len,
        w: len * 0.3,
      });
    }
    return { path, geo, teeth };
  };
  const bladeL = buildBlade(-1);
  const bladeR = buildBlade(1);

  // the true mouth behind the tools is only the dark of its opening: an arthropod has no lips. (Lip
  // beads along both curves drew a smile across an ant's whole face, and on a crab — its mouth under
  // the front of its shell — a loop of wire hanging below the rim.)

  // the interior — recessed into the real carve on smooth skin, a hair proud of the capsule kit
  // as a dark throat backdrop (depth by shading, not geometry)
  const inset = recessed ? -0.34 * r : 0.012 * r;
  // (only the middle of the opening shows, between the blades' roots: across the mouth's whole span its
  // dark was a U of a smile under the eyes — Kermit's)
  const mid = <T,>(row: T[]): T[] => row.slice(Math.floor(row.length * OPENING_FROM), Math.ceil(row.length * (1 - OPENING_FROM)));
  const interior = interiorSheet(mid(upper), mid(lower), inset, recessed ? -0.5 * r : 0);

  return {
    spec,
    r,
    bladePaths: [bladeL.path, bladeR.path],
    blades: [bladeL.geo, bladeR.geo],
    serrations: [...bladeL.teeth, ...bladeR.teeth],
    interior,
  };
}

/** the share of the opening hidden at each end, behind the blades' roots */
const OPENING_FROM = 0.28;

/**
 * a myriapod's forcipules: how far they droop (×the mouth's radius), and their cuticle — near black,
 * lacquered,
 * not glassy (a mid-dark green at roughness 0.35 caught the sky along its curve and read pale: bone tusks)
 */
export const FORCIPULE_DROOP = 0.03;
export const FORCIPULE_TONE = { toward: 0x0c0907, by: 0.8, rough: 0.55 } as const;

/** a crab's folded mouthparts: how far they reach on ahead of their hinges, and droop (×the mouth's radius) */
export const FOLDED_REACH = 0.3;
export const FOLDED_DROOP = 0.3;

/**
 * Whether this mouth is a CRAB's: on a trunk that wears the shell itself, with claws — its mouthparts
 * fold under the shell's front (see FOLDED_REACH). An insect's or a spider's is on a head.
 *
 * @param p - The grown body.
 * @param idx - The mouth's node.
 */
export function shellMouth(p: Phenotype, idx: number): boolean {
  const parent = new Int32Array(p.nodes.length).fill(-1);
  for (const [a, b] of p.edges) parent[b] = a;
  const s = parent[idx];
  if (s < 0 || p.nodes[s].kind !== 'spine' || (p.nodes[s].segment ?? 0) !== 0) return false;
  return p.nodes.some((n, i) => n.terminal === 'carapace' && parent[i] === s) && p.nodes.some((n) => n.terminal === 'pincer');
}

/**
 * A SPIDER's mouth: its mandibled face sits on the leg-bearing cephalothorax (it has no separate
 * head), so the "mandibles" are CHELICERAE — two stout bases hanging side by side below the eyes,
 * each ending in a curved fang folded in toward the other — not an insect's pincers swung across a
 * lipped mouth (on a spider the lip line read as a cartoon grin).
 *
 * @param p - The grown body.
 * @param idx - The mouth's node.
 */
export function isChelicerate(p: Phenotype, idx: number): boolean {
  const parent = new Int32Array(p.nodes.length).fill(-1);
  for (const [a, b] of p.edges) parent[b] = a;
  let s = idx;
  while (s >= 0 && p.nodes[s].kind !== 'spine') s = parent[s];
  if (s < 0) return false;
  const seg = p.nodes[s].segment ?? 0;
  if (seg === 0) return false;
  return p.nodes.some((n, i) => n.part?.kind === 'leg' && parent[i] >= 0 && p.nodes[parent[i]].kind === 'spine' && (p.nodes[parent[i]].segment ?? 0) === seg);
}

/** A spider's chelicerae, node-relative: the two bases and their fangs. */
export interface CheliceraeBuild {
  /** node-relative: the two bases' centerlines and the two fangs', [left, right] */
  basePaths: [Vec3[], Vec3[]];
  fangPaths: [Vec3[], Vec3[]];
  bases: [THREE.BufferGeometry, THREE.BufferGeometry];
  fangs: [THREE.BufferGeometry, THREE.BufferGeometry];
}

/**
 * Pure build: the chelicerae root on the mouth line's front (on the true skin by construction).
 *
 * @param phenotype - The grown body.
 * @param idx - The mouth's node.
 * @param carves - The cavities.
 * @param surface - The skin.
 */
export function buildChelicerae(phenotype: Phenotype, idx: number, carves: readonly Carve[], surface: SkinSurface = 'kit'): CheliceraeBuild | null {
  const spec = mouthSpec(phenotype, idx);
  if (!spec) return null;
  const r = spec.r;
  const line = buildMouthLine(phenotype, spec, carves, 17, surface);
  const upper = relRow(line.upper, spec.node.pos);
  const last = upper.length - 1;
  const { aim, up } = spec;
  const add = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const build = (side: -1 | 1) => {
    // rooted either side of the front centre, side by side, a little below the lip line and deep under the
    // skin so it swells out of it (clear of the front eyes over it)
    // (a third of the way out, hanging plumb as long thin pegs, they were a vampire's tusks)
    const s = upper[Math.round(last / 2 + side * last * 0.1)];
    const root = add(add(s.p, s.n, -0.15 * r), up, -0.12 * r);
    const L: Vec3 = [-side * spec.right[0], -side * spec.right[1], -side * spec.right[2]]; // inward
    // the base: short and swollen, angled down and forward, its front bulging
    const dir = norm3([aim[0] * 0.8 - up[0] * 0.6, aim[1] * 0.8 - up[1] * 0.6, aim[2] * 0.8 - up[2] * 0.6]);
    const len = r * 0.62;
    const base: Vec3[] = [];
    for (let k = 0; k < 6; k++) {
      const u = k / 5;
      base.push(add(add(root, dir, len * u), aim, r * 0.1 * Math.sin(Math.PI * u)));
    }
    // the fang: from the base's tip, down, then folding in toward its twin and back under
    const tip = base[base.length - 1];
    const fang: Vec3[] = [];
    for (let k = 0; k < 7; k++) {
      const u = k / 6;
      const a = u * 1.7;
      const q = add(add(tip, up, -Math.sin(a) * r * 0.36), L, (1 - Math.cos(a)) * r * 0.36);
      fang.push(add(q, aim, -0.12 * r * u));
    }
    const pts = (path: Vec3[]): SweepPoint[] => path.map((p) => ({ p, n: aim }));
    return {
      base,
      fang,
      baseGeo: sweepTube(pts(base), { radius: (u) => r * (0.3 + 0.06 * Math.sin(Math.PI * u) - 0.14 * u), radialSegments: 12 }),
      fangGeo: sweepTube(pts(fang), { radius: (u) => r * (0.1 - 0.092 * u), radialSegments: 8 }),
    };
  };
  const a = build(-1);
  const b = build(1);
  return { basePaths: [a.base, b.base], fangPaths: [a.fang, b.fang], bases: [a.baseGeo, b.baseGeo], fangs: [a.fangGeo, b.fangGeo] };
}

function CheliceraeMouth({ f, phenotype, carves, dark, surface }: { f: MeshFeature; phenotype: Phenotype; carves: readonly Carve[]; dark: number; surface: SkinSurface }) {
  const built = useMemo(() => buildChelicerae(phenotype, f.idx, carves, surface), [phenotype, f.idx, carves, surface]);
  const mats = useMemo(
    () => ({
      base: new THREE.MeshStandardMaterial({ color: new THREE.Color(dark).lerp(new THREE.Color(0x241d18), 0.3), roughness: 0.32, metalness: 0.05 }),
      fang: new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: 0.22, metalness: 0.15 }),
    }),
    [dark],
  );
  useEffect(
    () => () => {
      if (built) [...built.bases, ...built.fangs].forEach((g) => g.dispose());
    },
    [built],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  if (!built) return null;
  return (
    <group>
      <mesh geometry={built.bases[0]} material={mats.base} castShadow />
      <mesh geometry={built.bases[1]} material={mats.base} castShadow />
      <mesh geometry={built.fangs[0]} material={mats.fang} />
      <mesh geometry={built.fangs[1]} material={mats.fang} />
    </group>
  );
}

/** A mandibled mouth: an insect's pincers, or a spider's chelicerae. */
export function MandiblesMouth(props: {
  f: MeshFeature;
  phenotype: Phenotype;
  carves: readonly Carve[];
  recessed: boolean;
  dark: number;
  surface?: SkinSurface;
}): ReactElement {
  const spider = useMemo(() => isChelicerate(props.phenotype, props.f.idx), [props.phenotype, props.f.idx]);
  return spider ? (
    <CheliceraeMouth f={props.f} phenotype={props.phenotype} carves={props.carves} dark={props.dark} surface={props.surface ?? 'kit'} />
  ) : (
    <InsectMandibles {...props} />
  );
}

function InsectMandibles({
  f,
  phenotype,
  carves,
  recessed,
  dark,
  surface = 'kit',
}: {
  f: MeshFeature;
  phenotype: Phenotype;
  carves: readonly Carve[];
  recessed: boolean; // true when the smooth skin actually carved the cavity behind this mouth
  dark: number;
  surface?: SkinSurface; // which rendered skin to trace lips onto (kit vs blended smooth/hybrid)
}) {
  const built = useMemo(
    () => buildMandibles(phenotype, f.idx, carves, recessed, surface),
    [phenotype, f.idx, carves, recessed, surface],
  );

  const fang = useMemo(() => fangGeometry(), []);
  const mats = useMemo(() => {
    const myriapod = pointedLegs(phenotype.genomeRef);
    const chitin = new THREE.Color(dark).lerp(new THREE.Color(myriapod ? FORCIPULE_TONE.toward : 0x241d18), myriapod ? FORCIPULE_TONE.by : 0.55);
    return {
      chitin: new THREE.MeshStandardMaterial({ color: chitin, roughness: myriapod ? FORCIPULE_TONE.rough : 0.35, metalness: 0.12 }),
      teeth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }),
    };
  }, [dark, phenotype]);

  // dispose per lifetime: the per-creature geometries turn over with `built`, but the shared fang
  // and the materials must NOT be disposed on every phenotype swap while still in use
  useEffect(
    () => () => {
      if (built) {
        built.blades[0].dispose();
        built.blades[1].dispose();
        built.interior.dispose();
      }
    },
    [built],
  );
  useEffect(() => () => fang.dispose(), [fang]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  if (!built) return null;
  // (the opening between the blades is not drawn: an insect's mouth lies behind its mandibles, under a
  // plate of its own cuticle, and its uncarved face shows there. A dark sheet across it, seen from the
  // front, was a letterbox slot under an ant's eyes, a frown across a centipede's face)
  return (
    <group>
      <mesh geometry={built.blades[0]} material={mats.chitin} castShadow />
      <mesh geometry={built.blades[1]} material={mats.chitin} castShadow />
      {built.serrations.length > 0 && (
        <instancedMesh
          args={[fang, mats.teeth, built.serrations.length]}
          frustumCulled={false}
          ref={(m: THREE.InstancedMesh | null) => {
            if (m) setToothInstances(m, built.serrations);
          }}
        />
      )}
    </group>
  );
}

/**
 * A 3-row sheet spanning the mouth opening (adapted from jawed.tsx): upper lip line → a deepened
 * center → lower lip line. `inset` pulls the rim rows along −normal (negative = into the face);
 * `deepen` sinks the center row further for a throat. Drawn DoubleSide.
 */
