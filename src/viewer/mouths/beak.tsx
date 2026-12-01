/**
 * The beak mouth (mouth overhaul) — a hard keratin beak GROWING from the face (raptor / turtle /
 * cephalopod), replacing the legacy build's two cones floating in front of it.
 *
 * Everything anchors to a closed ring traced onto the true skin (`buildMouthRing`): a fleshy cere
 * collar sweeps the ring and seats the beak into the face, and the two mandibles are blade-cones
 * lofted from the ring's upper/lower half-centroids — roots buried a touch behind the skin so the
 * horn emerges THROUGH flesh instead of resting on it. The upper mandible runs forward along the
 * aim with a downward hook that accelerates into the tip (deeper on the seeded raptor draw); the
 * lower is a 0.75-scale counter-piece pitched down by the gape, so the beak hangs slightly open —
 * alive, hungry. A small dark wedge fills the gape at the base: recessed into the real cavity on
 * the carved smooth skin, a hair proud of the capsule kit as a dark backdrop. Slenderness and hook
 * depth key on the style's position inside the beak band, so beaks visibly evolve. No teeth.
 *
 * Geometry is authored NODE-RELATIVE (world minus the mouth node's rest position, no rotation), so
 * the feature group's per-frame translation carries the beak with the animated head.
 */
import { type ReactElement, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Phenotype } from '../../engine/grow';
import type { Vec3 } from '../../engine/genome';
import { buildFieldPrims, fieldAtCarved, norm3, projectToSurface, qRotateV, type Carve } from '../bodyField';
import type { MeshFeature } from '../meshData';
import { billColor } from '../keratin';
import { buildMouthRing, hash01, mouthSpec, type MouthSample, type MouthSpec, type SkinSurface } from '../mouthLine';
import { sweepTube } from '../sweep';
import { INTERIOR } from './palette';

/** Everything a beak draws, node-relative: its cere, its mandibles and its gape. */
export interface BeakBuild {
  spec: MouthSpec;
  r: number;
  collar: THREE.BufferGeometry; // the cere — a closed flattened tube riding the socket ring
  upper: THREE.BufferGeometry; // hooked upper mandible
  lower: THREE.BufferGeometry; // 0.75-scale counter-piece, pitched down by the gape
  interior: THREE.BufferGeometry; // dark wedge in the gape at the base
  ring: MouthSample[]; // node-relative socket anchors — every one sits on the true skin
  seat: { p: Vec3; n: Vec3 }; // node-relative on-surface mouth center + outward normal
  upperPath: Vec3[]; // node-relative loft spines (tests: protrusion, hook, symmetry)
  lowerPath: Vec3[];
  upperLen: number; // forward run along the bill axis (world units)
  lowerLen: number;
  hook: number; // tip pull-down (world units) — 0.25r..0.6r
  hooked: boolean; // a stout, hooked bill: two-toned, yellow at the root to slate at the tip
  /**
   * the bill's own frame: `dir` runs out along the beak (mostly the head's forward, a little down
   * toward the mouth aim), `up` is its top side
   */
  dir: Vec3;
  up: Vec3;
}

/**
 * Pure builder — all geometry from the phenotype, deterministic, headless. Returns null when the
 * node isn't a mouth. Randomness only via `hash01(seed, salt)`; every draw keys on the node index,
 * never on a side, so the midline beak stays exactly bilateral (M18).
 *
 * @param phenotype - The grown body.
 * @param idx - The mouth's node.
 * @param carves - The cavities.
 * @param recessed - Whether the skin carved the mouth's cavity.
 * @param surface - The skin.
 */
