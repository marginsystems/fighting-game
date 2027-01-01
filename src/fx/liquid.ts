import type { FxUniforms } from './uniforms.ts'
import type { Mesh } from 'three'
import type { Chance } from '../math.ts'
import { HEAD, SHARED, NOISE, LIT } from './glsl.ts'
import { Pool, strip, layer } from './pool.ts'

export const SWEAT = 0,
  BLOOD = 1
const FALL = 9.8,
  DRAG = 2.6
export const WET = `
vec4 wet(float kind, vec3 at, vec3 n, vec3 eye, float thick, float a) {
  vec3 nx = dFdx(n), ny = dFdy(n), thru = vec3(0.); float turn = dot(nx, nx) + dot(ny, ny), fine = 1. / (1. + 40. * (turn < 1. ? turn : 1.)); vec3 sh = shine(at, n, eye, (kind < .5 ? 70. : 120.) * fine) * mix(.22, 1., fine);
  for (int i = 0; i < 3; i++) thru += uLampCol[i] * pow(max(dot(-eye, uLampDir[i]) * .5 + .5, 0.), 3.);
  float edge = 1. - max(dot(n, eye), 0.); edge *= edge;
  if (kind < .5) { float rim = thick > 1.5 ? 0. : 1. - thick; vec3 c = sh / (1. + .12 * (sh.r + sh.g + sh.b)) * mix(.34, .20, step(thick, 1.5)) + thru * (thick > 1.5 ? .14 + .85 * edge : .02 + .26 * rim * rim * rim * smoothstep(.1, .8, n.y * .5 + .5 + n.x * .3)) + mix(uGround, uSky, n.y * .5 + .5) * .05; return vec4(c * a, a * .10); }
  for (int i = 0; i < 4; i++) { vec3 l = uFlashAt[i].xyz - at; float d = dot(l, l); thru += uFlashCol[i] * pow(max(dot(-eye, l) / sqrt(d + 1e-4) * .5 + .5, 0.), 3.) / (d + .20); }
  float form = smoothstep(.15, .65, fine);
  vec3 skin = mix(vec3(.128, .0026, .0020), vec3(.080, .0014, .0012), smoothstep(.10, .90, thick)), c = skin * (lit(at, n, mix(.75, .22, form)) * .26 + thru * mix(.42, .08, mix(.45, thick, form))) * (1. - .30 * edge); c /= 1. + 2.2 * c.r;
  vec3 box = normalize(vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y) * .80 + vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x) * .30 + eye * .55), hall = (uLampCol[0] + uLampCol[1] + uLampCol[2]) * .33; float gleam = dot(reflect(-eye, n), box);
  c += hall * (vec3(.018, .004, .004) * smoothstep(.45, .98, gleam) + .060 * smoothstep(.975, .998, gleam)) * smoothstep(.10, .50, fine) * smoothstep(.15, .6, thick);
  c += edge * edge * mix(uGround, uSky, n.y * .5 + .5) * vec3(.10, .045, .045) + sh / (1. + .05 * (sh.r + sh.g + sh.b)) * mix(.040, .075, thick) * mix(.30, 1., fine); float k = a * mix(.60, .985, thick);
  return vec4(c * k, k);
}
`
const VERT =
  HEAD +
  SHARED +
  NOISE +
  `
in vec2 at; in vec4 iA, iB, iC, iD; out vec3 vAt, vPos, vSide, vEye, vDir; out vec4 vHow; out vec2 vStar;
float hold = 1.;
vec3 lane(float x) { x = 1. - (1. - x) * hold; vec3 d = iB.xyz - iC.xyz; float l = length(d) * hold, s = iD.y * 57.; vec3 e = vec3(noise(vec2(x * 1.9 + s, 1.5)), noise(vec2(x * 1.9 + s, 11.5)), noise(vec2(x * 1.9 + s, 23.5))) - .5; return mix(iC.xyz, iB.xyz, x) + e * l * iD.w; }
void main() {
  float now = uClock.x, t = now - iA.w; vAt = vPos = vSide = vEye = vDir = vec3(0.); vHow = vec4(0.); vStar = vec2(0.); if (t < 0. || now > iB.w || iC.w <= 0.) { gl_Position = GONE; return; }
  float l = length(iB.xyz - iC.xyz) * (1. - exp(-2.6 * t)) / 2.6 + 1e-5, w0 = iC.w * (iD.x < .5 ? slim((viewMatrix * vec4(iA.xyz, 1.)).xyz) : 1.); if (iD.z <= 0. && iD.x > .5) { hold = min(1., (.5 + 7. * iD.y * iD.y * iD.y) * w0 / l); l *= hold; }
  float open = uShut * uShut * .0045, s = max(t - open * (1. - at.x), 0.), s1 = max(t - open * (1. - at.x) + .0004, 0.); vec3 p = path(iA.xyz, lane(at.x), 2.6, 9.8, s), b = path(iA.xyz, lane(min(at.x + .06, 1.)), 2.6, 9.8, s1), a = path(iA.xyz, lane(max(at.x - .06, 0.)), 2.6, 9.8, max(s - .0004, 0.)), d = b - a;
  float w = w0 * pow(5. * w0 / (5. * w0 + l), .20), n = noise(vec2(at.x * (2.5 + l * 11.) + iD.y * 40., iD.y * 9.)), x = at.x * 2. - 1., drop = 1. / (1. + l / w0 * .5); w *= mix(1., .24 + 2.6 * n * n * n, clamp(l / w0 * .07, 0., 1.)) * sqrt(max(1. - x * x * mix(x * x, 1., drop), 0.));
 
  float fast = length(iB.xyz) * exp(-2.6 * t) * open; fast /= 2. * w0 + l + fast; w *= mix(1., .25 + .75 * at.x, fast);
  vec4 mv = viewMatrix * vec4(p, 1.); float m = length(d); vec3 dir = m > 1e-6 ? d / m : normalize(iB.xyz + 1e-4), eye = normalize(cameraPosition - p), side = normalize(cross(dir, eye) + 1e-5); float px = uPix * -mv.z, ww = max(w, px * .75);
  p += side * at.y * ww + cross(eye, side) * x * max(w0 * drop, px * .75); mv = viewMatrix * vec4(p, 1.);
  vAt = vec3(at.x, at.y, l / w0); vPos = p; vSide = side; vEye = eye; vDir = dir; vHow = vec4(iD.x, iD.y, clamp(w / ww, 0., 1.), mix(.44, .70, clamp(l / w0 * .012, 0., 1.)) * (1. - exp(-1.9 * iD.z * max(t - .03, 0.))));
  vHow.z *= pow(1. - fast, .38) * mix(1., .06 + 1.1 * at.x * at.x, fast);
  float near = smoothstep(.65, 1.55, -mv.z); if (near < .02) { gl_Position = GONE; return; } vHow.z *= near;
  gl_Position = closer(projectionMatrix * mv, mv.xyz, .30);
#ifdef FAR
  gl_Position = born(gl_Position, iA.xyz);
#endif
  float turn = noise(vec2(t * 16. + iD.y * 91., iD.y * 57.)); turn *= turn; vStar = vec2(step(iD.x, .5) * turn * turn * vHow.z, clamp(w / .0030, .12, 1.));
}`
const FRAG =
  HEAD +
  SHARED.split('\n')[1] +
  NOISE +
  LIT +
  WET +
  `
in vec3 vAt, vPos, vSide, vEye, vDir; in vec4 vHow; in vec2 vStar; out vec4 o;
void main() {
  float r = abs(vAt.y), uneven = noise(vec2(vAt.x * 3.1 + vHow.y * 41., vHow.y * 29.)) - .5, q = (vAt.x + uneven * .34) * (4. + vAt.z * .22) + vHow.y * 77.; q += 2.4 * noise(vec2(q * .43, vHow.y * 19.)) + 1.1 * noise(vec2(q * 1.31, vHow.y * 7.));
  float torn = noise(vec2(q, vHow.y * 13.)) + uneven * .55 + (noise(vec2(q * .27, vHow.y * 51.)) - .5) * .50 - r * r * .30 + .07, e = max(fwidth(vAt.y), .02), a = 1. - smoothstep(1. - e * 1.5, 1., r); a *= mix(1., smoothstep(vHow.w - .05, vHow.w + .10, torn), step(.001, vHow.w)); if (a * vHow.z < .01 || vPos.y < .002) discard;
#ifdef FAR
  if (a * vHow.z < .6 || r > 1. - e || e > .7) discard; o = vec4(0.); return;
#endif
  float x = vAt.x * 2. - 1., bend = (noise(vec2(vAt.x * (6. + vAt.z * .3), vHow.y * 31. + vAt.y)) - .5) * 1.2; vec3 eye = normalize(vEye), n = normalize(vSide * vAt.y + eye * sqrt(max(1. - r * r, .02)) + vDir * mix(x * x * x * .8 + bend, x, 1. / (1. + vAt.z * .5)));
  o = wet(vHow.x, vPos, n, eye, vHow.x < .5 ? 2. : (1. - .72 * r * r) * vStar.y, a) * vHow.z;
  if (vStar.x > 0.) { vec3 c = uSky; for (int i = 0; i < 3; i++) c += uLampCol[i] * pow(max(dot(-eye, uLampDir[i]) * .5 + .5, 0.), 2.); for (int i = 0; i < 4; i++) { vec3 l = uFlashAt[i].xyz - vPos; c += uFlashCol[i] * .5 / (dot(l, l) + .25); } c /= 1. + .22 * (c.r + c.g + c.b); float s = e * 1.6; o.rgb += c * vStar.x * a * exp(-dot(vec2(vAt.y, x), vec2(vAt.y, x)) / (s * s + .02)) * mix(.32, 1.3, smoothstep(.15, .80, e)); }
}`
const height = (y: number, vy: number, t: number) => {
  const e = (1 - Math.exp(-DRAG * t)) / DRAG
  return y + vy * e - (FALL * (t - e)) / DRAG
}
export function land(y: number, vy: number): number {
  let a = 0,
    b = 0.02
  while (height(y, vy, b) > 0.003 && b < 4) {
    a = b
    b += 0.06
  }
  for (let k = 0; k < 12; k++) {
    const m = (a + b) / 2
    if (height(y, vy, m) > 0.003) a = m
    else b = m
  }
  return b
}
export const flown = (t: number): number => (1 - Math.exp(-DRAG * t)) / DRAG

