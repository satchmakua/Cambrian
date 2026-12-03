/**
 * A planet's air in the shaders: what the air between the camera and a point sends toward the camera, and
 * how much of the point's own light gets through it. The sky (the planet's air shell) works it out at each
 * pixel; the ground, the waters, the plants and the living at each vertex, from the same uniforms, so the far
 * ground fades into the sky at its horizon. The sums are world/planet/scattering.ts's, which also makes the
 * table of the air's depth they read.
 *
 * Light comes from the sun, and from the moon opposite it: a little, and blue, so the night side's air is
 * dark but not black. Under an overcast sky (near the ground, in the weather) the air's light goes to a flat
 * grey as bright.
 *
 * Every uniform is one object shared by every material that takes the air (`withAir`, `airInto`), set each
 * frame by the planet's sky. Off a planet `uAirOn` is 0 and nothing changes.
 */
import * as THREE from 'three';

/** a stand-in for the air's table until a planet's own is made (a texture must always be bound) */
const BLANK = new THREE.DataTexture(new Uint16Array(2), 1, 1, THREE.RGFormat, THREE.HalfFloatType);
BLANK.needsUpdate = true;

/** The air's uniforms, one object each, shared by every material that takes the air. */
export const AIR = {
  /** 1 on a planet, 0 anywhere else */
  uAirOn: { value: 0 },
  /** the sun's way (a unit vector) */
  uAirSun: { value: new THREE.Vector3(1, 0, 0) },
  /** the ground's radius and the air's top's */
  uAirR: { value: 300 },
  uAirTop: { value: 369 },
  /** the sea's radius now (the sea lever moves it a little off the ground's) */
  uAirSea: { value: 300 },
  /** the gas's and the haze's scale heights */
  uAirH: { value: new THREE.Vector2(20, 7) },
  /** how dense each would still be at the top, uncut (each falls to nothing there) */
  uAirFade: { value: new THREE.Vector2(0, 0) },
  /** the gas's scattering per bu at sea level (red, green, blue) */
  uAirGas: { value: new THREE.Vector3() },
  /** the haze's scattering per bu at sea level, and its extinction */
  uAirHaze: { value: new THREE.Vector2() },
  /** the haze's forward throw */
  uAirG: { value: 0.76 },
  /** how many times over the sunlight's own way through the air is counted (scattering.ts SUN_PATH) */
  uAirSunPath: { value: 1 },
  /** the sunlight's strength and the moonlight's (red, green, blue) */
  uAirSunE: { value: new THREE.Vector3() },
  uAirMoonE: { value: new THREE.Vector3() },
  /** the air's depth to the top, by height (across) and way up (down the table): gas in red, haze in green */
  uAirDepth: { value: BLANK as THREE.Texture },
  /** how overcast it is where the camera is (0…1) */
  uAirGrey: { value: 0 },
  /** 1: every ray summed at its full count of points; 0: at half */
  uAirFine: { value: 1 },
};

