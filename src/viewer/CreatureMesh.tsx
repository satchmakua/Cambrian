/**
 * Renders a Phenotype and gives it life (DESIGN §6.3/§6.4, M5 motion).
 *
 * The body is a capsule-union skinned with the shared countershaded material, plus
 * features (eyes, mouth, feet, claws, fins), in the rest pose grow() produced. Given a rig (rig.ts:
 * the valley's bodies, and the breeder's on a smooth skin) the smooth skin is bound to its skeleton
 * and every feature rides its node's bone, so the body moves with its gait; the capsule kit stays in
 * the rest pose. Pure viewer concern either way: grow() stays static and deterministic.
 */
import { type ReactElement, useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame, createPortal } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FlightContext } from './flight';
import { blinkAt, LidContext } from './eyelids';
import { legBearer, pointedLegs, type Phenotype } from '../engine/grow';
import { unitHash } from '../engine/rng';
import { buildMeshData, type MeshFeature } from './meshData';
import { dorsalSpikeGeometry, scutePlan, scuteGeometries, TAIL_STING } from './scutes';
import { eyeVariant, earVariant } from './partStyles';
import { earGeometry, lowEar } from './ear';
import { EAR_BACK, EAR_OUT, EAR_UP, EarContext, LID_NARROW, LID_WIDE } from './expression';
import { Mouth } from './mouths';
import type { Carve } from './bodyField';
import type { SkinSurface } from './mouthLine';
import { makeCreatureMaterial } from './creatureMaterial';
import { bareOf, clawedHandGeometry, footPlanOf, hoofGeometry, isHindFoot, isTheropod, lastLinkOf, ratLike, shaggyPlumage, skinPartWeights, toedFootGeometry, TALONED, type FootPlan } from './feet';
import { shankColor } from './keratin';
import { buildSmoothGeometry, buildShellGeometry, shellScutes, type SkinQuality } from './smoothSkin';
import { buildFeatheredWing, buildFoldedMembraneWing, buildMembraneWing, buildSpreadFeatheredWing, buildTailFan, conformSteps, conformToSurface, shortWingLie, WING_BONE_SHADE, MEMBRANE_SHADE, buildFin, finChord, finCutOf, finGirth, finKindOf, finScaleOf, finSeat, longWingFold, trunkGirth, wingCarriage, wingOpenSpan, wingShoulder, LONG_WING, MEMBRANE_FOLD, foldedSpan, restingFold, tailFanDroop, type FinBuild, type TailRump, type TailPart } from './wings';
import { ensureSkinWeights, flightLevel, type RigInstance } from './rig';
import { fieldAt, projectToSurface, qRotateV } from './bodyField';
import { ommatidiaMaps } from './ommatidia';
import { BROW_TILT, bulgingEye, COMPOUND_DEPTH, eyeClearings, eyeSeat, eyeTilt, FEELER_KNOB, FEELER_SPOT, feelerTip, isOcellus, isSwimmer } from './eyeSeat';
import { coatBelly, coatDark, coatFin, coatMain, coatPattern, srgbHSL } from './palette';
import { browRidgeGeometry, dappled, faceMaskOf, headMaskOf, isApe } from './face';
import { apeFootGeometry, fistGeometry } from './apeLimbs';
import { clawGeometry, wristQuat } from './claw';
import { hornGeometry, HORN_LEN, type HornReach } from './horn';
import type { Vec3 } from '../engine/genome';
import { shardGeometry } from './shards';
import { crystalStones, cullCovered, type Plane } from './facets';
import { quillGeometry } from './quills';
import { whiskerFan, whiskerStretch } from './whiskers';
import { frillGeometry, frillPlan } from './frill';
import { getGeometry, retainGeometry, releaseGeometry, hasGeometry } from './geometryCache';
import { drawnMouths, mouthCarves, surfacePrims } from './mouthLine';
import { SHORT_WING_SEAT } from './wings';
import { gillCoverFlap, gillCutOf, gillGeometry, gillMarks, gillRadiusOf, gillSlits } from './gills';
import type { SkinMode } from '../ui/store';

const UP = new THREE.Vector3(0, 1, 0);

// Curated iris palette: [hue, sat, light], weighted so warm animal eyes (amber/gold/green/copper)
// are common and striking colours (blue/red/violet/pale) are a rarer accent. Deterministic per
// creature so a seed always regrows the same eyes.
const IRIS_PALETTE: [number, number, number, number][] = [
  // weight, hue, sat, light
  [5, 0.09, 0.9, 0.34], // amber
  [5, 0.13, 0.85, 0.4], // gold
  [4, 0.28, 0.6, 0.3], // green
  [3, 0.07, 0.95, 0.3], // copper/orange
  [3, 0.15, 0.55, 0.5], // pale yellow
  [2, 0.55, 0.75, 0.4], // ice blue
  [1.4, 0.62, 0.85, 0.32], // deep blue
  [1.2, 0.98, 0.8, 0.32], // blood red
  [1, 0.78, 0.55, 0.34], // violet
  [1, 0.07, 0.3, 0.015], // near-black (lightness is linear: see NATURAL_IRIS)
];
// An animal's eye (round or beady) is one of the natural colours: dark brown above all (most mammals'
// and most birds'), amber, hazel, gold, a cat's green, a rare pale blue; never the accents above (a
// violet- or blood-eyed dog read as a toy, or a demon). An alien's glowing eye keeps the full palette.
const NATURAL_IRIS: [number, number, number, number][] = [
  // weight, hue, sat, light
  [6, 0.07, 0.6, 0.16], // dark brown
  [4, 0.08, 0.7, 0.24], // brown
  [4, 0.09, 0.9, 0.34], // amber
  [2, 0.11, 0.55, 0.3], // hazel
  [2, 0.13, 0.85, 0.4], // gold
  [1.5, 0.27, 0.55, 0.3], // green
  [1, 0.55, 0.6, 0.45], // pale blue
  // (the colour's lightness is LINEAR, as three.js's setHSL takes it: a grey of 0.1 was #595959 on
  // screen, every dark-eyed dog, deer, bear and ostrich wearing a grey ball bearing)
  [1.5, 0.07, 0.45, 0.035], // near-black: the darkest brown
];
/**
 * An iris color for a creature, by a hash of its seed: a natural eye's swatches (browns, ambers, hazels) or a
 * wider palette.
 *
 * @param seed - The creature's seed.
 * @param natural - Whether to keep to natural colors.
 * @returns The color, as a hex number.
 */
export function irisFor(seed: number, natural = false): number {
  const palette = natural ? NATURAL_IRIS : IRIS_PALETTE;
  const total = palette.reduce((t, e) => t + e[0], 0);
  // two independent hashes: one picks the swatch, one jitters hue/sat a touch for within-type variety
  let r = unitHash(seed, 0x1e5) * total;
  let e = palette[0];
  for (const c of palette) {
    r -= c[0];
    if (r <= 0) { e = c; break; }
  }
  const j = (unitHash(seed, 0x2e5) - 0.5) * 0.05;
  return new THREE.Color().setHSL((e[1] + j + 1) % 1, e[2], e[3]).getHex();
}

// stable empty carve list for the capsule kit — the mouth builds must trace the PRISTINE surface
// when the carved one isn't rendered (a lip traced onto an invisible cavity is a buried lip)
const NO_CARVES: readonly Carve[] = [];

// Dev/headless: ?hide=mouth,eye,… suppresses feature types — for bisecting a rendering artefact.
const DEV_HIDE: ReadonlySet<string> =
  import.meta.env?.DEV && typeof location !== 'undefined'
    ? new Set((new URLSearchParams(location.search).get('hide') ?? '').split(',').filter(Boolean))
    : new Set();

/**
 * Bake an `aBodyPos` attribute = `matrix · localVertex` (the vertex's rest-pose body position).
 * Also zero-fills `aFlesh` — only the carved smooth skin has real mouth-cavity weights, but the
 * extended material reads the attribute on every body geometry, so it must always exist.
 *
 * @param geo - The geometry, given the attributes.
 * @param matrix - The rest pose's transform.
 */
function bakeBodyPos(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const arr = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    arr[i * 3] = v.x;
    arr[i * 3 + 1] = v.y;
    arr[i * 3 + 2] = v.z;
  }
  geo.setAttribute('aBodyPos', new THREE.BufferAttribute(arr, 3));
  geo.setAttribute('aFlesh', new THREE.BufferAttribute(new Float32Array(pos.count), 1));
  geo.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(pos.count).fill(1), 1));
}

/** How much of a creature is drawn: everything, a lighter cut of its features, or its silhouette alone. */
export type Detail = 'full' | 'lite' | 'none';

/**
 * The geometry cache's key for a skin (the World's skin scheduler builds ahead under the same key).
 *
 * @param full - Whether the skin is the hybrid one, which meshes the parts too.
 * @param quality - Its fineness.
 * @param carved - Whether its mouth is carved.
 * @returns The key.
 */
export const skinKey = (full: boolean, quality: SkinQuality, carved = true): string => `${full ? 'hybrid' : 'smooth'}:${quality}${carved ? '' : ':intact'}`;

function buildSkin(phenotype: Phenotype, full: boolean, carves: readonly Carve[], quality: SkinQuality): THREE.BufferGeometry {
  const g = buildSmoothGeometry(phenotype, full, carves, quality);
  // a crystal beast is cut stones — its trunk, its head (cut at its mouth), every link of its legs — drawn
  // beside its skin (facets.ts crystalStones), and the skin they enclose is never drawn: unseen, and inside the
  // head's stone it would fill the mouth's cut
  if (phenotype.genomeRef.covering.type === 'crystal') {
    const stones = crystalStones(phenotype, g);
    g.userData.gem = stones;
    if (stones) cullCovered(g, stones.userData.solids as Plane[][]);
  }
  // smooth mesh is untransformed, so its local position *is* the body-space coord (M17)
  g.setAttribute('aBodyPos', (g.getAttribute('position') as THREE.BufferAttribute).clone());
  bakeLegs(g, phenotype);
  return g;
}

/**
 * The leg gate (aLeg) for a body geometry with baked aBodyPos (skinPartWeights); a geometry without
 * it reads 0 in the shader. (Baked only for bodies with bare parts, a cat's legs wore their spots full
 * strength down to the paw, which — leg through and through — wore them faded: a dark spot cut off
 * square at the wrist on every leg, the top of a sock.)
 *
 * @param g - The body geometry.
 * @param phenotype - The grown body.
 */
function bakeLegs(g: THREE.BufferGeometry, phenotype: Phenotype): void {
  const bp = g.getAttribute('aBodyPos') as THREE.BufferAttribute | undefined;
  if (!bp) return;
  const w = skinPartWeights(phenotype, bp.array, bp.count);
  if (w) g.setAttribute('aLeg', new THREE.BufferAttribute(w, 1));
}

/**
 * The geometry cache's key for a carapace shell (turtle, crab, beetle) at a fineness.
 *
 * @param quality - Its fineness.
 * @returns The key.
 */
export const shellKey = (quality: SkinQuality): string => `shell:${quality}`;

const hasCarapace = (phenotype: Phenotype) => phenotype.nodes.some((n) => n.terminal === 'carapace');

/**
 * A creature's carapace shell, built once per fineness and shared (an empty geometry where the body
 * gives the shell nothing to cover).
 *
 * @param phenotype - The grown body.
 * @param quality - Its fineness.
 * @returns The shell.
 */
function shellGeometry(phenotype: Phenotype, quality: SkinQuality): THREE.BufferGeometry {
  return getGeometry(phenotype, shellKey(quality), () => {
    const g = buildShellGeometry(phenotype, quality);
    if (!g) return new THREE.BufferGeometry();
    g.setAttribute('aBodyPos', (g.getAttribute('position') as THREE.BufferAttribute).clone());
    return g;
  });
}

/**
 * The fineness of a carapace shell that is already built — the asked one, else any — or null. (The
 * World's stand-in kit draws a shell only if one is; it never builds one inside a render.)
 *
 * @param phenotype - The grown body.
 * @param quality - The fineness asked for.
 * @returns The fineness, or null.
 */
export function builtShell(phenotype: Phenotype, quality: SkinQuality): SkinQuality | null {
  return ([quality, 'far', 'low', 'high'] as const).find((q) => hasGeometry(phenotype, shellKey(q))) ?? null;
}

/**
 * A creature is drawn whole or not at all: while one of its shader programs is still being built its
 * other parts wait with it (programs.ts guardDraws) — eyes and claws do not hang in the air where its
 * skin is about to be.
 */
const DRAW_WHOLE = { drawWhole: true };

/**
 * Build (and cache) everything a creature's smooth skin needs, ahead of mounting it — the World
 * schedules these within a time budget each frame, so a burst of new genomes never stalls rendering.
 * Same keys and builders as CreatureMesh, which then finds it all ready: the surface, its carapace
 * shell where it has one, and (`rigged`) the skin weights that bind the surface to a skeleton —
 * between them a third to a half again of the surface's own cost, which a render used to pay.
 *
 * @param phenotype - The grown body.
 * @param mode - Which skin.
 * @param quality - Its fineness.
 * @param carved - Whether its mouth is carved.
 * @param rigged - Whether to build its skin weights too.
 */
export function prebuildSkin(phenotype: Phenotype, mode: 'smooth' | 'hybrid', quality: SkinQuality, carved = true, rigged = false): void {
  const full = mode === 'hybrid';
  const geo = getGeometry(phenotype, skinKey(full, quality, carved), () =>
    buildSkin(phenotype, full, carved ? mouthCarves(phenotype) : NO_CARVES, quality),
  );
  if (rigged) ensureSkinWeights(geo, phenotype);
  if (hasCarapace(phenotype)) shellGeometry(phenotype, quality);
}

/**
 * A creature's body, drawn: its skin in the chosen mode, its features and eyes, and its coat, posed by a rig
 * when it has one.
 */
