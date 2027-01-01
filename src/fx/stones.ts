import type { FxUniforms } from './uniforms.ts'
import type { Mesh } from 'three'
import type { Chance } from '../math.ts'
import * as THREE from 'three'
import { HEAD, SHARED, NOISE, LIT } from './glsl.ts'
import { Pool } from './pool.ts'

const FALL = 9.8
const VERT =
  HEAD +
  SHARED +
  NOISE +
  `
in vec4 iA, iB, iC, iD; out vec3 vN, vPos; out vec4 vCol;
mat3 turn(vec3 a, float t) { float c = cos(t), s = sin(t), k = 1. - c; return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s, a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k); }
void main() {
  float now = uClock.x, t = now - iA.w; vN = vPos = vec3(0.); vCol = vec4(0.); if (t < 0. || now > iB.w || iC.x <= 0.) { gl_Position = GONE; return; }
  float s = iC.w, k = iC.x * smoothstep(0., .4, iB.w - now); vec3 axis = normalize(vec3(hash(s * 91.) - .5, hash(s * 57. + 3.) - .5, hash(s * 33. + 7.) - .5) + 1e-3); mat3 m = turn(axis, iC.z * t + s * 40.);
  vec3 form = iC.y < 0. ? vec3(2.7, .16, .42) : vec3(1., iC.y, 1.3 - iC.y * .4); if (iC.y < 0. && abs(iC.z) < .001) m = turn(vec3(0., 1., 0.), s * 40.);
  vec3 q = position * (1. + (hash(dot(position, vec3(17., 31., 57.)) + s * 99.) - .5) * .7) * form * k, p = path(iA.xyz, iB.xyz, .25, 9.8 * step(.001, abs(iC.z)), t); p.y = max(p.y, k * form.y * .6);
  vN = m * normalize(normal / vec3(form.x, form.y, 1.)); vPos = p + m * q; vCol = iD; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
}`
const FRAG =
  HEAD +
  SHARED.split('\n')[1] +
  LIT +
  `
in vec3 vN, vPos; in vec4 vCol; out vec4 o;
void main() { vec3 eye = normalize(cameraPosition - vPos), f = cross(dFdx(vPos), dFdy(vPos)); f *= inversesqrt(max(dot(f, f), 1e-20)); if (dot(f, eye) < 0.) f = -f; vec3 n = normalize(normalize(vN) + f * 2.);
  vec3 c = vCol.rgb * lit(vPos, n, .1) * .46 + shine(vPos, n, eye, 24.) * vCol.a * .10; o = vec4(c / (1. + 1.6 * max(c.r, max(c.g, c.b))), 1.); }`

interface Shards {
  flat?: number
  steel?: number
  rust?: boolean
  wait?: number
}
export class Stones {
  declare last: number
  declare meshes: Mesh[]
  declare r: Chance
  declare now: number
  declare wood: boolean
  declare next: Float64Array
  declare left: Uint8Array
  declare pool: Pool
  constructor(shared: FxUniforms, rnd: Chance, count = 96) {
    this.r = rnd
    this.now = 0
    this.wood = false
    this.next = new Float64Array(count).fill(Infinity)
    this.left = new Uint8Array(count)
    this.last = -1
    const b = new THREE.IcosahedronGeometry(1, 0)
    b.deleteAttribute('uv')
    b.setIndex([...Array(b.attributes.position.count).keys()])
    this.pool = new Pool({
      count,
      rows: 4,
      base: b,
      order: 0,
      name: 'fx stones',
      material: new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: shared,
      }),
    })
    this.meshes = [this.pool.mesh]
  }
  add(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    { flat = 0.7, steel = 0, rust = false, wait = 0 }: Shards = {},
  ): void {
    const k = this.pool.at,
      t = this.now + wait,
      i = this.pool.take(t + life),
      d = this.pool.data,
      r = this.r,
      g = 0.1 + r() * 0.08
    d[i] = x
    d[i + 1] = Math.max(y, 0.02)
    d[i + 2] = z
    d[i + 3] = t
    d[i + 4] = vx
    d[i + 5] = vy
    d[i + 6] = vz
    d[i + 7] = t + life
    d[i + 8] = size
    d[i + 9] = flat
    d[i + 10] = 8 + r() * 26
    d[i + 11] = r()
    d[i + 12] = g * (rust ? 1.35 : steel ? 1 : 1.15)
    d[i + 13] = g * (rust ? 0.56 : steel ? 1.05 : 0.98)
    d[i + 14] = g * (rust ? 0.27 : steel ? 1.15 : 0.82)
    d[i + 15] = rust ? steel * 0.3 : steel
    if (this.wood) {
      const w = 0.7 + r() * 0.6
      d[i + 9] = -1
      d[i + 12] = 0.46 * w
      d[i + 13] = 0.31 * w
      d[i + 14] = 0.17 * w
      d[i + 15] = 0
    }
    this.left[k] = 3
    this.next[k] = t + this.land(i)
    if (t + life > this.last) this.last = t + life
  }
  height(i: number, t: number): number {
    const d = this.pool.data,
      e = (1 - Math.exp(-0.25 * t)) / 0.25
    return d[i + 1] + d[i + 5] * e - (FALL * (t - e)) / 0.25
  }
  land(i: number): number {
    let a = 0,
      b = 0.02
    while (this.height(i, b) > 0.012 && b < 4) {
      a = b
      b += 0.05
    }
    for (let k = 0; k < 12; k++) {
      const m = (a + b) / 2
      if (this.height(i, m) > 0.012) a = m
      else b = m
    }
    return b
  }
  update(now: number): void {
    this.now = now
    if (this.last < 0) return
    const d = this.pool.data,
      r = this.r
    for (let k = 0; k < this.pool.count; k++)
      while (this.next[k] <= now) {
        const i = k * 16,
          t0 = this.next[k],
          t = t0 - d[i + 3],
          f = Math.exp(-0.25 * t),
          e = (1 - f) / 0.25,
          x = d[i] + d[i + 4] * e,
          z = d[i + 2] + d[i + 6] * e,
          vy = d[i + 5] * f - FALL * e
        this.pool.mark(k)
        d[i] = x
        d[i + 1] = 0.013
        d[i + 2] = z
        d[i + 3] = t0
        if (--this.left[k] > 0 && vy < -0.6) {
          d[i + 4] *= f * (0.45 + r() * 0.3)
          d[i + 5] = -vy * (0.22 + r() * 0.22)
          d[i + 6] = d[i + 6] * f * 0.6 + (r() - 0.5) * 0.8
          d[i + 10] *= 0.6
          this.next[k] = t0 + this.land(i)
        } else {
          d[i + 4] = d[i + 5] = d[i + 6] = 0
          d[i + 10] = 0
          this.next[k] = Infinity
        }
      }
    if (now > this.last) this.last = -1
  }
  flush(now: number): void {
    this.pool.flush(now)
  }
  clear(): void {
    this.pool.clear()
    this.next.fill(Infinity)
    this.last = -1
  }
  dispose(): void {
    this.pool.dispose()
  }
}
