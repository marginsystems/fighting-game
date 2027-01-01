import type { FxUniforms, FxMesh, Projection } from './uniforms.ts'
import type { InstancedBufferGeometry, Mesh } from 'three'
import type { Chance } from '../math.ts'
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE } from './glsl.ts'
import { Pool, strip, quad, layer, FLOOR_BLEND } from './pool.ts'

const SLAG = 96
const FALL = 9.8
const ROW = 20,
  COOL = 2.6,
  HELD = 0.35,
  HANG = 0.5
const WARMTH = `
vec2 warmth(vec4 B, vec4 D, vec4 E) {
  float now = uClock.x, ahead = max(uClock.y - now - E.x, 0.) * E.z, u = clamp((now - D.w) / max(B.w - D.w, 1e-3) + ahead * 2.6, 0., 1.);
  return vec2(D.x * (1. - pow(u, 1.25) * .82) * exp(-ahead * 3.4) * mix(.36, 1., exp(-(now - D.w) * E.y)), u);
}`
const VERT =
  HEAD +
  SHARED +
  NOISE +
  WARMTH +
  `
in vec2 at; in vec4 iA, iB, iC, iD, iE; out vec3 vAt; out vec4 vHot;
void main() {
  float now = uClock.x, t = now - iA.w; vAt = vec3(at, iD.y); vHot = vec4(0.); if (t < 0. || now > iB.w || iC.x <= 0.) { gl_Position = GONE; return; }
  float tail = iC.w * uShut * mix(.30, 1., slim((viewMatrix * vec4(iA.xyz, 1.)).xyz)), s = t - tail * (1. - at.x); if (iA.w <= iD.w + 1e-4) s = max(s, 0.);
  vec3 p = path(iA.xyz, iB.xyz, iC.y, iC.z, t), d = speed(iB.xyz, iC.y, iC.z, t); float hit = step(p.y, 0.); if (hit > .5) s = max(s, t - p.y / min(d.y, -.05) + 1e-4);
  p = path(iA.xyz, iB.xyz, iC.y, iC.z, s); d = speed(iB.xyz, iC.y, iC.z, s); if (hit > .5) { float fell = -min(d.y, -.05), ago = max(-p.y, 0.) / fell, k = fract(iD.y * 57.3); vec2 off = vec2(fract(iD.y * 131.7), fract(iD.y * 311.1)) * 2. - 1.; p -= d * ago; d = vec3(d.x * .45 + off.x * fell * .55, fell * (.05 + .42 * k * k), d.z * .45 + off.y * fell * .55); p += d * ago; p.y = max(p.y - 4.9 * ago * ago, 0.) + .006; }
  vec4 mv = viewMatrix * vec4(p, 1.); vec3 dv = normalize((viewMatrix * vec4(d, 0.)).xyz + vec3(1e-5, 0., 0.)), eye = normalize(mv.xyz), side = normalize(cross(dv, eye) + vec3(0., 1e-5, 0.)), along = cross(eye, side);
  vec2 hot = warmth(iB, iD, iE); float u = hot.y, w0 = iC.x * slim(mv.xyz) * (1. - .45 * u) * (1. - .3 * hit), px = uPix * -mv.z, far = length(d) * abs(dot(dv, along)) * min(tail, t) / max(w0, px * 1.25), w = w0 * mix(mix(.95, mix(.12, .70, smoothstep(2., 6., w0 / px)), clamp(far * .22, 0., 1.)), 1., at.x); float line = max(clamp(far * .14, 0., 1.), step(.01, iE.y)), some = fract(iD.y * 23.7); some *= some; w *= mix(min(1., mix(.75, 2.4, some * some) * px / max(w0, 1e-5)), 1., line); hot.x *= mix(mix(.58, 1., some), 1., line); float ww = max(w, px * 1.25);
  mv.xyz += side * at.y * ww + along * (at.x * 2. - 1.) * ww;
  float flick = .65 + .7 * noise(vec2(iD.y * 91., now * 34. + iD.y * 17.));
  vHot = vec4(hot.x * (1. - .22 * hit), min(w / ww, 1.) * flick * smoothstep(1., .86, clamp((now - iD.w) / max(iB.w - iD.w, 1e-3), 0., 1.)), iD.z < 0. ? iD.z : iD.z * exp(min(iD.w + iE.x - uClock.y, 0.) * 16.), far);
  float near = smoothstep(.45, 1.25, -mv.z); if (near < .02) { gl_Position = GONE; return; } vHot.y *= near; vHot.x *= mix(.50, 1., near);
  gl_Position = closer(projectionMatrix * mv, mv.xyz, .44);
#ifdef FAR
  gl_Position = born(gl_Position, iA.xyz);
#endif
}`
const FRAG =
  HEAD +
  HEAT +
  NOISE +
  `
in vec3 vAt; in vec4 vHot; out vec4 o;
void main() {
  float dot_ = fwidth(vAt.y), n = vHot.w + 2., s = clamp(vHot.w * .22, 0., 1.), big = smoothstep(.42, .12, dot_); vec2 q = vec2(max(1. - (1. - vAt.x) * n, 0.) - max(1. - vAt.x * n, 0.), vAt.y + big * s * (noise(vec2(vAt.x * n * .42, vAt.z * 71.)) - .5) * .8); float r = dot(q, q) * mix(.70 + 1.1 * noise(q * 1.7 + vAt.z * 53.), 1., s);
  float a = exp(-r * 3.4) - .034, l = mix(1., smoothstep(0., .35, vAt.x) * mix(.30, 1., vAt.x * vAt.x), s), h = vHot.x * (.66 + .34 * vAt.x);
  a = mix(a, exp(-r * 26.) + .13 * a, big); l *= mix(1., .25 + 1.5 * noise(vec2(vAt.x * n * .9 + 9., vAt.z * 37.)), big * s);
  vec3 hot = glow(h) * (.9 + 8. * h * h * h * h * h) * mix(vec3(1.), vec3(1., .40, .10), (1. - s) * smoothstep(.04, .70, r)), cold = mix(vec3(.30, .42, .60), vec3(.88, .96, 1.), clamp(h * 1.1 - .2, 0., 1.)) * (1. + 6.5 * h * h) * step(.02, h), c = max(mix(hot, cold, max(vHot.z, 0.) * smoothstep(.62, .96, h)), 0.) * vHot.y; if (vHot.z < -.5) c = mix(vec3(.05, .19, 1.), vec3(.58, .80, 1.), smoothstep(.46, .98, h)) * max(h, 0.) * (.9 + 5.5 * h * h * h * h * h) * vHot.y;
#ifdef FAR
  float core = max(c.r, c.b) * mix(1., smoothstep(0., .35, vAt.x) * mix(.30, 1., vAt.x * vAt.x), s); if (core < .30 || core * exp(-r * 3.4) < .15 && abs(vAt.y) > dot_) discard; o = vec4(0.); return;
#endif
  o = vec4(c * max(a, 0.) * l, 0.);
}`
const FLOOR_V =
  HEAD +
  SHARED +
  HEAT +
  WARMTH +
  `
in vec2 at; in vec4 iA, iB, iC, iD, iE; out vec3 vAt; out vec3 vCol;
void main() {
  float now = uClock.x, t = now - iA.w; vAt = vec3(0.); vCol = vec3(0.); if (t < 0. || now > iB.w || iC.x <= 0.) { gl_Position = GONE; return; }
  vec3 p = path(iA.xyz, iB.xyz, iC.y, iC.z, t); vec2 hot = warmth(iB, iD, iE); float h = max(p.y, 0.) + .06, u = hot.y, heat = hot.x, r = min(.12 + h * 1.5, .8);
  vCol = glow(heat) * heat * heat * iC.x * 9. / (h * h * 9. + .016) * smoothstep(1., .8, u) * (1. - iD.z) * clamp(.03 + 2.4 * (iE.w + distance(p, iA.xyz)), 0., 1.); if (vCol.x < .02) { gl_Position = GONE; return; }
  vAt = vec3(at * r, h); gl_Position = projectionMatrix * viewMatrix * vec4(p.x + at.x * r, .006, p.z + at.y * r, 1.);
}`
const FLOOR_F =
  HEAD +
  `
in vec3 vAt; in vec3 vCol; out vec4 o;
void main() { float q = dot(vAt.xy, vAt.xy) / (vAt.z * vAt.z), r = min(.12 + vAt.z * 1.5, .8), e = pow(1. + q, -1.5) * smoothstep(1., .55, length(vAt.xy) / r); o = vec4(vCol * e, 0.); }`

