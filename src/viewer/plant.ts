/**
 * Feet that plant — ground contact laid over the rig's gait (rig.ts).
 *
 * The gait's clock says when each foot is down (the first half of its cycle) and sizes its stroke to keep
 * pace with the ground, but a hip that swings its leg through an arc lifts the foot at both ends of the
 * stroke, a body that slows or turns mid-step drags it, and on a hillside one foot hangs in the air while
 * another sinks into the slope. So each foot, as it comes down, is pinned where it touched — on the ground
 * there, wherever the ground is — and the leg is bent to reach it until the gait lifts it again:
 *   - a column leg (a mammal's, a bird's) by an exact two-bone solve at the hip and the knee, its ankle
 *     keeping the foot at the angle the gait gave it;
 *   - an arthropod's arched leg by its hip alone, which sweeps it round and rolls it up or down.
 * In the air the foot is eased from where it lifted to where the gait carries it, raised or lowered with the
 * ground under it, so it comes down on the ground and not above or inside it. A foot left too far behind (a
 * sharp turn mid-step) slides after the leg rather than wringing it.
 *
 * A straight leg cannot reach a foot planted ahead of its hip or behind it without the body coming down to
 * it, as a walking animal's does at each end of its stride: so the body is lowered (by at most a share of its
 * leg) just as far as its planted feet need, and a foot still out of reach lifts, as a runner's does.
 *
 * Run after poseRig, once the creature is placed in the scene for the frame. It touches only the legs'
 * bones, and only while the pose may plant its feet (RigInstance.plantW).
 */
import * as THREE from 'three';
import type { RigInstance } from './rig';

/** Moves a point onto the ground under it (world space), and sets `up` to the ground's up there. */
export type GroundFn = (p: THREE.Vector3, up: THREE.Vector3) => void;

interface Foot {
  /** pinned to the ground, where it came down */
  down: boolean;
  /** where it is pinned (world) */
  lock: THREE.Vector3;
  /** where it lifted from (world): the swing eases away from it */
  from: THREE.Vector3;
  /** its cycle position last frame (a step's start and end are found by its crossing ½ and 0) */
  t: number;
  /** its cycle position as it last lifted (a foot that ran out of reach lifts before the gait's own time) */
  lifted: number;
}

/** A rig's planted feet: each foot's state, whether planting was on last frame, and each foot's target. */
export interface FootPlant {
  feet: Foot[];
  /** planting was on last frame (switched on, every foot starts from where the gait has it) */
  on: boolean;
  /** each foot's target this frame (world) */
  aim: THREE.Vector3[];
  /** how far the body was lowered this frame (body units) */
  dip: number;
}

/**
 * A rig's feet, none planted yet.
 *
 * @param r - The rig.
 * @returns The feet.
 */
export function createPlant(r: RigInstance): FootPlant {
  return { feet: r.template.legs.map(() => ({ down: false, lock: new THREE.Vector3(), from: new THREE.Vector3(), t: 0, lifted: 0.5 })), on: false, aim: [], dip: 0 };
}

/**
 * how far through the swing the foot takes to leave where it lifted for where the gait carries it (a
 * sprawler's gait may have carried it well away meanwhile, and a quick stepper's swing is short)
 */
const LIFT_EASE = 0.65;
/**
 * a pinned foot this far (× its leg) from where the gait would have it slides after it (a sprawler's gait
 * carries its foot well away from where it came down: its legs reach for it)
 */
const LET_GO = 0.75;
/** at a run, how high (× its leg) a foot that leaves the ground early is lifted, over its longer swing */
const RUN_LIFT = 0.9;

/** the most of its reach a leg is stretched to, to hold a foot (straight, it would lock) */
const REACH = 0.985;
/** the most the body is lowered to reach its planted feet (× its mean leg) */
const DIP = 0.12;