export class Liquid {
  declare meshes: Mesh[]
  declare last: number
  declare onland:
    ((x: number, z: number, vx: number, vy: number, vz: number, width: number, kind: number) => void) | null
  declare r: Chance
  declare now: number
  declare pool: Pool
  declare when: Float64Array
  constructor(shared: FxUniforms, rnd: Chance, { count = 1100 }: { count?: number } = {}) {
    this.r = rnd
    this.now = 0
    this.pool = new Pool({
      count,
      rows: 4,
      base: strip(9),
      order: 24,
      name: 'fx liquid',
      material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared }),
    })
    this.meshes = [this.pool.mesh]
    this.when = new Float64Array(count).fill(Infinity)
    this.last = -1
    this.onland = null
  }
  add(
    kind: number,
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    tx: number,
    ty: number,
    tz: number,
    width: number,
    life: number,
    tear = 3,
    wait = 0,
    mark = false,
    curl = 0.5,
  ): void {
    const t = this.now + wait,
      r = this.r
    let end = t + life
    const j = this.pool.at,
      fall = land(y, hy)
    this.when[j] = Infinity
    if (fall < life) {
      end = t + land(y, Math.min(hy, ty)) + 0.05
      if (mark) {
        this.when[j] = t + fall
        if (t + fall > this.last) this.last = t + fall
      }
    }
    const i = this.pool.take(end),
      d = this.pool.data
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = t
    d[i + 4] = hx
    d[i + 5] = hy
    d[i + 6] = hz
    d[i + 7] = end
    d[i + 8] = tx
    d[i + 9] = ty
    d[i + 10] = tz
    d[i + 11] = width
    d[i + 12] = kind
    d[i + 13] = r()
    d[i + 14] = tear
    d[i + 15] = curl
  }
  update(now: number): void {
    this.now = now
    if (this.last < 0 || !this.onland) return
    const d = this.pool.data
    for (let k = 0; k < this.pool.count; k++) {
      if (this.when[k] > now) continue
      const i = k * 16,
        t = this.when[k] - d[i + 3],
        f = Math.exp(-DRAG * t),
        e = (1 - f) / DRAG
      this.when[k] = Infinity
      this.onland(
        d[i] + d[i + 4] * e,
        d[i + 2] + d[i + 6] * e,
        d[i + 4] * f,
        d[i + 5] * f - FALL * e,
        d[i + 6] * f,
        d[i + 11],
        d[i + 12],
      )
    }
    if (now >= this.last) this.last = -1
  }
  flush(now: number): void {
    this.pool.flush(now)
  }
  clear(): void {
    this.pool.clear()
    this.when.fill(Infinity)
    this.last = -1
  }
  dispose(): void {
    this.pool.dispose()
  }
}