export function CreatureMesh({
  phenotype,
  skinMode = 'capsules',
  quality = 'high',
  rig = null,
  detail = 'full',
  carved = true,
  fur = false,
  lazyShell = false,
}: {
  phenotype: Phenotype;
  skinMode?: SkinMode;
  quality?: SkinQuality;
  /**
   * level of detail (World): 'full' everything · 'lite' drops tiny features (teeth/mouth parts, toes,
   * whiskers, gills) and simplifies eyes · 'none' keeps only silhouette parts (wings, fins, horns, crests)
   */
  detail?: Detail;
  /**
   * an animation rig (World): the smooth skin becomes a SkinnedMesh on its skeleton and every
   * feature rides its node's bone. Ignored by the capsule kit.
   */
  rig?: RigInstance | null;
  /**
   * carve the mouth cavity into the smooth skin (the rest pose). An articulated jaw (World) wants
   * intact skin: the static cavity would show beneath a mouth that closes.
   */
  carved?: boolean;
  /**
   * shell fur over a furred coat (close-up views: a dozen extra passes of the body): how many
   * shells — `true` for the full pile, 0 or `false` for the painted coat alone
   */
  fur?: boolean | number;
  /**
   * draw the carapace shell only if one is already built, never build it in this render (the World's
   * stand-in kit: the scheduler builds the shell with the skin the body is waiting for)
   */
  lazyShell?: boolean;
}): ReactElement {
  const data = useMemo(() => buildMeshData(phenotype), [phenotype]);
  // a myriapod stands on the points of its legs: they are the last of each leg, kept at any distance
  // its legs are (dropped with the other claws, every leg ended in the air)
  const pointed = useMemo(() => pointedLegs(phenotype.genomeRef), [phenotype]);
  const pal = phenotype.genomeRef.palette;
  const cov = phenotype.genomeRef.covering;
  const seed = phenotype.genomeRef.seed;

  const face = useMemo(() => faceMaskOf(phenotype), [phenotype]);
  const headMask = useMemo(() => headMaskOf(phenotype), [phenotype]);
  // (a flightless bird — an ostrich, an emu, not a theropod — wears shaggy plumes: see shaggyPlumage)
  const shaggy = useMemo(() => shaggyPlumage(phenotype), [phenotype]);
  // (a fawn's dapples: see dappled)
  const dapple = useMemo(() => dappled(phenotype), [phenotype]);
  const bodyMat = useMemo(() => makeCreatureMaterial(pal, cov, seed, bareOf(phenotype)?.bare ?? null, null, face, 0, headMask, false, shaggy, null, dapple), [pal, cov, seed, phenotype, face, headMask, shaggy, dapple]);
  useEffect(() => () => bodyMat.dispose(), [bodyMat]);
  // a crystal's smooth skin is cut into faces (buildSkin), and its material cuts none of its own
  const cutMat = useMemo(() => (cov.type === 'crystal' ? makeCreatureMaterial(pal, cov, seed, bareOf(phenotype)?.bare ?? null, null, face, 0, headMask, true) : null), [pal, cov, seed, phenotype, face, headMask]);
  useEffect(() => () => cutMat?.dispose(), [cutMat]);
  const skinMat = cutMat ?? bodyMat;
  // fur: a pile scaled to the creature, FUR_SHELLS heights deep — and a flightless bird's shaggy plumes, longer
  // and coarser (drawn on the skin alone, its plumage was a smooth suede). Drawn in ONE pass: a single layer
  // at the pile's top whose pixels each march down through those heights to the first strand on their line
  // of sight (creatureMaterial's FUR_PILE). It was a shell a height, the body drawn twelve times over, each
  // pixel of each paying for the coat and the light: a furred animal filling the screen cost a laptop's
  // integrated graphics five times its frame without fur.
  const furMats = useMemo(() => {
    const shells = fur === true ? FUR_SHELLS : Math.max(0, Math.round(Number(fur) || 0));
    if (!shells || (cov.type !== 'fur' && !shaggy) || skinMode === 'capsules') return [];
    const len = pileLength(phenotype) * (shaggy ? PLUME_LEN : 1);
    const bare = bareOf(phenotype)?.bare ?? null;
    const eyes = eyeClearings(phenotype, data.features);
    return [makeCreatureMaterial(pal, cov, seed, bare, { h: 1, len, density: 3.2 / len, eyes, pile: shells }, face, 0, headMask, false, shaggy, null, dapple)];
  }, [fur, cov, skinMode, phenotype, pal, seed, data, face, headMask, shaggy, dapple]);
  useEffect(() => () => furMats.forEach((m) => m.dispose()), [furMats]);

  const showSmooth = skinMode !== 'capsules';
  const full = skinMode === 'hybrid'; // hybrid meshes every part; smooth just the locomotor body

  // mouth overhaul: the cavity carves — subtracted from the smooth skin so the maw is a true
  // recess, and shared with the mouth builds so lips/teeth land on the same carved rim.
  const carves = useMemo(() => (carved ? mouthCarves(phenotype) : NO_CARVES), [phenotype, carved]);

  // M15: one organic surface over the node field, built once (only when toggled on). The
  // smooth body is static, so motion is paused while it's shown (re-meshing per frame is dear).
  // Shared through the geometry cache: the Studio shows one creature in five viewports at once.
  const smoothKey = skinKey(full, quality, carved);
  const smoothGeo = useMemo(() => {
    if (!showSmooth) return null;
    return getGeometry(phenotype, smoothKey, () => buildSkin(phenotype, full, carves, quality));
  }, [showSmooth, full, phenotype, carves, quality, smoothKey]);
  useEffect(() => {
    if (!smoothGeo) return;
    retainGeometry(phenotype, smoothKey);
    return () => releaseGeometry(phenotype, smoothKey);
  }, [smoothGeo, phenotype, smoothKey]);
  // a conforming carapace shell (turtle / crab), built from the trunk's own field — shared + cached
  // like the skin. Drawn in every skin mode: it is a separate solid, not part of the body field.
  const hasShell = useMemo(() => hasCarapace(phenotype), [phenotype]);
  // (a World body still waiting for its first skin draws its kit bare-backed for those few frames:
  // building a shell here stalled the render that mounted it — 7 ms, 27 at the worst — and where the
  // skin then came at another fineness, that shell was thrown away and later built again)
  const shellQ = useMemo(() => (!hasShell ? null : lazyShell ? builtShell(phenotype, quality) : quality), [hasShell, lazyShell, phenotype, quality]);
  const shellGeo = useMemo(() => (shellQ ? shellGeometry(phenotype, shellQ) : null), [shellQ, phenotype]);
  useEffect(() => {
    if (!shellGeo || !shellQ) return;
    const key = shellKey(shellQ);
    retainGeometry(phenotype, key);
    return () => releaseGeometry(phenotype, key);
  }, [shellGeo, phenotype, shellQ]);
  // the shell wears hard scutes: plates (turtle) or the body's own chitin (crab), with a bold
  // reticulate seam pattern. A turtle's is a darker, browner horn than the leathery skin that comes
  // out from under it — in the body's own tone the dome had no edge and the scutes ran on over the
  // head and legs.
  const shellMat = useMemo(() => {
    if (!hasShell) return null;
    const crab = cov.type === 'chitin';
    // a BEETLE's wing-cases (a chitin shell over an arthropod's abdomen) wear the body's own coat and
    // markings — a ladybird's spots, a tiger beetle's bands — glossier, split by the dark seam where
    // the two cases meet; a crab's carapace keeps its seamed plates
    if (crab && tagmata(phenotype)) {
      return makeCreatureMaterial(pal, { ...cov, sheen: Math.min(1, cov.sheen + 0.15) }, seed ^ 0x5e11, null, null, null, trunkGirth(phenotype) * 0.07);
    }
    const hueA = crab ? pal.hueA : pal.hueA + (0.09 - pal.hueA) * 0.45;
    const shellPal = crab
      ? { ...pal, light: pal.light * 0.82, sat: pal.sat * 0.9, hueB: pal.hueA }
      : { ...pal, hueA, hueB: hueA - 0.02, light: pal.light * 0.66, sat: pal.sat * 0.85 };
    const shellCov = {
      ...cov,
      type: cov.type === 'chitin' ? ('chitin' as const) : ('plates' as const),
      pattern: 'reticulate' as const,
      patternScale: 2.4,
      patternContrast: 0.55,
    };
    // (a tortoise's horn shell is seamed in its own rows of scutes — smoothSkin shellScutes — not a random net)
    return makeCreatureMaterial(shellPal, shellCov, seed ^ 0x5e11, null, null, null, 0, null, false, false, crab ? null : shellScutes(phenotype));
  }, [hasShell, pal, cov, seed, phenotype]);
  useEffect(() => () => shellMat?.dispose(), [shellMat]);

  const footColor = useMemo(
    () => coatDark(pal).getHex(),
    [pal],
  );
  const finColor = useMemo(() => coatFin(pal).getHex(), [pal]);
  // Iris color — deterministic per creature (from its seed), drawn from a curated eye palette rather
  // than tied to the body hue (which gave every animal an eye a shade off its own coat). Warm animal
  // colors dominate; striking blues/reds/violets appear as a minority, so eye colour is a real point
  // of variety without every creature reading as a clown.
  // (an ape's eyes are a warm dark brown — the curated palette's yellow-greens read as a cat's)
  // (an animal's eye — round or beady — is a natural colour; an alien's glowing one may be any)
  const animalEye = useMemo(() => {
    const eye = data.features.find((f) => f.type === 'eye');
    const v = eye ? eyeVariant(eye.style) : 'round';
    return v === 'round' || v === 'beady';
  }, [data]);
  const irisColor = useMemo(
    () => (isApe(phenotype) ? new THREE.Color().setHSL(0.07 + 0.03 * unitHash(seed, 0xa9e), 0.55, 0.12).getHex() : irisFor(seed, animalEye)),
    [seed, phenotype, animalEye],
  );

  // base capsule transforms for the initial (pre-animation) frame
  const baseCaps = useMemo(() => {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const q = new THREE.Quaternion();
    return data.edges.map((e) => {
      a.fromArray(data.nodes[e.a].pos);
      b.fromArray(data.nodes[e.b].pos);
      dir.subVectors(b, a);
      const len = Math.max(dir.length(), 1e-3);
      dir.divideScalar(len);
      q.setFromUnitVectors(UP, dir);
      return {
        len,
        pos: [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2] as [number, number, number],
        quat: [q.x, q.y, q.z, q.w] as [number, number, number, number],
      };
    });
  }, [data]);

  // M17: body geometries with a baked `aBodyPos` attribute (the vertex's rest-pose / body-space
  // position) so the covering shader can weld the texture to the skin even as the mesh animates.
  const sphereGeos = useMemo(() => {
    const m = new THREE.Matrix4();
    const rs = new THREE.Matrix4();
    const zero = new THREE.Vector3();
    const qq = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    return data.bodySpheres.map((i) => {
      const n = data.nodes[i];
      const g = new THREE.SphereGeometry(n.radius, 18, 14);
      // an anisotropic node (a shaped head, a flat body) bakes its local-frame ellipsoid scale +
      // orientation into the sphere, so the silhouette reads as a wedge/dome/slab — not a round ball.
      // Baked before aBodyPos so the covering shader still welds to the deformed rest surface.
      if (n.scale && n.quat) {
        g.applyMatrix4(rs.compose(zero, qq.fromArray(n.quat), sc.fromArray(n.scale)));
      }
      const p = n.pos;
      bakeBodyPos(g, m.makeTranslation(p[0], p[1], p[2]));
      bakeLegs(g, phenotype);
      return g;
    });
  }, [data, phenotype]);
  const capsuleGeos = useMemo(() => {
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const qq = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    return data.edges.map((e, k) => {
      const g = new THREE.CapsuleGeometry(e.radius, baseCaps[k].len, 6, 14);
      bakeBodyPos(g, m.compose(p.fromArray(baseCaps[k].pos), qq.fromArray(baseCaps[k].quat), one));
      bakeLegs(g, phenotype);
      return g;
    });
  }, [data, baseCaps, phenotype]);
  // The kit is ONE merged mesh — it is ~20–60 parts, and as separate meshes it cost a draw call each
  // (the World's fallback while smooth skins build).
  const kitGeo = useMemo(() => {
    // (a smooth skin replaces the kit)
    if (showSmooth) return null;
    const parts: THREE.BufferGeometry[] = [];
    data.bodySpheres.forEach((i, k) => {
      const g = sphereGeos[k].clone();
      g.translate(data.nodes[i].pos[0], data.nodes[i].pos[1], data.nodes[i].pos[2]);
      parts.push(g);
    });
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const qq = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    data.edges.forEach((_e, k) => {
      const g = capsuleGeos[k].clone();
      g.applyMatrix4(m.compose(p.fromArray(baseCaps[k].pos), qq.fromArray(baseCaps[k].quat), one));
      parts.push(g);
    });
    if (parts.length === 0) return null;
    const merged = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    // (aLeg rides along from the parts)
    return merged;
  }, [showSmooth, data, sphereGeos, capsuleGeos, baseCaps]);
  useEffect(() => () => kitGeo?.dispose(), [kitGeo]);
  useEffect(
    () => () => {
      sphereGeos.forEach((g) => g.dispose());
      capsuleGeos.forEach((g) => g.dispose());
    },
    [sphereGeos, capsuleGeos],
  );

  // rigged (World): the shared smooth surface gains skin weights once, and each creature binds its own
  // skeleton to it. Bones are children of the skinned mesh ('attached' bind mode follows the actor).
  const rigged = !!rig && showSmooth && !!smoothGeo;
  // a feathered tail fan's coverts, on a rig (see tailCovertsGeometry)
  const coverts = useMemo(() => {
    if (!rigged) return null;
    const geo = tailCovertsGeometry(phenotype);
    return geo ? { geo, mat: new THREE.MeshPhysicalMaterial(TAIL_FAN_MAT) } : null;
  }, [rigged, phenotype]);
  useEffect(
    () => () => {
      coverts?.geo.dispose();
      coverts?.mat.dispose();
    },
    [coverts],
  );
  const skinned = useMemo(() => {
    if (!rigged || !rig || !smoothGeo) return null;
    ensureSkinWeights(smoothGeo, phenotype);
    const sm = new THREE.SkinnedMesh(smoothGeo, skinMat);
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.add(rig.root);
    sm.bind(rig.skeleton, new THREE.Matrix4());
    // fur shells ride the same skeleton (children with an identity transform, so 'attached' binding
    // sees the same world matrix)
    for (const m of furMats) {
      const sh = new THREE.SkinnedMesh(smoothGeo, m);
      sh.bind(rig.skeleton, new THREE.Matrix4());
      sm.add(sh);
    }
    // a crystal's stones ride the same skeleton, each rigidly on its own bone (facets.ts crystalStones: the
    // trunk's on its middle bone, the head's on the bone its eyes hang from, a leg link's on its upper joint's)
    const stones = smoothGeo.userData.gem as THREE.BufferGeometry | null | undefined;
    if (stones) {
      const st = new THREE.SkinnedMesh(stones, skinMat);
      st.castShadow = true;
      st.receiveShadow = true;
      st.bind(rig.skeleton, new THREE.Matrix4());
      sm.add(st);
    }
    // …and so do a tail fan's coverts, stretched from the rump's bone to the fan's (see tailCovertsGeometry)
    if (coverts) {
      const cv = new THREE.SkinnedMesh(coverts.geo, coverts.mat);
      cv.castShadow = true;
      cv.bind(rig.skeleton, new THREE.Matrix4());
      sm.add(cv);
    }
    return sm;
  }, [rigged, rig, smoothGeo, skinMat, phenotype, furMats, coverts]);
  useEffect(
    () => () => {
      if (skinned && rig) skinned.remove(rig.root);
    },
    [skinned, rig],
  );
  // the shell rides the trunk bone nearest its middle
  const shellMount = useMemo(() => {
    if (!rig || !shellGeo) return null;
    const shell = phenotype.nodes.findIndex((n) => n.terminal === 'carapace');
    const par = rig.template.parent[shell];
    // the shell geometry is in body space; inside the bone it is offset by the bone's REST position
    const at = par >= 0 ? phenotype.nodes[par].pos : [0, 0, 0];
    return { bone: par >= 0 ? rig.bones[par] : rig.root, at };
  }, [rig, shellGeo, phenotype]);

  // a crystal's cut stones (rigged, they ride the skeleton with the skin: see `skinned`)
  const gemGeo = showSmooth ? ((smoothGeo?.userData.gem ?? null) as THREE.BufferGeometry | null) : null;

  // an urchin's quills, one smooth cone each, root to point — all of them one mesh, kept at every
  // distance (they are its outline: without them it was a bare ball), riding the trunk
  // (dark at the root, paling toward the point — toward the coat's own light — each its own shade)
  const quillGeo = useMemo(() => quillGeometry(phenotype, detail === 'full' ? 8 : 5, coatDark(pal), coatMain(pal).lerp(new THREE.Color(1, 1, 1), 0.35)), [phenotype, detail, pal]);
  useEffect(() => () => quillGeo?.dispose(), [quillGeo]);
  const quillMount = useMemo(() => (rig && quillGeo ? { bone: rig.bones[0] ?? rig.root, at: phenotype.nodes[0].pos } : null), [rig, quillGeo, phenotype]);
  const quillNode = quillGeo ? (
    quillMount ? (
      createPortal(
        <mesh geometry={quillGeo} position={[-quillMount.at[0], -quillMount.at[1], -quillMount.at[2]]} castShadow>
          <meshStandardMaterial vertexColors roughness={0.38} metalness={0.05} />
        </mesh>,
        quillMount.bone,
      )
    ) : (
      <mesh geometry={quillGeo} castShadow>
        <meshStandardMaterial vertexColors roughness={0.38} metalness={0.05} />
      </mesh>
    )
  ) : null;

  // a crocodile's armour — rows of keeled scutes down the back and the crest of the tail — in the
  // skin's own material, each link's plates hung from that link (not drawn at a distance)
  const scuteSurface = showSmooth ? (full ? 'hybrid' : 'smooth') : 'kit';
  const armoured = detail !== 'none';
  const scutes = useMemo(
    () => (armoured ? scuteGeometries(phenotype, scutePlan(phenotype, scuteSurface)) : []),
    [phenotype, armoured, scuteSurface],
  );
  useEffect(() => () => scutes.forEach((s) => s.geo.dispose()), [scutes]);
  const scuteNodes = scutes.map((s, k) =>
    skinned && rig ? (
      <group key={`sc${k}`}>{createPortal(<mesh geometry={s.geo} material={bodyMat} castShadow />, rig.bones[s.node])}</group>
    ) : (
      <mesh key={`sc${k}`} geometry={s.geo} material={bodyMat} position={data.nodes[s.node].pos} castShadow />
    ),
  );

  const featureNodes = data.features.map((f, k) => {
    if (detail !== 'full' && !keepAt(detail, f, cov.type === 'crystal') && !(detail === 'lite' && pointed && f.type === 'claw' && f.kind === 'leg')) return null;
    if (DEV_HIDE.has(f.type)) return null;
    const el = detail === 'lite' && f.type === 'eye' ? (
      <LiteEye f={f} iris={irisColor} />
    ) : (
      <Feature
        f={f}
        footColor={footColor}
        finColor={finColor}
        irisColor={irisColor}
        skin={skinMat}
        phenotype={phenotype}
        carves={showSmooth ? carves : NO_CARVES}
        recessed={showSmooth && carves.length > 0}
        surface={showSmooth ? (full ? 'hybrid' : 'smooth') : 'kit'}
        quality={quality}
        lite={detail !== 'full'}
        fur={furMats}
        rigged={rigged}
      />
    );
    // rigged: the feature sits at its bone's origin (= its node at rest) and moves with it
    if (skinned && rig) return <group key={`f${k}`}>{createPortal(el, rig.bones[f.idx])}</group>;
    return (
      <group key={`f${k}`} position={data.nodes[f.idx].pos}>
        {el}
      </group>
    );
  });

  if (skinned && rig) {
    return (
      <group userData={DRAW_WHOLE}>
        <primitive object={skinned} />
        {shellGeo && shellMat && shellMount &&
          createPortal(
            <mesh geometry={shellGeo} material={shellMat} position={[-shellMount.at[0], -shellMount.at[1], -shellMount.at[2]]} castShadow />,
            shellMount.bone,
          )}
        {featureNodes}
        {scuteNodes}
        {quillNode}
      </group>
    );
  }

  return (
    <group userData={DRAW_WHOLE}>
      {showSmooth && smoothGeo ? (
        // M15: a single welded organic surface replaces the capsule kit
        <>
          <mesh geometry={smoothGeo} material={skinMat} castShadow receiveShadow />
          {gemGeo && <mesh geometry={gemGeo} material={skinMat} castShadow receiveShadow />}
          {furMats.map((m, i) => (
            <mesh key={`fur${i}`} geometry={smoothGeo} material={m} receiveShadow />
          ))}
        </>
      ) : kitGeo ? (
        <mesh geometry={kitGeo} material={bodyMat} castShadow receiveShadow />
      ) : null}
      {shellGeo && shellMat && <mesh geometry={shellGeo} material={shellMat} castShadow receiveShadow />}
      {featureNodes}
      {scuteNodes}
      {quillNode}
    </group>
  );
}

// --- level of detail ----------------------------------------------------------------------------

/**
 * Which features survive a reduced level of detail: the silhouette parts always (a wing, a fin, a
 * horn reads from across the meadow); at 'lite' also the eyes (simplified), ears, pincers and tail
 * weapons. Teeth/lips, toes, whiskers and gill slits are sub-pixel at a distance — dropped.
 *
 * @param detail - The level of detail.
 * @param f - The feature.
 * @param crystal - Whether the body is crystal.
 * @returns True when it is kept.
 */
function keepAt(detail: Detail, f: MeshFeature, crystal = false): boolean {
  // (a crystal body's back spines are its shards: as much its outline as a horn is)
  const silhouette = f.type === 'fin' || f.type === 'crest' || (f.type === 'claw' && (f.kind === 'horn' || (crystal && f.kind === 'spine')));
  if (detail === 'none') return silhouette;
  return silhouette || f.type === 'eye' || f.type === 'ear' || f.type === 'pincer' || f.type === 'club' || f.type === 'barb';
}