const F = new THREE.Vector3();
const H = new THREE.Vector3();
const HG = new THREE.Vector3();
const UPB = new THREE.Vector3();
const UP2 = new THREE.Vector3();
const G = new THREE.Vector3();
const UP = new THREE.Vector3();
const T = new THREE.Vector3();
const L = new THREE.Vector3();
const INV = new THREE.Matrix4();
const ROOT_INV = new THREE.Matrix4();
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const QY = new THREE.Quaternion();
const QX = new THREE.Quaternion();
const QZ = new THREE.Quaternion();
const AXIS = new THREE.Vector3();

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth01 = (x: number) => {
  const t = x < 0 ? 0 : x > 1 ? 1 : x;
  return t * t * (3 - 2 * t);
};

/**
 * Two links in a plane, (y, z), each pitched as the rig pitches (a pitch `a` turns a vector's angle
 * atan2(z, y) by +a): the pitches (a, b) of the first link and the second (relative to the first) that put
 * the second's end at `d` — or as near as the two reach. Of the two bends that do, the one nearer the pose
 * the gait gave (`a0`, `b0`), so the knee never flips.
 *
 * @param uy - The first link's y.
 * @param uz - Its z.
 * @param vy - The second link's y.
 * @param vz - Its z.
 * @param dy - The target's y.
 * @param dz - Its z.
 * @param a0 - The gait's first pitch.
 * @param b0 - The gait's second pitch.
 * @returns The two pitches.
 */
export function twoBone(uy: number, uz: number, vy: number, vz: number, dy: number, dz: number, a0: number, b0: number): [number, number] {
  const L1 = Math.hypot(uy, uz), L2 = Math.hypot(vy, vz);
  const D0 = Math.hypot(dy, dz);
  if (L1 < 1e-9 || L2 < 1e-9 || D0 < 1e-9) return [a0, b0];
  const D = Math.min((L1 + L2) * 0.9995, Math.max(Math.abs(L1 - L2) * 1.0005 + 1e-9, D0));
  const delta = Math.acos(Math.max(-1, Math.min(1, (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2))));
  const fu = Math.atan2(uz, uy), fv = Math.atan2(vz, vy), fd = Math.atan2(dz, dy);
  let best: [number, number] = [a0, b0];
  let cost = Infinity;
  for (const sgn of [1, -1]) {
    const b = wrap(sgn * delta - (fv - fu));
    const wy = uy + vy * Math.cos(b) - vz * Math.sin(b);
    const wz = uz + vy * Math.sin(b) + vz * Math.cos(b);
    const a = wrap(fd - Math.atan2(wz, wy));
    const c = Math.abs(wrap(b - b0)) + 0.3 * Math.abs(wrap(a - a0));
    if (c < cost) {
      cost = c;
      best = [a, b];
    }
  }
  return best;
}

/**
 * Plant the feet of a posed rig: `dt` the frame's time, `ground` the ground under a point, `weight` the
 * caller's own say (0 where it knows better: a walker wading out of its depth). The rig must be in the scene
 * (its root under the creature's placed body). Three passes: each foot pinned, held or lifted; the body
 * lowered as far as the feet that are down need; each leg bent to its foot.
 *
 * @param r - The rig.
 * @param fp - Its feet.
 * @param dt - The frame's time, in seconds.
 * @param ground - The ground's height under a point.
 * @param weight - How much planting applies, 0 to 1.
 */
