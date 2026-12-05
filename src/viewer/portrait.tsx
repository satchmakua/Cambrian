/**
 * Portraits — a small still image of a creature, for the HTML panels (the World's creature card, the
 * chronicle of a fast-forward, …) where a live 3D view would mean another canvas per panel.
 *
 * One offscreen R3F root (one WebGL context, created on first use) renders the creature exactly as
 * the breeder does — the same CreatureMesh, hybrid skin, studio light — in a three-quarter view, and
 * the frame is read back as a PNG data URL. Requests queue (one render at a time, an urgent one —
 * the card being looked at — first) and are cached by the genome's share string, so a species'
 * portrait is drawn once.
 *
 * The same stage is lent, a turn at a time, to whoever draws something other than a portrait on it
 * (`withTurntable`: the bodies of one line, each turned as it is drawn — what a clip is recorded from).
 */
import { createRoot, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { useEffect, useRef, useState } from 'react';
import type { Genome } from '../engine/genome';
import { grow, type Phenotype } from '../engine/grow';
import { encodeGenome } from '../engine/share';
import { CreatureMesh, prebuildSkin, skinKey } from './CreatureMesh';
import { keepUnused } from './geometryCache';
import { StudioEnvironment } from './StudioEnvironment';
import { KeepPrograms, shadersSettled } from './programs';
import { framingOf } from './framing';
import { LidContext } from './eyelids';
import { STAGE_FOV, STAGE_VIEW, floorOf, stageOf, type Floor, type Stage } from './turntable';
import { getQuality } from '../ui/settings';

/** eyes open, no blink: a still must not catch the lids half shut */
const AWAKE = { shut: 0, blink: false };

const W = 176;
const H = 132;
let root: ReturnType<typeof createRoot> | null = null;
let canvas: HTMLCanvasElement | null = null;

function Scene({ phenotype, onReady }: { phenotype: Phenotype; onReady: (draw: () => Promise<void>) => void }) {
  const f = framingOf(phenotype);
  const d = f.size * 1.7;
  const c = f.center;
  const advance = useThree((s) => s.advance);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    // the skin is built synchronously during render; give effects a tick to land, then draw
    // (…and where a program the creature needs is still being built, the draw leaves it out — see
    // guardDraws — so the portrait is drawn again once it is)
    const draw = async () => {
      advance(performance.now());
      if (await shadersSettled(gl)) advance(performance.now());
    };
    const t = setTimeout(() => onReady(draw), 30);
    return () => clearTimeout(t);
  }, [onReady, advance, gl]);
  return (
    <>
      <PerspectiveCamera
        makeDefault
        fov={34}
        aspect={W / H}
        near={f.size * 0.01}
        far={f.size * 40}
        position={[d * 0.66, d * 0.3, d * 0.7]}
        onUpdate={(cam: THREE.PerspectiveCamera) => cam.lookAt(0, 0, 0)}
      />
      <KeepPrograms />
      <StudioEnvironment />
      <hemisphereLight args={['#cfe0ff', '#2a2620', 0.55]} />
      <directionalLight position={[f.size, f.size * 1.6, f.size]} intensity={1.15} />
      <group position={[-c[0], -c[1], -c[2]]}>
        <LidContext.Provider value={AWAKE}>
          {/* (the shells of fur are a graphics option here as on the stage: none at low creature detail) */}
          <CreatureMesh phenotype={phenotype} skinMode="hybrid" quality="low" fur={getQuality().furShells} />
        </LidContext.Provider>
      </group>
    </>
  );
}

/**
 * The offscreen stage, made on first use, at a size: a portrait's, or whatever a turntable is lent at.
 *
 * @param width - Its width, in the stage's own pixels (drawn at twice as many).
 * @param height - Its height.
 * @returns The stage's root and its canvas.
 */
function stage(width: number, height: number): { root: ReturnType<typeof createRoot>; canvas: HTMLCanvasElement } {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    root = createRoot(canvas);
  }
  // (configured again, it takes the new size and keeps everything else: its context, its programs)
  root!.configure({
    gl: { preserveDrawingBuffer: true, alpha: true, antialias: true },
    size: { width, height, top: 0, left: 0 },
    dpr: 2,
    frameloop: 'never',
    camera: { fov: 34 },
  });
  return { root: root!, canvas };
}

