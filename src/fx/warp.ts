import type { FxUniforms } from './uniforms.ts'
import type { Texture, Group, WebGLRenderTarget, Vector3 } from 'three'
import type { Chance } from '../math.ts'
import * as THREE from 'three'
import { HEAD, SHARED, NOISE } from './glsl.ts'
import { Pool, grid } from './pool.ts'

export const SHOCK = 0,
  PUNCH = 1,
  BREATH = 3
const HAZE = 2
const DEEP = `
uniform highp sampler2D tDeep; uniform float uDeep;
float deep(vec2 uv, vec2 eye) {
  vec2 p = vec2(1., float(textureSize(tDeep, 0).x) / float(textureSize(tDeep, 0).y)) * .0036; float d = texture(tDeep, uv).r; for (int i = 0; i < 4; i++) d = max(d, texture(tDeep, uv + (vec2(i & 1, i >> 1) * 2. - 1.) * p).r);
  return eye.y / min(d * 2. - 1. + eye.x, -1e-6);
}`
const VERT =
  HEAD +
  SHARED +
  DEEP +
  `
in vec2 at; in vec4 iA, iB, iC, iD; out vec2 vAt, vUv; out float vFree; flat out vec4 vHow, vBig; flat out vec2 vDir, vEye;
void main() {
  float t = mix(uClock.y, uClock.x, iD.y) - iA.w, u = t / max(iB.w, 1e-4); vAt = at; vFree = 1.; vUv = vDir = vEye = vec2(0.); vHow = vBig = vec4(0.); if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), 2.4)); vec4 mv = viewMatrix * vec4(iA.xyz, 1.); float far = max(-mv.z, .1);
  vHow = vec4(u, iC.z, iC.w, iD.x); vDir = (viewMatrix * vec4(iB.xyz, 0.)).xy; vEye = vec2(projectionMatrix[2][2], projectionMatrix[3][2]);
  vBig = vec4(vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * .5 * s / far / .14, s, far);
  mv.xy += at * s; gl_Position = projectionMatrix * mv; vUv = gl_Position.xy / max(gl_Position.w, 1e-4) * .5 + .5;
  if (uDeep > .5 && abs(iC.w - 1.5) > 1.) { float free = deep(clamp(vUv, 0., 1.), vEye) - far; vFree = iC.w < .5 ? mix(.40, 1., smoothstep(.35, 1.3, free)) : smoothstep(-.35, -.05, free / max(s, .3)); }
}`
const FRAG =
  HEAD +
  SHARED.split('\n')[1] +
  NOISE +
  DEEP +
  `
in vec2 vAt, vUv; in float vFree; flat in vec4 vHow, vBig; flat in vec2 vDir, vEye; out vec4 o;
void main() {
  float r = length(vAt), u = vHow.x, a = 1., fade = (1. - u) * (1. - u); if (r > 1.) discard; vec2 d = vAt / max(r, 1e-3), go = normalize(vDir + vec2(1e-4, 0.)), f = vec2(0.);
  if (vHow.z < .5) {
    float n = noise(d * 1.3 + vHow.w * 53.), wide = mix(.26, .17, u) * (.7 + .6 * noise(d * 1.7 + vHow.w * 31.)), k = (r - .40 - .34 * n) / wide;
    a = exp(-k * k * .7) * smoothstep(1., .84, r) * mix(.16, 1., smoothstep(-.8, .9, dot(d, go))) * fade; f = d * k * exp(-k * k * .3) * wide * .5;
  } else if (vHow.z < 1.5) { a = (1. - r * r) * (1. - r * r) * fade; f = -go * .20; }
  else {
    vec2 q = vAt * vBig.z * vec2(5.2, 3.4) + vHow.w * 17.; float y = uClock.x * 4.4;
    f = vec2(noise(q - vec2(0., y)) + .5 * noise(q * 2.1 - vec2(3., y * 1.5)) - .75, noise(q + vec2(31., -y * .9)) + .5 * noise(q * 2.3 - vec2(9., y * 1.4)) - .75) * .048 / max(vBig.z, .05);
    a = (1. - r * r) * smoothstep(0., .2, u) * smoothstep(1., .5, u);
  }
  f *= vBig.xy * vHow.y; f /= max(1., length(f) * 2.05);
  a *= vFree; if (uDeep > .5 && abs(vHow.z - 2.) < .5) a *= smoothstep(-.35, -.05, (min(deep(vUv, vEye), deep(vUv + f * a * .14, vEye)) - vBig.w) / max(vBig.z, .3));
  o = vec4(.5 + f, .5, clamp(a, 0., 1.));
}`