export function plantFeet(r: RigInstance, fp: FootPlant, dt: number, ground: GroundFn, weight = 1): void {
  const W = r.plantW * weight;
  const root = r.root;
  if (W < 0.01 || !root.parent) {
    fp.on = false;
    return;
  }
  const Tm = r.template;
  root.parent.updateWorldMatrix(true, false);
  updateBones(r);
  const M = root.matrixWorld;
  ROOT_INV.copy(M).invert();
  // the body's scale (the young are smaller): the ground offsets below are in body units
  const sc = L.setFromMatrixColumn(M, 0).length();
  // the body's up (its root's +Y, in the world), and the most it may come down
  UPB.setFromMatrixColumn(M, 1).normalize();
  const meanLeg = Tm.legs.reduce((a, l) => a + l.length, 0) / Math.max(1, Tm.legs.length);
  const dipMost = DIP * meanLeg * sc;
  const duty = r.duty;
  if (fp.aim.length !== Tm.legs.length) fp.aim = Tm.legs.map(() => new THREE.Vector3());
  // 1. each foot: where the gait has it, and pinned, held or lifted
  Tm.legs.forEach((leg, li) => {
    const n = leg.nodes.length;
    if (n < 2) return;
    const foot = fp.feet[li];
    const t = r.legT[li];
    F.setFromMatrixPosition(r.bones[leg.nodes[n - 1]].matrixWorld);
    // where the gait has the foot, over the ground under it: as high over that ground as it stands over the
    // flat ground the gait was posed on (the body's own rest ground)
    const over = (L.copy(F).applyMatrix4(ROOT_INV).y - Tm.minY) * sc;
    G.copy(F);
    ground(G, UP);
    const stance = t < duty;
    const wasStance = foot.t < duty;
    // the hip, as low as the body may come down, and how far the leg reaches from it
    H.setFromMatrixPosition(r.bones[leg.nodes[0]].matrixWorld).addScaledVector(UPB, -dipMost);
    const reach = REACH * reachOf(r, li) * sc;
    const lift = (at: number) => {
      foot.down = false;
      foot.from.copy(foot.lock);
      foot.lifted = at;
    };
    if (!fp.on) {
      // (switched on: every foot from where the gait has it)
      foot.down = stance;
      foot.lock.copy(G).addScaledVector(UP, leg.footUp * sc);
      foot.from.copy(foot.lock);
      foot.lifted = duty;
    } else if (stance && !wasStance) {
      // a foot coming down: pinned where it touched — on the ground, as far out as the leg reaches (a gait's
      // foot swung forward on a straight leg comes down in the air, and the ground below it is out of reach)
      foot.down = true;
      foot.lock.copy(G).addScaledVector(UP, leg.footUp * sc);
      within(foot.lock, H, reach, leg.footUp * sc, ground);
    } else if (!stance && foot.down) lift(duty);
    // (…and the body passing on over it leaves it out of reach even brought down: it lifts, as a runner's foot
    // leaves the ground)
    if (foot.down && foot.lock.distanceTo(H) > reach / REACH) lift(t);
    foot.t = t;
    const aim = fp.aim[li];
    if (foot.down) {
      // (a foot left too far behind slides after the leg)
      T.copy(G).addScaledVector(UP, leg.footUp * sc);
      const gap = T.distanceTo(foot.lock), most = LET_GO * leg.length * sc;
      if (gap > most) foot.lock.lerp(T, Math.min(1, (gap - most) / gap + dt * 6));
      aim.copy(foot.lock);
    } else {
      // in the air: eased from where it lifted to where the gait carries it, and — a runner's foot, off the
      // ground before the gait's own swing begins — lifted clear of the ground over the swing
      const from = foot.lifted;
      const u = Math.min(1, Math.max(0, ((((t - from) % 1) + 1) % 1) / Math.max(1e-3, 1 - from)));
      aim.copy(G).addScaledVector(UP, over);
      aim.lerp(foot.from, 1 - smooth01(u / LIFT_EASE));
      aim.addScaledVector(UP, RUN_LIFT * Math.max(0, 0.5 - from) * leg.length * sc * Math.sin(Math.PI * u));
      // (held within reach as a foot coming down is, so it comes down where it is then pinned)
      within(aim, H, reach, leg.footUp * sc, ground);
    }
    // (as much as the pose may plant)
    aim.lerp(F, 1 - W);
  });
  // 2. the body lowered as far as its planted feet need, each from its hip as it stands
  let dip = 0;
  Tm.legs.forEach((leg, li) => {
    if (!fp.feet[li].down || leg.nodes.length < 2) return;
    H.setFromMatrixPosition(r.bones[leg.nodes[0]].matrixWorld);
    const reach = REACH * reachOf(r, li) * sc;
    T.copy(fp.aim[li]).sub(H);
    const vy = T.dot(UPB), h2 = T.lengthSq() - vy * vy;
    dip = Math.max(dip, h2 >= reach * reach ? dipMost : -Math.sqrt(reach * reach - h2) - vy);
  });
  dip = Math.min(dipMost, Math.max(0, dip)) * W;
  if (dip > 1e-6) {
    root.position.y -= dip / sc;
    updateBones(r);
  }
  fp.dip = dip / sc;
  // 3. each leg bent to its foot
  Tm.legs.forEach((leg, li) => {
    if (leg.nodes.length >= 2) solveLeg(r, li, fp.aim[li]);
  });
  fp.on = true;
}

