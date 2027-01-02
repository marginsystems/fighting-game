import { sortOf } from './sort.ts'
import type { Bake } from './bake.ts'
import type { StageLight } from './light.ts'
import type { createSky } from './sky.ts'
import type { Textures } from './options.ts'
import type { Vec3 } from '../math.ts'
import type { ShaderMaterial } from 'three'
import * as THREE from 'three'
import { U, AIR, LIT, FLOOD } from './shade.ts'
import { SKY } from './sky.ts'
import PLACE from './layout.json' with { type: 'json' }
import { trackCode } from './track.ts'
import { opened, split } from './light.ts'
import { loadPicture } from './pictures.ts'
import { FAR_VERT, farFragment } from './steel-far.ts'
import { slip } from '../view/slip.ts'
import D from './furnace.json' with { type: 'json' }
export { D as FURNACE }

interface Surface {
  tile: number
  wear: number
  bare: Vec3
  tint: Vec3
  rough: [number, number]
  metal: number
  bump: number
  sat: number
  pic?: string
  cut?: boolean
  flakes?: boolean
  plain?: boolean
}
interface SteelOptions {
  bake: Bake | null
  env: THREE.Texture
  sky: ReturnType<typeof createSky>['uniforms']
  light: StageLight
  quality?: string
  round?: THREE.Texture | null
}
const LOOK: Record<string, Surface> = {
  steel: {
    tile: 1.2,
    wear: 0.6,
    bare: [0.36, 0.36, 0.36],
    tint: [0.6, 0.61, 0.625],
    rough: [0.26, 0.8],
    metal: 0.85,
    bump: 1,
    sat: 0.4,
  },
  plate: {
    tile: 1.35,
    wear: 0.5,
    bare: [0.34, 0.34, 0.34],
    tint: [0.36, 0.355, 0.35],
    rough: [0.42, 0.95],
    metal: 0.6,
    bump: 1.2,
    sat: 0.5,
    pic: 'steel',
  },
  scale: {
    tile: 1.35,
    wear: 0.25,
    bare: [0.2, 0.19, 0.18],
    tint: [0.15, 0.142, 0.134],
    rough: [0.6, 1],
    metal: 0.35,
    bump: 1.4,
    sat: 0.5,
    pic: 'steel',
  },
  rust: {
    tile: 1.6,
    wear: 0.3,
    bare: [0.3, 0.24, 0.2],
    tint: [0.7, 0.64, 0.6],
    rough: [0.5, 1],
    metal: 0.35,
    bump: 1,
    sat: 0.72,
  },
  paint: {
    tile: 1.8,
    wear: 0.75,
    bare: [0.29, 0.28, 0.27],
    tint: [0.86, 0.87, 0.89],
    rough: [0.38, 0.95],
    metal: 0.5,
    bump: 1.1,
    sat: 0.42,
    flakes: true,
  },
  yellow: {
    tile: 1.8,
    wear: 0.85,
    bare: [0.3, 0.29, 0.28],
    tint: [0.95, 0.87, 0.7],
    rough: [0.36, 0.95],
    metal: 0.3,
    bump: 1,
    sat: 0.62,
  },
  green: {
    tile: 2.0,
    wear: 0.85,
    bare: [0.3, 0.3, 0.29],
    tint: [0.76, 0.82, 0.79],
    rough: [0.3, 0.9],
    metal: 0.5,
    bump: 1,
    sat: 1,
  },
  brick: {
    tile: 2.2,
    wear: 0,
    bare: [0.2, 0.16, 0.14],
    tint: [0.95, 0.92, 0.9],
    rough: [0.75, 1],
    metal: 0,
    bump: 1.3,
    sat: 0.6,
  },
  concrete: {
    tile: 3.0,
    wear: 0.2,
    bare: [0.24, 0.24, 0.23],
    tint: [0.92, 0.92, 0.92],
    rough: [0.4, 1],
    metal: 0,
    bump: 1.2,
    sat: 0.45,
  },
  sheet: {
    tile: 2.4,
    wear: 0.3,
    bare: [0.28, 0.27, 0.26],
    tint: [0.95, 0.96, 0.98],
    rough: [0.42, 1],
    metal: 0.5,
    bump: 1,
    sat: 0.35,
  },
  tread: {
    tile: 1.0,
    wear: 0.4,
    bare: [0.4, 0.4, 0.4],
    tint: [0.56, 0.56, 0.565],
    rough: [0.08, 1],
    metal: 0.55,
    bump: 1.1,
    sat: 0.3,
    pic: 'floor',
  },
  mesh: {
    tile: 0.6,
    wear: 0,
    bare: [0.3, 0.3, 0.3],
    tint: [0.95, 0.95, 0.95],
    rough: [0.45, 1],
    metal: 0.6,
    bump: 1,
    sat: 0.4,
    cut: true,
  },
  props: {
    tile: 1.0,
    wear: 0,
    bare: [0.3, 0.3, 0.3],
    tint: [0.98, 0.97, 0.96],
    rough: [0.25, 1],
    metal: 0.8,
    bump: 1,
    sat: 0.8,
  },
  signs: {
    tile: 1.0,
    wear: 0,
    bare: [0.3, 0.3, 0.3],
    tint: [0.3, 0.29, 0.27],
    rough: [0.45, 0.8],
    metal: 0.1,
    bump: 0,
    sat: 1,
    plain: true,
  },
  black: {
    tile: 1.0,
    wear: 0,
    bare: [0.1, 0.1, 0.1],
    tint: [0.026, 0.026, 0.027],
    rough: [0.45, 0.75],
    metal: 0,
    bump: 0,
    sat: 1,
    plain: true,
  },
}

