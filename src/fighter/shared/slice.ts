// @ts-nocheck
import * as THREE from 'three'
import { MOVE, VERTEX, FRAGMENT, bind, naming } from './glsl.ts'
import { caster } from './lamps.ts'
import { quiet } from './quiet.ts'
import {
  add,
  sub,
  mad,
  dot,
  cross,
  unit,
  len,
  rot,
  qmul,
  qinv,
  qunit,
  nlerp,
  mix3,
  clamp,
  smooth,
  chance,
  Q0,
} from '../../math.ts'

const MOST = 8,
  PIECES = 16,
  STEP = 1 / 240,
  G = 9.81,
  BONES = 32,
  CALM = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0))
const WAYS = Array.from({ length: 48 }, (_, i) => {
  const y = 1 - (i + 0.5) / 24,
    r = Math.sqrt(1 - y * y),
    a = i * 2.39996
  return [Math.cos(a) * r, y, Math.sin(a) * r]
})
const LIMB = [
    [/^(neck|head)/i, 1],
    [/^upperarm_r/, 2],
    [/^(lowerarm|hand)_r/, 3],
    [/^upperarm_l/, 4],
    [/^(lowerarm|hand)_l/, 5],
    [/^thigh_r/, 6],
    [/^(calf|foot|ball)_r/, 7],
    [/^thigh_l/, 8],
    [/^(calf|foot|ball)_l/, 9],
    [/^(root|pelvis|spine|clavicle)/, 0],
  ],
  ALL = 1023

const AGAIN = MOVE.slice(MOVE.indexOf('void move('))
  .replace('void move(', 'void moveCut(')
  .replaceAll('uPose', 'uPoseCut')
  .replace('#ifndef STILL_FLESH', '#if 0')
  .replace('vFlesh = ', 'vec4 none = ')
const SHELL = {
  vtop: `
uniform highp sampler2D uPoseCut; uniform vec4 uPlane[8]; uniform mat4 bindMatrix;
varying highp vec4 vCutA, vCutB; varying float vOwn;
${AGAIN}`,
  vertex: `
  { vec3 transformed = position, objectNormal = normal;
  #include <morphtarget_vertex>
  moveCut(transformed, objectNormal); vec4 at = vec4(transformed, -1.);
  vCutA = vec4(dot(uPlane[0], at), dot(uPlane[1], at), dot(uPlane[2], at), dot(uPlane[3], at)); vCutB = vec4(dot(uPlane[4], at), dot(uPlane[5], at), dot(uPlane[6], at), dot(uPlane[7], at));
  int own = int(bindMatrix[2].x + .5); ivec4 b = ivec4(skinIndex + .5); vOwn = 0.;
  for (int i = 0; i < 4; i++) if (((own >> int(texelFetch(uPoseCut, ivec2(b[i], 2), 0).w + .5)) & 1) == 1) vOwn += skinWeight[i]; }`,
  top: `
uniform mat4 bindMatrix; uniform vec4 uPlane[8]; uniform float uLine[8], uBleed; varying highp vec4 vCutA, vCutB; varying float vOwn; float soft = 1.;
float inside() { vec4 a = vCutA * bindMatrix[0] + (1. - abs(bindMatrix[0])) * 9., b = vCutB * bindMatrix[1] + (1. - abs(bindMatrix[1])) * 9.; a = min(a, b); return min(min(a.x, a.y), min(a.z, a.w)); }`,
  cut: (kind) => `
  { float d = inside();
  #ifdef CASTER
  if (d < 0. || vOwn < .25) discard;
  #else
  ${kind === 'cloth' || kind === 'leather' ? 'd += (noise3(vRest * 520.) * .7 + noise3(vRest * 210.) * .3 - .62) * .0045;' : ''}
  soft = clamp(d / max(fwidth(d), 1e-6) + .5, 0., 1.); if (soft < .04 || vOwn < .25) discard;
  #endif
  }`,
  hurt: `
  {
    float slit = 0., red = 0., run = 0., bead = 0., n1 = noise3(vRest * 170.), n2 = noise3(vRest * 46.), n3 = noise3(vec3(vRest.x * 210. + n2 * 1.2, vRest.y * 5., vRest.z * 210.)), n4 = noise3(vec3(vRest.x * 62., 3., vRest.z * 62.)), dots = max(length(fwidth(vRest)), 1e-7);
    for (int i = 0; i < 8; i++) {
      float on = uLine[i]; if (on < .002) continue;
      float d = i < 4 ? vCutA[i] : vCutB[i - 4], px = max(fwidth(d), 1e-6), lean = clamp(px / dots, .12, 1.); d /= lean; px /= lean; float a = abs(d), w = .00030 + .0010 * n1 * on, q = max(w, px * .6);
      slit = max(slit, (1. - smoothstep(q * .6, q * 1.5, a)) * smoothstep(0., .2, on) * clamp(w * 2.6 / px, .45, 1.));
      float wide = .0011 + on * (.0022 + .0075 * n2 * n2 + uBleed * .012 * n2); red = max(red, on * exp(-a / wide) * (.85 + .5 * n1)); bead = max(bead, on * (1. - smoothstep(.45, 1., a / max((.0012 + .0034 * n1 * n2 * 1.6) * on, px * .9))));
      float up = uPlane[i].y; if (abs(up) > .2) { float t = -d / up, l = on * on * (.006 + .115 * n4 * n4 * n4 * (1. + 1.4 * uBleed)); run = max(run, step(0., t) * smoothstep(.50, .62, n3 + .26 * (1. - t / max(l, 1e-4))) * (1. - smoothstep(l * .75, l, t)) * smoothstep(.25, .6, on)); }
    }
    red = saturate(red); run = max(run, bead); float wet = saturate(max(max(red * 1.3 - .35, run), slit));
    S.col = mix(S.col, S.col * vec3(.62, .10, .075) + vec3(.012, 0., 0.), red); S.col = mix(S.col, vec3(.190, .0062, .0042) * (.75 + .5 * n1), saturate(run + red * red * .75)); S.col = mix(S.col, vec3(.040, .0014, .0010), slit);
    S.rough = mix(S.rough, .24, wet); S.film = max(S.film, wet * .55); S.ao *= 1. - slit * .45;
  }`,
}

