import type { FxMesh } from './uniforms.ts'
import type { Warp } from './warp.ts'
import type { Group } from 'three'
import * as THREE from 'three'
import { chance } from '../math.ts'
import { HEAD } from './glsl.ts'
import { layer, quad } from './pool.ts'
import { GILT } from './foresight-glass.ts'

export const SHADOW = 2.6
const REACH = 15

const VERT =
  HEAD +
  `
in vec2 at; uniform vec4 uAt, uLook; uniform float uWide;
out vec2 vAt; flat out vec3 vEye, vRight, vUp, vBack, vAxis; flat out float vFar;
void main() {
  vec3 back = normalize(cameraPosition - uAt.xyz);
  vec3 right = normalize(cross(vec3(0., 1., 0.), back) + vec3(1e-5, 0., 0.)), up = cross(back, right);
  float c = cos(uLook.x), s = sin(uLook.x);
  vec3 lean = up * c + right * s;
  vAxis = normalize(lean * cos(uLook.y) + back * sin(uLook.y));
  vRight = right; vUp = up; vBack = back;
  vFar = length(cameraPosition - uAt.xyz) / uAt.w;
  vEye = back * vFar;
  vAt = at * uWide;
  vec3 p = uAt.xyz + (right * vAt.x + up * vAt.y) * uAt.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`

const FRAG =
  HEAD +
  GILT +
  `
uniform sampler2D tGrain; uniform vec4 uAt, uLook, uGlow;
in vec2 vAt; flat in vec3 vEye, vRight, vUp, vBack, vAxis; flat in float vFar; out vec4 o;
const float IN = 2.5, OUT = 11.5;
vec3 hot(float h) {
  vec3 c = mix(vec3(.32, .05, .008), vec3(1., .36, .07), smoothstep(.0, .35, h));
  c = mix(c, vec3(1., .66, .28), smoothstep(.3, .75, h));
  c = mix(c, vec3(1., .9, .74), smoothstep(.7, 1.3, h));
  return mix(c, vec3(1., .97, .93), smoothstep(1.3, 2.2, h));
}
float grain(float r, float a, float spin) {
  float lr = log(r);
  vec2 q = vec2(a / 6.2832 + spin + lr * .8, lr * 1.3);
  float broad = textureLod(tGrain, q, 0.).r;
  float fine = textureLod(tGrain, q * vec2(2., 2.3) + .37 + broad * .08, 0.).g;
  float thread = textureLod(tGrain, vec2(q.x * 2. + .11, lr * 3.2 + broad * .15), 0.).b;
  return broad * .55 + fine * .32 + thread * .22;
}
vec4 disc(vec3 p, vec3 d, vec3 e1, vec3 e2, float order) {
  float r = length(p);
  if (r < IN * .9 || r > OUT) return vec4(0.);
  float a = atan(dot(p, e2), dot(p, e1));
  float w = 1.9 / pow(r / IN, 1.5);
  float t = uGlow.x * .35, f0 = fract(t), f1 = fract(t + .5), k = abs(f0 * 2. - 1.);
  float g = mix(grain(r, a, -f0 * w), grain(r, a + 2.1, -f1 * w), k);
  g = clamp((g - .54) * (1. + .6 * (1. - abs(k * 2. - 1.))) + .54, 0., 1.2);
  float u = (r - IN) / (OUT - IN);
  float edge = smoothstep(IN * .92, IN * 1.15, r) * (1. - smoothstep(.1 + .3 * g, .95, u + (g - .55) * .6));
  float dens = clamp((g - .22) * 1.7, 0., 1.4) * edge;
  float heat = pow(IN / max(r, IN), 1.8);
  vec3 flow = normalize(cross(vAxis, p));
  float beam = 1. + .5 * dot(flow, -d) * (.4 + heat);
  float e = dens * (.22 + 2.8 * heat) * beam * beam * uGlow.y * order;
  float cover = clamp(dens * (.5 + .7 * heat), 0., .95) * order;
  return vec4(hot(.1 + heat * 1.05 * beam + (g - .5) * .6) * e, cover);
}
void main() {
  float b = length(vAt), px = max(fwidth(vAt.x), 1e-3);
  if (b > ${REACH}.) discard;
  vec3 d = normalize(-vEye + vRight * vAt.x + vUp * vAt.y);
  float impact = length(cross(vEye, d));
  vec3 col = vec3(0.); float left = 1.;
  vec3 e1 = normalize(cross(vAxis, vBack) + vRight * 1e-3), e2 = cross(vAxis, e1);
  if (impact < ${REACH}.) {
    float span = sqrt(max(${REACH}. * ${REACH}. - impact * impact, 0.));
    vec3 p = vEye + d * max(dot(-vEye, d) - span, 0.);
    vec3 hv = cross(p, d); float h2 = dot(hv, hv);
    float side = dot(p, vAxis), order = 1.;
    for (int i = 0; i < STEPS; i++) {
      float r = length(p);
      if (r < 1.) break;
      if (r > ${REACH}.5 && dot(p, d) > 0.) break;
      float dt = clamp(r * STEP, .06, 3.);
      vec3 acc = -1.5 * h2 * p / (r * r * r * r * r);
      vec3 nd = d + acc * dt;
      vec3 np = p + nd * dt;
      float ns = dot(np, vAxis);
      if (ns * side < 0.) {
        vec3 q = mix(p, np, side / (side - ns));
        vec4 m = disc(q, normalize(nd), e1, e2, order);
        if (length(q) > IN) order *= .7;
        col += m.rgb * left; left *= 1. - m.a;
        if (left < .02) break;
      }
      float shell = exp(-abs(ns) / (.25 + r * .07)) * smoothstep(IN, IN * 1.6, r) * (1. - smoothstep(5., 12., r));
      col += vec3(1., .55, .2) * shell * dt * .008 * left * uGlow.y;
      p = np; d = nd; side = ns;
    }
    float ring = exp(-abs(impact - ${SHADOW.toFixed(2)}) / max(.05, px * .8));
    col += vec3(1., .82, .55) * ring * .8 * left * uGlow.y;
  }
  float core = 1. - smoothstep(${SHADOW.toFixed(2)} - px, ${SHADOW.toFixed(2)} + px, impact);
  float cover = 1. - left * (1. - core);
  float fade = 1. - smoothstep(${REACH - 4}., ${REACH}., b);
  float halo = exp(-max(b - 2.6, 0.) * .6) * (1. - core) * .04 * uGlow.y;
  col = tame(col, 1.6, 4.) + vec3(1., .6, .28) * halo;
  float shade = (1. - smoothstep(2.5, 11., b)) * uGlow.w;
  cover = max(cover, shade * fade);
  o = vec4(col * fade * uGlow.z, cover * mix(fade, 1., core) * uGlow.z);
}`