/**
 * The bones' world matrices, and nothing else's: the eyes, teeth, claws and coats hung on them are the
 * render's
 * to place (updating the whole tree under the root, as three's own update does, cost a crowded valley a frame
 * in seven). The bones come parent before child (a node grows off one before it).
 *
 * @param r - The rig.
 */
function updateBones(r: RigInstance): void {
  const root = r.root;
  root.updateMatrix();
  root.matrixWorld.multiplyMatrices(root.parent!.matrixWorld, root.matrix);
  for (const b of r.bones) {
    b.updateMatrix();
    b.matrixWorld.multiplyMatrices(b.parent!.matrixWorld, b.matrix);
  }
}

/**
 * Draw a point in toward the ground under the hip `hip` until it is within `reach` of it.
 *
 * @param p - The point, moved in place.
 * @param hip - The hip.
 * @param reach - The leg's reach.
 * @param up - The hip's height over the ground.
 * @param ground - The ground's height under a point.
 */
function within(p: THREE.Vector3, hip: THREE.Vector3, reach: number, up: number, ground: GroundFn): void {
  if (p.distanceTo(hip) <= reach) return;
  HG.copy(hip);
  ground(HG, UP2);
  HG.addScaledVector(UP2, up);
  let lo = 0, hi = 1;
  for (let k = 0; k < 10; k++) {
    const mid = (lo + hi) / 2;
    if (T.copy(p).lerp(HG, mid).distanceTo(hip) > reach) lo = mid;
    else hi = mid;
  }
  p.lerp(HG, hi);
}

/** A leg's reach from its hip, straightened (body units, cached per leg). */
const REACHES = new WeakMap<RigInstance, Float64Array>();
function reachOf(r: RigInstance, li: number): number {
  let a = REACHES.get(r);
  if (!a) {
    a = new Float64Array(r.template.legs.length);
    r.template.legs.forEach((l, i) => {
      for (let j = 1; j < l.nodes.length; j++) a![i] += r.bones[l.nodes[j]].position.length();
    });
    REACHES.set(r, a);
  }
  return a[li];
}

/**
 * Bend one leg so its foot reaches `target` (world).
 *
 * @param r - The rig.
 * @param li - The leg.
 * @param target - Where its foot must reach.
 */
