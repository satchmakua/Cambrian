/**
 * A turntable's framing: where the bodies of one line stand, and where the one camera stands that shows any of
 * them, turned, without moving. Each stands on the middle of the same floor at its own size, so a line that
 * grew is seen to grow; the camera is set by the largest of them and looks at the middle of the tallest.
 *
 * Pure arithmetic over the bodies' framings (framing.ts): the portraits' offscreen stage draws by it
 * (portrait.tsx `withTurntable`), and a clip lays the floor's shadow by `floorOf`.
 */
import type { Framing } from './framing';

/** The line of sight, from the bodies out to the camera: the portraits' three-quarter view, a unit long. */
export const STAGE_VIEW: readonly [number, number, number] = (() => {
  const v = [0.66, 0.3, 0.7];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();

/** The camera's field of view from top to bottom, in degrees: the portraits'. */
export const STAGE_FOV = 34;

/** how far back the camera stands, as a multiple of the largest body's size: room for it to turn in */
const REACH = 1.95;

/** the smallest a body is drawn, as a share of the largest: a smaller one is drawn up to it, to be seen at all */
const SMALLEST = 0.4;

/** Where one body stands on the stage. */
export interface StageBody {
  /** how much larger than life it is drawn (1, but for a body far smaller than the line's largest) */
  scale: number;
  /** where its own origin goes, before it is scaled and turned: its middle over the floor's, its feet on it */
  offset: [number, number, number];
  /** how wide it stands on the floor as drawn, in the stage's units: the longer of its width and length */
  span: number;
}

/** A stage set for the bodies of one line. */
export interface Stage {
  /** how far the camera stands from the point it looks at */
  distance: number;
  /** how high above the floor that point is: half the tallest body's height */
  lookY: number;
  /** each body's place, in the order given */
  bodies: StageBody[];
}

/**
 * Sets the stage for a line's bodies.
 *
 * @param framings - Each body's framing, in the line's order.
 * @returns The stage: one with no bodies stands the camera a unit back.
 */
export function stageOf(framings: readonly Framing[]): Stage {
  const largest = Math.max(0, ...framings.map((f) => f.size));
  const bodies = framings.map((f): StageBody => {
    const scale = f.size > 0 && f.size < SMALLEST * largest ? (SMALLEST * largest) / f.size : 1;
    return {
      scale,
      offset: [-f.center[0], -(f.center[1] - f.ext[1] / 2), -f.center[2]],
      span: scale * Math.max(f.ext[0], f.ext[2]),
    };
  });
  const tallest = Math.max(0, ...framings.map((f, i) => f.ext[1] * bodies[i].scale));
  return { distance: Math.max(1, REACH * largest), lookY: tallest / 2, bodies };
}

/** Where the floor's middle is drawn, and how the floor lies there. */
export interface Floor {
  /** the floor's middle on the picture, in pixels from its top left */
  x: number;
  y: number;
  /** how many pixels a unit of the stage is drawn across, at the floor's middle */
  unit: number;
  /** how much a circle on the floor is flattened, top to bottom, seen from the camera (0…1) */
  squash: number;
}

/**
 * Where a stage's floor is drawn on a picture of it.
 *
 * @param stage - The stage.
 * @param width - The picture's width, in pixels.
 * @param height - Its height.
 * @returns The floor's middle, scale and flattening.
 */
export function floorOf(stage: Pick<Stage, 'distance' | 'lookY'>, width: number, height: number): Floor {
  // (the camera looks down its line of sight at a point `lookY` over the floor's middle: the middle is that
  // far below the point, a little further off than it, and seen at the sight's own slant)
  const rise = STAGE_VIEW[1];
  const level = Math.sqrt(1 - rise * rise);
  const focal = height / 2 / Math.tan((STAGE_FOV * Math.PI) / 360);
  const depth = stage.distance + stage.lookY * rise;
  return { x: width / 2, y: height / 2 + (focal * stage.lookY * level) / depth, unit: focal / depth, squash: rise };
}