/** a shaggy bird's plumes against a pelt's pile (× its length) */
const PLUME_LEN = 2.2;
/**
 * a coat's pile, ×the creature's length — and at most ×its trunk's girth: a long slim body (a weasel's)
 * wears a short dense pile (scaled by length alone, its coat was the shaggiest of any, a sixth of its
 * girth deep: seen from the front, a ball of fur twice the width of its head)
 */
const PILE_PER_SIZE = 0.0095;
const PILE_PER_GIRTH = 0.1;
/**
 * How long a creature's coat's pile is: in proportion to its size, and no more than a share of its trunk's
 * girth.
 *
 * @param p - The grown body.
 * @returns The length, in bu.
 */
export function pileLength(p: Phenotype): number {
  const { min, max } = p.bounds;
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  let girth = 0;
  for (const n of p.nodes) if (n.kind === 'spine' && (n.segment ?? 0) === 0) girth = Math.max(girth, n.radius * Math.min(n.scale?.[0] ?? 1, n.scale?.[1] ?? 1));
  const len = girth > 0 ? Math.min(size * PILE_PER_SIZE, girth * PILE_PER_GIRTH) : size * PILE_PER_SIZE;
  return Math.min(0.08, Math.max(0.022, len));
}
/** layers of shell fur in the close-up views */
const FUR_SHELLS = 12;

const LITE_BALL = new THREE.SphereGeometry(1, 10, 8);
/**
 * How much of the studio's light an animal's eye mirrors. The studio's environment is a room of big
 * bright panels — an overhead softbox ten wide — and a glossy dark-brown iris mirrored them three times
 * brighter than its own colour: every dog's, deer's and ostrich's eye was a grey ball bearing, every
 * bear's a glossy doll's bead. Dimmed, the iris shows through and the sharp catch-light is the glint.
 */
export const EYE_ENV = 0.3;
const LITE_DARK = new THREE.MeshStandardMaterial({ color: 0x0b0a0c, roughness: 0.15, envMapIntensity: EYE_ENV });

/** A two-mesh eye for mid-distance: a glossy dark ball and an iris cap. */
function LiteEye({ f, iris }: { f: MeshFeature; iris: number }) {
  const r = Math.max(f.radius, 0.06);
  return (
    <group quaternion={f.quat}>
      <mesh geometry={LITE_BALL} material={LITE_DARK} scale={r * 0.9} />
      <mesh geometry={LITE_BALL} position={[0, 0, r * 0.7]} scale={[r * 0.6, r * 0.6, r * 0.2]}>
        <meshStandardMaterial color={iris} roughness={0.2} envMapIntensity={EYE_ENV} />
      </mesh>
    </group>
  );
}

// Features render at the local origin of their (animated) parent group.
function Feature({
  f,
  footColor,
  finColor,
  irisColor,
  skin,
  phenotype,
  carves,
  recessed,
  surface,
  quality = 'high',
  lite = false,
  fur = NO_FUR,
  rigged = false,
}: {
  f: MeshFeature;
  footColor: number;
  finColor: number;
  irisColor: number;
  skin: THREE.Material;
  phenotype: Phenotype;
  carves: readonly Carve[];
  recessed: boolean;
  surface: SkinSurface;
  quality?: SkinQuality; // the skin's quality (a reptile's seam is laid on the skin as drawn at it)
  lite?: boolean; // reduced detail: structural spars (fin rays, wing bones) are dropped
  fur?: readonly THREE.Material[]; // the coat's fur shells, for the parts the coat runs onto (a paw)
  rigged?: boolean; // on a skeleton: a tail fan's coverts are skinned apart (see tailCovertsGeometry)
}) {
  switch (f.type) {
    case 'eye':
      return <Eye f={f} socket={footColor} iris={irisColor} lid={finColor} seed={phenotype.genomeRef.seed} skin={skin} phenotype={phenotype} />;
    case 'mouth':
      // (one of a radial body's copies of its central maw: see drawnMouths)
      if (!drawnMouths(phenotype).has(f.idx)) return null;
      return (
        <Mouth f={f} dark={footColor} skin={skin} fur={fur} phenotype={phenotype} carves={carves} recessed={recessed} surface={surface} quality={quality} />
      );
    case 'pincer':
      return <Pincer f={f} color={footColor} skin={skin} origin={phenotype.nodes[f.idx].pos} />;
    case 'fin':
      return f.kind === 'wing' ? (
        <Wing f={f} color={finColor} phenotype={phenotype} lite={lite} />
      ) : f.kind === 'tail' && phenotype.genomeRef.covering.type === 'feathers' ? (
        <TailFan phenotype={phenotype} part={rigged ? 'fan' : 'all'} />
      ) : f.kind === 'frill' ? (
        <Frill f={f} color={finColor} phenotype={phenotype} />
      ) : (
        <Fin f={f} color={finColor} lite={lite} phenotype={phenotype} surface={surface} />
      );
    case 'claw': {
      // a crystal body's horns and back spines are clusters of shards (shards.ts)
      if ((f.kind === 'horn' || f.kind === 'spine') && phenotype.genomeRef.covering.type === 'crystal') {
        // (a horn's links are not skin: its cluster stands on the skull at the horn's root)
        const at = f.kind === 'horn' ? hornReachOf(phenotype, f).reach.origin : undefined;
        return (
          <group position={at ?? [0, 0, 0]}>
            <Shards f={f} palette={phenotype.genomeRef.palette} seed={phenotype.genomeRef.seed} />
          </group>
        );
      }
      if (f.kind === 'horn') return <Horn f={f} color={footColor} seed={phenotype.genomeRef.seed} phenotype={phenotype} />;
      // a back spine stands out along its aim, a tail's claw runs on from its tip as a sting (scutes.ts)
      if (f.kind === 'spine') return <DorsalSpike f={f} color={footColor} horn />;
      if (f.kind === 'tail') return <DorsalSpike f={f} color={footColor} shape={TAIL_STING} />;
      const reach = phenotype.nodes[f.idx].pos[1] - phenotype.bounds.min[1];
      if (f.kind === 'leg' && arthropodLegs(phenotype)) return <LegTip f={f} color={footColor} skin={skin} origin={phenotype.nodes[f.idx].pos} reach={reach} />;
      const plan = f.kind === 'leg' ? footPlanOf(phenotype) : null;
      return plan ? <ToedFoot f={f} plan={plan} skin={skin} phenotype={phenotype} /> : <Claw f={f} color={footColor} />;
    }
    case 'club':
      return <Club f={f} color={footColor} />;
    case 'barb':
      return <Barb f={f} color={footColor} />;
    case 'ear':
      return <Ear f={f} color={footColor} belly={coatBelly(phenotype.genomeRef.palette).getHex()} skin={skin} origin={phenotype.nodes[f.idx].pos} bare={ratLike(phenotype)} low={lowEar(phenotype, f.idx)} coat={coatMain(phenotype.genomeRef.palette).getHex()} fur={isApe(phenotype) ? NO_FUR : fur} />;
    case 'gill':
      return <Gill f={f} color={footColor} phenotype={phenotype} surface={surface} skin={skin} />;
    case 'crest':
      return <Crest f={f} color={finColor} feathered={phenotype.genomeRef.covering.type === 'feathers'} />;
    case 'carapace':
      return null; // the conforming shell is drawn by CreatureMesh from the trunk field
    case 'whisker':
      return <Whisker f={f} color={footColor} stretch={whiskerStretch(phenotype, f.idx, Math.max(f.radius, 0.06))} />;
    case 'paw':
      return <Paw f={f} color={footColor} skin={skin} origin={phenotype.nodes[f.idx].pos} leg={f.kind === 'leg'} fur={fur} bare={f.kind === 'leg' && ratLike(phenotype)} />;
    case 'hoof':
      return <Hoof f={f} color={footColor} />;
    case 'hand':
      return isApe(phenotype) ? (
        <ApeLimb f={f} skin={skin} phenotype={phenotype} fist />
      ) : isTheropod(phenotype) ? (
        <ClawedHand f={f} skin={skin} phenotype={phenotype} />
      ) : (
        <Hand f={f} color={footColor} />
      );
    default:
      return f.kind === 'leg' && isApe(phenotype) ? <ApeLimb f={f} skin={skin} phenotype={phenotype} /> : <Foot f={f} color={footColor} />;
  }
}

// --- eyes (5 styles by `style`) — the emotional anchor -----------------------

// A lid: a hemisphere just outside the eyeball, rotated about the eye's X axis to open or close (its
// front rim is the lid margin; the back rim hides in the head). Shared unit geometries.
const UPPER_LID = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const LOWER_LID = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);

// open: the upper margin ~31° above the eye's equator, the lower ~36° below — an almond aperture
// (wider read as a startled stare); shut: they meet a little below centre
const LID_OPEN = { upper: -0.54, lower: 0.62 } as const;
const LID_SHUT = { upper: 0.16, lower: 0.1 } as const;
// …but an octopus's eye is round, open ~52° all about its bar of a pupil. (In the almond, the upper lid
// hid the top half of the iris from any view above it: a yellow half-disc with a dark bar along its top
// edge, under a skin hood — a gaping mouth.)
const LID_ROUND = { upper: -0.92, lower: 0.92 } as const;
// …and a frog's, bulging from its crown, is round too, its lids a rim round it: in the almond, seen from
// three-quarters the upper lid cut across the gold dome on a slant and left a wedge of it, a Pac-Man
const LID_FROG = { upper: -0.86, lower: 0.88 } as const;
/**
 * How far an eye's lids stand open (their rotations from shut-over-the-equator): a radial body's eye or a
 * bulging frog's eye round, every other eye an almond.
 *
 * @param radial - Whether the body is radial.
 * @param bulging - Whether the eye bulges.
 * @returns The upper and lower lids' rotations.
 */
export function lidOpening(radial: boolean, bulging: boolean): { upper: number; lower: number } {
  return radial ? LID_ROUND : bulging ? LID_FROG : LID_OPEN;
}

// Iris and pupil: true spherical CAPS on the eyeball (a polar angle of the ball's own sphere), so
// they curve with it like a cornea — a flat squashed disc parked in front read as a painted coin.
// The iris darkens toward its rim, the limbal ring every real eye has. `squeezeX` narrows a cap
// across the eye while keeping it ON the sphere (a reptile's slit pupil).
const CAP_GEO = new Map<string, THREE.SphereGeometry>();
function capGeometry(theta: number, limbal: boolean, squeezeX = 1): THREE.SphereGeometry {
  const key = `${theta}:${limbal}:${squeezeX}`;
  let g = CAP_GEO.get(key);
  if (!g) {
    g = new THREE.SphereGeometry(1, limbal ? 48 : 28, 10, 0, Math.PI * 2, 0, theta);
    g.rotateX(Math.PI / 2); // pole on +Z, the eye's aim
    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      if (squeezeX !== 1) {
        const x = pos.getX(i) * squeezeX, y = pos.getY(i), z = pos.getZ(i);
        const n = Math.hypot(x, y, z);
        pos.setXYZ(i, x / n, y / n, z / n);
      }
      const a = Math.acos(Math.min(1, Math.max(-1, pos.getZ(i)))) / theta; // 0 centre … 1 rim
      const t = limbal ? Math.min(1, Math.max(0, (a - 0.62) / 0.38)) : 0;
      let k = 1 - 0.62 * t * t * (3 - 2 * t);
      if (limbal) {
        // fine radial fibres (a hashed brightness per spoke) and a paler collarette ring round the pupil
        const spoke = Math.round(((Math.atan2(pos.getY(i), pos.getX(i)) + Math.PI) / (Math.PI * 2)) * 48) % 48;
        k *= 0.84 + 0.22 * unitHash(spoke, 0x1e15) + 0.16 * Math.exp(-(((a - 0.5) / 0.1) ** 2));
      }
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(pos.array as Float32Array), 3)); // unit sphere: normal = position
    CAP_GEO.set(key, g);
  }
  return g;
}
const REPTILE_IRIS = [0xb08a2e, 0xa8661f, 0x7d8a33, 0x9a4f24, 0x8f8a6e, 0xc2a046];
/**
 * a cat's iris round its slit (a slit eye in a coat of fur): gold, amber, green, a pale copper, rarely a
 * pale blue. (A reptile's russet on a cat glared like a demon's.)
 */
const CAT_IRIS = [0xd2a72c, 0xc8901f, 0x9aae3c, 0x7f9c3a, 0xc07b2c, 0xd2a72c, 0x9fbcc8];
const FISH_IRIS = [0xc9cdd2, 0xb9bfc4, 0xd2b062, 0xbf9a4a, 0xa9b49c];
/**
 * a shark's iris (a swimmer in bare skin): dark all through, a slate or bottle-green glint at most.
 * (A bony fish's silver or brass ring round a big pupil, on a grey shark, was a toy's googly eye.)
 */
const SHARK_IRIS = [0x2c3336, 0x283330, 0x34383a];
/** a frog's iris: gold, bronze, copper, an olive gold */
const FROG_IRIS = [0xc9a23a, 0xb8862e, 0xb06a2a, 0xa6a04a];
/**
 * an octopus's iris: gold, amber, a pale straw, bronze — never a reptile's olive or stone (an olive iris
 * on a pink mantle was lime: one in four octopuses, seed 29's among them)
 */
export const OCTOPUS_IRIS = [0xd0a83c, 0xc4882c, 0xd8c486, 0xb07432];
/**
 * An octopus's iris color, by a hash of its seed (see `OCTOPUS_IRIS`).
 *
 * @param seed - The creature's seed.
 * @returns The color, as a hex number.
 */
export const octopusIrisOf = (seed: number): number => OCTOPUS_IRIS[Math.floor(unitHash(seed, 0x0c7) * OCTOPUS_IRIS.length)];
/** the least sRGB distance an eye's iris keeps from its coat and its markings */
export const IRIS_APART = 0.12;
/**
 * A slit eye's iris: a reptile's (or, in fur, a cat's) hashed from the seed — stepped on to the next of its
 * palette that stands IRIS_APART from the coat and its markings. (An iris the colour of the hide round it
 * is lost in it: an olive iris in an olive net left its slit alone, a speck.)
 *
 * @param seed - The creature's seed.
 * @param phenotype - Its grown body, for its coat.
 * @returns The color, as a hex number.
 */
export function slitIrisOf(seed: number, phenotype: Phenotype | undefined): number {
  const pal = phenotype?.genomeRef.covering.type === 'fur' ? CAT_IRIS : REPTILE_IRIS;
  const k = Math.floor(unitHash(seed, 0x511) * pal.length);
  if (!phenotype) return pal[k];
  const hide = [coatMain(phenotype.genomeRef.palette), coatPattern(phenotype.genomeRef.palette)].map((c) => c.clone().convertLinearToSRGB());
  for (let j = 0; j < pal.length; j++) {
    const c = new THREE.Color(pal[(k + j) % pal.length]).convertLinearToSRGB();
    if (hide.every((h) => Math.hypot(c.r - h.r, c.g - h.g, c.b - h.b) > IRIS_APART)) return pal[(k + j) % pal.length];
  }
  return pal[k];
}
/**
 * A snake has no lids: its eye is open round under a clear scale, and never blinks (a legless, finless,
 * wingless body in scales). In an almond of lids it was a lizard's.
 *
 * @param p - The grown body.
 */
export function brilleEye(p: Phenotype | undefined): boolean {
  if (!p || p.genomeRef.symmetry !== 'bilateral' || p.genomeRef.covering.type !== 'scales') return false;
  return !p.nodes.some((n) => n.part?.kind === 'leg' || n.part?.kind === 'fin' || n.part?.kind === 'wing');
}

/**
 * One eye's lids in the body's own covering: the shared hemispheres scaled to the eye, with the
 * covering shader's body-space coordinates baked at the open pose (so the coat runs onto the lids
 * and the eye sits in the face rather than in a coloured cup). Blinks rotate the meshes.
 *
 * @param base - The shared hemisphere.
 * @param scale - The eye's size.
 * @param openX - How far the lid stands open.
 * @param sink - How deep the eye sits.
 * @param quat - The eye's orientation.
 * @param origin - The eye's node, in the body frame.
 * @param press - A matrix pressing the lid to the face, or null.
 */
function lidGeometry(base: THREE.BufferGeometry, scale: number, openX: number, sink: number, quat: readonly number[], origin: readonly number[], press?: THREE.Matrix4 | null): THREE.BufferGeometry {
  const g = base.clone();
  g.scale(scale, scale, scale);
  const m = new THREE.Matrix4()
    .makeTranslation(origin[0], origin[1], origin[2])
    .multiply(press ?? new THREE.Matrix4())
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(quat[0], quat[1], quat[2], quat[3])))
    .multiply(new THREE.Matrix4().makeTranslation(0, 0, -sink))
    .multiply(new THREE.Matrix4().makeRotationX(openX));
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const body = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(m);
    body[i * 3] = v.x;
    body[i * 3 + 1] = v.y;
    body[i * 3 + 2] = v.z;
  }
  g.setAttribute('aBodyPos', new THREE.BufferAttribute(body, 3));
  g.setAttribute('aFlesh', new THREE.BufferAttribute(new Float32Array(pos.count), 1));
  g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(pos.count).fill(0.8), 1));
  return g;
}

/**
 * A brow: a low ridge of the body's own covering lying across the top of a tilted eye's opening,
 * overhanging it a little (baked like the lids, so the coat runs over it).
 *
 * @param r - The eye's radius.
 * @param sink - How deep the eye sits.
 * @param quat - The eye's orientation.
 * @param origin - The eye's node, in the body frame.
 * @param press - A matrix pressing the brow to the face, or null.
 */
function browGeometry(r: number, sink: number, quat: readonly number[], origin: readonly number[], press?: THREE.Matrix4 | null): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 16, 10);
  // (a straight bar 2.7r long on a round crown stood off it at both ends: from three-quarters the far one was
  // a round lump on the forehead beside the bill — narrower and a tenth lower, it lies on the skull)
  g.scale(r * 1.0, r * 0.32, r * 0.38);
  // (the skin lies ~0.52r ahead of the sunk ball's centre: the ridge sits on it, over the lid's rim)
  g.translate(0, r * 0.74, r * 0.2);
  g.computeVertexNormals();
  const m = new THREE.Matrix4()
    .makeTranslation(origin[0], origin[1], origin[2])
    .multiply(press ?? new THREE.Matrix4())
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(quat[0], quat[1], quat[2], quat[3])))
    .multiply(new THREE.Matrix4().makeTranslation(0, 0, -sink));
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const body = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(m);
    body[i * 3] = v.x;
    body[i * 3 + 1] = v.y;
    body[i * 3 + 2] = v.z;
  }
  g.setAttribute('aBodyPos', new THREE.BufferAttribute(body, 3));
  g.setAttribute('aFlesh', new THREE.BufferAttribute(new Float32Array(pos.count), 1));
  g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(pos.count).fill(0.7), 1));
  return g;
}

