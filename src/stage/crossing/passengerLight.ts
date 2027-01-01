import * as T from 'three'
import { cabinGlsl } from './cabinLight.ts'
import type { CabinUniforms } from './cabinLight.ts'
import { FACES } from './passengerRig.ts'
import type { Model } from './passengerRig.ts'

const MORPH_ROW = 2048

const skinning = `
uniform highp sampler2D poses;
uniform highp sampler2D shapes;
uniform float morphScale;
uniform int extraAt;
uniform vec4 torso;
in vec4 facing, along, bones, weights, extra;
in float slot, row;
vec4 poseAt(int x, int r) { return texelFetch(poses, ivec2(x, r), 0); }
mat3x4 bind(int r) {
  mat3x4 m = mat3x4(0.);
  for (int i = 0; i < 4; i++) {
    if (weights[i] <= 0.) continue;
    int x = int(bones[i] + .5) * 4;
    m[0] += weights[i] * poseAt(x, r);
    m[1] += weights[i] * poseAt(x + 1, r);
    m[2] += weights[i] * poseAt(x + 2, r);
  }
  return m;
}
vec3 shaped(int r, vec4 f0, vec4 f1) {
  vec3 p = position;
  int s = int(slot + .5) - 1;
  if (s >= 0) {
    float w[8] = float[8](f0.x, f0.y, f0.z, f0.w, f1.x, f1.y, f1.z, 0.);
    for (int k = 0; k < ${FACES.length}; k++) {
      if (w[k] < .004) continue;
      int i = s * ${FACES.length} + k;
      p += (texelFetch(shapes, ivec2(i % ${MORPH_ROW}, i / ${MORPH_ROW}), 0).xyz * 2. - 1.) * (w[k] * morphScale);
    }
  }
  float chest = smoothstep(torso.x, torso.y, p.y) * (1. - smoothstep(torso.y + .08, torso.y + .2, p.y)) * (1. - smoothstep(.16, .24, abs(p.x)));
  return p + facing.xyz * (chest * f1.w * .0045);
}
`

const vertexShader = `${skinning}
out vec2 atlas;
out vec3 cabin, bent, across;
out vec2 more;
flat out float kind, sign_;
flat out vec3 dye;
flat out vec3 headUp;
flat out int seatRow;
void main() {
  int r = int(row + .5);
  seatRow = r;
  vec4 f0 = poseAt(extraAt, r), f1 = poseAt(extraAt + 1, r);
  dye = poseAt(extraAt + 2, r).rgb;
  mat3x4 m = bind(r);
  vec3 p = shaped(r, f0, f1);
  cabin = vec4(p, 1.) * m;
  bent = vec4(facing.xyz, 0.) * m;
  across = vec4(along.xyz, 0.) * m;
  sign_ = along.w;
  kind = floor(facing.w * 127. + .5);
  atlas = uv;
  more = extra.xy;
  headUp = vec3(poseAt(20, r).y, poseAt(21, r).y, poseAt(22, r).y);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(cabin, 1.);
}`