export function buildBeak(
  phenotype: Phenotype,
  idx: number,
  carves: readonly Carve[],
  recessed: boolean,
  surface: SkinSurface = 'kit',
): BeakBuild | null {
  const spec = mouthSpec(phenotype, idx);
  if (!spec) return null;
  const r = spec.r;
  const seed = phenotype.genomeRef.seed;
  const f = buildFieldPrims(phenotype, 'body');
  const o = spec.node.pos; // node-relative frame origin

  // the socket ring: a 0.42-rad cone around the aim traced to the true skin. Its t parameter runs
  // the full turn (t = ±0.5 top/bottom, 0 and −1 the sides), so each open half is a mirror-closed
  // sample set — the half-centroids land exactly on the midline for a midline mouth.
  const ringW = buildMouthRing(phenotype, spec, 0.42, carves, 20, surface);
  const centerW = meanP(ringW);
  const c0 = projectToSurface(f, carves, centerW); // on-surface mouth center (the wedge's seat)
  const cu = meanP(ringW.filter((s) => s.t > 1e-6)); // upper-half centroid — the upper root
  const cl = meanP(ringW.filter((s) => s.t < -1e-6 && s.t > -1 + 1e-6)); // lower root
  let ringR = 0;
  for (const s of ringW) ringR += Math.hypot(s.p[0] - centerW[0], s.p[1] - centerW[1], s.p[2] - centerW[2]);
  ringR /= ringW.length;

  // style position inside the beak band [0.25, 0.375): high-band beaks run longer and slimmer;
  // the raptor draw deepens the hook. All bounds keep the tip inside the 1.7r protrusion budget.
  const style = spec.node.part?.style ?? 0.3;
  const sPos = Math.min(1, Math.max(0, (style - 0.25) / 0.125));
  // a turtle's beak is a short, blunt horny sheath over the jaws, not a bird's bill (run out to a
  // bird's length it hung off the chin like a thorn; at half the mouth's size it was sunk in the
  // snout and the turtle had no mouth at all)
  const shelled = phenotype.nodes.some((n) => n.terminal === 'carapace');
  // a flightless bird's (an ostrich's, an emu's) is broad and flat, wider than it is deep, its tip
  // rounded: a grazer's bill. (A songbird's slim blade on its small round head was a thorn.)
  const broad = !shelled && sPos >= HOOKED_BILL && phenotype.genomeRef.covering.type === 'feathers' && !phenotype.nodes.some((n) => n.part?.kind === 'wing');
  // …and as long as its small head: at a songbird's length, half of it in the face, it was two puffy pills
  const upperLen = r * (shelled ? 0.8 + 0.15 * sPos : broad ? BROAD_BILL.len + 0.4 * sPos + 0.12 * (hash01(seed, idx + 13) - 0.5) : (sPos < HOOKED_BILL ? 0.97 : 1.05) + 0.5 * sPos + 0.12 * (hash01(seed, idx + 13) - 0.5));
  // (under a hooked bill the lower mandible is shorter: the hook overhangs it; under a broad one it runs
  // nearly the bill's length, its gape a line along the side of the bill)
  const lowerLen = upperLen * (!shelled && sPos < HOOKED_BILL ? 0.64 : broad ? 0.92 : 0.75);
  // the hook goes with the build: a short stout bill is a hawk's or a parrot's, curving down along its
  // whole culmen into a deep hook that overhangs the lower mandible; a long slim one a dove's or a
  // wader's, near straight, dipping only at its tip. (It went the other way, plus a coin toss — so a
  // bird of prey was as likely to wear a pigeon's bill as its own; and hooked only at the very tip, a
  // hawk's bill was still a pale candy-corn wedge under its eyes.)
  // …and a stout bill is two-toned: yellow at its root (where a hawk's cere is), darkening to the tip
  const hooked = !shelled && sPos < HOOKED_BILL;
  // A hawk's hook drops by more than half the bill's depth, and most of it near the tip: the tip turns
  // down past the lower mandible. (At 0.6 of the radius, against a bill that tapers from 0.72 of it,
  // the upper mandible's underside ran near level to the point: a straight grey cone, a finch's.)
  const hook = r * (shelled ? 0.24 : hooked ? 0.95 - 0.6 * sPos : broad ? BROAD_BILL.hook : 0.6 - 0.35 * sPos);
  const hookCurve = shelled ? 2.7 : hooked ? 2.6 : 1.6 + 1.1 * sPos;
  const slim = 1 - 0.22 * sPos + 0.06 * (hash01(seed, idx + 47) - 0.5);
  // a bill is broad at the root — it spans the front of the face — and tapers to the tip (thin
  // cones from a narrow root hung below the face like a walrus's tusks)
  const upperR0 = r * (shelled ? 0.62 : broad ? BROAD_BILL.root : 0.72 * slim);

  // The bill's axis: mostly the HEAD's forward, tipped a little toward the mouth's downward aim. Run
  // along the mouth aim itself (pitched ~40° down to seat the maw on the face front) the mandibles
  // pointed at the ground.
  const fwd = qRotateV(spec.anchor.quat, [0, 0, 1]);
  let dir = norm3([fwd[0] * 0.86 + spec.aim[0] * 0.14, fwd[1] * 0.86 + spec.aim[1] * 0.14, fwd[2] * 0.86 + spec.aim[2] * 0.14]);
  const ud = spec.up[0] * dir[0] + spec.up[1] * dir[1] + spec.up[2] * dir[2];
  let bup = norm3([spec.up[0] - dir[0] * ud, spec.up[1] - dir[1] * ud, spec.up[2] - dir[2] * ud], [0, 1, 0]);
  // A bird of prey's bill leaves its face with the culmen running out level, rising a little, and only
  // then hooks down. (Laid along the head's forward and hooked by near its own length, it fell forty
  // degrees from its root and hung its point under the chin: from in front, where its run out ahead is
  // lost, a dark dagger hung below the eye.) A cephalopod's hooked beak keeps its line.
  const raptorial = hooked && phenotype.genomeRef.covering.type === 'feathers';
  if (raptorial) {
    const c = Math.cos(HOOKED_PITCH), sn = Math.sin(HOOKED_PITCH);
    const lifted = norm3([dir[0] * c + bup[0] * sn, dir[1] * c + bup[1] * sn, dir[2] * c + bup[2] * sn]);
    bup = norm3([bup[0] * c - dir[0] * sn, bup[1] * c - dir[1] * sn, bup[2] * c - dir[2] * sn]);
    dir = lifted;
  }

  // both mandibles root behind the skin (the wide base emerges through the face), the upper above the
  // seat and the lower below it, so together they read as one closed cone. The whole bill rides UP the
  // face: the mouth seat sits low (its aim is pitched down onto the face front), and a bill rooted
  // there hung under a bulging forehead like a thorn off the chin — a real culmen runs on from the brow
  const back = 0.3 * r;
  // (a turtle's sheath stays at its mouth: ridden up the face like a bird's culmen, it sat between the eyes)
  const lift = shelled ? 0 : 0.3 * r;
  const baseU: Vec3 = [c0.p[0] + bup[0] * (0.14 * r + lift) - dir[0] * back, c0.p[1] + bup[1] * (0.14 * r + lift) - dir[1] * back, c0.p[2] + bup[2] * (0.14 * r + lift) - dir[2] * back];
  const baseL: Vec3 = [c0.p[0] - bup[0] * (0.2 * r - lift) - dir[0] * back * 0.9, c0.p[1] - bup[1] * (0.2 * r - lift) - dir[1] * back * 0.9, c0.p[2] - bup[2] * (0.2 * r - lift) - dir[2] * back * 0.9];
  void cu;
  void cl;
  // A broad bill is a smooth horn spoon: rings sampled ever closer toward its end, so the round of its tip is
  // drawn round, and more of them round its section. (Nine even rings and ten round each, its spoon's end was
  // two straight cuts — a chamfered card — and the sides of its flat section a hard ridge.)
  const rings = broad ? BROAD_BILL.rings : 9;
  const radial = broad ? BROAD_BILL.radial : 10;
  const warp = broad ? (s: number) => Math.sin((Math.PI / 2) * s) : (s: number) => s;
  const upperPathW = loftPath(baseU, dir, upperLen, bup, (u) => hook * Math.pow(u, hookCurve), rings, warp);
  // the lower mandible rests closed under the upper (a hair of gape, so the bill reads as two parts)
  const phi = 0.07;
  const dirL = norm3([
    dir[0] * Math.cos(phi) - bup[0] * Math.sin(phi),
    dir[1] * Math.cos(phi) - bup[1] * Math.sin(phi),
    dir[2] * Math.cos(phi) - bup[2] * Math.sin(phi),
  ]);
  // (a broad bill's lower mandible lies along the upper's underside all its length, shut: one flat bill
  // with its gape a line down its side — pitched open and as deep as the upper, the pair were two pills,
  // a pair of lips)
  const round = (u: number) => (u < 0.72 ? 1 : Math.sqrt(Math.max(0, 1 - ((u - 0.72) / 0.28) ** 2)));
  const spoon = (u: number) => (1 - 0.3 * u) * round(u);
  // (its depth rounds off more slowly than its width, so its end is blunt from the side too: thinned with
  // the width, the tip of a long flat bill was a needle's)
  const blunt = (u: number) => 1 / Math.sqrt(Math.max(round(u), 0.15));
  const flatU = (u: number) => Math.min(0.9, BROAD_BILL.depth * (1 - BROAD_BILL.taper * u) * blunt(u));
  const flatL = (u: number) => Math.min(0.9, BROAD_BILL.depth * 0.6 * (1 - BROAD_BILL.taper * u) * blunt(u));
  const k = lowerLen / upperLen;
  const sep = (u: number) => 0.85 * upperR0 * (spoon(u) * flatU(u) + 0.86 * spoon(u / k) * flatL(u / k));
  // A songbird's slim bill is SHUT: the lower mandible runs from its root to the upper's underside, its
  // tip tucked a hair inside the upper's (see SLIM_SHUT). (Pitched down on its own line, it parted from
  // the upper two thirds of the way along and ended a third of the mouth's size below it: a gaping bill,
  // a cracked one, a drooping lower lip.)
  const slimShut = !shelled && !hooked && !broad && phenotype.genomeRef.covering.type === 'feathers';
  let lowerPathW: Vec3[];
  if (broad) {
    lowerPathW = loftPath([baseU[0] - bup[0] * sep(0), baseU[1] - bup[1] * sep(0), baseU[2] - bup[2] * sep(0)], dir, lowerLen, bup, (u) => hook * Math.pow(u * k, hookCurve) + sep(u * k) - sep(0), rings, warp);
  } else if (slimShut) {
    // the upper's underside where the lower ends: its spine there, dropped by its radius and the lower's tip
    const below = upperR0 * Math.pow(1 - k, 0.95) + r * (0.025 - SLIM_SHUT);
    const hk = hook * Math.pow(k, hookCurve);
    const T: Vec3 = [0, 1, 2].map((i) => baseU[i] + dir[i] * upperLen * k - bup[i] * (hk + below)) as Vec3;
    const dL: Vec3 = [T[0] - baseL[0], T[1] - baseL[1], T[2] - baseL[2]];
    lowerPathW = loftPath(baseL, norm3(dL), Math.hypot(dL[0], dL[1], dL[2]), bup, () => 0);
  } else {
    lowerPathW = loftPath(baseL, dirL, lowerLen, bup, () => 0);
  }

  const rel = (v: Vec3): Vec3 => [v[0] - o[0], v[1] - o[1], v[2] - o[2]];
  const ring = ringW.map((s) => ({ ...s, p: rel(s.p) }));
  const upperPath = upperPathW.map(rel);
  const lowerPath = lowerPathW.map(rel);
  const seat = { p: rel(c0.p), n: c0.n };

  const collar = sweepTube(
    ring.map((s) => ({ p: s.p, n: s.n })),
    { radius: () => r * 0.07, flatten: 0.7, radialSegments: 8, closed: true },
  );
  // blade-cones: the flatten axis is side-to-side (spec.right), NOT the surface normal — squashing
  // along `up` reads flat duck-bill/cartoon; a tall narrow blade reads raptor.
  // A TURTLE's is the other way about: a wide low sheath across the front of its jaws. (Stood on edge
  // like a bird's, and too short to read as a bill, it was a black slot down the middle of the face.)
  const flatN = shelled || broad ? bup : spec.right;
  // (a hawk's bill is broad where it leaves the face, its gape wide under the eyes, and pressed into a
  // blade only toward the hook: compressed all its length, from in front it was a dagger)
  const hawkWidth = (u: number) => HOOKED_ROOT_WIDTH + (HOOKED_WIDTH - HOOKED_ROOT_WIDTH) * Math.min(1, u / 0.85);
  // (a broad bill keeps its width to near its tip and rounds off there, a spoon's end — see spoon above —
  // and thins as it goes: deep at its root, a flat spatula at its tip)
  const upper = sweepTube(
    upperPath.map((p) => ({ p, n: flatN })),
    // (a hooked bill stays deep most of its length and tapers late, into the hook: a cone's even taper
    // left no depth for the hook to turn down from)
    // (a hooked bill is compressed but solid — over half as wide as it is deep: at a third, from the front
    // it was a needle, from the side a blade)
    // (a songbird's shut bill is a finch's cone, near as wide as it is deep: pressed to under half its depth,
    // from in front it was a sliver and from three-quarters a flat cream card stuck on the face)
    { radius: (u) => Math.max(r * 0.03, upperR0 * (hooked ? 1 - Math.pow(u, 1.5) : broad ? spoon(warp(u)) : Math.pow(1 - u, 0.95))), flatten: shelled ? 0.42 : hooked ? HOOKED_WIDTH : slimShut ? SLIM_WIDTH : 0.3 + 0.2 * sPos, flattenAt: broad ? (u) => flatU(warp(u)) : raptorial ? hawkWidth : undefined, evenTurn: broad, radialSegments: radial },
  );
  const lower = sweepTube(
    lowerPath.map((p) => ({ p, n: flatN })),
    { radius: (u) => Math.max(r * 0.025, upperR0 * (broad ? 0.86 * spoon(warp(u)) : 0.72 * Math.pow(1 - u, 1.05))), flatten: shelled ? 0.42 : hooked ? HOOKED_WIDTH * 0.9 : slimShut ? SLIM_WIDTH : 0.3, flattenAt: broad ? (u) => flatL(warp(u)) : raptorial ? (u) => 0.9 * hawkWidth(u) : undefined, evenTurn: broad, radialSegments: radial },
  );
  // the buried root stays buried: where a ring's spine point is still inside the head, any of its
  // vertices that poke out are drawn back under the skin. (A tall blade-bill rooted up the face stood
  // its root's top edge out above a sloping brow — a plate fixed upright on the forehead.)
  sinkRoot(upper, upperPathW, o, f, carves, radial, r);
  sinkRoot(lower, lowerPathW, o, f, carves, radial, r);
  if (hooked) {
    // painted by how far along the bill a vertex lies: a band of bare yellow skin where the bill leaves
    // the face (a hawk's cere), then blue-grey horn darkening to the hook. (Painted from the bill's
    // root, the yellow lay buried in the head and the visible bill was all slate, lost against brown.)
    const out = emergence(f, carves, upperPathW);
    // (the cere a band a sixth of the bill long where it leaves the face: at a tenth, a sliver)
    const cere = Math.min(0.7, out + 0.17);
    const pos = upper.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const root = upperPath[0];
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const u = ((pos.getX(i) - root[0]) * dir[0] + (pos.getY(i) - root[1]) * dir[1] + (pos.getZ(i) - root[2]) * dir[2]) / upperLen;
      c.copy(CERE).lerp(BILL_GREY, smooth(cere - 0.02, cere + 0.06, u)).lerp(BILL_TIP, smooth(Math.max(cere + 0.12, 0.6), 1, u));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    upper.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }

  // the interior wedge: rim near the skin, throat point sunk — into the real carve when recessed,
  // a hair proud (+0.012r..0.015r) otherwise so the dark backdrop never hides inside the body
  const w = Math.max(0.1 * r, ringR * 0.5);
  const h = Math.max(0.08 * r, 0.45 * Math.hypot(cu[0] - cl[0], cu[1] - cl[1], cu[2] - cl[2]));
  // (a broad bill is shut, its gape a line down its side: its dark wedge stays under the skin — and so does
  // a songbird's shut slim bill's: laid flat on the face under the bill's lifted root, its corners stood out
  // of the cheek behind the bill, a black spike)
  const shut = broad || slimShut;
  const rimInset = recessed || shut ? -0.3 * r : 0.015 * r;
  const centerInset = recessed || shut ? -0.65 * r : 0.012 * r;
  const interior = interiorWedge(seat.p, seat.n, spec.right, spec.up, w, h, rimInset, centerInset);

  return { spec, r, collar, upper, lower, interior, ring, seat, upperPath, lowerPath, upperLen, lowerLen, hook, hooked, dir, up: bup };
}

