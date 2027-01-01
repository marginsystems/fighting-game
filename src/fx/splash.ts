import type { FxUniforms, Projection } from './uniforms.ts'
import type { Mesh } from 'three'
import type { PerspectiveCamera, WebGLRenderer } from 'three'
import type { Vector3 } from 'three'
import type { Chance } from '../math.ts'
import * as THREE from 'three'
import { HEAD, SHARED, NOISE, LIT } from './glsl.ts'
import { Pool, grid, layer } from './pool.ts'
import { picture } from './pictures.ts'
import { WET, land, flown } from './liquid.ts'

const PAGES = 12
const VERT =
  HEAD +
  SHARED +
  `
in vec2 at; in vec4 iA, iB, iC, iD; out vec2 vAt; out vec4 vCut; out vec3 vPos, vX, vY, vEye; out vec4 vHow; flat out vec4 vOne;
void main() {
  float t = uClock.x - iA.w; vAt = at * .5 + .5; vPos = vX = vY = vEye = vec3(0.); vHow = vec4(0.); vCut = vec4(0.); vOne = vec4(0.); if (t < 0. || uClock.x > iB.w || iB.w <= 0.) { gl_Position = GONE; return; }
  float x = -.12 + 1.16 * vAt.x, y = 1.16 * (vAt.y - .5), s = length(iB.xyz) * iD.z; vec3 n = normalize(cross(iB.xyz, iC.xyz) + 1e-5), v = iB.xyz * x + iC.xyz * y + n * s * (y * y * 2.4 + x * (x - .5) * .7);
  vec3 p = path(iA.xyz, v, 2.6, 9.8, t); vX = normalize(iB.xyz + n * s * (1.4 * x - .35)); vY = normalize(iC.xyz + n * s * 4.8 * y); vPos = p; vEye = cameraPosition - p; vec4 mv = viewMatrix * vec4(p, 1.);
  float e = (1. - exp(-2.6 * t)) / 2.6, on = max(e * iC.w / .168, 1.), h = 1.3 * sqrt(1. - 1. / (on * on)); vCut = vec4(.38 * sqrt(h / (h + 6.)), length(iB.xyz) * e * 1.16 / 256., min(exp(-2.6 * t) * uShut * .008 / max(e, 1e-3), .30), smoothstep(.80, 1.8, e * iC.w / .168));
  float page = clamp(log(max(e, 1e-4) * iC.w / .028) / 1.792, 0., 1.) * ${(PAGES - 1).toFixed(1)}, at0 = min(floor(page), ${(PAGES - 2).toFixed(1)}); vHow = vec4(iD.y + at0, page - at0, iD.x, iD.w * smoothstep(.65, 1.55, -mv.z)); vOne = vec4(page / ${(PAGES - 1).toFixed(1)}, fract(iD.z * 37.7 + iA.w * 5.3) * 60., log2(max(length(iB.xyz) * e * 1.16, .05) / .034), smoothstep(.40, 1., t / max(iB.w - iA.w, 1e-3)));
  gl_Position = closer(projectionMatrix * mv, mv.xyz, .30);
#ifdef FAR
  gl_Position = born(gl_Position, iA.xyz);
#endif
}`
const FRAG =
  HEAD +
  SHARED.split('\n')[1] +
  NOISE +
  LIT +
  WET +
  `
uniform sampler2D tBook; in vec2 vAt; in vec4 vCut; in vec3 vPos, vX, vY, vEye; in vec4 vHow; flat in vec4 vOne; out vec4 o; const float TENSION = 5.;
float page(vec2 q, float n, vec2 gx, vec2 gy) { return textureGrad(tBook, (vec2(mod(n, 8.), 7. - floor(n / 8.)) + clamp(q, .004, .996)) / 8., gx, gy).r; }
float both(vec2 q, vec2 gx, vec2 gy) { float n = floor(vHow.x + .5); return mix(page(q, n, gx, gy), page(q, n + 1., gx, gy), vHow.y); }
float high(float v) { float t = max(v - .5, 0.) * 2.; t = min(t * t, .9); return 6. * t / (1. - t); }
float tear(vec2 q, float share) { if (share <= 0.) return 0.; float me = vOne.y, k = exp2(floor(vOne.z)), n = mix(noise(q * k + me), noise(q * k * 2. + me + 5.), smoothstep(.25, .75, fract(vOne.z))) * .7 + noise(q * k * 3.1 + me + 9.) * .3; if (vCut.w > 0.) n = mix(n, noise(q * k * 4.3 + me + 17.), .6 * vCut.w); return share * smoothstep(.58, .76, n + .25 * smoothstep(.45, .95, vOne.x)); }
void main() {
  vec2 dx = dFdx(vAt), dy = dFdy(vAt), gx = dx / 8., gy = dy / 8., q = vAt - vec2(.103, .5), go = q * vCut.z;
  float old = vOne.x, me = vOne.y, r = length(q), b = atan(q.y, q.x + 1e-4), free = smoothstep(.10, .75, old) * (.06 + .80 * pow(noise(vec2(b * 4.1 + me, me)), 1.6)); vec2 at = vAt + (vec2(noise(vAt * 5.5 + me), noise(vAt * 5.5 + me + 31.)) - .5) * .055 * old;
  float mm = vCut.y * 1000., wide = vHow.z < .5 ? 0. : min(TENSION / max(mm, .02), 20.); if (wide > 2048. * max(length(gx), length(gy))) { gx = vec2(wide / 2048., 0.); gy = gx.yx; }
  float share = smoothstep(.45, .95, old) * .55, near = clamp(24. / max(mm, .1), 1.5, 7.) / 2048.; if (share > 0.) share *= smoothstep(.30, .52, page(at, floor(vHow.x + .5 + vHow.y), vec2(near, 0.), vec2(0., near)));
  float gap = tear(at, share), v = both(at, gx, gy) - gap, e = max(fwidth(v), .02), cut = .6 * smoothstep(-.10, .10, vOne.w * 1.25 - .12 - noise(at * 26. + me + 7.)) + .5 - .10 * smoothstep(2., 9., wide) + vCut.x * (.55 + .9 * noise(at * 17. + me)) + .46 * smoothstep(free * 1.1 + .002, free * .55, r) + .14 * old * smoothstep(.42, .70, noise(vAt * 8. + me + 9.)) + (vHow.z < .5 ? .10 * smoothstep(.10, .60, old) : 0.), a = clamp((v - cut) / e + .5, 0., 1.);
  if (dot(go, go) * 65536. > 1.) { for (int i = 1; i < 5; i++) { vec2 p = at - go * float(i) * .2; a += clamp((both(p, gx, gy) - tear(p, share) - cut) / e + .5, 0., 1.); } a *= .2; }
  if (vPos.y < .002) discard;
#ifdef FAR
  if (a * vHow.w < .5 || v - cut < e * .9) discard; o = vec4(0.); return;
#endif
  float fog = max(page(at, floor(vHow.x + .5 + vHow.y), vec2(12. / 2048., 0.), vec2(0., 12. / 2048.)) * 1.2 - .10, 0.); fog *= fog * step(.5, vHow.z) * (1. - smoothstep(.0, .22, vCut.x)); fog *= smoothstep(9., 3., wide); if (fog > .001) fog *= (.35 + 1.1 * fbm(vAt * 11. + me)) * .26;
  if ((a + fog) * vHow.w < .01) discard;
  float d = max(max(1.1, wide * .4) / 256., (length(dx) + length(dy)) * .5), h = high(v); vec2 px = at + vec2(d, 0.), py = at + vec2(0., d), g = (vec2(high(both(px, gx, gy) - tear(px, share)), high(both(py, gx, gy) - tear(py, share))) - h) / (d * 256.);
  g += 1.3 * (mix(vec2(noise(vAt * 9. + me), noise(vAt.yx * 8. + me)), vec2(noise(vAt * 27. + me), noise(vAt.yx * 25. + me)), smoothstep(.4, 1., mm)) - .5) * min(h * .5, 1.) + (vec2(noise(vAt * 71. + me), noise(vAt.yx * 67. + me)) - .5) * min(h, 1.) * smoothstep(.40, .12, (length(dx) + length(dy)) * 35.) * smoothstep(.8, 1.8, mm); g /= 1. + .25 * length(g);
  vec3 eye = normalize(vEye), f = normalize(cross(vX, vY)); if (dot(f, eye) < 0.) f = -f; vec3 n = normalize(f - vX * g.x - vY * g.y);
  float deep = vHow.z < .5 ? smoothstep(.0, .22, v - cut) : 1. - exp(-(max(high(both(at, vec2(max(length(gx), 3. / 2048.), 0.), vec2(0., max(length(gy), 3. / 2048.))) - gap), h) + .15) * vCut.y * 1200.); if (vHow.z > .5) deep = mix(deep, max(deep, .66), max(smoothstep(.22, .60, old), smoothstep(1.6, 6., wide)));
  o = wet(vHow.z, vPos, n, eye, deep, a);
  if (vHow.z < .5) { vec2 p = vAt * exp2(min(vOne.z, 4.)) * 6. + me; float warm = smoothstep(.40, .62, noise(p * .7 + 50.)), lit = noise(p); o.rgb *= mix(vec3(.72, .98, 1.30), vec3(1.40, .98, .62), warm) * (.22 + 2.6 * smoothstep(.45, .85, lit)); }
  fog = min(fog, .5) * (1. - o.a); o.rgb += vec3(.070, .0019, .0016) * lit(vPos, f, .9) * .5 * fog; o.a += fog; o *= min(vHow.w, 1.);
}`