export class Sparks {
  declare slagEnd: number
  declare r: Chance
  declare now: number
  declare meshes: Mesh[]
  declare lag: number
  declare pool: Pool
  declare under: InstancedBufferGeometry
  declare floor: FxMesh
  declare onland: ((x: number, z: number, heat: number, hit: number, width: number) => void) | null
  declare slag: number
  declare next: Float64Array
  declare left: Uint8Array
  declare volt: boolean
  constructor(shared: FxUniforms, rnd: Chance, { count = 1800 }: { count?: number } = {}) {
    this.r = rnd
    this.now = 0
    this.lag = 0
    this.pool = new Pool({
      count,
      rows: 5,
      base: strip(4),
      order: 30,
      name: 'fx sparks',
      material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared }),
    })
    this.pool.from = this.pool.at = SLAG
    const g = (this.under = new THREE.InstancedBufferGeometry()),
      b = quad()
    g.setIndex(b.index)
    g.setAttribute('at', b.attributes.at)
    'ABCDE'
      .split('')
      .forEach((c, r) => g.setAttribute('i' + c, new THREE.InterleavedBufferAttribute(this.pool.buffer, 4, r * 4)))
    g.instanceCount = SLAG
    this.floor = new THREE.Mesh(
      g,
      layer({
        vertexShader: FLOOR_V,
        fragmentShader: FLOOR_F,
        uniforms: shared,
        ...FLOOR_BLEND,
      }),
    )
    this.floor.frustumCulled = false
    this.floor.renderOrder = 4
    this.floor.name = 'fx slag light'
    this.floor.visible = false
    this.slag = 0
    this.next = new Float64Array(SLAG).fill(Infinity)
    this.left = new Uint8Array(SLAG)
    this.slagEnd = -1
    this.meshes = [this.floor, this.pool.mesh]
    this.onland = null
  }
  put(
    i: number,
    x: number,
    y: number,
    z: number,
    t: number,
    vx: number,
    vy: number,
    vz: number,
    end: number,
    width: number,
    drag: number,
    fall: number,
    tail: number,
    heat: number,
    cold: number,
    born: number,
    lag = this.lag,
    cool = 0,
    held = 1,
    gone = 0,
  ): void {
    const d = this.pool.data
    this.pool.particle(i, x, y, z, t, vx, vy, vz, end)
    d[i + 8] = width
    d[i + 9] = drag
    d[i + 10] = fall
    d[i + 11] = tail
    d[i + 12] = heat
    d[i + 13] = this.r()
    d[i + 14] = cold
    d[i + 15] = born
    d[i + 16] = lag
    d[i + 17] = cool
    d[i + 18] = held
    d[i + 19] = gone
  }
  add(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    width: number,
    drag: number,
    tail: number,
    heat: number,
    cold = 0,
    wait = 0,
    fall: number | undefined = FALL,
    held = HANG,
  ): void {
    if (this.volt) cold = this.r() < 0.72 ? -1 : 0
    const t = this.now + wait,
      i = this.pool.take(t + life)
    this.put(i, x, y, z, t, vx, vy, vz, t + life, width, drag, fall, tail, heat, cold, t, this.lag, 0, held)
  }
  fork(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    drag: number,
    n: number,
    heat: number,
    cold: number,
  ): void {
    const r = this.r
    for (let i = 0; i < n; i++) {
      const t = life * (0.72 + r() * 0.25),
        k = Math.exp(-drag * t),
        e = (1 - k) / drag,
        py = y + vy * e - (FALL * (t - e)) / drag
      if (py < 0.02) return
      const s = 0.4 + r() * r() * 2.4,
        a = r() * 6.283,
        b = r() * 2 - 1,
        c = Math.sqrt(1 - b * b),
        on = 0.45 + r() * 0.45
      this.add(
        x + vx * e,
        py,
        z + vz * e,
        vx * k * on + Math.cos(a) * c * s,
        (vy * k - FALL * e) * on + Math.sin(a) * c * s,
        vz * k * on + b * s,
        Math.min(0.03 + r() * 0.07, life * 1.02 - t + 0.02),
        0.0013 + r() * 0.0011,
        6,
        0.03,
        heat * (0.72 + r() * 0.28),
        cold,
        t,
      )
    }
  }
  drop(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    width: number,
    heat = 1.05,
    wait = 0,
    bounces = 3,
  ): void {
    const k = this.slag
    this.slag = (k + 1) % SLAG
    const t = this.now + wait
    this.pool.mark(k)
    if (t + life > this.pool.until) this.pool.until = t + life
    if (t + life > this.slagEnd) this.slagEnd = t + life
    this.put(
      k * ROW,
      x,
      Math.max(y, 0.02),
      z,
      t,
      vx,
      vy,
      vz,
      t + life,
      width,
      0.55,
      FALL,
      0.013,
      heat,
      0,
      t,
      this.lag,
      COOL,
      HELD,
    )
    this.left[k] = bounces
    this.next[k] = t + this.land(k * ROW)
  }
  swing(q: Projection, from: number, slag: number): void {
    this.pool.swing(q, from)
    this.pool.swing(q, slag, 0, this.slag, 0, SLAG)
  }
  height(i: number, t: number): number {
    const d = this.pool.data,
      k = d[i + 9],
      e = (1 - Math.exp(-k * t)) / k
    return d[i + 1] + d[i + 5] * e - (d[i + 10] * (t - e)) / k
  }
  warmth(i: number, t: number): number {
    const d = this.pool.data,
      a = Math.max(this.lag - d[i + 16], 0) * d[i + 18],
      u = Math.min(1, Math.max(0, (t - d[i + 15]) / Math.max(d[i + 7] - d[i + 15], 1e-3) + a * 2.6))
    return (
      d[i + 12] * (1 - u ** 1.25 * 0.82) * Math.exp(-a * 3.4) * (0.36 + 0.64 * Math.exp(-d[i + 17] * (t - d[i + 15])))
    )
  }
  land(i: number): number {
    let a = 0,
      b = 0.02
    while (this.height(i, b) > 0.008 && b < 4) {
      a = b
      b += 0.05
    }
    for (let k = 0; k < 14; k++) {
      const m = (a + b) / 2
      if (this.height(i, m) > 0.008) a = m
      else b = m
    }
    return b
  }
  update(now: number, real: number): void {
    this.now = now
    this.lag = real - now
    const d = this.pool.data,
      r = this.r
    if (this.slagEnd >= 0)
      for (let k = 0; k < SLAG; k++)
        while (this.next[k] <= now) {
          const i = k * ROW,
            t0 = this.next[k],
            t = t0 - d[i + 3],
            q = d[i + 9],
            f = Math.exp(-q * t),
            e = (1 - f) / q
          if (t0 > d[i + 7]) {
            this.next[k] = Infinity
            continue
          }
          const x = d[i] + d[i + 4] * e,
            z = d[i + 2] + d[i + 6] * e,
            vx = d[i + 4] * f,
            vy = d[i + 5] * f - d[i + 10] * e,
            vz = d[i + 6] * f,
            hit = Math.min(1, -vy / 4),
            heat = this.warmth(i, t0)
          if (heat > 0.42 && hit > 0.15) {
            const n = Math.round(3 + 7 * hit)
            for (let j = 0; j < n; j++) {
              const a = r() * 6.283,
                s = 0.8 + r() * 2.4 * hit
              this.add(
                x,
                0.015,
                z,
                vx * 0.35 + Math.cos(a) * s,
                0.5 + r() * 2.6 * hit,
                vz * 0.35 + Math.sin(a) * s,
                0.1 + r() * 0.26,
                0.0026,
                2.4,
                0.028,
                heat * 0.96,
                0,
                0,
              )
            }
          }
          this.onland?.(x, z, heat, hit, d[i + 8])
          this.pool.mark(k)
          const gone = d[i + 19] + Math.hypot(x - d[i], z - d[i + 2])
          if (--this.left[k] > 0 && vy < -0.5) {
            const b = 0.34 + r() * 0.22
            this.put(
              i,
              x,
              0.012,
              z,
              t0,
              vx * (0.5 + r() * 0.3) + (r() - 0.5) * 1.1,
              -vy * b,
              vz * (0.5 + r() * 0.3) + (r() - 0.5) * 1.1,
              d[i + 7],
              d[i + 8],
              0.55,
              FALL,
              0.013,
              d[i + 12],
              0,
              d[i + 15],
              d[i + 16],
              COOL,
              HELD,
              gone,
            )
            this.next[k] = t0 + this.land(i)
          } else {
            this.put(
              i,
              x,
              0.01,
              z,
              t0,
              vx * 0.25,
              0,
              vz * 0.25,
              d[i + 7],
              d[i + 8] * 0.9,
              5,
              0,
              0.01,
              d[i + 12],
              0,
              d[i + 15],
              d[i + 16],
              COOL,
              HELD,
              gone,
            )
            this.next[k] = Infinity
          }
        }
    if (now > this.slagEnd) this.slagEnd = -1
  }
  flush(now: number): void {
    this.pool.flush(now)
    this.floor.visible = now <= this.slagEnd
  }
  clear(): void {
    this.pool.clear()
    this.next.fill(Infinity)
    this.slagEnd = -1
    this.floor.visible = false
  }
  dispose(): void {
    this.pool.dispose()
    this.under.dispose()
    this.floor.material.dispose()
  }
}