/** The uniforms and the sums, for a vertex or a fragment shader. */
export const AIR_PARS = /* glsl */ `
uniform float uAirOn;
uniform vec3 uAirSun;
uniform float uAirR;
uniform float uAirTop;
uniform float uAirSea;
uniform vec2 uAirH;
uniform vec2 uAirFade;
uniform vec3 uAirGas;
uniform vec2 uAirHaze;
uniform float uAirG;
uniform float uAirSunPath;
uniform vec3 uAirSunE;
uniform vec3 uAirMoonE;
uniform sampler2D uAirDepth;
uniform float uAirGrey;
uniform float uAirFine;
// where a ray crosses a sphere about the planet's middle: near and far (no crossing: far < near)
vec2 airCross(vec3 o, vec3 d, float r) {
  float b = dot(o, d);
  float h = b * b - (dot(o, o) - r * r);
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
// the gas's and the haze's density at a height, gone at the top
vec2 airDensity(float h) {
  return max(exp(-max(h, 0.0) / uAirH) - uAirFade, 0.0) / (1.0 - uAirFade);
}
// the air's depth from a point to the top along a way (the table)
vec2 airUp(vec3 x, vec3 d) {
  float r = length(x);
  float u = clamp((r - uAirR) / (uAirTop - uAirR), 0.0, 1.0);
  return texture(uAirDepth, vec2(u, dot(x, d) / r * 0.5 + 0.5)).rg;
}
vec3 airThrough(vec2 od) {
  return exp(-(uAirGas * od.x + uAirHaze.y * od.y));
}
float airPhaseGas(float c) {
  return 0.0596831 * (1.0 + c * c);
}
float airPhaseHaze(float c) {
  float g2 = uAirG * uAirG;
  return 0.0795775 * (1.0 - g2) / pow(1.0 + g2 - 2.0 * uAirG * c, 1.5);
}
// what the air between a and b sends toward a (light), and the share of b's light that reaches a (returned),
// summed at 'steps' points (half as many when the air is drawn plain)
vec3 airBetween(vec3 a, vec3 b, int steps, out vec3 light) {
  light = vec3(0.0);
  vec3 d = b - a;
  float L = length(d);
  if (L < 1e-4) return vec3(1.0);
  d /= L;
  vec2 s = airCross(a, d, uAirTop);
  float t0 = max(s.x, 0.0), t1 = min(s.y, L);
  if (t1 <= t0) return vec3(1.0);
  int n = uAirFine > 0.5 ? steps : max(1, steps / 2);
  float ds = (t1 - t0) / float(n);
  vec2 od = vec2(0.0);
  vec3 sunG = vec3(0.0), sunH = vec3(0.0), moonG = vec3(0.0), moonH = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= n) break;
    vec3 x = a + d * (t0 + (float(i) + 0.5) * ds);
    vec2 rho = airDensity(length(x) - uAirR) * ds;
    vec3 seen = airThrough(od + 0.5 * rho);
    vec3 sun = seen * airThrough(uAirSunPath * airUp(x, uAirSun));
    vec3 moon = seen * airThrough(uAirSunPath * airUp(x, -uAirSun));
    sunG += sun * rho.x;
    sunH += sun * rho.y;
    moonG += moon * rho.x;
    moonH += moon * rho.y;
    od += rho;
  }
  float c = dot(d, uAirSun);
  light = uAirSunE * (uAirGas * sunG * airPhaseGas(c) + uAirHaze.x * sunH * airPhaseHaze(c))
        + uAirMoonE * (uAirGas * moonG * airPhaseGas(c) + uAirHaze.x * moonH * airPhaseHaze(-c));
  // under an overcast sky: a flat grey, as bright
  float grey = dot(light, vec3(0.3, 0.55, 0.15));
  light = mix(light, grey * vec3(0.93, 0.96, 1.0), uAirGrey * 0.85);
  return airThrough(od);
}
// the sky that water at p mirrors to an eye looking along v (a unit vector, from the eye), and in f how much
// of it the water gives back (Fresnel's law: more the more glancing the look). The water's up is the planet's.
vec3 airMirror(vec3 p, vec3 v, out float f) {
  vec3 n = normalize(p);
  // (the reflected ray, kept rising off the water, out to the air's top)
  vec3 r = reflect(v, n);
  r = normalize(r + n * max(0.0, 0.01 - dot(r, n)));
  vec2 a = airCross(p, r, uAirTop);
  vec3 sky;
  airBetween(p, p + r * max(a.y, 0.0), 4, sky);
  f = 0.02 + 0.98 * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 5.0);
  return sky;
}
// whether the planet hides p from a: the sightline dips under the sea's round (a little below it), so the
// planet's own curve stands between them
bool airHidden(vec3 a, vec3 p) {
  vec3 d = p - a;
  float t = clamp(-dot(a, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
  vec3 q = a + d * t;
  float r = uAirSea - 2.0;
  return dot(q, q) < r * r;
}
`;

/**
 * Give a lit material's shader the air, reckoned at each vertex over `steps` points: the uniforms, the sums,
 * and the light laid on before the tone mapping (three's lit materials, and any patched from them in
 * `onBeforeCompile`).
 *
 * An instance of an instanced mesh (a tree, a bush) that the planet hides, past its horizon, is not drawn at
 * all and its air not summed: every plant on the globe is in one mesh, and most are round the curve.
 *
 * @param shader - The shader, as `onBeforeCompile` hands it.
 * @param steps - The points each vertex's ray is summed at.
 */
export function airInto(shader: THREE.WebGLProgramParametersWithUniforms, steps: number): void {
  Object.assign(shader.uniforms, AIR);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${AIR_PARS}\nvarying vec3 vAirT;\nvarying vec3 vAirIn;`)
    .replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>
  vAirT = vec3(1.0);
  vAirIn = vec3(0.0);
  if (uAirOn > 0.5) {
#ifdef USE_INSTANCING
    // (past the horizon: thrown out past the far plane, its triangles never drawn)
    if (airHidden(cameraPosition, (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz)) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    else
#endif
    vAirT = airBetween(cameraPosition, cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz, ${steps}, vAirIn);
  }`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAirT;\nvarying vec3 vAirIn;')
    .replace('#include <tonemapping_fragment>', '  gl_FragColor.rgb = gl_FragColor.rgb * vAirT + vAirIn;\n#include <tonemapping_fragment>');
}

/**
 * Give a lit material the air (see `airInto`), after whatever it already does in `onBeforeCompile`.
 *
 * @param m - The material.
 * @param steps - The points each vertex's ray is summed at.
 * @returns The same material.
 */
export function withAir<M extends THREE.Material>(m: M, steps: number): M {
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    airInto(shader, steps);
  };
  // (three keys a program on this: without the air's mark a plain material's program could be reused)
  m.customProgramCacheKey = () => `${key}|air${steps}`;
  return m;
}
