/**
 * Where each species lives, drawn on the globe: a shell just over the clouds, coloured from the range map
 * (rangeMap.ts) by direction alone — each point's longitude and latitude, the simulation's own map
 * (sim/ranges.ts) — so it lies over land and sea alike. Now: painted again from the members' places twice a
 * second. Replayed: each species' spread as it stood, from one moment to another in a few seconds (the clock
 * kept in REPLAY for the HUD). Seen from orbit and over a region; it fades out as the camera comes down to
 * the ground.
 */
import { type ReactElement, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { World } from '../../sim/world';
import { MAP_H, MAP_W } from '../../sim/ranges';
import { liveLayers, paintRanges, spreadLayers } from './rangeMap';
import { useWorldUi } from '../worldStore';

/** how long a replay of a spread takes (s) */
export const REPLAY_SECONDS = 12;
/** the replay's clock: the moment it shows (sim time), and how far through it is (0 … 1) */
export const REPLAY = { t: 0, f: 0 };

const VERT = /* glsl */ `varying vec3 vP;
void main() {
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// (longitude and latitude as the simulation's map has them: planetSurface.ts's mapAt)
const FRAG = /* glsl */ `uniform sampler2D uMap;
uniform float uFade;
varying vec3 vP;
void main() {
  vec3 d = normalize(vP);
  float u = fract(atan(-d.z, d.x) / 6.28318531);
  float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5;
  vec4 c = texture2D(uMap, vec2(u, v));
  if (c.a * uFade < 0.01) discard;
  gl_FragColor = vec4(c.rgb, c.a * uFade);
}`;

/** The species' ranges, drawn as a shell over the planet when the ranges are on. */
export function Ranges({ world, R, relief }: { world: World; R: number; relief: number }): ReactElement | null {
  const on = useWorldUi((s) => s.ranges);
  const data = useMemo(() => new Uint8Array(MAP_W * MAP_H * 4), []);
  const tex = useMemo(() => {
    const t = new THREE.DataTexture(data, MAP_W, MAP_H, THREE.RGBAFormat);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }, [data]);
  const mat = useMemo(
    () => new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex }, uFade: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false }),
    [tex],
  );
  const geo = useMemo(() => new THREE.SphereGeometry(1, 128, 64), []);
  useEffect(
    () => () => {
      tex.dispose();
      mat.dispose();
      geo.dispose();
    },
    [tex, mat, geo],
  );
  // (just over the clouds' shell: PlanetSky.tsx)
  const Rs = R + relief * 1.15 + 7;
  const since = useRef(Infinity);
  const started = useRef<{ key: string; at: number } | null>(null);
  useFrame(({ camera, clock }, dt) => {
    const ui = useWorldUi.getState();
    if (!ui.ranges) return;
    const r = camera.position.length();
    mat.uniforms.uFade.value = THREE.MathUtils.smoothstep(r, Rs + 12, Rs + 90);
    const rp = ui.replay;
    if (rp) {
      const key = `${rp.from}:${rp.to}:${rp.species}`;
      if (started.current?.key !== key) started.current = { key, at: clock.elapsedTime };
      const f = Math.min(1, (clock.elapsedTime - started.current.at) / REPLAY_SECONDS);
      REPLAY.f = f;
      REPLAY.t = rp.from + (rp.to - rp.from) * f;
      paintRanges(data, spreadLayers(world, REPLAY.t, rp.species), MAP_W, MAP_H, 2);
      tex.needsUpdate = true;
      if (f >= 1) {
        started.current = null;
        ui.setReplay(null);
        since.current = Infinity;
      }
      return;
    }
    started.current = null;
    since.current += dt;
    if (since.current < 0.5) return;
    since.current = 0;
    paintRanges(data, liveLayers(world, ui.rangeOf));
    tex.needsUpdate = true;
  });
  // (switched on: painted at once)
  useEffect(() => {
    since.current = Infinity;
  }, [on]);
  if (!on) return null;
  return <mesh geometry={geo} material={mat} scale={Rs} renderOrder={1.6} frustumCulled={false} />;
}
