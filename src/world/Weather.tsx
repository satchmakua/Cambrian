/**
 * The weather you see: rain streaks or drifting snowflakes in a box that travels with the camera
 * (GPU-animated: each drop's fall and wrap is a function of time in the vertex shader, so thousands
 * cost one draw and no per-frame CPU), and a shared WEATHER_LOOK the sky, the ground and the sound
 * read from. The weather itself is the sim's: the valley's one sky (src/sim/weather.ts, a pure function
 * of seed and time), or on a planet the sky over the place looked at (src/sim/planetSeasons.ts's fronts).
 * There the drops fall toward the planet's centre, in a frame carried round it with the camera (precip.ts).
 */
import { type ReactElement, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { skyNow, type World } from '../sim/world';
import type { Weather } from '../sim/weather';
import { SEASON_LOOK } from './Landscape';
import { useQuality } from '../ui/settings';
import { carryFlat, carryRound, precipFrame } from './precip';

/**
 * The look of the sky right now — eased toward the sim's weather; `wet` lags behind the rain. `near`: how
 * much of that weather the camera is in — all of it in the valley; on a planet all of it near the ground and
 * none from high in the air (precip.ts's `nearGround`), where its weather shows as clouds.
 */
export const WEATHER_LOOK = { cloud: 0, rain: 0, snow: false, wet: 0, lastT: -1, near: 1 };

/**
 * Ease the shared look toward the valley's weather at the world's time (call once a frame).
 *
 * @param w - The world.
 * @param dt - The frame's time, in seconds.
 */
export function updateWeatherLook(w: World, dt: number): void {
  easeWeatherLook(skyNow(w), w.time, dt); // (the weather, or the shower god mode called down)
}

/**
 * Ease the shared look toward a sky (call once a frame): the valley's, or the one over the place a planet's
 * camera looks at.
 *
 * @param sky - The weather to ease toward.
 * @param time - The world's time, in sim seconds.
 * @param dt - The frame's time, in seconds.
 */
export function easeWeatherLook(sky: Weather, time: number, dt: number): void {
  const L = WEATHER_LOOK;
  const k = Math.min(1, dt * 1.5);
  L.cloud += (sky.cloud - L.cloud) * k;
  L.rain += (sky.rain - L.rain) * k;
  L.snow = sky.snow;
  // the ground soaks up a shower quickly and dries over a few minutes of sim time
  const simDt = L.lastT < 0 ? 0 : Math.max(0, Math.min(30, time - L.lastT));
  L.lastT = time;
  const target = sky.snow ? 0 : sky.rain;
  L.wet += (target - L.wet) * Math.min(1, simDt * (target > L.wet ? 0.08 : 0.006));
  SEASON_LOOK.wet.value = L.wet;
}

const BOX = new THREE.Vector3(56, 30, 56);
const PRECIP_DAY = { value: 1 };
const CAM: [number, number, number] = [0, 0, 0];
/** How much rain and how much snow is drawn round the camera now, each 0 to 1 (for a headless check). */
export const PRECIP_SEEN = { rain: 0, snow: 0 };

// A drop's place in the box (east, up, north of the camera): its seed wrapped about the camera's travel,
// and its fall. `placed` stands the box in the world, in the frame it is carried in (precip.ts, whose
// `dropAt` is these two in one).
const COMMON = /* glsl */ `
attribute vec3 aSeed;
attribute float aRand;
uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uAmt;
uniform vec3 uEast; uniform vec3 uUp; uniform vec3 uNorth; uniform vec2 uShift;
varying float vA;
vec3 inBox(vec3 s, float fall) {
  return vec3(
    (fract(s.x - uShift.x) - 0.5) * uBox.x,
    -uBox.y * 0.55 + fract(s.y - fall / uBox.y) * uBox.y,
    (fract(s.z - uShift.y) - 0.5) * uBox.z);
}
vec3 placed(vec3 l) {
  return uCam + uEast * l.x + uUp * l.y + uNorth * l.z;
}
`;

function rainGeometry(N_RAIN: number): THREE.BufferGeometry {
  const seed = new Float32Array(N_RAIN * 2 * 3);
  const end = new Float32Array(N_RAIN * 2);
  const rnd = new Float32Array(N_RAIN * 2);
  for (let i = 0; i < N_RAIN; i++) {
    const s = [Math.random(), Math.random(), Math.random()];
    const r = Math.random();
    for (let v = 0; v < 2; v++) {
      seed.set(s, (i * 2 + v) * 3);
      end[i * 2 + v] = v;
      rnd[i * 2 + v] = r;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_RAIN * 2 * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
  return g;
}

function snowGeometry(N_SNOW: number): THREE.BufferGeometry {
  const seed = new Float32Array(N_SNOW * 3);
  const rnd = new Float32Array(N_SNOW);
  for (let i = 0; i < N_SNOW; i++) {
    seed.set([Math.random(), Math.random(), Math.random()], i * 3);
    rnd[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_SNOW * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
  return g;
}

/**
 * The rain and snow round the camera. `round`: on a planet, where they fall toward its centre. `order`: when
 * they are drawn among the scene's other see-through things (a planet's go over its sea, clouds and air,
 * which would else be painted over them).
 */
export function Precipitation({ round = false, order = 0 }: { round?: boolean; order?: number }): ReactElement {
  const camera = useThree((s) => s.camera);
  // (how many streaks and flakes is a graphics option: rebuilt when it changes)
  const n = Math.max(1, useQuality().precipitation);
  const frame = useMemo(() => precipFrame(BOX.x, BOX.z), []);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uBox: { value: BOX },
      uAmt: { value: 0 },
      uDay: PRECIP_DAY,
      uEast: { value: new THREE.Vector3(1, 0, 0) },
      uUp: { value: new THREE.Vector3(0, 1, 0) },
      uNorth: { value: new THREE.Vector3(0, 0, 1) },
      uShift: { value: new THREE.Vector2() },
    }),
    [],
  );
  const rain = useMemo(() => {
    const geo = rainGeometry(n);
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: COMMON + /* glsl */ `
        attribute float aEnd;
        void main() {
          float fall = uTime * 24.0 * (0.85 + 0.3 * aSeed.y);
          vec3 l = inBox(aSeed, fall);
          // a streak slanted by the wind; the drops past the shower's strength are hidden
          l += normalize(vec3(0.16, -1.0, 0.07)) * aEnd * 1.1;
          vA = step(aRand, uAmt) * mix(0.0, 1.0, aEnd);
          gl_Position = projectionMatrix * viewMatrix * vec4(placed(l), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDay;
        varying float vA;
        void main() {
          if (vA <= 0.001) discard;
          // brighter toward the streak's head, a pale blue-white that reads on turf and on sky alike
          gl_FragColor = vec4(mix(vec3(0.45, 0.5, 0.6), vec3(0.86, 0.9, 0.96), uDay), 0.62 * sqrt(vA));
        }`,
    });
    const obj = new THREE.LineSegments(geo, mat);
    obj.frustumCulled = false;
    obj.renderOrder = order;
    return obj;
  }, [uniforms, n, order]);
  const snow = useMemo(() => {
    const geo = snowGeometry(n);
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: COMMON + /* glsl */ `
        void main() {
          float fall = uTime * 1.9 * (0.7 + 0.6 * aRand);
          vec3 l = inBox(aSeed, fall);
          // flakes drift and flutter as they fall
          l.x += sin(uTime * 0.9 + aSeed.y * 31.0) * 0.7;
          l.z += cos(uTime * 0.7 + aSeed.x * 23.0) * 0.5;
          vA = step(aRand, uAmt);
          vec4 mv = viewMatrix * vec4(placed(l), 1.0);
          // (a flake against the lens is a blur the size of a hand: none is drawn larger than a far one's few
          // times, and those nearest thin away)
          gl_PointSize = min(26.0, (1.0 + aRand * 0.9) * 130.0 / max(1.0, -mv.z));
          vA *= smoothstep(0.8, 3.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDay;
        varying float vA;
        void main() {
          if (vA <= 0.001) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          // faintly blue-grey, so a flake still reads against snow-covered ground
          gl_FragColor = vec4(mix(vec3(0.5, 0.55, 0.65), vec3(0.86, 0.89, 0.95), uDay), (1.0 - smoothstep(0.25, 0.5, d)) * 0.9 * vA);
        }`,
    });
    const obj = new THREE.Points(geo, mat);
    obj.frustumCulled = false;
    obj.renderOrder = order;
    return obj;
  }, [uniforms, n, order]);

  useEffect(
    () => () => {
      for (const o of [rain, snow]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    },
    [rain, snow],
  );

  useFrame((st) => {
    const L = WEATHER_LOOK;
    const c = camera.position;
    CAM[0] = c.x;
    CAM[1] = c.y;
    CAM[2] = c.z;
    if (round) carryRound(frame, CAM);
    else carryFlat(frame, CAM);
    uniforms.uTime.value = st.clock.elapsedTime;
    uniforms.uCam.value.copy(c);
    uniforms.uEast.value.set(frame.east[0], frame.east[1], frame.east[2]);
    uniforms.uUp.value.set(frame.up[0], frame.up[1], frame.up[2]);
    uniforms.uNorth.value.set(frame.north[0], frame.north[1], frame.north[2]);
    uniforms.uShift.value.set(frame.shift[0], frame.shift[1]);
    const falling = L.rain * L.near;
    uniforms.uAmt.value = Math.min(1, falling * 1.1);
    rain.visible = !L.snow && falling > 0.01;
    snow.visible = L.snow && falling > 0.01;
    PRECIP_SEEN.rain = rain.visible ? uniforms.uAmt.value : 0;
    PRECIP_SEEN.snow = snow.visible ? uniforms.uAmt.value : 0;
  });
  return (
    <>
      <primitive object={rain} />
      <primitive object={snow} />
    </>
  );
}

/**
 * Daylight 0..1 for the precipitation's tint (set by the sky).
 *
 * @param day - The daylight, 0 to 1.
 */
export function setPrecipDaylight(day: number): void {
  PRECIP_DAY.value = day;
}
