/**
 * Where rain and snow fall round the camera, worked out apart from the drawing (Weather.tsx) so it runs in a
 * plain Node test: the frame the drops fall in, how much of the weather a camera at some height is in, and
 * the weather at one of a planet's places.
 *
 * The drops live in a box that travels with the camera. A drop's place in the box is its own seed, wrapped
 * about how far the camera has come, so as the camera moves a drop stays where it was in the world until it
 * leaves the box, and another comes in on the far side. In the valley that distance is the camera's own x
 * and z, and down is −Y. On a planet down is toward its centre and turns as the camera goes round it, so
 * the frame is carried along: each frame's east is the last one's laid flat on the ground the camera is over
 * now (so the box never spins about its up), and the camera's travel is counted along the frame's own east
 * and north.
 */
import { climateOf, isNight, type World } from '../sim/model';
import { anyTangent, cross, dot, normalize, tangent, type Vec3 } from '../sim/sphere';
import type { Place, SeasonsNow } from '../sim/surface';
import type { Weather } from '../sim/weather';

/** The frame the drops fall in, and how far the camera has come across it. */
export interface PrecipFrame {
  /** the box's three axes in the world: up is against the fall, and north is east × up */
  east: Vec3;
  up: Vec3;
  north: Vec3;
  /** the box's size along east and north (bu) */
  size: [number, number];
  /** how far the camera has come along east and north, in boxes, each kept to 0 … 1 */
  shift: [number, number];
  /** where the camera was when the frame was last carried (null: never yet) */
  last: Vec3 | null;
}

const fract = (x: number): number => x - Math.floor(x);

/**
 * A frame for a box `sizeEast` by `sizeNorth` across, standing as the valley's does: east +X, up +Y, north +Z.
 *
 * @param sizeEast - The box's size along east.
 * @param sizeNorth - The box's size along north.
 * @returns The frame.
 */
export function precipFrame(sizeEast: number, sizeNorth: number): PrecipFrame {
  return { east: [1, 0, 0], up: [0, 1, 0], north: [0, 0, 1], size: [sizeEast, sizeNorth], shift: [0, 0], last: null };
}

/**
 * Carries a frame to the camera over flat ground (the valley): its axes are the world's, and the camera has
 * come as far as its own x and z.
 *
 * @param f - The frame.
 * @param cam - The camera's place.
 */
export function carryFlat(f: PrecipFrame, cam: Vec3): void {
  f.shift[0] = fract(cam[0] / f.size[0]);
  f.shift[1] = fract(cam[2] / f.size[1]);
  f.last = [cam[0], cam[1], cam[2]];
}

/**
 * Carries a frame to the camera round a planet whose centre is the world's: up is out from the centre through
 * the camera, east is the last east laid flat on the ground there, and the camera's travel since is added
 * along the new east and north.
 *
 * @param f - The frame.
 * @param cam - The camera's place.
 */
export function carryRound(f: PrecipFrame, cam: Vec3): void {
  const up = normalize(cam);
  if (up[0] === 0 && up[1] === 0 && up[2] === 0) return; // (at the very centre there is no down)
  // (an east nearly along the new up, after a jump a quarter of the way round, cannot be laid flat: any will do)
  const flat = Math.abs(dot(f.east, up)) < 0.98 ? tangent(up, f.east) : anyTangent(up);
  f.up = up;
  f.east = flat;
  f.north = cross(flat, up);
  if (f.last) {
    const d: Vec3 = [cam[0] - f.last[0], cam[1] - f.last[1], cam[2] - f.last[2]];
    f.shift[0] = fract(f.shift[0] + dot(d, f.east) / f.size[0]);
    f.shift[1] = fract(f.shift[1] + dot(d, f.north) / f.size[1]);
  }
  f.last = [cam[0], cam[1], cam[2]];
}

/**
 * Where a drop is in the world: the vertex shader's own placing (Weather.tsx's `placed`), here for the tests.
 * Its seed's x and z are its place across the box, wrapped about the camera's travel; its y, less how far
 * it has fallen, is its height in a box `tall` high that hangs a little more below the camera than above.
 *
 * @param f - The frame.
 * @param cam - The camera's place.
 * @param seed - The drop's seed, each of the three 0 … 1.
 * @param tall - The box's height.
 * @param fallen - How far the drop has fallen (bu).
 * @returns The drop's place.
 */
export function dropAt(f: PrecipFrame, cam: Vec3, seed: Vec3, tall: number, fallen: number): Vec3 {
  const x = (fract(seed[0] - f.shift[0]) - 0.5) * f.size[0];
  const y = -tall * 0.55 + fract(seed[1] - fallen / tall) * tall;
  const z = (fract(seed[2] - f.shift[1]) - 0.5) * f.size[1];
  return [cam[0] + f.east[0] * x + f.up[0] * y + f.north[0] * z, cam[1] + f.east[1] * x + f.up[1] * y + f.north[1] * z, cam[2] + f.east[2] * x + f.up[2] * y + f.north[2] * z];
}

/** below this height over the ground (bu) a camera is in the weather whole, and above the second not at all */
export const WEATHER_LOW = 40;
export const WEATHER_HIGH = 110;

/**
 * How much of the ground's weather a camera at a height is in: all of it near the ground, none from high in
 * the air (a planet seen from orbit shows its weather as clouds, not as rain on the lens).
 *
 * @param height - The camera's height over the ground under it (bu).
 * @returns The share, 0 to 1.
 */
export function nearGround(height: number): number {
  const t = Math.min(1, Math.max(0, (height - WEATHER_LOW) / (WEATHER_HIGH - WEATHER_LOW)));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * The field cell a planet's camera looks at while it is in the weather there (null: it is high in the air, or
 * the world is a valley). The HUD's word for the weather is for this place, so it says what is on screen.
 */
export const WATCHED: { cell: number | null } = { cell: null };

/**
 * The place a planet's camera looks at, from any height, and how far the camera has drawn back into space (0
 * on the ground … 1 in orbit). `at` is null in the valley, whose camera's own target is the place. The sound
 * is that place's: what grows there, its night and its season.
 */
export const LOOKED: { at: Place | null; orbit: number } = { at: null, orbit: 0 };

/**
 * The weather over one of a planet's field cells, as the simulation has it now.
 *
 * @param now - The planet's seasons and weather.
 * @param cell - The field cell.
 * @returns The weather there.
 */
export function skyAt(now: SeasonsNow, cell: number): Weather {
  return { cloud: now.cloud[cell], rain: now.rain[cell], snow: now.snowing[cell] === 1 };
}

/**
 * The night and the cold the camera hears: the valley's are one over all of it; a planet's are those of the
 * place its camera looks at (its sun down there, that place's season), while the camera is down in it.
 *
 * @param w - The world.
 * @param cell - The field cell a planet's camera looks at (`WATCHED.cell`), or null.
 * @returns Whether it is night there, and how cold it is (0 mild … 1 a hard frost).
 */
export function airAt(w: World, cell: number | null): { night: boolean; cold: number } {
  const S = w.surface;
  const now = S.kind === 'planet' && cell !== null ? S.seasonsNow?.(w) : undefined;
  if (!now || cell === null) return { night: isNight(w.time), cold: Math.min(1, climateOf(w).cold) };
  return { night: S.night(S.cellCenter(cell), w.time), cold: Math.min(1, now.cold[cell]) };
}