const INSIDE = {
  vtop: 'attribute vec4 tile; varying vec3 vCutAt; varying vec4 vTile;',
  vertex: 'transformed = position; objectNormal = normal; vFlesh = vec4(0.); vCutAt = position; vTile = tile;',
  top: `
uniform sampler2D tSection; uniform vec4 uBoneA[${BONES}], uBoneB[${BONES}]; uniform float uBoneK[${BONES}]; uniform int uBones; uniform mat4 bindMatrix, modelViewMatrix;
varying vec3 vCutAt; varying vec4 vTile;
int who; float bone, thick, thick0, rel, deep, soft = 1.; vec3 way, near1;
void nearest(vec3 at) {
  rel = 99.; bone = 99.; thick = thick0 = .01; who = 0; way = vec3(0., 1., 0.); near1 = at;
  for (int i = 0; i < uBones; i++) {
    vec3 a = uBoneA[i].xyz, d = uBoneB[i].xyz - a, v = at - a; float l = max(dot(d, d), 1e-8), t = clamp(dot(v, d) / l, 0., 1.), far = length(v - d * t), e = t * 2. - 1., r = uBoneA[i].w * (1. + .45 * e * e * e * e), f = far / max(uBoneB[i].w, 1e-3);
    if (f < rel) { rel = f; who = i; way = d / sqrt(l); near1 = a + d * t; thick0 = uBoneA[i].w; }
    if (uBoneK[i] < 16. && far - r < bone) { bone = far - r; thick = r; }
  }
}
bool mine() { return ((int(bindMatrix[2].x + .5) >> int(mod(uBoneK[who], 16.) + .5)) & 1) == 1; }
#ifndef CASTER
uniform mat4 uChest, uHead; uniform vec4 uHigh, uSkull, uSkullR; uniform float uBleed, uChar[${BONES}];
vec2 rand2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
vec4 cells(vec2 p) {
  vec2 n = floor(p), f = p - n, id = vec2(0.); float a = 9., b = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + rand2(n + g) * .8 + .1 - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = n + g; } else if (d < b) b = d; }
  return vec4(sqrt(b) - sqrt(a), sqrt(a), rand2(id + 7.));
}
vec3 wave(vec3 p) { float n = noise3(p); return vec3(noise3(p + vec3(.1, 0., 0.)) - n, noise3(p + vec3(0., .1, 0.)) - n, noise3(p + vec3(0., 0., .1)) - n) * 10.; }
vec3 bumped(vec3 n, float h) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, n), b = cross(n, px); float d = dot(px, a); vec3 g = (dFdx(h) * a + dFdy(h) * b) * (d < 0. ? -1. : 1.); float s = max(abs(d), 1e-12), l = length(g) / s; return normalize(s * n - g * min(1., .22 / max(l, 1e-6))); }
#endif`,
  cut: `
  deep = texture2D(tSection, vTile.xy).r * vTile.z; nearest(vCutAt); if (bindMatrix[2].y > .5 && !mine()) discard;
  #ifdef CASTER
  if (deep < 0.) discard;
  #else
  soft = clamp((deep + .4 * vTile.z) / max(fwidth(deep), 1e-6) + .5, 0., 1.); if (soft < .04) discard;
  #endif`,
  hurt: `
  {
    vec3 at = vCutAt; float px = max(length(fwidth(at)), 1e-6), fine = saturate(1.8 - px / .0020), broad = saturate(1.8 - px / .010), w = max(.0004, px * .6); int limb = int(mod(uBoneK[who], 16.) + .5);
    vec3 ax = abs(way.z) < .8 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), e1 = normalize(cross(way, ax)), e2 = cross(way, e1); vec2 m = vec2(dot(at, e1), dot(at, e2)) + (vec2(noise3(at * 42.), noise3(at * 42. + 9.)) - .5) * .010 + (vec2(noise3(at * 190.), noise3(at * 190. + 9.)) - .5) * .0016;
    vec4 big = cells(m / .030), mid = cells(m / .0052 + big.zw * 7.); float n1 = noise3(at * 38.), n2 = noise3(at * 130.), n3 = noise3(at * 800.);
    vec3 col = vec3(.112, .0082, .0062) * mix(1., mix(.62, 1.42, mid.z), fine) * mix(.72, 1.22, big.z); col = mix(col, vec3(.215, .040, .027), (1. - smoothstep(.03, .22, mid.x)) * .50 * fine); col = mix(col, vec3(.33, .125, .085), (1. - smoothstep(.015, .070, big.x)) * .70 * broad); col *= mix(1., .74 + .52 * n3, fine);
    float h = 0., fat = .0035; vec3 v = at - near1; float spine = length(v);
    if (limb == 0) {
      vec3 c = (uChest * vec4(at, 1.)).xyz; float up = smoothstep(uHigh.x - .02, uHigh.x + .02, c.y), b = fract((c.y + c.x * .42) / .034), ribs = up * (1. - smoothstep(uHigh.y - .015, uHigh.y + .015, c.y)), clear = smoothstep(.036, .046, spine); fat = mix(.0090, .0050, up);
      float layer = fract((deep + n1 * .0016) / .0068); vec3 sheet = vec3(.120, .0090, .0066) * (.72 + .5 * noise3(vec3(m * 420., deep * 90.))); sheet = mix(sheet, vec3(.31, .110, .075), smoothstep(.40, .49, abs(layer - .5)) * .75 * broad); col = mix(col, sheet, clear * .85);
      vec2 r = max(vec2(abs(b - .5) * .034 - .0040, abs(deep - .0205) - .0010), 0.); float rib = length(r) - .0040; if (ribs > .5 && rib < bone && clear > .1) { bone = rib; thick = .0050; }
      float wall = smoothstep(.0275, .0290, deep) * clear; vec4 o = cells(m / .044 + 3.), o2 = cells(m / .019 + 5.); float dome = sqrt(max(0., 1. - o.y * o.y * 1.6)), hole = .07 + .17 * o2.z * o2.z;
      vec3 lung = mix(vec3(.205, .040, .032), vec3(.120, .020, .017), n1) * (.62 + .55 * noise3(at * 330.) + .25 * n2); lung = mix(lung, vec3(.33, .135, .100), (1. - smoothstep(hole, hole + .07, o2.y)) * broad); lung = mix(lung, vec3(.034, .0020, .0016), (1. - smoothstep(hole - .06, hole - .02, o2.y)) * broad);
      vec3 gut = mix(vec3(.235, .066, .046), vec3(.150, .022, .017), smoothstep(.10, .30, o.x)) * (.80 + .35 * n2) * mix(.82, 1.15, o.w); gut = mix(gut, vec3(.052, .0046, .0036), 1. - smoothstep(.10, .26, o.y - .12 * o.z)); gut = mix(vec3(.030, .0020, .0016), gut, smoothstep(.02, .09, o.x));
      vec2 mz = c.xz - uHigh.zw; float heart = length(vec3((mz - vec2(.040, -.016)) * vec2(1., .82), (c.y - mix(uHigh.x, uHigh.y, .52)) * .78)) - .052 - (n1 - .5) * .012, pipe = length(mz - vec2(-.030, -.020)) - .0125, part = min(heart, abs(mz.y) - .020 + .02 * n1);
      lung = mix(lung, vec3(.045, .0050, .0044), 1. - smoothstep(0., .0060, part)); lung = mix(lung, mix(vec3(.30, .125, .080), vec3(.105, .0085, .0062) * (.7 + .5 * n2), smoothstep(-.0010, -.0030, heart)), 1. - smoothstep(-.0004, .0004, heart)); lung = mix(lung, mix(vec3(.34, .165, .115), vec3(.030, .0016, .0012), 1. - smoothstep(-.0034, -.0024, pipe)), 1. - smoothstep(-.0004, .0004, pipe));
      col = mix(col, mix(gut, lung, up), wall); h = mix(h, dome * mix(.0016, .0006, up), wall); col = mix(col, vec3(.30, .095, .066), smoothstep(.0262, .0274, deep) * (1. - smoothstep(.0280, .0292, deep)) * clear * .8);
      if (uBoneK[who] >= 16.) {
        vec2 q = vec2(dot(v, vec3(uChest[0][0], uChest[1][0], uChest[2][0])), dot(v, vec3(uChest[0][2], uChest[1][2], uChest[2][2]))) / thick0; q += (vec2(noise3(at * 75.), noise3(at * 75. + 5.)) - .5) * .30; float k = length(q * vec2(1.16, .80)) - 1. + .10 * smoothstep(0., .5, q.x + 1.2) , ch = length((q - vec2(-1.46, 0.)) * vec2(1.10, .86)), a = abs(ch - .60) - .16, sy = abs(q.y);
        vec2 t = vec2(q.x + 1.70, sy); float z = clamp(dot(t, vec2(-.24, .97)), 0., 1.95), wing = length(t - vec2(-.24, .97) * z) - .30 + .09 * sin(z * 2.4), thorn = length(q - vec2(clamp(q.x, -3.2, -2.1), 0.)) - .20 - .10 * smoothstep(-2.7, -3.2, q.x), arch = min(min(a, wing), thorn);
        float vb = min(k, max(arch, .44 - ch)) * thick0; if (vb < bone) { bone = vb; thick = k < arch ? thick0 * .26 : thick0 * .42; } if (ch < .46) { col = mix(vec3(.060, .0040, .0030), vec3(.30, .165, .100), 1. - smoothstep(.24, .31, ch)); h = 0.; }
      }
    } else if (limb == 1) {
      vec3 k = ((uHead * vec4(at, 1.)).xyz - uSkull.xyz) / uSkullR.xyz; float s = (length(k) - 1.) * uSkullR.z; fat = .0024;
      if (s < .0072) { float fold = min(abs(noise3(at * 120. + n1 * 3.) - .5) * 2., abs(k.z * uSkullR.z) / .004); col = s < 0. ? mix(vec3(.036, .008, .008), vec3(.150, .062, .050), smoothstep(.02, .20, fold)) : col; h = s < 0. ? smoothstep(0., .4, fold) * .0006 : 0.; if (s >= 0.) { bone = abs(s - .0036) - .0036; thick = .0036; } else bone = 9.; }
    } else if (limb == 6 || limb == 8) fat = .0055; else if (limb == 2 || limb == 4) fat = .0038; else fat = .0026;
    if (bone < .0012) {
      float ring = 1. - smoothstep(.30, .44, -bone / max(thick, 1e-4)), on = 1. - smoothstep(-w, w, bone); vec3 b = mix(vec3(.235, .062, .036) * (.45 + 1.1 * mix(.5, noise3(at * 1300.), fine)), vec3(.46, .35, .225) * (.84 + .24 * n2), ring);
      col = mix(col, vec3(.040, .0030, .0022), (1. - smoothstep(.0002, .0012, bone)) * .8); col = mix(col, b, on); h = mix(h, ring * .0004, on);
    }
    fat *= .60 + .85 * n1; vec4 lump = cells(m / .0026 + 11.); vec3 pale = mix(vec3(.40, .225, .100) * mix(1., .86 + .22 * smoothstep(0., .5, lump.x), fine), vec3(.21, .017, .010), saturate(.16 + .85 * smoothstep(.38, .78, n2 * .6 + n1 * .4))); float skin = .0017, at1 = skin + fat;
    col = mix(col, vec3(.29, .115, .075), (1. - smoothstep(at1, at1 + .0009, deep)) * .7); col = mix(col, pale, 1. - smoothstep(at1 - w, at1 + w, deep)); col = mix(col, vec3(.31, .115, .075), 1. - smoothstep(skin - w, skin + w, deep)); col = mix(col, vec3(.060, .0030, .0022), (1. - smoothstep(0., .0010, deep)) * .8);
    h = mix(h, smoothstep(0., .6, lump.x) * .00012 * fine + .0004, 1. - smoothstep(at1 - .0006, at1 + .0006, deep));
    float pool = smoothstep(.40, .72, n1 * .62 + n2 * .38 + .10 * uBleed); col = mix(col, vec3(.068, .0020, .0014), pool * .58); col *= vec3(.80, .66, .62);
    S.N = bumped(S.N0, h * (1. - .5 * pool)); { vec3 g = mat3(modelViewMatrix) * (wave(at * 95.) * .12 * broad + wave(at * 270.) * .05 * fine); S.Nw = normalize(S.N0 - g + S.N0 * dot(g, S.N0)); } S.col = col; S.rough = mix(.62, .46, pool); { float g = 1. - saturate(dot(S.N0, S.V)); S.film = mix(.10, .42, pool) * (1. - .85 * g * g) * mix(.35, 1., fine); S.Nw = normalize(S.Nw + S.V * .5 * g * g); } S.wet = 1.; S.ao = mix(.86, 1., smoothstep(0., .0004, h)); S.cav = .55; S.thin = 0.; S.curve = 14.; S.metal = 0.; S.f0 = vec3(.022);
    float ch = uChar[who]; if (ch > 0.) { ch = smoothstep(.12, .62, ch * 1.2 - .30 + (n1 * .6 + n2 * .4) * .5 * step(ch, .999)); S.col = mix(S.col, mix(S.col * vec3(.55, .42, .38), mix(vec3(.034, .017, .011), vec3(.011, .0098, .0092), smoothstep(.35, .65, n2)) * (.6 + .8 * n3), smoothstep(.15, .75, ch)), ch); S.film *= 1. - ch; S.rough = mix(S.rough, .80, ch); S.wet *= 1. - ch; S.cav = mix(S.cav, .35, ch); }
  }`,
  end: 'c += S.col * RECIPROCAL_PI * max(0., 1.4 - max(lightD.r, max(lightD.g, lightD.b))) * vec3(1., .80, .75); { float t = max(c.r, max(c.g, c.b)); if (t > 1.2) c *= (1.2 + (t - 1.2) * .18) / t; }',
}

const COUNT = {
  vertex: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
  fragment: 'void main() { gl_FragColor = vec4(gl_FrontFacing ? 1. : -1., 0., 0., 0.); }',
  quad: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  rows: `varying vec2 vUv; uniform sampler2D tFrom; uniform vec2 uDot; void main() { vec2 best = vec2(99.);
for (int i = -22; i <= 22; i++) { vec2 c = texture2D(tFrom, vUv + vec2(uDot.x * float(i), 0.)).rg; float a = clamp(c.r, 0., 1.), y = abs(float(i)); if (a < .995) best.x = min(best.x, y + a - .5); if (a > .005) best.y = min(best.y, y - a + .5); } gl_FragColor = vec4(best, 0., 1.); }`,
  columns: `varying vec2 vUv; uniform sampler2D tFrom; uniform vec2 uDot; float both(float h, float y) { return h > 0. ? sqrt(h * h + y * y) : y + h; }
void main() { vec2 best = vec2(99.); for (int i = -22; i <= 22; i++) { vec2 h = texture2D(tFrom, vUv + vec2(0., uDot.y * float(i))).rg; float y = abs(float(i)); best = min(best, vec2(both(h.x, y), both(h.y, y))); } gl_FragColor = vec4(best.x > 0. ? best.x : -best.y, 0., 0., 1.); }`,
}

export class Slice {
  constructor(body, kit, renderer, quality) {
    this.body = body
    this.kit = kit
    this.r = renderer
    this.low = quality === 'low'
    this.u = {}
    this.glsl = {}
    this.planes = []
    this.pieces = []
    this.state = 'off'
    this.time = 0
    this.left = 0
  }