const fragmentShader = (taps: number) => `${cabinGlsl(taps)}
uniform sampler2D colourMap, reliefMap, finishMap, strands;
uniform vec3 locks, origin;
uniform vec4 hat, hatUp;
uniform highp sampler2D poses;
in vec2 atlas;
in vec3 cabin, bent, across;
in vec2 more;
flat in float kind, sign_;
flat in vec3 dye;
flat in vec3 headUp;
flat in int seatRow;
out vec4 pixel;

float sat(float x) { return clamp(x, 0., 1.); }
vec3 safe(vec3 v) { return v / max(length(v), 1e-5); }
float ggx(vec3 n, vec3 v, vec3 l, float rough, float f0) {
  vec3 h = safe(v + l);
  float a = max(rough * rough, .002), a2 = a * a;
  float nh = sat(dot(n, h)), nv = max(dot(n, v), 1e-3), nl = sat(dot(n, l));
  float d = nh * nh * (a2 - 1.) + 1.;
  float D = a2 / (3.14159 * d * d);
  float k = a * .5;
  float G = .25 / ((nv * (1. - k) + k) * (nl * (1. - k) + k));
  float F = f0 + (1. - f0) * pow(1. - sat(dot(v, h)), 5.);
  return D * G * F * nl;
}
vec3 around(vec3 p, vec3 r, float rough) {
  vec3 c = cabinCell(p);
  vec3 soft = cabinSky(c, r) * cabinMix.x * blue + cabinBounce(c, r) * cabinMix.y * sunlight;
  float open = cabinWindow(p, r, .05 + rough * .9);
  vec3 outside = mix(vec3(.62, .5, .4), vec3(.62, .78, 1.05), smoothstep(-.15, .25, r.y)) * 1.5 * blue;
  return mix(soft * .8 + outside * open, soft, smoothstep(.25, .8, rough));
}
vec3 toRest(vec3 w) {
  vec4 a = texelFetch(poses, ivec2(20, seatRow), 0), b = texelFetch(poses, ivec2(21, seatRow), 0), c = texelFetch(poses, ivec2(22, seatRow), 0);
  mat3 R = transpose(mat3(a.xyz, b.xyz, c.xyz));
  return transpose(R) * (w - vec3(a.w, b.w, c.w)) / dot(a.xyz, a.xyz);
}
float brim(vec3 p, vec3 dir) {
  if (hat.w <= 0.) return 1.;
  vec3 o = toRest(p), e = toRest(p + dir) - o;
  float h = dot(o - hat.xyz, hatUp.xyz), rise = dot(e, hatUp.xyz);
  if (h > -.004 || rise < .05) return 1.;
  vec3 q = o - e * (h / rise) - hat.xyz;
  float r = length(vec2(q.x / hatUp.w, q.z / hat.w));
  return smoothstep(.8, 1.15, r);
}

void main() {
  int id = int(kind + .5);
  vec3 V = safe(cameraPosition - origin - cabin);
  vec3 N = safe(bent);
  vec3 L = cabinL;
  float alpha = 1.;
  vec3 albedo;
  float ao = 1., rough = .6, metal = 0.;
  vec3 n = N;
  vec3 Tn = safe(across - N * dot(N, across));
  vec3 B = cross(N, Tn) * sign_;
  float shift = 0.;
  if (id == 4) {
    vec2 s = texture(strands, atlas).rg;
    alpha = s.g * more.y;
    float mean = texture(strands, atlas, 4.).r;
    shift = clamp(s.r / max(mean, .02) - 1., -.6, .6) * .2;
    float tone = s.r * 2.;
#ifdef VEIL
    if (alpha < .03) discard;
    alpha = sat(alpha * 1.5);
#else
    alpha *= 1. + .25 * max(0., log2(max(length(fwidth(atlas)) * 2048., 1.)));
    if (alpha < .42) discard;
    alpha = 1.;
#endif
    albedo = locks * tone;
    ao = sat(more.x * 1.25);
    rough = .5;
  } else {
    if (!gl_FrontFacing) { N = -N; B = -B; }
    albedo = texture(colourMap, atlas).rgb;
    vec3 orm = texture(finishMap, atlas).rgb;
    vec3 t = texture(reliefMap, atlas).xyz * 2. - 1.;
    ao = orm.r; rough = orm.g; metal = id == 6 ? 1. : 0.;
    float len = clamp(length(t) + .008, .5, 1.);
    rough = min(1., sqrt(sqrt(rough * rough * rough * rough + (1. - len) / len)));
    n = safe(mat3(Tn, B, N) * t);
    if (id == 1 || id == 2) albedo *= mix(vec3(1.), dye, orm.b * step(.5, atlas.x) * step(atlas.y, .5));
  }
  float through = cabinThrough(cabin);
  float shade = through > 0. ? cabinCast(cabin + N * (id == 4 ? .012 : .004), id == 4 ? 3. : 2.2) : 0.;
  float lit = through * shade;
  vec3 sun = cabinKey * sunlight * cabinMix.z;
  float over = brim(cabin, vec3(0., 1., .35));
  float open = mix(.55, 1., over);
  vec3 fill = cabinFill(cabin, n) * open;
  float nv = sat(dot(n, V));
  float nl = dot(n, L);
  vec3 R = reflect(-V, n);
  vec3 col;

  if (id == 0) {
    vec3 w = vec3(.16, .06, .035);
    vec3 d = vec3(dot(safe(mix(n, N, .6)), L), dot(safe(mix(n, N, .25)), L), nl);
    vec3 soft = 1. - pow(vec3(1. - lit), vec3(1.35, 1.08, 1.));
    vec3 diff = clamp((d + w) / ((1. + w) * (1. + w)), 0., 1.) * soft;
    float thin = more.x * more.x;
    float back = pow(sat(dot(V, -safe(L + N * .3))), 4.) * .55 + .16 * sat(-dot(N, L));
    vec3 amb = pow(vec3(ao), vec3(.8, 1., 1.1));
    col = albedo * (sun * diff / 3.14159 + fill * amb);
    col += sun * through * back * thin * vec3(.4, .07, .032) * .64;
    float oily = 1. - smoothstep(.44, .68, rough);
    float graze = 1. - .6 * pow(1. - nv, 2.5);
    float sp = ggx(n, V, L, min(rough * 1.12, 1.), .028) * .66 + ggx(n, V, L, max(rough * .62, .16), .028) * (.05 + .35 * oily);
    col += sun * lit * sp * graze * mix(.25, 1., ao);
    float F = .028 + .5 * pow(1. - nv, 5.);
    col += around(cabin, R, rough) * F * .7 * ao * graze;
    col += fill * albedo * .25 * pow(1. - nv, 3.) * ao;
  } else if (id == 3) {
    float lid = 1. - smoothstep(-.15, .6, dot(N, safe(headUp)));
    float occ = mix(.25, 1., lid);
    float white = smoothstep(.15, .4, dot(albedo, vec3(.33)));
    vec3 ball = albedo * mix(vec3(1.), vec3(.68, .62, .58), white);
    col = ball * .85 * occ * (sun * lit * sat(nl * .8 + .2) / 3.14159 * .8 + fill);
    vec3 Rc = reflect(-V, N);
    float F = .03 + .97 * pow(1. - sat(dot(N, V)), 5.);
    col += around(cabin, Rc, .02) * F * 2.2 * occ;
    col += sun * lit * min(ggx(N, V, L, .12, .03), 6.) * .5;
  } else if (id == 4) {
    vec3 S = safe(B);
    vec3 H = safe(L + V);
    float wrap = sat((nl + .35) / 1.35);
    col = albedo * (sun * lit * wrap / 3.14159 + fill * ao);
    vec3 a = safe(S + N * (.09 + shift)), b = safe(S + N * (-.15 + shift * 1.4));
    float da = dot(a, H), db = dot(b, H);
    float edge = sat(nl * 1.8 + .25) * ao * ao;
    col += sun * lit * edge * (vec3(.011) * exp(-da * da / .016) + albedo * .5 * exp(-db * db / .06));
    col += fill * ao * ao * .03 * pow(1. - nv, 2.);
    col += sun * lit * albedo * .25 * pow(sat(dot(V, -L)), 3.);
  } else if (id == 5) {
    col = albedo * (sun * lit * sat(nl) * .15 / 3.14159 + fill * .45);
  } else {
    vec3 base = albedo * (1. - metal);
    float diff = sat(nl);
    vec3 amb = fill * ao;
    if (id == 1 || id == 7) {
      diff = sat((nl + .2) / 1.2);
      float sheen = pow(1. - nv, id == 7 ? 2.5 : 3.5);
      vec3 fuzz = mix(albedo, vec3(dot(albedo, vec3(.33))), .5) * 1.6 + .025;
      col = base * (sun * lit * diff / 3.14159 + amb);
      col += fuzz * sheen * (sun * lit * sat(nl + .4) * .22 + amb * 1.4);
      col += sun * lit * ggx(n, V, L, max(rough, .55), .03) * .5;
    } else {
      col = base * (sun * lit * diff / 3.14159 + amb);
      vec3 f0 = mix(vec3(.045), albedo, metal);
      float r = max(rough, .2);
      col += sun * lit * ggx(n, V, L, r, .045) * mix(vec3(1.), albedo / .045 * .6, metal) * (id == 6 ? .25 : 1.);
      vec3 F = f0 + (max(vec3(1. - r), f0) - f0) * pow(1. - nv, 5.);
      col += around(cabin, R, r) * F * ao;
    }
  }
  pixel = vec4(max(col, 0.) * gain, alpha);
}`