const VERT = `
#ifdef LIGHT
${AIR} varying vec4 vAir;
#endif
attribute vec4 _edge, color; varying vec3 vP, vN; centroid varying vec3 vWay; varying vec2 vUv; varying vec4 vE; centroid varying vec4 vC;
#if defined(MAPPED)
attribute vec2 uv1; varying vec2 vL;
#elif defined(DOTS)
attribute vec4 cool, hot; centroid varying vec3 vCool, vHot;
#else
attribute float ao; centroid varying float vA; varying vec3 vR, vRn; uniform mat4 uRest;
#endif
void main() {
  vec4 w = modelMatrix * vec4(position, 1.); if (cameraPosition.y < 0.) w.y = max(w.y, .001);
  vP = w.xyz; vN = vWay = normalize(mat3(modelMatrix) * normal); vUv = uv; vE = _edge * 10.9223; vC = color;
#if defined(MAPPED)
  vL = vec2(uv1.x, 1. - uv1.y);
#elif defined(DOTS)
  vCool = cool.rgb * cool.rgb * sqrt(cool.rgb); vHot = hot.rgb * hot.rgb * sqrt(hot.rgb);
#else
  vA = ao; vR = (uRest * vec4(position, 1.)).xyz; vRn = mat3(uRest) * normal;
#endif
#ifdef LIGHT
  float thin = haze(vP); vAir = vec4(airLight(vP, thin), thin);
#endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const ROUND = `
uniform samplerCube uRound;
vec3 roundabout(vec3 q, float rough) { return textureLod(uRound, q, rough < .21 ? 2. + log2(max(rough, .05) / .21) : 2. + (rough - .21) * 2.53).rgb; }
`

export const REFLECT = `
uniform float uEnv;
#include <common>
#ifdef ROUND
${ROUND}
#else
uniform sampler2D envMap;
#define ENVMAP_TYPE_CUBE_UV
#include <cube_uv_reflection_fragment>
#define roundabout(q, rough) textureCubeUV(envMap, q, rough).rgb
#endif
vec3 around(vec3 p, vec3 r, float rough) {
  vec3 a = (vec3(15., 11., 15.) - p) / r, b = (vec3(-15., -.45, -18.5) - p) / r, m = max(a, b); float t = min(m.x, min(m.y, m.z)); vec3 q = p + r * t - vec3(0., 1.25, 0.);
  return roundabout(q, rough) * uEnv;
}
vec3 fres(vec3 f0, float rough, float nv) { vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 k = vec2(-1.04, 1.04) * a + r.zw; return max(f0 * k.x + k.y, 0.); }
`

const FRAG = `
${AIR}${LIT}${REFLECT}
varying vec3 vP, vN; centroid varying vec3 vWay; varying vec2 vUv; varying vec4 vE; centroid varying vec4 vC;
#ifdef LIGHT
varying vec4 vAir;
#define AIRED(c) mood((c) * vAir.a + vAir.rgb)
#else
#define AIRED(c) air(c, vP)
#endif
uniform sampler2D tWords; uniform int uSort;
uniform vec3 uFireAt, uFireCol; uniform vec4 uFireOut; uniform sampler2D tC, tN, tM, tDirt; uniform float uTile, uBump, uMetal; uniform vec4 uWear; uniform vec3 uTint; uniform vec2 uRough; uniform float uGrey;
#ifdef LEVEL
uniform sampler2D mirrorMap; uniform vec2 uMain, uSlip; uniform float uMirror;
${trackCode(PLACE.rails)}
#endif
#if defined(MAPPED)
uniform sampler2D tCool, tHot; uniform vec2 uRange; varying vec2 vL;
#elif defined(DOTS)
uniform vec2 uRange; centroid varying vec3 vCool, vHot;
#else
${FLOOD} centroid varying float vA; varying vec3 vR, vRn; uniform vec3 uCube[12], uLeft[12], uSeen[4], uBlockAt, uBlockCol;
vec3 cube(vec3 n) { vec3 s = n * n; int x = n.x < 0. ? 1 : 0, y = n.y < 0. ? 3 : 2, z = n.z < 0. ? 5 : 4; return nightCool(uCube[x] * s.x + uCube[y] * s.y + uCube[z] * s.z) + nightHot(uCube[x + 6] * s.x + uCube[y + 6] * s.y + uCube[z + 6] * s.z); }
vec3 here(vec3 n, vec3 h, vec3 c) { vec3 s = n * n; int x = n.x < 0. ? 1 : 0, y = n.y < 0. ? 3 : 2, z = n.z < 0. ? 5 : 4; return nightCool(uLeft[x] * s.x + uLeft[y] * s.y + uLeft[z] * s.z + c) + nightHot(uLeft[x + 6] * s.x + uLeft[y + 6] * s.y + uLeft[z + 6] * s.z + h); }
#endif
vec3 bump(vec3 n, vec2 uv, vec3 t) {
  vec3 px = dFdx(vP), py = dFdy(vP); vec2 a = dFdx(uv), b = dFdy(uv); vec3 q = cross(py, n), r = cross(n, px), T = q * a.x + r * b.x, B = q * a.y + r * b.y; float d = max(dot(T, T), dot(B, B)); return d < 1e-20 ? n : normalize((T * t.x + B * t.y) * inversesqrt(d) + n * max(t.z, .001));
}
void main() {
  vec3 n0 = normalize(vWay), v = normalize(cameraPosition - vP), alb, m = vec3(1., .6, 0.); vec2 uv = vUv / uTile; vec4 tone = clamp(vC, 0., 1.);
#ifdef PLATES
  #ifdef LEVEL
  bool level = abs(vP.y) < .03 && n0.y > .9; if (level) uv = vP.xz + vec2(1.25, 4.6);
  #endif
  vec2 ux = dFdx(uv) * vec2(.2, .4), uy = dFdy(uv) * vec2(.2, .4), plate = vec2(.75, .5) + .5 * fract(uv * vec2(.4, .8));
  #define PICTURE(t) textureGrad(t, plate, ux, uy)
#else
  #define PICTURE(t) texture2D(t, uv)
#endif
  vec3 pic = vec3(0.), n = n0; float pale = 0., cover = 1.;
  if (uSort == 1) alb = uTint;
  else {
  #ifdef CUT
  m = texture2D(tM, uv).rgb; vec2 px = fwidth(uv) * 512.; cover = mix(clamp((m.r - .4) / max(fwidth(m.r), .001) + .5, 0., 1.), m.r, smoothstep(.5, 1.5, max(px.x, px.y))); if (cover < .02) discard;
  #else
  m = PICTURE(tM).rgb;
  #endif
  pic = PICTURE(tC).rgb; pale = dot(pic, vec3(.2126, .7152, .0722)); alb = mix(vec3(pale), pic, uGrey) * uTint;
  #ifndef LIGHT
  vec3 t = PICTURE(tN).xyz * 2. - 1.; t.xy *= vec2(uBump, -uBump); n = bump(n0, uv, t);
  #endif
  }
  
#ifdef MOVING
  vec3 an = abs(normalize(vRn)), at = vR;
#else
  vec3 an = abs(n0), at = vP;
#endif
  vec2 q = an.y > .6 ? at.xz : an.x > an.z ? at.zy : at.xy; vec4 d = texture2D(tDirt, q * .21), d2 = texture2D(tDirt, q * 1.13 + .37);
  if (uSort == 2) {
  alb = mix(mix(vec3(pale), pic, .88) * 1.2, alb * mix(.82, .48, smoothstep(.25, .75, d.r * .7 + d2.b * .3)), smoothstep(.045, .125, pale));
  }
  float cloud = d.r * .65 + d2.r * .35, rough = clamp(mix(uRough.x, uRough.y, m.g), .05, 1.), metal = m.b * uMetal;
  alb *= (.70 + .60 * cloud) * (.80 + .40 * tone.g); float grime = smoothstep(.70 - tone.r * .9, 1.45 - tone.r * .9, cloud + .35 * d.g * (1. - an.y) + .25); alb = mix(alb, vec3(.046, .043, .040), grime * .66); rough = mix(rough, .92, grime * .7); metal *= 1. - grime * .8;
#ifdef LIGHT
  if (uSort == 3) alb *= 1. - .06 * (1. - smoothstep(.25, .60, an.y));
#else
  if (uSort == 3)
  { float up = 1. - smoothstep(.25, .60, an.y), sway = (texture2D(tDirt, q * vec2(.37, .9)).r - .5), run = 0.; for (int i = 0; i < 2; i++) { vec2 size = i == 0 ? vec2(.150, 1.70) : vec2(.062, .74), c = q / size + vec2(sway * .5, 0.); c.y += fract(sin(floor(c.x) * 12.9898 + float(i) * 4.1) * 437.585) * 9.; vec3 h = fract(vec3(floor(c), float(i) + 1.).xyx * vec3(.1031, .1030, .0973)); h += dot(h, h.yxz + 33.33); h = fract((h.xxy + h.yxx) * h.zyx);
  vec2 f = fract(c); float long_ = mix(.22, .95, h.y * h.y), t = (mix(long_, 1., h.x) - f.y) / long_, wide = mix(.20, .05, t) * (.6 + .8 * h.z), soft = max(fwidth(q.x) / size.x, .05); run = max(run, step(0., t) * step(t, 1.) * step(h.z, .62) * smoothstep(0., .04, t) * (1. - t) * smoothstep(wide + soft, max(wide - soft, 0.), abs(f.x - .5 + (h.x - .5) * .4)) * min(1., (wide * 2.) / soft)); }
  float rust = clamp(run * (1.1 + .9 * (cloud - .5)), 0., 1.) * .8 * up, old = smoothstep(.36, .62, texture2D(tDirt, q * vec2(.9, .22) + .13).r * .6 + d2.r * .4) * up;
  alb *= mix(.80, 1.10, old); alb = mix(alb, vec3(.100, .052, .030) * (.6 + .7 * d2.b), rust); rough = mix(rough, .88, rust); metal *= 1. - rust; }
#endif
#if !defined(LIGHT) || !defined(MOVING)
  if (uSort == 4)
  { const vec2 SIZE = vec2(2.6, .92); float wall = max(step(15. - abs(vP.x), .2) * step(.7, an.x), step(min(15. - vP.z, vP.z + 18.5), .2) * step(.7, an.z)); vec2 s = q / SIZE, px = fwidth(q); s.x += .5 * mod(floor(s.y), 2.); vec2 w = fract(s); vec3 h = fract(floor(s.xyx) * vec3(.1031, .1030, .0973)); h += dot(h, h.yxz + 33.33); h = fract((h.xxy + h.yxx) * h.zyx);
  float down = (1. - w.y) * SIZE.y, side = min(w.x, 1. - w.x) * SIZE.x, run = texture2D(tDirt, vec2(q.x * 1.9 + h.x, q.y * .05 + h.y)).r * .55 + texture2D(tDirt, vec2(q.x * 5.3 + h.y, q.y * .13)).r * .45; run = smoothstep(.46, .62, run + .08 * h.z) * (.25 + .75 * exp(-down * 2.6)) * .9 * wall;
  alb *= mix(1., mix(.45, 1.05, .5 * (h.x + h.y)), wall); alb = mix(alb, mix(vec3(.045, .031, .025), vec3(.092, .056, .036), smoothstep(.25, .75, cloud * .7 + d2.b * .4)), smoothstep(.72, .82, h.z) * smoothstep(.22, .50, cloud + .25 * d2.g) * .9 * wall);
  bool end = an.z > .7; vec2 on = end ? vec2(1. - vP.x * .1, (5.24 - vP.y) / 1.25) : vec2(sign(vP.x) * (vP.z + 3.4) * .1 + .5, (4.52 - vP.y) / 1.25), in_ = step(abs(on - .5), vec2(.5)); float ink = texture2D(tWords, vec2(on.x, (clamp(on.y, 0., 1.) + (end ? 2. : step(0., vP.x))) / 3.)).r, soft = clamp(fwidth(ink) * .7, .04, .5), old = smoothstep(.62, .40, cloud * .75 + .35 * d2.r - .12 * h.x);
  ink = smoothstep(.5 - soft, .5 + soft, ink) * wall * (end ? step(0., vP.z) : step(.7, an.x)) * in_.x * in_.y * mix(.25, .95, old); alb = mix(alb, vec3(.40, .385, .35) * (.6 + .5 * d2.r), ink); rough = mix(rough, .75, ink); metal *= 1. - ink;
  alb = mix(alb, vec3(.085, .043, .024) * (.7 + .6 * d2.b), run); rough = mix(rough, .9, run); metal *= 1. - run;
  alb *= 1. - .55 * wall * smoothstep(3.4, .4, abs(vP.x - .4)) * smoothstep(4.4, 6.6, vP.y) * step(vP.z, -17.) * smoothstep(.2, .7, cloud + .25);
  alb *= 1. - .65 * wall * max(max(smoothstep(.030 + px.y, 0., down), smoothstep(px.y * 1.5, 0., SIZE.y - down)) * min(1., .030 / max(px.y, .001)), smoothstep(.012 + px.x, 0., side) * min(1., .012 / max(px.x, .001))); }
#endif
  float edge = min(vE.z - abs(vE.x), vE.w - abs(vE.y)), knock = smoothstep(.42, .72, d.r * .55 + d2.r * .45), wear = uWear.a * smoothstep(.013, .001, edge + (d2.r - .30) * .022) * (.12 + .88 * knock) * (1. - grime * .6) + uWear.a * .30 * smoothstep(.35, .9, d2.b) * smoothstep(.40, .75, d.r);
  alb = mix(alb, uWear.rgb * (.62 + .5 * d2.b), clamp(wear, 0., 1.)); rough = mix(rough, .36, wear * .8); metal = mix(metal, .9, wear * step(.3, uWear.r));
  float fat = tone.a, bare = 0.;
  if (uSort == 1) rough = mix(rough, .45, fat);
  else {
  float mark = tone.r + .34 * (cloud - .5); fat = tone.a * smoothstep(.30, .62, mark); bare = tone.a * (1. - smoothstep(.12, .42, mark + .22 * (d2.b - .5))) * (1. - .55 * smoothstep(.5, .8, d2.r)); n = normalize(mix(n, n0, .5 * fat));
  alb = mix(alb, uWear.rgb * (.25 + .25 * d2.b) + alb * .8, bare * .9); rough = mix(rough, .22 + .22 * d.g + .10 * m.g, bare * .9); metal = mix(metal, 1., bare); alb = mix(alb, vec3(.014, .013, .012), min(1.1 * fat, 1.)); rough = mix(rough, .28 + .40 * d2.r, fat); metal *= 1. - fat;
  }
#ifdef LEVEL
  float seep = smoothstep(.40, .62, texture2D(tDirt, q * .33 + .21).r * .7 + d2.r * .3); if (level) { alb *= 1. - .25 * seep; rough = mix(rough * .85, .24, seep * .7); }
#endif
  if (uSort == 5) {
  float low = texture2D(tDirt, q * .083 + .43).r * .5 + texture2D(tDirt, q * .31 + .17).r * .32 + d2.r * .18, water = smoothstep(4.6, 6., vP.z) * step(.9, n0.y) * smoothstep(.50, .58, low), damp = smoothstep(.15, .8, water); alb *= 1. - .55 * damp; rough = mix(rough, .09 + .10 * d2.r, water); n = normalize(mix(n, n0 + vec3(d2.r - .5, 0., d2.b - .5) * .05, water * .95));
  }
  float scale = smoothstep(.06, .40, tone.b); alb *= 1. - .82 * scale; rough = mix(rough, .85, scale * .7);
  vec3 tx = dFdx(vN), ty = dFdy(vN); float twist = min((dot(tx, tx) + dot(ty, ty)) * .35, .5); rough = sqrt(sqrt(min(rough * rough * rough * rough + twist, 1.)));
  float shut = 1. - .75 * fat, a = max(rough * rough, .015), nv = clamp(dot(n, v), .02, 1.);
  vec3 f0 = mix(vec3(.04), alb, metal), col;
#if defined(MAPPED) || defined(DOTS)
  #ifdef MAPPED
  vec2 lie = vL;
    #ifdef LEVEL
  vec2 pt = vP.xz, px = dFdx(pt), py = dFdy(pt), lx = dFdx(vL), ly = dFdy(vL); vec3 rail = track(pt) * float(level && abs(vP.x) < 2.); float across = px.x * py.y - px.y * py.x; if (level && abs(vP.x) < 2. && abs(across) > 1e-12) lie += (lx * py.y - ly * px.y) / across * (aside(pt.x) - pt.x);
  vec3 c = textureGrad(tCool, lie, lx, ly).rgb, h = textureGrad(tHot, lie, lx, ly).rgb;
    #else
  vec3 c = texture2D(tCool, lie).rgb, h = texture2D(tHot, lie).rgb;
    #endif
  c = c * c * sqrt(c) * uRange.x; h = h * h * sqrt(h) * uRange.y;
  #else
  vec3 c = clamp(vCool, 0., 1.) * uRange.x, h = clamp(vHot, 0., 1.) * uRange.y;
  #endif
  vec3 lp = normalize(uPourAt - vP); float rh = clamp((max(dot(n, lp), 0.) + .22) / (max(dot(n0, lp), 0.) + .22), .25, 2.6), rc = clamp((max(dot(n, uSkyDir), 0.) + .35) / (max(dot(n0, uSkyDir), 0.) + .35), .35, 1.9);
  h.r = mix(h.r, max(h.r, 2.66 * h.g - 2.09 * h.b), smoothstep(.78, .95, h.r / uRange.y));
  c = nightCool(c); h = nightHot(h); vec3 arrive = (c * rc + h * rh) * m.r, dif = vec3(0.), spe = vec3(0.); float lum = dot(c + h, vec3(.33));
  vec3 e = vec3(0.), s = vec3(0.); lamp(uPourAt, uPourCol * uHot, .3, vP, n, v, a, e, s); float seen = clamp(dot(h, vec3(1.)) * 3.14159 / max(dot(e, vec3(1.)), 1e-3), 0., 1.); spe += s * seen; e = s = vec3(0.); lamp(uDoorAt, uDoorCol * uHot * uDoor, .5, vP, n, v, a, e, s); spe += s * seen * .7;
  dif = flashes(vP, n, v, a, spe); vec3 fires = vec3(0.); if (vP.z > 4.) { vec3 e3 = vec3(0.); pits(vP, n, v, reflect(-v, n), rough, .35, e3, fires); dif += min(e3, vec3(9.)) * m.r; }
  if (uFireCol.r > .01) { vec3 w = vP - uFireAt; float out_ = dot(w.xz, uFireOut.xy), side = dot(w.xz, vec2(uFireOut.y, -uFireOut.x)); vec2 hole = vec2(side, w.y) * min(uFireOut.z / max(out_, .01), 1.); float free = out_ < uFireOut.z ? 1. : smoothstep(1.35, 1.0, abs(hole.x)) * smoothstep(1.55, 1.2, hole.y) * smoothstep(-.80, -.62, hole.y); vec3 e2 = vec3(0.), s2 = vec3(0.); lamp(uFireAt, uFireCol * uHot, .5, vP, n, v, max(a, .1), e2, s2); dif += e2 * free * m.r; spe += min(s2, vec3(3.)) * free; }
  vec3 r = reflect(-v, n), mirror = (around(vP, r, rough) * mix(uCool, uHot, .5) * clamp(lum * 9., .05, 1.6) + fires) * m.r;
#ifdef LEVEL
  float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5, blur = rough * rough + rough * .25; vec2 pane = gl_FragCoord.xy / uMain + uSlip; alb = mix(alb, vec3(.040, .037, .033) * (.5 + cloud), rail.y); f0 = mix(vec3(.045), alb * 1.5 + .05, metal);
  if (level) { mirror = streaks(mirrorMap, vec2(pane.x, 1. - pane.y) + vec2(n.x, -n.z) * .035 + (d2.rg - .5) * .006, blur * .105, clamp(log2(1. + blur * uMirror * .055) - 1.2, 0., 5.), j) * m.r * (1. - .8 * rail.y); spe *= .16; }
#endif
  col = alb * (1. - metal * .6) * (arrive + dif / 3.14159) + (f0 + (1. - f0) * pow(1. - nv, 5.) * (1. - rough) * .5) * spe + fres(f0, rough, nv) * mirror * shut + alb * metal * arrive * .35;
#ifdef LEVEL
  if (rail.x + rail.z > .002) col = mix(col, rails(mirrorMap, pt, px, py, pane, c + h, v, rail, j), rail.x + rail.z);
#endif
#else
  float own = clamp(vA, 0., 1.), shade = own * m.r; vec3 eh = vec3(0.), ec = vec3(0.), sh = vec3(0.), sc = vec3(0.), spe = vec3(0.), l = uSkyDir; vec3 dif = flashes(vP, n, v, a, spe), up = step(0., n); float nl = max(dot(n, l), 0.), hs = dot(n * n, mix(uSeen[1], uSeen[0], up)), cs = dot(n * n, mix(uSeen[3], uSeen[2], up));
  lamp(uPourAt, uPourCol, .3, vP, n, v, a, eh, sh); lamp(uDoorAt, uDoorCol * uDoor, .5, vP, n, v, a, eh, sh); for (int i = 0; i < 4; i++) { vec3 w = uLampAt[i] - vP; lamp(uLampAt[i], uLampCol * smoothstep(.35, .75, w.y / length(w)), .02, vP, n, v, a, ec, sc); } spe += sh * hs * uHot + sc * cs * uCool; spe += uSkyCol * uCool * nl * 3.14159 * min(spec(n, v, l, a), 30.);
  vec3 near = vec3(0.); sh = vec3(0.); lamp(uBlockAt, uBlockCol * uHot, .12, vP, n, v, max(a, .2), near, sh); dif += min(near, vec3(6.)); spe += min(sh, vec3(4.)); sh = vec3(0.); lamp(uFloodAt, uFloodCol * uCool * through(vP), .05, vP, n, v, max(a, .2), dif, sh); spe += min(sh, vec3(5.));
  vec3 arrive = here(n, eh * hs / 3.14159, ec * cs / 3.14159) * shade, r = reflect(-v, n); float lum = dot(cube(r), vec3(.33));
  col = alb * (1. - metal * .6) * (arrive + dif * shade / 3.14159) + (f0 + (1. - f0) * pow(1. - nv, 5.) * (1. - rough) * .5) * spe * shade + fres(f0, rough, nv) * around(vP, r, rough) * mix(uCool, uHot, .5) * clamp(lum * 7., .1, 1.4) * own * own * shut + alb * metal * arrive * .35;
#endif
  vec3 fire = vP - uFireAt; float hot = clamp(vC.b, 0., 1.), ember = max(hot * mix(.62 + .38 * m.r, 1., smoothstep(.70, 1., hot)) - smoothstep(.02, .12, hot) * (1. - smoothstep(.40, .85, hot)) * (.30 * smoothstep(.30, .62, d2.r * .6 + d.g * .4) - .04), 0.) * (.90 + .06 * step(dot(fire, fire), 9.) * min(uFireCol.r * .05, 1.5));
  col += vec3(4.6 * pow(ember, 2.4), 2.2 * pow(ember, 3.6) + 1.35 * pow(ember, 9.), .3 * pow(ember, 5.) + 1.75 * pow(ember, 10.)) * uHot;
  col = max(vec3(0.), col); col *= min(1., 16. / max(max(col.r, col.g), max(col.b, 1e-3)));
  gl_FragColor = vec4(AIRED(col), 1.);
#ifdef CUT
  gl_FragColor.a = cover;
#endif
}`

const FAR_FRAG = farFragment(REFLECT)
const GLOW = `
${AIR}${REFLECT}${SKY}${FLOOD}
varying vec3 vP, vN; varying vec2 vUv; varying vec4 vE; centroid varying vec4 vC; uniform sampler2D tDirt; uniform float uKind; uniform vec2 uRange;
#if defined(MAPPED)
varying vec2 vL;
#elif defined(DOTS)
centroid varying vec3 vCool, vHot;
#else
varying float vA;
#endif
float floodlight(vec3 p) {
  vec3 to = normalize(uWheel.xyz - uFloodAt), side = normalize(cross(vec3(0., 1., 0.), to)), q = p - uFloodAt; vec2 k = vec2(dot(q, side), dot(q, cross(to, side))) / .224, tube = k * vec2(3.4, 9.);
  float r = length(k), fine = 1. - smoothstep(.02, .10, fwidth(r)), rings = .5 + .5 * cos(r * 31.), facets = .5 + .5 * cos(atan(k.y, k.x + 1e-5) * 16.), ribs = .5 + .5 * cos(k.x * 60.);
  return 1.3 * exp(-dot(tube, tube)) + .15 * exp(-r * r * 4.) + .13 * (1. - smoothstep(.70, .98, r)) * mix(1., (.55 + .6 * rings) * (.7 + .5 * facets) * (.8 + .4 * ribs), fine) + .02;
}
void main() {
  vec4 tone = clamp(vC, 0., 1.); vec3 c, d = normalize(vP - cameraPosition), n = normalize(vN); float nv = min(abs(dot(n, d)), 1.);
  if (uKind < .5) c = mix(mix(vec3(1., .88, .70), vec3(1., .95, .87), tone.b), vec3(1.02, 1.14, 1.2), tone.a) * tone.b * 5.5 * mix(.14, 1., smoothstep(.10, .85, nv)) * mix(1., floodlight(vP), tone.a) * uCool;
  else {
    vec2 q = abs(vN.y) > .4 ? vP.xz : abs(vN.x) > .7 ? vP.zy : vP.xy + vP.zz; float a = texture2D(tDirt, q * .33).r, b = texture2D(tDirt, vec2(q.x * .9, q.y * .35)).g, s = texture2D(tDirt, q * 2.1).r, dirt = clamp(tone.r * .75 + (a - .4) * 1.1 + b * .35, .08, .92);
    if (vP.z < -18. && fract(tone.g * 37.7) < mix(.72, .22, smoothstep(2.2, 2.6, abs(vP.x)))) discard;
    vec3 wave = vec3(tone.g - .5, tone.b - .6, 0.) * .010 + vec3(sin(q.y * 9. + tone.g * 40.), sin(q.x * 7. + tone.b * 40.), 0.) * .0011; dirt *= .8; c = outside(normalize(d + wave), 1.) * (1. - dirt) * (.65 + .5 * tone.b) + (outside(d, 90.) * .55 + vec3(.012, .013, .015)) * dirt * (.6 + .8 * s); c *= uCool;
    vec3 r = reflect(d, dot(n, d) > 0. ? -n : n); c += around(vP, r, .12 + .3 * dirt) * (.04 + .5 * pow(1. - nv, 5.)) * mix(uCool, uHot, .6);
#ifdef DOTS
    float shut = step(14.8, abs(vP.x)) * step(fract(tone.g * 91.7), .11); if (shut > 0.) { float wood = step(.5, fract(tone.g * 53.3)), grain = texture2D(tDirt, wood > .5 ? vec2(q.x * .31, q.y * 3.7) : q * .9).r; c = mix(vec3(.060, .058, .055), vec3(.105, .074, .046), wood) * (.45 + 1.1 * grain) * (1. - .4 * a) * (clamp(vCool, 0., 1.) * uRange.x * uCool * uNight.rgb + clamp(vHot, 0., 1.) * uRange.y * uHot * uNight.a); }
#endif
  }
  gl_FragColor = vec4(air(c, vP), 1.);
}`

type EnvDefines = { CUBEUV_TEXEL_WIDTH: string; CUBEUV_TEXEL_HEIGHT: string; CUBEUV_MAX_MIP: string }
export function envDefines(env?: THREE.Texture): EnvDefines {
  const image: unknown = env?.image
  const h =
      (image !== null &&
        typeof image === 'object' &&
        'height' in image &&
        typeof image.height === 'number' &&
        image.height) ||
      256,
    m = Math.log2(h) - 2
  return {
    CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(2 ** m, 112))).toFixed(8),
    CUBEUV_TEXEL_HEIGHT: (1 / h).toFixed(8),
    CUBEUV_MAX_MIP: m.toFixed(1),
  }
}

type Maps = {
  envMap: THREE.IUniform<THREE.Texture>
  uRound: THREE.IUniform<THREE.Texture | null>
  uEnv: THREE.IUniform<number>
  tDirt: THREE.IUniform<THREE.Texture>
  tCool: THREE.IUniform<THREE.Texture>
  tHot: THREE.IUniform<THREE.Texture>
  uRange: THREE.IUniform<THREE.Vector2>
}
type Mirror = {
  mirrorMap: THREE.IUniform<THREE.Texture>
  uMain: THREE.IUniform<THREE.Vector2>
  uMirror: THREE.IUniform<number>
  uLens: THREE.IUniform<THREE.Vector2>
}
export interface Steel {
  of: (name: string, kind: string, node?: string, far?: boolean) => ShaderMaterial
  places: Record<string, THREE.Vector3>
  tex: Textures
  shared: typeof U & SteelOptions['sky'] & Maps
  mirror: Mirror
  cool: THREE.Texture
  hot: THREE.Texture
  dirt: THREE.Texture
  blank: THREE.DataTexture
  defs: EnvDefines
  dispose(): void
}
export async function createSteel({
  bake,
  env,
  sky,
  light: probes,
  quality = 'high',
  round = null,
}: SteelOptions): Promise<Steel> {
  const aniso = quality === 'low' ? 2 : 8,
    names = [...Object.keys(LOOK).filter((n) => !LOOK[n].plain && !LOOK[n].pic), 'floor'],
    tex: Textures = {},
    blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  blank.needsUpdate = true
  const jobs = names.flatMap((n) =>
    ['c', 'n', 'm'].map((k) =>
      loadPicture(`tex/${n}_${k}.webp`, { srgb: k === 'c', aniso }).then((t) => {
        tex[n + k] = t
      }),
    ),
  )
  const light = (n: string) => (bake?.light ? loadPicture(`light_${n}.webp`, { wrap: false, aniso: 2 }) : blank)
  const [cool, hot, dirt, words] = await Promise.all([
    light('cool'),
    light('hot'),
    loadPicture('tex/dirt.webp'),
    loadPicture('tex/words_mask.webp', { wrap: false, aniso }),
    ...jobs,
  ])
  const mirrorMap: THREE.IUniform<THREE.Texture> = { value: blank }
  const all = new Map<string, ShaderMaterial>(),
    mirror = {
      mirrorMap,
      uMain: { value: new THREE.Vector2(64, 64) },
      uSlip: slip,
      uMirror: { value: 64 },
      uLens: { value: new THREE.Vector2(1, 1.7) },
    },
    shared = {
      ...U,
      ...sky,
      envMap: { value: env },
      uRound: { value: round },
      uEnv: { value: 1 },
      tDirt: { value: dirt },
      tCool: { value: cool },
      tHot: { value: hot },
      uRange: { value: new THREE.Vector2(bake?.range?.cool || 1, bake?.range?.hot || 1) },
    },
    defs = { ...envDefines(env), ...(round ? { ROUND: '' } : {}) }
  const places: Record<string, THREE.Vector3> = {},
    lamps = [
      [
        { at: U.uPourAt.value, colour: U.uPourCol.value, size: 0.3 },
        { at: U.uDoorAt.value, colour: U.uDoorCol.value.clone().multiplyScalar(opened(D.motion)), size: 0.5 },
      ],
      U.uLampAt.value.map((at) => ({ at, colour: U.uLampCol.value, size: 0.02, cone: true })),
    ]
  const measured = (node: string) => {
    const c = probes.cube(node),
      { left, seen } = split(places[node], c, lamps)
    return {
      uCube: { value: c },
      uLeft: { value: left },
      uSeen: { value: seen },
      uRest: { value: new THREE.Matrix4() },
    }
  }
  const of = (name: string, kind: string, node = '', far = false) => {
    const shiny = name === 'lamp' || name === 'glass'
    const key = `${name} ${kind} ${node}${far && !shiny ? ' far' : ''}`
    const previous = all.get(key)
    if (previous) return previous
    const L = LOOK[name] || LOOK.steel,
      define = kind === 'mapped' || kind === 'level' ? { MAPPED: '' } : kind === 'dots' ? { DOTS: '' } : { MOVING: '' },
      p = L.pic || name
    let m: ShaderMaterial
    if (shiny)
      m = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: GLOW,
        uniforms: { ...shared, uKind: { value: name === 'lamp' ? 0 : 1 } },
        defines: { ...define, ...defs },
        side: THREE.DoubleSide,
      })
    else
      m = new THREE.ShaderMaterial({
        vertexShader: far ? FAR_VERT : VERT,
        fragmentShader: far ? FAR_FRAG : FRAG,
        side: L.cut ? THREE.DoubleSide : THREE.FrontSide,
        defines: {
          ...define,
          ...defs,
          ...(L.cut ? { CUT: '' } : {}),
          ...(name === 'tread' ? { PLATES: '' } : {}),
          ...(kind === 'level' ? { LEVEL: '' } : {}),
          ...(round && !far && (kind === 'dots' || kind === 'moving') ? { LIGHT: '' } : {}),
        },
        uniforms: {
          ...shared,
          ...(kind === 'moving' ? measured(node) : {}),
          tWords: { value: name === 'sheet' ? words : blank },
          uSort: { value: sortOf(name, kind, node, L) },
          ...(kind === 'level' ? { ...mirror } : {}),
          tC: { value: tex[p + 'c'] || blank },
          tN: { value: tex[p + 'n'] || blank },
          tM: { value: tex[p + 'm'] || blank },
          uTile: { value: name === 'props' ? 16384 : L.tile * 800 },
          uBump: { value: L.bump },
          uMetal: { value: L.metal },
          uGrey: { value: L.sat },
          uWear: { value: new THREE.Vector4(...L.bare, L.wear) },
          uTint: { value: new THREE.Vector3(...L.tint) },
          uRough: { value: new THREE.Vector2(...L.rough) },
        },
      })
    if (L.cut) {
      m.transparent = true
      m.depthWrite = false
    }
    m.name = `stage ${key}`
    all.set(key, m)
    return m
  }
  return {
    of,
    places,
    tex,
    shared,
    mirror,
    cool,
    hot,
    dirt,
    blank,
    defs,
    dispose() {
      for (const m of all.values()) m.dispose()
      for (const t of [...Object.values(tex), cool, hot, dirt, words, blank]) t.dispose()
    },
  }
}