  build() {
    if (this.sets) return
    const { body } = this,
      B = body.bones,
      n = B.length,
      H = body.tPose.image.height
    this.limbs = B.map((b, i) => {
      for (let u = i; u >= 0; u = B[u].up) {
        const l = LIMB.find(([r]) => r.test(B[u].name))
        if (l) return l[1]
      }
      return 0
    })
    this.data = new Float32Array(n * H * 4)
    this.tCut = new THREE.DataTexture(this.data, n, H, THREE.RGBAFormat, THREE.FloatType)
    this.tCut.needsUpdate = true
    this.now = new Float32Array(n * H * 4)
    this.tNow = new THREE.DataTexture(this.now, n, H, THREE.RGBAFormat, THREE.FloatType)
    this.tNow.needsUpdate = true
    const vec = (k) => Array.from({ length: k }, () => new THREE.Vector4(0, 0, 0, 0)),
      like = body.meshes[0].material.userData.u
    this.v = {
      uPose: { value: body.tPose },
      uSwell: { value: like.uSwell.value },
      uWork: { value: like.uWork.value },
      uWaveAt: { value: like.uWaveAt.value },
      uPoseCut: { value: this.tCut },
      uPlane: { value: vec(8) },
      uLine: { value: new Float32Array(8) },
      uBleed: { value: 0 },
      uChar: { value: new Float32Array(BONES) },
      tSection: { value: this.kit.black },
      uBoneA: { value: vec(BONES) },
      uBoneB: { value: vec(BONES) },
      uBoneK: { value: new Float32Array(BONES) },
      uBones: { value: 0 },
      uChest: { value: new THREE.Matrix4() },
      uHead: { value: new THREE.Matrix4() },
      uHigh: { value: new THREE.Vector4(1, 1.4, 0, 0) },
      uSkull: { value: new THREE.Vector4(0, 1.7, 0, 0) },
      uSkullR: { value: new THREE.Vector4(0.08, 0.08, 0.07, 0) },
    }
    this.world = new THREE.Matrix4()
    this.root = this.holder()
    this.dark = this.holder()
    body.group.add(this.root)
    this.first = body.shade.children.slice()
    body.shade.add(this.dark)
    this.sets = body.meshes.map((mesh, i) => {
      const { kind } = body.parts[i],
        g = mesh.geometry,
        geo = new THREE.BufferGeometry()
      geo.attributes = g.attributes
      geo.morphAttributes = g.morphAttributes
      geo.morphTargetsRelative = g.morphTargetsRelative
      const own = g.index.array,
        ix = new Uint32Array(own.length * 3)
      ix.set(own)
      geo.setIndex(new THREE.BufferAttribute(ix, 1))
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99)
      const si = g.attributes.skinIndex.array,
        sw = g.attributes.skinWeight.array,
        limb = new Uint8Array(si.length / 4),
        sum = new Float32Array(10)
      for (let v = 0; v < limb.length; v++) {
        sum.fill(0)
        for (let k = 0; k < 4; k++) sum[this.limbs[si[v * 4 + k]]] += sw[v * 4 + k]
        let b = 0
        for (let k = 1; k < 10; k++) if (sum[k] > sum[b]) b = k
        limb[v] = b
      }
      const weld = new Int32Array(limb.length),
        seen = new Map(),
        at = g.attributes.position.array
      for (let v = 0; v < weld.length; v++) {
        const key =
            Math.round(at[v * 3] * 2e4) * 4294967296 +
            Math.round(at[v * 3 + 1] * 2e4) * 65536 +
            Math.round(at[v * 3 + 2] * 2e4),
          f = seen.get(key)
        if (f === undefined) seen.set(key, (weld[v] = v))
        else weld[v] = f
      }
      return {
        kind,
        mesh,
        geo,
        limb,
        ix,
        own,
        weld,
        up: new Int32Array(limb.length),
        solid: /skin|cloth|leather/.test(kind),
        at: new Float32Array(limb.length * 3),
        code: new Uint8Array(limb.length),
        casts: mesh.userData.casts ?? mesh.castShadow,
        ...this.paint(kind, mesh.material, [...body.chapters, SHELL]),
        ranges: [[0, own.length]],
        near: [],
        far: [],
      }
    })
    const most = PIECES * 8 * 30,
      cap = new THREE.BufferGeometry()
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['tile', 4],
    ])
      cap.setAttribute(name, new THREE.BufferAttribute(new Float32Array(most * size), size))
    cap.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99)
    const skin =
      body.meshes[
        Math.max(
          0,
          body.parts.findIndex((p) => p.kind === 'skin'),
        )
      ]
    this.caps = {
      kind: 'skin',
      cap: true,
      geo: cap,
      most,
      casts: true,
      ...this.paint('skin', skin.material, [INSIDE, body.chapters[body.chapters.length - 1]], true),
      ranges: [[0, 0]],
      near: [],
      far: [],
    }
    this.scene = new THREE.Scene()
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.fans = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        vertexShader: COUNT.vertex,
        fragmentShader: COUNT.fragment,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        transparent: true,
        forceSinglePass: true,
      }),
    )
    this.fans.frustumCulled = false
    this.scene.add(this.fans)
    const pass = (f) =>
      new THREE.ShaderMaterial({
        vertexShader: COUNT.quad,
        fragmentShader: f,
        uniforms: { tFrom: { value: null }, uDot: { value: new THREE.Vector2() } },
        depthTest: false,
        depthWrite: false,
      })
    this.rows = pass(COUNT.rows)
    this.columns = pass(COUNT.columns)
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.rows)
    this.quad.frustumCulled = false
    this.flat = new THREE.Scene()
    this.flat.add(this.quad)
    this.anatomy()
  }
  get programs() {
    return (this.sets || []).flatMap((s) => [s.mat, s.packed, s.dark])
  }
  holder() {
    const g = new THREE.Group(),
      self = this
    g.visible = false
    g.updateMatrixWorld = function () {
      if (self.state !== 'open') self.world.copy(self.body.group.matrixWorld)
      this.matrixWorld.copy(self.world)
      for (const c of this.children) c.updateMatrixWorld(true)
    }
    return g
  }
  paint(kind, old, chapters, cap = false) {
    const u = {
        ...old.userData.u,
        ...this.v,
        ...(cap && { uRim: { value: [0, 1].map(() => new THREE.Vector4(0, 1, 0, 0)) } }),
      },
      m = new THREE.MeshPhysicalMaterial({ side: cap ? THREE.FrontSide : old.side }),
      body = this.body,
      name = kind === 'skin' || kind === 'eyes' || kind === 'hair' ? kind : 'solid'
    m.defines = { ...old.defines }
    m.shadowSide = cap ? THREE.DoubleSide : old.shadowSide
    m.alphaToCoverage = true
    m.forceSinglePass = true
    m.name = 'cut ' + old.name
    m.userData.u = u
    if (old.onBeforeRender.whole) {
      m.alphaToCoverage = false
      m.transparent = true
      m.polygonOffset = true
      m.polygonOffsetFactor = -1
      m.polygonOffsetUnits = -2
      m.onBeforeRender = old.onBeforeRender.whole
    }
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = bind(VERTEX, chapters, kind)
      s.fragmentShader = bind(FRAGMENT[name](), chapters, kind).replace(
        /gl_FragColor = vec4\(c, ([^;]+)\);/,
        'gl_FragColor = vec4(c, ($1) * soft);',
      )
    }
    m.customProgramCacheKey = naming(
      (cap ? 'fighter inside ' : 'fighter cut ') + kind + ' ',
      body,
      () => bind(VERTEX, chapters, kind) + bind(FRAGMENT[name](), chapters, kind),
    )
    const packed = caster(u, kind, true, chapters),
      far = caster(u, kind, false, chapters)
    if (cap) packed.side = far.side = THREE.DoubleSide
    return { mat: m, packed, dark: far }
  }
  copy(set, k) {
    if (set.near[k]) return set
    const make = (material, shade) => {
      const m = new THREE.SkinnedMesh(set.geo, material)
      m.bindMode = 'detached'
      m.bind(this.body.plainBones, new THREE.Matrix4())
      m.frustumCulled = false
      m.userData.piece = true
      m.boundingSphere = set.geo.boundingSphere
      const range = () => set.geo.setDrawRange(...(set.ranges[k] || [0, 0]))
      if (set.mesh) {
        m.morphTargetInfluences = set.mesh.morphTargetInfluences
        m.morphTargetDictionary = set.mesh.morphTargetDictionary
        m.renderOrder = set.mesh.renderOrder
      }
      m.onBeforeShadow = range
      m.onBeforeRender = shade
        ? range
        : (r, scene) => {
            range()
            if (!scene.environment && !material.envMap) {
              material.envMap = this.kit.env()
              material.envMapIntensity = 0.8
              material.needsUpdate = true
            } else if (scene.environment && material.envMap && material.envMap === this.kit.studio) {
              material.envMap = null
              material.needsUpdate = true
            }
          }
      return shade ? m : quiet(m, false)
    }
    const m = (set.near[k] = make(set.mat, false))
    m.castShadow = set.casts && this.body.quality === 'low'
    m.receiveShadow = true
    m.customDepthMaterial = set.packed
    this.root.add(m)
    if (set.casts) this.dark.add((set.far[k] = make(set.dark, true)))
    return set
  }
  anatomy() {
    const { body } = this,
      B = body.bones,
      ix = (s) => body.index.get(s),
      at = (s) => B[ix(s)].p,
      out = [],
      bone = (joint, a, b, r, flesh, limb) =>
        out.push({
          i: ix(joint),
          a,
          b,
          r,
          flesh,
          limb,
          spine: limb === 0 && /^(pelvis|spine)/.test(joint) && a[2] === 0 && b[2] === 0,
        }),
      size = body.skeleton.size
    const s = this.sets.find((x) => x.kind === 'skin') || this.sets[0],
      p = s.mesh.geometry.attributes.position.array,
      back = (y) => {
        let x = 0
        for (let v = 0; v < p.length; v += 3)
          if (Math.abs(p[v + 1] - y) < 0.03 && Math.abs(p[v + 2]) < 0.035 && p[v] < x) x = p[v]
        return x
      }
    const row = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'].map((k) => {
      const q = at(k)
      return [
        k === 'Head' ? q[0] - 0.012 : k === 'neck_01' ? (q[0] + back(q[1]) + 0.04) / 2 : back(q[1]) + 0.066,
        q[1],
        0,
      ]
    })
    for (let i = 0; i < 5; i++)
      bone(
        ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01'][i],
        row[i],
        row[i + 1],
        [0.021, 0.021, 0.019, 0.017, 0.012][i] * size,
        i < 4 ? 0.13 : 0.06,
        i < 4 ? 0 : 1,
      )
    for (const [t, k, e] of [
      ['_r', 2, 1],
      ['_l', 4, -1],
    ]) {
      const S = at('upperarm' + t),
        E = at('lowerarm' + t),
        W = at('hand' + t),
        H = at('thigh' + t),
        K = at('calf' + t),
        F = at('foot' + t),
        T = at('ball' + t),
        f = [0.0105 * size, 0, 0]
      bone('clavicle' + t, at('clavicle' + t), S, 0.0062 * size, 0.05, 0)
      bone('upperarm' + t, S, E, 0.011 * size, 0.052, k)
      bone('lowerarm' + t, add(E, f), add(W, mad([0, 0, 0], f, 0.9)), 0.0066 * size, 0.038, k + 1)
      bone('lowerarm' + t, sub(E, f), sub(W, mad([0, 0, 0], f, 0.9)), 0.0064 * size, 0.038, k + 1)
      for (const n of ['index', 'middle', 'pinky']) bone('hand' + t, W, at(n + '_02' + t), 0.0042 * size, 0.018, k + 1)
      bone('pelvis', [row[0][0] + 0.02, row[0][1] + 0.05, e * 0.025], H, 0.015 * size, 0.09, 0)
      bone('thigh' + t, H, K, 0.0148 * size, 0.08, k + 4)
      bone('calf' + t, add(K, [0.008, 0, -e * 0.006]), add(F, [0.006, 0, -e * 0.004]), 0.0125 * size, 0.05, k + 5)
      bone('calf' + t, add(K, [-0.016, -0.03, e * 0.022]), add(F, [-0.012, 0, e * 0.02]), 0.0058 * size, 0.05, k + 5)
      bone('foot' + t, F, T, 0.013 * size, 0.035, k + 5)
    }
    this.lines = out
    const lo = [9, 9, 9],
      hi = [-9, -9, -9],
      base = at('Head')[1] + 0.055
    for (let v = 0; v < s.limb.length; v++)
      if (s.limb[v] === 1 && p[v * 3 + 1] > base)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], p[v * 3 + c])
          hi[c] = Math.max(hi[c], p[v * 3 + c])
        }
    const top = hi[1] - 0.0115,
      low = base + 0.012
    this.v.uSkull.value.set((lo[0] + hi[0]) / 2 - 0.004, (top + low) / 2, 0, 0)
    this.v.uSkullR.value.set((hi[0] - lo[0]) / 2 - 0.0165, (top - low) / 2, Math.min(hi[2], -lo[2]) - 0.0155, 0)
    const k = this.v.uSkull.value
    bone('Head', [k.x, base - 0.06, 0], [k.x, k.y + 0.03, 0], -1, 0.078, 1)
    bone('Head', [k.x - 0.012, base - 0.03, 0.06], [hi[0] - 0.03, base - 0.088, 0.012], 0.0065, 1e-6, 1)
    bone('Head', [k.x - 0.012, base - 0.03, -0.06], [hi[0] - 0.03, base - 0.088, -0.012], 0.0065, 1e-6, 1)
    this.v.uHigh.value.set(at('spine_02')[1] + 0.01, at('neck_01')[1] - 0.035, row[3][0] + 0.085, 0)
  }

  set(planes = [], { open = 0, line = 0 } = {}) {
    this.heal()
    if (!planes?.length) return null
    this.build()
    const M = this.body.group
    M.updateMatrixWorld(true)
    const back = M.matrixWorld.clone().invert(),
      e = M.matrixWorld.elements
    this.planes = planes.slice(0, MOST).map(({ at, normal }) => {
      const p = new THREE.Vector3(...at).applyMatrix4(back).toArray(),
        n = unit([0, 4, 8].map((k) => dot([e[k], e[k + 1], e[k + 2]], normal))),
        q = len(n) > 0.5 ? n : [0, 1, 0]
      return { at: p, normal: q }
    })
    this.hold()
    this.find()
    this.v.uLine.value.fill(0)
    this.show('line')
    const self = this
    this.cuts = this.body.cuts = {
      planes: this.planes,
      get pieces() {
        return self.pieces
      },
      line(amount = 1, index) {
        for (let i = 0; i < self.planes.length; i++)
          if (index === undefined || index === i) self.v.uLine.value[i] = clamp(amount)
        return this
      },
      open(push = 0.6) {
        self.open(push)
        return this
      },
      heal() {
        self.heal()
      },
      land: null,
    }
    if (open > 0) {
      this.cuts.line(1)
      this.open(open)
    } else if (line > 0) this.cuts.line(line)
    return this.cuts
  }
  hold() {
    const { body, data } = this,
      n = body.bones.length
    data.set(body.pose)
    for (let i = 0; i < n; i++) {
      const o = (2 * n + i) * 4
      data[o] = data[o + 1] = data[o + 2] = 0
      data[o + 3] = this.limbs[i]
    }
    this.tCut.needsUpdate = true
    this.P = body.P.map((p) => p.slice())
    this.D = body.D.map((q) => q.slice())
  }
  follow() {
    const n = this.body.bones.length * 8,
      now = this.body.pose
    let far = 0
    for (let i = 0; i < n; i++) if (i % 4 !== 3 || i < n / 2) far = Math.max(far, Math.abs(now[i] - this.data[i]))
    if (far < 1e-4) return
    const { P, D } = this
    this.hold()
    for (const p of this.planes) {
      const j = p.joint,
        q = qmul(this.D[j], qinv(D[j]))
      p.at = add(this.P[j], rot(q, sub(p.at, P[j])))
      p.normal = unit(rot(q, p.normal))
    }
    this.find()
  }

  find() {
    const N = this.planes.length,
      n = this.body.bones.length,
      D = this.data,
      plane = this.planes.map((p) => [...p.normal, dot(p.normal, p.at)]),
      cells = new Map(),
      weight = this.planes.map(() => new Map())
    plane.forEach((p, i) => this.v.uPlane.value[i].set(...p))
    for (let i = N; i < 8; i++) this.v.uPlane.value[i].set(0, 0, 0, 0)
    this.torn = 0
    const m = new Float32Array(n * 12)
    for (let i = 0; i < n; i++) {
      const x = D[i * 4],
        y = D[i * 4 + 1],
        z = D[i * 4 + 2],
        w = D[i * 4 + 3],
        t = (n + i) * 4
      m.set(
        [
          1 - 2 * (y * y + z * z),
          2 * (x * y - z * w),
          2 * (x * z + y * w),
          D[t],
          2 * (x * y + z * w),
          1 - 2 * (x * x + z * z),
          2 * (y * z - x * w),
          D[t + 1],
          2 * (x * z - y * w),
          2 * (y * z + x * w),
          1 - 2 * (x * x + y * y),
          D[t + 2],
        ],
        i * 12,
      )
    }
    const axes = this.planes.map(({ normal: k }) => {
      const u = unit(cross(Math.abs(k[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], k))
      return { u, v: cross(k, u), lo: [9, 9], hi: [-9, -9] }
    })
    const cell = (code, limb) => {
      const key = code * 16 + limb
      let c = cells.get(key)
      if (!c) {
        c = {
          code,
          limbs: 1 << limb,
          up: null,
          area: 0,
          mid: [0, 0, 0],
          sq: [0, 0, 0, 0, 0, 0],
          tips: [{ limb, far: new Float64Array(WAYS.length).fill(-1e9), tip: WAYS.map(() => null) }],
          cut: 0,
          tris: this.sets.map(() => []),
        }
        cells.set(key, c)
      }
      return c
    }
    const top = (c) => {
        while (c.up) c = c.up
        return c
      },
      join = (a, b) => {
        a = top(a)
        b = top(b)
        if (a !== b) b.up = a
        return a
      }
    const tip = (c, x, y, z) => {
      const t = c.tips[0]
      for (let k = 0; k < WAYS.length; k++) {
        const w = WAYS[k],
          d = x * w[0] + y * w[1] + z * w[2]
        if (d > t.far[k]) {
          t.far[k] = d
          t.tip[k] = [x, y, z]
        }
      }
    }
    const weigh = (c, a, b, d) => {
      const x1 = b[0] - a[0],
        y1 = b[1] - a[1],
        z1 = b[2] - a[2],
        x2 = d[0] - a[0],
        y2 = d[1] - a[1],
        z2 = d[2] - a[2],
        s = Math.hypot(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2) / 2,
        x = (a[0] + b[0] + d[0]) / 3,
        y = (a[1] + b[1] + d[1]) / 3,
        z = (a[2] + b[2] + d[2]) / 3
      c.area += s
      c.mid[0] += s * x
      c.mid[1] += s * y
      c.mid[2] += s * z
      c.sq[0] += s * x * x
      c.sq[1] += s * y * y
      c.sq[2] += s * z * z
      c.sq[3] += s * x * y
      c.sq[4] += s * x * z
      c.sq[5] += s * y * z
    }
    this.sets.forEach((s, part) => {
      const g = s.mesh.geometry.attributes,
        p = g.position.array,
        si = g.skinIndex.array,
        sw = g.skinWeight.array,
        X = s.at,
        count = s.limb.length,
        all = (1 << N) - 1,
        ix = s.own,
        off = (v) => D[(n + si[v * 4]) * 4 + 3] > 0.5
      for (let v = 0; v < count; v++) {
        const x = p[v * 3],
          y = p[v * 3 + 1],
          z = p[v * 3 + 2]
        let a = 0,
          b = 0,
          c = 0,
          code = 0
        for (let k = v * 4; k < v * 4 + 4; k++) {
          const w = sw[k]
          if (w <= 0) continue
          const j = si[k] * 12
          a += w * (m[j] * x + m[j + 1] * y + m[j + 2] * z + m[j + 3])
          b += w * (m[j + 4] * x + m[j + 5] * y + m[j + 6] * z + m[j + 7])
          c += w * (m[j + 8] * x + m[j + 9] * y + m[j + 10] * z + m[j + 11])
        }
        X[v * 3] = a
        X[v * 3 + 1] = b
        X[v * 3 + 2] = c
        for (let i = 0; i < N; i++) {
          const q = plane[i],
            d = a * q[0] + b * q[1] + c * q[2] - q[3]
          if (d > 0) code |= 1 << i
          if (s.solid && Math.abs(d) < 0.03) {
            const j = this.body.bones[si[v * 4]].helper ? this.body.bones[si[v * 4]].up : si[v * 4]
            weight[i].set(j, (weight[i].get(j) || 0) + sw[v * 4])
          }
        }
        s.code[v] = code & all
        if (s.solid && !off(v)) tip(cell(code, s.limb[v]), a, b, c)
      }
      const at = (v) => [X[v * 3], X[v * 3 + 1], X[v * 3 + 2]]
      for (let t = 0; t < ix.length; t += 3) {
        const a = ix[t],
          b = ix[t + 1],
          c = ix[t + 2]
        if (off(a) && off(b) && off(c)) continue
        const ca = s.code[a],
          cb = s.code[b],
          cc = s.code[c],
          la = s.limb[a],
          lb = s.limb[b],
          lc = s.limb[c]
        const put = (code) => {
          let k = cell(code, la)
          if (lb !== la) k = join(k, cell(code, lb))
          if (lc !== la) k = join(k, cell(code, lc))
          return top(k)
        }
        if (ca === cb && cb === cc) {
          const k = put(ca)
          k.tris[part].push(t)
          if (s.solid) weigh(k, at(a), at(b), at(c))
          continue
        }
        if (s.solid) this.torn |= (1 << la) | (1 << lb) | (1 << lc)
        let list = [{ code: 0, p: [at(a), at(b), at(c)] }]
        const diff = (ca ^ cb) | (cb ^ cc)
        for (let i = 0; i < N; i++) {
          if (!(diff & (1 << i))) {
            for (const l of list) l.code |= ca & (1 << i)
            continue
          }
          const next = [],
            q = plane[i],
            ax = axes[i]
          for (const l of list) {
            const d = l.p.map((x) => dot(x, q) - q[3]),
              plus = [],
              minus = []
            l.p.forEach((x, k) => {
              const j = (k + 1) % l.p.length
              ;(d[k] > 0 ? plus : minus).push(x)
              if (d[k] > 0 !== d[j] > 0) {
                const y = mix3(x, l.p[j], d[k] / (d[k] - d[j]))
                plus.push(y)
                minus.push(y)
                if (s.solid) {
                  const u = dot(y, ax.u),
                    v = dot(y, ax.v)
                  ax.lo[0] = Math.min(ax.lo[0], u)
                  ax.hi[0] = Math.max(ax.hi[0], u)
                  ax.lo[1] = Math.min(ax.lo[1], v)
                  ax.hi[1] = Math.max(ax.hi[1], v)
                }
              }
            })
            if (plus.length > 2)
              next.push({ code: l.code | (1 << i), p: plus, cut: (l.cut || 0) | (minus.length > 2 ? 1 << i : 0) })
            if (minus.length > 2)
              next.push({ code: l.code, p: minus, cut: (l.cut || 0) | (plus.length > 2 ? 1 << i : 0) })
          }
          list = next
        }
        for (const l of list) {
          const k = put(l.code)
          k.tris[part].push(t)
          if (!s.solid) continue
          k.cut |= l.cut || 0
          for (const x of l.p) tip(k, ...x)
          for (let i = 2; i < l.p.length; i++) weigh(k, l.p[0], l.p[i - 1], l.p[i])
        }
      }
    })
    this.planes.forEach((p, i) => {
      let best = 0
      p.joint = this.body.index.get('pelvis')
      for (const [j, w] of weight[i])
        if (w > best) {
          best = w
          p.joint = j
        }
    })
    let list = []
    for (const c of cells.values()) {
      const t = top(c)
      if (t === c) {
        c.side = this.planes.map((_, i) => (c.code & (1 << i) ? 1 : -1))
        list.push(c)
      } else this.merge(t, c)
    }
    const over = (a, b) => a.limbs & b.limbs && a.side.every((s, i) => !s || !b.side[i] || s === b.side[i])
    let tries = 60
    while (tries-- > 0) {
      list.sort((a, b) => a.area - b.area)
      const small = list.filter((c) => c.area < 0.035 || list.length > PIECES)
      let done = false
      for (const c of small) {
        let best = null
        for (const o of list) {
          if (o === c) continue
          const d = []
          let ok = true
          c.side.forEach((s, i) => {
            if (s && o.side[i] && s !== o.side[i]) d.push(i)
            else if (!s !== !o.side[i]) ok = false
          })
          if (!ok || d.length !== 1 || !(c.cut & o.cut & (1 << d[0]))) continue
          const both = { limbs: c.limbs | o.limbs, side: c.side.map((s, i) => (i === d[0] ? 0 : s)) }
          if (list.some((x) => x !== c && x !== o && over(both, x))) continue
          if (!best || o.area > best.o.area) best = { o, both }
        }
        if (!best) continue
        this.merge(best.o, c)
        best.o.side = best.both.side
        list.splice(list.indexOf(c), 1)
        done = true
        break
      }
      if (!done) break
    }
    list = list
      .flatMap((c) => this.islands(c, axes, plane, tip, weigh))
      .filter((c) => c.area > 0.0025)
      .sort((a, b) => b.area - a.area)
      .slice(0, PIECES)
    this.homes = new Uint8Array(10)
    for (const c of list) for (let l = 0; l < 10; l++) if (c.limbs & (1 << l)) this.homes[l]++
    this.pieces = list.map((c, i) =>
      this.piece(
        c,
        i,
        list.some((o) => o !== c && o.side.every((s, k) => !s || !c.side[k] || s === c.side[k])),
      ),
    )
    this.sort(list)
    this.outlines(axes, plane)
    this.section(axes)
    this.faces(axes)
    this.skeleton()
  }
  outlines(axes, plane) {
    const n = this.body.bones.length,
      D = this.data
    axes.forEach((a, i) => {
      const q = plane[i],
        bit = 1 << i,
        open = []
      a.loops = []
      const add = (parts, cloth) => {
        const p = parts.flat()
        if (p.length < 3) return
        let area = 0
        for (let k = 0; k < p.length; k++) {
          const c = p[k],
            d = p[(k + 1) % p.length]
          area += (c[0] * d[1] - d[0] * c[1]) / 2
        }
        if (area < 0 && (cloth || area > -0.0016)) return
        if (Math.abs(area) > 2e-6) a.loops.push(p)
      }
      for (const s of this.sets) {
        if (!s.solid) continue
        const X = s.at,
          ix = s.own,
          weld = s.weld,
          size = s.limb.length,
          si = s.mesh.geometry.attributes.skinIndex.array,
          off = (v) => D[(n + si[v * 4]) * 4 + 3] > 0.5,
          next = new Map(),
          into = new Set(),
          all = []
        const meet = (v, w) => {
          if (v > w) {
            const x = v
            v = w
            w = x
          }
          const A = v * 3,
            B = w * 3,
            d = X[A] * q[0] + X[A + 1] * q[1] + X[A + 2] * q[2] - q[3],
            e = X[B] * q[0] + X[B + 1] * q[1] + X[B + 2] * q[2] - q[3],
            t = Math.abs(d - e) > 1e-12 ? d / (d - e) : 0.5,
            x = X[A] + (X[B] - X[A]) * t,
            y = X[A + 1] + (X[B + 1] - X[A + 1]) * t,
            z = X[A + 2] + (X[B + 2] - X[A + 2]) * t
          return { key: v * size + w, at: [x * a.u[0] + y * a.u[1] + z * a.u[2], x * a.v[0] + y * a.v[1] + z * a.v[2]] }
        }
        for (let t = 0; t < ix.length; t += 3) {
          const v = [ix[t], ix[t + 1], ix[t + 2]],
            up = v.map((x) => s.code[x] & bit)
          if ((up[0] === up[1] && up[1] === up[2]) || (off(v[0]) && off(v[1]) && off(v[2]))) continue
          let from, to
          for (let k = 0; k < 3; k++) {
            const j = (k + 1) % 3
            if (up[k] && !up[j]) from = meet(weld[v[k]], weld[v[j]])
            else if (!up[k] && up[j]) to = meet(weld[v[k]], weld[v[j]])
          }
          const e = { from, to, used: false }
          all.push(e)
          into.add(to.key)
          const l = next.get(from.key)
          if (l) l.push(e)
          else next.set(from.key, [e])
        }
        const walk = (e) => {
            const p = [e.from.at],
              first = e.from.key
            for (;;) {
              e.used = true
              if (e.to.key === first) return { p, closed: true }
              p.push(e.to.at)
              const f = next.get(e.to.key)?.find((x) => !x.used)
              if (!f) return { p, closed: false }
              e = f
            }
          },
          cloth = s.kind !== 'skin'
        for (const start of [true, false])
          for (const e of all) {
            if (e.used || (start && into.has(e.from.key))) continue
            const w = walk(e)
            if (w.closed) add([w.p], cloth)
            else open.push(w.p)
          }
      }
      const long = (p) => {
        let l = 0
        for (let k = 1; k < p.length; k++) l += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])
        return l
      }
      if (open.length > 60) {
        open.sort((x, y) => long(y) - long(x))
        open.length = 60
      }
      const pairs = []
      open.forEach((x, k) => {
        const e = x[x.length - 1]
        open.forEach((y, l) => pairs.push([Math.hypot(e[0] - y[0][0], e[1] - y[0][1]), k, l]))
      })
      pairs.sort((x, y) => x[0] - y[0])
      const go = open.map(() => -1),
        taken = new Set()
      for (const [, k, l] of pairs)
        if (go[k] < 0 && !taken.has(l)) {
          go[k] = l
          taken.add(l)
        }
      const done = new Set()
      open.forEach((_, k) => {
        if (done.has(k)) return
        const parts = []
        while (!done.has(k)) {
          done.add(k)
          parts.push(open[k])
          k = go[k]
        }
        add(parts, false)
      })
    })
  }
  islands(c, axes, plane, tip, weigh) {
    const inside = (code) => c.side.every((s, i) => !s || s > 0 === !!(code & (1 << i))),
      all = [],
      loose = []
    this.sets.forEach((s, part) => {
      const tris = c.tris[part]
      if (!s.solid || !tris.length) return
      const { up, weld, own, code } = s,
        X = s.at,
        root = (v) => {
          while (up[v] !== v) {
            up[v] = up[up[v]]
            v = up[v]
          }
          return v
        },
        by = new Map()
      for (const t of tris)
        for (let k = 0; k < 3; k++) {
          const v = weld[own[t + k]]
          up[v] = v
        }
      for (const t of tris) {
        let f = -1
        for (let k = 0; k < 3; k++) {
          const v = own[t + k]
          if (!inside(code[v])) continue
          const r = root(weld[v])
          if (f < 0) f = r
          else if (r !== f) up[r] = f
        }
      }
      for (const t of tris) {
        let f = -1,
          n = 0
        for (let k = 0; k < 3; k++) {
          const v = own[t + k]
          if (inside(code[v])) {
            n++
            if (f < 0) f = root(weld[v])
          }
        }
        if (f < 0) {
          loose.push([part, t])
          continue
        }
        let g = by.get(f)
        if (!g) {
          by.set(
            f,
            (g = {
              part,
              size: 0,
              limbs: 0,
              lo: [9, 9, 9],
              hi: [-9, -9, -9],
              mid: [0, 0, 0],
              n: 0,
              tris: this.sets.map(() => []),
            }),
          )
          all.push(g)
        }
        g.tris[part].push(t)
        g.size += n
        for (let k = 0; k < 3; k++) {
          const v = own[t + k]
          if (!inside(code[v])) continue
          g.limbs |= 1 << s.limb[v]
          g.n++
          for (let e = 0; e < 3; e++) {
            const x = X[v * 3 + e]
            g.mid[e] += x
            if (x < g.lo[e]) g.lo[e] = x
            if (x > g.hi[e]) g.hi[e] = x
          }
        }
      }
    })
    all.sort((a, b) => b.size - a.size)
    const groups = []
    for (const g of all) {
      const m = g.mid.map((x) => x / g.n),
        home = groups.find((o) =>
          o.part === g.part ? m.every((x, e) => x > o.lo[e] - 0.01 && x < o.hi[e] + 0.01) : o.limbs & g.limbs,
        )
      if (!home) {
        groups.push(g)
        continue
      }
      home.limbs |= g.limbs
      for (let e = 0; e < 3; e++) {
        home.lo[e] = Math.min(home.lo[e], g.lo[e])
        home.hi[e] = Math.max(home.hi[e], g.hi[e])
      }
      g.tris.forEach((t, i) => {
        for (const x of t) home.tris[i].push(x)
      })
    }
    let gone = 0
    for (const [part, t] of loose) {
      const s = this.sets[part],
        X = s.at,
        p = this.clip(
          [0, 1, 2].map((k) => {
            const v = s.own[t + k] * 3
            return [X[v], X[v + 1], X[v + 2]]
          }),
          c.side,
          plane,
        )
      if (p.length < 3) {
        gone++
        continue
      }
      const m = [0, 1, 2].map((e) => p.reduce((a, x) => a + x[e], 0) / p.length)
      let best = null,
        d = 0.025
      for (const g of groups) {
        const l = Math.hypot(...m.map((x, e) => Math.max(0, g.lo[e] - x, x - g.hi[e])))
        if (l < d) {
          d = l
          best = g
        }
      }
      if (best) best.tris[part].push(t)
      else gone++
    }
    if (groups.length < 2 && !gone) return [c]
    this.sets.forEach((s, part) => {
      if (!s.solid)
        for (const t of c.tris[part])
          (groups.find((g) => g.limbs & (1 << s.limb[s.own[t]])) || groups[0]).tris[part].push(t)
    })
    return groups.map((g) => {
      const o = {
          code: c.code,
          side: c.side,
          cut: 0,
          limbs: g.limbs,
          area: 0,
          mid: [0, 0, 0],
          sq: [0, 0, 0, 0, 0, 0],
          tips: [{ limb: 0, far: new Float64Array(WAYS.length).fill(-1e9), tip: WAYS.map(() => null) }],
          tris: g.tris,
          box: axes.map(() => ({ lo: [9, 9], hi: [-9, -9] })),
        },
        main = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        tips = new Map()
      this.sets.forEach((s, part) => {
        if (!s.solid) return
        const X = s.at,
          at = (v) => [X[v * 3], X[v * 3 + 1], X[v * 3 + 2]]
        for (const t of g.tris[part]) {
          const v = [s.own[t], s.own[t + 1], s.own[t + 2]],
            p = v.map(at),
            l = s.limb[v[0]]
          let q = tips.get(l)
          if (!q)
            tips.set(
              l,
              (q = { tips: [{ limb: l, far: new Float64Array(WAYS.length).fill(-1e9), tip: WAYS.map(() => null) }] }),
            )
          const poly = this.clip(p, c.side, plane)
          for (const x of poly) tip(q, ...x)
          for (let i = 2; i < poly.length; i++) weigh(o, poly[0], poly[i - 1], poly[i])
          const diff = (s.code[v[0]] ^ s.code[v[1]]) | (s.code[v[1]] ^ s.code[v[2]])
          if (!diff) continue
          axes.forEach((ax, i) => {
            if (!c.side[i] || !(diff & (1 << i))) return
            for (const x of poly)
              if (Math.abs(dot(x, plane[i]) - plane[i][3]) < 1e-5) {
                o.cut |= 1 << i
                const b = o.box[i],
                  u = dot(x, ax.u),
                  w = dot(x, ax.v)
                b.lo[0] = Math.min(b.lo[0], u)
                b.hi[0] = Math.max(b.hi[0], u)
                b.lo[1] = Math.min(b.lo[1], w)
                b.hi[1] = Math.max(b.hi[1], w)
              }
          })
        }
      })
      o.tips = [...tips.values()].map((q) => q.tips[0])
      return o
    })
  }
  clip(p, side, plane) {
    side.forEach((s, j) => {
      if (!s || !p.length) return
      const b = plane[j],
        d = p.map((x) => s * (dot(x, b) - b[3])),
        next = []
      p.forEach((x, k) => {
        const e = (k + 1) % p.length
        if (d[k] >= 0) next.push(x)
        if (d[k] >= 0 !== d[e] >= 0) next.push(mix3(x, p[e], d[k] / (d[k] - d[e])))
      })
      p = next
    })
    return p
  }
  merge(a, b) {
    a.limbs |= b.limbs
    a.area += b.area
    a.cut |= b.cut
    for (let i = 0; i < 3; i++) a.mid[i] += b.mid[i]
    for (let i = 0; i < 6; i++) a.sq[i] += b.sq[i]
    a.tips.push(...b.tips)
    b.tris.forEach((t, i) => {
      for (const x of t) a.tris[i].push(x)
    })
  }
  piece(c, k, shared) {
    const s = c.sq.map((x) => x / c.area),
      points = []
    let centre = c.mid.map((x) => x / c.area)
    const [x, y, z] = centre
    let xx = s[0] - x * x,
      yy = s[1] - y * y,
      zz = s[2] - z * z,
      xy = s[3] - x * y,
      xz = s[4] - x * z,
      yz = s[5] - y * z
    const { ropes, core } = this.ropes(c.limbs),
      hard = c.tips.filter((t) => core & (1 << t.limb)),
      hull = ropes.length ? hard.flatMap((t) => t.tip.filter(Boolean)) : []
    if (hull.length) {
      const lo = [0, 1, 2].map((k) => Math.min(...hull.map((p) => p[k]))),
        hi = [0, 1, 2].map((k) => Math.max(...hull.map((p) => p[k])))
      centre = lo.map((a, k) => (a + hi[k]) / 2)
      ;[xx, yy, zz] = lo.map((a, k) => (hi[k] - a) ** 2 / 10)
      xy = xz = yz = 0
    }
    WAYS.forEach((_, k) => {
      let best = null
      for (const t of hard) if (t.tip[k] && (!best || t.far[k] > best.far[k])) best = t
      const t = best?.tip[k]
      if (t && !points.some((q) => len(sub(q, sub(t, centre))) < 0.012)) points.push(sub(t, centre))
    })
    const size = Math.max(0.02, ...points.map(len)),
      mass = Math.max(0.15, 1000 * c.area * Math.sqrt(xx + yy + zz) * 0.3),
      f = mass * 0.62,
      add1 = mass * 4e-5,
      I = [f * (yy + zz) + add1, f * (xx + zz) + add1, f * (xx + yy) + add1, -f * xy, -f * xz, -f * yz],
      balls = []
    const away = (p) => {
        let r = 9
        this.planes.forEach((q, j) => {
          if (c.side[j]) r = Math.min(r, c.side[j] * (dot(p, q.normal) - dot(q.at, q.normal)))
        })
        return r
      },
      ball = (p, size, near) => {
        const r = Math.min(size, away(p))
        if (r > 0.014 && !balls.some((b) => len(sub(b.r, sub(p, centre))) < Math.max(b.size, r) * near))
          balls.push({ r: sub(p, centre), size: r })
      }
    for (const s of this.body.shapes) {
      if (!(core & (1 << this.limbs[s.bone]))) continue
      const e = s.place(this.P, this.D),
        a = e.slice(0, 3),
        d = sub(e.slice(3), a),
        L = len(d)
      this.planes.forEach((q, i) => {
        if (!c.side[i] || !(c.cut & (1 << i))) return
        const down = dot(d, q.normal),
          t = Math.abs(down) > 1e-6 ? dot(sub(q.at, a), q.normal) / down : -1
        if (t < -0.1 || t > 1.1) return
        const R = s.r[0] + (s.r[1] - s.r[0]) * clamp(t),
          r = Math.min(0.042, R * 0.8),
          mid = mad(mad(a, d, t), q.normal, c.side[i] * r),
          u = unit(cross(Math.abs(q.normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], q.normal)),
          v = cross(q.normal, u)
        ball(mid, r * 1.02, 0.5)
        if (R > 0.055)
          for (let k = 0; k < 6; k++)
            ball(mad(mad(mid, u, Math.cos(k * 1.0472) * (R - r)), v, Math.sin(k * 1.0472) * (R - r)), r * 1.02, 0.8)
      })
      for (let i = 0, m = Math.max(1, Math.ceil(L / Math.max(0.05, s.r[0]))); i <= m; i++)
        ball(mad(a, d, i / m), (s.r[0] + ((s.r[1] - s.r[0]) * i) / m) * 0.92, 0.75)
    }
    const reach = [0, 1, 2].map((c) => {
        let lo = 9,
          hi = -9
        for (const q of points) {
          lo = Math.min(lo, q[c])
          hi = Math.max(hi, q[c])
        }
        return hi - lo
      }),
      far = [...reach].sort((x, y) => y - x),
      tall = far[0] > far[1] * 1.12 ? reach.map((x) => (x === far[0] ? 1 : 0)) : null
    const M = new THREE.Matrix4(),
      self = this
    ;[0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => {
      M.elements[i] = c.side[i] || 0
    })
    M.elements[8] = shared ? c.limbs : ALL
    M.elements[9] = shared ? 1 : 0
    return {
      centre,
      place: [0, 0, 0],
      turn: Q0,
      speed: [0, 0, 0],
      spin: [0, 0, 0],
      size,
      floor: 0,
      free: true,
      mass,
      inv: inverse(I),
      points,
      tall,
      balls,
      ropes,
      side: c.side,
      cut: c.cut,
      box: c.box,
      limbs: c.limbs,
      area: c.area,
      M,
      rest: 0,
      asleep: false,
      was: null,
      touch: 0,
      at() {
        const p = new THREE.Vector3(...add(this.centre, this.place)).applyMatrix4(self.world)
        return [p.x, p.y, p.z]
      },
    }
  }
  ropes(limbs) {
    const whole = (l) => !!(limbs & (1 << l)) && !(this.torn & (1 << l)) && this.homes[l] === 1,
      at = (s) => this.P[this.body.index.get(s)],
      own = (s) => (this.body.rig ? this.body.rig.q[this.body.skeleton.index.get(s)] : Q0),
      ropes = []
    let core = limbs
    for (const [t, S, e] of [
      ['_r', 'R', 1],
      ['_l', 'L', -1],
    ])
      for (const leg of [false, true]) {
        const u = (leg ? 6 : 2) + (e > 0 ? 0 : 2),
          names = leg ? ['thigh' + t, 'calf' + t, 'foot' + t] : ['upperarm' + t, 'lowerarm' + t, 'middle_01' + t]
        if (!whole(u + 1) || !(limbs & (1 << u))) continue
        const both = whole(u) && !!(limbs & 1),
          p = names.map(at).slice(both ? 0 : 1),
          front = rot(own((leg ? 'thigh' : 'arm') + S), [leg ? -1 : 1, 0, 0])
        ropes.push({
          kind: leg ? 'leg' : 'arm',
          side: e,
          limbs: both ? [u, u + 1] : [u + 1],
          home: p,
          front,
          thick: leg ? (both ? [0.062, 0.058] : [0.058]) : both ? [0.045, 0.04] : [0.04],
          base: this.D[this.body.index.get(leg ? 'pelvis' : 'spine_03')],
          bent: at(names[0]),
        })
        core &= ~(both ? (1 << u) | (2 << u) : 2 << u)
      }
    if (whole(1) && limbs & 1) {
      const h = this.body.index.get('Head')
      ropes.push({
        kind: 'head',
        side: 0,
        limbs: [1],
        home: [at('neck_01'), add(this.P[h], rot(this.D[h], [0.012, 0.085, 0]))],
        front: [1, 0, 0],
        thick: [0.092],
        base: this.D[this.body.index.get('spine_03')],
      })
      core &= ~2
    }
    for (const r of ropes) {
      r.long = r.home.slice(1).map((p, i) => len(sub(p, r.home[i])))
      r.ways = r.home.slice(1).map((p, i) => unit(sub(p, r.home[i])))
      r.x = r.home.slice(1)
      r.old = r.x
      r.v = r.x.map(() => [0, 0, 0])
    }
    return { ropes, core }
  }
  sort(list) {
    this.sets.forEach((s, part) => {
      let o = s.own.length
      const room = s.ix.length
      s.ranges = [[0, s.own.length]]
      for (const c of list) {
        const from = o
        for (const t of c.tris[part]) {
          if (o + 3 > room) break
          s.ix[o++] = s.own[t]
          s.ix[o++] = s.own[t + 1]
          s.ix[o++] = s.own[t + 2]
        }
        s.ranges.push([from, o - from])
      }
      s.geo.index.needsUpdate = true
    })
  }
  section(axes) {
    const N = axes.length,
      big = N <= 2,
      dots = this.low ? (big ? 256 : 128) : big ? 512 : 256,
      cols = big ? 2 : 4,
      rows = big ? 1 : 2,
      W = cols * dots,
      H = rows * dots,
      v = this.v
    if (!this.map || this.map.width !== W) {
      this.drop()
      const make = (o) =>
        new THREE.WebGLRenderTarget(W, H, {
          type: THREE.HalfFloatType,
          format: THREE.RGBAFormat,
          depthBuffer: false,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          ...o,
        })
      this.count = make({ samples: 4 })
      this.half = make({})
      this.map = make({
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: true,
      })
    }
    axes.forEach((a, i) => {
      const c = [(a.lo[0] + a.hi[0]) / 2, (a.lo[1] + a.hi[1]) / 2],
        s = (Math.max(0.02, a.hi[0] - a.lo[0], a.hi[1] - a.lo[1]) * dots) / (dots - 12)
      a.from = [c[0] - s / 2, c[1] - s / 2]
      a.span = s
      a.dot = s / dots
      a.tile = [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows]
    })
    const p = []
    for (const a of axes) {
      const at = (x) => [
        (a.tile[0] + ((x[0] - a.from[0]) / a.span) * a.tile[2]) * 2 - 1,
        (a.tile[1] + ((x[1] - a.from[1]) / a.span) * a.tile[3]) * 2 - 1,
        0,
      ]
      for (const l of a.loops) for (let k = 2; k < l.length; k++) p.push(...at(l[0]), ...at(l[k - 1]), ...at(l[k]))
    }
    this.fans.geometry.dispose()
    this.fans.geometry = new THREE.BufferGeometry()
    this.fans.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.length ? p : 9), 3))
    const r = this.r,
      old = r.getRenderTarget(),
      auto = r.autoClear,
      sh = r.shadowMap.autoUpdate,
      cc = r.getClearColor(new THREE.Color()),
      ca = r.getClearAlpha()
    r.shadowMap.autoUpdate = false
    r.autoClear = true
    r.setClearColor(0, 0)
    r.setRenderTarget(this.count)
    r.render(this.scene, this.cam)
    for (const [m, from, to] of [
      [this.rows, this.count, this.half],
      [this.columns, this.half, this.map],
    ]) {
      m.uniforms.tFrom.value = from.texture
      m.uniforms.uDot.value.set(1 / W, 1 / H)
      this.quad.material = m
      r.setRenderTarget(to)
      r.render(this.flat, this.cam)
    }
    r.setRenderTarget(old)
    r.setClearColor(cc, ca)
    r.autoClear = auto
    r.shadowMap.autoUpdate = sh
    v.tSection.value = this.map.texture
  }
  drop() {
    for (const t of [this.count, this.half, this.map]) t?.dispose()
    this.count = this.half = this.map = null
    if (this.v) this.v.tSection.value = this.kit.black
  }
  faces(axes) {
    const c = this.caps,
      g = c.geo.attributes
    let o = 0
    c.ranges = [[0, 0]]
    for (const p of this.pieces) {
      const from = o
      this.planes.forEach((q, i) => {
        if (!p.side[i] || !(p.cut & (1 << i))) return
        const a = axes[i],
          w = dot(q.normal, q.at),
          s = p.side[i],
          corner = (x, y) =>
            mad(mad(mad([0, 0, 0], q.normal, w), a.u, a.from[0] + x * a.span), a.v, a.from[1] + y * a.span)
        const b = p.box?.[i],
          e = 0.012,
          x0 = b ? clamp((b.lo[0] - a.from[0]) / a.span - e) : 0,
          x1 = b ? clamp((b.hi[0] - a.from[0]) / a.span + e) : 1,
          y0 = b ? clamp((b.lo[1] - a.from[1]) / a.span - e) : 0,
          y1 = b ? clamp((b.hi[1] - a.from[1]) / a.span + e) : 1
        let list = x1 > x0 && y1 > y0 ? [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)] : []
        this.planes.forEach((b, j) => {
          if (j === i || !p.side[j] || !list.length) return
          const bw = dot(b.normal, b.at),
            d = list.map((x) => p.side[j] * (dot(x, b.normal) - bw)),
            next = []
          list.forEach((x, k) => {
            const e = (k + 1) % list.length
            if (d[k] >= 0) next.push(x)
            if (d[k] >= 0 !== d[e] >= 0) next.push(mix3(x, list[e], d[k] / (d[k] - d[e])))
          })
          list = next
        })
        if (list.length < 3) return
        if (s > 0) list.reverse()
        const n = mad([0, 0, 0], q.normal, -s)
        for (let k = 2; k < list.length && o + 3 <= c.most; k++)
          for (const x of [list[0], list[k - 1], list[k]]) {
            const u = (dot(x, a.u) - a.from[0]) / a.span,
              v = (dot(x, a.v) - a.from[1]) / a.span
            g.position.setXYZ(o, ...x)
            g.normal.setXYZ(o, ...n)
            g.uv.setXY(o, u, v)
            g.tile.setXYZW(o, a.tile[0] + u * a.tile[2], a.tile[1] + v * a.tile[3], a.dot, i)
            o++
          }
      })
      c.ranges.push([from, o - from])
    }
    for (const k of ['position', 'normal', 'uv', 'tile']) g[k].needsUpdate = true
  }
  skeleton() {
    const v = this.v,
      B = this.body.bones,
      to = (i, p) => add(this.P[i], rot(this.D[i], sub(p, B[i].p)))
    v.uBones.value = Math.min(BONES, this.lines.length)
    this.lines.slice(0, BONES).forEach((l, k) => {
      v.uBoneA.value[k].set(...to(l.i, l.a), l.r)
      v.uBoneB.value[k].set(...to(l.i, l.b), l.flesh)
      v.uBoneK.value[k] = l.limb + (l.spine ? 16 : 0)
    })
    for (const [u, name] of [
      ['uChest', 'spine_03'],
      ['uHead', 'Head'],
    ]) {
      const i = this.body.index.get(name)
      v[u].value
        .compose(
          new THREE.Vector3(...sub(this.P[i], rot(this.D[i], B[i].p))),
          new THREE.Quaternion(...this.D[i]),
          new THREE.Vector3(1, 1, 1),
        )
        .invert()
    }
  }

  show(state) {
    this.state = state
    const on = state !== 'off',
      whole = state === 'line' || state === 'warm'
    if (!this.sets) return
    for (const m of this.body.meshes) m.visible = !on
    for (const m of this.first) m.visible = !on
    this.root.visible = this.dark.visible = on
    const all = new THREE.Matrix4()
    all.elements.fill(0)
    all.elements[8] = ALL
    const use = (set, k, shown, M) => {
      if (shown) this.copy(set, k)
      const a = set.near[k],
        b = set.far[k]
      if (a) {
        a.visible = shown
        if (shown) a.bindMatrix.copy(M)
      }
      if (b) {
        b.visible = shown
        if (shown) b.bindMatrix.copy(M)
      }
    }
    for (const set of [...this.sets, this.caps])
      for (let k = 0; k <= PIECES; k++) {
        const p = this.pieces[k - 1]
        use(
          set,
          k,
          on && (k === 0 ? whole && (!set.cap || state === 'warm') : state === 'open' && !!p && set.ranges[k]?.[1] > 0),
          k === 0 ? all : p?.M,
        )
      }
    const { body, v } = this,
      live = body.meshes[0].material.userData.u,
      still = state === 'open'
    if (still) {
      this.now.set(this.data)
      this.tNow.needsUpdate = true
    }
    v.uPose.value = still ? this.tNow : body.tPose
    v.uSwell.value = still ? Float32Array.from(live.uSwell.value) : live.uSwell.value
    v.uWork.value = still ? Float32Array.from(live.uWork.value) : live.uWork.value
    v.uWaveAt.value = still ? CALM : live.uWaveAt.value
    if (still) body.marks = () => this.marks()
    else delete body.marks
  }
  *marks() {
    const v = new THREE.Vector3()
    for (const p of this.pieces)
      for (let i = 0; i < p.points.length; i++) {
        v.set(...add(add(p.centre, p.place), rot(p.turn, p.points[i]))).applyMatrix4(this.world)
        yield [v.x, v.y, v.z]
      }
  }

  open(push = 0.6) {
    if (this.state !== 'line') return
    this.follow()
    this.time = 0
    this.left = 0
    this.v.uBleed.value = 0
    this.body.group.updateMatrixWorld(true)
    this.world.copy(this.body.group.matrixWorld)
    const luck = chance(7 + this.pieces.length * 13)
    for (const p of this.pieces) {
      const low = Math.min(...p.points.map((q) => q[1])) + p.centre[1],
        stands = low < 0.03,
        light = 1.25 - 0.5 * clamp(p.mass / 45)
      let v = [0, 0, 0]
      this.planes.forEach((q, i) => {
        if (p.side[i] && p.cut & (1 << i)) v = mad(v, q.normal, p.side[i])
      })
      const l = len(v)
      if (l > 1) v = v.map((x) => x / l)
      if (v[1] > 0.3) {
        const down = [v[0], 0, v[2]],
          k = len(down)
        v = add(
          mad([0, 0, 0], v, 0.35),
          k > 0.02 ? mad([0, 0, 0], down, 0.9 / k) : [luck.sign() * 0.8, 0, luck.range(-0.5, 0.5)],
        )
      } else if (v[1] < -0.3) v = mad([0, 0, 0], v, 0.3)
      p.speed = v.map((x) => x * push * light)
      p.spin = add(
        [luck.range(-1, 1), luck.range(-0.6, 0.6), luck.range(-1, 1)].map((x) => x * push * 1.3 * light),
        [v[2] * push * 1.2, 0, -v[0] * push * 1.2],
      )
      for (const r of p.ropes) r.v = r.x.map(() => p.speed.slice())
      if (stands) {
        p.speed[1] = 0
        p.spin = p.spin.map((x) => x * 0.3)
        const d = unit([v[0] || luck.sign() * 0.4, 0, v[2] * 0.6 + luck.range(-0.25, 0.25)])
        p.fall = d
      }
      p.was = { place: p.place.slice(), turn: p.turn.slice() }
    }
    this.show('open')
    this.lay(1)
  }
  heal() {
    if (this.state === 'off') return
    this.show('off')
    this.v.uLine.value.fill(0)
    this.v.uBleed.value = 0
    this.pieces = []
    this.planes = []
    this.cuts = this.body.cuts = null
    this.drop()
  }

  update(dt) {
    if (this.state !== 'open' || !(dt > 0)) return
    this.left += Math.min(dt, 0.1)
    while (this.left >= STEP) {
      this.left -= STEP
      this.time += STEP
      for (const p of this.pieces) {
        p.was.place = p.place
        p.was.turn = p.turn
        for (const r of p.ropes) r.old = r.x
      }
      this.step(STEP)
      for (const p of this.pieces) if (p.ropes.length) this.swing(p, STEP)
    }
    this.v.uBleed.value = clamp((this.time + this.left) / 2.4)
    this.lay(this.left / STEP)
    this.char()
  }
  char() {
    const f = this.body.fire,
      front = f?.on ? f.u.uFire.value.x : -9,
      x = this.v.uChar.value
    this.lines.slice(0, BONES).forEach((l, k) => {
      x[k] = front > -9 ? smooth(-0.02, 0.16, front - f.way(...mix3(l.a, l.b, 0.5))) : 0
    })
  }
  lay(part) {
    for (let k = 1; k <= this.pieces.length; k++) {
      const p = this.pieces[k - 1],
        place = p.free ? mix3(p.was.place, p.place, part) : p.place,
        turn = p.free ? nlerp(p.was.turn, p.turn, part) : p.turn,
        at = sub(add(p.centre, place), rot(turn, p.centre))
      for (const s of [...this.sets, this.caps])
        for (const m of [s.near[k], s.far[k]])
          if (m?.visible) {
            m.position.set(...at)
            m.quaternion.set(...turn)
          }
    }
    this.limp(part)
  }
  step(h) {
    const P = this.pieces,
      grow = 0.72 + 0.28 * clamp(this.time / 0.5)
    for (const p of P) {
      if (!p.free || p.asleep) {
        p.X = add(p.centre, p.place)
        p.R = matrix(p.turn)
        if (!p.free) {
          p.speed = [0, 0, 0]
          p.spin = [0, 0, 0]
        }
        p.W = [0, 0, 0, 0, 0, 0]
        p.im = 0
        continue
      }
      p.speed = [p.speed[0], p.speed[1] - G * h, p.speed[2]]
      p.X = add(p.centre, p.place)
      p.R = matrix(p.turn)
      p.W = turned(p.R, p.inv)
      p.im = 1 / p.mass
      if (p.fall && this.time < 2.2) {
        const up = p.R[4]
        if (up > 0.62) {
          p.speed = mad(p.speed, p.fall, 1.1 * h)
          const s = 2.6 * h * Math.min(1, 0.35 + this.time)
          p.spin = add(p.spin, [p.fall[2] * s, 0, -p.fall[0] * s])
        }
      }
    }
    for (const p of P) {
      if (!p.B) p.B = p.balls.map(() => ({}))
      if (!p.set || p.im !== 0 || !p.free || grow < 1)
        p.balls.forEach((b, i) => {
          const q = p.B[i],
            r = (q.r = turnBy(p.R, b.r))
          q.x = p.X[0] + r[0]
          q.y = p.X[1] + r[1]
          q.z = p.X[2] + r[2]
          q.size = b.size * grow
        })
      p.set = grow >= 1
    }
    for (let i = 0; i < P.length; i++)
      for (let j = i + 1; j < P.length; j++) {
        const a = P[i],
          b = P[j]
        if ((a.im === 0 && b.im === 0) || len(sub(a.X, b.X)) > a.size + b.size) continue
        for (const s of a.B) {
          const ex = s.x - b.X[0],
            ey = s.y - b.X[1],
            ez = s.z - b.X[2],
            far = s.size + b.size
          if (ex * ex + ey * ey + ez * ez > far * far) continue
          for (const t of b.B) {
            const dx = t.x - s.x,
              dy = t.y - s.y,
              dz = t.z - s.z,
              both = s.size + t.size,
              l2 = dx * dx + dy * dy + dz * dz
            if (l2 >= both * both || l2 < 1e-10) continue
            const l = Math.sqrt(l2),
              deep = both - l,
              n = [dx / l, dy / l, dz / l],
              ra = mad(s.r, n, s.size),
              rb = mad(t.r, n, -t.size),
              rel = sub(add(b.speed, cross(b.spin, rb)), add(a.speed, cross(a.spin, ra))),
              vn = dot(rel, n)
            if (vn < -0.35) {
              for (const q of [a, b])
                if (q.asleep) {
                  q.asleep = false
                  q.rest = 0
                  q.R = matrix(q.turn)
                  q.W = turned(q.R, q.inv)
                  q.im = 1 / q.mass
                }
            }
            const hold = Math.min(1.2, deep * 12)
            if (vn < hold) {
              const ka = cross(ra, n),
                kb = cross(rb, n),
                k = a.im + b.im + dot(ka, sym(a.W, ka)) + dot(kb, sym(b.W, kb))
              if (k > 1e-9) {
                const J = (hold - vn) / k,
                  tx = mad(rel, n, -vn),
                  tl = len(tx),
                  jt = tl > 1e-4 ? -Math.min(J * 0.35, tl / (k * 2.5)) / tl : 0,
                  imp = mad(mad([0, 0, 0], n, J), tx, jt)
                kick(b, rb, imp, 1)
                kick(a, ra, imp, -1)
              }
            }
          }
        }
      }
    for (const p of P) {
      if (p.im === 0) continue
      let low = 0,
        hits = 0,
        hard = 0,
        tips = false
      for (let turn = 0; turn < 3; turn++)
        for (const q of p.points) {
          const y = p.X[1] + p.R[3] * q[0] + p.R[4] * q[1] + p.R[5] * q[2] - p.floor
          if (y > 0.002) continue
          const r = turnBy(p.R, q),
            v = add(p.speed, cross(p.spin, r)),
            a = cross(r, [0, 1, 0]),
            k = p.im + dot(a, sym(p.W, a)),
            want = v[1] < -1.1 ? -v[1] * 0.16 : 0
          if (turn === 0) {
            hits++
            low = Math.min(low, y)
            hard = Math.max(hard, -v[1])
          }
          if (v[1] < want) {
            const J = (want - v[1]) / k,
              t = [v[0], 0, v[2]],
              l = len(t),
              jt = l > 1e-5 ? -Math.min(J * 0.62, l / (k * 1.6)) / l : 0
            kick(p, r, [t[0] * jt, J, t[2] * jt], 1)
          }
        }
      if (hits) {
        const s = Math.exp(-h * (3.2 + 5 * clamp(this.time - 1.6)))
        p.spin = p.spin.map((x) => x * s)
        if (hard > 1.2 && this.time - p.touch > 0.12 && this.cuts?.land) {
          const at = p.at()
          this.cuts.land([at[0], p.floor, at[2]], hard, p)
        }
        p.touch = this.time
      }
      if (hits && p.tall && this.time > 0.25) {
        const a = turnBy(p.R, p.tall)
        if (Math.abs(a[1]) > 0.5) {
          const e = Math.sign(a[1]),
            l = Math.hypot(a[0], a[2]),
            [x, z] = l > 0.02 ? [(a[0] * e) / l, (a[2] * e) / l] : [1, 0]
          tips = true
          p.spin = add(p.spin, [z * 18 * h, 0, -x * 18 * h])
        }
      }
      p.speed = p.speed.map((x) => clamp(x, -14, 14))
      p.spin = p.spin.map((x) => clamp(x, -18, 18))
      p.place = mad(p.place, p.speed, h)
      if (low < -0.0008) p.place = [p.place[0], p.place[1] + Math.min(0.012, -low * 0.4), p.place[2]]
      const w = p.spin,
        q = p.turn,
        d = qmul([(w[0] * h) / 2, (w[1] * h) / 2, (w[2] * h) / 2, 0], q)
      p.turn = qunit([q[0] + d[0], q[1] + d[1], q[2] + d[2], q[3] + d[3]])
      if (hits && !tips && len(p.speed) < 0.09 && len(p.spin) < 0.45) {
        p.rest += h
        if (p.rest > 0.3) {
          p.asleep = true
          p.speed = [0, 0, 0]
          p.spin = [0, 0, 0]
        }
      } else p.rest = 0
    }
  }

  swing(p, h) {
    const X = add(p.centre, p.place),
      R = matrix(p.turn),
      T = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]
    let feet = 0
    for (const r of p.ropes) {
      const from = add(X, turnBy(R, sub(r.home[0], p.centre))),
        keep = Math.exp(-h * (r.kind === 'head' ? 5 : 1.4)),
        y = r.x.map((x, i) => {
          const v = r.v[i]
          return [x[0] + v[0] * keep * h, x[1] + (v[1] * keep - G * h) * h, x[2] + v[2] * keep * h]
        })
      for (let turn = 0; turn < 4; turn++) {
        let a = from
        y.forEach((_, i) => {
          let d = turnBy(T, unit(sub(y[i], a)))
          d = i === 0 ? this.limit(r, d) : this.bend(r, unit(turnBy(T, sub(y[0], from))), d)
          const to = add(
            a,
            turnBy(
              R,
              d.map((k) => k * r.long[i]),
            ),
          )
          if (i === 1) {
            const back = sub(y[1], to)
            y[0] = mad(y[0], back, 0.3)
          }
          y[i] = to
          a = y[i]
        })
        y.forEach((q, i) => {
          if (r.kind !== 'head' && !(i === 0 && r.limbs.length === 2))
            for (const b of p.B || []) {
              const dx = q[0] - b.x,
                dy = q[1] - b.y,
                dz = q[2] - b.z,
                need = b.size * 0.92 + r.thick[i] * 0.8,
                l2 = dx * dx + dy * dy + dz * dz
              if (l2 >= need * need || l2 < 1e-10) continue
              const k = need / Math.sqrt(l2)
              y[i] = q = [b.x + dx * k, b.y + dy * k, b.z + dz * k]
            }
          const low = p.floor + r.thick[i]
          if (q[1] < low) {
            const s = 0.45
            y[i] = [q[0] + (r.x[i][0] - q[0]) * s, low, q[2] + (r.x[i][2] - q[2]) * s]
            if (r.kind === 'leg' && i === r.thick.length - 1) feet++
          }
        })
      }
      let a = from
      y.forEach((q, i) => {
        y[i] = mad(a, unit(sub(q, a)), r.long[i])
        a = y[i]
      })
      r.v = y.map((q, i) => {
        const v = sub(q, r.x[i]).map((k) => k / h),
          l = len(v)
        return l > 9 ? v.map((k) => (k * 9) / l) : v
      })
      r.x = y
    }
    if (feet && p.R[4] > 0.5 && X[1] > 0.45)
      p.speed[1] += Math.min(1, feet / 8) * G * h * clamp(0.86 - this.time * 1.1, 0.3, 1)
  }
  limit(r, d) {
    if (r.kind === 'arm') return d
    const q = rot(qinv(r.base), d)
    if (r.kind === 'head') {
      if (q[1] < 0.62) {
        const l = Math.hypot(q[0], q[2]) || 1,
          k = Math.sqrt(1 - 0.62 * 0.62) / l
        return rot(r.base, [q[0] * k, 0.62, q[2] * k])
      }
      return d
    }
    const z = q[2] * r.side
    return unit(rot(r.base, [Math.max(q[0], -0.3), Math.min(q[1], 0.25), clamp(z, -0.18, 0.7) * r.side]))
  }
  bend(r, up, d) {
    const s = toward(r.ways[0], up),
      front = unit(sub(rot(s, r.front), mad([0, 0, 0], up, dot(rot(s, r.front), up)))),
      axis = cross(up, front),
      a = Math.max(dot(d, up), -0.72),
      f = Math.max(dot(d, front), 0.04),
      t = clamp(dot(d, axis), -0.16, 0.16)
    return unit(mad(mad(mad([0, 0, 0], up, a), front, f), axis, t))
  }
  limp(part) {
    const n = this.body.bones.length,
      T = this.now,
      D = this.data
    let any = false
    for (const p of this.pieces)
      for (const r of p.ropes) {
        if (!any) {
          T.set(D)
          any = true
        }
        const at = p.free ? mix3(p.was.place, p.place, part) : p.place,
          q = qinv(p.free ? nlerp(p.was.turn, p.turn, part) : p.turn),
          from = r.home[0],
          x = r.x.map((k, i) => add(rot(q, sub(mix3(r.old[i], k, part), add(p.centre, at))), p.centre))
        const s = toward(r.ways[0], unit(sub(x[0], from))),
          go = [[s, sub(from, rot(s, from))]]
        if (x.length > 1) {
          const e = toward(r.ways[1], rot(qinv(s), unit(sub(x[1], x[0])))),
            b = r.home[1],
            m = sub(b, rot(e, b))
          go.push([qmul(s, e), add(rot(s, m), go[0][1])])
        }
        for (let i = 0; i < n; i++) {
          const l = r.limbs.indexOf(this.limbs[i])
          if (l < 0) continue
          const [w, m] = go[l],
            o = (n + i) * 4
          T.set(qmul(w, [D[i * 4], D[i * 4 + 1], D[i * 4 + 2], D[i * 4 + 3]]), i * 4)
          T.set(add(rot(w, [D[o], D[o + 1], D[o + 2]]), m), o)
        }
      }
    if (any) this.tNow.needsUpdate = true
  }

  warm(on) {
    if (on) {
      if (this.state !== 'off') return
      this.build()
      const p = this.body.P[this.body.index.get('spine_02')]
      this.planes = [{ at: p, normal: [0, 1, 0] }]
      this.hold()
      this.find()
      this.caps.ranges[0] = [0, 3]
      this.show('warm')
    } else if (this.state === 'warm') this.heal()
  }
  reset() {
    this.heal()
  }
  dispose() {
    this.heal()
    if (!this.sets) return
    for (const s of [...this.sets, this.caps]) {
      s.mat.dispose()
      s.packed.dispose()
      s.dark.dispose()
      s.geo.dispose()
    }
    this.fans.material.dispose()
    this.fans.geometry.dispose()
    this.rows.dispose()
    this.columns.dispose()
    this.quad.geometry.dispose()
    this.tCut.dispose()
    this.tNow.dispose()
    this.root.removeFromParent()
    this.dark.removeFromParent()
    this.sets = null
  }
}