/**
 * A glowing eye's rim: a ring of the body's own hide round the ball, in the eye's frame (baked like
 * the lids, so the coat runs onto it). (A dark ring a quarter of the eye thick round a flat lit disc
 * was a pair of spectacles.)
 *
 * @param r - The eye's radius.
 * @param quat - The eye's orientation.
 * @param origin - The eye's node, in the body frame.
 */
function rimGeometry(r: number, quat: readonly number[], origin: readonly number[]): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r * 1.06, r * 0.2, 10, 28);
  g.translate(0, 0, -r * 0.12);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(origin[0], origin[1], origin[2]), new THREE.Quaternion(quat[0], quat[1], quat[2], quat[3]), new THREE.Vector3(1, 1, 1));
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const body = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(m);
    body[i * 3] = v.x;
    body[i * 3 + 1] = v.y;
    body[i * 3 + 2] = v.z;
  }
  g.setAttribute('aBodyPos', new THREE.BufferAttribute(body, 3));
  g.setAttribute('aFlesh', new THREE.BufferAttribute(new Float32Array(pos.count), 1));
  g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(pos.count).fill(0.6), 1));
  return g;
}

/**
 * an insect's compound eye: near-black, a deep maroon, a dark bottle green, slate — under its facets'
 * walls (ommatidia.ts). (A dark bronze, 0x3a2614, under one glossy highlight was a chocolate.)
 */
const COMPOUND = [0x16130f, 0x2e1210, 0x122218, 0x1a1c24];
/**
 * A MYRIAPOD's eye (a ringed trunk on pointed legs: grow pointedLegs) is a cluster of OCELLI: four small
 * glossy
 * lenses in a lozenge — their places in the eye's seat (× its radius) and each one's radius. (One compound
 * dome
 * 0.28 of its head's radius, glossy, was a cartoon's eye: a friendly caterpillar.)
 */
export const OCELLI_CLUSTER: readonly (readonly [number, number])[] = [[-0.42, 0], [0.42, 0], [0, 0.36], [0, -0.36]];
export const OCELLI_BEAD = 0.28;
/** a glowing eye's light: a sickly teal, a bile green, an amber, a violet */
const GLOW = [0x3fd8a8, 0x9fd84a, 0xe0a030, 0xb070e8];
/** a crystal beast's eye: its stone's own hue, deep and saturated (sRGB HSL), and how brightly it glows */
const GEM_EYE = { sat: 0.95, light: 0.42, glow: 1.1 } as const;
/** an eye that stands no further out than it should is not pressed */
const IDENTITY = new THREE.Matrix4();

function Eye({ f, socket, iris, lid, seed, skin, phenotype }: { f: MeshFeature; socket: number; iris: number; lid: number; seed: number; skin?: THREE.Material; phenotype?: Phenotype }) {
  const v = eyeVariant(f.style);
  // A vertebrate eye on the face (not up a stalk) sits IN the skull: the grown eye node rides proud of
  // the surface (so it always clears it), which drew the whole eyeball bulging out like a marble.
  // Sink it along its aim, so the lids and the head swallow its back half.
  const onFace = useMemo(() => {
    if (!phenotype) return false;
    const e = phenotype.edges.find(([, b]) => b === f.idx);
    return !!e && phenotype.nodes[e[0]].kind === 'spine';
  }, [phenotype, f.idx]);
  // A SPIDER's eye (isOcellus) is a simple eye, a lens: a glossy black dome out of its carapace, lidless, no
  // iris, at its own size — the small ones are beads, under the floor a face eye keeps. (Drawn as a mammal's
  // lidded eye, three or four a side a hair apart, each side's ran together into one blot cut by its lids.)
  const ocellus = useMemo(() => onFace && !!phenotype && isOcellus(phenotype, f.idx), [onFace, phenotype, f.idx]);
  // …and a MYRIAPOD's, its compound or glowing eye drawn as a cluster of ocelli (OCELLI_CLUSTER)
  const cluster = useMemo(() => onFace && !ocellus && !!phenotype && pointedLegs(phenotype.genomeRef) && (v === 'compound' || v === 'glowing'), [onFace, ocellus, phenotype, v]);
  const r = ocellus ? f.radius : Math.max(f.radius, 0.06);
  // a dark bony orbit tone
  const socketDark = useMemo(() => new THREE.Color(socket).multiplyScalar(0.5).getHex(), [socket]);
  // vertebrate eyes have lids that blink — and shut in sleep; an insect's facets and a glowing alien
  // eye stare
  const vertebrate = v === 'round' || v === 'beady' || v === 'slit';
  // …except a fish's: no lids at all — a flat, lidless, metallic-ringed eye lying flush with the head
  // (lidded and staring forward over a grin, every fish read as a Muppet)
  const fishEye = useMemo(() => vertebrate && onFace && !!phenotype && isSwimmer(phenotype), [vertebrate, onFace, phenotype]);
  const lidded = vertebrate && !fishEye && !ocellus;
  const slitIris = useMemo(() => slitIrisOf(seed, phenotype), [seed, phenotype]);
  const sharkEye = fishEye && phenotype?.genomeRef.covering.type === 'skin';
  const radialEye = phenotype?.genomeRef.symmetry === 'radial';
  // a frog's eye (round, bulging from its crown): a gold or bronze iris round a black horizontal pupil
  // (a dark iris round a round pupil, in green lids, was a marble in an egg-cup: goggles)
  const frogEye = useMemo(() => (v === 'round' || v === 'beady') && onFace && !!phenotype && bulgingEye(phenotype, qRotateV(f.quat, [0, 0, 1])), [v, onFace, phenotype, f.quat]);
  const frogIris = useMemo(() => FROG_IRIS[Math.floor(unitHash(seed, 0xf20) * FROG_IRIS.length)], [seed]);
  const octoIris = useMemo(() => octopusIrisOf(seed), [seed]);
  const fishIris = useMemo(() => (sharkEye ? SHARK_IRIS : FISH_IRIS)[Math.floor(unitHash(seed, 0xf15) * (sharkEye ? SHARK_IRIS : FISH_IRIS).length)], [seed, sharkEye]);
  // Every eye on the face is seated (eyeSeat) — an insect's compound eye and an alien's glowing one as low
  // domes in the head (COMPOUND_DEPTH): on its grown node, more than half the ball stood out of the head, a
  // marble bolted on, a goggle over the outline.
  const seat = useMemo(() => (onFace && phenotype ? eyeSeat(phenotype, f.idx, f.quat, r) : { quat: f.quat, sink: 0, centre: null }), [onFace, phenotype, f.idx, f.quat, r]);
  const sink = seat.sink;
  const origin = phenotype?.nodes[f.idx].pos;
  // What stands more than EYE_PROUD out of the skin is pressed down into it along the skin's normal (eyeSeat's
  // flat): the opening keeps its size, the dome over it flattens — on the side of a round head the far eye
  // stood off the outline, a goggle. In the feature's own frame (its node is the origin): x' = x + n((x−d)·n)(s−1).
  const press = useMemo(() => {
    const fl = 'flat' in seat ? seat.flat : null;
    if (!fl || !origin) return null;
    const [nx, ny, nz] = fl.n;
    const k = fl.s - 1;
    const d = (fl.at[0] - origin[0]) * nx + (fl.at[1] - origin[1]) * ny + (fl.at[2] - origin[2]) * nz;
    // prettier-ignore
    return new THREE.Matrix4().set(
      1 + k * nx * nx, k * nx * ny, k * nx * nz, -k * d * nx,
      k * ny * nx, 1 + k * ny * ny, k * ny * nz, -k * d * ny,
      k * nz * nx, k * nz * ny, 1 + k * nz * nz, -k * d * nz,
      0, 0, 0, 1,
    );
  }, [seat, origin]);
  // the ball takes the iris's own hue, deep — a brown ball behind a green or blue iris read as a bruise
  const ballColor = useMemo(() => new THREE.Color(iris).multiplyScalar(0.16).lerp(new THREE.Color(0x1c120e), 0.5).getHex(), [iris]);
  const lidColor = useMemo(() => new THREE.Color(lid).multiplyScalar(0.82).getHex(), [lid]);
  const brille = useMemo(() => brilleEye(phenotype), [phenotype]);
  const open = lidOpening(phenotype?.genomeRef.symmetry === 'radial' || brille, frogEye);
  const lidGeo = useMemo(() => {
    if (!lidded || !skin || !origin) return null;
    return {
      upper: lidGeometry(UPPER_LID, r * 0.97, open.upper, sink, seat.quat, origin, press),
      lower: lidGeometry(LOWER_LID, r * 0.96, open.lower, sink, seat.quat, origin, press),
    };
  }, [lidded, skin, origin, r, sink, seat.quat, open, press]);
  useEffect(() => () => {
    lidGeo?.upper.dispose();
    lidGeo?.lower.dispose();
  }, [lidGeo]);
  // a tilted eye (a bird of prey's) scowls from under a brow
  const browGeo = useMemo(() => {
    if (!lidded || !onFace || !skin || !origin || phenotype?.genomeRef.symmetry !== 'bilateral' || eyeTilt(f.quat) < BROW_TILT) return null;
    return browGeometry(r, sink, seat.quat, origin, press);
  }, [lidded, onFace, skin, origin, phenotype, f.quat, r, sink, seat.quat, press]);
  useEffect(() => () => browGeo?.dispose(), [browGeo]);
  // A crystal beast's eye is a cut gem set in a face of its own of the head's stone (facets.ts crystalStones):
  // a low faceted dome, a deep glowing shade of its stone. (Drawn as an alien's glowing eye — a dark wet ball
  // whose rim showed round the iris as a black ring, an iris in the stone's own pale tone, a slit, a ring of
  // hide round it, all pressed flat into the head — it was a washer lying on a ball.)
  const gemEye = v === 'glowing' && phenotype?.genomeRef.covering.type === 'crystal';
  // a glowing eye sits in a rim of the hide; an insect's compound eye needs none, nor a crystal's gem
  const rim = useMemo(() => (v === 'glowing' && !gemEye && skin && origin ? rimGeometry(r, seat.quat, origin) : null), [v, gemEye, skin, origin, r, seat.quat]);
  useEffect(() => () => rim?.dispose(), [rim]);
  // (a crystal's eyes are its own stone, deeper, lit from within: a cartoon violet iris in a blue stone was
  // a toy's, and paled toward white it was a pair of googly eyes)
  const glow = useMemo(
    () => (phenotype?.genomeRef.covering.type === 'crystal' ? srgbHSL(phenotype.genomeRef.palette.hueA, GEM_EYE.sat, GEM_EYE.light).getHex() : GLOW[Math.floor(unitHash(seed, 0x61c) * GLOW.length)]),
    [seed, phenotype],
  );
  // an ape's brow ridge over the eye (face.ts) — skin, in the body frame (it does not turn with the ball)
  const brow = useMemo(() => {
    if (!lidded || !skin || !origin || !phenotype) return null;
    const g = browRidgeGeometry(phenotype, f.idx);
    return g ? bakeSkin(g, origin) : null;
  }, [lidded, skin, origin, phenotype, f.idx]);
  useEffect(() => () => brow?.dispose(), [brow]);
  // A slug's eye is a dark spot in the knob its feeler swells to, in its own skin, lidless (see
  // feelerTip). (A lidded vertebrate eyeball on the end of each stalk, in green lids, was a pair of visors.)
  const knob = useMemo(() => (skin && origin && phenotype && feelerTip(phenotype, f.idx) ? bakeSkin(new THREE.SphereGeometry(r * FEELER_KNOB, 18, 14), origin) : null), [skin, origin, phenotype, f.idx, r]);
  useEffect(() => () => knob?.dispose(), [knob]);
  const lids = useContext(LidContext);
  const upper = useRef<THREE.Mesh>(null);
  const lower = useRef<THREE.Mesh>(null);
  const phase = useMemo(() => ((seed >>> 0) % 997) / 997, [seed]);
  useFrame((st) => {
    if (!lidded || !upper.current || !lower.current) return;
    // (a squint closes them part way, a stare of alarm draws them back past their open rest)
    const wide = lids?.wide ?? 0;
    const close = Math.max(lids ? lids.shut : 0, LID_NARROW * (lids?.narrow ?? 0), lids?.blink === false || brille ? 0 : blinkAt(st.clock.elapsedTime, phase)) - LID_WIDE * wide;
    // open: the upper margin rides ~35° above the eye's equator, the lower ~42° below; shut: they meet
    // a little below centre
    upper.current.rotation.x = open.upper + close * (LID_SHUT.upper - open.upper);
    lower.current.rotation.x = open.lower + close * (LID_SHUT.lower - open.lower);
  });
  if (knob && skin) {
    return (
      <group quaternion={f.quat as [number, number, number, number]}>
        <mesh geometry={knob} material={skin} castShadow />
        <mesh position={[0, 0, r * FEELER_SPOT[0]]}>
          <sphereGeometry args={[r * FEELER_SPOT[1], 12, 10]} />
          <meshStandardMaterial color={0x050506} roughness={0.08} envMapIntensity={EYE_ENV} />
        </mesh>
      </group>
    );
  }
  return (
    <>
    {brow && skin && <mesh geometry={brow} material={skin} castShadow />}
    <group matrix={press ?? IDENTITY} matrixAutoUpdate={false}>
    <group quaternion={seat.quat as [number, number, number, number]}>
      <group position={[0, 0, -sink]}>
      {lidded && lidGeo && skin ? (
        <>
          {/* (geometry pre-scaled; the open rotation is baked into aBodyPos only — the mesh rotates) */}
          <mesh ref={upper} geometry={lidGeo.upper} material={skin} rotation-x={open.upper} />
          <mesh ref={lower} geometry={lidGeo.lower} material={skin} rotation-x={open.lower} />
          {browGeo && <mesh geometry={browGeo} material={skin} castShadow />}
        </>
      ) : lidded ? (
        <>
          <mesh ref={upper} geometry={UPPER_LID} scale={r * 0.97} rotation-x={open.upper}>
            <meshStandardMaterial color={lidColor} roughness={0.72} side={THREE.DoubleSide} />
          </mesh>
          <mesh ref={lower} geometry={LOWER_LID} scale={r * 0.96} rotation-x={open.lower}>
            <meshStandardMaterial color={lidColor} roughness={0.72} side={THREE.DoubleSide} />
          </mesh>
        </>
      ) : null}
      {/* The brow ridge and lower lid used to live here as open hemispherical shells. Whatever
          their orientation, the shell's RIM cut a hard crescent across the sclera — an eyelid has
          to lie flat on a curved eye and a capped sphere never does. Removed; the orbit ring below
          gives the set-in read on its own.
          the bony orbit the eye is sunk into — a dark receptacle ring, so the eye reads as set INTO
          the skull (hooded, sunken), never a ball stuck on the surface.
          The ring must CLEAR the eyeball: its inner edge is (major − tube), which has to stay wider
          than the 0.9r ball or the torus drives straight through the sclera as a hard ridge. It also
          sits back along −Z so it rings the eye's equator like an orbit rather than a hoop in front. */}
      {/* (a lidded eye needs no ring: its coat-covered lids set it into the face) */}
      {/* (only a glowing eye wears a rim, and in the hide's own covering: see rimGeometry; an insect's
          compound eye is a bare dome on the head — ringed in dark, it was a pair of goggles) */}
      {v === 'glowing' && !gemEye && !cluster && (rim && skin ? (
        <mesh geometry={rim} material={skin} />
      ) : (
        <mesh position={[0, 0, -r * 0.12]}>
          <torusGeometry args={[r * 1.06, r * 0.2, 10, 28]} />
          <meshStandardMaterial color={socketDark} roughness={0.85} metalness={0.0} />
        </mesh>
      ))}
      {ocellus ? (
        // a spider's eye: a glossy black lens, half of it out of the carapace (OCELLUS_DEPTH), one glint
        <>
          <mesh>
            <sphereGeometry args={[r * 0.92, 20, 16]} />
            <meshStandardMaterial color={0x040405} roughness={0.07} envMapIntensity={EYE_ENV} />
          </mesh>
          <mesh position={[r * 0.2, r * 0.32, r * 0.83]}>
            <sphereGeometry args={[r * 0.07, 8, 8]} />
            <meshBasicMaterial color={0xdce4f0} />
          </mesh>
        </>
      ) : cluster ? (
        // a myriapod's ocelli: four lenses in a lozenge, each about half out of the head (its skin lies
        // COMPOUND_DEPTH × r out along the seat's gaze) — black, or lit on an alien's glowing eye
        <>
          {OCELLI_CLUSTER.map(([x, y], i) => (
            <mesh key={i} position={[x * r, y * r, r * (COMPOUND_DEPTH - 0.04)]}>
              <sphereGeometry args={[r * OCELLI_BEAD, 14, 10]} />
              {v === 'glowing' ? (
                <meshStandardMaterial color={glow} emissive={glow} emissiveIntensity={0.6} roughness={0.15} />
              ) : (
                <meshStandardMaterial color={0x040405} roughness={0.07} envMapIntensity={EYE_ENV} />
              )}
            </mesh>
          ))}
        </>
      ) : fishEye ? (
        // a fish's eye: a flattened dark ball flush in the head, a broad metallic iris ring (silver,
        // brass or gold) round a big round pupil — no lids, no white
        <group scale={[1, 1, 0.72]}>
          <mesh position={[0, 0, -r * 0.04]}>
            <sphereGeometry args={[r * 0.9, 22, 18]} />
            <meshStandardMaterial color={0x0b0c0e} roughness={0.1} />
          </mesh>
          <mesh position={[0, 0, -r * 0.04]} scale={r * 0.9 * 1.012} geometry={capGeometry(0.82, true)}>
            <meshStandardMaterial color={fishIris} vertexColors roughness={0.28} metalness={0.6} polygonOffset polygonOffsetFactor={-1} />
          </mesh>
          <mesh position={[0, 0, -r * 0.04]} scale={r * 0.9 * 1.024} geometry={capGeometry(0.46, false)}>
            <meshStandardMaterial color={0x020203} roughness={0.04} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
        </group>
      ) : v === 'round' || v === 'beady' ? (
        // a wet animal eye set deep under a heavy brow — dark, glassy, watching. No cream sclera,
        // no fat white sticker; the low-roughness ball catches the environment like real moisture.
        <>
          {/* the eyeball — the iris's hue, deep (round) or a glossy black bead (beady), set deep */}
          <mesh position={[0, 0, -r * 0.04]}>
            <sphereGeometry args={[r * 0.9, 22, 18]} />
            <meshStandardMaterial color={v === 'round' ? ballColor : 0x070709} roughness={0.12} metalness={0.0} envMapIntensity={EYE_ENV} />
          </mesh>
          {/* iris + pupil: caps of the ball's own sphere (see capGeometry), a hair proud of it */}
          <mesh position={[0, 0, -r * 0.04]} scale={r * 0.9 * 1.012} geometry={capGeometry(frogEye ? 0.95 : v === 'round' ? 0.7 : 0.56, true)}>
            <meshStandardMaterial color={frogEye ? frogIris : iris} vertexColors roughness={0.16} metalness={frogEye ? 0.25 : 0.1} envMapIntensity={EYE_ENV} polygonOffset polygonOffsetFactor={-1} />
          </mesh>
          <mesh
            position={[0, 0, -r * 0.04]}
            rotation-z={frogEye ? Math.PI / 2 : 0}
            scale={r * 0.9 * 1.024}
            geometry={frogEye ? capGeometry(0.42, false, 0.5) : capGeometry(v === 'round' ? 0.3 : 0.5, false)}
          >
            <meshStandardMaterial color={0x030304} roughness={0.05} envMapIntensity={EYE_ENV} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
          {/* a small, sharp catchlight — a wet glint, not a cartoon sticker */}
          <mesh position={[r * 0.17, r * 0.2, r * 0.88]}>
            <sphereGeometry args={[r * 0.05, 8, 8]} />
            <meshBasicMaterial color={0xdce4f0} />
          </mesh>
        </>
      ) : v === 'slit' ? (
        // slit — a reptile vertical-pupil eye sunk under a brow; the whole visible ball is iris, so it
        // takes a reptile's colours (gold, amber, olive, copper, stone) — a blue marble read as a toy.
        // On a radial body the slit lies flat and short: an octopus's pupil is a rounded bar across the
        // middle of its eye (a sliver from rim to rim, laid flat, was a pair of sunglasses; an oval half
        // as tall as it was wide, on a big yellow eye, was a gaping mouth).
        // (An octopus's is not one metallic gold dome — a pair of goggles — but a dark wet eyeball with a
        // fibred iris, darkening to its rim, round a bolder bar.)
        <>
          <mesh position={[0, 0, -r * 0.02]}>
            <sphereGeometry args={[r * 0.9, 18, 14]} />
            {radialEye ? (
              <meshStandardMaterial color={ballColor} roughness={0.12} />
            ) : (
              <meshStandardMaterial color={slitIris} roughness={0.28} metalness={0.22} />
            )}
          </mesh>
          {radialEye && (
            // (the iris 40° about the bar, the dark wet ball round it out to the lids: a dark ring, as an
            // octopus's eye has; at 49° the iris filled the whole opening, a pale disc)
            <mesh position={[0, 0, -r * 0.02]} scale={r * 0.9 * 1.008} geometry={capGeometry(0.7, true)}>
              <meshStandardMaterial color={octoIris} vertexColors roughness={0.42} polygonOffset polygonOffsetFactor={-1} />
            </mesh>
          )}
          <mesh
            position={[0, 0, -r * 0.02]}
            rotation-z={radialEye ? Math.PI / 2 : 0}
            scale={r * 0.9 * 1.014}
            geometry={radialEye ? capGeometry(0.42, false, 0.3) : capGeometry(0.66, false, 0.16)}
          >
            <meshStandardMaterial color={0x040406} roughness={0.06} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
          <mesh position={[r * 0.12, r * 0.24, r * 0.86]}>
            <sphereGeometry args={[r * 0.045, 8, 8]} />
            <meshBasicMaterial color={0xdce4f0} />
          </mesh>
        </>
      ) : v === 'compound' ? (
        // compound — an insect's: a dark dome of fine facets, each a glint between dark walls (ommatidia.ts),
        // matte between the glints. (Coarse facets were a disco ball; jet black, a marble; an icosahedron's
        // flat faces under one glossy highlight, a chocolate truffle.)
        <mesh>
          <sphereGeometry args={[r * 0.98, 48, 32]} />
          <meshStandardMaterial
            color={COMPOUND[Math.floor(unitHash(seed, 0xc0e) * COMPOUND.length)]}
            map={ommatidiaMaps().shade}
            roughnessMap={ommatidiaMaps().rough}
            roughness={1}
            metalness={0.2}
          />
        </mesh>
      ) : gemEye ? (
        // a crystal's: a cut gem, a few broad facets catching the light, glowing from within
        <mesh position={[0, 0, r * 0.02]}>
          <icosahedronGeometry args={[r * 0.9, 0]} />
          <meshPhysicalMaterial color={glow} emissive={glow} emissiveIntensity={GEM_EYE.glow} roughness={0.08} clearcoat={1} clearcoatRoughness={0.04} flatShading />
        </mesh>
      ) : (
        // glowing — an alien eye: a dark wet ball, a lit iris (darkening to its rim, fibred like any
        // iris) round a slit of a pupil. (A flat lit disc with a dot of a pupil was a lamp, not an eye.)
        <>
          <mesh position={[0, 0, r * 0.02]}>
            <sphereGeometry args={[r * 0.9, 18, 14]} />
            <meshStandardMaterial color={0x060908} roughness={0.12} />
          </mesh>
          <mesh position={[0, 0, r * 0.02]} scale={r * 0.9 * 1.012} geometry={capGeometry(0.8, true)}>
            <meshStandardMaterial color={glow} vertexColors emissive={glow} emissiveIntensity={0.4} roughness={0.25} polygonOffset polygonOffsetFactor={-1} />
          </mesh>
          <mesh position={[0, 0, r * 0.02]} scale={r * 0.9 * 1.024} geometry={capGeometry(0.62, false, 0.22)}>
            <meshStandardMaterial color={0x020302} roughness={0.05} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
          <mesh position={[r * 0.14, r * 0.24, r * 0.86]}>
            <sphereGeometry args={[r * 0.05, 8, 8]} />
            <meshBasicMaterial color={0xdce4f0} />
          </mesh>
        </>
      )}
      </group>
    </group>
    </group>
    </>
  );
}