const STEEL = 2,
  HELD = 2
export interface HotSpot {
  at: Vector3 | null
  size: number
  power: number
}
export class Warp {
  declare u: FxUniforms & { tDeep: { value: Texture | null }; uDeep: { value: number } }
  declare end: number
  declare r: Chance
  declare now: number
  declare real: number
  declare group: Group
  declare pool: Pool
  declare steel: boolean
  declare held: number
  constructor(shared: FxUniforms, rnd: Chance, count = 42) {
    this.r = rnd
    this.now = 0
    this.real = 0
    this.end = -1
    this.group = new THREE.Group()
    this.group.name = 'fx warp'
    this.u = { ...shared, tDeep: { value: null }, uDeep: { value: 0 } }
    this.pool = new Pool({
      count,
      rows: 4,
      base: grid(14),
      order: 0,
      name: 'fx warp',
      material: new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    })
    this.group.add(this.pool.mesh)
    this.pool.from = this.pool.at = STEEL + HELD
    this.steel = false
    this.held = 0
  }
  see(target: WebGLRenderTarget | null): void {
    const t = target?.depthTexture
    if (t && t !== this.u.tDeep.value) {
      this.u.tDeep.value = t
      this.u.uDeep.value = 1
    }
  }
  put(
    i: number,
    kind: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    t: number,
    life: number,
    s0: number,
    s1: number,
    power: number,
    matter: number,
  ): void {
    const d = this.pool.data
    this.pool.glow(i, x, y, z, t, dx, dy, dz, life, s0, s1, power, kind)
    d[i + 13] = matter
  }
  add(
    kind: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    life: number,
    s0: number,
    s1: number,
    power: number,
    matter = 0,
  ): void {
    const t = matter ? this.now : this.real,
      i = this.pool.take(matter ? -1 : t + life)
    if (matter && t + life > this.end) this.end = t + life
    this.put(i, kind, x, y, z, dx, dy, dz, t, life, s0, s1, power, matter)
    this.pool.data[i + 12] = this.r()
  }
  hold(i: number, x: number, y: number, z: number, size: number, power: number): void {
    const n = (STEEL + i) * this.pool.stride,
      d = this.pool.data
    if (power > 0.02) {
      this.put(n, BREATH, x, y, z, 0, 1, 0, this.now - 5e4, 1.2e5, size, size, power, 1)
      d[n + 12] = 0.4 + i * 0.3
      this.held |= 1 << i
    } else if ((this.held >> i) & 1) {
      d[n + 7] = 0
      this.held &= ~(1 << i)
    } else return
    this.pool.mark(STEEL + i)
  }
  update(now: number, real: number, places: HotSpot[] | null): void {
    this.now = now
    this.real = real
    this.steel = false
    if (!this.u.uDeep.value) places = null
    const d = this.pool.data
    for (let i = 0; i < STEEL; i++) {
      const p = places?.[i],
        n = i * this.pool.stride,
        k = p?.power || 0
      if (p?.at && k > 0.02) {
        this.put(n, HAZE, p.at.x, p.at.y + p.size * 0.3, p.at.z, 0, 1, 0, now - 5e4, 1.2e5, p.size, p.size, k, 1)
        d[n + 12] = 0.2 + i * 0.5
        this.pool.mark(i)
        this.steel = true
      } else if (d[n + 7]) {
        d[n + 7] = 0
        this.pool.mark(i)
      }
    }
  }
  flush(): void {
    this.pool.flush(this.real, this.now <= this.end || this.steel || this.held > 0)
  }
  clear(): void {
    this.pool.clear()
    this.end = -1
    this.held = 0
  }
  dispose(): void {
    this.pool.dispose()
    this.group.removeFromParent()
  }
}
