/**
 * A planet's air drawn: the sky, and the light the air lays over everything seen through it.
 *
 * The sky is one shell round the planet, drawn from inside (its back faces), so the same shader is the blue
 * overhead seen from the ground and the thin bright rim seen from space. Each pixel follows its ray through
 * the air (viewer/airShader.ts): blue overhead, paler toward the horizon, a glow round the sun, red where
 * the sun's light came the long way, the sun's disc and the moon's. What lies behind (the stars, black
 * space) shows through as much as the air lets it: the stars go out by day.
 *
 * Everything under the air takes the same light at its vertices (`withAir`): the ground, the waters, the
 * plants, the living. The far ground fades into the sky's colour at its horizon, and from space the globe
 * wears a thin blue veil, thickening to its edge.
 */
import * as THREE from 'three';
import { AIR, AIR_PARS } from '../../viewer/airShader';
import { airOf, depthTable, TABLE_H, TABLE_W, type Air } from './scattering';

export { airRadius } from './scattering';

/**
 * the sunlight's strength in the air's sums: a thin air's sky is darker than Earth's, a deep blue overhead
 * and paler toward the horizon, and the haze it lays on the ground is faint near and blue far
 */
export const SUN_E = 20;
/**
 * the moonlight's, a share of the sun's, and its colour (the night's blue light: PlanetSky.tsx): enough for a
 * deep blue night sky over a dark ground, never enough to read as day
 */
export const MOON_E = 0.12;
const MOON_COLOUR = new THREE.Color('#8ea8ff');
/** the points a sky pixel's ray is summed at */
const SKY_STEPS = 16;
/** each air's table, made once (half floats, as the shaders read it), by its planet's size and climate */
const TABLES = new Map<string, Uint16Array>();

/**
 * Make the air the shaders take a planet's own: its depths, its gas and haze, its table.
 *
 * @param radius - The planet's radius.
 * @param climate - Its wetness and temperature (−1…1).
 * @param climate.wetness - How wet it is.
 * @param climate.temperature - How warm it is.
 * @returns The air, and a function that hands the shaders back their stand-in table when the planet goes.
 */
export function setAir(radius: number, climate: { wetness: number; temperature: number }): { air: Air; release: () => void } {
  const air = airOf(radius, climate);
  const key = `${radius}:${climate.wetness}:${climate.temperature}`;
  let half = TABLES.get(key);
  if (!half) {
    const table = depthTable(air);
    half = new Uint16Array(table.length);
    for (let i = 0; i < table.length; i++) half[i] = THREE.DataUtils.toHalfFloat(table[i]);
    TABLES.set(key, half);
  }
  const tex = new THREE.DataTexture(half, TABLE_W, TABLE_H, THREE.RGFormat, THREE.HalfFloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  const blank = AIR.uAirDepth.value;
  const depth = air.top - air.R;
  AIR.uAirDepth.value = tex;
  AIR.uAirR.value = air.R;
  AIR.uAirTop.value = air.top;
  AIR.uAirSea.value = air.R;
  AIR.uAirH.value.set(air.gasHeight, air.hazeHeight);
  AIR.uAirFade.value.set(Math.exp(-depth / air.gasHeight), Math.exp(-depth / air.hazeHeight));
  AIR.uAirGas.value.set(air.gas[0], air.gas[1], air.gas[2]);
  AIR.uAirHaze.value.set(air.haze, air.hazeExt);
  AIR.uAirG.value = air.g;
  AIR.uAirSunPath.value = air.sunPath;
  AIR.uAirSunE.value.setScalar(SUN_E);
  AIR.uAirMoonE.value.set(MOON_COLOUR.r, MOON_COLOUR.g, MOON_COLOUR.b).multiplyScalar(SUN_E * MOON_E);
  AIR.uAirOn.value = 1;
  return {
    air,
    release: () => {
      AIR.uAirOn.value = 0;
      AIR.uAirDepth.value = blank;
      tex.dispose();
    },
  };
}

/**
 * The sky: the air's shell, drawn from inside.
 *
 * @returns The material.
 */
export function atmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...AIR },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${AIR_PARS}
      varying vec3 vW;
      void main() {
        vec3 d = normalize(vW - cameraPosition);
        vec2 a = airCross(cameraPosition, d, uAirTop);
        float t1 = a.y;
        // (the sea's round stops the ray. The land and the sea hide this shell where they are, each wearing
        // its own air; a ray that ends here slipped between the sea's flat facets, and is given the sea's
        // own look, the sky it mirrors)
        vec2 g = airCross(cameraPosition, d, uAirSea);
        bool sea = g.x > 0.0 && g.x < t1;
        if (sea) t1 = g.x;
        vec3 light;
        vec3 seen = airBetween(cameraPosition, cameraPosition + d * max(t1, 0.0), ${SKY_STEPS}, light);
        // (what lies behind shows through as much as the air lets it: the stars go out by day)
        float through = dot(seen, vec3(0.3333));
        if (sea) {
          float f;
          vec3 sky = airMirror(cameraPosition + d * t1, d, f);
          light += seen * f * sky;
          through *= 1.0 - f;
        } else {
          // the sun's disc, and the moon's opposite it, through the air
          float c = dot(d, uAirSun);
          float disc = smoothstep(0.99955, 0.99975, c), moon = smoothstep(0.99965, 0.9998, -c);
          // (the discs' own light crosses the air as the sunlight does: red as they set)
          vec3 low = pow(seen, vec3(uAirSunPath));
          light += low * (uAirSunE * disc * 40.0 + uAirMoonE * moon * 30.0 * (1.0 - uAirGrey));
        }
        gl_FragColor = vec4(light, through);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.SrcAlphaFactor,
  });
}