// A foot/paw: a flattened pad, sole-down, longer front-to-back.
function Foot({ f, color }: { f: MeshFeature; color: number }) {
  const r = Math.max(f.radius, 0.06);
  return (
    <mesh scale={[r * 1.15, r * 0.55, r * 1.45]} castShadow>
      <sphereGeometry args={[1, 14, 12]} />
      <meshStandardMaterial color={color} roughness={0.7} metalness={0.0} />
    </mesh>
  );
}

// A paw: a soft padded mitten — a broad sole, a fan of four toe lobes, small dark claws (cat / dog /
// bear). The fur parts wear the body's own covering (baked body-space coordinates, so the coat's
// pattern and countershading run down the leg onto the foot); a dark detached disc read as a shoe.
const PAW_TOES: readonly [number, number][] = [
  [-0.66, 0.82],
  [-0.23, 1.0],
  [0.23, 1.0],
  [0.66, 0.82],
];
/** a paw's sole (× its node's radius: width, depth, length) and how far apart its toes spread */
const PAW_SOLE: readonly [number, number, number] = [1.12, 0.7, 1.55];
const PAW_TOE_SPREAD = 0.84;
function pawGeometry(r: number, origin: readonly number[], slender = false): { fur: THREE.BufferGeometry; claws: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [];
  const sole = new THREE.SphereGeometry(1, 18, 12);
  // the sole's underside sits on the ground plane (the foot node's own bottom, −r); a mouse's is a
  // narrow palm, its toes long and thin and spread (as a cat's soft lobes, at a mouse's size, they
  // were one round button)
  sole.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(0, -r * (slender ? 0.45 : 0.2), r * 0.42),
      new THREE.Quaternion(),
      // (a paw is little wider than the wrist it ends: half again as wide, a flattened ball, it was a
      // cotton-ball slipper with the leg plugged into it)
      slender ? new THREE.Vector3(r * 0.78, r * 0.42, r * 1.3) : new THREE.Vector3(r * PAW_SOLE[0], r * PAW_SOLE[1], r * PAW_SOLE[2]),
    ),
  );
  parts.push(sole);
  const claws: THREE.BufferGeometry[] = [];
  for (const [x, z] of PAW_TOES) {
    const toe = new THREE.SphereGeometry(1, 12, 8);
    if (slender) {
      // a finger: a long thin capsule fanned out from the palm's front edge
      const yaw = x * 0.55;
      const at = new THREE.Vector3(x * r * 0.6, -r * 0.74, r * 0.42 + z * r * 1.3);
      toe.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(r * 0.2, r * 0.18, r * 0.62)));
      parts.push(toe);
      const claw = new THREE.ConeGeometry(1, 1, 6);
      const tip = at.clone().add(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(r * 0.62));
      claw.applyMatrix4(
        new THREE.Matrix4().compose(
          tip,
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.4, yaw, 0, 'YXZ')),
          new THREE.Vector3(r * 0.06, r * 0.2, r * 0.06),
        ),
      );
      claws.push(claw);
      continue;
    }
    toe.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x * r * PAW_TOE_SPREAD, -r * 0.55, r * 0.42 + z * r * 1.42), new THREE.Quaternion(), new THREE.Vector3(r * 0.36, r * 0.4, r * 0.46)));
    parts.push(toe);
    const claw = new THREE.ConeGeometry(1, 1, 6);
    claw.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x * r * PAW_TOE_SPREAD * 1.02, -r * 0.62, r * 0.42 + z * r * 1.42 + r * 0.44),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.55, 0, 0)),
        new THREE.Vector3(r * 0.09, r * 0.3, r * 0.09),
      ),
    );
    claws.push(claw);
  }
  const fur = bakeSkin(mergeGeometries(parts.map((g) => g.toNonIndexed()), false) ?? parts[0], origin);
  const clawGeo = mergeGeometries(claws.map((g) => g.toNonIndexed()), false) ?? claws[0];
  for (const g of [...parts, ...claws]) g.dispose();
  return { fur, claws: clawGeo };
}

/** a mouse's bare paw: a pale flesh pink (in the coat's own colour it was a felt slipper) */
const BARE_PAW = new THREE.Color().setHSL(0.99, 0.4, 0.5).getHex();

const NO_FUR: readonly THREE.Material[] = [];

function Paw({ f, color, skin, origin, leg = false, fur = NO_FUR, bare = false }: { f: MeshFeature; color: number; skin?: THREE.Material; origin: readonly number[]; leg?: boolean; fur?: readonly THREE.Material[]; bare?: boolean }) {
  const r = Math.max(f.radius, 0.06);
  const geo = useMemo(() => {
    const g = pawGeometry(r, origin, bare);
    // a paw ending a leg is all leg: below a bare-shank line it wears the shank's keratin, like toes
    if (leg) g.fur.setAttribute('aLeg', new THREE.BufferAttribute(new Float32Array(g.fur.getAttribute('position').count).fill(1), 1));
    return g;
  }, [r, origin, leg, bare]);
  useEffect(() => () => {
    geo.fur.dispose();
    geo.claws.dispose();
  }, [geo]);
  const dark = useMemo(() => new THREE.Color(bare ? 0x8a6a5c : color).multiplyScalar(bare ? 1 : 0.45).getHex(), [color, bare]);
  if (bare) {
    return (
      <group>
        <mesh geometry={geo.fur} castShadow>
          <meshStandardMaterial color={BARE_PAW} roughness={0.55} />
        </mesh>
        <mesh geometry={geo.claws}>
          <meshStandardMaterial color={dark} roughness={0.4} />
        </mesh>
      </group>
    );
  }
  return (
    <group>
      {skin ? (
        <mesh geometry={geo.fur} material={skin} castShadow />
      ) : (
        <mesh geometry={geo.fur} castShadow>
          <meshStandardMaterial color={color} roughness={0.78} />
        </mesh>
      )}
      {/* the coat runs on down over the paw: its shells, as on the leg above (without them the fur
          stopped at the ankle in a ring, over a bare shiny paw — a sock and a slipper) */}
      {skin && fur.map((m, i) => <mesh key={`fur${i}`} geometry={geo.fur} material={m} />)}
      <mesh geometry={geo.claws} castShadow>
        <meshStandardMaterial color={dark} roughness={0.45} />
      </mesh>
    </group>
  );
}

// A hoof: a big solid keratin block, flat on the ground, with a cleft (ungulate).
// (a wedge, its toe ahead of the leg: see feet.ts hoofGeometry)
function Hoof({ f, color }: { f: MeshFeature; color: number }) {
  const r = Math.max(f.radius, 0.06);
  const horn = useMemo(() => new THREE.Color(color).multiplyScalar(0.4).getHex(), [color]);
  const geo = useMemo(() => hoofGeometry(r), [r]);
  useEffect(() => () => {
    geo.horn.dispose();
    geo.cleft.dispose();
  }, [geo]);
  return (
    <group>
      <mesh geometry={geo.horn} castShadow>
        <meshStandardMaterial color={horn} roughness={0.42} metalness={0.06} />
      </mesh>
      <mesh geometry={geo.cleft}>
        <meshStandardMaterial color={0x0e0a07} roughness={0.6} />
      </mesh>
    </group>
  );
}

// A hand: a palm + four fingers and a thumb, oriented along the arm (primate).
function Hand({ f, color }: { f: MeshFeature; color: number }) {
  // a hand is broader and longer than the wrist it ends (at the wrist's own radius it vanished)
  const r = Math.max(f.radius, 0.06) * 1.45;
  return (
    <group quaternion={f.quat}>
      <mesh scale={[r * 0.95, r * 0.42, r * 0.85]} castShadow>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.72} />
      </mesh>
      {[-0.5, -0.17, 0.17, 0.5].map((x, i) => (
        <mesh key={i} position={[x * r * 0.85, 0, r * 0.95]} rotation={[Math.PI / 2 - 0.2, 0, 0]} scale={[r * 0.13, r * 0.13, r * 0.95]} castShadow>
          <cylinderGeometry args={[1, 0.8, 1, 6]} />
          <meshStandardMaterial color={color} roughness={0.72} />
        </mesh>
      ))}
      <mesh position={[-r * 0.6, 0, r * 0.3]} rotation={[Math.PI / 2, 0, 0.7]} scale={[r * 0.13, r * 0.13, r * 0.6]} castShadow>
        <cylinderGeometry args={[1, 0.8, 1, 6]} />
        <meshStandardMaterial color={color} roughness={0.72} />
      </mesh>
    </group>
  );
}

// An ape's knuckle-walking fist or its long-toed hind foot (apeLimbs.ts): the back of the hand and the
// top of the foot in the body's own coat, the fingers and toes in the bare skin of its face.
function ApeLimb({ f, skin, phenotype, fist = false }: { f: MeshFeature; skin: THREE.Material; phenotype: Phenotype; fist?: boolean }) {
  const r = Math.max(f.radius, 0.06);
  const node = phenotype.nodes[f.idx];
  const geo = useMemo(() => {
    const side = node.pos[0] >= 0 ? 1 : -1;
    let g;
    if (fist) {
      // the floor is where the feet stand; a fist reaches down to it (but no further than a hand's length)
      let floor = Infinity;
      for (const n of phenotype.nodes) if (n.kind === 'terminal' && n.part?.kind === 'leg') floor = Math.min(floor, n.pos[1] - n.radius);
      g = fistGeometry(r, Math.min(Math.max(node.pos[1] - floor, 0.8 * r), 2.2 * r), side);
    } else g = apeFootGeometry(r, side);
    bakeSkin(g.fur, node.pos);
    // (it has no pile of its own: shaded like the furred limb above it, not a pale cuff under it)
    (g.fur.getAttribute('aAO').array as Float32Array).fill(0.45);
    return g;
  }, [r, node, phenotype, fist]);
  useEffect(() => () => {
    geo.fur.dispose();
    geo.bare.dispose();
  }, [geo]);
  // (the face's own bare skin, a shade darker: at half its tone the fingers were black beads)
  const bare = useMemo(() => new THREE.Color(faceMaskOf(phenotype)?.color ?? 0x3a2a22).multiplyScalar(0.72).getHex(), [phenotype]);
  return (
    <group>
      <mesh geometry={geo.fur} material={skin} castShadow />
      <mesh geometry={geo.bare} castShadow>
        <meshStandardMaterial color={bare} roughness={0.8} />
      </mesh>
    </group>
  );
}

// A theropod's hand (feet.ts): three short clawed fingers in the body's own covering.
function ClawedHand({ f, skin, phenotype }: { f: MeshFeature; skin: THREE.Material; phenotype: Phenotype }) {
  // (the wrist of so small an arm is a few hundredths across: at its own size the hand vanished)
  const r = Math.max(f.radius, 0.045) * 1.15;
  const origin = phenotype.nodes[f.idx].pos;
  const geo = useMemo(() => {
    const g = clawedHandGeometry(r, f.quat);
    return { fingers: bakeSkin(g.fingers, origin), claws: g.claws };
  }, [r, f.quat, origin]);
  useEffect(() => () => {
    geo.fingers.dispose();
    geo.claws.dispose();
  }, [geo]);
  const claw = useMemo(() => new THREE.Color(shankColor(phenotype.genomeRef.seed)).multiplyScalar(0.35).getHex(), [phenotype]);
  return (
    <group>
      <mesh geometry={geo.fingers} material={skin} castShadow />
      <mesh geometry={geo.claws} castShadow>
        <meshStandardMaterial color={claw} roughness={0.4} />
      </mesh>
    </group>
  );
}