export class Splash {
  declare onland: ((x: number, z: number, dx: number, dz: number, size: number, wait: number) => void) | null
  declare view?: Projection
  declare u: FxUniforms & { tBook: { value: THREE.Texture | null } }
  declare meshes: Mesh[]
  declare r: Chance
  declare now: number
  declare ready: Promise<boolean>
  declare full: boolean
  declare eye: Vector3
  declare pool: Pool
  declare file: { ready: Promise<boolean>; dispose: () => void }
  constructor(
    shared: FxUniforms,
    rnd: Chance,
    { renderer, base, count = 48 }: { renderer?: WebGLRenderer; base?: string; count?: number } = {},
  ) {
    this.r = rnd
    this.now = 0
    this.full = false
    this.eye = new THREE.Vector3(0, 1.4, 6)
    this.onland = null
    this.pool = new Pool({
      count,
      rows: 4,
      base: grid(5),
      order: 23,
      name: 'fx splash',
      material: layer({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: (this.u = { ...shared, tBook: { value: null } }),
      }),
    })
    this.meshes = [this.pool.mesh]
    this.file = picture(renderer, `${base}liquid.webp`, (t) => {
      t.generateMipmaps = true
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.anisotropy = 2
      renderer?.initTexture(t)
      this.u.tBook.value = t
      this.full = true
    })
    this.ready = this.file.ready
  }
  add(
    kind: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    speed: number,
    {
      wide = 1,
      which = -1,
      bend,
      wait = 0,
      life = 0.9,
      pace = 1,
      thick = 1,
      stain = 0,
      turn = 1,
    }: Partial<Record<'wide' | 'which' | 'bend' | 'wait' | 'life' | 'pace' | 'thick' | 'stain' | 'turn', number>> = {},
  ): void {
    const r = this.r,
      e = this.eye,
      q = this.view
    if (q?.on) {
      const a = x - q.x,
        b = z - q.z,
        u = dx,
        v = dz
      x = q.x + a * q.ux + b * q.vx
      z = q.z + a * q.uz + b * q.vz
      dx = u * q.ux + v * q.vx
      dz = u * q.uz + v * q.vz
    }
    let ex = e.x - x,
      ey = e.y - y,
      ez = e.z - z,
      l = Math.hypot(ex, ey, ez) || 1
    ex /= l
    ey /= l
    ez /= l
    l = Math.hypot(dx, dy, dz) || 1
    dx /= l
    dy /= l
    dz /= l
    const k = (dx * ex + dy * ey + dz * ez) * 0.7
    dx -= ex * k
    dy -= ey * k
    dz -= ez * k
    let sx = ey * dz - ez * dy,
      sy = ez * dx - ex * dz,
      sz = ex * dy - ey * dx
    l = Math.hypot(sx, sy, sz)
    if (l < 1e-3) {
      sx = 0
      sy = 1
      sz = 0
      l = 1
    }
    sx /= l
    sy /= l
    sz /= l
    const m = Math.hypot(dx, dy, dz) || 1
    dx /= m
    dy /= m
    dz /= m
    const a = (r() - 0.5) * 1.3 * turn,
      c = Math.cos(a) * (r() < 0.5 ? -1 : 1),
      s = Math.sin(a),
      nx = dy * sz - dz * sy,
      ny = dz * sx - dx * sz,
      nz = dx * sy - dy * sx,
      w = speed * wide,
      t = this.now + wait
    const i = this.pool.take(t + life),
      d = this.pool.data
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = t
    d[i + 4] = dx * speed
    d[i + 5] = dy * speed
    d[i + 6] = dz * speed
    d[i + 7] = t + life
    d[i + 8] = (sx * c + nx * s) * w
    d[i + 9] = (sy * c + ny * s) * w
    d[i + 10] = (sz * c + nz * s) * w
    d[i + 11] = pace
    d[i + 12] = kind
    d[i + 13] = (which < 0 ? (r() * 4) | 0 : which) * PAGES
    d[i + 14] = (c < 0 ? -1 : 1) * (bend ?? 0.08 + r() * 0.47)
    d[i + 15] = thick
    if (stain && this.onland) {
      const v = speed * (0.2 + r() * 0.24),
        fall = land(y, dy * v),
        o = v * flown(fall)
      this.onland(x + dx * o, z + dz * o, dx, dz, stain, wait + fall)
    }
  }
  update(now: number, camera: PerspectiveCamera): void {
    this.now = now
    camera.getWorldPosition(this.eye)
  }
  flush(now: number): void {
    this.pool.flush(now)
    if (!this.full) this.pool.mesh.visible = false
  }
  clear(): void {
    this.pool.clear()
  }
  dispose(): void {
    this.file.dispose()
    this.pool.dispose()
  }
}