const castVertex = `${skinning}
out vec2 atlas;
flat out float kind;
out float cover;
void main() {
  int r = int(row + .5);
  mat3x4 m = bind(r);
  atlas = uv;
  kind = floor(facing.w * 127. + .5);
  cover = extra.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(vec4(position, 1.) * m, 1.);
}`
const castFragment = `#include <packing>
uniform sampler2D strands;
in vec2 atlas;
flat in float kind;
in float cover;
out vec4 pixel;
void main() {
  if (kind > 3.5 && kind < 4.5 && texture(strands, atlas, 2.).g * cover < .6) discard;
  pixel = vec4(packDepthToRGB(gl_FragCoord.z), 1.);
}`

export interface Skin {
  colour: T.Texture
  relief: T.Texture
  finish: T.Texture
}

export interface Shared {
  [name: string]: T.IUniform
  poses: T.IUniform<T.Texture>
  strands: T.IUniform<T.Texture>
  extraAt: T.IUniform<number>
  origin: T.IUniform<T.Vector3>
}

export function shapeTexture(model: Model): T.DataTexture {
  const { morph, moving } = model.mesh
  const texels = Math.max(1, moving * FACES.length)
  const rows = Math.ceil(texels / MORPH_ROW)
  const px = new Uint8Array(MORPH_ROW * rows * 4).fill(128)
  for (let i = 0; i < morph.length; i++) px[i] = Math.round(((Math.max(-127, morph[i]) / 127) * 0.5 + 0.5) * 255)
  const t = new T.DataTexture(px, MORPH_ROW, rows, T.RGBAFormat, T.UnsignedByteType)
  t.needsUpdate = true
  return t
}