// A toed foot (feet.ts): a bird's four thin toes or a lizard's splayed five, in the body's own
// covering (the bare-shank keratin, for a bird), with dark claws.
function ToedFoot({ f, plan, skin, phenotype }: { f: MeshFeature; plan: FootPlan; skin: THREE.Material; phenotype: Phenotype }) {
  const r = Math.max(f.radius, 0.04);
  const origin = phenotype.nodes[f.idx].pos;
  const link = useMemo(() => lastLinkOf(phenotype, f.idx), [phenotype, f.idx]);
  // (a frog's hind feet are webbed; its hands are not)
  const webbed = useMemo(() => plan === 'frog' && isHindFoot(phenotype, f.idx), [plan, phenotype, f.idx]);
  // (a flightless bird — an ostrich, an emu — runs on three short thick toes, no hind one)
  const flightless = useMemo(() => plan === 'bird' && shaggyPlumage(phenotype), [plan, phenotype]);
  const geo = useMemo(() => {
    const g = toedFootGeometry(plan, r, link, f.style >= TALONED, webbed, flightless);
    const toes = bakeSkin(g.toes, origin);
    // the toes are all leg (a bird's are bare keratin to the claw)
    toes.setAttribute('aLeg', new THREE.BufferAttribute(new Float32Array(toes.getAttribute('position').count).fill(1), 1));
    return { toes, claws: g.claws };
  }, [plan, r, link, origin, f.style, webbed, flightless]);
  useEffect(() => () => {
    geo.toes.dispose();
    geo.claws.dispose();
  }, [geo]);
  const claw = useMemo(() => new THREE.Color(shankColor(phenotype.genomeRef.seed)).multiplyScalar(0.35).getHex(), [phenotype]);
  return (
    <group>
      <mesh geometry={geo.toes} material={skin} castShadow />
      <mesh geometry={geo.claws} castShadow>
        <meshStandardMaterial color={claw} roughness={0.4} />
      </mesh>
    </group>
  );
}

// A claw: a darker, pointed talon.
function DorsalSpike({ f, color, shape, horn = false }: { f: MeshFeature; color: number; shape?: readonly [number, number, number]; horn?: boolean }) {
  const r = Math.max(f.radius, 0.06);
  const geo = useMemo(() => dorsalSpikeGeometry(r, f.quat, shape), [r, f.quat, shape]);
  useEffect(() => () => geo.dispose(), [geo]);
  // a BACK spine is horn, as the horns are: the coat's dark drawn toward pale keratin (see Horn). (At the
  // coat's dark x0.7 it was near black: from above, each a round dark hole in the back, a bullet hole.)
  const dark = useMemo(() => (horn ? new THREE.Color(color).lerp(new THREE.Color(0xcfc3a0), 0.5) : new THREE.Color(color).multiplyScalar(0.7)).getHex(), [color, horn]);
  return (
    <mesh geometry={geo} castShadow>
      <meshStandardMaterial color={dark} roughness={0.55} metalness={0.05} />
    </mesh>
  );
}

function Claw({ f, color }: { f: MeshFeature; color: number }) {
  const r = Math.max(f.radius, 0.06);
  const dark = useMemo(() => new THREE.Color(color).multiplyScalar(0.7).getHex(), [color]);
  return (
    <mesh rotation={[Math.PI, 0, 0]} scale={[r * 1.0, r * 1.7, r * 1.0]} castShadow>
      <coneGeometry args={[1, 1.4, 7]} />
      <meshStandardMaterial color={dark} roughness={0.55} metalness={0.05} />
    </mesh>
  );
}

/**
 * An ARTHROPOD's legs (a chitin body's, a myriapod's, or anything on three or more pairs): jointed
 * rods that run on into points.
 *
 * @param p - The grown body.
 */
function arthropodLegs(p: Phenotype): boolean {
  if (pointedLegs(p.genomeRef) || p.genomeRef.covering.type === 'chitin') return true;
  let legs = 0;
  for (const n of p.nodes) if (n.kind === 'terminal' && n.part?.kind === 'leg') legs++;
  return legs >= 6;
}

/**
 * An arthropod leg's tip, in the node's frame (+Z its last link's run): the link tapering on as the
 * body's own covering (`shell`), then a hardened point (`point`) reaching `len` along it.
 *
 * @param r - The leg's last radius.
 * @param len - The point's length.
 * @param quat - The node's orientation.
 * @param origin - The node, in the body frame.
 */
function legTipGeometry(r: number, len: number, quat: readonly number[], origin: readonly number[]): { shell: THREE.BufferGeometry; point: THREE.BufferGeometry } {
  const q = new THREE.Quaternion(quat[0], quat[1], quat[2], quat[3]);
  const cut = len * 0.5;
  // (it starts inside the leg's last node: the taper grows out of the skin with no collar)
  const shell = new THREE.CylinderGeometry(r * 0.46, r * 0.86, cut + r * 0.5, 10, 1, true);
  shell.rotateX(Math.PI / 2);
  shell.translate(0, 0, (cut - r * 0.5) / 2);
  shell.applyQuaternion(q);
  shell.computeVertexNormals();
  bakeSkin(shell, origin);
  const point = new THREE.ConeGeometry(r * 0.47, len - cut, 10);
  point.rotateX(Math.PI / 2);
  point.translate(0, 0, cut + (len - cut) / 2);
  point.applyQuaternion(q);
  return { shell, point };
}

// A leg that runs on into a POINT (an insect's tarsus, a spider's, a crab's dactyl, a myriapod's): the
// last link tapers on in the body's own covering to a slim dark point on the ground `reach` below the
// leg's last node. (A dark cone as wide as the leg or wider, capping its end, was a tack pushed into it.)
function LegTip({ f, color, skin, origin, reach }: { f: MeshFeature; color: number; skin?: THREE.Material; origin: readonly number[]; reach: number }) {
  const r = Math.max(f.radius, 0.04);
  const dark = useMemo(() => new THREE.Color(color).multiplyScalar(0.5).getHex(), [color]);
  // the node's +Z is its last link's run: how steeply that falls sets how long a point reaches the ground
  const fall = useMemo(() => -new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(f.quat[0], f.quat[1], f.quat[2], f.quat[3])).y, [f.quat]);
  const len = Math.min(Math.max(reach, 0.04) / Math.max(fall, 0.45), 0.6) + r * 0.9;
  const geo = useMemo(() => legTipGeometry(r, len, f.quat, origin), [r, len, f.quat, origin]);
  useEffect(() => () => {
    geo.shell.dispose();
    geo.point.dispose();
  }, [geo]);
  return (
    <group>
      {skin ? (
        <mesh geometry={geo.shell} material={skin} castShadow />
      ) : (
        <mesh geometry={geo.shell} castShadow>
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
      )}
      <mesh geometry={geo.point} castShadow>
        <meshStandardMaterial color={dark} roughness={0.35} metalness={0.05} />
      </mesh>
    </group>
  );
}

// A horn: a keratin sheath sweeping back from its root, ringed toward its base (horn.ts).
function Horn({ f, color, seed, phenotype }: { f: MeshFeature; color: number; seed: number; phenotype: Phenotype }) {
  const keratin = useMemo(() => new THREE.Color(color).lerp(new THREE.Color(0xcfc3a0), 0.4).getHex(), [color]);
  // (each creature's horns their own curve; a mammal's ringed, a reptile's smooth) — drawn whole from its
  // root on the skull (see hornReachOf)
  const { r, reach } = useMemo(() => hornReachOf(phenotype, f), [phenotype, f]);
  const geo = useMemo(() => hornGeometry(r, f.quat, unitHash(seed, 0x40e), true, reach), [r, f.quat, seed, reach]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} castShadow>
      <meshStandardMaterial color={keratin} vertexColors roughness={0.5} metalness={0.05} />
    </mesh>
  );
}

/**
 * A horn grown as links from the skull, drawn whole: one keratin sheath from its root (the first horn
 * node, at the skull) along the links' heading, as long as the links and the sheath its tip would have
 * grown, its girth at the root the root link's. (Its links meshed as skin and a sheath drawn on from the
 * last node, every horn was a pencil: a fat stub with a thin pale needle on its point.)
 *
 * @param p - The grown body.
 * @param f - The horn's feature.
 * @returns The root's radius and the horn's reach.
 */
export function hornReachOf(p: Phenotype, f: MeshFeature): { r: number; reach: HornReach } {
  const parent = new Map(p.edges.map(([a, b]) => [b, a]));
  let root = f.idx;
  while (parent.has(root) && p.nodes[parent.get(root)!].part?.kind === 'horn') root = parent.get(root)!;
  const tip = p.nodes[f.idx];
  const tipR = Math.max(f.radius, 0.06);
  if (root === f.idx) return { r: tipR, reach: {} };
  const base = p.nodes[root];
  // (from where the root link leaves the skull: the root node itself)
  const origin: Vec3 = [base.pos[0] - tip.pos[0], base.pos[1] - tip.pos[1], base.pos[2] - tip.pos[2]];
  const along = Math.hypot(origin[0], origin[1], origin[2]);
  const aim: Vec3 = along > 1e-9 ? [-origin[0] / along, -origin[1] / along, -origin[2] / along] : [0, 1, 0];
  const r = Math.max(base.radius, tipR);
  return { r, reach: { origin, aim, len: along + HORN_LEN * tipR } };
}

// Crystal shards: a cluster of pointed six-sided prisms in the body's own colour, lighter and lit from
// within — glassy, never see-through enough to need the scene drawn twice behind them.
function Shards({ f, palette, seed }: { f: MeshFeature; palette: Phenotype['genomeRef']['palette']; seed: number }) {
  const r = Math.max(f.radius, 0.06);
  const geo = useMemo(() => shardGeometry(r, (seed ^ Math.imul(f.idx + 1, 0x9e3779b1)) >>> 0), [r, seed, f.idx]);
  useEffect(() => () => geo.dispose(), [geo]);
  // the body's own stone, brighter only where a face catches the light (paled toward white and lit from
  // within by the same pale tint, every prism was one flat chalky value: glued on, another material)
  const tint = useMemo(() => coatMain(palette).lerp(new THREE.Color(0xffffff), 0.12), [palette]);
  const core = useMemo(() => coatMain(palette), [palette]);
  return (
    <group quaternion={f.quat}>
      <mesh geometry={geo} castShadow>
        <meshPhysicalMaterial color={tint} roughness={0.05} metalness={0} clearcoat={1} clearcoatRoughness={0.03} emissive={core} emissiveIntensity={0.12} envMapIntensity={1.4} transparent opacity={0.8} flatShading />
      </mesh>
    </group>
  );
}

// A pincer: a crab's claw — a swollen palm in the creature's own skin, two curved fingers closing on
// each other, dark at the points (claw.ts).
function Pincer({ f, color, skin, origin }: { f: MeshFeature; color: number; skin?: THREE.Material; origin: readonly number[] }) {
  // a claw on an arm (a crab's) is turned at the wrist to fold it in across the face (see claw.ts)
  const arm = f.kind === 'arm';
  const r = Math.max(f.radius, 0.06);
  const geo = useMemo(() => {
    const g = clawGeometry(r, arm ? wristQuat(f.quat, origin, r) : f.quat);
    bakeSkin(g.shell, origin);
    return g;
  }, [r, f.quat, origin, arm]);
  useEffect(() => () => {
    geo.shell.dispose();
    geo.tips.dispose();
  }, [geo]);
  const dark = useMemo(() => new THREE.Color(color).multiplyScalar(0.4).getHex(), [color]);
  return (
    <group>
      {skin ? (
        <mesh geometry={geo.shell} material={skin} castShadow />
      ) : (
        <mesh geometry={geo.shell} castShadow>
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
      )}
      <mesh geometry={geo.tips} castShadow>
        <meshStandardMaterial color={dark} roughness={0.32} metalness={0.05} />
      </mesh>
    </group>
  );
}

