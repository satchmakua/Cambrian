/**
 * Smooth skin (MORPHOLOGY §12, ROADMAP M15) — one organic surface over the node field.
 *
 * The capsule-union "kit" is robust but reads as separate parts welded with hard seams.
 * This replaces it (when toggled) with a single watertight surface: the shared body field
 * (`bodyField.ts` — smooth union of the skeleton's capsules + the anisotropic node ellipsoids,
 * so shaped skulls/flat torsos keep their silhouette), polygonized by **marching tetrahedra**
 * (6 tets per grid cell — small, watertight, no 256-entry table; the iso-surface is exactly
 * the smoothed capsule union, so it hugs the body predictably). Pure geometry in body space
 * (= world space — the creature isn't transformed), so the existing covering shader's
 * world-space patterns/bump carry straight over.
 *
 * `carves` subtract mouth cavities from the field (the mouth-overhaul): the maw becomes a real
 * recess in the head with a soft lip rim, and every vertex gets an `aFlesh` weight (1 inside the
 * cavity → 0 at `band` outside it) that the covering shader turns into dark wet mouth-flesh.
 *
 * A limb link too thin for the grid (a spider's leg, a tail's tip, an arm's last links) leaves the field
 * and is drawn exact — round cones swept through their joints — in the same buffers (limbTubes.ts).
 *
 * It's a *viewer* concern and gated behind the capsule path: `grow()` stays static, thumbnails
 * keep capsules, and the build is one-time per creature (off the render loop). Deterministic
 * from the phenotype; bounded & finite on any topology (asserted by the test).
 */
import * as THREE from 'three';
import type { Phenotype } from '../engine/grow';
import { buildFieldPrims, fieldAt, fieldAtCarved, carveDist, qRotateV, type Carve, type FieldPrims } from './bodyField';
import { polygonize, gridCells, drawnField } from './polygonize';
import { splitThin, limbTubes, type Tubes } from './limbTubes';

// Grid resolution, in cells along the creature's longest padded extent. The grid is sampled as a
// NARROW BAND (exact field only near the skin — see polygonize) so resolution costs surface area.
export const SKIN_RES = { high: 84, low: 44, far: 26 } as const;
/** How finely a smooth skin is polygonized. */
export type SkinQuality = keyof typeof SKIN_RES;

function meanRadius(prims: FieldPrims): number {
  return prims.meanR;
}

/**
 * Floor every cone radius at a little over half a grid cell's diagonal, so a thin limb (a leg, a
 * tail tip) always holds a sample inside it wherever it runs and can't be missed by the marching
 * tets (M24). At 0.6 of a cell a thin tube slipped between the samples: a mouse's tail or a spider's
 * legs came out as rows of dashes — a third of the thumbnails had such fragments.
 *
 * @param prims - The primitives, changed in place.
 * @param cell - The grid's cell size.
 * @param handoff - Which cones hand on to a tube.
 */
function floorRadii(prims: FieldPrims, cell: number, handoff?: Uint8Array): void {
  const rFloor = 0.88 * cell;
  for (let m = 0; m < prims.nc; m++) {
    if (prims.pr[m] < rFloor) prims.pr[m] = rFloor;
    // (an end that hands a limb on to an exact tube is tucked inside the tube's joint: floored, it would
    // stand proud of it as a knob)
    if (prims.ra[m] < rFloor && !(handoff && handoff[m] & 1)) prims.ra[m] = rFloor;
    if (prims.rb[m] < rFloor && !(handoff && handoff[m] & 2)) prims.rb[m] = rFloor;
  }
}