function render(phenotype: Phenotype): Promise<string> {
  const at = stage(W, H);
  return new Promise<string>((resolve) => {
    const done = async (draw: () => Promise<void>) => {
      await draw();
      // encoded off the main thread (toDataURL encodes the PNG synchronously, in the middle of
      // whatever the page is doing — a World's first seconds)
      at.canvas.toBlob((b) => resolve(b ? URL.createObjectURL(b) : at.canvas.toDataURL('image/png')), 'image/png');
    };
    at.root.render(<Scene key={Math.random()} phenotype={phenotype} onReady={done} />);
  });
}

/** Wait for the page to be idle (a portrait never competes with a scene's first frames or a click). */
function idle(): Promise<void> {
  return new Promise((resolve) => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => resolve(), { timeout: 2500 });
    else setTimeout(resolve, 250);
  });
}

/** A queue of render jobs (see `createRenderQueue`). */
export interface RenderQueue<T> {
  /** queue a job (or, if it is queued already, find it), urgent or not; resolves when it has run */
  add(key: string, job: () => Promise<T>, urgent: boolean): Promise<T>;
  /**
   * queue a job of another kind, next in line, whose result is not kept: it has the queue to itself while
   * it runs, however long that is
   */
  alone<R>(job: () => Promise<R>): Promise<R>;
}

/**
 * Jobs run one at a time: an urgent one next, ahead of any waiting (a request that comes again as
 * urgent is moved up), and each of the others only when the page is idle. (First come first served,
 * the portrait of the animal just clicked waited behind every census icon of the World: eight
 * portraits, each after an idle wait.) A job's result is kept, so asking again is free.
 *
 * @param waitIdle - Resolves when the page is idle.
 * @returns The queue.
 */
export function createRenderQueue<T>(waitIdle: () => Promise<void>): RenderQueue<T> {
  // (a job settles its own request as it runs, so `go` never throws)
  type Job = { key: string; go: () => Promise<void>; urgent: boolean };
  const done = new Map<string, Promise<T>>();
  const waiting: Job[] = [];
  let busy = false;
  const pump = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    while (waiting.length) {
      let i = waiting.findIndex((j) => j.urgent);
      if (i < 0) {
        await waitIdle();
        // (an urgent request may have come while it waited)
        i = Math.max(0, waiting.findIndex((j) => j.urgent));
      }
      await waiting.splice(i, 1)[0].go();
    }
    busy = false;
  };
  return {
    add(key, run, urgent) {
      const known = done.get(key);
      if (known) {
        if (urgent) {
          const j = waiting.find((w) => w.key === key);
          if (j) j.urgent = true;
        }
        return known;
      }
      const p = new Promise<T>((resolve, reject) => waiting.push({ key, go: () => run().then(resolve, reject), urgent }));
      done.set(key, p);
      void pump();
      return p;
    },
    alone<R>(run: () => Promise<R>): Promise<R> {
      const p = new Promise<R>((resolve, reject) => waiting.push({ key: '', go: () => run().then(resolve, reject), urgent: true }));
      void pump();
      return p;
    },
  };
}

const QUEUE = createRenderQueue<string>(idle);

/**
 * A PNG (object/data) URL of this genome's creature (cached; drawn one at a time — an `urgent` one
 * next, the others when the page is idle).
 *
 * @param genome - The genome.
 * @param urgent - Whether to draw it next.
 * @returns The picture's address, once it is drawn.
 */
export function portraitOf(genome: Genome, urgent = false): Promise<string> {
  return QUEUE.add(encodeGenome(genome), () => render(grow(genome)), urgent);
}

/**
 * React: the portrait's data URL once drawn (null until then). `urgent` for the one being looked at
 * (a creature's own card), not for a row of icons.
 *
 * @param genome - The genome.
 * @param urgent - Whether to draw it next.
 */
export function usePortrait(genome: Genome | null | undefined, urgent = false): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!genome) return;
    let live = true;
    void portraitOf(genome, urgent).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [genome, urgent]);
  return url;
}

/** A stage on which the bodies of one line stand, each drawn alone and turned: what a clip is recorded from. */
export interface Turntable {
  /** the canvas they are drawn on, one at a time: a drawing is copied out of it before the next is made */
  canvas: HTMLCanvasElement;
  /** where the floor they stand on is drawn on that canvas */
  floor: Floor;
  /** how wide each body stands on the floor, in the floor's units */
  spans: number[];
  /** draws one of the bodies, turned about the vertical by `yaw` (radians), and none of the others */
  draw(body: number, yaw: number): void;
}