/**
 * Loft spine: `len` forward along `dir` from `base`, pulled down along `up` by `drop(u)`; its `k` samples
 * lie at `warp(i / (k - 1))` of the way along (evenly, by default).
 *
 * @param base - The spine's start.
 * @param dir - Its direction.
 * @param len - Its length.
 * @param up - The way up.
 * @param drop - How far it is pulled down at each point along it.
 * @param k - How many samples.
 * @param warp - Where the samples lie, as shares of the length.
 */
function loftPath(base: Vec3, dir: Vec3, len: number, up: Vec3, drop: (u: number) => number, k = 9, warp: (s: number) => number = (s) => s): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i < k; i++) {
    const u = warp(i / (k - 1));
    const d = drop(u);
    pts.push([
      base[0] + dir[0] * len * u - up[0] * d,
      base[1] + dir[1] * len * u - up[1] * d,
      base[2] + dir[2] * len * u - up[2] * d,
    ]);
  }
  return pts;
}

/**
 * A 5-vertex diamond spanning the gape between the mandible roots: rim at left/top/right/bottom
 * (`rimInset` along the seat normal), throat point at the center sunk to `centerInset`. Drawn
 * DoubleSide; depth reads through darkness on the capsule kit, through real recession when carved.
 *
 * @param p - The gape's centre.
 * @param n - The seat's normal.
 * @param right - The way right.
 * @param up - The way up.
 * @param w - The gape's width.
 * @param h - Its height.
 * @param rimInset - How far the rim sinks along the normal.
 * @param centerInset - How far the throat point sinks.
 */