// A fin, built in the body frame from its aim (wings.ts buildFin): a raked dorsal sail, swept
// pectoral and pelvic paddles lying along the flank, a forked caudal fan — sized to the body's girth.
function Fin({ f, color, lite = false, phenotype, surface = 'hybrid' }: { f: MeshFeature; color: number; lite?: boolean; phenotype: Phenotype; surface?: SkinSurface }) {
  const build = useMemo(() => finOf(f, phenotype, surface), [f, phenotype, surface]);
  useEffect(() => () => build.membrane.dispose(), [build]);
  const ray = useMemo(() => new THREE.Color(color).multiplyScalar(0.6).getHex(), [color]);
  const bones = useMemo(
    () =>
      build.rays.map((r) => {
        const d = r.b.clone().sub(r.a);
        const len = Math.max(d.length(), 1e-4);
        const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
        const mid = r.a.clone().add(r.b).multiplyScalar(0.5);
        return { pos: [mid.x, mid.y, mid.z] as [number, number, number], quat: [q.x, q.y, q.z, q.w] as [number, number, number, number], len };
      }),
    [build],
  );
  const w = Math.max(0.006, bones.length ? bones[0].len * 0.012 : 0.01);
  return (
    <group>
      <mesh geometry={build.membrane} castShadow>
        <meshPhysicalMaterial color={color} roughness={0.45} sheen={0.4} side={THREE.DoubleSide} transparent opacity={0.9} />
      </mesh>
      {!lite && bones.map((b, i) => (
        <mesh key={i} position={b.pos} quaternion={b.quat}>
          <cylinderGeometry args={[w * 0.5, w, b.len, 4]} />
          <meshStandardMaterial color={ray} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * A fin feature's geometry as its body wears it (body frame, origin at the fin's node).
 *
 * @param f - The fin's feature.
 * @param phenotype - The grown body.
 * @param surface - The skin it sits on.
 * @returns The fin's build.
 */
export function finOf(f: MeshFeature, phenotype: Phenotype, surface: SkinSurface = 'hybrid'): FinBuild {
  const q = new THREE.Quaternion(f.quat[0], f.quat[1], f.quat[2], f.quat[3]);
  const aim = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const kind = finKindOf(aim, f.kind);
  const g = finGirth(phenotype, f.idx, kind, f.radius);
  const cut = finCutOf(f.style);
  // a fin along the midline of a back or a belly (a bony fish's sail and keel are three body-girths
  // long) stands on the skin all the way: its root is traced down the surface under its chord.
  // Run straight out from its root point, a fish's sail hung in the air over the back's fall to the
  // tail — a third of a body unit of daylight under its rear end, 0.7 at the worst.
  const root = cut !== 'plain' && (kind === 'dorsal' || kind === 'anal') ? finRoot(phenotype, f.idx, kind, aim, g, surface) : undefined;
  const build = buildFin(kind, aim, g, finScaleOf(f.style), cut, root);
  // …and a bony fish's pectoral stands on the skin (finSeat)
  const d = finSeat(phenotype, f.idx, kind, cut, surface);
  if (d) {
    build.membrane.translate(d.x, d.y, d.z);
    for (const r of build.rays) {
      r.a.add(d);
      r.b.add(d);
    }
  }
  return build;
}

/**
 * The skin's height under a fin's chord: for a distance `along` back from the fin's root point (forward
 * if negative), how far the surface stands along the fin's aim relative to where it stands at the root.
 * Sampled along the chord and read off between the samples.
 *
 * @param p - The grown body.
 * @param idx - The fin's node.
 * @param kind - Which fin.
 * @param aim - The fin's aim.
 * @param g - The fin's girth.
 * @param surface - The skin it sits on.
 */
function finRoot(p: Phenotype, idx: number, kind: 'dorsal' | 'anal', aim: THREE.Vector3, g: number, surface: SkinSurface): (along: number) => number {
  const prims = surfacePrims(p, surface);
  const o = p.nodes[idx].pos;
  const chord = finChord(kind, aim);
  const STEP = 0.4 * g;
  const FROM = -4, TO = 7; // (covers a sail's whole base, 1.3 girths ahead of the root to 2 behind, with room)
  const heights: number[] = [];
  for (let i = FROM; i <= TO; i++) {
    const a = i * STEP;
    const hit = projectToSurface(prims, [], [o[0] + chord.x * a, o[1] + chord.y * a, o[2] + chord.z * a]);
    heights.push((hit.p[0] - o[0]) * aim.x + (hit.p[1] - o[1]) * aim.y + (hit.p[2] - o[2]) * aim.z);
  }
  const h0 = heights[-FROM];
  return (along: number) => {
    const u = Math.min(TO - FROM, Math.max(0, along / STEP - FROM));
    const i = Math.min(TO - FROM - 1, Math.floor(u));
    return heights[i] + (heights[i + 1] - heights[i]) * (u - i) - h0;
  };
}

/**
 * An arthropod of tagmata: its legs hang from a section past the trunk (a thorax ahead of the abdomen).
 *
 * @param p - The grown body.
 */
function tagmata(p: Phenotype): boolean {
  const parent = new Int32Array(p.nodes.length).fill(-1);
  for (const [a, b] of p.edges) parent[b] = a;
  return p.nodes.some((n, i) => n.part?.kind === 'leg' && parent[i] >= 0 && p.nodes[parent[i]].kind === 'spine' && (p.nodes[parent[i]].segment ?? 0) > 0);
}

// A frill: half a ruff of ribbed skin round the neck — the pair is the whole collar (frill.ts).
function Frill({ f, color, phenotype }: { f: MeshFeature; color: number; phenotype: Phenotype }) {
  const geo = useMemo(() => {
    const parent = new Int32Array(phenotype.nodes.length).fill(-1);
    for (const [a, b] of phenotype.edges) parent[b] = a;
    let c = parent[f.idx];
    while (c >= 0 && phenotype.nodes[c].kind !== 'spine') c = parent[c];
    const node = phenotype.nodes[f.idx];
    const neck = c >= 0 ? phenotype.nodes[c] : node;
    const neckR = neck.radius * Math.min(neck.scale?.[0] ?? 1, neck.scale?.[1] ?? 1);
    const plan = frillPlan(neckR, Math.max(f.radius, 0.06) * 2.1, node.pos[0] >= neck.pos[0] ? 1 : -1);
    const offset: [number, number, number] = [neck.pos[0] - node.pos[0], neck.pos[1] - node.pos[1], neck.pos[2] - node.pos[2]];
    return frillGeometry(plan, offset, new THREE.Color(color), coatPattern(phenotype.genomeRef.palette));
  }, [f.idx, f.radius, color, phenotype]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} castShadow>
      <meshStandardMaterial vertexColors roughness={0.55} metalness={0.0} side={THREE.DoubleSide} />
    </mesh>
  );
}

// A wing, built from the SHOULDER in the body frame (see wings.ts): a folded feathered wing for a
// feathered creature on two legs, the same plumage held raised and open on four (a griffin's), a
// spread membrane (arm + finger bones + scalloped billowing skin) otherwise.
// The feature group sits at the wing's tip node, so the build is offset back to the shoulder.
//
// The build is shared by every body of the phenotype and kept a while after the last lets it go, like a skin
// (geometryCache.ts): a folded wing is laid to the flank point by point through the body's field, tens of
// milliseconds a wing, and a flock coming into view built all of theirs in one frame (650 ms of the second it
// took to come down to the ground on a planet). The World's build queue makes them ahead (prebuildWing).

type WingBuild = ReturnType<typeof wingSteps> extends Generator<unknown, infer B> ? B : never;
const WINGS = new WeakMap<Phenotype, Map<number, { b: WingBuild; refs: number; timer: ReturnType<typeof setTimeout> | null }>>();
/**
 * how long a wing nobody wears is kept: one made ready ahead of its body's first render waits to be let in,
 * and one just let go is often worn again a moment later
 */
const WING_KEEP_MS = 20_000;

function sweepWing(p: Phenotype, idx: number, ms = WING_KEEP_MS): void {
  const e = WINGS.get(p)?.get(idx);
  if (!e) return;
  if (e.timer) clearTimeout(e.timer);
  e.timer = setTimeout(() => {
    e.timer = null;
    if (e.refs > 0) return;
    e.b.w.surface.dispose();
    e.b.spread?.dispose();
    e.b.open?.surface.dispose();
    WINGS.get(p)?.delete(idx);
  }, ms);
}

/** wings begun ahead of their bodies' first render and not yet finished (prebuildWing) */
const BEGUN = new WeakMap<Phenotype, Map<number, ReturnType<typeof wingSteps>>>();

function keepWing(p: Phenotype, idx: number, b: WingBuild): WingBuild {
  let byIdx = WINGS.get(p);
  if (!byIdx) WINGS.set(p, (byIdx = new Map()));
  byIdx.set(idx, { b, refs: 0, timer: null });
  sweepWing(p, idx); // (never worn: still let go in time)
  return b;
}

/**
 * The shared build of a phenotype's wing (the feature at its tip), made now if it is not yet (finishing one
 * begun ahead, rather than starting it again).
 *
 * @param p - The grown body.
 * @param f - The wing's feature.
 */
function wingFor(p: Phenotype, f: MeshFeature): WingBuild {
  const e = WINGS.get(p)?.get(f.idx);
  if (e) return e.b;
  const begun = BEGUN.get(p)?.get(f.idx);
  if (begun) {
    BEGUN.get(p)!.delete(f.idx);
    for (;;) {
      const r = begun.next();
      if (r.done) return keepWing(p, f.idx, r.value);
    }
  }
  return keepWing(p, f.idx, makeWing(p, f));
}

/**
 * A body's wings (the features drawn as wings).
 *
 * @param p - The grown body.
 */
function wingFeatures(p: Phenotype): MeshFeature[] {
  return buildMeshData(p).features.filter((f) => f.type === 'fin' && f.kind === 'wing');
}

/**
 * Has this body every wing built? (A wingless body has.)
 *
 * @param p - The grown body.
 */
export function wingsBuilt(p: Phenotype): boolean {
  if (!p.nodes.some((n) => n.part?.kind === 'wing')) return true;
  const byIdx = WINGS.get(p);
  return wingFeatures(p).every((f) => byIdx?.has(f.idx));
}

/**
 * The surfaces of a body's wings built so far, in the order its features list them (for the tests).
 *
 * @param p - The grown body.
 */
export function builtWings(p: Phenotype): THREE.BufferGeometry[] {
  const byIdx = WINGS.get(p);
  return wingFeatures(p).flatMap((f) => {
    const e = byIdx?.get(f.idx);
    return e ? [e.b.w.surface] : [];
  });
}

/**
 * Build some of a body's first wing not yet built, ahead of its first render: until `over()` says the time
 * is up (at least a few vertices of it), the rest at the next call. False if there was none to build.
 *
 * @param p - The grown body.
 * @param over - Returns true when the time is up.
 */
export function prebuildWing(p: Phenotype, over: () => boolean = () => false): boolean {
  if (!p.nodes.some((n) => n.part?.kind === 'wing')) return false;
  const byIdx = WINGS.get(p);
  const f = wingFeatures(p).find((x) => !byIdx?.has(x.idx));
  if (!f) return false;
  let begun = BEGUN.get(p);
  if (!begun) BEGUN.set(p, (begun = new Map()));
  let steps = begun.get(f.idx);
  if (!steps) begun.set(f.idx, (steps = wingSteps(p, f)));
  do {
    const r = steps.next();
    if (r.done) {
      begun.delete(f.idx);
      keepWing(p, f.idx, r.value);
      return true;
    }
  } while (!over());
  return true;
}

function Wing({ f, color, phenotype, lite = false }: { f: MeshFeature; color: number; phenotype: Phenotype; lite?: boolean }) {
  const build = useMemo(() => wingFor(phenotype, f), [phenotype, f]);
  useEffect(() => {
    const e = WINGS.get(phenotype)?.get(f.idx);
    if (!e) return;
    e.refs++;
    if (e.timer) {
      clearTimeout(e.timer);
      e.timer = null;
    }
    return () => {
      e.refs = Math.max(0, e.refs - 1);
      if (e.refs === 0) sweepWing(phenotype, f.idx);
    };
  }, [phenotype, f, build]);
  return <WingDrawn build={build} color={color} lite={lite} />;
}

/**
 * The wing's geometry, laid out from its shoulder (pure but for three's objects: shared, see wingFor).
 *
 * @param phenotype - The grown body.
 * @param f - The wing's feature.
 */
function makeWing(phenotype: Phenotype, f: MeshFeature): WingBuild {
  const steps = wingSteps(phenotype, f);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/**
 * makeWing a little at a time: it pauses while laying the folded wing to the flank (see conformSteps).
 *
 * @param phenotype - The grown body.
 * @param f - The wing's feature.
 * @yields At each pause, once the steps so far are done.
 */
function* wingSteps(phenotype: Phenotype, f: MeshFeature) {
  const g = phenotype.genomeRef;
  const feathered = g.covering.type === 'feathers';
  const raised = wingCarriage(feathered, legBearer(g).appendages.filter((a) => a.kind === 'leg').length) === 'raised';
  {
    // walk back from the tip to the shoulder (the first wing node off the body)
    const parent = new Int32Array(phenotype.nodes.length).fill(-1);
    for (const [a, b] of phenotype.edges) parent[b] = a;
    let root = f.idx;
    while (parent[root] >= 0 && phenotype.nodes[parent[root]].part?.kind === 'wing') root = parent[root];
    const shoulder = phenotype.nodes[root].pos;
    const tip = phenotype.nodes[f.idx].pos;
    const side = shoulder[0] >= 0 ? 1 : -1;
    // size the wing off the trunk it has to carry, nudged by the part's own thickness gene
    const trunk = phenotype.nodes.filter((n) => n.kind === 'spine' && (n.segment ?? 0) === 0);
    const { openS, trunkLen, girth, gene } = wingOpenSpan(phenotype, f.radius);
    const pal = g.palette;
    const plumage = coatMain(pal);
    const accent = coatPattern(pal);
    // (a bird of prey's long wing lies down the line of its back, to its tail — see longWingFold)
    const long = feathered && !raised && f.style >= LONG_WING ? longWingFold(phenotype, side) : null;
    const foldS = long ? long.S : (trunkLen * 1.05 + girth * 0.9) * (0.85 + gene * 0.3);
    // (the wing's own gene counts for more than it did — the same at a typical 0.4, half again
    // at 0.9 — so a body bred or built for big wings gets them: see wingOpenSpan)
    // a feathered wing on a four-legged body is held up and half open, to the span a membrane wing
    // on the same body would have (wings.ts wingCarriage)
    // (a membrane wing folds along the flank at rest, as a bat's or a dragon's does, and opens to fly)
    // a folded wing tucks against the UPPER FLANK (a bird's wing lies along its side, not on its
    // spine): anchor it on the trunk node nearest the shoulder, out at its side and a little above
    // the midline, slightly forward — rather than at the dorsal attach point the gene aimed for.
    let anchor: readonly number[] = shoulder;
    if (trunk.length) {
      let near = trunk[0];
      for (const n of trunk) if (Math.abs(n.pos[2] - shoulder[2]) < Math.abs(near.pos[2] - shoulder[2])) near = n;
      const rx = near.radius * (near.scale?.[0] ?? 1);
      // (a membrane wing's arm roots at the upper corner of the shoulder, its humerus buried in the
      // body — from the dorsal attach point it stuck out of the spine like a broom handle)
      // (…at the shoulders: see wingShoulder)
      anchor = feathered && !raised
        ? [near.pos[0] + side * rx * SHORT_WING_SEAT.out, near.pos[1] + near.radius * SHORT_WING_SEAT.up, near.pos[2] + near.radius * SHORT_WING_SEAT.fwd]
        : (wingShoulder(phenotype, side) ?? [near.pos[0] + side * rx * 0.55, near.pos[1] + near.radius * 0.5, near.pos[2] + near.radius * 0.2]);
    }
    if (long) anchor = long.anchor;
    // (a songbird's short leaf runs down the slope of its back onto its tail: see shortWingLie)
    const lie = feathered && !raised && !long ? shortWingLie(phenotype, side, anchor, foldS) : null;
    const w = raised
      ? buildSpreadFeatheredWing(side, openS, plumage, accent, 0.62 + 0.2 * (g.seed % 7) / 7)
      : feathered
        ? buildFeatheredWing(side, lie ? lie.S : foldS, plumage, accent, long?.axis ?? lie?.axis)
        : // (at rest the fold is laid to the body it hangs on: see restingFold)
          buildFoldedMembraneWing(side, restingFold(phenotype, foldedSpan(phenotype, f.radius), wingShoulder(phenotype, side) ?? shoulder));
    // the flight posture: the same plumage opened out — a wing reaches further spread than folded
    const spread = feathered ? buildSpreadFeatheredWing(side, raised ? openS * 1.1 : foldS * 1.35, plumage, accent).surface : null;
    const open = feathered ? null : buildMembraneWing(side, foldedSpan(phenotype, f.radius) / MEMBRANE_FOLD, 0.55 + 0.3 * (g.seed % 7) / 7);
    // (an upright body pitches forward to fly: its spread wings are built tilted back by as much, so
    // they come out level — see flightLevel)
    const level = spread ? flightLevel(phenotype) : 0;
    if (spread && level > 0) spread.rotateX(-level);
    const off: [number, number, number] = [anchor[0] - tip[0], anchor[1] - tip[1], anchor[2] - tip[2]];
    if (!raised) {
      // wrap the folded wing around the flank (the same field the hybrid skin is meshed from) — and a
      // folded membrane wing's bones with it, joint by joint, so the arm lies on the skin, not in it
      const prims = surfacePrims(phenotype, 'hybrid');
      const field = (x: number, y: number, z: number) => fieldAt(prims, x, y, z);
      yield* conformSteps(w.surface, field, anchor, girth * 0.04, w.lift);
      if (!feathered) {
        const joints: THREE.Vector3[] = [];
        for (const b of w.bones) joints.push(b.a, b.b);
        if (w.wrist) joints.push(w.wrist);
        const pts = new THREE.BufferGeometry().setFromPoints(joints);
        conformToSurface(pts, field, anchor, girth * 0.08);
        const at = pts.getAttribute('position');
        joints.forEach((j, i) => j.set(at.getX(i), at.getY(i), at.getZ(i)));
        pts.dispose();
      }
    }
    const boneOf = (b: { a: THREE.Vector3; b: THREE.Vector3; r0: number; r1: number; buried?: boolean }) => {
      const d = b.b.clone().sub(b.a);
      const len = Math.max(d.length(), 1e-4);
      const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
      const mid = b.a.clone().add(b.b).multiplyScalar(0.5);
      return { pos: [mid.x, mid.y, mid.z] as [number, number, number], quat: [q.x, q.y, q.z, q.w] as [number, number, number, number], len, r0: b.r0, r1: b.r1, buried: b.buried };
    };
    const openBones = open ? open.bones.map(boneOf) : [];
    const bones = w.bones.map(boneOf);
    return { w, off, bones, side, spread, open, openBones, feathered };
  }
}

/** A wing as drawn: folded or spread with the body's flight, beating at the shoulder. */
function WingDrawn({ build, color, lite }: { build: WingBuild; color: number; lite: boolean }) {
  // flight: fold ↔ spread, and the wingbeat as a roll about the body axis at the shoulder
  const flight = useContext(FlightContext);
  const flapRef = useRef<THREE.Group>(null);
  const foldRef = useRef<THREE.Mesh>(null);
  const spreadRef = useRef<THREE.Mesh>(null);
  const foldGroup = useRef<THREE.Group>(null);
  const openGroup = useRef<THREE.Group>(null);
  useFrame(() => {
    const sp = flight ? flight.spread : 0;
    if (flapRef.current) flapRef.current.rotation.z = build.side * (flight ? flight.flap * sp : 0);
    const folded = !(build.spread || build.open) || sp < 0.35;
    // opening out: the spread wing grows from the folded length as it unfolds
    const opening = 0.55 + 0.45 * THREE.MathUtils.smoothstep(sp, 0.35, 1);
    for (const o of [foldRef.current, foldGroup.current]) if (o) o.visible = folded;
    for (const o of [spreadRef.current, openGroup.current]) {
      if (!o) continue;
      o.visible = !folded;
      o.scale.setScalar(opening);
    }
  });
  // the arm and finger bones wear the wing's own skin, deeper (a flat dark cylinder read as a stick laid
  // on the membrane; at 0.7 of the skin's colour against the web's 0.85 the frame did not show, and a
  // folded wing was a flat green triangle with no arm in it)
  const bone = useMemo(() => new THREE.Color(color).multiplyScalar(WING_BONE_SHADE).getHex(), [color]);
  const skin = useMemo(() => new THREE.Color(color).multiplyScalar(MEMBRANE_SHADE).getHex(), [color]);
  const feathered = build.feathered;
  return (
    <group position={build.off}>
     <group ref={flapRef}>
      {feathered ? (
        <>
          <mesh ref={foldRef} geometry={build.w.surface} castShadow>
            <meshPhysicalMaterial vertexColors roughness={0.72} sheen={0.6} sheenRoughness={0.4} side={THREE.DoubleSide} />
          </mesh>
          {build.spread && (
            <mesh ref={spreadRef} geometry={build.spread} visible={false} castShadow>
              <meshPhysicalMaterial vertexColors roughness={0.72} sheen={0.6} sheenRoughness={0.4} side={THREE.DoubleSide} />
            </mesh>
          )}
        </>
      ) : (
        <>
          {/* at rest folded along the flank; in flight opened out (see buildFoldedMembraneWing) */}
          <group ref={foldGroup}>
            <MembraneWing surface={build.w.surface} bones={build.bones} wrist={build.w.wrist} skin={skin} bone={bone} lite={lite} />
          </group>
          {build.open && (
            <group ref={openGroup} visible={false}>
              <MembraneWing surface={build.open.surface} bones={build.openBones} wrist={build.open.wrist} skin={skin} bone={bone} lite={lite} />
            </group>
          )}
        </>
      )}
     </group>
    </group>
  );
}

type WingBoneMesh = { pos: [number, number, number]; quat: [number, number, number, number]; len: number; r0: number; r1: number; buried?: boolean };
// A membrane wing as drawn: its skin, the arm and finger bones in the wing's own skin a shade deeper,
// and the thumb claw at the wrist.
function MembraneWing({ surface, bones, wrist, skin, bone, lite }: { surface: THREE.BufferGeometry; bones: WingBoneMesh[]; wrist: THREE.Vector3 | null; skin: number; bone: number; lite: boolean }) {
  return (
    <>
      <mesh geometry={surface} castShadow>
        <meshPhysicalMaterial color={skin} roughness={0.62} sheen={0.3} sheenRoughness={0.5} side={THREE.DoubleSide} transparent opacity={0.93} />
      </mesh>
      {!lite && bones.map((b, i) => b.buried ? null : (
        <group key={i} position={b.pos} quaternion={b.quat}>
          <mesh castShadow>
            <cylinderGeometry args={[b.r1, b.r0, b.len, 10]} />
            <meshStandardMaterial color={bone} roughness={0.55} />
          </mesh>
          {/* rounded joints: knuckles at both ends, not flat-cut tube ends */}
          <mesh position={[0, -b.len / 2, 0]}>
            <sphereGeometry args={[b.r0, 10, 8]} />
            <meshStandardMaterial color={bone} roughness={0.55} />
          </mesh>
          <mesh position={[0, b.len / 2, 0]}>
            <sphereGeometry args={[b.r1, 8, 6]} />
            <meshStandardMaterial color={bone} roughness={0.55} />
          </mesh>
        </group>
      ))}
      {!lite && wrist && bones.length > 0 && (
        <mesh position={[wrist.x, wrist.y + bones[0].r1 * 0.6, wrist.z]} rotation={[-0.4, 0, 0]} castShadow>
          <coneGeometry args={[bones[0].r1 * 0.7, bones[0].r1 * 3.2, 7]} />
          <meshStandardMaterial color={0x2a2420} roughness={0.45} />
        </mesh>
      )}
    </>
  );
}

// A feathered tail: a fan of long rectrices spread behind the tail tip (wings.ts), sized to the trunk.
/**
 * A feathered tail's fan, as buildTailFan takes it: the fan's node (its terminal tail part), the trunk node
 * its coverts come out of (the nearest to the fan's root), its length and droop and colours. Null for none.
 *
 * @param phenotype - The grown body.
 */
function tailFanSpec(phenotype: Phenotype) {
  const g = phenotype.genomeRef;
  const fanIdx = phenotype.nodes.findIndex((n) => n.kind === 'terminal' && n.part?.kind === 'tail');
  if (fanIdx < 0) return null;
  const fan = phenotype.nodes[fanIdx];
  const trunkIdx = phenotype.nodes.map((n, i) => (n.kind === 'spine' && (n.segment ?? 0) === 0 ? i : -1)).filter((i) => i >= 0);
  let girth = 0.3;
  let z0 = Infinity, z1 = -Infinity;
  for (const i of trunkIdx) {
    const n = phenotype.nodes[i];
    girth = Math.max(girth, n.radius);
    z0 = Math.min(z0, n.pos[2] - n.radius);
    z1 = Math.max(z1, n.pos[2] + n.radius);
  }
  const len = Number.isFinite(z1 - z0) ? z1 - z0 : 1;
  // its coverts come out of the rump: the trunk node nearest the tail's root, from the fan's root
  let nearIdx = -1;
  let rump: TailRump | undefined;
  if (trunkIdx.length) {
    const gap = (i: number) => {
      const n = phenotype.nodes[i];
      return Math.hypot(n.pos[0] - fan.pos[0], n.pos[1] - fan.pos[1], n.pos[2] - fan.pos[2]) - n.radius;
    };
    nearIdx = trunkIdx.reduce((a, b) => (gap(a) <= gap(b) ? a : b));
    const near = phenotype.nodes[nearIdx];
    rump = { at: new THREE.Vector3(near.pos[0] - fan.pos[0], near.pos[1] - fan.pos[1], near.pos[2] - fan.pos[2]), r: near.radius * Math.min(near.scale?.[0] ?? 1, near.scale?.[1] ?? 1) };
  }
  // (a little longer than it was: at a little over half the trunk, behind a hawk's wing tips it was a stub)
  // a banded coat's tail is barred across
  return {
    fanIdx,
    nearIdx,
    S: Math.max(len * 0.68, girth * 1.8),
    plumage: coatMain(g.palette),
    accent: coatPattern(g.palette),
    // (an upright body's hangs down the line of its back: see tailFanDroop)
    droop: tailFanDroop(phenotype),
    barred: g.covering.pattern === 'bands',
    rump,
  };
}

/** a tail fan's feathers (and their coverts) */
const TAIL_FAN_MAT = { vertexColors: true, roughness: 0.72, sheen: 0.6, sheenRoughness: 0.4, side: THREE.DoubleSide } as const;

function TailFan({ phenotype, part = 'all' }: { phenotype: Phenotype; part?: TailPart }) {
  const geo = useMemo(() => {
    const t = tailFanSpec(phenotype);
    return t ? buildTailFan(t.S, t.plumage, t.accent, t.droop, t.barred, t.rump, part) : null;
  }, [phenotype, part]);
  useEffect(() => () => geo?.dispose(), [geo]);
  if (!geo) return null;
  return (
    <mesh geometry={geo} castShadow>
      <meshPhysicalMaterial {...TAIL_FAN_MAT} />
    </mesh>
  );
}

/**
 * On a rig, a tail fan's COVERTS are skinned apart from its feathers: in body space, each vertex riding the
 * rump's bone at its root and the fan's at its end, blended by where it lies between the two. (Riding the
 * fan's bone with the feathers, their root, set in the rump's coat, swung off it as the tail rose to display:
 * a flap a quarter of a unit over the back.) Null for a body with no feathered tail fan.
 *
 * @param phenotype - The grown body.
 */
export function tailCovertsGeometry(phenotype: Phenotype): THREE.BufferGeometry | null {
  if (phenotype.genomeRef.covering.type !== 'feathers') return null;
  const t = tailFanSpec(phenotype);
  if (!t || t.nearIdx < 0) return null;
  const g = buildTailFan(t.S, t.plumage, t.accent, t.droop, t.barred, t.rump, 'coverts');
  const F = phenotype.nodes[t.fanIdx].pos, R = phenotype.nodes[t.nearIdx].pos;
  g.translate(F[0], F[1], F[2]);
  const pos = g.getAttribute('position');
  const ab = [F[0] - R[0], F[1] - R[1], F[2] - R[2]];
  const L = Math.max(Math.hypot(ab[0], ab[1], ab[2]), 1e-6);
  // (on the rump's bone to its skin, the blend running from there to the fan's node)
  const r0 = Math.min(t.rump?.r ?? 0, 0.9 * L);
  const si = new Uint16Array(pos.count * 4), sw = new Float32Array(pos.count * 4);
  for (let v = 0; v < pos.count; v++) {
    const along = ((pos.getX(v) - R[0]) * ab[0] + (pos.getY(v) - R[1]) * ab[1] + (pos.getZ(v) - R[2]) * ab[2]) / L;
    const u = Math.min(1, Math.max(0, (along - r0) / (L - r0)));
    si[v * 4] = t.fanIdx + 1; // (bone k + 1 is node k's: see ensureSkinWeights)
    sw[v * 4] = u;
    si[v * 4 + 1] = t.nearIdx + 1;
    sw[v * 4 + 1] = 1 - u;
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return g;
}

// A tail club: a knobbed mace with short spikes (ankylosaur / dragon).
function Club({ f, color }: { f: MeshFeature; color: number }) {
  const r = Math.max(f.radius, 0.06);
  const dark = useMemo(() => new THREE.Color(color).multiplyScalar(0.8).getHex(), [color]);
  const spikes: [number[], [number, number, number]][] = [
    [[0, r * 1.5, 0], [0, 0, 0]],
    [[0, -r * 1.5, 0], [Math.PI, 0, 0]],
    [[r * 1.5, 0, 0], [0, 0, -Math.PI / 2]],
    [[-r * 1.5, 0, 0], [0, 0, Math.PI / 2]],
    [[0, 0, r * 1.5], [Math.PI / 2, 0, 0]],
  ];
  return (
    <group quaternion={f.quat}>
      <mesh castShadow>
        <icosahedronGeometry args={[r * 1.5, 0]} />
        <meshStandardMaterial color={dark} roughness={0.6} metalness={0.05} flatShading />
      </mesh>
      {spikes.map(([pos, rot], i) => (
        <mesh key={i} position={pos as [number, number, number]} rotation={rot} castShadow>
          <coneGeometry args={[r * 0.34, r * 1.1, 6]} />
          <meshStandardMaterial color={dark} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

// A tail barb: a single sharp, slightly hooked sting (scorpion / wyvern).
function Barb({ f, color }: { f: MeshFeature; color: number }) {
  const r = Math.max(f.radius, 0.06);
  const dark = useMemo(() => new THREE.Color(color).multiplyScalar(0.65).getHex(), [color]);
  return (
    <group quaternion={f.quat}>
      <mesh position={[0, r * 0.4, r * 1.1]} rotation={[Math.PI / 2 - 0.6, 0, 0]} castShadow>
        <coneGeometry args={[r * 0.5, r * 3.0, 8]} />
        <meshStandardMaterial color={dark} roughness={0.45} metalness={0.1} />
      </mesh>
    </group>
  );
}

// An ear (pointed / leaf / round by style). Aimed up; the part frame's +Z points up.
/**
 * Bake the covering shader's per-vertex inputs onto a feature mesh authored in the body frame
 * relative to its node (rest body space = local + origin).
 *
 * @param g - The feature's geometry.
 * @param origin - Its node, in the body frame.
 */
function bakeSkin(g: THREE.BufferGeometry, origin: readonly number[]): THREE.BufferGeometry {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const body = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    body[i * 3] = pos.getX(i) + origin[0];
    body[i * 3 + 1] = pos.getY(i) + origin[1];
    body[i * 3 + 2] = pos.getZ(i) + origin[2];
  }
  g.setAttribute('aBodyPos', new THREE.BufferAttribute(body, 3));
  g.setAttribute('aFlesh', new THREE.BufferAttribute(new Float32Array(pos.count), 1));
  g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(pos.count).fill(1), 1));
  return g;
}

/** how much a mouse's thin bare ear glows with the light through it (an emissive share of its pink) */
const BARE_EAR_GLOW = 0.15;
/** the share of the coat's fur shells an ear wears (the inner ones: a pile that much of the body's long) */
export const EAR_PILE = 0.5;
/** the flesh an inner ear's pale fur lets show through */
const EAR_FLESH = srgbHSL(0.01, 0.38, 0.62);

function Ear({ f, color, belly, skin, origin, bare = false, low = false, coat, fur = NO_FUR }: { f: MeshFeature; color: number; belly: number; skin?: THREE.Material; origin: readonly number[]; bare?: boolean; low?: boolean; coat?: number; fur?: readonly THREE.Material[] }) {
  // (a small round ear keeps its own small size: floored at 0.06, a weasel's grew past what its genes asked)
  const r = low ? f.radius : Math.max(f.radius, 0.06);
  const v = earVariant(f.style);
  const geo = useMemo(() => {
    // (a mouse's bare ear is a thin open leaf, pink to its rim — see ear.ts BARE_EAR_INNER)
    const g = earGeometry(v, r, f.quat, low, bare && !low);
    bakeSkin(g.outer, origin);
    return g;
  }, [v, r, f.quat, origin, low, bare]);
  useEffect(() => () => {
    geo.outer.dispose();
    geo.inner.dispose();
  }, [geo]);
  // (a mouse's ear is bare pink skin inside, like its paws: the dusky inner ear every mammal wears was,
  // in the shadow of a mouse's big round cup, a dark slot. Another's is the pale fur of its belly over
  // pink: in the coat's dark foot tone, maroon, a cat's and a dog's ears were dark paper triangles)
  // (a small low ear's hollow is furred, the coat paling toward the belly: no flesh shows in it — see lowEar)
  // laid back or pricked as its owner's face sets them (expression.ts), turning about its base
  const ears = useContext(EarContext);
  const turn = useRef<THREE.Group>(null);
  const side = origin[0] >= 0 ? 1 : -1;
  useFrame(() => {
    const g = turn.current;
    if (!g || !ears) return;
    g.rotation.set(-EAR_BACK * ears.back + EAR_UP * ears.up, 0, side * EAR_OUT * ears.back);
  });
  const innerColor = useMemo(
    () =>
      bare
        ? new THREE.Color(BARE_PAW).lerp(new THREE.Color(0xe8b4b0), 0.35).getHex()
        : low
          ? new THREE.Color(coat ?? color).lerp(new THREE.Color(belly), 0.45).multiplyScalar(0.8).getHex()
          : new THREE.Color(belly).lerp(EAR_FLESH, 0.4).multiplyScalar(0.85).getHex(),
    [belly, bare, low, coat, color],
  );
  return (
    <group ref={turn}>
      {skin ? (
        <mesh geometry={geo.outer} material={skin} castShadow />
      ) : (
        <mesh geometry={geo.outer} castShadow>
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      )}
      {/* the coat runs on up over the ear, its inner half of the shells — a short pile (see EAR_PILE): bare, a
          cat's or a dog's ear was a smooth card with knife edges standing off a furred head (a mouse's thin
          bare leaf wears none, nor an ape's ear of bare skin) */}
      {skin && !bare && fur.slice(0, Math.ceil(fur.length * EAR_PILE)).map((m, i) => <mesh key={`earFur${i}`} geometry={geo.outer} material={m} />)}
      <mesh geometry={geo.inner}>
        {/* (a mouse's thin ear glows a little with the light through it) */}
        <meshStandardMaterial color={innerColor} roughness={0.75} emissive={bare ? innerColor : 0x000000} emissiveIntensity={bare ? BARE_EAR_GLOW : 0} />
      </mesh>
    </group>
  );
}

// Gills on the side of the neck, by the part's style: a bony fish's gill COVER — one curved edge, the
// rear rim of the plate over its gills; a rake of dark bars (what every gilled body had); or a
// shark's SLITS — five thin cuts. The cover and the slits lie IN the skin (standing proud as the
// bars do, they broke a fish's outline like vents): they are traced over the surface (gills.ts).
function Gill({ f, color, phenotype, surface, skin }: { f: MeshFeature; color: number; phenotype: Phenotype; surface: SkinSurface; skin?: THREE.Material }) {
  const r = Math.max(f.radius, 0.06);
  const dark = useMemo(() => new THREE.Color(color).multiplyScalar(0.5).getHex(), [color]);
  const cut = gillCutOf(f.style);
  // (a gill COVER is a plate in the body's own skin with a raised rear edge, its dark line in the step at
  // the edge's foot: see gillCoverFlap)
  const plate = useMemo(() => {
    if (cut !== 'cover' || !skin) return null;
    const g = gillCoverFlap(phenotype, f.idx, surface, gillRadiusOf(phenotype, f.idx, cut, r));
    bakeSkin(g.flap, phenotype.nodes[f.idx].pos);
    return g;
  }, [cut, skin, phenotype, f.idx, surface, r]);
  useEffect(() => () => {
    plate?.flap.dispose();
    plate?.crease.dispose();
  }, [plate]);
  // (a shark's slits are cuts: dark lenses flat in the skin — see gillSlits; a cover with no skin to wear, a cord)
  const marks = useMemo(
    () =>
      cut === 'bars' || plate
        ? null
        : cut === 'slits'
          ? gillSlits(phenotype, f.idx, surface, gillRadiusOf(phenotype, f.idx, cut, r))
          : gillGeometry(gillMarks(phenotype, f.idx, surface, cut, gillRadiusOf(phenotype, f.idx, cut, r))),
    [cut, plate, phenotype, f.idx, surface, r],
  );
  useEffect(() => () => marks?.dispose(), [marks]);
  if (plate && skin) {
    return (
      <group>
        <mesh geometry={plate.flap} material={skin} castShadow receiveShadow />
        <mesh geometry={plate.crease}>
          <meshStandardMaterial color={dark} roughness={0.6} />
        </mesh>
      </group>
    );
  }
  if (marks) {
    return (
      <mesh geometry={marks}>
        {/* (a slit lies a hair over the skin: pulled forward in depth too, so the skin's facets never show through it) */}
        <meshStandardMaterial color={dark} roughness={0.6} polygonOffset={cut === 'slits'} polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
    );
  }
  return (
    <group quaternion={f.quat}>
      {[-0.55, -0.18, 0.18, 0.55].map((off, i) => (
        <mesh key={i} position={[off * r, 0, r * 0.15]} scale={[r * 0.1, r * 0.9, r * 0.4]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={dark} roughness={0.65} />
        </mesh>
      ))}
    </group>
  );
}

// A crest: a fan of thin feathered/membranous blades (songbird / basilisk).
/**
 * A crest: a tuft standing on the crown, in the upright plane through the head's length, sweeping
 * back — the front ones near upright, the rear ones lying back, the middle ones longest; on a bird
 * feathers, on anything else pointed blades. Each is thin across the head, so it stands and is seen
 * side-on. (Its blades were flat across its own aim, which points up: they lay on the crown as a
 * paper hat.)
 */
function Crest({ f, color, feathered }: { f: MeshFeature; color: number; feathered: boolean }) {
  const r = Math.max(f.radius, 0.06);
  const blades = useMemo(() => {
    const inv = new THREE.Quaternion(f.quat[0], f.quat[1], f.quat[2], f.quat[3]).invert();
    const up = new THREE.Vector3(0, 0, 1); // the crest's aim, off the crown
    // the body's back (−Z), in the crest's own frame, flattened onto the crown
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(inv);
    back.addScaledVector(up, -back.dot(up));
    if (back.lengthSq() < 1e-6) back.set(0, -1, 0);
    else back.normalize();
    const side = new THREE.Vector3().crossVectors(up, back).normalize();
    const N = CREST_BLADES;
    return Array.from({ length: N }, (_, i) => {
      const u = i / (N - 1);
      const sweep = 0.2 + 0.85 * u;
      const lat = (i % 2 ? 1 : -1) * 0.1 * (1 - u);
      const dir = up.clone().multiplyScalar(Math.cos(sweep)).addScaledVector(back, Math.sin(sweep)).addScaledVector(side, lat).normalize();
      const len = r * (1.5 + 1.0 * Math.sin(Math.PI * (0.25 + 0.6 * u)));
      // the blade's thin axis across the head, its broad face in the plane of up and back
      const thin = side.clone().addScaledVector(dir, -side.dot(dir)).normalize();
      const broad = new THREE.Vector3().crossVectors(dir, thin);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(thin, broad, dir));
      const root = back.clone().multiplyScalar(r * 0.7 * (u - 0.35));
      return { root, q, len };
    });
  }, [f.quat, r]);
  return (
    <group quaternion={f.quat}>
      {blades.map((b, i) => (
        <group key={i} position={b.root} quaternion={b.q}>
          {feathered ? (
            // a feather: a lens from the root out along the blade
            <mesh position={[0, 0, b.len * 0.5]} scale={[r * 0.06, r * 0.3, b.len * 0.5]} castShadow>
              <sphereGeometry args={[1, 8, 8]} />
              <meshStandardMaterial color={color} roughness={0.6} side={THREE.DoubleSide} />
            </mesh>
          ) : (
            // a pointed blade (a cone along its length, flattened across the head)
            <mesh position={[0, 0, b.len * 0.5]} rotation={[Math.PI / 2, 0, 0]} scale={[0.25, 1, 1]} castShadow>
              <coneGeometry args={[r * 0.3, b.len, 6]} />
              <meshStandardMaterial color={color} roughness={0.55} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
const CREST_BLADES = 5;

// Whiskers: a fan of fine pale filaments set out level from the pad (whiskers.ts).
function Whisker({ f, color, stretch = 1 }: { f: MeshFeature; color: number; stretch?: number }) {
  const r = Math.max(f.radius, 0.06);
  const pale = useMemo(() => new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45).getHex(), [color]);
  const geo = useMemo(() => whiskerFan(f.quat, r, stretch).geometry, [f.quat, r, stretch]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group quaternion={f.quat}>
      <mesh geometry={geo}>
        <meshStandardMaterial color={pale} roughness={0.5} />
      </mesh>
    </group>
  );
}