const VEIL_VERT =
  HEAD +
  `
in vec2 at; uniform vec4 uVeil, uBack; out vec2 vAt, vBack; out float vHigh;
void main() {
  vec3 back = normalize(vec3(cameraPosition.x - uVeil.x, 0., cameraPosition.z - uVeil.z) + vec3(0., 0., 1e-4));
  vec3 right = vec3(back.z, 0., -back.x);
  vAt = at * 40.;
  vec3 p = uVeil.xyz + right * vAt.x + vec3(0., vAt.y, 0.);
  vHigh = p.y;
  vec3 ray = uBack.xyz - cameraPosition;
  vec3 hit = cameraPosition + ray * (dot(uVeil.xyz - cameraPosition, back) / min(dot(ray, back), -1e-3)) - uVeil.xyz;
  vBack = vAt - vec2(dot(hit, right), hit.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const VEIL =
  HEAD +
  `
uniform vec4 uVeil, uBack; in vec2 vAt, vBack; in float vHigh; out vec4 o;
void main() {
  float r = length(vAt), k = uVeil.w * smoothstep(0., 1.2, vHigh);
  float g = dot(vBack, vBack), lit = uBack.w;
  vec3 glow = (vec3(1., .62, .3) * exp(-g * 2.2) * .5 + vec3(1., .85, .65) * exp(-g * 12.) * .5) * lit;
  k = max(k, min(lit * 2., .9));
  o = vec4(vec3(.02, .011, .004) * exp(-r * .45) * k + glow, k * (.8 + .2 * smoothstep(1., 6., r)));
}`

const LENS_VERT =
  HEAD +
  `
in vec2 at; uniform vec4 uAt, uLens; out vec2 vAt, vUv; flat out vec4 vBig; flat out float vFar;
void main() {
  vec4 mv = viewMatrix * vec4(uAt.xyz, 1.); float far = max(-mv.z, .1), s = uAt.w * 14.;
  vAt = at * 14.; vFar = far;
  vBig = vec4(vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * .5 * uAt.w / far / .14, projectionMatrix[2][2], projectionMatrix[3][2]);
  mv.xy += at * s; gl_Position = projectionMatrix * mv; vUv = gl_Position.xy / max(gl_Position.w, 1e-4) * .5 + .5;
}`
const LENS_FRAG =
  HEAD +
  `