function interiorWedge(p: Vec3, n: Vec3, right: Vec3, up: Vec3, w: number, h: number, rimInset: number, centerInset: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const at = (dx: number, dy: number, inset: number): void => {
    positions.push(
      p[0] + right[0] * dx + up[0] * dy + n[0] * inset,
      p[1] + right[1] * dx + up[1] * dy + n[1] * inset,
      p[2] + right[2] * dx + up[2] * dy + n[2] * inset,
    );
  };
  at(-w, 0, rimInset);
  at(0, h, rimInset);
  at(w, 0, rimInset);
  at(0, -h, rimInset);
  at(0, 0, centerInset); // vertex 4 — the throat point
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
  geo.computeVertexNormals();
  return geo;
}

/** A beak: its cere, its mandibles and its gape. */
export function BeakMouth({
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
  surface?: SkinSurface; // which rendered skin to trace the socket ring onto (kit vs blended smooth/hybrid)
}): ReactElement | null {
  const built = useMemo(
    () => buildBeak(phenotype, f.idx, carves, recessed, surface),
    [phenotype, f.idx, carves, recessed, surface],
  );

  const bill = useMemo(() => {
    // a bill's colour: yellow-orange, slate-black or pale horn, per creature — a turtle's beak is a
    // dark horn sheath (pale, it read as a tusk)
    return phenotype.nodes.some((n) => n.terminal === 'carapace') ? 0x2e2a22 : billColor(phenotype.genomeRef.seed);
  }, [phenotype]);
  const mats = useMemo(() => {
    // glossy keratin (nudged a touch toward the body tone); the lower mandible a shade darker
    const horn = new THREE.Color(bill).lerp(new THREE.Color(dark), 0.12);
    const hornLo = new THREE.Color(bill).lerp(new THREE.Color(dark), 0.28);
    const cere = new THREE.Color(dark).lerp(new THREE.Color(0x33201a), 0.45);
    return {
      upper: new THREE.MeshStandardMaterial({ color: horn, roughness: 0.38 }),
      lower: new THREE.MeshStandardMaterial({ color: hornLo, roughness: 0.42 }),
      // (a hooked bill's colour is painted along it; its lower mandible is the bill's blue-grey)
      upperPainted: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.34 }),
      lowerSlate: new THREE.MeshStandardMaterial({ color: 0x5f6776, roughness: 0.4 }),
      cere: new THREE.MeshStandardMaterial({ color: cere, roughness: 0.62 }),
      interior: new THREE.MeshStandardMaterial({ color: INTERIOR, roughness: 0.3, side: THREE.DoubleSide }),
    };
  }, [dark, bill]);

  // dispose per lifetime: the per-creature geometries turn over with `built`, but the materials
  // must NOT be disposed on every phenotype swap while still in use
  useEffect(
    () => () => {
      if (built) {
        built.collar.dispose();
        built.upper.dispose();
        built.lower.dispose();
        built.interior.dispose();
      }
    },
    [built],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  if (!built) return null;
  return (
    <group>
      {/* (the cere ring is built — it anchors the socket — but no longer drawn: around a bill's broad
          root it read as a hoop) */}
      <mesh geometry={built.interior} material={mats.interior} />
      <mesh geometry={built.upper} material={built.hooked ? mats.upperPainted : mats.upper} castShadow />
      <mesh geometry={built.lower} material={built.hooked ? mats.lowerSlate : mats.lower} castShadow />
    </group>
  );
}