function toward(a, b) {
  const c = cross(a, b),
    w = 1 + dot(a, b)
  if (w < 1e-4) {
    const s = Math.abs(a[0]) < 0.8 ? unit(cross(a, [1, 0, 0])) : unit(cross(a, [0, 1, 0]))
    return [s[0], s[1], s[2], 0]
  }
  return qunit([c[0], c[1], c[2], w])
}
const matrix = ([x, y, z, w]) => [
  1 - 2 * (y * y + z * z),
  2 * (x * y - z * w),
  2 * (x * z + y * w),
  2 * (x * y + z * w),
  1 - 2 * (x * x + z * z),
  2 * (y * z - x * w),
  2 * (x * z - y * w),
  2 * (y * z + x * w),
  1 - 2 * (x * x + y * y),
]
const turnBy = (R, v) => [
  R[0] * v[0] + R[1] * v[1] + R[2] * v[2],
  R[3] * v[0] + R[4] * v[1] + R[5] * v[2],
  R[6] * v[0] + R[7] * v[1] + R[8] * v[2],
]
const sym = (m, v) => [
  m[0] * v[0] + m[3] * v[1] + m[4] * v[2],
  m[3] * v[0] + m[1] * v[1] + m[5] * v[2],
  m[4] * v[0] + m[5] * v[1] + m[2] * v[2],
]
const kick = (p, r, j, s) => {
  if (p.im === 0) return
  p.speed = mad(p.speed, j, p.im * s)
  p.spin = mad(p.spin, sym(p.W, cross(r, j)), s)
}
function inverse([a, b, c, d, e, f]) {
  const A = b * c - f * f,
    B = e * f - d * c,
    C = d * f - b * e,
    det = a * A + d * B + e * C,
    k = Math.abs(det) > 1e-18 ? 1 / det : 0
  return [A * k, (a * c - e * e) * k, (a * b - d * d) * k, B * k, C * k, (d * e - a * f) * k]
}
function turned(R, m) {
  const row = (i) => sym(m, [R[i], R[i + 1], R[i + 2]]),
    a = row(0),
    b = row(3),
    c = row(6),
    at = (r, i) => r[0] * R[i] + r[1] * R[i + 1] + r[2] * R[i + 2]
  return [at(a, 0), at(b, 3), at(c, 6), at(a, 3), at(a, 6), at(b, 6)]
}