function toGeometry(
  poly: ReturnType<typeof polygonize>,
  flesh?: Float32Array,
  tubes?: Tubes | null,
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.userData.cell = poly.cell;
  const n = poly.positions.length / 3;
  // aFlesh — mouth-cavity weight (the covering shader's wet gum-flesh); zeros when there is none
  const fl = flesh ?? new Float32Array(n);
  if (!tubes || tubes.indices.length === 0) {
    geo.setAttribute('position', new THREE.BufferAttribute(poly.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(poly.normals, 3));
    geo.setIndex(new THREE.BufferAttribute(poly.indices, 1));
    geo.setAttribute('aFlesh', new THREE.BufferAttribute(fl, 1));
    geo.setAttribute('aAO', new THREE.BufferAttribute(poly.ao, 1));
    geo.userData.tubeFrom = { vertex: n, index: poly.indices.length };
    return geo;
  }
  // the exact tubes of the thin limbs follow the polygonized surface in the same buffers
  const nt = tubes.positions.length / 3;
  const cat = (a: Float32Array, b: Float32Array) => {
    const o = new Float32Array(a.length + b.length);
    o.set(a);
    o.set(b, a.length);
    return o;
  };
  const index = new Uint32Array(poly.indices.length + tubes.indices.length);
  index.set(poly.indices);
  for (let i = 0; i < tubes.indices.length; i++) index[poly.indices.length + i] = tubes.indices[i] + n;
  geo.setAttribute('position', new THREE.BufferAttribute(cat(poly.positions, tubes.positions), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(cat(poly.normals, tubes.normals), 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.setAttribute('aFlesh', new THREE.BufferAttribute(cat(fl, new Float32Array(nt)), 1));
  geo.setAttribute('aAO', new THREE.BufferAttribute(cat(poly.ao, tubes.ao), 1));
  // where the tubes start (tests look at the polygonized surface on its own)
  geo.userData.tubeFrom = { vertex: n, index: poly.indices.length };
  return geo;
}

/**
 * The skin's field as it is polygonized — its prims (thin limb links split off, the rest floored to the
 * grid),
 * its carves (their rims softened to the grid) — and the grid: what buildSmoothGeometry draws, and drawnSkin
 * reads.
 *
 * @param p - The grown body.
 * @param full - Whether it is the hybrid skin.
 * @param carves - The cavities.
 * @param quality - The fineness.
 * @returns The field, its carves and its grid.
 */
function skinField(p: Phenotype, full: boolean, carves: readonly Carve[], quality: SkinQuality) {
  // the shared body field as flat typed arrays — `full` (hybrid) meshes every part for full
  // definition; otherwise just the locomotor body (see bodyField for the filters + fallbacks).
  const whole = buildFieldPrims(p, full ? 'hybrid' : 'body');
  const np = whole.nc + whole.ne;
  const meanR = meanRadius(whole);
  whole.k = (full ? 0.34 : 0.5) * meanR; // hybrid blends tighter → keeps more part definition

  // grid bounds: the body bounds padded so the inflated surface stays inside — including any
  // ellipsoid node's overshoot past its scalar radius (a stretched snout, a broad slab body)
  const pad = meanR * 1.5 + whole.k + whole.excess + 0.05;
  const min = [p.bounds.min[0] - pad, p.bounds.min[1] - pad, p.bounds.min[2] - pad];
  const max = [p.bounds.max[0] + pad, p.bounds.max[1] + pad, p.bounds.max[2] + pad];
  // a very many-part creature steps the resolution down a touch so its per-sample cost stays bounded
  const res = SKIN_RES[quality] * (np > 160 ? 0.8 : 1);
  const g = gridCells(min, max, res);
  const cell = Math.max(g.dx, g.dy, g.dz);
  // limb links too thin for this grid are drawn exact (limbTubes) — the rest is polygonized
  const split = splitThin(p, whole, cell);
  const prims = split ? split.field : whole;
  floorRadii(prims, cell, split?.handoff);

  // a carve rim thinner than a grid cell aliases into stair-steps — soften it to the cell size
  const carved: Carve[] =
    carves.length === 0 ? [] : carves.map((c) => (c.blend >= cell * 0.8 ? c : { ...c, blend: cell * 0.8 }));
  return { whole, split, prims, carved, meanR, min, max, res, cell };
}

/**
 * The skin as it is DRAWN, as a field (polygonize's drawnField over the skin's own grid), and its grid's cell:
 * a part thinner than a cell is drawn short (a crocodile's snout, its tip a cell deep, ended up to most of a
 * cell short of its field), a curved one a little inside its field.
 *
 * @param p - The grown body.
 * @param full - Whether it is the hybrid skin.
 * @param carves - The cavities.
 * @param quality - The fineness.
 * @returns The drawn field and the cell size.
 */
export function drawnSkin(p: Phenotype, full: boolean, carves: readonly Carve[] = [], quality: SkinQuality = 'high'): { field: (x: number, y: number, z: number) => number; cell: number } {
  const s = skinField(p, full, carves, quality);
  return { field: drawnField((x, y, z) => fieldAtCarved(s.prims, s.carved, x, y, z), s.min, s.max, s.res), cell: s.cell };
}

/**
 * A body's smooth skin: its field polygonized, its thin limbs drawn as tubes, and the attributes its material
 * reads.
 *
 * @param p - The grown body.
 * @param full - Whether it is the hybrid skin.
 * @param carves - The cavities.
 * @param quality - The fineness.
 * @returns The geometry.
 */
export function buildSmoothGeometry(
  p: Phenotype,
  full = false,
  carves: readonly Carve[] = [],
  quality: SkinQuality = 'high',
): THREE.BufferGeometry {
  const { whole, split, prims, carved, meanR, min, max, res, cell } = skinField(p, full, carves, quality);

  const poly = polygonize((x, y, z) => fieldAtCarved(prims, carved, x, y, z), min, max, {
    res,
    aoScale: meanR * 0.2,
  });

  // aFlesh — 1 deep inside a carved cavity, fading to 0 `band` outside its wall
  const nVerts = poly.positions.length / 3;
  const flesh = new Float32Array(nVerts);
  if (carved.length > 0) {
    const pos = poly.positions;
    for (let v = 0; v < nVerts; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      let w = 0;
      for (const c of carved) {
        const cd = carveDist(c, x, y, z);
        const cw = 1 - cd / Math.max(c.band, 1e-4);
        if (cw > w) w = cw;
      }
      flesh[v] = w < 0 ? 0 : w > 1 ? 1 : w;
    }
  }
  return toGeometry(poly, flesh, split ? limbTubes(whole, split, cell, poly.aoAt, poly) : null);
}

// =============================================================================
// Carapace shell
// =============================================================================

/** how far a horn shell swells out over a leg's root (×the root's radius), and over how wide a patch */
const HIP_COVER = 1.15;
const HIP_COVER_REACH = 2.4;
/**
 * A horn shell's dome is highest over the middle of the back and falls away to its rim every way round:
 * its crown's extra thickness × DOME_GAIN at the centre, easing to ×1 (its flanks as they were, over the
 * legs) as DOME_SPREAD × the squared distance out (in the trunk's half-width and half-length) reaches 1.
 * (Laid on evenly by height, the trunk's flat back and straight
 * flanks showed through: a flat-topped loaf with upright walls, its marginal scutes run up them as ribs.)
 */
export const DOME_GAIN = 2.6;
export const DOME_SPREAD = 1;

/**
 * A CRAB's carapace (a thin shell on a one-node trunk that bears claws) has a front rim: its
 * anterolateral margin, from beside the eyes round toward its widest point, is cut into CRAB_TEETH teeth
 * CRAB_TOOTH (×the trunk's radius) proud, on a ledge CRAB_LEDGE proud standing just above the shell's
 * lower edge. (Inflated evenly from the body's ellipsoid, it was a smooth glossy bread roll: no rim,
 * no teeth, the outline an egg from above.) The margin runs between these bearings (rad from dead
 * ahead, about the vertical).
 */
export const CRAB_TEETH = 4;
export const CRAB_TOOTH = 0.045;
export const CRAB_LEDGE = 0.03;
export const CRAB_MARGIN: readonly [number, number] = [0.4, 1.2];

/**
 * A carapace that CONFORMS to the body: the trunk's own field inflated by a shell thickness (more on
 * top — a domed back) and cut off below the flank by a skirt plane that flares out at the rim. The
 * old carapace was a scaled sphere hung on one node — on a wide crab or a deep turtle it swelled into
 * a giant egg that swallowed the creature. Derived from the trunk, the shell is always the animal's
 * own outline, a little bigger: the head, legs and tail emerge from under its rim.
 *
 * Returns null when the creature has no carapace part (or no trunk to cover).
 *
 * @param p - The grown body.
 * @param quality - The fineness.
 * @returns The shell, or null.
 */
export function buildShellGeometry(p: Phenotype, quality: SkinQuality = 'high'): THREE.BufferGeometry | null {
  const sf = shellField(p);
  if (!sf) return null;
  const poly = polygonize(sf.field, sf.min, sf.max, { res: SKIN_RES[quality] * 0.75, aoScale: sf.rMax * 0.15 });
  return toGeometry(poly);
}

/** The carapace's field (≤ 0 inside the shell), the box it lies in, and the measures it was built from. */
interface ShellField {
  field: (x: number, y: number, z: number) => number;
  min: number[];
  max: number[];
  rMax: number;
  yCut: number;
  thin: boolean;
}
function shellField(p: Phenotype): ShellField | null {
  const shellNode = p.nodes.find((n) => n.terminal === 'carapace');
  if (!shellNode) return null;
  const trunk = p.nodes.filter((n) => n.kind === 'spine' && (n.segment ?? 0) === 0);
  if (trunk.length === 0) return null;
  // a field of the trunk alone: its spine chain (round cones) + shaped nodes
  const trunkSet = new Set(trunk);
  const sub: Phenotype = {
    ...p,
    nodes: p.nodes,
    edges: p.edges.filter(([a, b]) => trunkSet.has(p.nodes[a]) && trunkSet.has(p.nodes[b])),
  };
  const prims = buildFieldPrims(sub, 'body');
  if (sub.edges.length === 0) {
    // a one-node trunk: build the field from that node alone
    const n = trunk[0];
    // (its own SHAPE: as a sphere of the node's radius, a crab's wide flat carapace became a ball)
    const s = n.scale ?? [1, 1, 1];
    const rIn = n.radius * Math.min(s[0], s[1], s[2]);
    prims.nc = 1;
    prims.ax[0] = prims.bx[0] = n.pos[0];
    prims.ay[0] = prims.by[0] = n.pos[1];
    prims.az[0] = prims.bz[0] = n.pos[2];
    prims.ra[0] = prims.rb[0] = prims.pr[0] = rIn;
    prims.an[0] = 0;
    prims.ch[0] = 0;
    prims.ord = Int32Array.of(0);
    prims.cx[0] = n.pos[0]; prims.cy[0] = n.pos[1]; prims.cz[0] = n.pos[2]; prims.hl[0] = 0;
    prims.ec = Float64Array.from(n.pos);
    prims.eq = Float64Array.from(n.quat);
    prims.er = Float64Array.from([n.radius * s[0], n.radius * s[1], n.radius * s[2]]);
    prims.ne = 1;
  }
  let rMax = 0, ySum = 0;
  let zMin = Infinity, zMax = -Infinity;
  for (const n of trunk) {
    rMax = Math.max(rMax, n.radius);
    ySum += n.pos[1];
    // (its own length: a crab grown longer than round reached past a box cut to its radius alone, and the
    // crab's tight pad no longer hid that, so its shell was sliced open front and back)
    const rz = n.radius * Math.max(1, n.scale?.[2] ?? 1);
    zMin = Math.min(zMin, n.pos[2] - rz);
    zMax = Math.max(zMax, n.pos[2] + rz);
  }
  const yMid = ySum / trunk.length;
  // (the crown's centre and reach over the ground plan: see DOME_GAIN)
  const zc = (zMin + zMax) / 2, hz = Math.max((zMax - zMin) / 2, 1e-3);
  let hx = 1e-3;
  for (const n of trunk) hx = Math.max(hx, Math.abs(n.pos[0]) + n.radius * (n.scale?.[0] ?? 1));
  prims.k = 0.4 * rMax;
  // the shell's size gene: the carapace part's thickness (relative to the trunk) sets how proud it sits
  const prominence = Math.min(1.6, Math.max(0.6, shellNode.radius / Math.max(rMax, 1e-3)));
  // a turtle's horn shell is thick and domed; a crab's carapace or a beetle's wing-cases are a thin
  // chitin skin over the body's own shape (domed like a turtle's, a flat crab became a beetle)
  const thin = p.genomeRef.covering.type === 'chitin';
  // flank thickness — in the field's units, which on a wide flat body are worth several times as
  // much sideways as upward: a "thin" 0.07 stood a crab's shell a quarter of its radius out past its
  // flanks
  const t0 = rMax * (thin ? 0.035 : 0.1) * prominence;
  // extra on top — the domed back (a tortoise's horn shell stands high over the flat body inside it)
  const dome = rMax * (thin ? 0.06 : 0.32) * prominence;
  // the skirt: covers the back and upper flanks, not the belly — a turtle's horn shell comes well down
  // its sides and lips outward over the legs; a crab's carapace (and a beetle's wing-cases) ends at the
  // body's widest line, its edge barely proud. (Cut low and flared like the turtle's, a crab's shell
  // was a hat: a brim standing out all round, the belly hanging under it — a flying saucer side-on.)
  // (a horn shell comes down to just above the flat underside: cut higher, the belly hung below its
  // rim as a ball and the shell was a cap on a round animal)
  let depth = 0;
  for (const n of trunk) depth = Math.max(depth, n.radius * (n.scale?.[1] ?? 1));
  const yCut = yMid - (thin ? rMax * 0.04 : Math.max(rMax * 0.28, depth * 0.7));
  const flare = rMax * (thin ? 0.025 : 0.18);
  // …and a horn shell swells out over each leg's root and its first joint, so the leg comes out from
  // under its edge. (A tortoise's legs run out level from its widest line to a knee at the shell's
  // edge, then down: the knee, as thick as a quarter of the shell, stood outside its wall and the leg
  // was a column up the side of the shell, a periscope.)
  const parentOf = new Map(p.edges.map(([a, b]) => [b, a]));
  const roots = new Set<number>();
  if (!thin)
    p.nodes.forEach((n, i) => {
      if (n.part?.kind !== 'leg' || n.kind === 'spine' || p.nodes[parentOf.get(i) ?? -1]?.kind !== 'spine') return;
      roots.add(i);
      for (const [a, b] of p.edges) if (a === i && p.nodes[b].part?.kind === 'leg') roots.add(b);
    });
  const hips = [...roots].map((i) => p.nodes[i]);
  // (a crab's: see CRAB_TEETH)
  const crab = thin && trunk.length === 1 && p.nodes.some((n) => n.terminal === 'pincer') ? trunk[0] : null;
  const cq = crab ? [-crab.quat[0], -crab.quat[1], -crab.quat[2], crab.quat[3]] : null;
  const ce = crab ? (crab.scale ?? [1, 1, 1]).map((k) => k * crab.radius) : null;
  const margin = (x: number, y: number, z: number): number => {
    if (!crab || !cq || !ce) return 0;
    const l = qRotateV(cq, [x - crab.pos[0], y - crab.pos[1], z - crab.pos[2]]);
    // a band round the shell just above its lower edge (the node's widest line)
    const v = (l[1] / ce[1] - 0.12) / 0.3;
    const band = Math.exp(-v * v);
    if (band < 1e-3) return 0;
    // the bearing about the vertical, 0 dead ahead: the margin's teeth from beside the eyes to the widest point
    const th = Math.atan2(Math.abs(l[0]) / ce[0], l[2] / ce[2]);
    const u = (th - CRAB_MARGIN[0]) / (CRAB_MARGIN[1] - CRAB_MARGIN[0]);
    if (u <= 0 || u >= 1) return 0;
    const ph = u * CRAB_TEETH;
    const tri = 1 - Math.abs(2 * (ph - Math.floor(ph)) - 1); // a point at each tooth's middle
    const fade = Math.sin(Math.PI * u); // the ledge eases in beside the eyes and out at the widest point
    return crab.radius * band * (CRAB_LEDGE * Math.sqrt(fade) + CRAB_TOOTH * tri * Math.min(1, fade * 2.5));
  };

  const field = (x: number, y: number, z: number): number => {
    const up = Math.min(1, Math.max(0, (y - yCut) / (rMax * 1.4)));
    // inflate: thicker toward the crown; flare at the rim (just above the cut)
    const rim = Math.max(0, 1 - (y - yCut) / (rMax * 0.35));
    let over = 0;
    for (const h of hips) {
      const d = Math.hypot(x - h.pos[0], y - h.pos[1], z - h.pos[2]) / (HIP_COVER_REACH * h.radius);
      if (d < 1) over = Math.max(over, h.radius * HIP_COVER * (1 - d) * (1 - d));
    }
    const crown = thin ? 1 : 1 + (DOME_GAIN - 1) * Math.max(0, 1 - DOME_SPREAD * ((x / hx) ** 2 + ((z - zc) / hz) ** 2));
    const t = t0 + dome * up * up * crown + flare * rim + over + margin(x, y, z);
    const body = fieldAt(prims, x, y, z) - t;
    const cut = yCut - y; // > 0 below the skirt → outside
    return body > cut ? body : cut;
  };
  // (a crab's thin shell stands barely proud of its body: a tighter box gives its teeth a finer grid)
  const pad = crab ? rMax * (CRAB_TOOTH + 0.3) + 0.05 : rMax * 0.9 + 0.1;
  let xMin = Infinity, xMax = -Infinity, yMax = -Infinity;
  for (const n of trunk) {
    xMin = Math.min(xMin, n.pos[0] - n.radius * (n.scale?.[0] ?? 1));
    xMax = Math.max(xMax, n.pos[0] + n.radius * (n.scale?.[0] ?? 1));
    yMax = Math.max(yMax, n.pos[1] + n.radius * (n.scale?.[1] ?? 1));
  }
  const min = [xMin - pad, yCut - rMax * 0.1, zMin - pad];
  // (a horn shell's crown stands higher than its flanks by the dome's gain: room for it over the back)
  const max = [xMax + pad, yMax + pad + (thin ? 0 : dome * DOME_GAIN), zMax + pad];
  return { field, min, max, rMax, yCut, thin };
}

/**
 * A tortoise's shell is laid out in rows of horn plates: five VERTEBRAL scutes down its midline, four
 * COSTAL scutes either side between them, and a ring of MARGINAL scutes round the rim (one over the neck,
 * the rest in pairs). Their centres, body space, packed (x, y, z, …), each seated on the shell's surface —
 * the shader draws the seams between them (the shell's covering: see creatureMaterial uScutes). Null for a
 * thin shell (a crab's carapace, a beetle's wing-cases) or none. (Seamed by a random net, a tortoise's
 * shell was crazy paving.)
 */
export const SHELL_SCUTES = { vertebral: 5, costal: 4, marginal: 24 } as const;
/** how far out the costal scutes sit, ×the shell's half-width at the skirt */
export const COSTAL_OUT = 0.74;
/**
 * A tortoise shell's scute centres, in body space, for the shader to draw the seams between.
 *
 * @param p - The grown body.
 * @returns The centres, flat, or null.
 */
export function shellScutes(p: Phenotype): Float32Array | null {
  const sf = shellField(p);
  if (!sf || sf.thin) return null;
  const { field, min, max, yCut } = sf;
  // the shell's top over (x, z) — its outer surface, found from above — or null where there is none
  const topAt = (x: number, z: number): number | null => {
    let hi = max[1], lo = yCut;
    if (field(x, lo + 1e-4, z) > 0) return null;
    for (let i = 0; i < 40; i++) {
      const m = (hi + lo) / 2;
      if (field(x, m, z) > 0) hi = m;
      else lo = m;
    }
    return (hi + lo) / 2;
  };
  // the rim's reach from (cx, cz) along (dx, dz) at height y, by bisection
  const reach = (cx: number, cz: number, dx: number, dz: number, y: number): number => {
    let lo = 0, hi = Math.hypot(max[0] - min[0], max[2] - min[2]);
    if (field(cx, y, cz) > 0) return 0;
    for (let i = 0; i < 40; i++) {
      const m = (hi + lo) / 2;
      if (field(cx + dx * m, y, cz + dz * m) > 0) hi = m;
      else lo = m;
    }
    return lo;
  };
  // the midline's run, front to back, a little above the skirt
  const yLow = yCut + (max[1] - yCut) * 0.05;
  const zMid = (min[2] + max[2]) / 2;
  const front = zMid + reach(0, zMid, 0, 1, yLow);
  const back = zMid - reach(0, zMid, 0, -1, yLow);
  const L = front - back;
  if (!(L > 1e-3)) return null;
  const out: number[] = [];
  const seat = (x: number, z: number) => {
    const y = topAt(x, z);
    if (y !== null) out.push(x, y, z);
  };
  for (let i = 0; i < SHELL_SCUTES.vertebral; i++) seat(0, back + L * (0.14 + (0.72 * i) / (SHELL_SCUTES.vertebral - 1)));
  for (let j = 0; j < SHELL_SCUTES.costal; j++) {
    const z = back + L * (0.23 + (0.54 * j) / (SHELL_SCUTES.costal - 1));
    const w = reach(0, z, 1, 0, yLow);
    // (out on the flank, down the dome's side: seated on its crown, at half the width, they left the marginals
    // the whole wall below them, and its seams ran up it as ribs)
    for (const side of [1, -1]) seat(side * COSTAL_OUT * w, z);
  }
  // the marginals: round the rim, from over the neck, a little in from its edge and up off the skirt
  const yRim = yCut + (max[1] - yCut) * 0.06;
  for (let k = 0; k < SHELL_SCUTES.marginal; k++) {
    const a = (2 * Math.PI * k) / SHELL_SCUTES.marginal;
    const dx = Math.sin(a), dz = Math.cos(a);
    const d = reach(0, zMid, dx, dz, yRim) * 0.95;
    out.push(dx * d, yRim, zMid + dz * d);
  }
  return Float32Array.from(out);
}
