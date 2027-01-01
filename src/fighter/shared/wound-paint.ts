import * as THREE from 'three'
import type { Skin } from './wound-surface.ts'
import { arrayLike } from './arrays.ts'
import { NOISE } from './glsl.ts'

export const BLUR = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
]
const STAMP = {
  vertex: `attribute vec2 wear, shift; uniform float uTexel; varying vec3 vP, vN; varying float vOut;
void main() { vP = position; vN = normal; vOut = dot(shift, shift); gl_Position = vec4((wear + shift * uTexel * 1.6) * 2. - 1., 0., 1.); }`,
  fragment: `uniform sampler2D tCover; uniform vec3 uAt, uN, uT; uniform vec4 uAmp; uniform float uR, uSeed; uniform int uKind; varying vec3 vP, vN; varying float vOut;
${NOISE}
float fbm(vec3 p) { return noise3(p) * .55 + noise3(p * 2.3 + 7.) * .3 + noise3(p * 5.1 + 3.) * .15; }
void main() {
  if (vOut > .5 && texelFetch(tCover, ivec2(gl_FragCoord.xy), 0).r > .5) discard;
  if (uKind == 9) { gl_FragColor = vec4(1.); return; }
  vec3 q = vP - uAt, B = cross(uN, uT); vec2 p = vec2(dot(q, uT), dot(q, B)); float z = dot(q, uN), R = uR, turned = dot(vN, uN); vec3 s = vP + uSeed;
  if (turned < -.2 || abs(z) > R * 1.4) discard;
  float edge = smoothstep(-.2, .25, turned), n = fbm(s * 42.); vec4 c = vec4(0.);
  if (uKind == 0) {
    float d = length(vec3(p.x * .9, p.y * 1.12, z * .7)) / R + (n - .5) * .55, dots = smoothstep(.76, .86, noise3(s * 560.)) * smoothstep(.45, .62, noise3(s * 60. + 9.)) * smoothstep(1.3, .6, d) * smoothstep(.2, .7, d), m = fbm(s * 95. + 3.); c.r = max(smoothstep(1.05, .1, d) * (.62 + .62 * m), dots * .5);
  } else if (uKind == 1) {
    float x = p.x / R, off = (fbm(vec3(p.x * 130., uSeed, 1.)) - .5) * .0055 + (noise3(vec3(p.x * 700., uSeed, 5.)) - .5) * .0007, open = max(0., 1. - x * x), w = .00035 + .0013 * open, y = abs(p.y - off), in1 = step(x * x, 1.);
    c.g = smoothstep(w + .0011, w * .35, y) * in1; float soak = smoothstep(w * 2.2 + .0034 * n * n, w * .8, y) * smoothstep(1.02, .85, abs(x)); c.b = soak * (.45 + .5 * n); c.a = soak; c.r = smoothstep(.010, .002, y) * smoothstep(1.2, .8, abs(x)) * .55;
  } else if (uKind == 2) {
    float d = length(p / vec2(R, R * .55)) + (n - .5) * .5, area = smoothstep(1., .45, d), l = noise3(vec3(p.x * 30., p.y * 620., uSeed)), m = noise3(vec3(p.x * 70., p.y * 1500., uSeed + 4.)); float s1 = smoothstep(.56, .74, l) * area; c.g = s1 * .42 + smoothstep(.62, .8, m) * area * .22; c.r = area * .62;
    c.b = smoothstep(.72, .86, noise3(s * 430.)) * s1 * .7; c.a = c.b;
  } else if (uKind == 3) {
    float best = 0.; for (int k = 0; k < 2; k++) { float g = k == 0 ? .0100 : .0045; vec2 id = floor(p / g); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 o = id + vec2(i, j); float a = hash1(vec3(o, uSeed + float(k) * 9.)), b = hash1(vec3(o.yx, uSeed + 3.)), e = hash1(vec3(o + 5., uSeed + 6.)); vec2 at = (o + .2 + .6 * vec2(b, e)) * g; float far = length(at) / R; if (a < .80 + .18 * far) continue;
      vec2 way = at / max(length(at), 1e-4), r = p - at; float along = dot(r, way), across = dot(r, vec2(-way.y, way.x)), size = g * (.05 + .26 * b * b * e * e + .05 * b), v = length(vec2(along / (1. + 1.6 * far), across)) / size; best = max(best, smoothstep(1.15, .75, v)); } }
    c.b = best * .85; c.a = best;
  } else if (uKind == 4) {
    float d = length(vec3(p.x, p.y * (p.y > 0. ? 1.5 : .8), z)) / R + (n - .5) * 1.5 + (noise3(s * 300.) - .5) * .3; c.b = smoothstep(1., .5, d) * (.30 + .75 * n * n * 1.6); c.a = smoothstep(1., .55, d);
  } else {
    float x = p.x / .024 + (noise3(vec3(p.x * 40., uSeed, 2.)) - .5) * .5, k = floor(x), f = fract(x) - .5, flat_ = mod(k, 2.); p.y += (noise3(vec3(p.x * 26., uSeed, 8.)) - .5) * .010; vec2 h = flat_ < .5 ? vec2(.52, .0088) : vec2(.52, .0036); float ring = abs(length(vec2(f / h.x, p.y / h.y)) - .8); float in1 = smoothstep(R, R * .8, abs(p.x)), g = smoothstep(.42, .05, ring) * in1 * smoothstep(.30, .62, n + .1);
    c.r = max(g, smoothstep(.030, .008, abs(p.y)) * .45 * in1); c.g = g * smoothstep(.45, .8, n + .12) * .5; c.b = g * smoothstep(.55, .75, n) * .8; c.a = c.b;
  }
  gl_FragColor = clamp(c * edge, 0., 1.) * uAmp;
}`,
}
const STROKE = {
  vertex: `attribute vec4 from, turnIn, look; attribute vec3 way; varying vec2 vQ; varying vec4 vLook; varying float vLong;
void main() { float r = look.x + .0006; vec2 d = way.xy, n = vec2(-d.y, d.x); vQ = vec2(position.x < .5 ? -r : way.z + r, (position.y * 2. - 1.) * r); vec2 m = d * vQ.x + n * vQ.y; vLook = look; vLong = way.z; gl_Position = vec4((from.xy + mat2(turnIn.xy, turnIn.zw) * m) * 2. - 1., 0., 1.); }`,
  fragment: `varying vec2 vQ; varying vec4 vLook; varying float vLong;
void main() { float d = length(vec2(vQ.x - clamp(vQ.x, 0., vLong), vQ.y)), k = smoothstep(vLook.x + .0004, max(vLook.x - .0007, 0.), d); gl_FragColor = vec4(0., 0., vLook.y * k, vLook.z * k); }`,
}

