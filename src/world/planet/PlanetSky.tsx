/**
 * A planet's ground, waters and sky, as the game and the planet lab both draw them: the ground in its detail
 * chunks (GroundChunks.tsx), the sea and the lakes and rivers, the cloud shell from the simulation's own
 * fronts, the air (atmosphere.ts: the sky, and the light it lays over all of these), the stars, and the sun
 * where the simulation has it (its night is the creatures' night). The night side is moonlit, not black: a
 * dim blue light from the far side of the sky, a little cool fill everywhere, and the moon's light in the
 * air — so the ground and the living still show by night, as the valley's do. The ground is drawn in its
 * season where each hemisphere is, and the studio light that gives the bodies their sheen is turned up the
 * planet's up where the camera looks.
 *
 * Near the ground the sunlight is the sun's light as it reaches the place looked at: reddened and dimmed
 * as the sun goes down. The camera is in the weather of that place (the simulation's own: its fronts over
 * that place's climate): rain or snow falls round it toward the planet's centre (Weather.tsx), the sun is
 * dimmed under the cloud, and the air greys, with a shower's murk over the far ground. From high in the air
 * it is in none of it, and the weather shows as the clouds below.
 */
import { type ReactElement, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import * as THREE from 'three';
import { StudioEnvironment } from '../../viewer/StudioEnvironment';
import { yearPhase, type World } from '../../sim/world';
import type { PlanetSurface } from '../../sim/planetSurface';
import { LOOKED, nearGround, skyAt, WATCHED } from '../precip';
import { easeWeatherLook, Precipitation, setPrecipDaylight, WEATHER_LOOK } from '../Weather';
import { AIR } from '../../viewer/airShader';
import { getQuality } from '../../ui/settings';
import { airRadius, atmosphereMaterial, setAir } from './atmosphere';
import { airOf, sunlightAt } from './scattering';
import { CAMERA, LOOK } from './GlobeCamera';
import { cellsFor, cloudMaterial, freshWaterGeometry, freshWaterMaterial, GROUND_SEASON, groundMaterial, seaGeometry, seaMaterial, setFronts } from './planetMesh';
import { GroundChunks } from './GroundChunks';

const UP = new THREE.Vector3(0, 1, 0);
const AT = new THREE.Vector3();
const SUN = new THREE.Vector3();
/** the sunlight, the moonlight on the night side (the valley's night light's blue) and the cool fill everywhere */
const SUNLIGHT = 2.6;
const MOON = 0.55;
const FILL = 0.1;
/** under an overcast sky the cloud itself lights the ground, from every side: this much more fill by day */
const OVERCAST_FILL = 0.75;
/** a shower's murk: a flat grey, as bright as the day is, thickest in rain */
const MURK = 0.0055;
const TURN = new THREE.Quaternion();
/** the moon's light in the air, as atmosphere.ts sets it for the ground */
const MOON_AIR = new THREE.Vector3();
const TURNED = new THREE.Euler();

/** A planet's sea, air, clouds and sun. */
export function PlanetSky({ world, S }: { world: World; S: PlanetSurface }): ReactElement {
  const g = S.ground;
  const R = g.radius;
  const sea = useMemo(() => seaGeometry(g), [g]);
  useEffect(() => () => sea.dispose(), [sea]);
  const groundMat = useMemo(() => groundMaterial(g.relief), [g.relief]);
  const fresh = useMemo(() => freshWaterGeometry(g, cellsFor(R)), [g, R]);
  useEffect(() => () => fresh.dispose(), [fresh]);
  const freshMat = useMemo(() => freshWaterMaterial(), []);
  const clouds = useMemo(() => cloudMaterial(), []);
  const cloudGeo = useMemo(() => new THREE.SphereGeometry(1, 160, 80), []);
  const seaMat = useMemo(() => seaMaterial(), []);
  const sky = useMemo(() => atmosphereMaterial(), []);
  const airGeo = useMemo(() => new THREE.SphereGeometry(1, 128, 64), []);
  useEffect(
    () => () => {
      groundMat.dispose();
      freshMat.dispose();
      clouds.dispose();
      cloudGeo.dispose();
      seaMat.dispose();
      sky.dispose();
      airGeo.dispose();
    },
    [groundMat, freshMat, clouds, cloudGeo, seaMat, sky, airGeo],
  );
  // this planet's air, for every shader that takes it (set before the first frame is drawn)
  const air = useMemo(() => airOf(R, g), [R, g]);
  useLayoutEffect(() => {
    const { release } = setAir(R, g);
    MOON_AIR.copy(AIR.uAirMoonE.value);
    return release;
  }, [R, g]);
  // the share of the sun's light that reaches the ground with the sun overhead: the sunlight is measured
  // against it, so noon's is white
  const noon = useMemo(() => sunlightAt(air, [0, R, 0], [0, 1, 0]), [air, R]);
  const scene = useThree((st) => st.scene);
  const fog = useMemo(() => new THREE.FogExp2(0x000000, 0), []);
  useEffect(() => {
    scene.fog = fog;
    scene.background = new THREE.Color(0x020306);
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, fog]);
  const sun = useRef<THREE.DirectionalLight>(null);
  const moon = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.AmbientLight>(null);
  const seaMesh = useRef<THREE.Mesh>(null);
  const Ra = airRadius(R);
  // (leaving the planet: the next world's weather is its own, and its camera is in all of it)
  useEffect(
    () => () => {
      WEATHER_LOOK.near = 1;
      WEATHER_LOOK.lastT = -1;
      WATCHED.cell = null;
      LOOKED.at = null;
      LOOKED.orbit = 0;
    },
    [],
  );
  useFrame(({ camera }, dt) => {
    // the sun where the simulation has it (its night is the creatures' night)
    const s = S.sunAt(world.time);
    SUN.set(s[0], s[1], s[2]);
    // the season the ground is drawn in, and the clouds where the simulation's fronts are now
    GROUND_SEASON.yearPhase.value = yearPhase(world.time);
    GROUND_SEASON.tilt.value = S.tilt;
    // the sea where it stands now (the sea-level lever): its surface, and every shore the ground draws
    const seaNow = S.seaLevel();
    GROUND_SEASON.sea.value = seaNow;
    seaMesh.current?.scale.setScalar((R + seaNow) / R);
    AIR.uAirSea.value = R + seaNow;
    setFronts(clouds, S.fronts(world.time), SUN);
    sun.current?.position.copy(SUN).multiplyScalar(1000);
    // (the moon stands over the night side: it lights what the sun does not, and least at the terminator)
    moon.current?.position.copy(SUN).multiplyScalar(-1000);
    // the studio light (the valley's environment map), turned so its overhead lies up the planet's up where
    // the camera looks: a map lights by world direction, and unturned its sky would light the flanks of
    // every body away from the north pole. Dimmed with the day there, and drawn back from orbit, where the
    // sun alone should light the globe and leave its night side dark.
    const T = LOOK.T;
    // the weather over the place looked at, eased as the valley's is; the camera is in it only near the ground
    const now = S.seasonsNow?.(world);
    const looked = { x: T[0] * R, y: T[1] * R, z: T[2] * R };
    const cell = S.cellOf(looked);
    // (the sound is this place's, from any height)
    LOOKED.at = looked;
    LOOKED.orbit = LOOK.orbit;
    if (now) easeWeatherLook(skyAt(now, cell), world.time, dt);
    WEATHER_LOOK.near = nearGround(CAMERA.alt);
    WATCHED.cell = WEATHER_LOOK.near > 0.5 ? cell : null;
    const cloud = WEATHER_LOOK.cloud * WEATHER_LOOK.near, rain = WEATHER_LOOK.rain * WEATHER_LOOK.near;
    // (under cloud the sun and the moon are a dim glow, and the cloud carries the light: flat, from every side)
    if (sun.current) sun.current.intensity = SUNLIGHT * (1 - 0.6 * cloud);
    if (moon.current) moon.current.intensity = MOON * (1 - 0.5 * cloud);
    TURN.setFromUnitVectors(UP, AT.set(T[0], T[1], T[2])).invert();
    TURNED.setFromQuaternion(TURN, 'XYZ');
    // (three samples the map turned by the opposite of each angle: see its WebGLMaterials)
    scene.environmentRotation.set(-TURNED.x, -TURNED.y, -TURNED.z, 'XYZ');
    const dayT = THREE.MathUtils.smoothstep(AT.dot(SUN), -0.12, 0.25);
    scene.environmentIntensity = (0.18 + 0.62 * dayT) * (1 - 0.85 * LOOK.orbit) * (1 - 0.28 * cloud);
    // the air: the sun's way, how overcast it is where the camera is, how finely it is summed
    AIR.uAirSun.value.copy(SUN);
    AIR.uAirGrey.value = cloud;
    // (the moon lights the night's air for those down in it: from space its rim would be a day's)
    AIR.uAirMoonE.value.copy(MOON_AIR).multiplyScalar(1 - 0.85 * LOOK.orbit);
    AIR.uAirFine.value = getQuality().airFine ? 1 : 0;
    // near the ground the sunlight is what reaches the place looked at: reddened low, none in the planet's
    // shadow; from space, white (the one light lights the whole globe, and its edge of day is the air's)
    if (sun.current) {
      const lit = sunlightAt(air, [T[0] * R, T[1] * R, T[2] * R], [SUN.x, SUN.y, SUN.z]);
      const k = 1 - LOOK.orbit;
      sun.current.color.setRGB(1 - k + k * Math.min(1, lit[0] / noon[0]), 1 - k + k * Math.min(1, lit[1] / noon[1]), 1 - k + k * Math.min(1, lit[2] / noon[2]));
    }
    // a shower's murk in the air round the camera, the thicker the deeper in it the camera is: from orbit, none
    const c = camera.position, r = c.length();
    const inAir = 1 - THREE.MathUtils.smoothstep(r, R + (Ra - R) * 0.35, Ra);
    const day = THREE.MathUtils.smoothstep(c.dot(SUN) / r, -0.12, 0.25);
    fog.color.setRGB(0.05 + 0.4 * day, 0.06 + 0.43 * day, 0.08 + 0.46 * day);
    fog.density = MURK * inAir * (0.6 * cloud + 1.5 * rain);
    if (fill.current) fill.current.intensity = FILL + OVERCAST_FILL * cloud * day;
    setPrecipDaylight(day * (1 - 0.4 * cloud));
  });
  return (
    <>
      <StudioEnvironment />
      <directionalLight ref={sun} intensity={SUNLIGHT} />
      <directionalLight ref={moon} intensity={MOON} color="#8ea8ff" />
      <ambientLight ref={fill} intensity={FILL} color="#a9b8de" />
      <GroundChunks ground={g} material={groundMat} />
      <mesh geometry={fresh} material={freshMat} renderOrder={1} />
      <mesh geometry={cloudGeo} material={clouds} scale={R + g.relief * 1.15 + 4} renderOrder={1.5} frustumCulled={false} />
      <mesh ref={seaMesh} geometry={sea} material={seaMat} renderOrder={1} />
      <mesh geometry={airGeo} material={sky} scale={Ra} renderOrder={2} frustumCulled={false} />
      <Precipitation round order={3} />
      <Stars radius={R * 9} depth={R * 2} count={3000} factor={5} saturation={0} fade speed={0} />
    </>
  );
}