uniform highp sampler2D tDeep; uniform float uDeep; uniform vec4 uLens;
in vec2 vAt, vUv; flat in vec4 vBig; flat in float vFar; out vec4 o;
float away(vec2 uv) { return vBig.w / min(texture(tDeep, uv).r * 2. - 1. + vBig.z, -1e-6); }
void main() {
  float b = length(vAt); if (b > 14.) discard;
  vec2 d = vAt / max(b, 1e-3);
  float k = (1. - smoothstep(7., 14., b)) * smoothstep(4., 8., b);
  vec2 f = -d * min(7. / max(b, 2.6), 2.) + vec2(-d.y, d.x) * uLens.y * 3. / max(b, 2.6);
  f *= vBig.xy * k * uLens.x; f /= max(1., length(f) * 2.05);
  float a = k;
  if (uDeep > .5) a *= smoothstep(.3, 1.2, min(away(vUv), away(vUv + f * .14)) - vFar);
  o = vec4(.5 + f, .5, a);
}`

function grains(): THREE.DataTexture {
  const n = 256,
    r = chance(2718),
    data = new Uint8Array(n * n * 4)
  const field = (cells: [number, number][]) => {
    const out = new Float32Array(n * n)
    let amp = 1,
      sum = 0
    for (const [cx, cy] of cells) {
      const g = Float32Array.from({ length: cx * cy }, () => r())
      for (let y = 0; y < n; y++) {
        const fy = (y / n) * cy,
          j = Math.floor(fy),
          v = fy - j,
          sv = v * v * (3 - 2 * v)
        for (let x = 0; x < n; x++) {
          const fx = (x / n) * cx,
            i = Math.floor(fx),
            u = fx - i,
            su = u * u * (3 - 2 * u),
            at = (a: number, b: number) => g[(b % cy) * cx + (a % cx)],
            top = at(i, j) + (at(i + 1, j) - at(i, j)) * su,
            low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * su
          out[y * n + x] += (top + (low - top) * sv) * amp
        }
      }
      sum += amp
      amp *= 0.55
    }
    return out.map((v) => Math.min(1, Math.max(0, (v / sum - 0.5) * 1.8 + 0.5)))
  }
  const layers = [
    field([
      [4, 4],
      [8, 8],
      [16, 16],
      [32, 32],
    ]),
    field([
      [6, 12],
      [12, 24],
      [24, 48],
      [48, 96],
    ]),
    field([
      [3, 32],
      [6, 64],
      [12, 128],
    ]),
  ]
  for (let i = 0; i < n * n; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = layers[c][i] * 255
    data[i * 4 + 3] = 255
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

export class Well {
  readonly u = {
    uAt: { value: new THREE.Vector4(0, 0, 0, 0.1) },
    uLook: { value: new THREE.Vector4(0.3, 0.16, 0, 0) },
    uGlow: { value: new THREE.Vector4(0, 1, 1, 0.3) },
    uWide: { value: REACH },
    uVeil: { value: new THREE.Vector4() },
    uBack: { value: new THREE.Vector4() },
    uLens: { value: new THREE.Vector4() },
    tGrain: { value: null as THREE.DataTexture | null },
  }
  private readonly meshes: FxMesh[]
  private readonly veil: FxMesh
  private readonly drawn = new Set<FxMesh>()
  constructor(group: Group, warp: Warp, low: boolean) {
    const base = quad(),
      make = (material: THREE.ShaderMaterial, name: string, order: number, into: Group) => {
        material.forceSinglePass = true
        const m = new THREE.Mesh(base, material)
        m.frustumCulled = false
        m.matrixAutoUpdate = false
        m.renderOrder = order
        m.name = name
        m.visible = false
        m.onAfterRender = () => {
          this.drawn.add(m)
        }
        into.add(m)
        return m
      }
    const body = make(
      layer({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: this.u,
        defines: low ? { STEPS: 44, STEP: '.2' } : { STEPS: 72, STEP: '.12' },
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        premultipliedAlpha: false,
      }),
      'fx foresight well',
      8,
      group,
    )
    this.veil = make(
      layer({
        vertexShader: VEIL_VERT,
        fragmentShader: VEIL,
        uniforms: this.u,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        premultipliedAlpha: false,
      }),
      'fx foresight veil',
      7,
      group,
    )
    this.veil.layers.set(3)
    const lens = make(
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: LENS_VERT,
        fragmentShader: LENS_FRAG,
        uniforms: { uAt: this.u.uAt, uLens: this.u.uLens, tDeep: warp.u.tDeep, uDeep: warp.u.uDeep },
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
      'fx foresight lens',
      1,
      warp.group,
    )
    this.meshes = [body, lens]
  }
  get ready(): boolean {
    return this.drawn.size === 3
  }
  show(on: boolean): void {
    if (on) this.u.tGrain.value ||= grains()
    for (const m of this.meshes) m.visible = on
  }
  dim(x: number, y: number, z: number, k: number): void {
    this.u.uVeil.value.set(x, y, z, k)
    this.veil.visible = k > 0.005
  }
  dispose(): void {
    this.meshes[0].geometry.dispose()
    for (const m of [...this.meshes, this.veil]) {
      m.material.dispose()
      m.removeFromParent()
    }
    this.u.tGrain.value?.dispose()
  }
}
