/**
 * A single offspring in the breeder gallery: a small static render of a candidate creature, drawn
 * into ONE shared canvas the gallery owns (nine canvases meant nine WebGL contexts, and the browser
 * drops contexts past ~16). Each is lit by the same procedural studio environment as the hero view
 * and wears the same hybrid skin — but the skins are built staggered (slot i upgrades from the capsule
 * kit after a short delay), so a fresh litter never stalls a frame building nine surfaces at once.
 * Where the browser draws without a graphics card the delays mean nothing — each skin's frame takes
 * longer than all of them together, and the nine would land in one frame of seconds — so there the
 * skins take turns: one is built and drawn, the page is left to itself for a moment, then the next.
 *
 * The thumbnail's scene lives in the gallery canvas (a portal into its own THREE.Scene) and draws
 * itself, scissored, into the rectangle of its button — measured against the canvas's own rectangle
 * every frame. (drei's <View> did this for us, but it judges a view offscreen by comparing the
 * view's position in the WINDOW with the canvas's SIZE — it assumes a full-window canvas. The
 * gallery's canvas sits in the right-hand rail, so after its first frame every thumbnail decided it
 * was offscreen and never drew again: the litter froze on the first generation it showed.)
 */
import { type ReactElement, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { grow } from '../engine/grow';
import { CreatureMesh } from './CreatureMesh';
import { StudioEnvironment } from './StudioEnvironment';
import { framingOf } from './framing';
import { scissorRect } from './scissor';
import { restPosed } from './rig';
import { heldDraws, onProgramsBuilt } from './programs';
import type { Genome } from '../engine/genome';
import { noGpu } from '../ui/gpu';

// The turns: jobs run one at a time, each followed by the frame it asked for and a pause in which
// the page answers whatever was clicked meanwhile.
const TURN_GAP_MS = 120;
const turns: (() => void)[] = [];
let turning = false;
function nextTurn(): void {
  const job = turns.shift();
  if (!job) {
    turning = false;
    return;
  }
  job();
  afterFrame(nextTurn);
}
/**
 * (once two of the page's frames have come close together — the slow one just asked for is behind
 * them — and then the pause)
 *
 * @param then - What to run.
 */
function afterFrame(then: () => void): void {
  let last = 0;
  const tick = (t: number) => {
    if (last > 0 && t - last < 50) setTimeout(then, TURN_GAP_MS);
    else {
      last = t;
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);
}
/**
 * Run `job` when its turn comes; returns a way to withdraw it.
 *
 * @param job - The job.
 */
function takeTurn(job: () => void): () => void {
  turns.push(job);
  if (!turning) {
    turning = true;
    afterFrame(nextTurn);
  }
  return () => {
    const i = turns.indexOf(job);
    if (i >= 0) turns.splice(i, 1);
  };
}

/**
 * `onDrawn` is told each time this slot has been drawn whole: its creature's seed, and whether that
 * was its smooth skin (the kit is drawn first, while the skin is built).
 */
export function OffspringThumb({ genome, slot, track, onDrawn }: { genome: Genome; slot: number; track: MutableRefObject<(HTMLElement | null)[]>; onDrawn?: (slot: number, seed: number, skin: boolean) => void }): ReactElement {
  // (a snake lies in its resting S, as it does on the main stage — no rig here to pose it)
  const phenotype = useMemo(() => restPosed(grow(genome)), [genome]);
  const framing = useMemo(() => framingOf(phenotype), [phenotype]);
  const [smooth, setSmooth] = useState(false);
  useEffect(() => {
    setSmooth(false);
    if (noGpu()) return takeTurn(() => setSmooth(true));
    // (one ~20–50 ms build per slot, spaced so input still gets in between them)
    const t = setTimeout(() => setSmooth(true), 40 + slot * 55);
    return () => clearTimeout(t);
  }, [phenotype, slot]);

  const [scene] = useState(() => new THREE.Scene());
  const camera = useMemo(() => {
    const d = framing.size * 1.75;
    const cam = new THREE.PerspectiveCamera(36, 1, framing.size * 0.01, framing.size * 40);
    cam.position.set(d * 0.62, d * 0.34, d * 0.72);
    cam.lookAt(0, 0, 0);
    return cam;
  }, [framing]);

  // The canvas renders on demand and keeps its pixels between frames (preserveDrawingBuffer), so a
  // thumbnail redraws only when ITS content changed or it moved — a skin upgrading in one slot used to
  // redraw all nine scenes, twice, for each of the nine upgrades. Ask for a frame whenever this
  // thumbnail's content changes (and once more shortly after, when a freshly built skin has landed).
  const invalidate = useThree((s) => s.invalidate);
  const renderer = useThree((s) => s.gl);
  const dirty = useRef(true);
  const drawn = useRef({ left: NaN, bottom: NaN, width: NaN, height: NaN, cw: 0, ch: 0 });
  const told = useRef(onDrawn);
  told.current = onDrawn;
  useEffect(() => {
    dirty.current = true;
    invalidate();
    const t = setTimeout(() => {
      dirty.current = true;
      invalidate();
    }, 120);
    return () => clearTimeout(t);
  }, [phenotype, smooth, invalidate]);
  // A creature whose programs were still building was held out of its frame (programs.ts guardDraws):
  // it is drawn again once they are built. (Marked drawn regardless, it never was: the whole litter
  // stayed blank on a machine where the creature's shader takes seconds to build.)
  useEffect(
    () =>
      onProgramsBuilt(renderer, () => {
        dirty.current = true;
        invalidate();
      }),
    [renderer, invalidate],
  );

  useFrame(({ gl }) => {
    const el = track.current[slot];
    if (!el) return;
    const r = scissorRect(el.getBoundingClientRect(), gl.domElement.getBoundingClientRect());
    if (!r) return;
    // (a resized drawing buffer comes back blank: everything redraws)
    const cw = gl.domElement.width;
    const ch = gl.domElement.height;
    const d = drawn.current;
    if (!dirty.current && d.left === r.left && d.bottom === r.bottom && d.width === r.width && d.height === r.height && d.cw === cw && d.ch === ch) return;
    dirty.current = false;
    Object.assign(d, r, { cw, ch });
    const aspect = r.width / r.height;
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.setViewport(r.left, r.bottom, r.width, r.height);
    gl.setScissor(r.left, r.bottom, r.width, r.height);
    gl.setScissorTest(true);
    gl.clear(true, true, true); // this rectangle only: last generation's creature must not show through
    const held = heldDraws(gl);
    gl.render(scene, camera);
    gl.setScissorTest(false);
    gl.autoClear = autoClear;
    // (held back for a program still building: drawn again when it is built)
    if (heldDraws(gl) > held) {
      dirty.current = true;
      el.dataset.drawn = `${genome.seed}:wait`;
      return;
    }
    // what this slot shows now (headless checks read it: the preview must match the litter)
    el.dataset.drawn = `${genome.seed}:${smooth ? 'skin' : 'kit'}`;
    told.current?.(slot, genome.seed, smooth);
  }, 1);

  const c = framing.center;
  return createPortal(
    <>
      {/* (the hero stage's own lights, so a pick looks on the stage as it did in its slot) */}
      <StudioEnvironment />
      <hemisphereLight args={['#cfe0ff', '#2a2620', 0.55]} />
      <ambientLight intensity={0.22} />
      <directionalLight position={[framing.size * 1.2, framing.size * 1.8, framing.size]} intensity={1.15} />
      <directionalLight position={[-framing.size, framing.size * 0.6, -framing.size * 0.8]} intensity={0.35} color="#a7c0ff" />
      <group position={[-c[0], -c[1], -c[2]]}>
        <CreatureMesh phenotype={phenotype} skinMode={smooth ? 'hybrid' : 'capsules'} quality="low" />
      </group>
    </>,
    scene,
  );
}