function solveLeg(r: RigInstance, li: number, target: THREE.Vector3): void {
  const leg = r.template.legs[li];
  const nodes = leg.nodes;
  const hip = r.bones[nodes[0]];
  const parent = hip.parent!;
  // the target from the hip, in the hip's own rest frame (its parent's, moved to the hip)
  INV.copy(parent.matrixWorld).invert();
  T.copy(target).applyMatrix4(INV).sub(hip.position);
  if (leg.arched) {
    // an arched leg reaches out to its side: the hip turns it round to face the target, then the hip and the
    // knee bend it in its own upright plane — about the level axis across that plane — to reach out or in,
    // up or down (one turn at the hip alone could only carry the foot round a circle, and a body passing over
    // a foot it held slid it). The rest of the leg below the knee is held as it was grown.
    L.set(0, 0, 0);
    for (let j = 1; j < nodes.length; j++) L.add(r.bones[nodes[j]].position);
    const azRest = Math.atan2(L.x, L.z);
    const yaw = wrap(Math.atan2(T.x, T.z) - azRest);
    // (the plane's level direction d, and the axis Y × d that bends in it: a turn of +a about it carries up
    // toward d, as a pitch about X carries up toward +Z — so twoBone's (y, z) is here (up, along d))
    const dx = Math.sin(azRest), dz = Math.cos(azRest);
    AXIS.set(dz, 0, -dx);
    const k1 = r.bones[nodes[1]].position;
    let ly = 0, lh = 0;
    for (let j = 2; j < nodes.length; j++) {
      const o = r.bones[nodes[j]].position;
      ly += o.y;
      lh += o.x * dx + o.z * dz;
    }
    if (nodes.length < 3) {
      hip.quaternion.setFromAxisAngle(Y, yaw);
      return;
    }
    const th = Math.hypot(T.x, T.z);
    const [a, b] = twoBone(k1.y, k1.x * dx + k1.z * dz, ly, lh, T.y, th, 0, 0);
    hip.quaternion.setFromAxisAngle(Y, yaw).multiply(QX.setFromAxisAngle(AXIS, a));
    r.bones[nodes[1]].quaternion.setFromAxisAngle(AXIS, b);
    for (let j = 2; j < nodes.length; j++) r.bones[nodes[j]].quaternion.identity();
    return;
  }
  // a column leg: undo the hip's yaw (the gait's, kept); roll it at the hip to bring the foot under the target
  // across the body (a waddler's hips rock out from over its feet), then solve its pitches in the plane it
  // swings in
  QY.setFromAxisAngle(Y, r.legYaw[li]).invert();
  T.applyQuaternion(QY);
  let fx = 0, fy = 0;
  for (let j = 1; j < nodes.length; j++) {
    const o = r.bones[nodes[j]].position;
    fx += o.x;
    fy += o.y;
  }
  // x cos φ − y sin φ = Tx: of the two rolls that do it, the one nearer the gait's
  const rho = Math.hypot(fx, fy);
  let roll = r.legRoll[li];
  if (rho > 1e-9) {
    const c = Math.acos(Math.max(-1, Math.min(1, T.x / rho))), beta = Math.atan2(fy, fx);
    const ra = wrap(c - beta), rb = wrap(-c - beta);
    roll = Math.abs(wrap(ra - roll)) <= Math.abs(wrap(rb - roll)) ? ra : rb;
  }
  const cr = Math.cos(roll), sr = Math.sin(roll);
  /**
   * a rest offset's height once rolled (its forward reach is not changed by a roll)
   *
   * @param o - The rest offset.
   * @returns The height.
   */
  const upOf = (o: THREE.Vector3) => o.x * sr + o.y * cr;
  const setHip = (a: number) => {
    hip.quaternion.setFromAxisAngle(Y, r.legYaw[li]).multiply(QX.setFromAxisAngle(X, a));
    if (roll) hip.quaternion.multiply(QZ.setFromAxisAngle(Z, roll));
  };
  const k1 = r.bones[nodes[1]].position;
  if (nodes.length === 2) {
    // one link: it can only be aimed
    setHip(wrap(Math.atan2(T.z, T.y) - Math.atan2(k1.z, upOf(k1))));
    return;
  }
  const knee = r.bones[nodes[1]];
  const k2 = r.bones[nodes[2]].position;
  if (nodes.length === 3) {
    const [a, b] = twoBone(upOf(k1), k1.z, upOf(k2), k2.z, T.y, T.z, r.legHip[li], r.legKnee[li]);
    setHip(a);
    knee.quaternion.setFromAxisAngle(X, b);
    return;
  }
  // three links and more: the foot below the ankle keeps the angle the gait gave it, so the ankle is what
  // the hip and the knee leave it to reach
  const ankle = r.bones[nodes[2]];
  let wy = 0, wz = 0;
  for (let j = 3; j < nodes.length; j++) {
    const o = r.bones[nodes[j]].position;
    wy += upOf(o);
    wz += o.z;
  }
  const low = r.legHip[li] + r.legKnee[li] + r.legAnkle[li];
  const dy = T.y - (wy * Math.cos(low) - wz * Math.sin(low));
  const dz = T.z - (wy * Math.sin(low) + wz * Math.cos(low));
  const [a, b] = twoBone(upOf(k1), k1.z, upOf(k2), k2.z, dy, dz, r.legHip[li], r.legKnee[li]);
  setHip(a);
  knee.quaternion.setFromAxisAngle(X, b);
  ankle.quaternion.setFromAxisAngle(X, low - a - b);
}