type StampUniforms = {
  tCover: THREE.IUniform<THREE.Texture>
  uTexel: THREE.IUniform<number>
  uAt: THREE.IUniform<THREE.Vector3>
  uN: THREE.IUniform<THREE.Vector3>
  uT: THREE.IUniform<THREE.Vector3>
  uAmp: THREE.IUniform<THREE.Vector4>
  uR: THREE.IUniform<number>
  uSeed: THREE.IUniform<number>
  uKind: THREE.IUniform<number>
}
type Brush = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
export interface Painted extends Skin {
  size: number
  target: THREE.WebGLRenderTarget
  cover: THREE.WebGLRenderTarget
  index: THREE.BufferAttribute
  stamp: Brush
  uniforms: StampUniforms
  at: number
  ink: Record<string, THREE.InstancedBufferAttribute>
  most: number
  stroke: Brush
  covered: boolean
  used: boolean
}
export function painted(skin: Skin): skin is Painted {
  return 'target' in skin
}
export function paint(
  side: Skin,
  size: number,
  target: THREE.WebGLRenderTarget,
  quad: THREE.BufferGeometry,
  black: THREE.Texture,
): Painted {
  const g = side.part.geometry
  const cover = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.UnsignedByteType,
    format: THREE.RedFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
  })
  const shape = new THREE.InstancedBufferGeometry()
  shape.setAttribute('position', g.attributes.position)
  shape.setAttribute('normal', g.attributes.normal)
  shape.setAttribute('wear', g.attributes.wear)
  shape.setAttribute('shift', new THREE.InstancedBufferAttribute(new Float32Array(BLUR.flat()), 2))
  shape.instanceCount = BLUR.length
  const index = new THREE.BufferAttribute(arrayLike(side.ix, side.ix.length), 1)
  index.setUsage(THREE.DynamicDrawUsage)
  shape.setIndex(index)
  const max = {
    depthTest: false,
    depthWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  } satisfies THREE.ShaderMaterialParameters
  const uniforms = {
    tCover: { value: black },
    uTexel: { value: 1 / size },
    uAt: { value: new THREE.Vector3() },
    uN: { value: new THREE.Vector3(0, 1, 0) },
    uT: { value: new THREE.Vector3(1, 0, 0) },
    uAmp: { value: new THREE.Vector4() },
    uR: { value: 0.1 },
    uSeed: { value: 0 },
    uKind: { value: 9 },
  }
  const stamp = new THREE.Mesh(
    shape,
    new THREE.ShaderMaterial({
      vertexShader: STAMP.vertex,
      fragmentShader: STAMP.fragment,
      uniforms,
      ...max,
    }),
  )
  stamp.frustumCulled = false
  const most = 160,
    line = new THREE.InstancedBufferGeometry()
  line.setAttribute('position', quad.attributes.position)
  line.setIndex(quad.index)
  const ink: Record<string, THREE.InstancedBufferAttribute> = {}
  for (const [k, w] of [
    ['from', 4],
    ['turnIn', 4],
    ['look', 4],
    ['way', 3],
  ] as const) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(most * w), w)
    a.setUsage(THREE.DynamicDrawUsage)
    line.setAttribute(k, a)
    ink[k] = a
  }
  const stroke = new THREE.Mesh(
    line,
    new THREE.ShaderMaterial({ vertexShader: STROKE.vertex, fragmentShader: STROKE.fragment, ...max }),
  )
  stroke.frustumCulled = false

  return Object.assign(side, {
    size,
    target,
    cover,
    index,
    stamp,
    uniforms,
    at: 0,
    ink,
    most,
    stroke,
    covered: false,
    used: false,
  })
}