/** The bodies of a line on the stage, all hidden but the one being drawn. */
function Turning({ bodies, set, skin, onReady }: { bodies: Phenotype[]; set: Stage; skin: 'high' | 'low'; onReady: (draw: Turntable['draw']) => void }) {
  const stands = useRef<(THREE.Group | null)[]>([]);
  const advance = useThree((s) => s.advance);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const draw = (body: number, yaw: number) => {
      stands.current.forEach((g, k) => {
        if (!g) return;
        g.visible = k === body;
        if (k === body) g.rotation.y = yaw;
      });
      advance(performance.now());
    };
    let live = true;
    // (as a portrait: effects are given a tick to land. Then each body is drawn once, so every program any
    // of them needs is asked for, and those still being built are waited for: guardDraws)
    const t = setTimeout(async () => {
      for (let k = 0; k < bodies.length; k++) draw(k, 0);
      await shadersSettled(gl);
      if (live) onReady(draw);
    }, 30);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [bodies, advance, gl, onReady]);
  const d = set.distance;
  return (
    <>
      <PerspectiveCamera
        makeDefault
        fov={STAGE_FOV}
        near={d * 0.01}
        far={d * 40}
        position={[STAGE_VIEW[0] * d, set.lookY + STAGE_VIEW[1] * d, STAGE_VIEW[2] * d]}
        onUpdate={(cam: THREE.PerspectiveCamera) => cam.lookAt(0, set.lookY, 0)}
      />
      <KeepPrograms />
      <StudioEnvironment />
      {/* (the portraits' own lights: the same programs serve) */}
      <hemisphereLight args={['#cfe0ff', '#2a2620', 0.55]} />
      <directionalLight position={[d, d * 1.6, d]} intensity={1.15} />
      {bodies.map((p, k) => (
        <group key={k} ref={(g) => (stands.current[k] = g)} visible={false} scale={set.bodies[k].scale}>
          <group position={set.bodies[k].offset}>
            <LidContext.Provider value={AWAKE}>
              <CreatureMesh phenotype={p} skinMode="hybrid" quality={skin} fur={getQuality().furShells} />
            </LidContext.Provider>
          </group>
        </group>
      ))}
    </>
  );
}

/** how long a skin built for the turntable is kept before its body is on the stage (ms) */
const SKIN_KEEP_MS = 30000;

/** A turn of the page's thread given up, so a long piece of work does not hold it in one stretch. */
const breath = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Lends the portraits' stage as a turntable: the bodies of one line stand on it, at a size of the borrower's
 * choosing, and are drawn one at a time, turned, for as long as `use` runs. Portraits wait meanwhile (it takes
 * the queue's next turn), and the stage is given back, at a portrait's size, when `use` settles.
 *
 * @param genomes - The line's bodies, in order.
 * @param width - The picture's width, in pixels (an even number).
 * @param height - Its height.
 * @param use - Draws with the turntable. The stage is the borrower's until its promise settles.
 * @returns What `use` resolves to.
 */
export function withTurntable<T>(genomes: readonly Genome[], width: number, height: number, use: (table: Turntable) => Promise<T>): Promise<T> {
  return QUEUE.alone(async () => {
    const skin = getQuality().heroSkin;
    const bodies: Phenotype[] = [];
    // (each body's skin is built ahead of its first drawing, one a turn: built as they mount, a line's
    // eight held the page for the sum of them)
    for (const g of genomes) {
      const p = grow(g);
      prebuildSkin(p, 'hybrid', skin);
      // (kept until its body is on the stage: a surface nobody uses yet is let go in a moment)
      keepUnused(p, skinKey(true, skin), SKIN_KEEP_MS);
      bodies.push(p);
      await breath();
    }
    const set = stageOf(bodies.map(framingOf));
    const at = stage(width / 2, height / 2);
    try {
      const draw = await new Promise<Turntable['draw']>((ready) => {
        at.root.render(<Turning key={Math.random()} bodies={bodies} set={set} skin={skin} onReady={ready} />);
      });
      return await use({ canvas: at.canvas, floor: floorOf(set, width, height), spans: set.bodies.map((b) => b.span), draw });
    } finally {
      // (the bodies are taken down, and the stage is a portrait's again)
      at.root.render(null);
      stage(W, H);
    }
  });
}