interface Looks {
  solid: T.ShaderMaterial
  veil: T.ShaderMaterial
  cast: T.ShaderMaterial
}

export function passengerLight(
  model: Model,
  skin: Skin,
  shapes: T.Texture,
  shared: Shared,
  cabin: CabinUniforms,
  low: boolean,
): Looks {
  const h = model.hat
  const own = {
    ...shared,
    shapes: { value: shapes },
    morphScale: { value: model.mesh.morphScale },
    torso: { value: new T.Vector4(model.joints[1].y, model.joints[3].y + 0.04, 0, 0) },
  }
  const uniforms = {
    ...cabin,
    ...own,
    colourMap: { value: skin.colour },
    reliefMap: { value: skin.relief },
    finishMap: { value: skin.finish },
    locks: { value: new T.Vector3().fromArray(model.hair) },
    hat: { value: h ? new T.Vector4(h.centre[0], h.centre[1], h.centre[2], h.radii[1] + h.radii[2]) : new T.Vector4() },
    hatUp: { value: h ? new T.Vector4(h.up[0], h.up[1], h.up[2], h.radii[0] + h.radii[2]) : new T.Vector4(0, 1, 0, 1) },
  }
  const frag = fragmentShader(low ? 4 : 10)
  const make = (o: T.ShaderMaterialParameters) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: frag,
      glslVersion: T.GLSL3,
      uniforms,
      side: T.DoubleSide,
      ...o,
    })
  return {
    solid: make({}),
    veil: make({ defines: { VEIL: 1 }, transparent: true, depthWrite: false, depthFunc: T.LessDepth }),
    cast: new T.ShaderMaterial({
      vertexShader: castVertex,
      fragmentShader: castFragment,
      glslVersion: T.GLSL3,
      uniforms: own,
      side: T.DoubleSide,
    }),
  }
}