/** a bill this low in the beak band (its style position) is a stout, hooked one: a hawk's, a parrot's */
const HOOKED_BILL = 0.4;
const CERE = new THREE.Color(0xe8b830);
// (dark horn, slate to black at the hook: a paler blue-grey shone like steel, a silver blade)
const BILL_GREY = new THREE.Color(0x4c535e);
const BILL_TIP = new THREE.Color(0x1d1f23);
/** a hooked bill's width against its depth */
const HOOKED_WIDTH = 0.55;
/** …and a bird's, where it leaves the face: near as wide as it is deep */
export const HOOKED_ROOT_WIDTH = 0.9;
/** how far a bird's hooked bill is pitched up off the head's forward before it hooks down (rad) */
export const HOOKED_PITCH = 0.3;
/** how far a shut slim bill's lower mandible tucks its tip inside the upper's underside (× the mouth's radius) */
export const SLIM_SHUT = 0.04;
/** a shut slim (songbird's) bill's width against its depth: a finch's cone, not a blade on edge */
export const SLIM_WIDTH = 0.8;
/**
 * a flightless bird's broad flat bill: its root's half-width (× the mouth's radius), its depth (× its
 * width) and how much of that it loses by its tip, how far its tip droops, its length, and the rings along
 * it and round it. (At a depth of 0.42 its root was a fifth of the head's height: a card stuck on the face,
 * not a bill growing out of it; deep at its root and thin at its tip, it is an ostrich's.)
 */
export const BROAD_BILL = { root: 0.6, depth: 0.62, hook: 0.25, len: 2.25, taper: 0.55, rings: 17, radial: 16 };

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Draw back under the skin every vertex of a swept tube whose ring's spine point is inside the body
 * (`spine` in world space, the geometry node-relative to `o`), by bisection toward that spine point.
 *
 * @param geo - The tube.
 * @param spine - Its spine, in world space.
 * @param o - The node it is relative to.
 * @param f - The field's primitives.
 * @param carves - The cavities.
 * @param radial - Whether the body is radial.
 * @param r - The tube's radius.
 */
function sinkRoot(geo: THREE.BufferGeometry, spine: readonly Vec3[], o: Vec3, f: ReturnType<typeof buildFieldPrims>, carves: readonly Carve[], radial: number, r: number): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const below = -0.02 * r;
  let moved = false;
  for (let i = 0; i < spine.length; i++) {
    const s = spine[i];
    if (fieldAtCarved(f, carves, s[0], s[1], s[2]) > below) break; // the spine is out: the rest is bill
    for (let j = 0; j < radial; j++) {
      const k = i * radial + j;
      const v: Vec3 = [pos.getX(k) + o[0], pos.getY(k) + o[1], pos.getZ(k) + o[2]];
      if (fieldAtCarved(f, carves, v[0], v[1], v[2]) <= below) continue;
      let lo = 0, hi = 1; // lo: inside (the spine point), hi: outside (the vertex)
      for (let it = 0; it < 12; it++) {
        const t = (lo + hi) / 2;
        const d = fieldAtCarved(f, carves, s[0] + (v[0] - s[0]) * t, s[1] + (v[1] - s[1]) * t, s[2] + (v[2] - s[2]) * t);
        if (d <= below) lo = t;
        else hi = t;
      }
      pos.setXYZ(k, s[0] + (v[0] - s[0]) * lo - o[0], s[1] + (v[1] - s[1]) * lo - o[1], s[2] + (v[2] - s[2]) * lo - o[2]);
      moved = true;
    }
  }
  if (moved) {
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
}

/**
 * how far along a spine (0 at its root, 1 at its tip) it leaves the skin
 *
 * @param f - The field's primitives.
 * @param carves - The cavities.
 * @param spine - The spine.
 */
function emergence(f: ReturnType<typeof buildFieldPrims>, carves: readonly Carve[], spine: readonly Vec3[]): number {
  let prev = fieldAtCarved(f, carves, spine[0][0], spine[0][1], spine[0][2]);
  if (prev > 0) return 0;
  for (let i = 1; i < spine.length; i++) {
    const d = fieldAtCarved(f, carves, spine[i][0], spine[i][1], spine[i][2]);
    if (d > 0) return (i - 1 + prev / (prev - d)) / (spine.length - 1);
    prev = d;
  }
  return 1;
}

function meanP(samples: readonly MouthSample[]): Vec3 {
  const c: Vec3 = [0, 0, 0];
  for (const s of samples) {
    c[0] += s.p[0];
    c[1] += s.p[1];
    c[2] += s.p[2];
  }
  const n = Math.max(1, samples.length);
  return [c[0] / n, c[1] / n, c[2] / n];
}

